import React, { useCallback, useEffect, useMemo, useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { hitungPorsiPihak, hitungPosisiLabaInvestor, hitungSisaHakModal } from "@cabai/core";
import { formatInputRibuan, formatPersenBps, formatRupiah } from "../lib/format";
import { hitungSemuaSaldoAkun, type SaldoAkun } from "../lib/akun";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId, makeUuid, todayIso } from "../lib/utils";
import { konfirmasiSimpan } from "../lib/konfirmasi";
import { muatLokasiCadangan } from "../lib/cadangan";
import BagianAkun, { angkaBagian, bagianBaru, type BagianAkunInput } from "../components/BagianAkun";
import RincianSaldoSiklus from "../components/RincianSaldoSiklus";

interface InvestorRow {
  id: string;
  nama: string;
  status: string;
}

interface InvestorStat {
  inv: InvestorRow;
  setoran: number;
  asetKontribusi: number;
  modalDiakui: number;
  porsiBps: number;
  sementara: boolean;
  hakModal: number;      // akumulasi hak pengembalian modal (periode_bagian.pembayaran)
  hakLaba: number;       // akumulasi hak bagian laba (periode_bagian.bagian_laba)
  bayarModal: number;    // sudah dibayar riil (pembayaran_investor + penutupan_porsi)
  bayarLaba: number;
  sisaModalProyek: number;   // share modal investor ini yg belum kembali (estimasi)
  sisaKewajiban: number;     // hak accrued − sudah dibayar (untuk tombol Bayar)
  sisaKewajibanLaba: number;
  progresModalPct: number;   // 0-100 estimasi
  statusLabel: string;
  porsiFinal?: {
    hak_modal: number;
    hak_laba: number;
    modal_kembali: number;
    bagian_laba: number;
    modal_terbayar: number;
    laba_terbayar: number;
  } | null;
}

interface PembayaranItem {
  investor_id: string;
  jenis: "modal" | "laba";
  jumlah: number;
}

interface PihakBayarTarget {
  pihak: "pengelola" | "aset_pengelola";
  jenis: "modal" | "laba";
  periodeId: string;
  periodeNomor: number;
  nama: string;
  hak: number;
  terbayar: number;
  sisa: number;
}

const LABEL_JENIS_BAYAR: Record<string, string> = { modal: "Pengembalian Modal", laba: "Bagian Laba" };

