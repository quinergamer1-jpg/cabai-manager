-- Migration: 0035_jadwal_penyiraman.sql
-- Tujuan: melengkapi jadwal aktivitas — penyiraman/irigasi adalah satu-satunya
-- aktivitas berulang baru yang masuk akal punya interval (penyiangan,
-- pemangkasan, penanaman, penaburan bersifat insidental, bukan periodik).
--
-- NULL = pengingat penyiraman nonaktif (opt-in, tidak seperti jadwal
-- pupuk/semprot yang punya default).

alter table siklus
  add column if not exists jadwal_penyiraman_hari int
  check (jadwal_penyiraman_hari is null or jadwal_penyiraman_hari > 0);
