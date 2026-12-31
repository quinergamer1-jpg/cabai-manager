// supabase/functions/laporan-mingguan/index.ts
// Laporan mingguan otomatis ke grup investor & pengelola (Senin 19.00 WIB / 12.00 UTC).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function formatRp(n: number): string {
  return "Rp" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

async function kirimPesan(chatId: number, text: string): Promise<void> {
  if (!TELEGRAM_BOT_TOKEN) return;
  await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  try {
    const tujuhHariLalu = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const [{ data: siklusList }, { data: chatList }] = await Promise.all([
      supabase
        .from("siklus")
        .select("id, nama, tanggal_mulai, kebutuhan_modal")
        .is("ditutup_at", null)
        .order("created_at", { ascending: false }),
      supabase
        .from("chat_telegram")
        .select("chat_id, peran, siklus_id, investor_id")
        .eq("aktif", true),
    ]);

    if (!siklusList || siklusList.length === 0 || !chatList || chatList.length === 0) {
      return new Response(JSON.stringify({ ok: true, terkirim: 0 }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Petakan investor_id -> siklus_id untuk routing chat tanpa siklus_id
    const invIdsSemua = [...new Set((chatList ?? []).map((c) => c.investor_id).filter(Boolean))];
    const { data: invSiklus } = invIdsSemua.length
      ? await supabase.from("investor").select("id, siklus_id, nama").in("id", invIdsSemua)
      : { data: [] };
    const invSiklusMap = new Map((invSiklus ?? []).map((r) => [r.id, r.siklus_id]));
    const invNamaMap = new Map((invSiklus ?? []).map((r) => [r.id, r.nama]));

    const blokPerSiklus = new Map<string, string>();
    const statPerSiklus = new Map<string, { laba: number; kebModal: number; modalKembali: number }>();
    for (const s of siklusList) {
      // setoran tidak punya siklus_id — relasi lewat investor; investor punya deleted_at, setoran tidak
      const { data: invRows } = await supabase
        .from("investor")
        .select("id")
        .eq("siklus_id", s.id)
        .is("deleted_at", null);
      const invIds = (invRows ?? []).map((r) => r.id);

      const [
        { data: app },
        { data: beli },
        { data: keluar },
        { data: petik },
        { data: cad },
        { data: per },
        { data: setoran },
        { data: talanganBelum },
        { data: upahBelum },
        { data: piutangBelum },
        { data: piuPel },
        { data: kasMasuk },
        { data: kasKeluar },
        { data: kasKeluarTal },
        { data: petikAll },
      ] = await Promise.all([
        supabase.from("aplikasi").select("jenis").eq("siklus_id", s.id).gte("tanggal", tujuhHariLalu),
        supabase.from("pembelian").select("total, ongkir, produk:produk_id(nama)").eq("siklus_id", s.id).gte("tanggal", tujuhHariLalu),
        supabase.from("pengeluaran").select("kategori, total").eq("siklus_id", s.id).gte("tanggal", tujuhHariLalu),
        supabase.from("petikan").select("kg, omzet").eq("siklus_id", s.id).gte("tanggal", tujuhHariLalu),
        supabase
          .from("cadangan_mutasi")
          .select("saldo_sesudah")
          .eq("siklus_id", s.id)
          .order("created_at", { ascending: false })
          .limit(1),
        supabase
          .from("periode")
          .select("pengembalian_modal, sisa_modal, laba_periode")
          .eq("siklus_id", s.id)
          .order("nomor", { ascending: false }),
        invIds.length > 0
          ? supabase.from("setoran").select("jumlah").in("investor_id", invIds)
          : Promise.resolve({ data: [] }),
        supabase.from("talangan").select("id, pemberi, jumlah").eq("siklus_id", s.id).eq("status", "belum_lunas"),
        supabase.from("absensi").select("upah, pekerja:pekerja_id(nama)").eq("siklus_id", s.id).eq("status_bayar", "belum"),
        supabase
          .from("penjualan_piutang")
          .select("id, pembeli, jumlah, jatuh_tempo")
          .eq("siklus_id", s.id)
          .eq("status", "belum"),
        supabase.from("penjualan_piutang_pelunasan").select("piutang_id, jumlah").is("deleted_at", null),
        supabase.from("kas_masuk").select("jumlah").eq("siklus_id", s.id).gte("tanggal", tujuhHariLalu).is("deleted_at", null),
        supabase.from("kas_keluar").select("jumlah").eq("siklus_id", s.id).gte("tanggal", tujuhHariLalu).is("deleted_at", null),
        supabase.from("kas_keluar").select("referensi_id, jumlah").eq("siklus_id", s.id).eq("tujuan", "talangan").is("deleted_at", null),
        supabase.from("petikan").select("kg, omzet").eq("siklus_id", s.id),
      ]);

      const totalBeli = (beli ?? []).reduce((a, r) => a + Number(r.total), 0);
      const totalOngkir = (beli ?? []).reduce((a, r) => a + Number(r.ongkir ?? 0), 0);
      const totalKeluar = (keluar ?? []).reduce((a, r) => a + Number(r.total), 0);
      const totalKg = (petik ?? []).reduce((a, r) => a + Number(r.kg), 0);
      const totalOmzet = (petik ?? []).reduce((a, r) => a + Number(r.omzet), 0);
      const totalKgSemua = (petikAll ?? []).reduce((a, r) => a + Number(r.kg), 0);
      const totalOmzetSemua = (petikAll ?? []).reduce((a, r) => a + Number(r.omzet), 0);

      // Aktivitas per jenis
      const LABEL_JENIS: Record<string, string> = {
        semprot: "Semprot", kocor: "Kocor", pupuk_dasar: "Pupuk", pupuk_susulan: "Pupuk susulan",
      };
      const appPerJenis = new Map<string, number>();
      for (const a of app ?? []) {
        appPerJenis.set(a.jenis, (appPerJenis.get(a.jenis) ?? 0) + 1);
      }
      const ringkasanAktivitas = [...appPerJenis.entries()]
        .map(([j, n]) => `${LABEL_JENIS[j] ?? j}: ${n}x`)
        .join(" | ") || "tidak ada";

      // Pembelian per produk (top 3)
      const beliPerProduk = new Map<string, number>();
      for (const b of beli ?? []) {
        const nama = (b as any).produk?.nama ?? "Lainnya";
        beliPerProduk.set(nama, (beliPerProduk.get(nama) ?? 0) + Number(b.total));
      }
      const topBeli = [...beliPerProduk.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([n, v]) => `${n} ${formatRp(v)}`)
        .join(", ");

      // Pengeluaran per kategori
      const keluarPerKat = new Map<string, number>();
      for (const k of keluar ?? []) {
        keluarPerKat.set(k.kategori ?? "lain", (keluarPerKat.get(k.kategori ?? "lain") ?? 0) + Number(k.total));
      }
      const rincianKeluar = [...keluarPerKat.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k}: ${formatRp(v)}`)
        .join(" | ");
      const saldoCad = Number(cad?.[0]?.saldo_sesudah ?? 0);
      const modalKembali = (per ?? []).reduce((a, r) => a + Number(r.pengembalian_modal), 0);
      const sisaModal = per?.[0] ? Number(per[0].sisa_modal) : Number(s.kebutuhan_modal);
      const totalLaba = (per ?? []).reduce((a, r) => a + Number(r.laba_periode ?? 0), 0);
      const kebModal = Number(s.kebutuhan_modal ?? 0);
      const pctModal = kebModal > 0 ? Math.min(100, Math.round((modalKembali / kebModal) * 100)) : 0;

      // Bagi hasil sesuai MoU: pemilik modal (investor) 40%, pengelola 60%
      let sambutanFase = "";
      if (sisaModal > 0) {
        sambutanFase = `🌱 *Fase Pengembalian Modal (${pctModal}%)*: Terus semangat! Sisa modal yang perlu ditutup ${formatRp(sisaModal)}.`;
      } else if (kebModal > 0 && totalLaba >= kebModal * 0.5) {
        const hakInvestor = Math.round(totalLaba * 0.4);
        const hakPengelola = totalLaba - hakInvestor;
        sambutanFase = `🚀🔥 *LUAR BIASA! Keuntungan Tinggi!* Modal 100% kembali & laba bersih mencapai ${formatRp(totalLaba)} (Investor 40%: ${formatRp(hakInvestor)} | Pengelola 60%: ${formatRp(hakPengelola)}). Selamat & sukses selalu!`;
      } else {
        const hakInvestor = Math.round(totalLaba * 0.4);
        const hakPengelola = totalLaba - hakInvestor;
        sambutanFase = `🎉 *Selamat! Sudah Balik Modal 100%!* Laba bersih sementara ${formatRp(totalLaba)} (Investor 40%: ${formatRp(hakInvestor)} | Pengelola 60%: ${formatRp(hakPengelola)}).`;
      }

      const totalSetoran = (setoran ?? []).reduce((a, r) => a + Number(r.jumlah ?? 0), 0);
      const pctSetoran = kebModal > 0 ? Math.min(100, Math.round((totalSetoran / kebModal) * 100)) : 0;

      // Sisa talangan = jumlah - cicilan kas_keluar (pelunasan parsial)
      const talTerbayar = new Map<string, number>();
      for (const k of kasKeluarTal ?? []) {
        if (!k.referensi_id) continue;
        talTerbayar.set(k.referensi_id, (talTerbayar.get(k.referensi_id) ?? 0) + Number(k.jumlah));
      }
      const totalTalangan = (talanganBelum ?? []).reduce(
        (a, r) => a + Math.max(0, Number(r.jumlah) - (talTerbayar.get(r.id) ?? 0)),
        0,
      );
      const totalUpahBelum = (upahBelum ?? []).reduce((a, r) => a + Number(r.upah ?? 0), 0);

      // Sisa piutang = jumlah - pelunasan tercatat
      const piuTerbayar = new Map<string, number>();
      for (const pl of piuPel ?? []) {
        piuTerbayar.set(pl.piutang_id, (piuTerbayar.get(pl.piutang_id) ?? 0) + Number(pl.jumlah));
      }
      const hariIni = new Date().toISOString().slice(0, 10);
      let totalPiutang = 0;
      let piutangTerlambat = 0;
      const detailPiutang: string[] = [];
      for (const p of piutangBelum ?? []) {
        const sisa = Math.max(0, Number(p.jumlah) - (piuTerbayar.get(p.id) ?? 0));
        totalPiutang += sisa;
        const terlambat = !!(p.jatuh_tempo && String(p.jatuh_tempo) < hariIni);
        if (terlambat) piutangTerlambat++;
        detailPiutang.push(
          `  • ${p.pembeli ?? "?"} — ${formatRp(sisa)}${p.jatuh_tempo ? ` (tempo ${String(p.jatuh_tempo).slice(0, 10)})` : ""}${terlambat ? " ⚠️TERLAMBAT" : ""}`,
        );
      }
      const totalKasMasuk = (kasMasuk ?? []).reduce((a, r) => a + Number(r.jumlah ?? 0), 0);
      const totalKasKeluar = (kasKeluar ?? []).reduce((a, r) => a + Number(r.jumlah ?? 0), 0);

      // Upah belum per pekerja
      const upahPerPekerja = new Map<string, number>();
      for (const u of upahBelum ?? []) {
        const nama = (u as any).pekerja?.nama ?? "Pekerja";
        upahPerPekerja.set(nama, (upahPerPekerja.get(nama) ?? 0) + Number(u.upah));
      }
      const rincianUpah = [...upahPerPekerja.entries()]
        .map(([n, v]) => `${n}: ${formatRp(v)}`)
        .join(" | ");

      // Talangan detail (max 3)
      const detailTalangan = (talanganBelum ?? [])
        .slice(0, 3)
        .map((t) => {
          const sisa = Math.max(0, Number(t.jumlah) - (talTerbayar.get(t.id) ?? 0));
          return `  • ${t.pemberi ?? "?"} — sisa ${formatRp(sisa)}`;
        });

      const catatanKondisi: string[] = [];
      if (kebModal > 0 && pctSetoran < 75) {
        catatanKondisi.push(`⚠️ Setoran modal baru ${pctSetoran}% (<75% minimum), kurang ${formatRp(kebModal - totalSetoran)}.`);
      } else if (kebModal > 0 && totalSetoran < kebModal) {
        catatanKondisi.push(`ℹ️ Setoran modal ${pctSetoran}% (kurang ${formatRp(kebModal - totalSetoran)} untuk 100%).`);
      }
      // Detail utang/piutang sudah ada di bagian "Tagihan" — di sini hanya alert penting
      if (piutangTerlambat > 0) catatanKondisi.push(`⚠️ ${piutangTerlambat} piutang LEWAT jatuh tempo — segera tagih`);

      const hst = s.tanggal_mulai
        ? Math.max(0, Math.floor((new Date(hariIni).getTime() - new Date(s.tanggal_mulai).getTime()) / 86400000))
        : null;

      const estimasiBiayaPerKg = totalKg > 0 ? Math.round((totalBeli + totalKeluar) / totalKg) : null;

      const blok = [
        `📊 *${s.nama}* (Rekap 7 hari terakhir)`,
        s.tanggal_mulai ? `🗓 Mulai ${String(s.tanggal_mulai).slice(0, 10)}${hst !== null ? ` · HST ${hst}` : ""}` : "",
        "",
        sambutanFase,
        ...catatanKondisi,
        "",
        `*Aktivitas lapangan:* ${ringkasanAktivitas}`,
        `*Keuangan 7 hari:*`,
        `- Pembelian: ${formatRp(totalBeli)}${topBeli ? ` (${topBeli})` : ""}${totalOngkir > 0 ? ` · ongkir ${formatRp(totalOngkir)}` : ""}`,
        `- Pengeluaran: ${formatRp(totalKeluar)}${rincianKeluar ? ` [${rincianKeluar}]` : ""}`,
        `- Kas masuk: ${formatRp(totalKasMasuk)} | Kas keluar: ${formatRp(totalKasKeluar)}`,
        `- Panen: ${totalKg} kg = ${formatRp(totalOmzet)}${estimasiBiayaPerKg ? ` · estimasi biaya/kg ${formatRp(estimasiBiayaPerKg)}` : ""}`,
        "",
        `*Posisi siklus:*`,
        `- Total panen: ${totalKgSemua} kg (${formatRp(totalOmzetSemua)})`,
        `- Saldo cadangan: ${formatRp(saldoCad)}`,
        `- Modal kembali: ${formatRp(modalKembali)} | Sisa: ${formatRp(sisaModal)}`,
        "",
        `*Tagihan:*`,
        `- Setoran modal investor: ${pctSetoran}% (${formatRp(totalSetoran)} / ${formatRp(kebModal)})`,
        totalPiutang > 0
          ? `- Piutang belum masuk: ${formatRp(totalPiutang)} (${piutangBelum?.length ?? 0} tagihan${piutangTerlambat ? `, ${piutangTerlambat} terlambat` : ""})\n${detailPiutang.slice(0, 5).join("\n")}${(piutangBelum?.length ?? 0) > 5 ? "\n  …dan lainnya" : ""}`
          : "- Piutang: tidak ada",
        totalUpahBelum > 0
          ? `- Upah belum dibayar: ${formatRp(totalUpahBelum)} (${upahBelum?.length ?? 0} catatan)${rincianUpah ? ` [${rincianUpah}]` : ""}`
          : "- Upah: lunas semua",
        totalTalangan > 0
          ? `- Talangan belum lunas: ${formatRp(totalTalangan)}\n${detailTalangan.join("\n")}`
          : "- Talangan: lunas semua",
      ]
        .filter(Boolean)
        .join("\n");
      blokPerSiklus.set(s.id, blok);
      statPerSiklus.set(s.id, { laba: totalLaba, kebModal, modalKembali });
    }

    const [{ data: akunList }, { data: prodMinList }] = await Promise.all([
      supabase
        .from("akun_dana")
        .select("nama, jenis, saldo")
        .eq("aktif", true)
        .order("nama", { ascending: true }),
      supabase
        .from("produk")
        .select("id, nama, satuan_default, stok_min")
        .not("stok_min", "is", null)
        .is("deleted_at", null),
    ]);
    const barisAkun =
      akunList && akunList.length > 0
        ? `\n\n*Ringkasan Saldo Akun (Cash / Bank / E-Wallet):*\n` +
          akunList
            .map((a: { nama: string; jenis: string; saldo: number }) => `- ${a.nama} (${a.jenis}): ${formatRp(Number(a.saldo ?? 0))}`)
            .join("\n")
        : "";

    let barisStokMenipis = "";
    if (prodMinList && prodMinList.length > 0) {
      const pIds = prodMinList.map((p: { id: string }) => p.id);
      const [{ data: beliAll }, { data: appAll }] = await Promise.all([
        supabase.from("pembelian").select("produk_id, jumlah").in("produk_id", pIds).is("deleted_at", null),
        supabase.from("aplikasi").select("produk_id, jumlah_habis").in("produk_id", pIds).is("deleted_at", null),
      ]);
      const masuk = new Map<string, number>();
      const keluar = new Map<string, number>();
      for (const b of beliAll ?? []) {
        masuk.set(b.produk_id, (masuk.get(b.produk_id) ?? 0) + Number(b.jumlah ?? 0));
      }
      for (const a of appAll ?? []) {
        keluar.set(a.produk_id, (keluar.get(a.produk_id) ?? 0) + Number(a.jumlah_habis ?? 0));
      }
      const menipis = prodMinList
        .map((p: { id: string; nama: string; satuan_default: string; stok_min: number }) => ({
          ...p,
          sisa: (masuk.get(p.id) ?? 0) - (keluar.get(p.id) ?? 0),
        }))
        .filter((p) => p.sisa <= Number(p.stok_min));
      if (menipis.length > 0) {
        barisStokMenipis =
          `\n\n*⚠️ Peringatan Stok Menipis:*\n` +
          menipis
            .map((p) => `- ${p.nama}: sisa ${p.sisa} ${p.satuan_default} (batas min ${p.stok_min})`)
            .join("\n");
      }
    }

    const jamWib = (new Date().getUTCHours() + 7) % 24;
    const salam =
      jamWib < 11
        ? "Selamat pagi"
        : jamWib < 15
          ? "Selamat siang"
          : jamWib < 18
            ? "Selamat sore"
            : "Selamat malam";

    // Routing per chat:
    //  - chat.siklus_id terisi        -> hanya siklus itu
    //  - chat.investor_id -> ikut siklus investor tsb
    //  - tidak terpetakan             -> SEMUA siklus (perilaku lama, untuk grup bersama)
    // Pemisahan data hanya terjadi kalau grup memang dipetakan ke siklus.
    let terkirim = 0;
    const cacheInvStats = new Map<string, { setoran: number; modalKembali: number; bagianLaba: number }>();
    for (const c of chatList ?? []) {
      let targetIds: string[];
      if (c.siklus_id) {
        targetIds = [c.siklus_id];
      } else if (c.investor_id && invSiklusMap.get(c.investor_id)) {
        targetIds = [invSiklusMap.get(c.investor_id)!];
      } else {
        targetIds = siklusList.map((s) => s.id);
      }
      let blok = targetIds
        .map((id) => blokPerSiklus.get(id))
        .filter(Boolean)
        .join("\n\n");
      if (!blok) continue;

      // Blok personal untuk chat terdaftar sebagai investor: posisi sesuai kontribusinya
      if (c.investor_id) {
        const invId = c.investor_id;
        const siklusInv = invSiklusMap.get(invId);
        const stat = siklusInv ? statPerSiklus.get(siklusInv) : null;
        if (siklusInv && stat) {
          if (!cacheInvStats.has(invId)) {
            const [{ data: setsInv }, { data: pbagi }] = await Promise.all([
              supabase.from("setoran").select("jumlah").eq("investor_id", invId),
              supabase
                .from("pembayaran_investor")
                .select("jenis, jumlah")
                .eq("investor_id", invId)
                .is("deleted_at", null),
            ]);
            cacheInvStats.set(invId, {
              setoran: (setsInv ?? []).reduce((a, r) => a + Number(r.jumlah ?? 0), 0),
              modalKembali: (pbagi ?? [])
                .filter((r) => r.jenis === "modal")
                .reduce((a, r) => a + Number(r.jumlah ?? 0), 0),
              bagianLaba: (pbagi ?? [])
                .filter((r) => r.jenis === "laba")
                .reduce((a, r) => a + Number(r.jumlah ?? 0), 0),
            });
          }
          const st = cacheInvStats.get(invId)!;
          const modalDasar = stat.kebModal > 0 ? stat.kebModal : 1;
          const porsiBps = Math.round((st.setoran * 10000) / modalDasar);
          const estimasiLaba = Math.round((stat.laba * 4000 * porsiBps) / 10000 / 10000);
          blok += `\n\n👤 *Posisi Anda, ${invNamaMap.get(invId) ?? "Investor"}:*\n- Setoran Anda: ${formatRp(st.setoran)} (porsi ${(porsiBps / 100).toFixed(1)}% modal)\n- Modal sudah kembali ke Anda: ${formatRp(st.modalKembali)}${st.bagianLaba > 0 ? `\n- Bagian laba sudah dibagikan: ${formatRp(st.bagianLaba)}` : ""}\n- Estimasi bagian laba sementara: ${formatRp(estimasiLaba)}`;
        }
      }

      const isGroup = Number(c.chat_id) < 0;
      const pesan = `${salam}, berikut *Laporan Mingguan & Update Pencapaian Cabai Manager*:\n\n${blok}${barisAkun}${isGroup ? barisStokMenipis : ""}`;
      await kirimPesan(Number(c.chat_id), pesan.length > 4000 ? pesan.slice(0, 3990) + "\n\n…(terpotong)" : pesan);
      terkirim++;
    }

    return new Response(JSON.stringify({ ok: true, terkirim }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Gagal mengirim laporan." }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
});
