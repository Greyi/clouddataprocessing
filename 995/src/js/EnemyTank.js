import { Tank } from './Tank.js';
import { DIR, DIR_VECTOR, SPEED, TILE_SIZE } from './constants.js';

// ─── Definición de tipos de enemigo ─────────────────────────────────────────
const DEFS = {
  basic:   { color: '#7f8c8d', speed: SPEED.ENEMY_BASIC,   maxHits: 1, shootInterval: 2.8 },
  fast:    { color: '#27ae60', speed: SPEED.ENEMY_FAST,    maxHits: 1, shootInterval: 3.2 },
  armed:   { color: '#e67e22', speed: SPEED.ENEMY_BASIC,   maxHits: 1, shootInterval: 1.0 },
  armored: { color: '#1a5276', speed: SPEED.ENEMY_ARMORED, maxHits: 4, shootInterval: 2.5 },
};

// Progresión de color del tanque acorazado al recibir golpes
const ARMORED_COLORS = ['#1a5276', '#21618c', '#1e8449', '#7f8c8d'];

// Base (Águila) — col fija para detección de línea de visión
const BASE_COL = 12;

/**
 * EnemyTank — extiende Tank con:
 *  - 4 tipos (basic, fast, armed, armored)
 *  - IA: movimiento con sesgo hacia el jugador/base + cambios aleatorios
 *  - Disparo por línea de visión o periódico
 *  - Sistema de hits para el tipo armored
 */
export class EnemyTank extends Tank {
  /**
   * @param {number} col  — columna inicial
   * @param {number} row  — fila inicial
   * @param {string} type — 'basic' | 'fast' | 'armed' | 'armored'
   */
  constructor(col, row, type = 'basic') {
    const def = DEFS[type] ?? DEFS.basic;
    super(col, row, def.speed, 'enemy');

    this.type         = type;
    this.maxHits      = def.maxHits;
    this.hits         = def.maxHits;
    this.color        = def.color;
    this._baseColor   = def.color;

    // Timers de IA
    this._dirTimer      = 0.5 + Math.random() * 1.5; // primer cambio de dirección
    this._shootTimer    = def.shootInterval * (0.4 + Math.random()); // primer disparo
    this._shootInterval = def.shootInterval;

    // Flash blanco al recibir daño
    this._hitFlash = 0;

    // Empezar moviéndose hacia abajo (hacia el jugador)
    this.dir = DIR.DOWN;
  }

  // ─── Update ───────────────────────────────────────────────────────────────

  /**
   * @param {number}     dt     — delta en segundos
   * @param {Map}        map    — mapa actual
   * @param {Tank|null}  player — tanque del jugador (null si está muerto)
   */
  update(dt, map, player) {
    if (!this.alive) return;

    // Flash de impacto
    if (this._hitFlash > 0) {
      this._hitFlash -= dt;
      this.color = this._hitFlash > 0 ? '#ffffff' : this._baseColor;
    }

    // ── Movimiento ──
    this._dirTimer -= dt;
    const blocked = this._isBlocked(map, dt);

    if (blocked || this._dirTimer <= 0) {
      this._pickDirection(map, player);
      this._dirTimer = 1.2 + Math.random() * 2.0;
    }

    this.move(this.dir, dt, map);

    // ── Disparo ──
    this._shootTimer -= dt;
    if (this._shootTimer <= 0 && this.canShoot()) {
      this._aimAndShoot(player);
      this._shootTimer = this._shootInterval * (0.6 + Math.random() * 0.8);
    }

    super.update(dt);
  }

  // ─── Lógica de IA ────────────────────────────────────────────────────────

  /** ¿Está el tanque bloqueado en su dirección actual? */
  _isBlocked(map, dt) {
    const { dx, dy } = DIR_VECTOR[this.dir];
    const step = this.speed * dt + 2;
    return map.collidesAt(this.x + dx * step, this.y + dy * step);
  }

