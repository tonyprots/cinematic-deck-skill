"""Render a directed camera move at its authored timing through the deckReview API."""
import argparse
from io import BytesIO
from math import ceil, isfinite
from pathlib import Path
import re
import shutil
import subprocess

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright


def sample(page, scene, beat, seconds):
    page.evaluate("([s,b,t]) => deckReview.seek(s,b,t)", [scene, beat, seconds])
    return page.screenshot(type="jpeg", quality=90, timeout=60_000)


def filmstrip(page, scene, beat, duration, output):
    width, height = 400, 225
    count = 9
    image = Image.new("RGB", (3 * width, 3 * (height + 25)), "#1d2023")
    pen = ImageDraw.Draw(image)
    for index in range(count):
        t = duration * index / (count - 1)
        with Image.open(BytesIO(sample(page, scene, beat, t))) as frame:
            frame.thumbnail((width, height), Image.Resampling.LANCZOS)
            x, y = index % 3 * width, index // 3 * (height + 25)
            image.paste(frame, (x, y))
            pen.text((x + 10, y + height + 5), f"{t:.2f} s", fill="white")
    image.save(output, quality=93)


def movie(page, scene, beat, duration, fps, output):
    if not shutil.which("ffmpeg"):
        raise SystemExit("Для MP4 требуется ffmpeg. Лист фаз доступен отдельно.")
    cmd = ["ffmpeg", "-v", "error", "-n", "-f", "image2pipe", "-vcodec", "mjpeg",
           "-framerate", str(fps), "-i", "-", "-t", str(duration),
           "-c:v", "libx264", "-crf", "19", "-pix_fmt", "yuv420p",
           "-movflags", "+faststart", str(output)]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as proc:
        try:
            for index in range(ceil(duration * fps)):
                proc.stdin.write(sample(page, scene, beat, index / fps))
        finally:
            proc.stdin.close()
        if proc.wait():
            raise SystemExit("ffmpeg не закончил запись")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("scene", help="scene id from deckReview.scenes")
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
        browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
        try:
            page = browser.new_page(viewport={"width": 1280, "height": 720},
                                    device_scale_factor=1, service_workers="block")
            page.route(re.compile(r"^https?://"), lambda route: route.abort())
            page.goto(args.html.resolve().as_uri())
            page.wait_for_function("window.deckReview?.scenes?.length", timeout=90_000)
            page.evaluate("deckReview.ready")
            page.evaluate("document.fonts.ready")
            scenes = {s["id"]: s for s in page.evaluate("deckReview.scenes")}
            if args.scene not in scenes:
                parser.error("Доступные сцены: " + ", ".join(scenes))
            beats = scenes[args.scene]["beats"]
            if not 1 <= args.beat <= len(beats):
                parser.error(f"Шаг должен быть от 1 до {len(beats)}")
            duration = beats[args.beat - 1]["seconds"]
            if not isfinite(duration) or duration <= 0:
                parser.error("У шага нет положительной длительности")
            args.output.parent.mkdir(parents=True, exist_ok=True)
            if suffix == ".mp4":
                movie(page, args.scene, args.beat - 1, duration, args.fps, args.output)
            else:
                filmstrip(page, args.scene, args.beat - 1, duration, args.output)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
