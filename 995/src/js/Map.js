import { TILE, TILE_SIZE, COLS, ROWS } from './constants.js';

// ─── Colores de tile ──────────────────────────────────────────────────────────
const TILE_COLORS = {
  [TILE.EMPTY]: '#1e2533',  // piso oscuro
  [TILE.WALL ]: '#2c3e50',  // pared gris-azul
  [TILE.BRICK]: '#7d3c00',  // ladrillo marrón
};

/**
 * Map — representa la cuadrícula 10×10 y la dibuja en el canvas.
 * Trabaja en coordenadas de TILE (col, row), no en píxeles.
 */
export class Map {
  /**
   * @param {number[][]} matrix — cuadrícula de valores TILE.*
   */
  constructor(matrix) {
    // Copia profunda para no mutar el nivel original
    this._grid = matrix.map(row => [...row]);
    this.cols = COLS;
    this.rows = ROWS;
  }

  // ─── Consultas ───────────────────────────────────────────────────────────

  /** Tipo de tile en (col, row). Retorna WALL para fuera de límites. */
  tileAt(col, row) {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return TILE.WALL;
    return this._grid[row][col];
  }

  /** true si el tile en (col, row) bloquea el paso del tanque. */
  isSolid(col, row) {
    const t = this.tileAt(col, row);
    return t === TILE.WALL || t === TILE.BRICK;
  }

  // ─── Renderizado ─────────────────────────────────────────────────────────

  render(ctx) {
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const tile = this._grid[row][col];
        const px   = col * TILE_SIZE;
        const py   = row * TILE_SIZE;

        // Fondo del tile
        ctx.fillStyle = TILE_COLORS[tile] ?? '#111';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

        if (tile === TILE.WALL) {
          this._renderWall(ctx, px, py);
        } else if (tile === TILE.BRICK) {
          this._renderBrick(ctx, px, py);
        } else {
          // Piso: sutil grid guide
          ctx.strokeStyle = 'rgba(255,255,255,0.04)';
          ctx.lineWidth = 0.5;
          ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        }
      }
    }
  }

  _renderWall(ctx, px, py) {
    const S = TILE_SIZE;
    // Relleno base
    ctx.fillStyle = '#2c3e50';
    ctx.fillRect(px, py, S, S);
    // Luz superior
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(px, py, S, 3);
    ctx.fillRect(px, py, 3, S);
    // Sombra inferior
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(px, py + S - 3, S, 3);
    ctx.fillRect(px + S - 3, py, 3, S);
    // Detalle central (tornillo)
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(px + S/2 - 3, py + S/2 - 3, 6, 6);
  }

  _renderBrick(ctx, px, py) {
    const S = TILE_SIZE;
    ctx.fillStyle = '#8b4513';
    ctx.fillRect(px, py, S, S);
    // Líneas de mortero
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    // Horizontal mitad
    ctx.fillRect(px, py + S/2 - 1, S, 2);
    // Vertical desfasadas
    ctx.fillRect(px + S/4, py, 2, S/2 - 1);
    ctx.fillRect(px + 3*S/4, py + S/2 + 1, 2, S/2 - 1);
    // Luz
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(px, py, S, 2);
  }
}
