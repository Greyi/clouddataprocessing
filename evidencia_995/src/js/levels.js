import { TILE } from './constants.js';

const { EMPTY: _, WALL: W } = TILE;

// Mapa vacío 10×10: solo bordes, sin obstáculos interiores
const EMPTY_MAP = () => [
  [W,W,W,W,W,W,W,W,W,W],
  [W,_,_,_,_,_,_,_,_,W],
  [W,_,_,_,_,_,_,_,_,W],
  [W,_,_,_,_,_,_,_,_,W],
  [W,_,_,_,_,_,_,_,_,W],
  [W,_,_,_,_,_,_,_,_,W],
  [W,_,_,_,_,_,_,_,_,W],
  [W,_,_,_,_,_,_,_,_,W],
  [W,_,_,_,_,_,_,_,_,W],
  [W,W,W,W,W,W,W,W,W,W],
];

// ── Configuración del enfrentamiento 1vs1 ─────────────────────────────────────
//
//  W W W W W W W W W W
//  W . . . E . . . . W  ← ENEMIGO (4,1) apuntando hacia abajo
//  W . . . . . . . . W
//  W . . . . . . . . W
//  W . . . . . . . . W
//  W . . . . . . . . W
//  W . . . . . . . . W
//  W . . . . . . . . W
//  W . . . P . . . . W  ← JUGADOR (4,8) apuntando hacia arriba
//  W W W W W W W W W W
//
// El enemigo avanza y dispara en línea recta (columna 4).
// El jugador debe esquivar y encontrar el ángulo correcto para contraatacar.
//
// Ejemplo de solución ganadora:
//   girar_derecha          → salir de la columna 4
//   avanzar
//   girar_izquierda        → volver a apuntar arriba
//   avanzar × 6            → avanzar por col 5
//   girar_izquierda        → apuntar izquierda
//   avanzar                → col 4, misma fila que el enemigo
//   girar_derecha          → apuntar abajo
//   disparar               → eliminar al enemigo
export const MATCH = {
  map        : EMPTY_MAP(),
  playerSpawn: { col: 4, row: 8, dir: 'UP'   },
  enemySpawn : { col: 4, row: 1, dir: 'DOWN' },
  // Código predefinido del enemigo:
  // avanza 2, dispara 3 veces mientras baja por col 4
  enemyCode  :
`avanzar
avanzar
disparar
avanzar
avanzar
disparar
avanzar
disparar`,
  hint: 'Tu tanque y el enemigo aparecen en posiciones aleatorias. Usa frente_bloqueado para orientarte y disparar sin ver el mapa.',
};
