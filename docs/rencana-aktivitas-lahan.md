# Rencana Fitur Pertanian & Modal — Cabai Manager

Dokumen ini adalah sumber kerja untuk penambahan input pertanian, laporan cuaca,
dan penyempurnaan tab Modal. Urutan kerja mengikuti fase di bawah.

## Keputusan yang sudah diambil (dari diskusi dengan user)

1. Aktivitas baru: **penyiraman/irigasi, pemangkasan/penjarangan, penyiangan/cabut rumput, penanaman/bibit**.
2. **Setiap aktivitas wajib punya operator/pekerja** — ditegakkan di UI (wajib pilih), `operator_id` tetap nullable di DB untuk data lama.
3. **Pengamatan cuaca** dicatat per kejadian (terutama hujan + curah mm). Dari data ini dibuat analisis: rata-rata hujan per minggu/bulan, jumlah hari hujan, klasifikasi kemarau/curah sedang/tinggi.
4. **Varietas cabai** diinput saat buat/edit siklus (`siklus.varietas`).
5. **Target hasil per siklus** = target tonase (`siklus.target_kg`) + target omzet opsional.
6. **Umur tanaman & fase** — umur dihitung dari `tanggal_mulai`; fase (vegetatif/generatif/reproduksi) disimpan manual di siklus.
7. **Riwayat lahan antar siklus** — laporan yang merangkum performa per petak lintas siklus.
8. **Pengeluaran operasional dirapikan** — kategori diperluas agar aktivitas budidaya harian (penanaman, pupuk dasar, kocor, penaburan, dll) tercatat rapi.
9. Tab Modal: total terkumpul SUDAH ada (kartu Uang Sementara). Yang ditambah: estimasi laba berjalan + persentase, dan PDF yang diperbarui.

## Fase 1 — Database (migrasi 0031)

File: `supabase/migrations/0031_aktivitas_lahan_lengkap.sql`

- `aplikasi.jenis` tambah nilai: `penyiraman`, `pemangkasan`, `penyiangan`, `penanaman`.
  - Ubah check constraint (drop + add).
  - `produk_id` dibuat **nullable** — aktivitas tanpa produk (irigasi, penyiangan) tidak wajib produk.
- `pengamatan.jenis` tambah `cuaca`; tambah kolom `curah_hujan_mm numeric(6,1)` dan `keterangan_cuaca text` (opsional: cerah/mendung/hujan ringan/sedang/lebat).
- `siklus` tambah kolom:
  - `varietas text`
  - `target_kg numeric(12,3)`
  - `target_omzet bigint`
  - `fase text check (fase in ('persiapan','vegetatif','generatif','reproduksi','pascapanen'))`
- `pengeluaran.kategori` perluas check: tambah `penanaman`, `pemupukan_dasar` (alias pupuk_dasar tetap), `penaburan`, `pengendalian_hama` — final list disepakati saat implementasi; `barang_jasa` tetap teks bebas untuk nama produk spesifik (kuproxat, dolomit, sulfur, asam humat, trikoderma).
- `aplikasi` tambah kolom opsional `volume_air_liter` SUDAH ADA — dipakai untuk penyiraman. Tambah `catatan` sudah ada.

## Fase 2 — CatatScreen (input aktivitas)

- Tambah 4 kartu/menu aktivitas baru di CatatScreen: Penyiraman, Pemangkasan, Penyiangan, Penanaman.
- Form aktivitas non-produk (penyiraman/pemangkasan/penyiangan):
  - Wajib: tanggal, petak, **pekerja/operator** (dropdown `pekerja` siklus), keterangan singkat.
  - Opsional: volume air (penyiraman), jumlah tanaman dipangkas/ditanam, durasi.
  - Insert ke `aplikasi` dengan `produk_id = null`, `jenis` baru.
- Penanaman/bibit: boleh pilih produk bibit (opsional) + jumlah bibit + varietas (ambil default dari siklus, bisa override).
- Validasi: tanpa operator → alert "Pilih pekerja yang melakukan aktivitas".
- Form pengamatan: tambah pilihan jenis "Cuaca" → field curah_hujan_mm + keterangan (hujan ringan/sedang/lebat/cerah).
- Form siklus (ModalScreen "+ Siklus Baru" / Edit): tambah input Varietas, Target Kg, Target Omzet, Fase.

