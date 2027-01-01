// supabase/functions/investor-view/index.ts
// Endpoint baca-saja untuk investor tanpa login (PRD bagian 4.11-4.12).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { hitungPorsiPihak } from "../../../packages/core/src/modal.ts";
import { ringkasStokProdukSiklus } from "../../../packages/core/src/biayaProdukFifo.ts";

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

// Verifikasi token investor -> baris investor (null bila tidak valid/dicabut).
async function cariInvestor(token: string) {
  const tokenHash = await sha256Hex(token);
  const { data: inv } = await supabase
    .from("investor")
    .select("id, siklus_id, nama, status, token_dicabut_at")
    .eq("token_read_hash", tokenHash)
    .is("deleted_at", null)
    .maybeSingle();
  if (!inv || inv.token_dicabut_at) return null;
  return inv;
}

// Ringkasan ketentuan utama MoU untuk ditampilkan di halaman investor (F).
const KETENTUAN_MOU = [
  "Bagi hasil laba bersih 40% untuk investor, 60% untuk pengelola.",
  "Pengembalian modal didahulukan sebelum pembagian laba.",
  "Porsi dihitung dari setoran modal sampai tanggal 7 Februari 2027 (sementara).",
  "Cadangan dana dipakai untuk pemeliharaan; sisa akhir siklus masuk pengembalian modal dulu.",
  "Pembayaran dicatat sebagai kuitansi digital dan ditandatangani investor.",
];

