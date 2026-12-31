// Layar utama: semua aturan game berjalan di sini. Server hanya meneruskan pesan dari HP.
const socket = io('/' + location.pathname.split('/')[1]), c = document.getElementById('c'), g = c.getContext('2d');
const $ = id => document.getElementById(id);
const MAX = 8, R = 22, SPEED = 270, W = 1000, H = 760, REACH = 72, ROT_TIME = 5, LOSE_AT = 6;
// Tiap tingkat: jeda kuman, jeda makanan, dan kecepatan kuman mengotori gigi.
const LEVELS = {
  easy:   { germ: 3.4, food: 6,   dirt: 5,  king: 4 },
  normal: { germ: 2.5, food: 5,   dirt: 7,  king: 6 },
  hard:   { germ: 2.2, food: 4.5, dirt: 8,  king: 8 },
};
const FOODS = [
  { icon: '🍭', name: 'permen' }, { icon: '🍫', name: 'cokelat' }, { icon: '🍩', name: 'donat' }, { icon: '🥤', name: 'soda' },
  { icon: '🍎', name: 'apel', good: true }, { icon: '🥕', name: 'wortel', good: true }, { icon: '🥛', name: 'susu', good: true }, { icon: '🧀', name: 'keju', good: true },
];
const TIPS = [
  'Sikat gigi 2 kali sehari: setelah sarapan dan sebelum tidur.',
  'Sikat gigi sekitar 2 menit, jangan terburu-buru.',
  'Pakai pasta gigi berfluoride, cukup sebesar biji kacang polong.',
  'Sikat semua sisi gigi: depan, belakang, dan permukaan kunyah.',
  'Terlalu sering makan manis bisa membuat gigi berlubang.',
  'Setelah makan manis, berkumurlah dengan air putih.',
  'Ganti sikat gigi setiap 3 bulan.',
  'Periksa ke dokter gigi setiap 6 bulan.',
];
const players = new Map();
let state = 'idle', muted = false, clock = 0, timeLeft = 0, score = 0, result = null, message = 'Scan QR atau tambah bot', last = performance.now();
let mode = 'coop', scores = [0, 0];
let teeth = [], germs = [], foods = [], floats = [], germWait = 0, foodWait = 0, kings = 0, tip = 0;

// Diganti otomatis oleh /game-sound.js. Argumen kelima adalah nama kejadian.
function beep(freq, time, type, volume, name) {}

const rand = list => list[Math.random() * list.length | 0];
const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const float = (text, x, y, color = '#fff6dc') => floats.push({ text, x, y, color, life: 1.4 });
const cavities = () => teeth.filter(t => t.hole).length;
// Poin masuk ke pemain, timnya, dan skor bersama. Skor tidak pernah di bawah nol.
function award(p, n) {
  const got = Math.max(n, -p.points);   // penalti tidak melebihi poin yang dimiliki
  p.points += got; scores[p.team] += got;
  score = Math.max(0, score + n);
}

// 8 gigi atas dan 8 gigi bawah, melengkung mengikuti rahang.
function build() {
  teeth = [0, 1].flatMap(jaw => Array.from({ length: 8 }, (_, i) => {
    const bend = ((i - 3.5) / 3.5) ** 2 * 46;
    return { jaw, x: 150 + i * 100, y: jaw ? 612 - bend : 192 + bend, dirt: 0, rot: 0, hole: false };
  }));
  germs = []; foods = []; floats = [];
}

