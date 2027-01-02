import React, { useCallback, useEffect, useState } from "react";
import { Alert, Text, TextInput, TouchableOpacity, View } from "react-native";
import { supabase } from "../lib/supabase";
import { formatInputRibuan, formatRupiah } from "../lib/format";
import { getErrMsg, getPenggunaId, todayIso } from "../lib/utils";
import { warna } from "../lib/tema";

type Baris = { id:string; tanggal:string; kategori:string; uraian:string; nilai:number; bukti_ref:string|null; jenis:string; referensi_id:string|null; investor_id:string|null };
type Investor = { id:string; nama:string };
export default function KontribusiNonTunai({ siklusId, totalAset, onChanged }: { siklusId:string; totalAset:number; onChanged?:()=>void }) {
  const [rows,setRows]=useState<Baris[]>([]);
  const [investors,setInvestors]=useState<Investor[]>([]);
  const [pemilikId,setPemilikId]=useState<string|null>(null);
  const [kategori,setKategori]=useState("olah_lahan");
  const [uraian,setUraian]=useState("");
  const [nilai,setNilai]=useState("");
  const [bukti,setBukti]=useState("");
  const [tanggal,setTanggal]=useState(todayIso());
  const [editingId,setEditingId]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const muat=useCallback(async()=>{
    const [{data,error},{data:inv,error:invError}]=await Promise.all([
      supabase.from("kontribusi_non_tunai").select("id,tanggal,kategori,uraian,nilai,bukti_ref,jenis,referensi_id,investor_id")
      .eq("siklus_id",siklusId).order("created_at"),
      supabase.from("investor").select("id,nama").eq("siklus_id",siklusId).is("deleted_at",null).order("nama"),
    ]);
    if(error) throw error;
    if(invError) throw invError;
    setRows((data??[]) as Baris[]);
    setInvestors((inv??[]) as Investor[]);
  },[siklusId]);
  useEffect(()=>{void muat().catch(e=>Alert.alert("Gagal",getErrMsg(e,"Gagal memuat kontribusi.")));},[muat]);
  async function simpan(){
    const n=Number(nilai.replace(/\D/g,""));
    if(!uraian.trim()||!Number.isSafeInteger(n)||n<=0){Alert.alert("Periksa data","Uraian dan nilai positif wajib diisi.");return;}
    setBusy(true);
    try{
      const {error}=editingId
        ? await supabase.rpc("koreksi_kontribusi_non_tunai_berpihak",{p_siklus:siklusId,p_asal:editingId,p_tanggal:tanggal,
          p_kategori:kategori,p_uraian:uraian.trim(),p_nilai:n,p_bukti:bukti.trim()||null,p_pengguna:await getPenggunaId(),p_investor:pemilikId})
        : await supabase.rpc("catat_kontribusi_non_tunai_berpihak",{p_siklus:siklusId,p_tanggal:tanggal,
          p_kategori:kategori,p_uraian:uraian.trim(),p_nilai:n,p_bukti:bukti.trim()||null,p_pengguna:await getPenggunaId(),p_referensi:null,p_investor:pemilikId});
      if(error) throw error;
      setEditingId(null);setPemilikId(null);setKategori("olah_lahan");setTanggal(todayIso());
      setUraian("");setNilai("");setBukti("");await muat();onChanged?.();
    }catch(e){Alert.alert("Gagal",getErrMsg(e,editingId?"Koreksi kontribusi belum tersimpan.":"Kontribusi belum tersimpan."));}
    finally{setBusy(false);}
  }
  function mulaiKoreksi(r:Baris){
    setEditingId(r.id);setPemilikId(r.investor_id);setKategori(r.kategori);setUraian(r.uraian);
    setNilai(formatInputRibuan(String(r.nilai)));setBukti(r.bukti_ref??"");setTanggal(r.tanggal);
  }
  function batalKoreksi(){
    setEditingId(null);setPemilikId(null);setKategori("olah_lahan");setUraian("");setNilai("");
    setBukti("");setTanggal(todayIso());
  }
  async function balikkan(r:Baris){
    Alert.alert("Koreksi kontribusi",`Buat entri pembalik untuk ${r.uraian} sebesar ${formatRupiah(Number(r.nilai))}? Riwayat asal tetap disimpan.`,[
      {text:"Batal",style:"cancel"},{text:"Buat pembalik",style:"destructive",onPress:async()=>{
        setBusy(true);
        try{
          const {error}=await supabase.rpc("catat_kontribusi_non_tunai_berpihak",{p_siklus:siklusId,p_tanggal:todayIso(),p_kategori:r.kategori,
            p_uraian:`Pembalik: ${r.uraian}`,p_nilai:-Number(r.nilai),p_bukti:null,p_pengguna:await getPenggunaId(),p_referensi:r.id,p_investor:r.investor_id});
          if(error) throw error;
          await muat();onChanged?.();
        }catch(e){Alert.alert("Gagal",getErrMsg(e,"Koreksi belum tersimpan."));}
        finally{setBusy(false);}
      }}
    ]);
  }
  const kategoriList=["olah_lahan","mulsa","ajir","tali","aset_lain"];
  const jumlah=rows.reduce((a,r)=>a+Number(r.nilai),0);
  const namaPemilik=(id:string|null)=>id?investors.find(i=>i.id===id)?.nama??"Investor tidak ditemukan":"Pengelola";
  const sudahDibalik=new Set(rows.filter(r=>r.jenis==="pembalik"&&r.referensi_id).map(r=>r.referensi_id));
  return <View style={{gap:8,padding:12,backgroundColor:warna.lime_F1F8E9,borderRadius:10}}>
    <Text style={{fontWeight:"700",color:warna.hijauTua}}>Kontribusi modal non-tunai</Text>
    <Text>Terdaftar {formatRupiah(jumlah)} · Total modal tercatat {formatRupiah(totalAset)}</Text>
    {rows.map(r=><View key={r.id} style={{paddingVertical:5,borderBottomWidth:1,borderColor:warna.sage_DCE8D5}}>
      <Text style={{fontWeight:"600"}}>{r.uraian} · {formatRupiah(Number(r.nilai))}</Text>
      <Text style={{color:warna.abu_555555,fontSize:12}}>Pemilik kontribusi: {namaPemilik(r.investor_id)}</Text>
      <Text style={{color:warna.abu_666666,fontSize:12}}>{r.tanggal} · {r.kategori}{r.bukti_ref?` · Bukti ${r.bukti_ref}`:""}</Text>
      {r.jenis==="kontribusi"&&!sudahDibalik.has(r.id)&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:14}}>
        <TouchableOpacity disabled={busy} onPress={()=>mulaiKoreksi(r)}><Text style={{color:warna.biru,fontWeight:"600"}}>Koreksi rincian</Text></TouchableOpacity>
        <TouchableOpacity disabled={busy} onPress={()=>void balikkan(r)}><Text style={{color:warna.merah_B71C1C,fontWeight:"600"}}>Buat koreksi pembalik</Text></TouchableOpacity>
      </View>}
    </View>)}
    {jumlah!==totalAset?<Text style={{color:warna.merah_AA3333,fontSize:12}}>Selisih dari nilai modal non-tunai siklus {formatRupiah(totalAset-jumlah)}. Periksa data lama sebelum rekap.</Text>:null}
    <Text>{editingId?"Koreksi membuat pembalik dan baris pengganti; riwayat lama tetap tersimpan.":"Catat aset atas nama pihak yang menyumbangkan. Nilainya masuk ke porsi 40% pihak tersebut."}</Text>
    <Text style={{fontWeight:"600",color:warna.abu_444444}}>Pemilik kontribusi</Text>
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
      <TouchableOpacity onPress={()=>setPemilikId(null)} style={{padding:8,borderWidth:1,borderColor:pemilikId===null?warna.hijauTua:warna.abu_AAAAAA,borderRadius:8,backgroundColor:pemilikId===null?warna.hijauMuda:"white"}}><Text>Pengelola</Text></TouchableOpacity>
      {investors.map(i=><TouchableOpacity key={i.id} onPress={()=>setPemilikId(i.id)} style={{padding:8,borderWidth:1,borderColor:pemilikId===i.id?warna.hijauTua:warna.abu_AAAAAA,borderRadius:8,backgroundColor:pemilikId===i.id?warna.hijauMuda:"white"}}><Text>{i.nama}</Text></TouchableOpacity>)}
    </View>
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{kategoriList.map(k=><TouchableOpacity key={k} onPress={()=>setKategori(k)}
      style={{padding:7,borderWidth:1,borderColor:kategori===k?warna.hijauTua:warna.abu_AAAAAA,borderRadius:8,backgroundColor:kategori===k?warna.hijauMuda:"white"}}><Text>{k.replaceAll("_"," ")}</Text></TouchableOpacity>)}</View>
    <TextInput value={uraian} onChangeText={setUraian} placeholder="Uraian, misalnya olah lahan petak barat" style={styles.input}/>
    <TextInput value={nilai} onChangeText={t=>setNilai(formatInputRibuan(t))} placeholder="Nilai yang disepakati (Rp)" keyboardType="numeric" style={styles.input}/>
    <TextInput value={tanggal} onChangeText={setTanggal} placeholder="Tanggal YYYY-MM-DD" style={styles.input}/>
    <TextInput value={bukti} onChangeText={setBukti} placeholder="ID bukti Telegram (opsional)" style={styles.input}/>
    <TouchableOpacity disabled={busy} onPress={()=>void simpan()} style={{padding:11,backgroundColor:warna.hijauTua,borderRadius:8,alignItems:"center"}}>
      <Text style={{color:"white",fontWeight:"700"}}>{busy?"Menyimpan…":editingId?"Simpan koreksi rincian":"+ Tambah rincian kontribusi"}</Text>
    </TouchableOpacity>
    {editingId?<TouchableOpacity disabled={busy} onPress={batalKoreksi} style={{padding:9,alignItems:"center"}}><Text style={{color:warna.abu_555555,fontWeight:"600"}}>Batal koreksi</Text></TouchableOpacity>:null}
  </View>;
}
const styles={input:{borderWidth:1,borderColor:warna.abu_AAAAAA,backgroundColor:"white",borderRadius:8,padding:9} as const};
