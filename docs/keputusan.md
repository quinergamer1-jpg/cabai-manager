# Catatan keputusan

Format: tanggal · topik · keputusan · rujukan.

| No | Topik | Keputusan | Rujukan |
|---|---|---|---|
| 1 | Periode | Satu rekap = satu periode, sekitar 14 hari atau saat kas surplus | MoU 6 ayat 1 |
| 2 | Dasar porsi | Kontribusi pihak ÷ modal aktual tercatat (setoran tunai + aset non-tunai yang diakui). Sebelum tanggal batas ditandai sementara karena bisa berubah; progres target pendanaan terpisah. | MoU 4 ayat 4, MoU 15 ayat 3; keputusan pengelola |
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
| 23 | Hak vs pembayaran nyata | `periode_bagian.pembayaran`/`bagian_laba` adalah HAK per periode. Pembayaran nyata dicatat terpisah; investor memakai `pembayaran_investor` dan kuitansi otomatis. Porsi aset non-tunai pengelola dan bagian 60% pengelola punya ledger pembayaran tersendiri. Penutupan merekonsiliasi pembayaran sebelum dan sesudah tutup. | MoU 6 ayat 10–17; keputusan pengelola |
| 24 | Waktu pembayaran laba | Pengelola memilih membayar pada rekap sekitar 14 hari atau setelah panen, dari kas yang tersedia. Laba hanya dibayar setelah seluruh modal yang diakui kembali 100% dan kewajiban jatuh tempo diselesaikan. | MoU 6 ayat 11–13; keputusan pengelola |
| 25 | Sumber pembayaran | Kas/rekening dari akun terpilih atau dana pemeliharaan yang ditempatkan pada akun terpilih. Setiap pembayaran membuat mutasi keluar pada sumber tersebut dan bukti penerima. | MoU 6 ayat 14, 17; keputusan pengelola |
| 26 | Ambang status dana | Default 75% untuk siklus baru; dapat dikoreksi per siklus berdasarkan kesepakatan tertulis kerja sama terkait. Disimpan dalam basis 10.000. | Keputusan pengelola |
| 27 | Jadwal pengingat panen | Interval bawaan 5 hari, dapat diatur per siklus. Dihitung dari petikan terakhir; tidak ada pengingat sebelum petikan pertama. Badge di Catat muncul saat interval tercapai dan menunjukkan hari keterlambatan. | Keputusan pengelola, 26 Des 2026 |
| 28 | Dana antarsiklus | Dana satu siklus tidak boleh digunakan otomatis untuk siklus lain. Talangan wajib mengikuti persetujuan tertulis sesuai MoU 14. | Pilihan 1 dari pengelola |
| 29 | Cadangan setelah alokasi modal | Pengaturan per siklus. Bawaan nominal maksimal Rp1.000.000 per periode, tetap dibatasi ruang saldo. Dapat memilih persentase yang sama dengan sebelum alokasi modal. | Keputusan pengelola |
| 30 | Pemilik aset non-tunai | Tiap rincian aset dapat dicatat atas nama Pengelola atau investor sesuai persetujuan tertulis dan nilai yang disepakati. Aset atas nama investor menambah kontribusi investor pada kelompok 40%; aset tidak dihitung kembali sebagai aset Pengelola. | Keputusan pengelola |
| 31 | Siklus pada nota pembelian | Satu nota hanya untuk satu siklus. Siklus aktif menjadi pilihan awal; jika satu nota fisik mencakup lebih dari satu siklus, catat sebagai alokasi nota terpisah per siklus. | Keputusan pengelola |
| 32 | Pindah stok antarsiklus | Perpindahan memindahkan barang secara fisik saja. Biaya dan kepemilikan tetap pada siklus asal; pemakaian di siklus tujuan harus tetap terlacak ke stok dan biaya pemilik asal. | Keputusan pengelola |
| 33 | Hutang biaya aktivitas | Biaya kopi, rokok, makan, BBM, dan biaya tambahan lain yang belum dibayar wajib mencatat nama kreditur per item. Saat dicatat hanya menambah utang; pengeluaran dan pemotongan akun dicatat ketika pelunasan. | Keputusan pengelola |
| 34 | Koreksi absensi | Catatan belum dibayar dikoreksi dengan entri pembalik dan baris pengganti atomik, alasan wajib, tanpa mengubah nilai ledger asal. Catatan yang sudah dibayar tidak bisa diedit langsung karena slip dan saldo harus tetap cocok. | Keputusan pengelola |
| 35 | Rincian saldo pada transaksi | Form pembelian dan aktivitas menyediakan rincian saldo fisik akun, saldo yang dialokasikan ke siklus, cadangan, dan saldo tersedia siklus terpilih. Nilai rekening fisik tidak boleh ditampilkan seolah seluruhnya tersedia untuk satu siklus. | Keputusan pengelola |
| 36 | Tautan nota pekerja | Halaman pekerja menyediakan aksi langsung untuk menyalin tautan nota pembayaran pekerja yang sudah memiliki slip, selain membagikannya lewat aplikasi pesan. | Keputusan pengelola |
| 37 | Tanggal lengkap | Tanggal transaksi dan kejadian yang ditampilkan pada nota, PDF, Telegram, dan tautan investor/pekerja memakai hari serta tanggal Masehi WIB; tanggal pemetikan juga menampilkan kalender Hijriah Umm al-Qura. Jika kalender tidak tersedia di runtime, UI menyatakan keterbatasan, tidak menebak tanggal. | Keputusan pengelola |
| 38 | Slip upah multi-akun | Satu slip boleh dibayar dari beberapa akun dan sumber (kas tunai, transfer, serta cadangan). Jumlah setiap bagian harus sama persis dengan total slip; semua rincian dicatat atomik dan ditampilkan pada nota pekerja, Telegram, dan PDF. | Keputusan pengelola |
