// supabase/functions/laporan-kejadian/index.ts
// Laporan per kejadian ke grup investor & pengelola (cron tiap 10 menit).
// Mode "cek_harian" (cron 08.00 WIB): peringatan dini proaktif.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { formatTanggalLengkap } from "../../../packages/core/src/tanggal.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Ambang pengeluaran cadangan yang wajib dikabarkan (MoU/fitur 10)
const AMBANG_CADANGAN_KELUAR = 500_000;
// Ambang peringatan dini harian
const AMBANG_CADANGAN_MIN = 500_000;
const HST_MODAL_LAMBAT = 90;
const BATAS_UTANG_TUA_HARI = 30;
// Upah dianggap jatuh tempo setelah sekian hari belum lunas
const BATAS_UPAH_HARI = 6;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function formatRp(n: number): string {
  return "Rp" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

async function kirimPesan(chatId: number, text: string): Promise<void> {
  if (!TELEGRAM_BOT_TOKEN) return;
  await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
}

type Chat = { chat_id: number; siklus_id: string | null; investor_id: string | null };

// Petakan tiap chat ke daftar siklus yang boleh dilihatnya.
// Pola sama dengan laporan-mingguan: siklus_id -> investor -> semua siklus.
async function petaTargetChat(
  chatList: Chat[],
  siklusList: { id: string }[],
): Promise<Map<number, Set<string>>> {
  const invIds = [...new Set(chatList.map((c) => c.investor_id).filter(Boolean))] as string[];
  const { data: invRows } = invIds.length
    ? await supabase.from("investor").select("id, siklus_id").in("id", invIds)
    : { data: [] as { id: string; siklus_id: string | null }[] };
  const invSiklus = new Map((invRows ?? []).map((r) => [r.id, r.siklus_id]));
  const semua = new Set(siklusList.map((s) => s.id));
  const peta = new Map<number, Set<string>>();
  for (const c of chatList) {
    if (c.siklus_id) peta.set(c.chat_id, new Set([c.siklus_id]));
    else if (c.investor_id && invSiklus.get(c.investor_id))
      peta.set(c.chat_id, new Set([invSiklus.get(c.investor_id)!]));
    else peta.set(c.chat_id, semua);
  }
  return peta;
}

// Kirim pesan ke semua chat yang menargetkan siklus ini, lalu tandai dilaporkan.
async function kabarkan(
  peta: Map<number, Set<string>>,
  siklusId: string,
  teks: string,
): Promise<number> {
  let terkirim = 0;
  for (const [chatId, targets] of peta) {
    if (!targets.has(siklusId)) continue;
    await kirimPesan(chatId, teks);
    terkirim++;
  }
  return terkirim;
}

async function tandaiTerlapor(tabel: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await supabase.from(tabel).update({ dilaporkan_at: new Date().toISOString() }).in("id", ids);
}

// ---------- Mode kejadian ----------
async function laporanKejadian(): Promise<{ terkirim: number; peristiwa: number }> {
  const [{ data: siklusList }, { data: chatList }] = await Promise.all([
    supabase.from("siklus").select("id, nama").order("created_at", { ascending: false }),
    supabase
      .from("chat_telegram")
      .select("chat_id, siklus_id, investor_id, peran")
      .eq("aktif", true)
      .in("peran", ["bukti"]),
  ]);
  if (!siklusList?.length || !chatList?.length) return { terkirim: 0, peristiwa: 0 };

  const peta = await petaTargetChat(chatList as Chat[], siklusList);
  const namaSiklus = new Map(siklusList.map((s) => [s.id, s.nama]));
  let terkirim = 0;
  let peristiwa = 0;

  const kelompokkan = <T extends { siklus_id: string }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) {
      const arr = m.get(r.siklus_id) ?? [];
      arr.push(r);
      m.set(r.siklus_id, arr);
    }
    return m;
  };

  // 1. Petikan baru (panen)
  const { data: petikBaru } = await supabase
    .from("petikan")
    .select("id, siklus_id, tanggal, kg, omzet, pembeli")
    .is("dilaporkan_at", null)
    .order("created_at", { ascending: true })
    .limit(200);
  for (const [sid, rows] of kelompokkan(petikBaru ?? [])) {
    const rincian = rows
      .map((r) => `• ${formatTanggalLengkap(r.tanggal, true)} — ${Number(r.kg)} kg = ${formatRp(Number(r.omzet))}${r.pembeli ? ` (${r.pembeli})` : ""}`)
      .join("\n");
    terkirim += await kabarkan(
      peta, sid,
      `🌶 *Panen baru — ${namaSiklus.get(sid) ?? "siklus"}*\n${rincian}`,
    );
    await tandaiTerlapor("petikan", rows.map((r) => r.id));
    peristiwa += rows.length;
  }

  // 2. Talangan baru
  const { data: talBaru } = await supabase
    .from("talangan")
    .select("id, siklus_id, pemberi, jumlah, tanggal, tujuan")
    .is("dilaporkan_at", null)
    .limit(200);
  for (const [sid, rows] of kelompokkan(talBaru ?? [])) {
    const rincian = rows
      .map((r) => `• ${r.pemberi} — ${formatRp(Number(r.jumlah))} (${formatTanggalLengkap(r.tanggal, true)})`)
      .join("\n");
    terkirim += await kabarkan(
      peta, sid,
      `🤝 *Talangan baru — ${namaSiklus.get(sid) ?? "siklus"}*\n${rincian}\n(Talangan dicatat terpisah dari kas dan wajib dilunasi.)`,
    );
    await tandaiTerlapor("talangan", rows.map((r) => r.id));
    peristiwa += rows.length;
  }

  // 3. Pengeluaran cadangan di atas ambang
  const { data: cadKeluar } = await supabase
    .from("cadangan_mutasi")
    .select("id, siklus_id, tanggal, jumlah, keterangan, saldo_sesudah")
    .eq("jenis", "keluar")
    .gt("jumlah", AMBANG_CADANGAN_KELUAR)
    .is("dilaporkan_at", null)
    .limit(200);
  for (const [sid, rows] of kelompokkan(cadKeluar ?? [])) {
    const rincian = rows
      .map((r) => `• ${formatTanggalLengkap(r.tanggal, true)} — ${formatRp(Number(r.jumlah))}${r.keterangan ? ` (${r.keterangan})` : ""} · sisa cadangan ${formatRp(Number(r.saldo_sesudah))}`)
      .join("\n");
    terkirim += await kabarkan(
      peta, sid,
      `🏦 *Pengeluaran cadangan besar — ${namaSiklus.get(sid) ?? "siklus"}*\n${rincian}`,
    );
    await tandaiTerlapor("cadangan_mutasi", rows.map((r) => r.id));
    peristiwa += rows.length;
  }

  // 4. Penutupan siklus
  const { data: penutupanBaru } = await supabase
    .from("penutupan")
    .select("id, siklus_id, ditutup_at, total_omzet, laba_bersih, hak_investor_total")
    .is("dilaporkan_at", null)
    .limit(50);
  for (const p of penutupanBaru ?? []) {
    terkirim += await kabarkan(
      peta, p.siklus_id,
      `🔒 *Siklus ${namaSiklus.get(p.siklus_id) ?? ""} resmi ditutup.*\n` +
        `Omzet ${formatRp(Number(p.total_omzet))} · laba bersih ${formatRp(Number(p.laba_bersih))}\n` +
        `Hak investor ${formatRp(Number(p.hak_investor_total))}. Rincian pembayaran menyusul.`,
    );
    await tandaiTerlapor("penutupan", [p.id]);
    peristiwa++;
  }

  // 5. Gagal total
  const { data: gagalBaru } = await supabase
    .from("gagal_total_catatan")
    .select("id, siklus_id, tanggal, alasan, sisa_kas, sisa_stok_nilai")
    .is("dilaporkan_at", null)
    .limit(50);
  for (const g of gagalBaru ?? []) {
    terkirim += await kabarkan(
      peta, g.siklus_id,
      `⚠️ *Siklus ${namaSiklus.get(g.siklus_id) ?? ""} dinyatakan GAGAL TOTAL* (${formatTanggalLengkap(g.tanggal, true)}).\n` +
        `Alasan: ${g.alasan}\nSisa kas ${formatRp(Number(g.sisa_kas))} · sisa stok ${formatRp(Number(g.sisa_stok_nilai))}. ` +
        `Pengembalian dana mengikuti ketentuan MoU.`,
    );
    await tandaiTerlapor("gagal_total_catatan", [g.id]);
    peristiwa++;
  }

  return { terkirim, peristiwa };
}

