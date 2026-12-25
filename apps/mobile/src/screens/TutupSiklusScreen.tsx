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
import {
  BASIS_PERSEN,
  DEFAULT_PEMBAGIAN_PEMILIK_BPS,
  DEFAULT_PEMBAGIAN_PENGELOLA_BPS,
} from "@cabai/core";
import { formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId } from "../lib/utils";

interface RingkasanTutup {
  siklusId: string;
  siklusNama: string;
  kebutuhanModal: number;
  piutangBelumLunas: number;
  absensiBelumLunas: number;
  saldoCadangan: number;
  totalLabaPeriode: number;
  sisaModalSebelum: number;
}

export default function TutupSiklusScreen({ onBack, siklusId: siklusIdProp }: { onBack: () => void; siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [langkah, setLangkah] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [opsiStok, setOpsiStok] = useState<"pakai_berikut" | "beli_pengelola">("pakai_berikut");
  const [data, setData] = useState<RingkasanTutup | null>(null);

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      let s: { id: string; nama: string; kebutuhan_modal: number } | null = null;
      if (siklusIdProp) {
        const { data: siklusList } = await supabase
          .from("siklus")
          .select("id, nama, kebutuhan_modal")
          .eq("id", siklusIdProp)
          .is("ditutup_at", null)
          .limit(1);
        s = siklusList?.[0] ?? null;
      }
      if (!s) {
        const { data: siklusList } = await supabase
          .from("siklus")
          .select("id, nama, kebutuhan_modal")
          .is("ditutup_at", null)
          .order("created_at", { ascending: false })
          .limit(1);
        s = siklusList?.[0] ?? null;
      }

      if (!s) {
        setData(null);
        return;
      }

      const [{ data: piu }, { data: pekerjas }, { data: cad }, { data: per }] = await Promise.all([
        supabase.from("penjualan_piutang").select("id").eq("status", "belum"),
        supabase.from("pekerja").select("id").eq("siklus_id", s.id).is("deleted_at", null),
        supabase
          .from("cadangan_mutasi")
          .select("saldo_sesudah")
          .eq("siklus_id", s.id)
          .order("created_at", { ascending: false })
          .limit(1),
        supabase
          .from("periode")
          .select("laba_periode, sisa_modal")
          .eq("siklus_id", s.id)
          .order("nomor", { ascending: false }),
      ]);

      let absBelum = 0;
      const pIds = (pekerjas ?? []).map((p) => p.id);
      if (pIds.length > 0) {
        const { data: abs } = await supabase
          .from("absensi")
          .select("id")
          .in("pekerja_id", pIds)
          .eq("status_bayar", "belum");
        absBelum = (abs ?? []).length;
      }

      const totalLabaPeriode = (per ?? []).reduce((a, r) => a + Number(r.laba_periode), 0);
      const sisaModalSebelum = per?.[0] ? Number(per[0].sisa_modal) : Number(s.kebutuhan_modal);

      setData({
        siklusId: s.id,
        siklusNama: s.nama,
        kebutuhanModal: Number(s.kebutuhan_modal),
        piutangBelumLunas: (piu ?? []).length,
        absensiBelumLunas: absBelum,
        saldoCadangan: Number(cad?.[0]?.saldo_sesudah ?? 0),
        totalLabaPeriode,
        sisaModalSebelum,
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

  async function kunciSiklus() {
    if (!data) return;
    Alert.alert(
      "Kunci Siklus?",
      "Data tidak bisa diubah setelah ini. Siklus akan berstatus ditutup.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Kunci",
          style: "destructive",
          onPress: async () => {
            setSaving(true);
            try {
              const penggunaId = await getPenggunaId();
              const { error } = await supabase
                .from("siklus")
                .update({
                  status: "ditutup",
                  ditutup_at: new Date().toISOString(),
                  ditutup_oleh: penggunaId,
                })
                .eq("id", data.siklusId);
              if (error) throw error;
              Alert.alert("Berhasil", "Siklus telah ditutup dan dikunci.");
              onBack();
            } catch (e) {
              Alert.alert("Gagal", getErrMsg(e, "Gagal menutup siklus."));
            } finally {
              setSaving(false);
            }
          },
        },
      ],
    );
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

  const cadanganUntukModal = Math.min(data.saldoCadangan, data.sisaModalSebelum);
  const cadanganSisa = data.saldoCadangan - cadanganUntukModal;
  const sisaModalAkhir = data.sisaModalSebelum - cadanganUntukModal;
  const labaBersih = sisaModalAkhir === 0 ? data.totalLabaPeriode + cadanganSisa : 0;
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
        <Text style={styles.label}>Siklus Aktif</Text>
        <Text style={styles.value}>{data.siklusNama}</Text>
      </View>

      {langkah === 1 && (
        <View style={styles.card}>
          <Text style={styles.value}>1. Cek Kelengkapan</Text>
          <Text style={styles.muted}>Piutang belum lunas: {data.piutangBelumLunas}</Text>
          <Text style={styles.muted}>Upah pekerja belum lunas: {data.absensiBelumLunas}</Text>
        </View>
      )}

      {langkah === 2 && (
        <View style={styles.card}>
          <Text style={styles.value}>2. Sisa Pupuk & Obat (MoU 11 ayat 2)</Text>
          <TouchableOpacity
            style={[styles.chip, opsiStok === "pakai_berikut" && styles.chipActive]}
            onPress={() => setOpsiStok("pakai_berikut")}
          >
            <Text style={[styles.chipText, opsiStok === "pakai_berikut" && styles.chipTextActive]}>
              Dipakai siklus berikutnya (kesepakatan tertulis)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.chip, opsiStok === "beli_pengelola" && styles.chipActive]}
            onPress={() => setOpsiStok("beli_pengelola")}
          >
            <Text style={[styles.chipText, opsiStok === "beli_pengelola" && styles.chipTextActive]}>
              Dibeli Pengelola (80% segel utuh / 50% terbuka)
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {langkah === 3 && (
        <View style={styles.card}>
          <Text style={styles.value}>3. Kas & Cadangan</Text>
          <Text style={styles.muted}>
            Saldo dana pemeliharaan: {formatRupiah(data.saldoCadangan)}
          </Text>
          <Text style={styles.muted}>
            Akumulasi laba periode: {formatRupiah(data.totalLabaPeriode)}
          </Text>
        </View>
      )}

      {langkah === 4 && (
        <View style={styles.card}>
          <Text style={styles.value}>4. Pengembalian Modal dari Sisa Cadangan</Text>
          <Text style={styles.muted}>
            Sisa modal sebelum tutup: {formatRupiah(data.sisaModalSebelum)}
          </Text>
          <Text style={styles.muted}>
            Cadangan dipakai untuk modal: {formatRupiah(cadanganUntukModal)}
          </Text>
          <Text style={styles.muted}>Sisa modal akhir: {formatRupiah(sisaModalAkhir)}</Text>
        </View>
      )}

      {langkah === 5 && (
        <View style={styles.card}>
          <Text style={styles.value}>5. Laba Bersih & Pembagian (40:60)</Text>
          <Text style={styles.muted}>Laba bersih dibagi: {formatRupiah(labaBersih)}</Text>
          <Text style={styles.muted}>Bagian Pengelola (60%): {formatRupiah(bagianPengelola60)}</Text>
          <Text style={styles.muted}>
            Bagian Pemilik Modal (40%): {formatRupiah(bagianPemilik40)}
          </Text>
          {Platform.OS === "web" && typeof window !== "undefined" ? (
            <TouchableOpacity
              style={[styles.cancelBtn, { marginTop: 8 }]}
              onPress={() => window.print()}
            >
              <Text style={styles.cancelBtnText}>Cetak / Simpan PDF Laporan</Text>
            </TouchableOpacity>
          ) : null}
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
});
