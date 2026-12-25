import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  hitungKeluarCadangan,
  hitungOmzetPetikan,
  hitungNotaPembelianProporsional,
  hitungRincianPengeluaranOps,
  hitungStokProduk,
  hitungTotalPembelian,
  validasiPemakaianStok,
} from "@cabai/core";
import { fetchAkunDana, type AkunDana } from "../lib/akun";
import { formatHst, formatInputRibuan, formatRupiah } from "../lib/format";
import { konfirmasiSimpan } from "../lib/konfirmasi";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { getErrMsg, getPenggunaId, hitungHst, makeUuid, todayIso } from "../lib/utils";
import { KameraCapModal } from "../components/KameraCapModal";

type ModeForm = null | "beli" | "aplikasi" | "petik" | "pengamatan" | "produk_detail" | "pengeluaran";
type JenisAplikasi = "semprot" | "kocor" | "pupuk_dasar" | "pupuk_susulan";
type Cuaca = "cerah" | "mendung" | "hujan" | "angin_kencang";

const PILIHAN_SATUAN = ["ml", "liter", "gr", "kg", "botol", "pcs"] as const;
const DEFAULT_GRADES = ["A", "B", "C", "PL"] as const;

interface ProdukRow {
  id: string;
  nama: string;
  satuan_default: string;
  jenis: "pupuk" | "kocor" | "semprot" | "lain";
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
  sumber: "kas" | "cadangan";
  metode: "tunai" | "transfer";
  akunId: string | null;
}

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
  const [petakList, setPetakList] = useState<PetakRow[]>([]);
  const [pekerjaList, setPekerjaList] = useState<PekerjaRow[]>([]);
  const [stokMap, setStokMap] = useState<Record<string, number>>({});
  const [stokDetail, setStokDetail] = useState<Record<string, { masuk: number; keluar: number }>>({});
  const [petikanList, setPetikanList] = useState<PetikanRow[]>([]);
  const [piutangList, setPiutangList] = useState<PiutangRow[]>([]);
  const [aplikasiList, setAplikasiList] = useState<AplikasiRow[]>([]);

  const [mode, setMode] = useState<ModeForm>(null);
  const [saving, setSaving] = useState(false);
  const [cariProduk, setCariProduk] = useState("");
  const [tabDaftar, setTabDaftar] = useState<"stok" | "petikan" | "aktivitas">("stok");

  // Form Beli
  const [beliProdukId, setBeliProdukId] = useState("");
  const [produkBaruNama, setProdukBaruNama] = useState("");
  const [produkBaruSatuan, setProdukBaruSatuan] = useState("ml");
  const [produkBaruJenis, setProdukBaruJenis] = useState<"pupuk" | "kocor" | "semprot" | "lain">("semprot");
  const [showTambahProduk, setShowTambahProduk] = useState(false);
  const [supplier, setSupplier] = useState("");
  const [beliJumlah, setBeliJumlah] = useState("");
  const [beliIsiKemasan, setBeliIsiKemasan] = useState("1");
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

  // Upah pekerja & sumber dana aktivitas
  const [appUpahPekerjaIds, setAppUpahPekerjaIds] = useState<string[]>([]);
  const [appUpahNilai, setAppUpahNilai] = useState<Record<string, string>>({});
  const [appUpahStatus, setAppUpahStatus] = useState<"sudah" | "belum">("belum");
  const [appUpahHariStr, setAppUpahHariStr] = useState("1");
  const [appSumber, setAppSumber] = useState<"kas" | "cadangan">("kas");
  const [appMetode, setAppMetode] = useState<"tunai" | "transfer">("tunai");
  const [appAkunId, setAppAkunId] = useState<string | null>(null);

  // Form Petik
  const [petikKg, setPetikKg] = useState("");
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
  const [petikPekerjaIds, setPetikPekerjaIds] = useState<string[]>([]);
  const [petikPetakId, setPetikPetakId] = useState<string | null>(null);
  const [petikUpahStatus, setPetikUpahStatus] = useState<"sudah" | "belum">("belum");
  const [petikPiutang, setPetikPiutang] = useState(false);
  const [petikJatuhTempoHari, setPetikJatuhTempoHari] = useState<number | null>(null);
  const [piuBayar, setPiuBayar] = useState<PiutangRow | null>(null);
  const [piuParts, setPiuParts] = useState<PiuPart[]>([]);
  const [akunList, setAkunList] = useState<AkunDana[]>([]);

  // Form Pengamatan
  const [obsJenis, setObsJenis] = useState<"pertumbuhan" | "hama" | "penyakit">("hama");
  const [obsTingkat, setObsTingkat] = useState<"ringan" | "sedang" | "berat">("ringan");
  const [obsPetakId, setObsPetakId] = useState<string | null>(null);
  const [obsTindakan, setObsTindakan] = useState("");
  const [obsJumlahMati, setObsJumlahMati] = useState("");
  const [obsBukti, setObsBukti] = useState("");

  // Form Pengeluaran Operasional (olah lahan, sewa mesin, dll.)
  const [keluarKategori, setKeluarKategori] = useState<
    "bibit" | "pupuk_dasar" | "pupuk_susulan" | "pupuk_daun" | "obat" | "tenaga_kerja" | "lain"
  >("lain");
  const [keluarBarang, setKeluarBarang] = useState("");
  const [keluarTotalStr, setKeluarTotalStr] = useState("");
  const [keluarSumber, setKeluarSumber] = useState<"kas" | "cadangan">("kas");
  const [keluarPekerjaIds, setKeluarPekerjaIds] = useState<string[]>([]);
  const [keluarLamaHari, setKeluarLamaHari] = useState("0.5");
  const [keluarUpahPerOrang, setKeluarUpahPerOrang] = useState("55.000");
  const [keluarBiayaTambahan, setKeluarBiayaTambahan] = useState("");
  const [keluarStatusBayarUpah, setKeluarStatusBayarUpah] = useState<"sudah" | "belum">("sudah");

  // Akun kas untuk semua pengeluaran di screen ini (opsional, default otomatis)
  const [pengMetode, setPengMetode] = useState<"tunai" | "transfer">("tunai");
  const [pengAkunId, setPengAkunId] = useState<string | null>(null);

  // Detail / Edit Produk & Koreksi Stok
  const [selectedProduk, setSelectedProduk] = useState<ProdukRow | null>(null);
  const [editProdNama, setEditProdNama] = useState("");
  const [editProdSatuan, setEditProdSatuan] = useState("");
  const [editProdJenis, setEditProdJenis] = useState<"pupuk" | "kocor" | "semprot" | "lain">("semprot");
  const [koreksiArah, setKoreksiArah] = useState<"tambah" | "kurangi">("kurangi");
  const [koreksiJumlah, setKoreksiJumlah] = useState("");
  const [koreksiAlasan, setKoreksiAlasan] = useState("");
  const [koreksiError, setKoreksiError] = useState<string | null>(null);

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      let aktif: { id: string; nama: string; tanggal_mulai: string } | null = null;
      if (siklusIdProp) {
        const { data: siklusList } = await supabase
          .from("siklus")
          .select("id, nama, tanggal_mulai")
          .eq("id", siklusIdProp)
          .is("ditutup_at", null)
          .limit(1);
        aktif = siklusList?.[0] ?? null;
      }
      if (!aktif) {
        aktif = await fetchSiklusAktif<{ id: string; nama: string; tanggal_mulai: string }>("id, nama, tanggal_mulai");
      }
      const aktifId = aktif?.id ?? null;
      setSiklusId(aktifId);
      setTanggalTanam(aktif?.tanggal_mulai ?? null);
      setHst(hitungHst(aktif?.tanggal_mulai));
      setSiklusNama(aktif?.nama ?? "");

      const { data: prodData, error: errP } = await supabase
        .from("produk")
        .select("id, nama, satuan_default, jenis")
        .is("deleted_at", null)
        .order("nama", { ascending: true });
      if (errP) throw errP;
      setProdukList(prodData ?? []);

      if (!aktifId) return;

      const [{ data: beliData }, { data: appData }, { data: petData }, { data: piuData }, { data: pelData }, { data: ptkData }, { data: pekData }] =
        await Promise.all([
          supabase.from("pembelian").select("produk_id, jumlah").eq("siklus_id", aktifId),
          supabase.from("aplikasi").select("id, tanggal, jenis, produk_id, jumlah_habis, cuaca, catatan").eq("siklus_id", aktifId).order("tanggal", { ascending: false }).limit(10),
          supabase
            .from("petikan")
            .select("id, tanggal, kg, grade, harga_per_kg, omzet, pembeli, petak_id, petak:petak_id(nama)")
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
            .order("nama", { ascending: true }),
          supabase
            .from("pekerja")
            .select("id, nama, upah_default")
            .eq("siklus_id", aktifId)
            .is("deleted_at", null)
            .order("nama", { ascending: true }),
        ]);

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
      fetchAkunDana()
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
      setPetakList(ptkData ?? []);
      setPekerjaList(
        (pekData ?? []).map((p: any) => ({
          id: p.id,
          nama: p.nama ?? "Pekerja",
          upah_default: Number(p.upah_default ?? 0),
        })),
      );
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data operasional."));
    } finally {
      setLoading(false);
    }
  }, [siklusIdProp]);

  useEffect(() => {
    muatData();
  }, [muatData]);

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
          satuan_default: produkBaruSatuan.trim() || "pcs",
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
      Alert.alert("Gagal", getErrMsg(e, "Gagal menambah produk."));
    }
      },
    );
  }

  function tambahItemKeNota() {
    const jumlahKemasan = Number(beliJumlah.replace(",", "."));
    const isiPerKemasan = Number(beliIsiKemasan.replace(",", ".") || "1");
    const hargaPerKemasan = Number(beliHargaStr.replace(/\D/g, "") || "0");
    const produk = produkList.find((p) => p.id === beliProdukId);
    if (!produk) {
      Alert.alert("Validasi", "Pilih produk terlebih dahulu.");
      return;
    }
    if (!Number.isFinite(jumlahKemasan) || jumlahKemasan <= 0) {
      Alert.alert("Validasi", "Jumlah kemasan harus lebih dari 0.");
      return;
    }
    setNotaItems((prev) => [
      ...prev,
      {
        produkId: produk.id,
        produkNama: produk.nama,
        satuan: produk.satuan_default,
        jumlahKemasan,
        isiPerKemasan: isiPerKemasan > 0 ? isiPerKemasan : 1,
        hargaPerKemasan,
      },
    ]);
    setBeliJumlah("");
    setBeliIsiKemasan("1");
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

    const multi = parts.length > 1;
    const kelompokId = makeUuid();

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
      setBeliIsiKemasan("1");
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

  async function simpanAplikasi() {
    if (!siklusId) return;
    if (!appPetakId) {
      Alert.alert("Wajib pilih lahan", "Pilih petak/lahan terlebih dahulu sebelum mencatat aktivitas.");
      return;
    }

    const daftarSimpan: MixItem[] = [...mixItems];
    const produk = produkList.find((p) => p.id === appProdukId);
    const jumlahInput = Number(appJumlahHabis.replace(",", ".") || "0");
    if (produk && jumlahInput > 0) {
      const cek = validasiPemakaianStok(stokMap[produk.id] ?? 0, jumlahInput);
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

    const hariUpah = Number(appUpahHariStr.replace(",", ".") || "0");
    if (appUpahPekerjaIds.length > 0 && (!Number.isFinite(hariUpah) || hariUpah <= 0)) {
      Alert.alert("Validasi", "Lama kerja upah harus lebih dari 0 hari.");
      return;
    }

    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const catatanGabung = [
        hst !== null ? `HST ${hst}` : "",
        appCatatan.trim(),
      ]
        .filter(Boolean)
        .join(" · ");

      const rows = daftarSimpan.map((item) => ({
        id: makeUuid(),
        siklus_id: siklusId,
        tanggal: todayIso(),
        jenis: jenisAplikasi,
        petak_id: appPetakId,
        pekerja_id: appPekerjaId, // Simpan ID pekerja, bukan hanya nama
        produk_id: item.produkId,
        dosis: item.dosis,
        satuan_dosis: appSatuanDosis.trim() || null,
        volume_air_liter: item.volumeAir,
        jumlah_habis: item.jumlahHabis,
        cuaca: appCuaca,
        catatan: catatanGabung || null,
        created_by: penggunaId,
      }));

      const { error } = await supabase.from("aplikasi").insert(rows);
      if (error) throw error;

      // Catat ke pengingat_log untuk setiap jenis aktivitas
      const jenisMap: Record<string, string> = {
        semprot: "semprot_darurat",
        kocor: "kocor",
        pupuk_dasar: "pupuk_dasar",
        pupuk_susulan: "pupuk_susulan",
      };
      const jenisPengingat = jenisMap[jenisAplikasi] || jenisAplikasi;

      for (const item of daftarSimpan) {
        await supabase.from("pengingat_log").insert({
          siklus_id: siklusId,
          tanggal: todayIso(),
          jenis: jenisPengingat,
          petak_id: appPetakId,
          aktivitas_id: item.produkId ? null : null, // TODO: link ke aplikasi id
          catatan: `Via CatatScreen - ${item.nama}`,
        });
      }

      const biayaLain = Number(appBiayaLainStr.replace(/\D/g, "") || "0");
      if (biayaLain > 0) {
        await supabase.from("pengeluaran").insert({
          id: makeUuid(),
          siklus_id: siklusId,
          tanggal: todayIso(),
          kategori: "lain",
          barang_jasa: appBiayaLainKet.trim() || `Konsumsi ${jenisAplikasi}`,
          total: biayaLain,
          sumber_dana: appSumber,
          status_anggaran: "dalam_pagu",
          ...appKasFields(),
          created_by: penggunaId,
        });
      }

      // Catat biaya tambahan detail (kopi/rokok/makan/BBM)
      const biayaDetail = [
        { nama: "Kopi", nilai: Number(appBiayaKopiStr.replace(/\D/g, "") || "0") },
        { nama: "Rokok", nilai: Number(appBiayaRokokStr.replace(/\D/g, "") || "0") },
        { nama: "Makan", nilai: Number(appBiayaMakanStr.replace(/\D/g, "") || "0") },
        { nama: "BBM", nilai: Number(appBiayaBbmStr.replace(/\D/g, "") || "0") },
      ].filter((b) => b.nilai > 0);

      if (biayaDetail.length > 0) {
        await supabase.from("pengeluaran").insert(
          biayaDetail.map((b) => ({
            id: makeUuid(),
            siklus_id: siklusId,
            tanggal: todayIso(),
            kategori: "lain",
            barang_jasa: `${b.nama} - ${jenisAplikasi}`,
            total: b.nilai,
            sumber_dana: appSumber,
            status_anggaran: "dalam_pagu",
            ...appKasFields(),
            created_by: penggunaId,
          })),
        );
      }

      // Upah pekerja untuk aktivitas ini
      const upahRows = appUpahPekerjaIds
        .map((pid) => ({
          pekerja_id: pid,
          upah: Number((appUpahNilai[pid] ?? "").replace(/\D/g, "") || "0"),
        }))
        .filter((u) => u.upah > 0);

      let totalUpahAktivitas = 0;
      if (upahRows.length > 0) {
        totalUpahAktivitas = upahRows.reduce((s, u) => s + u.upah, 0);
        const petakNamaAktivitas = petakList.find((p) => p.id === appPetakId)?.nama ?? "";
        const { error: errAbs } = await supabase.from("absensi").insert(
          upahRows.map((u) => ({
            id: makeUuid(),
            siklus_id: siklusId,
            pekerja_id: u.pekerja_id,
            petak_id: appPetakId,
            tanggal: todayIso(),
            jenis_kegiatan: jenisAplikasi,
            kegiatan: `${jenisAplikasi} ${petakNamaAktivitas}`.trim(),
            jumlah_hari: Number(appUpahHariStr.replace(",", ".") || "1"),
            upah: u.upah,
            status_bayar: appUpahStatus === "sudah" ? "lunas" : "belum",
            created_by: penggunaId,
          })),
        );
        if (errAbs) throw errAbs;

        if (appUpahStatus === "sudah") {
          const { error: errPeng } = await supabase.from("pengeluaran").insert({
            id: makeUuid(),
            siklus_id: siklusId,
            tanggal: todayIso(),
            kategori: "tenaga_kerja",
            barang_jasa: `Upah ${upahRows.length} pekerja (${jenisAplikasi})`,
            total: totalUpahAktivitas,
            sumber_dana: appSumber,
            status_anggaran: "dalam_pagu",
            ...appKasFields(),
            created_by: penggunaId,
          });
          if (errPeng) throw errPeng;
        }
      }

      // Potong saldo cadangan bila sumber dana = cadangan
      const totalBiayaAktivitas =
        biayaLain +
        biayaDetail.reduce((s, b) => s + b.nilai, 0) +
        (appUpahStatus === "sudah" ? totalUpahAktivitas : 0);
      if (appSumber === "cadangan") {
        await catatMutasiKeluarCadangan(totalBiayaAktivitas, `Pengeluaran aktivitas ${jenisAplikasi}`);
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
      setAppUpahPekerjaIds([]);
      setAppUpahNilai({});
      setAppUpahStatus("belum");
      setAppUpahHariStr("1");
      setAppSumber("kas");
      setAppMetode("tunai");
      setAppAkunId(null);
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
    if (!petikPetakId) {
      Alert.alert("Wajib pilih lahan", "Pilih petak/lahan terlebih dahulu sebelum mencatat petikan.");
      return;
    }
    const kg = Number(petikKg.replace(",", "."));
    const hargaPerKg = Number(petikHargaStr.replace(/\D/g, "") || "0");
    if (!Number.isFinite(kg) || kg <= 0) {
      Alert.alert("Validasi", "Berat panen (kg) harus lebih dari 0.");
      return;
    }
    const omzet = hitungOmzetPetikan(kg, hargaPerKg);
    const petikanId = makeUuid();

    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const { error } = await supabase.from("petikan").insert({
        id: petikanId,
        siklus_id: siklusId,
        petak_id: petikPetakId,
        tanggal: todayIso(),
        kg,
        grade: petikGrade.trim() || null,
        harga_per_kg: hargaPerKg,
        pembeli: petikPembeli.trim() || null,
        created_by: penggunaId,
      });
      if (error) throw error;

      if (petikPiutang && omzet > 0) {
        const jatuhTempo = petikJatuhTempoHari
          ? new Date(Date.now() + petikJatuhTempoHari * 86400000).toISOString().slice(0, 10)
          : null;
        const { error: errPiu } = await supabase.from("penjualan_piutang").insert({
          id: makeUuid(),
          siklus_id: siklusId,
          petikan_id: petikanId,
          pembeli: petikPembeli.trim() || "Pembeli",
          jumlah: omzet,
          jatuh_tempo: jatuhTempo,
          status: "belum",
        });
        if (errPiu) throw errPiu;
      } else if (omzet > 0) {
        // Penjualan tunai: catat uang masuk ke kas (non-fatal bila tabel belum ada)
        const { error: errKas } = await supabase.from("kas_masuk").insert({
          id: makeUuid(),
          siklus_id: siklusId,
          tanggal: todayIso(),
          sumber: "penjualan_tunai",
          referensi_id: petikanId,
          jumlah: omzet,
          metode: pengMetode,
          akun_id: pengAkunId ?? akunDefault(pengMetode),
          keterangan: `Penjualan tunai ${petikKg} kg`,
          created_by: penggunaId,
        });
        if (errKas) console.warn("kas_masuk gagal (migration 0008?):", errKas.message);
      }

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

      if (biayaPanenItems.length > 0) {
        const tanggal = todayIso();
        const { error: errBiaya } = await supabase.from("pengeluaran").insert(
          biayaPanenItems.map((b) => ({
            id: makeUuid(),
            siklus_id: siklusId,
            tanggal,
            kategori: b.kat,
            barang_jasa: `${b.nama} (Panen ${petikKg} kg)`,
            total: b.nilai,
            sumber_dana: petikSumberDana,
            status_anggaran: "dalam_pagu",
            ...(petikSumberDana === "kas" ? akunFields() : {}),
            created_by: penggunaId,
          })),
        );
        if (errBiaya) throw errBiaya;
      }

      if (petikPekerjaIds.length > 0) {
        const tanggal = todayIso();
        const bPetik = Number(petikBiayaPetik.replace(/\D/g, "") || "0");
        const upahPerOrg = bPetik > 0 ? Math.round(bPetik / petikPekerjaIds.length) : 27500;
        const kgPerOrg = Math.round((kg / petikPekerjaIds.length) * 100) / 100;
        const absRows = petikPekerjaIds.map((pid) => ({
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
          status_bayar: petikUpahStatus === "sudah" ? "lunas" : "belum",
          created_by: penggunaId,
        }));
        const { error: errAbs } = await supabase.from("absensi").insert(absRows);
        if (errAbs) throw errAbs;
      }

      if (petikSumberDana === "cadangan") {
        const totalBiayaPanen = biayaPanenItems.reduce((s, b) => s + b.nilai, 0);
        await catatMutasiKeluarCadangan(totalBiayaPanen, `Biaya panen ${petikKg} kg`);
      }

      setPetikKg("");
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

  function appKasFields(): { akun_id?: string | null; metode?: "tunai" | "transfer" } {
    return appSumber === "kas"
      ? { akun_id: appAkunId ?? akunDefault(appMetode), metode: appMetode }
      : {};
  }

  async function catatMutasiKeluarCadangan(jumlah: number, keterangan: string) {
    if (!siklusId || jumlah <= 0) return;
    const penggunaId = await getPenggunaId();
    const { data: cadLast } = await supabase
      .from("cadangan_mutasi")
      .select("saldo_sesudah")
      .eq("siklus_id", siklusId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const saldoCad = Number(cadLast?.saldo_sesudah ?? 0);
    const hasil = hitungKeluarCadangan(jumlah, saldoCad);
    if (hasil.keluar <= 0) return;
    const { error } = await supabase.from("cadangan_mutasi").insert({
      id: makeUuid(),
      siklus_id: siklusId,
      tanggal: todayIso(),
      jenis: "keluar",
      jumlah: hasil.keluar,
      saldo_sesudah: hasil.saldoSesudah,
      keterangan:
        hasil.kurang > 0
          ? `${keterangan} (kurang ${formatRupiah(hasil.kurang)} tidak tertutup cadangan)`
          : keterangan,
      created_by: penggunaId,
    });
    if (error) throw error;
  }

  function akunUntukMetode(metode: "tunai" | "transfer"): AkunDana[] {
    return akunList.filter((a) =>
      metode === "tunai" ? a.jenis === "kas" : a.jenis === "bank" || a.jenis === "ewallet",
    );
  }

  function renderAkunPicker() {
    const kandidat = akunUntukMetode(pengMetode);
    if (kandidat.length === 0) {
      return (
        <View style={{ marginTop: 8 }}>
          <Text style={styles.label}>Bayar dari Akun (opsional)</Text>
          <Text style={styles.muted}>
            {pengMetode === "tunai"
              ? "Belum ada akun Kas Tunai — kas pengelola tetap bisa dipakai tanpa rekening."
              : "Belum ada rekening Bank/E-Wallet terdaftar."}
          </Text>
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
        <Text style={styles.label}>Bayar dari Akun (opsional)</Text>
        <View style={styles.chipRow}>
          {(["tunai", "transfer"] as const).map((m) => (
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
              {(["tunai", "transfer"] as const).map((m) => (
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
          <Text style={styles.muted}>Dipotong langsung dari saldo cadangan dana.</Text>
        )}
      </View>
    );
  }

  function akunDefault(metode: "tunai" | "transfer"): string | null {
    const jenisDicari = metode === "transfer" ? "bank" : "kas";
    return (
      akunList.find((a) => a.jenis === jenisDicari)?.id ??
      akunList.find((a) => a.jenis === "kas")?.id ??
      akunList[0]?.id ??
      null
    );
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
      for (const [idx, part] of parts.entries()) {
        const pelunasanId = makeUuid();
        const { error } = await supabase.from("penjualan_piutang_pelunasan").insert({
          id: pelunasanId,
          piutang_id: piuBayar.id,
          tanggal: todayIso(),
          jumlah: part.jumlah,
          metode: part.metode,
          keterangan:
            parts.length > 1
              ? `Pelunasan piutang ${piuBayar.pembeli} (bagian ${idx + 1}/${parts.length})`
              : `Pelunasan piutang ${piuBayar.pembeli}`,
          created_by: penggunaId,
        });
        if (error) throw error;

        // Catat uang masuk per bagian (non-fatal bila migration 0008 belum jalan)
        const { error: errKas } = await supabase.from("kas_masuk").insert({
          id: makeUuid(),
          siklus_id: siklusId,
          tanggal: todayIso(),
          sumber: "piutang",
          referensi_id: pelunasanId,
          jumlah: part.jumlah,
          metode: part.metode,
          akun_id: part.akunId,
          keterangan: `Pelunasan piutang ${piuBayar.pembeli}`,
          created_by: penggunaId,
        });
        if (errKas) console.warn("kas_masuk gagal:", errKas.message);
      }

      if (sisa - totalBayar <= 0) {
        const { error: errUpd } = await supabase
          .from("penjualan_piutang")
          .update({ status: "lunas", tanggal_bayar: todayIso() })
          .eq("id", piuBayar.id);
        if (errUpd) throw errUpd;
      }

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
    if (!obsPetakId) {
      Alert.alert("Wajib pilih lahan", "Pilih petak/lahan terlebih dahulu sebelum mencatat pengamatan.");
      return;
    }
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const { error } = await supabase.from("pengamatan").insert({
        id: makeUuid(),
        siklus_id: siklusId,
        petak_id: obsPetakId,
        tanggal: todayIso(),
        jenis: obsJenis,
        tingkat: obsTingkat,
        tindakan: obsTindakan.trim() || null,
        jumlah_mati: obsJumlahMati.trim() ? Number(obsJumlahMati.replace(/\D/g, "") || "0") : null,
        bukti_ref: obsBukti.trim() || null,
        created_by: penggunaId,
      });
      if (error) throw error;
      if (obsTingkat === "berat") {
        Alert.alert("Pengingat", "Serangan tingkat berat tercatat. Segera lakukan tindakan pengendalian.");
      }
      setObsTindakan("");
      setObsJumlahMati("");
      setObsBukti("");
      setObsPetakId(null);
      setMode(null);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan pengamatan."));
    } finally {
      setSaving(false);
    }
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

    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const tanggal = todayIso();
      const kegiatanLabel = keluarBarang.trim() || "Operasional Lapangan";

      if (jmlPekerja > 0) {
        const absensiRows = keluarPekerjaIds.map((pid) => ({
          id: makeUuid(),
          siklus_id: siklusId,
          pekerja_id: pid,
          jenis_kegiatan: keluarBarang.trim() || "operasional",
          tanggal,
          kegiatan: kegiatanLabel,
          jumlah_hari: lamaHari,
          upah: rincian.upahPerPekerja,
          status_bayar: keluarStatusBayarUpah === "sudah" ? "lunas" : "belum",
          created_by: penggunaId,
        }));
        const { error: errAbs } = await supabase.from("absensi").insert(absensiRows);
        if (errAbs) throw errAbs;

        if (keluarStatusBayarUpah === "sudah" && rincian.totalUpah > 0) {
          const { error: errUpah } = await supabase.from("pengeluaran").insert({
            id: makeUuid(),
            siklus_id: siklusId,
            tanggal,
            kategori: "tenaga_kerja",
            barang_jasa: `Upah ${jmlPekerja} org x ${lamaHari} hari (${kegiatanLabel})`,
            total: rincian.totalUpah,
            sumber_dana: keluarSumber,
            status_anggaran: "dalam_pagu",
            ...(keluarSumber === "kas" ? akunFields() : {}),
            created_by: penggunaId,
          });
          if (errUpah) throw errUpah;
        }

        if (rincian.biayaTambahan > 0) {
          const { error: errTamb } = await supabase.from("pengeluaran").insert({
            id: makeUuid(),
            siklus_id: siklusId,
            tanggal,
            kategori: keluarKategori,
            barang_jasa: `Rokok/Makan (${kegiatanLabel})`,
            total: rincian.biayaTambahan,
            sumber_dana: keluarSumber,
            status_anggaran: "dalam_pagu",
            ...(keluarSumber === "kas" ? akunFields() : {}),
            created_by: penggunaId,
          });
          if (errTamb) throw errTamb;
        }
      }

      if (totalManual > 0) {
        const { error } = await supabase.from("pengeluaran").insert({
          id: makeUuid(),
          siklus_id: siklusId,
          tanggal,
          kategori: keluarKategori,
          barang_jasa: kegiatanLabel,
          total: totalManual,
          sumber_dana: keluarSumber,
          status_anggaran: "dalam_pagu",
          ...(keluarSumber === "kas" ? akunFields() : {}),
          created_by: penggunaId,
        });
        if (error) throw error;
      }

      if (keluarSumber === "cadangan") {
        const totalKeluarOps =
          totalManual +
          (jmlPekerja > 0
            ? rincian.biayaTambahan + (keluarStatusBayarUpah === "sudah" ? rincian.totalUpah : 0)
            : 0);
        await catatMutasiKeluarCadangan(totalKeluarOps, `Pengeluaran ${kegiatanLabel}`);
      }

      setKeluarBarang("");
      setKeluarTotalStr("");
      setKeluarPekerjaIds([]);
      setKeluarBiayaTambahan("");
      setMode(null);
      Alert.alert(
        "Tercatat",
        jmlPekerja > 0 && keluarStatusBayarUpah === "belum"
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
    konfirmasiSimpan(
      "Simpan Perubahan Produk",
      `Nama: ${selectedProduk.nama} → ${nama}\nSatuan: ${editProdSatuan.trim() || "pcs"}\nJenis: ${editProdJenis}`,
      async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("produk")
        .update({
          nama,
          satuan_default: editProdSatuan.trim() || "pcs",
          jenis: editProdJenis,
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
        <ActivityIndicator size="large" color="#1B5E20" />
        <Text style={styles.muted}>Memuat data operasional...</Text>
      </View>
    );
  }

  if (!siklusId) {
    return (
      <View style={styles.card}>
        <Text style={styles.value}>Belum ada siklus aktif.</Text>
        <Text style={styles.muted}>Buka tab Modal untuk membuat siklus awal terlebih dahulu.</Text>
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
    const kg = Number(petikKg.replace(",", "."));
    const h = Number(petikHargaStr.replace(/\D/g, "") || "0");
    return Number.isFinite(kg) && kg > 0 ? hitungOmzetPetikan(kg, h) : 0;
  })();

  function bukaDenganCekPetak(aksi: () => void) {
    if (petakList.length === 0) {
      Alert.alert(
        "Belum ada lahan/petak",
        "Tambahkan lahan/petak terlebih dahulu di menu Lainnya → Petak / Lahan.",
      );
      return;
    }
    if (!appPetakId && petakList[0]) {
      setAppPetakId(petakList[0].id);
    }
    aksi();
  }

  return (
    <View style={styles.stack}>
      {/* Indikator siklus aktif */}
      {siklusNama && (
        <View style={styles.card}>
          <Text style={styles.label}>Siklus Aktif</Text>
          <Text style={styles.value}>{siklusNama}</Text>
          {hst !== null && <Text style={styles.muted}>{formatHst(hst)}</Text>}
        </View>
      )}

      {petakList.length === 0 ? (
        <View style={[styles.card, { borderColor: "#E65100", backgroundColor: "#FFF3E0" }]}>
          <Text style={[styles.muted, { color: "#E65100", fontWeight: "700", marginTop: 0 }]}>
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
      <Text style={styles.sectionTitle}>Menu Catat Cepat</Text>
      <View style={styles.grid}>
        <TouchableOpacity
          style={styles.menuCard}
          onPress={() =>
            bukaDenganCekPetak(() => {
              setJenisAplikasi("semprot");
              if (produkList[0]) setAppProdukId(produkList[0].id);
              setMode("aplikasi");
            })
          }
        >
          <Text style={styles.menuCardText}>Semprot</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menuCard}
          onPress={() =>
            bukaDenganCekPetak(() => {
              setJenisAplikasi("kocor");
              if (produkList[0]) setAppProdukId(produkList[0].id);
              setMode("aplikasi");
            })
          }
        >
          <Text style={styles.menuCardText}>Kocor</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menuCard}
          onPress={() =>
            bukaDenganCekPetak(() => {
              setJenisAplikasi("pupuk_susulan");
              if (produkList[0]) setAppProdukId(produkList[0].id);
              setMode("aplikasi");
            })
          }
        >
          <Text style={styles.menuCardText}>Pupuk</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menuCard}
          onPress={() => {
            if (produkList[0]) setBeliProdukId(produkList[0].id);
            setMode("beli");
          }}
        >
          <Text style={styles.menuCardText}>Beli Produk</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menuCard}
          onPress={() => bukaDenganCekPetak(() => setMode("petik"))}
        >
          <Text style={styles.menuCardText}>Petik / Panen</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menuCard}
          onPress={() => bukaDenganCekPetak(() => setMode("pengamatan"))}
        >
          <Text style={styles.menuCardText}>Pengamatan</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menuCard}
          onPress={() => bukaDenganCekPetak(() => setMode("pengeluaran"))}
        >
          <Text style={styles.menuCardText}>Pengeluaran Ops (Olah Lahan / Sewa)</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.chipRow, { marginTop: 6 }]}>
        {(
          [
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

      {tabDaftar === "stok" && (
        <>
      <Text style={styles.sectionTitle}>Stok Pupuk & Obat ({produkList.length})</Text>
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
          .map((p) => (
          <TouchableOpacity
            key={p.id}
            style={styles.card}
            onPress={() => {
              setSelectedProduk(p);
              setEditProdNama(p.nama);
              setEditProdSatuan(p.satuan_default);
              setEditProdJenis(p.jenis);
              setKoreksiJumlah("");
              setKoreksiAlasan("");
              setKoreksiError(null);
              setMode("produk_detail");
            }}
          >
            <Text style={styles.value}>{p.nama}</Text>
            <Text style={styles.muted}>
              Sisa stok: {stokMap[p.id] ?? 0} {p.satuan_default} ({p.jenis})
            </Text>
            <Text style={[styles.muted, { color: "#1B5E20", fontWeight: "600", marginTop: 6 }]}>
              Ketuk untuk edit produk / koreksi stok →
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
                    <View style={{ backgroundColor: "#FFEBEE", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                      <Text style={{ color: "#C62828", fontSize: 11, fontWeight: "700" }}>TERLAMBAT</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.muted}>
                  Tagihan {formatRupiah(piu.jumlah)}
                  {piu.terbayar > 0 ? ` · Terbayar ${formatRupiah(piu.terbayar)}` : ""} · Sisa {formatRupiah(sisa)}
                </Text>
                {piu.jatuh_tempo ? (
                  <Text style={[styles.muted, terlambat && { color: "#C62828", fontWeight: "600" }]}>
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
              {pt.tanggal} · Omzet {formatRupiah(Number(pt.omzet))}
              {pt.pembeli ? ` · ${pt.pembeli}` : ""}
            </Text>
          </View>
        ))
      )}
        </>
      )}

      {tabDaftar === "aktivitas" && (
        <>
      <Text style={styles.sectionTitle}>Riwayat Aktivitas Lapangan ({aplikasiList.length})</Text>
      {aplikasiList.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Belum ada aktivitas lapangan tercatat.</Text>
        </View>
      ) : (
        aplikasiList.map((ap) => {
          const prod = produkList.find((p) => p.id === ap.produk_id);
          return (
            <View key={ap.id} style={styles.card}>
              <Text style={styles.value}>
                {ap.jenis.replace("_", " ")} · {prod?.nama ?? "Produk"} ({ap.jumlah_habis}{" "}
                {prod?.satuan_default ?? ""})
              </Text>
              <Text style={styles.muted}>
                {ap.tanggal} · Cuaca: {ap.cuaca ?? "-"}
              </Text>
              {ap.catatan ? <Text style={styles.muted}>{ap.catatan}</Text> : null}
            </View>
          );
        })
      )}
        </>
      )}

      {/* Modal Beli */}
      <Modal visible={mode === "beli"} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Catat Pembelian</Text>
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
                          <Text style={{ color: "#C62828", fontWeight: "700", marginLeft: 8 }}>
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
                        <Text style={{ color: "#C62828", fontWeight: "700" }}>Hapus</Text>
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
                  {part.sumber === "kas" ? (
                    <>
                      <View style={styles.chipRow}>
                        {(["tunai", "transfer"] as const).map((m) => (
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
                    <Text style={styles.muted}>Dipotong langsung dari saldo cadangan dana.</Text>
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
            <Text style={styles.label}>Supplier / Bukti Telegram (opsional)</Text>
            <TextInput
              style={styles.input}
              value={supplier}
              onChangeText={setSupplier}
              placeholder="Nama toko"
            />
            <Text style={styles.muted}>Total otomatis: {formatRupiah(totalBeliPreview)}</Text>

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
                      `Toko: ${supplier.trim() || "Umum"}`,
                      `Jumlah Item: ${jmlItem} produk`,
                      `Ongkir Nota: ${formatRupiah(ongkir)} (dibagi proporsional)`,
                      `Pembayaran: ${beliParts
                        .map(
                          (p) =>
                            `${formatRupiah(Number(p.jumlahStr.replace(/\D/g, "") || "0"))} ${p.sumber === "cadangan" ? "Cadangan" : `Kas (${p.metode === "transfer" ? "Transfer" : "Tunai"})`}`,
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

      {/* Modal Aplikasi */}
      <Modal visible={mode === "aplikasi"} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Catat Aktivitas ({jenisAplikasi})</Text>
            <Text style={styles.label}>Produk (dari stok)</Text>
            {petakList.length > 0 ? (
              <>
                <Text style={styles.label}>Petak / Lahan (wajib)</Text>
                <View style={styles.chipRow}>
                  {petakList.map((pt) => (
                    <TouchableOpacity
                      key={pt.id}
                      style={[styles.chip, appPetakId === pt.id && styles.chipActive]}
                      onPress={() => setAppPetakId(pt.id)}
                    >
                      <Text style={[styles.chipText, appPetakId === pt.id && styles.chipTextActive]}>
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
                      `Cuaca: ${appCuaca}`,
                      `Jumlah Habis: ${appJumlahHabis || "0"}`,
                      `Biaya Tambahan: ${formatRupiah(totalBiaya)}`,
                      `Detail: Kopi ${formatRupiah(biayaKopi)}, Rokok ${formatRupiah(biayaRokok)}, Makan ${formatRupiah(biayaMakan)}, BBM ${formatRupiah(biayaBbm)}`,
                      ...(upahTerisi.length > 0
                        ? [
                            `Upah: ${upahTerisi.map((u) => `${u.nama} ${formatRupiah(u.upah)}`).join(", ")} — Total ${formatRupiah(totalUpah)} (${appUpahHariStr || "1"} hari)`,
                            `Status Upah: ${appUpahStatus === "sudah" ? "Sudah Dibayar" : "Belum Dibayar (Hutang)"}`,
                          ]
                        : []),
                      `Sumber Dana: ${appSumber === "kas" ? `Kas (${appMetode === "transfer" ? "Transfer" : "Tunai"})` : "Cadangan"}`,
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
            <Text style={styles.label}>Berat (kg)</Text>
            <TextInput
              style={styles.input}
              value={petikKg}
              onChangeText={setPetikKg}
              placeholder="Contoh: 15.5"
              keyboardType="numeric"
            />
            <Text style={styles.label}>Harga per kg (Rp)</Text>
            <TextInput
              style={styles.input}
              value={petikHargaStr}
              onChangeText={(t) => setPetikHargaStr(formatInputRibuan(t))}
              placeholder="Contoh: 30.000"
              keyboardType="numeric"
            />
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Grade</Text>
              <TouchableOpacity onPress={() => setShowTambahGrade((v) => !v)}>
                <Text style={styles.linkText}>
                  {showTambahGrade ? "Batal" : "+ Tambah Grade"}
                </Text>
              </TouchableOpacity>
            </View>
            {showTambahGrade ? (
              <View style={styles.rowBtns}>
                <TextInput
                  style={[styles.input, styles.flexBtn]}
                  value={gradeBaru}
                  onChangeText={setGradeBaru}
                  placeholder="Contoh: Super / BS"
                />
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => {
                    const g = gradeBaru.trim();
                    if (!g) return;
                    if (!daftarGrade.includes(g)) setDaftarGrade((prev) => [...prev, g]);
                    setPetikGrade(g);
                    setGradeBaru("");
                    setShowTambahGrade(false);
                  }}
                >
                  <Text style={styles.secondaryBtnText}>Tambah</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            <View style={styles.chipRow}>
              {daftarGrade.map((g) => (
                <TouchableOpacity
                  key={g}
                  style={[styles.chip, petikGrade === g && styles.chipActive]}
                  onPress={() => setPetikGrade(g)}
                >
                  <Text style={[styles.chipText, petikGrade === g && styles.chipTextActive]}>
                    {g}
                  </Text>
                </TouchableOpacity>
              ))}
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
              {petikSumberDana === "kas" ? renderAkunPicker() : null}
            </View>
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
                      `Berat: ${petikKg || "0"} kg | Grade: ${petikGrade}`,
                      `Omzet Kotor: ${formatRupiah(omzetPreview)}`,
                      `Biaya Panen: ${formatRupiah(bPetik + bSortir + bPikul + bKirim)}`,
                      ...(bKonsumsi > 0
                        ? [`Konsumsi: ${formatRupiah(bKonsumsi)} (Kopi ${formatRupiah(Number(petikBiayaKopi.replace(/\D/g, "") || "0"))}, Rokok ${formatRupiah(Number(petikBiayaRokok.replace(/\D/g, "") || "0"))}, Makan ${formatRupiah(Number(petikBiayaMakan.replace(/\D/g, "") || "0"))}, BBM ${formatRupiah(Number(petikBiayaBbm.replace(/\D/g, "") || "0"))})`]
                        : []),
                      `Total Biaya: ${formatRupiah(totBiaya)} (dari ${petikSumberDana})`,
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
              {(["pertumbuhan", "hama", "penyakit"] as const).map((j) => (
                <TouchableOpacity
                  key={j}
                  style={[styles.chip, obsJenis === j && styles.chipActive]}
                  onPress={() => setObsJenis(j)}
                >
                  <Text style={[styles.chipText, obsJenis === j && styles.chipTextActive]}>{j}</Text>
                </TouchableOpacity>
              ))}
            </View>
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
            <Text style={styles.label}>Tindakan</Text>
            <TextInput
              style={styles.input}
              value={obsTindakan}
              onChangeText={setObsTindakan}
              placeholder="Tindakan yang dilakukan"
            />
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
                      `Petak: ${petakNama}`,
                      `Jenis: ${obsJenis}`,
                      `Tingkat: ${obsTingkat}`,
                      `Tanaman mati: ${obsJumlahMati.trim() ? obsJumlahMati.trim() : "-"}`,
                      `Tindakan: ${obsTindakan.trim() || "-"}`,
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
        initialJenis={obsJenis}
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

            <Text style={styles.label}>Edit Nama & Satuan Produk</Text>
            <TextInput
              style={styles.input}
              value={editProdNama}
              onChangeText={setEditProdNama}
              placeholder="Nama produk"
            />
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
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={simpanEditProduk}
              disabled={saving}
            >
              <Text style={styles.secondaryBtnText}>Simpan Produk</Text>
            </TouchableOpacity>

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
                <Text style={[styles.muted, { fontWeight: "700", color: "#1B5E20" }]}>
                  Sisa: {stokMap[selectedProduk.id] ?? 0} {selectedProduk.satuan_default}
                </Text>
              </View>
            ) : null}

            <Text style={[styles.label, { marginTop: 14 }]}>
              Koreksi Stok (Stok saat ini: {selectedProduk ? stokMap[selectedProduk.id] ?? 0 : 0}{" "}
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
              <Text style={{ color: "#C62828", fontSize: 14, marginTop: 4 }}>{koreksiError}</Text>
            ) : null}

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
      {/* Modal Pengeluaran Operasional */}
      <Modal visible={mode === "pengeluaran"} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: "90%" }]}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.sectionTitle}>Catat Pengeluaran Operasional</Text>
              <Text style={styles.label}>Kategori</Text>
              <View style={styles.chipRow}>
                {(["lain", "bibit", "pupuk_dasar", "tenaga_kerja"] as const).map((kat) => (
                  <TouchableOpacity
                    key={kat}
                    style={[styles.chip, keluarKategori === kat && styles.chipActive]}
                    onPress={() => setKeluarKategori(kat)}
                  >
                    <Text style={[styles.chipText, keluarKategori === kat && styles.chipTextActive]}>
                      {kat.replace("_", " ")}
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
                  <Text style={[styles.label, { marginTop: 8, color: "#1B4332" }]}>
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
              {keluarSumber === "kas" ? renderAkunPicker() : null}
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
                        `Pekerja: ${keluarPekerjaIds.length} org | Total Upah: ${formatRupiah(rincian.totalUpah)} (${keluarStatusBayarUpah === "belum" ? "Tempo/Hutang" : "Tunai"})`,
                        `Rokok/Makan: ${formatRupiah(rincian.biayaTambahan)}`,
                        `Biaya Barang/Sewa: ${formatRupiah(totalManual)}`,
                        `Sumber Dana: ${keluarSumber}`,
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
                        <Text style={{ color: "#C62828", fontWeight: "700", fontSize: 13 }}>Hapus</Text>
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
                    {(["tunai", "transfer"] as const).map((m) => (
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
                style={[styles.secondaryBtn, { flex: 1, borderColor: "#757575" }]}
                onPress={() => setPiuBayar(null)}
              >
                <Text style={[styles.secondaryBtnText, { color: "#424242" }]}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: "#2E7D32", opacity: saving ? 0.6 : 1 }]}
                onPress={simpanPelunasanPiutang}
                disabled={saving}
              >
                <Text style={[styles.secondaryBtnText, { color: "#FFFFFF" }]}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  center: { padding: 32, alignItems: "center", gap: 8 },
  grid: { gap: 10 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  subBox: {
    backgroundColor: "#F5F7F5",
    borderRadius: 10,
    padding: 10,
    gap: 6,
    marginBottom: 6,
  },
  menuCard: {
    minHeight: 52,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  menuCardText: { fontSize: 16, fontWeight: "600", color: "#212121" },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1B5E20", marginTop: 4 },
  label: { fontSize: 14, color: "#616161", marginBottom: 4, marginTop: 6 },
  linkText: { fontSize: 14, color: "#1B5E20", fontWeight: "600" },
  value: { fontSize: 18, fontWeight: "600", color: "#212121" },
  muted: { fontSize: 14, color: "#757575", marginTop: 4 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 8 },
  flexBtn: { flex: 1, minWidth: 0 },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: "#2E7D32",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  secondaryBtn: {
    minHeight: 48,
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#2E7D32",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  secondaryBtnText: { color: "#2E7D32", fontSize: 16, fontWeight: "700" },
  cancelBtn: {
    minHeight: 48,
    backgroundColor: "#EEEEEE",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  cancelBtnText: { color: "#424242", fontSize: 16, fontWeight: "600" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    gap: 4,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: "#FAFAFA",
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    backgroundColor: "#FFFFFF",
  },
  chipActive: { backgroundColor: "#2E7D32", borderColor: "#2E7D32" },
  chipText: { fontSize: 14, color: "#424242" },
  chipTextActive: { color: "#FFFFFF", fontWeight: "700" },
});
