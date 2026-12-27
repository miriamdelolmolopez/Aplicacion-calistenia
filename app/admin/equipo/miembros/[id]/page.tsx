import Lista from "../../page";
import Link from "next/link";
import Ventana from "../../Ventana";
import { notFound } from "next/navigation";
import { admin } from "@/lib/yo";
import { Boton } from "../../../../Cliente";
import { borrarMiembro } from "../../acciones";
import { colorDe, estiloRol, esFijo, type Permisos } from "../../permisos";
import FormMiembro from "../FormMiembro";

export default async function Miembro({ params }: { params: Promise<{ id: string }> }) {
  const { db, duenaId: yo } = await admin("Equipo");
  const { id } = await params;
  const nuevo = id === "nuevo";
  const [{ data: m }, { data: roles }, { data: centros }, { data: enlaces }, { data: clientes }, { data: donde }] = await Promise.all([
    nuevo ? Promise.resolve({ data: null }) : db.from("equipo_miembros").select("*").eq("id", id).eq("creado_por", yo).maybeSingle(),
    db.from("equipo_roles").select("id, nombre, permisos").eq("creado_por", yo).order("nombre"),
    db.from("centros").select("id, nombre").eq("creado_por", yo).eq("activo", true).order("nombre"),
    nuevo ? Promise.resolve({ data: [] }) : db.from("centro_miembros").select("centro_id").eq("miembro_id", id),
    db.from("profiles").select("id, nombre, email").eq("rol", "alumno").order("nombre"),
    db.from("cliente_centros").select("user_id, centros"),
  ]);
  if (!nuevo && !m) notFound();
  const { data: perfil } = m ? await db.from("profiles").select("es_coach").ilike("email", m.email as string).maybeSingle() : { data: null };
  const esSuper = (roles ?? []).some((r) => esFijo(r.permisos) && ((m?.rol_ids as string[] | undefined) ?? []).includes(r.id as string));
  const { data: cuenta } = m ? await db.from("profiles").select("rol").ilike("email", m.email as string).maybeSingle() : { data: null };
  const esAdministrador = !esSuper && cuenta?.rol === "admin";
  return (
    <>
    <Lista />
    <Ventana cerrar="/admin/equipo" titulo={m ? `Editar ${m.nombre}` : "Miembro nuevo"}>
      <FormMiembro esSuper={esSuper} esAdministrador={esAdministrador}
        m={m ? { id: m.id as string, nombre: m.nombre as string, email: m.email as string, telefono: m.telefono as string, rol_ids: m.rol_ids as string[], accesos: m.accesos as Permisos | null, centros: (enlaces ?? []).map((e) => e.centro_id as string), clientes: m.clientes as string[], todos_clientes: !!m.todos_clientes, solo_asignados: !!m.solo_asignados, da_clases: !!perfil?.es_coach } : null}
        roles={(roles ?? []).filter((r) => !esFijo(r.permisos)).map((r) => ({ id: r.id as string, nombre: r.nombre as string, permisos: r.permisos, estilo: estiloRol(colorDe(r.permisos)) }))}
        centros={(centros ?? []).map((c) => ({ id: c.id as string, nombre: c.nombre as string }))}
        clientes={(clientes ?? []).map((c) => ({ id: c.id as string, nombre: (c.nombre as string) || (c.email as string), centros: ((donde ?? []).find((d) => d.user_id === c.id)?.centros as string[] | undefined) ?? [] }))} />
      {m && !esSuper && !esAdministrador && <form action={borrarMiembro} style={{ marginTop: 10 }}><input type="hidden" name="id" value={m.id as string} /><Boton clase="b x ancho" confirma="¿Eliminar a esta persona del equipo?">Eliminar</Boton></form>}
    </Ventana>
    </>
  );
}
