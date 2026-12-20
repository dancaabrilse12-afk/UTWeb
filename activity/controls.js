import { arrowCanvas, dataUrl, heartCanvas, textCanvas } from './pixel.js';

// Teclas del juego (las mismas que usa UTWeb): flechas, Z confirmar, X cancelar, C menú.
export const KEYS = {
  up:    { key: 'ArrowUp',    code: 'ArrowUp',    keyCode: 38 },
  down:  { key: 'ArrowDown',  code: 'ArrowDown',  keyCode: 40 },
  left:  { key: 'ArrowLeft',  code: 'ArrowLeft',  keyCode: 37 },
  right: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  z:     { key: 'z',          code: 'KeyZ',       keyCode: 90 },
  x:     { key: 'x',          code: 'KeyX',       keyCode: 88 },
  c:     { key: 'c',          code: 'KeyC',       keyCode: 67 },
};
const FROM_KEYBOARD = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', z: 'z', Z: 'z', x: 'x', X: 'x', c: 'c', C: 'c', Enter: 'z', Shift: 'x', Control: 'c' };
const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']);

/** Envía una tecla al juego (iframe del mismo origen) como evento de teclado real. */
function makeSender(getFrame) {
  const down = new Set();
  const fire = (name, type) => {
    const f = getFrame(); const win = f && f.contentWindow; if (!win || !win.document) return;
    const k = KEYS[name]; const doc = win.document;
    const ev = new win.KeyboardEvent(type, { key: k.key, code: k.code, keyCode: k.keyCode, which: k.keyCode, bubbles: true, cancelable: true });
    try { Object.defineProperty(ev, 'keyCode', { get: () => k.keyCode }); Object.defineProperty(ev, 'which', { get: () => k.keyCode }); } catch { /* ya definidas */ }
    (doc.getElementById('game') || doc).dispatchEvent(ev); // el lienzo; sube por document y window
  };
  return {
    press(n) { if (down.has(n)) return; down.add(n); fire(n, 'keydown'); },
    release(n) { if (!down.delete(n)) return; fire(n, 'keyup'); },
    releaseAll() { for (const n of [...down]) { down.delete(n); fire(n, 'keyup'); } },
    has: (n) => down.has(n),
  };
}

export function createControls({ root, getFrame, onChange }) {
  const send = makeSender(getFrame);
  const heart = dataUrl(heartCanvas('#f00', 4));
  const arrow = dataUrl(arrowCanvas('rgba(255,255,255,.9)', 3));
  root.innerHTML = `
    <div class="stick" data-stick><i class="a up" style="background-image:url(${arrow})"></i><i class="a dn" style="background-image:url(${arrow})"></i><i class="a lf" style="background-image:url(${arrow})"></i><i class="a rt" style="background-image:url(${arrow})"></i><b class="knob" style="background-image:url(${heart})"></b></div>
    <div class="btns">${['z', 'x', 'c'].map((n) => `<button type="button" class="tb tb-${n}" data-key="${n}" aria-label="${n.toUpperCase()}"></button>`).join('')}</div>`;
  for (const n of ['z', 'x', 'c']) {
    const b = root.querySelector(`[data-key=${n}]`);
    b.style.setProperty('--glyph', `url(${dataUrl(textCanvas(n.toUpperCase(), 5, '#fff'))})`);
    b.style.setProperty('--glyph-on', `url(${dataUrl(textCanvas(n.toUpperCase(), 5, '#000'))})`);
  }

  // Cada control captura su propio puntero: joystick y botones funcionan a la vez (multitáctil).
  const stick = root.querySelector('[data-stick]'), knob = stick.querySelector('.knob');
  let sp = null; // pointerId del joystick
  const dirs = { up: false, down: false, left: false, right: false };
  const setDir = (name, on) => { if (dirs[name] !== on) { dirs[name] = on; on ? send.press(name) : send.release(name); } };
  const move = (e) => {
    const r = stick.getBoundingClientRect(); const R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const dead = R * 0.26, T = 0.4142; // tan(22,5°): 8 direcciones como en el juego
    const ax = Math.abs(dx), ay = Math.abs(dy);
    setDir('left', dx < -dead && ax > ay * T); setDir('right', dx > dead && ax > ay * T);
    setDir('up', dy < -dead && ay > ax * T);   setDir('down', dy > dead && ay > ax * T);
    const len = Math.hypot(dx, dy), max = R * 0.62;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  };
  const endStick = () => { sp = null; for (const n of Object.keys(dirs)) setDir(n, false); knob.style.transform = ''; stick.classList.remove('on'); };
  stick.addEventListener('pointerdown', (e) => { if (sp !== null) return; e.preventDefault(); sp = e.pointerId; stick.setPointerCapture(sp); stick.classList.add('on'); move(e); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === sp) { e.preventDefault(); move(e); } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(t, (e) => { if (e.pointerId === sp) endStick(); });

  const held = new Map(); // pointerId -> tecla
  for (const b of root.querySelectorAll('[data-key]')) {
    const n = b.dataset.key;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); held.set(e.pointerId, n); b.setPointerCapture(e.pointerId); b.classList.add('on'); send.press(n); });
    const up = (e) => { if (held.get(e.pointerId) !== n) return; held.delete(e.pointerId); if (![...held.values()].includes(n)) { b.classList.remove('on'); send.release(n); } };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
  }
  for (const t of ['contextmenu', 'selectstart', 'dragstart']) root.addEventListener(t, (e) => e.preventDefault());

  const releaseAll = () => { sp !== null && endStick(); held.clear(); root.querySelectorAll('.on').forEach((b) => b.classList.remove('on')); send.releaseAll(); };
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  // Teclado físico mientras el foco está en la Activity (no en el juego): se reenvía y no se desplaza la página.
  const kb = (type) => (e) => {
    if (BLOCK.has(e.key)) e.preventDefault();
    const name = FROM_KEYBOARD[e.key]; if (!name || e.metaKey || e.altKey) return;
    if (e.target && e.target.tagName === 'INPUT') return;
    e.preventDefault(); type === 'down' ? send.press(name) : send.release(name);
  };
  addEventListener('keydown', kb('down'), { passive: false });
  addEventListener('keyup', kb('up'), { passive: false });

  // ¿Pantalla táctil? `?touch=1` / `?touch=0` fuerzan el modo; sin parámetro, se detecta el puntero principal.
  const q = new URLSearchParams(location.search).get('touch');
  const detect = () => q === '1' || (q !== '0' && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches));
  let touch = detect();
  const apply = () => { document.body.classList.toggle('touch', touch); onChange && onChange(touch); };
  matchMedia('(pointer: coarse)').addEventListener?.('change', () => { touch = detect(); apply(); });
  addEventListener('touchstart', () => { if (!touch && q !== '0') { touch = true; apply(); } }, { passive: true, once: true });
  apply();
  return { releaseAll, isTouch: () => touch, send };
}
