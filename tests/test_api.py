from fastapi.testclient import TestClient
from langchain_core.documents import Document

from src.api import routes
from src.api.main import app


class FakeHistory:
    def __init__(self):
        self.cleared = []
        self.replaced = []

    def clear(self, session_id):
        self.cleared.append(session_id)

    def replace(self, session_id, messages):
        self.replaced.append((session_id, messages))


class FakeChatbot:
    def __init__(self):
        self.history = FakeHistory()

    def ask(self, message, session_id):
        return {
            "answer": "A grounded test answer [1].",
            "documents": [
                Document(
                    page_content="Test context",
                    metadata={
                        "source": "Test guidance",
                        "url": "https://example.com/guidance",
                        "relevance_score": 0.9,
                    },
                )
            ],
            "retrieval_query": message,
            "session_id": session_id,
        }


def test_chat_returns_answer_and_sources(monkeypatch):
    fake_chatbot = FakeChatbot()
    monkeypatch.setattr(routes, "_chatbot", fake_chatbot)
    client = TestClient(app)

    response = client.post(
        "/api/chat",
        json={"message": "Who should get a booster?", "session_id": "chat-123"},
    )

    assert response.status_code == 200
    assert response.json()["answer"] == "A grounded test answer [1]."
    assert response.json()["sources"][0]["title"] == "Test guidance"
    assert fake_chatbot.history.replaced == [("chat-123", [])]


def test_chat_restores_persisted_history_before_answering(monkeypatch):
    fake_chatbot = FakeChatbot()
    monkeypatch.setattr(routes, "_chatbot", fake_chatbot)
    client = TestClient(app)
    history = [
        {"role": "user", "content": "What are the symptoms?"},
        {"role": "assistant", "content": "Fever and cough are common."},
    ]

    response = client.post(
        "/api/chat",
        json={"message": "What about fatigue?", "session_id": "chat-123", "history": history},
    )

    assert response.status_code == 200
    assert fake_chatbot.history.replaced == [("chat-123", history)]


def test_clear_session_clears_chat_history(monkeypatch):
    fake_chatbot = FakeChatbot()
    monkeypatch.setattr(routes, "_chatbot", fake_chatbot)
    client = TestClient(app)

    response = client.delete("/api/chat/sessions/chat-123")

    assert response.status_code == 200
    assert fake_chatbot.history.cleared == ["chat-123"]
