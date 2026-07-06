import { TILE_SIZE } from './constants.js';

const DEATH_DUR   = 0.85;  // segundos de animación de explosión
const N_SPARKS    = 10;    // partículas de chispa

export class Enemy {
  constructor(col, row) {
    this.col   = col;
    this.row   = row;
    this.alive = true;

    this._deathTimer = 0;

    // Ángulos aleatorios para las partículas (fijos al nacer para consistencia visual)
    this._sparkAngles = Array.from({ length: N_SPARKS }, (_, i) =>
      (i / N_SPARKS) * Math.PI * 2 + Math.random() * 0.4
    );
  }

  get x() { return this.col * TILE_SIZE; }
  get y() { return this.row * TILE_SIZE; }

  takeDamage() {
    this.alive        = false;
    this._deathTimer  = DEATH_DUR;
  }

  update(dt) {
    if (this._deathTimer > 0) this._deathTimer -= dt;
  }

  get removed() { return !this.alive && this._deathTimer <= 0; }

  render(ctx) {
    const S  = TILE_SIZE;
    const cx = this.x + S / 2;
    const cy = this.y + S / 2;

    if (!this.alive) {
      if (this._deathTimer <= 0) return;
      const p     = 1 - this._deathTimer / DEATH_DUR; // 0→1
      const alpha = this._deathTimer / DEATH_DUR;      // 1→0

      ctx.save();

      // ── Onda de choque ───────────────────────────────────────────────────
      const shockR = p * S * 1.1;
      ctx.globalAlpha = alpha * (1 - p) * 1.5;
      ctx.strokeStyle = '#ffe83d';
      ctx.lineWidth   = 3 * (1 - p);
      ctx.beginPath();
      ctx.arc(cx, cy, shockR, 0, Math.PI * 2);
      ctx.stroke();

      // Segunda onda (más lenta)
      const shockR2 = p * S * 0.7;
      ctx.globalAlpha = alpha * (1 - p);
      ctx.strokeStyle = '#ff6b35';
      ctx.lineWidth   = 2 * (1 - p);
      ctx.beginPath();
      ctx.arc(cx, cy, shockR2, 0, Math.PI * 2);
      ctx.stroke();

      // ── Bola de fuego central ────────────────────────────────────────────
      const fireR = S * 0.45 * (1 - p * 0.5);
      const grad  = ctx.createRadialGradient(cx, cy, 0, cx, cy, fireR);
      grad.addColorStop(0,   `rgba(255,255,200,${alpha})`);
      grad.addColorStop(0.3, `rgba(255,160, 30,${alpha})`);
      grad.addColorStop(0.7, `rgba(200, 60,  0,${alpha * 0.8})`);
      grad.addColorStop(1,   `rgba( 80, 20,  0,0)`);
      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, fireR, 0, Math.PI * 2);
      ctx.fill();

      // ── Chispas ──────────────────────────────────────────────────────────
      const maxDist = S * 0.85 * p;
      for (let i = 0; i < N_SPARKS; i++) {
        const angle  = this._sparkAngles[i];
        const dist   = maxDist * (0.6 + 0.4 * ((i * 7) % 10) / 10);
        const sx     = cx + Math.cos(angle) * dist;
        const sy     = cy + Math.sin(angle) * dist;
        const sAlpha = alpha * (1 - p * 0.6);
        ctx.globalAlpha = sAlpha;
        ctx.fillStyle   = i % 3 === 0 ? '#ffe83d' : '#ff6b35';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5 * (1 - p * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      return;
    }

    // ── Tanque enemigo vivo ──────────────────────────────────────────────────
    const px = this.x, py = this.y;

    // Orugas
    ctx.fillStyle = '#1a252f';
    ctx.fillRect(px,         py + 4,  5, S - 8);
    ctx.fillRect(px + S - 5, py + 4,  5, S - 8);
    ctx.fillStyle = '#2c3e50';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(px,         py + 4 + i * 11, 5, 8);
      ctx.fillRect(px + S - 5, py + 4 + i * 11, 5, 8);
    }

    // Cuerpo rojo
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(px + 5, py + 5, S - 10, S - 10);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(px + 5, py + 5, S - 10, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(px + 5, py + S - 9, S - 10, 4);

    // Cañón apuntando hacia abajo (siempre orientado al jugador aprox.)
    ctx.fillStyle = '#1a252f';
    ctx.fillRect(px + S / 2 - 3, py + S - 14, 6, 14);

    // Cruz de mira
    ctx.fillStyle = 'rgba(255,60,60,0.55)';
    ctx.fillRect(px + S / 2 - 2, py + S / 2 - 7, 4, 14);
    ctx.fillRect(px + S / 2 - 7, py + S / 2 - 2, 14, 4);
  }
}
