# Fitur 08: Penghentian panen, talangan, dan gagal total

## 1. Penghentian panen (MoU 8)
- Sistem memeriksa 2 kejadian petik terakhir. Baris grade dari satu tanggal digabung menjadi satu kejadian.
- Biaya panen langsung tertaut ke petikan. Biaya operasional umum dan upah yang belum dibayar masuk ke jendela sejak petikan sebelumnya.
- Pengeluaran operasional dan upah dapat ditautkan langsung ke petikan tertentu; biaya tanpa tautan tetap dihitung sebagai estimasi umum antarpetikan.
- Biaya pupuk/obat dihitung dari jumlah yang benar-benar dipakai menggunakan FIFO. Pembelian stok tidak dihitung lagi sebagai biaya pemakaian.
- Jika produk yang dipakai belum punya harga/lot yang dapat dinilai, statusnya "Pantau data biaya" dan sistem tidak menyimpulkan hasil di bawah biaya.
- Bila kedua kejadian petik terakhir masing-masing bernilai di bawah biaya yang tercatat/teralokasi, muncul status "Perlu keputusan".
- Pilihan pengelola: lanjut, atau hentikan pemupukan dan semprot.
- Keputusan dicatat di tabel `penghentian` dengan alasan.
- Buah tersisa tetap dipetik selama nilainya di atas biaya petik dan antar. Setelah itu, siklus bisa ditutup.
- Aplikasi tidak mengubah data otomatis berdasarkan status ini.

## 2. Talangan (MoU 14)
- Form: pemberi, tanggal, jumlah, tujuan, bukti persetujuan (wajib).
- Tanpa bukti persetujuan, talangan tidak bisa disimpan.
- Talangan dicatat sebagai utang usaha. Tidak berbunga. Tidak mengubah porsi.
- Pelunasan dicatat di `talangan_pelunasan` per periode. Urutan: setelah biaya dan kewajiban, sebelum pengembalian modal.
- Bila kas belum cukup, status "Belum lunas" dan sisa tampil. Tidak ada utang pribadi pengelola.

## 3. Gagal total (MoU 7 ayat 3)
- Pengelola menandai siklus gagal total dengan alasan.
- Sistem menghitung sisa kas dan stok (bernilai harga beli). Belanja sah yang belum dibayar dikurangkan lebih dulu.
- Sisa dibagi sesuai porsi. Status siklus berubah menjadi `gagal_total`.
- Pengelola tidak mengganti kerugian kecuali terbukti kecurangan, penyalahgunaan dana, atau kelalaian berat (MoU 7 ayat 2).

## 4. Pembatalan (MoU 15 ayat 7)
- Status `dibatalkan karena dana tidak cukup`.
- Sisa kas dan stok setelah belanja sah dan berbukti dikembalikan sesuai porsi.

## Kriteria terima
- [ ] Peringatan muncul setelah 2 kejadian petik berturut-turut di bawah biaya.
- [ ] Pembelian produk dari cadangan mengurangi kas/cadangan sekali; biaya pemakaian produk muncul dari aplikasi FIFO, bukan dari nilai pembelian lagi.
- [ ] Keputusan tercatat dan tidak mengubah data otomatis.
- [ ] Talangan tidak bisa disimpan tanpa bukti persetujuan.
- [ ] Gagal total menghitung sisa sesuai porsi.
