# Fitur 04: Panen dan penjualan

## Tujuan
Mencatat petikan, omzet, dan piutang. Dasar perhitungan kas dan periode.

## Data
- `petikan`: tanggal, kg, grade, harga_per_kg, omzet (otomatis), pembeli, bukti_ref, periode_id.
- `penjualan_piutang`: petikan_id, pembeli, jumlah, jatuh_tempo, status (belum, lunas), tanggal_bayar.

## Layar
- Form petik: tanggal (default hari ini), kg, grade, harga per kg, pembeli. Omzet tampil otomatis.
- Daftar petikan: nomor petikan (urut), tanggal, kg, omzet, status periode.
- Piutang: daftar belum lunas, tombol Tandai lunas.

## Aturan
- Omzet = kg × harga per kg, dibulatkan ke rupiah.
- Petikan dinomori urut per siklus.
- Penjualan belum dibayar masuk piutang, bukan kas.
- Kas tersedia (dipakai di periode) hanya dari pembayaran yang sudah diterima dan kewajiban.
- Pengingat petik menggunakan interval yang dapat diatur per siklus di Pengaturan; nilai bawaan 5 hari.
- Hitung interval dari tanggal petikan terakhir. Jangan tampilkan pengingat sebelum petikan pertama tercatat; badge Panen mulai muncul saat interval tercapai dan menunjukkan hari keterlambatan.

## Penghentian panen (MoU 8)
- Lihat `08-penghentian-talangan-gagal.md`.

## Kriteria terima
- [ ] Omzet dihitung benar.
- [ ] Nomor petikan urut tanpa celah.
- [ ] Piutang tidak masuk kas sebelum dibayar.
- [ ] Badge jadwal panen muncul sesuai interval sejak petikan terakhir dan tidak muncul sebelum petikan pertama.
