import pandas as pd

DATA_PATH = "data/raw/news.csv"
OUTPUT_PATH = "data/processed/process_v1.csv"

def load_csv():
    print("DOCUMENT LOADING")
    print("*"*50)
    df = pd.read_csv(DATA_PATH)
    return df

documents = load_csv().dropna()
documents = documents.drop(columns=["wrong_answer"])
documents.to_csv(OUTPUT_PATH, index=False, encoding="utf-8-sig")