function formatRp(n: number): string {
  return "Rp" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

// CSV sederhana untuk ekspor data milik investor sendiri (D).
function buatCsvInvestor(data: {
  setoran: any[];
  kuitansi: any[];
  porsi: any[];
}): string {
  const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const baris = [
    ["jenis", "tanggal", "keterangan", "jumlah_rp", "status"].join(","),
    ...data.setoran.map((s) =>
      ["setoran", s.tanggal, `setoran tahap ${s.tahap ?? "-"}`, s.jumlah, ""].map(esc).join(","),
    ),
    ...data.kuitansi.map((k) =>
      ["kuitansi", k.created_at?.slice(0, 10), k.keterangan ?? k.jenis, k.jumlah, k.ttd_at ? "ditandatangani" : "belum"].map(esc).join(","),
    ),
    ...data.porsi.map((p) =>
      ["penutupan_porsi", p.created_at?.slice(0, 10), `hak akhir porsi ${(Number(p.porsi_bps ?? 0) / 100).toFixed(1)}%`, Number(p.hak_anda ?? 0), ""].map(esc).join(","),
    ),
  ];
  return "﻿" + baris.join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }

  try {
    // --- POST: aksi tulis (saat ini hanya TTD kuitansi) ---
    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      const token = String(body?.token ?? "").trim();
      const inv = token ? await cariInvestor(token) : null;
      if (!inv) {
        return new Response(JSON.stringify({ error: "Token tidak valid." }), {
          status: 403, headers: CORS,
        });
      }
      if (body?.action === "ttd_kuitansi") {
        const kuitansiId = String(body.kuitansi_id ?? "").trim();
        const nama = String(body.nama ?? "").trim().slice(0, 100);
        if (!kuitansiId || !nama) {
          return new Response(JSON.stringify({ error: "Nama penandatangan wajib diisi." }), {
            status: 400, headers: CORS,
          });
        }
        const { data: k } = await supabase
          .from("kuitansi")
          .select("id, investor_id, ttd_at")
          .eq("id", kuitansiId)
          .is("deleted_at", null)
          .maybeSingle();
        if (!k || k.investor_id !== inv.id) {
          return new Response(JSON.stringify({ error: "Kuitansi tidak ditemukan." }), {
            status: 404, headers: CORS,
          });
        }
        if (k.ttd_at) {
          return new Response(JSON.stringify({ error: "Kuitansi sudah ditandatangani." }), {
            status: 409, headers: CORS,
          });
        }
        const { error: errUpd } = await supabase
          .from("kuitansi")
          .update({ ttd_oleh: nama, ttd_at: new Date().toISOString() })
          .eq("id", kuitansiId);
        if (errUpd) throw errUpd;
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: CORS });
      }
      return new Response(JSON.stringify({ error: "Aksi tidak dikenal." }), {
        status: 400, headers: CORS,
      });
    }

    if (req.method !== "GET") {
      return new Response(JSON.stringify({ error: "Metode tidak didukung." }), {
        status: 405, headers: CORS,
      });
    }

    const url = new URL(req.url);
    const token = url.searchParams.get("token")?.trim() ?? "";
    if (!token) {
      return new Response(JSON.stringify({ error: "Token tidak ditemukan." }), {
        status: 400,
        headers: CORS,
      });
    }

    const inv = await cariInvestor(token);
    if (!inv) {
      return new Response(JSON.stringify({ error: "Tautan tidak valid atau sudah dicabut." }), {
        status: 403,
        headers: CORS,
      });
    }

    const [{ data: siklus }, { data: allInv }, { data: cad }, { data: perList }, { data: petList }] =
      await Promise.all([
        supabase
          .from("siklus")
          .select("id, nama, kebutuhan_modal, aset_nilai, batas_status_dana, status, stok_akhir_keputusan, stok_akhir_estimasi, stok_akhir_nilai, stok_akhir_harga_jual")
          .eq("id", inv.siklus_id)
          .single(),
        supabase.from("investor").select("id").eq("siklus_id", inv.siklus_id),
        supabase
          .from("cadangan_mutasi")
          .select("saldo_sesudah")
          .eq("siklus_id", inv.siklus_id)
          .order("created_at", { ascending: false })
          .limit(1),
        supabase
          .from("periode")
          .select("nomor, tanggal, kas_tersedia, cadangan_masuk, pengembalian_modal, laba_periode, sisa_modal, status")
          .eq("siklus_id", inv.siklus_id)
          .order("nomor", { ascending: false }),
        supabase
          .from("petikan")
          .select("tanggal, kg, omzet, harga_per_kg")
          .eq("siklus_id", inv.siklus_id)
          .order("tanggal", { ascending: true }),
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
      asetRows,
      talRows,
      pgRows,
      pbRows,
      petAll,
      aplRows,
      obsRows,
      pekerjaRows,
      absRows,
      petakRows,
      talDetailRows,
      pgAllRows,
      pbAllRows,
      piuRows,
      pbagiRows,
      cadMutRows,
      pbbRows,
      penRow,
      porsiRow,
      kuitRows,
      utangRows,
      utangPelRows,
      siklusDetailRows,
      aplSemuaRows,
    ] = await Promise.all([
      safe(supabase.from("akun_dana").select("id, nama, jenis, saldo_awal, aktif").is("deleted_at", null)),
      safe(supabase.from("kas_masuk").select("akun_id, jumlah, tanggal").is("deleted_at", null)),
      safe(supabase.from("kas_keluar").select("akun_id, jumlah, tanggal").is("deleted_at", null)),
      safe(supabase.from("setoran").select("akun_id, jumlah, tanggal").in("investor_id", invIds)),
      safe(supabase.from("kontribusi_non_tunai").select("investor_id, tanggal, kategori, uraian, nilai, bukti_ref").eq("siklus_id", inv.siklus_id).order("tanggal")),
      safe(supabase.from("talangan").select("akun_id, jumlah, tanggal").eq("siklus_id", inv.siklus_id)),
      safe(
        supabase
          .from("pengeluaran")
          .select("akun_id, total, sumber_dana, kategori, tanggal, barang_jasa, metode")
          .eq("siklus_id", inv.siklus_id)
          .order("tanggal", { ascending: false })
          .limit(30),
      ),
      safe(
        supabase
          .from("pembelian")
          .select("akun_id, total, sumber_dana, tanggal, supplier, produk:produk_id(nama)")
          .eq("siklus_id", inv.siklus_id)
          .order("tanggal", { ascending: false })
          .limit(30),
      ),
      safe(supabase.from("petikan").select("kg, omzet, grade").eq("siklus_id", inv.siklus_id)),
      safe(
        supabase
          .from("aplikasi")
          .select("jenis, tanggal, jumlah_habis, dosis, satuan_dosis, volume_air_liter, cuaca, suhu_c, target_serangan, pekerja_ids, catatan, petak:petak_id(nama), produk:produk_id(nama)")
          .eq("siklus_id", inv.siklus_id)
          .order("tanggal", { ascending: false })
          .limit(30),
      ),
      safe(
        supabase
          .from("pengamatan")
          .select("tanggal, jenis, tingkat, tindakan, curah_hujan_mm, keterangan_cuaca, cuaca, jumlah_mati, bukti_ref, petak:petak_id(nama)")
          .eq("siklus_id", inv.siklus_id)
          .order("tanggal", { ascending: false })
          .limit(100),
      ),
      safe(
        supabase
          .from("pekerja")
          .select("id, nama, status, upah_default")
          .is("deleted_at", null),
      ),
      safe(
        supabase
          .from("absensi")
          .select("pekerja_id, tanggal, kegiatan, jenis_kegiatan, kg_pekerja, jumlah_hari, upah, terbayar, status_bayar")
          .eq("siklus_id", inv.siklus_id)
          .order("tanggal", { ascending: false })
          .limit(2000),
      ),
      safe(
        supabase
          .from("petak")
          .select("nama, luas_m2, jumlah_tanaman, lokasi_maps")
          .eq("siklus_id", inv.siklus_id),
      ),
      safe(
        supabase
          .from("pengeluaran")
          .select("kategori, total, tanggal, sumber_dana")
          .eq("siklus_id", inv.siklus_id),
      ),
      safe(
        supabase
          .from("pembelian")
          .select("total, tanggal, sumber_dana, produk_id, jumlah, satuan, supplier, produk:produk_id(nama, jenis)")
          .eq("siklus_id", inv.siklus_id),
      ),
      safe(
        supabase
          .from("talangan")
          .select("pemberi, jumlah, status, tanggal, tujuan")
          .eq("siklus_id", inv.siklus_id)
          .order("tanggal", { ascending: false }),
      ),
      safe(supabase.from("penjualan_piutang").select("pembeli, jumlah, status, jatuh_tempo, tanggal_bayar").eq("siklus_id", inv.siklus_id).order("created_at", { ascending: false })),
      // pembayaran_investor = pembayaran RIEL selama siklus (bukan hak periode_bagian)
      safe(supabase.from("pembayaran_investor").select("jenis, jumlah").eq("investor_id", inv.id).is("deleted_at", null)),
      safe(
        supabase
          .from("cadangan_mutasi")
          .select("tanggal, jenis, jumlah, saldo_sesudah, keterangan")
          .eq("siklus_id", inv.siklus_id)
          .order("tanggal", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(100),
      ),
      safe(
        supabase
          .from("pembelian_bayar")
          .select("akun_id, jumlah, tanggal, sumber_dana")
          .eq("siklus_id", inv.siklus_id)
          .is("deleted_at", null),
      ),
      safe(
        supabase
          .from("penutupan")
          .select("*")
          .eq("siklus_id", inv.siklus_id)
          .maybeSingle(),
      ),
      safe(
        supabase
          .from("penutupan_porsi")
          .select("hak_anda, hak_modal, hak_laba, modal_kembali, bagian_laba, modal_terbayar, laba_terbayar, porsi_bps, kontribusi_non_tunai, created_at")
          .eq("investor_id", inv.id),
      ),
      safe(
        supabase
          .from("kuitansi")
          .select("id, jenis, jumlah, sumber, keterangan, ttd_oleh, ttd_at, ttd_pengelola_oleh, ttd_pengelola_at, created_at")
          .eq("investor_id", inv.id)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(100),
      ),
      safe(
        supabase
          .from("utang")
          .select("id, jumlah, jenis")
          .eq("siklus_id", inv.siklus_id)
          .eq("status", "belum_lunas")
          .is("deleted_at", null),
      ),
      safe(
        supabase
          .from("utang_pelunasan")
          .select("utang_id, jumlah")
          .eq("siklus_id", inv.siklus_id)
          .is("deleted_at", null),
      ),
      // Kolom baru migrasi 0031 — diambil terpisah agar aman bila migrasi belum jalan
      safe(
        supabase
          .from("siklus")
          .select("varietas, target_kg, target_omzet, fase, tanggal_mulai")
          .eq("id", inv.siklus_id)
          .maybeSingle(),
      ),
      // Semua aplikasi (tanpa limit) untuk estimasi biaya produk terpakai (FIFO)
      safe(
        supabase
          .from("aplikasi")
          .select("produk_id, tanggal, jumlah_habis, created_at")
          .eq("siklus_id", inv.siklus_id),
      ),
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
    for (const r of pbbRows as any[]) { if (r.sumber_dana === "kas") addK(r.akun_id, r.jumlah); }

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
      total_tanaman_mati: (obsRows as any[]).reduce((a, o) => a + Number(o.jumlah_mati ?? 0), 0),
    };

    const piutang_detail = piuRows.map((p) => ({
      pembeli: p.pembeli,
      jumlah: Number(p.jumlah),
      status: p.status,
      jatuh_tempo: p.jatuh_tempo,
      tanggal_bayar: p.tanggal_bayar,
    }));

    // --- Detail transparansi untuk investor ---
    const upahLunasPerPekerja = new Map<string, number>();
    const riwayatPerPekerja = new Map<string, any[]>();
    for (const a of absRows as any[]) {
      const terbayarRow =
        a.status_bayar === "lunas" ? Number(a.upah ?? 0) : Number(a.terbayar ?? 0);
      if (terbayarRow > 0) {
        upahLunasPerPekerja.set(
          a.pekerja_id,
          (upahLunasPerPekerja.get(a.pekerja_id) ?? 0) + terbayarRow,
        );
      }
      const list = riwayatPerPekerja.get(a.pekerja_id) ?? [];
      list.push({
        tanggal: a.tanggal,
        kegiatan: a.kegiatan ?? a.jenis_kegiatan ?? "-",
        jumlah_hari: Number(a.jumlah_hari ?? 0),
        kg_pekerja: a.kg_pekerja != null ? Number(a.kg_pekerja) : null,
        upah: Number(a.upah ?? 0),
        terbayar: Number(a.terbayar ?? 0),
        status_bayar: a.status_bayar,
      });
      riwayatPerPekerja.set(a.pekerja_id, list);
    }
    const pekerjaList = (pekerjaRows as any[]).map((w) => ({
      nama: w.nama ?? "Pekerja",
      status: w.status,
      upah_default: Number(w.upah_default ?? 0),
      upah_terbayar: upahLunasPerPekerja.get(w.id) ?? 0,
      riwayat: (riwayatPerPekerja.get(w.id) ?? []).slice(0, 30),
    }));

    const pengeluaranList = (pgRows as any[]).map((p) => ({
      tanggal: p.tanggal,
      kategori: p.kategori,
      keterangan: p.barang_jasa,
      total: Number(p.total),
      sumber_dana: p.sumber_dana,
      metode: p.metode ?? null,
    }));
    const pembelianList = (pbRows as any[]).map((p) => ({
      tanggal: p.tanggal,
      supplier: p.supplier ?? "-",
      produk: (p.produk as { nama: string } | null)?.nama ?? "-",
      total: Number(p.total),
      sumber_dana: p.sumber_dana,
    }));
    const stokRingkas = ringkasStokProdukSiklus(
      (pbAllRows as any[]).map((b) => ({ produk_id: b.produk_id, tanggal: b.tanggal, jumlah: Number(b.jumlah), total: Number(b.total) })),
      (aplSemuaRows as any[]).map((a) => ({ produk_id: a.produk_id, tanggal: a.tanggal, jumlah_habis: Number(a.jumlah_habis), created_at: a.created_at })),
    );
    const stokSumber = new Map<string, { produk: string; satuan: string; toko: Set<string>; sumberDana: Set<string> }>();
    for (const b of pbAllRows as any[]) {
      if (!b.produk_id) continue;
      const s = stokSumber.get(b.produk_id) ?? {
        produk: (b.produk as { nama?: string } | null)?.nama ?? "Produk",
        satuan: b.satuan ?? "",
        toko: new Set<string>(),
        sumberDana: new Set<string>(),
      };
      if (b.supplier) s.toko.add(String(b.supplier));
      if (b.sumber_dana) s.sumberDana.add(String(b.sumber_dana));
      stokSumber.set(b.produk_id, s);
    }
    const stokPerProduk = stokRingkas.map((s) => {
      const info = stokSumber.get(s.produk_id);
      return {
        produk: info?.produk ?? "Produk",
        satuan: info?.satuan ?? "",
        jumlah_masuk: s.masuk,
        jumlah_terpakai: s.terpakai,
        jumlah_sisa: s.sisa,
        estimasi_nilai_sisa: s.estimasiNilaiSisa,
        nilai_sisa_pasti: s.nilaiSisaPasti,
        toko_sumber: [...(info?.toko ?? [])],
        sumber_dana: [...(info?.sumberDana ?? [])],
      };
    });
    const pkMap = new Map((pekerjaRows as any[]).map((p) => [p.id, p.nama ?? "Pekerja"]));
    const aktivitasList = (aplRows as any[]).map((a) => ({
      tanggal: a.tanggal,
      jenis: a.jenis,
      jumlah_habis: Number(a.jumlah_habis),
      dosis: a.dosis != null ? Number(a.dosis) : null,
      satuan_dosis: a.satuan_dosis ?? null,
      volume_air_liter: a.volume_air_liter != null ? Number(a.volume_air_liter) : null,
      cuaca: a.cuaca ?? null,
      suhu_c: a.suhu_c != null ? Number(a.suhu_c) : null,
      target_serangan: a.target_serangan ?? null,
      produk: (a.produk as { nama: string } | null)?.nama ?? "-",
      petak: (a.petak as { nama: string } | null)?.nama ?? null,
      pekerja:
        Array.isArray(a.pekerja_ids) && a.pekerja_ids.length > 0
          ? a.pekerja_ids.map((id: string) => pkMap.get(id) ?? "?").join(", ")
          : null,
      catatan: a.catatan ?? null,
    }));
    const pengamatanList = (obsRows as any[]).map((o) => ({
      tanggal: o.tanggal,
      jenis: o.jenis,
      tingkat: o.tingkat,
      tindakan: o.tindakan,
      curah_hujan_mm: o.curah_hujan_mm != null ? Number(o.curah_hujan_mm) : null,
      keterangan_cuaca: o.keterangan_cuaca ?? null,
      cuaca: o.cuaca ?? null,
      jumlah_mati: o.jumlah_mati != null ? Number(o.jumlah_mati) : null,
      bukti_ref: o.bukti_ref ?? null,
      petak: (o.petak as { nama: string } | null)?.nama ?? null,
    }));
    const periodeList = (perList ?? []).map((p: any) => ({
      nomor: p.nomor,
      tanggal: p.tanggal,
      kas_tersedia: Number(p.kas_tersedia ?? 0),
      cadangan_masuk: Number(p.cadangan_masuk ?? 0),
      pengembalian_modal: Number(p.pengembalian_modal ?? 0),
      laba_periode: Number(p.laba_periode ?? 0),
      sisa_modal: Number(p.sisa_modal ?? 0),
      status: p.status,
    }));
    const talanganList = (talDetailRows as any[]).map((t) => ({
      tanggal: t.tanggal,
      pemberi: t.pemberi,
      jumlah: Number(t.jumlah),
      status: t.status,
      tujuan: t.tujuan,
    }));

    const groupSum = (rows: any[], keyFn: (r: any) => string) => {
      const m = new Map<string, number>();
      for (const r of rows) {
        const k = keyFn(r) || "lain";
        m.set(k, (m.get(k) ?? 0) + Number(r.total ?? 0));
      }
      return Array.from(m.entries()).map(([kategori, total]) => ({ kategori, total }));
    };
    const analisis = {
      pengeluaran_per_kategori: groupSum(pgAllRows as any[], (r) => r.kategori),
      pembelian_per_jenis: groupSum(
        pbAllRows as any[],
        (r) => (r.produk as { jenis?: string } | null)?.jenis ?? "lain",
      ),
    };

    // --- Grafik: arus kas per bulan (masuk vs keluar) ---
    const bulanMap = new Map<string, { masuk: number; keluar: number }>();
    const bump = (tgl: any, sisi: "masuk" | "keluar", jml: any) => {
      const b = String(tgl ?? "").slice(0, 7);
      if (b.length !== 7) return;
      const cur = bulanMap.get(b) ?? { masuk: 0, keluar: 0 };
      cur[sisi] += Number(jml ?? 0);
      bulanMap.set(b, cur);
    };
    for (const r of kmRows as any[]) bump(r.tanggal, "masuk", r.jumlah);
    for (const r of setRows as any[]) bump(r.tanggal, "masuk", r.jumlah);
    for (const r of talRows as any[]) bump(r.tanggal, "masuk", r.jumlah);
    for (const r of kkRows as any[]) bump(r.tanggal, "keluar", r.jumlah);
    for (const r of pgAllRows as any[]) {
      if (!r.sumber_dana || r.sumber_dana === "kas") bump(r.tanggal, "keluar", r.total);
    }
    for (const r of pbAllRows as any[]) {
      if (!r.sumber_dana || r.sumber_dana === "kas") bump(r.tanggal, "keluar", r.total);
    }
    for (const r of pbbRows as any[]) {
      if (r.sumber_dana === "kas") bump(r.tanggal, "keluar", r.jumlah);
    }
    const kasPerBulan = Array.from(bulanMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([bulan, v]) => ({ bulan, masuk: v.masuk, keluar: v.keluar }));

    // --- Grafik: panen per grade ---
    const gradeMap = new Map<string, number>();
    for (const p of petAll as any[]) {
      const g = String(p.grade ?? "").trim() || "tanpa grade";
      gradeMap.set(g, (gradeMap.get(g) ?? 0) + Number(p.kg ?? 0));
    }
    const petikanPerGrade = Array.from(gradeMap.entries()).map(([grade, kg]) => ({
      grade,
      kg: Number(kg.toFixed(3)),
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
    const asetKontribusiSendiri = (asetRows as any[]).filter((r) => r.investor_id === inv.id)
      .reduce((a, r) => a + Number(r.nilai ?? 0), 0);
    const rincianAsetSendiri = (asetRows as any[]).filter((r) => r.investor_id === inv.id).map((r) => ({
      tanggal: r.tanggal, kategori: r.kategori, uraian: r.uraian,
      nilai: Number(r.nilai ?? 0), bukti_ref: r.bukti_ref ?? null,
    }));

    const hariIni = new Date().toISOString().slice(0, 10);
    const modalProyek = Number(siklus?.aset_nilai ?? 0) + totalSetoranSemua;
    const modalDiakuiSendiri = totalSetoranSendiri + asetKontribusiSendiri;
    const porsiHasil = hitungPorsiPihak({
      kebutuhanModal: Number(siklus?.kebutuhan_modal ?? 0),
      asetNilai: Number(siklus?.aset_nilai ?? 0),
      totalSetoranDiterima: totalSetoranSemua,
      kontribusiDiakuiPihak: modalDiakuiSendiri,
      tanggal: hariIni,
      tanggalBatasSetoran: siklus?.batas_status_dana ?? undefined,
    });
    const sementara = porsiHasil.sementara;
    const porsiBps = porsiHasil.porsiBps;

    const penutupanFinal = ((penRow as any[]) ?? [])[0] ?? null;
    const modalKembali = penutupanFinal
      ? Math.max(0, Number(penutupanFinal.sisa_modal_sebelum ?? 0) - Number(penutupanFinal.sisa_modal_akhir ?? 0))
      : (perList ?? []).reduce((a, r) => a + Number(r.pengembalian_modal), 0);
    const sisaModal = penutupanFinal
      ? Number(penutupanFinal.sisa_modal_akhir ?? 0)
      : perList?.[0]
        ? Number(perList[0].sisa_modal)
        : modalProyek;

    // Estimasi bagian laba: laba_periode akumulasi x 40% (bagian pemilik modal)
    // x porsi modal investor. Baru final saat siklus ditutup (MoU).
    const totalLabaPeriode = (perList ?? []).reduce((a, r) => a + Number(r.laba_periode ?? 0), 0);
    const hakPeriodeInvestor = await safe(
      supabase.from("periode_bagian").select("bagian_laba")
        .eq("investor_id", inv.id),
    );
    const estimasiLabaInvestor = (hakPeriodeInvestor as any[])
      .reduce((a, r) => a + Number(r.bagian_laba ?? 0), 0);

    // Pembayaran RIIL yang sudah diterima investor ini:
    // pembayaran_investor (siklus berjalan) + penutupan_porsi.*_terbayar (setelah tutup)
    const porsiRow0 = ((porsiRow as any[]) ?? [])[0];
    const modalKembaliAnda =
      (pbagiRows as any[])
        .filter((r) => r.jenis === "modal")
        .reduce((a, r) => a + Number(r.jumlah ?? 0), 0) +
      Number(porsiRow0?.modal_terbayar ?? 0);
    const bagianLabaAnda =
      (pbagiRows as any[])
        .filter((r) => r.jenis === "laba")
        .reduce((a, r) => a + Number(r.jumlah ?? 0), 0) +
      Number(porsiRow0?.laba_terbayar ?? 0);

    // --- Proyeksi penutupan siklus (urutan MoU 11, sama dengan wizard tutup siklus) ---
    const saldoCadangan = Number(cad?.[0]?.saldo_sesudah ?? 0);
    const cadanganUntukModal = Math.min(saldoCadangan, sisaModal);
    const cadanganSisa = saldoCadangan - cadanganUntukModal;
    const sisaModalAkhir = sisaModal - cadanganUntukModal;
    const totalBeli = (pbAllRows as any[]).reduce((a, r) => a + Number(r.total ?? 0), 0);
    const totalKeluar = (pgAllRows as any[]).reduce((a, r) => a + Number(r.total ?? 0), 0);
    const totalOmzet = (petAll as any[]).reduce((a, p) => a + Number(p.omzet ?? 0), 0);
    // Nilai stok/aset akhir (kesepakatan baru): sudah dihitung di siklus.stok_akhir_nilai
    // untuk siklus yang ditutup; untuk siklus berjalan tetap 0 (belum diputuskan).
    const nilaiStokAkhir = Number(siklus?.stok_akhir_nilai ?? 0);
    const stokUntukModal = Math.min(nilaiStokAkhir, sisaModalAkhir);
    const sisaModalSetelahStok = sisaModalAkhir - stokUntukModal;
    const stokUntukLaba = nilaiStokAkhir - stokUntukModal;
    const sisaModalAkhirFinal = sisaModalSetelahStok;
    const labaBersih = sisaModalAkhirFinal === 0 ? totalLabaPeriode + cadanganSisa + stokUntukLaba : 0;
    const hakInvestorTotal = Math.round((labaBersih * 4000) / 10000);
    const hakPengelolaTotal = labaBersih - hakInvestorTotal;
    const hakInvestorSendiri = Math.round((hakInvestorTotal * porsiBps) / 10000);

    // --- Proyeksi berjalan: total biaya, laba estimasi, ROI, biaya/tanaman ---
    const pelUtMap = new Map<string, number>();
    for (const p of utangPelRows as any[]) {
      pelUtMap.set(p.utang_id, (pelUtMap.get(p.utang_id) ?? 0) + Number(p.jumlah));
    }
    // Utang jenis 'pembelian' diwakili biaya produk terpakai — jangan dobel.
    const sisaUtang = (u: any) => Math.max(0, Number(u.jumlah) - (pelUtMap.get(u.id) ?? 0));
    const utangPembelian = (utangRows as any[])
      .filter((u) => u.jenis === "pembelian")
      .reduce((a, u) => a + sisaUtang(u), 0);
    const utangBelum = (utangRows as any[])
      .filter((u) => u.jenis !== "pembelian")
      .reduce((a, u) => a + sisaUtang(u), 0);

    // Biaya produk FIFO: lot pembelian urut tanggal dikonsumsi aplikasi urut
    // tanggal; kelebihan pemakaian dinilai harga rata-rata produk tsb.
    const lotMap = new Map<string, { sisa: number; hargaSatuan: number }[]>();
    const avgMap = new Map<string, { qty: number; nilai: number }>();
    for (const b of [...(pbAllRows as any[])].sort((x, y) => String(x.tanggal).localeCompare(String(y.tanggal)))) {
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
    let biayaProdukTerpakai = 0;
    const appUrut = [...(aplSemuaRows as any[])].sort(
      (x, y) => String(x.tanggal).localeCompare(String(y.tanggal)) || String(x.created_at ?? "").localeCompare(String(y.created_at ?? "")),
    );
    for (const a of appUrut) {
      if (!a.produk_id) continue;
      let sisaPakai = Number(a.jumlah_habis ?? 0);
      if (sisaPakai <= 0) continue;
      for (const lot of lotMap.get(a.produk_id) ?? []) {
        if (sisaPakai <= 0) break;
        if (lot.sisa <= 0) continue;
        const ambil = Math.min(lot.sisa, sisaPakai);
        biayaProdukTerpakai += ambil * lot.hargaSatuan;
        lot.sisa -= ambil;
        sisaPakai -= ambil;
      }
      if (sisaPakai > 0) {
        const avg = avgMap.get(a.produk_id);
        if (avg && avg.qty > 0) biayaProdukTerpakai += sisaPakai * (avg.nilai / avg.qty);
      }
    }
    biayaProdukTerpakai = Math.round(biayaProdukTerpakai);
    const nilaiStokEstimasi = Math.max(0, totalBeli - biayaProdukTerpakai);
    const upahBelum = (absRows as any[]).reduce((a, r) => {
      if (r.status_bayar === "lunas") return a;
      return a + Math.max(0, Number(r.upah ?? 0) - Number(r.terbayar ?? 0));
    }, 0);
    const biayaTotalBerjalan = totalKeluar + upahBelum + utangBelum + biayaProdukTerpakai;
    const labaEstimasiBerjalan = totalOmzet - biayaTotalBerjalan;
    const kebutuhanTunai = Math.max(
      0,
      Number(siklus?.kebutuhan_modal ?? 0) - Number(siklus?.aset_nilai ?? 0),
    );
    const totalTanaman = (petakRows as any[]).reduce(
      (a, p) => a + (p.jumlah_tanaman != null ? Number(p.jumlah_tanaman) : 0),
      0,
    );
    const proyeksiBerjalan = {
      dana_terkumpul: totalSetoranSemua,
      kebutuhan_tunai: kebutuhanTunai,
      persen_terkumpul:
        kebutuhanTunai > 0 ? Math.round((totalSetoranSemua * 1000) / kebutuhanTunai) / 10 : 0,
      omzet: totalOmzet,
      kg_panen: (petAll as any[]).reduce((a, p) => a + Number(p.kg ?? 0), 0),
      biaya_operasional: totalKeluar,
      upah_belum: upahBelum,
      utang_belum: utangBelum,
      utang_pembelian: utangPembelian,
      total_beli_produk: totalBeli,
      biaya_produk_terpakai: biayaProdukTerpakai,
      nilai_stok_estimasi: nilaiStokEstimasi,
      biaya_total: biayaTotalBerjalan,
      laba_estimasi: labaEstimasiBerjalan,
      roi_persen:
        modalProyek > 0 ? Math.round((labaEstimasiBerjalan / modalProyek) * 1000) / 10 : 0,
      total_tanaman: totalTanaman,
      biaya_per_tanaman:
        totalTanaman > 0 ? Math.round(biayaTotalBerjalan / totalTanaman) : 0,
      target_kg: siklusDetailRows?.target_kg != null ? Number(siklusDetailRows.target_kg) : null,
      target_omzet:
        siklusDetailRows?.target_omzet != null ? Number(siklusDetailRows.target_omzet) : null,
    };

    // --- Kuitansi pembayaran ke investor ini ---
    const kuitansiList = (kuitRows as any[]).map((k) => ({
      id: k.id,
      jenis: k.jenis,
      jumlah: Number(k.jumlah),
      sumber: k.sumber,
      keterangan: k.keterangan ?? "",
      ttd_oleh: k.ttd_oleh ?? null,
      ttd_at: k.ttd_at ?? null,
      ttd_pengelola_oleh: k.ttd_pengelola_oleh ?? null,
      ttd_pengelola_at: k.ttd_pengelola_at ?? null,
      tanggal: k.created_at,
    }));

    // --- Ekspor data milik investor sendiri untuk verifikasi mandiri (D) ---
    const modeEkspor = url.searchParams.get("ekspor");
    if (modeEkspor === "csv" || modeEkspor === "json") {
      const setoranSendiriRows = (setList ?? [])
        .filter((s) => s.investor_id === inv.id)
        .map((s) => ({
          tanggal: s.tanggal,
          tahap: s.tahap,
          jumlah: Number(s.jumlah),
        }));
      const porsiRows = ((porsiRow as any[]) ?? []).map((p) => ({
        created_at: p.created_at,
        porsi_bps: Number(p.porsi_bps ?? 0),
        hak_anda: Number(p.hak_anda ?? 0),
      }));
      const payload = {
        investor: inv.nama,
        siklus: siklus?.nama ?? "",
        diekspor_pada: new Date().toISOString(),
        setoran: setoranSendiriRows,
        kuitansi: kuitansiList,
        penutupan_porsi: porsiRows,
        posisi: {
          setoran_sendiri: totalSetoranSendiri,
          aset_kontribusi_sendiri: asetKontribusiSendiri,
          kontribusi_non_tunai_sendiri: rincianAsetSendiri,
          modal_diakui_sendiri: modalDiakuiSendiri,
          porsi_bps: porsiBps,
          modal_kembali_anda: modalKembaliAnda,
          bagian_laba_anda: bagianLabaAnda,
          estimasi_laba_anda: estimasiLabaInvestor,
        },
      };
      if (modeEkspor === "json") {
        return new Response(JSON.stringify(payload, null, 2), {
          status: 200,
          headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
        });
      }
      const csv = buatCsvInvestor({
        setoran: setoranSendiriRows,
        kuitansi: kuitansiList,
        porsi: porsiRows,
      });
      return new Response(csv, {
        status: 200,
        headers: {
          ...CORS,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="data-investor-${inv.nama.replace(/\s+/g, "-")}.csv"`,
        },
      });
    }

    // Deteksi lahan baru vs bekas: ada petak bernama sama di siklus lain = lahan bekas.
    // null bila siklus belum punya petak — UI menampilkan semua varian.
    const namaPetak = (petakRows as any[]).map((p) => p.nama).filter(Boolean);
    let lahanBaru: boolean | null = null;
    if (namaPetak.length > 0) {
      const { data: petakLama } = await supabase
        .from("petak")
        .select("id")
        .in("nama", namaPetak)
        .neq("siklus_id", inv.siklus_id)
        .limit(1);
      lahanBaru = (petakLama ?? []).length === 0;
    }

    return new Response(
      JSON.stringify({
        investor: { nama: inv.nama, status: inv.status },
        lahan_baru: lahanBaru,
        ketentuan_mou: KETENTUAN_MOU,
        siklus: {
          nama: siklus?.nama ?? "",
          status: siklus?.status ?? "berjalan",
          kebutuhan_modal: Number(siklus?.kebutuhan_modal ?? 0),
          aset_nilai: Number(siklus?.aset_nilai ?? 0),
          varietas: (siklusDetailRows as any)?.varietas ?? null,
          target_kg:
            (siklusDetailRows as any)?.target_kg != null
              ? Number((siklusDetailRows as any).target_kg)
              : null,
          target_omzet:
            (siklusDetailRows as any)?.target_omzet != null
              ? Number((siklusDetailRows as any).target_omzet)
              : null,
          fase: (siklusDetailRows as any)?.fase ?? null,
          tanggal_mulai: (siklusDetailRows as any)?.tanggal_mulai ?? siklus?.tanggal_mulai ?? null,
        },
        posisi: {
          setoran_sendiri: totalSetoranSendiri,
          aset_kontribusi_sendiri: asetKontribusiSendiri,
          kontribusi_non_tunai_sendiri: rincianAsetSendiri,
          modal_diakui_sendiri: modalDiakuiSendiri,
          total_setoran_proyek: totalSetoranSemua,
          total_modal_aktual: modalProyek,
          progres_target_tunai_bps: kebutuhanTunai > 0
            ? Math.min(10000, Math.round((totalSetoranSemua * 10000) / kebutuhanTunai))
            : 10000,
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
        petikan_terakhir: [...(petList ?? [])].reverse().slice(0, 10),
        panen: (petList ?? []).map((p: any) => ({
          tanggal: p.tanggal,
          kg: Number(p.kg),
          omzet: Number(p.omzet),
          harga_per_kg: Number(p.harga_per_kg),
        })),
        posisi_kas: {
          total: totalKasSemua,
          akun: posisiKas,
        },
        budidaya: { ...budidaya, piutang_detail },
        transparansi: {
          periode: periodeList,
          aktivitas: aktivitasList,
          pengamatan: pengamatanList,
          pengeluaran: pengeluaranList,
          pembelian: pembelianList,
          stok_per_produk: stokPerProduk,
          pekerja: pekerjaList,
          petak: (petakRows as any[]).map((p) => ({
            nama: p.nama,
            luas_m2: p.luas_m2 != null ? Number(p.luas_m2) : null,
          })),
          talangan: talanganList,
          cadangan_mutasi: (cadMutRows as any[]).map((m) => ({
            tanggal: m.tanggal,
            jenis: m.jenis,
            jumlah: Number(m.jumlah),
            saldo_sesudah: Number(m.saldo_sesudah),
            keterangan: m.keterangan ?? "",
          })),
        },
        analisis,
        proyeksi_berjalan: proyeksiBerjalan,
        grafik: { kas_per_bulan: kasPerBulan, petikan_per_grade: petikanPerGrade },
        penutupan: (() => {
          // Data final tersimpan (Fase B): utamakan penutupan + penutupan_porsi
          const penFinal = penutupanFinal;
          if (penFinal) {
            const porsiFinal = ((porsiRow as any[]) ?? [])[0];
            return {
              status_siklus: "ditutup",
              final: true,
              total_modal: Number(penFinal.total_modal ?? 0),
              total_beli: Number(penFinal.total_beli ?? 0),
              total_keluar: Number(penFinal.total_keluar ?? 0),
              total_omzet: Number(penFinal.total_omzet ?? 0),
              total_kg: Number(penFinal.total_kg ?? 0),
              saldo_cadangan: Number(penFinal.saldo_cadangan ?? 0),
              cadangan_untuk_modal: Number(penFinal.cadangan_untuk_modal ?? 0),
              cadangan_sisa: Number(penFinal.cadangan_sisa ?? 0),
              sisa_modal_sebelum: Number(penFinal.sisa_modal_sebelum ?? 0),
              sisa_modal_akhir: Number(penFinal.sisa_modal_akhir ?? 0),
              stok_keputusan: penFinal.stok_keputusan ?? null,
              stok_estimasi: penFinal.stok_estimasi != null ? Number(penFinal.stok_estimasi) : null,
              stok_nilai: penFinal.stok_nilai != null ? Number(penFinal.stok_nilai) : null,
              stok_untuk_modal: Number(penFinal.stok_untuk_modal ?? 0),
              stok_untuk_laba: Number(penFinal.stok_untuk_laba ?? 0),
              modal_kembali: Number(penFinal.sisa_modal_sebelum ?? 0) - Number(penFinal.sisa_modal_akhir ?? 0),
              total_laba_periode: Number(penFinal.total_laba_periode ?? 0),
              laba_bersih: Number(penFinal.laba_bersih ?? 0),
              hak_investor_total: Number(penFinal.hak_investor_total ?? 0),
              hak_pengelola_total: Number(penFinal.hak_pengelola_total ?? 0),
              porsi_bps: porsiFinal ? Number(porsiFinal.porsi_bps) : porsiBps,
              estimasi_hak_anda: porsiFinal ? Number(porsiFinal.hak_anda) : hakInvestorSendiri,
              modal_kembali_anda: porsiFinal ? Number(porsiFinal.modal_kembali) : modalKembaliAnda,
              bagian_laba_anda: porsiFinal ? Number(porsiFinal.bagian_laba) : bagianLabaAnda,
              sisa_kewajiban_anda: porsiFinal
                ? Math.max(
                    0,
                    Number(porsiFinal.hak_modal ?? 0) +
                      Number(porsiFinal.hak_laba ?? 0) -
                      Number(porsiFinal.modal_kembali ?? 0) -
                      Number(porsiFinal.bagian_laba ?? 0) -
                      Number(porsiFinal.modal_terbayar ?? 0) -
                      Number(porsiFinal.laba_terbayar ?? 0),
                  )
                : null,
            };
          }
          return {
          status_siklus: siklus?.status ?? "berjalan",
          final: false,
          total_modal: totalSetoranSemua,
          total_beli: totalBeli,
          total_keluar: totalKeluar,
          total_omzet: totalOmzet,
          total_kg: (petAll as any[]).reduce((a, p) => a + Number(p.kg ?? 0), 0),
          saldo_cadangan: saldoCadangan,
          cadangan_untuk_modal: cadanganUntukModal,
          cadangan_sisa: cadanganSisa,
          sisa_modal_sebelum: sisaModal,
          sisa_modal_akhir: sisaModalAkhirFinal,
          stok_keputusan: siklus?.stok_akhir_keputusan ?? null,
          stok_estimasi: siklus?.stok_akhir_estimasi != null ? Number(siklus.stok_akhir_estimasi) : null,
          stok_nilai: nilaiStokAkhir > 0 ? nilaiStokAkhir : null,
          stok_untuk_modal: stokUntukModal,
          stok_untuk_laba: stokUntukLaba,
          modal_kembali: modalKembali,
          total_laba_periode: totalLabaPeriode,
          laba_bersih: labaBersih,
          hak_investor_total: hakInvestorTotal,
          hak_pengelola_total: hakPengelolaTotal,
          porsi_bps: porsiBps,
          estimasi_hak_anda: siklus?.status === "ditutup" ? hakInvestorSendiri : estimasiLabaInvestor,
          modal_kembali_anda: modalKembaliAnda,
          bagian_laba_anda: bagianLabaAnda,
          sisa_kewajiban_anda: null,
          };
        })(),
        kuitansi: kuitansiList,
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
