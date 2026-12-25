import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { formatPersenBps, formatRupiah } from "../lib/format";

interface InvestorData {
  investor: { nama: string; status: string };
  siklus: { nama: string; status: string; kebutuhan_modal: number; aset_nilai: number };
  posisi: {
    setoran_sendiri: number;
    total_setoran_proyek: number;
    porsi_bps: number;
    sementara: boolean;
    saldo_cadangan: number;
    modal_kembali: number;
    sisa_modal: number;
    laba_akumulasi?: number;
    estimasi_laba_anda?: number;
    modal_kembali_anda?: number;
    bagian_laba_anda?: number;
  };
  setoran_sendiri: { tahap: number; tanggal: string; jumlah: number; cara_bayar: string; metode_label?: string }[];
  petikan_terakhir: { tanggal: string; kg: number; omzet: number }[];
  posisi_kas?: {
    total: number;
    akun: { nama: string; jenis: string; saldo: number }[];
  };
  budidaya?: {
    total_petikan: number;
    total_kg: number;
    total_omzet: number;
    aplikasi_per_jenis: { jenis: string; jumlah: number }[];
    piutang_belum: number;
    piutang_lunas: number;
    piutang_detail?: {
      pembeli: string;
      jumlah: number;
      status: string;
      jatuh_tempo: string | null;
      tanggal_bayar: string | null;
    }[];
  };
  transparansi?: {
    periode: {
      nomor: number;
      tanggal: string;
      kas_tersedia: number;
      cadangan_masuk: number;
      pengembalian_modal: number;
      laba_periode: number;
      sisa_modal: number;
      status: string;
    }[];
    aktivitas: {
      tanggal: string;
      jenis: string;
      jumlah_habis: number;
      produk: string;
      petak: string | null;
      catatan: string | null;
    }[];
    pengamatan: {
      tanggal: string;
      jenis: string;
      tingkat: string | null;
      tindakan: string | null;
      petak: string | null;
    }[];
    pengeluaran: {
      tanggal: string;
      kategori: string;
      keterangan: string;
      total: number;
      sumber_dana: string;
      metode: string | null;
    }[];
    pembelian: {
      tanggal: string;
      supplier: string;
      produk: string;
      total: number;
      sumber_dana: string;
    }[];
    pekerja: { nama: string; status: string; upah_default: number; upah_terbayar: number }[];
    petak: { nama: string; luas_m2: number | null }[];
    talangan: { tanggal: string; pemberi: string; jumlah: number; status: string; tujuan: string }[];
  };
}

const LABEL_JENIS: Record<string, string> = {
  pupuk_dasar: "Pupuk Dasar",
  pupuk_susulan: "Pupuk Susulan",
  kocor: "Kocor",
  semprot: "Semprot",
};
const LABEL_KATEGORI: Record<string, string> = {
  bibit: "Bibit",
  pupuk_dasar: "Pupuk Dasar",
  pupuk_susulan: "Pupuk Susulan",
  pupuk_daun: "Pupuk Daun",
  obat: "Obat",
  tenaga_kerja: "Tenaga Kerja",
  lain: "Lainnya",
};
const LABEL_SUMBER: Record<string, string> = { kas: "Kas", aset: "Aset", cadangan: "Cadangan" };

