# PRD v1.1: Aplikasi Budidaya dan Bagi Hasil Cabai Rawit Sangkuriang

Dokumen ini adalah acuan tunggal untuk pengembangan. Setiap aturan bisnis merujuk ke pasal MoU (**MoU**) atau bab proposal (**Prop**). Jika ada perbedaan, MoU yang berlaku.

Status: disetujui untuk pengerjaan MVP. Semua keputusan terbuka sudah ditutup (lihat bagian 16).

---

## 1. Tujuan dan ruang lingkup

**Tujuan**
1. Pengelola mencatat aktivitas, pembelian, pengeluaran, dan panen di lapangan dengan input cepat, termasuk tanpa sinyal.
2. Aplikasi menghitung otomatis kas, dana pemeliharaan (cadangan), pengembalian modal, dan bagi hasil per periode sesuai MoU.
3. Investor mendapat laporan rutin dan bisa melihat posisinya tanpa login.

**Di dalam MVP**
- Modal dan setoran investor, kepemilikan, dan status tahap setoran
- Pembelian, stok, pengaplikasian (pupuk, kocor, semprot), dan pengamatan tanaman
- Panen, penjualan, dan piutang
- Tenaga kerja: absensi dan upah
- Kas, dana cadangan, dan talangan
- Periode pembagian (rekap), pengembalian modal, dan bagi hasil
- Penghentian panen (MoU Pasal 8), gagal total, pembatalan siklus, dan penundaan pengembalian modal
- Tutup siklus dan dokumen resmi (kuitansi, Berita Acara Lampiran 2, laporan akhir)
- Bot Telegram: japri pengelola, grup asisten petani, dan grup bukti lapangan sesuai jenis pesan. Pengelola meneruskan laporan kepada investor.
- Tautan read-only untuk investor
- Sinkronisasi offline ke Supabase

**Di luar MVP (fase kedua)**
- Pengalihan porsi investor (MoU Pasal 9 ayat 3) dan pengalihan ke ahli waris (Pasal 9 ayat 4)
- Validasi otomatis IRAC/FRAC dan masa tunggu panen
- Katalog produk lengkap dengan bahan aktif dan nomor izin
- Foto tersimpan di aplikasi (foto hanya di Telegram)
- Integrasi cuaca otomatis
- Pajak, pembukuan umum, dan data pribadi (NIK dan rekening tidak disimpan di aplikasi)

---

## 2. Glosarium

| Istilah | Arti |
|---|---|
| Siklus | Satu periode budidaya dari semai sampai tutup siklus (±8–9 bulan, MoU Pasal 2 ayat 2) |
| Periode | Satu kali rekap pembagian, sekitar 14 hari atau saat kas surplus tersedia (MoU Pasal 6 ayat 1). Satu petikan boleh menjadi satu periode bila jadwalnya sama. |
| Petikan | Satu kali panen buah. Ditampung di periode. |
| Kebutuhan modal | Total nilai proyek: Rp12.559.000 (MoU Pasal 3) |
| Aset non-tunai | Kontribusi Pengelola berupa barang: olah lahan, mulsa, ajir, tali. Nilai Rp2.259.000. |
| Kebutuhan dana tunai | Kebutuhan modal dikurangi aset: Rp10.300.000 |
| Dana pemeliharaan (cadangan) | Saldo khusus untuk perawatan. Maksimal Rp1.000.000 (MoU Pasal 6 ayat 2) |
| Kas | Uang hasil penjualan setelah biaya panen dan distribusi |
| Porsi | Persentase kepemilikan modal tiap pihak |
| Modal proyek | Total modal semua pihak, termasuk aset |
| Modal individu | Modal satu investor atau satu pihak |
| Talangan | Pinjaman sukarela, dicatat sebagai utang usaha (MoU Pasal 14) |
| Laba bersih | Sisa kas setelah modal kembali penuh dan kewajiban dibayar |

---

## 3. Peta aturan: pasal dan fitur

| Pasal | Isi ringkas | Diterapkan di |
|---|---|---|
| MoU 2 | Objek (±1.400 tanaman, ±840 m²) dan jangka waktu siklus | Data siklus |
| MoU 3 | Modal Rp12.559.000, setoran tahap 1–3, rincian aset | Modal dan setoran (4.1) |
| MoU 4 | Dana tidak terpenuhi: ambang default 75% (Rp7.725.000) per 7 Februari 2027; dapat ditetapkan per siklus sesuai kesepakatan tertulis | Status dana (4.2) |
| MoU 5 | Pengeluaran di luar anggaran butuh persetujuan tertulis investor | Pengeluaran (4.4) |
| MoU 6 | Periode, dana pemeliharaan 70% sampai Rp1.000.000, pengembalian modal, bagi hasil 40:60 | Rekap periode (4.7) |
| MoU 7 | Risiko; gagal total: sisa kas dan stok dibagi sesuai porsi | Gagal total (4.9) |
| MoU 8 | Penghentian panen: 2 petik berturut-turut hasil di bawah biaya | Penghentian panen (4.8) |
| MoU 9 | Lapor mingguan; investor berhak catatan dan kunjungan | Laporan (4.11) |
| MoU 10 | Pengganti pengelola: Ai Fitri Nurfadilah | Akses pengganti (3) |
| MoU 11 | Laporan akhir dan sisa pupuk/obat | Tutup siklus (4.10) |
| MoU 13 | Setoran tunai dengan kuitansi atau transfer; setiap setoran dicatat dan diberi bukti | Setoran (4.1) dan kuitansi |
| MoU 14 | Talangan: persetujuan tertulis investor, utang usaha, tidak berbunga, dibayar setelah biaya dan sebelum modal | Talangan (4.9) |
| MoU 15 | Cicilan 3 tahap, porsi dari uang diterima, investor belum lunas, kekurangan, pembatalan, Berita Acara | Modal dan setoran (4.1), tutup siklus (4.10) |
| Prop 6 | Rincian pupuk, pembelian per satuan | Pembelian (4.2) |
| Prop 9 | Simulasi dan urutan pembagian | Rekap periode (4.7) |
| Prop 10 | Pengendalian resistensi (rotasi IRAC/FRAC) | Catatan manual (4.3), tanpa validasi otomatis |
| Prop 12 | Hak uang kembali investor yang tidak setuju perubahan | Penutupan dan perubahan (4.10) |
| Prop 21 D | Format kontrol pengeluaran (tanggal, barang, kategori, bukti) | Pengeluaran (4.4) |

