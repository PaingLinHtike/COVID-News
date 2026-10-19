from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class HistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=10000)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    session_id: str = Field(..., min_length=1, max_length=120)
    history: List[HistoryMessage] = Field(default_factory=list, max_length=20)


class SourceResponse(BaseModel):
    title: str
    url: Optional[str] = None
    relevance_score: Optional[float] = None
    article_id: Optional[str] = None


class ChatResponse(BaseModel):
    answer: str
    session_id: str
    retrieval_query: str
    sources: List[SourceResponse]


class HealthResponse(BaseModel):
    status: str
    service: str


class MessageResponse(BaseModel):
    message: str


class ArticleIndexRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    content: str = Field(..., min_length=1, max_length=100000)
    url: str = Field(..., pattern=r"^https://", max_length=2048)
    source: str = Field(..., min_length=1, max_length=150)
    published_at: Optional[str] = Field(default=None, max_length=64)
    content_hash: str = Field(..., pattern=r"^[a-f0-9]{64}$")

