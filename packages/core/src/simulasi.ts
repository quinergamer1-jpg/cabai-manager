/**
 * Kalkulator simulasi panen & konversi biaya ke kg cabai.
 * Rujukan: analisa internal — berapa kg cabai yang harus dijual untuk
 * menutup setiap rupiah biaya pada harga jual tertentu.
 */

export interface SimulasiPanenInput {
  /** Harga jual per kg (rupiah). */
  hargaJualPerKg: number;
  /** Perkiraan kg cabai per satu kali petik. */
  kgPerPetikan: number;
  /** Jumlah petikan selama sisa siklus. */
  jumlahPetikan: number;
  /** Jumlah pekerja yang turun per petikan. */
  jumlahPekerja: number;
  /** Upah per pekerja per petikan (rupiah). */
  upahPerPekerja: number;
  /** Target laba per petikan (rupiah, opsional — untuk hitung kg target). */
  targetLabaPerPetikan?: number;
}

export interface SimulasiPanen {
  totalKg: number;
  omzetTotal: number;
  upahPerPetikan: number;
  upahTotal: number;
  labaPerPetikan: number;
  labaTotal: number;
  /** Kg minimum per petikan agar omzet = upah (impas). */
  kgImpianPerPetikan: number;
  /** Kg per petikan agar omzet menutup upah + target laba. */
  kgTargetPerPetikan: number;
  /** Upah per kg hasil panen. */
  upahPerKg: number;
  /** Margin per kg setelah upah (sebelum biaya lain). */
  marginPerKg: number;
  /** Persen upah terhadap omzet. */
  persenUpah: number;
}

/**
 * Simulasi panen: penyesuaian pekerja, kg per petikan, dan harga jual
 * untuk melihat laba dan titik impas. Semua angka rupiah integer;
 * kg boleh desimal.
 */
export function hitungSimulasiPanen(input: SimulasiPanenInput): SimulasiPanen {
  const harga = Number.isFinite(input.hargaJualPerKg) ? Math.max(0, input.hargaJualPerKg) : 0;
  const kgPetik = Number.isFinite(input.kgPerPetikan) ? Math.max(0, input.kgPerPetikan) : 0;
  const jmlPetik = Number.isFinite(input.jumlahPetikan) ? Math.max(0, Math.floor(input.jumlahPetikan)) : 0;
  const jmlPekerja = Number.isFinite(input.jumlahPekerja) ? Math.max(0, input.jumlahPekerja) : 0;
  const upahOrang = Number.isFinite(input.upahPerPekerja) ? Math.max(0, input.upahPerPekerja) : 0;
  const targetLaba = Number.isFinite(input.targetLabaPerPetikan ?? 0)
    ? Math.max(0, input.targetLabaPerPetikan ?? 0)
    : 0;

  const upahPerPetikan = jmlPekerja * upahOrang;
  const omzetPerPetikan = Math.round(kgPetik * harga);
  const labaPerPetikan = omzetPerPetikan - upahPerPetikan;
  const totalKg = kgPetik * jmlPetik;
  const omzetTotal = omzetPerPetikan * jmlPetik;
  const upahTotal = upahPerPetikan * jmlPetik;

  return {
    totalKg,
    omzetTotal,
    upahPerPetikan,
    upahTotal,
    labaPerPetikan,
    labaTotal: labaPerPetikan * jmlPetik,
    kgImpianPerPetikan: harga > 0 ? upahPerPetikan / harga : 0,
    kgTargetPerPetikan: harga > 0 ? (upahPerPetikan + targetLaba) / harga : 0,
    upahPerKg: totalKg > 0 ? upahTotal / totalKg : 0,
    marginPerKg: totalKg > 0 ? (omzetTotal - upahTotal) / totalKg : 0,
    persenUpah: omzetTotal > 0 ? (upahTotal / omzetTotal) * 100 : 0,
  };
}

/**
 * Konversi rupiah biaya menjadi kg cabai ekuivalen pada harga jual
 * tertentu. Contoh: upah Rp50.000 pada harga Rp15.000/kg = 3,3 kg.
 */
export function konversiBiayaKeKg(biayaRupiah: number, hargaPerKg: number): number {
  if (!Number.isFinite(biayaRupiah) || biayaRupiah <= 0) return 0;
  if (!Number.isFinite(hargaPerKg) || hargaPerKg <= 0) return 0;
  return biayaRupiah / hargaPerKg;
}

/** Format kg ekuivalen — 1 desimal, koma desimal (UI Indonesia). */
export function formatKgEkuivalen(kg: number): string {
  if (!Number.isFinite(kg) || kg <= 0) return "0 kg";
  const dibulatkan = Math.round(kg * 10) / 10;
  return `${dibulatkan.toLocaleString("id-ID", { maximumFractionDigits: 1 })} kg`;
}
