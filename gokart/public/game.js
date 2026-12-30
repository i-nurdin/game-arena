const socket = io(location.pathname.startsWith('/gokart/') ? '/gokart' : '/'), c = document.getElementById('c'), g = c.getContext('2d');
const $ = id => document.getElementById(id);
const MAX = 8, players = new Map();
const ITEMS = { turbo: '⚡', pisang: '🍌' };
// Setelah pembalap pertama finis, sisanya diberi waktu sekian detik.
const GRACE = 30;
let state = 'idle', clock = 0, laps = 3, deadline = 0, results = null;
let message = 'Scan QR atau tambah bot', bananas = [], last = performance.now();

/* ---------- trek: titik kontrol dihaluskan dengan Catmull-Rom ---------- */
const TRACKS = {
  pendek: { w: 1950, h: 1450, points: [[350,350],[950,250],[1550,350],[1700,800],[1450,1200],[950,1000],[450,1200],[250,750]] },
  sedang: { w: 2900, h: 2100, points: [[300,300],[1100,220],[1800,350],[2300,250],[2600,700],[2200,1050],[2500,1550],[1900,1800],[1300,1400],[700,1750],[250,1350],[500,850]] },
  panjang: { w: 4200, h: 3050, points: [[300,300],[1100,220],[1900,450],[2700,220],[3500,300],[3900,800],[3300,1200],[3900,1700],[3700,2500],[3000,2750],[2500,2250],[2000,1750],[1450,2100],[1600,2700],[800,2800],[300,2300],[750,1750],[300,1250],[600,750]] },
};
let W, H, track, N, road, boxes;
function setTrack(key) {
  const { w, h, points } = TRACKS[key];
  W = w; H = h;
  track = points.flatMap((p1, i) => {
    const at = k => points[(i + k + points.length) % points.length], p0 = at(-1), p2 = at(1), p3 = at(2);
    return Array.from({ length: 16 }, (_, s) => { const t = s / 16; return [0, 1].map(d =>
      .5 * (2*p1[d] + (p2[d]-p0[d])*t + (2*p0[d]-5*p1[d]+4*p2[d]-p3[d])*t*t + (3*p1[d]-p0[d]-3*p2[d]+p3[d])*t*t*t)); });
  });
  N = track.length; road = new Path2D();
  track.forEach(([x, y], i) => i ? road.lineTo(x, y) : road.moveTo(x, y)); road.closePath();
  // Empat kotak item tersebar merata.
  boxes = [.16, .39, .65, .86].map(f => { const [x, y] = track[Math.round(N * f)]; return { x, y, wait: 0 }; });
}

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
function setSkin(p, want, pattern) {
  const used = new Set([...players.values()].filter(o => o.id !== p.id).map(o => o.color));
  p.color = used.has(want) ? COLORS.findIndex((_, i) => !used.has(i)) : want;
  p.pattern = pattern;
  if (p.id === 'keyboard') $('color').value = p.color;
  else if (!p.bot && p.color !== want) socket.emit('color', { id: p.id, color: p.color });
}
// Posisi start: dua baris berselang-seling di belakang garis.
function place(p, n) {
  const [x, y] = track[0], a = Math.atan2(track[1][1] - y, track[1][0] - x);
  const side = (n % 2 ? 1 : -1) * 45, back = Math.floor(n / 2) * 70;
  Object.assign(p, { x: x - Math.sin(a)*side - Math.cos(a)*back, y: y + Math.cos(a)*side - Math.sin(a)*back,
    a, v: 0, idx: 0, progress: 0, item: null, boost: 0, spin: 0, time: 0, think: 0, lane: 0, racing: true });
}
const racers = () => [...players.values()].filter(p => p.racing);
const ranking = () => racers().sort((a, b) => (a.time || 1e9) - (b.time || 1e9) || b.progress - a.progress);
const lap = p => Math.max(1, Math.min(laps, Math.floor(p.progress / N) + 1));

