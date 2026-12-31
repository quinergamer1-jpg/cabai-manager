import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  BASIS_PERSEN,
  DEFAULT_PEMBAGIAN_PEMILIK_BPS,
  DEFAULT_PEMBAGIAN_PENGELOLA_BPS,
  hitungAlokasiStokAkhir,
  hitungNilaiStokAkhir,
  hitungKeluarCadangan,
  hitungSisaHakModal,
  hitungAlokasiLaba,
  bagiRupiahProporsional,
} from "@cabai/core";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { cetakLaporanTutupSiklus } from "../lib/cetak";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId, makeUuid } from "../lib/utils";
import { TtdMultiModal, renderBlokTtdHtml } from "../components/TtdMultiModal";
import { muatLokasiCadangan } from "../lib/cadangan";

interface RingkasanTutup {
  siklusId: string;
  siklusNama: string;
  kebutuhanModal: number;
  piutangBelumLunas: number;
  absensiBelumLunas: number;
  saldoCadangan: number;
  totalLabaPeriode: number;
  sisaModalSebelum: number;
  totalModal: number;
  totalBeli: number;
  totalKeluar: number;
  totalOmzet: number;
  asetNilai: number;
  batasStatusDana: string;
  totalModalKembaliPeriode: number;
  rincianBeli: Array<{ tanggal: string; supplier: string | null; total: number }>;
  rincianKeluar: Array<{ tanggal: string; kategori: string; barang_jasa: string; total: number }>;
  rincianPetik: Array<{ tanggal: string; kg: number; omzet: number }>;
  rincianSetoran: Array<{ tanggal: string; investor: string; jumlah: number }>;
  rincianUpah: Array<{ nama: string; upah: number; terbayar: number; sisa: number }>;
  piutangList: Array<{ pembeli: string; jumlah: number; jatuh_tempo: string | null }>;
  talanganList: Array<{ pemberi: string; jumlah: number; tujuan: string }>;
  investorList: Array<{ id: string; nama: string; setoran: number }>;
}

