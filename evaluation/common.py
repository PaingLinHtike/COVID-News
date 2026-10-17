import json
from pathlib import Path

import pandas as pd
import yaml


PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CASES_PATH = PROJECT_ROOT / "evaluation" / "eval_cases.yaml"
REFERENCE_DATA_PATH = PROJECT_ROOT / "data" / "processed" / "process_v1.csv"


def load_evaluation_cases(path=None, limit=None):
    path = path or DEFAULT_CASES_PATH
    with open(path, "r", encoding="utf-8") as file:
        cases = yaml.safe_load(file)

    if not isinstance(cases, list) or not cases:
        raise ValueError("Evaluation cases must be a non-empty list")

    required = {"id", "query", "expected_index"}
    for case in cases:
        missing = required - set(case)
        if missing:
            raise ValueError(
                f"Evaluation case is missing: {', '.join(sorted(missing))}"
            )

        case.setdefault("relevant_indices", [case["expected_index"]])

    if limit is not None and limit <= 0:
        raise ValueError("limit must be a positive integer")

    return cases[:limit] if limit is not None else cases


def load_reference_data(path=REFERENCE_DATA_PATH):
    return pd.read_csv(path)


def add_reference_fields(cases, reference_data):
    enriched = []
    for case in cases:
        index = case["expected_index"]
        if index not in reference_data.index:
            raise ValueError(f"Reference row {index} does not exist")

        row = reference_data.loc[index]
        enriched.append(
            {
                **case,
                "reference_question": row["question"],
                "reference_answer": row["answer"],
                "source": row["source"],
                "url": row["url"],
            }
        )
    return enriched


def save_results(path, payload):
    output_path = Path(path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(payload, file, indent=2, ensure_ascii=False)
