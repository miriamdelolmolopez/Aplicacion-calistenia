"use client";

import { useActionState, useEffect } from "react";
import type { Estado } from "../acciones";
import styles from "../admin.module.css";
import AyudaI from "../comunes/AyudaI";
import Nuevo from "../comunes/Nuevo";
import PanelCompleto from "../comunes/PanelCompleto";
import SelectorDias from "../comunes/SelectorDias";
import { useState } from "react";
import estiloCuadricula from "./cuadricula.module.css";
import {
  anadirClase,
  aplicarPlantilla,
  borrarPlantilla,
  crearPlantilla,
  editarClasePlantilla,
  moverClasePlantilla,
  duplicarPlantilla,
  marcarPrincipal,
  quitarClase,
} from "./acciones";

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
    </>
  );
}

export function NuevaPlantilla({ alTerminar }: { alTerminar?: () => void } = {}) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(crearPlantilla, {});
  useEffect(() => {
    if (!estado.mensaje || !alTerminar) return;
    const t = setTimeout(alTerminar, 800);
    return () => clearTimeout(t);
  }, [estado, alTerminar]);
  return (
    <form action={accion} className={styles.tarjeta}>
      <div className={styles.campo}>
        <label htmlFor="np-nombre">Nombre <AyudaI texto="Cómo llamas a esta plantilla de horario, por ejemplo «Verano» o «Curso normal»." /></label>
        <input id="np-nombre" name="nombre" maxLength={60} required />
      </div>
      <button className={styles.boton} type="submit" disabled={pendiente}>
        Crear plantilla
      </button>
      <Mensajes estado={estado} />
    </form>
  );
}

