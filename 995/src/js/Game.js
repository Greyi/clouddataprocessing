import { CANVAS_W, CANVAS_H, TILE_SIZE, DIR_VECTOR, STATE, STEP_MS } from './constants.js';
import { Map }                          from './Map.js';
import { Tank }                         from './Tank.js';
import { Tokenizer, ParseError }        from './Tokenizer.js';
import { Parser }                       from './Parser.js';
import { Interpreter, InterpretError }  from './Interpreter.js';

// Tiempo de animación de cada celda recorrida por la bala
const BULLET_STEP_MS = 80;

// Casillas interiores válidas para spawn (excluyendo bordes)
const INNER = Array.from({ length: 8 }, (_, i) => i + 1); // [1..8]
const DIRS  = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

export class Game {
  constructor(canvas, editor) {
    this._canvas  = canvas;
    this._ctx     = canvas.getContext('2d');
    this._editor  = editor;

    this._matchData     = null;
    this._map           = null;
    this._player        = null;
    this._enemy         = null;
    this._playerActions = [];
    this._enemyActions  = [];
    this._playerIdx     = 0;
    this._enemyIdx      = 0;

    // Array de posiciones de balas en vuelo (una por disparo simultáneo)
    this._bullets   = [];

    this._state     = STATE.IDLE;
    this._stepTimer = null;
    this._rafId     = null;
    this._lastTime  = 0;
  }

  // ── API pública ────────────────────────────────────────────────────────────

  loadMatch(data) {
    this._matchData = data;
    this._initMatch();
    this._editor.setStatus('Listo', 'idle');
    this._editor.setHint(data.hint || '');
    if (!this._rafId) this._startLoop();
  }

  play() {
    if (this._state === STATE.RUNNING) return;

    const code = this._editor.getCode().trim();
    if (!code) {
      this._editor.setStatus('El editor está vacío.', 'error');
      return;
    }

    // Nuevas posiciones aleatorias en cada ejecución
    this._initMatch();

    let playerActions;
    try {
      const tokens = new Tokenizer(code).tokenize();
      const ast    = new Parser(tokens).parse();
      playerActions = new Interpreter(
        ast,
        { col: this._player.col, row: this._player.row, dir: this._player.dir },
        this._map,
        [{ alive: true, col: this._enemy.col, row: this._enemy.row }]
      ).interpret();
    } catch (e) {
      const msg = (e instanceof ParseError || e instanceof InterpretError)
        ? e.message : 'Error interno: ' + e.message;
      this._editor.setStatus(msg, 'error');
      if (!(e instanceof ParseError) && !(e instanceof InterpretError)) console.error(e);
      return;
    }

    if (playerActions.length === 0) {
      this._editor.setStatus('No hay instrucciones válidas.', 'error');
      return;
    }

    this._playerActions = playerActions;
    this._playerIdx     = 0;
    this._enemyIdx      = 0;
    this._state         = STATE.RUNNING;
    this._editor.setStatus('Ejecutando…', 'running');
    this._editor.setPlaying(true);
    this._scheduleStep();
  }

  reset() {
    clearTimeout(this._stepTimer);
    this._bullets = [];
    this._initMatch();
    this._editor.setStatus('Listo', 'idle');
    this._editor.setPlaying(false);
  }

  // ── Spawn aleatorio ────────────────────────────────────────────────────────

  _randomSpawn(exclude = null) {
    let col, row;
    do {
      col = INNER[Math.floor(Math.random() * INNER.length)];
      row = INNER[Math.floor(Math.random() * INNER.length)];
    } while (exclude && col === exclude.col && row === exclude.row);
    return { col, row, dir: DIRS[Math.floor(Math.random() * DIRS.length)] };
  }

  // ── Inicialización ────────────────────────────────────────────────────────

  _initMatch() {
    const md     = this._matchData;
    this._map    = new Map(md.map);

    const pSpawn = this._randomSpawn();
    const eSpawn = this._randomSpawn(pSpawn);

    this._player = new Tank(pSpawn.col, pSpawn.row, pSpawn.dir);
    this._enemy  = new Tank(eSpawn.col, eSpawn.row, eSpawn.dir);

    try {
      const tokens = new Tokenizer(md.enemyCode).tokenize();
      const ast    = new Parser(tokens).parse();
      this._enemyActions = new Interpreter(
        ast,
        { col: eSpawn.col, row: eSpawn.row, dir: eSpawn.dir },
        this._map,
        [{ alive: true, col: pSpawn.col, row: pSpawn.row }]
      ).interpret();
    } catch (e) {
      console.warn('Error en código del enemigo:', e.message);
      this._enemyActions = [];
    }

    this._playerActions = [];
    this._playerIdx     = 0;
    this._enemyIdx      = 0;
    this._bullets       = [];
    this._state         = STATE.IDLE;
  }

