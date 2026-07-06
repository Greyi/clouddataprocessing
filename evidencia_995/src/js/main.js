import { CANVAS_W, CANVAS_H } from './constants.js';
import { Editor }             from './Editor.js';
import { Game }               from './Game.js';
import { MATCH }              from './levels.js';

// ── Canvas ────────────────────────────────────────────────────────────────────
const canvas  = document.getElementById('game-canvas');
canvas.width  = CANVAS_W;
canvas.height = CANVAS_H;

// ── Editor ────────────────────────────────────────────────────────────────────
const editor = new Editor(
  document.getElementById('code-input'),
  document.getElementById('btn-play'),
  document.getElementById('btn-reset'),
  document.getElementById('status-bar')
);

// ── Juego ─────────────────────────────────────────────────────────────────────
const game = new Game(canvas, editor);
game.loadMatch(MATCH);

// ── Referencias UI ────────────────────────────────────────────────────────────
const lobbyOverlay  = document.getElementById('lobby-overlay');
const lobbyStatus   = document.getElementById('lobby-status');
const lobbySpinner  = document.getElementById('lobby-spinner');
const lobbyPlayer   = document.getElementById('lobby-player');
const btnSpeed      = document.getElementById('btn-speed');
const endModal      = document.getElementById('end-modal');
const endResultEl   = document.getElementById('end-result');
const endSubEl      = document.getElementById('end-sub');
const btnPlayAgain  = document.getElementById('btn-play-again');
const btnLeave      = document.getElementById('btn-leave');
const endWaiting    = document.getElementById('end-waiting');
const stepCounter   = document.getElementById('step-counter');
const stepInfo      = document.querySelector('.step-info');

// ── Estado del modo ───────────────────────────────────────────────────────────
let myPlayerNum = null;
let inRoom      = false;
let gameActive  = false;
let myVoted     = false;

// ── Helpers de UI ──────────────────────────────────────────────────────────────
function setLobby(msg, hideSpinner = false) {
  if (lobbyStatus)  lobbyStatus.textContent = msg;
  if (lobbySpinner) lobbySpinner.classList.toggle('hidden', hideSpinner);
}
function hideLobby()  { lobbyOverlay?.classList.add('hidden'); }
function showLobby()  { lobbyOverlay?.classList.remove('hidden'); }
function showEndModal(result) {
  const isP1Win = result === 'p1';
  const isP2Win = result === 'p2';
  const iWin    = (isP1Win && myPlayerNum === 1) || (isP2Win && myPlayerNum === 2);
  const isDraw  = result === 'draw';

  endResultEl.textContent = isDraw ? 'EMPATE' : iWin ? '¡VICTORIA!' : '¡DERROTA!';
  endResultEl.className   = 'end-result ' + (isDraw ? 'draw' : iWin ? 'win' : 'lose');
  endSubEl.textContent    = isDraw
    ? 'Ningún tanque fue destruido en 100 pasos.'
    : iWin
      ? 'Eliminaste al rival.'
      : 'Tu tanque fue destruido.';
  endWaiting.style.display = 'none';
  btnPlayAgain.disabled    = false;
  btnPlayAgain.textContent = '▶ Jugar de nuevo';
  myVoted = false;
  endModal?.classList.remove('hidden');
}
function hideEndModal() { endModal?.classList.add('hidden'); }

function updateStepLabels() {
  if (!stepInfo) return;
  if (myPlayerNum === 1) {
    stepInfo.innerHTML =
      '<span style="color:#f1c40f">■ TÚ (J1)</span>' +
      '&nbsp;&nbsp;<span style="color:#c0392b">■ RIVAL (J2)</span>' +
      '&nbsp;&nbsp;<span id="step-counter" style="color:#8b949e"></span>';
  } else if (myPlayerNum === 2) {
    stepInfo.innerHTML =
      '<span style="color:#f1c40f">■ RIVAL (J1)</span>' +
      '&nbsp;&nbsp;<span style="color:#c0392b">■ TÚ (J2)</span>' +
      '&nbsp;&nbsp;<span id="step-counter" style="color:#8b949e"></span>';
  }
}

// ── Botones (modo local por defecto) ──────────────────────────────────────────
editor.bindPlay(() => {
  if (inRoom && !gameActive) {
    // Modo multijugador: enviar código al servidor
    const code = editor.getCode().trim();
    if (!code) { editor.setStatus('El editor está vacío.', 'error'); return; }
    socket?.emit('submit_code', { code });
    editor.setPlaying(true);
    editor.setStatus('Código enviado — esperando al rival…', 'running');
  } else if (!inRoom) {
    // Modo local
    game.play();
  }
});

