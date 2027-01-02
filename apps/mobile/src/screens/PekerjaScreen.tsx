import React, { useCallback, useEffect, useState } from "react";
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
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { formatTanggalNota } from "../lib/tanggalNota";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { getErrMsg, getPenggunaId, getPenggunaNama, makeUuid, todayIso, waLink } from "../lib/utils";
import { useModalTtd, type PihakTtd } from "../components/TtdMultiModal";
import { konfirmasiSimpan } from "../lib/konfirmasi";
import { cetakLaporanPekerja } from "../lib/cetak";
import { hitungSemuaSaldoAkun, validasiSaldoAkun, type SaldoAkun } from "../lib/akun";
import { salinTautan } from "../lib/salinTautan";
import RincianSaldoSiklus from "../components/RincianSaldoSiklus";

const PILIHAN_UPAH = [30_000, 40_000, 50_000, 55_000] as const;

interface PekerjaRow {
  id: string;
  nama: string | null;
  status: "harian" | "borongan";
  upah_default: number;
  no_hp: string | null;
}

interface AbsensiRow {
  id: string;
  pekerja_id: string;
  tanggal: string;
  kegiatan: string | null;
  jumlah_hari: number;
  upah: number;
  terbayar?: number;
  status_bayar: "belum" | "lunas";
  slip_pembayaran_id?: string | null;
  terkunci?: boolean;
  dibatalkan_at?: string | null;
  alasan_koreksi?: string | null;
  koreksi_untuk_id?: string | null;
  upah_asal?: number | null;
}

