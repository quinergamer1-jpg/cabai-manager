-- Migration: Interval jadwal pengingat per siklus (bisa diatur di Pengaturan)
-- NULL = pakai default (kocor 7, semprot darurat 3, semprot nutrisi 10, pupuk susulan 7)
--
-- CARA PAKAI: SQL Editor, setelah 0011.

alter table siklus add column if not exists jadwal_kocor_hari int;
alter table siklus add column if not exists jadwal_semprot_darurat_hari int;
alter table siklus add column if not exists jadwal_semprot_nutrisi_hari int;
alter table siklus add column if not exists jadwal_pupuk_susulan_hari int;
