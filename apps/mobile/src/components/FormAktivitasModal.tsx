import React, { useEffect, useMemo, useState } from "react";
import { warna } from "../lib/tema";
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { formatHst, formatInputRibuan, formatRupiah } from "../lib/format";
import { buatUtangBiayaAktivitas, hitungBiayaPemakaianBerikutnya, hitungKeluarCadangan, hitungUpahAktivitas, type BeliRow, type AppRow } from "@cabai/core";
import { tampilkanError } from "../lib/konfirmasi";
import { validasiSaldoAkun, type SaldoAkun } from "../lib/akun";
import RincianSaldoSiklus from "./RincianSaldoSiklus";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId, makeUuid, todayIso } from "../lib/utils";

type JenisAktivitas = "semprot" | "kocor" | "pupuk_dasar" | "pupuk_susulan" | "pupuk_daun" | "penaburan";
type Cuaca = "cerah" | "mendung" | "hujan" | "angin_kencang";

export interface CuacaTerakhirInfo {
  tanggal: string;
  cuaca: string | null;
  curah_hujan_mm: number | null;
  keterangan_cuaca: string | null;
}

const LABEL_JENIS: Record<JenisAktivitas, string> = {
  pupuk_dasar: "Pupuk Dasar",
  pupuk_susulan: "Pupuk Susulan",
  pupuk_daun: "Pupuk Daun",
  kocor: "Kocor / Fertigasi",
  semprot: "Semprot",
  penaburan: "Penaburan / Tabur",
};

const OPSI_KEGUNAAN: Record<JenisAktivitas, string[] | null> = {
  pupuk_dasar: null,
  pupuk_susulan: null,
  pupuk_daun: null,
  penaburan: null,
  kocor: ["Pupuk / Fertigasi (Nutrisi)", "Hama / Penyakit", "Pencegahan"],
  semprot: ["Hama", "Penyakit", "Nutrisi Daun", "Pencegahan"],
};

const PERLU_TARGET = new Set<JenisAktivitas>(["kocor", "semprot"]);

