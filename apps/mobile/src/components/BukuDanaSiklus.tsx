import React, { useCallback, useEffect, useState } from "react";
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId } from "../lib/utils";
import { konfirmasiSimpan } from "../lib/konfirmasi";
import { warna } from "../lib/tema";

type Akun = { akun_id: string; nama: string; aktif: boolean; saldo_fisik: number; belum_dialokasikan: number };
type Bagian = { akun_id: string; siklus_id: string; saldo: number; cadangan: number; tersedia: number };
type Siklus = { id: string; nama: string };

async function semuaHalaman(buat: (awal: number, akhir: number) => PromiseLike<{
  data: any[] | null; error: { message: string } | null;
}>) {
  const hasil: any[] = [];
  for (let awal = 0; ; awal += 500) {
    const { data, error } = await buat(awal, awal + 499);
    if (error) throw error;
    hasil.push(...(data ?? []));
    if (!data || data.length < 500) return hasil;
  }
}

export default function BukuDanaSiklus({ siklusId, versi = 0 }: { siklusId?: string | null; versi?: number }) {
  const [akun, setAkun] = useState<Akun[]>([]);
  const [bagian, setBagian] = useState<Bagian[]>([]);
  const [siklus, setSiklus] = useState<Siklus[]>([]);
  const [aktif, setAktif] = useState(false);
  const [error, setError] = useState("");
  const [akunId, setAkunId] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(siklusId ?? null);
  const [nominal, setNominal] = useState("");
  const [ket, setKet] = useState("");
  const [lepas, setLepas] = useState(false);
  const [form, setForm] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const muat = useCallback(async () => {
    try {
      const [a, b, s, k] = await Promise.all([
        semuaHalaman((x,y) => supabase.from("saldo_akun_siklus").select("*").order("akun_id").range(x,y)),
        semuaHalaman((x,y) => supabase.from("saldo_dana_siklus").select("*").order("akun_id").order("siklus_id").range(x,y)),
        supabase.from("siklus").select("id,nama,ditutup_at").order("id"),
        supabase.from("kontrol_dana_siklus").select("aktif").eq("id", true).single(),
      ]);
      if (s.error) throw s.error;
      if (k.error) throw k.error;
      setAkun(a as Akun[]);
      setBagian(b as Bagian[]);
      setSiklus((s.data ?? []).filter((x) => !x.ditutup_at) as Siklus[]);
      setAktif(Boolean(k.data?.aktif));
      setError("");
    } catch (e) { setError(getErrMsg(e, "Buku dana belum dapat dimuat.")); }
  }, []);
  useEffect(() => { void muat(); }, [muat, versi]);
  function simpan() {
    const nilai = Number(nominal.replace(/\D/g, "") || "0");
    if (!akunId || !target || !Number.isSafeInteger(nilai) || nilai <= 0 || !ket.trim()) {
      Alert.alert("Periksa alokasi", "Pilih akun, siklus, nominal, dan keterangan.");
      return;
    }
    konfirmasiSimpan("Catat alokasi dana",
      `${formatRupiah(nilai)} · ${lepas ? "Kembalikan ke belum dialokasikan" : "Alokasikan ke siklus"}\n${ket}`,
      async () => {
        setSibuk(true);
        try {
          const { error: err } = await supabase.rpc("catat_alokasi_dana_siklus", {
            p_akun: akunId, p_siklus: target, p_jumlah: lepas ? -nilai : nilai,
            p_keterangan: ket.trim(), p_pengguna: await getPenggunaId(),
          });
          if (err) throw err;
          setForm(false); setNominal(""); setKet(""); await muat();
        } catch (e) { Alert.alert("Gagal", getErrMsg(e, "Alokasi belum tersimpan.")); }
        finally { setSibuk(false); }
      });
  }
  function aktifkan() {
    konfirmasiSimpan("Aktifkan kontrol dana per siklus",
      "Pastikan saldo fisik, alokasi setiap siklus, dan lokasi cadangan sudah dicocokkan. Setelah aktif, transaksi dengan saldo tidak cukup akan ditolak.",
      async () => {
        setSibuk(true);
        try {
          const { error: err } = await supabase.rpc("aktifkan_kontrol_dana_siklus");
          if (err) throw err;
          await muat();
        } catch (e) { Alert.alert("Kontrol belum aktif", getErrMsg(e, "Periksa saldo dan lokasi dana.")); }
        finally { setSibuk(false); }
      });
  }
  const chip = (label: string, dipilih: boolean, aksi: () => void, key: string) =>
    <TouchableOpacity key={key} style={[s.chip, dipilih && s.dipilih]} onPress={aksi}>
      <Text style={{ color: dipilih ? warna.putih : warna.hijau_26352B }}>{label}</Text>
    </TouchableOpacity>;
  return <View style={s.box}>
    <Text style={s.title}>Buku dana per siklus</Text>
    {error ? <Text style={s.warn}>{error} Pastikan migrasi 0057 sudah dijalankan.</Text> : null}
    <Text style={aktif ? s.text : s.warn}>{aktif ? "Kontrol saldo aktif" : "Kontrol saldo belum aktif — cocokkan alokasi dahulu."}</Text>
    {akun.map((a) => <View key={a.akun_id} style={s.row}>
      <Text style={s.title}>{a.nama}</Text>
      <Text style={s.text}>Saldo fisik {formatRupiah(Number(a.saldo_fisik))}</Text>
      <Text style={s.text}>Belum dialokasikan {formatRupiah(Number(a.belum_dialokasikan))}</Text>
      {bagian.filter((b) => b.akun_id === a.akun_id).map((b) => <View key={b.siklus_id} style={s.detail}>
        <Text style={s.title}>{siklus.find((x) => x.id === b.siklus_id)?.nama ?? "Siklus ditutup"}</Text>
        <Text style={s.text}>Saldo siklus {formatRupiah(Number(b.saldo))}</Text>
        <Text style={s.text}>Cadangan {formatRupiah(Number(b.cadangan))} · Tersedia {formatRupiah(Number(b.tersedia))}</Text>
      </View>)}
    </View>)}
    {!error ? <>
      <TouchableOpacity style={s.button} onPress={() => setForm(!form)}>
        <Text style={s.putih}>{form ? "Tutup alokasi" : "Catat alokasi dana"}</Text>
      </TouchableOpacity>
      {form ? <View style={s.row}>
        <Text style={s.text}>Alokasi tidak memindahkan uang. Gunakan untuk saldo awal atau dana yang belum ditautkan.</Text>
        <View style={s.wrap}>{[false, true].map((v) => chip(v ? "Lepaskan alokasi" : "Alokasikan", lepas === v, () => setLepas(v), String(v)))}</View>
        <Text style={s.text}>Akun fisik</Text>
        <View style={s.wrap}>{akun.filter((a) => a.aktif).map((a) => chip(a.nama, akunId === a.akun_id, () => setAkunId(a.akun_id), a.akun_id))}</View>
        <Text style={s.text}>Siklus</Text>
        <View style={s.wrap}>{siklus.map((x) => chip(x.nama, target === x.id, () => setTarget(x.id), x.id))}</View>
        <TextInput style={s.input} keyboardType="numeric" placeholder="Nominal" value={nominal} onChangeText={(t) => setNominal(formatInputRibuan(t))} />
        <TextInput style={s.input} placeholder="Keterangan dan dasar alokasi" value={ket} onChangeText={setKet} />
        <TouchableOpacity style={s.button} disabled={sibuk} onPress={simpan}><Text style={s.putih}>Simpan alokasi</Text></TouchableOpacity>
      </View> : null}
      {!aktif ? <TouchableOpacity style={s.button} disabled={sibuk} onPress={aktifkan}>
        <Text style={s.putih}>Aktifkan setelah pencocokan</Text>
      </TouchableOpacity> : null}
    </> : null}
  </View>;
}

const s = StyleSheet.create({
  box: { padding: 12, backgroundColor: warna.sage_F0F7F1, borderRadius: 12, gap: 8, marginVertical: 8 },
  title: { color: warna.hijauTua, fontWeight: "700", fontSize: 15 },
  text: { color: warna.hijau_26352B, fontSize: 13 },
  warn: { color: warna.cokelat_8A4200, fontSize: 13 },
  row: { borderTopWidth: 1, borderColor: warna.sage_CFDFD0, paddingVertical: 8, gap: 5 },
  detail: { padding: 8, backgroundColor: warna.putih, borderRadius: 8, gap: 3 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderColor: warna.sage_8AA78E, padding: 8, borderRadius: 8 },
  dipilih: { backgroundColor: warna.hijau },
  button: { backgroundColor: warna.hijau, padding: 10, borderRadius: 8, alignItems: "center" },
  putih: { color: warna.putih, fontWeight: "700" },
  input: { borderWidth: 1, borderColor: warna.sage_AABAAA, backgroundColor: warna.putih, padding: 8, borderRadius: 8 },
});
