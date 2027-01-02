import { formatTanggalLengkap } from "@cabai/core";

export function tanggalHariIniWib(sekarang = new Date()): string {
  return new Date(sekarang.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function tanggalNotaValid(tanggal: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return false;
  const waktu = new Date(tanggal + "T00:00:00Z");
  return Number.isFinite(waktu.getTime()) && waktu.toISOString().slice(0, 10) === tanggal;
}

export function formatTanggalNota(tanggal: string, hijriah = false): string {
  return tanggalNotaValid(tanggal) || (!Number.isNaN(Date.parse(tanggal)) && /^\d{4}-\d{2}-\d{2}T/.test(tanggal))
    ? formatTanggalLengkap(tanggal, hijriah)
    : tanggal;
}
