# Fitur 02: Pembelian dan stok

## Tujuan
Mencatat pembelian dan menghitung stok dari pembelian dan pemakaian.

## Data
- `pembelian`: tanggal, supplier, produk, jumlah, satuan, harga_satuan, ongkir, total (otomatis), sumber_dana, bukti_ref.
- `produk`: nama, satuan_default, jenis (pupuk, kocor, semprot, lain).

## Layar
- Form beli menggunakan pengelola nota. Satu sesi dapat berisi satu atau beberapa nota.
- Setiap nota memiliki tanggal, toko, ongkir, sumber dana, dan banyak baris produk.
- Toko atau penjual online/offline wajib tercatat pada setiap barang pembelian. Pilih toko lama atau daftarkan toko baru. Koreksi stok dan entri pembalik tetap mengikuti catatan asal.
- Toko dapat dipilih dari daftar atau ditambahkan langsung tanpa meninggalkan form. Toko juga dapat dikelola terpisah tanpa pembelian.
- Produk dicari dengan satu kolom. Jika ditemukan, sistem menampilkan produk lama, satuan stok, harga terakhir, toko terakhir, dan ukuran kemasan terakhir.
- Jika tidak ditemukan, sistem menawarkan `Tambah sebagai produk baru`. Setelah disimpan, produk langsung masuk sebagai baris nota.
- Setiap baris produk berisi jumlah kemasan, isi per kemasan, satuan isi, dan harga per kemasan. Satuan stok disimpan sebagai gram, ml, atau pcs.
- Satuan kemasan pembelian (pcs, box, botol, bungkus, sak, jeriken, rol, atau pak) dipilih per baris dan disimpan di `jenis_kemasan`. Contohnya 2 box berisi 500 ml per box menghasilkan 1.000 ml stok. Data lama yang belum memiliki jenis kemasan tetap kosong.
- Pengguna dapat menambahkan banyak produk ke nota dan menekan `Tambah Nota Berikutnya` untuk nota lain tanpa menutup form.
- Setiap nota memilih satu siklus yang masih berjalan. Siklus aktif menjadi pilihan awal; barang, ongkir, admin, sumber pembayaran, cadangan, hutang, bukti, dan nomor nota tetap mengikuti siklus nota itu. Jika satu nota fisik mencakup dua siklus, catat sebagai dua alokasi nota.
- Pembayaran kas/rekening divalidasi terhadap saldo yang dialokasikan ke siklus dan akun tersebut, bukan hanya saldo fisik gabungan. Pengeluaran cadangan tetap diuji per siklus dan per lokasi akun.
- Form pembayaran menyediakan panel rincian saldo yang dapat dibuka: saldo fisik rekening, saldo yang dialokasikan ke siklus nota, cadangan, dan saldo tersedia. Label pilihan akun menyebut saldo fisik secara jelas agar tidak disalahartikan sebagai hak pakai siklus.
- Sebelum simpan, sistem menampilkan ringkasan jumlah nota, produk, ongkir, total, dan pemisahan sumber dana.
- Satu nota dapat dibayar dari beberapa akun kas atau rekening melalui pilihan pembayaran gabungan. Jumlah setiap bagian harus sama dengan total barang, ongkir, dan admin. Rincian pembayaran disimpan di `pembelian_bayar`. Dana cadangan, hutang, pengelola, dan pribadi tetap dipilih sebagai sumber tunggal.
- Daftar pembelian: kartu per entri, filter per bulan.
- Master produk dapat ada tanpa pembelian. Detail membedakan stok masuk melalui koreksi dan pembelian berharga.
- Stok yang sudah ada dapat dicatat melalui koreksi stok dengan alasan. Harga historis untuk koreksi masuk dapat dicatat terpisah sebagai informasi, tanpa menambah stok atau mutasi kas. Harga historis ini bukan pencatatan pembayaran.
- Koreksi stok tanpa harga tidak digunakan sebagai harga pembelian terakhir.
- Ongkir dan admin boleh kosong dan dianggap nol. Metode pembayaran dipilih untuk setiap nota sebelum konfirmasi.
- Subtotal barang disimpan dari jumlah dan harga kemasan agar pembulatan harga satuan dasar tidak mengubah total nota. Migrasi 0052 diperlukan untuk penyimpanan subtotal ini.
- Stok: daftar produk dengan saldo, sorot yang di bawah batas minimum.
- Laporan stok per siklus menampilkan jumlah masuk, terpakai, sisa, toko yang pernah menjadi sumber, sumber dana, dan estimasi nilai sisa berdasarkan biaya pembelian. Nilai ditandai perlu rekonsiliasi bila ada pembalik atau saldo stok tidak seimbang.