---

## 4. Fitur dan layar

Navigasi bawah untuk pengelola: **Beranda · Catat · Modal · Periode · Cadangan · Laporan · Lainnya**.

Prinsip UI:
- Tombol besar, minimal 48 px. Teks minimal 16 px.
- Angka rupiah diformat `Rp12.559.000`. Input angka otomatis diberi titik saat diketik.
- Tanggal default hari ini (WIB). Satuan dan produk terakhir diingat.
- Setiap layar punya keadaan kosong yang jelas dan satu tombol utama.
- Hapus selalu memakai konfirmasi dan menandai data sebagai dihapus (soft delete).
- Semua kolom yang bisa dihitung ditampilkan sebagai teks abu-abu, tidak bisa diedit.

### 4.1 Modal dan setoran (MoU 3, 13, 15)

**Layar: Modal**
- Kebutuhan modal proyek (default Rp12.559.000)
- Aset Pengelola (default Rp2.259.000)
- Kebutuhan dana tunai (dihitung: kebutuhan modal − aset)
- Daftar investor dengan nama, janji setor per tahap, dan setoran yang sudah diterima
- Porsi tiap pihak

**Aturan porsi (MoU 15 ayat 3)**
- Porsi selalu dihitung dari kontribusi yang benar-benar diakui ÷ modal aktual tercatat (setoran tunai semua pihak + aset non-tunai yang diakui).
- Sebelum tanggal batas, porsi ditandai **berjalan/sementara** karena setoran berikutnya dapat mengubah proporsi. Progres pendanaan terhadap target kebutuhan tunai ditampilkan sebagai angka terpisah.
- Jika proyek berjalan dengan dana terkumpul 80% dari target, porsi para pihak dinormalisasi terhadap modal aktual tersebut. Pengembalian modal dan bagian 40% laba dibagi pro-rata menurut kontribusi aktual; laba tetap hanya dibagikan setelah seluruh modal yang diakui kembali penuh.
- Janji setor yang belum dibayar tidak punya porsi.

**Setoran**
- Field: investor, tahap (1, 2, 3), tanggal, jumlah, cara bayar (tunai atau transfer), bukti (kuitansi atau transfer).
- Setoran tidak bisa melebihi sisa kebutuhan dana tunai.
- Kuitansi dibuat otomatis sebagai PDF (MoU 13 ayat 2) dan ditandatangani manual.
- Bukti setoran yang sah hanya kuitansi yang ditandatangani Pihak Pertama atau transfer yang sudah masuk rekening usaha (MoU 15 ayat 2). Tanda tangan perjanjian bukan bukti bahwa uang sudah diterima.
- Perjanjian ditandatangani paling lambat saat setoran pertama (MoU 15 ayat 2).

**Status investor**: belum bayar, sebagian, lunas, tidak melunasi (sampai 7 Februari 2027), atau ahli waris (fase kedua).

**Jadwal default**: tahap 1 Rp2.000.000 (5 Jan 2027), tahap 2 Rp4.150.000 (20 Jan 2027), tahap 3 Rp4.150.000 (7 Feb 2027). Ini jumlah gabungan semua investor (MoU 15 ayat 1). Janji per investor dicatat di Lampiran 1 MoU.

**Pengingat**: bot mengingatkan investor yang belum lunas 3 hari sebelum tiap tanggal tahap.

### 4.2 Status dana (MoU 4)

- Dana tunai terkumpul dibandingkan dengan ambang siklus (default 75%, Rp7.725.000).
- Batas: 7 Februari 2027. Kalau belum tercapai, aplikasi menampilkan dua pilihan sesuai MoU 4 dan mencatat keputusan pengelola.
- Perubahan jadwal harus dicatat tertulis (dokumen atau tangkapan layar chat).

### 4.3 Beranda

- Kas tersedia, dana pemeliharaan, modal kembali (total proyek dan milik pengelola), petikan terakhir.
- Pengingat hari ini: kocor, semprot, setoran jatuh tempo, laporan mingguan.
- Tombol cepat: Catat semprot, Catat pembelian, Catat petikan, Catat hadir.

### 4.4 Pengeluaran (MoU 5, Prop 21 D)

**Field wajib**: tanggal, barang atau jasa, kategori (bibit, pupuk dasar, pupuk susulan, pupuk daun, obat/pestisida, tenaga kerja, lain-lain), jumlah, satuan, harga satuan, ongkir, total, sumber dana (kas, aset, atau cadangan), bukti (ID pesan Telegram).

**Di luar anggaran**: bila kategori atau jumlah melebihi pagu RAB, aplikasi meminta persetujuan tertulis investor (ID pesan Telegram atau tangkapan layar). Tanpa persetujuan, status = "belum disetujui" dan pengeluaran tidak masuk pembagian sebelum disetujui.

**Pengeluaran tanpa bukti** diberi tanda kuning. Tidak diblokir.

### 4.5 Pembelian dan stok (Prop 6, MoU 11 ayat 2)

- Pembelian: tanggal, toko, produk, rincian kemasan, jumlah, satuan stok, harga, ongkir, total, sumber dana.
- Input pembelian menggunakan pengelola nota: satu sesi dapat mencatat beberapa nota dan setiap nota dapat berisi banyak produk.
- Toko dipilih pada tingkat nota secara default; pengguna dapat mengaktifkan toko berbeda per produk bila diperlukan.
- Produk dicari dari master. Jika nama yang diketik tidak ditemukan, sistem menawarkan pendaftaran produk baru dan setelah disimpan langsung memasukkannya ke item nota.
- Satu nota boleh berisi banyak produk. Toko dipilih pada setiap item produk, sehingga produk dalam satu nota boleh berasal dari toko berbeda.
- Toko lama dipilih dari master atau pengguna dapat menambah toko baru tanpa keluar dari form pembelian.
- Satuan stok distandarkan menjadi `gram`, `ml`, atau `pcs`; ukuran pembelian tetap menyimpan jumlah kemasan dan isi per kemasan.
- Sistem menampilkan saran harga, ukuran kemasan, dan toko terakhir, tetapi pengguna tetap dapat mengubahnya.
- Riwayat pembelian dapat dicari berdasarkan nama produk, toko, tanggal, kemasan, harga per gram/ml, dan sumber dana.
- `sumber_dana` mendukung `kas`, `aset`, `cadangan`, `hutang`, `pengelola`, dan `pribadi`.
- Pembelian dari `pengelola` atau `pribadi` tetap disimpan di riwayat barang, tetapi tidak masuk rekap biaya investor.
- Barang diklasifikasikan sebagai kelompok `persediaan`, `aset`, `jasa`, atau `lainnya`.
- Kategori barang meliputi bibit/benih, pupuk, ZPT, pestisida, insektisida, fungisida, herbisida, bakterisida, nematisida, perekat/perata, media tanam, pembenah tanah, mulsa/terpal, irigasi/kocor, alat pertanian, wadah/kemasan, suku cadang, bahan bakar, dan lainnya.
- Stok bertambah dari pembelian dan berkurang dari pengaplikasian dan pemakaian.
- Stok bisa bernilai negatif? Tidak. Pemakaian yang melebihi stok ditolak dengan peringatan.

