"""Render full-color transparent emoji PNG sprites for FFmpeg overlay parity."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

CANDIDATE_FONTS = (
    os.environ.get("EMOJI_FONT_PATH", ""),
    r"C:\Windows\Fonts\seguiemj.ttf",
    "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf",
    "/System/Library/Fonts/Apple Color Emoji.ttc",
)


def load_font(pixel_size: int) -> ImageFont.FreeTypeFont:
    for path in CANDIDATE_FONTS:
        if path and Path(path).is_file():
            try:
                return ImageFont.truetype(path, pixel_size)
            except OSError:
                continue
    raise RuntimeError("No color emoji font found on this system (set EMOJI_FONT_PATH).")


def render_emoji(text: str, target_size: int, output_path: Path) -> None:
    canvas_size = max(128, target_size * 2)
    font_size = max(72, int(canvas_size * 0.72))
    font = load_font(font_size)
    canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    try:
        draw.text((canvas_size // 8, canvas_size // 10), text, font=font, embedded_color=True)
    except TypeError:
        draw.text((canvas_size // 8, canvas_size // 10), text, font=font, fill=(255, 255, 255, 255))

    bbox = canvas.getbbox()
    if bbox:
        cropped = canvas.crop(bbox)
        side = max(cropped.width, cropped.height)
        square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        square.paste(cropped, ((side - cropped.width) // 2, (side - cropped.height) // 2), cropped)
        final = square.resize((target_size, target_size), Image.Resampling.LANCZOS)
    else:
        final = canvas.resize((target_size, target_size), Image.Resampling.LANCZOS)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    final.save(output_path, format="PNG")


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: render-emojis.py <manifest.json>", file=sys.stderr)
        return 2
    manifest = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    for entry in manifest:
        render_emoji(str(entry["emoji"]), int(entry["size"]), Path(entry["file"]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
