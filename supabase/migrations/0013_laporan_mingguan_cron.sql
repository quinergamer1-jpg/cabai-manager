-- Migration: Jadwal otomatis Laporan Mingguan ke Telegram
-- Setiap Senin 19:00 WIB (12:00 UTC) memanggil Edge Function laporan-mingguan.
--
-- PRASYARAT (sekali saja di Dashboard Supabase):
--   Database → Extensions → aktifkan "pg_cron" dan "pg_net".
--
-- Function laporan-mingguan di-deploy dengan --no-verify-jwt, jadi cukup apikey.
-- CARA PAKAI: SQL Editor, setelah 0012.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Hapus jadwal lama bila sudah ada, lalu pasang ulang (idempotent)
select cron.unschedule('laporan-mingguan-senin-1900-wib')
where exists (select 1 from cron.job where jobname = 'laporan-mingguan-senin-1900-wib');

select cron.schedule(
  'laporan-mingguan-senin-1900-wib',
  '0 12 * * 1',
  $cmd$
  select net.http_post(
    url := 'https://fzvmnirvhbudoscvairo.supabase.co/functions/v1/laporan-mingguan',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_rRJuvSONe-Yfhj5g10eKDg_6kcMsUAJ'
    ),
    body := '{}'::jsonb
  ) as request_id;
  $cmd$
);
