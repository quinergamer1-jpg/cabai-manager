-- Ambang status dana 75% adalah nilai awal untuk siklus baru.
-- Nilai dapat disesuaikan per siklus mengikuti kesepakatan kerja sama.
alter table siklus
  alter column persen_minimum_dana set default 7500;

alter table siklus
  drop constraint if exists siklus_persen_minimum_dana_check;

alter table siklus
  add constraint siklus_persen_minimum_dana_check
  check (persen_minimum_dana between 100 and 10000);
