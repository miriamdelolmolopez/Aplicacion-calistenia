import { admin } from "@/lib/yo";
import { nombreMusculo, nombreTipo, MUSCULOS, TIPOS } from "@/lib/ejercicios";
import { DIFICULTADES_NUEVAS, fechaCorta, minutosDe, nombreDificultad } from "@/lib/entrenamiento";
import { Pestanas } from "../../ui";
import Tabla, { type FilaTabla } from "./Tabla";
import { aSesion } from "./datos";
import { duplicarEjercicio, duplicarRutina, eliminarEjercicio, eliminarRutina } from "./acciones";

export default async function Entrenamiento({ searchParams }: PageProps<"/admin/entreno">) {
  const { db } = await admin("Entrenamiento");
  const sp = await searchParams;
  const v = sp.v === "sesiones" ? "sesiones" : sp.v === "ejercicios" ? "ejercicios" : "rutinas";
  const cabecera = (
    <>
      <h1>Entrenamiento</h1>
      <Pestanas actual={v} items={[["rutinas", "Rutinas", "/admin/entreno"], ["sesiones", "Sesiones", "/admin/entreno?v=sesiones"], ["ejercicios", "Ejercicios", "/admin/entreno?v=ejercicios"]]} />
    </>
  );

  if (v === "rutinas") {
    const { data } = await db.from("rutinas").select("id, nombre, etiquetas, creado_en, rutina_sesiones(id, archivada)").eq("clase", "programa").is("user_id", null).neq("estado", "historial").order("nombre");
    const filas: FilaTabla[] = (data ?? []).map((r) => ({
      id: r.id, href: `/admin/entreno/${r.id}`, nombre: r.nombre, creado: fechaCorta(r.creado_en),
      etiquetas: r.etiquetas ?? [], celdas: { sesiones: String(r.rutina_sesiones.filter((s) => !s.archivada).length) },
      filtros: { etiqueta: r.etiquetas ?? [] },
    }));
    return <>{cabecera}<Tabla
      crear={{ tipo: "form", texto: "+ Rutina nueva", clase: "programa", etiqueta: "Nombre de la rutina" }}
      columnas={[{ k: "nombre", t: "Nombre" }, { k: "etiquetas", t: "Etiquetas" }, { k: "sesiones", t: "Sesiones" }, { k: "creado", t: "Creación" }]}
      filtros={[{ k: "etiqueta", t: "Etiqueta", opciones: [...new Set(filas.flatMap((f) => f.etiquetas))].sort().map((x) => [x, x]) }]}
      filas={filas} duplicar={duplicarRutina} eliminar={eliminarRutina} vacio="Todavía no hay rutinas" /></>;
  }

  if (v === "sesiones") {
    const { data: tipos } = await db.from("ejercicios").select("id, tipo").limit(3000);
    const tipoDe = new Map((tipos ?? []).map((t) => [t.id as string, t.tipo as string]));
    const { data } = await db.from("rutinas").select("id, nombre, creado_en, rutina_sesiones(id, nombre, nota, orden, archivada, secciones, etiquetas, rutina_items(id, ejercicio_id, orden, series, reps_min, reps_max, segundos_min, segundos_max, peso_kg, distancia_m, descanso_seg, nota, grupo, seccion, columnas, series_detalle, alternativas))").eq("clase", "entrenamiento").is("user_id", null).order("nombre");
    const filas: FilaTabla[] = (data ?? []).map((r) => {
      const s = r.rutina_sesiones[0] ? aSesion(r.rutina_sesiones[0] as never, tipoDe) : null;
      return {
        id: r.id, href: `/admin/entreno/sesion/${r.id}`, nombre: r.nombre, creado: fechaCorta(r.creado_en), etiquetas: s?.etiquetas ?? [],
        celdas: { duracion: s?.items.length ? `${minutosDe(s.items)} min` : "—", ejercicios: String(s?.items.length ?? 0) }, filtros: { etiqueta: s?.etiquetas ?? [] },
      };
    });
    return <>{cabecera}<Tabla
      crear={{ tipo: "form", texto: "+ Sesión nueva", clase: "entrenamiento", etiqueta: "Nombre de la sesión" }}
      columnas={[{ k: "nombre", t: "Nombre", fecha: true }, { k: "duracion", t: "Duración" }, { k: "ejercicios", t: "Ejercicios" }, { k: "etiquetas", t: "Etiquetas" }]}
      filtros={[{ k: "etiqueta", t: "Etiqueta", opciones: [...new Set(filas.flatMap((f) => f.etiquetas))].sort().map((x) => [x, x]) }]}
      filas={filas} duplicar={duplicarRutina} eliminar={eliminarRutina} vacio="Todavía no hay sesiones" /></>;
  }

  const { data } = await db.from("ejercicios").select("id, nombre, tipo, dificultad, etiquetas, creado_en, ejercicio_musculos(musculo, rol), ejercicio_materiales(materiales(nombre))").eq("activo", true).order("nombre").limit(3000);
  const filas: FilaTabla[] = ((data ?? []) as unknown as { id: string; nombre: string; tipo: string; dificultad: string | null; etiquetas: string[] | null; creado_en: string; ejercicio_musculos: { musculo: string; rol: string }[]; ejercicio_materiales: { materiales: { nombre: string } | null }[] }[]).map((e) => {
    const p = e.ejercicio_musculos.find((m) => m.rol === "principal")?.musculo;
    return {
      id: e.id, href: `/admin/entreno/ejercicio/${e.id}`, nombre: e.nombre, creado: fechaCorta(e.creado_en), etiquetas: e.etiquetas ?? [],
      celdas: { musculo: p ? nombreMusculo(p) : "—", dificultad: nombreDificultad(e.dificultad) || "—", tipo: nombreTipo(e.tipo) },
      filtros: { etiqueta: e.etiquetas ?? [], musculo: e.ejercicio_musculos.map((m) => m.musculo), dificultad: e.dificultad ? [e.dificultad] : [], tipo: [e.tipo], material: e.ejercicio_materiales.flatMap((m) => m.materiales?.nombre ?? []) },
    };
  });
  return <>{cabecera}<Tabla
    crear={{ tipo: "enlace", texto: "+ Ejercicio nuevo", href: "/admin/entreno/ejercicio/nuevo" }}
    columnas={[{ k: "nombre", t: "Nombre", fecha: true }, { k: "etiquetas", t: "Etiquetas" }, { k: "musculo", t: "Músculo primario" }, { k: "dificultad", t: "Dificultad" }, { k: "tipo", t: "Tipo" }]}
    filtros={[
      { k: "musculo", t: "Músculo", opciones: MUSCULOS.map((m) => [m.valor, m.es]) },
      { k: "dificultad", t: "Dificultad", opciones: DIFICULTADES_NUEVAS.map((d) => [d.valor, d.es]) },
      { k: "tipo", t: "Tipo", opciones: TIPOS.map((t) => [t.valor, t.es]) },
      { k: "material", t: "Material", opciones: [...new Set(filas.flatMap((f) => f.filtros.material ?? []))].sort().map((x) => [x, x]) },
      { k: "etiqueta", t: "Etiqueta", opciones: [...new Set(filas.flatMap((f) => f.etiquetas))].sort().map((x) => [x, x]) },
    ]}
    filas={filas} duplicar={duplicarEjercicio} eliminar={eliminarEjercicio} vacio="Todavía no hay ejercicios" /></>;
}
