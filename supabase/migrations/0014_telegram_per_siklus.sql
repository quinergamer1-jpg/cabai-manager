-- Migration: Routing Telegram per siklus
-- chat_telegram.siklus_id menentukan laporan/notifikasi siklus mana yang
-- diterima sebuah grup/DM. NULL = ikuti siklus investor (bila peran=investor)
-- atau semua siklus (bila peran=pengelola).
--
-- CARA PAKAI: SQL Editor, setelah 0013.

alter table chat_telegram
  add column if not exists siklus_id uuid references siklus(id);

create index if not exists chat_telegram_siklus_idx on chat_telegram (siklus_id);

-- Backfill: chat investor mengikuti siklus investornya
update chat_telegram c
set siklus_id = i.siklus_id
from investor i
where c.investor_id = i.id
  and c.siklus_id is null;
