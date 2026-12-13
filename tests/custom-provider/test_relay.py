# Custom AI provider: settings routes and the local relay.
#   python -m unittest discover tests/custom-provider
# Needs flask (the app's own requirement). No window opens, no real AI service is called.
import json
import os
import sys
import tempfile
import threading
import types
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
import fake_service  # noqa: E402

home = tempfile.mkdtemp(prefix='plcustom-')
os.environ.update(HOME=home, USERPROFILE=home, APPDATA=home)
sys.modules.setdefault('webview', types.ModuleType('webview'))
sys.path.insert(0, ROOT)
from app import app, init_db  # noqa: E402

init_db()
SRV = fake_service.start(0)
PORT = SRV.server_address[1]
threading.Thread(target=SRV.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/v1'


class CustomProviderTests(unittest.TestCase):
    def setUp(self):
        self.c = app.test_client()

    def relay(self, **body):
        r = self.c.post('/api/ai/relay', json=body)
        self.assertEqual(r.status_code, 200)
        return r.get_json()

    def test_format_saved_and_cleared(self):
        self.assertEqual(self.c.post('/api/settings/ai-formats', json={'provider': 'apinex', 'format': 'anthropic'}).status_code, 200)
        self.assertEqual(self.c.get('/api/settings/ai-formats').get_json().get('apinex'), 'anthropic')
        self.assertEqual(self.c.post('/api/settings/ai-formats', json={'provider': 'apinex', 'format': 'bogus'}).status_code, 400)
        self.c.post('/api/settings/ai-formats', json={'provider': 'apinex', 'format': ''})
        self.assertNotIn('apinex', self.c.get('/api/settings/ai-formats').get_json())

    def test_remove_custom_provider_clears_everything(self):
        c = self.c
        c.post('/api/settings/ai-providers', json={'slug': 'oops', 'label': 'Oops'})
        c.post('/api/settings/ai-keys', json={'provider': 'oops', 'key': 'k'})
        c.post('/api/settings/ai-formats', json={'provider': 'oops', 'format': 'openai'})
        c.post('/api/settings/ai-models', json={'provider': 'active_provider', 'model': 'oops'})
        self.assertEqual(c.delete('/api/settings/ai-providers/oops').status_code, 200)
        self.assertNotIn('oops', [p['slug'] for p in c.get('/api/settings/ai-providers').get_json()])
        self.assertNotIn('oops', c.get('/api/settings/ai-keys').get_json())
        self.assertNotIn('oops', c.get('/api/settings/ai-formats').get_json())
        self.assertNotEqual(c.get('/api/settings/ai-models').get_json().get('active_provider'), 'oops')

    def test_built_in_provider_cannot_be_removed(self):
        c = self.c
        c.post('/api/settings/ai-keys', json={'provider': 'openai', 'key': 'keep-me'})
        self.assertEqual(c.delete('/api/settings/ai-providers/openai').status_code, 404)
        self.assertEqual(c.get('/api/settings/ai-keys').get_json().get('openai'), 'keep-me')

    def test_chat_ok(self):
        d = self.relay(url=BASE + '/chat/completions', headers={'Authorization': 'Bearer good-key'},
                       payload={'model': 'fake-small', 'messages': [{'role': 'user', 'content': 'hi'}]})
        self.assertEqual(d['status'], 200)
        self.assertIn('OK from chat', d['body'])

    def test_bad_key_passes_service_error_through(self):
        d = self.relay(url=BASE + '/chat/completions', headers={'Authorization': 'Bearer nope'},
                       payload={'model': 'fake-small', 'messages': []})
        self.assertEqual(d['status'], 401)
        self.assertIn('Invalid API key provided', d['body'])

    def test_models_get(self):
        d = self.relay(url=BASE + '/models', method='GET', headers={'Authorization': 'Bearer good-key'})
        self.assertEqual(json.loads(d['body'])['data'][0]['id'], 'fake-small')

    def test_unreachable_and_bad_address(self):
        d = self.relay(url='http://127.0.0.1:1/v1/chat/completions', payload={})
        self.assertEqual(d['status'], 0)
        self.assertIn('Could not reach', d['error'])
        d = self.relay(url='ftp://example.com', payload={})
        self.assertEqual(d['status'], 0)

    def test_only_allowed_headers_forwarded(self):
        d = self.relay(url=BASE + '/chat/completions', headers={'Authorization': 'Bearer good-key', 'Cookie': 'x=1', 'Host': 'evil'},
                       payload={'model': 'fake-small', 'messages': []})
        self.assertEqual(d['status'], 200)

    def test_refuses_other_computers_and_other_sites(self):
        r = self.c.post('/api/ai/relay', json={'url': BASE + '/models'}, environ_base={'REMOTE_ADDR': '192.168.1.20'})
        self.assertEqual(r.status_code, 403)
        r = self.c.post('/api/ai/relay', json={'url': BASE + '/models'}, headers={'Origin': 'https://evil.example'})
        self.assertEqual(r.status_code, 403)


if __name__ == '__main__':
    unittest.main()
