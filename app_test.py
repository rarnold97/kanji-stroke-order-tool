from __future__ import annotations

import tempfile
import threading
import unittest
from pathlib import Path
from urllib.request import urlopen

import app


class LauncherTests(unittest.TestCase):
    def test_resolve_dist_requires_bundled_build(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)

            with self.assertRaisesRegex(FileNotFoundError, "bundled production build"):
                app.resolve_dist(root)

            dist = root / "dist"
            dist.mkdir()
            (dist / "index.html").write_text("ready", encoding="utf-8")

            self.assertEqual(app.resolve_dist(root), dist)

    def test_server_serves_the_bundled_build_on_an_available_port(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            dist = Path(directory)
            (dist / "index.html").write_text("<h1>ready</h1>", encoding="utf-8")
            server = app.create_server(dist, "127.0.0.1", 0)
            thread = threading.Thread(target=server.serve_forever)
            thread.start()

            try:
                port = server.server_address[1]
                with urlopen(f"http://127.0.0.1:{port}/", timeout=2) as response:
                    self.assertEqual(response.status, 200)
                    self.assertEqual(response.read(), b"<h1>ready</h1>")
            finally:
                server.shutdown()
                server.server_close()
                thread.join(timeout=2)

    def test_cli_defaults_to_localhost_available_port_and_opens_browser(self) -> None:
        arguments = app.build_parser().parse_args([])

        self.assertEqual(arguments.host, "127.0.0.1")
        self.assertEqual(arguments.port, 0)
        self.assertTrue(arguments.open_browser)

    def test_cli_can_disable_browser_opening(self) -> None:
        arguments = app.build_parser().parse_args(["--no-browser"])

        self.assertFalse(arguments.open_browser)


if __name__ == "__main__":
    unittest.main()

class ApiTests(unittest.TestCase):
    def setUp(self):
        import http.client
        self.http = http.client
        self.directory = tempfile.TemporaryDirectory()
        class Service:
            def status(self): return {'ready':True}
            def translate(self, text): return {'source': text.strip()}
        self.server = app.create_server(Path(self.directory.name), '127.0.0.1', 0, translation_service=Service(), dev_origin='http://127.0.0.1:5173')
        self.thread = threading.Thread(target=self.server.serve_forever)
        self.thread.start()
        self.port = self.server.server_address[1]
    def tearDown(self):
        self.server.shutdown(); self.server.server_close(); self.thread.join(); self.directory.cleanup()
    def request(self, method, path, body=None, headers=None):
        connection = self.http.HTTPConnection('127.0.0.1', self.port, timeout=2)
        connection.request(method, path, body=body, headers=headers or {})
        response = connection.getresponse(); data = response.read(); connection.close()
        return response.status, data
    def test_status_and_valid_post(self):
        self.assertEqual(self.request('GET', '/api/status')[0], 200)
        self.assertEqual(self.request('POST', '/api/translate', b'{"text":" hi "}', {'Content-Type':'application/json'})[0], 200)
    def test_rejects_cross_origin_and_bad_shape(self):
        self.assertEqual(self.request('GET','/api/status', headers={'Origin':'null'})[0], 403)
        self.assertEqual(self.request('GET','/api/status', headers={'Origin':'http://127.0.0.1:5173'})[0], 200)
        self.assertEqual(self.request('POST','/api/translate',b'{"text":"x","model":"x"}', {'Content-Type':'application/json'})[0], 400)
        self.assertEqual(self.request('POST','/api/translate',b'{}', {'Content-Type':'text/plain'})[0], 415)

class ApiBoundaryTests(ApiTests):
    def test_limits_and_validation(self):
        import json
        headers = {'Content-Type':'application/json'}
        for text, status in [('字'*500, 200), ('字'*501, 413), (' ',400), (1,400)]:
            with self.subTest(text=str(text)[:4]):
                self.assertEqual(self.request('POST','/api/translate',json.dumps({'text':text},ensure_ascii=False).encode(),headers)[0], status)
        for body in [b'[]', b'null', b'{', b'\xff', b'{"text": "x", "extra": 1}']:
            self.assertEqual(self.request('POST','/api/translate',body,headers)[0],400)
        self.assertEqual(self.request('POST','/api/translate',b' '*8193,headers)[0],413)
        self.assertEqual(self.request('POST','/api/translate',b' '*8192,headers)[0],400)
    def test_host_origin_and_methods(self):
        for headers in [{'Host':'evil.example:8765'}, {'Origin':'http://evil.example'}, {'Origin':'null'}, {'Sec-Fetch-Site':'cross-site'}]:
            self.assertEqual(self.request('GET','/api/status',headers=headers)[0],403)
        self.assertEqual(self.request('GET','/api/missing')[0],404)
        self.assertEqual(self.request('POST','/api/status',b'')[0],405)
        self.assertEqual(self.request('OPTIONS','/api/translate')[0],405)
    def test_raw_framing(self):
        import socket
        for headers, expected in [('Content-Type: application/json\r\n', 411), ('Content-Length: 2\r\nContent-Length: 2\r\n',411), ('Content-Length: 2\r\nTransfer-Encoding: chunked\r\n',411)]:
            with socket.create_connection(('127.0.0.1',self.port),timeout=2) as sock:
                sock.sendall(f'POST /api/translate HTTP/1.1\r\nHost: 127.0.0.1:{self.port}\r\n{headers}\r\n'.encode())
                self.assertIn(f' {expected} '.encode(), sock.recv(4096))
    def test_busy_and_release_through_http(self):
        import io, json
        from translation import TranslationService
        started, release = threading.Event(), threading.Event()
        class Blocking:
            calls = 0
            def open(self, request, timeout):
                self.calls += 1; started.set(); release.wait(3)
                return io.BytesIO(b'{"done":true,"message":{"content":"ok"}}')
        opener = Blocking(); self.server.translation_service = TranslationService(opener=opener)
        headers = {'Content-Type':'application/json'}
        thread = threading.Thread(target=lambda: self.request('POST','/api/translate',b'{"text":"first"}',headers))
        thread.start()
        try:
            self.assertTrue(started.wait(2))
            status, body = self.request('POST','/api/translate',b'{"text":"second"}',headers)
            self.assertEqual((status,json.loads(body)['error']['code']), (503,'busy'))
            self.assertEqual(opener.calls,1)
        finally:
            release.set(); thread.join(3)
        self.assertEqual(self.request('POST','/api/translate',b'{"text":"third"}',headers)[0],200)
        self.assertEqual(opener.calls,2)
    def test_unknown_method_and_unpaired_surrogate(self):
        self.assertEqual(self.request('TRACE','/api/status')[0],405)
        self.assertEqual(self.request('POST','/api/translate',b'{"text":"\\ud800"}',{'Content-Type':'application/json'})[0],400)
    def test_raw_content_length_bounds_and_long_digits(self):
        import http.client
        import json
        import socket
        body = b'{"text":"ok"}'
        cases = [
            ('9' * 4301, b'', 413, 'request-too-large'),
            ('8193', b'', 413, 'request-too-large'),
            ('8192', body + b' ' * (8192 - len(body)), 200, None),
            ('0' * 4301 + str(len(body)), body, 200, None),
        ]
        for length, payload, expected, code in cases:
            with self.subTest(length=length[:8], expected=expected):
                with socket.create_connection(('127.0.0.1', self.port), timeout=2) as sock:
                    headers = f'POST /api/translate HTTP/1.1\r\nHost: 127.0.0.1:{self.port}\r\nContent-Type: application/json\r\nContent-Length: {length}\r\nConnection: close\r\n\r\n'
                    sock.sendall(headers.encode() + payload)
                    response = http.client.HTTPResponse(sock)
                    response.begin()
                    data = json.loads(response.read())
                    self.assertEqual(response.status, expected)
                    if code:
                        self.assertEqual(data['error']['code'], code)
