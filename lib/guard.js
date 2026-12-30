// Pengaman bersama untuk semua server game.
const os = require('os');

// Layar utama (host) hanya boleh dibuka dari komputer yang menjalankan server.
function isLocal(socket) {
  const address = String(socket.handshake.address).replace(/^::ffff:/, '');
  const own = Object.values(os.networkInterfaces()).flat().map(n => n.address);
  if (address !== '::1' && !address.startsWith('127.') && !own.includes(address)) return false;
  // Tolak juga situs lain yang dibuka di komputer ini dan mencoba menyambung diam-diam.
  const { origin, host } = socket.handshake.headers;
  if (!origin) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}

const DENIED = {
  code: '----',
  url: 'Layar utama hanya bisa dibuka di komputer yang menjalankan server.',
  qr: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
};

// Panggil sekali per koneksi, sebelum mendaftarkan handler. Pesan rusak dari
// perangkat mana pun hanya dicatat, tidak boleh mematikan server.
module.exports = function guard(socket) {
  const on = socket.on.bind(socket);
  socket.on = (event, handler) => on(event, async (...args) => {
    try {
      if (event === 'host' && !isLocal(socket)) return socket.emit('room', DENIED);
      await handler(...args);
    } catch (error) {
      console.warn(`Pesan "${event}" diabaikan: ${error.message}`);
    }
  });
};
