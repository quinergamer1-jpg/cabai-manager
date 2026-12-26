# Rencana Perbaikan & Peningkatan Terstruktur (Cabai Manager)

Dokumen ini merangkum seluruh temuan bug, kendala CRUD, dan kebutuhan fitur baru yang disusun **berdasarkan prioritas (dari yang paling kritis/fondasi)** dan dikelompokkan per modul agar pengerjaan terstruktur dan rapi.

---

## Prioritas 1 — Perbaikan Kritis CRUD, Simpan Data, & Tautan Investor
*Fokus: Memastikan semua tombol simpan, edit, dan buat link benar-benar berfungsi tanpa error/blokir.*

- [x] **1.1 Audit & Perbaiki Seluruh CRUD (Simpan / Edit / Hapus)**
  - Cek seluruh form yang tidak bisa diklik/simpan/edit (Investor, Pengaturan Jadwal Aktivitas, Persentase Cadangan, Akun/Rekening, dll.) — pastikan RLS Supabase, validasi, dan handler tombol berfungsi 100%.
- [x] **1.2 Simpan Investor Tanpa Nomor HP**
  - Perbaiki validasi `ModalScreen.tsx` agar investor tetap bisa disimpan meskipun nomor HP/WhatsApp atau kolom opsional lainnya kosong.
- [x] **1.3 Perbaiki Fitur Buat Link Investor & Link Nota Upah Pekerja**
  - Perbaiki pembuatan dan pembukaan tautan *read-only* investor (`?investor_token=...`) dan **link nota/TTD upah pekerja** (`?ttd_pekerja=...`) agar keduanya berfungsi penuh di HP masing-masing.
- [x] **1.4 Penjelasan & Sinkronisasi Siklus vs Petak (`PetakScreen.tsx`, `KhususScreen.tsx`)**
  - Tambahkan daftar siklus aktif di tab **Lainnya** dengan opsi **Jadikan Default**, dan pastikan di dalam siklus tersebut lahannya tampil di tab **Petak**.
  - Evaluasi penambahan kolom detail petak (jika perlu tambah kolom/tabel database) serta tampilkan penjelasan hubungan Siklus ↔ Petak.

---

## Prioritas 2 — Akun Dana, Mutasi Saldo, & Utang Piutang Multi-Payment
*Fokus: Tracking uang yang jelas dari mana ke mana (Cash / Rekening / E-Wallet / Cadangan).*

- [x] **2.1 Tambah Akun/Rekening & Riwayat Mutasi per Akun**
  - Pastikan fitur tambah akun/rekening (`Cash`, `Bank/Rekening`, `E-Wallet`) berfungsi penuh.
  - Sediakan riwayat transaksi per akun (uang masuk investor, beli produk, bayar upah, masuk panen, dll.) lengkap dengan waktu & kategori (evaluasi kebutuhan tabel/kolom baru di database).
- [x] **2.2 Multi-Payment & Koneksi Saldo di Semua Transaksi**
  - Dukung **Multi-Payment** (pembayaran campuran, misal sebagian Cash + sebagian Transfer/Cadangan) di Pembelian, Utang Piutang, dan Dana Talangan.
  - Pastikan setiap transaksi otomatis mengubah saldo akun yang dipilih.
- [x] **2.3 Perjelas UI/UX Utang Piutang (`UtangPiutangScreen.tsx`)**
  - Perjelas fungsi & arahan menu Utang Piutang.
  - Upgrade agar bisa menampung & melunasi hutang dari **semua jenis aktivitas** (upah pekerja, sewa mesin, pembelian barang, jasa operasional, maupun piutang pembeli) yang belum dibayar langsung.

---

## Prioritas 3 — Perombakan UI/UX Tab Catat (Mobile-First & Responsif)
*Fokus: Input lapangan cepat, rapi, collapsible, dan terhubung ke pekerja/FK.*

- [x] **3.1 UI/UX Responsif & Perbaiki Overlay Modal Tab Catat**
  - Rapikan tampilan **Tab Catat** (`Semprot`, `Kocor`, `Pupuk`, `Beli`, `Petik`, `Pengeluaran`) agar fleksibel mengikuti layar HP maupun PC/Tablet.
  - Perbaiki *overlay/modal* input di Tab Catat yang memenuhi layar sehingga tombol **Kembali / Batal / Tutup** selalu terlihat dan bisa diklik.
- [x] **3.2 Bagian Collapsible (Buka/Tutup) per Kategori**
  - Buat bagian-bagian form menjadi *collapsible*: mulai dari **Daftar Produk & Dosis** (harga produk otomatis) → **Pekerja yang Mengerjakan** (wajib untuk FK & relasi, bisa input banyak pekerja sekaligus beserta biayanya) → **Biaya Lainnya**.
- [x] **3.3 Indikator HST, Opsi Hutang Menyeluruh, & Double Check Lengkap**
  - Pastikan indikator **HST** tampil di setiap aktivitas (termasuk Petikan).
  - Sediakan opsi **Hutang / Belum Dibayar** di **keseluruhan Tab Catat** (aktivitas, sewa mesin, beli, upah) yang otomatis masuk ke menu **Utang Piutang**.
  - Di modal **Double Check**, tampilkan ringkasan lengkap seluruh aktivitas, produk, dosis, harga, pekerja, metode bayar/hutang sebelum disimpan.
