const socket = io(location.pathname.startsWith('/badminton/') ? '/badminton' : '/'), c = document.getElementById('c'), g = c.getContext('2d');
const $ = id => document.getElementById(id);

/* ---------- lapangan (tampak samping) ---------- */
const W = 1600, H = 900, FLOOR = 780, NET = 800, NET_TOP = 540, LEFT = 100, RIGHT = 1500;
const REACH = 165, GRAVITY = 1400, DRAG = .0019;     // REACH dibuat longgar supaya ramah pemula
const RUN = 540, JUMP = 780, FALL = 2100;
const COURT = { NET, LEFT, RIGHT, FLOOR, NET_TOP, REACH };
const TEAMS = [{ name: 'Merah', color: '#ff5d5d' }, { name: 'Biru', color: '#4db8ff' }];
const THEMES = {
  gor:     { name: 'GOR', sky: ['#2c3550', '#4a5578'], ground: '#1f8a5b', apron: '#c98b4a', line: '#fff' },
  kampung: { name: 'Halaman kampung', sky: ['#7ec8ee', '#dff3ff'], ground: '#a5744a', apron: '#7d9b45', line: '#fff6dc' },
  pantai:  { name: 'Pantai', sky: ['#ff9e6d', '#ffe3a8'], ground: '#eccb83', apron: '#e0b968', line: '#fff' },
  atap:    { name: 'Atap gedung', sky: ['#0c0a1f', '#3b2a6e'], ground: '#6c7080', apron: '#4b4f5e', line: '#ffe066' },
};

/* ---------- keadaan ---------- */
const players = new Map();                 // pemain manusia
let bots = [], team = [[], []], minSize = 1;
let state = 'idle', clock = 0, timeLeft = 0, golden = false, score = [0, 0], banner = '';
let theme = 'gor', last = performance.now();
let shuttle = { x: NET, y: 300, vx: 0, vy: 0 }, trail = [], shot = 0, lastTeam = 0;
let serveTeam = 0, server = null, turn = [0, 0];
const playing = () => state !== 'idle' && state !== 'end';
const court = () => [...team[0], ...team[1]];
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
const newPlayer = base => ({ x: 0, h: 0, vh: 0, ix: 0, iy: 0, swing: 0, kind: 'pukul', cool: 0, anim: 0, think: 0, miss: 0, seen: -1, fx: {}, size: 1, wants: 0, wantsBalloon: false, ...base });
function newBot(t) {
  let name;
  do name = `Bot ${100 + Math.floor(Math.random() * 900)}`;
  while (bots.some(b => b.name === name));
  const patterns = Object.keys(PATTERNS);
  return newPlayer({ id: name, name, team: t, bot: true, pattern: patterns[Math.random() * patterns.length | 0] });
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
  players.clear(); bots = []; team = [[], []]; state = 'idle'; $('again').hidden = true;
  render(); socket.emit('host', { code: sessionStorage.party });
});
socket.on('room', r => { sessionStorage.party = r.code; $('qr').src = r.qr; $('code').textContent = r.code; $('url').textContent = r.url; });
socket.on('joined', d => {
  // Yang gabung saat pertandingan berjalan ikut di pertandingan berikutnya.
  players.set(d.id, newPlayer({ id: d.id, name: d.name, team: d.team, pattern: d.pattern || 'polos', bot: false }));
  if (!playing()) syncBots();
  beep(660, .12, 'triangle', .05, 'join'); render();
});
socket.on('left', ({ id }) => {
  const p = players.get(id);
  if (!p) return;
  players.delete(id);
  if (!playing()) syncBots();
  else if (!court().some(o => !o.bot && players.has(o.id))) stop();
  else if (team[p.team].includes(p)) {          // gantikan dengan bot di posisi yang sama
    const b = Object.assign(newBot(p.team), { x: p.x, h: p.h, vh: p.vh });
    team[p.team][team[p.team].indexOf(p)] = b; bots.push(b);
    if (server === p) server = b;
  }
  render();
});
socket.on('team', ({ id, team: t }) => { const p = players.get(id); if (p && !playing()) { p.team = t; syncBots(); render(); } });
socket.on('skin', s => { const p = players.get(s.id); if (p) p.pattern = s.pattern; });
socket.on('move', m => { const p = players.get(m.id); if (p) steerPlayer(p, m.x, m.y); });
socket.on('act', ({ id, a }) => { const p = players.get(id); if (p) act(p, a); });
socket.on('start', () => start());
socket.on('botSize', ({ add }) => setSize(add));