/* ---------- aksi (dipakai HP, keyboard, dan bot) ---------- */
// Satu tekan = satu gosokan: kena makanan dulu, lalu kuman, sekaligus membersihkan gigi di dekatnya.
function press(p) {
  if (state !== 'play' || p.cool > 0) return;
  p.cool = .2; p.swing = .2;
  const food = foods.find(f => near(f, p) < REACH);
  if (food) {
    foods.splice(foods.indexOf(food), 1);
    if (food.kind.good) { award(p, -10); render(); float(`Sayang, ${food.kind.name} itu sehat! −10`, food.x, food.y, '#ff8a8a'); beep(180, .2, 'sawtooth', .06, 'oops'); }
    else { award(p, 10); p.done++; float(`${food.kind.name} diusir +10`, food.x, food.y, '#8dff9b'); beep(520, .1, 'square', .05, 'kick'); render(); }
    return;
  }
  const germ = germs.filter(k => near(k, p) < REACH + k.r - 18).sort((a, b) => near(a, p) - near(b, p))[0];
  if (germ) {
    germ.hp--; germ.hurt = .15;
    if (germ.hp <= 0) {
      germs.splice(germs.indexOf(germ), 1);
      const gain = germ.king ? 50 : 5;
      award(p, gain); p.done++; float(`+${gain}`, germ.x, germ.y, '#8dff9b');
      beep(760, .1, 'triangle', .06, germ.king ? 'kingDown' : 'pop'); render();
    } else {
      if (germ.king) { award(p, 2); render(); }   // tiap pukulan ke raja kuman dihargai
      beep(300, .06, 'square', .04, 'hit');
    }
  }
  const tooth = teeth.filter(t => !t.hole && t.dirt > 0 && near(t, p) < REACH).sort((a, b) => b.dirt - a.dirt)[0];
  if (tooth) {
    tooth.dirt = Math.max(0, tooth.dirt - 18); tooth.rot = 0;
    if (!tooth.dirt) { award(p, 5); p.done++; float('Kinclong! +5', tooth.x, tooth.y, '#9fe8ff'); beep(1200, .12, 'sine', .06, 'shine'); render(); }
    else if (!germ) beep(500, .05, 'square', .03, 'brush');
  }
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
  Object.assign(p, { x: 220 + Math.random() * 560, y: 350 + Math.random() * 100, ix: 0, iy: 0, fx: 0, fy: 1, done: 0, points: 0, cool: 0, swing: 0, think: 0 });
}

socket.on('connect', () => {
  players.clear(); state = 'idle'; result = null; message = 'Scan QR atau tambah bot';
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
  if (!players.delete(id)) return;
  if (state !== 'idle' && !players.size) { state = 'idle'; message = 'Scan QR atau tambah bot'; }
  render();
});
socket.on('move', m => { const p = players.get(m.id); if (p) { p.ix = m.x; p.iy = m.y; } });
socket.on('skin', s => { const p = players.get(s.id); if (p) { setSkin(p, s.color, s.pattern); render(); } });
socket.on('start', () => start());
socket.on('dash', ({ id }) => { const p = players.get(id); if (p) press(p); });

function render() {
  const list = [...players.values()].sort((a, b) => (b.points || 0) - (a.points || 0));
  const versus = $('mode').value, teamed = versus === 'team';
  $('list').replaceChildren(...list.map(p => {
    const li = document.createElement('li'), name = document.createElement('span'), count = document.createElement('b');
    li.style.borderColor = teamed ? TEAMS[p.team].color : COLORS[p.color];
    name.textContent = (teamed ? (p.team ? '🔵 ' : '🔴 ') : '') + (p.bot ? '🤖 ' : '') + p.name.replace('Bot ', '');
    count.textContent = p.points ? `${p.points}` : '';
    li.append(name, count);
    return li;
  }));
  const running = state !== 'idle';
  const oneSided = teamed && new Set(list.map(p => p.team)).size < 2;
  $('start').disabled = running || !players.size || oneSided;
  $('duration').disabled = $('mode').disabled = $('theme').disabled = running;
  $('note').textContent = oneSided && players.size ? 'Mode tim butuh minimal 1 pemain di tiap tim.'
    : { coop: 'Jaga gigi bersama, kumpulkan bintang.', solo: 'Skor sendiri-sendiri, terbanyak jadi juara.', team: 'Merah lawan Biru, poin tim dijumlahkan.' }[versus];
  const text = id => $(id).options[$(id).selectedIndex].text;
  socket.emit('status', { canStart: !$('start').disabled, info: { duration: text('duration'), mode: text('mode'), theme: text('theme'), teams: teamed, racing: running, playing: running } });
  $('addBot').disabled = players.size >= MAX;
  $('removeBot').disabled = !list.some(p => p.bot);
  const kb = players.has('keyboard');
  $('keyboard').textContent = kb ? '⌨️ Berhenti pakai keyboard' : '⌨️ Main pakai keyboard';
  $('keyboard').disabled = !kb && players.size >= MAX;
  $('skinRow').hidden = !kb;
  $('kbTeam').hidden = !kb || !teamed;
  $('kbTeam').disabled = running;
  if (kb) $('kbTeam').textContent = `Pindah ke tim ${TEAMS[1 - players.get('keyboard').team].name}`;
}

