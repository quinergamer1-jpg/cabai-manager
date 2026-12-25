import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { TtdCanvas } from "../components/TtdCanvas";
import { formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { getErrMsg } from "../lib/utils";

interface TtdPekerjaLinkScreenProps {
  pekerjaId: string;
}

interface AbsensiBelumRow {
  id: string;
  tanggal: string;
  kegiatan: string | null;
  jumlah_hari: number;
  upah: number;
}

export default function TtdPekerjaLinkScreen({ pekerjaId }: TtdPekerjaLinkScreenProps) {
  const [loading, setLoading] = useState(true);
  const [namaPekerja, setNamaPekerja] = useState("Pekerja");
  const [items, setItems] = useState<AbsensiBelumRow[]>([]);
  const [paraf, setParaf] = useState("");
  const [ttdData, setTtdData] = useState<string | null>(null);
  const [selesai, setSelesai] = useState(false);
  const [saving, setSaving] = useState(false);

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: pek }, { data: abs }] = await Promise.all([
        supabase.from("pekerja").select("nama").eq("id", pekerjaId).single(),
        supabase
          .from("absensi")
          .select("id, tanggal, kegiatan, jumlah_hari, upah")
          .eq("pekerja_id", pekerjaId)
          .eq("status_bayar", "belum")
          .order("tanggal", { ascending: false }),
      ]);
      if (pek?.nama) {
        setNamaPekerja(pek.nama);
        setParaf(pek.nama);
      }
      setItems((abs ?? []) as AbsensiBelumRow[]);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal memuat data upah pekerja."));
    } finally {
      setLoading(false);
    }
  }, [pekerjaId]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  const totalUpah = items.reduce((a, b) => a + Number(b.upah ?? 0), 0);

  async function simpanTtd() {
    if (items.length === 0) return;
    if (!paraf.trim() && !ttdData) {
      Alert.alert("Wajib", "Silakan tanda tangan di layar atau isi nama lengkap.");
      return;
    }
    setSaving(true);
    try {
      const ids = items.map((i) => i.id);
      const ttdFinal = ttdData
        ? `${paraf.trim() || namaPekerja} [TTD HP Pekerja]`
        : paraf.trim();
      const { error } = await supabase
        .from("absensi")
        .update({ status_bayar: "lunas", ttd_pekerja: ttdFinal })
        .in("id", ids);
      if (error) throw error;
      setSelesai(true);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan tanda tangan."));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1B5E20" />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Konfirmasi & TTD Penerimaan Upah</Text>
      <Text style={styles.subtitle}>Pekerja: {namaPekerja}</Text>

      {selesai ? (
        <View style={styles.card}>
          <Text style={[styles.title, { color: "#1B5E20" }]}>Terima Kasih!</Text>
          <Text style={styles.muted}>
            Tanda tangan penerimaan upah sebesar {formatRupiah(totalUpah)} sudah tercatat lunas.
          </Text>
        </View>
      ) : items.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Tidak ada tagihan upah yang belum dibayar.</Text>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.total}>Total Upah: {formatRupiah(totalUpah)}</Text>
          <Text style={styles.muted}>Rincian ({items.length} catatan):</Text>
          {items.map((it) => (
            <Text key={it.id} style={styles.itemText}>
              • {it.tanggal} · {it.kegiatan ?? "-"} ({it.jumlah_hari} hari) ={" "}
              {formatRupiah(Number(it.upah))}
            </Text>
          ))}

          <Text style={styles.label}>Nama Penerima</Text>
          <TextInput
            style={styles.input}
            value={paraf}
            onChangeText={setParaf}
            placeholder="Nama lengkap"
          />

          <TtdCanvas onChangeSignature={setTtdData} />

          <TouchableOpacity
            style={[styles.btn, saving && { opacity: 0.6 }]}
            onPress={simpanTtd}
            disabled={saving}
          >
            <Text style={styles.btnText}>
              {saving ? "Menyimpan..." : "Konfirmasi & Simpan TTD"}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 32 },
  container: { padding: 20, maxWidth: 480, alignSelf: "center", width: "100%" },
  title: { fontSize: 20, fontWeight: "700", color: "#1B4332", marginBottom: 4 },
  subtitle: { fontSize: 15, fontWeight: "600", color: "#374151", marginBottom: 12 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  total: { fontSize: 18, fontWeight: "700", color: "#1B5E20", marginBottom: 8 },
  muted: { fontSize: 13, color: "#616161", marginBottom: 6 },
  itemText: { fontSize: 13, color: "#212121", marginBottom: 4 },
  label: { fontSize: 13, fontWeight: "600", color: "#374151", marginTop: 12, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  btn: {
    backgroundColor: "#1B5E20",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 14,
  },
  btnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
});
