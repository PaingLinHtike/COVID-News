from unittest.mock import Mock
from fastapi.testclient import TestClient
from src.api.main import app
from src.api import routes

ARTICLE_ID = '22222222-2222-4222-8222-222222222222'
PAYLOAD = {'title': 'Fictional COVID study', 'content': 'Fictional summary', 'url': 'https://example.org/article', 'source': 'Example', 'content_hash': 'a' * 64}


def test_indexing_requires_secret_and_validates_content(monkeypatch):
    monkeypatch.setenv('RAG_INGEST_TOKEN', 'test-only-index-key')
    index = Mock()
    monkeypatch.setattr(routes, '_news_index', index)
    client = TestClient(app)
    url = '/api/articles/' + ARTICLE_ID
    assert client.put(url, json=PAYLOAD).status_code == 403
    assert client.delete(url).status_code == 403
    headers = {'X-RAG-Token': 'test-only-index-key'}
    assert client.put(url, json={**PAYLOAD, 'url': 'file:///private'}, headers=headers).status_code == 422
    assert client.put(url, json=PAYLOAD, headers=headers).status_code == 200
    index.upsert.assert_called_once_with(ARTICLE_ID, {**PAYLOAD, 'content_status': 'current', 'source_id': None, 'published_at': None})
    assert client.delete(url, headers=headers).status_code == 200
    index.remove.assert_called_once_with(ARTICLE_ID)
    monkeypatch.delenv('RAG_INGEST_TOKEN')
    assert client.put(url, json=PAYLOAD, headers=headers).status_code == 403


def test_indexing_failures_are_retryable_and_do_not_report_success(monkeypatch):
    monkeypatch.setenv('RAG_INGEST_TOKEN', 'test-only-index-key')
    index = Mock()
    index.upsert.side_effect = RuntimeError('Database unavailable')
    monkeypatch.setattr(routes, '_news_index', index)
    response = TestClient(app).put('/api/articles/' + ARTICLE_ID, json=PAYLOAD, headers={'X-RAG-Token': 'test-only-index-key'})
    assert response.status_code == 503
    assert response.json()['detail'] == 'Indexing unavailable; retry later.'


def test_knowledge_indexing_and_inventory_require_the_internal_secret(monkeypatch):
    monkeypatch.setenv('RAG_INGEST_TOKEN', 'test-only-index-key')
    index = Mock()
    index.records.return_value = [{
        'record_type': 'knowledge_entry',
        'record_id': ARTICLE_ID,
        'content_hash': 'b' * 64,
    }]
    monkeypatch.setattr(routes, '_news_index', index)
    client = TestClient(app)
    payload = {
        'question': 'What are historical symptoms?',
        'answer': 'A reviewed historical answer.',
        'source_id': 1,
        'source_document_id': '33333333-3333-4333-8333-333333333333',
        'source_title': 'Example Agency',
        'source_url': 'https://example.org/faq',
        'historical': True,
        'content_hash': 'b' * 64,
    }
    url = '/api/knowledge/' + ARTICLE_ID
    headers = {'X-RAG-Token': 'test-only-index-key'}
    assert client.put(url, json=payload).status_code == 403
    assert client.put(url, json=payload, headers=headers).status_code == 200
    index.upsert_knowledge.assert_called_once()
    indexed_payload = index.upsert_knowledge.call_args.args[1]
    assert indexed_payload['historical'] is True
    assert indexed_payload['published_at'] is None
    assert client.get('/api/index/records', headers=headers).json()['records'][0]['record_type'] == 'knowledge_entry'
    assert client.delete(url, headers=headers).status_code == 200
    index.remove_knowledge.assert_called_once_with(ARTICLE_ID)
