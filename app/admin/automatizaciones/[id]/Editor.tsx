"use client";

import { useActionState, useState } from "react";
import { ACCIONES, CONDICIONES, GRUPOS, OPERADORES, VARIABLES, type Accion, type Condicion, type Regla } from "@/lib/reglasCatalogo";
import { guardarRegla } from "../acciones";

type A = { tipo: Accion["tipo"]; titulo?: string; texto?: string; asunto?: string; mensaje?: string; cantidad?: number; servicio?: string };
const tipoDe = (clave: string) => CONDICIONES.find((c) => c.clave === clave)!;
const nuevaCondicion = (tipo: string): Condicion => {
  const t = tipoDe(tipo);
  return { tipo, operador: OPERADORES[t.clase][0].valor, valor: t.clase === "opcion" || t.clase === "tiene" ? (t.opciones?.[0]?.valor ?? "") : "" };
};

export default function Editor({ regla, tarifas }: { regla: Regla | null; tarifas: { id: string; nombre: string }[] }) {
  const [error, enviar, guardando] = useActionState(guardarRegla, "");
  const [condiciones, setC] = useState<Condicion[]>(regla?.condiciones.filter((c) => CONDICIONES.some((x) => x.clave === c.tipo)) ?? [nuevaCondicion("evento_reserva")]);
  const [acciones, setA] = useState<A[]>((regla?.acciones as A[]) ?? [{ tipo: "app" }]);
  const [nombre, setNombre] = useState(regla?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(regla?.descripcion ?? "");
  const [activa, setActiva] = useState(regla?.activa ?? true);
  const [cada, setCada] = useState(regla?.cada_vez ? "si" : "no");
  const cambiaC = (i: number, x: Partial<Condicion>) => setC((l) => l.map((c, j) => (j === i ? { ...c, ...x } : c)));
  const cambiaA = (i: number, x: Partial<A>) => setA((l) => l.map((a, j) => (j === i ? { ...a, ...x } : a)));
  const variables = <p><small>Puedes usar: {VARIABLES.map((v) => `{${v.clave}}`).join(" ")}</small></p>;

  return (
    <form action={enviar}>
      {regla && <input type="hidden" name="id" value={regla.id} />}
      <input type="hidden" name="condiciones" value={JSON.stringify(condiciones)} />
      <input type="hidden" name="acciones" value={JSON.stringify(acciones)} />
      <label className="c">Nombre<input name="nombre" required maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
      <label className="c">Descripción<textarea name="descripcion" rows={2} maxLength={300} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} /></label>
      <label className="onoff"><input type="checkbox" name="activa" checked={activa} onChange={(e) => setActiva(e.target.checked)} /><i aria-hidden="true" />Activa</label>

      <h2>Disparador</h2>
      {condiciones.map((c, i) => {
        const t = tipoDe(c.tipo);
        const opciones = t.dinamico === "tarifas" ? tarifas.map((x) => ({ valor: x.id, es: x.nombre })) : t.opciones;
        return (
          <div className="tarj bloque-a" key={i}>
            {i > 0 && <small>Y además</small>}
            <label className="c">Tipo<select value={c.tipo} onChange={(e) => setC((l) => l.map((x, j) => (j === i ? { ...nuevaCondicion(e.target.value), valor: tipoDe(e.target.value).dinamico === "tarifas" ? (tarifas[0]?.id ?? "") : nuevaCondicion(e.target.value).valor } : x)))}>
              {GRUPOS.map((g) => <optgroup key={g} label={g}>{CONDICIONES.filter((x) => x.grupo === g).map((x) => <option key={x.clave} value={x.clave}>{x.es}</option>)}</optgroup>)}
            </select></label>
            {t.clase !== "evento" && <label className="c">Operador<select value={c.operador} onChange={(e) => cambiaC(i, { operador: e.target.value as Condicion["operador"] })}>{OPERADORES[t.clase].map((o) => <option key={o.valor} value={o.valor}>{o.es}</option>)}</select></label>}
            {t.clase === "numero" && c.operador !== "vacio" && (
              <div className="valores">
                <label className="c">{c.operador === "entre" ? "Desde" : "Valor"}{t.unidad ? ` (${t.unidad})` : ""}<input type="number" value={c.valor} onChange={(e) => cambiaC(i, { valor: e.target.value })} /></label>
                {c.operador === "entre" && <label className="c">Hasta<input type="number" value={c.valor2 ?? ""} onChange={(e) => cambiaC(i, { valor2: e.target.value })} /></label>}
              </div>
            )}
            {(t.clase === "opcion" || t.clase === "tiene") && <label className="c">Valor<select value={c.valor} onChange={(e) => cambiaC(i, { valor: e.target.value })}>{(opciones ?? []).map((o) => <option key={o.valor} value={o.valor}>{o.es}</option>)}</select></label>}
            {condiciones.length > 1 && <button type="button" className="b x" onClick={() => setC((l) => l.filter((_, j) => j !== i))}>Quitar</button>}
          </div>
        );
      })}
      <button type="button" className="b s" onClick={() => setC((l) => [...l, nuevaCondicion("dias_ultimo_entreno")])}>+ Añadir disparador</button>
      <label className="c" style={{ marginTop: 14 }}>¿Cada cuánto se dispara?<select name="cada" value={cada} onChange={(e) => setCada(e.target.value)}><option value="no">Una sola vez por persona</option><option value="si">Cada vez que ocurra</option></select></label>

      <h2>Consecuencia</h2>
      {acciones.map((a, i) => (
        <div className="tarj bloque-a" key={i}>
          <label className="c">Tipo<select value={a.tipo} onChange={(e) => setA((l) => l.map((x, j) => (j === i ? { tipo: e.target.value as A["tipo"], cantidad: 1, servicio: "grupal" } : x)))}>
            {ACCIONES.map((x) => <option key={x.tipo} value={x.tipo}>{x.es}</option>)}
          </select></label>
          {a.tipo === "app" && <>
            <label className="c">Título<input value={a.titulo ?? ""} maxLength={120} onChange={(e) => cambiaA(i, { titulo: e.target.value })} /></label>
            <label className="c">Texto<textarea rows={3} value={a.texto ?? ""} maxLength={300} onChange={(e) => cambiaA(i, { texto: e.target.value })} /></label>
            {variables}
          </>}
          {a.tipo === "correo" && <>
            <label className="c">Título<input value={a.asunto ?? ""} maxLength={150} onChange={(e) => cambiaA(i, { asunto: e.target.value })} /></label>
            <label className="c">Texto<textarea rows={6} value={a.mensaje ?? ""} maxLength={4000} onChange={(e) => cambiaA(i, { mensaje: e.target.value })} /></label>
            {variables}
          </>}
          {a.tipo === "clases" && <div className="valores">
            <label className="c">Cuántas<input type="number" min={1} max={20} value={a.cantidad ?? 1} onChange={(e) => cambiaA(i, { cantidad: Number(e.target.value) })} /></label>
            <label className="c">De qué<select value={a.servicio ?? "grupal"} onChange={(e) => cambiaA(i, { servicio: e.target.value })}><option value="grupal">Clases en grupo</option><option value="individual">1 a 1</option></select></label>
          </div>}
          {a.tipo === "tarea" && <label className="c">Qué tienes que hacer o escribirle<textarea rows={3} value={a.texto ?? ""} maxLength={500} onChange={(e) => cambiaA(i, { texto: e.target.value })} /></label>}
          {acciones.length > 1 && <button type="button" className="b x" onClick={() => setA((l) => l.filter((_, j) => j !== i))}>Quitar</button>}
        </div>
      ))}
      <button type="button" className="b s" onClick={() => setA((l) => [...l, { tipo: "correo" }])}>+ Añadir consecuencia</button>

      {error && <p className="aviso-fijo">{error}</p>}
      <button className="b ancho" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
    </form>
  );
}
