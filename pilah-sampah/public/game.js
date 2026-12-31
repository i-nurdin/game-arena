// Layar utama: semua aturan game berjalan di sini. Server hanya meneruskan pesan dari HP.
const socket = io('/' + location.pathname.split('/')[1]), c = document.getElementById('c'), g = c.getContext('2d');
const $ = id => document.getElementById(id);
const MAX = 8, R = 22, SPEED = 280, W = 1000, H = 760, REACH = 62, BIN_REACH = 95, FULL = 16, COMBO = 3;
// Tiap tingkat: jeda sampah muncul, warna petunjuk, nama benda, dan peluang bot salah tong.
const LEVELS = {
  easy:   { every: 4.4, hint: true,  names: true,  miss: .2 },
  normal: { every: 3.6, hint: false, names: true,  miss: .15 },
  hard:   { every: 3, hint: false, names: false, miss: .08 },
};
const BINS = [
  { key: 'organik', name: 'ORGANIK', color: '#2f9d4a', x: 200, y: 205, why: 'bisa membusuk' },
  { key: 'anorganik', name: 'ANORGANIK', color: '#f2b705', x: 500, y: 205, why: 'sulit membusuk' },
  { key: 'b3', name: 'B3', color: '#e0463a', x: 800, y: 205, why: 'berbahaya' },
];
const list = (bin, items) => items.map(([icon, name]) => ({ bin, icon, name }));
const TRASH = [
  list(0, [['🍌', 'kulit pisang'], ['🍎', 'sisa apel'], ['🍂', 'daun kering'], ['🐟', 'sisa ikan'], ['🥚', 'cangkang telur'], ['🍚', 'sisa nasi'], ['🥬', 'sisa sayur']]),
  list(1, [['🥤', 'gelas plastik'], ['🥫', 'kaleng'], ['🧴', 'botol sampo'], ['🛍️', 'kantong plastik'], ['🍾', 'botol kaca']]),
  list(2, [['🔋', 'baterai'], ['💡', 'lampu bekas'], ['💊', 'obat kedaluwarsa'], ['🧪', 'cairan kimia'], ['📱', 'ponsel rusak']]),
];
const TIPS = [
  'Organik bisa diolah menjadi pupuk kompos.',
  'Bilas botol dan kaleng sebelum dibuang supaya mudah didaur ulang.',
  'Baterai bekas mengandung logam berat. Jangan dibuang sembarangan.',
  'B3 artinya Bahan Berbahaya dan Beracun.',
  'Bawa botol minum sendiri untuk mengurangi sampah plastik.',
  'Plastik butuh ratusan tahun untuk terurai.',
  'Buang sampah pada tempatnya, jangan ke sungai.',
  'Kurangi, pakai lagi, daur ulang.',
];
const players = new Map();
let state = 'idle', muted = false, clock = 0, timeLeft = 0, score = 0, result = null, message = 'Scan QR atau tambah bot', last = performance.now();
let mode = 'coop', scores = [0, 0];
let trash = [], floats = [], wait = 0, winds = 0, wind = 0, right = 0, wrong = 0, scene = '';

// Diganti otomatis oleh /game-sound.js. Argumen kelima adalah nama kejadian.
function beep(freq, time, type, volume, name) {}

const rand = items => items[Math.random() * items.length | 0];
const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const float = (text, x, y, color = '#fff6dc') => floats.push({ text, x, y, color, life: 1.6 });
const short = name => name.replace('Bot ', '🤖');
const ground = () => trash.filter(t => !t.fly).length;
const binNear = p => BINS.find(b => near(b, p) < BIN_REACH);
// Keterangan ke HP pemain yang bersangkutan.
const tell = (p, text, bad) => { if (!p.bot && p.id !== 'keyboard') socket.emit('fx', { id: p.id, text, bad }); };
// Poin masuk ke pemain, timnya, dan skor bersama. Skor tidak pernah di bawah nol.
function award(p, n) {
  const got = Math.max(n, -p.points);   // penalti tidak melebihi poin yang dimiliki
  p.points += got; scores[p.team] += got;
  score = Math.max(0, score + n);
}

