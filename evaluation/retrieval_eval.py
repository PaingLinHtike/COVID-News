import argparse

from evaluation.common import load_evaluation_cases, save_results
from src.retrieval.retriever import VectorRetriever


def evaluate_retrieval(cases, retriever):
    results = []

    for case in cases:
        documents = retriever.retrieve(case["query"])
        retrieved_indices = [
            document.metadata.get("index") for document in documents
        ]

        relevant_indices = set(case["relevant_indices"])
        rank = next(
            (
                index
                for index, document_index in enumerate(retrieved_indices, start=1)
                if document_index in relevant_indices
            ),
            None,
        )

        result = {
            "id": case["id"],
            "query": case["query"],
            "expected_index": case["expected_index"],
            "relevant_indices": case["relevant_indices"],
            "retrieved_indices": retrieved_indices,
            "rank": rank,
            "hit_at_1": rank == 1,
            "hit_at_k": rank is not None,
            "reciprocal_rank": 1 / rank if rank else 0.0,
        }
        results.append(result)

        rank_label = rank if rank is not None else "miss"
        print(f"{case['id']}: rank={rank_label}")

    count = len(results)
    k = retriever.retriever_config["k"]
    metrics = {
        "cases": count,
        "k": k,
        "hit_at_1": sum(result["hit_at_1"] for result in results) / count,
        "hit_at_k": sum(result["hit_at_k"] for result in results) / count,
        "mrr": sum(result["reciprocal_rank"] for result in results) / count,
    }
    return {"metrics": metrics, "results": results}


def print_summary(metrics):
    print("\nRetrieval Accuracy")
    print(f"Cases: {metrics['cases']}")
    print(f"Hit@1: {metrics['hit_at_1']:.2%}")
    print(f"Hit@{metrics['k']}: {metrics['hit_at_k']:.2%}")
    print(f"MRR:   {metrics['mrr']:.4f}")


def main():
    parser = argparse.ArgumentParser(description="Evaluate retrieval accuracy")
    parser.add_argument("--cases", default=None, help="Evaluation YAML path")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--output", default=None, help="Optional JSON output path")
    args = parser.parse_args()

    cases = load_evaluation_cases(path=args.cases, limit=args.limit)
    report = evaluate_retrieval(cases, VectorRetriever())
    print_summary(report["metrics"])

    if args.output:
        save_results(args.output, report)
        print(f"Results saved to {args.output}")


if __name__ == "__main__":
    main()
