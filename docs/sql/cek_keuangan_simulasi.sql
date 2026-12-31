-- Baca-saja. Jalankan seluruh pernyataan ini di SQL Editor Supabase.
-- Satu baris per siklus. Angka agregat, tanpa nama investor atau nomor rekening.
with setoran_siklus as (
  select i.siklus_id, count(distinct i.id) jumlah_investor,
         coalesce(sum(s.jumlah), 0) setoran,
         count(s.id) filter (where s.akun_id is null) setoran_tanpa_akun
  from public.investor i left join public.setoran s on s.investor_id = i.id
  where i.deleted_at is null group by i.siklus_id
), lahan as (
  select siklus_id, count(*) jumlah_petak, coalesce(sum(luas_m2),0) luas_m2
  from public.petak where deleted_at is null group by siklus_id
), panen as (
  select siklus_id, count(*) jumlah_petik, sum(omzet) omzet,
         count(*) filter (where periode_id is null) belum_direkap
  from public.petikan group by siklus_id
), biaya as (
  select siklus_id, count(*) jumlah_biaya,
         coalesce(sum(total) filter (where status_anggaran in ('dalam_pagu','disetujui')),0) biaya_disetujui,
         coalesce(sum(total) filter (where status_anggaran = 'belum_disetujui'),0) biaya_menunggu,
         count(*) filter (where periode_id is null and status_anggaran in ('dalam_pagu','disetujui')) belum_direkap,
         count(*) filter (where sumber_dana = 'kas' and akun_id is null) kas_tanpa_akun
  from public.pengeluaran group by siklus_id
), beli as (
  select siklus_id, count(*) jumlah_baris, coalesce(sum(total),0) total,
         count(*) filter (where sumber_dana = 'kas' and akun_id is null) kas_tanpa_akun
  from public.pembelian
  where void_untuk_kelompok_id is null
  group by siklus_id
), cadangan as (
  select siklus_id, sum(case when jenis = 'masuk' then jumlah else -jumlah end) saldo,
         count(*) filter (where akun_id is null) tanpa_akun
  from public.cadangan_mutasi group by siklus_id
)
select s.id siklus_id, s.nama, s.status, s.kebutuhan_modal, s.aset_nilai, s.kebutuhan_tunai,
       coalesce(i.jumlah_investor,0) jumlah_investor, coalesce(i.setoran,0) setoran_tercatat,
       coalesce(i.setoran_tanpa_akun,0) setoran_tanpa_akun,
       coalesce(l.jumlah_petak,0) jumlah_petak, coalesce(l.luas_m2,0) luas_m2,
       coalesce(p.jumlah_petik,0) jumlah_petik, coalesce(p.omzet,0) omzet,
       coalesce(p.belum_direkap,0) petikan_belum_rekap,
       coalesce(b.biaya_disetujui,0) biaya_disetujui, coalesce(b.biaya_menunggu,0) biaya_menunggu,
       coalesce(b.belum_direkap,0) biaya_belum_rekap, coalesce(b.kas_tanpa_akun,0) biaya_kas_tanpa_akun,
       coalesce(d.jumlah_baris,0) baris_pembelian, coalesce(d.total,0) total_pembelian,
       coalesce(d.kas_tanpa_akun,0) pembelian_kas_tanpa_akun,
       coalesce(c.saldo,0) saldo_cadangan_ledger, coalesce(c.tanpa_akun,0) mutasi_cadangan_tanpa_akun
from public.siklus s
left join setoran_siklus i on i.siklus_id = s.id
left join lahan l on l.siklus_id = s.id
left join panen p on p.siklus_id = s.id
left join biaya b on b.siklus_id = s.id
left join beli d on d.siklus_id = s.id
left join cadangan c on c.siklus_id = s.id
order by s.created_at desc;
