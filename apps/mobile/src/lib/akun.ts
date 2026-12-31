import { supabase } from "./supabase";

export interface AkunDana {
  id: string;
  nama: string;
  jenis: "kas" | "bank" | "ewallet";
  saldo_awal: number;
  aktif: boolean;
}

export interface SaldoAkun extends AkunDana {
  totalMasuk: number;
  totalKeluar: number;
  saldo: number;
}

export interface RincianTransaksi {
  tanggal: string;
  keterangan: string;
  jumlah: number; // positif = masuk, negatif = keluar
  metode: string | null;
}

/** Validasi pengeluaran dari satu akun dana sebelum transaksi disimpan. */
export function validasiSaldoAkun(
  akun: { id: string; nama: string; saldo?: number } | null | undefined,
  nominal: number,
): { ok: true } | { ok: false; pesan: string } {
  if (!akun) return { ok: false, pesan: "Akun sumber dana belum dipilih." };
  if (!Number.isFinite(nominal) || nominal < 0) {
    return { ok: false, pesan: "Nominal transaksi tidak valid." };
  }
  if (akun.saldo == null || !Number.isFinite(akun.saldo)) {
    return { ok: false, pesan: "Saldo akun belum dapat diperiksa. Muat ulang saldo terlebih dahulu." };
  }
  const saldo = Number(akun.saldo);
  if (nominal > saldo) {
    return {
      ok: false,
      pesan: `${akun.nama}: kebutuhan Rp${Math.round(nominal).toLocaleString("id-ID")}, saldo tersedia Rp${Math.round(saldo).toLocaleString("id-ID")}.`,
    };
  }
  return { ok: true };
}

export async function fetchAkunDana(onlyAktif = true): Promise<AkunDana[]> {
  let q = supabase
    .from("akun_dana")
    .select("id, nama, jenis, saldo_awal, aktif")
    .is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (onlyAktif) q = q.eq("aktif", true);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map((a) => ({
    id: a.id,
    nama: a.nama ?? "Akun",
    jenis: (a.jenis as AkunDana["jenis"]) ?? "kas",
    saldo_awal: Number(a.saldo_awal ?? 0),
    aktif: a.aktif ?? true,
  }));
}

export async function hitungSemuaSaldoAkun(): Promise<SaldoAkun[]> {
  const akun = await fetchAkunDana(false);
  if (akun.length === 0) return [];

  // Baca seluruh ledger, termasuk ketika jumlah baris melampaui batas respons Supabase.
  async function semuaBaris(buat: (awal: number, akhir: number) => PromiseLike<{
    data: any[] | null; error: { message: string } | null;
  }>) {
    const hasil: any[] = [];
    for (let awal = 0; ; awal += 500) {
      const { data, error } = await buat(awal, awal + 499);
      if (error) throw new Error(error.message);
      hasil.push(...(data ?? []));
      if (!data || data.length < 500) return hasil;
    }
  }
  const [masukKas, keluarKas, setoran, talangan, pengeluaran, pembelian, beliBayar] = await Promise.all([
    semuaBaris((a, b) => supabase.from("kas_masuk").select("akun_id, jumlah").is("deleted_at", null).order("id").range(a, b)),
    semuaBaris((a, b) => supabase.from("kas_keluar").select("akun_id, jumlah, tujuan").is("deleted_at", null).order("id").range(a, b)),
    semuaBaris((a, b) => supabase.from("setoran").select("akun_id, jumlah").order("id").range(a, b)),
    semuaBaris((a, b) => supabase.from("talangan").select("akun_id, jumlah").order("id").range(a, b)),
    semuaBaris((a, b) => supabase.from("pengeluaran").select("akun_id, total, sumber_dana").order("id").range(a, b)),
    semuaBaris((a, b) => supabase.from("pembelian").select("akun_id, total, sumber_dana").order("id").range(a, b)),
    semuaBaris((a, b) => supabase.from("pembelian_bayar").select("akun_id, jumlah, sumber_dana")
      .eq("sumber_dana", "kas").is("deleted_at", null).order("id").range(a, b)),
  ]);

  const mapMasuk = new Map<string, number>();
  const tambahMasuk = (id: string | null, jumlah: number) => {
    if (!id) return;
    mapMasuk.set(id, (mapMasuk.get(id) ?? 0) + jumlah);
  };
  for (const m of masukKas ?? []) tambahMasuk(m.akun_id, Number(m.jumlah));
  for (const s of setoran ?? []) tambahMasuk(s.akun_id, Number(s.jumlah));
  for (const t of talangan ?? []) tambahMasuk(t.akun_id, Number(t.jumlah));

  const mapKeluar = new Map<string, number>();
  const tambahKeluar = (id: string | null, jumlah: number) => {
    if (!id) return;
    mapKeluar.set(id, (mapKeluar.get(id) ?? 0) + jumlah);
  };
  // Setoran cadangan lama hanya menandai alokasi, tidak memindahkan uang fisik.
  for (const k of keluarKas ?? []) {
    if (k.tujuan !== "setor_cadangan") tambahKeluar(k.akun_id, Number(k.jumlah));
  }
  for (const p of pengeluaran ?? []) {
    if (p.sumber_dana && p.sumber_dana !== "kas") continue;
    tambahKeluar(p.akun_id, Number(p.total));
  }
  for (const b of pembelian ?? []) {
    if (b.sumber_dana && b.sumber_dana !== "kas") continue;
    tambahKeluar(b.akun_id, Number(b.total));
  }
  for (const bb of beliBayar ?? []) {
    tambahKeluar(bb.akun_id, Number(bb.jumlah));
  }

  return akun.map((a) => {
    const totalMasuk = mapMasuk.get(a.id) ?? 0;
    const totalKeluar = mapKeluar.get(a.id) ?? 0;
    return {
      ...a,
      totalMasuk,
      totalKeluar,
      saldo: a.saldo_awal + totalMasuk - totalKeluar,
    };
  });
}

