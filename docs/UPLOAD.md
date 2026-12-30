# Panduan membuat repo dan upload pertama

Urutannya: amankan akun, upload sebagai **private**, periksa, baru jadikan **public**.
Yang sudah publik bisa disalin orang lain, jadi periksa selagi masih private.

Ganti semua yang berhuruf besar: `USERNAME`, `NAMA-REPO`, `EMAIL-NOREPLY`.

## 1. Amankan akun GitHub (sekali saja)

1. Aktifkan **two-factor authentication**: <https://github.com/settings/security>
2. Buka <https://github.com/settings/emails>, lalu centang:
   - **Keep my email addresses private**
   - **Block command line pushes that expose my email**
3. Salin alamat noreply yang tampil di halaman itu. Bentuknya
   `12345678+USERNAME@users.noreply.github.com`. Ini `EMAIL-NOREPLY`.

## 2. Login dari komputer

```bash
gh auth login
```

Pilih **GitHub.com**, **HTTPS**, jawab **Yes** untuk Git, lalu **Login with a web browser**.
Jangan pernah menulis password atau token di file proyek.

## 3. Siapkan commit pertama

```bash
cd ~/Documents/learning/game
git init -b main
git config user.name "USERNAME"
git config user.email "EMAIL-NOREPLY"
git add .
git status
```

Nama dan email di atas hanya berlaku untuk proyek ini, dan **akan terlihat publik**.

Periksa daftar dari `git status`. Yang **tidak boleh** ada:

- `node_modules/`, `.DS_Store`, file `.zip` atau `.env`
- gambar di folder utama (`end.png`, `phone.png`, `play.png`)
- file pribadi apa pun yang bukan bagian proyek

Kalau ada yang tidak seharusnya, keluarkan dengan `git rm --cached NAMA-FILE`,
tambahkan namanya ke `.gitignore`, lalu `git add .` lagi.

Kalau sudah bersih:

```bash
git commit -m "Rilis awal Arena Game"
git log --format='%an <%ae>'
```

Baris terakhir harus menampilkan alamat noreply. Kalau masih email pribadi, perbaiki **sebelum** upload:

```bash
git config user.email "EMAIL-NOREPLY"
git commit --amend --reset-author --no-edit
```

## 4. Upload sebagai private

```bash
gh repo create NAMA-REPO --private --source=. --remote=origin --push
gh repo view --web
```

## 5. Periksa sebelum dibuka

- [ ] README tampil, screenshot muncul
- [ ] Tidak ada `node_modules` atau file pribadi
- [ ] Hasil clone baru bisa jalan:

```bash
cd /tmp
gh repo clone USERNAME/NAMA-REPO cek-arena
cd cek-arena
npm install
PORT=3100 npm start      # buka http://localhost:3100, lalu Ctrl+C
```

## 6. Isi CODEOWNERS

```bash
cd ~/Documents/learning/game
sed -i '' 's/USERNAME-GITHUB/USERNAME/' .github/CODEOWNERS
git add .github/CODEOWNERS
git commit -m "Atur pemilik kode"
git push
```

## 7. Jadikan public

```bash
gh repo edit --visibility public --accept-visibility-change-consequences
```

## 8. Kunci supaya hanya kamu yang merge

Lakukan **segera** setelah public. Ikuti [PEMILIK.md](PEMILIK.md), mulai dari langkah 2.
(Di akun gratis, ruleset baru berlaku pada repo public.)

Sekalian di **Settings > Code security**, pastikan **Secret Protection** dan **Push protection** aktif.

Cek hasilnya:

- **Settings > Collaborators**: hanya kamu.
- **Settings > Rules > Rulesets**: `lindungi-main` berstatus **Active**.

## Kalau telanjur meng-upload rahasia

Menghapus file lalu commit lagi **tidak cukup**, karena isinya tetap ada di riwayat.

1. **Ganti atau cabut** password atau token itu saat itu juga.
2. Jadikan repo private.
3. Baru bersihkan riwayatnya.

## Update berikutnya

```bash
git pull
git status
git add .
git commit -m "Jelaskan perubahannya"
git push
```

Selalu `git status` sebelum `git add .`.
