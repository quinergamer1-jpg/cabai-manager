import React, { useCallback, useEffect, useState } from "react";
import { warna } from "../lib/tema";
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
import { cetakNotaSlip, type RincianSlipItem } from "../lib/cetak";
import { formatRupiah } from "../lib/format";
import { formatTanggalNota } from "../lib/tanggalNota";
import { supabase } from "../lib/supabase";
import { getErrMsg } from "../lib/utils";

interface TtdPekerjaLinkScreenProps {
  token: string;
}

interface SlipData {
  id: string;
  nama_pekerja: string;
  total_upah: number;
  jumlah_catatan: number;
  rincian: RincianSlipItem[];
  metode_bayar: string;
  pembayaran?: { jumlah: number; sumber_dana: string; metode: string | null; akun: string }[];
  created_at: string;
  status_ttd: "menunggu" | "ditandatangani";
  ttd_pekerja: string | null;
  ttd_pada: string | null;
}

export default function TtdPekerjaLinkScreen({ token }: TtdPekerjaLinkScreenProps) {
  const [loading, setLoading] = useState(true);
  const [slip, setSlip] = useState<SlipData | null>(null);
  const [tidakDitemukan, setTidakDitemukan] = useState(false);
  const [paraf, setParaf] = useState("");
  const [ttdData, setTtdData] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusKirim, setStatusKirim] = useState<string | null>(null);

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc("publik_slip_by_token", {
        p_token: token,
      });
      if (error) throw error;
      const s = data as SlipData | null;
      if (!s) {
        setTidakDitemukan(true);
        return;
      }
      setSlip(s);
      setParaf(s.nama_pekerja);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal memuat nota pembayaran."));
      setTidakDitemukan(true);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  function formatTanggal(iso: string | null | undefined): string {
    if (!iso) return "-";
    return formatTanggalNota(iso, true);
  }

  async function simpanTtd() {
    if (!slip) return;
    if (!paraf.trim() && !ttdData) {
      Alert.alert("Wajib", "Silakan tanda tangan di layar atau isi nama lengkap.");
      return;
    }
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc("publik_ttd_slip", {
        p_token: token,
        p_nama: paraf.trim(),
        p_ttd: paraf.trim(),
      });
      if (error) throw error;
      const res = data as { ok?: boolean; pesan?: string } | null;
      if (!res?.ok) {
        Alert.alert("Gagal", res?.pesan ?? "Gagal menyimpan tanda tangan.");
        return;
      }
      setSlip({
        ...slip,
        status_ttd: "ditandatangani",
        ttd_pekerja: paraf.trim() || slip.nama_pekerja,
        ttd_pada: new Date().toISOString(),
      });

      // Kirim bukti TTD + rincian nota ke Telegram pengelola (tidak disimpan di DB)
      if (ttdData) {
        setStatusKirim("Mengirim bukti ke Telegram...");
        try {
          const rincianLines = (slip.rincian ?? [])
            .map((it) => `• ${formatTanggalNota(it.tanggal, true)} ${it.kegiatan ?? ""} (${it.jumlah_hari}h) ${formatRupiah(Number(it.upah))}`)
            .join("\n");
          const pembayaranLines = (slip.pembayaran ?? []).map((p) =>
            `• ${p.sumber_dana === "cadangan" ? "Cadangan" : p.metode ?? "Metode"} · ${p.akun}: ${formatRupiah(Number(p.jumlah))}`,
          ).join("\n");
          const link = typeof window !== "undefined" ? window.location.href : "";
          const caption = [
            "✓ TTD NOTA UPAH",
            `Penerima: ${paraf.trim() || slip.nama_pekerja}`,
            `Total: ${formatRupiah(Number(slip.total_upah))} (${slip.metode_bayar})`,
            pembayaranLines ? `Pembagian pembayaran:\n${pembayaranLines}` : "Rincian akun tidak tersedia untuk slip lama.",
            `Rincian (${slip.jumlah_catatan} catatan):`,
            rincianLines,
            link ? `\nLihat nota: ${link}` : "",
          ]
            .filter(Boolean)
            .join("\n")
            .slice(0, 1000);

          const { data: kirimRes, error: kirimErr } = await supabase.functions.invoke(
            "kirim-foto-telegram",
            { body: { imageBase64: ttdData, caption } },
          );
          if (kirimErr || !kirimRes?.ok) {
            setStatusKirim("TTD tersimpan, tapi gagal kirim ke Telegram. Gunakan tombol di bawah.");
          } else {
            setStatusKirim("✓ Bukti TTD terkirim ke Telegram pengelola.");
          }
        } catch {
          setStatusKirim("TTD tersimpan, tapi gagal kirim ke Telegram.");
        }
      }
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan tanda tangan."));
    } finally {
      setSaving(false);
    }
  }

  function cetak() {
    if (!slip) return;
    cetakNotaSlip({
      namaPekerja: slip.nama_pekerja,
      tanggalBayar: formatTanggal(slip.created_at),
      metodeBayar: slip.metode_bayar,
      pembayaran: slip.pembayaran ?? [],
      totalUpah: Number(slip.total_upah),
      rincian: slip.rincian ?? [],
      ttdNama: slip.ttd_pekerja,
      ttdPada: formatTanggal(slip.ttd_pada),
      ttdGambar: ttdData,
      recordId: slip.id,
    });
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={warna.primary} />
      </View>
    );
  }

  if (tidakDitemukan || !slip) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Nota Tidak Ditemukan</Text>
        <Text style={styles.muted}>
          Link ini sudah tidak berlaku atau nota sudah dihapus. Minta link baru ke pengelola.
        </Text>
      </View>
    );
  }

  const sudahTtd = slip.status_ttd === "ditandatangani";

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>NOTA PEMBAYARAN UPAH</Text>
      <Text style={styles.subtitle}>
        {slip.nama_pekerja} · {formatTanggal(slip.created_at)} ·{" "}
        {slip.metode_bayar}
      </Text>

      <View style={styles.card}>
        <Text style={styles.total}>Total Dibayar: {formatRupiah(Number(slip.total_upah))}</Text>
        <Text style={styles.muted}>Rincian pembayaran:</Text>
        {(slip.pembayaran ?? []).length ? (slip.pembayaran ?? []).map((p, i) => (
          <Text key={`${p.akun}-${i}`} style={styles.itemText}>
            • {p.sumber_dana === "cadangan" ? "Cadangan" : p.metode} · {p.akun}: {formatRupiah(Number(p.jumlah))}
          </Text>
        )) : <Text style={styles.muted}>Rincian akun tidak tersedia untuk slip lama.</Text>}
        <Text style={styles.muted}>Rincian ({slip.jumlah_catatan} catatan):</Text>
        {(slip.rincian ?? []).map((it, i) => (
          <View key={i} style={styles.itemRow}>
            <Text style={styles.itemText}>
              • {formatTanggalNota(it.tanggal, true)} · {it.kegiatan ?? "-"} ({it.jumlah_hari} hari)
              {it.dibayar != null && it.dibayar < it.upah ? ` — upah ${formatRupiah(it.upah)}` : ""}
            </Text>
            <Text style={styles.itemUpah}>
              {formatRupiah(Number(it.dibayar ?? it.upah))}
              {it.dibayar != null && it.dibayar < it.upah
                ? ` (sisa ${formatRupiah(Number(it.sisa_setelah ?? it.upah - it.dibayar))})`
                : ""}
            </Text>
          </View>
        ))}

        {sudahTtd ? (
          <View style={[styles.card, { marginTop: 12, borderColor: warna.hijau }]}>
            <Text style={[styles.muted, { color: warna.hijau, fontWeight: "700" }]}>
              ✓ Sudah ditandatangani{slip.ttd_pekerja ? ` oleh ${slip.ttd_pekerja}` : ""}
              {slip.ttd_pada ? ` · ${formatTanggal(slip.ttd_pada)}` : ""}
            </Text>
            {statusKirim ? <Text style={styles.muted}>{statusKirim}</Text> : null}
          </View>
        ) : (
          <>
            <Text style={styles.label}>Nama Penerima</Text>
            <TextInput
              style={styles.input}
              value={paraf}
              onChangeText={setParaf}
              placeholder="Nama lengkap"
            />

            <TtdCanvas onChangeSignature={setTtdData} />

            <TouchableOpacity
              style={[styles.btn, saving && { backgroundColor: warna.nonaktif }]}
              onPress={simpanTtd}
              disabled={saving}
            >
              <Text style={styles.btnText}>
                {saving ? "Menyimpan..." : "Saya Sudah Menerima Uang — Tanda Tangani"}
              </Text>
            </TouchableOpacity>
          </>
        )}

        <TouchableOpacity style={[styles.btn, { backgroundColor: warna.biruAbu_455A64, marginTop: 8 }]} onPress={cetak}>
          <Text style={styles.btnText}>Simpan / Cetak Nota (PDF)</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 32 },
  container: { padding: 20, maxWidth: 480, alignSelf: "center", width: "100%" },
  title: { fontSize: 20, fontWeight: "700", color: warna.hijauGelap, marginBottom: 4, textAlign: "center" },
  subtitle: { fontSize: 13, color: warna.teksPudar, marginBottom: 12, textAlign: "center" },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  total: { fontSize: 18, fontWeight: "700", color: warna.hijauTua, marginBottom: 8 },
  muted: { fontSize: 13, color: warna.teksPudar, marginBottom: 6 },
  itemRow: { flexDirection: "row", justifyContent: "space-between", gap: 8, marginBottom: 4 },
  itemText: { fontSize: 13, color: warna.teks, flex: 1 },
  itemUpah: { fontSize: 13, fontWeight: "600", color: warna.teks },
  label: { fontSize: 13, fontWeight: "600", color: warna.abu_374151, marginTop: 12, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: warna.abu_D1D5DB,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  btn: {
    backgroundColor: warna.hijauTua,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 14,
  },
  btnText: { color: warna.putih, fontWeight: "700", fontSize: 15 },
});
