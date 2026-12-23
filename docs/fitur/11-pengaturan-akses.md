# Fitur 11: Pengaturan, akun, dan akses

## Pengaturan
- Persen dana pemeliharaan (default 70%).
- Batas dana pemeliharaan (default Rp1.000.000).
- Ambang laporan kejadian (default Rp500.000).
- Jadwal laporan mingguan (default Senin 19.00 WIB).
- Ukuran font (normal, besar).
- Pembagian laba: 40% dan 60% (terkunci, sesuai MoU).

## Akun dan peran
- Login pengelola: email dan kata sandi lewat Supabase Auth.
- Peran: pengelola, pengganti, karyawan.
- Aktivasi pengganti: manual oleh pengelola, tercatat di `audit_log` (aksi `ganti_peran`).
- Karyawan: input aktivitas dan absensi saja.

## Chat Telegram
- Daftar chat: nama, chat ID, peran, investor (bila investor).
- Tambah dan nonaktifkan chat hanya oleh pengelola.

## Investor
- Daftar investor, status, token tautan (buat, cabut).

## Log
- Riwayat perubahan dengan filter tabel, tanggal, dan pengguna.
- Log tidak bisa diedit atau dihapus.

## Ekspor dan backup
- Ekspor CSV per tabel.
- Pengingat backup mingguan.

## Kriteria terima
- [ ] Karyawan tidak melihat menu keuangan.
- [ ] Peran pengganti tercatat di log.
- [ ] Log tidak bisa diubah.
