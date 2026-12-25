"""Turns raw recordings into show sounds: cut, filter, fades, one loudness scale. Needs ffmpeg.

python -I prepare-sfx.py /abs/sfx.json [name ...]
sfx.json: { "from": "source", "to": "src/sfx", "sounds": { "door": { "file": "door-raw.mp3", "source": "https://...", "license": "CC0",
            "start": 0.28, "length": 2.1, "filter": "highpass=f=60,lowpass=f=6000", "in": 0.008, "out": 0.5, "loudness": -27, "peak": -13 } } }
A sound without a source and a licence is refused. Any licence other than CC0 or "own" also needs "credit": the line to show.
Writes CREDITS.md next to the sounds. "onset" is how long after its start the sound is heard: add it to nothing, cut it off with "start"."""
import array, json, re, subprocess, sys, tempfile
from pathlib import Path

cfg = Path(sys.argv[1]).resolve(); C = json.loads(cfg.read_text()); SRC, OUT = cfg.parent / C['from'], cfg.parent / C['to']; OUT.mkdir(parents=True, exist_ok=True)
only, bad, rows = sys.argv[2:], 0, []


def ff(*a, **k): return subprocess.run(['ffmpeg', '-v', 'error', '-y', *map(str, a)], check=True, capture_output=True, **k)


def loudness(f):  # loudest moment (400 ms) and true peak
    e = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(f), '-af', 'apad=pad_dur=1,ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return max(float(x) for x in re.findall(r'M:\s*(-?[\d.]+)', e)), float(re.findall(r'Peak:\s*(-?[\d.]+)', e)[-1])


def onset(f):
    a = array.array('h', ff('-i', f, '-ac', 1, '-ar', 48000, '-f', 's16le', '-').stdout); top = max(map(abs, a)) or 1
    return next(i for i, v in enumerate(a) if abs(v) > top * 0.15) / 48


for name, s in C['sounds'].items():
    if not s.get('source') or not s.get('license') or (s['license'] not in ('CC0', 'own') and not s.get('credit')):
        bad += 1; print(f'{name:10} REFUSED: no source, licence or credit'); continue
    rows.append(f"| {name} | {s['source']} | {s['license']} | {s.get('credit', '')} |")
    if only and name not in only: continue
    d, fo, fi = s['length'], s.get('out', 0.2), s.get('in', 0.008); out = OUT / f'{name}.mp3'
    with tempfile.TemporaryDirectory() as t:
        w = Path(t) / 'a.wav'; ff('-ss', s.get('start', 0), '-t', d, '-i', SRC / s['file'], '-af', ','.join(filter(None, [s.get('filter'), f'afade=t=in:d={fi}', f'afade=t=out:st={d - fo}:d={fo}'])), '-ac', 1, '-ar', 48000, w)
        gain, peak = s['loudness'] - loudness(w)[0], 10 ** (s.get('peak', -13) / 20)
        ff('-i', w, '-af', f'volume={gain}dB,alimiter=limit={peak:.4f}:attack=1:release=50:level=false', '-map_metadata', -1, '-b:a', '96k', out)
    m, p = loudness(out); o = onset(out); late = o > 30 and fi < 0.05; quiet = m < s['loudness'] - 3; bad += late
    print(f"{name:10} {d:4.1f} s  {m:6.1f} LUFS  peak {p:6.1f} dB  onset {o:4.0f} ms  {out.stat().st_size // 1024} KB{'  <- LATE: raise start' if late else ''}{'  (held back by the peak limit)' if quiet else ''}")
(OUT / 'CREDITS.md').write_text('| Sound | Source | Licence | Credit |\n|---|---|---|---|\n' + '\n'.join(rows) + '\n')
print('problems', bad); sys.exit(1 if bad else 0)