/* ---------- sampah ---------- */
// Kategori dipilih dulu supaya tiap tong sama-sama sering dipakai.
function spawn() {
  const kind = rand(TRASH[Math.random() < .4 ? 0 : Math.random() < .65 ? 1 : 2]);
  let at;
  for (let i = 0; i < 12; i++) {
    at = { x: 80 + Math.random() * (W - 160), y: 340 + Math.random() * 320 };
    if (trash.every(t => near(t, at) > 70)) break;
  }
  trash.push({ kind, ...at, fall: .5, phase: Math.random() * 7 });
}
// Lemparan balik atau tiupan angin: bergeser ke titik tujuan sambil melambung.
function fling(t, x, y) {
  t.fly = { fx: t.x, fy: t.y, tx: Math.max(70, Math.min(W - 70, x)), ty: Math.max(330, Math.min(670, y)), k: 0 };
}

/* ---------- aksi (dipakai HP, keyboard, dan bot) ---------- */
// Satu tombol: ambil sampah, buang ke tong, atau taruh lagi.
function press(p) {
  if (state !== 'play' || p.cool > 0) return;
  p.cool = .25;
  if (!p.carry) {
    const item = trash.filter(t => !t.fly && near(t, p) < REACH).sort((a, b) => near(a, p) - near(b, p))[0];
    if (!item) return;
    trash.splice(trash.indexOf(item), 1);
    p.carry = item; p.target = null;
    beep(520, .08, 'sine', .05, 'pick'); tell(p, LEVELS[$('theme').value].names ? `${item.kind.icon} ${item.kind.name}` : item.kind.icon); render();
    return;
  }
  const item = p.carry, bin = binNear(p);
  p.carry = null;
  if (!bin) {
    item.x = p.x; item.y = Math.max(330, Math.min(670, p.y)); item.fall = 0;
    trash.push(item); beep(300, .08, 'sine', .04, 'drop');
  } else if (BINS[item.kind.bin] === bin) {
    right++; p.streak++; p.done++;
    const bonus = p.streak % COMBO ? 0 : 5;
    award(p, 10 + bonus);
    float(bonus ? `Beruntun ${p.streak}! +15` : 'Tepat! +10', bin.x, bin.y - 70, '#b6ffbf');
    beep(880, .15, 'sine', .06, bonus ? 'combo' : 'right'); tell(p, `✅ Tepat! ${item.kind.name}: ${bin.name}`);
  } else {
    const correct = BINS[item.kind.bin];
    wrong++; p.streak = 0; award(p, -5);
    float(`${item.kind.name} itu ${correct.name}! −5`, bin.x, bin.y - 70, '#ff9a9a');
    item.x = bin.x; item.y = bin.y; item.fall = 0;
    fling(item, bin.x + (Math.random() - .5) * 320, 380 + Math.random() * 140);
    trash.push(item);
    beep(180, .25, 'sawtooth', .06, 'wrong'); tell(p, `❌ ${item.kind.name} itu ${correct.name}`, true);
  }
  render();
}

/* ---------- pemain ---------- */
function setSkin(p, want, pattern) {
  const used = new Set([...players.values()].filter(o => o.id !== p.id).map(o => o.color));
  p.color = used.has(want) ? COLORS.findIndex((_, i) => !used.has(i)) : want;
  p.pattern = pattern;
  if (p.id === 'keyboard') $('color').value = p.color;
  else if (!p.bot && p.color !== want) socket.emit('color', { id: p.id, color: p.color });
}
function place(p) {
  Object.assign(p, { x: 220 + Math.random() * 560, y: 420 + Math.random() * 140, ix: 0, iy: 0, fx: 0, fy: 1, done: 0, points: 0, streak: 0, cool: 0, think: 0, carry: null, target: null });
}

