# PANDUAN BOT MINT SPACERZ (Termux di HP)

Bot ini jalan **sendiri di HP kamu**. Tidak perlu langganan apa pun, jadi tetap bisa dipakai tanggal 2 Desember.

> ## ⚠️ ATURAN EMAS
> **JANGAN PERNAH** kasih seed phrase (12/24 kata) atau private key ke siapa pun.
> Tidak ke admin, tidak ke "tim support", tidak ke AI, tidak ke chat mana pun.
> Private key hanya boleh ditulis di file `.env` **di HP kamu sendiri**.
> Seed phrase **tidak dibutuhkan** bot ini. Yang dibutuhkan hanya private key satu wallet.

---

## Info penting dulu

- Jaringan: **Robinhood Chain** (chainId 4663)
- NFT: Spacerz `0xfa4ba3b58d937a68da3abf98a1dbaaef2da090d0`
- Harga (dari pengumuman): GTD 0,0053 ETH, FCFS 0,006 ETH, Public 0,006 ETH
- Tanggal mint: **2 Desember**. Jam menunggu pengumuman. (Contoh: 14:00 UTC = **21:00 WIB**)
- **Wallet yang dipakai bot HARUS sama** dengan alamat wallet yang kamu daftarkan di applyspacerz.xyz (yang dapat WL). Wallet lain tidak ada di daftar whitelist, jadi mint WL-nya akan gagal.
  - Kalau kamu mau pakai wallet baru (burner), pastikan alamatnya sudah kamu daftarkan sebagai wallet WL **sebelum** mint (cek di applyspacerz.xyz apakah wallet masih bisa diganti). Kalau tidak bisa diganti, pakai wallet WL yang sudah ada, tapi isi saldonya **hanya** secukupnya.
- Saldo wallet: **harga mint + sedikit gas**. Untuk 1 NFT FCFS cukup sekitar **0,0065 ETH** (biaya gas di Robinhood Chain sangat kecil). Lebihkan sedikit, misalnya 0,008 ETH. ETH harus ada **di Robinhood Chain**.

---

## Langkah 1 - Pasang Termux

1. Jangan dari Play Store (versinya lama/rusak).
2. Buka **https://f-droid.org** di browser HP, pasang aplikasi **F-Droid**.
3. Di F-Droid cari **Termux**, lalu **Install**.
4. Buka Termux.

## Langkah 2 - Pasang Node.js dan alat bantu

Ketik (copy-paste) satu per satu di Termux, tekan Enter:

```
pkg update -y && pkg upgrade -y
pkg install -y nodejs unzip nano git
termux-setup-storage
```

Perintah terakhir akan minta izin akses penyimpanan. Pilih **Izinkan / Allow**.

Cek berhasil:

```
node -v
```

Harus muncul angka versi (mis. `v22.x.x`).

## Langkah 3 - Ambil file bot

**Cara A (paling mudah): dari file ZIP yang dikirim ke kamu**

1. Simpan file `spacerz-mint.zip` ke folder **Download** di HP.
2. Di Termux:

```
cd ~
cp ~/storage/downloads/spacerz-mint.zip .
unzip -o spacerz-mint.zip
cd spacerz-mint
```

**Cara B: langsung dari GitHub (disarankan)**

```
cd ~ && git clone https://github.com/Nughair/spacerz-mint.git spacerz-mint && cd spacerz-mint && npm install
```

Perintah itu sekaligus mengunduh file dan memasang paket bot. Kalau `npm install` sudah ikut di situ, lewati Langkah 4.

## Langkah 4 - Pasang paket bot (sekali saja, butuh internet)

```
npm install
```

Tunggu sampai selesai tanpa tulisan merah ERROR.

## Langkah 5 - Buat file pengaturan

```
cp .env.example .env
nano .env
```

Di dalam `nano`:

1. Cari baris `PRIVATE_KEY=` dan tempel private key setelah tanda `=`, tanpa spasi. Contoh bentuk: `PRIVATE_KEY=0xabc123...` (jangan pakai contoh ini).
2. Biarkan `DRY_RUN=1` dulu (mode latihan).
3. Kalau jam mint sudah diumumkan, isi `START_AT` memakai jam **UTC**. Contoh: `START_AT=2026-12-02T14:00:00Z`. Kalau belum tahu, biarkan kosong, bot tetap menunggu sendiri.
4. Simpan: tekan **CTRL** lalu **X** (di keyboard Termux ada tombol CTRL), tekan **Y**, tekan **Enter**.

