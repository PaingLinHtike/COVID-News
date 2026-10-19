import threading
import time
from pathlib import Path

import yaml

from src.generation.prompt_builder import estimate_tokens


PROJECT_ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = PROJECT_ROOT / "config" / "chat_config.yaml"


def load_chat_config():
    with open(CONFIG_PATH, "r", encoding="utf-8") as file:
        config = yaml.safe_load(file)

    required_settings = (
        "enable_history",
        "save_conversations",
        "history_max_messages",
        "history_max_tokens",
        "rewrite_followup_questions",
        "history_storage",
        "enable_sessions",
        "session_timeout_minutes",
        "enable_memory_summary",
        "enable_semantic_memory",
    )
    missing = [key for key in required_settings if config.get(key) is None]
    if missing:
        raise ValueError(
            "Missing chat configuration: " + ", ".join(missing)
        )

    if config["history_storage"] != "in_memory":
        raise ValueError("Only in-memory chat history is currently supported")
    if config["save_conversations"]:
        raise NotImplementedError("Persistent conversation storage is not implemented")
    if not isinstance(config["history_max_messages"], int) or config[
        "history_max_messages"
    ] <= 0:
        raise ValueError("history_max_messages must be a positive integer")
    if not isinstance(config["history_max_tokens"], int) or config[
        "history_max_tokens"
    ] <= 0:
        raise ValueError("history_max_tokens must be a positive integer")
    if config["session_timeout_minutes"] <= 0:
        raise ValueError("session_timeout_minutes must be positive")
    if config["enable_memory_summary"]:
        raise NotImplementedError("Memory summaries are not implemented")
    if config["enable_semantic_memory"]:
        raise NotImplementedError("Semantic memory is not implemented")

    return config


class ChatHistory:
    def __init__(self, config=None):
        self.config = config or load_chat_config()
        self._sessions = {}
        self._lock = threading.Lock()

    def _remove_expired_sessions(self, now):
        if not self.config["enable_sessions"]:
            return

        timeout_seconds = self.config["session_timeout_minutes"] * 60
        expired = [
            session_id
            for session_id, session in self._sessions.items()
            if now - session["updated_at"] >= timeout_seconds
        ]
        for session_id in expired:
            del self._sessions[session_id]

    def _trim_messages(self, messages):
        max_messages = self.config["history_max_messages"]
        max_tokens = self.config["history_max_tokens"]

        while len(messages) > max_messages:
            messages.pop(0)
        while messages and sum(
            estimate_tokens(message["content"]) for message in messages
        ) > max_tokens:
            messages.pop(0)

        if messages and messages[0]["role"] == "assistant":
            messages.pop(0)

    def add_message(self, session_id, role, content):
        if not self.config["enable_history"]:
            return
        if role not in {"user", "assistant"}:
            raise ValueError("role must be 'user' or 'assistant'")

        session_id = str(session_id).strip()
        content = content.strip()
        if not session_id:
            raise ValueError("session_id must not be empty")
        if not content:
            raise ValueError("message content must not be empty")

        now = time.monotonic()
        with self._lock:
            self._remove_expired_sessions(now)
            session = self._sessions.setdefault(
                session_id,
                {"messages": [], "updated_at": now},
            )
            session["messages"].append({"role": role, "content": content})
            self._trim_messages(session["messages"])
            session["updated_at"] = now

    def get_messages(self, session_id):
        if not self.config["enable_history"]:
            return []

        now = time.monotonic()
        with self._lock:
            self._remove_expired_sessions(now)
            session = self._sessions.get(str(session_id).strip())
            if not session:
                return []
            session["updated_at"] = now
            return [message.copy() for message in session["messages"]]

    def replace(self, session_id, messages):
        session_id = str(session_id).strip()
        if not session_id:
            raise ValueError("session_id must not be empty")
        normalized = []
        for message in messages:
            role = str(message.get("role", "")).strip()
            content = str(message.get("content", "")).strip()
            if role not in {"user", "assistant"} or not content:
                raise ValueError("history messages require a valid role and content")
            normalized.append({"role": role, "content": content})
        self._trim_messages(normalized)
        now = time.monotonic()
        with self._lock:
            self._remove_expired_sessions(now)
            self._sessions[session_id] = {"messages": normalized, "updated_at": now}

    def clear(self, session_id):
        with self._lock:
            self._sessions.pop(str(session_id).strip(), None)