editor.bindReset(() => {
  if (!inRoom) {
    game.reset();
    editor.setStatus('Listo', 'idle');
    editor.setPlaying(false);
  } else if (!gameActive) {
    // Permitir reescribir el código
    editor.setPlaying(false);
    editor.setStatus('Modifica tu código y pulsa Ejecutar', 'idle');
  }
});

btnSpeed?.addEventListener('click', () => {
  if (inRoom) socket?.emit('speed_toggle');
});

btnPlayAgain?.addEventListener('click', () => {
  if (myVoted) return;
  myVoted = true;
  socket?.emit('play_again');
  btnPlayAgain.disabled    = true;
  btnPlayAgain.textContent = 'Esperando al rival…';
  endWaiting.style.display = 'block';
});

btnLeave?.addEventListener('click', () => {
  socket?.emit('leave_match');
  // Recargar para volver al emparejamiento limpiamente
  setTimeout(() => window.location.reload(), 200);
});

// ── Socket.io ─────────────────────────────────────────────────────────────────
let socket = null;

if (typeof io !== 'undefined') {
  socket = io({ transports: ['websocket', 'polling'] });

  socket.on('connect', () => {
    setLobby('Buscando rival…');
    socket.emit('join_room');
  });

  socket.on('connect_error', () => {
    setLobby('Sin conexión al servidor. Modo local activo.', true);
    setTimeout(hideLobby, 2000);
  });

  socket.on('disconnect', () => {
    if (gameActive || inRoom) {
      setLobby('Desconectado del servidor.', true);
      showLobby();
    }
    inRoom = false; gameActive = false;
  });

  socket.on('joined_room', ({ roomId, playerNum, waiting }) => {
    myPlayerNum = playerNum;
    lobbyPlayer.textContent   = `Jugador ${playerNum}`;
    lobbyPlayer.className     = `lobby-player p${playerNum}`;
    lobbyPlayer.style.display = 'block';
    setLobby(waiting ? `Sala ${roomId} — Esperando al rival…` : `Sala ${roomId} — Listo`);
  });

  socket.on('room_ready', ({ roomId }) => {
    setLobby('¡Rival encontrado! Preparando arena…', true);
    setTimeout(() => {
      hideLobby();
      inRoom = true;
      if (btnSpeed) btnSpeed.style.display = 'inline-flex';
      updateStepLabels();
      editor.setStatus('Rival conectado — escribe tu código y pulsa Ejecutar', 'idle');
    }, 1400);
  });

  socket.on('code_received', () => {
    editor.setStatus('Código enviado — esperando al rival…', 'running');
  });

  socket.on('code_error', ({ message }) => {
    editor.setStatus(message, 'error');
    editor.setPlaying(false);
  });

  socket.on('game_start', ({ spawns, totalSteps, maxSteps }) => {
    gameActive = true;
    game.initMultiplayer(spawns);
    editor.setStatus(`Ejecutando — máx. ${maxSteps} pasos`, 'running');
  });

  socket.on('step_start', ({ step, actions, fast }) => {
    if (!gameActive) return;
    // Actualizar contador de paso
    const sc = document.getElementById('step-counter');
    if (sc) sc.textContent = `Paso ${step + 1}`;

    game.executeServerStep(
      actions[1], actions[2], fast,
      () => socket.emit('step_ack', { step })
    );
  });

  socket.on('speed_changed', ({ fast }) => {
    if (btnSpeed) btnSpeed.textContent = fast ? '⏸ Normal' : '⏩ Acelerar x10';
  });

  socket.on('game_over', ({ result }) => {
    gameActive = false;
    game.freezeMultiplayer();
    showEndModal(result);
    editor.setPlaying(false);
  });

  socket.on('match_reset', () => {
    hideEndModal();
    inRoom      = true;
    gameActive  = false;
    myVoted     = false;
    if (btnSpeed) { btnSpeed.textContent = '⏩ Acelerar x10'; }
    game.reset();
    editor.setPlaying(false);
    editor.setStatus('Nueva ronda — escribe tu código y pulsa Ejecutar', 'idle');
    updateStepLabels();
  });

  socket.on('player_left', ({ playerNum }) => {
    gameActive = false;
    inRoom     = false;
    game.freezeMultiplayer();
    // Mostrar mensaje de desconexión en el modal de fin
    if (endModal) {
      endResultEl.textContent = 'RIVAL DESCONECTADO';
      endResultEl.className   = 'end-result draw';
      endSubEl.textContent    = `El jugador ${playerNum} abandonó la partida.`;
      endWaiting.style.display = 'none';
      btnPlayAgain.style.display = 'none';
      endModal.classList.remove('hidden');
    }
  });
} else {
  // Sin servidor — modo local
  setLobby('Modo local (sin servidor). Haz clic para continuar.', true);
  lobbyOverlay?.addEventListener('click', hideLobby, { once: true });
}
