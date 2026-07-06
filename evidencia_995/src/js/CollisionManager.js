import { TILE_SIZE } from './constants.js';

/**
 * CollisionManager — AABB centralizado para todas las entidades del juego.
 * Todos los métodos son estáticos; no requiere instancia.
 */
export class CollisionManager {

  /**
   * Prueba AABB básica (Axis-Aligned Bounding Box).
   * Retorna true si los dos rectángulos se solapan.
   */
  static aabb(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx &&
           ay < by + bh && ay + ah > by;
  }

  /**
   * ¿Una bala (caja 8×8 centrada en bullet.x, bullet.y) impacta un tanque?
   * El tanque usa un hitbox con inset de 2px para colisiones más justas.
   */
  static bulletHitsTank(bullet, tank) {
    const BH = 4; // bullet half-size
    const IN = 2; // tank inset
    return this.aabb(
      bullet.x - BH,    bullet.y - BH,    BH * 2,          BH * 2,
      tank.x   + IN,    tank.y   + IN,    TILE_SIZE - IN*2, TILE_SIZE - IN*2
    );
  }

  /**
   * ¿Dos tanques se superponen? (útil para evitar spawn sobre otro tanque)
   */
  static tanksOverlap(a, b) {
    const IN = 2;
    return this.aabb(
      a.x + IN, a.y + IN, TILE_SIZE - IN*2, TILE_SIZE - IN*2,
      b.x + IN, b.y + IN, TILE_SIZE - IN*2, TILE_SIZE - IN*2
    );
  }

  /**
   * ¿Dos balas se superponen? Ambas deben cancelarse.
   */
  static bulletHitsBullet(a, b) {
    const BH = 5;
    return this.aabb(
      a.x - BH, a.y - BH, BH * 2, BH * 2,
      b.x - BH, b.y - BH, BH * 2, BH * 2
    );
  }
}
