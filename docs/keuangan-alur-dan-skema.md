# Alur uang dan skema Cabai Manager

## Hubungan pencatatan

```mermaid
flowchart TD
  I[Investor: setoran tunai] --> S[setoran per akun]
  A[Olah lahan, mulsa, ajir: kontribusi non-tunai] --> M[aset_nilai pada siklus]
  S --> M2[Modal aktual siklus]
  M --> M2
  P[Penjualan panen] --> T[petikan: omzet]
  T --> K[kas_masuk: uang diterima]
  T --> Q[Piutang]
  Q --> L[Pelunasan per akun]
  L --> K
  S --> B[Buku dana siklus per akun]
  K --> B
  B --> C[Cadangan: alokasi saldo]
  B --> E[Pembelian, upah, konsumsi, sewa, transportasi]
  E --> R[Pengeluaran atau pembelian per sumber]
  R --> B
  C --> D[Mutasi cadangan dan kas keluar saat dipakai]
  B --> H[Rekap hak modal dan laba]
  M2 --> H
  H --> J[Pembayaran investor per akun]
  J --> B
```

## Tabel utama

| Tabel | Fungsi |
|---|---|
| `siklus`, `investor`, `setoran` | Identitas siklus, pemilik modal, setoran aktual. `kelompok_id` mengelompokkan setoran yang dibagi ke beberapa akun. |
| `siklus.aset_nilai` | Total nilai seluruh kontribusi non-tunai yang disepakati. Masuk modal aktual, tidak menambah kas. Pemilik per rincian ada di `kontribusi_non_tunai.investor_id`; null berarti Pengelola. |
| `akun_dana`, `alokasi_dana_siklus` | Akun fisik dan alokasi dana antarsiklus. Satu akun dapat menampung beberapa siklus. |
| `petikan`, `penjualan_piutang`, `penjualan_piutang_pelunasan`, `kas_masuk` | Omzet, tagihan, cicilan dan uang yang benar-benar masuk. |
| `pembelian`, `pembelian_bayar` | Barang, nota dan pembagian pembayaran pembelian. |
| `pengeluaran`, `absensi`, `utang`, `kas_keluar` | Biaya, upah, kewajiban dan arus keluar. |
| `cadangan_mutasi`, `cadangan_lokasi` | Alokasi dan lokasi cadangan dalam saldo fisik. |
| `periode`, `periode_bagian`, `pembayaran_investor` | Rekap hak dan pembayaran aktual investor. |
| `penutupan_aset_pengelola` | Hak modal dan bagian laba akhir yang berasal dari kontribusi non-tunai Pengelola. Aset investor masuk ke `penutupan_porsi` milik investor tersebut. |
| `arus_fisik_siklus`, `saldo_dana_siklus`, `saldo_akun_siklus` | Ringkasan saldo berdasarkan transaksi dan alokasi. |

## Contoh

Setoran Rp3.000.000 dapat masuk Rp1.000.000 ke kas dan Rp2.000.000 ke bank pada siklus yang sama. Masing-masing bagian mempunyai catatan setoran dan kuitansi. Kontribusi non-tunai Rp500.000 menambah modal yang diakui menjadi Rp3.500.000 tanpa menambah saldo kas.

Penjualan Rp800.000 dengan penerimaan Rp500.000 menyisakan piutang Rp300.000. Penerimaan cicilan berikutnya masuk rekap kas ketika tercatat. Pembayaran biaya dibagi menurut akun sumber yang dipilih. Cadangan merupakan bagian dari saldo akun, sehingga tidak dijumlahkan kembali sebagai uang tambahan.

## Alur uang masuk sampai keluar

