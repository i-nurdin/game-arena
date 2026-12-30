// Dipakai layar utama tiap game: tombol kembali ke menu.
// Game biasanya dibuka di dalam bingkai milik menu, supaya izin suara tidak hilang saat pindah.
const toMenu = () => parent !== window && parent.closeGame ? parent.closeGame() : location.assign('/');
const menuButton = Object.assign(document.createElement('button'), { type: 'button', textContent: '🏠 Menu game' });
menuButton.onclick = () => socket.connected ? socket.emit('menu') : toMenu();
document.querySelector('aside').prepend(menuButton);
socket.on('goto', toMenu);
