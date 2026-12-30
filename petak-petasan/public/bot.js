// Otak bot: isi p.ix / p.iy (arah stik) dan kadang menaruh petasan, sama seperti pemain asli.
const BOT_LEVELS = {
  easy:   { think: .45, speed: .75, attack: .6, margin: .15, hunt: 1 },
  normal: { think: .22, speed: .9,  attack: .95,  margin: .3, hunt: 2 },
  hard:   { think: .1,  speed: 1,   attack: 1,   margin: .4, hunt: 2 },
};

// Kapan tiap petak jadi berbahaya (detik lagi). `extra` = petasan yang baru direncanakan.
function dangerMap(extra) {
  const danger = new Map(), mark = (x, y, t) => { const k = key(x, y); if (!(danger.get(k) <= t)) danger.set(k, t); };
  const list = (extra ? [...bombs, extra] : bombs).map(b => ({ ...b, cells: blastCells(b.x, b.y, b.range) }))
    .sort((a, b) => a.t - b.t);
  // Ledakan berantai: petasan yang kena ikut meledak lebih cepat.
  for (let i = 0; i < list.length; i++) for (const o of list.slice(i + 1))
    if (list[i].cells.some(([x, y]) => x === o.x && y === o.y)) o.t = Math.min(o.t, list[i].t);
  for (const b of list) for (const [x, y] of b.cells) mark(x, y, b.t);
  for (const f of flames.values()) mark(f.x, f.y, 0);
  // Petak yang sebentar lagi direndam.
  if (played > FLOOD_AT - 3) for (const [x, y] of SPIRAL.slice(flood, flood + 8)) mark(x, y, 1);
  return danger;
}

// Cari petak terdekat yang memenuhi `want`; hasilnya daftar langkah, atau null.
function route(p, danger, want, escaping, extra) {
  const [sx, sy] = cellOf(p), queue = [[sx, sy, []]], seen = new Set([key(sx, sy)]);
  while (queue.length) {
    const [x, y, path] = queue.shift();
    if (want(x, y)) return path;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (seen.has(k) || solid(nx, ny) || flames.has(k) || (extra && extra.x === nx && extra.y === ny)) continue;
      const t = danger.get(k);
      // Saat kabur boleh melewati petak bahaya asal sempat lewat; selain itu hindari.
      if (t !== undefined && (!escaping || (path.length + 1.5) / p.speed > t)) continue;
      seen.add(k); queue.push([nx, ny, [...path, [nx, ny]]]);
    }
  }
  return null;
}

function thinkBot(p, level, dt) {
  const L = BOT_LEVELS[level];
  p.think -= dt;
  if (p.think <= 0) {
    p.think = L.think * (.7 + Math.random() * .6);
    plan(p, L);
  }
  // Ikuti langkah yang sudah direncanakan.
  p.ix = p.iy = 0;
  let step = p.path[0];
  if (step && Math.hypot(step[0] - p.x, step[1] - p.y) < .12) { p.path.shift(); step = p.path[0]; }
  if (!step) return;
  const [cx, cy] = cellOf(p);
  if (solid(step[0], step[1]) && (step[0] !== cx || step[1] !== cy)) { p.path = []; p.think = 0; return; }
  let dx = step[0] - cx, dy = step[1] - cy;
  if (!dx && !dy) { dx = step[0] - p.x; dy = step[1] - p.y; }
  if (Math.abs(dx) > Math.abs(dy)) p.ix = Math.sign(dx) * L.speed;
  else p.iy = Math.sign(dy) * L.speed;
}

function plan(p, L) {
  const danger = dangerMap(), [x, y] = cellOf(p), safe = (a, b) => !danger.has(key(a, b));
  if (!safe(x, y)) { p.path = route(p, danger, safe, true) || p.path; return; }

  const rivals = alive().filter(o => o !== p).map(cellOf);
  const hits = (cells, list) => list.some(([a, b]) => cells.some(c => c[0] === a && c[1] === b));
  const aim = (a, b) => hits(blastCells(a, b, p.range), rivals);
  const near = (a, b, d) => rivals.some(([i, j]) => Math.abs(i - a) + Math.abs(j - b) <= d);
  const crate = (a, b) => blastCells(a, b, p.range).some(([i, j]) => grid[j][i] === CRATE);

  // Serang kalau lawan kena sambaran atau sedang dekat (menutup jalannya); peti juga boleh.
  if (bombs.filter(b => b.owner === p).length < p.max && (aim(x, y) || near(x, y, L.hunt) || crate(x, y)) && Math.random() < L.attack) {
    const mine = { x, y, range: p.range, t: FUSE - L.margin };
    const after = dangerMap(mine);
    const out = route(p, after, (a, b) => !after.has(key(a, b)), true, mine);
    if (out) { place(p); p.path = out; return; }   // hanya kalau ada jalan kabur
  }
  const other = (a, b) => a !== x || b !== y;
  const loot = route(p, danger, (a, b) => items.has(key(a, b)));
  p.path =
    (loot && loot.length <= 5 ? loot : null) ||
    // Buru lawan dulu; peti baru dibongkar kalau lawan belum bisa didatangi.
    route(p, danger, (a, b) => other(a, b) && (aim(a, b) || near(a, b, L.hunt))) ||
    route(p, danger, (a, b) => other(a, b) && crate(a, b)) ||
    loot || route(p, danger, (a, b) => Math.abs(a - 8) + Math.abs(b - 6) <= 1) || [];
}