**Sisa pupuk, obat, dan aset di akhir siklus (kesepakatan baru — revisi MoU/proposal)**
- Estimasi nilai sisa disusutkan 20% — dihitung 80% dari estimasi.
- Alternatif: dijual ke Pengelola dengan harga negosiasi (boleh dipotong lebih rendah).
- Nilai masuk kas akhir → menutup sisa modal investor dulu → sisanya menjadi laba.
- Laba dari nilai stok hanya terbagi 60/40 bila modal sudah kembali penuh.
- Bila disepakati tertulis, sisa stok dapat dipakai di siklus berikutnya.

### 4.6 Aktivitas lapangan (Prop 6, G)

Jenis: pupuk dasar, pupuk susulan, kocor, semprot.

**Field**: tanggal, petak, jenis, produk (dari daftar pembelian), dosis per aplikasi, volume air, jumlah habis dipakai, operator, cuaca (cerah, mendung, hujan, angin kencang), suhu opsional, catatan.

**Input cepat**: tanggal hari ini, produk terakhir, dosis terakhir, cuaca terakhir.

**Di Telegram**: `/semprot <produk> <dosis>` dengan default lainnya.

Tidak ada validasi IRAC/FRAC atau masa tunggu otomatis (keputusan). Pengelola mengecek sendiri.

**Pengamatan tanaman (J)**: pertumbuhan, hama, penyakit, tingkat serangan (ringan, sedang, berat), tindakan, dan foto lewat Telegram.

### 4.7 Periode dan pengembalian modal (MoU 6, Prop 9)

Satu periode dicatat sebagai satu rekap. Urutan perhitungan per periode:

1. **Kas tersedia** = omzet − biaya panen dan distribusi (MoU 6 ayat 1). Biaya yang belum dibayar dicatat sebagai kewajiban dan dikurangkan.
2. **Dana pemeliharaan masuk** = 70% dari kas tersedia, sampai saldo mencapai Rp1.000.000 (MoU 6 ayat 2). Setelah modal kembali penuh, pengisian dilakukan ulang sampai batas yang sama bila dana dipakai.
3. **Pengurangan atau penundaan (MoU 6 ayat 3)**: pengelola boleh menunda pengembalian modal bila kebutuhan perawatan mendesak. Aplikasi meminta alasan, bukti, dan hitungan tertulis. Tanpa kas surplus, tidak ada pembayaran.
4. **Pengembalian modal** = kas tersedia − dana pemeliharaan masuk (30% dan kelebihan 70%). Dibagi sesuai porsi.
5. **Modal individu** = pengembalian modal × porsi pihak.
6. **Sisa modal** = modal proyek − akumulasi pengembalian.
7. Setelah modal kembali penuh, sisa kas menjadi laba bersih untuk dibagi (lihat 4.10).

Hak pada rekap periode bukan bukti pembayaran. Pengelola dapat membayar pengembalian modal dan bagian laba setiap sekitar 14 hari atau setelah panen, sesuai ketersediaan kas dan keputusan pengelola. Laba hanya dapat dibayar setelah seluruh modal yang diakui kembali 100% serta kewajiban jatuh tempo diselesaikan. Setiap pembayaran harus dicatat sebagai transaksi uang keluar dari akun sumber atau dana pemeliharaan; kuitansi investor dan bukti pembayaran pengelola dibuat dari transaksi riil.

Setiap periode mencatat: modal awal, pembayaran, akumulasi, dan sisa modal masing-masing pihak (MoU 6 ayat 6).

**Dasar porsi**: lihat 4.1. Sebelum 7 Februari 2027, porsi sementara. Setelah itu, porsi final.

**Tampilan**: tiap periode menampilkan kas, dana pemeliharaan masuk (rupiah dan persen dari omzet), pengeluaran dana pemeliharaan, pengembalian modal, dan bagian tiap pihak.

### 4.8 Panen, penjualan, dan penghentian panen (MoU 8, Prop 9)

**Petikan**: tanggal, kg, grade, harga per kg, pembeli, bukti, omzet (otomatis).

**Penjualan**: jika dibayar nanti, dicatat sebagai piutang. Pembayaran piutang dicatat terpisah.

**Penghentian panen (MoU 8)**
- Aplikasi menghitung nilai hasil per petikan (omzet) dan membandingkannya dengan biaya panen dan perawatan.
- Biaya panen langsung ditautkan ke catatan petikan. Biaya produk dihitung dari pemakaian aktual FIFO; pembelian tetap menjadi persediaan dan arus uang, bukan biaya pemakaian kedua.
- Biaya umum antarpetikan dialokasikan ke jendela sejak petikan sebelumnya. Bila biaya stok tidak diketahui, tampilkan status pantau dan jangan menyimpulkan hasil bersih.
- Jika 2 petik berturut-turut hasilnya di bawah biaya, aplikasi menampilkan status "perlu keputusan penghentian" dan pilihan: hentikan pemupukan dan semprot.
- Keputusan tetap di pengelola dan dicatat.
- Buah tersisa tetap dipetik selama nilainya di atas biaya petik dan antar (MoU 8 ayat 2). Setelah itu, siklus ditutup.

### 4.9 Gagal total, talangan, dan penundaan (MoU 7, 14, 6)

**Gagal total (MoU 7 ayat 3)**
- Pengelola menandai siklus "gagal total" dengan alasan.
- Sisa kas dan stok dihitung otomatis dan dibagi sesuai porsi. Kewajiban dan belanja sah yang belum dibayar dikurangkan lebih dulu.