## Fase 3 — Laporan

- **Laporan Cuaca** (jenis baru di LaporanScreen):
  - Tabel pengamatan cuaca: tanggal, cuaca, curah mm, petak.
  - Analisis otomatis: total hujan periode, rata-rata mm/minggu & mm/bulan, jumlah hari hujan, hari kemarau terpanjang, klasifikasi:
    - `kemarau` — tidak ada hujan ≥ 14 hari
    - `curah_rendah` — rata-rata < 50 mm/minggu
    - `curah_sedang` — 50–150 mm/minggu
    - `curah_tinggi` — > 150 mm/minggu
  - Threshold bisa dikonfigurasi nanti; default di atas.
- **Laporan Kesehatan Lahan** (sudah ada) — jenis pengamatan `cuaca` tampil terpisah dari hama/penyakit.
- **Rekap per grade & panen** — tampilkan realisasi vs `target_kg`/`target_omzet` siklus.
- **Laporan Pemakaian Produk** (sudah ada) — ikut menampilkan aktivitas non-produk? Tidak — hanya produk. Aktivitas non-produk masuk Laporan Aktivitas.
- **PDF rekap & laporan investor** diperbarui: sertakan varietas, target vs realisasi, fase, umur tanaman.

## Fase 4 — Tab Modal

- Kartu "Uang Sementara Investor" sudah menampilkan total terkumpul.
- Tambah baris **Estimasi laba berjalan & ROI** di kartu Status Dana (data sama dengan laporan Proyeksi — panggil query yang sama atau edge function).
- Detail investor: tampilkan target setoran per tahap (bila disepakati ada target).

## Fase 5 — Riwayat lahan antar siklus

- Laporan baru "Riwayat Lahan": per petak (dicocokkan by `nama` petak lintas siklus), tampilkan per siklus: periode tanam, varietas, kg panen, omzet, mortalitas, pengamatan hama terbanyak.
- Modal siklus baru: tawaran "salin petak dari siklus sebelumnya" (opsional, fase lanjut).

## Aturan teknis (wajib diikuti)

- Uang integer rupiah; persen basis 10.000; semua rumus baru di `packages/core`.
- `aplikasi`, `pengamatan`, `pengeluaran`, `petikan` adalah ledger — koreksi lewat entri pembalik, jangan UPDATE/DELETE.
- `produk_id` nullable HANYA untuk jenis non-produk; jenis produk (pupuk/kocor/semprot) tetap wajib produk_id — ditegakkan di UI.
- Teks UI Bahasa Indonesia.
- Setiap fitur baru wajib `tsc --noEmit` lulus; migrasi dijalankan manual di SQL Editor.

## Status

