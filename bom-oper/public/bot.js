// Otak bot: isi p.ix / p.iy (arah stik) dan kadang lari cepat, sama seperti pemain asli.
const BOT_LEVELS = {
  easy:   { think: .35, wobble: .7,  speed: .75, dash: .2 },
  normal: { think: .18, wobble: .3,  speed: .9,  dash: .55 },
  hard:   { think: .08, wobble: .08, speed: 1,   dash: .9 },
};

function thinkBot(p, others, bomb, level, dt, dash) {
  p.think -= dt;
  if (p.think > 0) return;
  const L = BOT_LEVELS[level];
  p.think = L.think * (.7 + Math.random() * .6);
  const dist = o => Math.hypot(o.x - p.x, o.y - p.y);
  const holding = bomb.holder === p;

  let x = 0, y = 0, target;
  if (holding) {                       // kejar lawan terdekat yang boleh dioperi
    for (const o of others) {
      if (o === bomb.from && bomb.guard > 0) continue;
      if (!target || dist(o) < dist(target)) target = o;
    }
    if (target) { x = target.x - p.x; y = target.y - p.y; }
  } else {
    // Coba 16 arah, pilih yang paling jauh dari bom tanpa mentok dinding atau tiang.
    target = bomb.holder;
    let best = -Infinity;
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, nx = p.x + Math.cos(a) * 130, ny = p.y + Math.sin(a) * 130;
      let score = target ? Math.min(Math.hypot(nx - target.x, ny - target.y), 450) : -Math.hypot(nx, ny) * .3;
      score -= Math.max(0, Math.abs(nx) - (W / 2 - 110)) * 3 + Math.max(0, Math.abs(ny) - (H / 2 - 110)) * 3;
      for (const o of PILLARS) score -= Math.max(0, o.r + 45 - Math.hypot(nx - o.x, ny - o.y)) * 2;
      for (const o of others) score -= Math.max(0, 80 - Math.hypot(nx - o.x, ny - o.y));
      if (score > best) { best = score; x = Math.cos(a); y = Math.sin(a); }
    }
  }
  let len = Math.hypot(x, y) || 1;
  x = x / len + (Math.random() - .5) * L.wobble; y = y / len + (Math.random() - .5) * L.wobble;
  len = Math.hypot(x, y) || 1;
  p.ix = x / len * L.speed; p.iy = y / len * L.speed;

  if (target && p.cool <= 0 && dist(target) < (holding ? 190 : 140) && Math.random() < L.dash) dash(p);
}
