# Badminton Rame-rame

Tepuk kok melewati net. Tim Merah lawan Tim Biru, tunggal atau ganda, 1 sampai 4 pemain, sisanya diisi bot.

## Yang dibutuhkan
- MacBook dengan Node.js versi 18 ke atas (cek dengan `node -v`)
- HP di WiFi yang sama dengan MacBook

## Cara menjalankan
Di folder utama Arena Game: `npm start`, buka http://localhost:3000, lalu pilih **Badminton Rame-rame**.

Sendirian (tanpa menu, musik, dan tombol bot di HP): di folder `badminton` jalankan `npm install` sekali,
lalu `npm start`, dan buka http://localhost:3005.

Di HP, scan QR di layar. Isi nama, pilih tim, tekan **Gabung**.

## Kontrol
| Aksi | Stik HP | Keyboard |
|---|---|---|
| Kiri / kanan | geser stik | A / D atau panah |
| Lompat | tombol Lompat, atau stik ke atas | W atau panah atas |
| Pukul (lob) / servis | tombol Pukul | spasi atau J |
| Smash | tombol Smash | K |

- Smash hanya kencang kalau dipukul sambil melompat. Kalau koknya sudah di bawah net, smash akan menyangkut.
- Saat memukul, dorong stik ke arah lawan untuk pukulan jauh, menjauh untuk pukulan pendek.

Ukuran stik bisa diganti di **⚙️ Atur** (Kecil, Sedang, Besar).

## Aturan
- Maksimal 2 pemain per tim. Pindah tim bisa selama pertandingan belum mulai.
- Bot otomatis ditambahkan sampai kedua tim sama banyak. Tombol **+ Bot** membuatnya 2 lawan 2.
- Tim pemenang poin yang servis, pemain setim bergantian. Kalau 5 detik diam, servis otomatis.
- Satu tim hanya boleh memukul satu kali sebelum kok menyeberang.
- Poin untuk lawan kalau kok jatuh di lapanganmu, pukulanmu keluar, atau tidak melewati net.
- Layar utama atau HP master (pemain pertama) memilih durasi 1-5 menit (awal 3) dan tema lapangan.
- Seri saat waktu habis: **poin emas**.

## Balon kekuatan
Sesekali balon melayang di salah satu sisi lapangan. Ambil dengan badan (lompat kalau tinggi) atau raket.
Kalau tidak diambil, balonnya berkedip lalu hilang.

| Balon | Efek | Lama |
|---|---|---|
| 🦒 Tinggi | badanmu membesar, jangkauan lebih luas | 9 detik |
| 🐜 Kecil | semua lawan mengecil | 8 detik |
| ❄️ Beku | semua lawan tidak bisa bergerak dan memukul | 2,5 detik |
| ⚡ Kilat | larimu lebih cepat | 8 detik |
| 🔥 Api | satu smash super kencang, tanpa perlu lompat | 12 detik |
| 🌀 Pusing | arah gerak lawan terbalik | 5 detik |
