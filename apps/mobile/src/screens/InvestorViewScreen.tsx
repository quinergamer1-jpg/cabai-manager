import React, { useEffect, useMemo, useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  hitungPangsaKategori,
  hitungRingkasanPanen,
  hitungTargetPanenKg,
  RENCANA_KERJA_SIKLUS,
  TUJUAN_BUDIDAYA,
  CATATAN_RENCANA,
  varianUntukLahanBaru,
  type ItemPangsa,
} from "@cabai/core";
import { formatHst, formatInputRibuan, formatPersenBps, formatRupiah } from "../lib/format";
import { formatTanggalNota } from "../lib/tanggalNota";
import { hitungHst } from "../lib/utils";
import { blokTtdHtml, type PihakTtd } from "../lib/cetak";
import { useModalTtd } from "../components/TtdMultiModal";

interface InvestorData {
  investor: { nama: string; status: string };
  lahan_baru?: boolean | null;
  ketentuan_mou?: string[];
  siklus: {
    nama: string;
    status: string;
    kebutuhan_modal: number;
    aset_nilai: number;
    varietas?: string | null;
    target_kg?: number | null;
    target_omzet?: number | null;
    fase?: string | null;
    tanggal_mulai?: string | null;
  };
  posisi: {
    setoran_sendiri: number;
    aset_kontribusi_sendiri?: number;
    modal_diakui_sendiri?: number;
    kontribusi_non_tunai_sendiri?: { tanggal: string; kategori: string; uraian: string; nilai: number; bukti_ref: string | null }[];
    total_setoran_proyek: number;
    total_modal_aktual?: number;
    progres_target_tunai_bps?: number;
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
  petikan_terakhir: { tanggal: string; kg: number; omzet: number; harga_per_kg?: number }[];
  panen?: { tanggal: string; kg: number; omzet: number; harga_per_kg: number }[];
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
    total_tanaman_mati?: number;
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
      dosis?: number | null;
      satuan_dosis?: string | null;
      volume_air_liter?: number | null;
      cuaca?: string | null;
      suhu_c?: number | null;
      target_serangan?: string | null;
      produk: string;
      petak: string | null;
      pekerja?: string | null;
      catatan: string | null;
    }[];
    pengamatan: {
      tanggal: string;
      jenis: string;
      tingkat: string | null;
      tindakan: string | null;
      curah_hujan_mm?: number | null;
      keterangan_cuaca?: string | null;
      cuaca?: string | null;
      jumlah_mati?: number | null;
      bukti_ref?: string | null;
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
    stok_per_produk?: {
      produk: string;
      satuan: string;
      jumlah_masuk: number;
      jumlah_terpakai: number;
      jumlah_sisa: number;
      estimasi_nilai_sisa: number;
      nilai_sisa_pasti: boolean;
      toko_sumber: string[];
      sumber_dana: string[];
    }[];
    pekerja: {
      nama: string;
      status: string;
      upah_default: number;
      upah_terbayar: number;
      riwayat: {
        tanggal: string;
        kegiatan: string;
        jumlah_hari: number;
        kg_pekerja: number | null;
        upah: number;
        terbayar: number;
        status_bayar: string;
      }[];
    }[];
    petak: { nama: string; luas_m2: number | null; jumlah_tanaman?: number | null; lokasi_maps?: string | null }[];
    talangan: { tanggal: string; pemberi: string; jumlah: number; status: string; tujuan: string }[];
    cadangan_mutasi: {
      tanggal: string;
      jenis: string;
      jumlah: number;
      saldo_sesudah: number;
      keterangan: string;
    }[];
  };
  analisis?: {
    pengeluaran_per_kategori: { kategori: string; total: number }[];
    pembelian_per_jenis: { kategori: string; total: number }[];
  };
  grafik?: {
    kas_per_bulan: { bulan: string; masuk: number; keluar: number }[];
    petikan_per_grade: { grade: string; kg: number }[];
  };
  proyeksi_berjalan?: {
    dana_terkumpul: number;
    kebutuhan_tunai: number;
    persen_terkumpul: number;
    omzet: number;
    kg_panen: number;
    biaya_operasional: number;
    upah_belum: number;
    utang_belum: number;
    utang_pembelian?: number;
    total_beli_produk?: number;
    biaya_produk_terpakai?: number;
    nilai_stok_estimasi?: number;
    biaya_total: number;
    laba_estimasi: number;
    roi_persen: number;
    total_tanaman: number;
    biaya_per_tanaman: number;
    target_kg?: number | null;
    target_omzet?: number | null;
  };
  penutupan?: {
    status_siklus: string;
    final?: boolean;
    total_modal: number;
    total_beli: number;
    total_keluar: number;
    total_omzet: number;
    total_kg: number;
    saldo_cadangan: number;
    cadangan_untuk_modal: number;
    cadangan_sisa: number;
    sisa_modal_sebelum: number;
    sisa_modal_akhir: number;
    stok_keputusan: string | null;
    stok_estimasi: number | null;
    stok_nilai: number | null;
    stok_untuk_modal: number;
    stok_untuk_laba: number;
    modal_kembali: number;
    total_laba_periode: number;
    laba_bersih: number;
    hak_investor_total: number;
    hak_pengelola_total: number;
    porsi_bps: number;
    estimasi_hak_anda: number;
    modal_kembali_anda: number;
    bagian_laba_anda: number;
    sisa_kewajiban_anda?: number | null;
  };
  kuitansi?: {
    id: string;
    jenis: string;
    jumlah: number;
    sumber: string;
    keterangan: string;
    ttd_oleh: string | null;
    ttd_at: string | null;
    ttd_pengelola_oleh?: string | null;
    ttd_pengelola_at?: string | null;
    tanggal: string;
  }[];
}

const LABEL_JENIS_OBS: Record<string, string> = {
  pertumbuhan: "Pertumbuhan",
  hama: "Hama",
  penyakit: "Penyakit",
};
const LABEL_JENIS_PRODUK: Record<string, string> = {
  pupuk: "Pupuk",
  kocor: "Kocor",
  semprot: "Semprot",
  lain: "Lainnya",
};

function BlokPangsa({
  judul,
  items,
  labelFn,
}: {
  judul: string;
  items: ItemPangsa[];
  labelFn: (k: string) => string;
}) {
  const total = items.reduce((a, b) => a + b.total, 0);
  if (items.length === 0) return null;
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={[styles.label, { marginBottom: 2 }]}>
        {judul} — total {total % 1 === 0 ? total.toLocaleString("id-ID") : total.toFixed(1)}
      </Text>
      <StackedBar items={items} />
      {items.map((it, i) => (
        <View key={it.kategori} style={[styles.rowItem, { flexDirection: "row", justifyContent: "space-between" }]}>
          <Text style={styles.muted}>
            <Text style={{ color: WARNA_SEGMEN[i % WARNA_SEGMEN.length], fontWeight: "700" }}>■ </Text>
            {labelFn(it.kategori)}
          </Text>
          <Text style={styles.muted}>
            {formatPersenBps(it.pangsaBps)} · {it.total.toLocaleString("id-ID")}
          </Text>
        </View>
      ))}
    </View>
  );
}

const WARNA_SEGMEN = [warna.hijau, warna.biru, warna.kuning_F9A825, warna.merah, warna.ungu, warna.sian_00838F, warna.oranye_EF6C00, warna.biruAbu_546E7A];

function StackedBar({ items }: { items: ItemPangsa[] }) {
  return (
    <View style={{ flexDirection: "row", height: 18, borderRadius: 6, overflow: "hidden", marginTop: 6 }}>
      {items.map((it, i) => (
        <View
          key={it.kategori}
          style={{
            width: `${Math.max(0.5, it.pangsaBps / 100)}%`,
            backgroundColor: WARNA_SEGMEN[i % WARNA_SEGMEN.length],
          }}
        />
      ))}
    </View>
  );
}

