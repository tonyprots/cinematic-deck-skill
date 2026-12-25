"""Capture every beat and five poses per seam of a show (Playwright)."""
import argparse
import json
import sys
from math import isfinite
from pathlib import Path

from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from _capture import frame, launch, open_show


def capture(page, deck_path, directory, query, adapter):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    scenes, native = open_show(page, deck_path, query, adapter)
    if len({s["id"] for s in scenes}) != len(scenes):
        raise ValueError("Каждой сцене нужен уникальный id")
    for scene_number, scene in enumerate(scenes, 1):
        scene_id = scene["id"]
        if not scene["beats"]:
            raise ValueError(f"В сцене {scene_id} нет состояний для съёмки")
        for beat_index, beat in enumerate(scene["beats"]):
            seconds = beat["seconds"]
            if not isfinite(seconds) or seconds < 0:
                raise ValueError(f"Неверное время кадра в {scene_id}")
            dest = directory / f"{scene_number:02}-b{beat_index + 1:02}.jpg"
            dest.write_bytes(frame(page, native, scene_id, beat=beat_index, seconds=seconds))
        if scene_number > 1:
            for percent in (0, 25, 50, 75, 100):
                dest = directory / f"{scene_number:02}-t{percent}.jpg"
                dest.write_bytes(frame(page, native, scene_id, progress=percent / 100))
    report = {"viewport": page.viewport_size, "scenes": scenes, "page_errors": errors}
    (directory / "capture.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--width", type=int, default=1280)
    parser.add_argument("--height", type=int, default=720)
    parser.add_argument("--query", default="", help="Query string including leading ?")
    parser.add_argument("--adapter", type=Path, help="Optional local JS that installs deckReview")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    if any(args.output.iterdir()):
        parser.error("Для прогона укажите новую или пустую папку")
    with sync_playwright() as playwright:
        browser = launch(playwright)
        page = browser.new_page(viewport={"width": args.width, "height": args.height},
                                device_scale_factor=1, service_workers="block")
        try:
            errors = capture(page, args.html.resolve(), args.output, args.query, args.adapter)
        finally:
            browser.close()
    if errors:
        raise SystemExit("Ошибки страницы сохранены в capture.json")


if __name__ == "__main__":
    main()
