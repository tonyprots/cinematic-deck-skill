"""Capture an offline HTML show that exposes the deckReview interface (Playwright)."""
import argparse
import json
import re
from math import isfinite
from pathlib import Path

from playwright.sync_api import sync_playwright


def capture(page, deck_path, directory, query, adapter):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route(re.compile(r"^https?://"), lambda route: route.abort())
    page.goto(deck_path.as_uri() + query, wait_until="load")
    if adapter:
        page.evaluate(adapter.read_text(encoding="utf-8"))
    page.wait_for_function("window.deckReview?.scenes?.length > 0", timeout=90_000)
    page.evaluate("window.deckReview.ready")
    page.evaluate("document.fonts.ready")
    scenes = page.evaluate("window.deckReview.scenes")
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
            page.evaluate("([s,b,t]) => deckReview.seek(s,b,t)", [scene_id, beat_index, seconds])
            dest = directory / f"{scene_number:02}-b{beat_index + 1:02}.jpg"
            page.screenshot(path=str(dest), quality=92, type="jpeg", timeout=60_000)
        if scene_number > 1:
            for percent in (25, 50, 75):
                page.evaluate("([s,p]) => deckReview.transition(s,p)", [scene_id, percent / 100])
                dest = directory / f"{scene_number:02}-t{percent}.jpg"
                page.screenshot(path=str(dest), quality=92, type="jpeg", timeout=60_000)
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
        browser = playwright.chromium.launch(args=["--enable-unsafe-swiftshader"])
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