function steerPlayer(p, x, y) {
  if (y < -.75 && p.iy >= -.75) act(p, 'lompat');     // stik didorong ke atas juga melompat
  p.ix = Math.abs(x) < .2 ? 0 : Math.max(-1, Math.min(1, x * 1.5));
  p.iy = y;
}
function act(p, a) {
  if (!playing() || state === 'count' || !team[p.team].includes(p) || p.fx.beku) return;
  if (a === 'lompat') {
    if (p.h === 0) { p.vh = JUMP; p.h = .01; if (!p.bot) beep(300, .1, 'sine', .03, 'jump'); }
    return;
  }
  if (p.cool > 0) return;
  p.cool = .35; p.swing = .25; p.anim = .25; p.kind = a;
  if (state === 'serve' && p === server) serve();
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
      note.textContent = playing() && !team[t].includes(p) ? 'tunggu' : '';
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
  const el = $(id), saved = localStorage['badminton_' + id];
  if ([...el.options].some(o => o.value === saved)) el.value = saved;
  el.onchange = () => {
    localStorage['badminton_' + id] = el.value;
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
const MOVES = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 };
const ACTS = { KeyW: 'lompat', ArrowUp: 'lompat', Space: 'pukul', KeyJ: 'pukul', KeyK: 'smash' };
function steerKeys() {
  const p = players.get('keyboard');
  if (p) p.ix = Math.sign([...held].reduce((sum, k) => sum + MOVES[k], 0));
}
addEventListener('keydown', e => {
  const p = players.get('keyboard');
  if (!p) return;
  if (ACTS[e.code]) { e.preventDefault(); if (!e.repeat) act(p, ACTS[e.code]); }
  else if (MOVES[e.code]) { e.preventDefault(); held.add(e.code); steerKeys(); }
});
addEventListener('keyup', e => { if (held.delete(e.code)) steerKeys(); });
addEventListener('blur', () => { held.clear(); steerKeys(); });

/* ---------- pertandingan ---------- */
function start() {
  if (playing() || !players.size) return;
  syncBots();
  team = [0, 1].map(t => [...teamHumans(t), ...bots.filter(b => b.team === t)]);
  const choice = $('theme').value, keys = Object.keys(THEMES);
  theme = choice === 'acak' ? keys[Math.random() * keys.length | 0] : choice;
  score = [0, 0]; golden = false; timeLeft = $('duration').value * 60;
  serveTeam = Math.random() < .5 ? 0 : 1; turn = [0, 0];
  $('again').hidden = true;
  resetPowers(); rally(); state = 'count'; clock = 3; beep(440, .1, 'square', .05, 'count');
  render();
}

// Kembali ke posisi servis. Yang servis adalah tim pemenang poin, pemain setim bergantian.
function rally() {
  for (const t of [0, 1]) team[t].forEach((p, i) => {
    const depth = team[t].length > 1 ? (i ? 520 : 240) : 370;
    Object.assign(p, { x: t ? NET + depth : NET - depth, h: 0, vh: 0, swing: 0, cool: 0, anim: 0, seen: -1 });
    delete p.fx.beku;
  });
  server = team[serveTeam][turn[serveTeam]++ % team[serveTeam].length];
  state = 'serve'; clock = 0; trail = []; banner = ''; shot++; lastTeam = 1 - serveTeam;
  holdShuttle();
}
function holdShuttle() {
  shuttle = { x: server.x + (server.team ? -45 : 45), y: FLOOR - server.h - 120 * server.size, vx: 0, vy: 0 };
}

function stop() {
  state = 'idle'; resetPowers(); team = [[], []]; golden = false; banner = '';
  $('again').hidden = true; syncBots();
}
function finish() {
  state = 'end'; $('again').hidden = false; resetPowers();
  [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, .25, 'triangle', .1, 'win'), i * 140));
  render();
}
function point(t, why) {
  score[t]++; serveTeam = t;
  state = 'point'; clock = 1.8; banner = why;
  beep(880, .4, 'triangle', .08, 'point'); render();
}

