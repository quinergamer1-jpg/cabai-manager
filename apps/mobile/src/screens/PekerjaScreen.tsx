import React, { useCallback, useEffect, useState } from "react";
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
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { getErrMsg, getPenggunaId, makeUuid, todayIso } from "../lib/utils";

const PILIHAN_UPAH = [30_000, 40_000, 50_000, 55_000] as const;
const DAFTAR_KEGIATAN = [
  "Pengolahan",
  "Pemasangan",
  "Tanam",
  "Kocor",
  "Tabur",
  "Semprot",
  "Petik",
  "Sortir",
  "Lainnya",
] as const;

interface PekerjaRow {
  id: string;
  nama: string | null;
  status: "harian" | "borongan";
  upah_default: number;
}

interface AbsensiRow {
  id: string;
  pekerja_id: string;
  tanggal: string;
  kegiatan: string | null;
  jumlah_hari: number;
  upah: number;
  status_bayar: "belum" | "lunas";
}

export default function PekerjaScreen({ onBack, siklusId: siklusIdProp }: { onBack: () => void; siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [siklusId, setSiklusId] = useState<string | null>(null);
  const [pekerjaList, setPekerjaList] = useState<PekerjaRow[]>([]);
  const [absensiList, setAbsensiList] = useState<AbsensiRow[]>([]);

  // Modal tambah pekerja
  const [showPekerjaModal, setShowPekerjaModal] = useState(false);
  const [namaPekerja, setNamaPekerja] = useState("");
  const [upahDefaultStr, setUpahDefaultStr] = useState("55.000");

  // Modal konsumsi / biaya lainnya (kopi, rokok, makan)
  const [showKonsumsiModal, setShowKonsumsiModal] = useState(false);
  const [konsumsiKet, setKonsumsiKet] = useState("");
  const [konsumsiJumlahStr, setKonsumsiJumlahStr] = useState("");

  // Modal input cepat hadir massal
  const [showMassalModal, setShowMassalModal] = useState(false);
  const [kegiatanMassal, setKegiatanMassal] = useState<string>("Petik");
  const [jumlahHariMassal, setJumlahHariMassal] = useState("0.5");
  const [terpilih, setTerpilih] = useState<Record<string, boolean>>({});
  const [upahKhusus, setUpahKhusus] = useState<Record<string, string>>({});
  const [massalBiayaTambahan, setMassalBiayaTambahan] = useState("");
  const [massalBiayaKet, setMassalBiayaKet] = useState("Kopi / Rokok / Makan / BBM");

  // Filter riwayat absensi
  const [filterRiwayat, setFilterRiwayat] = useState<"hari" | "minggu" | "bulan" | "siklus">("minggu");

  // Modal edit pekerja
  const [editPekerjaTarget, setEditPekerjaTarget] = useState<PekerjaRow | null>(null);
  const [editNama, setEditNama] = useState("");
  const [editStatus, setEditStatus] = useState<"harian" | "borongan">("harian");
  const [editUpahStr, setEditUpahStr] = useState("");

  // Modal detail pekerja
  const [detailPekerjaTarget, setDetailPekerjaTarget] = useState<PekerjaRow | null>(null);
  const [detailPekerjaAbsensi, setDetailPekerjaAbsensi] = useState<AbsensiRow[]>([]);

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      let aktifId = siklusIdProp ?? null;
      if (!aktifId) {
        const aktif = await fetchSiklusAktif<{ id: string }>("id");
        aktifId = aktif?.id ?? null;
      }
      setSiklusId(aktifId);
      if (!aktifId) return;

      const { data: pekData, error: errP } = await supabase
        .from("pekerja")
        .select("id, nama, status, upah_default")
        .eq("siklus_id", aktifId)
        .is("deleted_at", null)
        .order("nama", { ascending: true });
      if (errP) throw errP;
      setPekerjaList(pekData ?? []);

      const ids = (pekData ?? []).map((p) => p.id);
      if (ids.length > 0) {
        const { data: absData, error: errA } = await supabase
          .from("absensi")
          .select("id, pekerja_id, tanggal, kegiatan, jumlah_hari, upah, status_bayar")
          .in("pekerja_id", ids)
          .order("tanggal", { ascending: false })
          .limit(30);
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
    if (!siklusId) return;
    const upahDefault = Number(upahDefaultStr.replace(/\D/g, "") || "55000");
    setSaving(true);
    try {
      const { error } = await supabase.from("pekerja").insert({
        siklus_id: siklusId,
        nama: namaPekerja.trim() || `Pekerja ${pekerjaList.length + 1}`,
        status: "harian",
        upah_default: upahDefault,
      });
      if (error) throw error;
      setNamaPekerja("");
      setShowPekerjaModal(false);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menambah pekerja."));
    } finally {
      setSaving(false);
    }
  }

  async function simpanEditPekerja() {
    if (!editPekerjaTarget) return;
    const upah = Number(editUpahStr.replace(/\D/g, "") || "55000");
    try {
      const { error } = await supabase
        .from("pekerja")
        .update({
          nama: editNama.trim() || null,
          status: editStatus,
          upah_default: upah,
        })
        .eq("id", editPekerjaTarget.id);
      if (error) throw error;
      setEditPekerjaTarget(null);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal mengedit data pekerja."));
    }
  }

  function bukaInputMassal() {
    const hari = Number(jumlahHariMassal.replace(",", ".")) || 0.5;
    const initPilih: Record<string, boolean> = {};
    const initUpah: Record<string, string> = {};
    for (const p of pekerjaList) {
      initPilih[p.id] = true;
      initUpah[p.id] = formatInputRibuan(String(Math.round(hari * Number(p.upah_default))));
    }
    setTerpilih(initPilih);
    setUpahKhusus(initUpah);
    setShowMassalModal(true);
  }

  async function simpanMassal() {
    const hari = Number(jumlahHariMassal.replace(",", "."));
    if (!Number.isFinite(hari) || hari <= 0) {
      Alert.alert("Validasi", "Jumlah hari harus lebih dari 0.");
      return;
    }
    const daftarHadir = pekerjaList.filter((p) => terpilih[p.id]);
    if (daftarHadir.length === 0) {
      Alert.alert("Validasi", "Pilih minimal 1 pekerja yang hadir.");
      return;
    }

    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const rows = daftarHadir.map((p) => ({
        id: makeUuid(),
        siklus_id: siklusId,
        pekerja_id: p.id,
        jenis_kegiatan: kegiatanMassal,
        tanggal: todayIso(),
        kegiatan: kegiatanMassal,
        jumlah_hari: hari,
        upah: Number((upahKhusus[p.id] ?? "").replace(/\D/g, "") || "0"),
        status_bayar: "belum",
        created_by: penggunaId,
      }));
      const { error } = await supabase.from("absensi").insert(rows);
      if (error) throw error;

      const biayaTambahan = Number(massalBiayaTambahan.replace(/\D/g, "") || "0");
      if (biayaTambahan > 0 && siklusId) {
        const { error: errTamb } = await supabase.from("pengeluaran").insert({
          id: makeUuid(),
          siklus_id: siklusId,
          tanggal: todayIso(),
          kategori: "lain",
          barang_jasa: `${massalBiayaKet.trim() || "Kopi/Rokok/Makan/BBM"} (${kegiatanMassal}, ${daftarHadir.length} org)`,
          total: biayaTambahan,
          sumber_dana: "kas",
          status_anggaran: "dalam_pagu",
          created_by: penggunaId,
        });
        if (errTamb) throw errTamb;
      }

      setMassalBiayaTambahan("");
      setShowMassalModal(false);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal mencatat absensi."));
    } finally {
      setSaving(false);
    }
  }

  async function simpanKonsumsi() {
    if (!siklusId) return;
    const total = Number(konsumsiJumlahStr.replace(/\D/g, "") || "0");
    if (!konsumsiKet.trim() || total <= 0) {
      Alert.alert("Validasi", "Keterangan dan jumlah biaya wajib diisi.");
      return;
    }
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const { error } = await supabase.from("pengeluaran").insert({
        id: makeUuid(),
        siklus_id: siklusId,
        tanggal: todayIso(),
        kategori: "lain",
        barang_jasa: konsumsiKet.trim(),
        total,
        sumber_dana: "kas",
        status_anggaran: "dalam_pagu",
        created_by: penggunaId,
      });
      if (error) throw error;
      setKonsumsiKet("");
      setKonsumsiJumlahStr("");
      setShowKonsumsiModal(false);
      Alert.alert("Tercatat", "Biaya konsumsi/lainnya telah dicatat.");
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal mencatat biaya konsumsi."));
    } finally {
      setSaving(false);
    }
  }

  async function tandaiLunas(id: string) {
    try {
      const { error } = await supabase
        .from("absensi")
        .update({ status_bayar: "lunas" })
        .eq("id", id);
      if (error) throw error;
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal melunasi upah."));
    }
  }

  async function buatLinkTtdPekerja(pekerjaId: string) {
    const linkTtd = `https://quinergamer1-jpg.github.io/cabai-manager/?ttd_pekerja=${pekerjaId}`;
    const teks = `Silakan buka link ini di HP Anda untuk konfirmasi & TTD penerimaan upah: ${linkTtd}`;
    try {
      await Linking.openURL(
        `https://t.me/share/url?url=${encodeURIComponent(linkTtd)}&text=${encodeURIComponent(teks)}`,
      );
    } catch (e) {
      Alert.alert("Gagal", "Tidak bisa membuka Telegram share.");
    }
  }

  async function muatDetailPekerja(pekerjaId: string) {
    try {
      const { data } = await supabase
        .from("absensi")
        .select("id, pekerja_id, tanggal, kegiatan, jumlah_hari, upah, status_bayar")
        .eq("pekerja_id", pekerjaId)
        .order("tanggal", { ascending: false })
        .limit(30);
      setDetailPekerjaAbsensi(data ?? []);
    } catch (e) {
      Alert.alert("Gagal", "Gagal memuat detail pekerja.");
    }
  }

  useEffect(() => {
    if (detailPekerjaTarget) {
      muatDetailPekerja(detailPekerjaTarget.id);
    }
  }, [detailPekerjaTarget]);

  const pekerjaMap = new Map(pekerjaList.map((p) => [p.id, p.nama ?? "Pekerja"]));

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Pekerja & Absensi Harian</Text>

      {siklusId && (
        <View style={styles.card}>
          <Text style={styles.label}>Siklus Aktif</Text>
          <Text style={styles.value}>ID: {siklusId}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#1B5E20" />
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
              onPress={() => {
                if (pekerjaList.length === 0) {
                  Alert.alert("Info", "Daftarkan pekerja terlebih dahulu.");
                  return;
                }
                bukaInputMassal();
              }}
            >
              <Text style={styles.primaryBtnText}>Catat Hadir Cepat</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, styles.flexBtn]}
              onPress={() => setShowPekerjaModal(true)}
            >
              <Text style={styles.secondaryBtnText}>+ Pekerja</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => setShowKonsumsiModal(true)}
          >
            <Text style={styles.secondaryBtnText}>+ Biaya Lainnya (Kopi / Rokok / Makan)</Text>
          </TouchableOpacity>

          <Text style={styles.sectionTitle}>Pekerja Terdaftar ({pekerjaList.length})</Text>
          {pekerjaList.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>Belum ada pekerja. Tekan + Pekerja untuk mendaftar.</Text>
            </View>
          ) : (
            pekerjaList.map((p) => (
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
                      }}
                    >
                      <Text style={{ color: "#1B5E20", fontWeight: "700" }}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setDetailPekerjaTarget(p)}
                    >
                      <Text style={{ color: "#1976D2", fontWeight: "700" }}>Detail</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                <Text style={styles.muted}>
                  {p.status === "borongan" ? "Borongan" : "Harian"} · Upah Pagi–Siang (0.5 hari):{" "}
                  {formatRupiah(Number(p.upah_default))}
                </Text>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { marginTop: 8 }]}
                  onPress={() => buatLinkTtdPekerja(p.id)}
                >
                  <Text style={styles.secondaryBtnText}>Buat Link TTD</Text>
                </TouchableOpacity>
              </View>
            ))
          )}

          <Text style={styles.sectionTitle}>Riwayat Absensi ({absensiList.length})</Text>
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
                  filterRiwayat === f.key && { backgroundColor: "#1B5E20", borderColor: "#1B5E20" },
                ]}
                onPress={() => setFilterRiwayat(f.key)}
              >
                <Text
                  style={[
                    styles.secondaryBtnText,
                    { fontSize: 12 },
                    filterRiwayat === f.key && { color: "#FFFFFF" },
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
                  <Text style={styles.muted}>Tidak ada absensi pada rentang waktu ini.</Text>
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
                    📅 {a.tanggal} · ⏱ {a.jumlah_hari} hari
                  </Text>
                  <Text style={styles.muted}>
                    🛠 {a.kegiatan ?? "-"} · 💰 {formatRupiah(Number(a.upah))}
                  </Text>
                </View>
                {a.status_bayar === "belum" ? (
                  <TouchableOpacity
                    style={[styles.secondaryBtn, { marginTop: 12 }]}
                    onPress={() => tandaiLunas(a.id)}
                  >
                    <Text style={styles.secondaryBtnText}>Tandai Lunas</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ));
          })()}
        </>
      )}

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
            <Text style={styles.label}>Biaya Kopi / Rokok / Makan / BBM (Rp, opsional)</Text>
            <TextInput
              style={styles.input}
              value={massalBiayaTambahan}
              onChangeText={(t) => setMassalBiayaTambahan(formatInputRibuan(t))}
              placeholder="Contoh: 35.000"
              keyboardType="numeric"
            />
            <TextInput
              style={[styles.input, { marginTop: 6 }]}
              value={massalBiayaKet}
              onChangeText={setMassalBiayaKet}
              placeholder="Keterangan: Kopi / Rokok / Makan / BBM"
            />
            {(() => {
              const totUpah = pekerjaList
                .filter((p) => terpilih[p.id])
                .reduce((acc, p) => acc + Number((upahKhusus[p.id] ?? "").replace(/\D/g, "") || "0"), 0);
              const totTamb = Number(massalBiayaTambahan.replace(/\D/g, "") || "0");
              return (
                <Text style={[styles.label, { color: "#1B5E20", fontWeight: "700", marginTop: 8 }]}>
                  Total Akhir Biaya ({jumlahHariMassal} hari): {formatRupiah(totUpah + totTamb)}
                </Text>
              );
            })()}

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

      {/* Modal Catat Hadir Cepat (Massal + Pengecualian) */}
      <Modal visible={showMassalModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Catat Hadir Cepat</Text>
            <Text style={styles.label}>Pekerjaan / Kegiatan</Text>
            <View style={styles.chipRow}>
              {DAFTAR_KEGIATAN.map((k) => (
                <TouchableOpacity
                  key={k}
                  style={[styles.chip, kegiatanMassal === k && styles.chipActive]}
                  onPress={() => setKegiatanMassal(k)}
                >
                  <Text style={[styles.chipText, kegiatanMassal === k && styles.chipTextActive]}>
                    {k}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Jumlah hari (boleh 0.5)</Text>
            <TextInput
              style={styles.input}
              value={jumlahHariMassal}
              onChangeText={(val) => {
                setJumlahHariMassal(val);
                const h = Number(val.replace(",", "."));
                if (Number.isFinite(h) && h > 0) {
                  const next: Record<string, string> = {};
                  for (const p of pekerjaList) {
                    next[p.id] = formatInputRibuan(String(Math.round(h * Number(p.upah_default))));
                  }
                  setUpahKhusus(next);
                }
              }}
              keyboardType="numeric"
            />

            <Text style={styles.label}>Pilih pekerja & upah (ketuk nama untuk kecualikan)</Text>
            {pekerjaList.map((p) => {
              const aktif = !!terpilih[p.id];
              return (
                <View key={p.id} style={styles.rowPekerja}>
                  <TouchableOpacity
                    style={[styles.chip, aktif && styles.chipActive, { flex: 1 }]}
                    onPress={() => setTerpilih((prev) => ({ ...prev, [p.id]: !aktif }))}
                  >
                    <Text style={[styles.chipText, aktif && styles.chipTextActive]}>
                      {aktif ? "✓ " : "✗ "}
                      {p.nama ?? "Pekerja"}
                    </Text>
                  </TouchableOpacity>
                  {aktif ? (
                    <TextInput
                      style={[styles.input, { width: 120, minHeight: 40 }]}
                      value={upahKhusus[p.id] ?? ""}
                      onChangeText={(t) =>
                        setUpahKhusus((prev) => ({ ...prev, [p.id]: formatInputRibuan(t) }))
                      }
                      keyboardType="numeric"
                    />
                  ) : null}
                </View>
              );
            })}

            <Text style={styles.label}>Biaya Kopi / Rokok / Makan / BBM (Rp, opsional)</Text>
            <TextInput
              style={styles.input}
              value={massalBiayaTambahan}
              onChangeText={(t) => setMassalBiayaTambahan(formatInputRibuan(t))}
              placeholder="Contoh: 35.000"
              keyboardType="numeric"
            />
            <TextInput
              style={[styles.input, { marginTop: 6 }]}
              value={massalBiayaKet}
              onChangeText={setMassalBiayaKet}
              placeholder="Keterangan: Kopi / Rokok / Makan / BBM"
            />
            {(() => {
              const totUpah = pekerjaList
                .filter((p) => terpilih[p.id])
                .reduce((acc, p) => acc + Number((upahKhusus[p.id] ?? "").replace(/\D/g, "") || "0"), 0);
              const totTamb = Number(massalBiayaTambahan.replace(/\D/g, "") || "0");
              return (
                <Text style={[styles.label, { color: "#1B5E20", fontWeight: "700", marginTop: 8 }]}>
                  Total Akhir Biaya ({jumlahHariMassal} hari): {formatRupiah(totUpah + totTamb)}
                </Text>
              );
            })()}

            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowMassalModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanMassal}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan Semua"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* Modal Biaya Lainnya / Konsumsi */}
      <Modal visible={showKonsumsiModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Biaya Lainnya / Konsumsi Pekerja</Text>
            <Text style={styles.label}>Keterangan (kopi, rokok, makan, dll.)</Text>
            <TextInput
              style={styles.input}
              value={konsumsiKet}
              onChangeText={setKonsumsiKet}
              placeholder="Contoh: Kopi & makan siang pekerja"
            />
            <Text style={styles.label}>Total biaya (Rp)</Text>
            <TextInput
              style={styles.input}
              value={konsumsiJumlahStr}
              onChangeText={(t) => setKonsumsiJumlahStr(formatInputRibuan(t))}
              placeholder="Contoh: 50.000"
              keyboardType="numeric"
            />
            <Text style={styles.label}>Biaya Kopi / Rokok / Makan / BBM (Rp, opsional)</Text>
            <TextInput
              style={styles.input}
              value={massalBiayaTambahan}
              onChangeText={(t) => setMassalBiayaTambahan(formatInputRibuan(t))}
              placeholder="Contoh: 35.000"
              keyboardType="numeric"
            />
            <TextInput
              style={[styles.input, { marginTop: 6 }]}
              value={massalBiayaKet}
              onChangeText={setMassalBiayaKet}
              placeholder="Keterangan: Kopi / Rokok / Makan / BBM"
            />
            {(() => {
              const totUpah = pekerjaList
                .filter((p) => terpilih[p.id])
                .reduce((acc, p) => acc + Number((upahKhusus[p.id] ?? "").replace(/\D/g, "") || "0"), 0);
              const totTamb = Number(massalBiayaTambahan.replace(/\D/g, "") || "0");
              return (
                <Text style={[styles.label, { color: "#1B5E20", fontWeight: "700", marginTop: 8 }]}>
                  Total Akhir Biaya ({jumlahHariMassal} hari): {formatRupiah(totUpah + totTamb)}
                </Text>
              );
            })()}

            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowKonsumsiModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanKonsumsi}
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
                    editStatus === st && { backgroundColor: "#1B5E20", borderColor: "#1B5E20" },
                  ]}
                  onPress={() => setEditStatus(st)}
                >
                  <Text style={[styles.secondaryBtnText, editStatus === st && { color: "#FFFFFF" }]}>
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
            <Text style={styles.label}>Biaya Kopi / Rokok / Makan / BBM (Rp, opsional)</Text>
            <TextInput
              style={styles.input}
              value={massalBiayaTambahan}
              onChangeText={(t) => setMassalBiayaTambahan(formatInputRibuan(t))}
              placeholder="Contoh: 35.000"
              keyboardType="numeric"
            />
            <TextInput
              style={[styles.input, { marginTop: 6 }]}
              value={massalBiayaKet}
              onChangeText={setMassalBiayaKet}
              placeholder="Keterangan: Kopi / Rokok / Makan / BBM"
            />
            {(() => {
              const totUpah = pekerjaList
                .filter((p) => terpilih[p.id])
                .reduce((acc, p) => acc + Number((upahKhusus[p.id] ?? "").replace(/\D/g, "") || "0"), 0);
              const totTamb = Number(massalBiayaTambahan.replace(/\D/g, "") || "0");
              return (
                <Text style={[styles.label, { color: "#1B5E20", fontWeight: "700", marginTop: 8 }]}>
                  Total Akhir Biaya ({jumlahHariMassal} hari): {formatRupiah(totUpah + totTamb)}
                </Text>
              );
            })()}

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

      {/* Modal Detail Pekerja */}
      <Modal visible={detailPekerjaTarget !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Detail Pekerja</Text>
            <Text style={styles.value}>{detailPekerjaTarget?.nama ?? "Pekerja"}</Text>
            <Text style={styles.muted}>
              {detailPekerjaTarget?.status === "borongan" ? "Borongan" : "Harian"} · Upah: {formatRupiah(Number(detailPekerjaTarget?.upah_default ?? 0))}
            </Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={() => detailPekerjaTarget && buatLinkTtdPekerja(detailPekerjaTarget.id)}
              >
                <Text style={styles.primaryBtnText}>Buat Link TTD</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, styles.flexBtn]}
                onPress={() => setDetailPekerjaTarget(null)}
              >
                <Text style={styles.secondaryBtnText}>Tutup</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.sectionTitle}>Riwayat Absensi ({detailPekerjaAbsensi.length})</Text>
            <ScrollView style={{ maxHeight: 300 }}>
              {detailPekerjaAbsensi.map((a) => (
                <View key={a.id} style={styles.card}>
                  <Text style={styles.muted}>
                    {a.tanggal} · {a.jumlah_hari} hari · {formatRupiah(Number(a.upah))}
                  </Text>
                  <Text style={styles.muted}>
                    {a.kegiatan ?? "-"} · {a.status_bayar === "lunas" ? "Lunas" : "Belum dibayar"}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1B5E20" },
  label: { fontSize: 14, color: "#616161", marginBottom: 4, marginTop: 6 },
  value: { fontSize: 18, fontWeight: "600", color: "#212121" },
  muted: { fontSize: 14, color: "#757575", marginTop: 4 },
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 12 },
  rowPekerja: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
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
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 4 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    backgroundColor: "#FFFFFF",
  },
  chipActive: { backgroundColor: "#2E7D32", borderColor: "#2E7D32" },
  chipText: { fontSize: 13, color: "#424242" },
  chipTextActive: { color: "#FFFFFF", fontWeight: "700" },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
    minWidth: 60,
    alignItems: "center",
  },
  statusLunas: { backgroundColor: "#E8F5E9" },
  statusBelum: { backgroundColor: "#FFEBEE" },
  statusText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  statusTextLunas: { color: "#2E7D32" },
  statusTextBelum: { color: "#C62828" },
});
