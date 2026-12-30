const socket = io(location.pathname.startsWith('/petak-petasan/') ? '/petak-petasan' : '/'), c = document.getElementById('c'), g = c.getContext('2d');
const $ = id => document.getElementById(id);
const MAX = 8, players = new Map();
// Petak arena. Posisi pemain dihitung dalam satuan petak.
const COLS = 17, ROWS = 13, T = 56, W = COLS * T, H = ROWS * T;
const STONE = 1, CRATE = 2, WATER = 3;
const FUSE = 2.4, FLAME = .5, FLOOD_AT = 60, FLOOD_STEP = .45;
// Tiga halaman kampung: # batu, + peti, . tanah kosong.
const MAPS = [
  ['#################', '#..++++.+.++++..#', '#.#+##++#++##+#.#', '#++++.+++++.++++#', '#+#+#+##+##+#+#+#', '#+++++++.+++++++#', '#..##++###++##..#', '#+++++++.+++++++#', '#+#+#+##+##+#+#+#', '#++++.+++++.++++#', '#.#+##++#++##+#.#', '#..++++.+.++++..#', '#################'],
  ['#################', '#..+++#...#+++..#', '#.+#++++#++++#+.#', '#++++#+++++#++++#', '#+##+++#+#+++##+#', '#++++#++.++#++++#', '#.+#+++#+#+++#+.#', '#++++#++.++#++++#', '#+##+++#+#+++##+#', '#++++#+++++#++++#', '#.+#++++#++++#+.#', '#..+++#...#+++..#', '#################'],
  ['#################', '#..++++++++++++.#', '#.##+#+###+#+##.#', '#++++#++++++#+++#', '#+##++++#++++##+#', '#++#++##+##++#++#', '#.+++++.#.+++++.#', '#++#++##+##++#++#', '#+##++++#++++##+#', '#+++#++++++#++++#', '#.##+#+###+#+##.#', '#.++++++++++++..#', '#################'],
];
// Titik mulai: empat pojok dulu, baru tengah sisi.
const SPAWNS = [[1, 1], [15, 11], [15, 1], [1, 11], [8, 1], [8, 11], [1, 6], [15, 6]];
// Urutan petak yang direndam air pasang: melingkar dari tepi ke tengah.
const SPIRAL = (() => {
  const out = [];
  for (let l = 1, r = COLS - 2, t = 1, b = ROWS - 2; l <= r && t <= b; l++, r--, t++, b--) {
    for (let x = l; x <= r; x++) out.push([x, t]);
    for (let y = t + 1; y <= b; y++) out.push([r, y]);
    if (t < b) for (let x = r - 1; x >= l; x--) out.push([x, b]);
    if (l < r) for (let y = b - 1; y > t; y--) out.push([l, y]);
  }
  return out;
})();
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

let grid = [], bombs = [], flames = new Map(), items = new Map(), particles = [];
let state = 'idle', count = 0, clock = 0, played = 0, flood = 0, floodWait = 0, ending = 0, shake = 0, round = 0, last = performance.now();
let message = 'Scan QR atau tambah bot';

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
  players.set(p.id, { ...p, x: 1, y: 1, ix: 0, iy: 0, fx: 0, fy: 1, think: 0, path: [], score: 0, alive: false });
  beep(660, .12, 'triangle', .05, 'join'); render();
});
socket.on('left', p => { players.delete(p.id); render(); });
socket.on('move', m => { const p = players.get(m.id); if (p) { p.ix = m.x; p.iy = m.y; } });
socket.on('skin', s => { const p = players.get(s.id); if (p) { p.color = s.color; p.pattern = s.pattern; render(); } });
socket.on('start', () => start());
socket.on('dash', ({ id }) => { const p = players.get(id); if (p) place(p); });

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
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) place(p); }
  else if (KEYS[e.code]) { e.preventDefault(); held.add(e.code); steer(); }
});
addEventListener('keyup', e => { if (held.delete(e.code)) steer(); });
addEventListener('blur', () => { held.clear(); steer(); });

/* ---------- arena ---------- */
const key = (x, y) => y * COLS + x;
const cellOf = p => [Math.round(p.x), Math.round(p.y)];
const bombAt = (x, y) => bombs.find(b => b.x === x && b.y === y);
const solid = (x, y) => grid[y]?.[x] !== 0 || !!bombAt(x, y);
const alive = () => [...players.values()].filter(p => p.alive);