/* ---------- fisika kok ---------- */
// Hambatan udara sebanding kuadrat kecepatan: melesat saat dipukul, lalu cepat melambat.
function fly(k, dt) {
  const f = 1 / (1 + DRAG * Math.hypot(k.vx, k.vy) * dt);
  k.vx *= f; k.vy = k.vy * f + GRAVITY * dt;
  const px = k.x, py = k.y;
  k.x += k.vx * dt; k.y += k.vy * dt;
  if ((px - NET) * (k.x - NET) > 0 || px === k.x) return false;
  const at = py + (k.y - py) * (NET - px) / (k.x - px);
  if (at < NET_TOP) return false;
  k.x = px; k.vx *= -.12; k.vy *= .3;          // kena net: jatuh di sisi pemukul
  return true;
}
// Terbangkan salinan kok sampai turun ke ketinggian tertentu di atas lantai.
function landing(from, height = 0) {
  const k = { ...from };
  let net = false, t = 0;
  while (t < 6 && !(k.vy > 0 && k.y >= FLOOR - height)) { net = fly(k, 1 / 120) || net; t += 1 / 120; }
  return { x: k.x, net, t };
}
const velocity = (dir, speed, deg) => ({ vx: dir * speed * Math.cos(deg * Math.PI / 180), vy: -speed * Math.sin(deg * Math.PI / 180) });
// Cari kekuatan pukulan supaya kok jatuh di titik tujuan; naikkan sudut kalau tersangkut net.
function arc(dir, target, angles) {
  let v;
  for (const deg of angles) {
    let lo = 100, hi = 6000;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2, r = landing({ ...shuttle, ...velocity(dir, mid, deg) });
      if (r.net || (r.x - target) * dir < 0) lo = mid; else hi = mid;
    }
    v = velocity(dir, hi, deg);
    const r = landing({ ...shuttle, ...v });
    if (!r.net && Math.abs(r.x - target) < 40) break;
  }
  return v;
}
// Smash: kecepatan tinggi, pilih sudut paling menukik yang masih lewat net.
function smash(dir, target, speed) {
  // Kok sudah di bawah bibir net: smash menghantam net.
  if (shuttle.y > NET_TOP - 20) return velocity(dir, speed * .75, -6);
  for (let deg = -40; deg <= 20; deg += 2) {
    const v = velocity(dir, speed, deg), r = landing({ ...shuttle, ...v });
    if (!r.net && (r.x - target) * dir >= 0) return v;
  }
  return arc(dir, target, [20, 35]);
}

