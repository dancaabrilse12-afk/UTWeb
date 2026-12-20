import { DiscordSDK } from '@discord/embedded-app-sdk';
import { dataUrl, heartCanvas, pxSafe, setPx, textCanvas } from './pixel.js';
import { createControls } from './controls.js';
import { PREFIX, applyTo, collect, decideInitial, sigOf } from './sync.js';

const $ = (s) => document.querySelector(s);
const q = new URLSearchParams(location.search);
const inDiscord = q.has('frame_id');                 // dentro de Discord el proxy añade frame_id; fuera = modo local
const API = '/.proxy/api/undertale';                  // asignación de URL "/api" -> servidor de Piedrín (Render)
const META = 'ut_sync:meta';
const frame = $('#game'), preview = $('#preview'), overlay = $('#overlay');

const st = { sdk: null, user: null, token: null, session: null, rev: 0, meta: null, mode: 'compact', started: false, hasSave: false, conn: 'connecting', lastSave: 0, busy: false, pending: false, prefs: {}, retryAt: 0, controls: null };

// ---------- utilidades ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class ApiError extends Error { constructor(status, code, data) { super(code); this.status = status; this.code = code; this.data = data; } }
const readMeta = () => { try { return JSON.parse(localStorage.getItem(META)) || null; } catch { return null; } };
const writeMeta = (m) => { st.meta = m; try { m ? localStorage.setItem(META, JSON.stringify(m)) : localStorage.removeItem(META); } catch { /* sin almacenamiento */ } };

