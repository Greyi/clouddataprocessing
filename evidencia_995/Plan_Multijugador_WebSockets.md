# Plan de Acción: Tank 1990 — Multijugador en Tiempo Real (WebSockets)

**Motor actual:** Single-page app estática servida por Nginx. Toda la lógica corre en el cliente.  
**Objetivo:** Servidor Node.js autoritativo + 2 clientes sincronizados via Socket.io en modelo Lockstep.

---

## Visión General de la Nueva Arquitectura

```
┌─────────────────────────────────────────────────────────┐
│                    Docker Compose                        │
│                                                         │
│   ┌──────────────────┐      ┌──────────────────────┐   │
│   │  nginx (puerto   │      │  Node.js Server       │   │
│   │  8080 → :80)     │      │  (puerto 3000)        │   │
│   │                  │      │                       │   │
│   │  Archivos        │      │  • Socket.io          │   │
│   │  estáticos       │      │  • GameRoom           │   │
│   │  (HTML/CSS/JS    │      │  • Tokenizer          │   │
│   │  del cliente)    │      │  • Parser             │   │
│   │                  │      │  • Interpreter        │   │
│   │  proxy /socket.io│ ───► │  • Lockstep engine    │   │
│   └──────────────────┘      └──────────────────────┘   │
│           ▲                          ▲                   │
│           │                          │ WebSocket         │
│      HTTP/JS                         │                   │
│           │                   ┌──────┴──────┐            │
│    ┌──────┴──────┐            │             │            │
│    │  Browser 1  │            │  Browser 2  │            │
│    │  (Jugador 1)│            │  (Jugador 2)│            │
│    └─────────────┘            └─────────────┘            │
└─────────────────────────────────────────────────────────┘
```

**Principios clave:**
- El servidor es la única fuente de verdad del estado del juego.
- Los clientes solo renderizan — no calculan ni validan.
- El Interpreter (Tokenizer → Parser → AST → acciones) se ejecuta en el servidor.
- La sincronización es Lockstep estricto: el servidor envía el Paso N a ambos clientes, espera confirmación (ack) de ambos, y solo entonces emite el Paso N+1.

---

## Fase 1 — Entorno de Red y Servidor Base

**Objetivo:** Node.js + Socket.io corriendo en Docker. Dos clientes pueden conectarse a una sala. No hay juego todavía, solo handshake y emparejamiento.

### 1.1 Estructura de archivos nueva

```
tank_1990/
├── server/                       ← NUEVO
│   ├── package.json
│   ├── server.js                 ← Entry point Node.js + Socket.io
│   └── GameRoom.js               ← Lógica de sala (estado, jugadores)
├── Dockerfile                    ← Sin cambios (nginx cliente)
├── Dockerfile.server             ← NUEVO (Node.js 20 alpine)
├── docker-compose.yml            ← MODIFICADO (añadir servicio server)
└── nginx.conf                    ← MODIFICADO (proxy /socket.io → server:3000)
```

### 1.2 Nuevos archivos

**`server/package.json`**
```json
{
  "name": "tank1990-server",
  "version": "1.0.0",
  "type": "module",
  "main": "server.js",
  "dependencies": {
    "socket.io": "^4.7.5"
  },
  "scripts": {
    "start": "node server.js"
  }
}
```

**`server/server.js`** — Servidor + gestión de salas
```javascript
import { createServer } from 'http';
import { Server }       from 'socket.io';
import { GameRoom }     from './GameRoom.js';

const PORT  = 3000;
const httpServer = createServer();
const io    = new Server(httpServer, {
  cors: { origin: '*' }
});

// roomId → GameRoom
const rooms = new Map();

io.on('connection', socket => {
  console.log(`Jugador conectado: ${socket.id}`);

  // El cliente solicita unirse a una sala pública
  socket.on('join_room', () => {
    // Buscar sala con 1 jugador esperando
    let room = [...rooms.values()].find(r => r.waiting);
    if (!room) {
      room = new GameRoom(io);
      rooms.set(room.id, room);
    }
    room.addPlayer(socket);

    // Limpiar sala terminada
    room.onEnd = () => rooms.delete(room.id);
  });

  socket.on('disconnect', () => {
    console.log(`Jugador desconectado: ${socket.id}`);
  });
});

httpServer.listen(PORT, () => console.log(`Servidor escuchando en :${PORT}`));
```

**`server/GameRoom.js`** — Máquina de estados de la sala
```javascript
import { randomUUID } from 'crypto';

export class GameRoom {
  constructor(io) {
    this.id      = randomUUID().slice(0, 8);
    this.io      = io;
    this.players = [];  // máximo 2 sockets
    this.state   = 'waiting'; // waiting | ready | playing | finished
    this.onEnd   = null;
  }

  get waiting() { return this.state === 'waiting' && this.players.length < 2; }

  addPlayer(socket) {
    const playerNum = this.players.length + 1; // 1 ó 2
    this.players.push(socket);
    socket.join(this.id);
    socket.data.room     = this.id;
    socket.data.playerNum = playerNum;

    socket.emit('joined_room', { roomId: this.id, playerNum });

    if (this.players.length === 2) {
      this.state = 'ready';
      // Notificar a ambos que la sala está lista
      this.io.to(this.id).emit('room_ready', { roomId: this.id });
    }

    socket.on('disconnect', () => this._handleDisconnect(socket));
  }

  _handleDisconnect(socket) {
    this.state = 'finished';
    // Notificar al rival
    this.io.to(this.id).emit('player_left', { playerNum: socket.data.playerNum });
    if (this.onEnd) this.onEnd();
  }
}
```

