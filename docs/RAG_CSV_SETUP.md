# Run the two-CSV RAG pipeline on Windows

`src/` and `scripts/` are siblings in the repository root. The pipeline is:
CSV loader (`src/ingestion/loader.py`) → Q&A chunker → embedding model →
Chroma (`src/vectorstore/chroma_store.py`) → retriever → DeepSeek → Ask AI.
`scripts/rag_pipeline.py` runs the ingestion, chunking, embedding, and storage steps.

## What this workflow stores

This is the local Python CSV workflow requested for your already embedded dataset.
It writes Chroma vectors directly. It does not create Laravel `dataset_imports`,
`knowledge_entries`, news articles, or Telegram messages. No PostgreSQL migration
is needed for this change. Laravel continues handling accounts and chat history.

The separate Laravel workflow in `backend/KNOWLEDGE.md` is an alternative for
PostgreSQL-managed review/audit. Do not import the same CSV through both workflows:
that would create two independently managed copies of its knowledge.

Local CSV records have `record_type=csv_qa`. Laravel's `rag:reconcile --prune`
only manages articles and PostgreSQL knowledge entries, so it leaves these CSV
records alone. CLI review does not provide Laravel's per-entry review audit.

## 1. Apply the approved code update

These instructions require the new files from the approved commit. From the
repository root in Cursor's **Command Prompt** terminal:

```bat
git status
git switch feature/backend
git pull --ff-only origin feature/backend
.venv\Scripts\activate.bat
python -m pip install -r requirements.txt
python -m pip check
```

If Git reports conflicting local edits, preserve them before pulling. If pip
reports a dependency or wheel error, resolve that before continuing. Always use
`python -m pip` so packages install into the interpreter you run.

## 2. Stop writers and back up Chroma

Stop the FastAPI, Laravel queue-worker, and scheduler tasks in Cursor before
indexing. Close other scripts using Chroma. Do not run the development launcher
again until indexing is finished. The CSV lock prevents two CSV commands running
at once; it does not stop FastAPI or Laravel for you.

In File Explorer, copy the **entire** `data/vectordb/chroma` folder to a backup
folder with a new name, for example `chroma-backup-before-csv`. Include the SQLite
file and every UUID-named subfolder. A PostgreSQL backup does not back up Chroma.
Keep a copy of both original CSVs as well.

Do not delete/reset Chroma. Keep the embedding model, normalization, document
prefix, distance metric and chunk settings used for your old embeddings unchanged.
The configured model is `intfloat/multilingual-e5-small`, collection `qa_chunks`.
Legacy vectors do not record the model identity; exact text and dimension checks
cannot prove which model created them. Use `--adopt-legacy` only if those original
settings are unchanged.

## 3. Place the two files

| Local path | Stable dataset ID | Purpose |
| --- | --- | --- |
| `data/processed/process_v1.csv` | `process_v1` | Existing 479-row Q&A dataset |
| `data/processed/historical_qa.csv` | `who_historical_qa` | New 461-row WHO Q&A dataset |

Use your existing `process_v1.csv`; do not replace it with a changed version if
you want to reuse its old chunks. Rename the downloaded `historical_qa(1).csv`
to `historical_qa.csv` locally, or edit its path in `config/rag_datasets.yaml`.
Spaces and parentheses in paths are supported when quoted.

Both files require `source,url,question,answer`. The WHO file's optional `topic`,
`published_at`, `retrieved_at`, and `language` are retained in vector metadata.
Publication dates are not invented for the original undated dataset. Both CSVs
are treated as historical background, regardless of when you downloaded them.

## 4. Validate both CSVs without modifying anything

```bat
python scripts/rag_pipeline.py --validate
```

Expected: `process_v1` has 479 rows; `who_historical_qa` has 461 rows; validation
passes. This is format validation, not verification of medical accuracy.
Repeated questions/answers are counted and preserved, not silently deleted.
This command does not download the model or touch Chroma.

You can validate a differently named file independently:

```bat
python scripts/rag_pipeline.py --csv "data/processed/historical_qa(1).csv" --dataset-id who_historical_qa --validate
```

## 5. Stage both files and reuse matching existing vectors

```bat
python scripts/rag_pipeline.py --adopt-legacy
```

This loads the model/tokenizer (internet is needed on the first uncached run),
chunks both datasets, and checks the old row-number IDs for `process_v1` only.
Exact matching chunks retain their embeddings and get CSV metadata. Missing
chunks are embedded. The WHO dataset uses different, stable IDs, so it cannot
overwrite the original dataset.