export default function PekerjaScreen({ onBack, siklusId: siklusIdProp }: { onBack: () => void; siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [siklusId, setSiklusId] = useState<string | null>(null);
  const [siklusNama, setSiklusNama] = useState("");

  // Blok TTD bersama untuk dokumen cetak
  const { mintaTtd, modalTtd } = useModalTtd();
  const [pengelolaNama, setPengelolaNama] = useState("");
  useEffect(() => {
    void getPenggunaNama().then((n) => {
      if (n) setPengelolaNama(n);
    });
  }, []);
  const pihakPekerjaPengelola: PihakTtd[] = [
    { peran: "Pekerja" },
    { peran: "Pengelola", nama: pengelolaNama || undefined },
  ];
  const cetakTtd = (judul: string, pihak: PihakTtd[], params: object, cetak: (p: any) => void) =>
    mintaTtd({
      judul,
      ringkasan: [`Siklus: ${siklusNama || "-"}`],
      pihak,
      jalankan: (ttd) => cetak({ ...params, ttd }),
    });

  // Modal laporan pekerja (PDF)
  const [showLaporanModal, setShowLaporanModal] = useState(false);
  const [lapPekerjaId, setLapPekerjaId] = useState<string>("semua");
  const [lapRentang, setLapRentang] = useState<"minggu" | "bulan" | "siklus">("bulan");
  const [pekerjaList, setPekerjaList] = useState<PekerjaRow[]>([]);
  const [absensiList, setAbsensiList] = useState<AbsensiRow[]>([]);

  // Modal tambah pekerja
  const [showPekerjaModal, setShowPekerjaModal] = useState(false);
  const [namaPekerja, setNamaPekerja] = useState("");
  const [hpPekerja, setHpPekerja] = useState("");
  const [upahDefaultStr, setUpahDefaultStr] = useState("55.000");

  // Filter riwayat absensi
  const [filterRiwayat, setFilterRiwayat] = useState<"hari" | "minggu" | "bulan" | "siklus">("minggu");

  // Modal edit pekerja
  const [editPekerjaTarget, setEditPekerjaTarget] = useState<PekerjaRow | null>(null);
  const [editNama, setEditNama] = useState("");
  const [editStatus, setEditStatus] = useState<"harian" | "borongan">("harian");
  const [editUpahStr, setEditUpahStr] = useState("");
  const [editHp, setEditHp] = useState("");

  // Modal detail pekerja
  const [detailPekerjaTarget, setDetailPekerjaTarget] = useState<PekerjaRow | null>(null);
  const [detailPekerjaAbsensi, setDetailPekerjaAbsensi] = useState<AbsensiRow[]>([]);

  // Modal gabungkan duplikat (master global sejak migrasi 0037)
  const [showGabungModal, setShowGabungModal] = useState(false);
  const [gabungSrc, setGabungSrc] = useState("");
  const [gabungDst, setGabungDst] = useState("");
  const [gabungSaving, setGabungSaving] = useState(false);

  // Koreksi upah per baris absensi
  const [editAbsTarget, setEditAbsTarget] = useState<AbsensiRow | null>(null);
  const [editAbsTglStr, setEditAbsTglStr] = useState("");
  const [editAbsUpahStr, setEditAbsUpahStr] = useState("");
  const [editAbsHariStr, setEditAbsHariStr] = useState("");
  const [editAbsKegiatan, setEditAbsKegiatan] = useState("");
  const [editAbsAlasan, setEditAbsAlasan] = useState("");

  // Absensi massal mingguan
  const [showAbsensiModal, setShowAbsensiModal] = useState(false);
  const [absTglMinggu, setAbsTglMinggu] = useState("");
  const [absHariPilih, setAbsHariPilih] = useState<number[]>([]);
  const [absPekerjaIds, setAbsPekerjaIds] = useState<string[]>([]);
  const [absUpahMap, setAbsUpahMap] = useState<Record<string, string>>({});
  const [absMetode, setAbsMetode] = useState<"hutang" | "tunai" | "transfer" | "cadangan">("hutang");
  const [absAkunId, setAbsAkunId] = useState("");
  const [akunList, setAkunList] = useState<SaldoAkun[]>([]);
  const [absKegiatan, setAbsKegiatan] = useState("Absensi mingguan");
  const [absSaving, setAbsSaving] = useState(false);

  // Rekap upah belum dibayar (persiapan pembayaran mingguan)
  const [showRekapModal, setShowRekapModal] = useState(false);
  const [rekapLoading, setRekapLoading] = useState(false);
  const [rekapRows, setRekapRows] = useState<
    Array<{
      pekerjaId: string;
      nama: string;
      items: Array<{
        id: string;
        tanggal: string;
        kegiatan: string | null;
        jumlah_hari: number;
        sisa: number;
      }>;
      totalSisa: number;
      totalHari: number;
      terlambat: boolean;
    }>
  >([]);

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      let aktifId = siklusIdProp ?? null;
      if (!aktifId) {
        const aktif = await fetchSiklusAktif<{ id: string; nama: string }>("id, nama");
        aktifId = aktif?.id ?? null;
        setSiklusNama(aktif?.nama ?? "");
      }
      setSiklusId(aktifId);
      setAkunList(await hitungSemuaSaldoAkun());

      // Pekerja = master global lintas siklus (migrasi 0037);
      // riwayat per siklus/lahan tetap di absensi.
      const { data: pekData, error: errP } = await supabase
        .from("pekerja")
        .select("id, nama, status, upah_default, no_hp")
        .is("deleted_at", null)
        .order("nama", { ascending: true });
      if (errP) throw errP;
      setPekerjaList(pekData ?? []);

      const ids = (pekData ?? []).map((p) => p.id);
      if (ids.length > 0) {
        const { data: absData, error: errA } = await supabase
          .from("v_absensi_aktif")
          .select("id, pekerja_id, tanggal, kegiatan, jumlah_hari, upah, terbayar, status_bayar, dibatalkan_at, alasan_koreksi, koreksi_untuk_id, upah_asal")
          .in("pekerja_id", ids)
          .order("tanggal", { ascending: false })
          .limit(50);
        if (errA) throw errA;
        setAbsensiList(absData ?? []);
      } else {
        setAbsensiList([]);
      }
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data pekerja."));
    } finally {
      setLoading(false);
    }
  }, [siklusIdProp]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  async function simpanPekerja() {
    const upahDefault = Number(upahDefaultStr.replace(/\D/g, "") || "55000");
    const namaAkhir = namaPekerja.trim() || `Pekerja ${pekerjaList.length + 1}`;
    konfirmasiSimpan(
      "Tambah Pekerja",
      `Nama: ${namaAkhir}\nUpah default: ${formatRupiah(upahDefault)}/hari${hpPekerja.trim() ? `\nNo. HP: ${hpPekerja.trim()}` : ""}`,
      async () => {
        setSaving(true);
        try {
      const { error } = await supabase.from("pekerja").insert({
        nama: namaPekerja.trim() || `Pekerja ${pekerjaList.length + 1}`,
        status: "harian",
        upah_default: upahDefault,
        no_hp: hpPekerja.trim() || null,
      });
      if (error) throw error;
          setNamaPekerja("");
          setHpPekerja("");
          setShowPekerjaModal(false);
          await muatData();
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal menambah pekerja."));
        } finally {
          setSaving(false);
        }
      },
    );
  }

  async function simpanEditPekerja() {
    if (!editPekerjaTarget) return;
    const upah = Number(editUpahStr.replace(/\D/g, "") || "55000");
    konfirmasiSimpan(
      "Simpan Perubahan Pekerja",
      `Nama: ${editNama.trim() || "-"}\nStatus: ${editStatus}\nUpah default: ${formatRupiah(upah)}/hari${editHp.trim() ? `\nNo. HP: ${editHp.trim()}` : ""}`,
      async () => {
        try {
      const { error } = await supabase
        .from("pekerja")
        .update({
          nama: editNama.trim() || null,
          status: editStatus,
          upah_default: upah,
          no_hp: editHp.trim() || null,
        })
        .eq("id", editPekerjaTarget.id);
      if (error) throw error;
        setEditPekerjaTarget(null);
        await muatData();
      } catch (e) {
        Alert.alert("Gagal", getErrMsg(e, "Gagal mengedit data pekerja."));
      }
      },
    );
  }

  async function buatLinkNotaPekerja(pekerja: PekerjaRow, aksi: "kirim" | "salin" = "kirim") {
    try {
      // Ambil slip terbaru yang belum TTD, fallback ke slip terakhir
      const { data: slips } = await supabase
        .from("slip_pembayaran")
        .select("token_akses, status_ttd, created_at")
        .eq("pekerja_id", pekerja.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(10);
      const daftar = slips ?? [];
      const slip = daftar.find((s) => s.status_ttd === "menunggu") ?? daftar[0];
      if (!slip) {
        Alert.alert(
          "Belum ada nota",
          "Belum ada slip pembayaran untuk pekerja ini. Buat dulu di menu Utang & Piutang.",
        );
        return;
      }
      const linkNota = `https://quinergamer1-jpg.github.io/cabai-manager/?nota=${slip.token_akses}`;
      if (aksi === "salin") {
        await salinTautan(linkNota);
        return;
      }
      const teks = `Halo ${pekerja.nama ?? "Bapak/Ibu"}, ini nota pembayaran upah Anda. Buka link, periksa rincian, lalu tanda tangani sebagai bukti sudah menerima uang: ${linkNota}`;
      const wa = waLink(pekerja.no_hp, teks);
      const tombol: { text: string; onPress?: () => void; style?: "cancel" }[] = [
        { text: "Batal", style: "cancel" },
        {
          text: "Telegram",
          onPress: () =>
            void Linking.openURL(
              `https://t.me/share/url?url=${encodeURIComponent(linkNota)}&text=${encodeURIComponent(teks)}`,
            ),
        },
      ];
      if (wa) {
        tombol.splice(1, 0, {
          text: "WhatsApp",
          onPress: () => void Linking.openURL(wa),
        });
      }
      Alert.alert("Kirim Link Nota", `Pilih cara mengirim ke ${pekerja.nama ?? "pekerja"}:`, tombol);
    } catch {
      Alert.alert("Gagal", "Tidak bisa membuka aplikasi pesan.");
    }
  }

  async function gabungPekerja() {
    if (!gabungSrc || !gabungDst || gabungSrc === gabungDst) {
      Alert.alert("Validasi", "Pilih pekerja sumber dan tujuan yang berbeda.");
      return;
    }
    const src = pekerjaList.find((p) => p.id === gabungSrc);
    const dst = pekerjaList.find((p) => p.id === gabungDst);
    if (!src || !dst) return;
    konfirmasiSimpan(
      "Gabungkan Pekerja",
      `Semua catatan "${src.nama ?? "Pekerja"}" dipindah ke "${dst.nama ?? "Pekerja"}", lalu data "${src.nama ?? "Pekerja"}" dinonaktifkan. Tindakan ini tercatat di audit log.`,
      async () => {
        setGabungSaving(true);
        try {
          const { data: riwayatAbsensi, error: errRiwayat } = await supabase
            .from("absensi")
            .select("id")
            .eq("pekerja_id", gabungSrc)
            .limit(1);
          if (errRiwayat) throw errRiwayat;
          if (riwayatAbsensi?.length) {
            Alert.alert("Pekerja punya riwayat", "Penggabungan pekerja yang sudah memiliki absensi diblokir supaya catatan kerja, slip pembayaran, dan riwayat koreksi tetap utuh. Nonaktifkan pekerja lama; riwayatnya tetap dapat dilihat.");
            return;
          }
          const { error: e1 } = await supabase
            .from("absensi")
            .update({ pekerja_id: gabungDst })
            .eq("pekerja_id", gabungSrc);
          if (e1) throw e1;
          const { error: e2 } = await supabase
            .from("aplikasi")
            .update({ pekerja_id: gabungDst })
            .eq("pekerja_id", gabungSrc);
          if (e2) throw e2;
          // aplikasi.pekerja_ids adalah uuid[] — tidak bisa di-join, update manual per baris
          const { data: apps } = await supabase
            .from("aplikasi")
            .select("id, pekerja_ids")
            .not("pekerja_ids", "is", null)
            .limit(5000);
          for (const a of apps ?? []) {
            const arr = (a.pekerja_ids as string[] | null) ?? [];
            if (arr.includes(gabungSrc)) {
              const next = [...new Set(arr.map((id) => (id === gabungSrc ? gabungDst : id)))];
              const { error: ea } = await supabase
                .from("aplikasi")
                .update({ pekerja_ids: next })
                .eq("id", a.id);
              if (ea) throw ea;
            }
          }
          const { error: e3 } = await supabase
            .from("slip_pembayaran")
            .update({ pekerja_id: gabungDst })
            .eq("pekerja_id", gabungSrc);
          if (e3) throw e3;
          const { error: e4 } = await supabase
            .from("pekerja")
            .update({ deleted_at: new Date().toISOString() })
            .eq("id", gabungSrc);
          if (e4) throw e4;
          setShowGabungModal(false);
          setGabungSrc("");
          setGabungDst("");
          await muatData();
          Alert.alert("Berhasil", `"${src.nama ?? "Pekerja"}" digabung ke "${dst.nama ?? "Pekerja"}".`);
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal menggabungkan pekerja."));
        } finally {
          setGabungSaving(false);
        }
      },
      "Ya, Gabungkan",
    );
  }

  function bukaKoreksiAbsensi(a: AbsensiRow) {
    if (a.terkunci) {
      Alert.alert("Terkunci", "Catatan ini sudah masuk nota pembayaran. Koreksi tidak bisa dilakukan agar nota tetap sinkron.");
      return;
    }
    setEditAbsTarget(a);
    setEditAbsTglStr(a.tanggal);
    setEditAbsUpahStr(formatInputRibuan(String(a.upah)));
    setEditAbsHariStr(String(a.jumlah_hari));
    setEditAbsKegiatan(a.kegiatan ?? "");
    setEditAbsAlasan("");
  }

  async function simpanKoreksiAbsensi() {
    if (!editAbsTarget) return;
    const upah = Number(editAbsUpahStr.replace(/\D/g, "") || "0");
    const hari = Number(editAbsHariStr.replace(",", ".") || "0");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editAbsTglStr) || Number.isNaN(Date.parse(editAbsTglStr))) {
      Alert.alert("Validasi", "Format tanggal harus YYYY-MM-DD.");
      return;
    }
    if (upah < 0 || !Number.isFinite(hari) || hari <= 0) {
      Alert.alert("Validasi", "Upah & jumlah hari tidak valid.");
      return;
    }
    if (editAbsTarget.status_bayar === "lunas" || Number(editAbsTarget.terbayar ?? 0) > 0) {
      Alert.alert("Tidak bisa koreksi catatan yang sudah dibayar", "Catatan ini sudah terkait pembayaran. Catat pembetulan melalui transaksi koreksi upah agar slip dan saldo tetap cocok.");
      return;
    }
    konfirmasiSimpan(
      "Balik dan Ganti Catatan Upah",
      `Catatan lama tetap tersimpan sebagai jejak koreksi, lalu dibuat catatan pengganti.\n\nLama: ${formatTanggalNota(editAbsTarget.tanggal, true)} · ${formatRupiah(editAbsTarget.upah)}\nPengganti: ${formatTanggalNota(editAbsTglStr, true)} · ${formatRupiah(upah)} · ${hari} hari · ${editAbsKegiatan.trim() || "-"}\nAlasan: ${editAbsAlasan.trim() || "Belum diisi"}`,
      async () => {
        try {
          const { error } = await supabase.rpc("koreksi_absensi_terpadu", {
            p_absensi_id: editAbsTarget.id,
            p_pengganti: {
              tanggal: editAbsTglStr,
              upah,
              jumlah_hari: hari,
              kegiatan: editAbsKegiatan.trim() || null,
              alasan: editAbsAlasan.trim(),
            },
          });
          if (error) throw error;
          setEditAbsTarget(null);
          await muatData();
          if (detailPekerjaTarget) await muatDetailPekerja(detailPekerjaTarget.id);
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan koreksi."));
        }
      },
      "Ya, Koreksi",
    );
  }

  // ---------- Absensi massal mingguan ----------
  const HARI_LABEL = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

  function isoTambahHari(iso: string, n: number): string {
    const d = new Date(`${iso}T00:00:00`);
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function seninMingguIni(): string {
    const d = new Date();
    const day = (d.getDay() + 6) % 7; // Senin=0
    d.setDate(d.getDate() - day);
    return d.toISOString().slice(0, 10);
  }

  function bukaAbsensiMingguan() {
    setAbsTglMinggu(seninMingguIni());
    setAbsHariPilih([0, 1, 2, 3, 4]);
    setAbsPekerjaIds([]);
    setAbsUpahMap({});
    setAbsMetode("hutang");
    setAbsAkunId("");
    setAbsKegiatan("Absensi mingguan");
    setShowAbsensiModal(true);
  }

  function toggleAbsHari(offset: number) {
    setAbsHariPilih((prev) =>
      prev.includes(offset) ? prev.filter((x) => x !== offset) : [...prev, offset].sort((a, b) => a - b),
    );
  }

  function toggleAbsPekerja(pid: string) {
    setAbsPekerjaIds((prev) =>
      prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid],
    );
  }

  function upahAbsensiPerPekerja(pid: string): number {
    const custom = absUpahMap[pid];
    if (custom && custom.trim()) return Number(custom.replace(/\D/g, "") || "0");
    return Number(pekerjaList.find((x) => x.id === pid)?.upah_default ?? 0);
  }

  async function simpanAbsensiMingguan() {
    if (!siklusId) {
      Alert.alert("Validasi", "Belum ada siklus aktif.");
      return;
    }
    if (absPekerjaIds.length === 0) {
      Alert.alert("Validasi", "Pilih minimal 1 pekerja.");
      return;
    }
    if (absHariPilih.length === 0) {
      Alert.alert("Validasi", "Pilih minimal 1 hari.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(absTglMinggu) || Number.isNaN(Date.parse(absTglMinggu))) {
      Alert.alert("Validasi", "Tanggal awal minggu harus format YYYY-MM-DD.");
      return;
    }
    const kegiatan = absKegiatan.trim() || "Absensi mingguan";
    const totalUpah = absPekerjaIds.reduce((s, pid) => s + upahAbsensiPerPekerja(pid) * absHariPilih.length, 0);
    const jmlBaris = absPekerjaIds.length * absHariPilih.length;
    const kandidatAkun = akunList.filter((a) => absMetode === "tunai" ? a.jenis === "kas" : absMetode === "transfer" ? a.jenis !== "kas" : absMetode === "cadangan");
    const akunBayar = kandidatAkun.find((a) => a.id === absAkunId) ?? (kandidatAkun.length === 1 ? kandidatAkun[0] : undefined);
    if (absMetode !== "hutang" && totalUpah > 0 && !akunBayar) {
      Alert.alert("Akun belum dipilih", "Pilih akun yang membayar upah.");
      return;
    }
    if ((absMetode === "tunai" || absMetode === "transfer") && totalUpah > 0) {
      const cek = validasiSaldoAkun(akunBayar, totalUpah);
      if (!cek.ok) { Alert.alert("Saldo tidak cukup", cek.pesan); return; }
    }

    konfirmasiSimpan(
      "Simpan Absensi Mingguan",
      `${jmlBaris} baris absensi (${absPekerjaIds.length} pekerja × ${absHariPilih.length} hari)\nmulai ${absTglMinggu}\nKegiatan: ${kegiatan}\nTotal upah: ${formatRupiah(totalUpah)}${absMetode !== "hutang" ? `\nStatus: langsung dibayar (${absMetode})` : "\nStatus: belum dibayar (hutang)"}`,
      async () => {
        setAbsSaving(true);
        try {
          const penggunaId = await getPenggunaId();
          const rows = absPekerjaIds.flatMap((pid) =>
            absHariPilih.map((offset) => ({
              id: makeUuid(),
              siklus_id: siklusId,
              pekerja_id: pid,
              tanggal: isoTambahHari(absTglMinggu, offset),
              jenis_kegiatan: "absensi",
              kegiatan,
              jumlah_hari: 1,
              upah: upahAbsensiPerPekerja(pid),
              terbayar: absMetode === "hutang" ? 0 : upahAbsensiPerPekerja(pid),
              status_bayar: absMetode === "hutang" ? "belum" : "lunas",
              created_by: penggunaId,
            })),
          );
          const pengeluaran = absMetode !== "hutang" && totalUpah > 0 ? [{
              id: makeUuid(),
              siklus_id: siklusId,
              tanggal: todayIso(),
              kategori: "tenaga_kerja",
              barang_jasa: `Upah ${absPekerjaIds.length} org × ${absHariPilih.length} hari (${kegiatan})`,
              kegiatan,
              total: totalUpah,
              sumber_dana: absMetode === "cadangan" ? "cadangan" : "kas",
              akun_id: akunBayar?.id,
              metode: absMetode === "cadangan" ? null : absMetode,
              status_anggaran: "dalam_pagu",
              created_by: penggunaId,
            }] : [];
          const { error } = await supabase.rpc("simpan_absensi_mingguan_terpadu", {
            p_absensi: rows,
            p_pengeluaran: pengeluaran,
          });
          if (error) throw error;

          setShowAbsensiModal(false);
          await muatData();
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan absensi."));
        } finally {
          setAbsSaving(false);
        }
      },
      "Ya, Simpan",
    );
  }

  /** Rekap semua upah belum dibayar, dikelompokkan per pekerja — untuk persiapan pembayaran. */
  async function bukaRekapUpah() {
    setShowRekapModal(true);
    setRekapLoading(true);
    try {
      const ids = pekerjaList.map((p) => p.id);
      if (ids.length === 0) {
        setRekapRows([]);
        return;
      }
      const { data, error } = await supabase
          .from("v_absensi_aktif")
          .select("id, pekerja_id, tanggal, kegiatan, jumlah_hari, upah, terbayar, status_bayar")
        .in("pekerja_id", ids)
        .eq("status_bayar", "belum")
        .order("tanggal", { ascending: true });
      if (error) throw error;

      const namaMap = new Map(pekerjaList.map((p) => [p.id, p.nama ?? "Pekerja"]));
      const map = new Map<string, (typeof rekapRows)[number]>();
      const hariIni = Date.now();
      for (const a of data ?? []) {
        const sisa = Math.max(0, Number(a.upah) - Number(a.terbayar ?? 0));
        if (sisa <= 0) continue;
        let g = map.get(a.pekerja_id);
        if (!g) {
          g = {
            pekerjaId: a.pekerja_id,
            nama: namaMap.get(a.pekerja_id) ?? "Pekerja",
            items: [],
            totalSisa: 0,
            totalHari: 0,
            terlambat: false,
          };
          map.set(a.pekerja_id, g);
        }
        const umurHari = Math.floor((hariIni - Date.parse(String(a.tanggal))) / 86400000);
        if (umurHari > 6) g.terlambat = true;
        g.items.push({
          id: a.id,
          tanggal: String(a.tanggal),
          kegiatan: a.kegiatan ?? null,
          jumlah_hari: Number(a.jumlah_hari),
          sisa,
        });
        g.totalSisa += sisa;
        g.totalHari += Number(a.jumlah_hari);
      }
      setRekapRows([...map.values()].sort((a, b) => a.totalSisa - b.totalSisa));
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal memuat rekap upah."));
    } finally {
      setRekapLoading(false);
    }
  }

  async function cetakPdfPekerja() {
    if (!detailPekerjaTarget || !siklusId) return;
    try {
      const { data } = await supabase
        .from("v_absensi_aktif")
        .select("tanggal, kegiatan, jumlah_hari, upah, upah_asal, terbayar, status_bayar, alasan_koreksi")
        .eq("pekerja_id", detailPekerjaTarget.id)
        .eq("siklus_id", siklusId)
        .order("tanggal", { ascending: true })
        .limit(500);
      cetakTtd("Laporan Upah Pekerja", pihakPekerjaPengelola, {
        namaPekerja: detailPekerjaTarget.nama ?? "Pekerja",
        siklusNama: siklusNama || "Semua Siklus",
        dari: "2000-01-01",
        sampai: new Date().toISOString().slice(0, 10),
        baris: (data ?? []).map((a: any) => ({
          tanggal: a.tanggal,
          kegiatan: a.kegiatan ?? "",
          jumlah_hari: Number(a.jumlah_hari),
          upah: Number(a.upah_asal ?? a.upah),
          terbayar: Number(a.terbayar ?? 0),
          status_bayar: a.status_bayar,
        })),
      }, cetakLaporanPekerja);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal membuat PDF."));
    }
  }

  async function muatDetailPekerja(pekerjaId: string) {
    try {
      const { data } = await supabase
        .from("v_absensi_aktif")
        .select("id, pekerja_id, tanggal, kegiatan, jumlah_hari, upah, terbayar, status_bayar, slip_pembayaran_id")
        .eq("pekerja_id", pekerjaId)
        .order("tanggal", { ascending: false })
        .limit(30);
      const rows = (data ?? []) as AbsensiRow[];
      // Kunci baris yang sudah masuk nota/slip — rincian nota adalah snapshot,
      // jadi koreksi akan membuat nota dan data tidak sinkron.
      const slipIds = [...new Set(rows.map((r) => r.slip_pembayaran_id).filter(Boolean))] as string[];
      if (slipIds.length > 0) {
        const { data: slips } = await supabase
          .from("slip_pembayaran")
          .select("id, status_ttd")
          .in("id", slipIds);
        const slipMap = new Map((slips ?? []).map((s) => [s.id, s.status_ttd]));
        for (const r of rows) {
          if (r.slip_pembayaran_id && slipMap.has(r.slip_pembayaran_id)) {
            r.terkunci = true;
          }
        }
      }
      setDetailPekerjaAbsensi(rows);
    } catch (e) {
      Alert.alert("Gagal", "Gagal memuat detail pekerja.");
    }
  }

  useEffect(() => {
    if (detailPekerjaTarget) {
      muatDetailPekerja(detailPekerjaTarget.id);
    }
  }, [detailPekerjaTarget]);

  function rentangTanggal(r: "minggu" | "bulan" | "siklus"): { dari: string; sampai: string } {
    const sekarang = new Date();
    const sampai = sekarang.toISOString().slice(0, 10);
    if (r === "minggu") {
      const dari = new Date(sekarang.getTime() - 7 * 86400000).toISOString().slice(0, 10);
      return { dari, sampai };
    }
    if (r === "bulan") {
      return { dari: `${sampai.slice(0, 7)}-01`, sampai };
    }
    return { dari: "2000-01-01", sampai };
  }

  async function buatLaporanPekerjaPdf() {
    if (!siklusId) return;
    try {
      const { dari, sampai } = rentangTanggal(lapRentang);
      let q = supabase
        .from("v_absensi_aktif")
        .select("pekerja_id, tanggal, kegiatan, jumlah_hari, upah, terbayar, status_bayar")
        .eq("siklus_id", siklusId)
        .gte("tanggal", dari)
        .lte("tanggal", sampai)
        .order("tanggal", { ascending: true });
      if (lapPekerjaId !== "semua") q = q.eq("pekerja_id", lapPekerjaId);
      const { data, error } = await q;
      if (error) throw error;
      const baris = (data ?? []).map((a: any) => ({
        tanggal: a.tanggal,
        kegiatan: a.kegiatan ?? "",
        jumlah_hari: Number(a.jumlah_hari),
        upah: Number(a.upah),
        terbayar: Number(a.terbayar ?? 0),
        status_bayar: a.status_bayar,
      }));
      const nama =
        lapPekerjaId === "semua"
          ? `SEMUA PEKERJA (${pekerjaList.length})`
          : pekerjaList.find((p) => p.id === lapPekerjaId)?.nama ?? "Pekerja";
      cetakTtd("Laporan Upah Pekerja", pihakPekerjaPengelola, {
        namaPekerja: nama,
        siklusNama: siklusNama || siklusId,
        dari,
        sampai,
        baris,
      }, cetakLaporanPekerja);
      setShowLaporanModal(false);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal membuat laporan pekerja."));
    }
  }

  async function kirimLaporanTelegram() {
    if (!siklusId) return;
    const { dari, sampai } = rentangTanggal(lapRentang);
    try {
      const { data, error } = await supabase.functions.invoke("laporan-pekerja", {
        body: {
          siklus_id: siklusId,
          pekerja_id: lapPekerjaId === "semua" ? undefined : lapPekerjaId,
          dari,
          sampai,
        },
      });
      if (error) throw error;
      if (data?.ok === false) throw new Error(data?.error ?? "Gagal");
      Alert.alert("Terkirim", `Laporan dikirim ke ${data?.terkirim ?? 0} chat Telegram pengelola.`);
      setShowLaporanModal(false);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal mengirim laporan ke Telegram."));
    }
  }

  const pekerjaMap = new Map(pekerjaList.map((p) => [p.id, p.nama ?? "Pekerja"]));

  // Total upah belum dibayar per pekerja (dari absensi)
  const utangPerPekerja = new Map<string, number>();
  for (const a of absensiList) {
    if (a.status_bayar === "belum") {
      utangPerPekerja.set(
        a.pekerja_id,
        (utangPerPekerja.get(a.pekerja_id) ?? 0) +
          Math.max(0, Number(a.upah) - Number(a.terbayar ?? 0)),
      );
    }
  }
  const kandidatAkunAbsensi = akunList.filter((a) => absMetode === "tunai" ? a.jenis === "kas" : absMetode === "transfer" ? a.jenis !== "kas" : true);

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Pekerja</Text>

      {siklusId && (
        <View style={styles.card}>
          <Text style={styles.label}>Siklus Aktif</Text>
          <Text style={styles.value}>ID: {siklusId}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={warna.primary} />
          <Text style={styles.muted}>Memuat data pekerja...</Text>
        </View>
      ) : !siklusId ? (
        <View style={styles.card}>
          <Text style={styles.value}>Belum ada siklus aktif.</Text>
        </View>
      ) : (
        <>
          <View style={styles.rowBtns}>
            <TouchableOpacity
              style={[styles.primaryBtn, styles.flexBtn]}
              onPress={() => setShowPekerjaModal(true)}
            >
              <Text style={styles.primaryBtnText}>+ Pekerja</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, styles.flexBtn]}
              onPress={() => setShowLaporanModal(true)}
            >
              <Text style={styles.secondaryBtnText}>Laporan (PDF)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, styles.flexBtn]}
              onPress={bukaAbsensiMingguan}
            >
              <Text style={styles.secondaryBtnText}>Absensi</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, styles.flexBtn]}
              onPress={bukaRekapUpah}
            >
              <Text style={styles.secondaryBtnText}>Rekap</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, styles.flexBtn]}
              onPress={() => {
                setGabungSrc("");
                setGabungDst("");
                setShowGabungModal(true);
              }}
            >
              <Text style={styles.secondaryBtnText}>Gabung</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionTitle}>Pekerja Terdaftar ({pekerjaList.length})</Text>
          {pekerjaList.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>Belum ada pekerja. Tekan + Pekerja untuk mendaftar.</Text>
            </View>
          ) : (
            pekerjaList.map((p) => {
              const utang = utangPerPekerja.get(p.id) ?? 0;
              return (
                <View key={p.id} style={styles.card}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={styles.value}>{p.nama ?? "Pekerja"}</Text>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <TouchableOpacity
                        onPress={() => {
                          setEditPekerjaTarget(p);
                          setEditNama(p.nama ?? "");
                          setEditStatus(p.status);
                          setEditUpahStr(formatInputRibuan(String(p.upah_default)));
                          setEditHp(p.no_hp ?? "");
                        }}
                      >
                        <Text style={{ color: warna.hijauTua, fontWeight: "700" }}>Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setDetailPekerjaTarget(p)}
                      >
                        <Text style={{ color: warna.biru_1976D2, fontWeight: "700" }}>Detail</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <Text style={styles.muted}>
                    {p.status === "borongan" ? "Borongan" : "Harian"} · Upah Pagi–Siang (0.5 hari):{" "}
                    {formatRupiah(Number(p.upah_default))}
                  </Text>
                  {utang > 0 && (
                    <Text style={[styles.muted, { color: warna.merah, fontWeight: "600" }]}>
                      Utang upah belum dibayar: {formatRupiah(utang)}
                    </Text>
                  )}
                  <TouchableOpacity
                    style={[styles.secondaryBtn, { marginTop: 8 }]}
                    onPress={() => buatLinkNotaPekerja(p)}
                  >
                    <Text style={styles.secondaryBtnText}>Kirim Link Nota Upah</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.secondaryBtn, { marginTop: 6 }]}
                    onPress={() => buatLinkNotaPekerja(p, "salin")}
                  >
                    <Text style={styles.secondaryBtnText}>Salin Link Nota Upah</Text>
                  </TouchableOpacity>
                </View>
              );
            })
          )}

          <Text style={styles.sectionTitle}>Riwayat Upah / Absensi ({absensiList.length})</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 6 }}>
            {(
              [
                { key: "hari", label: "Hari Ini" },
                { key: "minggu", label: "Minggu Ini" },
                { key: "bulan", label: "Bulan Ini" },
                { key: "siklus", label: "Semua Siklus" },
              ] as const
            ).map((f) => (
              <TouchableOpacity
                key={f.key}
                style={[
                  styles.secondaryBtn,
                  { paddingVertical: 5, paddingHorizontal: 10 },
                  filterRiwayat === f.key && { backgroundColor: warna.hijauTua, borderColor: warna.hijauTua },
                ]}
                onPress={() => setFilterRiwayat(f.key)}
              >
                <Text
                  style={[
                    styles.secondaryBtnText,
                    { fontSize: 12 },
                    filterRiwayat === f.key && { color: warna.putih },
                  ]}
                >
                  {f.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {(() => {
            const now = new Date();
            const todayStr = now.toISOString().slice(0, 10);
            const weekAgoStr = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
            const monthPrefix = todayStr.slice(0, 7);
            const filteredAbs = absensiList.filter((a) => {
              if (filterRiwayat === "hari") return a.tanggal === todayStr;
              if (filterRiwayat === "minggu") return a.tanggal >= weekAgoStr;
              if (filterRiwayat === "bulan") return a.tanggal.startsWith(monthPrefix);
              return true;
            });
            if (filteredAbs.length === 0) {
              return (
                <View style={styles.card}>
                  <Text style={styles.muted}>Tidak ada catatan upah pada rentang waktu ini.</Text>
                </View>
              );
            }
            return filteredAbs.map((a) => (
              <View key={a.id} style={styles.card}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={styles.value}>
                    {pekerjaMap.get(a.pekerja_id) ?? "Pekerja"}
                  </Text>
                  <View style={[
                    styles.statusBadge,
                    a.status_bayar === "lunas" ? styles.statusLunas : styles.statusBelum
                  ]}>
                    <Text style={[
                      styles.statusText,
                      a.status_bayar === "lunas" ? styles.statusTextLunas : styles.statusTextBelum
                    ]}>
                      {a.status_bayar === "lunas" ? "LUNAS" : "BELUM"}
                    </Text>
                  </View>
                </View>
                <View style={{ marginTop: 8, gap: 4 }}>
                  <Text style={styles.muted}>
                    📅 {formatTanggalNota(a.tanggal, true)} · ⏱ {a.jumlah_hari} hari
                  </Text>
                  <Text style={styles.muted}>
                    🛠 {a.kegiatan ?? "-"} · 💰{" "}
                    {Number(a.terbayar ?? 0) > 0 && a.status_bayar === "belum"
                      ? `Sisa ${formatRupiah(Math.max(0, Number(a.upah) - Number(a.terbayar)))} (terbayar ${formatRupiah(Number(a.terbayar))})`
                      : formatRupiah(Number(a.upah))}
                  </Text>
                </View>
              </View>
            ));
          })()}
          <View style={styles.card}>
            <Text style={styles.muted}>
              Upah tercatat otomatis saat aktivitas dicatat di tab Catat. Pelunasan upah dilakukan di menu Utang & Piutang.
            </Text>
          </View>
        </>
      )}

      {/* Modal Laporan Pekerja */}
      <Modal visible={showLaporanModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Laporan Pekerja (PDF)</Text>
            <Text style={styles.label}>Pilih pekerja</Text>
            <View style={[styles.chipRow, { marginBottom: 10 }]}>
              <TouchableOpacity
                style={[styles.chip, lapPekerjaId === "semua" && styles.chipActive]}
                onPress={() => setLapPekerjaId("semua")}
              >
                <Text style={[styles.chipText, lapPekerjaId === "semua" && styles.chipTextActive]}>
                  Semua
                </Text>
              </TouchableOpacity>
              {pekerjaList.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.chip, lapPekerjaId === p.id && styles.chipActive]}
                  onPress={() => setLapPekerjaId(p.id)}
                >
                  <Text style={[styles.chipText, lapPekerjaId === p.id && styles.chipTextActive]}>
                    {p.nama ?? "Pekerja"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Periode</Text>
            <View style={styles.chipRow}>
              {(
                [
                  { key: "minggu", label: "7 Hari Terakhir" },
                  { key: "bulan", label: "Bulan Ini" },
                  { key: "siklus", label: "Semua" },
                ] as const
              ).map((r) => (
                <TouchableOpacity
                  key={r.key}
                  style={[styles.chip, lapRentang === r.key && styles.chipActive]}
                  onPress={() => setLapRentang(r.key)}
                >
                  <Text style={[styles.chipText, lapRentang === r.key && styles.chipTextActive]}>
                    {r.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.muted, { fontSize: 12, marginTop: 6 }]}>
              Isi laporan: tanggal, kegiatan, hari kerja, upah, status bayar — plus blok tanda tangan pekerja & pengelola.
            </Text>
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowLaporanModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, styles.flexBtn]}
                onPress={kirimLaporanTelegram}
              >
                <Text style={styles.secondaryBtnText}>Telegram</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={buatLaporanPekerjaPdf}
              >
                <Text style={styles.primaryBtnText}>Buat PDF</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Absensi Mingguan */}
      <Modal visible={showAbsensiModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Absensi Mingguan</Text>
            <Text style={styles.muted}>
              Isi kehadiran massal: pilih pekerja, centang hari kerja, atur upah per orang.
            </Text>

            <Text style={styles.label}>Tanggal hari Senin minggu ini (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={absTglMinggu}
              onChangeText={setAbsTglMinggu}
              placeholder="2025-01-13"
            />
            <View style={styles.chipRow}>
              {HARI_LABEL.map((h, i) => {
                const tgl = isoTambahHari(absTglMinggu || todayIso(), i);
                const aktif = absHariPilih.includes(i);
                return (
                  <TouchableOpacity
                    key={i}
                    style={[styles.chip, aktif && styles.chipActive]}
                    onPress={() => toggleAbsHari(i)}
                  >
                    <Text style={[styles.chipText, aktif && styles.chipTextActive]}>
                      {h} {tgl.slice(8)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>Pekerja</Text>
            <ScrollView style={{ maxHeight: 140 }} nestedScrollEnabled>
              <View style={styles.chipRow}>
                {pekerjaList.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.chip, absPekerjaIds.includes(p.id) && styles.chipActive]}
                    onPress={() => toggleAbsPekerja(p.id)}
                  >
                    <Text style={[styles.chipText, absPekerjaIds.includes(p.id) && styles.chipTextActive]}>
                      {p.nama}
                    </Text>
                  </TouchableOpacity>
                ))}
                {pekerjaList.length === 0 ? (
                  <Text style={styles.muted}>Belum ada pekerja terdaftar.</Text>
                ) : null}
              </View>
            </ScrollView>

            {absPekerjaIds.length > 0 ? (
              <>
                <Text style={styles.label}>Upah per hari per pekerja (kosongkan = default)</Text>
                {absPekerjaIds.map((pid) => {
                  const p = pekerjaList.find((x) => x.id === pid);
                  return (
                    <View key={pid} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <Text style={{ flex: 1, fontSize: 13, color: warna.abu_333333 }} numberOfLines={1}>
                        {p?.nama ?? "Pekerja"} · {formatRupiah(Number(p?.upah_default ?? 0))}
                      </Text>
                      <TextInput
                        style={[styles.input, { width: 130 }]}
                        value={absUpahMap[pid] ?? ""}
                        onChangeText={(t) => setAbsUpahMap((prev) => ({ ...prev, [pid]: formatInputRibuan(t) }))}
                        placeholder={formatRupiah(Number(p?.upah_default ?? 0))}
                        keyboardType="numeric"
                      />
                    </View>
                  );
                })}
              </>
            ) : null}

            <Text style={styles.label}>Kegiatan</Text>
            <TextInput
              style={styles.input}
              value={absKegiatan}
              onChangeText={setAbsKegiatan}
              placeholder="Contoh: Bertani kebun"
            />

            <Text style={styles.label}>Status upah</Text>
            <View style={styles.chipRow}>
              {(
                [
                  { key: "hutang", label: "Belum dibayar" },
                  { key: "tunai", label: "Tunai" },
                  { key: "transfer", label: "Transfer" },
                  { key: "cadangan", label: "Cadangan" },
                ] as const
              ).map((m) => (
                <TouchableOpacity
                  key={m.key}
                  style={[styles.chip, absMetode === m.key && styles.chipActive]}
                  onPress={() => setAbsMetode(m.key)}
                >
                  <Text style={[styles.chipText, absMetode === m.key && styles.chipTextActive]}>
                    {m.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {absMetode !== "hutang" ? (
              <Text style={styles.muted}>
                Langsung dibayar → otomatis tercatat sebagai pengeluaran {absMetode}.
              </Text>
            ) : null}
            {absMetode !== "hutang" ? (
              <>
                {siklusId ? <RincianSaldoSiklus siklusId={siklusId} akunList={akunList} /> : null}
                <Text style={styles.label}>{absMetode === "cadangan" ? "Akun penyimpan cadangan" : absMetode === "tunai" ? "Kas yang membayar" : "Rekening yang membayar"}</Text>
                <View style={styles.chipRow}>
                  {kandidatAkunAbsensi.map((akun) => (
                    <TouchableOpacity key={akun.id} style={[styles.chip, (absAkunId === akun.id || (!absAkunId && kandidatAkunAbsensi.length === 1)) && styles.chipActive]} onPress={() => setAbsAkunId(akun.id)}>
                      <Text style={[styles.chipText, (absAkunId === akun.id || (!absAkunId && kandidatAkunAbsensi.length === 1)) && styles.chipTextActive]}>{akun.nama} ({formatRupiah(akun.saldo)})</Text>
                    </TouchableOpacity>
                  ))}
                  {kandidatAkunAbsensi.length === 0 ? <Text style={styles.muted}>Belum ada akun sumber yang sesuai.</Text> : null}
                </View>
              </>
            ) : null}

            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowAbsensiModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn, absSaving && { backgroundColor: warna.nonaktif }]}
                onPress={simpanAbsensiMingguan}
                disabled={absSaving}
              >
                <Text style={styles.primaryBtnText}>{absSaving ? "Menyimpan..." : "Simpan Absensi"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Tambah Pekerja */}
      <Modal visible={showPekerjaModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Daftarkan Pekerja (Harian)</Text>
            <Text style={styles.label}>Nama pekerja</Text>
            <TextInput
              style={styles.input}
              value={namaPekerja}
              onChangeText={setNamaPekerja}
              placeholder="Contoh: Pak Ahmad"
            />
            <Text style={styles.label}>Upah harian default (Rp)</Text>
            <View style={styles.chipRow}>
              {PILIHAN_UPAH.map((u) => (
                <TouchableOpacity
                  key={u}
                  style={[
                    styles.chip,
                    upahDefaultStr === formatInputRibuan(String(u)) && styles.chipActive,
                  ]}
                  onPress={() => setUpahDefaultStr(formatInputRibuan(String(u)))}
                >
                  <Text
                    style={[
                      styles.chipText,
                      upahDefaultStr === formatInputRibuan(String(u)) && styles.chipTextActive,
                    ]}
                  >
                    {u / 1000} rb
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              value={upahDefaultStr}
              onChangeText={(t) => setUpahDefaultStr(formatInputRibuan(t))}
              keyboardType="numeric"
            />
            <Text style={styles.label}>No. HP / WhatsApp (untuk kirim link nota)</Text>
            <TextInput
              style={styles.input}
              value={hpPekerja}
              onChangeText={setHpPekerja}
              placeholder="Contoh: 0812xxxxxxx"
              keyboardType="phone-pad"
            />

            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowPekerjaModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanPekerja}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Edit Pekerja */}
      <Modal visible={editPekerjaTarget !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Edit Data Pekerja</Text>
            <Text style={styles.label}>Nama Pekerja</Text>
            <TextInput
              style={styles.input}
              value={editNama}
              onChangeText={setEditNama}
              placeholder="Nama pekerja"
            />
            <Text style={styles.label}>Status</Text>
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 6 }}>
              {(["harian", "borongan"] as const).map((st) => (
                <TouchableOpacity
                  key={st}
                  style={[
                    styles.secondaryBtn,
                    { flex: 1 },
                    editStatus === st && { backgroundColor: warna.hijauTua, borderColor: warna.hijauTua },
                  ]}
                  onPress={() => setEditStatus(st)}
                >
                  <Text style={[styles.secondaryBtnText, editStatus === st && { color: warna.putih }]}>
                    {st === "harian" ? "Harian" : "Borongan"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Upah Pagi–Siang / Setengah Hari (Rp)</Text>
            <TextInput
              style={styles.input}
              value={editUpahStr}
              onChangeText={(t) => setEditUpahStr(formatInputRibuan(t))}
              keyboardType="numeric"
            />
            <Text style={styles.label}>No. HP / WhatsApp</Text>
            <TextInput
              style={styles.input}
              value={editHp}
              onChangeText={setEditHp}
              placeholder="Contoh: 0812xxxxxxx"
              keyboardType="phone-pad"
            />

            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setEditPekerjaTarget(null)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanEditPekerja}
              >
                <Text style={styles.primaryBtnText}>Simpan</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Gabungkan Duplikat */}
      <Modal visible={showGabungModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Gabungkan Pekerja Duplikat</Text>
            <Text style={styles.muted}>
              Pindahkan seluruh riwayat pekerja sumber ke pekerja tujuan, lalu nonaktifkan yang sumber.
            </Text>
            <Text style={styles.label}>Pekerja yang disingkirkan (duplikat)</Text>
            <ScrollView style={{ maxHeight: 160 }} nestedScrollEnabled>
              <View style={styles.chipRow}>
                {pekerjaList.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.chip, gabungSrc === p.id && styles.chipActive]}
                    onPress={() => setGabungSrc(gabungSrc === p.id ? "" : p.id)}
                  >
                    <Text style={[styles.chipText, gabungSrc === p.id && styles.chipTextActive]}>
                      {p.nama ?? "Pekerja"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            <Text style={styles.label}>Digabung ke (profil utama)</Text>
            <ScrollView style={{ maxHeight: 160 }} nestedScrollEnabled>
              <View style={styles.chipRow}>
                {pekerjaList
                  .filter((p) => p.id !== gabungSrc)
                  .map((p) => (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.chip, gabungDst === p.id && styles.chipActive]}
                      onPress={() => setGabungDst(gabungDst === p.id ? "" : p.id)}
                    >
                      <Text style={[styles.chipText, gabungDst === p.id && styles.chipTextActive]}>
                        {p.nama ?? "Pekerja"}
                      </Text>
                    </TouchableOpacity>
                  ))}
              </View>
            </ScrollView>
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowGabungModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={gabungPekerja}
                disabled={gabungSaving}
              >
                <Text style={styles.primaryBtnText}>{gabungSaving ? "Memproses..." : "Gabungkan"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Koreksi Absensi */}
      <Modal visible={editAbsTarget !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Balik dan Ganti Catatan Upah</Text>
            <Text style={styles.muted}>Data lama tetap menjadi jejak. Sistem membalik catatan lama dan membuat catatan pengganti tanpa mengubah baris ledger asal.</Text>
            <Text style={styles.muted}>
              {editAbsTarget?.tanggal ? formatTanggalNota(editAbsTarget.tanggal, true) : "-"} · {editAbsTarget?.kegiatan ?? "-"}
            </Text>
            <Text style={styles.label}>Tanggal (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={editAbsTglStr}
              onChangeText={setEditAbsTglStr}
              placeholder="2025-01-15"
            />
            <Text style={styles.label}>Jumlah hari</Text>
            <TextInput
              style={styles.input}
              value={editAbsHariStr}
              onChangeText={setEditAbsHariStr}
              keyboardType="decimal-pad"
            />
            <Text style={styles.label}>Upah (Rp)</Text>
            <TextInput
              style={styles.input}
              value={editAbsUpahStr}
              onChangeText={(t) => setEditAbsUpahStr(formatInputRibuan(t))}
              keyboardType="numeric"
            />
            <Text style={styles.label}>Kegiatan</Text>
            <TextInput
              style={styles.input}
              value={editAbsKegiatan}
              onChangeText={setEditAbsKegiatan}
              placeholder="Contoh: Penyiangan Petak A"
            />
            <Text style={styles.label}>Alasan koreksi</Text>
            <TextInput
              style={styles.input}
              value={editAbsAlasan}
              onChangeText={setEditAbsAlasan}
              placeholder="Jelaskan kesalahan data awal"
            />
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setEditAbsTarget(null)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanKoreksiAbsensi}
              >
                <Text style={styles.primaryBtnText}>Balik & Buat Pengganti</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Rekap Upah Belum Dibayar */}
      <Modal visible={showRekapModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Rekap Upah Belum Dibayar</Text>
            <Text style={styles.muted}>
              Persiapan pembayaran — upah dengan status belum, dikelompokkan per pekerja.
            </Text>
            {rekapLoading ? (
              <ActivityIndicator style={{ marginVertical: 20 }} color={warna.sukses} />
            ) : rekapRows.length === 0 ? (
              <Text style={styles.muted}>Tidak ada upah yang belum dibayar.</Text>
            ) : (
              <ScrollView style={{ maxHeight: 380 }} nestedScrollEnabled>
                {rekapRows.map((g) => (
                  <View key={g.pekerjaId} style={styles.card}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={styles.value}>{g.nama}</Text>
                      <Text style={{ fontWeight: "700", color: warna.merah }}>
                        {formatRupiah(g.totalSisa)}
                      </Text>
                    </View>
                    <Text style={styles.muted}>
                      {g.totalHari} hari · {g.items.length} catatan
                      {g.terlambat ? "  ·  >6 hari" : ""}
                    </Text>
                    {g.items.map((it) => (
                      <Text key={it.id} style={[styles.muted, { marginTop: 2 }]}>
                        • {formatTanggalNota(it.tanggal, true)} · {it.jumlah_hari} hari · {it.kegiatan ?? "-"} —{" "}
                        {formatRupiah(it.sisa)}
                      </Text>
                    ))}
                  </View>
                ))}
                <View style={[styles.card, { backgroundColor: warna.hijauPucat }]}>
                  <Text style={styles.value}>
                    TOTAL: {formatRupiah(rekapRows.reduce((a, g) => a + g.totalSisa, 0))}
                  </Text>
                  <Text style={styles.muted}>
                    {rekapRows.length} pekerja · {rekapRows.reduce((a, g) => a + g.items.length, 0)} catatan
                  </Text>
                </View>
              </ScrollView>
            )}
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowRekapModal(false)}
              >
                <Text style={styles.cancelBtnText}>Tutup</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Detail Pekerja */}
      <Modal visible={detailPekerjaTarget !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Detail Pekerja</Text>
            <Text style={styles.value}>{detailPekerjaTarget?.nama ?? "Pekerja"}</Text>
            <Text style={styles.muted}>
              {detailPekerjaTarget?.status === "borongan" ? "Borongan" : "Harian"} · Upah: {formatRupiah(Number(detailPekerjaTarget?.upah_default ?? 0))}
            </Text>
            {(() => {
              const totUpah = detailPekerjaAbsensi.reduce((a, b) => a + Number(b.upah ?? 0), 0);
              const totTerbayar = detailPekerjaAbsensi.reduce((a, b) => a + Number(b.terbayar ?? 0), 0);
              const totHari = detailPekerjaAbsensi.reduce((a, b) => a + Number(b.jumlah_hari ?? 0), 0);
              const totSisa = detailPekerjaAbsensi
                .filter((b) => b.status_bayar !== "lunas")
                .reduce((a, b) => a + Math.max(0, Number(b.upah ?? 0) - Number(b.terbayar ?? 0)), 0);
              return (
                <View style={[styles.card, { marginTop: 8 }]}>
                  <Text style={styles.muted}>Rekap ({detailPekerjaAbsensi.length} catatan):</Text>
                  <Text style={styles.muted}>Total hari: {totHari} · Total upah: {formatRupiah(totUpah)}</Text>
                  <Text style={styles.muted}>Terbayar: {formatRupiah(totTerbayar)} · Sisa: <Text style={{ color: warna.merah, fontWeight: "700" }}>{formatRupiah(totSisa)}</Text></Text>
                </View>
              );
            })()}
            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={() => detailPekerjaTarget && buatLinkNotaPekerja(detailPekerjaTarget)}
              >
                <Text style={styles.primaryBtnText}>Kirim Link Nota</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, styles.flexBtn]}
                onPress={() => detailPekerjaTarget && buatLinkNotaPekerja(detailPekerjaTarget, "salin")}
              >
                <Text style={styles.secondaryBtnText}>Salin Link</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, styles.flexBtn]}
                onPress={cetakPdfPekerja}
              >
                <Text style={styles.secondaryBtnText}>PDF Rekap</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, styles.flexBtn]}
                onPress={() => setDetailPekerjaTarget(null)}
              >
                <Text style={styles.secondaryBtnText}>Tutup</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.sectionTitle}>Riwayat Upah ({detailPekerjaAbsensi.length})</Text>
            <ScrollView style={{ maxHeight: 300 }}>
              {detailPekerjaAbsensi.map((a) => (
                <View key={a.id} style={styles.card}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={styles.muted}>
                      {formatTanggalNota(a.tanggal, true)} · {a.jumlah_hari} hari ·{" "}
                      {Number(a.terbayar ?? 0) > 0 && a.status_bayar === "belum"
                        ? `Sisa ${formatRupiah(Math.max(0, Number(a.upah) - Number(a.terbayar)))}`
                        : formatRupiah(Number(a.upah))}
                    </Text>
                    {a.terkunci ? (
                      <Text style={{ color: warna.nonaktif, fontWeight: "700", fontSize: 12 }}>Terkunci</Text>
                    ) : (
                      <TouchableOpacity onPress={() => bukaKoreksiAbsensi(a)}>
                        <Text style={{ color: warna.biru, fontWeight: "700", fontSize: 12 }}>Koreksi</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <Text style={styles.muted}>
                    {a.kegiatan ?? "-"} · {a.status_bayar === "lunas" ? "Lunas" : "Belum dibayar"}
                  </Text>
                </View>
              ))}
            </ScrollView>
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
  backBtn: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: warna.hijauPucat,
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: warna.hijauTua },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: warna.hijauTua },
  label: { fontSize: 14, color: warna.teksPudar, marginBottom: 4, marginTop: 6 },
  value: { fontSize: 18, fontWeight: "600", color: warna.teks },
  muted: { fontSize: 14, color: warna.teksPudar2, marginTop: 4 },
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 12, flexWrap: "wrap" },
  flexBtn: { flex: 1 },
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
    padding: 16,
  },
  modalCard: {
    backgroundColor: warna.putih,
    borderRadius: 16,
    padding: 20,
    gap: 4,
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
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 4 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    backgroundColor: warna.putih,
  },
  chipActive: { backgroundColor: warna.hijau, borderColor: warna.hijau },
  chipText: { fontSize: 13, color: warna.teksLembut },
  chipTextActive: { color: warna.putih, fontWeight: "700" },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
    minWidth: 60,
    alignItems: "center",
  },
  statusLunas: { backgroundColor: warna.hijauPucat },
  statusBelum: { backgroundColor: warna.merahMuda },
  statusText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  statusTextLunas: { color: warna.hijau },
  statusTextBelum: { color: warna.merah },
});
