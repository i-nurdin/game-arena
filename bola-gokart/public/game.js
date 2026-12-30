const socket = io(location.pathname.startsWith('/bola-gokart/') ? '/bola-gokart' : '/'), c = document.getElementById('c'), g = c.getContext('2d');
const $ = id => document.getElementById(id);

/* ---------- lapangan ---------- */
const W = 1500, H = 860, DEPTH = 110, GOAL_TOP = 280, GOAL_BOTTOM = 580, CUT = 90;
const BALL_R = 60, KART_R = 30;
const TEAMS = [{ name: 'Merah', color: '#ff5d5d' }, { name: 'Biru', color: '#4db8ff' }];
// Dinding sebagai satu garis tertutup, termasuk kantong gawang. Sudut dipotong supaya bola tidak macet.
const WALL = [[CUT,0],[W-CUT,0],[W,CUT],[W,GOAL_TOP],[W+DEPTH,GOAL_TOP],[W+DEPTH,GOAL_BOTTOM],[W,GOAL_BOTTOM],[W,H-CUT],[W-CUT,H],
  [CUT,H],[0,H-CUT],[0,GOAL_BOTTOM],[-DEPTH,GOAL_BOTTOM],[-DEPTH,GOAL_TOP],[0,GOAL_TOP],[0,CUT]];
// grip = cengkeraman ban, drag = hambatan, roll = gesekan bola.
const NORMAL = { speed: 1, accel: 1, grip: 9, drag: 1, roll: .5 };
const THEMES = {
  rumput:  { ...NORMAL, name: 'Stadion rumput', out: '#1f4a27', ground: '#3f9a45', stripe: '#47a84d', line: '#ffffffcc', deco: null },
  lumpur:  { ...NORMAL, name: 'Sawah berlumpur', out: '#4f7a32', ground: '#7a5634', stripe: '#80603c', line: '#f3e2bbaa', deco: '🌱', speed: .68, accel: .75, drag: 1.4, roll: 1.2 },
  es:      { ...NORMAL, name: 'Lapangan es', out: '#5d87a8', ground: '#cfeefa', stripe: '#dbf4fd', line: '#2b7bb0aa', deco: '❄️', grip: 1.3, drag: .35, roll: .12 },
  pantai:  { ...NORMAL, name: 'Pantai', out: '#2596b8', ground: '#eccb83', stripe: '#f1d492', line: '#ffffffdd', deco: '🐚' },
  angkasa: { ...NORMAL, name: 'Luar angkasa', out: '#0c0a1f', ground: '#2b2556', stripe: '#312b62', line: '#8ff6ffbb', deco: '✨' },
};
const scatter = Array.from({ length: 34 }, () => [Math.random() * W, Math.random() * H]);

/* ---------- keadaan ---------- */
const players = new Map();                 // pemain manusia
let bots = [], cars = [], minSize = 1;     // cars = gokart yang sedang di lapangan
let state = 'idle', clock = 0, timeLeft = 0, golden = false, score = [0, 0];
let theme = 'rumput', ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, a: 0 }, banner = '', scorer = '', last = performance.now();
const playing = () => state !== 'idle' && state !== 'end';
const teamHumans = t => [...players.values()].filter(p => p.team === t);
const teamSize = () => Math.max(teamHumans(0).length, teamHumans(1).length, minSize);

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

/* ---------- pemain dan bot ---------- */
const newCar = base => ({ x: 0, y: 0, a: 0, v: 0, vx: 0, vy: 0, ix: 0, iy: 0, boost: 0, cool: 0, think: 0, stuck: 0, reverse: 0, tx: W / 2, ty: H / 2, missX: 0, missY: 0, racing: false, ...base });
function newBot(team) {
  let name;
  do name = `Bot ${100 + Math.floor(Math.random() * 900)}`;
  while (bots.some(b => b.name === name));
  const patterns = Object.keys(PATTERNS);
  return newCar({ id: name, name, team, bot: true, pattern: patterns[Math.random() * patterns.length | 0] });
}
// Bot menambal tim sampai jumlah kedua tim sama.
function syncBots() {
  const size = players.size ? teamSize() : 0;
  bots = [0, 1].flatMap(t => {
    const need = Math.max(0, size - teamHumans(t).length), old = bots.filter(b => b.team === t).slice(0, need);
    while (old.length < need) old.push(newBot(t));
    return old;
  });
}

