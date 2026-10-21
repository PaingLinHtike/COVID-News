from datetime import datetime, timedelta, timezone

from src.retrieval.retriever import VectorRetriever


def test_current_question_detection_is_explicit():
    assert VectorRetriever._is_time_sensitive("What is the latest COVID guidance?")
    assert VectorRetriever._is_time_sensitive("Any update this month?")
    assert not VectorRetriever._is_time_sensitive("What are common symptoms?")


def test_expired_knowledge_is_rejected_even_before_vector_cleanup():
    past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    future = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    assert VectorRetriever._is_expired(past)
    assert not VectorRetriever._is_expired(future)
    assert not VectorRetriever._is_expired(None)


def test_history_intent_and_age_checks_do_not_depend_on_stale_vector_flags():
    assert VectorRetriever._is_historical_query("What happened in 2021?")
    assert VectorRetriever._is_historical_query("Explain historical vaccine rollout")
    assert VectorRetriever._is_historical_query("When did vaccination begin?")
    assert not VectorRetriever._is_historical_query("What is the latest guidance?")
    now = datetime.now(timezone.utc)
    base = {"record_type": "article", "review_status": "approved", "historical": False}
    old = {**base, "published_at": (now - timedelta(days=91)).isoformat()}
    recent = {**base, "published_at": (now - timedelta(days=1)).isoformat()}
    future = {**base, "published_at": (now + timedelta(days=1)).isoformat()}
    assert not VectorRetriever._eligible_for_query(old, False)
    assert VectorRetriever._eligible_for_query(old, True)
    assert VectorRetriever._historical_metadata(old)
    assert VectorRetriever._eligible_for_query(recent, False)
    assert not VectorRetriever._eligible_for_query(future, True)
    assert not VectorRetriever._eligible_for_query(base, False)
    assert not VectorRetriever._eligible_for_query({**recent, "content_status": "superseded"}, False)
    assert not VectorRetriever._eligible_for_query({**recent, "review_status": "pending"}, True)


def test_chroma_filters_current_articles_before_top_k_selection():
    import chromadb
    import numpy as np
    from chromadb.config import Settings
    from uuid import uuid4

    client = chromadb.EphemeralClient(Settings(anonymized_telemetry=False))
    collection = client.create_collection("history-test-" + uuid4().hex, metadata={"hnsw:space": "cosine"})
    now = datetime.now(timezone.utc)
    base = {"record_type": "article", "review_status": "approved", "historical": False, "content_status": "current"}
    recent_date = now - timedelta(days=1)
    old_date = now - timedelta(days=400)
    rows = [
        {**base, "published_at": recent_date.isoformat(), "published_timestamp": recent_date.timestamp()},
        {**base, "published_at": old_date.isoformat(), "published_timestamp": old_date.timestamp()},
        {**base, "published_at": recent_date.isoformat(), "published_timestamp": recent_date.timestamp(), "content_status": "superseded"},
        {"record_type": "csv_qa", "review_status": "approved", "historical": True, "published_at": old_date.isoformat()},
    ]
    collection.add(ids=["recent", "old", "superseded", "qa"], documents=["text"] * 4, metadatas=rows, embeddings=[[1.0, 0.0]] * 4)
    class Model:
        def encode(self, *args, **kwargs):
            return np.array([1.0, 0.0])
    retriever = VectorRetriever.__new__(VectorRetriever)
    retriever.model = Model()
    retriever.collection = collection
    retriever.embedding_config = {"query_prefix": "", "normalize_embeddings": True}
    retriever.retriever_config = {"metadata_filter": {}, "fetch_k": 4, "k": 4, "score_threshold": 0}
    try:
        assert [doc.metadata["document_id"] for doc in retriever.retrieve("What is the latest COVID news?")] == ["recent"]
        assert [doc.metadata["document_id"] for doc in retriever.retrieve("Explain COVID research")] == ["recent"]
        history = retriever.retrieve("Explain historical COVID research")
        assert {doc.metadata["document_id"] for doc in history} == {"recent", "old", "superseded", "qa"}
        assert next(doc for doc in history if doc.metadata["document_id"] == "old").metadata["historical"]
    finally:
        client.delete_collection(collection.name)
