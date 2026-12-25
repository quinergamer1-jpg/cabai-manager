# Fitur 09: Tutup siklus dan dokumen resmi

## Wizard tutup siklus (5 langkah)
1. **Cek kelengkapan.** Daftar petikan, pengeluaran, dan setoran yang belum lengkap. Bisa lanjut dengan konfirmasi.
2. **Sisa pupuk, obat, dan aset (kesepakatan baru).** Input estimasi nilai sisa. Pilih: (a) bagi hasil — nilai setelah susut 20% (hitung 80%) masuk kas akhir; (b) jual ke Pengelola — input harga negosiasi (boleh lebih rendah); (c) pakai siklus berikutnya (perlu kesepakatan tertulis). Nilai masuk kas akhir → menutup sisa modal dulu → sisanya jadi laba dan hanya terbagi 60/40 bila modal sudah kembali.
3. **Kas dan cadangan.** Tampilkan kas akhir dan saldo cadangan.
4. **Pengembalian modal.** Sisa cadangan dipakai dulu untuk modal. Tampilkan sisa modal per pihak.
5. **Laba dan pembagian.** Bila sisa modal = 0: laba bersih, 60% pengelola, 40% pemilik modal sesuai porsi. Aset ikut dalam 40%.
- Konfirmasi: "Kunci siklus? Data tidak bisa diubah setelah ini." Tombol Kunci.

Setelah dikunci: status `ditutup`. Perubahan ditolak. Koreksi lewat entri pembalik dan dicatat di log.

## Dokumen yang dibuat
| Dokumen | Isi | Format | Rujukan |
|---|---|---|---|
| Laporan akhir | Omzet, biaya, kas, kewajiban, stok, modal kembali, pembagian | PDF | MoU 11 ayat 1 |
| Berita Acara Penetapan Modal dan Porsi | Lampiran 2: daftar pihak, setoran, porsi, tanda tangan | PDF | MoU 15 ayat 8 |
| Kuitansi | Per setoran | PDF | MoU 13 ayat 2, 15 ayat 2 |
| Riwayat periode | Tabel per periode | PNG, CSV | MoU 6 ayat 6 |

- Berita Acara dibuat paling lambat 10 Feb 2027. Sistem memberi peringatan H-3.
- Berita Acara ditandatangani pengelola dan seluruh investor. Bila tidak lengkap, porsi tetap dari bukti setoran.

## Pengganti (MoU 11 ayat 1)
- Laporan akhir bisa dibuat pengganti bila pengelola berhalangan. Akses pengganti diaktifkan lewat `Pengaturan` dan tercatat di log.

## Kriteria terima
- [ ] Wizard tidak bisa dilewati langkah 4 dan 5.
- [ ] Setelah kunci, perubahan ditolak dengan pesan jelas.
- [ ] Berita Acara dan laporan akhir terbentuk dengan angka sama dengan tampilan.