export default function KinerjaScreen({ onBack, siklusId }: { onBack: () => void; siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [siklus, setSiklus] = useState<any>(null);
  const [stats, setStats] = useState<InvestorStat[]>([]);
  const [akunList, setAkunList] = useState<SaldoAkun[]>([]);
  const [saldoCadangan, setSaldoCadangan] = useState(0);
  const [sisaModalProyek, setSisaModalProyek] = useState(0);
  const [totalLabaPeriode, setTotalLabaPeriode] = useState(0);
  const [piutangTerlambat, setPiutangTerlambat] = useState(0);
  const [utangTua, setUtangTua] = useState(0);
  const [riwayatBayar, setRiwayatBayar] = useState<any[]>([]);
  const [riwayatSetor, setRiwayatSetor] = useState<any[]>([]);
  const [penutupanAda, setPenutupanAda] = useState(false);
  const [ringkasanPenutupan, setRingkasanPenutupan] = useState<{
    labaBersih: number;
    hakInvestorTotal: number;
    hakPengelolaTotal: number;
  } | null>(null);

  // Modal pembayaran
  const [showBayar, setShowBayar] = useState(false);
  const [bayarInv, setBayarInv] = useState<InvestorStat | null>(null);
  const [bayarJenis, setBayarJenis] = useState<"modal" | "laba">("modal");
  const [bayarJumlahStr, setBayarJumlahStr] = useState("");
  const [bayarSumber, setBayarSumber] = useState<"kas" | "cadangan">("kas");
  const [bayarMetode, setBayarMetode] = useState<"tunai" | "transfer">("tunai");
  const [bayarAkunId, setBayarAkunId] = useState<string | null>(null);
  const [bagianBayar, setBagianBayar] = useState<BagianAkunInput[]>([]);
  const [pihakBayarTarget, setPihakBayarTarget] = useState<PihakBayarTarget | null>(null);
  const [hakPihakPeriode, setHakPihakPeriode] = useState<PihakBayarTarget[]>([]);
  const [riwayatPihakBayar, setRiwayatPihakBayar] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [kuitansiBayar, setKuitansiBayar] = useState<Record<string, any>>({});
  const [pengelolaNama, setPengelolaNama] = useState("");
  const [penggunaId, setPenggunaId] = useState<string | null>(null);

  const muatData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let q = supabase
        .from("siklus")
        .select("id, nama, kebutuhan_modal, aset_nilai, tanggal_mulai, batas_status_dana, status, ditutup_at")
        .order("created_at", { ascending: false })
        .limit(1);
      if (siklusId) q = q.eq("id", siklusId);
      const { data: sik } = await q.maybeSingle();
      if (!sik) {
        setSiklus(null);
        setStats([]);
        setPenutupanAda(false);
        setRingkasanPenutupan(null);
        setLoading(false);
        return;
      }
      setSiklus(sik);

      const { data: invRows } = await supabase
        .from("investor")
        .select("id, nama, status")
        .eq("siklus_id", sik.id);
      const invs = (invRows ?? []) as InvestorRow[];
      const invIds = invs.map((i) => i.id);

      const safe = async (p: PromiseLike<{ data: any[] | null; error: any }>) => {
        const r = await p;
        return r.error ? [] : r.data ?? [];
      };
      const semuaBaris = async (buatQuery: (dari: number, sampai: number) => any) => {
        const semua: any[] = [];
        for (let dari = 0; ; dari += 1000) {
          const { data, error } = await buatQuery(dari, dari + 999);
          if (error) throw error;
          const baris = data ?? [];
          semua.push(...baris);
          if (baris.length < 1000) return semua;
        }
      };

      const [
        setRows,
        pbRows,
        bayarRows,
        penRow,
        porsiRows,
        perRows,
        cadRows,
        piuRows,
        utangRows,
        bayarRiwayat,
        akunSaldo,
        kuitRows,
        kontribusiRows,
      ] = await Promise.all([
        invIds.length
          ? safe(supabase.from("setoran").select("investor_id, jumlah, tanggal, tahap, cara_bayar").in("investor_id", invIds))
          : Promise.resolve([]),
        invIds.length
          ? safe(supabase.from("periode_bagian").select("investor_id, pembayaran, bagian_laba").in("investor_id", invIds))
          : Promise.resolve([]),
        safe(supabase.from("pembayaran_investor").select("investor_id, jenis, jumlah, tanggal, sumber").eq("siklus_id", sik.id).is("deleted_at", null)),
        safe(supabase.from("penutupan").select("id, sisa_modal_akhir, laba_bersih, hak_investor_total, hak_pengelola_total").eq("siklus_id", sik.id).maybeSingle()),
        invIds.length
          ? safe(supabase.from("penutupan_porsi").select("investor_id, hak_modal, hak_laba, modal_kembali, bagian_laba, modal_terbayar, laba_terbayar").in("investor_id", invIds))
          : Promise.resolve([]),
        safe(supabase.from("periode").select("id, nomor, tanggal, sisa_modal, pengembalian_modal, laba_periode").eq("siklus_id", sik.id).order("nomor", { ascending: false })),
        safe(supabase.from("cadangan_mutasi").select("saldo_sesudah").eq("siklus_id", sik.id).order("created_at", { ascending: false }).limit(1)),
        safe(supabase.from("penjualan_piutang").select("jumlah, jatuh_tempo").eq("siklus_id", sik.id).eq("status", "belum")),
        safe(supabase.from("utang").select("jumlah, tanggal").eq("siklus_id", sik.id).eq("status", "belum_lunas").is("deleted_at", null)),
        semuaBaris((dari, sampai) => supabase.from("pembayaran_investor").select("id, investor_id, jenis, jumlah, sumber, metode, akun_id, tanggal, keterangan, investor:investor_id(nama)").eq("siklus_id", sik.id).is("deleted_at", null).order("tanggal", { ascending: false }).range(dari, sampai)),
        hitungSemuaSaldoAkun(),
        safe(supabase.from("kuitansi").select("id, referensi_id, ttd_at, ttd_pengelola_oleh, ttd_pengelola_at").eq("siklus_id", sik.id).eq("sumber", "periode").is("deleted_at", null)),
        safe(supabase.from("kontribusi_non_tunai").select("investor_id, nilai").eq("siklus_id", sik.id)),
      ]);

      const penutupan = Array.isArray(penRow) ? penRow[0] : penRow;
      const periodIds = (perRows as any[]).map((r) => r.id).filter(Boolean);
      const [pihakRows, pembayaranPihakRows] = await Promise.all([
        periodIds.length
          ? safe(supabase.from("periode_bagian").select("periode_id, pihak, pembayaran, bagian_laba").in("periode_id", periodIds).in("pihak", ["pengelola", "Aset Pengelola"]))
          : Promise.resolve([]),
        semuaBaris((dari, sampai) => supabase.from("pembayaran_pengelola").select("id, periode_id, pihak, jenis, jumlah, sumber, metode, akun_id, tanggal").eq("siklus_id", sik.id).order("tanggal", { ascending: false }).range(dari, sampai)),
      ]);
      setRiwayatPihakBayar(pembayaranPihakRows as any[]);
      const hakPihak: PihakBayarTarget[] = [];
      for (const pr of perRows as any[]) {
        for (const pihak of ["pengelola", "aset_pengelola"] as const) {
          for (const jenis of (pihak === "pengelola" ? ["laba"] : ["modal", "laba"]) as ("modal" | "laba")[]) {
            const namaDb = pihak === "pengelola" ? "pengelola" : "Aset Pengelola";
            const hak = (pihakRows as any[]).filter((r) => r.periode_id === pr.id && r.pihak === namaDb)
              .reduce((sum, r) => sum + Number(jenis === "modal" ? r.pembayaran ?? 0 : r.bagian_laba ?? 0), 0);
            const terbayar = (pembayaranPihakRows as any[]).filter((r) => r.periode_id === pr.id && r.pihak === pihak && r.jenis === jenis)
              .reduce((sum, r) => sum + Number(r.jumlah ?? 0), 0);
            const sisa = Math.max(0, hak - terbayar);
            if (hak > 0) hakPihak.push({ pihak, jenis, periodeId: pr.id, periodeNomor: Number(pr.nomor),
              nama: pihak === "pengelola" ? "Pengelola (60%)" : "Aset Pengelola (kelompok 40%)", hak, terbayar, sisa });
          }
        }
      }
      setHakPihakPeriode(hakPihak);
      setPenutupanAda(!!penutupan);
      setRingkasanPenutupan(
        penutupan
          ? {
              labaBersih: Number(penutupan.laba_bersih ?? 0),
              hakInvestorTotal: Number(penutupan.hak_investor_total ?? 0),
              hakPengelolaTotal: Number(penutupan.hak_pengelola_total ?? 0),
            }
          : null,
      );

      const totalSetoran = (setRows as any[]).reduce((a, r) => a + Number(r.jumlah ?? 0), 0);
      const perInvSetoran = new Map<string, number>();
      for (const s of setRows as any[]) {
        perInvSetoran.set(s.investor_id, (perInvSetoran.get(s.investor_id) ?? 0) + Number(s.jumlah ?? 0));
      }
      const perInvAset = new Map<string, number>();
      for (const c of kontribusiRows as any[]) if (c.investor_id) {
        perInvAset.set(c.investor_id, (perInvAset.get(c.investor_id) ?? 0) + Number(c.nilai ?? 0));
      }
      const perInvHak = new Map<string, { modal: number; laba: number }>();
      for (const r of pbRows as any[]) {
        const cur = perInvHak.get(r.investor_id) ?? { modal: 0, laba: 0 };
        cur.modal += Number(r.pembayaran ?? 0);
        cur.laba += Number(r.bagian_laba ?? 0);
        perInvHak.set(r.investor_id, cur);
      }
      const perInvBayar = new Map<string, { modal: number; laba: number }>();
      for (const r of bayarRows as any[]) {
        const cur = perInvBayar.get(r.investor_id) ?? { modal: 0, laba: 0 };
        cur[r.jenis as "modal" | "laba"] += Number(r.jumlah ?? 0);
        perInvBayar.set(r.investor_id, cur);
      }
      const perInvPorsi = new Map<string, any>();
      for (const p of porsiRows as any[]) perInvPorsi.set(p.investor_id, p);

      // Penutupan menyimpan saldo akhir yang sudah memperhitungkan cadangan
      // dan nilai stok yang dialokasikan untuk pengembalian modal.
      const sisaModal = penutupan
        ? Number(penutupan.sisa_modal_akhir ?? 0)
        : hitungSisaHakModal(Number(sik.aset_nilai ?? 0) + totalSetoran,
            (perRows as any[]).reduce((a, r) => a + Number(r.pengembalian_modal ?? 0), 0));
      setSisaModalProyek(sisaModal);
      setTotalLabaPeriode((perRows as any[]).reduce((a, r) => a + Number(r.laba_periode ?? 0), 0));
      setSaldoCadangan(Number((cadRows as any[])?.[0]?.saldo_sesudah ?? 0));
      setAkunList(akunSaldo ?? []);

      const hariIni = todayIso();
      setPiutangTerlambat(
        (piuRows as any[]).filter((p) => p.jatuh_tempo && String(p.jatuh_tempo) < hariIni).length,
      );
      const batasTua = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      setUtangTua((utangRows as any[]).filter((u) => String(u.tanggal) < batasTua).length);
      setRiwayatBayar((bayarRiwayat as any[]) ?? []);
      setRiwayatSetor((setRows as any[]) ?? []);
      const km: Record<string, any> = {};
      for (const k of kuitRows as any[]) {
        if (k?.referensi_id) km[k.referensi_id] = k;
      }
      setKuitansiBayar(km);
      const pid = await getPenggunaId();
      setPenggunaId(pid);
      if (pid) {
        const { data: pu } = await supabase.from("pengguna").select("nama").eq("id", pid).maybeSingle();
        setPengelolaNama(pu?.nama ?? "");
      }

      const modalSelesai = sisaModal <= 0;
      const statsBaru: InvestorStat[] = invs.map((inv) => {
        const setoran = perInvSetoran.get(inv.id) ?? 0;
        const asetKontribusi = perInvAset.get(inv.id) ?? 0;
        const modalDiakui = setoran + asetKontribusi;
        const porsi = hitungPorsiPihak({
          kebutuhanModal: Number(sik.kebutuhan_modal ?? 0),
          asetNilai: Number(sik.aset_nilai ?? 0),
          totalSetoranDiterima: totalSetoran,
          kontribusiDiakuiPihak: modalDiakui,
          tanggal: hariIni,
          tanggalBatasSetoran: sik.batas_status_dana ?? undefined,
        });
        const hak = perInvHak.get(inv.id) ?? { modal: 0, laba: 0 };
        const bayar = perInvBayar.get(inv.id) ?? { modal: 0, laba: 0 };
        const porsiRow = perInvPorsi.get(inv.id) ?? null;
        const posisiLaba = hitungPosisiLabaInvestor({
          hakLabaBerjalan: hak.laba,
          dibayarLabaBerjalan: bayar.laba,
          penutupan: porsiRow
            ? {
                hakLaba: Number(porsiRow.hak_laba ?? 0),
                dibayarSebelumPenutupan: Number(porsiRow.bagian_laba ?? 0),
                dibayarSetelahPenutupan: Number(porsiRow.laba_terbayar ?? 0),
              }
            : null,
        });
        const terimaModal = bayar.modal + Number(porsiRow?.modal_terbayar ?? 0);
        const terimaLaba = posisiLaba.dibayarLaba;
        // Penyebut sama dengan rekap: aset + total setoran (bukan setoran saja),
        // agar sisa modal yang ditampilkan proporsional benar.
        const modalDenom = Number(sik.aset_nilai ?? 0) + totalSetoran;
        const sisaModalInv = porsiRow
          ? Math.max(0, Number(porsiRow.hak_modal ?? 0) - Number(porsiRow.modal_kembali ?? 0))
          : modalDenom > 0 ? Math.round((sisaModal * modalDiakui) / modalDenom) : 0;
        const sisaKew = Math.max(0, hak.modal - bayar.modal);
        const denomModal = terimaModal + sisaModalInv;
        const progres = denomModal > 0 ? Math.min(100, Math.round((terimaModal / denomModal) * 100)) : modalSelesai ? 100 : 0;
        const statusLabel = modalSelesai
          ? "Laba mengalir"
          : progres >= 99
            ? "Modal hampir lunas"
            : "Modal berjalan";
        return {
          inv,
          setoran,
          asetKontribusi,
          modalDiakui,
          porsiBps: porsi.porsiBps,
          sementara: porsi.sementara,
          hakModal: hak.modal,
          hakLaba: posisiLaba.hakLaba,
          bayarModal: terimaModal,
          bayarLaba: terimaLaba,
          sisaModalProyek: sisaModalInv,
          sisaKewajiban: sisaKew,
          sisaKewajibanLaba: posisiLaba.sisaLaba,
          progresModalPct: progres,
          statusLabel,
          porsiFinal: porsiRow
            ? {
                hak_modal: Number(porsiRow.hak_modal ?? 0),
                hak_laba: Number(porsiRow.hak_laba ?? 0),
                modal_kembali: Number(porsiRow.modal_kembali ?? 0),
                bagian_laba: Number(porsiRow.bagian_laba ?? 0),
                modal_terbayar: Number(porsiRow.modal_terbayar ?? 0),
                laba_terbayar: Number(porsiRow.laba_terbayar ?? 0),
              }
            : null,
        };
      });
      setStats(statsBaru);
    } catch (e) {
      setError(getErrMsg(e, "Gagal memuat data kinerja."));
    } finally {
      setLoading(false);
    }
  }, [siklusId]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  const totalKas = useMemo(() => akunList.reduce((a, k) => a + Number(k.saldo ?? 0), 0), [akunList]);
  const estimasiPengelola = penutupanAda
    ? null
    : Math.round((totalLabaPeriode * 6000) / 10000);

  function bukaBayar(st: InvestorStat, jenis: "modal" | "laba") {
    setPihakBayarTarget(null);
    setBagianBayar([]);
    setBayarInv(st);
    setBayarJenis(jenis);
    const sisa = jenis === "modal" ? st.sisaKewajiban : st.sisaKewajibanLaba;
    setBayarJumlahStr(sisa > 0 ? formatInputRibuan(String(sisa)) : "");
    setBayarSumber("kas");
    setBayarMetode("tunai");
    const akunTunai = akunList.filter((a) => a.jenis === "kas" && a.aktif !== false);
    setBayarAkunId(akunTunai.length === 1 ? akunTunai[0].id : null);
    setShowBayar(true);
  }

  function bukaBayarPihak(target: PihakBayarTarget) {
    setBayarInv(null);
    setPihakBayarTarget(target);
    setBayarJenis(target.jenis);
    setBayarJumlahStr(formatInputRibuan(String(target.sisa)));
    setBayarSumber("kas");
    setBayarMetode("tunai");
    setBagianBayar([]);
    const akunTunai = akunList.filter((a) => a.jenis === "kas" && a.aktif !== false);
    setBayarAkunId(akunTunai.length === 1 ? akunTunai[0].id : null);
    setShowBayar(true);
  }

  async function simpanNamaPengelola() {
    const nama = pengelolaNama.trim();
    if (!penggunaId || !nama) return;
    try {
      const { error } = await supabase.from("pengguna").update({ nama }).eq("id", penggunaId);
      if (error) throw error;
      Alert.alert("Tersimpan", "Nama pengelola tersimpan — dipakai untuk TTD kuitansi.");
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan nama."));
    }
  }

  // TTD pengelola pada kuitansi pembayaran (investor TTD lewat tautan baca-saja)
  async function ttdPengelolaKuitansi(pembayaranId: string) {
    const k = kuitansiBayar[pembayaranId];
    if (!k) {
      Alert.alert("Info", "Kuitansi untuk pembayaran ini belum ditemukan.");
      return;
    }
    if (k.ttd_pengelola_at) return;
    try {
      const { error } = await supabase
        .from("kuitansi")
        .update({ ttd_pengelola_oleh: pengelolaNama.trim() || "Pengelola", ttd_pengelola_at: new Date().toISOString() })
        .eq("id", k.id);
      if (error) throw error;
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan tanda tangan pengelola."));
    }
  }

  // --- Cetak laporan (web: buka jendela cetak -> simpan PDF) ---
  function cetakHtml(judul: string, isi: string) {
    if (Platform.OS !== "web" || typeof window === "undefined") {
      Alert.alert("Info", "Pencetakan laporan tersedia di versi web.");
      return;
    }
    const html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>${judul}</title>
<style>body{font-family:Arial,sans-serif;padding:32px;color:${warna.abu_111111};line-height:1.5}h1{font-size:18px;text-align:center}h2{font-size:13px;text-align:center;color:${warna.abu_444444};font-weight:normal}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid ${warna.abu_333333};padding:6px 8px;font-size:12px;text-align:left}.note{font-size:11px;color:${warna.abu_555555};margin-top:20px}</style></head><body>
<h1>${judul}</h1><h2>Cabai Manager — laporan berjalan, digenerate ${todayIso()}</h2>${isi}
<p class="note">Dokumen ini digenerate otomatis dari data siklus. Angka berjalan dapat berubah sampai siklus ditutup.</p>
</body></html>`;
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  }

  function cetakLaporanInvestor(st: InvestorStat) {
    const setor = riwayatSetor
      .filter((s) => s.investor_id === st.inv.id)
      .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)))
      .map(
        (s) =>
          `<tr><td>${s.tanggal}</td><td>Tahap ${s.tahap ?? "-"} · ${s.cara_bayar === "transfer" ? "Transfer" : "Tunai"}</td><td style="text-align:right">${formatRupiah(Number(s.jumlah))}</td></tr>`,
      )
      .join("");
    const bayar = riwayatBayar
      .filter((r) => r.investor_id === st.inv.id)
      .map(
        (r) =>
          `<tr><td>${r.tanggal}</td><td>${LABEL_JENIS_BAYAR[r.jenis] ?? r.jenis}</td><td>${r.sumber === "cadangan" ? `Dana pemeliharaan · ${akunList.find((a) => a.id === r.akun_id)?.nama ?? "akun"}` : `${akunList.find((a) => a.id === r.akun_id)?.nama ?? "akun"} · ${r.metode}`}</td><td style="text-align:right">${formatRupiah(Number(r.jumlah))}</td><td>${kuitansiBayar[r.id]?.ttd_at ? "Kuitansi ditandatangani" : kuitansiBayar[r.id] ? "Kuitansi terbit" : "-"}</td></tr>`,
      )
      .join("");
    const baris = (t: string, v: string) =>
      `<tr><td style="padding:5px 8px;border-bottom:1px solid ${warna.abu_DDDDDD}">${t}</td><td style="padding:5px 8px;border-bottom:1px solid ${warna.abu_DDDDDD};text-align:right"><b>${v}</b></td></tr>`;
    const isi = `
