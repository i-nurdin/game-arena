// Izin untuk TV atau perangkat lain menjadi layar utama.
// TV mengisi PIN sekali di halaman utama, lalu diingat lewat cookie berisi token acak yang panjang.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '.tv-key');
let saved;
function load() {
  if (saved) return saved;
  try { saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { /* belum ada */ }
  if (!saved?.pin || !saved?.token) {
    saved = { pin: String(crypto.randomInt(100000, 1000000)), token: crypto.randomBytes(24).toString('hex') };
    fs.writeFileSync(FILE, JSON.stringify(saved), { mode: 0o600 });
  }
  return saved;
}

let wrong = 0, lockedUntil = 0;
// Menerima PIN dari isian di halaman utama.
function login(req, res) {
  if (Date.now() < lockedUntil) return res.redirect('/#terkunci');
  if (req.body?.pin !== load().pin) {
    if (++wrong >= 10) { wrong = 0; lockedUntil = Date.now() + 10 * 60000; }
    return res.redirect('/#pin-salah');
  }
  wrong = 0;
  res.setHeader('Set-Cookie', `tv=${load().token}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict`);
  res.redirect('/');
}

const allowed = cookies => String(cookies || '').split(/;\s*/).includes(`tv=${load().token}`);

module.exports = { login, allowed, pin: () => load().pin };
