import { Platform } from "react-native";
import * as Print from "expo-print";
import { formatPersenBps, formatRupiah } from "./format";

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

function bukaPrintHtml(judul: string, bodyHtml: string): void {
  const html = bungkusHtml(judul, bodyHtml);
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const win = window.open("", "_blank");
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
  bukaPrintHtml(`Kuitansi - ${params.namaInvestor}`, html);
}

export function cetakBeritaAcaraPorsi(params: {
  siklusNama: string;
  tanggal: string;
  asetNilai: number;
  modalProyek: number;
  daftar: { nama: string; setoran: number; porsiBps: number }[];
}): void {
  const rows = params.daftar
    .map(
      (d, i) => `<tr>
        <td>${i + 1}</td>
        <td>${d.nama}</td>
        <td>${formatRupiah(d.setoran)}</td>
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
        <tr><th>No</th><th>Nama Pihak</th><th>Setoran / Aset</th><th>Porsi</th><th>Tanda Tangan</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="ttd">
      <div class="ttd-box">Pengelola,<div class="ttd-space"></div>( ............................ )</div>
      <div class="ttd-box">Saksi / Perwakilan Investor,<div class="ttd-space"></div>( ............................ )</div>
    </div>
  `;
  bukaPrintHtml(`Berita Acara - ${params.siklusNama}`, html);
}