const LABEL_JENIS: Record<string, string> = {
  pupuk_dasar: "Pupuk Dasar",
  pupuk_susulan: "Pupuk Susulan",
  pupuk_daun: "Pupuk Daun",
  penaburan: "Penaburan / Tabur",
  kocor: "Kocor / Fertigasi",
  semprot: "Semprot",
  penyiraman: "Penyiraman",
  pemangkasan: "Pemangkasan",
  penyiangan: "Penyiangan",
  penanaman: "Penanaman",
  pembersihan: "Pembersihan lahan",
  pascapanen: "Pascapanen / Sortir",
};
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
  lain: "Lainnya",
};
const LABEL_SUMBER: Record<string, string> = { kas: "Kas", aset: "Aset", cadangan: "Cadangan", campuran: "Campuran" };

function Bagian({
  judul,
  ringkasan,
  defaultOpen = false,
  children,
}: {
  judul: string;
  ringkasan?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={styles.card}>
      <TouchableOpacity
        onPress={() => setOpen(!open)}
        style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
      >
        <Text style={styles.label}>{judul}</Text>
        <Text style={styles.muted}>{open ? "Tutup ▲" : (ringkasan ? `${ringkasan} · ` : "") + "Buka ▼"}</Text>
      </TouchableOpacity>
      {open ? <View style={{ marginTop: 8 }}>{children}</View> : null}
    </View>
  );
}

