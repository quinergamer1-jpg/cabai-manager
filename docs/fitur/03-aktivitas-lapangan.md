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
- Kamera pengamatan & kejadian (auto-stamp):
  - Mengambil foto langsung dari kamera atau galeri, lalu menempelkan *watermark/overlay* di dalam gambar secara otomatis:
    - Waktu kejadian (WIB, otomatis saat foto diambil)
    - Lokasi (koordinat GPS + nama petak/lahan)
    - HST (Hari Setelah Tanam, dihitung otomatis dari tanggal tanam siklus aktif)
    - Masalah/kejadian pada gambar (jenis & tingkat, mis. hama/penyakit/pertumbuhan - ringan/sedang/berat)
    - Catatan kejadian tambahan (opsional, diisi pengguna)
  - Foto hasil *auto-stamp* langsung dikirim ke bot/grup Telegram terdaftar, dan `telegram_message_id` disimpan sebagai `bukti_ref` (foto tidak disimpan di Supabase).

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
