# Spesifikasi Alur Input Catat — Cabai Manager

Dokumen ini mendefinisikan alur input setiap aktivitas, field yang wajib diisi,
relasi data yang terbentuk, dan output yang dihasilkan untuk evaluasi/laporan.

> Tujuan: setiap input harus **terstruktur** (bukan teks bebas), **terikat**
> (siklus → petak → pekerja → aktivitas), dan **bisa dievaluasi** untuk
> laporan periode, tutup siklus, dan ekspor Excel.

---

## 1. Prinsip Umum

| Prinsip | Implementasi |
|---------|--------------|
| Semua data terikat `siklus_id` | Filter per siklus aktif; indikator siklus tampil di semua layar |
| Petak wajib untuk aktivitas lapangan | Aplikasi, pengamatan, petikan wajib pilih petak |
| Pekerja terikat via `pekerja_id` | Bukan teks di catatan — bisa di-query untuk evaluasi |
| HST auto-dihitung | Dari `siklus.tanggal_mulai`, tampil di catatan otomatis |
| Double check wajib | Modal konfirmasi sebelum simpan di semua form |
| Biaya terpisah per kategori | Kopi/rokok/makan/BBM/sortir/pikul/pengiriman tidak digabung |
| Ledger append-only | Koreksi lewat entri pembalik, bukan edit/delete |

---

## 2. Alur per Aktivitas

### 2.1 Beli Produk (Pembelian)

**Tujuan:** mencatat pembelian pupuk/obat/bibit + update stok.

#### Alur pengguna

1. Pengguna membuka `Beli Produk` dan membuat `Nota 1`.
2. Pengguna memilih toko lama atau menambah toko baru. Toko dapat dibuat tanpa menyimpan pembelian.
3. Pengguna mengetik nama barang pada kolom pencarian.
4. Jika ada produk yang cocok, sistem menyarankan produk lama beserta riwayat harga dan kemasan.
5. Jika tidak ada, sistem menawarkan produk baru. Setelah disimpan, produk otomatis menjadi baris nota.
6. Pengguna mengisi banyak baris produk pada nota yang sama.
7. Pengguna dapat menekan `Tambah Nota Berikutnya` untuk nota kedua dan seterusnya.
8. Sistem menampilkan ringkasan semua nota sebelum penyimpanan.
9. Sistem memisahkan dampak pembelian berdasarkan sumber dana.

#### Prinsip tampilan

- Pengguna tidak perlu memahami istilah master produk.
- Tombol produk baru hanya muncul sebagai saran setelah pencarian tidak menemukan hasil.
- Bagian kemasan, toko, dan pembayaran ditampilkan bertahap setelah konteks sebelumnya tersedia.
- Daftar nota kosong tidak ditampilkan sebagai langkah yang harus diisi; daftar muncul setelah nota pertama dibuat.

| Field | Wajib | Keterangan |
|-------|-------|------------|
| Produk | ✅ | Chip pilihan + bisa tambah produk baru |
| Jumlah kemasan | ✅ | Numerik |
| Isi per kemasan | ✅ | ml/gr/pcs |
| Harga per kemasan | ✅ | Rupiah integer |
| Ongkir nota | opsional | Dibagi proporsional ke item (`hitungNotaPembelianProporsional`) |
| Supplier/bukti | opsional | Teks atau ID Telegram |
| Sumber dana | ✅ | kas / aset / cadangan |

**Output:**
- 1 row `pembelian` per item produk (stok naik via `hitungStokProduk`)
- `pengeluaran` jika sumber dana = kas/aset/cadangan (sesuai aturan)

**Double check:** menampilkan toko, jumlah item, ongkir, sumber dana.

---

### 2.2 Aktivitas Lapangan (Aplikasi)

**Tujuan:** catat pemakaian pupuk/kocor/semprot per petak.

**Jenis:** `pupuk_dasar` | `pupuk_susulan` | `kocor` | `semprot`

