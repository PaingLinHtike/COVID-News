import argparse
import os
from pathlib import Path

import yaml
from dotenv import load_dotenv
from openai import OpenAI

from src.generation.prompt_builder import build_answer_prompt


PROJECT_ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = PROJECT_ROOT / "config" / "llm_config.yaml"


def load_llm_config():
    with open(CONFIG_PATH, "r", encoding="utf-8") as file:
        config = yaml.safe_load(file)

    required_settings = (
        "provider",
        "model",
        "api_key_env",
        "base_url",
        "temperature",
        "top_p",
        "max_output_tokens",
        "stop_sequences",
        "context_budget_tokens",
        "system_prompt",
        "answer_prompt",
        "rewrite_prompt",
        "timeout_seconds",
        "max_retries",
    )
    missing = [key for key in required_settings if config.get(key) is None]
    if missing:
        raise ValueError("Missing LLM configuration: " + ", ".join(missing))

    if config["provider"] != "deepseek":
        raise ValueError("Only the DeepSeek provider is currently supported")
    if not 0 <= config["temperature"] <= 2:
        raise ValueError("temperature must be between 0 and 2")
    if not 0 < config["top_p"] <= 1:
        raise ValueError("top_p must be greater than 0 and at most 1")
    if (
        not isinstance(config["max_output_tokens"], int)
        or config["max_output_tokens"] <= 0
    ):
        raise ValueError("max_output_tokens must be a positive integer")
    if (
        not isinstance(config["context_budget_tokens"], int)
        or config["context_budget_tokens"] <= 0
    ):
        raise ValueError("context_budget_tokens must be a positive integer")
    if not isinstance(config["max_retries"], int) or config["max_retries"] < 0:
        raise ValueError("max_retries must be a non-negative integer")

    return config


class LLMClient:
    def __init__(self, config=None, client=None):
        self.config = config or load_llm_config()

        if client is not None:
            self.client = client
            return

        load_dotenv(PROJECT_ROOT / ".env")
        api_key_name = self.config["api_key_env"]
        api_key = os.getenv(api_key_name)
        if not api_key:
            raise EnvironmentError(
                f"Missing API key. Set {api_key_name} in the environment or .env file."
            )

        self.client = OpenAI(
            api_key=api_key,
            base_url=self.config["base_url"],
            timeout=self.config["timeout_seconds"],
            max_retries=self.config["max_retries"],
        )

    def generate(self, prompt, system_prompt=None):
        prompt = prompt.strip()
        if not prompt:
            raise ValueError("prompt must not be empty")

        messages = []
        system_prompt = system_prompt or self.config["system_prompt"]
        if system_prompt.strip():
            messages.append({"role": "system", "content": system_prompt.strip()})
        messages.append({"role": "user", "content": prompt})

        request = {
            "model": self.config["model"],
            "messages": messages,
            "temperature": self.config["temperature"],
            "top_p": self.config["top_p"],
            "max_tokens": self.config["max_output_tokens"],
        }
        if self.config["stop_sequences"]:
            request["stop"] = self.config["stop_sequences"]

        response = self.client.chat.completions.create(**request)
        if not response.choices:
            raise RuntimeError("DeepSeek returned no response choices")

        answer = response.choices[0].message.content
        if not answer or not answer.strip():
            raise RuntimeError("DeepSeek returned an empty response")

        return answer.strip()

    def generate_answer(self, question, documents, chat_history=None):
        prompt = build_answer_prompt(
            question=question,
            documents=documents,
            config=self.config,
            chat_history=chat_history,
        )
        return self.generate(prompt)


def generate_answer(question, documents, chat_history=None):
    return LLMClient().generate_answer(
        question=question,
        documents=documents,
        chat_history=chat_history,
    )


def main():
    from src.retrieval.retriever import VectorRetriever

    parser = argparse.ArgumentParser(
        description="Retrieve context and generate a grounded answer"
    )
    parser.add_argument("question", nargs="+", help="Question to answer")
    args = parser.parse_args()

    question = " ".join(args.question)
    documents = VectorRetriever().retrieve(question)
    answer = generate_answer(question, documents)

    print(f"Question: {question}\n")
    print(f"Answer:\n{answer}")
    if documents:
        print("\nSources:")
        for index, document in enumerate(documents, start=1):
            source = document.metadata.get("source", "Unknown source")
            url = document.metadata.get("url", "")
            print(f"[{index}] {source}{f' - {url}' if url else ''}")


if __name__ == "__main__":
    main()
