const socket = io(location.pathname.startsWith('/perang-cat/') ? '/perang-cat' : '/'), c = document.getElementById('c'), g = c.getContext('2d');
const $ = id => document.getElementById(id);
const W = 1200, H = 800, CELL = 20, COLS = W / CELL, ROWS = H / CELL;
const R = 22, BRUSH = 32, COOL = 3, MAX = 8, players = new Map();
// Lantai: tiap kotak menyimpan slot pemiliknya (-1 = belum dicat).
const owner = new Int8Array(COLS * ROWS).fill(-1);
const paintLayer = Object.assign(document.createElement('canvas'), { width: W, height: H }), pg = paintLayer.getContext('2d');
const ITEMS = { bom: '💣', kuas: '🖌️', turbo: '⚡' };
let state = 'idle', count = 0, timeLeft = 0, clock = 0, shake = 0, itemTimer = 0, last = performance.now();
let message = 'Scan QR atau tambah bot', particles = [], items = [], results = null;

/* ---------- suara ---------- */
let audio, muted = false;
function beep(freq, time = .1, type = 'square', vol = .05) {
  if (muted || !audio || audio.state !== 'running') return;
  const o = audio.createOscillator(), a = audio.createGain(), t = audio.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq / 2, t + time);
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(.001, t + time);
  o.connect(a).connect(audio.destination); o.start(t); o.stop(t + time);
}
// Browser baru mengizinkan suara setelah ada klik / tombol.
const unlock = () => { audio ||= new AudioContext(); audio.resume(); };
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? '🔇 Senyap' : '🔊 Suara'; };

/* ---------- lantai ---------- */
const bySlot = () => { const a = []; for (const p of players.values()) a[p.slot] = p; return a; };
function dab(i, color) {
  pg.fillStyle = color; pg.beginPath();
  pg.arc((i % COLS + .5) * CELL, ((i / COLS | 0) + .5) * CELL, CELL * .72, 0, 7); pg.fill();
}
function repaint() {
  const who = bySlot();
  pg.clearRect(0, 0, W, H);
  owner.forEach((slot, i) => { if (who[slot]) dab(i, COLORS[who[slot].color]); });
}
function eachCell(x, y, r, fn) {
  const x0 = Math.max(0, (x - r) / CELL | 0), x1 = Math.min(COLS - 1, (x + r) / CELL | 0);
  const y0 = Math.max(0, (y - r) / CELL | 0), y1 = Math.min(ROWS - 1, (y + r) / CELL | 0);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++)
    if (Math.hypot((cx + .5) * CELL - x, (cy + .5) * CELL - y) <= r) fn(cy * COLS + cx);
}
function paint(p, x, y, r) {
  eachCell(x, y, r, i => { if (owner[i] !== p.slot) { owner[i] = p.slot; dab(i, COLORS[p.color]); } });
}
function foreign(slot, x, y) {
  let all = 0, other = 0;
  eachCell(x, y, 90, i => { all++; if (owner[i] !== slot) other++; });
  return all ? other / all : 0;
}
function tally() {
  const n = Array(MAX).fill(0);
  for (const slot of owner) if (slot >= 0) n[slot]++;
  return n;
}
const percent = cells => Math.round(cells / owner.length * 100);

/* ---------- pemain ---------- */
// Wilayah dikenali dari warna, jadi dua pemain tidak boleh berwarna sama.
function setSkin(p, want, pattern) {
  const used = new Set([...players.values()].filter(o => o.id !== p.id).map(o => o.color));
  p.color = used.has(want) ? COLORS.findIndex((_, i) => !used.has(i)) : want;
  p.pattern = pattern;
  if (p.id === 'keyboard') $('color').value = p.color;
  else if (!p.bot && p.color !== want) socket.emit('color', { id: p.id, color: p.color });
}
function place(p, x, y) {
  Object.assign(p, { x, y, vx:0, vy:0, fx: x > W / 2 ? -1 : 1, fy: 0, cool:0, think:0, goal:null, big:0, turbo:0 });
  if (p.bot) p.ix = p.iy = 0;
}

