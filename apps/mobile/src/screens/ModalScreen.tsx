import React, { useCallback, useEffect, useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  cekStatusDana,
  hitungKebutuhanTunai,
  hitungPorsiPihak,
  validasiSetoran,
} from "@cabai/core";
import { fetchAkunDana, type AkunDana } from "../lib/akun";
import { formatInputRibuan, formatPersenBps, formatRupiah } from "../lib/format";
import { formatTanggalNota } from "../lib/tanggalNota";
import { cetakBeritaAcaraPorsi, cetakKuitansiSetoran } from "../lib/cetak";
import { supabase } from "../lib/supabase";
import { fetchSiklusAktif } from "../lib/siklusAktif";
import { hitungProyeksiBerjalan, type ProyeksiBerjalan } from "../lib/proyeksi";
import { waLink, getPenggunaId, getPenggunaNama } from "../lib/utils";
import { useModalTtd } from "../components/TtdMultiModal";
import BagianAkun, { angkaBagian, bagianBaru, type BagianAkunInput } from "../components/BagianAkun";
import RincianSaldoSiklus from "../components/RincianSaldoSiklus";
import KontribusiNonTunai from "../components/KontribusiNonTunai";
import { konfirmasiSimpan } from "../lib/konfirmasi";
import { salinTautan } from "../lib/salinTautan";

interface SiklusRow {
  id: string;
  nama: string;
  tanggal_mulai: string;
  kebutuhan_modal: number;
  aset_nilai: number;
  batas_status_dana: string;
  persen_minimum_dana: number;
  varietas: string | null;
  target_kg: number | null;
  target_omzet: number | null;
  fase: string | null;
}

interface InvestorRow {
  id: string;
  nama: string;
  status: string;
  catatan: string | null;
  no_hp: string | null;
  token_read_hash: string | null;
  token_dicabut_at: string | null;
}

interface SetoranRow {
  id: string;
  investor_id: string;
  tahap: number;
  tanggal: string;
  jumlah: number;
  cara_bayar: "tunai" | "transfer";
  bukti_ref: string | null;
}

interface SaldoAkunSiklus {
  saldoFisik: number;
  saldoSiklus: number;
  cadangan: number;
  tersedia: number;
}

