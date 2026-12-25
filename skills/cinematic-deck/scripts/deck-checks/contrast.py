"""Estimate contrast at each stop. Compare glyph interiors to the same pixels without text.
Older shows without glyphs get a labelled whole-box estimate, not proof of legibility.
DECK=… [ONLY=id,id] [SAMPLE_LIGHT=1] [DPR=2] python -I contrast.py"""
import base64
import io
import os
import sys
from pathlib import Path

from PIL import Image

# Two crops side by side: the real frame masked by glyph coverage, then its background.
# Hide only text materials. seek() sets mesh visibility and would bring hidden meshes back.
READ = """async ([index, id, beat, at]) => {
  const T = __deck.test, stage = document.getElementById('stage');
  const draw = () => T.seek(id, beat, at ?? 30);
  draw();
  if (await T.settle?.()) draw();
  const boxes = T.boxes(), items = __deck.S?.[index]?.items?.filter(t => t.a > .05);
  const paired = items?.length === boxes.length && items.every(t => t.glyphs?.length);
  // Skip deliberate fades during motion. The settled frame still checks every visible label.
  if (at !== null && !paired) return [];
  const k = stage.width / 1920;
  const crops = boxes.map((box, i) => {
    const item = paired ? items[i] : null;
    if (at !== null && item.a < .99) return null;
    const x = Math.max(0, Math.round(box.x * k)), y = Math.max(0, Math.round(box.y * k));
    const w = Math.min(stage.width, Math.round((box.x + box.w) * k)) - x;
    const h = Math.min(stage.height, Math.round((box.y + box.h) * k)) - y;
    if (w <= 0 || h <= 0) return { box };
    const c = document.createElement('canvas');
    c.width = paired ? w * 2 : w; c.height = h;
    const g = c.getContext('2d');
    if (item) {
      // The counter uses an atlas: each displayed slot has its own UV interval.
      for (const mesh of item.glyphs) {
        if (!mesh.visible) continue;
        const u = mesh.material.uniforms, src = u.map.value.image, uv = u.uG?.value;
        const width = mesh.scale.x * k, height = mesh.scale.y * k;
        g.drawImage(src, (uv?.x ?? 0) * src.width, 0, (uv?.y ?? 1) * src.width, src.height,
          mesh.position.x * k - width / 2 - x, -mesh.position.y * k - height / 2 - y, width, height);
      }
      g.globalCompositeOperation = 'source-in';
    }
    g.drawImage(stage, x, y, w, h, 0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    return { box, size: item?.size, c, g, x, y, w, h };
  }).filter(Boolean);
  if (paired && crops.length) {
    const materials = new Map(items.flatMap(t => t.glyphs.map(m => [m.material, m.material.visible])));
    try {
      materials.forEach((v, m) => { m.visible = false; });
      draw();
      for (const { g, x, y, w, h } of crops) if (g) g.drawImage(stage, x, y, w, h, w, 0, w, h);
    } finally {
      materials.forEach((v, m) => { m.visible = v; });
      draw();
    }
  }
  return crops.map(({ box, size, c }) => ({ box, size, paired, png: c?.toDataURL().split(',')[1] }));
}"""

LINEAR = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in (i / 255 for i in range(256))]


def luminance(pixel):
    r, g, b = pixel[:3]
    return .2126 * LINEAR[r] + .7152 * LINEAR[g] + .0722 * LINEAR[b]


def ratio(a, b):
    return (max(a, b) + .05) / (min(a, b) + .05)


def pixels(image):
    return image.get_flattened_data() if hasattr(image, 'get_flattened_data') else image.getdata()


def estimate(image, paired):
    if not paired:
        values = sorted(map(luminance, pixels(image.convert('RGB'))))
        offset = int(len(values) * .03)
        return ratio(values[offset], values[-offset - 1])
    width, height = image.width // 2, image.height
    ink = image.crop((0, 0, width, height)).convert('RGBA')
    background = image.crop((width, 0, width * 2, height)).convert('RGB')
    # Ignore antialiased edges. Use the lower 5th percentile to tolerate isolated noise.
    ratios = sorted(ratio(luminance(a), luminance(b)) for a, b in zip(pixels(ink), pixels(background)) if a[3] >= 240)
    return ratios[int(len(ratios) * .05)] if ratios else None


def samples(scene, motion):
    for beat in range(scene['beats']):
        yield beat, None
        if motion:
            length = scene['durs'][beat]
            if scene['next'][beat]:
                length = min(length, scene['starts'][beat])
            if length > 0:
                for fraction in (.25, .5, .75):
                    yield beat, fraction * length


def main():
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from _deck import launch, open_deck, tail
    from playwright.sync_api import sync_playwright

    only = set(filter(None, os.environ.get('ONLY', '').split(',')))
    bad = checked = legacy = 0
    with sync_playwright() as p:
        browser = launch(p)
        page, log = open_deck(browser, test=True, dpr=float(os.getenv('DPR', '1')))
        scenes = page.evaluate('__deck.test.list()')
        unknown = only - {s['id'] for s in scenes}
        if unknown:
            print('unknown scenes:', ', '.join(sorted(unknown)))
            return 2
        for index, scene in enumerate(scenes):
            sid = scene['id']
            if only and sid not in only:
                continue
            for beat, at in samples(scene, os.getenv('SAMPLE_LIGHT') == '1'):
                for crop in page.evaluate(READ, [index, sid, beat, at]):
                    box = crop['box']
                    if not box['text'].strip():
                        continue
                    checked += 1
                    legacy += not crop['paired']
                    image = Image.open(io.BytesIO(base64.b64decode(crop['png']))) if crop.get('png') else None
                    value = estimate(image, crop['paired']) if image else None
                    large = crop['size'] >= 24 if crop.get('size') else box['h'] >= 40
                    limit = 3 if large else 4.5
                    if value is None or value < limit:
                        bad += 1
                        detail = 'no measurable glyphs' if value is None else f'{value:.2f}:1 below {limit}:1'
                        when = 'settled' if at is None else f'{at:.2f}s'
                        print(f"{sid}:{beat} {when}  {detail}  «{box['text'][:40]}»")
        browser.close()
    if legacy:
        print(f'NOTE: {legacy} blocks estimated from whole boxes only. Check the actual text by eye.')
    print(f'blocks {checked}, flags {bad}')
    tail(log)
    if not checked:
        print('nothing was checked: no text blocks')
        return 2
    return int(bool(bad or log['errors'] or log['requests']))


if __name__ == '__main__':
    sys.exit(main())
