// Otak bot: isi p.ix (setir) / p.iy (gas-mundur) dan sesekali turbo, sama seperti pemain asli.
const BOT_LEVELS = {
  easy:   { speed: .62, think: .45, miss: 90, turbo: .03 },
  normal: { speed: .74, think: .3,  miss: 55, turbo: .1 },
  hard:   { speed: .9,  think: .14, miss: 20, turbo: .3 },
};

// field = { W, H }, mates = gokart setim yang juga ikut main.
function thinkBot(p, ball, mates, field, level, dt, useTurbo) {
  const L = BOT_LEVELS[level], { W, H } = field;
  const dir = p.team ? -1 : 1;                      // arah serang: Merah ke kanan, Biru ke kiri
  const ownX = p.team ? W : 0, enemyX = W - ownX;

  if ((p.think -= dt) <= 0) {
    p.think = L.think * (.7 + Math.random() * .6);
    p.missX = (Math.random() - .5) * L.miss;
    p.missY = (Math.random() - .5) * L.miss;
    const gx = enemyX - ball.x, gy = H / 2 - ball.y, g = Math.hypot(gx, gy) || 1;
    const ux = gx / g, uy = gy / g;                 // arah dari bola ke gawang lawan
    const danger = Math.abs(ball.x - ownX) < W * .35;
    const dist = o => Math.hypot(o.x - ball.x, o.y - ball.y);
    const chaser = mates.every(o => o === p || dist(p) <= dist(o));
    const ahead = (ball.x - p.x) * dir < 10;        // bot ada di depan bola: jangan dorong ke gawang sendiri

    if (!chaser) {                                  // teman setim lebih dekat: jaga belakang
      p.tx = ownX + (ball.x - ownX) * .4;
      p.ty = H / 2 + (ball.y - H / 2) * .5;
    } else if (ahead) {                             // mundur ke sisi gawang sendiri sambil memutari bola
      const side = p.y < ball.y ? -1 : 1;
      p.tx = ball.x - dir * (danger ? 170 : 130);
      p.ty = ball.y + (Math.abs(p.y - ball.y) < 130 ? side * 170 : 0);
    } else if (dist(p) > 170) {                     // ambil posisi di belakang bola
      p.tx = ball.x - ux * 115; p.ty = ball.y - uy * 115;
    } else {                                        // dorong
      p.tx = ball.x + ux * 50; p.ty = ball.y + uy * 50;
      if (Math.random() < L.turbo) useTurbo(p);
    }
    p.tx = Math.max(45, Math.min(W - 45, p.tx));
    p.ty = Math.max(45, Math.min(H - 45, p.ty));
  }

  // Macet menempel dinding atau gokart lain: mundur sebentar.
  p.stuck = Math.abs(p.v) < 40 ? p.stuck + dt : 0;
  if (p.stuck > .8) { p.reverse = .6; p.stuck = 0; }
  let turn = Math.atan2(p.ty + p.missY - p.y, p.tx + p.missX - p.x) - p.a;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  if (p.reverse > 0) { p.reverse -= dt; p.ix = turn > 0 ? -1 : 1; p.iy = 1; return; }
  p.ix = Math.max(-1, Math.min(1, turn * 2.5));
  // Target tepat di belakang dan dekat: lebih cepat mundur daripada memutar.
  if (Math.abs(turn) > 2.4 && Math.hypot(p.tx - p.x, p.ty - p.y) < 220) { p.ix = -p.ix; p.iy = 1; }
  else p.iy = -1;
}
