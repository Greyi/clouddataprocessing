import { randomUUID } from 'crypto';
import { Tokenizer, ParseError } from './engine/Tokenizer.js';
import { Parser }                from './engine/Parser.js';
import { Interpreter }           from './engine/Interpreter.js';
import { ServerMap }             from './engine/ServerMap.js';

const INNER     = [1, 2, 3, 4, 5, 6, 7, 8];
const DIRS      = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
const MAX_STEPS = 100;
const DIR_VEC   = { UP:{dx:0,dy:-1}, DOWN:{dx:0,dy:1}, LEFT:{dx:-1,dy:0}, RIGHT:{dx:1,dy:0} };
const DIR_ORD   = ['UP', 'RIGHT', 'DOWN', 'LEFT'];

export class GameRoom {
  constructor(io) {
    this.id      = randomUUID().slice(0, 8);
    this.io      = io;
    this.players = [];
    this.state   = 'waiting';
    this.codes   = {};
    this.actions = {};
    this.spawns  = {};
    this.tankState      = {};
    this.step           = 0;
    this.acks           = new Set();
    this.fast           = false;
    this.playAgainVotes = new Set();
    this._stepTimeout   = null;
    this.onEnd          = null;
  }

  get waiting() {
    return this.state === 'waiting' && this.players.length < 2;
  }

  addPlayer(socket) {
    const playerNum = this.players.length + 1;
    this.players.push(socket);
    socket.join(this.id);
    socket.data.room      = this.id;
    socket.data.playerNum = playerNum;

    socket.emit('joined_room', { roomId: this.id, playerNum, waiting: this.players.length < 2 });
    console.log(`[${this.id}] Jugador ${playerNum} conectado`);

    if (this.players.length === 2) {
      this.state = 'collecting_codes';
      this.io.to(this.id).emit('room_ready', { roomId: this.id });
    }

    socket.on('submit_code',  ({ code }) => this._receiveCode(playerNum, code));
    socket.on('step_ack',     ({ step }) => this._receiveAck(playerNum, step));
    socket.on('speed_toggle', ()         => this._toggleSpeed());
    socket.on('play_again',   ()         => this._votePlayAgain(playerNum));
    socket.on('leave_match',  ()         => this._handleLeave(socket));
    socket.on('disconnect',   ()         => this._handleDisconnect(socket));
  }

  _randomSpawn(exclude = null) {
    let col, row;
    do {
      col = INNER[Math.floor(Math.random() * INNER.length)];
      row = INNER[Math.floor(Math.random() * INNER.length)];
    } while (exclude && col === exclude.col && row === exclude.row);
    return { col, row, dir: DIRS[Math.floor(Math.random() * DIRS.length)] };
  }

  _receiveCode(playerNum, code) {
    if (this.state !== 'collecting_codes') return;
    try {
      const tokens = new Tokenizer(code).tokenize();
      new Parser(tokens).parse();
    } catch (e) {
      const s = this._socketOf(playerNum);
      if (s) s.emit('code_error', { message: e.message });
      return;
    }
    this.codes[playerNum] = { code };
    const s = this._socketOf(playerNum);
    if (s) s.emit('code_received', {});
    console.log(`[${this.id}] J${playerNum} envio codigo`);
    if (this.codes[1] && this.codes[2]) this._startGame();
  }

  _startGame() {
    const p1Spawn = this._randomSpawn();
    const p2Spawn = this._randomSpawn(p1Spawn);
    this.spawns = { 1: p1Spawn, 2: p2Spawn };
    const map   = new ServerMap();

    this.actions[1] = this._interpret(1, map).slice(0, MAX_STEPS);
    this.actions[2] = this._interpret(2, map).slice(0, MAX_STEPS);

    const totalSteps = Math.max(this.actions[1].length, this.actions[2].length);
    this.tankState   = {
      1: { alive: true, ...p1Spawn },
      2: { alive: true, ...p2Spawn },
    };
    this.step = 0;
    this.acks.clear();
    this.fast  = false;
    this.state = 'running';

    console.log(`[${this.id}] Partida iniciada — ${totalSteps} pasos`);
    this.io.to(this.id).emit('game_start', { spawns: { 1: p1Spawn, 2: p2Spawn }, totalSteps, maxSteps: MAX_STEPS });
    setTimeout(() => this._sendStep(), 1200);
  }

  _interpret(playerNum, map) {
    const my    = this.spawns[playerNum];
    const their = this.spawns[playerNum === 1 ? 2 : 1];
    try {
      const tokens = new Tokenizer(this.codes[playerNum].code).tokenize();
      const ast    = new Parser(tokens).parse();
      return new Interpreter(ast, my, map, [{ alive: true, col: their.col, row: their.row }]).interpret();
    } catch (e) {
      console.warn(`[${this.id}] Error interpretando J${playerNum}:`, e.message);
      return [];
    }
  }