export default function InvestorViewScreen({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<InvestorData | null>(null);

  useEffect(() => {
    const baseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
    const fnUrl = `${baseUrl}/functions/v1/investor-view?token=${encodeURIComponent(token)}`;
    fetch(fnUrl)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Gagal memuat data investor.");
        setData(json);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Gagal memuat data."))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1B5E20" />
        <Text style={styles.muted}>Memuat laporan investor...</Text>
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? "Tautan tidak valid."}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Cabai Manager · Laporan Investor</Text>
        <Text style={styles.headerSub}>{data.siklus.nama}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Investor</Text>
        <Text style={styles.valueBig}>{data.investor.nama}</Text>
        <View style={styles.statusBadge}>
          <Text style={styles.statusBadgeText}>
            Porsi: {formatPersenBps(data.posisi.porsi_bps)} ({data.posisi.sementara ? "sementara" : "final"})
          </Text>
        </View>
        <Text style={styles.muted}>
          💰 Setoran Anda: {formatRupiah(data.posisi.setoran_sendiri)}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Posisi Proyek</Text>
        <Text style={styles.muted}>
          💵 Total setoran semua investor: {formatRupiah(data.posisi.total_setoran_proyek)}
        </Text>
        <Text style={styles.muted}>
          💳 Saldo dana pemeliharaan: {formatRupiah(data.posisi.saldo_cadangan)}
        </Text>
        <Text style={styles.muted}>
          🔄 Modal kembali: {formatRupiah(data.posisi.modal_kembali)}
        </Text>
        <Text style={styles.muted}>💎 Sisa modal: {formatRupiah(data.posisi.sisa_modal)}</Text>
        {(data.posisi.modal_kembali_anda ?? 0) > 0 ? (
          <Text style={[styles.muted, { fontWeight: "700", color: "#1B5E20" }]}>
            ↩️ Pengembalian modal yang sudah Anda terima: {formatRupiah(data.posisi.modal_kembali_anda ?? 0)}
          </Text>
        ) : null}
        {(data.posisi.bagian_laba_anda ?? 0) > 0 ? (
          <Text style={[styles.muted, { fontWeight: "700", color: "#1B5E20" }]}>
            💰 Bagian laba yang sudah dibagikan: {formatRupiah(data.posisi.bagian_laba_anda ?? 0)}
          </Text>
        ) : null}
        {data.posisi.laba_akumulasi !== undefined ? (
          <>
            <Text style={styles.muted}>
              📈 Laba akumulasi (sementara): {formatRupiah(data.posisi.laba_akumulasi)}
            </Text>
            <Text style={[styles.muted, { fontWeight: "700", color: "#1B5E20" }]}>
              Estimasi bagian laba Anda (40% pemilik modal × porsi {formatPersenBps(data.posisi.porsi_bps)}):{" "}
              {formatRupiah(data.posisi.estimasi_laba_anda ?? 0)}
            </Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>
              *Estimasi — perhitungan final dilakukan saat siklus ditutup sesuai MoU.
            </Text>
          </>
        ) : null}
      </View>

      {data.posisi_kas ? (
        <View style={styles.card}>
          <Text style={styles.label}>💵 Posisi Kas & Saldo Digital</Text>
          <Text style={[styles.muted, { fontWeight: "700", color: "#1B5E20" }]}>
            Total kas & bank: {formatRupiah(data.posisi_kas.total)}
          </Text>
          {data.posisi_kas.akun.length === 0 ? (
            <Text style={styles.muted}>Belum ada akun dana tercatat.</Text>
          ) : (
            data.posisi_kas.akun.map((a, i) => (
              <View key={i} style={styles.rowItem}>
                <Text style={styles.muted}>
                  {a.nama} · {a.jenis === "bank" ? "Bank" : a.jenis === "ewallet" ? "E-Wallet" : "Kas Tunai"}
                </Text>
                <Text style={[styles.muted, { fontWeight: "700", color: a.saldo < 0 ? "#C62828" : "#212121" }]}>
                  {formatRupiah(a.saldo)}
                </Text>
              </View>
            ))
          )}
          <Text style={[styles.muted, { fontSize: 12, marginTop: 6 }]}>
            Saldo = saldo awal + uang masuk − uang keluar. Dikelola transparan oleh pengelola.
          </Text>
        </View>
      ) : null}

      {data.budidaya ? (
        <View style={styles.card}>
          <Text style={styles.label}>🌶 Kegiatan Budidaya</Text>
          <Text style={styles.muted}>
            Total panen: {data.budidaya.total_petikan} petikan · {data.budidaya.total_kg} kg · omzet{" "}
            {formatRupiah(data.budidaya.total_omzet)}
          </Text>
          {data.budidaya.aplikasi_per_jenis.length > 0 ? (
            <Text style={styles.muted}>
              Aktivitas: {data.budidaya.aplikasi_per_jenis.map((a) => `${a.jenis} (${a.jumlah}x)`).join(", ")}
            </Text>
          ) : null}
          <Text style={styles.muted}>
            Piutang penjualan: belum {formatRupiah(data.budidaya.piutang_belum)} · lunas{" "}
            {formatRupiah(data.budidaya.piutang_lunas)}
          </Text>
          {(data.budidaya.piutang_detail ?? []).length > 0 ? (
            <View style={{ marginTop: 6 }}>
              <Text style={[styles.muted, { fontWeight: "700" }]}>Detail Piutang:</Text>
              {data.budidaya.piutang_detail!.map((p, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {p.pembeli} · {p.status === "lunas" ? "Lunas" : "Belum"}
                    {p.jatuh_tempo ? ` · tempo ${p.jatuh_tempo}` : ""}
                  </Text>
                  <Text style={styles.muted}>{formatRupiah(Number(p.jumlah))}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {data.transparansi ? (
        <>
          {data.transparansi.periode.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.label}>📋 Riwayat Periode ({data.transparansi.periode.length})</Text>
              {data.transparansi.periode.map((p) => (
                <View key={p.nomor} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    Periode #{p.nomor} · {p.tanggal} · {p.status === "dikunci" ? "Terkunci" : "Draft"}
                  </Text>
                  <Text style={styles.muted}>
                    Kas {formatRupiah(p.kas_tersedia)} · Cadangan +{formatRupiah(p.cadangan_masuk)} · Modal
                    kembali {formatRupiah(p.pengembalian_modal)} · Laba {formatRupiah(p.laba_periode)} · Sisa
                    modal {formatRupiah(p.sisa_modal)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {data.transparansi.aktivitas.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.label}>🧑‍🌾 Aktivitas Lapangan Terakhir ({data.transparansi.aktivitas.length})</Text>
              {data.transparansi.aktivitas.map((a, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {a.tanggal} · {LABEL_JENIS[a.jenis] ?? a.jenis} · {a.produk} {a.jumlah_habis}
                    {a.petak ? ` · Petak ${a.petak}` : ""}
                  </Text>
                  {a.catatan ? <Text style={[styles.muted, { fontSize: 12 }]}>📝 {a.catatan}</Text> : null}
                </View>
              ))}
            </View>
          ) : null}

          {data.transparansi.pengamatan.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.label}>🔍 Pengamatan Lapangan ({data.transparansi.pengamatan.length})</Text>
              {data.transparansi.pengamatan.map((o, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {o.tanggal} · {o.jenis}
                    {o.tingkat ? ` (${o.tingkat})` : ""}
                    {o.petak ? ` · Petak ${o.petak}` : ""}
                  </Text>
                  {o.tindakan ? <Text style={[styles.muted, { fontSize: 12 }]}>Tindakan: {o.tindakan}</Text> : null}
                </View>
              ))}
            </View>
          ) : null}

          {data.transparansi.pengeluaran.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.label}>💸 Pengeluaran Operasional ({data.transparansi.pengeluaran.length} terakhir)</Text>
              {data.transparansi.pengeluaran.map((e, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {e.tanggal} · {LABEL_KATEGORI[e.kategori] ?? e.kategori} · {e.keterangan}
                  </Text>
                  <Text style={styles.muted}>
                    {formatRupiah(e.total)} · {LABEL_SUMBER[e.sumber_dana] ?? e.sumber_dana}
                    {e.metode ? ` · ${e.metode === "transfer" ? "Transfer" : "Tunai"}` : ""}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {data.transparansi.pembelian.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.label}>🛒 Pembelian Terakhir ({data.transparansi.pembelian.length})</Text>
              {data.transparansi.pembelian.map((b, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {b.tanggal} · {b.produk} · {b.supplier}
                  </Text>
                  <Text style={styles.muted}>
                    {formatRupiah(b.total)} · {LABEL_SUMBER[b.sumber_dana] ?? b.sumber_dana}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {data.transparansi.pekerja.length > 0 || data.transparansi.petak.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.label}>👷 Tim & Petak</Text>
              {data.transparansi.petak.length > 0 ? (
                <Text style={styles.muted}>
                  Petak: {data.transparansi.petak.map((p) => `${p.nama}${p.luas_m2 ? ` (${p.luas_m2} m²)` : ""}`).join(", ")}
                </Text>
              ) : null}
              {data.transparansi.pekerja.map((w, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {w.nama} · {w.status === "borongan" ? "Borongan" : "Harian"} · upah default{" "}
                    {formatRupiah(w.upah_default)}/hari
                  </Text>
                  <Text style={styles.muted}>Sudah dibayar: {formatRupiah(w.upah_terbayar)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {data.transparansi.talangan.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.label}>🤝 Talangan ({data.transparansi.talangan.length})</Text>
              {data.transparansi.talangan.map((t, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {t.tanggal} · {t.pemberi} · {t.tujuan}
                  </Text>
                  <Text style={[styles.muted, { fontWeight: "700" }]}>
                    {formatRupiah(t.jumlah)} · {t.status === "lunas" ? "Lunas" : "Belum lunas"}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.label}>Riwayat Setoran Anda ({data.setoran_sendiri.length})</Text>
        {data.setoran_sendiri.length === 0 ? (
          <Text style={styles.muted}>Belum ada setoran tercatat.</Text>
        ) : (
          data.setoran_sendiri.map((s, i) => (
            <View key={i} style={styles.rowItem}>
              <Text style={styles.muted}>
                Tahap {s.tahap} · {s.tanggal}
              </Text>
              <Text style={styles.muted}>
                {formatRupiah(Number(s.jumlah))} ({s.metode_label ?? s.cara_bayar})
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Petikan Terakhir ({data.petikan_terakhir.length})</Text>
        {data.petikan_terakhir.length === 0 ? (
          <Text style={styles.muted}>Belum ada petikan.</Text>
        ) : (
          data.petikan_terakhir.map((p, i) => (
            <View key={i} style={styles.rowItem}>
              <Text style={styles.muted}>
                📅 {p.tanggal}
              </Text>
              <Text style={styles.muted}>
                ⚖ {p.kg} kg · 💰 {formatRupiah(Number(p.omzet))}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F5F7F5" },
  content: { padding: 16, gap: 12 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 8 },
  header: { backgroundColor: "#1B5E20", borderRadius: 12, padding: 16 },
  headerTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "700" },
  headerSub: { color: "#C8E6C9", fontSize: 14, marginTop: 2 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    gap: 4,
  },
  label: { fontSize: 14, color: "#616161", fontWeight: "600" },
  valueBig: { fontSize: 22, fontWeight: "700", color: "#212121" },
  muted: { fontSize: 14, color: "#424242" },
  statusBadge: {
    backgroundColor: "#E8F5E9",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 8,
    alignSelf: "flex-start",
  },
  statusBadgeText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1B5E20",
  },
  rowItem: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#E0E0E0",
    gap: 4,
  },
  error: { fontSize: 16, color: "#C62828", textAlign: "center" },
});
