# Fitur 06: Dana pemeliharaan (cadangan) dan kas

## Tujuan
Memisahkan kas utama dan dana pemeliharaan, dengan riwayat yang jelas per petikan.

## Data
- `cadangan_mutasi`: tanggal, periode, jenis (masuk, keluar), jumlah, saldo_sesudah, pengeluaran_id, keterangan.
- `pengeluaran`: lihat skema.

## Layar
- Cadangan: saldo sekarang, total masuk, total keluar, kurang tertutup, riwayat per periode.
- Form keluar cadangan: petikan ke-n (atau periode), tanggal, jumlah, untuk apa, bukti.
- Kas: kas tersedia per periode, pengeluaran dari kas, saldo kas.

## Aturan
- Masuk cadangan = min(70% × kas tersedia, batas − saldo sebelum). Batas default Rp1.000.000. Persen dan batas bisa diubah di Pengaturan.
- Persen dan batas berlaku sebelum dan sesudah modal kembali penuh (keputusan pengelola).
- Setelah cadangan penuh, tidak ada masuk sampai cadangan dipakai.
- Keluar cadangan = min(jumlah, saldo). Sisa yang tidak tertutup dicatat sebagai kurang.
- Keluar cadangan diikat ke periode. Kartu periode menampilkan keluar dan masuk.
- Mutasi cadangan hanya ditambah. Koreksi lewat entri pembalik.

## Kas dan cadangan dalam satu laporan
- Laporan kas menampilkan kas utama dan saldo cadangan terpisah, lalu totalnya.

## Kriteria terima
- [ ] Masuk cadangan berhenti di batas.
- [ ] Setelah dipakai, masuk cadangan berlanjut sesuai persen.
- [ ] Keluar melebihi saldo ditolak atau dicatat kurang.
- [ ] Setiap keluar terikat ke periode dan tampil di kartu periode.
