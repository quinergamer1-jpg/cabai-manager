import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  hitungBadgePanen,
  hitungOmzetPetikan,
  hitungNotaPembelianProporsional,
  konversiIsiKeSatuanStok,
  hitungRincianPengeluaranOps,
  hitungStokProduk,
  bagiPembayaran,
  hitungTotalPembelian,
  normalisasiNamaProduk,
  statusRiwayatProduk,
  ringkasHargaKemasan,
  lacakPemakaianProdukFifo,
  validasiPemakaianStok,
  hitungPersentaseTerdampak,
  type BeliRow,
  type AppRow,
} from "@cabai/core";
import { hitungSemuaSaldoAkun, validasiSaldoAkun, type AkunDana, type SaldoAkun } from "../lib/akun";
import { formatHst, formatInputRibuan, formatRupiah } from "../lib/format";
import { formatTanggalNota } from "../lib/tanggalNota";
import { konfirmasiSimpan, tampilkanError } from "../lib/konfirmasi";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { getErrMsg, getPenggunaId, getPenggunaNama, hitungHst, makeUuid, todayIso } from "../lib/utils";
import { useModalTtd } from "../components/TtdMultiModal";
import { KameraCapModal } from "../components/KameraCapModal";
import { FormAktivitasModal } from "../components/FormAktivitasModal";
import {
  FormAktivitasLahanModal,
  type JenisAktivitasLahan,
} from "../components/FormAktivitasLahanModal";
import { FormBeliModal } from "../components/FormBeliModal";
import BagianAkun, { angkaBagian, bagianBaru, type BagianAkunInput } from "../components/BagianAkun";
import RincianSaldoSiklus from "../components/RincianSaldoSiklus";
import { cetakNotaPenjualanInvestor, cetakNotaPenjualanPembeli } from "../lib/cetak";
import { muatLokasiCadangan } from "../lib/cadangan";

type ModeForm = null | "beli" | "aplikasi" | "pilih_aplikasi" | "petik" | "pengamatan" | "produk_detail" | "pengeluaran" | "aktivitas_lahan" | "riwayat_beli" | "kelola_toko";
type JenisAplikasi = "semprot" | "kocor" | "pupuk_dasar" | "pupuk_susulan" | "pupuk_daun" | "penaburan";

interface CuacaTerakhir {
  tanggal: string;
  cuaca: string | null;
  curah_hujan_mm: number | null;
  keterangan_cuaca: string | null;
}
type Cuaca = "cerah" | "mendung" | "hujan" | "angin_kencang";

const PILIHAN_SATUAN = ["ml", "gram", "pcs"] as const;
const DEFAULT_GRADES = ["A", "B", "C", "SDB", "SP", "PL"] as const;

interface ProdukRow {
  id: string;
  nama: string;
  merek?: string | null;
  satuan_default: string;
  jenis: "pupuk" | "kocor" | "semprot" | "lain";
  stok_min?: number | null;
  unsur_hara?: string | null;
  bahan_aktif?: string | null;
  kelompok_barang?: "persediaan" | "aset" | "jasa" | "lainnya" | null;
}

interface PetakRow {
  id: string;
  nama: string;
}

interface PekerjaRow {
  id: string;
  nama: string;
  upah_default?: number;
}

interface BeliPart {
  jumlahStr: string;
  sumber: "kas" | "cadangan" | "hutang";
  metode: "tunai" | "transfer";
  akunId: string | null;
}

type JenisUtang = "sewa_mesin" | "pembelian" | "jasa" | "lainnya";

interface PetikanRow {
  id: string;
  tanggal: string;
  kg: number;
  grade: string | null;
  harga_per_kg: number;
  omzet: number;
  pembeli: string | null;
  petak_id: string | null;
  petak_nama: string | null;
  periode_id?: string | null;
}

interface PetikanGradeRow {
  grade: string;
  kgStr: string;
  hargaStr: string;
}

interface PiutangRow {
  id: string;
  pembeli: string;
  jumlah: number;
  status: "belum" | "lunas";
  jatuh_tempo: string | null;
  terbayar: number;
}

interface PiuPart {
  jumlahStr: string;
  metode: "tunai" | "transfer";
  akunId: string | null;
  sumber?: "kas" | "cadangan";
}

interface AplikasiRow {
  id: string;
  tanggal: string;
  jenis: string;
  produk_id: string;
  jumlah_habis: number;
  cuaca: string | null;
  catatan: string | null;
}

interface MixItem {
  produkId: string;
  nama: string;
  satuan: string;
  jumlahHabis: number;
  dosis: number | null;
  volumeAir: number | null;
}

