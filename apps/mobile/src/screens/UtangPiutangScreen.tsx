import React, { useCallback, useEffect, useState } from "react";
import { warna } from "../lib/tema";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { hitungSemuaSaldoAkun, validasiSaldoAkun, type SaldoAkun } from "../lib/akun";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { muatLokasiCadangan } from "../lib/cadangan";
import { getErrMsg, getPenggunaId, makeUuid, todayIso, waLink } from "../lib/utils";
import { konfirmasiSimpan, tampilkanError } from "../lib/konfirmasi";
import { salinTautan } from "../lib/salinTautan";

interface PiutangItem {
  id: string;
  pembeli: string;
  jumlah: number;
  status: "belum" | "lunas";
  tanggal_bayar: string | null;
  jatuh_tempo: string | null;
  siklus_id: string | null;
  siklusNama: string | null;
  terbayar: number;
  riwayat: CicilanItem[];
}

interface CicilanItem {
  id: string;
  tanggal: string;
  jumlah: number;
  metode: string | null;
  akunNama: string | null;
  sumber: string;
  keterangan: string | null;
}

interface UpahItem {
  id: string;
  pekerja_id: string;
  pekerjaNama: string;
  siklusId: string | null;
  siklusNama: string | null;
  tanggal: string;
  kegiatan: string | null;
  jumlah_hari: number;
  upah: number;
  terbayar: number;
  status_bayar: "belum" | "lunas";
  ttd_pekerja: string | null;
  slip_pembayaran_id: string | null;
  dibayar_at: string | null;
  slipToken: string | null;
  slipStatusTtd: string | null;
  pekerjaNoHp: string | null;
}

interface PiuPart {
  jumlahStr: string;
  metode: "tunai" | "transfer";
  akunId: string | null;
  sumber: "akun" | "cadangan";
}

interface TalanganItem {
  id: string;
  pemberi: string;
  siklusId: string | null;
  siklusNama: string | null;
  tanggal: string;
  jumlah: number;
  tujuan: string;
  status: "belum_lunas" | "lunas";
  tanggal_lunas: string | null;
  terbayar: number;
}

interface UtangItem {
  id: string;
  pihak: string;
  siklusId: string | null;
  siklusNama: string | null;
  tanggal: string;
  jenis: "sewa_mesin" | "pembelian" | "jasa" | "lainnya";
  barang_jasa: string | null;
  jumlah: number;
  keterangan: string | null;
  status: "belum_lunas" | "lunas";
  tanggal_lunas: string | null;
  terbayar: number;
  riwayat: CicilanItem[];
}

const UTANG_JENIS_LABEL: Record<UtangItem["jenis"], string> = {
  sewa_mesin: "Sewa Mesin",
  pembelian: "Pembelian",
  jasa: "Jasa",
  lainnya: "Lainnya",
};

