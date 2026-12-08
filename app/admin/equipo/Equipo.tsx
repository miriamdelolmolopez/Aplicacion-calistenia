"use client";

import { useActionState, useEffect, useState } from "react";
import Avatar from "../../Avatar";
import Icono from "../../Icono";
import type { Estado } from "../acciones";
import styles from "../admin.module.css";
import Buscador from "../comunes/Buscador";
import comunes from "../comunes/comunes.module.css";
import Desplegable from "../comunes/Desplegable";
import Nuevo from "../comunes/Nuevo";
import PanelCompleto from "../comunes/PanelCompleto";
import s from "../seguimiento/seguimiento.module.css";
import { useEnvio } from "../useEnvio";
import { activarMiembro, borrarRol, crearMiembro, crearRol, duplicarRol } from "./acciones";
import { colorDeEquipo, EditorColores } from "./colores";
import { Etiquetas, useColumnas } from "./columnas";
import e2 from "./equipo.module.css";
import ClientesDe from "./ClientesDe";
import MenuAcciones from "./MenuAcciones";
import Pila from "./Pila";
import { iguales, limpiarPermisos, modulosActivos, NIVELES, SECCIONES, type Miembro, type Permisos, type Rol } from "./permisos";

export type Cliente = { id: string; nombre: string; foto?: string | null; email?: string; tipo?: string; todos?: boolean; centros?: string[]; color?: string; activo?: boolean };

function useCerrarAlGuardar(estado: Estado, cerrar: () => void) {
  useEffect(() => {
    if (!estado.mensaje || estado.enlace) return; // con enlace de acceso se queda abierto para poder copiarlo
    const t = setTimeout(cerrar, 800);
    return () => clearTimeout(t);
  }, [estado, cerrar]);
}

function Mensajes({ estado }: { estado: Estado }) {
  return (
    <>
      {estado.error && (
        <p className={styles.error} role="alert">
          {estado.error}
        </p>
      )}
      {estado.mensaje && (
        <p className={styles.aviso} role="status">
          {estado.mensaje}
        </p>
      )}
      {estado.enlace && (
        <p className={styles.aviso}>
          <input readOnly value={estado.enlace} onFocus={(e) => e.currentTarget.select()} style={{ width: "100%" }} aria-label="Enlace de acceso" />
        </p>
      )}
    </>
  );
}

// Matriz de permisos: una fila por módulo y una columna por nivel.
function SoloAsignados({ valor, alCambiar }: { valor: Permisos; alCambiar: (p: Permisos) => void }) {
  return (
      <label className={styles.casilla}>
        <input type="checkbox" checked={valor._clientes === "asignados"} onChange={(e) => alCambiar({ ...valor, _clientes: e.target.checked ? "asignados" : "todos" })} />
        <span>Solo puede ver y gestionar los clientes que tenga asignados directamente</span>
      </label>
  );
}

// Matriz de permisos: una fila por módulo y una columna por nivel.
function Matriz({ valor, alCambiar }: { valor: Permisos; alCambiar: (p: Permisos) => void }) {
  return (
      <div className={e2.matriz}>
        <span>Módulo</span>
        {NIVELES.map((n) => (
          <span key={n.valor}>{n.texto}</span>
        ))}
        {SECCIONES.map((m) => (
          <div key={m} role="radiogroup" aria-label={m} style={{ display: "contents" }}>
            <span className={e2.modulo}>{m}</span>
            {NIVELES.map((n) => (
              <input key={n.valor} type="radio" name={`permiso-${m}`} aria-label={`${m}: ${n.texto}`} checked={valor[m] === n.valor} onChange={() => alCambiar({ ...valor, [m]: n.valor })} />
            ))}
          </div>
        ))}
      </div>
  );
}

