-- Migration 0042: nomor nota pembelian per siklus
-- Satu nota multi-produk berbagi kelompok_id + nomor_nota yang sama.
-- Baris lama di-backfill: baris satu kelompok dapat nomor urut per siklus.

alter table pembelian add column if not exists nomor_nota integer;

-- Backfill: kelompok yang sudah ada dapat nomor urut per siklus
with grp as (
  select kelompok_id, siklus_id, min(tanggal) as tgl, min(created_at) as crt
  from pembelian
  where kelompok_id is not null
  group by kelompok_id, siklus_id
),
numbered as (
  select kelompok_id, row_number() over (partition by siklus_id order by tgl, crt) as n
  from grp
)
update pembelian p
set nomor_nota = n.n
from numbered n
where p.kelompok_id = n.kelompok_id;

-- Baris tanpa kelompok (pembelian tunggal lama / via bot): tiap baris = 1 nota
with single_rows as (
  select id, siklus_id, tanggal, created_at,
         row_number() over (partition by siklus_id order by tanggal, created_at) as n
  from pembelian
  where kelompok_id is null and nomor_nota is null
)
update pembelian p
set nomor_nota = s.n
from single_rows s
where p.id = s.id;
