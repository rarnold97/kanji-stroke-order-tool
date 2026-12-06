from __future__ import annotations

import re
import unicodedata


class ReadingService:
    def __init__(self, tagger_factory=None):
        try:
            if tagger_factory is None:
                from fugashi import Tagger
                import unidic_lite
                tagger_factory = lambda: Tagger(f'-d "{unidic_lite.DICDIR}"')
            self.tagger = tagger_factory()
        except Exception:
            self.tagger = None
        self.available = self.tagger is not None

    def annotate(self, text):
        try:
            if not self.available:
                raise ValueError('unavailable')
            result, cursor = [], 0
            for node in self.tagger(text):
                surface = node.surface
                if not surface:
                    raise ValueError('empty surface')
                position = text.find(surface, cursor)
                if position < 0:
                    raise ValueError('unaligned surface')
                if position > cursor:
                    result.append({'surface': text[cursor:position], 'reading': None})
                kana = getattr(node.feature, 'kana', None)
                if isinstance(kana, str):
                    kana = unicodedata.normalize('NFKC', kana)
                    kana = ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in kana)
                    if not re.fullmatch(r'[\u3041-\u3096ー]+', kana):
                        kana = None
                else:
                    kana = None
                result.append({'surface': surface, 'reading': kana})
                cursor = position + len(surface)
            if cursor < len(text):
                result.append({'surface': text[cursor:], 'reading': None})
            return result, []
        except Exception:
            return ([{'surface': text, 'reading': None}] if text else []), ['readings-unavailable']
