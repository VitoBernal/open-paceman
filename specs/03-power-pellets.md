# SPEC 03 — Power pellets y modo asustado

> **Status:** Aprobado
> **Depends on:** SPEC 01, SPEC 02
> **Date:** 2027-01-02
> **Objective:** Añadir cuatro power pellets que activan un modo asustado temporal durante el cual Pac-Man puede comer fantasmas y sumar puntos.

## Scope

**In:**

- Cuatro power pellets en las esquinas `(1,1)`, `(26,1)`, `(1,29)`, `(26,29)` de `MAZE_STR`, definidos con el carácter `o` y parseados como tile `4`.
- Consumo del power pellet: `+50` puntos, activación de `300` frames de modo asustado y reinicio de la cadena de puntuación por fantasma.
- Puntuación progresiva `200 / 400 / 800 / 1600` por fantasma comido durante un mismo power pellet, con reaparición del fantasma en su `GHOST_STARTS`.
- Huida determinista por BFS (maximizar distancia a la celda de Pac-Man) a `FRIGHTENED_SPEED = 0.05`, conservando el filtro de destinos ocupados de SPEC 02 y la prioridad de salida de la pen.
- Representación visual: power pellet blanco de radio `5`, fantasma azul con ojos blancos y parpadeo a blanco en los últimos `60` frames.
- Cancelación del modo asustado al perder una vida, sin restaurar los power pellets ya comidos.
- `game.dotsRemaining` cuenta los tiles `2` y `4`, por lo que los power pellets también son necesarios para ganar.

**Out of scope (for future specs):**

- Modo "ojos" que vuelve caminando hasta la pen.
- Indicadores de tiempo o texto de POWER en el HUD ni cambios en el overlay o en `src/index.html`.
- Cambios en `MAZE_STR` más allá de las cuatro esquinas, en el túnel, en la puerta, en el control de Pac-Man ni en el orden de scripts `maze.js → game.js → render.js → main.js`.
- Fases `scatter`/`chase`, niveles múltiples o persistencia de puntuación.

## Data model

```js
// src/js/maze.js
// '#' → 1, '.' → 2, '-' → 3, 'o' → 4, ' ' → 0
// 'o' sustituye a los dots en (1,1), (26,1), (1,29), (26,29)

// src/js/game.js
const FRIGHTENED_FRAMES = 300;   // 5 s a 60 fps
const BLINK_FRAMES = 60;         // ultimo segundo de aviso
const FRIGHTENED_SPEED = 0.05;   // 1/20 celda/frame -> alinea cada 20 frames
const POWER_SCORE = 50;
const GHOST_SCORES = [ 200, 400, 800, 1600 ];

// Campos nuevos en el objeto devuelto por createGame()
frightenedFrames: 0,
ghostCombo: 0,
```

Conventions:

- `game.dotsRemaining` conserva su nombre y cuenta los tiles `2` y `4` al crear la partida; se descuenta al comer cualquiera de los dos.
- No hay flag por fantasma: el estado asustado se deriva de `game.frightenedFrames > 0`, así los fantasmas reaparecidos lo heredan automáticamente.
- `game.ghostCombo` se usa como índice `Math.min( game.ghostCombo, 3 )` sobre `GHOST_SCORES` y se reinicia a `0` al comer un power pellet o al terminar el efecto.
- El temporizador se decrementa al inicio de `update()` solo mientras `game.state === 'playing'`.
- `FRIGHTENED_SPEED = 0.05` mantiene divisores enteros de 1, por lo que `aligned()` sigue funcionando sin revisar la lógica de giros.

## Implementation plan

1. En `src/js/maze.js`, sustituir los cuatro dots de las esquinas por `o` y ampliar `parseTile()` con `if ( ch === 'o' ) return 4;`. En `src/js/render.js`, añadir `drawPowerPellets()` que dibuje los tiles `4` como círculos blancos de radio `5` y llamarlo desde `draw()` tras `drawDots()`. Comprobación manual: cargar `src/index.html` servido desde `src/` y ver cuatro pellets blancos grandes en las esquinas sin errores en consola.
2. En `src/js/game.js`, declarar las constantes nuevas y ampliar `createGame()` para inicializar `frightenedFrames: 0`, `ghostCombo: 0` y contar `v === 2 || v === 4` en `dotsRemaining`. Comprobación manual: arrancar y comprobar que el HUD y la partida cargan sin errores.
3. En `src/js/game.js`, ampliar la rama de consumo de `movePacman()` para el tile `4`: poner la celda a `0`, sumar `POWER_SCORE`, descontar `dotsRemaining`, fijar `frightenedFrames = FRIGHTENED_FRAMES` y `ghostCombo = 0`. Comprobación manual: comer un pellet de esquina y ver `SCORE` incrementado en `50` y el pellet desaparecer.
4. En `src/js/game.js`, en `decideGhost()`, cuando `frightenedFrames > 0` y el fantasma esté fuera de la pen, elegir de `pool` la dirección que maximice `targetDistance( grid, { x: Math.round( p.x ), y: Math.round( p.y ) } )`, conservando desempate por `DIRS`, no retroceso y filtro de celdas ocupadas. En `moveGhost()` asignar `g.speed` según `frightenedFrames > 0`; en `update()` decrementar el contador al inicio del frame. Comprobación manual: tras comer un pellet, los cuatro fantasmas huyen más lento durante ~5 s y vuelven a perseguir al acabarse el efecto.
5. En `src/js/render.js`, ampliar `drawGhost()` con `frightened` y `frame`: cuerpo azul `#2121de` con dos ojos blancos pequeños; cuando `frightenedFrames <= BLINK_FRAMES`, alternar cada `10` frames a cuerpo blanco `#ffffff` con ojos azules. Pasar el estado desde `draw()`. Comprobación manual: ver el cambio a azul al comer el pellet y el parpadeo blanco en el último segundo.
6. En `src/js/game.js`, en `update()`, tratar la colisión con un fantasma asustado como `+GHOST_SCORES[ Math.min( ghostCombo, 3 ) ]`, `ghostCombo++` y reaparición en `GHOST_STARTS[ i ]` con `dir: 'up'`, sin perder vidas; en `resetPositions()`, fijar `frightenedFrames = 0` y `ghostCombo = 0`. Comprobación manual: comer dos fantasmas seguidos suma `200` y `400` sin perder vidas; chocar con un fantasma normal resta una vida, cancela el efecto y devuelve colores y velocidad normales.

