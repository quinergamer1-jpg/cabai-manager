// supabase/functions/laporan-ringan/index.ts
// Ringkasan laporan (aktivitas/panen/stok/modal) ke Telegram pengelola.
// POST body: { jenis: "aktivitas"|"panen"|"stok"|"modal", siklus_id?, dari?, sampai? }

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

const LABEL_JENIS: Record<string, string> = {
  pupuk_dasar: "Pupuk dasar",
  pupuk_susulan: "Pupuk susulan",
  pupuk_daun: "Pupuk daun",
  kocor: "Kocor / fertigasi",
  semprot: "Semprot",
  penaburan: "Penaburan",
  penyiraman: "Penyiraman",
  pemangkasan: "Pemangkasan",
  penyiangan: "Penyiangan",
  penanaman: "Penanaman",
  pembersihan: "Pembersihan lahan",
  pascapanen: "Pascapanen / Sortir",
};
const LABEL_KATEGORI: Record<string, string> = {
  bibit: "Bibit",
  pupuk_dasar: "Pupuk dasar",
  pupuk_susulan: "Pupuk susulan",
  pupuk_daun: "Pupuk daun",
  obat: "Obat",
  tenaga_kerja: "Tenaga kerja",
  penanaman: "Penanaman",
  penaburan: "Penaburan",
  irigasi: "Irigasi",
  pemangkasan: "Pemangkasan",
  penyiangan: "Penyiangan",
  perawatan: "Perawatan",
  transport: "Transport",
  lain: "Lainnya",
};