**Talangan (MoU 14)**
- Field: pemberi (Pengelola atau pihak lain), tanggal, jumlah, tujuan, bukti.
- Wajib ada persetujuan tertulis investor (ID pesan Telegram atau tangkapan layar). Tanpa persetujuan, talangan tidak bisa disimpan.
- Dicatat sebagai utang usaha. Tidak berbunga, tidak mengubah porsi.
- Pelunasan: setelah biaya panen dan kewajiban jatuh tempo, sebelum pengembalian modal (MoU 14 ayat 3).
- Kalau kas belum cukup, pembayaran ditunda dan tidak menjadi utang pribadi Pengelola (MoU 14 ayat 4).

**Penundaan pengembalian (MoU 6 ayat 3)**: bagian 4.7 langkah 3.

### 4.10 Tutup siklus dan penutupan (MoU 11, 15, Prop 12)

**Urutan tutup siklus (wizard)**
1. Pastikan semua petikan dan pengeluaran sudah dicatat. Aplikasi menampilkan daftar yang belum lengkap.
2. Sisa pupuk dan obat: tentukan dibeli Pengelola atau dipakai siklus berikutnya (4.5).
3. Hitung kas akhir dan saldo dana pemeliharaan.
4. **Sisa dana pemeliharaan dipakai dulu untuk pengembalian modal** (Prop Bab 9). Setelah itu, sisa modal dicek.
5. Bila modal kembali penuh dan kewajiban sudah diselesaikan, sisa kas menjadi laba bersih.
6. **Laba bersih dapat dibayar berkala setiap sekitar 14 hari atau setelah panen, sesuai keputusan Pengelola, dengan 40% untuk kelompok pemilik modal sesuai porsi dan 60% untuk Pengelola** (MoU 6 ayat 4, 11–12).
7. Aset non-tunai yang disepakati atas nama investor menambah kontribusi dan porsi investor itu dalam 40%; aset atas nama Pengelola dihitung sebagai bobot Pengelola dalam kelompok 40%. Setiap rincian aset hanya dihitung sekali.
8. Tampilkan hak, pembayaran riil, sisa hak, sumber akun, cadangan, dan kuitansi per penerima. Pada penutupan, rekonsiliasikan seluruh periode dan pembayaran. Setelah dikunci, data siklus tidak bisa diubah. Koreksi dicatat sebagai entri pembalik.

**Laporan akhir (MoU 11 ayat 1)**: omzet, biaya, kas, kewajiban, stok, modal kembali, dan pembagian. Dibuat sebagai PDF.

**Berita Acara Penetapan Modal dan Porsi (MoU 15 ayat 8, Lampiran 2)**: dibuat otomatis sebelum 10 Februari 2027. Ditandatangani Pengelola dan semua investor. Bila ada yang tidak menandatangani, porsi tetap dihitung dari bukti setoran.

**Pembatalan siklus (MoU 15 ayat 7)**: status "dibatalkan karena dana tidak cukup". Sisa kas dan stok setelah belanja sah dan berbukti dibagi sesuai porsi. Pengelola tidak mengganti belanja dari uang pribadi, kecuali terbukti curang atau menyalahgunakan dana.

**Investor tidak melunasi (MoU 15 ayat 4)**: setelah 7 Februari 2027, porsinya ditetapkan sebesar uang yang sudah disetor. Uang tersebut tetap menjadi modal sampai penutupan siklus dan tidak bisa ditarik.

**Kekurangan (MoU 15 ayat 5)**: kekurangan boleh diisi investor lain atau investor baru dengan persetujuan tertulis Pengelola. Investor baru wajib menandatangani perjanjian. Setoran setelah 7 Februari 2027 hanya diterima bila disetujui tertulis.

**Hak uang kembali (Prop Bab 12)**: investor yang tidak setuju perubahan menerima uangnya kembali, kecuali investor yang tidak melunasi (MoU 15 ayat 4).

**Perubahan perjanjian (MoU 12 ayat 2)**: hanya sah bila tertulis dan ditandatangani. Aplikasi menandai perubahan yang butuh dokumen tertulis.

**Perselisihan (MoU 12 ayat 1)**: tidak ada fitur khusus. Semua catatan dan bukti bisa diekspor sebagai arsip.

### 4.11 Laporan investor (MoU 9 ayat 1, 2; Prop 8)

**Laporan rutin**: setiap Senin pukul 19.00 WIB lewat grup Telegram. Isi:
- Aktivitas pekan ini (pemupukan, kocor, semprot, pengamatan)
- Pembelian pekan ini
- Pengeluaran dan dana pemeliharaan pekan ini
- Petikan dan omzet pekan ini
- Kas, dana pemeliharaan, dan modal kembali sampai saat ini
- Posisi investor (hanya untuk investor yang bersangkutan, lihat 4.12)

**Laporan per kejadian**: saat ada petikan, pengeluaran di luar anggaran, pengeluaran dana pemeliharaan besar, talangan, dan tutup siklus.

**Tautan read-only**: halaman web yang menampilkan data yang sama, tanpa login. Setiap investor mendapat token pribadi yang bisa dicabut.

**Laporan lengkap (PNG, PDF, CSV)**: pembelian, pengelolaan investor, aktivitas lapangan, panen, keuangan dan cadangan, pengembalian modal dan bagi hasil, tenaga kerja.

### 4.12 Privasi investor

- Investor melihat setoran dan porsinya sendiri.
- Investor lain hanya terlihat sebagai total atau tanpa nama.
- Pengelola dan pengganti melihat semua.
- NIK dan rekening tidak disimpan di aplikasi.

### 4.13 Tenaga kerja (Prop 8, MoU 9 ayat 1)

- Pekerja: nama (boleh kosong, diisi "Pekerja 1", dst.), status (harian atau borongan).
- Absensi harian: tanggal, pekerja, kegiatan, jumlah hari atau jam.
- Upah default Rp55.000 per hari (Prop 8). Bisa diubah per entri.
- Pembayaran upah dicatat sebagai pengeluaran kategori tenaga kerja.

### 4.14 Dana cadangan (buku terpisah)

Ledger cadangan terpisah dari kas utama. Setiap baris: tanggal, periode, jenis (masuk atau keluar), jumlah, saldo sesudahnya, keterangan, dan referensi ke pengeluaran.

