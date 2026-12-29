-- Migration: pekerja menjadi master global lintas siklus
-- Sebelumnya pekerja.siklus_id NOT NULL -> setiap siklus baru harus input
-- ulang orang yang sama (duplikat, riwayat terfragmentasi).
-- Sekarang: satu baris per orang. Siklus/lahan tetap tercatat di absensi
-- (absensi.siklus_id, absensi.petak_id, absensi.petikan_id).
-- Nilai siklus_id lama dibiarkan sebagai info "siklus asal"; pekerja baru
-- diinput dengan siklus_id NULL (global).
alter table pekerja
  alter column siklus_id drop not null;