socket.on('connect', () => {
  players.clear(); bots = []; cars = []; state = 'idle'; $('again').hidden = true;
  render(); socket.emit('host', { code: sessionStorage.party });
});
socket.on('room', r => { sessionStorage.party = r.code; $('qr').src = r.qr; $('code').textContent = r.code; $('url').textContent = r.url; });
socket.on('joined', d => {
  // Yang gabung saat pertandingan berjalan ikut di pertandingan berikutnya.
  players.set(d.id, newCar({ id: d.id, name: d.name, team: d.team, pattern: d.pattern || 'polos', bot: false }));
  if (!playing()) syncBots();
  beep(660, .12, 'triangle', .05, 'join'); render();
});
socket.on('left', ({ id }) => {
  const p = players.get(id);
  if (!p) return;
  players.delete(id);
  if (!playing()) syncBots();
  else if (!cars.some(o => !o.bot && players.has(o.id))) stop();
  else if (cars.includes(p)) {          // gantikan dengan bot di posisi yang sama
    const b = Object.assign(newBot(p.team), { x: p.x, y: p.y, a: p.a, vx: p.vx, vy: p.vy, racing: true });
    cars[cars.indexOf(p)] = b; bots.push(b);
  }
  render();
});
socket.on('team', ({ id, team }) => { const p = players.get(id); if (p && !playing()) { p.team = team; syncBots(); render(); } });
socket.on('skin', s => { const p = players.get(s.id); if (p) p.pattern = s.pattern; });
socket.on('move', m => { const p = players.get(m.id); if (p) { p.ix = m.x; p.iy = m.y; } });
socket.on('dash', ({ id }) => { const p = players.get(id); if (p) useTurbo(p); });
socket.on('start', () => start());
socket.on('botSize', ({ add }) => setSize(add));

function useTurbo(p) {
  if (state !== 'play' || !p.racing || p.cool > 0) return;
  p.boost = 1.1; p.cool = 6;
  beep(520, .35, 'sawtooth', p.bot ? .02 : .05, 'turbo');
  if (!p.bot) socket.emit('turbo', { id: p.id, wait: p.cool });
}
function setSize(add) {
  if (playing()) return;
  minSize = add ? 2 : 1; syncBots(); render();
}

function render() {
  for (const t of [0, 1]) {
    const list = [...teamHumans(t), ...bots.filter(b => b.team === t)];
    $(`team${t}`).replaceChildren(...list.map(p => {
      const li = document.createElement('li'), name = document.createElement('span'), note = document.createElement('em');
      li.style.borderColor = TEAMS[t].color;
      name.textContent = `${p.bot ? '🤖' : p.id === 'keyboard' ? '⌨️' : '📱'} ${p.name}`;
      note.textContent = playing() && !cars.includes(p) ? 'tunggu' : '';
      li.append(name, note);
      return li;
    }));
  }
  const busy = playing(), kb = players.get('keyboard');
  $('start').disabled = busy || !players.size;
  $('start').textContent = state === 'end' ? '🔁 Main lagi' : '▶ Mulai pertandingan';
  $('duration').disabled = $('theme').disabled = busy;
  $('addBot').disabled = busy || !players.size || teamSize() >= 2;
  $('removeBot').disabled = busy || minSize < 2 || Math.max(teamHumans(0).length, teamHumans(1).length) >= 2;
  $('keyboard').textContent = kb ? '⌨️ Keluar dari permainan' : '⌨️ Main pakai keyboard';
  $('keyboard').disabled = !kb && players.size >= 4;
  $('kbRow').hidden = !kb;
  if (kb) {
    $('kbTeam').textContent = `Pindah ke tim ${TEAMS[1 - kb.team].name}`;
    $('kbTeam').disabled = busy || teamHumans(1 - kb.team).length >= 2;
  }
  const text = id => $(id).options[$(id).selectedIndex].text;
  socket.emit('status', { canStart: !$('start').disabled, info: { duration: text('duration'), theme: text('theme'), playing: busy, over: state === 'end' } });
}

