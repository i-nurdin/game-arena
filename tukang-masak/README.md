# Tukang Masak Panik

Kerja sama di satu dapur: penuhi pesanan sebanyak mungkin sebelum waktu habis.
1 sampai 8 pemain, boleh diisi bot.

## Cara menjalankan
Di folder utama Arena Game: `npm start`, buka http://localhost:3000, lalu pilih **Tukang Masak Panik**.
Di HP, scan QR di layar, isi nama, lalu tekan **Gabung**.

## Kontrol
| Aksi | Stik HP | Keyboard |
|---|---|---|
| Jalan | stik | panah atau WASD |
| Ambil / taruh | tombol ✋ | spasi |

Ukuran stik bisa diganti di **⚙️ Atur** (Kecil, Sedang, Besar).

## Aturan
- Master room (pemain HP pertama) atau layar utama menekan **Buka dapur**. Master juga mengatur lama ronde dan jenis dapur.
- **Tomat** dan **selada** dipotong di talenan. Talenan hanya jalan kalau ada koki di dekatnya.
- **Daging** dimasak di kompor. Kalau dibiarkan terlalu lama jadi gosong, buang ke tong sampah.
- **Roti** langsung siap dipakai.
- Gabungkan bahan di meja, lalu antar ke jendela **SAJI**. Makin cepat, makin besar bonusnya.
- Pesanan yang tidak sempat diantar batal dan mengurangi 20 poin.
- Kumpulkan poin untuk sampai tiga bintang.

| Pesanan | Bahan | Poin |
|---|---|---|
| Salad | selada, tomat | 40 |
| Roti Daging | roti, daging | 50 |
| Burger | roti, daging, selada | 80 |
| Burger Jumbo | roti, daging, selada, tomat | 110 |
