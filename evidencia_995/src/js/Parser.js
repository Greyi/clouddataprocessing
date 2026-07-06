/**
 * Parser.js — Analizador sintáctico (recursive descent).
 *
 * Recibe los tokens del Tokenizer y construye un AST:
 *
 *   ProgramNode  { type:'program', body:Statement[] }
 *   CommandNode  { type:'command', name:string, line:number }
 *   WhileNode    { type:'while',  condition:CondNode, body:Statement[], line:number }
 *   IfNode       { type:'if', condition:CondNode, then:Statement[], else:Statement[]|null, line:number }
 *   CondNode     { type:'condition', value:'frente_bloqueado'|'true'|'false' }
 *
 * Gramática:
 *   program    → statement* EOF
 *   statement  → command | while_stmt | if_stmt
 *   command    → COMMAND
 *   while_stmt → 'while' '(' condition ')' '{' statement* '}'
 *   if_stmt    → 'if' '(' condition ')' '{' statement* '}'
 *                  ( 'else' '{' statement* '}' )?
 *   condition  → SENSOR | 'true' | 'false'
 */

import { TT, ParseError } from './Tokenizer.js';

export class Parser {
  /**
   * @param {import('./Tokenizer.js').Token[]} tokens
   */
  constructor(tokens) {
    this._tokens = tokens;
    this._pos    = 0;
  }

  // ─── Punto de entrada ─────────────────────────────────────────────────────

  parse() {
    const body = this._parseStatements();
    this._expect(TT.EOF, 'final del programa');
    return { type: 'program', body };
  }

  // ─── Reglas ────────────────────────────────────────────────────────────────

  _parseStatements(stopType = TT.EOF) {
    const stmts = [];
    while (!this._check(TT.EOF) && !this._check(stopType)) {
      stmts.push(this._parseStatement());
    }
    return stmts;
  }

  _parseStatement() {
    const tok = this._peek();

    if (tok.type === TT.COMMAND) {
      this._advance();
      return { type: 'command', name: tok.value, line: tok.line };
    }

    if (tok.type === TT.KEYWORD) {
      if (tok.value === 'while') return this._parseWhile();
      if (tok.value === 'if')    return this._parseIf();

      // 'else' fuera de if
      if (tok.value === 'else') {
        throw new ParseError("'else' sin 'if' correspondiente", tok.line);
      }
    }

    // Token inesperado
    throw new ParseError(
      `Se esperaba un comando (avanzar, disparar…) o 'while'/'if', pero se encontró: '${tok.value}'`,
      tok.line,
    );
  }

  _parseWhile() {
    const line = this._peek().line;
    this._expectKeyword('while');
    this._expect(TT.LPAREN, "'('");
    const condition = this._parseCondition();
    this._expect(TT.RPAREN, "')'");
    this._expect(TT.LBRACE, "'{'");
    const body = this._parseStatements(TT.RBRACE);
    this._expect(TT.RBRACE, "'}'");
    return { type: 'while', condition, body, line };
  }

  _parseIf() {
    const line = this._peek().line;
    this._expectKeyword('if');
    this._expect(TT.LPAREN, "'('");
    const condition = this._parseCondition();
    this._expect(TT.RPAREN, "')'");
    this._expect(TT.LBRACE, "'{'");
    const thenBody = this._parseStatements(TT.RBRACE);
    this._expect(TT.RBRACE, "'}'");

    let elseBody = null;
    if (this._checkKeyword('else')) {
      this._advance();                         // consume 'else'
      this._expect(TT.LBRACE, "'{' después de else");
      elseBody = this._parseStatements(TT.RBRACE);
      this._expect(TT.RBRACE, "'}'");
    }

    return { type: 'if', condition, then: thenBody, else: elseBody, line };
  }

  _parseCondition() {
    const tok = this._peek();

    // frente_bloqueado
    if (tok.type === TT.SENSOR) {
      this._advance();
      return { type: 'condition', value: tok.value };
    }

    // true / false
    if (tok.type === TT.KEYWORD && (tok.value === 'true' || tok.value === 'false')) {
      this._advance();
      return { type: 'condition', value: tok.value };
    }

    throw new ParseError(
      `Se esperaba una condición: 'frente_bloqueado', 'true' o 'false', pero se encontró: '${tok.value}'`,
      tok.line,
    );
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  _peek()    { return this._tokens[this._pos]; }
  _advance() { const t = this._tokens[this._pos]; if (t.type !== TT.EOF) this._pos++; return t; }

  _check(type)          { return this._peek().type  === type; }
  _checkKeyword(value)  { return this._check(TT.KEYWORD) && this._peek().value === value; }

  _expect(type, humanLabel = type) {
    const tok = this._peek();
    if (tok.type !== type) {
      throw new ParseError(
        `Se esperaba ${humanLabel}, pero se encontró: '${tok.value || tok.type}'`,
        tok.line,
      );
    }
    return this._advance();
  }

  _expectKeyword(value) {
    const tok = this._peek();
    if (tok.type !== TT.KEYWORD || tok.value !== value) {
      throw new ParseError(`Se esperaba '${value}'`, tok.line);
    }
    return this._advance();
  }
}
