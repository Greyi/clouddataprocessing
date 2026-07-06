/**
 * Editor — panel izquierdo (UI pura).
 *
 * Fase 5:
 *  - Syntax highlighting con la técnica del espejo (highlight div + textarea)
 *  - setHint(text) muestra la pista del nivel
 *  - setProgress(ratio 0-1) anima la barra de progreso
 */
export class Editor {
  constructor(textarea, btnPlay, btnReset, statusBar) {
    this._textarea  = textarea;
    this._btnPlay   = btnPlay;
    this._btnReset  = btnReset;
    this._statusBar = statusBar;
    this._statusDot = statusBar.querySelector('.status-dot');
    this._statusTxt = document.getElementById('status-text');

    this._hintEl    = document.getElementById('level-hint');
    this._progressEl= document.getElementById('progress-fill');

    // Sintaxis coloreada
    this._hlDiv = document.getElementById('code-highlight');
    if (this._hlDiv) {
      this._textarea.addEventListener('input',  () => this._syncHL());
      this._textarea.addEventListener('scroll', () => this._syncScroll());
    }
  }

  // ─── Código ───────────────────────────────────────────────────────────────

  getCode() { return this._textarea.value; }

  setCode(code) {
    this._textarea.value = code;
    this._syncHL();
  }

  // ─── Highlight ────────────────────────────────────────────────────────────

  _syncHL() {
    if (!this._hlDiv) return;
    this._hlDiv.innerHTML = this._highlight(this._textarea.value);
    this._syncScroll();
  }

  _syncScroll() {
    if (!this._hlDiv) return;
    this._hlDiv.scrollTop  = this._textarea.scrollTop;
    this._hlDiv.scrollLeft = this._textarea.scrollLeft;
  }

  _esc(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  _highlight(code) {
    const lines = code.split('\n');
    const result = lines.map(line => {
      const ci  = line.indexOf('//');
      const src = ci >= 0 ? line.slice(0, ci) : line;
      const cmt = ci >= 0 ? line.slice(ci)    : '';

      let h = this._esc(src)
        // Palabras clave de control
        .replace(/\b(while|if|else|true|false)\b/g, '<span class="hl-kw">$1</span>')
        // Sensor
        .replace(/\b(frente_bloqueado)\b/g, '<span class="hl-sensor">$1</span>')
        // Comandos
        .replace(/\b(avanzar|girar_izquierda|girar_derecha|disparar)\b/g,
                 '<span class="hl-cmd">$1</span>')
        // Signos de puntuación
        .replace(/([{}()])/g, '<span class="hl-brace">$1</span>');

      if (cmt) h += `<span class="hl-comment">${this._esc(cmt)}</span>`;
      return h;
    });

    // Trailing newline para que el div tenga la misma altura que el textarea
    return result.join('\n') + '\n';
  }

  // ─── Estado ───────────────────────────────────────────────────────────────

  setStatus(text, type = 'idle') {
    if (this._statusTxt) this._statusTxt.textContent = text;
    if (this._statusDot) this._statusDot.className   = 'status-dot ' + type;
  }

  setHint(text) {
    if (this._hintEl) {
      this._hintEl.textContent = text;
      this._hintEl.style.display = text ? 'block' : 'none';
    }
  }

  setProgress(ratio) {
    if (this._progressEl) {
      this._progressEl.style.width = `${Math.min(1, ratio) * 100}%`;
    }
  }

  setPlaying(isPlaying) {
    this._btnPlay.disabled  = isPlaying;
    this._btnReset.disabled = false;
    this._textarea.readOnly = isPlaying;
    if (!isPlaying) this.setProgress(0);
  }

  // ─── Eventos ──────────────────────────────────────────────────────────────

  bindPlay(fn)  { this._btnPlay.addEventListener('click', fn); }
  bindReset(fn) { this._btnReset.addEventListener('click', fn); }
}