- [x] Migrasi 0031 (kolom & constraint)
- [x] CatatScreen: 4 aktivitas baru + operator wajib + cuaca + form siklus baru
- [x] ModalScreen: field siklus baru + estimasi laba berjalan
- [x] LaporanScreen: jenis Cuaca + target vs realisasi + Riwayat Lahan
- [x] cetak.ts: PDF cuaca, PDF riwayat lahan, target di PDF panen
- [x] laporan-ringan: jenis cuaca + lahan + label aktivitas baru
- [x] investor-view + InvestorViewScreen: varietas/target/fase di halaman investor
- [x] Laporan Riwayat Lahan (lintas siklus, cocok by nama petak)
- [x] Migrasi 0032: jenis `pupuk_daun` + kolom `pengamatan.cuaca` terstruktur
- [x] Menu "Pupuk & Semprot" tunggal → pemilih jenis: Pupuk Dasar / Susulan / Daun / Kocor-Fertigasi / Semprot
- [x] FormAktivitasModal: "Kegunaan" per jenis (pupuk=nutrisi tetap; kocor & semprot punya opsi sendiri), pekerja wajib, cuaca auto-isi dari pengamatan cuaca terakhir
- [x] FormAktivitasLahanModal: cuaca auto-isi dari pengamatan cuaca terakhir
- [x] Pengamatan cuaca: chip kondisi (cerah/mendung/hujan/angin kencang) → kolom `cuaca`; laporan cuaca menampilkan kolom Kondisi
- [x] Label jenis diperbarui (kocor = "Kocor / fertigasi", pupuk_daun) di cetak.ts, laporan-ringan, LaporanScreen
- [x] Migrasi 0033: jenis `penaburan`, kolom `aplikasi.target_serangan`, kolom `pengeluaran.kegiatan`
- [x] Menu disatukan: grid Catat Cepat memuat Pupuk & Semprot, Petik, Beli, Pengamatan, Pengeluaran Ops + 4 aktivitas lahan; pemilih aplikasi kini 6 jenis (termasuk Penaburan/Tabur)
- [x] FormAktivitasModal: field Target hama/penyakit (kocor/semprot), takaran per petak (penaburan), multi-petak tercatat di catatan, pekerja wajib
- [x] Pengeluaran Ops: 14 kategori sesuai migrasi 0031
- [x] Semua insert pengeluaran kini mengisi `kegiatan` (konteks aktivitas) → laporan Biaya per Aktivitas menampilkan "Biaya operasional per kegiatan" (PDF + Telegram)
- [x] Fix: `operator_id` (FK ke pengguna) tidak lagi diisi id pekerja — linkage pekerja lewat absensi
- [x] Tanggal aplikasi/petik/pengamatan bisa di-backdate (chip Hari ini/Kemarin + input YYYY-MM-DD, tervalidasi)
- [x] `aplikasi` kini menyimpan `dosis` + `satuan_dosis` (per L / per petak) + `suhu_c` (opsional)
- [x] Pupuk dasar/susulan: toggle Bentuk **Larutan (pakai air)** vs **Padat (tabur, tanpa air → takaran per petak)** — pupuk padat tidak lagi dipaksa pakai dosis per liter
- [x] HST per tanggal kejadian: form aktivitas menghitung HST dari `tanggal_mulai` → tanggal input; PDF Aktivitas & Panen punya kolom HST; header halaman investor menampilkan HST berjalan
- [x] PDF Aktivitas: kolom HST, Suhu, Catatan (termasuk target serangan), volume air; PDF Pemakaian: kolom Volume Air + Target Serangan + label jenis
- [x] investor-view: select & mapping dosis/satuan_dosis/volume_air/temperatur/target_serangan; pengamatan membawa curah hujan & keterangan cuaca; InvestorViewScreen menampilkan field baru + label jenis lengkap
- [x] laporan-ringan: label jenis & kategori lengkap; rincian aktivitas memuat dosis+satuan, volume air, target serangan
- [x] Migrasi 0034: `aplikasi.pekerja_ids uuid[]` + `aplikasi.waktu time` — atribusi operator & jam kegiatan
- [x] Jam kegiatan (opsional, HH:MM) di FormAktivitasModal & FormAktivitasLahanModal; tersimpan ke `aplikasi.waktu`
- [x] Laporan Aktivitas: kolom Operator kini nama pekerja (`pekerja_ids`), fallback `operator_id`; tanggal menampilkan jam
- [x] Grade petikan ditambah SD & SP (DEFAULT_GRADES)
- [x] Proyeksi biaya berjalan kini memasukkan **biaya produk terpakai** (estimasi: rata-rata harga beli × jumlah aplikasi), memo total dibeli/estimasi sisa stok/utang pembelian — konsisten di PDF, investor-view, dan Telegram. Utang jenis `pembelian` tidak dihitung dobel.
- [x] Migrasi 0035: `siklus.jadwal_penyiraman_hari` — jadwal irigasi opt-in (tanpa default); pengingat di PengingatBell, badge kartu Penyiraman di Catat, field di Pengaturan, cek di Beranda
- [x] Fix: BerandaScreen memakai `.is("deleted_at")` pada `aplikasi` (tabel tanpa kolom itu) → query error & pengingat jadwal Beranda selalu kosong; filter dihapus

## Belum dikerjakan / catatan

- Umur tanaman dihitung implisit dari `tanggal_mulai`; HST kini tampil di form (per tanggal), PDF, dan header investor.
- Aktivitas non-produk tidak mengurangi stok & tidak mencatat biaya produk — upah pekerja dicatat ke absensi (status belum) seperti alur biasa.
- Penyiraman memakai `volume_air_liter`; pemangkasan/penanaman memakai `jumlah_habis` untuk jumlah unit.

