from pathlib import Path

import yaml


PROJECT_ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = PROJECT_ROOT / "config" / "embedding_config.yaml"


def load_embedding_config():
    with open(CONFIG_PATH, "r", encoding="utf-8") as file:
        config = yaml.safe_load(file)

    required_settings = (
        "model",
        "device",
        "batch_size",
        "normalize_embeddings",
        "document_prefix",
        "persist_directory",
        "collection_name",
        "distance_metric",
        "upsert_batch_size",
    )
    missing = [key for key in required_settings if config.get(key) is None]
    if missing:
        raise ValueError(
            "Missing embedding configuration: " + ", ".join(missing)
        )

    return config


def resolve_device(configured_device):
    import torch
    if configured_device == "auto":
        return "cuda" if torch.cuda.is_available() else "cpu"
    return configured_device


def sanitize_metadata(metadata):
    supported_types = (str, int, float, bool)
    return {
        key: value if isinstance(value, supported_types) else str(value)
        for key, value in metadata.items()
        if value is not None
    }


def embed_and_store_chunks(chunks, model, config, *, adopt_legacy=False, prune=False):
    import chromadb
    from src.vectorstore.chroma_store import sync_csv_chunks
    persist_directory = Path(config["persist_directory"])
    if not persist_directory.is_absolute():
        persist_directory = PROJECT_ROOT / persist_directory
    persist_directory.mkdir(parents=True, exist_ok=True)

    client = chromadb.PersistentClient(path=str(persist_directory))
    collection = client.get_or_create_collection(
        name=config["collection_name"],
        metadata={"hnsw:space": config["distance_metric"]},
    )

    if (collection.metadata or {}).get("hnsw:space", "l2") != config["distance_metric"]:
        raise ValueError("The existing collection distance metric does not match the embedding config")
    print(sync_csv_chunks(collection, chunks, model, config, adopt_legacy=adopt_legacy, prune=prune))
    return collection


def build_embeddings(csv_path=None, dataset_id="process_v1", *, reviewed=False, adopt_legacy=False, prune=False):
    from sentence_transformers import SentenceTransformer
    from src.chunking.chunker import chunk_documents
    from src.ingestion.loader import load_processed_data

    config = load_embedding_config()
    device = resolve_device(config["device"])

    print(f"Loading embedding model on {device}: {config['model']}")
    model = SentenceTransformer(config["model"], device=device)

    documents = load_processed_data(**({"path": csv_path} if csv_path else {}), dataset_id=dataset_id, reviewed=reviewed)
    chunks = chunk_documents(documents, model.tokenizer, document_prefix=config["document_prefix"],
                             model_max_tokens=model.max_seq_length)
    print(f"Embedding {len(chunks)} chunks from {len(documents)} documents")

    collection = embed_and_store_chunks(chunks, model, config, adopt_legacy=adopt_legacy, prune=prune)
    print(
        f"Stored {collection.count()} chunks in "
        f"'{config['collection_name']}'"
    )
    return collection


if __name__ == "__main__":
    from scripts.rag_pipeline import main
    main()
