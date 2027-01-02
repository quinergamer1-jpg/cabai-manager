import React, { useEffect, useState } from "react";
import { warna } from "../lib/tema";
import {
  Alert,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { formatWaktuWib, hitungHst } from "@cabai/core";
import { formatHst } from "../lib/format";
import { supabase } from "../lib/supabase";

export interface HasilKameraTelegram {
  messageId: string;
  jenis: "pertumbuhan" | "hama" | "penyakit";
  tingkat: "ringan" | "sedang" | "berat";
  catatan: string;
}

interface KameraCapModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: (hasil: HasilKameraTelegram) => void;
  namaPetak: string;
  tanggalTanam: string | null;
  initialJenis: "pertumbuhan" | "hama" | "penyakit";
  initialTingkat: "ringan" | "sedang" | "berat";
}

/**
 * Menggambar watermark/cap info kejadian di pojok bawah gambar menggunakan Canvas (Web).
 */
async function buatGambarDenganCap(
  dataUrl: string,
  barisInfo: string[],
): Promise<string> {
  if (Platform.OS !== "web" || typeof document === "undefined") {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const maxW = 1280;
      const scale = img.width > maxW ? maxW / img.width : 1;
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      ctx.drawImage(img, 0, 0, w, h);

      const fontSize = Math.max(16, Math.round(w * 0.024));
      const lineHeight = Math.round(fontSize * 1.4);
      const padding = Math.round(fontSize * 0.9);
      const boxHeight = barisInfo.length * lineHeight + padding * 2;

      ctx.fillStyle = warna.latarKamera;
      ctx.fillRect(0, h - boxHeight, w, boxHeight);

      ctx.fillStyle = warna.putih;
      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.textBaseline = "top";

      barisInfo.forEach((baris, idx) => {
        ctx.fillText(baris, padding, h - boxHeight + padding + idx * lineHeight, w - padding * 2);
      });

      resolve(canvas.toDataURL("image/jpeg", 0.88));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function KameraCapModal({
  visible,
  onClose,
  onSuccess,
  namaPetak,
  tanggalTanam,
  initialJenis,
  initialTingkat,
}: KameraCapModalProps) {
  const [rawImage, setRawImage] = useState<string | null>(null);
  const [stampedImage, setStampedImage] = useState<string | null>(null);
  const [waktuWib, setWaktuWib] = useState<string>("");
  const [lokasi, setLokasi] = useState<string>("Mengambil lokasi GPS...");
  const [gpsCoords, setGpsCoords] = useState<{ lat: string; lon: string } | null>(null);
  const [hstText, setHstText] = useState<string>("-");
  const [jenis, setJenis] = useState<"pertumbuhan" | "hama" | "penyakit">(initialJenis);
  const [tingkat, setTingkat] = useState<"ringan" | "sedang" | "berat">(initialTingkat);
  const [catatan, setCatatan] = useState<string>("");
  const [sending, setSending] = useState<boolean>(false);

  function ambilGps() {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      setLokasi("Mengambil lokasi GPS...");
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude.toFixed(6);
          const lon = pos.coords.longitude.toFixed(6);
          setGpsCoords({ lat, lon });
          setLokasi(`${namaPetak || "Lahan"} (${lat}, ${lon})`);
        },
        (err) => {
          setGpsCoords(null);
          setLokasi(`${namaPetak || "Lahan"} (GPS gagal: ${err.message || "izin ditolak"})`);
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
      );
    } else {
      setGpsCoords(null);
      setLokasi(namaPetak || "Lokasi GPS tidak tersedia");
    }
  }

  useEffect(() => {
    if (!visible) return;
    setJenis(initialJenis);
    setTingkat(initialTingkat);
    setRawImage(null);
    setStampedImage(null);
    setCatatan("");

    const sekarang = new Date();
    setWaktuWib(formatWaktuWib(sekarang));

    const hst = hitungHst(tanggalTanam, sekarang);
    setHstText(hst !== null ? formatHst(hst) : "HST belum tersedia");

    ambilGps();
  }, [visible, namaPetak, tanggalTanam, initialJenis, initialTingkat]);

  useEffect(() => {
    if (!rawImage) return;
    // Cap gambar dibuat ringkas agar tidak terlalu ramai; detail koordinat & link Maps dikirim di teks Telegram.
    const baris: string[] = [
      `Waktu: ${waktuWib}`,
      `Lokasi: ${namaPetak || "Lahan"} | ${hstText}`,
      `Masalah: ${jenis.toUpperCase()} (${tingkat})`,
    ];
    if (catatan.trim()) {
      baris.push(`Catatan: ${catatan.trim()}`);
    }

    let cancelled = false;
    buatGambarDenganCap(rawImage, baris).then((res) => {
      if (!cancelled) setStampedImage(res);
    });
    return () => {
      cancelled = true;
    };
  }, [rawImage, waktuWib, namaPetak, hstText, jenis, tingkat, catatan]);

  function bukaKameraWeb() {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      Alert.alert("Info", "Fitur kamera langsung saat ini tersedia di versi web/PWA.");
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.setAttribute("capture", "environment");
    input.onchange = (e: Event) => {
      const target = e.target as HTMLInputElement;
      const file = target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setWaktuWib(formatWaktuWib(new Date()));
          setRawImage(reader.result);
        }
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  async function kirimKeTelegram() {
    if (!stampedImage) {
      Alert.alert("Foto belum ada", "Ambil foto terlebih dahulu.");
      return;
    }
    setSending(true);
    try {
      const caption = [
        `📸 Laporan Kejadian (${hstText})`,
        `🕒 ${waktuWib}`,
        `📍 ${lokasi}`,
        gpsCoords ? `🗺️ Maps: https://maps.google.com/?q=${gpsCoords.lat},${gpsCoords.lon}` : "",
        `⚠️ Masalah: ${jenis} (${tingkat})`,
        catatan.trim() ? `📝 Catatan: ${catatan.trim()}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const { data, error } = await supabase.functions.invoke("kirim-foto-telegram", {
        body: { imageBase64: stampedImage, caption },
      });

      if (error || !data?.ok) {
        throw new Error(error?.message || data?.error || "Gagal mengirim ke Telegram.");
      }

      Alert.alert("Berhasil", `Foto terkirim ke Telegram (ID: ${data.message_id}).`);
      onSuccess({
        messageId: String(data.message_id),
        jenis,
        tingkat,
        catatan: catatan.trim(),
      });
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengirim foto ke Telegram.";
      Alert.alert("Gagal", msg);
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>Kamera Kejadian & Auto-Stamp</Text>
            <Text style={styles.infoText}>
              {waktuWib} • {hstText}
            </Text>
            <Text style={styles.infoText}>Lokasi: {lokasi}</Text>

            <TouchableOpacity style={styles.cameraBtn} onPress={bukaKameraWeb}>
              <Text style={styles.cameraBtnText}>
                {rawImage ? "Ambil Ulang Foto" : "Buka Kamera / Pilih Foto"}
              </Text>
            </TouchableOpacity>

            {stampedImage && (
              <Image
                source={{ uri: stampedImage }}
                style={styles.preview}
                resizeMode="contain"
              />
            )}

            <Text style={styles.label}>Masalah pada Gambar</Text>
            <View style={styles.chipRow}>
              {(["pertumbuhan", "hama", "penyakit"] as const).map((j) => (
                <TouchableOpacity
                  key={j}
                  style={[styles.chip, jenis === j && styles.chipActive]}
                  onPress={() => setJenis(j)}
                >
                  <Text style={[styles.chipText, jenis === j && styles.chipTextActive]}>{j}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Tingkat Kejadian</Text>
            <View style={styles.chipRow}>
              {(["ringan", "sedang", "berat"] as const).map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.chip, tingkat === t && styles.chipActive]}
                  onPress={() => setTingkat(t)}
                >
                  <Text style={[styles.chipText, tingkat === t && styles.chipTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Catatan Kejadian di Gambar</Text>
            <TextInput
              style={styles.input}
              value={catatan}
              onChangeText={setCatatan}
              placeholder="Contoh: Daun keriting di baris 3"
            />

            <View style={styles.rowBtns}>
              <TouchableOpacity style={[styles.cancelBtn, styles.flexBtn]} onPress={onClose}>
                <Text style={styles.cancelBtnText}>Tutup</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn, (!stampedImage || sending) && styles.disabledBtn]}
                onPress={kirimKeTelegram}
                disabled={!stampedImage || sending}
              >
                <Text style={styles.primaryBtnText}>
                  {sending ? "Mengirim..." : "Kirim ke Telegram"}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: warna.latarModal,
    justifyContent: "center",
    padding: 16,
  },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    maxHeight: "90%",
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: warna.hijauGelap,
    marginBottom: 6,
  },
  infoText: {
    fontSize: 12,
    color: warna.abu_4B5563,
    marginBottom: 2,
  },
  cameraBtn: {
    backgroundColor: warna.hijau_2D6A4F,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
    marginVertical: 10,
  },
  cameraBtnText: {
    color: warna.putih,
    fontWeight: "600",
  },
  preview: {
    width: "100%",
    height: 220,
    borderRadius: 8,
    backgroundColor: warna.abu_111827,
    marginBottom: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: warna.abu_374151,
    marginTop: 8,
    marginBottom: 4,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 4,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: warna.abu_D1D5DB,
    backgroundColor: warna.abu_F9FAFB,
  },
  chipActive: {
    backgroundColor: warna.hijauGelap,
    borderColor: warna.hijauGelap,
  },
  chipText: {
    fontSize: 12,
    color: warna.abu_374151,
  },
  chipTextActive: {
    color: warna.putih,
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderColor: warna.abu_D1D5DB,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: warna.putih,
  },
  rowBtns: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  flexBtn: {
    flex: 1,
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: warna.abu_D1D5DB,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
  },
  cancelBtnText: {
    color: warna.abu_374151,
    fontWeight: "600",
  },
  primaryBtn: {
    backgroundColor: warna.hijauGelap,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
  },
  primaryBtnText: {
    color: warna.putih,
    fontWeight: "600",
  },
  disabledBtn: {
    backgroundColor: warna.nonaktif,
  },
});
