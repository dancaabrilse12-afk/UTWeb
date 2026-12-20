// Fuente de píxeles 5x7 y sprites propios (corazón, flechas). Todo se dibuja en <canvas>: sin imágenes ni fuentes externas.
const F = {
  A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[14,17,16,16,16,17,14],D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],
  F:[31,16,16,30,16,16,16],G:[14,17,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[14,4,4,4,4,4,14],J:[7,2,2,2,2,18,12],
  K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],M:[17,27,21,21,17,17,17],N:[17,17,25,21,19,17,17],O:[14,17,17,17,17,17,14],
  P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],
  U:[17,17,17,17,17,17,14],V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,21,10],X:[17,17,10,4,10,17,17],Y:[17,17,17,10,4,4,4],
  Z:[31,1,2,4,8,16,31],
  0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],3:[31,2,4,2,1,17,14],4:[2,6,10,18,31,2,2],
  5:[31,16,30,1,1,17,14],6:[6,8,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],9:[14,17,17,15,1,2,12],
  '.':[0,0,0,0,0,12,12],'-':[0,0,0,31,0,0,0],':':[0,12,12,0,12,12,0],'!':[4,4,4,4,4,0,4],'?':[14,17,1,2,4,0,4],
  '*':[0,4,21,14,21,4,0],'>':[16,8,4,2,4,8,16],'/':[1,1,2,4,8,16,16],"'":[4,4,8,0,0,0,0],' ':[0,0,0,0,0,0,0],
};
const strip = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
/** Texto apto para la fuente: sin tildes, mayúsculas y solo caracteres conocidos. */
export const pxSafe = (s) => strip(s).replace(/[^A-Z0-9.\-:!?*>/' ]/g, '').replace(/\s+/g, ' ').trim();

export function textCanvas(text, scale = 2, color = '#fff', shadow = false) {
  const t = pxSafe(text) || ' ';
  const w = (t.length * 6 - 1) * scale, h = 7 * scale, o = shadow ? scale : 0;
  const c = document.createElement('canvas');
  c.width = w + o; c.height = h + o; c.className = 'px';
  const g = c.getContext('2d');
  const pass = (col, dx, dy) => {
    g.fillStyle = col;
    [...t].forEach((ch, i) => (F[ch] || F['?']).forEach((row, y) => { for (let x = 0; x < 5; x++) if (row & (16 >> x)) g.fillRect(dx + (i * 6 + x) * scale, dy + y * scale, scale, scale); }));
  };
  if (shadow) pass('#000', o, o);
  pass(color, 0, 0);
  return c;
}

/** Sustituye el contenido de `el` por el texto en píxeles. */
export function setPx(el, text, { scale = 2, color = '#fff', shadow = false } = {}) {
  el.textContent = ''; el.setAttribute('aria-label', String(text)); el.appendChild(textCanvas(text, scale, color, shadow));
}

// Corazón del alma (9x9) y flecha (5x3): dibujos propios, no extraídos del juego.
const HEART = ['011000110','111101111','111111111','111111111','111111111','011111110','001111100','000111000','000010000'];
const ARROW = ['00100', '01110', '11111'];
function bmp(rows, color, scale) {
  const c = document.createElement('canvas'); c.width = rows[0].length * scale; c.height = rows.length * scale;
  const g = c.getContext('2d'); g.fillStyle = color;
  rows.forEach((r, y) => [...r].forEach((v, x) => { if (v === '1') g.fillRect(x * scale, y * scale, scale, scale); }));
  return c;
}
export const heartCanvas = (color = '#f00', scale = 3) => bmp(HEART, color, scale);
export const arrowCanvas = (color = '#fff', scale = 3) => bmp(ARROW, color, scale);
export const dataUrl = (canvas) => canvas.toDataURL('image/png');
export const GLYPHS = F; // lo usa el script que genera preview.png
