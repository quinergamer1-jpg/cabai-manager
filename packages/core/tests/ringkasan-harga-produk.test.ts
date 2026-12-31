import test from 'node:test';
import assert from 'node:assert/strict';
import { ringkasHargaKemasan } from '../src/ringkasanHargaKemasan.ts';

test('harga kemasan dibandingkan hanya untuk isi dan satuan yang sama', () => {
  const hasil = ringkasHargaKemasan([
    { harga: 12000, isi: 500, satuan: 'ml', jenis: 'botol' },
    { harga: 10000, isi: 500, satuan: 'ml', jenis: 'botol' },
    { harga: 18000, isi: 1000, satuan: 'ml', jenis: 'botol' },
    { harga: 0, isi: 500, satuan: 'ml', jenis: 'botol' },
  ]);
  assert.deepEqual(hasil[0], { isi: 500, satuan: 'ml', jenis: 'botol', terakhir: 12000, termurah: 10000, rataRata: 11000, jumlah: 2 });
  assert.equal(hasil.length, 2);
});
