"""Relate an existing editor transcript to independent WhisperX acoustic timings."""

import json
import math
import os
import sys
import unicodedata
import wave
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path


def token_key(text):
    return "".join(char for char in unicodedata.normalize("NFKC", text).casefold()
                   if unicodedata.category(char)[0] in "LMN")


def align_captions(captions, recognized, duration):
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
    for cue in cue_tokens:
        words = []
        for index, token in enumerate(cue):
            match = matches.get(offset + index, {})
            start, end, score = (match.get(key) for key in ("start", "end", "score"))
            if not all(isinstance(value, (float, int)) and math.isfinite(value) for value in (start, end, score)):
                break
            if score < .35 or not 0 <= start < end <= duration or (words and start < words[-1]["end"]):
                break
            words.append({"text": token, "start": start, "end": end})
        offset += len(cue)
        proposals.append(words if words and len(words) == len(cue) and words[-1]["end"]-words[0]["start"] >= .05 else None)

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


def recognize_audio(source, language, model_name):
    import numpy as np
    import torch
    import whisperx
    from faster_whisper import WhisperModel
    from faster_whisper.vad import VadOptions, get_speech_timestamps

    # Avoid oversubscribing CPU cores during the many short Wav2Vec2 passes.
    threads = min(4, os.cpu_count() or 1)
    torch.set_num_threads(threads)
    torch.set_num_interop_threads(1)
    with wave.open(str(source), "rb") as wav:
        audio = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").astype(np.float32) / 32768
    model_dir = Path(__file__).resolve().parents[1] / "storage" / "alignment-models"
    cached_whisper = model_dir / "whisper-small"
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
    local_hindi_model = None
    if info.language == "hi":
        local_hindi_model = os.environ.get("LOCAL_ALIGNMENT_HINDI_MODEL")
        if not local_hindi_model and (model_dir / "hindi" / "model.safetensors").is_file():
            local_hindi_model = str(model_dir / "hindi")
    model, metadata = whisperx.load_align_model(language_code=info.language, device="cpu", model_name=local_hindi_model)
    with torch.inference_mode():
        return whisperx.align(transcript, model, metadata, audio, "cpu",
                              interpolate_method="ignore", return_char_alignments=False)["word_segments"]


def main():
    source, editor_path, output_path, language, model_name = sys.argv[1:]
    editor = json.loads(Path(editor_path).read_text(encoding="utf-8"))
    proposals = align_captions(editor["captions"], recognize_audio(source, language, model_name), editor["duration"])
    Path(output_path).write_text(json.dumps(proposals, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
