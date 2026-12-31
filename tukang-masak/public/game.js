// Layar utama: semua aturan game berjalan di sini. Server hanya meneruskan pesan dari HP.
const socket = io('/' + location.pathname.split('/')[1]), c = document.getElementById('c'), g = c.getContext('2d');
const $ = id => document.getElementById(id);
const MAX = 8, R = 22, SPEED = 250, HUD = 128, W = COLS * TILE, H = ROWS * TILE;
const players = new Map();
let state = 'idle', muted = false, clock = 0, timeLeft = 0, score = 0, served = 0, missed = 0, goals = [], result = null;
let kitchen, mode = 'coop', scores = [0, 0], sway = 0, tiles = [], all = [], orders = [], orderWait = 0, floats = [], message = 'Scan QR atau tambah bot', last = performance.now();

// Diganti otomatis oleh /game-sound.js. Argumen kelima adalah nama kejadian.
function beep(freq, time, type, volume, name) {}

function build() {
  kitchen = KITCHENS[+$('theme').value];
  mode = $('mode').value;
  document.body.style.background = `radial-gradient(circle at 60% 50%,${kitchen.bg[0]},${kitchen.bg[1]} 75%)`;
  tiles = kitchen.map.map((row, y) => [...row].map((type, x) => ({ x, y, type, item: null, work: 0 })));
  all = tiles.flat().filter(t => t.type !== ' ');
}

/* ---------- aksi (dipakai HP, keyboard, dan bot) ---------- */
// Petak dapur di depan koki; kalau kosong, yang terdekat dalam jangkauan.
function target(p) {
  const at = (x, y) => tiles[Math.floor(y / TILE)]?.[Math.floor(x / TILE)];
  const front = at(p.x + p.fx * TILE * .7, p.y + p.fy * TILE * .7);
  if (front && front.type !== ' ') return front;
  const dist = t => Math.hypot((t.x + .5) * TILE - p.x, (t.y + .5) * TILE - p.y);
  return all.filter(t => dist(t) < TILE * 1.05).sort((a, b) => dist(a) - dist(b))[0];
}
const float = (text, x, y, color = '#fff6dc') => floats.push({ text, x, y, color, life: 1.3 });
const sound = (p, freq, name) => { if (!p.bot) beep(freq, .08, 'square', .05, name); };

function interact(p, t) {
  if (!t) return;
  const hand = p.hand, x = (t.x + .5) * TILE, y = t.y * TILE + 20;
  if (CRATES[t.type]) {
    const food = CRATES[t.type];
    if (!hand) { p.hand = food === 'roti' ? { parts: ['roti'] } : { raw: food }; sound(p, 500, 'take'); }
    else if (hand.raw === food || (food === 'roti' && hand.parts?.join() === 'roti')) { p.hand = null; sound(p, 300, 'put'); }
  } else if (t.type === 'X') {
    if (hand) { p.hand = null; sound(p, 180, 'trash'); }
  } else if (t.type === 'J') {
    if (hand) serve(p, x, y);
  } else if (!hand) {
    if (t.item) { p.hand = t.item; t.item = null; t.work = 0; sound(p, 500, 'take'); }
  } else if (!t.item) {
    if (t.type === 'C' && !(hand.raw === 'tomat' || hand.raw === 'selada')) return float('Talenan untuk sayur', x, y);
    if (t.type === 'K' && hand.raw !== 'daging') return float('Kompor untuk daging', x, y);
    t.item = hand; p.hand = null; t.work = 0; sound(p, 300, 'put');
  } else {
    const mix = combine(t.item, hand);
    if (!mix) return float('Tidak bisa digabung', x, y);
    // Di talenan/kompor gabungan dibawa koki, di meja biasa tetap di meja.
    if (t.type === '#') { t.item = mix; p.hand = null; } else { p.hand = mix; t.item = null; t.work = 0; }
    sound(p, 620, 'put');
  }
}
function serve(p, x, y) {
  const order = orders.filter(o => sameDish(p.hand, o.recipe)).sort((a, b) => a.left - b.left)[0];
  if (!order) return float('Tidak ada yang pesan itu', x, y - 30);
  const tip = Math.round(order.left / order.total * 2) * 10;
  const gain = order.recipe.price + tip;
  if (mode === 'battle') scores[p.team] += gain; else score += gain;
  served++; p.served++; p.hand = null;
  orders.splice(orders.indexOf(order), 1);
  float(`+${gain}`, x, y - 30, mode === 'battle' ? TEAMS[p.team].color : '#8dff9b');
  beep(784, .2, 'triangle', .08, 'serve'); render();
}
function press(p) {
  if (state !== 'play') return;
  interact(p, target(p));
}

