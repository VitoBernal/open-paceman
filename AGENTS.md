# AGENTS.md

## Flujo Spec-Driven Development
- El flujo del proyecto vive en `.agents/skills/spec/SKILL.md` y `.agents/skills/spec-impl/SKILL.md`; ambos tienen `disable-model-invocation: true`, así que solo se ejecutan cuando el usuario los invoca explícitamente (`/spec`, `/spec-impl`).
- `/spec` lee este `AGENTS.md` como memoria del proyecto (Phase 1), no escribe código y guarda `specs/NN-slug.md` en estado `Draft` (el humano lo pasa a `Approved`); también crea `specs/.spec-config.yml` si falta.
- `/spec-impl` exige estado "Approved" (en cualquier idioma), crea la rama `spec-NN-slug` e implementa paso a paso pidiendo revisión del diff. `specs/.spec-config.yml` controla `AutoCreateBranch` (default `true`) y `AutoCommitSteps` (default `false`: nunca commitear ni hacer push sin petición explícita).
- `skills-lock.json` fija los commits/hashes de los skills instalados desde `Klerith/fernando-skills`; no editar `.agents/skills/` sin actualizar el lock.

## Ejecución y verificación
- No hay `package.json`, build, linter ni tests: es HTML/CSS/JS vanilla y la verificación es manual en el navegador.
- Entrada: `src/index.html`. Abrir o servir desde `src/`: los assets usan rutas relativas (`css/style.css`, `js/*.js`) y servir desde la raíz del repo rompe la carga.
- Sin módulos ES: los `<script>` deben cargarse en orden estricto `maze.js → game.js → render.js → main.js` y se comunican por `window` (`MAZE`, `TUNNEL_ROW`, `PACMAN_START`, `GHOST_STARTS`, `createGame`, `update`, `DIRS`, `draw`). Reordenarlos o convertirlos a módulos rompe el juego.

## Arquitectura y convenciones
- `maze.js`: `MAZE_STR` (31 filas × 28 columnas) se parsea a `MAZE` inmutable (0 vacío, 1 muro, 2 dot, 3 puerta de la pen). `createGame()` copia `MAZE` a `game.grid` para comer dots sin mutar el original y poder reiniciar. Túnel en `TUNNEL_ROW = 14`; inicio de Pac-Man en `(13, 23)`.
- `game.js` es estado/reglas, `render.js` dibuja en canvas usando `game.grid` (no `MAZE`), y `main.js` lleva el bucle `requestAnimationFrame`, las flechas y el overlay.
- Los giros solo se evalúan cuando el actor está alineado a la celda (`aligned()`): `PACMAN_SPEED = 0.125` y `GHOST_SPEED = 0.1` equivalen a 8 y 10 frames por celda. Si se cambian, mantener divisores de 1 o revisar la alineación.
- README, comentarios y textos de UI en español; identificadores de código en inglés.
