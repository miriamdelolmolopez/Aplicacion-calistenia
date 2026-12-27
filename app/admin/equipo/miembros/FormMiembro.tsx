"use client";

import { useState } from "react";
import { Campo } from "../../../ui";
import { Boton } from "../../../Cliente";
import Elegir, { type Opcion } from "../Elegir";
import Matriz from "../Matriz";
import { combinar, type Permisos } from "../permisos";
import { guardarMiembro } from "../acciones";

export type DatosMiembro = { id: string; nombre: string; email: string; telefono: string; rol_ids: string[]; accesos: Permisos | null; centros: string[]; clientes: string[]; todos_clientes: boolean; solo_asignados: boolean; da_clases: boolean };

export default function FormMiembro({ m, esSuper, esAdministrador, roles, centros, clientes }: { m: DatosMiembro | null; esSuper: boolean; esAdministrador?: boolean; roles: (Opcion & { permisos: unknown })[]; centros: Opcion[]; clientes: (Opcion & { centros: string[] })[] }) {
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
      <Campo n="nombre" t="Nombre" v={m?.nombre} req />
      {esSuper || esAdministrador ? <p className="gris">{m?.email} · {esSuper ? "Superadmin" : "Administrador/a"}: acceso total, no se cambia aquí.</p> : <Campo n="email" t="Correo electrónico" type="email" v={m?.email} req />}
      <Campo n="telefono" t="Teléfono" v={m?.telefono} />
      {!esSuper && !esAdministrador && (
        <>
          <Elegir n="rol_ids" t="Roles" opciones={roles} elegidas={m?.rol_ids} onCambia={(x) => { setRoles(x); setTocados(true); if (x.length) setSolo(deRoles(x)._clientes === "asignados"); }} />
          <details className="accesos">
            <summary>Personalizar accesos</summary>
            <p className="gris"><small>Salen los permisos combinados de sus roles. Si cambias alguno, valdrá solo para esta persona.</small></p>
            <Matriz key={susRoles.join() + tocados} valores={permisos} />
          </details>
          <label className="onoff"><input type="checkbox" name="solo_asignados" checked={solo} onChange={(e) => setSolo(e.target.checked)} /><i /> Solo puede ver y gestionar los clientes que tenga asignados</label>
        </>
      )}
      <label className="onoff"><input type="checkbox" name="da_clases" defaultChecked={m?.da_clases ?? false} /><i /> Da clases (sale al elegir entrenador/a)</label>
      <Elegir n="centros" t="Ubicaciones asignadas" opciones={centros} elegidas={m?.centros} onCambia={setLugares} />
      {!esSuper && !esAdministrador && (
        <>
          <h2>Clientes asignados</h2>
          <label className="onoff"><input type="checkbox" name="todos_clientes" checked={todos} onChange={(e) => setTodos(e.target.checked)} /><i /> Todos los clientes de estas ubicaciones</label>
          {!todos && <Elegir n="clientes" t="Elegir clientes" opciones={deAqui} elegidas={m?.clientes} vacio={lugares.length ? "Elegir…" : "Selecciona primero al menos una ubicación"} />}
        </>
      )}
      {!m && <p className="gris"><small>Al crear el miembro se crea su cuenta y se le envía una invitación por correo.</small></p>}
      <Boton clase="b ancho">{m ? "Guardar" : "Crear"}</Boton>
    </form>
  );
}
