import { Tank } from './Tank.js';
import { DIR, SPEED, PLAYER_LIVES } from './constants.js';

/**
 * PlayerTank — extiende Tank con:
 *  - Captura de teclado (WASD + flechas, ESPACIO para disparar)
 *  - Sistema de vidas
 *  - Color amarillo característico del jugador
 */
export class PlayerTank extends Tank {
  constructor(col, row) {
    super(col, row, SPEED.PLAYER);
    this.color  = '#f1c40f'; // amarillo — jugador
    this.lives  = PLAYER_LIVES;
    this._keys  = {};
    this._bindInput();
  }

  // ─── Input ────────────────────────────────────────────────────────────────

  _bindInput() {
    this._onKeyDown = (e) => {
      this._keys[e.code] = true;
      // Evitar scroll de página con flechas y espacio
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) {
        e.preventDefault();
      }
    };
    this._onKeyUp = (e) => { this._keys[e.code] = false; };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup',   this._onKeyUp);
  }

  /** Desregistra los listeners (útil al reiniciar la partida). */
  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup',   this._onKeyUp);
  }

  /** Retorna la dirección activa según las teclas presionadas (prioridad: arriba > abajo > izq > der). */
  _activeDirection() {
    if (this._keys['ArrowUp']    || this._keys['KeyW']) return DIR.UP;
    if (this._keys['ArrowDown']  || this._keys['KeyS']) return DIR.DOWN;
    if (this._keys['ArrowLeft']  || this._keys['KeyA']) return DIR.LEFT;
    if (this._keys['ArrowRight'] || this._keys['KeyD']) return DIR.RIGHT;
    return null;
  }

  // ─── Update ───────────────────────────────────────────────────────────────

  /**
   * @param {number} dt  — delta de tiempo en segundos
   * @param {Map}    map — mapa actual
   */
  update(dt, map) {
    const dir = this._activeDirection();
    if (dir) this.move(dir, dt, map);

    // Disparo con ESPACIO (Fase 3 activará balas reales)
    if (this._keys['Space'] && this.canShoot()) {
      this.shoot();
    }

    super.update(dt);
  }
}
