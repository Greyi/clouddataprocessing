import { createServer } from 'http';
import { Server }       from 'socket.io';
import { GameRoom }     from './GameRoom.js';

const PORT = 3000;

const httpServer = createServer();
const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

// Mapa global de salas activas: roomId → GameRoom
const rooms = new Map();

io.on('connection', socket => {
  console.log(`Jugador conectado: ${socket.id}`);

  // El cliente solicita unirse a una sala
  socket.on('join_room', () => {
    // Buscar sala pública con un jugador esperando
    let room = [...rooms.values()].find(r => r.waiting);

    if (!room) {
      // Crear sala nueva
      room = new GameRoom(io);
      rooms.set(room.id, room);
      console.log(`Nueva sala creada: ${room.id}`);
    }

    room.addPlayer(socket);

    // Limpiar sala cuando termine
    room.onEnd = () => {
      rooms.delete(room.id);
      console.log(`Sala eliminada: ${room.id}`);
    };
  });

  socket.on('disconnect', () => {
    console.log(`Jugador desconectado: ${socket.id}`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Tank 1990 — Servidor WebSocket escuchando en :${PORT}`);
});