export default function TutupSiklusScreen({ onBack, siklusId: siklusIdProp }: { onBack: () => void; siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [langkah, setLangkah] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [keputusanStok, setKeputusanStok] = useState<"bagi_hasil" | "jual_pengelola" | "pakai_berikut">("bagi_hasil");
  const [estimasiStokStr, setEstimasiStokStr] = useState("");
  const [hargaJualStr, setHargaJualStr] = useState("");
  const [keputusanPiutang, setKeputusanPiutang] = useState<"selesaikan" | "tetap_piutang">("selesaikan");
  const [keputusanUpah, setKeputusanUpah] = useState<"bayar_kas" | "tetap_utang">("bayar_kas");
  const [keputusanTalangan, setKeputusanTalangan] = useState<"lunasi" | "tetap_utang">("lunasi");
  const [modePembagian, setModePembagian] = useState<"tiap_panen" | "akhir_siklus">("akhir_siklus");
  const [ttdInvestor, setTtdInvestor] = useState<null | {
    nama: string;
    setoran: number;
    porsiPct: number;
    hakLaba: number;
  }>(null);
  const [data, setData] = useState<RingkasanTutup | null>(null);

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      let s: { id: string; nama: string; kebutuhan_modal: number; aset_nilai: number; batas_status_dana: string } | null = null;
      if (siklusIdProp) {
        const { data: siklusList } = await supabase
          .from("siklus")
          .select("id, nama, kebutuhan_modal, aset_nilai, batas_status_dana")
          .eq("id", siklusIdProp)
          .is("ditutup_at", null)
          .limit(1);
        s = siklusList?.[0] ?? null;
      }
      if (!s) {
        const { data: siklusList } = await supabase
          .from("siklus")
          .select("id, nama, kebutuhan_modal, aset_nilai, batas_status_dana")
          .is("ditutup_at", null)
          .order("created_at", { ascending: false })
          .limit(1);
        s = siklusList?.[0] ?? null;
      }

      if (!s) {
        setData(null);
        return;
      }

      const [{ data: piu }, { data: pekerjas }, { data: cad }, { data: per }, { data: beli }, { data: keluar }, { data: petik }, { data: setoran }, { data: inv }, { data: tal }] = await Promise.all([
        supabase
          .from("penjualan_piutang")
          .select("pembeli, jumlah, jatuh_tempo, petikan!inner(siklus_id)")
          .eq("petikan.siklus_id", s.id)
          .eq("status", "belum"),
        supabase.from("pekerja").select("id, nama").is("deleted_at", null),
        supabase
          .from("cadangan_mutasi")
          .select("saldo_sesudah")
          .eq("siklus_id", s.id)
          .order("created_at", { ascending: false })
          .limit(1),
        supabase
          .from("periode")
          .select("laba_periode, sisa_modal, pengembalian_modal")
          .eq("siklus_id", s.id)
          .order("nomor", { ascending: false }),
        supabase.from("pembelian").select("tanggal, supplier, total").eq("siklus_id", s.id).order("tanggal"),
        supabase.from("pengeluaran").select("tanggal, kategori, barang_jasa, total").eq("siklus_id", s.id).order("tanggal"),
        supabase.from("petikan").select("tanggal, kg, omzet").eq("siklus_id", s.id).order("tanggal"),
        supabase.from("setoran").select("tanggal, jumlah, investor_id, investor!inner(siklus_id)").eq("investor.siklus_id", s.id).order("tanggal"),
        supabase.from("investor").select("id, nama").eq("siklus_id", s.id),
        supabase
          .from("talangan")
          .select("pemberi, jumlah, tujuan")
          .eq("siklus_id", s.id)
          .eq("status", "belum_lunas"),
      ]);

      let absBelum = 0;
      let absRows: { pekerja_id: string; upah: number | null; terbayar: number | null; status_bayar: string | null }[] = [];
      {
        const { data: abs } = await supabase
          .from("absensi")
          .select("id, pekerja_id, upah, terbayar, status_bayar")
          .eq("siklus_id", s.id);
        absRows = abs ?? [];
        absBelum = absRows.filter((a) => a.status_bayar === "belum" && Number(a.upah ?? 0) - Number(a.terbayar ?? 0) > 0).length;
      }

      const invNama = new Map((inv ?? []).map((i) => [i.id, i.nama]));
      const upahPerPekerja = new Map<string, { upah: number; terbayar: number }>();
      for (const a of absRows) {
        const cur = upahPerPekerja.get(a.pekerja_id) ?? { upah: 0, terbayar: 0 };
        cur.upah += Number(a.upah ?? 0);
        cur.terbayar += Number(a.terbayar ?? 0);
        upahPerPekerja.set(a.pekerja_id, cur);
      }
      const rincianUpah = (pekerjas ?? []).map((p) => {
        const u = upahPerPekerja.get(p.id) ?? { upah: 0, terbayar: 0 };
        return { nama: p.nama ?? "Pekerja", upah: u.upah, terbayar: u.terbayar, sisa: u.upah - u.terbayar };
      });

      const totalLabaPeriode = (per ?? []).reduce((a, r) => a + Number(r.laba_periode), 0);
      const totalModalKembaliPeriode = (per ?? []).reduce((a, r) => a + Number(r.pengembalian_modal ?? 0), 0);
      const modalAktual = Number(s.aset_nilai ?? 0) + (setoran ?? []).reduce((a, r) => a + Number(r.jumlah), 0);
      const sisaModalSebelum = hitungSisaHakModal(modalAktual, totalModalKembaliPeriode);

      setData({
        siklusId: s.id,
        siklusNama: s.nama,
        kebutuhanModal: Number(s.kebutuhan_modal),
        piutangBelumLunas: (piu ?? []).length,
        absensiBelumLunas: absBelum,
        saldoCadangan: Number(cad?.[0]?.saldo_sesudah ?? 0),
        totalLabaPeriode,
        sisaModalSebelum,
        totalModal: (setoran ?? []).reduce((a, r) => a + Number(r.jumlah), 0),
        totalBeli: (beli ?? []).reduce((a, r) => a + Number(r.total), 0),
        totalKeluar: (keluar ?? []).reduce((a, r) => a + Number(r.total), 0),
        totalOmzet: (petik ?? []).reduce((a, r) => a + Number(r.omzet ?? 0), 0),
        asetNilai: Number(s.aset_nilai ?? 0),
        batasStatusDana: s.batas_status_dana,
        totalModalKembaliPeriode,
        rincianBeli: (beli ?? []).map((b) => ({ tanggal: b.tanggal, supplier: b.supplier, total: Number(b.total) })),
        rincianKeluar: (keluar ?? []).map((k) => ({ tanggal: k.tanggal, kategori: k.kategori, barang_jasa: k.barang_jasa, total: Number(k.total) })),
        rincianPetik: (petik ?? []).map((p) => ({ tanggal: p.tanggal, kg: Number(p.kg), omzet: Number(p.omzet ?? 0) })),
        rincianSetoran: (setoran ?? []).map((st) => ({
          tanggal: st.tanggal,
          investor: invNama.get(st.investor_id) ?? "Investor",
          jumlah: Number(st.jumlah),
        })),
        rincianUpah,
        piutangList: (piu ?? []).map((p) => ({
          pembeli: p.pembeli,
          jumlah: Number(p.jumlah),
          jatuh_tempo: p.jatuh_tempo,
        })),
        talanganList: (tal ?? []).map((t) => ({
          pemberi: t.pemberi,
          jumlah: Number(t.jumlah),
          tujuan: t.tujuan,
        })),
        investorList: (inv ?? []).map((i) => ({
          id: i.id,
          nama: i.nama ?? "Investor",
          setoran: (setoran ?? [])
            .filter((st) => st.investor_id === i.id)
            .reduce((a, st) => a + Number(st.jumlah), 0),
        })),
      });
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data tutup siklus."));
    } finally {
      setLoading(false);
    }
  }, [siklusIdProp]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  async function doKunci() {
    if (!data) return;
    setSaving(true);
    try {
      const { ringkasan } = await muatLokasiCadangan(data.siklusId);
      if (!ringkasan.lengkap || Object.values(ringkasan.perAkun).some((n) => n < 0)
        || ringkasan.saldo !== data.saldoCadangan) {
        throw new Error("Lengkapi dan cocokkan lokasi cadangan di Periode sebelum menutup siklus.");
      }
      const penggunaId = await getPenggunaId();
      // --- Hitung hasil final (sama dengan tampilan langkah 4-5) ---
      const estimasiStok = Number(estimasiStokStr.replace(/\D/g, "") || "0");
      const hargaJual = Number(hargaJualStr.replace(/\D/g, "") || "0");
      const nilaiStok =
        keputusanStok === "bagi_hasil"
          ? estimasiStok > 0
            ? hitungNilaiStokAkhir(estimasiStok)
            : 0
          : keputusanStok === "jual_pengelola"
            ? hargaJual
            : 0;
      const cadanganUntukModal = Math.min(data.saldoCadangan, data.sisaModalSebelum);
      const cadanganSisa = data.saldoCadangan - cadanganUntukModal;
      const sisaModalSetelahCadangan = data.sisaModalSebelum - cadanganUntukModal;
      const alokasiStok = hitungAlokasiStokAkhir(nilaiStok, sisaModalSetelahCadangan);
      const sisaModalAkhir = sisaModalSetelahCadangan - alokasiStok.untukModal;
      const labaBersih =
        sisaModalAkhir === 0
          ? data.totalLabaPeriode + cadanganSisa + alokasiStok.untukLaba
          : 0;
      const hakInvestorTotal = Math.round(
        (labaBersih * DEFAULT_PEMBAGIAN_PEMILIK_BPS) / BASIS_PERSEN,
      );
      const hakPengelolaTotal = labaBersih - hakInvestorTotal;
      const totalSetoran = data.investorList.reduce((a, i) => a + i.setoran, 0);
      const totalKg = data.rincianPetik.reduce((a, p) => a + p.kg, 0);

      // Bersihkan penutupan lama bila ada (retry setelah gagal di tengah)
      await supabase.from("penutupan").delete().eq("siklus_id", data.siklusId);

      // Simpan rekap penutupan DULU — kalau gagal (mis. migrasi belum jalan),
      // siklus belum dikunci sehingga bisa diulang.
      const { data: pen, error: errPen } = await supabase
        .from("penutupan")
        .insert({
          siklus_id: data.siklusId,
          oleh: penggunaId,
          total_modal: totalSetoran,
          total_beli: data.totalBeli,
          total_keluar: data.totalKeluar,
          total_omzet: data.totalOmzet,
          total_kg: totalKg,
          saldo_cadangan: data.saldoCadangan,
          cadangan_untuk_modal: cadanganUntukModal,
          cadangan_sisa: cadanganSisa,
          sisa_modal_sebelum: data.sisaModalSebelum,
          sisa_modal_akhir: sisaModalAkhir,
          stok_keputusan: keputusanStok,
          stok_estimasi: estimasiStok > 0 ? estimasiStok : null,
          stok_nilai: nilaiStok > 0 ? nilaiStok : null,
          stok_untuk_modal: alokasiStok.untukModal,
          stok_untuk_laba: alokasiStok.untukLaba,
          total_laba_periode: data.totalLabaPeriode,
          laba_bersih: labaBersih,
          hak_investor_total: hakInvestorTotal,
          hak_pengelola_total: hakPengelolaTotal,
          keputusan_piutang: keputusanPiutang,
          keputusan_upah: keputusanUpah,
          keputusan_talangan: keputusanTalangan,
        })
        .select("id")
        .single();
      if (errPen) throw errPen;

      // Porsi per investor (sama dengan logika link investor)
      const hariIni = new Date().toISOString().slice(0, 10);
      const sementara = hariIni < data.batasStatusDana;
      const modalDasar = sementara
        ? data.kebutuhanModal
        : data.asetNilai + totalSetoran;
      const modalKembaliTotal =
        data.totalModalKembaliPeriode + cadanganUntukModal + alokasiStok.untukModal;
      const bobotAktual = [data.asetNilai, ...data.investorList.map(i => i.setoran)];
      const alokasiLaba = hitungAlokasiLaba(labaBersih, bobotAktual);
      const alokasiModal = bagiRupiahProporsional(modalKembaliTotal, bobotAktual);
      if (data.asetNilai > 0) {
        const { error: errAset } = await supabase.from("penutupan_aset_pengelola").insert({
          penutupan_id: pen!.id,
          siklus_id: data.siklusId,
          modal_non_tunai: data.asetNilai,
          hak_modal: alokasiModal[0] ?? 0,
          bagian_laba: alokasiLaba.pemilik[0] ?? 0,
        });
        if (errAset) throw errAset;
      }
      const invIds = data.investorList.map((i) => i.id);
      // "Sudah diterima" = pembayaran RIEL (pembayaran_investor), bukan hak periode_bagian
      const { data: pbagi } = invIds.length
        ? await supabase
            .from("pembayaran_investor")
            .select("investor_id, jenis, jumlah")
            .in("investor_id", invIds)
            .is("deleted_at", null)
        : { data: [] };
      const porsiRows = data.investorList.map((inv, indeks) => {
        const setoran = inv.setoran;
        const porsiBps =
          modalDasar > 0 ? Math.round((setoran * 10000) / modalDasar) : 0;
        const labaPorsi = alokasiLaba.pemilik[indeks + 1];
        // Penyebut sama dengan rekap (modalAktual = aset + total setoran) agar
        // porsi aset tidak ikut terbagi ke investor.
        const modalDenom = Number(data.asetNilai ?? 0) + totalSetoran;
        const modalPorsi = alokasiModal[indeks + 1];
        const sudah = (pbagi ?? []).filter((r) => r.investor_id === inv.id);
        return {
          penutupan_id: pen!.id,
          investor_id: inv.id,
          investor_nama: inv.nama,
          setoran,
          porsi_bps: porsiBps,
          hak_anda: modalPorsi + labaPorsi,
          hak_modal: modalPorsi,
          hak_laba: labaPorsi,
          modal_kembali: sudah
            .filter((r) => r.jenis === "modal")
            .reduce((a, r) => a + Number(r.jumlah ?? 0), 0),
          bagian_laba: sudah
            .filter((r) => r.jenis === "laba")
            .reduce((a, r) => a + Number(r.jumlah ?? 0), 0),
        };
      });
      if (porsiRows.length > 0) {
        const { error: errPorsi } = await supabase.from("penutupan_porsi").insert(porsiRows);
        if (errPorsi) throw errPorsi;
      }

      // Cadangan resmi ditutup: seluruh saldo keluar dan dialokasikan ke modal & laba.
      // Idempotent — lewati bila mutasi penutupan sudah pernah tercatat.
      if (data.saldoCadangan > 0) {
        const { data: mutCad } = await supabase
          .from("cadangan_mutasi")
          .select("id")
          .eq("siklus_id", data.siklusId)
          .like("keterangan", "Penutupan siklus%");
        if (!(mutCad ?? []).length) {
          let sisa = data.saldoCadangan;
          const baris = Object.entries(ringkasan.perAkun).filter(([, n]) => n > 0).map(([akunId, jumlah]) => {
            sisa = hitungKeluarCadangan(jumlah, sisa).saldoSesudah;
            return {
              id: makeUuid(), siklus_id: data.siklusId, akun_id: akunId,
              tanggal: new Date().toISOString().slice(0, 10), jenis: "keluar",
              jumlah, saldo_sesudah: sisa,
              keterangan: "Penutupan siklus — cadangan dialokasikan ke modal & laba",
              created_by: penggunaId,
            };
          });
          const { error: errCad } = await supabase.from("cadangan_mutasi").insert(baris);
          if (errCad) throw errCad;
        }
      }

      const { error } = await supabase
        .from("siklus")
        .update({
          status: "ditutup",
          ditutup_at: new Date().toISOString(),
          ditutup_oleh: penggunaId,
          stok_akhir_keputusan: keputusanStok,
          stok_akhir_estimasi: estimasiStok > 0 ? estimasiStok : null,
          stok_akhir_nilai: nilaiStok > 0 ? nilaiStok : null,
          stok_akhir_harga_jual:
            keputusanStok === "jual_pengelola" && hargaJual > 0 ? hargaJual : null,
        })
        .eq("id", data.siklusId);
      if (error) throw error;
      try {
        await supabase.from("audit_log").insert({
          tabel: "siklus",
          record_id: data.siklusId,
          aksi: "tutup",
          sesudah: {
            stok_keputusan: keputusanStok,
            stok_estimasi: estimasiStok,
            stok_nilai: nilaiStok,
            stok_harga_jual: hargaJual,
            piutang_keputusan: keputusanPiutang,
            upah_keputusan: keputusanUpah,
            talangan_keputusan: keputusanTalangan,
          },
          oleh: penggunaId,
        });
      } catch {
        // Audit tidak boleh menggagalkan penutupan.
      }
      Alert.alert("Berhasil", "Siklus telah ditutup dan dikunci.");
      onBack();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menutup siklus."));
    } finally {
      setSaving(false);
    }
  }

  function kunciSiklus() {
    if (!data) return;
    const belumSelesai: string[] = [];
    if (keputusanPiutang === "tetap_piutang" && data.piutangBelumLunas > 0)
      belumSelesai.push(`${data.piutangBelumLunas} piutang`);
    if (keputusanUpah === "tetap_utang" && data.absensiBelumLunas > 0)
      belumSelesai.push("upah belum dibayar");
    if (keputusanTalangan === "tetap_utang" && data.talanganList.length > 0)
      belumSelesai.push(`${data.talanganList.length} talangan`);
    const peringatan =
      belumSelesai.length > 0
        ? `\n\nPERHATIAN: ${belumSelesai.join(", ")} akan tetap tercatat sebagai utang/piutang setelah siklus ditutup.`
        : "";
    const pesan =
      "Siklus akan ditutup dan dikunci permanen.\n\n" +
      "Setelah ini semua data siklus tidak bisa diubah — koreksi hanya bisa lewat entri baru.\n\n" +
      "Keputusan sisa stok: " +
      (keputusanStok === "pakai_berikut"
        ? "dipakai di siklus berikutnya (wajib ada kesepakatan tertulis)."
        : keputusanStok === "jual_pengelola"
          ? `dijual ke Pengelola seharga ${formatRupiah(nilaiStokFinal)} (negosiasi).`
          : `dihitung ${formatRupiah(nilaiStokFinal)} setelah susut 20% — masuk kas akhir, tutup modal dulu, sisanya dibagi 60/40.`) +
      peringatan;
    if (Platform.OS === "web" && typeof window !== "undefined") {
      if (window.confirm("Kunci Siklus?\n\n" + pesan)) void doKunci();
      return;
    }
    Alert.alert("Kunci Siklus?", pesan, [
      { text: "Batal", style: "cancel" },
      { text: "Kunci", style: "destructive", onPress: () => void doKunci() },
    ]);
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1B5E20" />
        <Text style={styles.muted}>Memuat data tutup siklus...</Text>
      </View>
    );
  }

  if (!data) {
    return (
      <View style={styles.stack}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
        </TouchableOpacity>
        <View style={styles.card}>
          <Text style={styles.value}>Tidak ada siklus aktif untuk ditutup.</Text>
        </View>
      </View>
    );
  }

  const estimasiStok = Number(estimasiStokStr.replace(/\D/g, "") || "0");
  const hargaJual = Number(hargaJualStr.replace(/\D/g, "") || "0");
  const nilaiSusutStok = estimasiStok > 0 ? hitungNilaiStokAkhir(estimasiStok) : 0;
  const nilaiStokFinal =
    keputusanStok === "bagi_hasil"
      ? nilaiSusutStok
      : keputusanStok === "jual_pengelola"
        ? hargaJual
        : 0;

  const cadanganUntukModal = Math.min(data.saldoCadangan, data.sisaModalSebelum);
  const cadanganSisa = data.saldoCadangan - cadanganUntukModal;
  const sisaModalSetelahCadangan = data.sisaModalSebelum - cadanganUntukModal;
  const alokasiStok = hitungAlokasiStokAkhir(nilaiStokFinal, sisaModalSetelahCadangan);
  const sisaModalAkhir = sisaModalSetelahCadangan - alokasiStok.untukModal;
  const labaBersih =
    sisaModalAkhir === 0 ? data.totalLabaPeriode + cadanganSisa + alokasiStok.untukLaba : 0;
  const bagianPengelola60 = Math.round(
    (labaBersih * DEFAULT_PEMBAGIAN_PENGELOLA_BPS) / BASIS_PERSEN,
  );
  const bagianPemilik40 = Math.round((labaBersih * DEFAULT_PEMBAGIAN_PEMILIK_BPS) / BASIS_PERSEN);

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Tutup Siklus · Langkah {langkah}/5</Text>
      <View style={styles.card}>
        <Text style={styles.muted}>Siklus Aktif</Text>
        <Text style={styles.value}>{data.siklusNama}</Text>
      </View>

      {langkah === 1 && (
        <View style={styles.card}>
          <Text style={styles.value}>1. Cek Kelengkapan Data</Text>
          <Text style={styles.muted}>
            Pastikan semua penjualan dan upah pekerja sudah dicatat. Yang masih "belum" berarti
            uangnya belum masuk kas — akan mengurangi kas akhir siklus. Untuk tiap kategori,
            pilih keputusan penanganannya.
          </Text>

          <Text style={[styles.label, { marginTop: 8 }]}>
            Piutang penjualan belum lunas ({data.piutangBelumLunas} · total{" "}
            {formatRupiah(data.piutangList.reduce((a, p) => a + p.jumlah, 0))})
          </Text>
          {data.piutangList.map((p, i) => (
            <Text key={i} style={styles.muted}>
              • {p.pembeli} — {formatRupiah(p.jumlah)}
              {p.jatuh_tempo ? ` (tempo ${p.jatuh_tempo})` : ""}
            </Text>
          ))}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
            <TouchableOpacity
              style={[styles.chip, keputusanPiutang === "selesaikan" && styles.chipActive]}
              onPress={() => setKeputusanPiutang("selesaikan")}
            >
              <Text style={[styles.chipText, keputusanPiutang === "selesaikan" && styles.chipTextActive]}>
                Selesaikan dulu (disarankan)
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chip, keputusanPiutang === "tetap_piutang" && styles.chipActive]}
              onPress={() => setKeputusanPiutang("tetap_piutang")}
            >
              <Text style={[styles.chipText, keputusanPiutang === "tetap_piutang" && styles.chipTextActive]}>
                Tetap piutang
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, { marginTop: 8 }]}>
            Upah pekerja belum dibayar ({data.absensiBelumLunas} catatan · sisa{" "}
            {formatRupiah(
              data.rincianUpah.reduce((a, u) => a + Math.max(0, u.upah - u.terbayar), 0),
            )}
            )
          </Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
            <TouchableOpacity
              style={[styles.chip, keputusanUpah === "bayar_kas" && styles.chipActive]}
              onPress={() => setKeputusanUpah("bayar_kas")}
            >
              <Text style={[styles.chipText, keputusanUpah === "bayar_kas" && styles.chipTextActive]}>
                Bayar dari kas akhir
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chip, keputusanUpah === "tetap_utang" && styles.chipActive]}
              onPress={() => setKeputusanUpah("tetap_utang")}
            >
              <Text style={[styles.chipText, keputusanUpah === "tetap_utang" && styles.chipTextActive]}>
                Tetap utang
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, { marginTop: 8 }]}>
            Talangan belum lunas ({data.talanganList.length} · total{" "}
            {formatRupiah(data.talanganList.reduce((a, t) => a + t.jumlah, 0))})
          </Text>
          {data.talanganList.map((t, i) => (
            <Text key={i} style={styles.muted}>
              • {t.pemberi} — {formatRupiah(t.jumlah)} ({t.tujuan})
            </Text>
          ))}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
            <TouchableOpacity
              style={[styles.chip, keputusanTalangan === "lunasi" && styles.chipActive]}
              onPress={() => setKeputusanTalangan("lunasi")}
            >
              <Text style={[styles.chipText, keputusanTalangan === "lunasi" && styles.chipTextActive]}>
                Lunasi dulu
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chip, keputusanTalangan === "tetap_utang" && styles.chipActive]}
              onPress={() => setKeputusanTalangan("tetap_utang")}
            >
              <Text style={[styles.chipText, keputusanTalangan === "tetap_utang" && styles.chipTextActive]}>
                Tetap utang
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {langkah === 2 && (
        <View style={styles.card}>
          <Text style={styles.value}>2. Sisa Pupuk, Obat & Aset</Text>
          <Text style={styles.muted}>
            Hanya untuk stok/aset yang tersisa di akhir siklus — pembelian rutin di tengah siklus
            tidak termasuk. Nilai estimasi disusutkan 20% (dihitung 80%), lalu masuk kas akhir:
            dipakai menutup modal investor dulu, sisanya baru dibagi 60/40.
          </Text>
          <Text style={styles.label}>Estimasi nilai sisa stok/aset (Rp)</Text>
          <TextInput
            style={styles.input}
            value={estimasiStokStr}
            onChangeText={(t) => setEstimasiStokStr(formatInputRibuan(t))}
            placeholder="Contoh: 1.000.000"
            keyboardType="numeric"
          />
          {estimasiStok > 0 ? (
            <Text style={styles.muted}>
              Nilai setelah susut 20%: <Text style={{ fontWeight: "700" }}>{formatRupiah(nilaiSusutStok)}</Text>
            </Text>
          ) : null}
          <TouchableOpacity
            style={[styles.chip, keputusanStok === "bagi_hasil" && styles.chipActive]}
            onPress={() => setKeputusanStok("bagi_hasil")}
          >
            <Text style={[styles.chipText, keputusanStok === "bagi_hasil" && styles.chipTextActive]}>
              Bagi hasil — nilai {formatRupiah(nilaiSusutStok)} masuk kas akhir (modal dulu, sisa 60/40)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.chip, keputusanStok === "jual_pengelola" && styles.chipActive]}
            onPress={() => setKeputusanStok("jual_pengelola")}
          >
            <Text style={[styles.chipText, keputusanStok === "jual_pengelola" && styles.chipTextActive]}>
              Jual ke Pengelola — harga negosiasi (bisa dipotong lagi)
            </Text>
          </TouchableOpacity>
          {keputusanStok === "jual_pengelola" ? (
            <View>
              <Text style={styles.label}>Harga jual ke Pengelola (Rp)</Text>
              <TextInput
                style={styles.input}
                value={hargaJualStr}
                onChangeText={(t) => setHargaJualStr(formatInputRibuan(t))}
                placeholder={`Maks ±${formatRupiah(Math.round(nilaiSusutStok * 0.7))} (diskon 30%)`}
                keyboardType="numeric"
              />
              <Text style={[styles.muted, { fontSize: 12 }]}>
                Hasil penjualan tetap masuk kas akhir → tutup modal dulu → sisa dibagi 60/40.
              </Text>
            </View>
          ) : null}
          <TouchableOpacity
            style={[styles.chip, keputusanStok === "pakai_berikut" && styles.chipActive]}
            onPress={() => setKeputusanStok("pakai_berikut")}
          >
            <Text style={[styles.chipText, keputusanStok === "pakai_berikut" && styles.chipTextActive]}>
              Pakai di siklus berikutnya (wajib kesepakatan tertulis)
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {langkah === 3 && (
        <View style={styles.card}>
          <Text style={styles.value}>3. Ringkasan Keuangan Siklus</Text>
          <Text style={styles.muted}>
            Saldo dana pemeliharaan (cadangan): {formatRupiah(data.saldoCadangan)}
          </Text>
          <Text style={styles.muted}>
            Akumulasi laba periode yang sudah ditutup: {formatRupiah(data.totalLabaPeriode)}
          </Text>
          <Text style={styles.muted}>
            Total setoran investor: {formatRupiah(data.totalModal)} · Total pembelian:{" "}
            {formatRupiah(data.totalBeli)} · Total pengeluaran: {formatRupiah(data.totalKeluar)} ·
            Omzet panen: {formatRupiah(data.totalOmzet)}
          </Text>
        </View>
      )}

      {langkah === 4 && (
        <View style={styles.card}>
          <Text style={styles.value}>4. Pengembalian Modal dari Cadangan</Text>
          <Text style={styles.muted}>
            Sesuai MoU: sisa dana pemeliharaan dipakai DULU untuk menutup modal yang belum
            kembali, sebelum uangnya dibagi sebagai laba.
          </Text>
          <Text style={styles.muted}>
            Sisa modal yang belum kembali (sebelum tutup): {formatRupiah(data.sisaModalSebelum)}
          </Text>
          <Text style={styles.muted}>
            Cadangan yang dipakai menutup modal:{" "}
            {formatRupiah(cadanganUntukModal)}
            {cadanganUntukModal < data.saldoCadangan
              ? ` (sisanya ${formatRupiah(cadanganSisa)} masuk hitungan laba)`
              : ""}
          </Text>
          {nilaiStokFinal > 0 ? (
            <>
              <Text style={styles.muted}>
                Nilai stok/aset ({keputusanStok === "jual_pengelola" ? "hasil jual" : "setelah susut"}):{" "}
                {formatRupiah(nilaiStokFinal)}
              </Text>
              <Text style={styles.muted}>
                • Menutup sisa modal: {formatRupiah(alokasiStok.untukModal)}
              </Text>
              <Text style={styles.muted}>
                • Masuk laba (bila modal sudah kembali): {formatRupiah(alokasiStok.untukLaba)}
              </Text>
            </>
          ) : null}
          <Text style={styles.muted}>
            Sisa modal yang masih belum tertutup:{" "}
            {formatRupiah(sisaModalAkhir)}
            {sisaModalAkhir > 0 ? " — laba belum bisa dibagi" : " — modal sudah kembali penuh"}
          </Text>
        </View>
      )}

      {langkah === 5 && (
        <View style={styles.card}>
          <Text style={styles.value}>5. Laba Bersih & Pembagian (MoU 6 ayat 4)</Text>
          <Text style={styles.muted}>
            Laba bersih hanya ada bila modal sudah kembali penuh. Sesuai MoU: 40% untuk
            investor/pemilik modal, 60% untuk Pengelola.
          </Text>
          <Text style={styles.muted}>Laba bersih dibagi: {formatRupiah(labaBersih)}</Text>
          <Text style={styles.muted}>Bagian Investor (40%): {formatRupiah(bagianPemilik40)}</Text>
          <Text style={styles.muted}>Bagian Pengelola (60%): {formatRupiah(bagianPengelola60)}</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            {(
              [
                { key: "akhir_siklus", label: "Akumulasi Akhir Siklus" },
                { key: "tiap_panen", label: "Bagi Tiap Panen" },
              ] as const
            ).map((m) => (
              <TouchableOpacity
                key={m.key}
                style={[styles.chip, modePembagian === m.key && styles.chipActive, { flex: 1, alignItems: "center" }]}
                onPress={() => setModePembagian(m.key)}
              >
                <Text style={[styles.chipText, modePembagian === m.key && styles.chipTextActive]}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {data.investorList.length > 0 && (
            <View style={{ marginTop: 10, gap: 6 }}>
              <Text style={styles.label}>Rincian & Kuitansi per Investor</Text>
              {data.investorList.map((inv) => {
                const totalSetoranInv = data.investorList.reduce((a, b) => a + b.setoran, 0);
                // Porsi sama dengan hitungPorsiPihak: sementara -> kebutuhan_modal,
                // final -> aset + total setoran.
                const sementara =
                  new Date().toISOString().slice(0, 10) < data.batasStatusDana;
                const modalDasar = sementara
                  ? data.kebutuhanModal
                  : data.asetNilai + totalSetoranInv;
                const porsiBps =
                  modalDasar > 0 ? Math.round((inv.setoran * 10000) / modalDasar) : 0;
                const porsiPct = porsiBps / 100;
                const hakLaba = Math.round((bagianPemilik40 * porsiBps) / 10000);
                return (
                  <View
                    key={inv.id}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: "#E0E0E0",
                      backgroundColor: "#F9FAFB",
                    }}
                  >
                    <Text style={{ fontWeight: "700", color: "#1B4332" }}>
                      {inv.nama} ({porsiPct}%)
                    </Text>
                    <Text style={styles.muted}>
                      Modal disetor: {formatRupiah(inv.setoran)} · Hak laba (40%): {formatRupiah(hakLaba)}
                    </Text>
                    <TouchableOpacity
                      style={[styles.cancelBtn, { marginTop: 6, minHeight: 36 }]}
                      onPress={() =>
                        setTtdInvestor({
                          nama: inv.nama,
                          setoran: inv.setoran,
                          porsiPct,
                          hakLaba,
                        })
                      }
                    >
                      <Text style={[styles.cancelBtnText, { fontSize: 13 }]}>
                        TTD & Cetak Kuitansi
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
          <TouchableOpacity
            style={[styles.cancelBtn, { marginTop: 8 }]}
            onPress={() =>
              cetakLaporanTutupSiklus({
                siklusNama: data.siklusNama,
                tanggalTutup: new Date().toISOString().slice(0, 10),
                totalModal: data.totalModal,
                totalBeli: data.totalBeli,
                totalKeluar: data.totalKeluar,
                totalOmzet: data.totalOmzet,
                saldoCadangan: data.saldoCadangan,
                cadanganUntukModal,
                cadanganSisa,
                labaBersih,
                hakPengelola: bagianPengelola60,
                hakInvestor: bagianPemilik40,
                rincianBeli: data.rincianBeli,
                rincianKeluar: data.rincianKeluar,
                rincianPetik: data.rincianPetik,
                rincianSetoran: data.rincianSetoran,
                rincianUpah: data.rincianUpah,
                recordId: data.siklusId,
              })
            }
          >
            <Text style={styles.cancelBtnText}>Cetak / Simpan PDF Laporan Akhir</Text>
          </TouchableOpacity>
          {Platform.OS === "web" && (
            <TouchableOpacity
              style={[styles.cancelBtn, { marginTop: 8, borderColor: "#1565C0", borderWidth: 1 }]}
              onPress={async () => {
                const [{ data: appRows }, { data: petakRows }] = await Promise.all([
                  supabase
                    .from("aplikasi")
                    .select("tanggal, jenis, jumlah_habis, cuaca, catatan, produk:produk_id(nama, satuan_default)")
                    .eq("siklus_id", data.siklusId)
                    .is("deleted_at", null)
                    .order("tanggal", { ascending: true }),
                  supabase
                    .from("petak")
                    .select("nama, luas_m2, jumlah_tanaman, lokasi_maps")
                    .eq("siklus_id", data.siklusId)
                    .is("deleted_at", null),
                ]);
                const totalTanaman = (petakRows ?? []).reduce(
                  (a, p: any) => a + Number(p.jumlah_tanaman ?? 0),
                  0,
                );
                const totalBiayaAktual = data.totalBeli + data.totalKeluar;
                const hppPerTanaman = totalTanaman > 0 ? Math.round(totalBiayaAktual / totalTanaman) : null;
                const payload = {
                  siklus: data.siklusNama,
                  kebutuhanModal: data.kebutuhanModal,
                  totalModal: data.totalModal,
                  totalBeli: data.totalBeli,
                  totalKeluar: data.totalKeluar,
                  totalOmzet: data.totalOmzet,
                  saldoCadangan: data.saldoCadangan,
                  cadanganUntukModal,
                  cadanganSisa,
                  labaBersih,
                  hakPengelola: bagianPengelola60,
                  hakInvestor: bagianPemilik40,
                  totalTanaman,
                  hppPerTanaman,
                  petak: petakRows ?? [],
                  rincianBeli: data.rincianBeli,
                  rincianKeluar: data.rincianKeluar,
                  rincianAplikasi: (appRows ?? []).map((r: any) => ({
                    tanggal: r.tanggal,
                    jenis: r.jenis,
                    produk: r.produk?.nama ?? "-",
                    jumlah_habis: Number(r.jumlah_habis ?? 0),
                    satuan: r.produk?.satuan_default ?? "",
                    cuaca: r.cuaca ?? null,
                    catatan: r.catatan ?? null,
                  })),
                  rincianPetik: data.rincianPetik,
                  rincianSetoran: data.rincianSetoran,
                  rincianUpah: data.rincianUpah,
                };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `analisa-siklus-${data.siklusNama.toLowerCase().replace(/\s+/g, "-")}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              <Text style={[styles.cancelBtnText, { color: "#1565C0" }]}>
                Ekspor Data Analisa (JSON untuk LLM)
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <View style={styles.rowBtns}>
        {langkah > 1 && (
          <TouchableOpacity
            style={[styles.cancelBtn, styles.flexBtn]}
            onPress={() => setLangkah((l) => (l - 1) as 1 | 2 | 3 | 4 | 5)}
          >
            <Text style={styles.cancelBtnText}>Sebelumnya</Text>
          </TouchableOpacity>
        )}
        {langkah < 5 ? (
          <TouchableOpacity
            style={[styles.primaryBtn, styles.flexBtn]}
            onPress={() => setLangkah((l) => (l + 1) as 1 | 2 | 3 | 4 | 5)}
          >
            <Text style={styles.primaryBtnText}>Lanjut</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.primaryBtn, styles.flexBtn, { backgroundColor: "#C62828" }]}
            onPress={kunciSiklus}
            disabled={saving}
          >
            <Text style={styles.primaryBtnText}>
              {saving ? "Mengunci..." : "Kunci Siklus"}
            </Text>
          </TouchableOpacity>
        )}
      </View>
      <TtdMultiModal
        visible={ttdInvestor !== null}
        judul="Kuitansi Pengembalian Modal & Bagi Hasil"
        ringkasan={
          ttdInvestor
            ? [
                `Siklus: ${data.siklusNama}`,
                `Investor: ${ttdInvestor.nama} (${ttdInvestor.porsiPct}%)`,
                `Modal Disetor: ${formatRupiah(ttdInvestor.setoran)}`,
                `Hak Laba (40%): ${formatRupiah(ttdInvestor.hakLaba)}`,
                `Mode Pembagian: ${modePembagian === "tiap_panen" ? "Bagi Tiap Panen" : "Akumulasi Akhir Siklus"}`,
              ]
            : []
        }
        pihakList={[
          { peran: "Pengelola", nama: "Pengelola" },
          { peran: "Investor", nama: ttdInvestor?.nama ?? "Investor" },
        ]}
        onClose={() => setTtdInvestor(null)}
        onCetak={(hasilTtd) => {
          if (ttdInvestor && typeof window !== "undefined") {
            const win = window.open("", "_blank");
            if (win) {
              win.document.write(
                `<html><head><title>Kuitansi Investor - ${ttdInvestor.nama}</title><style>body{font-family:sans-serif;padding:24px;line-height:1.6}h2{color:#1B5E20}</style></head><body>` +
                  `<h2>KUITANSI PENGEMBALIAN MODAL & BAGI HASIL</h2>` +
                  `<p><b>Siklus:</b> ${data.siklusNama}</p>` +
                  `<p><b>Investor:</b> ${ttdInvestor.nama} (${ttdInvestor.porsiPct}%)</p>` +
                  `<p><b>Modal Disetor:</b> ${formatRupiah(ttdInvestor.setoran)}</p>` +
                  `<p><b>Hak Laba Bersih (40%):</b> ${formatRupiah(ttdInvestor.hakLaba)}</p>` +
                  `<p><b>Mode Pembagian:</b> ${modePembagian === "tiap_panen" ? "Bagi Tiap Panen" : "Akumulasi Akhir Siklus"}</p>` +
                  renderBlokTtdHtml(hasilTtd) +
                  `<script>window.print();</script></body></html>`,
              );
              win.document.close();
            }
          }
          setTtdInvestor(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  center: { padding: 32, alignItems: "center", gap: 8 },
  backBtn: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "#E8F5E9",
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: "#1B5E20" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    gap: 8,
  },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1B5E20" },
  value: { fontSize: 18, fontWeight: "600", color: "#212121" },
  muted: { fontSize: 14, color: "#616161" },
  rowBtns: { flexDirection: "row", gap: 10 },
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
  cancelBtn: {
    minHeight: 48,
    backgroundColor: "#EEEEEE",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  cancelBtnText: { color: "#424242", fontSize: 16, fontWeight: "600" },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    backgroundColor: "#FFFFFF",
  },
  chipActive: { backgroundColor: "#2E7D32", borderColor: "#2E7D32" },
  chipText: { fontSize: 14, color: "#424242" },
  chipTextActive: { color: "#FFFFFF", fontWeight: "700" },
  label: { fontSize: 14, color: "#616161", fontWeight: "600" },
  input: {
    borderWidth: 1,
    borderColor: "#BDBDBD",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    backgroundColor: "#FFFFFF",
  },
});
