export interface MutasiCadanganLokasi {
  id: string;
  jenis: "masuk" | "keluar";
  jumlah: number;
  akunId: string | null;
}

export interface PenempatanCadangan {
  mutasiId: string;
  akunId: string;
  jumlah: number;
}

/** Lokasi adalah keterangan penyimpanan, bukan arus uang tambahan. */
export function ringkasLokasiCadangan(
  mutasi: MutasiCadanganLokasi[],
  penempatan: PenempatanCadangan[],
) {
  const perAkun: Record<string, number> = {};
  const terpasang = new Map<string, number>();
  const ids = new Set(mutasi.map((m) => m.id));
  for (const p of penempatan) {
    if (!ids.has(p.mutasiId) || !Number.isSafeInteger(p.jumlah) || p.jumlah <= 0) {
      throw new Error("Penempatan cadangan tidak valid.");
    }
    terpasang.set(p.mutasiId, (terpasang.get(p.mutasiId) ?? 0) + p.jumlah);
  }
  let saldo = 0;
  let belumDiketahui = 0;
  let lengkap = true;
  for (const m of mutasi) {
    if (!Number.isSafeInteger(m.jumlah) || m.jumlah <= 0) throw new Error("Nominal mutasi tidak valid.");
    const tanda = m.jenis === "masuk" ? 1 : -1;
    const dipasang = terpasang.get(m.id) ?? 0;
    if (dipasang > m.jumlah || (m.akunId && dipasang > 0)) throw new Error("Lokasi melebihi mutasi.");
    saldo += tanda * m.jumlah;
    if (m.akunId) perAkun[m.akunId] = (perAkun[m.akunId] ?? 0) + tanda * m.jumlah;
    else if (dipasang < m.jumlah) {
      lengkap = false;
      belumDiketahui += tanda * (m.jumlah - dipasang);
    }
  }
  const jenis = new Map(mutasi.map((m) => [m.id, m.jenis]));
  for (const p of penempatan) {
    perAkun[p.akunId] = (perAkun[p.akunId] ?? 0) + (jenis.get(p.mutasiId) === "masuk" ? p.jumlah : -p.jumlah);
  }
  return { perAkun, saldo, belumDiketahui, lengkap };
}