socket.on('connect', () => {
  players.clear(); state = 'idle'; results = null; bananas = []; message = 'Scan QR atau tambah bot';
  render(); socket.emit('host', { code: sessionStorage.party });
});
socket.on('room', r => { sessionStorage.party = r.code; $('qr').src = r.qr; $('code').textContent = r.code; $('url').textContent = r.url; });
socket.on('joined', d => {
  const p = { ...d, ix: 0, iy: 0, wins: 0, racing: false };
  if (p.bot) {   // bot pilih warna yang belum dipakai
    const used = new Set([...players.values()].map(o => o.color));
    const spare = COLORS.map((_, i) => i).filter(i => !used.has(i));
    const patterns = Object.keys(PATTERNS);
    setSkin(p, spare[Math.random() * spare.length | 0] ?? p.slot, patterns[Math.random() * patterns.length | 0]);
  } else if (p.id === 'keyboard') setSkin(p, +$('color').value, $('pattern').value);
  else setSkin(p, p.color, p.pattern);
  players.set(p.id, p);   // yang telat gabung ikut balapan berikutnya
  beep(660, .12, 'triangle', .05, 'join'); render();
});
socket.on('left', ({ id }) => {
  if (!players.delete(id)) return;
  if (state !== 'idle' && !racers().length) { state = 'idle'; bananas = []; message = 'Scan QR atau tambah bot'; }
  render();
});
socket.on('move', m => { const p = players.get(m.id); if (p) { p.ix = m.x; p.iy = m.y; } });
socket.on('skin', s => { const p = players.get(s.id); if (p) { setSkin(p, s.color, s.pattern); render(); } });
socket.on('start', () => start());
socket.on('dash', ({ id }) => { const p = players.get(id); if (p) useItem(p); });

function useItem(p) {
  if (state !== 'play' || !p.racing || p.time || !p.item) return;
  if (p.item === 'turbo') { p.boost = 1.5; beep(520, .35, 'sawtooth', p.bot ? .02 : .05, 'turbo'); }
  else { bananas.push({ x: p.x - Math.cos(p.a) * 60, y: p.y - Math.sin(p.a) * 60 }); beep(220, .15, 'sine', .08, 'banana'); }
  p.item = null;
}

function render() {
  const order = state === 'idle' ? [...players.values()].sort((a, b) => b.wins - a.wins) : [...ranking(), ...[...players.values()].filter(p => !p.racing)];
  $('list').replaceChildren(...order.map(p => {
    const li = document.createElement('li'), name = document.createElement('span'), wins = document.createElement('em'), score = document.createElement('b');
    li.style.borderColor = COLORS[p.color];
    name.textContent = (p.bot ? '🤖 ' : '') + p.name.replace('Bot ', '');
    wins.textContent = p.wins ? `🏆${p.wins}` : '';
    score.textContent = state === 'idle' ? '' : !p.racing ? 'tunggu' : p.time ? '🏁' : `${lap(p)}/${laps}`;
    li.append(name, wins, score);
    return li;
  }));
  const bots = order.filter(p => p.bot).length;
  $('start').disabled = state !== 'idle' || !players.size;
  const racing = state !== 'idle';
  $('track').disabled = $('laps').disabled = racing;
  const text = id => $(id).options[$(id).selectedIndex].text;
  socket.emit('status', { canStart: !$('start').disabled, info: { track: text('track'), laps: text('laps'), racing } });
  $('addBot').disabled = players.size >= MAX;
  $('removeBot').disabled = !bots;
  const kb = players.has('keyboard');
  $('keyboard').textContent = kb ? '⌨️ Keluar dari balapan' : '⌨️ Main pakai keyboard';
  $('keyboard').disabled = !kb && players.size >= MAX;
  $('skinRow').hidden = !kb;
}