- **Masuk**: otomatis dari rekap periode (4.7 langkah 2).
- **Keluar**: pengeluaran dana pemeliharaan. Field: tanggal, periode, jumlah, untuk apa (pupuk, obat, upah, dan lain-lain), bukti.
- Pengeluaran melebihi saldo ditolak dengan peringatan.
- Kartu periode menampilkan keluar dan masuk cadangan di periode itu.

### 4.15 Lainnya

- Pengaturan: persentase dana pemeliharaan (default 70%), batas dana pemeliharaan (default Rp1.000.000), pembagian laba (40% dan 60%, sesuai MoU).
- Pengguna dan peran: lihat bagian 5.
- Ekspor: CSV per tabel, PNG riwayat periode, PDF laporan akhir.
- Backup: ekspor CSV lengkap, dan pengingat backup mingguan.
- Log aktivitas (audit).

---

## 5. Peran dan akses

| Peran | Login | Bisa | Tidak bisa |
|---|---|---|---|
| Pengelola | Ya (email dan kata sandi) | Semua | Mengubah data yang sudah dikunci tanpa koreksi |
| Pengganti | Ya | Sama dengan pengelola, aktif setelah Pengelola menonaktifkan akun atau mengaktifkan mode pengganti (MoU 10) | Menghapus log |
| Karyawan | Ya | Catat aktivitas, absensi, pengamatan | Lihat keuangan, pembagian, dan cadangan |
| Investor | Tidak. Token pribadi. | Lihat porsi sendiri dan laporan ringkas | Mengubah apa pun |
| Bot Telegram | Chat ID terdaftar | Sesuai peran chat ID | Perintah dari chat ID tidak terdaftar |

Pengalihan peran ke pengganti dilakukan manual oleh pengelola dan tercatat di log.

---

## 6. Arsitektur dan teknologi

```
[Expo (React Native) + SQLite lokal] ⇄ sinkron saat online ⇄ [Supabase: Postgres, Auth, RLS, Edge Functions]
                                                                 ⇅
                                                     [Bot Telegram: Edge Function (webhook)]
                                                                 ⇅
                                              [Grup Telegram investor] + [Halaman read-only dengan token]
```

- **Aplikasi**: Expo, expo-sqlite, drizzle-orm. Build APK lewat EAS.
- **Backend**: Supabase. Auth untuk pengelola, RLS per peran, Edge Function untuk webhook bot dan laporan terjadwal.
- **Bot**: grammY, dijalankan sebagai Supabase Edge Function.
- **Keep-alive**: ping terjadwal tiap 3 hari lewat GitHub Actions. Cadangan jika proyek tidak dipakai.
- **Foto dan bukti**: dikirim ke Telegram. Supabase menyimpan ID pesan saja.
- **Waktu**: semua disimpan dalam UTC, ditampilkan WIB.
- **Paket**: gratis dulu. Kalau melewati batas, pindah ke paket berbayar, bukan membuat akun baru.

**Struktur repo**

```
cabai-app/
├─ apps/
│  ├─ mobile/            Expo: layar per modul (4.1–4.15)
│  └─ functions/         Edge Function: bot, laporan terjadwal, ping
├─ packages/
│  └─ core/              rumus MoU, cadangan, bagi hasil, tests
├─ supabase/
│  ├─ migrations/        skema dan RLS
│  └─ seed/              data awal siklus
└─ docs/                 PRD dan aturan bisnis
```

`packages/core` adalah satu-satunya tempat rumus. Aplikasi, bot, dan laporan memanggil fungsi yang sama.

---

## 7. Model data

Semua tabel punya: `id` (UUID), `created_at`, `created_by`, `updated_at`, `deleted_at` (soft delete), dan `siklus_id` bila relevan.

Tipe uang: integer dalam rupiah (tanpa desimal). Persen: integer dalam basis 10.000 (contoh 70% = 7000), atau numeric(7,4).

### 7.1 Tabel inti

**siklus**
- nama, tanggal_mulai, tanggal_target_selesai (diisi pengelola), status (`berjalan`, `gagal_total`, `dibatalkan`, `ditutup`)
- kebutuhan_modal (12559000), aset_nilai (2259000), kebutuhan_tunai (dihitung)
- pct_cadangan (7000), batas_cadangan (1000000), pembagian_pemilik (4000), pembagian_pengelola (6000)
- tanggal_batas_setoran (2027-02-07), tanggal_batas_penetapan (2027-02-10)
- ditutup_at, ditutup_oleh

**investor**
- siklus_id, nama, status (`aktif`, `ahli_waris`, `tidak_melunasi`), token_read (hash), token_dicabut_at
- catatan (tanpa NIK dan rekening)

**janji_setor**
- investor_id, tahap (1–3), jumlah_janji, tanggal_jatuh_tempo

**setoran**
- investor_id, tahap, tanggal, jumlah, cara_bayar (`tunai`, `transfer`), bukti_ref (ID pesan Telegram), kuitansi_no
- Constraint: jumlah > 0. Total setoran per siklus ≤ kebutuhan_tunai.

**pengaturan_dana**
- ambang status dana per siklus (default 75%, 7500 basis 10.000) dan tanggal 2027-02-07, jadwal tahap default

### 7.2 Operasional

**pembelian**
- tanggal, toko_id, supplier_legacy, produk_id, jumlah_kemasan, isi_per_kemasan, satuan_isi, total_isi, jumlah, satuan, harga_per_kemasan, harga_per_satuan_dasar, harga_satuan_legacy, ongkir, total (dihitung), sumber_dana (`kas`, `aset`, `cadangan`, `hutang`, `pengelola`, `pribadi`), bukti_ref

**produk** (master operasional, bukan katalog lengkap)
- nama, kategori, kelompok_barang (`persediaan`, `aset`, `jasa`, `lainnya`), satuan_stok (`gram`, `ml`, `pcs`), satuan_default, jenis pemakaian (`pupuk`, `kocor`, `semprot`, `lain`), unsur_hara, bahan_aktif, stok_min

**toko**
- nama, keterangan, deleted_at
- Satu produk tidak terikat permanen ke satu toko. Hubungan produk-toko dicatat pada setiap transaksi pembelian untuk menjaga riwayat harga.

