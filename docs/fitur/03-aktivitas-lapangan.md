# Fitur 03: Aktivitas lapangan dan pengamatan

## Tujuan
Mencatat pemupukan, kocor, semprot, dan kondisi tanaman, dengan input cepat.

## Data
- `aplikasi`: tanggal, jenis (pupuk_dasar, pupuk_susulan, kocor, semprot), petak, produk, dosis, satuan_dosis, volume_air_liter, jumlah_habis, operator, cuaca, suhu, catatan, bukti_ref.
- `pengamatan`: tanggal, petak, jenis (pertumbuhan, hama, penyakit), tingkat (ringan, sedang, berat), tindakan, bukti_ref.
- `petak`: nama, luas_m2.

## Layar
- Form semprot, kocor, pupuk: produk (dari stok), dosis, volume air, jumlah habis, petak, cuaca.
- Input cepat: tanggal hari ini, produk terakhir, dosis terakhir, cuaca terakhir.
- Riwayat aplikasi: kartu per entri, filter jenis dan tanggal.
- Form pengamatan: jenis, tingkat, petak, tindakan. Foto dikirim lewat Telegram.

## Aturan
- Jumlah habis dikurangkan dari stok produk. Ditolak bila stok kurang.
- Cuaca wajib diisi. Pilihan: cerah, mendung, hujan, angin_kencang. Suhu opsional.
- Tidak ada validasi IRAC/FRAC atau masa tunggu (keputusan pengelola). Ditulis sebagai catatan manual di kolom catatan bila perlu.
- Pengamatan dengan tingkat berat memunculkan pengingat untuk mencatat tindakan.

## Telegram
- `/semprot`, `/kocor`, `/pupuk`. Lihat `docs/bot.md`.

## Kriteria terima
- [ ] Input semprot selesai dalam 3 ketukan dengan nilai default terisi.
- [ ] Stok berkurang sesuai jumlah habis.
- [ ] Cuaca wajib diisi.
