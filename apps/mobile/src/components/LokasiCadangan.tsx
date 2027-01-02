import React, { useCallback, useEffect, useState } from "react";
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { fetchAkunDana, type AkunDana } from "../lib/akun";
import { muatLokasiCadangan } from "../lib/cadangan";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { getErrMsg, getPenggunaId, todayIso } from "../lib/utils";
import { konfirmasiSimpan } from "../lib/konfirmasi";
import { warna } from "../lib/tema";

export default function LokasiCadangan({ siklusId, versi = 0 }: { siklusId: string; versi?: number }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof muatLokasiCadangan>> | null>(null);
  const [akun, setAkun] = useState<AkunDana[]>([]);
  const [error, setError] = useState("");
  const [buka, setBuka] = useState(false);
  const [mutasiId, setMutasiId] = useState<string | null>(null);
  const [akunId, setAkunId] = useState<string | null>(null);
  const [jumlah, setJumlah] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [bukaPindah, setBukaPindah] = useState(false);
  const [dari, setDari] = useState<string | null>(null);
  const [ke, setKe] = useState<string | null>(null);
  const [nominalPindah, setNominalPindah] = useState("");
  const muat = useCallback(async () => {
    try {
      const [lokasi, daftar] = await Promise.all([muatLokasiCadangan(siklusId), fetchAkunDana(false)]);
      setData(lokasi);
      setAkun(daftar);
      setError("");
    } catch (e) {
      setData(null);
      setError(getErrMsg(e, "Lokasi cadangan belum dapat dimuat."));
    }
  }, [siklusId]);
  useEffect(() => { setData(null); setMutasiId(null); void muat(); }, [muat, versi]);
  const nama = (id: string) => akun.find((a) => a.id === id)?.nama ?? "Akun tidak tersedia";
  const sisa = (id: string) => Math.max(0, (data?.mutasi.find((m) => m.id === id)?.jumlah ?? 0)
    - (data?.penempatan.filter((p) => p.mutasiId === id).reduce((a, p) => a + p.jumlah, 0) ?? 0));
  async function simpan() {
    const nilai = Number(jumlah.replace(/\D/g, "") || "0");
    if (!mutasiId || !akunId || !Number.isSafeInteger(nilai) || nilai <= 0 || nilai > sisa(mutasiId)) {
      Alert.alert("Periksa lokasi", "Pilih akun dan nominal sesuai sisa mutasi.");
      return;
    }
    setSibuk(true);
    try {
      const { error: err } = await supabase.from("cadangan_lokasi").insert({
        mutasi_id: mutasiId, akun_id: akunId, jumlah: nilai, created_by: await getPenggunaId(),
      });
      if (err) throw err;
      setMutasiId(null); setAkunId(null); setJumlah("");
      await muat();
    } catch (e) { Alert.alert("Gagal", getErrMsg(e, "Lokasi belum tersimpan.")); }
    finally { setSibuk(false); }
  }
  function hapusLokasi(id: string) {
    Alert.alert("Hapus keterangan lokasi?", "Mutasi uang tetap tersimpan. Lokasi perlu dicatat ulang.", [
      { text: "Batal", style: "cancel" },
      { text: "Hapus lokasi", onPress: async () => {
        const { error: err } = await supabase.from("cadangan_lokasi").delete().eq("id", id);
        if (err) Alert.alert("Gagal", err.message);
        else await muat();
      } },
    ]);
  }
  function pindah() {
    const jumlah = Number(nominalPindah.replace(/\D/g, "") || "0");
    if (!data?.ringkasan.lengkap || !dari || !ke || dari === ke || !Number.isSafeInteger(jumlah)
      || jumlah <= 0 || jumlah > (data.ringkasan.perAkun[dari] ?? 0)) {
      Alert.alert("Periksa pindahan", "Pilih dua akun berbeda dan nominal sesuai cadangan sumber.");
      return;
    }
    konfirmasiSimpan("Pindahkan cadangan",
      `${formatRupiah(jumlah)} dari ${nama(dari)} ke ${nama(ke)}. Catat setelah uang benar-benar dipindahkan. Biaya admin dicatat terpisah.`,
      async () => {
        setSibuk(true);
        try {
          const { error: err } = await supabase.rpc("pindah_cadangan_antar_akun", {
            p_siklus: siklusId, p_dari: dari, p_ke: ke, p_jumlah: jumlah,
            p_tanggal: todayIso(), p_pengguna: await getPenggunaId(), p_catatan: "Pindah lokasi cadangan",
          });
          if (err) throw err;
          setBukaPindah(false); setDari(null); setKe(null); setNominalPindah("");
          await muat();
        } catch (e) { Alert.alert("Gagal", getErrMsg(e, "Pindahan belum tersimpan.")); }
        finally { setSibuk(false); }
      });
  }
  const belum = data?.mutasi.filter((m) => !m.akunId && sisa(m.id) > 0) ?? [];
  return <View style={s.box}>
    <Text style={s.title}>Lokasi dana cadangan</Text>
    {error ? <Text style={s.warn}>{error} Pastikan migrasi 0056 sudah dijalankan.</Text> : null}
    {!data && !error ? <Text>Memuat lokasi…</Text> : null}
    {data ? <>
      <Text style={s.text}>Cadangan siklus {formatRupiah(data.ringkasan.saldo)}</Text>
      <Text style={s.text}>Cadangan adalah bagian dari saldo akun. Pencatatan lokasi tidak memindahkan uang.</Text>
      {data.ringkasan.lengkap ? Object.entries(data.ringkasan.perAkun).map(([id, nilai]) =>
        <Text key={id} style={nilai < 0 ? s.warn : s.text}>{nama(id)} · {formatRupiah(nilai)}</Text>
      ) : <Text style={s.warn}>Lokasi {belum.length} mutasi belum lengkap. Saldo per akun belum dapat dipastikan.</Text>}
      <TouchableOpacity style={s.button} onPress={() => setBuka(!buka)}>
        <Text style={s.buttonText}>{buka ? "Tutup rincian lokasi" : "Lihat / lengkapi lokasi"}</Text>
      </TouchableOpacity>
      {data.ringkasan.lengkap ? <TouchableOpacity style={s.button} onPress={() => setBukaPindah(!bukaPindah)}>
        <Text style={s.buttonText}>{bukaPindah ? "Tutup pindahan" : "Pindahkan cadangan antar-akun"}</Text>
      </TouchableOpacity> : null}
      {bukaPindah && data.ringkasan.lengkap ? <View style={s.row}>
        <Text style={s.text}>Dari akun</Text>
        <View style={s.wrap}>{akun.filter((a) => a.aktif && (data.ringkasan.perAkun[a.id] ?? 0) > 0).map((a) =>
          <TouchableOpacity key={a.id} style={[s.chip, dari === a.id && s.active]} onPress={() => { setDari(a.id); setKe(null); }}>
            <Text style={dari === a.id ? s.buttonText : s.text}>{a.nama}</Text>
          </TouchableOpacity>)}</View>
        <Text style={s.text}>Ke akun</Text>
        <View style={s.wrap}>{akun.filter((a) => a.aktif && a.id !== dari).map((a) =>
          <TouchableOpacity key={a.id} style={[s.chip, ke === a.id && s.active]} onPress={() => setKe(a.id)}>
            <Text style={ke === a.id ? s.buttonText : s.text}>{a.nama}</Text>
          </TouchableOpacity>)}</View>
        <TextInput style={s.input} value={nominalPindah} onChangeText={(t) => setNominalPindah(formatInputRibuan(t))}
          keyboardType="numeric" placeholder="Nominal pindahan" />
        <TouchableOpacity style={s.button} disabled={sibuk} onPress={pindah}><Text style={s.buttonText}>Catat pindahan</Text></TouchableOpacity>
      </View> : null}
      {buka ? <>
        {Object.entries(data.ringkasan.perAkun).map(([id, nilai]) =>
          <Text key={id} style={s.text}>{nama(id)} · mutasi berlokasi {formatRupiah(nilai)}</Text>)}
        {data.penempatan.map((p) => <View key={p.id} style={s.row}>
          <Text style={s.text}>{nama(p.akunId)} · {formatRupiah(p.jumlah)} · {data.mutasi.find((m) => m.id === p.mutasiId)?.tanggal}</Text>
          <TouchableOpacity onPress={() => hapusLokasi(p.id)}><Text style={s.link}>Hapus lokasi</Text></TouchableOpacity>
        </View>)}
        {belum.map((m) => <View key={m.id} style={s.row}>
          <Text style={s.text}>{m.tanggal} · {m.jenis === "masuk" ? "Masuk" : "Keluar"} · {m.keterangan ?? "Cadangan"}</Text>
          <Text style={s.warn}>Belum berlokasi {formatRupiah(sisa(m.id))}</Text>
          <TouchableOpacity onPress={() => { setMutasiId(m.id); setAkunId(null); setJumlah(formatInputRibuan(String(sisa(m.id)))); }}>
            <Text style={s.link}>Catat lokasi sebenarnya</Text>
          </TouchableOpacity>
          {mutasiId === m.id ? <>
            <Text style={s.text}>Pilih akun tempat uang benar-benar disimpan atau diambil</Text>
            <View style={s.wrap}>{akun.filter((a) => a.aktif).map((a) =>
              <TouchableOpacity key={a.id} style={[s.chip, akunId === a.id && s.active]} onPress={() => setAkunId(a.id)}>
                <Text style={akunId === a.id ? s.buttonText : s.text}>{a.nama}</Text>
              </TouchableOpacity>)}</View>
            <TextInput style={s.input} keyboardType="numeric" value={jumlah} onChangeText={(t) => setJumlah(formatInputRibuan(t))} />
            <TouchableOpacity style={s.button} disabled={sibuk} onPress={() => void simpan()}><Text style={s.buttonText}>Simpan lokasi</Text></TouchableOpacity>
          </> : null}
        </View>)}
      </> : null}
    </> : null}
  </View>;
}

const s = StyleSheet.create({
  box: { backgroundColor: warna.sage_F0F7F1, borderRadius: 12, padding: 12, gap: 6, marginVertical: 8 },
  title: { fontSize: 16, fontWeight: "700", color: warna.hijauTua },
  text: { color: warna.hijau_26352B, fontSize: 13 },
  warn: { color: warna.cokelat_8A4200, fontSize: 13 },
  button: { backgroundColor: warna.hijau, borderRadius: 8, padding: 10, alignItems: "center" },
  buttonText: { color: warna.putih, fontWeight: "700", fontSize: 13 },
  row: { borderTopWidth: 1, borderColor: warna.sage_CFDFD0, paddingVertical: 8, gap: 5 },
  link: { color: warna.hijauTua, fontWeight: "700", fontSize: 13 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderColor: warna.sage_8AA78E, padding: 8, borderRadius: 8 },
  active: { backgroundColor: warna.hijau },
  input: { borderWidth: 1, borderColor: warna.sage_AABAAA, backgroundColor: warna.putih, padding: 8, borderRadius: 8 },
});
