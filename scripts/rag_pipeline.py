"""Validate, stage, or index multiple local Q&A datasets with one command."""
import argparse
from collections import Counter
from contextlib import contextmanager
import json
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import yaml
from src.embedding.embedder import load_embedding_config, resolve_device
from src.ingestion.loader import documents_from_rows, read_qa_rows, summarize_rows


def dataset_specs(args):
    if args.csv:
        if not args.dataset_id:
            raise ValueError("--csv requires a stable --dataset-id")
        return [{"id": args.dataset_id, "path": args.csv, "legacy": args.adopt_legacy}]
    if args.dataset_id:
        raise ValueError("Use --dataset-id together with --csv")
    manifest = Path(args.manifest)
    if not manifest.is_absolute():
        manifest = PROJECT_ROOT / manifest
    with manifest.open(encoding="utf-8") as handle:
        specs = (yaml.safe_load(handle) or {}).get("datasets")
    if not isinstance(specs, list) or not specs:
        raise ValueError("Manifest needs a nonempty datasets list")
    seen = set()
    for spec in specs:
        if not isinstance(spec, dict) or not spec.get("id") or not spec.get("path"):
            raise ValueError("Each dataset needs id and path")
        if spec["id"] in seen:
            raise ValueError("Dataset IDs must be unique")
        seen.add(spec["id"])
    return specs


@contextmanager
def index_lock(directory):
    lock = directory / ".csv-index.lock"
    directory.mkdir(parents=True, exist_ok=True)
    try:
        handle = lock.open("x", encoding="utf-8")
    except FileExistsError as error:
        raise RuntimeError(f"CSV indexer already running, or interrupted lock remains: {lock}") from error
    try:
        with handle:
            handle.write("CSV indexing in progress. Stop FastAPI and queue writers during this operation.\n")
        yield
    finally:
        lock.unlink(missing_ok=True)


def collection_status(collection):
    counts = Counter()
    for meta in collection.get(include=["metadatas"])["metadatas"]:
        meta = meta or {}
        counts[(meta.get("dataset_id", meta.get("record_type", "legacy/unclassified")),
                meta.get("review_status", "not set"))] += 1
    for (dataset, review), count in sorted(counts.items()):
        print(f"{dataset}: {count} chunks, review_status={review}")
    print(f"Total: {collection.count()} chunks")


def run(args):
    config = load_embedding_config()
    path = Path(config["persist_directory"])
    if not path.is_absolute():
        path = PROJECT_ROOT / path
    if args.status:
        import chromadb
        if not path.exists():
            raise FileNotFoundError(f"Vector database does not exist: {path}")
        collection_status(chromadb.PersistentClient(path=str(path)).get_collection(config["collection_name"]))
        return

    prepared = []
    # Validate ALL files before loading the model or opening the database.
    for spec in dataset_specs(args):
        rows = read_qa_rows(spec["path"])
        documents = documents_from_rows(rows, spec["id"], reviewed=args.reviewed)
        print(json.dumps({"dataset_id": spec["id"], **summarize_rows(rows)}))
        prepared.append((spec, documents))
    if args.validate:
        print("CSV validation passed. No vectors, files, or database records changed.")
        return

    from sentence_transformers import SentenceTransformer
    from src.chunking.chunker import chunk_documents
    from src.embedding.embedder import embed_and_store_chunks
    print(f"Embedding model: {config['model']}; Chroma: {path}; collection: {config['collection_name']}")
    print("Status: " + ("approved historical knowledge" if args.reviewed else "unreviewed (excluded from chat until reviewed)"))
    with index_lock(path.parent):
        model = SentenceTransformer(config["model"], device=resolve_device(config["device"]))
        chunked = [(spec, chunk_documents(docs, model.tokenizer,
                    document_prefix=config["document_prefix"], model_max_tokens=model.max_seq_length))
                   for spec, docs in prepared]
        for spec, chunks in chunked:
            print(f"Indexing {spec['id']}: {len(chunks)} chunks")
            embed_and_store_chunks(chunks, model, config,
                                   adopt_legacy=args.adopt_legacy and spec.get("legacy", False),
                                   prune=args.prune)
    print("Indexing finished. Restart FastAPI before testing Ask AI.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", default="config/rag_datasets.yaml")
    parser.add_argument("--csv", help="Override manifest with one CSV")
    parser.add_argument("--dataset-id", help="Stable ID for --csv")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--validate", action="store_true", help="Validate only; no model download or writes")
    modes.add_argument("--status", action="store_true", help="Show collection counts without loading an embedding model")
    parser.add_argument("--reviewed", action="store_true", help="Mark this dataset as reviewed for historical use and enable retrieval")
    parser.add_argument("--adopt-legacy", action="store_true", help="Reuse exact old row-ID vectors; asserts original model/settings are unchanged")
    parser.add_argument("--prune", action="store_true", help="Remove stale CSV vectors from the selected dataset only, after successful indexing")
    args = parser.parse_args()
    try:
        run(args)
    except (ValueError, OSError, RuntimeError, ImportError) as error:
        parser.exit(1, f"RAG setup failed: {error}\n")


if __name__ == "__main__":
    main()
