from types import SimpleNamespace

from src.generation.prompt_builder import format_context


def test_context_distinguishes_current_news_from_historical_knowledge():
    documents = [
        SimpleNamespace(page_content="Current article text", metadata={
            "record_type": "article", "source": "Current Publisher", "published_at": "2026-10-19T00:00:00Z",
        }),
        SimpleNamespace(page_content="Historical answer text", metadata={
            "record_type": "knowledge_entry", "historical": True, "source": "Historical Publisher",
        }),
    ]
    context = format_context(documents, 1000)
    assert "CURRENT APPROVED NEWS" in context
    assert "HISTORICAL REVIEWED KNOWLEDGE" in context
    assert "Published: 2026-10-19T00:00:00Z" in context