  /**
   * Elige una nueva dirección.
   * 60% del tiempo: sesgo hacia el jugador o la base.
   * 40%: dirección aleatoria no bloqueada.
   */
  _pickDirection(map, player) {
    const ALL = [DIR.UP, DIR.DOWN, DIR.LEFT, DIR.RIGHT];

    if (Math.random() < 0.6) {
      // Determinar objetivo (jugador tiene prioridad; si no, la base)
      const tCol = player ? player.col : BASE_COL;
      const tRow = player ? player.row : 24;
      const dCol = tCol - this.col;
      const dRow = tRow - this.row;

      // Ordenar direcciones: primero la del eje con mayor delta
      let preferred;
      if (Math.abs(dRow) >= Math.abs(dCol)) {
        const primary   = dRow > 0 ? DIR.DOWN  : DIR.UP;
        const secondary = dCol > 0 ? DIR.RIGHT : DIR.LEFT;
        preferred = [primary, secondary, ...ALL.filter(d => d !== primary && d !== secondary)];
      } else {
        const primary   = dCol > 0 ? DIR.RIGHT : DIR.LEFT;
        const secondary = dRow > 0 ? DIR.DOWN  : DIR.UP;
        preferred = [primary, secondary, ...ALL.filter(d => d !== primary && d !== secondary)];
      }

      for (const d of preferred) {
        if (!this._wouldCollide(map, d)) { this.dir = d; return; }
      }
    }

    // Fallback: dirección aleatoria no bloqueada (Fisher-Yates)
    const shuffled = [...ALL];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    for (const d of shuffled) {
      if (!this._wouldCollide(map, d)) { this.dir = d; return; }
    }
  }

  /** ¿Colisionaría el tanque si diera un paso de 4px en la dirección d? */
  _wouldCollide(map, d) {
    const { dx, dy } = DIR_VECTOR[d];
    return map.collidesAt(this.x + dx * 4, this.y + dy * 4);
  }

  /**
   * Apunta y dispara:
   * 1. Si alineado verticalmente con el jugador → girar y disparar.
   * 2. Si alineado horizontalmente con el jugador → girar y disparar.
   * 3. Si alineado con la columna de la base → disparar hacia abajo.
   * 4. Fallback: disparar en la dirección de movimiento (70 % de probabilidad).
   */
  _aimAndShoot(player) {
    if (!this.canShoot()) return;

    if (player) {
      // Alineación vertical con el jugador (mismo col ± 1)
      if (Math.abs(this.col - player.col) <= 1 && this.row !== player.row) {
        this.dir = this.row < player.row ? DIR.DOWN : DIR.UP;
        this.shoot();
        return;
      }
      // Alineación horizontal con el jugador (misma row ± 1)
      if (Math.abs(this.row - player.row) <= 1 && this.col !== player.col) {
        this.dir = this.col < player.col ? DIR.RIGHT : DIR.LEFT;
        this.shoot();
        return;
      }
    }

    // Alineado con la columna de la base → apuntar hacia abajo
    if (Math.abs(this.col - BASE_COL) <= 1) {
      this.dir = DIR.DOWN;
      this.shoot();
      return;
    }

    // Disparo oportunista en dirección de movimiento
    if (Math.random() < 0.7) this.shoot();
  }

  // ─── Daño ─────────────────────────────────────────────────────────────────

  /**
   * Aplica un punto de daño. Retorna true si el tanque sobrevive.
   * Llamado por Game.js en detección de colisión bala→enemigo.
   */
  takeDamage() {
    this.hits--;
    this._hitFlash = 0.12; // 120 ms de flash blanco

    // Actualizar color del acorazado según hits restantes
    if (this.type === 'armored') {
      const stage    = this.maxHits - this.hits;
      this._baseColor = ARMORED_COLORS[Math.min(stage, ARMORED_COLORS.length - 1)];
    }

    if (this.hits <= 0) {
      this.alive = false;
      return false;
    }
    return true;
  }
}
