import test from 'node:test';
import assert from 'node:assert/strict';
import { punyaTokoPembelian } from '../src/tokoPembelian.ts';

test('pembelian memerlukan toko terdaftar atau nama toko baru', () => {
  assert.equal(punyaTokoPembelian({ tokoId: null, tokoBaruNama: '  ' }), false);
  assert.equal(punyaTokoPembelian({ tokoId: 'id-toko', tokoBaruNama: '' }), true);
  assert.equal(punyaTokoPembelian({ tokoId: null, tokoBaruNama: 'Toko online' }), true);
});
