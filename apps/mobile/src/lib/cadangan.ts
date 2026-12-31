import { ringkasLokasiCadangan, type MutasiCadanganLokasi, type PenempatanCadangan } from "@cabai/core";
import { supabase } from "./supabase";

export interface LokasiMutasi extends MutasiCadanganLokasi {
  tanggal: string;
  keterangan: string | null;
}

export async function muatLokasiCadangan(siklusId: string) {
  const mutasi: LokasiMutasi[] = [];
  const penempatan: (PenempatanCadangan & { id: string })[] = [];
  for (let awal = 0; ; awal += 500) {
    const { data, error } = await supabase.from("cadangan_mutasi")
      .select("id, jenis, jumlah, akun_id, tanggal, keterangan")
      .eq("siklus_id", siklusId).order("id").range(awal, awal + 499);
    if (error) throw error;
    mutasi.push(...(data ?? []).map((r) => ({
      id: r.id, jenis: r.jenis as "masuk" | "keluar", jumlah: Number(r.jumlah),
      akunId: r.akun_id ?? null, tanggal: r.tanggal, keterangan: r.keterangan,
    })));
    if (!data || data.length < 500) break;
  }
  for (let i = 0; i < mutasi.length; i += 100) {
    const ids = mutasi.slice(i, i + 100).map((m) => m.id);
    for (let awal = 0; ; awal += 500) {
      const { data, error } = await supabase.from("cadangan_lokasi")
        .select("id, mutasi_id, akun_id, jumlah").in("mutasi_id", ids)
        .order("id").range(awal, awal + 499);
      if (error) throw error;
      penempatan.push(...(data ?? []).map((r) => ({
        id: r.id, mutasiId: r.mutasi_id, akunId: r.akun_id, jumlah: Number(r.jumlah),
      })));
      if (!data || data.length < 500) break;
    }
  }
  return { mutasi, penempatan, ringkasan: ringkasLokasiCadangan(mutasi, penempatan) };
}
