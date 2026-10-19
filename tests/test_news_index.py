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

    def get(self, where, **kwargs):
        return {'ids': [key for key, value in self.rows.items() if value.get('article_id') == where['article_id']]}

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


if __name__ == '__main__':
    unittest.main()
