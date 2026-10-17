import pandas as pd
from langchain_core.documents import Document

DATA_PATH = "data/raw/news.csv"
OUTPUT_PATH = "data/processed/process_v1.csv"

# Load Raw Data
def load_csv():
    print("DOCUMENT LOADING")
    print("*"*50)
    df = pd.read_csv(DATA_PATH)
    return df

documents = load_csv().dropna()
documents = documents.drop(columns=["wrong_answer"])
documents.to_csv(OUTPUT_PATH, index=False, encoding="utf-8-sig")

# Load Processed Data into Langchain Documents 
def load_processed_data():
    print("PROCESSING DATA")
    print("*"*50)
    df = pd.read_csv(OUTPUT_PATH)

    langchain_documents = []

    for index, row in load_processed_data().iterrows():
        document = Document(
            page_content=(
                f"Question: {row["question"]}\n"
                f"Answer: {row["answer"]}\n"
            ),
            metadata={
                "index": int(index),
                "source": row["source"],
                "url": row["url"],
                "question": row["question"],
            }
        )
        langchain_documents.append(document)

        return langchain_documents

