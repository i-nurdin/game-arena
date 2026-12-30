// Bot memilih tempat mendarat terbaik, lalu menggerakkan balok selangkah demi selangkah seperti pemain.
const BOT_LEVELS = {
  easy:   { step: .5,  noise: 9,  drop: false },
  normal: { step: .3,  noise: 3,  drop: false },
  hard:   { step: .16, noise: .3, drop: true },
};

function botPlan(p, level) {
  let best = null;
  let cells = p.piece.cells;
  for (let turns = 0; turns < 4; turns++) {
    const width = 1 + Math.max(...cells.map(c => c[0]));
    for (let x = 0; x <= COLS - width; x++) {
      if (!fits(p.board, cells, x, p.piece.y)) continue;
      let y = p.piece.y;
      while (fits(p.board, cells, x, y + 1)) y++;
      const score = rate(p.board, cells, x, y, p.piece.bomb) + Math.random() * BOT_LEVELS[level].noise;
      if (!best || score > best.score) best = { score, x, turns };
    }
    cells = rotate(cells);
  }
  return best || { x: p.piece.x, turns: 0 };
}

// Makin rata, makin sedikit lubang, dan makin banyak baris penuh, makin bagus.
function rate(board, cells, x, y, bomb) {
  const b = board.map(row => row.slice());
  if (bomb) blast(b, x, y);
  else for (const [cx, cy] of cells) b[y + cy][x + cx] = 1;
  const full = b.filter(row => row.every(Boolean)).length;
  const rest = b.filter(row => !row.every(Boolean));
  while (rest.length < ROWS) rest.unshift(Array(COLS).fill(0));
  let holes = 0, total = 0, bumps = 0, before = null;
  for (let col = 0; col < COLS; col++) {
    let height = 0;
    for (let row = 0; row < ROWS; row++) {
      if (rest[row][col]) height ||= ROWS - row;
      else if (height) holes++;
    }
    total += height;
    if (before !== null) bumps += Math.abs(height - before);
    before = height;
  }
  return full * 8 - holes * 7 - total * .5 - bumps * .35 + y * .2;
}

function thinkBot(p, level, dt, act) {
  if ((p.think -= dt) > 0) return;
  const L = BOT_LEVELS[level];
  p.think = L.step;
  p.plan ||= botPlan(p, level);
  if (p.plan.turns) { p.plan.turns--; act.turn(p); }
  else if (p.plan.x !== p.piece.x) { if (!act.shift(p, Math.sign(p.plan.x - p.piece.x))) p.plan.x = p.piece.x; }
  else if (L.drop) act.drop(p);
  else p.soft = true;
}
