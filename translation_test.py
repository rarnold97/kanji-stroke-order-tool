import io
import json
import unittest
from translation import TranslationService, TranslationError, build_prompt

class FakeOpener:
    def __init__(self, result): self.result = result; self.requests = []
    def open(self, request, timeout):
        self.requests.append((request, timeout))
        return io.BytesIO(json.dumps(self.result, ensure_ascii=False).encode())

class TranslationTests(unittest.TestCase):
    def test_chat_request_and_lossless_output(self):
        opener = FakeOpener({'done': True, 'message': {'content':'学校に行った。'}})
        result = TranslationService(opener=opener).translate(' hello ')
        request, timeout = opener.requests[0]
        data = json.loads(request.data)
        self.assertEqual(request.full_url, 'http://127.0.0.1:11434/api/chat')
        self.assertEqual(timeout, 120)
        self.assertEqual(data, {'model':'translategemma:4b','messages':[{'role':'user','content':build_prompt('hello')}], 'stream':False, 'options':{'num_ctx':4096,'num_predict':768}})
        self.assertIn('\n\n\nhello', data['messages'][0]['content'])
        self.assertEqual(result['source'], 'hello')
        self.assertEqual(''.join(t['surface'] for t in result['tokens']), result['japanese'])
    def test_incomplete_response_rejected(self):
        with self.assertRaises(TranslationError) as error:
            TranslationService(opener=FakeOpener({'done':False,'message':{'content':'text'}})).translate('hi')
        self.assertEqual(error.exception.code, 'invalid-response')
    def test_status_only_uses_tags(self):
        opener = FakeOpener({'models':[{'name':'translategemma:4b'}]})
        self.assertTrue(TranslationService(opener=opener).status()['ready'])
        self.assertEqual(opener.requests[0][0].full_url, 'http://127.0.0.1:11434/api/tags')
        self.assertEqual(opener.requests[0][1], 2)

