"""CSV compatibility and persistence tests; deterministic vectors need no downloads."""
import csv
import importlib
import uuid

import chromadb
import numpy as np
import pytest

from src.api.routes import serialize_sources
from src.chunking.chunker import chunk_documents
from src.ingestion import loader
from src.ingestion.news_index import NewsIndex
from src.retrieval.retriever import VectorRetriever
from src.vectorstore.chroma_store import sync_csv_chunks


class Tokenizer:
    def encode(self, text, add_special_tokens=True, **kwargs):
        return list(text.encode("utf-8")) + ([0, 0] if add_special_tokens else [])


class Model:
    tokenizer = Tokenizer()
    max_seq_length = 512

    def __init__(self):
        self.encoded = 0

    def get_sentence_embedding_dimension(self):
        return 3

    def encode(self, texts, **kwargs):
        if isinstance(texts, str):
            return np.array([1.0, 0.0, 0.0])
        assert all(len(self.tokenizer.encode(text)) <= self.max_seq_length for text in texts)
        self.encoded += len(texts)
        return np.array([[1.0, 0.0, 0.0] for _ in texts])


CONFIG = {"model": "test-only-model", "normalize_embeddings": True,
          "document_prefix": "passage: ", "distance_metric": "cosine",
          "upsert_batch_size": 2, "batch_size": 2, "show_progress_bar": False}


@pytest.fixture
def collection(tmp_path):
    client = chromadb.PersistentClient(path=str(tmp_path / "vectors"))
    return client.create_collection("test-" + uuid.uuid4().hex, metadata={"hnsw:space": "cosine"}, embedding_function=None)


def write_csv(path, rows, extra=False):
    fields = list(loader.REQUIRED) + (list(loader.OPTIONAL) if extra else [])
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def sample(**updates):
    return {"source": "WHO", "url": "https://example.org/faq", "question": "What was reported?",
            "answer": "Historical test information. " * 12, **updates}


def chunks(path, dataset="one", reviewed=True):
    return chunk_documents(loader.load_processed_data(path, dataset, reviewed), Tokenizer(),
                           document_prefix=CONFIG["document_prefix"], model_max_tokens=512)


