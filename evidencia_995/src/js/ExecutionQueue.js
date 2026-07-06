import { STEP_MS } from './constants.js';

/**
 * ExecutionQueue — cola FIFO de acciones atómicas.
 *
 * Consume una acción cada STEP_MS milisegundos y notifica al juego.
 * Permite pause(), resume() y reset().
 */
export class ExecutionQueue {
  /**
   * @param {(action: object, index: number, total: number) => void} onStep
   *   Callback invocado con cada acción al ejecutarse.
   * @param {() => void} onFinish
   *   Callback invocado cuando la cola se agota.
   */
  constructor(onStep, onFinish) {
    this._actions  = [];
    this._index    = 0;
    this._timer    = null;
    this._onStep   = onStep;
    this._onFinish = onFinish;
    this._running  = false;
  }

  // ─── API pública ──────────────────────────────────────────────────────────

  /** Carga una lista de acciones y reinicia el índice. */
  load(actions) {
    this._actions = [...actions];
    this._index   = 0;
  }

  get total()   { return this._actions.length; }
  get current() { return this._index; }
  get running() { return this._running; }

  /** Inicia la ejecución desde la posición actual. */
  start() {
    if (this._running) return;
    this._running = true;
    this._scheduleNext();
  }

  pause() {
    this._running = false;
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
  }

  resume() {
    if (this._running) return;
    this._running = true;
    this._scheduleNext();
  }

  /** Detiene y vacía la cola. */
  reset() {
    this.pause();
    this._actions = [];
    this._index   = 0;
  }

  // ─── Internals ────────────────────────────────────────────────────────────

  _scheduleNext() {
    if (!this._running) return;
    this._timer = setTimeout(() => this._tick(), STEP_MS);
  }

  _tick() {
    this._timer = null;
    if (!this._running) return;

    if (this._index >= this._actions.length) {
      this._running = false;
      this._onFinish();
      return;
    }

    const action = this._actions[this._index];
    this._index++;

    // Notificar al juego ANTES de programar el siguiente tick
    // (así Game puede detener la cola si hay derrota/victoria)
    this._onStep(action, this._index, this._actions.length);

    if (this._running) this._scheduleNext();
  }
}
