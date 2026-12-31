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