**stok**
- produk_id, saldo (dihitung dari pembelian dan pemakaian). Tidak disimpan sebagai angka tetap, dihitung dari transaksi.

**aplikasi**
- tanggal, jenis (`pupuk_dasar`, `pupuk_susulan`, `kocor`, `semprot`), petak, produk_id, dosis, satuan_dosis, volume_air_liter, jumlah_habis, operator_id, cuaca, suhu, catatan, bukti_ref
- Constraint: jumlah_habis ≤ stok saat itu.

**pengamatan**
- tanggal, petak, jenis (`pertumbuhan`, `hama`, `penyakit`), tingkat (`ringan`, `sedang`, `berat`), tindakan, bukti_ref

**petak** (opsional, sederhana)
- nama (contoh "Petak 1"), luas_m2

**petikan**
- tanggal, kg, grade, harga_per_kg, omzet (dihitung), pembeli, bukti_ref
- periode_id (diisi saat rekap)

**penjualan_piutang**
- petikan_id (opsional), pembeli, jumlah, jatuh_tempo, status (`belum`, `lunas`), tanggal_bayar

**pekerja**
- nama (boleh kosong), status (`harian`, `borongan`), upah_default (55000)

**absensi**
- pekerja_id, tanggal, kegiatan, jumlah_hari (boleh 0,5), upah, status_bayar

**pengeluaran**
- tanggal, kategori (`bibit`, `pupuk_dasar`, `pupuk_susulan`, `pupuk_daun`, `obat`, `tenaga_kerja`, `lain`), barang_jasa, jumlah, satuan, harga_satuan, ongkir, total, sumber_dana (`kas`, `aset`, `cadangan`), status_anggaran (`dalam_pagu`, `disetujui`, `belum_disetujui`), persetujuan_ref, bukti_ref, periode_id

**cadangan_mutasi**
- tanggal, periode_id, jenis (`masuk`, `keluar`), jumlah, saldo_sesudah, pengeluaran_id (untuk keluar), keterangan

**talangan**
- pemberi, tanggal, jumlah, tujuan, persetujuan_ref (wajib), status (`belum_lunas`, `lunas`), tanggal_lunas

**periode** (rekap)
- siklus_id, nomor (urut), tanggal, kas_tersedia, cadangan_masuk, pengeluaran_cadangan, pengembalian_modal, laba_bersih_periode, sisa_modal, status (`draft`, `dikunci`), alasan_tunda, bukti_tunda_ref

**periode_bagian**
- periode_id, pihak (`pengelola`, `aset`, `investor:<id>`), modal_awal, pembayaran, akumulasi, sisa_modal, bagian_laba

**penghentian**
- siklus_id, tanggal, keputusan (`lanjut`, `hentikan`), alasan, dibuat_oleh

**gagal_total_catatan**
- siklus_id, tanggal, alasan, sisa_kas, sisa_stok_nilai

**talangan_pelunasan**
- talangan_id, periode_id, jumlah

### 7.3 Sistem

**pengguna**
- auth_id, nama, peran (`pengelola`, `pengganti`, `karyawan`), aktif

**chat_telegram**
- chat_id, nama, peran (`pengelola`, `karyawan`, `investor`), investor_id (bila investor)

**audit_log**
- tabel, record_id, aksi (`create`, `update`, `soft_delete`, `kunci`, `ganti_peran`), sebelum (JSON), sesudah (JSON), oleh, waktu

**outbox** (hanya di HP)
- id, tabel, record_id, aksi, payload, status (`menunggu`, `terkirim`, `gagal`), percobaan

### 7.4 Aturan integritas

- Ledger (pembelian, aplikasi, petikan, pengeluaran, cadangan_mutasi, setoran, talangan): hanya insert. Koreksi dengan entri pembalik yang merujuk ke entri asal.
- Data master (produk, pekerja, petak, investor): update dengan audit log.
- Siklus yang sudah `ditutup` tidak bisa diubah di level database (trigger atau RLS).
- Hapus = soft delete. Data yang dihapus tidak ikut hitungan.

---

## 8. Sinkronisasi offline

1. Semua penulisan masuk tabel SQLite dan outbox dalam satu transaksi.
2. Saat online, outbox dikirim ke Supabase berurutan per waktu.
3. Ledger hanya ditambahkan. Duplikat dicegah lewat UUID dari HP.
4. Data master: last-write-wins berdasarkan `updated_at`, dan perubahan tercatat di audit_log. Pengelola bisa meninjau.
5. Data dari bot dan server ditarik ke HP saat sinkron (pull by `updated_at`).
6. Siklus yang sudah ditutup di server tidak bisa diubah dari HP. Perubahan ditolak dan ditampilkan.
7. Kalau HP hilang sebelum sinkron, data hilang. Pengelola diminta sinkron minimal sekali sehari, dan ada tombol ekspor manual.

Indikator di aplikasi: "tersinkron", "menunggu N data", atau "gagal, tekan untuk coba lagi".

---

## 9. Bot Telegram

**Otorisasi**: hanya chat ID di `chat_telegram` yang diproses. Selain itu, bot diam.

**Perintah**
| Perintah | Fungsi |
|---|---|
| `/semprot <produk> <dosis>` | Catat semprot. Tanggal dan petak default. |
| `/kocor <produk> <dosis>` | Catat kocor. |
| `/beli <produk> <jumlah> <harga>` | Catat pembelian. |
| `/panen <kg> <harga>` | Catat petikan. |
| `/hadir <nama> [hari]` | Catat absensi. |
| `/keluar <jumlah> <untuk apa>` | Catat pengeluaran cadangan. |
| `/saldo` | Kas dan saldo cadangan. |
| `/status` | Modal kembali, sisa modal, dan tanggal setoran berikutnya. |
| `/laporan` | Ringkasan terbaru. |

**Foto dan bukti**: foto yang dikirim setelah perintah dikaitkan ke entri itu. Bot membalas dengan ID bukti.

**Balasan bot**: singkat. Contoh: "Tercatat: semprot Abacel 2 ml/l, petak 1. Stok tersisa 250 ml."

**Laporan terjadwal**: Senin pukul 19.00 WIB ke grup investor, dan saat ada kejadian penting (4.11).

---

## 10. Laporan dan dokumen