// ---------- Mode cek harian (peringatan dini) ----------
async function cekHarian(): Promise<{ terkirim: number; peringatan: number }> {
  const hariIni = new Date().toISOString().slice(0, 10);
  const batasTua = new Date(Date.now() - BATAS_UTANG_TUA_HARI * 86400000).toISOString().slice(0, 10);
  const batasUpah = new Date(Date.now() - BATAS_UPAH_HARI * 86400000).toISOString().slice(0, 10);

  const [{ data: siklusList }, { data: chatList }] = await Promise.all([
    supabase
      .from("siklus")
      .select("id, nama, tanggal_mulai, kebutuhan_modal")
      .is("ditutup_at", null)
      .order("created_at", { ascending: false }),
    // Peringatan operasional hanya untuk pengelola/asisten; bukan grup bukti atau investor.
    supabase.from("chat_telegram").select("chat_id, siklus_id, investor_id, peran").eq("aktif", true).in("peran", ["pengelola", "karyawan"]),
  ]);
  if (!siklusList?.length || !chatList?.length) return { terkirim: 0, peringatan: 0 };

  const peta = await petaTargetChat(chatList as Chat[], siklusList);
  let terkirim = 0;
  let peringatan = 0;

  for (const s of siklusList) {
    const peringatanList: string[] = [];

    // Cadangan menipis
    const { data: cadTerakhir } = await supabase
      .from("cadangan_mutasi")
      .select("saldo_sesudah")
      .eq("siklus_id", s.id)
      .order("created_at", { ascending: false })
      .limit(1);
    const saldoCad = Number(cadTerakhir?.[0]?.saldo_sesudah ?? 0);
    if (saldoCad > 0 && saldoCad < AMBANG_CADANGAN_MIN) {
      peringatanList.push(`⚠️ Cadangan menipis: ${formatRp(saldoCad)} (di bawah ${formatRp(AMBANG_CADANGAN_MIN)})`);
    }

    // Piutang lewat tempo
    const { data: piu } = await supabase
      .from("penjualan_piutang")
      .select("pembeli, jumlah, jatuh_tempo")
      .eq("siklus_id", s.id)
      .eq("status", "belum");
    const telat = (piu ?? []).filter((p) => p.jatuh_tempo && String(p.jatuh_tempo) < hariIni);
    if (telat.length > 0) {
      peringatanList.push(`⚠️ ${telat.length} piutang LEWAT jatuh tempo — segera ditagih`);
    }

    // Utang menua (>30 hari belum lunas)
    const { data: utangTua } = await supabase
      .from("utang")
      .select("pihak, jumlah, tanggal")
      .eq("siklus_id", s.id)
      .eq("status", "belum_lunas")
      .lt("tanggal", batasTua)
      .is("deleted_at", null);
    if ((utangTua ?? []).length > 0) {
      const total = (utangTua ?? []).reduce((a, r) => a + Number(r.jumlah), 0);
      peringatanList.push(`⚠️ ${utangTua!.length} hutang belum dilunasi >${BATAS_UTANG_TUA_HARI} hari — total ${formatRp(total)}`);
    }

    // Upah jatuh tempo: absensi belum lunas lebih dari BATAS_UPAH_HARI hari
    const { data: absTerlambat } = await supabase
      .from("absensi")
      .select("pekerja_id, upah, terbayar, tanggal, pekerja(nama)")
      .eq("siklus_id", s.id)
      .eq("status_bayar", "belum")
      .lt("tanggal", batasUpah)
      .is("deleted_at", null);
    if ((absTerlambat ?? []).length > 0) {
      const perPekerja = new Map<string, { nama: string; total: number; jml: number }>();
      for (const a of absTerlambat ?? []) {
        const nama = (a.pekerja as { nama?: string } | null)?.nama ?? "Pekerja";
        const sisa = Math.max(0, Number(a.upah) - Number(a.terbayar ?? 0));
        const cur = perPekerja.get(a.pekerja_id) ?? { nama, total: 0, jml: 0 };
        cur.total += sisa;
        cur.jml += 1;
        perPekerja.set(a.pekerja_id, cur);
      }
      const totalUpah = [...perPekerja.values()].reduce((x, p) => x + p.total, 0);
      const rincian = [...perPekerja.values()]
        .sort((a, b) => b.total - a.total)
        .slice(0, 5)
        .map((p) => `  • ${p.nama}: ${formatRp(p.total)} (${p.jml} catatan)`)
        .join("\n");
      peringatanList.push(
        `⚠️ Upah belum dibayar >${BATAS_UPAH_HARI} hari: ${perPekerja.size} pekerja, total ${formatRp(totalUpah)}\n${rincian}`,
      );
    }

    // Pengembalian modal lambat: HST >= 90 hari dan sisa modal > 50%
    if (s.tanggal_mulai) {
      const hst = Math.floor((new Date(hariIni).getTime() - new Date(s.tanggal_mulai).getTime()) / 86400000);
      const kebModal = Number(s.kebutuhan_modal ?? 0);
      if (hst >= HST_MODAL_LAMBAT && kebModal > 0) {
        const { data: perRows } = await supabase
          .from("periode")
          .select("sisa_modal")
          .eq("siklus_id", s.id)
          .order("nomor", { ascending: false })
          .limit(1);
        const sisaModal = Number(perRows?.[0]?.sisa_modal ?? kebModal);
        if (sisaModal > kebModal * 0.5) {
          peringatanList.push(
            `⚠️ Pengembalian modal lambat: ${formatTanggalLengkap(hariIni, true)} · HST ${hst} hari, sisa modal ${formatRp(sisaModal)} (>50% dari ${formatRp(kebModal)})`,
          );
        }
      }
    }

    if (peringatanList.length === 0) continue;
    terkirim += await kabarkan(
      peta, s.id,
      `📢 *Peringatan Dini — ${s.nama}*\n${peringatanList.join("\n")}`,
    );
    peringatan += peringatanList.length;
  }

  return { terkirim, peringatan };
}