/** Rincian semua transaksi yang menyentuh satu akun, terbaru dulu. */
export async function fetchRincianAkun(akunId: string): Promise<RincianTransaksi[]> {
  const [
    { data: km },
    { data: st },
    { data: tl },
    { data: kk },
    { data: pg },
    { data: pb },
    { data: pbb },
  ] = await Promise.all([
    supabase
      .from("kas_masuk")
      .select("tanggal, jumlah, metode, sumber, keterangan")
      .eq("akun_id", akunId)
      .is("deleted_at", null)
      .order("tanggal", { ascending: false })
      .limit(20),
    supabase
      .from("setoran")
      .select("tanggal, jumlah, cara_bayar")
      .eq("akun_id", akunId)
      .order("tanggal", { ascending: false })
      .limit(20),
    supabase
      .from("talangan")
      .select("tanggal, jumlah, metode, tujuan")
      .eq("akun_id", akunId)
      .order("tanggal", { ascending: false })
      .limit(20),
    supabase
      .from("kas_keluar")
      .select("tanggal, jumlah, metode, tujuan, keterangan")
      .eq("akun_id", akunId)
      .is("deleted_at", null)
      .order("tanggal", { ascending: false })
      .limit(20),
    supabase
      .from("pengeluaran")
      .select("tanggal, total, kategori, barang_jasa, sumber_dana, metode")
      .eq("akun_id", akunId)
      .order("tanggal", { ascending: false })
      .limit(20),
    supabase
      .from("pembelian")
      .select("tanggal, total, supplier, sumber_dana")
      .eq("akun_id", akunId)
      .order("tanggal", { ascending: false })
      .limit(20),
    supabase
      .from("pembelian_bayar")
      .select("tanggal, jumlah, keterangan, metode")
      .eq("akun_id", akunId)
      .eq("sumber_dana", "kas")
      .is("deleted_at", null)
      .order("tanggal", { ascending: false })
      .limit(20),
  ]);

  const rows: RincianTransaksi[] = [];
  for (const m of km ?? []) {
    rows.push({
      tanggal: m.tanggal,
      keterangan: `Kas masuk · ${m.keterangan ?? m.sumber}`,
      jumlah: Number(m.jumlah),
      metode: m.metode,
    });
  }
  for (const s of st ?? []) {
    rows.push({
      tanggal: s.tanggal,
      keterangan: "Setoran modal investor",
      jumlah: Number(s.jumlah),
      metode: s.cara_bayar,
    });
  }
  for (const t of tl ?? []) {
    rows.push({
      tanggal: t.tanggal,
      keterangan: `Talangan masuk · ${t.tujuan}`,
      jumlah: Number(t.jumlah),
      metode: t.metode,
    });
  }
  for (const k of kk ?? []) {
    rows.push({
      tanggal: k.tanggal,
      keterangan: k.tujuan === "setor_cadangan"
        ? `Alokasi cadangan · ${k.keterangan ?? ""}`
        : `Kas keluar · ${k.keterangan ?? k.tujuan}`,
      jumlah: k.tujuan === "setor_cadangan" ? 0 : -Number(k.jumlah),
      metode: k.metode,
    });
  }
  for (const p of pg ?? []) {
    if (p.sumber_dana && p.sumber_dana !== "kas") continue;
    rows.push({
      tanggal: p.tanggal,
      keterangan: `Pengeluaran · ${p.barang_jasa ?? p.kategori}`,
      jumlah: -Number(p.total),
      metode: p.metode ?? null,
    });
  }
  for (const b of pb ?? []) {
    if (b.sumber_dana && b.sumber_dana !== "kas") continue;
    rows.push({
      tanggal: b.tanggal,
      keterangan: `Pembelian · ${b.supplier ?? "Produk"}`,
      jumlah: -Number(b.total),
      metode: null,
    });
  }
  for (const bb of pbb ?? []) {
    rows.push({
      tanggal: bb.tanggal,
      keterangan: `Pembelian (split) · ${bb.keterangan ?? "-"}`,
      jumlah: -Number(bb.jumlah),
      metode: bb.metode ?? null,
    });
  }

  return rows.sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1)).slice(0, 30);
}
