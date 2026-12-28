import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId, makeUuid, todayIso } from "../lib/utils";

export type JenisAktivitasLahan =
  | "penyiraman"
  | "pemangkasan"
  | "penyiangan"
  | "penanaman"
  | "pembersihan"
  | "pascapanen";

const LABEL_JENIS: Record<JenisAktivitasLahan, string> = {
  penyiraman: "Penyiraman / Irigasi",
  pemangkasan: "Pemangkasan / Penjarangan",
  penyiangan: "Penyiangan / Cabut Rumput",
  penanaman: "Penanaman / Bibit",
  pembersihan: "Pembersihan Lahan",
  pascapanen: "Pascapanen / Sortir",
};

function hstPadaTanggal(
  tanggalMulai: string | null | undefined,
  tanggal: string,
): number | null {
  if (!tanggalMulai || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return null;
  const a = Date.parse(tanggalMulai.slice(0, 10) + "T00:00:00Z");
  const b = Date.parse(tanggal.slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  const h = Math.floor((b - a) / 86400000);
  return h >= 0 ? h : null;
}

type Cuaca = "cerah" | "mendung" | "hujan" | "angin_kencang";

interface CuacaTerakhirInfo {
  tanggal: string;
  cuaca: string | null;
  curah_hujan_mm: number | null;
  keterangan_cuaca: string | null;
}

interface Props {
  visible: boolean;
  siklusId: string;
  jenis: JenisAktivitasLahan;
  petakList: Array<{ id: string; nama: string }>;
  pekerjaList: Array<{ id: string; nama: string; upah_default?: number }>;
  produkList?: Array<{ id: string; nama: string; satuan_default: string; jenis: string }>;
  stokMap?: Record<string, number>;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  cuacaTerakhir?: CuacaTerakhirInfo | null;
  tanggalMulai?: string | null;
  hst?: number | null;
}

export function FormAktivitasLahanModal({
  visible,
  siklusId,
  jenis,
  petakList,
  pekerjaList,
  produkList = [],
  stokMap = {},
  onClose,
  onSaved,
  cuacaTerakhir = null,
  tanggalMulai = null,
  hst = null,
}: Props) {
  const [petakId, setPetakId] = useState<string | null>(null); // null = Semua Petak
  const [pekerjaIds, setPekerjaIds] = useState<string[]>([]);
  const [cariPekerja, setCariPekerja] = useState("");
  const [cuaca, setCuaca] = useState<Cuaca | null>(null);
  const [tanggal, setTanggal] = useState(todayIso());
  const [waktu, setWaktu] = useState("");
  const [keterangan, setKeterangan] = useState("");
  const [volumeAir, setVolumeAir] = useState("");
  const [jumlah, setJumlah] = useState("");
  const [varietas, setVarietas] = useState("");
  const [cariProduk, setCariProduk] = useState("");
  const [herbiId, setHerbiId] = useState("");
  const [herbiDosis, setHerbiDosis] = useState("");
  const [saving, setSaving] = useState(false);

  const label = LABEL_JENIS[jenis];
  const hstTampil = hstPadaTanggal(tanggalMulai, tanggal) ?? hst;

  // Sinkron cuaca dari pengamatan cuaca terakhir (bila ada)
  useEffect(() => {
    if (!visible) return;
    if (!cuacaTerakhir) return;
    const c = cuacaTerakhir.cuaca;
    if (c === "cerah" || c === "mendung" || c === "hujan" || c === "angin_kencang") {
      setCuaca(c);
    } else if (cuacaTerakhir.curah_hujan_mm != null && cuacaTerakhir.curah_hujan_mm > 0) {
      setCuaca("hujan");
    }
  }, [visible, cuacaTerakhir]);
  const perluJumlah = jenis === "pemangkasan" || jenis === "penanaman";
  const perluVolume = jenis === "penyiraman" || jenis === "pembersihan";
  const perluVarietas = jenis === "penanaman";
  const tampilJumlahOpsional = jenis === "pascapanen";
  const bisaHerbisida = jenis === "pembersihan";
  const pakaiHerbisida = bisaHerbisida && herbiId !== "";

  const produkTerfilter = useMemo(() => {
    const q = cariProduk.trim().toLowerCase();
    const list = produkList.filter((p) => p.jenis === "semprot" || p.jenis === "lain");
    if (!q) return list;
    return list.filter((p) => p.nama.toLowerCase().includes(q));
  }, [produkList, cariProduk]);

  const pekerjaTerfilter = useMemo(() => {
    const q = cariPekerja.trim().toLowerCase();
    if (!q) return pekerjaList;
    return pekerjaList.filter((p) => p.nama.toLowerCase().includes(q));
  }, [pekerjaList, cariPekerja]);

  function togglePekerja(id: string) {
    setPekerjaIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function simpan() {
    if (!petakId && petakList.length > 0 && petakList.length > 1) {
      // petakId null berarti "Semua Petak" — diizinkan
    }
    if (pekerjaIds.length === 0) {
      Alert.alert("Wajib pilih pekerja", "Setiap aktivitas harus ada minimal 1 pekerja yang mengerjakan.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || Number.isNaN(Date.parse(tanggal))) {
      Alert.alert("Validasi", "Tanggal tidak valid (format YYYY-MM-DD).");
      return;
    }
    if (waktu.trim() && !/^([01]\d|2[0-3]):[0-5]\d$/.test(waktu.trim())) {
      Alert.alert("Validasi", "Jam tidak valid (format HH:MM, contoh 07:30).");
      return;
    }
    const jml = jumlah.trim() ? Number(jumlah.replace(/\D/g, "")) : 0;
    const volAir = volumeAir.trim() ? Number(volumeAir.replace(/\D/g, "")) : null;
    const herbi = pakaiHerbisida ? produkList.find((p) => p.id === herbiId) ?? null : null;
    const herbiDosisNum = herbiDosis.trim() ? Number(herbiDosis.replace(",", ".")) : 0;
    let jumlahHabisHerbi = 0;
    if (pakaiHerbisida) {
      if (!herbi) {
        Alert.alert("Validasi", "Produk herbisida tidak ditemukan.");
        return;
      }
      if (!Number.isFinite(herbiDosisNum) || herbiDosisNum <= 0) {
        Alert.alert("Validasi", "Dosis herbisida per liter wajib diisi (> 0).");
        return;
      }
      if (volAir == null || volAir <= 0) {
        Alert.alert("Validasi", "Volume larutan (liter) wajib diisi untuk herbisida.");
        return;
      }
      jumlahHabisHerbi = Number((volAir * herbiDosisNum).toFixed(3));
      const stok = stokMap[herbi.id] ?? 0;
      if (jumlahHabisHerbi > stok) {
        Alert.alert(
          "Stok Kurang",
          `${herbi.nama}: butuh ${jumlahHabisHerbi} ${herbi.satuan_default}, sisa stok hanya ${stok} ${herbi.satuan_default}.`,
        );
        return;
      }
    }
    if (perluJumlah && jml <= 0) {
      Alert.alert("Validasi", `Jumlah ${jenis === "penanaman" ? "bibit" : "tanaman"} wajib diisi.`);
      return;
    }
    if (perluVolume && jenis !== "pembersihan" && (volAir == null || volAir <= 0)) {
      Alert.alert("Validasi", "Volume air (liter) wajib diisi untuk penyiraman.");
      return;
    }

    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const petakNama = petakId
        ? petakList.find((p) => p.id === petakId)?.nama ?? "-"
        : "Semua Petak";
      const catatanParts = [
        keterangan.trim(),
        perluVarietas && varietas.trim() ? `Varietas: ${varietas.trim()}` : "",
        perluJumlah || tampilJumlahOpsional ? `Jumlah: ${jml}` : "",
        herbi
          ? `Herbisida: ${herbi.nama} ${herbiDosisNum} per L × ${volAir}L = ${jumlahHabisHerbi} ${herbi.satuan_default}`
          : "",
      ].filter(Boolean);

      const { error: errApp } = await supabase.from("aplikasi").insert({
        id: makeUuid(),
        siklus_id: siklusId,
        tanggal,
        jenis,
        petak_id: petakId,
        produk_id: herbi?.id ?? null,
        dosis: herbi ? herbiDosisNum : null,
        satuan_dosis: herbi ? "per L" : null,
        waktu: waktu.trim() ? `${waktu.trim()}:00` : null,
        pekerja_ids: pekerjaIds,
        volume_air_liter: perluVolume ? volAir : null,
        jumlah_habis: herbi ? jumlahHabisHerbi : perluJumlah || tampilJumlahOpsional ? jml : 0,
        cuaca: cuaca,
        catatan: catatanParts.join(" · ") || null,
        created_by: penggunaId,
      });
      if (errApp) throw errApp;

      // Absensi per pekerja — upah masuk kewajiban (status belum), dibayar via alur upah biasa
      const absRows = pekerjaIds.map((pid) => {
        const p = pekerjaList.find((x) => x.id === pid);
        return {
          id: makeUuid(),
          siklus_id: siklusId,
          pekerja_id: pid,
          petak_id: petakId,
          tanggal,
          jenis_kegiatan: jenis,
          kegiatan: `${label} ${petakNama}`.trim(),
          jumlah_hari: 1,
          upah: Number(p?.upah_default ?? 0),
          status_bayar: "belum",
          created_by: penggunaId,
        };
      });
      const { error: errAbs } = await supabase.from("absensi").insert(absRows);
      if (errAbs) throw errAbs;

      setPetakId(null);
      setPekerjaIds([]);
      setCariPekerja("");
      setCuaca(null);
      setTanggal(todayIso());
      setWaktu("");
      setKeterangan("");
      setVolumeAir("");
      setJumlah("");
      setVarietas("");
      setCariProduk("");
      setHerbiId("");
      setHerbiDosis("");
      onClose();
      await onSaved();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan aktivitas."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Catat {label}</Text>
          {hstTampil !== null ? <Text style={styles.muted}>HST {hstTampil} hari</Text> : null}
          <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll} nestedScrollEnabled>
            <Text style={styles.label}>Petak / Lahan</Text>
            <View style={styles.chipRow}>
              {petakList.length > 1 ? (
                <TouchableOpacity
                  style={[styles.chip, petakId === null && styles.chipActive]}
                  onPress={() => setPetakId(null)}
                >
                  <Text style={[styles.chipText, petakId === null && styles.chipTextActive]}>
                    Semua Petak
                  </Text>
                </TouchableOpacity>
              ) : null}
              {petakList.map((pt) => (
                <TouchableOpacity
                  key={pt.id}
                  style={[styles.chip, petakId === pt.id && styles.chipActive]}
                  onPress={() => setPetakId(pt.id)}
                >
                  <Text style={[styles.chipText, petakId === pt.id && styles.chipTextActive]}>
                    {pt.nama}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Pekerja yang mengerjakan (wajib, minimal 1)</Text>
            {pekerjaList.length > 5 ? (
              <TextInput
                style={styles.input}
                value={cariPekerja}
                onChangeText={setCariPekerja}
                placeholder="Cari nama pekerja..."
              />
            ) : null}
            <ScrollView style={{ maxHeight: 140 }} nestedScrollEnabled>
              <View style={styles.chipRow}>
                {pekerjaTerfilter.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.chip, pekerjaIds.includes(p.id) && styles.chipActive]}
                    onPress={() => togglePekerja(p.id)}
                  >
                    <Text style={[styles.chipText, pekerjaIds.includes(p.id) && styles.chipTextActive]}>
                      {p.nama}
                    </Text>
                  </TouchableOpacity>
                ))}
                {pekerjaTerfilter.length === 0 ? (
                  <Text style={styles.muted}>Tidak ada pekerja cocok / belum ada pekerja.</Text>
                ) : null}
              </View>
            </ScrollView>
            {pekerjaIds.length > 0 ? (
              <Text style={styles.muted}>{pekerjaIds.length} pekerja dipilih</Text>
            ) : null}

            {perluVolume ? (
              <>
                <Text style={styles.label}>
                  {jenis === "pembersihan" ? "Volume larutan (liter)" : "Volume air (liter)"}
                </Text>
                <TextInput
                  style={styles.input}
                  value={volumeAir}
                  onChangeText={setVolumeAir}
                  placeholder="Contoh: 200"
                  keyboardType="numeric"
                />
                {jenis === "pembersihan" ? (
                  <Text style={styles.muted}>
                    Isi jika memakai herbisida; kosongkan untuk pembersihan manual.
                  </Text>
                ) : null}
              </>
            ) : null}
            {bisaHerbisida ? (
              <>
                <Text style={styles.label}>Produk herbisida (opsional)</Text>
                {produkList.length > 4 ? (
                  <TextInput
                    style={styles.input}
                    value={cariProduk}
                    onChangeText={setCariProduk}
                    placeholder="Cari nama produk..."
                  />
                ) : null}
                <ScrollView style={{ maxHeight: 120 }} nestedScrollEnabled>
                  <View style={styles.chipRow}>
                    {produkTerfilter.map((p) => (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.chip, herbiId === p.id && styles.chipActive]}
                        onPress={() => setHerbiId(herbiId === p.id ? "" : p.id)}
                      >
                        <Text style={[styles.chipText, herbiId === p.id && styles.chipTextActive]}>
                          {p.nama}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    {produkTerfilter.length === 0 ? (
                      <Text style={styles.muted}>
                        Tidak ada produk semprot/lain — daftarkan dulu di menu Beli.
                      </Text>
                    ) : null}
                  </View>
                </ScrollView>
                {pakaiHerbisida ? (
                  <>
                    <Text style={styles.label}>
                      Dosis per liter — sisa stok: {stokMap[herbiId] ?? 0}{" "}
                      {produkList.find((p) => p.id === herbiId)?.satuan_default ?? ""}
                    </Text>
                    <TextInput
                      style={styles.input}
                      value={herbiDosis}
                      onChangeText={setHerbiDosis}
                      placeholder="Contoh: 2 (ml atau gr per liter)"
                      keyboardType="decimal-pad"
                    />
                  </>
                ) : null}
              </>
            ) : null}
            {perluJumlah || tampilJumlahOpsional ? (
              <>
                <Text style={styles.label}>
                  {jenis === "penanaman"
                    ? "Jumlah bibit"
                    : jenis === "pascapanen"
                      ? "Jumlah kg disortir (opsional)"
                      : "Jumlah tanaman"}
                </Text>
                <TextInput
                  style={styles.input}
                  value={jumlah}
                  onChangeText={setJumlah}
                  placeholder={
                    jenis === "penanaman"
                      ? "Contoh: 1200"
                      : jenis === "pascapanen"
                        ? "Contoh: 50"
                        : "Contoh: 300"
                  }
                  keyboardType="numeric"
                />
              </>
            ) : null}
            {perluVarietas ? (
              <>
                <Text style={styles.label}>Varietas (opsional)</Text>
                <TextInput
                  style={styles.input}
                  value={varietas}
                  onChangeText={setVarietas}
                  placeholder="Contoh: Cabai Rawit, Cabai Keriting"
                />
              </>
            ) : null}
            <Text style={styles.label}>Tanggal aktivitas</Text>
            <View style={styles.chipRow}>
              {[
                { key: "hari_ini", label: "Hari ini" },
                { key: "kemarin", label: "Kemarin" },
              ].map((t) => {
                const val =
                  t.key === "hari_ini"
                    ? todayIso()
                    : new Date(Date.now() - 86400000).toISOString().slice(0, 10);
                return (
                  <TouchableOpacity
                    key={t.key}
                    style={[styles.chip, tanggal === val && styles.chipActive]}
                    onPress={() => setTanggal(val)}
                  >
                    <Text style={[styles.chipText, tanggal === val && styles.chipTextActive]}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={styles.input}
              value={tanggal}
              onChangeText={setTanggal}
              placeholder="YYYY-MM-DD"
            />
            <Text style={styles.label}>Jam (opsional)</Text>
            <TextInput
              style={styles.input}
              value={waktu}
              onChangeText={setWaktu}
              placeholder="07:30"
              keyboardType="numbers-and-punctuation"
            />
            <Text style={styles.label}>Cuaca saat aktivitas</Text>
            {cuacaTerakhir ? (
              <Text style={styles.muted}>
                Mengikuti pengamatan cuaca {cuacaTerakhir.tanggal}
                {cuacaTerakhir.curah_hujan_mm != null ? ` · ${cuacaTerakhir.curah_hujan_mm} mm` : ""}
                {cuacaTerakhir.cuaca ? ` · ${cuacaTerakhir.cuaca.replace("_", " ")}` : ""}
              </Text>
            ) : null}
            <View style={styles.chipRow}>
              {(["cerah", "mendung", "hujan", "angin_kencang"] as Cuaca[]).map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[styles.chip, cuaca === c && styles.chipActive]}
                  onPress={() => setCuaca(cuaca === c ? null : c)}
                >
                  <Text style={[styles.chipText, cuaca === c && styles.chipTextActive]}>{c}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Keterangan (opsional)</Text>
            <TextInput
              style={styles.input}
              value={keterangan}
              onChangeText={setKeterangan}
              placeholder="Catatan singkat"
              multiline
            />
          </ScrollView>
          <View style={styles.rowBtns}>
            <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={onClose}>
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
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  card: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    maxHeight: "88%",
  },
  title: { fontSize: 17, fontWeight: "700", color: "#1B5E20", marginBottom: 8 },
  scroll: { flexGrow: 0 },
  label: { fontWeight: "700", fontSize: 13, color: "#333", marginTop: 10, marginBottom: 6 },
  muted: { color: "#666", fontSize: 12, marginTop: 4 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#1B5E20",
    backgroundColor: "#fff",
  },
  chipActive: { backgroundColor: "#1B5E20" },
  chipText: { color: "#1B5E20", fontWeight: "700", fontSize: 12 },
  chipTextActive: { color: "#fff" },
  input: {
    borderWidth: 1,
    borderColor: "#CCC",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 14 },
  flexBtn: { flex: 1 },
  primaryBtn: {
    backgroundColor: "#1B5E20",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryBtnText: { color: "#fff", fontWeight: "700" },
  cancelBtn: {
    borderWidth: 1,
    borderColor: "#999",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  cancelBtnText: { color: "#555", fontWeight: "700" },
});
