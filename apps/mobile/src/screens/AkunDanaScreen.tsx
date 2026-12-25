import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { hitungSemuaSaldoAkun, type SaldoAkun } from "../lib/akun";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId } from "../lib/utils";

const JENIS_LABEL: Record<"kas" | "bank" | "ewallet", string> = {
  kas: "Kas Tunai",
  bank: "Rekening Bank",
  ewallet: "E-Wallet",
};
const JENIS_LIST = ["kas", "bank", "ewallet"] as const;

export default function AkunDanaScreen({ onBack }: { onBack: () => void }) {
  const [loading, setLoading] = useState(true);
  const [daftar, setDaftar] = useState<SaldoAkun[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [nama, setNama] = useState("");
  const [jenis, setJenis] = useState<"kas" | "bank" | "ewallet">("kas");
  const [saldoAwalStr, setSaldoAwalStr] = useState("");
  const [aktif, setAktif] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rincianAkunId, setRincianAkunId] = useState<string | null>(null);
  const [rincian, setRincian] = useState<{ masuk: any[]; keluar: any[] } | null>(null);
  const [rincianLoading, setRincianLoading] = useState(false);

  async function toggleRincian(akunId: string) {
    if (rincianAkunId === akunId) {
      setRincianAkunId(null);
      setRincian(null);
      return;
    }
    setRincianAkunId(akunId);
    setRincian(null);
    setRincianLoading(true);
    try {
      const [{ data: m }, { data: k }] = await Promise.all([
        supabase
          .from("kas_masuk")
          .select("id, tanggal, jumlah, metode, sumber, keterangan")
          .eq("akun_id", akunId)
          .is("deleted_at", null)
          .order("tanggal", { ascending: false })
          .limit(15),
        supabase
          .from("pengeluaran")
          .select("id, tanggal, total, kategori, barang_jasa, sumber_dana")
          .eq("akun_id", akunId)
          .order("tanggal", { ascending: false })
          .limit(15),
      ]);
      setRincian({ masuk: m ?? [], keluar: k ?? [] });
    } catch {
      setRincian({ masuk: [], keluar: [] });
    } finally {
      setRincianLoading(false);
    }
  }

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      setDaftar(await hitungSemuaSaldoAkun());
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal memuat akun dana."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muatData();
  }, [muatData]);

  function bukaForm(a?: SaldoAkun) {
    setEditId(a?.id ?? null);
    setNama(a?.nama ?? "");
    setJenis(a?.jenis ?? "kas");
    setSaldoAwalStr(a ? formatInputRibuan(String(a.saldo_awal)) : "");
    setAktif(a?.aktif ?? true);
    setShowForm(true);
  }

  async function simpan() {
    if (!nama.trim()) {
      Alert.alert("Validasi", "Nama akun wajib diisi.");
      return;
    }
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const payload = {
        nama: nama.trim(),
        jenis,
        saldo_awal: Number(saldoAwalStr.replace(/\D/g, "") || "0"),
        aktif,
        updated_by: penggunaId,
      };
      const { error } = editId
        ? await supabase.from("akun_dana").update(payload).eq("id", editId)
        : await supabase.from("akun_dana").insert({ ...payload, created_by: penggunaId });
      if (error) throw error;
      setShowForm(false);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan akun."));
    } finally {
      setSaving(false);
    }
  }

  async function hapus(a: SaldoAkun) {
    Alert.alert("Hapus akun?", `${a.nama} akan dinonaktifkan (data transaksi tetap tersimpan).`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Nonaktifkan",
        style: "destructive",
        onPress: async () => {
          try {
            const { error } = await supabase
              .from("akun_dana")
              .update({ aktif: false, deleted_at: new Date().toISOString() })
              .eq("id", a.id);
            if (error) throw error;
            await muatData();
          } catch (e) {
            Alert.alert("Gagal", getErrMsg(e, "Gagal menonaktifkan akun."));
          }
        },
      },
    ]);
  }

  const totalKas = daftar.filter((a) => a.aktif).reduce((acc, a) => acc + a.saldo, 0);

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Akun Dana</Text>
      <Text style={styles.muted}>
        Saldo berjalan = saldo awal + kas masuk − pengeluaran. Nomor rekening tidak disimpan — cukup nama
        akun (mis. "Kas Kecil", "BCA Usaha").
      </Text>

      {loading ? (
        <ActivityIndicator size="large" color="#1B5E20" />
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.muted}>Total Saldo Semua Akun Aktif</Text>
            <Text style={styles.totalSaldo}>{formatRupiah(totalKas)}</Text>
          </View>

          {daftar.map((a) => (
            <View key={a.id} style={[styles.card, !a.aktif && { opacity: 0.55 }]}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={styles.value}>{a.nama}</Text>
                <View style={styles.jenisBadge}>
                  <Text style={styles.jenisText}>{JENIS_LABEL[a.jenis] ?? a.jenis}</Text>
                </View>
              </View>
              {!a.aktif ? <Text style={[styles.muted, { color: "#C62828" }]}>Nonaktif</Text> : null}
              <Text style={styles.muted}>Saldo awal: {formatRupiah(a.saldo_awal)}</Text>
              <Text style={styles.muted}>
                Masuk: {formatRupiah(a.totalMasuk)} · Keluar: {formatRupiah(a.totalKeluar)}
              </Text>
              <Text style={[styles.muted, { fontWeight: "700", color: a.saldo < 0 ? "#C62828" : "#1B5E20" }]}>
                Saldo sekarang: {formatRupiah(a.saldo)}
              </Text>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { flex: 1 }]}
                  onPress={() => toggleRincian(a.id)}
                >
                  <Text style={styles.secondaryBtnText}>
                    {rincianAkunId === a.id ? "Tutup Rincian" : "Rincian"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => bukaForm(a)}>
                  <Text style={styles.secondaryBtnText}>Ubah</Text>
                </TouchableOpacity>
                {a.aktif ? (
                  <TouchableOpacity style={[styles.secondaryBtn, { flex: 1, borderColor: "#C62828" }]} onPress={() => hapus(a)}>
                    <Text style={[styles.secondaryBtnText, { color: "#C62828" }]}>Nonaktifkan</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {rincianAkunId === a.id ? (
                <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: "#E0E0E0", paddingTop: 8 }}>
                  {rincianLoading ? (
                    <ActivityIndicator size="small" color="#1B5E20" />
                  ) : (
                    <>
                      <Text style={[styles.muted, { fontWeight: "700" }]}>Kas Masuk (terakhir)</Text>
                      {(rincian?.masuk ?? []).length === 0 ? (
                        <Text style={styles.muted}>Belum ada.</Text>
                      ) : (
                        rincian!.masuk.map((m) => (
                          <Text key={m.id} style={styles.muted}>
                            + {formatRupiah(Number(m.jumlah))} · {m.tanggal} · {m.metode ?? "-"} · {m.keterangan ?? m.sumber}
                          </Text>
                        ))
                      )}
                      <Text style={[styles.muted, { fontWeight: "700", marginTop: 6 }]}>Pengeluaran (terakhir)</Text>
                      {(rincian?.keluar ?? []).length === 0 ? (
                        <Text style={styles.muted}>Belum ada.</Text>
                      ) : (
                        rincian!.keluar.map((k) => (
                          <Text key={k.id} style={styles.muted}>
                            − {formatRupiah(Number(k.total))} · {k.tanggal} · {k.barang_jasa ?? k.kategori}
                          </Text>
                        ))
                      )}
                    </>
                  )}
                </View>
              ) : null}
            </View>
          ))}

          <TouchableOpacity style={[styles.primaryBtn, { marginTop: 8 }]} onPress={() => bukaForm()}>
            <Text style={styles.primaryBtnText}>+ Tambah Akun</Text>
          </TouchableOpacity>
        </>
      )}

      <Modal visible={showForm} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalCard}>
            <Text style={styles.sectionTitle}>{editId ? "Ubah Akun" : "Tambah Akun"}</Text>
            <Text style={styles.label}>Nama Akun</Text>
            <TextInput
              style={styles.input}
              value={nama}
              onChangeText={setNama}
              placeholder="Contoh: Kas Kecil / BCA Usaha"
            />
            <Text style={[styles.label, { marginTop: 10 }]}>Jenis</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {JENIS_LIST.map((j) => (
                <TouchableOpacity
                  key={j}
                  style={[styles.chip, jenis === j && styles.chipActive]}
                  onPress={() => setJenis(j)}
                >
                  <Text style={[styles.chipText, jenis === j && styles.chipTextActive]}>
                    {JENIS_LABEL[j]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.label, { marginTop: 10 }]}>Saldo Awal (Rp)</Text>
            <TextInput
              style={styles.input}
              value={saldoAwalStr}
              onChangeText={(t) => setSaldoAwalStr(formatInputRibuan(t))}
              placeholder="0"
              keyboardType="numeric"
            />
            <TouchableOpacity
              style={[styles.chip, aktif && styles.chipActive, { marginTop: 12, alignSelf: "flex-start" }]}
              onPress={() => setAktif((v) => !v)}
            >
              <Text style={[styles.chipText, aktif && styles.chipTextActive]}>
                {aktif ? "Aktif" : "Nonaktif"}
              </Text>
            </TouchableOpacity>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: "#757575" }]}
                onPress={() => setShowForm(false)}
              >
                <Text style={[styles.secondaryBtnText, { color: "#424242" }]}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: "#2E7D32", opacity: saving ? 0.6 : 1 }]}
                onPress={simpan}
                disabled={saving}
              >
                <Text style={[styles.secondaryBtnText, { color: "#FFFFFF" }]}>
                  {saving ? "Menyimpan..." : "Simpan"}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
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
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1B5E20", marginTop: 4 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    gap: 4,
  },
  value: { fontSize: 17, fontWeight: "600", color: "#212121" },
  muted: { fontSize: 14, color: "#616161" },
  totalSaldo: { fontSize: 24, fontWeight: "800", color: "#1B5E20" },
  jenisBadge: { backgroundColor: "#E3F2FD", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  jenisText: { fontSize: 12, fontWeight: "700", color: "#1565C0" },
  secondaryBtn: {
    minHeight: 44,
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#2E7D32",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { color: "#2E7D32", fontSize: 15, fontWeight: "700" },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: "#1B5E20",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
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
    gap: 6,
  },
  label: { fontSize: 13, fontWeight: "600", color: "#374151" },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: "#FAFAFA",
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    backgroundColor: "#FFFFFF",
  },
  chipActive: { backgroundColor: "#1B5E20", borderColor: "#1B5E20" },
  chipText: { fontSize: 13, fontWeight: "600", color: "#424242" },
  chipTextActive: { color: "#FFFFFF" },
});
