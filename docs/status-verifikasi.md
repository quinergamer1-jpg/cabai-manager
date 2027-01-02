# Status Verifikasi Aplikasi

**Pembaruan:** 2 Januari 2027 (WIB)  
**Commit web terbaru yang sudah terbit:** `bc98e2a` — daftar siklus dimuat ulang setelah siklus dibuat
**Status deploy GitHub Pages:** commit `bc98e2a` berhasil terbit; ditemukan masalah pemilihan siklus di Beranda dan perbaikannya sedang dikerjakan
**Status kesiapan transaksi nyata:** belum terverifikasi penuh

Dokumen ini membedakan hasil tes kode, pengecekan halaman, dan transaksi langsung. Lulus build atau tes rumus tidak otomatis berarti seluruh alur transaksi sudah terbukti berhasil.

## Ringkasan yang sudah diuji

| Area | Yang diuji | Hasil | Batas pemeriksaan |
|---|---|---|---|
| Rumus `packages/core` | Tes unit termasuk fixture `tests/fixtures/contoh-uji.json` | Lulus, 77/77 | Menguji aturan dan hitungan, bukan penyimpanan Supabase end-to-end |
| Tes umum repo | `tests/*.test.ts` | Lulus, 2/2 | Cakupan format angka dan tanggal nota |
| Pemeriksaan TypeScript | `npx tsc --noEmit` | Lulus | Tidak memeriksa perilaku transaksi saat runtime |
| Build web | `npx expo export --platform web --output-dir dist` | Lulus | Membuktikan bundel dapat dibuat, bukan semua layar dan tombol bekerja |
| Pemeriksaan perubahan | `git diff --check` | Lulus | Tidak menggantikan tes perilaku |
| Deploy | GitHub Actions `53276877608` | Berhasil | Halaman terbit; bukan bukti semua alur transaksi benar |
| Utang uji tanpa saldo | Membuat utang uji Rp100; mencoba pelunasan saat saldo akun siklus Rp0 | Penolakan saldo terjadi; tidak ada pelunasan yang berhasil | Menguji jalur penolakan, bukan jalur pembayaran berhasil |

## Perubahan yang sudah diterbitkan

- Pesan `Alert.alert` di web diarahkan ke dialog overlay aplikasi. Fungsi pesan galat tidak lagi memakai `window.prompt`.
- Tombol **Salin tautan investor** dan **Salin tautan pekerja** ditambahkan.
- Perubahan ada di `apps/mobile/App.tsx`, `apps/mobile/src/lib/webAlertOverlay.ts`, `apps/mobile/src/lib/salinTautan.ts`, `apps/mobile/src/lib/konfirmasi.ts`, `apps/mobile/src/screens/ModalScreen.tsx`, dan `apps/mobile/src/screens/UtangPiutangScreen.tsx`.
- Build dan deploy berhasil. Dialog overlay serta fungsi salin belum diuji klik langsung pada browser setelah deploy.

## Uji langsung Supabase yang sudah dilakukan

1. Di siklus **CRM v1**, catatan utang uji `Pihak Uji E2E` / `UJI E2E Kopi` sebesar **Rp100** dibuat lewat aplikasi.
2. Pelunasan dicoba saat akun-akun siklus tidak memiliki saldo tersedia. RPC menolak karena saldo tidak cukup.
3. Tidak ada pembayaran yang berhasil. Pemeriksaan sebelum percobaan terakhir menunjukkan jumlah pelunasan utang uji masih Rp0.
4. Catatan utang uji Rp100 masih terlihat sebagai belum lunas di aplikasi. Ini data uji yang tertinggal dan perlu diselesaikan/dikoreksi melalui alur aplikasi sebelum data uji dibersihkan. Jangan hapus langsung dari tabel ledger.

## Anomali yang ditemukan saat cek halaman terbaru

- Beranda mengirim permintaan `utang` dengan kolom `terbayar`, padahal skema live menyimpan pembayaran di tabel `utang_pelunasan` dan tidak memiliki kolom `utang.terbayar`. Dua permintaan untuk siklus berbeda mendapat HTTP 400.
- Sudah diperbaiki dan diterbitkan: query membaca kolom yang ada, mengambil cicilan aktif, lalu menghitung sisa utang lewat fungsi `packages/core` dengan validasi integer rupiah. Tes mencakup cicilan sebagian, lunas, kelebihan bayar, serta input tidak valid; tes core 77/77 lulus.
- Setelah deploy `194fb3c`, halaman dimuat ulang dan konsol diperiksa ulang. Dua HTTP 400 tidak muncul lagi; yang tersisa hanya permintaan favicon 404 yang tidak terkait data transaksi.
- Siklus uji `UJI E2E 20270102` berhasil dibuat lewat aplikasi, ID `37858057-58eb-4c80-be54-24c3adcaa41a`, kebutuhan modal Rp10.000. Siklus belum diisi investor atau saldo. Pada versi web saat dibuat, siklus tersimpan di Supabase tetapi tidak langsung muncul di pemilih siklus.
- Daftar siklus diperbarui setelah siklus dibuat dan terbit pada `bc98e2a`. Uji halaman terbaru menemukan bug baru: pemilih menandai `UJI E2E 20270102`, tetapi isi Beranda masih menampilkan CRM ORI212.
- Penyebab yang terlihat di kode: Beranda diam-diam mengambil siklus default saat pembacaan siklus pilihan gagal, dan permintaan lama dapat menimpa hasil terbaru. Perbaikan lokal sedang disiapkan agar kegagalan tampil jelas dan data siklus berbeda tidak menggantikan pilihan.

