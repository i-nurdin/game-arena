// Layar utama: semua aturan game berjalan di sini. Server hanya meneruskan pesan dari HP.
const socket = io('/' + location.pathname.split('/')[1]), c = document.getElementById('c'), g = c.getContext('2d');
const $ = id => document.getElementById(id);
const MAX = 8, players = new Map();
const COLS = 9, ROWS = 16;
let state = 'idle', muted = false, clock = 0, target = 10, results = null;
let message = 'Scan QR atau tambah bot', last = performance.now();

// Diganti otomatis oleh /game-sound.js. Argumen kelima adalah nama kejadian.
function beep(freq, time, type, volume, name) {}

/* ---------- balok ---------- */
// Tiap bentuk: [warna, peluang muncul, baris-barisnya].
const SHAPES = [
  ['#ff6b6b', 3, ['##']],
  ['#ffd23f', 3, ['###']],
  ['#5fd36a', 4, ['##', '#.']],
  ['#4db8ff', 3, ['##', '##']],
  ['#c590ff', 1, ['#.#', '###']],
  ['#ff9a3d', 1, ['.#.', '###', '.#.']],
  ['#35d6c8', 2, ['#.', '.#']],
];
const JUNK = '#7d8597', BOMB_CHANCE = .08;
const toCells = rows => rows.flatMap((row, y) => [...row].flatMap((ch, x) => ch === '#' ? [[x, y]] : []));
function randomPiece() {
  if (Math.random() < BOMB_CHANCE) return { cells: [[0, 0]], color: '#2b2b3a', bomb: true };
  let n = Math.random() * SHAPES.reduce((sum, s) => sum + s[1], 0);
  const [color, , rows] = SHAPES.find(s => (n -= s[1]) < 0) || SHAPES[0];
  return { cells: toCells(rows), color };
}
function rotate(cells) {
  const h = Math.max(...cells.map(c => c[1]));
  return cells.map(([x, y]) => [h - y, x]);
}
const fits = (board, cells, x, y) => cells.every(([cx, cy]) =>
  x + cx >= 0 && x + cx < COLS && y + cy < ROWS && !board[y + cy]?.[x + cx]);
function blast(board, x, y) {
  for (let r = y - 1; r <= y + 1; r++) for (let k = x - 1; k <= x + 1; k++) if (board[r] && k >= 0 && k < COLS) board[r][k] = 0;
}
const emptyRow = () => Array(COLS).fill(0);

/* ---------- aksi (dipakai HP, keyboard, dan bot) ---------- */
const playing = p => state === 'play' && p.racing && p.piece && !p.frozen;
const sound = (p, freq, name, time = .08) => { if (!p.bot) beep(freq, time, 'square', .05, name); };

function shift(p, dx) {
  if (!playing(p) || !fits(p.board, p.piece.cells, p.piece.x + dx, p.piece.y)) return false;
  p.piece.x += dx; sound(p, 300, 'move');
  return true;
}
function turn(p) {
  if (!playing(p)) return;
  const cells = rotate(p.piece.cells);
  // Kalau mentok dinding atau balok lain, coba geser sedikit.
  for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]]) {
    if (fits(p.board, cells, p.piece.x + dx, p.piece.y + dy)) {
      p.piece.cells = cells; p.piece.x += dx; p.piece.y += dy; sound(p, 500, 'rotate');
      return;
    }
  }
}
function drop(p) {
  if (!playing(p)) return;
  while (fits(p.board, p.piece.cells, p.piece.x, p.piece.y + 1)) p.piece.y++;
  lock(p);
}
const ACT = { shift, turn, drop };

function spawn(p) {
  const next = p.next;
  p.next = randomPiece();
  const width = 1 + Math.max(...next.cells.map(c => c[0]));
  p.piece = { ...next, x: Math.floor((COLS - width) / 2), y: 0 };
  p.fall = 0; p.plan = null; p.soft = false;
  p.downLocked = p.iy > 0;   // turun cepat harus dilepas dulu, supaya balok baru tidak ikut meluncur
  if (!fits(p.board, p.piece.cells, p.piece.x, 0)) overflow(p);
}
// Sumur penuh tidak membuat gugur: dikosongkan, baris berkurang, dan diam sebentar.
function overflow(p) {
  p.board = Array.from({ length: ROWS }, emptyRow);
  p.lines = Math.max(0, p.lines - 3);
  p.junk = 0; p.frozen = 2.5;
  say(p, 'Sumur penuh! −3');
  beep(140, .4, 'sawtooth', .06, 'full');
}
function say(p, text) { p.note = text; p.noteTime = 1.6; }

