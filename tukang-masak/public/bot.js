// Koki bot: tiap bot memilih satu pesanan dan satu meja rakit, lalu mengerjakannya bahan demi bahan.
const BOTS_PER_ORDER = 1;
const BOT_LEVELS = {
  easy:   { speed: .6,  pause: .9 },
  normal: { speed: .8,  pause: .4 },
  hard:   { speed: 1,   pause: .1 },
};

// Jalan termurah dari petak bot ke petak lantai di sebelah salah satu tujuan.
// Petak yang sedang ditempati koki lain dibuat mahal, supaya bot memutar.
function findPath(tiles, sx, sy, goals, busy) {
  const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const want = new Map();
  for (const t of goals) for (const [dx, dy] of SIDES) {
    const k = (t.y + dy) * COLS + t.x + dx;
    if (tiles[t.y + dy]?.[t.x + dx]?.type === ' ' && !want.has(k)) want.set(k, t);
  }
  const start = sy * COLS + sx, prev = new Map([[start, -1]]), cost = new Map([[start, 0]]), queue = [start], done = new Set();
  while (queue.length) {
    let best = 0;
    for (let i = 1; i < queue.length; i++) if (cost.get(queue[i]) < cost.get(queue[best])) best = i;
    const k = queue.splice(best, 1)[0];
    if (done.has(k)) continue;
    done.add(k);
    if (want.has(k)) {
      const path = [];
      for (let n = k; n !== start; n = prev.get(n)) path.unshift([n % COLS, Math.floor(n / COLS)]);
      return { path, tile: want.get(k) };
    }
    const x = k % COLS, y = Math.floor(k / COLS);
    for (const [dx, dy] of SIDES) {
      const n = k + dy * COLS + dx, c = cost.get(k) + (busy.has(n) ? 4 : 1);
      if (tiles[y + dy]?.[x + dx]?.type === ' ' && !(cost.get(n) <= c)) { cost.set(n, c); prev.set(n, k); queue.push(n); }
    }
  }
  return null;
}

// Tentukan tujuan berikutnya: daftar petak yang boleh, plus apakah perlu tekan Ambil/Taruh.
function botGoal(p, world) {
  const { all, orders, cooks } = world;
  const taken = new Set(cooks.filter(o => o !== p && o.bot).flatMap(o => [o.table, o.station]).filter(Boolean));
  const of = type => all.filter(t => t.type === type);
  const free = type => of(type).filter(t => !t.item && !taken.has(t));
  const press = tiles => ({ tiles, press: true });

  if (!orders.includes(p.order)) {
    // Pesanan yang paling sedikit dikerjakan bot setim, lalu yang paling mendesak.
    const load = o => cooks.filter(c => c !== p && c.bot && world.side(c) === world.side(p) && c.order === o).length;
    p.order = [...orders].sort((a, b) => load(a) - load(b) || a.left - b.left)[0];
    // Kalau tiap pesanan sudah cukup yang mengerjakan, menyingkir dulu daripada berdesakan.
    if (p.order && load(p.order) >= BOTS_PER_ORDER && !p.hand) p.order = undefined;
  }
  const hand = p.hand;
  if (hand?.burnt) return press(of('X'));
  if (!p.order) return hand ? press(of('X')) : p.station?.item ? press([p.station]) : null;
  const recipe = p.order.recipe;

  if (hand?.parts) {
    const done = orders.find(o => sameDish(hand, o.recipe));
    if (done) return press(of('J'));
  }
  if (p.table?.item && !(p.table.item.parts && inside(p.table.item.parts, recipe))) {
    // Isi meja rakit tidak cocok lagi: ambil lalu buang.
    return press(hand ? of('X') : [p.table]);
  }
  if (!p.table || (!p.table.item && taken.has(p.table))) {
    // Meja di pojok tidak bisa dijangkau; pilih yang terdekat.
    const near = t => Math.hypot((t.x + .5) * TILE - p.x, (t.y + .5) * TILE - p.y);
    const open = t => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => world.tiles[t.y + dy]?.[t.x + dx]?.type === ' ');
    p.table = free('#').filter(open).sort((a, b) => near(a) - near(b))[0];
  }
  const have = p.table?.item?.parts || [];
  if (hand?.raw) {
    if (!recipe.parts.includes(hand.raw) || have.includes(hand.raw)) return press(of('X'));
    const spots = free(hand.raw === 'daging' ? 'K' : 'C');
    return press(spots.length ? spots : of('X'));
  }
  if (hand?.parts) return combine(hand, p.table?.item) || !p.table?.item ? press(p.table ? [p.table] : []) : press(of('X'));

  if (p.table?.item && sameDish(p.table.item, recipe)) return press([p.table]);
  if (p.station) {
    const s = p.station, item = s.item;
    if (!item) p.station = null;
    else if (item.burnt || item.parts) return press([s]);
    else if (s.type === 'C') return { tiles: [s], press: false };   // tunggui talenan
  }
  const busy = p.station?.item?.raw;
  const need = recipe.parts.find(x => !have.includes(x) && x !== busy);
  if (!need) return p.station ? { tiles: [p.station], press: false } : null;
  const crate = of(Object.keys(CRATES).find(k => CRATES[k] === need));
  if (need === 'roti') return press(crate);
  // Sisa yang ditinggalkan di talenan atau kompor: pakai kalau cocok, bersihkan kalau menghalangi.
  const spot = need === 'daging' ? 'K' : 'C';
  const left = of(spot).filter(t => t.item && !taken.has(t) && t !== p.station);
  const ready = left.filter(t => t.item.parts?.[0] === need);
  if (ready.length) return press(ready);
  if (free(spot).length) return press(crate);
  return left.length ? press(left) : null;
}

