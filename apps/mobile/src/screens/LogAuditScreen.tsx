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
  record_id: string;
  aksi: string;
  sebelum: any;
  sesudah: any;
  oleh: string | null;
  waktu: string;
}

export default function LogAuditScreen({ onBack }: { onBack: () => void }) {
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [csvText, setCsvText] = useState<string | null>(null);
  const [namaMap, setNamaMap] = useState<Record<string, string>>({});
  const [filterAksi, setFilterAksi] = useState<string>("semua");

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data, error }, { data: users }] = await Promise.all([
        supabase
          .from("audit_log")
          .select("id, tabel, record_id, aksi, sebelum, sesudah, oleh, waktu")
          .order("waktu", { ascending: false })
          .limit(200),
        supabase.from("pengguna").select("id, nama"),
      ]);
      if (error) throw error;
      setLogs(data ?? []);
      const map: Record<string, string> = {};
      (users ?? []).forEach((u: any) => {
        map[u.id] = u.nama;
      });
      setNamaMap(map);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal memuat log audit."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const logsTampil = filterAksi === "semua" ? logs : logs.filter((l) => l.aksi === filterAksi);

  function eksporCsv() {
    const header = "ID;Tabel;Record ID;Aksi;Sebelum;Sesudah;Oleh;Waktu";
    const rows = logsTampil.map((l) =>
      `${l.id};${l.tabel};${l.record_id};${l.aksi};` +
      `${JSON.stringify(l.sebelum ?? {}).replace(/;/g, ",")};` +
      `${JSON.stringify(l.sesudah ?? {}).replace(/;/g, ",")};` +
      `${(l.oleh && namaMap[l.oleh]) || l.oleh || "-"};${l.waktu}`
    );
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

      <View style={styles.card}>
        <Text style={styles.label}>Siklus Aktif</Text>
        <Text style={styles.value}>Semua siklus (audit log bersifat global)</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Yang diaudit:</Text>
        <Text style={styles.muted}>
          • Semua perubahan data (create, update, soft_delete)
        </Text>
        <Text style={styles.muted}>
          • Penguncian siklus dan perubahan peran
        </Text>
        <Text style={styles.muted}>
          • Koreksi data (entry pembalik)
        </Text>
        <Text style={styles.muted}>
          • Generate dokumen PDF (kuitansi, berita acara, laporan)
        </Text>
        <Text style={styles.muted}>
          • Data sebelum dan sesudah tersimpan untuk transparansi
        </Text>
      </View>

      <TouchableOpacity style={styles.primaryBtn} onPress={eksporCsv}>
        <Text style={styles.primaryBtnText}>Ekspor CSV ({logsTampil.length} baris, pemisah ;)</Text>
      </TouchableOpacity>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {["semua", "create", "update", "soft_delete"].map((ak) => {
          const aktif = filterAksi === ak;
          return (
            <TouchableOpacity
              key={ak}
              onPress={() => setFilterAksi(ak)}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: aktif ? "#1B5E20" : "#D1D5DB",
                backgroundColor: aktif ? "#1B5E20" : "#FFFFFF",
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: "600", color: aktif ? "#FFFFFF" : "#374151" }}>
                {ak === "semua" ? "Semua" : ak}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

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
        <>
          <Text style={styles.label}>
            {logs.length} catatan terakhir (urut dari terbaru)
          </Text>
          {logs.map((l) => (
            <View key={l.id} style={styles.card}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={styles.value}>
                  {l.tabel}
                </Text>
                <View style={[
                  styles.aksiBadge,
                  l.aksi === "create" ? styles.aksiCreate :
                  l.aksi === "update" ? styles.aksiUpdate :
                  l.aksi === "soft_delete" ? styles.aksiDelete :
                  l.aksi === "kunci" ? styles.aksiKunci :
                  l.aksi === "generate" ? styles.aksiGenerate :
                  styles.aksiLain
                ]}>
                  <Text style={styles.aksiText}>{l.aksi.toUpperCase()}</Text>
                </View>
              </View>
              <Text style={styles.muted}>
                📅 {l.waktu}
              </Text>
              <Text style={styles.muted}>
                🔑 ID: {l.record_id}
              </Text>
              {l.oleh ? (
                <Text style={styles.muted}>
                  👤 Oleh: {namaMap[l.oleh] ?? l.oleh}
                </Text>
              ) : null}
              {l.tabel === "dokumen" && l.sesudah?.jenis ? (
                <Text style={styles.muted}>
                  📄 Dokumen: {String(l.sesudah.jenis).replace(/_/g, " ")}
                </Text>
              ) : null}
            </View>
          ))}
        </>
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
  aksiBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    minWidth: 50,
    alignItems: "center",
  },
  aksiCreate: { backgroundColor: "#E8F5E9" },
  aksiUpdate: { backgroundColor: "#FFF3E0" },
  aksiDelete: { backgroundColor: "#FFEBEE" },
  aksiKunci: { backgroundColor: "#E3F2FD" },
  aksiGenerate: { backgroundColor: "#F3E5F5" },
  aksiLain: { backgroundColor: "#F5F5F5" },
  aksiText: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5, color: "#424242" },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: "#2E7D32",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
