import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type Base = { id: string; plazas: number; ocupadas: number; incluido: boolean; mi_reserva: string | null; en_espera: boolean; empieza_en: string };

// Las clases que ve cada persona y cuántas plazas quedan. Se ven todas las de grupo: las que no puede reservar
// salen con el motivo («bono»: su tarifa no vale para ella; «fija»: su plaza fija es en otro horario).
// Las cuentas de plazas son las mismas que hace la base de datos (función cupo_libre).
export async function misClases<C extends Base>(userId: string, rol: string, clases: C[]): Promise<(C & { libres: number; motivo?: "bono" | "fija"; suFija: boolean })[]> {
  const db = createAdminClient();
  const ids = clases.map((c) => c.id);
  const [{ data: bonos }, { data: sesiones }, { data: reservas }, { data: fijas }, { data: esFija }, { data: recupera }, { data: creditos }, { data: tarifaTipos }] = await Promise.all([
    db.from("bonos").select("servicio, estado, tipo_bono_id, tipos_bono(*)").eq("user_id", userId).in("estado", ["activo", "en_cola", "agotado"]),
    db.from("sesiones_clase").select("*, tipos_clase(*)").in("id", ids),
    db.from("reservas").select("*").in("sesion_id", ids),
    db.rpc("fijas_de_sesiones", { p_sesiones: ids }),
    db.rpc("es_fija", { p_user: userId }),
    db.rpc("recuperables", { p_user: userId }),
    db.from("tarifa_creditos").select("tarifa_id, disciplina_id"),
    db.from("tarifa_tipos").select("tarifa_id, tipo_id"),
  ]);
  const tiposDe = new Map<string, string[]>();
  for (const x of tarifaTipos ?? []) tiposDe.set(x.tarifa_id, [...(tiposDe.get(x.tarifa_id) ?? []), x.tipo_id]);
  const porTarifa = new Map<string, (string | null)[]>();
  for (const c of creditos ?? []) porTarifa.set(c.tarifa_id, [...(porTarifa.get(c.tarifa_id) ?? []), c.disciplina_id]);
  type B = { servicio: string; estado: string; tipo_bono_id: string | null; tipos_bono: { tipos_clase_permitidos: string[] | null; modalidad?: string | null } | null };
  type S = { id: string; tipo_id: string; plazas_prueba: number; plazas: number; tipos_clase: { servicio: string; publico?: string; disciplina_id?: string | null } };
  const suyos = (bonos ?? []) as unknown as B[];
  const detalle = new Map(((sesiones ?? []) as unknown as S[]).map((s) => [s.id, s]));

  const cubre = (b: B, s: S) => {
    const disc = b.tipo_bono_id ? porTarifa.get(b.tipo_bono_id) : undefined;
    // Una tarifa puede mezclar clases 1 a 1 y de grupo: valen las que marca expresamente.
    const marcada = !!tiposDe.get(b.tipo_bono_id ?? "")?.includes(s.tipo_id) || !!disc?.includes(s.tipos_clase.disciplina_id ?? "-");
    if (disc?.length) return (b.servicio === s.tipos_clase.servicio || (b.servicio !== "online" && marcada)) && disc.some((d) => (d === null && (!tiposDe.has(b.tipo_bono_id!) || tiposDe.get(b.tipo_bono_id!)!.includes(s.tipo_id))) || (d !== null && d === s.tipos_clase.disciplina_id));
    const lista = b.tipos_bono?.tipos_clase_permitidos;
    return b.servicio === s.tipos_clase.servicio && (lista?.length ? lista.includes(s.tipo_id) : (s.tipos_clase.publico ?? "adultos") === "adultos");
  };

  // Quién tiene plaza fija en cada clase, según la plantilla publicada para ese día.
  const fijosDe = new Map<string, string[]>();
  for (const f of (fijas ?? []) as { sesion_id: string; user_id: string }[]) fijosDe.set(f.sesion_id, [...(fijosDe.get(f.sesion_id) ?? []), f.user_id]);
  const cupo = (s: S) => (rol === "invitado" ? "invitado" : fijosDe.get(s.id)?.includes(userId) ? "fija" : "flexible");
  // Hasta cuándo se puede recuperar una clase cancelada de plaza fija.
  const recuperaHasta = Math.max(0, ...((recupera ?? []) as { hasta: string }[]).map((r) => Date.parse(r.hasta)));

  return clases.flatMap((c) => {
    const s = detalle.get(c.id);
    if (!s) return [];
    const visible = !!c.mi_reserva || c.en_espera || (suyos.length ? suyos.some((b) => cubre(b, s)) : c.incluido);
    // Quien tiene plaza fija solo reserva sus clases fijas, salvo que tenga alguna por recuperar.
    const otraHora = rol !== "invitado" && !!esFija && !c.mi_reserva && cupo(s) !== "fija" && Date.parse(c.empieza_en) > recuperaHasta;
    const motivo = !visible ? ("bono" as const) : otraHora ? ("fija" as const) : undefined;
    // Las 1 a 1 y las de niños/as de otras personas no se enseñan.
    if (motivo && (s.tipos_clase.servicio !== "grupal" || (s.tipos_clase.publico ?? "adultos") !== "adultos")) return [];
    // Cualquier hueco libre vale; los invitados, además, hasta el máximo de esa clase.
    let libres = c.plazas - c.ocupadas;
    if (rol === "invitado") libres = Math.min(libres, s.plazas_prueba - (reservas ?? []).filter((r) => r.sesion_id === c.id && r.estado === "reservada" && (r.es_prueba || r.cupo === "invitado")).length);
    return [{ ...c, libres: Math.max(0, libres), motivo, suFija: rol !== "invitado" && cupo(s) === "fija" }];
  });
}
