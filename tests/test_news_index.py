import unittest
from src.ingestion.news_index import NewsIndex


class Tokenizer:
    def encode(self, text, **kwargs):
        return list(text.encode())

    def decode(self, tokens):
        return bytes(tokens).decode(errors='ignore')


class Vectors(list):
    def tolist(self):
        return list(self)


class Model:
    tokenizer = Tokenizer()
    max_seq_length = 256

    def encode(self, texts, **kwargs):
        assert all(len(t.encode()) <= self.max_seq_length for t in texts)
        return Vectors([[1.0, 0.0] for _ in texts])


class Collection:
    def __init__(self):
        self.rows = {'faq-1': {'article_id': None}}

    def upsert(self, ids, metadatas, **kwargs):
        self.rows.update(zip(ids, metadatas))

    def get(self, where=None, **kwargs):
        if where is None:
            return {'ids': list(self.rows), 'metadatas': list(self.rows.values())}
        key, expected = next(iter(where.items()))
        return {'ids': [row_id for row_id, value in self.rows.items() if value.get(key) == expected]}

    def delete(self, ids=None, where=None):
        for key in ids if ids is not None else self.get(where)['ids']:
            self.rows.pop(key, None)


class NewsIndexTest(unittest.TestCase):
    def test_retry_revision_and_removal_preserve_faq_and_other_articles(self):
        collection = Collection()
        index = NewsIndex(collection, Model(), {'document_prefix': 'passage: ', 'normalize_embeddings': True})
        data = {'title': 'COVID study', 'content': 'Fictional research. ' * 50, 'source': 'Example', 'url': 'https://example.org/a', 'content_hash': 'a' * 64}
        index.upsert('one', data)
        original = set(collection.rows)
        self.assertGreater(len(original), 2)
        index.upsert('one', data)
        self.assertEqual(original, set(collection.rows))
        index.upsert('two', data)
        revised = {**data, 'content': 'Revised fictional study.', 'content_hash': 'b' * 64}
        index.upsert('one', revised)
        self.assertEqual(1, len(collection.get({'article_id': 'one'})['ids']))
        self.assertFalse(any(key.startswith('article-one-' + 'a' * 64) for key in collection.rows))
        index.remove('one')
        self.assertIn('faq-1', collection.rows)
        self.assertTrue(collection.get({'article_id': 'two'})['ids'])
        self.assertEqual([], collection.get({'article_id': 'one'})['ids'])

    def test_empty_content_is_not_indexed(self):
        index = NewsIndex(Collection(), Model(), {'document_prefix': '', 'normalize_embeddings': True})
        with self.assertRaises(ValueError):
            index.upsert('one', {'title': 'Title', 'content': ''})

    def test_article_status_and_date_metadata_are_updated_without_changing_faq(self):
        collection = Collection()
        index = NewsIndex(collection, Model(), {'document_prefix': '', 'normalize_embeddings': True})
        data = {'title': 'Historical study', 'content': 'Fictional text', 'source': 'Journal', 'url': 'https://example.org/a',
                'published_at': '2021-01-01T00:00:00Z', 'content_status': 'historical', 'content_hash': 'a' * 64}
        index.upsert('one', data)
        row = collection.rows[collection.get({'article_id': 'one'})['ids'][0]]
        self.assertTrue(row['historical'])
        self.assertGreater(row['published_timestamp'], 0)
        index.upsert('one', {**data, 'content_status': 'superseded'})
        row = collection.rows[collection.get({'article_id': 'one'})['ids'][0]]
        self.assertEqual('superseded', row['content_status'])
        self.assertIn('faq-1', collection.rows)

    def test_reviewed_historical_knowledge_is_versioned_and_removable(self):
        collection = Collection()
        index = NewsIndex(collection, Model(), {'document_prefix': 'passage: ', 'normalize_embeddings': True})
        entry = {
            'question': 'What were the historical symptoms?',
            'answer': 'Historical reviewed information. ' * 30,
            'source_id': 4,
            'source_document_id': 'document-id',
            'source_title': 'Example Agency',
            'source_url': 'https://example.org/faq',
            'historical': True,
            'content_hash': 'c' * 64,
        }
        index.upsert_knowledge('entry-one', entry)
        rows = collection.get({'knowledge_entry_id': 'entry-one'})['ids']
        self.assertTrue(rows)
        self.assertTrue(collection.rows[rows[0]]['historical'])
        self.assertEqual('approved', collection.rows[rows[0]]['review_status'])
        self.assertEqual([{
            'record_type': 'knowledge_entry',
            'record_id': 'entry-one',
            'content_hash': 'c' * 64,
        }], index.records())
        revised = {**entry, 'answer': 'Revised historical answer.', 'content_hash': 'd' * 64}
        index.upsert_knowledge('entry-one', revised)
        self.assertFalse(any(row.startswith('knowledge-entry-one-' + 'c' * 64) for row in collection.rows))
        index.remove_knowledge('entry-one')
        self.assertEqual([], collection.get({'knowledge_entry_id': 'entry-one'})['ids'])
        self.assertIn('faq-1', collection.rows)


if __name__ == '__main__':
    unittest.main()
