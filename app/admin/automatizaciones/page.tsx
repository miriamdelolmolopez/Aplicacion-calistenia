import Link from "next/link";
import { admin } from "@/lib/yo";
import { diaLargo, hora } from "@/lib/dia";
import { describirAccion, describirCondicion, type Regla } from "@/lib/reglasCatalogo";
import { Pestanas } from "../../ui";
import { Boton } from "../../Cliente";
import { tareaHecha } from "./acciones";
import { FIJAS } from "./fijas";
import { ListaAutos, ListaEnvios, type FilaAuto, type FilaEnvio } from "./Listas";

export default async function Automatizaciones({ searchParams }: PageProps<"/admin/automatizaciones">) {
  const { db } = await admin("Automatizaciones");
  const v = (await searchParams).v === "historial" ? "historial" : "lista";
  const [{ data: reglas }, { data: fijas }, { data: ejec }, { data: avisos }, { data: tareas }, { data: tarifas }] = await Promise.all([
    db.from("reglas_automaticas").select("*").order("nombre"),
    db.from("automatizaciones").select("clave, activa").in("clave", Object.keys(FIJAS)),
    db.from("reglas_ejecuciones").select("id, regla_id, user_id, ejecutada_en, resumen").order("ejecutada_en", { ascending: false }).limit(500),
    db.from("avisos_enviados").select("id, tipo, user_id, enviado_en").in("tipo", Object.keys(FIJAS)).order("enviado_en", { ascending: false }).limit(500),
    db.from("reglas_tareas").select("id, user_id, texto").eq("estado", "pendiente").order("creado_en"),
    db.from("tipos_bono").select("id, nombre"),
  ]);
  const ids = [...new Set([...(ejec ?? []), ...(avisos ?? []), ...(tareas ?? [])].map((x) => x.user_id as string))];
  const { data: gente } = ids.length ? await db.from("profiles").select("id, nombre, apellidos, email, telefono").in("id", ids) : { data: [] };
  const persona = new Map((gente ?? []).map((p) => [p.id as string, p]));
  const nombreDe = (id: string) => { const p = persona.get(id); return [p?.nombre, p?.apellidos].filter(Boolean).join(" ") || (p?.email as string) || "Cliente borrado/a"; };
  const misReglas = (reglas ?? []) as Regla[];
  const veces = (k: string) => (ejec ?? []).filter((e) => e.regla_id === k).length + (avisos ?? []).filter((a) => a.tipo === k).length;

  const filas: FilaAuto[] = [
    ...misReglas.map((r) => ({ id: r.id, fija: null, nombre: r.nombre, descripcion: r.descripcion ?? "", activa: r.activa, veces: veces(r.id), resumen: `${r.condiciones.map((c) => describirCondicion(c, (tarifas ?? []) as { id: string; nombre: string }[])).join(" y ")} → ${r.acciones.map(describirAccion).join(", ")}` })),
    ...(fijas ?? []).map((f) => ({ id: f.clave as string, fija: f.clave as string, nombre: FIJAS[f.clave as string].nombre, descripcion: FIJAS[f.clave as string].descripcion, activa: !!f.activa, veces: veces(f.clave as string), resumen: FIJAS[f.clave as string].disparador })),
  ];
  const nombreRegla = new Map(misReglas.map((r) => [r.id, r.nombre]));
  const envio = (id: string, auto: string, user: string, fecha: string, resumen: string): FilaEnvio => ({ id, auto, persona: nombreDe(user), href: `/admin/clientes/${user}`, fecha, cuando: `${diaLargo(fecha)} · ${hora(fecha)}`, resumen });
  const envios: FilaEnvio[] = [
    ...(ejec ?? []).map((e) => envio(e.id as string, nombreRegla.get(e.regla_id as string) ?? "Automatización borrada", e.user_id as string, e.ejecutada_en as string, (e.resumen as string | null) ?? "")),
    ...(avisos ?? []).map((a) => envio(a.id as string, FIJAS[a.tipo as string].nombre, a.user_id as string, a.enviado_en as string, "")),
  ];

  return (
    <>
      <h1>Automatizaciones</h1>
      <Pestanas actual={v} items={[["lista", "Automatizaciones", "/admin/automatizaciones"], ["historial", "Historial", "/admin/automatizaciones?v=historial"]]} />
      {v === "lista" ? (
        <>
          <Link className="b" href="/admin/automatizaciones/nueva" style={{ display: "inline-block", marginBottom: 12 }}>+ Automatización nueva</Link>
          <ListaAutos filas={filas} />
        </>
      ) : (
        <>
          {!!tareas?.length && <h2>Tareas para ti</h2>}
          {(tareas ?? []).map((t) => {
            const tel = String(persona.get(t.user_id as string)?.telefono ?? "").replace(/\D/g, "");
            return (
              <div className="pers" key={t.id as string} style={{ flexWrap: "wrap" }}>
                <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: "block" }}>{nombreDe(t.user_id as string)}</b><small>{t.texto as string}</small></span>
                {tel && <a className="b s" target="_blank" rel="noreferrer" href={`https://wa.me/${tel.length === 9 ? "34" + tel : tel}?text=${encodeURIComponent(t.texto as string)}`}>WhatsApp</a>}
                <form action={tareaHecha}><input type="hidden" name="id" value={t.id as string} /><Boton clase="b x">Hecha</Boton></form>
              </div>
            );
          })}
          <ListaEnvios filas={envios} />
        </>
      )}
    </>
  );
}