function Boton({
  id,
  accion,
  texto,
  confirmar,
  secundario = true,
}: {
  id: string;
  accion: (previo: Estado, formData: FormData) => Promise<Estado>;
  texto: string;
  confirmar?: string;
  secundario?: boolean;
}) {
  const [estado, ejecutar, pendiente] = useActionState<Estado, FormData>(accion, {});
  return (
    <form
      action={ejecutar}
      onSubmit={(e) => {
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className={`${styles.boton} ${secundario ? styles.botonSecundario : ""}`} type="submit" disabled={pendiente}>
        {texto}
      </button>
      <Mensajes estado={estado} />
    </form>
  );
}

export const Duplicar = ({ id }: { id: string }) => <Boton id={id} accion={duplicarPlantilla} texto="Duplicar" />;
export const HacerPrincipal = ({ id }: { id: string }) => (
  <Boton id={id} accion={marcarPrincipal} texto="Hacer principal" />
);
export const Borrar = ({ id, nombre }: { id: string; nombre: string }) => (
  <Boton
    id={id}
    accion={borrarPlantilla}
    texto="Borrar plantilla"
    confirmar={`¿Borrar la plantilla «${nombre}»? Las clases ya creadas con ella no cambian.`}
  />
);

export function QuitarClase({ id, texto }: { id: string; texto: string }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(quitarClase, {});
  return (
    <form action={accion} className={styles.apuntadoFila}>
      <input type="hidden" name="id" value={id} />
      <span>{texto}</span>
      <button className={`${styles.boton} ${styles.botonSecundario}`} type="submit" disabled={pendiente} aria-label={`Quitar ${texto}`}>
        Quitar
      </button>
      <Mensajes estado={estado} />
    </form>
  );
}

// Botón pequeño para quitar una clase de la cuadrícula de la plantilla.
export function QuitarCompacto({ id, texto }: { id: string; texto: string }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(quitarClase, {});
  return (
    <form
      action={accion}
      style={{ display: "inline" }}
      onSubmit={(e) => {
        if (!window.confirm(`¿Quitar «${texto}» de la plantilla?`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={estiloCuadricula.quitar} disabled={pendiente} aria-label={`Quitar ${texto}`} title="Quitar de la plantilla">
        ×
      </button>
      {estado.error && <span role="alert"> {estado.error}</span>}
    </form>
  );
}

// Botón «+ Añadir clase» que abre el formulario en su propio panel.
export function BotonAnadirClase({ plantillaId, tipos, coaches }: { plantillaId: string; tipos: { id: string; nombre: string }[]; coaches: { id: string; nombre: string }[] }) {
  return <Nuevo etiqueta="Añadir clase" titulo="Añadir una clase" render={(cerrar) => <AnadirClase plantillaId={plantillaId} tipos={tipos} coaches={coaches} alTerminar={cerrar} />} />;
}

export function AnadirClase({ plantillaId, tipos, coaches, alTerminar }: { plantillaId: string; tipos: { id: string; nombre: string }[]; coaches: { id: string; nombre: string }[]; alTerminar?: () => void }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(anadirClase, {});
  useEffect(() => {
    if (!estado.mensaje || !alTerminar) return;
    const t = setTimeout(alTerminar, 800);
    return () => clearTimeout(t);
  }, [estado, alTerminar]);
  return (
    <form action={accion} className={styles.formularioInterno}>
      <input type="hidden" name="plantillaId" value={plantillaId} />
      <div className={styles.campo}>
        <label>Días <AyudaI texto="Los días de la semana en que se da la clase. Puedes marcar varios, por ejemplo lunes y miércoles." /></label>
        <SelectorDias nombre="dia" marcados={[1]} />
      </div>
      <div className={styles.campo}>
        <label htmlFor={`ac-hora-${plantillaId}`}>Hora <AyudaI texto="La hora a la que empieza." /></label>
        <input id={`ac-hora-${plantillaId}`} name="hora" type="time" required />
      </div>
      <div className={styles.campo}>
        <label htmlFor={`ac-tipo-${plantillaId}`}>Tipo de clase <AyudaI texto="Qué clase es. De aquí salen su duración, color y reglas de reserva." /></label>
        <select id={`ac-tipo-${plantillaId}`} name="tipo">
          {tipos.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.campo}>
        <label htmlFor={`ac-coach-${plantillaId}`}>Coach <AyudaI texto="Quién da la clase. Salen las personas marcadas como coach en su ficha de usuario." /></label>
        <select id={`ac-coach-${plantillaId}`} name="coach" required defaultValue="">
          <option value="">Elige quién da la clase</option>
          {coaches.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.campo}>
        <label htmlFor={`ac-pl-${plantillaId}`}>Plazas <AyudaI texto="Cuántas personas caben en esta clase. Si lo dejas vacío, se usan las plazas del tipo de clase." /></label>
        <input id={`ac-pl-${plantillaId}`} name="plazas" type="number" min={1} max={100} />
      </div>
      <div className={styles.campo}>
        <label htmlFor={`ac-inv-${plantillaId}`}>Plazas para invitados/as <AyudaI texto="De las plazas totales, cuántas se reservan para personas que vienen a su clase de prueba gratuita. Si lo dejas vacío, se usan las del tipo de clase." /></label>
        <input id={`ac-inv-${plantillaId}`} name="plazas_prueba" type="number" min={0} max={100} />
      </div>
      <button className={styles.boton} type="submit" disabled={pendiente}>
        Añadir
      </button>
      <Mensajes estado={estado} />
    </form>
  );
}

type DatosClase = { id: string; tipoId: string; dia: number; hora: string; plazas: number | null; plazasPrueba: number | null; coachId: string | null };

// La clase de la cuadrícula: al pulsarla se abre para cambiar su día, hora, tipo, coach o plazas.
export function EditarClasePlantilla({ clase, titulo, tipos, coaches }: { clase: DatosClase; titulo: string; tipos: { id: string; nombre: string }[]; coaches: { id: string; nombre: string }[] }) {
  const [abierto, setAbierto] = useState<null | "editar" | "copiar">(null);
  return (
    <>
      <button
        type="button"
        draggable
        onDragStart={(ev) => {
          ev.dataTransfer.setData("text/plain", clase.id);
          ev.dataTransfer.effectAllowed = "move";
        }}
        className={estiloCuadricula.claseTexto}
        onClick={() => setAbierto("editar")}
        title="Pulsa para editar o arrastra a otro día u hora"
      >
        {titulo}
      </button>
      <button type="button" className={estiloCuadricula.quitar} onClick={() => setAbierto("copiar")} aria-label={`Duplicar ${titulo}`} title="Duplicar esta clase">
        ⧉
      </button>
      {abierto && (
        <PanelCompleto titulo={abierto === "copiar" ? "Duplicar clase" : "Editar clase"} cerrar={() => setAbierto(null)}>
          <FormularioEditarClase clase={clase} tipos={tipos} coaches={coaches} copiar={abierto === "copiar"} alTerminar={() => setAbierto(null)} />
        </PanelCompleto>
      )}
    </>
  );
}

// Una casilla de la cuadrícula (día + hora) donde se pueden soltar clases arrastradas.
export function CeldaSoltable({ dia, hora, children }: { dia: number; hora: string; children: React.ReactNode }) {
  const [encima, setEncima] = useState(false);
  const [error, setError] = useState("");
  return (
    <div
      className={`${estiloCuadricula.celda} ${encima ? estiloCuadricula.soltar : ""}`}
      onDragOver={(ev) => {
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "move";
        setEncima(true);
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={async (ev) => {
        ev.preventDefault();
        setEncima(false);
        const id = ev.dataTransfer.getData("text/plain");
        if (!id) return;
        const r = await moverClasePlantilla(id, dia, hora);
        setError(r.error ?? "");
      }}
    >
      {children}
      {error && (
        <span role="alert" style={{ fontSize: "0.7rem", color: "#b3261e" }}>
          {error}
        </span>
      )}
    </div>
  );
}

function FormularioEditarClase({ clase, tipos, coaches, copiar, alTerminar }: { clase: DatosClase; tipos: { id: string; nombre: string }[]; coaches: { id: string; nombre: string }[]; copiar: boolean; alTerminar: () => void }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(editarClasePlantilla, {});
  useEffect(() => {
    if (!estado.mensaje) return;
    const t = setTimeout(alTerminar, 800);
    return () => clearTimeout(t);
  }, [estado, alTerminar]);
  return (
    <form action={accion} className={styles.formularioInterno}>
      <input type="hidden" name="id" value={clase.id} />
      {copiar && <input type="hidden" name="copiar" value="on" />}
      <div className={styles.campo}>
        <label>Días <AyudaI texto={copiar ? "Marca los días en los que quieres la copia. Puedes cambiar también la hora, el tipo o el coach." : "El día de la semana de esta clase. Si marcas más días, la clase se copia también en ellos."} /></label>
        <SelectorDias nombre="dia" marcados={[clase.dia]} />
      </div>
      <div className={styles.campo}>
        <label htmlFor={`ec-hora-${clase.id}`}>Hora</label>
        <input id={`ec-hora-${clase.id}`} name="hora" type="time" required defaultValue={clase.hora} />
      </div>
      <div className={styles.campo}>
        <label htmlFor={`ec-tipo-${clase.id}`}>Tipo de clase</label>
        <select id={`ec-tipo-${clase.id}`} name="tipo" defaultValue={clase.tipoId}>
          {tipos.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.campo}>
        <label htmlFor={`ec-coach-${clase.id}`}>Coach</label>
        <select id={`ec-coach-${clase.id}`} name="coach" required defaultValue={clase.coachId ?? ""}>
          <option value="">Elige quién da la clase</option>
          {coaches.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.campo}>
        <label htmlFor={`ec-pl-${clase.id}`}>Plazas</label>
        <input id={`ec-pl-${clase.id}`} name="plazas" type="number" min={1} max={100} defaultValue={clase.plazas ?? ""} />
      </div>
      <div className={styles.campo}>
        <label htmlFor={`ec-inv-${clase.id}`}>Plazas para invitados/as <AyudaI texto="De las plazas totales, cuántas se reservan para personas que vienen a su clase de prueba gratuita. Si lo dejas vacío, se usan las del tipo de clase." /></label>
        <input id={`ec-inv-${clase.id}`} name="plazas_prueba" type="number" min={0} max={100} defaultValue={clase.plazasPrueba ?? ""} />
      </div>
      <button className={styles.boton} type="submit" disabled={pendiente}>
        {copiar ? "Crear copia" : "Guardar"}
      </button>
      <Mensajes estado={estado} />
    </form>
  );
}

export function Aplicar({ id, hoy }: { id: string; hoy: string }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(aplicarPlantilla, {});
  return (
    <form action={accion} className={styles.formularioInterno}>
      <input type="hidden" name="id" value={id} />
      <strong>Publicar las clases de esta plantilla</strong>
      <p className={styles.ayuda}>
        Elige desde qué día hasta qué día (los dos incluidos). Solo se crean las clases que falten; las que ya
        existen y sus reservas no se tocan. Los/las alumnos/as verán las clases en cuanto las publiques.
      </p>
      <div className={styles.campo}>
        <label htmlFor={`ap-d-${id}`}>Desde el día <AyudaI texto="El primer día en el que se crean las clases de esta plantilla. Cuenta ese día." /></label>
        <input id={`ap-d-${id}`} name="desde" type="date" defaultValue={hoy} required />
      </div>
      <div className={styles.campo}>
        <label htmlFor={`ap-h-${id}`}>Hasta el día <AyudaI texto="El último día en el que se crean clases. Cuenta ese día." /></label>
        <input id={`ap-h-${id}`} name="hasta" type="date" defaultValue={hoy} required />
      </div>
      <label className={styles.casilla}>
        <input type="checkbox" name="pasadas" />
        Incluir días pasados (para crear clases que ya se dieron y apuntar a quien las hizo)
      </label>
      <button className={styles.boton} type="submit" disabled={pendiente}>
        {pendiente ? "Publicando…" : "Publicar clases"}
      </button>
      <Mensajes estado={estado} />
    </form>
  );
}

export function BotonImprimir() {
  return (
    <button type="button" className={styles.boton} onClick={() => window.print()}>
      Imprimir o guardar en PDF
    </button>
  );
}