function makeUuid(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getErrMsg(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message) return e.message;
  if (typeof e === "object" && e !== null && "message" in e && typeof (e as { message: unknown }).message === "string") {
    const obj = e as { message: string; details?: string; code?: string };
    return [obj.code, obj.message, obj.details].filter(Boolean).join(" — ");
  }
  return fallback;
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export default function ModalScreen({
  siklusId,
  onSiklusDibuat,
  onKelolaAkunDana,
}: {
  siklusId?: string | null;
  onSiklusDibuat?: (id: string) => Promise<void> | void;
  onKelolaAkunDana?: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [siklus, setSiklus] = useState<SiklusRow | null>(null);
  const [investors, setInvestors] = useState<InvestorRow[]>([]);
  const [setoran, setSetoran] = useState<SetoranRow[]>([]);
  const [asetPerInvestor, setAsetPerInvestor] = useState<Record<string, number>>({});
  const [pembayaranInvestor, setPembayaranInvestor] = useState<
    { investor_id: string; jenis: string; jumlah: number }[]
  >([]);
  const [estimasiProyeksi, setEstimasiProyeksi] = useState<
    (ProyeksiBerjalan & { roiPersen: number }) | null
  >(null);

  // Form buat siklus baru (fleksibel untuk lahan/siklus mana pun)
  const [showSiklusModal, setShowSiklusModal] = useState(false);
  const [editingSiklus, setEditingSiklus] = useState(false);
  const [siklusNamaBaru, setSiklusNamaBaru] = useState("");
  const [siklusTanggalMulai, setSiklusTanggalMulai] = useState(todayIso());
  const [siklusModalStr, setSiklusModalStr] = useState("12.559.000");
  const [siklusAsetStr, setSiklusAsetStr] = useState("0");
  const [siklusVarietas, setSiklusVarietas] = useState("");
  const [siklusTargetKgStr, setSiklusTargetKgStr] = useState("");
  const [siklusTargetOmzetStr, setSiklusTargetOmzetStr] = useState("");
  const [siklusFase, setSiklusFase] = useState<string>("");
  const [siklusError, setSiklusError] = useState<string | null>(null);

  // Form tambah investor
  const [showInvestorModal, setShowInvestorModal] = useState(false);
  const [namaInvestor, setNamaInvestor] = useState("");
  const [catatanInvestor, setCatatanInvestor] = useState("");
  const [hpInvestor, setHpInvestor] = useState("");
  const [savingInvestor, setSavingInvestor] = useState(false);

  // Modal detail investor
  const [detailInvestor, setDetailInvestor] = useState<InvestorRow | null>(null);
  const [kirimUpdateLoading, setKirimUpdateLoading] = useState(false);
  const [editingInvestor, setEditingInvestor] = useState<InvestorRow | null>(null);
  const [tautanBaru, setTautanBaru] = useState<string | null>(null);

  // Form catat setoran
  const [showSetoranModal, setShowSetoranModal] = useState(false);
  const [selectedInvestorId, setSelectedInvestorId] = useState<string>("");
  const [tahap, setTahap] = useState<1 | 2 | 3>(1);
  const [tanggalSetor, setTanggalSetor] = useState(todayIso());
  const [jumlahStr, setJumlahStr] = useState("");
  const [caraBayar, setCaraBayar] = useState<"tunai" | "transfer">("transfer");
  const [buktiRef, setBuktiRef] = useState("");
  const [akunId, setAkunId] = useState<string | null>(null);
  const [bagianSetoran, setBagianSetoran] = useState<BagianAkunInput[]>([]);
  const [akunList, setAkunList] = useState<AkunDana[]>([]);
  const [saldoAkunSetoran, setSaldoAkunSetoran] = useState<Record<string, SaldoAkunSiklus>>({});
  const [akunSetoranError, setAkunSetoranError] = useState<string | null>(null);
  const [savingSetoran, setSavingSetoran] = useState(false);
  const akunKasAktif = akunList.filter((a) => a.aktif && a.jenis === "kas");
  const akunNonKasAktif = akunList.filter((a) => a.aktif && a.jenis !== "kas");

  // Blok TTD bersama untuk semua dokumen cetak
  const { mintaTtd, modalTtd } = useModalTtd();
  const [pengelolaNama, setPengelolaNama] = useState("");
  useEffect(() => {
    void getPenggunaNama().then((n) => {
      if (n) setPengelolaNama(n);
    });
  }, []);

  const muatData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let aktif: SiklusRow | null = null;
      if (siklusId) {
        const { data: siklusList, error: errSiklus } = await supabase
          .from("siklus")
          .select("id, nama, tanggal_mulai, kebutuhan_modal, aset_nilai, batas_status_dana, persen_minimum_dana, varietas, target_kg, target_omzet, fase")
          .eq("id", siklusId)
          .is("ditutup_at", null)
          .limit(1);
        if (errSiklus) {
          console.error("Error fetch siklus by ID:", errSiklus);
        }
        aktif = siklusList?.[0] ?? null;
      }

      // Fallback ke fetchSiklusAktif jika siklusId tidak valid atau tidak ada
      if (!aktif) {
        aktif = await fetchSiklusAktif<SiklusRow>(
          "id, nama, tanggal_mulai, kebutuhan_modal, aset_nilai, batas_status_dana, persen_minimum_dana, varietas, target_kg, target_omzet, fase",
        );
      }
      setSiklus(aktif);

      setAkunSetoranError(null);
      setSaldoAkunSetoran({});
      try {
        const akunAktif = await fetchAkunDana(true);
        setAkunList(akunAktif);
        if (akunAktif.length > 0) {
          const [fisik, perSiklus] = await Promise.all([
            supabase.from("saldo_akun_siklus")
              .select("akun_id,saldo_fisik")
              .in("akun_id", akunAktif.map((a) => a.id)),
            aktif
              ? supabase.from("saldo_dana_siklus")
                  .select("akun_id,saldo,cadangan,tersedia")
                  .eq("siklus_id", aktif.id)
              : Promise.resolve({ data: [], error: null }),
          ]);
          if (fisik.error) throw fisik.error;
          if (perSiklus.error) throw perSiklus.error;
          const fisikById = new Map((fisik.data ?? []).map((r) => [r.akun_id, Number(r.saldo_fisik ?? 0)]));
          const siklusById = new Map((perSiklus.data ?? []).map((r) => [r.akun_id, r]));
          setSaldoAkunSetoran(Object.fromEntries(akunAktif.map((a) => {
            const r = siklusById.get(a.id);
            return [a.id, {
              saldoFisik: fisikById.get(a.id) ?? Number(a.saldo_awal ?? 0),
              saldoSiklus: Number(r?.saldo ?? 0),
              cadangan: Number(r?.cadangan ?? 0),
              tersedia: Number(r?.tersedia ?? 0),
            } satisfies SaldoAkunSiklus];
          })));
        }
      } catch (e) {
        setAkunList([]);
        setSaldoAkunSetoran({});
        setAkunSetoranError(getErrMsg(e, "Daftar akun dan saldo belum dapat dimuat."));
      }

      if (!aktif) {
        setInvestors([]);
        setSetoran([]);
        setAsetPerInvestor({});
        setPembayaranInvestor([]);
        return;
      }

      const { data: invList, error: errInv } = await supabase
        .from("investor")
        .select("id, nama, status, catatan, no_hp, token_read_hash, token_dicabut_at")
        .eq("siklus_id", aktif.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: true });

      if (errInv) throw errInv;
      setInvestors(invList ?? []);

      const [{ data: setList, error: errSet }, { data: asetRows, error: errAset }, { data: bayarList, error: errBayar }] = await Promise.all([
        supabase.from("setoran")
          .select("id, investor_id, tahap, tanggal, jumlah, cara_bayar, bukti_ref, investor!inner(siklus_id)")
          .eq("investor.siklus_id", aktif.id).order("tanggal", { ascending: true }),
        supabase.from("kontribusi_non_tunai").select("investor_id,nilai").eq("siklus_id", aktif.id),
        supabase.from("pembayaran_investor").select("investor_id, jenis, jumlah")
          .eq("siklus_id", aktif.id).is("deleted_at", null),
      ]);
      if (errSet) throw errSet;
      if (errAset) throw errAset;
      if (errBayar) throw errBayar;
      setSetoran((setList ?? []) as SetoranRow[]);
      const asetMap: Record<string, number> = {};
      for (const r of asetRows ?? []) if (r.investor_id) {
        asetMap[r.investor_id] = (asetMap[r.investor_id] ?? 0) + Number(r.nilai ?? 0);
      }
      setAsetPerInvestor(asetMap);
      setPembayaranInvestor(bayarList ?? []);

      // Estimasi proyeksi berjalan: omzet − (pengeluaran + upah belum + utang
      // belum + biaya produk terpakai FIFO). Logika sama dengan Laporan → Proyeksi.
      try {
        const p = await hitungProyeksiBerjalan(aktif.id);
        const modalProyek = Number(aktif.kebutuhan_modal ?? 0);
        setEstimasiProyeksi({
          ...p,
          roiPersen: modalProyek > 0 ? Math.round((p.labaEstimasi / modalProyek) * 1000) / 10 : 0,
        });
      } catch {
        setEstimasiProyeksi(null);
      }
    } catch (e) {
      setError(getErrMsg(e, "Gagal memuat data modal."));
    } finally {
      setLoading(false);
    }
  }, [siklusId]);

  useEffect(() => {
    muatData();
  }, [muatData]);

  async function buatSiklusBaru() {
    setSiklusError(null);
    const nama = siklusNamaBaru.trim();
    const tanggalMulai = siklusTanggalMulai.trim() || todayIso();
    const kebutuhanModal = Number(siklusModalStr.replace(/\D/g, "") || "0");
    const asetNilai = editingSiklus ? Number(siklus?.aset_nilai ?? 0) : 0;
    const targetKg = siklusTargetKgStr.trim() ? Number(siklusTargetKgStr.replace(/\D/g, "")) : null;
    const targetOmzet = siklusTargetOmzetStr.trim()
      ? Number(siklusTargetOmzetStr.replace(/\D/g, ""))
      : null;
    if (!nama || kebutuhanModal <= 0) {
      setSiklusError("Nama siklus dan kebutuhan modal wajib diisi.");
      return;
    }
    if (asetNilai > kebutuhanModal) {
      setSiklusError("Kontribusi non-tunai tidak boleh melebihi total kebutuhan modal.");
      return;
    }
    konfirmasiSimpan(
      editingSiklus ? "Simpan Perubahan Siklus" : "Simpan Siklus Baru",
      `Nama: ${nama}\nKebutuhan modal: ${formatRupiah(kebutuhanModal)}\nAset: ${formatRupiah(asetNilai)}\nMulai: ${tanggalMulai}`,
      async () => {
        setLoading(true);
        setError(null);
        try {
      let dibuatSiklusId: string | null = null;
      if (siklus && editingSiklus) {
        const { error: err } = await supabase
          .from("siklus")
          .update({
            nama,
            tanggal_mulai: tanggalMulai,
            kebutuhan_modal: kebutuhanModal,
            varietas: siklusVarietas.trim() || null,
            target_kg: targetKg,
            target_omzet: targetOmzet,
            fase: siklusFase || null,
          })
          .eq("id", siklus.id);
        if (err) throw err;
      } else {
        const { data: baru, error: err } = await supabase.from("siklus").insert({
          nama,
          tanggal_mulai: tanggalMulai,
          kebutuhan_modal: kebutuhanModal,
          aset_nilai: 0,
          varietas: siklusVarietas.trim() || null,
          target_kg: targetKg,
          target_omzet: targetOmzet,
          fase: siklusFase || null,
        }).select("id").single();
        if (err) throw err;
        dibuatSiklusId = baru.id;
      }
          setSiklusNamaBaru("");
          setShowSiklusModal(false);
          await muatData();
          if (dibuatSiklusId) await onSiklusDibuat?.(dibuatSiklusId);
        } catch (e) {
          setSiklusError(getErrMsg(e, "Gagal menyimpan siklus."));
          setLoading(false);
        }
      },
    );
  }

  async function simpanInvestor() {
    if (!siklus) return;
    const nama = namaInvestor.trim();
    if (!nama) {
      Alert.alert("Validasi", "Nama investor wajib diisi.");
      return;
    }

    konfirmasiSimpan(
      editingInvestor ? "Simpan Perubahan Investor" : "Tambah Investor Baru",
      `Nama: ${nama}${hpInvestor.trim() ? `\nNo. HP: ${hpInvestor.trim()}` : ""}${catatanInvestor.trim() ? `\nCatatan: ${catatanInvestor.trim()}` : ""}`,
      async () => {
        setSavingInvestor(true);
        try {
      if (editingInvestor) {
        const { error: err } = await supabase
          .from("investor")
          .update({
            nama,
            catatan: catatanInvestor.trim() || null,
            no_hp: hpInvestor.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingInvestor.id);
        if (err) throw err;
      } else {
        const { error: err } = await supabase.from("investor").insert({
          siklus_id: siklus.id,
          nama,
          catatan: catatanInvestor.trim() || null,
          no_hp: hpInvestor.trim() || null,
        });
        if (err) throw err;
      }
          setNamaInvestor("");
          setCatatanInvestor("");
          setHpInvestor("");
          setEditingInvestor(null);
          setShowInvestorModal(false);
          await muatData();
        } catch (e) {
          Alert.alert("Gagal", getErrMsg(e, "Gagal menyimpan investor."));
        } finally {
          setSavingInvestor(false);
        }
      },
    );
  }

  async function buatTautanInvestor(inv: InvestorRow) {
    konfirmasiSimpan(
      "Buat Tautan Akses Investor",
      `Investor: ${inv.nama}\nLink read-only baru akan dibuat. Link lama (bila ada) tetap aktif sampai dicabut.`,
      async () => {
    try {
      const rawToken = `inv_${makeUuid().replace(/-/g, "")}`;
      const hash = await sha256Hex(rawToken);
      const { error: err } = await supabase
        .from("investor")
        .update({ token_read_hash: hash, token_dicabut_at: null })
        .eq("id", inv.id);
      if (err) throw err;
      const origin =
        typeof window !== "undefined" && window.location?.origin
          ? window.location.origin
          : "https://quinergamer1-jpg.github.io";
      const basePath =
        typeof window !== "undefined" && window.location?.pathname
          ? window.location.pathname.replace(/\/$/, "")
          : "/cabai-manager";
      setTautanBaru(`${origin}${basePath}/?investor_token=${rawToken}`);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal membuat tautan investor."));
    }
      },
    );
  }

  async function cabutTautanInvestor(inv: InvestorRow) {
    konfirmasiSimpan(
      "Cabut Tautan Investor",
      `Investor: ${inv.nama}\nLink akses yang sudah dibagikan akan langsung tidak bisa dibuka lagi.`,
      async () => {
    try {
      const { error: err } = await supabase
        .from("investor")
        .update({ token_dicabut_at: new Date().toISOString() })
        .eq("id", inv.id);
      if (err) throw err;
      setTautanBaru(null);
      Alert.alert("Berhasil", "Tautan investor telah dicabut.");
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal mencabut tautan."));
    }
      },
    );
  }

  function konfirmasiHapusInvestor(inv: InvestorRow) {
    const jumlahSetoran = setoran.filter((s) => s.investor_id === inv.id).length;
    if (jumlahSetoran > 0) {
      Alert.alert(
        "Tidak bisa dihapus",
        "Investor ini sudah memiliki riwayat setoran (ledger).",
      );
      return;
    }
    Alert.alert(
      "Hapus Investor",
      `Yakin ingin menghapus "${inv.nama}"?`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            try {
              const { error: err } = await supabase
                .from("investor")
                .update({ deleted_at: new Date().toISOString() })
                .eq("id", inv.id);
              if (err) throw err;
              setDetailInvestor(null);
              await muatData();
            } catch (e) {
              Alert.alert("Gagal", getErrMsg(e, "Gagal menghapus investor."));
            }
          },
        },
      ],
    );
  }

  async function simpanSetoran() {
    if (!siklus) return;
    if (akunSetoranError || akunList.length === 0) {
      Alert.alert("Akun belum siap", akunSetoranError ?? "Belum ada akun dana aktif. Tambahkan akun dana sebelum mencatat setoran.");
      return;
    }
    const jumlah = Number(jumlahStr.replace(/\D/g, ""));
    if (!selectedInvestorId) {
      Alert.alert("Validasi", "Pilih investor terlebih dahulu.");
      return;
    }

    const kebutuhanTunai = hitungKebutuhanTunai(siklus.kebutuhan_modal, siklus.aset_nilai);
    const totalSetoranSaatIni = setoran.reduce((acc, s) => acc + Number(s.jumlah), 0);
    const cek = validasiSetoran(kebutuhanTunai, totalSetoranSaatIni, jumlah);
    if (!cek.valid) {
      Alert.alert("Setoran ditolak", cek.alasan ?? "Jumlah setoran tidak valid.");
      return;
    }

    const invNama = investors.find((i) => i.id === selectedInvestorId)?.nama ?? "Investor";
    const bagian = bagianSetoran.length ? angkaBagian(bagianSetoran) : [{ jumlah, metode: caraBayar, akunId }];
    if (bagian.some(b => b.jumlah <= 0 || !akunList.some(a => a.id === b.akunId && a.aktif && (b.metode === "tunai" ? a.jenis === "kas" : a.jenis !== "kas"))) || bagian.reduce((a,b) => a+b.jumlah,0) !== jumlah) {
      Alert.alert("Validasi", "Pilih akun yang sesuai dan pastikan total bagian sama dengan jumlah setoran.");
      return;
    }
    const akunNama = akunList.find((a) => a.id === akunId)?.nama ?? "-";
    const tanggalSimpan = tanggalSetor.trim() || todayIso();
    konfirmasiSimpan(
      "Catat Setoran Investor",
      `Investor: ${invNama}\nJumlah: ${formatRupiah(jumlah)}\nTahap: ${tahap}\nTanggal: ${tanggalSimpan}\nPembayaran: ${bagian.map(b => formatRupiah(b.jumlah) + " " + b.metode + " " + (akunList.find(a => a.id === b.akunId)?.nama ?? "-")).join(", ")}\n\nSisa kebutuhan setelah setoran ini: ${formatRupiah(cek.sisaKebutuhan)}${cek.sisaKebutuhan === 0 ? "\n⚠️ SETORAN INI MELUNASI SELURUH KEBUTUHAN DANA." : ""}`,
      async () => {
        setSavingSetoran(true);
        try {
      const setoranId = makeUuid();
      const { error: err } = await supabase.rpc("catat_setoran_akun", {
        p_kelompok: setoranId, p_investor: selectedInvestorId, p_tahap: tahap,
        p_tanggal: tanggalSimpan, p_bukti: buktiRef.trim() || null, p_pengguna: await getPenggunaId(),
        p_bagian: bagian.map(b => ({ jumlah: b.jumlah, metode: b.metode, akun_id: b.akunId })),
      });
      if (err) throw err;
          setJumlahStr("");
          setBagianSetoran([]);
          setBuktiRef("");
          setShowSetoranModal(false);
          await muatData();
          // Kuitansi digital terbit otomatis via trigger DB — investor bisa
          // TTD lewat tautan baca-saja. Tawarkan juga cetak PDF di sini.
          if (bagian.length > 1) {
            Alert.alert("Setoran tercatat", "Setoran dibagi ke beberapa akun. Kuitansi diterbitkan per bagian.");
            return;
          }
          Alert.alert(
            "Setoran Tercatat",
            `Kuitansi digital untuk ${invNama} sudah terbit — investor dapat menandatanganinya lewat tautan laporan.`,
            [
              { text: "Nanti", style: "cancel" },
              {
                text: "Cetak Kuitansi PDF",
                onPress: () => {
                  const params = {
                    nomor: `KUI-${tanggalSimpan.replace(/-/g, "")}-T${tahap}`,
                    namaInvestor: invNama,
                    siklusNama: siklus.nama,
                    tahap,
                    tanggal: tanggalSimpan,
                    jumlah,
                    caraBayar: caraBayar,
                    recordId: setoranId,
                  };
                  mintaTtd({
                    judul: `Kuitansi Setoran — ${invNama}`,
                    ringkasan: [
                      `Investor: ${invNama}`,
                      `Jumlah: ${formatRupiah(jumlah)}`,
                      `Tahap ${tahap} · ${formatTanggalNota(tanggalSimpan, true)}`,
                    ],
                    pihak: [
                      { peran: "Penyetor", nama: invNama },
                      { peran: "Pengelola", nama: pengelolaNama || undefined },
                    ],
                    jalankan: (ttd) => cetakKuitansiSetoran({ ...params, ttd }),
                  });
                },
              },
            ],
          );
        } catch (e) {
          Alert.alert("Gagal", e instanceof Error ? e.message : "Gagal mencatat setoran.");
        } finally {
          setSavingSetoran(false);
        }
      },
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={warna.primary} />
        <Text style={styles.muted}>Memuat data modal...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.card}>
        <Text style={styles.errorText} selectable>
          {error}
        </Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={muatData}>
          <Text style={styles.primaryBtnText}>Coba lagi</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!siklus) {
    return (
      <View style={styles.stack}>
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Buat Siklus / Lahan Baru</Text>
          <Text style={styles.label}>Nama siklus / lahan</Text>
          <TextInput
            style={styles.input}
            value={siklusNamaBaru}
            onChangeText={setSiklusNamaBaru}
            placeholder="Contoh: Cabai Rawit Lahan 2"
          />
          <Text style={styles.label}>Tanggal tanam / mulai (YYYY-MM-DD, patokan HST)</Text>
          <TextInput
            style={styles.input}
            value={siklusTanggalMulai}
            onChangeText={setSiklusTanggalMulai}
            placeholder="2027-01-15"
          />
          <Text style={styles.label}>Kebutuhan modal proyek (Rp)</Text>
          <TextInput
            style={styles.input}
            value={siklusModalStr}
            onChangeText={(t) => setSiklusModalStr(formatInputRibuan(t))}
            keyboardType="numeric"
          />
          <Text style={styles.muted}>Rincian kontribusi non-tunai dicatat satu per satu setelah siklus dibuat.</Text>
          {siklusError ? (
            <Text style={{ color: warna.merah, fontSize: 14, marginTop: 6 }}>{siklusError}</Text>
          ) : null}
          <TouchableOpacity
            style={[styles.primaryBtn, { marginTop: 12 }]}
            onPress={buatSiklusBaru}
          >
            <Text style={styles.primaryBtnText}>Simpan Siklus Baru</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const kebutuhanTunai = hitungKebutuhanTunai(siklus.kebutuhan_modal, siklus.aset_nilai);
  const totalSetoranDiterima = setoran.reduce((acc, s) => acc + Number(s.jumlah), 0);
  const statusDana = cekStatusDana(
    kebutuhanTunai,
    totalSetoranDiterima,
    Number(siklus.persen_minimum_dana),
  );
  const persenMinimumDana = formatPersenBps(Number(siklus.persen_minimum_dana));
  const hariIni = todayIso();

  // Pratinjau live untuk form setoran: deteksi kemungkinan salah ketik
  // sebelum user menekan Simpan.
  const jumlahDraftSetoran = Number(jumlahStr.replace(/\D/g, "")) || 0;
  const sisaKebutuhanDraft = Math.max(0, kebutuhanTunai - totalSetoranDiterima);
  const sisaSetelahSetoran = Math.max(0, sisaKebutuhanDraft - jumlahDraftSetoran);

  const labelStatusDana =
    statusDana.status === "penuh"
      ? "Dana penuh (100%)"
      : statusDana.status === "cukup_minimum"
        ? `Dana memenuhi ambang ${persenMinimumDana}: tanaman 1.400, pupuk susulan dihemat`
        : `Dana di bawah ambang ${persenMinimumDana} (butuh keputusan tertulis)`;

  return (
    <View style={styles.stack}>
      <View style={styles.card}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={styles.label}>Siklus aktif</Text>
          <TouchableOpacity
            onPress={() => {
              setEditingSiklus(false);
              setSiklusNamaBaru("");
              setSiklusTanggalMulai(todayIso());
              setSiklusModalStr("12.559.000");
              setSiklusAsetStr("0");
              setSiklusVarietas("");
              setSiklusTargetKgStr("");
              setSiklusTargetOmzetStr("");
              setSiklusFase("");
              setShowSiklusModal(true);
            }}
          >
            <Text style={{ color: warna.hijauTua, fontWeight: "700", fontSize: 14 }}>+ Siklus Baru</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.value}>{siklus.nama}</Text>
        {siklus.varietas || siklus.target_kg || siklus.target_omzet || siklus.fase ? (
          <Text style={styles.muted}>
            {[
              siklus.varietas ? `Varietas: ${siklus.varietas}` : "",
              siklus.fase ? `Fase: ${siklus.fase}` : "",
              siklus.target_kg ? `Target: ${siklus.target_kg} kg` : "",
              siklus.target_omzet ? `Target omzet: ${formatRupiah(Number(siklus.target_omzet))}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={styles.label}>Kebutuhan modal proyek (estimasi)</Text>
          <TouchableOpacity
            onPress={() => {
              setEditingSiklus(true);
              setSiklusNamaBaru(siklus.nama);
              setSiklusTanggalMulai(siklus.tanggal_mulai);
              setSiklusModalStr(formatInputRibuan(String(siklus.kebutuhan_modal)));
              setSiklusAsetStr(formatInputRibuan(String(siklus.aset_nilai)));
              setSiklusVarietas(siklus.varietas ?? "");
              setSiklusTargetKgStr(siklus.target_kg != null ? String(siklus.target_kg) : "");
              setSiklusTargetOmzetStr(
                siklus.target_omzet != null ? formatInputRibuan(String(siklus.target_omzet)) : "",
              );
              setSiklusFase(siklus.fase ?? "");
              setShowSiklusModal(true);
            }}
          >
            <Text style={{ color: warna.hijauTua, fontWeight: "700", fontSize: 14 }}>Edit</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.value}>{formatRupiah(siklus.kebutuhan_modal)}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Total kontribusi modal non-tunai</Text>
        <Text style={styles.value}>{formatRupiah(siklus.aset_nilai)}</Text>
        <Text style={styles.muted}>Nilai olah lahan, mulsa, ajir atau aset lain yang disepakati sebagai modal. Masuk porsi pemilik modal. Jangan dicatat dua kali sebagai pengeluaran tunai.</Text>
        <KontribusiNonTunai siklusId={siklus.id} totalAset={Number(siklus.aset_nilai)} onChanged={() => void muatData()} />
      </View>

      <View style={[styles.card, styles.readonlyCard]}>
        <Text style={styles.label}>Kebutuhan dana tunai (otomatis)</Text>
        <Text style={styles.value}>{formatRupiah(kebutuhanTunai)}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Uang Sementara Investor (Pasal 4)</Text>
        <Text style={styles.value}>{formatRupiah(totalSetoranDiterima)}</Text>
        <Text style={styles.muted}>
          dari kebutuhan dana tunai {formatRupiah(kebutuhanTunai)} — sisa {formatRupiah(Math.max(0, kebutuhanTunai - totalSetoranDiterima))}
        </Text>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.min(100, Number(statusDana.persenTerkumpulBps) / 100)}%`,
                backgroundColor:
                  statusDana.status === "penuh"
                    ? warna.hijauTua
                    : statusDana.status === "cukup_minimum"
                      ? warna.kuning_F9A825
                      : warna.merah,
              },
            ]}
          />
        </View>
        <Text style={styles.muted}>{formatPersenBps(statusDana.persenTerkumpulBps)} terkumpul</Text>
      </View>

      {estimasiProyeksi ? (
        <View style={styles.card}>
          <Text style={styles.label}>Estimasi Proyeksi Berjalan</Text>
          <Text style={styles.muted}>
            Omzet panen: {formatRupiah(estimasiProyeksi.omzet)} ({estimasiProyeksi.kgPanen} kg)
            {siklus.target_kg && Number(siklus.target_kg) > 0
              ? ` · realisasi ${Math.round((estimasiProyeksi.kgPanen / Number(siklus.target_kg)) * 100)}% target`
              : ""}
          </Text>
          <Text style={styles.muted}>
            Biaya berjalan: {formatRupiah(estimasiProyeksi.biayaTotal)} = op{" "}
            {formatRupiah(estimasiProyeksi.biayaOperasional)} + upah belum{" "}
            {formatRupiah(estimasiProyeksi.upahBelum)} + utang belum{" "}
            {formatRupiah(estimasiProyeksi.utangBelum)} + produk terpakai{" "}
            {formatRupiah(estimasiProyeksi.biayaProdukTerpakai)}
          </Text>
          {estimasiProyeksi.upahBelum > 0 || estimasiProyeksi.utangBelum > 0 ? (
            <Text style={[styles.muted, { fontSize: 12, color: warna.oranyeTua }]}>
              Ada upah/utang belum tercatat — rinciannya di menu Lainnya → Biaya Berjalan.
            </Text>
          ) : null}
          {estimasiProyeksi.totalBeliProduk > 0 ? (
            <Text style={[styles.muted, { fontSize: 12 }]}>
              Produk: beli {formatRupiah(estimasiProyeksi.totalBeliProduk)} · sisa stok
              estimasi {formatRupiah(estimasiProyeksi.nilaiStokEstimasi)}
            </Text>
          ) : null}
          <Text style={styles.value}>
            Estimasi laba: {formatRupiah(estimasiProyeksi.labaEstimasi)} (
            {estimasiProyeksi.roiPersen}% ROI sementara)
            {siklus.target_omzet != null && Number(siklus.target_omzet) > 0
              ? ` · ${Math.round((estimasiProyeksi.omzet / Number(siklus.target_omzet)) * 100)}% target omzet`
              : ""}
          </Text>
          <Text style={[styles.muted, { fontSize: 12 }]}>
            Estimasi awal — posisi final dihitung di rekap & penutupan. Detail: Laporan → Proyeksi
            Siklus.
          </Text>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.label}>Status dana (MoU Pasal 4)</Text>
        <Text style={styles.value}>{labelStatusDana}</Text>
        <Text style={styles.muted}>
          Batas minimum {persenMinimumDana}: {formatRupiah(statusDana.batasMinimum)}
        </Text>
      </View>

      <View style={styles.rowBtns}>
        <TouchableOpacity
          style={[styles.primaryBtn, styles.flexBtn]}
          onPress={() => {
            setEditingInvestor(null);
            setNamaInvestor("");
            setCatatanInvestor("");
            setShowInvestorModal(true);
          }}
        >
          <Text style={styles.primaryBtnText}>+ Investor</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.secondaryBtn, styles.flexBtn]}
          onPress={() => {
            if (investors.length === 0) {
              Alert.alert("Info", "Tambahkan investor terlebih dahulu.");
              return;
            }
            setSelectedInvestorId(investors[0].id);
            const metodeAwal = akunNonKasAktif.length > 0 ? "transfer" : "tunai";
            setCaraBayar(metodeAwal);
            const cocok = metodeAwal === "transfer" ? akunNonKasAktif : akunKasAktif;
            setAkunId(cocok.length === 1 ? cocok[0].id : null);
            setShowSetoranModal(true);
          }}
        >
          <Text style={styles.secondaryBtnText}>+ Setoran</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>Daftar Investor ({investors.length})</Text>
      <Text style={styles.muted}>Porsi berjalan = kontribusi tunai + aset yang diakui atas nama pihak ÷ modal aktual tercatat. Progres terhadap target tunai ditampilkan terpisah; porsi dapat berubah saat ada kontribusi baru.</Text>
      {investors.length > 0 ? (
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => {
            const modalProyek = siklus.aset_nilai + totalSetoranDiterima;
            const daftar = investors.map((inv) => {
              const totalInv = setoran
                .filter((s) => s.investor_id === inv.id)
                .reduce((acc, s) => acc + Number(s.jumlah), 0);
              const asetKontribusi = asetPerInvestor[inv.id] ?? 0;
              const porsi = hitungPorsiPihak({
                kebutuhanModal: siklus.kebutuhan_modal,
                asetNilai: siklus.aset_nilai,
                totalSetoranDiterima,
                kontribusiDiakuiPihak: totalInv + asetKontribusi,
                tanggal: hariIni,
                tanggalBatasSetoran: siklus.batas_status_dana,
              });
              return { nama: inv.nama, setoran: totalInv, asetKontribusi, porsiBps: porsi.porsiBps };
            });
            const params = {
              siklusNama: siklus.nama,
              tanggal: hariIni,
              asetNilai: siklus.aset_nilai,
              modalProyek,
              daftar,
              recordId: siklus.id,
            };
            mintaTtd({
              judul: "Berita Acara Penetapan Modal dan Porsi",
              ringkasan: [
                `Siklus: ${siklus.nama}`,
                `Modal proyek: ${formatRupiah(modalProyek)}`,
                `${investors.length} investor`,
              ],
              pihak: [
                { peran: "Pengelola", nama: pengelolaNama || undefined },
                { peran: "Saksi / Perwakilan Investor" },
              ],
              jalankan: (ttd) => cetakBeritaAcaraPorsi({ ...params, ttd }),
            });
          }}
        >
          <Text style={styles.secondaryBtnText}>Cetak PDF Berita Acara Porsi</Text>
        </TouchableOpacity>
      ) : null}
      {investors.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Belum ada investor. Tekan + Investor untuk menambah.</Text>
        </View>
      ) : (
        investors.map((inv) => {
          const totalInv = setoran
            .filter((s) => s.investor_id === inv.id)
            .reduce((acc, s) => acc + Number(s.jumlah), 0);
          const asetKontribusi = asetPerInvestor[inv.id] ?? 0;
          const porsi = hitungPorsiPihak({
            kebutuhanModal: siklus.kebutuhan_modal,
            asetNilai: siklus.aset_nilai,
            totalSetoranDiterima,
            kontribusiDiakuiPihak: totalInv + asetKontribusi,
            tanggal: hariIni,
            tanggalBatasSetoran: siklus.batas_status_dana,
          });
          return (
            <TouchableOpacity
              key={inv.id}
              style={styles.card}
              onPress={() => {
                setTautanBaru(null);
                setDetailInvestor(inv);
              }}
            >
              <Text style={styles.value}>{inv.nama}</Text>
              <Text style={styles.muted}>Setoran diterima: {formatRupiah(totalInv)}</Text>
              {asetKontribusi !== 0 ? <Text style={styles.muted}>Aset yang diakui atas nama investor: {formatRupiah(asetKontribusi)}</Text> : null}
              <Text style={styles.muted}>
                Porsi: {formatPersenBps(porsi.porsiBps)} ({porsi.sementara ? "sementara" : "final"})
              </Text>
              {(() => {
                const bayarInv = pembayaranInvestor.filter((b) => b.investor_id === inv.id);
                const modalKembali = bayarInv
                  .filter((b) => b.jenis === "modal")
                  .reduce((a, b) => a + Number(b.jumlah), 0);
                const labaDiterima = bayarInv
                  .filter((b) => b.jenis === "laba")
                  .reduce((a, b) => a + Number(b.jumlah), 0);
                if (bayarInv.length === 0) return null;
                return (
                  <>
                    <Text style={styles.muted}>
                      Modal kembali diterima: {formatRupiah(modalKembali)}
                    </Text>
                    <Text style={styles.muted}>
                      Laba diterima: {formatRupiah(labaDiterima)}
                    </Text>
                  </>
                );
              })()}
              <Text style={[styles.muted, { color: warna.hijauTua, fontWeight: "600", marginTop: 6 }]}>
                Ketuk untuk lihat detail setoran →
              </Text>
            </TouchableOpacity>
          );
        })
      )}

      {/* Modal Tambah Investor */}
      <Modal visible={showInvestorModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>
              {editingInvestor ? "Edit Investor" : "Tambah Investor"}
            </Text>
            <Text style={styles.label}>Nama investor</Text>
            <TextInput
              style={styles.input}
              value={namaInvestor}
              onChangeText={setNamaInvestor}
              placeholder="Nama lengkap"
            />
            <Text style={styles.label}>Catatan (tanpa NIK & rekening)</Text>
            <TextInput
              style={styles.input}
              value={catatanInvestor}
              onChangeText={setCatatanInvestor}
              placeholder="Opsional"
            />
            <Text style={styles.label}>No. HP / WhatsApp (untuk kirim tautan)</Text>
            <TextInput
              style={styles.input}
              value={hpInvestor}
              onChangeText={setHpInvestor}
              placeholder="Contoh: 0812xxxxxxx"
              keyboardType="phone-pad"
            />
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowInvestorModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanInvestor}
                disabled={savingInvestor}
              >
                <Text style={styles.primaryBtnText}>
                  {savingInvestor ? "Menyimpan..." : "Simpan"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Catat Setoran */}
      <Modal visible={showSetoranModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Catat Setoran</Text>

            <Text style={styles.label}>Investor</Text>
            <View style={styles.chipRow}>
              {investors.map((inv) => (
                <TouchableOpacity
                  key={inv.id}
                  style={[styles.chip, selectedInvestorId === inv.id && styles.chipActive]}
                  onPress={() => setSelectedInvestorId(inv.id)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selectedInvestorId === inv.id && styles.chipTextActive,
                    ]}
                  >
                    {inv.nama}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Tahap</Text>
            <View style={styles.chipRow}>
              {([1, 2, 3] as (1 | 2 | 3)[]).map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.chip, tahap === t && styles.chipActive]}
                  onPress={() => setTahap(t)}
                >
                  <Text style={[styles.chipText, tahap === t && styles.chipTextActive]}>
                    Tahap {t}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Jumlah (Rp)</Text>
            <TextInput
              style={styles.input}
              value={jumlahStr}
              onChangeText={(t) => setJumlahStr(formatInputRibuan(t))}
              placeholder="Contoh: 1.000.000"
              keyboardType="numeric"
            />
            {jumlahDraftSetoran > 0 ? (
              jumlahDraftSetoran > sisaKebutuhanDraft ? (
                <Text style={{ color: warna.merah, fontSize: 13, marginTop: 4 }}>
                  ⚠️ Melebihi sisa kebutuhan dana sebesar{" "}
                  {formatRupiah(jumlahDraftSetoran - sisaKebutuhanDraft)} — kemungkinan salah ketik.
                  Setoran sebesar ini akan ditolak.
                </Text>
              ) : sisaSetelahSetoran === 0 ? (
                <Text style={{ color: warna.hijauTua, fontSize: 13, marginTop: 4, fontWeight: "600" }}>
                  ✅ Setoran ini tepat melunasi sisa kebutuhan dana ({formatRupiah(sisaKebutuhanDraft)}).
                </Text>
              ) : (
                <Text style={[styles.muted, { fontSize: 13 }]}>
                  Sisa kebutuhan saat ini {formatRupiah(sisaKebutuhanDraft)} → setelah setoran ini sisa{" "}
                  {formatRupiah(sisaSetelahSetoran)}.
                </Text>
              )
            ) : null}

            <Text style={styles.label}>Tanggal (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={tanggalSetor}
              onChangeText={setTanggalSetor}
            />

            <TouchableOpacity style={styles.chip} onPress={() => setBagianSetoran(v => v.length ? [] : [bagianBaru(jumlahDraftSetoran), bagianBaru()])}>
              <Text style={styles.chipText}>{bagianSetoran.length ? "Gunakan satu akun" : "Bagi ke beberapa akun"}</Text>
            </TouchableOpacity>
            {bagianSetoran.length ? <BagianAkun value={bagianSetoran} onChange={setBagianSetoran} akun={akunList} total={jumlahDraftSetoran} rincianSaldoAkun={saldoAkunSetoran} onKelolaAkunDana={onKelolaAkunDana} siklusId={siklus?.id} /> : <>
            {siklus?.id ? <RincianSaldoSiklus siklusId={siklus.id} akunList={akunList} /> : null}
            <Text style={styles.label}>Cara bayar</Text>
            <View style={styles.chipRow}>
              {([...(akunNonKasAktif.length ? ["transfer" as const] : []), ...(akunKasAktif.length ? ["tunai" as const] : [])]).map((cb) => (
                <TouchableOpacity
                  key={cb}
                  style={[styles.chip, caraBayar === cb && styles.chipActive]}
                  onPress={() => {
                    setCaraBayar(cb);
                    const cocok = akunList.filter((a) => a.aktif && (cb === "transfer" ? a.jenis !== "kas" : a.jenis === "kas"));
                    setAkunId(cocok.length === 1 ? cocok[0].id : null);
                  }}
                >
                  <Text style={[styles.chipText, caraBayar === cb && styles.chipTextActive]}>
                    {cb === "transfer" ? "Transfer" : "Tunai"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {akunKasAktif.length > 0 || akunNonKasAktif.length > 0 ? (
              <>
                <Text style={styles.label}>Masuk ke Akun</Text>
                <Text style={styles.muted}>Akun kas, rekening, dan e-wallet adalah daftar bersama untuk semua siklus. Saldo dirinci untuk siklus yang dipilih; nilai Rp0 juga ditampilkan.</Text>
                {akunSetoranError ? <Text style={styles.errorText}>{akunSetoranError}</Text> : null}
                {akunSetoranError ? <TouchableOpacity style={styles.refreshAccountsBtn} onPress={() => void muatData()}>
                  <Text style={styles.refreshAccountsText}>Muat ulang akun dan saldo</Text>
                </TouchableOpacity> : null}
                <View style={styles.accountOptionList}>
                  {akunList.filter((a) => a.aktif && (caraBayar === "transfer" ? a.jenis !== "kas" : a.jenis === "kas")).map((a) => (
                    <TouchableOpacity
                      key={a.id}
                      style={[styles.accountOption, akunId === a.id && styles.chipActive]}
                      onPress={() => setAkunId(a.id)}
                    >
                      <Text style={[styles.chipText, akunId === a.id && styles.chipTextActive]}>{a.nama} · {a.jenis === "kas" ? "Kas tunai" : a.jenis === "bank" ? "Rekening" : "E-wallet"}</Text>
                      <Text style={[styles.accountSaldo, akunId === a.id && styles.chipTextActive]}>
                        Total akun: {formatRupiah(saldoAkunSetoran[a.id]?.saldoFisik ?? Number(a.saldo_awal ?? 0))}
                      </Text>
                      <Text style={[styles.accountSaldo, akunId === a.id && styles.chipTextActive]}>
                        Siklus ini: {formatRupiah(saldoAkunSetoran[a.id]?.saldoSiklus ?? 0)} · Cadangan: {formatRupiah(saldoAkunSetoran[a.id]?.cadangan ?? 0)} · Tersedia: {formatRupiah(saldoAkunSetoran[a.id]?.tersedia ?? 0)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : <>
              <Text style={styles.errorText}>{akunSetoranError ?? "Belum ada akun dana aktif. Tambahkan akun kas, rekening, atau e-wallet sebelum mencatat setoran."}</Text>
              <Text style={styles.muted}>Akun dana berlaku lintas siklus. Setelah akun aktif dibuat, metode pembayarannya akan muncul di sini.</Text>
              {onKelolaAkunDana ? <TouchableOpacity style={styles.refreshAccountsBtn} onPress={onKelolaAkunDana}>
                <Text style={styles.refreshAccountsText}>+ Kelola / Tambah Akun Dana</Text>
              </TouchableOpacity> : null}
              {akunSetoranError ? <TouchableOpacity style={styles.refreshAccountsBtn} onPress={() => void muatData()}>
                <Text style={styles.refreshAccountsText}>Muat ulang akun dan saldo</Text>
              </TouchableOpacity> : null}
            </>}

            </>}
            <Text style={styles.label}>ID pesan Telegram bukti (opsional)</Text>
            <TextInput
              style={styles.input}
              value={buktiRef}
              onChangeText={setBuktiRef}
              placeholder="Opsional"
            />

            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowSetoranModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={simpanSetoran}
                disabled={savingSetoran || Boolean(akunSetoranError) || akunList.length === 0}
              >
                <Text style={styles.primaryBtnText}>
                  {savingSetoran ? "Menyimpan..." : "Simpan"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* Modal Detail Investor */}
      <Modal visible={detailInvestor !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {detailInvestor ? (
              <>
                <Text style={styles.sectionTitle}>{detailInvestor.nama}</Text>
                {detailInvestor.catatan ? (
                  <Text style={styles.muted}>{detailInvestor.catatan}</Text>
                ) : null}
                <Text style={[styles.label, { marginTop: 10 }]}>Riwayat Setoran</Text>
                {setoran.filter((s) => s.investor_id === detailInvestor.id).length === 0 ? (
                  <Text style={styles.muted}>Belum ada setoran tercatat.</Text>
                ) : (
                  setoran
                    .filter((s) => s.investor_id === detailInvestor.id)
                    .map((s) => (
                      <View
                        key={s.id}
                        style={{
                          borderTopWidth: 1,
                          borderTopColor: warna.abuMuda,
                          paddingVertical: 8,
                        }}
                      >
                        <Text style={styles.value}>{formatRupiah(Number(s.jumlah))}</Text>
                        <Text style={styles.muted}>
                          Tahap {s.tahap} · {formatTanggalNota(s.tanggal, true)} ·{" "}
                          {s.cara_bayar === "transfer" ? "Transfer" : "Tunai"}
                        </Text>
                        {s.bukti_ref ? (
                          <Text style={styles.muted}>Bukti Telegram: {s.bukti_ref}</Text>
                        ) : (
                          <Text style={[styles.muted, { color: warna.oranyeTua }]}>
                            Belum ada bukti Telegram
                          </Text>
                        )}
                        <TouchableOpacity
                          onPress={() => {
                            const params = {
                              nomor: `KUI-${s.tanggal.replace(/-/g, "")}-T${s.tahap}`,
                              namaInvestor: detailInvestor.nama,
                              siklusNama: siklus.nama,
                              tahap: s.tahap,
                              tanggal: s.tanggal,
                              jumlah: Number(s.jumlah),
                              caraBayar: s.cara_bayar,
                              recordId: s.id,
                            };
                            mintaTtd({
                              judul: `Kuitansi Setoran — ${detailInvestor.nama}`,
                              ringkasan: [
                                `Investor: ${detailInvestor.nama}`,
                                `Jumlah: ${formatRupiah(Number(s.jumlah))}`,
                                `Tahap ${s.tahap} · ${formatTanggalNota(s.tanggal, true)}`,
                              ],
                              pihak: [
                                { peran: "Penyetor", nama: detailInvestor.nama },
                                { peran: "Pengelola", nama: pengelolaNama || undefined },
                              ],
                              jalankan: (ttd) => cetakKuitansiSetoran({ ...params, ttd }),
                            });
                          }}
                        >
                          <Text style={{ color: warna.hijauTua, fontWeight: "700", marginTop: 4 }}>
                            Cetak PDF Kuitansi →
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ))
                )}
                <View style={[styles.rowBtns, { marginTop: 12 }]}>
                  <TouchableOpacity
                    style={[styles.primaryBtn, styles.flexBtn]}
                    onPress={() => buatTautanInvestor(detailInvestor)}
                  >
                    <Text style={styles.primaryBtnText}>Buat Tautan</Text>
                  </TouchableOpacity>
                  {detailInvestor.token_read_hash && !detailInvestor.token_dicabut_at ? (
                    <TouchableOpacity
                      style={[styles.secondaryBtn, styles.flexBtn, { borderColor: warna.oranyeTua }]}
                      onPress={() => cabutTautanInvestor(detailInvestor)}
                    >
                      <Text style={[styles.secondaryBtnText, { color: warna.oranyeTua }]}>
                        Cabut Tautan
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {tautanBaru ? (
                  <View style={{ marginTop: 10, padding: 10, backgroundColor: warna.hijauPucat, borderRadius: 8 }}>
                    <Text style={styles.label}>Salin tautan baca-saja untuk investor:</Text>
                    <Text style={{ fontSize: 13, color: warna.hijauTua }} selectable>
                      {tautanBaru}
                    </Text>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { marginTop: 8, borderColor: warna.hijauTua }]}
                      onPress={() => void salinTautan(tautanBaru)}
                    >
                      <Text style={[styles.secondaryBtnText, { color: warna.hijauTua }]}>Salin tautan investor</Text>
                    </TouchableOpacity>
                    {(() => {
                      const url = waLink(
                        detailInvestor.no_hp,
                        `Halo ${detailInvestor.nama}, berikut tautan laporan perkembangan budidaya Anda (baca-saja): ${tautanBaru}`
                      );
                      return url ? (
                        <TouchableOpacity
                          style={[styles.primaryBtn, { marginTop: 8 }]}
                          onPress={() => void Linking.openURL(url)}
                        >
                          <Text style={styles.primaryBtnText}>Kirim via WhatsApp</Text>
                        </TouchableOpacity>
                      ) : (
                        <Text style={[styles.muted, { marginTop: 6, fontSize: 12 }]}>
                          Isi No. HP investor untuk tombol kirim WhatsApp.
                        </Text>
                      );
                    })()}
                  </View>
                ) : null}

                <TouchableOpacity
                  style={[styles.secondaryBtn, { marginTop: 10, borderColor: warna.biru }]}
                  disabled={kirimUpdateLoading}
                  onPress={async () => {
                    if (!detailInvestor) return;
                    setKirimUpdateLoading(true);
                    try {
                      // Kirim ke DM pengelola (7951504871) untuk diteruskan manual ke investor
                      const { data, error } = await supabase.functions.invoke(
                        "kirim-update-investor",
                        { body: { investor_id: detailInvestor.id, chat_id: "7951504871" } },
                      );
                      if (error) throw error;
                      if (!data?.ok) throw new Error(data?.error ?? "Gagal mengirim.");
                      Alert.alert("Terkirim", `Update ${detailInvestor.nama} dikirim ke Telegram Anda. Teruskan manual ke investor bila perlu.`);
                    } catch (e) {
                      Alert.alert("Gagal", getErrMsg(e, "Gagal mengirim update ke Telegram."));
                    } finally {
                      setKirimUpdateLoading(false);
                    }
                  }}
                >
                  <Text style={[styles.secondaryBtnText, { color: warna.biru }]}>
                    {kirimUpdateLoading ? "Mengirim..." : "📩 Kirim Update ke Telegram (DM saya)"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.secondaryBtn,
                    { marginTop: 8, borderColor: warna.hijau_25D366 },
                    (!detailInvestor.no_hp || kirimUpdateLoading) && { backgroundColor: warna.abu_F5F5F5, borderColor: warna.abu_DDDDDD },
                  ]}
                  disabled={!detailInvestor.no_hp || kirimUpdateLoading}
                  onPress={async () => {
                    if (!detailInvestor) return;
                    setKirimUpdateLoading(true);
                    try {
                      const { data, error } = await supabase.functions.invoke(
                        "kirim-update-investor",
                        { body: { investor_id: detailInvestor.id, mode: "teks" } },
                      );
                      if (error) throw error;
                      const pesan = String(data?.pesan ?? "");
                      if (!pesan) throw new Error("Gagal menyiapkan pesan.");
                      const url = waLink(detailInvestor.no_hp, pesan);
                      if (!url) throw new Error("Nomor HP tidak valid.");
                      await Linking.openURL(url);
                    } catch (e) {
                      Alert.alert("Gagal", getErrMsg(e, "Gagal menyiapkan pesan WhatsApp."));
                    } finally {
                      setKirimUpdateLoading(false);
                    }
                  }}
                >
                  <Text style={[styles.secondaryBtnText, { color: (!detailInvestor.no_hp || kirimUpdateLoading) ? warna.nonaktif : warna.teal_128C7E }]}>
                    {kirimUpdateLoading
                      ? "Menyiapkan..."
                      : detailInvestor.no_hp
                        ? "💬 Kirim via WhatsApp ke Investor"
                        : "💬 Kirim via WhatsApp (isi No. HP dulu)"}
                  </Text>
                </TouchableOpacity>

                <View style={[styles.rowBtns, { marginTop: 14 }]}>
                  <TouchableOpacity
                    style={[styles.secondaryBtn, styles.flexBtn]}
                    onPress={() => {
                      const target = detailInvestor;
                      setDetailInvestor(null);
                      setEditingInvestor(target);
                      setNamaInvestor(target.nama);
                      setCatatanInvestor(target.catatan ?? "");
                      setHpInvestor(target.no_hp ?? "");
                      setShowInvestorModal(true);
                    }}
                  >
                    <Text style={styles.secondaryBtnText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.secondaryBtn,
                      styles.flexBtn,
                      { borderColor: warna.merah },
                    ]}
                    onPress={() => konfirmasiHapusInvestor(detailInvestor)}
                  >
                    <Text style={[styles.secondaryBtnText, { color: warna.merah }]}>Hapus</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  style={[styles.cancelBtn, { marginTop: 10 }]}
                  onPress={() => setDetailInvestor(null)}
                >
                  <Text style={styles.cancelBtnText}>Tutup</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
      {/* Modal Buat Siklus Baru */}
      <Modal visible={showSiklusModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Buat Siklus / Lahan Baru</Text>
            <Text style={styles.label}>Nama siklus / lahan</Text>
            <TextInput
              style={styles.input}
              value={siklusNamaBaru}
              onChangeText={setSiklusNamaBaru}
              placeholder="Contoh: Cabai Rawit Lahan 2"
            />
            <Text style={styles.label}>Tanggal tanam / mulai (YYYY-MM-DD, patokan HST)</Text>
          <TextInput
            style={styles.input}
            value={siklusTanggalMulai}
            onChangeText={setSiklusTanggalMulai}
            placeholder="2027-01-15"
          />
          <Text style={styles.label}>Kebutuhan modal proyek (Rp)</Text>
            <TextInput
              style={styles.input}
              value={siklusModalStr}
              onChangeText={(t) => setSiklusModalStr(formatInputRibuan(t))}
              keyboardType="numeric"
            />
            <Text style={styles.muted}>Nilai kontribusi non-tunai dikelola dari rincian kontribusi pada halaman siklus.</Text>
            <Text style={styles.label}>Varietas cabai (opsional)</Text>
            <TextInput
              style={styles.input}
              value={siklusVarietas}
              onChangeText={setSiklusVarietas}
              placeholder="Contoh: Cabai Rawit, Cabai Keriting"
            />
            <Text style={styles.label}>Target hasil (kg, opsional)</Text>
            <TextInput
              style={styles.input}
              value={siklusTargetKgStr}
              onChangeText={setSiklusTargetKgStr}
              placeholder="Contoh: 8000"
              keyboardType="numeric"
            />
            <Text style={styles.label}>Target omzet (Rp, opsional)</Text>
            <TextInput
              style={styles.input}
              value={siklusTargetOmzetStr}
              onChangeText={(t) => setSiklusTargetOmzetStr(formatInputRibuan(t))}
              keyboardType="numeric"
            />
            <Text style={styles.label}>Fase tanaman (opsional)</Text>
            <View style={styles.chipRow}>
              {(
                [
                  { key: "", label: "-" },
                  { key: "persiapan", label: "Persiapan" },
                  { key: "vegetatif", label: "Vegetatif" },
                  { key: "generatif", label: "Generatif" },
                  { key: "reproduksi", label: "Reproduksi" },
                  { key: "pascapanen", label: "Pascapanen" },
                ] as const
              ).map((f) => (
                <TouchableOpacity
                  key={f.key}
                  style={[styles.chip, siklusFase === f.key && styles.chipActive]}
                  onPress={() => setSiklusFase(f.key)}
                >
                  <Text style={[styles.chipText, siklusFase === f.key && styles.chipTextActive]}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {siklusError ? (
              <Text style={{ color: warna.merah, fontSize: 14, marginTop: 6 }}>{siklusError}</Text>
            ) : null}
            <View style={styles.rowBtns}>
              <TouchableOpacity
                style={[styles.cancelBtn, styles.flexBtn]}
                onPress={() => setShowSiklusModal(false)}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn]}
                onPress={buatSiklusBaru}
              >
                <Text style={styles.primaryBtnText}>Simpan</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {modalTtd}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  center: { padding: 32, alignItems: "center", gap: 8 },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  readonlyCard: { backgroundColor: warna.abuMuda },
  progressTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: warna.garis,
    marginTop: 10,
    overflow: "hidden",
  },
  progressFill: { height: "100%", borderRadius: 5 },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: warna.hijauTua, marginTop: 4 },
  label: { fontSize: 14, color: warna.teksPudar, marginBottom: 4, marginTop: 6 },
  value: { fontSize: 18, fontWeight: "600", color: warna.teks },
  muted: { fontSize: 14, color: warna.teksPudar2, marginTop: 4 },
  errorText: { fontSize: 14, color: warna.merah, marginBottom: 12 },
  rowBtns: { flexDirection: "row", gap: 10, marginTop: 8 },
  flexBtn: { flex: 1 },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: warna.hijauTua,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  primaryBtnText: { color: warna.putih, fontSize: 16, fontWeight: "700" },
  secondaryBtn: {
    minHeight: 48,
    backgroundColor: warna.putih,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: warna.hijau,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  secondaryBtnText: { color: warna.hijau, fontSize: 16, fontWeight: "700" },
  cancelBtn: {
    minHeight: 48,
    backgroundColor: warna.abuMuda,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  cancelBtnText: { color: warna.teksLembut, fontSize: 16, fontWeight: "600" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: warna.latarModal,
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    backgroundColor: warna.putih,
    borderRadius: 16,
    padding: 20,
    gap: 4,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: warna.abu_FAFAFA,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 4 },
  accountOptionList: { gap: 7, marginVertical: 4 },
  accountOption: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    backgroundColor: warna.putih,
    gap: 3,
  },
  accountSaldo: { fontSize: 12, color: warna.teksPudar2 },
  refreshAccountsBtn: { alignSelf: "flex-start", paddingVertical: 7, paddingHorizontal: 10, borderRadius: 7, borderWidth: 1, borderColor: warna.hijau },
  refreshAccountsText: { color: warna.hijau, fontSize: 13, fontWeight: "700" },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    backgroundColor: warna.putih,
  },
  chipActive: { backgroundColor: warna.hijau, borderColor: warna.hijau },
  chipText: { fontSize: 14, color: warna.teksLembut },
  chipTextActive: { color: warna.putih, fontWeight: "700" },
});
