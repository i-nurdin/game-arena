const socket = io(location.pathname.startsWith('/bom-oper/') ? '/bom-oper' : '/'), c = document.getElementById('c'), g = c.getContext('2d');
const $ = id => document.getElementById(id);
const R = 28, W = 960, H = 700, MAX = 8, players = new Map();
// Tiang di dalam arena, tempat berkelit dari si pemegang bom.
const PILLARS = [[-220, -140], [220, -140], [-220, 140], [220, 140], [0, 0]].map(([x, y]) => ({ x, y, r: 42 }));
const bomb = { holder: null, from: null, fuse: 0, total: 1, wait: 0, guard: 0, tick: 0 };
let state = 'idle', count = 0, clock = 0, shake = 0, last = performance.now();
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
  players.set(p.id, { ...p, x:0, y:0, vx:0, vy:0, ix:0, iy:0, fx:0, fy:1, cool:0, think:0, stun:0, score:0, alive:false });
  beep(660, .12, 'triangle', .05, 'join'); render();
});
socket.on('left', p => { players.delete(p.id); render(); });
socket.on('move', m => { const p = players.get(m.id); if (p) { p.ix = m.x; p.iy = m.y; } });
socket.on('skin', s => { const p = players.get(s.id); if (p) { p.color = s.color; p.pattern = s.pattern; render(); } });
socket.on('start', () => start());
socket.on('dash', ({ id }) => { const p = players.get(id); if (p) dash(p); });

function dash(p) {
  if (state !== 'play' || !p.alive || p.cool > 0 || p.stun > 0) return;
  const len = Math.hypot(p.ix, p.iy);
  if (len < .1) return;
  p.vx += p.ix / len * 460; p.vy += p.iy / len * 460; p.cool = 1.5;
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
    Object.assign(p, { x: Math.cos(a) * 370, y: Math.sin(a) * 260, vx:0, vy:0, fx: -Math.cos(a), fy: -Math.sin(a), cool:0, think:0, stun:0, alive:true });
    if (p.bot) p.ix = p.iy = 0;
  }
  Object.assign(bomb, { holder: null, from: null, wait: 0, guard: 0 });
  state = 'count'; count = 3; message = '3'; particles = []; beep(440, .1, 'square', .05, 'count'); render();
}

const alive = () => [...players.values()].filter(p => p.alive);

// Bom baru jatuh ke pemain acak. Makin sedikit yang tersisa, makin pendek sumbunya.
function giveBomb() {
  const live = alive(), p = live[Math.random() * live.length | 0];
  const fuse = 8 + Math.random() * 5 + Math.min(live.length, 6);
  Object.assign(bomb, { holder: p, from: null, fuse, total: fuse, guard: 0, tick: 0 });
  p.stun = 1; message = '';
  burst(p.x, p.y, '#ffc83d', 18, 180); beep(330, .2, 'square', .05, 'pass');
}

function pass(to) {
  bomb.from = bomb.holder; bomb.holder = to; bomb.guard = 1.2;
  to.stun = .6;   // penerima kaget sebentar, pengoper sempat kabur
  burst(to.x, to.y, '#ffc83d', 12, 170); shake = 6; beep(520, .12, 'square', .07, 'pass');
}

function explode() {
  const p = bomb.holder;
  p.alive = false; bomb.holder = bomb.from = null;
  burst(p.x, p.y, '#ffc83d', 40, 380); burst(p.x, p.y, '#ff5d5d', 30, 260); burst(p.x, p.y, COLORS[p.color], 20, 200);
  shake = 30; beep(90, .6, 'sawtooth', .12, 'bomb');
  // Yang dekat ledakan terlempar.
  for (const o of alive()) {
    const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (d < 260) { const k = (260 - d) * 3; o.vx += dx / d * k; o.vy += dy / d * k; }
  }
  message = `${p.name} meledak!`; bomb.wait = 2;
}