// off = 0 (pas di tengah raket) sampai 1 (ujung jangkauan): makin pinggir makin kurang akurat.
function strike(p, kind, off) {
  const dir = p.team ? -1 : 1, aim = p.ix * dir;
  const error = (Math.random() - .5) * 2 * off * off * 170;
  const fire = kind === 'smash' && !!p.fx.api;
  const power = kind === 'smash' && (p.h > 30 || fire);
  // Arahkan stik ke lawan untuk pukulan jauh, menjauh untuk pukulan pendek.
  const depth = power ? 380 + aim * 160 : aim > .4 ? 590 : aim < -.4 ? 190 : 430;
  const target = NET + dir * Math.max(90, depth + error);
  // Smash api: lebih kencang, bisa tanpa lompat, dan tidak akan menyangkut di net.
  const v = fire && shuttle.y > NET_TOP - 20 ? arc(dir, target, [18, 30, 45, 60]) : power ? smash(dir, target, fire ? 3600 : 2400) : arc(dir, target, kind === 'smash' ? [24, 36, 48, 62, 74] : [54, 64, 73, 80]);
  Object.assign(shuttle, v);
  shuttle.fire = fire;
  if (fire) { delete p.fx.api; burst(shuttle.x, shuttle.y, '#ff7a45', 30); }
  lastTeam = p.team; shot++; p.swing = 0; p.anim = .25;
  power ? beep(240, .2, 'sawtooth', .09, 'smash') : beep(700, .08, 'triangle', .08, 'hit');
}
function serve() {
  const dir = server.team ? -1 : 1;
  holdShuttle();
  shuttle.fire = false;
  Object.assign(shuttle, arc(dir, NET + dir * (380 + Math.random() * 220), [52, 62, 72]));
  lastTeam = server.team; shot++; server.swing = 0; server.anim = .25; state = 'play';
  beep(700, .08, 'triangle', .08, 'hit');
}

/* ---------- gerak ---------- */
function move(dt) {
  const level = $('level').value;
  for (const p of court()) {
    const frozen = !!p.fx.beku;
    if (p.bot && !frozen) {
      thinkBot(p, { shuttle, shot, mine: state === 'play' && lastTeam !== p.team, mates: team[p.team], level, court: COURT, balloon,
        landing: h => landing(shuttle, h) }, dt, act);
    }
    p.cool = Math.max(0, p.cool - dt); p.swing = Math.max(0, p.swing - dt); p.anim = Math.max(0, p.anim - dt);
    if (!frozen) p.x += p.ix * (p.fx.balik ? -1 : 1) * (p.fx.kilat ? 1.55 : 1) * RUN * (p.bot ? BOT_LEVELS[level].speed : 1) * dt;
    p.x = p.team ? Math.max(NET + 45, Math.min(W - 30, p.x)) : Math.max(30, Math.min(NET - 45, p.x));
    if (p.h > 0 && !frozen) { p.vh -= FALL * dt; p.h = Math.max(0, p.h + p.vh * dt); }
  }
}
function tryHits() {
  let best, off = 2;
  for (const p of court()) {
    // Satu tim hanya boleh memukul sekali; kok harus berada di sisi sendiri.
    if (!p.swing || p.team === lastTeam || (shuttle.x - NET) * (p.team ? 1 : -1) < -25) continue;
    const d = Math.hypot(shuttle.x - (p.x + (p.team ? -25 : 25) * p.size), shuttle.y - (FLOOR - p.h - 140 * p.size)) / (REACH * p.size);
    if (d <= 1 && d < off) { best = p; off = d; }
  }
  if (best) strike(best, best.kind, off);
}

function update(dt) {
  animatePowers(dt);
  if (!playing()) return;
  if (state === 'count') {
    const before = Math.ceil(clock); clock -= dt;
    if (clock <= 0) { state = 'serve'; clock = 0; beep(880, .3, 'square', .05, 'go'); }
    else if (Math.ceil(clock) !== before) beep(440, .1, 'square', .05, 'count');
    return;
  }
  if (state === 'point') {
    move(dt);
    if (shuttle.y < FLOOR) { fly(shuttle, dt); shuttle.y = Math.min(FLOOR, shuttle.y); }
    if ((clock -= dt) <= 0) {
      if (golden || timeLeft <= 0 && score[0] !== score[1]) return finish();
      rally();
    }
    return;
  }
  if (!golden) {
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      if (score[0] !== score[1]) return finish();
      golden = true; banner = 'Seri! POIN EMAS';
      beep(988, .5, 'square', .1, 'point');
    }
  }
  clock += dt;
  updatePowers(dt);
  if (state === 'serve') {
    move(dt); holdShuttle();
    // Bot servis sendiri; pemain yang diam terlalu lama diservis otomatis.
    if (clock > (server.bot ? 1.1 : 5)) { server.anim = .25; serve(); }
    return;
  }
  for (let i = 0; i < 4; i++) {
    move(dt / 4);
    if (fly(shuttle, dt / 4)) beep(150, .12, 'sine', .08, 'net');
    tryHits();
    if (shuttle.y < FLOOR) continue;
    shuttle.y = FLOOR; shuttle.vx = shuttle.vy = 0;
    beep(120, .1, 'sine', .08, 'floor');
    const side = shuttle.x < NET ? 0 : 1;
    if (shuttle.x < LEFT || shuttle.x > RIGHT) return point(1 - lastTeam, 'Keluar!');
    return point(1 - side, side === lastTeam ? 'Tidak lewat net!' : `Poin tim ${TEAMS[1 - side].name}!`);
  }
  trail.push([shuttle.x, shuttle.y]);
  if (trail.length > 10) trail.shift();
}