Without `--reviewed`, records are stored as **unreviewed and excluded from chat**.
Re-running this staging command also returns selected approved CSV records to
unreviewed. Stage while services are stopped; proceed to review before testing chat.

Output explains each dataset:

| Counter | Meaning |
| --- | --- |
| `embedded` | New chunks that needed embedding |
| `reused` | Existing matching chunks whose embeddings were retained |
| `metadata_updated` | Existing vectors whose metadata changed |
| `legacy_adopted` | Old `document-N-chunk-N` IDs safely adopted |
| `pruned` | Stale vectors removed only if `--prune` was requested |

For a complete unchanged old index, expect `embedded: 0` for `process_v1`.
Its actual result depends on your local Chroma content; screenshots cannot verify
that every original chunk exists. Chunk counts can exceed CSV row counts.

If a legacy chunk does not match, that dataset stops before writes. Check the
original CSV and original chunk settings. Omitting `--adopt-legacy` creates new
CSV IDs and retains unclassified legacy vectors; it does not delete them.

## 6. Review, then make a dataset available to the chatbot

Inspect the source answers and dates before enabling them. Historical treatment
recommendations must not be presented as current guidance. Format validation
does not establish that an answer remains medically appropriate.

After reviewing the original dataset for historical use:

```bat
python scripts/rag_pipeline.py --csv "data/processed/process_v1.csv" --dataset-id process_v1 --reviewed
```

After reviewing the WHO dataset for historical use:

```bat
python scripts/rag_pipeline.py --csv "data/processed/historical_qa.csv" --dataset-id who_historical_qa --reviewed
```

These runs reuse the staged embeddings and set `review_status=approved`. If you
already reviewed both datasets before staging, steps 5–6 can be combined:

```bat
python scripts/rag_pipeline.py --adopt-legacy --reviewed
```

This option is an explicit declaration of review, not an automatic fact checker.
For partial approval, use a separate reviewed subset file with its own stable
dataset ID, leaving the complete source dataset unreviewed. Do not change the ID
on routine reruns, or you will create a second copy.

## 7. Check both datasets and retrieval

```bat
python scripts/rag_pipeline.py --status
python -m src.retrieval.retriever --dataset-id process_v1 "What were the reported symptoms in 2020?"
python -m src.retrieval.retriever --dataset-id who_historical_qa "What was WHO's historical advice about ventilation?"
```

Expect approved chunks for both dataset IDs. Retrieval prints text, source,
dataset ID and publication date (or unknown). It does not call DeepSeek and needs
no DeepSeek API key. An empty result can mean unreviewed records, a low similarity
score or no matching information; a health endpoint alone does not prove retrieval.

## 8. Test answer generation and the app

Keep your existing `DEEPSEEK_API_KEY` in the root `.env`. No key belongs in a CSV.

```bat
python -m src.chat.chatbot "What was WHO's historical advice about ventilation?"
```

This step calls DeepSeek and needs network access and an active API account.
Then start the usual services with `Ctrl + Shift + B`, open Expo Go, sign in and
ask the same question in Ask COVID AI. CSV citations keep the historical label.
Explicit latest/current questions still search approved news articles, so a
historical import does not manufacture up-to-date answers.

## Later runs and recovery

- You do not re-embed CSVs every time you start the app. Chroma persists locally.
- Re-running the same file with the same ID/settings reuses the stored chunks.
- The old `python -m src.embedding.embedder` entry point now delegates to this
  pipeline and accepts the same options; its default processes the manifest.
- A CSV import does not update itself when the publisher changes a website.
- For an intentionally revised/reviewed full CSV, `--reviewed --prune` updates
  the selected dataset and removes only its obsolete managed CSV vectors after
  successful writes. Without `--prune`, removed/changed rows may leave earlier
  historical vectors available. Keep the original backup for recovery.
- Interrupted runs are resumable. If a `.csv-index.lock` remains, verify no CSV
  process is running before manually removing that specific lock file.
- If model identity/settings change, use a separate collection and rebuild its
  data. Do not mix embeddings from different models even if dimensions match.
- Vector IDs and text are checked before legacy adoption. This environment cannot
  inspect your laptop's Chroma database or guarantee that all its vectors match.

## Tests

```bat
python -m pytest tests -q
```

Automated tests use a temporary real Chroma store and deterministic test vectors
to check persistence, cross-dataset isolation, repeated imports, legacy reuse,
review filtering, pruning and citation serialization without external API calls.
