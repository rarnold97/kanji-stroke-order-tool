from __future__ import annotations

import argparse
import functools
import ipaddress
import json
import re
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from translation import TranslationError, TranslationService


class QuietStaticHandler(SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        pass

    def send_error(self, code, message=None, explain=None):
        if code == 501 and hasattr(self, "path") and (urlsplit(self.path).path.startswith("/api/") or urlsplit(self.path).path == "/api"):
            return self._api(self.command)
        return super().send_error(code, message, explain)

    def _json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _error(self, status, code, message):
        self.close_connection = True
        self._json(status, {'error': {'code': code, 'message': message}})

    def _allowed(self):
        try:
            if not ipaddress.ip_address(self.client_address[0]).is_loopback:
                return False
            hosts = self.headers.get_all('Host', [])
            if len(hosts) != 1:
                return False
            host = hosts[0]
            if host not in [f'localhost:{self.server.server_port}', f'127.0.0.1:{self.server.server_port}', f'[::1]:{self.server.server_port}']:
                return False
            origins = self.headers.get_all('Origin', [])
            if len(origins) > 1 or (origins and origins[0] not in (f'http://{host}', self.server.dev_origin)):
                return False
            return all(value.lower() != 'cross-site' for value in self.headers.get_all('Sec-Fetch-Site', []))
        except ValueError:
            return False

    def _api(self, method):
        if not self._allowed():
            return self._error(403, 'forbidden-origin', 'This request is not allowed.')
        path = urlsplit(self.path).path
        if path not in ('/api/status', '/api/translate'):
            return self._error(404, 'not-found', 'API route not found.')
        if (path, method) not in (('/api/status', 'GET'), ('/api/translate', 'POST')):
            return self._error(405, 'method-not-allowed', 'Method not allowed.')
        if method == 'GET':
            return self._json(200, self.server.translation_service.status())
        lengths = self.headers.get_all('Content-Length', [])
        if self.headers.get_all('Transfer-Encoding', []) or len(lengths) != 1 or not re.fullmatch(r'[0-9]+', lengths[0]):
            return self._error(411, 'length-required', 'A valid content length is required.')
        digits = lengths[0].lstrip('0') or '0'
        if len(digits) > 4 or (len(digits) == 4 and digits > '8192'):
            return self._error(413, 'request-too-large', 'The request is too large.')
        length = int(digits)
        types = self.headers.get_all('Content-Type', [])
        if len(types) != 1 or types[0].split(';', 1)[0].strip().lower() != 'application/json':
            return self._error(415, 'unsupported-media-type', 'Use application/json.')
        try:
            self.connection.settimeout(5)
            body = self.rfile.read(length)
            if len(body) != length:
                raise ValueError('incomplete')
            data = json.loads(body.decode('utf-8'))
            if not isinstance(data, dict) or set(data) != {'text'} or not isinstance(data['text'], str) or not data['text'].strip():
                raise ValueError('invalid shape')
            data['text'].encode('utf-8')
            if len(data['text'].strip()) > 500:
                return self._error(413, 'request-too-large', 'The sentence is too long.')
            return self._json(200, self.server.translation_service.translate(data['text']))
        except TranslationError as error:
            return self._error(error.status, error.code, error.message)
        except (ValueError, UnicodeError, TimeoutError):
            return self._error(400, 'invalid-request', 'Enter a valid sentence.')

    def do_GET(self):
        if urlsplit(self.path).path.startswith('/api/') or urlsplit(self.path).path == '/api':
            return self._api('GET')
        return super().do_GET()

    def do_POST(self):
        if urlsplit(self.path).path.startswith('/api/') or urlsplit(self.path).path == '/api':
            return self._api('POST')
        self.send_error(405)

    def do_HEAD(self):
        if urlsplit(self.path).path.startswith('/api/') or urlsplit(self.path).path == '/api':
            return self._api('HEAD')
        return super().do_HEAD()

    def do_OPTIONS(self):
        if urlsplit(self.path).path.startswith('/api/') or urlsplit(self.path).path == '/api':
            return self._api('OPTIONS')
        self.send_error(405)

    do_PUT = do_DELETE = do_PATCH = do_OPTIONS


def resolve_dist(project_root: Path) -> Path:
    dist = project_root / "dist"
    if not (dist / "index.html").is_file():
        raise FileNotFoundError(
            "The bundled production build is missing. Re-download the complete "
            "workspace or run `npm install && npm run build`."
        )
    return dist


def create_server(
    dist: Path, host: str, port: int, *, translation_service=None, dev_origin=None
) -> ThreadingHTTPServer:
    handler = functools.partial(QuietStaticHandler, directory=str(dist))
    if dev_origin is not None:
        validate_dev_origin(dev_origin)
    server = ThreadingHTTPServer((host, port), handler)
    server.translation_service = translation_service if translation_service is not None else TranslationService()
    server.dev_origin = dev_origin
    return server


def validate_dev_origin(value):
    try:
        parsed = urlsplit(value)
        if parsed.scheme != 'http' or parsed.hostname not in ('localhost', '127.0.0.1', '::1') or parsed.username is not None or parsed.password is not None or parsed.path or parsed.query or parsed.fragment or parsed.port is None or value != f'http://{parsed.netloc}':
            raise ValueError()
    except ValueError:
        raise argparse.ArgumentTypeError('Development origin must be an HTTP loopback origin with a port.') from None
    return value


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Serve the bundled Kanji Stroke Visualizer."
    )
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--dev-origin", type=validate_dev_origin, default=None)
    parser.add_argument(
        "--port",
        type=int,
        default=0,
        help="Port to use; 0 selects an available port automatically.",
    )
    parser.add_argument(
        "--no-browser",
        dest="open_browser",
        action="store_false",
        default=True,
        help="Do not open the app in the default browser.",
    )
    return parser


def main() -> int:
    arguments = build_parser().parse_args()
    project_root = Path(__file__).resolve().parent
    dist = resolve_dist(project_root)
    server = create_server(dist, arguments.host, arguments.port, dev_origin=arguments.dev_origin)
    port = server.server_address[1]
    browser_host = "127.0.0.1" if arguments.host == "0.0.0.0" else arguments.host
    url = f"http://{browser_host}:{port}/"

    print(f"Kanji Stroke Visualizer: {url}")
    print("Press Ctrl-C to stop.")
    if arguments.open_browser:
        threading.Timer(0.15, webbrowser.open, args=(url,)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
