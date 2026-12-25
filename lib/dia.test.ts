import { test } from "node:test";
import assert from "node:assert/strict";
import { clave, euro, hora, lunes, mas } from "./dia.ts";

test("los días se cuentan en hora de Madrid", () => {
  assert.equal(clave("2026-01-05T23:30:00Z"), "2026-01-06");
  assert.equal(hora("2026-07-06T16:00:00Z"), "18:00");
});
test("la semana empieza en lunes y sumar días cruza de mes", () => {
  assert.equal(lunes("2026-12-20"), "2026-12-14");
  assert.equal(lunes("2026-12-14"), "2026-12-14");
  assert.equal(mas("2026-12-31", 1), "2027-01-01");
});
test("los precios se escriben en euros", () => {
  assert.match(euro(5500), /55/);
});
