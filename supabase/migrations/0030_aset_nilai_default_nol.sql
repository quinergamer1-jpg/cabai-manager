-- Migration: aset_nilai tidak lagi punya default
--
-- MASALAH: siklus.aset_nilai default 2.259.000 (sisa schema awal) sehingga
-- setiap siklus baru otomatis menganggap ada aset pengelola non-tunai —
-- padahal aset hanya boleh diisi bila memang ada (boleh 0/kosong).
--
-- Efek: kebutuhan_tunai (generated) = kebutuhan_modal - aset_nilai.
-- Dengan aset 0, seluruh modal dibiayai setoran investor tunai.
--
-- CARA PAKAI: SQL Editor, setelah 0029.

alter table siklus alter column aset_nilai set default 0;

-- Kosongkan nilai default lama pada siklus yang ada. Bila suatu siklus
-- memang punya aset non-tunai nyata, isi ulang lewat Edit siklus di aplikasi.
update siklus set aset_nilai = 0;
