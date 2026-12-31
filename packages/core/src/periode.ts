import {
  BASIS_PERSEN,
  DEFAULT_PEMBAGIAN_PEMILIK_BPS,
  DEFAULT_PEMBAGIAN_PENGELOLA_BPS,
  type BarisPeriode,
  type HasilSimulasiSiklus,
  type InputSimulasiSiklus,
} from "./types.ts";
import { assertIntegerRupiah } from "./modal.ts";

export function hitungPosisiLabaInvestor(input: {
  hakLabaBerjalan: number;
  dibayarLabaBerjalan: number;
  penutupan?: {
    hakLaba: number;
    dibayarSebelumPenutupan: number;
    dibayarSetelahPenutupan: number;
  } | null;
}): { hakLaba: number; dibayarLaba: number; sisaLaba: number } {
  const nilai = input.penutupan
    ? [
        input.penutupan.hakLaba,
        input.penutupan.dibayarSebelumPenutupan,
        input.penutupan.dibayarSetelahPenutupan,
      ]
    : [input.hakLabaBerjalan, input.dibayarLabaBerjalan];
  for (const [i, jumlah] of nilai.entries()) {
    assertIntegerRupiah(jumlah, `posisiLaba[${i}]`);
    if (jumlah < 0) throw new Error("Nilai posisi laba tidak boleh negatif");
  }

  const hakLaba = input.penutupan ? input.penutupan.hakLaba : input.hakLabaBerjalan;
  const dibayarLaba = input.penutupan
    ? input.penutupan.dibayarSebelumPenutupan + input.penutupan.dibayarSetelahPenutupan
    : input.dibayarLabaBerjalan;
  return { hakLaba, dibayarLaba, sisaLaba: Math.max(0, hakLaba - dibayarLaba) };
}

/**
 * kas_tersedia = max(0, omzet - biaya_panen_distribusi - kewajiban_jatuh_tempo)
 * Rujukan: docs/aturan-bisnis.md C, MoU Pasal 6 ayat 1
 */
export function hitungKasTersedia(omzet: number, biaya: number, kewajiban: number = 0): number {
  assertIntegerRupiah(omzet, "omzet");
  assertIntegerRupiah(biaya, "biaya");
  assertIntegerRupiah(kewajiban, "kewajiban");
  return Math.max(0, omzet - biaya - kewajiban);
}

/**
 * masuk_cadangan = min(round(pct_bps * kas_tersedia / 10000), max(0, batas - saldo_sebelum))
 * Rujukan: docs/aturan-bisnis.md C, MoU Pasal 6 ayat 2
 */
export function hitungMasukCadangan(
  kasTersedia: number,
  pctCadanganBps: number,
  batasCadangan: number,
  saldoSebelum: number,
): number {
  assertIntegerRupiah(kasTersedia, "kasTersedia");
  assertIntegerRupiah(batasCadangan, "batasCadangan");
  assertIntegerRupiah(saldoSebelum, "saldoSebelum");

  const porsi = Math.round((kasTersedia * pctCadanganBps) / BASIS_PERSEN);
  const ruangTersedia = Math.max(0, batasCadangan - saldoSebelum);
  return Math.min(porsi, ruangTersedia);
}

/**
 * keluar_cadangan = min(jumlah_pengeluaran, saldo)
 * Sisa yang tidak tertutup dicatat sebagai kurang.
 * Rujukan: docs/aturan-bisnis.md C
 */
export function hitungKeluarCadangan(
  jumlahPengeluaran: number,
  saldo: number,
): { keluar: number; kurang: number; saldoSesudah: number } {
  assertIntegerRupiah(jumlahPengeluaran, "jumlahPengeluaran");
  assertIntegerRupiah(saldo, "saldo");

  const keluar = Math.min(Math.max(0, jumlahPengeluaran), saldo);
  const kurang = Math.max(0, jumlahPengeluaran - keluar);
  return { keluar, kurang, saldoSesudah: saldo - keluar };
}

/**
 * Nilai sisa stok/aset setelah penyusutan.
 * Kesepakatan baru: estimasi nilai sisa x persenNilaiBps (default 80% = susut 20%).
 * Rujukan: docs/keputusan.md No. 3 (revisi MoU/proposal)
 */
export function hitungNilaiStokAkhir(
  estimasiNilai: number,
  persenNilaiBps: number = 8000,
): number {
  assertIntegerRupiah(estimasiNilai, "estimasiNilai");
  return Math.round((estimasiNilai * persenNilaiBps) / BASIS_PERSEN);
}

/**
 * Alokasi nilai stok akhir saat tutup siklus:
 * uangnya masuk kas akhir → dipakai menutup sisa modal dulu → sisanya menjadi laba.
 * Hanya terbagi 60/40 bila modal sudah kembali penuh.
 */
export function hitungAlokasiStokAkhir(
  nilaiStok: number,
  sisaModalSetelahCadangan: number,
): { untukModal: number; untukLaba: number } {
  assertIntegerRupiah(nilaiStok, "nilaiStok");
  assertIntegerRupiah(sisaModalSetelahCadangan, "sisaModalSetelahCadangan");
  const untukModal = Math.min(Math.max(0, nilaiStok), Math.max(0, sisaModalSetelahCadangan));
  return { untukModal, untukLaba: Math.max(0, nilaiStok) - untukModal };
}

