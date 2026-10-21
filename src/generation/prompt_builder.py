from math import ceil


def estimate_tokens(text):
    return max(1, ceil(len(text) / 4))


def format_chat_history(chat_history=None):
    if not chat_history:
        return "No previous conversation."
    if isinstance(chat_history, str):
        return chat_history.strip()

    formatted_messages = []
    for message in chat_history:
        if not isinstance(message, dict):
            raise TypeError("Each chat history message must be a dictionary")

        role = str(message.get("role", "unknown")).capitalize()
        content = str(message.get("content", "")).strip()
        if content:
            formatted_messages.append(f"{role}: {content}")

    return "\n".join(formatted_messages) or "No previous conversation."


def format_context(documents, token_budget):
    if not isinstance(token_budget, int) or token_budget <= 0:
        raise ValueError("context_budget_tokens must be a positive integer")

    context_blocks = []
    tokens_used = 0

    for index, document in enumerate(documents, start=1):
        metadata = document.metadata or {}
        source = metadata.get("source", "Unknown source")
        url = metadata.get("url", "")
        record_type = metadata.get("record_type")
        historical = bool(metadata.get("historical"))
        content_label = ("HISTORICAL APPROVED ARTICLE" if record_type == "article" else "HISTORICAL REVIEWED KNOWLEDGE") if historical else "CURRENT APPROVED NEWS"
        if metadata.get("content_status") == "superseded":
            content_label = "SUPERSEDED GUIDANCE — HISTORICAL CONTEXT ONLY"

        header = f"[{index}] {content_label}\nSource: {source}"
        if metadata.get("published_at"):
            header += f"\nPublished: {metadata['published_at']}"
        if url:
            header += f"\nURL: {url}"
        block = f"{header}\n{document.page_content.strip()}"
        block_tokens = estimate_tokens(block)

        if tokens_used + block_tokens > token_budget:
            break

        context_blocks.append(block)
        tokens_used += block_tokens

    if not context_blocks:
        return "No relevant context was retrieved."

    return "\n\n".join(context_blocks)


def build_answer_prompt(question, documents, config, chat_history=None):
    question = question.strip()
    if not question:
        raise ValueError("question must not be empty")

    context = format_context(documents, config["context_budget_tokens"])
    history = format_chat_history(chat_history)
    return config["answer_prompt"].format(
        chat_history=history,
        context=context,
        question=question,
    ).strip()


def build_rewrite_prompt(question, config, chat_history):
    question = question.strip()
    if not question:
        raise ValueError("question must not be empty")

    return config["rewrite_prompt"].format(
        chat_history=format_chat_history(chat_history),
        question=question,
    ).strip()
