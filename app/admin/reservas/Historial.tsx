import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { diaLargo, hora } from "@/lib/dia";
import { seccionDe } from "@/lib/secciones";
import { Lista, Fila } from "../../ui";
import Visto from "./Visto";

type Persona = { nombre: string | null; apellidos: string | null; email: string | null } | null;
type Clase = { empieza_en: string; tipos_clase: { nombre: string } | null } | null;
type R = { id: string; user_id: string; creado_en: string; cancelada_en: string | null; estado: string; cupo: string | null; quitada_por: string | null; profiles: Persona; sesiones_clase: Clase };
type Hecho = { clave: string; cuando: string; texto: string; detalle: string; persona?: string; nombre: string; tipo?: "admin_reserva" | "admin_cancelacion"; nuevo?: boolean };

const nombreDe = (p: Persona) => [p?.nombre, p?.apellidos].filter(Boolean).join(" ") || p?.email || "Alguien";
const claseDe = (c: Clase) => (c ? `${c.tipos_clase?.nombre ?? "Clase"}, ${diaLargo(c.empieza_en)} a las ${hora(c.empieza_en)}` : "");

// Todo lo que ha pasado con las reservas, lo más reciente arriba. Lo que aún no habías visto sale marcado.
export default async function Historial({ yo }: { yo: string }) {
  const db = createAdminClient();
  const columnas = "id, user_id, creado_en, cancelada_en, estado, cupo, quitada_por, profiles!reservas_user_id_fkey(nombre, apellidos, email), sesiones_clase(empieza_en, tipos_clase(nombre))";
  const [altas, bajas, esperas, avisos] = await Promise.all([
    db.from("reservas").select(columnas).order("creado_en", { ascending: false }).limit(150),
    db.from("reservas").select(columnas).not("cancelada_en", "is", null).order("cancelada_en", { ascending: false }).limit(150),
    db.from("lista_espera").select("id, user_id, creado_en, profiles(nombre, apellidos, email), sesiones_clase(empieza_en, tipos_clase(nombre))").order("creado_en", { ascending: false }).limit(50),
    db.from("notificaciones").select("id, tipo, titulo, cuerpo, enlace, creada_en").eq("user_id", yo).eq("leida", false).order("creada_en", { ascending: false }).limit(100),
  ]);
  const hechos: Hecho[] = [];
  for (const r of (altas.data ?? []) as unknown as R[]) {
    hechos.push({ clave: "a" + r.id, cuando: r.creado_en, texto: r.cupo === "fija" ? "Apuntado/a por plaza fija" : "Reservó", detalle: claseDe(r.sesiones_clase), persona: r.user_id, nombre: nombreDe(r.profiles), tipo: "admin_reserva" });
  }
  for (const r of (bajas.data ?? []) as unknown as R[]) {
    const texto = r.estado === "cancelada_clase" ? "Se canceló la clase" : r.quitada_por && r.quitada_por !== r.user_id ? "Se le quitó de la clase" : r.estado === "cancelada_tarde" ? "Canceló fuera de plazo" : "Canceló";
    hechos.push({ clave: "b" + r.id, cuando: r.cancelada_en!, texto, detalle: claseDe(r.sesiones_clase), persona: r.user_id, nombre: nombreDe(r.profiles), tipo: "admin_cancelacion" });
  }
  for (const e of (esperas.data ?? []) as unknown as { id: string; user_id: string; creado_en: string; profiles: Persona; sesiones_clase: Clase }[]) {
    hechos.push({ clave: "e" + e.id, cuando: e.creado_en, texto: "Se apuntó a la lista de espera", detalle: claseDe(e.sesiones_clase), persona: e.user_id, nombre: nombreDe(e.profiles) });
  }
  // Cada aviso sin ver se señala en lo que anuncia; si no corresponde a ninguno, sale como una línea más.
  const sinVer = (avisos.data ?? []).filter((n) => seccionDe(n.tipo, n.enlace) === "/admin/reservas");
  for (const n of sinVer) {
    const h = hechos.find((x) => !x.nuevo && x.tipo === n.tipo && n.titulo.includes(x.nombre) && Math.abs(Date.parse(x.cuando) - Date.parse(n.creada_en)) < 120_000);
    if (h) h.nuevo = true;
    else hechos.push({ clave: "n" + n.id, cuando: n.creada_en, texto: n.titulo, detalle: n.cuerpo ?? "", nombre: "", nuevo: true });
  }
  hechos.sort((a, b) => Date.parse(b.cuando) - Date.parse(a.cuando));
  return (
    <>
      {sinVer.length > 0 && <Visto />}
      <Lista vacio="Todavía no ha pasado nada">
        {hechos.slice(0, 200).map((h) => (
          <Fila key={h.clave}
            t={h.persona ? <Link href={`/admin/clientes/${h.persona}?v=reservas`}>{h.nombre} · {h.texto}</Link> : h.texto}
            s={[h.detalle, `${diaLargo(h.cuando)} a las ${hora(h.cuando)}`].filter(Boolean).join(" · ")}
            d={h.nuevo ? <i className="cuenta-lead">1</i> : undefined} />
        ))}
      </Lista>
    </>
  );
}
