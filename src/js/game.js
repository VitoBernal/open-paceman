// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const GHOST_SPEED = 0.1;    // 1/10 celda/frame
const FRIGHTENED_SPEED = 0.05; // 1/20 celda/frame -> alinea cada 20 frames
const FRIGHTENED_FRAMES = 300;
const BLINK_FRAMES = 60;
const POWER_SCORE = 50;
const GHOST_SCORES = [ 200, 400, 800, 1600 ];

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 || v === 4 ) dots++;

  return {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    frightenedFrames: 0,
    ghostCombo: 0,
    grid,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g ) => ( {
      x: g.x,
      y: g.y,
      dir: 'up',
      speed: GHOST_SPEED,
      kind: g.kind,
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado solo por pared (1)
function isWall( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 && actor === 'pacman' ) return true;
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  return !isWall( grid, tx, ty, actor );
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot o power pellet.
    const tile = grid[ p.y ][ p.x ];
    if ( tile === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
    } else if ( tile === 4 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += POWER_SCORE;
      game.dotsRemaining--;
      game.frightenedFrames = FRIGHTENED_FRAMES;
      game.ghostCombo = 0;
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

function inPen( g ) {
  return g.y >= 12 && g.y <= 15 && g.x >= 11 && g.x <= 16;
}

// Objetivo de cada personalidad, siempre una celda entera.
function ghostTarget( game, g ) {
  const p = game.pacman;
  const px = Math.round( p.x );
  const py = Math.round( p.y );
  const d = DIRS[ p.dir ] || { x: 0, y: 0 };

  // Dentro de la pen todos apuntan a la salida para cruzar la puerta sin temporizador.
  if ( inPen( g ) ) {
    return { x: g.x <= 13 ? 13 : 14, y: 11 };
  }

  if ( g.kind === 'pinky' ) {
    return { x: px + d.x * 4, y: py + d.y * 4 };
  }
  if ( g.kind === 'inky' ) {
    const blinky = game.ghosts[ 0 ];
    const bx = Math.round( blinky.x );
    const by = Math.round( blinky.y );
    const aheadX = px + d.x * 2;
    const aheadY = py + d.y * 2;
    return { x: 2 * aheadX - bx, y: 2 * aheadY - by };
  }
  if ( g.kind === 'clyde' ) {
    const dist = Math.abs( px - g.x ) + Math.abs( py - g.y );
    return dist >= 8 ? { x: px, y: py } : { x: 1, y: 29 };
  }
  return { x: px, y: py };
}

// BFS desde la celda objetivo para fantasmas, con salto de tunel.
// Devuelve una funcion de distancia que cae a Manhattan si una celda no tiene ruta.
function targetDistance( grid, target ) {
  const H = grid.length;
  const W = grid[ 0 ].length;
  const { x: tx, y: ty } = target;
  const validTarget = tx >= 0 && tx < W && ty >= 0 && ty < H &&
    !isWall( grid, tx, ty, 'ghost' );
  const distances = [];

  if ( validTarget ) {
    for ( let y = 0; y < H; y++ ) distances.push( new Array( W ).fill( Infinity ) );
    distances[ ty ][ tx ] = 0;
    const queue = [ { x: tx, y: ty } ];
    for ( let head = 0; head < queue.length; head++ ) {
      const cur = queue[ head ];
      const nextDist = distances[ cur.y ][ cur.x ] + 1;
      for ( const dir of Object.keys( DIRS ) ) {
        const d = DIRS[ dir ];
        let nx = cur.x + d.x;
        const ny = cur.y + d.y;
        if ( ny === TUNNEL_ROW ) {
          if ( nx < 0 ) nx = W - 1;
          else if ( nx >= W ) nx = 0;
        }
        if ( isWall( grid, nx, ny, 'ghost' ) ) continue;
        if ( distances[ ny ][ nx ] !== Infinity ) continue;
        distances[ ny ][ nx ] = nextDist;
        queue.push( { x: nx, y: ny } );
      }
    }
  }

  return ( x, y ) => {
    const d = distances[ y ] && distances[ y ][ x ];
    if ( d !== undefined && d !== Infinity ) return d;
    return Math.abs( x - tx ) + Math.abs( y - ty );
  };
}

function nextCell( actor, dir, width ) {
  const d = DIRS[ dir ];
  const next = { x: actor.x + d.x, y: actor.y + d.y };
  wrapTunnel( next, width );
  return next;
}

function decideGhost( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;

  const options = Object.keys( DIRS ).filter(
    ( dir ) => dir !== OPPOSITE[ g.dir ] && canMove( grid, g.x, g.y, dir, 'ghost' )
  );
  // Sin salida (callejon): permitir el giro de 180.
  const choices = options.length ? options : [ '' + OPPOSITE[ g.dir ] ];
  const occupied = new Set(
    game.ghosts
      .filter( ( o ) => o !== g )
      .map( ( o ) => Math.round( o.x ) + ',' + Math.round( o.y ) )
  );
  const free = choices.filter( ( dir ) => {
    const next = nextCell( g, dir, width );
    return !occupied.has( Math.round( next.x ) + ',' + Math.round( next.y ) );
  } );
  const pool = free.length ? free : choices;
  const flee = game.frightenedFrames > 0 && !inPen( g );
  const target = flee
    ? { x: Math.round( game.pacman.x ), y: Math.round( game.pacman.y ) }
    : ghostTarget( game, g );
  const dist = targetDistance( grid, target );

  let best = pool[ 0 ];
  let bestDist = flee ? -Infinity : Infinity;
  for ( const dir of pool ) {
    const next = nextCell( g, dir, width );
    const value = dist( next.x, next.y );
    if ( flee ? value > bestDist : value < bestDist ) {
      bestDist = value;
      best = dir;
    }
  }
  g.dir = best;
}

function moveGhost( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;
  g.speed = game.frightenedFrames > 0 ? FRIGHTENED_SPEED : GHOST_SPEED;

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * g.speed;
  g.y += d.y * g.speed;
  wrapTunnel( g, width );
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  game.frightenedFrames = 0;
  game.ghostCombo = 0;
  game.ghosts.forEach( ( g, i ) => {
    g.x = GHOST_STARTS[ i ].x;
    g.y = GHOST_STARTS[ i ].y;
    g.dir = 'up';
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function eatGhost( game, g, i ) {
  game.score += GHOST_SCORES[ Math.min( game.ghostCombo, GHOST_SCORES.length - 1 ) ];
  game.ghostCombo++;
  g.x = GHOST_STARTS[ i ].x;
  g.y = GHOST_STARTS[ i ].y;
  g.dir = 'up';
}

function update( game ) {
  if ( game.frightenedFrames > 0 ) {
    game.frightenedFrames--;
    if ( game.frightenedFrames === 0 ) game.ghostCombo = 0;
  }
  movePacman( game );
  game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

  for ( let i = 0; i < game.ghosts.length; i++ ) {
    const g = game.ghosts[ i ];
    if ( !collides( game.pacman, g ) ) continue;
    if ( game.frightenedFrames > 0 ) {
      eatGhost( game, g, i );
      continue;
    }
    game.lives--;
    if ( game.lives <= 0 ) {
      game.state = 'lost';
      return;
    }
    resetPositions( game );
    break;
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
window.BLINK_FRAMES = BLINK_FRAMES;
