// Generate supabase/verifikasi-migrasi.sql
// Memindai supabase/migrations/*.sql dan menghasilkan query yang memeriksa
// keberadaan objek (tabel, kolom, constraint, function, index, policy, cron)
// yang seharusnya dibuat tiap migrasi. Jalankan hasilnya di SQL Editor,
// lalu kirim hasilnya untuk dibandingkan dengan berkas migrasi.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "supabase", "migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

const stripComments = (s) =>
  s
    .replace(/--[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

const checks = []; // { migrasi, deskripsi, sql }
const seen = new Set();
const fungsiDihapus = new Set();
const keadaanTrigger = new Map();

// Kumpulkan dulu function yang sengaja di-drop migrasi berikutnya
// (mis. log_pengingat_audit dibuat 0003, digantikan audit_perubahan di 0005).
for (const file of files) {
  const sql = stripComments(readFileSync(join(dir, file), "utf8"));
  for (const m of sql.matchAll(/drop\s+function\s+(?:if\s+exists\s+)?(?:public\.)?"?(\w+)"?/gi)) {
    fungsiDihapus.add(m[1]);
  }
  const aksi = [
    ...[...sql.matchAll(/create\s+(?:constraint\s+)?trigger\s+"?(\w+)"?[^;]*?\bon\s+(?:public\.)?"?(\w+)"?/gi)]
      .map((m) => ({ index: m.index, nama: m[1], tabel: m[2], jenis: "create" })),
    ...[...sql.matchAll(/drop\s+trigger\s+(?:if\s+exists\s+)?"?(\w+)"?\s+on\s+(?:public\.)?"?(\w+)"?/gi)]
      .map((m) => ({ index: m.index, nama: m[1], tabel: m[2], jenis: "drop" })),
  ].sort((a, b) => a.index - b.index);
  for (const item of aksi) keadaanTrigger.set(`${item.nama}|${item.tabel}`, item.jenis);
}

function add(migrasi, deskripsi, sql) {
  const key = `${migrasi}|${deskripsi}`;
  if (seen.has(key)) return;
  seen.add(key);
  checks.push({ migrasi, deskripsi, sql });
}

for (const file of files) {
  const versi = file.slice(0, 4);
  const sql = stripComments(readFileSync(join(dir, file), "utf8"));

  // create table
  for (const m of sql.matchAll(
    /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?(\w+)"?/gi,
  )) {
    add(versi, `tabel ${m[1]}`, `to_regclass('public.${m[1]}') is not null`);
  }

  // alter table ... add column / add constraint (per blok alter)
  for (const blok of sql.matchAll(
    /alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(?:public\.)?"?(\w+)"?([\s\S]*?);/gi,
  )) {
    const tabel = blok[1];
    const badan = blok[2];
    for (const c of badan.matchAll(
      /add\s+column\s+(?:if\s+not\s+exists\s+)?"?(\w+)"?/gi,
    )) {
      add(
        versi,
        `kolom ${tabel}.${c[1]}`,
        `exists(select 1 from information_schema.columns where table_schema='public' and table_name='${tabel}' and column_name='${c[1]}')`,
      );
    }
    for (const k of badan.matchAll(/add\s+constraint\s+"?(\w+)"?/gi)) {
      add(
        versi,
        `constraint ${k[1]}`,
        `exists(select 1 from pg_constraint where conname='${k[1]}')`,
      );
    }
  }

  // create [or replace] function
  for (const m of sql.matchAll(
    /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?"?(\w+)"?/gi,
  )) {
    if (fungsiDihapus.has(m[1])) continue;
    add(
      versi,
      `function ${m[1]}`,
      `exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='${m[1]}')`,
    );
  }

  // create index (lewati "create index on ..." tanpa nama — nama auto Postgres)
  for (const m of sql.matchAll(
    /create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?"?(\w+)"?/gi,
  )) {
    if (m[1].toLowerCase() === "on") continue;
    add(
      versi,
      `index ${m[1]}`,
      `exists(select 1 from pg_indexes where schemaname='public' and indexname='${m[1]}')`,
    );
  }

  // create policy
  for (const m of sql.matchAll(
    /create\s+policy\s+"?(\w+)"?\s+on\s+(?:public\.)?"?(\w+)"?/gi,
  )) {
    add(
      versi,
      `policy ${m[1]} pada ${m[2]}`,
      `exists(select 1 from pg_policies where schemaname='public' and tablename='${m[2]}' and policyname='${m[1]}')`,
    );
  }

  // create trigger (trigger adalah bagian penting untuk perlindungan ledger)
  for (const m of sql.matchAll(
    /create\s+(?:constraint\s+)?trigger\s+"?(\w+)"?[^;]*?\bon\s+(?:public\.)?"?((?!public\b)\w+)"?/gi,
  )) {
    if (keadaanTrigger.get(`${m[1]}|${m[2]}`) === "drop") continue;
    add(
      versi,
      `trigger ${m[1]} pada ${m[2]}`,
      `exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='${m[2]}' and tg.tgname='${m[1]}')`,
    );
  }

  // Trigger yang dibuat lewat EXECUTE FORMAT tidak cocok dengan pola statis.
  // Verifikasi tabel dari array FOREACH jika tersedia.
  for (const m of sql.matchAll(
    /execute\s+format\(\s*'create\s+trigger\s+(\w+)[^']*?\bon\s+public\.%I/gi,
  )) {
    const trigger = m[1];
    const daftar = sql.match(/foreach\s+\w+\s+in\s+array\s+array\[([\s\S]*?)\]\s+loop/i);
    if (!daftar) continue;
    for (const tabel of daftar[1].matchAll(/'([\w]+)'/g)) {
      add(
        versi,
        `trigger ${trigger} pada ${tabel[1]}`,
        `exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='${tabel[1]}' and tg.tgname='${trigger}')`,
      );
    }
  }

  // cron.schedule('nama', ...)
  for (const m of sql.matchAll(/cron\.schedule\(\s*'([^']+)'/g)) {
    add(
      versi,
      `cron job ${m[1]}`,
      `exists(select 1 from cron.job where jobname='${m[1]}')`,
    );
  }

  // insert/update data tidak diverifikasi (bukan objek skema)
}

const out = `-- Verifikasi migrasi Supabase — digenerate otomatis
-- Jalankan di SQL Editor, lalu kirim hasilnya (kolom ok = false berarti
-- objek dari migrasi tsb BELUM ada di database).
select migrasi, deskripsi, ok from (
${checks.map((c) => `  select '${c.migrasi}' as migrasi, '${c.deskripsi.replace(/'/g, "''")}' as deskripsi, (${c.sql}) as ok`).join("\n  union all\n")}
) t order by migrasi, deskripsi;
`;

writeFileSync(join(root, "supabase", "verifikasi-migrasi.sql"), out);
console.log(`${checks.length} cek dari ${files.length} file migrasi -> supabase/verifikasi-migrasi.sql`);
