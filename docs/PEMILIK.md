# Catatan pemilik repo: hanya kamu yang boleh merge

Di repo publik, orang luar hanya bisa mengirim pull request. Tombol merge hanya ada pada orang
yang punya akses tulis. Jadi: **jangan tambahkan collaborator** dengan akses Write atau lebih.

## Pengaman tambahan (setelah push pertama)

1. Ganti `USERNAME-GITHUB` di `.github/CODEOWNERS` dengan username GitHub-mu, lalu commit dan push.
2. Buka **Settings > Rules > Rulesets > New branch ruleset**.
3. Nama `lindungi-main`, **Enforcement: Active**, target **Include default branch**.
4. Di **Bypass list**, tambahkan **Repository admin**. Tanpa ini kamu ikut terhalang,
   karena GitHub tidak mengizinkan menyetujui pull request sendiri.
5. Centang:
   - **Restrict deletions**
   - **Block force pushes**
   - **Require a pull request before merging**, dengan **Required approvals: 1**
     dan **Require review from Code Owners**
6. Simpan.
7. Di **Settings > Code security**, aktifkan **Private vulnerability reporting**.

## Saat mereview game baru

Kode kontributor akan jalan di komputer dan HP pemakai, jadi baca dulu **sebelum** menjalankannya.

- Ada perubahan di luar folder game itu? Periksa teliti, terutama `server.js`, `lib/`, `hub/`,
  `package.json`, dan `package-lock.json`.
- Cari `http://`, `https://`, `fetch(`, `eval(`, `innerHTML`, `<script src=`.
- Tolak file terkompilasi atau kode yang sengaja sulit dibaca.
- Coba: gabung dari HP, mulai ronde, kembali ke menu.
