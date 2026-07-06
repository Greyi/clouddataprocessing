/**
 * AudioManager — síntesis procedural de efectos de sonido.
 *
 * Usa únicamente Web Audio API (sin archivos externos) para que funcione
 * perfectamente dentro del contenedor Docker con Nginx estático.
 *
 * Uso:
 *   import { audio } from './AudioManager.js';
 *   audio.playShoot('player');
 *   audio.playExplosion();
 *   audio.setEngineRunning(true);
 */

class AudioManager {
  constructor() {
    this._ctx         = null;
    this._masterGain  = null;
    this._engineNode  = null;
    this._engineGain  = null;
    this._engineOn    = false;
    this._muted       = false;
    this._initialized = false;
  }

  // ─── Inicialización lazy (requiere gesto del usuario) ─────────────────────

  _init() {
    if (this._initialized) return;
    try {
      this._ctx = new (window.AudioContext || window.webkitAudioContext)();
      this._masterGain = this._ctx.createGain();
      this._masterGain.gain.value = 0.35;
      this._masterGain.connect(this._ctx.destination);
      this._initialized = true;
    } catch (e) {
      // AudioContext no disponible — silencio total
    }
  }

  _ready() {
    if (!this._initialized) return false;
    if (this._ctx.state === 'suspended') this._ctx.resume();
    return !this._muted;
  }

  // ─── API pública ──────────────────────────────────────────────────────────

  toggleMute() {
    this._muted = !this._muted;
    if (this._masterGain) {
      this._masterGain.gain.setTargetAtTime(
        this._muted ? 0 : 0.35,
        this._ctx.currentTime,
        0.05
      );
    }
    return this._muted;
  }

  // ─── Disparo ──────────────────────────────────────────────────────────────

  /**
   * @param {'player'|'enemy'} owner
   */
  playShoot(owner = 'player') {
    this._init();
    if (!this._ready()) return;
    const now = this._ctx.currentTime;
    const osc = this._ctx.createOscillator();
    const env = this._ctx.createGain();
    osc.connect(env);
    env.connect(this._masterGain);

    if (owner === 'player') {
      // Clic corto agudo
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.06);
      env.gain.setValueAtTime(0.4, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.09);
    } else {
      // Disparo enemigo: tono más bajo y suave
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.07);
      env.gain.setValueAtTime(0.25, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.1);
    }
  }

  // ─── Explosión ────────────────────────────────────────────────────────────

  /**
   * @param {'small'|'big'} size — 'small' para bala, 'big' para tanque
   */
  playExplosion(size = 'small') {
    this._init();
    if (!this._ready()) return;
    const now      = this._ctx.currentTime;
    const duration = size === 'big' ? 0.6 : 0.25;
    const volume   = size === 'big' ? 0.6  : 0.35;

    // Ruido blanco
    const bufLen = Math.ceil(this._ctx.sampleRate * duration);
    const buf    = this._ctx.createBuffer(1, bufLen, this._ctx.sampleRate);
    const data   = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

    const src  = this._ctx.createBufferSource();
    const env  = this._ctx.createGain();
    const filt = this._ctx.createBiquadFilter();

    src.buffer = buf;
    filt.type  = 'lowpass';
    filt.frequency.setValueAtTime(size === 'big' ? 800 : 1200, now);
    filt.frequency.exponentialRampToValueAtTime(50, now + duration);

    src.connect(filt);
    filt.connect(env);
    env.connect(this._masterGain);

    env.gain.setValueAtTime(volume, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.start(now);
    src.stop(now + duration + 0.01);
  }

  // ─── Motor del tanque (zumbido mientras se mueve) ─────────────────────────

  setEngineRunning(running) {
    this._init();
    if (!this._initialized) return;
    if (running === this._engineOn) return;
    this._engineOn = running;

    if (running) {
      const now = this._ctx.currentTime;
      this._engineNode = this._ctx.createOscillator();
      this._engineGain = this._ctx.createGain();
      this._engineNode.type = 'sawtooth';
      this._engineNode.frequency.value = 55;
      this._engineGain.gain.setValueAtTime(0, now);
      this._engineGain.gain.linearRampToValueAtTime(0.06, now + 0.1);
      this._engineNode.connect(this._engineGain);
      this._engineGain.connect(this._masterGain);
      this._engineNode.start(now);
    } else if (this._engineNode) {
      const now = this._ctx.currentTime;
      this._engineGain.gain.setTargetAtTime(0, now, 0.05);
      this._engineNode.stop(now + 0.3);
      this._engineNode = null;
      this._engineGain = null;
    }
  }

  // ─── Melodías de estado ───────────────────────────────────────────────────

  playGameOver() {
    this._init();
    if (!this._ready()) return;
    // Descenso cromático triste
    const notes = [330, 277, 247, 185];
    notes.forEach((freq, i) => {
      const t   = this._ctx.currentTime + i * 0.22;
      const osc = this._ctx.createOscillator();
      const env = this._ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0.3, t);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(env);
      env.connect(this._masterGain);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  playVictory() {
    this._init();
    if (!this._ready()) return;
    // Fanfarria ascendente
    const notes = [262, 330, 392, 523, 659, 784];
    notes.forEach((freq, i) => {
      const t   = this._ctx.currentTime + i * 0.14;
      const osc = this._ctx.createOscillator();
      const env = this._ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      env.gain.setValueAtTime(i < 5 ? 0.25 : 0.4, t);
      env.gain.exponentialRampToValueAtTime(0.001, t + (i < 5 ? 0.18 : 0.5));
      osc.connect(env);
      env.connect(this._masterGain);
      osc.start(t);
      osc.stop(t + (i < 5 ? 0.2 : 0.55));
    });
  }

  playBrickDestroy() {
    this._init();
    if (!this._ready()) return;
    const now = this._ctx.currentTime;
    const osc = this._ctx.createOscillator();
    const env = this._ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.12);
    env.gain.setValueAtTime(0.2, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(env);
    env.connect(this._masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }
}

// Singleton exportado
export const audio = new AudioManager();