/* ---------- pemain ---------- */
function setSkin(p, want, pattern) {
  const used = new Set([...players.values()].filter(o => o.id !== p.id).map(o => o.color));
  p.color = used.has(want) ? COLORS.findIndex((_, i) => !used.has(i)) : want;
  p.pattern = pattern;
  if (p.id === 'keyboard') $('color').value = p.color;
  else if (!p.bot && p.color !== want) socket.emit('color', { id: p.id, color: p.color });
}
// Taruh koki di lantai kosong, menyebar dari tengah bawah.
function place(p) {
  const spot = [5, 9, 3, 11, 4, 10, 2, 12].map(x => ({ x: (x + .5) * TILE, y: 8.5 * TILE }))
    .find(s => [...players.values()].every(o => o === p || Math.hypot(o.x - s.x, o.y - s.y) > R * 2)) || { x: 7.5 * TILE, y: 7.5 * TILE };
  Object.assign(p, spot, { vx: 0, vy: 0, ix: 0, iy: 0, fx: 0, fy: 1, hand: null, served: 0, order: null, table: null, station: null, pause: 0 });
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
    const patterns = Object.keys(PATTERNS);
    setSkin(p, spare[Math.random() * spare.length | 0] ?? p.slot, patterns[Math.random() * patterns.length | 0]);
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
  const list = [...players.values()].sort((a, b) => (b.served || 0) - (a.served || 0));
  $('list').replaceChildren(...list.map(p => {
    const li = document.createElement('li'), name = document.createElement('span'), count = document.createElement('b');
    li.style.borderColor = $('mode').value === 'battle' ? TEAMS[p.team].color : COLORS[p.color];
    name.textContent = ($('mode').value === 'battle' ? (p.team ? '🔵 ' : '🔴 ') : '') + (p.bot ? '🤖 ' : '') + p.name.replace('Bot ', '');
    count.textContent = p.served ? `🍽${p.served}` : '';
    li.append(name, count);
    return li;
  }));
  const bots = list.filter(p => p.bot).length, running = state !== 'idle';
  const battle = $('mode').value === 'battle', sides = new Set(list.map(p => p.team));
  $('start').disabled = running || !players.size || (battle && sides.size < 2);
  $('duration').disabled = $('theme').disabled = $('mode').disabled = running;
  $('note').textContent = battle && players.size && sides.size < 2 ? 'Battle butuh minimal 1 koki di tiap tim.' : kitchen.note;
  const text = id => $(id).options[$(id).selectedIndex].text;
  socket.emit('status', { canStart: !$('start').disabled, info: { duration: text('duration'), theme: text('theme'), mode: text('mode'), battle, racing: running, playing: running } });
  $('addBot').disabled = players.size >= MAX;
  $('removeBot').disabled = !bots;
  const kb = players.has('keyboard');
  $('keyboard').textContent = kb ? '⌨️ Keluar dari dapur' : '⌨️ Main pakai keyboard';
  $('keyboard').disabled = !kb && players.size >= MAX;
  $('skinRow').hidden = !kb;
  $('kbTeam').hidden = !kb || !battle;
  $('kbTeam').disabled = running;
  if (kb) $('kbTeam').textContent = `Pindah ke tim ${TEAMS[1 - players.get('keyboard').team].name}`;
}