  // ── Motor de pasos simétricos ─────────────────────────────────────────────
  //
  // Cada "paso" extrae UNA acción de cada tanque al mismo tiempo y las
  // ejecuta en paralelo. El reloj global solo avanza al paso siguiente
  // cuando AMBAS acciones —incluidas las animaciones de bala— han terminado.

  _scheduleStep() {
    this._stepTimer = setTimeout(() => this._doStep(), STEP_MS);
  }

  _doStep() {
    if (this._state !== STATE.RUNNING) return;

    // ── 1. Extracción simultánea de la acción de cada tanque ──────────────
    const pAct   = this._playerActions[this._playerIdx++] ?? null;
    const eAct   = this._enemyActions[this._enemyIdx++]  ?? null;
    const pAlive = this._player.alive;
    const eAlive = this._enemy.alive;

    // ── 2. Ejecutar movimiento/rotación de ambos al mismo tiempo ──────────
    if (pAct && pAct !== 'disparar' && pAlive) this._player.executeAction(pAct, this._map);
    if (eAct && eAct !== 'disparar' && eAlive) this._enemy.executeAction(eAct, this._map);

    // ── 3. Disparos: se lanzan concurrentemente, el paso termina cuando
    //       TODAS las balas hayan completado su trayecto ───────────────────
    const shots = [];
    if (pAct === 'disparar' && pAlive) shots.push({ from: this._player, target: this._enemy, slot: 0 });
    if (eAct === 'disparar' && eAlive) shots.push({ from: this._enemy,  target: this._player, slot: 1 });

    this._fireConcurrent(shots, () => this._afterStep());
  }

  // ── Disparos concurrentes ─────────────────────────────────────────────────
  //
  // Todas las balas del paso se animan en paralelo (mismo setTimeout base).
  // _afterStep se llama una sola vez cuando la ÚLTIMA bala termina.

  _fireConcurrent(shots, done) {
    if (!shots.length) { done(); return; }

    this._bullets = new Array(2).fill(null); // slot 0 = jugador, slot 1 = enemigo
    let remaining = shots.length;

    const onBulletDone = () => {
      remaining--;
      if (remaining === 0) {
        this._bullets = [];
        done();
      }
    };

    // Lanzar todas las balas simultáneamente
    for (const shot of shots) {
      this._animateBullet(shot.from, shot.target, shot.slot, onBulletDone);
    }
  }

  _animateBullet(fromTank, targetTank, slot, done) {
    const { dx, dy } = DIR_VECTOR[fromTank.dir];
    let bc = fromTank.col + dx;
    let br = fromTank.row + dy;

    const step = () => {
      // Bala choca con pared → termina
      if (this._map.isSolid(bc, br)) {
        this._bullets[slot] = null;
        done();
        return;
      }
      // Bala alcanza al objetivo → impacto
      if (targetTank.alive && bc === targetTank.col && br === targetTank.row) {
        this._bullets[slot]  = { c: bc, r: br };
        targetTank.alive     = false;
        setTimeout(() => { this._bullets[slot] = null; done(); }, BULLET_STEP_MS * 2);
        return;
      }
      // Continuar avanzando
      this._bullets[slot] = { c: bc, r: br };
      bc += dx;
      br += dy;
      setTimeout(step, BULLET_STEP_MS);
    };

    step();
  }

  // ── Evaluación del resultado tras cada paso ───────────────────────────────

  _afterStep() {
    this._bullets = [];

    const pd = !this._player.alive;
    const ed = !this._enemy.alive;

    // Determinar resultado
    if (pd && ed)  { this._endGame('draw');    return; }
    if (ed)        { this._endGame('victory'); return; }
    if (pd)        { this._endGame('defeat');  return; }

    // Ambas listas agotadas sin destrucción → empate
    const pDone = this._playerIdx >= this._playerActions.length;
    const eDone = this._enemyIdx  >= this._enemyActions.length;
    if (pDone && eDone) { this._endGame('draw'); return; }

    // Continuar al siguiente paso simétrico
    this._scheduleStep();
  }

  _endGame(result) {
    clearTimeout(this._stepTimer);
    this._state = result === 'victory' ? STATE.VICTORY : STATE.DEFEAT;
    this._editor.setPlaying(false);
    const msgs = {
      victory: '¡VICTORIA! Enemigo eliminado.',
      defeat : '¡DERROTA! Tu tanque fue alcanzado. ↺ Inténtalo de nuevo.',
      draw   : 'EMPATE — Ningún tanque fue destruido.',
    };
    const styles = { victory: 'victory', defeat: 'defeat', draw: 'idle' };
    this._editor.setStatus(msgs[result], styles[result]);
  }

