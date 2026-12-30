// Otak bot: isi p.ix / p.iy (arah stik) dan kadang menyeruduk, sama seperti pemain asli.
const BOT_LEVELS = {
  easy:   { think: .35, wobble: .7,  speed: .7,  dash: .25, edge: .80 },
  normal: { think: .18, wobble: .35, speed: .9,  dash: .6,  edge: .72 },
  hard:   { think: .08, wobble: .1,  speed: 1,   dash: .95, edge: .68 },
};

function thinkBot(p, others, radius, level, dt, dash) {
  p.think -= dt;
  if (p.think > 0) return;
  const L = BOT_LEVELS[level];
  p.think = L.think * (.7 + Math.random() * .6);

  // Perkirakan posisi sesaat lagi supaya tidak keblablasan keluar arena.
  const fx = p.x + p.vx * .3, fy = p.y + p.vy * .3;
  const fromCenter = Math.hypot(fx, fy);

  // Sasaran: lawan yang dekat dengan kita dan dekat dengan tepi.
  let target, best = Infinity;
  for (const o of others) {
    const score = Math.hypot(o.x - p.x, o.y - p.y) - Math.hypot(o.x, o.y) * .6;
    if (score < best) { best = score; target = o; }
  }

  let x = 0, y = 0;
  if (fromCenter > radius * L.edge) {           // terlalu pinggir: balik ke tengah
    x = -fx / (fromCenter || 1); y = -fy / (fromCenter || 1);
  } else if (target) {
    // Incar titik di sisi dalam lawan, jadi dorongannya mengarah ke luar.
    const r = Math.hypot(target.x, target.y) || 1;
    const ax = target.x - target.x / r * 30 - p.x, ay = target.y - target.y / r * 30 - p.y;
    const d = Math.hypot(ax, ay) || 1;
    x = ax / d; y = ay / d;
  }
  x += (Math.random() - .5) * L.wobble; y += (Math.random() - .5) * L.wobble;
  const len = Math.hypot(x, y) || 1;
  p.ix = x / len * L.speed; p.iy = y / len * L.speed;

  if (target && p.cool <= 0 && Math.random() < L.dash) {
    const dx = target.x - p.x, dy = target.y - p.y, d = Math.hypot(dx, dy) || 1;
    const outward = (dx * target.x + dy * target.y) > 0;   // dorongan menjauhi pusat
    const safe = Math.hypot(p.x + dx / d * 150, p.y + dy / d * 150) < radius;
    if (d < 150 && (outward || safe) && fromCenter < radius * L.edge) {
      p.ix = dx / d; p.iy = dy / d; dash(p);
    }
  }
}
