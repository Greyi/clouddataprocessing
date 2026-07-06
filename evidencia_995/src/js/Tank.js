import { TILE_SIZE, DIR, DIR_VECTOR, DIR_ORDER } from './constants.js';

const ANIM_DUR = 0.42; // segundos de duración de la animación de avanzar

/** smoothstep ease: empieza y termina suave */
function smoothstep(t) { return t * t * (3 - 2 * t); }

export class Tank {
  constructor(col, row, dir = DIR.UP, bodyColor = '#f1c40f') {
    this.col       = col;
    this.row       = row;
    this.dir       = dir;
    this.alive     = true;
    this.bodyColor = bodyColor;

    // Posición interpolada para renderizado (en tiles, puede ser fraccionaria)
    this.renderCol = col;
    this.renderRow = row;

    // Punto de partida de la animación actual
    this._fromCol  = col;
    this._fromRow  = row;
    this._animTime = ANIM_DUR; // inicializado al final → sin animación pendiente
  }

  get x() { return this.renderCol * TILE_SIZE; }
  get y() { return this.renderRow * TILE_SIZE; }

  /** Avanza la interpolación. Llamado por el rAF de Game. */
  update(dt) {
    if (this._animTime >= ANIM_DUR) return;
    this._animTime = Math.min(this._animTime + dt, ANIM_DUR);
    const t = smoothstep(this._animTime / ANIM_DUR);
    this.renderCol = this._fromCol + (this.col - this._fromCol) * t;
    this.renderRow = this._fromRow + (this.row - this._fromRow) * t;
  }

  isFrontBlocked(map) {
    const { dx, dy } = DIR_VECTOR[this.dir];
    return map.isSolid(this.col + dx, this.row + dy);
  }

  /**
   * @param {string|{type:string}} action
   * @param {Map} map
   */
  executeAction(action, map) {
    const cmd = typeof action === 'string' ? action : action.type;
    switch (cmd) {
      case 'avanzar'         : return this._move(map);
      case 'girar_izquierda' : return this._rotate(-1);
      case 'girar_derecha'   : return this._rotate(+1);
      case 'disparar'        : return this._shoot();
      default: return { result: 'unknown', cmd };
    }
  }

  _move(map) {
    const { dx, dy } = DIR_VECTOR[this.dir];
    const nc = this.col + dx, nr = this.row + dy;
    if (map.isSolid(nc, nr)) return { result: 'blocked', col: nc, row: nr };

    // Inicia animación desde la posición de render actual
    this._fromCol  = this.renderCol;
    this._fromRow  = this.renderRow;
    this._animTime = 0;

    // Actualiza la posición lógica inmediatamente
    this.col = nc; this.row = nr;
    return { result: 'moved' };
  }

  _rotate(sign) {
    const i  = DIR_ORDER.indexOf(this.dir);
    this.dir = DIR_ORDER[(i + sign + DIR_ORDER.length) % DIR_ORDER.length];
    return { result: 'rotated', dir: this.dir };
  }

  _shoot() {
    return { result: 'shot', col: this.col, row: this.row, dir: this.dir };
  }

  render(ctx) {
    const S  = TILE_SIZE;
    // Usa la posición interpolada (puede ser fraccionaria)
    const px = Math.round(this.renderCol * S);
    const py = Math.round(this.renderRow * S);
    const isVert = this.dir === 'UP' || this.dir === 'DOWN';

    // Orugas
    ctx.fillStyle = '#1a252f';
    if (isVert) {
      ctx.fillRect(px,         py + 4, 5, S - 8);
      ctx.fillRect(px + S - 5, py + 4, 5, S - 8);
    } else {
      ctx.fillRect(px + 4, py,         S - 8, 5);
      ctx.fillRect(px + 4, py + S - 5, S - 8, 5);
    }
    ctx.fillStyle = '#2c3e50';
    if (isVert) {
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(px,         py + 4 + i * 11, 5, 8);
        ctx.fillRect(px + S - 5, py + 4 + i * 11, 5, 8);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(px + 4 + i * 11, py,         8, 5);
        ctx.fillRect(px + 4 + i * 11, py + S - 5, 8, 5);
      }
    }

    // Sombra de movimiento (cuando está animando)
    if (this._animTime < ANIM_DUR) {
      ctx.save();
      ctx.globalAlpha = 0.18 * (1 - this._animTime / ANIM_DUR);
      ctx.fillStyle = '#f1c40f';
      ctx.fillRect(px + 5, py + 5, S - 10, S - 10);
      ctx.restore();
    }

    // Cuerpo (color configurable: amarillo para jugador, rojo para enemigo)
    ctx.fillStyle = this.bodyColor;
    ctx.fillRect(px + 5, py + 5, S - 10, S - 10);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(px + 5, py + 5, S - 10, 4);
    ctx.fillRect(px + 5, py + 5, 4, S - 10);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(px + 5, py + S - 9, S - 10, 4);
    ctx.fillRect(px + S - 9, py + 5, 4, S - 10);

    // Cañón
    ctx.fillStyle = '#1a252f';
    const h = S / 2;
    if (this.dir === 'UP')    ctx.fillRect(px + h - 3, py,          6, 14);
    if (this.dir === 'DOWN')  ctx.fillRect(px + h - 3, py + S - 14, 6, 14);
    if (this.dir === 'LEFT')  ctx.fillRect(px,          py + h - 3, 14,  6);
    if (this.dir === 'RIGHT') ctx.fillRect(px + S - 14, py + h - 3, 14,  6);

    // Cruz central
    ctx.fillStyle = '#e67e22';
    ctx.fillRect(px + h - 2, py + h - 6, 4, 12);
    ctx.fillRect(px + h - 6, py + h - 2, 12,  4);
  }
}
