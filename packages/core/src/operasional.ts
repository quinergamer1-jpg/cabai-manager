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

/**
 * Menghitung Hari Setelah Tanam (HST) dari tanggal tanam ke tanggal kejadian.
 * Mengembalikan null jika tanggal tanam tidak valid atau belum tanam (HST < 0).
 */
export function hitungHst(
  tanggalTanamIso: string | null | undefined,
  tanggalKejadianIso?: string | Date,
): number | null {
  if (!tanggalTanamIso) return null;
  const tanamMs = Date.parse(tanggalTanamIso.slice(0, 10) + "T00:00:00+07:00");
  if (Number.isNaN(tanamMs)) return null;

  const kejadian =
    tanggalKejadianIso instanceof Date
      ? tanggalKejadianIso
      : tanggalKejadianIso
        ? new Date(tanggalKejadianIso)
        : new Date();
  const kejadianMs = kejadian.getTime();
  if (Number.isNaN(kejadianMs)) return null;

  // Konversi ke tanggal WIB (UTC+7)
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const hariTanam = Math.floor((tanamMs + wibOffsetMs) / 86_400_000);
  const hariKejadian = Math.floor((kejadianMs + wibOffsetMs) / 86_400_000);
  const hst = hariKejadian - hariTanam;
  return hst >= 0 ? hst : null;
}

/**
 * Memformat waktu UTC/Date menjadi string WIB (DD/MM/YYYY HH:mm WIB).
 */
