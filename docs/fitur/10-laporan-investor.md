# Fitur 10: Laporan investor

## Laporan rutin (mingguan)
- Jadwal: Senin pukul 19.00 WIB ke grup Telegram investor. Jadwal bisa diubah di Pengaturan.
- Isi:
  - Aktivitas pekan ini (pemupukan, kocor, semprot, pengamatan)
  - Pembelian pekan ini
  - Pengeluaran dan masuk/keluar cadangan pekan ini
  - Petikan dan omzet pekan ini
  - Kas, saldo cadangan, dan modal proyek kembali sampai saat ini
- Ringkasan teks, maksimal 20 baris.

## Laporan per kejadian
- Petikan baru.
- Pengeluaran cadangan di atas Rp500.000 (ambang bisa diubah).
- Talangan baru.
- Penutupan siklus atau gagal total.
- Ada penundaan pengembalian modal.

## Tautan read-only (investor)
- Token pribadi per investor, disimpan sebagai hash di server.
- Halaman menampilkan: porsi sendiri, modal sendiri kembali, laba sendiri (bila ada), riwayat petikan, dan ringkasan proyek.
- Investor lain: hanya total, tanpa nama.
- Token bisa dicabut dan dibuat ulang di layar Investor.

## Laporan lengkap (pengelola)
- Pembelian
- Pengelolaan investor (setoran, porsi, status)
- Aktivitas lapangan
- Panen dan penjualan
- Keuangan dan dana pemeliharaan
- Pengembalian modal dan bagi hasil per periode
- Tenaga kerja dan upah
- Format: PNG (riwayat), CSV (titik koma), PDF (laporan akhir)

## Aturan
- Angka laporan diambil dari fungsi `packages/core`, sama dengan layar.
- Tidak ada NIK atau rekening di laporan.

## Kriteria terima
- [ ] Laporan Senin 19.00 WIB terkirim.
- [ ] Investor hanya melihat porsinya sendiri.
- [ ] Token yang dicabut tidak bisa dipakai.
