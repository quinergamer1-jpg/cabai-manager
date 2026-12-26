import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { getErrMsg } from "../lib/utils";
import { konfirmasiSimpan } from "../lib/konfirmasi";

interface PetakRow {
  id: string;
  siklus_id: string;
  nama: string;
  luas_m2: number | null;
  jumlah_tanaman?: number | null;
  lokasi_maps?: string | null;
}

export default function PetakScreen({ onBack, siklusId: siklusIdProp }: { onBack: () => void; siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [siklusId, setSiklusId] = useState<string | null>(null);
  const [petakList, setPetakList] = useState<PetakRow[]>([]);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<PetakRow | null>(null);
  const [nama, setNama] = useState("");
  const [luasStr, setLuasStr] = useState("");
  const [jumlahTanamanStr, setJumlahTanamanStr] = useState("");
  const [lokasiMaps, setLokasiMaps] = useState("");

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      let aktifId = siklusIdProp ?? null;
      if (!aktifId) {
        const aktif = await fetchSiklusAktif<{ id: string }>("id");
        aktifId = aktif?.id ?? null;
      }
      setSiklusId(aktifId);
      if (!aktifId) {
        setPetakList([]);
        return;
      }

      const { data, error } = await supabase
        .from("petak")
        .select("id, siklus_id, nama, luas_m2, jumlah_tanaman, lokasi_maps")
        .eq("siklus_id", aktifId)
        .is("deleted_at", null)
        .order("nama", { ascending: true });
      if (error) throw error;
      setPetakList(data ?? []);
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data petak/lahan."));
    } finally {
      setLoading(false);
    }
  }, [siklusIdProp]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  async function simpan() {
    if (!siklusId) return;
    const trimmed = nama.trim();
    if (!trimmed) {
      Alert.alert("Validasi", "Nama petak/lahan wajib diisi.");
      return;
    }
    const luasNum = luasStr.trim() ? Number(luasStr.replace(",", ".")) : null;
    if (luasNum !== null && (!Number.isFinite(luasNum) || luasNum <= 0)) {
      Alert.alert("Validasi", "Luas lahan (m²) harus lebih dari 0.");
      return;
    }
    const jmlTanaman = jumlahTanamanStr.trim() ? Math.round(Number(jumlahTanamanStr.replace(/\D/g, ""))) : null;
    const mapsClean = lokasiMaps.trim() || null;

    konfirmasiSimpan(
      editing ? "Simpan Perubahan Petak" : "Tambah Petak/Lahan",
      `Nama: ${trimmed}${luasNum ? `\nLuas: ${luasNum} m²` : ""}${jmlTanaman ? `\nJumlah tanaman: ${jmlTanaman}` : ""}${mapsClean ? `\nLokasi/Maps: ${mapsClean}` : ""}`,
      async () => {
        setSaving(true);
        try {
          if (editing) {
            const { error } = await supabase
              .from("petak")
              .update({
                nama: trimmed,
                luas_m2: luasNum,
                jumlah_tanaman: jmlTanaman,
                lokasi_maps: mapsClean,
              })
              .eq("id", editing.id);
            if (error) throw error;
          } else {
            const { error } = await supabase.from("petak").insert({
              siklus_id: siklusId,
              nama: trimmed,
              luas_m2: luasNum,
              jumlah_tanaman: jmlTanaman,
              lokasi_maps: mapsClean,
            });
            if (error) throw error;
          }
          setEditing(null);
          setNama("");
          setLuasStr("");
          setJumlahTanamanStr("");
          setLokasiMaps("");
          setShowModal(false);
          await muatData();
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan petak/lahan."));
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

      <Text style={styles.sectionTitle}>Petak / Lahan</Text>

      {siklusId && (
        <View style={styles.card}>
          <Text style={styles.label}>Siklus Aktif</Text>
          <Text style={styles.value}>ID: {siklusId}</Text>
          <Text style={styles.muted}>
            1 Siklus (proyek/periode tanam) dapat memiliki beberapa Petak/Lahan. Semua data
            pembelian, aktivitas, pekerja, dan panen terikat ke siklus aktif ini.
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#1B5E20" />
          <Text style={styles.muted}>Memuat petak/lahan...</Text>
        </View>
      ) : !siklusId ? (
        <View style={styles.card}>
          <Text style={styles.value}>Belum ada siklus aktif.</Text>
          <Text style={styles.muted}>Buka tab Modal untuk membuat siklus awal terlebih dahulu.</Text>
        </View>
      ) : (
        <>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => {
              setEditing(null);
              setNama("");
              setLuasStr("");
              setShowModal(true);
            }}
          >
            <Text style={styles.primaryBtnText}>+ Tambah Petak / Lahan</Text>
          </TouchableOpacity>

          {petakList.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>
                Belum ada petak/lahan. Tekan + Tambah Petak / Lahan untuk memulai.
              </Text>
            </View>
          ) : (
            petakList.map((p) => (
              <TouchableOpacity
                key={p.id}
                style={styles.card}
                onPress={() => {
                  setEditing(p);
                  setNama(p.nama);
                  setLuasStr(p.luas_m2 ? String(p.luas_m2) : "");
                  setJumlahTanamanStr(p.jumlah_tanaman ? String(p.jumlah_tanaman) : "");
                  setLokasiMaps(p.lokasi_maps ?? "");
                  setShowModal(true);
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={styles.value}>{p.nama}</Text>
                  <TouchableOpacity
                    onPress={() =>
                      konfirmasiSimpan(
                        "Hapus Petak",
                        `Yakin ingin menghapus petak "${p.nama}"? Data petakan lama tetap tersimpan.`,
                        async () => {
                          const { error } = await supabase
                            .from("petak")
                            .update({ deleted_at: new Date().toISOString() })
                            .eq("id", p.id);
                          if (error) {
                            Alert.alert("Gagal", getErrMsg(error, "Gagal menghapus petak."));
                          } else {
                            await muatData();
                          }
                        },
                        "Ya, Hapus",
                      )
                    }
                  >
                    <Text style={{ color: "#C62828", fontWeight: "700", fontSize: 13 }}>Hapus</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.muted}>
                  {p.luas_m2 ? `Luas: ${p.luas_m2} m²` : "Luas belum diisi"}
                  {p.jumlah_tanaman ? ` · ${p.jumlah_tanaman} tanaman` : ""}
                </Text>
                {p.lokasi_maps ? (
                  <TouchableOpacity
                    onPress={() => {
                      const raw = p.lokasi_maps!.trim();
                      const url = raw.startsWith("http")
                        ? raw
                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(raw)}`;
                      void Linking.openURL(url);
                    }}
                  >
                    <Text style={[styles.muted, { color: "#1565C0", textDecorationLine: "underline" }]}>
                      Buka Maps: {p.lokasi_maps}
                    </Text>
                  </TouchableOpacity>
                ) : null}
                <Text style={[styles.muted, { color: "#1B5E20", fontWeight: "600", marginTop: 6 }]}>
                  Ketuk untuk edit →
                </Text>
              </TouchableOpacity>
            ))
          )}
        </>
      )}

      <Modal visible={showModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>
              {editing ? "Edit Petak / Lahan" : "Tambah Petak / Lahan"}
            </Text>
            <Text style={styles.label}>Nama petak/lahan</Text>
            <TextInput
              style={styles.input}
              value={nama}
              onChangeText={setNama}
              placeholder="Contoh: Petak 1 (840 m²)"
            />
            <Text style={styles.label}>Luas dalam m² (opsional)</Text>
            <TextInput
              style={styles.input}
              value={luasStr}
              onChangeText={setLuasStr}
              placeholder="Contoh: 840"
              keyboardType="numeric"
            />
            <Text style={styles.label}>Jumlah tanaman (opsional, untuk hitung HPP)</Text>
            <TextInput
              style={styles.input}
              value={jumlahTanamanStr}
              onChangeText={setJumlahTanamanStr}
              placeholder="Contoh: 1400"
              keyboardType="numeric"
            />
            <Text style={styles.label}>Link Google Maps / Koordinat (opsional)</Text>
            <TextInput
              style={styles.input}
              value={lokasiMaps}
              onChangeText={setLokasiMaps}
              placeholder="Contoh: https://maps.app.goo.gl/..."
            />
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpan}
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
});
