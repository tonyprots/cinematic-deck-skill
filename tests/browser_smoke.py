"""Integration test against a freshly built example. Pass the presenter file in DECK."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

skill = Path(os.environ.get("SKILL_DIR", Path(__file__).resolve().parents[1] / "skills/cinematic-deck")).resolve()
sys.path.insert(0, str(skill / "scripts"))
sys.path.insert(0, str(skill / "scripts/deck-checks"))
from _capture import frame, open_show
from _deck import DECK, DRAW_FRAME, launch, open_deck, plan, words

icon = """() => {
  const url = document.querySelector('link[rel~=icon]')?.href || '';
  if (!url.startsWith('data:image/svg+xml,')) return false;
  return new DOMParser().parseFromString(decodeURIComponent(url.slice(url.indexOf(',')+1)), 'image/svg+xml')
    .documentElement.localName === 'svg';
}"""


def test_storyboard(browser):
    page = browser.new_page()
    for width in (360, 1280):
        page.set_viewport_size({"width": width, "height": 900})
        page.goto((skill / "assets/storyboard.html").as_uri())
        assert page.evaluate(icon)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        gaps = page.evaluate("""() => {
          const distances = nodes => {
            const rects = Array.from(nodes, n => n.getBoundingClientRect());
            return rects.slice(1).map((r, i) => r.top - rects[i].bottom);
          };
          return [...distances(document.querySelectorAll('h1,p,main')),
            ...Array.from(document.querySelectorAll('article'), card => distances(card.querySelectorAll('dd'))).flat()];
        }""")
        assert len(gaps) >= 8 and min(gaps) >= 8, (width, gaps)
        if os.getenv("SHOTS"):
            path = Path(os.environ["SHOTS"]) / f"storyboard-{width}.png"
            path.parent.mkdir(exist_ok=True, parents=True)
            page.screenshot(path=path, full_page=True)
        print("storyboard width, minimum gap", width, min(gaps))
    page.close()


def test_custom_capture(browser):
    page = browser.new_page()
    page.add_init_script("""window.deckReview = {
      ready: Promise.resolve(), scenes: [{id: 'intro', beats: [{seconds: 1}]}],
      seek: (...args) => { window.pose = args; },
      transition: (...args) => { window.pose = args; }
    }""")
    scenes, native = open_show(page, skill / "assets/storyboard.html")
    assert not native and scenes[0]["id"] == "intro"
    assert frame(page, native, 'intro', beat=0, seconds=.5).startswith(b'\xff\xd8')
    assert page.evaluate("pose") == ['intro', 0, .5]
    assert frame(page, native, 'intro', progress=.7).startswith(b'\xff\xd8')
    assert page.evaluate("pose") == ['intro', .7]
    print("custom deckReview capture OK")
    page.close()


def test_transition(browser):
    pg, log = open_deck(browser, size=(960, 540), dpr=1, timeout=90)
    assert pg.evaluate(icon)
    scenes = pg.evaluate("__deck.test.list()")
    state = next(f(0) for d, f in plan(scenes) if d > 0 and f(0)["id"] == "desk" and "b" in f(0))
    pg.evaluate("""() => {
      const d = __deck;
      window.pose = () => {
        const {s, inst} = d.S[1];
        return [s.beat, s.at(1), inst.scene.getObjectByName('page-0').position.x];
      };
      d.jump(0, 3, true);
      d.on('move', () => {
        if (d.info().id === 'desk' && !d.info().moving && !window.arrival) window.arrival = pose();
      });
      d.next();
    }""")
    pg.wait_for_function("window.arrival", timeout=10_000)
    live = pg.evaluate("arrival")
    seam = pg.evaluate("() => { __deck.test.trans('desk', 1); return pose(); }")
    exported = pg.evaluate("async q => { const draw = " + DRAW_FRAME + "; await draw(__deck.test, q); return pose(); }", state)
    assert live[0] == seam[0] == exported[0] == 1, (live, seam, exported)
    assert abs(live[1] - exported[1]) <= 0.051, (live, exported)
    assert abs(seam[1] - exported[1]) < 1e-6 and abs(seam[2] - exported[2]) < 1e-6
    # Compare object positions at the exact live timestamp, including the fractional last tick.
    captured = pg.evaluate("t => { __deck.test.seek('desk',1,t); return pose(); }", live[1])
    assert abs(captured[2] - live[2]) < 1e-6
    assert not log['errors'] and not log['requests'], log
    print("live, transition, film", live, seam, exported)
    pg.close()


def test_settle(browser):
    pg, log = open_deck(browser, test=True, size=(480, 270), dpr=1)
    frames = pg.evaluate("""async () => {
      const { S, test: T } = __deck, calls = [];
      for (const e of S.slice(0, 2)) e.inst.settle = async () => { calls.push(e.i); };
      const check = async () => {
        const before = T.scenesDrawn, waited = await T.settle();
        return [waited, calls.splice(0).sort(), T.scenesDrawn > before];
      };
      T.seek(0); const clip = await check();
      T.trans(1, .5); const both = await check();
      T.seek(2); const plain = await check();
      T.trans(2, .5); const outgoing = await check();
      S[1].d.enter = S[2].d.enter = 'cut';
      T.trans(1, 0); const cut = await check();
      T.trans(2, 0); const end = await check();
      return { clip, both, plain, outgoing, cut, end };
    }""")
    assert frames['clip'] == [True, [0], True], frames
    assert frames['both'] == [True, [0, 1], True], frames
    assert frames['outgoing'] == frames['cut'] == [True, [1], True], frames
    assert frames['plain'] == frames['end'] == [False, [], False], frames
    assert not log['errors'] and not log['requests'], log
    pg.close()


def test_reading(browser):
    pg = browser.new_page(viewport={"width": 960, "height": 540}, reduced_motion="reduce")
    pg.goto(DECK.as_uri())
    pg.wait_for_function("window.ready || window.bootError", timeout=90_000)
    assert pg.evaluate("window.__deck?.reduced")
    pg.evaluate("""() => {
      window.stops = [];
      const record = () => {
        const {id,beat,moving} = __deck.info();
        if (!moving) stops.push([id,beat,performance.now()]);
      };
      __deck.on('move', record);
      __deck.on('auto', record);
    }""")
    pg.keyboard.press("a")
    pg.wait_for_function("stops.length > 1 && !__deck.auto", timeout=55_000)
    stops = pg.evaluate("stops")
    intervals = [(b[2] - a[2]) / 1000 for a,b in zip(stops, stops[1:])]
    assert len(intervals) == 6 and min(intervals) >= 2.8, stops
    print("seconds per stop including transitions", [round(v, 2) for v in intervals])
    pg.close()


def test_delivery(browser):
    pub, log = open_deck(browser, test=True, dpr=1, path=DECK.with_name('public.html'))
    assert pub.evaluate(icon) and pub.evaluate("__deck.test.notes()") == {}
    assert pub.evaluate("document.getElementById('show-licenses').content.textContent.includes('three.js authors')")
    pub.evaluate("""() => {
        const T = __deck.test, seek = T.seek;
        window.visits = [];
        T.seek = (id, b, t) => { visits.push([id, b]); return seek(id, b, t); };
    }""")
    scenes = words(pub, capture=True)
    assert pub.evaluate('visits') == [[e['id'], i] for e in scenes for i in range(e['beats'])]
    stops = [[e['id'], i] for e in scenes for i, jpeg in e['frames'] if jpeg]
    assert len(stops) == 6
    assert not log['errors'] and not log['requests'], log
    pub.close()
    for audience in ('presenter', 'public'):
        pg = browser.new_page()
        pg.goto(DECK.with_name(f'spare-{audience}.html').as_uri())
        assert pg.evaluate(icon) and pg.locator('section').count() == 6
        assert pg.evaluate("Array.from(document.querySelectorAll('section'), s => [s.dataset.scene, +s.dataset.beat])") == stops
        assert bool(pg.locator('aside').count()) == (audience == 'presenter')
        if audience == 'presenter':
            assert 'Let the door open' in pg.locator('section[data-scene=morning][data-beat="3"] aside').text_content()
        pg.close()
    print("audiences, notes, licences and icons OK")


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = launch(p)
        try:
            test_storyboard(browser)
            test_custom_capture(browser)
            test_transition(browser)
            test_settle(browser)
            test_reading(browser)
            test_delivery(browser)
        finally:
            browser.close()
