import React, { useEffect, useMemo, useRef, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { warna } from "../lib/tema";
import {
  Alert,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { bagiPembayaran, hitungKeluarCadangan, hitungNotaPembelianProporsional, konversiIsiKeSatuanStok, normalisasiNamaProduk, punyaTokoPembelian } from "@cabai/core";
import { type AkunDana, hitungSemuaSaldoAkun, validasiSaldoAkun } from "../lib/akun";
import { bacaInputDesimal, formatAngka, formatHst, formatInputDesimal, formatInputRibuan, formatRupiah } from "../lib/format";
import { tampilkanError } from "../lib/konfirmasi";
import { formatTanggalNota, tanggalHariIniWib, tanggalNotaValid } from "../lib/tanggalNota";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId, makeUuid } from "../lib/utils";
import { muatLokasiCadangan } from "../lib/cadangan";
import RincianSaldoSiklus from "./RincianSaldoSiklus";

function beriPesan(judul: string, pesan: string) {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.alert(judul + "\n\n" + pesan);
  } else {
    Alert.alert(judul, pesan);
  }
}

function satuanDasarIsi(satuan: string | null | undefined) {
  if (!satuan) return null;
  try { return konversiIsiKeSatuanStok(1, satuan).satuan; } catch { return null; }
}

async function muatDaftarNama(tabel: "produk" | "toko") {
  const hasil: Array<{ id: string; nama: string; satuan_default?: string; deleted_at: string | null }> = [];
  const kolom = tabel === "produk" ? "id, nama, satuan_default, deleted_at" : "id, nama, deleted_at";
  for (let awal = 0; ; awal += 500) {
    const { data, error } = await supabase.from(tabel).select(kolom).order("id").range(awal, awal + 499);
    if (error) throw error;
    const baris = (data ?? []) as unknown as typeof hasil;
    hasil.push(...baris);
    if (baris.length < 500) return hasil;
  }
}

const PILIHAN_SATUAN = ["ml", "gram", "pcs"] as const;
const PILIHAN_KEMASAN = ["pcs", "box", "botol", "bungkus", "sak", "jeriken", "rol", "pak"] as const;
const KATEGORI_BARANG = [["pupuk", "Pupuk"], ["zpt", "ZPT"], ["pestisida", "Pestisida"], ["media_tanam", "Media tanam"], ["alat_pertanian", "Alat"], ["mulsa_terpal", "Mulsa/Terpal"], ["lainnya", "Lainnya"]] as const;
const KELOMPOK_BARANG = [["persediaan", "Persediaan"], ["aset", "Aset/alat"], ["jasa", "Jasa"], ["lainnya", "Lainnya"]] as const;
const PILIHAN_SATUAN_ISI = ["ml", "cl", "dl", "liter", "mg", "gram", "dag", "hg", "kg", "pcs"] as const;
const BARIS_BARU = { nama: "", merek: "", jumlah: "", isi: "", harga: "", satuan: "ml", satuanIsi: "ml", jenisKemasan: "pcs", kategori: "lainnya", kelompok: "persediaan", asal: "" };

type MetodeBeli = "tunai" | "transfer" | "cadangan" | "hutang" | "pengelola" | "pribadi";
type BagianBayar = { metode: "tunai" | "transfer" | "cadangan"; akunId: string; nominal: string };