async function kirimPesan(chatId: number, text: string): Promise<void> {
  if (!TELEGRAM_BOT_TOKEN) return;
  await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const jenis = String(body.jenis ?? "");
    const sampai = body.sampai ?? new Date().toISOString().slice(0, 10);
    const dari = body.dari ?? new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

    let siklusId: string | null = body.siklus_id ?? null;
    let siklusNama = "";
    if (siklusId) {
      const { data: s } = await supabase.from("siklus").select("id, nama").eq("id", siklusId).maybeSingle();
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

    const judulJenis: Record<string, string> = {
      aktivitas: "Aktivitas Lapangan",
      panen: "Panen",
      stok: "Pembelian & Stok",
      modal: "Penerimaan Modal",
      utang: "Utang & Piutang",
      biaya: "Biaya per Aktivitas",
      kas: "Arus Kas per Akun",
      kesehatan: "Kesehatan & Mortalitas Lahan",
      proyeksi: "Proyeksi Siklus (Estimasi)",
      pemakaian: "Pemakaian Produk",
      cuaca: "Cuaca",
      lahan: "Riwayat Lahan",
    };
    if (!judulJenis[jenis]) {
      return new Response(JSON.stringify({ ok: false, error: "Jenis laporan tidak dikenal" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const baris: string[] = [`📋 *${judulJenis[jenis]}* — ${siklusNama}`, `${formatTanggalLengkap(dari, true)} s/d ${formatTanggalLengkap(sampai, true)}`, ""];

    if (jenis === "aktivitas") {
      const [{ data: app }, { data: petak }, { data: prod }] = await Promise.all([
        supabase.from("aplikasi").select("tanggal, jenis, petak_id, produk_id, jumlah_habis, dosis, satuan_dosis, volume_air_liter, target_serangan").eq("siklus_id", siklusId).gte("tanggal", dari).lte("tanggal", sampai).order("tanggal"),
        supabase.from("petak").select("id, nama").eq("siklus_id", siklusId),
        supabase.from("produk").select("id, nama").is("deleted_at", null),
      ]);
      const pMap = new Map((petak ?? []).map((p: any) => [p.id, p.nama]));
      const prMap = new Map((prod ?? []).map((p: any) => [p.id, p.nama]));
      const perJenis = new Map<string, number>();
      for (const a of app ?? []) perJenis.set(a.jenis, (perJenis.get(a.jenis) ?? 0) + 1);
      baris.push(`Total: ${app?.length ?? 0} aktivitas`);
      for (const [j, n] of perJenis) baris.push(`• ${LABEL_JENIS[j] ?? j}: ${n}x`);
      baris.push("", "*Rincian:*");
      for (const a of (app ?? []).slice(0, 15)) {
        baris.push(`• ${formatTanggalLengkap(a.tanggal, true)} ${LABEL_JENIS[a.jenis] ?? a.jenis} ${pMap.get(a.petak_id) ?? ""} — ${prMap.get(a.produk_id) ?? "?"} ${a.jumlah_habis}${a.dosis ? ` (dosis ${a.dosis}${a.satuan_dosis ? ` ${a.satuan_dosis}` : ""})` : ""}${a.volume_air_liter != null ? ` · ${a.volume_air_liter}L air` : ""}${a.target_serangan ? ` · 🎯 ${a.target_serangan}` : ""}`);
      }
      if ((app?.length ?? 0) > 15) baris.push(`…dan ${(app?.length ?? 0) - 15} lainnya`);
    } else if (jenis === "panen") {
      const [{ data: petik }, { data: petak }] = await Promise.all([
        supabase.from("petikan").select("tanggal, kg, grade, omzet, pembeli, petak_id").eq("siklus_id", siklusId).gte("tanggal", dari).lte("tanggal", sampai).order("tanggal"),
        supabase.from("petak").select("id, nama").eq("siklus_id", siklusId),
      ]);
      const pMap = new Map((petak ?? []).map((p: any) => [p.id, p.nama]));
      const kg = (petik ?? []).reduce((a, r) => a + Number(r.kg), 0);
      const omzet = (petik ?? []).reduce((a, r) => a + Number(r.omzet), 0);
      baris.push(`Total: ${kg} kg · omzet ${formatRp(omzet)} (${petik?.length ?? 0} petikan)`);
      const perGrade = new Map<string, { kg: number; omzet: number }>();
      for (const p of petik ?? []) {
        const g = p.grade || "Tanpa grade";
        const c = perGrade.get(g) ?? { kg: 0, omzet: 0 };
        c.kg += Number(p.kg); c.omzet += Number(p.omzet);
        perGrade.set(g, c);
      }
      for (const [g, v] of perGrade) baris.push(`• Grade ${g}: ${v.kg} kg = ${formatRp(v.omzet)}`);
      for (const p of (petik ?? []).slice(0, 10)) {
        baris.push(`• ${formatTanggalLengkap(p.tanggal, true)} ${pMap.get(p.petak_id) ?? ""} — ${p.kg} kg${p.grade ? ` (${p.grade})` : ""} = ${formatRp(Number(p.omzet))}${p.pembeli ? ` · ${p.pembeli}` : ""}`);
      }
      if ((petik?.length ?? 0) > 10) baris.push(`…dan ${(petik?.length ?? 0) - 10} petikan lainnya`);
    } else if (jenis === "stok") {
      const [{ data: beli }, { data: prod }] = await Promise.all([
        supabase.from("pembelian").select("tanggal, supplier, produk_id, jumlah, total, ongkir, sumber_dana").eq("siklus_id", siklusId).gte("tanggal", dari).lte("tanggal", sampai).order("tanggal"),
        supabase.from("produk").select("id, nama").is("deleted_at", null),
      ]);
      const prMap = new Map((prod ?? []).map((p: any) => [p.id, p.nama]));
      const total = (beli ?? []).reduce((a, r) => a + Number(r.total), 0);
      const totalOngkir = (beli ?? []).reduce((a, r) => a + Number(r.ongkir ?? 0), 0);
      baris.push(`Total pembelian: ${formatRp(total)} (${beli?.length ?? 0} nota)`);
      if (totalOngkir > 0) baris.push(`Ongkir: ${formatRp(totalOngkir)} (sudah termasuk dalam total pembelian)`);
      const perProd = new Map<string, number>();
      for (const b of beli ?? []) {
        const n = prMap.get(b.produk_id) ?? "?";
        perProd.set(n, (perProd.get(n) ?? 0) + Number(b.total));
      }
      for (const [n, v] of [...perProd.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
        baris.push(`• ${n}: ${formatRp(v)}`);
      }
      baris.push("", "_Posisi stok lengkap (masuk − terpakai) ada di PDF._");
    } else if (jenis === "modal") {
      const { data: invs } = await supabase.from("investor").select("id, nama").eq("siklus_id", siklusId).is("deleted_at", null);
      const invIds = (invs ?? []).map((i: any) => i.id);
      const invMap = new Map((invs ?? []).map((i: any) => [i.id, i.nama ?? "Investor"]));
      let setoran: any[] = [];
      if (invIds.length > 0) {
        const { data } = await supabase.from("setoran").select("investor_id, tahap, tanggal, jumlah, cara_bayar").in("investor_id", invIds).gte("tanggal", dari).lte("tanggal", sampai).order("tanggal");
        setoran = data ?? [];
      }
      const total = setoran.reduce((a, r) => a + Number(r.jumlah), 0);
      baris.push(`Total setoran: ${formatRp(total)} (${setoran.length} transaksi)`);
      const perInv = new Map<string, number>();
      for (const s of setoran) perInv.set(invMap.get(s.investor_id) ?? "?", (perInv.get(invMap.get(s.investor_id) ?? "?") ?? 0) + Number(s.jumlah));
      for (const [n, v] of perInv) baris.push(`• ${n}: ${formatRp(v)}`);
      for (const s of setoran.slice(0, 10)) {
        baris.push(`• ${formatTanggalLengkap(s.tanggal, true)} ${invMap.get(s.investor_id) ?? "?"} tahap ${s.tahap} — ${formatRp(Number(s.jumlah))} (${s.cara_bayar})`);
      }
      if (setoran.length > 10) baris.push(`…dan ${setoran.length - 10} lainnya`);
    } else if (jenis === "utang") {
      const [{ data: piu }, { data: piuPel }, { data: ut }, { data: utPel }] = await Promise.all([
        supabase.from("penjualan_piutang").select("id, pembeli, jumlah, jatuh_tempo, status, created_at").or(`siklus_id.is.null,siklus_id.eq.${siklusId}`),
        supabase.from("penjualan_piutang_pelunasan").select("piutang_id, jumlah").is("deleted_at", null),
        supabase.from("utang").select("id, tanggal, pihak, jenis, barang_jasa, jumlah, status").eq("siklus_id", siklusId).gte("tanggal", dari).lte("tanggal", sampai).is("deleted_at", null),
        supabase.from("utang_pelunasan").select("utang_id, jumlah").eq("siklus_id", siklusId).is("deleted_at", null),
      ]);
      const pelPiu = new Map<string, number>();
      for (const p of piuPel ?? []) pelPiu.set(p.piutang_id, (pelPiu.get(p.piutang_id) ?? 0) + Number(p.jumlah));
      const pelUt = new Map<string, number>();
      for (const p of utPel ?? []) pelUt.set(p.utang_id, (pelUt.get(p.utang_id) ?? 0) + Number(p.jumlah));
      const piuRows = (piu ?? []).filter((p: any) => (p.created_at ?? "").slice(0, 10) >= dari && (p.created_at ?? "").slice(0, 10) <= sampai);
      const sisaPiu = piuRows.reduce((a, p) => a + Math.max(0, Number(p.jumlah) - (pelPiu.get(p.id) ?? 0)), 0);
      const sisaUt = (ut ?? []).reduce((a, u) => a + Math.max(0, Number(u.jumlah) - (pelUt.get(u.id) ?? 0)), 0);
      const telat = piuRows.filter((p: any) => p.jatuh_tempo && p.jatuh_tempo < sampai && p.status !== "lunas").length;
      baris.push(`Piutang belum tertagih: ${formatRp(sisaPiu)} (${piuRows.length} tagihan${telat ? `, ${telat} lewat jatuh tempo` : ""})`);
      baris.push(`Utang belum lunas: ${formatRp(sisaUt)} (${ut?.length ?? 0} pos)`);
      baris.push("", "*Utang:*" );
      for (const u of (ut ?? []).slice(0, 8)) {
        const sisa = Math.max(0, Number(u.jumlah) - (pelUt.get(u.id) ?? 0));
        baris.push(`• ${formatTanggalLengkap(u.tanggal, true)} ${u.pihak} — sisa ${formatRp(sisa)}${u.status === "lunas" ? " (lunas)" : ""}`);
      }
      baris.push("", "*Piutang terbesar:*" );
      const piuSort = piuRows
        .map((p: any) => ({ p, sisa: Math.max(0, Number(p.jumlah) - (pelPiu.get(p.id) ?? 0)) }))
        .filter((x) => x.sisa > 0)
        .sort((a, b) => b.sisa - a.sisa)
        .slice(0, 8);
      for (const x of piuSort) baris.push(`• ${x.p.pembeli} — sisa ${formatRp(x.sisa)} (tempo ${x.p.jatuh_tempo ?? "-"})`);
    } else if (jenis === "biaya") {
      const [{ data: abs }, { data: keluar }] = await Promise.all([
        supabase.from("absensi").select("kegiatan, jumlah_hari, upah").eq("siklus_id", siklusId).gte("tanggal", dari).lte("tanggal", sampai),
        supabase.from("pengeluaran").select("tanggal, kategori, barang_jasa, kegiatan, total").eq("siklus_id", siklusId).gte("tanggal", dari).lte("tanggal", sampai),
      ]);
      const perKeg = new Map<string, { upah: number; hari: number }>();
      for (const a of abs ?? []) {
        const k = (a.kegiatan ?? "").trim() || "Lainnya";
        const c = perKeg.get(k) ?? { upah: 0, hari: 0 };
        c.upah += Number(a.upah); c.hari += Number(a.jumlah_hari);
        perKeg.set(k, c);
      }
      const totUpah = [...perKeg.values()].reduce((a, v) => a + v.upah, 0);
      baris.push(`Upah per kegiatan: ${formatRp(totUpah)}`);
      for (const [k, v] of [...perKeg.entries()].sort((a, b) => b[1].upah - a[1].upah).slice(0, 8)) {
        baris.push(`• ${k}: ${v.hari} hari = ${formatRp(v.upah)}`);
      }
      const perKat = new Map<string, number>();
      for (const k of keluar ?? []) perKat.set(k.kategori, (perKat.get(k.kategori) ?? 0) + Number(k.total));
      const totKeluar = [...perKat.values()].reduce((a, b) => a + b, 0);
      baris.push("", `Pengeluaran lain: ${formatRp(totKeluar)}`);
      for (const [k, v] of [...perKat.entries()].sort((a, b) => b[1] - a[1])) {
        baris.push(`• ${LABEL_KATEGORI[k] ?? k}: ${formatRp(v)}`);
      }
      const perKegiatan = new Map<string, number>();
      for (const k of keluar ?? []) {
        if (!k.kegiatan) continue;
        perKegiatan.set(k.kegiatan, (perKegiatan.get(k.kegiatan) ?? 0) + Number(k.total));
      }
      if (perKegiatan.size > 0) {
        baris.push("", "Biaya operasional per kegiatan:");
        for (const [k, v] of [...perKegiatan.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
          baris.push(`• ${k}: ${formatRp(v)}`);
        }
      }
    } else if (jenis === "kas") {
      const [{ data: akun }, { data: km }, { data: kk }] = await Promise.all([
        supabase.from("akun_dana").select("id, nama, jenis, saldo_awal").eq("aktif", true),
        supabase.from("kas_masuk").select("akun_id, jumlah").gte("tanggal", dari).lte("tanggal", sampai).is("deleted_at", null),
        supabase.from("kas_keluar").select("akun_id, jumlah").gte("tanggal", dari).lte("tanggal", sampai).is("deleted_at", null),
      ]);
      const { data: invs } = await supabase.from("investor").select("id").eq("siklus_id", siklusId).is("deleted_at", null);
      const invIds = (invs ?? []).map((i: any) => i.id);
      const [{ data: set }, { data: kel }, { data: tal }, { data: pb }, { data: pby }] = await Promise.all([
        invIds.length
          ? supabase.from("setoran").select("akun_id, jumlah").in("investor_id", invIds).gte("tanggal", dari).lte("tanggal", sampai)
          : Promise.resolve({ data: [] as any[] }),
        supabase.from("pengeluaran").select("akun_id, total").eq("siklus_id", siklusId).eq("sumber_dana", "kas").gte("tanggal", dari).lte("tanggal", sampai),
        supabase.from("talangan").select("akun_id, jumlah").eq("siklus_id", siklusId).gte("tanggal", dari).lte("tanggal", sampai),
        supabase.from("pembelian").select("akun_id, total").eq("siklus_id", siklusId).eq("sumber_dana", "kas").gte("tanggal", dari).lte("tanggal", sampai),
        supabase.from("pembelian_bayar").select("akun_id, jumlah").eq("siklus_id", siklusId).eq("sumber_dana", "kas").gte("tanggal", dari).lte("tanggal", sampai).is("deleted_at", null),
      ]);
      for (const a of akun ?? []) {
        const id = a.id;
        const masuk =
          (km ?? []).filter((r: any) => r.akun_id === id).reduce((s: number, r: any) => s + Number(r.jumlah), 0) +
          (set ?? []).filter((r: any) => r.akun_id === id).reduce((s: number, r: any) => s + Number(r.jumlah), 0) +
          (tal ?? []).filter((r: any) => r.akun_id === id).reduce((s: number, r: any) => s + Number(r.jumlah), 0);
        const keluar =
          (kk ?? []).filter((r: any) => r.akun_id === id).reduce((s: number, r: any) => s + Number(r.jumlah), 0) +
          (kel ?? []).filter((r: any) => r.akun_id === id).reduce((s: number, r: any) => s + Number(r.total), 0) +
          (pb ?? []).filter((r: any) => r.akun_id === id).reduce((s: number, r: any) => s + Number(r.total), 0) +
          (pby ?? []).filter((r: any) => r.akun_id === id).reduce((s: number, r: any) => s + Number(r.jumlah), 0);
        baris.push(`• ${a.nama} (${a.jenis}): saldo awal ${formatRp(Number(a.saldo_awal))} · +${formatRp(masuk)} / -${formatRp(keluar)} → ${formatRp(Number(a.saldo_awal) + masuk - keluar)}`);
      }
      baris.push("", "_Rincian mutasi per akun ada di PDF._");
    } else if (jenis === "kesehatan") {
      const [{ data: petak }, { data: obs }] = await Promise.all([
        supabase.from("petak").select("id, nama").eq("siklus_id", siklusId),
        supabase.from("pengamatan").select("tanggal, petak_id, jenis, tingkat, jumlah_mati, tindakan").eq("siklus_id", siklusId).neq("jenis", "cuaca").gte("tanggal", dari).lte("tanggal", sampai).order("tanggal"),
      ]);
      const pMap = new Map((petak ?? []).map((p: any) => [p.id, p.nama]));
      const totalMati = (obs ?? []).reduce((a, o: any) => a + Number(o.jumlah_mati ?? 0), 0);
      baris.push(`${obs?.length ?? 0} pengamatan · total kematian ${totalMati} tanaman`);
      const perPetak = new Map<string, number>();
      for (const o of obs ?? []) {
        const n = o.petak_id ? pMap.get(o.petak_id) ?? "-" : "Umum";
        perPetak.set(n, (perPetak.get(n) ?? 0) + Number(o.jumlah_mati ?? 0));
      }
      for (const [n, v] of [...perPetak.entries()].sort((a, b) => b[1] - a[1])) {
        baris.push(`• ${n}: ${v} mati`);
      }
      baris.push("", "*15 pengamatan terakhir:*" );
      for (const o of (obs ?? []).slice(-15).reverse()) {
        baris.push(`• ${formatTanggalLengkap(o.tanggal, true)} ${o.petak_id ? pMap.get(o.petak_id) ?? "" : "Umum"} — ${o.jenis}${o.tingkat ? ` (${o.tingkat})` : ""}${o.jumlah_mati ? ` · ${o.jumlah_mati} mati` : ""}${o.tindakan ? ` · ${o.tindakan}` : ""}`);
      }
    } else if (jenis === "proyeksi") {
      const { data: s } = await supabase.from("siklus").select("kebutuhan_modal, aset_nilai, persen_minimum_dana").eq("id", siklusId).maybeSingle();
      const { data: invs } = await supabase.from("investor").select("id").eq("siklus_id", siklusId).is("deleted_at", null);
      const invIds = (invs ?? []).map((i: any) => i.id);
      const [{ data: petik }, { data: keluar }, { data: setoran }, { data: petak }, { data: beli }, { data: app }] = await Promise.all([
        supabase.from("petikan").select("kg, omzet").eq("siklus_id", siklusId).lte("tanggal", sampai),
        supabase.from("pengeluaran").select("total").eq("siklus_id", siklusId).lte("tanggal", sampai),
        invIds.length
          ? supabase.from("setoran").select("jumlah").in("investor_id", invIds)
          : Promise.resolve({ data: [] as any[] }),
        supabase.from("petak").select("jumlah_tanaman").eq("siklus_id", siklusId),
        supabase.from("pembelian").select("produk_id, tanggal, jumlah, total").eq("siklus_id", siklusId),
        supabase.from("aplikasi").select("produk_id, tanggal, jumlah_habis, created_at").eq("siklus_id", siklusId),
      ]);
      const omzet = (petik ?? []).reduce((a, r: any) => a + Number(r.omzet), 0);
      const kg = (petik ?? []).reduce((a, r: any) => a + Number(r.kg), 0);
      const biayaOp = (keluar ?? []).reduce((a, r: any) => a + Number(r.total), 0);
      const dana = (setoran ?? []).reduce((a, r: any) => a + Number(r.jumlah), 0);
      const totalTanaman = (petak ?? []).reduce((a, r: any) => a + (r.jumlah_tanaman != null ? Number(r.jumlah_tanaman) : 0), 0);
      const modalProyek = Number(s?.kebutuhan_modal ?? 0);
      // FIFO: lot pembelian urut tanggal dikonsumsi aplikasi urut tanggal.
      const lotMap = new Map<string, { sisa: number; hargaSatuan: number }[]>();
      const avgMap = new Map<string, { qty: number; nilai: number }>();
      for (const b of [...(beli ?? [])].sort((x: any, y: any) => String(x.tanggal).localeCompare(String(y.tanggal)))) {
        if (!b.produk_id) continue;
        const qty = Number(b.jumlah ?? 0);
        const lot = { sisa: qty, hargaSatuan: qty > 0 ? Number(b.total ?? 0) / qty : 0 };
        if (!lotMap.has(b.produk_id)) lotMap.set(b.produk_id, []);
        lotMap.get(b.produk_id)!.push(lot);
        const avg = avgMap.get(b.produk_id) ?? { qty: 0, nilai: 0 };
        avg.qty += qty;
        avg.nilai += Number(b.total ?? 0);
        avgMap.set(b.produk_id, avg);
      }
      const totalBeli = (beli ?? []).reduce((a, r: any) => a + Number(r.total), 0);
      let biayaProduk = 0;
      const appUrut = [...(app ?? [])].sort(
        (x: any, y: any) => String(x.tanggal).localeCompare(String(y.tanggal)) || String(x.created_at ?? "").localeCompare(String(y.created_at ?? "")),
      );
      for (const a of appUrut) {
        if (!a.produk_id) continue;
        let sisaPakai = Number(a.jumlah_habis ?? 0);
        if (sisaPakai <= 0) continue;
        for (const lot of lotMap.get(a.produk_id) ?? []) {
          if (sisaPakai <= 0) break;
          if (lot.sisa <= 0) continue;
          const ambil = Math.min(lot.sisa, sisaPakai);
          biayaProduk += ambil * lot.hargaSatuan;
          lot.sisa -= ambil;
          sisaPakai -= ambil;
        }
        if (sisaPakai > 0) {
          const avg = avgMap.get(a.produk_id);
          if (avg && avg.qty > 0) biayaProduk += sisaPakai * (avg.nilai / avg.qty);
        }
      }
      biayaProduk = Math.round(biayaProduk);
      const nilaiStok = Math.max(0, totalBeli - biayaProduk);
      baris.push(`_Estimasi berjalan per ${sampai} — posisi final di rekap & penutupan._`, "");
      baris.push(`Dana terkumpul: ${formatRp(dana)} dari kebutuhan ${formatRp(modalProyek)}`);
      baris.push(`Omzet panen: ${formatRp(omzet)} (${kg} kg)`);
      baris.push(`Biaya operasional tercatat: ${formatRp(biayaOp)}`);
      if (totalBeli > 0) {
        baris.push(`Produk: dibeli ${formatRp(totalBeli)} · terpakai ${formatRp(biayaProduk)} · sisa stok ±${formatRp(nilaiStok)}`);
      }
      baris.push(`Estimasi laba kotor (omzet − biaya op − produk terpakai): ${formatRp(omzet - biayaOp - biayaProduk)}`);
      if (totalTanaman > 0) baris.push(`Biaya per tanaman (per ${totalTanaman} tanaman, blm termasuk upah/utang): ${formatRp(Math.round((biayaOp + biayaProduk) / totalTanaman))}`);
      baris.push("", "_Upah belum & utang belum diperhitungkan di rekap — lihat PDF untuk rincian lengkap._");
    } else if (jenis === "biaya_berjalan") {
      const { data: s } = await supabase.from("siklus").select("kebutuhan_modal, aset_nilai").eq("id", siklusId).maybeSingle();
      const [{ data: petik }, { data: keluar }, { data: pekerja }, { data: abs }, { data: ut }, { data: utPel }, { data: beli }, { data: app }] = await Promise.all([
        supabase.from("petikan").select("id, tanggal, kg, grade, harga_per_kg, omzet").eq("siklus_id", siklusId).lte("tanggal", sampai).order("tanggal"),
        supabase.from("pengeluaran").select("kategori, total, tanggal, kegiatan").eq("siklus_id", siklusId).lte("tanggal", sampai),
        supabase.from("pekerja").select("id, nama").is("deleted_at", null),
        supabase.from("absensi").select("pekerja_id, tanggal, petikan_id, jenis_kegiatan, kegiatan, upah, terbayar, status_bayar").eq("siklus_id", siklusId).lte("tanggal", sampai).limit(5000),
        supabase.from("utang").select("id, jenis, jumlah").eq("siklus_id", siklusId).eq("status", "belum_lunas").is("deleted_at", null),
        supabase.from("utang_pelunasan").select("utang_id, jumlah").eq("siklus_id", siklusId).is("deleted_at", null),
        supabase.from("pembelian").select("produk_id, tanggal, jumlah, total").eq("siklus_id", siklusId).lte("tanggal", sampai),
        supabase.from("aplikasi").select("produk_id, tanggal, jumlah_habis, created_at").eq("siklus_id", siklusId).lte("tanggal", sampai),
      ]);
      // FIFO produk (sama seperti proyeksi)
      const lotMap = new Map<string, { sisa: number; hargaSatuan: number }[]>();
      const avgMap = new Map<string, { qty: number; nilai: number }>();
      for (const b of [...(beli ?? [])].sort((x: any, y: any) => String(x.tanggal).localeCompare(String(y.tanggal)))) {
        if (!b.produk_id) continue;
        const qty = Number(b.jumlah ?? 0);
        const lot = { sisa: qty, hargaSatuan: qty > 0 ? Number(b.total ?? 0) / qty : 0 };
        if (!lotMap.has(b.produk_id)) lotMap.set(b.produk_id, []);
        lotMap.get(b.produk_id)!.push(lot);
        const avg = avgMap.get(b.produk_id) ?? { qty: 0, nilai: 0 };
        avg.qty += qty; avg.nilai += Number(b.total ?? 0);
        avgMap.set(b.produk_id, avg);
      }
      let biayaProduk = 0;
      const appUrut = [...(app ?? [])].sort((x: any, y: any) => String(x.tanggal).localeCompare(String(y.tanggal)) || String(x.created_at ?? "").localeCompare(String(y.created_at ?? "")));
      for (const a of appUrut) {
        if (!a.produk_id) continue;
        let sisaPakai = Number(a.jumlah_habis ?? 0);
        if (sisaPakai <= 0) continue;
        for (const lot of lotMap.get(a.produk_id) ?? []) {
          if (sisaPakai <= 0) break;
          if (lot.sisa <= 0) continue;
          const ambil = Math.min(lot.sisa, sisaPakai);
          biayaProduk += ambil * lot.hargaSatuan;
          lot.sisa -= ambil; sisaPakai -= ambil;
        }
        if (sisaPakai > 0) {
          const avg = avgMap.get(a.produk_id);
          if (avg && avg.qty > 0) biayaProduk += sisaPakai * (avg.nilai / avg.qty);
        }
      }
      biayaProduk = Math.round(biayaProduk);
      // Upah belum per pekerja (sisa) + total upah petik per tanggal
      const pelUtMap = new Map<string, number>();
      for (const pl of utPel ?? []) pelUtMap.set(pl.utang_id, (pelUtMap.get(pl.utang_id) ?? 0) + Number(pl.jumlah));
      const sisaUtang = (u: any) => Math.max(0, Number(u.jumlah) - (pelUtMap.get(u.id) ?? 0));
      const utangBelum = (ut ?? []).filter((u: any) => u.jenis !== "pembelian").reduce((a, u: any) => a + sisaUtang(u), 0);
      const petaNama = new Map((pekerja ?? []).map((w: any) => [w.id, w.nama]));
      const upahBelumPerPekerja = new Map<string, number>();
      const upahPetikPerTgl = new Map<string, number>();
      let upahBelum = 0;
      for (const a of abs ?? []) {
        const sisa = a.status_bayar === "lunas" ? 0 : Math.max(0, Number(a.upah ?? 0) - Number(a.terbayar ?? 0));
        if (sisa > 0) {
          upahBelum += sisa;
          upahBelumPerPekerja.set(a.pekerja_id, (upahBelumPerPekerja.get(a.pekerja_id) ?? 0) + sisa);
        }
        const adalahPetik = a.petikan_id != null || a.jenis_kegiatan === "petik" || (a.kegiatan ?? "").startsWith("Petik");
        if (adalahPetik) upahPetikPerTgl.set(a.tanggal, (upahPetikPerTgl.get(a.tanggal) ?? 0) + Number(a.upah ?? 0));
      }
      const biayaOp = (keluar ?? []).reduce((a, r: any) => a + Number(r.total), 0);
      const totalBiaya = biayaOp + upahBelum + utangBelum + biayaProduk;
      const omzet = (petik ?? []).reduce((a, r: any) => a + Number(r.omzet ?? 0), 0);
      const kgPanen = (petik ?? []).reduce((a, r: any) => a + Number(r.kg ?? 0), 0);
      // Harga referensi = rata-rata tertimbang petikan
      const hargaRef = kgPanen > 0 ? Math.round((petik ?? []).reduce((a, r: any) => a + Number(r.kg ?? 0) * Number(r.harga_per_kg ?? 0), 0) / kgPanen) : 0;
      const kgEq = (rupiah: number) => (hargaRef > 0 ? rupiah / hargaRef : 0);
      baris.push(`_Biaya berjalan per ${sampai} — estimasi, rincian lengkap di PDF._`, "");
      baris.push(`Total biaya berjalan: ${formatRp(totalBiaya)}`);
      baris.push(`= op ${formatRp(biayaOp)} + upah belum ${formatRp(upahBelum)} + utang ${formatRp(utangBelum)} + produk FIFO ${formatRp(biayaProduk)}`);
      baris.push(`Omzet panen ${formatRp(omzet)} (${kgPanen} kg) · estimasi laba ${formatRp(omzet - totalBiaya)}`);
      if (hargaRef > 0) {
        baris.push("", `Konversi @ ${formatRp(hargaRef)}/kg:`);
        baris.push(`• Biaya berjalan ≈ ${kgEq(totalBiaya).toFixed(1)} kg cabai`);
        baris.push(`• Bersih estimasi ≈ ${Math.max(0, kgPanen - kgEq(totalBiaya)).toFixed(1)} kg`);
        const perKat2 = new Map<string, number>();
        for (const k of keluar ?? []) perKat2.set(k.kategori, (perKat2.get(k.kategori) ?? 0) + Number(k.total));
        for (const [nama, sisa] of [...upahBelumPerPekerja.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)) {
          perKat2.set(`Upah blm — ${petaNama.get(nama) ?? "?"}`, sisa);
        }
        for (const [k, v] of [...perKat2.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
          baris.push(`• ${k}: ${formatRp(v)} ≈ ${kgEq(v).toFixed(1)} kg`);
        }
      }
      // Per petikan per tanggal (5 terakhir)
      const perTgl = new Map<string, { kg: number; omzet: number; harga: number }>();
      for (const r of petik ?? []) {
        const cur = perTgl.get(r.tanggal) ?? { kg: 0, omzet: 0, harga: 0 };
        cur.kg += Number(r.kg ?? 0);
        cur.omzet += Number(r.omzet ?? 0);
        perTgl.set(r.tanggal, cur);
      }
      const tglList = [...perTgl.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 5);
      if (tglList.length > 0) {
        const biayaPanenPerTgl = new Map<string, number>();
        for (const k of keluar ?? []) {
          if ((k.kegiatan ?? "").startsWith("Petik/Panen")) biayaPanenPerTgl.set(k.tanggal, (biayaPanenPerTgl.get(k.tanggal) ?? 0) + Number(k.total));
        }
        baris.push("", "Per petikan (terakhir):");
        for (const [tgl, v] of tglList) {
          const hargaT = v.kg > 0 ? Math.round(v.omzet / v.kg) : 0;
          const biayaT = (biayaPanenPerTgl.get(tgl) ?? 0) + (upahPetikPerTgl.get(tgl) ?? 0);
          const kgT = hargaT > 0 ? biayaT / hargaT : 0;
          const bersih = v.omzet - biayaT;
          baris.push(`• ${formatTanggalLengkap(tgl, true)}: ${v.kg} kg @${formatRp(hargaT)} = ${formatRp(v.omzet)} · biaya ${formatRp(biayaT)} ≈ ${kgT.toFixed(1)} kg · bersih ${formatRp(bersih)}${bersih >= 0 ? ` (${(v.kg - kgT).toFixed(1)} kg)` : ""}`);
        }
      }
    } else if (jenis === "pemakaian") {
      const [{ data: app }, { data: petak }, { data: prod }] = await Promise.all([
        supabase.from("aplikasi").select("tanggal, jenis, petak_id, produk_id, jumlah_habis, dosis, satuan_dosis").eq("siklus_id", siklusId).gte("tanggal", dari).lte("tanggal", sampai).order("tanggal"),
        supabase.from("petak").select("id, nama").eq("siklus_id", siklusId),
        supabase.from("produk").select("id, nama, satuan_default").is("deleted_at", null),
      ]);
      const pMap = new Map((petak ?? []).map((p: any) => [p.id, p.nama]));
      const prMap = new Map((prod ?? []).map((p: any) => [p.id, p.nama]));
      const perProd = new Map<string, { total: number; jml: number; dosis: number[] }>();
      for (const a of app ?? []) {
        const n = prMap.get(a.produk_id) ?? "?";
        const c = perProd.get(n) ?? { total: 0, jml: 0, dosis: [] };
        c.total += Number(a.jumlah_habis); c.jml += 1;
        if (a.dosis != null) c.dosis.push(Number(a.dosis));
        perProd.set(n, c);
      }
      baris.push(`Total: ${app?.length ?? 0} aplikasi pemakaian`);
      for (const [n, v] of [...perProd.entries()].sort((a, b) => b[1].total - a[1].total)) {
        const d = v.dosis.length ? ` · dosis ${Math.min(...v.dosis)}–${Math.max(...v.dosis)}` : "";
        baris.push(`• ${n}: ${v.total} (${v.jml}x)${d}`);
      }
      baris.push("", "*10 pemakaian terakhir:*" );
      for (const a of (app ?? []).slice(-10).reverse()) {
        baris.push(`• ${formatTanggalLengkap(a.tanggal, true)} ${pMap.get(a.petak_id) ?? "Umum"} — ${LABEL_JENIS[a.jenis] ?? a.jenis} · ${prMap.get(a.produk_id) ?? "?"} ${a.jumlah_habis}${a.dosis ? ` (dosis ${a.dosis}${a.satuan_dosis ? ` ${a.satuan_dosis}` : ""})` : ""}`);
      }
    } else if (jenis === "cuaca") {
      const [{ data: petak }, { data: obs }] = await Promise.all([
        supabase.from("petak").select("id, nama").eq("siklus_id", siklusId),
        supabase.from("pengamatan").select("tanggal, petak_id, cuaca, curah_hujan_mm, tindakan, keterangan_cuaca").eq("siklus_id", siklusId).eq("jenis", "cuaca").gte("tanggal", dari).lte("tanggal", sampai).order("tanggal"),
      ]);
      const pMap = new Map((petak ?? []).map((p: any) => [p.id, p.nama]));
      const rows = obs ?? [];
      const totalHujan = rows.reduce((a: number, r: any) => a + Number(r.curah_hujan_mm ?? 0), 0);
      const hariHujan = rows.filter((r: any) => Number(r.curah_hujan_mm ?? 0) > 0).length;
      baris.push(`${rows.length} catatan cuaca · ${hariHujan} hari hujan · total ${totalHujan} mm`);
      const tglHujan = new Set(rows.filter((r: any) => Number(r.curah_hujan_mm ?? 0) > 0).map((r: any) => r.tanggal));
      let kemarauMax = 0, run = 0;
      const cur = new Date(dari), end = new Date(sampai);
      while (cur <= end) {
        const iso = cur.toISOString().slice(0, 10);
        if (tglHujan.has(iso)) run = 0; else { run += 1; kemarauMax = Math.max(kemarauMax, run); }
        cur.setDate(cur.getDate() + 1);
      }
      baris.push(`Rentetan kemarau terpanjang: ${kemarauMax} hari`);
      baris.push("", "*Catatan terakhir:*" );
      for (const o of rows.slice(-10).reverse()) {
        baris.push(`• ${formatTanggalLengkap(o.tanggal, true)} ${o.petak_id ? pMap.get(o.petak_id) ?? "" : "Umum"} — ${o.cuaca ? `${o.cuaca.replace("_", " ")} · ` : ""}${o.keterangan_cuaca ?? o.tindakan ?? "-"}${o.curah_hujan_mm != null ? ` · ${o.curah_hujan_mm} mm` : ""}`);
      }
    } else if (jenis === "lahan") {
      // Lintas siklus: ringkas per siklus (petak dirinci di PDF)
      const [{ data: semuaSiklus }, { data: petikSemua }, { data: obsSemua }] = await Promise.all([
        supabase.from("siklus").select("id, nama, tanggal_mulai, varietas").order("tanggal_mulai"),
        supabase.from("petikan").select("siklus_id, kg, omzet"),
        supabase.from("pengamatan").select("siklus_id, jumlah_mati").neq("jenis", "cuaca"),
      ]);
      const sMap = new Map((semuaSiklus ?? []).map((s: any) => [s.id, s]));
      for (const s of semuaSiklus ?? []) {
        const kg = (petikSemua ?? []).filter((p: any) => p.siklus_id === s.id).reduce((a: number, p: any) => a + Number(p.kg), 0);
        const om = (petikSemua ?? []).filter((p: any) => p.siklus_id === s.id).reduce((a: number, p: any) => a + Number(p.omzet), 0);
        const mati = (obsSemua ?? []).filter((o: any) => o.siklus_id === s.id).reduce((a: number, o: any) => a + Number(o.jumlah_mati ?? 0), 0);
        baris.push(`• ${s.nama} (${formatTanggalLengkap(String(s.tanggal_mulai).slice(0, 10), true)})${s.varietas ? ` · ${s.varietas}` : ""}: ${kg} kg · ${formatRp(om)} · mati ${mati}`);
      }
      void sMap;
    }

    const pesan = baris.join("\n");
    const { data: chats } = await supabase
      .from("chat_telegram")
      .select("chat_id, siklus_id")
      .eq("aktif", true)
      .eq("peran", "pengelola");
    const target = (chats ?? []).filter((c: any) => !c.siklus_id || c.siklus_id === siklusId);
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
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
