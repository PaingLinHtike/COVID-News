import logging
import threading

from fastapi import APIRouter, HTTPException, status
from starlette.concurrency import run_in_threadpool

from src.api.schemas import (
    ChatRequest,
    ChatResponse,
    HealthResponse,
    MessageResponse,
    SourceResponse,
)
from src.chat.chatbot import Chatbot


logger = logging.getLogger(__name__)
router = APIRouter()

_chatbot = None
_chatbot_lock = threading.Lock()
_request_lock = threading.Lock()


def get_chatbot():
    global _chatbot

    if _chatbot is None:
        with _chatbot_lock:
            if _chatbot is None:
                _chatbot = Chatbot()
    return _chatbot


def run_chat(message, session_id):
    # SentenceTransformer and the in-memory history are shared by requests.
    # Serialising access avoids model/session races in the first deployment.
    with _request_lock:
        return get_chatbot().ask(message, session_id=session_id)


def serialize_sources(documents):
    sources = []

    for document in documents:
        metadata = document.metadata or {}
        title = str(metadata.get("source") or "Unknown source")
        url_value = metadata.get("url")
        url = str(url_value).strip() if url_value else None
        score = metadata.get("relevance_score")
        sources.append(
            SourceResponse(
                title=title,
                url=url,
                relevance_score=float(score) if score is not None else None,
            )
        )

    return sources


@router.get("/health", response_model=HealthResponse)
def health():
    return HealthResponse(status="ok", service="rag-chatbot")


@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    message = request.message.strip()
    session_id = request.session_id.strip()
    if not message or not session_id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="message and session_id must not be blank.",
        )

    try:
        result = await run_in_threadpool(
            run_chat,
            message,
            session_id,
        )
    except (EnvironmentError, FileNotFoundError, NotImplementedError, ValueError) as error:
        logger.exception("RAG chatbot configuration error")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error
    except Exception as error:
        logger.exception("RAG chatbot request failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The chatbot could not generate an answer.",
        ) from error

    return ChatResponse(
        answer=result["answer"],
        session_id=result["session_id"],
        retrieval_query=result["retrieval_query"],
        sources=serialize_sources(result["documents"]),
    )


@router.delete("/chat/sessions/{session_id}", response_model=MessageResponse)
async def clear_chat_session(session_id: str):
    session_id = session_id.strip()
    if not session_id or len(session_id) > 120:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="session_id must contain between 1 and 120 characters.",
        )

    try:
        chatbot = await run_in_threadpool(get_chatbot)
        await run_in_threadpool(chatbot.history.clear, session_id)
    except Exception as error:
        logger.exception("Unable to clear chatbot session")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The chatbot session could not be cleared.",
        ) from error

    return MessageResponse(message="Conversation history cleared.")
