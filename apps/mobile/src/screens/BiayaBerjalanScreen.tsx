import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { konversiBiayaKeKg } from "@cabai/core";
import { formatRupiah } from "../lib/format";
import { muatDataBiayaBerjalan, type DataBiayaBerjalan, type PengeluaranRow } from "../lib/biayaBerjalan";
import { cetakLaporanBiayaBerjalan } from "../lib/cetak";
import { getPenggunaNama } from "../lib/utils";
import { useModalTtd, type PihakTtd } from "../components/TtdMultiModal";
import { warna } from "../lib/tema";

const LABEL_KATEGORI: Record<string, string> = {
  bibit: "Bibit",
  pupuk_dasar: "Pupuk Dasar",
  pupuk_susulan: "Pupuk Susulan",
  pupuk_daun: "Pupuk Daun",
  obat: "Obat",
  tenaga_kerja: "Tenaga Kerja",
  penanaman: "Penanaman",
  penaburan: "Penaburan",
  irigasi: "Irigasi",
  pemangkasan: "Pemangkasan",
  penyiangan: "Penyiangan",
  perawatan: "Perawatan",
  transport: "Transport",
  lain: "Lain-lain",
};

function kgText(kg: number): string {
  return `${kg.toLocaleString("id-ID", { maximumFractionDigits: 1 })} kg`;
}