/* ---------- gambar ---------- */
function label(text, x, y, size, color = '#fff6dc') {
  g.font = `bold ${size}px "Trebuchet MS",sans-serif`; g.textAlign = 'center';
  g.lineJoin = 'round'; g.lineWidth = size / 5; g.strokeStyle = '#101a2c';
  g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
}
const rect = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
const disc = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const poly = (color, ...points) => { g.fillStyle = color; g.beginPath(); points.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); };
const line = (x1, y1, x2, y2, color, width) => { g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };

// Latar tiap tema, digambar di belakang lapangan.
const SCENES = {
  gor() {
    for (let row = 0; row < 3; row++) {
      rect(-400, 400 + row * 80, W + 800, 80, ['#39415e', '#333a55', '#2d334c'][row]);
      for (let x = -380 + row * 25; x < W + 380; x += 62) disc(x, 415 + row * 80, 17, ['#ffc83d88', '#ff5d5d88', '#4db8ff88', '#fff6'][(x + row * 7 & 1023) % 4]);
    }
    for (const x of [250, 800, 1350]) { rect(x - 90, 90, 180, 24, '#fff6dc'); poly('#fff6dc14', [x - 90, 114], [x + 90, 114], [x + 230, FLOOR], [x - 230, FLOOR]); }
  },
  kampung() {
    disc(1350, 170, 60, '#ffe066');
    for (const [x, color] of [[60, '#f2d8a7'], [470, '#bfe3c0'], [1020, '#f4c3b2']]) {
      rect(x, 540, 260, 240, color); poly('#b0492f', [x - 30, 550], [x + 130, 430], [x + 290, 550]);
      rect(x + 40, 630, 70, 150, '#7a4a2b'); rect(x + 150, 610, 70, 60, '#5d87a8');
    }
    for (const x of [390, 1420]) { rect(x - 12, 540, 24, 240, '#7a4a2b'); for (const [dx, dy] of [[0, -20], [-60, 20], [60, 20]]) disc(x + dx, 520 + dy, 65, '#3f8f3a'); }
    line(-100, 380, W + 100, 410, '#5b4636', 4);
    for (let x = 40; x < W; x += 130) poly(['#ff5d5d', '#fff', '#ffc83d'][(x / 130 | 0) % 3], [x, 384 + x / 55], [x + 50, 385 + x / 55], [x + 25, 430 + x / 55]);
  },
  pantai() {
    disc(400, 560, 120, '#fff3b0');
    rect(-400, 560, W + 800, 220, '#2596b8');
    for (let y = 590; y < 760; y += 45) for (let x = -300 + y % 90; x < W + 300; x += 190) line(x, y, x + 70, y, '#ffffff88', 5);
    for (const [x, lean] of [[110, 60], [1500, -70]]) {
      line(x, FLOOR, x + lean, 390, '#8a5a32', 30);
      for (const [dx, dy] of [[-150, 30], [-100, -70], [20, -100], [130, -60], [150, 50]]) line(x + lean, 390, x + lean + dx, 390 + dy, '#2f8f4a', 26);
    }
  },
  atap() {
    disc(1280, 180, 50, '#fff6dc'); disc(1305, 165, 45, '#1b1640');
    for (let i = 0; i < 40; i++) disc((i * 397) % W, (i * 173) % 380, 2.5, '#fff9');
    for (let x = -300, i = 0; x < W + 300; x += 150, i++) {
      const top = 420 + (i * 97) % 230;
      rect(x, top, 135, FLOOR - top, i % 2 ? '#1b1838' : '#25214a');
      for (let wx = x + 18; wx < x + 120; wx += 34) for (let wy = top + 22; wy < 700; wy += 44) if ((wx * 7 + wy * 3) % 5 < 2) rect(wx, wy, 14, 20, '#ffd86699');
    }
    for (let x = -200; x < W + 200; x += 110) rect(x, 710, 10, 70, '#8b8fa0');
    rect(-400, 705, W + 800, 12, '#8b8fa0');
  },
};

