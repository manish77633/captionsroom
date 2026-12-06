import runpy
import unittest
from pathlib import Path


align = runpy.run_path(str(Path(__file__).with_name("align-local.py")))["align_captions"]


class AlignmentTest(unittest.TestCase):
    def test_accepts_small_spelling_difference_between_exact_acoustic_anchors(self):
        captions = [{"start": 0, "end": 3, "text": "a colourful bird"}]
        recognized = [dict(word=text, start=i*.4, end=i*.4+.3, score=.9)
                      for i, text in enumerate(["a", "colorful", "bird"])]
        result = align(captions, recognized, 3)[0]
        self.assertEqual(result[1], {"text": "colourful", "start": .4, "end": .7})

    def test_does_not_guess_unanchored_or_missing_words(self):
        captions = [{"start": 0, "end": 3, "text": "colourful bird"}]
        recognized = [dict(word=text, start=i*.4, end=i*.4+.3, score=.9)
                      for i, text in enumerate(["colorful", "bird"])]
        self.assertEqual(align(captions, recognized, 3), [None])
        captions[0]["text"] = "a colourful little bird"
        recognized.insert(0, dict(word="a", start=0, end=.1, score=.9))
        self.assertEqual(align(captions, recognized, 3), [None])

    def test_aligns_repeated_audio_by_order_and_preserves_caption_spelling(self):
        captions = [{"start": 0, "end": 3, "text": "नमस्ते, WORLD!"},
                    {"start": 6, "end": 9, "text": "नमस्ते फिर"}]
        recognized = [dict(word=text, start=start, end=start+.3, score=.9)
                      for text, start in [("नमस्ते", 1), ("world", 1.4), ("नमस्ते", 4), ("फिर", 4.5)]]
        first, second = align(captions, recognized, 10)
        self.assertEqual(first[0], {"text": "नमस्ते,", "start": 1, "end": 1.3})
        self.assertEqual(first[1]["text"], "WORLD!")
        self.assertEqual(second[0]["start"], 4)

    def test_keeps_unmatched_words_and_overlapping_proposals_for_review(self):
        captions = [{"start": 0, "end": 1, "text": "Spoken word"},
                    {"start": 2, "end": 4, "text": "Cannot align me"}]
        recognized = [dict(word="spoken", start=2, end=2.3, score=.9),
                      dict(word="word", start=2.4, end=2.8, score=.9)]
        self.assertEqual(align(captions, recognized, 5), [None, None])
