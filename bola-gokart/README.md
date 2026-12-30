# Sepak Bola Gokart

Dorong bola raksasa ke gawang lawan. Tim Merah lawan Tim Biru, 1 sampai 4 pemain, sisanya diisi bot.

## Yang dibutuhkan
- MacBook dengan Node.js versi 18 ke atas (cek dengan `node -v`; unduh di nodejs.org)
- HP di WiFi yang sama dengan MacBook

## Cara menjalankan
1. Ekstrak zip, lalu buka Terminal di folder `bola-gokart`
2. `npm install` (sekali saja, perlu internet)
3. `npm start`
4. Di MacBook buka http://localhost:3004
5. Di HP, scan QR di layar. Isi nama, pilih tim, tekan **Gabung**

Kalau folder ini sudah berada di dalam koleksi Arena Game, cukup jalankan `npm start` di folder utama,
buka http://localhost:3000, lalu pilih **Sepak Bola Gokart**. Di sana juga ada musik, efek suara khusus,
dan tombol bot di HP.

## Kontrol
| Aksi | Stik HP | Keyboard |
|---|---|---|
| Jalan | arahkan stik ke tujuan di layar | WASD / panah |
| Turbo (jeda 6 detik) | tombol ⚡ Turbo | spasi |

Ukuran stik bisa diganti di **⚙️ Atur** (Kecil, Sedang, Besar).

## Aturan
- Maksimal 2 pemain per tim. Pindah tim bisa selama pertandingan belum mulai.
- Bot otomatis ditambahkan sampai kedua tim sama banyak. Tombol **+ Bot** membuatnya 2 lawan 2.
- Layar utama atau HP master (pemain pertama) memilih durasi 1–5 menit dan tema lapangan.
- Seri saat waktu habis: **gol emas**.
- Tema es lebih licin, sawah berlumpur lebih lambat. Tema lain hanya beda tampilan.

## Kalau HP tidak bisa tersambung
- Pastikan HP dan MacBook di WiFi yang sama (bukan WiFi tamu).
- Kalau macOS bertanya soal firewall, pilih **Allow** untuk Node.
- Kalau alamat di bawah QR salah (misalnya karena VPN), jalankan:
  `PUBLIC_URL=http://ALAMAT-IP-MACBOOK:3004 npm start`
