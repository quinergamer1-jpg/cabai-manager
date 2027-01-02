import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { formatRupiah } from "../lib/format";
import { supabase } from "../lib/supabase";
import { getErrMsg } from "../lib/utils";
import { warna } from "../lib/tema";

type Akun = { id: string; nama: string; saldo?: number };
type Bagian = { akun_id: string; saldo: number; cadangan: number; tersedia: number };

/** Rincian read-only yang membedakan saldo fisik rekening dan alokasi siklus. */
export default function RincianSaldoSiklus({
  siklusId,
  akunList,
}: {
  siklusId: string;
  akunList: Akun[];
}) {
  const [buka, setBuka] = useState(false);
  const [namaSiklus, setNamaSiklus] = useState("");
  const [bagian, setBagian] = useState<Bagian[]>([]);
  const [muat, setMuat] = useState(false);
  const [error, setError] = useState("");
  const [kontrolAktif, setKontrolAktif] = useState<boolean | null>(null);

  useEffect(() => {
    if (!buka || !siklusId) return;
    let batal = false;
    setMuat(true);
    setError("");
    void (async () => {
      try {
        const [s, b, k] = await Promise.all([
          supabase.from("siklus").select("nama").eq("id", siklusId).maybeSingle(),
          supabase.from("saldo_dana_siklus").select("akun_id,saldo,cadangan,tersedia").eq("siklus_id", siklusId),
          supabase.from("kontrol_dana_siklus").select("aktif").eq("id", true).maybeSingle(),
        ]);
        if (s.error) throw s.error;
        if (b.error) throw b.error;
        if (k.error) throw k.error;
        if (batal) return;
        setNamaSiklus(s.data?.nama ?? "Siklus terpilih");
        setKontrolAktif(k.data ? Boolean(k.data.aktif) : null);
        setBagian((b.data ?? []).map((r) => ({
          akun_id: r.akun_id,
          saldo: Number(r.saldo ?? 0),
          cadangan: Number(r.cadangan ?? 0),
          tersedia: Number(r.tersedia ?? 0),
        })));
      } catch (e) {
        if (!batal) setError(getErrMsg(e, "Rincian saldo siklus belum dapat dimuat."));
      } finally {
        if (!batal) setMuat(false);
      }
    })();
    return () => { batal = true; };
  }, [buka, siklusId]);

  return <View style={styles.box}>
    <TouchableOpacity style={styles.toggle} onPress={() => setBuka((v) => !v)} accessibilityRole="button">
      <Text style={styles.toggleText}>{buka ? "Tutup rincian saldo" : "Lihat rincian saldo siklus"}</Text>
    </TouchableOpacity>
    {buka ? <View style={styles.content}>
      <Text style={styles.title}>{namaSiklus || "Saldo siklus ini"}</Text>
      <Text style={styles.note}>Saldo fisik rekening dapat memuat uang beberapa siklus. Untuk transaksi ini, periksa saldo tersedia pada siklus di bawah.</Text>
      {kontrolAktif === false ? <Text style={styles.warning}>Kontrol saldo lintas siklus belum aktif. Saldo ini adalah rincian alokasi, belum jaminan bahwa seluruh saldo lama sudah direkonsiliasi.</Text> : null}
      {muat ? <Text style={styles.note}>Memuat saldo…</Text> : error ? <Text style={styles.error}>{error}</Text> : akunList.length === 0 ? <Text style={styles.note}>Belum ada akun dana aktif.</Text> : akunList.map((a) => {
        const r = bagian.find((x) => x.akun_id === a.id);
        return <View key={a.id} style={styles.row}>
          <Text style={styles.account}>{a.nama}</Text>
          <Text style={styles.note}>Saldo fisik akun: {formatRupiah(Number(a.saldo ?? 0))}</Text>
          <Text style={styles.note}>Saldo siklus: {formatRupiah(r?.saldo ?? 0)} · Cadangan: {formatRupiah(r?.cadangan ?? 0)}</Text>
          <Text style={styles.available}>Tersedia untuk transaksi siklus: {formatRupiah(r?.tersedia ?? 0)}</Text>
        </View>;
      })}
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: warna.sage_B5CBB8, borderRadius: 9, backgroundColor: warna.biruAbu_F5FAF5, marginTop: 8 },
  toggle: { paddingHorizontal: 10, paddingVertical: 9 },
  toggleText: { color: warna.hijau_145A32, fontWeight: "700", fontSize: 13 },
  content: { padding: 10, paddingTop: 0, gap: 7 },
  title: { color: warna.hijau_174B27, fontWeight: "700", fontSize: 13 },
  note: { color: warna.abu_4B5563, fontSize: 12 },
  error: { color: warna.merah_B42318, fontSize: 12 },
  row: { borderTopWidth: 1, borderTopColor: warna.sage_D9E7DA, paddingTop: 7, gap: 3 },
  account: { color: warna.hijau_26352B, fontWeight: "700", fontSize: 12 },
  available: { color: warna.hijau_145A32, fontWeight: "700", fontSize: 12 },
  warning: { color: warna.cokelat_8A4200, fontSize: 12, fontWeight: "600", backgroundColor: warna.kuning_FFF4DE, padding: 8, borderRadius: 7 },
});