## Acceptance criteria

- [ ] Abrir `src/index.html` servido desde `src/` y pulsar Start no produce errores en la consola.
- [ ] Aparecen exactamente cuatro power pellets blancos en `(1,1)`, `(26,1)`, `(1,29)` y `(26,29)`.
- [ ] Comer un power pellet suma `50` puntos, elimina el tile `4`, desconta `dotsRemaining` y activa `300` frames de modo asustado.
- [ ] Comer un segundo power pellet mientras el primero está activo reinicia el contador a `300` frames y la cadena de puntos a `200`.
- [ ] Durante el modo asustado los fantasmas fuera de la pen maximizan la distancia BFS a la celda de Pac-Man, conservan el filtro de celdas ocupadas y se mueven a `0.05` (20 frames por celda).
- [ ] Un fantasma dentro de la pen sigue saliendo por la puerta con prioridad sobre la huida.
- [ ] Comer fantasmas asustados suma `200`, `400`, `800` y `1600` dentro del mismo power pellet (tope `1600`), sin perder vidas, y cada fantasma reaparece en su `GHOST_STARTS` con `dir: 'up'` y hereda el estado asustado si el efecto sigue activo.
- [ ] Los fantasmas asustados se dibujan en azul con ojos blancos y parpadean a blanco durante los últimos `60` frames con el estado activo.
- [ ] Chocar con un fantasma no asustado resta una vida, cancela `frightenedFrames` y `ghostCombo` y devuelve velocidad y color normales, sin restaurar los power pellets ya comidos.
- [ ] La partida se gana solo cuando `dotsRemaining` llega a `0` contando dots y power pellets.
- [ ] `MAZE_STR` conserva su geometría salvo las cuatro esquinas; HUD, overlay, `src/index.html`, `src/css/style.css`, `src/js/main.js` y el orden de scripts permanecen sin cambios.

## Decisions

- **Sí:** cuatro power pellets en las esquinas con tile `4` (`o` en `MAZE_STR`). Fiel al arcade y simétrico respecto al eje central.
- **Sí:** `frightenedFrames` a nivel de `game` sin flag por fantasma. Reaparecer asustado sale gratis y evita sincronizar estados por entidad.
- **Sí:** huida por maximización del BFS ya existente `targetDistance()` y `FRIGHTENED_SPEED = 0.05`. Reutiliza código, mantiene decisiones deterministas y preserva la alineación de celda.
- **Sí:** puntuación progresiva `200/400/800/1600` y reaparición en `GHOST_STARTS`. Da incentivo a cazar varios fantasmas por power sin eliminarlos del nivel.
- **Sí:** `50` puntos por power pellet y cancelación del efecto al perder vida, sin devolver pellets consumidos. Coherente con el arcade y con `resetPositions()`.
- **No:** modo "ojos" de regreso a la pen. Añade un estado y una ruta propios; la reaparición directa cubre el requisito.
- **No:** indicador de POWER en el HUD ni cambio de texto en `src/index.html`. SPEC 01 y SPEC 02 mantienen HUD y overlay intactos.
- **No:** azar en la huida, módulos ES ni reordenar scripts. Se conserva `maze.js → game.js → render.js → main.js` y la comunicación por `window`.

## Risks

| Risk | Mitigation |
| --- | --- |
| Cambiar la velocidad a `0.05` rompe la alineación de giros | `0.05 = 1/20` celda/frame: entero de frames por celda, `aligned()` y `decideGhost()` siguen evaluando en celdas exactas. |
| Un fantasma asustado reaparece en la pen y la huida lo encierra | La regla de `ghostTarget()` para celdas de la pen tiene prioridad sobre la maximización de distancia, así sale por la puerta. |
| Un fantasma reaparece encima de Pac-Man y se come varias veces | Tras comerse, vuelve a `GHOST_STARTS`; si Pac-Man llega a la pen no puede cruzar la puerta (`3`), y la cadena de puntos está topada en `1600`. |
| Varios fantasmas huyen hacia el mismo pasillo y se apilan | Se reutiliza el filtro de celdas ocupadas y el desempate fijo por `DIRS` de SPEC 02. |

## What is **not** in this spec

- Modo "ojos" de retorno a la pen.
- HUD de efecto activo, cuenta atrás visible ni cambios en el overlay o `src/index.html`.
- Fases `scatter`/`chase`, niveles, persistencia ni cambios de control o geometría del laberinto.
