# Fitur 07: Periode dan pembagian

## Tujuan
Menghitung pengembalian modal per periode dan bagi hasil, sesuai MoU Pasal 6.

## Data
- `periode`: nomor, tanggal, kas_tersedia, cadangan_masuk, pengeluaran_cadangan, pengembalian_modal, laba_periode, sisa_modal, status (draft, dikunci), alasan_tunda, bukti_tunda_ref.
- `periode_bagian`: periode, pihak (pengelola, aset, investor:<id>), modal_awal, pembayaran, akumulasi, sisa_modal, bagian_laba.

## Urutan per periode
1. Kas tersedia = omzet − biaya panen/distribusi − kewajiban jatuh tempo.
2. Masuk cadangan (lihat fitur 06).
3. Cicilan = kas tersedia − masuk cadangan.
4. Penundaan: bila ditunda, pengembalian = 0. Alasan dan bukti wajib (MoU 6 ayat 3).
5. Pengembalian = min(cicilan, sisa modal sebelum).
6. Pembayaran per pihak = pengembalian × porsi.
7. Sisa modal per pihak dan total diperbarui.
8. Kelebihan cicilan (setelah modal kembali penuh) menjadi laba periode.

## Layar
- Daftar periode: nomor, tanggal, kas, pengembalian, sisa modal, status.
- Detail periode: tabel per pihak (modal awal, pembayaran, akumulasi, sisa). Pakai kartu di HP.
- Buat rekap: pilih petikan dan biaya yang masuk periode.
- Kunci periode: setelah dikunci, perubahan ditolak.

## Aturan tambahan
- Hak pengembalian modal dan hak laba dicatat saat rekap periode, tetapi tidak otomatis berarti uang sudah dibayar.
- Pengelola dapat membayar hak modal dan laba setiap rekap sekitar 14 hari atau setelah panen, sesuai ketersediaan kas dan keputusan pengelola (MoU 6 ayat 10–12).
- Laba hanya boleh dibayar setelah seluruh modal yang diakui kembali 100% dan kewajiban usaha yang jatuh tempo diselesaikan.
- Urutan uang: biaya panen/distribusi → kewajiban jatuh tempo (upah, utang, talangan) → cadangan → pengembalian modal → laba bersih.
- Bagian laba bersih: 40% untuk kelompok pemilik modal sesuai kontribusi aktual (setoran tunai + aset non-tunai yang disetujui atas nama pihak), 60% hak laba Pengelola.
- Kontribusi aset Pengelola tetap dicatat sebagai bobot aset di kelompok 40%; aset yang disepakati sebagai kontribusi investor ditambahkan ke bobot investor tersebut dan tidak dibuat sebagai hak aset Pengelola.
- Setiap pembayaran nyata wajib membuat mutasi keluar pada akun/cadangan sumbernya. Hak periode saja tidak boleh mengurangi saldo atau dianggap sebagai kuitansi.
- Pembayaran setiap penerima dicatat terpisah; laporan periode menampilkan hak, sudah dibayar, sisa hak, akun sumber, dan bukti/kuitansi.
- Setiap periode mencatat sisa modal per pihak (MoU 6 ayat 6).
- Porsi yang dipakai adalah porsi aktif pada tanggal rekap.

## Kriteria terima
- [ ] Hasil rekap cocok dengan contoh di `tests/fixtures/contoh-uji.json`.
- [ ] Laba tidak muncul sebelum sisa modal = 0.
- [ ] Penundaan mewajibkan alasan dan bukti.
- [ ] Periode terkunci tidak bisa diubah.
- [ ] Pembayaran investor, aset non-tunai pengelola, dan bagian pengelola 60% memiliki hak, pembayaran riil, saldo sumber, dan kuitansi/laporan yang tidak tercampur.
