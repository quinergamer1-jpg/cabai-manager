export const BASIS_PERSEN = 10_000;
export const DEFAULT_PCT_CADANGAN_BPS = 7_000; // 70%
export const DEFAULT_BATAS_CADANGAN = 1_000_000;
export const DEFAULT_PEMBAGIAN_PEMILIK_BPS = 4_000; // 40%
export const DEFAULT_PEMBAGIAN_PENGELOLA_BPS = 6_000; // 60%
export const DEFAULT_PERSEN_MINIMUM_DANA_BPS = 7_500; // 75%
export const DEFAULT_TANGGAL_BATAS_SETORAN = "2027-02-07";

export interface InputModalPorsi {
  kebutuhanModal: number;
  asetNilai: number;
  totalSetoranDiterima: number;
  kontribusiDiakuiPihak: number;
  /** Tanggal evaluasi format YYYY-MM-DD */
  tanggal: string;
  /** Default: 2027-02-07 (MoU Pasal 4 ayat 1 & Pasal 15 ayat 3) */
  tanggalBatasSetoran?: string;
}

export interface HasilPorsi {
  kebutuhanTunai: number;
  modalProyek: number;
  modalDasar: number;
  sementara: boolean;
  /** Persen dalam basis 10.000 (contoh 796 = 7,96%) */
  porsiBps: number;
  /** Porsi desimal 4 angka (contoh 0.0796) untuk tampilan/fixture */
  porsiDesimal: number;
}

export interface StatusDana {
  kebutuhanTunai: number;
  batasMinimum: number;
  terkumpul: number;
  memenuhiMinimum: boolean;
  persenTerkumpulBps: number;
  persenMinimumBps: number;
  status: "penuh" | "cukup_minimum" | "di_bawah_minimum";
}

export interface InputPetikanSimulasi {
  omzet: number;
  biaya: number;
  kewajiban?: number;
  ditunda?: boolean;
}

export interface InputKeluarCadangan {
  /** Nomor petikan (1-based) setelah pengeluaran dilakukan */
  setelahPetikan: number;
  jumlah: number;
}

export interface BarisPeriode {
  petikan: number;
  kas: number;
  masuk: number;
  keluar: number;
  saldo: number;
  pengembalian: number;
  laba_periode: number;
  akumulasi: number;
}

export interface InputSimulasiSiklus {
  kebutuhanModal: number;
  asetNilai: number;
  /** Setoran tunai total yang benar-benar diterima; default target tunai tercapai penuh. */
  totalSetoranDiterima?: number;
  /** Kontribusi aset non-tunai milik pihak yang sedang disimulasikan. */
  asetPihak?: number;
  pctCadanganBps: number;
  batasCadangan: number;
  setoranInvestor: number;
  petikan: InputPetikanSimulasi[];
  keluarCadangan: InputKeluarCadangan[];
  pembagianPengelolaBps?: number;
  pembagianPemilikBps?: number;
}

export interface HasilSimulasiSiklus {
  rows: BarisPeriode[];
  sisa_modal_setelah_petikan: number;
  cadangan_untuk_modal: number;
  cadangan_sisa: number;
  laba_bersih_dibagi: number;
  bagian_pengelola_60: number;
  bagian_pemilik_40: number;
  modal_anda_kembali: number;
  porsi_anda: number;
}
