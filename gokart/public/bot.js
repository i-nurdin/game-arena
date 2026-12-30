// Otak bot: isi p.ix (setir) / p.iy (gas-rem) dan kadang memakai item, sama seperti pemain asli.
const BOT_LEVELS = {
  easy:   { look: 8,   speed: .8,  wobble: .5,  item: .2 },
  normal: { look: 9,  speed: .92, wobble: .25, item: .5 },
  hard:   { look: 9,  speed: 1, wobble: .05, item: .9 },
};

function thinkBot(p, track, level, dt, useItem) {
  const L = BOT_LEVELS[level];
  // Tiap beberapa saat ganti jalur sedikit, supaya bot tidak berbaris di satu garis.
  if ((p.think -= dt) <= 0) {
    p.think = .5 + Math.random();
    p.lane = (Math.random() - .5) * 120;
    if (p.item && Math.random() < L.item) useItem(p);
  }
  const n = track.length, i = (p.idx + L.look) % n, [x, y] = track[i], [nx, ny] = track[(i + 1) % n];
  const road = Math.atan2(ny - y, nx - x);
  const tx = x - Math.sin(road) * p.lane, ty = y + Math.cos(road) * p.lane;
  let turn = Math.atan2(ty - p.y, tx - p.x) - p.a;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  p.ix = Math.max(-1, Math.min(1, turn * 2.5 + (Math.random() - .5) * L.wobble));
  p.iy = Math.abs(turn) > .9 && p.v > 250 ? 0 : -1;   // tikungan tajam: lepas gas
}
