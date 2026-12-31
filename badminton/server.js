// Server Badminton Rame-rame kalau dijalankan sendirian. Jalankan: npm start
const express = require('express');
const http = require('http');
const os = require('os');
const QRCode = require('qrcode');
const { Server } = require('socket.io');
const guard = require('../lib/guard');

const PORT = process.env.PORT || 3005;
const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(__dirname + '/public'));

const ip = Object.values(os.networkInterfaces()).flat()
  .find(n => n.family === 'IPv4' && !n.internal)?.address || 'localhost';
const BASE = process.env.PUBLIC_URL || `http://${ip}:${PORT}`;
const MAX = 4, TEAM_MAX = 2, TEAM_NAMES = ['Merah', 'Biru'];
const rooms = new Map(); // kode -> { host, players: Map(id -> { slot, team }), master, canStart, playing }

const pattern = p => ['polos', 'garis', 'totol', 'bintang', 'belah', 'zigzag'].includes(p) ? p : 'polos';
const freeSlot = room => [0, 1, 2, 3].slice(0, MAX).find(i => ![...room.players.values()].some(p => p.slot === i));
const count = (room, team, except) => [...room.players].filter(([id, p]) => id !== except && p.team === team).length;
// Tim yang diminta kalau masih muat; tanpa permintaan, tim yang lebih sedikit.
const pickTeam = (room, want) => want === 0 || want === 1 ? want : count(room, 0) <= count(room, 1) ? 0 : 1;

io.on('connection', socket => {
  guard(socket);
  socket.on('host', async () => {
    if (socket.data.code) return;
    let code;
    do code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
    while (rooms.has(code));
    rooms.set(code, { host: socket.id, players: new Map(), master: null, canStart: false, playing: false });
    socket.data = { code, isHost: true };
    const url = `${BASE}/stik.html?room=${code}`;
    socket.emit('room', { code, url, qr: await QRCode.toDataURL(url, { margin: 1, width: 320 }) });
  });

  socket.on('join', (data, reply) => {
    if (typeof reply !== 'function' || socket.data.code) return;
    const code = String(data?.code || '').toUpperCase(), room = rooms.get(code);
    if (!room) return reply({ error: 'Kode room tidak ditemukan.' });
    const slot = freeSlot(room);
    if (slot === undefined) return reply({ error: `Room penuh (maksimal ${MAX} pemain).` });
    let team = pickTeam(room, data.team);
    if (count(room, team) >= TEAM_MAX) {
      if (data.strict) return reply({ error: `Tim ${TEAM_NAMES[team]} penuh, pilih tim lain.` });
      team = 1 - team;
    }
    room.players.set(socket.id, { slot, team });
    socket.data = { code };
    io.to(room.host).emit('joined', { id: socket.id, slot, team, pattern: pattern(data.pattern), name: String(data.name || '').slice(0, 10) || `P${slot + 1}` });
    room.master ||= socket.id;
    reply({ slot, team, master: room.master === socket.id, canStart: room.canStart, playing: room.playing });
  });

  const myRoom = () => rooms.get(socket.data.code);
  const hostRoom = () => socket.data.isHost ? myRoom() : undefined;
  const masterRoom = () => myRoom()?.master === socket.id ? myRoom() : undefined;

  // Pemain keyboard hidup di layar utama; server cuma memesankan tempatnya.
  socket.on('addLocal', ({ team } = {}) => {
    const room = hostRoom();
    if (!room || room.players.has('keyboard')) return;
    const slot = freeSlot(room);
    let t = pickTeam(room, team);
    if (count(room, t) >= TEAM_MAX) t = 1 - t;
    if (slot === undefined) return;
    room.players.set('keyboard', { slot, team: t });
    socket.emit('joined', { id: 'keyboard', slot, team: t, name: 'Kamu' });
  });
  socket.on('removeKeyboard', () => {
    if (hostRoom()?.players.delete('keyboard')) socket.emit('left', { id: 'keyboard' });
  });

  // Pindah tim: dari HP sendiri, atau dari layar utama untuk pemain keyboard.
  socket.on('team', ({ team } = {}, reply) => {
    const room = myRoom(), id = socket.data.isHost ? 'keyboard' : socket.id, p = room?.players.get(id);
    const ok = p && !room.playing && (team === 0 || team === 1) && count(room, team, id) < TEAM_MAX;
    if (ok) { p.team = team; io.to(room.host).emit('team', { id, team }); }
    if (typeof reply === 'function') reply({ ok: !!ok, team: p?.team });
  });

  socket.on('status', ({ canStart, info } = {}) => {
    const room = hostRoom();
    if (!room) return;
    room.canStart = !!canStart;
    room.playing = !!info?.playing;
    for (const id of room.players.keys()) io.to(id).emit('status', { canStart: room.canStart, info });
  });
  // Kabar kekuatan balon diteruskan ke HP pemain yang kena.
  socket.on('fx', ({ id, text, bad } = {}) => {
    if (hostRoom()?.players.has(id) && id !== 'keyboard') io.to(id).emit('fx', { text: String(text || '').slice(0, 40), bad: !!bad });
  });
  socket.on('setup', ({ key } = {}) => { const room = masterRoom(); if (room) io.to(room.host).emit('setup', { key: key === 'theme' ? 'theme' : 'duration' }); });
  socket.on('bot', ({ add } = {}) => { const room = masterRoom(); if (room) io.to(room.host).emit('botSize', { add: !!add }); });
  socket.on('start', () => { const room = masterRoom(); if (room) io.to(room.host).emit('start'); });

  const toHost = (event, data) => {
    const room = myRoom();
    if (room?.players.has(socket.id)) io.to(room.host).emit(event, { id: socket.id, ...data });
  };
  socket.on('move', d => toHost('move', { x: Math.max(-1, Math.min(1, +d?.x || 0)), y: Math.max(-1, Math.min(1, +d?.y || 0)) }));
  socket.on('act', d => toHost('act', { a: ['lompat', 'pukul', 'smash'].includes(d?.a) ? d.a : 'pukul' }));
  socket.on('skin', d => toHost('skin', { pattern: pattern(d?.pattern) }));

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
        room.master = [...room.players.keys()].find(id => id !== 'keyboard') || null;
        if (room.master) io.to(room.master).emit('master', { canStart: room.canStart });
      }
    }
  });
});

server.listen(PORT, () => console.log(`Buka layar utama: http://localhost:${PORT}\nAlamat untuk HP: ${BASE}`));
