import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { getErrMsg } from "../lib/utils";
import { warna } from "../lib/tema";

interface PetikanRow {
  id: string;
  tanggal: string;
  kg: number;
  harga_per_kg: number;
  omzet: number;
  grade: string | null;
}

function formatHarga(n: number): string {
  return `Rp${Math.round(n).toLocaleString("id-ID")}`;
}

export default function GrafikScreen({
  onBack,
  siklusId,
}: {
  onBack: () => void;
  siklusId: string | null;
}) {
  const [loading, setLoading] = useState(true);
  const [siklusNama, setSiklusNama] = useState("");
  const [data, setData] = useState<PetikanRow[]>([]);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const kolom = "id, nama";
      let s: { id: string; nama: string } | null = null;
      if (siklusId) {
        const { data: list } = await supabase
          .from("siklus")
          .select(kolom)
          .eq("id", siklusId)
          .is("ditutup_at", null)
          .limit(1);
        s = list?.[0] ?? null;
      }
      if (!s) s = await fetchSiklusAktif(kolom);
      if (!s) {
        setData([]);
        setSiklusNama("");
        return;
      }
      setSiklusNama(s.nama);

      const { data: rows, error } = await supabase
        .from("petikan")
        .select("id, tanggal, kg, harga_per_kg, omzet, grade")
        .eq("siklus_id", s.id)
        .order("tanggal", { ascending: true });
      if (error) throw error;
      setData(
        (rows ?? []).map((r: any) => ({
          id: r.id,
          tanggal: r.tanggal,
          kg: Number(r.kg),
          harga_per_kg: Number(r.harga_per_kg),
          omzet: Number(r.omzet),
          grade: r.grade,
        })),
      );
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal memuat data harga jual."));
    } finally {
      setLoading(false);
    }
  }, [siklusId]);

  useEffect(() => {
    muat();
  }, [muat]);

  const statistik = (() => {
    if (data.length === 0) return null;
    const hargas = data.map((d) => d.harga_per_kg);
    const totalKg = data.reduce((a, d) => a + d.kg, 0);
    const tertimbang = data.reduce((a, d) => a + d.harga_per_kg * d.kg, 0);
    return {
      rataRata: hargas.reduce((a, b) => a + b, 0) / hargas.length,
      tertimbang: totalKg > 0 ? tertimbang / totalKg : 0,
      min: Math.min(...hargas),
      max: Math.max(...hargas),
      terakhir: data[data.length - 1].harga_per_kg,
      count: data.length,
    };
  })();

  const maxHarga = Math.max(...data.map((d) => d.harga_per_kg), 1);

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Grafik Harga Jual per Kg</Text>

      {siklusNama ? (
        <View style={styles.card}>
          <Text style={styles.label}>Siklus Aktif</Text>
          <Text style={styles.value}>{siklusNama}</Text>
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator size="large" color={warna.primary} />
      ) : data.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Belum ada data petikan untuk digambar.</Text>
        </View>
      ) : (
        <>
          {statistik && (
            <View style={styles.card}>
              <Text style={styles.label}>Ringkasan ({statistik.count} petikan)</Text>
              <View style={styles.statGrid}>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Rata-rata</Text>
                  <Text style={styles.statValue}>{formatHarga(statistik.rataRata)}</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Tertimbang kg</Text>
                  <Text style={styles.statValue}>{formatHarga(statistik.tertimbang)}</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Terendah</Text>
                  <Text style={styles.statValue}>{formatHarga(statistik.min)}</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Tertinggi</Text>
                  <Text style={styles.statValue}>{formatHarga(statistik.max)}</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Terakhir</Text>
                  <Text style={styles.statValue}>{formatHarga(statistik.terakhir)}</Text>
                </View>
              </View>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.label}>Harga per kg per petikan</Text>
            <View style={{ gap: 8, marginTop: 6 }}>
              {data.map((d) => {
                const lebarPct = Math.max(6, Math.round((d.harga_per_kg / maxHarga) * 100));
                return (
                  <View key={d.id} style={{ gap: 2 }}>
                    <Text style={styles.barLabel}>
                      {d.tanggal.slice(5)} · {formatHarga(d.harga_per_kg)}/kg · {d.kg} kg
                      {d.grade ? ` · ${d.grade}` : ""}
                    </Text>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${lebarPct}%` }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Omzet per petikan</Text>
            <View style={{ gap: 8, marginTop: 6 }}>
              {(() => {
                const maxOmzet = Math.max(...data.map((d) => d.omzet), 1);
                return data.slice(-15).map((d) => {
                  const lebarPct = Math.max(6, Math.round((d.omzet / maxOmzet) * 100));
                  return (
                    <View key={d.id} style={{ gap: 2 }}>
                      <Text style={styles.barLabel}>
                        {d.tanggal.slice(5)} · {formatRupiah(d.omzet)}
                      </Text>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFillOmzet, { width: `${lebarPct}%` }]} />
                      </View>
                    </View>
                  );
                });
              })()}
            </View>
          </View>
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
    backgroundColor: warna.hijauPucat,
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: warna.hijauTua },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: warna.hijauTua },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  label: { fontSize: 14, color: warna.teksPudar, fontWeight: "600" },
  value: { fontSize: 16, fontWeight: "600", color: warna.teks, marginTop: 4 },
  muted: { fontSize: 14, color: warna.teksPudar2 },
  statGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  statItem: {
    flexGrow: 1,
    flexBasis: "30%",
    backgroundColor: warna.latar,
    borderRadius: 8,
    padding: 10,
  },
  statLabel: { fontSize: 12, color: warna.teksPudar2 },
  statValue: { fontSize: 15, fontWeight: "700", color: warna.teks, marginTop: 2 },
  barLabel: { fontSize: 13, color: warna.teksLembut, fontWeight: "500" },
  barTrack: {
    height: 12,
    backgroundColor: warna.hijauPucat,
    borderRadius: 6,
    overflow: "hidden",
  },
  barFill: { height: 12, backgroundColor: warna.hijau, borderRadius: 6 },
  barFillOmzet: { height: 12, backgroundColor: warna.biru, borderRadius: 6 },
});
