# Cara menambah game

Terima kasih sudah mau ikut. Satu game = satu folder. Tidak perlu mengubah file milik bersama.

## Alur

1. **Fork** repo ini, lalu clone hasil fork-mu.
2. Buat branch: `git checkout -b game/nama-game`.
3. Salin kerangka: `cp -r _contoh nama-game` (huruf kecil, angka, dan tanda `-`).
4. Ubah isinya, jalankan `npm install` lalu `npm start`. Game baru otomatis muncul di menu.
5. Commit, push ke fork-mu, lalu buka **pull request** ke `main`.
6. Tunggu review. **Hanya pemilik repo yang boleh merge.** Mungkin ada permintaan perbaikan dulu.

Satu pull request cukup untuk satu game atau satu perbaikan.

## Isi folder game

```
nama-game/
  game.json          data kartu di menu
  public/
    index.html       layar utama
    game.js          aturan game (jalan di layar utama)
    stik.html        kontrol di HP
    cover.svg        gambar kartu, perbandingan 340 x 190
```

`game.json`:

| Kunci | Wajib | Isi |
|---|---|---|
| `title` | ya | Nama game |
| `desc` | tidak | Satu kalimat penjelasan |
| `tag` | tidak | Label pendek di kartu, misalnya "Balapan" |
| `category` | tidak | Kelompok di menu: `Arena`, `Balapan`, `Olahraga`, atau baru. Kosong berarti `Lainnya` |
| `color` | tidak | Warna latar kartu, format `#rrggbb` |
| `order` | tidak | Urutan di menu, makin kecil makin depan |
| `teams` | tidak | `true` untuk game dua tim, maksimal 2 lawan 2 |

Folder tidak butuh `server.js` sendiri. Semua aturan ada di `game.js`, server hanya meneruskan pesan.

Contoh `_contoh` adalah game semua lawan semua. Untuk game dua tim, tiru folder `badminton`
karena ada pesan tambahan untuk pilih tim.

## Pesan yang tersedia

**HP ke layar utama** (tiap pesan membawa `id` pemain):

| HP mengirim | Isi | Layar utama menerima |
|---|---|---|
| `join` | `code, name, color, pattern, pid` | `joined` `{ id, slot, name, color, pattern, team }` |
| `move` | `x, y` antara -1 dan 1 | `move` |
| `dash` | tombol aksi | `dash` |
| `act` | `a`: `lompat`, `pukul`, atau `smash` | `act` |
| `skin` | `color, pattern` | `skin` |
| `start` | hanya master | `start` |
| `rename` | `name` | `rename` `{ id, name }` (sudah ditangani `/hub-host.js`) |
| (putus) | | `left` `{ id }` |

**Layar utama ke server:** `host`, `addLocal` `{ bot: true }`, `removeBot`, `status` `{ canStart }`.

Butuh pesan baru? Itu berarti mengubah `server.js`. Buka issue dulu untuk dibahas.

## Yang wajib ada

- `index.html` memuat `/hub-host.js` lalu `/game-sound.js` setelah `game.js`, dan punya `<aside>`.
- `stik.html` memuat `/hub-stik.js` setelah skripnya sendiri, punya fungsi `setMaster` dan `release`,
  variabel `socket` dan `$`, serta elemen `#join`, `#play` (berisi `<header>`), `#code`, `#name`, `#err`.
- `game.js` punya variabel `state` (`'play'` saat ronde berjalan), `players` (Map), dan `muted`.

Semuanya sudah disiapkan di `_contoh`.

## Suara

Panggil `beep(frekuensi, lama, jenis, volume, 'nama')`. Tanpa pengaturan lain, itu sudah berbunyi.
Untuk musik dan efek sendiri, buat `public/sound.js` dan muat **sebelum** `/game-sound.js`:

```js
window.GAME_SOUND = ({ tone, noise, notes, hz, music }) => ({
  bpm: 120,
  music(i, bar, t) { if (i % 4 === 0) tone(hz(48), t, .2, 'triangle', .3, hz(48), music); },
  sfx: { point: t => notes([660, 990], t, .06, .1, 'square', .15) },
});
```

## Aturan review

- **Karya sendiri.** Jangan memakai nama, karakter, gambar, atau musik milik game dan film lain.
  Aset pihak lain hanya yang lisensinya mengizinkan, dan sebutkan sumbernya.
- **Cocok untuk semua umur.**
- **Tanpa koneksi ke luar:** tidak ada iklan, pelacak, atau skrip dari CDN.
- **Tanpa dependensi npm baru,** kecuali sudah dibahas di issue.
- Nama pemain ditampilkan dengan `textContent` atau digambar di canvas, jangan lewat `innerHTML`.
- Bisa dimainkan penuh dari HP, dan tombol Menu berfungsi.
- File kecil. Jangan commit `node_modules`, zip, atau file sistem.

Dengan mengirim pull request, kamu setuju kontribusimu memakai lisensi [MIT](LICENSE).
