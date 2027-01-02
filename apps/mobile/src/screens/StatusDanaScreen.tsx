import React, { useCallback, useEffect, useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { formatRupiah } from "../lib/format";
import { konfirmasiSimpan } from "../lib/konfirmasi";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { getErrMsg, getPenggunaId, makeUuid, todayIso } from "../lib/utils";

interface SiklusRow {
  id: string;
  nama: string;
  kebutuhan_modal: number;
  aset_nilai: number;
  batas_status_dana: string;
  persen_minimum_dana: number;
}

interface InvestorRow {
  id: string;
  nama: string;
}

interface SetoranRow {
  investor_id: string;
  jumlah: number;
}

function formatPersenInput(value: string): string {
  const angka = value.replace(",", ".").replace(/[^\d.]/g, "");
  const [utuh, ...pecahan] = angka.split(".");
  return pecahan.length > 0 ? `${utuh}.${pecahan.join("").slice(0, 2)}` : utuh;
}

export default function StatusDanaScreen({
  onBack,
  siklusId: siklusIdProp,
}: {
  onBack: () => void;
  siklusId?: string | null;
}) {
  const [loading, setLoading] = useState(true);
  const [siklus, setSiklus] = useState<SiklusRow | null>(null);
  const [persenBatas, setPersenBatas] = useState("75");
  const [tanggalBatas, setTanggalBatas] = useState("");
  const [totalTerkumpul, setTotalTerkumpul] = useState(0);
  const [kebutuhanTunai, setKebutuhanTunai] = useState(0);
  const [targetMinimal, setTargetMinimal] = useState(0);
  const [statusDana, setStatusDana] = useState<"cukup" | "kurang">("cukup");
  const [selisih, setSelisih] = useState(0);
  const [feedback, setFeedback] = useState<{ jenis: "berhasil" | "gagal"; pesan: string } | null>(null);

  // Modal koreksi batas
  const [showKoreksi, setShowKoreksi] = useState(false);
  const [koreksiPersen, setKoreksiPersen] = useState("");
  const [koreksiTanggal, setKoreksiTanggal] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal keputusan jika kurang
  const [showKeputusan, setShowKeputusan] = useState(false);
  const [keputusan, setKeputusan] = useState<"lanjut" | "ubah_jadwal" | "batalkan">("lanjut");
  const [alasanKeputusan, setAlasanKeputusan] = useState("");

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      const kolomSiklus = "id, nama, kebutuhan_modal, aset_nilai, batas_status_dana, persen_minimum_dana";
      let aktif: SiklusRow | null = null;
      if (siklusIdProp) {
        const { data: list } = await supabase
          .from("siklus")
          .select(kolomSiklus)
          .eq("id", siklusIdProp)
          .is("ditutup_at", null)
          .limit(1);
        aktif = (list?.[0] as SiklusRow | undefined) ?? null;
      }
      if (!aktif) {
        aktif = await fetchSiklusAktif<SiklusRow>(kolomSiklus);
      }
      if (!aktif) {
        setSiklus(null);
        return;
      }
      setSiklus(aktif);
      setTanggalBatas(aktif.batas_status_dana.slice(0, 10));

      const tunai = Number(aktif.kebutuhan_modal) - Number(aktif.aset_nilai);
      setKebutuhanTunai(tunai);

      const { data: invs } = await supabase
        .from("investor")
        .select("id")
        .eq("siklus_id", aktif.id);
      const ids = (invs ?? []).map((i) => i.id);
      let terkumpul = 0;
      if (ids.length > 0) {
        const { data: sets } = await supabase.from("setoran").select("investor_id, jumlah").in("investor_id", ids);
        terkumpul = (sets ?? []).reduce((a, s) => a + Number(s.jumlah), 0);
      }
      setTotalTerkumpul(terkumpul);

      // Persen minimum dari database (basis 10.000, mis. 7500 = 75%)
      const persenDb = Number(aktif.persen_minimum_dana) / 100;
      const persenTampil = String(persenDb).replace(/\.0+$/, "");
      setPersenBatas(persenTampil);
      setKoreksiPersen(persenTampil);

      const target = Math.round((tunai * Number(aktif.persen_minimum_dana)) / 10000);
      setTargetMinimal(target);

      const kurang = target - terkumpul;
      setSelisih(kurang);
      setStatusDana(terkumpul >= target ? "cukup" : "kurang");
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat status dana."));
    } finally {
      setLoading(false);
    }
  }, [siklusIdProp]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  async function simpanKoreksi() {
    if (!siklus) return;
    const persen = Number(koreksiPersen.replace(",", "."));
    if (!Number.isFinite(persen) || persen < 1 || persen > 100) {
      setFeedback({ jenis: "gagal", pesan: "Persentase minimum harus antara 1–100%." });
      return;
    }
    if (!koreksiTanggal.trim()) {
      setFeedback({ jenis: "gagal", pesan: "Tanggal batas wajib diisi." });
      return;
    }

    const persenBps = Math.round(persen * 100);
    konfirmasiSimpan(
      "Koreksi Batas Status Dana",
      `Persentase minimum: ${persen}%\nTanggal batas: ${koreksiTanggal.trim()}`,
      async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const { error } = await supabase
        .from("siklus")
        .update({
          batas_status_dana: koreksiTanggal.trim(),
          persen_minimum_dana: persenBps,
        })
        .eq("id", siklus.id);
      if (error) throw error;

      setSiklus({
        ...siklus,
        batas_status_dana: koreksiTanggal.trim(),
        persen_minimum_dana: persenBps,
      });
      const persenTampil = String(persen).replace(/\.0+$/, "");
      setPersenBatas(persenTampil);
      setKoreksiPersen(persenTampil);
      setTanggalBatas(koreksiTanggal.trim());
      const targetBaru = Math.round((kebutuhanTunai * persenBps) / 10000);
      setTargetMinimal(targetBaru);
      setSelisih(targetBaru - totalTerkumpul);
      setStatusDana(totalTerkumpul >= targetBaru ? "cukup" : "kurang");
      setShowKoreksi(false);
      setFeedback({ jenis: "berhasil", pesan: "Persentase dan tanggal batas dana berhasil disimpan." });
    } catch (e) {
      setFeedback({ jenis: "gagal", pesan: `Tanggal batas gagal disimpan: ${getErrMsg(e, "Terjadi kesalahan.")}` });
    } finally {
      setSaving(false);
    }
      },
    );
  }

  async function simpanKeputusan() {
    if (!siklus) return;
    if (!alasanKeputusan.trim()) {
      setFeedback({ jenis: "gagal", pesan: "Alasan keputusan wajib diisi." });
      return;
    }

    konfirmasiSimpan(
      `Catat Keputusan: ${keputusan}`,
      `Alasan: ${alasanKeputusan.trim()}`,
      async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const penggunaId = await getPenggunaId();
      const { error } = await supabase.from("penghentian").insert({
        id: makeUuid(),
        siklus_id: siklus.id,
        tanggal: todayIso(),
        keputusan: keputusan === "ubah_jadwal" ? "hentikan" : keputusan,
        alasan: alasanKeputusan.trim(),
        dibuat_oleh: penggunaId,
      });
      if (error) throw error;

      setShowKeputusan(false);
      setFeedback({ jenis: "berhasil", pesan: "Keputusan berhasil dicatat." });
    } catch (e) {
      setFeedback({ jenis: "gagal", pesan: `Keputusan gagal dicatat: ${getErrMsg(e, "Terjadi kesalahan.")}` });
    } finally {
      setSaving(false);
    }
      },
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={warna.primary} />
        <Text style={styles.muted}>Memuat status dana...</Text>
      </View>
    );
  }

  if (!siklus) {
    return (
      <View style={styles.card}>
        <Text style={styles.value}>Belum ada siklus aktif.</Text>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Status Dana (MoU 4)</Text>
      {!showKoreksi && !showKeputusan && feedback ? (
        <View
          accessibilityRole="alert"
          style={[styles.feedback, feedback.jenis === "berhasil" ? styles.feedbackBerhasil : styles.feedbackGagal]}
        >
          <Text style={styles.feedbackText}>
            {feedback.jenis === "berhasil" ? "✓ " : "⚠ "}{feedback.pesan}
          </Text>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.label}>Siklus aktif</Text>
        <Text style={styles.value}>{siklus.nama}</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.col}>
            <Text style={styles.label}>Kebutuhan tunai</Text>
            <Text style={styles.value}>{formatRupiah(kebutuhanTunai)}</Text>
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Terkumpul</Text>
            <Text style={styles.value}>{formatRupiah(totalTerkumpul)}</Text>
            <Text style={styles.muted}>{kebutuhanTunai > 0 ? `${Math.min(100, (totalTerkumpul / kebutuhanTunai) * 100).toFixed(1)}% dari kebutuhan tunai` : "Target tunai sudah terpenuhi"}</Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.col}>
            <Text style={styles.label}>Target minimal</Text>
            <Text style={styles.value}>{formatRupiah(targetMinimal)}</Text>
            <Text style={styles.muted}>{persenBatas}% dari kebutuhan tunai</Text>
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Tanggal batas</Text>
            <Text style={styles.value}>{tanggalBatas}</Text>
          </View>
        </View>
        <TouchableOpacity
          style={[styles.secondaryBtn, { marginTop: 12 }]}
          onPress={() => {
            setKoreksiPersen(persenBatas);
            setKoreksiTanggal(tanggalBatas);
            setFeedback(null);
            setShowKoreksi(true);
          }}
        >
          <Text style={styles.secondaryBtnText}>Koreksi Batas</Text>
        </TouchableOpacity>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: statusDana === "cukup" ? warna.hijauPucat : warna.merahMuda, borderColor: statusDana === "cukup" ? warna.hijau : warna.merah },
        ]}
      >
        <Text style={[styles.statusTitle, { color: statusDana === "cukup" ? warna.hijauTua : warna.merah }]}>
          {statusDana === "cukup" ? "✅ DANA CUKUP" : "⚠️ DANA KURANG"}
        </Text>
        {statusDana === "kurang" ? (
          <>
            <Text style={styles.muted}>
              Kekurangan: {formatRupiah(selisih)}
            </Text>
            <Text style={styles.muted}>
              Hingga tanggal batas: {tanggalBatas}
            </Text>
            <TouchableOpacity
              style={[styles.primaryBtn, { marginTop: 12, backgroundColor: warna.merah }]}
              onPress={() => {
                setFeedback(null);
                setShowKeputusan(true);
              }}
            >
              <Text style={styles.primaryBtnText}>Ambil Keputusan</Text>
            </TouchableOpacity>
          </>
        ) : (
          <Text style={styles.muted}>
            Status dana memenuhi target minimal.
          </Text>
        )}
      </View>

      {/* Modal Koreksi Batas */}
      <Modal visible={showKoreksi} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Koreksi Batas Dana</Text>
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
            <Text style={styles.label}>Persentase target minimum (%)</Text>
            <TextInput
              style={styles.input}
              value={koreksiPersen}
              onChangeText={(value) => {
                setKoreksiPersen(formatPersenInput(value));
                setFeedback(null);
              }}
              placeholder="Contoh: 75"
              keyboardType="decimal-pad"
            />
            <Text style={styles.label}>Tanggal batas setoran</Text>
            <TextInput
              style={styles.input}
              value={koreksiTanggal}
              onChangeText={(value) => {
                setKoreksiTanggal(value);
                setFeedback(null);
              }}
              placeholder="YYYY-MM-DD"
            />
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowKoreksi(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanKoreksi}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Keputusan */}
      <Modal visible={showKeputusan} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Keputusan Dana Kurang</Text>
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
            <Text style={styles.muted}>
              Dana belum mencapai target minimal. Ambil keputusan sesuai MoU 4.
            </Text>
            <View style={styles.chipRow}>
              {(["lanjut", "ubah_jadwal", "batalkan"] as const).map((k) => (
                <TouchableOpacity
                  key={k}
                  style={[styles.chip, keputusan === k && styles.chipActive]}
                  onPress={() => setKeputusan(k)}
                >
                  <Text style={[styles.chipText, keputusan === k && styles.chipTextActive]}>
                    {k === "lanjut" ? "Lanjut tanpa perubahan" : k === "ubah_jadwal" ? "Ubah jadwal" : "Batalkan"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Alasan keputusan</Text>
            <TextInput
              style={styles.input}
              value={alasanKeputusan}
              onChangeText={setAlasanKeputusan}
              placeholder="Catatan alasan keputusan..."
              multiline
            />
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowKeputusan(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn, { backgroundColor: warna.merah }]}
                onPress={simpanKeputusan}
                disabled={saving}
              >
                <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Simpan Keputusan"}</Text>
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
  row: { flexDirection: "row", justifyContent: "space-between" },
  col: { flex: 1 },
  statusTitle: { fontSize: 16, fontWeight: "700", marginBottom: 8 },
  feedback: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    marginVertical: 6,
  },
  feedbackBerhasil: { backgroundColor: warna.hijauPucat, borderColor: warna.hijau },
  feedbackGagal: { backgroundColor: warna.merahMuda, borderColor: warna.merah },
  feedbackText: { color: warna.teks, fontSize: 15, fontWeight: "600" },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: warna.hijauTua,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: warna.putih, fontSize: 16, fontWeight: "700" },
  secondaryBtn: {
    minHeight: 48,
    backgroundColor: warna.putih,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: warna.hijau,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { color: warna.hijau, fontSize: 16, fontWeight: "700" },
  cancelBtn: {
    minHeight: 48,
    backgroundColor: warna.abuMuda,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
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
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 12 },
  flexBtn: { flex: 1 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    backgroundColor: warna.putih,
  },
  chipActive: { backgroundColor: warna.hijau, borderColor: warna.hijau },
  chipText: { fontSize: 14, color: warna.teksLembut },
  chipTextActive: { color: warna.putih, fontWeight: "700" },
});
