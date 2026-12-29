-- Migration 0039: peran chat_telegram 'bukti' untuk grup Bukti Lapangan
-- Foto auto-stamp & bukti TTD upah diarahkan ke grup ini oleh kirim-foto-telegram.
-- Grup 'bukti' tetap bisa menjalankan perintah bot non-investor.

alter table chat_telegram drop constraint if exists chat_telegram_peran_check;

alter table chat_telegram
  add constraint chat_telegram_peran_check
  check (peran in ('pengelola', 'karyawan', 'investor', 'bukti'));
