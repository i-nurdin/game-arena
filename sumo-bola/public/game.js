const socket = io(location.pathname.startsWith('/sumo-bola/') ? '/sumo-bola' : '/'), c = document.getElementById('c'), g = c.getContext('2d');
const $ = id => document.getElementById(id);
const R = 28, ARENA = 380, MAX = 8, players = new Map();
let state = 'idle', radius = ARENA, count = 0, clock = 0, shake = 0, last = performance.now();
let message = 'Scan QR atau tambah bot', particles = [];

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

/* ---------- pemain ---------- */
socket.on('connect', () => { players.clear(); state = 'idle'; render(); socket.emit('host', { code: sessionStorage.party }); });
socket.on('room', r => { sessionStorage.party = r.code; $('qr').src = r.qr; $('code').textContent = r.code; $('url').textContent = r.url; });
socket.on('joined', p => {
  if (p.bot) {   // bot pilih warna yang belum dipakai
    const used = new Set([...players.values()].map(o => o.color));
    const spare = COLORS.map((_, i) => i).filter(i => !used.has(i));
    const patterns = Object.keys(PATTERNS);
    p.color = spare[Math.random() * spare.length | 0] ?? p.slot;
    p.pattern = patterns[Math.random() * patterns.length | 0];
  } else if (p.id === 'keyboard') {
    p.color = +$('color').value; p.pattern = $('pattern').value;
  }
  players.set(p.id, { ...p, x:0, y:0, vx:0, vy:0, ix:0, iy:0, fx:0, fy:1, cool:0, think:0, fall:0, score:0, alive:false });
  beep(660, .12, 'triangle', .05, 'join'); render();
});
socket.on('left', p => { players.delete(p.id); render(); });
socket.on('move', m => { const p = players.get(m.id); if (p) { p.ix = m.x; p.iy = m.y; } });
socket.on('skin', s => { const p = players.get(s.id); if (p) { p.color = s.color; p.pattern = s.pattern; render(); } });
socket.on('start', () => start());
socket.on('dash', ({ id }) => { const p = players.get(id); if (p) dash(p); });

function dash(p) {
  if (state !== 'play' || !p.alive || p.cool > 0) return;
  const len = Math.hypot(p.ix, p.iy);
  if (len < .1) return;
  p.vx += p.ix / len * 520; p.vy += p.iy / len * 520; p.cool = 1.5;
  burst(p.x, p.y, '#fff6dc', 10, 120);
  beep(220, .18, 'sawtooth', p.bot ? .02 : .05, 'dash');
}

function render() {
  const list = [...players.values()].sort((a, b) => b.score - a.score);
  const top = list[0]?.score;
  $('list').replaceChildren(...list.map(p => {
    const li = document.createElement('li'), name = document.createElement('span'), score = document.createElement('b');
    li.style.borderColor = COLORS[p.color];
    name.textContent = (top && p.score === top ? '👑 ' : p.bot ? '🤖 ' : '') + p.name.replace('Bot ', '');
    li.title = p.name;
    score.textContent = p.score;
    li.append(name);
    li.append(score);
    return li;
  }));
  const bots = list.filter(p => p.bot).length;
  $('start').disabled = state !== 'idle' || players.size < 2;
  socket.emit('status', { canStart: !$('start').disabled });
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
  if (p) { p.color = +$('color').value; p.pattern = $('pattern').value; render(); }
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
    const a = i++ / players.size * Math.PI * 2;
    Object.assign(p, { x: Math.cos(a) * 250, y: Math.sin(a) * 250, vx:0, vy:0, fx: -Math.cos(a), fy: -Math.sin(a), cool:0, think:0, fall:0, alive:true });
    if (p.bot) p.ix = p.iy = 0;
  }
  radius = ARENA; state = 'count'; count = 3; message = '3'; particles = []; beep(440, .1, 'square', .05, 'count'); render();
}

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 7, v = speed * (.3 + Math.random());
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color, size: 3 + Math.random() * 5 });
  }
}

