/**
 * LevelManager — gestiona la progresión de niveles.
 *
 * - El nivel 0 siempre está desbloqueado.
 * - Al completar un nivel se desbloquea el siguiente.
 * - El progreso se persiste en localStorage.
 */
import { LEVELS } from './levels.js';

const STORAGE_KEY = 'tank1990_prog_unlocked';

export class LevelManager {
  constructor() {
    this._levels   = LEVELS;
    this._current  = 0;
    this._unlocked = this._load();
  }

  get total()     { return this._levels.length; }
  get current()   { return this._current; }
  get levelData() { return this._levels[this._current]; }
  get hasNext()   { return this._current + 1 < this._levels.length; }

  isUnlocked(idx) { return this._unlocked.has(idx); }

  /** Marca el nivel actual como completado y desbloquea el siguiente. */
  complete() {
    const next = this._current + 1;
    if (next < this._levels.length) {
      this._unlocked.add(next);
      this._save();
    }
  }

  /** Selecciona el nivel idx si está desbloqueado. Retorna true si tuvo éxito. */
  select(idx) {
    if (idx < 0 || idx >= this._levels.length) return false;
    if (!this._unlocked.has(idx)) return false;
    this._current = idx;
    return true;
  }

  /** Avanza al siguiente nivel. Retorna true si hay más. */
  advance() {
    const next = this._current + 1;
    if (next < this._levels.length && this._unlocked.has(next)) {
      this._current = next;
      return true;
    }
    return false;
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return new Set(raw ? JSON.parse(raw) : [0]);
    } catch {
      return new Set([0]);
    }
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...this._unlocked]));
    } catch {}
  }
}