| Kejadian | Pencatatan | Pengaruh saldo |
|---|---|---|
| Investor menyetor | Setiap bagian tunai/transfer menjadi baris `setoran`, berkelompok lewat `kelompok_id`; akun dan siklus wajib dipilih. | Menambah saldo siklus di akun yang dipilih dan menjadi modal investor aktual. |
| Pengelola mengisi saldo akun umum | `akun_dana.saldo_awal` adalah saldo fisik awal, belum otomatis milik siklus tertentu. | Masuk saldo akun yang belum dialokasikan. Perlu dialokasikan ke siklus sebelum kontrol saldo lintas siklus diaktifkan. |
| Pengelola membukukan aset/olah lahan sebagai modal | Rincian `kontribusi_non_tunai`, lalu totalnya memperbarui `siklus.aset_nilai`. | Menambah modal yang diakui, tidak menambah uang di kas/bank. |
| Hasil panen terjual dan langsung dibayar | `petikan` mencatat hasil dan omzet; pembayaran nyata masuk `kas_masuk` per akun. | Menambah saldo siklus hanya sebesar uang yang benar-benar diterima. |
| Hasil panen belum lunas | Sisa nilai menjadi `penjualan_piutang`. Saat dibayar, RPC membuat pelunasan dan kas masuk bersamaan. | Piutang bukan saldo kas. Saldo naik saat pelunasan diterima. |
| Nota dibeli dari kas, rekening, cadangan, hutang, atau dana luar | `pembelian` menyimpan item/toko/kemasan; `pembelian_bayar` memecah cara dan akun. Ongkir masuk rincian nota; admin menjadi pengeluaran terpisah. RPC nota menyimpan dampak nota bersama. | Kas/rekening mengurangi saldo akun. Cadangan mengurangi saldo cadangan sekaligus saldo yang tersedia. Hutang belum mengurangi kas sampai dibayar. Dana pengelola/pribadi tidak mengurangi akun usaha. |
| Upah dan biaya lapangan dibayar | `pengeluaran`/`absensi` menyimpan rincian. Akun dapat dibagi; RPC pengeluaran menangani baris kas dan cadangan. | Mengurangi saldo akun sesuai nominal tiap bagian. Upah yang belum dibayar masuk kewajiban. |
| Talangan dibayar kembali | RPC pelunasan mencatat satu atau beberapa bagian dari kas/rekening/cadangan dan mengubah status bila lunas. | Mengurangi saldo siklus pada akun sumber; tidak boleh melebihi sisa talangan. |
| Pindah uang antar akun | RPC transfer mencatat kas keluar dari sumber dan kas masuk ke tujuan dengan referensi transfer sama. | Total dana tetap, kecuali biaya admin yang menjadi pengeluaran. Siklusnya tetap sama. |
| Cadangan dibentuk | `cadangan_mutasi` mengalokasikan bagian saldo yang sudah ada dan `cadangan_lokasi` menyatakan disimpan di akun mana. | Tidak menambah saldo fisik. Mengurangi saldo bebas yang dapat dipakai. |
| Rekap periode | Sistem membaca penerimaan aktual, biaya yang memenuhi status, saldo dan kebijakan cadangan; core menghitung hak modal/laba. | Rekap hak tidak otomatis berarti investor sudah menerima uang. Pembayaran nyata dicatat terpisah lewat akun yang dipilih. |

### Arti “dana investor”, “hasil panen”, “pengelola/pribadi”

- “Dana investor” masuk lewat setoran investor dan akun yang dipilih.
- “Hasil panen” masuk lewat penjualan tunai atau pelunasan piutang. Penjualan yang belum dibayar bukan uang masuk.
- “Dana pengelola/pribadi” pada pembelian berarti dibayar dari luar akun usaha; transaksi tetap terlihat sebagai biaya/aset, tetapi saldo kas usaha tidak dikurangi. Bila uang itu harus dikembalikan, catat sebagai talangan/utang yang dapat dibayar dari akun siklus.
- Jika pengelola ingin memasukkan uang ke rekening/kas usaha lalu membelanjakannya dari sana, uangnya harus tercatat sebagai saldo akun dan dialokasikan ke siklus. Kontribusi aset non-tunai dicatat lewat rincian aset, bukan lewat saldo kas.
- Dalam satu siklus, uang investor dan hasil panen masuk ke saldo siklus yang sama. Sistem membedakan asal penerimaan, akun, dan transaksi, tetapi saat ini belum memberi label sumber asal per rupiah pada setiap pengeluaran setelah uang bercampur di akun yang sama.

## Batas dan rekonsiliasi

- Dana investor dan hasil panen dalam siklus yang sama berada dalam buku dana siklus. Aplikasi mencatat asal penerimaan dan akun pembayaran. Pelacakan setiap rupiah belanja ke setoran investor tertentu memerlukan aturan alokasi tambahan.
- Data lama yang sudah direkap berdasarkan omzet perlu dicocokkan dengan penerimaan riil. Migrasi 0061 tidak mengubah rekap lama. Penerimaan lama tanpa tautan petikan atau akun perlu ditelusuri.
- Pengendalian saldo per siklus pada 0057 perlu diaktifkan setelah alokasi dan lokasi cadangan dicocokkan.
- Pembagian akun kas/transfer tersedia untuk pembelian, pengeluaran operasional, penerimaan panen, setoran, pelunasan piutang/talangan dan pembayaran investor. Pengeluaran pembelian dan operasional/panen dapat menggabungkan kas dan cadangan per bagian. Setoran masuk hanya memilih kas/transfer karena itu penerimaan baru, bukan pemakaian cadangan.
- Kontribusi non-tunai memiliki rincian item, pemilik porsi, dan koreksi pembalik. Pemiliknya Pengelola atau investor yang terdaftar di siklus; setelah rekap periode dimulai, kontribusi dikunci agar porsi periode sebelumnya tidak berubah.
- Penutupan siklus menyimpan hak modal dan bagian laba atas kontribusi non-tunai pengelola pada tabel tersendiri.
- Migrasi 0062 menyimpan baris pengeluaran campuran dalam satu transaksi database. Semua formulir lain tetap perlu diperiksa satu per satu bila ditambah sumber pembayaran baru.
