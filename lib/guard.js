// Pengaman bersama untuk semua server game.
const os = require('os');
const tv = require('./tv');

// Layar utama (host) hanya boleh dari komputer server, atau perangkat yang sudah memasukkan PIN TV.
function isLocal(socket) {
  const address = String(socket.handshake.address).replace(/^::ffff:/, '');
  const own = Object.values(os.networkInterfaces()).flat().map(n => n.address);
  return address === '::1' || address.startsWith('127.') || own.includes(address);
}

// Tolak situs lain yang dibuka di browser dan mencoba menyambung diam-diam.
function sameSite(socket) {
  const { origin, host } = socket.handshake.headers;
  if (!origin) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}

const DENIED = {
  denied: true,
  code: '----',
  url: 'Perangkat ini belum diizinkan. Buka halaman utama lalu isi PIN TV.',
  qr: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
};

// Panggil sekali per koneksi, sebelum mendaftarkan handler. Pesan rusak dari
// perangkat mana pun hanya dicatat, tidak boleh mematikan server.
module.exports = function guard(socket) {
  const on = socket.on.bind(socket);
  socket.on = (event, handler) => on(event, async (...args) => {
    try {
      if (event === 'host' && !(sameSite(socket) && (isLocal(socket) || tv.allowed(socket.handshake.headers.cookie)))) return socket.emit('room', DENIED);
      await handler(...args);
    } catch (error) {
      console.warn(`Pesan "${event}" diabaikan: ${error.message}`);
    }
  });
};
