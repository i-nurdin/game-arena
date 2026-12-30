# Panduan deploy

| Cara | Cocok untuk |
|---|---|
| [Komputer lokal](#komputer-lokal) | Main di rumah, kantor, atau acara. **Disarankan.** |
| [VM di jaringan rumah](#vm-di-jaringan-rumah) | VM di komputer sendiri (VirtualBox, UTM, Proxmox) |
| [VM cloud](#vm-cloud) | Server di internet, hanya untuk jaringan yang kamu izinkan |

Satu server hanya melayani **satu layar utama** dan satu kode room.

## Komputer lokal

Yang dibutuhkan: [Node.js](https://nodejs.org) 18 ke atas, Git, dan HP di WiFi yang sama.

```bash
git clone https://github.com/i-nurdin/game-arena.git
cd game-arena
npm install
npm start
```

1. Buka **http://localhost:3000** di komputer itu, lalu klik layar sekali supaya suara aktif.
2. Scan QR dengan HP.
3. Kalau muncul pertanyaan firewall, **izinkan** Node.js untuk jaringan pribadi (*private network*).

Matikan server dengan `Ctrl+C`.

### Mengganti port atau alamat QR

macOS dan Linux:

```bash
PORT=4000 npm start
PUBLIC_URL=http://192.168.1.10:3000 npm start   # kalau alamat di bawah QR salah
```

Windows (PowerShell):

```powershell
$env:PORT=4000; npm start
$env:PUBLIC_URL="http://192.168.1.10:3000"; npm start
```

## Layar utama di Smart TV

Berlaku untuk semua cara deploy. Lihat terminal server (atau `journalctl -u game-arena` kalau
memakai systemd), cari baris `Layar utama di TV`. Buka alamatnya di browser TV, lalu isi PIN.
Cukup sekali. PIN jangan dibagikan. Hapus file `.tv-key` untuk menggantinya.

## VM di jaringan rumah

1. Atur jaringan VM ke mode **Bridged**, supaya VM mendapat alamat IP sendiri di WiFi.
2. Di dalam VM, ikuti langkah [Komputer lokal](#komputer-lokal).

Layar utama harus dibuka **dari dalam VM**. Kalau VM tidak punya layar (hanya terminal),
pakai cara [SSH tunnel](#3-buka-layar-utama-lewat-ssh-tunnel) di bawah.

## VM cloud

> **Baca dulu.** Game ini dibuat untuk jaringan yang dipercaya: tidak ada login, koneksinya
> HTTP (tidak terenkripsi), dan percobaan kode room tidak dibatasi. Karena itu port game
> **hanya boleh dibuka untuk IP publik tempat kamu bermain**.

Contoh di bawah memakai Ubuntu 24.04. Ganti `IP-VM`, `USER`, dan `IP-RUMAH`.

### 1. Pasang

Di VM:

```bash
sudo apt update && sudo apt install -y nodejs npm git
node -v                      # harus 18 ke atas
git clone https://github.com/i-nurdin/game-arena.git
cd game-arena
npm install
```

### 2. Batasi firewall

`IP-RUMAH` adalah IP publik WiFi tempat kamu bermain (cari "what is my IP" dari WiFi itu).

Atur di **firewall penyedia cloud** (Security Group atau sejenisnya):

| Port | Diizinkan dari |
|---|---|
| 22 (SSH) | `IP-RUMAH` |
| 3000 (game) | `IP-RUMAH` |

Kalau juga memakai `ufw` di dalam VM, **izinkan SSH sebelum menyalakannya** supaya tidak terkunci di luar:

```bash
sudo ufw allow from IP-RUMAH to any port 22 proto tcp
sudo ufw allow from IP-RUMAH to any port 3000 proto tcp
sudo ufw enable
```

IP rumah bisa berubah. Kalau tiba-tiba tidak bisa tersambung, periksa ini dulu.
HP harus memakai WiFi tersebut, bukan data seluler.

### 3. Buka layar utama lewat SSH tunnel

Layar utama hanya diterima dari komputer yang menjalankan server. SSH tunnel membuat
laptopmu dianggap seperti itu, tanpa mengubah kode.

Di VM:

```bash
PUBLIC_URL=http://IP-VM:3000 npm start
```

Di laptop yang tersambung ke TV (biarkan terminalnya terbuka):

```bash
ssh -N -o ServerAliveInterval=30 -L 3000:localhost:3000 USER@IP-VM
```

Lalu di laptop buka **http://localhost:3000** dan scan QR dengan HP.
Kalau port 3000 di laptop sedang dipakai, matikan dulu `npm start` lokal.

### 4. Jalankan otomatis (opsional)

Supaya server tetap hidup setelah kamu keluar dari SSH dan setelah VM restart.
Jalankan dari dalam folder `game-arena`:

```bash
sudo tee /etc/systemd/system/game-arena.service > /dev/null <<EOF
[Unit]
Description=Game Arena
After=network-online.target
Wants=network-online.target

[Service]
User=$USER
WorkingDirectory=$PWD
Environment=PORT=3000
Environment=PUBLIC_URL=http://IP-VM:3000
ExecStart=$(command -v node) server.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF

sudo nano /etc/systemd/system/game-arena.service   # ganti IP-VM
sudo systemctl daemon-reload
sudo systemctl enable --now game-arena
```

| Keperluan | Perintah |
|---|---|
| Lihat status | `systemctl status game-arena` |
| Lihat log | `journalctl -u game-arena -f` |
| Matikan | `sudo systemctl stop game-arena` |

### Update ke versi terbaru

```bash
cd game-arena
git pull
npm install
sudo systemctl restart game-arena
```

## Yang jangan dilakukan

- **Jangan taruh Nginx, Caddy, Cloudflare Tunnel, atau reverse proxy lain di depannya.**
  Semua pengunjung akan terlihat sebagai komputer lokal dan bisa mengambil alih layar utama.
- **Jangan buka port 3000 untuk `0.0.0.0/0`** (semua orang).
- **Jangan jalankan sebagai `root`.**

## Kalau bermasalah

| Gejala | Periksa |
|---|---|
| HP tidak bisa membuka alamat QR | WiFi sama, firewall, dan `PUBLIC_URL` |
| "Perangkat ini belum diizinkan" | Isi PIN TV (lihat terminal server) di halaman utama, atau buka `http://localhost:3000` di komputer server |
| TV tetap kosong setelah PIN | Browser TV terlalu lama; sambungkan komputer ke TV dengan HDMI |
| `EADDRINUSE` | Port sudah dipakai; matikan server lama atau ganti `PORT` |
| Tidak ada suara | Klik layar utama sekali |
| Stik terasa lambat | Server terlalu jauh; pilih lokasi VM terdekat atau main di lokal |
