// Otak bot: isi p.ix (kiri/kanan) dan sesekali lompat, pukul, atau smash, sama seperti pemain asli.
// miss = melencengnya tebakan posisi, blunder = peluang salah baca sama sekali.
const BOT_LEVELS = {
  easy:   { speed: .6,  miss: 170, blunder: .32, smash: .15, think: .3,  greed: .35 },
  normal: { speed: .75, miss: 130, blunder: .22, smash: .4,  think: .18, greed: .55 },
  hard:   { speed: .95, miss: 80,  blunder: .11, smash: .75, think: .08, greed: .75 },
};

// info: { balloon, shuttle, shot, mine, mates, level, landing(height), court: { NET, LEFT, RIGHT, FLOOR, NET_TOP, REACH } }
function thinkBot(p, info, dt, act) {
  const L = BOT_LEVELS[info.level], { shuttle: k, court: C } = info;
  const dir = p.team ? -1 : 1;                            // arah ke lawan
  const home = C.NET - dir * (info.mates.length > 1 ? (info.mates.indexOf(p) ? 520 : 230) : 350);

  // Tiap pukulan baru dibaca ulang, lengkap dengan kesalahannya.
  if (p.seen !== info.shot) {
    p.seen = info.shot; p.think = L.think;
    p.miss = (Math.random() - .5) * 2 * L.miss + (Math.random() < L.blunder ? (Math.random() < .5 ? -260 : 260) : 0);
    p.wantSmash = Math.random() < L.smash;
  }
  // Kadang tertarik mengejar balon yang ada di sisinya.
  const b = info.balloon;
  if (b && p.wants !== b.id) { p.wants = b.id; p.wantsBalloon = Math.random() < L.greed; }
  const grab = b && p.wantsBalloon && !info.mine && (b.x - C.NET) * dir < 0;
  let tx = grab ? b.x : home;
  if (grab && p.h === 0 && Math.abs(b.x - p.x) < 45 && C.FLOOR - b.y > 190 * p.size) act(p, 'lompat');
  if (info.mine && (p.think -= dt) <= 0) {
    const land = info.landing(170);
    const gap = o => Math.abs(o.x - land.x);
    const chaser = info.mates.every(o => o === p || gap(p) <= gap(o));
    const out = land.x < C.LEFT - 60 || land.x > C.RIGHT + 60;   // jelas keluar: biarkan
    if (chaser && !out) tx = land.x - dir * 30 + p.miss;
  }
  const diff = tx - p.x;
  p.ix = Math.abs(diff) < 14 ? 0 : Math.sign(diff) * Math.min(1, Math.abs(diff) / 60);

  if (!info.mine) return;
  const dx = k.x - (p.x + dir * 25 * p.size), rise = C.FLOOR - k.y;
  // Kok tinggi dan turun di dekatnya: lompat untuk smash.
  if (p.wantSmash && p.h === 0 && k.vy > 0 && Math.abs(dx) < 110 && rise > 320 && rise < 470) act(p, 'lompat');
  if (Math.hypot(dx, k.y - (C.FLOOR - p.h - 140 * p.size)) > C.REACH * p.size * .85) return;
  if (k.y < C.NET_TOP - 40 && (p.h > 40 || p.fx.api)) act(p, 'smash');
  else if (k.vy > 0 && (!p.wantSmash || p.h === 0 && rise < 300)) act(p, 'pukul');
}