function lock(p) {
  const { cells, x, y, color, bomb } = p.piece;
  if (bomb) { blast(p.board, x, y); beep(110, .4, 'sawtooth', .06, 'bomb'); }
  else { for (const [cx, cy] of cells) p.board[y + cy][x + cx] = color; sound(p, 200, 'lock'); }
  const rest = p.board.filter(row => !row.every(Boolean)), n = ROWS - rest.length;
  if (n) {
    while (rest.length < ROWS) rest.unshift(emptyRow());
    p.board = rest;
    p.lines = Math.min(target, p.lines + n);
    p.flash = .25;
    beep(660 + n * 110, .2, 'triangle', .08, 'clear');
    if (n > 1) attack(p, n - 1);
    if (p.lines >= target) return finish(p);
    render();
  }
  // Sampah kiriman lawan naik setelah balok mendarat.
  if (p.junk) {
    const hole = Math.random() * COLS | 0;
    let over = false;
    for (; p.junk; p.junk--) {
      over ||= p.board.shift().some(Boolean);
      p.board.push(Array.from({ length: COLS }, (_, k) => k === hole ? 0 : JUNK));
    }
    if (over) overflow(p);
  }
  spawn(p);
}
// Sampah dikirim ke lawan yang paling depan.
function attack(p, n) {
  const foe = ranking().find(o => o !== p);
  if (!foe) return;
  foe.junk = Math.min(6, foe.junk + n);
  say(foe, `${p.name} kirim ${n} baris!`);
  say(p, `Serang ${foe.name}!`);
  beep(220, .2, 'square', .06, 'junk');
}

/* ---------- pemain ---------- */
function setSkin(p, want, pattern) {
  const used = new Set([...players.values()].filter(o => o.id !== p.id).map(o => o.color));
  p.color = used.has(want) ? COLORS.findIndex((_, i) => !used.has(i)) : want;
  p.pattern = pattern;
  if (p.id === 'keyboard') $('color').value = p.color;
  else if (!p.bot && p.color !== want) socket.emit('color', { id: p.id, color: p.color });
}
const racers = () => [...players.values()].filter(p => p.racing);
const height = p => ROWS - (p.board.findIndex(row => row.some(Boolean)) + ROWS + 1) % (ROWS + 1);
// Baris terbanyak di depan; kalau sama, yang sumurnya lebih rendah.
const ranking = () => racers().sort((a, b) => b.lines - a.lines || height(a) - height(b));

socket.on('connect', () => {
  players.clear(); state = 'idle'; results = null; message = 'Scan QR atau tambah bot';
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
  else setSkin(p, p.color ?? p.slot, p.pattern);
  players.set(p.id, p);   // yang telat gabung ikut balapan berikutnya
  beep(660, .12, 'triangle', .05, 'join'); render();
});
socket.on('left', ({ id }) => {
  if (!players.delete(id)) return;
  if (state !== 'idle' && !racers().length) { state = 'idle'; message = 'Scan QR atau tambah bot'; }
  render();
});
// Stik: kiri/kanan menggeser, atas menjatuhkan (sekali per dorongan), bawah turun cepat.
function input(p, x, y) {
  if (x !== p.ix) { p.ix = x; p.repeat = .22; if (x) shift(p, x); }
  const before = p.iy; p.iy = y;
  if (y <= 0) p.downLocked = false;
  if (y < 0 && before >= 0) drop(p);
}
socket.on('move', m => { const p = players.get(m.id); if (p) input(p, Math.round(m.x), Math.round(m.y)); });
socket.on('skin', s => { const p = players.get(s.id); if (p) { setSkin(p, s.color, s.pattern); render(); } });
socket.on('start', () => start());
socket.on('dash', ({ id }) => { const p = players.get(id); if (p) turn(p); });

