import { TILE, TILE_PROPS, COLS, ROWS, TILE_SIZE, DIR_VECTOR, SPEED } from './constants.js';

/**
 * Bullet — proyectil disparado por un tanque.
 *
 * Ciclo de vida:
 *  1. Se crea en el frente del cañón del tanque.
 *  2. Se mueve en línea recta frame a frame.
 *  3. Al impactar un tile sólido:
 *       • BRICK  → destruye el tile (y el adyacente perpendicular si aplica)
 *       • STEEL  → se detiene (destruye solo con power ≥ 3)
 *       • BASE   → destruye la base, activa hitBase (Game Over)
 *  4. Al salir del mapa → se desactiva.
 *
 * Los tanques se detectan en la Fase 4.
 */
export class Bullet {
  /**
   * @param {number} x      — X del centro en píxeles
   * @param {number} y      — Y del centro en píxeles
   * @param {string} dir    — DIR.UP | DOWN | LEFT | RIGHT
   * @param {string} owner  — 'player' | 'enemy'
   * @param {number} power  — nivel de potencia (1 normal, 3 perfora acero)
   */
  constructor(x, y, dir, owner = 'player', power = 1) {
    this.x       = x;
    this.y       = y;
    this.dir     = dir;
    this.owner   = owner;
    this.power   = power;
    this.active  = true;
    this.hitBase = false; // señal para Game.js → GAME_OVER

    // Velocidad en píxeles/segundo
    const tileSpeed = owner === 'player' ? SPEED.BULLET_PLAYER : SPEED.BULLET_ENEMY;
    this.speed = tileSpeed * TILE_SIZE;
  }

  // ─── Update ───────────────────────────────────────────────────────────────

  /**
   * Mueve la bala y verifica colisiones con el mapa.
   * Llamado por Game.js en cada frame.
   * @param {number} dt  — delta en segundos
   * @param {Map}    map — mapa actual
   */
  update(dt, map) {
    if (!this.active) return;

    const { dx, dy } = DIR_VECTOR[this.dir];
    this.x += dx * this.speed * dt;
    this.y += dy * this.speed * dt;

    // ── Fuera del mapa ──
    if (this.x < 0 || this.y < 0 ||
        this.x >= COLS * TILE_SIZE ||
        this.y >= ROWS * TILE_SIZE) {
      this.active = false;
      return;
    }

    // ── Colisión con tile actual ──
    const tile = map.tileAt(this.x, this.y);

    switch (tile) {
      case TILE.BRICK:
        map.destroyAt(this.x, this.y);
        this._destroyAdjacentBrick(map, dx, dy); // ancho del proyectil
        this.active = false;
        break;

      case TILE.STEEL:
        if (this.power >= 3) {
          map.destroyAt(this.x, this.y);
          this._destroyAdjacentBrick(map, dx, dy);
        }
        this.active = false;
        break;

      case TILE.BASE:
        map.destroyAt(this.x, this.y);
        this.hitBase = true;
        this.active  = false;
        break;

      // EMPTY, WATER, BUSH, ICE → la bala pasa libremente
    }
  }

  /**
   * Destruye el tile de ladrillo perpendicular al movimiento de la bala,
   * simulando que el proyectil tiene ancho (como en el original).
   * Solo afecta tiles BRICK; el acero no se toca aquí.
   */
  _destroyAdjacentBrick(map, dx, dy) {
    const S = TILE_SIZE;
    if (dy !== 0) {
      // Movimiento vertical → revisar tile izquierdo o derecho según posición X
      const side = (this.x % S) < S / 2 ? -S : S;
      const adjTile = map.tileAt(this.x + side, this.y);
      if (adjTile === TILE.BRICK) map.destroyAt(this.x + side, this.y);
    } else {
      // Movimiento horizontal → revisar tile arriba o abajo según posición Y
      const side = (this.y % S) < S / 2 ? -S : S;
      const adjTile = map.tileAt(this.x, this.y + side);
      if (adjTile === TILE.BRICK) map.destroyAt(this.x, this.y + side);
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  render(ctx) {
    if (!this.active) return;

    const { dx, dy } = DIR_VECTOR[this.dir];
    const rx = Math.round(this.x);
    const ry = Math.round(this.y);

    // Rectángulo alargado en la dirección de viaje
    const W = dx !== 0 ? 7 : 3;
    const H = dy !== 0 ? 7 : 3;

    // Color: blanco brillante (jugador) / naranja (enemigo)
    ctx.fillStyle = this.owner === 'player' ? '#ffffff' : '#e67e22';
    ctx.fillRect(rx - Math.ceil(W / 2), ry - Math.ceil(H / 2), W, H);

    // Núcleo más brillante
    ctx.fillStyle = this.owner === 'player' ? '#fffde7' : '#f39c12';
    ctx.fillRect(rx - 1, ry - 1, 2, 2);
  }
}
