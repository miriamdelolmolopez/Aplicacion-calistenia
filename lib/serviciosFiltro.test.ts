import assert from "node:assert/strict";
import test from "node:test";
import { leerFiltroServicios, textoFiltroServicios } from "./serviciosFiltro.ts";

const OFRECE = ["grupal", "individual", "online"] as const;

test("sin parámetro no hay filtro", () => {
  assert.equal(leerFiltroServicios(undefined, [...OFRECE]), null);
});

test("«ninguno» deja la lista vacía", () => {
  assert.deepEqual(leerFiltroServicios("ninguno", [...OFRECE]), []);
});

test("un servicio que no ofrece se ignora", () => {
  assert.deepEqual(leerFiltroServicios("online,grupal", ["grupal"]), null);
  assert.deepEqual(leerFiltroServicios("online,grupal", ["grupal", "individual"]), ["grupal"]);
});

test("si están marcados todos los que ofrece, no hay filtro", () => {
  assert.equal(leerFiltroServicios("grupal,individual,online", [...OFRECE]), null);
});

test("valores raros no rompen nada", () => {
  assert.equal(leerFiltroServicios("zzz,;", [...OFRECE]), null);
  assert.deepEqual(leerFiltroServicios("online,online", [...OFRECE]), ["online"]);
});

test("el texto para los enlaces", () => {
  assert.equal(textoFiltroServicios(null), "");
  assert.equal(textoFiltroServicios([]), "&servicios=ninguno");
  assert.equal(textoFiltroServicios(["grupal", "online"]), "&servicios=grupal,online");
});
