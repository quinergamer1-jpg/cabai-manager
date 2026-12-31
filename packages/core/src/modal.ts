import {
  BASIS_PERSEN,
  DEFAULT_PERSEN_MINIMUM_DANA_BPS,
  DEFAULT_TANGGAL_BATAS_SETORAN,
  type HasilPorsi,
  type InputModalPorsi,
  type StatusDana,
} from "./types.ts";

/**
 * Pastikan nilai uang adalah integer rupiah yang valid (tidak NaN/float/negatif bila diminta).
 */
export function assertIntegerRupiah(nilai: number, nama: string): void {
  if (!Number.isInteger(nilai)) {
    throw new Error(`${nama} harus berupa integer rupiah, diterima: ${nilai}`);
  }
}

/**
 * Kebutuhan dana tunai = kebutuhan_modal - aset_nilai (MoU Pasal 3)
 */
export function hitungKebutuhanTunai(kebutuhanModal: number, asetNilai: number): number {
  assertIntegerRupiah(kebutuhanModal, "kebutuhanModal");
  assertIntegerRupiah(asetNilai, "asetNilai");
  if (kebutuhanModal <= 0) {
    throw new Error("kebutuhanModal harus lebih besar dari 0");
  }
  if (asetNilai < 0 || asetNilai > kebutuhanModal) {
    throw new Error("asetNilai harus antara 0 dan kebutuhanModal");
  }
  return kebutuhanModal - asetNilai;
}

/**
 * Modal proyek = aset_nilai + total_setoran_diterima (MoU Pasal 15 ayat 3)
 */
export function hitungModalProyek(asetNilai: number, totalSetoranDiterima: number): number {
  assertIntegerRupiah(asetNilai, "asetNilai");
  assertIntegerRupiah(totalSetoranDiterima, "totalSetoranDiterima");
  return asetNilai + totalSetoranDiterima;
}

/**
 * Validasi setoran tidak melebihi kebutuhan dana tunai (docs/aturan-bisnis.md A)
 */
export function validasiSetoran(
  kebutuhanTunai: number,
  totalSetoranSaatIni: number,
  jumlahSetoranBaru: number,
): { valid: boolean; alasan?: string; sisaKebutuhan: number } {
  assertIntegerRupiah(kebutuhanTunai, "kebutuhanTunai");
  assertIntegerRupiah(totalSetoranSaatIni, "totalSetoranSaatIni");
  assertIntegerRupiah(jumlahSetoranBaru, "jumlahSetoranBaru");

  const sisaKebutuhan = Math.max(0, kebutuhanTunai - totalSetoranSaatIni);
  if (jumlahSetoranBaru <= 0) {
    return { valid: false, alasan: "Jumlah setoran harus lebih dari 0.", sisaKebutuhan };
  }
  if (totalSetoranSaatIni + jumlahSetoranBaru > kebutuhanTunai) {
    return {
      valid: false,
      alasan: `Setoran melebihi sisa kebutuhan dana tunai (${sisaKebutuhan}).`,
      sisaKebutuhan,
    };
  }
  return { valid: true, sisaKebutuhan: sisaKebutuhan - jumlahSetoranBaru };
}

/**
 * Porsi berjalan memakai kontribusi yang benar-benar tercatat dibanding total
 * modal aktual (setoran tunai + aset non-tunai). Sebelum tanggal batas, hasil
 * masih sementara karena kontribusi dapat bertambah; progres pendanaan terhadap
 * target modal dihitung terpisah.
 */
export function hitungPorsiPihak(input: InputModalPorsi): HasilPorsi {
  const {
    kebutuhanModal,
    asetNilai,
    totalSetoranDiterima,
    kontribusiDiakuiPihak,
    tanggal,
    tanggalBatasSetoran = DEFAULT_TANGGAL_BATAS_SETORAN,
  } = input;

  assertIntegerRupiah(kontribusiDiakuiPihak, "kontribusiDiakuiPihak");
  const kebutuhanTunai = hitungKebutuhanTunai(kebutuhanModal, asetNilai);
  const modalProyek = hitungModalProyek(asetNilai, totalSetoranDiterima);

  const sementara = tanggal < tanggalBatasSetoran;
  const modalDasar = modalProyek;

  if (modalDasar <= 0 || kontribusiDiakuiPihak <= 0) {
    return {
      kebutuhanTunai,
      modalProyek,
      modalDasar,
      sementara,
      porsiBps: 0,
      porsiDesimal: 0,
    };
  }

  const porsiBps = Math.round((kontribusiDiakuiPihak * BASIS_PERSEN) / modalDasar);
  return {
    kebutuhanTunai,
    modalProyek,
    modalDasar,
    sementara,
    porsiBps,
    porsiDesimal: porsiBps / BASIS_PERSEN,
  };
}

/**
 * Status dana (MoU Pasal 4):
 * - Ambang default 75% dari kebutuhan dana tunai per 7 Feb 2027.
 * - Ambang dapat ditetapkan per siklus dalam basis 10.000.
 */
export function cekStatusDana(
  kebutuhanTunai: number,
  terkumpul: number,
  persenMinimumBps: number = DEFAULT_PERSEN_MINIMUM_DANA_BPS,
): StatusDana {
  assertIntegerRupiah(kebutuhanTunai, "kebutuhanTunai");
  assertIntegerRupiah(terkumpul, "terkumpul");
  assertIntegerRupiah(persenMinimumBps, "persenMinimumBps");
  if (persenMinimumBps < 100 || persenMinimumBps > BASIS_PERSEN) {
    throw new Error("persenMinimumBps harus antara 100 dan 10000");
  }

  const batasMinimum = Math.round((kebutuhanTunai * persenMinimumBps) / BASIS_PERSEN);
  const persenTerkumpulBps =
    kebutuhanTunai > 0 ? Math.round((terkumpul * BASIS_PERSEN) / kebutuhanTunai) : 0;

  let status: StatusDana["status"];
  if (terkumpul >= kebutuhanTunai) {
    status = "penuh";
  } else if (terkumpul >= batasMinimum) {
    status = "cukup_minimum";
  } else {
    status = "di_bawah_minimum";
  }

  return {
    kebutuhanTunai,
    batasMinimum,
    terkumpul,
    memenuhiMinimum: terkumpul >= batasMinimum,
    persenTerkumpulBps,
    persenMinimumBps,
    status,
  };
}
