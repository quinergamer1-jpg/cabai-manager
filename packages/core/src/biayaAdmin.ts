export type CaraBiayaAdmin = "sumber" | "lain" | "potong";

/** Rincian arus uang sebelum pencatatan biaya administrasi. */
export function hitungBiayaAdmin(nominal: number, biayaAdmin: number, cara: CaraBiayaAdmin) {
  if (!Number.isSafeInteger(nominal) || nominal <= 0 || !Number.isSafeInteger(biayaAdmin) || biayaAdmin < 0) {
    throw new Error("Nominal dan biaya admin harus berupa rupiah utuh yang valid.");
  }
  if (cara === "potong" && biayaAdmin > nominal) throw new Error("Biaya admin melebihi penerimaan.");
  const keluarSumber = cara === "sumber" ? nominal + biayaAdmin : nominal;
  if (!Number.isSafeInteger(keluarSumber)) throw new Error("Nominal transaksi terlalu besar.");
  return {
    keluarSumber,
    masukTujuan: cara === "potong" ? nominal - biayaAdmin : nominal,
    keluarLain: cara === "lain" ? biayaAdmin : 0,
    biayaAdmin,
  };
}
