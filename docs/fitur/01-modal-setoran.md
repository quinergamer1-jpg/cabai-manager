# Fitur 01: Modal dan setoran

## Tujuan
Mencatat kebutuhan modal, aset, janji setor, setoran tiap investor, dan porsi.

## Data
- `siklus`: kebutuhan_modal, aset_nilai, batas status dana, batas penetapan.
- `investor`: nama, status, token read-only (hash), catatan.
- `janji_setor`: tahap, jumlah janji, tanggal jatuh tempo.
- `setoran`: investor, tahap, tanggal, jumlah, cara bayar, kuitansi_no, bukti_ref.

## Layar
- Modal: kebutuhan modal (default 12.559.000), aset (default 2.259.000), kebutuhan tunai (otomatis), daftar investor, porsi.
- Detail investor: janji setor per tahap, setoran diterima, sisa janji, status.
- Form setoran: investor, tahap, tanggal, jumlah, cara bayar, bukti.

## Aturan
- Kebutuhan tunai = kebutuhan modal − aset.
- Setoran ditolak bila total setoran melebihi kebutuhan tunai.
- Porsi sementara (sebelum 7 Feb 2027) = setoran ÷ kebutuhan modal.
- Porsi final (sesudah 7 Feb 2027) = setoran ÷ modal proyek (aset + setoran diterima).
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
- [ ] Porsi sementara dan final dihitung sesuai tanggal.
- [ ] Kuitansi terbentuk dengan nomor urut tanpa celah.
- [ ] Status tidak_melunasi muncul setelah 7 Feb 2027.
