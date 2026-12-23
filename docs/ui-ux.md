# UI/UX

## 1. Prinsip
- Input cepat, kurang dari 3 ketukan untuk kegiatan yang sering (semprot, petik, hadir).
- Tombol besar, minimal 48 px. Teks minimal 16 px. Kontras cukup untuk dibaca di lapangan.
- Nilai default diisi otomatis: tanggal hari ini, produk dan dosis terakhir, cuaca terakhir.
- Angka rupiah tampil `Rp12.559.000`. Input angka otomatis diberi titik saat diketik.
- Kolom yang dihitung ditampilkan abu-abu dan tidak bisa diedit.
- Setiap layar punya keadaan kosong, keadaan loading, dan keadaan error dengan pesan jelas.
- Hapus selalu lewat konfirmasi.
- Tanpa tabel lebar di layar HP. Pakai kartu atau daftar bertumpuk.

## 2. Navigasi
Pengelola: bar bawah dengan 5 menu utama.
1. **Beranda**
2. **Catat** (tombol tengah besar): menu cepat untuk Semprot, Kocor, Pupuk, Beli, Petik, Hadir, Keluar cadangan, Pengamatan
3. **Modal**
4. **Periode**
5. **Lainnya**: Cadangan, Laporan, Pekerja, Produk, Pengaturan, Tutup siklus, Log

Karyawan: bar bawah dengan 2 menu: Catat dan Absensi. Tidak ada akses ke Modal, Periode, Cadangan, Laporan.

Investor (web read-only): halaman tunggal dengan tab Ringkasan, Petikan, Aktivitas, Laporan.

## 3. Daftar layar

| Layar | Isi utama | Tombol utama |
|---|---|---|
| Beranda | Kas, cadangan, modal kembali, petikan terakhir, pengingat hari ini | Catat |
| Catat (menu) | Kartu besar untuk tiap jenis catatan | Pilih jenis |
| Form semprot | Produk, dosis, volume air, jumlah habis, petak, cuaca | Simpan |
| Form kocor | Produk, dosis, petak, cuaca | Simpan |
| Form pupuk | Produk, dosis, petak, jumlah habis | Simpan |
| Form beli | Tanggal, supplier, produk, jumlah, satuan, harga, ongkir, sumber dana | Simpan |
| Form petik | Tanggal, kg, grade, harga per kg, pembeli | Simpan |
| Form hadir | Pekerja, tanggal, kegiatan, jumlah hari | Simpan |
| Form keluar cadangan | Petikan ke-n, jumlah, untuk apa, tanggal | Simpan |
| Form pengamatan | Jenis, tingkat, petak, tindakan, foto (Telegram) | Simpan |
| Modal | Kebutuhan, aset, tunai, daftar investor, porsi | Tambah investor, Catat setoran |
| Detail investor | Janji setor per tahap, setoran, status, kuitansi | Catat setoran, Cetak kuitansi |
| Periode | Daftar rekap per nomor periode | Buat rekap |
| Detail periode | Kas, cadangan, pengembalian, laba, bagian tiap pihak | Kunci periode |
| Cadangan | Saldo, masuk, keluar, riwayat per petikan | Catat keluar |
| Laporan | Pilih jenis laporan dan periode, pratinjau, unduh | Unduh |
| Tutup siklus | Wizard 5 langkah (lihat fitur 09) | Lanjut, Kunci |
| Pengaturan | Persen cadangan, batas cadangan, akun, pengganti, bot | Simpan |
| Log | Riwayat perubahan dengan filter | — |

## 4. Komponen
- Kartu ringkasan: judul kecil abu-abu, angka besar tebal.
- Baris kv: label kiri, nilai kanan (untuk HP, label di atas nilai).
- Bar keadaan: hijau untuk tersinkron, kuning untuk menunggu, merah untuk gagal.
- Tag: "Balik modal", "Untung bersih", "Belum ada data", "Perlu keputusan", "Kurang tertutup".
- Dialog konfirmasi dengan dua tombol: Batal (sekunder) dan aksi (utama).

## 5. Pesan standar (Bahasa Indonesia)
- Keadaan kosong: "Belum ada [jenis]. Tekan + untuk menambah."
- Gagal sinkron: "Belum terkirim. Akan dicoba lagi saat online."
- Setoran melebihi sisa: "Setoran dibatasi sampai [nilai]."
- Stok kurang: "Stok [produk] hanya [nilai]. Kurangi jumlah."
- Pengeluaran di luar anggaran: "Perlu persetujuan tertulis investor."
- Siklus terkunci: "Siklus sudah ditutup. Data tidak bisa diubah."

## 6. Aksesibilitas
- Ukuran font bisa diatur di Pengaturan (normal, besar).
- Warna tidak jadi satu-satunya penanda. Pakai teks atau ikon juga.
- Mode gelap mengikuti perangkat.

## 7. Tampilan investor (web)
- Mobile dulu. Satu kolom.
- Tidak ada login. Token ada di tautan.
- Angka tampil sama dengan aplikasi pengelola.
- Informasi investor lain: hanya total, tanpa nama.
