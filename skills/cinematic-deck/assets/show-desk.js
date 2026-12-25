// The presenter's side of a show: keys, click and swipe, overview, notes, presenter window with a clock, help, address, loading screen.
//   const desk = createDesk(show, { lang: 'en' }); await show.start({ progress: desk.progress }); desk.ready();
// The page holds only <canvas id="stage"> and, visible before the script arrives, <div id="loader"><i id="loader-bar"></i></div>. The rest is made here.
const WORDS = {
  en: { help: 'Controls', next: 'next', back: 'back', all: 'all scenes', notes: 'notes', presenter: 'presenter window', full: 'full screen', auto: 'autoplay', sound: 'sound', black: 'black screen', ends: 'first, last', this: 'this help', on: 'on', off: 'off', blocked: 'The browser did not open the window: allow pop-ups for this page', after: 'Next', end: 'The last scene', clicks: 'clicks left here', none: 'No notes', click: 'click', space: 'space', reset: 'Click to restart the clock', calm: 'Reduced motion is on in this system. R brings the motion back', motion: 'motion' },
  ru: { help: 'Управление', next: 'дальше', back: 'назад', all: 'все сцены', notes: 'заметки', presenter: 'окно докладчика', full: 'во весь экран', auto: 'автопоказ', sound: 'звук', black: 'чёрный экран', ends: 'в начало, в конец', this: 'эта справка', on: 'включено', off: 'выключено', blocked: 'Браузер не открыл окно: разрешите всплывающие окна для этой страницы', after: 'Дальше', end: 'Последняя сцена', clicks: 'щелчков до конца сцены', none: 'Заметок нет', click: 'щелчок', space: 'пробел', reset: 'Нажмите, чтобы начать отсчёт заново', calm: 'В системе включено уменьшение движения. Клавиша R вернёт движение', motion: 'движение' },
};
const CSS = `#ov,#help,#notes,#toast,#fn{font:500 16px/1.45 var(--ui,system-ui,sans-serif);color:#1B1815;-webkit-font-smoothing:antialiased}
#ov{position:fixed;inset:0;display:none;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));align-content:start;gap:24px 20px;padding:32px;overflow:auto;background:#F6F2EA}#ov.on{display:grid}
#ov button{all:unset;cursor:pointer;display:block}#ov img,#ov .ph{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px;background:#E4DDD0;outline:1px solid #0000001a;outline-offset:-1px}#ov span{display:block;margin-top:8px;font-variant-numeric:tabular-nums}#ov button:focus-visible img,#ov button:focus-visible .ph{outline:3px solid #A8431C;outline-offset:2px}
#help{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);display:none;padding:28px 32px;border-radius:18px;background:#FBF8F1;box-shadow:0 18px 60px #0005}#help.on{display:block}#help h2{margin:0 0 14px;font-size:20px}#help p{display:grid;grid-template-columns:190px 1fr;margin:0;padding:5px 0}#help kbd{font:600 14px var(--ui,system-ui);padding:2px 8px;border-radius:6px;background:#ECE5D8}
#notes{position:fixed;left:32px;right:32px;bottom:28px;display:none;max-height:38vh;overflow:auto;padding:18px 24px;border-radius:14px;background:#FBF8F1f2;box-shadow:0 10px 40px #0004;font-size:20px;white-space:pre-line}#notes.on{display:block}
#toast{position:fixed;left:50%;bottom:40px;transform:translateX(-50%);padding:10px 18px;border-radius:10px;background:#1B1815e6;color:#fff;opacity:0;transition:opacity .2s;pointer-events:none}#toast.on{opacity:1}
#fn{position:fixed;right:12px;bottom:10px;padding:3px 8px;border-radius:6px;background:#0007;color:#fff;font-size:12px;font-variant-numeric:tabular-nums;pointer-events:none}#said{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}`;

