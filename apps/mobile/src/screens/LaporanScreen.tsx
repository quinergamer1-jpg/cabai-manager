import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { getErrMsg, todayIso } from "../lib/utils";
import {
  cetakLaporanAktivitas,
  cetakLaporanModal,
  cetakLaporanPanen,
  cetakLaporanStokPembelian,
} from "../lib/cetak";

type JenisLaporan = "aktivitas" | "panen" | "stok" | "modal";

const JENIS_LABEL: Record<JenisLaporan, string> = {
  aktivitas: "Aktivitas Lapangan",
  panen: "Panen",
  stok: "Pembelian & Stok",
  modal: "Penerimaan Modal",
};

interface SiklusRingkas {
  id: string;
  nama: string;
}

export default function LaporanScreen({ onBack }: { onBack: () => void }) {
  const [loading, setLoading] = useState(true);
  const [siklus, setSiklus] = useState<SiklusRingkas | null>(null);
  const [jenis, setJenis] = useState<JenisLaporan>("aktivitas");
  const [rentang, setRentang] = useState<"minggu" | "bulan" | "siklus">("bulan");
  const [generating, setGenerating] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const aktif = await fetchSiklusAktif<SiklusRingkas>("id, nama");
      setSiklus(aktif ?? null);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal memuat siklus."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  function rentangTanggal(): { dari: string; sampai: string } {
    const sekarang = new Date();
    const sampai = todayIso();
    if (rentang === "minggu") {
      return {
        dari: new Date(sekarang.getTime() - 7 * 86400000).toISOString().slice(0, 10),
        sampai,
      };
    }
    if (rentang === "bulan") {
      return { dari: `${sampai.slice(0, 7)}-01`, sampai };
    }
    return { dari: "2000-01-01", sampai };
  }

  async function namaPetakMap(): Promise<Map<string, string>> {
    const { data } = await supabase
      .from("petak")
      .select("id, nama")
      .eq("siklus_id", siklus!.id)
      .is("deleted_at", null);
    return new Map((data ?? []).map((p: any) => [p.id, p.nama]));
  }

  async function namaProdukMap(): Promise<Map<string, { nama: string; satuan: string }>> {
    const { data } = await supabase
      .from("produk")
      .select("id, nama, satuan_default")
      .is("deleted_at", null);
    return new Map(
      (data ?? []).map((p: any) => [p.id, { nama: p.nama, satuan: p.satuan_default }]),
    );
  }

  async function generatePdf() {
    if (!siklus) return;
    const { dari, sampai } = rentangTanggal();
    setGenerating(true);
    try {
      if (jenis === "aktivitas") {
        const [{ data: app }, petakMap, produkMap, { data: ops }] = await Promise.all([
          supabase
            .from("aplikasi")
            .select("tanggal, jenis, petak_id, produk_id, jumlah_habis, dosis, satuan_dosis, cuaca, operator_id, catatan")
            .eq("siklus_id", siklus.id)
            .gte("tanggal", dari)
            .lte("tanggal", sampai)
            .order("tanggal", { ascending: true }),
          namaPetakMap(),
          namaProdukMap(),
          supabase.from("pengguna").select("id, nama"),
        ]);
        const opMap = new Map((ops ?? []).map((o: any) => [o.id, o.nama]));
        cetakLaporanAktivitas({
          siklusNama: siklus.nama,
          dari,
          sampai,
          baris: (app ?? []).map((a: any) => ({
            tanggal: a.tanggal,
            petak: a.petak_id ? petakMap.get(a.petak_id) ?? "-" : "Semua Petak",
            jenis: a.jenis,
            produk: produkMap.get(a.produk_id)?.nama ?? "-",
            jumlah: Number(a.jumlah_habis),
            satuan: produkMap.get(a.produk_id)?.satuan ?? a.satuan_dosis ?? "",
            dosis: a.dosis != null ? Number(a.dosis) : null,
            cuaca: a.cuaca,
            operator: a.operator_id ? opMap.get(a.operator_id) : undefined,
          })),
        });
      } else if (jenis === "panen") {
        const [petakMap] = await Promise.all([namaPetakMap()]);
        const { data: petik } = await supabase
          .from("petikan")
          .select("tanggal, kg, grade, harga_per_kg, omzet, pembeli, petak_id")
          .eq("siklus_id", siklus.id)
          .gte("tanggal", dari)
          .lte("tanggal", sampai)
          .order("tanggal", { ascending: true });
        cetakLaporanPanen({
          siklusNama: siklus.nama,
          dari,
          sampai,
          baris: (petik ?? []).map((p: any) => ({
            tanggal: p.tanggal,
            petak: p.petak_id ? petakMap.get(p.petak_id) ?? "-" : "-",
            kg: Number(p.kg),
            grade: p.grade ?? "",
            harga_per_kg: Number(p.harga_per_kg),
            omzet: Number(p.omzet),
            pembeli: p.pembeli ?? "",
          })),
        });
      } else if (jenis === "stok") {
        const [produkMap, { data: beli }, { data: appSemua }, { data: beliSemua }] =
          await Promise.all([
            namaProdukMap(),
            supabase
              .from("pembelian")
              .select("tanggal, supplier, produk_id, jumlah, satuan, total, sumber_dana")
              .eq("siklus_id", siklus.id)
              .gte("tanggal", dari)
              .lte("tanggal", sampai)
              .order("tanggal", { ascending: true }),
            supabase
              .from("aplikasi")
              .select("produk_id, jumlah_habis")
              .eq("siklus_id", siklus.id)
              .is("deleted_at", null),
            supabase
              .from("pembelian")
              .select("produk_id, jumlah")
              .eq("siklus_id", siklus.id),
          ]);
        const keluarMap = new Map<string, number>();
        for (const a of appSemua ?? []) {
          keluarMap.set(a.produk_id, (keluarMap.get(a.produk_id) ?? 0) + Number(a.jumlah_habis));
        }
        const masukSemua = new Map<string, number>();
        for (const b of beliSemua ?? []) {
          masukSemua.set(b.produk_id, (masukSemua.get(b.produk_id) ?? 0) + Number(b.jumlah));
        }
        const stokRows = [...masukSemua.entries()].map(([pid, masuk]) => {
          const keluar = keluarMap.get(pid) ?? 0;
          const prod = produkMap.get(pid);
          return {
            produk: prod?.nama ?? "-",
            satuan: prod?.satuan ?? "",
            masuk,
            keluar,
            sisa: masuk - keluar,
          };
        });
        cetakLaporanStokPembelian({
          siklusNama: siklus.nama,
          dari,
          sampai,
          pembelian: (beli ?? []).map((b: any) => ({
            tanggal: b.tanggal,
            supplier: b.supplier ?? "",
            produk: produkMap.get(b.produk_id)?.nama ?? "-",
            jumlah: Number(b.jumlah),
            satuan: b.satuan ?? produkMap.get(b.produk_id)?.satuan ?? "",
            total: Number(b.total),
            sumber_dana: b.sumber_dana,
          })),
          stok: stokRows,
        });
      } else {
        // modal: setoran tidak punya siklus_id — lewat investor
        const { data: invs } = await supabase
          .from("investor")
          .select("id, nama")
          .eq("siklus_id", siklus.id)
          .is("deleted_at", null);
        const invIds = (invs ?? []).map((i: any) => i.id);
        const invMap = new Map((invs ?? []).map((i: any) => [i.id, i.nama ?? "Investor"]));
        let setoran: any[] = [];
        if (invIds.length > 0) {
          const { data } = await supabase
            .from("setoran")
            .select("investor_id, tahap, tanggal, jumlah, cara_bayar")
            .in("investor_id", invIds)
            .gte("tanggal", dari)
            .lte("tanggal", sampai)
            .order("tanggal", { ascending: true });
          setoran = data ?? [];
        }
        cetakLaporanModal({
          siklusNama: siklus.nama,
          dari,
          sampai,
          baris: setoran.map((s: any) => ({
            tanggal: s.tanggal,
            investor: invMap.get(s.investor_id) ?? "Investor",
            tahap: Number(s.tahap),
            jumlah: Number(s.jumlah),
            cara_bayar: s.cara_bayar,
          })),
        });
      }
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal membuat laporan."));
    } finally {
      setGenerating(false);
    }
  }

  async function kirimTelegram() {
    if (!siklus) return;
    const { dari, sampai } = rentangTanggal();
    try {
      const { data, error } = await supabase.functions.invoke("laporan-ringan", {
        body: { jenis, siklus_id: siklus.id, dari, sampai },
      });
      if (error) throw error;
      if (data?.ok === false) throw new Error(data?.error ?? "Gagal");
      Alert.alert("Terkirim", `Laporan ${JENIS_LABEL[jenis]} dikirim ke ${data?.terkirim ?? 0} chat Telegram pengelola.`);
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal mengirim ke Telegram."));
    }
  }

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>
      <Text style={styles.sectionTitle}>Laporan</Text>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#1B5E20" />
        </View>
      ) : !siklus ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Belum ada siklus aktif.</Text>
        </View>
      ) : (
        <>
          <Text style={styles.label}>Jenis laporan</Text>
          <View style={[styles.chipRow, { marginBottom: 10 }]}>
            {(Object.keys(JENIS_LABEL) as JenisLaporan[]).map((j) => (
              <TouchableOpacity
                key={j}
                style={[styles.chip, jenis === j && styles.chipActive]}
                onPress={() => setJenis(j)}
              >
                <Text style={[styles.chipText, jenis === j && styles.chipTextActive]}>
                  {JENIS_LABEL[j]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.label}>Periode</Text>
          <View style={styles.chipRow}>
            {(
              [
                { key: "minggu", label: "7 Hari" },
                { key: "bulan", label: "Bulan Ini" },
                { key: "siklus", label: "Semua" },
              ] as const
            ).map((r) => (
              <TouchableOpacity
                key={r.key}
                style={[styles.chip, rentang === r.key && styles.chipActive]}
                onPress={() => setRentang(r.key)}
              >
                <Text style={[styles.chipText, rentang === r.key && styles.chipTextActive]}>
                  {r.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={[styles.muted, { fontSize: 12, marginTop: 8 }]}>
            PDF berisi rincian transaksi + blok tanda tangan. Kirim Telegram = ringkasan teks ke grup pengelola.
          </Text>
          <View style={styles.rowBtns}>
            <TouchableOpacity
              style={[styles.secondaryBtn, styles.flexBtn]}
              onPress={kirimTelegram}
              disabled={generating}
            >
              <Text style={styles.secondaryBtnText}>Telegram</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryBtn, styles.flexBtn]}
              onPress={generatePdf}
              disabled={generating}
            >
              <Text style={styles.primaryBtnText}>
                {generating ? "Menyiapkan..." : "Buat PDF"}
              </Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  backBtn: { paddingVertical: 6 },
  backBtnText: { color: "#1B5E20", fontWeight: "700" },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1B5E20" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  center: { padding: 40, alignItems: "center" },
  muted: { color: "#666", fontSize: 13 },
  label: { fontWeight: "700", fontSize: 13, color: "#333", marginBottom: 6 },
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
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 10 },
  flexBtn: { flex: 1 },
  primaryBtn: {
    backgroundColor: "#1B5E20",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryBtnText: { color: "#fff", fontWeight: "700" },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: "#1B5E20",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryBtnText: { color: "#1B5E20", fontWeight: "700" },
});
