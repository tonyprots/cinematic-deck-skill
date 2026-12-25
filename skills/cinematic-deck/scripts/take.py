"""Render a single beat of a native show or a deckReview presentation."""
import argparse
from io import BytesIO
from math import ceil, isfinite
from pathlib import Path
import sys
import shutil
import subprocess

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from _capture import frame as capture_frame, launch, open_show


def filmstrip(sample, duration, output):
    width, height = 400, 225
    count = 9
    image = Image.new("RGB", (3 * width, 3 * (height + 25)), "#1d2023")
    pen = ImageDraw.Draw(image)
    for index in range(count):
        t = duration * index / (count - 1)
        with Image.open(BytesIO(sample(t))) as frame:
            frame.thumbnail((width, height), Image.Resampling.LANCZOS)
            x, y = index % 3 * width, index // 3 * (height + 25)
            image.paste(frame, (x, y))
            pen.text((x + 10, y + height + 5), f"{t:.2f} s", fill="white")
    image.save(output, quality=93)


def movie(sample, duration, fps, output):
    if not shutil.which("ffmpeg"):
        raise SystemExit("Для MP4 требуется ffmpeg. Лист фаз доступен отдельно.")
    cmd = ["ffmpeg", "-v", "error", "-n", "-f", "image2pipe", "-vcodec", "mjpeg",
           "-framerate", str(fps), "-i", "-", "-t", str(duration),
           "-c:v", "libx264", "-crf", "19", "-pix_fmt", "yuv420p",
           "-movflags", "+faststart", str(output)]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as proc:
        try:
            for index in range(ceil(duration * fps)):
                proc.stdin.write(sample(index / fps))
        finally:
            proc.stdin.close()
        if proc.wait():
            raise SystemExit("ffmpeg не закончил запись")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("scene", help="scene id")
    parser.add_argument("--adapter", type=Path, help="Optional local JS that installs deckReview")
    parser.add_argument("beat", type=int, help="one-based beat number")
    parser.add_argument("output", type=Path, help="new .jpg filmstrip or .mp4 movie")
    parser.add_argument("--fps", type=int, default=24)
    args = parser.parse_args()
    suffix = args.output.suffix.lower()
    if suffix not in (".jpg", ".jpeg", ".mp4") or args.output.exists():
        parser.error("Укажите новый JPG или MP4")
    if not 1 <= args.fps <= 60:
        parser.error("Частота кадров должна быть от 1 до 60")
    with sync_playwright() as pw:
        browser = launch(pw)
        try:
            page = browser.new_page(viewport={"width": 1280, "height": 720},
                                    device_scale_factor=1, service_workers="block")
            items, native = open_show(page, args.html.resolve(), adapter=args.adapter)
            scenes = {s["id"]: s for s in items}
            if args.scene not in scenes:
                parser.error("Доступные сцены: " + ", ".join(scenes))
            beats = scenes[args.scene]["beats"]
            if not 1 <= args.beat <= len(beats):
                parser.error(f"Шаг должен быть от 1 до {len(beats)}")
            duration = beats[args.beat - 1]["seconds"]
            if not isfinite(duration) or duration <= 0:
                parser.error("У шага нет положительной длительности")
            args.output.parent.mkdir(parents=True, exist_ok=True)
            def sample(t):
                return capture_frame(page, native, args.scene, beat=args.beat - 1, seconds=t)
            if suffix == ".mp4":
                movie(sample, duration, args.fps, args.output)
            else:
                filmstrip(sample, duration, args.output)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
