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
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId, makeUuid, todayIso } from "../lib/utils";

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

export default function PekerjaScreen({ onBack }: { onBack: () => void }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [siklusId, setSiklusId] = useState<string | null>(null);
  const [pekerjaList, setPekerjaList] = useState<PekerjaRow[]>([]);
  const [absensiList, setAbsensiList] = useState<AbsensiRow[]>([]);

  // Modal tambah pekerja
  const [showPekerjaModal, setShowPekerjaModal] = useState(false);
  const [namaPekerja, setNamaPekerja] = useState("");
  const [statusPekerja, setStatusPekerja] = useState<"harian" | "borongan">("harian");
  const [upahDefaultStr, setUpahDefaultStr] = useState("55.000");

  // Modal catat absensi
  const [showAbsensiModal, setShowAbsensiModal] = useState(false);
  const [selectedPekerja, setSelectedPekerja] = useState<PekerjaRow | null>(null);
  const [kegiatan, setKegiatan] = useState("");
  const [jumlahHari, setJumlahHari] = useState("1");
  const [upahStr, setUpahStr] = useState("55.000");

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: siklusList, error: errS } = await supabase
        .from("siklus")
        .select("id")
        .is("ditutup_at", null)
        .order("created_at", { ascending: false })
        .limit(1);
      if (errS) throw errS;

      const aktifId = siklusList?.[0]?.id ?? null;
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
          .limit(20);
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
  }, []);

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
        status: statusPekerja,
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

  async function simpanAbsensi() {
    if (!selectedPekerja) return;
    const hari = Number(jumlahHari.replace(",", "."));
    const upah = Number(upahStr.replace(/\D/g, "") || "0");
    if (!Number.isFinite(hari) || hari <= 0) {
      Alert.alert("Validasi", "Jumlah hari harus lebih dari 0.");
      return;
    }

    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const { error } = await supabase.from("absensi").insert({
        id: makeUuid(),
        pekerja_id: selectedPekerja.id,
        tanggal: todayIso(),
        kegiatan: kegiatan.trim() || null,
        jumlah_hari: hari,
        upah,
        status_bayar: "belum",
        created_by: penggunaId,
      });
      if (error) throw error;
      setKegiatan("");
      setShowAbsensiModal(false);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal mencatat absensi."));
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

  const pekerjaMap = new Map(pekerjaList.map((p) => [p.id, p.nama ?? "Pekerja"]));

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Pekerja & Absensi</Text>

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
          <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowPekerjaModal(true)}>
            <Text style={styles.primaryBtnText}>+ Tambah Pekerja</Text>
          </TouchableOpacity>

          <Text style={styles.sectionTitle}>Daftar Pekerja ({pekerjaList.length})</Text>
          {pekerjaList.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>Belum ada pekerja. Tekan + Tambah Pekerja.</Text>
            </View>
          ) : (
            pekerjaList.map((p) => (
              <TouchableOpacity
                key={p.id}
                style={styles.card}
                onPress={() => {
                  setSelectedPekerja(p);
                  setJumlahHari("1");
                  setUpahStr(formatInputRibuan(String(p.upah_default)));
                  setShowAbsensiModal(true);
                }}
              >
                <Text style={styles.value}>{p.nama ?? "Pekerja"}</Text>
                <Text style={styles.muted}>
                  {p.status} · Upah default {formatRupiah(Number(p.upah_default))}/hari
                </Text>
                <Text style={[styles.muted, { color: "#1B5E20", fontWeight: "600", marginTop: 6 }]}>
                  Ketuk untuk catat hadir →
                </Text>
              </TouchableOpacity>
            ))
          )}

          <Text style={styles.sectionTitle}>Riwayat Absensi ({absensiList.length})</Text>
          {absensiList.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>Belum ada absensi tercatat.</Text>
            </View>
          ) : (
            absensiList.map((a) => (
              <View key={a.id} style={styles.card}>
                <Text style={styles.value}>
                  {pekerjaMap.get(a.pekerja_id) ?? "Pekerja"} · {a.jumlah_hari} hari
                </Text>
                <Text style={styles.muted}>
                  {a.tanggal} · {formatRupiah(Number(a.upah))} ·{" "}
                  {a.status_bayar === "lunas" ? "Lunas" : "Belum dibayar"}
                </Text>
                {a.kegiatan ? <Text style={styles.muted}>{a.kegiatan}</Text> : null}
                {a.status_bayar === "belum" ? (
                  <TouchableOpacity
                    style={[styles.secondaryBtn, { marginTop: 8 }]}
                    onPress={() => tandaiLunas(a.id)}
                  >
                    <Text style={styles.secondaryBtnText}>Tandai Lunas</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ))
          )}
        </>
      )}

      {/* Modal Tambah Pekerja */}
      <Modal visible={showPekerjaModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Tambah Pekerja</Text>
            <Text style={styles.label}>Nama (opsional)</Text>
            <TextInput
              style={styles.input}
              value={namaPekerja}
              onChangeText={setNamaPekerja}
              placeholder="Contoh: Pak Ahmad"
            />
            <Text style={styles.label}>Status</Text>
            <View style={styles.chipRow}>
              {(["harian", "borongan"] as const).map((st) => (
                <TouchableOpacity
                  key={st}
                  style={[styles.chip, statusPekerja === st && styles.chipActive]}
                  onPress={() => setStatusPekerja(st)}
                >
                  <Text style={[styles.chipText, statusPekerja === st && styles.chipTextActive]}>
                    {st}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Upah default (Rp/hari)</Text>
            <TextInput
              style={styles.input}
              value={upahDefaultStr}
              onChangeText={(t) => setUpahDefaultStr(formatInputRibuan(t))}
              keyboardType="numeric"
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

      {/* Modal Catat Absensi */}
      <Modal visible={showAbsensiModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>
              Catat Hadir: {selectedPekerja?.nama ?? "Pekerja"}
            </Text>
            <Text style={styles.label}>Kegiatan (opsional)</Text>
            <TextInput
              style={styles.input}
              value={kegiatan}
              onChangeText={setKegiatan}
              placeholder="Contoh: Pasang ajir / panen"
            />
            <Text style={styles.label}>Jumlah hari (boleh 0.5)</Text>
            <TextInput
              style={styles.input}
              value={jumlahHari}
              onChangeText={(val) => {
                setJumlahHari(val);
                const h = Number(val.replace(",", "."));
                if (selectedPekerja && Number.isFinite(h) && h > 0) {
                  setUpahStr(formatInputRibuan(String(Math.round(h * selectedPekerja.upah_default))));
                }
              }}
              keyboardType="numeric"
            />
            <Text style={styles.label}>Upah (Rp)</Text>
            <TextInput
              style={styles.input}
              value={upahStr}
              onChangeText={(t) => setUpahStr(formatInputRibuan(t))}
              keyboardType="numeric"
            />
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowAbsensiModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanAbsensi}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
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
