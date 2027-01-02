// supabase/functions/telegram-bot/index.ts
// Bot Telegram Cabai Manager (docs/bot.md)
// Dijalankan sebagai Supabase Edge Function (webhook).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { formatTanggalLengkap } from "../../../packages/core/src/tanggal.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

function formatRp(n: number): string {
  return "Rp" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function parseAngka(s: string): number {
  return Number(s.replace(/\./g, "").replace(",", "."));
}

async function pilihToko(nama: string, chatId: number): Promise<string | null> {
  if (!nama.trim()) {
    await kirimPesan(chatId, "Nama toko atau penjual online/offline wajib diisi.");
    return null;
  }
  try {
    const bersih = nama.trim().replace(/\s+/g, " ");
    const { data, error } = await supabase.from("toko").select("id, nama").is("deleted_at", null);
    if (error) throw error;
    const lama = data?.find((t) => t.nama.toLowerCase().trim().replace(/\s+/g, " ") === bersih.toLowerCase());
    if (lama) return lama.id;
    const baru = await supabase.from("toko").insert({ nama: bersih }).select("id").single();
    if (baru.error) throw baru.error;
    return baru.data.id;
  } catch {
    await kirimPesan(chatId, "Toko belum dapat dipilih atau ditambahkan. Periksa daftar toko di aplikasi.");
    return null;
  }
}

async function getStokMap(siklusId: string) {
  const [{ data: prodList }, { data: beliList }, { data: appList }] = await Promise.all([
    supabase.from("produk").select("id, nama, satuan_default").is("deleted_at", null).order("nama"),
    supabase.from("pembelian").select("produk_id, jumlah").eq("siklus_id", siklusId),
    supabase.from("aplikasi").select("produk_id, jumlah_habis").eq("siklus_id", siklusId),
  ]);
  const masuk: Record<string, number> = {};
  for (const b of beliList ?? []) masuk[b.produk_id] = (masuk[b.produk_id] ?? 0) + Number(b.jumlah);
  const keluar: Record<string, number> = {};
  for (const a of appList ?? []) keluar[a.produk_id] = (keluar[a.produk_id] ?? 0) + Number(a.jumlah_habis);

  return (prodList ?? []).map((p) => ({
    ...p,
    stok: Number(((masuk[p.id] ?? 0) - (keluar[p.id] ?? 0)).toFixed(3)),
  }));
}

async function kirimPesan(chatId: number, text: string): Promise<void> {
  if (!TELEGRAM_BOT_TOKEN) {
    console.error("TELEGRAM_BOT_TOKEN kosong");
    return;
  }
  const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  if (!res.ok) {
    console.error("Telegram sendMessage gagal:", res.status, await res.text());
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("OK", { status: 200 });
  }

  try {
    const update = await req.json();
    const message = update?.message;
    if (!message?.chat?.id || !message?.text) {
      return new Response("OK", { status: 200 });
    }

    const chatId: number = message.chat.id;
    const text: string = String(message.text).trim();
    const [cmd] = text.split(/\s+/);

    // Otorisasi: hanya chat_id yang terdaftar dan aktif di chat_telegram
    const { data: terdaftar, error: errTerdaftar } = await supabase
      .from("chat_telegram")
      .select("id, nama, peran, investor_id, siklus_id, aktif")
      .eq("chat_id", chatId)
      .eq("aktif", true)
      .maybeSingle();

    if (errTerdaftar) {
      console.error("Query chat_telegram error:", errTerdaftar.message);
    }

    if (!terdaftar) {
      console.log("Chat tidak terdaftar atau nonaktif:", chatId);
      // Sesuai docs/bot.md: chat tidak terdaftar tidak dibalas
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/start" || cmd === "/bantuan") {
      const isi =
        terdaftar.peran === "investor"
          ? "Perintah investor:\n/status — lihat porsi sendiri\n/bantuan — daftar perintah"
          : "Perintah Cabai Manager:\n/siklus — info siklus & dana\n/stok — cek sisa stok produk\n/hpp — estimasi HPP per kg\n/topproduk — produk terbanyak\n/biaya [kategori/produk] — rincian biaya\n/kendala — rekap pengamatan lahan\n/saldo — saldo cadangan\n/status — modal kembali & sisa\n/laporan — ringkasan terbaru\n/semprot <produk> <jumlah>\n/kocor <produk> <jumlah>\n/pupuk <produk> <jumlah>\n/beli <produk> <jumlah> <harga> | <toko>\n/beli_nota <toko> | <rincian> | <ongkir>\n/panen <kg> <harga>";
      await kirimPesan(chatId, isi);
      return new Response("OK", { status: 200 });
    }

    // Resolve siklus untuk chat ini: mapping eksplisit > siklus investor > siklus terbuka terbaru
    let siklusIdTarget: string | null = terdaftar.siklus_id ?? null;
    if (!siklusIdTarget && terdaftar.investor_id) {
      const { data: inv } = await supabase
        .from("investor")
        .select("siklus_id")
        .eq("id", terdaftar.investor_id)
        .maybeSingle();
      siklusIdTarget = inv?.siklus_id ?? null;
    }

    let siklus: { id: string; nama: string; kebutuhan_modal: number; aset_nilai: number } | null = null;
    if (siklusIdTarget) {
      const { data } = await supabase
        .from("siklus")
        .select("id, nama, kebutuhan_modal, aset_nilai")
        .eq("id", siklusIdTarget)
        .maybeSingle();
      siklus = data ?? null;
    }
    if (!siklus) {
      const { data } = await supabase
        .from("siklus")
        .select("id, nama, kebutuhan_modal, aset_nilai")
        .is("ditutup_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      siklus = data ?? null;
    }

    if (!siklus) {
      await kirimPesan(chatId, "Belum ada siklus aktif.");
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/saldo" && terdaftar.peran === "pengelola") {
      const { data: cad } = await supabase
        .from("cadangan_mutasi")
        .select("saldo_sesudah")
        .eq("siklus_id", siklus.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      await kirimPesan(chatId, `Saldo dana pemeliharaan: ${formatRp(Number(cad?.saldo_sesudah ?? 0))}`);
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/status") {
      const { data: perList } = await supabase
        .from("periode")
        .select("pengembalian_modal, sisa_modal")
        .eq("siklus_id", siklus.id)
        .order("nomor", { ascending: false });

      const modalKembali = (perList ?? []).reduce((a, r) => a + Number(r.pengembalian_modal), 0);
      const sisaModal = perList?.[0] ? Number(perList[0].sisa_modal) : Number(siklus.kebutuhan_modal);

      await kirimPesan(
        chatId,
        `Siklus: ${siklus.nama}\nModal kembali: ${formatRp(modalKembali)}\nSisa modal: ${formatRp(sisaModal)}`,
      );
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/laporan" && terdaftar.peran === "pengelola") {
      const { data: pet } = await supabase
        .from("petikan")
        .select("tanggal, kg, omzet")
        .eq("siklus_id", siklus.id)
        .order("tanggal", { ascending: false })
        .limit(1)
        .maybeSingle();

      const infoPetik = pet
        ? `Petikan terakhir: ${pet.kg} kg (${formatRp(Number(pet.omzet))}) pada ${formatTanggalLengkap(pet.tanggal, true)}`
        : "Petikan terakhir: belum ada data";
      await kirimPesan(chatId, `${siklus.nama}\n${infoPetik}`);
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/hpp" && terdaftar.peran !== "investor") {
      const [{ data: beli }, { data: keluar }, { data: petik }, { data: abs }] = await Promise.all([
        supabase.from("pembelian").select("total").eq("siklus_id", siklus.id),
        supabase.from("pengeluaran").select("total").eq("siklus_id", siklus.id),
        supabase.from("petikan").select("kg").eq("siklus_id", siklus.id),
        supabase.from("absensi").select("upah").eq("siklus_id", siklus.id),
      ]);
      const totalUpah = (abs ?? []).reduce((a, r) => a + Number(r.upah), 0);
      const totalBiaya =
        (beli ?? []).reduce((a, r) => a + Number(r.total), 0) +
        (keluar ?? []).reduce((a, r) => a + Number(r.total), 0) +
        totalUpah;
      const totalKg = (petik ?? []).reduce((a, r) => a + Number(r.kg), 0);
      const hppPerKg = totalKg > 0 ? Math.round(totalBiaya / totalKg) : 0;
      await kirimPesan(
        chatId,
        `HPP (${siklus.nama}):\nTotal biaya (termasuk upah): ${formatRp(totalBiaya)}\nTotal panen: ${totalKg} kg\nHPP/kg: ${totalKg > 0 ? formatRp(hppPerKg) : "belum ada panen"}`,
      );
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/topproduk" && terdaftar.peran !== "investor") {
      const [{ data: prodList }, { data: beliList }, { data: appList }] = await Promise.all([
        supabase.from("produk").select("id, nama, satuan_default").is("deleted_at", null),
        supabase.from("pembelian").select("produk_id, total").eq("siklus_id", siklus.id),
        supabase.from("aplikasi").select("produk_id, jumlah_habis").eq("siklus_id", siklus.id),
      ]);
      const nilaiMap: Record<string, number> = {};
      for (const b of beliList ?? []) nilaiMap[b.produk_id] = (nilaiMap[b.produk_id] ?? 0) + Number(b.total);
      const pakaiMap: Record<string, number> = {};
      for (const a of appList ?? []) pakaiMap[a.produk_id] = (pakaiMap[a.produk_id] ?? 0) + Number(a.jumlah_habis);

      const ranking = (prodList ?? [])
        .map((p) => ({
          nama: p.nama,
          satuan: p.satuan_default,
          pakai: pakaiMap[p.id] ?? 0,
          nilai: nilaiMap[p.id] ?? 0,
        }))
        .filter((r) => r.pakai > 0 || r.nilai > 0)
        .sort((a, b) => b.nilai - a.nilai)
        .slice(0, 5);

      if (ranking.length === 0) {
        await kirimPesan(chatId, "Belum ada pemakaian atau pembelian produk.");
      } else {
        const baris = ranking.map(
          (r, i) => `${i + 1}. ${r.nama}: ${r.pakai} ${r.satuan} (${formatRp(r.nilai)})`,
        );
        await kirimPesan(chatId, `Top Produk (berdasarkan nilai):\n${baris.join("\n")}`);
      }
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/stok" && terdaftar.peran !== "investor") {
      const daftar = await getStokMap(siklus.id);
      if (daftar.length === 0) {
        await kirimPesan(chatId, "Belum ada produk terdaftar.");
      } else {
        const baris = daftar.map((p) => `- ${p.nama}: ${p.stok} ${p.satuan_default}`);
        await kirimPesan(chatId, `Stok (${siklus.nama}):\n${baris.join("\n")}`);
      }
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/siklus" && terdaftar.peran !== "investor") {
      const tunai = Number(siklus.kebutuhan_modal) - Number(siklus.aset_nilai);
      const { data: invs } = await supabase
        .from("investor")
        .select("id")
        .eq("siklus_id", siklus.id)
        .is("deleted_at", null);
      const ids = (invs ?? []).map((i) => i.id);
      let terkumpul = 0;
      if (ids.length > 0) {
        const { data: sets } = await supabase.from("setoran").select("jumlah").in("investor_id", ids);
        terkumpul = (sets ?? []).reduce((a, s) => a + Number(s.jumlah), 0);
      }
      await kirimPesan(
        chatId,
        `Siklus: ${siklus.nama}\nKebutuhan tunai: ${formatRp(tunai)}\nTerkumpul: ${formatRp(terkumpul)}`,
      );
      return new Response("OK", { status: 200 });
    }

    const parts = text.split(/\s+/);

    if (cmd === "/biaya" && terdaftar.peran !== "investor") {
      const filter = parts.slice(1).join(" ").trim().toLowerCase();
      const [{ data: prodList }, { data: beliList }, { data: keluarList }, { data: abs }] =
        await Promise.all([
          supabase.from("produk").select("id, nama, jenis").is("deleted_at", null),
          supabase.from("pembelian").select("produk_id, total").eq("siklus_id", siklus.id),
          supabase.from("pengeluaran").select("kategori, barang_jasa, total").eq("siklus_id", siklus.id),
          supabase.from("absensi").select("upah").eq("siklus_id", siklus.id),
        ]);

      const prodMap = new Map((prodList ?? []).map((p) => [p.id, p]));
      const totalUpah = (abs ?? []).reduce((a, r) => a + Number(r.upah), 0);

      if (!filter) {
        let beliPupuk = 0;
        let beliObat = 0;
        let beliLain = 0;
        for (const b of beliList ?? []) {
          const p = prodMap.get(b.produk_id);
          const t = Number(b.total);
          if (p?.jenis === "pupuk" || p?.jenis === "kocor") beliPupuk += t;
          else if (p?.jenis === "semprot") beliObat += t;
          else beliLain += t;
        }
        const keluarOp = (keluarList ?? []).reduce((a, r) => a + Number(r.total), 0);
        await kirimPesan(
          chatId,
          `Ringkasan Biaya (${siklus.nama}):\n- Pupuk/Kocor: ${formatRp(beliPupuk)}\n- Obat/Semprot: ${formatRp(beliObat)}\n- Pembelian lain: ${formatRp(beliLain)}\n- Pengeluaran ops: ${formatRp(keluarOp)}\n- Upah pekerja: ${formatRp(totalUpah)}`,
        );
        return new Response("OK", { status: 200 });
      }

      let cocok = 0;
      if ("pekerja".includes(filter) || "upah".includes(filter) || "tenaga".includes(filter)) {
        cocok += totalUpah;
      }
      for (const b of beliList ?? []) {
        const p = prodMap.get(b.produk_id);
        if (p && (p.nama.toLowerCase().includes(filter) || p.jenis.toLowerCase().includes(filter))) {
          cocok += Number(b.total);
        }
      }
      for (const k of keluarList ?? []) {
        if (
          k.kategori.toLowerCase().includes(filter) ||
          k.barang_jasa.toLowerCase().includes(filter)
        ) {
          cocok += Number(k.total);
        }
      }
      await kirimPesan(chatId, `Biaya filter "${filter}" (${siklus.nama}): ${formatRp(cocok)}`);
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/kendala" && terdaftar.peran !== "investor") {
      const { data: obs } = await supabase
        .from("pengamatan")
        .select("tanggal, jenis, tingkat, tindakan")
        .eq("siklus_id", siklus.id)
        .order("tanggal", { ascending: false })
        .limit(5);

      if (!obs || obs.length === 0) {
        await kirimPesan(chatId, "Belum ada catatan kendala/pengamatan di lahan.");
      } else {
        const baris = obs.map(
          (o) =>
            `- ${formatTanggalLengkap(o.tanggal, true)} [${o.jenis}/${o.tingkat ?? "-"}]${o.tindakan ? `: ${o.tindakan}` : ""}`,
        );
        await kirimPesan(chatId, `Kendala Lahan Terbaru (${siklus.nama}):\n${baris.join("\n")}`);
      }
      return new Response("OK", { status: 200 });
    }
    if ((cmd === "/semprot" || cmd === "/kocor" || cmd === "/pupuk") && terdaftar.peran !== "investor") {
      const namaCari = parts[1];
      const jumlah = parseAngka(parts[2] ?? "");
      const petakCari = parts[3] ?? ""; // Parameter petak (opsional)
      if (!namaCari || !Number.isFinite(jumlah) || jumlah <= 0) {
        await kirimPesan(chatId, `Format: ${cmd} <produk> <jumlah_habis> [petak]`);
        return new Response("OK", { status: 200 });
      }
      const daftar = await getStokMap(siklus.id);
      const prod = daftar.find((p) => p.nama.toLowerCase().includes(namaCari.toLowerCase()));
      if (!prod) {
        await kirimPesan(chatId, `Produk "${namaCari}" tidak ditemukan. Cek /stok.`);
        return new Response("OK", { status: 200 });
      }
      if (jumlah > prod.stok) {
        await kirimPesan(chatId, `Ditolak: stok ${prod.nama} hanya ${prod.stok} ${prod.satuan_default}.`);
        return new Response("OK", { status: 200 });
      }

      // Cari petak jika parameter petak diberikan
      let petakId: string | null = null;
      let petakNama = "";
      if (petakCari) {
        const { data: petakList } = await supabase
          .from("petak")
          .select("id, nama")
          .eq("siklus_id", siklus.id)
          .is("deleted_at", null);
        const petak = (petakList ?? []).find((p) =>
          p.nama.toLowerCase().includes(petakCari.toLowerCase())
        );
        if (petak) {
          petakId = petak.id;
          petakNama = petak.nama;
        } else {
          await kirimPesan(chatId, `Petak "${petakCari}" tidak ditemukan. Tanpa petak akan dicatat.`);
        }
      }

      const jenis = cmd === "/semprot" ? "semprot" : cmd === "/kocor" ? "kocor" : "pupuk_susulan";
      await supabase.from("aplikasi").insert({
        id: crypto.randomUUID(),
        siklus_id: siklus.id,
        tanggal: new Date().toISOString().slice(0, 10),
        jenis,
        produk_id: prod.id,
        petak_id: petakId,
        jumlah_habis: jumlah,
        cuaca: "cerah",
        catatan: `Via Telegram (${terdaftar.nama})${petakNama ? ` - Petak: ${petakNama}` : ""}`,
      });
      await kirimPesan(
        chatId,
        `Tercatat: ${jenis} ${prod.nama} ${jumlah} ${prod.satuan_default}${petakNama ? ` di ${petakNama}` : ""}. Sisa stok ${Number((prod.stok - jumlah).toFixed(3))} ${prod.satuan_default}.`,
      );
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/beli" && terdaftar.peran === "pengelola") {
      const namaToko = text.split("|")[1]?.trim() ?? "";
      const namaCari = parts[1];
      const jumlah = parseAngka(parts[2] ?? "");
      const harga = Math.round(parseAngka(parts[3] ?? ""));
      if (!namaToko || !namaCari || !Number.isFinite(jumlah) || jumlah <= 0 || !Number.isFinite(harga) || harga < 0) {
        await kirimPesan(chatId, "Format: /beli <produk> <jumlah> <harga_satuan> | <toko>");
        return new Response("OK", { status: 200 });
      }
      const daftar = await getStokMap(siklus.id);
      const prod = daftar.find((p) => p.nama.toLowerCase().includes(namaCari.toLowerCase()));
      if (!prod) {
        await kirimPesan(chatId, `Produk "${namaCari}" tidak ditemukan. Tambah dulu di aplikasi.`);
        return new Response("OK", { status: 200 });
      }
      const tokoId = await pilihToko(namaToko, chatId);
      if (!tokoId) return new Response("OK", { status: 200 });
      const { error: errBeli } = await supabase.from("pembelian").insert({
        id: crypto.randomUUID(),
        siklus_id: siklus.id,
        tanggal: new Date().toISOString().slice(0, 10),
        produk_id: prod.id,
        toko_id: tokoId,
        supplier: namaToko,
        jumlah,
        satuan: prod.satuan_default,
        harga_satuan: harga,
        jumlah_kemasan: jumlah, isi_per_kemasan: 1, satuan_isi: prod.satuan_default,
        harga_per_kemasan: harga, total_isi: jumlah, subtotal_barang: Math.round(jumlah * harga),
        ongkir: 0,
        sumber_dana: "kas",
      });
      if (errBeli) { await kirimPesan(chatId, "Pembelian gagal disimpan. Periksa aplikasi."); return new Response("OK", { status: 200 }); }
      await kirimPesan(
        chatId,
        `Tercatat: beli ${prod.nama} ${jumlah} ${prod.satuan_default} (${formatRp(Math.round(jumlah * harga))}).`,
      );
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/panen" && terdaftar.peran === "pengelola") {
      const kg = parseAngka(parts[1] ?? "");
      const harga = Math.round(parseAngka(parts[2] ?? ""));
      if (!Number.isFinite(kg) || kg <= 0 || !Number.isFinite(harga) || harga < 0) {
        await kirimPesan(chatId, "Format: /panen <kg> <harga_per_kg>");
        return new Response("OK", { status: 200 });
      }
      await supabase.from("petikan").insert({
        id: crypto.randomUUID(),
        siklus_id: siklus.id,
        tanggal: new Date().toISOString().slice(0, 10),
        kg,
        harga_per_kg: harga,
      });
      await kirimPesan(
        chatId,
        `Tercatat: panen ${kg} kg × ${formatRp(harga)} = ${formatRp(Math.round(kg * harga))}.`,
      );
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/beli_nota" && terdaftar.peran === "pengelola") {
      // Format: /beli_nota <toko> | <produk>:<jml>x<isi>:<harga>, ... | <ongkir>
      const rawBody = text.replace(/^\/beli_nota\s*/i, "");
      const segs = rawBody.split("|").map((s) => s.trim());
      const toko = segs[0] || null;
      const itemsRaw = (segs[1] || "").split(",").map((s) => s.trim()).filter(Boolean);
      const ongkirNota = Math.max(0, Math.round(parseAngka(segs[2] || "0")));

      if (!toko || itemsRaw.length === 0) {
        await kirimPesan(
          chatId,
          "Format: /beli_nota <toko> | <produk>:<jml>x<isi>:<harga>, ... | <ongkir>\nContoh: /beli_nota Toko Tani | Abamectin:2x500:45000, NPK:1x1000:25000 | 15000",
        );
        return new Response("OK", { status: 200 });
      }

      const { data: prods } = await supabase
        .from("produk")
        .select("id, nama, satuan_default")
        .is("deleted_at", null);

      const parsedItems: Array<{
        prod: { id: string; nama: string; satuan_default: string };
        totalIsi: number;
        subtotal: number;
        jumlahKemasan: number;
        isi: number;
        harga: number;
      }> = [];

      for (const itemStr of itemsRaw) {
        const [namaCari, qtyIsi, hargaStr] = itemStr.split(":").map((s) => s.trim());
        const [jmlStr, isiStr] = (qtyIsi || "").toLowerCase().split("x");
        const jml = parseAngka(jmlStr || "0");
        const isi = parseAngka(isiStr || "1") || 1;
        const harga = Math.round(parseAngka(hargaStr || "0"));
        const prod = (prods ?? []).find((p) =>
          p.nama.toLowerCase().includes((namaCari || "").toLowerCase()),
        );
        if (!prod || jml <= 0) {
          await kirimPesan(chatId, `Item tidak valid atau produk "${namaCari}" tidak ditemukan.`);
          return new Response("OK", { status: 200 });
        }
        parsedItems.push({
          prod,
          totalIsi: jml * isi,
          subtotal: Math.round(jml * harga),
          jumlahKemasan: jml, isi, harga,
        });
      }

      const totalSubtotal = parsedItems.reduce((a, b) => a + b.subtotal, 0);
      let sisaOngkir = ongkirNota;
      const tanggal = new Date().toISOString().slice(0, 10);
      const tokoId = await pilihToko(toko, chatId);
      if (!tokoId) return new Response("OK", { status: 200 });
      const kelompokId = crypto.randomUUID();

      const rows = parsedItems.map((it, idx) => {
        let ongkirItem = 0;
        if (ongkirNota > 0 && totalSubtotal > 0) {
          if (idx === parsedItems.length - 1) {
            ongkirItem = sisaOngkir;
          } else {
            ongkirItem = Math.round((ongkirNota * it.subtotal) / totalSubtotal);
            sisaOngkir -= ongkirItem;
          }
        }
        return {
          id: crypto.randomUUID(),
          siklus_id: siklus.id,
          tanggal,
          supplier: toko,
          toko_id: tokoId,
          kelompok_id: kelompokId,
          produk_id: it.prod.id,
          jumlah: it.totalIsi,
          satuan: it.prod.satuan_default,
          harga_satuan: it.totalIsi > 0 ? Math.round(it.subtotal / it.totalIsi) : 0,
          jumlah_kemasan: it.jumlahKemasan, isi_per_kemasan: it.isi, satuan_isi: it.prod.satuan_default,
          harga_per_kemasan: it.harga, total_isi: it.totalIsi, subtotal_barang: it.subtotal,
          ongkir: ongkirItem,
          sumber_dana: "kas",
        };
      });

      const { error: errNota } = await supabase.from("pembelian").insert(rows);
      if (errNota) { await kirimPesan(chatId, "Nota gagal disimpan. Periksa aplikasi."); return new Response("OK", { status: 200 }); }
      await kirimPesan(
        chatId,
        `Tercatat nota ${toko ?? "Umum"} (${rows.length} produk): Total ${formatRp(totalSubtotal + ongkirNota)} (ongkir ${formatRp(ongkirNota)} dibagi proporsional).`,
      );
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/keluar" && terdaftar.peran === "pengelola") {
      // Format: /keluar <kegiatan> | <total_biaya>
      const rawBody = text.replace(/^\/keluar\s*/i, "");
      const [kegiatan, biayaStr] = rawBody.split("|").map((s) => s.trim());
      const total = Math.round(parseAngka(biayaStr || "0"));
      if (!kegiatan || total <= 0) {
        await kirimPesan(chatId, "Format: /keluar <kegiatan> | <total_biaya>");
        return new Response("OK", { status: 200 });
      }
      await supabase.from("pengeluaran").insert({
        id: crypto.randomUUID(),
        siklus_id: siklus.id,
        tanggal: new Date().toISOString().slice(0, 10),
        kategori: "lain",
        barang_jasa: kegiatan,
        total,
        sumber_dana: "kas",
        status_anggaran: "dalam_pagu",
      });
      await kirimPesan(chatId, `Tercatat pengeluaran: ${kegiatan} (${formatRp(total)}).`);
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/panen_biaya" && terdaftar.peran === "pengelola") {
      // Format: /panen_biaya <petik> <sortir> <pikul> <kirim>
      const bPetik = Math.round(parseAngka(parts[1] ?? "0"));
      const bSortir = Math.round(parseAngka(parts[2] ?? "0"));
      const bPikul = Math.round(parseAngka(parts[3] ?? "0"));
      const bKirim = Math.round(parseAngka(parts[4] ?? "0"));
      const items = [
        { nama: "Biaya Petik", nilai: bPetik, kat: "tenaga_kerja" },
        { nama: "Biaya Sortir", nilai: bSortir, kat: "tenaga_kerja" },
        { nama: "Biaya Pikul", nilai: bPikul, kat: "tenaga_kerja" },
        { nama: "Biaya Pengiriman", nilai: bKirim, kat: "lain" },
      ].filter((b) => b.nilai > 0);
      if (items.length === 0) {
        await kirimPesan(chatId, "Format: /panen_biaya <petik> <sortir> <pikul> <kirim>");
        return new Response("OK", { status: 200 });
      }
      const tanggal = new Date().toISOString().slice(0, 10);
      await supabase.from("pengeluaran").insert(
        items.map((b) => ({
          id: crypto.randomUUID(),
          siklus_id: siklus.id,
          tanggal,
          kategori: b.kat,
          barang_jasa: b.nama,
          total: b.nilai,
          sumber_dana: "kas",
          status_anggaran: "dalam_pagu",
        })),
      );
      const tot = items.reduce((a, b) => a + b.nilai, 0);
      await kirimPesan(chatId, `Tercatat biaya panen (${items.length} pos): ${formatRp(tot)}.`);
      return new Response("OK", { status: 200 });
    }

    if (cmd === "/lunas_upah" && terdaftar.peran === "pengelola") {
      // Format: /lunas_upah <nama_pekerja> [tunai|transfer]
      const namaCari = (parts[1] ?? "").trim();
      const metode = (parts[2] ?? "tunai").toLowerCase() === "transfer" ? "TRANSFER" : "TUNAI";
      if (!namaCari) {
        await kirimPesan(chatId, "Format: /lunas_upah <nama_pekerja> [tunai|transfer]");
        return new Response("OK", { status: 200 });
      }
      const { data: peks } = await supabase
        .from("pekerja")
        .select("id, nama")
        .ilike("nama", `%${namaCari}%`)
        .is("deleted_at", null)
        .limit(1);
      const pek = peks?.[0];
      if (!pek) {
        await kirimPesan(chatId, `Pekerja "${namaCari}" tidak ditemukan.`);
        return new Response("OK", { status: 200 });
      }
      const { data: belumList } = await supabase
        .from("absensi")
        .select("id, upah")
        .eq("pekerja_id", pek.id)
        .eq("status_bayar", "belum");
      if (!belumList || belumList.length === 0) {
        await kirimPesan(chatId, `${pek.nama} tidak memiliki utang upah yang belum dibayar.`);
        return new Response("OK", { status: 200 });
      }
      const ids = belumList.map((b) => b.id);
      const totalBayar = belumList.reduce((a, b) => a + Number(b.upah ?? 0), 0);
      await supabase
        .from("absensi")
        .update({ status_bayar: "lunas", ttd_pekerja: `${pek.nama} (TG)` })
        .in("id", ids);
      await supabase.from("pengeluaran").insert({
        id: crypto.randomUUID(),
        siklus_id: siklus.id,
        tanggal: new Date().toISOString().slice(0, 10),
        kategori: "tenaga_kerja",
        barang_jasa: `Pelunasan Upah ${pek.nama} (${ids.length} catatan, ${metode})`,
        total: totalBayar,
        sumber_dana: "kas",
        status_anggaran: "dalam_pagu",
      });
      await kirimPesan(
        chatId,
        `Lunas: ${pek.nama} (${ids.length} catatan) sebesar ${formatRp(totalBayar)} (${metode}).`,
      );
      return new Response("OK", { status: 200 });
    }

    return new Response("OK", { status: 200 });
  } catch (err) {
    console.error("telegram-bot error:", err);
    return new Response("OK", { status: 200 });
  }
});
