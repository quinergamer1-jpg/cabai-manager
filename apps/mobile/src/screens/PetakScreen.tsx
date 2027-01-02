import React, { useCallback, useEffect, useState } from "react";
import { warna } from "../lib/tema";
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
  target_kg?: number | null;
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
  const [targetKgStr, setTargetKgStr] = useState("");
  const [saranTarget, setSaranTarget] = useState<string | null>(null);
  const [matiPerPetak, setMatiPerPetak] = useState<Record<string, number>>({});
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
        .select("id, siklus_id, nama, luas_m2, jumlah_tanaman, target_kg, lokasi_maps")
        .eq("siklus_id", aktifId)
        .is("deleted_at", null)
        .order("nama", { ascending: true });
      if (error) throw error;
      const petakRows = data ?? [];
      setPetakList(petakRows);

      const { data: obsRows } = await supabase
        .from("pengamatan")
        .select("petak_id, jumlah_mati")
        .eq("siklus_id", aktifId);
      const mati: Record<string, number> = {};
      for (const o of obsRows ?? []) {
        if (o.petak_id && o.jumlah_mati) {
          mati[o.petak_id] = (mati[o.petak_id] ?? 0) + Number(o.jumlah_mati);
        }
      }
      setMatiPerPetak(mati);
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data petak/lahan."));
    } finally {
      setLoading(false);
    }
  }, [siklusIdProp]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  // Saran target dari siklus sebelumnya: petak bernama sama → realisasi kg
  // (petikan) atau target_kg yang pernah diisi.
  async function sarankanTarget() {
    if (!siklusId || !nama.trim()) return;
    try {
      const { data: prevPetak } = await supabase
        .from("petak")
        .select("id, siklus_id, target_kg")
        .ilike("nama", nama.trim())
        .neq("siklus_id", siklusId)
        .is("deleted_at", null);
      const kandidat = (prevPetak ?? []) as { id: string; siklus_id: string; target_kg: number | null }[];
      if (kandidat.length === 0) {
        setSaranTarget("Belum ada petak bernama sama di siklus lain.");
        return;
      }
      let terbaik: { kg: number; target: number | null } | null = null;
      for (const pk of kandidat) {
        const { data: petik } = await supabase
          .from("petikan")
          .select("kg")
          .eq("petak_id", pk.id);
        const kg = (petik ?? []).reduce((s, r) => s + Number(r.kg ?? 0), 0);
        if (!terbaik || kg > terbaik.kg) terbaik = { kg, target: pk.target_kg };
      }
      if (!terbaik) return;
      const saran = terbaik.target ?? (terbaik.kg > 0 ? Math.round(terbaik.kg) : null);
      setSaranTarget(
        `Siklus lalu: panen ${terbaik.kg.toLocaleString("id-ID")} kg` +
          (terbaik.target ? ` · target lama ${Number(terbaik.target).toLocaleString("id-ID")} kg` : ""),
      );
      if (saran && !targetKgStr.trim()) setTargetKgStr(String(saran));
    } catch {
      setSaranTarget(null);
    }
  }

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
    const targetKg = targetKgStr.trim() ? Math.round(Number(targetKgStr.replace(/\D/g, ""))) : null;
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
                target_kg: targetKg,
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
              target_kg: targetKg,
              lokasi_maps: mapsClean,
            });
            if (error) throw error;
          }
          setEditing(null);
          setNama("");
          setLuasStr("");
          setJumlahTanamanStr("");
          setTargetKgStr("");
          setSaranTarget(null);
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
          <ActivityIndicator size="large" color={warna.primary} />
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
              setJumlahTanamanStr("");
              setTargetKgStr("");
              setSaranTarget(null);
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
                  setTargetKgStr(p.target_kg ? String(p.target_kg) : "");
                  setSaranTarget(null);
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
                    <Text style={{ color: warna.merah, fontWeight: "700", fontSize: 13 }}>Hapus</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.muted}>
                  {p.luas_m2 ? `Luas: ${p.luas_m2} m²` : "Luas belum diisi"}
                  {p.jumlah_tanaman ? ` · ${p.jumlah_tanaman} tanaman` : ""}
                  {p.target_kg ? ` · Target: ${Number(p.target_kg).toLocaleString("id-ID")} kg` : ""}
                </Text>
                {p.jumlah_tanaman ? (
                  <Text style={styles.muted}>
                    Populasi berjalan: ±
                    {Math.max(0, p.jumlah_tanaman - (matiPerPetak[p.id] ?? 0)).toLocaleString("id-ID")} tanaman
                    {(matiPerPetak[p.id] ?? 0) > 0
                      ? ` (mati ${matiPerPetak[p.id].toLocaleString("id-ID")})`
                      : ""}
                  </Text>
                ) : null}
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
                    <Text style={[styles.muted, { color: warna.biru, textDecorationLine: "underline" }]}>
                      Buka Maps: {p.lokasi_maps}
                    </Text>
                  </TouchableOpacity>
                ) : null}
                <Text style={[styles.muted, { color: warna.hijauTua, fontWeight: "600", marginTop: 6 }]}>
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
            <Text style={styles.label}>Target panen kg (opsional)</Text>
            <TextInput
              style={styles.input}
              value={targetKgStr}
              onChangeText={setTargetKgStr}
              placeholder="Contoh: 800"
              keyboardType="numeric"
            />
            {!editing && nama.trim() ? (
              <TouchableOpacity onPress={sarankanTarget} style={{ marginTop: 4 }}>
                <Text style={{ color: warna.biru, fontSize: 13, fontWeight: "600" }}>
                  💡 Sarankan dari siklus sebelumnya
                </Text>
              </TouchableOpacity>
            ) : null}
            {saranTarget ? <Text style={styles.muted}>{saranTarget}</Text> : null}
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
    backgroundColor: warna.hijauPucat,
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: warna.hijauTua },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: warna.hijauTua },
  label: { fontSize: 14, color: warna.teksPudar, marginBottom: 4, marginTop: 6 },
  value: { fontSize: 18, fontWeight: "600", color: warna.teks },
  muted: { fontSize: 14, color: warna.teksPudar2, marginTop: 4 },
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 12 },
  flexBtn: { flex: 1 },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: warna.hijauTua,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  primaryBtnText: { color: warna.putih, fontSize: 16, fontWeight: "700" },
  cancelBtn: {
    minHeight: 48,
    backgroundColor: warna.abuMuda,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  cancelBtnText: { color: warna.teksLembut, fontSize: 16, fontWeight: "600" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: warna.latarModal,
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    backgroundColor: warna.putih,
    borderRadius: 16,
    padding: 20,
    gap: 4,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: warna.abu_FAFAFA,
  },
});
