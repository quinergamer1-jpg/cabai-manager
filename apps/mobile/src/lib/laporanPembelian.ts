import { ringkasLaporanPembelian, subtotalPembelianLama, type BarisLaporanPembelian } from '@cabai/core';
import { supabase } from './supabase';

export interface BarisCetakPembelian extends BarisLaporanPembelian {
  tanggal: string; nomor: number | null; jumlah: number; satuan: string;
  kemasan: number | null; jenisKemasan: string | null; isi: number | null;
  satuanIsi: string | null; hargaKemasan: number | null; sumber: string; pembayaran: string; bukti: string | null;
  hargaDasar: number | null;
}

export async function muatLaporanPembelian(siklusId: string, dari: string, sampai: string,
  filter: { toko: string; produk: string; merek: string; sumber: string }) {
  const semua: Array<Record<string, any>> = [];
  for (let awal = 0; ; awal += 500) {
    const { data, error } = await supabase.from('pembelian')
      .select('id, kelompok_id, void_untuk_kelompok_id, tanggal, nomor_nota, produk_id, toko_id, supplier, jumlah, satuan, jumlah_kemasan, jenis_kemasan, isi_per_kemasan, satuan_isi, harga_per_kemasan, harga_per_satuan_dasar, subtotal_barang, ongkir, total, sumber_dana, metode, akun_id, bukti_ref, produk:produk_id(nama,merek), toko:toko_id(nama)')
      .eq('siklus_id', siklusId).order('tanggal', { ascending: false }).order('created_at', { ascending: false }).order('id').range(awal, awal + 499);
    if (error) throw error;
    semua.push(...(data ?? []));
    if ((data?.length ?? 0) < 500) break;
  }
  const voidIds = new Set(semua.map((r) => r.void_untuk_kelompok_id).filter(Boolean));
  const cocok = (nilai: string, cari: string) => nilai.toLowerCase().includes(cari.trim().toLowerCase());
  const terpilih = semua.filter((r) => Number(r.jumlah) > 0 && !String(r.supplier ?? '').startsWith('Koreksi stok:')
    && !voidIds.has(r.kelompok_id ?? r.id) && r.tanggal >= dari && r.tanggal <= sampai
    && cocok(r.toko?.nama ?? r.supplier ?? '', filter.toko) && cocok(r.produk?.nama ?? '', filter.produk)
    && cocok(r.produk?.merek ?? '', filter.merek) && (!filter.sumber || r.sumber_dana === filter.sumber || (filter.sumber === 'kas' && r.sumber_dana === 'campuran')));
  const grup = [...new Set(terpilih.map((r) => String(r.kelompok_id ?? r.id)))];
  const admin = new Map<string, number>();
  const bayar = new Map<string, string[]>();
  const { data: akun, error: errAkun } = await supabase.from('akun_dana').select('id,nama');
  if (errAkun) throw errAkun;
  const namaAkun = new Map((akun ?? []).map((a) => [a.id, a.nama]));
  for (let i = 0; i < grup.length; i += 100) {
    const potong = grup.slice(i, i + 100);
    const [{ data: biaya, error: e1 }, { data: bagian, error: e2 }] = await Promise.all([
      supabase.from('pengeluaran').select('kegiatan,total').eq('siklus_id', siklusId).in('kegiatan', potong.map((id) => `Nota pembelian ${id}`)),
      supabase.from('pembelian_bayar').select('kelompok_id,sumber_dana,metode,akun_id,jumlah').in('kelompok_id', potong).is('deleted_at', null),
    ]);
    if (e1) throw e1;
    if (e2) throw e2;
    for (const b of biaya ?? []) {
      const id = String(b.kegiatan).replace('Nota pembelian ', '');
      admin.set(id, (admin.get(id) ?? 0) + Number(b.total));
    }
    for (const b of bagian ?? []) {
      const daftar = bayar.get(b.kelompok_id) ?? [];
      daftar.push(`${b.metode ?? b.sumber_dana} · ${namaAkun.get(b.akun_id) ?? b.sumber_dana} · Rp${Number(b.jumlah).toLocaleString('id-ID')}`);
      bayar.set(b.kelompok_id, daftar);
    }
  }
  const rows: BarisCetakPembelian[] = terpilih.map((r) => {
    const notaId = String(r.kelompok_id ?? r.id);
    return { notaId, toko: r.toko?.nama ?? r.supplier ?? 'Tanpa toko', produkId: r.produk_id,
      produk: r.produk?.nama ?? 'Produk', merek: r.produk?.merek ?? '', tanggal: r.tanggal, nomor: r.nomor_nota,
      jumlah: Number(r.jumlah), satuan: r.satuan, kemasan: r.jumlah_kemasan == null ? null : Number(r.jumlah_kemasan),
      jenisKemasan: r.jenis_kemasan, isi: r.isi_per_kemasan == null ? null : Number(r.isi_per_kemasan),
      satuanIsi: r.satuan_isi, hargaKemasan: r.harga_per_kemasan == null ? null : Number(r.harga_per_kemasan),
      hargaDasar: r.harga_per_satuan_dasar == null ? null : Number(r.harga_per_satuan_dasar),
      subtotal: r.subtotal_barang == null ? subtotalPembelianLama(Number(r.total), Number(r.ongkir)) : Number(r.subtotal_barang),
      ongkir: Number(r.ongkir), adminNota: admin.get(notaId) ?? 0, sumber: r.sumber_dana ?? '-',
      pembayaran: bayar.get(notaId)?.join('; ') || `${r.metode ?? '-'} · ${namaAkun.get(r.akun_id) ?? '-'}`, bukti: r.bukti_ref };
  });
  return { rows, ringkasan: ringkasLaporanPembelian(rows) };
}
