import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { getErrMsg } from "../lib/utils";
import { konfirmasiSimpan } from "../lib/konfirmasi";

export default function PengaturanScreen({ onBack }: { onBack: () => void }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [siklusId, setSiklusId] = useState<string | null>(null);
  const [pctCadangan, setPctCadangan] = useState("70");
  const [batasCadanganStr, setBatasCadanganStr] = useState("1.000.000");

  // Pengaturan jadwal
  const [jadwalKocor, setJadwalKocor] = useState("7");
  const [jadwalSemprotDarurat, setJadwalSemprotDarurat] = useState("3");
  const [jadwalSemprotNutrisi, setJadwalSemprotNutrisi] = useState("10");
  const [jadwalPupukSusulan, setJadwalPupukSusulan] = useState("7");

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const s = await fetchSiklusAktif<{
        id: string;
        pct_cadangan: number;
        batas_cadangan: number;
        jadwal_kocor_hari: number | null;
        jadwal_semprot_darurat_hari: number | null;
        jadwal_semprot_nutrisi_hari: number | null;
        jadwal_pupuk_susulan_hari: number | null;
      }>(
        "id, pct_cadangan, batas_cadangan, jadwal_kocor_hari, jadwal_semprot_darurat_hari, jadwal_semprot_nutrisi_hari, jadwal_pupuk_susulan_hari",
      );
      if (s) {
        setSiklusId(s.id);
        setPctCadangan(String(Math.round(Number(s.pct_cadangan) / 100)));
        setBatasCadanganStr(formatInputRibuan(String(s.batas_cadangan)));
        setJadwalKocor(s.jadwal_kocor_hari ? String(s.jadwal_kocor_hari) : "7");
        setJadwalSemprotDarurat(s.jadwal_semprot_darurat_hari ? String(s.jadwal_semprot_darurat_hari) : "3");
        setJadwalSemprotNutrisi(s.jadwal_semprot_nutrisi_hari ? String(s.jadwal_semprot_nutrisi_hari) : "10");
        setJadwalPupukSusulan(s.jadwal_pupuk_susulan_hari ? String(s.jadwal_pupuk_susulan_hari) : "7");
      }
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal memuat pengaturan."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  async function simpan() {
    if (!siklusId) return;
    const pct = Number(pctCadangan.replace(/\D/g, ""));
    const batas = Number(batasCadanganStr.replace(/\D/g, ""));
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      Alert.alert("Validasi", "Persentase cadangan harus 0–100%.");
      return;
    }
    konfirmasiSimpan(
      "Simpan Pengaturan Siklus",
      `Dana cadangan: ${pct}% (maks ${formatRupiah(batas)})\nJadwal: kocor ${jadwalKocor || "7"}h · semprot darurat ${jadwalSemprotDarurat || "3"}h · semprot nutrisi ${jadwalSemprotNutrisi || "10"}h · pupuk susulan ${jadwalPupukSusulan || "7"}h`,
      async () => {
        setSaving(true);
        try {
      const { error } = await supabase
        .from("siklus")
        .update({
          pct_cadangan: pct * 100,
          batas_cadangan: batas,
          jadwal_kocor_hari: Number(jadwalKocor) > 0 ? Number(jadwalKocor) : null,
          jadwal_semprot_darurat_hari: Number(jadwalSemprotDarurat) > 0 ? Number(jadwalSemprotDarurat) : null,
          jadwal_semprot_nutrisi_hari: Number(jadwalSemprotNutrisi) > 0 ? Number(jadwalSemprotNutrisi) : null,
          jadwal_pupuk_susulan_hari: Number(jadwalPupukSusulan) > 0 ? Number(jadwalPupukSusulan) : null,
        })
        .eq("id", siklusId);
      if (error) throw error;
          Alert.alert("Berhasil", "Pengaturan siklus diperbarui.");
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan pengaturan."));
        } finally {
          setSaving(false);
        }
      },
    );
  }

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>
      <Text style={styles.sectionTitle}>Pengaturan Siklus</Text>

      {loading ? (
        <ActivityIndicator size="large" color="#1B5E20" />
      ) : !siklusId ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Belum ada siklus aktif.</Text>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.label}>Persentase dana pemeliharaan (%)</Text>
          <TextInput
            style={styles.input}
            value={pctCadangan}
            onChangeText={setPctCadangan}
            keyboardType="numeric"
          />
          <Text style={styles.label}>Batas maksimal dana pemeliharaan (Rp)</Text>
          <TextInput
            style={styles.input}
            value={batasCadanganStr}
            onChangeText={(t) => setBatasCadanganStr(formatInputRibuan(t))}
            keyboardType="numeric"
          />
          <Text style={styles.muted}>
            Otomatis diambil dari hasil bersih panen saat Rekap Periode hingga saldo mencapai batas maksimal di atas.
            Pembagian laba tetap 40% pemilik modal : 60% pengelola (sesuai MoU).
          </Text>

          <Text style={styles.sectionTitle}>Jadwal Aktivitas (hari setelah tanam)</Text>
          <Text style={styles.muted}>
            Pengingat dihitung otomatis dari aktivitas serupa terakhir; bila belum ada aktivitas, dihitung dari tanggal pindah tanam (HST).
          </Text>
          <Text style={styles.label}>Kocor (hari)</Text>
          <TextInput
            style={styles.input}
            value={jadwalKocor}
            onChangeText={setJadwalKocor}
            keyboardType="numeric"
            placeholder="Contoh: 7"
          />
          <Text style={styles.muted}>Setiap {jadwalKocor} hari (default: 7)</Text>

          <Text style={styles.label}>Semprot Darurat - Hama/Penyakit (hari)</Text>
          <TextInput
            style={styles.input}
            value={jadwalSemprotDarurat}
            onChangeText={setJadwalSemprotDarurat}
            keyboardType="numeric"
            placeholder="Contoh: 3"
          />
          <Text style={styles.muted}>Setiap {jadwalSemprotDarurat} hari (default: 3) - untuk kondisi gawat</Text>

          <Text style={styles.label}>Semprot Nutrisi (hari)</Text>
          <TextInput
            style={styles.input}
            value={jadwalSemprotNutrisi}
            onChangeText={setJadwalSemprotNutrisi}
            keyboardType="numeric"
            placeholder="Contoh: 10"
          />
          <Text style={styles.muted}>Setiap {jadwalSemprotNutrisi} hari (default: 10)</Text>

          <Text style={styles.label}>Pupuk Susulan (hari)</Text>
          <TextInput
            style={styles.input}
            value={jadwalPupukSusulan}
            onChangeText={setJadwalPupukSusulan}
            keyboardType="numeric"
            placeholder="Contoh: 7"
          />
          <Text style={styles.muted}>Setiap {jadwalPupukSusulan} hari (default: 7)</Text>

          <TouchableOpacity
            style={[styles.primaryBtn, { marginTop: 14 }]}
            onPress={simpan}
            disabled={saving}
          >
            <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  backBtn: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "#E8F5E9",
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: "#1B5E20" },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1B5E20", marginTop: 16 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    gap: 6,
  },
  label: { fontSize: 14, color: "#616161", marginTop: 6 },
  muted: { fontSize: 13, color: "#757575", marginTop: 4 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: "#FAFAFA",
  },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: "#2E7D32",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