function FormRol({ rol, cerrar }: { rol?: Rol; cerrar: () => void }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(crearRol, {});
  const { ref, alEnviar } = useEnvio(accion, estado, !rol);
  const [permisos, setPermisos] = useState<Permisos>(() => limpiarPermisos(rol?.permisos));
  useCerrarAlGuardar(estado, cerrar);
  return (
    <form ref={ref} onSubmit={alEnviar} className={styles.tarjeta}>
      {rol && <input type="hidden" name="id" value={rol.id} />}
      <div className={styles.campo}>
        <label htmlFor="rol-nombre">Nombre del rol</label>
        <input id="rol-nombre" name="nombre" required maxLength={60} defaultValue={rol?.nombre ?? ""} />
      </div>
      <div className={styles.campo}>
        <label htmlFor="rol-desc">Descripción corta</label>
        <input id="rol-desc" name="descripcion" maxLength={200} defaultValue={rol?.descripcion ?? ""} />
      </div>
      <input type="hidden" name="permisos" value={JSON.stringify(permisos)} />
      <SoloAsignados valor={permisos} alCambiar={setPermisos} />
      <Matriz valor={permisos} alCambiar={setPermisos} />
      <Mensajes estado={estado} />
      <button type="submit" className={styles.boton} disabled={pendiente}>
        {rol ? "Guardar" : "Crear"}
      </button>
    </form>
  );
}

const esDe = (c: Cliente, centros: string[]) => (c.todos && centros.length > 0) || !!c.centros?.some((x) => centros.includes(x));

function FormMiembro({ miembro: m, roles, clientes, centros, cerrar }: { miembro?: Miembro; roles: Rol[]; clientes: Cliente[]; centros: Cliente[]; cerrar: () => void }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(crearMiembro, {});
  const { ref, alEnviar } = useEnvio(accion, estado, !m);
  const [rol, setRol] = useState(m?.rol_id ?? "");
  const [propios, setPropios] = useState<Permisos | null>(() => (m?.accesos ? limpiarPermisos(m.accesos) : null));
  const [suyos, setSuyos] = useState<string[]>(m?.centros ?? []);
  const [todos, setTodos] = useState(!!m?.todos_clientes);
  useCerrarAlGuardar(estado, cerrar);
  const delRol = limpiarPermisos(roles.find((r) => r.id === rol)?.permisos);
  const deSusCentros = clientes.filter((c) => esDe(c, suyos));
  return (
    <form ref={ref} onSubmit={alEnviar} className={styles.tarjeta}>
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className={styles.campo}>
        <label htmlFor="mi-nombre">Nombre</label>
        <input id="mi-nombre" name="nombre" required maxLength={80} defaultValue={m?.nombre ?? ""} />
      </div>
      <div className={styles.campo}>
        <label htmlFor="mi-email">Correo electrónico</label>
        <input id="mi-email" name="email" type="email" required maxLength={160} defaultValue={m?.email ?? ""} />
      </div>
      <div className={styles.campo}>
        <label htmlFor="mi-tel">Teléfono</label>
        <input id="mi-tel" name="telefono" type="tel" maxLength={30} defaultValue={m?.telefono ?? ""} />
      </div>
      <Desplegable
        etiqueta="Rol base"
        nombre="rol_id"
        unico
        opciones={[{ id: "", nombre: "Sin rol" }, ...roles.map((r) => ({ id: r.id, nombre: r.nombre }))]}
        inicial={[rol]}
        alCambiar={([nuevo = ""]) => {
          setRol(nuevo);
          setPropios(null);
        }}
      />
      {roles.length === 0 && <span className={styles.ayuda}>Todavía no hay roles: se crean en la pestaña «Roles y permisos».</span>}
      <details className={e2.acordeon}>
        <summary>Personalizar accesos</summary>
        <p className={styles.ayuda}>Salen los del rol. Si cambias alguno, valdrá solo para esta persona.</p>
        <Matriz valor={propios ?? delRol} alCambiar={setPropios} />
        {propios && (
          <button type="button" className={e2.enlace} onClick={() => setPropios(null)}>
            Volver a los del rol
          </button>
        )}
      </details>
      <SoloAsignados valor={propios ?? delRol} alCambiar={setPropios} />
      <input type="hidden" name="accesos" value={propios && !iguales(propios, delRol) ? JSON.stringify(propios) : ""} />
      <Desplegable etiqueta="Ubicaciones asignadas" nombre="centros" opciones={centros.filter((c) => c.activo !== false || suyos.includes(c.id))} inicial={m?.centros} alCambiar={setSuyos} vacio="Todavía no hay ubicaciones: se crean en la pestaña «Ubicaciones»." />
      <fieldset className={styles.grupo}>
        <legend>Clientes asignados</legend>
        <label className={styles.casilla}>
          <input type="checkbox" name="todos_clientes" disabled={suyos.length === 0} checked={todos && suyos.length > 0} onChange={(e) => setTodos(e.target.checked)} />
          <span>Todos los clientes de estas ubicaciones</span>
        </label>
        {(!todos || suyos.length === 0) && (
          <Desplegable etiqueta="Elegir clientes" nombre="clientes" opciones={deSusCentros} inicial={m?.clientes} vacio="No hay clientes en esas ubicaciones." apagado={suyos.length === 0 ? "Selecciona primero al menos una ubicación" : undefined} />
        )}
      </fieldset>
      <label className={styles.casilla}>
        <input type="checkbox" name="da_clases" defaultChecked={!!m?.da_clases} />
        <span>Da clases (saldrá al elegir quién da cada clase)</span>
      </label>
      {!m && <p className={styles.ayuda}>Si marcas «Da clases», se crea su cuenta de entrenador/a y se le envía un correo para elegir su contraseña. Si no, solo se guarda la ficha.</p>}
      <Mensajes estado={estado} />
      <button type="submit" className={styles.boton} disabled={pendiente}>
        {m ? "Guardar" : "Crear"}
      </button>
    </form>
  );
}

