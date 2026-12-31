# Fitur 06: Dana pemeliharaan (cadangan) dan kas

## Tujuan
Memisahkan kas utama dan dana pemeliharaan, dengan riwayat yang jelas per petikan.

## Data
- `cadangan_mutasi`: tanggal, periode, jenis (masuk, keluar), jumlah, saldo_sesudah, pengeluaran_id, keterangan.
- `pengeluaran`: lihat skema.

## Layar
- Cadangan: saldo sekarang, total masuk, total keluar, kurang tertutup, riwayat per periode.
- Form keluar cadangan: petikan ke-n (atau periode), tanggal, jumlah, untuk apa, bukti.
- Kas: kas tersedia per periode, pengeluaran dari kas, saldo kas.

## Aturan
- Masuk cadangan = min(70% × kas tersedia, batas − saldo sebelum). Batas default Rp1.000.000. Persen dan batas bisa diubah di Pengaturan.
- Persen dan batas berlaku sebelum dan sesudah modal kembali penuh (keputusan pengelola).
- Setelah cadangan penuh, tidak ada masuk sampai cadangan dipakai.
- Keluar cadangan = min(jumlah, saldo). Sisa yang tidak tertutup dicatat sebagai kurang.
- Keluar cadangan diikat ke periode. Kartu periode menampilkan keluar dan masuk.
- Mutasi cadangan hanya ditambah. Koreksi lewat entri pembalik.

## Lokasi penyimpanan

- Cadangan merupakan alokasi dari saldo fisik kas, bank, atau dompet elektronik. Menandai cadangan tidak memindahkan uang.
- Pada rekap periode, pilih akun tempat dana disimpan. Penarikan langsung memilih akun tempat uang diambil dan mencatat kas keluar bersama mutasi cadangan.
- Pindahkan cadangan antar-akun melalui rincian lokasi setelah uang benar-benar dipindahkan. Kedua sisi transfer dan perubahan lokasi dicatat bersama. Biaya admin dicatat terpisah.
- Pembelian dan pembayaran dari cadangan memilih akun penyimpan. Pembayaran mengurangi cadangan serta saldo fisik akun.
- Di Periode dan Akun Dana tersedia rincian lokasi per siklus. Mutasi lama tanpa akun perlu dicocokkan dengan bukti nyata. Satu mutasi dapat ditempatkan di beberapa akun.
- Keterangan lokasi dapat diperbaiki selama siklus terbuka. Perubahan keterangan tidak mengubah ledger uang.
- Jika masih ada mutasi tanpa lokasi, saldo per akun belum dapat dipastikan. Jangan menganggap saldo cadangan sebagai uang tambahan.
- Migrasi 0056 menambah pencatatan lokasi tanpa menebak lokasi data lama. Cocokkan data lama dengan catatan kas dan rekening sebelum menggunakan cadangan.

## Buku dana per siklus

- Satu akun fisik dapat menyimpan dana beberapa siklus. Buku pembantu mencatat saldo masing-masing siklus pada akun tersebut, cadangan, serta saldo tersedia.
- Saldo awal akun dan arus tanpa siklus tetap belum dialokasikan sampai pengelola mencatat alokasinya. Alokasi tidak memindahkan uang fisik.
- Di Modal → Akun Dana atau Periode, buka Buku dana per siklus. Cocokkan saldo fisik, catat alokasi, dan lengkapi lokasi cadangan lama.
- Setelah pencocokan, aktifkan kontrol. Sistem memeriksa saldo akun dan saldo per siklus pada pencatatan berikutnya. Siklus lain tidak otomatis menjadi sumber pembayaran.
- Aktivasi ditolak jika ada arus fisik tanpa akun, lokasi cadangan belum lengkap, saldo negatif, atau cadangan melebihi saldo siklus. Koreksi catatan lama mengikuti bukti dan entri pembalik.
- Pembayaran dari cadangan perlu akun fisik serta mutasi cadangan. Sebagian alur pembayaran lama masih terdiri dari beberapa permintaan. Jika terputus, cocokkan pembayaran dan mutasinya sebelum mencoba ulang.

## Kas dan cadangan dalam satu laporan
- Laporan kas menampilkan kas utama dan saldo cadangan terpisah, lalu totalnya.

## Kriteria terima
- [ ] Masuk cadangan berhenti di batas.
- [ ] Setelah dipakai, masuk cadangan berlanjut sesuai persen.
- [ ] Keluar melebihi saldo ditolak atau dicatat kurang.
- [ ] Setiap keluar terikat ke periode dan tampil di kartu periode.
# Pengaturan cadangan per siklus

Persentase dan batas saldo dapat diatur per siklus. Setelah seluruh hak modal dialokasikan, pilihan bawaan memakai nominal maksimal Rp1.000.000 per periode, dibatasi sisa ruang saldo. Pengelola dapat memilih persentase sebagai gantinya. Status pembayaran nyata tetap dicatat terpisah dari hak rekap.
