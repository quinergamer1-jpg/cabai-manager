import React, { useCallback, useEffect, useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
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
  const [feedback, setFeedback] = useState<{ jenis: "berhasil" | "gagal"; pesan: string } | null>(null);
  const [siklusId, setSiklusId] = useState<string | null>(null);
  const [pctCadangan, setPctCadangan] = useState("70");
  const [batasCadanganStr, setBatasCadanganStr] = useState("1.000.000");
  const [cadanganNominal, setCadanganNominal] = useState(true);
  const [cadanganSetelahStr, setCadanganSetelahStr] = useState("1.000.000");

  // Pengaturan jadwal
  const [jadwalKocor, setJadwalKocor] = useState("7");
  const [jadwalSemprotDarurat, setJadwalSemprotDarurat] = useState("3");
  const [jadwalSemprotNutrisi, setJadwalSemprotNutrisi] = useState("10");
  const [jadwalPupukSusulan, setJadwalPupukSusulan] = useState("7");
  const [jadwalPetik, setJadwalPetik] = useState("5");
  const [jadwalPenyiraman, setJadwalPenyiraman] = useState("");

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const s = await fetchSiklusAktif<{
        id: string;
        pct_cadangan: number;
        batas_cadangan: number;
        cadangan_setelah_modal: number | null;
        jadwal_kocor_hari: number | null;
        jadwal_semprot_darurat_hari: number | null;
        jadwal_semprot_nutrisi_hari: number | null;
        jadwal_pupuk_susulan_hari: number | null;
        jadwal_petik_hari: number;
        jadwal_penyiraman_hari: number | null;
      }>(
        "id, pct_cadangan, batas_cadangan, cadangan_setelah_modal, jadwal_kocor_hari, jadwal_semprot_darurat_hari, jadwal_semprot_nutrisi_hari, jadwal_pupuk_susulan_hari, jadwal_petik_hari, jadwal_penyiraman_hari",
      );
      if (s) {
        setSiklusId(s.id);
        setPctCadangan(String(Math.round(Number(s.pct_cadangan) / 100)));
        setBatasCadanganStr(formatInputRibuan(String(s.batas_cadangan)));
        setCadanganNominal(s.cadangan_setelah_modal !== null);
        setCadanganSetelahStr(formatInputRibuan(String(s.cadangan_setelah_modal ?? s.batas_cadangan)));
        setJadwalKocor(s.jadwal_kocor_hari ? String(s.jadwal_kocor_hari) : "7");
        setJadwalSemprotDarurat(s.jadwal_semprot_darurat_hari ? String(s.jadwal_semprot_darurat_hari) : "3");
        setJadwalSemprotNutrisi(s.jadwal_semprot_nutrisi_hari ? String(s.jadwal_semprot_nutrisi_hari) : "10");
        setJadwalPupukSusulan(s.jadwal_pupuk_susulan_hari ? String(s.jadwal_pupuk_susulan_hari) : "7");
        setJadwalPetik(String(s.jadwal_petik_hari ?? 5));
        setJadwalPenyiraman(s.jadwal_penyiraman_hari ? String(s.jadwal_penyiraman_hari) : "");
      }
    } catch (e) {
      setFeedback({ jenis: "gagal", pesan: `Gagal memuat pengaturan: ${getErrMsg(e, "Terjadi kesalahan.")}` });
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
    const intervalPetik = Number(jadwalPetik);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      setFeedback({ jenis: "gagal", pesan: "Persentase cadangan harus 0–100%." });
      return;
    }
    if (!Number.isInteger(intervalPetik) || intervalPetik < 1) {
      setFeedback({ jenis: "gagal", pesan: "Jadwal panen harus berupa jumlah hari bulat minimal 1." });
      return;
    }
    konfirmasiSimpan(
      "Simpan Pengaturan Siklus",
      `Dana cadangan: ${pct}% (maks ${formatRupiah(batas)})\nJadwal: kocor ${jadwalKocor || "7"}h · semprot darurat ${jadwalSemprotDarurat || "3"}h · semprot nutrisi ${jadwalSemprotNutrisi || "10"}h · pupuk susulan ${jadwalPupukSusulan || "7"}h · panen ${intervalPetik}h${jadwalPenyiraman ? ` · siram ${jadwalPenyiraman}h` : ""}`,
      async () => {
        setSaving(true);
        setFeedback(null);
        try {
      const { error } = await supabase
        .from("siklus")
        .update({
          pct_cadangan: pct * 100,
          batas_cadangan: batas,
          cadangan_setelah_modal: cadanganNominal ? Number(cadanganSetelahStr.replace(/\D/g, "") || "0") : null,
          jadwal_kocor_hari: Number(jadwalKocor) > 0 ? Number(jadwalKocor) : null,
          jadwal_semprot_darurat_hari: Number(jadwalSemprotDarurat) > 0 ? Number(jadwalSemprotDarurat) : null,
          jadwal_semprot_nutrisi_hari: Number(jadwalSemprotNutrisi) > 0 ? Number(jadwalSemprotNutrisi) : null,
          jadwal_pupuk_susulan_hari: Number(jadwalPupukSusulan) > 0 ? Number(jadwalPupukSusulan) : null,
          jadwal_petik_hari: intervalPetik,
          jadwal_penyiraman_hari: Number(jadwalPenyiraman) > 0 ? Number(jadwalPenyiraman) : null,
        })
        .eq("id", siklusId);
      if (error) throw error;
          setFeedback({ jenis: "berhasil", pesan: "Pengaturan siklus berhasil disimpan." });
        } catch (e) {
          setFeedback({ jenis: "gagal", pesan: `Pengaturan gagal disimpan: ${getErrMsg(e, "Terjadi kesalahan.")}` });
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
      {feedback ? (
        <View
          accessibilityRole="alert"
          style={[styles.feedback, feedback.jenis === "berhasil" ? styles.feedbackBerhasil : styles.feedbackGagal]}
        >
          <Text style={styles.feedbackText}>
            {feedback.jenis === "berhasil" ? "✓ " : "⚠ "}{feedback.pesan}
          </Text>
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator size="large" color={warna.primary} />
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
            onChangeText={(value) => {
              setPctCadangan(value);
              setFeedback(null);
            }}
            keyboardType="numeric"
          />
          <Text style={styles.label}>Batas maksimal dana pemeliharaan (Rp)</Text>
          <TextInput
            style={styles.input}
            value={batasCadanganStr}
            onChangeText={(t) => {
              setBatasCadanganStr(formatInputRibuan(t));
              setFeedback(null);
            }}
            keyboardType="numeric"
          />
          <Text style={styles.muted}>
            Sebelum hak modal seluruhnya dialokasikan, cadangan memakai persentase di atas hingga batas saldo.
            Pembagian laba tetap 40% pemilik modal : 60% pengelola (sesuai MoU).
          </Text>
          <Text style={styles.label}>Cadangan setelah hak modal teralokasi</Text>
          <TouchableOpacity style={styles.backBtn} onPress={() => setCadanganNominal(v => !v)}>
            <Text style={styles.backBtnText}>{cadanganNominal ? "Nominal per periode · Ubah ke persentase" : "Persentase · Ubah ke nominal"}</Text>
          </TouchableOpacity>
          {cadanganNominal ? <>
            <Text style={styles.label}>Maksimal nominal per periode (Rp)</Text>
            <TextInput style={styles.input} value={cadanganSetelahStr} keyboardType="numeric"
              onChangeText={t => setCadanganSetelahStr(formatInputRibuan(t))} />
          </> : null}
          <Text style={styles.muted}>Pengaturan berlaku per siklus. Batas saldo tetap berlaku. Bawaan nominal Rp1.000.000.</Text>

          <Text style={styles.sectionTitle}>Jadwal Aktivitas (hari setelah tanam)</Text>
          <Text style={styles.muted}>
            Pengingat dihitung otomatis dari aktivitas serupa terakhir; bila belum ada aktivitas, dihitung dari tanggal pindah tanam (HST).
          </Text>
          <Text style={styles.label}>Kocor (hari)</Text>
          <TextInput
            style={styles.input}
            value={jadwalKocor}
            onChangeText={(value) => {
              setJadwalKocor(value);
              setFeedback(null);
            }}
            keyboardType="numeric"
            placeholder="Contoh: 7"
          />
          <Text style={styles.muted}>Setiap {jadwalKocor} hari (default: 7)</Text>

          <Text style={styles.label}>Semprot Darurat - Hama/Penyakit (hari)</Text>
          <TextInput
            style={styles.input}
            value={jadwalSemprotDarurat}
            onChangeText={(value) => {
              setJadwalSemprotDarurat(value);
              setFeedback(null);
            }}
            keyboardType="numeric"
            placeholder="Contoh: 3"
          />
          <Text style={styles.muted}>Setiap {jadwalSemprotDarurat} hari (default: 3) - untuk kondisi gawat</Text>

          <Text style={styles.label}>Semprot Nutrisi (hari)</Text>
          <TextInput
            style={styles.input}
            value={jadwalSemprotNutrisi}
            onChangeText={(value) => {
              setJadwalSemprotNutrisi(value);
              setFeedback(null);
            }}
            keyboardType="numeric"
            placeholder="Contoh: 10"
          />
          <Text style={styles.muted}>Setiap {jadwalSemprotNutrisi} hari (default: 10)</Text>

          <Text style={styles.label}>Pupuk Susulan (hari)</Text>
          <TextInput
            style={styles.input}
            value={jadwalPupukSusulan}
            onChangeText={(value) => {
              setJadwalPupukSusulan(value);
              setFeedback(null);
            }}
            keyboardType="numeric"
            placeholder="Contoh: 7"
          />
          <Text style={styles.muted}>Setiap {jadwalPupukSusulan} hari (default: 7)</Text>

          <Text style={styles.label}>Panen / Petik (hari sejak petikan terakhir)</Text>
          <TextInput
            style={styles.input}
            value={jadwalPetik}
            onChangeText={(value) => {
              setJadwalPetik(value);
              setFeedback(null);
            }}
            keyboardType="numeric"
            placeholder="Contoh: 5"
          />
          <Text style={styles.muted}>
            Setiap {jadwalPetik || "5"} hari (default: 5). Pengingat mulai setelah petikan pertama tercatat.
          </Text>

          <Text style={styles.label}>Penyiraman / Irigasi (hari, opsional)</Text>
          <TextInput
            style={styles.input}
            value={jadwalPenyiraman}
            onChangeText={(value) => {
              setJadwalPenyiraman(value.replace(/\D/g, ""));
              setFeedback(null);
            }}
            keyboardType="numeric"
            placeholder="Kosongkan untuk nonaktif"
          />
          <Text style={styles.muted}>
            {jadwalPenyiraman
              ? `Setiap ${jadwalPenyiraman} hari — diingat bila sudah lewat jadwal.`
              : "Nonaktif. Isi jumlah hari untuk mengaktifkan pengingat penyiraman."}
          </Text>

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
    backgroundColor: warna.hijauPucat,
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: warna.hijauTua },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: warna.hijauTua, marginTop: 16 },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
    gap: 6,
  },
  label: { fontSize: 14, color: warna.teksPudar, marginTop: 6 },
  muted: { fontSize: 13, color: warna.teksPudar2, marginTop: 4 },
  feedback: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    marginVertical: 6,
  },
  feedbackBerhasil: { backgroundColor: warna.hijauPucat, borderColor: warna.hijau },
  feedbackGagal: { backgroundColor: warna.merahMuda, borderColor: warna.merah },
  feedbackText: { color: warna.teks, fontSize: 15, fontWeight: "600" },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: warna.abu_FAFAFA,
  },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: warna.hijauTua,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: warna.putih, fontSize: 16, fontWeight: "700" },
});
