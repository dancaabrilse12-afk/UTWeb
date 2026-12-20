# Undertale en Piedrín: Activity de Discord

## Cómo queda armado
- **Cloudflare Pages (gratis)**: tu fork de UTWeb + los archivos de este paquete. Aquí vive el juego (el motor corre en el navegador del jugador), la Activity (`activity.html`) y los controles. No gasta nada de Render.
- **Piedrín en Render (el que ya tienes)**: añade solo una API pequeña (`/undertale/*`) para login con Discord, sesiones y guardar la partida en tu `DATABASE_URL` (Postgres). No ejecuta el juego.
- **Discord**: `/undertale` muestra el panel; **Jugar** responde con `LAUNCH_ACTIVITY`; la Activity carga Pages y habla con Render a través del proxy de Discord.

```
/undertale → panel (botones) → Discord abre la Activity
Activity (Pages, discordsays.com) ──/.proxy/api/undertale/*──▶ Piedrín (Render)
   │  juego y controles: 100 % en el navegador                    login · sesiones · partida en Postgres
   └─ teclas/joystick NUNCA pasan por el bot
```
Cambio respecto al documento original: no hay "segundo servidor de Undertale"; las variables `UNDERTALE_SERVER_URL` y el "API privada Piedrín→Undertale" no hacen falta (la API es del propio Piedrín). `UNDERTALE_API_SECRET` firma los tokens de sesión y no sale del servidor.

## 1. Cloudflare Pages
1. En tu fork de UTWeb copia **todo el contenido de `utweb-pages/`** (respeta las carpetas). `index.html` original no se toca.
2. Cloudflare → Workers & Pages → Create → Pages → conecta el repo.
   - Build command: `npm run build` · Output directory: `dist` · variable `NODE_VERSION` = `22`.
3. Si el build dice que hay más de 20.000 archivos o alguno pasa de 25 MiB (límites del plan gratuito), te muestra el reparto por carpeta. Salida: `UT_SKIP_ASSETS=1` y servir `undertale-master` desde otro sitio (R2 público u otro host) con una asignación de URL extra en Discord y `activity/config.js` apuntando a ella (`'/.proxy/assets/'`).
4. Anota la URL: `https://TU-PROYECTO.pages.dev`.

## 2. Discord Developer Portal (tu aplicación de Piedrín)
1. **Activities → Settings**: activa Activities.
2. **Activities → URL Mappings** (en este orden, el prefijo más corto va último):
   | PREFIX | TARGET |
   |---|---|
   | `/api` | `TU-SERVICIO.onrender.com` |
   | `/` | `TU-PROYECTO.pages.dev` |
   (sin `https://`)
3. **OAuth2**: copia el **Client Secret**. Si el portal exige un Redirect URI, pon uno de relleno (p. ej. `https://127.0.0.1`).

## 3. Render (Piedrín)
Variables nuevas:
| Variable | Valor |
|---|---|
| `DISCORD_CLIENT_SECRET` | Client Secret de OAuth2 |
| `UNDERTALE_API_SECRET` | aleatorio, mínimo 32 caracteres (`render.yaml` lo genera solo) |
| `UNDERTALE_WEB_URL` | `https://TU-PROYECTO.pages.dev` (sin barra final) |
| `UNDERTALE_MAX_SESSIONS` | opcional, por defecto 20; al llegar al tope responde "servidor lleno" sin caerse |
| `UNDERTALE_ALLOWED_ORIGINS` | opcional, orígenes https extra con CORS |

Sustituye los archivos de `piedrin/` (mismas rutas) y despliega. La tabla `undertale_saves` se crea sola (migración 2). `DATABASE_URL` debe estar definida: sin ella las partidas se pierden al reiniciar.
`src/deploy.ts` ahora conserva el comando "Launch" que Discord crea al activar Activities; sin ese cambio el registro de comandos falla con el error 50240.

## 4. Probar
1. `/undertale` → **Jugar**. Si Render dormía, la Activity muestra "DESPERTANDO SERVIDOR" y reintenta sola.
2. En consola del servidor: `[undertale] Activity lista`. `GET https://TU-SERVICIO.onrender.com/undertale/health` → `{"status":"ok"}`.
3. Juega, guarda en el juego, cierra Discord, vuelve a abrir: la partida sigue.
4. Si algo falla dentro de Discord, añade `?errors` al final de la URL de `game.html` para ver errores del motor.

## Comportamiento
- **PC**: se abre en ventana pequeña (vista previa → juego), teclas flechas/Z/X/C. **Pantalla completa** y **Volver** no recargan el juego.
- **Android**: **Jugar** abre a pantalla completa con joystick (8 direcciones) y Z/X/C multitáctiles; vertical = juego arriba y controles abajo; horizontal = controles semitransparentes en los lados.
- **Guardado**: la partida del navegador se copia al servidor (al guardar, cada 10 s si cambió y al cerrar). Si dos dispositivos avanzan por separado, el jugador elige "USAR NUBE" o "USAR ESTE". Se conserva una copia anterior (rotada cada ≥15 min).
- **Sesiones**: una por persona; abrir en otro dispositivo cierra la anterior ("retomar aquí"). Cada sesión guarda id, dueño, estado, creación, última actividad y modo `solo` (el campo está listo para multijugador, que no se implementó).
- **Fuera de Discord** (abrir `activity.html` directo): modo local, sin sincronizar.

## Probado y no probado
Probado aquí: `npm install`, `npm run build` (salida real de Pages: 13.585 archivos, dentro de los límites gratuitos), `npm test` (3/3), y el motor real de UTWeb servido por HTTP en Chromium headless. En esa prueba real arrancaron `UT`, `UT.input` y `UT.fs` sin errores visibles; un `KeyboardEvent` enviado al `#game` llegó a `UT.input` (`down`, `pressed`, `keyboard_lastkey` y `released`), y `UT.fs.write/read/list` usó la clave real `undertale_web:cdp-test`.
**No** probado todavía: los clientes reales de Discord (Android, escritorio, web), `launchActivity()` de discord.js, el proxy exacto de Discord/URL Mappings, Cloudflare Pages desplegado ni una sesión real contra la API de Piedrín. Tampoco se hizo una prueba física multitáctil en Android; `engine/touch.js` fue inspeccionado y el motor real se cargó, pero los controles físicos requieren un dispositivo o emulación táctil. La prueba headless no sustituye una prueba dentro de Discord.

## Licencia
UTWeb reconstruye el juego desde el proyecto decompilado e incluye sus recursos originales (`undertale-master`). Publicarlos en Pages es redistribuirlos: el riesgo práctico es que Cloudflare o Discord retiren el sitio/la app. Esto no lo resolví aquí; el repo no declara licencia.