/* ---------- tombol & keyboard ---------- */
$('addBot').onclick = () => socket.emit('addLocal', { bot: true });
$('removeBot').onclick = () => socket.emit('removeBot');
$('keyboard').onclick = () => players.has('keyboard') ? socket.emit('removeKeyboard') : socket.emit('addLocal', {});
$('start').onclick = start;
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? '🔇 Senyap' : '🔊 Suara'; };
KITCHENS.forEach((k, i) => $('theme').add(new Option(k.name, i)));
// Durasi dan dapur, diingat untuk lain kali.
for (const id of ['duration', 'theme', 'mode']) {
  if ([...$(id).options].some(o => o.value === localStorage[`masak_${id}`])) $(id).value = localStorage[`masak_${id}`];
  $(id).onchange = () => {
    localStorage[`masak_${id}`] = $(id).value;
    if (id !== 'duration') { build(); players.forEach(place); result = null; }
    render();
  };
}
// HP master menekan tombol: maju ke pilihan berikutnya.
socket.on('setup', ({ key }) => {
  if (state !== 'idle' || !['duration', 'theme', 'mode'].includes(key)) return;
  $(key).selectedIndex = ($(key).selectedIndex + 1) % $(key).options.length;
  $(key).onchange();
});
$('kbTeam').onclick = () => { const p = players.get('keyboard'); if (p) socket.emit('team', { team: 1 - p.team }); };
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
  if ($('mode').value === 'battle' && new Set([...players.values()].map(p => p.team)).size < 2) return;
  build(); players.forEach(place);
  timeLeft = +$('duration').value;
  // Target bintang mengikuti lama ronde dan jumlah koki.
  const base = timeLeft / 60 * (50 + 30 * Math.min(players.size, 6));
  scores = [0, 0]; sway = 0;
  goals = [1, 1.6, 2.3].map(k => Math.round(base * k / 10) * 10);
  score = served = missed = 0; orders = []; orderWait = 0; floats = []; result = null;
  state = 'count'; clock = -3; message = '';
  beep(440, .1, 'square', .05, 'count'); render();
}
function finish() {
  state = 'idle';
  const stars = goals.filter(n => score >= n).length;
  result = { stars, score, served, missed, goals, scores: [...scores] };
  if (mode === 'battle') {
    const win = scores[0] === scores[1] ? -1 : scores[0] > scores[1] ? 0 : 1;
    message = win < 0 ? 'Seri!' : `Tim ${TEAMS[win].name} menang!`;
  } else message = ['Dapur kacau! Coba lagi', 'Lumayan!', 'Hebat!', 'Koki bintang tiga!'][stars];
  players.forEach(p => { p.ix = p.iy = 0; p.hand = null; });
  beep(523, .25, 'triangle', .1, 'win'); render();
}

function newOrder() {
  // Setengah menit pertama hanya resep dua bahan.
  const easy = +$('duration').value - timeLeft < 30;
  const recipe = RECIPES[Math.random() * (easy ? 2 : RECIPES.length) | 0];
  const total = 45 + recipe.parts.length * 15;
  orders.push({ recipe, total, left: total });
  beep(988, .1, 'sine', .05, 'order');
}

function move(p, dt) {
  const len = Math.hypot(p.ix, p.iy);
  if (len > .15) { p.fx = p.ix / len; p.fy = p.iy / len; }
  const wx = len > .15 ? p.ix * SPEED : 0, wy = len > .15 ? p.iy * SPEED : 0;
  // Di es kecepatan berubah pelan-pelan, di lantai biasa langsung.
  const grip = kitchen.ice ? Math.min(1, dt * 3) : 1;
  p.vx += (wx - p.vx) * grip; p.vy += (wy - p.vy) * grip;
  p.x += (p.vx + sway) * dt; p.y += p.vy * dt;
  if (state === 'play') {
    const belt = kitchen.belts?.find(b => Math.floor(p.y / TILE) === b.y && p.x >= b.x0 * TILE && p.x < (b.x1 + 1) * TILE);
    if (belt) p.x += belt.dir * 110 * dt;
  }
}
// Ombak: tiap 9 detik kapal miring 2,5 detik, bergantian kiri dan kanan.
const wave = () => kitchen.sway && state === 'play' ? { at: clock % 9, dir: Math.floor(clock / 9) % 2 ? -1 : 1 } : null;
// Koki saling dorong, dan tidak bisa menembus meja.
function collide() {
  const list = [...players.values()];
  list.forEach((a, i) => list.slice(i + 1).forEach(b => {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, over = R * 2 - d;
    if (over <= 0) return;
    a.x -= dx / d * over / 2; a.y -= dy / d * over / 2; b.x += dx / d * over / 2; b.y += dy / d * over / 2;
  }));
  for (const p of list) {
    for (const t of all) {
      const nx = Math.max(t.x * TILE, Math.min(p.x, (t.x + 1) * TILE)), ny = Math.max(t.y * TILE, Math.min(p.y, (t.y + 1) * TILE));
      const dx = p.x - nx, dy = p.y - ny, d = Math.hypot(dx, dy);
      if (d < R && d > 0) { p.x += dx / d * (R - d); p.y += dy / d * (R - d); }
    }
    p.x = Math.max(TILE + R, Math.min(W - TILE - R, p.x)); p.y = Math.max(TILE + R, Math.min(H - TILE - R, p.y));
  }
}

