import yaml
from pathlib import Path
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

# ==================================
# LOAD CHUNKING CONFIGURATION
# ==================================

def load_chunking_config():
    config_path = (
        Path(__file__).resolve().parents[2]
        / "config"
        / "chunking_config.yaml"
    )

    with open(config_path, "r", encoding="utf-8") as file:
        config = yaml.safe_load(file)

    return config


# ==================================
# CHUNK DOCUMENTS
# ==================================

def chunk_documents(documents, tokenizer, *, document_prefix="", model_max_tokens=None):

    # Load settings from YAML
    config = load_chunking_config()

    max_tokens = config["chunk_size"]
    overlap_tokens = config["chunk_overlap"]

    if not isinstance(max_tokens, int) or max_tokens <= 0:
        raise ValueError("chunk_size must be a positive integer")

    if not isinstance(overlap_tokens, int) or overlap_tokens < 0:
        raise ValueError("chunk_overlap must be a non-negative integer")

    if model_max_tokens is not None:
        prefix_size = len(tokenizer.encode(document_prefix, add_special_tokens=False))
        max_tokens = min(max_tokens, int(model_max_tokens) - prefix_size - 8)
        if max_tokens <= 20:
            raise ValueError("Embedding model has insufficient token capacity")

    # Count tokens including special tokens
    def count_tokens(text):
        return len(tokenizer.encode(
            text,
            add_special_tokens=True,
            truncation=False
        ))

    # Count tokens without special tokens
    def count_body_tokens(text):
        return len(tokenizer.encode(
            text,
            add_special_tokens=False,
            truncation=False
        ))

    all_chunks = []

    for doc in documents:

        # Extract question and answer
        question = doc.metadata["question"]

        if "\nAnswer: " not in doc.page_content:
            raise ValueError(
                f"Missing Answer separator in row: "
                f"{doc.metadata.get('row_id', 'unknown')}"
            )

        answer = doc.page_content.split("\nAnswer: ", 1)[1]

        # Repeat this prefix in every chunk
        prefix = f"Question: {question}\nAnswer: "

        # ==================================
        # SHORT Q&A - KEEP TOGETHER
        # ==================================

        if count_tokens(doc.page_content) <= max_tokens:
            answer_parts = [answer]

        # ==================================
        # LONG Q&A - SPLIT ANSWER ONLY
        # ==================================

        else:

            # Reserve tokens for repeated question
            answer_budget = (
                max_tokens - count_tokens(prefix) - 12
            )

            if answer_budget <= 20:
                raise ValueError(
                    f"Question too long: "
                    f"{doc.metadata.get('row_id', 'unknown')}"
                )

            splitter = RecursiveCharacterTextSplitter(
                chunk_size=answer_budget,
                chunk_overlap=min(
                    overlap_tokens,
                    answer_budget // 5
                ),
                length_function=count_body_tokens,
                separators=["\n\n", "\n", ". ", " ", ""]
            )

            answer_parts = splitter.split_text(answer)

        # ==================================
        # CREATE LANGCHAIN CHUNKS
        # ==================================

        for i, part in enumerate(answer_parts):

            # Repeat question for every answer part
            content = prefix + part

            # Verify maximum token limit
            if model_max_tokens is not None and count_tokens(document_prefix + content) > model_max_tokens:
                raise ValueError("Chunk plus document prefix exceeds the embedding model token limit")
            if count_tokens(content) > max_tokens:
                raise ValueError(
                    f"Chunk exceeds token budget: "
                    f"{doc.metadata.get('row_id', 'unknown')}"
                )

            chunk = Document(
                page_content=content,
                metadata={
                    **doc.metadata,
                    "chunk_index": i,
                    "chunk_total": len(answer_parts)
                }
            )

            all_chunks.append(chunk)

    return all_chunks



# ==================================
# TEST CHUNKING
# ==================================

if __name__ == "__main__":

    from src.ingestion.loader import load_processed_data
    from transformers import AutoTokenizer

    # Step 1: Load processed CSV data
    documents = load_processed_data()

    # Step 2: Load embedding model tokenizer
    tokenizer = AutoTokenizer.from_pretrained(
        "intfloat/multilingual-e5-small"
    )

    # Step 3: Chunk documents
    chunks = chunk_documents(
        documents=documents,
        tokenizer=tokenizer
    )

    # Step 4: Display results
    print("Total documents:", len(documents))
    print("Total chunks:", len(chunks))

    if chunks:
        print("\nFirst Chunk Content:")
        print(chunks[0].page_content)

        print("\nFirst Chunk Metadata:")
        print(chunks[0].metadata)