/**
 * Simulasi satu siklus penuh (multi-petikan + tutup siklus) sesuai docs/aturan-bisnis.md C, D, E.
 */
export function simulasiSiklus(input: InputSimulasiSiklus): HasilSimulasiSiklus {
  const {
    kebutuhanModal,
    asetNilai,
    totalSetoranDiterima = kebutuhanModal - asetNilai,
    asetPihak = 0,
    pctCadanganBps,
    batasCadangan,
    setoranInvestor,
    petikan,
    keluarCadangan,
    pembagianPengelolaBps = DEFAULT_PEMBAGIAN_PENGELOLA_BPS,
    pembagianPemilikBps = DEFAULT_PEMBAGIAN_PEMILIK_BPS,
  } = input;

  assertIntegerRupiah(kebutuhanModal, "kebutuhanModal");
  assertIntegerRupiah(asetNilai, "asetNilai");
  assertIntegerRupiah(totalSetoranDiterima, "totalSetoranDiterima");
  assertIntegerRupiah(asetPihak, "asetPihak");
  assertIntegerRupiah(batasCadangan, "batasCadangan");
  assertIntegerRupiah(setoranInvestor, "setoranInvestor");
  const modalAktual = asetNilai + totalSetoranDiterima;
  const kontribusiPihak = setoranInvestor + asetPihak;
  if (asetNilai < 0 || totalSetoranDiterima < 0 || asetPihak < 0 || kontribusiPihak > modalAktual) {
    throw new Error("Kontribusi simulasi tidak boleh negatif atau melebihi modal aktual.");
  }

  const keluarPerPetikan = new Map<number, number>();
  for (const k of keluarCadangan) {
    assertIntegerRupiah(k.jumlah, "keluarCadangan.jumlah");
    keluarPerPetikan.set(
      k.setelahPetikan,
      (keluarPerPetikan.get(k.setelahPetikan) ?? 0) + k.jumlah,
    );
  }

  let saldoCadangan = 0;
  let akumulasi = 0;
  let totalLabaPeriode = 0;
  const rows: BarisPeriode[] = [];

  for (let i = 0; i < petikan.length; i++) {
    const nomor = i + 1;
    const p = petikan[i];

    const kas = hitungKasTersedia(p.omzet, p.biaya, p.kewajiban ?? 0);
    const masuk = hitungMasukCadangan(kas, pctCadanganBps, batasCadangan, saldoCadangan);
    saldoCadangan += masuk;

    const dimintaKeluar = keluarPerPetikan.get(nomor) ?? 0;
    const { keluar, saldoSesudah } = hitungKeluarCadangan(dimintaKeluar, saldoCadangan);
    saldoCadangan = saldoSesudah;

    const sisaModalSebelum = Math.max(0, modalAktual - akumulasi);
    const cicilan = kas - masuk;

    const pengembalian = p.ditunda ? 0 : Math.min(cicilan, sisaModalSebelum);
    const labaPeriode = p.ditunda ? 0 : cicilan - pengembalian;

    akumulasi += pengembalian;
    totalLabaPeriode += labaPeriode;

    rows.push({
      petikan: nomor,
      kas,
      masuk,
      keluar,
      saldo: saldoCadangan,
      pengembalian,
      laba_periode: labaPeriode,
      akumulasi,
    });
  }

  // Akhir siklus (docs/aturan-bisnis.md E)
  const sisaModalSetelahPetikan = Math.max(0, modalAktual - akumulasi);
  const cadanganUntukModal = Math.min(saldoCadangan, sisaModalSetelahPetikan);
  const cadanganSisa = saldoCadangan - cadanganUntukModal;
  const sisaModalAkhir = sisaModalSetelahPetikan - cadanganUntukModal;

  const labaBersihDibagi = sisaModalAkhir === 0 ? totalLabaPeriode + cadanganSisa : 0;
  const bagianPengelola60 = Math.round((labaBersihDibagi * pembagianPengelolaBps) / BASIS_PERSEN);
  const bagianPemilik40 = Math.round((labaBersihDibagi * pembagianPemilikBps) / BASIS_PERSEN);

  const totalModalKembali = akumulasi + cadanganUntukModal;
  const modalAndaKembali =
    modalAktual > 0 ? Math.round((totalModalKembali * kontribusiPihak) / modalAktual) : 0;
  const porsiBps =
    modalAktual > 0 ? Math.round((kontribusiPihak * BASIS_PERSEN) / modalAktual) : 0;

  return {
    rows,
    sisa_modal_setelah_petikan: sisaModalSetelahPetikan,
    cadangan_untuk_modal: cadanganUntukModal,
    cadangan_sisa: cadanganSisa,
    laba_bersih_dibagi: labaBersihDibagi,
    bagian_pengelola_60: bagianPengelola60,
    bagian_pemilik_40: bagianPemilik40,
    modal_anda_kembali: modalAndaKembali,
    porsi_anda: porsiBps / BASIS_PERSEN,
  };
}