def test_loader_has_no_writes_and_preserves_optional_metadata(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    importlib.reload(loader)
    assert not list(tmp_path.iterdir())
    path = tmp_path / "historical_qa(1).csv"
    write_csv(path, [sample(topic="Testing", published_at="2021-12-09", retrieved_at="2026-10-19", language="en")], extra=True)
    before = path.read_bytes()
    doc = loader.load_processed_data(path, "who")[0]
    assert path.read_bytes() == before
    assert doc.metadata["topic"] == "Testing"
    assert doc.metadata["published_at"] == "2021-12-09"
    assert doc.metadata["retrieved_at"] == "2026-10-19"
    assert doc.metadata["review_status"] == "unreviewed"
    assert doc.metadata["historical"] is True


@pytest.mark.parametrize("rows", [[sample(answer=" ")], [sample(url="file:///private")]])
def test_bad_rows_fail_before_indexing(tmp_path, rows):
    path = tmp_path / "bad.csv"
    write_csv(path, rows)
    with pytest.raises(ValueError):
        loader.load_processed_data(path)


def test_two_datasets_do_not_collide_and_repeat_is_noop(tmp_path, collection):
    path = tmp_path / "qa.csv"
    write_csv(path, [sample()])
    model = Model()
    first = chunks(path, "one")
    second = chunks(path, "two")
    assert sync_csv_chunks(collection, first, model, CONFIG)["embedded"] == len(first)
    assert sync_csv_chunks(collection, second, model, CONFIG)["embedded"] == len(second)
    assert collection.count() == len(first) + len(second)
    encoded = model.encoded
    again = sync_csv_chunks(collection, first, model, CONFIG)
    assert again["embedded"] == again["metadata_updated"] == 0
    assert model.encoded == encoded
    # PostgreSQL's reconciler only owns article/knowledge_entry vectors.
    assert NewsIndex(collection, model, CONFIG).records() == []


def test_legacy_adoption_preserves_vectors_and_reordering(tmp_path, collection):
    path = tmp_path / "qa.csv"
    rows = [sample(), sample(question="Second question", answer="Second historical answer.")]
    write_csv(path, rows)
    original = chunks(path)
    legacy_ids = [f"document-{c.metadata['index']}-chunk-{c.metadata['chunk_index']}" for c in original]
    original_vectors = [[0.0, 1.0, 0.0] for _ in original]
    collection.add(ids=legacy_ids, documents=[c.page_content for c in original],
                   metadatas=[{k: c.metadata[k] for k in ("source", "url", "question", "index")} for c in original],
                   embeddings=original_vectors)
    model = Model()
    result = sync_csv_chunks(collection, original, model, CONFIG, adopt_legacy=True)
    assert result["embedded"] == model.encoded == 0
    assert result["legacy_adopted"] == len(original)
    assert collection.get(ids=legacy_ids, include=["embeddings"])["embeddings"].tolist() == original_vectors
    write_csv(path, list(reversed(rows)))
    result = sync_csv_chunks(collection, chunks(path), model, CONFIG, adopt_legacy=True)
    assert result["embedded"] == 0
    assert collection.count() == len(original)


def test_wrong_legacy_content_aborts_without_writes(tmp_path, collection):
    path = tmp_path / "qa.csv"
    write_csv(path, [sample()])
    collection.add(ids=["document-0-chunk-0"], documents=["Unrelated old data"],
                   metadatas=[{"source": "Other"}], embeddings=[[1.0, 0.0, 0.0]])
    with pytest.raises(ValueError, match="does not match"):
        sync_csv_chunks(collection, chunks(path), Model(), CONFIG, adopt_legacy=True)
    assert collection.count() == 1
    assert collection.get()["metadatas"] == [{"source": "Other"}]


def test_prune_scoped_to_one_dataset_and_review_does_not_reembed(tmp_path, collection):
    path = tmp_path / "qa.csv"
    write_csv(path, [sample(), sample(question="Obsolete question", answer="Old text")])
    model = Model()
    original = chunks(path, reviewed=False)
    sync_csv_chunks(collection, original, model, CONFIG)
    collection.add(ids=["article-keep"], documents=["News"], metadatas=[{"record_type": "article"}], embeddings=[[1.0, 0.0, 0.0]])
    write_csv(path, [sample()])
    remaining = chunks(path)
    result = sync_csv_chunks(collection, remaining, model, CONFIG, prune=True)
    assert result["embedded"] == 0
    assert result["metadata_updated"] == len(remaining)
    assert result["pruned"] == len(original) - len(remaining)
    assert collection.get(ids=["article-keep"])["ids"] == ["article-keep"]


def test_model_change_rejected_before_mutation(tmp_path, collection):
    path = tmp_path / "qa.csv"
    write_csv(path, [sample()])
    data = chunks(path)
    sync_csv_chunks(collection, data, Model(), CONFIG)
    with pytest.raises(ValueError, match="settings changed"):
        sync_csv_chunks(collection, data, Model(), {**CONFIG, "model": "different"})
    assert collection.count() == len(data)


def test_csv_retrieval_review_filter_and_api_citation(tmp_path, collection):
    path = tmp_path / "qa.csv"
    write_csv(path, [sample(topic="WHO historical test", published_at="2021-12-09", retrieved_at="2026-10-19", language="en")], extra=True)
    model = Model()
    sync_csv_chunks(collection, chunks(path, reviewed=False), model, CONFIG)
    retriever = VectorRetriever.__new__(VectorRetriever)
    retriever.collection, retriever.model = collection, model
    retriever.embedding_config = {**CONFIG, "query_prefix": "query: "}
    retriever.retriever_config = {"metadata_filter": {}, "fetch_k": 10, "k": 5, "score_threshold": 0.0}
    assert retriever.retrieve("What was reported in 2021?") == []
    sync_csv_chunks(collection, chunks(path), model, CONFIG)
    docs = retriever.retrieve("What was reported in 2021?")
    assert docs
    source = serialize_sources(docs)[0]
    assert source.record_type == "csv_qa"
    assert source.historical is True
    assert source.published_at == "2021-12-09"
    assert source.title == "WHO historical test"
    assert retriever.retrieve("What is the latest guidance?") == []


def test_duplicate_rows_get_unique_stable_ids(tmp_path):
    path = tmp_path / "qa.csv"
    write_csv(path, [sample(), sample(), sample(answer="Different answer")])
    docs = loader.load_processed_data(path)
    assert len({d.metadata["record_id"] for d in docs}) == 3
    assert [d.metadata["record_id"] for d in docs] == [d.metadata["record_id"] for d in loader.load_processed_data(path)]
