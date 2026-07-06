// ─── Tamaño y geometría del mapa ──────────────────────────────────────────────
export const TILE_SIZE = 40;   // px por tile
export const COLS     = 10;
export const ROWS     = 10;
export const CANVAS_W = COLS * TILE_SIZE; // 400 px
export const CANVAS_H = ROWS * TILE_SIZE; // 400 px

// ─── Tipos de tile ────────────────────────────────────────────────────────────
export const TILE = Object.freeze({
  EMPTY : 0,   // casilla libre
  WALL  : 1,   // pared indestructible (borde y obstáculos)
  BRICK : 2,   // ladrillo destructible (Fase 4)
});

// ─── Direcciones ──────────────────────────────────────────────────────────────
export const DIR = Object.freeze({ UP: 'UP', DOWN: 'DOWN', LEFT: 'LEFT', RIGHT: 'RIGHT' });

// dx/dy en coordenadas de tile (no en px)
export const DIR_VECTOR = Object.freeze({
  UP   : { dx:  0, dy: -1 },
  DOWN : { dx:  0, dy:  1 },
  LEFT : { dx: -1, dy:  0 },
  RIGHT: { dx:  1, dy:  0 },
});

// Rotación en sentido horario: UP → RIGHT → DOWN → LEFT → UP
export const DIR_ORDER = [DIR.UP, DIR.RIGHT, DIR.DOWN, DIR.LEFT];

// ─── Estados del juego ────────────────────────────────────────────────────────
export const STATE = Object.freeze({
  IDLE    : 'IDLE',     // esperando que el jugador presione Play
  RUNNING : 'RUNNING', // cola ejecutándose
  PAUSED  : 'PAUSED',  // (futuro)
  VICTORY : 'VICTORY', // todos los enemigos destruidos
  DEFEAT  : 'DEFEAT',  // tanque chocó o código agotado sin victoria
});

// ─── Parámetros de ejecución ──────────────────────────────────────────────────
export const STEP_MS          = 500;   // ms entre instrucciones
export const MAX_LOOP_ITERS   = 500;   // límite de iteraciones while (Fase 3)
