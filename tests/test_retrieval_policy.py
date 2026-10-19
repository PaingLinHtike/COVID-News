from datetime import datetime, timedelta, timezone

from src.retrieval.retriever import VectorRetriever


def test_current_question_detection_is_explicit():
    assert VectorRetriever._is_time_sensitive("What is the latest COVID guidance?")
    assert VectorRetriever._is_time_sensitive("Any update this month?")
    assert not VectorRetriever._is_time_sensitive("What are common symptoms?")


def test_expired_knowledge_is_rejected_even_before_vector_cleanup():
    past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    future = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    assert VectorRetriever._is_expired(past)
    assert not VectorRetriever._is_expired(future)
    assert not VectorRetriever._is_expired(None)
