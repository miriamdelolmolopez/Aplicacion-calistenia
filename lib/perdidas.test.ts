// Pruebas de cuándo cuenta una persona como perdida. Se ejecutan con: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { eventosPerdida, type BonoPerdida } from "./perdidas.ts";

const dia = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 86_400_000).toISOString();
const bono = (estado: string, inicio: number, caduca: number | null): BonoPerdida => ({ estado, activo_desde: dia(inicio), caduca_en: caduca === null ? null : dia(caduca), creado_en: dia(inicio) });
const ahora = (n: number) => new Date(dia(n)).getTime();

test("no es perdida hasta que pasan 7 días desde que termina el bono", () => {
  const b = [bono("caducado", 0, 30)];
  assert.equal(eventosPerdida(b, ahora(36)).length, 0);
  assert.equal(eventosPerdida(b, ahora(38)).length, 1);
});

test("si contrata otro bono dentro de los 7 días, no es perdida", () => {
  const b = [bono("caducado", 0, 30), bono("activo", 35, 65)];
  assert.equal(eventosPerdida(b, ahora(100)).length, 0);
});

test("si vuelve pasados los 7 días, esa vez sí cuenta como perdida", () => {
  const b = [bono("caducado", 0, 30), bono("activo", 50, 80)];
  const e = eventosPerdida(b, ahora(100));
  assert.equal(e.length, 1);
  assert.equal(e[0].limite, ahora(37));
});

test("un bono en cola contratado antes de terminar el otro sirve de relevo", () => {
  const b = [bono("caducado", 0, 30), { estado: "en_cola", activo_desde: null, caduca_en: null, creado_en: dia(20) }];
  assert.equal(eventosPerdida(b, ahora(100)).length, 0);
});

test("un bono agotado que sigue dentro de sus fechas todavía no ha terminado", () => {
  const b = [bono("agotado", 0, 90)];
  assert.equal(eventosPerdida(b, ahora(60)).length, 0);
  assert.equal(eventosPerdida(b, ahora(100)).length, 1);
});