// Petak yang kena kalau petasan di (x, y) meledak: melebar empat arah sampai terhalang.
function blastCells(x, y, range) {
  const cells = [[x, y]];
  for (const [dx, dy] of DIRS) for (let i = 1; i <= range; i++) {
    const nx = x + dx * i, ny = y + dy * i, t = grid[ny]?.[nx];
    if (t === undefined || t === STONE || t === WATER) break;
    cells.push([nx, ny]);
    if (t === CRATE || bombAt(nx, ny)) break;
  }
  return cells;
}

function build() {
  const map = MAPS[round++ % MAPS.length];
  grid = map.map(row => [...row].map(ch => ch === '#' ? STONE : ch === '+' ? CRATE : 0));
  // Beri ruang gerak di sekitar titik mulai.
  for (const [sx, sy] of SPAWNS) for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++)
    if (grid[y][x] === CRATE && Math.abs(x - sx) + Math.abs(y - sy) <= 2) grid[y][x] = 0;
  bombs = []; flames = new Map(); items = new Map(); particles = [];
  played = flood = floodWait = ending = 0;
}

/* ---------- ronde ---------- */
function start() {
  if (state !== 'idle' || players.size < 2) return;
  build();
  let i = 0;
  for (const p of players.values()) {
    const [x, y] = SPAWNS[i++];
    Object.assign(p, { x, y, fx: 0, fy: 1, max: 1, range: 1, speed: 3.6, think: 0, path: [], alive: true });
    if (p.bot) p.ix = p.iy = 0;
  }
  state = 'count'; count = 3; message = '3'; beep(440, .1, 'square', .05, 'count'); render();
}

function place(p) {
  if (state !== 'play' || !p.alive) return;
  const [x, y] = cellOf(p);
  if (bombAt(x, y) || flames.has(key(x, y)) || bombs.filter(b => b.owner === p).length >= p.max) return;
  bombs.push({ x, y, owner: p, range: p.range, t: FUSE, color: p.color });
  beep(300, .1, 'square', .05, 'place');
}

function explode(b) {
  const cells = blastCells(b.x, b.y, b.range);
  bombs.splice(bombs.indexOf(b), 1);
  for (const [x, y] of cells) {
    const k = key(x, y), other = bombAt(x, y);
    if (other) other.t = Math.min(other.t, .08);   // ledakan berantai
    if (grid[y][x] === CRATE) {
      grid[y][x] = 0;
      burst(x, y, '#c98b4a', 10, 3);
      const r = Math.random();   // isi peti
      if (r < .4) items.set(k, { x, y, type: r < .16 ? 'petasan' : r < .31 ? 'api' : 'sepatu', safe: FLAME });
    } else if (!(items.get(k)?.safe > 0)) items.delete(k);
    flames.set(k, { x, y, t: FLAME });
  }
  burst(b.x, b.y, '#ffc83d', 18, 6); burst(b.x, b.y, COLORS[b.color], 10, 4);
  shake = 10; beep(90, .5, 'sawtooth', .1, 'bomb');
}

function die(p, text) {
  p.alive = false; p.path = [];
  burst(p.x, p.y, COLORS[p.color], 30, 5); burst(p.x, p.y, '#fff6dc', 12, 4);
  if (state === 'play') { message = `${p.name} ${text}`; setTimeout(() => { if (state === 'play') message = ''; }, 1600); }
}

function rise() {
  const [x, y] = SPIRAL[flood++];
  if (grid[y][x] === STONE) return;
  grid[y][x] = WATER;
  items.delete(key(x, y)); flames.delete(key(x, y));
  bombs = bombs.filter(b => b.x !== x || b.y !== y);
  burst(x, y, '#8fd8ff', 8, 3); beep(180, .2, 'sine', .03, 'splash');
}

function finish() {
  const left = alive();
  state = 'idle'; bombs = []; flames.clear();
  if (left[0]) {
    left[0].score++; message = `${left[0].name} menang!`;
    for (let i = 0; i < MAX; i++) burst(left[0].x, left[0].y, COLORS[i], 14, 6);
    [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, .25, 'triangle', .1, 'win'), i * 140));
  } else message = 'Seri!';
  render();
}

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 7, v = speed * T * (.3 + Math.random());
    particles.push({ x: (x + .5) * T, y: (y + .5) * T, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color, size: 3 + Math.random() * 5 });
  }
}

