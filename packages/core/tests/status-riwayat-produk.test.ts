import test from 'node:test';
import assert from 'node:assert/strict';
import { statusRiwayatProduk } from '../src/statusRiwayatProduk.ts';

test('status membedakan master, koreksi stok, dan harga pembelian', () => {
  assert.equal(statusRiwayatProduk([]), 'belum_dibeli');
  assert.equal(statusRiwayatProduk([{ harga: 0, koreksi: true }]), 'stok_tanpa_harga');
  assert.equal(statusRiwayatProduk([{ harga: 0, koreksi: false }]), 'harga_belum_diketahui');
  assert.equal(statusRiwayatProduk([{ harga: null, koreksi: false }, { harga: 12000, koreksi: false }]), 'ada_harga');
});
