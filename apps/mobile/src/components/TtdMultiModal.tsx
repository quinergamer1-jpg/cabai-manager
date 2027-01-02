import React, { useCallback, useEffect, useState } from "react";
import { warna } from "../lib/tema";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { TtdCanvas } from "./TtdCanvas";
import { todayIso } from "../lib/utils";
import { formatTanggalNota } from "../lib/tanggalNota";
import type { PihakTtd as PihakTtdCetak } from "../lib/cetak";

export interface PihakTtd {
  nama?: string;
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
  const [namaMap, setNamaMap] = useState<Record<number, string>>({});

  useEffect(() => {
    if (visible) {
      setTtdMap({});
      setNamaMap({});
    }
  }, [visible]);

  function handleCetak() {
    const hasil: HasilTtd[] = pihakList.map((p, idx) => ({
      nama: (namaMap[idx] ?? p.nama ?? "").trim(),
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
                  {p.peran}
                </Text>
                <TextInput
                  style={styles.namaInput}
                  value={namaMap[idx] ?? p.nama ?? ""}
                  onChangeText={(t) =>
                    setNamaMap((prev) => ({ ...prev, [idx]: t }))
                  }
                  placeholder="Nama penanda tangan (kosongkan untuk titik-titik)"
                  placeholderTextColor={warna.nonaktif}
                />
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
        `<div style="font-size:12px;color:${warna.abu_374151};margin-bottom:4px">${h.peran}</div>` +
        (h.dataUrl
          ? `<img src="${h.dataUrl}" style="height:64px;max-width:160px;object-fit:contain;display:block;margin:0 auto" />`
          : `<div style="height:64px"></div>`) +
        `<div style="border-top:1px solid ${warna.abu_111111};padding-top:4px;font-weight:600;font-size:13px">( ${h.nama} )</div>` +
        `</div>`,
    )
    .join("")}</div>`;
}

export interface KonteksTtd {
  judul: string;
  ringkasan: string[];
  pihak: PihakTtd[];
  jalankan: (ttd: PihakTtdCetak[]) => void;
}

/**
 * Hook bersama: buka TtdMultiModal lalu teruskan hasil TTD
 * (peran, nama, gambar goresan, tanggal) ke fungsi cetak mana pun
 * yang menerima param `ttd` dari lib/cetak.
 */
export function useModalTtd() {
  const [konteks, setKonteks] = useState<KonteksTtd | null>(null);
  const mintaTtd = useCallback((k: KonteksTtd) => setKonteks(k), []);
  const tutup = useCallback(() => setKonteks(null), []);

  const modalTtd = (
    <TtdMultiModal
      visible={konteks !== null}
      judul={konteks?.judul ?? ""}
      ringkasan={konteks?.ringkasan ?? []}
      pihakList={konteks?.pihak ?? []}
      onClose={tutup}
      onCetak={(hasil) => {
        const ttd: PihakTtdCetak[] = hasil.map((h) => ({
          peran: h.peran,
          nama: h.nama || null,
          gambar: h.dataUrl,
          tanggal: formatTanggalNota(todayIso(), true),
        }));
        const jalankan = konteks?.jalankan;
        setKonteks(null);
        jalankan?.(ttd);
      }}
    />
  );

  return { mintaTtd, modalTtd };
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
    fontSize: 18,
    fontWeight: "700",
    color: warna.hijauTua,
    marginBottom: 8,
  },
  summaryBox: {
    backgroundColor: warna.latar,
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
    gap: 4,
  },
  summaryText: {
    fontSize: 13,
    color: warna.abu_374151,
  },
  signerBox: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: warna.abu_E5E7EB,
  },
  signerTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: warna.hijauGelap,
  },
  namaInput: {
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    color: warna.teks,
    backgroundColor: warna.putih,
    marginTop: 6,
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
    backgroundColor: warna.abuMuda,
  },
  cancelText: {
    color: warna.teksLembut,
    fontWeight: "600",
  },
  primaryBtn: {
    backgroundColor: warna.hijauTua,
  },
  primaryText: {
    color: warna.putih,
    fontWeight: "700",
  },
});