## Riwayat dan pembersihan produk uji

- Kartu nota menampilkan tanggal, nomor, toko, produk dan total. Detail menampilkan siklus, jumlah dan isi kemasan, satuan, harga, ongkir, admin, sumber dana, metode dan akun pembayaran, serta bukti.
- Riwayat dapat dicari dan difilter menurut siklus, bulan, produk, toko, sumber dana dan akun.
- Detail produk menampilkan riwayat toko dan harga, serta harga terakhir, termurah dan rata-rata untuk kemasan dengan isi dan satuan yang sama. Nota dibatalkan dikecualikan dari ringkasan harga.
- Rincian produk menghubungkan tiap pemakaian ke lot pembelian terdahulu dengan FIFO dalam siklus yang sama. Baris pemakaian memperlihatkan aktivitas/tanggal, toko, nomor nota, jumlah lot terpakai, dan biaya estimasi termasuk alokasi ongkir. Tidak mengambil lot dari siklus lain atau pembelian masa depan; stok yang tidak memiliki lot/harga ditandai belum terlacak.
- Pembatalan nota menggunakan entri pembalik. Produk uji tanpa referensi transaksi dapat dihapus permanen melalui konfirmasi. Produk bertransaksi diarsipkan setelah saldo stok semua siklus nol agar riwayat tetap tersedia.

## Laporan pembelian rinci

- Merek opsional disimpan di master produk dan dapat diisi saat pendaftaran atau melalui detail produk. Nama produk tetap unik.
- Laporan → Pembelian Produk Rinci → Buat PDF Pembelian menyediakan filter siklus, periode atau tanggal, toko, produk, merek dan sumber dana.
- PDF berisi rekap toko, produk, sumber dana, perbandingan harga kemasan sebanding, rincian nota dan bukti. Nota dibatalkan dan koreksi stok dikecualikan.
- Admin dihitung sekali per nota yang cocok dengan filter. Migrasi 0054 menambahkan merek produk.

## Aturan
- Total = jumlah × harga satuan + ongkir.
- Stok = jumlah masuk − jumlah habis (dari aplikasi dan pengeluaran stok).
- Stok tidak boleh negatif. Pemakaian yang melebihi stok ditolak.
- Sumber dana kas, aset, atau cadangan. Pembelian dari cadangan mengurangi saldo cadangan dan dicatat di `cadangan_mutasi`.
- Pembelian di luar pagu RAB perlu persetujuan tertulis investor (MoU 5). Status `belum_disetujui` sampai ada referensi persetujuan.
- Satu nota memiliki satu `kelompok_id`; baris produk dalam nota yang sama memakai `kelompok_id` yang sama.
- Toko default berlaku untuk satu nota. Opsi toko berbeda per produk hanya ditampilkan bila pengguna mengaktifkannya.
- `pengelola` dan `pribadi` tetap masuk riwayat barang, tetapi tidak masuk rekap biaya investor.
- Barang aset dicatat dalam riwayat dan laporan aset, tidak mengurangi stok persediaan habis pakai.

## Telegram
- `/beli <produk> <jumlah> <harga> | <toko>`. Sumber dana default kas.
- `/beli_nota <toko> | <produk>:<jumlah>x<isi>:<harga>, ... | <ongkir>`.

## Kriteria terima
- [ ] Total dihitung benar, termasuk ongkir.
- [ ] Stok berkurang saat aplikasi dicatat.
- [ ] Pemakaian melebihi stok ditolak.
- [ ] Pembelian dari cadangan mengurangi saldo cadangan.
