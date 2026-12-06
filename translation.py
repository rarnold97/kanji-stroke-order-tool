from __future__ import annotations

import json
import http.client
import socket
import threading
import urllib.error
import urllib.request

from readings import ReadingService

OLLAMA_BASE_URL = 'http://127.0.0.1:11434'
MODEL = 'translategemma:4b'
MESSAGES = {
    'invalid-request': (400, 'Enter a valid sentence.'),
    'request-too-large': (413, 'The sentence is too long.'),
    'busy': (503, 'Another translation is running; try again shortly.'),
    'ollama-unavailable': (503, 'Start Ollama locally and try again.'),
    'model-missing': (503, 'Run `ollama pull translategemma:4b` once.'),
    'translation-timeout': (504, 'Translation timed out; try again.'),
    'invalid-response': (502, 'Ollama returned an invalid translation; try again.'),
    'inference-failed': (502, 'Translation failed; inspect local Ollama and try again.'),
}

class TranslationError(Exception):
    def __init__(self, code):
        self.code = code
        self.status, self.message = MESSAGES[code]
        super().__init__(self.message)

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def build_prompt(text):
    return ('You are a professional English (en) to Japanese (ja) translator. Your goal is to accurately convey the meaning and nuances of the original English text while adhering to Japanese grammar, vocabulary, and cultural sensitivities.\n'
            'Produce only the Japanese translation, without any additional explanations or commentary. Please translate the following English text into Japanese:\n\n\n' + text)

class TranslationService:
    def __init__(self, readings=None, opener=None):
        self.readings = readings if readings is not None else ReadingService()
        self.opener = opener if opener is not None else urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        self.slot = threading.BoundedSemaphore(1)

    def _request(self, path, payload=None, timeout=2):
        data = None if payload is None else json.dumps(payload).encode('utf-8')
        request = urllib.request.Request(OLLAMA_BASE_URL + path, data=data, headers={'Content-Type':'application/json'} if data else {})
        with self.opener.open(request, timeout=timeout) as response:
            raw = response.read(65537)
            # A bounded HTTPResponse.read() can silently stop at EOF even when
            # the server declared more bytes. Its remaining length exposes that.
            if getattr(response, 'length', None):
                raise ValueError('incomplete response')
        if len(raw) > 65536:
            raise ValueError('oversized')
        return json.loads(raw.decode('utf-8'))

    def status(self):
        state = 'error'
        try:
            data = self._request('/api/tags')
            models = data['models']
            if not isinstance(models, list): raise ValueError('invalid models')
            state = 'ready' if any(isinstance(m, dict) and m.get('name') == MODEL for m in models) else 'model-missing'
        except urllib.error.HTTPError as exc:
            exc.close()
            state = 'error'
        except (urllib.error.URLError, ConnectionError, OSError):
            state = 'unavailable'
        except Exception:
            pass
        return {'model': MODEL, 'ready': state == 'ready', 'ollama': state, 'readings': 'ready' if self.readings.available else 'unavailable'}

    def translate(self, text):
        if not isinstance(text, str) or not text.strip(): raise TranslationError('invalid-request')
        text = text.strip()
        if len(text) > 500: raise TranslationError('request-too-large')
        if not self.slot.acquire(blocking=False): raise TranslationError('busy')
        try:
            try:
                data = self._request('/api/chat', {'model': MODEL, 'messages':[{'role':'user','content':build_prompt(text)}], 'stream':False, 'options':{'num_ctx':4096,'num_predict':768}}, timeout=120)
            except urllib.error.HTTPError as exc:
                code = exc.code
                exc.close()
                if code == 404 and self.status()['ollama'] == 'model-missing': raise TranslationError('model-missing') from None
                raise TranslationError('inference-failed') from None
            except (TimeoutError, socket.timeout):
                raise TranslationError('translation-timeout') from None
            except urllib.error.URLError as exc:
                if isinstance(exc.reason, (TimeoutError, socket.timeout)): raise TranslationError('translation-timeout') from None
                raise TranslationError('ollama-unavailable') from None
            except (ConnectionError, OSError):
                raise TranslationError('ollama-unavailable') from None
            except (ValueError, UnicodeError, http.client.IncompleteRead):
                raise TranslationError('invalid-response') from None
            except Exception:
                raise TranslationError('inference-failed') from None
            try:
                content = data['message']['content']
                if data.get('done') is not True or data.get('done_reason') == 'length' or not isinstance(content, str) or not content.strip() or len(content) > 2000:
                    raise ValueError('invalid content')
                content.encode('utf-8')
            except (KeyError, TypeError, ValueError, AttributeError, UnicodeError):
                raise TranslationError('invalid-response') from None
            try:
                tokens, warnings = self.readings.annotate(content)
            except Exception:
                tokens, warnings = [{'surface':content, 'reading':None}], ['readings-unavailable']
            return {'source': text, 'japanese':content, 'tokens':tokens, 'warnings':warnings}
        finally:
            self.slot.release()
