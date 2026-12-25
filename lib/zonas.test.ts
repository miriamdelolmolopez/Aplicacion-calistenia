import { test } from "node:test";
import assert from "node:assert/strict";
import { paisDeZona, zonaPara } from "../app/datos/zonas.ts";

test("cada país tiene su zona por defecto", () => assert.equal(zonaPara("MX", [], "Europe/Madrid"), "America/Mexico_City"));
test("la ciudad manda sobre la del móvil", () => assert.equal(zonaPara("ES", ["Telde", "Las Palmas"], "Europe/Madrid"), "Atlantic/Canary"));
test("ciudad con acentos o nombre de la zona", () => assert.equal(zonaPara("US", ["Los Ángeles"], "America/New_York"), "America/Los_Angeles"));
test("ciudad desconocida: la del móvil si es de ese país", () => assert.equal(zonaPara("ES", ["Fuengirola"], "Atlantic/Canary"), "Atlantic/Canary"));
test("país según la zona del móvil", () => assert.equal(paisDeZona("Europe/London"), "GB"));
test("provincia de la península: hora de Madrid", () => assert.equal(zonaPara("ES", ["Fuengirola", "Málaga"], "Atlantic/Canary"), "Europe/Madrid"));