/* ---------- tombol dan keyboard ---------- */
$('start').onclick = $('again').onclick = start;
$('addBot').onclick = () => setSize(true);
$('removeBot').onclick = () => setSize(false);
$('keyboard').onclick = () => players.has('keyboard') ? socket.emit('removeKeyboard') : socket.emit('addLocal', {});
$('kbTeam').onclick = () => { const p = players.get('keyboard'); if (p) socket.emit('team', { team: 1 - p.team }); };
for (const id of ['duration', 'theme', 'level']) {
  const el = $(id), saved = localStorage['bolagokart_' + id];
  if ([...el.options].some(o => o.value === saved)) el.value = saved;
  el.onchange = () => {
    localStorage['bolagokart_' + id] = el.value;
    if (id === 'theme' && el.value !== 'acak') theme = el.value;
    render();
  };
}
if ($('theme').value !== 'acak') theme = $('theme').value;
// HP master menekan tombol: maju ke pilihan berikutnya.
socket.on('setup', ({ key }) => {
  const el = $(key);
  if (!el || playing()) return;
  el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
  el.onchange();
});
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
  if (!players.has('keyboard')) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) useTurbo(players.get('keyboard')); }
  else if (KEYS[e.code]) { e.preventDefault(); held.add(e.code); steer(); }
});
addEventListener('keyup', e => { if (held.delete(e.code)) steer(); });
addEventListener('blur', () => { held.clear(); steer(); });

/* ---------- pertandingan ---------- */
function start() {
  if (playing() || !players.size) return;
  syncBots();
  cars = [...players.values(), ...bots];
  for (const p of cars) p.racing = true;
  const choice = $('theme').value, keys = Object.keys(THEMES);
  theme = choice === 'acak' ? keys[Math.random() * keys.length | 0] : choice;
  score = [0, 0]; golden = false; timeLeft = $('duration').value * 60;
  $('again').hidden = true;
  kickoff(3); render();
}

// Kembalikan bola dan gokart ke posisi awal, lalu hitung mundur.
function kickoff(seconds) {
  ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, a: 0 };
  for (const t of [0, 1]) {
    const list = cars.filter(p => p.team === t);
    list.forEach((p, i) => {
      Object.assign(p, { x: t ? W * .76 : W * .24, y: H / 2 + (list.length > 1 ? (i ? 180 : -180) : 0),
        a: t ? Math.PI : 0, v: 0, vx: 0, vy: 0, boost: 0, cool: 0, think: 0, stuck: 0, reverse: 0 });
      if (!p.bot) socket.emit('turbo', { id: p.id, wait: 0 });
    });
  }
  state = 'count'; clock = seconds; banner = '';
  beep(440, .1, 'square', .05, 'count');
}

function stop() {
  state = 'idle'; cars.forEach(p => p.racing = false); cars = []; golden = false; banner = '';
  $('again').hidden = true; syncBots();
}

function finish() {
  state = 'end'; $('again').hidden = false;
  cars.forEach(p => p.racing = false);
  [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, .25, 'triangle', .1, 'win'), i * 140));
  render();
}

function goal(team) {
  score[team]++;
  state = 'goal'; clock = 2.2; scorer = `GOL tim ${TEAMS[team].name}!`;
  beep(880, .6, 'sawtooth', .08, 'goal'); render();
}

// Dorong lingkaran keluar dari dinding, lalu pantulkan kecepatannya.
function walls(o, r, bounce) {
  let hit = 0;
  for (let i = 0; i < WALL.length; i++) {
    const [ax, ay] = WALL[i], [bx, by] = WALL[(i + 1) % WALL.length], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / (dx*dx + dy*dy)));
    const nx = o.x - ax - dx * t, ny = o.y - ay - dy * t, d = Math.hypot(nx, ny);
    if (d >= r || !d) continue;
    o.x += nx / d * (r - d); o.y += ny / d * (r - d);
    const vn = o.vx * nx / d + o.vy * ny / d;
    if (vn < 0) { o.vx -= (1 + bounce) * vn * nx / d; o.vy -= (1 + bounce) * vn * ny / d; hit = Math.max(hit, -vn); }
  }
  // Pengaman kalau terhimpit sangat keras.
  o.x = Math.max(-DEPTH + r, Math.min(W + DEPTH - r, o.x)); o.y = Math.max(r, Math.min(H - r, o.y));
  return hit;
}

