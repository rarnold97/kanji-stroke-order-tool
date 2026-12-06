import unittest
from types import SimpleNamespace
from readings import ReadingService

class ReadingTests(unittest.TestCase):
    def test_surface_readings_and_gaps(self):
        def node(surface, kana):
            return SimpleNamespace(surface=surface, feature=SimpleNamespace(kana=kana, pron='ガッコー', lemma='行く'))
        text = '  学校\nに　行った。𠮷 葛\U000e0100'
        service = ReadingService(lambda: lambda _: [node('学校','ガッコウ'), node('に','ニ'), node('行っ','イッ'), node('た','タ'), node('。','*'), node('𠮷',None), node('葛','abc')])
        tokens, warnings = service.annotate(text)
        self.assertEqual(''.join(t['surface'] for t in tokens), text)
        self.assertEqual([t['reading'] for t in tokens if t['surface'] in ('学校','行っ','。','𠮷','葛')], ['がっこう','いっ',None,None,None])
        self.assertEqual(warnings, [])
    def test_failure_is_lossless(self):
        service = ReadingService(lambda: lambda _: [SimpleNamespace(surface='missing')])
        self.assertEqual(service.annotate('原文'), ([{'surface':'原文','reading':None}], ['readings-unavailable']))
    def test_native_dictionary(self):
        tokens, warnings = ReadingService().annotate('学校に行った。')
        self.assertEqual(''.join(t['surface'] for t in tokens), '学校に行った。')
        self.assertIn({'surface':'学校','reading':'がっこう'}, tokens)
        self.assertIn({'surface':'行っ','reading':'いっ'}, tokens)
        self.assertEqual(warnings, [])
