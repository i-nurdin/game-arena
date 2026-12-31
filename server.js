// Satu server untuk menu + semua game. Jalankan: npm start
const express = require('express');
const http = require('http');
const os = require('os');
const path = require('path');
const QRCode = require('qrcode');
const { Server } = require('socket.io');
const guard = require('./lib/guard');
const tv = require('./lib/tv');

const GAMES = require('./lib/games')(__dirname);

const PORT = process.env.PORT || 3000;
const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.post('/tv', express.urlencoded({ extended: false, limit: '1kb' }), tv.login);
app.get('/games.json', (req, res) => res.json(GAMES));
app.use(express.static(path.join(__dirname, 'hub')));
for (const { slug } of GAMES) app.use(`/${slug}`, express.static(path.join(__dirname, slug, 'public')));

const ip = Object.values(os.networkInterfaces()).flat()
  .find(n => n.family === 'IPv4' && !n.internal)?.address || 'localhost';
const BASE = process.env.PUBLIC_URL || `http://${ip}:${PORT}`;

// Kode room dipakai bersama oleh menu dan semua game, begitu juga siapa masternya.
const parties = new Map(); // kode -> pid master
const validCode = c => /^[A-HJ-NP-Z]{4}$/.test(c);
const newCode = () => {
  let code;
  do code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
  while (parties.has(code));
  return code;
};

// Satu kode untuk seluruh server: menu, semua game, dan tab mana pun selalu sama.
// Setelah server di-restart, kode lama yang dibawa layar utama dipakai lagi.
let roomCode;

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