socket.on('connect', () => {
  players.clear(); state = 'idle'; result = null; trash = []; message = 'Scan QR atau tambah bot';
  render(); socket.emit('host', { code: sessionStorage.party });
});
socket.on('room', r => { sessionStorage.party = r.code; $('qr').src = r.qr; $('code').textContent = r.code; $('url').textContent = r.url; });
socket.on('joined', d => {
  const p = { ...d };
  if (p.bot) {   // bot pilih warna yang belum dipakai
    const used = new Set([...players.values()].map(o => o.color));
    const spare = COLORS.map((_, i) => i).filter(i => !used.has(i));
    setSkin(p, spare.length ? rand(spare) : p.slot, rand(Object.keys(PATTERNS)));
  } else if (p.id === 'keyboard') setSkin(p, +$('color').value, $('pattern').value);
  else setSkin(p, p.color ?? p.slot, p.pattern);
  players.set(p.id, p); place(p);   // yang telat gabung langsung ikut membantu
  beep(660, .12, 'triangle', .05, 'join'); render();
});
socket.on('team', ({ id, team }) => { const p = players.get(id); if (p && state === 'idle') { p.team = team; render(); } });
// HP master menambah atau mengurangi bot; server menaruhnya di tim yang lebih sedikit.
socket.on('botSize', ({ add }) => add ? socket.emit('addLocal', { bot: true }) : socket.emit('removeBot'));
socket.on('left', ({ id }) => {
  const p = players.get(id);
  if (!p) return;
  // Sampah yang sedang dibawa kembali ke tanah.
  if (p.carry && state === 'play') trash.push({ ...p.carry, x: p.x, y: Math.max(330, p.y), fall: 0 });
  players.delete(id);
  if (state !== 'idle' && !players.size) { state = 'idle'; trash = []; message = 'Scan QR atau tambah bot'; }
  render();
});
socket.on('move', m => { const p = players.get(m.id); if (p) { p.ix = m.x; p.iy = m.y; } });
socket.on('skin', s => { const p = players.get(s.id); if (p) { setSkin(p, s.color, s.pattern); render(); } });
socket.on('start', () => start());
socket.on('dash', ({ id }) => { const p = players.get(id); if (p) press(p); });

function render() {
  const rows = [...players.values()].sort((a, b) => (b.points || 0) - (a.points || 0));
  const versus = $('mode').value, teamed = versus === 'team';
  $('list').replaceChildren(...rows.map(p => {
    const li = document.createElement('li'), name = document.createElement('span'), count = document.createElement('b');
    li.style.borderColor = teamed ? TEAMS[p.team].color : COLORS[p.color];
    name.textContent = (teamed ? (p.team ? '🔵 ' : '🔴 ') : '') + (p.bot ? '🤖 ' : '') + p.name.replace('Bot ', '');
    count.textContent = p.points ? `${p.points}` : '';
    li.append(name, count);
    return li;
  }));
  const running = state !== 'idle';
  const oneSided = teamed && new Set(rows.map(p => p.team)).size < 2;
  $('start').disabled = running || !players.size || oneSided;
  $('duration').disabled = $('mode').disabled = $('theme').disabled = $('track').disabled = running;
  $('note').textContent = oneSided && players.size ? 'Mode tim butuh minimal 1 pemain di tiap tim.'
    : { coop: 'Bersihkan bersama, kumpulkan bintang.', solo: 'Skor sendiri-sendiri, terbanyak jadi juara.', team: 'Merah lawan Biru, poin tim dijumlahkan.' }[versus];
  const text = id => $(id).options[$(id).selectedIndex].text;
  socket.emit('status', { canStart: !$('start').disabled, info: { duration: text('duration'), mode: text('mode'), theme: text('theme'), track: text('track'), teams: teamed, racing: running, playing: running } });
  $('addBot').disabled = players.size >= MAX;
  $('removeBot').disabled = !rows.some(p => p.bot);
  const kb = players.has('keyboard');
  $('keyboard').textContent = kb ? '⌨️ Berhenti pakai keyboard' : '⌨️ Main pakai keyboard';
  $('keyboard').disabled = !kb && players.size >= MAX;
  $('skinRow').hidden = !kb;
  $('kbTeam').hidden = !kb || !teamed;
  $('kbTeam').disabled = running;
  if (kb) $('kbTeam').textContent = `Pindah ke tim ${TEAMS[1 - players.get('keyboard').team].name}`;
}

/* ---------- latar ---------- */
for (const [key, s] of Object.entries(SCENES)) $('track').add(new Option(s.name, key));
// Latar acak tidak mengulang latar yang barusan tampil.
function pickScene() {
  scene = SCENES[$('track').value] ? $('track').value : rand(Object.keys(SCENES).filter(k => k !== scene));
}

