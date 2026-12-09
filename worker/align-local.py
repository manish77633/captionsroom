"""Relate an existing editor transcript to independent WhisperX acoustic timings."""

import json
import math
import os
import sys
import unicodedata
import wave
from collections import Counter
from bisect import bisect_left
from difflib import SequenceMatcher
from pathlib import Path


def token_key(text):
    return "".join(char for char in unicodedata.normalize("NFKC", text).casefold()
                   if unicodedata.category(char)[0] in "LMN")


def align_captions(captions, recognized, duration, include_scores=False, diagnostics=None):
    cue_tokens = [caption["text"].split() for caption in captions]
    expected = [token_key(token) for cue in cue_tokens for token in cue]
    # Keep word indexes even when an aligner could not time a word.
    heard = [token_key(word["word"]) for word in recognized]
    counts = Counter(heard)
    matches = {}
    matcher = SequenceMatcher(None, expected, heard, autojunk=False)
    for left, right, length in matcher.get_matching_blocks():
        for step in range(length):
            token = expected[left + step]
            if token and (length > 1 or counts[token] == 1):
                matches[left + step] = recognized[right + step]
    # A minor spelling difference may be accepted only between exact anchors.
    # Never infer times for missing words or whole unmatched passages.
    for tag, left, end_left, right, end_right in matcher.get_opcodes():
        if tag != "replace" or end_left-left != 1 or end_right-right != 1:
            continue
        if left-1 not in matches or end_left not in matches:
            continue
        token, candidate = expected[left], heard[right]
        if min(len(token), len(candidate)) < 4:
            continue
        if SequenceMatcher(None, token, candidate, autojunk=False).ratio() < .8:
            continue
        before, after = recognized[right-1].get("end"), recognized[end_right].get("start")
        if not isinstance(before, (float, int)) or not isinstance(after, (float, int)):
            continue
        if not 0 <= after-before <= 2:
            continue
        matches[left] = recognized[right]

    proposals = []
    offset = 0
    for caption, cue in zip(captions, cue_tokens):
        if caption.get("translated"):
            proposals.append(None)
            offset += len(cue)
            continue
        words = []
        for index, token in enumerate(cue):
            match = matches.get(offset + index, {})
            start, end, score = (match.get(key) for key in ("start", "end", "score"))
            if not all(isinstance(value, (float, int)) and math.isfinite(value) for value in (start, end, score)):
                break
            if score < .35 or not 0 <= start < end <= duration or (words and start < words[-1]["end"]):
                break
            words.append({"text": token, "start": start, "end": end})
            if include_scores:
                words[-1]["score"] = score
        offset += len(cue)
        proposals.append(words if words and len(words) == len(cue) and words[-1]["end"]-words[0]["start"] >= .05 else None)

    accepted = reject_overlaps(captions, proposals)
    if diagnostics is not None:
        offset = 0
        for cue_index, cue in enumerate(cue_tokens):
            for word_index, text in enumerate(cue):
                match = matches.get(offset + word_index)
                score = match.get("score") if match else None
                reason = "accepted" if accepted[cue_index] else (
                    "unmatched" if not match else
                    "missing or invalid acoustic interval" if not all(
                        isinstance(match.get(key), (float, int)) and math.isfinite(match[key])
                        for key in ("start", "end", "score")) else
                    "below alignment score threshold" if score < .35 else "cue incomplete or overlapping")
                diagnostics.append({"cueIndex": cue_index, "wordIndex": word_index, "text": text,
                                    "score": score, "accepted": bool(accepted[cue_index]), "reason": reason})
            offset += len(cue)
    return accepted


def reject_overlaps(captions, proposals):
    # A cue left for review keeps its original bounds. Avoid moving a neighbor into it.
    while True:
        bounds = [(words[0]["start"], words[-1]["end"]) if words else (cue["start"], cue["end"])
                  for cue, words in zip(captions, proposals)]
        conflicts = {index for index in range(1, len(bounds)) if bounds[index][0] < bounds[index-1][1]}
        rejected = {i for index in conflicts for i in (index-1, index) if proposals[i]}
        if not rejected:
            return proposals
        for index in rejected:
            proposals[index] = None


MODEL_DIR = Path(__file__).resolve().parents[1] / "storage" / "alignment-models"


def acoustic_words(segments, audio, language):
    import torch
    import whisperx

    model_path = None
    if language == "hi":
        model_path = os.environ.get("LOCAL_ALIGNMENT_HINDI_MODEL")
        if not model_path and (MODEL_DIR / "hindi" / "model.safetensors").is_file():
            model_path = str(MODEL_DIR / "hindi")
    model, metadata = whisperx.load_align_model(language_code=language, device="cpu", model_name=model_path)
    with torch.inference_mode():
        return whisperx.align(segments, model, metadata, audio, "cpu",
                              interpolate_method="ignore", return_char_alignments=False)


