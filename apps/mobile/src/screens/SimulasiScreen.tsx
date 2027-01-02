import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { warna } from "../lib/tema";
import {
  formatKgEkuivalen,
  hitungSimulasiPanen,
  type SimulasiPanenInput,
} from "@cabai/core";
import { formatRupiah } from "../lib/format";

function parseAngka(teks: string): number {
  return Number(teks.replace(/\D/g, "") || "0");
}

function parseDesimal(teks: string): number {
  const n = Number(teks.replace(/\./g, "").replace(",", ".") || "0");
  return Number.isFinite(n) ? n : 0;
}

export default function SimulasiScreen({ onBack }: { onBack: () => void }) {
  const [harga, setHarga] = useState("");
  const [kgPetikan, setKgPetikan] = useState("");
  const [jumlahPetikan, setJumlahPetikan] = useState("");
  const [pekerja, setPekerja] = useState("");
  const [upah, setUpah] = useState("");
  const [targetLaba, setTargetLaba] = useState("");

  const input: SimulasiPanenInput = useMemo(
    () => ({
      hargaJualPerKg: parseAngka(harga),
      kgPerPetikan: parseDesimal(kgPetikan),
      jumlahPetikan: parseAngka(jumlahPetikan),
      jumlahPekerja: parseAngka(pekerja),
      upahPerPekerja: parseAngka(upah),
      targetLabaPerPetikan: parseAngka(targetLaba) || undefined,
    }),
    [harga, kgPetikan, jumlahPetikan, pekerja, upah, targetLaba],
  );

  const hasil = useMemo(() => hitungSimulasiPanen(input), [input]);
  const adaInput =
    input.hargaJualPerKg > 0 || input.kgPerPetikan > 0 || input.jumlahPetikan > 0;

  const baris: { label: string; nilai: string; kuat?: boolean }[] = [
    { label: "Total kg (estimasi)", nilai: `${hasil.totalKg.toLocaleString("id-ID", { maximumFractionDigits: 1 })} kg` },
    { label: "Omzet total", nilai: formatRupiah(hasil.omzetTotal) },
    { label: "Upah panen total", nilai: formatRupiah(hasil.upahTotal) },
    { label: "Laba kotor panen", nilai: formatRupiah(hasil.labaTotal), kuat: true },
    { label: "Laba per petikan", nilai: formatRupiah(hasil.labaPerPetikan) },
    { label: "Upah per kg hasil", nilai: formatRupiah(Math.round(hasil.upahPerKg)) },
    { label: "Upah vs omzet", nilai: `${hasil.persenUpah.toFixed(1)}%` },
  ];

  return (
    <ScrollView style={styles.stack} contentContainerStyle={{ paddingBottom: 40 }}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Simulasi Panen</Text>
      <Text style={styles.muted}>
        Kalkulator what-if — tidak menyimpan data. Geser angka untuk melihat laba & titik impas.
      </Text>

      <View style={styles.card}>
        <Text style={styles.label}>Asumsi</Text>
        <Field label="Harga jual per kg (Rp)" value={harga} onChange={setHarga} placeholder="15000" />
        <Field label="Kg per petikan" value={kgPetikan} onChange={setKgPetikan} placeholder="20" desimal />
        <Field label="Jumlah petikan" value={jumlahPetikan} onChange={setJumlahPetikan} placeholder="5" />
        <Field label="Jumlah pekerja per petikan" value={pekerja} onChange={setPekerja} placeholder="2" />
        <Field label="Upah per pekerja per petikan (Rp)" value={upah} onChange={setUpah} placeholder="50000" />
        <Field label="Target laba per petikan (Rp, opsional)" value={targetLaba} onChange={setTargetLaba} placeholder="100000" />
      </View>

      {adaInput ? (
        <>
          <View style={styles.card}>
            <Text style={styles.label}>Hasil Simulasi</Text>
            {baris.map((b) => (
              <View key={b.label} style={styles.row}>
                <Text style={styles.rowLabel}>{b.label}</Text>
                <Text style={[styles.rowValue, b.kuat && { color: warna.hijauTua, fontWeight: "800" }]}>
                  {b.nilai}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Titik Impas per Petikan</Text>
            <Text style={styles.muted}>
              Dengan harga {formatRupiah(input.hargaJualPerKg)}/kg dan upah{" "}
              {formatRupiah(hasil.upahPerPetikan)}/petikan:
            </Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Kg minimum agar impas (upah tertutup)</Text>
              <Text style={styles.rowValue}>{formatKgEkuivalen(hasil.kgImpianPerPetikan)}</Text>
            </View>
            {input.targetLabaPerPetikan ? (
              <View style={styles.row}>
                <Text style={styles.rowLabel}>Kg untuk target laba</Text>
                <Text style={styles.rowValue}>{formatKgEkuivalen(hasil.kgTargetPerPetikan)}</Text>
              </View>
            ) : null}
            {input.kgPerPetikan > 0 && input.hargaJualPerKg > 0 ? (
              <Text style={[styles.muted, { marginTop: 6 }]}>
                Petikan {kgPetikan.replace(",", ".")} kg → omzet{" "}
                {formatRupiah(Math.round(parseDesimal(kgPetikan) * input.hargaJualPerKg))}, margin
                sebelum biaya lain {formatRupiah(hasil.marginPerKg > 0 ? Math.round(hasil.marginPerKg * parseDesimal(kgPetikan)) : 0)}.
              </Text>
            ) : null}
          </View>
        </>
      ) : (
        <View style={styles.card}>
          <Text style={styles.muted}>Isi asumsi di atas untuk melihat hasil simulasi.</Text>
        </View>
      )}
    </ScrollView>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  desimal,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  desimal?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        keyboardType={desimal ? "decimal-pad" : "number-pad"}
        placeholder={placeholder}
        placeholderTextColor={warna.nonaktif}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { flex: 1, backgroundColor: warna.abu_F5F5F5, padding: 16, gap: 10 },
  backBtn: { paddingVertical: 8 },
  backBtnText: { color: warna.biru, fontWeight: "700" },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: warna.biruAbu_263238 },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  label: { fontSize: 14, fontWeight: "800", color: warna.biruAbu_37474F },
  muted: { fontSize: 12, color: warna.teksPudar2, lineHeight: 17 },
  field: { gap: 4 },
  fieldLabel: { fontSize: 12, fontWeight: "600", color: warna.biruAbu_546E7A },
  input: {
    borderWidth: 1,
    borderColor: warna.biruAbu_CFD8DC,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    color: warna.biruAbu_263238,
    backgroundColor: warna.abu_FAFAFA,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: warna.abu_F0F0F0,
  },
  rowLabel: { fontSize: 13, color: warna.biruAbu_546E7A, flex: 1, paddingRight: 8 },
  rowValue: { fontSize: 13, fontWeight: "700", color: warna.biruAbu_263238 },
});
