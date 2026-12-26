import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  hitungKasTersedia,
  hitungKeluarCadangan,
  hitungMasukCadangan,
  hitungPorsiPihak,
} from "@cabai/core";
import { formatInputRibuan, formatPersenBps, formatRupiah } from "../lib/format";
import { cetakMutasiArusKas, cetakRekapPeriode } from "../lib/cetak";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { getErrMsg, makeUuid, todayIso } from "../lib/utils";
import { konfirmasiSimpan } from "../lib/konfirmasi";

interface SiklusRow {
  id: string;
  nama: string;
  kebutuhan_modal: number;
  aset_nilai: number;
  pct_cadangan: number;
  batas_cadangan: number;
  batas_status_dana?: string | null;
}

interface BagianRow {
  id: string;
  periode_id: string;
  pihak: string;
  pembayaran: number;
  bagian_laba?: number | null;
}

interface PeriodeRow {
  id: string;
  nomor: number;
  tanggal: string;
  kas_tersedia: number;
  omzet: number;
  biaya: number;
  cadangan_masuk: number;
  pengeluaran_cadangan: number;
  pengembalian_modal: number;
  laba_periode: number;
  sisa_modal: number;
  status: "draft" | "dikunci";
  alasan_tunda: string | null;
  bukti_tunda_ref: string | null;
}

interface CadanganRow {
  id: string;
  tanggal: string;
  jenis: "masuk" | "keluar";
  jumlah: number;
  saldo_sesudah: number;
  keterangan: string | null;
}

interface TalanganBelumRow {
  id: string;
  pemberi: string;
  jumlah: number;
  tujuan: string;
}

