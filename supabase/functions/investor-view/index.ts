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
          .select("nomor, tanggal, pengembalian_modal, sisa_modal, laba_periode")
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
        ? await supabase.from("setoran").select("investor_id, tahap, tanggal, jumlah, cara_bayar, akun_id").in("investor_id", invIds)
        : { data: [] };

    // --- Posisi kas per akun (tabel baru dari migration 0009/0010; aman bila belum ada) ---
    const safe = async (q: PromiseLike<{ data: any[] | null; error: any }>) => {
      const r = await q;
      return r.error ? [] : r.data ?? [];
    };

    const [
      akunRows,
      kmRows,
      kkRows,
      setRows,
      talRows,
      pgRows,
      pbRows,
      petAll,
      aplRows,
      piuRows,
      pbagiRows,
    ] = await Promise.all([
      safe(supabase.from("akun_dana").select("id, nama, jenis, saldo_awal, aktif").is("deleted_at", null)),
      safe(supabase.from("kas_masuk").select("akun_id, jumlah").is("deleted_at", null)),
      safe(supabase.from("kas_keluar").select("akun_id, jumlah").is("deleted_at", null)),
      safe(supabase.from("setoran").select("akun_id, jumlah").in("investor_id", invIds)),
      safe(supabase.from("talangan").select("akun_id, jumlah").eq("siklus_id", inv.siklus_id)),
      safe(supabase.from("pengeluaran").select("akun_id, total, sumber_dana, kategori").eq("siklus_id", inv.siklus_id)),
      safe(supabase.from("pembelian").select("akun_id, total, sumber_dana").eq("siklus_id", inv.siklus_id)),
      safe(supabase.from("petikan").select("kg, omzet").eq("siklus_id", inv.siklus_id)),
      safe(supabase.from("aplikasi").select("jenis").eq("siklus_id", inv.siklus_id).is("deleted_at", null)),
      safe(supabase.from("penjualan_piutang").select("pembeli, jumlah, status, jatuh_tempo, tanggal_bayar").eq("siklus_id", inv.siklus_id).order("created_at", { ascending: false })),
      safe(supabase.from("periode_bagian").select("pembayaran, bagian_laba").eq("investor_id", inv.id)),
    ]);

    const mapMasuk = new Map<string, number>();
    const mapKeluar = new Map<string, number>();
    const addM = (id: string | null, j: number) => { if (id) mapMasuk.set(id, (mapMasuk.get(id) ?? 0) + Number(j)); };
    const addK = (id: string | null, j: number) => { if (id) mapKeluar.set(id, (mapKeluar.get(id) ?? 0) + Number(j)); };
    for (const r of kmRows) addM(r.akun_id, r.jumlah);
    for (const r of setRows) addM(r.akun_id, r.jumlah);
    for (const r of talRows) addM(r.akun_id, r.jumlah);
    for (const r of kkRows) addK(r.akun_id, r.jumlah);
    for (const r of pgRows) { if (!r.sumber_dana || r.sumber_dana === "kas") addK(r.akun_id, r.total); }
    for (const r of pbRows) { if (!r.sumber_dana || r.sumber_dana === "kas") addK(r.akun_id, r.total); }

    const posisiKas = (akunRows as any[])
      .filter((a) => a.aktif !== false)
      .map((a) => ({
        nama: a.nama,
        jenis: a.jenis,
        saldo: Number(a.saldo_awal ?? 0) + (mapMasuk.get(a.id) ?? 0) - (mapKeluar.get(a.id) ?? 0),
      }));

    const totalKasSemua = posisiKas.reduce((a, k) => a + k.saldo, 0);

    // --- Ringkasan budidaya ---
    const aplCount = new Map<string, number>();
    for (const a of aplRows) {
      const j = String(a.jenis ?? "lain");
      aplCount.set(j, (aplCount.get(j) ?? 0) + 1);
    }
    const budidaya = {
      total_petikan: petAll.length,
      total_kg: petAll.reduce((a, p) => a + Number(p.kg ?? 0), 0),
      total_omzet: petAll.reduce((a, p) => a + Number(p.omzet ?? 0), 0),
      aplikasi_per_jenis: Array.from(aplCount.entries()).map(([jenis, jumlah]) => ({ jenis, jumlah })),
      piutang_belum: piuRows.filter((p) => p.status === "belum").reduce((a, p) => a + Number(p.jumlah), 0),
      piutang_lunas: piuRows.filter((p) => p.status === "lunas").reduce((a, p) => a + Number(p.jumlah), 0),
    };

    const piutang_detail = piuRows.map((p) => ({
      pembeli: p.pembeli,
      jumlah: Number(p.jumlah),
      status: p.status,
      jatuh_tempo: p.jatuh_tempo,
      tanggal_bayar: p.tanggal_bayar,
    }));

    const setoranSendiri = (setList ?? [])
      .filter((s) => s.investor_id === inv.id)
      .map((s) => {
        const akun = (akunRows as any[]).find((a) => a.id === s.akun_id);
        const cara = s.cara_bayar === "transfer" ? "Transfer" : "Tunai";
        return {
          tahap: s.tahap,
          tanggal: s.tanggal,
          jumlah: Number(s.jumlah),
          cara_bayar: s.cara_bayar,
          metode_label: akun ? `${cara} · ${akun.nama}` : cara,
        };
      });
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

    // Estimasi bagian laba: laba_periode akumulasi x 40% (bagian pemilik modal)
    // x porsi modal investor. Baru final saat siklus ditutup (MoU).
    const totalLabaPeriode = (perList ?? []).reduce((a, r) => a + Number(r.laba_periode ?? 0), 0);
    const estimasiLabaInvestor = Math.round((totalLabaPeriode * 4000 * porsiBps) / 10000 / 10000);

    // Pengembalian modal & bagian laba yang SUDAH dibayarkan ke investor ini (periode_bagian)
    const modalKembaliAnda = (pbagiRows as any[]).reduce((a, r) => a + Number(r.pembayaran ?? 0), 0);
    const bagianLabaAnda = (pbagiRows as any[]).reduce((a, r) => a + Number(r.bagian_laba ?? 0), 0);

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
          laba_akumulasi: totalLabaPeriode,
          estimasi_laba_anda: estimasiLabaInvestor,
          modal_kembali_anda: modalKembaliAnda,
          bagian_laba_anda: bagianLabaAnda,
        },
        setoran_sendiri: setoranSendiri,
        petikan_terakhir: petList ?? [],
        posisi_kas: {
          total: totalKasSemua,
          akun: posisiKas,
        },
        budidaya: { ...budidaya, piutang_detail },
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
