import assert from "node:assert/strict";
import test from "node:test";
import { calcularRetencion, type BonoR, type DatosRet, type ReservaR } from "./informesRetencion.ts";

const AHORA = Date.parse("2026-11-30T12:00:00Z");
const RANGO = { desde: "2026-11-01", hasta: "2026-11-30" };
const perfil = (id: string, nombre: string) => ({ id, nombre, apellidos: null, email: null, rol: "alumno", creado_en: "2026-01-01T00:00:00Z" });
const bono = (user_id: string, extra: Partial<BonoR> = {}): BonoR => ({
  user_id,
  servicio: "grupal",
  estado: "activo",
  activo_desde: "2026-10-01T00:00:00Z",
  caduca_en: "2026-12-30T00:00:00Z",
  creado_en: "2026-10-01T00:00:00Z",
  nombre: "Bono 8",
  ...extra,
});
const reserva = (user_id: string, dia: string, estado = "reservada", asistencia: string | null = "asistio"): ReservaR => ({ user_id, estado, asistencia, es_prueba: false, empieza_en: `${dia}T18:30:00Z`, tipo: "Calistenia" });
const datos = (extra: Partial<DatosRet>): DatosRet => ({ perfiles: [perfil("a", "Ana"), perfil("b", "Beto")], bonos: [], reservas: [], sesiones: [], entrenos: [], ...extra });

test("reservas del periodo y asistencia", () => {
  const r = calcularRetencion(
    datos({ reservas: [reserva("a", "2026-11-03"), reserva("a", "2026-11-05"), reserva("b", "2026-11-04", "reservada", "no_asistio"), reserva("b", "2026-11-06", "cancelada", null), reserva("b", "2026-11-07", "cancelada_tarde", null), reserva("a", "2026-11-08", "reservada", null), reserva("a", "2026-10-03")] }),
    RANGO,
    "2026-11-30",
    null,
    AHORA,
  );
  assert.deepEqual(r.reservas, { asistieron: 2, aTiempo: 1, tarde: 1, noVinieron: 1, total: 5 });
  assert.equal(r.asistencia.pct, 67);
  assert.equal(r.asistencia.sinMarcar, 1);
  assert.equal(r.ausencias.total, 1);
});

test("en riesgo: lleva días sin venir o el bono acaba pronto sin relevo", () => {
  const r = calcularRetencion(
    datos({
      bonos: [bono("a"), bono("b", { caduca_en: "2026-12-03T00:00:00Z" })],
      reservas: [reserva("a", "2026-11-01"), reserva("b", "2026-11-28")],
    }),
    RANGO,
    "2026-11-30",
    null,
    AHORA,
  );
  assert.deepEqual(r.riesgo.map((x) => x.id), ["a", "b"]);
  assert.deepEqual(r.seAcaban.map((x) => x.id), ["b"]);
});

test("un bono en cola cuenta como relevo", () => {
  const r = calcularRetencion(datos({ bonos: [bono("b", { caduca_en: "2026-12-03T00:00:00Z" }), bono("b", { estado: "en_cola", activo_desde: null, caduca_en: null })], reservas: [reserva("b", "2026-11-28")] }), RANGO, "2026-11-30", null, AHORA);
  assert.equal(r.seAcaban.length, 0);
});

test("renovaciones: el bono que termina y tiene relevo antes de 7 días", () => {
  const r = calcularRetencion(
    datos({
      bonos: [
        bono("a", { estado: "caducado", caduca_en: "2026-11-10T00:00:00Z" }),
        bono("a", { activo_desde: "2026-11-12T00:00:00Z", caduca_en: "2026-12-12T00:00:00Z" }),
        bono("b", { estado: "caducado", caduca_en: "2026-11-10T00:00:00Z" }),
      ],
    }),
    RANGO,
    "2026-11-30",
    null,
    AHORA,
  );
  assert.deepEqual(r.renovaciones, { terminados: 2, renovados: 1, pct: 50 });
});

test("retención: quien tenía bono al empezar y sigue", () => {
  const r = calcularRetencion(datos({ bonos: [bono("a", { activo_desde: "2026-10-15T00:00:00Z" }), bono("b", { activo_desde: "2026-10-01T00:00:00Z", caduca_en: "2026-11-10T00:00:00Z", estado: "caducado" })] }), RANGO, "2026-11-30", null, AHORA);
  assert.deepEqual(r.retencion, { base: 2, siguen: 1 });
});

test("con filtro solo online no hay datos de clases", () => {
  const r = calcularRetencion(datos({ bonos: [bono("a", { servicio: "online" })], reservas: [reserva("a", "2026-11-03")] }), RANGO, "2026-11-30", ["online"], AHORA);
  assert.equal(r.conClases, false);
  assert.equal(r.reservas.total, 0);
  assert.equal(r.conOnline, true);
});

test("entrenos online: por día de la semana y quién no entrena", () => {
  const r = calcularRetencion(
    datos({ bonos: [bono("a", { servicio: "online" }), bono("b", { servicio: "online" })], entrenos: [{ user_id: "a", terminado_en: "2026-11-02T10:00:00Z" }, { user_id: "a", terminado_en: "2026-11-09T10:00:00Z" }] }),
    RANGO,
    "2026-11-30",
    null,
    AHORA,
  );
  assert.equal(r.online.entrenos, 2);
  assert.equal(r.online.diasQueEntrenan[0].valor, 2);
  assert.deepEqual(r.online.sinEntrenar.map((x) => x.id), ["b", "a"]);
});

test("cohortes de 8 meses y permanencia", () => {
  const r = calcularRetencion(datos({ bonos: [bono("a", { activo_desde: "2026-05-05T00:00:00Z", caduca_en: "2027-05-05T00:00:00Z" })] }), RANGO, "2026-11-30", null, AHORA);
  assert.equal(r.cohortes.length, 8);
  const mayo = r.cohortes.find((c) => c.mes === "2026-05");
  assert.equal(mayo?.personas, 1);
  assert.equal(mayo?.celdas[6], 100);
  assert.equal(r.permanencia[2].valor, 1);
});