/* ---------- tombol & keyboard ---------- */
$('addBot').onclick = () => socket.emit('addLocal', { bot: true });
$('removeBot').onclick = () => socket.emit('removeBot');
$('keyboard').onclick = () => players.has('keyboard') ? socket.emit('removeKeyboard') : socket.emit('addLocal', {});
$('start').onclick = start;
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? '🔇 Senyap' : '🔊 Suara'; };
// Pilihan diingat untuk lain kali.
const CHOICES = ['duration', 'mode', 'theme', 'track'];
for (const id of CHOICES) {
  if ([...$(id).options].some(o => o.value === localStorage[`pilah_${id}`])) $(id).value = localStorage[`pilah_${id}`];
  $(id).onchange = () => { localStorage[`pilah_${id}`] = $(id).value; if (id === 'track') pickScene(); render(); };
}
pickScene();
// HP master menekan tombol: maju ke pilihan berikutnya.
socket.on('setup', ({ key }) => {
  if (state !== 'idle' || !CHOICES.includes(key)) return;
  $(key).selectedIndex = ($(key).selectedIndex + 1) % $(key).options.length;
  $(key).onchange();
});
$('kbTeam').onclick = () => { const p = players.get('keyboard'); if (p) socket.emit('team', { team: 1 - p.team }); };
// Skin pemain keyboard, diingat untuk lain kali.
COLORS.forEach((_, i) => $('color').add(new Option(['Merah','Biru','Kuning','Hijau','Ungu','Jingga','Pink','Putih','Toska','Nila'][i], i)));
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
  const len = Math.hypot(x, y) || 1;
  p.ix = x / len; p.iy = y / len;
}
addEventListener('keydown', e => {
  const p = players.get('keyboard');
  if (!p) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) press(p); }
  else if (KEYS[e.code]) { e.preventDefault(); held.add(e.code); steer(); }
});
addEventListener('keyup', e => { if (held.delete(e.code)) steer(); });
addEventListener('blur', () => { held.clear(); steer(); });

/* ---------- ronde ---------- */
function start() {
  if (state !== 'idle' || !players.size) return;
  if ($('mode').value === 'team' && new Set([...players.values()].map(p => p.team)).size < 2) return;
  mode = $('mode').value; scores = [0, 0];
  // Layar tunggu pertama sudah menampilkan latarnya; ronde berikutnya ganti lagi.
  if (result) pickScene();
  trash = []; floats = []; players.forEach(place);
  timeLeft = +$('duration').value;
  score = winds = wind = right = wrong = 0; wait = 0; result = null;
  for (let i = 0; i < 3 + players.size; i++) spawn();
  state = 'count'; clock = -3; message = '';
  beep(440, .1, 'square', .05, 'count'); render();
}
function finish(full) {
  state = 'idle';
  const total = right + wrong, accuracy = total ? Math.round(right / total * 100) : 0;
  const stars = full || !right ? 0 : accuracy >= 90 ? 3 : accuracy >= 70 ? 2 : 1;
  const ranking = [...players.values()].sort((a, b) => b.points - a.points)
    .map(p => ({ id: p.id, bot: p.bot, name: short(p.name), color: COLORS[p.color], team: p.team, points: p.points, done: p.done }));
  // Nilai sama berarti peringkat sama.
  ranking.forEach((r, i) => r.rank = i && r.points === ranking[i - 1].points ? ranking[i - 1].rank : i + 1);
  result = { stars, score, accuracy, right, full, ranking, scores: [...scores], tip: rand(TIPS) };
  const win = scores[0] === scores[1] ? -1 : scores[0] > scores[1] ? 0 : 1;
  if (mode === 'solo') {
    const best = ranking.filter(r => r.rank === 1);
    message = best.length > 1 ? 'Seri! Juaranya lebih dari satu' : `🏆 ${best[0].name} juara!`;
  } else if (mode === 'team') message = win < 0 ? 'Seri!' : `🏆 Tim ${TEAMS[win].name} menang!`;
  else message = full ? 'Sampah menumpuk! Ayo coba lagi' : ['Ayo pilah sampahnya!', 'Lumayan, lebih teliti lagi!', 'Hebat, lingkungan bersih!', 'Jago memilah, sempurna!'][stars];
  // Hasil tiap anak juga muncul di HP-nya.
  for (const r of ranking) {
    const text = mode === 'solo' ? `Juara ${r.rank}! ${r.points} poin`
      : mode === 'team' ? `${win < 0 ? 'Seri' : win === r.team ? 'Timmu menang' : 'Timmu kalah'} · kamu ${r.points} poin`
      : `Kamu dapat ${r.points} poin`;
    if (!r.bot && r.id !== 'keyboard') socket.emit('fx', { id: r.id, text });
  }
  trash = [];
  players.forEach(p => { p.ix = p.iy = 0; p.carry = null; });
  beep(523, .25, 'triangle', .1, 'win'); render();
}

