// supabase/functions/kirim-update-investor/index.ts
// Mengirim update status personal investor ke chat Telegram tertentu.
// Dipakai pengelola dari aplikasi: pesan masuk ke DM pengelola untuk
// diteruskan manual ke investor (atau langsung ke chat investor bila diinginkan).
//
// Body: { investor_id: string, chat_id?: number|string }
//   - chat_id kosong -> chat_telegram aktif pertama peran 'pengelola'
//   - chat_id diisi  -> kirim ke sana (boleh nonaktif, mis. DM pengelola)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function formatRp(n: number): string {
  return "Rp" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "Method tidak didukung." }, 405);
  if (!TELEGRAM_BOT_TOKEN) return jsonResponse({ ok: false, error: "TELEGRAM_BOT_TOKEN belum diset." }, 500);

  try {
    const body = await req.json();
    const investorId: string = body?.investor_id ?? "";
    const chatIdInput = body?.chat_id;
    if (!investorId) return jsonResponse({ ok: false, error: "investor_id wajib." }, 400);

    const { data: inv } = await supabase
      .from("investor")
      .select("id, nama, siklus_id, status")
      .eq("id", investorId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!inv) return jsonResponse({ ok: false, error: "Investor tidak ditemukan." }, 404);

    const { data: siklus } = await supabase
      .from("siklus")
      .select("id, nama, kebutuhan_modal, aset_nilai, batas_status_dana, tanggal_mulai")
      .eq("id", inv.siklus_id)
      .maybeSingle();
    if (!siklus) return jsonResponse({ ok: false, error: "Siklus tidak ditemukan." }, 404);

    const { data: allInv } = await supabase
      .from("investor")
      .select("id")
      .eq("siklus_id", inv.siklus_id)
      .is("deleted_at", null);
    const invIds = (allInv ?? []).map((i) => i.id);

    const [{ data: sets }, { data: per }, { data: pbagi }, { data: porsiRow }] = await Promise.all([
      invIds.length
        ? supabase.from("setoran").select("investor_id, jumlah").in("investor_id", invIds)
        : Promise.resolve({ data: [] }),
      supabase
        .from("periode")
        .select("pengembalian_modal, sisa_modal, laba_periode")
        .eq("siklus_id", inv.siklus_id)
        .order("nomor", { ascending: false }),
      // pembayaran_investor = pembayaran RIEL (bukan hak periode_bagian)
      supabase
        .from("pembayaran_investor")
        .select("jenis, jumlah")
        .eq("investor_id", inv.id)
        .is("deleted_at", null),
      supabase
        .from("penutupan_porsi")
        .select("modal_terbayar, laba_terbayar")
        .eq("investor_id", inv.id)
        .maybeSingle(),
    ]);

    const setoranSendiri = (sets ?? [])
      .filter((s) => s.investor_id === inv.id)
      .reduce((a, s) => a + Number(s.jumlah), 0);
    const totalSetoran = (sets ?? []).reduce((a, s) => a + Number(s.jumlah), 0);

    const hariIni = new Date().toISOString().slice(0, 10);
    const sementara = hariIni < (siklus.batas_status_dana ?? "2027-02-07");
    const modalProyek = Number(siklus.aset_nilai ?? 0) + totalSetoran;
    const modalDasar = sementara ? Number(siklus.kebutuhan_modal ?? 0) : modalProyek;
    const porsiBps = modalDasar > 0 ? Math.round((setoranSendiri * 10000) / modalDasar) : 0;

    const modalKembali = (per ?? []).reduce((a, r) => a + Number(r.pengembalian_modal), 0);
    const sisaModal = per?.[0] ? Number(per[0].sisa_modal) : Number(siklus.kebutuhan_modal);
    const pctModalKembali = Number(siklus.kebutuhan_modal) > 0
      ? Math.min(100, Math.round((modalKembali / Number(siklus.kebutuhan_modal)) * 100))
      : 0;
    const totalLaba = (per ?? []).reduce((a, r) => a + Number(r.laba_periode ?? 0), 0);
    const estimasiLaba = Math.round((totalLaba * 4000 * porsiBps) / 10000 / 10000);

    const modalKembaliAnda =
      (pbagi ?? [])
        .filter((r) => r.jenis === "modal")
        .reduce((a, r) => a + Number(r.jumlah ?? 0), 0) +
      Number((porsiRow as any)?.modal_terbayar ?? 0);
    const bagianLabaAnda =
      (pbagi ?? [])
        .filter((r) => r.jenis === "laba")
        .reduce((a, r) => a + Number(r.jumlah ?? 0), 0) +
      Number((porsiRow as any)?.laba_terbayar ?? 0);

    // Target setoran tunai = kebutuhan modal - aset (sesuai aturan bisnis)
    const targetSetoran = Math.max(0, Number(siklus.kebutuhan_modal) - Number(siklus.aset_nilai));
    const sisaTagih = Math.max(0, targetSetoran - setoranSendiri);

    const barisStatus: string[] = [];
    if (sisaTagih > 0) {
      barisStatus.push(`⚠️ *Setoran masih kurang ${formatRp(sisaTagih)}* (target tunai ${formatRp(targetSetoran)}, terkumpul ${formatRp(setoranSendiri)})`);
    } else {
      barisStatus.push(`✅ *Setoran tunai sudah terpenuhi* (${formatRp(setoranSendiri)})`);
    }
    if (sisaModal <= 0) {
      barisStatus.push(`🎉 *Modal sudah kembali 100%* — sekarang fase pembagian laba`);
    } else {
      barisStatus.push(`🔄 Modal kembali: ${pctModalKembali}% — sisa ${formatRp(sisaModal)}`);
    }
    if (modalKembaliAnda > 0) {
      barisStatus.push(`↩️ Pengembalian modal yang sudah Anda terima: ${formatRp(modalKembaliAnda)}`);
    }
    if (bagianLabaAnda > 0) {
      barisStatus.push(`💰 Bagian laba sudah dibagikan: ${formatRp(bagianLabaAnda)}`);
    }
    barisStatus.push(`📈 Estimasi bagian laba Anda: ${formatRp(estimasiLaba)} (sementara)`);

    const pesan = [
      `👤 *Update Investor — ${inv.nama}*`,
      `🌶 ${siklus.nama}${siklus.tanggal_mulai ? ` · mulai ${String(siklus.tanggal_mulai).slice(0, 10)}` : ""}`,
      ``,
      ...barisStatus,
      ``,
      `_Porsi modal Anda: ${(porsiBps / 100).toFixed(1)}% (${sementara ? "sementara" : "final"}) · Update dari Cabai Manager_`,
    ].join("\n");

    // Mode "teks": kembalikan pesan tanpa mengirim (dipakai untuk WA share)
    if (body?.mode === "teks") {
      return jsonResponse({ ok: true, pesan });
    }

    // Tentukan chat tujuan
    let targetChatId = chatIdInput ? String(chatIdInput) : "";
    if (!targetChatId) {
      const { data: chats } = await supabase
        .from("chat_telegram")
        .select("chat_id")
        .eq("peran", "pengelola")
        .eq("aktif", true)
        .limit(1);
      if (!chats || chats.length === 0) {
        return jsonResponse({ ok: false, error: "Tidak ada chat tujuan." }, 400);
      }
      targetChatId = String(chats[0].chat_id);
    }

    const tgRes = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: Number(targetChatId), text: pesan }),
    });
    const tgJson = await tgRes.json();
    if (!tgRes.ok || !tgJson?.ok) {
      return jsonResponse({ ok: false, error: tgJson?.description ?? "Gagal kirim ke Telegram." }, 502);
    }

    return jsonResponse({ ok: true, chat_id: targetChatId });
  } catch (err) {
    return jsonResponse({ ok: false, error: err instanceof Error ? err.message : "Kesalahan." }, 500);
  }
});