| Field | Wajib | Keterangan |
|-------|-------|------------|
| Petak/lahan | ✅ | Chip per petak siklus aktif |
| Produk | ✅ | Dari stok, tampil sisa stok real-time |
| Dosis + volume air | untuk semprot/kocor | Auto-hitung `jumlah_habis = dosis × air` |
| Jumlah habis | ✅ | Validasi `validasiPemakaianStok` — tidak boleh > stok |
| Pekerja | opsional | **`pekerja_id`** — untuk tracking siapa kerja |
| Cuaca | ✅ | cerah/mendung/hujan/angin_kencang |
| Catatan | opsional | + auto `HST <n>` di depan |
| Biaya tambahan | opsional | Kopi, rokok, makan, BBM — **per item terpisah** |

**Output:**
- N row `aplikasi` (satu per produk di mix), masing-masing berisi:
  `siklus_id`, `petak_id`, `pekerja_id`, `produk_id`, `dosis`,
  `volume_air_liter`, `jumlah_habis`, `cuaca`, `catatan` (dengan HST)
- N row `pengeluaran` untuk tiap biaya tambahan yang > 0
- N row `pengingat_log` — menandai jadwal terpenuhi, pengingat berikutnya bergeser

**Evaluasi yang dimungkinkan:**
- Siapa menyemprot/kocor di petak mana, tanggal berapa
- Frekuensi semprot per petak vs jadwal (7/3/10/7 hari)
- Konsumsi produk per siklus
- Biaya konsumsi per jenis per aktivitas

---

### 2.3 Pengamatan Tanaman

**Tujuan:** catat kondisi tanaman (hama/penyakit/pertumbuhan).

| Field | Wajib | Keterangan |
|-------|-------|------------|
| Petak/lahan | ✅ | Wajib — observasi per petak |
| Jenis | ✅ | pertumbuhan / hama / penyakit |
| Tingkat | ✅ | ringan / sedang / berat |
| Tindakan | opsional | Apa yang dilakukan menanggapi |
| ID foto Telegram | opsional | Hanya simpan message ID, bukan foto |

**Output:** 1 row `pengamatan` dengan `petak_id`.

**Side effect:** jika `tingkat = berat` → popup peringatan "Segera lakukan tindakan pengendalian."

**Evaluasi:** frekuensi serangan per petak, tren hama/penyakit per siklus.

---

### 2.4 Petikan / Panen

**Tujuan:** catat hasil panen + biaya panen + upah pekerja petik.

| Field | Wajib | Keterangan |
|-------|-------|------------|
| Petak/lahan | ✅ | **Baru** — panen dicatat per petak |
| Berat (kg) | ✅ | Numerik desimal |
| Harga per kg | ✅ | Untuk hitung omzet |
| Grade | opsional | A/B/C/PL + bisa tambah grade baru |
| Pembeli | opsional | Untuk piutang |
| Status bayar | ✅ | Tunai/lunas atau Piutang |
| Biaya petik | opsional | Rupiah |
| Biaya sortir | opsional | Rupiah — **terpisah** |
| Biaya pikul | opsional | Rupiah — **terpisah** |
| Biaya pengiriman | opsional | Rupiah — **terpisah** |
| Pekerja petik | opsional (multi) | **`pekerja_id[]`** — terikat absensi |
| Status upah | ✅ jika ada pekerja | Sudah dibayar / belum (hutang) |
| Sumber dana biaya | ✅ jika ada biaya | kas/aset/cadangan |

**Output:**
- 1 row `petikan` (`siklus_id`, **`petak_id`**, kg, grade, harga, omzet generated)
- 1 row `penjualan_piutang` jika status piutang
- 1 row `pengeluaran` **per jenis biaya** (petik, sortir, pikul, kirim)
- N row `absensi` — satu per pekerja petik, masing-masing berisi
  `pekerja_id`, **`petak_id`**, **`petikan_id`**, `jenis_kegiatan='petik'`,
  upah = `biaya_petik / jumlah_pekerja` (pembagian rata)

