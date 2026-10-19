"""Upsert approved news into the existing Chroma collection without replacing FAQ vectors."""
from pathlib import Path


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
                    "review_status": "approved"}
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
