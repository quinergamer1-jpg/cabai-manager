# SOP Penggunaan Cabai Manager (untuk Pengelola)

Panduan operasional harian. Urutan besar: **Catat → Rekap → Kinerja/Bayar → Investor TTD**.

## 1. Rutin mencatat (tab Catat)

Catat setiap kejadian di hari itu juga — jangan ditumpuk:

- **Beli Produk**: pembelian pupuk/obat (isi nota: jumlah kemasan × isi × harga + ongkir, pilih akun kas).
- **Semprot / Kocor / Pupuk**: aplikasi lapangan (pilih petak, produk, dosis, pekerja).
- **Petik / Panen**: tiap panen — kg, grade, harga/kg, pembeli, petak.
- **Pengeluaran Ops**: olah lahan, sewa, dll.
- **Pengamatan**: hama/penyakit/pertumbuhan.

Badge merah di pojok kanan kartu menu = hari melewati jadwal aplikasi / produk stok menipis.

## 2. Rekap periode (tab Periode) — tiap ±2 minggu atau tiap panen

1. Tekan **+ Buat Rekap**.
2. Periksa **Omzet** dan **Biaya** — sudah terisi otomatis (hanya data yang belum pernah direkap). Koreksi bila perlu.
3. Isi **Kewajiban jatuh tempo** (upah, hutang) dan centang **talangan** yang mau dilunasi dari kas panen periode ini.
4. Centang **"Pengembalian modal DITUNDA"** hanya bila perlu — maka alasan + ID bukti Telegram **wajib** (MoU Pasal 6 ayat 3).
5. Baca ringkasan: kas tersedia → cadangan → pengembalian modal → laba → **Simpan**.
6. Setelah yakin benar, tekan **Kunci Periode**.

Hasil rekap otomatis membentuk **hak** tiap investor (modal & laba, proporsional setoran).

Setiap petikan & pengeluaran yang masuk rekap diberi tanda **`✓ Sudah direkap`** di tab Catat — yang belum ada tanda `◷ Belum direkap` akan masuk rekap berikutnya. Di tab Periode terlihat jumlah data yang belum direkap. Setiap kartu periode punya tombol **"Detail Transaksi"** untuk melihat rincian petikan & pengeluaran yang masuk rekap tersebut (tanggal, keterangan, nominal).

## 3. Membayar investor (Lainnya → Kinerja & Bagi Hasil)

1. Di tabel **Kewajiban per Investor** terlihat: setoran, porsi %, modal terima/sisa/progres, hak & dibayar laba.
2. Bayar riil dulu di luar aplikasi (transfer/tunai), lalu tekan **Bayar Modal** atau **Bayar Laba**.
3. Isi nominal (maks sisa hak), pilih **sumber dana**: Kas/Rekening (pilih akun + metode) atau Cadangan.
4. Simpan → **kuitansi digital terbit otomatis** + kas/cadangan terpotong.
5. Tekan **"TTD sebagai Pengelola"** — nama diambil dari kartu "Nama Pengelola" di atas (isi sekali).
6. Kirim tautan investor (dibuat di tab Modal → detail investor) via WhatsApp — investor menekan **Tanda Terima** di halaman mereka.

Aturan: **laba hanya boleh dibayar setelah modal kembali 100%** (status "Laba mengalir").

## 4. Setoran modal investor (tab Modal)

- Catat setoran per tahap; sistem memperingatkan bila melebihi sisa kebutuhan (kemungkinan salah ketik).
- Setelah simpan, kuitansi digital terbit otomatis — investor TTD lewat tautan.
- Bagikan tautan investor hanya via WhatsApp ke nomor investor.

## 5. Tutup siklus (Lainnya → Tutup Siklus)

- Isi keputusan stok akhir & piutang/upah/talangan.
- Sistem menghitung laba bersih final → porsi per investor → pembayaran penutupan lewat **Pembayaran Penutupan Investor**.
- Setelah ditutup, siklus tidak bisa diubah.

## 6. Pantauan cepat

- **Status Dana**: progres pendanaan vs MoU.
- **Akun Dana**: saldo kas per akun.
- **Utang & Piutang**: tagihan belum/lunas.
- **Laporan mingguan**: otomatis tiap Senin 19.00 WIB ke Telegram; bisa kirim manual dari tab Periode.
- **Log Audit**: jejak semua perubahan.

## Yang TIDAK boleh dilakukan

- Mengubah data ledger (koreksi = entri pembalik/pengeluaran baru).
- Membayar laba sebelum modal 100% kembali.
- Menghapus investor yang sudah punya setoran.