export default function BiayaBerjalanScreen({
  onBack,
  siklusId,
}: {
  onBack: () => void;
  siklusId: string | null;
}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DataBiayaBerjalan | null>(null);
  const [hargaRef, setHargaRef] = useState("");
  const [hargaAutoTerisi, setHargaAutoTerisi] = useState(false);

  // Blok TTD bersama untuk dokumen cetak
  const { mintaTtd, modalTtd } = useModalTtd();
  const [pengelolaNama, setPengelolaNama] = useState("");
  useEffect(() => {
    void getPenggunaNama().then((n) => {
      if (n) setPengelolaNama(n);
    });
  }, []);
  const pihakSaksi: PihakTtd[] = [
    { peran: "Pengelola", nama: pengelolaNama || undefined },
    { peran: "Saksi" },
  ];
  const cetakTtd = (judul: string, pihak: PihakTtd[], params: object, cetak: (p: any) => void) =>
    mintaTtd({
      judul,
      ringkasan: [`Siklus: ${data?.siklusNama ?? "-"}`],
      pihak,
      jalankan: (ttd) => cetak({ ...params, ttd }),
    });

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const d = await muatDataBiayaBerjalan(siklusId);
      setData(d);
      if (d?.hargaRata2 && !hargaAutoTerisi) {
        setHargaRef(String(d.hargaRata2));
        setHargaAutoTerisi(true);
      }
    } finally {
      setLoading(false);
    }
  }, [siklusId, hargaAutoTerisi]);

  useEffect(() => {
    muat();
  }, [muat]);

  const proj = data?.proj ?? null;
  const hargaRefNum = Number(hargaRef.replace(/\D/g, "") || "0");
  const kg = (rupiah: number) => konversiBiayaKeKg(rupiah, hargaRefNum);

  const perKategori = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of data?.pengeluaran ?? []) {
      m.set(r.kategori, (m.get(r.kategori) ?? 0) + Number(r.total));
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [data?.pengeluaran]);

  // Tabel konversi = bucket yang sama dengan proyeksi.biayaTotal:
  // pengeluaran + upah BELUM + produk FIFO + utang non-pembelian.
  // Upah akumulasi penuh sengaja tidak dipakai agar tidak dobel dengan
  // upah yang sudah tercatat di pengeluaran (sudah dibayar / slip).
  const barisKonversi = useMemo(() => {
    if (!data || !proj) return [];
    const rows: { label: string; rupiah: number; sub?: string }[] = [];
    for (const [kat, total] of perKategori) {
      rows.push({ label: LABEL_KATEGORI[kat] ?? kat, rupiah: total });
    }
    for (const u of data.upahList) {
      if (u.sisa > 0)
        rows.push({
          label: `Upah belum — ${u.nama}`,
          rupiah: u.sisa,
          sub: `dari total ${formatRupiah(u.totalUpah)}`,
        });
    }
    for (const pt of data.produkTerpakai) {
      rows.push({
        label: `Produk — ${pt.nama}`,
        rupiah: pt.nilaiTerpakai,
        sub: `${pt.qtyTerpakai} unit`,
      });
    }
    for (const u of data.utangList) {
      if (u.jenis !== "pembelian") rows.push({ label: `Utang belum — ${u.jenis}`, rupiah: u.sisa });
    }
    return rows.sort((a, b) => b.rupiah - a.rupiah);
  }, [data, proj, perKategori]);

  const totalKonversi = barisKonversi.reduce((a, r) => a + r.rupiah, 0);
  const kgBiaya = proj ? kg(proj.biayaTotal) : 0;
  const kgOmzet = proj ? proj.kgPanen : 0;
  const kgBersih = kgOmzet - kgBiaya;

  return (
    <ScrollView style={styles.stack} contentContainerStyle={{ paddingBottom: 48 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
        </TouchableOpacity>
        {data && proj ? (
          <TouchableOpacity
            style={styles.pdfBtn}
            onPress={() =>
              cetakTtd(
                "Biaya Berjalan & Konversi ke Kg Cabai",
                pihakSaksi,
                { data, hargaReferensi: hargaRefNum || undefined },
                cetakLaporanBiayaBerjalan,
              )
            }
          >
            <Text style={styles.pdfBtnText}>🖨 PDF</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <Text style={styles.sectionTitle}>Biaya Berjalan</Text>
      {data ? <Text style={styles.muted}>Siklus: {data.siklusNama}</Text> : null}

      {loading ? (
        <ActivityIndicator size="large" color={warna.primary} />
      ) : !data || !proj ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Belum ada siklus aktif.</Text>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.label}>Total biaya berjalan</Text>
            <Text style={styles.total}>{formatRupiah(proj.biayaTotal)}</Text>
            <Baris label="Operasional (pengeluaran)" nilai={proj.biayaOperasional} />
            <Baris label="Upah belum dibayar" nilai={proj.upahBelum} />
            <Baris label="Utang belum lunas" nilai={proj.utangBelum} />
            <Baris label="Produk terpakai (FIFO)" nilai={proj.biayaProdukTerpakai} />
            {proj.totalBeliProduk > 0 ? (
              <Text style={styles.muted}>
                Produk: beli {formatRupiah(proj.totalBeliProduk)} · sisa stok estimasi{" "}
                {formatRupiah(proj.nilaiStokEstimasi)}
                {proj.utangPembelian > 0 ? ` · utang pembelian ${formatRupiah(proj.utangPembelian)}` : ""}
              </Text>
            ) : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Konversi biaya ke kg cabai</Text>
            <Text style={styles.muted}>
              Berapa kg cabai yang harus dijual untuk menutup tiap biaya, pada harga referensi.
              {data.hargaRata2 ? ` Otomatis dari rata-rata petikan (${formatRupiah(data.hargaRata2)}/kg) — bisa diubah.` : " Belum ada petikan — isi harga manual."}
            </Text>
            <TextInput
              style={styles.input}
              value={hargaRef}
              onChangeText={(t) => setHargaRef(t.replace(/\D/g, ""))}
              keyboardType="number-pad"
              placeholder="Harga per kg (Rp)"
              placeholderTextColor={warna.nonaktif}
            />
            {hargaRefNum > 0 ? (
              <>
                {/* Ringkasan posisi dalam kg — modal terpakai = biayaTotal proyeksi */}
                <View style={styles.ringkasanKg}>
                  <Text style={styles.ringkasanKgLabel}>Modal terpakai (biaya berjalan) ≈</Text>
                  <Text style={styles.ringkasanKgNilai}>{kgText(kgBiaya)}</Text>
                  <Text style={styles.muted}>
                    {formatRupiah(proj.biayaTotal)} ÷ {formatRupiah(hargaRefNum)}/kg. Omzet panen{" "}
                    {kgText(kgOmzet)} − biaya {kgText(kgBiaya)} ={" "}
                    <Text style={{ color: kgBersih >= 0 ? warna.hijauTua : warna.merah, fontWeight: "700" }}>
                      bersih {kgText(Math.max(0, kgBersih))}
                    </Text>
                  </Text>
                </View>
                {barisKonversi.map((r, i) => (
                  <View key={i} style={styles.konvRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.konvLabel}>{r.label}</Text>
                      {r.sub ? <Text style={styles.muted}>  {r.sub}</Text> : null}
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={styles.konvRupiah}>{formatRupiah(r.rupiah)}</Text>
                      <Text style={styles.konvKg}>= {kgText(kg(r.rupiah))}</Text>
                    </View>
                  </View>
                ))}
                <View style={[styles.konvRow, { borderBottomWidth: 0, paddingTop: 8 }]}>
                  <Text style={[styles.konvLabel, { fontWeight: "800" }]}>Total biaya tercatat</Text>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[styles.konvRupiah, { fontWeight: "800" }]}>{formatRupiah(totalKonversi)}</Text>
                    <Text style={[styles.konvKg, { fontWeight: "800" }]}>= {kgText(kg(totalKonversi))}</Text>
                  </View>
                </View>
                <Text style={[styles.muted, { marginTop: 6 }]}>
                  Catatan: tabel ini = komponen biaya berjalan (sama dengan proyeksi): upah yang
                  sudah dibayar sudah termasuk di pengeluaran, jadi hanya upah belum yang ditambah.
                  Utang jenis pembelian diwakili biaya produk terpakai (FIFO), tidak dihitung dobel.
                </Text>
              </>
            ) : null}
          </View>

          {data.perPetikan.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.label}>Per petikan — rincian grade & konversi kg</Text>
              <Text style={styles.muted}>
                Upah per pekerja diambil presisi dari catatan petikan (absensi.petikan_id).
                Biaya panen dialokasikan per tanggal proporsional kg. Konversi memakai harga/kg
                petikan hari itu.
              </Text>
              {data.perPetikan.map((ev) => {
                const kgPanen = ev.hargaPerKg > 0 ? konversiBiayaKeKg(ev.biayaPanen, ev.hargaPerKg) : 0;
                const kgUpah = ev.hargaPerKg > 0 ? konversiBiayaKeKg(ev.upahPetik, ev.hargaPerKg) : 0;
                const kgTotal = ev.hargaPerKg > 0 ? konversiBiayaKeKg(ev.totalBiaya, ev.hargaPerKg) : 0;
                const kgBersihPetik = ev.kg - kgTotal;
                return (
                  <View key={ev.key} style={styles.petikanBox}>
                    <Text style={styles.petikanJudul}>
                      {ev.tanggal}
                      {ev.petakNama ? ` · ${ev.petakNama}` : ""} — {kgText(ev.kg)} @{" "}
                      {formatRupiah(ev.hargaPerKg)}/kg = {formatRupiah(ev.omzet)}
                    </Text>
                    {ev.grades.map((g, gi) => (
                      <Text key={gi} style={styles.gradeLine}>
                        Grade {g.grade}: {kgText(g.kg)} @ {formatRupiah(g.hargaPerKg)} = {formatRupiah(g.omzet)}
                      </Text>
                    ))}
                    <Baris label="Biaya panen tercatat" nilai={ev.biayaPanen} />
                    <Baris label="  → kg cabai" nilai={0} teks={`${kgText(kgPanen)}`} />
                    {ev.upahPerPekerja.map((u) => (
                      <View key={u.pekerjaId} style={styles.upahPetikRow}>
                        <Text style={styles.upahPetikNama}>
                          Upah {u.nama}: {formatRupiah(u.upah)}
                        </Text>
                        <Text style={styles.upahPetikKg}>
                          = {ev.hargaPerKg > 0 ? kgText(konversiBiayaKeKg(u.upah, ev.hargaPerKg)) : "-"}
                        </Text>
                      </View>
                    ))}
                    {ev.upahPerPekerja.length > 0 ? (
                      <Baris label="  → total upah petik" nilai={0} teks={kgText(kgUpah)} />
                    ) : null}
                    <Baris label="Total biaya petikan" nilai={ev.totalBiaya} />
                    <Baris
                      label="Bersih petikan (omzet − biaya)"
                      nilai={0}
                      teks={`${formatRupiah(ev.omzet - ev.totalBiaya)} = ${kgText(Math.max(0, kgBersihPetik))}`}
                      kuat
                    />
                  </View>
                );
              })}
            </View>
          ) : null}

          {data.upahList.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.label}>Upah per pekerja (siklus, akumulasi)</Text>
              <Text style={styles.muted}>
                Memo: total upah yang sudah + belum dibayar. Yang sudah dibayar sudah termasuk di
                pengeluaran; di tabel konversi hanya sisa belum yang dihitung.
              </Text>
              {data.upahList.map((u, i) => (
                <View key={i} style={styles.konvRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.konvLabel}>{u.nama}</Text>
                    <Text style={styles.muted}>
                      terbayar {formatRupiah(u.terbayar)}
                      {u.sisa > 0 ? ` · sisa ${formatRupiah(u.sisa)}` : " · lunas"}
                    </Text>
                  </View>
                  <Text style={styles.konvRupiah}>{formatRupiah(u.totalUpah)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.label}>Riwayat pengeluaran ({data.pengeluaran.length})</Text>
            {data.pengeluaran.length === 0 ? (
              <Text style={styles.muted}>Belum ada pengeluaran tercatat.</Text>
            ) : (
              data.pengeluaran.slice(0, 60).map((r: PengeluaranRow) => (
                <View key={r.id} style={styles.riwayatRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.konvLabel}>
                      {r.tanggal} · {LABEL_KATEGORI[r.kategori] ?? r.kategori}
                    </Text>
                    <Text style={styles.muted} numberOfLines={1}>
                      {r.barang_jasa}
                      {r.kegiatan ? ` · ${r.kegiatan}` : ""}
                      {r.metode ? ` · ${r.metode}` : ""}
                    </Text>
                  </View>
                  <Text style={styles.konvRupiah}>{formatRupiah(Number(r.total))}</Text>
                </View>
              ))
            )}
          </View>
        </>
      )}
      {modalTtd}
    </ScrollView>
  );
}

function Baris({
  label,
  nilai,
  teks,
  kuat,
}: {
  label: string;
  nilai: number;
  teks?: string;
  kuat?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, kuat && { color: warna.hijauTua, fontWeight: "800" }]}>
        {teks ?? formatRupiah(nilai)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { flex: 1, backgroundColor: warna.abu_F5F5F5, padding: 16, gap: 10 },
  backBtn: { paddingVertical: 8 },
  backBtnText: { color: warna.biru, fontWeight: "700" },
  pdfBtn: {
    backgroundColor: warna.hijauTua,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pdfBtnText: { color: warna.putih, fontWeight: "800", fontSize: 13 },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: warna.biruAbu_263238 },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  label: { fontSize: 14, fontWeight: "800", color: warna.biruAbu_37474F },
  total: { fontSize: 22, fontWeight: "800", color: warna.hijauTua },
  muted: { fontSize: 12, color: warna.teksPudar2, lineHeight: 17 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: warna.abu_F0F0F0,
  },
  rowLabel: { fontSize: 13, color: warna.biruAbu_546E7A, flex: 1, paddingRight: 8 },
  rowValue: { fontSize: 13, fontWeight: "700", color: warna.biruAbu_263238 },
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
  ringkasanKg: {
    backgroundColor: warna.lime_F1F8E9,
    borderRadius: 8,
    padding: 10,
    gap: 2,
    marginBottom: 4,
  },
  ringkasanKgLabel: { fontSize: 12, fontWeight: "700", color: warna.lime_33691E },
  ringkasanKgNilai: { fontSize: 18, fontWeight: "800", color: warna.hijauTua },
  konvRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: warna.abu_F0F0F0,
    gap: 8,
  },
  konvLabel: { fontSize: 13, fontWeight: "600", color: warna.biruAbu_37474F },
  konvRupiah: { fontSize: 12, fontWeight: "700", color: warna.biruAbu_263238 },
  konvKg: { fontSize: 11, color: warna.hijau, fontWeight: "700" },
  petikanBox: {
    borderWidth: 1,
    borderColor: warna.garis,
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
    gap: 2,
  },
  petikanJudul: { fontSize: 13, fontWeight: "800", color: warna.biruAbu_263238, marginBottom: 4 },
  gradeLine: { fontSize: 12, color: warna.biruAbu_546E7A, paddingLeft: 8 },
  upahPetikRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 2,
    paddingLeft: 8,
  },
  upahPetikNama: { fontSize: 12, color: warna.biruAbu_546E7A, flex: 1 },
  upahPetikKg: { fontSize: 11, color: warna.hijau, fontWeight: "700" },
  riwayatRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: warna.abu_F5F5F5,
    gap: 8,
  },
});