export function ListaMiembros({ miembros, roles, clientes, centros }: { miembros: Miembro[]; roles: Rol[]; clientes: Cliente[]; centros: Cliente[] }) {
  const [busqueda, setBusqueda] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const [viendo, setViendo] = useState<string | null>(null);
  const abierto = miembros.find((m) => m.id === editando);
  const mirado = miembros.find((m) => m.id === viendo);
  const visibles = miembros.filter((m) => `${m.nombre} ${m.email}`.toLowerCase().includes(busqueda.trim().toLowerCase()));
  const rolDe = (m: Miembro) => roles.find((r) => r.id === m.rol_id);
  const nombreRol = (m: Miembro) => rolDe(m)?.nombre ?? "Sin rol";
  const susCentros = (m: Miembro) => centros.filter((c) => m.centros.includes(c.id)).map((c) => c.nombre);
  const susClientes = (m: Miembro) => clientes.filter((c) => (m.todos_clientes ? esDe(c, m.centros) : m.clientes.includes(c.id)));
  const estadoDe = (m: Miembro) => (m.activo === false ? "Desactivado" : "Invitación pendiente");
  const colorRol = (t: string) => colorDeEquipo(roles.find((r) => r.nombre === t));
  const colorCentro = (t: string) => colorDeEquipo(centros.find((c) => c.nombre === t));
  const { filas, cabeceras, ventana, celdas } = useColumnas(visibles, [
    { clave: "miembro", titulo: "Miembro", descripcion: "Nombre y correo.", filtro: "texto", valores: (m) => [m.nombre, m.email] },
    { clave: "rol", titulo: "Rol", descripcion: "El rol que tiene en el equipo.", filtro: "opciones", valores: (m) => [nombreRol(m)], editor: <EditorColores tabla="equipo_roles" items={roles} /> },
    { clave: "centros", titulo: "Ubicaciones asignadas", descripcion: "Las ubicaciones en las que trabaja.", filtro: "opciones", valores: susCentros, editor: <EditorColores tabla="centros" items={centros} /> },
    { clave: "clientes", titulo: "Clientes asignados", descripcion: "Cuántos clientes lleva.", filtro: "opciones", valores: (m) => [String(susClientes(m).length)] },
    { clave: "estado", titulo: "Estado", descripcion: "Si ya puede entrar.", filtro: "opciones", valores: (m) => [estadoDe(m)] },
  ], "equipo-columnas-miembros");
  return (
    <section className={styles.tarjeta}>
      <div>
        <div className={comunes.barra}>
          <Nuevo titulo="Nuevo miembro" render={(cerrar) => <FormMiembro roles={roles} clientes={clientes} centros={centros} cerrar={cerrar} />} />
        </div>
        <div style={{ display: "flex", marginBottom: 14 }}>
          <Buscador valor={busqueda} alCambiar={setBusqueda} placeholder="Buscar miembro…" />
        </div>
        <table className={s.tabla}>
          <thead>
            <tr>
              {cabeceras}
              <th aria-label="Acciones" />
            </tr>
          </thead>
          <tbody>
            {filas.map((m) => {
              const suyos = susCentros(m);
              const activos = centros.filter((c) => c.activo !== false).length;
              const suyosClientes = susClientes(m);
              return (
                <tr key={m.id} className={e2.fila} onClick={() => setEditando(m.id)}>
                  {celdas({
                    miembro: (
                      <td>
                        <span className={e2.persona}>
                          <Avatar nombre={m.nombre} tamano={30} />
                          <span>
                            <button type="button" className={e2.enlace}>
                              {m.nombre}
                            </button>
                            <small>{m.email}</small>
                          </span>
                        </span>
                      </td>
                    ),
                    rol: (
                      <td>
                        <span className={e2.etiquetas}>
                          {rolDe(m) ? <Etiquetas de={[nombreRol(m)]} color={colorRol} /> : <span className={`${e2.etiqueta} ${e2.sinRol}`}>Sin rol</span>}
                          {rolDe(m) && m.accesos && !iguales(m.accesos, rolDe(m)?.permisos) && <Etiquetas de={["Personalizado"]} color={() => "gris"} />}
                        </span>
                      </td>
                    ),
                    centros: (
                      <td>
                        {suyos.length > 1 ? (
                          <span title={suyos.join(", ")}>
                            <Etiquetas de={[suyos.length >= activos ? `Todas (${suyos.length})` : `${suyos.length} ubicaciones`]} />
                          </span>
                        ) : (
                          <Etiquetas de={suyos} color={colorCentro} />
                        )}
                      </td>
                    ),
                    clientes: (
                      <td onClick={(ev) => ev.stopPropagation()}>
                        <button type="button" className={e2.recuento} onClick={() => setViendo(m.id)}>
                          <Pila personas={suyosClientes} uno="alumno" varios="alumnos" />
                        </button>
                      </td>
                    ),
                    estado: (
                      <td>
                        <Etiquetas de={[estadoDe(m)]} color={() => (m.activo === false ? "gris" : "ambar")} />
                      </td>
                    ),
                  })}
                  <td>
                    <MenuAcciones
                      nombre={m.nombre}
                      acciones={[
                        { texto: "Editar miembro y permisos", hacer: () => setEditando(m.id) },
                        { texto: "Reenviar invitación (aún no disponible)" },
                        m.activo === false
                          ? { texto: "Activar", hacer: () => activarMiembro(m.id, true) }
                          : { texto: "Desactivar", peligro: true, hacer: () => activarMiembro(m.id, false) },
                      ]}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {miembros.length === 0 && <p className={styles.ayuda}>Todavía no hay nadie en el equipo.</p>}
      </div>
      {abierto && (
        <PanelCompleto titulo={`Editar ${abierto.nombre}`} cerrar={() => setEditando(null)}>
          <FormMiembro miembro={abierto} roles={roles} clientes={clientes} centros={centros} cerrar={() => setEditando(null)} />
        </PanelCompleto>
      )}
      {mirado && (
        <PanelCompleto titulo={`Clientes de ${mirado.nombre}`} cerrar={() => setViendo(null)}>
          <ClientesDe
            miembroId={mirado.id}
            asignados={susClientes(mirado)}
            disponibles={clientes.filter((c) => esDe(c, mirado.centros) && !susClientes(mirado).some((x) => x.id === c.id))}
            ubicaciones={centros}
            sinUbicacion={mirado.centros.length === 0}
          />
        </PanelCompleto>
      )}
      {ventana}
    </section>
  );
}

// Azul suave: puede editar. Gris: solo ver. Si son muchos, tres y un contador con el resto.
function Accesos({ permisos }: { permisos: Permisos }) {
  const p = limpiarPermisos(permisos);
  const edita = (m: string) => p[m] === "editar";
  const modulos = modulosActivos(p).sort((a, b) => Number(edita(b)) - Number(edita(a)));
  if (modulos.length === 0) return <>—</>;
  if (modulos.length === SECCIONES.length && modulos.every(edita)) return (
    <span className={`${e2.etiqueta} ${e2.edita} ${e2.conIcono}`}>
      Todos los módulos <Icono nombre="editar" tamano={12} />
    </span>
  );
  const a = modulos.length > 4 ? modulos.slice(0, 3) : modulos;
  const resto = modulos.slice(a.length);
  return (
    <span className={e2.accesos}>
      {a.map((m) => (
        <span key={m} className={`${e2.etiqueta} ${e2.conIcono} ${edita(m) ? e2.edita : e2.ve}`} title={edita(m) ? "Edición completa" : "Solo ver"}>
          {m} <Icono nombre={edita(m) ? "editar" : "ojo"} tamano={12} />
        </span>
      ))}
      {resto.length > 0 && (
        <span className={`${e2.etiqueta} ${e2.ve}`} title={resto.map((m) => `${m} (${edita(m) ? "edición" : "solo ver"})`).join(", ")}>
          +{resto.length} más
        </span>
      )}
    </span>
  );
}

export function ListaRoles({ roles, usos }: { roles: Rol[]; usos: Record<string, { id: string; nombre: string }[]> }) {
  const [busqueda, setBusqueda] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const abierto = roles.find((r) => r.id === editando);
  const visibles = roles.filter((r) => r.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()));
  const { filas, cabeceras, ventana, celdas } = useColumnas(visibles, [
    { clave: "rol", titulo: "Nombre del rol", descripcion: "Nombre y descripción del rol.", filtro: "texto", valores: (r) => [r.nombre, r.descripcion ?? ""] },
    { clave: "accesos", titulo: "Accesos", descripcion: "Módulos a los que llega.", filtro: "opciones", valores: (r) => modulosActivos(r.permisos) },
    { clave: "miembros", titulo: "Miembros", descripcion: "Cuántas personas tienen este rol.", filtro: "opciones", valores: (r) => [String(usos[r.id]?.length ?? 0)] },
  ], "equipo-columnas-roles");
  return (
    <section className={styles.tarjeta}>
      <div>
        <div className={comunes.barra}>
          <Nuevo titulo="Nuevo rol" render={(cerrar) => <FormRol cerrar={cerrar} />} />
        </div>
        <div style={{ display: "flex", marginBottom: 14 }}>
          <Buscador valor={busqueda} alCambiar={setBusqueda} placeholder="Buscar rol…" />
        </div>
        <table className={s.tabla}>
          <thead>
            <tr>
              {cabeceras}
              <th aria-label="Acciones" />
            </tr>
          </thead>
          <tbody>
            {filas.map((r) => {
              return (
                <tr key={r.id} className={r.fijo ? undefined : e2.fila} onClick={() => !r.fijo && setEditando(r.id)}>
                  {celdas({
                    rol: (
                      <td className={e2.doble}>
                        <button type="button" className={e2.enlace}>
                          {r.nombre}
                        </button>
                        <small>{r.descripcion}</small>
                      </td>
                    ),
                    accesos: (
                      <td>
                        <Accesos permisos={r.permisos} />
                      </td>
                    ),
                    miembros: (
                      <td>
                        <Pila personas={usos[r.id] ?? []} uno="miembro" varios="miembros" />
                      </td>
                    ),
                  })}
                  <td>
                    {r.fijo ? (
                      <span className={e2.candado} title="Rol fijo: no se puede cambiar ni borrar">
                        <Icono nombre="candado" tamano={16} />
                      </span>
                    ) : (
                    <MenuAcciones
                      nombre={r.nombre}
                      acciones={[
                        { texto: "Editar permisos", hacer: () => setEditando(r.id) },
                        { texto: "Duplicar rol", hacer: () => duplicarRol(r.id) },
                        { texto: "Eliminar", peligro: true, hacer: async () => (window.confirm(`¿Eliminar el rol «${r.nombre}»?`) ? borrarRol(r.id) : {}) },
                      ]}
                    />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {roles.length === 0 && <p className={styles.ayuda}>Todavía no hay ningún rol.</p>}
      </div>
      {abierto && (
        <PanelCompleto titulo={`Editar ${abierto.nombre}`} cerrar={() => setEditando(null)}>
          <FormRol rol={abierto} cerrar={() => setEditando(null)} />
        </PanelCompleto>
      )}
      {ventana}
    </section>
  );
}
