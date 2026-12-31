# Catatan keputusan

Format: tanggal · topik · keputusan · rujukan.

| No | Topik | Keputusan | Rujukan |
|---|---|---|---|
| 1 | Periode | Satu rekap = satu periode, sekitar 14 hari atau saat kas surplus | MoU 6 ayat 1 |
| 2 | Dasar porsi | Sementara dari kebutuhan modal sebelum 7 Feb 2027, final dari uang diterima sesudahnya | MoU 15 ayat 3 |
| 3 | Sisa pupuk, obat, dan aset | Estimasi nilai disusutkan 20% (dihitung 80%), atau dijual ke Pengelola dengan harga negosiasi (boleh dipotong lagi). Nilai masuk kas akhir → menutup modal dulu → sisa dibagi 60/40. Atau dipakai siklus berikutnya bila disepakati tertulis. | Kesepakatan baru — revisi MoU/proposal |
| 4 | Talangan | Wajib persetujuan tertulis investor | MoU 14 ayat 1 |
| 5 | Penghentian panen | Peringatan otomatis, keputusan di pengelola | MoU 8 |
| 6 | Gagal total dan pembatalan | Status khusus, sisa dibagi sesuai porsi | MoU 7 ayat 3, 15 ayat 7 |
| 7 | Dokumen resmi | Kuitansi dan Berita Acara dibuat otomatis, ditandatangani manual | MoU 13, 15 ayat 8 |
| 8 | Pengganti pengelola | Aktif manual oleh pengelola, tercatat di log | MoU 10 |
| 9 | Fase kedua | Pengalihan porsi dan ahli waris | MoU 9 ayat 3–4 |
| 10 | Penundaan pengembalian | Boleh, dengan alasan dan bukti tertulis | MoU 6 ayat 3 |
| 11 | Sisa dana pemeliharaan saat tutup siklus | Dipakai dulu untuk modal, sisa menjadi laba | Proposal Bab 9 |
| 12 | Dana pemeliharaan setelah modal kembali | Isi sampai Rp1.000.000 per periode, sesuai pemakaian | MoU 6 ayat 2 |
| 13 | Laporan investor | Mingguan Senin 19.00 WIB, dan per kejadian | Keputusan pengelola |
| 14 | Privasi investor | Hanya porsi sendiri, lainnya total | Keputusan pengelola |
| 15 | Infrastruktur | Supabase, bot di Edge Function, keep-alive tiap 3 hari | Keputusan pengelola |
| 16 | Opsi 100% ke investor | Dihapus, tidak ada di proposal maupun MoU | — |
| 17 | Validasi IRAC/FRAC otomatis | Tidak dibuat di MVP | Keputusan pengelola |
| 18 | Katalog produk lengkap | Tidak dibuat di MVP | Keputusan pengelola |
| 19 | Foto | Hanya di Telegram, tidak di Supabase | Keputusan pengelola |
| 20 | Dana pemeliharaan saat cadangan dipakai | Diisi lagi sampai batas, sesuai pemakaian | Keputusan pengelola |
| 21 | Status dana di bawah 75% (MoU 4 ayat 1b) | Aplikasi hanya menampilkan status. Keputusan manual dengan bukti tertulis. Jalur 75% (MoU 4 ayat 1a) otomatis. | Keputusan pengelola |
| 22 | Tanggal selesai siklus | Estimasi saja, tidak dikunci. Bisa diubah dengan alasan (misalnya cuaca). Tanggal tanam dan panen aktual dicatat. | Proposal Bab 5 |
| 23 | Hak vs pembayaran investor | `periode_bagian.pembayaran`/`bagian_laba` = HAK per periode. Pembayaran RIEL dicatat di `pembayaran_investor` (modal/laba, sumber kas/cadangan) dan memicu kuitansi otomatis. Setelah tutup siklus, pembayaran lewat `penutupan_porsi.*_terbayar`. | Keputusan pengelola |
| 24 | Laba berjalan | Laba boleh dibayar berkala selama siklus (tidak harus menunggu tutup), asalkan modal sudah kembali 100% dan porsi investor dihitung dari setoran. MoU belum disepakati — perlu diselaraskan saat MoU direvisi. | Keputusan pengelola |
| 25 | Sumber pembayaran investor | Kas/rekening (akun_dana + kas_keluar) atau cadangan (cadangan_mutasi keluar). Keduanya wajib mencatat mutasi agar saldo sinkron. | Keputusan pengelola |
| 26 | Ambang status dana | Default 75% untuk siklus baru; dapat dikoreksi per siklus berdasarkan kesepakatan tertulis kerja sama terkait. Disimpan dalam basis 10.000. | Keputusan pengelola |
| 27 | Jadwal pengingat panen | Interval bawaan 5 hari, dapat diatur per siklus. Dihitung dari petikan terakhir; tidak ada pengingat sebelum petikan pertama. Badge di Catat muncul saat interval tercapai dan menunjukkan hari keterlambatan. | Keputusan pengelola, 26 Des 2026 |
| 28 | Dana antarsiklus | Dana satu siklus tidak boleh digunakan otomatis untuk siklus lain. Talangan wajib mengikuti persetujuan tertulis sesuai MoU 14. | Pilihan 1 dari pengelola |
| 29 | Cadangan setelah alokasi modal | Pengaturan per siklus. Bawaan nominal maksimal Rp1.000.000 per periode, tetap dibatasi ruang saldo. Dapat memilih persentase yang sama dengan sebelum alokasi modal. | Keputusan pengelola |