| Dokumen | Isi | Format | Pasal |
|---|---|---|---|
| Laporan mingguan | Aktivitas, pembelian, pengeluaran, petikan, posisi | Teks dan PNG | MoU 9 ayat 1 |
| Riwayat periode | Tabel periode dengan modal kembali dan laba | PNG, CSV | MoU 6 ayat 6 |
| Kuitansi setoran | Nomor, tanggal, nama, jumlah, tanda tangan | PDF | MoU 13 ayat 2 |
| Berita Acara Penetapan Modal dan Porsi | Lampiran 2 | PDF | MoU 15 ayat 8 |
| Laporan akhir siklus | Omzet, biaya, kas, kewajiban, stok, modal kembali, pembagian | PDF | MoU 11 ayat 1 |
| Ekspor data | Semua tabel | CSV (pemisah titik koma) | Prop 12 (arsip) |

---

## 11. Rumus (sumber tunggal di `packages/core`)

```
kas_tersedia        = max(0, omzet − biaya_panen_distribusi − kewajiban_jatuh_tempo)
cadangan_masuk      = min(pct_cadangan × kas_tersedia, batas − saldo_cadangan)
                      (setelah modal kembali penuh: sama, sampai batas)
cadangan_keluar     = min(jumlah_pengeluaran, saldo_cadangan)
pengembalian_modal  = min(kas_tersedia − cadangan_masuk, sisa_modal)     [dikurangi penundaan]
laba_periode        = (kas_tersedia − cadangan_masuk) − pengembalian_modal

porsi_pihak        = kontribusi_diakui_pihak ÷ modal_aktual_tercatat
                     (sebelum tanggal batas: ditandai sementara; progres target ditampilkan terpisah)
modal_individu     = pengembalian_modal × porsi_pihak

akhir_siklus:
  cadangan_untuk_modal = min(saldo_cadangan, sisa_modal)
  laba_bersih          = laba_periode_total + (saldo_cadangan − cadangan_untuk_modal)
                         (hanya bila sisa_modal = 0)
  pengelola            = 60% × laba_bersih
  pemilik_modal        = 40% × laba_bersih, dibagi sesuai porsi
```

---

## 12. Kriteria terima per modul

**Modal dan setoran**
- [ ] Kebutuhan dana tunai dan sisa tampil benar sesuai input.
- [ ] Setoran di atas sisa kebutuhan ditolak.
- [ ] Porsi sementara sebelum 7 Februari 2027 dan porsi final sesudahnya.
- [ ] Kuitansi PDF terbentuk dengan nomor urut.

**Pengeluaran dan pembelian**
- [ ] Pengeluaran di luar pagu tidak masuk pembagian sebelum disetujui.
- [ ] Stok tidak bisa negatif.

**Cadangan**
- [ ] Masuk 70% dari kas sampai batas 1.000.000, lalu berhenti.
- [ ] Setelah dipakai, pengisian ulang sesuai persen.
- [ ] Pengeluaran melebihi saldo ditolak.

**Periode dan pembagian**
- [ ] Hasil rekap cocok dengan contoh perhitungan (bagian 13).
- [ ] Sisa modal per pihak dicatat tiap periode.
- [ ] Laba hanya muncul setelah modal kembali penuh.
- [ ] Sisa cadangan dipakai untuk modal sebelum menjadi laba.

**Penghentian panen**
- [ ] Peringatan muncul setelah 2 petik berturut-turut di bawah biaya.
- [ ] Keputusan tercatat dan tidak otomatis mengubah data.

**Talangan**
- [ ] Tidak bisa disimpan tanpa persetujuan.
- [ ] Pelunasan dilakukan setelah biaya dan sebelum modal.

**Tutup siklus**
- [ ] Wizard menampilkan daftar belum lengkap.
- [ ] Setelah dikunci, perubahan ditolak.
- [ ] Berita Acara dan laporan akhir terbentuk.

**Sinkronisasi dan offline**
- [ ] Data tersimpan saat tidak ada sinyal.
- [ ] Data terkirim berurutan saat online, tanpa duplikat.
- [ ] Ledger tidak pernah ditimpa.

**Bot dan laporan**
- [ ] Chat ID tidak terdaftar tidak dibalas.
- [ ] Perintah utama menulis data dan membalas dengan benar.
- [ ] Laporan Senin 19.00 WIB terkirim.

**Investor**
- [ ] Token read-only berfungsi tanpa login.
- [ ] Investor hanya melihat porsinya sendiri.
- [ ] Token yang dicabut tidak bisa dipakai.

---

## 13. Contoh uji (untuk tes otomatis)

Dengan kebutuhan modal Rp12.559.000, aset Rp2.259.000, setoran Rp1.000.000, dan pct_cadangan 70%:

| Petik | Omzet | Biaya | Kas | Masuk cadangan | Pengembalian modal | Keterangan |
|---|---|---|---|---|---|---|
| 1 | 600.000 | 300.000 | 300.000 | 210.000 | 90.000 | Cocok dengan proposal |
| 2 | 1.200.000 | 400.000 | 800.000 | 560.000 | 240.000 | Cocok dengan proposal. Saldo cadangan 770.000 |
| 3 | 2.400.000 | 585.000 | 1.815.000 | 230.000 | 1.585.000 | Masuk dibatasi sisa batas (1.000.000 − 770.000) |

Sisa modal setelah petik 3: 12.559.000 − (90.000 + 240.000 + 1.585.000) = 10.644.000.

Catatan: skenario dengan pengeluaran cadangan Rp300.000 setelah petik 2 (masuk petik 3 menjadi 530.000, pengembalian 1.285.000) ada di `tests/fixtures/contoh-uji.json`, kasus B.

Uji tambahan:
- Porsi investor Rp1.000.000 = 7,96%. Bagian laba 40% × 7,96% = 3,18%.
- Pengeluaran cadangan Rp300.000 setelah petik 2: saldo berkurang, dan petik 3 mengisi kembali sampai 1.000.000 (kasus B).

---

## 14. Urutan pengerjaan

**Tahap 1: fondasi (hari 1–3)**
1. Skema Supabase dan RLS
2. `packages/core`: rumus dan tests (bagian 11 dan 13)
3. Auth pengelola dan daftar pengguna

**Tahap 2: aplikasi inti (hari 4–8)**
4. Modal dan setoran, kuitansi PDF
5. Pembelian, stok, pengeluaran
6. Aktivitas lapangan dan pengamatan
7. Petikan dan penjualan
8. Cadangan dan periode (rekap, pengembalian modal, laba)

