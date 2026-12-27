import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { diaLargo, euro, hora } from "@/lib/dia";

// «quien» solo va relleno cuando lo hizo alguien del equipo; lo que hace la propia persona va sin nombre.
export type Hecho = { cuando: string; tipo: "reservas" | "entrenos" | "pagos" | "ficha"; texto: string; detalle: string; quien: string; sinHora?: boolean };

type Clase = { empieza_en: string; tipos_clase: { nombre: string } | null };
type Cambio = { creado_en: string; autor_id: string | null; autor: string; accion: string; detalle: string };

const tipoDe = (a: string): Hecho["tipo"] => (/clase|reserva|crédito|plaza|lista/i.test(a) ? "reservas" : /rutina/i.test(a) ? "entrenos" : /pago|tarifa/i.test(a) ? "pagos" : "ficha");

// Todo lo de una persona: lo que hace ella y lo que le cambia el equipo, de lo más reciente a lo más antiguo.
export async function actividadDe(persona: string): Promise<Hecho[]> {
  const db = createAdminClient();
  const [{ data: reservas }, { data: entrenos }, { data: pagos }, { data: p }, { data: cambios }] = await Promise.all([
    db.from("reservas").select("creado_en, cancelada_en, estado, quitada_por, sesiones_clase(empieza_en, tipos_clase(nombre))").eq("user_id", persona).order("creado_en", { ascending: false }).limit(300),
    db.from("entrenos").select("nombre_sesion, empezado_en, duracion_seg").eq("user_id", persona).eq("estado", "terminado").order("empezado_en", { ascending: false }).limit(300),
    db.from("pagos").select("importe_centimos, pagado_en").eq("user_id", persona).eq("estado", "pagado").order("pagado_en", { ascending: false }).limit(100),
    db.from("profiles").select("creado_en").eq("id", persona).maybeSingle(),
    db.from("registro_cambios").select("creado_en, autor_id, autor, accion, detalle").eq("cliente_id", persona).order("creado_en", { ascending: false }).limit(300),
  ]);
  type R = { creado_en: string; cancelada_en: string | null; estado: string; quitada_por: string | null; sesiones_clase: Clase | null };
  const rs = (reservas ?? []) as unknown as R[];
  const quitan = [...new Set(rs.map((r) => r.quitada_por).filter(Boolean))] as string[];
  const { data: gente } = quitan.length ? await db.from("profiles").select("id, nombre, apellidos, email").in("id", quitan) : { data: [] };
  const nombre = new Map((gente ?? []).map((g) => [g.id as string, [g.nombre, g.apellidos].filter(Boolean).join(" ") || (g.email as string)]));

  const libres = ((cambios ?? []) as Cambio[]).map((c) => ({ ...c, usado: false }));
  // El apunte del equipo que corresponde a algo que ya sale por otro lado (para no repetirlo).
  const apunte = (cuando: string, acciones: string[]) => {
    const c = libres.find((x) => !x.usado && acciones.includes(x.accion) && Math.abs(Date.parse(x.creado_en) - Date.parse(cuando)) < 60_000);
    if (c) c.usado = true;
    return c;
  };
  const autor = (c?: Cambio) => (c && c.autor_id !== persona ? c.autor : "");
  const salida: Hecho[] = [];

  for (const r of rs) {
    const c = r.sesiones_clase;
    const clase = c ? `Clase: ${c.tipos_clase?.nombre ?? "Clase"}, ${diaLargo(c.empieza_en)} a las ${hora(c.empieza_en)}` : "";
    const alta = autor(apunte(r.creado_en, ["Apuntó a una clase"]));
    salida.push({ cuando: r.creado_en, tipo: "reservas", texto: alta ? "Apuntó a una clase" : "Reservó una clase", detalle: clase, quien: alta });
    if (!r.cancelada_en) continue;
    const baja = autor(apunte(r.cancelada_en, ["Quitó de una clase", "Canceló una reserva"])) || (r.quitada_por && r.quitada_por !== persona ? (nombre.get(r.quitada_por) ?? "") : "");
    const texto = r.estado === "cancelada_clase" ? "Se canceló la clase" : baja ? "Quitó de una clase" : "Canceló una reserva";
    salida.push({ cuando: r.cancelada_en, tipo: "reservas", texto, detalle: clase, quien: baja });
  }
  for (const e of entrenos ?? []) salida.push({ cuando: e.empezado_en as string, tipo: "entrenos", texto: "Hizo un entreno", detalle: `${e.nombre_sesion} · ${Math.round((Number(e.duracion_seg) || 0) / 60)} min`, quien: "" });
  // De los pagos solo se guarda el día: si el equipo apuntó uno ese día, ya sale con su nombre y su hora.
  const dia = (d: string) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
  const cobros = libres.filter((c) => c.accion === "Añadió una tarifa y su pago" || c.accion === "Marcó un pago como pagado").map((c) => ({ dia: dia(c.creado_en), usado: false }));
  for (const x of pagos ?? []) {
    if (!x.pagado_en) continue;
    const c = cobros.find((y) => !y.usado && y.dia === dia(x.pagado_en as string));
    if (c) c.usado = true;
    else salida.push({ cuando: x.pagado_en as string, tipo: "pagos", texto: "Pago registrado", detalle: euro(x.importe_centimos as number), quien: "", sinHora: true });
  }
  if (p?.creado_en && !apunte(p.creado_en as string, ["Dio de alta"])) salida.push({ cuando: p.creado_en as string, tipo: "ficha", texto: "Alta en CalisCoach", detalle: "", quien: "" });
  // Lo que la persona hace por su cuenta y no queda en el historial de cambios del equipo.
  const [{ data: borrados }, { data: firmas }, { data: esperas }, { data: imagen }] = await Promise.all([
    db.from("solicitudes_borrado").select("creada_en").eq("user_id", persona),
    db.from("firmas_legales").select("firmado_en, nombre").eq("user_id", persona),
    db.from("lista_espera").select("creado_en, sesiones_clase(empieza_en, tipos_clase(nombre))").eq("user_id", persona),
    db.from("consentimientos").select("concedido, aceptado_en").eq("user_id", persona).eq("tipo", "imagen"),
  ]);
  for (const x of imagen ?? []) salida.push({ cuando: x.aceptado_en as string, tipo: "ficha", texto: x.concedido ? "Aceptó el uso de su imagen" : "No acepta el uso de su imagen", detalle: "", quien: "" });
  for (const x of borrados ?? []) salida.push({ cuando: x.creada_en as string, tipo: "ficha", texto: "Pidió borrar su cuenta", detalle: "", quien: "" });
  for (const x of (firmas ?? []).filter((f) => f.nombre !== "Uso de imagen")) salida.push({ cuando: x.firmado_en as string, tipo: "ficha", texto: "Aceptó un texto legal", detalle: String(x.nombre ?? ""), quien: "" });
  for (const x of (esperas ?? []) as unknown as { creado_en: string; sesiones_clase: Clase | null }[]) {
    const c = x.sesiones_clase;
    salida.push({ cuando: x.creado_en, tipo: "reservas", texto: "Se apuntó a la lista de espera", detalle: c ? `Clase: ${c.tipos_clase?.nombre ?? "Clase"}, ${diaLargo(c.empieza_en)} a las ${hora(c.empieza_en)}` : "", quien: "" });
  }
  // El resto de cambios del equipo.
  for (const c of libres) if (!c.usado || c.accion === "Dio de alta") salida.push({ cuando: c.creado_en, tipo: tipoDe(c.accion), texto: c.accion, detalle: c.detalle, quien: autor(c) });
  return salida.sort((a, b) => Date.parse(b.cuando) - Date.parse(a.cuando));
}
