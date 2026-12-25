import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type Base = { id: string; plazas: number; ocupadas: number; incluido: boolean; mi_reserva: string | null; en_espera: boolean; empieza_en: string };

// Las clases que ve cada persona (las que cubre lo que tiene contratado) y cuántas plazas quedan de su tipo.
// Las cuentas de plazas son las mismas que hace la base de datos (función cupo_libre).
export async function misClases<C extends Base>(userId: string, rol: string, clases: C[]): Promise<(C & { libres: number })[]> {
  const db = createAdminClient();
  const ids = clases.map((c) => c.id);
  const [{ data: bonos }, { data: sesiones }, { data: reservas }, { data: fijas }, { data: creditos }, { data: tarifaTipos }] = await Promise.all([
    db.from("bonos").select("servicio, estado, tipo_bono_id, tipos_bono(*)").eq("user_id", userId).in("estado", ["activo", "en_cola", "agotado"]),
    db.from("sesiones_clase").select("*, tipos_clase(*)").in("id", ids),
    db.from("reservas").select("*").in("sesion_id", ids),
    db.from("plazas_fijas").select("user_id, tipo_id, dia_semana, hora"),
    db.from("tarifa_creditos").select("tarifa_id, disciplina_id"),
    db.from("tarifa_tipos").select("tarifa_id, tipo_id"),
  ]);
  const tiposDe = new Map<string, string[]>();
  for (const x of tarifaTipos ?? []) tiposDe.set(x.tarifa_id, [...(tiposDe.get(x.tarifa_id) ?? []), x.tipo_id]);
  const porTarifa = new Map<string, (string | null)[]>();
  for (const c of creditos ?? []) porTarifa.set(c.tarifa_id, [...(porTarifa.get(c.tarifa_id) ?? []), c.disciplina_id]);
  type B = { servicio: string; estado: string; tipo_bono_id: string | null; tipos_bono: { tipos_clase_permitidos: string[] | null; modalidad?: string | null } | null };
  type S = { id: string; tipo_id: string; plazas_prueba: number; plazas: number; plazas_fijas_n?: number | null; tipos_clase: { servicio: string; publico?: string; disciplina_id?: string | null } };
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

  const claveDe = (empieza: string) => {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(empieza));
    const v = (t: string) => p.find((x) => x.type === t)!.value;
    return { dia: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(v("weekday")) + 1, hm: `${v("hour")}:${v("minute")}` };
  };
  const nFijas = (s: S, empieza: string) => {
    const { dia, hm } = claveDe(empieza);
    return (fijas ?? []).filter((f) => f.tipo_id === s.tipo_id && f.dia_semana === dia && String(f.hora).slice(0, 5) === hm).length;
  };

  const cupo = (s: S, empieza: string) => {
    if (rol === "invitado") return "invitado";
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(empieza));
    const v = (t: string) => p.find((x) => x.type === t)!.value;
    const dia = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(v("weekday")) + 1;
    const hm = `${v("hour")}:${v("minute")}`;
    return (fijas ?? []).some((f) => f.user_id === userId && f.tipo_id === s.tipo_id && f.dia_semana === dia && String(f.hora).slice(0, 5) === hm) ? "fija" : "flexible";
  };

  return clases.flatMap((c) => {
    const s = detalle.get(c.id);
    if (!s) return [];
    // Quien tiene plaza fija solo ve sus clases fijas; a las demás le apunta el equipo.
    const conFija = rol !== "invitado" && (fijas ?? []).some((f) => f.user_id === userId);
    if (conFija && !c.mi_reserva && cupo(s, c.empieza_en) !== "fija") return [];
    const visible = c.mi_reserva || c.en_espera || (suyos.length ? suyos.some((b) => cubre(b, s)) : c.incluido);
    if (!visible) return [];
    let libres = c.plazas - c.ocupadas;
    {
      const nf = nFijas(s, c.empieza_en);
      const suyas = (reservas ?? []).filter((r) => r.sesion_id === c.id);
      const activas = suyas.filter((r) => r.estado === "reservada");
      const mio = cupo(s, c.empieza_en);
      if (mio === "invitado") libres = Math.min(libres, s.plazas_prueba - activas.filter((r) => r.es_prueba || r.cupo === "invitado").length);
      else {
        const liberadas = suyas.filter((r) => r.cupo === "fija" && (r.estado === "cancelada" || r.estado === "cancelada_tarde")).length;
        const tope = mio === "fija" ? nf : s.plazas - nf + Math.min(liberadas, nf);
        libres = Math.min(libres, tope - activas.filter((r) => r.cupo === mio).length);
      }
    }
    return [{ ...c, libres: Math.max(0, libres) }];
  });
}