**Tahap 3: sinkron dan bot (hari 9–12)**
9. Outbox dan sinkronisasi SQLite
10. Bot Telegram (perintah utama)
11. Laporan terjadwal dan per kejadian

**Tahap 4: penutupan dan investor (hari 13–15)**
12. Tutup siklus, penghentian panen, talangan, gagal total, pembatalan
13. Berita Acara dan laporan akhir
14. Tautan read-only investor

**Tahap 5: uji dan rilis**
15. Uji lapangan dengan data nyata di satu siklus
16. Build APK dan dokumentasi pengguna

Estimasi realistis: 2–3 minggu untuk MVP lengkap.

---

## 15. Di luar cakupan dan fase kedua

- Pengalihan porsi (MoU 9 ayat 3) dan ahli waris (MoU 9 ayat 4)
- Validasi IRAC/FRAC dan masa tunggu otomatis
- Katalog produk lengkap dengan bahan aktif dan nomor izin
- Foto tersimpan di aplikasi
- Integrasi cuaca otomatis
- Pajak dan pembukuan umum

---

## 16. Keputusan yang sudah ditutup

| No | Topik | Keputusan | Rujukan |
|---|---|---|---|
| 1 | Periode | Satu rekap = satu periode, sekitar 14 hari atau saat kas surplus | MoU 6 ayat 1 |
| 2 | Dasar porsi | Kontribusi aktual ÷ modal aktual tercatat pada semua tanggal; sebelum tanggal batas ditandai sementara. Target pendanaan dihitung terpisah. | MoU 4 ayat 4, MoU 15 ayat 3; keputusan pengelola |
| 3 | Sisa pupuk, obat, dan aset | Estimasi disusutkan 20% (hitung 80%), atau jual ke Pengelola harga negosiasi; nilai masuk kas akhir → tutup modal → sisa jadi laba 60/40 | Kesepakatan baru (revisi MoU/proposal) |
| 4 | Talangan | Wajib persetujuan tertulis investor | MoU 14 |
| 5 | Penghentian panen | Peringatan otomatis, keputusan di Pengelola | MoU 8 |
| 6 | Gagal total dan pembatalan | Status khusus, sisa dibagi sesuai porsi | MoU 7 ayat 3, MoU 15 ayat 7 |
| 7 | Dokumen resmi | Kuitansi dan Berita Acara dibuat otomatis, ditandatangani manual | MoU 13, 15 ayat 8 |
| 8 | Pengganti | Aktif manual oleh pengelola, tercatat di log | MoU 10 |
| 9 | Fase kedua | Pengalihan porsi dan ahli waris | MoU 9 ayat 3–4 |
| 10 | Penundaan pengembalian | Boleh, dengan alasan dan bukti tertulis | MoU 6 ayat 3 |
| 11 | Sisa dana pemeliharaan saat tutup siklus | Dipakai dulu untuk modal, sisa menjadi laba | Prop Bab 9 |
| 12 | Dana pemeliharaan setelah modal kembali | Isi sampai Rp1.000.000 per periode, sesuai pemakaian | MoU 6 ayat 2 |
| 13 | Laporan investor | Mingguan Senin 19.00 WIB, dan per kejadian | Keputusan pengelola |
| 14 | Privasi investor | Hanya porsi sendiri, lainnya total | Keputusan pengelola |
| 15 | Infrastruktur | Supabase, bot di Edge Function, keep-alive 3 hari | Keputusan pengelola |

---

## 17. Catatan koreksi dari versi sebelumnya

- Rujukan gagal panen dan talangan di versi sebelumnya salah. Yang benar: MoU 7, 8, dan 14.
- Porsi memakai modal aktual tercatat; total target hanya menjadi ukuran progres pendanaan (MoU 4 ayat 4, MoU 15 ayat 3).
- Sisa dana pemeliharaan saat tutup siklus dipakai dulu untuk modal, bukan langsung dibagi.
- Opsi "100% ke investor" dihapus. Tidak ada di proposal maupun MoU.

---

## 18. Hal yang masih perlu data dari pengelola (bukan keputusan)

1. **Tanggal target selesai siklus.** Proposal menyebut panen sampai batas tertentu, dan teksnya perlu dibaca ulang sebelum dikunci.
2. **Harga dan satuan produk awal** untuk daftar produk.
3. **Daftar investor dan janji setor per tahap** dari Lampiran 1 MoU.
4. **Foto atau tangkapan persetujuan** untuk setiap talangan dan pengeluaran di luar anggaran yang sudah terjadi, bila ada.

---

## 19. Revisi v1.1.1 (hasil pemeriksaan ulang pasal)

- Pasal 4 ayat (1) huruf (b) belum dibaca utuh. Untuk dana di bawah 75%, opsi yang dipakai dicek lagi terhadap MoU sebelum modul status dana dikunci.
- Pengelola tidak wajib mengganti kerugian, kecuali terbukti kecurangan, penyalahgunaan dana, atau kelalaian berat (MoU Pasal 7 ayat 2). Berlaku juga untuk pembatalan (Pasal 15 ayat 7), dengan syarat yang sama.
- Penundaan tanam, pengurangan tanaman, dan turunnya hasil akibat setoran terlambat bukan kelalaian Pengelola (MoU Pasal 15 ayat 6). Aplikasi menyimpan catatan ini sebagai alasan.
- Bukti setoran: kuitansi yang ditandatangani Pengelola, atau transfer yang sudah masuk rekening usaha (MoU Pasal 15 ayat 2).
- Keputusan sisa pupuk dan obat (4.5) mengikuti kesepakatan baru: estimasi disusutkan 20% (hitung 80%) atau dijual ke Pengelola harga negosiasi; nilai masuk kas akhir → tutup modal → sisa jadi laba 60/40. Perlu dituangkan dalam MoU/proposal yang ditandatangani investor.
- Skema database awal sudah dibuat di `supabase/migrations/0001_init.sql`. Sesuai PRD bagian 7. Belum diuji dijalankan di Supabase.

## 20. Revisi v1.1.2
- Contoh uji petik 3 diperbaiki (lihat bagian 13). Angka lama salah karena mencampur dua skenario.
- Contoh uji lengkap ada di `tests/fixtures/contoh-uji.json`, dihitung dengan logika yang sama seperti `docs/aturan-bisnis.md`.
