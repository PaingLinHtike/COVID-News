"""Repeatable CSV indexing that never resets a shared Chroma collection."""
import hashlib
import json


def embedding_signature(config):
    values = {k: config[k] for k in ("model", "normalize_embeddings", "document_prefix", "distance_metric")}
    return hashlib.sha256(json.dumps(values, sort_keys=True).encode()).hexdigest()


def check_collection_contract(collection, config):
    metadata = collection.metadata or {}
    if metadata.get("hnsw:space", "l2") != config["distance_metric"]:
        raise ValueError("Existing collection distance metric differs from the active embedding config")
    signature = embedding_signature(config)
    # Keep the original collection/HNSW metadata unchanged. Model contracts live
    # on CSV records and apply to every CSV dataset sharing this collection.
    for record in collection.get(where={"record_type": "csv_qa"}, include=["metadatas"])["metadatas"]:
        if (record or {}).get("embedding_signature") not in (None, signature):
            raise ValueError("Collection embedding settings changed. Restore the original config or use a separate collection.")


def vector_key(chunk):
    text_hash = hashlib.sha256(chunk.page_content.encode("utf-8")).hexdigest()
    return f"csv-{chunk.metadata['record_id']}-{chunk.metadata['chunk_index']}-{text_hash}"


def _records(result):
    return {key: (text, metadata or {}) for key, text, metadata in zip(
        result["ids"], result["documents"], result["metadatas"]
    )}


def sync_csv_chunks(collection, chunks, model, config, *, adopt_legacy=False, prune=False):
    if not chunks:
        raise ValueError("Cannot index an empty dataset")
    dataset_ids = {chunk.metadata.get("dataset_id") for chunk in chunks}
    if len(dataset_ids) != 1 or None in dataset_ids:
        raise ValueError("Sync exactly one named dataset at a time")
    dataset_id = next(iter(dataset_ids))
    signature = embedding_signature(config)
    check_collection_contract(collection, config)
    existing = _records(collection.get(where={"dataset_id": dataset_id}, include=["documents", "metadatas"]))
    owned = {key: value for key, value in existing.items() if value[1].get("record_type") == "csv_qa"}
    known_keys = {meta.get("vector_key"): key for key, (_, meta) in owned.items()}
    for _, meta in owned.values():
        if meta.get("embedding_signature") not in (None, signature):
            raise ValueError("Embedding settings changed. Restore the original config or use a separate collection.")

    # Legacy row-number IDs are used only after matching text AND provenance.
    legacy = {}
    batch_size = min(int(config["upsert_batch_size"]), 500)
    if batch_size < 1:
        raise ValueError("upsert_batch_size must be positive")
    if adopt_legacy:
        legacy_ids = [f"document-{c.metadata['index']}-chunk-{c.metadata['chunk_index']}" for c in chunks]
        for start in range(0, len(legacy_ids), batch_size):
            legacy.update(_records(collection.get(ids=legacy_ids[start:start + batch_size], include=["documents", "metadatas"])))

    plans = []
    used_ids = set()
    for chunk in chunks:
        key = vector_key(chunk)
        target = known_keys.get(key, key)
        previous = owned.get(target)
        adopted = False
        if previous is None and adopt_legacy:
            old_id = f"document-{chunk.metadata['index']}-chunk-{chunk.metadata['chunk_index']}"
            candidate = legacy.get(old_id)
            if candidate:
                text, meta = candidate
                provenance_matches = all(meta.get(k) == chunk.metadata.get(k) for k in ("source", "url", "question"))
                owner_matches = meta.get("dataset_id") in (None, dataset_id) and meta.get("record_type") in (None, "csv_qa")
                if text != chunk.page_content or not provenance_matches or not owner_matches:
                    raise ValueError(
                        f"Legacy chunk {old_id} does not match {dataset_id}. No writes made for this dataset. "
                        "Use the original CSV/chunk settings, or omit --adopt-legacy to create separate CSV vectors."
                    )
                if meta.get("embedding_signature") not in (None, signature):
                    raise ValueError("Legacy embedding settings do not match the active config")
                target, previous, adopted = old_id, candidate, True
        if target in used_ids:
            raise ValueError("Duplicate vector ID in dataset")
        used_ids.add(target)
        metadata = {**chunk.metadata, "vector_key": key, "embedding_signature": signature}
        if previous and previous[0] != chunk.page_content:
            raise ValueError(f"Stored content does not match its vector key: {target}")
        plans.append((target, chunk.page_content, metadata, previous, adopted))

    # Check vector dimensions before touching an existing collection. Legacy vectors
    # have no model identity; --adopt-legacy asserts the unchanged original config.
    sample = collection.get(limit=1, include=["embeddings"])
    vectors = sample.get("embeddings")
    if vectors is not None and len(vectors):
        if len(vectors[0]) != model.get_sentence_embedding_dimension():
            raise ValueError("Existing collection uses a different embedding dimension; nothing was written")

    result = {"dataset_id": dataset_id, "chunks": len(chunks), "embedded": 0,
              "reused": 0, "metadata_updated": 0, "legacy_adopted": 0, "pruned": 0}
    for start in range(0, len(plans), batch_size):
        batch = plans[start:start + batch_size]
        new = [row for row in batch if row[3] is None]
        if new:
            vectors = model.encode(
                [config["document_prefix"] + row[1] for row in new],
                batch_size=config["batch_size"],
                normalize_embeddings=config["normalize_embeddings"],
                show_progress_bar=config.get("show_progress_bar", True),
                convert_to_numpy=True,
            )
            collection.upsert(ids=[r[0] for r in new], documents=[r[1] for r in new],
                              metadatas=[r[2] for r in new], embeddings=vectors.tolist())
            result["embedded"] += len(new)
        reused = [row for row in batch if row[3] is not None]
        result["reused"] += len(reused)
        result["legacy_adopted"] += sum(row[4] for row in reused)
        changed = [row for row in reused if any(row[3][1].get(k) != v for k, v in row[2].items())]
        if changed:
            # Do not supply documents: metadata-only updates keep existing embeddings.
            collection.update(ids=[r[0] for r in changed], metadatas=[r[2] for r in changed])
            result["metadata_updated"] += len(changed)

    # Optional cleanup is limited to this CSV namespace, after every write succeeds.
    if prune:
        stale = sorted(set(owned) - used_ids)
        for start in range(0, len(stale), batch_size):
            collection.delete(ids=stale[start:start + batch_size])
        result["pruned"] = len(stale)
    return result