function finish() {
  const left = alive();
  state = 'idle'; bomb.holder = bomb.from = null;
  if (left[0]) {
    left[0].score++; message = `${left[0].name} menang!`;
    for (let i = 0; i < MAX; i++) burst(left[0].x, left[0].y, COLORS[i], 14, 320);
    [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, .25, 'triangle', .1, 'win'), i * 140));
  } else message = 'Seri!';
  render();
}

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 7, v = speed * (.3 + Math.random());
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color, size: 3 + Math.random() * 5 });
  }
}

// Dinding dan tiang memantulkan sedikit.
function collide(p) {
  const mx = W / 2 - R, my = H / 2 - R;
  if (Math.abs(p.x) > mx) { p.x = Math.sign(p.x) * mx; p.vx *= -.4; }
  if (Math.abs(p.y) > my) { p.y = Math.sign(p.y) * my; p.vy *= -.4; }
  for (const o of PILLARS) {
    const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 1, min = R + o.r;
    if (d >= min) continue;
    const nx = dx / d, ny = dy / d, into = p.vx * nx + p.vy * ny;
    p.x = o.x + nx * min; p.y = o.y + ny * min;
    if (into < 0) { p.vx -= nx * into * 1.3; p.vy -= ny * into * 1.3; }
  }
}

function update(dt) {
  clock += dt; shake = Math.max(0, shake - dt * 30);
  for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt * 1.3; }
  particles = particles.filter(q => q.life > 0);

  if (state === 'count') {
    const before = Math.ceil(count); count -= dt;
    if (count <= 0) { state = 'play'; beep(880, .3, 'square', .05, 'go'); giveBomb(); }
    else if (Math.ceil(count) !== before) { message = String(Math.ceil(count)); beep(440, .1, 'square', .05, 'count'); }
    return;
  }
  if (state !== 'play') return;

  const live = alive();
  if (live.length <= 1) return finish();
  // Pemegang bom keluar di tengah ronde: bom pindah ke pemain lain.
  if (bomb.holder && players.get(bomb.holder.id) !== bomb.holder) bomb.holder = null, bomb.wait = 1;

  const drag = Math.exp(-3 * dt);
  for (const p of live) {
    p.stun = Math.max(0, p.stun - dt); p.cool = Math.max(0, p.cool - dt);
    if (p.bot) thinkBot(p, live.filter(o => o !== p), bomb, $('level').value, dt, dash);
    // Pemegang bom sedikit lebih kencang supaya bisa mengejar.
    const power = p.stun > 0 ? 0 : p === bomb.holder ? 1120 : 860;
    p.vx = (p.vx + p.ix * power * dt) * drag; p.vy = (p.vy + p.iy * power * dt) * drag;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (Math.hypot(p.ix, p.iy) > .1) { p.fx = p.ix; p.fy = p.iy; }
    if (p.cool > 1.2) particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: .4, color: COLORS[p.color], size: R * .9 });
  }
  bomb.guard = Math.max(0, bomb.guard - dt);
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    if (d >= R * 2) continue;
    const nx = dx / d, ny = dy / d, push = (R * 2 - d) / 2;
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel > 0) { a.vx -= nx*rel; a.vy -= ny*rel; b.vx += nx*rel; b.vy += ny*rel; }
    if (rel > 220) beep(260, .08, 'sine', .03, 'bump');
    const other = a === bomb.holder ? b : b === bomb.holder ? a : null;
    // Bom tidak bisa langsung dikembalikan ke orang yang baru mengopernya.
    if (other && bomb.holder.stun <= 0 && !(other === bomb.from && bomb.guard > 0)) pass(other);
  }
  for (const p of live) collide(p);

  if (bomb.holder) {
    bomb.fuse -= dt; bomb.tick -= dt;
    if (bomb.tick <= 0) {   // detak makin cepat menjelang meledak
      bomb.tick = .12 + .7 * Math.max(0, bomb.fuse / bomb.total);
      beep(1200, .05, 'square', .02, 'tick');
    }
    if (bomb.fuse <= 0) explode();
  } else if ((bomb.wait -= dt) <= 0) giveBomb();
}

/* ---------- gambar ---------- */
function disc(x, y, r, fill) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }

function label(text, x, y, size, color = '#fff6dc') {
  g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.textAlign = 'center';
  g.lineJoin = 'round'; g.lineWidth = size / 4; g.strokeStyle = '#160f24';
  g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
}

