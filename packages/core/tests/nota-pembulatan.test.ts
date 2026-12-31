import test from 'node:test';
import assert from 'node:assert/strict';
import { hitungNotaPembelianProporsional } from '../src/operasional.ts';

test('subtotal kemasan tetap tepat saat harga per satuan dasar perlu dibulatkan', () => {
  const nota = hitungNotaPembelianProporsional([
    { jumlahKemasan: 1, isiPerKemasan: 5000, hargaPerKemasan: 12000 },
  ], 3000);
  assert.equal(nota.items[0].subtotal, 12000);
  assert.equal(nota.items[0].total, 15000);
  assert.equal(nota.grandTotal, 15000);
});

test('ongkir tetap tercatat pada barang gratis', () => {
  const nota = hitungNotaPembelianProporsional([
    { jumlahKemasan: 1, isiPerKemasan: 1, hargaPerKemasan: 0 },
  ], 15000);
  assert.equal(nota.items[0].ongkirProporsional, 15000);
  assert.equal(nota.items[0].total, nota.grandTotal);
});

test('pembagian ongkir tidak negatif dan jumlahnya tepat', () => {
  const nota = hitungNotaPembelianProporsional(Array.from({ length: 5 }, () => ({
    jumlahKemasan: 1, isiPerKemasan: 1, hargaPerKemasan: 1,
  })), 3);
  assert.ok(nota.items.every((i) => i.ongkirProporsional >= 0));
  assert.equal(nota.items.reduce((sum, i) => sum + i.total, 0), nota.grandTotal);
});
