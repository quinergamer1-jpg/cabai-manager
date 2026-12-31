/** MoU Pasal 5: biaya di luar pagu baru masuk pembagian setelah disetujui. */
export function bolehMasukRekapBiaya(status: string | null | undefined): boolean {
  return status === "dalam_pagu" || status === "disetujui";
}
