import { porVenir } from "@/lib/porVenir";
import "server-only";
import { admin } from "@/lib/yo";
import { listaClientes } from "@/lib/clientes";
import { instanteMadrid } from "@/lib/fechas";
import { clave, hoy, mas } from "@/lib/dia";
import { paisDeTelefono, servicioDeSesion, servicioDeTarifa } from "./servicios";
import { RANGOS } from "./rangos";

export const TABS: [string, string][] = [["resumen", "Resumen"], ["clientes", "Clientes"], ["ingresos", "Ingresos"], ["reservas", "Reservas"], ["entreno", "Entrenamientos"]];
const DIA = 864e5;

function periodo(r: string, d: string, h: string): [string, string] {
  const t = hoy();
  const [a, m] = t.split("-").map(Number);
  const dia = (y: number, mes: number, n: number) => new Date(Date.UTC(y, mes, n)).toISOString().slice(0, 10);
  switch (r) {
    case "7d": return [mas(t, -6), t];
    case "30d": return [mas(t, -29), t];
    case "mes_ant": return [dia(a, m - 2, 1), dia(a, m - 1, 0)];
    case "3m": return [mas(t, -89), t];
    case "anio": return [`${a}-01-01`, `${a}-12-31`];
    case "anio_ant": return [`${a - 1}-01-01`, `${a - 1}-12-31`];
    case "custom": return /^\d{4}-\d{2}-\d{2}$/.test(d) && /^\d{4}-\d{2}-\d{2}$/.test(h) && h >= d ? [d, h] : [dia(a, m - 1, 1), dia(a, m, 0)];
    default: return [dia(a, m - 1, 1), dia(a, m, 0)];
  }
}

type TB = { nombre: string; servicio: string | null } | null;
type Bono = { id: string; user_id: string; estado: string; clases_restantes: number; activo_desde: string; caduca_en: string | null; tipos_bono: TB };
type Sesion = { id: string; empieza_en: string; plazas: number; estado: string; modalidad: string | null; motivo_cancelacion: string | null; tipos_clase: { nombre: string; servicio: string | null; servicio_tipo: string | null } | null; reservas: { user_id: string; estado: string; asistencia: string | null; es_prueba: boolean; creado_en: string }[]; lista_espera: { id: string; user_id: string }[] };

