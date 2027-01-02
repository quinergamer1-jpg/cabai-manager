import React, { useCallback, useEffect, useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId, todayIso } from "../lib/utils";
import { muatLokasiCadangan } from "../lib/cadangan";
import BagianAkun, { angkaBagian, bagianBaru, type BagianAkunInput } from "../components/BagianAkun";
import RincianSaldoSiklus from "../components/RincianSaldoSiklus";
import * as Print from "expo-print";

interface AkunDana {
  id: string;
  nama: string;
  jenis: string;
  saldo_awal: number;
  aktif?: boolean;
}

interface PorsiRow {
  id: string;
  investor_nama: string;
  setoran: number;
  kontribusi_non_tunai: number;
  porsi_bps: number;
  hak_modal: number;
  hak_laba: number;
  modal_kembali: number;
  bagian_laba: number;
  modal_terbayar: number;
  laba_terbayar: number;
}

interface PenutupanRow {
  id: string;
  siklus_id: string;
  ditutup_at: string;
  laba_bersih: number;
  hak_investor_total: number;
  hak_pengelola_total: number;
}

interface AsetPengelolaRow { hak_modal: number; bagian_laba: number }

export default function PenutupanBayarScreen({
  onBack,
  siklusId,
}: {
  onBack: () => void;
  siklusId?: string | null;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [penutupan, setPenutupan] = useState<PenutupanRow | null>(null);
  const [porsi, setPorsi] = useState<PorsiRow[]>([]);
  const [akunList, setAkunList] = useState<AkunDana[]>([]);
  const [terbuka, setTerbuka] = useState<string | null>(null);
  const [bayar, setBayar] = useState<Record<string, { modal: string; laba: string }>>({});
  const [asetPengelola, setAsetPengelola] = useState<AsetPengelolaRow | null>(null);
  const [pembayaranPengelola, setPembayaranPengelola] = useState<any[]>([]);
  const [cadanganPerAkun, setCadanganPerAkun] = useState<Record<string, number>>({});
  const [bagianInvestor, setBagianInvestor] = useState<Record<string, BagianAkunInput[]>>({});
  const [bagianPihak, setBagianPihak] = useState<Record<string, BagianAkunInput[]>>({});

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      let q = supabase
        .from("penutupan")
        .select("id, siklus_id, ditutup_at, laba_bersih, hak_investor_total, hak_pengelola_total")
        .order("ditutup_at", { ascending: false })
        .limit(1);
      if (siklusId) q = q.eq("siklus_id", siklusId);
      const { data: pen } = await q.maybeSingle();
      setPenutupan(pen ?? null);

      if (pen) {
        const { data: rows } = await supabase
          .from("penutupan_porsi")
          .select(
            "id, investor_nama, setoran, kontribusi_non_tunai, porsi_bps, hak_modal, hak_laba, modal_kembali, bagian_laba, modal_terbayar, laba_terbayar",
          )
          .eq("penutupan_id", pen.id)
          .order("investor_nama");
        setPorsi((rows as PorsiRow[]) ?? []);
        const [{ data: aset }, { data: bayarPihak }, lokasi] = await Promise.all([
          supabase.from("penutupan_aset_pengelola").select("hak_modal, bagian_laba").eq("penutupan_id", pen.id).maybeSingle(),
          supabase.from("pembayaran_pengelola").select("id, pihak, jenis, jumlah, sumber, metode, akun_id, tanggal").eq("siklus_id", pen.siklus_id),
          muatLokasiCadangan(pen.siklus_id),
        ]);
        setAsetPengelola((aset as AsetPengelolaRow | null) ?? null);
        setPembayaranPengelola(bayarPihak ?? []);
        setCadanganPerAkun(lokasi.ringkasan.perAkun);
      } else {
        setPorsi([]);
        setAsetPengelola(null);
        setPembayaranPengelola([]);
        setCadanganPerAkun({});
      }

      const { data: akun } = await supabase
        .from("akun_dana")
        .select("id, nama, jenis, saldo_awal, aktif")
        .eq("aktif", true)
        .is("deleted_at", null);
      setAkunList((akun as AkunDana[]) ?? []);
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data penutupan."));
    } finally {
      setLoading(false);
    }
  }, [siklusId]);

  useEffect(() => {
    muat();
  }, [muat]);

  function sisaModal(p: PorsiRow): number {
    return Math.max(0, p.hak_modal - p.modal_kembali - p.modal_terbayar);
  }
  function sisaLaba(p: PorsiRow): number {
    return Math.max(0, p.hak_laba - p.bagian_laba - p.laba_terbayar);
  }
  function sisaTotal(p: PorsiRow): number {
    return sisaModal(p) + sisaLaba(p);
  }

  function sisaPihak(pihak: "pengelola" | "aset_pengelola", jenis: "modal" | "laba"): number {
    const hak = pihak === "pengelola"
      ? (jenis === "laba" ? Number(penutupan?.hak_pengelola_total ?? 0) : 0)
      : Number(jenis === "modal" ? asetPengelola?.hak_modal ?? 0 : asetPengelola?.bagian_laba ?? 0);
    const dibayar = pembayaranPengelola.filter((r) => r.pihak === pihak && r.jenis === jenis)
      .reduce((sum, r) => sum + Number(r.jumlah ?? 0), 0);
    return Math.max(0, hak - dibayar);
  }

  function cetakKuitansiPihak(r: any) {
    const penerima = r.pihak === "pengelola" ? "Pengelola (hak laba 60%)" : "Pengelola (kontribusi aset kelompok 40%)";
    const akun = akunList.find((a) => a.id === r.akun_id)?.nama ?? "Akun tidak ditemukan";
    const html = `<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;padding:28px;color:${warna.abu_222222}}h2{color:${warna.hijauTua}}table{width:100%;border-collapse:collapse}td{padding:9px;border-bottom:1px solid ${warna.abu_DDDDDD}}td:first-child{color:${warna.abu_555555};width:38%}</style></head><body><h2>Kuitansi Pembayaran</h2><p>Siklus: ${penutupan?.siklus_id ?? "-"}</p><table><tr><td>Penerima</td><td>${penerima}</td></tr><tr><td>Jenis hak</td><td>${r.jenis === "modal" ? "Pengembalian nilai aset" : "Bagian laba"}</td></tr><tr><td>Tanggal</td><td>${r.tanggal}</td></tr><tr><td>Sumber</td><td>${r.sumber === "cadangan" ? `Dana pemeliharaan · ${akun}` : `${akun} · ${r.metode}`}</td></tr><tr><td>Jumlah</td><td><b>${formatRupiah(Number(r.jumlah))}</b></td></tr><tr><td>ID transaksi</td><td>${r.id}</td></tr></table><p>Dokumen ini merinci pembayaran yang dicatat pada aplikasi.</p></body></html>`;
    void Print.printAsync({ html });
  }

  function bagianPembayaran(parts: BagianAkunInput[], jmlModal: number, jmlLaba: number) {
    let sisaModal = jmlModal;
    let sisaLaba = jmlLaba;
    return angkaBagian(parts).flatMap((x) => {
      const modal = Math.min(x.jumlah, sisaModal); sisaModal -= modal;
      const laba = Math.min(x.jumlah - modal, sisaLaba); sisaLaba -= laba;
      return [
        ...(modal ? [{ jenis: "modal", jumlah: modal, akun_id: x.akunId, metode: x.sumber === "cadangan" ? "cadangan" : x.metode, sumber: x.sumber ?? "kas" }] : []),
        ...(laba ? [{ jenis: "laba", jumlah: laba, akun_id: x.akunId, metode: x.sumber === "cadangan" ? "cadangan" : x.metode, sumber: x.sumber ?? "kas" }] : []),
      ];
    });
  }

  async function bayarInvestor(p: PorsiRow) {
    if (!penutupan) return;
    const b = bayar[p.id] ?? { modal: "", laba: "" };
    const jmlModal = Number((b.modal || "0").replace(/\D/g, "")) || 0;
    const jmlLaba = Number((b.laba || "0").replace(/\D/g, "")) || 0;
    const sModal = sisaModal(p);
    const sLaba = sisaLaba(p);

    if (jmlModal < 0 || jmlLaba < 0 || jmlModal + jmlLaba <= 0) {
      Alert.alert("Validasi", "Isi minimal satu nominal pembayaran.");
      return;
    }
    if (jmlModal > sModal || jmlLaba > sLaba) {
      Alert.alert(
        "Validasi",
        `Nominal melebihi sisa kewajiban.\nSisa modal: ${formatRupiah(sModal)} · Sisa laba: ${formatRupiah(sLaba)}`,
      );
      return;
    }
    const parts = angkaBagian(bagianInvestor[p.id] ?? []);
    const bagian = parts.length ? parts : [];
    if (bagian.reduce((n, x) => n + x.jumlah, 0) !== jmlModal + jmlLaba || bagian.some((x) => x.jumlah <= 0 || !x.akunId)) {
      Alert.alert("Validasi", "Rincian akun harus terisi dan jumlahnya harus sama dengan total pembayaran.");
      return;
    }
    const totalCadangan = bagian.filter((x) => x.sumber === "cadangan").reduce((n, x) => n + x.jumlah, 0);
    if (totalCadangan > Object.values(cadanganPerAkun).reduce((n, x) => n + x, 0)) {
      Alert.alert("Validasi", "Saldo dana pemeliharaan tidak cukup.");
      return;
    }

    Alert.alert(
      "Konfirmasi Pembayaran",
      `${p.investor_nama}\n` +
        (jmlModal > 0 ? `• Modal: ${formatRupiah(jmlModal)}\n` : "") +
        (jmlLaba > 0 ? `• Bagian laba: ${formatRupiah(jmlLaba)}\n` : "") +
        `Total: ${formatRupiah(jmlModal + jmlLaba)}\n` +
        `Sumber:\n${bagian.map((x) => `${formatRupiah(x.jumlah)} · ${x.sumber === "cadangan" ? "Cadangan" : `${akunList.find((a) => a.id === x.akunId)?.nama ?? "Akun"} (${x.metode})`}`).join("\n")}`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Ya, Bayar",
          onPress: async () => {
            setSaving(true);
            try {
              const penggunaId = await getPenggunaId();
              const rincian = bagianPembayaran(bagian, jmlModal, jmlLaba);
              const { error } = await supabase.rpc("bayar_penutupan_terpadu", {
                p_porsi: p.id,
                p_tanggal: todayIso(),
                p_bagian: rincian,
                p_pengguna: penggunaId,
              });
              if (error) throw error;
              Alert.alert("Berhasil", `Pembayaran ${p.investor_nama} tercatat.`);
              setBayar((prev) => ({ ...prev, [p.id]: { modal: "", laba: "" } }));
              await muat();
            } catch (e) {
              Alert.alert("Gagal", getErrMsg(e, "Gagal mencatat pembayaran."));
            } finally {
              setSaving(false);
            }
          },
        },
      ],
    );
  }

  async function bayarPihakPengelola(pihak: "pengelola" | "aset_pengelola") {
    if (!penutupan || saving) return;
    const key = `pihak:${pihak}`;
    const b = bayar[key] ?? { modal: "", laba: "" };
    const jmlModal = pihak === "aset_pengelola" ? Number((b.modal || "0").replace(/\D/g, "")) || 0 : 0;
    const jmlLaba = Number((b.laba || "0").replace(/\D/g, "")) || 0;
    const sModal = sisaPihak(pihak, "modal");
    const sLaba = sisaPihak(pihak, "laba");
    if (jmlModal > sModal || jmlLaba > sLaba || jmlModal + jmlLaba <= 0) {
      Alert.alert("Validasi", `Nominal melebihi hak yang tersisa. Sisa modal aset ${formatRupiah(sModal)} · sisa laba ${formatRupiah(sLaba)}.`);
      return;
    }
    const parts = angkaBagian(bagianPihak[key] ?? []);
    if (parts.reduce((n, x) => n + x.jumlah, 0) !== jmlModal + jmlLaba || parts.some((x) => x.jumlah <= 0 || !x.akunId)) {
      Alert.alert("Validasi", "Rincian akun harus terisi dan jumlahnya harus sama dengan total pembayaran."); return;
    }
    const bagian = bagianPembayaran(bagianPihak[key] ?? [], jmlModal, jmlLaba);
    const nama = pihak === "pengelola" ? "Pengelola 60%" : "Aset Pengelola (kelompok 40%)";
    Alert.alert("Konfirmasi Pembayaran", `${nama}\n${jmlModal ? `Pengembalian aset: ${formatRupiah(jmlModal)}\n` : ""}${jmlLaba ? `Bagian laba: ${formatRupiah(jmlLaba)}\n` : ""}Sumber:\n${parts.map((x) => `${formatRupiah(x.jumlah)} · ${x.sumber === "cadangan" ? "Cadangan" : `${akunList.find((a) => a.id === x.akunId)?.nama ?? "Akun"} (${x.metode})`}`).join("\n")}`, [
      { text: "Batal", style: "cancel" },
      { text: "Ya, Bayar", onPress: async () => {
        setSaving(true);
        try {
          const { error } = await supabase.rpc("bayar_pihak_pengelola_terpadu", {
            p_siklus: penutupan.siklus_id, p_pihak: pihak,
          p_jenis: jmlModal > 0 && jmlLaba > 0 ? "gabungan" : jmlModal > 0 ? "modal" : "laba",
            p_tanggal: todayIso(), p_bagian: bagian, p_periode: null,
            p_penutupan: penutupan.id, p_pengguna: await getPenggunaId(),
          });
          if (error) throw error;
          setBayar((prev) => ({ ...prev, [key]: { modal: "", laba: "" } }));
          await muat();
          Alert.alert("Pembayaran tercatat", "Mutasi saldo dan rincian pembayaran pengelola tersimpan.");
        } catch (e) { Alert.alert("Gagal", getErrMsg(e, "Gagal mencatat pembayaran pengelola.")); }
        finally { setSaving(false); }
      } },
    ]);
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={warna.primary} />
        <Text style={styles.muted}>Memuat data penutupan...</Text>
      </View>
    );
  }

  if (!penutupan) {
    return (
      <View style={styles.stack}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
        </TouchableOpacity>
        <View style={styles.card}>
          <Text style={styles.value}>Belum ada siklus yang ditutup.</Text>
          <Text style={styles.muted}>
            Kewajiban pembayaran investor muncul setelah siklus dikunci di menu "Tutup siklus".
          </Text>
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Pembayaran Penutupan Siklus</Text>
      <View style={styles.card}>
        <Text style={styles.muted}>Ditutup: {penutupan.ditutup_at.slice(0, 10)}</Text>
        <Text style={styles.muted}>Laba bersih: {formatRupiah(Number(penutupan.laba_bersih))}</Text>
        <Text style={styles.muted}>
          Hak kelompok pemilik modal (40%): {formatRupiah(Number(penutupan.hak_investor_total))} · Pengelola
          (60%): {formatRupiah(Number(penutupan.hak_pengelola_total))}
        </Text>
        <Text style={[styles.muted, { fontSize: 12 }]}>
          Sisa kewajiban = hak akhir − yang sudah diterima sebelum tutup − yang sudah dibayar.
        </Text>
      </View>

      {porsi.map((p) => {
        const sM = sisaModal(p);
        const sL = sisaLaba(p);
        const sT = sisaTotal(p);
        const isOpen = terbuka === p.id;
        const b = bayar[p.id] ?? { modal: "", laba: "" };
        const totalInput = (Number(b.modal.replace(/\D/g, "")) || 0) + (Number(b.laba.replace(/\D/g, "")) || 0);
        return (
          <View key={p.id} style={styles.card}>
            <TouchableOpacity
              onPress={() => setTerbuka(isOpen ? null : p.id)}
              style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.value}>{p.investor_nama}</Text>
                <Text style={styles.muted}>
                  Tunai {formatRupiah(p.setoran)} · aset {formatRupiah(p.kontribusi_non_tunai ?? 0)} · porsi {p.porsi_bps / 100}%
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text
                  style={[
                    styles.muted,
                    { fontWeight: "700", color: sT > 0 ? warna.merah : warna.hijauTua },
                  ]}
                >
                  {sT > 0 ? `Sisa ${formatRupiah(sT)}` : "LUNAS"}
                </Text>
                <Text style={styles.muted}>{isOpen ? "Tutup ▲" : "Bayar ▼"}</Text>
              </View>
            </TouchableOpacity>

            {isOpen ? (
              <View style={{ marginTop: 10, gap: 8 }}>
                <Text style={styles.muted}>
                  Hak modal: {formatRupiah(p.hak_modal)} (sudah terima{" "}
                  {formatRupiah(p.modal_kembali + p.modal_terbayar)}) → sisa{" "}
                  <Text style={{ fontWeight: "700" }}>{formatRupiah(sM)}</Text>
                </Text>
                <Text style={styles.muted}>
                  Hak laba: {formatRupiah(p.hak_laba)} (sudah terima{" "}
                  {formatRupiah(p.bagian_laba + p.laba_terbayar)}) → sisa{" "}
                  <Text style={{ fontWeight: "700" }}>{formatRupiah(sL)}</Text>
                </Text>

                {sM > 0 ? (
                  <>
                    <Text style={styles.label}>Bayar modal (Rp, maks {formatRupiah(sM)})</Text>
                    <TextInput
                      style={styles.input}
                      value={b.modal}
                      onChangeText={(t) =>
                        setBayar((prev) => ({
                          ...prev,
                          [p.id]: { ...b, modal: formatInputRibuan(t) },
                        }))
                      }
                      placeholder={formatRupiah(sM)}
                      keyboardType="numeric"
                    />
                  </>
                ) : null}
                {sL > 0 ? (
                  <>
                    <Text style={styles.label}>Bayar bagian laba (Rp, maks {formatRupiah(sL)})</Text>
                    <TextInput
                      style={styles.input}
                      value={b.laba}
                      onChangeText={(t) =>
                        setBayar((prev) => ({
                          ...prev,
                          [p.id]: { ...b, laba: formatInputRibuan(t) },
                        }))
                      }
                      placeholder={formatRupiah(sL)}
                      keyboardType="numeric"
                    />
                  </>
                ) : null}

                <Text style={styles.label}>Sumber dana · dapat dibagi antara kas/rekening dan cadangan</Text>
                {!(bagianInvestor[p.id] ?? []).length && siklusId ? <RincianSaldoSiklus siklusId={siklusId} akunList={akunList as any} /> : null}
                {(bagianInvestor[p.id] ?? []).length ? <BagianAkun value={bagianInvestor[p.id] ?? []}
                  onChange={(v) => setBagianInvestor((prev) => ({ ...prev, [p.id]: v }))}
                  akun={akunList as any} total={totalInput} izinkanCadangan siklusId={siklusId} /> : <TouchableOpacity style={styles.chip}
                    onPress={() => setBagianInvestor((prev) => ({ ...prev, [p.id]: [bagianBaru(totalInput)] }))}>
                    <Text style={styles.chipText}>Atur akun dan metode pembayaran</Text>
                  </TouchableOpacity>}

                <TouchableOpacity
                  style={[styles.primaryBtn, saving && { backgroundColor: warna.nonaktif }]}
                  onPress={() => bayarInvestor(p)}
                  disabled={saving}
                >
                  <Text style={styles.primaryBtnText}>Catat Pembayaran</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        );
      })}

      <View style={styles.card}>
        <Text style={styles.value}>Pembayaran Pengelola dan Aset Pengelola</Text>
        <Text style={styles.muted}>Hak pengelola 60% dan kontribusi aset pada kelompok 40% dicatat terpisah. Pembayaran mengurangi saldo siklus atau cadangan.</Text>
        {(["pengelola", "aset_pengelola"] as const).map((pihak) => {
          const key = `pihak:${pihak}`;
          const b = bayar[key] ?? { modal: "", laba: "" };
          const sM = sisaPihak(pihak, "modal"); const sL = sisaPihak(pihak, "laba");
          const total = (Number(b.modal.replace(/\D/g, "")) || 0) + (Number(b.laba.replace(/\D/g, "")) || 0);
          if ((pihak === "pengelola" && sL <= 0) || (pihak === "aset_pengelola" && sM + sL <= 0)) return null;
          return <View key={pihak} style={{ gap: 8, marginTop: 10 }}>
            <Text style={styles.value}>{pihak === "pengelola" ? "Pengelola · hak laba 60%" : "Aset Pengelola · kelompok pemilik 40%"}</Text>
            {pihak === "aset_pengelola" && sM > 0 ? <TextInput style={styles.input} keyboardType="numeric" value={b.modal}
              placeholder={`Pengembalian aset · sisa ${formatRupiah(sM)}`}
              onChangeText={(v) => setBayar((prev) => ({ ...prev, [key]: { ...b, modal: formatInputRibuan(v) } }))} /> : null}
            {sL > 0 ? <TextInput style={styles.input} keyboardType="numeric" value={b.laba}
              placeholder={`Bagian laba · sisa ${formatRupiah(sL)}`}
              onChangeText={(v) => setBayar((prev) => ({ ...prev, [key]: { ...b, laba: formatInputRibuan(v) } }))} /> : null}
            {!(bagianPihak[key] ?? []).length && siklusId ? <RincianSaldoSiklus siklusId={siklusId} akunList={akunList as any} /> : null}
            {(bagianPihak[key] ?? []).length ? <BagianAkun value={bagianPihak[key] ?? []}
              onChange={(v) => setBagianPihak((prev) => ({ ...prev, [key]: v }))} akun={akunList as any} total={total} izinkanCadangan siklusId={siklusId} /> :
              <TouchableOpacity style={styles.chip} onPress={() => setBagianPihak((prev) => ({ ...prev, [key]: [bagianBaru(total)] }))}>
                <Text style={styles.chipText}>Atur akun dan metode pembayaran</Text></TouchableOpacity>}
            <TouchableOpacity style={[styles.primaryBtn, saving && { backgroundColor: warna.nonaktif }]} disabled={saving} onPress={() => bayarPihakPengelola(pihak)}>
              <Text style={styles.primaryBtnText}>{saving ? "Menyimpan..." : "Catat pembayaran"}</Text>
            </TouchableOpacity>
          </View>;
        })}
        {pembayaranPengelola.map((r) => <View key={r.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={[styles.muted, { flex: 1 }]}>{r.tanggal} · {r.pihak === "pengelola" ? "Pengelola 60%" : "Aset Pengelola"} · {r.jenis} · {formatRupiah(Number(r.jumlah))} · {r.sumber === "cadangan" ? "cadangan" : `${akunList.find((a) => a.id === r.akun_id)?.nama ?? "akun"} (${r.metode})`}</Text>
          <TouchableOpacity style={styles.chip} onPress={() => cetakKuitansiPihak(r)}><Text style={styles.chipText}>Kuitansi PDF</Text></TouchableOpacity>
        </View>)}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: warna.latar },
  content: { padding: 16, gap: 12 },
  stack: { gap: 12 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 8 },
  backBtn: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: warna.hijauPucat,
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: warna.hijauTua },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: warna.hijauTua },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
    gap: 6,
  },
  value: { fontSize: 16, fontWeight: "700", color: warna.teks },
  muted: { fontSize: 13, color: warna.teksPudar },
  label: { fontSize: 13, fontWeight: "600", color: warna.teksPudar },
  input: {
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    backgroundColor: warna.putih,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: warna.abu_BDBDBD,
    backgroundColor: warna.putih,
  },
  chipActive: { backgroundColor: warna.hijau, borderColor: warna.hijau },
  chipText: { fontSize: 13, color: warna.teksLembut },
  chipTextActive: { color: warna.putih, fontWeight: "700" },
  primaryBtn: {
    minHeight: 44,
    backgroundColor: warna.hijauTua,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    marginTop: 4,
  },
  primaryBtnText: { color: warna.putih, fontSize: 15, fontWeight: "700" },
});