function ball(p) {
  g.save(); g.translate(p.x, p.y);
  g.fillStyle = '#0004'; g.beginPath(); g.ellipse(4, 12, R, R * .8, 0, 0, 7); g.fill();
  drawSkin(g, R, COLORS[p.color], p.pattern);
  // mata melihat ke arah gerak
  const len = Math.hypot(p.fx, p.fy) || 1, ux = p.fx / len, uy = p.fy / len;
  for (const side of [-1, 1]) {
    const ex = ux * 9 - uy * side * 9, ey = uy * 9 + ux * side * 9;
    disc(ex, ey, 7, '#fff'); disc(ex + ux * 3, ey + uy * 3, 3.5, '#0b2430');
  }
  if (state === 'play') {   // lingkaran isi ulang lari cepat
    g.strokeStyle = p.cool ? '#ffffff66' : '#fff6dc'; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - p.cool / 1.5)); g.stroke();
  }
  g.restore();
}

function drawBomb(p) {
  const left = Math.max(0, bomb.fuse / bomb.total), urgent = 1 - left;
  const pulse = 1 + Math.sin(clock * (8 + urgent * 30)) * .08 * (1 + urgent);
  // lingkaran bahaya di bawah pemegang
  g.strokeStyle = '#ff5d5d'; g.lineWidth = 6; g.setLineDash([14, 10]); g.lineDashOffset = -clock * 40;
  g.beginPath(); g.arc(p.x, p.y, R + 16, 0, 7); g.stroke(); g.setLineDash([]);
  g.save(); g.translate(p.x, p.y - R - 46); g.scale(pulse, pulse);
  disc(0, 0, 22, urgent > .7 && Math.sin(clock * 22) > 0 ? '#e2483d' : '#1b1b26');
  disc(-7, -8, 5, '#ffffff66');
  g.strokeStyle = '#e9c58a'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(8, -20); g.quadraticCurveTo(14, -36, 28, -32); g.stroke();
  disc(28, -32, 6 + Math.random() * 4, '#ffc83d'); disc(28, -32, 3, '#fff');
  g.restore();
}

function draw() {
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  const s = Math.min(w / (W + 60), h / (H + 150));
  g.scale(dpr, dpr);
  g.translate(w / 2 + (Math.random() - .5) * shake, h / 2 + 20 * s + (Math.random() - .5) * shake); g.scale(s, s);

  // lantai kotak-kotak dengan pagar
  g.fillStyle = '#0006'; g.fillRect(-W / 2 - 14, -H / 2, W + 28, H + 30);
  g.fillStyle = '#ffc83d'; g.fillRect(-W / 2 - 14, -H / 2 - 14, W + 28, H + 28);
  for (let x = 0; x < W / 80; x++) for (let y = 0; y < H / 70; y++) {
    g.fillStyle = (x + y) % 2 ? '#5d4a86' : '#54427a';
    g.fillRect(-W / 2 + x * 80, -H / 2 + y * 70, 80, 70);
  }
  for (const o of PILLARS) {
    disc(o.x + 6, o.y + 14, o.r, '#0005'); disc(o.x, o.y, o.r, '#9c5a2c'); disc(o.x, o.y - 6, o.r - 8, '#d99a5b');
  }

  const live = alive().sort((a, b) => a.y - b.y);
  for (const p of live) ball(p);
  for (const q of particles) { g.globalAlpha = Math.max(0, q.life); disc(q.x, q.y, q.size * q.life, q.color); }
  g.globalAlpha = 1;
  for (const p of live) label(p.id === 'keyboard' ? '▼ Kamu' : p.name, p.x, p.y + R + 26, 20, COLORS[p.color]);
  if (bomb.holder) drawBomb(bomb.holder);

  if (message) label(message, 0, state === 'count' ? 40 : -H / 2 + 80, state === 'count' ? 120 : 42, '#ffc83d');
}

render();
(function loop(now) {
  update(Math.min((now - last) / 1000, .033) || 0); last = now; draw(); requestAnimationFrame(loop);
})(last);