function update(dt) {
  clock += dt; shake = Math.max(0, shake - dt * 30);
  for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt * 1.3; }
  particles = particles.filter(q => q.life > 0);
  for (const p of players.values()) if (!p.alive && p.fall > 0) {
    p.fall = Math.max(0, p.fall - dt * 1.6); p.x += p.vx * dt * .5; p.y += p.vy * dt * .5;
  }

  if (state === 'count') {
    const before = Math.ceil(count); count -= dt;
    if (count <= 0) { state = 'play'; message = ''; beep(880, .3, 'square', .05, 'go'); }
    else if (Math.ceil(count) !== before) { message = String(Math.ceil(count)); beep(440, .1, 'square', .05, 'count'); }
    return;
  }
  if (state !== 'play') return;

  radius = Math.max(110, radius - 7 * dt);
  const live = [...players.values()].filter(p => p.alive);
  const drag = Math.exp(-2.2 * dt);
  for (const p of live) {
    if (p.bot) thinkBot(p, live.filter(o => o !== p), radius, $('level').value, dt, dash);
    p.vx = (p.vx + p.ix * 750 * dt) * drag; p.vy = (p.vy + p.iy * 750 * dt) * drag;
    p.x += p.vx * dt; p.y += p.vy * dt; p.cool = Math.max(0, p.cool - dt);
    if (Math.hypot(p.ix, p.iy) > .1) { p.fx = p.ix; p.fy = p.iy; }
    if (p.cool > 1.2) particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: .4, color: COLORS[p.color], size: R * .9 });
  }
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    if (d >= R * 2) continue;
    const nx = dx / d, ny = dy / d, push = (R * 2 - d) / 2;
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel > 0) { const k = rel * 1.15; a.vx -= nx*k; a.vy -= ny*k; b.vx += nx*k; b.vy += ny*k; }
    if (rel > 180) { burst(a.x + nx * R, a.y + ny * R, '#fff', 8, 160); shake = Math.min(10, rel / 50); beep(140, .1, 'square', .05, 'bump'); }
  }
  for (const p of live) if (Math.hypot(p.x, p.y) > radius) {
    p.alive = false; p.fall = 1; burst(p.x, p.y, COLORS[p.color], 24, 220); shake = 10; beep(320, .4, 'sine', .1, 'fall');
  }
  const left = [...players.values()].filter(p => p.alive);
  if (left.length <= 1) {
    state = 'idle';
    if (left[0]) {
      left[0].score++; message = `${left[0].name} menang!`;
      for (let i = 0; i < MAX; i++) burst(left[0].x, left[0].y, COLORS[i], 14, 320);
      [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, .25, 'triangle', .1, 'win'), i * 140));
    } else message = 'Seri!';
    render();
  }
}

/* ---------- gambar ---------- */
function disc(x, y, r, fill) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }

function label(text, x, y, size, color = '#fff6dc') {
  g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.textAlign = 'center';
  g.lineJoin = 'round'; g.lineWidth = size / 4; g.strokeStyle = '#0b2430';
  g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
}

function ball(p) {
  const s = p.alive ? 1 : p.fall;
  g.save(); g.translate(p.x, p.y); g.scale(s, s); g.globalAlpha = s;
  g.fillStyle = '#0004'; g.beginPath(); g.ellipse(4, 12, R, R * .8, 0, 0, 7); g.fill();
  drawSkin(g, R, COLORS[p.color], p.pattern);
  // mata melihat ke arah gerak
  const len = Math.hypot(p.fx, p.fy) || 1, ux = p.fx / len, uy = p.fy / len;
  for (const side of [-1, 1]) {
    const ex = ux * 9 - uy * side * 9, ey = uy * 9 + ux * side * 9;
    disc(ex, ey, 7, '#fff'); disc(ex + ux * 3, ey + uy * 3, 3.5, '#0b2430');
  }
  if (p.alive && state === 'play') {   // lingkaran isi ulang seruduk
    g.strokeStyle = p.cool ? '#ffffff66' : '#fff6dc'; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - p.cool / 1.5)); g.stroke();
  }
  g.restore();
}

function draw() {
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  const s = Math.min(w, h) / (ARENA * 2 + 100);
  g.scale(dpr, dpr);
  g.translate(w / 2 + (Math.random() - .5) * shake, h / 2 + (Math.random() - .5) * shake); g.scale(s, s);

  // gelombang air di sekeliling arena
  g.strokeStyle = '#ffffff14'; g.lineWidth = 6;
  for (let i = 0; i < 4; i++) {
    const t = (clock * .25 + i / 4) % 1;
    g.globalAlpha = 1 - t; g.beginPath(); g.arc(0, 0, radius + 15 + t * 90, 0, 7); g.stroke();
  }
  g.globalAlpha = 1;

  disc(0, 18, radius + 10, '#0005');
  disc(0, 10, radius + 8, '#9c5a2c');
  const sand = g.createRadialGradient(0, 0, 20, 0, 0, radius);
  sand.addColorStop(0, '#ffe2ad'); sand.addColorStop(1, '#dcab68');
  disc(0, 0, radius, sand);
  g.strokeStyle = '#a9703f33'; g.lineWidth = 3;
  for (let r = radius - 50; r > 30; r -= 60) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  // tali ring merah-putih
  g.lineWidth = 14;
  g.strokeStyle = '#fff6dc'; g.beginPath(); g.arc(0, 0, radius, 0, 7); g.stroke();
  g.strokeStyle = '#e2483d'; g.setLineDash([30, 30]); g.beginPath(); g.arc(0, 0, radius, 0, 7); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#fff6dc99'; g.fillRect(-55, -40, 30, 8); g.fillRect(25, -40, 30, 8);

  for (const p of players.values()) if (!p.alive && p.fall > 0) ball(p);
  for (const q of particles) { g.globalAlpha = Math.max(0, q.life); disc(q.x, q.y, q.size * q.life, q.color); }
  g.globalAlpha = 1;
  const live = [...players.values()].filter(p => p.alive).sort((a, b) => a.y - b.y);
  for (const p of live) ball(p);
  for (const p of live) label(p.id === 'keyboard' ? '▼ Kamu' : p.name, p.x, p.y - R - 12, 20, COLORS[p.color]);

  if (message) label(message, 0, state === 'count' ? 40 : 14, state === 'count' ? 120 : 42, '#ffc83d');
}

render();
(function loop(now) {
  update(Math.min((now - last) / 1000, .033) || 0); last = now; draw(); requestAnimationFrame(loop);
})(last);
