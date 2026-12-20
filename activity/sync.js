// Lógica de sincronización de la partida: funciones puras (se prueban con node --test).
export const PREFIX = 'undertale_web:';

/** Firma corta y estable del conjunto de claves de la partida (FNV-1a de 32 bits). */
export function sigOf(data) {
  let h = 0x811c9dc5;
  for (const k of Object.keys(data).sort()) {
    const s = k + '\u0000' + data[k] + '\u0001';
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  }
  return h.toString(16).padStart(8, '0') + ':' + Object.keys(data).length;
}

/**
 * Decide qué hacer al abrir la Activity.
 *  local  = partida del navegador (mapa clave→texto)   server = { rev, data|null }   meta = { rev, sig } de la última sincronización, o null
 * Devuelve: 'fresh' | 'upload' | 'apply' | 'same' | 'conflict'
 */
export function decideInitial({ local, server, meta }) {
  const localHas = Object.keys(local).length > 0;
  const serverHas = !!server.data && server.rev > 0;
  if (!serverHas) return localHas ? 'upload' : 'fresh';
  if (!localHas) return 'apply';
  const lsig = sigOf(local);
  if (lsig === sigOf(server.data)) return 'same';
  const localChanged = !meta || lsig !== meta.sig;
  const serverMoved = !meta || meta.rev !== server.rev;
  if (!localChanged) return 'apply';      // el navegador no tocó nada desde la última sincronización: manda el servidor
  if (!serverMoved) return 'upload';      // solo avanzó este dispositivo (p. ej. se cerró antes de subir)
  return 'conflict';                      // ambos avanzaron: que elija el jugador
}

/** Lee del almacenamiento (localStorage) solo las claves de la partida. */
export function collect(storage) {
  const out = {};
  for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && k.startsWith(PREFIX)) out[k] = storage.getItem(k); }
  return out;
}
/** Deja el almacenamiento exactamente igual que `data` (solo toca claves de la partida). */
export function applyTo(storage, data) {
  for (const k of Object.keys(collect(storage))) if (!(k in data)) storage.removeItem(k);
  for (const [k, v] of Object.entries(data)) storage.setItem(k, v);
}