/* ---------- tombol & keyboard ---------- */
$('addBot').onclick = () => socket.emit('addLocal', { bot: true });
$('removeBot').onclick = () => socket.emit('removeBot');
$('keyboard').onclick = () => players.has('keyboard') ? socket.emit('removeKeyboard') : socket.emit('addLocal', {});
$('start').onclick = start;
// Sirkuit dan jumlah lap, diingat untuk lain kali.
for (const id of ['track', 'laps']) {
  const el = $(id), saved = localStorage['gokart_' + id];
  if ([...el.options].some(o => o.value === saved)) el.value = saved;
  el.onchange = () => {
    localStorage['gokart_' + id] = el.value;
    if (id === 'track') { setTrack(el.value); results = null; bananas = []; message = players.size ? '' : 'Scan QR atau tambah bot'; }
    render();
  };
}
setTrack($('track').value);
// HP master menekan tombol: maju ke pilihan berikutnya.
socket.on('setup', ({ key }) => {
  const el = $(key);
  if (state !== 'idle') return;
  el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
  el.onchange();
});
// Skin pemain keyboard, diingat untuk lain kali.
COLORS.forEach((hex, i) => $('color').add(new Option(['Merah','Biru','Kuning','Hijau','Ungu','Jingga','Pink','Putih','Toska','Nila'][i], i)));
for (const [key, text] of Object.entries(PATTERNS)) $('pattern').add(new Option(text, key));
$('color').value = localStorage.kbColor || 0; $('pattern').value = localStorage.kbPattern || 'polos';
$('color').onchange = $('pattern').onchange = () => {
  localStorage.kbColor = $('color').value; localStorage.kbPattern = $('pattern').value;
  const p = players.get('keyboard');
  if (p) { setSkin(p, +$('color').value, $('pattern').value); render(); }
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
  p.ix = Math.sign(x); p.iy = Math.sign(y);
}
addEventListener('keydown', e => {
  const p = players.get('keyboard');
  if (!p) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) useItem(p); }
  else if (KEYS[e.code]) { e.preventDefault(); held.add(e.code); steer(); }
});
addEventListener('keyup', e => { if (held.delete(e.code)) steer(); });
addEventListener('blur', () => { held.clear(); steer(); });

/* ---------- balapan ---------- */
function start() {
  if (state !== 'idle' || !players.size) return;
  [...players.values()].forEach(place);
  laps = +$('laps').value;
  bananas = []; boxes.forEach(b => b.wait = 0); results = null; deadline = 0;
  state = 'count'; clock = -3; message = ''; beep(440, .1, 'square', .05, 'count'); render();
}

function finish() {
  state = 'idle'; bananas = [];
  results = ranking();
  const winner = results[0];
  if (winner?.time) { if (results.length > 1) winner.wins++; message = `${winner.name} juara!`; }
  [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, .25, 'triangle', .1, 'win'), i * 140));
  render();
}

