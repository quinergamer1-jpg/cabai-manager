// supabase/functions/laporan-mingguan/index.ts
// Laporan mingguan otomatis ke grup investor & pengelola (Senin 19.00 WIB / 12.00 UTC).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
    body: JSON.stringify({ chat_id: chatId, text }),
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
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
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const blokSiklus: string[] = [];
    for (const s of siklusList) {
      const [
        { data: app },
        { data: beli },
        { data: keluar },
        { data: petik },
        { data: cad },
        { data: per },
        { data: setoran },
        { data: talanganBelum },
        { data: upahBelum },
        { data: piutangBelum },
      ] = await Promise.all([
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
          .select("pengembalian_modal, sisa_modal, laba_periode")
          .eq("siklus_id", s.id)
          .order("nomor", { ascending: false }),
        supabase.from("setoran").select("jumlah").eq("siklus_id", s.id).is("deleted_at", null),
        supabase.from("talangan").select("jumlah").eq("siklus_id", s.id).eq("status", "belum_lunas"),
        supabase.from("absensi").select("upah").eq("siklus_id", s.id).eq("status_bayar", "belum"),
        supabase.from("penjualan_piutang").select("jumlah").eq("status", "belum"),
      ]);

      const totalBeli = (beli ?? []).reduce((a, r) => a + Number(r.total), 0);
      const totalKeluar = (keluar ?? []).reduce((a, r) => a + Number(r.total), 0);
      const totalKg = (petik ?? []).reduce((a, r) => a + Number(r.kg), 0);
      const totalOmzet = (petik ?? []).reduce((a, r) => a + Number(r.omzet), 0);
      const saldoCad = Number(cad?.[0]?.saldo_sesudah ?? 0);
      const modalKembali = (per ?? []).reduce((a, r) => a + Number(r.pengembalian_modal), 0);
      const sisaModal = per?.[0] ? Number(per[0].sisa_modal) : Number(s.kebutuhan_modal);
      const totalLaba = (per ?? []).reduce((a, r) => a + Number(r.laba_periode ?? 0), 0);
      const kebModal = Number(s.kebutuhan_modal ?? 0);
      const pctModal = kebModal > 0 ? Math.min(100, Math.round((modalKembali / kebModal) * 100)) : 0;

      let sambutanFase = "";
      if (sisaModal > 0) {
        sambutanFase = `🌱 *Fase Pengembalian Modal (${pctModal}%)*: Terus semangat! Sisa modal yang perlu ditutup ${formatRp(sisaModal)}.`;
      } else if (kebModal > 0 && totalLaba >= kebModal * 0.5) {
        const hakPengelola = Math.round(totalLaba * 0.4);
        const hakInvestor = totalLaba - hakPengelola;
        sambutanFase = `🚀🔥 *LUAR BIASA! Keuntungan Tinggi!* Modal 100% kembali & laba bersih mencapai ${formatRp(totalLaba)} (Pengelola 40%: ${formatRp(hakPengelola)} | Investor 60%: ${formatRp(hakInvestor)}). Selamat & sukses selalu!`;
      } else {
        const hakPengelola = Math.round(totalLaba * 0.4);
        const hakInvestor = totalLaba - hakPengelola;
        sambutanFase = `🎉 *Selamat! Sudah Balik Modal 100%!* Laba bersih sementara ${formatRp(totalLaba)} (Pengelola 40%: ${formatRp(hakPengelola)} | Investor 60%: ${formatRp(hakInvestor)}).`;
      }

      const totalSetoran = (setoran ?? []).reduce((a, r) => a + Number(r.jumlah ?? 0), 0);
      const pctSetoran = kebModal > 0 ? Math.min(100, Math.round((totalSetoran / kebModal) * 100)) : 0;
      const totalTalangan = (talanganBelum ?? []).reduce((a, r) => a + Number(r.jumlah ?? 0), 0);
      const totalUpahBelum = (upahBelum ?? []).reduce((a, r) => a + Number(r.upah ?? 0), 0);
      const totalPiutang = (piutangBelum ?? []).reduce((a, r) => a + Number(r.jumlah ?? 0), 0);

      const catatanKondisi: string[] = [];
      if (kebModal > 0 && pctSetoran < 75) {
        catatanKondisi.push(`⚠️ Setoran modal baru ${pctSetoran}% (<75% minimum), kurang ${formatRp(kebModal - totalSetoran)}.`);
      } else if (kebModal > 0 && totalSetoran < kebModal) {
        catatanKondisi.push(`ℹ️ Setoran modal ${pctSetoran}% (kurang ${formatRp(kebModal - totalSetoran)} untuk 100%).`);
      }
      if (totalTalangan > 0) catatanKondisi.push(`🔸 Utang talangan belum lunas: ${formatRp(totalTalangan)}`);
      if (totalUpahBelum > 0) catatanKondisi.push(`🔸 Utang upah pekerja: ${formatRp(totalUpahBelum)}`);
      if (totalPiutang > 0) catatanKondisi.push(`🔸 Piutang pembeli belum masuk: ${formatRp(totalPiutang)}`);

      blokSiklus.push(
        [
          `📊 *${s.nama}* (Rekap 7 hari terakhir)`,
          sambutanFase,
          ...catatanKondisi,
          `- Aktivitas lapangan: ${(app ?? []).length}x`,
          `- Pembelian: ${formatRp(totalBeli)}`,
          `- Pengeluaran ops: ${formatRp(totalKeluar)}`,
          `- Panen: ${totalKg} kg (${formatRp(totalOmzet)})`,
          `- Saldo cadangan: ${formatRp(saldoCad)}`,
          `- Modal kembali: ${formatRp(modalKembali)} | Sisa: ${formatRp(sisaModal)}`,
        ].join("\n"),
      );
    }

    const jamWib = (new Date().getUTCHours() + 7) % 24;
    const salam =
      jamWib < 11
        ? "Selamat pagi"
        : jamWib < 15
          ? "Selamat siang"
          : jamWib < 18
            ? "Selamat sore"
            : "Selamat malam";

    const pesan = `${salam}, berikut *Laporan Mingguan & Update Pencapaian Cabai Manager*:\n\n${blokSiklus.join("\n\n")}`;
    for (const c of chatList) {
      await kirimPesan(Number(c.chat_id), pesan);
    }

    return new Response(JSON.stringify({ ok: true, terkirim: chatList.length }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Gagal mengirim laporan." }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
});
