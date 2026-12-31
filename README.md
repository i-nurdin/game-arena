# Arena Game

Game pesta rame-rame di satu layar. **HP jadi stik**: scan QR, tanpa pasang aplikasi.
Pilih game, main, dan pindah game langsung dari HP.

![Menu Arena Game](docs/menu.png)

## Game yang tersedia

| Game | Cara main singkat |
|---|---|
| Perang Cat | Warnai arena sebanyak mungkin |
| Sumo Bola | Dorong lawan sampai jatuh |
| Gokart Rame-rame | Balapan sampai finis |
| Susun Ngebut | Balapan menyusun balok di layar terbagi |
| Tukang Masak Panik | Kerja sama memasak pesanan sebelum hangus |
| Sepak Bola Gokart | Dorong bola raksasa ke gawang, Merah lawan Biru |
| Badminton Rame-rame | Tunggal atau ganda |
| Penjaga Gigi | Edukasi gigi: kerja sama, rebutan juara, atau dua tim |
| Pilah Sampah Kilat | Edukasi lingkungan: buang sampah ke tong yang benar |
| Bom Oper | Oper bom sebelum meledak |
| Petak Petasan | Hancurkan peti dan jebak lawan |

## Menjalankan

Butuh [Node.js](https://nodejs.org) 18 ke atas, dan HP di WiFi yang sama dengan komputer.

```bash
npm install   # sekali saja
npm start
```

1. Di komputer yang menjalankan server, buka **http://localhost:3000**.
2. Klik layar sekali supaya suara aktif.
3. Scan QR dengan HP. HP pertama menjadi **master**: geser stik untuk memilih game, tekan **Pilih**.

### Layar utama di Smart TV

Saat server dinyalakan, terminal menampilkan alamat dan PIN TV. Buka alamat itu
(misalnya `http://192.168.1.10:3000`) di browser TV yang satu WiFi, lalu isi PIN.
Cukup sekali, TV akan diingat.
Browser TV lama mungkin tidak bisa menjalankan game; sambungkan komputer ke TV dengan HDMI.

Port bisa diganti: `PORT=4000 npm start`.

**HP tidak bisa tersambung?** Pastikan satu WiFi (bukan WiFi tamu) dan firewall mengizinkan Node.js.
Kalau alamat di bawah QR salah (misalnya karena VPN), jalankan dengan `PUBLIC_URL=http://ALAMAT-IP:3000 npm start`.

Menjalankan di VM atau membuatnya hidup otomatis: lihat [docs/DEPLOY.md](docs/DEPLOY.md).

## Menambah game

Siapa saja boleh. Salin folder [`_contoh`](_contoh), ubah, lalu kirim pull request.
Panduan lengkap ada di [CONTRIBUTING.md](CONTRIBUTING.md). Semua kontribusi direview dulu;
hanya pemilik repo yang menggabungkannya.

## Keamanan

Dibuat untuk **jaringan lokal yang dipercaya** (rumah, acara sendiri).

- Layar utama hanya bisa dibuka dari komputer yang menjalankan server, atau perangkat yang memasukkan PIN TV.
- Untuk mencabut semua TV dan mengganti PIN, hapus file `.tv-key` lalu jalankan ulang server.
- Siapa pun di WiFi yang sama dan tahu alamatnya bisa bergabung sebagai pemain.
- **Jangan dibuka ke internet** (hosting publik, port forwarding, tunnel, reverse proxy):
  tidak ada login, satu server hanya untuk satu layar, dan lewat proxy semua orang terlihat sebagai komputer lokal.

Menemukan celah? Laporkan lewat fitur *Report a vulnerability* di tab Security repo, jangan lewat issue publik.

## Susunan folder

```
server.js     satu server untuk menu dan semua game
lib/          daftar game otomatis dan pengaman
hub/          menu, stik menu, suara
_contoh/      kerangka untuk game baru
<nama-game>/  satu folder per game
```

## Lisensi

[MIT](LICENSE): bebas dipakai, diubah, dan disebarkan.