socket.on('connect', () => { players.clear(); owner.fill(-1); repaint(); state = 'idle'; results = null; render(); socket.emit('host', { code: sessionStorage.party }); });
socket.on('room', r => { sessionStorage.party = r.code; $('qr').src = r.qr; $('code').textContent = r.code; $('url').textContent = r.url; });
socket.on('joined', d => {
  const p = { ...d, ix:0, iy:0, wins:0 };
  if (p.bot) {   // bot pilih warna yang belum dipakai
    const used = new Set([...players.values()].map(o => o.color));
    const spare = COLORS.map((_, i) => i).filter(i => !used.has(i));
    const patterns = Object.keys(PATTERNS);
    setSkin(p, spare[Math.random() * spare.length | 0] ?? p.slot, patterns[Math.random() * patterns.length | 0]);
  } else if (p.id === 'keyboard') setSkin(p, +$('color').value, $('pattern').value);
  else setSkin(p, p.color, p.pattern);
  // Yang telat gabung langsung ikut main.
  place(p, 100 + Math.random() * (W - 200), 100 + Math.random() * (H - 200));
  players.set(p.id, p);
  beep(660, .12, 'triangle', .05, 'join'); render();
});
socket.on('left', ({ id }) => {
  const p = players.get(id);
  if (!p) return;
  players.delete(id);
  owner.forEach((slot, i) => { if (slot === p.slot) owner[i] = -1; });
  repaint(); render();
});
socket.on('move', m => { const p = players.get(m.id); if (p) { p.ix = m.x; p.iy = m.y; } });
socket.on('skin', s => { const p = players.get(s.id); if (p) { setSkin(p, s.color, s.pattern); repaint(); render(); } });
socket.on('start', () => start());
socket.on('dash', ({ id }) => { const p = players.get(id); if (p) dash(p); });

// Ciprat: melompat sebentar dan meninggalkan genangan cat besar.
function dash(p) {
  if (state !== 'play' || p.cool > 0) return;
  const len = Math.hypot(p.ix, p.iy);
  if (len > .1) { p.vx += p.ix / len * 500; p.vy += p.iy / len * 500; }
  p.cool = COOL;
  splash(p, p.x, p.y, 75);
  beep(220, .18, 'sawtooth', p.bot ? .02 : .05, 'dash');
}
function splash(p, x, y, r) {
  paint(p, x, y, r);
  for (let i = 0; i < 7; i++) {   // tetesan di sekitarnya
    const a = Math.random() * 7, d = r * (1 + Math.random() * .5);
    paint(p, x + Math.cos(a) * d, y + Math.sin(a) * d, 14);
  }
  burst(x, y, COLORS[p.color], 18, r * 3);
}

function render() {
  const cells = tally();
  const list = [...players.values()].sort((a, b) => cells[b.slot] - cells[a.slot] || b.wins - a.wins);
  $('list').replaceChildren(...list.map(p => {
    const li = document.createElement('li'), name = document.createElement('span'), wins = document.createElement('em'), score = document.createElement('b');
    li.style.borderColor = COLORS[p.color];
    name.textContent = (p.bot ? '🤖 ' : '') + p.name.replace('Bot ', '');
    wins.textContent = p.wins ? `🏆${p.wins}` : '';
    score.textContent = `${percent(cells[p.slot])}%`;
    li.append(name, wins, score);
    return li;
  }));
  const bots = list.filter(p => p.bot).length;
  $('start').disabled = state !== 'idle' || players.size < 2;
  socket.emit('status', { canStart: !$('start').disabled });
  $('duration').disabled = state !== 'idle';
  $('addBot').disabled = players.size >= MAX;
  $('removeBot').disabled = !bots;
  const kb = players.has('keyboard');
  $('keyboard').textContent = kb ? '⌨️ Keluar dari arena' : '⌨️ Main pakai keyboard';
  $('keyboard').disabled = !kb && players.size >= MAX;
  $('skinRow').hidden = !kb;
}

