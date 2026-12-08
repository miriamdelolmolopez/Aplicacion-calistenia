// Pruebas de la liquidación de entrenadores. Se ejecutan con: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { calcularSesiones, pagoEntrenador, resumenPorCoach, valorClaseBono, type InfoBono, type InfoPago } from "./liquidacionCalculo.ts";

const bono = (id: string, clasesTotal: number, nombre: string, pagoId: string | null = null): InfoBono => ({ id, clasesTotal, pagoId, nombre, ivaPorcentaje: 21 });
const pago = (id: string, bonoId: string | null, euros: number, unidades = 1, estado = "pagado"): InfoPago => ({ id, bonoId, importeCentimos: Math.round(euros * 100), unidades, estado });

test("valor de una clase: precio sin IVA entre las clases del bono", () => {
  const p4 = pago("p4", "b4", 55);
  const p8 = pago("p8", "b8", 80);
  const p10 = pago("p10", "b10", 135);
  const mapa = new Map([p4, p8, p10].map((x) => [x.id, x]));
  assert.equal(Math.round(valorClaseBono(bono("b4", 4, "4"), [p4], mapa)), 1136);
  assert.equal(Math.round(valorClaseBono(bono("b8", 8, "8"), [p8], mapa)), 826);
  assert.equal(Math.round(valorClaseBono(bono("b10", 10, "10"), [p10], mapa)), 1116);
});

test("un bono sin pago (gratuito) vale 0", () => {
  assert.equal(valorClaseBono(bono("x", 4, "gratis"), [], new Map()), 0);
});

test("un pago anulado no cuenta", () => {
  const p = pago("p", "b", 55, 1, "anulado");
  assert.equal(valorClaseBono(bono("b", 4, "4"), [p], new Map([[p.id, p]])), 0);
});

test("varias unidades en un solo pago: cada bono vale su parte", () => {
  const p = pago("p", "b1", 110, 2);
  assert.equal(Math.round(valorClaseBono(bono("b2", 4, "4", "p"), [], new Map([[p.id, p]]))), 1136);
});

test("ejemplo de liquidación: Laura da 2 clases y una persona no viene", () => {
  const p4 = pago("p4", "b4", 55);
  const p8 = pago("p8", "b8", 80);
  const sesiones = calcularSesiones({
    sesiones: [
      { id: "s1", empiezaEn: "2026-11-02T18:00:00Z", tipo: "Calistenia", coachId: "laura", plazas: 10, cancelada: false },
      { id: "s2", empiezaEn: "2026-11-04T18:00:00Z", tipo: "Calistenia", coachId: "laura", plazas: 10, cancelada: false },
      { id: "s3", empiezaEn: "2026-12-30T18:00:00Z", tipo: "Calistenia", coachId: "laura", plazas: 10, cancelada: false },
    ],
    reservas: [
      { reservaId: "r1", sesionId: "s1", userId: "a", bonoId: "b4", asistencia: "asistio", esPrueba: false, creditos: 1 },
      { reservaId: "r2", sesionId: "s1", userId: "b", bonoId: "b8", asistencia: null, esPrueba: false, creditos: 1 },
      { reservaId: "r3", sesionId: "s2", userId: "c", bonoId: "b8", asistencia: "no_asistio", esPrueba: false, creditos: 1 },
      { reservaId: "r4", sesionId: "s2", userId: "d", bonoId: null, asistencia: "asistio", esPrueba: true, creditos: 1 },
    ],
    bonos: new Map([bono("b4", 4, "4 clases"), bono("b8", 8, "8 clases")].map((b) => [b.id, b])),
    pagos: [p4, p8],
    nombres: new Map([["a", "Ana"], ["b", "Berta"], ["c", "Carla"], ["d", "Dani"]]),
    ahora: new Date("2026-12-01T00:00:00Z"),
  });
  const r = resumenPorCoach(sesiones, () => "Laura", new Set(["d"]));
  assert.equal(r.length, 1);
  assert.equal(r[0].clases, 2);
  assert.equal(r[0].previstas, 1);
  assert.equal(r[0].asistencias, 3); // Ana, Berta y Dani; Carla no vino
  assert.equal(r[0].noVinieron, 1);
  assert.equal(r[0].pruebas, 1);
  assert.equal(r[0].convertidas, 1);
  assert.equal(Math.round(r[0].ingresosCentimos), 1963); // 11,36 € + 8,26 € = 19,63 € (con decimales: 1136,36 + 826,45)
});

test("pago al entrenador: porcentaje, material y clases de prueba", () => {
  const p = pagoEntrenador({ ingresosCentimos: 20160, porcentaje: 50, materialCentimos: 1000, pruebas: 2, porPruebaCentimos: 500 });
  assert.equal(p.netoCentimos, 19160);
  assert.equal(p.porcentajeCentimos, 9580);
  assert.equal(p.pruebasCentimos, 1000);
  assert.equal(p.totalCentimos, 10580);
});

test("el pago nunca es negativo ni pasa del 100 %", () => {
  assert.equal(pagoEntrenador({ ingresosCentimos: 500, porcentaje: 50, materialCentimos: 9999, pruebas: 0, porPruebaCentimos: 0 }).totalCentimos, 0);
  assert.equal(pagoEntrenador({ ingresosCentimos: 1000, porcentaje: 300, materialCentimos: 0, pruebas: 0, porPruebaCentimos: 0 }).porcentajeCentimos, 1000);
});
