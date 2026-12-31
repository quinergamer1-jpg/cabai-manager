import test from "node:test";
import assert from "node:assert/strict";
import { hitungUpahAktivitas } from "../src/upahAktivitas.ts";

test("upah dihitung per pekerja dengan pilihan nominal manual", () => {
  assert.equal(hitungUpahAktivitas(0.5, 55000), 27500);
  assert.equal(hitungUpahAktivitas(1, 55000, 40000), 40000);
  assert.throws(() => hitungUpahAktivitas(0, 55000));
});
