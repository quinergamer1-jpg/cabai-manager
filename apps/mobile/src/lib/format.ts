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

export function formatInputRibuan(teks: string): string {
  const digits = teks.replace(/\D/g, "");
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