def align_known_cues(captions, audio, duration, language, include_scores=False, diagnostics=None):
    proposals = [None] * len(captions)
    if language not in ("hi", "en"):
        return proposals
    script = "DEVANAGARI" if language == "hi" else "LATIN"
    indexes, segments = [], []
    for index, cue in enumerate(captions):
        if cue.get("translated"):
            continue
        letters = [char for char in cue["text"] if char.isalpha()]
        if not letters or any(script not in unicodedata.name(char, "") for char in letters):
            continue
        start = max(0, cue["start"] - .35, captions[index-1]["end"] if index else 0)
        end = min(duration, cue["end"] + .35,
                  captions[index+1]["start"] if index+1 < len(captions) else duration)
        if end-start < .05:
            continue
        indexes.append(index)
        segments.append({"start": start, "end": end, "text": cue["text"]})
    if not segments:
        return proposals
    result = acoustic_words(segments, audio, language)
    # WhisperX may split one input window into several sentence segments.
    words = sorted((word for word in result["word_segments"] if "start" in word and "end" in word),
                   key=lambda word: word["start"])
    starts = [word["start"] for word in words]
    for index, window in zip(indexes, segments):
        left = bisect_left(starts, window["start"] - .001)
        right = bisect_left(starts, window["end"])
        heard = [word for word in words[left:right] if word["end"] <= window["end"] + .001]
        details = [] if diagnostics is not None else None
        proposals[index] = align_captions([captions[index]], heard, duration, include_scores, details)[0]
        if details is not None:
            for row in details:
                diagnostics.append({**row, "cueIndex": index})
    return proposals


def recognize_audio(audio, language, model_name, threads):
    from faster_whisper import WhisperModel
    from faster_whisper.vad import VadOptions, get_speech_timestamps

    cached_whisper = MODEL_DIR / "whisper-small"
    if model_name == "small" and (cached_whisper / "model.bin").is_file():
        model_name = str(cached_whisper)
    whisper = WhisperModel(model_name, device="cpu", compute_type="int8", cpu_threads=threads)
    options = {"language": None if language == "auto" else language, "beam_size": 1,
               "temperature": 0, "condition_on_previous_text": False}
    # Decode speech in its original time ranges. Joining speech across silence can
    # produce a single segment spanning the gaps and confuse acoustic alignment.
    sample_rate = 16000
    clips = []
    for region in get_speech_timestamps(audio, VadOptions(threshold=.35, min_silence_duration_ms=1000)):
        start, end = (region[key] / sample_rate for key in ("start", "end"))
        if clips and start - clips[-1] < 1:
            clips[-1] = end
        else:
            clips.extend((start, end))
    segments, info = whisper.transcribe(audio, clip_timestamps=clips or "0", **options)
    transcript = [{"start": segment.start, "end": segment.end, "text": segment.text} for segment in segments]
    if not transcript and clips:
        # Soft or short speech can be rejected by VAD. Retry against the uncut audio.
        segments, info = whisper.transcribe(audio, **options)
        transcript = [{"start": segment.start, "end": segment.end, "text": segment.text} for segment in segments]
    del whisper
    if not transcript:
        return []
    return acoustic_words(transcript, audio, info.language)["word_segments"]


def main():
    import numpy as np
    import torch

    source, editor_path, output_path, language, model_name, *options = sys.argv[1:]
    mode = options[0] if options else "auto"
    diagnostics = [] if len(options) > 1 else None
    if mode not in ("auto", "direct", "fallback"):
        raise ValueError("Unsupported alignment diagnostic mode")
    editor = json.loads(Path(editor_path).read_text(encoding="utf-8"))
    captions, duration = editor["captions"], editor["duration"]
    threads = min(4, os.cpu_count() or 1)
    torch.set_num_threads(threads)
    torch.set_num_interop_threads(1)
    with wave.open(source, "rb") as wav:
        audio = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").astype(np.float32) / 32768
    proposals = ([None] * len(captions) if mode == "fallback" else
                 align_known_cues(captions, audio, duration, language, mode != "auto", diagnostics))
    if mode != "direct" and any(words is None and not cue.get("translated") for words, cue in zip(proposals, captions)):
        fallback = align_captions(captions, recognize_audio(audio, language, model_name, threads), duration,
                                  mode != "auto", diagnostics)
        proposals = [known or recognized for known, recognized in zip(proposals, fallback)]
    proposals = reject_overlaps(captions, proposals)
    Path(output_path).write_text(json.dumps(proposals, ensure_ascii=False), encoding="utf-8")
    if diagnostics is not None:
        seen = {(row["cueIndex"], row["wordIndex"]): row for row in diagnostics}
        rows = []
        for cue_index, cue in enumerate(captions):
            for word_index, text in enumerate(cue["text"].split()):
                row = seen.get((cue_index, word_index), {"cueIndex": cue_index, "wordIndex": word_index,
                               "text": text, "score": None, "accepted": False, "reason": "cue not eligible"})
                if row["accepted"] and proposals[cue_index] is None:
                    row = {**row, "accepted": False, "reason": "overlapping cue"}
                rows.append(row)
        Path(options[1]).write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