// Tabrakan dua lingkaran dengan massa; bounce 0..1.
function collide(a, b, min, ma, mb, bounce) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
  if (d >= min) return 0;
  const nx = dx / d, ny = dy / d, over = min - d, share = ma / (ma + mb);
  a.x -= nx * over * (1 - share); a.y -= ny * over * (1 - share);
  b.x += nx * over * share; b.y += ny * over * share;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel >= 0) return 0;
  const j = -(1 + bounce) * rel / (1 / ma + 1 / mb);
  a.vx -= j / ma * nx; a.vy -= j / ma * ny; b.vx += j / mb * nx; b.vy += j / mb * ny;
  return -rel;
}

function drive(p, dt, T) {
  if (p.bot) thinkBot(p, ball, cars.filter(o => o.team === p.team), { W, H }, $('level').value, dt, useTurbo);
  p.boost = Math.max(0, p.boost - dt); p.cool = Math.max(0, p.cool - dt);
  let turn = 0, gas, brake;
  if (p.bot) {            // bot menyetir seperti mobil: ix = belok, iy = gas / mundur
    turn = p.ix; gas = Math.max(0, -p.iy); brake = Math.max(0, p.iy);
  } else {                // pemain: arah stik = arah gokart di layar
    const push = Math.min(1, Math.hypot(p.ix, p.iy)), aim = push > .2;
    gas = 0; brake = 0;
    if (aim) {
      let diff = Math.atan2(p.iy, p.ix) - p.a;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      p.a += Math.max(-9 * dt, Math.min(9 * dt, diff));
      gas = Math.min(1, (push - .2) / .6) * Math.max(0, Math.cos(diff));
      if (Math.cos(diff) < 0 && p.v > 0) brake = .7;   // balik arah: rem dulu sambil memutar
    }
  }
  // Pisahkan kecepatan jadi arah maju dan arah samping: ban yang licin membuat gokart meluncur.
  const fx = Math.cos(p.a), fy = Math.sin(p.a);
  let f = p.vx * fx + p.vy * fy, s = -p.vx * fy + p.vy * fx;
  const skill = p.bot ? BOT_LEVELS[$('level').value].speed : 1;
  const max = (p.boost ? 700 : 440 * skill) * T.speed;
  f += ((p.boost ? 950 : 560 * gas) * T.accel - (f > 0 ? 800 : 380) * brake * T.accel) * dt;
  if (!gas && !p.boost) f *= Math.exp(-1.5 * T.drag * dt);
  if (f > max) f -= (f - max) * Math.min(1, 4 * dt);
  f = Math.max(-230 * T.speed, f);
  s *= Math.exp(-T.grip * dt);
  p.a += turn * 3.2 * dt * Math.max(-1, Math.min(1, f / 130));
  p.vx = f * fx - s * fy; p.vy = f * fy + s * fx; p.v = f;
}

function physics(dt) {
  const T = THEMES[theme];
  for (const p of cars) { drive(p, dt, T); p.x += p.vx * dt; p.y += p.vy * dt; }
  ball.x += ball.vx * dt; ball.y += ball.vy * dt;
  const slow = Math.exp(-T.roll * dt);
  ball.vx *= slow; ball.vy *= slow;
  ball.a += ball.vx / BALL_R * dt;

  cars.forEach((a, i) => cars.slice(i + 1).forEach(b => { if (collide(a, b, KART_R * 2, 1, 1, .5) > 150) beep(200, .09, 'sine', .05, 'bump'); }));
  for (const p of cars) if (collide(p, ball, KART_R + BALL_R, 1.7, 1, .75) > 120) beep(180, .12, 'sine', .08, 'kick');
  if (walls(ball, BALL_R, .82) > 150) beep(320, .08, 'triangle', .05, 'wall');
  for (const p of cars) {
    walls(p, KART_R, .3);
    // Bola terjepit ke dinding: gokart yang mengalah, bukan bolanya menembus.
    const dx = p.x - ball.x, dy = p.y - ball.y, d = Math.hypot(dx, dy) || 1, min = KART_R + BALL_R;
    if (d < min) { p.x = ball.x + dx / d * min; p.y = ball.y + dy / d * min; }
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 950) { ball.vx *= 950 / speed; ball.vy *= 950 / speed; }
}

