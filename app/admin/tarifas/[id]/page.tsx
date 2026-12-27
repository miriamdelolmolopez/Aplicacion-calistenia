import Link from "next/link";
import { anotar } from "@/lib/historial";
import { notFound, redirect } from "next/navigation";
import { admin } from "@/lib/yo";
import { entero, texto, uuid, volver } from "@/lib/volver";
import { aCentimos } from "@/lib/formato";
import { Atras, Campo } from "../../../ui";
import { Boton } from "../../../Cliente";
import { tiposServicio } from "@/lib/tiposServicio";
import { cobroDe, PERIODOS } from "@/lib/periodos";
import VistaPrevia from "./VistaPrevia";

// Una fila de ajuste: título y explicación a la izquierda, el control a la derecha.
function Ajuste({ t, d, children }: { t: string; d: string; children: React.ReactNode }) {
  return <div className="ajuste"><div><b>{t}</b><small className="gris">{d}</small></div><div className="control">{children}</div></div>;
}

async function guardar(f: FormData) {
  "use server";
  const { db } = await admin("Tarifas");
  const id = texto(f, "id") ? uuid(f, "id") : null;
  const vuelta = `/admin/tarifas/${id ?? "nuevo"}`;
  const nombre = texto(f, "nombre", 80);
  const gratis = f.has("gratis");
  const precio = gratis ? 0 : aCentimos(texto(f, "precio"));
  if (nombre.length < 2 || !Number.isFinite(precio) || precio < 0) volver(vuelta, "Revisa el nombre y el precio");
  // Una tarifa puede dar reservas, plan online o las dos cosas.
  const conReservas = f.has("con_reservas");
  const conOnline = f.has("con_online");
  if (!conReservas && !conOnline) volver(vuelta, "Marca qué incluye: reservas, plan online o las dos cosas");
  const bloque = texto(f, "bloque") === "suelta" ? "suelta" : "bono";
  const fijo = texto(f, "modalidad") === "fijo";

  const cargo = f.has("cargo");
  const cargoImporte = cargo ? aCentimos(texto(f, "cargo_importe")) : null;
  if (cargo && (!Number.isFinite(cargoImporte) || (cargoImporte ?? 0) <= 0 || texto(f, "cargo_concepto", 80).length < 2)) volver(vuelta, "Pon el concepto y el importe del cargo inicial");
  // Cómo se cobra: un pago (o varios a plazos), o una suscripción cada cierto tiempo.
  const cobro = gratis ? "unico" : texto(f, "cobro");
  const fijoPeriodo = PERIODOS.find((p) => p.v === cobro);
  const pagos = cobro === "unico" && !gratis ? (entero(f, "num_pagos", 1, 24) ?? 1) : 1;
  const facturacion = fijoPeriodo?.facturacion ?? (cobro === "otro" ? "manual" : pagos > 1 ? "varios" : "unico");
  const periodo = texto(f, "periodo") === "semanas" ? "semanas" : "meses";
  const cada = fijoPeriodo?.cada ?? Math.min(periodo === "semanas" ? 52 : 12, entero(f, "cada", 1, 52) ?? 1);
  const suscripcion = facturacion !== "unico" && facturacion !== "varios";
  const numPagos = pagos > 1 ? pagos : null;
  const prueba = f.has("prueba") && facturacion !== "unico" ? (entero(f, "prueba_dias", 1, 365) ?? 0) : 0;
  const iva = Math.min(30, Math.max(0, Number(texto(f, "iva")) || 0));

  // Tipos de reserva con acceso
  const { data: tipos } = await db.from("tipos_clase").select("id, servicio, disciplina_id");
  const elegidos = conReservas ? (tipos ?? []).filter((t) => f.has("t_" + t.id)) : [];
  let servicio = "online";
  const creditos: { disciplina_id: string | null; creditos: number }[] = [];
  if (conReservas) {
    if (!elegidos.length) volver(vuelta, "Marca a qué tipos de reserva da acceso");
    // Con clases de grupo y 1 a 1 a la vez, la tarifa cuenta como de grupo y vale para las dos.
    servicio = elegidos.some((t) => t.servicio === "grupal") ? "grupal" : "individual";
    if (bloque === "bono" && fijo) {
      // Varias clases pueden compartir créditos (las tres de pino): se apuntan una sola vez.
      for (const d of new Set(elegidos.map((t) => t.disciplina_id as string | null))) { const n = entero(f, "c_" + d, 0, 100) ?? 0; if (n > 0) creditos.push({ disciplina_id: d, creditos: n }); }
      if (!creditos.length) volver(vuelta, "Pon los créditos de cada tipo marcado, aunque sea 1");
    } else {
      const n = entero(f, bloque === "suelta" ? "c_suelta" : "c_libre", 0, 100) ?? 0;
      if (n < 1) volver(vuelta, "Pon cuántos créditos da, aunque sea 1");
      creditos.push({ disciplina_id: null, creditos: n });
    }
  }
  const total = creditos.reduce((n, c) => n + c.creditos, 0);
  const modalidad = !conReservas ? null : bloque === "suelta" ? "suelta" : fijo ? "fijo" : "flexible";
  // Si es toda de una sola cosa (pino o calistenia), se apunta: así se puede tener a la vez un bono de cada.
  const deQue = new Set(creditos.some((c) => c.disciplina_id === null) ? elegidos.map((t) => t.disciplina_id as string | null) : creditos.map((c) => c.disciplina_id));
  const unica = deQue.size === 1 ? [...deQue][0] : null;
  const suNombre = unica ? String((await db.from("disciplinas").select("nombre").eq("id", unica).maybeSingle()).data?.nombre ?? "").toLowerCase() : "";
  const disciplina = suNombre === "pino" || suNombre === "calistenia" ? suNombre : null;
  const v = {
    disciplina, modalidad, bloque, nombre, nombre_en: null, servicio, precio_centimos: precio, descripcion: texto(f, "descripcion", 600) || null,
    clases: Math.max(1, total), validez_dias: suscripcion ? ((fijoPeriodo?.periodo ?? periodo) === "semanas" ? cada * 7 : Math.round(cada * 30.5) + 1) : (entero(f, conReservas ? "validez_dias" : "validez_online", 1, 1095) ?? 30), tipos_clase_permitidos: null,
    facturacion, facturacion_cada: suscripcion ? cada : null, facturacion_periodo: suscripcion ? (fijoPeriodo?.periodo ?? periodo) : null,
    renovacion_meses: suscripcion && texto(f, "dura") ? (texto(f, "dura") === "otra" ? (entero(f, "dura_meses", 1, 120) ?? null) : (entero(f, "dura", 1, 120) ?? null)) : null, num_pagos: numPagos,
    prueba_dias: prueba, gratis, moneda: "EUR", iva_porcentaje: iva,
    cargo_inicial_concepto: cargo ? texto(f, "cargo_concepto", 80) : null, cargo_inicial_centimos: cargo ? cargoImporte : null,
  };
  // Con las dos cosas, además de las clases se crea la parte online.
  const combo = conReservas && conOnline;
  let tarifa = id;
  if (id) { const { error } = await db.from("tipos_bono").update(v).eq("id", id); if (error) volver(vuelta, error.code === "23505" ? "Ya hay una tarifa con ese nombre" : "No se ha podido guardar"); }
  else {
    const { data, error } = await db.from("tipos_bono").insert({ ...v, requiere_pago: true, activo: true, pago_online: false }).select("id").single();
    if (error) volver(vuelta, error.code === "23505" ? "Ya hay una tarifa con ese nombre" : "No se ha podido guardar");
    tarifa = data!.id;
  }
  if (combo) await db.from("tipos_bono").update({ servicio2: "online", clases2: 1, validez_dias2: suscripcion ? null : (entero(f, "validez_online", 1, 1095) ?? 30) }).eq("id", tarifa!);
  else await db.from("tipos_bono").update({ servicio2: null, clases2: null, validez_dias2: null }).eq("id", tarifa!).eq("servicio2", "online");
  await db.from("tarifa_creditos").delete().eq("tarifa_id", tarifa!);
  if (creditos.length) await db.from("tarifa_creditos").insert(creditos.map((c) => ({ ...c, tarifa_id: tarifa! })));
  // Los créditos libres solo valen en los tipos marcados.
  await db.from("tarifa_tipos").delete().eq("tarifa_id", tarifa!);
  if (creditos.some((c) => c.disciplina_id === null)) await db.from("tarifa_tipos").insert(elegidos.map((t) => ({ tarifa_id: tarifa!, tipo_id: t.id })));
  await anotar(id ? "Cambió una tarifa" : "Creó una tarifa", { detalle: nombre });
  redirect("/admin/tarifas?m=" + encodeURIComponent("Guardado. Lo ya vendido no cambia."));
}