  // ── Renderizado ───────────────────────────────────────────────────────────

  _startLoop() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    const loop = (ts) => {
      const dt = Math.min((ts - this._lastTime) / 1000, 0.05);
      this._lastTime = ts;
      if (this._player) this._player.update(dt);
      if (this._enemy)  this._enemy.update(dt);
      this._render();
      this._rafId = requestAnimationFrame(loop);
    };
    this._rafId = requestAnimationFrame(ts => { this._lastTime = ts; loop(ts); });
  }

  _render() {
    const ctx = this._ctx;
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    if (!this._map) return;

    this._map.render(ctx);

    // Tanques visibles solo durante/después de la ejecución
    if (this._state !== STATE.IDLE) {
      if (this._enemy  && this._enemy.alive)  this._enemy.render(ctx);
      if (this._player && this._player.alive) this._player.render(ctx);
    }

    // Todas las balas activas en este paso (pueden ser 0, 1 ó 2)
    for (const bp of this._bullets) {
      if (!bp) continue;
      const bx = bp.c * TILE_SIZE + TILE_SIZE / 2;
      const by = bp.r * TILE_SIZE + TILE_SIZE / 2;
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle   = '#fff';
      ctx.beginPath(); ctx.arc(bx, by, 8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffe83d';
      ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2); ctx.fill();
    }

    if (this._state === STATE.VICTORY) this._renderOverlay(ctx, 'victory');
    if (this._state === STATE.DEFEAT)  this._renderOverlay(ctx, 'defeat');
  }

  _renderOverlay(ctx, type) {
    const cx = CANVAS_W / 2, cy = CANVAS_H / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    if (type === 'victory') {
      ctx.fillStyle = '#3fb950';
      ctx.font      = 'bold 32px monospace';
      ctx.fillText('¡VICTORIA!', cx, cy - 12);
      ctx.fillStyle = '#8b949e';
      ctx.font      = '11px monospace';
      ctx.fillText('↺ Reiniciar para jugar de nuevo', cx, cy + 14);
    } else {
      ctx.fillStyle = '#f85149';
      ctx.font      = 'bold 32px monospace';
      ctx.fillText('¡DERROTA!', cx, cy - 12);
      ctx.fillStyle = '#8b949e';
      ctx.font      = '11px monospace';
      ctx.fillText('↺ Ajusta tu código e inténtalo de nuevo', cx, cy + 14);
    }
  }

  // ── API multijugador ───────────────────────────────────────────────────────

  /**
   * Inicializa el canvas con los spawns asignados por el servidor.
   * P1 siempre amarillo (#f1c40f), P2 siempre rojo (#c0392b).
   */
  initMultiplayer(spawns) {
    const md      = this._matchData;
    this._map     = new Map(md.map);
    this._player  = new Tank(spawns[1].col, spawns[1].row, spawns[1].dir, '#f1c40f');
    this._enemy   = new Tank(spawns[2].col, spawns[2].row, spawns[2].dir, '#c0392b');
    this._bullets = [];
    this._state   = STATE.RUNNING;
  }

  /**
   * Renderiza un paso enviado por el servidor y llama onDone cuando termina.
   * @param {string|null} p1Action — acción de P1 (null si lista agotada)
   * @param {string|null} p2Action — acción de P2
   * @param {boolean}     fast     — modo acelerado
   * @param {Function}    onDone  — callback al terminar (emitir step_ack)
   */
  executeServerStep(p1Action, p2Action, fast, onDone) {
    if (this._state !== STATE.RUNNING) { onDone?.(); return; }

    const pAlive = this._player?.alive;
    const eAlive = this._enemy?.alive;

    // Movimientos y rotaciones simultáneos
    if (p1Action && p1Action !== 'disparar' && pAlive) this._player.executeAction(p1Action, this._map);
    if (p2Action && p2Action !== 'disparar' && eAlive) this._enemy.executeAction(p2Action, this._map);

    // Disparos concurrentes
    const shots = [];
    if (p1Action === 'disparar' && pAlive) shots.push({ from: this._player, target: this._enemy, slot: 0 });
    if (p2Action === 'disparar' && eAlive) shots.push({ from: this._enemy,  target: this._player, slot: 1 });

    const postDelay = fast ? 30 : 300;
    this._fireConcurrent(shots, () => setTimeout(() => onDone?.(), postDelay));
  }

  /** Congela el juego al final de la partida multijugador (el modal lo muestra main.js). */
  freezeMultiplayer() {
    clearTimeout(this._stepTimer);
    // Mantener STATE.RUNNING para que los tanques queden visibles en el canvas
  }
}
