"""Synchronize approved PostgreSQL articles and knowledge entries with Chroma."""
from pathlib import Path
from datetime import datetime, timezone


class NewsIndex:
    def __init__(self, collection=None, model=None, config=None):
        if config is None:
            from src.embedding.embedder import load_embedding_config
            config = load_embedding_config()
        self.config = config
        if model is None:
            from sentence_transformers import SentenceTransformer
            from src.embedding.embedder import resolve_device
            model = SentenceTransformer(config["model"], device=resolve_device(config["device"]))
        self.model = model
        if collection is None:
            import chromadb
            path = Path(config["persist_directory"])
            if not path.is_absolute():
                path = Path(__file__).resolve().parents[2] / path
            path.mkdir(parents=True, exist_ok=True)
            client = chromadb.PersistentClient(path=str(path))
            collection = client.get_or_create_collection(config["collection_name"], metadata={"hnsw:space": config["distance_metric"]})
            from src.vectorstore.chroma_store import check_collection_contract
            check_collection_contract(collection, config)
        self.collection = collection

    def upsert(self, article_id, article):
        # Window by tokens, not characters, so Burmese and long words also fit the model.
        tokenizer = self.model.tokenizer
        limit = min(int(self.model.max_seq_length), 512)
        title_tokens = tokenizer.encode(article['title'], add_special_tokens=False)
        title = tokenizer.decode(title_tokens[:limit // 3])
        prefix = f"Title: {title}\nPublished: {article.get('published_at') or 'Unknown'}\n"
        prefix_tokens = tokenizer.encode(self.config["document_prefix"] + prefix, add_special_tokens=False)
        budget = limit - len(prefix_tokens) - 8
        if budget < 32:
            raise ValueError("Article title exceeds embedding token budget")
        tokens = tokenizer.encode(article["content"], add_special_tokens=False)
        if not tokens:
            raise ValueError("Article has no indexable text")
        overlap = min(48, budget // 5)
        documents = [prefix + tokenizer.decode(tokens[start:start + budget]) for start in range(0, len(tokens), budget - overlap)]
        ids = [f"article-{article_id}-{article['content_hash']}-{i}" for i in range(len(documents))]
        metadata = {"record_type": "article", "article_id": article_id, "record_id": article_id,
                    "source": article["source"], "title": article["title"], "url": article["url"],
                    "published_at": article.get("published_at") or "", "content_hash": article["content_hash"],
                    "review_status": "approved", "historical": article.get("content_status") in {"historical", "superseded"},
                    "content_status": article.get("content_status", "current")}
        try:
            published = datetime.fromisoformat(str(article.get("published_at", "")).replace("Z", "+00:00"))
            if published.tzinfo is None:
                published = published.replace(tzinfo=timezone.utc)
            metadata["published_timestamp"] = published.timestamp()
        except (ValueError, TypeError):
            metadata["published_timestamp"] = 0.0
        if article.get("source_id") is not None:
            metadata["source_id"] = int(article["source_id"])
        for start in range(0, len(documents), 32):
            batch = documents[start:start + 32]
            vectors = self.model.encode([self.config["document_prefix"] + x for x in batch],
                                        normalize_embeddings=self.config["normalize_embeddings"],
                                        show_progress_bar=False, convert_to_numpy=True)
            self.collection.upsert(ids=ids[start:start + 32], documents=batch,
                                   embeddings=vectors.tolist(), metadatas=[metadata.copy() for _ in batch])
        # Retrying an interrupted upsert is safe. Remove old revisions only after new vectors exist.
        current = self.collection.get(where={"article_id": article_id}, include=[])["ids"]
        stale = list(set(current) - set(ids))
        if stale:
            self.collection.delete(ids=stale)

    def remove(self, article_id):
        self.collection.delete(where={"article_id": article_id})

    def upsert_knowledge(self, entry_id, entry):
        tokenizer = self.model.tokenizer
        limit = min(int(self.model.max_seq_length), 512)
        question_tokens = tokenizer.encode(entry["question"], add_special_tokens=False)
        question = tokenizer.decode(question_tokens[:limit // 3])
        prefix = f"Historical knowledge\nQuestion: {question}\nAnswer: "
        prefix_tokens = tokenizer.encode(self.config["document_prefix"] + prefix, add_special_tokens=False)
        budget = limit - len(prefix_tokens) - 8
        if budget < 32:
            raise ValueError("Knowledge question exceeds embedding token budget")
        tokens = tokenizer.encode(entry["answer"], add_special_tokens=False)
        if not tokens:
            raise ValueError("Knowledge entry has no indexable answer")
        overlap = min(48, budget // 5)
        documents = [prefix + tokenizer.decode(tokens[start:start + budget]) for start in range(0, len(tokens), budget - overlap)]
        ids = [f"knowledge-{entry_id}-{entry['content_hash']}-{index}" for index in range(len(documents))]
        metadata = {
            "record_type": "knowledge_entry",
            "knowledge_entry_id": entry_id,
            "record_id": entry_id,
            "source_document_id": entry["source_document_id"],
            "source_id": int(entry["source_id"]),
            "source": entry["source_title"],
            "title": entry["source_title"],
            "url": entry["source_url"],
            "published_at": entry.get("published_at") or "",
            "reviewed_at": entry.get("reviewed_at") or "",
            "valid_until": entry.get("valid_until") or "",
            "content_hash": entry["content_hash"],
            "review_status": "approved",
            "historical": bool(entry.get("historical", True)),
        }
        for start in range(0, len(documents), 32):
            batch = documents[start:start + 32]
            vectors = self.model.encode(
                [self.config["document_prefix"] + text for text in batch],
                normalize_embeddings=self.config["normalize_embeddings"],
                show_progress_bar=False,
                convert_to_numpy=True,
            )
            self.collection.upsert(
                ids=ids[start:start + 32],
                documents=batch,
                embeddings=vectors.tolist(),
                metadatas=[metadata.copy() for _ in batch],
            )
        current = self.collection.get(where={"knowledge_entry_id": entry_id}, include=[])["ids"]
        stale = list(set(current) - set(ids))
        if stale:
            self.collection.delete(ids=stale)

    def remove_knowledge(self, entry_id):
        self.collection.delete(where={"knowledge_entry_id": entry_id})

    def records(self):
        result = self.collection.get(include=["metadatas"])
        records = {}
        for metadata in result.get("metadatas") or []:
            metadata = metadata or {}
            record_type = metadata.get("record_type")
            record_id = metadata.get("record_id")
            if record_type not in {"article", "knowledge_entry"} or not record_id:
                continue
            key = f"{record_type}:{record_id}"
            records[key] = {
                "record_type": record_type,
                "record_id": record_id,
                "content_hash": metadata.get("content_hash"),
            }
        return list(records.values())