export interface FormBeliModalProps {
  visible: boolean;
  siklusId: string;
  hst: number | null;
  produkList: Array<{
    id: string;
    nama: string;
    satuan_default: string;
    jenis: "pupuk" | "kocor" | "semprot" | "lain";
  }>;
  tokoList?: Array<{ id: string; nama: string }>;
  akunList?: AkunDana[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

interface NotaItem {
  produkId: string;
  produkDraf?: { kategori: string; kelompok: string; merek: string };
  produkNama: string;
  satuan: string;
  jumlahKemasan: number;
  jenisKemasan: string;
  isiPerKemasan: number;
  isiAsli?: number;
  satuanIsi?: string;
  hargaPerKemasan: number;
  tokoId: string | null;
  tokoBaruNama: string;
  tokoKhusus?: boolean;
}
interface NotaDraft {
  siklusId: string;
  tanggal: string;
  fotoDraf?: string;
  admin: number;
  items: NotaItem[];
  ongkir: number;
  tokoId: string | null;
  tokoBaruNama: string;
  metode: MetodeBeli;
  akunId: string;
  buktiRef: string;
  bagianBayar?: BagianBayar[];
}

function barisDariNota(items: NotaItem[]) {
  const desimal = (n: number) => formatInputDesimal(String(n).replace(".", ","));
  return items.length ? items.map((it, i) => ({
    ...BARIS_BARU,
    nama: it.produkNama, merek: it.produkDraf?.merek ?? "",
    kategori: it.produkDraf?.kategori ?? "lainnya", kelompok: it.produkDraf?.kelompok ?? "persediaan",
    jumlah: desimal(it.jumlahKemasan), isi: desimal(it.isiAsli ?? it.isiPerKemasan),
    harga: formatInputRibuan(String(it.hargaPerKemasan)), satuan: it.satuan,
    satuanIsi: it.satuanIsi ?? it.satuan, jenisKemasan: it.jenisKemasan, asal: String(i),
  })) : [{ ...BARIS_BARU }];
}

export function FormBeliModal({
  visible,
  siklusId,
  hst,
  produkList,
  tokoList = [],
  akunList = [],
  onClose,
  onSaved,
}: FormBeliModalProps) {
  const { height: tinggiLayar } = useWindowDimensions();
  // Toko per item nota (produk bisa dibeli di toko berbeda)
  const [itemTokoId, setItemTokoId] = useState<string>("");
  const [itemTokoBaruMode, setItemTokoBaruMode] = useState(false);
  const [itemTokoBaruNama, setItemTokoBaruNama] = useState("");
  const [showKelolaToko, setShowKelolaToko] = useState(false);
  const [tokoKelolaNama, setTokoKelolaNama] = useState("");
  const [cariToko, setCariToko] = useState("");
  const [hargaInfo, setHargaInfo] = useState<string | null>(null);
  const [riwayatRows, setRiwayatRows] = useState<
    Array<{ tanggal: string; tokoNama: string; jumlah: number; satuan: string; harga_satuan: number }>
  >([]);
  const [cariProduk, setCariProduk] = useState("");
  const [produkId, setProdukId] = useState<string>("");

  // Form tambah produk baru (opsional)
  const [showProdukBaru, setShowProdukBaru] = useState(false);
  const [showBanyakProduk, setShowBanyakProduk] = useState(true);
  const [barisProduk, setBarisProduk] = useState([{ ...BARIS_BARU }]);
  const [riwayatTerakhir, setRiwayatTerakhir] = useState<Record<string, {
    tanggal: string; toko_id: string | null; supplier: string | null;
    harga_per_kemasan: number | null; isi_per_kemasan: number | null;
    satuan_isi: string | null; jenis_kemasan: string | null;
  }>>({});
  const [namaBaru, setNamaBaru] = useState("");
  const [merekBaru, setMerekBaru] = useState("");
  const [satuanBaru, setSatuanBaru] = useState<string>("ml");
  const [jenisBaru, setJenisBaru] = useState<"pupuk" | "kocor" | "semprot" | "lain">("semprot");
  const [kategoriBaru, setKategoriBaru] = useState("lainnya");
  const [kelompokBaru, setKelompokBaru] = useState<"persediaan" | "aset" | "jasa" | "lainnya">("persediaan");
  const [unsurBaru, setUnsurBaru] = useState("");
  const [bahanBaru, setBahanBaru] = useState("");
  const [produkBaruTerakhir, setProdukBaruTerakhir] = useState("");

  // Input item nota (terkunci sampai produk dipilih)
  const [jumlahKemasan, setJumlahKemasan] = useState("");
  const [jenisKemasan, setJenisKemasan] = useState("pcs");
  const [isiPerKemasan, setIsiPerKemasan] = useState("");
  const [hargaKemasan, setHargaKemasan] = useState("");
  const [notaItems, setNotaItems] = useState<NotaItem[]>([]);
  const [notaDrafts, setNotaDrafts] = useState<NotaDraft[]>([]);
  const [daftarSiklusBeli, setDaftarSiklusBeli] = useState<Array<{ id: string; nama: string }>>([]);
  const [notaSiklusId, setNotaSiklusId] = useState(siklusId);
  const [notaTokoId, setNotaTokoId] = useState<string>("");
  const [notaTokoBaruNama, setNotaTokoBaruNama] = useState("");
  const [showTokoPengecualian, setShowTokoPengecualian] = useState(false);

  function ubahTokoNota(id: string, nama = "") {
    setNotaTokoId(id);
    setNotaTokoBaruNama(nama);
    setNotaItems((prev) => prev.map((it) => it.tokoKhusus ? it : { ...it, tokoId: id || null, tokoBaruNama: nama }));
  }

  // Ongkir & pembayaran
  const [ongkirStr, setOngkirStr] = useState("");
  const [adminStr, setAdminStr] = useState("");
  const [metode, setMetode] = useState<MetodeBeli>("tunai");
  const [sudahPilihPembayaran, setSudahPilihPembayaran] = useState(false);
  const [pesanPembayaran, setPesanPembayaran] = useState("");
  const [akunId, setAkunId] = useState<string>("");
  const [bayarGabungan, setBayarGabungan] = useState(false);
  const [bagianBayar, setBagianBayar] = useState<BagianBayar[]>([
    { metode: "tunai", akunId: "", nominal: "" },
    { metode: "transfer", akunId: "", nominal: "" },
  ]);
  const [buktiRef, setBuktiRef] = useState("");
  const [sendingFoto, setSendingFoto] = useState(false);
  const [fotoDraf, setFotoDraf] = useState("");
  const [tanggalNota, setTanggalNota] = useState(tanggalHariIniWib);
  const fotoTerkirim = useRef(new Map<string, string>());
  const peringatanTelegram = useRef<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [langkah, setLangkah] = useState(0);
  const [pesanProduk, setPesanProduk] = useState("");
  const [perluPemeriksaan, setPerluPemeriksaan] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [nomorNotaPreview, setNomorNotaPreview] = useState<Record<string, number>>({});
  const [saldoCadangan, setSaldoCadangan] = useState<number | null>(null);

  useEffect(() => {
    if (!visible || !siklusId) return;
    let batal = false;
    setNotaSiklusId(siklusId);
    void (async () => {
      const { data, error } = await supabase.from("siklus").select("id, nama, ditutup_at")
        .is("ditutup_at", null).neq("status", "ditutup").order("created_at", { ascending: false });
      if (batal) return;
      if (error) {
        setDaftarSiklusBeli([{ id: siklusId, nama: "Siklus aktif" }]);
        return;
      }
      const siklusTerbuka = (data ?? []).map((s) => ({ id: s.id, nama: s.nama }));
      if (!siklusTerbuka.some((s) => s.id === siklusId)) siklusTerbuka.unshift({ id: siklusId, nama: "Siklus aktif" });
      setDaftarSiklusBeli(siklusTerbuka);
      setNotaSiklusId((pilihan) => siklusTerbuka.some((s) => s.id === pilihan) ? pilihan : siklusId);
    })();
    return () => { batal = true; };
  }, [visible, siklusId]);

  // Saldo kas (akun jenis 'kas') untuk metode tunai
  const saldoKas = useMemo(
    () =>
      akunList
        .filter((a) => a.jenis === "kas")
        .reduce((s, a) => s + Number((a as { saldo?: number }).saldo ?? 0), 0),
    [akunList],
  );

  useEffect(() => {
    if (!visible || !notaSiklusId) return;
    let cancelled = false;
    supabase
      .from("cadangan_mutasi")
      .select("saldo_sesudah")
      .eq("siklus_id", notaSiklusId)
      .order("created_at", { ascending: false })
      .limit(1)
      .then(({ data }) => {
        if (!cancelled) setSaldoCadangan(Number(data?.[0]?.saldo_sesudah ?? 0));
      });
    return () => {
      cancelled = true;
    };
  }, [visible, notaSiklusId]);

  const rekeningList = useMemo(
    () =>
      akunList.filter(
        (a) =>
          (a.jenis as string) !== "tunai" &&
          (a.jenis as string) !== "kas" &&
          !a.nama.toLowerCase().includes("tunai"),
      ),
    [akunList],
  );
  const kasList = useMemo(
    () => akunList.filter((a) => (a.jenis as string) === "kas"),
    [akunList],
  );

  const produkTerpilih = produkList.find((p) => p.id === produkId) ?? null;
  const idProdukTerisi = [...new Set(barisProduk.flatMap((b) => {
    const p = produkList.find((x) => normalisasiNamaProduk(x.nama) === normalisasiNamaProduk(b.nama));
    return p ? [p.id] : [];
  }))].sort().join(",");
  useEffect(() => {
    if (!visible || !idProdukTerisi) { setRiwayatTerakhir({}); return; }
    let batal = false;
    void (async () => {
      const { data, error } = await supabase.from("pembelian")
        .select("produk_id, tanggal, toko_id, supplier, harga_per_kemasan, isi_per_kemasan, satuan_isi, jenis_kemasan")
        .in("produk_id", idProdukTerisi.split(","))
        .gt("jumlah", 0).order("tanggal", { ascending: false }).order("created_at", { ascending: false }).limit(500);
      if (batal || error) return;
      const terbaru: typeof riwayatTerakhir = {};
      for (const r of data ?? []) if (!String(r.supplier ?? "").startsWith("Koreksi stok:") && Number(r.harga_per_kemasan) > 0 && !terbaru[r.produk_id]) {
        terbaru[r.produk_id] = {
          tanggal: r.tanggal, toko_id: r.toko_id, supplier: r.supplier,
          harga_per_kemasan: r.harga_per_kemasan == null ? null : Number(r.harga_per_kemasan),
          isi_per_kemasan: r.isi_per_kemasan == null ? null : Number(r.isi_per_kemasan),
          satuan_isi: r.satuan_isi, jenis_kemasan: r.jenis_kemasan,
        };
      }
      setRiwayatTerakhir(terbaru);
    })();
    return () => { batal = true; };
  }, [visible, idProdukTerisi]);
  const produkMirip = useMemo(() => {
    const q = cariProduk.trim().toLowerCase();
    if (!q) return [];
    const kata = q.split(/\s+/).filter(Boolean);
    return produkList
      .map((p) => {
        const nama = p.nama.toLowerCase();
        const skor = kata.reduce((n, k) => n + (nama.includes(k) ? 1 : 0), 0) + (nama[0] === q[0] ? 0.25 : 0);
        return { p, skor };
      })
      .filter((x) => x.skor > 0 && !x.p.nama.toLowerCase().includes(q))
      .sort((a, b) => b.skor - a.skor)
      .slice(0, 5)
      .map((x) => x.p);
  }, [cariProduk, produkList]);
  const itemTokoTerpilih = tokoList.find((t) => t.id === itemTokoId) ?? null;
  const itemTokoBaruTrim = itemTokoBaruNama.trim();
  const namaTokoItem = itemTokoTerpilih?.nama ?? (itemTokoBaruMode ? itemTokoBaruTrim : "");

  // Info harga: terakhir di toko terpilih + termurah di siklus ini
  useEffect(() => {
    if (!visible || !produkId) {
      setHargaInfo(null);
      setRiwayatRows([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("pembelian")
        .select("tanggal, jumlah, satuan, harga_satuan, toko_id, supplier, jumlah_kemasan, isi_per_kemasan, satuan_isi, harga_per_kemasan, harga_per_satuan_dasar")
        .eq("siklus_id", notaSiklusId)
        .eq("produk_id", produkId)
        .order("tanggal", { ascending: false })
        .limit(50);
      if (cancelled) return;
      const rows = data ?? [];
      setRiwayatRows(
        rows.slice(0, 8).map((r) => ({
          tanggal: r.tanggal,
          tokoNama:
            (tokoList.find((t) => t.id === r.toko_id)?.nama) ?? r.supplier ?? "Umum",
          jumlah: Number(r.jumlah),
          satuan: r.satuan,
          harga_satuan: Number(r.harga_satuan),
        })),
      );
      const parts: string[] = [];
      if (itemTokoId) {
        const last = rows.find((r) => r.toko_id === itemTokoId);
        parts.push(
          last
            ? `Terakhir di toko ini: ${formatRupiah(Number(last.harga_satuan))}/satuan (${last.tanggal})`
            : "Belum pernah beli produk ini di toko ini.",
        );
      }
      const termurah = rows
        .filter((r) => Number(r.harga_satuan) > 0)
        .sort((a, b) => Number(a.harga_satuan) - Number(b.harga_satuan))[0];
      if (termurah) {
        const tn = termurah.toko_id
          ? tokoList.find((t) => t.id === termurah.toko_id)?.nama
          : termurah.supplier;
        parts.push(`Termurah: ${formatRupiah(Number(termurah.harga_satuan))}/satuan di ${tn ?? "toko lama"}`);
      }
      setHargaInfo(parts.length ? parts.join("\n") : null);
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, produkId, itemTokoId, notaSiklusId, tokoList]);

  const ongkirNum = useMemo(() => Number(ongkirStr.replace(/\D/g, "") || "0"), [ongkirStr]);
  const adminNum = Number(adminStr.replace(/\D/g, "") || "0");

  const hasilNota = useMemo(
    () => hitungNotaPembelianProporsional(notaItems, ongkirNum),
    [notaItems, ongkirNum],
  );
  const semuaNota = useMemo<NotaDraft[]>(
    () => [...notaDrafts, ...(notaItems.length ? [{ siklusId: notaSiklusId, tanggal: tanggalNota, fotoDraf, items: notaItems, ongkir: ongkirNum, admin: adminNum, tokoId: notaTokoId || null, tokoBaruNama: notaTokoBaruNama.trim(), metode, akunId, buktiRef, bagianBayar: bayarGabungan ? bagianBayar : undefined }] : [])],
    [notaDrafts, notaItems, ongkirNum, adminNum, notaTokoId, notaTokoBaruNama, metode, akunId, buktiRef, fotoDraf, tanggalNota, bayarGabungan, bagianBayar, notaSiklusId],
  );
  const totalSemuaNota = useMemo(
    () => semuaNota.reduce((total, n) => total + hitungNotaPembelianProporsional(n.items, n.ongkir).grandTotal + n.admin, 0),
    [semuaNota],
  );

  function nomorNotaUntuk(indeks: number) {
    const nota = semuaNota[indeks];
    if (!nota) return indeks + 1;
    const dasar = nomorNotaPreview[nota.siklusId] ?? 1;
    const sebelumnya = semuaNota.slice(0, indeks).filter((n) => n.siklusId === nota.siklusId).length;
    return dasar + sebelumnya;
  }

  function validasiBagian(nota: NotaDraft, daftarAkun = akunList): string | null {
    if (!nota.bagianBayar) return null;
    const bagian = nota.bagianBayar;
    const nominal = bagian.map((p) => Number(p.nominal.replace(/\D/g, "")));
    if (bagian.length < 2 || bagian.some((p) => !p.akunId) || nominal.some((n) => !Number.isSafeInteger(n) || n <= 0)) {
      return "Pilih akun dan isi nominal positif untuk setiap bagian pembayaran.";
    }
    if (bagian.some((p) => !daftarAkun.some((a) => a.id === p.akunId && (p.metode === "cadangan" || (p.metode === "tunai" ? a.jenis === "kas" : a.jenis !== "kas"))))) {
      return "Akun pembayaran tidak sesuai metode.";
    }
    const total = hitungNotaPembelianProporsional(nota.items, nota.ongkir).grandTotal + nota.admin;
    try { bagiPembayaran([total], nominal); } catch {
      return "Jumlah seluruh bagian pembayaran harus sama dengan total nota termasuk admin.";
    }
    return null;
  }

  function tambahNotaBerikutnya() {
    if (!tanggalNotaValid(tanggalNota)) { beriPesan("Tanggal tidak valid", "Isi tanggal nota dengan format YYYY-MM-DD."); return false; }
    if (notaItems.some((it) => !punyaTokoPembelian(it))) {
      tampilkanError("Toko wajib diisi", "Pilih toko untuk setiap barang sebelum melanjutkan.");
      setLangkah(0);
      return false;
    }
    if (!sudahPilihPembayaran) {
      setPesanPembayaran("Pilih metode pembayaran sebelum menambahkan nota berikutnya.");
      return;
    }
    if (notaItems.length === 0) {
      beriPesan("Validasi", "Tambahkan minimal satu produk pada nota ini.");
      return;
    }
    const pesanBagian = validasiBagian({ siklusId: notaSiklusId, tanggal: tanggalNota, items: notaItems, ongkir: ongkirNum, admin: adminNum, tokoId: notaTokoId || null, tokoBaruNama: notaTokoBaruNama, metode, akunId, buktiRef, bagianBayar: bayarGabungan ? bagianBayar : undefined });
    if (pesanBagian) { beriPesan("Periksa pembayaran", pesanBagian); return; }
    if (!bayarGabungan && (metode === "transfer" || metode === "cadangan" || (metode === "tunai" && kasList.length > 1)) && !akunId) {
      beriPesan("Validasi", metode === "transfer"
        ? "Pilih rekening untuk nota ini sebelum pindah ke nota berikutnya."
        : metode === "cadangan" ? "Pilih akun tempat cadangan disimpan."
        : "Pilih akun kas untuk nota ini sebelum pindah ke nota berikutnya.");
      return;
    }
    if (!bayarGabungan && adminNum > 0 && metode !== "tunai" && metode !== "transfer") {
      beriPesan("Validasi", "Admin nota ini memerlukan pembayaran tunai atau transfer.");
      return;
    }
    setNotaDrafts((prev) => [...prev, { siklusId: notaSiklusId, tanggal: tanggalNota, fotoDraf, items: notaItems, ongkir: ongkirNum, admin: adminNum, tokoId: notaTokoId || null, tokoBaruNama: notaTokoBaruNama.trim(), metode, akunId, buktiRef, bagianBayar: bayarGabungan ? bagianBayar : undefined }]);
    setNotaItems([]);
    setBarisProduk([{ ...BARIS_BARU }]);
    setOngkirStr("");
    setAdminStr("");
    setProdukId("");
    setCariProduk("");
    setItemTokoId("");
    setItemTokoBaruMode(false);
    setItemTokoBaruNama("");
    setNotaTokoId("");
    setNotaTokoBaruNama("");
    setShowTokoPengecualian(false);
    setMetode("tunai");
    setSudahPilihPembayaran(false);
    setPesanPembayaran("");
    setAkunId("");
    setBayarGabungan(false);
    setBagianBayar([{ metode: "tunai", akunId: "", nominal: "" }, { metode: "transfer", akunId: "", nominal: "" }]);
    setBuktiRef("");
    setFotoDraf("");
    setTanggalNota(tanggalHariIniWib());
    setNotaSiklusId(siklusId);
    return true;
  }

  function bukaNotaSementara(i: number) {
    if (notaItems.length || barisProduk.some((b) => b.nama.trim())) {
      beriPesan("Nota aktif masih berisi barang", "Selesaikan nota aktif sebelum membuka nota sementara.");
      return;
    }
    const n = notaDrafts[i];
    if (!n) return;
    setNotaItems(n.items);
    setNotaSiklusId(n.siklusId);
    setBarisProduk(barisDariNota(n.items));
    setShowBanyakProduk(true);
    setNotaTokoId(n.tokoId ?? "");
    setNotaTokoBaruNama(n.tokoBaruNama);
    setOngkirStr(n.ongkir ? formatInputRibuan(String(n.ongkir)) : "");
    setAdminStr(n.admin ? formatInputRibuan(String(n.admin)) : "");
    setMetode(n.metode);
    setSudahPilihPembayaran(true);
    setPesanPembayaran("");
    setAkunId(n.akunId);
    setBuktiRef(n.buktiRef);
    setFotoDraf(n.fotoDraf ?? "");
    setTanggalNota(n.tanggal);
    setBayarGabungan(!!n.bagianBayar);
    if (n.bagianBayar) setBagianBayar(n.bagianBayar);
    setNotaDrafts((prev) => prev.filter((_, j) => j !== i));
    setLangkah(1);
  }

  const previewBiayaPerIsi = useMemo(() => {
    const jml = bacaInputDesimal(jumlahKemasan);
    const isi = bacaInputDesimal(isiPerKemasan);
    const hrg = Number(hargaKemasan.replace(/\D/g, "") || "0");
    if (!hargaKemasan.trim()) return null;
    if (jml > 0 && isi > 0 && hrg >= 0) {
      return Math.round((jml * hrg) / (jml * isi));
    }
    return null;
  }, [jumlahKemasan, isiPerKemasan, hargaKemasan]);

  async function simpanProdukBaru() {
    const nama = namaBaru.trim().replace(/\s+/g, " ");
    if (!nama) {
      beriPesan("Validasi", "Nama produk baru wajib diisi.");
      return;
    }
    setSaving(true);
    try {
      const semuaProduk = await muatDaftarNama("produk");
      const cocok = (semuaProduk ?? []).find((p) => normalisasiNamaProduk(p.nama) === normalisasiNamaProduk(nama));
      if (cocok) {
        if (cocok.deleted_at) {
          const { error } = await supabase.from("produk").update({ deleted_at: null, deleted_by: null }).eq("id", cocok.id);
          if (error) throw error;
          await onSaved();
        }
        beriPesan("Produk digunakan kembali", `Produk "${cocok.nama}" dipilih dengan satuan stok ${cocok.satuan_default}.`);
        setProdukId(String(cocok.id));
        setCariProduk(String(cocok.nama));
        setShowProdukBaru(false);
        return;
      }
      const id = makeUuid();
      const satuanStok = konversiIsiKeSatuanStok(1, satuanBaru).satuan;
      const { error } = await supabase.from("produk").insert({
        id,
        nama,
        merek: merekBaru.trim() || null,
        satuan_default: satuanStok,
        satuan_stok: satuanStok,
        jenis: jenisBaru,
        kategori: kategoriBaru,
        kelompok_barang: kelompokBaru,
        unsur_hara: unsurBaru.trim() || null,
        bahan_aktif: bahanBaru.trim() || null,
      });
      if (error) throw error;
      setProdukBaruTerakhir(nama);
      setProdukId(id);
      setCariProduk(nama);
      setShowProdukBaru(false);
      setNamaBaru("");
      setMerekBaru("");
      setUnsurBaru("");
      setBahanBaru("");
      await onSaved();
    } catch (e) {
      const pesan = getErrMsg(e, "Gagal mendaftarkan produk baru.");
      tampilkanError("Produk Belum Tersimpan", /duplicate|unique|already exists/i.test(pesan)
        ? `Produk "${nama}" sudah terdaftar. Pilih produk yang sudah ada.`
        : pesan);
    } finally {
      setSaving(false);
    }
  }

  async function masukkanBanyakProduk(lanjut = true) {
    setPesanProduk("");
    const baris = barisProduk.filter((b) => b.nama.trim());
    const normal = normalisasiNamaProduk;
    if (!baris.length || barisProduk.some((b) => !b.nama.trim() && (b.jumlah || b.isi || b.harga))) {
      setPesanProduk("Isi nama pada setiap baris yang memiliki rincian.");
      beriPesan("Periksa produk", "Isi nama pada setiap baris yang memiliki rincian.");
      return;
    }
    if (baris.some((b) => baris.some((x) => normal(x.nama) === normal(b.nama) && x.satuan !== b.satuan))) {
      setPesanProduk("Produk dengan nama sama harus memakai satuan stok yang sama.");
      return;
    }
    const rincian = baris.map((b) => ({
      ...b, nama: b.nama.trim().replace(/\s+/g, " "),
      jumlah: bacaInputDesimal(b.jumlah),
      isiAsli: bacaInputDesimal(b.isi),
      harga: Number(b.harga.replace(/\D/g, "")),
    }));
    if (rincian.some((b) => !Number.isFinite(b.jumlah) || b.jumlah <= 0 || !Number.isFinite(b.isiAsli) || b.isiAsli <= 0 || !Number.isSafeInteger(b.harga))) {
      setPesanProduk("Setiap barang memerlukan jumlah kemasan dan isi lebih dari 0.");
      beriPesan("Periksa rincian", "Jumlah kemasan dan isi harus lebih dari nol. Isi harga setiap produk.");
      return;
    }
    if (baris.some((b) => !b.harga.trim())) {
      setPesanProduk("Isi harga setiap barang, atau 0 jika gratis.");
      beriPesan("Periksa harga", "Isi harga per kemasan, atau 0 jika gratis.");
      return;
    }
    {
      const existing = new Map(produkList.map((p) => [normal(p.nama), p]));
      const bedaSatuan = rincian.find((b) => existing.has(normal(b.nama)) && existing.get(normal(b.nama))!.satuan_default !== b.satuan);
      if (bedaSatuan) {
        setPesanProduk(`Satuan ${bedaSatuan.nama} harus mengikuti satuan stok yang terdaftar.`);
        beriPesan("Periksa satuan", `${bedaSatuan.nama} sudah tercatat dengan satuan ${existing.get(normal(bedaSatuan.nama))!.satuan_default}. Pilih satuan tersebut.`);
        return;
      }
      const baru = [...new Map(rincian.filter((b) => !existing.has(normal(b.nama))).map((b) => [normal(b.nama), b])).values()].map((b) => ({
        id: makeUuid(), nama: b.nama, satuan_default: b.satuan, satuan_stok: b.satuan,
        jenis: b.kategori === "pupuk" ? "pupuk" : b.kategori === "pestisida" ? "semprot" : "lain",
        kategori: b.kategori, kelompok_barang: b.kelompok,
      }));
      const ids = new Map([...existing.entries()].map(([k, p]) => [k, p.id]));
      for (const it of notaItems) if (!ids.has(normal(it.produkNama))) ids.set(normal(it.produkNama), it.produkId);
      for (const p of baru) ids.set(normal(p.nama), p.id);
      const itemBaru = rincian.map((b) => {
        const asal = b.asal === "" ? undefined : notaItems[Number(b.asal)];
        return ({
        produkId: ids.get(normal(b.nama))!, produkNama: b.nama, satuan: b.satuan,
        produkDraf: !existing.has(normal(b.nama)) ? { kategori: b.kategori, kelompok: b.kelompok, merek: b.merek.trim() } : undefined,
        jumlahKemasan: b.jumlah, jenisKemasan: b.jenisKemasan,
        isiPerKemasan: konversiIsiKeSatuanStok(b.isiAsli, b.satuanIsi).isi,
        isiAsli: b.isiAsli, satuanIsi: b.satuanIsi, hargaPerKemasan: b.harga,
        tokoId: asal?.tokoKhusus ? asal.tokoId : notaTokoId || null,
        tokoBaruNama: asal?.tokoKhusus ? asal.tokoBaruNama : notaTokoBaruNama.trim(),
        tokoKhusus: asal?.tokoKhusus,
      }); });
      setNotaItems(itemBaru);
      setBarisProduk((prev) => {
        let idx = 0;
        return prev.map((b) => b.nama.trim() ? { ...b, asal: String(idx++) } : b);
      });
      if (lanjut) setLangkah(2);
      return true;
    }
  }

  function tambahKeNota(lanjutKePembayaran = false) {
    if (!produkTerpilih) {
      beriPesan("Validasi", "Pilih atau daftarkan produk terlebih dahulu.");
      return;
    }
    const jml = bacaInputDesimal(jumlahKemasan);
    const isi = bacaInputDesimal(isiPerKemasan);
    const hrg = Number(hargaKemasan.replace(/\D/g, "") || "0");
    if (!Number.isFinite(jml) || jml <= 0) {
      beriPesan("Validasi", "Jumlah kemasan harus lebih dari 0.");
      return;
    }
    if (!Number.isFinite(isi) || isi <= 0) {
      beriPesan("Validasi", `Isi per kemasan (${produkTerpilih.satuan_default}) wajib diisi > 0.`);
      return;
    }
    if (!hargaKemasan.trim() || !Number.isSafeInteger(hrg)) {
      beriPesan("Harga belum diisi", "Isi harga per kemasan, atau 0 bila gratis.");
      return;
    }
    setNotaItems((prev) => [
      ...prev,
      {
        produkId: produkTerpilih.id,
        produkNama: produkTerpilih.nama,
        satuan: produkTerpilih.satuan_default,
        jumlahKemasan: jml,
        jenisKemasan,
        isiPerKemasan: isi,
        hargaPerKemasan: hrg,
        tokoId: (showTokoPengecualian && itemTokoId ? itemTokoId : itemTokoBaruMode && showTokoPengecualian ? null : notaTokoId) || null,
        tokoBaruNama: showTokoPengecualian && itemTokoBaruMode ? itemTokoBaruTrim : notaTokoBaruNama.trim(),
        tokoKhusus: showTokoPengecualian && (!!itemTokoId || itemTokoBaruMode),
      },
    ]);
    setJumlahKemasan("");
    setJenisKemasan("pcs");
    setIsiPerKemasan("");
    setHargaKemasan("");
    // Reset pilihan produk agar bisa langsung tambah produk berikutnya
    setProdukId("");
    setCariProduk("");
    setItemTokoId("");
    setItemTokoBaruMode(false);
    setItemTokoBaruNama("");
    setShowTokoPengecualian(false);
    if (lanjutKePembayaran) setLangkah(2);
  }

  /** Daftarkan toko baru langsung dari form beli, lalu langsung memilihnya. */
  async function tambahTokoInline() {
    const nama = tokoKelolaNama.trim().replace(/\s+/g, " ");
    if (!nama) return;
    const tokoSama = tokoList.find((t) => normalisasiNamaProduk(t.nama) === normalisasiNamaProduk(nama));
    if (tokoSama) {
      beriPesan("Toko sudah ada", `Toko "${tokoSama.nama}" sudah terdaftar dan akan dipilih.`);
      setItemTokoId(tokoSama.id);
      if (!showTokoPengecualian) ubahTokoNota(tokoSama.id);
      setShowKelolaToko(false);
      return;
    }
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const id = makeUuid();
      const { error } = await supabase
        .from("toko")
        .insert({ id, nama, created_by: penggunaId });
      if (error) throw error;
      setTokoKelolaNama("");
      setCariToko("");
      setShowKelolaToko(false);
      setItemTokoId(id);
      if (!showTokoPengecualian) ubahTokoNota(id);
      setItemTokoBaruMode(false);
      await onSaved();
    } catch (e) {
      tampilkanError("Gagal", getErrMsg(e, "Gagal menambah toko."));
    } finally {
      setSaving(false);
    }
  }

  async function periksaSebelumSimpan() {
    if (semuaNota.some((n) => !tanggalNotaValid(n.tanggal))) {
      beriPesan("Tanggal tidak valid", "Periksa tanggal setiap nota sebelum menyimpan.");
      return false;
    }
    if (semuaNota.some((n) => !daftarSiklusBeli.some((s) => s.id === n.siklusId))) {
      beriPesan("Siklus tidak tersedia", "Pilih siklus yang masih berjalan untuk setiap nota.");
      setLangkah(0);
      return false;
    }
    if (semuaNota.some((n) => n.items.some((it) => !punyaTokoPembelian(it)))) {
      tampilkanError("Toko wajib diisi", "Pilih atau daftarkan toko untuk setiap barang pada setiap nota.");
      setLangkah(0);
      return false;
    }
    if (notaItems.length && !sudahPilihPembayaran) {
      setLangkah(2);
      setPesanPembayaran("Pilih metode pembayaran untuk nota ini terlebih dahulu.");
      return false;
    }
    if (semuaNota.length === 0) {
      beriPesan("Validasi", "Tambahkan minimal 1 produk ke dalam nota.");
      return false;
    }
    if (notaItems.length > 0 && !bayarGabungan && (metode === "transfer" || metode === "cadangan" || (metode === "tunai" && kasList.length > 1)) && !akunId) {
      beriPesan("Validasi", metode === "transfer"
        ? "Pilih rekening tujuan untuk pembayaran transfer."
        : metode === "cadangan" ? "Pilih akun tempat cadangan disimpan."
        : "Pilih akun kas yang membayar nota ini.");
      return false;
    }
    const akunList = (await hitungSemuaSaldoAkun()).filter((a) => a.aktif);
    const akunKasDefault = akunList.find((a) => a.jenis === "kas")?.id ?? null;
    const totalPerAkun = new Map<string, number>();
    const danaPerSiklusAkun = new Map<string, Map<string, number>>();
    const tambahDanaSiklusAkun = (idSiklus: string, idAkun: string, jumlah: number) => {
      const perAkun = danaPerSiklusAkun.get(idSiklus) ?? new Map<string, number>();
      perAkun.set(idAkun, (perAkun.get(idAkun) ?? 0) + jumlah);
      danaPerSiklusAkun.set(idSiklus, perAkun);
    };
    const cadanganPerSiklus = new Map<string, Map<string, number>>();
    const saldoCadanganPerSiklus = new Map<string, number>();
    const lokasiCadanganPerSiklus = new Map<string, Awaited<ReturnType<typeof muatLokasiCadangan>>["ringkasan"]>();
    const siklusDenganCadangan = [...new Set(semuaNota.filter((n) => n.metode === "cadangan" || n.bagianBayar?.some((p) => p.metode === "cadangan")).map((n) => n.siklusId))];
    for (const idSiklus of siklusDenganCadangan) {
      const { data, error } = await supabase.from("cadangan_mutasi").select("saldo_sesudah")
        .eq("siklus_id", idSiklus).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      saldoCadanganPerSiklus.set(idSiklus, Number(data?.saldo_sesudah ?? 0));
      lokasiCadanganPerSiklus.set(idSiklus, (await muatLokasiCadangan(idSiklus)).ringkasan);
    }
    const tambahCadanganAkun = (idSiklus: string, idAkun: string, jumlah: number) => {
      const perAkun = cadanganPerSiklus.get(idSiklus) ?? new Map<string, number>();
      perAkun.set(idAkun, (perAkun.get(idAkun) ?? 0) + jumlah);
      cadanganPerSiklus.set(idSiklus, perAkun);
    };
    const totalCadanganPerSiklus = new Map<string, number>();
    for (const nota of semuaNota) {
      const pesanBagian = validasiBagian(nota, akunList);
      if (pesanBagian) { beriPesan("Periksa pembayaran", pesanBagian); return false; }
      if (nota.bagianBayar) {
        for (const p of nota.bagianBayar) {
          const n = Number(p.nominal.replace(/\D/g, ""));
          totalPerAkun.set(p.akunId, (totalPerAkun.get(p.akunId) ?? 0) + n);
          if (p.metode !== "cadangan") tambahDanaSiklusAkun(nota.siklusId, p.akunId, n);
          if (p.metode === "cadangan") {
            totalCadanganPerSiklus.set(nota.siklusId, (totalCadanganPerSiklus.get(nota.siklusId) ?? 0) + n);
            tambahCadanganAkun(nota.siklusId, p.akunId, n);
          }
        }
        continue;
      }
      if (nota.admin > 0 && nota.metode !== "tunai" && nota.metode !== "transfer") {
        beriPesan("Validasi", "Admin nota memerlukan akun tunai atau transfer.");
        return false;
      }
      if (nota.metode === "hutang" && hitungNotaPembelianProporsional(nota.items, nota.ongkir).grandTotal <= 0) {
        beriPesan("Periksa hutang", "Nota hutang harus memiliki total lebih dari nol.");
        return false;
      }
      if (nota.metode === "cadangan") {
        const jumlah = hitungNotaPembelianProporsional(nota.items, nota.ongkir).grandTotal;
        if (!nota.akunId || !akunList.some((a) => a.id === nota.akunId)) {
          beriPesan("Lokasi belum dipilih", "Pilih akun tempat cadangan disimpan untuk setiap nota.");
          return false;
        }
        totalCadanganPerSiklus.set(nota.siklusId, (totalCadanganPerSiklus.get(nota.siklusId) ?? 0) + jumlah);
        tambahCadanganAkun(nota.siklusId, nota.akunId, jumlah);
        totalPerAkun.set(nota.akunId, (totalPerAkun.get(nota.akunId) ?? 0) + jumlah);
      }
      if (nota.metode !== "tunai" && nota.metode !== "transfer") continue;
      const idAkun = nota.akunId || (nota.metode === "tunai" ? akunKasDefault : null);
      if (!idAkun || !akunList.some((a) => a.id === idAkun && (nota.metode === "tunai" ? a.jenis === "kas" : a.jenis !== "kas"))) {
        beriPesan("Akun belum sesuai", "Pilih akun kas atau rekening yang sesuai pada setiap nota.");
        return false;
      }
      const total = hitungNotaPembelianProporsional(nota.items, nota.ongkir).grandTotal + nota.admin;
      totalPerAkun.set(idAkun, (totalPerAkun.get(idAkun) ?? 0) + total);
      tambahDanaSiklusAkun(nota.siklusId, idAkun, total);
    }
    for (const [idSiklus, jumlah] of totalCadanganPerSiklus) {
      if (jumlah > (saldoCadanganPerSiklus.get(idSiklus) ?? 0)) {
        beriPesan("Cadangan belum cukup", `Saldo cadangan siklus ${daftarSiklusBeli.find((s) => s.id === idSiklus)?.nama ?? "terpilih"} tidak cukup.`);
        return false;
      }
      const ringkasan = lokasiCadanganPerSiklus.get(idSiklus);
      if (!ringkasan?.lengkap || [...(cadanganPerSiklus.get(idSiklus) ?? new Map())].some(([id, n]) => (ringkasan.perAkun[id] ?? 0) < n)) {
        beriPesan("Periksa lokasi cadangan", `Lengkapi lokasi dan saldo akun cadangan untuk siklus ${daftarSiklusBeli.find((s) => s.id === idSiklus)?.nama ?? "terpilih"}.`);
        return false;
      }
    }
    for (const [idAkun, total] of totalPerAkun) {
      const akun = akunList.find((a) => a.id === idAkun);
      const cekSaldo = validasiSaldoAkun(akun, total);
      if (!cekSaldo.ok) {
        beriPesan(
          "Saldo tidak cukup",
          `${cekSaldo.pesan} Pilih akun lain atau kurangi nominal nota.`,
        );
        return false;
      }
    }
    for (const [idSiklus, perAkun] of danaPerSiklusAkun) {
      const { data, error } = await supabase.from("saldo_dana_siklus").select("akun_id, tersedia").eq("siklus_id", idSiklus);
      if (error) throw error;
      const tersedia = new Map((data ?? []).map((r) => [r.akun_id, Number(r.tersedia ?? 0)]));
      for (const [idAkun, jumlah] of perAkun) {
        if (jumlah > (tersedia.get(idAkun) ?? 0)) {
          const namaAkun = akunList.find((a) => a.id === idAkun)?.nama ?? "Akun";
          const namaSiklus = daftarSiklusBeli.find((s) => s.id === idSiklus)?.nama ?? "siklus terpilih";
          beriPesan("Dana siklus tidak cukup", `${namaAkun} pada ${namaSiklus} hanya memiliki ${formatRupiah(tersedia.get(idAkun) ?? 0)} dana yang dialokasikan. Alokasi dana terlebih dahulu atau pilih sumber lain.`);
          return false;
        }
      }
    }
    // Hitung nomor nota berikutnya untuk ditampilkan di konfirmasi
    const siklusNotaIds = new Set(semuaNota.map((n) => n.siklusId));
    const jumlahNotaPerSiklus = new Map<string, number>();
    for (const idSiklus of siklusNotaIds) {
      const { data, error } = await supabase.from("pembelian").select("kelompok_id").eq("siklus_id", idSiklus).not("kelompok_id", "is", null);
      if (error) throw error;
      jumlahNotaPerSiklus.set(idSiklus, new Set((data ?? []).map((r) => r.kelompok_id)).size + 1);
    }
    setNomorNotaPreview(Object.fromEntries(jumlahNotaPerSiklus));
    return true;
  }

  async function cekSebelumSimpan() {
    if (saving) return;
    setSaving(true);
    try {
      if (await periksaSebelumSimpan()) setShowConfirm(true);
    } catch (e) {
      tampilkanError("Saldo belum dapat diperiksa", getErrMsg(e, "Muat ulang saldo sebelum menyimpan."));
    } finally {
      setSaving(false);
    }
  }

  /** Foto dikirim hanya setelah pengguna menyetujui penyimpanan akhir. */
  async function kirimNotaTelegram(nota: NotaDraft, nomor: number) {
    const hasil = hitungNotaPembelianProporsional(nota.items, nota.ongkir);
    const caption = [
      `NOTA PEMBELIAN #${nomor}`,
      `Siklus: ${daftarSiklusBeli.find((s) => s.id === nota.siklusId)?.nama ?? "-"}`,
      `Tanggal: ${formatTanggalNota(nota.tanggal, true)}`,
      `Toko: ${[...new Set(nota.items.map((it) => it.tokoId ? tokoList.find((t) => t.id === it.tokoId)?.nama ?? it.tokoId : it.tokoBaruNama).filter(Boolean))].join(", ")}`,
      "",
      ...nota.items.map((it, i) => `${i + 1}. ${it.produkNama} · ${formatAngka(it.jumlahKemasan)} ${it.jenisKemasan} x ${formatAngka(it.isiAsli ?? it.isiPerKemasan)} ${it.satuanIsi ?? it.satuan} · ${formatRupiah(it.hargaPerKemasan)}/kemasan · ${formatRupiah(hasil.items[i].subtotal)}${it.tokoKhusus ? ` · Toko: ${tokoList.find((t) => t.id === it.tokoId)?.nama ?? it.tokoBaruNama}` : ""}`),
      "",
      `Ongkir: ${formatRupiah(nota.ongkir)}`,
      `Admin: ${formatRupiah(nota.admin)}`,
      `Total: ${formatRupiah(hasil.grandTotal + nota.admin)}`,
      nota.bagianBayar
        ? "Pembayaran: " + nota.bagianBayar.map((p) => `${p.metode} ${akunList.find((a) => a.id === p.akunId)?.nama ?? ""} ${formatRupiah(Number(p.nominal.replace(/\D/g, "")))}`).join("; ")
        : `Pembayaran: ${nota.metode} ${akunList.find((a) => a.id === nota.akunId)?.nama ?? ""}`.trim(),
    ].join("\n");
    const kunci = (nota.fotoDraf ?? "") + caption;
    const sudah = fotoTerkirim.current.get(kunci);
    if (sudah) return sudah;
    setSendingFoto(true);
    try {
      const { data, error } = await supabase.functions.invoke("kirim-foto-telegram", {
        body: { imageBase64: nota.fotoDraf ?? "", caption },
      });
      if (error || !data?.ok) {
        throw new Error(error?.message || data?.error || "Gagal mengirim nota ke Telegram.");
      }
      if (!data.message_id) throw new Error("ID pesan Telegram tidak diterima.");
      if (data.peringatan) peringatanTelegram.current.push(String(data.peringatan));
      const id = String(data.message_id);
      fotoTerkirim.current.set(kunci, id);
      return id;
    } finally {
      setSendingFoto(false);
    }
  }

  async function ambilFotoNota(kamera: boolean) {
    try {
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/*";
        if (kamera) input.setAttribute("capture", "environment");
        input.onchange = () => {
          const file = input.files?.[0];
          if (!file) return;
          if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
            tampilkanError("Foto tidak sesuai", "Pilih gambar maksimal 10 MB.");
            return;
          }
          const reader = new FileReader();
          reader.onload = () => { if (typeof reader.result === "string") { setFotoDraf(reader.result); setBuktiRef(""); } };
          reader.onerror = () => tampilkanError("Gagal membaca foto", "Pilih foto kembali.");
          reader.readAsDataURL(file);
        };
        input.click();
        return;
      }
      if (kamera) {
        const izin = await ImagePicker.requestCameraPermissionsAsync();
        if (!izin.granted) {
          tampilkanError("Izin kamera diperlukan", "Izinkan akses kamera melalui pengaturan perangkat.");
          return;
        }
      }
      const opsi: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"], base64: true, quality: 0.7,
      };
      const hasil = kamera ? await ImagePicker.launchCameraAsync(opsi) : await ImagePicker.launchImageLibraryAsync(opsi);
      if (hasil.canceled) return;
      const gambar = hasil.assets[0]?.base64;
      if (!gambar || gambar.length > 14 * 1024 * 1024) {
        tampilkanError("Foto tidak sesuai", "Pilih gambar maksimal 10 MB.");
        return;
      }
      setFotoDraf("data:image/jpeg;base64," + gambar);
      setBuktiRef("");
    } catch (e) {
      tampilkanError("Gagal memilih foto", getErrMsg(e, "Pilih foto kembali."));
    }
  }

  async function simpanNota() {
    if (perluPemeriksaan) return;
    setSaving(true);
    let notaTercatat = false;
    try {
      if (!(await periksaSebelumSimpan())) { setShowConfirm(false); return; }
      const penggunaId = await getPenggunaId();
      // Produk baru dibuat atau diaktifkan saat penyimpanan akhir.
      const drafProduk = semuaNota.flatMap((n) => n.items).filter((it) => it.produkDraf);
      const idProdukFinal = new Map<string, string>();
      if (drafProduk.length) {
        const daftarProduk = await muatDaftarNama("produk");
        const cocokNama = new Map((daftarProduk ?? []).map((p) => [normalisasiNamaProduk(p.nama), p]));
        for (const it of drafProduk) {
          const nama = normalisasiNamaProduk(it.produkNama);
          const lama = cocokNama.get(nama);
          if (lama) {
            if (lama.satuan_default !== it.satuan) throw new Error(`Satuan ${it.produkNama} harus ${lama.satuan_default}.`);
            if (lama.deleted_at) {
              const { error } = await supabase.from("produk").update({ deleted_at: null, deleted_by: null }).eq("id", lama.id);
              if (error) throw error;
            }
            idProdukFinal.set(it.produkId, lama.id);
          } else {
            const d = it.produkDraf!;
            const { error } = await supabase.from("produk").insert({
              id: it.produkId, nama: it.produkNama, satuan_default: it.satuan, satuan_stok: it.satuan,
              jenis: d.kategori === "pupuk" ? "pupuk" : d.kategori === "pestisida" ? "semprot" : "lain",
              kategori: d.kategori, kelompok_barang: d.kelompok,
              merek: d.merek || null,
            });
            if (error) throw error;
            cocokNama.set(nama, { id: it.produkId, nama: it.produkNama, satuan_default: it.satuan, deleted_at: null });
          }
        }
      }
      // Akun kas default untuk tunai; transfer wajib pilih rekening
      const akunKasDefault = akunList.find((a) => a.aktif && a.jenis === "kas")?.id ?? null;
      // Resolve toko per item: existing / buat baru / kosong.
      // Satu nama toko baru hanya dibuat sekali walau dipakai banyak item.
      const semuaItems = semuaNota.flatMap((n) => n.items);
      const normalisasiNama = (nama: string) => nama.trim().replace(/\s+/g, " ");
      const tokoBaruUnik = [...new Set(semuaItems.map((it) => normalisasiNama(it.tokoBaruNama)).filter(Boolean))];
      const tokoMap = new Map<string, { id: string; nama: string }>();
      const tokoTerdaftar = await muatDaftarNama("toko");
      for (const t of tokoTerdaftar) {
        if (!t.deleted_at) tokoMap.set(normalisasiNama(t.nama).toLowerCase(), { id: t.id, nama: t.nama });
      }
      for (const nama of tokoBaruUnik) {
        const kunci = normalisasiNama(nama).toLowerCase();
        if (tokoMap.has(kunci)) continue;
        const tokoLama = tokoTerdaftar.find((t) => normalisasiNama(t.nama).toLowerCase() === kunci);
        if (tokoLama) {
          const { error } = await supabase.from("toko").update({ deleted_at: null, deleted_by: null }).eq("id", tokoLama.id);
          if (error) throw error;
          tokoMap.set(kunci, { id: tokoLama.id, nama: tokoLama.nama });
          continue;
        }
        const idBaru = makeUuid();
        const { error: errToko } = await supabase
          .from("toko")
          .insert({ id: idBaru, nama, created_by: penggunaId });
        if (errToko) throw errToko;
        tokoMap.set(kunci, { id: idBaru, nama });
      }

      const resolveToko = (it: NotaItem): { id: string | null; nama: string | null } => {
        if (it.tokoId) {
          const t = tokoList.find((x) => x.id === it.tokoId);
          return { id: it.tokoId, nama: t?.nama ?? null };
        }
        const nama = normalisasiNama(it.tokoBaruNama);
        if (!nama) return { id: null, nama: null };
        const t = tokoMap.get(nama.toLowerCase());
        return t ? { id: t.id, nama: t.nama } : { id: null, nama };
      };

      // Nomor nota = preview saat konfirmasi (fallback: hitung ulang)
      const kelompokIds: string[] = [];
      const rows = semuaNota.flatMap((nota, notaIdx) => {
        const hasil = hitungNotaPembelianProporsional(nota.items, nota.ongkir);
        const kelompokId = makeUuid();
        kelompokIds.push(kelompokId);
        return nota.items.map((it, idx) => {
        const h = hasil.items[idx];
        const tk = resolveToko(it);
        return {
          id: makeUuid(),
          siklus_id: nota.siklusId,
          tanggal: nota.tanggal,
          supplier: tk.nama,
          toko_id: tk.id,
          produk_id: idProdukFinal.get(it.produkId) ?? it.produkId,
          jumlah: h.totalIsi,
          satuan: it.satuan,
          harga_satuan: h.totalIsi > 0 ? Math.round(h.subtotal / h.totalIsi) : 0,
          subtotal_barang: h.subtotal,
          jumlah_kemasan: it.jumlahKemasan,
          jenis_kemasan: it.jenisKemasan,
          isi_per_kemasan: it.isiAsli ?? it.isiPerKemasan,
          satuan_isi: it.satuanIsi ?? it.satuan,
          harga_per_kemasan: it.hargaPerKemasan,
          harga_per_satuan_dasar: h.biayaPerIsi,
          total_isi: h.totalIsi,
          ongkir: h.ongkirProporsional,
          kelompok_id: kelompokId,
          nomor_nota: nomorNotaUntuk(notaIdx),
          sumber_dana: nota.bagianBayar ? "campuran" : nota.metode === "cadangan" ? "cadangan" : nota.metode === "hutang" ? "hutang" : nota.metode === "pengelola" ? "pengelola" : nota.metode === "pribadi" ? "pribadi" : "kas",
          metode: !nota.bagianBayar && nota.metode === "transfer" ? "transfer" : "tunai",
          akun_id: !nota.bagianBayar && (nota.metode === "tunai" || nota.metode === "transfer") ? (nota.akunId || (nota.metode === "tunai" ? akunKasDefault : null)) : null,
          bukti_ref: nota.buktiRef.trim() || null,
          created_by: penggunaId,
        };
        });
      });
      const pembayaran: Record<string, unknown>[] = [];
      const pengeluaran: Record<string, unknown>[] = [];
      const cadangan: Record<string, unknown>[] = [];
      const utang: Record<string, unknown>[] = [];
      const saldoCadanganBaru = new Map<string, number>();
      for (const idSiklus of new Set(semuaNota.filter((n) => n.metode === "cadangan" || n.bagianBayar?.some((p) => p.metode === "cadangan")).map((n) => n.siklusId))) {
        const { data, error } = await supabase.from("cadangan_mutasi").select("saldo_sesudah")
          .eq("siklus_id", idSiklus).order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (error) throw error;
        saldoCadanganBaru.set(idSiklus, Number(data?.saldo_sesudah ?? 0));
      }
      for (const [idx, nota] of semuaNota.entries()) {
        const tanggal = nota.tanggal;
        const totalBarang = hitungNotaPembelianProporsional(nota.items, nota.ongkir).grandTotal;
        if (nota.bagianBayar) {
          const bagian = nota.bagianBayar;
          const nominal = bagian.map((p) => Number(p.nominal.replace(/\D/g, "")));
          const alokasi = bagiPembayaran([totalBarang, nota.admin], nominal);
          for (const [i, p] of bagian.entries()) {
            if (alokasi[0][i] > 0) pembayaran.push({
              kelompok_id: kelompokIds[idx], siklus_id: nota.siklusId, tanggal,
              sumber_dana: p.metode === "cadangan" ? "cadangan" : "kas", metode: p.metode === "cadangan" ? null : p.metode, akun_id: p.akunId,
              jumlah: alokasi[0][i], created_by: penggunaId,
            });
            if (alokasi[1][i] > 0) pengeluaran.push({
              id: makeUuid(), siklus_id: nota.siklusId, tanggal, kategori: "lain",
              barang_jasa: `Biaya admin nota pembelian #${nomorNotaUntuk(idx)}`,
              kegiatan: `Nota pembelian ${kelompokIds[idx]}`, total: alokasi[1][i],
              sumber_dana: p.metode === "cadangan" ? "cadangan" : "kas", akun_id: p.akunId, metode: p.metode === "cadangan" ? null : p.metode,
              status_anggaran: "dalam_pagu", created_by: penggunaId,
            });
            if (p.metode === "cadangan" && nominal[i] > 0) {
              const h = hitungKeluarCadangan(nominal[i], saldoCadanganBaru.get(nota.siklusId) ?? 0);
              if (h.kurang > 0) throw new Error("Saldo cadangan tidak cukup.");
              saldoCadanganBaru.set(nota.siklusId, h.saldoSesudah);
              cadangan.push({ id: makeUuid(), siklus_id: nota.siklusId, tanggal, jenis: "keluar",
                jumlah: h.keluar, saldo_sesudah: h.saldoSesudah, akun_id: p.akunId,
                pembelian_kelompok_id: kelompokIds[idx], keterangan: `Pembelian dan admin nota #${nomorNotaUntuk(idx)}`, created_by: penggunaId });
            }
          }
          continue;
        }
        if (nota.admin > 0) pengeluaran.push({
          id: makeUuid(), siklus_id: nota.siklusId, tanggal, kategori: "lain",
          barang_jasa: `Biaya admin nota pembelian #${nomorNotaUntuk(idx)}`,
          kegiatan: `Nota pembelian ${kelompokIds[idx]}`, total: nota.admin,
          sumber_dana: "kas", akun_id: nota.akunId || akunKasDefault,
          metode: nota.metode, status_anggaran: "dalam_pagu", created_by: penggunaId,
        });
        if (nota.metode === "cadangan") {
          const h = hitungKeluarCadangan(totalBarang, saldoCadanganBaru.get(nota.siklusId) ?? 0);
          if (h.kurang > 0) throw new Error("Saldo cadangan tidak cukup.");
          saldoCadanganBaru.set(nota.siklusId, h.saldoSesudah);
          if (h.keluar > 0) cadangan.push({
            id: makeUuid(), siklus_id: nota.siklusId, tanggal, jenis: "keluar",
            jumlah: h.keluar, saldo_sesudah: h.saldoSesudah, akun_id: nota.akunId,
            pembelian_kelompok_id: kelompokIds[idx],
            keterangan: `Pembelian Nota #${nomorNotaUntuk(idx)}`, created_by: penggunaId,
          });
        }
        if (nota.metode === "hutang") utang.push({
          id: makeUuid(), siklus_id: nota.siklusId, tanggal,
          pihak: [...new Set(nota.items.map((it) => resolveToko(it).nama).filter(Boolean))].join(", "),
          jenis: "pembelian",
          barang_jasa: `Pembelian Nota #${nomorNotaUntuk(idx)}: ${nota.items.map((it) => it.produkNama).join(", ")}`,
          jumlah: totalBarang, referensi_tabel: "pembelian",
          referensi_id: kelompokIds[idx], created_by: penggunaId,
        });
      }
      for (const [idx, nota] of semuaNota.entries()) {
        const referensi = await kirimNotaTelegram(nota, nomorNotaUntuk(idx));
        for (const baris of rows) if (baris.kelompok_id === kelompokIds[idx]) baris.bukti_ref = nota.buktiRef.trim() || (nota.fotoDraf ? referensi : null);
      }
      // Jika respons terputus, status transaksi perlu diperiksa sebelum mencoba ulang.
      notaTercatat = true;
      const { error } = await supabase.rpc("simpan_nota_pembelian", {
        p_pembelian: rows, p_pembayaran: pembayaran, p_pengeluaran: pengeluaran,
        p_cadangan: cadangan, p_utang: utang,
      });
      if (error) {
        if (error.code && error.code !== "PGRST000" && error.code !== "PGRST001") notaTercatat = false;
        throw error;
      }

      setShowConfirm(false);
      setLangkah(0);
      setNotaItems([]);
      setBarisProduk([{ ...BARIS_BARU }]);
      setNotaDrafts([]);
      setNotaTokoId("");
      setNotaTokoBaruNama("");
      setItemTokoId("");
      setItemTokoBaruMode(false);
      setItemTokoBaruNama("");
      setShowKelolaToko(false);
      setTokoKelolaNama("");
      setHargaInfo(null);
      setNomorNotaPreview({});
      setOngkirStr("");
      setAdminStr("");
      setBuktiRef("");
      setFotoDraf("");
      setTanggalNota(tanggalHariIniWib());
      setNotaSiklusId(siklusId);
      fotoTerkirim.current.clear();
      setBayarGabungan(false);
      setSudahPilihPembayaran(false);
      setPesanPembayaran("");
      setBagianBayar([{ metode: "tunai", akunId: "", nominal: "" }, { metode: "transfer", akunId: "", nominal: "" }]);
      setProdukId("");
      await onSaved();
      onClose();
      if (peringatanTelegram.current.length) {
        beriPesan("Nota tersimpan", peringatanTelegram.current.join("\n"));
        peringatanTelegram.current = [];
      }
    } catch (e) {
      if (notaTercatat) {
        setPerluPemeriksaan(true);
        setShowConfirm(false);
        tampilkanError("Status nota belum pasti", "Jangan simpan ulang sebelum memeriksa riwayat nota dan pembayaran. " + getErrMsg(e, "Respons penyimpanan terputus."));
      } else {
        tampilkanError("Gagal Simpan Nota", getErrMsg(e, "Gagal menyimpan nota pembelian.") +
          (fotoTerkirim.current.size ? " Pesan Telegram yang sudah terkirim akan digunakan kembali jika rincian tidak berubah." : ""));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.eyebrow}>PEMBELIAN</Text>
              <Text style={styles.title}>Catat nota pembelian</Text>
              <Text style={styles.hintText}>Siklus nota: {daftarSiklusBeli.find((s) => s.id === notaSiklusId)?.nama ?? "memuat…"}</Text>
              {notaSiklusId === siklusId && hst !== null ? <Text style={styles.hstBadge}>{formatHst(hst)}</Text> : null}
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={() => { setLangkah(0); onClose(); }}>
              <Text style={styles.closeBtnText}>× Tutup</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.progressRow}>
            {["Toko", "Produk", "Pembayaran"].map((nama, i) => (
              <TouchableOpacity key={nama} style={[styles.progressItem, langkah === i && styles.progressActive]} onPress={() => {
                if (saving || perluPemeriksaan) return;
                if (i === 2 && langkah !== 2) {
                  if (showBanyakProduk && (notaItems.length || barisProduk.some((b) => b.nama.trim()))) { void masukkanBanyakProduk(); return; }
                  if (notaItems.length) { setLangkah(2); return; }
                  if (!showBanyakProduk && produkTerpilih) { tambahKeNota(true); return; }
                  beriPesan("Produk belum masuk", "Isi barang pada nota terlebih dahulu."); return;
                }
                if (i === 1 && langkah === 2) {
                  setBarisProduk(barisDariNota(notaItems)); setShowBanyakProduk(true);
                }
                setLangkah(i);
              }}>
                <Text style={[styles.progressText, langkah === i && styles.progressTextActive]}>{langkah > i ? "✓" : i + 1} · {nama}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <ScrollView key={langkah} showsVerticalScrollIndicator style={[styles.scroll, { maxHeight: Math.max(120, tinggiLayar * 0.92 - 155) }]} keyboardShouldPersistTaps="handled">
            {langkah === 0 ? <>
            {notaDrafts.length ? <View style={styles.productCard}>
              <Text style={styles.stepTitle}>Nota sementara</Text>
              {notaDrafts.map((n, i) => <TouchableOpacity key={i} style={styles.outlineBtn} onPress={() => bukaNotaSementara(i)}>
                <Text style={styles.outlineBtnText}>Periksa nota {i + 1} · {daftarSiklusBeli.find((s) => s.id === n.siklusId)?.nama ?? "Siklus"} · {n.items.length} barang · {formatRupiah(hitungNotaPembelianProporsional(n.items, n.ongkir).grandTotal + n.admin)}</Text>
              </TouchableOpacity>)}
              <TouchableOpacity style={styles.primaryBtn} onPress={() => {
                if (notaItems.length || barisProduk.some((b) => b.nama.trim())) setLangkah(1);
                else void cekSebelumSimpan();
              }}>
                <Text style={styles.primaryBtnText}>{notaItems.length || barisProduk.some((b) => b.nama.trim()) ? "Lanjutkan nota aktif" : "Lihat konfirmasi semua nota"}</Text>
              </TouchableOpacity>
            </View> : null}
            <Text style={styles.stepTitle}>Dari toko mana?</Text>
            <Text style={styles.fieldLabel}>Tanggal nota (YYYY-MM-DD)</Text>
            <TextInput style={styles.input} value={tanggalNota} onChangeText={setTanggalNota} placeholder="2027-01-31" />
            <Text style={styles.hintText}>{formatTanggalNota(tanggalNota, true)}. Tanggal ini dipakai pada riwayat, bukti Telegram, dan pembayaran nota.</Text>
            <Text style={styles.fieldLabel}>Siklus yang menanggung nota ini</Text>
            <Text style={styles.stepHelp}>Semua barang, biaya, pembayaran, dan stok pada nota ini masuk ke satu siklus.</Text>
            <View style={styles.chipRow}>
              {daftarSiklusBeli.map((s) => <TouchableOpacity key={s.id} style={[styles.chip, notaSiklusId === s.id && styles.chipActive]} onPress={() => setNotaSiklusId(s.id)}>
                <Text style={[styles.chipText, notaSiklusId === s.id && styles.chipTextActive]}>{s.nama}</Text>
              </TouchableOpacity>)}
            </View>
            <Text style={styles.hintText}>Nota fisik yang dipakai dua siklus perlu dicatat sebagai dua alokasi nota. Bagi ongkir/admin sesuai nilai masing-masing, lalu pilih siklus dan sumber dananya per alokasi. Foto bukti bisa dipilih lagi untuk nota alokasi berikutnya.</Text>
            <Text style={styles.fieldLabel}>Cari toko terdaftar</Text>
            <TextInput style={styles.input} value={cariToko} onChangeText={setCariToko} placeholder="Ketik nama toko" />
            <Text style={styles.stepHelp}>Pilih toko pada nota. Jika belum terdaftar, tambahkan di bawah.</Text>
            <View style={{ backgroundColor: warna.langit_E0F2FE, borderColor: warna.langit_0369A1, borderWidth: 2, borderRadius: 10, padding: 12, marginBottom: 10 }}>
              <Text style={[styles.label, { color: warna.langit_0C4A6E, fontSize: 16, fontWeight: "700" }]}>Toko tempat membeli</Text>
              <Text style={{ color: warna.sian_164E63, fontSize: 13 }}>Wajib pilih toko atau penjual online/offline untuk nota ini.</Text>
              <Text style={{ color: warna.langit_0C4A6E, fontWeight: "700", marginVertical: 6 }}>Terpilih: {tokoList.find((t) => t.id === notaTokoId)?.nama ?? "Belum memilih toko"}</Text>
              <View style={styles.chipRow}>
                {tokoList.filter((t) => normalisasiNamaProduk(t.nama).includes(normalisasiNamaProduk(cariToko))).map((t) => (
                  <TouchableOpacity key={t.id} style={[styles.chip, notaTokoId === t.id && styles.chipActive]} onPress={() => { ubahTokoNota(t.id); setShowKelolaToko(false); }}>
                    <Text style={[styles.chipText, notaTokoId === t.id && styles.chipTextActive]}>{t.nama}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={[styles.chip, { backgroundColor: warna.langit_075985, borderColor: warna.langit_075985 }]} onPress={() => setShowKelolaToko(true)}>
                  <Text style={styles.chipTextActive}>+ Tambah toko</Text>
                </TouchableOpacity>
              </View>
              {showKelolaToko ? (
                <View style={{ gap: 6, marginTop: 6 }}>
                  <TextInput style={styles.input} value={tokoKelolaNama} onChangeText={setTokoKelolaNama} placeholder="Nama toko baru" />
                  {tokoKelolaNama.trim() ? tokoList.filter((t) => normalisasiNamaProduk(t.nama).includes(normalisasiNamaProduk(tokoKelolaNama))).slice(0, 5).map((t) => (
                    <TouchableOpacity key={t.id} style={styles.outlineBtn} onPress={() => { ubahTokoNota(t.id); setShowKelolaToko(false); setTokoKelolaNama(""); }}>
                      <Text style={styles.outlineBtnText}>Pakai toko terdaftar · {t.nama}</Text>
                    </TouchableOpacity>
                  )) : null}
                  <TouchableOpacity style={styles.primaryBtn} onPress={tambahTokoInline} disabled={saving || !tokoKelolaNama.trim()}>
                    <Text style={styles.primaryBtnText}>Daftarkan dan pilih toko</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setShowKelolaToko(false)}><Text style={styles.linkText}>Batal tambah toko</Text></TouchableOpacity>
                </View>
              ) : null}
            </View>
            </> : null}
            {langkah === 1 ? <>
            <TouchableOpacity
              style={[styles.outlineBtn, { marginVertical: 8 }]}
                onPress={async () => {
                  if (showBanyakProduk) {
                    if (barisProduk.some((b) => b.nama.trim()) && !(await masukkanBanyakProduk(false))) return;
                  } else {
                    setBarisProduk(barisDariNota(notaItems));
                  }
                  setShowBanyakProduk(!showBanyakProduk);
                  setShowProdukBaru(false);
                }}
            >
              <Text style={styles.outlineBtnText}>{showBanyakProduk ? "Cari produk satu per satu" : "Input banyak produk sekaligus"}</Text>
            </TouchableOpacity>
            {showBanyakProduk ? (
              <View style={styles.subBox}>
                <Text style={styles.stepTitle}>Produk pada nota</Text>
                <Text style={styles.stepHelp}>Ketik nama untuk mencari produk. Isi satu kartu untuk setiap barang pada nota.</Text>
                {barisProduk.map((b, i) => {
                  const ubah = (field: keyof typeof b, value: string) => setBarisProduk((prev) => prev.map((r, j) => j === i ? { ...r, [field]: value } : r));
                  const kata = normalisasiNamaProduk(b.nama);
                  const sama = kata ? produkList.find((p) => normalisasiNamaProduk(p.nama) === kata) : undefined;
                  const saran = kata && !sama ? produkList.filter((p) => normalisasiNamaProduk(p.nama).includes(kata)).slice(0, 5) : [];
                  const terakhir = sama ? riwayatTerakhir[sama.id] : undefined;
                  const jumlahPratinjau = bacaInputDesimal(b.jumlah);
                  const isiPratinjau = bacaInputDesimal(b.isi);
                  const hargaPratinjau = Number(b.harga.replace(/\D/g, ""));
                  const pratinjau = jumlahPratinjau > 0 && isiPratinjau > 0 && b.harga.trim() && Number.isFinite(hargaPratinjau)
                    ? hitungNotaPembelianProporsional([{ jumlahKemasan: jumlahPratinjau, isiPerKemasan: konversiIsiKeSatuanStok(isiPratinjau, b.satuanIsi).isi, hargaPerKemasan: hargaPratinjau }], 0).items[0] : null;
                  return (
                    <View key={i} style={styles.productCard}>
                      <Text style={styles.productTitle}>Barang {i + 1}</Text>
                      <Text style={styles.fieldLabel}>Nama produk</Text>
                      <TextInput style={styles.input} placeholder="Cari nama atau ketik produk baru" value={b.nama} onChangeText={(v) => {
                        const cocok = produkList.find((p) => normalisasiNamaProduk(p.nama) === normalisasiNamaProduk(v));
                        setBarisProduk((prev) => prev.map((r, j) => j === i ? {
                          ...r, nama: v, satuan: cocok?.satuan_default ?? r.satuan,
                          satuanIsi: cocok && satuanDasarIsi(r.satuanIsi) !== cocok.satuan_default ? cocok.satuan_default : r.satuanIsi,
                        } : r));
                      }} />
                      {sama ? (
                        <Text style={styles.existingBadge}>Produk terdaftar · {sama.nama}</Text>
                      ) : kata ? (
                        <Text style={styles.newBadge}>Produk baru · Akan didaftarkan</Text>
                      ) : null}
                      {terakhir ? <View style={{ backgroundColor: warna.langit_E0F2FE, borderRadius: 10, padding: 10, gap: 4 }}>
                        <Text style={{ color: warna.langit_075985, fontWeight: "700" }}>Pembelian terakhir</Text>
                        <Text style={{ color: warna.sian_164E63, fontSize: 13 }}>
                          {formatTanggalNota(terakhir.tanggal, true)} · {tokoList.find((t) => t.id === terakhir.toko_id)?.nama ?? terakhir.supplier ?? "Toko tidak tercatat"}
                        </Text>
                        <Text style={{ color: warna.sian_164E63, fontSize: 13 }}>
                          {terakhir.harga_per_kemasan == null ? "Harga kemasan tidak tercatat" : formatRupiah(terakhir.harga_per_kemasan)}
                          {" / "}{terakhir.jenis_kemasan ?? "kemasan"} · {terakhir.isi_per_kemasan == null ? "?" : formatAngka(terakhir.isi_per_kemasan)} {terakhir.satuan_isi ?? ""}
                        </Text>
                        {terakhir.isi_per_kemasan && satuanDasarIsi(terakhir.satuan_isi) === b.satuan && terakhir.harga_per_kemasan != null ? (
                          <TouchableOpacity style={styles.outlineBtn} onPress={() => setBarisProduk((prev) => prev.map((r, j) => j === i ? {
                            ...r, isi: formatInputDesimal(String(terakhir.isi_per_kemasan).replace(".", ",")), satuanIsi: terakhir.satuan_isi ?? r.satuanIsi, harga: formatInputRibuan(String(terakhir.harga_per_kemasan)),
                            jenisKemasan: terakhir.jenis_kemasan ?? r.jenisKemasan,
                          } : r))}>
                            <Text style={styles.outlineBtnText}>Pakai isi dan harga terakhir</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View> : null}
                      {kata && !sama ? <>
                        <Text style={styles.fieldLabel}>Merek (opsional)</Text>
                        <TextInput style={styles.input} placeholder="Nama merek" value={b.merek} onChangeText={(v) => ubah("merek", v)} />
                        <Text style={styles.fieldLabel}>Kategori produk baru</Text>
                        <View style={styles.chipRow}>
                          {KATEGORI_BARANG.map(([k, l]) => <TouchableOpacity key={k} style={[styles.chip, b.kategori === k && styles.chipActive]} onPress={() => ubah("kategori", k)}>
                            <Text style={[styles.chipText, b.kategori === k && styles.chipTextActive]}>{l}</Text>
                          </TouchableOpacity>)}
                        </View>
                        <Text style={styles.fieldLabel}>Kelompok barang</Text>
                        <View style={styles.chipRow}>
                          {KELOMPOK_BARANG.map(([k, l]) => <TouchableOpacity key={k} style={[styles.chip, b.kelompok === k && styles.chipActive]} onPress={() => ubah("kelompok", k)}>
                            <Text style={[styles.chipText, b.kelompok === k && styles.chipTextActive]}>{l}</Text>
                          </TouchableOpacity>)}
                        </View>
                      </> : null}
                      {saran.map((p) => <TouchableOpacity key={p.id} style={styles.outlineBtn} onPress={() => setBarisProduk((prev) => prev.map((r, j) => j === i ? { ...r, nama: p.nama, satuan: p.satuan_default, satuanIsi: p.satuan_default } : r))}>
                        <Text style={styles.outlineBtnText}>Pakai {p.nama} · {p.satuan_default}</Text>
                      </TouchableOpacity>)}
                      <Text style={styles.fieldLabel}>Jenis kemasan</Text>
                      <View style={styles.chipRow}>
                        {PILIHAN_KEMASAN.map((u) => <TouchableOpacity key={u} style={[styles.chip, b.jenisKemasan === u && styles.chipActive]} onPress={() => ubah("jenisKemasan", u)}>
                          <Text style={[styles.chipText, b.jenisKemasan === u && styles.chipTextActive]}>{u}</Text>
                        </TouchableOpacity>)}
                      </View>
                      <Text style={styles.fieldLabel}>Satuan isi per kemasan</Text>
                      <View style={styles.chipRow}>
                        {PILIHAN_SATUAN_ISI.filter((u) => !sama || satuanDasarIsi(u) === sama.satuan_default).map((u) => <TouchableOpacity key={u} style={[styles.chip, b.satuanIsi === u && styles.chipActive]} onPress={() => setBarisProduk((prev) => prev.map((r, j) => j === i ? { ...r, satuanIsi: u, satuan: satuanDasarIsi(u) ?? r.satuan } : r))}>
                          <Text style={[styles.chipText, b.satuanIsi === u && styles.chipActive]}>{u}</Text>
                        </TouchableOpacity>)}
                      </View>
                      <Text style={styles.hintText}>Stok dicatat dalam {b.satuan}. Isi kemasan otomatis dikonversi.</Text>
                      <Text style={styles.fieldLabel}>Jumlah dan isi</Text>
                      <View style={styles.fieldRow}>
                      <View style={styles.fieldColumn}>
                      <Text style={styles.smallLabel}>Jumlah {b.jenisKemasan}</Text>
                      <TextInput style={styles.input} placeholder="Mis. 2" keyboardType="decimal-pad" value={b.jumlah} onChangeText={(v) => ubah("jumlah", formatInputDesimal(v))} />
                      </View>
                      <View style={styles.fieldColumn}>
                      <Text style={styles.smallLabel}>Isi per kemasan</Text>
                      <TextInput style={styles.input} placeholder={`Isi per kemasan (${b.satuanIsi})`} keyboardType="decimal-pad" value={b.isi} onChangeText={(v) => ubah("isi", formatInputDesimal(v))} />
                      </View>
                      </View>
                      <Text style={styles.fieldLabel}>Harga per kemasan (Rp)</Text>
                      <TextInput style={styles.input} placeholder="Harga per kemasan (Rp)" keyboardType="numeric" value={b.harga} onChangeText={(v) => ubah("harga", formatInputRibuan(v))} />
                      {pratinjau ? <Text style={styles.existingBadge}>Subtotal {formatRupiah(pratinjau.subtotal)} · Stok masuk {formatAngka(pratinjau.totalIsi)} {b.satuan}</Text> : null}
                      {barisProduk.length > 1 ? <TouchableOpacity onPress={() => setBarisProduk((prev) => prev.filter((_, j) => j !== i))}><Text style={{ color: warna.merahTua, fontWeight: "700" }}>Hapus baris</Text></TouchableOpacity> : null}
                    </View>
                  );
                })}
                <TouchableOpacity style={styles.outlineBtn} onPress={() => setBarisProduk((prev) => [...prev, { ...BARIS_BARU }])}>
                  <Text style={styles.outlineBtnText}>+ Tambah baris produk</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.primaryBtn} disabled={saving} onPress={() => void masukkanBanyakProduk()}>
                  <Text style={styles.primaryBtnText}>{saving ? "Menyiapkan..." : "Lanjut ke pembayaran"}</Text>
                </TouchableOpacity>
                {pesanProduk ? <Text style={{ color: warna.merahTua, fontWeight: "700", marginTop: 8 }}>{pesanProduk}</Text> : null}
              </View>
            ) : null}
            {!showBanyakProduk ? <>
            <View style={styles.rowBetween}>
              <Text style={styles.label}>1. Pilih produk yang dibeli</Text>
              <TouchableOpacity onPress={() => setShowProdukBaru((v) => !v)}>
                <Text style={styles.linkText}>
                  {showProdukBaru ? "Pilih Produk Lama" : "+ Daftarkan Produk Baru"}
                </Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={[styles.input, { marginBottom: 6 }]}
              value={cariProduk}
              onChangeText={(teks) => { setCariProduk(teks); setProdukId(""); setShowProdukBaru(false); }}
              placeholder="Cari produk yang sudah terdaftar..."
            />
            <Text style={[styles.hintText, { fontWeight: "700", marginBottom: 4 }]}>
              {cariProduk.trim()
                ? `Hasil pencarian (${produkList.filter((p) => p.nama.toLowerCase().includes(cariProduk.trim().toLowerCase())).length})`
                : "Produk lama — ketuk salah satu untuk memilih"}
            </Text>
            {cariProduk.trim() && produkList.filter((p) => p.nama.toLowerCase().includes(cariProduk.trim().toLowerCase())).length === 0 ? (
              <View style={{ backgroundColor: warna.kuning_FFF8E1, borderColor: warna.kuning_FFB300, borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 8 }}>
                <Text style={{ color: warna.cokelat_6D4C41, fontWeight: "700" }}>
                  Produk “{cariProduk.trim()}” belum terdaftar.
                </Text>
                <Text style={[styles.hintText, { marginTop: 3 }]}>Tambahkan sebagai produk baru. Sistem akan langsung mengarahkannya ke rincian pembelian.</Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, { marginTop: 8 }]}
                  onPress={() => {
                    setNamaBaru(cariProduk.trim());
                    setMerekBaru("");
                    setShowProdukBaru(true);
                  }}
                >
                  <Text style={styles.primaryBtnText}>Tambah “{cariProduk.trim()}” sebagai Produk Baru</Text>
                </TouchableOpacity>
                {produkMirip.length > 0 ? (
                  <View style={{ marginTop: 8 }}>
                    <Text style={[styles.hintText, { fontWeight: "700" }]}>Mungkin maksud Anda:</Text>
                    <View style={styles.chipRow}>
                      {produkMirip.map((p) => (
                        <TouchableOpacity key={p.id} style={styles.chip} onPress={() => { setProdukId(p.id); setCariProduk(p.nama); }}>
                          <Text style={styles.chipText}>{p.nama} ({p.satuan_default})</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}
            <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
              <View style={styles.chipRow}>
                {produkList
                  .filter((p) => p.nama.toLowerCase().includes(cariProduk.trim().toLowerCase()))
                  .map((p) => {
                    const aktif = produkId === p.id;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.chip, aktif && styles.chipActive]}
                        onPress={() => { setProdukId(p.id); setCariProduk(p.nama); setShowProdukBaru(false); }}
                      >
                        <Text style={[styles.chipText, aktif && styles.chipTextActive]}>
                          {p.nama} ({p.satuan_default})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
              </View>
            </ScrollView>

            {showProdukBaru ? (
              <View style={styles.subBox}>
                <Text style={[styles.label, { color: warna.hijauTua }]}>Daftarkan produk yang belum ada</Text>
                <Text style={styles.hintText}>Setelah disimpan, isi jumlah kemasan dan harga untuk memasukkan produk ke nota.</Text>
                <TextInput
                  style={styles.input}
                  value={namaBaru}
                  onChangeText={setNamaBaru}
                  placeholder="Nama produk baru"
                />
                <TextInput style={styles.input} value={merekBaru} onChangeText={setMerekBaru} placeholder="Merek (opsional)" />
                <Text style={styles.label}>Satuan Terkecil</Text>
                <View style={styles.chipRow}>
                  {PILIHAN_SATUAN.map((s) => (
                    <TouchableOpacity
                      key={s}
                      style={[styles.chip, satuanBaru === s && styles.chipActive]}
                      onPress={() => setSatuanBaru(s)}
                    >
                      <Text style={[styles.chipText, satuanBaru === s && styles.chipTextActive]}>
                        {s}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.label}>Jenis</Text>
                <Text style={styles.hintText}>
                  Obat & cairan lain pilih "Semprot/Cair". Kocor = pupuk butiran yang ditabur/larut ke akar.
                </Text>
                <View style={styles.chipRow}>
                  {(
                    [
                      { k: "pupuk", l: "Pupuk" },
                      { k: "kocor", l: "Kocor / Tabur" },
                      { k: "semprot", l: "Semprot / Cair" },
                      { k: "lain", l: "Lainnya" },
                    ] as const
                  ).map((j) => (
                    <TouchableOpacity
                      key={j.k}
                      style={[styles.chip, jenisBaru === j.k && styles.chipActive]}
                      onPress={() => setJenisBaru(j.k)}
                    >
                      <Text style={[styles.chipText, jenisBaru === j.k && styles.chipTextActive]}>
                        {j.l}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.label}>Kategori barang</Text>
                <View style={styles.chipRow}>
                  {[
                    ["pupuk", "Pupuk"], ["zpt", "ZPT"], ["pestisida", "Pestisida"],
                    ["media_tanam", "Media tanam"], ["alat_pertanian", "Alat pertanian"],
                    ["mulsa_terpal", "Mulsa/Terpal"], ["lainnya", "Lainnya"],
                  ].map(([k, l]) => (
                    <TouchableOpacity key={k} style={[styles.chip, kategoriBaru === k && styles.chipActive]} onPress={() => setKategoriBaru(k)}>
                      <Text style={[styles.chipText, kategoriBaru === k && styles.chipTextActive]}>{l}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.label}>Kelompok barang</Text>
                <View style={styles.chipRow}>
                  {([["persediaan", "Persediaan"], ["aset", "Aset/alat"], ["jasa", "Jasa"], ["lainnya", "Lainnya"]] as const).map(([k, l]) => (
                    <TouchableOpacity key={k} style={[styles.chip, kelompokBaru === k && styles.chipActive]} onPress={() => setKelompokBaru(k)}>
                      <Text style={[styles.chipText, kelompokBaru === k && styles.chipTextActive]}>{l}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {jenisBaru === "semprot" ? (
                  <>
                    <Text style={styles.label}>Bahan aktif (opsional)</Text>
                    <TextInput
                      style={styles.input}
                      value={bahanBaru}
                      onChangeText={setBahanBaru}
                      placeholder="Contoh: Abamectin 3%"
                    />
                    <Text style={styles.label}>Keterangan lain (opsional)</Text>
                    <TextInput
                      style={styles.input}
                      value={unsurBaru}
                      onChangeText={setUnsurBaru}
                      placeholder="Contoh: botol 500ml"
                    />
                  </>
                ) : (
                  <>
                    <Text style={styles.label}>Unsur hara / kandungan (opsional)</Text>
                    <TextInput
                      style={styles.input}
                      value={unsurBaru}
                      onChangeText={setUnsurBaru}
                      placeholder={
                        jenisBaru === "pupuk" || jenisBaru === "kocor"
                          ? "Contoh: 16-16-16 / 1% Zn"
                          : "Contoh: kandungan zat"
                      }
                    />
                    {jenisBaru === "lain" ? (
                      <>
                        <Text style={styles.label}>Bahan aktif (opsional)</Text>
                        <TextInput
                          style={styles.input}
                          value={bahanBaru}
                          onChangeText={setBahanBaru}
                          placeholder="Contoh: Abamectin 3%"
                        />
                      </>
                    ) : null}
                  </>
                )}
                {produkBaruTerakhir ? (
                  <Text style={[styles.hintText, { color: warna.hijau, fontWeight: "700" }]}>
                    ✓ "{produkBaruTerakhir}" tersimpan dan sudah dipilih untuk item nota ini.
                  </Text>
                ) : null}
                <TouchableOpacity
                  style={[styles.primaryBtn, { marginTop: 8 }]}
                  onPress={simpanProdukBaru}
                  disabled={saving}
                >
                  <Text style={styles.primaryBtnText}>Simpan & Pilih Produk</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {/* 2. Input Kemasan & Harga — tampil begitu produk terpilih,
                termasuk produk baru yang baru disimpan (form massal tetap terbuka) */}
            {produkTerpilih && (
              <View style={styles.subBox}>
                <Text style={[styles.label, { color: warna.hijauTua }]}>
                  2. Isi rincian pembelian — {produkTerpilih.nama} ({produkTerpilih.satuan_default})
                </Text>
                <Text style={styles.label}>Satuan kemasan pembelian</Text>
                <View style={styles.chipRow}>
                  {PILIHAN_KEMASAN.map((u) => <TouchableOpacity key={u} style={[styles.chip, jenisKemasan === u && styles.chipActive]} onPress={() => setJenisKemasan(u)}>
                    <Text style={[styles.chipText, jenisKemasan === u && styles.chipTextActive]}>{u}</Text>
                  </TouchableOpacity>)}
                </View>
                <TextInput
                  style={styles.input}
                  value={jumlahKemasan}
                  onChangeText={(t) => setJumlahKemasan(formatInputDesimal(t))}
                  placeholder={`Jumlah ${jenisKemasan} (mis. 2)`}
                  keyboardType="numeric"
                />
                <TextInput
                  style={[styles.input, { marginTop: 6 }]}
                  value={isiPerKemasan}
                  onChangeText={(t) => setIsiPerKemasan(formatInputDesimal(t))}
                  placeholder={`Isi per kemasan dalam ${produkTerpilih.satuan_default} (mis. 500)`}
                  keyboardType="numeric"
                />
                <TextInput
                  style={[styles.input, { marginTop: 6 }]}
                  value={hargaKemasan}
                  onChangeText={(t) => setHargaKemasan(formatInputRibuan(t))}
                  placeholder="Harga per kemasan (Rp, isi 0 bila gratis)"
                  keyboardType="numeric"
                />
                <TouchableOpacity onPress={() => setShowTokoPengecualian((v) => !v)}>
                  <Text style={styles.linkText}>{showTokoPengecualian ? "Sembunyikan toko khusus produk" : "Produk ini dibeli dari toko berbeda?"}</Text>
                </TouchableOpacity>
                {showTokoPengecualian ? <Text style={styles.hintText}>Secara default produk memakai toko nota.</Text> : null}
                {showKelolaToko ? (
                  <View style={{ flexDirection: "row", gap: 8, alignItems: "center", marginBottom: 6 }}>
                    <TextInput
                      style={[styles.input, { flex: 1, marginTop: 0 }]}
                      value={tokoKelolaNama}
                      onChangeText={setTokoKelolaNama}
                      placeholder="Nama toko baru..."
                    />
                    <TouchableOpacity
                      style={[styles.primaryBtn, { paddingHorizontal: 12 }]}
                      onPress={tambahTokoInline}
                      disabled={saving}
                    >
                      <Text style={styles.primaryBtnText}>Simpan</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
                {showTokoPengecualian ? <View style={styles.chipRow}>
                  <TouchableOpacity
                    style={[styles.chip, !itemTokoId && !itemTokoBaruMode && styles.chipActive]}
                    onPress={() => {
                      setItemTokoId("");
                      setItemTokoBaruMode(false);
                    }}
                  >
                    <Text style={[styles.chipText, !itemTokoId && !itemTokoBaruMode && styles.chipTextActive]}>
                      Ikuti toko nota
                    </Text>
                  </TouchableOpacity>
                  {tokoList.map((t) => (
                    <TouchableOpacity
                      key={t.id}
                      style={[styles.chip, itemTokoId === t.id && styles.chipActive]}
                      onPress={() => {
                        setItemTokoId(t.id);
                        setItemTokoBaruMode(false);
                      }}
                    >
                      <Text style={[styles.chipText, itemTokoId === t.id && styles.chipTextActive]}>
                        {t.nama}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={[styles.chip, itemTokoBaruMode && styles.chipActive]}
                    onPress={() => {
                      setItemTokoBaruMode((v) => !v);
                      setItemTokoId("");
                    }}
                  >
                    <Text style={[styles.chipText, itemTokoBaruMode && styles.chipTextActive]}>
                      + Toko Baru
                    </Text>
                  </TouchableOpacity>
                </View> : null}
                {itemTokoBaruMode ? (
                  <TextInput
                    style={[styles.input, { marginTop: 6 }]}
                    value={itemTokoBaruNama}
                    onChangeText={setItemTokoBaruNama}
                    placeholder="Nama toko baru — didaftarkan otomatis saat simpan"
                  />
                ) : null}
                {previewBiayaPerIsi !== null && (
                  <View
                    style={{
                      backgroundColor: warna.hijauPucat,
                      borderRadius: 8,
                      padding: 8,
                      marginTop: 6,
                    }}
                  >
                    <Text style={{ fontSize: 16, fontWeight: "700", color: warna.hijau }}>
                      ≈ {formatRupiah(previewBiayaPerIsi ?? 0)} per {produkTerpilih.satuan_default}
                    </Text>
                    <Text style={styles.hintText}>
                      Harga per satuan terkecil — inilah yang tercatat di stok & perhitungan HPP,
                      berapa pun ukuran kemasannya.
                    </Text>
                  </View>
                )}
                {hargaInfo ? (
                  <Text style={[styles.hintText, { color: warna.hijau }]}>{hargaInfo}</Text>
                ) : null}
                {riwayatRows.length > 0 ? (
                  <View style={{ marginTop: 4 }}>
                    <Text style={[styles.hintText, { fontWeight: "700" }]}>
                      Riwayat beli produk ini (siklus ini):
                    </Text>
                    {riwayatRows.slice(0, 5).map((r, i) => (
                      <Text key={i} style={styles.hintText}>
                        {formatTanggalNota(r.tanggal, true)} · {r.tokoNama} · {r.jumlah} {r.satuan} ·{" "}
                        {formatRupiah(r.harga_satuan)}/{r.satuan}
                      </Text>
                    ))}
                  </View>
                ) : produkTerpilih ? (
                  <Text style={styles.hintText}>Belum pernah beli produk ini di siklus ini.</Text>
                ) : null}
                <TouchableOpacity style={[styles.outlineBtn, { marginTop: 8 }]} onPress={() => tambahKeNota()}>
                  <Text style={styles.outlineBtnText}>Masukkan barang ke nota</Text>
                </TouchableOpacity>
              </View>
            )}

            </> : null}
            {/* 3. Daftar Item Nota & Ongkir — selalu tampil agar alur jelas */}
            <View style={styles.subBox}>
              <Text style={styles.label}>3. Daftar Nota ({semuaNota.length} nota, {notaItems.length} produk aktif)</Text>
              {notaDrafts.map((n, i) => (
                <View key={`draft-${i}`} style={{ backgroundColor: warna.hijauPucat, borderRadius: 8, padding: 8, marginBottom: 6 }}>
                  <Text style={{ fontWeight: "700", color: warna.hijauTua }}>Nota {i + 1} tersimpan sementara</Text>
                  <Text style={styles.hintText}>{n.items.length} produk · Toko {(tokoList.find((t) => t.id === n.tokoId)?.nama ?? n.tokoBaruNama) || "Umum"} · Ongkir {formatRupiah(n.ongkir)} · Total {formatRupiah(hitungNotaPembelianProporsional(n.items, n.ongkir).grandTotal)}</Text>
                </View>
              ))}
              {notaItems.length === 0 ? (
                <Text style={styles.hintText}>
                  Belum ada item — pilih/daftarkan produk di langkah 1, lalu isi rincian & tekan
                  "+ Masukkan ke Daftar Nota".
                </Text>
              ) : (
                notaItems.map((it, idx) => {
                  const h = hasilNota.items[idx];
                  return (
                    <View key={`${it.produkId}-${idx}`} style={styles.notaRow}>
                      <Text style={{ flex: 1, fontSize: 13 }}>
                        {it.produkNama}: {formatAngka(it.jumlahKemasan)} {it.jenisKemasan} × {formatAngka(it.isiAsli ?? it.isiPerKemasan)} {it.satuanIsi ?? it.satuan}
                        {(() => {
                          const tn = it.tokoId
                            ? tokoList.find((t) => t.id === it.tokoId)?.nama
                            : it.tokoBaruNama.trim();
                          return tn ? ` @ ${tn}` : "";
                        })()}{" "}
                        · {formatRupiah(h.total)} (ongkir {formatRupiah(h.ongkirProporsional)}) ·{" "}
                        {formatRupiah(h.biayaPerIsi)}/{it.satuan}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setNotaItems((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Text style={{ color: warna.merah, fontWeight: "700", fontSize: 12 }}>
                          Hapus
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
              <Text style={styles.totalText}>
                Grand Total Nota: {formatRupiah(hasilNota.grandTotal)}
              </Text>
              <Text style={[styles.totalText, { color: warna.hijauTua, marginTop: 4 }]}>Total Semua Nota: {formatRupiah(totalSemuaNota)}</Text>
              <Text style={styles.hintText}>Total ongkir semua nota: {formatRupiah(semuaNota.reduce((a, n) => a + n.ongkir, 0))}</Text>
            </View>

            </> : null}
            {langkah === 2 ? <>
            <View style={styles.subBox}>
              <Text style={styles.stepTitle}>Biaya & pembayaran nota {notaDrafts.length + 1}</Text>
              <Text style={styles.hintText}>Tanggal: {formatTanggalNota(tanggalNota, true)}</Text>
              <Text style={styles.totalText}>{notaItems.length} produk · {formatRupiah(hasilNota.grandTotal)}</Text>
              <Text style={styles.hintText}>Toko: {tokoList.find((t) => t.id === notaTokoId)?.nama ?? "Tanpa toko"}</Text>
              <TouchableOpacity style={styles.outlineBtn} onPress={() => {
                setBarisProduk(barisDariNota(notaItems)); setShowBanyakProduk(true); setLangkah(1);
              }}>
                <Text style={styles.outlineBtnText}>Edit barang dan jumlah</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.productCard}>
              <Text style={styles.productTitle}>Biaya nota {notaDrafts.length + 1}</Text>
              <Text style={styles.fieldLabel}>Ongkir nota (Rp)</Text>
              <TextInput style={styles.input} value={ongkirStr} onChangeText={(t) => setOngkirStr(formatInputRibuan(t))} placeholder="0" keyboardType="numeric" />
              <Text style={styles.stepHelp}>Ongkir dibagi ke barang dalam nota ini.</Text>
              <Text style={styles.fieldLabel}>Biaya admin pembayaran (Rp)</Text>
              <TextInput style={styles.input} value={adminStr} onChangeText={(t) => setAdminStr(formatInputRibuan(t))} keyboardType="numeric" placeholder="0" />
              <Text style={styles.stepHelp}>Admin dicatat terpisah menggunakan akun pembayaran nota.</Text>
            </View>
            <Text style={styles.label}>Metode Pembayaran Nota Ini</Text>
            <Text style={styles.hintText}>
              Pilih metode pembayaran untuk nota ini sebelum membuka konfirmasi. Jika berbeda, simpan sementara lalu isi nota berikutnya.
            </Text>
            <RincianSaldoSiklus siklusId={notaSiklusId} akunList={akunList} />
            {!!pesanPembayaran && <Text style={{ color: warna.merahTua, fontWeight: "700" }}>{pesanPembayaran}</Text>}
            <TouchableOpacity style={[styles.outlineBtn, { marginVertical: 8 }]} onPress={() => { setBayarGabungan((v) => !v); setSudahPilihPembayaran(!bayarGabungan); setPesanPembayaran(""); }}>
              <Text style={styles.outlineBtnText}>{bayarGabungan ? "Gunakan satu metode" : "Gabungkan pembayaran tunai dan transfer"}</Text>
            </TouchableOpacity>
            {bayarGabungan ? (
              <View style={styles.subBox}>
                <Text style={styles.label}>Bagian pembayaran</Text>
                {bagianBayar.map((p, i) => {
                  const ubah = (ubahBagian: Partial<BagianBayar>) => setBagianBayar((prev) => prev.map((b, j) => j === i ? { ...b, ...ubahBagian } : b));
                  return (
                    <View key={i} style={{ marginBottom: 10 }}>
                      <Text style={styles.label}>Pembayaran {i + 1}</Text>
                      <View style={styles.chipRow}>
                        {(["tunai", "transfer", "cadangan"] as const).map((m) => <TouchableOpacity key={m} style={[styles.chip, p.metode === m && styles.chipActive]} onPress={() => ubah({ metode: m, akunId: "" })}>
                          <Text style={[styles.chipText, p.metode === m && styles.chipTextActive]}>{m === "tunai" ? "Tunai" : m === "transfer" ? "Transfer" : "Cadangan"}</Text>
                        </TouchableOpacity>)}
                      </View>
                      <Text style={styles.label}>Akun sumber</Text>
                      <View style={styles.chipRow}>
                        {(p.metode === "cadangan" ? akunList : p.metode === "tunai" ? kasList : rekeningList).map((a) => <TouchableOpacity key={a.id} style={[styles.chip, p.akunId === a.id && styles.chipActive]} onPress={() => ubah({ akunId: a.id })}>
                          <Text style={[styles.chipText, p.akunId === a.id && styles.chipTextActive]}>{a.nama}</Text>
                        </TouchableOpacity>)}
                      </View>
                      <TextInput style={styles.input} keyboardType="numeric" placeholder="Nominal pembayaran (Rp)" value={p.nominal} onChangeText={(v) => ubah({ nominal: formatInputRibuan(v) })} />
                      {bagianBayar.length > 2 ? <TouchableOpacity onPress={() => setBagianBayar((prev) => prev.filter((_, j) => i !== j))}><Text style={styles.linkText}>Hapus bagian</Text></TouchableOpacity> : null}
                    </View>
                  );
                })}
                <TouchableOpacity style={styles.outlineBtn} onPress={() => setBagianBayar((prev) => [...prev, { metode: "transfer", akunId: "", nominal: "" }])}>
                  <Text style={styles.outlineBtnText}>+ Tambah bagian pembayaran</Text>
                </TouchableOpacity>
                <Text style={styles.totalText}>Total nota termasuk admin: {formatRupiah(hasilNota.grandTotal + adminNum)}</Text>
                <Text style={styles.hintText}>Sudah dialokasikan: {formatRupiah(bagianBayar.reduce((a, p) => a + Number(p.nominal.replace(/\D/g, "")), 0))}</Text>
              </View>
            ) : <>
            <View style={styles.chipRow}>
              {(rekeningList.length > 0
                ? (["tunai", "transfer", "cadangan", "hutang", "pengelola", "pribadi"] as const)
                : (["tunai", "cadangan", "hutang", "pengelola", "pribadi"] as const)
              ).map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.chip, sudahPilihPembayaran && metode === m && styles.chipActive]}
                  onPress={() => { setMetode(m); setAkunId(""); setSudahPilihPembayaran(true); setPesanPembayaran(""); }}
                >
                  <Text style={[styles.chipText, sudahPilihPembayaran && metode === m && styles.chipTextActive]}>
                    {m === "hutang" ? "Hutang" : m === "pengelola" ? "Dana Pengelola" : m === "pribadi" ? "Dana Pribadi" : m.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {sudahPilihPembayaran && metode === "tunai" && kasList.length > 1 && (
              <View style={[styles.chipRow, { marginTop: 6 }]}>
                <Text style={[styles.hintText, { width: "100%" }]}>Pilih akun kas:</Text>
                {kasList.map((ak) => (
                  <TouchableOpacity
                    key={ak.id}
                    style={[styles.chip, akunId === ak.id && styles.chipActive]}
                    onPress={() => setAkunId(ak.id)}
                  >
                    <Text style={[styles.chipText, akunId === ak.id && styles.chipTextActive]}>
                      {ak.nama} · saldo fisik {formatRupiah(Number((ak as { saldo?: number }).saldo ?? 0))}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {sudahPilihPembayaran && metode === "transfer" && (
              <View style={[styles.chipRow, { marginTop: 6 }]}>
                {rekeningList.map((ak) => (
                  <TouchableOpacity
                    key={ak.id}
                    style={[styles.chip, akunId === ak.id && styles.chipActive]}
                    onPress={() => setAkunId(ak.id)}
                  >
                    <Text style={[styles.chipText, akunId === ak.id && styles.chipTextActive]}>
                      {ak.nama} · saldo fisik {formatRupiah(Number((ak as { saldo?: number }).saldo ?? 0))}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {sudahPilihPembayaran && metode === "tunai" && akunList.length > 0 ? (
              <Text style={[styles.hintText, { marginTop: 6 }]}>
                Saldo kas: {formatRupiah(saldoKas)}
                {totalSemuaNota > saldoKas ? " — MELEBIHI SALDO!" : ""}
              </Text>
            ) : null}
            {sudahPilihPembayaran && (metode === "pengelola" || metode === "pribadi") && (
              <Text style={[styles.hintText, { marginTop: 6, color: warna.cokelat_6D4C41 }]}>
                Tidak perlu mengisi saldo akun. Nominal otomatis mengikuti total nota dan tidak mengurangi saldo kas/rekening investor.
                {metode === "pengelola" ? " Catat sebagai kontribusi pengelola." : " Catat sebagai dana pribadi."}
              </Text>
            )}
            {sudahPilihPembayaran && metode === "cadangan" ? (
              <View>
                <Text style={styles.hintText}>Pilih akun tempat cadangan disimpan</Text>
                <View style={styles.chipRow}>
                  {akunList.map((ak) => <TouchableOpacity key={ak.id}
                    style={[styles.chip, akunId === ak.id && styles.chipActive]}
                    onPress={() => setAkunId(ak.id)}>
                    <Text style={[styles.chipText, akunId === ak.id && styles.chipTextActive]}>{ak.nama}</Text>
                  </TouchableOpacity>)}
                </View>
              </View>
            ) : null}
            {sudahPilihPembayaran && metode === "cadangan" ? (
              <Text
                style={[
                  styles.hintText,
                  { marginTop: 6, color: saldoCadangan !== null && totalSemuaNota > saldoCadangan ? warna.merah : warna.hijau },
                ]}
              >
                Saldo cadangan: {saldoCadangan !== null ? formatRupiah(saldoCadangan) : "..."}
                {saldoCadangan !== null && totalSemuaNota > saldoCadangan ? " — MELEBIHI SALDO!" : ""}
              </Text>
            ) : null}
            {sudahPilihPembayaran && metode === "hutang" ? (
              <Text style={[styles.hintText, { marginTop: 6 }]}>
                Dicatat sebagai hutang — supplier tetap tertaut ke toko tiap item.
              </Text>
            ) : null}
            </>}

            <View style={styles.subBox}>
              <Text style={styles.fieldLabel}>Ringkasan barang</Text>
              {notaItems.map((it, i) => <Text key={i} style={styles.confirmItem}>{it.produkNama} · {it.jumlahKemasan} {it.jenisKemasan}</Text>)}
              <Text style={styles.totalText}>Total termasuk admin: {formatRupiah(hasilNota.grandTotal + adminNum)}</Text>
            </View>

            <Text style={styles.fieldLabel}>Foto nota {notaDrafts.length + 1} (opsional)</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TouchableOpacity
                style={[styles.outlineBtn, { marginTop: 0, flex: 1 }]}
                onPress={() => void ambilFotoNota(true)}
                disabled={sendingFoto}
              >
                <Text style={styles.outlineBtnText}>Kamera</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.outlineBtn, { marginTop: 0, flex: 1 }]}
                onPress={() => void ambilFotoNota(false)}
                disabled={sendingFoto}
              >
                <Text style={styles.outlineBtnText}>Pilih dari galeri</Text>
              </TouchableOpacity>
              {buktiRef ? (
                <TouchableOpacity onPress={() => setBuktiRef("")}>
                  <Text style={[styles.linkText, { color: warna.merah }]}>Hapus</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            {fotoDraf ? (
              <View style={styles.subBox}>
                <Image source={{ uri: fotoDraf }} resizeMode="contain" style={{ width: "100%", height: 180 }} />
                <Text style={styles.hintText}>Foto belum dikirim. Foto dan rincian dikirim ke Bukti Lapangan saat Simpan akhir.</Text>
                <TouchableOpacity disabled={sendingFoto} onPress={() => setFotoDraf("")}>
                  <Text style={styles.linkText}>Batalkan foto pilihan</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            <Text style={[styles.hintText, { marginTop: 4 }]}>
              {buktiRef
                ? `Foto nota ini tertaut ke pesan Telegram (ID: ${buktiRef}).`
                : "Foto baru dikirim ke Bukti Lapangan setelah Anda menekan Simpan akhir."}
            </Text>
            <Text style={styles.hintText}>Rincian setiap nota dikirim ke Bukti Lapangan saat Simpan akhir, termasuk jika tanpa foto.</Text>
            {!fotoDraf ? <TextInput
              style={[styles.input, { marginTop: 6 }]}
              value={buktiRef}
              onChangeText={setBuktiRef}
              placeholder="Atau isi ID pesan / https://t.me/... manual"
            /> : null}
            <TouchableOpacity style={[styles.outlineBtn, { marginTop: 12 }]} onPress={() => { if (tambahNotaBerikutnya()) setLangkah(0); }}>
              <Text style={styles.outlineBtnText}>Simpan sementara & tambah nota lain</Text>
            </TouchableOpacity>
            <Text style={styles.stepHelp}>Nota sementara belum masuk riwayat atau stok. Periksa semua nota sebelum menyimpan akhir.</Text>
            </> : null}
          </ScrollView>

          <View style={styles.footerRow}>
            <TouchableOpacity style={[styles.footerBtn, styles.cancelBtn]} onPress={() => {
              if (langkah === 2) {
                setBarisProduk(barisDariNota(notaItems)); setShowBanyakProduk(true);
              }
              if (langkah > 0) setLangkah(langkah - 1); else onClose();
            }}>
              <Text style={styles.cancelText}>{langkah > 0 ? "Kembali" : "Batal"}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.footerBtn, styles.primaryBtn]}
              onPress={() => {
                if (langkah === 0 && !notaTokoId && !notaTokoBaruNama.trim()) {
                  tampilkanError("Toko wajib diisi", "Pilih toko terdaftar atau tambahkan nama penjual online/offline.");
                  return;
                }
                if (langkah === 1 && showBanyakProduk && (notaItems.length || barisProduk.some((b) => b.nama.trim()))) {
                  void masukkanBanyakProduk();
                  return;
                }
                if (langkah === 1 && !showBanyakProduk && produkTerpilih) {
                  tambahKeNota(true);
                  return;
                }
                if (langkah === 1 && !notaItems.length) { beriPesan("Produk belum masuk", "Isi rincian produk lalu lanjut ke pembayaran."); return; }
                if (langkah < 2) setLangkah(langkah + 1);
                else void cekSebelumSimpan();
              }}
              disabled={saving || perluPemeriksaan}
            >
              <Text style={styles.primaryBtnText}>{perluPemeriksaan ? "Perlu pemeriksaan" : saving ? "Menyimpan..." : langkah === 0 ? "Lanjut ke produk" : langkah === 1 ? "Lanjut ke pembayaran" : "Periksa pembayaran"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Konfirmasi tetap berada dalam overlay pembelian yang sama. */}
      {showConfirm ? <View style={styles.confirmBackdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>Periksa {semuaNota.length} nota pembelian</Text>
            <Text style={styles.stepHelp}>Periksa toko, barang, jumlah, biaya dan akun. Nota dan stok dicatat setelah Anda menekan Simpan akhir.</Text>
            <ScrollView style={{ maxHeight: 280 }}>
              {semuaNota.map((n, notaIdx) => {
                const hasil = hitungNotaPembelianProporsional(n.items, n.ongkir);
                const namaToko = (tokoList.find((t) => t.id === n.tokoId)?.nama ?? n.tokoBaruNama) || "Umum";
                return (
                  <View key={`konfirmasi-nota-${notaIdx}`}>
                    <Text style={[styles.confirmItem, { fontWeight: "700", color: warna.hijauTua, marginTop: 6 }]}>Nota {notaIdx + 1} · {daftarSiklusBeli.find((s) => s.id === n.siklusId)?.nama ?? "Siklus"} · {formatTanggalNota(n.tanggal, true)} · Toko: {namaToko} · Ongkir: {formatRupiah(n.ongkir)}</Text>
                    {n.bagianBayar ? n.bagianBayar.map((p, i) => <Text key={i} style={styles.confirmItem}>
                      {p.metode === "tunai" ? "Tunai" : "Transfer"} · {akunList.find((a) => a.id === p.akunId)?.nama} · {formatRupiah(Number(p.nominal.replace(/\D/g, "")))}
                    </Text>) : <Text style={styles.confirmItem}>Pembayaran: {n.metode} {akunList.find((a) => a.id === n.akunId)?.nama ?? ""}</Text>}
                    {hasil.items.map((h, idx) => {
                      const it = n.items[idx];
                      return <Text key={`${notaIdx}-${it.produkId}-${idx}`} style={styles.confirmItem}>
                        • {it.produkNama}: {formatAngka(it.jumlahKemasan)} {it.jenisKemasan} × {formatAngka(it.isiAsli ?? it.isiPerKemasan)} {it.satuanIsi ?? it.satuan} = {formatRupiah(h.total)} · {formatRupiah(h.biayaPerIsi)}/{it.satuan}
                      </Text>;
                    })}
                    <Text style={[styles.confirmItem, { fontWeight: "700" }]}>
                      Total nota {notaIdx + 1}: {formatRupiah(hasil.grandTotal + n.admin)} (admin {formatRupiah(n.admin)})
                    </Text>
                    <Text style={styles.confirmItem}>Foto nota · {n.fotoDraf ? "Dikirim saat Simpan akhir" : n.buktiRef ? `Tertaut ke Telegram (${n.buktiRef})` : "Belum ada"}</Text>
                  </View>
                );
              })}
              <Text style={styles.confirmItem}>• Total ongkir: {formatRupiah(semuaNota.reduce((a, n) => a + n.ongkir, 0))}</Text>
              <Text style={styles.confirmItem}>• Total admin: {formatRupiah(semuaNota.reduce((a, n) => a + n.admin, 0))}</Text>
              <Text style={[styles.confirmItem, { fontWeight: "700", marginTop: 6 }]}>
                Grand Total: {formatRupiah(totalSemuaNota)}
              </Text>
            </ScrollView>
            <View style={styles.footerRow}>
              <TouchableOpacity
                style={[styles.footerBtn, styles.cancelBtn]}
                onPress={() => {
                  setShowConfirm(false);
                  if (notaItems.length) {
                    setBarisProduk(barisDariNota(notaItems)); setShowBanyakProduk(true); setLangkah(1);
                  } else setLangkah(0);
                }}
              >
                <Text style={styles.cancelText}>Periksa Ulang</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.footerBtn, styles.primaryBtn]}
                onPress={simpanNota}
                disabled={saving || perluPemeriksaan}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan akhir"}</Text>
              </TouchableOpacity>
            </View>
          </View>
      </View> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  confirmBackdrop: {
    position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
    backgroundColor: warna.latarModal,
    justifyContent: "center",
    padding: 12,
    zIndex: 10,
  },
  backdrop: {
    flex: 1,
    backgroundColor: warna.latarModal,
    justifyContent: "center",
    padding: 12,
  },
  card: {
    flexShrink: 1,
    backgroundColor: warna.sage_F8FAF9,
    borderRadius: 20,
    padding: 18,
    maxHeight: "92%",
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 2, color: warna.teal_0F766E },
  title: { fontSize: 22, fontWeight: "700", color: warna.teal_173B36 },
  progressRow: { flexDirection: "row", gap: 6, marginBottom: 14 },
  progressItem: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 10, borderRadius: 10, backgroundColor: warna.biruAbu_E2E8E6 },
  progressActive: { backgroundColor: warna.teal_0F766E },
  progressText: { fontSize: 12, fontWeight: "700", color: warna.teal_425852 },
  progressTextActive: { color: warna.putih },
  stepTitle: { fontSize: 19, fontWeight: "700", color: warna.teal_173B36, marginBottom: 4 },
  stepHelp: { fontSize: 13, color: warna.teal_475D57, lineHeight: 19, marginBottom: 10 },
  productCard: { backgroundColor: warna.putih, borderColor: warna.sage_C8DAD5, borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 12, gap: 6 },
  productTitle: { fontSize: 16, fontWeight: "700", color: warna.teal_0F766E },
  fieldLabel: { fontSize: 13, fontWeight: "700", color: warna.teal_263E38, marginTop: 6 },
  smallLabel: { fontSize: 12, fontWeight: "600", color: warna.teal_425852 },
  fieldRow: { flexDirection: "row", gap: 8 },
  fieldColumn: { flex: 1, gap: 4 },
  existingBadge: { color: warna.hijau_166534, backgroundColor: warna.hijau_DCFCE7, borderRadius: 8, padding: 8, fontWeight: "700", fontSize: 12 },
  newBadge: { color: warna.cokelat_854D0E, backgroundColor: warna.kuning_FEF3C7, borderRadius: 8, padding: 8, fontWeight: "700", fontSize: 12 },
  hstBadge: {
    marginTop: 4,
    alignSelf: "flex-start",
    fontSize: 12,
    fontWeight: "600",
    color: warna.oranyeTua,
    backgroundColor: warna.oranyePucat,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  closeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: warna.abu_F3F4F6,
  },
  closeBtnText: { fontSize: 13, fontWeight: "700", color: warna.abu_374151 },
  scroll: { flexShrink: 1, minHeight: 0 },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
  },
  linkText: { fontSize: 12, fontWeight: "700", color: warna.biru },
  subBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: warna.langit_F0F7FF,
    borderWidth: 1,
    borderColor: warna.langit_BBDEFB,
  },
  label: { fontSize: 14, fontWeight: "700", color: warna.teal_263E38, marginTop: 6, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: warna.sage_A8BDB6,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: warna.putih,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: warna.abu_D1D5DB,
    backgroundColor: warna.abu_F9FAFB,
  },
  chipActive: { backgroundColor: warna.teal_0F766E, borderColor: warna.teal_0F766E },
  chipText: { fontSize: 12, color: warna.abu_374151 },
  chipTextActive: { color: warna.putih, fontWeight: "600" },
  hintText: { fontSize: 12, color: warna.teal_365E55, fontWeight: "600", marginTop: 4 },
  notaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  totalText: { fontSize: 14, fontWeight: "700", color: warna.biru_0D47A1, marginTop: 6 },
  outlineBtn: {
    borderWidth: 1,
    borderColor: warna.biru,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: "center",
    backgroundColor: warna.putih,
  },
  outlineBtnText: { color: warna.biru, fontWeight: "700", fontSize: 13 },
  footerRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  footerBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtn: { backgroundColor: warna.abuMuda },
  cancelText: { color: warna.teksLembut, fontWeight: "600" },
  primaryBtn: { backgroundColor: warna.teal_0F766E, borderRadius: 10, paddingVertical: 12, alignItems: "center" },
  primaryBtnText: { color: warna.putih, fontWeight: "700" },
  confirmItem: { fontSize: 13, color: warna.abu_374151, marginBottom: 4 },
});
