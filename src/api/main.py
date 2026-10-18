from fastapi import FastAPI

from src.api.routes import router


app = FastAPI(
    title="RAG Chatbot API",
    description="Internal API used by the Laravel backend to query the RAG chatbot.",
    version="1.0.0",
)

app.include_router(router, prefix="/api")


@app.get("/")
def root():
    return {
        "service": "RAG Chatbot API",
        "health": "/api/health",
        "docs": "/docs",
    }