let listTimer = 0;
function update(dt) {
  if (state === 'idle') return;
  const before = Math.ceil(-clock); clock += dt;
  if (state === 'count') {
    if (clock >= 0) { state = 'play'; beep(880, .3, 'square', .05, 'go'); }
    else if (Math.ceil(-clock) !== before) beep(440, .1, 'square', .05, 'count');
    return;
  }
  const list = racers();
  boxes.forEach(b => b.wait = Math.max(0, b.wait - dt));
  for (const p of list) {
    let best = p.idx, dist = Infinity;
    for (let k = -6; k <= 12; k++) {
      const j = (p.idx + k + N) % N, d = Math.hypot(p.x - track[j][0], p.y - track[j][1]);
      if (d < dist) { dist = d; best = j; }
    }
    if (dist < 200) { let step = best - p.idx; if (step > N/2) step -= N; if (step < -N/2) step += N; p.progress += step; p.idx = best; }
    if (p.bot) thinkBot(p, track, $('level').value, dt, useItem);
    // Yang sudah finis meluncur pelan sampai berhenti.
    const turn = p.time ? 0 : p.ix, gas = p.time ? 0 : Math.max(0, -p.iy), brake = p.time ? 0 : Math.max(0, p.iy);
    p.boost = Math.max(0, p.boost - dt); p.spin = Math.max(0, p.spin - dt);
    const top = p.bot ? BOT_LEVELS[$('level').value].speed : 1;   // tingkat bot membatasi laju puncaknya
    const max = p.boost ? 620 : dist > 110 ? 160 : 420 * top;
    if (p.spin) { p.a += 12 * dt; p.v *= Math.exp(-3 * dt); }
    else {
      p.v += (320 * (p.boost ? 1 : gas) - 450 * brake) * dt;
      p.a += turn * 2.8 * dt * Math.max(-1, Math.min(1, p.v / 150));
    }
    p.v *= Math.exp(-(gas ? .25 : 1.2) * dt);
    p.v = Math.max(-150, p.v > max ? p.v - (p.v - max) * Math.min(1, 4*dt) : p.v);
    p.x = Math.max(0, Math.min(W, p.x + Math.cos(p.a) * p.v * dt));
    p.y = Math.max(0, Math.min(H, p.y + Math.sin(p.a) * p.v * dt));
    for (const b of boxes) if (!b.wait && !p.item && !p.time && Math.hypot(p.x-b.x, p.y-b.y) < 60) {
      b.wait = 4; p.item = Math.random() < .5 ? 'turbo' : 'pisang'; if (!p.bot) beep(990, .2, 'triangle', .08, 'item');
    }
    bananas = bananas.filter(b => { const hit = Math.hypot(p.x-b.x, p.y-b.y) < 34; if (hit) { p.spin = 1; beep(140, .3, 'sawtooth', .06, 'slip'); } return !hit; });
    if (!p.time && p.progress >= N * laps) { p.time = clock; deadline ||= clock + GRACE; beep(784, .2, 'triangle', .08, 'finish'); }
  }
  list.forEach((a, n) => list.slice(n + 1).forEach(b => {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    if (d < 44) { const q = (44 - d) / 2 / d; a.x -= dx*q; a.y -= dy*q; b.x += dx*q; b.y += dy*q; }
  }));
  if ((listTimer -= dt) <= 0) { listTimer = .4; render(); }
  if (list.every(p => p.time) || (deadline && clock >= deadline)) finish();
}

/* ---------- gambar ---------- */
function label(text, x, y, size, color = '#fff6dc') {
  g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.textAlign = 'center';
  g.lineJoin = 'round'; g.lineWidth = size / 4; g.strokeStyle = '#132016';
  g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
}

function kart(p) {
  g.save(); g.translate(p.x, p.y); g.rotate(p.a);
  g.fillStyle = '#111'; for (const [x, y] of [[-26,-24],[10,-24],[-26,13],[10,13]]) g.fillRect(x, y, 17, 11);
  g.fillStyle = COLORS[p.color]; g.fillRect(-28, -16, 58, 32);
  g.fillStyle = '#fff'; g.fillRect(18, -10, 8, 20);
  g.translate(-4, 0); g.rotate(Math.PI / 2); drawSkin(g, 14, COLORS[p.color], p.pattern);   // helm pembalap
  g.restore();
}

function world() {
  g.lineJoin = 'round';
  g.strokeStyle = '#fff6dc'; g.lineWidth = 236; g.stroke(road);
  g.strokeStyle = '#555b66'; g.lineWidth = 220; g.stroke(road);
  g.setLineDash([30, 40]); g.strokeStyle = '#ffffff66'; g.lineWidth = 5; g.stroke(road); g.setLineDash([]);
  const [x, y] = track[0];
  g.save(); g.translate(x, y); g.rotate(Math.atan2(track[1][1]-y, track[1][0]-x));
  for (let i = 0; i < 22; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i+j) % 2 ? '#000' : '#fff'; g.fillRect(j*10 + 20, i*10 - 110, 10, 10); }
  g.restore();
  for (const b of boxes) if (!b.wait) { g.fillStyle = '#3ee6c4'; g.fillRect(b.x-22, b.y-22, 44, 44); label('?', b.x, b.y + 12, 34); }
  g.font = '34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000';
  for (const b of bananas) g.fillText('🍌', b.x, b.y);
  g.textBaseline = 'alphabetic';
  for (const p of racers()) kart(p);
}

