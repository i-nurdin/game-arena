// Otak bot: isi p.ix / p.iy (arah stik) dan kadang menciprat, sama seperti pemain asli.
const BOT_LEVELS = {
  easy:   { think: .6,  wobble: .6,  speed: .65, dash: .1,  samples: 3 },
  normal: { think: .35, wobble: .3,  speed: .85, dash: .35, samples: 10 },
  hard:   { think: .15, wobble: .08, speed: 1,   dash: .8,  samples: 30 },
};

// foreign(x, y) = porsi lantai di sekitar titik itu yang belum berwarna milik bot (0..1).
function thinkBot(p, items, foreign, width, height, level, dt, dash) {
  p.think -= dt;
  const L = BOT_LEVELS[level];
  const arrived = p.goal && Math.hypot(p.goal.x - p.x, p.goal.y - p.y) < 40;
  if (p.think > 0 && !arrived) return;
  p.think = L.think * (.7 + Math.random() * .6);

  const near = items.find(i => Math.hypot(i.x - p.x, i.y - p.y) < 350);
  if (near) p.goal = near;
  else if (!p.goal || arrived || foreign(p.goal.x, p.goal.y) < .3) {
    // Cari daerah yang paling banyak bisa direbut dan tidak terlalu jauh.
    let best = -Infinity;
    for (let i = 0; i < L.samples; i++) {
      const q = { x: 40 + Math.random() * (width - 80), y: 40 + Math.random() * (height - 80) };
      const score = foreign(q.x, q.y) - Math.hypot(q.x - p.x, q.y - p.y) / 2000;
      if (score > best) { best = score; p.goal = q; }
    }
  }
  const dx = p.goal.x - p.x, dy = p.goal.y - p.y, d = Math.hypot(dx, dy) || 1;
  const x = dx / d + (Math.random() - .5) * L.wobble, y = dy / d + (Math.random() - .5) * L.wobble;
  const len = Math.hypot(x, y) || 1;
  p.ix = x / len * L.speed; p.iy = y / len * L.speed;
  if (p.cool <= 0 && foreign(p.x, p.y) > .4 && Math.random() < L.dash) dash(p);
}
