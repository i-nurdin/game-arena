# Bom Oper

Ada bom panas! Tabrak pemain lain untuk mengopernya. Yang memegang saat bom meledak gugur. 2 sampai 8 pemain, boleh diisi bot.

## Yang dibutuhkan
- MacBook dengan Node.js versi 18 ke atas (cek dengan `node -v`)
- HP di WiFi yang sama dengan MacBook

## Cara menjalankan
Di folder utama Arena Game: `npm start`, buka http://localhost:3000, lalu pilih **Bom Oper**.

Sendirian (tanpa menu, musik, dan tombol bot di HP): di folder `bom-oper` jalankan `npm install` sekali,
lalu `npm start`, dan buka http://localhost:3006.

Di HP, scan QR di layar. Isi nama, lalu tekan **Gabung**.

## Kontrol
| Aksi | Stik HP | Keyboard |
|---|---|---|
| Gerak | geser stik | WASD atau panah |
| Lari cepat | tombol Lari! | spasi |

Ukuran stik bisa diganti di **⚙️ Atur** (Kecil, Sedang, Besar).

## Aturan
- Master room (pemain HP pertama) atau layar utama menekan **Mulai**, minimal 2 pemain.
- Bom jatuh ke pemain acak. Sentuh pemain lain untuk mengopernya.
- Penerima bom diam sebentar, dan bom tidak bisa langsung dikembalikan ke pengopernya.
- Pemegang bom sedikit lebih kencang daripada yang lain.
- Waktu sumbu tidak ditampilkan; detak dan kedipan yang makin cepat tandanya mau meledak.
- Setelah ada yang meledak, bom baru jatuh. Pemain terakhir menang dan dapat 1 poin.
