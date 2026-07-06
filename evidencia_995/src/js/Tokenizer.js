/**
 * Tokenizer.js — Lexer para el mini-lenguaje del tanque.
 *
 * Convierte el string de código en un array de Token.
 * Token types:
 *   COMMAND  — avanzar | girar_izquierda | girar_derecha | disparar
 *   KEYWORD  — while | if | else | true | false
 *   SENSOR   — frente_bloqueado
 *   LPAREN   — (
 *   RPAREN   — )
 *   LBRACE   — {
 *   RBRACE   — }
 *   EOF
 */

export class ParseError extends Error {
  /**
   * @param {string} message — descripción del error
   * @param {number} line    — línea donde ocurrió (1-based)
   */
  constructor(message, line = null) {
    super(line !== null ? `Línea ${line}: ${message}` : message);
    this.line = line;
  }
}

// ─── Token types ─────────────────────────────────────────────────────────────
export const TT = Object.freeze({
  COMMAND : 'COMMAND',
  KEYWORD : 'KEYWORD',
  SENSOR  : 'SENSOR',
  LPAREN  : 'LPAREN',
  RPAREN  : 'RPAREN',
  LBRACE  : 'LBRACE',
  RBRACE  : 'RBRACE',
  EOF     : 'EOF',
});

export class Token {
  constructor(type, value, line) {
    this.type  = type;
    this.value = value;
    this.line  = line;
  }
  toString() { return `Token(${this.type}, "${this.value}", L${this.line})`; }
}

// ─── Vocabulario ──────────────────────────────────────────────────────────────
const COMMANDS = new Set(['avanzar', 'girar_izquierda', 'girar_derecha', 'disparar']);
const KEYWORDS = new Set(['while', 'if', 'else', 'true', 'false']);
const SENSORS  = new Set(['frente_bloqueado']);

// ─── Tokenizer ────────────────────────────────────────────────────────────────
export class Tokenizer {
  /**
   * @param {string} source — código fuente del jugador
   */
  constructor(source) {
    this._src  = source;
    this._pos  = 0;
    this._line = 1;
  }

  /** Retorna un array de Token (incluyendo EOF al final). */
  tokenize() {
    const tokens = [];
    while (this._pos < this._src.length) {
      this._skipWhitespaceAndComments();
      if (this._pos >= this._src.length) break;
      tokens.push(this._nextToken());
    }
    tokens.push(new Token(TT.EOF, '', this._line));
    return tokens;
  }

  // ─── Privados ─────────────────────────────────────────────────────────────

  _skipWhitespaceAndComments() {
    while (this._pos < this._src.length) {
      const ch = this._src[this._pos];

      if (ch === ' ' || ch === '\t' || ch === '\r') {
        this._pos++;
      } else if (ch === '\n') {
        this._pos++;
        this._line++;
      } else if (ch === '/' && this._src[this._pos + 1] === '/') {
        // Comentario de línea: ignorar hasta fin de línea
        while (this._pos < this._src.length && this._src[this._pos] !== '\n') {
          this._pos++;
        }
      } else {
        break;
      }
    }
  }

  _nextToken() {
    const ch   = this._src[this._pos];
    const line = this._line;

    // Puntuación
    switch (ch) {
      case '(': this._pos++; return new Token(TT.LPAREN, '(', line);
      case ')': this._pos++; return new Token(TT.RPAREN, ')', line);
      case '{': this._pos++; return new Token(TT.LBRACE, '{', line);
      case '}': this._pos++; return new Token(TT.RBRACE, '}', line);
    }

    // Identificador / keyword / sensor
    if (/[a-zA-Z_]/.test(ch)) {
      return this._readWord(line);
    }

    // Carácter no reconocido
    this._pos++;
    throw new ParseError(`Carácter inesperado: '${ch}'`, line);
  }

  _readWord(line) {
    let word = '';
    while (this._pos < this._src.length && /[a-zA-Z0-9_]/.test(this._src[this._pos])) {
      word += this._src[this._pos++];
    }

    if (COMMANDS.has(word)) return new Token(TT.COMMAND, word, line);
    if (KEYWORDS.has(word)) return new Token(TT.KEYWORD, word, line);
    if (SENSORS.has(word))  return new Token(TT.SENSOR,  word, line);

    throw new ParseError(`Identificador desconocido: '${word}'`, line);
  }
}
