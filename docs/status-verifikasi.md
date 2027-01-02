# Status Verifikasi Aplikasi

## Pembaruan sesi 2 Januari 2027

- Re-run lokal: `packages/core` 82/82 lulus; kelima skrip `tests/sql/*.mjs` lulus; pemeriksaan TypeScript dan ekspor web lulus; `git diff --check` lulus.
- `HEAD` lokal dan `origin/main` sama pada `937f1a51cf0d4a143c2d33b774b33f1bf40981a9`.
- Investor uji `UJI INVESTOR E2E` tersimpan melalui UI dan terbukti pada query baca-saja Supabase. Ini hanya menguji master investor; tidak ada setoran atau mutasi saldo baru pada siklus uji ini.
- Pemeriksaan form setoran live menemukan pilihan akun tidak muncul. Kode lokal diperbaiki agar setiap akun menampilkan saldo fisik seluruh siklus serta saldo, cadangan, dan tersedia di siklus terpilih (nilai Rp0 tetap terlihat); kegagalan memuat akun kini ditampilkan dan penyimpanan diblokir saat akun tidak tersedia. Pembayaran gabungan juga menerima rincian saldo akun.
- Pemeriksaan TypeScript setelah perubahan UI lulus. Perubahan UI belum diuji interaksi dan belum diterbitkan ke GitHub Pages.
- Status workflow GitHub Pages untuk commit terbaru belum bisa diperiksa karena GitHub API dan akses browser tidak tersedia di sesi ini. Jangan menyimpulkan bahwa `937f1a5` sudah live.
- **Kesimpulan saat ini: belum layak dinyatakan siap transaksi nyata.** Transaksi live setoran/pembayaran, saldo sebelum-sesudah, jalur gagal tanpa baris parsial, cicilan, pembelian/pemakaian stok, pembalik, PDF lintas jenis, Telegram/Edge Function, RLS/peran, serta rotasi token istimewa yang pernah dibagikan masih belum seluruhnya terverifikasi.
- Untuk meneruskan verifikasi live, pengelola perlu menyimpan satu setoran uji kecil melalui UI pada siklus `UJI RESET KONTROL SALDO` dan akun `UJI KAS`. Setelah itu cocokkan baris setoran, akun, siklus, serta saldo melalui query baca-saja. Jangan memasukkan transaksi itu lewat SQL langsung.

**Pembaruan:** 2 Januari 2027 (WIB)  
**Commit web terbaru yang sudah terbit:** `7955f12` — panel rincian saldo per siklus dan tombol salin tautan pekerja
**Status deploy GitHub Pages:** workflow untuk `7955f12` berhasil; panel saldo diuji langsung di halaman, PDF pembelian rinci berhasil dipratinjau
**Status kesiapan transaksi nyata:** belum terverifikasi penuh

Dokumen ini membedakan hasil tes kode, pengecekan halaman, dan transaksi langsung. Lulus build atau tes rumus tidak otomatis berarti seluruh alur transaksi sudah terbukti berhasil.

## Ringkasan yang sudah diuji

| Area | Yang diuji | Hasil | Batas pemeriksaan |
|---|---|---|---|
| Rumus `packages/core` | Tes unit termasuk fixture `tests/fixtures/contoh-uji.json` | Lulus, 77/77 | Menguji aturan dan hitungan, bukan penyimpanan Supabase end-to-end |
| Tes umum repo | `tests/*.test.ts` | Lulus, 4/4 | Termasuk dua tes konteks siklus Beranda |
| Pemeriksaan TypeScript | `npx tsc --noEmit` | Lulus | Tidak memeriksa perilaku transaksi saat runtime |
| Build web | `npx expo export --platform web --output-dir dist` | Lulus | Membuktikan bundel dapat dibuat, bukan semua layar dan tombol bekerja |
| Pemeriksaan perubahan | `git diff --check` | Lulus | Tidak menggantikan tes perilaku |
| Deploy | GitHub Pages | Commit `09dfd05` terlihat di halaman | Verifikasi halaman, bukan bukti semua alur transaksi benar |
| Pilihan siklus Beranda | UJI → CRM → UJI lewat pemilih di halaman terbit | Lulus; nama siklus dan ringkasan berubah bersama | Baru menguji Beranda, tab lain belum seluruhnya diuji silang |
| Utang uji tanpa saldo | Membuat utang uji Rp100; mencoba pelunasan saat saldo akun siklus Rp0 | Penolakan saldo terjadi; tidak ada pelunasan yang berhasil | Menguji jalur penolakan, bukan jalur pembayaran berhasil |
| Panel rincian saldo siklus | Dibuka dari form pembelian di halaman terbit | Lulus; memperlihatkan saldo fisik akun, alokasi siklus, cadangan, dan tersedia | Hanya diverifikasi pada pembelian; panel aktivitas belum dicoba langsung |
| PDF Pembelian Produk Rinci | Dibuat dari menu Laporan untuk UJI E2E | Lulus; pratinjau 2 halaman memuat rekap toko/sumber/produk, pembanding harga, rincian nota dan tanda tangan | Pratinjau saja; tidak menyimpan berkas. PDF jenis lain belum diuji |

