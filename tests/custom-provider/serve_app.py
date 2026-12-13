# Runs the real app.py on a loopback port for the browser check. usage: HOME=<tmp> python serve_app.py <port>
import os
import sys
import types

sys.modules.setdefault('webview', types.ModuleType('webview'))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
from app import app, init_db  # noqa: E402
from waitress import serve  # noqa: E402

init_db()
serve(app, host='127.0.0.1', port=int(sys.argv[1]), threads=8, _quiet=True)