function field() {
  const T = THEMES[theme];
  SCENES[theme]();
  rect(-2000, FLOOR, W + 4000, 2000, T.apron);
  rect(LEFT, FLOOR, RIGHT - LEFT, 46, T.ground);
  for (const x of [LEFT, NET - 200, NET + 200, RIGHT]) rect(x - 4, FLOOR, 8, 46, T.line);
  rect(LEFT, FLOOR, RIGHT - LEFT, 6, T.line);
}
function net() {
  rect(NET - 3, NET_TOP, 6, FLOOR - NET_TOP, '#ffffff55');
  for (let y = NET_TOP + 20; y < FLOOR - 40; y += 20) line(NET - 9, y, NET + 9, y, '#fff9', 2);
  line(NET, NET_TOP, NET, FLOOR + 10, '#3b3f52', 6);
  rect(NET - 11, NET_TOP - 5, 22, 12, '#fff');
}

function character(p, now) {
  const color = TEAMS[p.team].color, dir = p.team ? -1 : 1, y = FLOOR - p.h;
  g.fillStyle = '#0004'; g.beginPath(); g.ellipse(p.x, FLOOR + 8, 36 - p.h / 12, 9, 0, 0, 7); g.fill();
  g.save(); g.translate(p.x, y); g.scale(p.size, p.size); g.translate(-p.x, -y);   // membesar/mengecil dari telapak kaki
  const step = p.h ? 18 : p.ix ? Math.sin(now / 70 + p.x / 40) * 18 : 9;
  line(p.x, y - 45, p.x - step, y - 3, '#101a2c', 14); line(p.x, y - 45, p.x + step, y - 3, '#101a2c', 14);
  g.fillStyle = color; g.strokeStyle = '#101a2c'; g.lineWidth = 4;
  g.beginPath(); g.roundRect(p.x - 23, y - 105, 46, 66, 16); g.fill(); g.stroke();
  // Raket berayun dari belakang kepala ke depan.
  const a = p.anim ? -2.2 + (1 - p.anim / .25) * 2.8 : -1;
  const hx = p.x + dir * (20 + Math.cos(a) * 30), hy = y - 88 + Math.sin(a) * 30;
  line(p.x + dir * 12, y - 88, hx, hy, '#ffd9b0', 11);
  const rx = hx + dir * Math.cos(a) * 62, ry = hy + Math.sin(a) * 62;
  line(hx, hy, rx, ry, '#ffc83d', 6);
  g.save(); g.translate(rx, ry); g.rotate(Math.atan2(ry - hy, rx - hx));
  g.fillStyle = '#ffffff44'; g.strokeStyle = '#ffc83d'; g.lineWidth = 6; g.beginPath(); g.ellipse(14, 0, 28, 20, 0, 0, 7); g.fill(); g.stroke();
  g.restore();
  g.save(); g.translate(p.x, y - 135); drawSkin(g, 31, color, p.pattern); g.restore();
  disc(p.x + dir * 6, y - 140, 6, '#fff'); disc(p.x + dir * 22, y - 140, 6, '#fff');
  disc(p.x + dir * 8, y - 140, 3, '#101a2c'); disc(p.x + dir * 24, y - 140, 3, '#101a2c');
  g.restore();
  drawAura(p, now);
  label(p.name, p.x, FLOOR + (team[p.team].indexOf(p) ? 94 : 70), 24, p.bot ? '#ffffffbb' : '#fff6dc');
  if (state === 'serve' && p === server) label('▼ servis', p.x, y - 190 * p.size - 40, 30, '#ffc83d');
}