function cook(dt) {
  for (const t of all) {
    const item = t.item;
    if (t.type === 'C' && item?.raw) {
      // Talenan hanya jalan kalau ada koki yang menunggui.
      const chef = [...players.values()].some(p => Math.hypot((t.x + .5) * TILE - p.x, (t.y + .5) * TILE - p.y) < TILE * 1.15);
      if (!chef) continue;
      const before = Math.floor(t.work * 4);
      t.work += dt;
      if (Math.floor(t.work * 4) !== before) beep(250, .05, 'square', .03, 'chop');
      if (t.work >= CHOP_TIME) { t.item = { parts: [item.raw] }; beep(700, .15, 'triangle', .06, 'ready'); }
    } else if (t.type === 'K' && item && !item.burnt) {
      t.work += dt;
      if (item.raw && t.work >= COOK_TIME) { t.item = { parts: [item.raw] }; t.work = 0; beep(700, .15, 'triangle', .06, 'ready'); }
      else if (item.parts && t.work >= BURN_TIME) { t.item = { burnt: true }; beep(140, .4, 'sawtooth', .06, 'burnt'); }
      else if (item.parts && t.work > BURN_TIME - 4 && Math.floor((t.work - dt) * 2) !== Math.floor(t.work * 2)) beep(1200, .08, 'square', .04, 'alarm');
    }
  }
}

function update(dt) {
  for (const f of floats) { f.life -= dt; f.y -= 30 * dt; }
  floats = floats.filter(f => f.life > 0);
  if (state === 'idle') { for (const p of players.values()) move(p, dt); collide(); return; }
  if (state === 'count') {
    const before = Math.ceil(-clock); clock += dt;
    if (clock >= 0) { state = 'play'; beep(880, .3, 'square', .05, 'go'); render(); }
    else if (Math.ceil(-clock) !== before) beep(440, .1, 'square', .05, 'count');
    return;
  }
  clock += dt; timeLeft -= dt;
  if (timeLeft <= 0) return finish();
  const w = wave();
  sway = w && w.at > 6.5 ? w.dir * 120 * Math.sin((w.at - 6.5) / 2.5 * Math.PI) : 0;
  const world = { tiles, all, orders, cooks: [...players.values()], side: p => mode === 'battle' ? p.team : 0 };
  for (const p of players.values()) {
    if (p.bot) thinkBot(p, world, $('level').value, dt, interact);
    move(p, dt);
  }
  collide(); cook(dt);
  const limit = Math.min(5, 2 + Math.floor(players.size / 3));
  orderWait -= dt;
  if (orders.length < limit && (orderWait <= 0 || !orders.length)) {
    newOrder(); orderWait = Math.max(6, 18 - players.size * 2);
  }
  for (const o of orders) o.left -= dt;
  for (const o of orders.filter(o => o.left <= 0)) {
    orders.splice(orders.indexOf(o), 1);
    missed++;
    // Di battle pesanan yang lewat tidak menghukum siapa pun.
    if (mode !== 'battle') score = Math.max(0, score - 20);
    float(`${o.recipe.name} batal${mode === 'battle' ? '' : ' −20'}`, W / 2, TILE * 2, '#ff8a8a');
    beep(160, .4, 'sawtooth', .06, 'missed');
  }
}

