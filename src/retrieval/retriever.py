import argparse
from pathlib import Path

import chromadb
import yaml
from chromadb.errors import NotFoundError
from langchain_core.documents import Document
from sentence_transformers import SentenceTransformer

from src.embedding.embedder import (
    PROJECT_ROOT,
    load_embedding_config,
    resolve_device,
)


RETRIEVER_CONFIG_PATH = PROJECT_ROOT / "config" / "retriever_config.yaml"


def load_retriever_config():
    with open(RETRIEVER_CONFIG_PATH, "r", encoding="utf-8") as file:
        config = yaml.safe_load(file)

    required_settings = (
        "search_type",
        "k",
        "fetch_k",
        "score_threshold",
        "metadata_filter",
        "enable_hybrid_search",
        "enable_reranking",
        "retriever_model",
    )
    missing = [key for key in required_settings if config.get(key) is None]
    if missing:
        raise ValueError(
            "Missing retriever configuration: " + ", ".join(missing)
        )

    if config["search_type"] != "similarity":
        raise ValueError("Only search_type 'similarity' is currently supported")
    if not isinstance(config["k"], int) or config["k"] <= 0:
        raise ValueError("k must be a positive integer")
    if not isinstance(config["fetch_k"], int) or config["fetch_k"] < config["k"]:
        raise ValueError("fetch_k must be an integer greater than or equal to k")
    if not 0 <= config["score_threshold"] <= 1:
        raise ValueError("score_threshold must be between 0 and 1")
    if config["enable_hybrid_search"]:
        raise NotImplementedError("Hybrid search is not implemented yet")
    if config["enable_reranking"]:
        raise NotImplementedError("Reranking is not implemented yet")

    return config


class VectorRetriever:
    def __init__(self):
        self.retriever_config = load_retriever_config()
        self.embedding_config = load_embedding_config()

        model_name = self.retriever_config["retriever_model"]
        if model_name != self.embedding_config["model"]:
            raise ValueError(
                "retriever_model must match the model used to create embeddings"
            )

        persist_directory = Path(self.embedding_config["persist_directory"])
        if not persist_directory.is_absolute():
            persist_directory = PROJECT_ROOT / persist_directory
        if not persist_directory.exists():
            raise FileNotFoundError(
                f"Vector database not found at {persist_directory}. "
                "Run the embedding pipeline or copy the Chroma database first."
            )

        self.client = chromadb.PersistentClient(path=str(persist_directory))
        try:
            self.collection = self.client.get_collection(
                self.embedding_config["collection_name"]
            )
        except NotFoundError as error:
            raise ValueError(
                f"Chroma collection '{self.embedding_config['collection_name']}' "
                "was not found"
            ) from error

        device = resolve_device(self.embedding_config["device"])
        self.model = SentenceTransformer(model_name, device=device)

    def retrieve(self, query, metadata_filter=None):
        query = query.strip()
        if not query:
            raise ValueError("query must not be empty")

        query_text = self.embedding_config["query_prefix"] + query
        query_embedding = self.model.encode(
            query_text,
            normalize_embeddings=self.embedding_config["normalize_embeddings"],
            show_progress_bar=False,
            convert_to_numpy=True,
        )

        where = (
            metadata_filter
            if metadata_filter is not None
            else self.retriever_config["metadata_filter"]
        )
        query_arguments = {
            "query_embeddings": [query_embedding.tolist()],
            "n_results": min(
                self.retriever_config["fetch_k"],
                self.collection.count(),
            ),
            "include": ["documents", "metadatas", "distances"],
        }
        if where:
            query_arguments["where"] = where

        if query_arguments["n_results"] == 0:
            return []

        results = self.collection.query(**query_arguments)
        documents = []
        threshold = self.retriever_config["score_threshold"]

        for document_id, content, metadata, distance in zip(
            results["ids"][0],
            results["documents"][0],
            results["metadatas"][0],
            results["distances"][0],
        ):
            relevance_score = 1.0 - distance
            if relevance_score < threshold:
                continue

            documents.append(
                Document(
                    page_content=content,
                    metadata={
                        **(metadata or {}),
                        "document_id": document_id,
                        "distance": distance,
                        "relevance_score": relevance_score,
                    },
                )
            )
            if len(documents) == self.retriever_config["k"]:
                break

        return documents


def retrieve_documents(query, metadata_filter=None):
    retriever = VectorRetriever()
    return retriever.retrieve(query, metadata_filter=metadata_filter)


def main():
    parser = argparse.ArgumentParser(description="Search the Chroma vector database")
    parser.add_argument("query", nargs="+", help="Question to retrieve context for")
    args = parser.parse_args()

    query = " ".join(args.query)
    documents = retrieve_documents(query)

    print(f"Retrieved {len(documents)} documents for: {query}")
    for index, document in enumerate(documents, start=1):
        score = document.metadata["relevance_score"]
        print(f"\n[{index}] Score: {score:.4f}")
        print(document.page_content)


if __name__ == "__main__":
    main()
