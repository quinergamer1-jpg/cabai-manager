import { assertIntegerRupiah } from "./modal.ts";

/** Basis 10.000, hasil adalah persentase dari tanaman yang benar-benar diperiksa. */
export function hitungPersentaseTerdampak(terdampak: number | null, diperiksa: number | null): number | null {
  if (terdampak === null && diperiksa === null) return null;
  if (terdampak === null || diperiksa === null) throw new Error("Jumlah terdampak dan diperiksa harus diisi bersama.");
  if (!Number.isSafeInteger(terdampak) || !Number.isSafeInteger(diperiksa) || terdampak < 0 || diperiksa <= 0) {
    throw new Error("Jumlah tanaman harus bilangan bulat valid dan jumlah diperiksa lebih dari 0.");
  }
  if (terdampak > diperiksa) throw new Error("Jumlah terdampak tidak boleh melebihi jumlah diperiksa.");
  const pembilang = BigInt(terdampak) * 10_000n;
  return Number((pembilang + BigInt(diperiksa) / 2n) / BigInt(diperiksa));
}

export interface EstimasiKondisiSiklus {
  periodeModalEstimasi: number | null;
  rataPengembalianPeriode: number | null;
  sampelPengembalian: number;
  periodeCadanganEstimasi: number | null;
  rataPengeluaranCadanganPeriode: number | null;
  sampelPengeluaranCadangan: number;
}

/** Estimasi sederhana dari maksimal tiga rekap terakhir, bukan janji tanggal panen. */
export function hitungEstimasiKondisiSiklus(input: {
  sisaModal: number;
  pengembalianPeriode: number[];
  saldoCadangan: number;
  pengeluaranCadanganPeriode: number[];
}): EstimasiKondisiSiklus {
  for (const n of [input.sisaModal, input.saldoCadangan, ...input.pengembalianPeriode, ...input.pengeluaranCadanganPeriode]) {
    assertIntegerRupiah(n, "nilaiEstimasi");
    if (n < 0) throw new Error("Nilai estimasi tidak boleh negatif.");
  }
  const rata3 = (nilai: number[]) => {
    const terakhir = nilai.slice(-3);
    if (!terakhir.length) return null;
    const total = terakhir.reduce((s, n) => s + n, 0);
    if (!Number.isSafeInteger(total)) throw new Error("Total estimasi terlalu besar.");
    return Math.round(total / terakhir.length);
  };
  const rataPengembalianPeriode = rata3(input.pengembalianPeriode);
  const rataPengeluaranCadanganPeriode = rata3(input.pengeluaranCadanganPeriode);
  return {
    periodeModalEstimasi: input.sisaModal === 0 ? 0 : rataPengembalianPeriode && rataPengembalianPeriode > 0
      ? Math.ceil(input.sisaModal / rataPengembalianPeriode) : null,
    rataPengembalianPeriode,
    sampelPengembalian: Math.min(3, input.pengembalianPeriode.length),
    periodeCadanganEstimasi: rataPengeluaranCadanganPeriode && rataPengeluaranCadanganPeriode > 0
      ? Math.ceil(input.saldoCadangan / rataPengeluaranCadanganPeriode) : null,
    rataPengeluaranCadanganPeriode,
    sampelPengeluaranCadangan: Math.min(3, input.pengeluaranCadanganPeriode.length),
  };
}

export function validasiAlokasiBiayaPetikan(totalSumber: number, alokasi: number[]): {
  valid: boolean;
  teralokasi: number;
  sisa: number;
} {
  if (!Number.isSafeInteger(totalSumber) || totalSumber < 0 ||
      alokasi.some((n) => !Number.isSafeInteger(n) || n < 0)) {
    return { valid: false, teralokasi: 0, sisa: totalSumber };
  }
  const teralokasi = alokasi.reduce((s, n) => s + n, 0);
  if (!Number.isSafeInteger(teralokasi)) return { valid: false, teralokasi: 0, sisa: totalSumber };
  return { valid: teralokasi <= totalSumber, teralokasi, sisa: Math.max(0, totalSumber - teralokasi) };
}
