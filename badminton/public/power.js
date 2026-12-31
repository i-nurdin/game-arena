// Balon kekuatan: melayang secara acak, diambil dengan badan atau raket.
// who: 'diri' = hanya yang mengambil, 'lawan' = semua pemain tim lawan.
const POWERS = {
  tinggi: { icon: '🦒', name: 'Jadi tinggi!',     color: '#6fe08a', secs: 9, who: 'diri',  sound: 'grow' },
  kecil:  { icon: '🐜', name: 'Lawan mengecil!',  color: '#c590ff', secs: 8, who: 'lawan', sound: 'shrink' },
  beku:   { icon: '❄️', name: 'Lawan beku!',      color: '#8fe3ff', secs: 2.5, who: 'lawan', sound: 'freeze' },
  kilat:  { icon: '⚡', name: 'Lari kilat!',      color: '#ffe066', secs: 8, who: 'diri',  sound: 'power' },
  api:    { icon: '🔥', name: 'Smash api!',       color: '#ff7a45', secs: 12, who: 'diri', sound: 'power' },
  balik:  { icon: '🌀', name: 'Lawan pusing!',    color: '#ff86c8', secs: 5, who: 'lawan', sound: 'shrink' },
};
let balloon = null, balloonWait = 6, balloonCount = 0, sparks = [], popups = [];

function resetPowers() {
  balloon = null; balloonWait = 8 + Math.random() * 4; sparks = []; popups = [];
  court().forEach(p => { p.fx = {}; p.size = 1; });
}
function spawnBalloon(kind = Object.keys(POWERS)[Math.random() * Object.keys(POWERS).length | 0], side = Math.random() < .5 ? 0 : 1) {
  const home = (side ? NET : 0) + 190 + Math.random() * 430;
  balloon = { id: ++balloonCount, kind, home, x: home, y: FLOOR, rise: 150 + Math.random() * 180, age: 0, life: 11 };
  beep(500, .25, 'sine', .05, 'balloon');
}
function burst(x, y, color, n = 22) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 7, v = 80 + Math.random() * 320;
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .5 + Math.random() * .5, color: i % 3 ? color : '#fff', r: 3 + Math.random() * 6 });
  }
}

function takeBalloon(p) {
  const P = POWERS[balloon.kind], targets = P.who === 'diri' ? [p] : team[1 - p.team];
  for (const o of targets) {
    o.fx[balloon.kind] = P.secs;
    // Tinggi dan kecil saling membatalkan.
    if (balloon.kind === 'tinggi') delete o.fx.kecil;
    if (balloon.kind === 'kecil') delete o.fx.tinggi;
    if (balloon.kind === 'beku') { o.swing = 0; burst(o.x, FLOOR - o.h - 90, P.color, 14); }
  }
  burst(balloon.x, balloon.y, P.color, 34);
  popups.push({ x: balloon.x, y: balloon.y, text: `${P.icon} ${P.name}`, sub: p.name, color: P.color, age: 0 });
  beep(900, .3, 'triangle', .09, P.sound);
  for (const o of court()) {
    if (o.bot || o.id === 'keyboard') continue;
    if (targets.includes(o) || o === p) socket.emit('fx', { id: o.id, text: `${P.icon} ${P.name}`, bad: o.team !== p.team });
  }
  balloon = null;
}

// Dipanggil saat servis dan reli: hitung mundur kekuatan, gerakkan balon, cek siapa yang mengambil.
function updatePowers(dt) {
  for (const p of court()) for (const k in p.fx) if ((p.fx[k] -= dt) <= 0) delete p.fx[k];
  if (!balloon) {
    if ((balloonWait -= dt) <= 0) { spawnBalloon(); balloonWait = 11 + Math.random() * 7; }
    return;
  }
  const b = balloon;
  b.age += dt;
  b.x = b.home + Math.sin(b.age * .9) * 70;
  b.y = FLOOR - b.rise * Math.min(1, b.age / 1.2) - Math.sin(b.age * 2.6) * 16;
  if (b.age > b.life) { burst(b.x, b.y, '#ffffff', 12); balloon = null; return; }
  if (b.age < .5) return;
  const taker = court().find(p => {
    if (p.fx.beku) return false;
    const body = Math.abs(b.x - p.x) < 36 * p.size + 34 && b.y > FLOOR - p.h - 170 * p.size - 34 && b.y < FLOOR - p.h + 20;
    return body || p.swing > 0 && Math.hypot(b.x - p.x, b.y - (FLOOR - p.h - 140 * p.size)) < REACH * p.size * .8;
  });
  if (taker) takeBalloon(taker);
}

