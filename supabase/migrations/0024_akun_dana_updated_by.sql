-- 0024_akun_dana_updated_by.sql
-- Memperbaiki error 42703: record "new" has no field "updated_by" pada trigger audit_log.

ALTER TABLE akun_dana
  ADD COLUMN IF NOT EXISTS updated_by uuid;
