import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { konversiBiayaKeKg } from "@cabai/core";
import { formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { hitungProyeksiBerjalan, type ProyeksiBerjalan } from "../lib/proyeksi";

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

interface PengeluaranRow {
  id: string;
  tanggal: string;
  kategori: string;
  barang_jasa: string;
  total: number;
  kegiatan: string | null;
  metode: string | null;
}

interface UpahPekerja {
  nama: string;
  totalUpah: number;
  terbayar: number;
  sisa: number;
}

interface UtangRow {
  jenis: string;
  sisa: number;
}

export default function BiayaBerjalanScreen({
  onBack,
  siklusId,
}: {
  onBack: () => void;
  siklusId: string | null;
}) {
  const [loading, setLoading] = useState(true);
  const [siklusNama, setSiklusNama] = useState("");
  const [proj, setProj] = useState<ProyeksiBerjalan | null>(null);
  const [pengeluaran, setPengeluaran] = useState<PengeluaranRow[]>([]);
  const [upahList, setUpahList] = useState<UpahPekerja[]>([]);
  const [utangList, setUtangList] = useState<UtangRow[]>([]);
  const [produkNama, setProdukNama] = useState<Map<string, string>>(new Map());
  const [hargaRef, setHargaRef] = useState("");
  const [hargaAuto, setHargaAuto] = useState<number | null>(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const kolom = "id, nama";
      let s: { id: string; nama: string } | null = null;
      if (siklusId) {
        const { data: list } = await supabase
          .from("siklus")
          .select(kolom)
          .eq("id", siklusId)
          .is("ditutup_at", null)
          .limit(1);
        s = list?.[0] ?? null;
      }
      if (!s) s = await fetchSiklusAktif(kolom);
      if (!s) {
        setProj(null);
        setSiklusNama("");
        return;
      }
      setSiklusNama(s.nama);

      const [p, keluar, pekerja, absensi, utang, utPel, produk, petik] = await Promise.all([
        hitungProyeksiBerjalan(s.id).catch(() => null),
        supabase
          .from("pengeluaran")
          .select("id, tanggal, kategori, barang_jasa, total, kegiatan, metode")
          .eq("siklus_id", s.id)
          .order("tanggal", { ascending: false })
          .limit(300),
        supabase.from("pekerja").select("id, nama").eq("siklus_id", s.id).is("deleted_at", null),
        supabase
          .from("absensi")
          .select("pekerja_id, upah, terbayar, status_bayar")
          .eq("siklus_id", s.id)
          .limit(5000),
        supabase
          .from("utang")
          .select("id, jenis, jumlah")
          .eq("siklus_id", s.id)
          .eq("status", "belum_lunas")
          .is("deleted_at", null),
        supabase.from("utang_pelunasan").select("utang_id, jumlah").eq("siklus_id", s.id).is("deleted_at", null),
        supabase.from("produk").select("id, nama").is("deleted_at", null),
        supabase.from("petikan").select("kg, harga_per_kg").eq("siklus_id", s.id),
      ]);

      setProj(p);
      setPengeluaran((keluar.data ?? []) as PengeluaranRow[]);

      // Upah per pekerja (akumulasi penuh, tandai sisa belum dibayar)
      const namaMap = new Map((pekerja.data ?? []).map((w: any) => [w.id, w.nama]));
      const upahMap = new Map<string, { total: number; terbayar: number }>();
      for (const a of absensi.data ?? []) {
        const cur = upahMap.get(a.pekerja_id) ?? { total: 0, terbayar: 0 };
        cur.total += Number(a.upah ?? 0);
        cur.terbayar += Number(a.terbayar ?? 0);
        upahMap.set(a.pekerja_id, cur);
      }
      setUpahList(
        [...upahMap.entries()]
          .map(([id, v]) => ({
            nama: namaMap.get(id) ?? "Pekerja",
            totalUpah: v.total,
            terbayar: v.terbayar,
            sisa: Math.max(0, v.total - v.terbayar),
          }))
          .sort((a, b) => b.totalUpah - a.totalUpah),
      );

      // Utang belum per jenis (sisa setelah pelunasan)
      const pelMap = new Map<string, number>();
      for (const pl of utPel.data ?? []) {
        pelMap.set(pl.utang_id, (pelMap.get(pl.utang_id) ?? 0) + Number(pl.jumlah));
      }
      const utMap = new Map<string, number>();
      for (const u of utang.data ?? []) {
        const sisa = Math.max(0, Number(u.jumlah) - (pelMap.get(u.id) ?? 0));
        utMap.set(u.jenis, (utMap.get(u.jenis) ?? 0) + sisa);
      }
      setUtangList([...utMap.entries()].map(([jenis, sisa]) => ({ jenis, sisa })).filter((u) => u.sisa > 0));

      setProdukNama(new Map((produk.data ?? []).map((pr: any) => [pr.id, pr.nama])));

      // Harga referensi = rata-rata tertimbang harga_per_kg petikan
      const rows = petik.data ?? [];
      const totalKg = rows.reduce((a, r: any) => a + Number(r.kg ?? 0), 0);
      const auto =
        totalKg > 0
          ? Math.round(rows.reduce((a, r: any) => a + Number(r.kg ?? 0) * Number(r.harga_per_kg ?? 0), 0) / totalKg)
          : null;
      setHargaAuto(auto);
      if (!hargaRef) setHargaRef(auto ? String(auto) : "");
    } finally {
      setLoading(false);
    }
  }, [siklusId, hargaRef]);

  useEffect(() => {
    muat();
  }, [muat]);

  const hargaRefNum = Number(hargaRef.replace(/\D/g, "") || "0");
  const kg = (rupiah: number) => konversiBiayaKeKg(rupiah, hargaRefNum);

  // Pengeluaran per kategori untuk tabel konversi
  const perKategori = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of pengeluaran) m.set(r.kategori, (m.get(r.kategori) ?? 0) + Number(r.total));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [pengeluaran]);

  const barisKonversi = useMemo(() => {
    const rows: { label: string; rupiah: number; sub?: string }[] = [];
    for (const [kat, total] of perKategori) {
      rows.push({ label: LABEL_KATEGORI[kat] ?? kat, rupiah: total });
    }
    for (const u of upahList) {
      if (u.totalUpah > 0)
        rows.push({ label: `Upah — ${u.nama}`, rupiah: u.totalUpah, sub: u.sisa > 0 ? `sisa ${formatRupiah(u.sisa)}` : "lunas" });
    }
    if (proj) {
      for (const pt of proj.produkTerpakai) {
        rows.push({
          label: `Produk — ${produkNama.get(pt.produk_id) ?? "?"}`,
          rupiah: pt.nilaiTerpakai,
          sub: `${pt.qtyTerpakai} ${"unit"}`,
        });
      }
      for (const u of utangList) {
        rows.push({ label: `Utang belum — ${u.jenis}`, rupiah: u.sisa });
      }
    }
    return rows.sort((a, b) => b.rupiah - a.rupiah);
  }, [perKategori, upahList, proj, produkNama, utangList]);

  const totalKonversi = barisKonversi.reduce((a, r) => a + r.rupiah, 0);

  return (
    <ScrollView style={styles.stack} contentContainerStyle={{ paddingBottom: 48 }}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Biaya Berjalan</Text>
      {siklusNama ? <Text style={styles.muted}>Siklus: {siklusNama}</Text> : null}

      {loading ? (
        <ActivityIndicator size="large" color="#1B5E20" />
      ) : !proj ? (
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
              {hargaAuto ? ` Otomatis dari rata-rata petikan (${formatRupiah(hargaAuto)}/kg) — bisa diubah.` : " Belum ada petikan — isi harga manual."}
            </Text>
            <TextInput
              style={styles.input}
              value={hargaRef}
              onChangeText={(t) => setHargaRef(t.replace(/\D/g, ""))}
              keyboardType="number-pad"
              placeholder="Harga per kg (Rp)"
              placeholderTextColor="#9E9E9E"
            />
            {hargaRefNum > 0 ? (
              <>
                {barisKonversi.map((r, i) => (
                  <View key={i} style={styles.konvRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.konvLabel}>{r.label}</Text>
                      {r.sub ? <Text style={styles.muted}>  {r.sub}</Text> : null}
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={styles.konvRupiah}>{formatRupiah(r.rupiah)}</Text>
                      <Text style={styles.konvKg}>= {kg(r.rupiah).toLocaleString("id-ID", { maximumFractionDigits: 1 })} kg</Text>
                    </View>
                  </View>
                ))}
                <View style={[styles.konvRow, { borderBottomWidth: 0, paddingTop: 8 }]}>
                  <Text style={[styles.konvLabel, { fontWeight: "800" }]}>Total biaya tercatat</Text>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[styles.konvRupiah, { fontWeight: "800" }]}>{formatRupiah(totalKonversi)}</Text>
                    <Text style={[styles.konvKg, { fontWeight: "800" }]}>
                      = {kg(totalKonversi).toLocaleString("id-ID", { maximumFractionDigits: 1 })} kg
                    </Text>
                  </View>
                </View>
                <Text style={[styles.muted, { marginTop: 6 }]}>
                  Catatan: upah dihitung akumulasi penuh (bukan hanya yang belum dibayar);
                  produk terpakai = nilai FIFO per produk. Total ini mendekati biaya berjalan.
                </Text>
              </>
            ) : null}
          </View>

          {upahList.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.label}>Upah per pekerja (siklus)</Text>
              {upahList.map((u, i) => (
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
            <Text style={styles.label}>Riwayat pengeluaran ({pengeluaran.length})</Text>
            {pengeluaran.length === 0 ? (
              <Text style={styles.muted}>Belum ada pengeluaran tercatat.</Text>
            ) : (
              pengeluaran.slice(0, 60).map((r) => (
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
    </ScrollView>
  );
}

function Baris({ label, nilai }: { label: string; nilai: number }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{formatRupiah(nilai)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { flex: 1, backgroundColor: "#F5F5F5", padding: 16, gap: 10 },
  backBtn: { paddingVertical: 8 },
  backBtnText: { color: "#1565C0", fontWeight: "700" },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: "#263238" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  label: { fontSize: 14, fontWeight: "800", color: "#37474F" },
  total: { fontSize: 22, fontWeight: "800", color: "#1B5E20" },
  muted: { fontSize: 12, color: "#757575", lineHeight: 17 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
  },
  rowLabel: { fontSize: 13, color: "#546E7A", flex: 1, paddingRight: 8 },
  rowValue: { fontSize: 13, fontWeight: "700", color: "#263238" },
  input: {
    borderWidth: 1,
    borderColor: "#CFD8DC",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    color: "#263238",
    backgroundColor: "#FAFAFA",
  },
  konvRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
    gap: 8,
  },
  konvLabel: { fontSize: 13, fontWeight: "600", color: "#37474F" },
  konvRupiah: { fontSize: 12, fontWeight: "700", color: "#263238" },
  konvKg: { fontSize: 11, color: "#2E7D32", fontWeight: "700" },
  riwayatRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "#F5F5F5",
    gap: 8,
  },
});
