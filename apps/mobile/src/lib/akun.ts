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

  const [{ data: masuk }, { data: keluar }] = await Promise.all([
    supabase.from("kas_masuk").select("akun_id, jumlah").is("deleted_at", null),
    supabase.from("pengeluaran").select("akun_id, total, sumber_dana"),
  ]);

  const mapMasuk = new Map<string, number>();
  for (const m of masuk ?? []) {
    if (!m.akun_id) continue;
    mapMasuk.set(m.akun_id, (mapMasuk.get(m.akun_id) ?? 0) + Number(m.jumlah));
  }
  const mapKeluar = new Map<string, number>();
  for (const k of keluar ?? []) {
    if (!k.akun_id) continue;
    // Hanya pengeluaran dari kas yang mengurangi saldo akun
    if (k.sumber_dana && k.sumber_dana !== "kas") continue;
    mapKeluar.set(k.akun_id, (mapKeluar.get(k.akun_id) ?? 0) + Number(k.total));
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
