export function formatRupiah(nominal: number): string {
  const negatif = nominal < 0;
  const bulat = Math.abs(Math.round(nominal));
  const formatted = bulat.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return negatif ? `-Rp${formatted}` : `Rp${formatted}`;
}

export function formatPersenBps(bps: number): string {
  const nilai = (bps / 100).toFixed(2).replace(".", ",");
  return `${nilai}%`;
}

export function formatHst(hari: number): string {
  if (!Number.isFinite(hari) || hari < 0) return "HST -";
  if (hari < 30) return `HST ${hari} hari`;
  const bulanTotal = Math.floor(hari / 30);
  const sisaHari = hari - bulanTotal * 30;
  if (bulanTotal < 12) {
    const rem = sisaHari > 0 ? ` ${sisaHari} hari` : "";
    return `HST ${hari} hari (${bulanTotal} bulan${rem})`;
  }
  const tahun = Math.floor(bulanTotal / 12);
  const sisaBulan = bulanTotal % 12;
  const bulanStr = sisaBulan > 0 ? ` ${sisaBulan} bulan` : "";
  return `HST ${hari} hari (${tahun} tahun${bulanStr})`;
}

export function formatInputRibuan(teks: string): string {
  const digits = teks.replace(/\D/g, "");
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Angka Indonesia dengan titik ribuan dan koma desimal. */
export function formatInputDesimal(teks: string): string {
  const bersih = teks.replace(/\.$/, ",").replace(/[^\d,]/g, "");
  const [utuh, ...pecahan] = bersih.split(",");
  const angka = utuh.replace(/^0+(?=\d)/, "");
  const kelompok = angka.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return pecahan.length ? `${kelompok || "0"},${pecahan.join("").slice(0, 3)}` : kelompok;
}

export function bacaInputDesimal(teks: string): number {
  return Number(teks.replace(/\./g, "").replace(",", ".") || "0");
}

export function formatAngka(nilai: number): string {
  return nilai.toLocaleString("id-ID", { maximumFractionDigits: 3 });
}
