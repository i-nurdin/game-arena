// Layar utama: semua aturan game berjalan di sini. Server hanya meneruskan pesan dari HP.
// Namespace diambil dari nama folder, jadi folder ini bisa langsung diganti nama.
const socket = io('/' + location.pathname.split('/')[1]);
const $ = id => document.getElementById(id), g = $('c').getContext('2d');
const COLORS = ['#ff5d5d', '#4db8ff', '#ffd23f', '#5fd36a', '#b57bff', '#ff9f43', '#ff7eb6', '#e8edf2', '#2ed5c0', '#7c8cff'];
const players = new Map();
// `state`, `players`, dan `muted` juga dibaca oleh sistem suara.
let state = 'idle', muted = false, timeLeft = 0, star = { x: 500, y: 350 };

// Diganti otomatis oleh /game-sound.js. Argumen kelima adalah nama kejadian.
function beep(freq, time, type, volume, name) {}

function render() {
  $('list').replaceChildren(...[...players.values()].sort((a, b) => b.score - a.score)
    .map(p => Object.assign(document.createElement('li'), { textContent: `${p.bot ? '🤖' : '📱'} ${p.name}: ${p.score}` })));
  $('start').disabled = state === 'play' || !players.size;
  socket.emit('status', { canStart: !$('start').disabled }); // untuk tombol Mulai di HP master
}
function start() {
  if (state === 'play' || !players.size) return;
  for (const p of players.values()) p.score = 0;
  state = 'play'; timeLeft = 30;
  beep(880, .3, 'square', .05, 'go'); render();
}

socket.on('connect', () => { players.clear(); state = 'idle'; render(); socket.emit('host', { code: sessionStorage.party }); });
socket.on('room', r => { sessionStorage.party = r.code; $('qr').src = r.qr; $('code').textContent = r.code; $('url').textContent = r.url; });
socket.on('joined', d => {
  const color = d.bot || d.color === undefined ? d.slot : d.color;
  players.set(d.id, { ...d, color, x: 100 + Math.random() * 800, y: 100 + Math.random() * 500, ix: 0, iy: 0, score: 0, boost: 0 });
  beep(660, .12, 'triangle', .05, 'join'); render();
});
socket.on('left', ({ id }) => { players.delete(id); if (!players.size) state = 'idle'; render(); });
socket.on('move', m => { const p = players.get(m.id); if (p) { p.ix = m.x; p.iy = m.y; } });
socket.on('dash', ({ id }) => { const p = players.get(id); if (p) p.boost = .3; });
socket.on('start', start);

$('start').onclick = start;
$('addBot').onclick = () => socket.emit('addLocal', { bot: true });
$('removeBot').onclick = () => socket.emit('removeBot');
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? '🔇 Senyap' : '🔊 Suara'; };

let before = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - before) / 1000); before = now;
  if (state === 'play') {
    timeLeft -= dt;
    if (timeLeft <= 0) { state = 'idle'; beep(523, .4, 'triangle', .1, 'win'); render(); }
  }
  g.clearRect(0, 0, 1000, 700);
  g.textAlign = 'center';
  for (const p of players.values()) {
    if (p.bot) { const dx = star.x - p.x, dy = star.y - p.y, d = Math.hypot(dx, dy) || 1; p.ix = dx / d * .6; p.iy = dy / d * .6; }
    const speed = p.boost > 0 ? 700 : 300;
    p.boost -= dt;
    p.x = Math.max(25, Math.min(975, p.x + p.ix * speed * dt));
    p.y = Math.max(25, Math.min(675, p.y + p.iy * speed * dt));
    if (state === 'play' && Math.hypot(p.x - star.x, p.y - star.y) < 45) {
      p.score++; star = { x: 50 + Math.random() * 900, y: 50 + Math.random() * 600 };
      beep(990, .15, 'triangle', .08, 'point'); render();
    }
    g.fillStyle = COLORS[p.color]; g.beginPath(); g.arc(p.x, p.y, 25, 0, 7); g.fill();
    g.fillStyle = '#fff6dc'; g.font = 'bold 18px "Trebuchet MS"'; g.fillText(p.name, p.x, p.y - 34);
  }
  g.font = '56px serif'; g.fillText('⭐', star.x, star.y + 20);
  g.font = 'bold 40px "Trebuchet MS"'; g.fillStyle = '#ffc83d';
  g.fillText(state === 'play' ? Math.ceil(timeLeft) : 'Scan QR atau tambah bot', 500, 50);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
