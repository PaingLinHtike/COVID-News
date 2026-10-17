import argparse
import re
from collections import Counter

from langchain_core.documents import Document
from sentence_transformers import SentenceTransformer

from evaluation.common import (
    add_reference_fields,
    load_evaluation_cases,
    load_reference_data,
    save_results,
)
from src.embedding.embedder import load_embedding_config, resolve_device
from src.generation.llm_client import LLMClient


def normalized_tokens(text):
    return re.findall(r"[a-z0-9]+", text.lower())


def token_f1(prediction, reference):
    prediction_tokens = normalized_tokens(prediction)
    reference_tokens = normalized_tokens(reference)
    if not prediction_tokens or not reference_tokens:
        return 0.0

    overlap = sum(
        (Counter(prediction_tokens) & Counter(reference_tokens)).values()
    )
    if overlap == 0:
        return 0.0

    precision = overlap / len(prediction_tokens)
    recall = overlap / len(reference_tokens)
    return 2 * precision * recall / (precision + recall)


def semantic_scores(results):
    config = load_embedding_config()
    device = resolve_device(config["device"])
    model = SentenceTransformer(config["model"], device=device)

    texts = []
    for result in results:
        texts.extend(
            [
                f"passage: {result['generated_answer']}",
                f"passage: {result['reference_answer']}",
            ]
        )

    embeddings = model.encode(
        texts,
        batch_size=config["batch_size"],
        normalize_embeddings=True,
        show_progress_bar=False,
        convert_to_numpy=True,
    )
    return [
        float(embeddings[index] @ embeddings[index + 1])
        for index in range(0, len(embeddings), 2)
    ]


def evaluate_answers(cases, llm_client, semantic_threshold):
    results = []

    for case in cases:
        oracle_document = Document(
            page_content=(
                f"Question: {case['reference_question']}\n"
                f"Answer: {case['reference_answer']}"
            ),
            metadata={"source": case["source"], "url": case["url"]},
        )
        generated_answer = llm_client.generate_answer(
            question=case["query"],
            documents=[oracle_document],
        )
        results.append(
            {
                "id": case["id"],
                "query": case["query"],
                "reference_answer": case["reference_answer"],
                "generated_answer": generated_answer,
                "token_f1": token_f1(
                    generated_answer,
                    case["reference_answer"],
                ),
            }
        )
        print(f"{case['id']}: answer generated")

    for result, semantic_score in zip(results, semantic_scores(results)):
        result["semantic_similarity"] = semantic_score
        result["semantic_pass"] = semantic_score >= semantic_threshold

    count = len(results)
    metrics = {
        "cases": count,
        "average_token_f1": sum(
            result["token_f1"] for result in results
        ) / count,
        "average_semantic_similarity": sum(
            result["semantic_similarity"] for result in results
        ) / count,
        "semantic_threshold": semantic_threshold,
        "semantic_pass_rate": sum(
            result["semantic_pass"] for result in results
        ) / count,
    }
    return {"metrics": metrics, "results": results}


def print_summary(metrics):
    print("\nAnswer Accuracy (oracle context)")
    print(f"Cases: {metrics['cases']}")
    print(f"Average token F1: {metrics['average_token_f1']:.4f}")
    print(
        "Average semantic similarity: "
        f"{metrics['average_semantic_similarity']:.4f}"
    )
    print(
        f"Semantic pass rate (>= {metrics['semantic_threshold']:.2f}): "
        f"{metrics['semantic_pass_rate']:.2%}"
    )


def main():
    parser = argparse.ArgumentParser(description="Evaluate answer accuracy")
    parser.add_argument("--cases", default=None, help="Evaluation YAML path")
    parser.add_argument(
        "--limit",
        type=int,
        default=5,
        help="Number of cases to run; each case calls the LLM",
    )
    parser.add_argument("--semantic-threshold", type=float, default=0.75)
    parser.add_argument("--output", default=None, help="Optional JSON output path")
    args = parser.parse_args()

    if not 0 <= args.semantic_threshold <= 1:
        parser.error("--semantic-threshold must be between 0 and 1")

    cases = load_evaluation_cases(path=args.cases, limit=args.limit)
    cases = add_reference_fields(cases, load_reference_data())
    report = evaluate_answers(cases, LLMClient(), args.semantic_threshold)
    print_summary(report["metrics"])

    if args.output:
        save_results(args.output, report)
        print(f"Results saved to {args.output}")


if __name__ == "__main__":
    main()
