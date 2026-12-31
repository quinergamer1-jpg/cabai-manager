export interface ArusDanaSiklus {
  akunId: string;
  siklusId: string | null;
  arah: "masuk" | "keluar";
  jumlah: number;
  fisik: boolean;
}

export interface ArusCadanganAkun {
  siklusId: string;
  akunId: string;
  arah: "masuk" | "keluar";
  jumlah: number;
}

/** Alokasi dari saldo belum dialokasikan tidak menambah uang fisik. */
export function hitungSaldoSiklus(
  saldoAwal: Record<string, number>,
  arus: ArusDanaSiklus[],
  arusCadangan: ArusCadanganAkun[] = [],
) {
  const fisik = { ...saldoAwal };
  const perSiklus: Record<string, Record<string, number>> = {};
  for (const a of arus) {
    if (!Number.isSafeInteger(a.jumlah)) throw new Error("Nominal harus rupiah bulat.");
    const nilai = a.arah === "masuk" ? a.jumlah : -a.jumlah;
    if (a.fisik) fisik[a.akunId] = (fisik[a.akunId] ?? 0) + nilai;
    if (a.siklusId) {
      const akun = perSiklus[a.siklusId] ??= {};
      akun[a.akunId] = (akun[a.akunId] ?? 0) + nilai;
    }
  }
  const belumDialokasikan = { ...fisik };
  for (const akun of Object.values(perSiklus)) {
    for (const [id, jumlah] of Object.entries(akun)) {
      belumDialokasikan[id] = (belumDialokasikan[id] ?? 0) - jumlah;
    }
  }
  const cadangan: Record<string, Record<string, number>> = {};
  for (const a of arusCadangan) {
    if (!Number.isSafeInteger(a.jumlah)) throw new Error("Nominal harus rupiah bulat.");
    const akun = cadangan[a.siklusId] ??= {};
    akun[a.akunId] = (akun[a.akunId] ?? 0) + (a.arah === "masuk" ? a.jumlah : -a.jumlah);
  }
  const tersedia: Record<string, Record<string, number>> = {};
  for (const [siklusId, akun] of Object.entries(perSiklus)) {
    tersedia[siklusId] = {};
    for (const [akunId, jumlah] of Object.entries(akun)) {
      tersedia[siklusId][akunId] = jumlah - (cadangan[siklusId]?.[akunId] ?? 0);
    }
  }
  return { fisik, perSiklus, belumDialokasikan, cadangan, tersedia };
}

export function bolehKeluarSiklus(
  saldo: ReturnType<typeof hitungSaldoSiklus>,
  siklusId: string,
  akunId: string,
  jumlah: number,
): boolean {
  return Number.isSafeInteger(jumlah) && jumlah > 0
    && (saldo.fisik[akunId] ?? 0) >= jumlah
    && (saldo.tersedia[siklusId]?.[akunId] ?? 0) >= jumlah;
}

export function bolehKeluarCadangan(
  saldo: ReturnType<typeof hitungSaldoSiklus>,
  siklusId: string,
  akunId: string,
  jumlah: number,
): boolean {
  return Number.isSafeInteger(jumlah) && jumlah > 0
    && (saldo.fisik[akunId] ?? 0) >= jumlah
    && (saldo.perSiklus[siklusId]?.[akunId] ?? 0) >= jumlah
    && (saldo.cadangan[siklusId]?.[akunId] ?? 0) >= jumlah;
}
