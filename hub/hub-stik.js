// Dipakai stik menu dan stik tiap game: ikut pindah halaman, gabung otomatis, tombol master.
sessionStorage.pid ||= Math.random().toString(36).slice(2) + Date.now().toString(36);

socket.on('goto', url => { window.leaving = true; location.assign(url); });

// Kode room sudah ada di alamat (scan QR atau pindah dari menu): gabung tanpa menekan apa pun.
let retry;
function autoJoin() {
  // Sambil menunggu, form kode disembunyikan; baru muncul lagi kalau gagal terus.
  const wait = Object.assign(document.createElement('div'), { textContent: 'Menyambungkan…' });
  wait.style.cssText = 'margin:auto;font-size:24px';
  $('join').hidden = true;
  $('join').before(wait);
  let tries = 0;
  const stop = () => { clearInterval(retry); retry = null; wait.remove(); };
  const attempt = () => {
    const joined = !$('play').hidden;
    if (joined || window.leaving || tries++ > 20) {
      stop();
      if (!joined) $('join').hidden = false;
      return;
    }
    $('join').requestSubmit();
  };
  retry = setInterval(attempt, 600);
  attempt();
}
if (new URLSearchParams(location.search).has('room')) {
  autoJoin();
  // HP sempat tidur atau sinyal putus: masuk lagi sendiri.
  socket.io.on('reconnect', () => { if (!retry) autoJoin(); });
}

// Di dalam game, master juga bisa mengatur bot dan kembali ke menu dari HP.
if (location.pathname.split('/').length > 2) {
  const bar = document.createElement('div');
  bar.hidden = true;
  bar.style.cssText = 'display:flex;justify-content:center;gap:8px;margin-top:8px';
  for (const [label, event, data] of [['🤖 + Bot', 'bot', { add: true }], ['− Bot', 'bot', { add: false }], ['🏠 Menu', 'menu']]) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    b.style.cssText = 'font-size:16px;padding:8px 14px';
    b.onclick = () => socket.emit(event, data);
    bar.append(b);
  }
  document.querySelector('#play header').after(bar);
  socket.on('hub', d => {
    bar.hidden = !d.master;
    if (!d.master) setMaster(false);
  });
}

// Ganti nama tanpa keluar room: di panel ⚙️ Atur, atau di bawah nama kalau halamannya tidak punya panel.
{
  const form = document.createElement('form');
  form.hidden = true;
  form.style.cssText = 'display:flex;justify-content:center;align-items:center;gap:8px;margin:8px 0';
  form.innerHTML = '<input maxlength="10" required aria-label="Nama pemain" placeholder="Nama"><button>✏️ Simpan</button>';
  const [input, button] = form.children;
  input.style.cssText = 'width:9em;font-size:18px;padding:9px;user-select:text;-webkit-user-select:text;touch-action:auto';
  button.style.cssText = 'font-size:16px;padding:10px 14px';
  if ($('toolsDone')) $('toolsDone').before(form);
  else ($('who').closest('header') || $('who')).after(form);

  form.onsubmit = e => {
    e.preventDefault();
    socket.emit('rename', { name: input.value }, name => {
      localStorage.name = $('name').value = input.value = name;
      // Halaman menu menaruh ikon HP di depan nama.
      $('who').textContent = $('who').textContent.startsWith('📱') ? `📱 ${name}` : name;
      input.blur();
      button.textContent = '✔ Tersimpan';
      setTimeout(() => button.textContent = '✏️ Simpan', 1500);
    });
  };
  // Hanya server utama yang mengirim 'hub', jadi isian ini tidak muncul di server tunggal.
  socket.on('hub', () => {
    if (form.hidden) input.value = localStorage.name || '';
    form.hidden = false;
  });
}
