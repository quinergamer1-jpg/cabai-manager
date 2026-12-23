// supabase/functions/laporan-mingguan/index.ts
// Laporan mingguan otomatis ke grup investor & pengelola (Senin 19.00 WIB / 12.00 UTC).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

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

Deno.serve(async () => {
  try {
    const tujuhHariLalu = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const [{ data: siklusList }, { data: chatList }] = await Promise.all([
      supabase
        .from("siklus")
        .select("id, nama, kebutuhan_modal")
        .is("ditutup_at", null)
        .order("created_at", { ascending: false }),
      supabase.from("chat_telegram").select("chat_id").eq("aktif", true),
    ]);

    if (!siklusList || siklusList.length === 0 || !chatList || chatList.length === 0) {
      return new Response(JSON.stringify({ ok: true, terkirim: 0 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const blokSiklus: string[] = [];
    for (const s of siklusList) {
      const [{ data: app }, { data: beli }, { data: keluar }, { data: petik }, { data: cad }, { data: per }] =
        await Promise.all([
          supabase.from("aplikasi").select("id").eq("siklus_id", s.id).gte("tanggal", tujuhHariLalu),
          supabase.from("pembelian").select("total").eq("siklus_id", s.id).gte("tanggal", tujuhHariLalu),
          supabase.from("pengeluaran").select("total").eq("siklus_id", s.id).gte("tanggal", tujuhHariLalu),
          supabase.from("petikan").select("kg, omzet").eq("siklus_id", s.id).gte("tanggal", tujuhHariLalu),
          supabase
            .from("cadangan_mutasi")
            .select("saldo_sesudah")
            .eq("siklus_id", s.id)
            .order("created_at", { ascending: false })
            .limit(1),
          supabase
            .from("periode")
            .select("pengembalian_modal, sisa_modal")
            .eq("siklus_id", s.id)
            .order("nomor", { ascending: false }),
        ]);

      const totalBeli = (beli ?? []).reduce((a, r) => a + Number(r.total), 0);
      const totalKeluar = (keluar ?? []).reduce((a, r) => a + Number(r.total), 0);
      const totalKg = (petik ?? []).reduce((a, r) => a + Number(r.kg), 0);
      const totalOmzet = (petik ?? []).reduce((a, r) => a + Number(r.omzet), 0);
      const saldoCad = Number(cad?.[0]?.saldo_sesudah ?? 0);
      const modalKembali = (per ?? []).reduce((a, r) => a + Number(r.pengembalian_modal), 0);
      const sisaModal = per?.[0] ? Number(per[0].sisa_modal) : Number(s.kebutuhan_modal);

      blokSiklus.push(
        [
          `📊 *${s.nama}* (7 hari terakhir)`,
          `- Aktivitas lapangan: ${(app ?? []).length}x`,
          `- Pembelian: ${formatRp(totalBeli)}`,
          `- Pengeluaran ops: ${formatRp(totalKeluar)}`,
          `- Panen: ${totalKg} kg (${formatRp(totalOmzet)})`,
          `- Saldo cadangan: ${formatRp(saldoCad)}`,
          `- Modal kembali: ${formatRp(modalKembali)} | Sisa: ${formatRp(sisaModal)}`,
        ].join("\n"),
      );
    }

    const pesan = `Laporan Mingguan Cabai Manager\n\n${blokSiklus.join("\n\n")}`;
    for (const c of chatList) {
      await kirimPesan(Number(c.chat_id), pesan);
    }

    return new Response(JSON.stringify({ ok: true, terkirim: chatList.length }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Gagal mengirim laporan." }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
});