export default function CatatScreen({
  onBukaPetak,
  onBukaAkunDana,
  siklusId: siklusIdProp,
}: {
  onBukaPetak?: () => void;
  onBukaAkunDana?: () => void;
  siklusId?: string | null;
}) {
  const [loading, setLoading] = useState(true);
  const [masalahMuat, setMasalahMuat] = useState<string[]>([]);
  // Blok TTD bersama untuk dokumen cetak
  const { mintaTtd, modalTtd } = useModalTtd();
  const [pengelolaNama, setPengelolaNama] = useState("");
  useEffect(() => {
    void getPenggunaNama().then((n) => {
      if (n) setPengelolaNama(n);
    });
  }, []);
  const [siklusId, setSiklusId] = useState<string | null>(null);
  const [siklusNama, setSiklusNama] = useState("");
  const [tanggalTanam, setTanggalTanam] = useState<string | null>(null);
  const [kameraTerbuka, setKameraTerbuka] = useState(false);
  const [doubleCheck, setDoubleCheck] = useState<{
    judul: string;
    baris: string[];
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [hst, setHst] = useState<number | null>(null);
  const [produkList, setProdukList] = useState<ProdukRow[]>([]);
  const [tokoList, setTokoList] = useState<Array<{ id: string; nama: string }>>([]);

  // Riwayat pembelian (per toko / per produk)
  const [riwayatBeli, setRiwayatBeli] = useState<
    Array<{
      id: string;
      tanggal: string;
      jumlah: number;
      satuan: string;
      harga_satuan: number;
      jumlah_kemasan: number | null;
      jenis_kemasan: string | null;
      isi_per_kemasan: number | null;
      satuan_isi: string | null;
      harga_per_kemasan: number | null;
      harga_per_satuan_dasar: number | null;
      ongkir: number;
      total: number;
      nomor_nota: number | null;
      supplier: string | null;
      toko_id: string | null;
      kelompok_id: string | null;
      sumber_dana: string | null;
      metode: string | null;
      bukti_ref: string | null;
      siklus_id: string | null;
      siklus_nama: string;
      akun_id: string | null;
      produk_id: string | null;
      void_untuk_kelompok_id: string | null;
      produk: { nama: string } | null;
      toko: { nama: string } | null;
    }>
  >([]);
  const [riwayatBayar, setRiwayatBayar] = useState<Record<string, Array<{ sumber: string; metode: string | null; akunId: string | null; jumlah: number }>>>({});
  const [riwayatAdmin, setRiwayatAdmin] = useState<Record<string, number>>({});
  const [riwayatCari, setRiwayatCari] = useState("");
  const [riwayatTokoId, setRiwayatTokoId] = useState<string>("");
  const [riwayatSumberDana, setRiwayatSumberDana] = useState<string>("");
  const [riwayatAkunId, setRiwayatAkunId] = useState<string>("");
  const [riwayatProdukId, setRiwayatProdukId] = useState<string>("");
  const [riwayatBulan, setRiwayatBulan] = useState<string>("");
  const [riwayatSemuaSiklus, setRiwayatSemuaSiklus] = useState(false);
  const [filterRiwayatTerbuka, setFilterRiwayatTerbuka] = useState(false);
  const [notaRiwayatTerbuka, setNotaRiwayatTerbuka] = useState<string[]>([]);
  const [riwayatLoading, setRiwayatLoading] = useState(false);
  const [riwayatGagal, setRiwayatGagal] = useState("");
  const permintaanRiwayat = useRef(0);
  const [prodRiwayat, setProdRiwayat] = useState<
    Array<{ id: string; tanggal: string; tokoNama: string; siklusNama: string; nomor: number | null; jumlah: number; satuan: string; kemasan: number | null; jenisKemasan: string | null; isi: number | null; satuanIsi: string | null; hargaKemasan: number | null; harga_satuan: number; ongkir: number; total: number; bukti: string | null; koreksi: boolean; dibatalkan: boolean; catatanHarga: number | null; catatanToko: string | null }>
  >([]);
  const [prodPemakaian, setProdPemakaian] = useState<Array<{
    id: string; tanggal: string; siklusNama: string; jenis: string; petak: string; jumlah: number; biaya: number;
    jumlahTanpaHarga: number; sumber: Array<{ toko: string; tanggal: string; nomorNota: number | null; jumlah: number; biaya: number }>;
  }>>([]);
  const [hargaStokId, setHargaStokId] = useState("");
  const [hargaStokInput, setHargaStokInput] = useState("");
  const [hargaStokToko, setHargaStokToko] = useState("");
  const [hargaStokError, setHargaStokError] = useState("");
  const [prodRiwayatStatus, setProdRiwayatStatus] = useState<"memuat" | "siap" | "gagal">("siap");
  const [tokoBaruKelola, setTokoBaruKelola] = useState("");
  const [cariKelolaToko, setCariKelolaToko] = useState("");
  const [petakList, setPetakList] = useState<PetakRow[]>([]);
  const [pekerjaList, setPekerjaList] = useState<PekerjaRow[]>([]);
  const [stokMap, setStokMap] = useState<Record<string, number>>({});
  const [stokDetail, setStokDetail] = useState<Record<string, { masuk: number; keluar: number }>>({});
  const [riwayatStokBeli, setRiwayatStokBeli] = useState<BeliRow[]>([]);
  const [riwayatStokPakai, setRiwayatStokPakai] = useState<AppRow[]>([]);
  const [petikanList, setPetikanList] = useState<PetikanRow[]>([]);
  const [biayaPerPetikan, setBiayaPerPetikan] = useState<Record<string, number>>({});
  const [piutangList, setPiutangList] = useState<PiutangRow[]>([]);
  const [aplikasiList, setAplikasiList] = useState<AplikasiRow[]>([]);
  const [jadwal, setJadwal] = useState<{
    kocor: number | null;
    semprotNutrisi: number | null;
    pupukSusulan: number | null;
    petik: number | null;
    penyiraman: number | null;
  }>({ kocor: null, semprotNutrisi: null, pupukSusulan: null, petik: 5, penyiraman: null });
  const [terakhirApp, setTerakhirApp] = useState<Record<string, string>>({});

  const [mode, setMode] = useState<ModeForm>(null);
  const [saving, setSaving] = useState(false);
  const [cariProduk, setCariProduk] = useState("");
  const [tabDaftar, setTabDaftar] = useState<"input" | "stok" | "petikan" | "aktivitas">("input");

  // Form Beli
  const [beliProdukId, setBeliProdukId] = useState("");
  const [produkBaruNama, setProdukBaruNama] = useState("");
  const [produkBaruSatuan, setProdukBaruSatuan] = useState("ml");
  const [produkBaruJenis, setProdukBaruJenis] = useState<"pupuk" | "kocor" | "semprot" | "lain">("semprot");
  const [showTambahProduk, setShowTambahProduk] = useState(false);
  const [supplier, setSupplier] = useState("");
  const [beliTokoId, setBeliTokoId] = useState<string | null>(null);
  const [beliJumlah, setBeliJumlah] = useState("");
  const [beliIsiKemasan, setBeliIsiKemasan] = useState("");
  const [beliHargaStr, setBeliHargaStr] = useState("");
  const [notaItems, setNotaItems] = useState<
    Array<{
      produkId: string;
      produkNama: string;
      satuan: string;
      jumlahKemasan: number;
      isiPerKemasan: number;
      hargaPerKemasan: number;
    }>
  >([]);
  const [beliOngkirStr, setBeliOngkirStr] = useState("");
  const [beliParts, setBeliParts] = useState<BeliPart[]>([
    { jumlahStr: "", sumber: "kas", metode: "tunai", akunId: null },
  ]);
  const [beliBukti, setBeliBukti] = useState("");

  // Form Aplikasi (Semprot / Kocor / Pupuk)
  const [jenisAplikasi, setJenisAplikasi] = useState<JenisAplikasi>("semprot");
  const [appProdukId, setAppProdukId] = useState("");
  const [appPetakId, setAppPetakId] = useState<string | null>(null);
  const [appPetakIds, setAppPetakIds] = useState<string[]>([]);
  const [appPekerjaId, setAppPekerjaId] = useState<string | null>(null);
  const [appDosis, setAppDosis] = useState("");
  const [appSatuanDosis, setAppSatuanDosis] = useState("ml/l");
  const [appVolumeAir, setAppVolumeAir] = useState("");
  const [appJumlahHabis, setAppJumlahHabis] = useState("");
  const [appCuaca, setAppCuaca] = useState<Cuaca>("cerah");
  const [appCatatan, setAppCatatan] = useState("");
  const [mixItems, setMixItems] = useState<MixItem[]>([]);
  const [appBiayaLainKet, setAppBiayaLainKet] = useState("");
  const [appBiayaLainStr, setAppBiayaLainStr] = useState("");
  const [appBiayaKopiStr, setAppBiayaKopiStr] = useState("");
  const [appBiayaRokokStr, setAppBiayaRokokStr] = useState("");
  const [appBiayaMakanStr, setAppBiayaMakanStr] = useState("");
  const [appBiayaBbmStr, setAppBiayaBbmStr] = useState("");
  const [appBiayaStatusBayar, setAppBiayaStatusBayar] = useState<"sudah" | "belum">("sudah");
  const [appBiayaPihak, setAppBiayaPihak] = useState("");

  // Upah pekerja & sumber dana aktivitas
  const [appUpahPekerjaIds, setAppUpahPekerjaIds] = useState<string[]>([]);
  const [appUpahNilai, setAppUpahNilai] = useState<Record<string, string>>({});
  const [appUpahStatus, setAppUpahStatus] = useState<"sudah" | "belum">("belum");
  const [appUpahHariStr, setAppUpahHariStr] = useState("1");
  const [appSumber, setAppSumber] = useState<"kas" | "cadangan">("kas");
  const [appMetode, setAppMetode] = useState<"tunai" | "transfer">("tunai");
  const [appAkunId, setAppAkunId] = useState<string | null>(null);
  const [appBagianProduk, setAppBagianProduk] = useState(true);
  const [appBagianPekerja, setAppBagianPekerja] = useState(false);
  const [appBagianBiaya, setAppBagianBiaya] = useState(false);

  // Form Petik
  const [petikKg, setPetikKg] = useState("");
  const [petikNomor, setPetikNomor] = useState("");
  const [petikGrades, setPetikGrades] = useState<PetikanGradeRow[]>([
    { grade: "A", kgStr: "", hargaStr: "" },
  ]);
  const [petikGrade, setPetikGrade] = useState("A");
  const [daftarGrade, setDaftarGrade] = useState<string[]>([...DEFAULT_GRADES]);
  const [gradeBaru, setGradeBaru] = useState("");
  const [showTambahGrade, setShowTambahGrade] = useState(false);
  const [petikHargaStr, setPetikHargaStr] = useState("");
  const [petikPembeli, setPetikPembeli] = useState("");
  const [petikBiayaPetik, setPetikBiayaPetik] = useState("");
  const [petikBiayaSortir, setPetikBiayaSortir] = useState("");
  const [petikBiayaPikul, setPetikBiayaPikul] = useState("");
  const [petikBiayaKirim, setPetikBiayaKirim] = useState("");
  const [petikBiayaKopi, setPetikBiayaKopi] = useState("");
  const [petikBiayaRokok, setPetikBiayaRokok] = useState("");
  const [petikBiayaMakan, setPetikBiayaMakan] = useState("");
  const [petikBiayaBbm, setPetikBiayaBbm] = useState("");
  const [petikSumberDana, setPetikSumberDana] = useState<"kas" | "cadangan">("kas");
  const [petikBiayaStatusBayar, setPetikBiayaStatusBayar] = useState<"sudah" | "belum">("sudah");
  const [petikBiayaPihak, setPetikBiayaPihak] = useState("");
  const [petikPekerjaIds, setPetikPekerjaIds] = useState<string[]>([]);
  const [petikPetakId, setPetikPetakId] = useState<string | null>(null);
  const [petikUpahStatus, setPetikUpahStatus] = useState<"sudah" | "belum">("belum");
  const [petikPiutang, setPetikPiutang] = useState(false);
  const [petikTerimaParts, setPetikTerimaParts] = useState<PiuPart[]>([]);
  const [petikBayarParts, setPetikBayarParts] = useState<BagianAkunInput[]>([]);
  const [petikAdminStr, setPetikAdminStr] = useState("");
  const [petikAdminAkun, setPetikAdminAkun] = useState<string | null>(null);
  const [petikTanggal, setPetikTanggal] = useState(todayIso());
  const [petikJatuhTempoHari, setPetikJatuhTempoHari] = useState<number | null>(null);
  const [piuBayar, setPiuBayar] = useState<PiutangRow | null>(null);
  const [piuParts, setPiuParts] = useState<PiuPart[]>([]);
  const [akunList, setAkunList] = useState<SaldoAkun[]>([]);
  const [cadanganAkunId, setCadanganAkunId] = useState<string | null>(null);

  // Form Pengamatan
  const [obsJenis, setObsJenis] = useState<"pertumbuhan" | "hama" | "penyakit" | "cuaca">("hama");
  const [obsCurahHujan, setObsCurahHujan] = useState("");
  const [obsKeteranganCuaca, setObsKeteranganCuaca] = useState("");
  const [jenisAktivitasLahan, setJenisAktivitasLahan] = useState<JenisAktivitasLahan>("penyiraman");
  const [obsTingkat, setObsTingkat] = useState<"ringan" | "sedang" | "berat">("ringan");
  const [obsPetakId, setObsPetakId] = useState<string | null>(null);
  const [obsTindakan, setObsTindakan] = useState("");
  const [obsJumlahMati, setObsJumlahMati] = useState("");
  const [obsJumlahDiperiksa, setObsJumlahDiperiksa] = useState("");
  const [obsJumlahTerdampak, setObsJumlahTerdampak] = useState("");
  const [obsBukti, setObsBukti] = useState("");
  const [obsCuaca, setObsCuaca] = useState<"cerah" | "mendung" | "hujan" | "angin_kencang" | null>(null);
  const [obsTanggal, setObsTanggal] = useState(todayIso());
  const [cuacaTerakhir, setCuacaTerakhir] = useState<CuacaTerakhir | null>(null);

  // HST mengikuti tanggal kejadian (bisa backdate), bukan selalu hari ini.
  const hstPetik = hitungHst(tanggalTanam, petikTanggal);
  const hstObs = hitungHst(tanggalTanam, obsTanggal);

  // Form Pengeluaran Operasional (olah lahan, sewa mesin, dll.)
  const [keluarKategori, setKeluarKategori] = useState<
    | "bibit" | "pupuk_dasar" | "pupuk_susulan" | "pupuk_daun" | "obat"
    | "tenaga_kerja" | "penanaman" | "penaburan" | "irigasi" | "pemangkasan"
    | "penyiangan" | "perawatan" | "transport" | "lain"
  >("lain");
  const [keluarPetikanId, setKeluarPetikanId] = useState<string | null>(null);
  const [keluarBarang, setKeluarBarang] = useState("");
  const [keluarTotalStr, setKeluarTotalStr] = useState("");
  const [keluarSumber, setKeluarSumber] = useState<"kas" | "cadangan">("kas");
  const [keluarPekerjaIds, setKeluarPekerjaIds] = useState<string[]>([]);
  const [keluarLamaHari, setKeluarLamaHari] = useState("0.5");
  const [keluarUpahPerOrang, setKeluarUpahPerOrang] = useState("55.000");
  const [keluarBiayaTambahan, setKeluarBiayaTambahan] = useState("");
  const [keluarStatusBayarUpah, setKeluarStatusBayarUpah] = useState<"sudah" | "belum">("sudah");
  const [keluarBiayaStatusBayar, setKeluarBiayaStatusBayar] = useState<"sudah" | "belum">("sudah");
  const [keluarBiayaPihak, setKeluarBiayaPihak] = useState("");

  // Akun kas untuk semua pengeluaran di screen ini (opsional, default otomatis)
  const [pengMetode, setPengMetode] = useState<"tunai" | "transfer">("tunai");
  const [pengAkunId, setPengAkunId] = useState<string | null>(null);
  const [opsParts, setOpsParts] = useState<PiuPart[]>([]);
  const [opsAdminStr, setOpsAdminStr] = useState("");

  // Detail / Edit Produk & Koreksi Stok
  const [selectedProduk, setSelectedProduk] = useState<ProdukRow | null>(null);
  const [editProdNama, setEditProdNama] = useState("");
  const [editProdMerek, setEditProdMerek] = useState("");
  const [editProdSatuan, setEditProdSatuan] = useState("");
  const [editProdStokMin, setEditProdStokMin] = useState("");
  const [filterJenisApp, setFilterJenisApp] = useState<"semua" | "semprot" | "kocor" | "pupuk">("semua");
  const [filterKelompokBarang, setFilterKelompokBarang] = useState<"semua" | "persediaan" | "aset">("semua");
  const [editProdJenis, setEditProdJenis] = useState<"pupuk" | "kocor" | "semprot" | "lain">("semprot");
  const [editProdUnsur, setEditProdUnsur] = useState("");
  const [editProdBahan, setEditProdBahan] = useState("");
  const [koreksiArah, setKoreksiArah] = useState<"tambah" | "kurangi">("kurangi");
  const [koreksiJumlah, setKoreksiJumlah] = useState("");
  const [koreksiAlasan, setKoreksiAlasan] = useState("");
  const [koreksiError, setKoreksiError] = useState<string | null>(null);

  const muatData = useCallback(async () => {
    setLoading(true);
    const masalah: string[] = [];
    setPetakList([]);
    try {
      let aktif: {
        id: string;
        nama: string;
        tanggal_mulai: string;
        jadwal_kocor_hari: number | null;
        jadwal_semprot_nutrisi_hari: number | null;
        jadwal_pupuk_susulan_hari: number | null;
        jadwal_petik_hari: number;
        jadwal_penyiraman_hari: number | null;
      } | null = null;
      const KOL_SIKLUS_JADWAL =
        "id, nama, tanggal_mulai, jadwal_kocor_hari, jadwal_semprot_nutrisi_hari, jadwal_pupuk_susulan_hari, jadwal_petik_hari, jadwal_penyiraman_hari";
      if (siklusIdProp) {
        const { data: siklusList, error: errSiklus } = await supabase
          .from("siklus")
          .select(KOL_SIKLUS_JADWAL)
          .eq("id", siklusIdProp)
          .is("ditutup_at", null)
          .limit(1);
        if (errSiklus) throw errSiklus;
        aktif = siklusList?.[0] ?? null;
      }
      if (!aktif) {
        aktif = await fetchSiklusAktif<{
          id: string;
          nama: string;
          tanggal_mulai: string;
          jadwal_kocor_hari: number | null;
          jadwal_semprot_nutrisi_hari: number | null;
          jadwal_pupuk_susulan_hari: number | null;
          jadwal_petik_hari: number;
          jadwal_penyiraman_hari: number | null;
        }>(KOL_SIKLUS_JADWAL);
      }
      const aktifId = aktif?.id ?? null;
      setSiklusId(aktifId);
      setTanggalTanam(aktif?.tanggal_mulai ?? null);
      setHst(hitungHst(aktif?.tanggal_mulai));
      setSiklusNama(aktif?.nama ?? "");
      setJadwal({
        kocor: aktif?.jadwal_kocor_hari ?? null,
        semprotNutrisi: aktif?.jadwal_semprot_nutrisi_hari ?? null,
        pupukSusulan: aktif?.jadwal_pupuk_susulan_hari ?? null,
        petik: aktif?.jadwal_petik_hari ?? 5,
        penyiraman: aktif?.jadwal_penyiraman_hari ?? null,
      });

      const { data: prodData, error: errP } = await supabase
        .from("produk")
        .select("id, nama, merek, satuan_default, jenis, stok_min, unsur_hara, bahan_aktif, kelompok_barang")
        .is("deleted_at", null)
        .order("nama", { ascending: true });
      if (errP) masalah.push("Produk: " + getErrMsg(errP, "Gagal memuat."));
      setProdukList(prodData ?? []);

      const { data: tokoData, error: errToko } = await supabase
        .from("toko")
        .select("id, nama")
        .is("deleted_at", null)
        .order("nama", { ascending: true });
      if (errToko) masalah.push("Toko: " + getErrMsg(errToko, "Gagal memuat."));
      setTokoList(tokoData ?? []);

      if (!aktifId) return;

      const [{ data: beliData }, { data: appData }, { data: petData }, { data: piuData }, { data: pelData }, { data: ptkData, error: ptkError }, { data: pekData }, { data: appSemua }, { data: cuacaData }, { data: biayaPetikRows, error: biayaPetikError }] =
        await Promise.all([
          supabase.from("pembelian").select("produk_id, jumlah, tanggal, total").eq("siklus_id", aktifId),
          supabase.from("aplikasi").select("id, tanggal, jenis, produk_id, jumlah_habis, cuaca, catatan").eq("siklus_id", aktifId).order("tanggal", { ascending: false }).limit(10),
          supabase
            .from("petikan")
            .select("id, tanggal, kg, grade, harga_per_kg, omzet, pembeli, petak_id, periode_id, petak:petak_id(nama)")
            .eq("siklus_id", aktifId)
            .order("tanggal", { ascending: false })
            .limit(10),
          supabase
            .from("penjualan_piutang")
            .select("id, pembeli, jumlah, status, jatuh_tempo")
            .eq("status", "belum")
            .order("created_at", { ascending: false }),
          supabase
            .from("penjualan_piutang_pelunasan")
            .select("piutang_id, jumlah")
            .is("deleted_at", null),
          supabase
            .from("petak")
            .select("id, nama")
            .eq("siklus_id", aktifId)
            .is("deleted_at", null)
            .order("nama", { ascending: true }),
          supabase
            .from("pekerja")
            .select("id, nama, upah_default")
            .is("deleted_at", null)
            .order("nama", { ascending: true }),
          supabase
            .from("aplikasi")
            .select("jenis, tanggal, produk_id, jumlah_habis, created_at")
            .eq("siklus_id", aktifId)
            .order("tanggal", { ascending: false }),
          supabase
            .from("pengamatan")
            .select("tanggal, cuaca, curah_hujan_mm, keterangan_cuaca")
            .eq("siklus_id", aktifId)
            .eq("jenis", "cuaca")
            .order("tanggal", { ascending: false })
            .limit(1),
          supabase.from("pengeluaran").select("petikan_id, total").eq("siklus_id", aktifId).not("petikan_id", "is", null).limit(3000),
        ]);
      if (biayaPetikError) masalah.push("Rincian biaya petikan: " + getErrMsg(biayaPetikError, "Gagal memuat."));
      const biayaPerPetik: Record<string, number> = {};
      for (const biaya of biayaPetikRows ?? []) {
        if (biaya.petikan_id) biayaPerPetik[biaya.petikan_id] = (biayaPerPetik[biaya.petikan_id] ?? 0) + Number(biaya.total ?? 0);
      }
      setBiayaPerPetikan(biayaPerPetik);
      if (ptkError) masalah.push("Petak/lahan: " + getErrMsg(ptkError, "Gagal memuat."));
      setRiwayatStokBeli((beliData ?? []).map((b) => ({ produk_id: b.produk_id, tanggal: b.tanggal, jumlah: Number(b.jumlah), total: Number(b.total) })));
      setRiwayatStokPakai((appSemua ?? []).map((a) => ({ produk_id: a.produk_id, tanggal: a.tanggal, jumlah_habis: Number(a.jumlah_habis), created_at: a.created_at })));

      const masukMap: Record<string, number> = {};
      for (const b of beliData ?? []) {
        masukMap[b.produk_id] = (masukMap[b.produk_id] ?? 0) + Number(b.jumlah);
      }
      const keluarMap: Record<string, number> = {};
      for (const a of appData ?? []) {
        keluarMap[a.produk_id] = (keluarMap[a.produk_id] ?? 0) + Number(a.jumlah_habis);
      }
      const nextStok: Record<string, number> = {};
      const nextDetail: Record<string, { masuk: number; keluar: number }> = {};
      for (const p of prodData ?? []) {
        nextStok[p.id] = hitungStokProduk(masukMap[p.id] ?? 0, keluarMap[p.id] ?? 0);
        nextDetail[p.id] = { masuk: masukMap[p.id] ?? 0, keluar: keluarMap[p.id] ?? 0 };
      }

      setStokMap(nextStok);
      setStokDetail(nextDetail);
      hitungSemuaSaldoAkun()
        .then(setAkunList)
        .catch(() => setAkunList([]));
      setPetikanList(
        (petData ?? []).map((p: any) => ({
          id: p.id,
          tanggal: p.tanggal,
          kg: Number(p.kg),
          grade: p.grade,
          harga_per_kg: Number(p.harga_per_kg),
          omzet: Number(p.omzet),
          pembeli: p.pembeli,
          petak_id: p.petak_id,
          petak_nama: (p.petak as { nama: string } | null)?.nama ?? null,
          periode_id: p.periode_id ?? null,
        })),
      );
      const terbayarMap: Record<string, number> = {};
      for (const pl of pelData ?? []) {
        terbayarMap[pl.piutang_id] = (terbayarMap[pl.piutang_id] ?? 0) + Number(pl.jumlah);
      }
      setPiutangList(
        (piuData ?? []).map((p: any) => ({
          id: p.id,
          pembeli: p.pembeli,
          jumlah: Number(p.jumlah),
          status: p.status,
          jatuh_tempo: p.jatuh_tempo ?? null,
          terbayar: terbayarMap[p.id] ?? 0,
        })),
      );
      setAplikasiList(appData ?? []);
      const terakhir: Record<string, string> = {};
      for (const a of appSemua ?? []) {
        if (!terakhir[a.jenis]) terakhir[a.jenis] = a.tanggal;
      }
      setTerakhirApp(terakhir);
      const cuacaRow = cuacaData?.[0] as
        | { tanggal: string; cuaca: string | null; curah_hujan_mm: number | null; keterangan_cuaca: string | null }
        | undefined;
      setCuacaTerakhir(
        cuacaRow
          ? {
              tanggal: cuacaRow.tanggal,
              cuaca: cuacaRow.cuaca,
              curah_hujan_mm: cuacaRow.curah_hujan_mm != null ? Number(cuacaRow.curah_hujan_mm) : null,
              keterangan_cuaca: cuacaRow.keterangan_cuaca,
            }
          : null,
      );
      setPetakList(ptkData ?? []);
      setPekerjaList(
        (pekData ?? []).map((p: any) => ({
          id: p.id,
          nama: p.nama ?? "Pekerja",
          upah_default: Number(p.upah_default ?? 0),
        })),
      );
    } catch (e) {
      masalah.push("Data operasional: " + getErrMsg(e, "Gagal memuat."));
    } finally {
      setMasalahMuat(masalah);
      setLoading(false);
    }
  }, [siklusIdProp]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  // Saldo cadangan untuk modal pengeluaran (tampil + peringatan melebihi saldo)
  const [saldoCadOps, setSaldoCadOps] = useState<number | null>(null);
  useEffect(() => {
    if (mode !== "pengeluaran" || !siklusId) return;
    let cancelled = false;
    supabase
      .from("cadangan_mutasi")
      .select("saldo_sesudah")
      .eq("siklus_id", siklusId)
      .order("created_at", { ascending: false })
      .limit(1)
      .then(({ data }) => {
        if (!cancelled) setSaldoCadOps(Number(data?.[0]?.saldo_sesudah ?? 0));
      });
    return () => {
      cancelled = true;
    };
  }, [mode, siklusId]);

  // Badge merah pada kartu menu: jumlah hari melewati jadwal aplikasi
  // (acuan sama dengan pengingat di Beranda), atau jumlah produk stok menipis.
  const badgeMenu = useMemo(() => {
    const b: Record<string, number> = {};
    const acuan = tanggalTanam;
    const hariSejak = (tgl: string | null | undefined): number | null => {
      const src = tgl ?? acuan;
      if (!src) return null;
      const t = Date.parse(src.slice(0, 10) + "T00:00:00Z");
      if (Number.isNaN(t)) return null;
      return Math.floor((Date.now() - t) / 86400000);
    };
    const cekJadwal = (kunci: string, jenis: string, interval: number | null) => {
      if (!interval || interval <= 0) return;
      const h = hariSejak(terakhirApp[jenis]);
      if (h !== null && h >= interval) {
        b[kunci] = Math.max(1, h - interval);
      }
    };
    cekJadwal("semprot", "semprot", jadwal.semprotNutrisi);
    cekJadwal("kocor", "kocor", jadwal.kocor);
    cekJadwal("pupuk", "pupuk_susulan", jadwal.pupukSusulan);
    cekJadwal("penyiraman", "penyiraman", jadwal.penyiraman);
    const badgePetik = hitungBadgePanen(
      petikanList[0]?.tanggal ?? null,
      jadwal.petik,
      todayIso(),
    );
    if (badgePetik !== null) b["petik"] = badgePetik;
    const menipis = produkList.filter(
      (p) => p.stok_min != null && (stokMap[p.id] ?? 0) <= Number(p.stok_min),
    ).length;
    if (menipis > 0) b["beli"] = menipis;
    return b;
  }, [tanggalTanam, terakhirApp, jadwal, petikanList, produkList, stokMap]);

  async function simpanProdukBaru() {
    const nama = produkBaruNama.trim();
    if (!nama) {
      Alert.alert("Validasi", "Nama produk wajib diisi.");
      return;
    }
    konfirmasiSimpan(
      "Tambah Produk Baru",
      `Nama: ${nama}\nSatuan: ${produkBaruSatuan.trim() || "pcs"}\nJenis: ${produkBaruJenis}`,
      async () => {
    try {
      const { data, error } = await supabase
        .from("produk")
        .insert({
          nama,
          satuan_default: konversiIsiKeSatuanStok(1, produkBaruSatuan.trim() || "pcs").satuan,
          satuan_stok: konversiIsiKeSatuanStok(1, produkBaruSatuan.trim() || "pcs").satuan,
          jenis: produkBaruJenis,
        })
        .select("id, nama, satuan_default, jenis")
        .single();
      if (error) throw error;
      setProdukBaruNama("");
      setShowTambahProduk(false);
      await muatData();
      if (data) setBeliProdukId(data.id);
    } catch (e) {
      const pesan = getErrMsg(e, "Gagal menambah produk.");
      Alert.alert(
        "Produk Belum Tersimpan",
        /duplicate|unique|already exists/i.test(pesan)
          ? `Produk "${nama}" sudah terdaftar. Pilih produk yang sudah ada.`
          : pesan,
      );
    }
      },
    );
  }

  function tambahItemKeNota() {
    const jumlahKemasan = Number(beliJumlah.replace(",", "."));
    const isiPerKemasan = Number(beliIsiKemasan.replace(",", ".") || "0");
    const hargaPerKemasan = Number(beliHargaStr.replace(/\D/g, "") || "0");
    const produk = produkList.find((p) => p.id === beliProdukId);
    if (!produk) {
      Alert.alert("Validasi", "Pilih atau daftarkan produk terlebih dahulu.");
      return;
    }
    if (!Number.isFinite(jumlahKemasan) || jumlahKemasan <= 0) {
      Alert.alert("Validasi", "Jumlah kemasan harus lebih dari 0.");
      return;
    }
    if (!Number.isFinite(isiPerKemasan) || isiPerKemasan <= 0) {
      Alert.alert("Validasi", `Isi per kemasan (${produk.satuan_default}) wajib diisi > 0.`);
      return;
    }
    setNotaItems((prev) => [
      ...prev,
      {
        produkId: produk.id,
        produkNama: produk.nama,
        satuan: produk.satuan_default,
        jumlahKemasan,
        isiPerKemasan,
        hargaPerKemasan,
      },
    ]);
    setBeliJumlah("");
    setBeliIsiKemasan("");
    setBeliHargaStr("");
  }

  async function simpanPembelian() {
    if (!siklusId) return;
    const ongkir = Number(beliOngkirStr.replace(/\D/g, "") || "0");

    let itemsToSave = [...notaItems];
    if (itemsToSave.length === 0) {
      const jumlahKemasan = Number(beliJumlah.replace(",", "."));
      const isiPerKemasan = Number(beliIsiKemasan.replace(",", ".") || "1");
      const hargaPerKemasan = Number(beliHargaStr.replace(/\D/g, "") || "0");
      const produk = produkList.find((p) => p.id === beliProdukId);

      if (!produk) {
        Alert.alert("Validasi", "Pilih produk terlebih dahulu.");
        return;
      }
      if (!Number.isFinite(jumlahKemasan) || jumlahKemasan <= 0) {
        Alert.alert("Validasi", "Jumlah pembelian harus lebih dari 0.");
        return;
      }
      itemsToSave = [
        {
          produkId: produk.id,
          produkNama: produk.nama,
          satuan: produk.satuan_default,
          jumlahKemasan,
          isiPerKemasan: isiPerKemasan > 0 ? isiPerKemasan : 1,
          hargaPerKemasan,
        },
      ];
    }

    const hasilNota = hitungNotaPembelianProporsional(itemsToSave, ongkir);

    const parts = beliParts
      .map((p) => ({
        jumlah: Number(p.jumlahStr.replace(/\D/g, "") || "0"),
        sumber: p.sumber,
        metode: p.metode,
        akunId: p.sumber === "kas" ? p.akunId ?? akunDefault(p.metode) : null,
      }))
      .filter((p) => p.jumlah > 0);

    if (parts.length === 0) {
      Alert.alert("Validasi", "Isi minimal satu bagian pembayaran.");
      return;
    }
    const totalBayar = parts.reduce((a, p) => a + p.jumlah, 0);
    if (totalBayar !== hasilNota.grandTotal) {
      Alert.alert(
        "Validasi",
        `Total pembayaran (${formatRupiah(totalBayar)}) harus sama dengan total nota (${formatRupiah(hasilNota.grandTotal)}).`,
      );
      return;
    }
    const bagianCadangan = parts.filter((p) => p.sumber === "cadangan").reduce((n, p) => n + p.jumlah, 0);
    if (!(await periksaCadangan(bagianCadangan))) return;

    const multi = parts.length > 1;
    const kelompokId = makeUuid();
    const totalHutang = parts
      .filter((p) => p.sumber === "hutang")
      .reduce((a, p) => a + p.jumlah, 0);
    if (totalHutang > 0 && !supplier.trim()) {
      Alert.alert(
        "Validasi",
        "Nama supplier wajib diisi untuk bagian yang ditandai Belum Dibayar (Hutang) — agar jelas di menu Utang Piutang siapa yang harus dibayar.",
      );
      return;
    }

    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const tanggal = todayIso();
      const rows = itemsToSave.map((it, idx) => {
        const h = hasilNota.items[idx];
        return {
          id: makeUuid(),
          siklus_id: siklusId,
          tanggal,
          supplier: supplier.trim() || null,
          produk_id: it.produkId,
          jumlah: h.totalIsi,
          satuan: it.satuan,
          harga_satuan: h.totalIsi > 0 ? Math.round(h.subtotal / h.totalIsi) : 0,
          jumlah_kemasan: it.jumlahKemasan,
          isi_per_kemasan: it.isiPerKemasan,
          satuan_isi: it.satuan,
          harga_per_kemasan: it.hargaPerKemasan,
          harga_per_satuan_dasar: h.biayaPerIsi,
          total_isi: h.totalIsi,
          toko_id: beliTokoId,
          ongkir: h.ongkirProporsional,
          kelompok_id: kelompokId,
          sumber_dana: multi ? "campuran" : parts[0].sumber,
          metode: !multi && parts[0].sumber === "kas" ? parts[0].metode : "tunai",
          akun_id: multi || parts[0].sumber !== "kas" ? null : parts[0].akunId,
          bukti_ref: beliBukti.trim() || null,
          created_by: penggunaId,
        };
      });

      const { error } = await supabase.from("pembelian").insert(rows);
      if (error) throw error;

      if (multi) {
        const { error: errBayar } = await supabase.from("pembelian_bayar").insert(
          parts.map((p) => ({
            kelompok_id: kelompokId,
            siklus_id: siklusId,
            tanggal,
            sumber_dana: p.sumber,
            metode: p.sumber === "kas" ? p.metode : null,
            akun_id: p.akunId,
            jumlah: p.jumlah,
            keterangan: `Pembelian nota${supplier.trim() ? ` — ${supplier.trim()}` : ""}`,
            created_by: penggunaId,
          })),
        );
        if (errBayar) throw errBayar;
      }

      if (totalHutang > 0) {
        const namaProdukNota = itemsToSave.map((item) => item.produkNama).join(", ");
        await catatUtang({
          penggunaId,
          jenis: "pembelian",
          pihak: supplier,
          barangJasa: `Pembelian: ${namaProdukNota || "Produk"}`,
          jumlah: totalHutang,
          keterangan: supplier.trim() ? `Supplier: ${supplier.trim()}` : undefined,
          referensiTabel: "pembelian",
          referensiId: kelompokId,
        });
      }

      const totalCadangan = parts
        .filter((p) => p.sumber === "cadangan")
        .reduce((a, p) => a + p.jumlah, 0);
      if (totalCadangan > 0) {
        await catatMutasiKeluarCadangan(
          totalCadangan,
          `Pembelian produk${supplier.trim() ? ` — ${supplier.trim()}` : ""}`,
        );
      }

      setBeliJumlah("");
      setBeliIsiKemasan("");
      setBeliHargaStr("");
      setNotaItems([]);
      setBeliOngkirStr("");
      setBeliParts([{ jumlahStr: "", sumber: "kas", metode: "tunai", akunId: null }]);
      setSupplier("");
      setBeliBukti("");
      setMode(null);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan pembelian."));
    } finally {
      setSaving(false);
    }
  }

  function tambahKeMix() {
    const produk = produkList.find((p) => p.id === appProdukId);
    if (!produk) {
      Alert.alert("Validasi", "Pilih produk terlebih dahulu.");
      return;
    }
    if (produk.kelompok_barang === "aset") {
      Alert.alert("Bukan persediaan", "Produk aset tidak dapat dipakai sebagai stok habis pakai. Catat sebagai penggunaan aset/pengeluaran.");
      return;
    }
    const jumlahHabis = Number(appJumlahHabis.replace(",", ".") || "0");
    if (!Number.isFinite(jumlahHabis) || jumlahHabis <= 0) {
      Alert.alert("Validasi", "Jumlah habis dipakai harus lebih dari 0.");
      return;
    }
    const stokSaatIni = stokMap[produk.id] ?? 0;
    const cek = validasiPemakaianStok(stokSaatIni, jumlahHabis);
    if (!cek.valid) {
      Alert.alert("Stok kurang", cek.alasan ?? "Jumlah melebihi stok.");
      return;
    }
    setMixItems((prev) => [
      ...prev,
      {
        produkId: produk.id,
        nama: produk.nama,
        satuan: produk.satuan_default,
        jumlahHabis,
        dosis: appDosis ? Number(appDosis.replace(",", ".")) : null,
        volumeAir: appVolumeAir ? Number(appVolumeAir.replace(",", ".")) : null,
      },
    ]);
    setAppJumlahHabis("");
  }

  async function catatUtang(params: {
    penggunaId: string | null;
    jenis: JenisUtang;
    pihak: string;
    barangJasa: string;
    jumlah: number;
    keterangan?: string;
    referensiTabel?: string;
    referensiId?: string | null;
  }): Promise<void> {
    if (!siklusId || params.jumlah <= 0) return;
    const { error } = await supabase.from("utang").insert({
      id: makeUuid(),
      siklus_id: siklusId,
      tanggal: todayIso(),
      pihak: params.pihak.trim() || "Belum diisi",
      jenis: params.jenis,
      barang_jasa: params.barangJasa,
      jumlah: params.jumlah,
      keterangan: params.keterangan?.trim() || null,
      referensi_tabel: params.referensiTabel ?? null,
      referensi_id: params.referensiId ?? null,
      created_by: params.penggunaId,
    });
    if (error) throw error;
  }

  async function simpanAplikasi() {
    if (!siklusId) return;
    const petakTerpilih = appPetakIds.length > 0
      ? appPetakIds
      : appPetakId
        ? [appPetakId]
        : [];
    if (petakTerpilih.length === 0) {
      Alert.alert("Wajib pilih lahan", "Pilih satu atau beberapa petak sebelum mencatat aktivitas.");
      return;
    }

    const adaBiayaBelumBayar =
      appBiayaStatusBayar === "belum" &&
      (Number(appBiayaLainStr.replace(/\D/g, "") || "0") > 0 ||
        [appBiayaKopiStr, appBiayaRokokStr, appBiayaMakanStr, appBiayaBbmStr].some(
          (s) => Number(s.replace(/\D/g, "") || "0") > 0,
        ));
    if (adaBiayaBelumBayar && !appBiayaPihak.trim()) {
      Alert.alert(
        "Validasi",
        "Isi 'Pihak yang ditagih' untuk biaya yang belum dibayar (hutang) — wajib agar jelas di menu Utang Piutang.",
      );
      return;
    }

    const daftarSimpan: MixItem[] = [...mixItems];
    const produk = produkList.find((p) => p.id === appProdukId);
    const jumlahInput = Number(appJumlahHabis.replace(",", ".") || "0");
    if (produk && jumlahInput > 0) {
      const cek = validasiPemakaianStok(
        stokMap[produk.id] ?? 0,
        jumlahInput * petakTerpilih.length,
      );
      if (!cek.valid) {
        Alert.alert("Stok kurang", cek.alasan ?? "Jumlah melebihi stok.");
        return;
      }
      daftarSimpan.push({
        produkId: produk.id,
        nama: produk.nama,
        satuan: produk.satuan_default,
        jumlahHabis: jumlahInput,
        dosis: appDosis ? Number(appDosis.replace(",", ".")) : null,
        volumeAir: appVolumeAir ? Number(appVolumeAir.replace(",", ".")) : null,
      });
    }

    if (daftarSimpan.length === 0) {
      Alert.alert("Validasi", "Tambahkan minimal 1 produk yang dipakai.");
      return;
    }

    const kebutuhanStok: Record<string, number> = {};
    for (const item of daftarSimpan) {
      kebutuhanStok[item.produkId] =
        (kebutuhanStok[item.produkId] ?? 0) + item.jumlahHabis * petakTerpilih.length;
    }
    for (const [produkId, kebutuhan] of Object.entries(kebutuhanStok)) {
      const cek = validasiPemakaianStok(stokMap[produkId] ?? 0, kebutuhan);
      if (!cek.valid) {
        const nama = produkList.find((p) => p.id === produkId)?.nama ?? "Produk";
        Alert.alert("Stok kurang", `${nama}: ${cek.alasan ?? "Jumlah melebihi stok."}`);
        return;
      }
    }

    const hariUpah = Number(appUpahHariStr.replace(",", ".") || "0");
    if (appUpahPekerjaIds.length > 0 && (!Number.isFinite(hariUpah) || hariUpah <= 0)) {
      Alert.alert("Validasi", "Lama kerja upah harus lebih dari 0 hari.");
      return;
    }
    const kebutuhanCadangan = (appBiayaStatusBayar === "sudah"
      ? [appBiayaLainStr, appBiayaKopiStr, appBiayaRokokStr, appBiayaMakanStr, appBiayaBbmStr]
        .reduce((n, t) => n + Number(t.replace(/\D/g, "") || "0"), 0) : 0)
      + (appUpahStatus === "sudah" ? appUpahPekerjaIds.reduce((n, id) =>
        n + Number((appUpahNilai[id] ?? "").replace(/\D/g, "") || "0"), 0) : 0);
    if (appSumber === "cadangan" && !(await periksaCadangan(kebutuhanCadangan))) return;

    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const catatanGabung = [
        hst !== null ? `HST ${hst}` : "",
        appCatatan.trim(),
      ]
        .filter(Boolean)
        .join(" · ");

      const rows = petakTerpilih.flatMap((petakId) =>
        daftarSimpan.map((item) => ({
          id: makeUuid(),
          siklus_id: siklusId,
          tanggal: todayIso(),
          jenis: jenisAplikasi,
          petak_id: petakId,
          pekerja_id: appPekerjaId,
          produk_id: item.produkId,
          dosis: item.dosis,
          satuan_dosis: appSatuanDosis.trim() || null,
          volume_air_liter: item.volumeAir,
          jumlah_habis: item.jumlahHabis,
          cuaca: appCuaca,
          catatan: catatanGabung || null,
          created_by: penggunaId,
        })),
      );

      const biayaLain = Number(appBiayaLainStr.replace(/\D/g, "") || "0");
      const biayaDetail = [
        { nama: "Kopi", nilai: Number(appBiayaKopiStr.replace(/\D/g, "") || "0") },
        { nama: "Rokok", nilai: Number(appBiayaRokokStr.replace(/\D/g, "") || "0") },
        { nama: "Makan", nilai: Number(appBiayaMakanStr.replace(/\D/g, "") || "0") },
        { nama: "BBM", nilai: Number(appBiayaBbmStr.replace(/\D/g, "") || "0") },
      ].filter((b) => b.nilai > 0);
      const totalBiayaNonUpah = biayaLain + biayaDetail.reduce((sum, item) => sum + item.nilai, 0);
      const upahRows = appUpahPekerjaIds
        .map((pid) => ({ pekerja_id: pid, upah: Number((appUpahNilai[pid] ?? "").replace(/\D/g, "") || "0") }))
        .filter((u) => u.upah > 0);
      const totalUpahAktivitas = upahRows.reduce((s, u) => s + u.upah, 0);
      const petakNamaAktivitas = petakTerpilih.length === petakList.length
        ? "Semua Petak"
        : petakTerpilih.map((id) => petakList.find((p) => p.id === id)?.nama).filter(Boolean).join(", ");
      const absRows = petakTerpilih.flatMap((petakId) => upahRows.map((u) => ({
        id: makeUuid(),
        siklus_id: siklusId,
        pekerja_id: u.pekerja_id,
        petak_id: petakId,
        tanggal: todayIso(),
        kegiatan: `${jenisAplikasi} ${petakNamaAktivitas}`.trim(),
        jumlah_hari: Number(appUpahHariStr.replace(",", ".") || "1"),
        upah: u.upah,
        terbayar: appUpahStatus === "sudah" ? u.upah : 0,
        status_bayar: appUpahStatus === "sudah" ? "lunas" : "belum",
        created_by: penggunaId,
      })));
      const expenseBase = {
        siklus_id: siklusId,
        tanggal: todayIso(),
        sumber_dana: appSumber,
        status_anggaran: "dalam_pagu",
        ...(appSumber === "kas" ? appKasFields() : { akun_id: appAkunId, metode: null }),
        created_by: penggunaId,
      };
      const pengeluaranRows = appBiayaStatusBayar === "sudah" ? [
        ...(biayaLain > 0 ? [{
          ...expenseBase, id: makeUuid(), kategori: "lain",
          barang_jasa: appBiayaLainKet.trim() || `Konsumsi ${jenisAplikasi}`, total: biayaLain,
        }] : []),
        ...biayaDetail.map((b) => ({
          ...expenseBase, id: makeUuid(), kategori: "lain",
          barang_jasa: `${b.nama} - ${jenisAplikasi}`, total: b.nilai,
        })),
      ] : [];
      if (appUpahStatus === "sudah" && totalUpahAktivitas > 0) {
        pengeluaranRows.push({
          ...expenseBase, id: makeUuid(), kategori: "tenaga_kerja",
          barang_jasa: `Upah ${upahRows.length} pekerja (${jenisAplikasi})`, total: totalUpahAktivitas,
        });
      }
      const utangRows = totalBiayaNonUpah > 0 && appBiayaStatusBayar === "belum" ? [{
        siklus_id: siklusId,
        tanggal: todayIso(),
        pihak: appBiayaPihak.trim(),
        jenis: "jasa",
        barang_jasa: appBiayaLainKet.trim() || `${jenisAplikasi}: ${biayaDetail.map((item) => item.nama).join(", ") || "Biaya tambahan"}`,
        jumlah: totalBiayaNonUpah,
        keterangan: `Biaya ${jenisAplikasi}`,
        referensi_tabel: "aplikasi",
        referensi_id: rows[0]?.id,
        created_by: penggunaId,
      }] : [];

      const { error: simpanError } = await supabase.rpc("simpan_aktivitas_lapangan_terpadu", {
        p_aplikasi: rows,
        p_absensi: absRows,
        p_pengeluaran: pengeluaranRows,
        p_utang: utangRows,
      });
      if (simpanError) throw simpanError;

      // Catat ke pengingat_log untuk setiap jenis aktivitas
      const jenisMap: Record<string, string> = {
        semprot: "semprot_darurat",
        kocor: "kocor",
        pupuk_dasar: "pupuk_dasar",
        pupuk_susulan: "pupuk_susulan",
      };
      const jenisPengingat = jenisMap[jenisAplikasi] || jenisAplikasi;

      for (const petakId of petakTerpilih) {
        for (const item of daftarSimpan) {
          await supabase.from("pengingat_log").insert({
            siklus_id: siklusId,
            tanggal: todayIso(),
            jenis: jenisPengingat,
            petak_id: petakId,
            aktivitas_id: null,
            catatan: `Via CatatScreen - ${item.nama}`,
          });
        }
      }

      setAppJumlahHabis("");
      setAppCatatan("");
      setMixItems([]);
      setAppBiayaLainKet("");
      setAppBiayaLainStr("");
      setAppBiayaKopiStr("");
      setAppBiayaRokokStr("");
      setAppBiayaMakanStr("");
      setAppBiayaBbmStr("");
      setAppBiayaPihak("");
      setAppBiayaStatusBayar("sudah");
      setAppUpahPekerjaIds([]);
      setAppUpahNilai({});
      setAppUpahStatus("belum");
      setAppUpahHariStr("1");
      setAppSumber("kas");
      setAppMetode("tunai");
      setAppAkunId(null);
      setAppPetakIds([]);
      setAppPetakId(null);
      setMode(null);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan aktivitas."));
    } finally {
      setSaving(false);
    }
  }

  async function simpanPetikan() {
    if (!siklusId) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(petikTanggal) || Number.isNaN(Date.parse(petikTanggal))) {
      Alert.alert("Validasi", "Tanggal petik tidak valid (format YYYY-MM-DD).");
      return;
    }
    if (!petikPetakId) {
      Alert.alert("Wajib pilih lahan", "Pilih petak/lahan terlebih dahulu sebelum mencatat petikan.");
      return;
    }
    const gradeValid = petikGrades
      .map((r) => ({
        grade: r.grade.trim() || "A",
        kg: Number(r.kgStr.replace(",", ".") || "0"),
        hargaPerKg: Number(r.hargaStr.replace(/\D/g, "") || "0"),
      }))
      .filter((r) => r.kg > 0);
    if (gradeValid.length === 0) {
      gradeValid.push({
        grade: petikGrade.trim() || "A",
        kg: Number(petikKg.replace(",", ".") || "0"),
        hargaPerKg: Number(petikHargaStr.replace(/\D/g, "") || "0"),
      });
    }
    const kg = gradeValid.reduce((sum, r) => sum + r.kg, 0);
    const hargaPerKg = gradeValid.length === 1 ? gradeValid[0].hargaPerKg : 0;
    if (!Number.isFinite(kg) || kg <= 0) {
      Alert.alert("Validasi", "Berat panen (kg) harus lebih dari 0.");
      return;
    }
    const omzet = gradeValid.reduce(
      (sum, r) => sum + hitungOmzetPetikan(r.kg, r.hargaPerKg),
      0,
    );
    const penerimaan = petikTerimaParts.length
      ? petikTerimaParts.map((p) => ({ ...p, jumlah: Number(p.jumlahStr.replace(/\D/g, "") || "0") })).filter((p) => p.jumlah > 0)
      : [{ metode: pengMetode, akunId: pengAkunId ?? akunDefault(pengMetode), jumlah: omzet }];
    const totalTerima = petikPiutang ? 0 : penerimaan.reduce((sum, p) => sum + p.jumlah, 0);
    const adminPanen = Number(petikAdminStr.replace(/\D/g, "") || "0");
    if (adminPanen > 0 && !cekSaldoKeluar(adminPanen, petikAdminAkun)) return;
    if (totalTerima > omzet || (!petikPiutang && penerimaan.some((p) => p.jumlah > 0 && !akunList.some((a) => a.id === p.akunId && (p.metode === "tunai" ? a.jenis === "kas" : a.jenis !== "kas"))))) {
      Alert.alert("Validasi", "Periksa nominal dan akun penerimaan. Total tidak boleh melebihi omzet.");
      return;
    }
    const petikanIds = gradeValid.map(() => makeUuid());
    const petikanId = petikanIds[0];

    const biayaPanenBelumBayar =
      petikBiayaStatusBayar === "belum" &&
      [
        ...(petikPekerjaIds.length > 0 ? [] : [petikBiayaPetik]),
        petikBiayaSortir,
        petikBiayaPikul,
        petikBiayaKirim,
        petikBiayaKopi,
        petikBiayaRokok,
        petikBiayaMakan,
        petikBiayaBbm,
      ].some((s) => Number(s.replace(/\D/g, "") || "0") > 0);
    if (biayaPanenBelumBayar && !petikBiayaPihak.trim()) {
      Alert.alert(
        "Validasi",
        "Isi 'Pihak yang ditagih' untuk biaya panen yang belum dibayar (hutang) — wajib agar jelas di menu Utang Piutang.",
      );
      return;
    }

    const totalBiayaPanenDibayar = petikBiayaStatusBayar === "sudah"
      ? [petikBiayaPetik, petikBiayaSortir, petikBiayaPikul, petikBiayaKirim, petikBiayaKopi, petikBiayaRokok, petikBiayaMakan, petikBiayaBbm]
          .reduce((sum, nilai) => sum + Number(nilai.replace(/\D/g, "") || "0"), 0)
      : 0;
    const bagianBiaya = petikBiayaStatusBayar === "sudah" && petikBayarParts.length
      ? angkaBagian(petikBayarParts) : [];
    if (bagianBiaya.length) {
      if (bagianBiaya.reduce((a,b) => a+b.jumlah,0) !== totalBiayaPanenDibayar || bagianBiaya.some(b => b.jumlah <= 0 || !b.akunId || !(b.sumber === "cadangan" ? akunList : akunUntukMetode(b.metode)).some(a => a.id === b.akunId))) {
        Alert.alert("Validasi", "Jumlah bagian harus sama dengan biaya panen dan setiap akun wajib sesuai metode."); return;
      }
      const perAkun = new Map<string, number>();
      for (const b of bagianBiaya) if (b.akunId && b.sumber !== "cadangan") perAkun.set(b.akunId, (perAkun.get(b.akunId) ?? 0) + b.jumlah);
      for (const [id, jumlah] of perAkun) if (!cekSaldoKeluar(jumlah, id)) return;
      for (const b of bagianBiaya.filter(p => p.sumber === "cadangan")) if (!(await periksaCadangan(b.jumlah, b.akunId ?? undefined))) return;
    } else if (petikSumberDana === "kas" && !cekSaldoKeluar(totalBiayaPanenDibayar, akunFields().akun_id)) return;
    if (petikSumberDana === "cadangan" && !(await periksaCadangan(totalBiayaPanenDibayar))) return;

    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const petikanRows = gradeValid.map((r, idx) => ({
          id: petikanIds[idx],
          siklus_id: siklusId,
          petak_id: petikPetakId,
          tanggal: petikTanggal,
          kg: r.kg,
          grade: r.grade,
          harga_per_kg: r.hargaPerKg,
          pembeli: petikPembeli.trim() || null,
          created_by: penggunaId,
        }));
      const jatuhTempo = petikJatuhTempoHari
        ? new Date(Date.now() + petikJatuhTempoHari * 86400000).toISOString().slice(0, 10)
        : null;
      const penerimaanRows = petikPiutang ? [] : penerimaan.filter((p) => p.jumlah > 0).map((p) => ({
        id: makeUuid(), jumlah: p.jumlah, metode: p.metode, akun_id: p.akunId,
      }));
      const biayaPanenItems = [
        { nama: "Biaya Petik", nilai: Number(petikBiayaPetik.replace(/\D/g, "") || "0"), kat: "tenaga_kerja" },
        { nama: "Biaya Sortir", nilai: Number(petikBiayaSortir.replace(/\D/g, "") || "0"), kat: "tenaga_kerja" },
        { nama: "Biaya Pikul", nilai: Number(petikBiayaPikul.replace(/\D/g, "") || "0"), kat: "tenaga_kerja" },
        { nama: "Biaya Pengiriman", nilai: Number(petikBiayaKirim.replace(/\D/g, "") || "0"), kat: "lain" },
        { nama: "Kopi", nilai: Number(petikBiayaKopi.replace(/\D/g, "") || "0"), kat: "lain" },
        { nama: "Rokok", nilai: Number(petikBiayaRokok.replace(/\D/g, "") || "0"), kat: "lain" },
        { nama: "Makan", nilai: Number(petikBiayaMakan.replace(/\D/g, "") || "0"), kat: "lain" },
        { nama: "BBM", nilai: Number(petikBiayaBbm.replace(/\D/g, "") || "0"), kat: "lain" },
      ].filter((b) => b.nilai > 0);

      let rows: Record<string, unknown>[] = [];
      if (biayaPanenItems.length > 0 && petikBiayaStatusBayar === "sudah") {
        const tanggal = petikTanggal;
        const alokasi = bagianBiaya.length ? bagiPembayaran(biayaPanenItems.map(b => b.nilai), bagianBiaya.map(b => b.jumlah)) : [];
        rows = biayaPanenItems.flatMap((item, index): Record<string, unknown>[] => {
          const row = {
            id: makeUuid(), siklus_id: siklusId, tanggal, kategori: item.kat,
            petikan_id: petikanId,
            barang_jasa: item.nama + " (Panen " + petikKg + " kg)",
            kegiatan: "Petik/Panen — " + (petakList.find((p) => p.id === petikPetakId)?.nama ?? "Semua Petak") + " (" + petikKg + " kg)",
            total: item.nilai, sumber_dana: petikSumberDana, status_anggaran: "dalam_pagu",
            ...(petikSumberDana === "kas" ? akunFields() : { akun_id: cadanganAkunId, metode: null }), created_by: penggunaId,
          };
          return alokasi.length ? bagianBiaya.flatMap((part, i) => alokasi[index][i] > 0
            ? [{ ...row, id: makeUuid(), total: alokasi[index][i], akun_id: part.akunId, metode: part.sumber === "cadangan" ? null : part.metode, sumber_dana: part.sumber === "cadangan" ? "cadangan" : "kas" }]
            : []) : [row];
        });
      }
      const biayaPanenUntukHutang =
        petikPekerjaIds.length > 0
          ? biayaPanenItems.filter((item) => item.nama !== "Biaya Petik")
          : biayaPanenItems;
      const totalHutangBiayaPanen = biayaPanenUntukHutang.reduce((sum, item) => sum + item.nilai, 0);
      const hutangRows = totalHutangBiayaPanen > 0 && petikBiayaStatusBayar === "belum" ? {
          id: makeUuid(),
          jenis: "jasa",
          pihak: petikBiayaPihak,
          barang_jasa: `Biaya panen ${kg} kg: ${biayaPanenUntukHutang.map((item) => item.nama).join(", ")}`,
          jumlah: totalHutangBiayaPanen,
          keterangan: `Biaya petikan ${petikNomor.trim() || petikanList.length + 1}`,
        } : null;
      let absRows: Record<string, unknown>[] = [];
      if (petikPekerjaIds.length > 0) {
        const tanggal = petikTanggal;
        const bPetik = Number(petikBiayaPetik.replace(/\D/g, "") || "0");
        const upahPerOrg = bPetik > 0 ? Math.round(bPetik / petikPekerjaIds.length) : 27500;
        const kgPerOrg = Math.round((kg / petikPekerjaIds.length) * 100) / 100;
        absRows = petikPekerjaIds.map((pid) => ({
          id: makeUuid(),
          siklus_id: siklusId,
          pekerja_id: pid,
          petak_id: petikPetakId,
          petikan_id: petikanId,
          jenis_kegiatan: "petik",
          kg_pekerja: kgPerOrg,
          tanggal,
          kegiatan: `Petik ${kgPerOrg} kg (${petikKg} kg total) di ${petakList.find((p) => p.id === petikPetakId)?.nama ?? "Petak"}`,
          jumlah_hari: 0.5,
          upah: upahPerOrg,
          terbayar: petikUpahStatus === "sudah" ? upahPerOrg : 0,
          status_bayar: petikUpahStatus === "sudah" ? "lunas" : "belum",
          created_by: penggunaId,
        }));
      }
      const { error } = await supabase.rpc("simpan_petikan_terpadu", {
        p_petikan: petikanRows,
        p_penerimaan: penerimaanRows,
        p_jatuh_tempo: jatuhTempo,
        p_admin: { id: makeUuid(), jumlah: adminPanen, akun_id: petikAdminAkun },
        p_biaya: rows,
        p_hutang: hutangRows,
        p_absensi: absRows,
      });
      if (error) throw error;

      setPetikKg("");
      setPetikTerimaParts([]);
      setPetikBayarParts([]);
      setPetikAdminStr("");
      setPetikAdminAkun(null);
      setPetikNomor("");
      setPetikGrades([{ grade: "A", kgStr: "", hargaStr: "" }]);
      setPetikHargaStr("");
      setPetikPembeli("");
      setPetikBiayaPetik("");
      setPetikBiayaSortir("");
      setPetikBiayaPikul("");
      setPetikBiayaKirim("");
      setPetikBiayaKopi("");
      setPetikBiayaRokok("");
      setPetikBiayaMakan("");
      setPetikBiayaBbm("");
      setPetikPekerjaIds([]);
      setPetikPetakId(null);
      setPetikTanggal(todayIso());
      setPetikBiayaPihak("");
      setPetikBiayaStatusBayar("sudah");
      setPetikPiutang(false);
      setPetikJatuhTempoHari(null);
      setMode(null);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan petikan."));
    } finally {
      setSaving(false);
    }
  }

  function akunFields(): { akun_id: string | null; metode: "tunai" | "transfer" } {
    return { akun_id: pengAkunId ?? akunDefault(pengMetode), metode: pengMetode };
  }

  function cekSaldoKeluar(nominal: number, akunId: string | null | undefined): boolean {
    if (nominal <= 0) return true;
    const cek = validasiSaldoAkun(akunList.find((a) => a.id === akunId), nominal);
    if (!cek.ok) {
      Alert.alert("Saldo tidak cukup", cek.pesan);
      return false;
    }
    return true;
  }

  function appKasFields(): { akun_id?: string | null; metode?: "tunai" | "transfer" } {
    return appSumber === "kas"
      ? { akun_id: appAkunId ?? akunDefault(appMetode), metode: appMetode }
      : {};
  }

  async function catatMutasiKeluarCadangan(jumlah: number, keterangan: string) {
    if (!siklusId || jumlah <= 0) return;
    if (!cadanganAkunId) throw new Error("Pilih akun penyimpan cadangan.");
    const { error } = await supabase.rpc("catat_penarikan_cadangan", {
      p_siklus: siklusId, p_akun: cadanganAkunId, p_jumlah: jumlah,
      p_tanggal: todayIso(), p_periode: null, p_keterangan: keterangan,
      p_pengguna: await getPenggunaId(),
    });
    if (error) throw error;
    setCadanganAkunId(null);
  }

  async function periksaCadangan(jumlah: number, akunPilihan = cadanganAkunId ?? undefined): Promise<boolean> {
    if (jumlah <= 0) return true;
    if (!siklusId || !akunPilihan) {
      Alert.alert("Pilih akun", "Pilih akun tempat cadangan disimpan.");
      return false;
    }
    try {
      const { ringkasan } = await muatLokasiCadangan(siklusId);
      const cek = validasiSaldoAkun(akunList.find((a) => a.id === akunPilihan), jumlah);
      if (!ringkasan.lengkap || (ringkasan.perAkun[akunPilihan] ?? 0) < jumlah || !cek.ok) {
        Alert.alert("Periksa cadangan", "Lengkapi lokasi di Periode dan pilih akun dengan cadangan yang cukup.");
        return false;
      }
      return true;
    } catch (e) {
      Alert.alert("Gagal memeriksa cadangan", getErrMsg(e, "Muat ulang lokasi cadangan."));
      return false;
    }
  }

  function renderAkunCadangan() {
    return <View>
      {siklusId ? <RincianSaldoSiklus siklusId={siklusId} akunList={akunList} /> : null}
      <Text style={styles.label}>Akun tempat cadangan disimpan</Text>
      <Text style={styles.muted}>Uang akan diambil dari akun ini.</Text>
      <View style={styles.chipRow}>{akunList.map((a) => <TouchableOpacity key={a.id}
        style={[styles.chip, cadanganAkunId === a.id && styles.chipActive]}
        onPress={() => setCadanganAkunId(a.id)}>
        <Text style={[styles.chipText, cadanganAkunId === a.id && styles.chipTextActive]}>{a.nama}</Text>
      </TouchableOpacity>)}</View>
    </View>;
  }

  function akunUntukMetode(metode: "tunai" | "transfer"): AkunDana[] {
    return akunList.filter((a) => a.aktif && (
      metode === "tunai" ? a.jenis === "kas" : a.jenis === "bank" || a.jenis === "ewallet"
    ));
  }

  function renderAkunPicker() {
    const kandidat = akunUntukMetode(pengMetode);
    if (kandidat.length === 0) {
      return (
        <View style={{ marginTop: 8 }}>
          <Text style={styles.label}>Bayar dari akun dana</Text>
          <Text style={styles.muted}>
            {pengMetode === "tunai"
              ? "Belum ada akun kas aktif. Pilih metode yang tersedia atau tambahkan akun kas."
              : "Belum ada rekening Bank/E-Wallet terdaftar."}
          </Text>
          <View style={styles.chipRow}>
            {(["tunai", "transfer"] as const).filter((m) => akunUntukMetode(m).length > 0).map((m) => (
              <TouchableOpacity key={m} style={[styles.chip, pengMetode === m && styles.chipActive]} onPress={() => {
                setPengMetode(m);
                setPengAkunId(akunDefault(m));
              }}>
                <Text style={[styles.chipText, pengMetode === m && styles.chipTextActive]}>{m === "transfer" ? "Transfer" : "Tunai"}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {onBukaAkunDana ? (
            <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 6 }]} onPress={onBukaAkunDana}>
              <Text style={styles.secondaryBtnText}>＋ Tambah Akun Dana</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      );
    }
    return (
      <View style={{ marginTop: 8 }}>
        {siklusId ? <RincianSaldoSiklus siklusId={siklusId} akunList={akunList} /> : null}
        <Text style={styles.label}>Bayar dari Akun (opsional)</Text>
        <View style={styles.chipRow}>
          {(["tunai", "transfer"] as const).filter((m) => akunUntukMetode(m).length > 0).map((m) => (
            <TouchableOpacity
              key={m}
              style={[styles.chip, pengMetode === m && styles.chipActive]}
              onPress={() => {
                setPengMetode(m);
                setPengAkunId(akunDefault(m));
              }}
            >
              <Text style={[styles.chipText, pengMetode === m && styles.chipTextActive]}>
                {m === "transfer" ? "Transfer" : "Tunai"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.chipRow}>
          {kandidat.map((a) => (
            <TouchableOpacity
              key={a.id}
              style={[styles.chip, pengAkunId === a.id && styles.chipActive]}
              onPress={() => setPengAkunId(a.id)}
            >
              <Text style={[styles.chipText, pengAkunId === a.id && styles.chipTextActive]}>
                {a.nama}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  }

  function renderAppSumberPicker() {
    const kandidat = akunUntukMetode(appMetode);
    return (
      <View style={{ marginTop: 8 }}>
        <Text style={styles.label}>Sumber Dana</Text>
        <View style={styles.chipRow}>
          {(
            [
              { key: "kas", label: "Kas" },
              { key: "cadangan", label: "Cadangan" },
            ] as const
          ).map((s) => (
            <TouchableOpacity
              key={s.key}
              style={[styles.chip, appSumber === s.key && styles.chipActive]}
              onPress={() => setAppSumber(s.key)}
            >
              <Text style={[styles.chipText, appSumber === s.key && styles.chipTextActive]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {appSumber === "kas" ? (
          <>
            <View style={styles.chipRow}>
              {(["tunai", "transfer"] as const).filter((m) => akunUntukMetode(m).length > 0).map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.chip, appMetode === m && styles.chipActive]}
                  onPress={() => {
                    setAppMetode(m);
                    setAppAkunId(akunDefault(m));
                  }}
                >
                  <Text style={[styles.chipText, appMetode === m && styles.chipTextActive]}>
                    {m === "transfer" ? "Transfer" : "Tunai"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {kandidat.length > 0 ? (
              <View style={styles.chipRow}>
                {kandidat.map((a) => (
                  <TouchableOpacity
                    key={a.id}
                    style={[styles.chip, appAkunId === a.id && styles.chipActive]}
                    onPress={() => setAppAkunId(a.id)}
                  >
                    <Text style={[styles.chipText, appAkunId === a.id && styles.chipTextActive]}>
                      {a.nama}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <>
                <Text style={styles.muted}>
                  {appMetode === "tunai"
                    ? "Belum ada akun kas aktif untuk mencatat sumber uang ini."
                    : "Belum ada rekening Bank/E-Wallet terdaftar."}
                </Text>
                <View style={styles.chipRow}>
                  {(["tunai", "transfer"] as const).filter((m) => akunUntukMetode(m).length > 0).map((m) => (
                    <TouchableOpacity key={m} style={[styles.chip, appMetode === m && styles.chipActive]} onPress={() => {
                      setAppMetode(m);
                      setAppAkunId(akunDefault(m));
                    }}>
                      <Text style={[styles.chipText, appMetode === m && styles.chipTextActive]}>{m === "transfer" ? "Transfer" : "Tunai"}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {onBukaAkunDana ? (
                  <TouchableOpacity
                    style={[styles.secondaryBtn, { marginTop: 6 }]}
                    onPress={onBukaAkunDana}
                  >
                    <Text style={styles.secondaryBtnText}>＋ Tambah Akun Dana</Text>
                  </TouchableOpacity>
                ) : null}
              </>
            )}
          </>
        ) : (
          renderAkunCadangan()
        )}
      </View>
    );
  }

  function akunDefault(metode: "tunai" | "transfer"): string | null {
    return akunUntukMetode(metode)[0]?.id ?? null;
  }

  function partBaru(jumlah: number, metode: "tunai" | "transfer" = "tunai"): PiuPart {
    return { jumlahStr: formatInputRibuan(String(jumlah)), metode, akunId: akunDefault(metode) };
  }

  function bukaBayarPiutang(piu: PiutangRow) {
    const sisa = piu.jumlah - piu.terbayar;
    setPiuBayar(piu);
    setPiuParts([partBaru(sisa)]);
  }

  function updatePart(idx: number, patch: Partial<PiuPart>) {
    setPiuParts((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  }

  async function simpanPelunasanPiutang() {
    if (!piuBayar || !siklusId) return;
    const sisa = piuBayar.jumlah - piuBayar.terbayar;
    const parts = piuParts
      .map((p) => ({ ...p, jumlah: Number(p.jumlahStr.replace(/\D/g, "") || "0") }))
      .filter((p) => p.jumlah > 0);
    const totalBayar = parts.reduce((a, b) => a + b.jumlah, 0);
    if (parts.length === 0 || totalBayar <= 0) {
      Alert.alert("Validasi", "Isi minimal satu jumlah pembayaran lebih dari 0.");
      return;
    }
    if (totalBayar > sisa) {
      Alert.alert("Validasi", `Total melebihi sisa tagihan (${formatRupiah(sisa)}).`);
      return;
    }
    const ringkasanBayar = parts
      .map((p) => `${formatRupiah(p.jumlah)} via ${p.metode}${p.akunId ? ` · ${akunList.find((a) => a.id === p.akunId)?.nama ?? "-"}` : ""}`)
      .join("\n");
    konfirmasiSimpan(
      `Pelunasan Piutang — ${piuBayar.pembeli}`,
      `Tagihan: ${formatRupiah(piuBayar.jumlah)} · Terbayar: ${formatRupiah(piuBayar.terbayar)} · Sisa: ${formatRupiah(sisa)}\n\nPembayaran:\n${ringkasanBayar}\n\nTotal dibayar: ${formatRupiah(totalBayar)}${sisa - totalBayar <= 0 ? "\n→ Status jadi LUNAS" : `\n→ Sisa setelah ini: ${formatRupiah(sisa - totalBayar)}`}`,
      async () => {
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const { error } = await supabase.rpc("catat_pelunasan_piutang_akun", {
        p_piutang: piuBayar.id,
        p_tanggal: todayIso(),
        p_pengguna: penggunaId,
        p_bagian: parts.map((part) => ({
          jumlah: part.jumlah,
          metode: part.metode,
          akun_id: part.akunId,
        })),
      });
      if (error) throw error;

      setPiuBayar(null);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal mencatat pelunasan piutang."));
    } finally {
      setSaving(false);
    }
      },
    );
  }

  async function simpanPengamatan() {
    if (!siklusId) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(obsTanggal) || Number.isNaN(Date.parse(obsTanggal))) {
      Alert.alert("Validasi", "Tanggal pengamatan tidak valid (format YYYY-MM-DD).");
      return;
    }
    if (!obsPetakId) {
      Alert.alert("Wajib pilih lahan", "Pilih petak/lahan terlebih dahulu sebelum mencatat pengamatan.");
      return;
    }
    const jumlahDiperiksa = obsJumlahDiperiksa.trim() ? Number(obsJumlahDiperiksa.replace(/\D/g, "")) : null;
    const jumlahTerdampak = obsJumlahTerdampak.trim() ? Number(obsJumlahTerdampak.replace(/\D/g, "")) : null;
    if ((jumlahDiperiksa === null) !== (jumlahTerdampak === null) ||
        (jumlahDiperiksa !== null && (jumlahDiperiksa <= 0 || jumlahTerdampak! > jumlahDiperiksa))) {
      Alert.alert("Periksa jumlah sampel", "Isi jumlah tanaman diperiksa dan terdampak bersama. Jumlah terdampak tidak boleh melebihi jumlah diperiksa.");
      return;
    }
    if (obsJenis !== "hama" && obsJenis !== "penyakit" && jumlahDiperiksa !== null) {
      Alert.alert("Sampel hanya untuk hama/penyakit", "Kosongkan angka sampel untuk catatan pertumbuhan.");
      return;
    }
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const pengamatanBaru = {
        id: makeUuid(),
        siklus_id: siklusId,
        petak_id: obsPetakId,
        tanggal: obsTanggal,
        jenis: obsJenis,
        tingkat: obsJenis === "cuaca" ? null : obsTingkat,
        tindakan: obsJenis === "cuaca" ? obsKeteranganCuaca.trim() || null : obsTindakan.trim() || null,
        cuaca: obsJenis === "cuaca" ? obsCuaca : null,
        curah_hujan_mm:
          obsJenis === "cuaca" && obsCurahHujan.trim()
            ? Number(obsCurahHujan.replace(",", "."))
            : null,
        jumlah_mati:
          obsJenis === "cuaca" || !obsJumlahMati.trim()
            ? null
            : Number(obsJumlahMati.replace(/\D/g, "") || "0"),
        jumlah_diperiksa: obsJenis === "hama" || obsJenis === "penyakit" ? jumlahDiperiksa : null,
        jumlah_terdampak: obsJenis === "hama" || obsJenis === "penyakit" ? jumlahTerdampak : null,
        bukti_ref: obsBukti.trim() || null,
        created_by: penggunaId,
      };
      let { error } = await supabase.from("pengamatan").insert(pengamatanBaru);
      if (error?.code === "42703" && jumlahDiperiksa === null && jumlahTerdampak === null) {
        const { jumlah_diperiksa: _diperiksa, jumlah_terdampak: _terdampak, ...pengamatanLama } = pengamatanBaru;
        const ulang = await supabase.from("pengamatan").insert(pengamatanLama);
        error = ulang.error;
      } else if (error?.code === "42703" && jumlahDiperiksa !== null) {
        throw new Error("Migrasi 0072 belum dipasang. Jalankan migrasi sampel tanaman sebelum menyimpan jumlah diperiksa/terdampak.");
      }
      if (error) throw error;
      if (obsJenis !== "cuaca" && obsTingkat === "berat") {
        Alert.alert("Pengingat", "Serangan tingkat berat tercatat. Segera lakukan tindakan pengendalian.");
      }
      setObsTindakan("");
      setObsJumlahMati("");
      setObsJumlahDiperiksa("");
      setObsJumlahTerdampak("");
      setObsBukti("");
      setObsCurahHujan("");
      setObsKeteranganCuaca("");
      setObsCuaca(null);
      setObsTanggal(todayIso());
      setObsPetakId(null);
      setMode(null);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan pengamatan."));
    } finally {
      setSaving(false);
    }
  }

  async function bukaRiwayatBeli() {
    setMode("riwayat_beli");
    setRiwayatCari("");
    setRiwayatTokoId("");
    setRiwayatSumberDana("");
    setRiwayatAkunId("");
    setRiwayatProdukId("");
    setRiwayatBulan("");
    setRiwayatSemuaSiklus(false);
    setFilterRiwayatTerbuka(false);
    setNotaRiwayatTerbuka([]);
    await muatRiwayatBeli(false);
  }

  function ubahCakupanRiwayat(semua: boolean) {
    setRiwayatSemuaSiklus(semua);
    setNotaRiwayatTerbuka([]);
    void muatRiwayatBeli(semua);
  }

  async function muatRiwayatBeli(semua: boolean) {
    if (!siklusId && !semua) return;
    const permintaan = ++permintaanRiwayat.current;
    setRiwayatGagal("");
    setRiwayatLoading(true);
    try {
      let query = supabase
        .from("pembelian")
        .select("id, tanggal, jumlah, satuan, harga_satuan, total, ongkir, jumlah_kemasan, jenis_kemasan, isi_per_kemasan, satuan_isi, harga_per_kemasan, harga_per_satuan_dasar, nomor_nota, supplier, toko_id, produk_id, kelompok_id, sumber_dana, metode, akun_id, bukti_ref, siklus_id, void_untuk_kelompok_id, produk:produk_id(nama), toko:toko_id(nama), siklus:siklus_id(nama)");
      if (!semua) query = query.eq("siklus_id", siklusId!);
      const { data, error } = await query
        .order("tanggal", { ascending: false })
        .limit(300);
      if (error) throw error;
      if (permintaan !== permintaanRiwayat.current) return;
      setRiwayatBeli(
        ((data ?? []) as unknown as Array<Record<string, unknown>>).map((r) => ({
          id: String(r.id),
          tanggal: String(r.tanggal),
          jumlah: Number(r.jumlah),
          satuan: String(r.satuan),
          harga_satuan: Number(r.harga_satuan),
          jumlah_kemasan: r.jumlah_kemasan == null ? null : Number(r.jumlah_kemasan),
          jenis_kemasan: r.jenis_kemasan == null ? null : String(r.jenis_kemasan),
          isi_per_kemasan: r.isi_per_kemasan == null ? null : Number(r.isi_per_kemasan),
          satuan_isi: r.satuan_isi == null ? null : String(r.satuan_isi),
          harga_per_kemasan: r.harga_per_kemasan == null ? null : Number(r.harga_per_kemasan),
          harga_per_satuan_dasar: r.harga_per_satuan_dasar == null ? null : Number(r.harga_per_satuan_dasar),
          ongkir: Number(r.ongkir ?? 0),
          total: Number(r.total),
          nomor_nota: (r.nomor_nota as number | null) ?? null,
          supplier: (r.supplier as string | null) ?? null,
          toko_id: (r.toko_id as string | null) ?? null,
          kelompok_id: (r.kelompok_id as string | null) ?? null,
          sumber_dana: (r.sumber_dana as string | null) ?? null,
          metode: (r.metode as string | null) ?? null,
          bukti_ref: (r.bukti_ref as string | null) ?? null,
          siklus_id: (r.siklus_id as string | null) ?? null,
          siklus_nama: ((Array.isArray(r.siklus) ? r.siklus[0] : r.siklus) as { nama?: string } | null)?.nama ?? "-",
          akun_id: (r.akun_id as string | null) ?? null,
          produk_id: (r.produk_id as string | null) ?? null,
          void_untuk_kelompok_id: (r.void_untuk_kelompok_id as string | null) ?? null,
          produk: Array.isArray(r.produk) ? ((r.produk[0] as { nama: string }) ?? null) : (r.produk as { nama: string } | null),
          toko: Array.isArray(r.toko) ? ((r.toko[0] as { nama: string }) ?? null) : (r.toko as { nama: string } | null),
        })),
      );
      const kelompok = [...new Set((data ?? []).map((r) => r.kelompok_id).filter((id): id is string => !!id))];
      setRiwayatBayar({});
      setRiwayatAdmin({});
      if (kelompok.length) {
        const [{ data: bagian }, { data: admin }] = await Promise.all([
          supabase.from("pembelian_bayar").select("kelompok_id, sumber_dana, metode, akun_id, jumlah").in("kelompok_id", kelompok).is("deleted_at", null),
          supabase.from("pengeluaran").select("kegiatan, total").in("kegiatan", kelompok.map((id) => `Nota pembelian ${id}`)),
        ]);
        if (permintaan !== permintaanRiwayat.current) return;
        const bayar: typeof riwayatBayar = {};
        for (const b of bagian ?? []) (bayar[b.kelompok_id] ??= []).push({ sumber: b.sumber_dana, metode: b.metode, akunId: b.akun_id, jumlah: Number(b.jumlah) });
        setRiwayatBayar(bayar);
        const biaya: Record<string, number> = {};
        for (const a of admin ?? []) {
          const id = String(a.kegiatan).replace("Nota pembelian ", "");
          biaya[id] = (biaya[id] ?? 0) + Number(a.total);
        }
        setRiwayatAdmin(biaya);
      }
    } catch (e) {
      if (permintaan === permintaanRiwayat.current) setRiwayatGagal(getErrMsg(e, "Gagal memuat riwayat pembelian."));
    } finally {
      if (permintaan === permintaanRiwayat.current) setRiwayatLoading(false);
    }
  }

  /** Batalkan nota: insert baris pembalik (negatif) — ledger tetap append-only. */
  async function voidNotaBeli(params: {
    kelompokId: string | null;
    rowId: string | null;
    label: string;
    total: number;
  }) {
    if (!siklusId) return;
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const tanggal = todayIso();
      const catatanVoid = `Void ${params.label}`;

      // 1. Ambil baris asli (jumlah positif) — per kelompok atau baris tunggal
      let q = supabase
        .from("pembelian")
        .select("*")
        .eq("siklus_id", siklusId)
        .gt("jumlah", 0);
      q = params.kelompokId ? q.eq("kelompok_id", params.kelompokId) : q.eq("id", params.rowId ?? "");
      const { data: asli, error: errAsli } = await q;
      if (errAsli) throw errAsli;
      const rowsAsli = (asli ?? []) as unknown as Array<Record<string, unknown>>;
      if (rowsAsli.length === 0) {
        Alert.alert("Info", "Nota ini sudah dibatalkan atau tidak ditemukan.");
        return;
      }

      // 2. Cek utang terkait — blokir bila sudah ada pelunasan
      const adaHutang = rowsAsli.some((r) => r.sumber_dana === "hutang");
      const kelompokAsli = (rowsAsli[0].kelompok_id as string | null) ?? null;
      if (adaHutang && kelompokAsli) {
        const { data: utangRows } = await supabase
          .from("utang")
          .select("id, status")
          .eq("referensi_tabel", "pembelian")
          .eq("referensi_id", kelompokAsli)
          .is("deleted_at", null);
        const utangAktif = (utangRows ?? []).filter((u) => u.status !== "lunas");
        if (utangAktif.length > 0) {
          const { count } = await supabase
            .from("utang_pelunasan")
            .select("id", { count: "exact", head: true })
            .in("utang_id", utangAktif.map((u) => u.id))
            .is("deleted_at", null);
          if ((count ?? 0) > 0) {
            Alert.alert(
              "Tidak bisa dibatalkan",
              "Nota ini punya hutang yang sudah dicicil. Lunasi/manual perbaiki dulu di menu Utang Piutang.",
            );
            return;
          }
          // Belum lunas & belum dicicil -> hapus catatan utangnya (soft delete)
          await supabase
            .from("utang")
            .update({ deleted_at: new Date().toISOString() })
            .in("id", utangAktif.map((u) => u.id));
        }
      }

      // 3. Baris pembalik pembelian (stok & saldo kas otomatis terbalik)
      const reversalRows = rowsAsli.map((r) => ({
        id: makeUuid(),
        siklus_id: siklusId,
        tanggal,
        supplier: r.supplier,
        toko_id: r.toko_id,
        produk_id: r.produk_id,
        jumlah: -Number(r.jumlah),
        satuan: r.satuan,
        harga_satuan: Number(r.harga_satuan),
        subtotal_barang: r.subtotal_barang == null ? null : -Number(r.subtotal_barang),
        jumlah_kemasan: r.jumlah_kemasan == null ? -Number(r.jumlah) : -Number(r.jumlah_kemasan),
        jenis_kemasan: r.jenis_kemasan ?? null,
        isi_per_kemasan: Number(r.isi_per_kemasan ?? 1),
        satuan_isi: r.satuan_isi ?? r.satuan,
        harga_per_kemasan: Number(r.harga_per_kemasan ?? r.harga_satuan),
        harga_per_satuan_dasar: r.harga_per_satuan_dasar ?? null,
        total_isi: -Number(r.total_isi ?? r.jumlah),
        ongkir: -Number(r.ongkir ?? 0),
        kelompok_id: kelompokAsli,
        nomor_nota: null,
        sumber_dana: r.sumber_dana,
        metode: r.metode ?? "tunai",
        akun_id: r.akun_id,
        bukti_ref: r.bukti_ref,
        keterangan: catatanVoid,
        void_untuk_kelompok_id: kelompokAsli ?? params.rowId,
        created_by: penggunaId,
      }));
      const { error: errRev } = await supabase.from("pembelian").insert(reversalRows);
      if (errRev) throw errRev;

      // 4. Baris pembalik pembayaran split (bila ada)
      if (kelompokAsli) {
        const { data: bayarRows } = await supabase
          .from("pembelian_bayar")
          .select("*")
          .eq("kelompok_id", kelompokAsli)
          .is("deleted_at", null);
        const parts = (bayarRows ?? []) as unknown as Array<Record<string, unknown>>;
        if (parts.length > 0) {
          const { error: errBayar } = await supabase.from("pembelian_bayar").insert(
            parts.map((p) => ({
              kelompok_id: kelompokAsli,
              siklus_id: siklusId,
              tanggal,
              sumber_dana: p.sumber_dana,
              metode: p.metode ?? null,
              akun_id: p.akun_id,
              jumlah: -Number(p.jumlah),
              keterangan: catatanVoid,
              created_by: penggunaId,
            })),
          );
          if (errBayar) throw errBayar;
        }
      }

      // 5. Refund cadangan (mutasi masuk) — nominal = bagian yang dibayar cadangan
      let totalCadangan = 0;
      if (kelompokAsli) {
        const { data: bayarCad } = await supabase
          .from("pembelian_bayar")
          .select("jumlah")
          .eq("kelompok_id", kelompokAsli)
          .eq("sumber_dana", "cadangan")
          .gt("jumlah", 0)
          .is("deleted_at", null);
        totalCadangan = (bayarCad ?? []).reduce((a, b) => a + Number(b.jumlah), 0);
      }
      if (totalCadangan === 0) {
        totalCadangan = rowsAsli
          .filter((r) => r.sumber_dana === "cadangan")
          .reduce((a, r) => a + Math.abs(Number(r.total)), 0);
      }
      if (totalCadangan > 0) {
        const { data: arusCadangan, error: errArus } = kelompokAsli
          ? await supabase.from("kas_keluar").select("akun_id, jumlah")
            .eq("tujuan", "pembelian_cadangan").eq("referensi_id", kelompokAsli).is("deleted_at", null)
          : { data: [], error: null };
        if (errArus) throw errArus;
        const { data: cadLast } = await supabase
          .from("cadangan_mutasi")
          .select("saldo_sesudah")
          .eq("siklus_id", siklusId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        const saldoCad = Number(cadLast?.saldo_sesudah ?? 0);
        const { error: errCad } = await supabase.from("cadangan_mutasi").insert({
          id: makeUuid(),
          siklus_id: siklusId,
          tanggal,
          jenis: "masuk",
          jumlah: totalCadangan,
          akun_id: arusCadangan?.length === 1 ? arusCadangan[0].akun_id : null,
          pembelian_kelompok_id: kelompokAsli,
          saldo_sesudah: saldoCad + totalCadangan,
          keterangan: `Refund void ${params.label}`,
          created_by: penggunaId,
        });
        if (errCad) throw errCad;
        if (arusCadangan?.length) {
          const { error: errKas } = await supabase.from("kas_masuk").insert(arusCadangan.map((a) => ({
            id: makeUuid(), siklus_id: siklusId, tanggal, sumber: "void_pembelian_cadangan",
            referensi_id: kelompokAsli, jumlah: Number(a.jumlah), akun_id: a.akun_id,
            keterangan: `Refund void ${params.label}`, created_by: penggunaId,
          })));
          if (errKas) throw errKas;
        }
      }

      Alert.alert("Berhasil", `${params.label} telah dibatalkan. Stok & saldo otomatis dikembalikan.`);
      await bukaRiwayatBeli();
      await muatData();
    } catch (e) {
      tampilkanError("Gagal Batalkan Nota", getErrMsg(e, "Gagal membatalkan nota."));
    } finally {
      setSaving(false);
    }
  }

  function konfirmasiVoidNota(key: string, isKelompok: boolean, nomorNota: number | null, total: number) {
    const label = nomorNota ? `Nota #${nomorNota}` : "nota pembelian ini";
    konfirmasiSimpan(
      `Batalkan ${label}?`,
      `Semua item di nota ini akan dibalik: stok berkurang, saldo kas/cadangan kembali, ` +
        `dan hutang terkait (bila ada) dihapus selama belum dicicil. Total nota ${formatRupiah(total)}. ` +
        `Data asli TIDAK dihapus — tercatat sebagai entri pembalik. Lanjutkan?`,
      () =>
        voidNotaBeli({
          kelompokId: isKelompok ? key : null,
          rowId: isKelompok ? null : key,
          label,
          total,
        }),
      "Ya, Batalkan Nota",
    );
  }

  async function muatProdRiwayat(produkId: string) {
    setProdRiwayat([]);
    setProdPemakaian([]);
    if (!produkId) return;
    setProdRiwayatStatus("memuat");
    try {
      const muatSemuaBaris = async <T,>(buatQuery: (dari: number, sampai: number) => any) => {
        const semua: T[] = [];
        for (let dari = 0; ; dari += 500) {
          const { data: bagian, error } = await buatQuery(dari, dari + 499);
          if (error) throw error;
          const baris = (bagian ?? []) as T[];
          semua.push(...baris);
          if (baris.length < 500) return semua;
        }
      };
      const data = await muatSemuaBaris<any>((dari, sampai) => supabase
        .from("pembelian")
        .select("id, siklus_id, tanggal, jumlah, satuan, harga_satuan, jumlah_kemasan, jenis_kemasan, isi_per_kemasan, satuan_isi, harga_per_kemasan, ongkir, total, nomor_nota, bukti_ref, toko_id, supplier, kelompok_id, void_untuk_kelompok_id, toko:toko_id(nama), siklus:siklus_id(nama)")
        .eq("produk_id", produkId)
        .order("tanggal", { ascending: false })
        .order("created_at", { ascending: false })
        .range(dari, sampai));
      const aplikasiProduk = await muatSemuaBaris<any>((dari, sampai) => supabase
        .from("aplikasi")
        .select("id, siklus_id, tanggal, produk_id, jumlah_habis, created_at, jenis, petak:petak_id(nama), siklus:siklus_id(nama)")
        .eq("produk_id", produkId).order("tanggal").range(dari, sampai));
      const dibatalkan = new Set(data.map((r) => r.void_untuk_kelompok_id).filter(Boolean));
      const lotAktif = data.filter((r) => Number(r.jumlah) > 0 && !String(r.supplier ?? "").startsWith("Koreksi stok:") && !dibatalkan.has(r.kelompok_id ?? r.id));
      const pemakaianAktif = aplikasiProduk;
      const terlacak = lacakPemakaianProdukFifo(
        lotAktif.map((r) => ({ id: r.id, siklus_id: r.siklus_id, produk_id: produkId, tanggal: r.tanggal,
          jumlah: Number(r.jumlah), total: Number(r.total ?? 0), toko: r.toko?.[0]?.nama ?? r.supplier ?? "Toko tidak tercatat",
          nomorNota: r.nomor_nota == null ? null : Number(r.nomor_nota) })),
        pemakaianAktif.map((r) => ({ id: r.id, siklus_id: r.siklus_id, produk_id: produkId, tanggal: r.tanggal,
          jumlah_habis: Number(r.jumlah_habis), created_at: r.created_at, jenis: r.jenis,
          petak: r.petak?.[0]?.nama ?? "Umum" })),
      );
      setProdPemakaian(terlacak.map((r) => ({ id: r.pemakaian.id, tanggal: r.pemakaian.tanggal,
        siklusNama: pemakaianAktif.find((x) => x.id === r.pemakaian.id)?.siklus?.[0]?.nama ?? "Siklus",
        jenis: r.pemakaian.jenis ?? "Aktivitas", petak: r.pemakaian.petak ?? "Umum", jumlah: r.jumlah,
        biaya: r.biaya, jumlahTanpaHarga: r.jumlahTanpaHarga,
        sumber: r.sumber.map((s) => ({ toko: s.toko, tanggal: s.tanggal, nomorNota: s.nomorNota, jumlah: s.jumlah, biaya: s.biaya })) })));
      const dataMasuk = data.filter((r) => Number(r.jumlah) > 0);
      const koreksiIds = dataMasuk.filter((r) => String(r.supplier ?? "").startsWith("Koreksi stok:")).map((r) => r.id);
      const catatan = new Map<string, { harga: number; toko: string | null }>();
      if (koreksiIds.length) {
        const { data: notes, error: errNotes } = await supabase.from("catatan_harga_stok")
          .select("pembelian_id, harga_total_barang, toko_nama").in("pembelian_id", koreksiIds);
        if (errNotes) throw errNotes;
        for (const n of notes ?? []) catatan.set(n.pembelian_id, { harga: Number(n.harga_total_barang), toko: n.toko_nama });
      }
      setProdRiwayat(
        (dataMasuk as unknown as Array<Record<string, unknown>>).map((r) => {
          const tokoEmbed = Array.isArray(r.toko) ? r.toko[0] : r.toko;
          return {
            id: String(r.id),
            tanggal: String(r.tanggal),
            tokoNama:
              ((tokoEmbed as { nama?: string } | null)?.nama) ??
              (r.supplier as string | null) ??
              "Tanpa toko",
            siklusNama: ((Array.isArray(r.siklus) ? r.siklus[0] : r.siklus) as { nama?: string } | null)?.nama ?? "-",
            nomor: r.nomor_nota == null ? null : Number(r.nomor_nota),
            jumlah: Number(r.jumlah),
            satuan: String(r.satuan),
            kemasan: r.jumlah_kemasan == null ? null : Number(r.jumlah_kemasan),
            jenisKemasan: r.jenis_kemasan == null ? null : String(r.jenis_kemasan),
            isi: r.isi_per_kemasan == null ? null : Number(r.isi_per_kemasan),
            satuanIsi: r.satuan_isi == null ? null : String(r.satuan_isi),
            hargaKemasan: r.harga_per_kemasan == null ? null : Number(r.harga_per_kemasan),
            harga_satuan: Number(r.harga_satuan),
            ongkir: Number(r.ongkir ?? 0), total: Number(r.total),
            bukti: r.bukti_ref == null ? null : String(r.bukti_ref),
            koreksi: String(r.supplier ?? "").startsWith("Koreksi stok:"),
            dibatalkan: dibatalkan.has(String(r.kelompok_id ?? r.id)),
            catatanHarga: catatan.get(String(r.id))?.harga ?? null,
            catatanToko: catatan.get(String(r.id))?.toko ?? null,
          };
        }),
      );
      setProdRiwayatStatus("siap");
    } catch {
      setProdRiwayatStatus("gagal");
    }
  }

  async function simpanHargaStok() {
    const harga = Number(hargaStokInput.replace(/\D/g, ""));
    if (!hargaStokId || !Number.isSafeInteger(harga) || harga <= 0) {
      setHargaStokError("Isi harga total barang dalam rupiah, lebih dari nol.");
      return;
    }
    konfirmasiSimpan("Simpan harga historis", `${formatRupiah(harga)} untuk jumlah pada catatan stok ini. Stok dan saldo kas tidak berubah.`, async () => {
      setSaving(true);
      try {
        const { error } = await supabase.from("catatan_harga_stok").insert({
          pembelian_id: hargaStokId, harga_total_barang: harga, toko_nama: hargaStokToko.trim() || null,
        });
        if (error) throw error;
        setHargaStokId(""); setHargaStokInput(""); setHargaStokToko(""); setHargaStokError("");
        if (selectedProduk) await muatProdRiwayat(selectedProduk.id);
      } catch (e) {
        setHargaStokError(getErrMsg(e, "Harga historis belum tersimpan."));
      } finally { setSaving(false); }
    });
  }

  async function tambahTokoKelola() {
    const nama = tokoBaruKelola.trim().replace(/\s+/g, " ");
    if (!nama) return;
    if (tokoList.some((t) => normalisasiNamaProduk(t.nama) === normalisasiNamaProduk(nama))) {
      Alert.alert("Sudah ada", `Toko "${nama}" sudah terdaftar.`);
      return;
    }
    try {
      const penggunaId = await getPenggunaId();
      const { data, error } = await supabase
        .from("toko")
        .insert({ id: makeUuid(), nama, created_by: penggunaId })
        .select("id, nama")
        .single();
      if (error) throw error;
      setTokoList((prev) => [...prev, data].sort((a, b) => a.nama.localeCompare(b.nama)));
      setTokoBaruKelola("");
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menambah toko."));
    }
  }

  async function nonaktifkanToko(tokoId: string, nama: string) {
    konfirmasiSimpan(
      "Nonaktifkan Toko",
      `Toko "${nama}" disembunyikan dari daftar. Riwayat pembelian tetap tersimpan.`,
      async () => {
        try {
          const { error } = await supabase
            .from("toko")
            .update({ deleted_at: new Date().toISOString() })
            .eq("id", tokoId);
          if (error) throw error;
          setTokoList((prev) => prev.filter((t) => t.id !== tokoId));
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal menonaktifkan toko."));
        }
      },
      "Ya, Nonaktifkan",
    );
  }

  async function simpanPengeluaranOps() {
    if (!siklusId) return;
    const totalManual = Number(keluarTotalStr.replace(/\D/g, "") || "0");
    const jmlPekerja = keluarPekerjaIds.length;
    const lamaHari = Number(keluarLamaHari.replace(",", ".") || "0");
    const upahPerOrang = Number(keluarUpahPerOrang.replace(/\D/g, "") || "0");
    const biayaTambahan = Number(keluarBiayaTambahan.replace(/\D/g, "") || "0");

    const rincian = hitungRincianPengeluaranOps({
      jumlahPekerja: jmlPekerja,
      lamaHari,
      upahPerOrang,
      biayaTambahan,
    });

    if (jmlPekerja === 0 && (!keluarBarang.trim() || totalManual <= 0)) {
      Alert.alert("Validasi", "Nama barang/jasa dan total biaya wajib diisi.");
      return;
    }
    if (jmlPekerja > 0 && (lamaHari <= 0 || upahPerOrang <= 0)) {
      Alert.alert("Validasi", "Lama bekerja dan upah per orang wajib diisi.");
      return;
    }
    if (
      keluarBiayaStatusBayar === "belum" &&
      rincian.biayaTambahan + totalManual > 0 &&
      !keluarBiayaPihak.trim()
    ) {
      Alert.alert(
        "Validasi",
        "Isi 'Pihak yang ditagih' untuk biaya yang belum dibayar (hutang) — wajib agar jelas di menu Utang Piutang.",
      );
      return;
    }

    const adminOps = keluarSumber === "kas" && keluarBiayaStatusBayar === "sudah"
      ? Number(opsAdminStr.replace(/\D/g, "") || "0") : 0;
    const totalDibayar = (keluarStatusBayarUpah === "sudah" ? rincian.totalUpah : 0)
      + (keluarBiayaStatusBayar === "sudah" ? rincian.biayaTambahan + totalManual : 0) + adminOps;
    if (keluarSumber === "cadangan" && !(await periksaCadangan(totalDibayar))) return;
    const biayaOps = [
      keluarStatusBayarUpah === "sudah" ? rincian.totalUpah : 0,
      keluarBiayaStatusBayar === "sudah" && jmlPekerja > 0 ? rincian.biayaTambahan : 0,
      keluarBiayaStatusBayar === "sudah" ? totalManual : 0,
      adminOps,
    ];
    const bagianOps = keluarSumber === "kas" && opsParts.length
      ? opsParts.map((p) => ({ ...p, sumber: p.sumber ?? "kas", jumlah: Number(p.jumlahStr.replace(/\D/g, "") || "0") })).filter((p) => p.jumlah > 0)
      : [];
    let alokasiOps: number[][] = [];
    if (keluarSumber === "kas" && opsParts.length) {
      try { alokasiOps = bagiPembayaran(biayaOps, bagianOps.map((p) => p.jumlah)); }
      catch { Alert.alert("Validasi", "Total bagian pembayaran harus sama dengan total biaya yang dibayar."); return; }
      const perAkun = new Map<string, number>();
      for (const p of bagianOps) {
        if (!p.akunId || !(p.sumber === "cadangan" ? akunList : akunUntukMetode(p.metode)).some((a) => a.id === p.akunId)) {
          Alert.alert("Validasi", "Pilih akun yang sesuai untuk setiap bagian."); return;
        }
        if (p.sumber === "cadangan") {
          const cek = await periksaCadangan(p.jumlah);
          if (!cek) return;
        } else perAkun.set(p.akunId, (perAkun.get(p.akunId) ?? 0) + p.jumlah);
      }
      for (const [id, jumlah] of perAkun) if (!cekSaldoKeluar(jumlah, id)) return;
    } else if (keluarSumber === "kas" && !cekSaldoKeluar(totalDibayar, akunFields().akun_id)) return;
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const tanggal = todayIso();
      const kegiatanLabel = keluarBarang.trim() || "Operasional Lapangan";
      const absensiRows = jmlPekerja > 0 ? keluarPekerjaIds.map((pid) => ({
          id: makeUuid(),
          siklus_id: siklusId,
          pekerja_id: pid,
          jenis_kegiatan: keluarBarang.trim() || "operasional",
          tanggal,
          kegiatan: kegiatanLabel,
          jumlah_hari: lamaHari,
          upah: rincian.upahPerPekerja,
          terbayar: keluarStatusBayarUpah === "sudah" ? rincian.upahPerPekerja : 0,
          status_bayar: keluarStatusBayarUpah === "sudah" ? "lunas" : "belum",
          petikan_id: keluarPetikanId,
          created_by: penggunaId,
        })) : [];
      const expenseBase = {
        siklus_id: siklusId,
        tanggal,
        status_anggaran: "dalam_pagu",
        created_by: penggunaId,
      };
      const expenseGroups: { row: Record<string, unknown>; index: number }[] = [];
      if (jmlPekerja > 0 && keluarStatusBayarUpah === "sudah" && rincian.totalUpah > 0) {
        expenseGroups.push({ row: {
            ...expenseBase,
            kategori: "tenaga_kerja",
            barang_jasa: `Upah ${jmlPekerja} org x ${lamaHari} hari (${kegiatanLabel})`,
            kegiatan: kegiatanLabel,
            petikan_id: keluarPetikanId,
            total: rincian.totalUpah,
          }, index: 0 });
      }
      if (jmlPekerja > 0 && rincian.biayaTambahan > 0 && keluarBiayaStatusBayar === "sudah") {
        expenseGroups.push({ row: {
            ...expenseBase,
            kategori: keluarKategori,
            barang_jasa: `Rokok/Makan (${kegiatanLabel})`,
            kegiatan: kegiatanLabel,
            petikan_id: keluarPetikanId,
            total: rincian.biayaTambahan,
          }, index: 1 });
      }
      if (totalManual > 0 && keluarBiayaStatusBayar === "sudah") {
        expenseGroups.push({ row: {
            ...expenseBase,
            kategori: keluarKategori,
            barang_jasa: kegiatanLabel,
            kegiatan: kegiatanLabel,
            petikan_id: keluarPetikanId,
            total: totalManual,
          }, index: 2 });
      }
      if (adminOps > 0) {
        expenseGroups.push({ row: {
            ...expenseBase,
            kategori: "lain",
            barang_jasa: `Biaya admin · ${kegiatanLabel}`,
            kegiatan: kegiatanLabel,
            total: adminOps,
          }, index: 3 });
      }
      const pengeluaranRows: Record<string, unknown>[] = expenseGroups.flatMap<Record<string, unknown>>(({ row, index }) => {
        if (alokasiOps.length) {
          return bagianOps.flatMap((p, i) => alokasiOps[index]?.[i] > 0 ? [{
            ...row,
            id: makeUuid(),
            total: alokasiOps[index][i],
            akun_id: p.akunId,
            metode: p.sumber === "cadangan" ? null : p.metode,
            sumber_dana: p.sumber === "cadangan" ? "cadangan" : "kas",
          }] : []);
        }
        return [{
          ...row,
          id: makeUuid(),
          sumber_dana: keluarSumber,
          akun_id: keluarSumber === "cadangan" ? cadanganAkunId : akunFields().akun_id,
          metode: keluarSumber === "cadangan" ? null : akunFields().metode,
        }];
      });
      const totalBiayaNonUpah = rincian.biayaTambahan + totalManual;
      const utangRows = totalBiayaNonUpah > 0 && keluarBiayaStatusBayar === "belum" ? [{
        siklus_id: siklusId,
        tanggal,
        pihak: keluarBiayaPihak.trim(),
        jenis: /sewa/i.test(kegiatanLabel) ? "sewa_mesin" : "jasa",
        barang_jasa: rincian.biayaTambahan > 0 && totalManual > 0
          ? `${kegiatanLabel} dan biaya rokok/makan`
          : rincian.biayaTambahan > 0 ? `Rokok/Makan (${kegiatanLabel})` : kegiatanLabel,
        jumlah: totalBiayaNonUpah,
        keterangan: `Pengeluaran operasional: ${kegiatanLabel}`,
        created_by: penggunaId,
      }] : [];

      const { error } = await supabase.rpc("simpan_operasional_terpadu", {
        p_absensi: absensiRows,
        p_pengeluaran: pengeluaranRows,
        p_utang: utangRows,
      });
      if (error) throw error;

      setKeluarBarang("");
      setKeluarPetikanId(null);
      setOpsParts([]);
      setOpsAdminStr("");
      setKeluarTotalStr("");
      setKeluarPekerjaIds([]);
      setKeluarBiayaTambahan("");
      setKeluarBiayaPihak("");
      setKeluarBiayaStatusBayar("sudah");
      setMode(null);
      Alert.alert(
        "Tercatat",
        totalBiayaNonUpah > 0 && keluarBiayaStatusBayar === "belum"
          ? "Biaya belum dibayar dicatat ke Utang Piutang. Upah tetap dicatat di absensi."
          : jmlPekerja > 0 && keluarStatusBayarUpah === "belum"
            ? "Rincian dicatat. Upah belum dibayar masuk ke Utang Upah per orang."
            : "Pengeluaran operasional telah dicatat.",
      );
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan pengeluaran."));
    } finally {
      setSaving(false);
    }
  }

  async function simpanEditProduk() {
    if (!selectedProduk) return;
    const nama = editProdNama.trim();
    if (!nama) {
      Alert.alert("Validasi", "Nama produk wajib diisi.");
      return;
    }
    const stokMinNum = editProdStokMin.trim() ? Number(editProdStokMin.replace(",", ".")) : null;
    konfirmasiSimpan(
      "Simpan Perubahan Produk",
      `Nama: ${selectedProduk.nama} → ${nama}\nSatuan: ${editProdSatuan.trim() || "pcs"}\nJenis: ${editProdJenis}${stokMinNum !== null ? `\nBatas stok min: ${stokMinNum}` : ""}`,
      async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("produk")
        .update({
          nama,
          merek: editProdMerek.trim() || null,
          satuan_default: editProdSatuan.trim() || "pcs",
          jenis: editProdJenis,
          unsur_hara: editProdUnsur.trim() || null,
          bahan_aktif: editProdBahan.trim() || null,
          stok_min: stokMinNum !== null && Number.isFinite(stokMinNum) && stokMinNum >= 0 ? stokMinNum : null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", selectedProduk.id);
      if (error) throw error;
      setMode(null);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal mengubah produk."));
    } finally {
      setSaving(false);
    }
      },
    );
  }

  function arsipkanProduk() {
    if (!selectedProduk) return;
    const produk = selectedProduk;
    konfirmasiSimpan("Bersihkan produk uji", `${produk.nama}: master tanpa transaksi akan dihapus permanen. Produk dengan riwayat dan stok nol akan diarsipkan.`, async () => {
      setSaving(true);
      try {
        const saldo = new Map<string, number>();
        let adaRiwayat = false;
        for (let awal = 0; ; awal += 500) {
          const [beli, pakai] = await Promise.all([
            supabase.from("pembelian").select("id, siklus_id, jumlah").eq("produk_id", produk.id).order("id").range(awal, awal + 499),
            supabase.from("aplikasi").select("id, siklus_id, jumlah_habis").eq("produk_id", produk.id).order("id").range(awal, awal + 499),
          ]);
          if (beli.error) throw beli.error;
          if (pakai.error) throw pakai.error;
          if (beli.data?.length || pakai.data?.length) adaRiwayat = true;
          for (const r of beli.data ?? []) saldo.set(r.siklus_id, (saldo.get(r.siklus_id) ?? 0) + Math.round(Number(r.jumlah) * 1000));
          for (const r of pakai.data ?? []) saldo.set(r.siklus_id, (saldo.get(r.siklus_id) ?? 0) - Math.round(Number(r.jumlah_habis) * 1000));
          if ((beli.data?.length ?? 0) < 500 && (pakai.data?.length ?? 0) < 500) break;
        }
        if ([...saldo.values()].some((n) => n !== 0)) {
          tampilkanError("Stok masih tercatat", "Periksa nota dan pemakaian di setiap siklus. Batalkan nota uji atau koreksi stok sesuai kondisi fisik sebelum membersihkan produk.");
          return;
        }
        const tindakan = adaRiwayat
          ? supabase.from("produk").update({ deleted_at: new Date().toISOString() }).eq("id", produk.id)
          : supabase.from("produk").delete().eq("id", produk.id);
        const { data: hasil, error } = await tindakan.select("id").maybeSingle();
        if (error) throw error;
        if (!hasil) throw new Error("Perubahan produk belum tersimpan.");
        setMode(null);
        await muatData();
      } catch (e) {
        tampilkanError("Produk belum dibersihkan", getErrMsg(e, "Periksa riwayat produk."));
      } finally { setSaving(false); }
    });
  }

  async function simpanKoreksiStok() {
    if (!siklusId || !selectedProduk) return;
    setKoreksiError(null);
    const stokBaru = Number(koreksiJumlah.replace(",", "."));
    const alasan = koreksiAlasan.trim();
    if (!Number.isFinite(stokBaru) || stokBaru < 0) {
      setKoreksiError("Stok baru tidak boleh negatif.");
      return;
    }
    if (!alasan) {
      setKoreksiError("Alasan koreksi wajib diisi.");
      return;
    }

    const stokSaatIni = stokMap[selectedProduk.id] ?? 0;
    const selisih = Number((stokBaru - stokSaatIni).toFixed(3));
    if (selisih === 0) {
      setKoreksiError("Stok baru sama dengan stok saat ini.");
      return;
    }

    konfirmasiSimpan(
      "Koreksi Stok Produk",
      `${selectedProduk.nama}: ${stokSaatIni} → ${stokBaru} ${selectedProduk.satuan_default} (selisih ${selisih > 0 ? "+" : ""}${selisih})\nAlasan: ${alasan}`,
      async () => {
    setSaving(true);
    try {
      if (selisih > 0) {
        const { error } = await supabase.from("pembelian").insert({
          id: makeUuid(),
          siklus_id: siklusId,
          tanggal: todayIso(),
          supplier: `Koreksi stok: ${alasan}`,
          produk_id: selectedProduk.id,
          jumlah: selisih,
          satuan: selectedProduk.satuan_default,
          harga_satuan: 0,
          jumlah_kemasan: selisih,
          isi_per_kemasan: 1,
          satuan_isi: selectedProduk.satuan_default,
          harga_per_kemasan: 0,
          harga_per_satuan_dasar: 0,
          total_isi: selisih,
          ongkir: 0,
          sumber_dana: "aset",
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.from("aplikasi").insert({
          id: makeUuid(),
          siklus_id: siklusId,
          tanggal: todayIso(),
          jenis: "semprot",
          produk_id: selectedProduk.id,
          jumlah_habis: Math.abs(selisih),
          cuaca: "cerah",
          catatan: `Koreksi stok: ${alasan}`,
        });
        if (error) throw error;
      }
      setKoreksiJumlah("");
      setKoreksiAlasan("");
      setMode(null);
      await muatData();
    } catch (e) {
      setKoreksiError(getErrMsg(e, "Gagal menyimpan koreksi stok."));
    } finally {
      setSaving(false);
    }
      },
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={warna.primary} />
        <Text style={styles.muted}>Memuat data operasional...</Text>
      </View>
    );
  }

  if (!siklusId) {
    return (
      <View style={styles.card}>
        <Text style={styles.value}>{masalahMuat.length ? "Siklus gagal dimuat" : "Belum ada siklus aktif."}</Text>
        {masalahMuat.length ? <>
          {masalahMuat.map((p, i) => <Text key={i} style={styles.muted}>{p}</Text>)}
          <TouchableOpacity style={styles.primaryBtn} onPress={() => void muatData()}>
            <Text style={styles.primaryBtnText}>Muat ulang data</Text>
          </TouchableOpacity>
        </> : <Text style={styles.muted}>Buka tab Modal untuk membuat siklus awal terlebih dahulu.</Text>}
      </View>
    );
  }

  const totalBeliPreview = (() => {
    const j = Number(beliJumlah.replace(",", "."));
    const h = Number(beliHargaStr.replace(/\D/g, "") || "0");
    const o = Number(beliOngkirStr.replace(/\D/g, "") || "0");
    return Number.isFinite(j) && j > 0 ? hitungTotalPembelian(j, h, o) : 0;
  })();

  const omzetPreview = (() => {
    const totalMulti = petikGrades.reduce((sum, r) => {
      const kg = Number(r.kgStr.replace(",", ".") || "0");
      const h = Number(r.hargaStr.replace(/\D/g, "") || "0");
      return sum + (Number.isFinite(kg) && kg > 0 ? hitungOmzetPetikan(kg, h) : 0);
    }, 0);
    if (totalMulti > 0) return totalMulti;
    const kg = Number(petikKg.replace(",", "."));
    const h = Number(petikHargaStr.replace(/\D/g, "") || "0");
    return Number.isFinite(kg) && kg > 0 ? hitungOmzetPetikan(kg, h) : 0;
  })();

  function bukaDenganCekPetak(aksi: () => void) {
    if (masalahMuat.some((p) => p.startsWith("Petak/lahan:") || p.startsWith("Data operasional:"))) return;
    if (petakList.length === 0) {
      Alert.alert(
        "Belum ada lahan/petak",
        "Tambahkan lahan/petak terlebih dahulu di menu Lainnya → Petak / Lahan.",
      );
      return;
    }
    if (!appPetakId && petakList[0]) {
      setAppPetakId(petakList[0].id);
      setAppPetakIds([petakList[0].id]);
    }
    aksi();
  }

  return (
    <View style={styles.stack}>
      {masalahMuat.length > 0 ? (
        <View style={[styles.card, { borderColor: warna.oranyeTua, backgroundColor: warna.oranyePucat }]}>
          <Text style={styles.value}>Sebagian data gagal dimuat</Text>
          {masalahMuat.map((pesan, i) => <Text key={i} style={styles.muted}>{pesan}</Text>)}
          <TouchableOpacity style={styles.primaryBtn} onPress={() => void muatData()}>
            <Text style={styles.primaryBtnText}>Muat ulang data</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {/* Indikator siklus aktif */}
      {siklusNama && (
        <View style={styles.card}>
          <Text style={styles.label}>Siklus Aktif</Text>
          <Text style={styles.value}>{siklusNama}</Text>
          {hst !== null && <Text style={styles.muted}>{formatHst(hst)}</Text>}
        </View>
      )}

      {/* Sub-tab utama: Input (menu) / Stok / Petikan / Aktivitas */}
      <View style={styles.chipRow}>
        {(
          [
            { key: "input", label: "＋ Catat" },
            { key: "stok", label: `Stok & Obat (${produkList.length})` },
            { key: "petikan", label: `Petikan (${petikanList.length})` },
            { key: "aktivitas", label: `Aktivitas (${aplikasiList.length})` },
          ] as const
        ).map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.chip, tabDaftar === t.key && styles.chipActive]}
            onPress={() => setTabDaftar(t.key)}
          >
            <Text style={[styles.chipText, tabDaftar === t.key && styles.chipTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {petakList.length === 0 && !masalahMuat.some((p) => p.startsWith("Petak/lahan:") || p.startsWith("Data operasional:")) ? (
        <View style={[styles.card, { borderColor: warna.oranyeTua, backgroundColor: warna.oranyePucat }]}>
          <Text style={[styles.muted, { color: warna.oranyeTua, fontWeight: "700", marginTop: 0 }]}>
            Belum ada petak/lahan. Hanya Beli Produk yang aktif.
          </Text>
          {onBukaPetak ? (
            <TouchableOpacity
              style={[styles.primaryBtn, { marginTop: 10, minHeight: 44 }]}
              onPress={onBukaPetak}
            >
              <Text style={styles.primaryBtnText}>+ Tambah Petak / Lahan</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
      {tabDaftar === "input" && (
        <>
      <Text style={styles.sectionTitle}>Menu Catat Cepat</Text>
      <Text style={styles.muted}>
        Angka merah = hari melewati jadwal aplikasi (untuk Beli: jumlah produk stok menipis).
      </Text>
      <View style={styles.grid}>
        {([
          { label: "Catat Semprot", jenis: "semprot", warna: warna.hijau },
          { label: "Catat Kocor / Fertigasi", jenis: "kocor", warna: warna.teal_00695C },
          { label: "Catat Tabur", jenis: "penaburan", warna: warna.cokelat_795548 },
        ] as const).map((a) => (
          <TouchableOpacity
            key={a.jenis}
            style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: a.warna, backgroundColor: warna.hijauPucat }]}
            onPress={() => bukaDenganCekPetak(() => { setJenisAplikasi(a.jenis); setMode("aplikasi"); })}
          >
            <Text style={[styles.menuCardText, { color: a.warna }]}>{a.label}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.hijau, backgroundColor: warna.hijauPucat }]}
          onPress={() =>
            bukaDenganCekPetak(() => {
              setMode("pilih_aplikasi");
            })
          }
        >
          <Text style={[styles.menuCardText, { color: warna.hijauTua }]}>Catat Pemupukan</Text>
          <Text style={[styles.muted, { fontSize: 11, marginTop: 2 }]}>
            Dasar · Susulan · Daun · Tabur · Kocor · Semprot
          </Text>
          {(
            [
              ["Semprot", badgeMenu.semprot],
              ["Kocor", badgeMenu.kocor],
              ["Pupuk", badgeMenu.pupuk],
            ] as const
          )
            .filter(([, v]) => (v ?? 0) > 0)
            .map(([label, v]) => (
              <Text key={label} style={{ color: warna.merah, fontSize: 11, fontWeight: "700", marginTop: 2 }}>
                ⚠ {label} lewat {v} hari
              </Text>
            ))}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.biru, backgroundColor: warna.biruMuda }]}
          onPress={() => {
            if (produkList[0]) setBeliProdukId(produkList[0].id);
            setMode("beli");
          }}
        >
          <Text style={[styles.menuCardText, { color: warna.biru_0D47A1 }]}>Beli Produk</Text>
          {badgeMenu.beli ? (
            <View style={styles.badgeKetinggalan}>
              <Text style={styles.badgeKetinggalanText}>{badgeMenu.beli}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.biruAbu_455A64, backgroundColor: warna.biruAbu_ECEFF1 }]}
          onPress={bukaRiwayatBeli}
        >
          <Text style={[styles.menuCardText, { color: warna.biruAbu_37474F }]}>Riwayat Beli</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.cokelat_6D4C41, backgroundColor: warna.cokelat_EFEBE9 }]}
          onPress={() => setMode("kelola_toko")}
        >
          <Text style={[styles.menuCardText, { color: warna.cokelat_4E342E }]}>Toko</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.oranyeTua, backgroundColor: warna.oranyePucat }]}
          onPress={() =>
            bukaDenganCekPetak(() => {
              setPetikNomor(String(petikanList.length + 1));
              setMode("petik");
            })
          }
        >
          <Text style={[styles.menuCardText, { color: warna.oranye_BF360C }]}>Petik / Panen</Text>
          {badgeMenu.petik ? (
            <View style={styles.badgeKetinggalan}>
              <Text style={styles.badgeKetinggalanText}>{badgeMenu.petik}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.ungu, backgroundColor: warna.ungu_F3E5F5 }]}
          onPress={() => bukaDenganCekPetak(() => setMode("pengamatan"))}
        >
          <Text style={[styles.menuCardText, { color: warna.ungu_4A148C }]}>Pengamatan</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: warna.merah_B71C1C, backgroundColor: warna.merahMuda }]}
          onPress={() => bukaDenganCekPetak(() => setMode("pengeluaran"))}
        >
          <Text style={[styles.menuCardText, { color: warna.merah_B71C1C }]}>Pengeluaran Ops</Text>
        </TouchableOpacity>
        {(
          [
            { key: "penyiraman", label: "Penyiraman", desc: "Irama air & volume", warna: warna.langit_0277BD },
            { key: "pemangkasan", label: "Pemangkasan", desc: "Pangkas / jarang", warna: warna.ungu },
            { key: "penyiangan", label: "Penyiangan", desc: "Cabut rumput", warna: warna.lime_558B2F },
            { key: "penanaman", label: "Penanaman", desc: "Bibit & varietas", warna: warna.cokelat },
            { key: "pembersihan", label: "Pembersihan", desc: "Herbisida pra-tanam", warna: warna.cokelat_5D4037 },
            { key: "pascapanen", label: "Pascapanen", desc: "Sortir & packing", warna: warna.teal_00695C },
          ] as const
        ).map((a) => (
          <TouchableOpacity
            key={a.key}
            style={[styles.menuCard, { borderLeftWidth: 5, borderLeftColor: a.warna, backgroundColor: warna.abu_FAFAFA }]}
            onPress={() =>
              bukaDenganCekPetak(() => {
                setJenisAktivitasLahan(a.key);
                setMode("aktivitas_lahan");
              })
            }
          >
            <Text style={[styles.menuCardText, { color: a.warna, fontSize: 14 }]}>{a.label}</Text>
            <Text style={[styles.muted, { fontSize: 11, marginTop: 2 }]}>{a.desc}</Text>
            {badgeMenu[a.key] ? (
              <View style={styles.badgeKetinggalan}>
                <Text style={styles.badgeKetinggalanText}>{badgeMenu[a.key]}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        ))}
      </View>
        </>
      )}

      {tabDaftar === "stok" && (
        <>
      <Text style={styles.sectionTitle}>Persediaan & Aset ({produkList.length})</Text>
      <View style={styles.chipRow}>
        {(["semua", "persediaan", "aset"] as const).map((kelompok) => (
          <TouchableOpacity
            key={kelompok}
            style={[styles.chip, filterKelompokBarang === kelompok && styles.chipActive]}
            onPress={() => setFilterKelompokBarang(kelompok)}
          >
            <Text style={[styles.chipText, filterKelompokBarang === kelompok && styles.chipTextActive]}>
              {kelompok === "semua" ? "Semua" : kelompok === "aset" ? "Aset" : "Persediaan"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {produkList.length > 3 ? (
        <TextInput
          style={styles.input}
          value={cariProduk}
          onChangeText={setCariProduk}
          placeholder="Cari nama produk..."
        />
      ) : null}
      {produkList.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Belum ada produk. Catat lewat Beli Produk.</Text>
        </View>
      ) : (
        produkList
          .filter((p) => p.nama.toLowerCase().includes(cariProduk.trim().toLowerCase()))
          .filter((p) => filterKelompokBarang === "semua" || (p.kelompok_barang ?? "persediaan") === filterKelompokBarang)
          .map((p) => (
          <TouchableOpacity
            key={p.id}
            style={styles.card}
            onPress={() => {
              setSelectedProduk(p);
              setEditProdNama(p.nama);
              setEditProdMerek(p.merek ?? "");
              setEditProdSatuan(p.satuan_default);
              setEditProdStokMin(p.stok_min != null ? String(p.stok_min) : "");
              setEditProdJenis(p.jenis);
              setEditProdUnsur(p.unsur_hara ?? "");
              setEditProdBahan(p.bahan_aktif ?? "");
              setKoreksiJumlah("");
              setKoreksiAlasan("");
              setKoreksiError(null);
              setMode("produk_detail");
              muatProdRiwayat(p.id);
            }}
          >
            <Text style={styles.value}>{p.nama}</Text>
            <Text style={styles.muted}>
              {p.kelompok_barang === "aset" ? "Aset" : "Persediaan"} · Sisa: {stokMap[p.id] ?? 0} {p.satuan_default} ({p.jenis})
              {p.stok_min != null ? ` · Batas min: ${p.stok_min}` : ""}
            </Text>
            {p.stok_min != null && (stokMap[p.id] ?? 0) <= Number(p.stok_min) ? (
              <Text style={{ color: warna.merah, fontWeight: "700", fontSize: 12, marginTop: 4 }}>
                ⚠️ Stok Menipis (segera beli ulang)
              </Text>
            ) : null}
            <Text style={[styles.muted, { color: warna.hijauTua, fontWeight: "600", marginTop: 6 }]}>
              Buka riwayat pembelian, detail produk & koreksi stok →
            </Text>
          </TouchableOpacity>
          ))
      )}
        </>
      )}

      {tabDaftar === "petikan" && (
        <>
      {piutangList.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Piutang Belum Lunas ({piutangList.length})</Text>
          {piutangList.map((piu) => {
            const sisa = piu.jumlah - piu.terbayar;
            const terlambat = !!piu.jatuh_tempo && piu.jatuh_tempo < todayIso();
            return (
              <View key={piu.id} style={styles.card}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={styles.value}>{piu.pembeli}</Text>
                  {terlambat ? (
                    <View style={{ backgroundColor: warna.merahMuda, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                      <Text style={{ color: warna.merah, fontSize: 11, fontWeight: "700" }}>TERLAMBAT</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.muted}>
                  Tagihan {formatRupiah(piu.jumlah)}
                  {piu.terbayar > 0 ? ` · Terbayar ${formatRupiah(piu.terbayar)}` : ""} · Sisa {formatRupiah(sisa)}
                </Text>
                {piu.jatuh_tempo ? (
                  <Text style={[styles.muted, terlambat && { color: warna.merah, fontWeight: "600" }]}>
                    Jatuh tempo: {piu.jatuh_tempo}
                  </Text>
                ) : null}
                <TouchableOpacity
                  style={[styles.secondaryBtn, { marginTop: 8 }]}
                  onPress={() => bukaBayarPiutang(piu)}
                >
                  <Text style={styles.secondaryBtnText}>Terima Pembayaran</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </>
      )}

      <Text style={styles.sectionTitle}>Petikan Terakhir ({petikanList.length})</Text>
      {petikanList.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Belum ada petikan tercatat.</Text>
        </View>
      ) : (
        petikanList.map((pt, idx) => (
          <View key={pt.id} style={styles.card}>
            <Text style={styles.value}>
              Petikan #{petikanList.length - idx} · {pt.kg} kg
            </Text>
            <Text style={styles.muted}>
              {formatTanggalNota(pt.tanggal, true)} · Omzet {formatRupiah(Number(pt.omzet))}
              {pt.pembeli ? ` · ${pt.pembeli}` : ""}
            </Text>
            <Text style={styles.muted}>Biaya langsung tercatat {formatRupiah(biayaPerPetikan[pt.id] ?? 0)} · produk pemeliharaan dihitung saat dipakai (FIFO)</Text>
            <Text
              style={{
                fontSize: 11,
                fontWeight: "700",
                marginTop: 2,
                color: pt.periode_id ? warna.hijauTua : warna.oranyeTua,
              }}
            >
              {pt.periode_id ? "✓ Sudah direkap" : "◷ Belum direkap"}
            </Text>
          </View>
        ))
      )}
        </>
      )}

      {tabDaftar === "aktivitas" && (
        <>
      <Text style={styles.sectionTitle}>Riwayat Aktivitas Lapangan ({aplikasiList.length})</Text>
      <View style={styles.chipRow}>
        {(
          [
            { key: "semua", label: "Semua" },
            { key: "semprot", label: "Semprot" },
            { key: "kocor", label: "Kocor" },
            { key: "pupuk", label: "Pupuk" },
          ] as const
        ).map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[styles.chip, filterJenisApp === f.key && styles.chipActive]}
            onPress={() => setFilterJenisApp(f.key)}
          >
            <Text style={[styles.chipText, filterJenisApp === f.key && styles.chipTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {(() => {
        const listFiltered = aplikasiList.filter((ap) => {
          if (filterJenisApp === "semua") return true;
          if (filterJenisApp === "pupuk") return ap.jenis.startsWith("pupuk");
          return ap.jenis === filterJenisApp;
        });
        if (listFiltered.length === 0) {
          return (
            <View style={styles.card}>
              <Text style={styles.muted}>Tidak ada aktivitas pada filter ini.</Text>
            </View>
          );
        }
        return listFiltered.map((ap) => {
          const prod = produkList.find((p) => p.id === ap.produk_id);
          return (
            <View key={ap.id} style={styles.card}>
              <Text style={styles.value}>
                {ap.jenis.replace("_", " ")} · {prod?.nama ?? "Produk"} ({ap.jumlah_habis}{" "}
                {prod?.satuan_default ?? ""})
              </Text>
              <Text style={styles.muted}>
                {formatTanggalNota(ap.tanggal, true)} · Cuaca: {ap.cuaca ?? "-"}
              </Text>
              {ap.catatan ? <Text style={styles.muted}>{ap.catatan}</Text> : null}
            </View>
          );
        });
      })()}
        </>
      )}

      {/* Modal Beli */}
      {/* Modal Beli Baru (FormBeliModal — bertahap, isi kemasan wajib, ongkir proporsional) */}
      <FormBeliModal
        visible={mode === "beli"}
        siklusId={siklusId ?? ""}
        hst={hst}
        produkList={produkList}
        tokoList={tokoList}
        akunList={akunList}
        onClose={() => setMode(null)}
        onSaved={muatData}
      />

      {/* Modal Beli Lama (dinonaktifkan, diganti FormBeliModal di atas) */}
      <Modal visible={false} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Catat Pembelian</Text>
            {hst !== null ? <Text style={styles.hstBadge}>{formatHst(hst)}</Text> : null}
            <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll} nestedScrollEnabled>
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Produk</Text>
              <TouchableOpacity onPress={() => setShowTambahProduk((v) => !v)}>
                <Text style={styles.linkText}>
                  {showTambahProduk ? "Batal tambah produk" : "+ Produk baru"}
                </Text>
              </TouchableOpacity>
            </View>

            {showTambahProduk ? (
              <View style={styles.subBox}>
                <TextInput
                  style={styles.input}
                  value={produkBaruNama}
                  onChangeText={setProdukBaruNama}
                  placeholder="Nama produk (mis. Abacel)"
                />
                <Text style={styles.label}>Satuan</Text>
                <View style={styles.chipRow}>
                  {PILIHAN_SATUAN.map((sat) => (
                    <TouchableOpacity
                      key={sat}
                      style={[styles.chip, produkBaruSatuan === sat && styles.chipActive]}
                      onPress={() => setProdukBaruSatuan(sat)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          produkBaruSatuan === sat && styles.chipTextActive,
                        ]}
                      >
                        {sat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={styles.chipRow}>
                  {(["semprot", "kocor", "pupuk", "lain"] as const).map((j) => (
                    <TouchableOpacity
                      key={j}
                      style={[styles.chip, produkBaruJenis === j && styles.chipActive]}
                      onPress={() => setProdukBaruJenis(j)}
                    >
                      <Text style={[styles.chipText, produkBaruJenis === j && styles.chipTextActive]}>
                        {j}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TouchableOpacity style={styles.secondaryBtn} onPress={simpanProdukBaru}>
                  <Text style={styles.secondaryBtnText}>Simpan Produk Baru</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 110 }} nestedScrollEnabled>
                <View style={styles.chipRow}>
                  {produkList.map((p) => (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.chip, beliProdukId === p.id && styles.chipActive]}
                      onPress={() => setBeliProdukId(p.id)}
                    >
                      <Text style={[styles.chipText, beliProdukId === p.id && styles.chipTextActive]}>
                        {p.nama}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            )}

            <Text style={styles.label}>Jumlah Kemasan</Text>
            <TextInput
              style={styles.input}
              value={beliJumlah}
              onChangeText={setBeliJumlah}
              placeholder="Contoh: 2"
              keyboardType="numeric"
            />
            <Text style={styles.label}>Isi per Kemasan (ml / gr / pcs)</Text>
            <TextInput
              style={styles.input}
              value={beliIsiKemasan}
              onChangeText={setBeliIsiKemasan}
              placeholder="Contoh: 500 (untuk 500 ml)"
              keyboardType="numeric"
            />
            <Text style={styles.label}>Harga per Kemasan (Rp)</Text>
            <TextInput
              style={styles.input}
              value={beliHargaStr}
              onChangeText={(t) => setBeliHargaStr(formatInputRibuan(t))}
              placeholder="Contoh: 45.000"
              keyboardType="numeric"
            />
            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 8 }]}
              onPress={tambahItemKeNota}
            >
              <Text style={styles.secondaryBtnText}>+ Tambah Produk ke Nota</Text>
            </TouchableOpacity>
            {notaItems.length > 0 && (
              <View style={[styles.subBox, { marginTop: 8 }]}>
                <Text style={styles.label}>Daftar Produk di Nota ({notaItems.length}):</Text>
                {(() => {
                  const ongkirNum = Number(beliOngkirStr.replace(/\D/g, "") || "0");
                  const ringkas = hitungNotaPembelianProporsional(notaItems, ongkirNum);
                  return notaItems.map((it, idx) => {
                    const h = ringkas.items[idx];
                    return (
                      <View
                        key={`${it.produkId}-${idx}`}
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginTop: 4,
                        }}
                      >
                        <Text style={[styles.muted, { flex: 1 }]}>
                          {it.produkNama}: {it.jumlahKemasan}x{it.isiPerKemasan} {it.satuan} ·{" "}
                          {formatRupiah(h.total)} (ongkir {formatRupiah(h.ongkirProporsional)}) ·{" "}
                          {formatRupiah(h.biayaPerIsi)}/{it.satuan}
                        </Text>
                        <TouchableOpacity
                          onPress={() =>
                            setNotaItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <Text style={{ color: warna.merah, fontWeight: "700", marginLeft: 8 }}>
                            Hapus
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  });
                })()}
              </View>
            )}
            <Text style={styles.label}>Ongkir Nota (Rp, dibagi proporsional)</Text>
            <TextInput
              style={styles.input}
              value={beliOngkirStr}
              onChangeText={(t) => setBeliOngkirStr(formatInputRibuan(t))}
              placeholder="0"
              keyboardType="numeric"
            />
            <Text style={styles.label}>Pembayaran (bisa lebih dari satu sumber)</Text>
            {beliParts.map((part, idx) => {
              const kandidat = akunUntukMetode(part.metode);
              return (
                <View key={idx} style={styles.subBox}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={styles.label}>Bagian {idx + 1}</Text>
                    {beliParts.length > 1 ? (
                      <TouchableOpacity
                        onPress={() => setBeliParts((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Text style={{ color: warna.merah, fontWeight: "700" }}>Hapus</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <TextInput
                    style={styles.input}
                    value={part.jumlahStr}
                    onChangeText={(t) =>
                      setBeliParts((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, jumlahStr: formatInputRibuan(t) } : p)),
                      )
                    }
                    placeholder="Nominal dibayar (Rp)"
                    keyboardType="numeric"
                  />
                  <View style={styles.chipRow}>
                    {(
                      [
                        { key: "kas", label: "Kas" },
                        { key: "cadangan", label: "Cadangan" },
                        { key: "hutang", label: "Belum Dibayar (Hutang)" },
                      ] as const
                    ).map((s) => (
                      <TouchableOpacity
                        key={s.key}
                        style={[styles.chip, part.sumber === s.key && styles.chipActive]}
                        onPress={() =>
                          setBeliParts((prev) =>
                            prev.map((p, i) =>
                              i === idx
                                ? {
                                    ...p,
                                    sumber: s.key,
                                    akunId: s.key === "kas" ? p.akunId ?? akunDefault(p.metode) : null,
                                  }
                                : p,
                            ),
                          )
                        }
                      >
                        <Text style={[styles.chipText, part.sumber === s.key && styles.chipTextActive]}>
                          {s.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {part.sumber === "cadangan" ? renderAkunCadangan() : null}
                  {part.sumber === "kas" ? (
                    <>
                      <View style={styles.chipRow}>
                        {(["tunai", "transfer"] as const).filter((m) => akunUntukMetode(m).length > 0).map((m) => (
                          <TouchableOpacity
                            key={m}
                            style={[styles.chip, part.metode === m && styles.chipActive]}
                            onPress={() =>
                              setBeliParts((prev) =>
                                prev.map((p, i) =>
                                  i === idx
                                    ? {
                                        ...p,
                                        metode: m,
                                        akunId: p.akunId ?? akunDefault(m),
                                      }
                                    : p,
                                ),
                              )
                            }
                          >
                            <Text style={[styles.chipText, part.metode === m && styles.chipTextActive]}>
                              {m === "transfer" ? "Transfer" : "Tunai"}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      {kandidat.length > 0 ? (
                        <View style={styles.chipRow}>
                          {kandidat.map((a) => (
                            <TouchableOpacity
                              key={a.id}
                              style={[styles.chip, part.akunId === a.id && styles.chipActive]}
                              onPress={() =>
                                setBeliParts((prev) =>
                                  prev.map((p, i) => (i === idx ? { ...p, akunId: a.id } : p)),
                                )
                              }
                            >
                              <Text style={[styles.chipText, part.akunId === a.id && styles.chipTextActive]}>
                                {a.nama}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      ) : (
                        <>
                          <Text style={styles.muted}>
                            {part.metode === "tunai"
                              ? "Belum ada akun Kas Tunai — kas pengelola tetap bisa dipakai tanpa rekening."
                              : "Belum ada rekening Bank/E-Wallet terdaftar."}
                          </Text>
                          {onBukaAkunDana ? (
                            <TouchableOpacity
                              style={[styles.secondaryBtn, { marginTop: 6 }]}
                              onPress={onBukaAkunDana}
                            >
                              <Text style={styles.secondaryBtnText}>＋ Tambah Akun Dana</Text>
                            </TouchableOpacity>
                          ) : null}
                        </>
                      )}
                    </>
                  ) : (
                    <Text style={styles.muted}>
                      {part.sumber === "hutang"
                        ? "Dicatat sebagai hutang; saldo belum berkurang."
                        : "Dipotong langsung dari saldo cadangan dana."}
                    </Text>
                  )}
                </View>
              );
            })}
            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 8 }]}
              onPress={() =>
                setBeliParts((prev) => [
                  ...prev,
                  { jumlahStr: "", sumber: "kas", metode: "tunai", akunId: akunDefault("tunai") },
                ])
              }
            >
              <Text style={styles.secondaryBtnText}>＋ Tambah Bagian Pembayaran</Text>
            </TouchableOpacity>
            <Text style={styles.label}>Toko pembelian (dipakai semua item nota)</Text>
            <View style={styles.chipRow}>
              <TouchableOpacity style={[styles.chip, !beliTokoId && styles.chipActive]} onPress={() => setBeliTokoId(null)}>
                <Text style={[styles.chipText, !beliTokoId && styles.chipTextActive]}>Umum</Text>
              </TouchableOpacity>
              {tokoList.map((t) => (
                <TouchableOpacity key={t.id} style={[styles.chip, beliTokoId === t.id && styles.chipActive]} onPress={() => { setBeliTokoId(t.id); setSupplier(t.nama); }}>
                  <Text style={[styles.chipText, beliTokoId === t.id && styles.chipTextActive]}>{t.nama}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={styles.chip} onPress={() => setMode("kelola_toko")}>
                <Text style={styles.chipText}>+ Toko baru</Text>
              </TouchableOpacity>
            </View>
            {akunList.length > 0 ? (
              <View style={styles.chipRow}>
                <TouchableOpacity style={[styles.chip, riwayatAkunId === "" && styles.chipActive]} onPress={() => setRiwayatAkunId("")}>
                  <Text style={[styles.chipText, riwayatAkunId === "" && styles.chipTextActive]}>Semua Akun</Text>
                </TouchableOpacity>
                {akunList.map((a) => (
                  <TouchableOpacity key={a.id} style={[styles.chip, riwayatAkunId === a.id && styles.chipActive]} onPress={() => setRiwayatAkunId(a.id)}>
                    <Text style={[styles.chipText, riwayatAkunId === a.id && styles.chipTextActive]}>{a.nama}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
            <View style={styles.chipRow}>
              {(["", "kas", "cadangan", "hutang", "pengelola", "pribadi"] as const).map((sumber) => (
                <TouchableOpacity
                  key={sumber || "semua-sumber"}
                  style={[styles.chip, riwayatSumberDana === sumber && styles.chipActive]}
                  onPress={() => setRiwayatSumberDana(sumber)}
                >
                  <Text style={[styles.chipText, riwayatSumberDana === sumber && styles.chipTextActive]}>
                    {sumber ? (sumber === "kas" ? "Kas/Investor" : sumber === "hutang" ? "Hutang" : sumber === "pengelola" ? "Pengelola" : sumber === "pribadi" ? "Pribadi" : "Cadangan") : "Semua Dana"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Nama toko lama / catatan (opsional)</Text>
            <TextInput
              style={styles.input}
              value={supplier}
              onChangeText={setSupplier}
              placeholder="Nama toko"
            />
            <Text style={styles.muted}>Total otomatis: {formatRupiah(totalBeliPreview)}</Text>
            </ScrollView>
            <View style={styles.rowBtns}>
              <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={() => setMode(null)}>
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={() => {
                  const ongkir = Number(beliOngkirStr.replace(/\D/g, "") || "0");
                  const jmlItem = notaItems.length > 0 ? notaItems.length : 1;
                  setDoubleCheck({
                    judul: "Konfirmasi Nota Pembelian",
                    baris: [
                      `Toko: ${tokoList.find((t) => t.id === beliTokoId)?.nama ?? (supplier.trim() || "Umum")}`,
                      `Jumlah Item: ${jmlItem} produk`,
                      `Produk: ${notaItems.length > 0
                        ? notaItems.map((it) => `${it.produkNama} ${it.jumlahKemasan}×${it.isiPerKemasan} ${it.satuan}`).join(", ")
                        : `${produkList.find((p) => p.id === beliProdukId)?.nama ?? "-"} ${beliJumlah || "0"} kemasan`}`,
                      hst !== null ? `HST: ${formatHst(hst)}` : "HST: -",
                      `Ongkir Nota: ${formatRupiah(ongkir)} (dibagi proporsional)`,
                      `Pembayaran: ${beliParts
                        .map(
                          (p) => {
                            const status =
                              p.sumber === "hutang"
                                ? "Belum Dibayar (Hutang)"
                                : p.sumber === "cadangan"
                                  ? "Cadangan"
                                  : `Kas (${p.metode === "transfer" ? "Transfer" : "Tunai"})`;
                            return `${formatRupiah(Number(p.jumlahStr.replace(/\D/g, "") || "0"))} ${status}`;
                          },
                        )
                        .join(" + ")}`,
                    ],
                    onConfirm: simpanPembelian,
                  });
                }}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Aplikasi Baru (FormAktivitasModal — 4 collapsible vertikal) */}
      <FormAktivitasModal
        visible={mode === "aplikasi"}
        siklusId={siklusId ?? ""}
        jenis={jenisAplikasi}
        hst={hst}
        tanggalMulai={tanggalTanam}
        petakList={petakList}
        produkList={produkList}
        stokMap={stokMap}
        riwayatStokBeli={riwayatStokBeli}
        riwayatStokPakai={riwayatStokPakai}
        pekerjaList={pekerjaList}
        akunList={akunList}
        onClose={() => setMode(null)}
        onBukaBeli={() => setMode("beli")}
        onSaved={muatData}
        cuacaTerakhir={cuacaTerakhir}
      />

      <FormAktivitasLahanModal
        akunList={akunList}
        visible={mode === "aktivitas_lahan"}
        siklusId={siklusId ?? ""}
        jenis={jenisAktivitasLahan}
        petakList={petakList}
        pekerjaList={pekerjaList}
        produkList={produkList}
        stokMap={stokMap}
        onClose={() => setMode(null)}
        onSaved={muatData}
        cuacaTerakhir={cuacaTerakhir}
        tanggalMulai={tanggalTanam}
        hst={hst}
      />

      {/* Pilih jenis aplikasi: pupuk dasar/susulan/daun, kocor/fertigasi, semprot */}
      <Modal visible={mode === "pilih_aplikasi"} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: "90%" }]}>
            <Text style={styles.sectionTitle}>Pilih Jenis Aplikasi</Text>
            <Text style={styles.muted}>
              Pupuk ke tanah/akar, kocor fertigasi, atau semprot ke tajuk.
            </Text>
            <ScrollView style={{ flexGrow: 0 }} nestedScrollEnabled>
            {(
              [
                { key: "pupuk_dasar", label: "Pupuk Dasar", desc: "Pupuk dasar saat tanam (NPK, ZA, kandang)", warna: warna.lime_33691E },
                { key: "pupuk_susulan", label: "Pupuk Susulan", desc: "Pupuk susulan berkala (NPK, KNO3, urea)", warna: warna.lime_558B2F },
                { key: "pupuk_daun", label: "Pupuk Daun", desc: "Pupuk foliar disemprot ke daun", warna: warna.lime_7CB342 },
                { key: "penaburan", label: "Penaburan / Tabur", desc: "Tabur ke tanah: dolomit, kapur, ZA", warna: warna.cokelat_A1887F },
                { key: "kocor", label: "Kocor / Fertigasi", desc: "Kocor larut ke akar / fertigasi (pupuk atau obat)", warna: warna.teal_00695C },
                { key: "semprot", label: "Semprot", desc: "Semprot pestisida / fungisida / nutrisi ke tajuk", warna: warna.hijau },
              ] as const
            ).map((o) => (
              <TouchableOpacity
                key={o.key}
                style={[styles.card, { borderLeftWidth: 5, borderLeftColor: o.warna }]}
                onPress={() => {
                  setJenisAplikasi(o.key);
                  setMode("aplikasi");
                }}
              >
                <Text style={[styles.value, { color: o.warna }]}>{o.label}</Text>
                <Text style={styles.muted}>{o.desc}</Text>
              </TouchableOpacity>
            ))}
            </ScrollView>
            <View style={styles.rowBtns}>
              <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={() => setMode(null)}>
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Aplikasi Lama (dinonaktifkan, diganti FormAktivitasModal di atas) */}
      <Modal visible={false} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Catat Aktivitas ({jenisAplikasi})</Text>
            {hst !== null ? <Text style={styles.hstBadge}>{formatHst(hst)}</Text> : null}
            <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll} nestedScrollEnabled>
            <TouchableOpacity
              onPress={() => setAppBagianProduk((v) => !v)}
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                paddingVertical: 10,
                paddingHorizontal: 12,
                borderRadius: 8,
                backgroundColor: warna.hijauPucat,
                borderWidth: 1,
                borderColor: warna.hijauTerang,
                marginBottom: 8,
              }}
            >
              <Text style={{ fontWeight: "700", color: warna.hijauTua, fontSize: 14 }}>
                1. Lapangan, Petak & Produk
              </Text>
              <Text style={{ fontWeight: "700", color: warna.hijauTua }}>
                {appBagianProduk ? "▲ Tutup" : "▼ Buka"}
              </Text>
            </TouchableOpacity>
            {produkList.length === 0 ? (
              <View style={{ padding: 10, borderRadius: 8, backgroundColor: warna.oranyePucat, borderWidth: 1, borderColor: warna.oranye_FFB74D, marginBottom: 8 }}>
                <Text style={{ fontSize: 13, color: warna.oranyeTua, fontWeight: "600" }}>
                  Belum ada produk. Tambahkan produk dan catat pembeliannya terlebih dahulu.
                </Text>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { marginTop: 6, minHeight: 36, borderColor: warna.biru }]}
                  onPress={() => setMode("beli")}
                >
                  <Text style={[styles.secondaryBtnText, { color: warna.biru, fontSize: 13 }]}>
                    + Tambah Produk / Pembelian
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
            <Text style={styles.label}>Produk (dari stok)</Text>
            {petakList.length > 0 ? (
              <>
                <Text style={styles.label}>Petak / Lahan (wajib)</Text>
                <View style={styles.chipRow}>
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      appPetakIds.length === petakList.length && styles.chipActive,
                    ]}
                    onPress={() => {
                      if (appPetakIds.length === petakList.length) {
                        setAppPetakIds([]);
                        setAppPetakId(null);
                      } else {
                        setAppPetakIds(petakList.map((pt) => pt.id));
                        setAppPetakId(petakList[0]?.id ?? null);
                      }
                    }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        appPetakIds.length === petakList.length && styles.chipTextActive,
                      ]}
                    >
                      Semua Petak
                    </Text>
                  </TouchableOpacity>
                  {petakList.map((pt) => (
                    <TouchableOpacity
                      key={pt.id}
                      style={[styles.chip, appPetakIds.includes(pt.id) && styles.chipActive]}
                      onPress={() => {
                        setAppPetakIds((prev) => {
                          const next = prev.includes(pt.id)
                            ? prev.filter((id) => id !== pt.id)
                            : [...prev, pt.id];
                          setAppPetakId(next[0] ?? null);
                          return next;
                        });
                      }}
                    >
                      <Text style={[styles.chipText, appPetakIds.includes(pt.id) && styles.chipTextActive]}>
                        {pt.nama}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : null}
            {produkList.length > 3 ? (
              <TextInput
                style={styles.input}
                value={cariProduk}
                onChangeText={setCariProduk}
                placeholder="Cari produk..."
              />
            ) : null}
            <ScrollView style={{ maxHeight: 110 }} nestedScrollEnabled>
              <View style={styles.chipRow}>
                {produkList
                  .filter((p) => p.nama.toLowerCase().includes(cariProduk.trim().toLowerCase()))
                  .filter((p) => p.kelompok_barang !== "aset")
                  .map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.chip, appProdukId === p.id && styles.chipActive]}
                    onPress={() => setAppProdukId(p.id)}
                  >
                    <Text style={[styles.chipText, appProdukId === p.id && styles.chipTextActive]}>
                      {p.nama} ({stokMap[p.id] ?? 0} {p.satuan_default})
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            {jenisAplikasi === "semprot" || jenisAplikasi === "kocor" ? (
              <>
                <Text style={styles.label}>
                  Dosis ({produkList.find((p) => p.id === appProdukId)?.satuan_default ?? "ml"}/liter) & Volume air
                </Text>
                <View style={styles.rowBtns}>
                  <TextInput
                    style={[styles.input, styles.flexBtn]}
                    value={appDosis}
                    onChangeText={(val) => {
                      setAppDosis(val);
                      const d = Number(val.replace(",", "."));
                      const v = Number(appVolumeAir.replace(",", "."));
                      if (Number.isFinite(d) && d > 0 && Number.isFinite(v) && v > 0) {
                        setAppJumlahHabis(String(Number((d * v).toFixed(3))));
                      }
                    }}
                    placeholder="Dosis/liter (mis. 2)"
                    keyboardType="numeric"
                  />
                  <TextInput
                    style={[styles.input, styles.flexBtn]}
                    value={appVolumeAir}
                    onChangeText={(val) => {
                      setAppVolumeAir(val);
                      const d = Number(appDosis.replace(",", "."));
                      const v = Number(val.replace(",", "."));
                      if (Number.isFinite(d) && d > 0 && Number.isFinite(v) && v > 0) {
                        setAppJumlahHabis(String(Number((d * v).toFixed(3))));
                      }
                    }}
                    placeholder="Air liter (mis. 16)"
                    keyboardType="numeric"
                  />
                </View>
                <Text style={styles.label}>
                  Total habis dipakai ({produkList.find((p) => p.id === appProdukId)?.satuan_default ?? ""})
                </Text>
                <TextInput
                  style={styles.input}
                  value={appJumlahHabis}
                  onChangeText={setAppJumlahHabis}
                  placeholder="Otomatis: dosis × air"
                  keyboardType="numeric"
                />
              </>
            ) : (
              <>
                <Text style={styles.label}>
                  Jumlah pupuk habis dipakai ({produkList.find((p) => p.id === appProdukId)?.satuan_default ?? ""})
                </Text>
                <TextInput
                  style={styles.input}
                  value={appJumlahHabis}
                  onChangeText={setAppJumlahHabis}
                  placeholder="Contoh: 5"
                  keyboardType="numeric"
                />
              </>
            )}
            {pekerjaList.length > 0 ? (
              <>
                <Text style={styles.label}>Pekerja yang mengerjakan (opsional)</Text>
                <View style={styles.chipRow}>
                  {pekerjaList.map((pk) => (
                    <TouchableOpacity
                      key={pk.id}
                      style={[styles.chip, appPekerjaId === pk.id && styles.chipActive]}
                      onPress={() =>
                        setAppPekerjaId((prev) => (prev === pk.id ? null : pk.id))
                      }
                    >
                      <Text
                        style={[
                          styles.chipText,
                          appPekerjaId === pk.id && styles.chipTextActive,
                        ]}
                      >
                        {pk.nama}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : null}
            <Text style={styles.label}>Cuaca (wajib)</Text>
            <View style={styles.chipRow}>
              {(["cerah", "mendung", "hujan", "angin_kencang"] as const).map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[styles.chip, appCuaca === c && styles.chipActive]}
                  onPress={() => setAppCuaca(c)}
                >
                  <Text style={[styles.chipText, appCuaca === c && styles.chipTextActive]}>
                    {c.replace("_", " ")}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Catatan (opsional)</Text>
            <TextInput
              style={styles.input}
              value={appCatatan}
              onChangeText={setAppCatatan}
              placeholder="Catatan tambahan"
            />
            <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 6 }]} onPress={tambahKeMix}>
              <Text style={styles.secondaryBtnText}>+ Tambah ke Daftar Mix</Text>
            </TouchableOpacity>
            {mixItems.length > 0 ? (
              <View style={styles.subBox}>
                <Text style={styles.label}>Daftar Mix ({mixItems.length} produk):</Text>
                {mixItems.map((m, i) => (
                  <Text key={i} style={styles.muted}>
                    • {m.nama}: {m.jumlahHabis} {m.satuan}
                  </Text>
                ))}
              </View>
            ) : null}
            <Text style={styles.label}>Biaya Tambahan (opsional)</Text>
            <View style={styles.subBox}>
              <TextInput
                style={styles.input}
                value={appBiayaKopiStr}
                onChangeText={(t) => setAppBiayaKopiStr(formatInputRibuan(t))}
                placeholder="Kopi (Rp)"
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={appBiayaRokokStr}
                onChangeText={(t) => setAppBiayaRokokStr(formatInputRibuan(t))}
                placeholder="Rokok (Rp)"
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={appBiayaMakanStr}
                onChangeText={(t) => setAppBiayaMakanStr(formatInputRibuan(t))}
                placeholder="Makan (Rp)"
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={appBiayaBbmStr}
                onChangeText={(t) => setAppBiayaBbmStr(formatInputRibuan(t))}
                placeholder="BBM (Rp)"
                keyboardType="numeric"
              />
              <Text style={styles.label}>Status Pembayaran Biaya Tambahan</Text>
              <View style={styles.chipRow}>
                {([
                  { key: "sudah", label: "Sudah Dibayar" },
                  { key: "belum", label: "Belum Dibayar (Hutang)" },
                ] as const).map((status) => (
                  <TouchableOpacity
                    key={status.key}
                    style={[styles.chip, appBiayaStatusBayar === status.key && styles.chipActive]}
                    onPress={() => setAppBiayaStatusBayar(status.key)}
                  >
                    <Text style={[styles.chipText, appBiayaStatusBayar === status.key && styles.chipTextActive]}>
                      {status.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {appBiayaStatusBayar === "belum" ? (
                <TextInput
                  style={styles.input}
                  value={appBiayaPihak}
                  onChangeText={setAppBiayaPihak}
                  placeholder="Pihak yang ditagih (wajib untuk hutang)"
                />
              ) : null}
              {renderAppSumberPicker()}
            </View>
            {pekerjaList.length > 0 ? (
              <View style={styles.subBox}>
                <Text style={styles.label}>Upah Pekerja Aktivitas (opsional)</Text>
                <View style={styles.chipRow}>
                  {pekerjaList.map((pk) => {
                    const aktif = appUpahPekerjaIds.includes(pk.id);
                    return (
                      <TouchableOpacity
                        key={pk.id}
                        style={[styles.chip, aktif && styles.chipActive]}
                        onPress={() => {
                          setAppUpahPekerjaIds((prev) =>
                            aktif ? prev.filter((x) => x !== pk.id) : [...prev, pk.id],
                          );
                          if (!aktif) {
                            setAppUpahNilai((prev) => ({
                              ...prev,
                              [pk.id]:
                                prev[pk.id] ??
                                formatInputRibuan(String(pk.upah_default ?? "")),
                            }));
                          }
                        }}
                      >
                        <Text style={[styles.chipText, aktif && styles.chipTextActive]}>
                          {pk.nama}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {appUpahPekerjaIds.map((pid) => {
                  const pk = pekerjaList.find((p) => p.id === pid);
                  if (!pk) return null;
                  return (
                    <TextInput
                      key={pid}
                      style={[styles.input, { marginTop: 6 }]}
                      value={appUpahNilai[pid] ?? ""}
                      onChangeText={(t) =>
                        setAppUpahNilai((prev) => ({ ...prev, [pid]: formatInputRibuan(t) }))
                      }
                      placeholder={`Upah ${pk.nama} (Rp)`}
                      keyboardType="numeric"
                    />
                  );
                })}
                {appUpahPekerjaIds.length > 0 ? (
                  <>
                    <Text style={styles.label}>Lama Kerja (hari, boleh desimal)</Text>
                    <TextInput
                      style={styles.input}
                      value={appUpahHariStr}
                      onChangeText={setAppUpahHariStr}
                      placeholder="Contoh: 1 atau 0.5"
                      keyboardType="numeric"
                    />
                    <Text style={styles.label}>Status Pembayaran Upah</Text>
                    <View style={styles.chipRow}>
                      {(
                        [
                          { key: "belum", label: "Belum Dibayar (Hutang)" },
                          { key: "sudah", label: "Sudah Dibayar" },
                        ] as const
                      ).map((st) => (
                        <TouchableOpacity
                          key={st.key}
                          style={[styles.chip, appUpahStatus === st.key && styles.chipActive]}
                          onPress={() => setAppUpahStatus(st.key)}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              appUpahStatus === st.key && styles.chipTextActive,
                            ]}
                          >
                            {st.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                ) : null}
              </View>
            ) : null}
            </ScrollView>
            <View style={styles.rowBtns}>
              <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={() => setMode(null)}>
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={() => {
                  const biayaKopi = Number(appBiayaKopiStr.replace(/\D/g, "") || "0");
                  const biayaRokok = Number(appBiayaRokokStr.replace(/\D/g, "") || "0");
                  const biayaMakan = Number(appBiayaMakanStr.replace(/\D/g, "") || "0");
                  const biayaBbm = Number(appBiayaBbmStr.replace(/\D/g, "") || "0");
                  const totalBiaya = biayaKopi + biayaRokok + biayaMakan + biayaBbm;
                  const upahTerisi = appUpahPekerjaIds
                    .map((pid) => ({
                      nama: pekerjaList.find((p) => p.id === pid)?.nama ?? "?",
                      upah: Number((appUpahNilai[pid] ?? "").replace(/\D/g, "") || "0"),
                    }))
                    .filter((u) => u.upah > 0);
                  const totalUpah = upahTerisi.reduce((s, u) => s + u.upah, 0);
                  setDoubleCheck({
                    judul: `Konfirmasi Aktivitas (${jenisAplikasi})`,
                    baris: [
                      hst !== null ? `HST: ${formatHst(hst)}` : "HST: -",
                      `Petak: ${
                        appPetakIds.length === petakList.length
                          ? "Semua Petak"
                          : (appPetakIds.length > 0
                              ? appPetakIds.map((id) => petakList.find((p) => p.id === id)?.nama).filter(Boolean).join(", ")
                              : petakList.find((p) => p.id === appPetakId)?.nama ?? "-")
                      }`,
                      `Produk & Dosis: ${mixItems.length > 0
                        ? mixItems.map((m) => `${m.nama} ${m.jumlahHabis} ${m.satuan}`).join(", ")
                        : `${produkList.find((p) => p.id === appProdukId)?.nama ?? "-"} · ${appDosis || "0"} ${appSatuanDosis} · Habis ${appJumlahHabis || "0"}`}`,
                      `Cuaca: ${appCuaca}`,
                      `Jumlah Habis: ${appJumlahHabis || "0"}`,
                      `Biaya Tambahan: ${formatRupiah(totalBiaya)}`,
                      `Detail: Kopi ${formatRupiah(biayaKopi)}, Rokok ${formatRupiah(biayaRokok)}, Makan ${formatRupiah(biayaMakan)}, BBM ${formatRupiah(biayaBbm)}`,
                      `Status Biaya Tambahan: ${appBiayaStatusBayar === "belum" ? `Belum Dibayar (Hutang ke ${appBiayaPihak.trim() || "Belum diisi"})` : `Sudah Dibayar (${appSumber === "kas" ? `Kas ${appMetode === "transfer" ? "Transfer" : "Tunai"}` : "Cadangan"})`}`,
                      ...(upahTerisi.length > 0
                        ? [
                            `Upah: ${upahTerisi.map((u) => `${u.nama} ${formatRupiah(u.upah)}`).join(", ")} — Total ${formatRupiah(totalUpah)} (${appUpahHariStr || "1"} hari)`,
                            `Status Upah: ${appUpahStatus === "sudah" ? "Sudah Dibayar" : "Belum Dibayar (Hutang)"}`,
                          ]
                        : []),
                    ],
                    onConfirm: simpanAplikasi,
                  });
                }}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Petik */}
      <Modal visible={mode === "petik"} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Catat Petikan / Panen</Text>
            {hstPetik !== null ? <Text style={styles.hstBadge}>{formatHst(hstPetik)}</Text> : null}
            <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll} nestedScrollEnabled>
            <Text style={styles.label}>Tanggal petik</Text>
            <View style={styles.chipRow}>
              {[
                { key: "hari_ini", label: "Hari ini" },
                { key: "kemarin", label: "Kemarin" },
              ].map((t) => {
                const val =
                  t.key === "hari_ini"
                    ? todayIso()
                    : new Date(Date.now() - 86400000).toISOString().slice(0, 10);
                return (
                  <TouchableOpacity
                    key={t.key}
                    style={[styles.chip, petikTanggal === val && styles.chipActive]}
                    onPress={() => setPetikTanggal(val)}
                  >
                    <Text style={[styles.chipText, petikTanggal === val && styles.chipTextActive]}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={styles.input}
              value={petikTanggal}
              onChangeText={setPetikTanggal}
              placeholder="YYYY-MM-DD"
            />
            <Text style={styles.muted}>{formatTanggalNota(petikTanggal, true)}</Text>
            <Text style={styles.label}>Petak / Lahan (wajib)</Text>
            <View style={styles.chipRow}>
              {petakList.map((pt) => (
                <TouchableOpacity
                  key={pt.id}
                  style={[styles.chip, petikPetakId === pt.id && styles.chipActive]}
                  onPress={() => setPetikPetakId(pt.id)}
                >
                  <Text style={[styles.chipText, petikPetakId === pt.id && styles.chipTextActive]}>
                    {pt.nama}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Nomor Petikan (otomatis, bisa dikoreksi)</Text>
            <TextInput
              style={styles.input}
              value={petikNomor}
              onChangeText={setPetikNomor}
              placeholder="Contoh: 12"
              keyboardType="number-pad"
            />
            <View style={styles.subBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.label}>Multi-Grade sekaligus</Text>
                <TouchableOpacity
                  onPress={() => {
                    setPetikGrades((prev) => {
                      const tersedia = daftarGrade.find((g) => !prev.some((r) => r.grade === g));
                      return [...prev, { grade: tersedia ?? `G${prev.length + 1}`, kgStr: "", hargaStr: "" }];
                    });
                  }}
                >
                  <Text style={styles.linkText}>+ Tambah Grade</Text>
                </TouchableOpacity>
              </View>
              {petikGrades.map((row, idx) => (
                <View key={`${row.grade}-${idx}`} style={[styles.subBox, { backgroundColor: warna.putih }]}>
                  <View style={styles.chipRow}>
                    {daftarGrade.map((g) => (
                      <TouchableOpacity
                        key={g}
                        style={[styles.chip, row.grade === g && styles.chipActive]}
                        onPress={() =>
                          setPetikGrades((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, grade: g } : r)),
                          )
                        }
                      >
                        <Text style={[styles.chipText, row.grade === g && styles.chipTextActive]}>
                          {g}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View style={styles.rowBtns}>
                    <TextInput
                      style={[styles.input, styles.flexBtn]}
                      value={row.kgStr}
                      onChangeText={(t) => {
                        setPetikGrades((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, kgStr: t.replace(",", ".") } : r)),
                        );
                        const total = petikGrades
                          .map((r, i) => Number((i === idx ? t.replace(",", ".") : r.kgStr) || "0"))
                          .reduce((sum, n) => sum + n, 0);
                        setPetikKg(String(Number(total.toFixed(3))));
                      }}
                      placeholder="Berat kg"
                      keyboardType="decimal-pad"
                    />
                    <TextInput
                      style={[styles.input, styles.flexBtn]}
                      value={row.hargaStr}
                      onChangeText={(t) =>
                        setPetikGrades((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, hargaStr: formatInputRibuan(t) } : r)),
                        )
                      }
                      placeholder="Harga/kg"
                      keyboardType="numeric"
                    />
                  </View>
                  {petikGrades.length > 1 ? (
                    <TouchableOpacity onPress={() => setPetikGrades((prev) => prev.filter((_, i) => i !== idx))}>
                      <Text style={{ color: warna.merah, fontWeight: "700", marginTop: 6 }}>Hapus grade</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
              {(() => {
                const totalKg = petikGrades.reduce((sum, r) => sum + Number(r.kgStr.replace(",", ".") || "0"), 0);
                const totalRp = petikGrades.reduce(
                  (sum, r) => {
                    const kgGrade = Number(r.kgStr.replace(",", ".") || "0");
                    return sum + (
                      Number.isFinite(kgGrade) && kgGrade > 0
                        ? hitungOmzetPetikan(kgGrade, Number(r.hargaStr.replace(/\D/g, "") || "0"))
                        : 0
                    );
                  },
                  0,
                );
                return (
                  <Text style={[styles.muted, { color: warna.hijauTua, fontWeight: "700" }]}>
                    Kalkulator: {Number(totalKg.toFixed(3))} kg · Grand Total {formatRupiah(totalRp)}
                  </Text>
                );
              })()}
            </View>
            <Text style={styles.label}>Pembeli (opsional)</Text>
            <TextInput
              style={styles.input}
              value={petikPembeli}
              onChangeText={setPetikPembeli}
              placeholder="Nama pembeli"
            />
            <TouchableOpacity
              style={[styles.chip, petikPiutang && styles.chipActive, { marginTop: 8 }]}
              onPress={() => {
                setPetikPiutang((v) => !v);
                if (petikPiutang) setPetikJatuhTempoHari(null);
              }}
            >
              <Text style={[styles.chipText, petikPiutang && styles.chipTextActive]}>
                {petikPiutang ? "Dibayar nanti (masuk piutang)" : "Dibayar tunai / lunas"}
              </Text>
            </TouchableOpacity>
            {petikPiutang ? (
              <View style={{ marginTop: 8 }}>
                <Text style={styles.label}>Jatuh Tempo Pembayaran</Text>
                <View style={styles.chipRow}>
                  {[
                    { hari: 7, label: "N+7 hari" },
                    { hari: 14, label: "N+14 hari" },
                    { hari: 30, label: "N+30 hari" },
                  ].map((opt) => (
                    <TouchableOpacity
                      key={opt.hari}
                      style={[styles.chip, petikJatuhTempoHari === opt.hari && styles.chipActive]}
                      onPress={() => setPetikJatuhTempoHari(opt.hari)}
                    >
                      <Text style={[styles.chipText, petikJatuhTempoHari === opt.hari && styles.chipTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={[styles.chip, petikJatuhTempoHari === null && styles.chipActive]}
                    onPress={() => setPetikJatuhTempoHari(null)}
                  >
                    <Text style={[styles.chipText, petikJatuhTempoHari === null && styles.chipTextActive]}>
                      Tanpa tempo
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}
            <Text style={styles.muted}>Omzet otomatis: {formatRupiah(omzetPreview)}</Text>
            <Text style={styles.label}>Biaya admin penerimaan (Rp, opsional)</Text>
            <TextInput style={styles.input} value={petikAdminStr} onChangeText={(t) => setPetikAdminStr(formatInputRibuan(t))} keyboardType="numeric" placeholder="0" />
            {Number(petikAdminStr.replace(/\D/g, "") || "0") > 0 && (
              <View>
                <Text style={styles.muted}>Pilih akun yang membayar admin.</Text>
                <View style={styles.chipRow}>{akunList.filter((a) => a.aktif).map((a) => (
                  <TouchableOpacity key={a.id} style={[styles.chip, petikAdminAkun === a.id && styles.chipActive]} onPress={() => setPetikAdminAkun(a.id)}>
                    <Text style={styles.chipText}>{a.nama} ({formatRupiah(a.saldo)})</Text>
                  </TouchableOpacity>
                ))}</View>
              </View>
            )}
            {!petikPiutang && (
              <View style={styles.subBox}>
                <Text style={styles.label}>Penerimaan hasil panen</Text>
                {petikTerimaParts.length === 0 ? (
                  <TouchableOpacity style={styles.chip} onPress={() => setPetikTerimaParts([partBaru(omzetPreview)])}>
                    <Text style={styles.chipText}>Bagi penerimaan ke beberapa akun</Text>
                  </TouchableOpacity>
                ) : (
                  <>
                    {petikTerimaParts.map((p, idx) => (
                      <View key={idx} style={{ marginVertical: 6 }}>
                        <Text style={styles.label}>Bagian {idx + 1}</Text>
                        <TextInput style={styles.input} value={p.jumlahStr} keyboardType="numeric" onChangeText={(t) => setPetikTerimaParts((prev) => prev.map((x, i) => i === idx ? { ...x, jumlahStr: formatInputRibuan(t) } : x))} />
                        <View style={styles.chipRow}>
                          {(["tunai", "transfer"] as const).filter((m) => akunUntukMetode(m).length > 0).map((m) => (
                            <TouchableOpacity key={m} style={[styles.chip, p.metode === m && styles.chipActive]} onPress={() => setPetikTerimaParts((prev) => prev.map((x, i) => i === idx ? { ...x, metode: m, akunId: null } : x))}>
                              <Text style={styles.chipText}>{m === "tunai" ? "Tunai" : "Transfer"}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        <View style={styles.chipRow}>
                          {akunUntukMetode(p.metode).map((a) => (
                            <TouchableOpacity key={a.id} style={[styles.chip, p.akunId === a.id && styles.chipActive]} onPress={() => setPetikTerimaParts((prev) => prev.map((x, i) => i === idx ? { ...x, akunId: a.id } : x))}>
                              <Text style={styles.chipText}>{a.nama}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    ))}
                    <TouchableOpacity style={styles.chip} onPress={() => setPetikTerimaParts((prev) => [...prev, { jumlahStr: "", metode: "tunai", akunId: null }])}><Text style={styles.chipText}>Tambah bagian</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.chip} onPress={() => setPetikTerimaParts([])}><Text style={styles.chipText}>Gunakan satu akun</Text></TouchableOpacity>
                    <Text style={styles.muted}>Sisa menjadi piutang {" "}{formatRupiah(Math.max(0, omzetPreview - petikTerimaParts.reduce((s, p) => s + Number(p.jumlahStr.replace(/\D/g, "") || "0"), 0)))}</Text>
                  </>
                )}
              </View>
            )}
            <View style={[styles.subBox, { marginTop: 8 }]}>
              <Text style={styles.label}>Rincian Biaya Panen (opsional, otomatis potong saldo)</Text>
              <TextInput
                style={styles.input}
                value={petikBiayaPetik}
                onChangeText={(t) => setPetikBiayaPetik(formatInputRibuan(t))}
                placeholder="Biaya petik (Rp)"
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={petikBiayaSortir}
                onChangeText={(t) => setPetikBiayaSortir(formatInputRibuan(t))}
                placeholder="Biaya sortir (Rp)"
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={petikBiayaPikul}
                onChangeText={(t) => setPetikBiayaPikul(formatInputRibuan(t))}
                placeholder="Biaya pikul (Rp)"
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={petikBiayaKirim}
                onChangeText={(t) => setPetikBiayaKirim(formatInputRibuan(t))}
                placeholder="Biaya pengiriman / ongkir (Rp)"
                keyboardType="numeric"
              />
              <Text style={[styles.label, { marginTop: 6 }]}>Konsumsi (opsional)</Text>
              <TextInput
                style={[styles.input, { marginTop: 4 }]}
                value={petikBiayaKopi}
                onChangeText={(t) => setPetikBiayaKopi(formatInputRibuan(t))}
                placeholder="Kopi (Rp)"
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={petikBiayaRokok}
                onChangeText={(t) => setPetikBiayaRokok(formatInputRibuan(t))}
                placeholder="Rokok (Rp)"
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={petikBiayaMakan}
                onChangeText={(t) => setPetikBiayaMakan(formatInputRibuan(t))}
                placeholder="Makan (Rp)"
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={petikBiayaBbm}
                onChangeText={(t) => setPetikBiayaBbm(formatInputRibuan(t))}
                placeholder="BBM (Rp)"
                keyboardType="numeric"
              />
              <Text style={[styles.label, { marginTop: 6 }]}>Pekerja Petik (opsional, 1x input ke Absensi/Hutang)</Text>
              <View style={styles.chipRow}>
                {pekerjaList.map((p) => {
                  const aktif = petikPekerjaIds.includes(p.id);
                  return (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.chip, aktif && styles.chipActive]}
                      onPress={() =>
                        setPetikPekerjaIds((prev) =>
                          aktif ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                        )
                      }
                    >
                      <Text style={[styles.chipText, aktif && styles.chipTextActive]}>{p.nama}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {petikPekerjaIds.length > 0 && (
                <View style={styles.chipRow}>
                  {(
                    [
                      { key: "belum", label: "Upah Belum Dibayar (Hutang)" },
                      { key: "sudah", label: "Upah Sudah Dibayar" },
                    ] as const
                  ).map((st) => (
                    <TouchableOpacity
                      key={st.key}
                      style={[styles.chip, petikUpahStatus === st.key && styles.chipActive]}
                      onPress={() => setPetikUpahStatus(st.key)}
                    >
                      <Text
                        style={[styles.chipText, petikUpahStatus === st.key && styles.chipTextActive]}
                      >
                        {st.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              <Text style={[styles.label, { marginTop: 6 }]}>Status Pembayaran Biaya Panen</Text>
              <View style={styles.chipRow}>
                {([
                  { key: "sudah", label: "Sudah Dibayar" },
                  { key: "belum", label: "Belum Dibayar (Hutang)" },
                ] as const).map((status) => (
                  <TouchableOpacity
                    key={status.key}
                    style={[styles.chip, petikBiayaStatusBayar === status.key && styles.chipActive]}
                    onPress={() => setPetikBiayaStatusBayar(status.key)}
                  >
                    <Text style={[styles.chipText, petikBiayaStatusBayar === status.key && styles.chipTextActive]}>
                      {status.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {petikBiayaStatusBayar === "belum" ? (
                <TextInput
                  style={styles.input}
                  value={petikBiayaPihak}
                  onChangeText={setPetikBiayaPihak}
                  placeholder="Pihak yang ditagih (wajib untuk hutang)"
                />
              ) : null}
              <Text style={[styles.label, { marginTop: 6 }]}>Sumber Dana Biaya Panen</Text>
              <View style={styles.chipRow}>
                {(["kas", "cadangan"] as const).map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.chip, petikSumberDana === s && styles.chipActive]}
                    onPress={() => setPetikSumberDana(s)}
                  >
                    <Text style={[styles.chipText, petikSumberDana === s && styles.chipTextActive]}>
                      {s === "cadangan" ? "Cadangan" : "Kas"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {petikBiayaStatusBayar === "sudah" ? <>
                <TouchableOpacity style={styles.chip} onPress={() => setPetikBayarParts(v => v.length ? [] : [bagianBaru(), bagianBaru()])}>
                  <Text style={styles.chipText}>{petikBayarParts.length ? "Gunakan satu akun" : "Bagi biaya panen ke beberapa akun"}</Text>
                </TouchableOpacity>
                {petikBayarParts.length ? <BagianAkun value={petikBayarParts} onChange={setPetikBayarParts} akun={akunList} izinkanCadangan onKelolaAkunDana={onBukaAkunDana} siklusId={siklusId}
                  total={[petikBiayaPetik,petikBiayaSortir,petikBiayaPikul,petikBiayaKirim,petikBiayaKopi,petikBiayaRokok,petikBiayaMakan,petikBiayaBbm].reduce((a,t) => a+Number(t.replace(/\D/g, "") || "0"),0)} /> : renderAkunPicker()}
              </> : petikSumberDana === "cadangan" ? renderAkunCadangan() : null}
            </View>
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.secondaryBtn, styles.flexBtn]}
                onPress={() => {
                  const rincian = petikGrades
                    .map((r) => {
                      const kg = Number(r.kgStr.replace(",", ".") || "0");
                      const hargaPerKg = Number(r.hargaStr.replace(/\D/g, "") || "0");
                      return {
                        grade: r.grade,
                        kg,
                        hargaPerKg,
                        subtotal: kg > 0 ? hitungOmzetPetikan(kg, hargaPerKg) : 0,
                      };
                    })
                    .filter((r) => r.kg > 0);
                  if (rincian.length === 0) {
                    Alert.alert("Belum bisa cetak", "Isi berat dan harga untuk minimal satu grade.");
                    return;
                  }
                  const params = {
                    namaPenerima: petikPembeli.trim() || "Pembeli",
                    nomorPetikan: petikNomor.trim() || String(petikanList.length + 1),
                    siklusNama,
                    tanggal: todayIso(),
                    petakNama: petakList.find((p) => p.id === petikPetakId)?.nama ?? "-",
                    rincian,
                  };
                  mintaTtd({
                    judul: "Nota Penjualan — Pembeli",
                    ringkasan: [
                      `Penerima: ${params.namaPenerima}`,
                      `Petikan ke-${params.nomorPetikan} · ${params.petakNama}`,
                    ],
                    pihak: [
                      { peran: "Pembeli", nama: petikPembeli.trim() || undefined },
                      { peran: "Pengelola", nama: pengelolaNama || undefined },
                    ],
                    jalankan: (ttd) => cetakNotaPenjualanPembeli({ ...params, ttd }),
                  });
                }}
              >
                <Text style={styles.secondaryBtnText}>Nota Pembeli</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, styles.flexBtn]}
                onPress={() => {
                  const rincian = petikGrades
                    .map((r) => {
                      const kg = Number(r.kgStr.replace(",", ".") || "0");
                      const hargaPerKg = Number(r.hargaStr.replace(/\D/g, "") || "0");
                      return {
                        grade: r.grade,
                        kg,
                        hargaPerKg,
                        subtotal: kg > 0 ? hitungOmzetPetikan(kg, hargaPerKg) : 0,
                      };
                    })
                    .filter((r) => r.kg > 0);
                  if (rincian.length === 0) {
                    Alert.alert("Belum bisa cetak", "Isi berat dan harga untuk minimal satu grade.");
                    return;
                  }
                  const params = {
                    namaPenerima: "Investor",
                    nomorPetikan: petikNomor.trim() || String(petikanList.length + 1),
                    siklusNama,
                    tanggal: todayIso(),
                    petakNama: petakList.find((p) => p.id === petikPetakId)?.nama ?? "-",
                    rincian,
                  };
                  mintaTtd({
                    judul: "Nota Penjualan — Investor",
                    ringkasan: [
                      `Penerima: ${params.namaPenerima}`,
                      `Petikan ke-${params.nomorPetikan} · ${params.petakNama}`,
                    ],
                    pihak: [
                      { peran: "Investor" },
                      { peran: "Pengelola", nama: pengelolaNama || undefined },
                    ],
                    jalankan: (ttd) => cetakNotaPenjualanInvestor({ ...params, ttd }),
                  });
                }}
              >
                <Text style={styles.secondaryBtnText}>Nota Investor</Text>
              </TouchableOpacity>
            </View>
            </ScrollView>
            <View style={styles.rowBtns}>
              <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={() => setMode(null)}>
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={() => {
                  const bPetik = Number(petikBiayaPetik.replace(/\D/g, "") || "0");
                  const bSortir = Number(petikBiayaSortir.replace(/\D/g, "") || "0");
                  const bPikul = Number(petikBiayaPikul.replace(/\D/g, "") || "0");
                  const bKirim = Number(petikBiayaKirim.replace(/\D/g, "") || "0");
                  const bKonsumsi =
                    Number(petikBiayaKopi.replace(/\D/g, "") || "0") +
                    Number(petikBiayaRokok.replace(/\D/g, "") || "0") +
                    Number(petikBiayaMakan.replace(/\D/g, "") || "0") +
                    Number(petikBiayaBbm.replace(/\D/g, "") || "0");
                  const totBiaya = bPetik + bSortir + bPikul + bKirim + bKonsumsi;
                  setDoubleCheck({
                    judul: "Konfirmasi Catat Petikan",
                    baris: [
                      `Tanggal: ${formatTanggalNota(petikTanggal, true)}`,
                      hstPetik !== null ? `HST: ${formatHst(hstPetik)}` : "HST: -",
                      `Nomor Petikan: ${petikNomor.trim() || String(petikanList.length + 1)}`,
                      `Petak: ${petakList.find((p) => p.id === petikPetakId)?.nama ?? "-"}`,
                      `Grade: ${petikGrades.filter((r) => Number(r.kgStr.replace(",", ".") || "0") > 0).map((r) => `${r.grade} ${r.kgStr || "0"} kg × ${formatRupiah(Number(r.hargaStr.replace(/\D/g, "") || "0"))}`).join(", ") || `${petikGrade} ${petikKg || "0"} kg`}`,
                      `Omzet Kotor: ${formatRupiah(omzetPreview)}`,
                      `Biaya Panen: ${formatRupiah(bPetik + bSortir + bPikul + bKirim)}`,
                      ...(bKonsumsi > 0
                        ? [`Konsumsi: ${formatRupiah(bKonsumsi)} (Kopi ${formatRupiah(Number(petikBiayaKopi.replace(/\D/g, "") || "0"))}, Rokok ${formatRupiah(Number(petikBiayaRokok.replace(/\D/g, "") || "0"))}, Makan ${formatRupiah(Number(petikBiayaMakan.replace(/\D/g, "") || "0"))}, BBM ${formatRupiah(Number(petikBiayaBbm.replace(/\D/g, "") || "0"))})`]
                        : []),
                      `Total Biaya: ${formatRupiah(totBiaya)} (${petikBiayaStatusBayar === "belum" ? `Belum Dibayar (Hutang) ke ${petikBiayaPihak.trim() || "Belum diisi"}` : `Sudah Dibayar dari ${petikSumberDana}`})`,
                      `Pekerja: ${petikPekerjaIds.length > 0
                        ? petikPekerjaIds.map((id) => pekerjaList.find((p) => p.id === id)?.nama ?? "?").join(", ")
                        : "Tidak ada"} (${petikPekerjaIds.length > 0 ? (petikUpahStatus === "sudah" ? "Upah sudah dibayar" : "Upah belum dibayar / hutang") : "-"})`,
                      `Status: ${petikPiutang ? `Piutang${petikJatuhTempoHari ? ` (Jatuh tempo N+${petikJatuhTempoHari})` : " (tanpa tempo)"}` : "Tunai / Lunas"}`,
                    ],
                    onConfirm: simpanPetikan,
                  });
                }}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Pengamatan */}
      <Modal visible={mode === "pengamatan"} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Catat Pengamatan Tanaman</Text>
            {hstObs !== null ? <Text style={styles.hstBadge}>{formatHst(hstObs)}</Text> : null}
            <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll} nestedScrollEnabled>
            <Text style={styles.label}>Tanggal pengamatan</Text>
            <View style={styles.chipRow}>
              {[
                { key: "hari_ini", label: "Hari ini" },
                { key: "kemarin", label: "Kemarin" },
              ].map((t) => {
                const val =
                  t.key === "hari_ini"
                    ? todayIso()
                    : new Date(Date.now() - 86400000).toISOString().slice(0, 10);
                return (
                  <TouchableOpacity
                    key={t.key}
                    style={[styles.chip, obsTanggal === val && styles.chipActive]}
                    onPress={() => setObsTanggal(val)}
                  >
                    <Text style={[styles.chipText, obsTanggal === val && styles.chipTextActive]}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={styles.input}
              value={obsTanggal}
              onChangeText={setObsTanggal}
              placeholder="YYYY-MM-DD"
            />
            <Text style={styles.label}>Petak / Lahan (wajib)</Text>
            <View style={styles.chipRow}>
              {petakList.map((pt) => (
                <TouchableOpacity
                  key={pt.id}
                  style={[styles.chip, obsPetakId === pt.id && styles.chipActive]}
                  onPress={() => setObsPetakId(pt.id)}
                >
                  <Text style={[styles.chipText, obsPetakId === pt.id && styles.chipTextActive]}>
                    {pt.nama}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Jenis</Text>
            <View style={styles.chipRow}>
              {(["pertumbuhan", "hama", "penyakit", "cuaca"] as const).map((j) => (
                <TouchableOpacity
                  key={j}
                  style={[styles.chip, obsJenis === j && styles.chipActive]}
                  onPress={() => setObsJenis(j)}
                >
                  <Text style={[styles.chipText, obsJenis === j && styles.chipTextActive]}>{j}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {obsJenis === "cuaca" ? (
              <>
                <Text style={styles.label}>Kondisi cuaca</Text>
                <View style={styles.chipRow}>
                  {(
                    [
                      { key: "cerah", label: "Cerah" },
                      { key: "mendung", label: "Mendung" },
                      { key: "hujan", label: "Hujan" },
                      { key: "angin_kencang", label: "Angin Kencang" },
                    ] as const
                  ).map((c) => (
                    <TouchableOpacity
                      key={c.key}
                      style={[styles.chip, obsCuaca === c.key && styles.chipActive]}
                      onPress={() => setObsCuaca(obsCuaca === c.key ? null : c.key)}
                    >
                      <Text style={[styles.chipText, obsCuaca === c.key && styles.chipTextActive]}>
                        {c.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.label}>Curah hujan (mm, opsional — isi 0 bila tidak hujan)</Text>
                <TextInput
                  style={styles.input}
                  value={obsCurahHujan}
                  onChangeText={setObsCurahHujan}
                  placeholder="Contoh: 12.5"
                  keyboardType="decimal-pad"
                />
                <Text style={styles.label}>Keterangan cuaca</Text>
                <TextInput
                  style={styles.input}
                  value={obsKeteranganCuaca}
                  onChangeText={setObsKeteranganCuaca}
                  placeholder="Contoh: Hujan sedang sejak pagi, angin kencang"
                />
              </>
            ) : (
              <>
            <Text style={styles.label}>Tingkat</Text>
            <View style={styles.chipRow}>
              {(["ringan", "sedang", "berat"] as const).map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.chip, obsTingkat === t && styles.chipActive]}
                  onPress={() => setObsTingkat(t)}
                >
                  <Text style={[styles.chipText, obsTingkat === t && styles.chipTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Jumlah Tanaman Mati (opsional)</Text>
            <TextInput
              style={styles.input}
              value={obsJumlahMati}
              onChangeText={setObsJumlahMati}
              placeholder="Contoh: 12 (kosongkan bila tidak ada)"
              keyboardType="numeric"
            />
            {(obsJenis === "hama" || obsJenis === "penyakit") ? (
              <View style={styles.subBox}>
                <Text style={styles.label}>Sampel pemeriksaan (opsional)</Text>
                <Text style={styles.muted}>Masukkan jumlah tanaman yang benar-benar diperiksa dan jumlah yang terdampak. Persentase dihitung dari sampel ini, bukan dari perkiraan seluruh lahan.</Text>
                <Text style={styles.label}>Tanaman diperiksa</Text>
                <TextInput style={styles.input} value={obsJumlahDiperiksa} onChangeText={(t) => setObsJumlahDiperiksa(t.replace(/\D/g, ""))} placeholder="Contoh: 100" keyboardType="numeric" />
                <Text style={styles.label}>Tanaman terdampak</Text>
                <TextInput style={styles.input} value={obsJumlahTerdampak} onChangeText={(t) => setObsJumlahTerdampak(t.replace(/\D/g, ""))} placeholder="Contoh: 25" keyboardType="numeric" />
                {obsJumlahDiperiksa && obsJumlahTerdampak && Number(obsJumlahDiperiksa) > 0 && Number(obsJumlahTerdampak) <= Number(obsJumlahDiperiksa) ? (
                  <Text style={styles.muted}>Terdampak {(hitungPersentaseTerdampak(Number(obsJumlahTerdampak), Number(obsJumlahDiperiksa))! / 100).toFixed(1)}% dari sampel</Text>
                ) : null}
              </View>
            ) : null}
            <Text style={styles.label}>Tindakan</Text>
            <TextInput
              style={styles.input}
              value={obsTindakan}
              onChangeText={setObsTindakan}
              placeholder="Tindakan yang dilakukan"
            />
              </>
            )}
            {obsJenis !== "cuaca" ? (
              <>
                <Text style={styles.label}>ID Foto Telegram (opsional)</Text>
                <TextInput
                  style={styles.input}
                  value={obsBukti}
                  onChangeText={setObsBukti}
                  placeholder="ID pesan Telegram"
                />
                <TouchableOpacity
                  style={[styles.secondaryBtn, { marginTop: 8, marginBottom: 4 }]}
                  onPress={() => setKameraTerbuka(true)}
                >
                  <Text style={styles.secondaryBtnText}>Ambil Foto & Kirim ke Telegram</Text>
                </TouchableOpacity>
              </>
            ) : null}
            </ScrollView>
            <View style={styles.rowBtns}>
              <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={() => setMode(null)}>
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={() => {
                  const petakNama = petakList.find((p) => p.id === obsPetakId)?.nama ?? "-";
                  setDoubleCheck({
                    judul: "Konfirmasi Pengamatan",
                    baris: [
                      `Tanggal: ${obsTanggal}`,
                      hstObs !== null ? `HST: ${formatHst(hstObs)}` : "HST: -",
                      `Petak: ${petakNama}`,
                      `Jenis: ${obsJenis}`,
                      ...(obsJenis === "cuaca"
                        ? [
                            `Kondisi: ${obsCuaca ? obsCuaca.replace("_", " ") : "-"}`,
                            `Curah hujan: ${obsCurahHujan.trim() ? `${obsCurahHujan.trim()} mm` : "-"}`,
                            `Keterangan: ${obsKeteranganCuaca.trim() || "-"}`,
                          ]
                        : [
                            `Tingkat: ${obsTingkat}`,
                            `Tanaman mati: ${obsJumlahMati.trim() ? obsJumlahMati.trim() : "-"}`,
                            ...((obsJenis === "hama" || obsJenis === "penyakit") ? [`Sampel terdampak: ${obsJumlahDiperiksa || "-"} diperiksa, ${obsJumlahTerdampak || "-"} terdampak`] : []),
                            `Tindakan: ${obsTindakan.trim() || "-"}`,
                          ]),
                    ],
                    onConfirm: simpanPengamatan,
                  });
                }}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <KameraCapModal
        visible={kameraTerbuka}
        onClose={() => setKameraTerbuka(false)}
        namaPetak={petakList.find((p) => p.id === appPetakId)?.nama ?? petakList[0]?.nama ?? "Lahan Utama"}
        tanggalTanam={tanggalTanam}
        initialJenis={obsJenis === "cuaca" ? "pertumbuhan" : obsJenis}
        initialTingkat={obsTingkat}
        onSuccess={(hasil) => {
          setObsBukti(hasil.messageId);
          setObsJenis(hasil.jenis);
          setObsTingkat(hasil.tingkat);
          if (!obsTindakan.trim() && hasil.catatan) {
            setObsTindakan(hasil.catatan);
          }
        }}
      />

      {/* Modal Detail Produk & Koreksi Stok */}
      <Modal visible={mode === "produk_detail"} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>
              {selectedProduk?.nama ?? "Produk"} (Stok: {selectedProduk ? stokMap[selectedProduk.id] ?? 0 : 0})
            </Text>

            <ScrollView style={{ maxHeight: 520 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {selectedProduk ? <View style={styles.subBox}>
              <Text style={styles.sectionTitle}>Riwayat pembelian produk</Text>
              <Text style={styles.muted}>Hingga 100 baris terakhir dari semua siklus.</Text>
              {prodRiwayatStatus === "siap" ? ringkasHargaKemasan(prodRiwayat.filter((r) => !r.koreksi && !r.dibatalkan).map((r) => ({
                harga: r.hargaKemasan, isi: r.isi, satuan: r.satuanIsi, jenis: r.jenisKemasan,
              }))).map((h) => <View key={`${h.jenis}-${h.isi}-${h.satuan}`} style={styles.subBox}>
                <Text style={styles.value}>{h.jenis} · {h.isi} {h.satuan}</Text>
                <Text style={styles.muted}>Terakhir {formatRupiah(h.terakhir)} · Termurah {formatRupiah(h.termurah)}</Text>
                <Text style={styles.muted}>Rata-rata {formatRupiah(h.rataRata)} · {h.jumlah} pembelian</Text>
              </View>) : null}
              {prodRiwayatStatus === "siap" ? <Text style={styles.muted}>{({
                belum_dibeli: "Produk terdaftar, belum ada pembelian tercatat.",
                stok_tanpa_harga: "Ada catatan stok, harga pembelian belum tercatat.",
                harga_belum_diketahui: "Harga pembelian belum diketahui.",
                ada_harga: "Harga pembelian tersedia di riwayat.",
              })[statusRiwayatProduk(prodRiwayat.map((r) => ({ harga: r.hargaKemasan ?? r.harga_satuan, koreksi: r.koreksi })))]}{prodRiwayat.some((r) => r.catatanHarga != null) ? " Harga historis stok tersedia pada catatan stok." : ""}</Text> : null}
              {prodRiwayatStatus === "memuat" ? <Text style={styles.muted}>Memuat riwayat...</Text>
                : prodRiwayatStatus === "gagal" ? <TouchableOpacity onPress={() => void muatProdRiwayat(selectedProduk.id)}><Text style={{ color: warna.merahTua, fontWeight: "700" }}>Gagal memuat · Coba lagi</Text></TouchableOpacity>
                : prodRiwayat.length === 0 ? <Text style={styles.muted}>Belum ada pembelian tercatat untuk produk ini.</Text>
                : prodRiwayat.map((r) => <View key={r.id} style={styles.card}>
                  <Text style={styles.value}>{r.koreksi ? "Koreksi stok" : r.tokoNama} · {formatTanggalNota(r.tanggal, true)}{r.dibatalkan ? " · Dibatalkan" : ""}</Text>
                  <Text style={styles.muted}>{r.siklusNama} · {r.nomor == null ? "Nota lama" : `Nota #${r.nomor}`}</Text>
                  <Text style={styles.muted}>{r.kemasan == null ? `${r.jumlah} ${r.satuan}` : `${r.kemasan} ${r.jenisKemasan ?? "kemasan"} × ${r.isi ?? "?"} ${r.satuanIsi ?? r.satuan}`}</Text>
                  {r.koreksi ? <>
                    <Text style={styles.muted}>{r.catatanHarga == null ? "Harga belum tercatat" : `Harga historis barang ${formatRupiah(r.catatanHarga)}`}</Text>
                    {r.catatanToko ? <Text style={styles.muted}>Toko asal: {r.catatanToko}</Text> : null}
                    {r.catatanHarga == null && (r.id === hargaStokId ? <View style={styles.subBox}>
                      <Text style={styles.label}>Harga total untuk {r.jumlah} {r.satuan}</Text>
                      <TextInput style={styles.input} keyboardType="numeric" value={hargaStokInput} onChangeText={setHargaStokInput} placeholder="Harga barang (Rp)" />
                      <TextInput style={styles.input} value={hargaStokToko} onChangeText={setHargaStokToko} placeholder="Toko asal (opsional)" />
                      <Text style={styles.muted}>Hanya keterangan historis. Stok dan saldo tidak berubah.</Text>
                      {!!hargaStokError && <Text style={{ color: warna.merahTua }}>{hargaStokError}</Text>}
                      <TouchableOpacity style={styles.secondaryBtn} onPress={() => void simpanHargaStok()} disabled={saving}><Text style={styles.secondaryBtnText}>Simpan harga historis</Text></TouchableOpacity>
                      <TouchableOpacity onPress={() => setHargaStokId("")}><Text style={styles.muted}>Batal</Text></TouchableOpacity>
                    </View> : <TouchableOpacity style={styles.secondaryBtn} onPress={() => { setHargaStokId(r.id); setHargaStokInput(""); setHargaStokToko(""); setHargaStokError(""); }}><Text style={styles.secondaryBtnText}>Lengkapi harga historis</Text></TouchableOpacity>)}
                  </> : <>
                    <Text style={styles.muted}>Harga kemasan {r.hargaKemasan == null || r.hargaKemasan <= 0 ? "Belum diketahui" : formatRupiah(r.hargaKemasan)} · {r.harga_satuan > 0 ? `${formatRupiah(r.harga_satuan)}/${r.satuan}` : "Harga satuan belum diketahui"}</Text>
                    <Text style={styles.muted}>Ongkir bagian {formatRupiah(r.ongkir)} · Total {formatRupiah(r.total)}</Text>
                  </>}
                  {r.bukti ? <Text style={styles.muted}>Bukti Telegram · {r.bukti}</Text> : null}
                </View>)}
              <Text style={[styles.label, { marginTop: 10 }]}>Pemakaian terlacak ke sumber pembelian (FIFO)</Text>
              <Text style={styles.muted}>Sistem menautkan stok yang dipakai ke nota pembelian paling lama dalam siklus yang sama. Biaya ini estimasi dari total barang dan ongkir nota.</Text>
              {prodPemakaian.length === 0 ? <Text style={styles.muted}>Belum ada pemakaian produk tercatat.</Text> : prodPemakaian.map((p) => <View key={p.id} style={styles.subBox}>
                <Text style={styles.value}>{formatTanggalNota(p.tanggal, true)} · {p.jenis} · {p.petak}</Text>
                <Text style={styles.muted}>{p.siklusNama} · terpakai {p.jumlah} · estimasi biaya {formatRupiah(p.biaya)}</Text>
                {p.sumber.map((s, i) => <Text key={`${s.tanggal}-${i}`} style={styles.muted}>↳ {s.toko} · nota {s.nomorNota ?? "lama"} · {formatTanggalNota(s.tanggal, true)} · {s.jumlah} · {formatRupiah(s.biaya)}</Text>)}
                {p.jumlahTanpaHarga > 0 ? <Text style={{ color: warna.cokelat_8A4200, fontSize: 12 }}>Belum terlacak karena stok/harga tidak tercatat: {p.jumlahTanpaHarga}</Text> : null}
              </View>)}
            </View> : null}
            <Text style={styles.label}>Edit Nama & Satuan Produk</Text>
            <TextInput
              style={styles.input}
              value={editProdNama}
              onChangeText={setEditProdNama}
              placeholder="Nama produk"
            />
            <TextInput style={styles.input} value={editProdMerek} onChangeText={setEditProdMerek} placeholder="Merek (opsional)" />
            <View style={styles.chipRow}>
              {PILIHAN_SATUAN.map((sat) => (
                <TouchableOpacity
                  key={sat}
                  style={[styles.chip, editProdSatuan === sat && styles.chipActive]}
                  onPress={() => setEditProdSatuan(sat)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      editProdSatuan === sat && styles.chipTextActive,
                    ]}
                  >
                    {sat}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Batas stok minimum ({editProdSatuan || "satuan"}, opsional)</Text>
            <TextInput
              style={styles.input}
              value={editProdStokMin}
              onChangeText={setEditProdStokMin}
              placeholder="Contoh: 100 (muncul peringatan bila sisa <= 100)"
              keyboardType="numeric"
            />
            <Text style={styles.label}>
              {editProdJenis === "semprot" ? "Bahan aktif" : "Unsur hara"} (opsional)
            </Text>
            <TextInput
              style={styles.input}
              value={editProdJenis === "semprot" ? editProdBahan : editProdUnsur}
              onChangeText={editProdJenis === "semprot" ? setEditProdBahan : setEditProdUnsur}
              placeholder={
                editProdJenis === "semprot"
                  ? "Contoh: Abamectin 3%"
                  : editProdJenis === "pupuk" || editProdJenis === "kocor"
                    ? "Contoh: 16-16-16 / 1% Zn"
                    : "Contoh: 16-16-16"
              }
            />
            {editProdJenis === "semprot" ? (
              <>
                <Text style={styles.label}>Unsur hara / kandungan (opsional)</Text>
                <TextInput
                  style={styles.input}
                  value={editProdUnsur}
                  onChangeText={setEditProdUnsur}
                  placeholder="Contoh: biasakan di botol 500ml"
                />
              </>
            ) : editProdJenis !== "pupuk" && editProdJenis !== "kocor" ? (
              <>
                <Text style={styles.label}>Bahan aktif (opsional)</Text>
                <TextInput
                  style={styles.input}
                  value={editProdBahan}
                  onChangeText={setEditProdBahan}
                  placeholder="Contoh: Abamectin 3%"
                />
              </>
            ) : null}
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={simpanEditProduk}
              disabled={saving}
            >
              <Text style={styles.secondaryBtnText}>Simpan Produk</Text>
            </TouchableOpacity>

            {selectedProduk?.unsur_hara || selectedProduk?.bahan_aktif ? (
              <Text style={styles.muted}>
                {selectedProduk.unsur_hara ? `Unsur hara: ${selectedProduk.unsur_hara}` : ""}
                {selectedProduk.unsur_hara && selectedProduk.bahan_aktif ? " · " : ""}
                {selectedProduk.bahan_aktif ? `Bahan aktif: ${selectedProduk.bahan_aktif}` : ""}
              </Text>
            ) : null}

            {selectedProduk ? (
              <View style={styles.subBox}>
                <Text style={styles.label}>Rincian Stok</Text>
                <Text style={styles.muted}>
                  Total masuk (beli/koreksi +): {stokDetail[selectedProduk.id]?.masuk ?? 0}{" "}
                  {selectedProduk.satuan_default}
                </Text>
                <Text style={styles.muted}>
                  Terpakai (aplikasi/koreksi −): {stokDetail[selectedProduk.id]?.keluar ?? 0}{" "}
                  {selectedProduk.satuan_default}
                </Text>
                <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua }]}>
                  Sisa: {stokMap[selectedProduk.id] ?? 0} {selectedProduk.satuan_default}
                </Text>
              </View>
            ) : null}

            <Text style={[styles.label, { marginTop: 14 }]}>
              Stok awal / Koreksi stok (Stok saat ini: {selectedProduk ? stokMap[selectedProduk.id] ?? 0 : 0}{" "}
              {selectedProduk?.satuan_default ?? ""})
            </Text>
            <Text style={styles.label}>
              Stok baru yang benar ({selectedProduk?.satuan_default ?? ""})
            </Text>
            <TextInput
              style={styles.input}
              value={koreksiJumlah}
              onChangeText={setKoreksiJumlah}
              placeholder={`Contoh: 500 (${selectedProduk?.satuan_default ?? ""})`}
              keyboardType="numeric"
            />
            <TextInput
              style={styles.input}
              value={koreksiAlasan}
              onChangeText={setKoreksiAlasan}
              placeholder="Alasan koreksi (wajib)"
            />
            {koreksiError ? (
              <Text style={{ color: warna.merah, fontSize: 14, marginTop: 4 }}>{koreksiError}</Text>
            ) : null}

            <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 14 }]} onPress={arsipkanProduk} disabled={saving}>
              <Text style={[styles.secondaryBtnText, { color: warna.merahTua }]}>Bersihkan produk uji</Text>
            </TouchableOpacity>
            <Text style={styles.muted}>Produk tanpa transaksi dapat dihapus permanen. Produk bersejarah diarsipkan setelah stok semua siklus nol.</Text>

            </ScrollView>
            <View style={styles.rowBtns}>
              <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={() => setMode(null)}>
                <Text style={styles.cancelBtnText}>Tutup</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanKoreksiStok}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>
                  {saving ? "Menyimpan..." : "Simpan Koreksi"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* Modal Kelola Toko */}
      <Modal visible={mode === "kelola_toko"} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Kelola Toko / Supplier</Text>
            <Text style={styles.muted}>
              Cari toko dan buka riwayat pembeliannya. Satu toko dapat digunakan pada banyak nota.
            </Text>
            <TextInput style={styles.input} value={cariKelolaToko} onChangeText={setCariKelolaToko} placeholder="Cari toko terdaftar" />
            <TextInput
              style={styles.input}
              value={tokoBaruKelola}
              onChangeText={setTokoBaruKelola}
              placeholder="Nama toko baru..."
            />
            <TouchableOpacity
              style={[styles.primaryBtn, { marginTop: 8 }]}
              onPress={tambahTokoKelola}
              disabled={!tokoBaruKelola.trim() || tokoList.some((t) => normalisasiNamaProduk(t.nama) === normalisasiNamaProduk(tokoBaruKelola))}
            >
              <Text style={styles.primaryBtnText}>+ Tambah Toko</Text>
            </TouchableOpacity>
            {tokoBaruKelola.trim() && tokoList.some((t) => normalisasiNamaProduk(t.nama).includes(normalisasiNamaProduk(tokoBaruKelola))) ? (
              <Text style={styles.muted}>Nama serupa sudah ada. Periksa daftar toko sebelum menambahkan.</Text>
            ) : null}
            <ScrollView style={{ maxHeight: 320, marginTop: 10 }} nestedScrollEnabled>
              {tokoList.length === 0 ? (
                <Text style={styles.muted}>Belum ada toko terdaftar.</Text>
              ) : (
                tokoList.filter((t) => normalisasiNamaProduk(t.nama).includes(normalisasiNamaProduk(cariKelolaToko))).map((t) => (
                  <View key={t.id} style={styles.card}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={styles.value}>{t.nama}</Text>
                      <TouchableOpacity onPress={() => nonaktifkanToko(t.id, t.nama)}>
                        <Text style={{ color: warna.merah, fontWeight: "700", fontSize: 12 }}>Nonaktifkan</Text>
                      </TouchableOpacity>
                    </View>
                    <TouchableOpacity style={styles.chip} onPress={() => { void bukaRiwayatBeli(); setRiwayatTokoId(t.id); }}>
                      <Text style={styles.chipText}>Lihat riwayat pembelian toko</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
            <View style={styles.rowBtns}>
              <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={() => setMode(null)}>
                <Text style={styles.cancelBtnText}>Tutup</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Riwayat Pembelian */}
      <Modal visible={mode === "riwayat_beli"} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Riwayat Pembelian</Text>
            <Text style={styles.muted}>Cari dan buka rincian nota pembelian.</Text>
            <TextInput
              style={styles.input}
              value={riwayatCari}
              onChangeText={setRiwayatCari}
              placeholder="Cari nama produk atau toko"
            />
            <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 8 }]} onPress={() => setFilterRiwayatTerbuka((v) => !v)}>
              <Text style={styles.secondaryBtnText}>Filter riwayat {filterRiwayatTerbuka ? "−" : "+"}</Text>
            </TouchableOpacity>
            <ScrollView style={{ flexShrink: 1, minHeight: 0 }} keyboardShouldPersistTaps="handled">
            {filterRiwayatTerbuka ? <View style={{ backgroundColor: warna.sage_F1F5F4, borderRadius: 12, padding: 12, gap: 6 }}>
            <Text style={styles.label}>Cakupan siklus</Text>
            <View style={styles.chipRow}>
              <TouchableOpacity style={[styles.chip, !riwayatSemuaSiklus && styles.chipActive]} onPress={() => ubahCakupanRiwayat(false)}>
                <Text style={[styles.chipText, !riwayatSemuaSiklus && styles.chipTextActive]}>Siklus aktif</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.chip, riwayatSemuaSiklus && styles.chipActive]} onPress={() => ubahCakupanRiwayat(true)}>
                <Text style={[styles.chipText, riwayatSemuaSiklus && styles.chipTextActive]}>Semua siklus</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.label}>Bulan (opsional)</Text>
            <TextInput
              style={styles.input}
              value={riwayatBulan}
              onChangeText={setRiwayatBulan}
              placeholder="YYYY-MM, misalnya 2026-12"
              autoCapitalize="none"
            />
            <Text style={styles.label}>Sumber dana</Text>
            <View style={styles.chipRow}>
              {["", "kas", "cadangan", "hutang", "pengelola", "pribadi", "campuran"].map((s) => (
                <TouchableOpacity key={s} style={[styles.chip, riwayatSumberDana === s && styles.chipActive]} onPress={() => setRiwayatSumberDana(s)}>
                  <Text style={[styles.chipText, riwayatSumberDana === s && styles.chipTextActive]}>{s || "Semua sumber dana"}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Akun pembayaran</Text>
            <View style={styles.chipRow}>
              <TouchableOpacity style={[styles.chip, !riwayatAkunId && styles.chipActive]} onPress={() => setRiwayatAkunId("")}>
                <Text style={[styles.chipText, !riwayatAkunId && styles.chipTextActive]}>Semua akun</Text>
              </TouchableOpacity>
              {akunList.map((a) => <TouchableOpacity key={a.id} style={[styles.chip, riwayatAkunId === a.id && styles.chipActive]} onPress={() => setRiwayatAkunId(a.id)}>
                <Text style={[styles.chipText, riwayatAkunId === a.id && styles.chipTextActive]}>{a.nama}</Text>
              </TouchableOpacity>)}
            </View>
            <Text style={styles.label}>Produk</Text>
            <View style={styles.chipRow}>
              <TouchableOpacity style={[styles.chip, riwayatProdukId === "" && styles.chipActive]} onPress={() => setRiwayatProdukId("")}>
                <Text style={[styles.chipText, riwayatProdukId === "" && styles.chipTextActive]}>Semua Produk</Text>
              </TouchableOpacity>
              {produkList.slice(0, 20).map((p) => (
                <TouchableOpacity key={p.id} style={[styles.chip, riwayatProdukId === p.id && styles.chipActive]} onPress={() => setRiwayatProdukId(p.id)}>
                  <Text style={[styles.chipText, riwayatProdukId === p.id && styles.chipTextActive]}>{p.nama}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Toko</Text>
            <View style={styles.chipRow}>
              <TouchableOpacity
                style={[styles.chip, riwayatTokoId === "" && styles.chipActive]}
                onPress={() => setRiwayatTokoId("")}
              >
                <Text style={[styles.chipText, riwayatTokoId === "" && styles.chipTextActive]}>Semua Toko</Text>
              </TouchableOpacity>
              {tokoList.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.chip, riwayatTokoId === t.id && styles.chipActive]}
                  onPress={() => setRiwayatTokoId(t.id)}
                >
                  <Text style={[styles.chipText, riwayatTokoId === t.id && styles.chipTextActive]}>{t.nama}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => {
              ubahCakupanRiwayat(false); setRiwayatBulan(""); setRiwayatSumberDana("");
              setRiwayatAkunId(""); setRiwayatProdukId(""); setRiwayatTokoId(""); setRiwayatCari("");
            }}><Text style={styles.secondaryBtnText}>Atur ulang filter</Text></TouchableOpacity>
            </View> : null}
            <Text style={[styles.muted, { marginVertical: 8 }]}>{riwayatSemuaSiklus ? "Semua siklus" : `Siklus aktif · ${siklusNama || "-"}`} · Maks. 300 baris terbaru</Text>
            {riwayatGagal ? <View style={styles.card}>
              <Text style={{ color: warna.merahTua }}>{riwayatGagal}</Text>
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => void muatRiwayatBeli(riwayatSemuaSiklus)}><Text style={styles.secondaryBtnText}>Coba lagi</Text></TouchableOpacity>
            </View> : riwayatLoading ? (
              <Text style={styles.muted}>Memuat...</Text>
            ) : (
              <View>
                {(() => {
                  const q = riwayatCari.trim().toLowerCase();
                  const lolosFilter = (r: (typeof riwayatBeli)[number]) => {
                    if (!riwayatSemuaSiklus && r.siklus_id !== siklusId) return false;
                    if (riwayatTokoId && r.toko_id !== riwayatTokoId) return false;
                    const bagian = r.kelompok_id ? riwayatBayar[r.kelompok_id] ?? [] : [];
                    if (riwayatSumberDana && r.sumber_dana !== riwayatSumberDana && !bagian.some((b) => b.sumber === riwayatSumberDana)) return false;
                    if (riwayatAkunId && r.akun_id !== riwayatAkunId && !bagian.some((b) => b.akunId === riwayatAkunId)) return false;
                    if (riwayatProdukId && r.produk_id !== riwayatProdukId) return false;
                    if (riwayatBulan.trim() && !r.tanggal.startsWith(riwayatBulan.trim())) return false;
                    if (!q) return true;
                    const tokoNama = r.toko?.nama ?? r.supplier ?? "";
                    return (
                      (r.produk?.nama ?? "").toLowerCase().includes(q) ||
                      tokoNama.toLowerCase().includes(q)
                    );
                  };
                  // Kelompokkan per nota (kelompok_id); baris lama tanpa kelompok = 1 baris/nota.
                  // Baris pembalik (jumlah < 0) tidak ditampilkan sebagai item.
                  const groups = new Map<
                    string,
                    {
                      key: string;
                      isKelompok: boolean;
                      nomorNota: number | null;
                      tanggal: string;
                      rows: typeof riwayatBeli;
                      total: number;
                      sudahVoid: boolean;
                    }
                  >();
                  for (const r of riwayatBeli) {
                    if (Number(r.jumlah) <= 0) continue;
                    const isKelompok = !!r.kelompok_id;
                    const key = isKelompok ? (r.kelompok_id as string) : r.id;
                    let g = groups.get(key);
                    if (!g) {
                      g = {
                        key,
                        isKelompok,
                        nomorNota: r.nomor_nota,
                        tanggal: r.tanggal,
                        rows: [],
                        total: 0,
                        sudahVoid: riwayatBeli.some((x) => x.void_untuk_kelompok_id === key),
                      };
                      groups.set(key, g);
                    }
                    g.rows.push(r);
                    g.total += Number(r.total);
                  }
                  const daftar = [...groups.values()].filter((g) => g.rows.some(lolosFilter)).sort((a, b) =>
                    a.tanggal < b.tanggal ? 1 : -1,
                  );
                  if (daftar.length === 0) {
                    return <View style={styles.card}>
                      <Text style={styles.muted}>Tidak ada pembelian sesuai filter pada siklus ini.</Text>
                      <TouchableOpacity style={styles.chip} onPress={() => {
                        setRiwayatProdukId(""); setRiwayatTokoId(""); setRiwayatCari(""); setRiwayatBulan("");
                        setRiwayatSumberDana(""); setRiwayatAkunId(""); ubahCakupanRiwayat(true);
                      }}><Text style={styles.chipText}>Tampilkan semua nota</Text></TouchableOpacity>
                      {riwayatProdukId ? <TouchableOpacity style={styles.chip} onPress={() => void muatProdRiwayat(riwayatProdukId).then(() => {
                        const p = produkList.find((x) => x.id === riwayatProdukId);
                        if (p) {
                          setSelectedProduk(p); setEditProdNama(p.nama); setEditProdMerek(p.merek ?? ""); setEditProdSatuan(p.satuan_default);
                          setEditProdJenis(p.jenis); setEditProdStokMin(p.stok_min == null ? "" : String(p.stok_min));
                          setEditProdUnsur(p.unsur_hara ?? ""); setEditProdBahan(p.bahan_aktif ?? ""); setMode("produk_detail");
                        }
                      })}><Text style={styles.chipText}>Riwayat produk semua siklus</Text></TouchableOpacity> : null}
                    </View>;
                  }
                  const produkTerlihat = new Set(daftar.flatMap((g) => g.rows.map((r) => r.produk_id)));
                  const hargaDasar = riwayatBeli
                    .filter((r) => r.jumlah > 0 && lolosFilter(r) && !String(r.supplier ?? "").startsWith("Koreksi stok:") && !groups.get(r.kelompok_id ?? r.id)?.sudahVoid)
                    .map((r) => Number(r.harga_per_satuan_dasar ?? r.harga_satuan))
                    .filter((n) => Number.isFinite(n) && n > 0);
                  const hargaTerakhir = hargaDasar[0] ?? 0;
                  const hargaTermurah = hargaDasar.length ? Math.min(...hargaDasar) : 0;
                  const hargaRata = hargaDasar.length
                    ? Math.round(hargaDasar.reduce((a, n) => a + n, 0) / hargaDasar.length)
                    : 0;
                  return (
                    <>
                      {produkTerlihat.size === 1 && hargaDasar.length > 0 ? <View style={[styles.card, { backgroundColor: warna.lime_F1F8E9 }]}>
                        <Text style={styles.value}>Ringkasan harga dasar</Text>
                        <Text style={styles.muted}>
                          Terakhir {formatRupiah(hargaTerakhir)} · Termurah {formatRupiah(hargaTermurah)} · Rata-rata {formatRupiah(hargaRata)} per satuan
                        </Text>
                        <Text style={styles.value}>Perbandingan toko</Text>
                        {Array.from(new Set(riwayatBeli.filter((r) => r.jumlah > 0 && lolosFilter(r)).map((r) => r.toko?.nama ?? r.supplier ?? "Tanpa toko"))).map((nama) => {
                          const baris = riwayatBeli.filter((r) => r.jumlah > 0 && lolosFilter(r) && (r.toko?.nama ?? r.supplier ?? "Tanpa toko") === nama);
                          const harga = baris.map((r) => Number(r.harga_per_satuan_dasar ?? r.harga_satuan)).filter((n) => n > 0);
                          if (!harga.length) return null;
                          return <Text key={nama} style={styles.muted}>{nama} · Terakhir {formatRupiah(harga[0])} · Termurah {formatRupiah(Math.min(...harga))}/{baris[0].satuan}</Text>;
                        })}
                      </View> : null}
                      {daftar.map((g) => (
                    <View key={g.key} style={[styles.card, { marginBottom: 10, padding: 14, borderWidth: 1, borderColor: warna.sage_D6E3DC }]}>
                      <TouchableOpacity onPress={() => setNotaRiwayatTerbuka((prev) => prev.includes(g.key) ? prev.filter((k) => k !== g.key) : [...prev, g.key])}>
                        <Text style={[styles.muted, { fontSize: 12 }]}>{formatTanggalNota(g.tanggal, true)} · {g.nomorNota ? `Nota #${g.nomorNota}` : "Nota"}{g.sudahVoid ? " · Dibatalkan" : ""}</Text>
                        <Text style={[styles.value, { color: warna.hijau_174D2B, marginTop: 4 }]}>{g.rows[0].toko?.nama ?? g.rows[0].supplier ?? "Tanpa toko"}</Text>
                        <Text style={styles.muted}>{g.rows.map((r) => r.produk?.nama ?? "Produk").join(", ")}</Text>
                        <Text style={[styles.value, { marginTop: 8 }]}>{formatRupiah(g.total + (riwayatAdmin[g.key] ?? 0))}</Text>
                        <Text style={styles.linkText}>{notaRiwayatTerbuka.includes(g.key) ? "Tutup detail ▴" : "Lihat detail ▾"} · {g.rows.length} barang</Text>
                      </TouchableOpacity>
                      {notaRiwayatTerbuka.includes(g.key) ? <>
                      <Text style={styles.muted}>{g.rows[0].siklus_nama}</Text>
                      {g.rows.map((r) => (
                        <View key={r.id} style={{ backgroundColor: warna.sage_F1F5F4, borderRadius: 8, padding: 8, marginTop: 6 }}>
                          <Text style={styles.value}>{r.produk?.nama ?? "Produk"}</Text>
                          <Text style={styles.muted}>Toko · {r.toko?.nama ?? r.supplier ?? "Tanpa toko"}</Text>
                          <Text style={styles.muted}>
                            {r.jumlah_kemasan != null ? `${r.jumlah_kemasan} ${r.jenis_kemasan ?? "kemasan"} × ${r.isi_per_kemasan} ${r.satuan_isi}` : `${r.jumlah} ${r.satuan}`}
                            {" · "}{Number(r.harga_per_kemasan ?? r.harga_satuan) > 0 ? `${formatRupiah(Number(r.harga_per_kemasan ?? r.harga_satuan))}/kemasan` : "Harga belum tercatat"}
                          </Text>
                          <Text style={styles.muted}>Stok {r.jumlah} {r.satuan} · {Number(r.harga_per_satuan_dasar ?? r.harga_satuan) > 0 ? `Harga dasar ${formatRupiah(Number(r.harga_per_satuan_dasar ?? r.harga_satuan))}/${r.satuan}` : "Harga dasar belum tercatat"}</Text>
                          <Text style={styles.muted}>Ongkir bagian {formatRupiah(r.ongkir)} · Total {formatRupiah(r.total)}</Text>
                          {r.bukti_ref ? <TouchableOpacity disabled={!/^https:\/\/t\.me\//i.test(r.bukti_ref)} onPress={() => { if (r.bukti_ref && /^https:\/\/t\.me\//i.test(r.bukti_ref)) void Linking.openURL(r.bukti_ref); }}>
                            <Text style={styles.linkText}>Bukti Telegram · {r.bukti_ref}</Text>
                          </TouchableOpacity> : <Text style={styles.muted}>Bukti nota belum tercatat</Text>}
                          {r.produk_id ? <TouchableOpacity style={styles.chip} onPress={() => {
                            const p = produkList.find((x) => x.id === r.produk_id);
                            if (!p) return;
                            setSelectedProduk(p); setEditProdNama(p.nama); setEditProdMerek(p.merek ?? ""); setEditProdSatuan(p.satuan_default);
                            setEditProdStokMin(p.stok_min != null ? String(p.stok_min) : "");
                            setEditProdJenis(p.jenis); setEditProdUnsur(p.unsur_hara ?? ""); setEditProdBahan(p.bahan_aktif ?? "");
                            setKoreksiJumlah(""); setKoreksiAlasan(""); setKoreksiError(null);
                            setMode("produk_detail"); void muatProdRiwayat(p.id);
                          }}><Text style={styles.chipText}>Buka riwayat produk →</Text></TouchableOpacity> : null}
                        </View>
                      ))}
                      <Text style={[styles.value, { marginTop: 8 }]}>Pembayaran</Text>
                      {riwayatBayar[g.key]?.length ? riwayatBayar[g.key].map((b, i) => (
                        <Text key={i} style={styles.muted}>{b.metode ?? b.sumber} · {akunList.find((a) => a.id === b.akunId)?.nama ?? b.sumber} · {formatRupiah(b.jumlah)}</Text>
                      )) : <Text style={styles.muted}>Sumber dana: {g.rows[0].sumber_dana ?? "Belum tercatat"} · Metode: {g.rows[0].metode ?? "Belum tercatat"} · Akun: {akunList.find((a) => a.id === g.rows[0].akun_id)?.nama ?? "Tidak tercatat"}</Text>}
                      <Text style={styles.muted}>Ongkir nota {formatRupiah(g.rows.reduce((a, r) => a + r.ongkir, 0))} · Admin {formatRupiah(riwayatAdmin[g.key] ?? 0)}</Text>
                      {!g.sudahVoid ? <TouchableOpacity style={{ marginTop: 10 }} disabled={saving} onPress={() => konfirmasiVoidNota(g.key, g.isKelompok, g.nomorNota, g.total)}>
                        <Text style={{ color: warna.merahTua, fontWeight: "700" }}>Batalkan nota</Text>
                      </TouchableOpacity> : null}
                      </> : null}
                    </View>
                      ))}
                    </>
                  );
                })()}
              </View>
            )}
            </ScrollView>
            <View style={styles.rowBtns}>
              <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={() => setMode(null)}>
                <Text style={styles.cancelBtnText}>Tutup</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* Modal Pengeluaran Operasional */}
      <Modal visible={mode === "pengeluaran"} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: "90%" }]}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.sectionTitle}>Catat Pengeluaran Operasional</Text>
              {hst !== null ? <Text style={styles.hstBadge}>{formatHst(hst)}</Text> : null}
              <Text style={styles.label}>Kategori</Text>
              <View style={styles.chipRow}>
                {(
                  [
                    { k: "lain", l: "Lain-lain" },
                    { k: "bibit", l: "Bibit" },
                    { k: "pupuk_dasar", l: "Pupuk dasar" },
                    { k: "pupuk_susulan", l: "Pupuk susulan" },
                    { k: "pupuk_daun", l: "Pupuk daun" },
                    { k: "obat", l: "Obat" },
                    { k: "penanaman", l: "Penanaman" },
                    { k: "penaburan", l: "Penaburan" },
                    { k: "irigasi", l: "Irigasi" },
                    { k: "pemangkasan", l: "Pemangkasan" },
                    { k: "penyiangan", l: "Penyiangan" },
                    { k: "perawatan", l: "Perawatan" },
                    { k: "transport", l: "Transport" },
                    { k: "tenaga_kerja", l: "Tenaga kerja" },
                  ] as const
                ).map((kat) => (
                  <TouchableOpacity
                    key={kat.k}
                    style={[styles.chip, keluarKategori === kat.k && styles.chipActive]}
                    onPress={() => setKeluarKategori(kat.k)}
                  >
                    <Text style={[styles.chipText, keluarKategori === kat.k && styles.chipTextActive]}>
                      {kat.l}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>Jenis Kegiatan / Barang</Text>
              <View style={styles.chipRow}>
                {(["Olah Lahan", "Sewa", "Ajir", "Pasang Mulsa", "Pasang Tali"] as const).map((keg) => (
                  <TouchableOpacity
                    key={keg}
                    style={[styles.chip, keluarBarang === keg && styles.chipActive]}
                    onPress={() => setKeluarBarang(keg)}
                  >
                    <Text style={[styles.chipText, keluarBarang === keg && styles.chipTextActive]}>
                      {keg}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={keluarBarang}
                onChangeText={setKeluarBarang}
                placeholder="Contoh: Olah lahan / sewa mesin / ajir"
              />

              <Text style={styles.label}>Kaitkan ke petikan (opsional)</Text>
              <Text style={styles.muted}>Pilih jika biaya ini khusus untuk satu petikan. Biaya yang tidak dipilih tetap masuk estimasi umum antarpetikan.</Text>
              <View style={styles.chipRow}>
                <TouchableOpacity style={[styles.chip, !keluarPetikanId && styles.chipActive]} onPress={() => setKeluarPetikanId(null)}>
                  <Text style={[styles.chipText, !keluarPetikanId && styles.chipTextActive]}>Biaya umum</Text>
                </TouchableOpacity>
                {petikanList.map((p, i) => (
                  <TouchableOpacity key={p.id} style={[styles.chip, keluarPetikanId === p.id && styles.chipActive]} onPress={() => setKeluarPetikanId(p.id)}>
                    <Text style={[styles.chipText, keluarPetikanId === p.id && styles.chipTextActive]}>{formatTanggalNota(p.tanggal, true)} · petikan {petikanList.length - i} · {p.kg} kg</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Pilih Pekerja (opsional, terhubung ke Absensi & Hutang)</Text>
              <View style={styles.chipRow}>
                {pekerjaList.map((p) => {
                  const dipilih = keluarPekerjaIds.includes(p.id);
                  return (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.chip, dipilih && styles.chipActive]}
                      onPress={() =>
                        setKeluarPekerjaIds((prev) =>
                          dipilih ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                        )
                      }
                    >
                      <Text style={[styles.chipText, dipilih && styles.chipTextActive]}>
                        {p.nama}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {keluarPekerjaIds.length > 0 && (
                <View style={styles.subBox}>
                  <Text style={styles.label}>Lama Bekerja (hari)</Text>
                  <TextInput
                    style={styles.input}
                    value={keluarLamaHari}
                    onChangeText={setKeluarLamaHari}
                    placeholder="1"
                    keyboardType="decimal-pad"
                  />
                  <Text style={styles.label}>Upah per Orang (Rp)</Text>
                  <TextInput
                    style={styles.input}
                    value={keluarUpahPerOrang}
                    onChangeText={(t) => setKeluarUpahPerOrang(formatInputRibuan(t))}
                    placeholder="55.000"
                    keyboardType="numeric"
                  />
                  <Text style={styles.label}>Biaya Rokok / Makan (Rp, opsional)</Text>
                  <TextInput
                    style={styles.input}
                    value={keluarBiayaTambahan}
                    onChangeText={(t) => setKeluarBiayaTambahan(formatInputRibuan(t))}
                    placeholder="Contoh: 30.000"
                    keyboardType="numeric"
                  />
                  <Text style={styles.label}>Status Bayar Upah</Text>
                  <View style={styles.chipRow}>
                    {(
                      [
                        { key: "sudah", label: "Sudah Dibayar (Tunai)" },
                        { key: "belum", label: "Belum Dibayar (Tempo/Hutang)" },
                      ] as const
                    ).map((st) => (
                      <TouchableOpacity
                        key={st.key}
                        style={[styles.chip, keluarStatusBayarUpah === st.key && styles.chipActive]}
                        onPress={() => setKeluarStatusBayarUpah(st.key)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            keluarStatusBayarUpah === st.key && styles.chipTextActive,
                          ]}
                        >
                          {st.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={[styles.label, { marginTop: 8, color: warna.hijauGelap }]}>
                    Total Upah ({keluarPekerjaIds.length} org):{" "}
                    {formatRupiah(
                      hitungRincianPengeluaranOps({
                        jumlahPekerja: keluarPekerjaIds.length,
                        lamaHari: Number(keluarLamaHari.replace(",", ".") || "0"),
                        upahPerOrang: Number(keluarUpahPerOrang.replace(/\D/g, "") || "0"),
                        biayaTambahan: Number(keluarBiayaTambahan.replace(/\D/g, "") || "0"),
                      }).totalUpah,
                    )}
                  </Text>
                </View>
              )}

              <Text style={styles.label}>
                {keluarPekerjaIds.length > 0
                  ? "Biaya Sewa / Barang Lainnya (Rp, opsional)"
                  : "Total biaya (Rp)"}
              </Text>
              <TextInput
                style={styles.input}
                value={keluarTotalStr}
                onChangeText={(t) => setKeluarTotalStr(formatInputRibuan(t))}
                placeholder="Contoh: 150.000"
                keyboardType="numeric"
              />
              <Text style={styles.label}>Sumber dana</Text>
              <View style={styles.chipRow}>
                {(["kas", "cadangan"] as const).map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.chip, keluarSumber === s && styles.chipActive]}
                    onPress={() => setKeluarSumber(s)}
                  >
                    <Text style={[styles.chipText, keluarSumber === s && styles.chipTextActive]}>
                      {s === "cadangan" ? "Cadangan" : "Kas"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {keluarSumber === "cadangan" ? renderAkunCadangan() : null}
              {keluarSumber === "kas" && keluarBiayaStatusBayar === "sudah" && (
                <>
                  <Text style={styles.label}>Biaya admin (Rp, opsional)</Text>
                  <TextInput style={styles.input} value={opsAdminStr} onChangeText={(t) => setOpsAdminStr(formatInputRibuan(t))} keyboardType="numeric" placeholder="0" />
                  <Text style={styles.muted}>Admin dibayar dari akun yang dipilih pada bagian pembayaran.</Text>
                </>
              )}
              {keluarSumber === "kas" ? (
                opsParts.length === 0 ? (
                  <>{renderAkunPicker()}
                    <TouchableOpacity style={styles.chip} onPress={() => setOpsParts([bagianBaru(), bagianBaru()])}>
                      <Text style={styles.chipText}>Bagi pembayaran ke beberapa akun</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <View style={styles.subBox}>
                    <BagianAkun value={opsParts} onChange={setOpsParts} akun={akunList} izinkanCadangan onKelolaAkunDana={onBukaAkunDana} siklusId={siklusId}
                      total={(keluarBiayaStatusBayar === "sudah" ? Number(keluarTotalStr.replace(/\D/g, "") || 0) : 0) +
                        (keluarPekerjaIds.length ? (keluarStatusBayarUpah === "sudah" ? hitungRincianPengeluaranOps({
                          jumlahPekerja: keluarPekerjaIds.length, lamaHari: Number(keluarLamaHari.replace(",", ".") || 0),
                          upahPerOrang: Number(keluarUpahPerOrang.replace(/\D/g, "") || 0), biayaTambahan: 0,
                        }).totalUpah : 0) + (keluarBiayaStatusBayar === "sudah" ? Number(keluarBiayaTambahan.replace(/\D/g, "") || 0) : 0) : 0) + Number(opsAdminStr.replace(/\D/g, "") || 0)} />
                    <TouchableOpacity style={styles.chip} onPress={() => setOpsParts([])}><Text style={styles.chipText}>Gunakan satu akun</Text></TouchableOpacity>
                  </View>
                )
              ) : null}
              {(() => {
                const rincianX = hitungRincianPengeluaranOps({
                  jumlahPekerja: keluarPekerjaIds.length,
                  lamaHari: Number(keluarLamaHari.replace(",", ".") || "0"),
                  upahPerOrang: Number(keluarUpahPerOrang.replace(/\D/g, "") || "0"),
                  biayaTambahan: Number(keluarBiayaTambahan.replace(/\D/g, "") || "0"),
                });
                const manualX = Number(keluarTotalStr.replace(/\D/g, "") || "0");
                const totalBayar =
                  (keluarBiayaStatusBayar === "sudah" ? manualX : 0) +
                  (keluarPekerjaIds.length > 0
                    ? (keluarBiayaStatusBayar === "sudah" ? rincianX.biayaTambahan : 0) +
                      (keluarStatusBayarUpah === "sudah" ? rincianX.totalUpah : 0)
                    : 0);
                if (totalBayar <= 0) return null;
                if (keluarSumber === "cadangan") {
                  return (
                    <Text
                      style={{
                        marginTop: 6,
                        fontSize: 12,
                        color:
                          saldoCadOps !== null && totalBayar > saldoCadOps ? warna.merah : warna.hijau,
                      }}
                    >
                      Saldo cadangan: {saldoCadOps !== null ? formatRupiah(saldoCadOps) : "..."}
                      {saldoCadOps !== null && totalBayar > saldoCadOps
                        ? " — MELEBIHI SALDO!"
                        : ""}
                    </Text>
                  );
                }
                const akunTerpilih =
                  pengMetode === "tunai"
                    ? null
                    : akunList.find((a) => a.id === (pengAkunId ?? akunDefault(pengMetode)));
                const saldoKas =
                  pengMetode === "tunai"
                    ? akunList
                        .filter((a) => a.jenis === "kas")
                        .reduce((s, a) => s + Number(a.saldo ?? 0), 0)
                    : Number(akunTerpilih?.saldo ?? 0);
                return (
                  <Text
                    style={{
                      marginTop: 6,
                      fontSize: 12,
                      color: totalBayar > saldoKas ? warna.merah : warna.hijau,
                    }}
                  >
                    Saldo {pengMetode === "tunai" ? "kas" : akunTerpilih?.nama ?? "rekening"}:{" "}
                    {formatRupiah(saldoKas)}
                    {totalBayar > saldoKas ? " — MELEBIHI SALDO!" : ""}
                  </Text>
                );
              })()}
              <Text style={styles.label}>Status Pembayaran Biaya Barang/Jasa</Text>
              <View style={styles.chipRow}>
                {([
                  { key: "sudah", label: "Sudah Dibayar" },
                  { key: "belum", label: "Belum Dibayar (Hutang)" },
                ] as const).map((status) => (
                  <TouchableOpacity
                    key={status.key}
                    style={[styles.chip, keluarBiayaStatusBayar === status.key && styles.chipActive]}
                    onPress={() => setKeluarBiayaStatusBayar(status.key)}
                  >
                    <Text style={[styles.chipText, keluarBiayaStatusBayar === status.key && styles.chipTextActive]}>
                      {status.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {keluarBiayaStatusBayar === "belum" ? (
                <TextInput
                  style={styles.input}
                  value={keluarBiayaPihak}
                  onChangeText={setKeluarBiayaPihak}
                  placeholder="Pihak yang ditagih (wajib untuk hutang)"
                />
              ) : null}
              <View style={styles.rowBtns}>
                <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={() => setMode(null)}>
                  <Text style={styles.cancelBtnText}>Batal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, styles.flexBtn]}
                  onPress={() => {
                    const rincian = hitungRincianPengeluaranOps({
                      jumlahPekerja: keluarPekerjaIds.length,
                      lamaHari: Number(keluarLamaHari.replace(",", ".") || "0"),
                      upahPerOrang: Number(keluarUpahPerOrang.replace(/\D/g, "") || "0"),
                      biayaTambahan: Number(keluarBiayaTambahan.replace(/\D/g, "") || "0"),
                    });
                    const totalManual = Number(keluarTotalStr.replace(/\D/g, "") || "0");
                    setDoubleCheck({
                      judul: "Konfirmasi Pengeluaran Operasional",
                      baris: [
                        `Kegiatan: ${keluarBarang.trim() || "Operasional Lapangan"}`,
                        `Alokasi biaya: ${keluarPetikanId ? `Petikan ${petikanList.find((p) => p.id === keluarPetikanId)?.tanggal ?? ""}` : "Umum (estimasi antarpetikan)"}`,
                        `Pekerja: ${keluarPekerjaIds.length} org | Total Upah: ${formatRupiah(rincian.totalUpah)} (${keluarStatusBayarUpah === "belum" ? "Tempo/Hutang" : "Tunai"})`,
                        `Rokok/Makan: ${formatRupiah(rincian.biayaTambahan)}`,
                        `Biaya Barang/Sewa: ${formatRupiah(totalManual)}`,
                        `Status Biaya Barang/Jasa: ${keluarBiayaStatusBayar === "belum" ? `Belum Dibayar (Hutang ke ${keluarBiayaPihak.trim() || "Belum diisi"})` : `Sudah Dibayar (${keluarSumber})`}`,
                        `Status Upah: ${keluarPekerjaIds.length > 0 ? (keluarStatusBayarUpah === "belum" ? "Belum Dibayar (dicatat di absensi)" : "Sudah Dibayar") : "Tidak ada pekerja"}`,
                      ],
                      onConfirm: simpanPengeluaranOps,
                    });
                  }}
                  disabled={saving}
                >
                  <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
      {/* Modal Terima Pembayaran Piutang */}
      <Modal visible={piuBayar !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Terima Pembayaran Piutang</Text>
            <Text style={styles.muted}>
              {piuBayar?.pembeli} · Tagihan {formatRupiah(piuBayar?.jumlah ?? 0)} · Sisa{" "}
              {formatRupiah((piuBayar?.jumlah ?? 0) - (piuBayar?.terbayar ?? 0))}
            </Text>
            {piuParts.map((part, idx) => {
              return (
                <View key={idx} style={[styles.subBox, { marginTop: 10 }]}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={styles.label}>Pembayaran {idx + 1}</Text>
                    {piuParts.length > 1 ? (
                      <TouchableOpacity onPress={() => setPiuParts((prev) => prev.filter((_, i) => i !== idx))}>
                        <Text style={{ color: warna.merah, fontWeight: "700", fontSize: 13 }}>Hapus</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <TextInput
                    style={styles.input}
                    value={part.jumlahStr}
                    onChangeText={(t) => updatePart(idx, { jumlahStr: formatInputRibuan(t) })}
                    placeholder="Jumlah (Rp)"
                    keyboardType="numeric"
                  />
                  <View style={[styles.chipRow, { marginTop: 6 }]}>
                    {(["tunai", "transfer"] as const).filter((m) => akunUntukMetode(m).length > 0).map((m) => (
                      <TouchableOpacity
                        key={m}
                        style={[styles.chip, part.metode === m && styles.chipActive]}
                        onPress={() => updatePart(idx, { metode: m, akunId: akunDefault(m) })}
                      >
                        <Text style={[styles.chipText, part.metode === m && styles.chipTextActive]}>
                          {m === "tunai" ? "Tunai" : "Transfer"}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {akunUntukMetode(part.metode).length > 0 ? (
                    <View style={[styles.chipRow, { marginTop: 6 }]}>
                      {akunUntukMetode(part.metode).map((a) => (
                        <TouchableOpacity
                          key={a.id}
                          style={[styles.chip, part.akunId === a.id && styles.chipActive]}
                          onPress={() => updatePart(idx, { akunId: a.id })}
                        >
                          <Text style={[styles.chipText, part.akunId === a.id && styles.chipTextActive]}>
                            {a.nama}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  ) : (
                    <>
                      <Text style={[styles.muted, { marginTop: 6 }]}>
                        {part.metode === "tunai"
                          ? "Belum ada akun Kas Tunai."
                          : "Belum ada rekening Bank/E-Wallet terdaftar."}
                      </Text>
                      {onBukaAkunDana ? (
                        <TouchableOpacity
                          style={[styles.secondaryBtn, { marginTop: 6 }]}
                          onPress={onBukaAkunDana}
                        >
                          <Text style={styles.secondaryBtnText}>＋ Tambah Akun Dana</Text>
                        </TouchableOpacity>
                      ) : null}
                    </>
                  )}
                </View>
              );
            })}
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
              <Text style={styles.muted}>
                Total dibayar: {formatRupiah(piuParts.reduce((a, p) => a + Number(p.jumlahStr.replace(/\D/g, "") || "0"), 0))} / Sisa {formatRupiah((piuBayar?.jumlah ?? 0) - (piuBayar?.terbayar ?? 0))}
              </Text>
              {piuParts.length < 3 ? (
                <TouchableOpacity
                  style={[styles.secondaryBtn, { paddingHorizontal: 12, minHeight: 36 }]}
                  onPress={() => setPiuParts((prev) => [...prev, partBaru(0)])}
                >
                  <Text style={styles.secondaryBtnText}>+ Bayar Terpisah</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <Text style={[styles.muted, { marginTop: 8 }]}>
              Pembayaran dicatat sebagai kas masuk. Kalau belum lunas penuh, sisa tetap menjadi piutang.
            </Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: warna.teksPudar2 }]}
                onPress={() => setPiuBayar(null)}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.teksLembut }]}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: saving ? warna.nonaktif : warna.hijau }]}
                onPress={simpanPelunasanPiutang}
                disabled={saving}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.putih }]}>
                  {saving ? "Menyimpan..." : "Simpan Pembayaran"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Double Check Konfirmasi Akhir */}
      <Modal visible={doubleCheck !== null} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>{doubleCheck?.judul ?? "Konfirmasi"}</Text>
            <View style={{ gap: 6, marginVertical: 10 }}>
              {(doubleCheck?.baris ?? []).map((b, idx) => (
                <Text key={idx} style={styles.muted}>
                  • {b}
                </Text>
              ))}
            </View>
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setDoubleCheck(null)}
              >
                <Text style={styles.cancelBtnText}>Periksa Ulang</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={async () => {
                  const fn = doubleCheck?.onConfirm;
                  setDoubleCheck(null);
                  if (fn) await fn();
                }}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>
                  {saving ? "Menyimpan..." : "Ya, Simpan"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {modalTtd}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  center: { padding: 32, alignItems: "center", gap: 8 },
  grid: { gap: 10 },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  subBox: {
    backgroundColor: warna.latar,
    borderRadius: 10,
    padding: 10,
    gap: 6,
    marginBottom: 6,
  },
  menuCard: {
    minHeight: 52,
    backgroundColor: warna.putih,
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: warna.garis,
  },
  menuCardText: { fontSize: 16, fontWeight: "600", color: warna.teks },
  badgeKetinggalan: {
    position: "absolute",
    top: 6,
    right: 8,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 5,
    backgroundColor: warna.merah,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeKetinggalanText: { color: warna.putih, fontSize: 12, fontWeight: "800" },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: warna.hijauTua, marginTop: 4 },
  label: { fontSize: 14, color: warna.teksPudar, marginBottom: 4, marginTop: 6 },
  linkText: { fontSize: 14, color: warna.hijauTua, fontWeight: "600" },
  value: { fontSize: 18, fontWeight: "600", color: warna.teks },
  muted: { fontSize: 14, color: warna.teksPudar2, marginTop: 4 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 8 },
  flexBtn: { flex: 1, minWidth: 0 },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: warna.hijauTua,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  primaryBtnText: { color: warna.putih, fontSize: 16, fontWeight: "700" },
  secondaryBtn: {
    minHeight: 48,
    backgroundColor: warna.putih,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: warna.hijau,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  secondaryBtnText: { color: warna.hijau, fontSize: 16, fontWeight: "700" },
  cancelBtn: {
    minHeight: 48,
    backgroundColor: warna.abuMuda,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  cancelBtnText: { color: warna.teksLembut, fontSize: 16, fontWeight: "600" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: warna.latarModal,
    justifyContent: "center",
    alignItems: "center",
    padding: 8,
  },
  modalCard: {
    width: "100%",
    maxWidth: 760,
    maxHeight: "92%",
    backgroundColor: warna.putih,
    borderRadius: 16,
    padding: 20,
    gap: 4,
  },
  modalScroll: {
    flexGrow: 0,
  },
  hstBadge: {
    alignSelf: "flex-start",
    backgroundColor: warna.oranyePucat,
    color: warna.oranyeTua,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginVertical: 4,
    fontSize: 13,
    fontWeight: "700",
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: warna.abu_FAFAFA,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    backgroundColor: warna.putih,
  },
  chipActive: { backgroundColor: warna.hijau, borderColor: warna.hijau },
  chipText: { fontSize: 14, color: warna.teksLembut },
  chipTextActive: { color: warna.putih, fontWeight: "700" },
});
