import argparse
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

import yaml

PROJECT_ROOT = Path(__file__).resolve().parents[2]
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
        import chromadb
        from chromadb.errors import NotFoundError
        from sentence_transformers import SentenceTransformer
        from src.embedding.embedder import load_embedding_config, resolve_device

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
        from src.vectorstore.chroma_store import check_collection_contract
        check_collection_contract(self.collection, self.embedding_config)
        self.model = SentenceTransformer(model_name, device=device)

    def retrieve(self, query, metadata_filter=None):
        from langchain_core.documents import Document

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

        configured_filter = (
            metadata_filter
            if metadata_filter is not None
            else self.retriever_config["metadata_filter"]
        )
        eligibility_filter = {"review_status": "approved"}
        historical_query = self._is_historical_query(query)
        if not historical_query:
            now = datetime.now(timezone.utc)
            cutoff = now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=90)
            current_articles = {"$and": [
                {"record_type": "article"}, {"content_status": "current"},
                {"published_timestamp": {"$gte": cutoff.timestamp()}},
                {"published_timestamp": {"$lte": now.timestamp()}},
            ]}
            current_scope = current_articles if self._is_time_sensitive(query) else {"$or": [
                current_articles,
                {"$and": [{"record_type": {"$in": ["knowledge_entry", "csv_qa"]}}, {"historical": False}]},
            ]}
            eligibility_filter = {
                "$and": [
                    eligibility_filter,
                    current_scope,
                ]
            }
        where = (
            {"$and": [eligibility_filter, configured_filter]}
            if configured_filter
            else eligibility_filter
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
            metadata = metadata or {}
            if metadata.get("record_type") not in {"article", "knowledge_entry", "csv_qa"}:
                continue
            if self._is_expired(metadata.get("valid_until")):
                continue
            if not self._eligible_for_query(metadata, historical_query):
                continue
            # Re-evaluate dates on every query, including legacy vectors and records
            # that became historical after they were indexed.
            metadata = {**metadata, "historical": self._historical_metadata(metadata)}

            ranking_score = relevance_score
            if metadata.get("record_type") == "article":
                ranking_score += self._freshness_boost(metadata.get("published_at"))

            documents.append(
                Document(
                    page_content=content,
                    metadata={
                        **metadata,
                        "document_id": document_id,
                        "distance": distance,
                        "relevance_score": relevance_score,
                        "ranking_score": ranking_score,
                    },
                )
            )
        documents.sort(key=lambda document: document.metadata["ranking_score"], reverse=True)
        return documents[:self.retriever_config["k"]]

    @staticmethod
    def _is_time_sensitive(query):
        return bool(re.search(
            r"\b(latest|current|currently|today|recent|recently|new|newest|update|updated|now|this week|this month)\b",
            query,
            flags=re.IGNORECASE,
        ))

    @staticmethod
    def _is_historical_query(query):
        # A year in the past is an explicit historical request, not current news.
        years = [int(year) for year in re.findall(r"\b(?:19|20)\d{2}\b", query)]
        return any(year < datetime.now(timezone.utc).year for year in years) or bool(re.search(
            r"\b(histor(?:y|ical)|previous guidance|old (?:rules|guidance)|used to|back then|when did .+ (?:begin|start))\b",
            query, re.IGNORECASE,
        ))

    @staticmethod
    def _published(value):
        if not value:
            return None
        try:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=timezone.utc)
        except (ValueError, TypeError):
            return None

    @classmethod
    def _historical_metadata(cls, metadata):
        if metadata.get("historical") or metadata.get("content_status") in {"historical", "superseded"}:
            return True
        published = cls._published(metadata.get("published_at"))
        cutoff = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=90)
        return metadata.get("record_type") == "article" and bool(published and published < cutoff)

    @classmethod
    def _eligible_for_query(cls, metadata, historical_query):
        if metadata.get("review_status") != "approved":
            return False
        published = cls._published(metadata.get("published_at"))
        if published and published > datetime.now(timezone.utc):
            return False
        if metadata.get("published_at") and published is None:
            return False
        if historical_query:
            return True
        if cls._historical_metadata(metadata):
            return False
        if metadata.get("record_type") == "article" and not published:
            return False
        return True

    @staticmethod
    def _freshness_boost(value):
        if not value:
            return 0.0
        try:
            published = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            if published.tzinfo is None:
                published = published.replace(tzinfo=timezone.utc)
            age_days = max(0.0, (datetime.now(timezone.utc) - published).total_seconds() / 86400)
            return max(0.0, 0.12 * (1.0 - min(age_days, 730) / 730))
        except (TypeError, ValueError):
            return 0.0

    @staticmethod
    def _is_expired(value):
        if not value:
            return False
        try:
            expires = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=timezone.utc)
            return expires <= datetime.now(timezone.utc)
        except (TypeError, ValueError):
            return True


def retrieve_documents(query, metadata_filter=None):
    retriever = VectorRetriever()
    return retriever.retrieve(query, metadata_filter=metadata_filter)


def main():
    parser = argparse.ArgumentParser(description="Search the Chroma vector database")
    parser.add_argument("--dataset-id", help="Restrict a CSV smoke test to one dataset")
    parser.add_argument("query", nargs="+", help="Question to retrieve context for")
    args = parser.parse_args()

    query = " ".join(args.query)
    metadata_filter = {"dataset_id": args.dataset_id} if args.dataset_id else None
    documents = retrieve_documents(query, metadata_filter=metadata_filter)

    print(f"Retrieved {len(documents)} documents for: {query}")
    for index, document in enumerate(documents, start=1):
        score = document.metadata["relevance_score"]
        print(f"\n[{index}] Score: {score:.4f}")
        print(f"Source: {document.metadata.get('title') or document.metadata.get('source')}")
        print(f"Dataset: {document.metadata.get('dataset_id', 'PostgreSQL-managed')}; "
              f"published: {document.metadata.get('published_at') or 'unknown'}")
        print(document.page_content)


if __name__ == "__main__":
    main()