class ProviderBoundaryTests(unittest.TestCase):
    def test_invalid_outputs(self):
        cases = [b'', b'{', b'x'*65537, json.dumps({'done':True,'done_reason':'length','message':{'content':'x'}}).encode(), json.dumps({'done':True,'message':{'content':'x'*2001}}).encode(), json.dumps({'done':True,'message':{'content':' '}}).encode()]
        class Raw:
            def __init__(self, body): self.body = body
            def open(self, request, timeout): return io.BytesIO(self.body)
        for body in cases:
            with self.subTest(body=body[:50]):
                with self.assertRaises(TranslationError) as error: TranslationService(opener=Raw(body)).translate('hi')
                self.assertEqual(error.exception.code, 'invalid-response')
    def test_provider_error_mapping_and_slot_release(self):
        import urllib.error
        class Failing:
            def __init__(self, error): self.error = error
            def open(self, request, timeout): raise self.error
        for exception, code in [(TimeoutError(), 'translation-timeout'), (urllib.error.URLError('offline'), 'ollama-unavailable'), (urllib.error.HTTPError('url',500,'failure',{},None), 'inference-failed')]:
            service = TranslationService(opener=Failing(exception))
            for _ in range(2):
                with self.assertRaises(TranslationError) as error: service.translate('hi')
                self.assertEqual(error.exception.code, code)
    def test_busy_rejects_without_second_transport(self):
        import threading
        started, release = threading.Event(), threading.Event()
        class Blocking:
            calls = 0
            def open(self, request, timeout):
                self.calls += 1; started.set(); release.wait(3)
                return io.BytesIO(b'{"done":true,"message":{"content":"ok"}}')
        opener = Blocking(); service = TranslationService(opener=opener)
        thread = threading.Thread(target=lambda: service.translate('first')); thread.start()
        try:
            self.assertTrue(started.wait(2))
            with self.assertRaises(TranslationError) as error: service.translate('second')
            self.assertEqual(error.exception.code, 'busy'); self.assertEqual(opener.calls, 1)
        finally:
            release.set(); thread.join(3)
        service.translate('third'); self.assertEqual(opener.calls, 2)
    def test_reading_failure_preserves_translation(self):
        class Broken:
            available = False
            def annotate(self, text): raise RuntimeError('bad')
        service = TranslationService(readings=Broken(), opener=FakeOpener({'done':True,'message':{'content':'日本語'}}))
        result = service.translate('hi')
        self.assertEqual(result['tokens'], [{'surface':'日本語','reading':None}])
        self.assertEqual(result['warnings'], ['readings-unavailable'])
    def test_fixed_transport_disables_proxy_and_redirect(self):
        import urllib.request
        from translation import NoRedirect
        opener = TranslationService().opener
        self.assertFalse(any(isinstance(h, urllib.request.ProxyHandler) for h in opener.handlers))
        self.assertTrue(any(isinstance(h, NoRedirect) for h in opener.handlers))
    def test_model_missing_requires_inventory_confirmation(self):
        import urllib.error
        class Missing:
            def __init__(self, models): self.models = models
            def open(self, request, timeout):
                if request.full_url.endswith('/api/chat'): raise urllib.error.HTTPError(request.full_url,404,'bad',{},None)
                return io.BytesIO(json.dumps({'models':self.models}).encode())
        for models, code in [([], 'model-missing'), ([{'name':'translategemma:4b'}], 'inference-failed')]:
            with self.assertRaises(TranslationError) as error: TranslationService(opener=Missing(models)).translate('hi')
            self.assertEqual(error.exception.code, code)
    def test_status_http_failure_is_error(self):
        import urllib.error
        class Failed:
            def open(self, request, timeout): raise urllib.error.HTTPError(request.full_url,500,'bad',{},None)
        self.assertEqual(TranslationService(opener=Failed()).status()['ollama'], 'error')
    def test_truncated_http_body_is_invalid_response(self):
        import http.client
        class Truncated:
            def open(self, request, timeout): raise http.client.IncompleteRead(b'{')
        with self.assertRaises(TranslationError) as error: TranslationService(opener=Truncated()).translate('hi')
        self.assertEqual(error.exception.code, 'invalid-response')
    def test_unexpected_provider_runtime_failure_is_mapped(self):
        class Failed:
            def open(self, request, timeout): raise RuntimeError('secret')
        with self.assertRaises(TranslationError) as error: TranslationService(opener=Failed()).translate('hi')
        self.assertEqual(error.exception.code, 'inference-failed')
    def test_prompt_exact_template_and_rejects_surrogate_output(self):
        self.assertEqual(build_prompt('Hi'), 'You are a professional English (en) to Japanese (ja) translator. Your goal is to accurately convey the meaning and nuances of the original English text while adhering to Japanese grammar, vocabulary, and cultural sensitivities.\nProduce only the Japanese translation, without any additional explanations or commentary. Please translate the following English text into Japanese:\n\n\nHi')
        class Raw:
            def open(self, request, timeout): return io.BytesIO(b'{"done":true,"message":{"content":"\\ud800"}}')
        with self.assertRaises(TranslationError) as error: TranslationService(opener=Raw()).translate('hi')
        self.assertEqual(error.exception.code, 'invalid-response')
    def test_real_http_truncated_declared_body_is_invalid_response(self):
        import threading
        import urllib.request
        from http.server import BaseHTTPRequestHandler, HTTPServer

        body = b'{"done":true,"message":{"content":"ok"}}'
        class Handler(BaseHTTPRequestHandler):
            declared_length = 1000
            def do_POST(self):
                self.rfile.read(int(self.headers['Content-Length']))
                self.send_response(200)
                self.send_header('Content-Length', str(self.declared_length))
                self.end_headers()
                self.wfile.write(body)
                self.close_connection = True
            def log_message(self, *args):
                pass

        server = HTTPServer(('127.0.0.1', 0), Handler)
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        class LoopbackOpener:
            def open(self, request, timeout):
                local = urllib.request.Request(f'http://127.0.0.1:{server.server_port}/api/chat', data=request.data)
                return urllib.request.build_opener(urllib.request.ProxyHandler({})).open(local, timeout=timeout)
        try:
            with self.assertRaises(TranslationError) as error:
                TranslationService(opener=LoopbackOpener()).translate('hi')
            self.assertEqual(error.exception.code, 'invalid-response')
            Handler.declared_length = len(body)
            self.assertEqual(TranslationService(opener=LoopbackOpener()).translate('hi')['japanese'], 'ok')
        finally:
            server.shutdown()
            server.server_close()
            thread.join()