### 1.3 Archivos modificados

**`Dockerfile.server`** — Imagen Node.js
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY server/package.json .
RUN npm install
COPY server/ .
EXPOSE 3000
CMD ["node", "server.js"]
```

**`docker-compose.yml`** — Añadir servicio server
```yaml
version: '3.9'

services:
  tank1990:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: tank1990-dev
    ports:
      - "8080:80"
    volumes:
      - .:/usr/share/nginx/html:ro
    depends_on:
      - server
    restart: unless-stopped

  server:
    build:
      context: .
      dockerfile: Dockerfile.server
    container_name: tank1990-server
    ports:
      - "3000:3000"
    restart: unless-stopped
```

**`nginx.conf`** — Añadir proxy para WebSocket
```nginx
# Dentro del bloque server { ... }, añadir:
location /socket.io/ {
  proxy_pass         http://server:3000;
  proxy_http_version 1.1;
  proxy_set_header   Upgrade    $http_upgrade;
  proxy_set_header   Connection "upgrade";
  proxy_set_header   Host       $host;
}
```
También actualizar la directiva CSP para permitir la conexión al servidor:
```
connect-src 'self' ws://localhost:3000;
```

**`index.html`** — Añadir Socket.io client
```html
<!-- Antes del script type="module" -->
<script src="/socket.io/socket.io.js"></script>
```

### 1.4 Verificación de Fase 1

- `docker compose up --build` → ambos contenedores arrancan
- Abrir `http://localhost:8080` en dos tabs → ambas reciben `joined_room`
- Cuando la segunda se conecta → ambas reciben `room_ready`
- Al cerrar una pestaña → la otra recibe `player_left`

---

## Fase 2 — Migración del Intérprete y Flujo de Código

**Objetivo:** El cliente envía el código al servidor. El servidor lo parsea, valida y almacena la cola de acciones. El juego no empieza hasta que ambos jugadores enviaron su código.

### Nuevos archivos

```
server/
├── engine/
│   ├── Tokenizer.js    ← Copia del cliente (mismo código, ES module)
│   ├── Parser.js       ← Copia del cliente
│   └── Interpreter.js  ← Copia del cliente
```

### Flujo de eventos

```
Cliente 1                Servidor                Cliente 2
    │                       │                       │
    │── submit_code ────────►│                       │
    │                       │  (espera código J2)   │
    │                       │◄────── submit_code ───│
    │                       │                       │
    │                  [Parsea ambos]                │
    │                  [Genera acciones]             │
    │◄─── codes_ready ──────┤──── codes_ready ──────►│
    │  { totalSteps: N }    │  { totalSteps: N }    │
```

### Cambios en `GameRoom.js`

```javascript
import { Tokenizer }   from './engine/Tokenizer.js';
import { Parser }      from './engine/Parser.js';
import { Interpreter } from './engine/Interpreter.js';

// Añadir al addPlayer():
socket.on('submit_code', ({ code }) => {
  this._receiveCode(socket.data.playerNum, code);
});

_receiveCode(playerNum, code) {
  try {
    const tokens  = new Tokenizer(code).tokenize();
    const ast     = new Parser(tokens).parse();
    const actions = new Interpreter(ast, this._spawnFor(playerNum),
                                    this._map, this._enemySpawnFor(playerNum))
                      .interpret();
    this.codes[playerNum] = actions;
  } catch (e) {
    // Notificar error solo al jugador que envió el código inválido
    this.io.to(this._socketOf(playerNum).id).emit('code_error', { message: e.message });
    return;
  }

  if (this.codes[1] && this.codes[2]) {
    this._startLockstep();
  }
}
```

### Cambios en el cliente

- `Editor.js` / `main.js`: el botón "Ejecutar" emite `submit_code` vía socket en lugar de llamar `game.play()` directamente.
- `Game.js`: escucha `codes_ready` para mostrar "Esperando al rival…" o iniciar la visualización.

---

## Fase 3 — Barrera de Sincronización Lockstep

**Objetivo:** El servidor controla el reloj del juego. Envía un paso a ambos clientes, espera las dos confirmaciones (ack), y solo entonces avanza.

### Flujo Lockstep