export default async function Tarifa({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await admin("Tarifas");
  const { id } = await params;
  const nuevo = id === "nuevo";
  const [{ data: s }, { data: tipos }, { data: cred }, { data: acceso }] = await Promise.all([
    nuevo ? Promise.resolve({ data: null }) : db.from("tipos_bono").select("*").eq("id", id).maybeSingle(),
    db.from("tipos_clase").select("id, nombre, servicio, servicio_tipo, disciplina_id").order("orden").order("nombre"),
    nuevo ? Promise.resolve({ data: [] }) : db.from("tarifa_creditos").select("disciplina_id, creditos").eq("tarifa_id", id),
    nuevo ? Promise.resolve({ data: [] }) : db.from("tarifa_tipos").select("tipo_id").eq("tarifa_id", id),
  ]);
  if (!nuevo && !s) notFound();
  const tiene = new Map((cred ?? []).map((c) => [c.disciplina_id as string | null, c.creditos as number]));
  const libre = tiene.has(null);
  // La casilla de créditos sale una vez por cada cosa; las clases que la comparten no la repiten.
  const primera = new Map<string, string>();
  const marcado = (t: { id: string; disciplina_id: string | null }) => (libre ? !(acceso ?? []).length || (acceso ?? []).some((a) => a.tipo_id === t.id) : t.disciplina_id != null && tiene.has(t.disciplina_id));
  const grupos = (await tiposServicio()).map(({ clave: k, nombre: nom }) => [nom, (tipos ?? []).filter((t) => (t.servicio_tipo ?? (t.servicio === "individual" ? "personal_presencial" : "grupal_presencial")) === k)] as const);
  for (const [, lista] of grupos) for (const t of lista) if (!primera.has(String(t.disciplina_id))) primera.set(String(t.disciplina_id), t.id);
  return (
    <>
      <Atras href="/admin/tarifas" t="Tarifas" />
      <form action={guardar} className="tarifa-form tarifa-rejilla">
        {!nuevo && <input type="hidden" name="id" value={id} />}
        <div className="tarifa-campos">
          <input className="ed-titulo" name="nombre" defaultValue={s?.nombre ?? ""} placeholder="Nombre de la tarifa" aria-label="Nombre de la tarifa" required maxLength={80} />
          <details className="desc-det"><summary aria-label="Descripción">☰ Descripción (opcional)</summary><textarea name="descripcion" rows={3} maxLength={600} defaultValue={s?.descripcion ?? ""} placeholder="Qué incluye esta tarifa" /></details>

          <h2>Precios</h2>
          <section className="tarj filas">
            <Ajuste t="Gratis" d="La persona entra sin pagar. No se vende; es la que entregan los enlaces de prueba.">
              <label className="onoff"><input type="checkbox" name="gratis" aria-label="Gratis" defaultChecked={s?.gratis ?? false} /><i /></label>
            </Ajuste>
            <div className="sec-precio">
              <Ajuste t="Precio" d="En euros, con el IVA incluido.">
                <input name="precio" aria-label="Precio" inputMode="decimal" placeholder="0 €" defaultValue={s ? String(s.precio_centimos / 100).replace(".", ",") : ""} />
              </Ajuste>
              <Ajuste t="IVA" d="El tipo que va dentro del precio.">
                <select name="iva" aria-label="Tipo de IVA" defaultValue={String(s?.iva_porcentaje ?? 21)}><option value="21">21 % (general)</option><option value="10">10 %</option><option value="4">4 %</option><option value="0">0 % (exento)</option></select>
              </Ajuste>
              <Ajuste t="Facturación" d="Pago único o suscripción.">
                <select name="cobro" aria-label="Cómo se cobra" defaultValue={cobroDe(s?.facturacion)}>
                  <option value="unico">Pago único o a plazos</option>
                  {PERIODOS.map((p) => <option key={p.v} value={p.v}>{p.t}</option>)}
                  <option value="otro">Otro periodo…</option>
                </select>
              </Ajuste>
              <div className="sec-varios"><Ajuste t="Número de pagos" d="1 es un pago único; con más, se paga uno al mes.">
                <input name="num_pagos" aria-label="Número de pagos" type="number" min={1} max={24} defaultValue={s?.num_pagos ?? 1} />
              </Ajuste></div>
              <div className="sec-otro"><Ajuste t="Se cobra cada" d="Elige cada cuánto.">
                <span className="par"><input name="cada" aria-label="Cada cuánto" type="number" min={1} max={52} defaultValue={s?.facturacion_cada ?? 2} /><select name="periodo" aria-label="Semanas o meses" defaultValue={s?.facturacion_periodo ?? "meses"}><option value="semanas">semanas</option><option value="meses">meses</option></select></span>
              </Ajuste></div>
              <div className="sec-sus">
                <Ajuste t="Duración de la suscripción" d="Cuánto tiempo se renueva sola.">
                  <select name="dura" aria-label="Duración de la suscripción" defaultValue={!s?.renovacion_meses ? "" : [3, 6, 12].includes(s.renovacion_meses) ? String(s.renovacion_meses) : "otra"}>
                    <option value="">Hasta que se cancele</option><option value="3">3 meses</option><option value="6">6 meses</option><option value="12">12 meses</option><option value="otra">Otra cantidad…</option>
                  </select>
                </Ajuste>
                <div className="sec-dura"><Ajuste t="Meses que dura" d="Después deja de cobrarse.">
                  <input name="dura_meses" aria-label="Meses que dura" type="number" min={1} max={120} defaultValue={s?.renovacion_meses ?? ""} />
                </Ajuste></div>
              </div>
              <div className="sec-mensual">
                <Ajuste t="Prueba gratuita" d="La prueban antes de su primer cargo.">
                  <label className="onoff"><input type="checkbox" name="prueba" aria-label="Prueba gratuita" defaultChecked={!!s?.prueba_dias} /><i /></label>
                </Ajuste>
                <div className="sec-prueba"><Ajuste t="Días de prueba" d="El primer cobro llega al terminar.">
                  <input name="prueba_dias" aria-label="Días de prueba" type="number" min={1} max={365} defaultValue={s?.prueba_dias || 7} />
                </Ajuste></div>
              </div>
              <Ajuste t="Matrícula" d="Un cargo único que se suma al primer pago.">
                <label className="onoff"><input type="checkbox" name="cargo" aria-label="Matrícula" defaultChecked={!!s?.cargo_inicial_centimos} /><i /></label>
              </Ajuste>
              <div className="sec-cargo">
                <Ajuste t="Concepto" d="Cómo lo verá en el pago.">
                  <input name="cargo_concepto" aria-label="Concepto" defaultValue={s?.cargo_inicial_concepto ?? "Matrícula"} />
                </Ajuste>
                <Ajuste t="Importe" d="En euros.">
                  <input name="cargo_importe" aria-label="Importe de la matrícula" inputMode="decimal" defaultValue={s?.cargo_inicial_centimos ? String(s.cargo_inicial_centimos / 100).replace(".", ",") : ""} />
                </Ajuste>
              </div>
            </div>
          </section>

          <h2>Qué incluye</h2>
          <section className="tarj filas">
            <Ajuste t="Reservas de clases" d="Presenciales o por videollamada.">
              <label className="onoff"><input type="checkbox" name="con_reservas" aria-label="Reservas de clases" defaultChecked={s ? s.servicio !== "online" : true} /><i /></label>
            </Ajuste>
            <div className="sec-res">
              <div className="dos">
                <label className="c">Es<select name="bloque" defaultValue={s?.bloque ?? "bono"}><option value="suelta">Clase suelta</option><option value="bono">Bono de clases</option></select></label>
                <label className="c solo-bono">Plaza<select name="modalidad" defaultValue={s?.modalidad === "fijo" ? "fijo" : "flexible"}><option value="fijo">Fija</option><option value="flexible">Flexible</option></select></label>
              </div>
              <div className="solo-suelta"><Campo n="c_suelta" t="Créditos (clases sueltas que da)" type="number" v={String(tiene.get(null) ?? 1)} min={1} /></div>
              <p><small className="gris">Las reservas dan acceso a</small></p>
              {grupos.map(([titulo, lista]) => (
                <div key={titulo}>
                  <small className="gris">{titulo}</small>
                  <div className="tipos-lista">
                    {lista.map((t) => (
                      <div className="tipo-fila" key={t.id}>
                        <label className="onoff"><input type="checkbox" name={"t_" + t.id} defaultChecked={marcado(t)} /><i /> {t.nombre}</label>
                        {primera.get(String(t.disciplina_id)) === t.id && <input className="cn" type="number" name={"c_" + t.disciplina_id} min={0} defaultValue={tiene.get(t.disciplina_id) ?? ""} placeholder="Créditos" aria-label={`Créditos de ${t.nombre}`} />}
                      </div>
                    ))}
                    {!lista.length && <p><small className="gris">Todavía no hay ninguna clase de este tipo. <Link href="/admin/reservas/tipos">Créala en Reservas</Link></small></p>}
                  </div>
                </div>
              ))}
              <div className="solo-flex"><Campo n="c_libre" t="Créditos (para los tipos marcados)" type="number" v={String(tiene.get(null) ?? "")} min={1} /></div>
              <div className="sec-dias"><Ajuste t="Tiempo para gastarlo (días)" d="Cuántos días tiene para usar las clases.">
                <input name="validez_dias" aria-label="Días para gastar las clases" type="number" min={1} defaultValue={s?.validez_dias ?? 30} />
              </Ajuste></div>
            </div>
            <Ajuste t="Plan online" d="Entrenamientos a distancia mientras dure.">
              <label className="onoff"><input type="checkbox" name="con_online" aria-label="Plan online" defaultChecked={s?.servicio === "online" || s?.servicio2 === "online"} /><i /></label>
            </Ajuste>
            <div className="sec-onl">
              <div className="sec-dias"><Ajuste t="Duración del plan (días)" d="Cuántos días tiene el plan online.">
                <input name="validez_online" aria-label="Días del plan online" type="number" min={1} defaultValue={s?.validez_dias2 ?? s?.validez_dias ?? 30} />
              </Ajuste></div>
              <p className="solo-sus"><small className="gris">Dura mientras siga la suscripción.</small></p>
            </div>
          </section>

          <Boton clase="b ancho">Guardar</Boton>
        </div>
        <VistaPrevia />
      </form>
    </>
  );
}