// slug '' = menu utama; selain itu satu game. Tiap namespace punya daftar pemainnya sendiri.
function mount(slug) {
  const nsp = io.of(`/${slug}`);
  const rooms = new Map(); // kode -> { host, players: Map(socketId -> slot), teams, pids, master, canStart, playing }
  // Game beregu: jumlah per tim dari game.json; botnya diatur layar utama sendiri.
  const teamSize = GAMES.find(g => g.slug === slug)?.teams || 0, teamGame = !!teamSize;
  const SLOTS = [0, 1, 2, 3, 4, 5, 6, 7].slice(0, teamGame ? teamSize * 2 : 8);
  const count = (room, team, except) => [...room.teams].filter(([id, t]) => id !== except && t === team).length;
  // Tim yang diminta, atau yang lebih sedikit kalau tidak meminta.
  const pickTeam = (room, want) => want === 0 || want === 1 ? want : count(room, 0) <= count(room, 1) ? 0 : 1;

  const freeSlot = room => {
    const used = new Set(room.players.values());
    return SLOTS.find(i => !used.has(i));
  };
  // Keluarkan bot yang paling baru masuk, kembalikan slotnya.
  function kickBot(room) {
    const id = [...room.players.keys()].filter(k => k.startsWith('bot:')).pop();
    if (!id) return;
    const slot = room.players.get(id);
    room.players.delete(id);
    room.teams.delete(id);
    nsp.to(room.host).emit('left', { id });
    return slot;
  }
  function addLocal(room, bot, want) {
    const id = bot ? `bot:${++botCounter}` : 'keyboard';
    const slot = freeSlot(room);
    if (slot === undefined || room.players.has(id)) return;
    room.players.set(id, slot);
    let team;
    if (teamGame) {
      team = pickTeam(room, want);
      if (count(room, team) >= teamSize) team = 1 - team;
      room.teams.set(id, team);
    }
    nsp.to(room.host).emit('joined', { id, slot, bot, team, name: bot ? botName() : 'Kamu' });
  }
  function setMaster(room, id) {
    if (room.master === id) return;
    if (room.master) nsp.to(room.master).emit('hub', { master: false });
    room.master = id;
    if (id) {
      nsp.to(id).emit('master', { canStart: room.canStart });
      nsp.to(id).emit('hub', { master: true });
    }
  }

  nsp.on('connection', socket => {
    guard(socket);
    socket.on('host', async (d) => {
      if (socket.data.code) return;
      const code = roomCode ||= validCode(d?.code) ? d.code : newCode();
      if (!parties.has(code)) parties.set(code, null);
      const old = rooms.get(code);
      if (old) for (const id of old.players.keys()) nsp.to(id).emit('closed');
      rooms.set(code, { host: socket.id, players: new Map(), teams: new Map(), pids: new Map(), master: null, canStart: false, playing: false });
      socket.data = { code, isHost: true };
      const url = `${BASE}${slug && '/' + slug}/stik.html?room=${code}`;
      socket.emit('room', { code, url, qr: await QRCode.toDataURL(url, { margin: 1, width: 320 }) });
    });

    socket.on('join', ({ code, name, color, pattern, pid, team: want, strict } = {}, reply) => {
      if (typeof reply !== 'function' || socket.data.code) return;
      code = String(code || '').toUpperCase();
      const room = rooms.get(code);
      if (!room) return reply({ error: 'Kode room tidak ditemukan.' });
      let slot = freeSlot(room);
      if (slot === undefined) slot = kickBot(room); // pemain asli menggantikan bot
      if (slot === undefined) return reply({ error: `Room penuh (maksimal ${SLOTS.length} pemain).` });
      let team;
      if (teamGame) {
        team = pickTeam(room, want);
        if (count(room, team) >= teamSize) {
          if (strict) return reply({ error: `Tim ${['Merah', 'Biru'][team]} penuh, pilih tim lain.` });
          team = 1 - team;
        }
        room.teams.set(socket.id, team);
      }
      pid = String(pid || socket.id).slice(0, 40);
      room.players.set(socket.id, slot);
      room.pids.set(socket.id, pid);
      socket.data = { code };
      nsp.to(room.host).emit('joined', { id: socket.id, slot, name: String(name || '').slice(0, 10) || `P${slot + 1}`, ...skin({ color, pattern }), team });

      // Master lama tetap master walaupun HP lain sampai duluan setelah pindah halaman.
      if (!parties.get(code)) parties.set(code, pid);
      if (parties.get(code) === pid || !room.master) {
        if (room.master) nsp.to(room.master).emit('hub', { master: false });
        room.master = socket.id;
      }
      const master = room.master === socket.id;
      reply({ slot, master, canStart: room.canStart, team, playing: room.playing });
      socket.emit('hub', { master });
    });

    // Bot dan pemain keyboard hidup di layar utama; server cuma memesankan slot warnanya.
    const hostRoom = () => socket.data.isHost ? rooms.get(socket.data.code) : undefined;
    const masterRoom = () => {
      const room = rooms.get(socket.data.code);
      return room?.master === socket.id ? room : undefined;
    };
    socket.on('addLocal', ({ bot, team } = {}) => { const room = hostRoom(); if (room) addLocal(room, !!bot, team); });
    socket.on('removeBot', () => { const room = hostRoom(); if (room) kickBot(room); });
    socket.on('removeKeyboard', () => {
      const room = hostRoom();
      if (room?.players.delete('keyboard')) { room.teams.delete('keyboard'); socket.emit('left', { id: 'keyboard' }); }
    });
    socket.on('bot', ({ add } = {}) => {
      const room = masterRoom();
      if (!room || !slug) return;
      if (teamGame) nsp.to(room.host).emit('botSize', { add: !!add });
      else if (add) addLocal(room, true); else kickBot(room);
    });

    // Pindah halaman: semua HP di room ini ikut bersama layar utama.
    const travel = (room, target) => {
      const dir = target ? `/${target}` : '';
      room.leaving = true; // HP putus karena pindah halaman, jangan oper master
      for (const id of room.players.keys()) {
        if (isPhone(id)) nsp.to(id).emit('goto', `${dir}/stik.html?room=${socket.data.code}&auto=1`);
      }
      nsp.to(room.host).emit('goto', `${dir}/`);
    };
    socket.on('pick', ({ slug: target } = {}) => {
      const room = hostRoom();
      if (room && GAMES.some(g => g.slug === target)) travel(room, target);
    });
    socket.on('menu', () => { const room = hostRoom() || masterRoom(); if (room && slug) travel(room, ''); });

    // Layar utama memberi tahu apakah ronde bisa dimulai; diteruskan ke HP master.
    socket.on('status', ({ canStart, info } = {}) => {
      const room = hostRoom();
      if (!room) return;
      room.canStart = !!canStart;
      room.playing = !!info?.playing;
      // Game beregu: semua HP perlu tahu kapan tidak boleh pindah tim.
      const targets = teamGame ? [...room.players.keys()].filter(isPhone) : room.master ? [room.master] : [];
      for (const id of targets) nsp.to(id).emit('status', { canStart: room.canStart, info });
    });
    // Pindah tim: dari HP sendiri, atau dari layar utama untuk pemain keyboard.
    socket.on('team', ({ team } = {}, reply) => {
      const room = rooms.get(socket.data.code), id = socket.data.isHost ? 'keyboard' : socket.id;
      const ok = teamGame && room?.players.has(id) && !room.playing && (team === 0 || team === 1) && count(room, team, id) < teamSize;
      if (ok) { room.teams.set(id, team); nsp.to(room.host).emit('team', { id, team }); }
      if (typeof reply === 'function') reply({ ok: !!ok, team: room?.teams.get(id) });
    });
    // Kabar kekuatan balon diteruskan ke HP pemain yang kena.
    socket.on('fx', ({ id, text, bad } = {}) => {
      if (hostRoom()?.players.has(id) && isPhone(id)) nsp.to(id).emit('fx', { text: String(text || '').slice(0, 40), bad: !!bad });
    });
    socket.on('turbo', ({ id, wait } = {}) => {
      if (hostRoom()?.players.has(id) && isPhone(id)) nsp.to(id).emit('turbo', { wait: +wait || 0 });
    });
    // Menu memberi tahu HP game mana yang sedang disorot.
    socket.on('sel', ({ title } = {}) => {
      const room = hostRoom();
      if (room) for (const id of room.players.keys()) nsp.to(id).emit('sel', String(title || ''));
    });

    // Master mengganti pengaturan dari HP (sirkuit, lap, durasi, tema).
    socket.on('setup', ({ key } = {}) => { const room = masterRoom(); if (room) nsp.to(room.host).emit('setup', { key: ['track', 'laps', 'duration', 'theme', 'mode'].includes(key) ? key : 'track' }); });

    // Tiap pemain harus punya warna sendiri; kalau bentrok, layar utama menggantinya.
    socket.on('color', ({ id, color } = {}) => {
      if (hostRoom()?.players.has(id) && isPhone(id)) nsp.to(id).emit('color', skin({ color }).color);
    });

    const toHost = (event, data) => {
      const room = rooms.get(socket.data.code);
      if (room?.players.has(socket.id)) nsp.to(room.host).emit(event, { id: socket.id, master: room.master === socket.id, ...data });
    };
    socket.on('move', d => toHost('move', { x: Math.max(-1, Math.min(1, +d?.x || 0)), y: Math.max(-1, Math.min(1, +d?.y || 0)) }));
    socket.on('dash', () => toHost('dash'));
    socket.on('act', d => toHost('act', { a: ['lompat', 'pukul', 'smash'].includes(d?.a) ? d.a : 'pukul' }));
    socket.on('skin', d => toHost('skin', skin(d)));
    socket.on('rename', (d, reply) => {
      const name = String(d?.name || '').trim().slice(0, 10);
      if (!name || !rooms.get(socket.data.code)?.players.has(socket.id)) return;
      toHost('rename', { name });
      if (typeof reply === 'function') reply(name);
    });
    socket.on('start', () => { const room = masterRoom(); if (room) nsp.to(room.host).emit('start'); });

    socket.on('disconnect', () => {
      const { code, isHost } = socket.data;
      const room = rooms.get(code);
      if (!room) return;
      if (isHost) {
        if (room.host !== socket.id) return; // sudah diganti layar yang baru
        for (const id of room.players.keys()) nsp.to(id).emit('closed');
        rooms.delete(code);
      } else {
        toHost('left');
        room.players.delete(socket.id);
        room.teams.delete(socket.id);
        const pid = room.pids.get(socket.id);
        room.pids.delete(socket.id);
        if (room.master === socket.id && !room.leaving) {   // oper master ke pemain HP berikutnya
          room.master = null;
          const next = [...room.players.keys()].find(isPhone) || null;
          // Kalau layar utama masih ada, master benar-benar pergi: serahkan jabatannya.
          if (parties.get(code) === pid && next) parties.set(code, room.pids.get(next));
          setMaster(room, next);
        }
      }
    });
  });
}

mount('');
GAMES.forEach(g => mount(g.slug));

server.listen(PORT, () => console.log(`Buka layar utama: http://localhost:${PORT}\nAlamat untuk HP: ${BASE}\nLayar utama di TV: buka ${BASE} lalu isi PIN ${tv.pin()}`));
