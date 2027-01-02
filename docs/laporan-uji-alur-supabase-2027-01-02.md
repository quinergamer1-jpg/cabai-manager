# Laporan Uji Alur Aplikasi dan Supabase

**Tanggal:** 2 Januari 2027 (WIB)  
**Lingkungan:** halaman GitHub Pages dan project Supabase `cabai-manager v1`; simulasi SQL lokal PGlite.  
**Siklus uji:** `UJI RESET KONTROL SALDO` (`3c5df174-3cd1-4fc3-af6d-ac1fc620ab03`).  
**Akun uji:** `UJI KAS` (`b896fe53-665e-4cc0-ac62-702420eef01a`).

**Pembaruan percobaan live:** investor `UJI INVESTOR E2E` berhasil disimpan dari UI pada siklus uji. Query baca-saja di SQL Editor mengonfirmasi satu baris dengan status `aktif`, `deleted_at = NULL`, dan siklus yang benar. Tidak ada setoran atau transaksi finansial yang dibuat. Pemeriksaan terbaru juga mengonfirmasi `HEAD` lokal sama dengan `origin/main` pada `937f1a5`. Status workflow GitHub Pages tidak dapat diambil dari sesi ini karena GitHub API tidak tersambung; maka commit terbaru belum terbukti sudah terbit.

**Pembaruan form setoran:** halaman live menampilkan label “Masuk ke Akun” tetapi tidak merender pilihan akun. Kode sebelumnya menyembunyikan daftar saat fetch akun gagal/kosong dan menelan error. Kode lokal kini menampilkan pesan kegagalan, mencegah simpan bila akun tidak tersedia, serta menampilkan saldo fisik akun, saldo/cadangan/tersedia untuk siklus terpilih (termasuk Rp0) pada pilihan akun tunggal dan pembayaran gabungan. Perubahan ini belum diuji di halaman terbit atau Supabase.

## Ringkasan

Penyimpanan siklus dan akun baru **terverifikasi langsung di Supabase**. Alur keuangan dan aktivitas juga lulus tes otomatis lokal, tetapi enam alur belum seluruhnya dijalankan melalui UI terhadap Supabase. Karena itu laporan ini **bukan sertifikasi siap transaksi nyata**.

| No. | Area yang diuji | Hasil | Lingkungan dan batas |
|---|---|---|---|
| 1 | Setoran/pemasukan dan keterikatan akun-siklus | **Belum live** | Baris siklus, akun, dan investor uji terbukti tersimpan langsung di Supabase. Simpan setoran baru dan perubahan saldo belum diuji langsung pada siklus ini. Tes SQL PGlite mencakup setoran dan alokasi. |
| 2 | Pengeluaran, pilihan akun, dan penolakan saldo kurang | **Lulus simulasi; belum live** | Tes PGlite multi-akun mencakup pengeluaran kas/cadangan serta transaksi gagal. Belum mencoba pengeluaran dari UI Supabase pada `UJI KAS` karena saldo awalnya Rp0 dan belum ada setoran uji. |
| 3 | Pembayaran gabungan beberapa akun/metode | **Lulus simulasi; belum live** | `tests/sql/arus-dana-multipembayaran.mjs` berhasil menguji setoran, pembayaran multi-akun, biaya/admin, serta rollback penutupan yang gagal. Belum ada pembayaran gabungan yang dicatat di Supabase. |
| 4 | Utang/piutang, cicilan, pelunasan, dan akun sumber | **Lulus simulasi; belum live** | Tes inti menghitung sisa cicilan dan menolak angka tidak valid. Tes PGlite aktivitas/arus dana lulus. Belum menjalankan rangkaian buat utang → cicilan → pelunasan berhasil melalui UI Supabase pada data uji baru. |
| 5 | Produk, stok, pemakaian, panen, dan biaya | **Lulus sebagian di lokal; belum live** | Tes inti FIFO, biaya produk, kemasan, dan rumus petikan lulus; tes SQL aktivitas atomik lulus. Belum membuat pembelian, pemakaian stok, dan petikan di siklus uji baru lewat UI lalu mencocokkan saldo/riwayatnya langsung di Supabase. |
| 6 | Pembalik/koreksi, PDF/filter siklus, dan Telegram | **Belum lengkap** | Tes SQL lokal mencakup rollback atomik pada beberapa RPC. Dalam tugas ini belum menguji koreksi melalui UI, seluruh PDF/filter siklus, atau pengiriman Telegram/Edge Function secara langsung. |

## Bukti penyimpanan langsung di Supabase

Query baca-saja pada SQL Editor mengembalikan dua baris:

- `siklus`: ID `3c5df174-3cd1-4fc3-af6d-ac1fc620ab03`, nama `UJI RESET KONTROL SALDO`, tanggal mulai `2027-01-02`, status `berjalan`, kebutuhan modal dan kebutuhan tunai masing-masing `1000000`.
- `akun_dana`: ID `b896fe53-665e-4cc0-ac62-702420eef01a`, nama `UJI KAS`, jenis `kas`, saldo awal `0`, aktif `true`.
- Pemeriksaan kontrol saldo sebelumnya: `kontrol_aktif = true`, `arus_tanpa_akun = 0`.

