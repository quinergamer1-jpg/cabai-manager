import React from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import type { AkunDana } from "../lib/akun";
import { warna } from "../lib/tema";
import RincianSaldoSiklus from "./RincianSaldoSiklus";

export type BagianAkunInput = { jumlahStr: string; metode: "tunai" | "transfer"; akunId: string | null; sumber?: "kas" | "cadangan" };
export function bagianBaru(jumlah = 0, sumber: "kas" | "cadangan" = "kas"): BagianAkunInput {
  return { jumlahStr: jumlah ? formatInputRibuan(String(jumlah)) : "", metode: "tunai", akunId: null, sumber };
}
export function angkaBagian(p: BagianAkunInput[]) {
  return p.map(b => ({ ...b, jumlah: Number(b.jumlahStr.replace(/\D/g, "") || "0") }));
}
export default function BagianAkun({ value, onChange, akun, total, izinkanCadangan = false, rincianSaldoAkun, onKelolaAkunDana, siklusId }: {
  value: BagianAkunInput[]; onChange: (v: BagianAkunInput[]) => void; akun: AkunDana[]; total: number; izinkanCadangan?: boolean;
  rincianSaldoAkun?: Record<string, { saldoFisik: number; saldoSiklus: number; cadangan: number; tersedia: number }>;
  onKelolaAkunDana?: () => void;
  siklusId?: string | null;
}) {
  const ubah = (i: number, b: Partial<BagianAkunInput>) => onChange(value.map((v, n) => n === i ? { ...v, ...b } : v));
  const terisi = angkaBagian(value).reduce((a,b) => a+b.jumlah, 0);
  const akunMetode = (metode: "tunai" | "transfer") => akun.filter(a =>
    a.aktif && (metode === "tunai" ? a.jenis === "kas" : a.jenis === "bank" || a.jenis === "ewallet"),
  );
  return <View style={s.box}>
    <Text style={s.title}>Rincian akun dana</Text>
    {siklusId ? <RincianSaldoSiklus siklusId={siklusId} akunList={akun} /> : null}
    {value.map((b,i) => <View key={i} style={s.row}>
      <Text style={s.title}>Bagian {i+1}</Text>
      <TextInput style={s.input} value={b.jumlahStr} keyboardType="numeric" placeholder="Nominal Rp" onChangeText={t => ubah(i,{jumlahStr:formatInputRibuan(t)})} />
      <View style={s.wrap}>{(["tunai","transfer"] as const).filter(m => akunMetode(m).length > 0).map(m => <TouchableOpacity key={m} style={[s.chip,b.sumber!=="cadangan" && b.metode===m && s.active]} onPress={() => ubah(i,{metode:m,sumber:"kas",akunId:null})}><Text>{m === "tunai" ? "Tunai" : "Transfer"}</Text></TouchableOpacity>)}
        {izinkanCadangan && <TouchableOpacity style={[s.chip,b.sumber==="cadangan" && s.active]} onPress={() => ubah(i,{sumber:"cadangan",metode:"tunai",akunId:null})}><Text>Cadangan</Text></TouchableOpacity>}
      </View>
      <View style={s.wrap}>{akun.filter(a => a.aktif && (b.sumber === "cadangan" || (b.metode === "tunai" ? a.jenis === "kas" : a.jenis !== "kas"))).map(a => {
        const saldo = rincianSaldoAkun?.[a.id];
        return <TouchableOpacity key={a.id} style={[s.chip,b.akunId===a.id && s.active]} onPress={() => ubah(i,{akunId:a.id})}>
          <Text>{a.nama}</Text>
          {rincianSaldoAkun ? <Text style={s.balance}>
            Total {formatRupiah(saldo?.saldoFisik ?? a.saldo_awal)} · Siklus {formatRupiah(saldo?.saldoSiklus ?? 0)} · Cadangan {formatRupiah(saldo?.cadangan ?? 0)} · Tersedia {formatRupiah(saldo?.tersedia ?? 0)}
          </Text> : null}
        </TouchableOpacity>;
      })}{b.sumber !== "cadangan" && akunMetode(b.metode).length === 0
        ? <View style={{ gap: 5 }}>
            <Text style={s.empty}>Tidak ada akun aktif untuk metode ini. Pilih metode yang tersedia atau tambahkan akun terlebih dahulu.</Text>
            {onKelolaAkunDana ? <TouchableOpacity style={s.chip} onPress={onKelolaAkunDana}><Text>+ Kelola Akun Dana</Text></TouchableOpacity> : null}
          </View>
        : null}</View>
      {value.length > 1 && <TouchableOpacity onPress={() => onChange(value.filter((_,n) => n!==i))}><Text style={s.remove}>Hapus bagian</Text></TouchableOpacity>}
    </View>)}
    <TouchableOpacity style={s.chip} onPress={() => onChange([...value,bagianBaru()])}><Text>+ Tambah akun</Text></TouchableOpacity>
    <Text>Total bagian {formatRupiah(terisi)} · Target {formatRupiah(total)}</Text>
  </View>;
}
const s = StyleSheet.create({box:{gap:8,padding:10,backgroundColor:warna.hijauPucat,borderRadius:10},row:{gap:5},title:{fontWeight:"700",color:warna.hijauTua},input:{backgroundColor:"white",borderWidth:1,borderColor:warna.abu_AAAAAA,borderRadius:8,padding:9},wrap:{flexDirection:"row",flexWrap:"wrap",gap:6},chip:{padding:8,borderRadius:8,borderWidth:1,borderColor:warna.abu_AAAAAA},balance:{fontSize:11,color:warna.teksPudar2,marginTop:3,maxWidth:260},empty:{fontSize:12,color:warna.merah,alignSelf:"center",paddingVertical:6},active:{backgroundColor:warna.hijauTerang,borderColor:warna.hijauTua},remove:{color:warna.merah_B71C1C}});
