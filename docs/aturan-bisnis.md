# Aturan bisnis

Sumber: MoU Perjanjian Bagi Hasil dan Proposal Cabai. Setiap rumus diberi rujukan.

## A. Modal dan porsi

| Istilah | Rumus | Rujukan |
|---|---|---|
| Kebutuhan dana tunai | kebutuhan_modal − aset_nilai | MoU 3 |
| Modal proyek | aset_nilai + total setoran diterima | MoU 15 ayat 3 |
| Porsi pihak | kontribusi_diakui_pihak ÷ total_modal_aktual_tercatat | MoU 4 ayat 4, MoU 15 ayat 3 |

- Total modal aktual = aset non-tunai yang diakui + setoran tunai yang sudah diterima.
- Porsi berjalan memakai kontribusi pihak ÷ total modal aktual pada semua tanggal. Sebelum tanggal batas, labelnya sementara karena setoran berikutnya dapat mengubah proporsi; progres pendanaan terhadap target ditampilkan terpisah.
- Kontribusi pihak = setoran tunai pihak + aset non-tunai yang disetujui dan dicatat atas nama pihak tersebut. Aset tanpa investor pemilik tercatat masuk atas nama Pengelola.
- Aset yang dicatat atas nama investor menambah porsi investor itu di kelompok 40%; aset tidak dihitung lagi sebagai kontribusi Pengelola.
- Janji setor yang belum dibayar tidak memberi porsi (MoU 15 ayat 3).
- Setoran tidak boleh melebihi kebutuhan dana tunai.

## B. Status dana (MoU 4)
- Target: 100% kebutuhan dana tunai paling lambat 7 Feb 2027.
- Ambang status dana default 75% (7500 basis 10.000; Rp7.725.000 jika kebutuhan tunai Rp10.300.000). Nilai disimpan per siklus dan dapat disesuaikan berdasarkan kesepakatan tertulis untuk kerja sama terkait.
- Jika dana mencapai ambang yang disepakati pada tanggal batas: jalur (a) MoU 4 ayat 1 diterapkan sesuai kesepakatan; pada MoU saat ini jumlah tanaman tetap 1.400 dan pupuk susulan dihemat terutama dengan mengurangi dosis per aplikasi, hasil bisa lebih rendah. Status ini dihitung otomatis memakai nilai per siklus.
- Jika dana di bawah ambang yang disepakati: jalur (b) MoU 4 ayat 1, manual. Aplikasi TIDAK memutuskan jalur ini. Aplikasi hanya menampilkan status "Dana di bawah ambang" dan keputusan dicatat manual oleh pengelola dengan bukti tertulis.
- Perubahan jadwal, sumber dana, atau rencana wajib tertulis dan disetujui sebelum tanam (MoU 4 ayat 2).

## C. Dana pemeliharaan (cadangan)

Per petikan (periode):
```
kas_tersedia     = max(0, omzet − biaya_panen_distribusi − kewajiban_jatuh_tempo)
masuk_cadangan   = min(pct × kas_tersedia, batas − saldo_sebelum)
                   pct default 70% (7000 dalam basis 10.000), batas default Rp1.000.000
                   berlaku sebelum dan sesudah modal kembali penuh (keputusan)
keluar_cadangan  = min(jumlah_pengeluaran, saldo)
                   sisa pengeluaran yang tidak tertutup dicatat sebagai kurang
saldo            = saldo_sebelum + masuk − keluar
```
Rujukan: MoU 6 ayat 2.

## D. Pengembalian modal per periode (MoU 6 ayat 1–3)
```
cicilan           = kas_tersedia − masuk_cadangan
pengembalian      = min(cicilan, sisa_modal_sebelum)
kelebihan_laba    = cicilan − pengembalian           (hanya setelah modal kembali penuh)
pembayaran_pihak  = pengembalian × porsi_pihak
```
- Pengembalian bisa ditunda bila kebutuhan perawatan mendesak, dengan alasan dan bukti tertulis (MoU 6 ayat 3). Saat ditunda, `pengembalian` = 0 dan alasan tercatat.
- Tidak ada kas surplus, tidak ada pembayaran.

## E. Akhir siklus (tutup siklus)
1. Sisa dana pemeliharaan dipakai dulu untuk pengembalian modal:
   `cadangan_untuk_modal = min(saldo_cadangan, sisa_modal)`
2. Sisa cadangan setelah itu menjadi laba:
   `laba_bersih = Σ kelebihan_laba + (saldo_cadangan − cadangan_untuk_modal)`
   Hanya dihitung bila sisa_modal = 0. Bila belum, laba = 0.
