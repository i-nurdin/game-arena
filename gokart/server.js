const express = require('express');
const http = require('http');
const os = require('os');
const QRCode = require('qrcode');
const { Server } = require('socket.io');
const guard = require('../lib/guard');

const PORT = process.env.PORT || 3003;
const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(__dirname + '/public'));

const ip = Object.values(os.networkInterfaces()).flat()
  .find(n => n.family === 'IPv4' && !n.internal)?.address || 'localhost';
const BASE = process.env.PUBLIC_URL || `http://${ip}:${PORT}`;
const rooms = new Map(); // kode -> { host, players: Map(socketId -> slot) }

// Nomor acak 3 angka; diulang kalau sudah dipakai bot lain.
const usedBotNumbers = [];
const botName = () => {
  let n;
  do n = 100 + Math.floor(Math.random() * 900);
  while (usedBotNumbers.includes(n));
  usedBotNumbers.push(n);
  if (usedBotNumbers.length > 100) usedBotNumbers.shift();
  return `Bot ${n}`;
};
let botCounter = 0;
// Skin dari HP tidak boleh dipercaya mentah-mentah.
const skin = d => ({
  color: Number.isInteger(d?.color) && d.color >= 0 && d.color < 10 ? d.color : 0,
  pattern: ['polos', 'garis', 'totol', 'bintang', 'belah', 'zigzag'].includes(d?.pattern) ? d.pattern : 'polos',
});
const isPhone = id => id !== 'keyboard' && !id.startsWith('bot:');
const freeSlot = room => {
  const used = new Set(room.players.values());
  return [0, 1, 2, 3, 4, 5, 6, 7].find(i => !used.has(i));
};
// Keluarkan bot yang paling baru masuk, kembalikan slotnya.
function kickBot(room) {
  const id = [...room.players.keys()].filter(k => k.startsWith('bot:')).pop();
  if (!id) return;
  const slot = room.players.get(id);
  room.players.delete(id);
  io.to(room.host).emit('left', { id });
  return slot;
}

io.on('connection', socket => {
  guard(socket);
  socket.on('host', async () => {
    if (socket.data.code) return;
    let code;
    do code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
    while (rooms.has(code));
    rooms.set(code, { host: socket.id, players: new Map(), master: null, canStart: false });
    socket.data = { code, isHost: true };
    const url = `${BASE}/stik.html?room=${code}`;
    socket.emit('room', { code, url, qr: await QRCode.toDataURL(url, { margin: 1, width: 320 }) });
  });

  socket.on('join', ({ code, name, color, pattern } = {}, reply) => {
    if (typeof reply !== 'function' || socket.data.code) return;
    code = String(code || '').toUpperCase();
    const room = rooms.get(code);
    if (!room) return reply({ error: 'Kode room tidak ditemukan.' });
    let slot = freeSlot(room);
    if (slot === undefined) slot = kickBot(room); // pemain asli menggantikan bot
    if (slot === undefined) return reply({ error: 'Room penuh (maksimal 8 pemain).' });
    room.players.set(socket.id, slot);
    socket.data = { code };
    io.to(room.host).emit('joined', { id: socket.id, slot, name: String(name || '').slice(0, 10) || `P${slot + 1}`, ...skin({ color, pattern }) });
    room.master ||= socket.id;
    reply({ slot, master: room.master === socket.id, canStart: room.canStart });
  });

  // Bot dan pemain keyboard hidup di layar utama; server cuma memesankan slot warnanya.
  const hostRoom = () => socket.data.isHost ? rooms.get(socket.data.code) : undefined;
  socket.on('addLocal', ({ bot } = {}) => {
    const room = hostRoom();
    if (!room) return;
    const id = bot ? `bot:${++botCounter}` : 'keyboard';
    const slot = freeSlot(room);
    if (slot === undefined || room.players.has(id)) return;
    room.players.set(id, slot);
    socket.emit('joined', { id, slot, bot: !!bot, name: bot ? botName() : 'Kamu' });
  });
  socket.on('removeBot', () => { const room = hostRoom(); if (room) kickBot(room); });
  socket.on('removeKeyboard', () => {
    if (hostRoom()?.players.delete('keyboard')) socket.emit('left', { id: 'keyboard' });
  });

  // Layar utama memberi tahu apakah ronde bisa dimulai; diteruskan ke HP master.
  socket.on('status', ({ canStart, info } = {}) => {
    const room = hostRoom();
    if (!room) return;
    room.canStart = !!canStart;
    if (room.master) io.to(room.master).emit('status', { canStart: room.canStart, info });
  });

  // Gokart: master mengganti sirkuit / jumlah lap dari HP.
  socket.on('setup', ({ key } = {}) => { let room = rooms.get(socket.data.code); if (room?.master !== socket.id) room = undefined; if (room) io.to(room.host).emit('setup', { key: key === 'laps' ? 'laps' : 'track' }); });

  // Tiap pemain harus punya warna sendiri; kalau bentrok, layar utama menggantinya.
  socket.on('color', ({ id, color } = {}) => {
    if (hostRoom()?.players.has(id) && isPhone(id)) io.to(id).emit('color', skin({ color }).color);
  });

  const toHost = (event, data) => {
    const room = rooms.get(socket.data.code);
    if (room?.players.has(socket.id)) io.to(room.host).emit(event, { id: socket.id, ...data });
  };
  socket.on('move', d => toHost('move', { x: Math.max(-1, Math.min(1, +d?.x || 0)), y: Math.max(-1, Math.min(1, +d?.y || 0)) }));
  socket.on('dash', () => toHost('dash'));
  socket.on('skin', d => toHost('skin', skin(d)));
  socket.on('start', () => {
    const room = rooms.get(socket.data.code);
    if (room?.master === socket.id) io.to(room.host).emit('start');
  });

  socket.on('disconnect', () => {
    const { code, isHost } = socket.data;
    const room = rooms.get(code);
    if (!room) return;
    if (isHost) {
      for (const id of room.players.keys()) io.to(id).emit('closed');
      rooms.delete(code);
    } else {
      toHost('left');
      room.players.delete(socket.id);
      if (room.master === socket.id) {   // oper master ke pemain HP berikutnya
        room.master = [...room.players.keys()].find(isPhone) || null;
        if (room.master) io.to(room.master).emit('master', { canStart: room.canStart });
      }
    }
  });
});

server.listen(PORT, () => console.log(`Buka layar utama: http://localhost:${PORT}\nAlamat untuk HP: ${BASE}`));