> Cara ambil private key dari wallet: di aplikasi wallet (MetaMask/Rabby/dll) cari **Export Private Key** pada akun tersebut. Jangan screenshot, jangan kirim ke chat.

## Langkah 6 - Latihan (dry run) SEKARANG, jangan tunggu hari H

```
node mint.js
```

Hasil yang normal **sebelum mint dibuka**:

```
✅ Terhubung ke Robinhood Chain (chainId 4663).
ℹ️  Saldo       : 0.0065 ETH
ℹ️  Belum dibuka: tim belum mengatur jadwal/harga mint di kontrak. Bot terus menunggu...
ℹ️  LATIHAN SELESAI: ...
```

Itu artinya bot, koneksi, dan wallet sudah benar. Cek juga:
- alamat wallet yang tampil (`Wallet :`) sama dengan wallet WL kamu,
- saldo cukup.

Kalau tulisan `PRIVATE_KEY ... belum diisi`, ulangi Langkah 5.

Ulangi latihan ini sesudah tim mengumumkan jadwal / sesudah mint diatur, untuk melihat apakah bot bilang:

```
🟢 WHITELIST (merkle) BISA DI-MINT sekarang! ...
✅ SIMULASI BERHASIL ...
```

## Langkah 7 - Hari H (2 Desember): mint asli

**30 menit sebelum jam mint:**

1. Pastikan HP **dicas**, sinyal/WiFi stabil, matikan mode hemat baterai untuk Termux (Pengaturan HP → Baterai → Termux → Tanpa batasan).
2. Buka Termux, jaga layar tetap menyala, lalu:

```
cd ~/spacerz-mint
termux-wake-lock
nano .env
```

3. Ubah `DRY_RUN=1` menjadi **`DRY_RUN=0`**. (Isi `START_AT` kalau jam sudah diumumkan.) Simpan (CTRL+X, Y, Enter).
4. Jalankan:

```
node mint.js
```

5. Biarkan jalan. Bot akan:
   - menunggu sampai mint dibuka,
   - langsung mengirim transaksi begitu bisa,
   - mencoba lagi kalau gagal,
   - menulis `🎉 MINT BERHASIL!` dan nomor token kalau sukses. Setelah itu bot berhenti sendiri.

Untuk berhenti kapan saja: tekan **CTRL + C**.

**Sesudah berhasil**, ubah lagi `DRY_RUN=1` supaya tidak sengaja mint lagi, dan pindahkan NFT / sisa dana ke wallet utama kalau perlu.

---

## Arti pesan yang sering muncul

| Pesan | Artinya |
|---|---|
| `Belum dibuka: tim belum mengatur...` | Tim belum mengisi jadwal/harga. Bot menunggu. Normal. |
| `Mint sudah di-set...` | Jadwal/harga sudah ada di kontrak. Bot siaga. |
| `Wallet tidak ada di whitelist` | Wallet yang dipakai bukan wallet yang terdaftar WL. Cek alamat. |
| `Saldo ETH tidak cukup` | Isi ETH (di Robinhood Chain). |
| `Jatah per wallet habis` | Wallet ini sudah mint maksimal. Selesai. |
| `Supply habis` | Sold out. |
| `OpenSea: InsufficientFundError` | Wallet belum ada saldo. Isi dulu. |
| `DIBATALKAN ... melebihi batas aman` | Harga lebih mahal dari `MAX_PRICE_ETH`. Naikkan angka itu hanya kalau kamu yakin harganya benar. |

## Kalau bot lemot / RPC error

Daftar gratis di alchemy.com, buat app **Robinhood Chain Mainnet**, lalu isi di `.env`:

```
RPC_URL_BACKUP=https://robinhood-mainnet.g.alchemy.com/v2/API_KEY_KAMU
```

## Cadangan

Kalau bot gagal di hari H, tetap bisa mint manual lewat OpenSea: **https://opensea.io/collection/spacerz-rh** dengan wallet WL kamu. Selalu pastikan alamat situs benar (hati-hati situs palsu / DM scam).

## Checklist keamanan

- [ ] Private key hanya ada di file `.env` di HP, tidak pernah dikirim/di-screenshot.
- [ ] Wallet berisi saldo secukupnya saja (harga mint + gas).
- [ ] Tidak ada orang yang minta seed phrase / private key (itu penipuan).
- [ ] Sudah latihan dengan `DRY_RUN=1` sebelum hari H.
- [ ] Setelah selesai, hapus private key dari `.env` (`nano .env`, kosongkan `PRIVATE_KEY=`).