function update(dt) {
  if (state === 'idle' || state === 'end') return;
  if (state === 'count') {
    const before = Math.ceil(clock); clock -= dt;
    if (clock <= 0) { state = 'play'; clock = 0; beep(880, .3, 'square', .05, 'go'); }
    else if (Math.ceil(clock) !== before) beep(440, .1, 'square', .05, 'count');
    return;
  }
  for (let i = 0; i < 3; i++) physics(dt / 3);
  if (state === 'goal') {
    if ((clock -= dt) <= 0) golden ? finish() : timeLeft <= 0 && score[0] !== score[1] ? finish() : kickoff(2);
    return;
  }
  clock += dt;   // lamanya sejak "Mulai", untuk tulisan GO
  if (ball.x < -20) return goal(1);
  if (ball.x > W + 20) return goal(0);
  if (golden) return;
  timeLeft -= dt;
  if (timeLeft > 0) return;
  timeLeft = 0;
  if (score[0] !== score[1]) return finish();
  golden = true; banner = 'Seri! GOL EMAS'; clock = 0;
  beep(988, .5, 'square', .1, 'goal');
}

/* ---------- gambar ---------- */
function label(text, x, y, size, color = '#fff6dc') {
  g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.textAlign = 'center';
  g.lineJoin = 'round'; g.lineWidth = size / 5; g.strokeStyle = '#101a2c';
  g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
}
function path(points) {
  g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
}

function field() {
  const T = THEMES[theme];
  path(WALL); g.fillStyle = T.ground; g.fill();
  g.save(); g.clip();
  g.fillStyle = T.stripe;
  for (let x = 0; x < W; x += 250) g.fillRect(x, 0, 125, H);
  if (T.deco) {
    g.font = '30px sans-serif'; g.textAlign = 'center'; g.globalAlpha = .55; g.fillStyle = '#000';
    for (const [x, y] of scatter) g.fillText(T.deco, x, y);
    g.globalAlpha = 1;
  }
  g.restore();
  g.strokeStyle = T.line; g.lineWidth = 6;
  g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
  g.beginPath(); g.arc(W / 2, H / 2, 140, 0, 7); g.stroke();
  g.strokeRect(0, 190, 220, 480); g.strokeRect(W - 220, 190, 220, 480);
  for (const t of [0, 1]) {   // jaring gawang berwarna tim
    const x = t ? W : -DEPTH, h = GOAL_BOTTOM - GOAL_TOP;
    g.fillStyle = TEAMS[t].color + '66'; g.fillRect(x, GOAL_TOP, DEPTH, h);
    g.strokeStyle = '#ffffff55'; g.lineWidth = 2; g.beginPath();
    for (let i = 22; i < DEPTH; i += 22) { g.moveTo(x + i, GOAL_TOP); g.lineTo(x + i, GOAL_BOTTOM); }
    for (let i = 25; i < h; i += 25) { g.moveTo(x, GOAL_TOP + i); g.lineTo(x + DEPTH, GOAL_TOP + i); }
    g.stroke();
  }
  path(WALL); g.strokeStyle = '#fff6dc'; g.lineWidth = 12; g.lineJoin = 'round'; g.stroke();
  g.fillStyle = '#ffc83d';
  for (const x of [0, W]) for (const y of [GOAL_TOP, GOAL_BOTTOM]) { g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill(); }
}

function kart(p) {
  const color = TEAMS[p.team].color;
  g.save(); g.translate(p.x, p.y); g.rotate(p.a);
  if (p.boost > 0) { g.fillStyle = '#ffb02e'; g.beginPath(); g.moveTo(-30, -12); g.lineTo(-62 - Math.random() * 18, 0); g.lineTo(-30, 12); g.fill(); }
  g.fillStyle = '#111'; for (const [x, y] of [[-30,-28],[12,-28],[-30,16],[12,16]]) g.fillRect(x, y, 19, 12);
  g.fillStyle = color; g.strokeStyle = '#101a2c'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(-32, -19, 66, 38, 9); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.fillRect(22, -12, 8, 24);
  g.translate(-4, 0); g.rotate(Math.PI / 2); drawSkin(g, 16, color, p.pattern);
  g.restore();
  label(p.name, p.x, p.y - 40, 22, p.id === 'keyboard' || !p.bot ? '#fff6dc' : '#ffffffaa');
}