/* ---------- gambar ---------- */
function label(text, x, y, size, color = '#fff6dc', align = 'center') {
  g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.textAlign = align;
  g.lineJoin = 'round'; g.lineWidth = size / 4; g.strokeStyle = '#2a140c';
  g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
}
const disc = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const box = (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

// Satu bahan siap, lebar s. Semua digambar sendiri.
function part(name, x, y, s) {
  if (name === 'roti') { box(x - s / 2, y - s * .22, s, s * .44, s * .22, '#e8a94f'); disc(x - s * .15, y - s * .08, s * .04, '#fff0c9'); disc(x + s * .18, y - s * .02, s * .04, '#fff0c9'); }
  if (name === 'daging') { box(x - s * .46, y - s * .17, s * .92, s * .34, s * .17, '#8a4a2b'); g.fillStyle = '#4d2414'; for (const d of [-.22, .04, .28]) g.fillRect(x + d * s, y - s * .12, s * .07, s * .24); }
  if (name === 'selada') for (const d of [-.3, -.1, .1, .3]) disc(x + d * s, y, s * .17, d % .2 ? '#6fd14f' : '#57b83c');
  if (name === 'tomat') for (const d of [-.23, .23]) { disc(x + d * s, y, s * .23, '#e8422f'); disc(x + d * s, y, s * .1, '#ff9d86'); }
}
function food(item, x, y, s) {
  if (!item) return;
  if (item.burnt) { disc(x, y, s * .4, '#1d1714'); disc(x - s * .1, y - s * .1, s * .12, '#4a3f3a'); return; }
  if (item.raw === 'tomat') { disc(x, y, s * .36, '#e8422f'); box(x - s * .1, y - s * .44, s * .2, s * .14, 3, '#3f8f34'); return; }
  if (item.raw === 'selada') { disc(x, y, s * .38, '#57b83c'); disc(x, y, s * .24, '#86dd63'); disc(x, y, s * .1, '#c4f5a8'); return; }
  if (item.raw === 'daging') { box(x - s * .42, y - s * .28, s * .84, s * .56, s * .26, '#e2707a'); box(x - s * .24, y - s * .06, s * .48, s * .12, s * .06, '#ffd3d6'); return; }
  // Tumpukan: roti bawah, isi, roti atas.
  disc(x, y + s * .05, s * .5, '#ffffffcc');
  const fill = ['daging', 'selada', 'tomat'].filter(n => item.parts.includes(n)), bread = item.parts.includes('roti');
  const layers = bread && fill.length ? ['roti', ...fill, 'roti'] : bread ? ['roti'] : fill;
  const gap = s * .17;
  layers.forEach((n, i) => part(n, x, y + ((layers.length - 1) / 2 - i) * gap, s * .85));
}
function bar(x, y, w, k, color) {
  box(x - w / 2, y, w, 9, 4, '#000a');
  box(x - w / 2 + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, k)), 7, 3, color);
}

