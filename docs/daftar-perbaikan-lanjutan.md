 # Daftar Perbaikan & Peningkatan Lanjutan (Cabai Manager)

Dokumen ini merangkum seluruh catatan, keluhan, dan permintaan peningkatan fitur yang dikelompokkan per modul/kode untuk dikerjakan dan dicek ulang satu per satu.

---

## Grup A — Tenaga Kerja, Konsumsi, & TTD Massal (`PekerjaScreen.tsx`, `UtangPiutangScreen.tsx`)
- [x] **A1. Biaya kopi/rokok/makan/BBM di input pekerja**: Masukkan biaya tambahan (kopi, rokok, makan, BBM) langsung saat input pekerja/absensi, tampilkan riwayat per grup (1x input), dan tampilkan total akhir biaya setengah hari termasuk biaya tambahan tersebut.
- [x] **A2. Fitur hutang/pekerja belum dibayar & TTD 1x untuk 7 hari**: Cek ulang fitur hutang per orang (sudah ada di `UtangPiutangScreen.tsx`), dan pastikan skenario pembayaran mingguan (misal 7 hari 1x): 1x paraf/TTD digital otomatis menandai seluruh catatan selama 7 hari tersebut lunas sekaligus.
- [x] **A3. Rapikan riwayat pekerja**: Cek ulang filter riwayat per hari, minggu, bulan, dan siklus, serta pastikan tampilan riwayat pembayaran & TTD pekerja rapi dan meyakinkan untuk investor.

---

## Grup B — Rekap Periode & Modal Lanjutan (`PeriodeScreen.tsx`, `packages/core/src/periode.ts`)
- [x] **B1. Rekap periode otomatis dari data input**: Perbaiki form Rekap Periode agar otomatis menarik dan menghitung data dari petikan, pengeluaran, dan cadangan yang sudah diinput (bukan mengisi kolom kosong secara manual).
- [x] **B2. Akumulasi modal lanjutan & HPP per tanaman**: Pastikan potongan lanjutan (upah petik, pupuk/obat susulan setelah panen) terakumulasi ke total modal keluar dan laba bersih, sehingga **HPP per tanaman** dapat dihitung dan ditampilkan.

---

## Grup C — Tutup Siklus, Dana Pemeliharaan, & PDF (`TutupSiklusScreen.tsx`, `lib/cetak.ts`, `packages/core`)
- [x] **C1. Pembagian sisa dana pemeliharaan**: Saat tutup siklus, sediakan pengaturan pembagian sisa dana pemeliharaan ke pengelola/investor sesuai porsinya (sesuai MoU).
- [x] **C2. Perbaiki tombol Tutup Siklus & feedback kondisi**: Pastikan tombol Tutup Siklus bisa diklik dengan feedback/alasan yang jelas sesuai kondisi siklus, serta verifikasi ulang rumus hitungannya.
- [x] **C3. Kunci siklus, Double Check, & PDF lengkap**: Tambahkan *double check* sebelum kunci siklus, dan pastikan PDF lampiran berisi rincian lengkap (karyawan, pupuk, obat, biaya lainnya, petikan, dan pembagian hasil).

---

## Grup D — Dana Talangan & Penghentian Panen (`KhususScreen.tsx`, `UtangPiutangScreen.tsx`)
- [x] **D1. Alur Dana Talangan yang jelas**: Pisahkan/jelaskan alur akhir dana talangan:
  - **Versi modal investasi**: investor menalangi biaya di awal sebelum perjanjian terbentuk lalu masuk ke modal investasinya.
  - **Versi pinjaman**: dibayar/dikembalikan dari hasil panen awal.
- [x] **D2. Alur Penghentian Panen / Gagal Total / Pembatalan**: Perjelas alur dan dampaknya di aplikasi (apakah memblokir input panen baru, status siklus, dan otomatis membuat PDF penutupan siklus).

---

## Grup E — Log Audit, Tautan Investor, Auth, & UI (`LogAuditScreen.tsx`, `InvestorViewScreen.tsx`, `LoginScreen.tsx`, All UI)
- [x] **E1. Perjelas Log Audit & isi CSV**: Jelaskan apa saja yang diaudit dan pastikan ekspor CSV berisi rincian yang jelas.
- [x] **E2. Perbaiki fitur tautan investor**: Cek ulang dan perbaiki tautan read-only untuk investor (`InvestorViewScreen` / `investor-view` Edge Function) agar berfungsi dengan baik.
- [x] **E3. Auth email & sandi sederhana**: Sederhanakan login email dan sandi agar mudah dibuka di HP pengelola/pekerja.
- [x] **E4. Pembenahan & perapihan seluruh UI**: Rapikan tata letak, konsistensi warna, jarak, dan keterbacaan di seluruh layar aplikasi agar lebih profesional.
