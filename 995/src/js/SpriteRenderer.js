/**
 * SpriteRenderer — sprites pixel-art 16×16 dibujados con canvas 2D primitivas.
 *
 * Sin imágenes externas: todo se genera con fillRect y arc, compatible con
 * el contenedor Docker de Nginx estático.
 *
 * Uso:
 *   import { SpriteRenderer } from './SpriteRenderer.js';
 *   SpriteRenderer.drawTank(ctx, x, y, dir, 'player', '#f1c40f');
 *   SpriteRenderer.drawExplosion(ctx, x, y, progress); // progress 0→1
 */

import { DIR, DIR_VECTOR, TILE_SIZE } from './constants.js';

// ─── Tabla de colores para cada componente visual ─────────────────────────────
const C = Object.freeze({
  tread:      '#2c3e50',
  treadLight: '#34495e',
  treadDark:  '#1a252f',
  cannon:     '#1a252f',
  star:       '#f39c12',
  hatches:    'rgba(0,0,0,0.25)',
});

export class SpriteRenderer {

  // ─── Tanque (16×16) ───────────────────────────────────────────────────────

  /**
   * Dibuja un tanque pixel-art.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x          — esquina sup-izq en píxeles
   * @param {number} y
   * @param {string} dir        — DIR.*
   * @param {'player'|'enemy'}  owner
   * @param {string} color      — color principal del cuerpo
   * @param {number} hits       — hits restantes (armored: cambia matiz)
   */
  static drawTank(ctx, x, y, dir, owner, color, hits = 1) {
    const S = TILE_SIZE; // 16

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));

    // ── Orugas (lados) ──────────────────────────────────────────────────────
    const { dx, dy } = DIR_VECTOR[dir];

    // Las orugas van en los lados perpendiculares a la dirección de movimiento
    if (dy !== 0) {
      // Movimiento vertical → orugas a izquierda y derecha
      this._drawTread(ctx, 0, 2, 3, S - 4);
      this._drawTread(ctx, S - 3, 2, 3, S - 4);
    } else {
      // Movimiento horizontal → orugas arriba y abajo
      this._drawTread(ctx, 2, 0, S - 4, 3);
      this._drawTread(ctx, 2, S - 3, S - 4, 3);
    }

    // ── Cuerpo ──────────────────────────────────────────────────────────────
    ctx.fillStyle = color;
    ctx.fillRect(3, 3, S - 6, S - 6);

    // Sombra interior (profundidad)
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(S - 6, 3, 3, S - 6);
    ctx.fillRect(3, S - 6, S - 6, 3);

    // Luz (reflejo)
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(3, 3, 3, S - 6);
    ctx.fillRect(3, 3, S - 6, 3);

    // Escotillas (detalles del cuerpo)
    ctx.fillStyle = C.hatches;
    ctx.fillRect(5, 5, 3, 3);
    ctx.fillRect(S - 8, 5, 3, 3);
    ctx.fillRect(5, S - 8, 3, 3);
    ctx.fillRect(S - 8, S - 8, 3, 3);

    // Estrella para el jugador
    if (owner === 'player') {
      this._drawStar(ctx, S / 2, S / 2, 2.5);
    }

    // ── Cañón ───────────────────────────────────────────────────────────────
    ctx.fillStyle = C.cannon;
    const cx2 = S / 2;
    const cy2 = S / 2;
    const BARREL_LEN  = 7;
    const BARREL_W    = 3;

    if (dir === DIR.UP) {
      ctx.fillRect(cx2 - 1, 0, BARREL_W, BARREL_LEN);
    } else if (dir === DIR.DOWN) {
      ctx.fillRect(cx2 - 1, S - BARREL_LEN, BARREL_W, BARREL_LEN);
    } else if (dir === DIR.LEFT) {
      ctx.fillRect(0, cy2 - 1, BARREL_LEN, BARREL_W);
    } else {
      ctx.fillRect(S - BARREL_LEN, cy2 - 1, BARREL_LEN, BARREL_W);
    }

    // Punto brillante en la punta del cañón
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    if (dir === DIR.UP)    ctx.fillRect(cx2, 0, 1, 2);
    if (dir === DIR.DOWN)  ctx.fillRect(cx2, S - 2, 1, 2);
    if (dir === DIR.LEFT)  ctx.fillRect(0, cy2, 2, 1);
    if (dir === DIR.RIGHT) ctx.fillRect(S - 2, cy2, 2, 1);

    ctx.restore();
  }

  // ─── Oruga ────────────────────────────────────────────────────────────────

  static _drawTread(ctx, tx, ty, tw, th) {
    // Fondo oscuro
    ctx.fillStyle = C.treadDark;
    ctx.fillRect(tx, ty, tw, th);

    // Segmentos alternos claros (animación visual estática)
    ctx.fillStyle = C.tread;
    const isHoriz = tw > th;
    if (isHoriz) {
      for (let i = 0; i < tw; i += 4) ctx.fillRect(tx + i, ty, 2, th);
    } else {
      for (let i = 0; i < th; i += 4) ctx.fillRect(tx, ty + i, tw, 2);
    }
  }

  // ─── Estrella del jugador ─────────────────────────────────────────────────

  static _drawStar(ctx, cx, cy, r) {
    ctx.fillStyle = C.star;
    // Estrella de 4 puntas simplificada (diamante)
    ctx.beginPath();
    ctx.moveTo(cx,     cy - r);
    ctx.lineTo(cx + 1, cy);
    ctx.lineTo(cx,     cy + r);
    ctx.lineTo(cx - 1, cy);
    ctx.closePath();
    ctx.fill();
  }

  // ─── Explosión ────────────────────────────────────────────────────────────

  /**
   * Dibuja una explosión basada en progreso normalizado 0→1.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx   — centro X
   * @param {number} cy   — centro Y
   * @param {number} t    — progreso 1→0 (viene de imp.t en Game.js)
   * @param {'small'|'big'} size
   */
  static drawExplosion(ctx, cx, cy, t, size = 'small') {
    const progress = 1 - t;           // 0 = inicio, 1 = fin
    const maxR     = size === 'big' ? 20 : 10;
    const r        = progress * maxR;
    const alpha    = t * (size === 'big' ? 0.9 : 0.8);

    ctx.save();

    // Anillo exterior naranja
    ctx.globalAlpha = alpha;
    ctx.fillStyle   = '#e67e22';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Núcleo amarillo
    ctx.fillStyle = '#f39c12';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
    ctx.fill();

    // Centro blanco brillante (solo al inicio)
    if (progress < 0.4) {
      ctx.globalAlpha = alpha * (1 - progress / 0.4);
      ctx.fillStyle   = '#fffde7';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chispas (4 radiales)
    ctx.globalAlpha = alpha * 0.7;
    ctx.fillStyle   = '#f1c40f';
    const SPARKS = 6;
    for (let i = 0; i < SPARKS; i++) {
      const angle  = (i / SPARKS) * Math.PI * 2 + progress * 1.5;
      const sr     = r * (1.1 + 0.3 * Math.sin(i * 2.1));
      const sx     = cx + Math.cos(angle) * sr;
      const sy     = cy + Math.sin(angle) * sr;
      const sparkR = Math.max(0.5, (1 - progress) * 3);
      ctx.fillRect(sx - sparkR, sy - sparkR, sparkR * 2, sparkR * 2);
    }

    ctx.restore();
  }

  // ─── Spawn flash (anillo blanco al aparecer un enemigo) ───────────────────

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx
   * @param {number} cy
   * @param {number} t  — 1→0
   */
  static drawSpawnFlash(ctx, cx, cy, t) {
    if (t <= 0) return;
    const r     = (1 - t) * 12 + 2;
    const alpha = t * 0.8;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ecf0f1';
    ctx.lineWidth   = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
