# Bot Telegram

## 1. Arsitektur
- Bot dijalankan sebagai Supabase Edge Function (webhook).
- Telegram mengirim pembaruan ke URL function. Function membaca dan menulis Supabase memakai service role.
- Bot tidak membaca data dari HP.

## 2. Otorisasi
- Hanya `chat_id` yang aktif di tabel `chat_telegram` yang diproses.
- Routing pesan: foto/nota dan catatan kejadian ke chat berperan `bukti`; rekap mingguan dan peringatan ke chat berperan `karyawan`/asisten; laporan investor dikirim melalui japri `pengelola`, bukan langsung ke chat berperan `investor`.
- Chat lain: tidak ada balasan.
- Peran per chat: `pengelola`, `karyawan`, `investor`. Perintah dibatasi sesuai peran.

## 3. Perintah

| Perintah | Peran | Contoh | Hasil |
|---|---|---|---|
| `/semprot <produk> <dosis>` | pengelola, karyawan | `/semprot abamektin 2ml/l` | Catat aplikasi semprot |
| `/kocor <produk> <dosis>` | pengelola, karyawan | `/kocor urea 5g` | Catat aplikasi kocor |
| `/pupuk <produk> <dosis>` | pengelola, karyawan | `/pupuk phonska 10g` | Catat pupuk dasar atau susulan |
| `/beli <produk> <jumlah> <harga>` | pengelola | `/beli urea 2 15000` | Catat pembelian |
| `/panen <kg> <harga>` | pengelola | `/panen 12 8000` | Catat petikan |
| `/hadir <nama> [hari]` | pengelola, karyawan | `/hadir Ahmad 1` | Catat absensi |
| `/keluar <jumlah> <untuk apa>` | pengelola | `/keluar 300000 pupuk` | Catat pengeluaran cadangan |
| `/saldo` | pengelola | `/saldo` | Kas dan saldo cadangan |
| `/status` | pengelola | `/status` | Modal kembali, sisa modal, tagihan tahap berikutnya |
| `/laporan` | pengelola | `/laporan` | Ringkasan terbaru |
| `/bantuan` | semua | `/bantuan` | Daftar perintah |

Investor hanya bisa memakai `/status` (porsi sendiri) dan `/bantuan`.

## 4. Aturan parsing
- Pisahkan dengan spasi. Angka boleh memakai titik ribuan (`300.000`).
- Satuan default: produk memakai satuan default dari tabel `produk`. Dosis tanpa satuan memakai satuan terakhir untuk produk itu.
- Tanggal default: hari ini (WIB).
- Petak default: petak terakhir yang dipakai. Bila ada banyak petak, bot bertanya.
- Produk tidak dikenal: bot menawarkan daftar produk yang mirip, tidak membuat produk baru.
- Jumlah melebihi stok: ditolak dengan pesan.

## 5. Balasan
- Singkat, maksimal 3 baris.
- Contoh: "Tercatat: semprot Abacel 2 ml/l, petak 1. Sisa stok 250 ml."
- Error: "Tidak bisa dicatat: stok Abacel hanya 100 ml."

## 6. Foto dan bukti
- Foto yang dikirim setelah perintah dikaitkan ke entri itu.
- Supabase menyimpan `bukti_ref` berisi ID pesan Telegram, bukan file.
- Bot membalas dengan kode bukti, misalnya `BK-0042`.

## 7. Laporan terjadwal
- Mingguan: Senin 19.00 WIB ke grup investor.
- Per kejadian: petikan baru, pengeluaran cadangan di atas Rp500.000 (angka default, bisa diatur), talangan, penutupan siklus.
- Format laporan sama dengan halaman investor.

## 8. Pengingat
- Setoran tahap: 3 hari sebelum jatuh tempo, ke chat investor yang belum lunas.
- Backup: pengingat mingguan ke pengelola.

## 9. Kegagalan
- Edge Function gagal: balas "Sedang gangguan, coba lagi sebentar." Log error dicatat.
- Pesan yang gagal diurai tidak disimpan. Pengguna diminta mengirim ulang.
- Ping keep-alive tiap 3 hari (GitHub Actions) untuk mencegah proyek di-pause.
