/**
 * Interpreter.js — Recorre el AST y produce un array plano de acciones.
 *
 * Para evaluar `frente_bloqueado` correctamente, el intérprete usa:
 *  - VirtualTank: simula posición/dirección del jugador.
 *  - _simEnemies: copia de los enemigos con su estado alive; se actualiza
 *    cuando `disparar` mata un enemigo en la simulación, para que las
 *    iteraciones siguientes no vean enemigos muertos como obstáculo.
 *
 * while(true) se expande hasta MAX_LOOP_ITERS silenciosamente.
 * El juego real detiene la cola al detectar victoria.
 */

import { DIR_VECTOR, DIR_ORDER, MAX_LOOP_ITERS } from './constants.js';

export class InterpretError extends Error {
  constructor(message, line = null) {
    super(line !== null ? `Línea ${line}: ${message}` : message);
    this.line = line;
  }
}

// ─── Tanque virtual ────────────────────────────────────────────────────────────
class VirtualTank {
  constructor(col, row, dir) {
    this.col = col; this.row = row; this.dir = dir;
  }

  apply(action, map) {
    switch (action) {
      case 'avanzar': {
        const { dx, dy } = DIR_VECTOR[this.dir];
        const nc = this.col + dx, nr = this.row + dy;
        if (!map.isSolid(nc, nr)) { this.col = nc; this.row = nr; }
        break;
      }
      case 'girar_izquierda': {
        const i = DIR_ORDER.indexOf(this.dir);
        this.dir = DIR_ORDER[(i - 1 + 4) % 4];
        break;
      }
      case 'girar_derecha': {
        const i = DIR_ORDER.indexOf(this.dir);
        this.dir = DIR_ORDER[(i + 1) % 4];
        break;
      }
    }
  }

  /** Detecta si la celda frontal está bloqueada (pared, borde o enemigo vivo). */
  isFrontBlocked(map, simEnemies = []) {
    const { dx, dy } = DIR_VECTOR[this.dir];
    const nc = this.col + dx, nr = this.row + dy;
    if (map.isSolid(nc, nr)) return true;
    for (const e of simEnemies) {
      if (e.alive && e.col === nc && e.row === nr) return true;
    }
    return false;
  }
}

// ─── Intérprete ────────────────────────────────────────────────────────────────
export class Interpreter {
  /**
   * @param {object}   ast      — árbol de Parser.parse()
   * @param {object}   tank     — { col, row, dir }
   * @param {object}   map      — instancia de Map.js (isSolid)
   * @param {object[]} enemies  — array de Enemy (col, row, alive)
   */
  constructor(ast, tank, map, enemies = []) {
    this._ast     = ast;
    this._map     = map;
    this._actions = [];
    this._iters   = 0;

    // Clon de enemigos para la simulación (el alive se actualiza al disparar)
    this._simEnemies = enemies.map(e => ({ alive: e.alive, col: e.col, row: e.row }));

    this._vt = new VirtualTank(tank.col, tank.row, tank.dir);
  }

  interpret() {
    this._execStatements(this._ast.body);
    return this._actions;
  }

  _execStatements(stmts) { for (const s of stmts) this._execStatement(s); }

  _execStatement(stmt) {
    switch (stmt.type) {
      case 'command': this._execCommand(stmt); break;
      case 'while':   this._execWhile(stmt);   break;
      case 'if':      this._execIf(stmt);       break;
      default: throw new InterpretError(`Nodo desconocido: '${stmt.type}'`);
    }
  }

  _execCommand(stmt) {
    this._actions.push(stmt.name);
    if (stmt.name === 'disparar') {
      // Simula el impacto de la bala para mantener _simEnemies actualizado
      this._simulateBullet();
    } else {
      this._vt.apply(stmt.name, this._map);
    }
  }

  /** Simula el recorrido de la bala y marca el primer enemigo alcanzado como muerto. */
  _simulateBullet() {
    const { dx, dy } = DIR_VECTOR[this._vt.dir];
    let c = this._vt.col + dx, r = this._vt.row + dy;
    while (!this._map.isSolid(c, r)) {
      const e = this._simEnemies.find(e => e.alive && e.col === c && e.row === r);
      if (e) { e.alive = false; break; }
      c += dx; r += dy;
    }
  }

  _execWhile(stmt) {
    if (stmt.body.length === 0 && this._evalCondition(stmt.condition, stmt.line)) {
      throw new InterpretError('Bucle con cuerpo vacío — no hace nada.', stmt.line);
    }
    while (this._evalCondition(stmt.condition, stmt.line)) {
      if (this._iters >= MAX_LOOP_ITERS) break;   // cap silencioso
      this._iters++;
      this._execStatements(stmt.body);
    }
  }

  _execIf(stmt) {
    if (this._evalCondition(stmt.condition, stmt.line)) {
      this._execStatements(stmt.then);
    } else if (stmt.else !== null) {
      this._execStatements(stmt.else);
    }
  }

  _evalCondition(cond, line) {
    switch (cond.value) {
      case 'true':             return true;
      case 'false':            return false;
      case 'frente_bloqueado': return this._vt.isFrontBlocked(this._map, this._simEnemies);
      default: throw new InterpretError(`Condición desconocida: '${cond.value}'`, line);
    }
  }
}
