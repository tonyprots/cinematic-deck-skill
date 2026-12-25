"""Use the show engine directly, or the deckReview contract of a custom show."""
import base64
import re
import sys

from playwright.sync_api import TimeoutError as PlaywrightTimeout


def launch(playwright):
    args = ["--enable-unsafe-swiftshader"]
    if sys.platform == "darwin":
        args += ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"]
    return playwright.chromium.launch(args=args)


def open_show(page, html, query="", adapter=None):
    page.route(re.compile(r"^https?://"), lambda route: route.abort())
    page.goto(html.as_uri() + query, wait_until="load")
    if adapter:
        page.evaluate(adapter.read_text(encoding="utf-8"))
    try:
        page.wait_for_function(
            "window.bootError || window.deckReview?.scenes?.length || window.__deck?.test?.list",
            timeout=10_000)
    except PlaywrightTimeout:
        raise SystemExit("Expected __deck.test or deckReview. For a custom show, supply --adapter.")
    native = not adapter and page.evaluate("!!window.__deck?.test?.list && !window.deckReview?.scenes?.length")
    if native:
        page.wait_for_function("window.ready || window.bootError", timeout=120_000)
    error = page.evaluate("window.bootError || null")
    if error:
        raise SystemExit(f"Show failed to start: {error}")
    if native:
        # Expose only durations and scene identifiers. A capture report may leave the project.
        scenes = page.evaluate("""() => __deck.test.list().map(e => ({
          id: e.id, beats: e.durs.map(seconds => ({seconds}))
        }))""")
    else:
        page.wait_for_function("window.deckReview?.scenes?.length", timeout=10_000)
        page.evaluate("deckReview.ready")
        scenes = page.evaluate("deckReview.scenes")
    page.evaluate("document.fonts.ready")
    if not scenes:
        raise SystemExit("No scenes to capture")
    return scenes, native


def frame(page, native, scene, *, beat=None, seconds=None, progress=None):
    if native:
        # Read before the compositor clears WebGL's default drawing buffer.
        url = page.evaluate("""async ([id, beat, seconds, p]) => {
          const test = __deck.test;
          if (p === null) test.seek(id, beat, seconds);
          else test.trans(id, p);
          await test.settle?.();
          return document.getElementById('stage').toDataURL('image/jpeg', 0.92);
        }""", [scene, beat, seconds, progress])
        return base64.b64decode(url.split(",", 1)[1])
    if progress is None:
        page.evaluate("([s,b,t]) => deckReview.seek(s,b,t)", [scene, beat, seconds])
    else:
        page.evaluate("([s,p]) => deckReview.transition(s,p)", [scene, progress])
    return page.screenshot(type="jpeg", quality=92, timeout=60_000)