## Belum diuji end-to-end

- Pembayaran berhasil saat saldo positif, termasuk satu pembayaran multi-akun dan cicilan bertahap, lalu verifikasi saldo sebelum/sesudah serta riwayat cicilan.
- Beranda terbaru setelah perbaikan query utang: pastikan HTTP 400 hilang dan estimasi biaya mencerminkan sisa cicilan.
- Pemilih siklus pada seluruh tab: saat ini ada ketidakcocokan nyata antara pilihan UJI dan isi Beranda. Jangan catat transaksi sampai perbaikan diterbitkan dan diverifikasi.
- Uji transaksi pembelian dan stok sampai penggunaan produk, lalu pencocokan kuantitas dan saldo.
- Uji pemasukan panen, biaya per petikan, pembayaran upah, pengeluaran operasional, talangan, piutang, dan pelunasan dengan akun sumber yang benar.
- Uji pengembalian modal dan pembagian laba kepada beberapa investor/pengelola, termasuk kuitansi dan mutasi.
- Uji pembalik transaksi dan pemulihan ketika operasi gagal di tengah.
- Uji seluruh PDF untuk pemisahan siklus dan rincian transaksi.
- Uji pengiriman bukti dan laporan Telegram, serta deploy Edge Function terkait.
- Uji peran/RLS memakai akun dengan peran berbeda dan tautan investor/pekerja dari perangkat lain.
- Uji tampilan dialog overlay dan tombol salin pada Chrome desktop, HP/PWA, dan browser yang menolak Clipboard API.
- Uji silang pilihan siklus pada semua layar laporan. Jangan anggap satu layar yang menunjukkan nama siklus sudah membuktikan seluruh query terfilter benar.

## Batas dan risiko yang masih terbuka

- Browser lokal tidak tersambung ke server Expo lokal (`ERR_CONNECTION_TIMED_OUT`/`ERR_CONNECTION_REFUSED`). Karena itu verifikasi lokal di browser belum dilakukan.
- Saldo siklus uji yang dipakai untuk pelunasan bernilai Rp0. Uji pembayaran berhasil belum terjadi; saldo uji tidak boleh ditambah langsung melalui SQL atau edit tabel ledger.
- Token Supabase `service_role` pernah dibagikan di percakapan dan belum dirotasi atas keputusan pengguna. Sampai token tersebut dicabut/diganti, keamanan kredensial tidak bisa dinyatakan terverifikasi untuk penggunaan nyata.

## Syarat sebelum status berubah menjadi “siap transaksi nyata”

- Pastikan kredensial istimewa yang pernah dibagikan sudah dicabut/diganti dan hanya disimpan di secret server yang sesuai.
- Sediakan saldo uji melalui transaksi resmi aplikasi, dengan sumber dan siklus yang jelas; catat ID transaksi uji.
- Jalankan pelunasan Rp kecil dari satu akun lalu multi-akun. Cocokkan jumlah pembayaran, saldo, siklus, dan riwayat cicilan sebelum dan sesudah.
- Uji koreksi/pembalik pada transaksi uji, kemudian pastikan saldo kembali cocok tanpa menghapus baris ledger asal.
- Lengkapi matriks uji end-to-end di atas dan tandai setiap baris dengan tanggal, siklus uji, ID catatan, dan hasil yang bisa diperiksa.
- Bersihkan transaksi uji menggunakan alur koreksi resmi, bukan `DELETE` langsung pada tabel ledger.

## Cara memperbarui checklist

Setelah setiap uji, ubah baris yang sesuai menjadi **Lulus**, **Gagal**, atau **Belum diuji**. Catat lingkungan, siklus, ID transaksi, nilai sebelum/sesudah, dan bukti hasil. Jangan menulis “aman penuh” jika masih ada jalur keuangan pada bagian “Belum diuji end-to-end”.