export default function PeriodeScreen({ siklusId: siklusIdProp }: { siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [siklus, setSiklus] = useState<SiklusRow | null>(null);
  const [periodeList, setPeriodeList] = useState<PeriodeRow[]>([]);
  const [infoModal, setInfoModal] = useState<null | "periode" | "cadangan">(null);
  const [bagianList, setBagianList] = useState<BagianRow[]>([]);
  const [cadanganList, setCadanganList] = useState<CadanganRow[]>([]);
  const [talanganBelumList, setTalanganBelumList] = useState<TalanganBelumRow[]>([]);
  const [selectedTalanganId, setSelectedTalanganId] = useState<string | null>(null);
  const [saldoCadangan, setSaldoCadangan] = useState(0);
  const [autoOmzet, setAutoOmzet] = useState(0);
  const [autoBiaya, setAutoBiaya] = useState(0);
  const [autoKewajiban, setAutoKewajiban] = useState(0);
  const [jmlBelumRekap, setJmlBelumRekap] = useState({ petikan: 0, pengeluaran: 0 });
  const [detailPerId, setDetailPerId] = useState<string | null>(null);
  const [detailItems, setDetailItems] = useState<
    { tanggal: string; jenis: string; keterangan: string; jumlah: number }[]
  >([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [totalPembelian, setTotalPembelian] = useState(0);
  const [totalModalKeluar, setTotalModalKeluar] = useState(0);
  const [hppPerTanaman, setHppPerTanaman] = useState<number | null>(null);

  // Modal buat rekap periode
  const [showRekap, setShowRekap] = useState(false);
  const [omzetStr, setOmzetStr] = useState("");
  const [biayaStr, setBiayaStr] = useState("");
  const [kewajibanStr, setKewajibanStr] = useState("");
  const [ditunda, setDitunda] = useState(false);
  const [alasanTunda, setAlasanTunda] = useState("");
  const [buktiTunda, setBuktiTunda] = useState("");

  // Modal catat keluar cadangan
  const [showKeluar, setShowKeluar] = useState(false);
  const [keluarStr, setKeluarStr] = useState("");
  const [keluarKet, setKeluarKet] = useState("");

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      const kolomSiklus = "id, nama, kebutuhan_modal, aset_nilai, pct_cadangan, batas_cadangan, batas_status_dana";
      let aktif: SiklusRow | null = null;
      if (siklusIdProp) {
        const { data: list } = await supabase
          .from("siklus")
          .select(kolomSiklus)
          .eq("id", siklusIdProp)
          .is("ditutup_at", null)
          .limit(1);
        aktif = (list?.[0] as SiklusRow | undefined) ?? null;
      }
      if (!aktif) {
        aktif = await fetchSiklusAktif<SiklusRow>(kolomSiklus);
      }
      setSiklus(aktif);
      if (!aktif) return;

      const [{ data: perData }, { data: cadData }, { data: talData }, { data: petikData }, { data: keluarData }, { data: utangData }, { data: pekerjaData }, { data: beliData }] = await Promise.all([
        supabase
          .from("periode")
          .select(
            "id, nomor, tanggal, kas_tersedia, omzet, biaya, cadangan_masuk, pengeluaran_cadangan, pengembalian_modal, laba_periode, sisa_modal, status, alasan_tunda, bukti_tunda_ref",
          )
          .eq("siklus_id", aktif.id)
          .order("nomor", { ascending: false }),
        supabase
          .from("cadangan_mutasi")
          .select("id, tanggal, jenis, jumlah, saldo_sesudah, keterangan")
          .eq("siklus_id", aktif.id)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("talangan")
          .select("id, pemberi, jumlah, tujuan")
          .eq("siklus_id", aktif.id)
          .eq("status", "belum_lunas"),
        supabase
          .from("petikan")
          .select("omzet, periode_id")
          .eq("siklus_id", aktif.id)
          .is("deleted_at", null),
        supabase
          .from("pengeluaran")
          .select("total, periode_id")
          .eq("siklus_id", aktif.id)
          .is("deleted_at", null),
        supabase
          .from("utang")
          .select("jumlah")
          .eq("siklus_id", aktif.id)
          .eq("status", "belum_lunas")
          .is("deleted_at", null),
        supabase
          .from("pekerja")
          .select("id")
          .eq("siklus_id", aktif.id)
          .is("deleted_at", null),
        supabase
          .from("pembelian")
          .select("total")
          .eq("siklus_id", aktif.id),
      ]);

      // Saran kewajiban jatuh tempo = upah belum dibayar + utang belum lunas.
      const pIds = (pekerjaData ?? []).map((p: any) => p.id);
      let upahTerutang = 0;
      if (pIds.length > 0) {
        const { data: absData } = await supabase
          .from("absensi")
          .select("upah, terbayar, status_bayar")
          .in("pekerja_id", pIds);
        for (const a of absData ?? []) {
          const sisa = Number(a.upah ?? 0) - Number(a.terbayar ?? 0);
          if (a.status_bayar !== "lunas" && sisa > 0) upahTerutang += sisa;
        }
      }
      const utangBelum = (utangData ?? []).reduce((a, r) => a + Number(r.jumlah ?? 0), 0);
      setAutoKewajiban(upahTerutang + utangBelum);

      // Hanya data yang BELUM bertanda periode_id yang dihitung sebagai
      // omzet/biaya belum direkap — penanda diisi otomatis saat rekap disimpan.
      const belumRekap = (r: any) => r.periode_id == null;
      const totalPetikAll = (petikData ?? []).reduce((a, r) => a + Number(r.omzet ?? 0), 0);
      const totalKeluarAll = (keluarData ?? []).reduce((a, r) => a + Number(r.total ?? 0), 0);
      const omzetBelumRekap = (petikData ?? []).filter(belumRekap).reduce((a, r) => a + Number(r.omzet ?? 0), 0);
      const biayaBelumRekap = (keluarData ?? []).filter(belumRekap).reduce((a, r) => a + Number(r.total ?? 0), 0);
      setAutoOmzet(omzetBelumRekap);
      setAutoBiaya(biayaBelumRekap);
      setJmlBelumRekap({
        petikan: (petikData ?? []).filter(belumRekap).length,
        pengeluaran: (keluarData ?? []).filter(belumRekap).length,
      });
      setTotalPembelian(
        (beliData ?? []).reduce((a, r) => a + Number((r as any).total ?? 0), 0),
      );
      const modalKeluar = Number(aktif.kebutuhan_modal ?? 0) + totalKeluarAll;
      setTotalModalKeluar(modalKeluar);
      const jmlTanaman = Number((aktif as { jumlah_tanaman?: number }).jumlah_tanaman ?? 0);
      setHppPerTanaman(jmlTanaman > 0 ? Math.round(modalKeluar / jmlTanaman) : null);

      setPeriodeList(perData ?? []);
      setCadanganList(cadData ?? []);
      setTalanganBelumList(talData ?? []);
      setSaldoCadangan(Number(cadData?.[0]?.saldo_sesudah ?? 0));

      const perIds = (perData ?? []).map((p) => p.id);
      if (perIds.length > 0) {
        const { data: bagData } = await supabase
          .from("periode_bagian")
          .select("id, periode_id, pihak, pembayaran, bagian_laba")
          .in("periode_id", perIds);
        setBagianList(bagData ?? []);
      } else {
        setBagianList([]);
      }
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data periode."));
    } finally {
      setLoading(false);
    }
  }, [siklusIdProp]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  async function simpanRekap() {
    if (!siklus) return;
    const omzet = Number(omzetStr.replace(/\D/g, "") || "0");
    const biaya = Number(biayaStr.replace(/\D/g, "") || "0");
    const talanganDipilih = talanganBelumList.find((t) => t.id === selectedTalanganId);
    const kewajiban =
      Number(kewajibanStr.replace(/\D/g, "") || "0") +
      (talanganDipilih ? Number(talanganDipilih.jumlah) : 0);

    if (ditunda && (!alasanTunda.trim() || !buktiTunda.trim())) {
      Alert.alert("Validasi", "Penundaan wajib mengisi alasan DAN ID bukti Telegram (MoU Pasal 6 ayat 3).");
      return;
    }

    const nomorBaru = (periodeList[0]?.nomor ?? 0) + 1;
    const sisaModalSebelum =
      periodeList.length > 0 ? Number(periodeList[0].sisa_modal) : Number(siklus.kebutuhan_modal);

    const kasTersedia = hitungKasTersedia(omzet, biaya, kewajiban);
    const cadanganMasuk = hitungMasukCadangan(
      kasTersedia,
      siklus.pct_cadangan,
      siklus.batas_cadangan,
      saldoCadangan,
    );
    const cicilan = kasTersedia - cadanganMasuk;
    const pengembalian = ditunda ? 0 : Math.min(cicilan, Math.max(0, sisaModalSebelum));
    const labaPeriode = ditunda ? 0 : cicilan - pengembalian;
    const sisaModalSesudah = Math.max(0, sisaModalSebelum - pengembalian);

    konfirmasiSimpan(
      `Tutup Rekap Periode #${nomorBaru}`,
      `Omzet: ${formatRupiah(omzet)}\nBiaya: ${formatRupiah(biaya)}\nKewajiban: ${formatRupiah(kewajiban)}${talanganDipilih ? `\n+ Talangan dilunasi: ${talanganDipilih.pemberi} ${formatRupiah(Number(talanganDipilih.jumlah))}` : ""}\nKas tersedia: ${formatRupiah(kasTersedia)}\nMasuk cadangan: ${formatRupiah(cadanganMasuk)}\nPengembalian modal: ${formatRupiah(pengembalian)}\nLaba periode: ${formatRupiah(labaPeriode)}${ditunda ? `\n⚠️ DITUNDA: ${alasanTunda.trim()}` : ""}`,
      async () => {
        setSaving(true);
        try {
      const { data: perBaru, error: errP } = await supabase
        .from("periode")
        .insert({
          siklus_id: siklus.id,
          nomor: nomorBaru,
          tanggal: todayIso(),
          kas_tersedia: kasTersedia,
          omzet,
          biaya,
          cadangan_masuk: cadanganMasuk,
          pengeluaran_cadangan: 0,
          pengembalian_modal: pengembalian,
          laba_periode: labaPeriode,
          sisa_modal: sisaModalSesudah,
          status: "draft",
          alasan_tunda: ditunda ? alasanTunda.trim() : null,
          bukti_tunda_ref: ditunda ? buktiTunda.trim() : null,
        })
        .select("id")
        .single();
      if (errP) throw errP;

      if (cadanganMasuk > 0) {
        const { error: errC } = await supabase.from("cadangan_mutasi").insert({
          id: makeUuid(),
          siklus_id: siklus.id,
          periode_id: perBaru.id,
          tanggal: todayIso(),
          jenis: "masuk",
          jumlah: cadanganMasuk,
          saldo_sesudah: saldoCadangan + cadanganMasuk,
          keterangan: `Masuk otomatis dari periode #${nomorBaru}`,
        });
        if (errC) throw errC;
      }

      // Tandai semua petikan & pengeluaran yang belum direkap sebagai bagian
      // periode ini — muncul sebagai "sudah direkap" di riwayat Catat.
      await supabase
        .from("petikan")
        .update({ periode_id: perBaru.id })
        .eq("siklus_id", siklus.id)
        .is("periode_id", null)
        .is("deleted_at", null);
      await supabase
        .from("pengeluaran")
        .update({ periode_id: perBaru.id })
        .eq("siklus_id", siklus.id)
        .is("periode_id", null)
        .is("deleted_at", null);

      // Porsi per investor untuk pembagian modal & laba berjalan.
      const { data: invs } = await supabase
        .from("investor")
        .select("id, nama")
        .eq("siklus_id", siklus.id)
        .is("deleted_at", null);
      const invIds = (invs ?? []).map((i) => i.id);
      const { data: sets } =
        invIds.length > 0
          ? await supabase.from("setoran").select("investor_id, jumlah").in("investor_id", invIds)
          : { data: [] };

      const setoranPerInv: Record<string, number> = {};
      let totalSetor = 0;
      for (const s of sets ?? []) {
        const j = Number(s.jumlah);
        setoranPerInv[s.investor_id] = (setoranPerInv[s.investor_id] ?? 0) + j;
        totalSetor += j;
      }
      const modalAktual = Number(siklus.aset_nilai) + totalSetor;

      // Laba periode (setelah modal kembali penuh): 40% pool investor dibagi
      // per porsi, 60% ke pengelola — selaras keputusan laba berjalan.
      const poolLabaInvestor = Math.round((labaPeriode * 4000) / 10000);
      const poolLabaPengelola = labaPeriode - poolLabaInvestor;
      const hariRekap = todayIso();

      const bagianRows: Array<Record<string, unknown>> = [];
      if (pengembalian > 0 && modalAktual > 0) {
        bagianRows.push({
          periode_id: perBaru.id,
          pihak: "Aset Pengelola",
          pembayaran: Math.round((pengembalian * Number(siklus.aset_nilai)) / modalAktual),
        });
      }
      for (const inv of invs ?? []) {
        const setoranInv = setoranPerInv[inv.id] ?? 0;
        const porsi = hitungPorsiPihak({
          kebutuhanModal: Number(siklus.kebutuhan_modal ?? 0),
          asetNilai: Number(siklus.aset_nilai ?? 0),
          totalSetoranDiterima: totalSetor,
          setoranPihak: setoranInv,
          tanggal: hariRekap,
          tanggalBatasSetoran: siklus.batas_status_dana ?? undefined,
        });
        const pembayaran =
          pengembalian > 0 && modalAktual > 0
            ? Math.round((pengembalian * setoranInv) / modalAktual)
            : 0;
        const bagianLaba =
          poolLabaInvestor > 0 ? Math.round((poolLabaInvestor * porsi.porsiBps) / 10000) : 0;
        if (pembayaran > 0 || bagianLaba > 0) {
          bagianRows.push({
            periode_id: perBaru.id,
            pihak: inv.nama,
            investor_id: inv.id,
            pembayaran,
            bagian_laba: bagianLaba,
          });
        }
      }
      if (poolLabaPengelola > 0) {
        bagianRows.push({
          periode_id: perBaru.id,
          pihak: "pengelola",
          pembayaran: 0,
          bagian_laba: poolLabaPengelola,
        });
      }
      if (bagianRows.length > 0) {
        await supabase.from("periode_bagian").insert(bagianRows);
      }

      if (talanganDipilih) {
        await supabase.from("talangan_pelunasan").insert({
          id: makeUuid(),
          talangan_id: talanganDipilih.id,
          periode_id: perBaru.id,
          jumlah: Number(talanganDipilih.jumlah),
        });
        await supabase
          .from("talangan")
          .update({ status: "lunas", tanggal_lunas: todayIso() })
          .eq("id", talanganDipilih.id);
      }

      setOmzetStr("");
      setBiayaStr("");
      setKewajibanStr("");
      setSelectedTalanganId(null);
      setDitunda(false);
      setAlasanTunda("");
      setBuktiTunda("");
      setShowRekap(false);
      await muatData();
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan rekap periode."));
        } finally {
          setSaving(false);
        }
      },
    );
  }

  async function simpanKeluarCadangan() {
    if (!siklus) return;
    const jumlah = Number(keluarStr.replace(/\D/g, "") || "0");
    if (jumlah <= 0) {
      Alert.alert("Validasi", "Jumlah pengeluaran harus lebih dari 0.");
      return;
    }
    const hasil = hitungKeluarCadangan(jumlah, saldoCadangan);
    if (hasil.keluar === 0) {
      Alert.alert("Saldo kosong", "Saldo dana pemeliharaan saat ini Rp0.");
      return;
    }

    konfirmasiSimpan(
      "Keluar Dana Pemeliharaan",
      `Jumlah: ${formatRupiah(hasil.keluar)}\nSaldo sesudah: ${formatRupiah(hasil.saldoSesudah)}${hasil.kurang > 0 ? `\nKurang tertutup: ${formatRupiah(hasil.kurang)}` : ""}\nKeterangan: ${keluarKet.trim() || "Pengeluaran cadangan"}`,
      async () => {
        setSaving(true);
        try {
      const ket =
        hasil.kurang > 0
          ? `${keluarKet.trim() || "Pengeluaran cadangan"} (kurang tertutup ${formatRupiah(hasil.kurang)})`
          : keluarKet.trim() || "Pengeluaran cadangan";

      const { error } = await supabase.from("cadangan_mutasi").insert({
        id: makeUuid(),
        siklus_id: siklus.id,
        periode_id: periodeList[0]?.id ?? null,
        tanggal: todayIso(),
        jenis: "keluar",
        jumlah: hasil.keluar,
        saldo_sesudah: hasil.saldoSesudah,
        keterangan: ket,
      });
      if (error) throw error;

      setKeluarStr("");
      setKeluarKet("");
      setShowKeluar(false);
      await muatData();
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal mencatat keluar cadangan."));
        } finally {
          setSaving(false);
        }
      },
    );
  }

  async function ambilDetailPeriode(id: string) {
    const [{ data: petik }, { data: keluar }] = await Promise.all([
      supabase
        .from("petikan")
        .select("tanggal, kg, grade, omzet, pembeli")
        .eq("periode_id", id)
        .is("deleted_at", null)
        .order("tanggal"),
      supabase
        .from("pengeluaran")
        .select("tanggal, kategori, barang_jasa, total")
        .eq("periode_id", id)
        .is("deleted_at", null)
        .order("tanggal"),
    ]);
    return [
      ...(petik ?? []).map((r: any) => ({
        tanggal: r.tanggal,
        jenis: "Petikan",
        keterangan: `${Number(r.kg)} kg${r.grade ? ` · ${r.grade}` : ""}${r.pembeli ? ` · ${r.pembeli}` : ""}`,
        jumlah: Number(r.omzet),
      })),
      ...(keluar ?? []).map((r: any) => ({
        tanggal: r.tanggal,
        jenis: "Biaya",
        keterangan: `${r.barang_jasa ?? r.kategori}`,
        jumlah: -Number(r.total),
      })),
    ].sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
  }

  async function toggleDetailPeriode(id: string) {
    if (detailPerId === id) {
      setDetailPerId(null);
      setDetailItems([]);
      return;
    }
    setDetailPerId(id);
    setDetailLoading(true);
    setDetailItems([]);
    try {
      setDetailItems(await ambilDetailPeriode(id));
    } catch {
      setDetailItems([]);
    } finally {
      setDetailLoading(false);
    }
  }

  async function cetakRekap(p: PeriodeRow) {
    try {
      const detail = await ambilDetailPeriode(p.id);
      cetakRekapPeriode({
        siklusNama: siklus?.nama ?? "-",
        periode: {
          nomor: p.nomor,
          tanggal: p.tanggal,
          status: p.status,
          omzet: Number(p.omzet),
          biaya: Number(p.biaya),
          kas_tersedia: Number(p.kas_tersedia),
          cadangan_masuk: Number(p.cadangan_masuk),
          pengembalian_modal: Number(p.pengembalian_modal),
          laba_periode: Number(p.laba_periode),
          sisa_modal: Number(p.sisa_modal),
          alasan_tunda: p.alasan_tunda,
          bukti_tunda_ref: p.bukti_tunda_ref,
        },
        bagian: bagianList
          .filter((b) => b.periode_id === p.id)
          .map((b) => ({ pihak: b.pihak, pembayaran: Number(b.pembayaran), bagian_laba: b.bagian_laba })),
        detail,
      });
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal membuat PDF rekap."));
    }
  }

  async function kunciPeriode(id: string) {
    Alert.alert("Kunci Periode", "Setelah dikunci, periode ini tidak bisa diubah.", [
      { text: "Batal", style: "cancel" },
      {
        text: "Kunci",
        onPress: async () => {
          try {
            const { error } = await supabase
              .from("periode")
              .update({ status: "dikunci" })
              .eq("id", id);
            if (error) throw error;
            await muatData();
          } catch (e) {
            Alert.alert("Gagal", getErrMsg(e, "Gagal mengunci periode."));
          }
        },
      },
    ]);
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1B5E20" />
        <Text style={styles.muted}>Memuat data periode...</Text>
      </View>
    );
  }

  if (!siklus) {
    return (
      <View style={styles.card}>
        <Text style={styles.value}>Belum ada siklus aktif.</Text>
        <Text style={styles.muted}>Buka tab Modal untuk membuat siklus awal.</Text>
      </View>
    );
  }

  // Preview waterfall live — dihitung dari input yang sedang diketik,
  // memakai fungsi core yang sama dengan simpanRekap.
  const omzetDraft = Number(omzetStr.replace(/\D/g, "")) || 0;
  const biayaDraft = Number(biayaStr.replace(/\D/g, "")) || 0;
  const talanganDraft = talanganBelumList.find((t) => t.id === selectedTalanganId);
  const kewajibanDraft =
    Number(kewajibanStr.replace(/\D/g, "") || "0") +
    (talanganDraft ? Number(talanganDraft.jumlah) : 0);
  const kasTersediaDraft = hitungKasTersedia(omzetDraft, biayaDraft, kewajibanDraft);
  const cadanganMasukDraft = hitungMasukCadangan(
    kasTersediaDraft,
    siklus.pct_cadangan,
    siklus.batas_cadangan,
    saldoCadangan,
  );
  const cicilanDraft = kasTersediaDraft - cadanganMasukDraft;
  const sisaModalSebelumDraft =
    periodeList.length > 0 ? Number(periodeList[0].sisa_modal) : Number(siklus.kebutuhan_modal);
  const pengembalianDraft = ditunda ? 0 : Math.min(cicilanDraft, Math.max(0, sisaModalSebelumDraft));
  const labaDraft = ditunda ? 0 : cicilanDraft - pengembalianDraft;
  const sisaModalDraft = Math.max(0, sisaModalSebelumDraft - pengembalianDraft);

  return (
    <View style={styles.stack}>
      <View style={styles.card}>
        <Text style={styles.label}>Siklus Aktif</Text>
        <Text style={styles.value}>{siklus.nama}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>
          Saldo Dana Pemeliharaan ({formatPersenBps(siklus.pct_cadangan)} sampai{" "}
          {formatRupiah(siklus.batas_cadangan)})
        </Text>
        <Text style={styles.valueBig}>{formatRupiah(saldoCadangan)}</Text>
      </View>

      <View style={styles.rowBtns}>
        <TouchableOpacity
          style={[styles.primaryBtn, styles.flexBtn]}
          onPress={() => {
            setOmzetStr(autoOmzet > 0 ? formatInputRibuan(String(autoOmzet)) : "");
            setBiayaStr(autoBiaya > 0 ? formatInputRibuan(String(autoBiaya)) : "");
            setKewajibanStr(autoKewajiban > 0 ? formatInputRibuan(String(autoKewajiban)) : "");
            setShowRekap(true);
          }}
        >
          <Text style={styles.primaryBtnText}>+ Buat Rekap</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.secondaryBtn, styles.flexBtn, saldoCadangan <= 0 && { opacity: 0.45 }]}
          onPress={() => {
            if (saldoCadangan <= 0) {
              Alert.alert("Saldo Cadangan Kosong", "Saldo dana cadangan saat ini Rp0 sehingga tidak dapat ditarik.");
              return;
            }
            setShowKeluar(true);
          }}
          disabled={saldoCadangan <= 0}
        >
          <Text style={styles.secondaryBtnText}>
            {saldoCadangan <= 0 ? "Keluar Cadangan (Saldo 0)" : "Keluar Cadangan"}
          </Text>
        </TouchableOpacity>
      </View>

      {(jmlBelumRekap.petikan > 0 || jmlBelumRekap.pengeluaran > 0) ? (
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Belum direkap: {jmlBelumRekap.petikan} petikan · {jmlBelumRekap.pengeluaran} pengeluaran — akan masuk rekap berikutnya.
          {totalPembelian > 0
            ? ` Pembelian produk ${formatRupiah(totalPembelian)} di luar rekap (masuk persediaan/aset).`
            : ""}
        </Text>
      ) : (
        <Text style={[styles.muted, { fontSize: 12, color: "#1B5E20" }]}>
          Semua petikan & pengeluaran sudah direkap.
          {totalPembelian > 0
            ? ` Pembelian produk ${formatRupiah(totalPembelian)} tetap di luar rekap (aset).`
            : ""}
        </Text>
      )}

      <View style={styles.card}>
        <Text style={styles.label}>Akumulasi Modal Keluar & HPP</Text>
        <Text style={styles.value}>{formatRupiah(totalModalKeluar)}</Text>
        <Text style={styles.muted}>
          {hppPerTanaman !== null
            ? `Estimasi HPP per tanaman: ${formatRupiah(hppPerTanaman)}`
            : "HPP per tanaman: isi jumlah tanaman di data siklus"}
        </Text>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={styles.sectionTitle}>Riwayat Periode ({periodeList.length})</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TouchableOpacity
            onPress={async () => {
              try {
                const { data, error } = await supabase.functions.invoke("laporan-mingguan");
                if (error) throw error;
                Alert.alert("Terkirim", `Laporan dikirim ke ${data?.terkirim ?? 0} chat Telegram.`);
              } catch (e) {
                Alert.alert("Gagal", getErrMsg(e, "Gagal mengirim laporan ke Telegram."));
              }
            }}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 8,
              backgroundColor: "#E3F2FD",
              borderWidth: 1,
              borderColor: "#1565C0",
            }}
          >
            <Text style={{ color: "#1565C0", fontWeight: "700", fontSize: 12 }}>
              Kirim Rekap ke Telegram
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setInfoModal("periode")}
            style={{
              width: 26,
              height: 26,
              borderRadius: 13,
              backgroundColor: "#E8F5E9",
              borderWidth: 1,
              borderColor: "#1B5E20",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: "#1B5E20", fontWeight: "700", fontSize: 13 }}>i</Text>
          </TouchableOpacity>
        </View>
      </View>
      {periodeList.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Belum ada periode rekap. Tekan + Buat Rekap.</Text>
        </View>
      ) : (
        periodeList.map((p) => (
          <View key={p.id} style={styles.card}>
            <Text style={styles.value}>
              Periode #{p.nomor} · {p.status === "dikunci" ? "Dikunci" : "Draft"}
            </Text>
            <Text style={styles.muted}>Tanggal: {p.tanggal}</Text>
            <Text style={styles.muted}>Kas tersedia: {formatRupiah(Number(p.kas_tersedia))}</Text>
            <Text style={styles.muted}>
              Masuk cadangan: {formatRupiah(Number(p.cadangan_masuk))}
            </Text>
            <Text style={styles.muted}>
              Pengembalian modal: {formatRupiah(Number(p.pengembalian_modal))}
            </Text>
            <Text style={styles.muted}>
              Laba periode: {formatRupiah(Number(p.laba_periode))}
            </Text>
            <Text style={styles.muted}>Sisa modal: {formatRupiah(Number(p.sisa_modal))}</Text>
            {bagianList.filter((b) => b.periode_id === p.id).length > 0 ? (
              <View style={{ marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: "#EEEEEE" }}>
                <Text style={[styles.muted, { fontWeight: "600", color: "#1B5E20" }]}>
                  Pembagian Pengembalian Modal:
                </Text>
                {bagianList
                  .filter((b) => b.periode_id === p.id)
                  .map((b) => (
                    <Text key={b.id} style={styles.muted}>
                      - {b.pihak}: {formatRupiah(Number(b.pembayaran))}
                    </Text>
                  ))}
              </View>
            ) : null}
            {p.alasan_tunda ? (
              <Text style={[styles.muted, { color: "#E65100" }]}>
                Ditunda: {p.alasan_tunda}
                {p.bukti_tunda_ref ? ` · Bukti: ${p.bukti_tunda_ref}` : ""}
              </Text>
            ) : null}
            {p.status === "draft" ? (
              <TouchableOpacity
                style={[styles.secondaryBtn, { marginTop: 10 }]}
                onPress={() => kunciPeriode(p.id)}
              >
                <Text style={styles.secondaryBtnText}>Kunci Periode</Text>
              </TouchableOpacity>
            ) : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { marginTop: 8, flex: 1 }]}
                onPress={() => toggleDetailPeriode(p.id)}
              >
                <Text style={styles.secondaryBtnText}>
                  {detailPerId === p.id ? "Tutup Detail" : "Detail Transaksi"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { marginTop: 8, flex: 1 }]}
                onPress={() => cetakRekap(p)}
              >
                <Text style={styles.secondaryBtnText}>Cetak PDF Rekap</Text>
              </TouchableOpacity>
            </View>
            {detailPerId === p.id ? (
              <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: "#EEEEEE" }}>
                <Text style={[styles.muted, { fontWeight: "700", color: "#333" }]}>
                  Rincian data yang masuk rekap ini:
                </Text>
                {detailLoading ? (
                  <Text style={styles.muted}>Memuat...</Text>
                ) : detailItems.length === 0 ? (
                  <Text style={styles.muted}>
                    Tidak ada petikan/pengeluaran bertanda (data lama sebelum penanda rekap).
                  </Text>
                ) : (
                  detailItems.map((it, i) => (
                    <View
                      key={i}
                      style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}
                    >
                      <Text style={[styles.muted, { flex: 1, paddingRight: 8 }]}>
                        {it.tanggal} · {it.jenis} · {it.keterangan}
                      </Text>
                      <Text
                        style={[
                          styles.muted,
                          { fontWeight: "700", color: it.jumlah >= 0 ? "#1B5E20" : "#C62828" },
                        ]}
                      >
                        {it.jumlah >= 0 ? "+" : ""}
                        {formatRupiah(it.jumlah)}
                      </Text>
                    </View>
                  ))
                )}
              </View>
            ) : null}
          </View>
        ))
      )}

      {cadanganList.length > 0 && (
        <>
          <View style={styles.card}>
        <Text style={styles.label}>Akumulasi Modal Keluar & HPP</Text>
        <Text style={styles.value}>{formatRupiah(totalModalKeluar)}</Text>
        <Text style={styles.muted}>
          {hppPerTanaman !== null
            ? `Estimasi HPP per tanaman: ${formatRupiah(hppPerTanaman)}`
            : "HPP per tanaman: isi jumlah tanaman di data siklus"}
        </Text>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={styles.sectionTitle}>Mutasi Cadangan ({cadanganList.length})</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TouchableOpacity
                onPress={async () => {
                  try {
                    const [{ data: km }, { data: kk }] = await Promise.all([
                      supabase
                        .from("kas_masuk")
                        .select("tanggal, kategori, keterangan, jumlah")
                        .eq("siklus_id", siklus?.id ?? "")
                        .order("tanggal", { ascending: false }),
                      supabase
                        .from("kas_keluar")
                        .select("tanggal, kategori, keterangan, jumlah")
                        .eq("siklus_id", siklus?.id ?? "")
                        .order("tanggal", { ascending: false }),
                    ]);
                    const gabungan = [
                      ...cadanganList.map((c) => ({
                        tanggal: c.tanggal,
                        jenis: c.jenis,
                        kategori: "Cadangan",
                        keterangan: c.keterangan ?? "-",
                        jumlah: Number(c.jumlah),
                        saldoSesudah: Number(c.saldo_sesudah),
                      })),
                      ...(km ?? []).map((m: any) => ({
                        tanggal: m.tanggal,
                        jenis: "masuk" as const,
                        kategori: m.kategori ?? "Kas Masuk",
                        keterangan: m.keterangan ?? "-",
                        jumlah: Number(m.jumlah ?? 0),
                      })),
                      ...(kk ?? []).map((k: any) => ({
                        tanggal: k.tanggal,
                        jenis: "keluar" as const,
                        kategori: k.kategori ?? "Kas Keluar",
                        keterangan: k.keterangan ?? "-",
                        jumlah: Number(k.jumlah ?? 0),
                      })),
                    ].sort((a, b) => b.tanggal.localeCompare(a.tanggal));
                    cetakMutasiArusKas({
                      judul: "LAPORAN MUTASI ARUS KAS LENGKAP (CADANGAN, CASH & REKENING)",
                      mutasi: gabungan,
                    });
                  } catch (e) {
                    Alert.alert("Gagal", getErrMsg(e, "Gagal memuat mutasi arus kas."));
                  }
                }}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 8,
                  backgroundColor: "#E8F5E9",
                  borderWidth: 1,
                  borderColor: "#1B5E20",
                }}
              >
                <Text style={{ color: "#1B5E20", fontWeight: "700", fontSize: 12 }}>
                  Cetak PDF Arus Kas
                </Text>
              </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setInfoModal("cadangan")}
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                backgroundColor: "#E8F5E9",
                borderWidth: 1,
                borderColor: "#1B5E20",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: "#1B5E20", fontWeight: "700", fontSize: 13 }}>i</Text>
            </TouchableOpacity>
            </View>
          </View>
          {cadanganList.map((c) => (
            <View key={c.id} style={styles.card}>
              <Text style={styles.value}>
                {c.jenis === "masuk" ? "+" : "-"} {formatRupiah(Number(c.jumlah))}
              </Text>
              <Text style={styles.muted}>
                {c.tanggal} · Saldo: {formatRupiah(Number(c.saldo_sesudah))}
              </Text>
              {c.keterangan ? <Text style={styles.muted}>{c.keterangan}</Text> : null}
            </View>
          ))}
        </>
      )}

      {/* Modal Buat Rekap */}
      <Modal visible={showRekap} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.card}>
        <Text style={styles.label}>Akumulasi Modal Keluar & HPP</Text>
        <Text style={styles.value}>{formatRupiah(totalModalKeluar)}</Text>
        <Text style={styles.muted}>
          {hppPerTanaman !== null
            ? `Estimasi HPP per tanaman: ${formatRupiah(hppPerTanaman)}`
            : "HPP per tanaman: isi jumlah tanaman di data siklus"}
        </Text>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={styles.sectionTitle}>Buat Rekap Periode</Text>
              <TouchableOpacity onPress={() => setInfoModal("periode")}>
                <Text style={{ color: "#1B5E20", fontWeight: "700", fontSize: 13 }}>(i) Panduan</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.label}>1. Omzet panen periode ini (Rp)</Text>
            <Text style={[styles.muted, { fontSize: 12, marginBottom: 2 }]}>
              Uang masuk dari penjualan panen. Terisi otomatis dari petikan yang belum pernah direkap.
            </Text>
            <TextInput
              style={styles.input}
              value={omzetStr}
              onChangeText={(t) => setOmzetStr(formatInputRibuan(t))}
              placeholder="Contoh: 1.200.000"
              keyboardType="numeric"
            />
            <Text style={styles.label}>2. Biaya panen & distribusi (Rp)</Text>
            <Text style={[styles.muted, { fontSize: 12, marginBottom: 2 }]}>
              Upah harian panen, transportasi, dll yang dibayar dari hasil panen. Sudah termasuk yang tercatat di Pengeluaran.
            </Text>
            <TextInput
              style={styles.input}
              value={biayaStr}
              onChangeText={(t) => setBiayaStr(formatInputRibuan(t))}
              placeholder="Contoh: 400.000"
              keyboardType="numeric"
            />
            <Text style={styles.label}>3. Kewajiban yang harus dibayar (Rp)</Text>
            <Text style={[styles.muted, { fontSize: 12, marginBottom: 2 }]}>
              Upah & hutang yang JATUH TEMPO periode ini. Saran otomatis: upah belum dibayar + utang belum lunas — koreksi bila ada yang tidak jatuh tempo.
            </Text>
            <TextInput
              style={styles.input}
              value={kewajibanStr}
              onChangeText={(t) => setKewajibanStr(formatInputRibuan(t))}
              placeholder="0"
              keyboardType="numeric"
            />
            {/* Preview hasil rekap — live, sebelum simpan */}
            <View style={[styles.subBox, { marginTop: 10 }]}>
              <Text style={[styles.muted, { fontWeight: "700", color: "#1B5E20" }]}>
                Perkiraan hasil rekap ini:
              </Text>
              <Text style={styles.muted}>
                Kas tersedia: {formatRupiah(kasTersediaDraft)} = omzet − biaya − kewajiban
              </Text>
              <Text style={styles.muted}>
                → Cadangan: {formatRupiah(cadanganMasukDraft)} · Sisa dibagi: {formatRupiah(cicilanDraft)}
              </Text>
              <Text style={styles.muted}>
                → Pengembalian modal: {formatRupiah(pengembalianDraft)}
                {ditunda ? " (DITUNDA)" : ""}
              </Text>
              <Text style={[styles.muted, { fontWeight: "700" }]}>
                → Laba periode ini: {formatRupiah(labaDraft)} · Sisa modal setelahnya: {formatRupiah(sisaModalDraft)}
              </Text>
            </View>

            {talanganBelumList.length > 0 ? (
              <>
                <Text style={styles.label}>Lunasi Talangan dari Kas Panen (opsional)</Text>
                {talanganBelumList.map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    style={[
                      styles.chip,
                      selectedTalanganId === t.id && styles.chipActive,
                      { marginBottom: 4 },
                    ]}
                    onPress={() =>
                      setSelectedTalanganId((prev) => (prev === t.id ? null : t.id))
                    }
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selectedTalanganId === t.id && styles.chipTextActive,
                      ]}
                    >
                      {selectedTalanganId === t.id ? "✓ " : ""}
                      {t.pemberi}: {formatRupiah(Number(t.jumlah))} ({t.tujuan})
                    </Text>
                  </TouchableOpacity>
                ))}
              </>
            ) : null}
            <TouchableOpacity
              style={[styles.chip, ditunda && styles.chipActive, { marginTop: 8 }]}
              onPress={() => setDitunda((v) => !v)}
            >
              <Text style={[styles.chipText, ditunda && styles.chipTextActive]}>
                {ditunda ? "Pengembalian modal DITUNDA" : "Pengembalian modal normal"}
              </Text>
            </TouchableOpacity>
            {ditunda ? (
              <>
                <TextInput
                  style={[styles.input, { marginTop: 6 }]}
                  value={alasanTunda}
                  onChangeText={setAlasanTunda}
                  placeholder="Alasan penundaan (wajib)"
                />
                <TextInput
                  style={[styles.input, { marginTop: 6 }]}
                  value={buktiTunda}
                  onChangeText={setBuktiTunda}
                  placeholder="ID pesan Telegram bukti penundaan (wajib)"
                />
              </>
            ) : null}
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowRekap(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanRekap}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Keluar Cadangan */}
      <Modal visible={showKeluar} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.card}>
        <Text style={styles.label}>Akumulasi Modal Keluar & HPP</Text>
        <Text style={styles.value}>{formatRupiah(totalModalKeluar)}</Text>
        <Text style={styles.muted}>
          {hppPerTanaman !== null
            ? `Estimasi HPP per tanaman: ${formatRupiah(hppPerTanaman)}`
            : "HPP per tanaman: isi jumlah tanaman di data siklus"}
        </Text>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={styles.sectionTitle}>Catat Keluar Cadangan</Text>
              <TouchableOpacity onPress={() => setInfoModal("cadangan")}>
                <Text style={{ color: "#1B5E20", fontWeight: "700", fontSize: 13 }}>(i) Panduan</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.label}>Saldo saat ini: {formatRupiah(saldoCadangan)}</Text>
            <Text style={styles.label}>Jumlah pengeluaran (Rp)</Text>
            <TextInput
              style={styles.input}
              value={keluarStr}
              onChangeText={(t) => setKeluarStr(formatInputRibuan(t))}
              placeholder="Contoh: 300.000"
              keyboardType="numeric"
            />
            <Text style={styles.label}>Keterangan</Text>
            <TextInput
              style={styles.input}
              value={keluarKet}
              onChangeText={setKeluarKet}
              placeholder="Untuk pupuk / obat / upah"
            />
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowKeluar(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanKeluarCadangan}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* Modal Info Panduan Periode & Cadangan */}
      <Modal visible={infoModal !== null} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>
              {infoModal === "periode"
                ? "Panduan Rekap Periode"
                : "Panduan Keluar Cadangan"}
            </Text>
            {infoModal === "periode" ? (
              <View style={{ gap: 8, marginTop: 8 }}>
                <Text style={styles.muted}>
                  • <Text style={{ fontWeight: "700" }}>Tujuan:</Text> Menggabungkan hasil bersih beberapa petikan dalam satu periode untuk dibagikan sesuai urutan MoU.
                </Text>
                <Text style={styles.muted}>
                  • <Text style={{ fontWeight: "700" }}>Cara Input:</Text> Tekan "Buat Rekap Periode", pilih tanggal selesai periode, lalu periksa hasil hitungan otomatis sebelum disimpan/dikunci.
                </Text>
                <Text style={styles.muted}>
                  • <Text style={{ fontWeight: "700" }}>Output Jelas:</Text> Sistem otomatis membagi hasil ke: (1) Isi ulang dana cadangan hingga batas, (2) Pengembalian modal investor, dan (3) Laba bersih 40% Pengelola : 60% Investor.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 8, marginTop: 8 }}>
                <Text style={styles.muted}>
                  • <Text style={{ fontWeight: "700" }}>Tujuan:</Text> Mencatat pengeluaran operasional/darurat yang diambil dari dana cadangan (bukan kas harian).
                </Text>
                <Text style={styles.muted}>
                  • <Text style={{ fontWeight: "700" }}>Cara Input:</Text> Isi jumlah rupiah dan keterangan keperluan, lalu simpan.
                </Text>
                <Text style={styles.muted}>
                  • <Text style={{ fontWeight: "700" }}>Output:</Text> Saldo cadangan langsung berkurang dan tercatat di riwayat mutasi. Pada Rekap Periode berikutnya, cadangan akan diisi ulang otomatis hingga batasnya.
                </Text>
              </View>
            )}
            <TouchableOpacity
              style={[styles.primaryBtn, { marginTop: 14 }]}
              onPress={() => setInfoModal(null)}
            >
              <Text style={styles.primaryBtnText}>Mengerti</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  center: { padding: 32, alignItems: "center", gap: 8 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1B5E20", marginTop: 4 },
  label: { fontSize: 14, color: "#616161", marginBottom: 4, marginTop: 6 },
  valueBig: { fontSize: 24, fontWeight: "700", color: "#212121" },
  value: { fontSize: 18, fontWeight: "600", color: "#212121" },
  muted: { fontSize: 14, color: "#757575", marginTop: 4 },
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 8 },
  flexBtn: { flex: 1 },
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
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    backgroundColor: "#FFFFFF",
  },
  chipActive: { backgroundColor: "#E65100", borderColor: "#E65100" },
  chipText: { fontSize: 14, color: "#424242", fontWeight: "600" },
  chipTextActive: { color: "#FFFFFF" },
  subBox: {
    backgroundColor: "#F1F8E9",
    borderRadius: 10,
    padding: 10,
    gap: 2,
  },
});
