# Susun Ngebut

Balapan menyusun balok. Layar dibagi satu jalur per pemain, masing-masing dengan sumur sendiri.
Yang duluan melengkapi target baris menang. 1 sampai 8 pemain, boleh diisi bot.

## Cara menjalankan
Di folder utama Arena Game: `npm start`, buka http://localhost:3000, lalu pilih **Susun Ngebut**.
Di HP, scan QR di layar, isi nama, lalu tekan **Gabung**.

## Kontrol
| Aksi | Stik HP | Keyboard |
|---|---|---|
| Geser | stik kiri / kanan | ← → atau A D |
| Putar | tombol ⟳ Putar | ↑ atau W |
| Turun cepat | tahan stik ke bawah | ↓ atau S |
| Jatuhkan langsung | sentil stik ke atas | spasi |

Ukuran stik bisa diganti di **⚙️ Atur** (Kecil, Sedang, Besar).

## Aturan
- Master room (pemain HP pertama) atau layar utama menekan **Mulai**. Master juga mengatur target baris (5, 10, 20, 30).
- Lengkapi satu baris penuh untuk maju satu langkah ke garis finis.
- Melengkapi 2 baris atau lebih sekaligus mengirim baris sampah ke lawan terdepan (jumlah baris dikurangi satu).
- Sesekali muncul **bom** 💣 yang menghancurkan balok di sekitar tempat mendaratnya.
- Sumur penuh tidak gugur: sumur dikosongkan, kamu kehilangan 3 baris dan diam sebentar.
- Balok jatuh makin cepat setiap 30 detik.
