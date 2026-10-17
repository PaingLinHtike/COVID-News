from src.generation.prompt_builder import build_rewrite_prompt


REWRITE_SYSTEM_PROMPT = (
    "Rewrite the user's follow-up question as one self-contained search query. "
    "Return only the rewritten query without explanation or quotation marks."
)


class QueryRewriter:
    def __init__(self, llm_client):
        self.llm_client = llm_client

    def rewrite(self, question, chat_history):
        question = question.strip()
        if not question:
            raise ValueError("question must not be empty")
        if not chat_history:
            return question

        prompt = build_rewrite_prompt(
            question=question,
            config=self.llm_client.config,
            chat_history=chat_history,
        )
        rewritten = self.llm_client.generate(
            prompt,
            system_prompt=REWRITE_SYSTEM_PROMPT,
        ).strip()
        return rewritten or question
