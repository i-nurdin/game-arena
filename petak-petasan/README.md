# Petak Petasan

Taruh petasan di halaman kampung, ledakkan peti, ambil hadiahnya, dan jebak lawan. Bertahan paling akhir! 2 sampai 8 pemain, boleh diisi bot.

## Yang dibutuhkan
- MacBook dengan Node.js versi 18 ke atas (cek dengan `node -v`)
- HP di WiFi yang sama dengan MacBook

## Cara menjalankan
Di folder utama Arena Game: `npm start`, buka http://localhost:3000, lalu pilih **Petak Petasan**.
Kalau server sudah jalan sebelumnya, matikan dulu (Ctrl+C) lalu jalankan lagi.

Sendirian (tanpa menu, musik, dan tombol bot di HP): di folder `petak-petasan` jalankan `npm install` sekali,
lalu `npm start`, dan buka http://localhost:3007.

Di HP, scan QR di layar. Isi nama, lalu tekan **Gabung**.

## Kontrol
| Aksi | Stik HP | Keyboard |
|---|---|---|
| Gerak | geser stik | WASD atau panah |
| Taruh petasan | tombol Taruh! | spasi |

Ukuran stik bisa diganti di **⚙️ Atur** (Kecil, Sedang, Besar).

## Aturan
- Master room (pemain HP pertama) atau layar utama menekan **Mulai**, minimal 2 pemain.
- Petasan meledak setelah 2,4 detik, menyambar ke empat arah. Batu menahan ledakan, peti hancur.
- Kena ledakan (termasuk petasan sendiri) berarti gugur. Petasan yang tersambar ikut meledak.
- Peti kadang berisi hadiah: **+1** petasan lebih banyak, **🔥** ledakan lebih panjang, **👟** lari lebih cepat.
- Setelah 60 detik air pasang naik dari tepi arena ke tengah.
- Pemain terakhir menang dan dapat 1 poin. Arena berganti tiap ronde (3 halaman).
