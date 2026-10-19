import logging
import threading

from fastapi import APIRouter, HTTPException, status, Header, Depends
import os
import secrets
from uuid import UUID
from starlette.concurrency import run_in_threadpool

from src.api.schemas import (
    ChatRequest,
    ChatResponse,
    HealthResponse,
    MessageResponse,
    SourceResponse,
)
from src.api.schemas import ArticleIndexRequest
from src.api.schemas import KnowledgeIndexRequest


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
                from src.chat.chatbot import Chatbot
                _chatbot = Chatbot()
    return _chatbot


def run_chat(message, session_id, history=None):
    # SentenceTransformer and the in-memory history are shared by requests.
    # Serialising access avoids model/session races in the first deployment.
    with _request_lock:
        chatbot = get_chatbot()
        if history is not None:
            chatbot.history.replace(session_id, history)
        return chatbot.ask(message, session_id=session_id)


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
                title=str(metadata.get("title") or title),
                url=url,
                relevance_score=float(score) if score is not None else None,
                article_id=metadata.get("article_id"),
                knowledge_entry_id=metadata.get("knowledge_entry_id"),
                record_type=metadata.get("record_type"),
                record_id=metadata.get("record_id"),
                published_at=metadata.get("published_at") or None,
                historical=bool(metadata.get("historical", False)),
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
            [item.model_dump() for item in request.history],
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


def require_ingest_token(x_rag_token: str = Header(default="")):
    expected = os.getenv("RAG_INGEST_TOKEN", "")
    if not expected or not secrets.compare_digest(expected, x_rag_token):
        raise HTTPException(status_code=403, detail="Invalid indexing credential.")


_news_index = None


def change_record(record_type, record_id, payload=None):
    global _news_index
    # Serialize collection/model writes with retrieval in this single-worker deployment.
    with _request_lock:
        if _news_index is None:
            from src.ingestion.news_index import NewsIndex
            _news_index = NewsIndex()
        if record_type == "article" and payload is None:
            _news_index.remove(str(record_id))
        elif record_type == "article":
            _news_index.upsert(str(record_id), payload)
        elif payload is None:
            _news_index.remove_knowledge(str(record_id))
        else:
            _news_index.upsert_knowledge(str(record_id), payload)


def list_index_records():
    global _news_index
    with _request_lock:
        if _news_index is None:
            from src.ingestion.news_index import NewsIndex
            _news_index = NewsIndex()
        return _news_index.records()


@router.put("/articles/{article_id}", dependencies=[Depends(require_ingest_token)])
async def index_article(article_id: UUID, request: ArticleIndexRequest):
    try:
        await run_in_threadpool(change_record, "article", article_id, request.model_dump(mode="json"))
    except Exception as error:
        logger.exception("Article indexing failed")
        raise HTTPException(status_code=503, detail="Indexing unavailable; retry later.") from error
    return {"status": "ok", "article_id": str(article_id)}


@router.delete("/articles/{article_id}", dependencies=[Depends(require_ingest_token)])
async def remove_article(article_id: UUID):
    try:
        await run_in_threadpool(change_record, "article", article_id)
    except Exception as error:
        logger.exception("Article removal failed")
        raise HTTPException(status_code=503, detail="Indexing unavailable; retry later.") from error
    return {"status": "ok", "article_id": str(article_id)}


@router.put("/knowledge/{entry_id}", dependencies=[Depends(require_ingest_token)])
async def index_knowledge(entry_id: UUID, request: KnowledgeIndexRequest):
    try:
        await run_in_threadpool(change_record, "knowledge_entry", entry_id, request.model_dump(mode="json"))
    except Exception as error:
        logger.exception("Knowledge indexing failed")
        raise HTTPException(status_code=503, detail="Indexing unavailable; retry later.") from error
    return {"status": "ok", "knowledge_entry_id": str(entry_id)}


@router.delete("/knowledge/{entry_id}", dependencies=[Depends(require_ingest_token)])
async def remove_knowledge(entry_id: UUID):
    try:
        await run_in_threadpool(change_record, "knowledge_entry", entry_id)
    except Exception as error:
        logger.exception("Knowledge removal failed")
        raise HTTPException(status_code=503, detail="Indexing unavailable; retry later.") from error
    return {"status": "ok", "knowledge_entry_id": str(entry_id)}


@router.get("/index/records", dependencies=[Depends(require_ingest_token)])
async def indexed_records():
    try:
        records = await run_in_threadpool(list_index_records)
    except Exception as error:
        logger.exception("Unable to inspect indexed records")
        raise HTTPException(status_code=503, detail="Index inspection unavailable; retry later.") from error
    return {"status": "ok", "records": records}