/* ---------- bot ---------- */
function think(p, dt) {
  p.think -= dt;
  if (p.think > 0) return;
  p.think = .2 + Math.random() * .2;
  let goal, reach;
  if (p.carry) {
    // Sekali memutuskan tong, bot tidak berubah pikiran; kadang memang salah.
    p.target ||= Math.random() < LEVELS[$('theme').value].miss ? rand(BINS) : BINS[p.carry.kind.bin];
    goal = p.target; reach = BIN_REACH * .7;
  } else {
    const taken = new Set([...players.values()].filter(o => o !== p && o.bot).map(o => o.target));
    goal = trash.filter(t => !t.fly && !taken.has(t)).sort((a, b) => near(a, p) - near(b, p))[0];
    p.target = goal; reach = REACH * .6;
  }
  if (!goal) { p.ix = p.iy = 0; return; }
  const d = near(goal, p) || 1;
  if (d < reach) { p.ix = p.iy = 0; press(p); p.think = .35 + Math.random() * .35; }
  else { p.ix = (goal.x - p.x) / d * .6; p.iy = (goal.y - p.y) / d * .6; }
}

function update(dt) {
  for (const f of floats) { f.life -= dt; f.y -= 24 * dt; }
  floats = floats.filter(f => f.life > 0);
  wind -= dt;
  for (const t of trash) {
    t.fall -= dt;
    if (!t.fly) continue;
    const f = t.fly; f.k = Math.min(1, f.k + dt * 1.8);
    t.x = f.fx + (f.tx - f.fx) * f.k; t.y = f.fy + (f.ty - f.fy) * f.k - Math.sin(f.k * Math.PI) * 70;
    if (f.k === 1) delete t.fly;
  }
  for (const p of players.values()) {
    p.cool -= dt;
    if (p.bot && state === 'play') think(p, dt);
    const len = Math.hypot(p.ix, p.iy);
    if (len > .15) {
      p.fx = p.ix / len; p.fy = p.iy / len;
      p.x = Math.max(50, Math.min(W - 50, p.x + p.ix * SPEED * dt));
      p.y = Math.max(240, Math.min(680, p.y + p.iy * SPEED * dt));
    }
  }
  // Pemain saling dorong supaya tidak menumpuk.
  const all = [...players.values()];
  all.forEach((a, i) => all.slice(i + 1).forEach(b => {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, over = R * 2 - d;
    if (over <= 0) return;
    a.x -= dx / d * over / 2; a.y -= dy / d * over / 2; b.x += dx / d * over / 2; b.y += dy / d * over / 2;
  }));
  if (state === 'idle') return;
  if (state === 'count') {
    const before = Math.ceil(-clock); clock += dt;
    if (clock >= 0) { state = 'play'; beep(880, .3, 'square', .05, 'go'); render(); }
    else if (Math.ceil(-clock) !== before) beep(440, .1, 'square', .05, 'count');
    return;
  }
  clock += dt; timeLeft -= dt;
  const level = LEVELS[$('theme').value], crowd = .5 + .35 * players.size;
  wait -= dt;
  // Arena yang hampir kosong langsung diisi lagi.
  if (wait <= 0 || ground() < 2) { spawn(); wait = level.every / crowd; }
  // Angin kencang meniup sampah di pertengahan dan menjelang akhir ronde.
  if (winds < [.4, .75].filter(k => clock >= +$('duration').value * k).length) {
    winds++; wind = 1.5;
    for (const t of trash) if (!t.fly) fling(t, t.x + (winds % 2 ? 1 : -1) * (120 + Math.random() * 180), t.y + (Math.random() - .5) * 140);
    float('ANGIN KENCANG!', W / 2, H / 2, '#e8f6ff'); beep(200, 1, 'sawtooth', .05, 'wind');
  }
  if (trash.length >= FULL) { beep(140, .4, 'sawtooth', .06, 'full'); finish(true); }
  else if (timeLeft <= 0) finish(false);
}