function cock() {
  trail.forEach(([x, y], i) => disc(x, y, 3 + i / 2, `rgba(255,255,255,${i / 30})`));
  if (shuttle.fire) trail.forEach(([x, y], i) => disc(x, y, 5 + i * 1.6, `rgba(255,${60 + i * 16},40,${.25 + i / 16})`));
  g.save(); g.translate(shuttle.x, Math.min(shuttle.y, FLOOR - 8));
  g.rotate(shuttle.vx || shuttle.vy ? Math.atan2(shuttle.vy, shuttle.vx) : Math.PI / 2);   // gabus selalu di depan
  poly('#fff', [6, -8], [-28, -20], [-28, 20], [6, 8]);
  for (const y of [-11, 0, 11]) line(2, y / 3, -28, y, '#9bb', 2);
  disc(9, 0, 10, '#ffc83d');
  g.restore();
  if (shuttle.y < -20) poly('#ffc83d', [shuttle.x, 110], [shuttle.x - 16, 138], [shuttle.x + 16, 138]);   // penanda kok di atas layar
}

function draw(now) {
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight, T = THEMES[theme];
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = w * dpr; c.height = h * dpr; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, T.sky[0]); sky.addColorStop(1, T.sky[1]);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const s = Math.min(w / W, h / H);
  g.save(); g.translate((w - W * s) / 2, h - H * s); g.scale(s, s);   // lantai menempel di bawah
  field();
  net();
  if (state === 'idle') {
    label(players.size ? 'Tekan Mulai kalau semua sudah siap' : 'Scan QR untuk gabung', W / 2, 330, 60, '#ffc83d');
    label($('theme').value === 'acak' ? 'Tema lapangan: Acak' : T.name, W / 2, 400, 38);
  } else {
    court().forEach(p => character(p, now));
    cock();
    drawPowerFx(now);
  }
  if (state === 'count') label(String(Math.ceil(clock)), W / 2, 420, 200, '#ffc83d');
  if (state === 'serve' && golden && clock < 2.5) label(banner, W / 2, 320, 90, '#ffc83d');
  if (state === 'point') label(banner, W / 2, 330, 100, '#ffc83d');
  if (state === 'end') {
    const win = score[0] > score[1] ? 0 : 1;
    g.fillStyle = '#101a2ce6'; g.fillRect(W / 2 - 480, 210, 960, 420);
    label('🏆', W / 2, 350, 110);
    label(`Tim ${TEAMS[win].name} menang!`, W / 2, 480, 96, TEAMS[win].color);
    label(`${score[0]} - ${score[1]}${golden ? ' (poin emas)' : ''}`, W / 2, 580, 70);
  }
  g.restore();

  const size = Math.max(28, h * .055), y = size * 1.35, mid = w / 2;
  if (state === 'idle') return label(T.name, mid, y, size * .7);
  const gap = size * (golden ? 5.8 : 4.2);
  label(`MERAH ${score[0]}`, mid - gap, y, size, TEAMS[0].color);
  label(`${score[1]} BIRU`, mid + gap, y, size, TEAMS[1].color);
  const sec = Math.ceil(timeLeft);
  label(golden ? 'POIN EMAS' : `${sec / 60 | 0}:${String(sec % 60).padStart(2, '0')}`, mid, y, size, golden || sec <= 10 ? '#ffc83d' : '#fff6dc');
}

syncBots(); render();
(function loop(now) {
  update(Math.min((now - last) / 1000, .033) || 0); last = now; draw(now); requestAnimationFrame(loop);
})(last);
