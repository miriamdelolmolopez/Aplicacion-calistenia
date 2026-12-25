import { test } from "node:test";
import assert from "node:assert/strict";
import { estadoDe } from "./acceso.ts";

const ahora = new Date("2026-12-25T12:00:00Z");
const hoy = "2026-12-25";
const tarifa = (caduca_en: string, estado = "activo", servicio = "grupal") => [{ id: "a", servicio, estado, caduca_en }];
const plazo = (vence_en: string) => [{ bono_id: "a", vence_en }];

test("en vigor, aunque haya gastado todas las reservas", () => assert.equal(estadoDe(false, tarifa("2027-01-10T00:00:00Z", "agotado"), [], ahora, hoy), "vigente"));
test("caducada hace poco: 7 días de margen", () => assert.equal(estadoDe(false, tarifa("2026-12-20T00:00:00Z", "caducado"), [], ahora, hoy), "caducado"));
test("caducada hace más de 7 días: no sale", () => assert.equal(estadoDe(false, tarifa("2026-12-10T00:00:00Z", "caducado"), [], ahora, hoy), "no"));
test("plazo que aún no vence: todo normal", () => assert.equal(estadoDe(false, tarifa("2027-01-10T00:00:00Z"), plazo("2027-01-01"), ahora, hoy), "vigente"));
test("plazo retrasado dentro del margen", () => assert.equal(estadoDe(false, tarifa("2027-01-10T00:00:00Z"), plazo("2026-12-18"), ahora, hoy), "retraso"));
test("plazo retrasado pasado el margen", () => assert.equal(estadoDe(false, tarifa("2027-01-10T00:00:00Z"), plazo("2026-12-17"), ahora, hoy), "bloqueado"));
test("el plan online va aparte de las reservas", () => assert.equal(estadoDe(true, tarifa("2027-01-10T00:00:00Z"), [], ahora, hoy), "no"));
