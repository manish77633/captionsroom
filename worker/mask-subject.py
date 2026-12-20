"""Generate a feathered grayscale foreground person mask MP4 using torchvision DeepLabV3."""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


def probe_video(ffprobe: str, path: str) -> tuple[int, int, float, float]:
    out = subprocess.check_output(
        [
            ffprobe,
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height,avg_frame_rate:format=duration",
            "-of",
            "json",
            path,
        ],
        text=True,
    )
    data = json.loads(out)
    stream = data["streams"][0]
    width = int(stream["width"])
    height = int(stream["height"])
    num_s, den_s = str(stream.get("avg_frame_rate", "25/1")).split("/")
    fps = float(num_s) / float(den_s) if float(den_s) > 0 else 25.0
    fps = max(1.0, min(60.0, fps))
    duration = float(data["format"]["duration"])
    return width, height, fps, duration


def main() -> int:
    if len(sys.argv) < 5:
        print(
            "Usage: mask-subject.py <ffmpeg> <ffprobe> <input_video> <output_mask.mp4> [model_dir]",
            file=sys.stderr,
        )
        return 2

    ffmpeg, ffprobe, input_video, output_mask = sys.argv[1:5]
    model_dir = Path(sys.argv[5]) if len(sys.argv) > 5 else Path("storage/mask-models")
    model_dir.mkdir(parents=True, exist_ok=True)
    os.environ["TORCH_HOME"] = str(model_dir.resolve())

    import torch
    from torchvision.models.segmentation import (
        DeepLabV3_MobileNet_V3_Large_Weights,
        deeplabv3_mobilenet_v3_large,
    )

    width, height, fps, duration = probe_video(ffprobe, input_video)
    target_fps = min(fps, 12.0 if duration > 20 else 15.0)
    short = min(width, height)
    scale = min(1.0, 256.0 / max(1, short))
    proc_w = max(64, int(round(width * scale / 2) * 2))
    proc_h = max(64, int(round(height * scale / 2) * 2))
    total_frames = max(1, int(round(duration * target_fps)))

    weights = DeepLabV3_MobileNet_V3_Large_Weights.DEFAULT
    # FFmpeg has already resized the frames. Keep normalization without enlarging
    # them again to the model's default 520-pixel short edge.
    preprocess = weights.transforms(resize_size=None)
    model = deeplabv3_mobilenet_v3_large(weights=weights).eval()
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model.to(device)

    decoder = subprocess.Popen(
        [
            ffmpeg,
            "-nostdin",
            "-v",
            "error",
            "-i",
            input_video,
            "-an",
            "-vf",
            f"fps={target_fps:.4f},scale={proc_w}:{proc_h}",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "pipe:1",
        ],
        stdout=subprocess.PIPE,
    )
    encoder = subprocess.Popen(
        [
            ffmpeg,
            "-nostdin",
            "-v",
            "error",
            "-y",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "gray",
            "-s",
            f"{proc_w}x{proc_h}",
            "-r",
            f"{target_fps:.4f}",
            "-i",
            "pipe:0",
            "-vf",
            f"scale={width}:{height}:flags=bilinear",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "20",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            output_mask,
        ],
        stdin=subprocess.PIPE,
    )

    frame_bytes = proc_w * proc_h * 3
    processed = 0
    try:
        assert decoder.stdout is not None and encoder.stdin is not None
        with torch.inference_mode():
            while True:
                raw = decoder.stdout.read(frame_bytes)
                if len(raw) < frame_bytes:
                    break
                arr = np.frombuffer(raw, dtype=np.uint8).reshape((proc_h, proc_w, 3))
                pil_img = Image.fromarray(arr)
                inp = preprocess(pil_img).unsqueeze(0).to(device)
                logits = model(inp)["out"][0]  # (21, h', w')
                probs = torch.softmax(logits, dim=0)
                person_prob = probs[15].detach().cpu().numpy()  # COCO class 15 = person
                # Smooth probability mask and enhance contrast for clean subject edges
                soft = gaussian_filter(person_prob, sigma=1.1)
                alpha = np.clip((soft - 0.38) / 0.24, 0.0, 1.0)
                alpha_img = Image.fromarray((alpha * 255).astype(np.uint8), mode="L")
                if alpha_img.size != (proc_w, proc_h):
                    alpha_img = alpha_img.resize((proc_w, proc_h), Image.Resampling.BILINEAR)
                encoder.stdin.write(alpha_img.tobytes())
                processed += 1
                if processed % 5 == 0 or processed == total_frames:
                    pct = min(99, int(processed * 100 / total_frames))
                    print(f"PROGRESS {pct}", flush=True)
    finally:
        if decoder.stdout:
            decoder.stdout.close()
        if encoder.stdin:
            encoder.stdin.close()
        dec_code = decoder.wait()
        enc_code = encoder.wait()

    if dec_code != 0 or enc_code != 0 or processed == 0:
        print(f"Mask generation failed (dec={dec_code}, enc={enc_code}, frames={processed})", file=sys.stderr)
        return 1
    print("PROGRESS 100", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
