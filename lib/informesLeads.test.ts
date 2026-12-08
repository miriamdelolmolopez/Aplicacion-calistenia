import assert from "node:assert/strict";
import test from "node:test";
import { calcularConversion, leadEncaja, type DatosLeads, type LeadL } from "./informesLeads.ts";

const ESTADOS = [
  { id: "e1", nombre: "Nuevo lead", orden: 0, es_ganado: false },
  { id: "e2", nombre: "Contactado", orden: 1, es_ganado: false },
  { id: "e3", nombre: "Oferta enviada", orden: 2, es_ganado: false },
  { id: "e4", nombre: "Ganado", orden: 3, es_ganado: true },
  { id: "e5", nombre: "En espera", orden: 4, es_ganado: false },
  { id: "e6", nombre: "Perdido", orden: 5, es_ganado: false },
];
const lead = (id: string, estado: string, dia: string, extra: Partial<LeadL> = {}): LeadL => ({
  id,
  nombre: `Lead ${id}`,
  apellidos: "",
  estado_id: estado,
  tipo: "presencial",
  tipo_id: null,
  destino: "Landing A",
  manual: false,
  etiqueta_ids: [],
  cliente_id: null,
  llegada_en: `${dia}T10:00:00Z`,
  actualizado_en: `${dia}T10:00:00Z`,
  ...extra,
});
const RANGO = { desde: "2026-11-01", hasta: "2026-11-30" };
const AHORA = Date.parse("2026-11-30T12:00:00Z");

function datos(leads: LeadL[]): DatosLeads {
  return { estados: ESTADOS, leads, tipos: [], etiquetas: [{ id: "t1", nombre: "web" }], clientesCreados: { c1: "2026-11-10T10:00:00Z" } };
}

test("cuenta leads, ganados y tasa solo del periodo", () => {
  const r = calcularConversion(
    datos([lead("1", "e1", "2026-11-02"), lead("2", "e4", "2026-11-03", { cliente_id: "c1" }), lead("3", "e6", "2026-11-05"), lead("4", "e4", "2026-09-01")]),
    RANGO,
    "2026-11-30",
    null,
    AHORA,
  );
  assert.equal(r.leads, 3);
  assert.equal(r.ganados, 1);
  assert.equal(r.tasa, 33);
});

test("el camino no cuenta perdidos ni en espera más allá del primer paso", () => {
  const r = calcularConversion(
    datos([lead("1", "e1", "2026-11-02"), lead("2", "e2", "2026-11-02"), lead("3", "e3", "2026-11-02"), lead("4", "e4", "2026-11-02"), lead("5", "e6", "2026-11-02"), lead("6", "e5", "2026-11-02")]),
    RANGO,
    "2026-11-30",
    null,
    AHORA,
  );
  assert.deepEqual(
    r.pasos.map((p) => [p.nombre, p.n]),
    [["Nuevo lead", 6], ["Contactado", 3], ["Oferta enviada", 2], ["Ganado", 1]],
  );
});

test("tiempo hasta ser cliente y por formulario / a mano", () => {
  const r = calcularConversion(datos([lead("1", "e4", "2026-11-03", { cliente_id: "c1", manual: true }), lead("2", "e1", "2026-11-04")]), RANGO, "2026-11-30", null, AHORA);
  assert.equal(r.tiempoMedio, 7);
  assert.equal(r.aMano, 1);
  assert.equal(r.porFormulario, 1);
});

test("leads parados, ofertas sin respuesta y pérdidas", () => {
  const r = calcularConversion(
    datos([lead("1", "e2", "2026-11-01"), lead("2", "e3", "2026-11-20"), lead("3", "e6", "2026-11-10"), lead("4", "e1", "2026-11-29")]),
    RANGO,
    "2026-11-30",
    null,
    AHORA,
  );
  assert.deepEqual(r.parados.map((x) => x.id), ["1", "2"]);
  assert.deepEqual(r.ofertas.map((x) => x.id), ["2"]);
  assert.deepEqual(r.perdidos.map((x) => x.id), ["3"]);
});

test("el filtro por servicio mira el tipo del lead", () => {
  assert.equal(leadEncaja("online", ["online"]), true);
  assert.equal(leadEncaja("online", ["grupal"]), false);
  assert.equal(leadEncaja("presencial", ["individual"]), true);
  assert.equal(leadEncaja("hibrido", ["grupal"]), true);
  assert.equal(leadEncaja(null, ["online"]), false);
  assert.equal(leadEncaja(null, null), true);
  const r = calcularConversion(datos([lead("1", "e1", "2026-11-02", { tipo: "online" }), lead("2", "e1", "2026-11-02", { tipo: "presencial" })]), RANGO, "2026-11-30", ["online"], AHORA);
  assert.equal(r.leads, 1);
});

test("sin estados no hay informe", () => {
  const r = calcularConversion({ estados: [], leads: [], tipos: [], etiquetas: [], clientesCreados: {} }, RANGO, "2026-11-30", null, AHORA);
  assert.equal(r.hayEstados, false);
});

test("series mes a mes con 12 meses", () => {
  const r = calcularConversion(datos([lead("1", "e4", "2026-11-03"), lead("2", "e1", "2026-10-03")]), RANGO, "2026-11-30", null, AHORA);
  assert.equal(r.meses.length, 12);
  assert.equal(r.meses[11], "2026-11");
  assert.equal(r.serieLeads[11], 1);
  assert.equal(r.serieLeads[10], 1);
  assert.equal(r.serieGanados[11], 1);
});