<h2>Investor: <b>${st.inv.nama}</b> · Siklus: <b>${siklus?.nama ?? "-"}</b> · Porsi: <b>${formatPersenBps(st.porsiBps)}${st.sementara ? " (sementara)" : ""}</b></h2>
<table><tbody>
${baris("Setoran tunai", formatRupiah(st.setoran))}
${baris("Aset kontribusi investor", formatRupiah(st.asetKontribusi))}
${baris("Total modal diakui untuk porsi", formatRupiah(st.modalDiakui))}
${baris("Modal sudah diterima", formatRupiah(st.bayarModal))}
${baris("Estimasi sisa modal porsi Anda", formatRupiah(st.sisaModalProyek))}
${baris("Progres modal (estimasi)", `${st.progresModalPct}%`)}
${baris("Hak laba investor", formatRupiah(st.hakLaba))}
${baris("Bagian laba sudah dibayar", formatRupiah(st.bayarLaba))}
${baris("Sisa hak laba belum dibayar", formatRupiah(st.sisaKewajibanLaba))}
</tbody></table>
<h2>Uang Masuk — Setoran Modal</h2>
<table><thead><tr><th>Tanggal</th><th>Keterangan</th><th>Jumlah</th></tr></thead><tbody>${setor || "<tr><td colspan='3'>Belum ada</td></tr>"}</tbody></table>
<h2>Uang Keluar — Pembayaran ke Investor</h2>
<table><thead><tr><th>Tanggal</th><th>Jenis</th><th>Sumber akun</th><th>Jumlah</th><th>Kuitansi</th></tr></thead><tbody>${bayar || "<tr><td colspan='5'>Belum ada</td></tr>"}</tbody></table>`;
    cetakHtml(`Laporan Investor ${st.inv.nama}`, isi);
  }

  function cetakLaporanPengelola() {
    const rows = stats
      .map(
        (st) =>
          `<tr><td>${st.inv.nama}</td><td style="text-align:right">${formatPersenBps(st.porsiBps)}</td><td style="text-align:right">${formatRupiah(st.setoran)}</td><td style="text-align:right">${formatRupiah(st.asetKontribusi)}</td><td style="text-align:right">${formatRupiah(st.bayarModal)}</td><td style="text-align:right">${formatRupiah(st.sisaModalProyek)}</td><td style="text-align:right">${formatRupiah(st.bayarLaba)}</td><td>${st.statusLabel}</td></tr>`,
      )
      .join("");
    const pembayaranPihak = riwayatPihakBayar.map((r) => {
      const nama = r.pihak === "pengelola" ? "Pengelola 60%" : "Aset Pengelola (kelompok 40%)";
      const sumber = r.sumber === "cadangan" ? "Dana pemeliharaan" : `${akunList.find((a) => a.id === r.akun_id)?.nama ?? "Akun"} (${r.metode})`;
      return `<tr><td>${r.tanggal}</td><td>${nama} · ${LABEL_JENIS_BAYAR[r.jenis] ?? r.jenis}</td><td>${sumber}</td><td style="text-align:right">${formatRupiah(Number(r.jumlah))}</td></tr>`;
    }).join("");
    const pembayaranInvestor = riwayatBayar.map((r) => {
      const nama = Array.isArray(r.investor) ? r.investor[0]?.nama : r.investor?.nama;
      const sumber = r.sumber === "cadangan" ? `Dana pemeliharaan · ${akunList.find((a) => a.id === r.akun_id)?.nama ?? "Akun"}` : `${akunList.find((a) => a.id === r.akun_id)?.nama ?? "Akun"} · ${r.metode}`;
      const kuitansi = kuitansiBayar[r.id];
      return `<tr><td>${r.tanggal}</td><td>${nama ?? "Investor"} · ${LABEL_JENIS_BAYAR[r.jenis] ?? r.jenis}</td><td>${sumber}</td><td style="text-align:right">${formatRupiah(Number(r.jumlah))}</td><td>${kuitansi?.ttd_at ? "Ditandatangani" : kuitansi ? "Terbit" : "-"}</td></tr>`;
    }).join("");
    const isi = `
