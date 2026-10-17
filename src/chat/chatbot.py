import argparse
import uuid

from src.chat.history import ChatHistory, load_chat_config
from src.chat.query_rewriter import QueryRewriter
from src.generation.llm_client import LLMClient
from src.retrieval.retriever import VectorRetriever


class Chatbot:
    def __init__(
        self,
        retriever=None,
        llm_client=None,
        history=None,
        query_rewriter=None,
    ):
        self.config = load_chat_config()
        self.llm_client = llm_client or LLMClient()
        self.retriever = retriever or VectorRetriever()
        self.history = history or ChatHistory(self.config)
        self.query_rewriter = query_rewriter or QueryRewriter(self.llm_client)

    def ask(self, question, session_id="default"):
        question = question.strip()
        if not question:
            raise ValueError("question must not be empty")

        previous_messages = self.history.get_messages(session_id)
        retrieval_query = question
        if self.config["rewrite_followup_questions"] and previous_messages:
            retrieval_query = self.query_rewriter.rewrite(
                question,
                previous_messages,
            )

        documents = self.retriever.retrieve(retrieval_query)
        answer = self.llm_client.generate_answer(
            question=question,
            documents=documents,
            chat_history=previous_messages,
        )

        self.history.add_message(session_id, "user", question)
        self.history.add_message(session_id, "assistant", answer)

        return {
            "answer": answer,
            "documents": documents,
            "retrieval_query": retrieval_query,
            "session_id": session_id,
        }


def print_response(response):
    retrieval_query = response["retrieval_query"]
    print(f"\nAssistant: {response['answer']}")
    print(f"\nRetrieval query: {retrieval_query}")

    documents = response["documents"]
    if documents:
        print("Sources:")
        for index, document in enumerate(documents, start=1):
            source = document.metadata.get("source", "Unknown source")
            url = document.metadata.get("url", "")
            suffix = f" - {url}" if url else ""
            print(f"[{index}] {source}{suffix}")


def run_interactive_chat(session_id):
    chatbot = Chatbot()
    print(f"Chat session: {session_id}")
    print("Commands: /history, /clear, /exit")

    while True:
        try:
            question = input("\nYou: ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nChat ended.")
            break

        if not question:
            continue
        if question.lower() in {"/exit", "exit", "quit"}:
            print("Chat ended.")
            break
        if question.lower() == "/clear":
            chatbot.history.clear(session_id)
            print("History cleared.")
            continue
        if question.lower() == "/history":
            messages = chatbot.history.get_messages(session_id)
            if not messages:
                print("History is empty.")
            for message in messages:
                print(f"{message['role'].capitalize()}: {message['content']}")
            continue

        print_response(chatbot.ask(question, session_id=session_id))


def main():
    parser = argparse.ArgumentParser(description="Run the conversational RAG chatbot")
    parser.add_argument(
        "--session",
        default=None,
        help="Session ID; a temporary ID is generated when omitted",
    )
    parser.add_argument(
        "question",
        nargs="*",
        help="Optional single question; omit it to start interactive chat",
    )
    args = parser.parse_args()

    session_id = args.session or str(uuid.uuid4())
    if args.question:
        chatbot = Chatbot()
        print_response(chatbot.ask(" ".join(args.question), session_id=session_id))
        return

    run_interactive_chat(session_id)


if __name__ == "__main__":
    main()
