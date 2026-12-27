import { alOcurrir } from "@/lib/reglas";
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { administradoras } from "@/lib/avisos";
import { notificarApp } from "@/lib/notificaciones";
import { invitar } from "@/lib/registro";
import { enviarCorreo } from "@/lib/email";
import { correoInvitacion } from "@/lib/plantillas-email";
import { sumarPeriodo } from "@/lib/periodos";

export type Oferta = {
  id: string; lead_id: string | null; tipo_id: string; cuota_centimos: number; cuotas: number; renueva: boolean; matricula_centimos: number; matricula_concepto: string | null; prueba_dias: number; cada: number; periodo: string; dura_meses: number | null; token: string; estado: string;
  creada_por: string | null; cliente_id: string | null; bono_id: string | null; caduca_en: string;
  leads: { nombre: string; apellidos: string; email: string; telefono: string; idioma: string; entrenador_id: string };
  tipos_bono: { nombre: string; servicio: string; servicio2: string | null; descripcion: string | null; validez_dias: number };
};

const CAMPOS = "*, leads(nombre, apellidos, email, telefono, idioma, entrenador_id), tipos_bono(nombre, servicio, servicio2, descripcion, validez_dias)";

export async function ofertaDe(token: string): Promise<Oferta | null> {
  if (!/^[\w-]{20,60}$/.test(token)) return null;
  const { data } = await createAdminClient().from("ofertas").select(CAMPOS).eq("token", token).maybeSingle();
  const o = data as unknown as Oferta | null;
  // Puesta desde la ficha: no hay lead, los datos son los del cliente.
  if (o && !o.lead_id) {
    const { data: c } = await createAdminClient().from("profiles").select("nombre, apellidos, email, telefono, idioma").eq("id", o.cliente_id!).maybeSingle();
    if (!c) return null;
    o.leads = { nombre: c.nombre ?? "", apellidos: c.apellidos ?? "", email: c.email, telefono: c.telefono ?? "", idioma: c.idioma ?? "es", entrenador_id: "" };
  }
  return o;
}

export const caducada = (o: Oferta) => new Date(o.caduca_en) < new Date();

// El lead pasa a ganado y queda unido a su ficha.
export async function ganarLead(leadId: string, entrenador: string, cliente: string, nota: string, autor: string) {
  const db = createAdminClient();
  const { data: ganado } = await db.from("leads_estados").select("id, nombre").eq("entrenador_id", entrenador).eq("es_ganado", true).order("orden").limit(1).maybeSingle();
  await db.from("leads").update({ cliente_id: cliente, ...(ganado ? { estado_id: ganado.id } : {}), actualizado_en: new Date().toISOString() }).eq("id", leadId);
  await db.from("leads_notas").insert({ lead_id: leadId, entrenador_id: entrenador, texto: nota, estado_nombre: ganado?.nombre ?? "", autor });
}

// Acepta la oferta: la persona pasa a Clientes con su tarifa y sus pagos pendientes. Solo cuenta una vez.
// Devuelve null si ya no se podía, y el enlace para crear la contraseña solo cuando no se ha podido mandar por correo.
export async function aceptar(o: Oferta, metodo: string, avisar = true): Promise<{ bono: string; enlace?: string } | null> {
  const db = createAdminClient();
  const { data: mia } = await db.from("ofertas").update({ estado: "aceptando" }).eq("id", o.id).eq("estado", "enviada").select("id");
  if (!mia?.length) return null;
  const soltar = async (motivo: string) => {
    console.warn("[ofertas] no se ha podido aceptar: %s", motivo);
    await db.from("ofertas").update({ estado: "enviada" }).eq("id", o.id);
    return null;
  };

  const correo = o.leads.email.toLowerCase();
  const { data: ya } = await db.from("profiles").select("id, rol").eq("email", correo).maybeSingle();
  if (ya && (ya.rol === "admin" || ya.rol === "coach")) return soltar("el correo es del equipo");
  let cliente = ya?.id as string | undefined;
  let ruta = "";
  if (!cliente) {
    const { data, error } = await invitar(correo);
    if (error || !data.user) return soltar("no se ha podido crear la cuenta");
    cliente = data.user.id;
    ruta = `/auth/confirmar?token_hash=${data.properties.hashed_token}&type=invite`;
    await db.from("profiles").update({ nombre: o.leads.nombre, apellidos: o.leads.apellidos, telefono: o.leads.telefono || null, idioma: o.leads.idioma === "en" ? "en" : "es" }).eq("id", cliente);
  }
  const { error: e1 } = await db.from("profiles").update({ rol: "alumno", fue_alumno: true }).eq("id", cliente);
  if (e1) return soltar(e1.message);
  await db.from("perfil_servicios").upsert({ user_id: cliente, servicio: o.tipos_bono.servicio }, { onConflict: "user_id,servicio", ignoreDuplicates: true });

  if (o.tipos_bono.servicio2) await db.from("perfil_servicios").upsert({ user_id: cliente, servicio: o.tipos_bono.servicio2 }, { onConflict: "user_id,servicio", ignoreDuplicates: true });

  const { data: bono, error } = await db.rpc("crear_plan_cuotas", { p_user: cliente, p_tipo: o.tipo_id, p_cuota: o.cuota_centimos, p_cuotas: o.cuotas, p_metodo: metodo, p_admin: o.creada_por });
  if (error || !bono) return soltar(error?.message ?? "sin tarifa");
  if (o.renueva) await db.rpc("ajustar_periodo", { p_bono: bono, p_cada: o.cada, p_periodo: o.periodo });
  if (o.matricula_centimos > 0 || o.prueba_dias > 0) {
    const { error: e2 } = await db.rpc("aplicar_extras", { p_bono: bono, p_matricula: o.matricula_centimos, p_concepto: o.matricula_concepto ?? "", p_dias: o.prueba_dias });
    if (e2) console.warn("[ofertas] matrícula o prueba sin aplicar: %s", e2.message);
  }
  // Si se renueva sola, la siguiente toca un periodo después del primer cobro.
  const primera = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date()) + "T12:00:00Z");
  primera.setUTCDate(primera.getUTCDate() + o.prueba_dias);
  const fin = sumarPeriodo(primera, o.cada, o.periodo);
  await db.from("ofertas").update({ estado: "aceptada", aceptada_en: new Date().toISOString(), cliente_id: cliente, bono_id: bono, renueva_en: o.renueva ? fin.toISOString().slice(0, 10) : null }).eq("id", o.id);

  if (o.lead_id) await ganarLead(o.lead_id, o.leads.entrenador_id, cliente!, `Ha aceptado la oferta: ${o.tipos_bono.nombre}`, correo);
  // Si lo pone el propio equipo no hace falta avisarse.
  if (!avisar) return { bono: bono as string };

  const admins = await administradoras("admin_avisa_reserva");
  await notificarApp(admins.map((a) => a.id), { tipo: "admin_pago", titulo: `Oferta aceptada: ${o.leads.nombre} ${o.leads.apellidos}`.trim(), cuerpo: o.tipos_bono.nombre, enlace: `/admin/clientes/${cliente}?v=pagos`, ref: o.id });
  await alOcurrir(cliente, "pago");

  const enviado = ruta ? await enviarCorreo(correoInvitacion({ para: correo, alumno: true, ruta, idioma: o.leads.idioma === "en" ? "en" : "es" })) : true;
  return { bono: bono as string, enlace: enviado ? undefined : ruta };
}
