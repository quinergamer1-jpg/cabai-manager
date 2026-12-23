import { assertIntegerRupiah } from "./modal.ts";

/**
 * Total pembelian = round(jumlah * harga_satuan) + ongkir
 * Rujukan: docs/fitur/02-pembelian-stok.md
 */
export function hitungTotalPembelian(
  jumlah: number,
  hargaSatuan: number,
  ongkir: number = 0,
): number {
  if (!Number.isFinite(jumlah) || jumlah <= 0) {
    throw new Error("jumlah pembelian harus lebih besar dari 0");
  }
  assertIntegerRupiah(hargaSatuan, "hargaSatuan");
  assertIntegerRupiah(ongkir, "ongkir");
  if (hargaSatuan < 0 || ongkir < 0) {
    throw new Error("hargaSatuan dan ongkir tidak boleh negatif");
  }
  return Math.round(jumlah * hargaSatuan) + ongkir;
}

/**
 * Omzet petikan = round(kg * harga_per_kg)
 * Rujukan: docs/fitur/04-panen-penjualan.md
 */
export function hitungOmzetPetikan(kg: number, hargaPerKg: number): number {
  if (!Number.isFinite(kg) || kg <= 0) {
    throw new Error("kg petikan harus lebih besar dari 0");
  }
  assertIntegerRupiah(hargaPerKg, "hargaPerKg");
  if (hargaPerKg < 0) {
    throw new Error("hargaPerKg tidak boleh negatif");
  }
  return Math.round(kg * hargaPerKg);
}

/**
 * Hitung saldo stok produk dan validasi pemakaian tidak melebihi stok.
 * Rujukan: docs/fitur/02-pembelian-stok.md, 03-aktivitas-lapangan.md
 */
export function hitungStokProduk(totalMasuk: number, totalKeluar: number): number {
  const saldo = Number((totalMasuk - totalKeluar).toFixed(3));
  return saldo < 0 ? 0 : saldo;
}

export function validasiPemakaianStok(
  stokTersedia: number,
  jumlahHabis: number,
): { valid: boolean; alasan?: string } {
  if (!Number.isFinite(jumlahHabis) || jumlahHabis < 0) {
    return { valid: false, alasan: "Jumlah habis tidak boleh negatif." };
  }
  if (jumlahHabis > stokTersedia) {
    return {
      valid: false,
      alasan: `Stok hanya ${stokTersedia}. Kurangi jumlah.`,
    };
  }
  return { valid: true };
}
