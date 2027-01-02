// supabase/functions/laporan-pekerja/index.ts
// Laporan upah & absensi pekerja ke grup Telegram (on-demand dari aplikasi).
// Hanya dikirim ke chat peran 'pengelola' — data upah bersifat internal.
//
// POST body (JSON):
//   { siklus_id?: string, pekerja_id?: string, dari?: "YYYY-MM-DD", sampai?: "YYYY-MM-DD" }
// Default rentang: 7 hari terakhir. pekerja_id kosong = semua pekerja.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { formatTanggalLengkap } from "../../../packages/core/src/tanggal.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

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
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  try {
    const body = await req.json().catch(() => ({}));
    const sampai = body.sampai ?? new Date().toISOString().slice(0, 10);
    const dari =
      body.dari ??
      new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

    // Siklus: dari body, atau siklus aktif terbaru
    let siklusId: string | null = body.siklus_id ?? null;
    let siklusNama = "";
    if (siklusId) {
      const { data: s } = await supabase
        .from("siklus")
        .select("id, nama")
        .eq("id", siklusId)
        .maybeSingle();
      siklusNama = s?.nama ?? "";
    } else {
      const { data: s } = await supabase
        .from("siklus")
        .select("id, nama")
        .is("ditutup_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      siklusId = s?.id ?? null;
      siklusNama = s?.nama ?? "";
    }
    if (!siklusId) {
      return new Response(JSON.stringify({ ok: false, error: "Tidak ada siklus aktif" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Data absensi dalam rentang
    let q = supabase
      .from("absensi")
      .select("pekerja_id, tanggal, kegiatan, jumlah_hari, upah, terbayar, status_bayar")
      .eq("siklus_id", siklusId)
      .gte("tanggal", dari)
      .lte("tanggal", sampai)
      .order("tanggal", { ascending: true });
    if (body.pekerja_id) q = q.eq("pekerja_id", body.pekerja_id);
    const { data: absensi, error } = await q;
    if (error) throw error;

    // Nama pekerja
    const { data: pekerja } = await supabase
      .from("pekerja")
      .select("id, nama")
      .is("deleted_at", null);
    const namaMap = new Map((pekerja ?? []).map((p: any) => [p.id, p.nama ?? "Pekerja"]));

    // Kelompokkan per pekerja
    const perPekerja = new Map<string, any[]>();
    for (const a of absensi ?? []) {
      const arr = perPekerja.get(a.pekerja_id) ?? [];
      arr.push(a);
      perPekerja.set(a.pekerja_id, arr);
    }

    const MAX_BARIS = 12;
    const blokPerPekerja: string[] = [];
    let grandHari = 0;
    let grandUpah = 0;
    let grandTerbayar = 0;

    for (const [pid, rows] of perPekerja) {
      const nama = namaMap.get(pid) ?? "Pekerja";
      let hari = 0;
      let upah = 0;
      let terbayar = 0;
      const baris: string[] = [];
      for (const r of rows) {
        hari += Number(r.jumlah_hari);
        upah += Number(r.upah);
        terbayar += Number(r.terbayar ?? 0);
        if (baris.length < MAX_BARIS) {
          const sisa = Math.max(0, Number(r.upah) - Number(r.terbayar ?? 0));
          baris.push(
            `  • ${formatTanggalLengkap(String(r.tanggal).slice(0, 10), true)} ${r.kegiatan ?? "-"} — ${r.jumlah_hari}h — ${formatRp(sisa)}${r.status_bayar === "lunas" ? " ✅" : " ⏳"}`,
          );
        }
      }
      const sisa = Math.max(0, upah - terbayar);
      grandHari += hari;
      grandUpah += upah;
      grandTerbayar += terbayar;
      blokPerPekerja.push(
        `*${nama}* — ${hari} hari · upah ${formatRp(upah)} · sisa ${formatRp(sisa)}${
          rows.length > MAX_BARIS ? `\n  …dan ${rows.length - MAX_BARIS} catatan lagi` : ""
        }\n${baris.join("\n")}`,
      );
    }

    const judul = body.pekerja_id && perPekerja.size === 1
      ? `Laporan Pekerja — ${namaMap.get(body.pekerja_id) ?? "Pekerja"}`
      : `Laporan Pekerja (${perPekerja.size} pekerja)`;

    const pesan = [
      `👷 *${judul}*`,
      `Siklus: ${siklusNama || siklusId} · ${formatTanggalLengkap(dari, true)} s/d ${formatTanggalLengkap(sampai, true)}`,
      "",
      blokPerPekerja.length ? blokPerPekerja.join("\n\n") : "Tidak ada catatan absensi pada periode ini.",
      "",
      `*Total:* ${grandHari} hari · upah ${formatRp(grandUpah)} · dibayar ${formatRp(grandTerbayar)} · sisa ${formatRp(Math.max(0, grandUpah - grandTerbayar))}`,
    ].join("\n");

    // Kirim hanya ke chat pengelola (upah = data internal)
    const { data: chats } = await supabase
      .from("chat_telegram")
      .select("chat_id, siklus_id")
      .eq("aktif", true)
      .eq("peran", "pengelola");

    const target = (chats ?? []).filter(
      (c: any) => !c.siklus_id || c.siklus_id === siklusId,
    );
    const finalTargets = target.length > 0 ? target : (chats ?? []);

    let terkirim = 0;
    for (const c of finalTargets) {
      await kirimPesan(Number(c.chat_id), pesan.length > 4000 ? pesan.slice(0, 3990) + "\n\n…(terpotong)" : pesan);
      terkirim++;
    }

    return new Response(JSON.stringify({ ok: true, terkirim }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: String(err) }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
