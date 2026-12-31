# Evaluasi keuangan simulasi

Rujukan utama adalah MoU Pasal 3, 5, 6, 14 dan 15 serta `docs/aturan-bisnis.md`.
Angka di aplikasi perlu dicocokkan dengan bukti penerimaan dan pembayaran.

## Perbaikan yang sudah diterapkan

- Rekap otomatis tidak memasukkan pengeluaran berstatus belum disetujui dan tidak menandainya sudah direkap.
- Pembagian laba berjalan menyertakan aset non-tunai pengelola dalam kelompok 40% berdasarkan kontribusi aktual. Pembulatan menjaga jumlah rupiah.
- Kegagalan membaca data rekap dan kontribusi dilaporkan sebelum penyimpanan rekap.
- Kueri `docs/sql/cek_keuangan_simulasi.sql` menampilkan ringkasan per siklus tanpa mengubah data. Total pembelian di sana adalah baris asal, bukan rekap bersih setelah pembatalan. Gunakan untuk pemeriksaan awal.

## Temuan rekonsiliasi sebelum pemakaian nyata

1. Cocokkan data pembatalan, utang, piutang, saldo fisik, lokasi cadangan, serta pembayaran investor dengan bukti. Kode tidak dapat memastikan saldo fisik tanpa pencatatan hasil hitung lapangan.
2. Pastikan interpretasi alokasi cadangan setelah modal kembali sesuai tiap siklus dan MoU yang berlaku. Pengaturan per siklus tersedia; nilai saldo dan batas penggunaannya tetap perlu diverifikasi terhadap kesepakatan.
3. Sebelum data nyata, rekonsiliasi setoran yang belum terhubung ke akun, mutasi cadangan tanpa lokasi, dan pembelian/biaya yang belum memiliki bukti sumber.

## Pembaruan perbaikan

- Migrasi 0058 menyediakan penyimpanan rekap terpadu dan pembayaran talangan terpadu. Rekap tidak melunasi talangan otomatis. Pelunasan dicatat di Utang & Piutang dengan akun sumber.
- Sisa hak modal dihitung dari aset non-tunai yang diakui ditambah setoran aktual, dikurangi hak modal yang telah dialokasikan. Pembayaran nyata tetap perlu dicatat terpisah.
- Cadangan setelah seluruh hak modal teralokasi memiliki pilihan nominal atau persentase per siklus. Batas saldo tetap berlaku.
- Data lama tidak diubah otomatis. Cocokkan modal non-tunai dan setoran dengan perjanjian serta bukti sebelum memperbaiki data simulasi. Lokasi mutasi cadangan lama tetap harus dilengkapi.
- Rekap periode, setoran, pelunasan piutang, pembayaran investor, pengeluaran campuran, serta kontribusi non-tunai memiliki alur transaksi database atau pemeriksaan server. Deploy dan pengujian langsung pada Supabase proyek tetap diperlukan.

## Laporan yang disarankan

- Pengelola melihat anggaran dan realisasi per siklus, rincian per petak, sumber dana dan akun, saldo cadangan, kewajiban, biaya menunggu persetujuan, serta selisih rekonsiliasi.
- Investor melihat kontribusi aktual sendiri, porsi terhadap modal aktual tercatat, progres target tunai secara terpisah, pengembalian dan laba sendiri, serta ringkasan proyek tanpa identitas investor lain.
- Bila pembiayaan berlaku untuk seluruh siklus, jelaskan bahwa jumlah petak adalah cakupan fisik proyek. Pembiayaan khusus petak memerlukan kesepakatan tertulis tentang biaya dan hasil per petak sebelum porsi diubah.
