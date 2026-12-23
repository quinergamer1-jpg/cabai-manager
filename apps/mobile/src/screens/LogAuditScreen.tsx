import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../lib/supabase";
import { getErrMsg } from "../lib/utils";

interface AuditRow {
  id: number;
  tabel: string;
  aksi: string;
  waktu: string;
}

export default function LogAuditScreen({ onBack }: { onBack: () => void }) {
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [csvText, setCsvText] = useState<string | null>(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("audit_log")
        .select("id, tabel, aksi, waktu")
        .order("waktu", { ascending: false })
        .limit(50);
      if (error) throw error;
      setLogs(data ?? []);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal memuat log audit."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  function eksporCsv() {
    const header = "id;tabel;aksi;waktu";
    const rows = logs.map((l) => `${l.id};${l.tabel};${l.aksi};${l.waktu}`);
    const isi = [header, ...rows].join("\n");
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const blob = new Blob([isi], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      setCsvText(isi);
    }
  }

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>
      <Text style={styles.sectionTitle}>Log Audit & Ekspor CSV</Text>

      <TouchableOpacity style={styles.primaryBtn} onPress={eksporCsv}>
        <Text style={styles.primaryBtnText}>Ekspor CSV (pemisah ;)</Text>
      </TouchableOpacity>

      {csvText ? (
        <View style={styles.card}>
          <Text style={styles.label}>Salin CSV:</Text>
          <Text style={styles.muted} selectable>
            {csvText}
          </Text>
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator size="large" color="#1B5E20" />
      ) : logs.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Belum ada catatan log audit.</Text>
        </View>
      ) : (
        logs.map((l) => (
          <View key={l.id} style={styles.card}>
            <Text style={styles.value}>
              {l.tabel} · {l.aksi}
            </Text>
            <Text style={styles.muted}>{l.waktu}</Text>
          </View>
        ))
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
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1B5E20" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  label: { fontSize: 14, color: "#616161", fontWeight: "600" },
  value: { fontSize: 16, fontWeight: "600", color: "#212121" },
  muted: { fontSize: 13, color: "#757575", marginTop: 4 },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: "#2E7D32",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
