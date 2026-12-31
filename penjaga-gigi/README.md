# Penjaga Gigi

Game edukasi kesehatan gigi untuk anak SD. Kerja sama menjaga 16 gigi raksasa dari plak, kuman, dan makanan manis.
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
- Master room (pemain HP pertama) atau layar utama menekan **Mulai sikat**. Master juga mengatur lama ronde dan tingkat.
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

## Tingkat
**Kelas 1–2** santai, **Kelas 3–4** sedang, **Kelas 5–6** menantang.