function cetakLaporanInvestor(
  data: InvestorData,
  penutupan: NonNullable<InvestorData["penutupan"]>,
  ttd?: PihakTtd[],
) {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  const baris = (t: string, v: string) =>
    `<tr><td style="padding:6px 10px;border-bottom:1px solid ${warna.abu_DDDDDD}">${t}</td><td style="padding:6px 10px;border-bottom:1px solid ${warna.abu_DDDDDD};text-align:right"><b>${v}</b></td></tr>`;
  const setoranRows = data.setoran_sendiri
    .map(
      (s) =>
        `<tr><td style="padding:6px 10px;border-bottom:1px solid ${warna.abu_DDDDDD}">Tahap ${s.tahap} · ${formatTanggalNota(s.tanggal, true)}</td><td style="padding:6px 10px;border-bottom:1px solid ${warna.abu_DDDDDD};text-align:right">${formatRupiah(Number(s.jumlah))} (${s.metode_label ?? s.cara_bayar})</td></tr>`,
    )
    .join("");
  const ditutup = penutupan.status_siklus === "ditutup";
  const html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Laporan Akhir - ${data.siklus.nama}</title>
<style>body{font-family:Arial,sans-serif;padding:32px;color:${warna.abu_111111};line-height:1.5}h1{font-size:18px;text-align:center}h2{font-size:14px;text-align:center;color:${warna.abu_444444};font-weight:normal}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid ${warna.abu_333333};padding:8px;font-size:13px;text-align:left}.ttd{display:flex;justify-content:space-between;margin-top:48px}.ttd-box{width:42%;text-align:center}.ttd-space{height:64px;display:flex;align-items:center;justify-content:center}.ttd-img{max-height:64px;max-width:180px}.note{font-size:12px;color:${warna.abu_555555};margin-top:24px}</style></head><body>
<h1>LAPORAN AKHIR SIKLUS</h1>
<h2>Siklus: <b>${data.siklus.nama}</b> · Investor: <b>${data.investor.nama}</b> · Status: <b>${ditutup ? "DITUTUP" : "BERJALAN (proyeksi)"}</b></h2>
<h2>Ringkasan Keuangan</h2>
<table><tbody>
${baris("Total setoran modal investor", formatRupiah(penutupan.total_modal))}
${baris("Setoran tunai Anda", formatRupiah(data.posisi.setoran_sendiri))}
${baris("Aset kontribusi atas nama Anda", formatRupiah(data.posisi.aset_kontribusi_sendiri ?? 0))}
${baris("Total modal diakui untuk porsi", formatRupiah(data.posisi.modal_diakui_sendiri ?? data.posisi.setoran_sendiri))}
${baris("Total pembelian (pupuk/obat/dll)", formatRupiah(penutupan.total_beli))}
${baris("Total pengeluaran operasional", formatRupiah(penutupan.total_keluar))}
${baris(`Total panen (${penutupan.total_kg} kg)`, formatRupiah(penutupan.total_omzet))}
${baris("Saldo dana pemeliharaan (cadangan)", formatRupiah(penutupan.saldo_cadangan))}
${baris("Cadangan dipakai untuk pengembalian modal", formatRupiah(penutupan.cadangan_untuk_modal))}
${baris("Sisa cadangan setelah modal", formatRupiah(penutupan.cadangan_sisa))}
${(penutupan.stok_nilai ?? 0) > 0 ? baris(`Nilai stok/aset akhir (${penutupan.stok_keputusan === "jual_pengelola" ? "jual Pengelola" : penutupan.stok_keputusan === "pakai_berikut" ? "pakai siklus depan" : "bagi hasil"})`, `${formatRupiah(penutupan.stok_nilai ?? 0)} → modal ${formatRupiah(penutupan.stok_untuk_modal)} · laba ${formatRupiah(penutupan.stok_untuk_laba)}`) : ""}
${baris("Sisa modal sebelum penutupan", formatRupiah(penutupan.sisa_modal_sebelum))}
${baris("Sisa modal akhir", formatRupiah(penutupan.sisa_modal_akhir))}
${baris("Akumulasi laba periode", formatRupiah(penutupan.total_laba_periode))}
${baris("Laba bersih akhir", formatRupiah(penutupan.laba_bersih))}
</tbody></table>
<h2>Pembagian Hasil (MoU: kelompok pemilik modal 40% · pengelola 60%)</h2>
<table><tbody>
${baris("Bagian investor / pemilik modal (40%)", formatRupiah(penutupan.hak_investor_total))}
${baris("Bagian pengelola (60%)", formatRupiah(penutupan.hak_pengelola_total))}
${baris(`Porsi ${data.investor.nama} (${formatPersenBps(penutupan.porsi_bps)})`, formatRupiah(penutupan.estimasi_hak_anda))}
${baris("Pengembalian modal yang sudah diterima investor ini", formatRupiah(penutupan.modal_kembali_anda))}
${baris("Bagian laba yang sudah dibagikan ke investor ini", formatRupiah(penutupan.bagian_laba_anda))}
</tbody></table>
<h2>Setoran Modal Investor Ini</h2>
<table><thead><tr><th>Tahap / Tanggal</th><th>Jumlah</th></tr></thead><tbody>${setoranRows || "<tr><td colspan='2'>Belum ada setoran</td></tr>"}</tbody></table>
<h2>Aset Kontribusi atas Nama Investor Ini</h2>
<table><thead><tr><th>Tanggal</th><th>Uraian</th><th>Nilai</th><th>Bukti</th></tr></thead><tbody>${(data.posisi.kontribusi_non_tunai_sendiri ?? []).map((a) => `<tr><td>${formatTanggalNota(a.tanggal, true)}</td><td>${a.kategori} · ${a.uraian}</td><td style="text-align:right">${formatRupiah(a.nilai)}</td><td>${a.bukti_ref ?? "-"}</td></tr>`).join("") || "<tr><td colspan='4'>Tidak ada aset non-tunai</td></tr>"}</tbody></table>
<p class="note">Dokumen ini digenerate otomatis dari data siklus. ${ditutup ? "Angka bersifat final sesuai siklus yang sudah ditutup." : "Status siklus masih berjalan — angka adalah proyeksi dan dapat berubah."}</p>
${blokTtdHtml(ttd ?? [{ peran: "Pengelola" }, { peran: "Investor", nama: data.investor.nama }])}
</body></html>`;
  const win = window.open("", "_blank");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
}

export default function InvestorViewScreen({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<InvestorData | null>(null);
  const [asumsiHargaStr, setAsumsiHargaStr] = useState("");
  const [pekerjaTerbuka, setPekerjaTerbuka] = useState<number | null>(null);
  const [ttdBusy, setTtdBusy] = useState<string | null>(null);
  const [ttdError, setTtdError] = useState<string | null>(null);
  const { mintaTtd, modalTtd } = useModalTtd();

  const urlFungsi = () =>
    `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ""}/functions/v1/investor-view`;

  async function tandaTerimaKuitansi(kuitansiId: string) {
    if (!data) return;
    setTtdBusy(kuitansiId);
    setTtdError(null);
    try {
      const res = await fetch(urlFungsi(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          action: "ttd_kuitansi",
          kuitansi_id: kuitansiId,
          nama: data.investor.nama,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal menandatangani.");
      setData({
        ...data,
        kuitansi: (data.kuitansi ?? []).map((k) =>
          k.id === kuitansiId
            ? { ...k, ttd_oleh: data.investor.nama, ttd_at: new Date().toISOString() }
            : k,
        ),
      });
    } catch (e) {
      setTtdError(e instanceof Error ? e.message : "Gagal menandatangani.");
    } finally {
      setTtdBusy(null);
    }
  }

  function bukaEkspor(mode: "csv" | "json") {
    const url = `${urlFungsi()}?token=${encodeURIComponent(token)}&ekspor=${mode}`;
    Linking.openURL(url).catch(() => setTtdError("Tidak bisa membuka tautan ekspor."));
  }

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
        <ActivityIndicator size="large" color={warna.primary} />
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
        {(() => {
          const hst = hitungHst(data.siklus.tanggal_mulai);
          const info = [
            data.siklus.varietas ? `Varietas ${data.siklus.varietas}` : "",
            data.siklus.fase ? `Fase ${data.siklus.fase}` : "",
            data.siklus.target_kg ? `Target ${data.siklus.target_kg} kg` : "",
            data.siklus.target_omzet ? `Target omzet ${formatRupiah(data.siklus.target_omzet)}` : "",
            hst != null ? formatHst(hst) : "",
          ]
            .filter(Boolean)
            .join(" · ");
          return info ? <Text style={styles.headerSub}>{info}</Text> : null;
        })()}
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
          💰 Tunai disetor: {formatRupiah(data.posisi.setoran_sendiri)}
        </Text>
        {(data.posisi.aset_kontribusi_sendiri ?? 0) > 0 ? <Text style={styles.muted}>
          🧱 Aset kontribusi atas nama Anda: {formatRupiah(data.posisi.aset_kontribusi_sendiri ?? 0)} · modal diakui {formatRupiah(data.posisi.modal_diakui_sendiri ?? data.posisi.setoran_sendiri)}
        </Text> : null}
        {(data.posisi.kontribusi_non_tunai_sendiri ?? []).map((a, i) => <Text key={`${a.tanggal}-${i}`} style={[styles.muted, { marginLeft: 10 }]}>• {formatTanggalNota(a.tanggal, true)} · {a.uraian}: {formatRupiah(a.nilai)}</Text>)}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Posisi Proyek</Text>
        <Text style={styles.muted}>
          💵 Total setoran semua investor: {formatRupiah(data.posisi.total_setoran_proyek)}
        </Text>
        <Text style={styles.muted}>
          📊 Modal aktual tercatat (setoran + aset): {formatRupiah(data.posisi.total_modal_aktual ?? data.posisi.total_setoran_proyek)}
        </Text>
        <Text style={styles.muted}>
          🎯 Progres target dana tunai: {((data.posisi.progres_target_tunai_bps ?? 0) / 100).toFixed(2)}%
        </Text>
        <Text style={styles.muted}>
          💳 Saldo dana pemeliharaan: {formatRupiah(data.posisi.saldo_cadangan)}
        </Text>
        <Text style={styles.muted}>
          🔄 Modal kembali: {formatRupiah(data.posisi.modal_kembali)}
        </Text>
        <Text style={styles.muted}>💎 Sisa modal: {formatRupiah(data.posisi.sisa_modal)}</Text>
        {(data.posisi.modal_kembali_anda ?? 0) > 0 || (data.posisi.bagian_laba_anda ?? 0) > 0 ? (
          <>
            <Text style={[styles.label, { marginTop: 6, color: warna.hijauTua }]}>
              ✅ Sudah Anda terima (realisasi)
            </Text>
            {(data.posisi.modal_kembali_anda ?? 0) > 0 ? (
              <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua }]}>
                ↩️ Pengembalian modal yang sudah Anda terima: {formatRupiah(data.posisi.modal_kembali_anda ?? 0)}
              </Text>
            ) : null}
            {(data.posisi.bagian_laba_anda ?? 0) > 0 ? (
              <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua }]}>
                💰 Bagian laba yang sudah dibagikan: {formatRupiah(data.posisi.bagian_laba_anda ?? 0)}
              </Text>
            ) : null}
          </>
        ) : null}
        {data.posisi.laba_akumulasi !== undefined ? (
          <>
            <Text style={[styles.label, { marginTop: 6 }]}>📈 Estimasi sementara (belum final)</Text>
            <Text style={styles.muted}>
              📈 Laba akumulasi (sementara): {formatRupiah(data.posisi.laba_akumulasi)}
            </Text>
            <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua }]}>
              Estimasi bagian laba Anda (40% pemilik modal × porsi {formatPersenBps(data.posisi.porsi_bps)}):{" "}
              {formatRupiah(data.posisi.estimasi_laba_anda ?? 0)}
            </Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>
                *Estimasi berjalan. Hak tiap rekap mengikuti pembagian periode; laporan akhir siklus merekonsiliasi seluruh hak dan pembayaran.
            </Text>
          </>
        ) : null}
      </View>

      <Bagian
        judul="🗂 Rencana Kerja & Tujuan Budidaya"
        ringkasan="5 tahap siklus"
        defaultOpen
      >
        <Text style={[styles.muted, { marginBottom: 8 }]}>{TUJUAN_BUDIDAYA}</Text>
        {RENCANA_KERJA_SIKLUS.map((t) => (
          <View key={t.judul} style={{ marginBottom: 8 }}>
            <Text style={[styles.label, { color: warna.hijauTua, fontWeight: "700" }]}>{t.judul}</Text>
            <Text style={[styles.muted, { fontSize: 12 }]}>{t.deskripsi}</Text>
            {varianUntukLahanBaru(t.varian, data.lahan_baru).map((v) => (
              <View key={v.label} style={{ marginTop: 4 }}>
                <Text style={[styles.muted, { fontSize: 12, fontWeight: "700" }]}>
                  {v.label}:
                </Text>
                {v.kegiatan.map((k, i) => (
                  <Text key={i} style={[styles.muted, { fontSize: 12 }]}>• {k}</Text>
                ))}
              </View>
            ))}
            {(t.kegiatan ?? []).map((k, i) => (
              <Text key={i} style={[styles.muted, { fontSize: 12 }]}>• {k}</Text>
            ))}
            {t.catatan ? (
              <Text style={[styles.muted, { fontSize: 11, fontStyle: "italic" }]}>{t.catatan}</Text>
            ) : null}
          </View>
        ))}
        <Text style={[styles.muted, { fontSize: 11, marginTop: 4 }]}>{CATATAN_RENCANA}</Text>
      </Bagian>

      {data.penutupan ? (
        <Bagian
          judul="📄 Laporan Akhir Siklus"
          ringkasan={
            data.penutupan.status_siklus === "ditutup"
              ? `Final · laba ${formatRupiah(data.penutupan.laba_bersih)}`
              : `Proyeksi · laba ${formatRupiah(data.penutupan.laba_bersih)}`
          }
        >
          <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua }]}>
            {data.penutupan.status_siklus === "ditutup"
              ? "✅ Siklus sudah ditutup — angka final."
              : "⏳ Siklus masih berjalan — angka di bawah adalah proyeksi."}
          </Text>
          <Text style={styles.muted}>
            Total setoran modal: {formatRupiah(data.penutupan.total_modal)} · Total panen:{" "}
            {data.penutupan.total_kg} kg / {formatRupiah(data.penutupan.total_omzet)}
          </Text>
          <Text style={styles.muted}>
            Pembelian: {formatRupiah(data.penutupan.total_beli)} · Pengeluaran:{" "}
            {formatRupiah(data.penutupan.total_keluar)} · Cadangan:{" "}
            {formatRupiah(data.penutupan.saldo_cadangan)}
          </Text>
          <Text style={styles.muted}>
            Modal kembali: {formatRupiah(data.penutupan.modal_kembali)} · Sisa modal:{" "}
            {formatRupiah(data.penutupan.sisa_modal_akhir)}
          </Text>
          <Text style={styles.muted}>
            Cadangan untuk modal: {formatRupiah(data.penutupan.cadangan_untuk_modal)} · Sisa
            cadangan: {formatRupiah(data.penutupan.cadangan_sisa)}
          </Text>
          {(data.penutupan.stok_nilai ?? 0) > 0 ? (
            <Text style={styles.muted}>
              Stok/aset akhir (
              {data.penutupan.stok_keputusan === "jual_pengelola"
                ? "jual ke Pengelola"
                : data.penutupan.stok_keputusan === "pakai_berikut"
                  ? "pakai siklus berikutnya"
                  : "bagi hasil"}
              {data.penutupan.stok_estimasi ? `, estimasi ${formatRupiah(data.penutupan.stok_estimasi)}` : ""}
              ): {formatRupiah(data.penutupan.stok_nilai ?? 0)} → tutup modal{" "}
              {formatRupiah(data.penutupan.stok_untuk_modal)} · laba{" "}
              {formatRupiah(data.penutupan.stok_untuk_laba)}
            </Text>
          ) : null}
          <Text style={styles.muted}>
            Laba bersih: <Text style={{ fontWeight: "700" }}>{formatRupiah(data.penutupan.laba_bersih)}</Text>{" "}
            → Kelompok pemilik modal 40%: {formatRupiah(data.penutupan.hak_investor_total)} · Pengelola 60%:{" "}
            {formatRupiah(data.penutupan.hak_pengelola_total)}
          </Text>
          <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua }]}>
            Porsi Anda {formatPersenBps(data.penutupan.porsi_bps)}:{" "}
            {formatRupiah(data.penutupan.estimasi_hak_anda)}
            {data.penutupan.status_siklus === "ditutup" ? " (final)" : " (estimasi)"}
          </Text>
          {data.penutupan.sisa_kewajiban_anda != null &&
          data.penutupan.sisa_kewajiban_anda > 0 ? (
            <Text style={[styles.muted, { fontWeight: "700", color: warna.merah }]}>
              💸 Sisa kewajiban yang akan dibayarkan ke Anda:{" "}
              {formatRupiah(data.penutupan.sisa_kewajiban_anda)}
            </Text>
          ) : null}
          {data.penutupan.sisa_kewajiban_anda === 0 ? (
            <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua }]}>
              ✅ Kewajiban penutupan Anda sudah lunas.
            </Text>
          ) : null}
          <Text style={[styles.muted, { fontSize: 12 }]}>
            Nilai sisa pupuk/obat/aset: estimasi disusutkan 20% (dihitung 80%), atau dijual ke
            Pengelola dengan harga negosiasi — masuk kas akhir, menutup modal dulu, sisanya dibagi
            60/40.
          </Text>
          {data.proyeksi_berjalan ? (
            <>
              <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua, marginTop: 8 }]}>
                Proyeksi berjalan (estimasi)
              </Text>
              <Text style={styles.muted}>
                Dana terkumpul: {formatRupiah(data.proyeksi_berjalan.dana_terkumpul)} (
                {data.proyeksi_berjalan.persen_terkumpul}% dari kebutuhan tunai{" "}
                {formatRupiah(data.proyeksi_berjalan.kebutuhan_tunai)})
              </Text>
              <Text style={styles.muted}>
                Omzet panen: {formatRupiah(data.proyeksi_berjalan.omzet)} (
                {data.proyeksi_berjalan.kg_panen} kg
                {data.proyeksi_berjalan.target_kg
                  ? ` · ${Math.round((data.proyeksi_berjalan.kg_panen / data.proyeksi_berjalan.target_kg) * 100)}% target`
                  : ""}
                )
              </Text>
              <Text style={styles.muted}>
                Total biaya berjalan: {formatRupiah(data.proyeksi_berjalan.biaya_total)} (operasional{" "}
                {formatRupiah(data.proyeksi_berjalan.biaya_operasional)} + upah belum{" "}
                {formatRupiah(data.proyeksi_berjalan.upah_belum)} + utang{" "}
                {formatRupiah(data.proyeksi_berjalan.utang_belum)} + produk terpakai{" "}
                {formatRupiah(data.proyeksi_berjalan.biaya_produk_terpakai ?? 0)})
              </Text>
              {(data.proyeksi_berjalan.total_beli_produk ?? 0) > 0 ? (
                <Text style={[styles.muted, { fontSize: 12 }]}>
                  Produk: dibeli {formatRupiah(data.proyeksi_berjalan.total_beli_produk ?? 0)} ·
                  terpakai {formatRupiah(data.proyeksi_berjalan.biaya_produk_terpakai ?? 0)} ·
                  estimasi sisa stok {formatRupiah(data.proyeksi_berjalan.nilai_stok_estimasi ?? 0)}
                  {(data.proyeksi_berjalan.utang_pembelian ?? 0) > 0
                    ? ` · utang beli ${formatRupiah(data.proyeksi_berjalan.utang_pembelian ?? 0)}`
                    : ""}
                </Text>
              ) : null}
              <Text style={styles.muted}>
                Estimasi laba kotor: {formatRupiah(data.proyeksi_berjalan.laba_estimasi)} · ROI
                sementara {data.proyeksi_berjalan.roi_persen}%
                {data.proyeksi_berjalan.total_tanaman > 0
                  ? ` · Biaya/tanaman ${formatRupiah(data.proyeksi_berjalan.biaya_per_tanaman)}`
                  : ""}
              </Text>
            </>
          ) : null}
          {Platform.OS === "web" ? (
            <TouchableOpacity
              style={[styles.statusBadge, { alignSelf: "flex-start", marginTop: 8 }]}
              onPress={() =>
                mintaTtd({
                  judul: "Laporan Akhir Siklus",
                  ringkasan: [`Siklus: ${data.siklus.nama}`, `Investor: ${data.investor.nama}`],
                  pihak: [
                    { peran: "Pengelola" },
                    { peran: "Investor", nama: data.investor.nama },
                  ],
                  jalankan: (ttd) => cetakLaporanInvestor(data, data.penutupan!, ttd),
                })
              }
            >
              <Text style={styles.statusBadgeText}>🖨 Simpan / Cetak PDF Laporan Ini</Text>
            </TouchableOpacity>
          ) : null}
        </Bagian>
      ) : null}

      {data.posisi_kas ? (
        <View style={styles.card}>
          <Text style={styles.label}>💵 Posisi Kas & Saldo Digital</Text>
          <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua }]}>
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
                <Text style={[styles.muted, { fontWeight: "700", color: a.saldo < 0 ? warna.merah : warna.teks }]}>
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
              Aktivitas: {data.budidaya.aplikasi_per_jenis.map((a) => `${LABEL_JENIS[a.jenis] ?? a.jenis} (${a.jumlah}x)`).join(", ")}
            </Text>
          ) : null}
          <Text style={styles.muted}>
            Piutang penjualan: belum {formatRupiah(data.budidaya.piutang_belum)} · lunas{" "}
            {formatRupiah(data.budidaya.piutang_lunas)}
          </Text>
          {(data.budidaya.total_tanaman_mati ?? 0) > 0 ? (
            <Text style={[styles.muted, { fontWeight: "700", color: warna.merah }]}>
              🪦 Total tanaman mati tercatat: {data.budidaya.total_tanaman_mati}
            </Text>
          ) : null}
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

      {(() => {
        const panenList = data.panen ?? [];
        const ringkasan = hitungRingkasanPanen(
          panenList.map((p) => ({ kg: p.kg, omzet: p.omzet, hargaPerKg: p.harga_per_kg })),
          data.siklus.kebutuhan_modal,
        );
        const sisaModal = data.posisi.sisa_modal;
        const targetAktual = hitungTargetPanenKg(sisaModal, ringkasan.hargaRata2PerKg);
        const asumsi = Number(asumsiHargaStr.replace(/\D/g, "") || "0");
        const targetAsumsi = asumsi > 0 ? hitungTargetPanenKg(sisaModal, asumsi) : null;
        const pctModalTertutup =
          data.siklus.kebutuhan_modal > 0
            ? Math.min(100, Math.round((ringkasan.totalOmzet / data.siklus.kebutuhan_modal) * 100))
            : 0;
        const maxKg = Math.max(...panenList.map((p) => p.kg), 1);
        return panenList.length > 0 || data.siklus.kebutuhan_modal > 0 ? (
          <Bagian
            judul="🌶 Panen & Target Balik Modal"
            ringkasan={`${ringkasan.totalKg} kg · ${formatRupiah(ringkasan.totalOmzet)}`}
            defaultOpen
          >
            <Text style={styles.muted}>
              Total panen: {ringkasan.totalKg} kg · Omzet {formatRupiah(ringkasan.totalOmzet)}
            </Text>
            <Text style={styles.muted}>
              Harga rata-rata: {formatRupiah(ringkasan.hargaRata2PerKg)}/kg
            </Text>
            <Text style={styles.muted}>
              Beban modal per kg (modal {formatRupiah(data.siklus.kebutuhan_modal)} ÷ total kg):{" "}
              {formatRupiah(ringkasan.modalPerKg)}/kg
            </Text>
            <Text
              style={[
                styles.muted,
                { fontWeight: "700", color: ringkasan.marginPerKg >= 0 ? warna.hijauTua : warna.merah },
              ]}
            >
              Margin per kg: {formatRupiah(ringkasan.marginPerKg)}
            </Text>
            <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua, marginTop: 4 }]}>
              Omzet akumulasi menutup ±{pctModalTertutup}% dari modal {formatRupiah(data.siklus.kebutuhan_modal)}
            </Text>
            {sisaModal > 0 ? (
              <View style={[styles.subBox, { marginTop: 6 }]}>
                <Text style={[styles.muted, { fontWeight: "700" }]}>
                  Target panen untuk menutup sisa modal {formatRupiah(sisaModal)}:
                </Text>
                <Text style={styles.muted}>
                  • Harga aktual rata-rata ({formatRupiah(ringkasan.hargaRata2PerKg)}/kg):{" "}
                  <Text style={{ fontWeight: "700" }}>
                    {targetAktual != null ? `${targetAktual} kg (±${(targetAktual / 1000).toFixed(2)} ton)` : "—"}
                  </Text>
                </Text>
                <Text style={styles.label}>Asumsi harga jual lain (Rp/kg)</Text>
                <TextInput
                  style={styles.input}
                  value={asumsiHargaStr}
                  onChangeText={(t) => setAsumsiHargaStr(formatInputRibuan(t))}
                  placeholder={`Contoh: ${ringkasan.hargaRata2PerKg || "80.000"}`}
                  keyboardType="numeric"
                />
                {targetAsumsi != null ? (
                  <Text style={styles.muted}>
                    • Pada harga {formatRupiah(asumsi)}/kg: {targetAsumsi} kg (±
                    {(targetAsumsi / 1000).toFixed(2)} ton)
                  </Text>
                ) : asumsi > 0 ? (
                  <Text style={styles.muted}>Harga asumsi tidak valid.</Text>
                ) : null}
              </View>
            ) : (
              <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua }]}>
                ✅ Sisa modal sudah Rp0 — modal investasi telah kembali penuh.
              </Text>
            )}
            {panenList.length > 0 ? (
              <View style={{ marginTop: 8 }}>
                <Text style={[styles.label, { marginBottom: 4 }]}>Grafik panen per petikan</Text>
                {panenList.map((p, i) => (
                  <View key={i} style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
                    <Text style={[styles.muted, { width: 135, fontSize: 11 }]}>{formatTanggalNota(p.tanggal, true)}</Text>
                    <View style={{ flex: 1, height: 12, backgroundColor: warna.hijauPucat, borderRadius: 3, overflow: "hidden" }}>
                      <View
                        style={{
                          width: `${Math.max(2, (p.kg / maxKg) * 100)}%`,
                          height: "100%",
                          backgroundColor: warna.hijau,
                        }}
                      />
                    </View>
                    <Text style={[styles.muted, { width: 110, textAlign: "right", fontSize: 11 }]}>
                      {p.kg} kg · {formatRupiah(p.harga_per_kg)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </Bagian>
        ) : null;
      })()}

      {data.analisis &&
      (hitungPangsaKategori(data.analisis.pengeluaran_per_kategori).length > 0 ||
        hitungPangsaKategori(data.analisis.pembelian_per_jenis).length > 0) ? (
        <Bagian judul="📊 Analisis Keuangan" ringkasan="porsi pengeluaran & pembelian">
          {(() => {
            const perKeluar = hitungPangsaKategori(data.analisis!.pengeluaran_per_kategori);
            const perBeli = hitungPangsaKategori(data.analisis!.pembelian_per_jenis);
            const totalKeluar = perKeluar.reduce((a, b) => a + b.total, 0);
            const totalBeli = perBeli.reduce((a, b) => a + b.total, 0);
            return (
              <>
                {perKeluar.length > 0 ? (
                  <View style={{ marginBottom: 8 }}>
                    <Text style={[styles.label, { marginBottom: 2 }]}>
                      Pengeluaran per kategori — total {formatRupiah(totalKeluar)}
                    </Text>
                    <StackedBar items={perKeluar} />
                    {perKeluar.map((it, i) => (
                      <View key={it.kategori} style={[styles.rowItem, { flexDirection: "row", justifyContent: "space-between" }]}>
                        <Text style={styles.muted}>
                          <Text style={{ color: WARNA_SEGMEN[i % WARNA_SEGMEN.length], fontWeight: "700" }}>■ </Text>
                          {LABEL_KATEGORI[it.kategori] ?? it.kategori}
                        </Text>
                        <Text style={styles.muted}>
                          {formatPersenBps(it.pangsaBps)} · {formatRupiah(it.total)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {perBeli.length > 0 ? (
                  <View>
                    <Text style={[styles.label, { marginBottom: 2 }]}>
                      Pembelian per jenis produk — total {formatRupiah(totalBeli)}
                    </Text>
                    <StackedBar items={perBeli} />
                    {perBeli.map((it, i) => (
                      <View key={it.kategori} style={[styles.rowItem, { flexDirection: "row", justifyContent: "space-between" }]}>
                        <Text style={styles.muted}>
                          <Text style={{ color: WARNA_SEGMEN[i % WARNA_SEGMEN.length], fontWeight: "700" }}>■ </Text>
                          {it.kategori === "pupuk" ? "Pupuk" : it.kategori === "kocor" ? "Kocor" : it.kategori === "semprot" ? "Semprot" : "Lainnya"}
                        </Text>
                        <Text style={styles.muted}>
                          {formatPersenBps(it.pangsaBps)} · {formatRupiah(it.total)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            );
          })()}
        </Bagian>
      ) : null}

      {(() => {
        const ap = data.budidaya?.aplikasi_per_jenis ?? [];
        const obs = data.transparansi?.pengamatan ?? [];
        const pekerja = data.transparansi?.pekerja ?? [];
        const grade = data.grafik?.petikan_per_grade ?? [];
        const kasBulan = data.grafik?.kas_per_bulan ?? [];
        const adaData =
          ap.length > 0 || obs.length > 0 || pekerja.length > 0 || grade.length > 0 || kasBulan.length > 0;
        if (!adaData) return null;

        const aktivitasItems = hitungPangsaKategori(
          ap.map((a) => ({ kategori: a.jenis, total: a.jumlah })),
        );
        const obsMap = new Map<string, number>();
        for (const o of obs) obsMap.set(o.jenis, (obsMap.get(o.jenis) ?? 0) + 1);
        const obsItems = hitungPangsaKategori(
          Array.from(obsMap.entries()).map(([kategori, total]) => ({ kategori, total })),
        );
        const upahItems = hitungPangsaKategori(
          pekerja.map((w) => ({ kategori: w.nama, total: w.upah_terbayar })),
        );
        const gradeItems = hitungPangsaKategori(
          grade.map((g) => ({ kategori: g.grade, total: g.kg })),
        );
        const maxKas = Math.max(...kasBulan.map((k) => Math.max(k.masuk, k.keluar)), 1);

        return (
          <Bagian judul="📈 Grafik" ringkasan="aktivitas, panen, upah & kas">
            <BlokPangsa
              judul="Aktivitas lapangan per jenis"
              items={aktivitasItems}
              labelFn={(k) => LABEL_JENIS[k] ?? k}
            />
            <BlokPangsa
              judul="Panen per grade (kg)"
              items={gradeItems}
              labelFn={(k) => (k === "tanpa grade" ? "Tanpa grade" : `Grade ${k}`)}
            />
            <BlokPangsa
              judul="Upah terbayar per pekerja (Rp)"
              items={upahItems}
              labelFn={(k) => k}
            />
            <BlokPangsa
              judul="Pengamatan per jenis"
              items={obsItems}
              labelFn={(k) => LABEL_JENIS_OBS[k] ?? k}
            />
            {kasBulan.length > 0 ? (
              <View style={{ marginBottom: 10 }}>
                <Text style={[styles.label, { marginBottom: 2 }]}>Arus kas per bulan (Rp)</Text>
                {kasBulan.map((k) => (
                  <View key={k.bulan} style={{ marginTop: 6 }}>
                    <Text style={[styles.muted, { fontSize: 11 }]}>{k.bulan}</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", height: 10, marginTop: 2 }}>
                      <View style={{ width: `${(k.masuk / maxKas) * 100}%`, height: "100%", backgroundColor: warna.hijau, borderRadius: 2 }} />
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", height: 10, marginTop: 2 }}>
                      <View style={{ width: `${(k.keluar / maxKas) * 100}%`, height: "100%", backgroundColor: warna.merah, borderRadius: 2 }} />
                    </View>
                    <Text style={[styles.muted, { fontSize: 11 }]}>
                      <Text style={{ color: warna.hijau }}>■ Masuk</Text> {formatRupiah(k.masuk)} ·{" "}
                      <Text style={{ color: warna.merah }}>■ Keluar</Text> {formatRupiah(k.keluar)}
                    </Text>
                  </View>
                ))}
                <Text style={[styles.muted, { fontSize: 11, marginTop: 4 }]}>
                  Masuk = setoran + kas masuk + talangan · Keluar = kas keluar + pengeluaran & pembelian tunai
                </Text>
              </View>
            ) : null}
          </Bagian>
        );
      })()}

      {data.transparansi ? (
        <>
          {data.transparansi.periode.length > 0 ? (
            <Bagian
              judul={`📋 Riwayat Periode (${data.transparansi.periode.length})`}
              ringkasan={data.transparansi.periode[0]?.tanggal ? formatTanggalNota(data.transparansi.periode[0].tanggal, true) : ""}
            >
              {data.transparansi.periode.map((p) => (
                <View key={p.nomor} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    Periode #{p.nomor} · {formatTanggalNota(p.tanggal, true)} · {p.status === "dikunci" ? "Terkunci" : "Draft"}
                  </Text>
                  <Text style={styles.muted}>
                    Kas {formatRupiah(p.kas_tersedia)} · Cadangan +{formatRupiah(p.cadangan_masuk)} · Modal
                    kembali {formatRupiah(p.pengembalian_modal)} · Laba {formatRupiah(p.laba_periode)} · Sisa
                    modal {formatRupiah(p.sisa_modal)}
                  </Text>
                </View>
              ))}
            </Bagian>
          ) : null}

          {data.transparansi.aktivitas.length > 0 ? (
            <Bagian
              judul={`🧑‍🌾 Aktivitas Lapangan (${data.transparansi.aktivitas.length} terakhir)`}
              ringkasan={data.transparansi.aktivitas[0]?.tanggal ? formatTanggalNota(data.transparansi.aktivitas[0].tanggal, true) : ""}
            >
              {data.transparansi.aktivitas.map((a, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {formatTanggalNota(a.tanggal, true)} · {LABEL_JENIS[a.jenis] ?? a.jenis} · {a.produk} {a.jumlah_habis}
                    {a.satuan_dosis ? ` ${a.satuan_dosis}` : ""}
                    {a.dosis != null ? ` (dosis ${a.dosis})` : ""}
                    {a.volume_air_liter != null ? ` · ${a.volume_air_liter}L air` : ""}
                    {a.petak ? ` · Petak ${a.petak}` : ""}
                    {a.cuaca ? ` · ${a.cuaca.replace("_", " ")}` : ""}
                    {a.suhu_c != null ? ` · ${a.suhu_c}°C` : ""}
                    {a.target_serangan ? ` · 🎯 ${a.target_serangan}` : ""}
                    {a.pekerja ? ` · 👷 ${a.pekerja}` : ""}
                  </Text>
                  {a.catatan ? <Text style={[styles.muted, { fontSize: 12 }]}>📝 {a.catatan}</Text> : null}
                </View>
              ))}
            </Bagian>
          ) : null}

          {data.transparansi.pengamatan.length > 0 ? (
            <Bagian
              judul={`🔍 Pengamatan Lapangan (${data.transparansi.pengamatan.length})`}
              ringkasan={data.transparansi.pengamatan[0]?.tanggal ? formatTanggalNota(data.transparansi.pengamatan[0].tanggal, true) : ""}
            >
              {data.transparansi.pengamatan.map((o, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {formatTanggalNota(o.tanggal, true)} · {o.jenis}
                    {o.cuaca ? ` (${o.cuaca.replace("_", " ")})` : ""}
                    {o.curah_hujan_mm != null ? ` · ${o.curah_hujan_mm} mm` : ""}
                    {o.tingkat ? ` (${o.tingkat})` : ""}
                    {o.petak ? ` · Petak ${o.petak}` : ""}
                    {o.jumlah_mati ? ` · 🪦 ${o.jumlah_mati} mati` : ""}
                  </Text>
                  {o.keterangan_cuaca && o.jenis === "cuaca" ? (
                    <Text style={[styles.muted, { fontSize: 12 }]}>Cuaca: {o.keterangan_cuaca}</Text>
                  ) : null}
                  {o.tindakan && o.jenis !== "cuaca" ? <Text style={[styles.muted, { fontSize: 12 }]}>Tindakan: {o.tindakan}</Text> : null}
                  {o.bukti_ref ? (
                    o.bukti_ref.startsWith("http") ? (
                      <TouchableOpacity
                        onPress={() => {
                          if (typeof window !== "undefined") window.open(o.bukti_ref!, "_blank");
                        }}
                      >
                        <Text style={[styles.muted, { fontSize: 12, color: warna.biru, textDecorationLine: "underline" }]}>
                          📎 Lihat Foto / Bukti Telegram
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={[styles.muted, { fontSize: 12, color: warna.biru }]}>
                        📎 ID Bukti Telegram: {o.bukti_ref}
                      </Text>
                    )
                  ) : null}
                </View>
              ))}
            </Bagian>
          ) : null}

          {data.transparansi.pengeluaran.length > 0 ? (
            <Bagian
              judul={`💸 Pengeluaran Operasional (${data.transparansi.pengeluaran.length} terakhir)`}
              ringkasan={`Total ${formatRupiah(data.transparansi.pengeluaran.reduce((a, b) => a + b.total, 0))}`}
            >
              {data.transparansi.pengeluaran.map((e, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {formatTanggalNota(e.tanggal, true)} · {LABEL_KATEGORI[e.kategori] ?? e.kategori} · {e.keterangan}
                  </Text>
                  <Text style={styles.muted}>
                    {formatRupiah(e.total)} · {LABEL_SUMBER[e.sumber_dana] ?? e.sumber_dana}
                    {e.metode ? ` · ${e.metode === "transfer" ? "Transfer" : "Tunai"}` : ""}
                  </Text>
                </View>
              ))}
            </Bagian>
          ) : null}

          {data.transparansi.pembelian.length > 0 ? (
            <Bagian
              judul={`🛒 Pembelian Terakhir (${data.transparansi.pembelian.length})`}
              ringkasan={`Total ${formatRupiah(data.transparansi.pembelian.reduce((a, b) => a + b.total, 0))}`}
            >
              {data.transparansi.pembelian.map((b, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {formatTanggalNota(b.tanggal, true)} · {b.produk} · {b.supplier}
                  </Text>
                  <Text style={styles.muted}>
                    {formatRupiah(b.total)} · {LABEL_SUMBER[b.sumber_dana] ?? b.sumber_dana}
                  </Text>
                </View>
              ))}
            </Bagian>
          ) : null}

          {(data.transparansi.stok_per_produk ?? []).length > 0 ? (
            <Bagian
              judul="📦 Sisa stok siklus ini"
              ringkasan={`${(data.transparansi.stok_per_produk ?? []).length} produk`}
            >
              {(data.transparansi.stok_per_produk ?? []).map((s, i) => (
                <View key={`${s.produk}-${i}`} style={styles.rowItem}>
                  <Text style={[styles.label, { color: warna.hijauTua }]}>{s.produk}</Text>
                  <Text style={styles.muted}>Masuk {s.jumlah_masuk} · dipakai {s.jumlah_terpakai} · sisa <Text style={{ fontWeight: "700" }}>{s.jumlah_sisa} {s.satuan}</Text></Text>
                  <Text style={styles.muted}>Riwayat toko: {s.toko_sumber.join(", ") || "-"}</Text>
                  <Text style={styles.muted}>Sumber dana: {s.sumber_dana.map((x) => LABEL_SUMBER[x] ?? x).join(", ") || "-"}</Text>
                  <Text style={styles.muted}>{s.nilai_sisa_pasti ? `Estimasi nilai sisa ${formatRupiah(s.estimasi_nilai_sisa)}` : "Nilai sisa perlu direkonsiliasi karena ada pembalik atau stok tidak seimbang."}</Text>
                </View>
              ))}
            </Bagian>
          ) : null}

          {data.transparansi.pekerja.length > 0 || data.transparansi.petak.length > 0 ? (
            <Bagian
              judul="👷 Tim & Petak"
              ringkasan={`${data.transparansi.pekerja.length} pekerja · ${data.transparansi.petak.length} petak`}
            >
              {data.transparansi.petak.length > 0 ? (
                <View style={{ gap: 4, marginBottom: 6 }}>
                  {data.transparansi.petak.map((p, pi) => (
                    <View key={pi}>
                      <Text style={styles.muted}>
                        • {p.nama}
                        {p.luas_m2 ? ` (${p.luas_m2} m²)` : ""}
                        {p.jumlah_tanaman ? ` · ${p.jumlah_tanaman} tanaman` : ""}
                      </Text>
                      {p.lokasi_maps ? (
                        <TouchableOpacity
                          onPress={() => {
                            const raw = p.lokasi_maps!.trim();
                            const url = raw.startsWith("http")
                              ? raw
                              : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(raw)}`;
                            if (typeof window !== "undefined") window.open(url, "_blank");
                          }}
                        >
                          <Text style={[styles.muted, { fontSize: 12, color: warna.biru, textDecorationLine: "underline" }]}>
                            📍 Buka Lokasi Google Maps
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}
              {data.transparansi.pekerja.map((w, i) => {
                const terbuka = pekerjaTerbuka === i;
                return (
                  <View key={i} style={styles.rowItem}>
                    <TouchableOpacity onPress={() => setPekerjaTerbuka(terbuka ? null : i)}>
                      <Text style={styles.muted}>
                        {terbuka ? "▼" : "▶"} {w.nama} · {w.status === "borongan" ? "Borongan" : "Harian"} · upah default{" "}
                        {formatRupiah(w.upah_default)}/hari
                      </Text>
                      <Text style={styles.muted}>Sudah dibayar: {formatRupiah(w.upah_terbayar)}</Text>
                    </TouchableOpacity>
                    {terbuka ? (
                      <View style={{ marginTop: 6 }}>
                        {(w.riwayat ?? []).length === 0 ? (
                          <Text style={styles.muted}>Belum ada riwayat kerja.</Text>
                        ) : (
                          w.riwayat.map((r, j) => (
                            <View key={j} style={{ marginTop: 4 }}>
                              <Text style={styles.muted}>
                                {formatTanggalNota(r.tanggal, true)} · {r.kegiatan}
                                {r.kg_pekerja ? ` · ${r.kg_pekerja} kg` : ""}
                                {r.jumlah_hari ? ` · ${r.jumlah_hari} hari` : ""}
                              </Text>
                              <Text style={styles.muted}>
                                {formatRupiah(r.upah)}
                                {Number(r.terbayar ?? 0) > 0 && r.status_bayar !== "lunas"
                                  ? ` · terbayar ${formatRupiah(Number(r.terbayar))}, sisa ${formatRupiah(r.upah - Number(r.terbayar))}`
                                  : ""}{" "}
                                · {r.status_bayar === "lunas" ? "Lunas" : "Belum dibayar"}
                              </Text>
                            </View>
                          ))
                        )}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </Bagian>
          ) : null}

          {data.transparansi.talangan.length > 0 ? (
            <Bagian
              judul={`🤝 Talangan (${data.transparansi.talangan.length})`}
              ringkasan={data.transparansi.talangan[0]?.pemberi ?? ""}
            >
              {data.transparansi.talangan.map((t, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {formatTanggalNota(t.tanggal, true)} · {t.pemberi} · {t.tujuan}
                  </Text>
                  <Text style={[styles.muted, { fontWeight: "700" }]}>
                    {formatRupiah(t.jumlah)} · {t.status === "lunas" ? "Lunas" : "Belum lunas"}
                  </Text>
                </View>
              ))}
            </Bagian>
          ) : null}

          {(data.transparansi.cadangan_mutasi ?? []).length > 0 ? (
            <Bagian
              judul={`🏦 Riwayat Dana Cadangan (${(data.transparansi.cadangan_mutasi ?? []).length})`}
              ringkasan={`Saldo kini ${formatRupiah(data.posisi.saldo_cadangan)}`}
            >
              {(data.transparansi.cadangan_mutasi ?? []).map((m, i) => (
                <View key={i} style={styles.rowItem}>
                  <Text style={styles.muted}>
                    {formatTanggalNota(m.tanggal, true)} · {m.jenis === "masuk" ? "➕ Masuk" : "➖ Keluar"} · {m.keterangan || "-"}
                  </Text>
                  <Text style={styles.muted}>
                    {formatRupiah(m.jumlah)} · sisa {formatRupiah(m.saldo_sesudah)}
                  </Text>
                </View>
              ))}
            </Bagian>
          ) : null}
        </>
      ) : null}

      <Bagian
        judul={`💰 Riwayat Setoran Anda (${data.setoran_sendiri.length})`}
        ringkasan={formatRupiah(data.posisi.setoran_sendiri)}
      >
        {data.setoran_sendiri.length === 0 ? (
          <Text style={styles.muted}>Belum ada setoran tercatat.</Text>
        ) : (
          data.setoran_sendiri.map((s, i) => (
            <View key={i} style={styles.rowItem}>
              <Text style={styles.muted}>
                Tahap {s.tahap} · {formatTanggalNota(s.tanggal, true)}
              </Text>
              <Text style={styles.muted}>
                {formatRupiah(Number(s.jumlah))} ({s.metode_label ?? s.cara_bayar})
              </Text>
            </View>
          ))
        )}
      </Bagian>

      <Bagian
        judul={`📦 Petikan Terakhir (${data.petikan_terakhir.length})`}
        ringkasan={data.petikan_terakhir[0]?.tanggal ?? ""}
      >
        {data.petikan_terakhir.length === 0 ? (
          <Text style={styles.muted}>Belum ada petikan.</Text>
        ) : (
          data.petikan_terakhir.map((p, i) => (
            <View key={i} style={styles.rowItem}>
              <Text style={styles.muted}>
                📅 {formatTanggalNota(p.tanggal, true)}
              </Text>
              <Text style={styles.muted}>
                ⚖ {p.kg} kg · 💰 {formatRupiah(Number(p.omzet))}
                {p.harga_per_kg ? ` · ${formatRupiah(Number(p.harga_per_kg))}/kg` : ""}
              </Text>
            </View>
          ))
        )}
      </Bagian>

      {/* Kuitansi pembayaran digital — investor menandatangani di sini */}
      {(data.kuitansi ?? []).length > 0 ? (
        <Bagian
          judul={`🧾 Kuitansi Pembayaran (${(data.kuitansi ?? []).length})`}
          ringkasan={`${(data.kuitansi ?? []).filter((k) => !k.ttd_at).length} belum ditandatangani`}
          defaultOpen={(data.kuitansi ?? []).some((k) => !k.ttd_at)}
        >
          <Text style={[styles.muted, { fontSize: 12 }]}>
            Setiap setoran modal dan pembayaran ke Anda punya kuitansi digital. Tekan "Tanda Terima" untuk menyetujui.
          </Text>
          {(data.kuitansi ?? []).map((k) => (
            <View key={k.id} style={styles.rowItem}>
              <Text style={styles.muted}>
                {String(k.tanggal ?? "").slice(0, 10)} · {k.keterangan || (k.jenis === "modal" ? "Pengembalian modal" : k.jenis === "setoran" ? "Setoran modal" : "Bagian laba")}
                {k.sumber === "penutupan" ? " · penutupan" : ""}
              </Text>
              <Text style={styles.muted}>💵 {formatRupiah(k.jumlah)}</Text>
              {k.ttd_at ? (
                <Text style={[styles.muted, { color: warna.hijauTua, fontWeight: "600" }]}>
                  ✅ Diterima & ditandatangani oleh {k.ttd_oleh} ({String(k.ttd_at).slice(0, 10)})
                </Text>
              ) : null}
              {k.ttd_pengelola_at ? (
                <Text style={[styles.muted, { color: warna.biruAbu_37474F, fontSize: 12 }]}>
                  ✍️ Diserahkan & ditandatangani pengelola: {k.ttd_pengelola_oleh} ({String(k.ttd_pengelola_at).slice(0, 10)})
                </Text>
              ) : null}
              {!k.ttd_at ? (
                <TouchableOpacity
                  style={{
                    backgroundColor: ttdBusy === k.id ? warna.nonaktif : warna.hijauTua,
                    borderRadius: 8,
                    paddingVertical: 8,
                    alignItems: "center",
                    marginTop: 4,
                  }}
                  disabled={ttdBusy !== null}
                  onPress={() => tandaTerimaKuitansi(k.id)}
                >
                  <Text style={{ color: warna.putih, fontWeight: "700", fontSize: 13 }}>
                    {ttdBusy === k.id ? "Mengirim..." : "✍️ Tanda Terima Kuitansi"}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ))}
          {ttdError ? <Text style={styles.error}>{ttdError}</Text> : null}
        </Bagian>
      ) : null}

      {/* Ketentuan MoU (ringkasan) */}
      {(data.ketentuan_mou ?? []).length > 0 ? (
        <Bagian judul="📜 Ketentuan Utama (MoU)" ringkasan="Baca sebelum klaim">
          {(data.ketentuan_mou ?? []).map((k, i) => (
            <Text key={i} style={[styles.muted, { marginBottom: 4 }]}>
              • {k}
            </Text>
          ))}
        </Bagian>
      ) : null}

      {/* Ekspor data sendiri untuk verifikasi mandiri */}
      <Bagian judul="📤 Data Saya (Verifikasi Mandiri)" ringkasan="CSV / JSON">
        <Text style={[styles.muted, { fontSize: 12, marginBottom: 8 }]}>
          Unduh data setoran, kuitansi, dan posisi Anda untuk dicek sendiri.
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity
            style={{ flex: 1, backgroundColor: warna.hijauTua, borderRadius: 8, paddingVertical: 10, alignItems: "center" }}
            onPress={() => bukaEkspor("csv")}
          >
            <Text style={{ color: warna.putih, fontWeight: "700" }}>⬇️ Unduh CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{ flex: 1, backgroundColor: warna.biruAbu_37474F, borderRadius: 8, paddingVertical: 10, alignItems: "center" }}
            onPress={() => bukaEkspor("json")}
          >
            <Text style={{ color: warna.putih, fontWeight: "700" }}>⬇️ Unduh JSON</Text>
          </TouchableOpacity>
        </View>
        {ttdError ? <Text style={styles.error}>{ttdError}</Text> : null}
      </Bagian>
      {modalTtd}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: warna.latar },
  content: { padding: 16, gap: 12 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 8 },
  header: { backgroundColor: warna.hijauTua, borderRadius: 12, padding: 16 },
  headerTitle: { color: warna.putih, fontSize: 18, fontWeight: "700" },
  headerSub: { color: warna.hijauMuda, fontSize: 14, marginTop: 2 },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
    gap: 4,
  },
  label: { fontSize: 14, color: warna.teksPudar, fontWeight: "600" },
  valueBig: { fontSize: 22, fontWeight: "700", color: warna.teks },
  muted: { fontSize: 14, color: warna.teksLembut },
  statusBadge: {
    backgroundColor: warna.hijauPucat,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 8,
    alignSelf: "flex-start",
  },
  statusBadgeText: {
    fontSize: 13,
    fontWeight: "600",
    color: warna.hijauTua,
  },
  rowItem: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: warna.garis,
    gap: 4,
  },
  subBox: {
    backgroundColor: warna.latar,
    borderRadius: 8,
    padding: 10,
    marginTop: 6,
    gap: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    backgroundColor: warna.putih,
  },
  error: { fontSize: 16, color: warna.merah, textAlign: "center" },
});
