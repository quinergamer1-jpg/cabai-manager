# Fitur 05: Tenaga kerja

## Tujuan
Mencatat pekerja, absensi, dan upah. Nama pekerja boleh dikosongkan.

## Data
- `pekerja`: nama (boleh kosong), status (harian, borongan), upah_default (Rp55.000).
- `absensi`: pekerja, tanggal, kegiatan, jumlah_hari (boleh 0,5), upah, status_bayar.

## Layar
- Daftar pekerja: nama atau "Pekerja n" bila kosong.
- Form hadir: pekerja (pilih dari daftar), tanggal, kegiatan, jumlah hari. Upah terisi dari upah default × jumlah hari.
- Rekap per minggu: total hari dan total upah per pekerja.
- Rincian di Pengeluaran Operasional: pilih kategori (olah lahan, sewa, ajir, pasang mulsa, pasang tali, dll.), pilih pekerja (multi-pilih), lama bekerja (hari), upah per orang, biaya rokok/makan, dan status bayar (`sudah` atau `belum`/tempo). Jika `belum`, otomatis tercatat sebagai utang upah per orang di menu Utang Piutang.
- Di form aktivitas lapangan, metode upah `Hutang (Belum Dibayar)` mencatat upah sebagai saldo belum dibayar pada absensi masing-masing pekerja. Pekerja tersebut adalah pihak yang berpiutang; pembayaran baru memotong akun ketika dicatat di menu Utang Piutang.
- Simpan aktivitas lapangan, absensi, pembayaran upah langsung, biaya tambahan, dan hutang biaya aktivitas dilakukan satu transaksi database.
- Operasional yang mencatat absensi, biaya multi-akun, atau hutang juga disimpan satu transaksi. Jika ada bagian gagal, seluruh penyimpanan dibatalkan.
- Pembayaran slip upah dapat dibagi per bagian ke beberapa kas, rekening/e-wallet, dan cadangan. Nominal bagian wajib tepat sama dengan total upah yang dibayar; database memeriksa saldo tersedia per siklus dan menyimpan seluruh bagian bersama slip, absensi, serta pengeluaran dalam satu transaksi.
- Slip pekerja, bukti Telegram, dan PDF menampilkan nominal, sumber/metode, serta nama akun untuk setiap bagian pembayaran. Slip lama yang belum menyimpan rincian akun tetap menampilkan catatan bahwa rincian tersebut belum tersedia.
- Koreksi absensi belum dibayar dilakukan dengan catatan pembalik dan catatan pengganti dalam satu transaksi, serta wajib mencatat alasan. Catatan yang sudah dibayar tidak dapat dikoreksi langsung agar slip dan saldo tetap selaras.

## Aturan
- Upah = jumlah hari × upah harian.
- Upah yang dibayar masuk pengeluaran kategori tenaga_kerja.
- Pekerja tanpa nama diberi label "Pekerja n" berurutan.
- Karyawan hanya bisa mencatat absensi, tidak melihat total upah atau keuangan.

## Telegram
- `/hadir <nama> [hari]`.

## Kriteria terima
- [ ] Upah dihitung dari hari × upah harian.
- [ ] Upah dibayar tercatat sebagai pengeluaran tenaga kerja.