Saldo akun masih Rp0 dan tidak ada setoran/pengeluaran uji baru yang dibuat dalam sesi ini. Maka belum ada bukti live bahwa saldo berubah setelah transaksi.

## Tes yang dijalankan

1. `packages/core`: `npm test` — **82 lulus, 0 gagal** (8 suite; termasuk fixture `tests/fixtures/contoh-uji.json`).
2. `tests/sql/aktivitas-lapangan-atomik.mjs` — lulus; simpan aktivitas, upah, utang, dan rollback saat sebagian transaksi gagal.
3. `tests/sql/arus-dana-multipembayaran.mjs` — lulus; setoran, pelunasan/pembayaran multi-akun, kas/cadangan, dan penutupan atomik.
4. `tests/sql/cek-keuangan-simulasi.mjs` — lulus; query ringkasan simulasi.
5. `tests/sql/lokasi-cadangan.mjs` — lulus; migrasi dan alur lokasi/cadangan.
6. `tests/sql/rekap-periode-terpadu.mjs` — lulus; rekap periode dan pembayaran talangan terpadu.

PGlite menjalankan Postgres tiruan lokal. Hasilnya memeriksa SQL/migrasi dan aturan pada simulasi; hasil tersebut tidak membuktikan koneksi, RLS, konfigurasi, atau data aktual Supabase.

## Temuan dan batas

- Siklus dan akun tersimpan benar dan cocok antara UI dan query Supabase.
- Belum cukup bukti untuk menyatakan setiap transaksi yang disimpan di aplikasi pasti atomik dan mengubah saldo dengan tepat pada Supabase live.
- PDF dan Telegram perlu pengujian terpisah: hasil PDF per jenis laporan/filter dan pesan Telegram aktual beserta target grup/recipient.
- Tidak ada ledger setoran, pembelian, pemakaian, petikan, pembayaran, atau pengeluaran yang ditambahkan selama pemeriksaan ini.
- Percobaan setoran sebelumnya berhenti sebelum penyimpanan karena kendali browser tidak dapat menggulir formulir ke tombol yang diperlukan. Tidak ada setoran live yang tercatat. SQL langsung tidak dipakai untuk membuat baris ledger karena itu akan melewati jalur aplikasi yang sedang diuji.
- Investor uji yang dibuat dari UI: `UJI INVESTOR E2E`, ID `202c0dce-c94d-4c19-934b-28e3dfeca6c0`, siklus uji yang benar, status `aktif`. Ini hanya membuktikan simpan master investor, bukan alur transaksi keuangan.
- Uji dihentikan sebelum setoran karena pencatatan setoran akan membuat klaim modal dan memengaruhi saldo/porsi investor. Pengguna perlu menyimpan transaksi keuangan uji sendiri di browser; setelah itu hasilnya dapat diverifikasi dengan query baca-saja.
- Verifikasi build sesi ini: tes `packages/core` lulus 82/82; lima skrip SQL lokal lulus; `npx tsc --noEmit` lulus; ekspor web Expo lulus (334 modul); `git diff --check` lulus. Hasil lokal tidak menggantikan transaksi Supabase langsung.
- Pemeriksaan setelah perubahan tampilan saldo setoran: tes `packages/core` 82/82 lulus; lima skrip SQL lokal sebelumnya lulus; `npx tsc --noEmit` lulus; `npx expo export --platform web` lulus (334 modul); `git diff --check` lulus. Hasil lokal tidak menggantikan uji langsung Supabase.
- Pada form setoran live yang dibuka, investor dan tahap terpilih benar, tetapi akun tujuan tidak tersedia. Form dibiarkan terbuka tanpa menyimpan transaksi. Perbaikan lokal menampilkan penyebab saat daftar akun gagal/kosong dan menampilkan saldo per akun, tetapi belum diterbitkan.
- Status rilis: `HEAD` dan `origin/main` sama-sama `937f1a51cf0d4a143c2d33b774b33f1bf40981a9`. Workflow `.github/workflows/deploy-pages.yml` terpicu saat push ke `main`, tetapi status run/deploy tidak dapat dibaca karena koneksi GitHub API/browser tidak tersedia dalam sesi ini.

## Langkah uji live berikutnya

1. Catat setoran nominal kecil melalui UI sebagai dana uji, lalu cocokkan baris setoran, akun, siklus, dan saldo sebelum/sesudah.
2. Uji pengeluaran di bawah saldo tersedia dan percobaan yang melebihi saldo; pastikan yang gagal tidak meninggalkan baris parsial.
3. Uji pembayaran multi-akun dengan jumlah bagian tepat sama total, lalu cocokkan tiap detail pembayaran dan saldo masing-masing akun.
4. Buat utang uji, bayar sebagian lalu lunasi melalui UI; cocokkan riwayat cicilan dan saldo akun sumber.
5. Beli produk uji, pakai sebagian stok di aktivitas, dan catat petikan; cocokkan kuantitas, biaya FIFO, pendapatan, serta keterikatan siklus.
6. Uji pembalik tanpa menghapus ledger asal, PDF tiap laporan/filter siklus, dan Telegram hanya jika konfigurasi Edge Function tujuan tersedia.

