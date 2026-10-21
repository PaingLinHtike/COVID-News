from types import SimpleNamespace
from pathlib import Path

import yaml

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


def test_answer_prompt_uses_direct_language_for_historical_results():
    config_path = Path(__file__).resolve().parents[1] / "config" / "llm_config.yaml"
    config = yaml.safe_load(config_path.read_text(encoding="utf-8"))
    prompt = config["answer_prompt"]
    assert "Start with the answer itself" in prompt
    assert "Never begin with metadata wording" in prompt
    assert "short caution at the end" in prompt


def test_historical_articles_are_not_labeled_current_in_llm_context():
    context = format_context([SimpleNamespace(page_content="Old news", metadata={
        "record_type": "article", "historical": True, "published_at": "2021-03-15",
    })], 1000)
    assert "HISTORICAL APPROVED ARTICLE" in context
    assert "CURRENT APPROVED NEWS" not in context
