from pathlib import Path

import chromadb
import torch
import yaml
from sentence_transformers import SentenceTransformer

from src.chunking.chunker import chunk_documents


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


def embed_and_store_chunks(chunks, model, config):
    persist_directory = Path(config["persist_directory"])
    if not persist_directory.is_absolute():
        persist_directory = PROJECT_ROOT / persist_directory
    persist_directory.mkdir(parents=True, exist_ok=True)

    client = chromadb.PersistentClient(path=str(persist_directory))
    collection = client.get_or_create_collection(
        name=config["collection_name"],
        metadata={"hnsw:space": config["distance_metric"]},
    )

    upsert_batch_size = config["upsert_batch_size"]
    prefix = config["document_prefix"]

    for start in range(0, len(chunks), upsert_batch_size):
        batch = chunks[start:start + upsert_batch_size]
        texts = [prefix + chunk.page_content for chunk in batch]
        embeddings = model.encode(
            texts,
            batch_size=config["batch_size"],
            normalize_embeddings=config["normalize_embeddings"],
            show_progress_bar=config.get("show_progress_bar", True),
            convert_to_numpy=True,
        )

        ids = []
        for offset, chunk in enumerate(batch):
            document_index = chunk.metadata.get("index", start + offset)
            chunk_index = chunk.metadata.get("chunk_index", 0)
            ids.append(f"document-{document_index}-chunk-{chunk_index}")

        collection.upsert(
            ids=ids,
            embeddings=embeddings.tolist(),
            documents=[chunk.page_content for chunk in batch],
            metadatas=[sanitize_metadata(chunk.metadata) for chunk in batch],
        )

    return collection


def build_embeddings():
    from src.ingestion.loader import load_processed_data

    config = load_embedding_config()
    device = resolve_device(config["device"])

    print(f"Loading embedding model on {device}: {config['model']}")
    model = SentenceTransformer(config["model"], device=device)

    documents = load_processed_data()
    chunks = chunk_documents(documents, model.tokenizer)
    print(f"Embedding {len(chunks)} chunks from {len(documents)} documents")

    collection = embed_and_store_chunks(chunks, model, config)
    print(
        f"Stored {collection.count()} chunks in "
        f"'{config['collection_name']}'"
    )
    return collection


if __name__ == "__main__":
    build_embeddings()