/* ---------- tombol & keyboard ---------- */
$('addBot').onclick = () => socket.emit('addLocal', { bot: true });
$('removeBot').onclick = () => socket.emit('removeBot');
$('keyboard').onclick = () => players.has('keyboard') ? socket.emit('removeKeyboard') : socket.emit('addLocal', {});
$('start').onclick = start;
// Skin pemain keyboard, diingat untuk lain kali.
COLORS.forEach((hex, i) => $('color').add(Object.assign(new Option(['Merah','Biru','Kuning','Hijau','Ungu','Jingga','Pink','Putih','Toska','Nila'][i], i))));
for (const [key, text] of Object.entries(PATTERNS)) $('pattern').add(new Option(text, key));
$('color').value = localStorage.kbColor || 0; $('pattern').value = localStorage.kbPattern || 'polos';
$('color').onchange = $('pattern').onchange = () => {
  localStorage.kbColor = $('color').value; localStorage.kbPattern = $('pattern').value;
  const p = players.get('keyboard');
  if (p) { setSkin(p, +$('color').value, $('pattern').value); repaint(); render(); }
};
// Lepas fokus supaya spasi tidak menekan tombol yang terakhir diklik.
for (const el of document.querySelectorAll('button,select')) el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'click', () => el.blur());

const held = new Set();
const KEYS = { KeyA:[-1,0], ArrowLeft:[-1,0], KeyD:[1,0], ArrowRight:[1,0], KeyW:[0,-1], ArrowUp:[0,-1], KeyS:[0,1], ArrowDown:[0,1] };
function steer() {
  const p = players.get('keyboard');
  if (!p) return;
  let x = 0, y = 0;
  for (const k of held) { x += KEYS[k][0]; y += KEYS[k][1]; }
  const len = Math.hypot(x, y) || 1;
  p.ix = x / len; p.iy = y / len;
}
addEventListener('keydown', e => {
  const p = players.get('keyboard');
  if (!p) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) dash(p); }
  else if (KEYS[e.code]) { e.preventDefault(); held.add(e.code); steer(); }
});
addEventListener('keyup', e => { if (held.delete(e.code)) steer(); });
addEventListener('blur', () => { held.clear(); steer(); });

/* ---------- ronde ---------- */
function start() {
  if (state !== 'idle' || players.size < 2) return;
  let i = 0;
  for (const p of players.values()) {
    const a = i++ / players.size * Math.PI * 2 - Math.PI / 2;
    place(p, W / 2 + Math.cos(a) * 450, H / 2 + Math.sin(a) * 300);
  }
  owner.fill(-1); repaint();
  timeLeft = +$('duration').value; itemTimer = 5; items = []; particles = []; results = null;
  state = 'count'; count = 3; message = '3'; beep(440, .1, 'square', .05, 'count'); render();
}

function finish() {
  state = 'idle'; items = [];
  const cells = tally();
  results = [...players.values()].map(p => ({ p, pct: percent(cells[p.slot]), cells: cells[p.slot] })).sort((a, b) => b.cells - a.cells);
  const winners = results.filter(r => r.cells === results[0]?.cells);
  if (winners.length === 1) { winners[0].p.wins++; message = `${winners[0].p.name} menang!`; }
  else message = 'Seri!';
  for (let i = 0; i < MAX; i++) burst(W / 2, H / 3, COLORS[i], 14, 420);
  [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, .25, 'triangle', .1, 'win'), i * 140));
  render();
}

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 7, v = speed * (.3 + Math.random());
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color, size: 3 + Math.random() * 6 });
  }
}