<table><tbody>
${(function () {
  const b = (t: string, v: string) => `<tr><td style="padding:5px 8px;border-bottom:1px solid ${warna.abu_DDDDDD}">${t}</td><td style="padding:5px 8px;border-bottom:1px solid ${warna.abu_DDDDDD};text-align:right"><b>${v}</b></td></tr>`;
  return (
    b("Total kas semua akun", formatRupiah(totalKas)) +
    b("Saldo cadangan", formatRupiah(saldoCadangan)) +
    b("Sisa modal proyek", formatRupiah(sisaModalProyek)) +
    b("Laba akumulasi periode", formatRupiah(totalLabaPeriode)) +
    (ringkasanPenutupan
      ? b("Laba bersih akhir siklus", formatRupiah(ringkasanPenutupan.labaBersih)) +
        b("Hak kelompok pemilik modal (40%)", formatRupiah(ringkasanPenutupan.hakInvestorTotal)) +
        b("Hak pengelola (60%)", formatRupiah(ringkasanPenutupan.hakPengelolaTotal))
      : "")
  );
})()}
</tbody></table>
<h2>Posisi per Investor</h2>
<table><thead><tr><th>Investor</th><th>Porsi</th><th>Setoran tunai</th><th>Aset kontribusi</th><th>Modal diterima</th><th>Sisa modal (est.)</th><th>Laba dibayar</th><th>Status</th></tr></thead><tbody>${rows || "<tr><td colspan='8'>Belum ada investor</td></tr>"}</tbody></table>
<h2>Pembayaran Pengelola dan Aset Pengelola</h2>
<table><thead><tr><th>Tanggal</th><th>Penerima/jenis</th><th>Sumber</th><th>Jumlah</th></tr></thead><tbody>${pembayaranPihak || "<tr><td colspan='4'>Belum ada pembayaran pengelola</td></tr>"}</tbody></table>
<h2>Riwayat Pembayaran Investor</h2>
<table><thead><tr><th>Tanggal</th><th>Penerima/jenis</th><th>Sumber</th><th>Jumlah</th><th>Kuitansi</th></tr></thead><tbody>${pembayaranInvestor || "<tr><td colspan='5'>Belum ada pembayaran investor</td></tr>"}</tbody></table>`;
    cetakHtml(`Laporan Kinerja & Bagi Hasil — ${siklus?.nama ?? ""}`, isi);
  }

  function cetakKuitansiPengelola(r: any) {
    const pihak = r.pihak === "pengelola" ? "Pengelola (bagian laba 60%)" : "Pengelola (pengembalian/bagian aset kelompok 40%)";
    const akun = akunList.find((a) => a.id === r.akun_id)?.nama ?? "-";
    const periode = hakPihakPeriode.find((p) => p.periodeId === r.periode_id)?.periodeNomor;
    const isi = `<table><tbody>
      <tr><td>Penerima</td><td>${pihak}</td></tr>
      <tr><td>Jenis</td><td>${LABEL_JENIS_BAYAR[r.jenis] ?? r.jenis}</td></tr>
      <tr><td>Tanggal</td><td>${r.tanggal}</td></tr>
      <tr><td>Referensi periode</td><td>${periode ? `Periode #${periode}` : "Penutupan siklus"}</td></tr>
      <tr><td>Sumber dana</td><td>${r.sumber === "cadangan" ? "Dana pemeliharaan" : `${akun} · ${r.metode}`}</td></tr>
      <tr><td>Jumlah</td><td><b>${formatRupiah(Number(r.jumlah))}</b></td></tr>
      <tr><td>ID transaksi</td><td>${r.id}</td></tr>
    </tbody></table><p>Catatan: pembayaran adalah pelaksanaan hak yang sudah direkap, bukan hak baru.</p>`;
    cetakHtml(`Kuitansi Pembayaran ${pihak}`, isi);
  }

  async function simpanBayar() {
    if (!siklus || (!bayarInv && !pihakBayarTarget)) return;
    const inv = bayarInv;
    const target = pihakBayarTarget;
    const jumlah = Number(bayarJumlahStr.replace(/\D/g, "") || "0");
    const sisa = inv
      ? (bayarJenis === "modal" ? inv.sisaKewajiban : inv.sisaKewajibanLaba)
      : target?.sisa ?? 0;
    if (jumlah <= 0) {
      Alert.alert("Validasi", "Jumlah pembayaran harus lebih dari 0.");
      return;
    }
    if (jumlah > sisa) {
      Alert.alert("Validasi", `Melebihi sisa kewajiban (${formatRupiah(sisa)}).`);
      return;
    }
    const bagian = bagianBayar.length ? angkaBagian(bagianBayar).map(b => ({ ...b, sumber: b.sumber ?? "kas" }))
      : [{ jumlah, metode: bayarMetode, akunId: bayarAkunId, sumber: bayarSumber }];
    if (bagian.reduce((a,b) => a+b.jumlah,0) !== jumlah || bagian.some(b => b.jumlah <= 0 || !akunList.some(a => a.id === b.akunId && a.aktif))) {
      Alert.alert("Validasi", "Jumlah bagian harus sama dengan pembayaran dan setiap akun wajib dipilih.");
      return;
    }
    if (!bagianBayar.length && !bayarAkunId) {
      Alert.alert("Validasi", "Pilih akun sumber dana terlebih dahulu.");
      return;
    }
    const bagianCadangan = bagian.filter((b) => b.sumber === "cadangan");
    if (bagianCadangan.reduce((a, b) => a + b.jumlah, 0) > saldoCadangan) {
      Alert.alert("Validasi", `Saldo cadangan tidak cukup (${formatRupiah(saldoCadangan)}).`);
      return;
    }
    if (bagianCadangan.length) {
      try {
        const { ringkasan } = await muatLokasiCadangan(siklus.id);
        for (const part of bagianCadangan) {
          if (!part.akunId || !ringkasan.lengkap || (ringkasan.perAkun[part.akunId] ?? 0) < part.jumlah
            || (akunList.find((a) => a.id === part.akunId)?.saldo ?? 0) < part.jumlah) {
            Alert.alert("Periksa cadangan", "Lengkapi lokasi cadangan dan pilih akun dengan saldo cadangan yang cukup.");
            return;
          }
        }
      } catch (e) {
        Alert.alert("Gagal memeriksa lokasi", getErrMsg(e, "Muat ulang lokasi cadangan."));
        return;
      }
    }

    const invNama = inv?.inv.nama ?? target?.nama ?? "Penerima";
    const labelJenis = LABEL_JENIS_BAYAR[target?.jenis ?? bayarJenis];
    const ringkasSumber = bagian.map((b) =>
      `${formatRupiah(b.jumlah)} · ${b.sumber === "cadangan" ? "cadangan" : `${akunList.find((a) => a.id === b.akunId)?.nama ?? "akun"} (${b.metode})`}`,
    ).join("\n");
    konfirmasiSimpan(
      target ? "Catat Pembayaran Pengelola" : "Catat Pembayaran Investor",
      `${invNama}\n• ${labelJenis}: ${formatRupiah(jumlah)}\n` +
        `Sumber:\n${ringkasSumber}\n` +
        (target ? "Bukti pembayaran akan tersimpan pada laporan pengelola." : "Kuitansi investor akan terbit otomatis."),
      async () => {
        setSaving(true);
        try {
          const penggunaId = await getPenggunaId();
          const tgl = todayIso();
          const bagianDb = bagian.map(b => ({ jumlah: b.jumlah, sumber: b.sumber, akun_id: b.akunId,
            metode: b.sumber === "cadangan" ? "cadangan" : b.metode }));
          let kuitansiId: string | null = null;
          if (target) {
            const { error } = await supabase.rpc("bayar_pihak_pengelola_terpadu", {
              p_siklus: siklus.id, p_pihak: target.pihak, p_jenis: target.jenis,
              p_tanggal: tgl, p_bagian: bagianDb, p_periode: target.periodeId,
              p_penutupan: null, p_pengguna: penggunaId,
            });
            if (error) throw error;
          } else if (inv) {
            const { data: id, error } = await supabase.rpc("bayar_investor_terpadu", {
              p_siklus: siklus.id, p_investor: inv.inv.id, p_jenis: bayarJenis,
              p_tanggal: tgl, p_pengguna: penggunaId, p_bagian: bagianDb,
            });
            if (error) throw error;
            kuitansiId = id as string;
          }
          setShowBayar(false);
          setPihakBayarTarget(null);
          if (kuitansiId) Alert.alert("Pembayaran Tercatat", "Kuitansi investor terbit otomatis dan dapat ditandatangani melalui tautan laporan.", [
            { text: "Nanti", style: "cancel" },
            { text: "TTD sebagai Pengelola", onPress: () => void ttdPengelolaKuitansi(kuitansiId!) },
          ]);
          else Alert.alert("Pembayaran Tercatat", "Mutasi akun dan bukti pembayaran pengelola sudah tersimpan.");
          await muatData();
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal mencatat pembayaran."));
        } finally {
          setSaving(false);
        }
      },
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={warna.primary} />
        <Text style={styles.muted}>Memuat data kinerja...</Text>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Kinerja & Bagi Hasil</Text>
        <Text style={styles.headerSub}>{siklus?.nama ?? "-"}</Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {/* Identitas pengelola untuk TTD kuitansi */}
      {penggunaId ? (
        <View style={styles.card}>
          <Text style={styles.label}>Nama Pengelola (untuk TTD Kuitansi)</Text>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={pengelolaNama}
              onChangeText={setPengelolaNama}
              placeholder="Nama yang tercetak di tanda tangan"
            />
            <TouchableOpacity style={styles.bayarBtn} onPress={simpanNamaPengelola}>
              <Text style={styles.bayarBtnText}>Simpan</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Ringkasan uang */}
      <View style={styles.card}>
        <Text style={styles.label}>Ringkasan Uang</Text>
        <Text style={styles.muted}>💵 Total kas semua akun: {formatRupiah(totalKas)}</Text>
        <Text style={styles.muted}>🏦 Saldo cadangan: {formatRupiah(saldoCadangan)}</Text>
        <Text style={styles.muted}>🔄 Sisa modal proyek: {formatRupiah(sisaModalProyek)}</Text>
        <Text style={styles.muted}>📈 Laba akumulasi periode: {formatRupiah(totalLabaPeriode)}</Text>
        {estimasiPengelola !== null ? (
          <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua }]}>
            Bagian pengelola jika laba dibagi sekarang (60%): {formatRupiah(estimasiPengelola)}
            {sisaModalProyek > 0 ? " — estimasi, laba baru sah setelah modal kembali penuh" : ""}
          </Text>
        ) : (
          <Text style={[styles.muted, { fontWeight: "700", color: warna.hijauTua }]}>
            ✅ Siklus ditutup — lihat angka final di Penutupan & Bayar.
          </Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Hak dan pembayaran pengelola</Text>
        <Text style={styles.muted}>
          Pengelola 60% dicatat sebagai laba. Aset non-tunai pengelola dicatat terpisah dalam kelompok pemilik modal 40%.
          Hak bukan bukti uang sudah dibayar.
        </Text>
        {hakPihakPeriode.length === 0 ? <Text style={styles.muted}>Belum ada hak periode yang menunggu atau tercatat.</Text> : null}
        {hakPihakPeriode.map((r) => (
          <View key={`${r.periodeId}-${r.pihak}-${r.jenis}`} style={styles.rowItem}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.muted, { fontWeight: "700" }]}>{r.nama} · Periode #{r.periodeNomor} · {LABEL_JENIS_BAYAR[r.jenis]}</Text>
              <Text style={styles.muted}>Hak {formatRupiah(r.hak)} · dibayar {formatRupiah(r.terbayar)} · sisa {formatRupiah(r.sisa)}</Text>
            </View>
            {r.sisa > 0 ? <TouchableOpacity style={styles.bayarBtn} onPress={() => bukaBayarPihak(r)}>
              <Text style={styles.bayarBtnText}>Bayar</Text>
            </TouchableOpacity> : null}
          </View>
        ))}
        {riwayatPihakBayar.map((r) => (
          <View key={r.id} style={[styles.rowItem, { alignItems: "center" }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.muted}>{r.tanggal} · {r.pihak === "pengelola" ? "Pengelola 60%" : "Aset Pengelola 40%"} · {LABEL_JENIS_BAYAR[r.jenis]}</Text>
              <Text style={styles.muted}>{r.sumber === "cadangan" ? "Dana pemeliharaan" : `${akunList.find((a) => a.id === r.akun_id)?.nama ?? "Akun"} · ${r.metode}`} · {formatRupiah(Number(r.jumlah))}</Text>
            </View>
            <TouchableOpacity style={styles.chip} onPress={() => cetakKuitansiPengelola(r)}>
              <Text style={styles.chipText}>Kuitansi</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>

      {/* Lampu peringatan */}
      {piutangTerlambat > 0 || utangTua > 0 || saldoCadangan < 500_000 ? (
        <View style={[styles.card, { borderColor: warna.kuning_F9A825 }]}>
          <Text style={styles.label}>⚠️ Perlu perhatian</Text>
          {piutangTerlambat > 0 ? <Text style={styles.muted}>• {piutangTerlambat} piutang lewat jatuh tempo</Text> : null}
          {utangTua > 0 ? <Text style={styles.muted}>• {utangTua} hutang belum dilunasi &gt;30 hari</Text> : null}
          {saldoCadangan < 500_000 ? <Text style={styles.muted}>• Cadangan menipis ({formatRupiah(saldoCadangan)})</Text> : null}
        </View>
      ) : null}

      {/* Kewajiban per investor */}
      <View style={styles.card}>
        <Text style={styles.label}>Kewajiban per Investor ({stats.length})</Text>
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Modal kembali dibagi pro-rata kontribusi yang diakui (tunai + aset pihak tersebut). Laba 40% kelompok pemilik modal / 60% pengelola, hanya setelah modal kembali penuh (MoU).
        </Text>
        {stats.length === 0 ? (
          <Text style={styles.muted}>Belum ada investor.</Text>
        ) : (
          stats.map((st) => (
            <View key={st.inv.id} style={styles.invBox}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={styles.invNama}>{st.inv.nama}</Text>
                <Text style={styles.statusChip}>{st.statusLabel} · {formatPersenBps(st.porsiBps)}</Text>
              </View>
              <Text style={styles.muted}>Tunai {formatRupiah(st.setoran)} · aset kontribusi {formatRupiah(st.asetKontribusi)} · modal diakui {formatRupiah(st.modalDiakui)}{st.sementara ? " (porsi sementara)" : ""}</Text>
              <Text style={styles.muted}>
                Modal: terima {formatRupiah(st.bayarModal)} · sisa ±{formatRupiah(st.sisaModalProyek)} · progres {st.progresModalPct}%
              </Text>
              <Text style={[styles.muted, { fontWeight: "600" }]}>
                Estimasi total hak modal Anda: {formatRupiah(st.bayarModal + st.sisaModalProyek)}
              </Text>
              {st.hakLaba > 0 || st.bayarLaba > 0 ? (
                <Text style={styles.muted}>
                  Laba: hak {formatRupiah(st.hakLaba)} · dibayar {formatRupiah(st.bayarLaba)} · sisa {formatRupiah(st.sisaKewajibanLaba)}
                </Text>
              ) : null}
              {penutupanAda && st.porsiFinal ? (
                <Text style={styles.muted}>
                  Penutupan: hak akhir {formatRupiah(Number(st.porsiFinal.hak_modal) + Number(st.porsiFinal.hak_laba))} ·
                  sisa {formatRupiah(
                    Math.max(
                      0,
                      Number(st.porsiFinal.hak_modal) + Number(st.porsiFinal.hak_laba) -
                        Number(st.porsiFinal.modal_kembali) - Number(st.porsiFinal.bagian_laba) -
                        Number(st.porsiFinal.modal_terbayar) - Number(st.porsiFinal.laba_terbayar),
                    ),
                  )}
                </Text>
              ) : null}
              {!penutupanAda && (st.sisaKewajiban > 0 || st.sisaKewajibanLaba > 0) ? (
                <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                  {st.sisaKewajiban > 0 ? (
                    <TouchableOpacity style={styles.bayarBtn} onPress={() => bukaBayar(st, "modal")}>
                      <Text style={styles.bayarBtnText}>Bayar Modal</Text>
                    </TouchableOpacity>
                  ) : null}
                  {st.sisaKewajibanLaba > 0 ? (
                    <TouchableOpacity style={[styles.bayarBtn, { backgroundColor: warna.biru }]} onPress={() => bukaBayar(st, "laba")}>
                      <Text style={styles.bayarBtnText}>Bayar Laba</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
              <TouchableOpacity onPress={() => cetakLaporanInvestor(st)} style={{ alignSelf: "flex-start", marginTop: 4 }}>
                <Text style={{ color: warna.biru, fontWeight: "600", fontSize: 12 }}>🖨 Cetak Laporan Investor Ini</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      {/* Arus uang terkait investor: setoran masuk + pembayaran keluar */}
      <View style={styles.card}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={styles.label}>Arus Uang Investor (maks 30 terakhir)</Text>
          <TouchableOpacity onPress={cetakLaporanPengelola}>
            <Text style={{ color: warna.biru, fontWeight: "600", fontSize: 12 }}>🖨 Laporan Keseluruhan</Text>
          </TouchableOpacity>
        </View>
        {(() => {
          const namaInv = new Map(stats.map((s) => [s.inv.id, s.inv.nama]));
          const arus = [
            ...riwayatSetor.map((s) => ({
              tanggal: String(s.tanggal ?? ""),
              teks: `⬇ Setoran ${namaInv.get(s.investor_id) ?? "-"} (tahap ${s.tahap ?? "-"}${s.cara_bayar === "transfer" ? ", transfer" : ""})`,
              jumlah: Number(s.jumlah ?? 0),
            })),
            ...riwayatBayar.map((r) => ({
              id: r.id as string,
              tanggal: String(r.tanggal ?? ""),
              teks: `⬆ Bayar ${namaInv.get(r.investor_id) ?? "-"} — ${LABEL_JENIS_BAYAR[r.jenis] ?? r.jenis}${r.sumber === "cadangan" ? " (cadangan)" : ""}`,
              jumlah: -Number(r.jumlah ?? 0),
            })),
          ]
            .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
            .slice(0, 30);
          if (arus.length === 0) return <Text style={styles.muted}>Belum ada arus investor.</Text>;
          return arus.map((a: any, i: number) => {
            const k = a.id ? kuitansiBayar[a.id] : null;
            return (
              <View key={i} style={styles.rowItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.muted}>{a.tanggal} · {a.teks}</Text>
                  {k ? (
                    <Text style={[styles.muted, { fontSize: 11, marginTop: 2 }]}>
                      Kuitansi: investor {k.ttd_at ? `✓ ${k.ttd_oleh ?? ""}` : "belum TTD"} · pengelola{" "}
                      {k.ttd_pengelola_at ? `✓ ${k.ttd_pengelola_oleh ?? ""}` : "belum TTD"}
                    </Text>
                  ) : null}
                  {k && !k.ttd_pengelola_at ? (
                    <TouchableOpacity onPress={() => void ttdPengelolaKuitansi(a.id)} style={{ alignSelf: "flex-start", marginTop: 2 }}>
                      <Text style={{ color: warna.hijauTua, fontWeight: "700", fontSize: 11 }}>✍️ TTD sebagai Pengelola</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                <Text style={[styles.muted, { fontWeight: "700", color: a.jumlah >= 0 ? warna.hijauTua : warna.merah }]}>
                  {a.jumlah >= 0 ? "+" : "-"}{formatRupiah(Math.abs(a.jumlah))}
                </Text>
              </View>
            );
          });
        })()}
      </View>

      {/* Modal bayar */}
      <Modal visible={showBayar} transparent animationType="fade" onRequestClose={() => setShowBayar(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.label}>Catat Pembayaran — {bayarInv?.inv.nama ?? pihakBayarTarget?.nama}</Text>
            <Text style={styles.muted}>{LABEL_JENIS_BAYAR[bayarJenis]}</Text>

            {!pihakBayarTarget ? <>
            <Text style={styles.fieldLabel}>Jenis pembayaran</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(["modal", "laba"] as const).map((j) => {
                const sisa = j === "modal" ? bayarInv?.sisaKewajiban ?? 0 : bayarInv?.sisaKewajibanLaba ?? 0;
                return (
                  <TouchableOpacity
                    key={j}
                    style={[styles.chip, bayarJenis === j && styles.chipActive, sisa <= 0 && { backgroundColor: warna.abu_F5F5F5, borderColor: warna.abu_DDDDDD }]}
                    disabled={sisa <= 0}
                    onPress={() => {
                      setBayarJenis(j);
                      setBayarJumlahStr(sisa > 0 ? formatInputRibuan(String(sisa)) : "");
                    }}
                  >
                    <Text style={[styles.chipText, bayarJenis === j && styles.chipTextActive, sisa <= 0 && { color: warna.nonaktif }]}>{LABEL_JENIS_BAYAR[j]}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            </> : <Text style={styles.fieldLabel}>Periode #{pihakBayarTarget.periodeNomor} · {pihakBayarTarget.jenis === "modal" ? "pengembalian modal aset" : "bagi hasil"}</Text>}

            <Text style={styles.fieldLabel}>Jumlah (Rp)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={bayarJumlahStr}
              onChangeText={(t) => setBayarJumlahStr(formatInputRibuan(t.replace(/\D/g, "")))}
              placeholder="0"
            />

            <TouchableOpacity style={styles.chip} onPress={() => {
              setBayarSumber("kas");
              setBagianBayar(v => v.length ? [] : [bagianBaru(Number(bayarJumlahStr.replace(/\D/g, "") || "0")), bagianBaru()]);
            }}><Text style={styles.chipText}>{bagianBayar.length ? "Gunakan satu akun" : "Bagi pembayaran ke beberapa akun"}</Text></TouchableOpacity>
            {bagianBayar.length ? <BagianAkun value={bagianBayar} onChange={setBagianBayar} akun={akunList} izinkanCadangan siklusId={siklusId}
              total={Number(bayarJumlahStr.replace(/\D/g, "") || "0")} /> : <>
            {siklusId ? <RincianSaldoSiklus siklusId={siklusId} akunList={akunList} /> : null}
            <Text style={styles.fieldLabel}>Sumber dana</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(["kas", "cadangan"] as const).map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.chip, bayarSumber === s && styles.chipActive]}
                  onPress={() => { setBayarSumber(s); setBayarAkunId(null); }}
                >
                  <Text style={[styles.chipText, bayarSumber === s && styles.chipTextActive]}>
                    {s === "kas" ? "Kas / Rekening" : `Cadangan (${formatRupiah(saldoCadangan)})`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {bayarSumber === "cadangan" ? <>
              <Text style={styles.fieldLabel}>Akun tempat cadangan disimpan</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {akunList.filter((a) => a.aktif).map((a) => <TouchableOpacity key={a.id}
                  style={[styles.chip, bayarAkunId === a.id && styles.chipActive]}
                  onPress={() => setBayarAkunId(a.id)}>
                  <Text style={[styles.chipText, bayarAkunId === a.id && styles.chipTextActive]}>{a.nama}</Text>
                </TouchableOpacity>)}
              </View>
              <Text style={styles.fieldLabel}>Lokasi harus sudah tercatat di Periode → Lokasi dana cadangan.</Text>
            </> : null}
            {bayarSumber === "kas" ? (
              <>
                <Text style={styles.fieldLabel}>Akun</Text>
                <Text style={styles.fieldLabel}>Pilih rekening yang sesuai metode. Jika ada beberapa kas tunai, pilih kas milik orang yang benar-benar membayar.</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {akunList.filter((a) => a.aktif !== false && (bayarMetode === "tunai" ? a.jenis === "kas" : a.jenis !== "kas")).map((a) => (
                    <TouchableOpacity
                      key={a.id}
                      style={[styles.chip, bayarAkunId === a.id && styles.chipActive]}
                      onPress={() => setBayarAkunId(a.id)}
                    >
                      <Text style={[styles.chipText, bayarAkunId === a.id && styles.chipTextActive]}>
                        {a.nama} ({formatRupiah(Number(a.saldo))})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.fieldLabel}>Metode</Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {(["tunai", "transfer"] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.chip, bayarMetode === m && styles.chipActive]}
                      onPress={() => {
                        setBayarMetode(m);
                        const cocok = akunList.filter((a) => a.aktif !== false && (m === "tunai" ? a.jenis === "kas" : a.jenis !== "kas"));
                        setBayarAkunId(cocok.length === 1 ? cocok[0].id : null);
                      }}
                    >
                      <Text style={[styles.chipText, bayarMetode === m && styles.chipTextActive]}>
                        {m === "tunai" ? "Tunai" : "Transfer"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : null}

            </>}
            <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
              <TouchableOpacity style={[styles.bayarBtn, { flex: 1, backgroundColor: warna.teksPudar2 }]} onPress={() => setShowBayar(false)}>
                <Text style={styles.bayarBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.bayarBtn, { flex: 1 }, saving && { backgroundColor: warna.nonaktif }]} disabled={saving} onPress={simpanBayar}>
                <Text style={styles.bayarBtnText}>{saving ? "Menyimpan..." : pihakBayarTarget ? "Simpan Pembayaran" : "Simpan & Terbitkan Kuitansi"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { flex: 1, backgroundColor: warna.latar },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 8 },
  backBtn: { paddingHorizontal: 16, paddingVertical: 10 },
  backBtnText: { color: warna.biru, fontWeight: "600" },
  header: { backgroundColor: warna.hijauTua, padding: 16 },
  headerTitle: { color: warna.putih, fontSize: 18, fontWeight: "700" },
  headerSub: { color: warna.hijauMuda, fontSize: 13, marginTop: 2 },
  card: {
    backgroundColor: warna.putih,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: warna.garis,
    gap: 4,
  },
  label: { fontSize: 14, color: warna.teksPudar, fontWeight: "700" },
  muted: { fontSize: 13, color: warna.teksLembut },
  error: { color: warna.merah, marginHorizontal: 16, marginTop: 8 },
  invBox: {
    borderTopWidth: 1,
    borderTopColor: warna.abuMuda,
    paddingTop: 8,
    marginTop: 8,
    gap: 2,
  },
  invNama: { fontSize: 14, fontWeight: "700", color: warna.teks, flex: 1 },
  statusChip: { fontSize: 11, fontWeight: "700", color: warna.hijauTua, backgroundColor: warna.hijauPucat, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  bayarBtn: { backgroundColor: warna.hijauTua, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, alignItems: "center" },
  bayarBtnText: { color: warna.putih, fontWeight: "700", fontSize: 12 },
  rowItem: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  fieldLabel: { fontSize: 12, color: warna.teksPudar, fontWeight: "600", marginTop: 10, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: warna.abu_BDBDBD, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15, backgroundColor: warna.putih },
  chip: { borderWidth: 1, borderColor: warna.abu_BDBDBD, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: warna.putih },
  chipActive: { borderColor: warna.hijauTua, backgroundColor: warna.hijauPucat },
  chipText: { fontSize: 12, color: warna.teksLembut, fontWeight: "600" },
  chipTextActive: { color: warna.hijauTua },
  modalBg: { flex: 1, backgroundColor: warna.latarModal, justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: warna.putih, borderRadius: 14, padding: 18, maxHeight: "85%" },
});
