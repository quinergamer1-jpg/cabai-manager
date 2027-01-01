# Fitur 01: Modal dan setoran

## Tujuan
Mencatat kebutuhan modal, aset, janji setor, setoran tiap investor, dan porsi.

## Data
- `siklus`: kebutuhan_modal, aset_nilai, batas status dana, batas penetapan.
- `kontribusi_non_tunai.investor_id`: pemilik bobot kontribusi; kosong berarti Pengelola, terisi berarti investor tersebut. Harus disetujui pihak terkait dan dicatat dengan nilai serta bukti/uraian.
- `investor`: nama, status, token read-only (hash), catatan.
- `janji_setor`: tahap, jumlah janji, tanggal jatuh tempo.
- `setoran`: investor, tahap, tanggal, jumlah, cara bayar, kuitansi_no, bukti_ref.

## Layar
- Modal: kebutuhan modal (default 12.559.000), aset (default 2.259.000), kebutuhan tunai (otomatis), daftar investor, porsi.
- Setiap aset non-tunai dapat dicatat atas nama Pengelola atau investor. Porsi investor memakai setoran tunai ditambah aset atas namanya, tanpa menghitung aset itu dua kali.
- Rincian kontribusi yang keliru dikoreksi dari UI dengan pembalik dan baris pengganti dalam satu transaksi database; baris lama tetap menjadi riwayat. Total `siklus.aset_nilai` diselaraskan dari ledger kontribusi.
- Perubahan langsung `siklus.aset_nilai` yang tidak cocok dengan jumlah ledger ditolak oleh database.
- Baris ledger kontribusi non-tunai tidak boleh diedit atau dihapus langsung; koreksi selalu menambah entri pembalik dan pengganti.
- Detail investor: janji setor per tahap, setoran diterima, sisa janji, status.
- Form setoran: investor, tahap, tanggal, jumlah, cara bayar, bukti.

## Aturan
- Kebutuhan tunai = kebutuhan modal − aset.
- Setoran ditolak bila total setoran melebihi kebutuhan tunai.
- Porsi berjalan = kontribusi diakui pihak (setoran tunai + aset non-tunai atas nama pihak) ÷ modal aktual tercatat (total setoran tunai + seluruh aset non-tunai).
- Koreksi kontribusi ditolak setelah rekap dimulai atau siklus ditutup. Koreksi harus menjaga total aset non-tunai tidak negatif dan total modal tidak melebihi kebutuhan modal.
- Sebelum tanggal batas, porsi diberi label sementara karena dapat berubah jika setoran/aset baru dicatat. Progres target pendanaan tetap dihitung terpisah dari kebutuhan tunai.
- Status investor: aktif, ahli_waris (fase kedua), tidak_melunasi (setelah 7 Feb 2027 dan belum lunas).
- Jadwal default gabungan: tahap 1 Rp2.000.000 (5 Jan 2027), tahap 2 Rp4.150.000 (20 Jan 2027), tahap 3 Rp4.150.000 (7 Feb 2027).
- Setoran sah: kuitansi yang ditandatangani pengelola, atau transfer masuk rekening usaha (MoU 15 ayat 2).

## Kuitansi
- PDF dengan nomor urut, tanggal, nama investor, jumlah, cara bayar, dan kolom tanda tangan pengelola.
- Dibuat otomatis, ditandatangani manual.

## Status dana (MoU 4)
- Hitung persen terkumpul dari kebutuhan tunai.
- Ambang default 75% (Rp7.725.000) per 7 Feb 2027; ambang dapat dikoreksi per siklus mengikuti kesepakatan tertulis kerja sama tersebut.
- Dana mencapai ambang siklus: jalur (a) MoU 4 ayat 1, otomatis berdasarkan ambang tersimpan. Untuk MoU saat ini, aplikasi menampilkan "Dana minimal 75%: jumlah tanaman 1.400, pupuk susulan dihemat".
- Dana di bawah ambang siklus: jalur (b) MoU 4 ayat 1, manual. Aplikasi menampilkan status "Dana di bawah ambang" dan kolom catatan keputusan. Keputusan (jumlah tanaman dikurangi atau rencana dibahas ulang) dicatat pengelola dengan bukti tertulis. Tidak ada perubahan data otomatis.

## Pengingat
- 3 hari sebelum jatuh tempo, ke investor yang belum lunas (lewat bot).

## Kriteria terima
- [ ] Setoran di atas sisa ditolak.
- [ ] Porsi berjalan memakai modal aktual dan aset pihak yang tepat; progres target pendanaan tampil terpisah.
- [ ] Kuitansi terbentuk dengan nomor urut tanpa celah.
- [ ] Status tidak_melunasi muncul setelah 7 Feb 2027.