function station(t) {
  const x = t.x * TILE, y = t.y * TILE, mx = x + TILE / 2, my = y + TILE / 2;
  box(x + 1, y + 1, TILE - 2, TILE - 2, 10, kitchen.counter[0]); box(x + 5, y + 4, TILE - 10, TILE - 12, 8, kitchen.counter[1]);
  if (CRATES[t.type]) {
    box(x + 7, y + 7, TILE - 14, TILE - 14, 6, '#7a4a28');
    food(t.type === 'R' ? { parts: ['roti'] } : { raw: CRATES[t.type] }, mx, my - 3, 38);
    label(CRATES[t.type], mx, y + TILE - 6, 12);
  }
  if (t.type === 'C') { box(x + 9, y + 12, TILE - 18, TILE - 24, 4, '#f7e3bd'); box(x + 12, y + 15, 7, 24, 2, '#b9c4cc'); }
  if (t.type === 'K') { box(x + 6, y + 6, TILE - 12, TILE - 12, 8, '#3d4654'); disc(mx, my, 21, t.item && !t.item.burnt ? '#ff7a2f' : '#232a35'); disc(mx, my, 16, '#596273'); }
  if (t.type === 'J') { box(x + 3, y + 3, TILE - 6, TILE - 6, 6, '#2f9d6a'); label('SAJI', mx, my + 6, 17); }
  if (t.type === 'X') { box(x + 17, y + 18, 30, 34, 6, '#5b6472'); box(x + 13, y + 12, 38, 9, 3, '#8b95a5'); }
  food(t.item, mx, my - 4, 40);
  if (t.type === 'C' && t.item?.raw && t.work) bar(mx, y + 2, 50, t.work / CHOP_TIME, '#8dff9b');
  if (t.type === 'K' && t.item?.raw) bar(mx, y + 2, 50, t.work / COOK_TIME, '#8dff9b');
  if (t.type === 'K' && t.item?.parts) {
    bar(mx, y + 2, 50, t.work / BURN_TIME, '#ff5d5d');
    if (t.work > BURN_TIME - 4 && Math.floor(t.work * 4) % 2) label('!', x + TILE - 10, y + 24, 30, '#ff5d5d');
  }
}

function chef(p) {
  const color = COLORS[p.color];
  disc(p.x, p.y + 8, R, '#0004');
  if (mode === 'battle') { g.strokeStyle = TEAMS[p.team].color; g.lineWidth = 6; g.beginPath(); g.ellipse(p.x, p.y + 12, R + 7, R * .7, 0, 0, 7); g.stroke(); }
  g.save(); g.translate(p.x, p.y); drawSkin(g, R, color, p.pattern); g.restore();
  disc(p.x - 7 + p.fx * 6, p.y + p.fy * 6, 4, '#20130d'); disc(p.x + 7 + p.fx * 6, p.y + p.fy * 6, 4, '#20130d');
  // Topi koki, berwarna tim saat battle.
  const hat = mode === 'battle' ? TEAMS[p.team].color : '#fff';
  for (const [dx, dy, r] of [[-9, -27, 8], [0, -31, 10], [9, -27, 8]]) disc(p.x + dx, p.y + dy, r, hat);
  box(p.x - 12, p.y - 26, 24, 10, 3, hat);
  if (p.hand) food(p.hand, p.x + p.fx * 26, p.y + p.fy * 26, 34);
  label(p.name.replace('Bot ', '🤖'), p.x, p.y + R + 16, 14, color);
}