export async function cargar(sp: Record<string, string | string[] | undefined>) {
  const { db } = await admin("Informes");
  const uno = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const tab = TABS.some(([k]) => k === uno("t")) ? uno("t") : "resumen";
  const r = RANGOS.some(([k]) => k === uno("r")) ? uno("r") : "mes";
  const serv = uno("s");
  const [desde, hasta] = periodo(r, uno("d"), uno("h"));
  const ini = instanteMadrid(desde, "00:00")!.toISOString();
  const fin = instanteMadrid(mas(hasta, 1), "00:00")!.toISOString();
  const iniPrev = new Date(Date.parse(ini) - (Date.parse(fin) - Date.parse(ini))).toISOString();
  const ahora = new Date().toISOString();
  const tope = fin < ahora ? fin : ahora;
  const dias = (iso: string) => Math.floor((Date.parse(ahora) - Date.parse(iso)) / DIA);
  const hace = (n: number) => new Date(Date.parse(ahora) - n * DIA).toISOString();

  const [clientes, { data: entradasEsp }, { data: facturasRaw }, { data: perfiles }, { data: pagosAll }, { data: sesionesRaw }, { data: bonosRaw }, { data: entrenosRaw }, { data: asist }] = await Promise.all([
    listaClientes(),
    db.from("espera_entradas").select("sesion_id, user_id").gte("entro_en", iniPrev),
    db.from("facturas").select("pago_id, tipo, serie, anio, numero"),
    db.from("profiles").select("id, sexo, fecha_nacimiento, pais"),
    db.from("pagos").select("id, user_id, persona_nombre, importe_centimos, metodo, estado, creado_en, pagado_en, bono_id, descuento_id, descuento_centimos, descuentos(nombre), bonos(tipos_bono(nombre, servicio))").gte("creado_en", new Date(Date.parse(iniPrev) - 400 * DIA).toISOString()).order("creado_en", { ascending: false }),
    db.from("sesiones_clase").select("id, empieza_en, plazas, estado, modalidad, motivo_cancelacion, tipos_clase(nombre, servicio, servicio_tipo), reservas(user_id, estado, asistencia, es_prueba, creado_en), lista_espera(id, user_id)").in("estado", ["programada", "cancelada"]).gte("empieza_en", iniPrev).lt("empieza_en", new Date(Date.parse(ahora) + 30 * DIA).toISOString()).order("empieza_en", { ascending: false }),
    db.from("bonos").select("id, user_id, estado, clases_restantes, activo_desde, caduca_en, tipos_bono(nombre, servicio)").neq("estado", "anulado").not("activo_desde", "is", null),
    db.from("entrenos").select("id, user_id, nombre_rutina, nombre_sesion, estado, terminado_en, duracion_seg, resumen, creado_en").gte("creado_en", iniPrev).order("creado_en", { ascending: false }),
    db.from("reservas").select("user_id, asistencia, sesiones_clase!inner(empieza_en)").eq("estado", "reservada").gte("sesiones_clase.empieza_en", hace(150)).lte("sesiones_clase.empieza_en", ahora),
  ]);

  const nombre = new Map(clientes.map((c) => [c.id, c.nombreCompleto]));
  const cli = new Map(clientes.map((c) => [c.id, c]));
  const perf = new Map((perfiles ?? []).map((p) => [p.id, p]));
  const ficha = (id: string) => `/admin/clientes/${id}`;
  const ok = (k: string) => !serv || k === serv;

  // ── Pagos ──
  type P = { id: string; user_id: string | null; persona_nombre: string | null; importe_centimos: number; metodo: string; estado: string; creado_en: string; pagado_en: string | null; descuento_id: string | null; descuento_centimos: number | null; descuentos: { nombre: string } | null; bonos: { tipos_bono: TB } | null };
  const pagos = ((pagosAll ?? []) as unknown as P[]).filter((p) => ok(servicioDeTarifa(p.bonos?.tipos_bono?.servicio)));
  const enRango = (iso: string | null, a: string, b: string) => !!iso && iso >= a && iso < b;
  const cobros = pagos.filter((p) => p.estado === "pagado" && enRango(p.pagado_en, ini, fin));
  const cobrosPrev = pagos.filter((p) => p.estado === "pagado" && enRango(p.pagado_en, iniPrev, ini));
  const devueltos = pagos.filter((p) => p.estado === "anulado" && enRango(p.pagado_en, ini, fin));
  const devueltosPrev = pagos.filter((p) => p.estado === "anulado" && enRango(p.pagado_en, iniPrev, ini));
  const suma = (l: { importe_centimos: number }[]) => l.reduce((x, p) => x + p.importe_centimos, 0);
  const bruto = suma(cobros);
  const devol = suma(devueltos);
  const neto = bruto - devol;
  const netoPrev = suma(cobrosPrev) - suma(devueltosPrev);
  const pendientes = pagos.filter((p) => p.estado === "pendiente");
  const movimientos = pagos.filter((p) => (p.estado === "pendiente" ? enRango(p.creado_en, ini, fin) : enRango(p.pagado_en, ini, fin)))
    .sort((a, b) => (b.pagado_en ?? b.creado_en).localeCompare(a.pagado_en ?? a.creado_en));
  const facturas = new Map<string, { original?: string; rectificativa?: string }>();
  for (const f of (facturasRaw ?? []) as { pago_id: string; tipo: string; serie: string; anio: number; numero: number }[]) {
    const e = facturas.get(f.pago_id) ?? {};
    e[f.tipo === "rectificativa" ? "rectificativa" : "original"] = `${f.serie}-${f.anio}-${String(f.numero).padStart(3, "0")}`;
    facturas.set(f.pago_id, e);
  }
  const conDescuento = cobros.filter((p) => p.descuento_id && (p.descuento_centimos ?? 0) > 0);
  const descuentoTotal = conDescuento.reduce((x, p) => x + (p.descuento_centimos ?? 0), 0);
  const porDescuento = new Map<string, number>();
  for (const p of conDescuento) { const k = p.descuentos?.nombre ?? "Descuento"; porDescuento.set(k, (porDescuento.get(k) ?? 0) + (p.descuento_centimos ?? 0)); }
  const tarifaDe = (p: P) => p.bonos?.tipos_bono?.nombre ?? "Sin tarifa";
  const servicioDeP = (p: P) => servicioDeTarifa(p.bonos?.tipos_bono?.servicio);

  // ── Bonos y clientes ──
  const bonos = ((bonosRaw ?? []) as unknown as Bono[]).filter((b) => ok(servicioDeTarifa(b.tipos_bono?.servicio)));
  const vigente = (b: Bono, a: string, z: string) => b.activo_desde < z && (!b.caduca_en || b.caduca_en >= a);
  const activosEn = (a: string, z: string) => {
    const s = new Set<string>();
    for (const b of bonos) if (vigente(b, a, z) && cli.has(b.user_id) && !cli.get(b.user_id)!.congelado && cli.get(b.user_id)!.rol !== "invitado") s.add(b.user_id);
    return s;
  };
  const activosSet = activosEn(ini, fin);
  const activosPrev = activosEn(iniPrev, ini).size;
  const activos = clientes.filter((c) => activosSet.has(c.id));
  const primera = new Map<string, string>();
  const ultimaFin = new Map<string, string>();
  for (const b of bonos) {
    if (!primera.has(b.user_id) || b.activo_desde < primera.get(b.user_id)!) primera.set(b.user_id, b.activo_desde);
    const f = b.caduca_en ?? "9999";
    if (!ultimaFin.has(b.user_id) || f > ultimaFin.get(b.user_id)!) ultimaFin.set(b.user_id, f);
  }
  const altasEn = (a: string, z: string) => clientes.filter((c) => { const p = c.rol === "invitado" ? undefined : primera.get(c.id); return !!p && p >= a && p < z; });
  const bajasEn = (a: string, z: string) => clientes.filter((c) => { const f = c.rol === "invitado" ? undefined : ultimaFin.get(c.id); return !!f && f >= a && f < z && f <= ahora && !c.congelado; });
  const altas = altasEn(ini, fin);
  const bajas = bajasEn(ini, fin);
  const altasPrev = altasEn(iniPrev, ini).length;

  // Serie de altas y bajas por día (o semana o mes si el periodo es largo)
  const largoDias = Math.max(1, Math.round((Date.parse(fin) - Date.parse(ini)) / DIA));
  const paso = largoDias <= 45 ? "dia" : largoDias <= 200 ? "semana" : "mes";
  const cubo = (iso: string) => {
    const d = clave(iso);
    if (paso === "dia") return d;
    if (paso === "semana") return mas(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));
    return d.slice(0, 7);
  };
  const etiquetaCubo = (k: string) => (paso === "mes" ? `${k.slice(5, 7)}/${k.slice(2, 4)}` : `${k.slice(8, 10)}/${k.slice(5, 7)}`);
  const claves: string[] = [];
  for (let i = 0; i < largoDias; i++) { const k = cubo(instanteMadrid(mas(desde, i), "12:00")!.toISOString()); if (!claves.includes(k)) claves.push(k); }
  const serie = claves.map((k) => ({
    k, etiqueta: etiquetaCubo(k),
    altas: altas.filter((c) => cubo(primera.get(c.id)!) === k).length,
    bajas: bajas.filter((c) => cubo(ultimaFin.get(c.id)!) === k).length,
    activos: (() => { const z = paso === "mes" ? new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 1)).toISOString().slice(0, 10) : mas(k, paso === "semana" ? 7 : 1); const t = instanteMadrid(z, "00:00")!.toISOString(); return activosEn(t, t).size; })(),
  }));

  // Tipo de cliente y por servicio
  const porTipo = [
    { t: "Alumnos/as", color: "#008300", v: activos.length },
    { t: "Congelados/as", color: "#2a78d6", v: clientes.filter((c) => c.congelado).length },
    { t: "Invitados/as", color: "#eda100", v: clientes.filter((c) => c.rol === "invitado").length },
    { t: "Exalumnos/as", color: "#e34948", v: clientes.filter((c) => !activosSet.has(c.id) && !c.congelado && c.rol !== "invitado" && primera.has(c.id)).length },
  ];
  const porServicioCli = new Map<string, Set<string>>();
  for (const b of bonos) if (vigente(b, ini, fin) && activosSet.has(b.user_id)) { const k = servicioDeTarifa(b.tipos_bono?.servicio); (porServicioCli.get(k) ?? porServicioCli.set(k, new Set()).get(k)!).add(b.user_id); }
  const porTarifaCli = new Map<string, Set<string>>();
  for (const b of bonos) if (vigente(b, ini, fin) && activosSet.has(b.user_id)) { const k = b.tipos_bono?.nombre ?? "Sin tarifa"; (porTarifaCli.get(k) ?? porTarifaCli.set(k, new Set()).get(k)!).add(b.user_id); }

  // Permanencia
  const meses = activos.map((c) => (Date.parse(ahora) - Date.parse(primera.get(c.id) ?? ahora)) / (30.44 * DIA));
  const mesesDe = new Map(activos.map((c, i) => [c.id, meses[i]]));
  const permanencia = {
    media: meses.length ? meses.reduce((x, m) => x + m, 0) / meses.length : 0,
    mas6: meses.length ? Math.round((meses.filter((m) => m >= 6).length / meses.length) * 100) : 0,
    tramos: [["Menos de 1 mes", (m: number) => m < 1], ["1 – 3 meses", (m: number) => m >= 1 && m < 3], ["3 – 6 meses", (m: number) => m >= 3 && m < 6], ["Más de 6 meses", (m: number) => m >= 6]].map(([t, f]) => ({ t: t as string, p: meses.length ? Math.round((meses.filter(f as (m: number) => boolean).length / meses.length) * 100) : 0 })),
  };

  // Renovación por servicio: de los bonos que terminaron en el periodo, ¿cuántos clientes volvieron a comprar?
  const renov = new Map<string, { fin: number; vuelven: number }>();
  for (const b of bonos) {
    if (!b.caduca_en || b.caduca_en < ini || b.caduca_en >= fin || b.caduca_en > ahora) continue;
    const k = servicioDeTarifa(b.tipos_bono?.servicio);
    const e = renov.get(k) ?? { fin: 0, vuelven: 0 };
    e.fin++;
    if (bonos.some((x) => x.user_id === b.user_id && x.id !== b.id && x.activo_desde >= b.activo_desde && x.activo_desde <= new Date(Date.parse(b.caduca_en!) + 21 * DIA).toISOString() && x.activo_desde > b.activo_desde)) e.vuelven++;
    renov.set(k, e);
  }

  // Perfil
  const edades = { "18 – 24": 0, "25 – 34": 0, "35 – 44": 0, "45 o más": 0, "Menos de 18": 0 } as Record<string, number>;
  const sexos: Record<string, number> = {};
  const paises: Record<string, number> = {};
  let nEdad = 0, nSexo = 0, nPais = 0;
  for (const c of activos) {
    const pr = perf.get(c.id);
    if (pr?.fecha_nacimiento) { const e = (Date.parse(ahora) - Date.parse(pr.fecha_nacimiento)) / (365.25 * DIA); nEdad++; edades[e < 18 ? "Menos de 18" : e < 25 ? "18 – 24" : e < 35 ? "25 – 34" : e < 45 ? "35 – 44" : "45 o más"]++; }
    if (pr?.sexo) { nSexo++; const k = pr.sexo === "mujer" ? "Mujeres" : pr.sexo === "hombre" ? "Hombres" : "Otro"; sexos[k] = (sexos[k] ?? 0) + 1; }
    // El país que dijo al darse de alta; si no lo hay, el del prefijo del móvil.
    const pa = pr?.pais ? (pr.pais === "US" ? "EE. UU." : new Intl.DisplayNames(["es"], { type: "region" }).of(pr.pais)) : paisDeTelefono(c.telefono);
    if (pa) { nPais++; paises[pa] = (paises[pa] ?? 0) + 1; }
  }
  const pct = (o: Record<string, number>, n: number) => Object.entries(o).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([t, v]) => ({ t, p: Math.round((v / n) * 100) }));
  const perfil = { edad: pct(edades, nEdad), sexo: pct(sexos, nSexo), pais: pct(paises, nPais), faltan: activos.length - Math.min(nEdad, nSexo, nPais) };

  // ── Reservas ──
  const sesiones = ((sesionesRaw ?? []) as unknown as Sesion[]).filter((s) => ok(s.tipos_clase?.servicio_tipo ?? servicioDeSesion(s.tipos_clase?.servicio, s.modalidad)));
  const delPeriodo = sesiones.filter((s) => s.empieza_en >= ini && s.empieza_en < fin);
  const dadas = delPeriodo.filter((s) => s.estado === "programada" && s.empieza_en < tope);
  const canceladasMias = delPeriodo.filter((s) => s.estado === "cancelada");
  const apuntados = (s: Sesion) => s.reservas.filter((x) => x.estado === "reservada");
  const plazas = dadas.reduce((x, s) => x + s.plazas, 0);
  const ocupadas = dadas.reduce((x, s) => x + apuntados(s).length, 0);
  const todasRes = dadas.flatMap((s) => s.reservas.map((x) => ({ ...x, s })));
  const rVen = todasRes.filter((x) => x.estado === "reservada" && x.asistencia !== "no_asistio");
  const rFalta = todasRes.filter((x) => x.estado === "reservada" && x.asistencia === "no_asistio");
  const rTarde = todasRes.filter((x) => x.estado === "cancelada_tarde");
  const rTiempo = todasRes.filter((x) => x.estado === "cancelada");
  // Mapa de ocupación: día de la semana × hora
  const celdas = new Map<string, { suma: number; n: number }>();
  const horasSet = new Set<string>();
  const hhmm = (iso: string) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  const dow = (iso: string) => (new Date(clave(iso) + "T12:00:00Z").getUTCDay() + 6) % 7;
  for (const s of dadas) { const h = hhmm(s.empieza_en); horasSet.add(h); const k = `${dow(s.empieza_en)} ${h}`; const e = celdas.get(k) ?? { suma: 0, n: 0 }; e.suma += s.plazas ? s.reservas.filter((x) => x.estado === "reservada" && x.asistencia !== "no_asistio").length / s.plazas : 0; e.n++; celdas.set(k, e); }
  const horas = [...horasSet].sort();
  const diasMapa = [0, 1, 2, 3, 4, 5, 6].filter((d) => horas.some((h) => celdas.has(`${d} ${h}`)));
  const mapa = { horas, filas: diasMapa.map((d) => ({ dia: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"][d], vals: horas.map((h) => { const e = celdas.get(`${d} ${h}`); return e ? { v: Math.round((e.suma / e.n) * 100), n: e.n } : null; }) })) };
  const llenas = [...celdas.entries()].map(([k, e]) => ({ k, v: Math.round((e.suma / e.n) * 100) })).sort((a, b) => b.v - a.v);
  const motivoDe = (s: Sesion) => (s.motivo_cancelacion ?? "").toLowerCase();
  const cancMin = canceladasMias.filter((s) => motivoDe(s).includes("mínimo") || motivoDe(s).includes("minimo"));
  const cancLluvia = canceladasMias.filter((s) => motivoDe(s).includes("lluvia"));
  // Lista de espera y pruebas
  const conEspera = sesiones.filter((s) => s.estado === "programada" && s.empieza_en >= ini && s.lista_espera.length);
  const dadasIds = new Set(dadas.map((x) => x.id));
  const entraron = ((entradasEsp ?? []) as { sesion_id: string; user_id: string }[]).filter((e) => dadasIds.has(e.sesion_id)).map((e) => ({ ...e, s: dadas.find((x) => x.id === e.sesion_id)! }));
  const fuera = dadas.flatMap((s) => s.lista_espera.filter((w) => !s.reservas.some((x) => x.user_id === w.user_id && x.estado === "reservada")).map((w) => ({ user_id: w.user_id, s })));
  const pruebas = dadas.flatMap((s) => s.reservas.filter((x) => x.es_prueba && x.estado === "reservada").map((x) => ({ ...x, s })));
  const pruebasPersonas = [...new Set(pruebas.map((x) => x.user_id))];
  const pagaronDespues = pruebasPersonas.filter((u) => ((pagosAll ?? []) as unknown as P[]).some((p) => p.user_id === u && p.estado === "pagado" && p.pagado_en && p.pagado_en >= (pruebas.find((x) => x.user_id === u)?.s.empieza_en ?? "")));
  // Quién deja plazas vacías
  const faltones = new Map<string, { tarde: number; falta: number }>();
  for (const x of rTarde) { const e = faltones.get(x.user_id) ?? { tarde: 0, falta: 0 }; e.tarde++; faltones.set(x.user_id, e); }
  for (const x of rFalta) { const e = faltones.get(x.user_id) ?? { tarde: 0, falta: 0 }; e.falta++; faltones.set(x.user_id, e); }
  const rankingFaltas = [...faltones.entries()].map(([u, e]) => ({ u, ...e, total: e.tarde + e.falta })).sort((a, b) => b.total - a.total);
  // Les queda una clase
  const futuras = await porVenir(bonos.filter((b) => b.estado === "activo").map((b) => b.id));
  const quedaUna = bonos.filter((b) => b.estado === "activo" && b.clases_restantes + (futuras.get(b.id) ?? 0) === 1 && cli.has(b.user_id) && servicioDeTarifa(b.tipos_bono?.servicio) !== "online");
  // Caducan en 7 días
  const caducan7 = bonos.filter((b) => b.caduca_en && b.caduca_en >= ahora && b.caduca_en < new Date(Date.parse(ahora) + 7 * DIA).toISOString() && b.estado !== "agotado" && cli.has(b.user_id));
  const caducadosPeriodo = bonos.filter((b) => b.caduca_en && b.caduca_en >= ini && b.caduca_en < fin && cli.has(b.user_id));

  // ── Entrenamientos ──
  type E = { id: string; user_id: string; nombre_rutina: string | null; nombre_sesion: string | null; estado: string; terminado_en: string | null; duracion_seg: number | null; resumen: { esfuerzo?: number } | null; creado_en: string };
  const entrenos = ((entrenosRaw ?? []) as unknown as E[]).filter((e) => e.estado !== "descartado");
  const entPeriodo = entrenos.filter((e) => e.creado_en >= ini && e.creado_en < fin);
  const entHechos = entPeriodo.filter((e) => e.estado === "terminado");
  const entPrev = entrenos.filter((e) => e.creado_en >= iniPrev && e.creado_en < ini).length;
  const personasOnline = new Set(bonos.filter((b) => servicioDeTarifa(b.tipos_bono?.servicio) === "online" && vigente(b, ini, fin)).map((b) => b.user_id));
  const entreno7 = new Set(entrenos.filter((e) => e.creado_en >= hace(7)).map((e) => e.user_id));
  const sinEntrenar = clientes.filter((c) => personasOnline.has(c.id) && !c.congelado && !entreno7.has(c.id));
  const ultimoEntreno = new Map<string, string>();
  for (const e of entrenos) if (!ultimoEntreno.has(e.user_id)) ultimoEntreno.set(e.user_id, e.creado_en);
  const semanas = Math.max(1, largoDias / 7);
  const constantes = (() => {
    const cuenta = new Map<string, { n: number; tipo: "clases" | "rutinas" }>();
    for (const x of rVen) cuenta.set(x.user_id, { n: (cuenta.get(x.user_id)?.n ?? 0) + 1, tipo: "clases" });
    for (const e of entHechos) cuenta.set(e.user_id, { n: (cuenta.get(e.user_id)?.n ?? 0) + 1, tipo: cuenta.get(e.user_id)?.tipo ?? "rutinas" });
    return [...cuenta.entries()].map(([u, v]) => ({ u, ...v })).sort((a, b) => b.n - a.n).slice(0, 6);
  })();

  // ── En riesgo de irse ──
  const ultimaAsist = new Map<string, string>();
  for (const x of (asist ?? []) as unknown as { user_id: string; asistencia: string | null; sesiones_clase: { empieza_en: string } }[]) {
    if (x.asistencia === "no_asistio") continue;
    const f = x.sesiones_clase.empieza_en;
    if (!ultimaAsist.has(x.user_id) || f > ultimaAsist.get(x.user_id)!) ultimaAsist.set(x.user_id, f);
  }
  const esOnline = (id: string) => personasOnline.has(id) && !bonos.some((b) => b.user_id === id && vigente(b, ini, fin) && servicioDeTarifa(b.tipos_bono?.servicio) !== "online");
  type Riesgo = { id: string; motivo: string; etiqueta: string; fuerza: number };
  const riesgo: Riesgo[] = [];
  for (const c of activos) {
    if (esOnline(c.id)) {
      const u = ultimoEntreno.get(c.id);
      const d = u ? dias(u) : dias(primera.get(c.id) ?? ahora);
      if (d >= 7) riesgo.push({ id: c.id, motivo: `Sin registrar entreno en ${d} días`, etiqueta: `${d} días sin entrenar`, fuerza: d });
    } else {
      const u = ultimaAsist.get(c.id);
      const d = u ? dias(u) : dias(primera.get(c.id) ?? ahora);
      const f0 = faltones.get(c.id); const f = f0 && { ...f0, total: f0.tarde + f0.falta };
      if (d >= 14) riesgo.push({ id: c.id, motivo: `Sin venir en ${d} días`, etiqueta: `${d} días sin venir`, fuerza: d });
      else if (f && f.total >= 2) riesgo.push({ id: c.id, motivo: `${f.falta} no presentadas y ${f.tarde} cancelaciones tardías`, etiqueta: `${f.total} faltas en el periodo`, fuerza: f.total * 7 });
    }
  }
  riesgo.sort((a, b) => b.fuerza - a.fuerza);

  return {
    tab, r, serv, desde, hasta, ini, fin, ahora, nombre, cli, ficha, dias,
    pagos: { conDescuento, descuentoTotal, porDescuento, facturas, devueltos, bruto, devol, neto, netoPrev, pendientes, movimientos, cobros, tarifaDe, servicioDeP, medio: activos.length ? Math.round(neto / activos.length) : 0 },
    clientes: { activos, activosPrev, altas, altasPrev, bajas, serie, paso, porTipo, mesesDe, porServicioCli, porTarifaCli, permanencia, renov, perfil, riesgo },
    reservas: { dadas, plazas, ocupadas, rVen, rFalta, rTarde, rTiempo, mapa, llenas, canceladasMias, cancMin, cancLluvia, conEspera, entraron, fuera, pruebas, pruebasPersonas, pagaronDespues, rankingFaltas, quedaUna, caducan7, caducadosPeriodo },
    entreno: { periodo: entPeriodo, hechos: entHechos, prev: entPrev, sinEntrenar, constantes, semanas, personas: new Set(entPeriodo.map((e) => e.user_id)).size, ids: [...new Set(entPeriodo.map((e) => e.user_id))] },
  };
}
export type Datos = Awaited<ReturnType<typeof cargar>>;
