# Fitur 02: Pembelian dan stok

## Tujuan
Mencatat pembelian dan menghitung stok dari pembelian dan pemakaian.

## Data
- `pembelian`: tanggal, supplier, produk, jumlah, satuan, harga_satuan, ongkir, total (otomatis), sumber_dana, bukti_ref.
- `produk`: nama, satuan_default, jenis (pupuk, kocor, semprot, lain).

## Layar
- Form beli: tanggal (default hari ini), supplier, produk (pilih dari daftar atau tambah baru), jumlah, satuan, harga satuan, ongkir, sumber dana.
- Daftar pembelian: kartu per entri, filter per bulan.
- Stok: daftar produk dengan saldo, sorot yang di bawah batas minimum.

## Aturan
- Total = jumlah × harga satuan + ongkir.
- Stok = jumlah masuk − jumlah habis (dari aplikasi dan pengeluaran stok).
- Stok tidak boleh negatif. Pemakaian yang melebihi stok ditolak.
- Sumber dana kas, aset, atau cadangan. Pembelian dari cadangan mengurangi saldo cadangan dan dicatat di `cadangan_mutasi`.
- Pembelian di luar pagu RAB perlu persetujuan tertulis investor (MoU 5). Status `belum_disetujui` sampai ada referensi persetujuan.

## Telegram
- `/beli <produk> <jumlah> <harga>`. Sumber dana default kas.

## Kriteria terima
- [ ] Total dihitung benar, termasuk ongkir.
- [ ] Stok berkurang saat aplikasi dicatat.
- [ ] Pemakaian melebihi stok ditolak.
- [ ] Pembelian dari cadangan mengurangi saldo cadangan.