/* ---------- gerak ---------- */
// Jalan di lorong petak. Belokan dibantu: pemain digeser ke tengah lorong sambil melaju.
function slide(p, a, dir, dist) {
  const b = a === 'x' ? 'y' : 'x', here = Math.round(p[a]), lane = Math.round(p[b]);
  const open = a === 'x' ? !solid(here + dir, lane) : !solid(lane, here + dir);
  if (!open && (p[a] - here) * dir >= 0) return false;
  const off = lane - p[b], fix = Math.min(Math.abs(off), dist);
  p[b] += Math.sign(off) * fix; dist -= fix;
  p[a] += dir * dist;
  if (!open && (p[a] - here) * dir > 0) p[a] = here;
  return true;
}

function walk(p, dt) {
  const m = Math.hypot(p.ix, p.iy);
  if (m < .25) return;
  p.fx = p.ix; p.fy = p.iy;
  const dist = p.speed * Math.min(1, m * 1.4) * dt;
  const first = Math.abs(p.ix) > Math.abs(p.iy) ? 'x' : 'y', second = first === 'x' ? 'y' : 'x';
  const sign = a => Math.sign(a === 'x' ? p.ix : p.iy);
  // Arah utama mentok? Coba arah sampingan dari stik.
  if (!slide(p, first, sign(first), dist) && Math.abs(second === 'x' ? p.ix : p.iy) > .35) slide(p, second, sign(second), dist);
}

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

  played += dt;
  if (played > FLOOD_AT && flood < SPIRAL.length && (floodWait -= dt) <= 0) {
    if (!flood) { message = 'Air pasang!'; setTimeout(() => { if (state === 'play') message = ''; }, 2000); }
    floodWait = FLOOD_STEP; rise();
  }

  // Petasan milik pemain yang sudah keluar tetap meledak.
  for (const b of bombs) b.t -= dt;
  let next;
  while ((next = bombs.find(b => b.t <= 0))) explode(next);
  for (const [k, f] of flames) if ((f.t -= dt) <= 0) flames.delete(k);
  for (const it of items.values()) it.safe -= dt;

  for (const p of alive()) {
    if (p.bot) thinkBot(p, $('level').value, dt);
    walk(p, dt);
    const [x, y] = cellOf(p), k = key(x, y), it = items.get(k);
    if (grid[y][x] === WATER) die(p, 'terbawa air!');
    else if (flames.has(k)) die(p, 'kena petasan!');
    else if (it) {
      if (it.type === 'petasan') p.max = Math.min(5, p.max + 1);
      else if (it.type === 'api') p.range = Math.min(6, p.range + 1);
      else p.speed = Math.min(5.6, p.speed + .5);
      items.delete(k); burst(x, y, '#fff6dc', 10, 2.5); beep(700, .15, 'triangle', .05, 'item');
    }
  }
  // Tunggu sebentar: yang terakhir masih bisa kena petasannya sendiri.
  if (alive().length <= 1 && (ending += dt) > 1.2) finish();
}

/* ---------- gambar ---------- */
function disc(x, y, r, fill) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
function box(x, y, w, h, r, fill) { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }

function label(text, x, y, size, color = '#fff6dc') {
  g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.textAlign = 'center';
  g.lineJoin = 'round'; g.lineWidth = size / 4; g.strokeStyle = '#160f24';
  g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
}

function tile(x, y) {
  const px = x * T, py = y * T, t = grid[y][x];
  g.fillStyle = (x + y) % 2 ? '#7fb356' : '#76aa4f'; g.fillRect(px, py, T, T);
  if (t === STONE) {   // batu kali berlumut
    box(px + 2, py + 6, T - 4, T - 6, 16, '#0004');
    box(px + 2, py + 2, T - 4, T - 6, 16, '#7d8392');
    box(px + 8, py + 6, T - 22, T - 26, 12, '#a3a9b8');
    disc(px + T - 15, py + T - 17, 6, '#5f8a45');
  } else if (t === CRATE) {   // peti kayu
    box(px + 3, py + 3, T - 6, T - 6, 6, '#8a5427');
    box(px + 7, py + 7, T - 14, T - 14, 3, '#d99a5b');
    g.strokeStyle = '#8a5427'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(px + 8, py + T - 8); g.lineTo(px + T - 8, py + 8); g.stroke();
  } else if (t === WATER) {
    g.fillStyle = '#2f7fb5'; g.fillRect(px, py, T, T);
    g.strokeStyle = '#bfeaff99'; g.lineWidth = 3;
    const o = Math.sin(clock * 3 + x + y) * 6;
    g.beginPath(); g.moveTo(px + 8, py + 26 + o / 2); g.quadraticCurveTo(px + 28, py + 14 + o, px + 48, py + 26 + o / 2); g.stroke();
  }
}

