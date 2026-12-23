// supabase/functions/investor-view/index.ts
// Endpoint baca-saja untuk investor tanpa login (PRD bagian 4.11-4.12).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }

  try {
    const url = new URL(req.url);
    const token = url.searchParams.get("token")?.trim() ?? "";
    if (!token) {
      return new Response(JSON.stringify({ error: "Token tidak ditemukan." }), {
        status: 400,
        headers: CORS,
      });
    }

    const tokenHash = await sha256Hex(token);
    const { data: inv, error: errInv } = await supabase
      .from("investor")
      .select("id, siklus_id, nama, status, token_dicabut_at")
      .eq("token_read_hash", tokenHash)
      .is("deleted_at", null)
      .maybeSingle();

    if (errInv) throw errInv;
    if (!inv || inv.token_dicabut_at) {
      return new Response(JSON.stringify({ error: "Tautan tidak valid atau sudah dicabut." }), {
        status: 403,
        headers: CORS,
      });
    }

    const [{ data: siklus }, { data: allInv }, { data: cad }, { data: perList }, { data: petList }] =
      await Promise.all([
        supabase
          .from("siklus")
          .select("id, nama, kebutuhan_modal, aset_nilai, batas_status_dana, status")
          .eq("id", inv.siklus_id)
          .single(),
        supabase.from("investor").select("id").eq("siklus_id", inv.siklus_id).is("deleted_at", null),
        supabase
          .from("cadangan_mutasi")
          .select("saldo_sesudah")
          .eq("siklus_id", inv.siklus_id)
          .order("created_at", { ascending: false })
          .limit(1),
        supabase
          .from("periode")
          .select("nomor, tanggal, pengembalian_modal, sisa_modal")
          .eq("siklus_id", inv.siklus_id)
          .order("nomor", { ascending: false }),
        supabase
          .from("petikan")
          .select("tanggal, kg, omzet")
          .eq("siklus_id", inv.siklus_id)
          .order("tanggal", { ascending: false })
          .limit(10),
      ]);

    const invIds = (allInv ?? []).map((i) => i.id);
    const { data: setList } =
      invIds.length > 0
        ? await supabase.from("setoran").select("investor_id, tahap, tanggal, jumlah, cara_bayar").in("investor_id", invIds)
        : { data: [] };

    const setoranSendiri = (setList ?? []).filter((s) => s.investor_id === inv.id);
    const totalSetoranSendiri = setoranSendiri.reduce((a, s) => a + Number(s.jumlah), 0);
    const totalSetoranSemua = (setList ?? []).reduce((a, s) => a + Number(s.jumlah), 0);

    const hariIni = new Date().toISOString().slice(0, 10);
    const sementara = hariIni < (siklus?.batas_status_dana ?? "2027-02-07");
    const modalProyek = Number(siklus?.aset_nilai ?? 0) + totalSetoranSemua;
    const modalDasar = sementara ? Number(siklus?.kebutuhan_modal ?? 0) : modalProyek;
    const porsiBps = modalDasar > 0 ? Math.round((totalSetoranSendiri * 10000) / modalDasar) : 0;

    const modalKembali = (perList ?? []).reduce((a, r) => a + Number(r.pengembalian_modal), 0);
    const sisaModal = perList?.[0]
      ? Number(perList[0].sisa_modal)
      : Number(siklus?.kebutuhan_modal ?? 0);

    return new Response(
      JSON.stringify({
        investor: { nama: inv.nama, status: inv.status },
        siklus: {
          nama: siklus?.nama ?? "",
          status: siklus?.status ?? "berjalan",
          kebutuhan_modal: Number(siklus?.kebutuhan_modal ?? 0),
          aset_nilai: Number(siklus?.aset_nilai ?? 0),
        },
        posisi: {
          setoran_sendiri: totalSetoranSendiri,
          total_setoran_proyek: totalSetoranSemua,
          porsi_bps: porsiBps,
          sementara,
          saldo_cadangan: Number(cad?.[0]?.saldo_sesudah ?? 0),
          modal_kembali: modalKembali,
          sisa_modal: sisaModal,
        },
        setoran_sendiri: setoranSendiri,
        petikan_terakhir: petList ?? [],
      }),
      { status: 200, headers: CORS },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Terjadi kesalahan." }),
      { status: 500, headers: CORS },
    );
  }
});