/* ---------- gambar ---------- */
function label(text, x, y, size, color = '#fff6dc', align = 'center') {
  g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.textAlign = align;
  g.lineJoin = 'round'; g.lineWidth = size / 4; g.strokeStyle = '#0d2418';
  g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
}
const disc = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const box = (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
function icon(text, x, y, size) {
  g.font = `${size}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000';
  g.fillText(text, x, y); g.textBaseline = 'alphabetic';
}
function bin(b) {
  // Lingkaran jangkauan menyala kalau ada yang membawa sampah di dekatnya.
  if ([...players.values()].some(p => p.carry && binNear(p) === b)) disc(b.x, b.y, BIN_REACH, '#ffffff55');
  g.strokeStyle = '#0b2430'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(b.x - 56, b.y - 40); g.lineTo(b.x + 56, b.y - 40); g.lineTo(b.x + 44, b.y + 56); g.lineTo(b.x - 44, b.y + 56); g.closePath();
  g.fillStyle = b.color; g.fill(); g.stroke();
  box(b.x - 66, b.y - 58, 132, 20, 8, b.color); g.stroke();
  box(b.x - 18, b.y - 68, 36, 12, 4, b.color); g.stroke();
  icon(['🍌', '🥤', '🔋'][BINS.indexOf(b)], b.x, b.y - 4, 34);
  label(b.name, b.x, b.y + 42, b.name.length > 7 ? 17 : 20);
}
function item(t, level) {
  const drop = Math.max(0, t.fall) * 160, y = t.y - drop + (drop ? 0 : Math.sin(clock * 3 + t.phase) * 2);
  disc(t.x, t.y + 20, 18, '#0003');
  disc(t.x, y, 29, '#ffffffee');
  g.strokeStyle = level.hint ? BINS[t.kind.bin].color : '#0b243088'; g.lineWidth = level.hint ? 7 : 3; g.stroke();
  icon(t.kind.icon, t.x, y + 2, 32);
  if (level.names) label(t.kind.name, t.x, y + 46, 15);
}
function hero(p, level) {
  const color = COLORS[p.color];
  disc(p.x, p.y + 8, R, '#0004');
  if ((state === 'idle' ? $('mode').value : mode) === 'team') { g.strokeStyle = TEAMS[p.team].color; g.lineWidth = 6; g.beginPath(); g.arc(p.x, p.y, R + 6, 0, 7); g.stroke(); }
  g.save(); g.translate(p.x, p.y); drawSkin(g, R, color, p.pattern); g.restore();
  disc(p.x - 7 + p.fx * 6, p.y - 3 + p.fy * 6, 4, '#20130d'); disc(p.x + 7 + p.fx * 6, p.y - 3 + p.fy * 6, 4, '#20130d');
  label(short(p.name), p.x, p.y + R + 16, 14, color);
  if (!p.carry) return;
  // Sampah yang dibawa terlihat di atas kepala.
  disc(p.x, p.y - R - 24, 24, '#ffffffee');
  if (level.hint) { g.strokeStyle = BINS[p.carry.kind.bin].color; g.lineWidth = 6; g.stroke(); }
  icon(p.carry.kind.icon, p.x, p.y - R - 22, 28);
}

function hud() {
  const t = Math.max(0, Math.ceil(timeLeft));
  if (mode === 'team') {
    label(`Merah ${scores[0]}`, 30, 40, 28, TEAMS[0].color, 'left');
    label(`Biru ${scores[1]}`, 30, 74, 28, TEAMS[1].color, 'left');
  } else if (mode === 'solo') {
    const top = [...players.values()].sort((a, b) => b.points - a.points)[0];
    if (top?.points) label(`🏆 ${short(top.name)} ${top.points}`, 30, 56, 30, COLORS[top.color], 'left');
  } else label(`${score} poin`, 30, 56, 34, '#ffc83d', 'left');
  label(`🗑️ berserakan ${trash.length}/${FULL}`, 430, 54, 28, trash.length >= FULL - 4 ? '#ff8a8a' : '#fff6dc');
  label(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 740, 56, 40, t <= 20 ? '#ff8a8a' : '#fff6dc');
}

function draw() {
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr);
  const k = Math.min(w / (W + 16), h / (H + 16));
  g.translate((w - W * k) / 2, (h - H * k) / 2); g.scale(k, k);
  g.save(); g.beginPath(); g.roundRect(0, 0, W, H, 24); g.clip();
  SCENES[scene].draw(g);
  const level = LEVELS[$('theme').value];
  BINS.forEach(bin);
  trash.forEach(t => item(t, level));
  [...players.values()].sort((a, b) => a.y - b.y).forEach(p => hero(p, level));
  if (wind > 0) {
    g.strokeStyle = '#ffffffaa'; g.lineWidth = 5;
    for (let i = 0; i < 9; i++) {
      const x = ((performance.now() * (winds % 2 ? 1 : -1) + i * 431) % 1200 + 1200) % 1200 - 100, y = 290 + i * 48;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 90, y); g.stroke();
    }
  }
  for (const f of floats) label(f.text, f.x, f.y, 24, f.color);
  if (state !== 'idle') {
    hud();
    if (clock >= 0) label(`💡 ${TIPS[Math.floor(clock / 12) % TIPS.length]}`, W / 2, 740, 22);
    if (clock < 1) {
      label(SCENES[scene].name, W / 2, 330, 34);
      label(clock < 0 ? String(Math.ceil(-clock)) : 'PILAH!', W / 2, H / 2 + 60, 120, '#ffc83d');
    }
  } else if (result) {
    box(200, 290, 600, mode === 'coop' ? 150 : 110 + result.ranking.length * 34 + (result.full ? 34 : 0), 24, '#0d2418e6');
    label(message, W / 2, 56, 42, '#ffc83d');
    const summary = `${result.right} sampah tepat · ketelitian ${result.accuracy}%`;
    if (mode === 'coop') {
      label(`${'⭐'.repeat(result.stars)}${'☆'.repeat(3 - result.stars)}`, W / 2, 342, 40);
      label(`${result.score} poin`, W / 2, 388, 30, '#ffc83d');
      label(summary, W / 2, 422, 22);
    } else {
      label(mode === 'team' ? `🔴 ${result.scores[0]}  ·  🔵 ${result.scores[1]}` : 'Peringkat', W / 2, 336, 32, '#ffc83d');
      result.ranking.forEach((r, i) => {
        const y = 378 + i * 34, color = mode === 'team' ? TEAMS[r.team].color : r.color;
        label(`${['🥇', '🥈', '🥉'][r.rank - 1] || r.rank + '.'} ${r.name}`, 250, y, 24, color, 'left');
        label(`${r.points}`, 750, y, 24, color, 'right');
      });
      label(summary, W / 2, 378 + result.ranking.length * 34, 18);
      // Ronde yang berhenti sebelum waktunya harus ada alasannya.
      if (result.full) label('Sampah menumpuk, ronde berakhir!', W / 2, 410 + result.ranking.length * 34, 22, '#ff9a9a');
    }
    label(`💡 ${result.tip}`, W / 2, 740, 22);
  } else {
    label('Pilah Sampah Kilat', W / 2, 56, 46, '#ffc83d');
    box(150, 320, 700, 150, 24, '#0d2418cc');
    label('Ambil sampah, lalu buang ke tong yang benar!', W / 2, 368, 30);
    label('Organik: sisa makanan & daun · Anorganik: plastik, kaleng, kaca', W / 2, 410, 20, '#b6ffbf');
    label('B3: baterai, lampu, obat, bahan kimia', W / 2, 444, 20, '#ff9a9a');
    label(`${message} · Latar: ${SCENES[scene].name}`, W / 2, 740, 22);
  }
  g.restore();
}

render();
(function loop(now) {
  update(Math.min((now - last) / 1000, .05) || 0); last = now; draw(); requestAnimationFrame(loop);
})(last);
