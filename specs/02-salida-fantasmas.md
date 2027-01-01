# SPEC 02 — Salida de Blinky y separación de fantasmas

> **Status:** Aprovado
> **Depends on:** SPEC 01
> **Date:** 2027-01-01
> **Objective:** Colocar a Blinky en el mapa fuera de la pen y evitar que los fantasmas se superpongan al elegir su dirección.

## Scope

**In:**

- `GHOST_STARTS`: `blinky` en `(13,11)` (sobre la puerta, fuera de la pen); `pinky (14,14)`, `inky (13,13)` y `clyde (14,13)` sin cambios.
- `createGame()` y `resetPositions()` usan `GHOST_STARTS`, por lo que los cuatro arrancan y vuelven tras perder una vida a esas mismas celdas con `dir: 'up'`.
- Regla determinista en `decideGhost()` para descartar direcciones cuya celda destino esté ocupada por otro fantasma cuando exista una alternativa libre, con fallback a la elección actual si todas están ocupadas.
- Los tres fantasmas dentro de la pen siguen cruzando la puerta desde el primer frame, sin temporizador, guiados por la regla existente en `ghostTarget()`.

**Out of scope (for future specs):**

- Modificar `MAZE_STR` (muros, puerta o túnel).
- Temporizador o umbral de dots para liberación escalonada.
- Rebote o espera entre fantasmas para impedir cruces momentáneos en movimiento continuo.
- Modos `scatter`/`chase`, power pellets, cambios en Pac-Man, HUD, overlay, velocidades ni orden de scripts.

## Data model

```js
// src/js/maze.js
const GHOST_STARTS = [
  { x: 13, y: 11, kind: 'blinky' }, // fuera de la pen, sobre la puerta
  { x: 14, y: 14, kind: 'pinky' },
  { x: 13, y: 13, kind: 'inky' },
  { x: 14, y: 13, kind: 'clyde' },
];
```

No se introducen estructuras nuevas en `game`: se reutiliza `game.ghosts` de SPEC 01. `decideGhost()` construye localmente un `Set` de celdas ocupadas con clave `Math.round( o.x ) + ',' + Math.round( o.y )` para cada `o !== g`.

Conventions:

- Los cuatro fantasmas comparten `GHOST_SPEED = 0.1` y arrancan en celdas enteras, por lo que se alinean en los mismos frames (cada 10 frames); `Math.round` identifica la celda destino del frame en curso.
- Orden de direcciones para desempate: `left, right, up, down` (`DIRS`), sin azar.
- Se conservan la prohibición de retroceso salvo callejón sin salida y la regla de `ghostTarget()` que apunta a `(13,11)` o `(14,11)` mientras `12 <= g.y <= 15` y `11 <= g.x <= 16`.

## Implementation plan

1. En `src/js/maze.js`, cambiar la primera entrada de `GHOST_STARTS` a `{ x: 13, y: 11, kind: 'blinky' }`. Comprobación manual: cargar `src/index.html` servido desde `src/`, pulsar Start y ver a Blinky sobre la puerta y a los otros tres dentro de la pen, sin errores en consola.
2. En `src/js/game.js`, en `decideGhost()`, calcular las celdas ocupadas por los otros fantasmas y filtrar `choices` a direcciones con celda destino libre (aplicando `wrapTunnel` antes de comprobar); elegir la de menor distancia dentro de `pool`, con `pool = free.length ? free : choices`. Comprobación manual: jugar ~30 segundos y ver que Blinky y Clyde ya no avanzan apilados por el mismo pasillo.
3. Confirmar `resetPositions()` sin cambios. Comprobación manual: provocar una colisión y verificar que Blinky reaparece en `(13,11)` y los otros tres en la pen, en cuatro celdas separadas.

## Acceptance criteria

- [ ] Abrir `src/index.html` servido desde `src/` y pulsar Start no produce errores en consola.
- [ ] Al arrancar, Blinky está en `(13,11)` y Pinky, Inky y Clyde en `(14,14)`, `(13,13)` y `(14,13)`: cuatro celdas distintas.
- [ ] Blinky sale hacia el mapa desde el primer frame sin entrar en la pen; los otros tres cruzan la puerta sin temporizador.
- [ ] Al decidir dirección, ningún fantasma elige una celda destino ocupada por otro si existe una alternativa libre; si todas están ocupadas, sigue moviéndose por menor distancia BFS sin congelarse.
- [ ] En frames alineados no se observan dos fantasmas apilados avanzando juntos durante varios frames consecutivos (se permiten cruces momentáneos en sentidos opuestos).
- [ ] Tras perder una vida, `resetPositions()` devuelve a los cuatro a `GHOST_STARTS` con `dir: 'up'`.
- [ ] `MAZE_STR`, `PACMAN_START`, `TUNNEL_ROW`, velocidades, HUD, overlay y orden de scripts permanecen sin cambios.

## Decisions

- **Sí:** Blinky en `(13,11)` y los otros tres en la pen. Coincide con la elección del usuario y con el arcade clásico; Blinky no compite por la puerta al arrancar.
- **Sí:** filtro de destinos ocupados en `decideGhost()` con desempate determinista y fallback. Reduce el apilamiento sin azar ni estado nuevo.
- **No:** tocar `MAZE_STR` ni añadir temporizador. El usuario descartó ambas opciones y SPEC 01 ya exige salida inmediata.
- **No:** impedir cruces físicos en movimiento continuo. Requiere espera o rebote y puede bloquear pasillos estrechos; basta con evitar apilamientos persistentes.
- **No:** módulos ES ni reordenar scripts. Se conserva `maze.js → game.js → render.js → main.js` y la comunicación por `window`.

## Risks

| Risk | Mitigation |
| --- | --- |
| La puerta `(13,12)`/`(14,12)` está ocupada cuando un fantasma intenta salir | El filtro elige otra dirección libre; al siguiente frame la puerta se libera y `ghostTarget()` reanuda la salida. |
| Todos los destinos están ocupados en un pasillo estrecho | `pool = free.length ? free : choices` conserva la elección por distancia BFS, sin detener al fantasma. |
| Dos fantasmas se cruzan de frente y coinciden un frame | Cruce transitorio aceptado; la regla de destinos ocupados evita el apilamiento persistente. |

## What is **not** in this spec

- Cambios en `MAZE_STR`, la puerta o el túnel.
- Liberación escalonada por temporizador o dots.
- Power pellets, modo asustado y fases `scatter`/`chase`.
- Rebote o espera entre fantasmas para impedir cruces momentáneos.
- Cambios en Pac-Man, HUD, overlay, colores ni velocidades.
