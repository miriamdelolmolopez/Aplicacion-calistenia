"use client";

import Link from "next/link";
import { useState } from "react";
import { Campo } from "../../../ui";
import { Boton } from "../../../Cliente";
import Elegir, { type Opcion } from "../Elegir";
import Matriz from "../Matriz";
import { combinar, SECCIONES, type Permisos } from "../permisos";
import { guardarMiembro } from "../acciones";

const TODO = { ...Object.fromEntries(SECCIONES.map((x) => [x, "editar"])), _clientes: "todos" } as Permisos;

export type DatosMiembro = { id: string; nombre: string; email: string; telefono: string; rol_ids: string[]; accesos: Permisos | null; centros: string[]; clientes: string[]; todos_clientes: boolean; solo_asignados: boolean; da_clases: boolean };

export default function FormMiembro({ m, esSuper, esAdministrador, roles, centros, clientes }: { m: DatosMiembro | null; esSuper: boolean; esAdministrador?: boolean; roles: (Opcion & { permisos: unknown })[]; centros: Opcion[]; clientes: (Opcion & { centros: string[] })[] }) {
  const total = esSuper || !!esAdministrador;
  const [susRoles, setRoles] = useState(m?.rol_ids ?? []);
  const [tocados, setTocados] = useState(false);
  const [lugares, setLugares] = useState(m?.centros ?? []);
  const [todos, setTodos] = useState(m?.todos_clientes ?? false);
  const [solo, setSolo] = useState(m?.solo_asignados ?? false);
  const deRoles = (ids: string[]) => combinar(roles.filter((r) => ids.includes(r.id)).map((r) => r.permisos));
  const permisos = !tocados && m?.accesos ? m.accesos : deRoles(susRoles);
  const deAqui = clientes.filter((c) => c.centros.some((x) => lugares.includes(x)) || m?.clientes.includes(c.id));
  return (
    <form action={guardarMiembro} className="tarifa-form">
      {m && <input type="hidden" name="id" value={m.id} />}
      <Campo n="nombre" t="Nombre *" v={m?.nombre} req />
      <label className="c">Correo electrónico *<input name="email" type="email" defaultValue={m?.email ?? ""} required readOnly={esSuper || esAdministrador} /></label>
      <Campo n="telefono" t="Teléfono" v={m?.telefono} />
      {(esSuper || esAdministrador) && <p className="gris"><small>Su cuenta es de {esSuper ? "Superadmin" : "administrador/a"}: tiene acceso total y el correo no se cambia aquí.</small></p>}
      {esSuper ? <div className="c">Roles<span><span className="pill">Superadmin</span></span></div>
        : <Elegir n="rol_ids" t="Roles" opciones={roles} elegidas={m?.rol_ids} onCambia={(x) => { setRoles(x); setTocados(true); if (x.length) setSolo(deRoles(x)._clientes === "asignados"); }} />}
      <details className="accesos">
        <summary>Personalizar accesos</summary>
        <p className="gris"><small>{total ? "Con acceso total: no se puede recortar." : "Salen los permisos combinados de sus roles. Si cambias alguno, valdrá solo para esta persona."}</small></p>
        <fieldset disabled={total} style={{ border: 0, padding: 0 }}><Matriz key={susRoles.join() + tocados} valores={total ? TODO : permisos} /></fieldset>
      </details>
      <label className="onoff"><input type="checkbox" name="solo_asignados" checked={!total && solo} disabled={total} onChange={(e) => setSolo(e.target.checked)} /><i /> Solo puede ver y gestionar los clientes que tenga asignados</label>
      <Elegir n="centros" t="Ubicaciones asignadas" opciones={centros} elegidas={m?.centros} onCambia={setLugares} />
      <h2>Clientes asignados</h2>
      <label className="onoff"><input type="checkbox" name="todos_clientes" checked={esSuper || todos} disabled={esSuper} onChange={(e) => setTodos(e.target.checked)} /><i /> Todos los clientes de estas ubicaciones</label>
      {!esSuper && !todos && <Elegir n="clientes" t="Elegir clientes" opciones={deAqui} elegidas={m?.clientes} vacio={lugares.length ? "Elegir…" : "Selecciona primero al menos una ubicación"} />}
      <label className="onoff"><input type="checkbox" name="da_clases" defaultChecked={m?.da_clases ?? false} /><i /> Da clases (sale al elegir entrenador/a)</label>
      {!m && <p className="gris"><small>Al crear el miembro se crea su cuenta y se le envía una invitación por correo.</small></p>}
      <div className="botones"><Boton clase="b">{m ? "Guardar" : "Crear"}</Boton><Link className="b x" href="/admin/equipo" scroll={false}>Cancelar</Link></div>
    </form>
  );
}
