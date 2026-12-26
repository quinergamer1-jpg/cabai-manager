-- Interval pengingat panen per siklus, dihitung dari petikan terakhir.
alter table siklus
  add column if not exists jadwal_petik_hari integer not null default 5;

alter table siklus
  drop constraint if exists siklus_jadwal_petik_hari_check;

alter table siklus
  add constraint siklus_jadwal_petik_hari_check
  check (jadwal_petik_hari > 0);
