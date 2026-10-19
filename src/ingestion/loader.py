"""Read prepared Q&A CSVs without changing the source files on import."""
import argparse
import csv
import hashlib
import json
import re
from collections import Counter
from datetime import date, datetime
from pathlib import Path
from urllib.parse import urlsplit

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_PATH = PROJECT_ROOT / "data/raw/news.csv"
OUTPUT_PATH = PROJECT_ROOT / "data/processed/process_v1.csv"
REQUIRED = ("source", "url", "question", "answer")
OPTIONAL = ("topic", "published_at", "retrieved_at", "language")


def resolve_csv_path(path):
    path = Path(path).expanduser()
    return path if path.is_absolute() else PROJECT_ROOT / path


def read_qa_rows(path=OUTPUT_PATH):
    path = resolve_csv_path(path)
    if not path.is_file():
        raise FileNotFoundError(f"CSV not found: {path}")
    rows = []
    with path.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.reader(handle)
        header = next(reader, [])
        header = [column.strip().lower() for column in header]
        if len(header) != len(set(header)) or not set(REQUIRED).issubset(header):
            raise ValueError(f"{path.name}: unique source, url, question, answer headers are required")
        for values in reader:
            if not values or (len(values) == 1 and not values[0].strip()):
                continue
            line = reader.line_num
            if len(values) != len(header):
                raise ValueError(f"{path.name}: line {line} has the wrong number of columns")
            raw = dict(zip(header, values))
            row = {key: raw.get(key, "").strip() for key in REQUIRED + OPTIONAL}
            if any(not row[key] for key in REQUIRED):
                raise ValueError(f"{path.name}: line {line} has a blank required value")
            try:
                url = urlsplit(row["url"])
                valid_url = (url.scheme == "https" and url.hostname and "." in url.hostname
                             and not url.username and not url.password and url.port in (None, 443))
            except ValueError:
                valid_url = False
            if not valid_url or len(row["url"]) > 2048:
                raise ValueError(f"{path.name}: line {line} requires a public HTTPS source URL")
            if len(row["question"]) > 10000 or len(row["answer"]) > 100000:
                raise ValueError(f"{path.name}: line {line} exceeds the Q&A text limit")
            for key in ("published_at", "retrieved_at"):
                if row[key]:
                    try:
                        if len(row[key]) == 10:
                            date.fromisoformat(row[key])
                        else:
                            datetime.fromisoformat(row[key].replace("Z", "+00:00"))
                    except ValueError as error:
                        raise ValueError(f"{path.name}: line {line} has invalid ISO {key}") from error
            row["language"] = row["language"] or "en"
            # Preserve whitespace in Q&A so old chunks can be compared exactly.
            row["question"] = raw["question"]
            row["answer"] = raw["answer"]
            row["index"] = len(rows)
            rows.append(row)
    if not rows:
        raise ValueError(f"{path.name}: no Q&A records found")
    return rows


def summarize_rows(rows):
    identities = Counter((r["source"], r["url"], r["question"]) for r in rows)
    exact = Counter(tuple(r[k] for k in REQUIRED) for r in rows)
    return {
        "rows": len(rows),
        "source_pages": len({r["url"] for r in rows}),
        "repeated_source_questions": sum(n - 1 for n in identities.values()),
        "exact_duplicate_qa_rows": sum(n - 1 for n in exact.values()),
        "dated_rows": sum(bool(r["published_at"]) for r in rows),
    }


def documents_from_rows(rows, dataset_id, reviewed=False):
    from langchain_core.documents import Document

    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,63}", dataset_id):
        raise ValueError("dataset_id must use 1-64 lowercase letters, digits, underscores or hyphens")
    occurrences = Counter()
    documents = []
    for row in rows:
        identity = json.dumps([row[k] for k in REQUIRED], ensure_ascii=False)
        digest = hashlib.sha256(identity.encode("utf-8")).hexdigest()
        occurrence = occurrences[digest]
        occurrences[digest] += 1
        record_id = f"{dataset_id}-{digest}-{occurrence}"
        metadata = {k: row[k] for k in REQUIRED + OPTIONAL if k != "answer"}
        metadata.update({
            "index": row["index"], "dataset_id": dataset_id,
            "record_id": record_id, "record_type": "csv_qa",
            "title": row["topic"] or row["source"],
            "content_hash": digest, "historical": True,
            "review_status": "approved" if reviewed else "unreviewed",
        })
        documents.append(Document(
            page_content=f"Question: {row['question']}\nAnswer: {row['answer']}\n",
            metadata=metadata,
        ))
    return documents


def load_processed_data(path=OUTPUT_PATH, dataset_id="process_v1", reviewed=False):
    return documents_from_rows(read_qa_rows(path), dataset_id, reviewed)


def main():
    parser = argparse.ArgumentParser(description="Validate a prepared Q&A CSV; never rewrites files")
    parser.add_argument("--csv", default=str(OUTPUT_PATH))
    args = parser.parse_args()
    print(json.dumps(summarize_rows(read_qa_rows(args.csv)), indent=2))


if __name__ == "__main__":
    main()