function hud() {
  box(0, 0, W, HUD - 4, 14, '#0006');
  orders.forEach((o, i) => {
    const x = 8 + i * 138, k = o.left / o.total;
    box(x, 8, 130, 108, 10, k < .25 && Math.floor(clock * 4) % 2 ? '#ffd0c4' : '#fff6dc');
    g.fillStyle = '#3a1d10'; g.textAlign = 'center'; g.font = 'bold 15px "Trebuchet MS",sans-serif';
    g.fillText(o.recipe.name, x + 65, 27, 124);
    food({ parts: o.recipe.parts }, x + 65, 62, 46);
    o.recipe.parts.forEach((n, j) => part(n, x + 65 + (j - (o.recipe.parts.length - 1) / 2) * 28, 94, 24));
    bar(x + 65, 103, 114, k, k > .5 ? '#3fbf6a' : k > .25 ? '#ffb020' : '#ff4d4d');
  });
  const t = Math.max(0, Math.ceil(timeLeft));
  label(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, W - 16, 48, 40, t <= 20 ? '#ff8a8a' : '#fff6dc', 'right');
  if (mode === 'battle') {
    label(`Merah ${scores[0]}`, W - 16, 82, 28, TEAMS[0].color, 'right');
    label(`Biru ${scores[1]}`, W - 16, 114, 28, TEAMS[1].color, 'right');
  } else {
    label(`${score} poin`, W - 16, 84, 28, '#ffc83d', 'right');
    label(goals.map(n => score >= n ? '⭐' : `☆${n}`).join(' '), W - 16, 112, 16, '#fff6dc', 'right');
  }
}
// Warung Malam: gelap, kecuali sekitar koki, kompor, dan jendela saji.
const night = document.createElement('canvas');
function darkness() {
  night.width = W; night.height = H;
  const n = night.getContext('2d');
  n.fillStyle = '#04050df2'; n.fillRect(0, 0, W, H);
  n.globalCompositeOperation = 'destination-out';
  const light = (x, y, r) => {
    const glow = n.createRadialGradient(x, y, r * .35, x, y, r);
    glow.addColorStop(0, '#000f'); glow.addColorStop(1, '#0000');
    n.fillStyle = glow; n.beginPath(); n.arc(x, y, r, 0, 7); n.fill();
  };
  for (const p of players.values()) light(p.x, p.y, TILE * 2.6);
  for (const t of all) if (t.type === 'J' || (t.type === 'K' && t.item)) light((t.x + .5) * TILE, (t.y + .5) * TILE, TILE * 1.4);
  g.drawImage(night, 0, 0);
}
function floor() {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { g.fillStyle = kitchen.floor[(x + y) % 2]; g.fillRect(x * TILE, y * TILE, TILE, TILE); }
  if (kitchen.ice) for (let i = 0; i < 40; i++) { g.strokeStyle = '#ffffffaa'; g.lineWidth = 3; const x = (i * 197) % (W - 160) + 80, y = (i * 131) % (H - 160) + 80; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 22, y - 12); g.stroke(); }
  for (const b of kitchen.belts || []) {
    g.fillStyle = '#343a45'; g.fillRect(b.x0 * TILE, b.y * TILE + 4, (b.x1 - b.x0 + 1) * TILE, TILE - 8);
    const move = state === 'play' ? (clock * 110) % TILE : 0;
    g.strokeStyle = '#ffc83d99'; g.lineWidth = 6;
    for (let i = b.x0; i <= b.x1; i++) {
      const x = i * TILE + (b.dir > 0 ? move : TILE - move), y = b.y * TILE + TILE / 2;
      if (x < b.x0 * TILE + 8 || x > (b.x1 + 1) * TILE - 8) continue;
      g.beginPath(); g.moveTo(x - 7 * b.dir, y - 14); g.lineTo(x + 7 * b.dir, y); g.lineTo(x - 7 * b.dir, y + 14); g.stroke();
    }
  }
}

function draw() {
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr);
  const k = Math.min(w / (W + 16), h / (H + HUD + 16));
  g.translate((w - W * k) / 2, (h - (H + HUD) * k) / 2); g.scale(k, k);
  if (state !== 'idle') hud(); else {
    label(result ? message : kitchen.name, W / 2, 62, 50, '#ffc83d');
    const summary = !result ? message || kitchen.note
      : mode === 'battle' ? `🔴 ${result.scores[0]} poin · 🔵 ${result.scores[1]} poin`
      : `${'⭐'.repeat(result.stars)}${'☆'.repeat(3 - result.stars)}  ${result.score} poin · ${result.served} tersaji · ${result.missed} batal`;
    label(summary, W / 2, 106, 24);
  }
  g.translate(0, HUD);
  floor();
  all.forEach(station);
  if (state === 'play') for (const p of players.values()) {
    const t = !p.bot && target(p);
    if (t) { g.strokeStyle = COLORS[p.color]; g.lineWidth = 4; g.beginPath(); g.roundRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4, 10); g.stroke(); }
  }
  [...players.values()].sort((a, b) => a.y - b.y).forEach(chef);
  if (kitchen.dark && state === 'play') darkness();
  const swell = wave();
  if (swell && swell.at > 5.2) label(swell.dir > 0 ? 'OMBAK  ➡' : '⬅  OMBAK', W / 2, TILE * 1.7, 40, '#9fe8ff');
  for (const f of floats) label(f.text, f.x, f.y, 22, f.color);
  if (state !== 'idle' && clock < 1) label(clock < 0 ? String(Math.ceil(-clock)) : 'MASAK!', W / 2, H / 2 + 40, 120, '#ffc83d');
}

build(); render();
(function loop(now) {
  update(Math.min((now - last) / 1000, .05) || 0); last = now; draw(); requestAnimationFrame(loop);
})(last);