/* ---------- animasi ---------- */
// Ukuran badan membesar atau mengecil dengan halus (sedikit membal), plus percikan dan tulisan.
function animatePowers(dt) {
  for (const p of court()) {
    const goal = p.fx.tinggi ? 1.4 : p.fx.kecil ? .68 : 1;
    p.grow = ((p.grow || 0) + (goal - p.size) * 160 * dt) * Math.exp(-11 * dt);
    p.size += p.grow * dt;
    if (p.fx.api && Math.random() < dt * 25) sparks.push({ x: p.x + (Math.random() - .5) * 50, y: FLOOR - p.h - Math.random() * 130 * p.size, vx: 0, vy: -260, life: .4, color: '#ff7a45', r: 6 });
  }
  for (const s of sparks) { s.life -= dt; s.vy += 420 * dt; s.x += s.vx * dt; s.y += s.vy * dt; }
  sparks = sparks.filter(s => s.life > 0);
  for (const t of popups) t.age += dt;
  popups = popups.filter(t => t.age < 1.8);
}

function drawBalloon(now) {
  const b = balloon;
  if (!b || b.life - b.age < 2.5 && Math.sin(now / 60) < -.3) return;   // berkedip sebelum hilang
  const P = POWERS[b.kind], pop = Math.min(1, b.age * 3), pulse = 1 + Math.sin(now / 160) * .05;
  g.save(); g.translate(b.x, b.y);
  g.globalAlpha = .28; disc(0, 0, 58 * pop * (1 + Math.sin(now / 200) * .12), P.color); g.globalAlpha = 1;
  g.beginPath(); g.moveTo(0, 40);
  for (let i = 1; i <= 8; i++) g.lineTo(Math.sin(now / 180 + i) * 8, 40 + i * 9);
  g.strokeStyle = '#101a2c'; g.lineWidth = 3; g.stroke();
  g.scale(pop * pulse, pop * (2 - pulse));
  g.fillStyle = P.color; g.strokeStyle = '#101a2c'; g.lineWidth = 4;
  g.beginPath(); g.ellipse(0, 0, 34, 40, 0, 0, 7); g.fill(); g.stroke();
  poly(P.color, [0, 37], [-9, 48], [9, 48]);
  g.fillStyle = '#ffffffaa'; g.beginPath(); g.ellipse(-14, -18, 7, 12, .6, 0, 7); g.fill();
  g.font = '36px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(P.icon, 0, 3);
  g.textBaseline = 'alphabetic';
  g.restore();
  // Kilau berputar di sekeliling balon.
  for (let i = 0; i < 4; i++) { const a = now / 500 + i * 1.57; disc(b.x + Math.cos(a) * 56, b.y + Math.sin(a) * 56, 4, '#fff'); }
}

// Efek yang menempel di pemain, digambar di atas badannya.
function drawAura(p, now) {
  const y = FLOOR - p.h, s = p.size, top = y - 180 * s;
  if (p.fx.kilat && p.ix) for (let i = 0; i < 4; i++) {
    const back = p.x - Math.sign(p.ix) * (p.fx.balik ? -1 : 1) * (45 + (now / 4 + i * 29) % 60);
    line(back, y - (30 + i * 30) * s, back - Math.sign(p.ix) * 34, y - (30 + i * 30) * s, '#ffe066', 6);
  }
  if (p.fx.beku) {
    g.fillStyle = '#bfefff88'; g.strokeStyle = '#fff'; g.lineWidth = 5;
    g.beginPath(); g.roundRect(p.x - 52 * s, y - 178 * s, 104 * s, 186 * s, 18); g.fill(); g.stroke();
    line(p.x - 32 * s, y - 150 * s, p.x - 12 * s, y - 165 * s, '#fff', 7);
    for (let i = 0; i < 5; i++) label('❄', p.x + Math.sin(now / 400 + i * 2) * 65, y - ((i * 41 + 180 - now / 25 % 180) % 180) * s, 22, '#dff7ff');
  }
  if (p.fx.balik) for (let i = 0; i < 3; i++) { const a = now / 160 + i * 2.1; label('★', p.x + Math.cos(a) * 42, top + Math.sin(a) * 12, 28, '#ff86c8'); }
  // Ikon dan sisa waktu kekuatan.
  Object.keys(p.fx).forEach((k, i, all) => label(`${POWERS[k].icon}${Math.ceil(p.fx[k])}`, p.x + (i - (all.length - 1) / 2) * 60, top - 22, 26, POWERS[k].color));
}

function drawPowerFx(now) {
  drawBalloon(now);
  for (const s of sparks) { g.globalAlpha = Math.min(1, s.life * 2.5); disc(s.x, s.y, s.r, s.color); }
  g.globalAlpha = 1;
  for (const t of popups) {
    const scale = Math.min(1, t.age * 6) * (1 + Math.max(0, .35 - t.age));
    const x = Math.max(280, Math.min(W - 280, t.x)), y = t.y - 60 - t.age * 60 - popups.indexOf(t) * 80;   // tidak saling menimpa
    g.globalAlpha = Math.min(1, (1.8 - t.age) * 2.5);
    label(t.text, x, y, 58 * scale + 1, t.color);
    label(t.sub, x, y + 40, 28 * scale + 1);
    g.globalAlpha = 1;
  }
}
