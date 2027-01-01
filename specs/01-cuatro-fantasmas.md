# SPEC 01 — Cuatro fantasmas con personalidades arcade

> **Status:** Aprobado
> **Date:** 2027-01-01
> **Objective:** Dotar a los cuatro fantasmas del juego de comportamientos distintos basados en los clásicos arcade, con Blinky persiguiendo agresivamente a Pac-Man.

## Scope

**In:**

- Cuatro fantasmas con `kind`: `blinky`, `pinky`, `inky`, `clyde`.
- Objetivo propio por personalidad y elección de dirección mediante BFS hasta la celda objetivo.
- Cuatro posiciones iniciales dentro de la pen en `GHOST_STARTS`, con salida inmediata por la puerta.
- Colores asignados por `kind` en `src/js/render.js`: rojo, rosa, cian y naranja.
- Reinicio de posición y dirección de los cuatro fantasmas al perder una vida.

**Out of scope (for future specs):**

- Power pellets, modo asustado, comer fantasmas y puntuación por fantasma.
- Temporizadores o umbral de dots para liberar fantasmas de la pen.
- Velocidades distintas entre fantasmas y modos `scatter`/`chase` alternos.
- Cambios en `MAZE_STR`, en Pac-Man, en el HUD ni en el overlay.

## Data model

```js
// src/js/maze.js
const GHOST_STARTS = [
  { x: 13, y: 14, kind: 'blinky' },
  { x: 14, y: 14, kind: 'pinky' },
  { x: 13, y: 13, kind: 'inky' },
  { x: 14, y: 13, kind: 'clyde' },
];

// Cada elemento de game.ghosts (src/js/game.js)
{ x, y, dir, speed: GHOST_SPEED, kind }
```

Conventions:

- Coordenadas de celda `(x, y)` con origen arriba-izquierda; `x` en `[0, 27]`, `y` en `[0, 30]`.
- Los fantasmas atraviesan la puerta (`3`); Pac-Man no.
- `GHOST_SPEED = 0.1` (10 frames por celda) para los cuatro.
- `GHOST_COLORS` en `src/js/render.js`: `{ blinky: '#ff0000', pinky: '#ffb8ff', inky: '#00ffff', clyde: '#ffb852' }`.
- Objetivo por `kind`, siempre una celda entera:
  - `blinky`: celda de Pac-Man, `Math.round( p.x ), Math.round( p.y )`. Persecución directa.
  - `pinky`: 4 celdas en `p.dir` desde la celda de Pac-Man. Emboscada.
  - `inky`: reflejo de Blinky respecto al punto 2 celdas adelante de Pac-Man: `2 * ahead - blinky`. Flanqueo.
  - `clyde`: celda de Pac-Man si su distancia Manhattan a Clyde es `>= 8`; si no, la esquina inferior izquierda `(1, 29)`. Timidez.
- `targetDistance( grid, target )`: BFS desde la celda objetivo por celdas transitables para fantasmas, con salto del túnel en `TUNNEL_ROW`. Si el objetivo está fuera del laberinto o es inalcanzable, se usa distancia Manhattan como fallback.
- Orden de direcciones para desempate: `left, right, up, down` (orden de `DIRS`), sin azar.

## Implementation plan

1. En `src/js/maze.js`, ampliar `GHOST_STARTS` a las cuatro entradas con `kind` (`blinky`, `pinky`, `inky`, `clyde`) dentro de la pen. Comprobación manual: cargar `src/index.html` servido desde `src/` y ver cuatro fantasmas sin errores en consola.
2. En `src/js/render.js`, sustituir el array `GHOST_COLORS` por el mapa por `kind` y pasar `g.kind` en `draw()`. Comprobación manual: colores rojo, rosa, cian y naranja en pantalla.
3. En `src/js/game.js`, añadir `ghostTarget( game, g )` con las cuatro reglas de objetivo y `targetDistance( grid, target )` con BFS y fallback Manhattan. Comprobación manual: el juego sigue corriendo sin errores en consola.
4. En `src/js/game.js`, sustituir las ramas `hunter` y `random` de `decideGhost()` por la elección del vecino con menor distancia al objetivo, conservando la prohibición de retroceso salvo callejón sin salida. Comprobación manual: Blinky persigue a Pac-Man por el laberinto sin quedar atrapado en lazos.

## Acceptance criteria

- [ ] Abrir `src/index.html` servido desde `src/` no produce errores en la consola.
- [ ] Aparecen exactamente cuatro fantasmas con colores rojo (`blinky`), rosa (`pinky`), cian (`inky`) y naranja (`clyde`), independientemente del orden de `game.ghosts`.
- [ ] Los cuatro inician en las celdas de `GHOST_STARTS` dentro de la pen y salen por la puerta desde el primer frame, sin temporizador.
- [ ] Blinky elige en cada celda la dirección que minimiza la distancia BFS a la celda de Pac-Man, sin retroceder salvo callejón sin salida.
- [ ] Pinky apunta a 4 celdas en `p.dir`, Inky al reflejo de Blinky respecto a 2 celdas en `p.dir`, y Clyde a Pac-Man solo con distancia Manhattan `>= 8` (si no, a `(1, 29)`).
- [ ] Los cuatro comparten `GHOST_SPEED = 0.1` y la regla de no retroceso salvo callejón sin salida.
- [ ] Tras perder una vida, los cuatro vuelven a `GHOST_STARTS` con `dir: 'up'`; al reiniciar la partida se crean cuatro fantasmas.
- [ ] La geometría de `MAZE_STR`, el HUD y el control de Pac-Man permanecen sin cambios.

## Decisions

- **Sí:** personalidades clásicas Blinky, Pinky, Inky y Clyde con colores por `kind`. Son reconocibles y cumplen los cuatro comportamientos distintos con un perseguidor agresivo.
- **Sí:** BFS desde el objetivo para elegir dirección. Evita los ciclos y callejones de la distancia Manhattan greedy que usa hoy `hunter`.
- **No:** power pellets ni modo asustado. Requieren tiles, estado, temporizador y puntuación nuevos; van en su propia spec.
- **No:** salida escalonada de la pen ni alternancia `scatter`/`chase`. Mantienen acotado el alcance a la IA de los cuatro fantasmas.
- **No:** ventaja de velocidad para Blinky ni decisiones aleatorias. La agresividad se expresa solo en el objetivo y la ruta; `GHOST_SPEED = 0.1` preserva la alineación de 10 frames por celda.
- **No:** módulos ES ni reordenar scripts. Se conserva el orden `maze.js → game.js → render.js → main.js` y la comunicación por `window`.

## Risks

| Risk | Mitigation |
| --- | --- |
| Inky consulta a Blinky mientras ambos siguen en la pen | `ghostTarget` lee `game.ghosts[0]` en tiempo real; el objetivo sigue siendo una celda válida y el BFS la alcanza por la puerta. |
| Objetivo fuera del laberinto o tras un muro (Pinky junto al borde superior) | `targetDistance` cae a distancia Manhattan cuando la celda objetivo no es transitable o no tiene ruta. |
| Los cuatro fantasmas convergen en la misma ruta | Objetivos distintos, desempate fijo por `DIRS` y prohibición de retroceso separan las trayectorias sin recurrir al azar. |

## What is **not** in this spec

- Power pellets, modo asustado y puntuación por comer fantasmas.
- Liberación escalonada desde la pen y fases `scatter`/`chase`.
- Cambios de velocidad, de laberinto o de controles.