function PartEditor({
  parts,
  onChange,
  akunList,
  akunDefault,
  denganCadangan = false,
}: {
  parts: PiuPart[];
  onChange: (next: PiuPart[]) => void;
  akunList: SaldoAkun[];
  akunDefault: (m: "tunai" | "transfer") => string | null;
  denganCadangan?: boolean;
}) {
  return (
    <>
      {parts.map((part, idx) => (
        <View key={idx} style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: warna.garis, gap: 6 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={[styles.muted, { fontWeight: "700" }]}>Pembayaran {idx + 1}</Text>
            {parts.length > 1 ? (
              <TouchableOpacity onPress={() => onChange(parts.filter((_, i) => i !== idx))}>
                <Text style={{ color: warna.merah, fontWeight: "700", fontSize: 13 }}>Hapus</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <TextInput
            style={styles.input}
            value={part.jumlahStr}
            onChangeText={(t) =>
              onChange(parts.map((p, i) => (i === idx ? { ...p, jumlahStr: formatInputRibuan(t) } : p)))
            }
            placeholder="Jumlah (Rp)"
            keyboardType="numeric"
          />
          {denganCadangan ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(["akun", "cadangan"] as const).map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[
                    styles.secondaryBtn,
                    { flex: 1 },
                    (part.sumber ?? "akun") === s && { backgroundColor: warna.hijauGelap, borderColor: warna.hijauGelap },
                  ]}
                  onPress={() =>
                    onChange(
                      parts.map((p, i) =>
                        i === idx
                          ? s === "cadangan"
                            ? { ...p, sumber: "cadangan", akunId: null }
                            : { ...p, sumber: "akun", akunId: p.akunId ?? akunDefault(p.metode) }
                          : p,
                      ),
                    )
                  }
                >
                  <Text
                    style={[
                      styles.secondaryBtnText,
                      (part.sumber ?? "akun") === s && { color: warna.putih },
                    ]}
                  >
                    {s === "cadangan" ? "Cadangan" : "Akun"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
          {(part.sumber ?? "akun") === "cadangan" ? (
            <View>
              <Text style={styles.muted}>Pilih akun tempat cadangan disimpan.</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {akunList.map((a) => <TouchableOpacity key={a.id} style={styles.secondaryBtn}
                  onPress={() => onChange(parts.map((p, i) => i === idx ? { ...p, akunId: a.id } : p))}>
                  <Text style={styles.secondaryBtnText}>{part.akunId === a.id ? "✓ " : ""}{a.nama}</Text>
                </TouchableOpacity>)}
              </View>
            </View>
          ) : (
            <>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {(["tunai", "transfer"] as const).map((m) => (
                  <TouchableOpacity
                    key={m}
                    style={[
                      styles.secondaryBtn,
                      { flex: 1 },
                      part.metode === m && { backgroundColor: warna.hijauGelap, borderColor: warna.hijauGelap },
                    ]}
                    onPress={() =>
                      onChange(
                        parts.map((p, i) =>
                          i === idx ? { ...p, metode: m, akunId: akunDefault(m) } : p,
                        ),
                      )
                    }
                  >
                    <Text style={[styles.secondaryBtnText, part.metode === m && { color: warna.putih }]}>
                      {m === "tunai" ? "Tunai" : "Transfer"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {akunList.length > 0 ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {akunList.map((a) => (
                    <TouchableOpacity
                      key={a.id}
                      style={[
                        styles.secondaryBtn,
                        { paddingHorizontal: 12, minHeight: 36 },
                        part.akunId === a.id && { backgroundColor: warna.hijauGelap, borderColor: warna.hijauGelap },
                      ]}
                      onPress={() => onChange(parts.map((p, i) => (i === idx ? { ...p, akunId: a.id } : p)))}
                    >
                      <Text style={[styles.secondaryBtnText, part.akunId === a.id && { color: warna.putih }]}>
                        {a.nama}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
            </>
          )}
        </View>
      ))}
    </>
  );
}

function RiwayatCicilan({ items, judul, total, terbayar }: { items: CicilanItem[]; judul: string; total: number; terbayar: number }) {
  const [terbuka, setTerbuka] = useState(false);
  if (items.length === 0) return null;
  return (
    <>
      <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 10 }]} onPress={() => setTerbuka(true)}>
        <Text style={styles.secondaryBtnText}>Lihat riwayat cicilan ({items.length})</Text>
      </TouchableOpacity>
      <Modal visible={terbuka} transparent animationType="slide" onRequestClose={() => setTerbuka(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: "85%" }]}>
            <Text style={styles.sectionTitle}>{judul}</Text>
            <Text style={styles.muted}>Tagihan {formatRupiah(total)} · Terbayar {formatRupiah(terbayar)} · Sisa {formatRupiah(Math.max(0, total - terbayar))}</Text>
            <ScrollView style={{ marginTop: 8 }}>
              {items.map((item, i) => (
                <View key={item.id} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: warna.sage_D9E2D9 }}>
                  <Text style={{ color: warna.hijauGelap, fontWeight: "700" }}>Cicilan {i + 1} · {formatRupiah(item.jumlah)}</Text>
                  <Text style={styles.muted}>Tanggal: {item.tanggal}</Text>
                  <Text style={styles.muted}>Sumber: {item.sumber}</Text>
                  {item.metode ? <Text style={styles.muted}>Metode: {item.metode}</Text> : null}
                  {item.akunNama ? <Text style={styles.muted}>Akun: {item.akunNama}</Text> : null}
                  {item.keterangan ? <Text style={styles.muted}>Catatan: {item.keterangan}</Text> : null}
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 10 }]} onPress={() => setTerbuka(false)}>
              <Text style={styles.secondaryBtnText}>Tutup riwayat</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

export default function UtangPiutangScreen({ onBack, siklusId }: { onBack: () => void; siklusId?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [piutang, setPiutang] = useState<PiutangItem[]>([]);
  const [upah, setUpah] = useState<UpahItem[]>([]);
  const [talangan, setTalangan] = useState<TalanganItem[]>([]);
  const [piuTarget, setPiuTarget] = useState<PiutangItem | null>(null);
  const [piuParts, setPiuParts] = useState<PiuPart[]>([]);
  const [slipAkunId, setSlipAkunId] = useState<string | null>(null);
  const [akunList, setAkunList] = useState<SaldoAkun[]>([]);
  const [terpilih, setTerpilih] = useState<Set<string>>(new Set());
  const [slipItems, setSlipItems] = useState<UpahItem[] | null>(null);
  const [slipBayar, setSlipBayar] = useState<Record<string, string>>({});
  const [slipTersimpan, setSlipTersimpan] = useState<{ token: string; nama: string; total: number; noHp: string | null } | null>(null);
  const [metodeBayar, setMetodeBayar] = useState<"tunai" | "transfer">("tunai");
  const [sumberDana, setSumberDana] = useState<"kas" | "cadangan">("kas");
  const [talTarget, setTalTarget] = useState<TalanganItem | null>(null);
  const [talParts, setTalParts] = useState<PiuPart[]>([]);
  const [utang, setUtang] = useState<UtangItem[]>([]);
  const [utangTarget, setUtangTarget] = useState<UtangItem | null>(null);
  const [utangParts, setUtangParts] = useState<PiuPart[]>([]);
  const [utangAdminStr, setUtangAdminStr] = useState("");
  const [utangAdminAkunId, setUtangAdminAkunId] = useState<string | null>(null);
  const [showCatatUtang, setShowCatatUtang] = useState(false);
  const [cuPihak, setCuPihak] = useState("");
  const [cuJenis, setCuJenis] = useState<UtangItem["jenis"]>("jasa");
  const [cuBarang, setCuBarang] = useState("");
  const [cuJumlahStr, setCuJumlahStr] = useState("");
  const [cuKet, setCuKet] = useState("");
  const [cariPekerja, setCariPekerja] = useState("");
  const [saving, setSaving] = useState(false);

  function toggleItem(id: string) {
    setTerpilih((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSemua(items: UpahItem[]) {
    const belumIds = items.filter((i) => i.status_bayar === "belum").map((i) => i.id);
    const semuaSudah = belumIds.every((id) => terpilih.has(id));
    setTerpilih((prev) => {
      const next = new Set(prev);
      for (const id of belumIds) {
        if (semuaSudah) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  const muatData = useCallback(async () => {
    setLoading(true);
    hitungSemuaSaldoAkun()
      .then(setAkunList)
      .catch(() => setAkunList([]));
    try {
      // Ambil semua pekerja dari semua siklus
      const { data: pekData } = await supabase
        .from("pekerja")
        .select("id, nama, siklus_id, no_hp")
        .is("deleted_at", null);
      const pekIds = (pekData ?? []).map((p) => p.id);

      // Ambil semua siklus untuk nama
      const { data: siklusData } = await supabase
        .from("siklus")
        .select("id, nama")
        .is("ditutup_at", null);
      const siklusMap = new Map((siklusData ?? []).map((s) => [s.id, s.nama ?? "Siklus"]));
      const pekMap = new Map((pekData ?? []).map((p) => [p.id, { nama: p.nama ?? "Pekerja", siklusId: p.siklus_id, noHp: p.no_hp ?? null }]));

      const [{ data: piuData }, { data: absData }, { data: talData }, { data: slipData }, { data: pelData }, { data: kkData }, { data: utangData }, { data: utangPelData }, { data: piuMasuk }, { data: utangCadKeluar }, { data: akunRiwayat }] =
        await Promise.all([
          supabase
            .from("penjualan_piutang")
            .select("id, siklus_id, pembeli, jumlah, status, tanggal_bayar, jatuh_tempo")
            .order("status", { ascending: true })
            .order("created_at", { ascending: false })
            .limit(50),
          pekIds.length > 0
            ? supabase
                .from("v_absensi_aktif")
                .select("id, pekerja_id, tanggal, kegiatan, jumlah_hari, upah, terbayar, status_bayar, ttd_pekerja, slip_pembayaran_id, dibayar_at")
                .in("pekerja_id", pekIds)
                .order("status_bayar", { ascending: true })
                .order("tanggal", { ascending: false })
                .limit(100)
            : Promise.resolve({ data: [] }),
          supabase
            .from("talangan")
            .select("id, pemberi, siklus_id, tanggal, jumlah, tujuan, status, tanggal_lunas")
            .order("status", { ascending: true })
            .order("tanggal", { ascending: false })
            .limit(50),
          supabase
            .from("slip_pembayaran")
            .select("id, token_akses, status_ttd")
            .is("deleted_at", null)
            .limit(200),
          supabase
            .from("penjualan_piutang_pelunasan")
            .select("id, piutang_id, tanggal, jumlah, metode, keterangan")
            .is("deleted_at", null),
          supabase
            .from("kas_keluar")
            .select("referensi_id, jumlah")
            .eq("tujuan", "talangan")
            .is("deleted_at", null),
          supabase
            .from("utang")
            .select("id, siklus_id, tanggal, pihak, jenis, barang_jasa, jumlah, keterangan, status, tanggal_lunas")
            .is("deleted_at", null)
            .order("status", { ascending: true })
            .order("tanggal", { ascending: false })
            .limit(50),
          supabase
            .from("utang_pelunasan")
            .select("id, utang_id, tanggal, jumlah, metode, akun_id, keterangan")
            .is("deleted_at", null),
          supabase.from("kas_masuk").select("referensi_id, akun_id").eq("sumber", "piutang").is("deleted_at", null),
          supabase.from("kas_keluar").select("referensi_id, akun_id").eq("tujuan", "pelunasan_utang").is("deleted_at", null),
          supabase.from("akun_dana").select("id, nama").is("deleted_at", null),
        ]);

      const akunNamaMap = new Map((akunRiwayat ?? []).map((a) => [a.id, a.nama ?? "Akun"]));
      const piuAkunMap = new Map((piuMasuk ?? []).map((p) => [p.referensi_id, p.akun_id]));
      const utangCadAkunMap = new Map((utangCadKeluar ?? []).map((p) => [p.referensi_id, p.akun_id]));

      const slipMap = new Map(
        (slipData ?? []).map((s) => [s.id, { token: s.token_akses, status: s.status_ttd }]),
      );

      const terbayarMap = new Map<string, number>();
      const riwayatPiutang = new Map<string, CicilanItem[]>();
      for (const pl of pelData ?? []) {
        terbayarMap.set(pl.piutang_id, (terbayarMap.get(pl.piutang_id) ?? 0) + Number(pl.jumlah));
        const akunId = piuAkunMap.get(pl.id);
        const list = riwayatPiutang.get(pl.piutang_id) ?? [];
        list.push({ id: pl.id, tanggal: pl.tanggal, jumlah: Number(pl.jumlah), metode: pl.metode,
          akunNama: akunId ? (akunNamaMap.get(akunId) ?? "Akun tidak dikenal") : null,
          sumber: "Uang masuk", keterangan: pl.keterangan ?? null });
        riwayatPiutang.set(pl.piutang_id, list);
      }
      setPiutang(
        (piuData ?? []).map((p) => ({
          id: p.id,
          pembeli: p.pembeli,
          jumlah: Number(p.jumlah),
          status: p.status,
          tanggal_bayar: p.tanggal_bayar,
          jatuh_tempo: p.jatuh_tempo ?? null,
          siklus_id: p.siklus_id ?? null,
          siklusNama: p.siklus_id ? (siklusMap.get(p.siklus_id) ?? null) : null,
          terbayar: terbayarMap.get(p.id) ?? 0,
          riwayat: (riwayatPiutang.get(p.id) ?? []).sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
        })),
      );
      setUpah(
        (absData ?? []).map((a) => {
          const pek = pekMap.get(a.pekerja_id);
          const siklusId = pek?.siklusId ?? null;
          return {
            id: a.id,
            pekerja_id: a.pekerja_id,
            pekerjaNama: pek?.nama ?? "Pekerja",
            siklusId,
            siklusNama: siklusId ? (siklusMap.get(siklusId) ?? null) : null,
            tanggal: a.tanggal,
            kegiatan: a.kegiatan,
            jumlah_hari: Number(a.jumlah_hari),
            upah: Number(a.upah),
            terbayar: Number((a as any).terbayar ?? 0),
            status_bayar: a.status_bayar,
            ttd_pekerja: a.ttd_pekerja ?? null,
            slip_pembayaran_id: a.slip_pembayaran_id ?? null,
            dibayar_at: a.dibayar_at ?? null,
            slipToken: a.slip_pembayaran_id ? (slipMap.get(a.slip_pembayaran_id)?.token ?? null) : null,
            slipStatusTtd: a.slip_pembayaran_id ? (slipMap.get(a.slip_pembayaran_id)?.status ?? null) : null,
            pekerjaNoHp: pek?.noHp ?? null,
          };
        }),
      );
      const terbayarTalMap = new Map<string, number>();
      for (const k of kkData ?? []) {
        if (!k.referensi_id) continue;
        terbayarTalMap.set(k.referensi_id, (terbayarTalMap.get(k.referensi_id) ?? 0) + Number(k.jumlah));
      }
      setTalangan(
        (talData ?? []).map((t) => ({
          id: t.id,
          pemberi: t.pemberi,
          siklusId: t.siklus_id,
          siklusNama: t.siklus_id ? (siklusMap.get(t.siklus_id) ?? null) : null,
          tanggal: t.tanggal,
          jumlah: Number(t.jumlah),
          tujuan: t.tujuan,
          status: t.status,
          tanggal_lunas: t.tanggal_lunas,
          terbayar: terbayarTalMap.get(t.id) ?? 0,
        })),
      );
      const terbayarUtangMap = new Map<string, number>();
      const riwayatUtang = new Map<string, CicilanItem[]>();
      for (const up of utangPelData ?? []) {
        terbayarUtangMap.set(up.utang_id, (terbayarUtangMap.get(up.utang_id) ?? 0) + Number(up.jumlah));
        const akunId = up.akun_id ?? utangCadAkunMap.get(up.id) ?? null;
        const list = riwayatUtang.get(up.utang_id) ?? [];
        list.push({ id: up.id, tanggal: up.tanggal, jumlah: Number(up.jumlah), metode: up.metode,
          akunNama: akunId ? (akunNamaMap.get(akunId) ?? "Akun tidak dikenal") : null,
          sumber: up.akun_id ? "Kas / rekening" : "Cadangan", keterangan: up.keterangan ?? null });
        riwayatUtang.set(up.utang_id, list);
      }
      setUtang(
        (utangData ?? []).map((u) => ({
          id: u.id,
          pihak: u.pihak,
          siklusId: u.siklus_id,
          siklusNama: u.siklus_id ? (siklusMap.get(u.siklus_id) ?? null) : null,
          tanggal: u.tanggal,
          jenis: (u.jenis as UtangItem["jenis"]) ?? "lainnya",
          barang_jasa: u.barang_jasa ?? null,
          jumlah: Number(u.jumlah),
          keterangan: u.keterangan ?? null,
          status: u.status,
          tanggal_lunas: u.tanggal_lunas ?? null,
          terbayar: terbayarUtangMap.get(u.id) ?? 0,
          riwayat: (riwayatUtang.get(u.id) ?? []).sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
        })),
      );
    } catch (e) {
      Alert.alert("Gagal memuat", getErrMsg(e, "Gagal memuat data utang & piutang."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muatData();
  }, [muatData]);

  function akunDefault(metode: "tunai" | "transfer"): string | null {
    const jenisDicari = metode === "transfer" ? "bank" : "kas";
    return (
      akunList.find((a) => a.jenis === jenisDicari)?.id ??
      akunList.find((a) => a.jenis === "kas")?.id ??
      akunList[0]?.id ??
      null
    );
  }

  function partBaru(jumlah: number, metode: "tunai" | "transfer" = "tunai"): PiuPart {
    return { jumlahStr: formatInputRibuan(String(jumlah)), metode, akunId: akunDefault(metode), sumber: "akun" };
  }

  async function saldoCadanganTerakhir(sid: string): Promise<number> {
    const { data } = await supabase
      .from("cadangan_mutasi")
      .select("saldo_sesudah")
      .eq("siklus_id", sid)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return Number(data?.saldo_sesudah ?? 0);
  }

  async function catatKeluarCadangan(sid: string, jumlah: number, keterangan: string, penggunaId: string | null, akunId: string) {
    const { error } = await supabase.rpc("catat_penarikan_cadangan", {
      p_siklus: sid, p_akun: akunId, p_jumlah: jumlah, p_tanggal: todayIso(),
      p_periode: null, p_keterangan: keterangan, p_pengguna: penggunaId,
    });
    if (error) throw error;
  }

  /** Validasi bagian 'cadangan' butuh siklus & saldo mencukupi. Mengembalikan pesan error atau null. */
  async function validasiBagianCadangan(
    parts: { jumlah: number; sumber?: string; akunId?: string | null }[],
    sid: string | null,
  ): Promise<string | null> {
    const totalCad = parts.filter((p) => p.sumber === "cadangan").reduce((a, p) => a + p.jumlah, 0);
    if (totalCad <= 0) return null;
    if (!sid) {
      return "Pembayaran dari cadangan membutuhkan data siklus — catatan ini tidak tertaut ke siklus.";
    }
    const perAkun = new Map<string, number>();
    for (const p of parts.filter((p) => p.sumber === "cadangan")) {
      if (!p.akunId) return "Pilih akun tempat cadangan disimpan.";
      perAkun.set(p.akunId, (perAkun.get(p.akunId) ?? 0) + p.jumlah);
    }
    const { ringkasan } = await muatLokasiCadangan(sid);
    if (!ringkasan.lengkap || [...perAkun].some(([id, nilai]) => (ringkasan.perAkun[id] ?? 0) < nilai
      || (akunList.find((a) => a.id === id)?.saldo ?? 0) < nilai)) {
      return "Lengkapi lokasi cadangan di Periode dan pilih akun dengan saldo yang cukup.";
    }
    const saldoCad = await saldoCadanganTerakhir(sid);
    if (totalCad > saldoCad) {
      return `Saldo cadangan ${formatRupiah(saldoCad)} tidak cukup untuk bagian cadangan ${formatRupiah(totalCad)}.`;
    }
    return null;
  }


  function bukaBayarPiutang(p: PiutangItem) {
    const sisa = p.jumlah - p.terbayar;
    setPiuTarget(p);
    setPiuParts([partBaru(sisa)]);
  }

  async function simpanPelunasanPiutang() {
    if (!piuTarget) return;
    const sisa = piuTarget.jumlah - piuTarget.terbayar;
    const parts = piuParts
      .map((p) => ({ ...p, jumlah: Number(p.jumlahStr.replace(/\D/g, "") || "0") }))
      .filter((p) => p.jumlah > 0);
    const totalBayar = parts.reduce((a, b) => a + b.jumlah, 0);
    if (parts.length === 0 || totalBayar <= 0) {
      Alert.alert("Validasi", "Isi minimal satu jumlah pembayaran lebih dari 0.");
      return;
    }
    if (totalBayar > sisa) {
      Alert.alert("Validasi", `Total melebihi sisa tagihan (${formatRupiah(sisa)}).`);
      return;
    }
    const ringkasanBayar = parts
      .map((p) => `${formatRupiah(p.jumlah)} via ${p.metode}${p.akunId ? ` · ${akunList.find((a) => a.id === p.akunId)?.nama ?? "-"}` : ""}`)
      .join("\n");
    konfirmasiSimpan(
      `Pelunasan Piutang — ${piuTarget.pembeli}`,
      `Tagihan: ${formatRupiah(piuTarget.jumlah)} · Terbayar: ${formatRupiah(piuTarget.terbayar)} · Sisa: ${formatRupiah(sisa)}\n\nPembayaran:\n${ringkasanBayar}\n\nTotal dibayar: ${formatRupiah(totalBayar)}${sisa - totalBayar <= 0 ? "\n→ Status jadi LUNAS" : `\n→ Sisa setelah ini: ${formatRupiah(sisa - totalBayar)}`}`,
      async () => {
    try {
      const penggunaId = await getPenggunaId();
      const { error } = await supabase.rpc("catat_pelunasan_piutang_akun", {
        p_piutang: piuTarget.id, p_tanggal: todayIso(), p_pengguna: penggunaId,
        p_bagian: parts.map(p => ({ jumlah: p.jumlah, metode: p.metode, akun_id: p.akunId })),
      });
      if (error) throw error;
      setPiuTarget(null);
      await muatData();
    } catch (e) {
      tampilkanError("Gagal mencatat pelunasan piutang", getErrMsg(e, "Pelunasan piutang belum tersimpan."));
    }
      },
    );
  }

  async function buatSlip() {
    const targets = slipItems ?? [];
    if (targets.length === 0) return;
    const siklusSlip = targets[0].siklusId;
    if (!siklusSlip || targets.some((t) => t.siklusId !== siklusSlip)) {
      Alert.alert("Pilih catatan satu siklus", "Satu slip upah harus berisi catatan dari satu siklus yang sama. Pilih catatan upah yang siklusnya sama agar biaya dan saldonya tercatat pada siklus yang benar.");
      return;
    }
    const bayarPerItem = targets.map((t) => ({
      item: t,
      bayar: Number((slipBayar[t.id] ?? "").replace(/\D/g, "") || "0"),
    }));
    const invalid = bayarPerItem.find((b) => b.bayar <= 0 || b.bayar > sisaUpah(b.item));
    if (invalid) {
      Alert.alert(
        "Validasi",
        `Nominal bayar untuk ${invalid.item.tanggal} ${invalid.item.kegiatan ?? ""} harus antara Rp1 dan ${formatRupiah(sisaUpah(invalid.item))}.`,
      );
      return;
    }
    const totalBayarSlip = bayarPerItem.reduce((a, b) => a + b.bayar, 0);
    if (sumberDana === "cadangan") {
      if (!slipAkunId || bayarPerItem.some((b) => !b.item.siklusId)) {
        Alert.alert("Validasi", "Pilih akun cadangan dan pastikan semua upah terkait siklus.");
        return;
      }
      const perSiklus = new Map<string, number>();
      for (const b of bayarPerItem) {
        const id = b.item.siklusId!;
        perSiklus.set(id, (perSiklus.get(id) ?? 0) + b.bayar);
      }
      try {
        for (const [id, jumlah] of perSiklus) {
          const pesan = await validasiBagianCadangan([{ sumber: "cadangan", akunId: slipAkunId, jumlah }], id);
          if (pesan) { Alert.alert("Periksa cadangan", pesan); return; }
        }
        if ((akunList.find((a) => a.id === slipAkunId)?.saldo ?? 0) < totalBayarSlip) {
          Alert.alert("Saldo tidak cukup", "Saldo akun tidak cukup untuk seluruh slip.");
          return;
        }
      } catch (e) {
        Alert.alert("Gagal memeriksa cadangan", getErrMsg(e, "Muat ulang lokasi cadangan."));
        return;
      }
    }
    const adaParsial = bayarPerItem.some((b) => b.bayar < sisaUpah(b.item));
    const rincianRingkas = bayarPerItem
      .map(
        (b) =>
          `${b.item.tanggal} · ${b.item.kegiatan ?? "-"}: ${formatRupiah(b.bayar)}${b.bayar < sisaUpah(b.item) ? " (sebagian)" : ""}`,
      )
      .join("\n");
    konfirmasiSimpan(
      "Buat Slip Pembayaran Upah",
      `Pekerja: ${targets[0].pekerjaNama}\nJumlah catatan: ${targets.length}\nTotal dibayar: ${formatRupiah(totalBayarSlip)}${adaParsial ? " (ada pembayaran sebagian)" : ""}\nMetode: ${metodeBayar.toUpperCase()}\nSumber dana: ${sumberDana}${slipAkunId ? ` · ${akunList.find((a) => a.id === slipAkunId)?.nama ?? ""}` : ""}\n\n${rincianRingkas}`,
      async () => {
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const rincian = bayarPerItem.map((b) => ({
        absensi_id: b.item.id,
        tanggal: b.item.tanggal,
        kegiatan: b.item.kegiatan,
        jumlah_hari: b.item.jumlah_hari,
        upah: b.item.upah,
        terbayar_sebelum: b.item.terbayar,
        dibayar: b.bayar,
        sisa_setelah: sisaUpah(b.item) - b.bayar,
      }));

      const pengeluaran = [{
        id: makeUuid(),
        siklus_id: siklusSlip,
        tanggal: todayIso(),
        kategori: "tenaga_kerja",
        barang_jasa: `Pelunasan Upah ${targets[0].pekerjaNama} (${targets.length} catatan, slip, ${metodeBayar.toUpperCase()})${adaParsial ? " [sebagian]" : ""}`,
        total: totalBayarSlip,
        sumber_dana: sumberDana === "cadangan" ? "cadangan" : "kas",
        akun_id: slipAkunId,
        metode: metodeBayar,
        status_anggaran: "dalam_pagu",
        created_by: penggunaId,
      }];
      const { data: hasil, error } = await supabase.rpc("bayar_upah_terpadu", {
        p_slip: {
          pekerja_id: targets[0].pekerja_id,
          nama_pekerja: targets[0].pekerjaNama,
          siklus_id: siklusSlip,
          total_upah: totalBayarSlip,
          jumlah_catatan: targets.length,
          rincian,
          metode_bayar: metodeBayar,
          sumber_dana: sumberDana,
          created_by: penggunaId,
        },
        p_pembayaran: bayarPerItem.map((b) => ({ absensi_id: b.item.id, dibayar: b.bayar })),
        p_pengeluaran: pengeluaran,
      });
      if (error) throw error;
      const slipBaru = Array.isArray(hasil) ? hasil[0] : hasil;
      if (!slipBaru?.token_akses) throw new Error("Slip tersimpan tanpa token tanda tangan. Muat ulang sebelum mencoba lagi.");

      setSlipTersimpan({
        token: slipBaru.token_akses,
        nama: targets[0].pekerjaNama,
        total: totalBayarSlip,
        noHp: targets[0].pekerjaNoHp,
      });
      setTerpilih(new Set());
      setSlipItems(null);
      await muatData();
    } catch (e) {
      Alert.alert("Gagal", getErrMsg(e, "Gagal membuat slip pembayaran."));
    } finally {
      setSaving(false);
    }
      },
    );
  }

  function bagikanLinkNota(token: string, nama: string, noHp: string | null = null) {
    const link = `https://quinergamer1-jpg.github.io/cabai-manager/?nota=${token}`;
    const teks = `Halo ${nama}, ini nota pembayaran upah Anda. Buka link, periksa rincian, lalu tanda tangani sebagai bukti sudah menerima uang: ${link}`;
    const wa = waLink(noHp, teks);
    const tombol: { text: string; onPress?: () => void; style?: "cancel" }[] = [
      { text: "Batal", style: "cancel" },
      {
        text: "Telegram",
        onPress: () =>
          void Linking.openURL(
            `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(teks)}`,
          ),
      },
    ];
    if (wa) {
      tombol.splice(1, 0, { text: "WhatsApp", onPress: () => void Linking.openURL(wa) });
    }
    Alert.alert("Kirim Link Nota", `Pilih cara mengirim ke ${nama}:`, tombol);
  }

  function bukaLunasiTalangan(t: TalanganItem) {
    const sisa = Number(t.jumlah) - t.terbayar;
    setTalTarget(t);
    setTalParts([partBaru(Math.max(0, sisa))]);
  }

  function partsAngka(parts: PiuPart[]) {
    return parts
      .map((p) => ({ ...p, jumlah: Number(p.jumlahStr.replace(/\D/g, "") || "0") }))
      .filter((p) => p.jumlah > 0);
  }

  function ringkasanParts(parts: { jumlah: number; metode: string; akunId: string | null; sumber?: string }[]) {
    return parts
      .map(
        (p) =>
          `${formatRupiah(p.jumlah)} via ${p.sumber === "cadangan" ? "Cadangan" : p.metode}${p.sumber !== "cadangan" && p.akunId ? ` · ${akunList.find((a) => a.id === p.akunId)?.nama ?? "-"}` : ""}`,
      )
      .join("\n");
  }

  async function simpanLunasiTalangan() {
    const t = talTarget;
    if (!t) return;
    const sisa = Number(t.jumlah) - t.terbayar;
    const parts = partsAngka(talParts);
    const totalBayar = parts.reduce((a, b) => a + b.jumlah, 0);
    if (parts.length === 0 || totalBayar <= 0) {
      Alert.alert("Validasi", "Isi minimal satu jumlah pembayaran lebih dari 0.");
      return;
    }
    if (totalBayar > sisa) {
      Alert.alert("Validasi", `Total melebihi sisa tagihan (${formatRupiah(sisa)}).`);
      return;
    }
    const errCad = await validasiBagianCadangan(parts, t.siklusId ?? siklusId ?? null);
    if (errCad) {
      Alert.alert("Validasi", errCad);
      return;
    }
    konfirmasiSimpan(
      `Pelunasan Talangan — ${t.pemberi}`,
      `Total: ${formatRupiah(Number(t.jumlah))} · Terbayar: ${formatRupiah(t.terbayar)} · Sisa: ${formatRupiah(sisa)}\n\nPembayaran:\n${ringkasanParts(parts)}\n\nTotal dibayar: ${formatRupiah(totalBayar)}${sisa - totalBayar <= 0 ? "\n→ Status jadi LUNAS" : `\n→ Sisa setelah ini: ${formatRupiah(sisa - totalBayar)}`}`,
      async () => {
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const { error } = await supabase.rpc("bayar_talangan_terpadu", {
        p_talangan: t.id, p_tanggal: todayIso(), p_pengguna: penggunaId,
        p_bagian: parts.map(p => ({ jumlah: p.jumlah, sumber: p.sumber ?? "kas",
          metode: p.metode, akun_id: p.akunId })),
      });
      if (error) throw error;
      setTalTarget(null);
      await muatData();
    } catch (e) {
      tampilkanError("Gagal mencatat pembayaran talangan", getErrMsg(e, "Pembayaran talangan belum tersimpan."));
    } finally {
      setSaving(false);
    }
      },
    );
  }

  function bukaBayarUtang(u: UtangItem) {
    const sisa = u.jumlah - u.terbayar;
    setUtangTarget(u);
    setUtangAdminStr("");
    setUtangAdminAkunId(null);
    setUtangParts([partBaru(Math.max(0, sisa))]);
  }

  async function simpanPelunasanUtang() {
    const u = utangTarget;
    if (!u) return;
    const sisa = u.jumlah - u.terbayar;
    const parts = partsAngka(utangParts);
    const totalBayar = parts.reduce((a, b) => a + b.jumlah, 0);
    const admin = Number(utangAdminStr.replace(/\D/g, "") || "0");
    if (parts.length === 0 || totalBayar <= 0) {
      Alert.alert("Validasi", "Isi minimal satu jumlah pembayaran lebih dari 0.");
      return;
    }
    if (totalBayar > sisa) {
      Alert.alert("Validasi", `Total melebihi sisa tagihan (${formatRupiah(sisa)}).`);
      return;
    }
    const errCad = await validasiBagianCadangan(parts, u.siklusId ?? siklusId ?? null);
    if (errCad) {
      Alert.alert("Validasi", errCad);
      return;
    }
    const totalPerAkun = new Map<string, number>();
    for (const part of parts) {
      if (part.sumber === "cadangan" || !part.akunId) continue;
      totalPerAkun.set(part.akunId, (totalPerAkun.get(part.akunId) ?? 0) + part.jumlah);
    }
    if (admin > 0) {
      if (!utangAdminAkunId) {
        Alert.alert("Validasi", "Pilih akun yang membayar biaya admin.");
        return;
      }
      totalPerAkun.set(utangAdminAkunId, (totalPerAkun.get(utangAdminAkunId) ?? 0) + admin);
    }
    for (const [akunId, nominal] of totalPerAkun) {
      const cek = validasiSaldoAkun(akunList.find((a) => a.id === akunId), nominal);
      if (!cek.ok) {
        Alert.alert("Saldo tidak cukup", cek.pesan);
        return;
      }
    }
    const labelJenis = UTANG_JENIS_LABEL[u.jenis] ?? u.jenis;
    konfirmasiSimpan(
      `Pelunasan Utang — ${u.pihak}`,
      `Jenis: ${labelJenis}${u.barang_jasa ? ` · ${u.barang_jasa}` : ""}\nTagihan: ${formatRupiah(u.jumlah)} · Terbayar: ${formatRupiah(u.terbayar)} · Sisa: ${formatRupiah(sisa)}\n\nPembayaran:\n${ringkasanParts(parts)}\nPelunasan: ${formatRupiah(totalBayar)}\nAdmin: ${formatRupiah(admin)}${sisa - totalBayar <= 0 ? "\n→ Status jadi LUNAS" : `\n→ Sisa setelah ini: ${formatRupiah(sisa - totalBayar)}`}`,
      async () => {
    setSaving(true);
    try {
      const penggunaId = await getPenggunaId();
      const { error } = await supabase.rpc("catat_pelunasan_utang_terpadu", {
        p_utang: u.id,
        p_tanggal: todayIso(),
        p_bagian: parts.map((part) => ({
          jumlah: part.jumlah,
          metode: part.sumber === "cadangan" ? null : part.metode,
          akun_id: part.akunId,
          sumber: part.sumber === "cadangan" ? "cadangan" : "kas",
        })),
        p_admin: admin,
        p_admin_akun: admin > 0 ? utangAdminAkunId : null,
        p_pengguna: penggunaId,
      });
      if (error) throw error;

      setUtangTarget(null);
      setUtangAdminStr("");
      setUtangAdminAkunId(null);
      await muatData();
    } catch (e) {
      tampilkanError("Gagal mencatat pembayaran utang", getErrMsg(e, "Pembayaran utang belum tersimpan."));
    } finally {
      setSaving(false);
    }
      },
    );
  }

  async function simpanCatatUtang() {
    const pihak = cuPihak.trim();
    const jumlah = Number(cuJumlahStr.replace(/\D/g, "") || "0");
    if (!pihak) {
      Alert.alert("Validasi", "Nama pihak yang harus dibayar wajib diisi.");
      return;
    }
    if (jumlah <= 0) {
      Alert.alert("Validasi", "Jumlah utang harus lebih dari 0.");
      return;
    }
    konfirmasiSimpan(
      "Catat Hutang Baru",
      `Pihak: ${pihak}\nJenis: ${UTANG_JENIS_LABEL[cuJenis]}${cuBarang.trim() ? ` · ${cuBarang.trim()}` : ""}\nJumlah: ${formatRupiah(jumlah)}\n${cuKet.trim() ? `Catatan: ${cuKet.trim()}` : ""}\n\nHutang dicatat dulu — saldo kas belum berubah sampai dibayar di menu ini.`,
      async () => {
        setSaving(true);
        try {
          const penggunaId = await getPenggunaId();
          const { error } = await supabase.from("utang").insert({
            id: makeUuid(),
            siklus_id: siklusId ?? null,
            tanggal: todayIso(),
            pihak,
            jenis: cuJenis,
            barang_jasa: cuBarang.trim() || null,
            jumlah,
            keterangan: cuKet.trim() || null,
            created_by: penggunaId,
          });
          if (error) throw error;
          setShowCatatUtang(false);
          setCuPihak("");
          setCuBarang("");
          setCuJumlahStr("");
          setCuKet("");
          setCuJenis("jasa");
          await muatData();
        } catch (e) {
          tampilkanError("Gagal mencatat hutang", getErrMsg(e, "Hutang belum tersimpan."));
        } finally {
          setSaving(false);
        }
      },
    );
  }

  const totalPiutangBelum = piutang
    .filter((p) => p.status === "belum")
    .reduce((a, b) => a + Number(b.jumlah), 0);
  function sisaUpah(u: UpahItem) {
    return Math.max(0, u.upah - u.terbayar);
  }

  const totalUpahBelum = upah
    .filter((u) => u.status_bayar === "belum")
    .reduce((a, b) => a + sisaUpah(b), 0);
  const totalTalanganBelum = talangan
    .filter((t) => t.status === "belum_lunas")
    .reduce((a, b) => a + Math.max(0, Number(b.jumlah) - b.terbayar), 0);
  const totalUtangLainBelum = utang
    .filter((u) => u.status === "belum_lunas")
    .reduce((a, b) => a + Math.max(0, b.jumlah - b.terbayar), 0);

  return (
    <View style={styles.stack}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← Kembali ke Lainnya</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Rekap Utang & Piutang (Global)</Text>
      <Text style={styles.muted}>
        Menu ini menampung semua yang belum dibayar: piutang penjualan, upah pekerja, talangan,
        dan hutang lain (sewa mesin, pembelian, jasa). Setiap pelunasan bisa dibayar bertahap
        dari beberapa akun sekaligus (kas, bank, e-wallet) — saldo akun terpotong otomatis.
      </Text>

      <View style={styles.card}>
        <Text style={styles.muted}>Piutang penjualan belum dibayar: {formatRupiah(totalPiutangBelum)}</Text>
        <Text style={styles.muted}>Utang upah pekerja belum dibayar: {formatRupiah(totalUpahBelum)}</Text>
        <Text style={styles.muted}>Utang talangan belum lunas: {formatRupiah(totalTalanganBelum)}</Text>
        <Text style={styles.muted}>Utang lain (sewa/pembelian/jasa) belum lunas: {formatRupiah(totalUtangLainBelum)}</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={warna.primary} />
      ) : (
        <>
          <Text style={styles.sectionTitle}>Piutang Penjualan ({piutang.length})</Text>
          {piutang.length === 0 ? (
            <View style={styles.card}><Text style={styles.muted}>Belum ada piutang.</Text></View>
          ) : (
            piutang.map((p) => {
              const sisa = p.jumlah - p.terbayar;
              const terlambat = p.status === "belum" && !!p.jatuh_tempo && p.jatuh_tempo < todayIso();
              return (
              <View key={p.id} style={styles.card}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={styles.value}>
                    {p.pembeli}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    {terlambat ? (
                      <View style={{ backgroundColor: warna.merahMuda, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                        <Text style={{ color: warna.merah, fontSize: 11, fontWeight: "700" }}>TERLAMBAT</Text>
                      </View>
                    ) : null}
                    <View style={[
                      styles.statusBadge,
                      p.status === "lunas" ? styles.statusLunas : styles.statusBelum
                    ]}>
                      <Text style={[
                        styles.statusText,
                        p.status === "lunas" ? styles.statusTextLunas : styles.statusTextBelum
                      ]}>
                        {p.status === "lunas" ? "LUNAS" : "BELUM"}
                      </Text>
                    </View>
                  </View>
                </View>
                {p.siklusNama && (
                  <Text style={[styles.muted, { color: warna.biru_1976D2, fontWeight: "600" }]}>
                    🌾 Siklus: {p.siklusNama}
                  </Text>
                )}
                <Text style={styles.muted}>
                  💰 Tagihan {formatRupiah(p.jumlah)}
                  {p.terbayar > 0 ? ` · Terbayar ${formatRupiah(p.terbayar)}` : ""} · Sisa {formatRupiah(sisa)}
                </Text>
                {p.jatuh_tempo ? (
                  <Text style={[styles.muted, terlambat && { color: warna.merah, fontWeight: "600" }]}>
                    Jatuh tempo: {p.jatuh_tempo}
                  </Text>
                ) : null}
                <Text style={styles.muted}>
                  {p.status === "lunas" ? `✅ Lunas pada ${p.tanggal_bayar ?? "-"}` : "⏳ Belum dibayar penuh"}
                </Text>
                <RiwayatCicilan items={p.riwayat} judul={`Riwayat piutang · ${p.pembeli}`} total={p.jumlah} terbayar={p.terbayar} />
                {p.status === "belum" && sisa > 0 ? (
                  <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 12 }]} onPress={() => bukaBayarPiutang(p)}>
                    <Text style={styles.secondaryBtnText}>Terima Pembayaran</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              );
            })
          )}

          <Text style={styles.sectionTitle}>Utang Upah Pekerja ({upah.length})</Text>
          <TextInput
            style={styles.input}
            value={cariPekerja}
            onChangeText={setCariPekerja}
            placeholder="Cari nama pekerja..."
          />
          {(() => {
            const q = cariPekerja.trim().toLowerCase();
            const perOrangMap = new Map<
              string,
              { nama: string; totalBelum: number; jmlBelum: number; items: UpahItem[] }
            >();
            for (const u of upah) {
              const key = u.pekerjaNama || "Pekerja";
              if (q && !key.toLowerCase().includes(q)) continue;
              const entry = perOrangMap.get(key) ?? {
                nama: key,
                totalBelum: 0,
                jmlBelum: 0,
                items: [],
              };
              if (u.status_bayar === "belum") {
                entry.totalBelum += sisaUpah(u);
                entry.jmlBelum += 1;
              }
              entry.items.push(u);
              perOrangMap.set(key, entry);
            }
            const daftarPerOrang = Array.from(perOrangMap.values()).sort(
              (a, b) => b.totalBelum - a.totalBelum || a.nama.localeCompare(b.nama),
            );

            if (daftarPerOrang.length === 0) {
              return (
                <View style={styles.card}>
                  <Text style={styles.muted}>
                    {q ? `Tidak ada pekerja dengan nama "${cariPekerja}".` : "Belum ada data upah."}
                  </Text>
                </View>
              );
            }

            return daftarPerOrang.map((org) => (
              <View key={org.nama} style={styles.card}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={styles.value}>
                    {org.nama}
                  </Text>
                  <View style={[
                    styles.statusBadge,
                    org.totalBelum > 0 ? styles.statusBelum : styles.statusLunas
                  ]}>
                    <Text style={[
                      styles.statusText,
                      org.totalBelum > 0 ? styles.statusTextBelum : styles.statusTextLunas
                    ]}>
                      {org.totalBelum > 0 ? "BELUM" : "LUNAS"}
                    </Text>
                  </View>
                </View>
                {org.items[0]?.siklusNama && (
                  <Text style={[styles.muted, { color: warna.biru_1976D2, fontWeight: "600" }]}>
                    🌾 Siklus: {org.items[0].siklusNama}
                  </Text>
                )}
                <Text style={styles.muted}>
                  {org.totalBelum > 0
                    ? `💰 Belum dibayar: ${formatRupiah(org.totalBelum)} (${org.jmlBelum} catatan)`
                    : "✅ Semua catatan sudah lunas"}
                </Text>
                {org.jmlBelum > 0 ? (
                  <>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { marginTop: 8, backgroundColor: warna.hijauPucat }]}
                      onPress={() => toggleSemua(org.items)}
                    >
                      <Text style={styles.secondaryBtnText}>
                        {org.items.filter((i) => i.status_bayar === "belum" && terpilih.has(i.id)).length === org.jmlBelum
                          ? "Hapus Semua Centang"
                          : `Centang Semua Belum Bayar (${org.jmlBelum})`}
                      </Text>
                    </TouchableOpacity>
                    {(() => {
                      const dipilih = org.items.filter((i) => i.status_bayar === "belum" && terpilih.has(i.id));
                      if (dipilih.length === 0) return null;
                      const total = dipilih.reduce((a, b) => a + sisaUpah(b), 0);
                      return (
                        <TouchableOpacity
                          style={[styles.secondaryBtn, { marginTop: 6, backgroundColor: warna.hijauTua }]}
                          onPress={() => {
                            setSlipItems(dipilih);
                            setSlipAkunId(akunDefault("tunai"));
                            setSlipBayar(
                              Object.fromEntries(dipilih.map((d) => [d.id, formatInputRibuan(String(sisaUpah(d)))])),
                            );
                          }}
                        >
                          <Text style={[styles.secondaryBtnText, { color: warna.putih }]}>
                            Buat Slip Pembayaran ({dipilih.length} catatan · {formatRupiah(total)})
                          </Text>
                        </TouchableOpacity>
                      );
                    })()}
                  </>
                ) : null}
                {org.items.map((u) => (
                  <View
                    key={u.id}
                    style={{
                      marginTop: 12,
                      paddingTop: 12,
                      borderTopWidth: 1,
                      borderTopColor: warna.garis,
                      gap: 6,
                    }}
                  >
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      {u.status_bayar === "belum" ? (
                        <TouchableOpacity
                          style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}
                          onPress={() => toggleItem(u.id)}
                        >
                          <View
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 6,
                              borderWidth: 2,
                              borderColor: warna.hijau,
                              backgroundColor: terpilih.has(u.id) ? warna.hijau : warna.putih,
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            {terpilih.has(u.id) ? <Text style={{ color: warna.putih, fontWeight: "700" }}>✓</Text> : null}
                          </View>
                          <Text style={styles.muted}>📅 {u.tanggal}</Text>
                        </TouchableOpacity>
                      ) : (
                        <Text style={styles.muted}>📅 {u.tanggal}</Text>
                      )}
                      <View style={[
                        styles.statusBadgeSmall,
                        u.status_bayar === "lunas" ? styles.statusLunas : styles.statusBelum
                      ]}>
                        <Text style={[
                          styles.statusTextSmall,
                          u.status_bayar === "lunas" ? styles.statusTextLunas : styles.statusTextBelum
                        ]}>
                          {u.status_bayar === "lunas"
                            ? u.slipStatusTtd === "ditandatangani" ? "TTD ✓" : "LUNAS"
                            : "BELUM"}
                        </Text>
                      </View>
                    </View>
                    {u.siklusNama && (
                      <Text style={[styles.muted, { color: warna.biru_1976D2, fontSize: 12 }]}>
                        🌾 {u.siklusNama}
                      </Text>
                    )}
                    <Text style={styles.muted}>
                      🛠 {u.kegiatan ?? "-"} · ⏱ {u.jumlah_hari} hari · 💰{" "}
                      {u.terbayar > 0
                        ? `Sisa ${formatRupiah(sisaUpah(u))} (dari ${formatRupiah(u.upah)}, terbayar ${formatRupiah(u.terbayar)})`
                        : formatRupiah(u.upah)}
                    </Text>
                    {u.ttd_pekerja ? (
                      <Text style={[styles.muted, { color: warna.hijauTua, fontStyle: "italic" }]}>
                        ✍️ Diterima: {u.ttd_pekerja}
                      </Text>
                    ) : null}
                    {u.slipToken ? (
                      <TouchableOpacity onPress={() => bagikanLinkNota(u.slipToken!, u.pekerjaNama, u.pekerjaNoHp)}>
                        <Text style={[styles.muted, { color: warna.biru_0088CC, fontWeight: "600" }]}>
                          🔗 {u.slipStatusTtd === "ditandatangani" ? "Lihat/Kirim Ulang Nota" : "Kirim Link Nota ke Pekerja"}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}
              </View>
            ));
          })()}

          <Text style={styles.sectionTitle}>Utang Talangan ({talangan.length})</Text>
          {talangan.length === 0 ? (
            <View style={styles.card}><Text style={styles.muted}>Belum ada data talangan.</Text></View>
          ) : (
            talangan.map((t) => (
              <View key={t.id} style={styles.card}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={styles.value}>
                    {t.pemberi}
                  </Text>
                  <View style={[
                    styles.statusBadge,
                    t.status === "lunas" ? styles.statusLunas : styles.statusBelum
                  ]}>
                    <Text style={[
                      styles.statusText,
                      t.status === "lunas" ? styles.statusTextLunas : styles.statusTextBelum
                    ]}>
                      {t.status === "lunas" ? "LUNAS" : "BELUM"}
                    </Text>
                  </View>
                </View>
                {t.siklusNama && (
                  <Text style={[styles.muted, { color: warna.biru_1976D2, fontWeight: "600" }]}>
                    🌾 Siklus: {t.siklusNama}
                  </Text>
                )}
                <Text style={styles.muted}>
                  💰 {formatRupiah(Number(t.jumlah))}
                  {t.terbayar > 0 ? ` · terbayar ${formatRupiah(t.terbayar)}` : ""}
                </Text>
                <Text style={styles.muted}>
                  📅 {t.tanggal} · 🎯 {t.tujuan}
                </Text>
                <Text style={styles.muted}>
                  {t.status === "lunas"
                    ? `✅ Lunas pada ${t.tanggal_lunas ?? "-"}`
                    : `⏳ Sisa ${formatRupiah(Math.max(0, Number(t.jumlah) - t.terbayar))}`}
                </Text>
                {t.status === "belum_lunas" && Number(t.jumlah) - t.terbayar > 0 ? (
                  <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 12 }]} onPress={() => bukaLunasiTalangan(t)}>
                    <Text style={styles.secondaryBtnText}>Bayar (bisa sebagian)</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ))
          )}

          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
            <Text style={styles.sectionTitle}>Utang Lainnya ({utang.length})</Text>
            <TouchableOpacity
              style={[styles.secondaryBtn, { paddingHorizontal: 12, minHeight: 36 }]}
              onPress={() => setShowCatatUtang(true)}
            >
              <Text style={styles.secondaryBtnText}>＋ Catat Hutang</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.muted}>
            Hutang dari aktivitas apa pun yang belum dibayar langsung: sewa mesin, pembelian, jasa
            operasional. Bayar di sini — bisa dicicil dan dari beberapa akun sekaligus.
          </Text>
          {utang.length === 0 ? (
            <View style={styles.card}><Text style={styles.muted}>Belum ada hutang tercatat.</Text></View>
          ) : (
            utang.map((u) => {
              const sisa = u.jumlah - u.terbayar;
              return (
                <View key={u.id} style={styles.card}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={styles.value}>{u.pihak}</Text>
                    <View style={[
                      styles.statusBadge,
                      u.status === "lunas" ? styles.statusLunas : styles.statusBelum
                    ]}>
                      <Text style={[
                        styles.statusText,
                        u.status === "lunas" ? styles.statusTextLunas : styles.statusTextBelum
                      ]}>
                        {u.status === "lunas" ? "LUNAS" : "BELUM"}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.muted, { color: warna.cokelat, fontWeight: "600" }]}>
                    {UTANG_JENIS_LABEL[u.jenis] ?? u.jenis}
                    {u.barang_jasa ? ` · ${u.barang_jasa}` : ""}
                  </Text>
                  {u.siklusNama && (
                    <Text style={[styles.muted, { color: warna.biru_1976D2, fontWeight: "600" }]}>
                      🌾 Siklus: {u.siklusNama}
                    </Text>
                  )}
                  <Text style={styles.muted}>
                    💰 Tagihan {formatRupiah(u.jumlah)}
                    {u.terbayar > 0 ? ` · Terbayar ${formatRupiah(u.terbayar)}` : ""} · Sisa {formatRupiah(sisa)}
                  </Text>
                  <Text style={styles.muted}>📅 {u.tanggal}</Text>
                  {u.keterangan ? <Text style={styles.muted}>📝 {u.keterangan}</Text> : null}
                  <Text style={styles.muted}>
                    {u.status === "lunas"
                      ? `✅ Lunas pada ${u.tanggal_lunas ?? "-"}`
                      : `⏳ Sisa ${formatRupiah(sisa)}`}
                  </Text>
                  <RiwayatCicilan items={u.riwayat} judul={`Riwayat utang · ${u.pihak}`} total={u.jumlah} terbayar={u.terbayar} />
                  {u.status === "belum_lunas" && sisa > 0 ? (
                    <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 12 }]} onPress={() => bukaBayarUtang(u)}>
                      <Text style={styles.secondaryBtnText}>Bayar (multi-akun / cicil)</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })
          )}
        </>
      )}
      <Modal visible={piuTarget !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Terima Pembayaran Piutang</Text>
            <Text style={styles.muted}>
              {piuTarget?.pembeli} · Tagihan {formatRupiah(piuTarget?.jumlah ?? 0)} · Sisa{" "}
              {formatRupiah((piuTarget?.jumlah ?? 0) - (piuTarget?.terbayar ?? 0))}
            </Text>
            <PartEditor parts={piuParts} onChange={setPiuParts} akunList={akunList} akunDefault={akunDefault} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
              <Text style={styles.muted}>
                Total: {formatRupiah(piuParts.reduce((a, p) => a + Number(p.jumlahStr.replace(/\D/g, "") || "0"), 0))} / Sisa {formatRupiah((piuTarget?.jumlah ?? 0) - (piuTarget?.terbayar ?? 0))}
              </Text>
              {piuParts.length < 3 ? (
                <TouchableOpacity
                  style={[styles.secondaryBtn, { paddingHorizontal: 12, minHeight: 36 }]}
                  onPress={() => setPiuParts((prev) => [...prev, partBaru(0)])}
                >
                  <Text style={styles.secondaryBtnText}>+ Bayar Terpisah</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <Text style={[styles.muted, { marginTop: 8, color: warna.cokelat }]}>
              Pembayaran dicatat sebagai kas masuk. Kalau belum lunas penuh, sisa tetap menjadi piutang.
            </Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: warna.teksPudar2 }]}
                onPress={() => setPiuTarget(null)}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.teksLembut }]}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: warna.hijau }]}
                onPress={simpanPelunasanPiutang}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.putih }]}>Simpan Pembayaran</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={slipItems !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Buat Slip Pembayaran Upah</Text>
            <Text style={styles.muted}>
              {slipItems?.[0]?.pekerjaNama} · {slipItems?.length ?? 0} catatan · Total dibayar:{" "}
              {formatRupiah(
                (slipItems ?? []).reduce(
                  (a, b) => a + Number((slipBayar[b.id] ?? "").replace(/\D/g, "") || "0"),
                  0,
                ),
              )}
            </Text>
            {(slipItems ?? []).map((it) => {
              const sisa = sisaUpah(it);
              return (
                <View key={it.id} style={{ marginTop: 8 }}>
                  <Text style={[styles.muted, { marginTop: 2 }]}>
                    • {it.tanggal} · {it.kegiatan ?? "-"} ({it.jumlah_hari} hari) — upah {formatRupiah(it.upah)}
                    {it.terbayar > 0 ? ` · terbayar ${formatRupiah(it.terbayar)}` : ""} · sisa {formatRupiah(sisa)}
                  </Text>
                  <TextInput
                    style={[styles.input, { marginTop: 4 }]}
                    value={slipBayar[it.id] ?? ""}
                    onChangeText={(t) =>
                      setSlipBayar((prev) => ({ ...prev, [it.id]: formatInputRibuan(t) }))
                    }
                    placeholder={`Nominal dibayar (maks ${formatRupiah(sisa)})`}
                    keyboardType="numeric"
                  />
                </View>
              );
            })}
            <Text style={[styles.muted, { marginTop: 8 }]}>Metode Pembayaran:</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              {(["tunai", "transfer"] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[
                    styles.secondaryBtn,
                    { flex: 1 },
                    metodeBayar === m && { backgroundColor: warna.hijauGelap, borderColor: warna.hijauGelap },
                  ]}
                  onPress={() => {
                    setMetodeBayar(m);
                    setSlipAkunId(akunDefault(m));
                  }}
                >
                  <Text
                    style={[
                      styles.secondaryBtnText,
                      metodeBayar === m && { color: warna.putih },
                    ]}
                  >
                    {m === "tunai" ? "Tunai" : "Transfer"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.muted, { marginTop: 8 }]}>Sumber Dana (otomatis potong saldo):</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              {(["kas", "cadangan"] as const).map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[
                    styles.secondaryBtn,
                    { flex: 1 },
                    sumberDana === s && { backgroundColor: warna.hijauGelap, borderColor: warna.hijauGelap },
                  ]}
                  onPress={() => setSumberDana(s)}
                >
                  <Text
                    style={[
                      styles.secondaryBtnText,
                      sumberDana === s && { color: warna.putih },
                    ]}
                  >
                    {s === "kas" ? "Kas / rekening" : "Dana cadangan"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {akunList.length > 0 ? (
              <>
                <Text style={[styles.muted, { marginTop: 8 }]}>Dibayar dari Akun:</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                  {akunList.map((a) => (
                    <TouchableOpacity
                      key={a.id}
                      style={[
                        styles.secondaryBtn,
                        { paddingHorizontal: 12, minHeight: 36 },
                        slipAkunId === a.id && { backgroundColor: warna.hijauGelap, borderColor: warna.hijauGelap },
                      ]}
                      onPress={() => setSlipAkunId(a.id)}
                    >
                      <Text style={[styles.secondaryBtnText, slipAkunId === a.id && { color: warna.putih }]}>
                        {a.nama}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : null}
            <Text style={[styles.muted, { marginTop: 8, color: warna.cokelat }]}>
              Setelah slip dibuat, pembayaran dicatat per catatan — catatan lunas hanya bila terbayar penuh,
              sisanya tetap hutang. Ubah nominal di atas untuk bayar sebagian. Pekerja menandatangani lewat link nota.
            </Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: warna.teksPudar2 }]}
                onPress={() => setSlipItems(null)}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.teksLembut }]}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: saving ? warna.nonaktif : warna.hijau }]}
                onPress={buatSlip}
                disabled={saving}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.putih }]}>
                  {saving ? "Membuat..." : "Buat Slip & Link TTD"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={slipTersimpan !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Slip Pembayaran Dibuat</Text>
            <Text style={styles.muted}>
              {slipTersimpan?.nama} · {formatRupiah(slipTersimpan?.total ?? 0)}
            </Text>
            <Text style={[styles.muted, { marginTop: 8 }]}>
              Kirim link ini ke pekerja. Ia akan melihat rincian kerja, lalu menandatangani sebagai bukti
              sudah menerima uang.
            </Text>
            {slipTersimpan ? (
              <TouchableOpacity
                style={[styles.secondaryBtn, { marginTop: 10, borderColor: warna.hijauTua }]}
                onPress={() => void salinTautan(`https://quinergamer1-jpg.github.io/cabai-manager/?nota=${slipTersimpan.token}`)}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.hijauTua }]}>Salin tautan pekerja</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 12, borderColor: warna.biru_0088CC }]}
              onPress={() => {
                if (slipTersimpan) bagikanLinkNota(slipTersimpan.token, slipTersimpan.nama, slipTersimpan.noHp);
              }}
            >
              <Text style={[styles.secondaryBtnText, { color: warna.biru_0088CC }]}>
                Kirim Link Nota ke HP Pekerja
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 8, borderColor: warna.teksPudar2 }]}
              onPress={() => setSlipTersimpan(null)}
            >
              <Text style={[styles.secondaryBtnText, { color: warna.teksLembut }]}>Tutup</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={talTarget !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Bayar Talangan</Text>
            <Text style={styles.muted}>
              {talTarget?.pemberi} · Total {formatRupiah(talTarget?.jumlah ?? 0)} · Terbayar{" "}
              {formatRupiah(talTarget?.terbayar ?? 0)} · Sisa{" "}
              {formatRupiah(Math.max(0, (talTarget?.jumlah ?? 0) - (talTarget?.terbayar ?? 0)))} ·{" "}
              {talTarget?.tujuan}
            </Text>
            <Text style={[styles.muted, { marginTop: 8, fontWeight: "700" }]}>Pembayaran (bisa multi-akun / cicilan):</Text>
            <PartEditor parts={talParts} onChange={setTalParts} akunList={akunList} akunDefault={akunDefault} denganCadangan />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
              <Text style={styles.muted}>
                Total: {formatRupiah(partsAngka(talParts).reduce((a, p) => a + p.jumlah, 0))} / Sisa{" "}
                {formatRupiah(Math.max(0, (talTarget?.jumlah ?? 0) - (talTarget?.terbayar ?? 0)))}
              </Text>
              {talParts.length < 3 ? (
                <TouchableOpacity
                  style={[styles.secondaryBtn, { paddingHorizontal: 12, minHeight: 36 }]}
                  onPress={() => setTalParts((prev) => [...prev, partBaru(0)])}
                >
                  <Text style={styles.secondaryBtnText}>+ Bayar Terpisah</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: warna.teksPudar2 }]}
                onPress={() => setTalTarget(null)}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.teksLembut }]}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: warna.hijau }]}
                onPress={simpanLunasiTalangan}
                disabled={saving}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.putih }]}>
                  {saving ? "Menyimpan..." : "Simpan Pembayaran"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={utangTarget !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Bayar Utang — {utangTarget?.pihak}</Text>
            <Text style={styles.muted}>
              {utangTarget ? `${UTANG_JENIS_LABEL[utangTarget.jenis]}${utangTarget.barang_jasa ? ` · ${utangTarget.barang_jasa}` : ""} · ` : ""}
              Tagihan {formatRupiah(utangTarget?.jumlah ?? 0)} · Terbayar {formatRupiah(utangTarget?.terbayar ?? 0)} · Sisa{" "}
              {formatRupiah(Math.max(0, (utangTarget?.jumlah ?? 0) - (utangTarget?.terbayar ?? 0)))}
            </Text>
            <Text style={[styles.muted, { marginTop: 8, fontWeight: "700" }]}>Pembayaran (multi-akun / cicilan):</Text>
            <PartEditor parts={utangParts} onChange={setUtangParts} akunList={akunList} akunDefault={akunDefault} denganCadangan />
            <Text style={styles.muted}>Biaya admin (Rp, opsional)</Text>
            <TextInput style={styles.input} value={utangAdminStr} onChangeText={(t) => setUtangAdminStr(formatInputRibuan(t))} keyboardType="numeric" placeholder="0" />
            {Number(utangAdminStr.replace(/\D/g, "") || "0") > 0 && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                <Text style={styles.muted}>Akun pembayar admin</Text>
                {akunList.filter((a) => a.aktif).map((a) => (
                  <TouchableOpacity key={a.id} style={[styles.secondaryBtn, { paddingHorizontal: 12, minHeight: 36 }, utangAdminAkunId === a.id && { backgroundColor: warna.hijauGelap }]} onPress={() => setUtangAdminAkunId(a.id)}>
                    <Text style={[styles.secondaryBtnText, utangAdminAkunId === a.id && { color: warna.putih }]}>{a.nama} ({formatRupiah(a.saldo)})</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
              <Text style={styles.muted}>
                Total: {formatRupiah(partsAngka(utangParts).reduce((a, p) => a + p.jumlah, 0))} / Sisa{" "}
                {formatRupiah(Math.max(0, (utangTarget?.jumlah ?? 0) - (utangTarget?.terbayar ?? 0)))}
              </Text>
              {utangParts.length < 3 ? (
                <TouchableOpacity
                  style={[styles.secondaryBtn, { paddingHorizontal: 12, minHeight: 36 }]}
                  onPress={() => setUtangParts((prev) => [...prev, partBaru(0)])}
                >
                  <Text style={styles.secondaryBtnText}>+ Bayar Terpisah</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <Text style={[styles.muted, { marginTop: 8, color: warna.cokelat }]}>
              Setiap bagian pembayaran langsung memotong saldo akun yang dipilih. Hutang pembelian
              dicatat sebagai uang keluar; hutang sewa/jasa dicatat sebagai pengeluaran saat dibayar.
            </Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: warna.teksPudar2 }]}
                onPress={() => setUtangTarget(null)}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.teksLembut }]}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: warna.hijau }]}
                onPress={simpanPelunasanUtang}
                disabled={saving}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.putih }]}>
                  {saving ? "Menyimpan..." : "Simpan Pembayaran"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showCatatUtang} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Catat Hutang Baru</Text>
            <Text style={styles.muted}>
              Untuk aktivitas yang belum dibayar langsung (sewa mesin, jasa, tagihan). Hutang dari
              pembelian produk sebaiknya dicatat lewat menu Catat agar tertaut ke nota belinya.
            </Text>
            <Text style={[styles.label, { marginTop: 8 }]}>Pihak yang Harus Dibayar</Text>
            <TextInput
              style={styles.input}
              value={cuPihak}
              onChangeText={setCuPihak}
              placeholder="Contoh: Toko Sewa Barokah / Bengkel Jaya"
            />
            <Text style={[styles.label, { marginTop: 8 }]}>Jenis Hutang</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {(Object.keys(UTANG_JENIS_LABEL) as UtangItem["jenis"][]).map((j) => (
                <TouchableOpacity
                  key={j}
                  style={[styles.secondaryBtn, { paddingHorizontal: 12, minHeight: 36 }, cuJenis === j && { backgroundColor: warna.hijauGelap, borderColor: warna.hijauGelap }]}
                  onPress={() => setCuJenis(j)}
                >
                  <Text style={[styles.secondaryBtnText, { fontSize: 13 }, cuJenis === j && { color: warna.putih }]}>
                    {UTANG_JENIS_LABEL[j]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.label, { marginTop: 8 }]}>Barang / Jasa (opsional)</Text>
            <TextInput
              style={styles.input}
              value={cuBarang}
              onChangeText={setCuBarang}
              placeholder="Contoh: Sewa mesin semprot 2 hari"
            />
            <Text style={[styles.label, { marginTop: 8 }]}>Jumlah (Rp)</Text>
            <TextInput
              style={styles.input}
              value={cuJumlahStr}
              onChangeText={(t) => setCuJumlahStr(formatInputRibuan(t))}
              placeholder="0"
              keyboardType="numeric"
            />
            <Text style={[styles.label, { marginTop: 8 }]}>Catatan (opsional)</Text>
            <TextInput
              style={styles.input}
              value={cuKet}
              onChangeText={setCuKet}
              placeholder="Contoh: tempo 7 hari"
            />
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, borderColor: warna.teksPudar2 }]}
                onPress={() => setShowCatatUtang(false)}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.teksLembut }]}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1, backgroundColor: saving ? warna.nonaktif : warna.hijau }]}
                onPress={simpanCatatUtang}
                disabled={saving}
              >
                <Text style={[styles.secondaryBtnText, { color: warna.putih }]}>
                  {saving ? "Menyimpan..." : "Simpan Hutang"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  backBtn: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: warna.hijauPucat,
  },
  backBtnText: { fontSize: 15, fontWeight: "600", color: warna.hijauTua },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: warna.hijauTua, marginTop: 4 },
  card: {
    backgroundColor: warna.putih,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: warna.garis,
  },
  value: { fontSize: 17, fontWeight: "600", color: warna.teks },
  muted: { fontSize: 14, color: warna.teksPudar, marginTop: 4 },
  label: { fontSize: 13, fontWeight: "600", color: warna.abu_374151 },
  secondaryBtn: {
    minHeight: 44,
    backgroundColor: warna.putih,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: warna.hijau,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { color: warna.hijau, fontSize: 15, fontWeight: "700" },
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
    gap: 6,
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
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
    minWidth: 60,
    alignItems: "center",
  },
  statusBadgeSmall: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    minWidth: 50,
    alignItems: "center",
  },
  statusLunas: { backgroundColor: warna.hijauPucat },
  statusBelum: { backgroundColor: warna.merahMuda },
  statusText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  statusTextSmall: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5 },
  statusTextLunas: { color: warna.hijau },
  statusTextBelum: { color: warna.merah },
});