function drawBall() {
  g.fillStyle = '#0004'; g.beginPath(); g.ellipse(ball.x + 10, ball.y + 14, BALL_R, BALL_R * .9, 0, 0, 7); g.fill();
  g.save(); g.translate(ball.x, ball.y); g.rotate(ball.a);
  g.beginPath(); g.arc(0, 0, BALL_R, 0, 7); g.fillStyle = '#fff'; g.fill(); g.clip();
  g.fillStyle = '#1b2233';
  const penta = (x, y, r) => { g.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); };
  penta(0, 0, 21);
  for (let i = 0; i < 5; i++) penta(Math.cos(i * 1.2566 + 1.57) * 55, Math.sin(i * 1.2566 + 1.57) * 55, 17);
  g.restore();
  g.beginPath(); g.arc(ball.x, ball.y, BALL_R, 0, 7); g.strokeStyle = '#101a2c'; g.lineWidth = 5; g.stroke();
}

function draw() {
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = w * dpr; c.height = h * dpr; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = THEMES[theme].out; g.fillRect(0, 0, w, h);
  const top = Math.max(56, h * .11);          // ruang skor dan waktu
  const s = Math.min(w / (W + DEPTH * 2 + 40), (h - top) / (H + 40));
  g.save(); g.translate(w / 2, top + (h - top) / 2); g.scale(s, s); g.translate(-W / 2, -H / 2);
  field();
  if (state !== 'idle') { cars.forEach(kart); drawBall(); }
  if (state === 'count') label(String(Math.ceil(clock)), W / 2, H / 2 - 110, 200, '#ffc83d');
  if (state === 'play' && !golden && clock < .8) label('GO!', W / 2, H / 2 - 110, 180, '#ffc83d');
  if (state === 'play' && golden && clock < 3) label(banner, W / 2, 170, 100, '#ffc83d');
  if (state === 'goal') label(scorer, W / 2, H / 2 - 120, 130, '#ffc83d');
  if (state === 'idle') {
    drawBall();
    label(players.size ? 'Tekan Mulai kalau semua sudah siap' : 'Scan QR untuk gabung', W / 2, H / 2 - 150, 68, '#ffc83d');
    label($('theme').value === 'acak' ? 'Tema lapangan: Acak' : THEMES[theme].name, W / 2, H / 2 + 190, 40);
  }
  if (state === 'end') {
    const win = score[0] > score[1] ? 0 : 1;
    g.fillStyle = '#101a2ce6'; g.fillRect(W / 2 - 480, H / 2 - 250, 960, 420);
    label('🏆', W / 2, H / 2 - 110, 110);
    label(`Tim ${TEAMS[win].name} menang!`, W / 2, H / 2 + 20, 96, TEAMS[win].color);
    label(`${score[0]} - ${score[1]}${golden ? ' (gol emas)' : ''}`, W / 2, H / 2 + 120, 70);
  }
  g.restore();

  const size = top * .5, y = top * .68, mid = w / 2;
  if (state === 'idle') return label(THEMES[theme].name, mid, y, size * .7);
  const gap = size * (golden ? 5.8 : 4.2);
  label(`MERAH ${score[0]}`, mid - gap, y, size, TEAMS[0].color);
  label(`${score[1]} BIRU`, mid + gap, y, size, TEAMS[1].color);
  const sec = Math.ceil(timeLeft);
  label(golden ? 'GOL EMAS' : `${sec / 60 | 0}:${String(sec % 60).padStart(2, '0')}`, mid, y, size, golden || sec <= 10 ? '#ffc83d' : '#fff6dc');
}

syncBots(); render();
(function loop(now) {
  update(Math.min((now - last) / 1000, .033) || 0); last = now; draw(); requestAnimationFrame(loop);
})(last);