// numbers: "scene.beat" in the corner, so that a remark can name a frame. Switch it off for the hall if it disturbs.
export function createDesk(show, { lang = 'en', words = {}, numbers = true, edge = 0.18 } = {}) {
  const t = { ...WORDS[lang], ...words }, $ = id => document.getElementById(id), noted = Object.keys(show.notes).length > 0, canvas = $('stage');
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style); const el = (id, tag = 'div') => { const o = document.createElement(tag); o.id = id; document.body.append(o); return o; };
  const ov = el('ov'), help = el('help'), notes = el('notes'), toast = el('toast'), said = el('said'), fn = numbers ? el('fn') : null; said.setAttribute('aria-live', 'polite'); toast.setAttribute('role', 'status');
  let win = null, t0 = 0, off = 0;
  const say = m => { toast.textContent = m; toast.classList.add('on'); clearTimeout(off); off = setTimeout(() => toast.classList.remove('on'), 400 + m.length * 60); }, state = (n, v) => say(`${n[0].toUpperCase() + n.slice(1)}: ${v ? t.on : t.off}`);
  const left = i => { const { d, s } = show.S[i.index]; return d.beats.filter((b, k) => k > s.beat && b.click).length; };

  const ACTIONS = [
    { codes: ['ArrowRight', 'ArrowDown', 'Space', 'PageDown', 'Enter', 'NumpadEnter'], keys: ['→', t.space, t.click], text: t.next, run: () => show.next() }, { codes: ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'], keys: ['←'], text: t.back, run: () => show.back() },
    { codes: ['KeyO'], keys: ['O'], text: t.all, run: overview }, noted && { codes: ['KeyN'], keys: ['N'], text: t.notes, run: () => notes.classList.toggle('on') }, noted && { codes: ['KeyP'], keys: ['P'], text: t.presenter, run: presenter }, { codes: ['KeyF'], keys: ['F'], text: t.full, run: full },
    { codes: ['KeyA'], keys: ['A'], text: t.auto, run: () => { show.auto = !show.auto; } }, show.sound && { codes: ['KeyM'], keys: ['M'], text: t.sound, run: () => state(t.sound, !show.sound.mute()) }, { codes: ['KeyB', 'Period'], keys: ['B', '.'], text: t.black, run: () => show.blackout() },
    { codes: ['KeyR'], keys: ['R'], text: t.motion, run: () => { show.reduced = !show.reduced; state(t.motion, !show.reduced); } }, { codes: ['Home'], keys: ['Home', 'End'], text: t.ends, run: () => show.jump(0) }, { codes: ['End'], run: () => { const k = show.S.length - 1; show.jump(k, show.S[k].d.beats.length - 1, true); } }, { codes: ['Slash', 'KeyH'], keys: ['?'], text: t.this, run: () => help.classList.toggle('on') },
  ].filter(Boolean);
  help.innerHTML = `<h2>${t.help}</h2>` + ACTIONS.filter(a => a.keys).map(a => `<p><span>${a.keys.map(k => `<kbd>${k}</kbd>`).join(' ')}</span><span>${a.text}</span></p>`).join('');

  function moved() {
    const i = show.info(), hash = `#${encodeURIComponent(i.id)}${i.beat ? '-' + i.beat : ''}`; try { if (location.hash !== hash) history.replaceState(null, '', hash); } catch { /* inside a frame without an address */ }
    notes.textContent = i.notes || t.none; if (fn) fn.textContent = `${i.index + 1}.${i.beat + 1}`; if (said.dataset.id !== i.id) { said.dataset.id = i.id; said.textContent = `${i.index + 1}. ${i.title || ''}`; } refresh();
  }
  show.on('move', moved); show.on('auto', () => state(t.auto, show.auto));

  function overview() {
    if (ov.classList.toggle('on')) { ov.replaceChildren(...show.S.map((e, k) => { const b = document.createElement('button'), p = document.createElement(show.thumbs[k] ? 'img' : 'div'), s = document.createElement('span'); if (show.thumbs[k]) { p.src = show.thumbs[k]; p.alt = ''; } else p.className = 'ph'; s.textContent = `${k + 1}. ${e.d.title || e.d.id}`; b.append(p, s); b.onclick = () => { ov.classList.remove('on'); show.jump(k); }; return b; })); const c = ov.children[show.cur]; c.focus(); c.scrollIntoView({ block: 'center' }); }
  }
  function walk(code) { const c = [...ov.children], k = c.indexOf(document.activeElement), row = c.filter(b => b.offsetTop === c[0].offsetTop).length, d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: row, ArrowUp: -row }[code]; if (d && c[k + d]) c[k + d].focus(); return !!d; }

  function refresh() {
    if (!win || win.closed) return; const d = win.document, i = show.info(), n = show.S[i.index + 1], s = t0 ? Math.floor((performance.now() - t0) / 1000) : 0, two = x => String(x).padStart(2, '0'), set = (id, v) => { const o = d.getElementById(id); if (o && o.textContent !== v) o.textContent = v; };
    set('cur', `${i.index + 1} / ${show.S.length}  ${i.title || ''}`); set('nt', i.notes || t.none); set('left', `${left(i)} ${t.clicks}`); set('tm', `${two(Math.floor(s / 60))}:${two(s % 60)}`); set('now', new Date().toTimeString().slice(0, 5)); set('nxt', n ? `${t.after}: ${n.d.title || n.d.id}` : t.end); const im = d.getElementById('nx'), src = n && show.thumbs[n.i] || ''; im.hidden = !src; if (src && im.src !== src) im.src = src;
  }
  function presenter() {
    if (win && !win.closed) return win.focus(); win = open('', 'presenter', 'width=1040,height=660'); if (!win) return say(t.blocked); const d = win.document, icon = document.querySelector('link[rel~=icon]');
    d.open(); d.write(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${t.presenter}</title><style>body{margin:0;box-sizing:border-box;height:100vh;padding:28px;display:grid;grid-template-columns:1fr 340px;gap:32px;font:18px/1.45 system-ui,sans-serif;background:#FBF8F1;color:#1B1815}#cur{font-weight:700}#left,#nxt,#now{color:#5a534a}#nt{margin-top:18px;font-size:26px;line-height:1.45;white-space:pre-line}main{overflow:auto}#tm{all:unset;cursor:pointer;font:700 56px/1 system-ui;font-variant-numeric:tabular-nums}#tm:focus-visible{outline:3px solid #A8431C;outline-offset:6px}img{display:block;width:100%;margin-top:8px;border-radius:8px}#nxt{margin-top:28px}</style></head><body><main><div id="cur"></div><div id="left"></div><div id="nt"></div></main><aside><button id="tm" title="${t.reset}"></button><div id="now"></div><div id="nxt"></div><img id="nx" alt=""></aside></body></html>`); d.close(); if (icon) d.head.append(icon.cloneNode());
    d.getElementById('tm').onclick = () => { t0 = performance.now(); refresh(); }; win.addEventListener('keydown', onKey); clearInterval(presenter.timer); presenter.timer = setInterval(refresh, 1000); refresh();
  }
  async function full() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { /* not allowed here */ } }

  const touched = () => { show.sound?.unlock(); if (!t0) t0 = performance.now(); };
  function onKey(ev) {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return; touched();
    if (ov.classList.contains('on')) { if (ev.code === 'Escape' || ev.code === 'KeyO') { ov.classList.remove('on'); ev.preventDefault(); } else if (walk(ev.code)) ev.preventDefault(); return; }
    if (ev.code === 'Escape') return help.classList.remove('on');
    const a = ACTIONS.find(q => q.codes.includes(ev.code)) || ACTIONS.find(q => q.codes.includes(ev.key)); if (!a || (ev.repeat && !/^Arrow|^Page/.test(ev.code))) return; // remotes send a key without a code
    if (ev.view !== window && ev.target.id === 'tm' && /Space|Enter/.test(ev.code)) return; ev.preventDefault(); a.run();
  }
  if (!show.headless) {
    addEventListener('keydown', onKey); let d = null; canvas.addEventListener('pointerdown', e => { d = [e.clientX, e.clientY, performance.now()]; touched(); });
    // swipe; a short click: the left edge of the screen goes back, the rest forward
    canvas.addEventListener('pointerup', e => { if (!d) return; const x = e.clientX - d[0], y = e.clientY - d[1], ms = performance.now() - d[2]; d = null; if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y)) x < 0 ? show.next() : show.back(); else if (Math.hypot(x, y) < 10 && ms < 600) e.button === 2 || e.clientX < innerWidth * edge ? show.back() : show.next(); });
    canvas.addEventListener('contextmenu', e => e.preventDefault()); canvas.style.touchAction = 'none';
  }
  return {
    say, progress: p => { const b = $('loader-bar'); if (b) b.style.transform = `scaleX(${p.toFixed(3)})`; },
    ready() { const l = $('loader'); if (l) { l.classList.add('off'); setTimeout(() => l.remove(), 900); } moved(); if (show.reduced) say(t.calm); },
  };
}
