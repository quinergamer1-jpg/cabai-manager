# Roadmap & Progres Pekerjaan Cabai Manager

Daftar urutan pekerjaan MVP berdasarkan `PRD_Aplikasi_Cabai.md` dan `docs/fitur/*.md`.

## Tahap 1: Fondasi
- [x] Skema database Supabase & RLS (`supabase/migrations/0001_init.sql`, `0002_grants.sql`)
- [x] `packages/core`: rumus MoU, cadangan, periode, operasional + 10/10 tes lulus (`tests/fixtures/contoh-uji.json`)
- [x] Akun Pengelola Supabase Auth + tabel `pengguna`

## Tahap 2: Aplikasi Inti (`apps/mobile`)
- [x] Login Pengelola (`LoginScreen.tsx`)
- [x] Beranda live (`BerandaScreen.tsx`)
- [x] Modal & Setoran (`ModalScreen.tsx`) — investor, setoran, status dana (ambang default 75%), porsi sementara/final
- [x] Catat Operasional (`CatatScreen.tsx`) — beli produk, stok & koreksi, semprot/kocor/pupuk adaptif, petik/panen, piutang, pengamatan
- [x] Periode & Cadangan (`PeriodeScreen.tsx`) — rekap periode, masuk/keluar cadangan, penundaan, kunci periode
- [x] Petak / Lahan (`PetakScreen.tsx`) & integrasi opsional ke `CatatScreen`
- [x] Pekerja & Absensi (`PekerjaScreen.tsx`) — upah harian/borongan, pelunasan upah

## Tahap 3: Bot Telegram & Laporan Otomatis
- [x] Bot Telegram webhook (`supabase/functions/telegram-bot/index.ts`) — `/siklus`, `/stok`, `/hpp`, `/topproduk`, `/biaya`, `/kendala`, `/saldo`, `/status`, `/laporan`, `/semprot`, `/kocor`, `/pupuk`, `/beli`, `/panen`
- [x] Laporan Mingguan Otomatis (`supabase/functions/laporan-mingguan/index.ts`)
- [x] Jadwal Cron Senin 19.00 WIB & Keep-Alive Supabase tiap 3 hari (`.github/workflows/laporan-mingguan.yml`, `keep-alive.yml`)
- [ ] Mode Offline SQLite + Outbox sinkronisasi (ditunda sampai fitur layar selesai)

## Tahap 4: Penutupan, Dokumen & Investor
- [x] Tautan Read-Only Investor (`investor-view` Edge Function + `InvestorViewScreen.tsx` + Buat/Cabut Tautan di `ModalScreen.tsx`)
- [x] Tutup Siklus (`docs/fitur/09-tutup-siklus-dokumen.md`) — wizard tutup siklus 5 langkah, sisa cadangan untuk modal, bagi hasil 40:60, kunci siklus (`TutupSiklusScreen.tsx`)
- [x] Penghentian Panen, Talangan & Gagal Total (`docs/fitur/08-penghentian-talangan-gagal.md`) — `KhususScreen.tsx`
- [x] Pengaturan, Log Audit & Ekspor CSV (`docs/fitur/11-pengaturan-akses.md`) — `PengaturanScreen.tsx`, `LogAuditScreen.tsx`

## Tahap 5: Uji & Rilis
- [ ] Uji lapangan data nyata satu siklus
- [ ] Build APK Android (`eas build -p android --profile preview`)