export function formatWaktuWib(tanggal?: string | Date): string {
  const d =
    tanggal instanceof Date
      ? tanggal
      : tanggal
        ? new Date(tanggal)
        : new Date();
  if (Number.isNaN(d.getTime())) return "-";
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const dd = String(wib.getUTCDate()).padStart(2, "0");
  const mm = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const min = String(wib.getUTCMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} ${hh}:${min} WIB`;
}

/**
 * Menghitung rincian pengeluaran operasional harian (upah tenaga kerja + biaya tambahan rokok/makan).
 * Semua nilai uang dalam integer rupiah.
 */
export function hitungRincianPengeluaranOps(params: {
  jumlahPekerja: number;
  lamaHari: number;
  upahPerOrang: number;
  biayaTambahan: number;
}): {
  upahPerPekerja: number;
  totalUpah: number;
  biayaTambahan: number;
  grandTotal: number;
} {
  const jml = Math.max(0, Math.floor(params.jumlahPekerja));
  const hari = Math.max(0, params.lamaHari);
  const upah = Math.max(0, Math.round(params.upahPerOrang));
  const tambahan = Math.max(0, Math.round(params.biayaTambahan));
  const upahPerPekerja = Math.round(hari * upah);
  const totalUpah = jml * upahPerPekerja;
  return {
    upahPerPekerja,
    totalUpah,
    biayaTambahan: tambahan,
    grandTotal: totalUpah + tambahan,
  };
}

export interface ItemNotaPembelianInput {
  jumlahKemasan: number;
  isiPerKemasan: number;
  hargaPerKemasan: number;
}

export interface ItemNotaPembelianHasil extends ItemNotaPembelianInput {
  subtotal: number;
  ongkirProporsional: number;
  total: number;
  totalIsi: number;
  biayaPerIsi: number;
}

/** Mengubah satuan pembelian menjadi satuan stok kanonik. */
export function normalisasiSatuanStok(satuan: string): "gram" | "ml" | "pcs" {
  const s = satuan.trim().toLowerCase();
  if (["mg", "miligram", "gr", "g", "gram", "grams", "dag", "dekagram", "dagram", "hg", "hektogram", "kg", "kilogram"].includes(s)) return "gram";
  if (["ml", "mililiter", "milliliter", "cl", "sentiliter", "dl", "desiliter", "liter", "l"].includes(s)) return "ml";
  if (["pcs", "pc", "buah", "botol", "karung", "sachet", "kemasan"].includes(s)) return "pcs";
  throw new Error(`satuan stok tidak didukung: ${satuan}`);
}

/** Konversi isi kemasan ke satuan stok kanonik; uang tetap integer rupiah. */
export function konversiIsiKeSatuanStok(isi: number, satuan: string): { isi: number; satuan: "gram" | "ml" | "pcs" } {
  if (!Number.isFinite(isi) || isi <= 0) throw new Error("isi kemasan harus lebih besar dari 0");
  const s = satuan.trim().toLowerCase();
  const dasar = normalisasiSatuanStok(s);
  const faktor = ({
    mg: 0.001, miligram: 0.001, dag: 10, dekagram: 10, dagram: 10,
    hg: 100, hektogram: 100, kg: 1000, kilogram: 1000,
    cl: 10, sentiliter: 10, dl: 100, desiliter: 100, liter: 1000, l: 1000,
  } as Record<string, number>)[s] ?? 1;
  return { isi: Math.round(isi * faktor * 1000) / 1000, satuan: dasar };
}

export interface RingkasanNotaInput {
  subtotal: number;
  ongkir: number;
  sumberDana: "kas" | "aset" | "cadangan" | "hutang" | "pengelola" | "pribadi";
  jumlahProduk: number;
}

export interface RingkasanNotaHasil {
  jumlahNota: number;
  jumlahProduk: number;
  subtotal: number;
  ongkir: number;
  total: number;
  perSumberDana: Record<RingkasanNotaInput["sumberDana"], number>;
}

/** Ringkas beberapa nota tanpa mencampur sumber dana. */
export function ringkasBanyakNota(notas: RingkasanNotaInput[]): RingkasanNotaHasil {
  const sumber: RingkasanNotaHasil["perSumberDana"] = {
    kas: 0, aset: 0, cadangan: 0, hutang: 0, pengelola: 0, pribadi: 0,
  };
  let subtotal = 0;
  let ongkir = 0;
  let jumlahProduk = 0;
  for (const nota of notas) {
    const sub = Math.max(0, Math.round(nota.subtotal));
    const kirim = Math.max(0, Math.round(nota.ongkir));
    subtotal += sub;
    ongkir += kirim;
    jumlahProduk += Math.max(0, Math.round(nota.jumlahProduk));
    sumber[nota.sumberDana] += sub + kirim;
  }
  return {
    jumlahNota: notas.length,
    jumlahProduk,
    subtotal,
    ongkir,
    total: subtotal + ongkir,
    perSumberDana: sumber,
  };
}

/**
 * Menghitung nota pembelian multi-item dengan pembagian ongkir proporsional
 * berdasarkan persentase nilai produk, serta biaya per ml/gram isi kemasan.
 */
export function hitungNotaPembelianProporsional(
  items: ItemNotaPembelianInput[],
  ongkirNota: number,
): {
  items: ItemNotaPembelianHasil[];
  totalSubtotal: number;
  ongkirNota: number;
  grandTotal: number;
} {
  const ongkir = Math.max(0, Math.round(ongkirNota));
  const subtotals = items.map((it) =>
    Math.max(0, Math.round(it.jumlahKemasan * it.hargaPerKemasan)),
  );
  const totalSubtotal = subtotals.reduce((a, b) => a + b, 0);

  let sisaOngkir = ongkir;
  let subtotalKumulatif = 0;
  const hasil: ItemNotaPembelianHasil[] = items.map((it, idx) => {
    const subtotal = subtotals[idx];
    let ongkirItem = 0;
    if (ongkir > 0) {
      subtotalKumulatif += subtotal;
      if (idx === items.length - 1) {
        ongkirItem = sisaOngkir;
      } else if (totalSubtotal > 0) {
        const alokasiKumulatif = Math.round((ongkir * subtotalKumulatif) / totalSubtotal);
        ongkirItem = alokasiKumulatif - (ongkir - sisaOngkir);
        sisaOngkir -= ongkirItem;
      }
    }
    const total = subtotal + ongkirItem;
    const totalIsi = Math.max(0, it.jumlahKemasan * it.isiPerKemasan);
    const biayaPerIsi = totalIsi > 0 ? Math.round(total / totalIsi) : 0;
    return {
      ...it,
      subtotal,
      ongkirProporsional: ongkirItem,
      total,
      totalIsi,
      biayaPerIsi,
    };
  });

  return {
    items: hasil,
    totalSubtotal,
    ongkirNota: ongkir,
    grandTotal: totalSubtotal + ongkir,
  };
}