```
Servidor                 Cliente 1            Cliente 2
   │                         │                    │
   │── step_start(N, acts) ──►│                    │
   │── step_start(N, acts) ──────────────────────►│
   │                         │  [renderiza paso N] │
   │                         │  [renderiza paso N] │
   │◄── step_ack(N) ──────────│                    │
   │◄── step_ack(N) ─────────────────────────────│
   │                         │                    │
   │  [ambos confirmados]     │                    │
   │── step_start(N+1) ───────────────────────────►
```

### Implementación en `GameRoom.js`

```javascript
_startLockstep() {
  this.step    = 0;
  this.acks    = new Set();
  this.io.to(this.id).emit('game_start', { totalSteps: this._maxSteps() });
  this._sendStep();
}

_sendStep() {
  const pAct = this.codes[1][this.step] ?? null;
  const eAct = this.codes[2][this.step] ?? null;

  this.acks.clear();
  this.io.to(this.id).emit('step_start', {
    step    : this.step,
    actions : { 1: pAct, 2: eAct }
  });

  // Timeout de seguridad: si un cliente no responde en 5s → derrota
  this._stepTimeout = setTimeout(() => {
    this._resolveTimeout();
  }, 5000);
}

_receiveAck(playerNum, step) {
  if (step !== this.step) return;
  this.acks.add(playerNum);
  if (this.acks.size === 2) {
    clearTimeout(this._stepTimeout);
    this.step++;
    if (this._isGameOver()) {
      this._broadcastResult();
    } else {
      this._sendStep();
    }
  }
}
```

### Cambios en `Game.js` (cliente)

```javascript
// Recibir paso del servidor
socket.on('step_start', ({ step, actions }) => {
  game.executeStep(actions, () => {
    socket.emit('step_ack', { step });
  });
});
```

`executeStep(actions, onComplete)` es el nuevo método de `Game.js` que reemplaza `_doStep()`. Ejecuta las acciones, anima los movimientos y balas, y llama `onComplete` cuando la animación termina.

---

## Fase 4 — Resolución de Conflictos y Estado Global

**Objetivo:** Manejar casos límite del estado compartido de forma autoritativa en el servidor.

### Conflictos a resolver

| Situación | Resolución |
|-----------|-----------|
| Ambos se mueven a la misma casilla | Ninguno se mueve (colisión) |
| Ambas balas se cruzan en la misma celda | Ambas se destruyen (cancelación) |
| Bala impacta a un tanque que también disparó | El tanque muere antes de disparar su bala |
| Un cliente no envía `step_ack` en 5s | Ese jugador pierde por timeout |
| Un jugador se desconecta durante la partida | El rival gana automáticamente |

### Detección de bala vs bala

```javascript
// En el servidor, antes de enviar step_start:
_detectBulletCollision(b1, b2) {
  // Si b1 y b2 viajan en celdas que se cruzan → ambas se cancelan
  // Devuelve: { b1: 'cancelled', b2: 'cancelled' } | null
}
```

### Eventos de fin de partida

```javascript
socket.on('game_over', ({ winner }) => {
  // winner: 1, 2 ó null (empate)
  game.showResult(winner === myPlayerNum ? 'victory' : 'defeat');
});
```

---

## Resumen de Cambios por Archivo

| Archivo | Fase | Tipo | Cambio |
|---------|------|------|--------|
| `docker-compose.yml` | 1 | Modificar | Añadir servicio `server` |
| `Dockerfile.server` | 1 | Crear | Imagen Node.js 20 |
| `nginx.conf` | 1 | Modificar | Proxy WebSocket `/socket.io/` |
| `server/package.json` | 1 | Crear | Dependencias Node.js |
| `server/server.js` | 1 | Crear | Entry point + Socket.io |
| `server/GameRoom.js` | 1→4 | Crear + expandir | Sala, lockstep, conflictos |
| `server/engine/*.js` | 2 | Crear | Copia del intérprete para servidor |
| `index.html` | 1 | Modificar | Añadir `socket.io.js` |
| `src/js/main.js` | 2 | Modificar | Inicializar socket, lobby UI |
| `src/js/Editor.js` | 2 | Modificar | `submit_code` vía socket |
| `src/js/Game.js` | 3 | Modificar | Recibir `step_start`, emitir `step_ack` |
| `src/js/levels.js` | 2 | Modificar | Spawn enviado por servidor |

---

## Orden de Implementación Recomendado

```
Fase 1 (2-3 días)
  ├── server/ scaffold + Docker
  ├── nginx proxy WebSocket
  └── Test: 2 browsers se conectan a sala

Fase 2 (2-3 días)
  ├── Mover Tokenizer/Parser/Interpreter a server/engine/
  ├── submit_code + codes_ready
  └── Test: ambos códigos parsean y el servidor genera acciones

Fase 3 (3-4 días)
  ├── step_start / step_ack / lockstep loop
  ├── Game.js recibe pasos del servidor
  └── Test: ronda completa sincronizada en 2 browsers

Fase 4 (2-3 días)
  ├── Colisiones autoritativas
  ├── Timeout + disconnect
  └── Test: casos límite y partidas completas
```

---

*Documento generado el 25/06/2026 — Tank 1990 Proyecto Multijugador*