## Perubahan yang sudah diterbitkan

- Pesan `Alert.alert` di web diarahkan ke dialog overlay aplikasi. Fungsi pesan galat tidak lagi memakai `window.prompt`.
- Tombol **Salin tautan investor** dan **Salin tautan pekerja** ditambahkan.
- Panel **Lihat rincian saldo siklus** ditambahkan pada form pembelian dan form aktivitas untuk membandingkan saldo fisik akun dengan saldo yang dialokasikan ke siklus, cadangan, dan saldo tersedia.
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
- Siklus uji `UJI E2E 20270102` berhasil dibuat lewat aplikasi, ID `37858057-58eb-4c80-be54-24c3adcaa41a`, kebutuhan modal Rp10.000. Pada versi web saat dibuat, siklus tersimpan di Supabase tetapi tidak langsung muncul di pemilih siklus.
- Daftar siklus diperbarui setelah siklus dibuat dan terbit pada `bc98e2a`.
- Uji halaman terbaru menemukan pemilih menandai `UJI E2E 20270102`, tetapi isi Beranda masih menampilkan CRM ORI212. Perbaikan `09dfd05` mencegah fallback diam-diam ke siklus lain, menampilkan pesan bila query pilihan gagal, dan mengabaikan permintaan lama yang selesai belakangan.
- Setelah deploy, UJI → CRM → UJI diuji langsung; setiap kali nama, target, saldo terkumpul, dan isi ringkasan cocok dengan siklus yang dipilih. Siklus UJI masih kosong (Rp0 terkumpul), CRM tetap menunjukkan data miliknya.
- Setelah itu, lewat aplikasi dibuat investor uji `Investor UJI E2E` dan setoran Rp10.000 ke siklus UJI, tanggal 2 Januari 2027, transfer ke `gopay 079`. Halaman Modal memperlihatkan setoran Rp10.000; Buku Dana memperlihatkan saldo siklus UJI Rp10.000, terpisah dari saldo siklus lain.
- Setelah deploy `7955f12`, panel rincian saldo pada form pembelian dibuka langsung. Panel memperlihatkan akun `gopay 079` bersaldo fisik Rp4.268.000 dan alokasi siklus UJI Rp9.000, cadangan Rp0, tersedia Rp9.000. Panel juga menyebut kontrol saldo belum aktif, jadi alokasi belum menjadi rekonsiliasi saldo terkunci.
- Pembelian uji yang terlihat setelah pemuatan ulang: produk `Produk UJI E2E`, 1 botol × 100 ml, total Rp1.000, toko `tanimas sejati`, transfer dari `gopay 079`, pada siklus UJI. Stok menunjukkan 100 ml dan saldo alokasi siklus turun dari Rp10.000 menjadi Rp9.000.
- PDF **Pembelian Produk Rinci** berhasil dibuka dari menu Laporan. Pratinjau dua halaman berisi tanggal/nota, toko, produk/merek, kemasan, harga kemasan, biaya dasar, stok masuk, ongkir, sumber/pembayaran, bukti, rekap per toko/sumber/produk, dan perbandingan harga. Pratinjau ditutup tanpa menyimpan file.
- Uji klik tombol salin tautan pekerja belum dapat dilakukan karena sesi aplikasi kembali ke layar masuk saat berpindah menu. Keberadaan dan handler tombol sudah dipastikan melalui kode; pengujian clipboard langsung masih tertunda.
- Konsol Chrome tidak menunjukkan galat query Supabase pada pemeriksaan panel dan laporan; permintaan favicon 404 tetap tidak terkait data aplikasi.

## Belum diuji end-to-end

- Pembayaran berhasil saat saldo positif, termasuk satu pembayaran multi-akun dan cicilan bertahap, lalu verifikasi saldo sebelum/sesudah serta riwayat cicilan.
- Beranda terbaru setelah perbaikan query utang: pastikan HTTP 400 hilang dan estimasi biaya mencerminkan sisa cicilan.
- Pemilih siklus pada seluruh tab selain Beranda belum diuji silang satu per satu.
- Uji transaksi pembelian dan stok sampai penggunaan produk, lalu pencocokan kuantitas dan saldo.
- Uji klik tombol salin tautan pekerja pada halaman terbit setelah masuk kembali sebagai pengelola.
- Uji pemasukan panen, biaya per petikan, pembayaran upah, pengeluaran operasional, talangan, piutang, dan pelunasan dengan akun sumber yang benar.
- Uji pengembalian modal dan pembagian laba kepada beberapa investor/pengelola, termasuk kuitansi dan mutasi.
- Uji pembalik transaksi dan pemulihan ketika operasi gagal di tengah.
- Uji PDF selain Pembelian Produk Rinci untuk pemisahan siklus dan rincian transaksi.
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
