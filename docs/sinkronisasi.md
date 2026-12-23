# Sinkronisasi offline

## 1. Penyimpanan lokal (HP)
- SQLite (expo-sqlite) menyimpan semua tabel yang relevan.
- Tabel `outbox`: `id`, `tabel`, `record_id`, `aksi`, `payload` (JSON), `status`, `percobaan`, `dibuat_at`, `terkirim_at`.

## 2. Penulisan
- Setiap penyimpanan dilakukan dalam satu transaksi: tulis ke tabel dan tulis ke outbox.
- Semua ID dibuat di HP sebagai UUID v4 sebelum disimpan. Ini membuat pengiriman ulang aman.

## 3. Pengiriman (push)
- Berjalan saat online dan saat aplikasi dibuka.
- Berurutan menurut `dibuat_at`.
- Setiap entri dikirim dengan `upsert` berdasarkan `id`, sehingga pengiriman ulang tidak membuat duplikat.
- Berhasil: status `terkirim`.
- Gagal jaringan: percobaan ditambah, dicoba lagi dengan jeda 30 detik, lalu 5 menit, lalu 30 menit.
- Gagal validasi server (misal siklus sudah ditutup): status `gagal`, tampilkan di layar Sinkronisasi dengan alasan.

## 4. Penarikan (pull)
- Ambil perubahan dari server dengan filter `updated_at > cursor_terakhir`.
- Cursor disimpan per tabel.
- Data ledger dari bot juga masuk lewat pull.

## 5. Aturan konflik
| Jenis data | Aturan |
|---|---|
| Ledger (setoran, pembelian, aplikasi, petikan, pengeluaran, mutasi cadangan, talangan) | Hanya tambah. Tidak ada konflik karena ID unik. |
| Data master (produk, pekerja, petak, investor) | Last-write-wins berdasarkan `updated_at`. Setiap penimpaan dicatat di `audit_log`. |
| Siklus | Hanya server yang menutup siklus. Perubahan dari HP ke siklus tertutup ditolak. |

## 6. Indikator di aplikasi
- Hijau: semua tersinkron.
- Kuning: "Menunggu N data".
- Merah: "N data gagal. Ketuk untuk melihat."

## 7. Batas dan risiko
- Jika HP hilang sebelum sinkron, data di HP itu hilang. Mitigasi: sinkron minimal sekali sehari, dan tombol ekspor CSV.
- Pengelola diingatkan untuk sinkron jika outbox belum kosong lebih dari 24 jam.

## 8. Uji wajib
- Penulisan saat offline, lalu online: data muncul di server tanpa duplikat.
- Kirim ulang entri yang sama dua kali: server hanya punya satu baris.
- Siklus tertutup di server, lalu HP mencoba ubah: ditolak dan tampil di log.
