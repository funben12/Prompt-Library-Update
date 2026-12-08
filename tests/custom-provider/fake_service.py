# A stand-in AI service for the custom provider tests. Speaks the OpenAI and Anthropic formats.
# usage: python fake_service.py <port>   (good key: good-key)
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

GOOD = 'good-key'
SEEN = []


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, obj, raw=None):
        body = raw if raw is not None else json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'text/html' if raw is not None else 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _key(self):
        auth = self.headers.get('Authorization', '')
        return auth[7:] if auth.startswith('Bearer ') else self.headers.get('x-api-key', '')

    def do_GET(self):
        SEEN.append(('GET', self.path))
        if self.path == '/v1/models':
            if self._key() != GOOD:
                return self._send(401, {'error': {'message': 'Invalid API key provided', 'type': 'auth'}})
            return self._send(200, {'data': [{'id': 'fake-small'}, {'id': 'free/glm-5.3-flash'}]})
        self._send(404, None, raw=b'<html><body><h1>Not Found</h1></body></html>')

    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0)
        data = json.loads(self.rfile.read(n) or b'{}')
        SEEN.append(('POST', self.path))
        if self.path not in ('/v1/chat/completions', '/v1/messages'):
            return self._send(404, None, raw=b'<html><body><h1>Not Found</h1></body></html>')
        if self._key() != GOOD:
            return self._send(401, {'error': {'message': 'Invalid API key provided', 'type': 'auth'}})
        if data.get('model') not in ('fake-small', 'free/glm-5.3-flash'):
            return self._send(400, {'error': {'message': 'Unknown model: ' + str(data.get('model'))}})
        if self.path == '/v1/messages':
            if self.headers.get('anthropic-version') != '2023-06-01':
                return self._send(400, {'error': {'message': 'missing anthropic-version'}})
            return self._send(200, {'content': [{'type': 'text', 'text': 'OK from messages'}], 'stop_reason': 'end_turn'})
        return self._send(200, {'choices': [{'message': {'content': 'OK from chat'}, 'finish_reason': 'stop'}]})


def start(port):
    srv = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    return srv


if __name__ == '__main__':
    start(int(sys.argv[1])).serve_forever()