function pickUp(p, item) {
  if (item.kind === 'bom') { splash(p, item.x, item.y, 160); shake = 12; beep(120, .35, 'sawtooth', .1, 'bomb'); }
  else { p[item.kind === 'kuas' ? 'big' : 'turbo'] = 6; beep(990, .2, 'triangle', .08, 'powerup'); }
}

let listTimer = 0;
function update(dt) {
  clock += dt; shake = Math.max(0, shake - dt * 30);
  for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt * 1.6; }
  particles = particles.filter(q => q.life > 0);

  if (state === 'count') {
    const before = Math.ceil(count); count -= dt;
    if (count <= 0) { state = 'play'; message = ''; beep(880, .3, 'square', .05, 'go'); }
    else if (Math.ceil(count) !== before) { message = String(Math.ceil(count)); beep(440, .1, 'square', .05, 'count'); }
    return;
  }
  if (state !== 'play') return;

  const before = Math.ceil(timeLeft); timeLeft = Math.max(0, timeLeft - dt);
  if (timeLeft <= 10 && timeLeft > 0 && Math.ceil(timeLeft) !== before) beep(600, .08, 'square', .05, 'tick');

  if ((itemTimer -= dt) <= 0 && items.length < 2) {
    const kinds = Object.keys(ITEMS);
    items.push({ kind: kinds[Math.random() * kinds.length | 0], x: 80 + Math.random() * (W - 160), y: 80 + Math.random() * (H - 160) });
    itemTimer = 6; beep(760, .15, 'sine', .08, 'spawn');
  }

  const all = [...players.values()];
  const drag = Math.exp(-5 * dt);
  for (const p of all) {
    if (p.bot) thinkBot(p, items, (x, y) => foreign(p.slot, x, y), W, H, $('level').value, dt, dash);
    p.cool = Math.max(0, p.cool - dt); p.big = Math.max(0, p.big - dt); p.turbo = Math.max(0, p.turbo - dt);
    const power = p.turbo ? 2100 : 1400;
    p.vx = (p.vx + p.ix * power * dt) * drag; p.vy = (p.vy + p.iy * power * dt) * drag;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (Math.hypot(p.ix, p.iy) > .1) { p.fx = p.ix; p.fy = p.iy; }
  }
  // Tabrakan cuma saling memantul, tidak ada yang gugur.
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    if (d >= R * 2) continue;
    const nx = dx / d, ny = dy / d, push = (R * 2 - d) / 2;
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel > 0) { a.vx -= nx * rel; a.vy -= ny * rel; b.vx += nx * rel; b.vy += ny * rel; }
    if (rel > 200) beep(140, .08, 'square', .05, 'bump');
  }
  for (const p of all) {
    if (p.x < R || p.x > W - R) { p.x = Math.max(R, Math.min(W - R, p.x)); p.vx = 0; }
    if (p.y < R || p.y > H - R) { p.y = Math.max(R, Math.min(H - R, p.y)); p.vy = 0; }
    paint(p, p.x, p.y, p.big ? BRUSH * 1.9 : BRUSH);
    const k = items.findIndex(t => Math.hypot(t.x - p.x, t.y - p.y) < R + 24);
    if (k >= 0) pickUp(p, items.splice(k, 1)[0]);
  }

  if ((listTimer -= dt) <= 0) { listTimer = .4; render(); }
  if (!timeLeft) finish();
}

/* ---------- gambar ---------- */
function disc(x, y, r, fill) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }

function label(text, x, y, size, color = '#fff6dc') {
  g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.textAlign = 'center';
  g.lineJoin = 'round'; g.lineWidth = size / 4; g.strokeStyle = '#171032';
  g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
}