function drawItem(it) {
  const x = (it.x + .5) * T, y = (it.y + .5) * T + Math.sin(clock * 4 + it.x) * 3;
  disc(x, y, 20, '#fff6dc'); disc(x, y, 16, { petasan: '#4db8ff', api: '#ff7a3d', sepatu: '#9b6bd6' }[it.type]);
  label({ petasan: '+1', api: '🔥', sepatu: '👟' }[it.type], x, y + 7, 19);
}

// Petasan: gulungan kertas berwarna pemiliknya dengan sumbu menyala.
function drawBomb(b) {
  const urgent = 1 - Math.max(0, b.t / FUSE), pulse = 1 + Math.sin(clock * (8 + urgent * 26)) * .09 * (1 + urgent);
  g.save(); g.translate((b.x + .5) * T, (b.y + .5) * T);
  g.fillStyle = '#0004'; g.beginPath(); g.ellipse(2, 18, 19, 7, 0, 0, 7); g.fill();
  g.scale(pulse, 2 - pulse);
  box(-15, -14, 30, 34, 8, '#d8342c');
  box(-15, -6, 30, 8, 0, '#ffc83d'); box(-15, 8, 30, 8, 0, COLORS[b.color]);
  g.strokeStyle = '#4a2f1b'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, -14); g.quadraticCurveTo(2, -26, 13, -23); g.stroke();
  disc(13, -23, 4 + Math.random() * 4, '#ffc83d'); disc(13, -23, 2, '#fff');
  g.restore();
}

function ball(p) {
  const r = T * .38;
  g.save(); g.translate((p.x + .5) * T, (p.y + .5) * T);
  g.fillStyle = '#0004'; g.beginPath(); g.ellipse(3, 10, r, r * .7, 0, 0, 7); g.fill();
  drawSkin(g, r, COLORS[p.color], p.pattern);
  // mata melihat ke arah gerak
  const len = Math.hypot(p.fx, p.fy) || 1, ux = p.fx / len, uy = p.fy / len;
  for (const side of [-1, 1]) {
    const ex = ux * 7 - uy * side * 7, ey = uy * 7 + ux * side * 7;
    disc(ex, ey, 5.5, '#fff'); disc(ex + ux * 2.5, ey + uy * 2.5, 2.8, '#0b2430');
  }
  g.restore();
}

function draw() {
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  const s = Math.min(w / (W + 30), h / (H + 30));
  g.scale(dpr, dpr);
  g.translate((w - W * s) / 2 + (Math.random() - .5) * shake, (h - H * s) / 2 + (Math.random() - .5) * shake); g.scale(s, s);

  box(-10, -10, W + 20, H + 26, 18, '#0006'); box(-10, -10, W + 20, H + 20, 18, '#ffc83d');
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) tile(x, y);
  for (const it of items.values()) drawItem(it);
  for (const b of bombs) drawBomb(b);
  for (const f of flames.values()) {
    const x = (f.x + .5) * T, y = (f.y + .5) * T, k = f.t / FLAME;
    g.globalAlpha = Math.min(1, k * 2);
    box(f.x * T + 2, f.y * T + 2, T - 4, T - 4, 18, '#ff7a3d');
    disc(x + Math.random() * 6 - 3, y + Math.random() * 6 - 3, T * .3, '#ffc83d'); disc(x, y, T * .15, '#fff6dc');
    g.globalAlpha = 1;
  }

  const live = alive().sort((a, b) => a.y - b.y);
  for (const p of live) ball(p);
  for (const q of particles) { g.globalAlpha = Math.max(0, q.life); disc(q.x, q.y, q.size * q.life, q.color); }
  g.globalAlpha = 1;
  for (const p of live) label(p.id === 'keyboard' ? '▼ Kamu' : p.name, (p.x + .5) * T, (p.y + .5) * T - T * .5, 17, COLORS[p.color]);

  if (state === 'play' && played < FLOOD_AT) label(`🌊 ${Math.ceil(FLOOD_AT - played)}`, W / 2, 36, 28);
  if (message) label(message, W / 2, state === 'count' ? H / 2 + 40 : H * .28, state === 'count' ? 120 : 46, '#ffc83d');
}

build();
render();
(function loop(now) {
  update(Math.min((now - last) / 1000, .033) || 0); last = now; draw(); requestAnimationFrame(loop);
})(last);