/* ---------- tombol & keyboard ---------- */
$('addBot').onclick = () => socket.emit('addLocal', { bot: true });
$('removeBot').onclick = () => socket.emit('removeBot');
$('keyboard').onclick = () => players.has('keyboard') ? socket.emit('removeKeyboard') : socket.emit('addLocal', {});
$('start').onclick = start;
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? '🔇 Senyap' : '🔊 Suara'; };
// Tingkat dan lama ronde, diingat untuk lain kali.
for (const id of ['duration', 'mode', 'theme']) {
  if ([...$(id).options].some(o => o.value === localStorage[`gigi_${id}`])) $(id).value = localStorage[`gigi_${id}`];
  $(id).onchange = () => { localStorage[`gigi_${id}`] = $(id).value; render(); };
}
// HP master menekan tombol: maju ke pilihan berikutnya.
socket.on('setup', ({ key }) => {
  if (state !== 'idle' || !['duration', 'mode', 'theme'].includes(key)) return;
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
  build(); players.forEach(place);
  timeLeft = +$('duration').value;
  score = kings = 0; germWait = 1; foodWait = 3; result = null;
  state = 'count'; clock = -3; message = '';
  beep(440, .1, 'square', .05, 'count'); render();
}
function finish() {
  state = 'idle';
  const holes = cavities();
  const stars = holes >= LOSE_AT ? 0 : !holes ? 3 : holes <= 2 ? 2 : 1;
  const ranking = [...players.values()].sort((a, b) => b.points - a.points)
    .map(p => ({ id: p.id, bot: p.bot, name: p.name.replace('Bot ', '🤖'), color: COLORS[p.color], team: p.team, points: p.points }));
  // Nilai sama berarti peringkat sama.
  ranking.forEach((r, i) => r.rank = i && r.points === ranking[i - 1].points ? ranking[i - 1].rank : i + 1);
  result = { stars, score, holes, ranking, scores: [...scores], tip: rand(TIPS) };
  const win = scores[0] === scores[1] ? -1 : scores[0] > scores[1] ? 0 : 1;
  if (mode === 'solo') {
    const best = ranking.filter(r => r.rank === 1);
    message = best.length > 1 ? 'Seri! Juaranya lebih dari satu' : `🏆 ${best[0].name} juara!`;
  } else if (mode === 'team') message = win < 0 ? 'Seri!' : `🏆 Tim ${TEAMS[win].name} menang!`;
  else message = ['Gigi sakit! Ayo coba lagi', 'Lumayan, jaga lebih rajin!', 'Gigimu hebat!', 'Gigi kinclong sempurna!'][stars];
  // Hasil tiap anak juga muncul di HP-nya.
  for (const r of ranking) {
    const text = mode === 'solo' ? `Juara ${r.rank}! ${r.points} poin`
      : mode === 'team' ? `${win < 0 ? 'Seri' : win === r.team ? 'Timmu menang' : 'Timmu kalah'} · kamu ${r.points} poin`
      : `Kamu dapat ${r.points} poin`;
    if (!r.bot && r.id !== 'keyboard') socket.emit('fx', { id: r.id, text });
  }
  germs = []; foods = [];
  players.forEach(p => { p.ix = p.iy = 0; });
  beep(523, .25, 'triangle', .1, 'win'); render();
}

/* ---------- kuman & makanan ---------- */
function addGerm(x, y, king) {
  if (germs.length >= 24) return;
  const hp = king ? LEVELS[$('theme').value].king + players.size * 2 : 1;
  germs.push({ x, y, king, hp, max: hp, r: king ? 44 : 18, tooth: null, hurt: 0, phase: Math.random() * 7 });
}
// Kuman muncul dari sudut mulut.
const corner = () => ({ x: Math.random() < .5 ? 70 : W - 70, y: 330 + Math.random() * 140 });
function addFood() {
  const open = teeth.filter(t => !t.hole);
  if (!open.length) return;
  const left = Math.random() < .5;
  foods.push({ kind: rand(FOODS), x: left ? 40 : W - 40, y: 340 + Math.random() * 120, tooth: rand(open) });
}
// Maju ke arah tujuan; mengembalikan true kalau sudah sampai.
function approach(o, goal, speed, dt) {
  const d = near(o, goal), step = speed * dt;
  if (d <= step) { o.x = goal.x; o.y = goal.y; return true; }
  o.x += (goal.x - o.x) / d * step; o.y += (goal.y - o.y) / d * step;
  return false;
}
function germsAct(dt, level) {
  for (const k of germs) {
    k.hurt -= dt;
    if (!k.tooth || k.tooth.hole) {
      const open = teeth.filter(t => !t.hole);
      if (!open.length) continue;
      k.tooth = rand(open);
      k.dx = (Math.random() - .5) * 50; k.dy = (Math.random() - .5) * 40;
    }
    const goal = { x: k.tooth.x + k.dx, y: k.tooth.y + k.dy };
    if (approach(k, goal, k.king ? 45 : 70, dt)) k.tooth.dirt = Math.min(100, k.tooth.dirt + level.dirt * (k.king ? 3 : 1) * dt);
  }
  // Gigi yang penuh plak terlalu lama jadi berlubang.
  for (const t of teeth) {
    if (t.hole || t.dirt < 100) continue;
    t.rot += dt;
    if (t.rot >= ROT_TIME) {
      t.hole = true;
      float('Gigi berlubang!', t.x, t.y, '#ff8a8a');
      beep(140, .4, 'sawtooth', .06, 'hole'); render();
    }
  }
}
function foodsAct(dt) {
  for (const f of [...foods]) {
    if (!approach(f, f.tooth, 75, dt)) continue;
    foods.splice(foods.indexOf(f), 1);
    const t = f.tooth;
    if (f.kind.good) {
      if (!t.hole) { t.dirt = Math.max(0, t.dirt - 40); t.rot = 0; }
      if (mode === 'coop') score += 10;   // bukan jasa siapa pun, jadi hanya dihitung saat kerja sama
      float(`${f.kind.name} bikin gigi kuat${mode === 'coop' ? ' +10' : ''}`, t.x, t.y, '#8dff9b'); beep(880, .15, 'sine', .06, 'yum');
    } else {
      if (!t.hole) t.dirt = Math.min(100, t.dirt + 45);
      addGerm(t.x - 20, t.y, false); addGerm(t.x + 20, t.y, false);
      float(`${f.kind.name} mengundang kuman!`, t.x, t.y, '#ffb020'); beep(200, .2, 'sawtooth', .06, 'yuck');
    }
  }
}

/* ---------- bot ---------- */
function think(p, dt) {
  p.think -= dt;
  if (p.think > 0) return;
  p.think = .25 + Math.random() * .2;
  const closest = list => list.sort((a, b) => near(a, p) - near(b, p))[0];
  const goal = closest(foods.filter(f => !f.kind.good))
    || closest(teeth.filter(t => !t.hole && t.dirt > 70))
    || closest([...germs])
    || closest(teeth.filter(t => !t.hole && t.dirt > 0))
    || { x: W / 2, y: H / 2 };
  const d = near(goal, p) || 1;
  if (d < REACH * .7) { p.ix = p.iy = 0; press(p); p.think = .3 + Math.random() * .25; }
  else { p.ix = (goal.x - p.x) / d * .65; p.iy = (goal.y - p.y) / d * .65; }
}

function update(dt) {
  for (const f of floats) { f.life -= dt; f.y -= 30 * dt; }
  floats = floats.filter(f => f.life > 0);
  for (const p of players.values()) {
    p.cool -= dt; p.swing -= dt;
    if (p.bot && state === 'play') think(p, dt);
    const len = Math.hypot(p.ix, p.iy);
    if (len > .15) {
      p.fx = p.ix / len; p.fy = p.iy / len;
      p.x = Math.max(70, Math.min(W - 70, p.x + p.ix * SPEED * dt));
      p.y = Math.max(150, Math.min(650, p.y + p.iy * SPEED * dt));
    }
  }
  // Pemain saling dorong supaya tidak menumpuk.
  const list = [...players.values()];
  list.forEach((a, i) => list.slice(i + 1).forEach(b => {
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
  germWait -= dt;
  if (germWait <= 0) { const at = corner(); addGerm(at.x, at.y, false); germWait = level.germ / crowd; }
  foodWait -= dt;
  if (foodWait <= 0) { addFood(); foodWait = level.food / Math.sqrt(crowd); }
  // Raja kuman datang di pertengahan dan menjelang akhir ronde.
  const total = +$('duration').value;
  if (kings < [.45, .8].filter(k => clock >= total * k).length) {
    kings++; const at = corner(); addGerm(at.x, at.y, true);
    float('RAJA KUMAN datang!', W / 2, H / 2, '#e2a6ff'); beep(110, .6, 'sawtooth', .08, 'king');
  }
  germsAct(dt, level); foodsAct(dt);
  if (timeLeft <= 0 || cavities() >= LOSE_AT) finish();
}

/* ---------- gambar ---------- */
function label(text, x, y, size, color = '#fff6dc', align = 'center') {
  g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.textAlign = align;
  g.lineJoin = 'round'; g.lineWidth = size / 4; g.strokeStyle = '#3a0d1c';
  g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
}
const disc = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const box = (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

function mouth() {
  box(10, 74, W - 20, 634, 220, '#e8667a');   // bibir
  box(38, 100, W - 76, 582, 190, '#7a1f35');
  box(270, 300, 460, 260, 130, '#d9566d'); box(496, 330, 8, 170, 4, '#b93f57');   // lidah
  box(96, 130, W - 192, 110, 55, '#f08ea0'); box(96, 564, W - 192, 110, 55, '#f08ea0');   // gusi
}
function tooth(t) {
  const w = 86, h = 96, x = t.x - w / 2, y = t.y - h / 2;
  const top = t.jaw ? 30 : 14, bottom = t.jaw ? 14 : 30;
  g.beginPath(); g.roundRect(x, y, w, h, [top, top, bottom, bottom]);
  g.fillStyle = t.hole ? '#b9a48c' : '#fdfcf4'; g.fill();
  g.strokeStyle = '#c9c3b0'; g.lineWidth = 3; g.stroke();
  if (t.hole) { disc(t.x - 6, t.y, 22, '#3b2416'); disc(t.x + 14, t.y + 14, 12, '#3b2416'); return; }
  // Plak kuning, makin tebal makin kotor.
  const k = t.dirt / 100;
  g.globalAlpha = Math.min(1, k * 1.3);
  for (const [dx, dy, r] of [[-22, -20, 17], [18, -8, 21], [-10, 22, 19], [24, 28, 11], [8, -32, 9]]) disc(t.x + dx, t.y + dy, r * (.4 + k * .6), '#d9a821');
  g.globalAlpha = 1;
  if (t.dirt >= 100) {
    if (Math.floor(performance.now() / 200) % 2) { g.strokeStyle = '#ff3b3b'; g.lineWidth = 7; g.stroke(); }
    label('SIKAT!', t.x, t.y + 6, 20, '#ff6b6b');
    box(x + 6, t.jaw ? y - 14 : y + h + 5, (w - 12) * (1 - t.rot / ROT_TIME), 8, 4, '#ff5d5d');
  } else if (!t.dirt) label('✦', t.x + 24, t.y - 22, 22, '#9fe8ff');
}
function germ(k) {
  const wob = Math.sin(clock * 8 + k.phase) * 3;
  g.save(); g.translate(k.x, k.y + wob);
  const body = k.hurt > 0 ? '#fff' : k.king ? '#8e44c4' : '#6fbf3b';
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + clock; disc(Math.cos(a) * k.r, Math.sin(a) * k.r, k.r * .22, body); }
  disc(0, 0, k.r, body);
  for (const s of [-1, 1]) { disc(s * k.r * .35, -k.r * .15, k.r * .26, '#fff'); disc(s * k.r * .3, -k.r * .1, k.r * .12, '#20130d'); }
  g.strokeStyle = '#20130d'; g.lineWidth = k.r * .12; g.beginPath(); g.arc(0, k.r * .55, k.r * .3, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
  if (k.king) {
    g.fillStyle = '#ffc83d'; g.beginPath();
    for (const [x, y] of [[-24, -38], [-28, -66], [-12, -52], [0, -72], [12, -52], [28, -66], [24, -38]]) g.lineTo(x, y);
    g.fill();
    box(-35, k.r + 12, 70, 9, 4, '#000a'); box(-34, k.r + 13, 68 * k.hp / k.max, 7, 3, '#e2a6ff');
  }
  g.restore();
}
function food(f) {
  disc(f.x, f.y, 28, f.kind.good ? '#d8ffd0' : '#ffd9d0');
  g.strokeStyle = f.kind.good ? '#2f9d4a' : '#e8422f'; g.lineWidth = 5; g.stroke();
  g.font = '32px serif'; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText(f.kind.icon, f.x, f.y + 11);
  label(f.kind.name, f.x, f.y + 46, 16);
}
function hero(p) {
  const color = COLORS[p.color];
  disc(p.x, p.y + 8, R, '#0004');
  // Sikat gigi mengarah ke depan, bergoyang saat dipakai.
  g.save(); g.translate(p.x, p.y);
  g.rotate(Math.atan2(p.fy, p.fx) + (p.swing > 0 ? Math.sin(p.swing * 60) * .5 : 0));
  box(10, -5, 40, 10, 5, color); box(40, -8, 20, 9, 2, '#fff'); box(40, -8, 20, 4, 2, '#4db8ff');
  g.restore();
  if ((state === 'idle' ? $('mode').value : mode) === 'team') { g.strokeStyle = TEAMS[p.team].color; g.lineWidth = 6; g.beginPath(); g.arc(p.x, p.y, R + 6, 0, 7); g.stroke(); }
  g.save(); g.translate(p.x, p.y); drawSkin(g, R, color, p.pattern); g.restore();
  disc(p.x - 7 + p.fx * 6, p.y - 3 + p.fy * 6, 4, '#20130d'); disc(p.x + 7 + p.fx * 6, p.y - 3 + p.fy * 6, 4, '#20130d');
  if (p.swing > 0) for (let i = 0; i < 4; i++) disc(p.x + p.fx * 46 + Math.cos(i * 2 + clock * 20) * 16, p.y + p.fy * 46 + Math.sin(i * 2 + clock * 20) * 16, 6, '#ffffffbb');
  label(p.name.replace('Bot ', '🤖'), p.x, p.y + R + 16, 14, color);
}

function hud() {
  const t = Math.max(0, Math.ceil(timeLeft)), holes = cavities();
  if (mode === 'team') {
    label(`Merah ${scores[0]}`, 30, 36, 28, TEAMS[0].color, 'left');
    label(`Biru ${scores[1]}`, 30, 68, 28, TEAMS[1].color, 'left');
  } else if (mode === 'solo') {
    const top = [...players.values()].sort((a, b) => b.points - a.points)[0];
    if (top?.points) label(`🏆 ${top.name.replace('Bot ', '🤖')} ${top.points}`, 30, 52, 30, COLORS[top.color], 'left');
  } else label(`${score} poin`, 30, 52, 34, '#ffc83d', 'left');
  label(`🦷 berlubang ${holes}/${LOSE_AT}`, W / 2, 50, 28, holes >= LOSE_AT - 2 ? '#ff8a8a' : '#fff6dc');
  label(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 770, 52, 40, t <= 20 ? '#ff8a8a' : '#fff6dc');
}

function draw() {
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr);
  const k = Math.min(w / (W + 16), h / (H + 16));
  g.translate((w - W * k) / 2, (h - H * k) / 2); g.scale(k, k);
  mouth();
  teeth.forEach(tooth);
  germs.forEach(germ);
  foods.forEach(food);
  [...players.values()].sort((a, b) => a.y - b.y).forEach(hero);
  for (const f of floats) label(f.text, f.x, f.y, 22, f.color);
  if (state !== 'idle') {
    hud();
    if (clock >= 0) label(`💡 ${TIPS[Math.floor(clock / 12) % TIPS.length]}`, W / 2, 740, 22);
    if (clock < 1) label(clock < 0 ? String(Math.ceil(-clock)) : 'SIKAT!', W / 2, H / 2 + 30, 120, '#ffc83d');
  } else if (result) {
    label(message, W / 2, 48, 42, '#ffc83d');
    if (mode === 'coop') label(`${'⭐'.repeat(result.stars)}${'☆'.repeat(3 - result.stars)}  ${result.score} poin · ${result.holes} gigi berlubang`, W / 2, 350, 34);
    else {
      // Papan peringkat di tengah mulut.
      box(250, 262, 500, 100 + result.ranking.length * 34, 24, '#2a0a14e6');
      label(mode === 'team' ? `🔴 ${result.scores[0]}  ·  🔵 ${result.scores[1]}` : 'Peringkat', W / 2, 308, 32, '#ffc83d');
      result.ranking.forEach((r, i) => {
        const y = 350 + i * 34, color = mode === 'team' ? TEAMS[r.team].color : r.color;
        label(`${['🥇', '🥈', '🥉'][r.rank - 1] || r.rank + '.'} ${r.name}`, 300, y, 24, color, 'left');
        label(`${r.points}`, 700, y, 24, color, 'right');
      });
      label(`${result.holes} gigi berlubang`, W / 2, 344 + result.ranking.length * 34, 18);
    }
    label(`💡 ${result.tip}`, W / 2, 740, 22);
  } else {
    label('Penjaga Gigi', W / 2, 50, 46, '#ffc83d');
    label('Sikat plak, usir kuman, tendang makanan manis!', W / 2, 350, 30);
    label('Makanan sehat (lingkaran hijau) biarkan lewat.', W / 2, 394, 24, '#8dff9b');
    label(message, W / 2, 740, 24);
  }
}

build(); render();
(function loop(now) {
  update(Math.min((now - last) / 1000, .05) || 0); last = now; draw(); requestAnimationFrame(loop);
})(last);
