import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  BASIS_PERSEN,
  DEFAULT_PEMBAGIAN_PEMILIK_BPS,
  DEFAULT_PEMBAGIAN_PENGELOLA_BPS,
} from "@cabai/core";
import { formatRupiah } from "../lib/format";
import { cetakLaporanTutupSiklus } from "../lib/cetak";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId } from "../lib/utils";

interface RingkasanTutup {
  siklusId: string;
  siklusNama: string;
  kebutuhanModal: number;
  piutangBelumLunas: number;
  absensiBelumLunas: number;
  saldoCadangan: number;
  totalLabaPeriode: number;
  sisaModalSebelum: number;
  totalModal: number;
  totalBeli: number;
  totalKeluar: number;
  totalOmzet: number;
  rincianBeli: Array<{ tanggal: string; supplier: string | null; total: number }>;
  rincianKeluar: Array<{ tanggal: string; kategori: string; barang_jasa: string; total: number }>;
  rincianPetik: Array<{ tanggal: string; kg: number; omzet: number }>;
  rincianSetoran: Array<{ tanggal: string; investor: string; jumlah: number }>;
  rincianUpah: Array<{ nama: string; upah: number; terbayar: number; sisa: number }>;
}

export default function TutupSiklusScreen({ onBack, siklusId: siklusIdProp }: { onBack: () => void; siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [langkah, setLangkah] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [opsiStok, setOpsiStok] = useState<"pakai_berikut" | "beli_pengelola">("pakai_berikut");
  const [data, setData] = useState<RingkasanTutup | null>(null);

  const muatData = useCallback(async () => {
    setLoading(true);
    try {
      let s: { id: string; nama: string; kebutuhan_modal: number } | null = null;
      if (siklusIdProp) {
        const { data: siklusList } = await supabase
          .from("siklus")
          .select("id, nama, kebutuhan_modal")
          .eq("id", siklusIdProp)
          .is("ditutup_at", null)
          .limit(1);
        s = siklusList?.[0] ?? null;
      }
      if (!s) {
        const { data: siklusList } = await supabase
          .from("siklus")
          .select("id, nama, kebutuhan_modal")
          .is("ditutup_at", null)
          .order("created_at", { ascending: false })
          .limit(1);
        s = siklusList?.[0] ?? null;
      }

      if (!s) {
        setData(null);
        return;
      }

      const [{ data: piu }, { data: pekerjas }, { data: cad }, { data: per }, { data: beli }, { data: keluar }, { data: petik }, { data: setoran }, { data: inv }] = await Promise.all([
        supabase.from("penjualan_piutang").select("id").eq("status", "belum"),
        supabase.from("pekerja").select("id, nama").eq("siklus_id", s.id).is("deleted_at", null),
        supabase
          .from("cadangan_mutasi")
          .select("saldo_sesudah")
          .eq("siklus_id", s.id)
          .order("created_at", { ascending: false })
          .limit(1),
        supabase
          .from("periode")
          .select("laba_periode, sisa_modal")
          .eq("siklus_id", s.id)
          .order("nomor", { ascending: false }),
        supabase.from("pembelian").select("tanggal, supplier, total").eq("siklus_id", s.id).order("tanggal"),
        supabase.from("pengeluaran").select("tanggal, kategori, barang_jasa, total").eq("siklus_id", s.id).order("tanggal"),
        supabase.from("petikan").select("tanggal, kg, omzet").eq("siklus_id", s.id).order("tanggal"),
        supabase.from("setoran").select("tanggal, jumlah, investor_id, investor!inner(siklus_id)").eq("investor.siklus_id", s.id).order("tanggal"),
        supabase.from("investor").select("id, nama").eq("siklus_id", s.id),
      ]);

      let absBelum = 0;
      const pIds = (pekerjas ?? []).map((p) => p.id);
      let absRows: { pekerja_id: string; upah: number | null; terbayar: number | null; status_bayar: string | null }[] = [];
      if (pIds.length > 0) {
        const { data: abs } = await supabase
          .from("absensi")
          .select("id, pekerja_id, upah, terbayar, status_bayar")
          .in("pekerja_id", pIds);
        absRows = abs ?? [];
        absBelum = absRows.filter((a) => a.status_bayar === "belum" && Number(a.upah ?? 0) - Number(a.terbayar ?? 0) > 0).length;
      }

      const invNama = new Map((inv ?? []).map((i) => [i.id, i.nama]));
      const upahPerPekerja = new Map<string, { upah: number; terbayar: number }>();
      for (const a of absRows) {
        const cur = upahPerPekerja.get(a.pekerja_id) ?? { upah: 0, terbayar: 0 };
        cur.upah += Number(a.upah ?? 0);
        cur.terbayar += Number(a.terbayar ?? 0);
        upahPerPekerja.set(a.pekerja_id, cur);
      }
      const rincianUpah = (pekerjas ?? []).map((p) => {
        const u = upahPerPekerja.get(p.id) ?? { upah: 0, terbayar: 0 };
        return { nama: p.nama ?? "Pekerja", upah: u.upah, terbayar: u.terbayar, sisa: u.upah - u.terbayar };
      });

      const totalLabaPeriode = (per ?? []).reduce((a, r) => a + Number(r.laba_periode), 0);
      const sisaModalSebelum = per?.[0] ? Number(per[0].sisa_modal) : Number(s.kebutuhan_modal);

      setData({
        siklusId: s.id,
        siklusNama: s.nama,
        kebutuhanModal: Number(s.kebutuhan_modal),
        piutangBelumLunas: (piu ?? []).length,
        absensiBelumLunas: absBelum,
        saldoCadangan: Number(cad?.[0]?.saldo_sesudah ?? 0),
        totalLabaPeriode,
        sisaModalSebelum,
        totalModal: (setoran ?? []).reduce((a, r) => a + Number(r.jumlah), 0),
        totalBeli: (beli ?? []).reduce((a, r) => a + Number(r.total), 0),
        totalKeluar: (keluar ?? []).reduce((a, r) => a + Number(r.total), 0),
        totalOmzet: (petik ?? []).reduce((a, r) => a + Number(r.omzet ?? 0), 0),
        rincianBeli: (beli ?? []).map((b) => ({ tanggal: b.tanggal, supplier: b.supplier, total: Number(b.total) })),
        rincianKeluar: (keluar ?? []).map((k) => ({ tanggal: k.tanggal, kategori: k.kategori, barang_jasa: k.barang_jasa, total: Number(k.total) })),
        rincianPetik: (petik ?? []).map((p) => ({ tanggal: p.tanggal, kg: Number(p.kg), omzet: Number(p.omzet ?? 0) })),
        rincianSetoran: (setoran ?? []).map((st) => ({
          tanggal: st.tanggal,
          investor: invNama.get(st.investor_id) ?? "Investor",
          jumlah: Number(st.jumlah),
        })),
        rincianUpah,
      });
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data tutup siklus."));
    } finally {
      setLoading(false);
    }
  }, [siklusIdProp]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  async function doKunci() {
    if (!data) return;
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const { error } = await supabase
        .from("siklus")
        .update({
          status: "ditutup",
          ditutup_at: new Date().toISOString(),
          ditutup_oleh: penggunaId,
        })
        .eq("id", data.siklusId);
      if (error) throw error;
      try {
        await supabase.from("audit_log").insert({
          tabel: "siklus",
          record_id: data.siklusId,
          aksi: "tutup",
          sesudah: { opsi_stok: opsiStok },
          oleh: penggunaId,
        });
      } catch {
        // Audit tidak boleh menggagalkan penutupan.
      }
      Alert.alert("Berhasil", "Siklus telah ditutup dan dikunci.");
      onBack();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menutup siklus."));
    } finally {
      setSaving(false);
    }
  }

  function kunciSiklus() {
    if (!data) return;
    const pesan =
      "Siklus akan ditutup dan dikunci permanen.\n\n" +
      "Setelah ini semua data siklus tidak bisa diubah — koreksi hanya bisa lewat entri baru.\n\n" +
      "Keputusan sisa pupuk/obat: " +
      (opsiStok === "pakai_berikut"
        ? "dipakai di siklus berikutnya (wajib ada kesepakatan tertulis)."
        : "dijual ke Pengelola sebesar 50% nilai beli asli, tanpa ongkir — hasilnya masuk kas akhir.");
    if (Platform.OS === "web" && typeof window !== "undefined") {
      if (window.confirm("Kunci Siklus?\n\n" + pesan)) void doKunci();
      return;
    }
    Alert.alert("Kunci Siklus?", pesan, [
      { text: "Batal", style: "cancel" },
      { text: "Kunci", style: "destructive", onPress: () => void doKunci() },
    ]);
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1B5E20" />
        <Text style={styles.muted}>Memuat data tutup siklus...</Text>
      </View>
    );
  }

  if (!data) {
    return (
      <View style={styles.stack}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
        </TouchableOpacity>
        <View style={styles.card}>
          <Text style={styles.value}>Tidak ada siklus aktif untuk ditutup.</Text>
        </View>
      </View>
    );
  }

  const cadanganUntukModal = Math.min(data.saldoCadangan, data.sisaModalSebelum);
  const cadanganSisa = data.saldoCadangan - cadanganUntukModal;
  const sisaModalAkhir = data.sisaModalSebelum - cadanganUntukModal;
  const labaBersih = sisaModalAkhir === 0 ? data.totalLabaPeriode + cadanganSisa : 0;
  const bagianPengelola60 = Math.round(
    (labaBersih * DEFAULT_PEMBAGIAN_PENGELOLA_BPS) / BASIS_PERSEN,
  );
  const bagianPemilik40 = Math.round((labaBersih * DEFAULT_PEMBAGIAN_PEMILIK_BPS) / BASIS_PERSEN);

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Tutup Siklus · Langkah {langkah}/5</Text>
      <View style={styles.card}>
        <Text style={styles.muted}>Siklus Aktif</Text>
        <Text style={styles.value}>{data.siklusNama}</Text>
      </View>

      {langkah === 1 && (
        <View style={styles.card}>
          <Text style={styles.value}>1. Cek Kelengkapan Data</Text>
          <Text style={styles.muted}>
            Pastikan semua penjualan dan upah pekerja sudah dicatat. Yang masih "belum" berarti
            uangnya belum masuk kas — akan mengurangi kas akhir siklus.
          </Text>
          <Text style={styles.muted}>
            Piutang penjualan belum lunas: {data.piutangBelumLunas} transaksi
          </Text>
          <Text style={styles.muted}>
            Upah pekerja belum lunas: {data.absensiBelumLunas} catatan
          </Text>
        </View>
      )}

      {langkah === 2 && (
        <View style={styles.card}>
          <Text style={styles.value}>2. Sisa Pupuk & Obat (MoU 11 ayat 2)</Text>
          <Text style={styles.muted}>
            Ini hanya untuk stok yang tersisa di akhir siklus — pupuk/obat yang dibeli di tengah
            siklus (termasuk susulan) tidak termasuk aturan ini. Sesuai kesepakatan: sisa stok
            dinilai 50% dari nilai beli asli (tanpa ongkir) dan dijual ke Pengelola, atau dipakai
            di siklus berikutnya bila disepakati tertulis. Pilih salah satu:
          </Text>
          <TouchableOpacity
            style={[styles.chip, opsiStok === "pakai_berikut" && styles.chipActive]}
            onPress={() => setOpsiStok("pakai_berikut")}
          >
            <Text style={[styles.chipText, opsiStok === "pakai_berikut" && styles.chipTextActive]}>
              Dipakai siklus berikutnya (kesepakatan tertulis)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.chip, opsiStok === "beli_pengelola" && styles.chipActive]}
            onPress={() => setOpsiStok("beli_pengelola")}
          >
            <Text style={[styles.chipText, opsiStok === "beli_pengelola" && styles.chipTextActive]}>
              Dijual ke Pengelola (50% nilai asli, tanpa ongkir)
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {langkah === 3 && (
        <View style={styles.card}>
          <Text style={styles.value}>3. Ringkasan Keuangan Siklus</Text>
          <Text style={styles.muted}>
            Saldo dana pemeliharaan (cadangan): {formatRupiah(data.saldoCadangan)}
          </Text>
          <Text style={styles.muted}>
            Akumulasi laba periode yang sudah ditutup: {formatRupiah(data.totalLabaPeriode)}
          </Text>
          <Text style={styles.muted}>
            Total setoran investor: {formatRupiah(data.totalModal)} · Total pembelian:{" "}
            {formatRupiah(data.totalBeli)} · Total pengeluaran: {formatRupiah(data.totalKeluar)} ·
            Omzet panen: {formatRupiah(data.totalOmzet)}
          </Text>
        </View>
      )}

      {langkah === 4 && (
        <View style={styles.card}>
          <Text style={styles.value}>4. Pengembalian Modal dari Cadangan</Text>
          <Text style={styles.muted}>
            Sesuai MoU: sisa dana pemeliharaan dipakai DULU untuk menutup modal yang belum
            kembali, sebelum uangnya dibagi sebagai laba.
          </Text>
          <Text style={styles.muted}>
            Sisa modal yang belum kembali (sebelum tutup): {formatRupiah(data.sisaModalSebelum)}
          </Text>
          <Text style={styles.muted}>
            Cadangan yang dipakai menutup modal:{" "}
            {formatRupiah(cadanganUntukModal)}
            {cadanganUntukModal < data.saldoCadangan
              ? ` (sisanya ${formatRupiah(cadanganSisa)} masuk hitungan laba)`
              : ""}
          </Text>
          <Text style={styles.muted}>
            Sisa modal yang masih belum tertutup setelah cadangan habis dipakai:{" "}
            {formatRupiah(sisaModalAkhir)}
            {sisaModalAkhir > 0 ? " — laba belum bisa dibagi" : " — modal sudah kembali penuh"}
          </Text>
        </View>
      )}

      {langkah === 5 && (
        <View style={styles.card}>
          <Text style={styles.value}>5. Laba Bersih & Pembagian (MoU 6 ayat 4)</Text>
          <Text style={styles.muted}>
            Laba bersih hanya ada bila modal sudah kembali penuh. Sesuai MoU: 40% untuk
            investor/pemilik modal, 60% untuk Pengelola.
          </Text>
          <Text style={styles.muted}>Laba bersih dibagi: {formatRupiah(labaBersih)}</Text>
          <Text style={styles.muted}>Bagian Investor (40%): {formatRupiah(bagianPemilik40)}</Text>
          <Text style={styles.muted}>Bagian Pengelola (60%): {formatRupiah(bagianPengelola60)}</Text>
          <TouchableOpacity
            style={[styles.cancelBtn, { marginTop: 8 }]}
            onPress={() =>
              cetakLaporanTutupSiklus({
                siklusNama: data.siklusNama,
                tanggalTutup: new Date().toISOString().slice(0, 10),
                totalModal: data.totalModal,
                totalBeli: data.totalBeli,
                totalKeluar: data.totalKeluar,
                totalOmzet: data.totalOmzet,
                saldoCadangan: data.saldoCadangan,
                cadanganUntukModal,
                cadanganSisa,
                labaBersih,
                hakPengelola: bagianPengelola60,
                hakInvestor: bagianPemilik40,
                rincianBeli: data.rincianBeli,
                rincianKeluar: data.rincianKeluar,
                rincianPetik: data.rincianPetik,
                rincianSetoran: data.rincianSetoran,
                rincianUpah: data.rincianUpah,
                recordId: data.siklusId,
              })
            }
          >
            <Text style={styles.cancelBtnText}>Cetak / Simpan PDF Laporan Akhir</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.rowBtns}>
        {langkah > 1 && (
          <TouchableOpacity
            style={[styles.cancelBtn, styles.flexBtn]}
            onPress={() => setLangkah((l) => (l - 1) as 1 | 2 | 3 | 4 | 5)}
          >
            <Text style={styles.cancelBtnText}>Sebelumnya</Text>
          </TouchableOpacity>
        )}
        {langkah < 5 ? (
          <TouchableOpacity
            style={[styles.primaryBtn, styles.flexBtn]}
            onPress={() => setLangkah((l) => (l + 1) as 1 | 2 | 3 | 4 | 5)}
          >
            <Text style={styles.primaryBtnText}>Lanjut</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.primaryBtn, styles.flexBtn, { backgroundColor: "#C62828" }]}
            onPress={kunciSiklus}
            disabled={saving}
          >
            <Text style={styles.primaryBtnText}>
              {saving ? "Mengunci..." : "Kunci Siklus"}
            </Text>
          </TouchableOpacity>
        )}
      </View>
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
    backgroundColor: "#E8F5E9",
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: "#1B5E20" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    gap: 8,
  },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1B5E20" },
  value: { fontSize: 18, fontWeight: "600", color: "#212121" },
  muted: { fontSize: 14, color: "#616161" },
  rowBtns: { flexDirection: "row", gap: 10 },
  flexBtn: { flex: 1 },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: "#2E7D32",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  cancelBtn: {
    minHeight: 48,
    backgroundColor: "#EEEEEE",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  cancelBtnText: { color: "#424242", fontSize: 16, fontWeight: "600" },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#BDBDBD",
    backgroundColor: "#FFFFFF",
  },
  chipActive: { backgroundColor: "#2E7D32", borderColor: "#2E7D32" },
  chipText: { fontSize: 14, color: "#424242" },
  chipTextActive: { color: "#FFFFFF", fontWeight: "700" },
});
