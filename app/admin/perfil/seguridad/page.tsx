import Link from "next/link";
import { admin } from "@/lib/yo";
import { Atras, Fila, Lista } from "../../../ui";
import { Boton } from "../../../Cliente";
import { accesos } from "../acciones";

export default async function Seguridad() {
  const { db } = await admin();
  const { data: registro } = await db.from("ajustes").select("valor").eq("clave", "registro_abierto").maybeSingle();
  const abierto = String(registro?.valor ?? "true") === "true";
  const { count: borrados } = await db.from("solicitudes_borrado").select("id", { count: "exact", head: true }).eq("atendida", false);
  return (
    <>
      <Atras href="/admin/perfil" t="Mi perfil" />
      <h1>Seguridad</h1>
      <h2>Tu cuenta</h2>
      <Lista><Fila t="Cambiar contraseña" href="/perfil/contrasena" /></Lista>
      <h2>Registro</h2>
      <Lista><Fila t="Registro abierto" s={abierto ? "Cualquiera puede registrarse" : "Solo entra quien tú das de alta"} d={<form action={accesos}><input type="hidden" name="que" value={abierto ? "registro_no" : "registro_si"} /><Boton clase={"interruptor" + (abierto ? " on" : "")} etiqueta={abierto ? "Registro abierto: pulsa para cerrarlo" : "Registro cerrado: pulsa para abrirlo"}><i /></Boton></form>} /></Lista>
      <h2>Copia de seguridad</h2>
      <Lista><Fila t="Descargar todos los datos" s="Guárdala en un sitio seguro: lleva datos personales." d={<a className="b s" href="/admin/ajustes/copia" download>Descargar</a>} /></Lista>
      <h2>Protección de datos</h2>
      <Lista><Fila t="Solicitudes de borrado" href="/admin/ajustes/borrados" d={borrados ? <span className="pill mal">{borrados}</span> : undefined} /></Lista>
      <p><Link className="atras" href="/admin/perfil">Volver</Link></p>
    </>
  );
}
