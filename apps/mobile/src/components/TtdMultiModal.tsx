import React, { useEffect, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { TtdCanvas } from "./TtdCanvas";

export interface PihakTtd {
  nama: string;
  peran: string;
}

export interface HasilTtd {
  nama: string;
  peran: string;
  dataUrl: string | null;
}

interface TtdMultiModalProps {
  visible: boolean;
  judul: string;
  ringkasan: string[];
  pihakList: PihakTtd[];
  onClose: () => void;
  onCetak: (hasilTtd: HasilTtd[]) => void;
}

/**
 * Modal pratinjau dokumen + tanda tangan digital multi-pihak.
 * Hasil TTD (PNG data URL) langsung dikirim ke generator PDF.
 */
export function TtdMultiModal({
  visible,
  judul,
  ringkasan,
  pihakList,
  onClose,
  onCetak,
}: TtdMultiModalProps) {
  const [ttdMap, setTtdMap] = useState<Record<number, string | null>>({});

  useEffect(() => {
    if (visible) {
      setTtdMap({});
    }
  }, [visible]);

  function handleCetak() {
    const hasil: HasilTtd[] = pihakList.map((p, idx) => ({
      nama: p.nama,
      peran: p.peran,
      dataUrl: ttdMap[idx] ?? null,
    }));
    onCetak(hasil);
  }

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>{judul}</Text>
            <View style={styles.summaryBox}>
              {ringkasan.map((b, i) => (
                <Text key={i} style={styles.summaryText}>
                  • {b}
                </Text>
              ))}
            </View>

            {pihakList.map((p, idx) => (
              <View key={`${p.peran}-${idx}`} style={styles.signerBox}>
                <Text style={styles.signerTitle}>
                  {p.peran}: {p.nama}
                </Text>
                <TtdCanvas
                  onChangeSignature={(url) =>
                    setTtdMap((prev) => ({ ...prev, [idx]: url }))
                  }
                />
              </View>
            ))}

            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.btn, styles.cancelBtn]}
                onPress={onClose}
              >
                <Text style={styles.cancelText}>Tutup</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.primaryBtn]}
                onPress={handleCetak}
              >
                <Text style={styles.primaryText}>Cetak / Simpan PDF</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Helper untuk merender blok TTD HTML (termasuk gambar goresan TTD digital) di dalam PDF.
 */
export function renderBlokTtdHtml(hasilTtd: HasilTtd[]): string {
  return `<div style="display:flex;flex-wrap:wrap;gap:28px;margin-top:40px">${hasilTtd
    .map(
      (h) =>
        `<div style="min-width:160px;text-align:center">` +
        `<div style="font-size:12px;color:#374151;margin-bottom:4px">${h.peran}</div>` +
        (h.dataUrl
          ? `<img src="${h.dataUrl}" style="height:64px;max-width:160px;object-fit:contain;display:block;margin:0 auto" />`
          : `<div style="height:64px"></div>`) +
        `<div style="border-top:1px solid #111;padding-top:4px;font-weight:600;font-size:13px">( ${h.nama} )</div>` +
        `</div>`,
    )
    .join("")}</div>`;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 16,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    maxHeight: "90%",
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1B5E20",
    marginBottom: 8,
  },
  summaryBox: {
    backgroundColor: "#F5F7F5",
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
    gap: 4,
  },
  summaryText: {
    fontSize: 13,
    color: "#374151",
  },
  signerBox: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  signerTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1B4332",
  },
  rowBtns: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  btn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtn: {
    backgroundColor: "#EEEEEE",
  },
  cancelText: {
    color: "#424242",
    fontWeight: "600",
  },
  primaryBtn: {
    backgroundColor: "#1B5E20",
  },
  primaryText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
});
