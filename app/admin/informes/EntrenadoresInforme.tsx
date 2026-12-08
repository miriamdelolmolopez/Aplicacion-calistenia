"use client";

import { useEffect, useMemo, useState } from "react";
import { pagoEntrenador, type ResumenCoach, type SesionInforme } from "@/lib/liquidacionCalculo";
import e from "./entrenadores.module.css";

type Datos = {
  desde: string;
  hasta: string;
  sesiones: SesionInforme[];
  resumen: ResumenCoach[];
  coaches: { id: string | null; nombre: string }[];
};

type Vista = "resumen" | "calendario" | "liquidacion";
type AjusteCoach = { porcentaje: string; material: string };

const ZONA = "Europe/Madrid";
const COLORES = ["#dbe7f5", "#f6e3c8", "#dcefd9", "#f1d8e6", "#e4dcf3", "#d5eeee", "#f3ddd4", "#e8ecc9"];
const CLAVE_AJUSTES = "liquidacion-entrenadores-v1";

const euros = (centimos: number) => `${(centimos / 100).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const dia = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: ZONA });
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" });
const numero = (texto: string) => {
  const n = Number(String(texto).replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
const claveCoach = (id: string | null) => id ?? "sin";

function mesesDe(desde: string, hasta: string): { anio: number; mes: number }[] {
  const lista: { anio: number; mes: number }[] = [];
  let [a, m] = desde.split("-").map(Number);
  const [fa, fm] = hasta.split("-").map(Number);
  while ((a < fa || (a === fa && m <= fm)) && lista.length < 4) {
    lista.push({ anio: a, mes: m });
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
  return lista;
}

export default function EntrenadoresInforme({ datos }: { datos: Datos }) {
  const [vista, setVista] = useState<Vista>("resumen");
  const colorDe = useMemo(() => {
    const m = new Map<string, string>();
    datos.coaches.forEach((c, n) => m.set(claveCoach(c.id), COLORES[n % COLORES.length]));
    return m;
  }, [datos.coaches]);

  return (
    <div className={e.pagina}>
      <div className={e.vistas} role="group" aria-label="Qué ver">
        {(
          [
            ["resumen", "Resumen"],
            ["calendario", "Calendario"],
            ["liquidacion", "Liquidación"],
          ] as [Vista, string][]
        ).map(([id, texto]) => (
          <button key={id} type="button" className={e.vista} aria-pressed={vista === id} onClick={() => setVista(id)}>
            {texto}
          </button>
        ))}
      </div>
      {datos.sesiones.length === 0 ? (
        <div className={e.tarjeta}>
          <p className={e.vacio}>No hay clases en este periodo.</p>
        </div>
      ) : vista === "resumen" ? (
        <Resumen datos={datos} colorDe={colorDe} />
      ) : vista === "calendario" ? (
        <Calendario datos={datos} colorDe={colorDe} />
      ) : (
        <Liquidacion datos={datos} />
      )}
    </div>
  );
}

function Resumen({ datos, colorDe }: { datos: Datos; colorDe: Map<string, string> }) {
  const r = datos.resumen;
  const total = (f: (c: ResumenCoach) => number) => r.reduce((s, c) => s + f(c), 0);
  const ingresos = total((c) => c.ingresosCentimos);
  const maxIngresos = Math.max(1, ...r.map((c) => c.ingresosCentimos));
  const maxAsist = Math.max(1, ...r.map((c) => c.asistencias));
  const plazas = total((c) => c.plazas);
  const asistencias = total((c) => c.asistencias);
  return (
    <>
      <div className={e.cifras}>
        <div className={e.cifra}>
          <span>Clases dadas</span>
          <b>{total((c) => c.clases)}</b>
        </div>
        <div className={e.cifra}>
          <span>Asistencias</span>
          <b>{asistencias}</b>
        </div>
        <div className={e.cifra}>
          <span>Ocupación media</span>
          <b>{plazas ? Math.round((asistencias / plazas) * 100) : 0} %</b>
        </div>
        <div className={e.cifra}>
          <span>Generado (sin IVA)</span>
          <b>{euros(ingresos)}</b>
        </div>
      </div>

      <div className={e.tarjeta}>
        <h3>Lo que ha generado cada entrenador/a</h3>
        <p className={e.nota}>Cada clase vale el precio del bono sin IVA entre las clases del bono. Solo cuentan las clases que ya se han dado y a las que vino la persona.</p>
        <div className={e.barras}>
          {r.map((c) => (
            <div key={claveCoach(c.coachId)} className={e.barra}>
              <span>
                <i className={e.punto} style={{ background: colorDe.get(claveCoach(c.coachId)) }} />
                {c.nombre}
              </span>
              <div className={e.pista}>
                <div className={e.relleno} style={{ width: `${(c.ingresosCentimos / maxIngresos) * 100}%` }} />
              </div>
              <b>{euros(c.ingresosCentimos)}</b>
            </div>
          ))}
        </div>
      </div>

      <div className={e.tarjeta}>
        <h3>Asistencias por entrenador/a</h3>
        <div className={e.barras}>
          {r.map((c) => (
            <div key={claveCoach(c.coachId)} className={e.barra}>
              <span>
                <i className={e.punto} style={{ background: colorDe.get(claveCoach(c.coachId)) }} />
                {c.nombre}
              </span>
              <div className={e.pista}>
                <div className={e.relleno} style={{ width: `${(c.asistencias / maxAsist) * 100}%` }} />
              </div>
              <b>{c.asistencias}</b>
            </div>
          ))}
        </div>
      </div>

      <div className={e.tarjeta}>
        <h3>Detalle</h3>
        <div className={e.envoltura}>
          <table className={e.tabla}>
            <thead>
              <tr>
                <th>Entrenador/a</th>
                <th className={e.num}>Clases</th>
                <th className={e.num}>Próximas</th>
                <th className={e.num}>Asistencias</th>
                <th className={e.num}>No vinieron</th>
                <th className={e.num}>Ocupación</th>
                <th className={e.num}>De prueba</th>
                <th className={e.num}>Compraron tarifa</th>
                <th className={e.num}>Generado</th>
              </tr>
            </thead>
            <tbody>
              {r.map((c) => (
                <tr key={claveCoach(c.coachId)}>
                  <td>{c.nombre}</td>
                  <td className={e.num}>{c.clases}</td>
                  <td className={e.num}>{c.previstas}</td>
                  <td className={e.num}>{c.asistencias}</td>
                  <td className={e.num}>{c.noVinieron}</td>
                  <td className={e.num}>{c.plazas ? Math.round((c.asistencias / c.plazas) * 100) : 0} %</td>
                  <td className={e.num}>{c.pruebas}</td>
                  <td className={e.num}>{c.convertidas}</td>
                  <td className={e.num}>{euros(c.ingresosCentimos)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function Calendario({ datos, colorDe }: { datos: Datos; colorDe: Map<string, string> }) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const hoy = dia(new Date().toISOString());
  const porDia = useMemo(() => {
    const m = new Map<string, SesionInforme[]>();
    for (const s of datos.sesiones) {
      const k = dia(s.empiezaEn);
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return m;
  }, [datos.sesiones]);
  const nombreCoach = (id: string | null) => datos.coaches.find((c) => c.id === id)?.nombre ?? "Sin entrenador/a";
  const seleccion = datos.sesiones.find((s) => s.id === abierta) ?? null;

  return (
    <>
      <p className={e.nota}>Pulsa una clase para ver quién vino, con qué tarifa y cuánto vale cada clase. Cada color es un entrenador/a.</p>
      {mesesDe(datos.desde, datos.hasta).map(({ anio, mes }) => {
        const primero = new Date(Date.UTC(anio, mes - 1, 1));
        const huecos = (primero.getUTCDay() + 6) % 7; // lunes primero
        const dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
        const celdas: (number | null)[] = [...Array(huecos).fill(null), ...Array.from({ length: dias }, (_, n) => n + 1)];
        return (
          <div key={`${anio}-${mes}`} className={`${e.tarjeta} ${e.mes}`}>
            <h3>{primero.toLocaleDateString("es-ES", { month: "long", year: "numeric", timeZone: "UTC" })}</h3>
            <div className={e.rejilla}>
              {["L", "M", "X", "J", "V", "S", "D"].map((d) => (
                <span key={d} className={e.diaSem}>
                  {d}
                </span>
              ))}
              {celdas.map((n, k) => {
                if (n === null) return <div key={`h${k}`} className={`${e.dia} ${e.fuera}`} />;
                const clave = `${anio}-${String(mes).padStart(2, "0")}-${String(n).padStart(2, "0")}`;
                const clases = porDia.get(clave) ?? [];
                return (
                  <div key={clave} className={`${e.dia} ${clave === hoy ? e.hoy : ""}`}>
                    <span className={e.numDia}>{n}</span>
                    {clases.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={abierta === s.id}
                        className={`${e.clase} ${s.pasada ? e.pasada : ""} ${s.cancelada ? e.cancelada : ""}`}
                        style={{ background: colorDe.get(claveCoach(s.coachId)) }}
                        title={`${hora(s.empiezaEn)} · ${s.tipo} · ${nombreCoach(s.coachId)}`}
                        onClick={() => setAbierta(abierta === s.id ? null : s.id)}
                      >
                        {hora(s.empiezaEn)} {s.tipo} {s.asistentes.filter((a) => a.vino).length}/{s.plazas}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {seleccion && (
        <div className={`${e.tarjeta} ${e.detalle}`}>
          <header>
            <h3>
              {seleccion.tipo} · {dia(seleccion.empiezaEn).split("-").reverse().join("/")} {hora(seleccion.empiezaEn)}
            </h3>
            <button type="button" className={e.cerrar} onClick={() => setAbierta(null)}>
              Cerrar
            </button>
          </header>
          <p className={e.nota}>
            {nombreCoach(seleccion.coachId)} · {seleccion.asistentes.filter((a) => a.vino).length} de {seleccion.plazas} plazas
            {seleccion.cancelada ? " · clase cancelada" : seleccion.pasada ? "" : " · todavía no se ha dado"}
            {seleccion.pasada ? ` · genera ${euros(seleccion.ingresosCentimos)} (sin IVA)` : ""}
          </p>
          {seleccion.asistentes.length === 0 ? (
            <p className={e.vacio}>Nadie reservó esta clase.</p>
          ) : (
            <div className={e.envoltura}>
              <table className={e.tabla}>
                <thead>
                  <tr>
                    <th>Persona</th>
                    <th>Tarifa que usó</th>
                    <th className={e.num}>Valor de la clase</th>
                    <th>Asistencia</th>
                  </tr>
                </thead>
                <tbody>
                  {seleccion.asistentes.map((a) => (
                    <tr key={a.reservaId}>
                      <td>{a.nombre}</td>
                      <td>{a.bono}</td>
                      <td className={e.num}>{a.vino ? euros(a.valorCentimos) : "—"}</td>
                      <td>
                        {!a.vino ? (
                          <span className={`${e.etiqueta} ${e.rojo}`}>No vino</span>
                        ) : a.asistencia === "asistio" ? (
                          <span className={`${e.etiqueta} ${e.verde}`}>Vino</span>
                        ) : (
                          <span className={e.etiqueta}>Sin marcar</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function Liquidacion({ datos }: { datos: Datos }) {
  const [porDefecto, setPorDefecto] = useState("50");
  const [porPrueba, setPorPrueba] = useState("5");
  const [ajustes, setAjustes] = useState<Record<string, AjusteCoach>>({});
  const [listo, setListo] = useState(false);

  // Se recuerda lo escrito en este navegador (el porcentaje, el material de cada mes y lo que se paga por clase de prueba).
  useEffect(() => {
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE_AJUSTES) ?? "{}") as { porDefecto?: string; porPrueba?: string; coaches?: Record<string, { porcentaje?: string }>; materiales?: Record<string, string> };
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (guardado.porDefecto) setPorDefecto(guardado.porDefecto);
      if (guardado.porPrueba) setPorPrueba(guardado.porPrueba);
      const clave = `${datos.desde}|${datos.hasta}`;
      const siguiente: Record<string, AjusteCoach> = {};
      for (const c of datos.coaches) {
        const k = claveCoach(c.id);
        siguiente[k] = { porcentaje: guardado.coaches?.[k]?.porcentaje ?? "", material: guardado.materiales?.[`${clave}|${k}`] ?? "" };
      }
      setAjustes(siguiente);
    } catch {
      /* si no se puede leer, se empieza de cero */
    }
    setListo(true);
  }, [datos.coaches, datos.desde, datos.hasta]);

  useEffect(() => {
    if (!listo) return;
    try {
      const anterior = JSON.parse(localStorage.getItem(CLAVE_AJUSTES) ?? "{}") as { coaches?: Record<string, { porcentaje?: string }>; materiales?: Record<string, string> };
      const clave = `${datos.desde}|${datos.hasta}`;
      const coaches = { ...(anterior.coaches ?? {}) };
      const materiales = { ...(anterior.materiales ?? {}) };
      for (const [k, v] of Object.entries(ajustes)) {
        coaches[k] = { porcentaje: v.porcentaje };
        materiales[`${clave}|${k}`] = v.material;
      }
      localStorage.setItem(CLAVE_AJUSTES, JSON.stringify({ porDefecto, porPrueba, coaches, materiales }));
    } catch {
      /* sin guardar */
    }
  }, [listo, porDefecto, porPrueba, ajustes, datos.desde, datos.hasta]);

  const filas = datos.resumen.map((c) => {
    const k = claveCoach(c.coachId);
    const a = ajustes[k] ?? { porcentaje: "", material: "" };
    const porcentaje = a.porcentaje.trim() === "" ? numero(porDefecto) : numero(a.porcentaje);
    const pago = pagoEntrenador({ ingresosCentimos: c.ingresosCentimos, porcentaje, materialCentimos: Math.round(numero(a.material) * 100), pruebas: c.pruebas, porPruebaCentimos: Math.round(numero(porPrueba) * 100) });
    return { c, k, a, porcentaje, pago };
  });
  const totalPagar = filas.reduce((s, f) => s + f.pago.totalCentimos, 0);
  const totalIngresos = filas.reduce((s, f) => s + f.c.ingresosCentimos, 0);

  function cambiar(k: string, campo: keyof AjusteCoach, valor: string) {
    setAjustes((prev) => ({ ...prev, [k]: { ...(prev[k] ?? { porcentaje: "", material: "" }), [campo]: valor } }));
  }

  function descargar() {
    const coma = (n: number) => (n / 100).toFixed(2).replace(".", ",");
    const lineas = [
      ["Entrenador/a", "Clases dadas", "Asistencias", "Clases de prueba", "Generado sin IVA (€)", "Material (€)", "Neto (€)", "Porcentaje (%)", "Importe por porcentaje (€)", "Importe por pruebas (€)", "Total a pagar (€)"],
      ...filas.map((f) => [f.c.nombre, String(f.c.clases), String(f.c.asistencias), String(f.c.pruebas), coma(f.c.ingresosCentimos), coma(Math.round(numero(f.a.material) * 100)), coma(f.pago.netoCentimos), String(f.porcentaje).replace(".", ","), coma(f.pago.porcentajeCentimos), coma(f.pago.pruebasCentimos), coma(f.pago.totalCentimos)]),
    ];
    const texto = "﻿" + lineas.map((l) => l.map((x) => `"${x.replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
    enlace.download = `liquidacion-entrenadores-${datos.desde}-${datos.hasta}.csv`;
    enlace.click();
    URL.revokeObjectURL(enlace.href);
  }

  return (
    <>
      <div className={e.tarjeta}>
        <h3>Ajustes de la liquidación</h3>
        <p className={e.nota}>Lo que escribas aquí se queda guardado en este navegador. El porcentaje puede ser distinto para cada persona: déjalo vacío para usar el general.</p>
        <div className={e.ajustes}>
          <label className={e.campo}>
            Porcentaje general (%)
            <input inputMode="decimal" value={porDefecto} onChange={(ev) => setPorDefecto(ev.target.value)} />
          </label>
          <label className={e.campo}>
            Por cada clase de prueba (€)
            <input inputMode="decimal" value={porPrueba} onChange={(ev) => setPorPrueba(ev.target.value)} />
          </label>
          <button type="button" className={e.boton} onClick={descargar}>
            Descargar para Excel
          </button>
        </div>
      </div>

      <div className={e.tarjeta}>
        <h3>Liquidación del periodo</h3>
        <p className={e.nota}>Importe = porcentaje × (lo generado − material) + clases de prueba × lo fijo por prueba. Solo cuentan clases ya dadas, sin IVA. Se paga a mes vencido.</p>
        <div className={e.envoltura}>
          <table className={e.tabla}>
            <thead>
              <tr>
                <th>Entrenador/a</th>
                <th className={e.num}>Clases</th>
                <th className={e.num}>Asistencias</th>
                <th className={e.num}>Generado</th>
                <th className={e.num}>Material (€)</th>
                <th className={e.num}>%</th>
                <th className={e.num}>De prueba</th>
                <th className={e.num}>A pagar</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.k}>
                  <td>{f.c.nombre}</td>
                  <td className={e.num}>{f.c.clases}</td>
                  <td className={e.num}>{f.c.asistencias}</td>
                  <td className={e.num}>{euros(f.c.ingresosCentimos)}</td>
                  <td className={e.num}>
                    <input inputMode="decimal" aria-label={`Material de ${f.c.nombre}`} value={f.a.material} onChange={(ev) => cambiar(f.k, "material", ev.target.value)} placeholder="0" />
                  </td>
                  <td className={e.num}>
                    <input inputMode="decimal" aria-label={`Porcentaje de ${f.c.nombre}`} value={f.a.porcentaje} onChange={(ev) => cambiar(f.k, "porcentaje", ev.target.value)} placeholder={String(numero(porDefecto))} />
                  </td>
                  <td className={e.num}>{f.c.pruebas}</td>
                  <td className={e.num}>
                    <b>{euros(f.pago.totalCentimos)}</b>
                  </td>
                </tr>
              ))}
              <tr className={e.total}>
                <td>Total</td>
                <td className={e.num}>{filas.reduce((s, f) => s + f.c.clases, 0)}</td>
                <td className={e.num}>{filas.reduce((s, f) => s + f.c.asistencias, 0)}</td>
                <td className={e.num}>{euros(totalIngresos)}</td>
                <td />
                <td />
                <td className={e.num}>{filas.reduce((s, f) => s + f.c.pruebas, 0)}</td>
                <td className={e.num}>{euros(totalPagar)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
