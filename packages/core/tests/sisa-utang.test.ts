import test from "node:test";
import assert from "node:assert/strict";
import { hitungSisaUtang } from "../src/sisaUtang.ts";

test("menghitung sisa utang setelah cicilan", () => {
  assert.equal(hitungSisaUtang(1000, 250), 750);
});

test("utang lunas memiliki sisa nol", () => {
  assert.equal(hitungSisaUtang(1000, 1000), 0);
});

test("kelebihan bayar tidak menghasilkan sisa negatif", () => {
  assert.equal(hitungSisaUtang(1000, 1100), 0);
});

test("menolak nominal uang pecahan, negatif, dan bukan integer aman", () => {
  assert.throws(() => hitungSisaUtang(10.5, 0), /integer rupiah/);
  assert.throws(() => hitungSisaUtang(10, -1), /integer rupiah/);
  assert.throws(() => hitungSisaUtang(Number.MAX_SAFE_INTEGER + 1, 0), /integer rupiah/);
});
