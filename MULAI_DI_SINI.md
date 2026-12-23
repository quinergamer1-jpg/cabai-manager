# Mulai di sini (untuk agent coding)

## Urutan membaca
1. `AGENTS.md`: aturan kerja dan larangan.
2. `PRD_Aplikasi_Cabai.md`: ruang lingkup, arsitektur, dan urutan tahap.
3. `docs/aturan-bisnis.md`: semua rumus dan rujukan pasal.
4. `docs/keputusan.md`: keputusan yang sudah ditutup. Jangan ditanyakan lagi.
5. `docs/fitur/`: spesifikasi tiap modul.
6. `tests/fixtures/contoh-uji.json`: angka uji yang harus lulus.
7. `Perjanjian_Bagi_Hasil_Rapi.docx` dan `Proposal_Cabai_Dengan_Foto.docx`: sumber asli. Jika ada beda, MoU yang berlaku.

## Data yang sudah ada di proposal (tidak perlu ditanyakan)
- Kebutuhan modal Rp12.559.000 dan RAB per kategori: proposal Bab 6.
- Harga dan kemasan produk pestisida: proposal Bab 7 dan `PRD_Aplikasi_Cabai.md`.
- Jadwal semai dan panen: proposal Bab 5. Panen timun selesai ±15 Jan 2027, masa panen sampai bulan ke-8 sampai 9.
- Upah harian default Rp55.000: proposal Bab 8.

## Data yang harus dari pengelola
1. Nama investor dan janji setor per tahap (MoU Lampiran 1).
2. Persetujuan tertulis untuk setiap pengeluaran di luar anggaran yang sudah terjadi, bila ada.

## Tahap pertama yang dikerjakan
Tahap 1 di `PRD_Aplikasi_Cabai.md` bagian 14: skema Supabase (`supabase/migrations/0001_init.sql`) dan `packages/core` dengan tes dari `tests/fixtures/contoh-uji.json`. Jangan mulai tahap 2 sebelum tes tahap 1 lulus.

## Hal yang tidak boleh dilakukan
- Mengirim foto ke Supabase.
- Menyimpan NIK atau nomor rekening.
- Mengubah rumus tanpa merujuk pasal MoU.
