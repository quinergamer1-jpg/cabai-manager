# AGENTS.md: aturan untuk agent coding (Cabai Manager)

Baca dokumen ini dulu sebelum menulis kode apa pun.

## 1. Sumber kebenaran (urutan prioritas)
1. `MoU` (Perjanjian Bagi Hasil). Yang berlaku jika ada perbedaan.
2. `docs/aturan-bisnis.md`: rumus dan rujukan pasal.
3. `PRD_Aplikasi_Cabai.md`: ruang lingkup dan arsitektur.
4. `docs/fitur/*.md`: spesifikasi per modul.
5. `docs/keputusan.md`: keputusan yang sudah ditutup.

Kalau sesuatu tidak tertulis di sumber-sumber ini, JANGAN menebak. Tanyakan satu pertanyaan per giliran, dengan pilihan yang jelas.

## 2. Keputusan yang sudah ditutup (jangan ditanyakan lagi)
Daftar lengkap ada di `docs/keputusan.md`. Ringkasnya:
- Database Supabase. Offline di HP dengan SQLite, lalu sinkron.
- Bot Telegram berjalan sebagai Supabase Edge Function. Bot membaca data hanya dari Supabase.
- Foto dan bukti TIDAK disimpan di Supabase. Hanya ID pesan Telegram.
- NIK dan nomor rekening TIDAK disimpan di aplikasi.
- Investor tanpa login, lewat token read-only. Hanya melihat porsinya sendiri.
- Porsi selalu memakai kontribusi aktual diakui ÷ modal aktual tercatat (setoran tunai + aset non-tunai). Sebelum 7 Februari 2027 ditandai sementara karena kontribusi bisa bertambah; progres target pendanaan dihitung terpisah.
- Sisa dana pemeliharaan di akhir siklus dipakai dulu untuk pengembalian modal, sisanya laba 40:60.
- Opsi "100% ke investor" tidak ada. Jangan dibuat.
- Validasi IRAC/FRAC otomatis dan katalog produk lengkap TIDAK dibuat (fase kedua).

## 3. Aturan teknis wajib
- Semua rumus keuangan hanya di `packages/core`. Aplikasi, bot, dan laporan memanggilnya. Dilarang menulis ulang rumus di tempat lain.
- Uang disimpan sebagai integer rupiah. Dilarang memakai float untuk uang.
- Persen disimpan dalam basis 10.000.
- Ledger (setoran, pembelian, aplikasi, petikan, pengeluaran, mutasi cadangan, talangan) hanya boleh ditambah. Koreksi dengan entri pembalik.
- Siklus yang berstatus `ditutup` tidak boleh diubah.
- Semua waktu disimpan UTC, ditampilkan WIB.
- Hapus = soft delete (`deleted_at`).
- Setiap fitur wajib punya tes. Tes dari `tests/fixtures/contoh-uji.json` harus lulus sebelum fitur dianggap selesai.
- Teks antarmuka dalam Bahasa Indonesia. Tidak ada teks Inggris di layar pengguna.
- Semua warna UI wajib lewat `warna.*` dari `apps/mobile/src/lib/tema.ts`. Dilarang literal `#rrggbb`/`rgb()`/`rgba()` di file lain; pengecualian hanya backdrop modal/dialog dan bayangan (token `latarModal`, `latarKamera`, `latarDialogWeb`, `bayangan`).
- Blok tanda tangan dokumen cetak wajib lewat `blokTtdHtml()` di `apps/mobile/src/lib/cetak.ts`; setiap fungsi `cetak*` menerima param opsional `ttd?: PihakTtd[]`. UI TTD memakai `useModalTtd()` dari `src/components/TtdMultiModal.tsx`.

## 4. Larangan
- Dilarang menyimpan NIK, nomor rekening, atau data pribadi investor selain nama.
- Dilarang mengubah data ledger lewat kode.
- Dilarang menambah fitur di luar `PRD` tanpa keputusan tertulis.
- Dilarang mengubah rumus bagi hasil tanpa merujuk ke pasal MoU.
- Dilarang mengirim foto ke Supabase.

## 5. Cara bekerja
1. Baca spesifikasi fitur yang diminta di `docs/fitur/`.
2. Tulis tes dulu dari contoh di `tests/fixtures/`.
3. Implementasikan di `packages/core` bila menyangkut rumus.
4. Implementasikan di layar atau fungsi terkait.
5. Pastikan tes lulus. Laporkan apa yang sudah dan belum diuji.
6. Jika ada keraguan, berhenti dan tanyakan. Jangan lanjut dengan asumsi.

## 6. Format laporan setelah setiap tugas
- Apa yang dibuat (nama file).
- Tes yang dijalankan dan hasilnya.
- Hal yang belum diuji.
- Pertanyaan terbuka, jika ada (maksimal satu).