- [x] **3.4 Upgrade Menu Petik / Panen (Multi-Grade, Kalkulator Desimal, & Generate Nota)**
  - Input **Multi-Grade** sekaligus (Grade A, B, C, PL) beserta harga jual masing-masing dalam satu nota panen.
  - **Kalkulator otomatis** yang mendukung timbangan **desimal** (misal `12.5 kg × Rp25.000` langsung menghitung subtotal & grand total).
  - Nomor **"Petikan ke-..."** terisi otomatis berurutan, namun tetap bisa diubah manual bila ada koreksi.
  - Fitur **Generate Nota Penjualan** (untuk **Pembeli** dan **Investor**).

---

## Prioritas 4 — Rekap Periode Otomatis, Tutup Siklus, Dana Talangan, & Penghentian
*Fokus: Otomatisasi hitung, alur MoU terbaru, dan ekspor data lengkap.*

- [x] **4.1 Rekap Periode Full Otomatis & Keluar Cadangan**
  - Pastikan buat rekap menarik data otomatis tanpa perlu isi manual.
  - Jika **Saldo Cadangan = 0**, tombol **Keluar Cadangan** otomatis *disable* (tidak bisa dipakai).
- [x] **4.2 Upgrade Fitur Dana Talangan (`KhususScreen.tsx`, `UtangPiutangScreen.tsx`)**
  - Dukung alur akhir dana talangan: **Masuk ke Modal Investasi** (jika disepakati masuk MoU) atau **Pinjaman** (dibayar dari panen awal / setelah dana investor masuk).
  - Riwayat dana talangan bisa diklik untuk langsung dibayar (Multi-Payment: Cash/Rekening/Cadangan), ada bukti jelas, **Berita Acara** untuk investor, dan perbaiki/hapus fitur ID Telegram yang tidak berfungsi.
- [x] **4.3 Penghentian Panen / Pupuk Susulan / Gagal Total**
  - Perjelas alur: penghentian pupuk/obat otomatis mengarahkan sisa kebutuhan ke kas; penghentian panen / gagal total terhubung ke **Tutup Siklus** & menghasilkan **PDF Evaluasi/Penutupan**.
  - Wajib ada **TTD banyak pihak** (Pengelola + seluruh Investor) saat pembatalan/gagal total atau penghentian pupuk susulan.
- [ ] **4.4 Tutup Siklus, Pembagian Hasil, PDF Lengkap, & Ekspor Analisa LLM**
  - Perjelas UI/UX bagian aset yang dijual ke pengelola dan pastikan nilai hak investor akurat saat *generate* PDF.
  - Sediakan opsi **pembagian hasil**: langsung dibagikan tiap panen (setelah amankan cadangan & potong batas awal, mis. 1 jt / rasio 70:30 balik modal) **ATAU** diakumulasi di akhir siklus, lengkap dengan **kuitansi pengembalian modal per investor** dan rincian hak tiap investor & pengelola.
  - Lengkapi isi **PDF Penutupan Siklus** (karyawan, pupuk, obat, biaya lain, petikan, pembagian hasil) dan tambahkan **ekspor format data (JSON/CSV/Markdown)** siap analisa ke LLM.
- [ ] **4.5 Sinkronisasi dengan MoU Terbaru**
  - Cek ulang file MoU yang sudah diperbarui agar seluruh rumus di `packages/core` 100% sesuai.
- [x] **4.6 TTD Digital Terintegrasi di Semua Dokumen PDF**
  - Komponen `TtdMultiModal.tsx` + helper `renderBlokTtdHtml` sudah dibuat (pratinjau isi dokumen di UI, TTD digital multi-pihak per nama & peran, gambar goresan PNG tertanam langsung di HTML/PDF).
  - Siap dipasang ke masing-masing tombol cetak (kuitansi setoran, nota penjualan, berita acara talangan, penghentian panen, dan laporan tutup siklus).

---

## Prioritas 5 — Pengaturan, Jadwal & Pengingat Pintar, serta Log Audit
*Fokus: Otomatisasi pengingat dan transparansi audit.*

- [x] **5.1 Perbaiki Pengaturan Jadwal Aktivitas & Persentase Cadangan**
  - Perbaiki tombol simpan jadwal aktivitas & persentase dana cadangan; jelaskan fungsi dan cara kerja otomatisnya di UI.
- [x] **5.2 Pengingat Pintar Berbasis HST / Aktivitas Serupa**
  - Pengingat otomatis ter-trigger dari **HST / waktu tanam** (pindah tanam), atau dari **aktivitas serupa sebelumnya** jika siklus tidak dimulai dari awal.
  - Arahkan pengingat ke tempat yang tepat (misal: jadwal spray ke pengelola, dana kurang ke bagian investor).
- [x] **5.3 Perjelas Log Audit & Ekspor CSV (`LogAuditScreen.tsx`)**
  - Jelaskan apa saja yang diaudit di UI dan pastikan ekspor CSV berisi rincian kolom yang jelas dan lengkap.