function thinkBot(p, world, level, dt, interact) {
  const L = BOT_LEVELS[level];
  p.ix = p.iy = 0;
  if ((p.pause -= dt) > 0) return;
  const goal = botGoal(p, world);
  const sx = Math.floor(p.x / TILE), sy = Math.floor(p.y / TILE);
  const busy = new Set(world.cooks.filter(o => o !== p).map(o => Math.floor(o.y / TILE) * COLS + Math.floor(o.x / TILE)));
  if (!goal?.tiles.length) return;
  const route = findPath(world.tiles, sx, sy, goal.tiles, busy);
  if (!route) return;

  const [tx, ty] = route.path[0] || [sx, sy];
  const dx = (tx + .5) * TILE - p.x, dy = (ty + .5) * TILE - p.y, len = Math.hypot(dx, dy) || 1;
  const t = route.tile;
  // Sudah bersebelahan dan cukup dekat: langsung kerja, tidak perlu pas di tengah petak.
  const arrived = !route.path.length && Math.hypot((t.x + .5) * TILE - p.x, (t.y + .5) * TILE - p.y) < TILE * 1.1;
  if (!arrived) {
    // Hampir tidak berpindah selama sedetik berarti berdesakan: bergeser acak sebentar.
    if ((p.watch += dt) > 1 || !(p.watch >= 0)) {
      if (Math.hypot(p.x - p.lx, p.y - p.ly) < 24) { p.sideT = .2 + Math.random() * .4; p.side = Math.random() * 7; }
      p.watch = 0; p.lx = p.x; p.ly = p.y;
    }
    if ((p.sideT -= dt) > 0) { p.ix = Math.cos(p.side) * L.speed; p.iy = Math.sin(p.side) * L.speed; return; }
    p.ix = dx / len * L.speed; p.iy = dy / len * L.speed;
    return;
  }
  p.watch = 0; p.lx = p.x; p.ly = p.y;
  p.fx = Math.sign(t.x - sx); p.fy = Math.sign(t.y - sy);
  if (!goal.press) return;
  const before = p.hand;
  interact(p, t);
  p.pause = L.pause;
  if ((t.type === 'C' || t.type === 'K') && before?.raw && !p.hand) p.station = t;
  else if (t === p.station && !t.item) p.station = null;
}
