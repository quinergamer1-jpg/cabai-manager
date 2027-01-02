import { Platform } from "react-native";
import * as Print from "expo-print";
import { formatPersenBps, formatRupiah } from "./format";
import { supabase } from "./supabase";
import { getPenggunaId } from "./utils";
import type { BarisCetakPembelian } from './laporanPembelian';
import type { ringkasLaporanPembelian } from '@cabai/core';

function escapeHtml(teks: string): string {
  return teks.replace(/[&<>"']/g, (karakter) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[karakter] ?? karakter);
}

async function catatGenerateDokumen(recordId: string | undefined, jenis: string): Promise<void> {
  try {
    if (!recordId) return;
    const oleh = await getPenggunaId();
    await supabase.from("audit_log").insert({
      tabel: "dokumen",
      record_id: recordId,
      aksi: "generate",
      sesudah: { jenis },
      oleh,
    });
  } catch {
    // Pencatatan audit tidak boleh mengganggu proses cetak.
  }
}

function bungkusHtml(judul: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${judul}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 32px; color: #111; line-height: 1.5; }
    h1 { font-size: 18px; margin-bottom: 4px; text-align: center; }
    h2 { font-size: 14px; font-weight: normal; margin-top: 0; text-align: center; color: #444; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { border: 1px solid #333; padding: 8px; font-size: 13px; text-align: left; }
    th { background: #f0f0f0; }
    .ttd { display: flex; justify-content: space-between; margin-top: 48px; }
    .ttd-box { width: 42%; text-align: center; }
    .ttd-space { height: 64px; }
  </style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

function bukaPrintHtml(judul: string, bodyHtml: string, jendela?: Window | null): void {
  const html = bungkusHtml(judul, bodyHtml);
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const win = jendela ?? window.open("", "_blank");
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
    return;
  }
  void Print.printAsync({ html });
}

export function cetakKuitansiSetoran(params: {
  nomor: string;
  namaInvestor: string;
  siklusNama: string;
  tahap: number;
  tanggal: string;
  jumlah: number;
  caraBayar: string;
  recordId?: string;
}): void {
  const html = `
    <h1>KUITANSI SETORAN MODAL</h1>
    <h2>${params.siklusNama} · No: ${params.nomor}</h2>
    <table>
      <tr><th>Sudah terima dari</th><td>${params.namaInvestor}</td></tr>
      <tr><th>Tanggal</th><td>${params.tanggal}</td></tr>
      <tr><th>Tahap</th><td>Tahap ${params.tahap}</td></tr>
      <tr><th>Cara bayar</th><td>${params.caraBayar === "transfer" ? "Transfer Bank" : "Tunai"}</td></tr>
      <tr><th>Jumlah</th><td><strong>${formatRupiah(params.jumlah)}</strong></td></tr>
    </table>
    <div class="ttd">
      <div class="ttd-box">Penyetor,<div class="ttd-space"></div>( ${params.namaInvestor} )</div>
      <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
    </div>
  `;
  void catatGenerateDokumen(params.recordId, "kuitansi_setoran");
  bukaPrintHtml(`Kuitansi - ${params.namaInvestor}`, html);
}

export function cetakBeritaAcaraPorsi(params: {
  siklusNama: string;
  tanggal: string;
  asetNilai: number;
  modalProyek: number;
  daftar: { nama: string; setoran: number; asetKontribusi: number; porsiBps: number }[];
  recordId?: string;
}): void {
  const rows = params.daftar
    .map(
      (d, i) => `<tr>
        <td>${i + 1}</td>
        <td>${d.nama}</td>
        <td>${formatRupiah(d.setoran)}</td>
        <td>${formatRupiah(d.asetKontribusi)}</td>
        <td>${formatPersenBps(d.porsiBps)}</td>
        <td></td>
      </tr>`,
    )
    .join("");

  const html = `
    <h1>BERITA ACARA PENETAPAN MODAL DAN PORSI</h1>
    <h2>${params.siklusNama} · Tanggal: ${params.tanggal}</h2>
    <p>Total Modal Proyek (Aset ${formatRupiah(params.asetNilai)} + Setoran): <strong>${formatRupiah(params.modalProyek)}</strong></p>
    <table>
      <thead>
        <tr><th>No</th><th>Nama Pihak</th><th>Setoran tunai</th><th>Aset diakui</th><th>Porsi modal aktual</th><th>Tanda Tangan</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="ttd">
      <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
      <div class="ttd-box">Saksi / Perwakilan Investor,<div class="ttd-space"></div>( ............................ )</div>
    </div>
  `;
  void catatGenerateDokumen(params.recordId, "berita_acara_porsi");
  bukaPrintHtml(`Berita Acara - ${params.siklusNama}`, html);
}

export interface RincianSlipItem {
  tanggal: string;
  kegiatan: string | null;
  jumlah_hari: number;
  upah: number;
  dibayar?: number;
  sisa_setelah?: number;
}

export function cetakNotaSlip(params: {
  namaPekerja: string;
  tanggalBayar: string;
  metodeBayar: string;
  totalUpah: number;
  rincian: RincianSlipItem[];
  ttdNama?: string | null;
  ttdPada?: string | null;
  ttdGambar?: string | null;
  recordId?: string;
}): void {
  const rows = params.rincian
    .map(
      (r, i) => `<tr>
        <td>${i + 1}</td>
        <td>${r.tanggal}</td>
        <td>${r.kegiatan ?? "-"}</td>
        <td style="text-align:center">${r.jumlah_hari}</td>
        <td style="text-align:right">${formatRupiah(r.dibayar ?? r.upah)}${r.dibayar != null && r.dibayar < r.upah ? `<br/><small>(sisa ${formatRupiah(r.sisa_setelah ?? r.upah - r.dibayar)})</small>` : ""}</td>
      </tr>`,
    )
    .join("");

  const ttdGambarHtml = params.ttdGambar
    ? `<img src="${params.ttdGambar}" style="max-height:64px;max-width:180px" />`
    : `<div class="ttd-space"></div>`;

  const html = `
    <h1>NOTA PEMBAYARAN UPAH</h1>
    <h2>Diterima dari: Pengelola · Tanggal: ${params.tanggalBayar} · Metode: ${params.metodeBayar === "transfer" ? "Transfer" : "Tunai"}</h2>
    <table>
      <thead>
        <tr><th>No</th><th>Tanggal</th><th>Kegiatan</th><th>Hari</th><th>Upah</th></tr>
      </thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr><th colspan="4" style="text-align:right">TOTAL DIBAYAR</th><th style="text-align:right">${formatRupiah(params.totalUpah)}</th></tr>
      </tfoot>
    </table>
    <p style="margin-top:16px">Telah diterima upah di atas sejumlah <strong>${formatRupiah(params.totalUpah)}</strong> untuk pekerjaan sebagai berikut, dan menyatakan tidak ada tagihan upah lain atas rincian di atas.</p>
    <div class="ttd">
      <div class="ttd-box">Pekerja,<div style="min-height:64px">${ttdGambarHtml}</div><strong>${params.ttdNama ?? params.namaPekerja}</strong>${params.ttdPada ? `<br/><small>${params.ttdPada}</small>` : ""}</div>
      <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
    </div>
  `;
  void catatGenerateDokumen(params.recordId, "nota_slip_upah");
  bukaPrintHtml(`Nota Upah - ${params.namaPekerja}`, html);
}

export interface RincianNotaPenjualan {
  grade: string;
  kg: number;
  hargaPerKg: number;
  subtotal: number;
}

export function cetakNotaPenjualan(params: {
  jenisPenerima: "Pembeli" | "Investor";
  namaPenerima: string;
  nomorPetikan: string;
  siklusNama: string;
  tanggal: string;
  petakNama: string;
  rincian: RincianNotaPenjualan[];
  recordId?: string;
}): void {
  const totalKg = params.rincian.reduce((sum, r) => sum + r.kg, 0);
  const totalNilai = params.rincian.reduce((sum, r) => sum + r.subtotal, 0);
  const rows = params.rincian
    .map(
      (r, i) =>
        `<tr><td>${i + 1}</td><td>Grade ${r.grade}</td><td style="text-align:right">${r.kg} kg</td><td style="text-align:right">${formatRupiah(r.hargaPerKg)}</td><td style="text-align:right">${formatRupiah(r.subtotal)}</td></tr>`,
    )
    .join("");

  const html = `
    <h1>NOTA PENJUALAN PANEN</h1>
    <h2>${params.siklusNama} · Petikan ke-${params.nomorPetikan} · ${params.tanggal}</h2>
    <table>
      <tr><th>${params.jenisPenerima}</th><td>${params.namaPenerima || "-"}</td></tr>
      <tr><th>Petak / Lahan</th><td>${params.petakNama}</td></tr>
    </table>
    <table>
      <thead><tr><th>No</th><th>Grade</th><th>Berat</th><th>Harga/kg</th><th>Subtotal</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr><th colspan="2" style="text-align:right">TOTAL</th><th style="text-align:right">${totalKg} kg</th><th></th><th style="text-align:right">${formatRupiah(totalNilai)}</th></tr>
      </tfoot>
    </table>
    <div class="ttd">
      <div class="ttd-box">${params.jenisPenerima},<div class="ttd-space"></div>( ${params.namaPenerima || "........................"} )</div>
      <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
    </div>
  `;
  void catatGenerateDokumen(params.recordId, "nota_penjualan");
  bukaPrintHtml(`Nota Penjualan - Petikan ke-${params.nomorPetikan}`, html);
}

export function cetakNotaPenjualanPembeli(params: Omit<Parameters<typeof cetakNotaPenjualan>[0], "jenisPenerima">): void {
  cetakNotaPenjualan({ ...params, jenisPenerima: "Pembeli" });
}

export function cetakNotaPenjualanInvestor(params: Omit<Parameters<typeof cetakNotaPenjualan>[0], "jenisPenerima">): void {
  cetakNotaPenjualan({ ...params, jenisPenerima: "Investor" });
}

export function cetakLaporanTutupSiklus(params: {
  siklusNama: string;
  tanggalTutup: string;
  totalModal: number;
  totalBeli: number;
  totalKeluar: number;
  totalOmzet: number;
  saldoCadangan: number;
  cadanganUntukModal: number;
  cadanganSisa: number;
  labaBersih: number;
  hakPengelola: number;
  hakInvestor: number;
  rincianBeli: Array<{ tanggal: string; supplier: string | null; total: number }>;
  rincianKeluar: Array<{ tanggal: string; kategori: string; barang_jasa: string; total: number }>;
  rincianPetik: Array<{ tanggal: string; kg: number; omzet: number }>;
  rincianSetoran: Array<{ tanggal: string; investor: string; jumlah: number }>;
  rincianAsetKontribusi: Array<{ tanggal: string; pemilik: string; uraian: string; jumlah: number }>;
  rincianUpah: Array<{ nama: string; upah: number; terbayar: number; sisa: number }>;
  recordId?: string;
}) {
  const rowBeli = params.rincianBeli
    .map(
      (b) =>
        `<tr><td>${b.tanggal}</td><td>${b.supplier ?? "Umum"}</td><td style="text-align:right">${formatRupiah(b.total)}</td></tr>`,
    )
    .join("");
  const rowKeluar = params.rincianKeluar
    .map(
      (k) =>
        `<tr><td>${k.tanggal}</td><td>${k.kategori} - ${k.barang_jasa}</td><td style="text-align:right">${formatRupiah(k.total)}</td></tr>`,
    )
    .join("");
  const rowPetik = params.rincianPetik
    .map(
      (p) =>
        `<tr><td>${p.tanggal}</td><td>${p.kg} kg</td><td style="text-align:right">${formatRupiah(p.omzet)}</td></tr>`,
    )
    .join("");

  const html = `
    <h1>LAPORAN PENUTUPAN SIKLUS</h1>
    <div class="meta">Siklus: <b>${params.siklusNama}</b> · Tanggal Tutup: <b>${params.tanggalTutup}</b></div>
    <div class="box">
      <div>Total Modal Disetor: <b>${formatRupiah(params.totalModal)}</b></div>
      <div>Total Pembelian (Pupuk/Obat/dll): <b>${formatRupiah(params.totalBeli)}</b></div>
      <div>Total Pengeluaran (Tenaga Kerja/Ops): <b>${formatRupiah(params.totalKeluar)}</b></div>
      <div>Total Omzet Panen: <b>${formatRupiah(params.totalOmzet)}</b></div>
      <div>Sisa Dana Pemeliharaan: <b>${formatRupiah(params.saldoCadangan)}</b> (Untuk Modal: ${formatRupiah(params.cadanganUntukModal)}, Sisa ke Laba: ${formatRupiah(params.cadanganSisa)})</div>
      <div>Laba Bersih Akhir: <b>${formatRupiah(params.labaBersih)}</b></div>
      <div>Kelompok pemilik modal (40%): <b>${formatRupiah(params.hakInvestor)}</b> · Hak Pengelola (60%): <b>${formatRupiah(params.hakPengelola)}</b></div>
    </div>
    <h3>Setoran Modal Investor</h3>
    <table><thead><tr><th>Tanggal</th><th>Investor</th><th>Jumlah</th></tr></thead><tbody>${params.rincianSetoran.map((s) => `<tr><td>${s.tanggal}</td><td>${s.investor}</td><td style="text-align:right">${formatRupiah(s.jumlah)}</td></tr>`).join("") || "<tr><td colspan='3'>Tidak ada data</td></tr>"}</tbody></table>
    <h3>Kontribusi Aset Non-Tunai</h3>
    <table><thead><tr><th>Tanggal</th><th>Pemilik porsi</th><th>Uraian</th><th>Nilai diakui</th></tr></thead><tbody>${params.rincianAsetKontribusi.map((a) => `<tr><td>${a.tanggal}</td><td>${a.pemilik}</td><td>${a.uraian}</td><td style="text-align:right">${formatRupiah(a.jumlah)}</td></tr>`).join("") || "<tr><td colspan='4'>Tidak ada aset non-tunai</td></tr>"}</tbody></table>
    <h3>Rekap Upah Pekerja</h3>
    <table><thead><tr><th>Pekerja</th><th>Total Upah</th><th>Terbayar</th><th>Sisa</th></tr></thead><tbody>${params.rincianUpah.map((u) => `<tr><td>${u.nama}</td><td style="text-align:right">${formatRupiah(u.upah)}</td><td style="text-align:right">${formatRupiah(u.terbayar)}</td><td style="text-align:right">${formatRupiah(u.sisa)}</td></tr>`).join("") || "<tr><td colspan='4'>Tidak ada data</td></tr>"}</tbody></table>
    <h3>Lampiran Pembelian</h3>
    <table><thead><tr><th>Tanggal</th><th>Toko</th><th>Total</th></tr></thead><tbody>${rowBeli || "<tr><td colspan='3'>Tidak ada data</td></tr>"}</tbody></table>
    <h3>Lampiran Pengeluaran & Tenaga Kerja</h3>
    <table><thead><tr><th>Tanggal</th><th>Keterangan</th><th>Total</th></tr></thead><tbody>${rowKeluar || "<tr><td colspan='3'>Tidak ada data</td></tr>"}</tbody></table>
    <h3>Lampiran Panen / Petikan</h3>
    <table><thead><tr><th>Tanggal</th><th>Berat</th><th>Omzet</th></tr></thead><tbody>${rowPetik || "<tr><td colspan='3'>Tidak ada data</td></tr>"}</tbody></table>
    <div class="ttd">
      <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
      <div class="ttd-box">Perwakilan Investor,<div class="ttd-space"></div>( ............................ )</div>
    </div>
  `;
  void catatGenerateDokumen(params.recordId, "laporan_tutup_siklus");
  bukaPrintHtml(`Laporan Tutup Siklus - ${params.siklusNama}`, html);
}

export function cetakMutasiArusKas(params: {
  judul: string;
  namaAkun?: string;
  mutasi: Array<{
    tanggal: string;
    jenis: "masuk" | "keluar";
    kategori: string;
    keterangan: string;
    jumlah: number;
    saldoSesudah?: number;
  }>;
}) {
  const totalMasuk = params.mutasi
    .filter((m) => m.jenis === "masuk")
    .reduce((a, b) => a + b.jumlah, 0);
  const totalKeluar = params.mutasi
    .filter((m) => m.jenis === "keluar")
    .reduce((a, b) => a + b.jumlah, 0);

  const rows = params.mutasi
    .map(
      (m) =>
        `<tr>
          <td>${m.tanggal}</td>
          <td>${m.jenis === "masuk" ? "Masuk" : "Keluar"}</td>
          <td>${m.kategori}</td>
          <td>${m.keterangan}</td>
          <td style="text-align:right;color:${m.jenis === "masuk" ? "#1B5E20" : "#C62828"}">${
            m.jenis === "masuk" ? "+" : "-"
          }${formatRupiah(m.jumlah)}</td>
          <td style="text-align:right">${
            typeof m.saldoSesudah === "number" ? formatRupiah(m.saldoSesudah) : "-"
          }</td>
        </tr>`,
    )
    .join("");

  const html = `
    <h1>${params.judul}</h1>
    <h2>${params.namaAkun ? `Akun: ${params.namaAkun} · ` : ""}Dicetak: ${new Date().toISOString().slice(0, 10)}</h2>
    <div style="margin:12px 0;padding:10px;border:1px solid #ddd;border-radius:6px">
      <div>Total Masuk: <strong style="color:#1B5E20">${formatRupiah(totalMasuk)}</strong></div>
      <div>Total Keluar: <strong style="color:#C62828">${formatRupiah(totalKeluar)}</strong></div>
      <div>Selisih Bersih: <strong>${formatRupiah(totalMasuk - totalKeluar)}</strong></div>
    </div>
    <table>
      <thead>
        <tr><th>Tanggal</th><th>Jenis</th><th>Kategori</th><th>Keterangan</th><th>Jumlah</th><th>Saldo Sesudah</th></tr>
      </thead>
      <tbody>${rows || "<tr><td colspan='6'>Belum ada mutasi.</td></tr>"}</tbody>
    </table>
    <div class="ttd">
      <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
      <div class="ttd-box">Saksi / Perwakilan Investor,<div class="ttd-space"></div>( ............................ )</div>
    </div>
  `;
  bukaPrintHtml(params.judul, html);
}

export function cetakRekapPeriode(params: {
  siklusNama: string;
  periode: {
    nomor: number;
    tanggal: string;
    status: string;
    omzet: number;
    biaya: number;
    kas_tersedia: number;
    cadangan_masuk: number;
    pengembalian_modal: number;
    laba_periode: number;
    sisa_modal: number;
    alasan_tunda?: string | null;
    bukti_tunda_ref?: string | null;
  };
  bagian: { pihak: string; pembayaran: number; bagian_laba?: number | null }[];
  detail: { tanggal: string; jenis: string; keterangan: string; jumlah: number }[];
}) {
  const p = params.periode;
  const kewajiban = Math.max(0, p.omzet - p.biaya - p.kas_tersedia);
  const barisRingkasan: [string, number][] = [
    ["Omzet panen", p.omzet],
    ["Biaya panen & distribusi", -p.biaya],
    ["Kewajiban & pelunasan talangan", -kewajiban],
  ];
  const ringkasanRows = barisRingkasan
    .map(
      ([label, nilai]) =>
        `<tr><td>${label}</td><td style="text-align:right">${formatRupiah(nilai)}</td></tr>`,
    )
    .join("");
  const hasilRows = [
    `<tr><td><strong>Kas tersedia</strong></td><td style="text-align:right"><strong>${formatRupiah(p.kas_tersedia)}</strong></td></tr>`,
    `<tr><td>Masuk cadangan</td><td style="text-align:right">${formatRupiah(p.cadangan_masuk)}</td></tr>`,
    `<tr><td>Pengembalian modal</td><td style="text-align:right">${formatRupiah(p.pengembalian_modal)}</td></tr>`,
    `<tr><td>Laba periode ini</td><td style="text-align:right">${formatRupiah(p.laba_periode)}</td></tr>`,
    `<tr><td>Sisa modal setelah rekap</td><td style="text-align:right">${formatRupiah(p.sisa_modal)}</td></tr>`,
  ].join("");

  const bagianRows = params.bagian
    .map((b) => {
      const laba = typeof b.bagian_laba === "number" && b.bagian_laba > 0
        ? ` · Laba ${formatRupiah(b.bagian_laba)}`
        : "";
      return `<tr><td>${b.pihak}</td><td style="text-align:right">${formatRupiah(b.pembayaran)}${laba}</td></tr>`;
    })
    .join("");

  const detailRows = params.detail
    .map(
      (d) =>
        `<tr>
          <td>${d.tanggal}</td>
          <td>${d.jenis}</td>
          <td>${d.keterangan}</td>
          <td style="text-align:right;color:${d.jumlah >= 0 ? "#1B5E20" : "#C62828"}">${
            d.jumlah >= 0 ? "+" : ""
          }${formatRupiah(d.jumlah)}</td>
        </tr>`,
    )
    .join("");

  const tundaHtml = p.alasan_tunda
    ? `<p style="color:#C62828"><strong>Periode DITUNDA</strong> — Alasan: ${p.alasan_tunda}${
        p.bukti_tunda_ref ? ` · Bukti: ${p.bukti_tunda_ref}` : ""
      }</p>`
    : "";

  const html = `
    <h1>REKAP PERIODE #${p.nomor} — BAGI HASIL PETANI CABAI</h1>
    <h2>Siklus: ${params.siklusNama} · Tanggal: ${p.tanggal} · Status: ${p.status === "dikunci" ? "Dikunci" : "Draft"} · Dicetak: ${new Date().toISOString().slice(0, 10)}</h2>
    ${tundaHtml}
    <h3 style="text-align:left;font-size:14px">Rincian perhitungan</h3>
    <table>
      <tbody>${ringkasanRows}${hasilRows}</tbody>
    </table>
    ${
      params.bagian.length > 0
        ? `<h3 style="text-align:left;font-size:14px">Pembagian pengembalian modal & laba per pihak</h3>
           <table><thead><tr><th>Pihak</th><th>Nominal</th></tr></thead><tbody>${bagianRows}</tbody></table>`
        : ""
    }
    <h3 style="text-align:left;font-size:14px">Rincian transaksi yang masuk rekap</h3>
    <table>
      <thead><tr><th>Tanggal</th><th>Jenis</th><th>Keterangan</th><th>Jumlah</th></tr></thead>
      <tbody>${detailRows || "<tr><td colspan='4'>Tidak ada data bertanda (periode lama sebelum penanda rekap).</td></tr>"}</tbody>
    </table>
    <div class="ttd">
      <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
      <div class="ttd-box">Saksi / Perwakilan Investor,<div class="ttd-space"></div>( ............................ )</div>
    </div>
  `;
  bukaPrintHtml(`Rekap Periode #${p.nomor}`, html);
}

export function cetakLaporanPekerja(params: {
  namaPekerja: string;
  siklusNama: string;
  dari: string;
  sampai: string;
  baris: {
    tanggal: string;
    kegiatan: string;
    jumlah_hari: number;
    upah: number;
    terbayar: number;
    status_bayar: string;
  }[];
}) {
  const totalUpah = params.baris.reduce((a, b) => a + b.upah, 0);
  const totalTerbayar = params.baris.reduce((a, b) => a + b.terbayar, 0);
  const totalSisa = params.baris.reduce(
    (a, b) => a + Math.max(0, b.upah - b.terbayar),
    0,
  );
  const totalHari = params.baris.reduce((a, b) => a + Number(b.jumlah_hari), 0);

  const rows = params.baris
    .map(
      (b) =>
        `<tr>
          <td>${b.tanggal}</td>
          <td>${b.kegiatan || "-"}</td>
          <td style="text-align:right">${b.jumlah_hari}</td>
          <td style="text-align:right">${formatRupiah(b.upah)}</td>
          <td style="text-align:right">${b.terbayar > 0 ? formatRupiah(b.terbayar) : "-"}</td>
          <td>${b.status_bayar === "lunas" ? "Lunas" : "Belum"}</td>
        </tr>`,
    )
    .join("");

  const html = `
    <h1>LAPORAN PEKERJA — ABSENSI & UPAH</h1>
    <h2>${params.namaPekerja} · Siklus: ${params.siklusNama} · Periode: ${params.dari} s/d ${params.sampai} · Dicetak: ${new Date().toISOString().slice(0, 10)}</h2>
    <table>
      <thead>
        <tr><th>Tanggal</th><th>Kegiatan</th><th>Hari</th><th>Upah</th><th>Terbayar</th><th>Status</th></tr>
      </thead>
      <tbody>${rows || "<tr><td colspan='6'>Tidak ada catatan pada periode ini.</td></tr>"}</tbody>
    </table>
    <div style="margin:12px 0;padding:10px;border:1px solid #ddd;border-radius:6px">
      <div>Total hari kerja: <strong>${totalHari}</strong></div>
      <div>Total upah: <strong>${formatRupiah(totalUpah)}</strong></div>
      <div>Sudah dibayar: <strong style="color:#1B5E20">${formatRupiah(totalTerbayar)}</strong></div>
      <div>Sisa upah: <strong style="color:#C62828">${formatRupiah(totalSisa)}</strong></div>
    </div>
    <div class="ttd">
      <div class="ttd-box">Pekerja,<div class="ttd-space"></div>( ............................ )</div>
      <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
    </div>
  `;
  bukaPrintHtml(`Laporan Pekerja — ${params.namaPekerja}`, html);
}

function kepalaLaporan(judul: string, sub: string): string {
  return `<h1>${judul}</h1><h2>${sub} · Dicetak: ${new Date().toISOString().slice(0, 10)}</h2>`;
}

const LABEL_JENIS_APP: Record<string, string> = {
  pupuk_dasar: "Pupuk dasar",
  pupuk_susulan: "Pupuk susulan",
  pupuk_daun: "Pupuk daun",
  kocor: "Kocor / fertigasi",
  semprot: "Semprot",
  penaburan: "Penaburan",
  penyiraman: "Penyiraman",
  pemangkasan: "Pemangkasan",
  penyiangan: "Penyiangan",
  penanaman: "Penanaman",
  pembersihan: "Pembersihan lahan",
  pascapanen: "Pascapanen / Sortir",
};

export function cetakLaporanAktivitas(params: {
  siklusNama: string;
  dari: string;
  sampai: string;
  baris: {
    tanggal: string;
    waktu?: string | null;
    hst?: number | null;
    petak: string;
    jenis: string;
    produk: string;
    jumlah: number;
    satuan: string;
    dosis?: number | null;
    volumeAir?: number | null;
    cuaca?: string | null;
    suhu?: number | null;
    catatan?: string | null;
    operator?: string;
  }[];
}) {
  const rows = params.baris
    .map(
      (b) =>
        `<tr>
          <td>${b.tanggal}${b.waktu ? ` ${b.waktu}` : ""}</td><td>${b.hst != null ? `HST ${b.hst}` : "-"}</td><td>${b.petak}</td>
          <td>${LABEL_JENIS_APP[b.jenis] ?? b.jenis}</td>
          <td>${b.produk}</td>
          <td style="text-align:right">${b.jumlah} ${b.satuan}${b.dosis ? ` (dosis ${b.dosis})` : ""}${b.volumeAir != null ? ` · ${b.volumeAir}L air` : ""}</td>
          <td>${b.cuaca ?? "-"}${b.suhu != null ? ` · ${b.suhu}°C` : ""}</td>
          <td>${b.operator ?? "-"}</td><td>${b.catatan ?? "-"}</td>
        </tr>`,
    )
    .join("");
  const html = `
    ${kepalaLaporan("LAPORAN AKTIVITAS LAPANGAN", `${params.siklusNama} · ${params.dari} s/d ${params.sampai}`)}
    <table>
      <thead><tr><th>Tanggal</th><th>HST</th><th>Petak</th><th>Jenis</th><th>Produk</th><th>Jumlah Habis</th><th>Cuaca/Suhu</th><th>Operator</th><th>Catatan</th></tr></thead>
      <tbody>${rows || "<tr><td colspan='9'>Tidak ada aktivitas pada periode ini.</td></tr>"}</tbody>
    </table>
    <div class="ttd"><div class="ttd-box">Petugas Lapangan,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Laporan Aktivitas", html);
}

export function cetakLaporanPanen(params: {
  siklusNama: string;
  dari: string;
  sampai: string;
  targetKg?: number | null;
  targetOmzet?: number | null;
  baris: {
    tanggal: string;
    hst?: number | null;
    petak: string;
    kg: number;
    grade: string;
    harga_per_kg: number;
    omzet: number;
    pembeli: string;
  }[];
}) {
  const rows = params.baris
    .map(
      (b) =>
        `<tr>
          <td>${b.tanggal}</td><td>${b.hst != null ? `HST ${b.hst}` : "-"}</td><td>${b.petak}</td><td style="text-align:right">${b.kg}</td>
          <td>${b.grade || "-"}</td><td style="text-align:right">${formatRupiah(b.harga_per_kg)}</td>
          <td style="text-align:right">${formatRupiah(b.omzet)}</td><td>${b.pembeli || "-"}</td>
        </tr>`,
    )
    .join("");
  const perGrade = new Map<string, { kg: number; omzet: number }>();
  for (const b of params.baris) {
    const g = b.grade || "Tanpa grade";
    const cur = perGrade.get(g) ?? { kg: 0, omzet: 0 };
    cur.kg += b.kg;
    cur.omzet += b.omzet;
    perGrade.set(g, cur);
  }
  const gradeRows = [...perGrade.entries()]
    .map(
      ([g, v]) =>
        `<tr><td>${g}</td><td style="text-align:right">${v.kg} kg</td><td style="text-align:right">${formatRupiah(v.omzet)}</td></tr>`,
    )
    .join("");
  const totalKg = params.baris.reduce((a, b) => a + b.kg, 0);
  const totalOmzet = params.baris.reduce((a, b) => a + b.omzet, 0);
  const html = `
    ${kepalaLaporan("LAPORAN PANEN", `${params.siklusNama} · ${params.dari} s/d ${params.sampai}`)}
    <table>
      <thead><tr><th>Tanggal</th><th>HST</th><th>Petak</th><th>Kg</th><th>Grade</th><th>Harga/kg</th><th>Omzet</th><th>Pembeli</th></tr></thead>
      <tbody>${rows || "<tr><td colspan='8'>Tidak ada petikan pada periode ini.</td></tr>"}</tbody>
    </table>
    <h3 style="text-align:left;font-size:14px">Rekap per grade</h3>
    <table>
      <thead><tr><th>Grade</th><th>Total Kg</th><th>Total Omzet</th></tr></thead>
      <tbody>${gradeRows || "<tr><td colspan='3'>-</td></tr>"}</tbody>
    </table>
    <div style="margin:12px 0;padding:10px;border:1px solid #ddd;border-radius:6px">
      <div>Total panen: <strong>${totalKg} kg</strong>${params.targetKg ? ` (target ${params.targetKg} kg · ${Math.round((totalKg / params.targetKg) * 100)}%)` : ""}</div>
      <div>Total omzet: <strong>${formatRupiah(totalOmzet)}</strong>${params.targetOmzet ? ` (target ${formatRupiah(params.targetOmzet)} · ${Math.round((totalOmzet / params.targetOmzet) * 100)}%)` : ""}</div>
    </div>
    <div class="ttd"><div class="ttd-box">Petugas Lapangan,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Laporan Panen", html);
}

export function cetakLaporanStokPembelian(params: {
  siklusNama: string;
  dari: string;
  sampai: string;
  pembelian: {
    tanggal: string;
    supplier: string;
    produk: string;
    jumlah: number;
    satuan: string;
    total: number;
    sumber_dana: string;
  }[];
  stok: {
    produk: string; satuan: string; masuk: number; keluar: number; sisa: number;
    toko?: string; sumberDana?: string; nilaiSisa?: number; nilaiSisaPasti?: boolean;
  }[];
}) {
  const rowsBeli = params.pembelian
    .map(
      (b) =>
        `<tr>
          <td>${b.tanggal}</td><td>${b.supplier || "-"}</td><td>${b.produk}</td>
          <td style="text-align:right">${b.jumlah} ${b.satuan}</td>
          <td style="text-align:right">${formatRupiah(b.total)}</td><td>${b.sumber_dana}</td>
        </tr>`,
    )
    .join("");
  const rowsStok = params.stok
    .map(
      (s) =>
        `<tr><td>${s.produk}</td><td>${s.toko ?? "-"}</td><td>${s.sumberDana ?? "-"}</td><td style="text-align:right">${s.masuk} ${s.satuan}</td>
        <td style="text-align:right">${s.keluar} ${s.satuan}</td>
        <td style="text-align:right"><strong>${s.sisa} ${s.satuan}</strong></td>
        <td style="text-align:right">${s.nilaiSisaPasti ? formatRupiah(s.nilaiSisa ?? 0) : "Perlu rekonsiliasi"}</td></tr>`,
    )
    .join("");
  const totalBeli = params.pembelian.reduce((a, b) => a + b.total, 0);
  const html = `
    ${kepalaLaporan("LAPORAN PEMBELIAN & STOK", `${params.siklusNama} · ${params.dari} s/d ${params.sampai}`)}
    <h3 style="text-align:left;font-size:14px">Pembelian periode ini (total ${formatRupiah(totalBeli)})</h3>
    <table>
      <thead><tr><th>Tanggal</th><th>Supplier</th><th>Produk</th><th>Jumlah</th><th>Total</th><th>Sumber</th></tr></thead>
      <tbody>${rowsBeli || "<tr><td colspan='6'>Tidak ada pembelian pada periode ini.</td></tr>"}</tbody>
    </table>
    <h3 style="text-align:left;font-size:14px">Posisi stok per produk (sepanjang siklus)</h3>
    <p>Nilai sisa adalah estimasi biaya FIFO dari pembelian pada siklus ini. Produk dengan pembalik atau saldo tidak wajar ditandai untuk rekonsiliasi.</p>
    <table>
      <thead><tr><th>Produk</th><th>Toko riwayat beli</th><th>Sumber dana</th><th>Masuk</th><th>Terpakai</th><th>Sisa</th><th>Estimasi nilai sisa</th></tr></thead>
      <tbody>${rowsStok || "<tr><td colspan='7'>Belum ada produk.</td></tr>"}</tbody>
    </table>
    <div class="ttd"><div class="ttd-box">Petugas Lapangan,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Laporan Pembelian & Stok", html);
}

export function cetakLaporanPembelianRinci(params: {
  siklus: string; dari: string; sampai: string; filter: string;
  rows: BarisCetakPembelian[]; ringkasan: ReturnType<typeof ringkasLaporanPembelian>; jendela?: Window | null;
}) {
  const e = (s: unknown) => String(s ?? '-').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const rp = (n: number) => e(formatRupiah(n));
  const tabel = (judul: string, kepala: string[], baris: string[]) => `<h3>${judul}</h3><table><thead><tr>${kepala.map((k) => `<th>${k}</th>`).join('')}</tr></thead><tbody>${baris.join('') || `<tr><td colspan="${kepala.length}">Tidak ada data.</td></tr>`}</tbody></table>`;
  const tr = (sel: unknown[]) => `<tr>${sel.map((s) => `<td>${e(s)}</td>`).join('')}</tr>`;
  const r = params.ringkasan;
  const html = `<style>@page { size: A4 landscape; margin: 12mm } th,td { padding: 5px; font-size: 10px } thead { display: table-header-group } tr { break-inside: avoid }</style>
    ${kepalaLaporan('LAPORAN PEMBELIAN PRODUK', `${e(params.siklus)} · ${e(params.dari)} s/d ${e(params.sampai)}`)}
    <p>Filter · ${e(params.filter || 'Semua toko, produk, merek dan sumber dana')}</p>
    <p>Barang ${rp(r.totalBarang)} · Ongkir ${rp(r.ongkir)} · Admin nota ${rp(r.admin)} · <strong>Total ${rp(r.total)}</strong></p>
    <p>Nota dibatalkan dan koreksi stok tidak disertakan. Admin dihitung sekali per nota yang cocok dengan filter.</p>
    ${tabel('Rekap per toko', ['Toko','Barang','Ongkir','Total tanpa admin'], r.perToko.map((x) => tr([x.nama, formatRupiah(x.totalBarang), formatRupiah(x.ongkir), formatRupiah(x.total)])))}
    ${tabel('Rekap sumber dana', ['Sumber','Barang','Ongkir','Total tanpa admin'], r.perSumber.map((x) => tr([x.nama, formatRupiah(x.barang), formatRupiah(x.ongkir), formatRupiah(x.total)])))}
    ${tabel('Rekap per produk', ['Produk','Merek','Barang','Ongkir','Total tanpa admin'], r.perProduk.map((x) => tr([x.nama, x.merek || 'Belum diisi', formatRupiah(x.totalBarang), formatRupiah(x.ongkir), formatRupiah(x.total)])))}
    ${tabel('Perbandingan harga kemasan per toko', ['Produk','Merek','Toko','Kemasan','Jumlah','Terakhir','Termurah','Rata-rata'], r.perKemasan.map((x) => tr([x.produk, x.merek || '-', x.toko, `${x.jenis} ${x.isi} ${x.satuan}`, x.jumlah, formatRupiah(x.terakhir), formatRupiah(x.termurah), formatRupiah(x.rataRata)])))}
    ${tabel('Rincian pembelian', ['Tanggal / nota','Toko','Produk / merek','Kemasan','Harga kemasan','Biaya dasar','Stok masuk','Barang','Ongkir','Sumber / pembayaran','Bukti'], params.rows.map((x) => tr([
      `${x.tanggal} / ${x.nomor ?? '-'}`, x.toko, `${x.produk} / ${x.merek || '-'}`,
      x.kemasan == null ? '-' : `${x.kemasan} ${x.jenisKemasan ?? 'kemasan'} × ${x.isi ?? '?'} ${x.satuanIsi ?? ''}`,
      x.hargaKemasan == null ? '-' : formatRupiah(x.hargaKemasan), x.hargaDasar == null ? '-' : `${formatRupiah(x.hargaDasar)}/${x.satuan}`, `${x.jumlah} ${x.satuan}`,
      formatRupiah(x.subtotal), formatRupiah(x.ongkir), `${x.sumber} · ${x.pembayaran}`, x.bukti || '-',
    ])))}
    <div class="ttd"><div class="ttd-box">Petugas,<div class="ttd-space"></div>( ............................ )</div><div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div></div>`;
  bukaPrintHtml('Laporan Pembelian Produk', html, params.jendela);
}

export function cetakLaporanModal(params: {
  siklusNama: string;
  dari: string;
  sampai: string;
  baris: {
    tanggal: string;
    investor: string;
    tahap: number;
    jumlah: number;
    cara_bayar: string;
  }[];
}) {
  const rows = params.baris
    .map(
      (b) =>
        `<tr>
          <td>${b.tanggal}</td><td>${b.investor}</td><td style="text-align:center">Tahap ${b.tahap}</td>
          <td style="text-align:right">${formatRupiah(b.jumlah)}</td><td>${b.cara_bayar}</td>
        </tr>`,
    )
    .join("");
  const perInv = new Map<string, number>();
  for (const b of params.baris) {
    perInv.set(b.investor, (perInv.get(b.investor) ?? 0) + b.jumlah);
  }
  const invRows = [...perInv.entries()]
    .map(
      ([n, v]) =>
        `<tr><td>${n}</td><td style="text-align:right">${formatRupiah(v)}</td></tr>`,
    )
    .join("");
  const total = params.baris.reduce((a, b) => a + b.jumlah, 0);
  const html = `
    ${kepalaLaporan("LAPORAN PENERIMAAN MODAL", `${params.siklusNama} · ${params.dari} s/d ${params.sampai}`)}
    <table>
      <thead><tr><th>Tanggal</th><th>Investor</th><th>Tahap</th><th>Jumlah</th><th>Cara Bayar</th></tr></thead>
      <tbody>${rows || "<tr><td colspan='5'>Tidak ada setoran pada periode ini.</td></tr>"}</tbody>
    </table>
    <h3 style="text-align:left;font-size:14px">Total per investor</h3>
    <table>
      <thead><tr><th>Investor</th><th>Total Setoran</th></tr></thead>
      <tbody>${invRows || "<tr><td colspan='2'>-</td></tr>"}</tbody>
    </table>
    <div style="margin:12px 0;padding:10px;border:1px solid #ddd;border-radius:6px">
      <div>Total setoran periode ini: <strong>${formatRupiah(total)}</strong></div>
    </div>
    <div class="ttd"><div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Saksi Investor,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Laporan Penerimaan Modal", html);
}

export function cetakLaporanUtangPiutang(params: {
  siklusNama: string;
  dari: string;
  sampai: string;
  piutang: {
    pembeli: string;
    jumlah: number;
    terbayar: number;
    jatuh_tempo: string;
    status: string;
    riwayat?: { tanggal: string; jumlah: number; metode: string; sumber: string; akun: string; keterangan: string }[];
  }[];
  utang: {
    tanggal: string;
    pihak: string;
    jenis: string;
    barang_jasa: string;
    jumlah: number;
    terbayar: number;
    status: string;
    riwayat?: { tanggal: string; jumlah: number; metode: string; sumber: string; akun: string; keterangan: string }[];
  }[];
}) {
  const rowsPiu = params.piutang
    .map((p) => {
      const sisa = Math.max(0, p.jumlah - p.terbayar);
      const terlambat = p.jatuh_tempo && p.jatuh_tempo < new Date().toISOString().slice(0, 10);
      const rincian = (p.riwayat ?? []).map((r, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(r.tanggal)}</td><td>${escapeHtml(r.sumber)}</td><td>${escapeHtml(r.metode || "-")}</td><td>${escapeHtml(r.akun || "-")}</td><td style="text-align:right">${formatRupiah(r.jumlah)}</td><td>${escapeHtml(r.keterangan || "-")}</td></tr>`).join("");
      return `<tr>
        <td>${p.pembeli}</td>
        <td style="text-align:right">${formatRupiah(p.jumlah)}</td>
        <td style="text-align:right">${formatRupiah(p.terbayar)}</td>
        <td style="text-align:right"><strong>${formatRupiah(sisa)}</strong></td>
        <td>${p.jatuh_tempo || "-"}</td>
        <td>${terlambat ? "⚠️ Terlambat" : p.status === "lunas" ? "Lunas" : "Berjalan"}</td>
      </tr>${rincian ? `<tr><td colspan="6"><strong>Rincian cicilan</strong><table><thead><tr><th>No</th><th>Tanggal</th><th>Arah</th><th>Metode</th><th>Akun</th><th>Jumlah</th><th>Catatan</th></tr></thead><tbody>${rincian}</tbody></table></td></tr>` : ""}`;
    })
    .join("");
  const rowsUt = params.utang
    .map((u) => {
      const sisa = Math.max(0, u.jumlah - u.terbayar);
      const rincian = (u.riwayat ?? []).map((r, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(r.tanggal)}</td><td>${escapeHtml(r.sumber)}</td><td>${escapeHtml(r.metode || "-")}</td><td>${escapeHtml(r.akun || "-")}</td><td style="text-align:right">${formatRupiah(r.jumlah)}</td><td>${escapeHtml(r.keterangan || "-")}</td></tr>`).join("");
      return `<tr>
        <td>${u.tanggal}</td><td>${u.pihak}</td><td>${u.jenis}</td>
        <td>${u.barang_jasa || "-"}</td>
        <td style="text-align:right">${formatRupiah(u.jumlah)}</td>
        <td style="text-align:right">${formatRupiah(u.terbayar)}</td>
        <td style="text-align:right"><strong>${formatRupiah(sisa)}</strong></td>
        <td>${u.status === "lunas" ? "Lunas" : "Belum"}</td>
      </tr>${rincian ? `<tr><td colspan="8"><strong>Rincian cicilan</strong><table><thead><tr><th>No</th><th>Tanggal</th><th>Sumber</th><th>Metode</th><th>Akun</th><th>Jumlah</th><th>Catatan</th></tr></thead><tbody>${rincian}</tbody></table></td></tr>` : ""}`;
    })
    .join("");
  const totPiu = params.piutang.reduce((a, p) => a + Math.max(0, p.jumlah - p.terbayar), 0);
  const totUt = params.utang.reduce((a, u) => a + Math.max(0, u.jumlah - u.terbayar), 0);
  const html = `
    ${kepalaLaporan("LAPORAN UTANG & PIUTANG (AGING)", `${params.siklusNama} · per ${params.sampai}`)}
    <h3 style="text-align:left;font-size:14px">Piutang belum/lunas (total sisa ${formatRupiah(totPiu)})</h3>
    <table>
      <thead><tr><th>Pembeli</th><th>Tagihan</th><th>Terbayar</th><th>Sisa</th><th>Jatuh Tempo</th><th>Status</th></tr></thead>
      <tbody>${rowsPiu || "<tr><td colspan='6'>Tidak ada piutang.</td></tr>"}</tbody>
    </table>
    <h3 style="text-align:left;font-size:14px">Utang (total sisa ${formatRupiah(totUt)})</h3>
    <table>
      <thead><tr><th>Tanggal</th><th>Pihak</th><th>Jenis</th><th>Barang/Jasa</th><th>Utang</th><th>Terbayar</th><th>Sisa</th><th>Status</th></tr></thead>
      <tbody>${rowsUt || "<tr><td colspan='8'>Tidak ada utang.</td></tr>"}</tbody>
    </table>
    <div class="ttd"><div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Saksi,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Laporan Utang & Piutang", html);
}

export function cetakLaporanBiayaAktivitas(params: {
  siklusNama: string;
  dari: string;
  sampai: string;
  upahPerKegiatan: { kegiatan: string; upah: number; hari: number }[];
  pengeluaran: {
    tanggal: string;
    kategori: string;
    barang_jasa: string;
    kegiatan?: string | null;
    total: number;
    sumber_dana: string;
  }[];
}) {
  const LABEL_KATEGORI: Record<string, string> = {
    bibit: "Bibit", pupuk_dasar: "Pupuk dasar", pupuk_susulan: "Pupuk susulan",
    pupuk_daun: "Pupuk daun", obat: "Obat", tenaga_kerja: "Tenaga kerja",
    penanaman: "Penanaman", penaburan: "Penaburan", irigasi: "Irigasi",
    pemangkasan: "Pemangkasan", penyiangan: "Penyiangan", perawatan: "Perawatan",
    transport: "Transport", lain: "Lain-lain",
  };
  const rowsUpah = params.upahPerKegiatan
    .map(
      (u) =>
        `<tr><td>${u.kegiatan}</td><td style="text-align:right">${u.hari} hari</td><td style="text-align:right">${formatRupiah(u.upah)}</td></tr>`,
    )
    .join("");
  const rowsKeluar = params.pengeluaran
    .map(
      (k) =>
        `<tr>
          <td>${k.tanggal}</td><td>${LABEL_KATEGORI[k.kategori] ?? k.kategori}</td><td>${k.barang_jasa}</td>
          <td style="text-align:right">${formatRupiah(k.total)}</td><td>${k.sumber_dana}</td>
        </tr>`,
    )
    .join("");
  const perKat = new Map<string, number>();
  for (const k of params.pengeluaran) {
    perKat.set(k.kategori, (perKat.get(k.kategori) ?? 0) + k.total);
  }
  const katRows = [...perKat.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `<tr><td>${LABEL_KATEGORI[k] ?? k}</td><td style="text-align:right">${formatRupiah(v)}</td></tr>`)
    .join("");
  // Pengeluaran operasional per kegiatan (kopi/rokok/makan/BBM/upah terikat aktivitas)
  const perKegiatan = new Map<string, number>();
  for (const k of params.pengeluaran) {
    if (!k.kegiatan) continue;
    perKegiatan.set(k.kegiatan, (perKegiatan.get(k.kegiatan) ?? 0) + k.total);
  }
  const kegiatanRows = [...perKegiatan.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `<tr><td>${k}</td><td style="text-align:right">${formatRupiah(v)}</td></tr>`)
    .join("");
  const totUpah = params.upahPerKegiatan.reduce((a, u) => a + u.upah, 0);
  const totKeluar = params.pengeluaran.reduce((a, k) => a + k.total, 0);
  const html = `
    ${kepalaLaporan("LAPORAN BIAYA PER AKTIVITAS", `${params.siklusNama} · ${params.dari} s/d ${params.sampai}`)}
    <h3 style="text-align:left;font-size:14px">Upah per kegiatan (total ${formatRupiah(totUpah)})</h3>
    <table>
      <thead><tr><th>Kegiatan</th><th>Total Hari</th><th>Total Upah</th></tr></thead>
      <tbody>${rowsUpah || "<tr><td colspan='3'>Tidak ada upah pada periode ini.</td></tr>"}</tbody>
    </table>
    <h3 style="text-align:left;font-size:14px">Pengeluaran lain (total ${formatRupiah(totKeluar)})</h3>
    <table>
      <thead><tr><th>Tanggal</th><th>Kategori</th><th>Barang/Jasa</th><th>Total</th><th>Sumber Dana</th></tr></thead>
      <tbody>${rowsKeluar || "<tr><td colspan='5'>Tidak ada pengeluaran pada periode ini.</td></tr>"}</tbody>
    </table>
    <h3 style="text-align:left;font-size:14px">Total per kategori</h3>
    <table>
      <thead><tr><th>Kategori</th><th>Total</th></tr></thead>
      <tbody>${katRows || "<tr><td colspan='2'>-</td></tr>"}</tbody>
    </table>
    ${kegiatanRows ? `<h3 style="text-align:left;font-size:14px">Biaya operasional per kegiatan (kopi/rokok/makan/BBM/upah)</h3>
    <table>
      <thead><tr><th>Kegiatan</th><th>Total</th></tr></thead>
      <tbody>${kegiatanRows}</tbody>
    </table>` : ""}
    <div class="ttd"><div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Saksi,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Laporan Biaya per Aktivitas", html);
}

export function cetakLaporanArusKasAkun(params: {
  siklusNama: string;
  dari: string;
  sampai: string;
  akun: {
    nama: string;
    jenis: string;
    saldoAwal: number;
    masuk: number;
    keluar: number;
    mutasi: { tanggal: string; keterangan: string; jumlah: number; arah: "masuk" | "keluar" }[];
  }[];
}) {
  let htmlAkun = "";
  for (const a of params.akun) {
    const rowsMut = a.mutasi
      .map(
        (m) =>
          `<tr>
            <td>${m.tanggal}</td><td>${m.keterangan}</td>
            <td style="text-align:right;color:${m.arah === "masuk" ? "#1B5E20" : "#C62828"}">${m.arah === "masuk" ? "+" : "-"}${formatRupiah(m.jumlah)}</td>
          </tr>`,
      )
      .join("");
    htmlAkun += `
      <h3 style="text-align:left;font-size:14px">${a.nama} (${a.jenis}) — saldo awal siklus pada rentang ${formatRupiah(a.saldoAwal)} · masuk ${formatRupiah(a.masuk)} · keluar ${formatRupiah(a.keluar)} · saldo akhir rentang ${formatRupiah(a.saldoAwal + a.masuk - a.keluar)}</h3>
      <table>
        <thead><tr><th>Tanggal</th><th>Keterangan</th><th>Jumlah</th></tr></thead>
        <tbody>${rowsMut || "<tr><td colspan='3'>Tidak ada mutasi pada periode ini.</td></tr>"}</tbody>
      </table>`;
  }
  const html = `
    ${kepalaLaporan("LAPORAN ARUS KAS PER AKUN", `${params.siklusNama} · ${params.dari} s/d ${params.sampai}`)}
    ${htmlAkun || "<p>Belum ada akun dana.</p>"}
    <div class="ttd"><div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Saksi,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Laporan Arus Kas per Akun", html);
}

export function cetakLaporanKesehatan(params: {
  siklusNama: string;
  dari: string;
  sampai: string;
  baris: {
    tanggal: string;
    petak: string;
    jenis: string;
    tingkat: string;
    jumlah_mati: number | null;
    jumlah_diperiksa: number | null;
    jumlah_terdampak: number | null;
    persentase_terdampak_bps: number | null;
    tindakan: string;
  }[];
  perPetak: { petak: string; totalMati: number; pengamatan: number; jumlahDiperiksa: number; jumlahTerdampak: number; persentaseTerdampakBps: number | null }[];
}) {
  const rows = params.baris
    .map(
      (b) =>
        `<tr>
          <td>${b.tanggal}</td><td>${b.petak}</td><td>${b.jenis}</td>
          <td>${b.tingkat || "-"}</td>
          <td style="text-align:right">${b.jumlah_mati != null ? b.jumlah_mati : "-"}</td>
          <td style="text-align:right">${b.jumlah_diperiksa != null && b.jumlah_terdampak != null && b.persentase_terdampak_bps != null ? `${b.jumlah_terdampak}/${b.jumlah_diperiksa} (${(b.persentase_terdampak_bps / 100).toFixed(1)}%)` : "-"}</td>
          <td>${b.tindakan || "-"}</td>
        </tr>`,
    )
    .join("");
  const rowsPetak = params.perPetak
    .map(
      (p) =>
        `<tr><td>${p.petak}</td><td style="text-align:right">${p.pengamatan}</td><td style="text-align:right">${p.totalMati}</td><td style="text-align:right">${p.jumlahDiperiksa && p.persentaseTerdampakBps != null ? `${p.jumlahTerdampak}/${p.jumlahDiperiksa} (${(p.persentaseTerdampakBps / 100).toFixed(1)}%)` : "-"}</td></tr>`,
    )
    .join("");
  const totalMati = params.baris.reduce((a, b) => a + (b.jumlah_mati ?? 0), 0);
  const html = `
    ${kepalaLaporan("LAPORAN KESEHATAN & MORTALITAS LAHAN", `${params.siklusNama} · ${params.dari} s/d ${params.sampai}`)}
    <p>Total kematian tercatat: <strong>${totalMati} tanaman</strong> dari ${params.baris.length} pengamatan.</p>
    <h3 style="text-align:left;font-size:14px">Rincian pengamatan</h3>
    <table>
      <thead><tr><th>Tanggal</th><th>Petak</th><th>Jenis</th><th>Tingkat</th><th>Mati</th><th>Sampel terdampak</th><th>Tindakan</th></tr></thead>
      <tbody>${rows || "<tr><td colspan='7'>Tidak ada pengamatan pada periode ini.</td></tr>"}</tbody>
    </table>
    <h3 style="text-align:left;font-size:14px">Rekap per petak</h3>
    <table>
      <thead><tr><th>Petak</th><th>Jumlah Pengamatan</th><th>Total Mati</th><th>Sampel terdampak gabungan</th></tr></thead>
      <tbody>${rowsPetak || "<tr><td colspan='4'>-</td></tr>"}</tbody>
    </table>
    <div class="ttd"><div class="ttd-box">Petugas Lapangan,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Laporan Kesehatan Lahan", html);
}

export function cetakLaporanProyeksi(params: {
  siklusNama: string;
  sampai: string;
  modalProyek: number;
  asetNilai: number;
  danaTerkumpul: number;
  persenTerkumpul: string;
  omzet: number;
  kgPanen: number;
  targetKg?: number | null;
  targetOmzet?: number | null;
  biayaOperasional: number;
  upahBelum: number;
  utangBelum: number;
  utangPembelian?: number;
  totalBeliProduk?: number;
  biayaProdukTerpakai?: number;
  nilaiStokEstimasi?: number;
  biayaTotal: number;
  labaEstimasi: number;
  roiPersen: string;
  totalTanaman: number;
  biayaPerTanaman: number;
}) {
  const html = `
    ${kepalaLaporan("RINGKASAN PROYEK BERJALAN (ESTIMASI)", `${params.siklusNama} · per ${params.sampai}`)}
    <p style="font-size:12px;color:#666">Angka di bawah adalah <strong>estimasi berjalan</strong> — posisi final dihitung ulang di rekap periode & penutupan siklus.</p>
    <h3 style="text-align:left;font-size:14px">Pendanaan</h3>
    <table>
      <tbody>
        <tr><td>Kebutuhan modal proyek (estimasi)</td><td style="text-align:right">${formatRupiah(params.modalProyek)}</td></tr>
        <tr><td>Aset non-tunai pengelola</td><td style="text-align:right">${formatRupiah(params.asetNilai)}</td></tr>
        <tr><td><strong>Dana tunai terkumpul dari investor</strong></td><td style="text-align:right"><strong>${formatRupiah(params.danaTerkumpul)}</strong> (${params.persenTerkumpul})</td></tr>
      </tbody>
    </table>
    <h3 style="text-align:left;font-size:14px">Kinerja sampai tanggal ini</h3>
    <table>
      <tbody>
        <tr><td>Omzet panen (petikan)</td><td style="text-align:right">${formatRupiah(params.omzet)} (${params.kgPanen} kg)</td></tr>
        ${params.targetKg != null && Number(params.targetKg) > 0 ? `<tr><td>Realisasi panen vs target ${params.targetKg} kg</td><td style="text-align:right">${params.kgPanen} kg (${Math.round((params.kgPanen / Number(params.targetKg)) * 100)}%)</td></tr>` : ""}
        ${params.targetOmzet != null && Number(params.targetOmzet) > 0 ? `<tr><td>Realisasi omzet vs target ${formatRupiah(Number(params.targetOmzet))}</td><td style="text-align:right">${formatRupiah(params.omzet)} (${Math.round((params.omzet / Number(params.targetOmzet)) * 100)}%)</td></tr>` : ""}
        <tr><td>Biaya operasional tercatat (pengeluaran)</td><td style="text-align:right">${formatRupiah(params.biayaOperasional)}</td></tr>
        <tr><td>Upah belum dibayar (kewajiban)</td><td style="text-align:right">${formatRupiah(params.upahBelum)}</td></tr>
        <tr><td>Utang belum lunas (kewajiban)</td><td style="text-align:right">${formatRupiah(params.utangBelum)}</td></tr>
        <tr><td>Biaya produk terpakai (estimasi)</td><td style="text-align:right">${formatRupiah(params.biayaProdukTerpakai ?? 0)}</td></tr>
        <tr><td><strong>Total biaya berjalan</strong></td><td style="text-align:right"><strong>${formatRupiah(params.biayaTotal)}</strong></td></tr>
        <tr><td colspan="2" style="font-size:11px;color:#666">Memo produk: total dibeli ${formatRupiah(params.totalBeliProduk ?? 0)} · estimasi nilai stok sisa ${formatRupiah(params.nilaiStokEstimasi ?? 0)}${(params.utangPembelian ?? 0) > 0 ? ` · utang pembelian belum lunas ${formatRupiah(params.utangPembelian ?? 0)}` : ""}</td></tr>
        <tr><td><strong>Estimasi laba kotor</strong> (omzet − biaya)</td><td style="text-align:right"><strong>${formatRupiah(params.labaEstimasi)}</strong></td></tr>
        <tr><td>ROI sementara (laba ÷ modal proyek)</td><td style="text-align:right">${params.roiPersen}</td></tr>
        <tr><td>Biaya per tanaman (${params.totalTanaman || 0} tanaman)</td><td style="text-align:right">${formatRupiah(params.biayaPerTanaman)}</td></tr>
      </tbody>
    </table>
    <div class="ttd"><div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Saksi Investor,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Ringkasan Proyek Berjalan", html);
}

export function cetakLaporanPemakaian(params: {
  siklusNama: string;
  dari: string;
  sampai: string;
  ringkasan: {
    produk: string;
    satuan: string;
    totalPakai: number;
    jmlAplikasi: number;
    dosisMin: number | null;
    dosisMax: number | null;
    dosisRata: number | null;
  }[];
  detail: {
    tanggal: string;
    petak: string;
    jenis: string;
    produk: string;
    jumlah: number;
    satuan: string;
    dosis: number | null;
    satuanDosis: string;
    volumeAir?: number | null;
    targetSerangan?: string | null;
    operator: string;
  }[];
}) {
  const rowsRingkasan = params.ringkasan
    .map(
      (r) =>
        `<tr>
          <td>${r.produk}</td>
          <td style="text-align:right">${r.jmlAplikasi}x</td>
          <td style="text-align:right">${r.totalPakai} ${r.satuan}</td>
          <td style="text-align:right">${r.dosisMin != null ? `${r.dosisMin}–${r.dosisMax}` : "-"}</td>
          <td style="text-align:right">${r.dosisRata != null ? r.dosisRata : "-"}</td>
        </tr>`,
    )
    .join("");
  const rowsDetail = params.detail
    .map(
      (d) =>
        `<tr>
          <td>${d.tanggal}</td><td>${d.petak}</td><td>${LABEL_JENIS_APP[d.jenis] ?? d.jenis}</td><td>${d.produk}</td>
          <td style="text-align:right">${d.jumlah} ${d.satuan}</td>
          <td style="text-align:right">${d.dosis != null ? `${d.dosis} ${d.satuanDosis}` : "-"}</td>
          <td style="text-align:right">${d.volumeAir != null ? `${d.volumeAir} L` : "-"}</td>
          <td>${d.targetSerangan ?? "-"}</td>
          <td>${d.operator || "-"}</td>
        </tr>`,
    )
    .join("");
  const html = `
    ${kepalaLaporan("LAPORAN PEMAKAIAN PRODUK (DETAIL DOSIS)", `${params.siklusNama} · ${params.dari} s/d ${params.sampai}`)}
    <h3 style="text-align:left;font-size:14px">Rekap per produk</h3>
    <table>
      <thead><tr><th>Produk</th><th>Aplikasi</th><th>Total Terpakai</th><th>Rentang Dosis</th><th>Dosis Rata-rata</th></tr></thead>
      <tbody>${rowsRingkasan || "<tr><td colspan='5'>Tidak ada pemakaian pada periode ini.</td></tr>"}</tbody>
    </table>
    <h3 style="text-align:left;font-size:14px">Rincian pemakaian</h3>
    <table>
      <thead><tr><th>Tanggal</th><th>Petak</th><th>Jenis</th><th>Produk</th><th>Jumlah Habis</th><th>Dosis</th><th>Volume Air</th><th>Target Serangan</th><th>Operator</th></tr></thead>
      <tbody>${rowsDetail || "<tr><td colspan='9'>Tidak ada data.</td></tr>"}</tbody>
    </table>
    <div class="ttd"><div class="ttd-box">Petugas Lapangan,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Laporan Pemakaian Produk", html);
}

export function cetakLaporanCuaca(params: {
  siklusNama: string;
  dari: string;
  sampai: string;
  baris: {
    tanggal: string;
    petak: string;
    kondisi: string | null;
    keterangan: string;
    curah: number | null;
  }[];
  analisis: {
    totalHujan: number;
    hariHujan: number;
    totalCatatan: number;
    rataPerMinggu: number;
    rataPerBulan: number;
    kemarauTerpanjang: number;
    klasifikasi: string;
  };
}) {
  const rows = params.baris
    .map(
      (b) =>
        `<tr>
          <td>${b.tanggal}</td><td>${b.petak}</td><td>${b.kondisi ? b.kondisi.replace("_", " ") : "-"}</td><td>${b.keterangan || "-"}</td>
          <td style="text-align:right">${b.curah != null ? `${b.curah} mm` : "-"}</td>
        </tr>`,
    )
    .join("");
  const a = params.analisis;
  const html = `
    ${kepalaLaporan("LAPORAN CUACA", `${params.siklusNama} · ${params.dari} s/d ${params.sampai}`)}
    <div style="margin:12px 0;padding:10px;border:1px solid #ddd;border-radius:6px">
      <div>Total catatan cuaca: <strong>${a.totalCatatan}</strong> (${a.hariHujan} hari tercatat hujan)</div>
      <div>Total curah hujan: <strong>${a.totalHujan} mm</strong></div>
      <div>Rata-rata: <strong>${a.rataPerMinggu} mm/minggu</strong> · ${a.rataPerBulan} mm/bulan</div>
      <div>Rentetan kemarau terpanjang: <strong>${a.kemarauTerpanjang} hari</strong></div>
      <div>Klasifikasi periode: <strong>${a.klasifikasi}</strong></div>
    </div>
    <table>
      <thead><tr><th>Tanggal</th><th>Petak</th><th>Kondisi</th><th>Keterangan</th><th>Curah Hujan</th></tr></thead>
      <tbody>${rows || "<tr><td colspan='5'>Belum ada catatan cuaca.</td></tr>"}</tbody>
    </table>
    <p style="font-size:12px;color:#666">Klasifikasi: Kemarau = tanpa hujan ≥14 hari · Curah rendah &lt;50 mm/minggu · Sedang 50–150 mm/minggu · Tinggi &gt;150 mm/minggu.</p>
    <div class="ttd"><div class="ttd-box">Petugas Lapangan,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Laporan Cuaca", html);
}

export function cetakLaporanRiwayatLahan(params: {
  baris: {
    siklus: string;
    petak: string;
    mulai: string;
    varietas: string;
    totalKg: number;
    totalOmzet: number;
    totalMati: number;
    pengamatan: number;
  }[];
}) {
  const rows = params.baris
    .map(
      (b) =>
        `<tr>
          <td>${b.siklus}</td><td>${b.petak}</td><td>${b.mulai}</td><td>${b.varietas || "-"}</td>
          <td style="text-align:right">${b.totalKg}</td>
          <td style="text-align:right">${formatRupiah(b.totalOmzet)}</td>
          <td style="text-align:right">${b.totalMati}</td>
          <td style="text-align:right">${b.pengamatan}</td>
        </tr>`,
    )
    .join("");
  const html = `
    ${kepalaLaporan("RIWAYAT LAHAN ANTAR SIKLUS", `Per ${new Date().toISOString().slice(0, 10)}`)}
    <table>
      <thead><tr><th>Siklus</th><th>Petak</th><th>Mulai</th><th>Varietas</th><th>Total Kg</th><th>Total Omzet</th><th>Total Mati</th><th>Pengamatan</th></tr></thead>
      <tbody>${rows || "<tr><td colspan='8'>Belum ada data.</td></tr>"}</tbody>
    </table>
    <p style="font-size:12px;color:#666">Petak dicocokkan berdasarkan nama lahan yang sama di tiap siklus.</p>
    <div class="ttd"><div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Saksi,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Riwayat Lahan", html);
}


const LABEL_KATEGORI_BIAYA: Record<string, string> = {
  bibit: "Bibit", pupuk_dasar: "Pupuk dasar", pupuk_susulan: "Pupuk susulan",
  pupuk_daun: "Pupuk daun", obat: "Obat", tenaga_kerja: "Tenaga kerja",
  penanaman: "Penanaman", penaburan: "Penaburan", irigasi: "Irigasi",
  pemangkasan: "Pemangkasan", penyiangan: "Penyiangan", perawatan: "Perawatan",
  transport: "Transport", lain: "Lain-lain",
};

function fmtKg(kg: number): string {
  return `${kg.toLocaleString("id-ID", { maximumFractionDigits: 1 })} kg`;
}

/**
 * PDF "Biaya Berjalan": ringkasan biaya, konversi rupiah→kg cabai,
 * rincian per petikan (grade + upah per pekerja), upah per pekerja,
 * dan riwayat pengeluaran.
 */
export function cetakLaporanBiayaBerjalan(params: {
  data: import("./biayaBerjalan").DataBiayaBerjalan;
  hargaReferensi?: number;
}) {
  const { data, hargaReferensi } = params;
  const proj = data.proj;
  const harga = hargaReferensi && hargaReferensi > 0 ? hargaReferensi : data.hargaRata2;
  const kg = (rupiah: number) => (harga && harga > 0 ? rupiah / harga : 0);

  // Baris konversi = bucket proyeksi.biayaTotal (tanpa dobel):
  // pengeluaran per kategori + upah BELUM per pekerja + produk FIFO +
  // utang belum non-pembelian.
  const konv: { label: string; rupiah: number; sub?: string }[] = [];
  const perKat = new Map<string, number>();
  for (const r of data.pengeluaran) {
    perKat.set(r.kategori, (perKat.get(r.kategori) ?? 0) + Number(r.total));
  }
  for (const [k, v] of [...perKat.entries()].sort((a, b) => b[1] - a[1])) {
    konv.push({ label: LABEL_KATEGORI_BIAYA[k] ?? k, rupiah: v });
  }
  for (const u of data.upahList) {
    if (u.sisa > 0)
      konv.push({
        label: `Upah belum — ${u.nama}`,
        rupiah: u.sisa,
        sub: `dari total akumulasi ${formatRupiah(u.totalUpah)}`,
      });
  }
  for (const pt of data.produkTerpakai) {
    konv.push({ label: `Produk — ${pt.nama}`, rupiah: pt.nilaiTerpakai, sub: `${pt.qtyTerpakai} unit` });
  }
  for (const u of data.utangList) {
    if (u.jenis !== "pembelian") konv.push({ label: `Utang belum — ${u.jenis}`, rupiah: u.sisa });
  }
  konv.sort((a, b) => b.rupiah - a.rupiah);
  const totalKonv = konv.reduce((a, r) => a + r.rupiah, 0);

  const rowsRingkasan = proj
    ? `
      <tr><td>Omzet panen (petikan)</td><td style="text-align:right">${formatRupiah(proj.omzet)} (${proj.kgPanen} kg)</td></tr>
      <tr><td>Biaya operasional (pengeluaran)</td><td style="text-align:right">${formatRupiah(proj.biayaOperasional)}</td></tr>
      <tr><td>Upah belum dibayar</td><td style="text-align:right">${formatRupiah(proj.upahBelum)}</td></tr>
      <tr><td>Utang belum lunas</td><td style="text-align:right">${formatRupiah(proj.utangBelum)}</td></tr>
      <tr><td>Produk terpakai (FIFO)</td><td style="text-align:right">${formatRupiah(proj.biayaProdukTerpakai)}</td></tr>
      <tr><td><strong>Total biaya berjalan</strong></td><td style="text-align:right"><strong>${formatRupiah(proj.biayaTotal)}</strong></td></tr>
      <tr><td>Estimasi laba kotor</td><td style="text-align:right"><strong>${formatRupiah(proj.labaEstimasi)}</strong></td></tr>`
    : "<tr><td colspan='2'>Belum ada data proyeksi.</td></tr>";

  const rowsKonv = konv
    .map(
      (r) =>
        `<tr><td>${r.label}${r.sub ? `<br><span style="font-size:11px;color:#666">${r.sub}</span>` : ""}</td>
        <td style="text-align:right">${formatRupiah(r.rupiah)}</td>
        <td style="text-align:right">${harga ? fmtKg(kg(r.rupiah)) : "-"}</td></tr>`,
    )
    .join("");

  const rowsPetik = data.perPetikan
    .map((ev) => {
      const hargaEv = ev.hargaPerKg;
      const kgTotal = hargaEv > 0 ? ev.totalBiaya / hargaEv : 0;
      const bersihKg = ev.kg - kgTotal;
      const gradeStr = ev.grades
        .map((g) => `${g.grade} ${g.kg}kg@${formatRupiah(g.hargaPerKg)}`)
        .join(" · ");
      const upahStr = ev.upahPerPekerja
        .map((u) => `${u.nama} ${formatRupiah(u.upah)}${hargaEv > 0 ? ` (${fmtKg(u.upah / hargaEv)})` : ""}`)
        .join("<br>");
      return `<tr>
        <td>${ev.tanggal}${ev.petakNama ? `<br><span style="font-size:11px;color:#666">${ev.petakNama}</span>` : ""}<br><span style="font-size:11px;color:#666">${gradeStr}</span></td>
        <td style="text-align:right">${fmtKg(ev.kg)} @ ${formatRupiah(hargaEv)}</td>
        <td style="text-align:right">${formatRupiah(ev.biayaPanen)}${hargaEv > 0 ? `<br><span style="font-size:11px;color:#666">${fmtKg(ev.biayaPanen / hargaEv)}</span>` : ""}</td>
        <td>${upahStr || "-"}<br><span style="font-size:11px;color:#666">total ${formatRupiah(ev.upahPetik)}${hargaEv > 0 ? ` (${fmtKg(ev.upahPetik / hargaEv)})` : ""}</span></td>
        <td style="text-align:right">${formatRupiah(ev.totalBiaya)}</td>
        <td style="text-align:right">${formatRupiah(ev.omzet - ev.totalBiaya)}<br><span style="font-size:11px;color:#666">= ${bersihKg >= 0 ? fmtKg(bersihKg) : "-" + fmtKg(-bersihKg)}</span></td>
      </tr>`;
    })
    .join("");

  const rowsUpah = data.upahList
    .map(
      (u) =>
        `<tr><td>${u.nama}</td><td style="text-align:right">${formatRupiah(u.totalUpah)}</td>
        <td style="text-align:right">${formatRupiah(u.terbayar)}</td>
        <td style="text-align:right">${formatRupiah(u.sisa)}</td>
        <td style="text-align:right">${harga ? fmtKg(kg(u.sisa)) : "-"} <span style="font-size:11px;color:#666">(sisa)</span></td></tr>`,
    )
    .join("");

  const rowsKeluar = data.pengeluaran
    .slice(0, 80)
    .map(
      (r) =>
        `<tr><td>${r.tanggal}</td><td>${LABEL_KATEGORI_BIAYA[r.kategori] ?? r.kategori}</td>
        <td>${r.barang_jasa}${r.kegiatan ? ` — ${r.kegiatan}` : ""}${r.metode ? ` (${r.metode})` : ""}</td>
        <td style="text-align:right">${formatRupiah(Number(r.total))}</td></tr>`,
    )
    .join("");

  const kgBiaya = proj && harga ? proj.biayaTotal / harga : 0;
  const kgOmzet = proj?.kgPanen ?? 0;

  const html = `
    ${kepalaLaporan("BIAYA BERJALAN & KONVERSI KE KG CABAI", data.siklusNama)}
    <p style="font-size:12px;color:#666">
      Harga referensi konversi: <strong>${harga ? formatRupiah(harga) + "/kg" : "belum ada petikan"}</strong>
      ${data.hargaRata2 ? `(rata-rata tertimbang petikan ${formatRupiah(data.hargaRata2)}/kg)` : ""}.
      Konversi = rupiah biaya ÷ harga jual per kg → kg cabai yang harus dijual untuk menutup biaya tsb.
    </p>
    <h3 style="text-align:left;font-size:14px">Ringkasan biaya berjalan</h3>
    <table><tbody>${rowsRingkasan}</tbody></table>
    <h3 style="text-align:left;font-size:14px">Konversi biaya ke kg cabai</h3>
    <table>
      <thead><tr><th>Komponen biaya</th><th style="text-align:right"> Rupiah</th><th style="text-align:right">Ekuivalen kg</th></tr></thead>
      <tbody>
        ${rowsKonv}
        <tr><td><strong>Total biaya berjalan</strong></td>
        <td style="text-align:right"><strong>${formatRupiah(proj?.biayaTotal ?? totalKonv)}</strong></td>
        <td style="text-align:right"><strong>${harga ? fmtKg(kgBiaya) : "-"}</strong></td></tr>
        ${proj ? `<tr><td>Omzet panen (kg cabai)</td><td style="text-align:right">—</td><td style="text-align:right"><strong>${fmtKg(kgOmzet)}</strong></td></tr>
        <tr><td><strong>Bersih estimasi (omzet − biaya berjalan)</strong></td><td style="text-align:right"><strong>${formatRupiah(proj.labaEstimasi)}</strong></td><td style="text-align:right"><strong>${fmtKg(Math.max(0, kgOmzet - kgBiaya))}</strong></td></tr>` : ""}
      </tbody>
    </table>
    <p style="font-size:11px;color:#666">Catatan: komponen konversi = biaya berjalan (pengeluaran sudah termasuk upah yang dibayar; hanya upah belum yang ditambah). Produk terpakai dinilai FIFO. Utang jenis pembelian diwakili biaya produk terpakai. Utang tidak bertanggal tetap kumulatif.</p>
    ${data.perPetikan.length > 0 ? `
    <h3 style="text-align:left;font-size:14px">Per petikan (rincian grade & upah per pekerja)</h3>
    <table>
      <thead><tr><th>Tanggal / Petak / Grade</th><th>Panen</th><th>Biaya Panen (kg)</th><th>Upah per Pekerja (kg)</th><th>Total Biaya</th><th>Bersih petikan</th></tr></thead>
      <tbody>${rowsPetik}</tbody>
    </table>
    <p style="font-size:11px;color:#666">Konversi per petikan memakai harga/kg petikan hari itu. Biaya panen dialokasikan proporsional kg bila satu hari ada beberapa petikan. Upah per pekerja dari absensi.petikan_id (presisi) atau alokasi proporsional untuk data lama.</p>` : ""}
    ${data.upahList.length > 0 ? `
    <h3 style="text-align:left;font-size:14px">Upah per pekerja (akumulasi)</h3>
    <table>
      <thead><tr><th>Pekerja</th><th>Total Upah</th><th>Terbayar</th><th>Sisa</th><th>Ekuivalen kg (sisa)</th></tr></thead>
      <tbody>${rowsUpah}</tbody>
    </table>` : ""}
    <h3 style="text-align:left;font-size:14px">Riwayat pengeluaran</h3>
    <table>
      <thead><tr><th>Tanggal</th><th>Kategori</th><th>Barang/Jasa · Kegiatan</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>${rowsKeluar || "<tr><td colspan='4'>Belum ada pengeluaran.</td></tr>"}</tbody>
    </table>
    <div class="ttd"><div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
    <div class="ttd-box">Saksi,<div class="ttd-space"></div>( ............................ )</div></div>
  `;
  bukaPrintHtml("Biaya Berjalan", html);
}