function ball(p) {
  g.save(); g.translate(p.x, p.y);
  g.fillStyle = '#0005'; g.beginPath(); g.ellipse(4, 11, R, R * .8, 0, 0, 7); g.fill();
  drawSkin(g, R, COLORS[p.color], p.pattern);
  // mata melihat ke arah gerak
  const len = Math.hypot(p.fx, p.fy) || 1, ux = p.fx / len, uy = p.fy / len;
  for (const side of [-1, 1]) {
    const ex = ux * 7 - uy * side * 7, ey = uy * 7 + ux * side * 7;
    disc(ex, ey, 6, '#fff'); disc(ex + ux * 2.5, ey + uy * 2.5, 3, '#171032');
  }
  if (state === 'play') {   // lingkaran isi ulang ciprat
    g.strokeStyle = p.cool ? '#ffffff66' : '#fff'; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - p.cool / COOL)); g.stroke();
  }
  g.restore();
}

function scoreBar(cells) {
  let x = 0;
  g.fillStyle = '#0007'; g.fillRect(0, -34, W, 22);
  for (const p of players.values()) {
    const w = cells[p.slot] / owner.length * W;
    g.fillStyle = COLORS[p.color]; g.fillRect(x, -34, w, 22); x += w;
  }
}

function draw() {
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  const s = Math.min(w / (W + 60), h / (H + 160));
  g.scale(dpr, dpr);
  g.translate(w / 2 + (Math.random() - .5) * shake, h / 2 + (Math.random() - .5) * shake); g.scale(s, s);
  g.translate(-W / 2, -H / 2 + 30);

  // lantai berubin
  g.fillStyle = '#9c5a2c'; g.fillRect(-12, -8, W + 24, H + 28);
  g.fillStyle = '#2c2947'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff0a';
  for (let y = 0; y < H / 80; y++) for (let x = y % 2; x < W / 80; x += 2) g.fillRect(x * 80, y * 80, 80, 80);
  g.drawImage(paintLayer, 0, 0);
  g.strokeStyle = '#fff6dc'; g.lineWidth = 8; g.strokeRect(-4, -4, W + 8, H + 8);

  if (state !== 'idle' || results) {
    scoreBar(tally());
    const t = Math.ceil(timeLeft);
    label(`⏱ ${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`, W / 2, -48, 40, t <= 10 ? '#ff5d5d' : '#fff6dc');
  }

  for (const item of items) {
    const bob = Math.sin(clock * 5) * 5;
    disc(item.x, item.y + bob, 28, '#fff6dcdd');
    g.font = '34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000';
    g.fillText(ITEMS[item.kind], item.x, item.y + bob + 2); g.textBaseline = 'alphabetic';
  }
  const sorted = [...players.values()].sort((a, b) => a.y - b.y);
  for (const p of sorted) ball(p);
  for (const q of particles) { g.globalAlpha = Math.max(0, q.life); disc(q.x, q.y, q.size * q.life, q.color); }
  g.globalAlpha = 1;
  for (const p of sorted) label((p.big ? '🖌️' : '') + (p.turbo ? '⚡' : '') + (p.id === 'keyboard' ? '▼ Kamu' : p.name), p.x, p.y - R - 12, 20, COLORS[p.color]);

  if (state === 'play' && timeLeft <= 5) {
    g.globalAlpha = .6; label(String(Math.ceil(timeLeft)), W / 2, H / 2 + 70, 200, '#fff6dc'); g.globalAlpha = 1;
  }
  if (results && state === 'idle') {
    const top = H / 2 - (results.length * 48 + 90) / 2;
    g.fillStyle = '#171032dd'; g.fillRect(W / 2 - 260, top, 520, results.length * 48 + 100);
    label(message, W / 2, top + 58, 44, '#ffc83d');
    results.forEach((r, i) => label(`${i + 1}. ${r.p.name} — ${r.pct}%`, W / 2, top + 112 + i * 48, 30, COLORS[r.p.color]));
  } else if (message) label(message, W / 2, state === 'count' ? H / 2 + 40 : H / 2, state === 'count' ? 140 : 46, '#ffc83d');
}

render();
(function loop(now) {
  update(Math.min((now - last) / 1000, .033) || 0); last = now; draw(); requestAnimationFrame(loop);
})(last);