**Evaluasi yang dimungkinkan:**
- Rata-rata kg per petikan per petak (`v_aktivitas_per_petak`)
- Produktivitas pekerja: total kg, jumlah petikan, upah (`v_productivitas_pekerja`)
- Biaya panen per kg panen
- Perbandingan grade per petak

---

### 2.5 Pengeluaran Operasional

**Tujuan:** catat pengeluaran non-panen (olah lahan, sewa, ajir, dll).

| Field | Wajib | Keterangan |
|-------|-------|------------|
| Kategori | ✅ | lain / bibit / pupuk_dasar / tenaga_kerja |
| Kegiatan/barang | ✅ | Chip cepat + teks bebas |
| Pekerja | opsional (multi) | `pekerja_id[]` → masuk absensi |
| Lama hari | ✅ jika ada pekerja | Numerik (0.5, 1, dst) |
| Upah per orang | ✅ jika ada pekerja | Rupiah |
| Biaya rokok/makan | opsional | Rupiah — terpisah dari upah |
| Status bayar upah | ✅ jika ada pekerja | Sudah (kas) / Belum (hutang → absensi) |
| Biaya barang/sewa | opsional | Untuk non-tenaga kerja |
| Sumber dana | ✅ | kas/aset/cadangan |

**Output:**
- N row `absensi` per pekerja (`jenis_kegiatan` = nama kegiatan)
- `pengeluaran` upah jika sudah dibayar
- `pengeluaran` biaya tambahan (rokok/makan) terpisah
- `pengeluaran` biaya manual jika diisi

---

### 2.6 Kehadiran / Upah (PekerjaScreen)

- Catat hadir massal / per orang → row `absensi`
- Biaya tambahan per orang → `pengeluaran` kategori `lain`
- Semua terikat `siklus_id` + `pekerja_id`

---

## 3. Perubahan Skema Database (migration 0004)

| Perubahan | Alasan |
|-----------|--------|
| `petikan.petak_id` | Panen harus per petak — evaluasi hasil per lahan |
| `aplikasi.pekerja_id` | Siapa yang menyemprot/kocor — evaluasi disiplin & beban kerja |
| `absensi.petak_id` | Pekerja kerja di petak mana |
| `absensi.aplikasi_id` | Link absensi ↔ aktivitas lapangan (opsional, untuk detail) |
| `absensi.petikan_id` | Link absensi ↔ petikan — hitung kg per pekerja akurat |
| `absensi.jenis_kegiatan` | Kategori kerja terstruktur (petik/semprot/kocor/olah_lahan) |
| View `v_productivitas_pekerja` | Siap query: hari kerja, upah, kg panen, rata-rata per petikan |
| View `v_aktivitas_per_petak` | Siap query: jumlah aplikasi/pengamatan/petikan per petak |
| View `v_biaya_per_kategori` | Siap query: total biaya per kategori per siklus |

---

## 4. Checklist Evaluasi per Siklus (untuk laporan/tutup siklus/Excel)

Data yang bisa diekspor per siklus:

1. **Petakan**: total aplikasi per jenis per petak, kepatuhan jadwal (vs `pengingat_log`)
2. **Panen**: total kg, omzet, rata-rata per petikan, per petak, per grade
3. **Tenaga kerja**: hari kerja per pekerja, total upah, kg per pekerja, upah/kg
4. **Biaya**: rincian per kategori (bibit, pupuk, tenaga_kerja, lain)
5. **Pengamatan**: frekuensi & tingkat serangan hama/penyakit per petak
6. **Piutang**: belum/lunas, umur piutang
7. **Dana**: status dana investor vs ambang siklus (default 75%), selisih, tanggal batas

Semua data bersumber dari tabel terstruktur — tidak ada yang bergantung
pada parsing teks `catatan`.

---

## 5. Aturan yang Dijaga

- Uang = integer rupiah; persen = basis point (10000 = 100%)
- Waktu UTC, tampil WIB
- Soft delete via `deleted_at`; ledger append-only
- Siklus `ditutup` tidak bisa diubah
- Tidak ada teks Inggris di UI
- Rumus keuangan hanya di `packages/core`