function render() {
  const order = state === 'idle' ? [...players.values()].sort((a, b) => b.wins - a.wins) : [...ranking(), ...[...players.values()].filter(p => !p.racing)];
  $('list').replaceChildren(...order.map(p => {
    const li = document.createElement('li'), name = document.createElement('span'), wins = document.createElement('em'), score = document.createElement('b');
    li.style.borderColor = COLORS[p.color];
    name.textContent = (p.bot ? '🤖 ' : '') + p.name.replace('Bot ', '');
    wins.textContent = p.wins ? `🏆${p.wins}` : '';
    score.textContent = state === 'idle' ? '' : !p.racing ? 'tunggu' : `${p.lines}/${target}`;
    li.append(name, wins, score);
    return li;
  }));
  const bots = order.filter(p => p.bot).length, racing = state !== 'idle';
  $('start').disabled = racing || !players.size;
  $('laps').disabled = racing;
  socket.emit('status', { canStart: !$('start').disabled, info: { laps: $('laps').options[$('laps').selectedIndex].text, racing } });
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
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? '🔇 Senyap' : '🔊 Suara'; };
// Target baris, diingat untuk lain kali.
const savedTarget = localStorage.susun_target;
if ([...$('laps').options].some(o => o.value === savedTarget)) $('laps').value = savedTarget;
$('laps').onchange = () => { localStorage.susun_target = $('laps').value; render(); };
// HP master menekan tombol: maju ke pilihan berikutnya.
socket.on('setup', () => {
  if (state !== 'idle') return;
  $('laps').selectedIndex = ($('laps').selectedIndex + 1) % $('laps').options.length;
  $('laps').onchange();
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

const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down', ArrowUp: 'turn', KeyW: 'turn', Space: 'drop' };
const held = new Set();
const keyInput = p => input(p, held.has('right') - held.has('left'), +held.has('down'));
addEventListener('keydown', e => {
  const p = players.get('keyboard'), key = KEYS[e.code];
  if (!p || !key) return;
  e.preventDefault();
  if (e.repeat) return;
  if (key === 'turn') turn(p);
  else if (key === 'drop') drop(p);
  else { held.add(key); keyInput(p); }
});
addEventListener('keyup', e => { const p = players.get('keyboard'); if (held.delete(KEYS[e.code]) && p) keyInput(p); });
addEventListener('blur', () => { held.clear(); const p = players.get('keyboard'); if (p) keyInput(p); });

/* ---------- balapan ---------- */
function start() {
  if (state !== 'idle' || !players.size) return;
  target = +$('laps').value;
  for (const p of players.values()) {
    Object.assign(p, { racing: true, board: Array.from({ length: ROWS }, emptyRow), lines: 0, junk: 0, frozen: 0,
      flash: 0, note: '', noteTime: 0, think: 0, next: randomPiece(), piece: null, ix: 0, iy: 0 });
  }
  results = null; state = 'count'; clock = -3; message = '';
  beep(440, .1, 'square', .05, 'count'); render();
}
function finish(winner) {
  state = 'idle';
  results = ranking();
  if (results.length > 1) winner.wins++;
  message = `${winner.name} juara!`;
  beep(523, .25, 'triangle', .1, 'win');
  render();
}

function update(dt) {
  if (state === 'idle') return;
  const before = Math.ceil(-clock); clock += dt;
  if (state === 'count') {
    if (clock >= 0) { state = 'play'; racers().forEach(spawn); beep(880, .3, 'square', .05, 'go'); render(); }
    else if (Math.ceil(-clock) !== before) beep(440, .1, 'square', .05, 'count');
    return;
  }
  // Balok jatuh makin cepat setiap 30 detik.
  const gravity = Math.max(.18, .8 * .85 ** Math.floor(clock / 30));
  for (const p of racers()) {
    if (state !== 'play') return;
    p.flash -= dt; p.noteTime -= dt;
    if (p.frozen) { p.frozen = Math.max(0, p.frozen - dt); if (!p.frozen) spawn(p); continue; }
    if (p.bot) thinkBot(p, $('level').value, dt, ACT);
    if (state !== 'play' || p.frozen) continue;
    if (p.ix && (p.repeat -= dt) <= 0) { p.repeat = .09; shift(p, p.ix); }
    const soft = p.soft || (p.iy > 0 && !p.downLocked);
    if ((p.fall += dt) < (soft ? .05 : gravity)) continue;
    p.fall = 0;
    if (fits(p.board, p.piece.cells, p.piece.x, p.piece.y + 1)) p.piece.y++;
    else lock(p);
  }
}

/* ---------- gambar ---------- */
function label(text, x, y, size, color = '#fff6dc') {
  g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.textAlign = 'center';
  g.lineJoin = 'round'; g.lineWidth = size / 4; g.strokeStyle = '#0b1526';
  g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
}
function block(x, y, s, color) {
  g.fillStyle = color; g.beginPath(); g.roundRect(x + 1, y + 1, s - 2, s - 2, s * .28); g.fill();
  g.fillStyle = '#ffffff55'; g.beginPath(); g.arc(x + s * .33, y + s * .3, s * .13, 0, 7); g.fill();
}
function piece(p, x, y, s, part) {
  for (const [cx, cy] of part.cells) {
    block(x + cx * s, y + cy * s, s, part.color);
    if (part.bomb) { g.font = `${s * .75}px sans-serif`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('💣', x + (cx + .5) * s, y + (cy + .77) * s); }
  }
}

// Satu jalur per pembalap: nama, garis balapan ke bendera finis, lalu sumurnya.
function lane(p, x, y, w, h, place) {
  const color = COLORS[p.color], head = Math.max(70, h * .13);
  g.fillStyle = color + '14'; g.fillRect(x, y, w, h);
  g.strokeStyle = color; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
  const s = Math.max(2, Math.floor(Math.min((w - 20) / COLS, (h - head - 16) / ROWS)));
  const bw = s * COLS, bx = x + (w - bw) / 2, by = y + head + (h - head - s * ROWS) / 2;
  const size = Math.max(11, Math.min(22, bw / 11)), r = head * .14;

  g.save(); g.translate(bx + r, y + head * .26); drawSkin(g, r, color, p.pattern); g.restore();
  g.fillStyle = '#fff6dc'; g.textAlign = 'left'; g.font = `bold ${size}px "Trebuchet MS",sans-serif`;
  g.fillText(`${place}. ${p.name}`, bx + r * 2 + 6, y + head * .26 + size * .36, bw * .55);
  g.textAlign = 'right';
  g.fillText(`${p.lines}/${target}`, bx + bw, y + head * .26 + size * .36, bw * .3);
  // Garis balapan.
  const track = y + head * .66, end = bx + bw - size;
  g.fillStyle = '#ffffff33'; g.fillRect(bx, track - 3, end - bx, 6);
  g.fillStyle = color; g.fillRect(bx, track - 3, (end - bx) * p.lines / target, 6);
  g.font = `${size}px sans-serif`; g.textAlign = 'center';
  g.fillStyle = '#fff'; g.fillText('🏁', bx + bw - size / 2, track + size * .35);
  g.save(); g.translate(bx + (end - bx) * p.lines / target, track); drawSkin(g, r * .7, color, p.pattern); g.restore();

  g.fillStyle = '#0b1526'; g.fillRect(bx, by, bw, s * ROWS);
  g.strokeStyle = '#ffffff0d'; g.lineWidth = 1;
  for (let k = 1; k < COLS; k++) g.strokeRect(bx + k * s, by, 0, s * ROWS);
  p.board.forEach((row, r) => row.forEach((cell, k) => cell && block(bx + k * s, by + r * s, s, cell)));
  if (p.piece && !p.frozen && state === 'play') {
    const { cells, x: px, y: py } = p.piece;
    let ghost = py;
    while (fits(p.board, cells, px, ghost + 1)) ghost++;
    g.strokeStyle = '#ffffff55'; g.lineWidth = 2;
    for (const [cx, cy] of cells) g.strokeRect(bx + (px + cx) * s + 3, by + (ghost + cy) * s + 3, s - 6, s - 6);
    piece(p, bx + px * s, by + py * s, s, p.piece);
  }
  // Balok berikutnya, di pojok kanan atas sumur.
  if (p.next) {
    g.globalAlpha = .8;
    const mini = s * .45, wide = 1 + Math.max(...p.next.cells.map(c => c[0]));
    piece(p, bx + bw - wide * mini - 4, by + 4, mini, p.next);
    g.globalAlpha = 1;
  }
  if (p.flash > 0) { g.fillStyle = `rgba(255,255,255,${p.flash * 2})`; g.fillRect(bx, by, bw, s * ROWS); }
  if (p.junk) { g.fillStyle = '#ff5d5d'; g.fillRect(bx - 6, by + s * (ROWS - p.junk), 4, s * p.junk); }
  if (p.noteTime > 0) label(p.note, bx + bw / 2, by + s * 4, Math.max(12, bw / 12), '#ffc83d');
}

function race(w, h) {
  const list = racers(), n = list.length, cols = n < 5 ? n : Math.ceil(n / 2), rows = n < 5 ? 1 : 2;
  const order = ranking(), vw = w / cols, vh = h / rows;
  list.forEach((p, i) => lane(p, i % cols * vw, Math.floor(i / cols) * vh, vw, vh, order.indexOf(p) + 1));
  if (clock < 1) label(clock < 0 ? String(Math.ceil(-clock)) : 'GO!', w / 2, h / 2 + 40, 120, '#ffc83d');
}

// Di luar balapan: judul, atau hasil terakhir.
function overview(w, h) {
  const k = Math.min(1.6, w / 600, h / 600);
  g.save(); g.translate(w / 2, h / 2); g.scale(k, k);
  if (results) {
    const top = -(results.length * 44 + 100) / 2;
    label(message, 0, top + 58, 44, '#ffc83d');
    results.forEach((p, i) => label(`${i + 1}. ${p.name} — ${p.lines} baris`, 0, top + 110 + i * 44, 28, COLORS[p.color]));
  } else {
    SHAPES.forEach(([color, , shape], i) => {
      const x = -250 + (i % 4) * 140 + (i > 3 ? 70 : 0), y = i > 3 ? -90 : -190;
      for (const [cx, cy] of toCells(shape)) block(x + cx * 28, y + cy * 28, 28, color);
    });
    label('Susun Ngebut', 0, 60, 70, '#ffc83d');
    label(message, 0, 130, 32);
  }
  g.restore();
}

function draw() {
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr);
  if (state === 'idle') overview(w, h); else race(w, h);
}

render();
(function loop(now) {
  update(Math.min((now - last) / 1000, .05) || 0); last = now; draw(); requestAnimationFrame(loop);
})(last);