// Backfill satu kali: tandai semua baris lama sebagai sudah dilaporkan,
// supaya cron tidak mengirim ulang seluruh riwayat sebagai "kejadian baru".
async function backfillDilaporkan(): Promise<Record<string, number>> {
  const sekarang = new Date().toISOString();
  const hasil: Record<string, number> = {};
  for (const tabel of ["petikan", "talangan", "cadangan_mutasi", "penutupan", "gagal_total_catatan"]) {
    const { count, error } = await supabase
      .from(tabel)
      .update({ dilaporkan_at: sekarang }, { count: "exact" })
      .is("dilaporkan_at", null);
    hasil[tabel] = error ? -1 : (count ?? 0);
  }
  return hasil;
}

async function debugHitung(): Promise<Record<string, number | string>> {
  const hasil: Record<string, number | string> = {};
  for (const tabel of ["petikan", "talangan", "cadangan_mutasi", "penutupan", "gagal_total_catatan", "siklus", "chat_telegram"]) {
    const { count, error } = await supabase
      .from(tabel)
      .select("id", { count: "exact", head: true });
    hasil[tabel] = error ? `ERR:${error.message}` : (count ?? 0);
  }
  return hasil;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  try {
    let mode = "kejadian";
    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      if (body?.mode === "cek_harian") mode = "cek_harian";
      if (body?.mode === "backfill") {
        const hasil = await backfillDilaporkan();
        return new Response(JSON.stringify({ ok: true, mode: "backfill", hasil }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (body?.mode === "debug") {
        const hitung = await debugHitung();
        return new Response(JSON.stringify({ ok: true, mode: "debug", hitung }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }
    const hasil = mode === "cek_harian" ? await cekHarian() : await laporanKejadian();
    return new Response(JSON.stringify({ ok: true, mode, ...hasil }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Gagal memproses laporan." }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
});