  _sendStep() {
    if (this.state !== 'running') return;
    const act1 = this.actions[1][this.step] ?? null;
    const act2 = this.actions[2][this.step] ?? null;
    if (act1 === null && act2 === null) { this._endGame('draw'); return; }
    this.acks.clear();
    this.io.to(this.id).emit('step_start', { step: this.step, actions: { 1: act1, 2: act2 }, fast: this.fast });
    this._stepTimeout = setTimeout(() => {
      if (this.state !== 'running') return;
      const missing = [1, 2].filter(p => !this.acks.has(p));
      this._endGame(missing.length === 1 ? `p${missing[0] === 1 ? 2 : 1}` : 'draw', 'timeout');
    }, 15000);
  }

  _receiveAck(playerNum, step) {
    if (this.state !== 'running' || step !== this.step) return;
    this.acks.add(playerNum);
    if (this.acks.size < 2) return;
    clearTimeout(this._stepTimeout);
    this._applyStep();
    const p1d = !this.tankState[1].alive;
    const p2d = !this.tankState[2].alive;
    if (p1d && p2d) { this._endGame('draw'); return; }
    if (p2d)        { this._endGame('p1');   return; }
    if (p1d)        { this._endGame('p2');   return; }
    this.step++;
    if (this.step >= MAX_STEPS) { this._endGame('draw'); return; }
    if (this.step >= this.actions[1].length && this.step >= this.actions[2].length) { this._endGame('draw'); return; }
    this._sendStep();
  }

  _applyStep() {
    const map  = new ServerMap();
    const act1 = this.actions[1][this.step] ?? null;
    const act2 = this.actions[2][this.step] ?? null;
    const t1   = this.tankState[1];
    const t2   = this.tankState[2];

    const move = (tank, action) => {
      if (!tank.alive || !action || action === 'disparar') return;
      if (action === 'avanzar') {
        const { dx, dy } = DIR_VEC[tank.dir];
        const nc = tank.col + dx, nr = tank.row + dy;
        if (!map.isSolid(nc, nr)) { tank.col = nc; tank.row = nr; }
      } else if (action === 'girar_izquierda') {
        const i = DIR_ORD.indexOf(tank.dir); tank.dir = DIR_ORD[(i - 1 + 4) % 4];
      } else if (action === 'girar_derecha') {
        const i = DIR_ORD.indexOf(tank.dir); tank.dir = DIR_ORD[(i + 1) % 4];
      }
    };

    const shoot = (shooter, target, action) => {
      if (!shooter.alive || action !== 'disparar') return;
      const { dx, dy } = DIR_VEC[shooter.dir];
      let c = shooter.col + dx, r = shooter.row + dy;
      while (!map.isSolid(c, r)) {
        if (target.alive && c === target.col && r === target.row) { target.alive = false; return; }
        c += dx; r += dy;
      }
    };

    move(t1, act1); move(t2, act2);
    shoot(t1, t2, act1); shoot(t2, t1, act2);
  }

  _endGame(result, reason = null) {
    this.state = 'finished';
    clearTimeout(this._stepTimeout);
    this.playAgainVotes.clear();
    console.log(`[${this.id}] Fin: ${result}${reason ? ' (' + reason + ')' : ''}`);
    this.io.to(this.id).emit('game_over', { result });
  }

  _toggleSpeed() {
    this.fast = !this.fast;
    this.io.to(this.id).emit('speed_changed', { fast: this.fast });
  }

  _votePlayAgain(playerNum) {
    if (this.state !== 'finished') return;
    this.playAgainVotes.add(playerNum);
    if (this.playAgainVotes.size === 2) {
      this.codes = {}; this.actions = {}; this.spawns = {}; this.tankState = {};
      this.step = 0; this.fast = false; this.acks.clear(); this.playAgainVotes.clear();
      this.state = 'collecting_codes';
      this.io.to(this.id).emit('match_reset', {});
      console.log(`[${this.id}] Revancha — esperando codigos`);
    }
  }

  _handleLeave(socket) {
    if (this.state !== 'finished') {
      this.state = 'finished';
      clearTimeout(this._stepTimeout);
      this.io.to(this.id).emit('player_left', { playerNum: socket.data.playerNum });
    }
    socket.leave(this.id);
    if (this.onEnd) this.onEnd();
  }

  _handleDisconnect(socket) {
    if (this.state === 'finished' || this.state === 'waiting') { if (this.onEnd) this.onEnd(); return; }
    this.state = 'finished';
    clearTimeout(this._stepTimeout);
    this.io.to(this.id).emit('player_left', { playerNum: socket.data.playerNum });
    if (this.onEnd) this.onEnd();
  }

  _socketOf(playerNum) {
    return this.players.find(s => s.data.playerNum === playerNum) ?? null;
  }
}