/** Llamada a la API de Piedrín. Reintenta si el servidor de Render Free está despertando (502/503/504 o sin red). */
async function api(method, path, { body, token, retries = 0, keepalive = false } = {}) {
  const waits = [2000, 3000, 5000, 8000, 10000, 12000];
  for (let n = 0; ; n++) {
    let res = null, data = null;
    try {
      res = await fetch(API + path, { method, keepalive, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
      data = await res.json().catch(() => null);
    } catch { /* sin red */ }
    if (res && res.ok) return data;
    const code = data && data.error;
    const waking = !res || ([502, 503, 504].includes(res.status) && code !== 'capacity' && code !== 'disabled');
    if ((waking || (res && res.status === 429)) && n < retries) {
      if (waking) setConn('wake');
      await sleep(res && res.status === 429 ? Math.min(15000, (Number(res.headers.get('retry-after')) || 5) * 1000) : waits[Math.min(n, waits.length - 1)]);
      continue;
    }
    throw new ApiError(res ? res.status : 0, code || (res ? 'http_' + res.status : 'unreachable'), data);
  }
}

// ---------- interfaz en píxeles ----------
const HEART_URL = dataUrl(heartCanvas('#f00', 3));
document.documentElement.style.setProperty('--heart', `url(${HEART_URL})`);
function btnLabel(btn, text) {
  btn.textContent = '';
  const w = textCanvas(text, 3, '#fff', true), y = textCanvas(text, 3, '#ff0', true);
  w.classList.add('w'); y.classList.add('y'); btn.setAttribute('aria-label', text); btn.append(w, y);
}
const CONN = { connecting: ['CONECTANDO...', '#ff0'], wake: ['DESPERTANDO SERVIDOR...', '#ff0'], online: ['CONECTADO', '#0f0'], syncing: ['GUARDANDO...', '#ff0'], offline: ['SIN CONEXION', '#f00'], local: ['MODO LOCAL', '#ff0'] };
function setConn(c) {
  st.conn = c; const [txt, col] = CONN[c];
  setPx($('#connTxt'), txt, { scale: 2, color: col });
  $('#connHeart').style.backgroundImage = `url(${dataUrl(heartCanvas(col, 2))})`;
  $('#connHeart').classList.toggle('blink', c !== 'online' && c !== 'local');
}
const ago = (t) => { if (!t) return 'SIN GUARDAR'; const s = Math.max(0, Math.floor((Date.now() - t) / 1000)); return s < 60 ? `HACE ${s} S` : s < 3600 ? `HACE ${Math.floor(s / 60)} MIN` : `HACE ${Math.floor(s / 3600)} H`; };
function refreshInfo() {
  setPx($('#uName'), pxSafe(st.user?.name || '') || (inDiscord ? 'JUGADOR' : 'LOCAL'), { scale: 2 });
  setPx($('#uSes'), st.session ? pxSafe(st.session.id.slice(0, 6)) : '-', { scale: 2 });
  setPx($('#uSave'), st.token || !inDiscord ? ago(st.lastSave) : '-', { scale: 2 });
  btnLabel($('#bPlay'), st.hasSave ? 'CONTINUAR' : 'JUGAR');
  $('#bPlay').hidden = st.started;
}

// Cuadro de diálogo al estilo del juego (bloquea la pantalla hasta elegir).
function dialog(lines, buttons) {
  return new Promise((resolve) => {
    const box = $('#oBox'); box.textContent = '';
    for (const l of lines) { const p = document.createElement('p'); p.appendChild(textCanvas(l, 2, '#fff')); box.appendChild(p); }
    const row = document.createElement('div'); row.className = 'orow';
    for (const [label, value] of buttons) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pbtn'; btnLabel(b, label);
      b.addEventListener('click', () => { overlay.hidden = true; resolve(value); }); row.appendChild(b);
    }
    box.appendChild(row); overlay.hidden = false; st.controls?.releaseAll(); row.querySelector('button')?.focus();
  });
}

// ---------- modos de pantalla ----------
function focusGame() { try { frame.contentWindow?.focus(); } catch { /* */ } }
function setMode(m, { gesture = false } = {}) {
  st.mode = m; document.body.classList.toggle('full', m === 'full');
  if (gesture) {
    try { if (m === 'full' && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); else if (m !== 'full' && document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); } catch { /* Discord puede no permitirlo */ }
  }
  st.controls?.releaseAll(); setTimeout(focusGame, 50);
}
function startGame() {
  if (st.started) return; st.started = true;
  const extra = (st.prefs.autostart ? '&autostart' : '') + (q.has('errors') ? '&errors' : '');
  frame.addEventListener('load', () => setTimeout(focusGame, 50), { once: true });
  frame.src = `game.html?touch=0${extra}`; frame.hidden = false; preview.hidden = true; refreshInfo();
}

// ---------- sesión y sincronización ----------
async function openSession(auth) {
  const s = await api('POST', '/session', { token: auth, retries: 6, body: { guildId: st.sdk?.guildId ?? null, channelId: st.sdk?.channelId ?? null, instanceId: st.sdk?.instanceId ?? null } });
  Object.assign(st, { token: s.token, session: s.session, prefs: s.prefs || {}, hasSave: !!s.hasSave });
}
async function login() {
  const clientId = document.querySelector('meta[name=ut-client-id]')?.content || location.hostname.split('.')[0];
  if (!st.sdk) {
    st.sdk = new DiscordSDK(clientId); await st.sdk.ready();
    try { await st.sdk.commands.setOrientationLockState({ lock_state: 'unlocked', picture_in_picture_lock_state: 'unlocked', grid_lock_state: 'unlocked' }); } catch { /* la web no lo admite */ }
  }
  const authorize = async () => { const a = await st.sdk.commands.authorize({ client_id: clientId, response_type: 'code', state: '', prompt: 'none', scope: ['identify'] }); return a?.code ?? a?.data?.code; };
  let t;
  try { t = await api('POST', '/token', { body: { code: await authorize() }, retries: 6 }); }
  catch (e) { if (e.code !== 'code_rejected') throw e; t = await api('POST', '/token', { body: { code: await authorize() }, retries: 2 }); } // el código es de un solo uso
  st.user = t.user;
  try { await st.sdk.commands.authenticate({ access_token: t.access_token }); } catch { /* opcional */ }
  await openSession(t.auth);
}
async function upload(expectedRev, force = false) {
  const data = collect(localStorage);
  try {
    const r = await api('PUT', '/save', { token: st.token, body: { rev: expectedRev || 0, data, force }, retries: 2 });
    st.rev = r.rev; st.lastSave = Date.now(); writeMeta({ rev: r.rev, sig: sigOf(data) }); return { ok: true };
  } catch (e) { if (e.status === 409 && e.code === 'conflict') return { conflict: e.data }; throw e; }
}
const when = (t) => (t ? new Date(t).toLocaleString().replace(/[^0-9A-Za-z/:. -]/g, '') : '?');
const askConflict = (t) => dialog(['TU PARTIDA CAMBIO EN', 'OTRO DISPOSITIVO.', `NUBE: ${when(t)}`, 'CUAL QUIERES USAR?'], [['USAR NUBE', 'cloud'], ['USAR ESTE', 'local']]);
function reloadGame() { if (st.started) { try { frame.contentWindow.location.reload(); } catch { frame.src = frame.src; } } }
async function useCloud(server) { applyTo(localStorage, server.data || {}); st.rev = server.rev; st.lastSave = server.updatedAt || Date.now(); writeMeta({ rev: server.rev, sig: sigOf(server.data || {}) }); }

async function initialSync() {
  const server = await api('GET', '/save', { token: st.token, retries: 3 });
  const local = collect(localStorage); writeMeta(readMeta());
  const action = decideInitial({ local, server, meta: st.meta });
  st.lastSave = server.updatedAt || 0; st.rev = server.rev || 0;
  if (action === 'fresh') writeMeta(null);
  else if (action === 'same') writeMeta({ rev: server.rev, sig: sigOf(local) });
  else if (action === 'apply') await useCloud(server);
  else if (action === 'upload') { const r = await upload(server.rev); if (r.conflict) return resolveConflict(r.conflict); }
  else return resolveConflict(server);
  st.hasSave = Object.keys(collect(localStorage)).length > 0;
  return action;
}
async function resolveConflict(server) {
  const pick = await askConflict(server.updatedAt);
  if (pick === 'cloud') { await useCloud(server); reloadGame(); } else await upload(server.rev, true);
  st.hasSave = Object.keys(collect(localStorage)).length > 0; return 'conflict';
}
async function syncNow() {
  if (!st.token) return;
  if (st.busy) { st.pending = true; return; }
  const data = collect(localStorage);
  if (st.meta && st.meta.sig === sigOf(data)) return;
  st.busy = true; setConn('syncing');
  try {
    const r = await upload(st.rev);
    if (r.conflict) await resolveConflict(r.conflict);
    st.hasSave = true; setConn('online');
  } catch (e) { syncFailed(e); }
  finally { st.busy = false; if (st.pending) { st.pending = false; setTimeout(syncNow, 800); } refreshInfo(); }
}
function syncFailed(e) {
  if (e.code === 'session_replaced' || e.code === 'session_closed') return sessionLost(e.code === 'session_replaced' ? 'replaced' : 'closed');
  if (e.status === 401) return sessionLost('expired');
  setConn('offline'); // se reintenta en el siguiente ciclo
}
let lostShown = false;
async function sessionLost(reason) {
  if (lostShown) return; lostShown = true; st.token = null;
  const lines = reason === 'replaced' ? ['SESION ABIERTA EN', 'OTRO DISPOSITIVO.'] : reason === 'closed' ? ['LA SESION SE CERRO.'] : ['LA SESION CADUCO.'];
  await dialog([...lines, 'TU PROGRESO ESTA A SALVO.'], [['RETOMAR AQUI', 'resume']]);
  lostShown = false; await resume();
}
async function resume() {
  setConn('connecting');
  try { await login(); const a = await initialSync(); if (a === 'apply') reloadGame(); setConn('online'); refreshInfo(); }
  catch (e) { fatal(e); }
}
function fatal(e) {
  setConn('offline');
  const full = e.code === 'capacity';
  dialog(full ? ['SERVIDOR LLENO.', 'PRUEBA EN UN RATO.'] : e.code === 'disabled' ? ['UNDERTALE NO ESTA', 'CONFIGURADO EN EL BOT.'] : ['NO PUDE CONECTAR', 'CON PIEDRIN.'], [['REINTENTAR', 'retry']]).then(() => { (st.sdk ? resume() : boot()); });
}

async function exitGame() {
  st.controls?.releaseAll();
  try { await syncNow(); } catch { /* */ }
  if (st.token) await api('POST', '/session/close', { token: st.token, body: {} }).catch(() => {});
  st.token = null; setConn('offline'); try { st.sdk?.close(1000, 'Partida cerrada'); } catch { /* */ }
  await dialog(['PARTIDA CERRADA.', 'TU PROGRESO QUEDO GUARDADO.'], [['ENTRAR DE NUEVO', 'again']]);
  await resume();
}

// ---------- arranque ----------
function wire() {
  $('#bPlay').addEventListener('click', () => { startGame(); setMode(st.controls.isTouch() ? 'full' : 'compact', { gesture: st.controls.isTouch() }); });
  $('#bFull').addEventListener('click', () => { startGame(); setMode('full', { gesture: true }); });
  $('#bBack').addEventListener('click', () => setMode('compact', { gesture: true }));
  $('#bExit').addEventListener('click', exitGame);
  for (const [id, text] of [['#bFull', 'PANTALLA COMPLETA'], ['#bExit', 'SALIR'], ['#bBack', 'VOLVER']]) btnLabel($(id), text);
  setPx($('#title'), 'UNDERTALE', { scale: 4, color: '#fff', shadow: true });
  for (const [id, text] of [['#kName', 'JUGADOR:'], ['#kSes', 'SESION:'], ['#kSave', 'GUARDADO:']]) setPx($(id), text, { scale: 2, color: '#888' });
  st.controls = createControls({ root: $('#touch'), getFrame: () => frame });
  addEventListener('message', (e) => { if (e.origin === location.origin && e.source === frame.contentWindow && e.data && e.data.ut === 'dirty') { clearTimeout(wire.t); wire.t = setTimeout(syncNow, 1500); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) syncNow(); });
  addEventListener('pagehide', () => { if (!st.token) return; const data = collect(localStorage); if (st.meta && st.meta.sig === sigOf(data)) return; api('PUT', '/save', { token: st.token, keepalive: true, body: { rev: st.rev, data } }).catch(() => {}); });
  setInterval(() => syncNow(), 10_000);
  setInterval(refreshInfo, 5000);
  setInterval(async () => {   // latido: mantiene la sesión viva y detecta que otro dispositivo la ha tomado
    if (!st.token) return;
    try { const r = await api('POST', '/session/heartbeat', { token: st.token, body: {} }); if (!r.active) return sessionLost(r.reason); if (r.token) st.token = r.token; if (st.conn === 'offline') setConn('online'); }
    catch (e) { if (e.status === 401) sessionLost('expired'); else setConn('offline'); }
  }, 30_000);
}

async function boot() {
  setConn('connecting'); refreshInfo();
  if (!inDiscord) { setConn('local'); st.hasSave = Object.keys(collect(localStorage)).length > 0; st.lastSave = 0; refreshInfo(); return; }
  try { await login(); await initialSync(); setConn('online'); refreshInfo(); }
  catch (e) { return fatal(e); }
  if (st.prefs.fullscreen || st.prefs.autostart) { startGame(); setMode(st.prefs.fullscreen || st.controls.isTouch() ? 'full' : 'compact'); }
}
wire(); boot();
