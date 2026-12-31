import test from 'node:test';
import assert from 'node:assert/strict';
import { ringkasLaporanPembelian } from '../src/laporanPembelian.ts';

test('rekap menggabungkan toko dan produk tanpa mencampur kemasan', () => {
  const r = ringkasLaporanPembelian([
    { notaId: '1', toko: 'A', produkId: 'p', produk: 'M21', merek: 'X', subtotal: 12000, ongkir: 1000 },
    { notaId: '2', toko: 'B', produkId: 'p', produk: 'M21', merek: 'X', subtotal: 18000, ongkir: 2000 },
  ]);
  assert.equal(r.totalBarang, 30000);
  assert.equal(r.ongkir, 3000);
  assert.equal(r.total, 33000);
  assert.equal(r.perToko.length, 2);
  assert.equal(r.perProduk.length, 1);
});
