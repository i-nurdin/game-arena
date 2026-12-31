# Pilah Sampah Kilat

Game edukasi lingkungan untuk anak SD. Pungut sampah yang berserakan dan buang ke tong yang benar.
1 sampai 8 pemain, boleh diisi bot.

## Cara menjalankan
Di folder utama Arena Game: `npm start`, buka http://localhost:3000, lalu pilih **Pilah Sampah Kilat**.
Di HP, scan QR di layar, isi nama, lalu tekan **Gabung**.

## Kontrol
| Aksi | Stik HP | Keyboard |
|---|---|---|
| Jalan | stik | panah atau WASD |
| Ambil, buang, taruh | tombol ✋ | spasi |

## Aturan
- Master room (pemain HP pertama) atau layar utama menekan **Mulai pilah**. Master juga mengatur mode, latar, tingkat, dan lama ronde.
- Tekan tombol di dekat sampah untuk mengambilnya, lalu tekan lagi di dekat tong. Satu pemain membawa satu sampah.
- Ditekan jauh dari tong, sampah ditaruh lagi di tanah.
- Salah tong: sampah terlempar keluar lagi dan layar memberi tahu tong yang benar.
- **Angin kencang** datang dua kali tiap ronde dan memindahkan sampah.
- Kalau ada 16 sampah berserakan, ronde berakhir.

| Tong | Isi |
|---|---|
| **Organik** (hijau) | sisa makanan, kulit buah, daun |
| **Anorganik** (kuning) | plastik, kaleng, kaca, kertas, kardus |
| **B3** (merah) | baterai, lampu, obat, cairan kimia, ponsel rusak |

| Aksi | Poin |
|---|---|
| Buang di tong yang benar | 10 |
| Tiga kali tepat beruntun | +5 |
| Salah tong | −5 |

## Mode
| Mode | Pemenang |
|---|---|
| **Kerja sama** | Semua satu tim. Bintang tiga kalau ketelitian 90%, dua kalau 70%, tanpa bintang kalau sampah menumpuk. |
| **Kompetisi** | Skor per pemain, poin terbanyak jadi juara. |
| **Battle 2 tim** | Merah lawan Biru, poin anggota dijumlahkan. |

## Latar
Taman Kota, Pantai, Halaman Sekolah, Pasar, Hutan, dan Malam Kota.
Pilihan awal **Latar acak**: tiap ronde berganti.

## Tingkat
| Tingkat | Bedanya |
|---|---|
| **Kelas 1–2** | Santai, pinggiran sampah berwarna sesuai tongnya. |
| **Kelas 3–4** | Tanpa warna petunjuk, hanya nama benda. |
| **Kelas 5–6** | Sampah datang cepat, tanpa warna dan tanpa nama. |