3. Pembagian laba (MoU 6 ayat 4):
   - Pengelola = 60% × laba_bersih
   - Pemilik modal = 40% × laba_bersih, dibagi sesuai porsi
   - Aset non-tunai ikut dalam 40% sesuai pemilik kontribusinya; aset investor menambah porsi investor tersebut, aset Pengelola masuk sebagai bobot Pengelola pada kelompok pemilik modal
4. Sisa pupuk, obat, dan aset (kesepakatan baru, revisi MoU/proposal): estimasi nilai disusutkan 20% — dihitung 80% dari estimasi (`hitungNilaiStokAkhir`). Alternatif: dijual ke Pengelola dengan harga negosiasi (boleh dipotong lebih rendah). Nilai masuk kas akhir → dipakai menutup sisa modal dulu (`hitungAlokasiStokAkhir`) → sisanya menjadi laba dan hanya terbagi 60/40 bila modal sudah kembali penuh. Bila disepakati tertulis, stok dapat dipakai di siklus berikutnya.

## F. Penghentian panen (MoU 8)
- Bila 2 petik berturut-turut nilai hasil (omzet) di bawah biaya panen dan perawatan, muncul status "perlu keputusan". Keputusan dicatat pengelola.
- Buah tersisa tetap dipetik selama nilainya di atas biaya petik dan antar. Setelah itu siklus ditutup (MoU 8 ayat 2).

## G. Gagal total dan pembatalan (MoU 7 ayat 3, 15 ayat 7)
- Gagal total: sisa kas dan stok dibagi sesuai porsi. Belanja sah dan berbukti dikurangkan lebih dulu.
- Pembatalan karena dana tidak cukup: sisa kas dan stok dikembalikan sesuai porsi.
- Pengelola tidak mengganti belanja dari uang pribadi, kecuali terbukti kecurangan atau penyalahgunaan dana (MoU 15 ayat 7). Untuk kerugian umum, pemilik modal menanggung sesuai porsi (MoU 7 ayat 1), dan pengelola tidak wajib mengganti kecuali terbukti kecurangan, penyalahgunaan dana, atau kelalaian berat (MoU 7 ayat 2).

## H. Talangan (MoU 14)
- Hanya dapat diterima setelah persetujuan tertulis investor.
- Dicatat sebagai utang usaha, tidak berbunga, tidak mengubah porsi.
- Pelunasan: setelah biaya panen/distribusi dan kewajiban jatuh tempo, sebelum pengembalian modal.
- Bila kas belum cukup, pembayaran ditunda dan tidak menjadi utang pribadi pengelola.

## I. Investor tidak melunasi (MoU 15 ayat 4)
- Setelah 7 Feb 2027, porsi = uang yang sudah disetor.
- Uang itu tetap menjadi modal sampai penutupan siklus, ikut risiko, dan tidak bisa ditarik.

## J. Kekurangan dan investor baru (MoU 15 ayat 5)
- Kekurangan boleh diisi investor lain atau investor baru, dengan persetujuan tertulis pengelola.
- Investor baru wajib menandatangani perjanjian.
- Setoran setelah 7 Feb 2027 hanya diterima bila disetujui tertulis.

## K. Bukti setoran (MoU 15 ayat 2)
- Sah: kuitansi yang ditandatangani pengelola, atau transfer yang sudah masuk rekening usaha.
- Tanda tangan perjanjian bukan bukti uang diterima.

## L. Keterlambatan setoran (MoU 15 ayat 6)
- Penundaan tanam, pengurangan tanaman, atau turunnya hasil akibat setoran terlambat bukan kelalaian pengelola. Catat sebagai alasan.

## M. Berita Acara (MoU 15 ayat 8)
- Dibuat paling lambat 10 Feb 2027, ditandatangani pengelola dan seluruh investor.
- Bila ada yang tidak menandatangani, porsi tetap dihitung dari bukti setoran.

## N. Upah tenaga kerja (Proposal)
- Upah harian default Rp55.000 per hari kerja.
- Pembayaran upah dicatat sebagai pengeluaran kategori tenaga kerja.

## O. Pengeluaran di luar anggaran (MoU 5)
- Pengeluaran di luar pagu RAB perlu persetujuan tertulis investor.
- Tanpa persetujuan, pengeluaran tidak masuk pembagian sampai disetujui.

## P. Contoh uji
Lihat `tests/fixtures/contoh-uji.json`.