// Layar dibagi untuk pemain asli; kalau cuma bot, kamera mengikuti pemimpin.
function race(w, h) {
  const humans = racers().filter(p => !p.bot), views = humans.length ? humans : ranking().slice(0, 1);
  const n = views.length, cols = n < 2 ? 1 : n < 5 ? 2 : n < 7 ? 3 : 4, rows = n < 3 ? 1 : 2;
  const vw = w / cols, vh = h / rows, order = ranking(), spare = cols * rows > n;
  views.forEach((p, i) => {
    const x = i % cols * vw, y = Math.floor(i / cols) * vh;
    g.save(); g.beginPath(); g.rect(x, y, vw, vh); g.clip();
    g.fillStyle = '#4c8c3f'; g.fillRect(x, y, vw, vh);
    g.translate(x + vw/2, y + vh*.68); const s = Math.min(vw, vh) / 650; g.scale(s, s);
    g.rotate(-p.a - Math.PI/2); g.translate(-p.x, -p.y); world(); g.restore();
    g.strokeStyle = COLORS[p.color]; g.lineWidth = 6; g.strokeRect(x+3, y+3, vw-6, vh-6);
    const size = Math.max(13, Math.min(24, vw / 18));
    g.textAlign = 'left';
    g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.lineWidth = 5; g.strokeStyle = '#000'; g.fillStyle = '#fff';
    [`${p.name} · posisi ${order.indexOf(p)+1}/${order.length}`, `Lap ${lap(p)}/${laps}  ${ITEMS[p.item] || ''}`].forEach((t, k) => {
      g.strokeText(t, x+14, y+30 + k*(size+6)); g.fillText(t, x+14, y+30 + k*(size+6));
    });
    if (p.time) label('Finis!', x+vw/2, y+vh/2, 56, '#ffc83d');
  });
  // Peta mini: mengisi kotak kosong kalau ada, selain itu kecil di atas tengah.
  const s = spare ? Math.min(vw / (W + 300), vh / (H + 300)) : Math.min(.07, w / W / 5);
  g.save();
  g.translate(spare ? n % cols * vw + (vw - W*s)/2 : w/2 - W*s/2, spare ? Math.floor(n / cols) * vh + (vh - H*s)/2 : h - H*s - 10);   // bawah, supaya tidak menutupi nama
  g.scale(s, s); g.lineJoin = 'round'; g.strokeStyle = '#ddd'; g.lineWidth = 90; g.stroke(road);
  for (const p of racers()) { g.fillStyle = COLORS[p.color]; g.beginPath(); g.arc(p.x, p.y, 80, 0, 7); g.fill(); }
  g.restore();
  if (deadline) label(`⏱ ${Math.ceil(deadline - clock)}`, w/2, h/2 - 20, 40, '#ff5d5d');
  if (clock < 1) label(clock < 0 ? String(Math.ceil(-clock)) : 'GO!', w/2, h/2 + 40, 120, '#ffc83d');
}

// Di luar balapan: seluruh trek plus hasil terakhir.
function overview(w, h) {
  g.fillStyle = '#4c8c3f'; g.fillRect(0, 0, w, h);
  const s = Math.min(w / (W + 200), h / (H + 200));
  g.save(); g.translate(w/2, h/2); g.scale(s, s); g.translate(-W/2, -H/2); world(); g.restore();
  const k = Math.min(1, w / 560, h / 560);
  g.save(); g.translate(w/2, h/2); g.scale(k, k);
  if (results) {
    const top = -(results.length * 44 + 100) / 2;
    g.fillStyle = '#132016ee'; g.fillRect(-260, top, 520, results.length * 44 + 110);
    label(results[0]?.time ? message : 'Balapan selesai', 0, top + 58, 44, '#ffc83d');
    results.forEach((p, i) => label(`${i + 1}. ${p.name} — ${p.time ? p.time.toFixed(1) + ' dtk' : 'belum finis'}`, 0, top + 110 + i * 44, 28, COLORS[p.color]));
  } else label(message, 0, 0, 44, '#ffc83d');
  g.restore();
}

function draw() {
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr);
  if (state === 'idle') overview(w, h); else race(w, h);
}

render();
(function loop(now) {
  update(Math.min((now - last) / 1000, .033) || 0); last = now; draw(); requestAnimationFrame(loop);
})(last);
