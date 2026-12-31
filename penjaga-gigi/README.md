# Penjaga Gigi

Game edukasi kesehatan gigi untuk anak SD. Jaga 16 gigi raksasa dari plak, kuman, dan makanan manis.
1 sampai 8 pemain, boleh diisi bot.

## Cara menjalankan
Di folder utama Arena Game: `npm start`, buka http://localhost:3000, lalu pilih **Penjaga Gigi**.
Di HP, scan QR di layar, isi nama, lalu tekan **Gabung**.

## Kontrol
| Aksi | Stik HP | Keyboard |
|---|---|---|
| Jalan | stik | panah atau WASD |
| Sikat | tombol 🪥 | spasi |

Ukuran stik bisa diganti di **⚙️ Atur** (Kecil, Sedang, Besar).

## Aturan
- Master room (pemain HP pertama) atau layar utama menekan **Mulai sikat**. Master juga mengatur mode, tingkat, dan lama ronde.
- Kuman menempel di gigi dan menimbulkan **plak** kuning. Tekan **Sikat** berkali-kali di dekat kuman dan gigi kotor.
- Gigi yang penuh plak selama 5 detik jadi **berlubang** dan tidak bisa disikat lagi. Enam gigi berlubang, ronde berakhir.
- **Makanan manis** (lingkaran merah): permen, cokelat, donat, soda. Usir sebelum menempel di gigi.
- **Makanan sehat** (lingkaran hijau): apel, wortel, susu, keju. Biarkan lewat, gigi jadi lebih bersih.
- **Raja kuman** datang dua kali tiap ronde. Perlu dikeroyok.
- Bintang tiga kalau tidak ada gigi berlubang, dua kalau paling banyak 2, satu kalau paling banyak 5.

| Aksi | Poin |
|---|---|
| Basmi kuman | 5 |
| Gigi jadi kinclong | 5 |
| Usir makanan manis | 10 |
| Makanan sehat sampai | 10 |
| Mengusir makanan sehat | −10 |
| Kalahkan raja kuman | 50 |

## Mode
| Mode | Pemenang |
|---|---|
| **Kerja sama** | Semua satu tim, kumpulkan bintang. |
| **Rebutan juara** | Skor per pemain, poin terbanyak jadi juara. |
| **Battle 2 tim** | Merah lawan Biru, poin anggota dijumlahkan. |

Poin masuk ke pemain yang menyelesaikan: pukulan terakhir ke kuman, gosokan terakhir yang membuat gigi kinclong.
Tiap pukulan ke raja kuman bernilai 2. Makanan sehat yang sampai ke gigi hanya menambah poin di mode kerja sama.
Di semua mode, ronde berakhir lebih cepat kalau enam gigi berlubang.

## Tingkat
**Kelas 1–2** santai, **Kelas 3–4** sedang, **Kelas 5–6** menantang.