function hstPadaTanggal(
  tanggalMulai: string | null | undefined,
  tanggal: string,
): number | null {
  if (!tanggalMulai || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return null;
  const a = Date.parse(tanggalMulai.slice(0, 10) + "T00:00:00Z");
  const b = Date.parse(tanggal.slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  const h = Math.floor((b - a) / 86400000);
  return h >= 0 ? h : null;
}
type MetodeBayar = "tunai" | "transfer" | "cadangan" | "hutang";

export interface FormAktivitasModalProps {
  visible: boolean;
  siklusId: string;
  jenis: JenisAktivitas;
  hst: number | null;
  tanggalMulai?: string | null;
  totalTanaman?: number;
  petakList: Array<{ id: string; nama: string }>;
  produkList: Array<{
    id: string;
    nama: string;
    satuan_default: string;
    jenis: string;
  }>;
  stokMap: Record<string, number>;
  riwayatStokBeli: BeliRow[];
  riwayatStokPakai: AppRow[];
  pekerjaList: Array<{ id: string; nama: string; upah_default?: number }>;
  akunList?: SaldoAkun[];
  onClose: () => void;
  onBukaBeli: () => void;
  onSaved: () => Promise<void> | void;
  cuacaTerakhir?: CuacaTerakhirInfo | null;
}

interface MixItem {
  produkId: string;
  nama: string;
  satuan: string;
  jumlahHabis: number;
  dosis: number;
  satuanDosis: string;
  estimasiBiaya: number | null;
}

function CollapsibleHeader({
  judul,
  ringkasan,
  terbuka,
  onToggle,
}: {
  judul: string;
  ringkasan?: string;
  terbuka: boolean;
  onToggle: () => void;
}) {
  return (
    <TouchableOpacity style={styles.accHeader} onPress={onToggle}>
      <View style={{ flex: 1 }}>
        <Text style={styles.accTitle}>{judul}</Text>
        {ringkasan ? <Text style={styles.accSub}>{ringkasan}</Text> : null}
      </View>
      <Text style={styles.accArrow}>{terbuka ? "▲ Tutup" : "▼ Buka"}</Text>
    </TouchableOpacity>
  );
}

export function FormAktivitasModal({
  visible,
  siklusId,
  jenis,
  hst,
  tanggalMulai = null,
  totalTanaman = 0,
  petakList,
  produkList,
  stokMap,
  riwayatStokBeli,
  riwayatStokPakai,
  pekerjaList,
  akunList = [],
  onClose,
  onBukaBeli,
  onSaved,
  cuacaTerakhir = null,
}: FormAktivitasModalProps) {
  // Accordion state
  const [bukaLapangan, setBukaLapangan] = useState(true);
  const [bukaProduk, setBukaProduk] = useState(true);
  const [bukaPekerja, setBukaPekerja] = useState(true);
  const [bukaBiaya, setBukaBiaya] = useState(false);

  // 1. Lapangan & Waktu
  const [petakIds, setPetakIds] = useState<string[]>([]);
  const [kegunaan, setKegunaan] = useState<string | null>(null);
  const [targetSerangan, setTargetSerangan] = useState("");
  const [cuaca, setCuaca] = useState<Cuaca>("cerah");
  const [tanggal, setTanggal] = useState(todayIso());
  const [waktu, setWaktu] = useState("");
  const [suhu, setSuhu] = useState("");
  const [catatan, setCatatan] = useState("");

  // 2. Produk & Dosis (Mix)
  const [ukuranTangki, setUkuranTangki] = useState("16");
  const [jmlTangki, setJmlTangki] = useState<string>("1");
  const [caraVolume, setCaraVolume] = useState<"total" | "tangki">("total");
  const [airCustom, setAirCustom] = useState("16");
  const [cariProduk, setCariProduk] = useState("");
  const [produkId, setProdukId] = useState<string>("");
  const [dosisPerLiter, setDosisPerLiter] = useState("");
  const [takaranPerPetak, setTakaranPerPetak] = useState("");
  const [bentuk, setBentuk] = useState<"larutan" | "padat">("larutan");
  const [mixList, setMixList] = useState<MixItem[]>([]);

  // 3. Pekerja & Biaya
  const [cariPekerja, setCariPekerja] = useState("");
  const [pekerjaIds, setPekerjaIds] = useState<string[]>([]);
  const [lamaHari, setLamaHari] = useState("0.5");
  const [upahMap, setUpahMap] = useState<Record<string, string>>({});
  const [metodePekerja, setMetodePekerja] = useState<MetodeBayar>("hutang");
  const [akunPekerjaId, setAkunPekerjaId] = useState<string>("");

  // 4. Biaya Lain
  const [biayaKopi, setBiayaKopi] = useState("");
  const [metodeKopi, setMetodeKopi] = useState<MetodeBayar>("tunai");
  const [pihakKopi, setPihakKopi] = useState("");
  const [biayaRokok, setBiayaRokok] = useState("");
  const [metodeRokok, setMetodeRokok] = useState<MetodeBayar>("transfer");
  const [pihakRokok, setPihakRokok] = useState("");
  const [biayaMakan, setBiayaMakan] = useState("");
  const [metodeMakan, setMetodeMakan] = useState<MetodeBayar>("transfer");
  const [pihakMakan, setPihakMakan] = useState("");
  const [biayaBbm, setBiayaBbm] = useState("");
  const [metodeBbm, setMetodeBbm] = useState<MetodeBayar>("tunai");
  const [pihakBbm, setPihakBbm] = useState("");
  const [akunBiayaIds, setAkunBiayaIds] = useState<Record<string, string>>({});

  const [saving, setSaving] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Sinkron cuaca dari pengamatan cuaca terakhir (bila ada)
  useEffect(() => {
    if (!visible) return;
    const opsiKegunaan = OPSI_KEGUNAAN[jenis];
    setKegunaan(opsiKegunaan ? opsiKegunaan[0] : null);
    setTargetSerangan("");
    setBentuk("larutan");
    if (cuacaTerakhir) {
      const c = cuacaTerakhir.cuaca;
      if (c === "cerah" || c === "mendung" || c === "hujan" || c === "angin_kencang") {
        setCuaca(c);
      } else if (cuacaTerakhir.curah_hujan_mm != null && cuacaTerakhir.curah_hujan_mm > 0) {
        setCuaca("hujan");
      }
    }
  }, [visible, jenis, cuacaTerakhir]);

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

  const isPenaburan = jenis === "penaburan";
  const bisaPadat = jenis === "pupuk_dasar" || jenis === "pupuk_susulan";
  // Larutan = dosis per liter air; Padat/penaburan = takaran per petak tanpa air
  const pakaiTakaran = isPenaburan || (bisaPadat && bentuk === "padat");

  const volumeAir = useMemo(() => {
    if (pakaiTakaran) return 0;
    if (caraVolume === "total") {
      const total = Number(airCustom.replace(",", "."));
      return Number.isFinite(total) && total > 0 ? total : 0;
    }
    const t = Number(jmlTangki.replace(",", ".") || "0");
    const ukuran = Number(ukuranTangki.replace(",", "."));
    return Number.isFinite(t) && t > 0 && Number.isFinite(ukuran) && ukuran > 0 ? t * ukuran : 0;
  }, [jmlTangki, ukuranTangki, pakaiTakaran, caraVolume, airCustom]);

  const jumlahPetakTerpilih = petakIds.length > 0 ? petakIds.length : 1;
  const hstTampil = hstPadaTanggal(tanggalMulai, tanggal) ?? hst;

  const biayaProdukOnly = useMemo(
    () => mixList.reduce((a, b) => a + (b.estimasiBiaya ?? 0), 0),
    [mixList],
  );
  const pratinjauDosis = pakaiTakaran
    ? Number(takaranPerPetak.replace(",", ".") || 0) * jumlahPetakTerpilih
    : Number(dosisPerLiter.replace(",", ".") || 0) * volumeAir;

  const totalUpahPekerja = useMemo(() => {
    const h = Number(lamaHari.replace(",", ".") || "0");
    return pekerjaIds.reduce((sum, id) => {
      const p = pekerjaList.find((x) => x.id === id);
      const custom = upahMap[id];
      const nominal = custom
        ? Number(custom.replace(/\D/g, "") || "0")
        : hitungUpahAktivitas(h > 0 ? h : 0.5, p?.upah_default ?? 55000);
      return sum + nominal;
    }, 0);
  }, [pekerjaIds, pekerjaList, upahMap, lamaHari]);

  const totalBiayaLain = useMemo(() => {
    const parse = (s: string) => Number(s.replace(/\D/g, "") || "0");
    return parse(biayaKopi) + parse(biayaRokok) + parse(biayaMakan) + parse(biayaBbm);
  }, [biayaKopi, biayaRokok, biayaMakan, biayaBbm]);

  const grandTotal = biayaProdukOnly + totalUpahPekerja + totalBiayaLain;

  function akunUntukBiaya(metode: MetodeBayar) {
    if (metode === "tunai") return akunList.filter((a) => a.jenis === "kas");
    if (metode === "transfer") return akunList.filter((a) => a.jenis !== "kas");
    if (metode === "cadangan") return akunList;
    return [];
  }

  function akunBiayaTerpilih(kunci: string, metode: MetodeBayar) {
    const daftar = akunUntukBiaya(metode);
    const pilihan = akunBiayaIds[kunci];
    if (pilihan && daftar.some((a) => a.id === pilihan)) return pilihan;
    return daftar.length === 1 ? daftar[0].id : "";
  }

  function akunPekerjaTerpilih() {
    const daftar = akunUntukBiaya(metodePekerja);
    if (akunPekerjaId && daftar.some((a) => a.id === akunPekerjaId)) return akunPekerjaId;
    return daftar.length === 1 ? daftar[0].id : "";
  }

  function tambahMix() {
    const prod = produkList.find((p) => p.id === produkId);
    if (!prod) {
      Alert.alert("Validasi", "Pilih produk dari stok terlebih dahulu.");
      return;
    }
    if (mixList.some((m) => m.produkId === prod.id)) {
      Alert.alert("Produk sudah masuk", "Hapus baris lama jika ingin mengubah jumlah produk ini.");
      return;
    }
    if (!pakaiTakaran && volumeAir <= 0) {
      Alert.alert("Volume air belum valid", "Isi volume air lebih dari 0 liter terlebih dahulu.");
      return;
    }
    const dosis = pakaiTakaran
      ? Number(takaranPerPetak.replace(",", ".") || "0")
      : Number(dosisPerLiter.replace(",", ".") || "0");
    if (!Number.isFinite(dosis) || dosis <= 0) {
      Alert.alert(
        "Validasi",
        pakaiTakaran ? "Isi takaran per petak (> 0)." : "Isi dosis per liter (> 0).",
      );
      return;
    }
    const jumlahHabis = pakaiTakaran
      ? Number((dosis * jumlahPetakTerpilih).toFixed(2))
      : Number((volumeAir * dosis).toFixed(2));
    const stok = stokMap[prod.id] ?? 0;
    if (jumlahHabis > stok) {
      Alert.alert(
        "Stok Kurang",
        `${prod.nama}: butuh ${jumlahHabis} ${prod.satuan_default}, sisa stok hanya ${stok} ${prod.satuan_default}.`,
      );
      return;
    }
    const estimasiBiaya = hitungBiayaPemakaianBerikutnya(riwayatStokBeli, riwayatStokPakai, prod.id, jumlahHabis, tanggal);
    setMixList((prev) => [
      ...prev,
      {
        produkId: prod.id,
        nama: prod.nama,
        satuan: prod.satuan_default,
        jumlahHabis,
        dosis,
        satuanDosis: pakaiTakaran ? "per petak" : "per L",
        estimasiBiaya,
      },
    ]);
    setDosisPerLiter("");
    setTakaranPerPetak("");
    setProdukId("");
    setCariProduk("");
  }

  function validasiSebelumKonfirmasi() {
    if (petakIds.length === 0 && petakList.length > 0) {
      Alert.alert("Validasi", "Pilih minimal 1 petak/lahan.");
      return;
    }
    if (mixList.length === 0) {
      Alert.alert("Validasi", "Tambahkan minimal 1 produk ke daftar mix.");
      return;
    }
    if (pekerjaIds.length === 0) {
      Alert.alert("Validasi", "Pilih minimal 1 pekerja yang melakukan aktivitas ini.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || Number.isNaN(Date.parse(tanggal))) {
      Alert.alert("Validasi", "Tanggal aplikasi tidak valid (format YYYY-MM-DD).");
      return;
    }
    if (waktu.trim() && !/^([01]\d|2[0-3]):[0-5]\d$/.test(waktu.trim())) {
      Alert.alert("Validasi", "Jam tidak valid (format HH:MM, contoh 07:30).");
      return;
    }
    if (OPSI_KEGUNAAN[jenis] && !kegunaan) {
      Alert.alert("Validasi", "Pilih kegunaan aktivitas (hama/penyakit/nutrisi).");
      return;
    }
    try {
      buatUtangBiayaAktivitas([
        { nama: "Kopi", jumlah: Number(biayaKopi.replace(/\D/g, "") || "0"), metode: metodeKopi, pihak: pihakKopi },
        { nama: "Rokok", jumlah: Number(biayaRokok.replace(/\D/g, "") || "0"), metode: metodeRokok, pihak: pihakRokok },
        { nama: "Makan", jumlah: Number(biayaMakan.replace(/\D/g, "") || "0"), metode: metodeMakan, pihak: pihakMakan },
        { nama: "BBM", jumlah: Number(biayaBbm.replace(/\D/g, "") || "0"), metode: metodeBbm, pihak: pihakBbm },
      ], { siklusId, tanggal, referensiId: "validasi", createdBy: null, kegiatan: LABEL_JENIS[jenis] });
    } catch (e) {
      Alert.alert("Kreditur belum lengkap", getErrMsg(e, "Isi pihak pemberi hutang untuk setiap biaya yang dihutangkan."));
      return;
    }
    const daftarBiaya = [
      { kunci: "kopi", nama: "Kopi", nilai: Number(biayaKopi.replace(/\D/g, "") || "0"), metode: metodeKopi },
      { kunci: "rokok", nama: "Rokok", nilai: Number(biayaRokok.replace(/\D/g, "") || "0"), metode: metodeRokok },
      { kunci: "makan", nama: "Makan", nilai: Number(biayaMakan.replace(/\D/g, "") || "0"), metode: metodeMakan },
      { kunci: "bbm", nama: "BBM", nilai: Number(biayaBbm.replace(/\D/g, "") || "0"), metode: metodeBbm },
    ];
    for (const biaya of daftarBiaya.filter((b) => b.nilai > 0 && b.metode !== "hutang")) {
      const akunId = akunBiayaTerpilih(biaya.kunci, biaya.metode);
      const akun = akunList.find((a) => a.id === akunId);
      if (!akunId) {
        Alert.alert("Akun belum dipilih", `Pilih akun sumber untuk biaya ${biaya.nama}.`);
        return;
      }
      if (biaya.metode !== "cadangan") {
        const cek = validasiSaldoAkun(akun, biaya.nilai);
        if (!cek.ok) {
          Alert.alert("Saldo tidak cukup", cek.pesan);
          return;
        }
      }
    }
    if (metodePekerja !== "hutang" && totalUpahPekerja > 0) {
      const akunId = akunPekerjaTerpilih();
      const akun = akunList.find((a) => a.id === akunId);
      if (!akunId) {
        Alert.alert("Akun belum dipilih", "Pilih akun sumber untuk pembayaran upah.");
        return;
      }
      if (metodePekerja !== "cadangan") {
        const cek = validasiSaldoAkun(akun, totalUpahPekerja);
        if (!cek.ok) {
          Alert.alert("Saldo tidak cukup", cek.pesan);
          return;
        }
      }
    }
    setShowConfirm(true);
  }

  async function simpanSemua() {
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const petakNama =
        petakIds.length > 0
          ? petakIds.map((id) => petakList.find((p) => p.id === id)?.nama ?? "?").join(", ")
          : "Semua Petak";
      const ketLabel = kegunaan ?? "Nutrisi";
      const pekerjaNama = pekerjaIds
        .map((id) => pekerjaList.find((p) => p.id === id)?.nama ?? "?")
        .join(", ");
      const ket = `[${ketLabel}]${targetSerangan.trim() ? ` target: ${targetSerangan.trim()}` : ""} ${pakaiTakaran ? "tanpa air" : `${volumeAir}L air`} · Petak: ${petakNama}${pekerjaNama ? ` · Pekerja: ${pekerjaNama}` : ""}${catatan.trim() ? ` · ${catatan.trim()}` : ""}`;

      // 1. Insert aplikasi: 1 baris per produk. petak_id diisi bila 1 petak;
      // multi-petak tetap tercatat lengkap di catatan (jumlah_habis = total,
      // supaya total stok terpakai tidak terhitung berlipat).
      const petakIdSingle = petakIds.length === 1 ? petakIds[0] : null;
      const appRows = mixList.map((m) => ({
        id: makeUuid(),
        siklus_id: siklusId,
        petak_id: petakIdSingle,
        tanggal,
        jenis,
        produk_id: m.produkId,
        dosis: m.dosis,
        satuan_dosis: m.satuanDosis,
        volume_air_liter: pakaiTakaran ? null : volumeAir,
        suhu_c: suhu.trim() ? Number(suhu.replace(",", ".")) : null,
        target_serangan: PERLU_TARGET.has(jenis) && targetSerangan.trim() ? targetSerangan.trim() : null,
        jumlah_habis: m.jumlahHabis,
        waktu: waktu.trim() ? `${waktu.trim()}:00` : null,
        pekerja_ids: pekerjaIds,
        cuaca,
        catatan: ket,
        created_by: penggunaId,
      }));
      // Susun absensi serta seluruh dampak uang/stok sebelum satu RPC atomik.
      const absRows = pekerjaIds.length > 0 ? (() => {
        const h = Number(lamaHari.replace(",", ".") || "0.5");
        return pekerjaIds.map((pid) => {
          const p = pekerjaList.find((x) => x.id === pid);
          const custom = upahMap[pid];
          const upah = hitungUpahAktivitas(h > 0 ? h : 0.5, p?.upah_default ?? 55000,
            custom?.trim() ? Number(custom.replace(/\D/g, "")) : undefined);
          return {
            id: makeUuid(),
            siklus_id: siklusId,
            pekerja_id: pid,
            petak_id: petakIdSingle,
            tanggal,
            kegiatan: `${LABEL_JENIS[jenis]} — ${petakNama}${pakaiTakaran ? "" : ` (${volumeAir}L)`}`,
            jumlah_hari: h > 0 ? h : 0.5,
            upah,
            terbayar: metodePekerja === "hutang" ? 0 : upah,
            status_bayar: metodePekerja === "hutang" ? "belum" : "lunas",
            created_by: penggunaId,
          };
        });
      })() : [];

      // 2. Biaya tambahan dibayar dan biaya tambahan yang masih menjadi utang.
      const posBiaya = [
        { nama: "Kopi", nilai: Number(biayaKopi.replace(/\D/g, "") || "0"), metode: metodeKopi, pihak: pihakKopi },
        { nama: "Rokok", nilai: Number(biayaRokok.replace(/\D/g, "") || "0"), metode: metodeRokok, pihak: pihakRokok },
        { nama: "Makan", nilai: Number(biayaMakan.replace(/\D/g, "") || "0"), metode: metodeMakan, pihak: pihakMakan },
        { nama: "BBM", nilai: Number(biayaBbm.replace(/\D/g, "") || "0"), metode: metodeBbm, pihak: pihakBbm },
      ].filter((p) => p.nilai > 0);
      const posHutang = buatUtangBiayaAktivitas(posBiaya.map((p) => ({
        nama: p.nama, jumlah: p.nilai, metode: p.metode, pihak: p.pihak,
      })), {
        siklusId,
        tanggal,
        referensiId: appRows[0]?.id ?? makeUuid(),
        createdBy: penggunaId,
        kegiatan: `${LABEL_JENIS[jenis]} — ${petakNama}`,
      });
      const posDibayar = posBiaya.filter((p) => p.metode !== "hutang");
      const pengeluaranRows = [
        ...(metodePekerja !== "hutang" && totalUpahPekerja > 0 ? [{
          id: makeUuid(), siklus_id: siklusId, tanggal, kategori: "tenaga_kerja",
          barang_jasa: `Upah ${LABEL_JENIS[jenis]} (${pekerjaIds.length} org, ${metodePekerja})`,
          kegiatan: `${LABEL_JENIS[jenis]} — ${petakNama}`, total: totalUpahPekerja,
          metode: metodePekerja === "cadangan" ? null : metodePekerja,
          sumber_dana: metodePekerja === "cadangan" ? "cadangan" : "kas",
          akun_id: akunPekerjaTerpilih(), status_anggaran: "dalam_pagu", created_by: penggunaId,
        }] : []),
        ...posDibayar.map((p) => ({
          id: makeUuid(), siklus_id: siklusId, tanggal, kategori: "lain",
          barang_jasa: `${p.nama} (${LABEL_JENIS[jenis]}) [${p.metode.toUpperCase()}]`,
          kegiatan: `${LABEL_JENIS[jenis]} — ${petakNama}`, total: p.nilai,
          sumber_dana: p.metode === "cadangan" ? "cadangan" : "kas",
          metode: p.metode === "cadangan" ? null : p.metode,
          akun_id: akunBiayaTerpilih(p.nama.toLowerCase(), p.metode),
          status_anggaran: "dalam_pagu", created_by: penggunaId,
        })),
      ];
      const { error: errSimpan } = await supabase.rpc("simpan_aktivitas_lapangan_terpadu", {
        p_aplikasi: appRows,
        p_absensi: absRows,
        p_pengeluaran: pengeluaranRows,
        p_utang: posHutang,
      });
      if (errSimpan) throw errSimpan;

      setShowConfirm(false);
      setMixList([]);
      setPekerjaIds([]);
      setBiayaKopi("");
      setPihakKopi("");
      setBiayaRokok("");
      setPihakRokok("");
      setBiayaMakan("");
      setPihakMakan("");
      setBiayaBbm("");
      setPihakBbm("");
      setAkunBiayaIds({});
      setCatatan("");
      setTargetSerangan("");
      setSuhu("");
      setWaktu("");
      setBentuk("larutan");
      setTanggal(todayIso());
      await onSaved();
      onClose();
    } catch (e) {
      tampilkanError("Gagal Simpan Aktivitas", getErrMsg(e, "Gagal menyimpan aktivitas."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>
                Catat {LABEL_JENIS[jenis]}
              </Text>
              {hstTampil !== null ? (
                <Text style={styles.hstBadge}>{formatHst(hstTampil)}</Text>
              ) : null}
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>× Tutup</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
            {/* 1. Lapangan & Waktu */}
            <CollapsibleHeader
              judul="1. Lapangan, Kegunaan & Cuaca"
              ringkasan={`${petakIds.length} petak · ${cuaca} · ${kegunaan ?? "Nutrisi"}`}
              terbuka={bukaLapangan}
              onToggle={() => setBukaLapangan((v) => !v)}
            />
            {bukaLapangan && (
              <View style={styles.sectionBody}>
                <Text style={styles.label}>Petak / Lahan</Text>
                <View style={styles.chipRow}>
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      petakIds.length === petakList.length && petakList.length > 0 && styles.chipActive,
                    ]}
                    onPress={() =>
                      setPetakIds(
                        petakIds.length === petakList.length ? [] : petakList.map((p) => p.id),
                      )
                    }
                  >
                    <Text
                      style={[
                        styles.chipText,
                        petakIds.length === petakList.length && petakList.length > 0 && styles.chipTextActive,
                      ]}
                    >
                      Semua Petak
                    </Text>
                  </TouchableOpacity>
                  {petakList.map((pt) => {
                    const aktif = petakIds.includes(pt.id);
                    return (
                      <TouchableOpacity
                        key={pt.id}
                        style={[styles.chip, aktif && styles.chipActive]}
                        onPress={() =>
                          setPetakIds((prev) =>
                            aktif ? prev.filter((id) => id !== pt.id) : [...prev, pt.id],
                          )
                        }
                      >
                        <Text style={[styles.chipText, aktif && styles.chipTextActive]}>
                          {pt.nama}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {OPSI_KEGUNAAN[jenis] ? (
                  <>
                    <Text style={styles.label}>Kegunaan</Text>
                    <View style={styles.chipRow}>
                      {OPSI_KEGUNAAN[jenis]!.map((k) => (
                        <TouchableOpacity
                          key={k}
                          style={[styles.chip, kegunaan === k && styles.chipActive]}
                          onPress={() => setKegunaan(k)}
                        >
                          <Text style={[styles.chipText, kegunaan === k && styles.chipTextActive]}>
                            {k}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                ) : (
                  <Text style={styles.accSub}>
                    Kegunaan: Nutrisi (pupuk/kapur ke tanah).
                  </Text>
                )}

                {PERLU_TARGET.has(jenis) && (
                  <>
                    <Text style={styles.label}>Target hama / penyakit (opsional, mis. Fusarium)</Text>
                    <TextInput
                      style={styles.input}
                      value={targetSerangan}
                      onChangeText={setTargetSerangan}
                      placeholder="Contoh: Fusarium, Thrips, Antraknose"
                    />
                  </>
                )}

                <Text style={styles.label}>Tanggal aplikasi</Text>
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
                        style={[styles.chip, tanggal === val && styles.chipActive]}
                        onPress={() => setTanggal(val)}
                      >
                        <Text style={[styles.chipText, tanggal === val && styles.chipTextActive]}>
                          {t.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TextInput
                  style={styles.input}
                  value={tanggal}
                  onChangeText={setTanggal}
                  placeholder="YYYY-MM-DD"
                />

                <Text style={styles.label}>Jam (opsional)</Text>
                <TextInput
                  style={styles.input}
                  value={waktu}
                  onChangeText={setWaktu}
                  placeholder="07:30"
                  keyboardType="numbers-and-punctuation"
                />

                <Text style={styles.label}>Cuaca</Text>
                {cuacaTerakhir ? (
                  <Text style={[styles.accSub, { marginBottom: 4 }]}>
                    Mengikuti pengamatan cuaca {cuacaTerakhir.tanggal}
                    {cuacaTerakhir.curah_hujan_mm != null
                      ? ` · ${cuacaTerakhir.curah_hujan_mm} mm`
                      : ""}
                    {cuacaTerakhir.cuaca ? ` · ${cuacaTerakhir.cuaca.replace("_", " ")}` : ""}
                    {" — ubah bila kondisi saat ini berbeda."}
                  </Text>
                ) : (
                  <Text style={[styles.accSub, { marginBottom: 4 }]}>
                    Belum ada pengamatan cuaca — catat dulu di menu Pengamatan agar laporan cuaca lengkap.
                  </Text>
                )}
                <View style={styles.chipRow}>
                  {(["cerah", "mendung", "hujan", "angin_kencang"] as const).map((c) => (
                    <TouchableOpacity
                      key={c}
                      style={[styles.chip, cuaca === c && styles.chipActive]}
                      onPress={() => setCuaca(c)}
                    >
                      <Text style={[styles.chipText, cuaca === c && styles.chipTextActive]}>
                        {c.replace("_", " ")}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Suhu (°C, opsional)</Text>
                <TextInput
                  style={styles.input}
                  value={suhu}
                  onChangeText={setSuhu}
                  placeholder="Contoh: 31.5"
                  keyboardType="decimal-pad"
                />

                <Text style={styles.label}>Catatan (opsional)</Text>
                <TextInput
                  style={styles.input}
                  value={catatan}
                  onChangeText={setCatatan}
                  placeholder="Contoh: Jam 07.00, target thrips"
                />
              </View>
            )}

            {/* 2. Produk & Dosis (Mix) */}
            <CollapsibleHeader
              judul="2. Produk & Dosis (Mix)"
              ringkasan={`${mixList.length} produk · ${volumeAir} L air · ${formatRupiah(biayaProdukOnly)}`}
              terbuka={bukaProduk}
              onToggle={() => setBukaProduk((v) => !v)}
            />
            {bukaProduk && (
              <View style={styles.sectionBody}>
                {produkList.length === 0 ? (
                  <View style={styles.warnBox}>
                    <Text style={styles.warnText}>
                      Belum ada produk di stok. Beli/daftarkan produk terlebih dahulu.
                    </Text>
                    <TouchableOpacity
                      style={[styles.outlineBtn, { marginTop: 6 }]}
                      onPress={() => {
                        onClose();
                        onBukaBeli();
                      }}
                    >
                      <Text style={styles.outlineBtnText}>+ Beli Produk Dulu</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <>
                    {bisaPadat && (
                      <>
                        <Text style={styles.label}>Bentuk pupuk</Text>
                        <View style={styles.chipRow}>
                          {(
                            [
                              { key: "larutan", label: "Larutan (pakai air)" },
                              { key: "padat", label: "Padat (tabur, tanpa air)" },
                            ] as const
                          ).map((b) => (
                            <TouchableOpacity
                              key={b.key}
                              style={[styles.chip, bentuk === b.key && styles.chipActive]}
                              onPress={() => setBentuk(b.key)}
                            >
                              <Text style={[styles.chipText, bentuk === b.key && styles.chipTextActive]}>
                                {b.label}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </>
                    )}
                    {!pakaiTakaran && (
                      <>
                        <Text style={styles.label}>Volume air</Text>
                        <View style={styles.chipRow}>
                          {([["total", "Total liter"], ["tangki", "Ukuran tangki"]] as const).map(([k, l]) => (
                            <TouchableOpacity
                              key={k}
                              style={[styles.chip, caraVolume === k && styles.chipActive]}
                              disabled={mixList.length > 0}
                              onPress={() => setCaraVolume(k)}
                            >
                              <Text style={[styles.chipText, caraVolume === k && styles.chipTextActive]}>
                                {l}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        {caraVolume === "total" ? <>
                          <Text style={styles.label}>Total air yang dipakai (liter)</Text>
                          <TextInput style={styles.input} value={airCustom} onChangeText={setAirCustom} keyboardType="decimal-pad" placeholder="Isi liter sesuai kebutuhan" editable={!mixList.length} />
                        </> : <>
                        <Text style={styles.label}>Ukuran tangki (liter)</Text>
                        <TextInput style={styles.input} value={ukuranTangki} keyboardType="decimal-pad" editable={!mixList.length} onChangeText={setUkuranTangki} />
                        <View style={styles.row}>
                          <TextInput
                            style={[styles.input, { flex: 1 }]}
                            value={jmlTangki}
                            onChangeText={setJmlTangki}
                            keyboardType="numeric"
                            editable={!mixList.length}
                            placeholder="Jumlah tangki"
                          />
                          <Text style={styles.volumeLabel}>= {volumeAir} L air</Text>
                        </View>
                        </>}
                        {mixList.length > 0 ? <Text style={styles.accSub}>Untuk mengubah volume air, hapus dulu produk yang sudah ditambahkan.</Text> : null}
                      </>
                    )}
                    {pakaiTakaran && (
                      <Text style={styles.accSub}>
                        {isPenaburan
                          ? "Penaburan tanpa air — masukkan takaran per petak di bawah."
                          : "Pupuk padat tanpa air — masukkan takaran per petak di bawah."}
                      </Text>
                    )}

                    <Text style={styles.label}>Pilih Produk dari Stok</Text>
                    {produkList.length > 4 && (
                      <TextInput
                        style={[styles.input, { marginBottom: 6 }]}
                        value={cariProduk}
                        onChangeText={setCariProduk}
                        placeholder="Cari nama produk..."
                      />
                    )}
                    <View style={styles.chipRow}>
                      {produkList
                        .filter((p) => p.nama.toLowerCase().includes(cariProduk.trim().toLowerCase()))
                        .map((p) => {
                          const aktif = produkId === p.id;
                          return (
                            <TouchableOpacity
                              key={p.id}
                              style={[styles.chip, aktif && styles.chipActive]}
                              onPress={() => setProdukId(p.id)}
                            >
                              <Text style={[styles.chipText, aktif && styles.chipTextActive]}>
                                {p.nama} ({stokMap[p.id] ?? 0} {p.satuan_default})
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                    </View>

                    <Text style={styles.label}>
                      {pakaiTakaran ? `Takaran ${produkList.find((p) => p.id === produkId)?.satuan_default ?? "satuan stok"} per petak (${petakIds.length || 1} petak)` : `Dosis ${produkList.find((p) => p.id === produkId)?.satuan_default ?? "satuan stok"} per liter air`}
                    </Text>
                    <View style={styles.row}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={pakaiTakaran ? takaranPerPetak : dosisPerLiter}
                        onChangeText={pakaiTakaran ? setTakaranPerPetak : setDosisPerLiter}
                        keyboardType="decimal-pad"
                        placeholder="Isi jumlah sesuai catatan"
                      />
                      <TouchableOpacity style={styles.addBtn} onPress={tambahMix}>
                        <Text style={styles.addBtnText}>+ Tambah produk</Text>
                      </TouchableOpacity>
                    </View>
                    {produkId && Number.isFinite(pratinjauDosis) && pratinjauDosis > 0 ? (
                      <Text style={styles.accSub}>Perkiraan pemakaian stok {pratinjauDosis} {produkList.find((p) => p.id === produkId)?.satuan_default}</Text>
                    ) : null}

                    {mixList.length > 0 && (
                      <View style={styles.mixBox}>
                        <Text style={styles.label}>Produk tercatat ({mixList.length})</Text>
                        {mixList.map((m, idx) => (
                          <View key={`${m.produkId}-${idx}`} style={styles.mixRow}>
                            <Text style={{ flex: 1, fontSize: 13, color: warna.abu_1F2937 }}>
                              {m.nama}: {m.jumlahHabis} {m.satuan} · {m.estimasiBiaya == null ? "Biaya belum tersedia" : formatRupiah(m.estimasiBiaya)}
                            </Text>
                            <TouchableOpacity
                              onPress={() => setMixList((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              <Text style={{ color: warna.merah, fontWeight: "700", fontSize: 12 }}>
                                Hapus
                              </Text>
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>
                    )}
                  </>
                )}
              </View>
            )}

            {/* 3. Pekerja & Biaya */}
            <CollapsibleHeader
              judul="3. Pekerja & Biaya"
              ringkasan={`${pekerjaIds.length} pekerja · ${formatRupiah(totalUpahPekerja)} (${metodePekerja})`}
              terbuka={bukaPekerja}
              onToggle={() => setBukaPekerja((v) => !v)}
            />
            {bukaPekerja && (
              <View style={styles.sectionBody}>
                <TextInput
                  style={[styles.input, { marginBottom: 6 }]}
                  value={cariPekerja}
                  onChangeText={setCariPekerja}
                  placeholder="Cari nama pekerja (aman untuk 100+ orang)..."
                />
                <ScrollView style={{ maxHeight: 160 }} nestedScrollEnabled>
                  <View style={styles.chipRow}>
                    {pekerjaList
                      .filter((p) => p.nama.toLowerCase().includes(cariPekerja.trim().toLowerCase()))
                      .map((p) => {
                        const aktif = pekerjaIds.includes(p.id);
                        return (
                          <TouchableOpacity
                            key={p.id}
                            style={[styles.chip, aktif && styles.chipActive]}
                            onPress={() =>
                              setPekerjaIds((prev) =>
                                aktif ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                              )
                            }
                          >
                            <Text style={[styles.chipText, aktif && styles.chipTextActive]}>
                              {p.nama}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                  </View>
                </ScrollView>

                <Text style={styles.label}>Lama Kerja (hari, default 0.5 pagi–siang)</Text>
                <TextInput
                  style={styles.input}
                  value={lamaHari}
                  onChangeText={setLamaHari}
                  keyboardType="decimal-pad"
                />

                {pekerjaIds.map((pid) => {
                  const p = pekerjaList.find((x) => x.id === pid);
                  return (
                    <View key={pid} style={styles.row}>
                      <Text style={{ flex: 1, fontSize: 13 }}>{p?.nama ?? "Pekerja"}</Text>
                      <TextInput
                        style={[styles.input, { width: 130 }]}
                        value={upahMap[pid] ?? ""}
                        onChangeText={(t) =>
                          setUpahMap((prev) => ({ ...prev, [pid]: formatInputRibuan(t) }))
                        }
                        placeholder="Upah default"
                        keyboardType="numeric"
                      />
                    </View>
                  );
                })}

                <Text style={styles.label}>Metode Bayar Pekerja</Text>
                <RincianSaldoSiklus siklusId={siklusId} akunList={akunList} />
                <View style={styles.chipRow}>
                  {(akunList.some((a) => (a.jenis as string) !== "tunai" && (a.jenis as string) !== "kas" && !a.nama.toLowerCase().includes("tunai"))
                    ? (["hutang", "tunai", "transfer", "cadangan"] as const)
                    : (["hutang", "tunai", "cadangan"] as const)
                  ).map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.chip, metodePekerja === m && styles.chipActive]}
                      onPress={() => setMetodePekerja(m)}
                    >
                      <Text style={[styles.chipText, metodePekerja === m && styles.chipTextActive]}>
                        {m === "hutang" ? "Hutang (Belum Dibayar)" : m}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {metodePekerja === "hutang" ? (
                  <Text style={{ fontSize: 12, color: warna.abu_6B7280, marginTop: 4 }}>Upah belum dibayar dan tercatat sebagai kewajiban kepada pekerja yang dipilih. Saldo akun belum dipotong.</Text>
                ) : null}
                {metodePekerja !== "hutang" && totalUpahPekerja > 0 && (
                  <View>
                    <Text style={styles.label}>{metodePekerja === "cadangan" ? "Akun penyimpan cadangan" : metodePekerja === "tunai" ? "Kas yang membayar" : "Rekening yang membayar"}</Text>
                    <View style={styles.chipRow}>
                    {akunUntukBiaya(metodePekerja).length === 0 ? (
                      <Text style={{ fontSize: 12, color: warna.merah }}>
                        Belum ada akun yang sesuai di Akun Dana.
                      </Text>
                    ) : (
                      akunUntukBiaya(metodePekerja).map((ak) => {
                          const aktif = akunPekerjaTerpilih() === ak.id;
                          return (
                            <TouchableOpacity
                              key={ak.id}
                              style={[styles.chip, aktif && styles.chipActive]}
                              onPress={() => setAkunPekerjaId(ak.id)}
                            >
                              <Text style={[styles.chipText, aktif && styles.chipTextActive]}>
                                {ak.nama} · saldo fisik {formatRupiah(Number((ak as { saldo?: number }).saldo ?? 0))}
                              </Text>
                            </TouchableOpacity>
                          );
                        })
                    )}
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* 4. Biaya Lain */}
            <CollapsibleHeader
              judul="4. Biaya Lain (Kopi / Rokok / Makan / BBM)"
              ringkasan={`${formatRupiah(totalBiayaLain)} (metode per pos)`}
              terbuka={bukaBiaya}
              onToggle={() => setBukaBiaya((v) => !v)}
            />
            {bukaBiaya && (
              <View style={styles.sectionBody}>
                {(
                  [
                    { id: "kopi", label: "Kopi", val: biayaKopi, setVal: setBiayaKopi, met: metodeKopi, setMet: setMetodeKopi, pihak: pihakKopi, setPihak: setPihakKopi },
                    { id: "rokok", label: "Rokok", val: biayaRokok, setVal: setBiayaRokok, met: metodeRokok, setMet: setMetodeRokok, pihak: pihakRokok, setPihak: setPihakRokok },
                    { id: "makan", label: "Makan", val: biayaMakan, setVal: setBiayaMakan, met: metodeMakan, setMet: setMetodeMakan, pihak: pihakMakan, setPihak: setPihakMakan },
                    { id: "bbm", label: "BBM", val: biayaBbm, setVal: setBiayaBbm, met: metodeBbm, setMet: setMetodeBbm, pihak: pihakBbm, setPihak: setPihakBbm },
                  ] as const
                ).map((item) => (
                  <View key={item.label} style={{ gap: 4, marginBottom: 6 }}>
                    <TextInput
                      style={styles.input}
                      value={item.val}
                      onChangeText={(t) => item.setVal(formatInputRibuan(t))}
                      placeholder={`${item.label} (Rp)`}
                      keyboardType="numeric"
                    />
                    <View style={styles.chipRow}>
                      {(akunList.some((a) => (a.jenis as string) !== "tunai" && (a.jenis as string) !== "kas" && !a.nama.toLowerCase().includes("tunai"))
                        ? (["tunai", "transfer", "cadangan", "hutang"] as const)
                        : (["tunai", "cadangan", "hutang"] as const)
                      ).map((m) => (
                        <TouchableOpacity
                          key={m}
                          style={[styles.chip, item.met === m && styles.chipActive]}
                          onPress={() => item.setMet(m)}
                        >
                          <Text style={[styles.chipText, item.met === m && styles.chipTextActive]}>
                            {m.toUpperCase()}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {item.met === "hutang" ? (
                      <TextInput
                        style={styles.input}
                        value={item.pihak}
                        onChangeText={item.setPihak}
                        placeholder="Nama pemberi hutang (pengelola / pihak lain)"
                      />
                    ) : null}
                    {item.met !== "hutang" && Number(item.val.replace(/\D/g, "") || "0") > 0 && (
                      <View>
                        <Text style={styles.label}>{item.met === "cadangan" ? "Akun penyimpan cadangan" : item.met === "tunai" ? "Kas yang membayar" : "Rekening yang membayar"}</Text>
                        <View style={styles.chipRow}>
                        {akunUntukBiaya(item.met).length === 0 ? (
                          <Text style={{ fontSize: 12, color: warna.merah }}>
                            Belum ada akun yang sesuai di Akun Dana.
                          </Text>
                        ) : (
                          akunUntukBiaya(item.met).map((ak) => (
                              <TouchableOpacity
                                key={ak.id}
                                style={[styles.chip, (akunBiayaIds[item.id] ?? (akunUntukBiaya(item.met).length === 1 ? akunUntukBiaya(item.met)[0].id : "")) === ak.id && styles.chipActive]}
                                onPress={() => setAkunBiayaIds((prev) => ({ ...prev, [item.id]: ak.id }))}
                              >
                                <Text style={[styles.chipText, (akunBiayaIds[item.id] ?? (akunUntukBiaya(item.met).length === 1 ? akunUntukBiaya(item.met)[0].id : "")) === ak.id && styles.chipTextActive]}>
                                  {ak.nama} ({formatRupiah(Number((ak as { saldo?: number }).saldo ?? 0))})
                                </Text>
                              </TouchableOpacity>
                          ))
                        )}
                        </View>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}

            {/* Ringkasan Biaya & HPP */}
            <View style={styles.summaryBox}>
              <Text style={styles.summaryLine}>
                Biaya produk: <Text style={styles.bold}>{mixList.some((m) => m.estimasiBiaya == null) ? "Belum lengkap" : formatRupiah(biayaProdukOnly)}</Text>
                {totalTanaman > 0 ? ` (≈ ${formatRupiah(Math.round(biayaProdukOnly / totalTanaman))}/tanaman)` : ""}
              </Text>
              <Text style={styles.summaryLine}>
                Total Keseluruhan (+ Pekerja & Biaya Lain):{" "}
                <Text style={styles.bold}>{formatRupiah(grandTotal)}</Text>
                {totalTanaman > 0 ? ` (≈ ${formatRupiah(Math.round(grandTotal / totalTanaman))}/tanaman)` : ""}
              </Text>
            </View>
          </ScrollView>

          <View style={styles.footerRow}>
            <TouchableOpacity style={[styles.footerBtn, styles.cancelBtn]} onPress={onClose}>
              <Text style={styles.cancelText}>Batal</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.footerBtn, styles.saveBtn]}
              onPress={validasiSebelumKonfirmasi}
              disabled={saving}
            >
              <Text style={styles.saveText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Double Check A–Z */}
      <Modal visible={showConfirm} animationType="fade" transparent>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>Konfirmasi Akhir (Double Check)</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              <Text style={styles.confirmItem}>
                • Kegunaan: {kegunaan ?? "Nutrisi"}
              </Text>
              <Text style={styles.confirmItem}>• Tanggal: {tanggal}{waktu.trim() ? ` ${waktu.trim()} WIB` : ""}{suhu.trim() ? ` · Suhu: ${suhu}°C` : ""}</Text>
              <Text style={styles.confirmItem}>• Cuaca: {cuaca} · Volume air: {volumeAir} L</Text>
              <Text style={styles.confirmItem}>• Produk ({mixList.length}): {mixList.map((m) => `${m.nama} ${m.jumlahHabis}${m.satuan}`).join(", ")}</Text>
              <Text style={styles.confirmItem}>• Pekerja ({pekerjaIds.length}): {formatRupiah(totalUpahPekerja)} [{metodePekerja}]</Text>
              <Text style={styles.confirmItem}>• Biaya Lain: {formatRupiah(totalBiayaLain)} (metode per pos)</Text>
              {[{ id: "kopi", nama: "Kopi", nilai: biayaKopi, metode: metodeKopi, pihak: pihakKopi }, { id: "rokok", nama: "Rokok", nilai: biayaRokok, metode: metodeRokok, pihak: pihakRokok }, { id: "makan", nama: "Makan", nilai: biayaMakan, metode: metodeMakan, pihak: pihakMakan }, { id: "bbm", nama: "BBM", nilai: biayaBbm, metode: metodeBbm, pihak: pihakBbm }]
                .filter((b) => Number(b.nilai.replace(/\D/g, "") || "0") > 0)
                .map((b) => <Text key={b.nama} style={styles.confirmItem}>  ↳ {b.nama}: {formatRupiah(Number(b.nilai.replace(/\D/g, "") || "0"))} · {b.metode === "hutang" ? `hutang ke ${b.pihak.trim() || "(kreditur belum diisi)"}` : `${b.metode} · ${akunList.find((a) => a.id === akunBiayaTerpilih(b.id, b.metode))?.nama ?? "akun belum dipilih"}`}</Text>)}
              <Text style={[styles.confirmItem, styles.bold, { marginTop: 8 }]}>
                Total 1x Aktivitas: {formatRupiah(grandTotal)}
              </Text>
            </ScrollView>
            <View style={styles.footerRow}>
              <TouchableOpacity
                style={[styles.footerBtn, styles.cancelBtn]}
                onPress={() => setShowConfirm(false)}
              >
                <Text style={styles.cancelText}>Periksa Ulang</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.footerBtn, styles.saveBtn]}
                onPress={simpanSemua}
                disabled={saving}
              >
                <Text style={styles.saveText}>{saving ? "Menyimpan..." : "Ya, Simpan"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: warna.latarModal,
    justifyContent: "center",
    padding: 12,
  },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 14,
    padding: 14,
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
  title: { fontSize: 17, fontWeight: "700", color: warna.hijauTua },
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
  scroll: { maxHeight: 520 },
  accHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: warna.hijauPucat,
    borderWidth: 1,
    borderColor: warna.hijauTerang,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
  },
  accTitle: { fontSize: 14, fontWeight: "700", color: warna.hijauTua },
  accSub: { fontSize: 12, color: warna.hijau, marginTop: 2 },
  accArrow: { fontSize: 12, fontWeight: "700", color: warna.hijauTua },
  sectionBody: {
    padding: 10,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: warna.abu_D1D5DB,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    gap: 6,
  },
  label: { fontSize: 12, fontWeight: "600", color: warna.abu_374151, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: warna.abu_D1D5DB,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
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
  chipActive: { backgroundColor: warna.hijauTua, borderColor: warna.hijauTua },
  chipText: { fontSize: 12, color: warna.abu_374151 },
  chipTextActive: { color: warna.putih, fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  volumeLabel: { fontSize: 13, fontWeight: "700", color: warna.hijauTua },
  addBtn: {
    backgroundColor: warna.biru,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  addBtnText: { color: warna.putih, fontWeight: "700", fontSize: 13 },
  mixBox: {
    backgroundColor: warna.abu_F9FAFB,
    borderRadius: 8,
    padding: 8,
    gap: 4,
    marginTop: 4,
  },
  mixRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  warnBox: {
    backgroundColor: warna.oranyePucat,
    borderColor: warna.oranye_FFB74D,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  warnText: { fontSize: 13, color: warna.oranyeTua, fontWeight: "600" },
  outlineBtn: {
    borderWidth: 1,
    borderColor: warna.biru,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: "center",
  },
  outlineBtnText: { color: warna.biru, fontWeight: "700", fontSize: 13 },
  summaryBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: warna.hijau_F0FDF4,
    borderWidth: 1,
    borderColor: warna.hijau_86EFAC,
    gap: 4,
  },
  summaryLine: { fontSize: 13, color: warna.hijau_14532D },
  bold: { fontWeight: "700" },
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
  saveBtn: { backgroundColor: warna.hijauTua },
  saveText: { color: warna.putih, fontWeight: "700" },
  confirmItem: { fontSize: 13, color: warna.abu_374151, marginBottom: 4 },
});
