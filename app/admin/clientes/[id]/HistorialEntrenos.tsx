"use client";

import { useRef, useState } from "react";
import Grafica from "../../../Grafica";
import EntrenoHecho from "@/lib/EntrenoHecho";
import { seriesDe } from "./series";
import EvolucionEjercicio from "../../../EvolucionEjercicio";
import type { EjercicioHecho, SesionHecha } from "./resumenEntrenos";

const limpio = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const num = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 1 });
const larga = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const cumple = (s: SesionHecha) => (s.pautadas ? Math.round((s.hechas / s.pautadas) * 100) : 0);

// Lo que se puede dibujar de cada sesión.
const DE_SESION: [string, string, string, (s: SesionHecha) => number][] = [["cumple", "Cumplimiento", "%", cumple], ["kilos", "Kilos movidos", "kg", (s) => s.kilos], ["minutos", "Duración", "min", (s) => s.minutos], ["esfuerzo", "Esfuerzo", "/ 10", (s) => s.esfuerzo ?? 0]];

export default function HistorialEntrenos({ persona, sesiones, ejercicios }: { persona: string; sesiones: SesionHecha[]; ejercicios: EjercicioHecho[] }) {
  const [bloque, setBloque] = useState<"sesiones" | "ejercicios">("sesiones");
  const [q, setQ] = useState("");
  const [filtros, setFiltros] = useState(false);
  const [rutina, setRutina] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [orden, setOrden] = useState<"fecha" | "nombre" | "veces">("fecha");
  const [sube, setSube] = useState(false);
  const [sesion, setSesion] = useState<SesionHecha | null>(null);
  const [ejercicio, setEjercicio] = useState<EjercicioHecho | null>(null);
  const [medida, setMedida] = useState("");
  const ventana = useRef<HTMLDialogElement>(null);
  const [ver, setVer] = useState<"datos" | "estadisticas">("datos");
  const [datos, setDatos] = useState<Awaited<ReturnType<typeof seriesDe>> | undefined>(undefined);

  const enFechas = (d: string) => (!desde || d >= desde) && (!hasta || d <= hasta);
  const busca = (n: string) => !q || limpio(n).includes(limpio(q.trim()));
  const signo = sube ? 1 : -1;
  const listaS = sesiones.filter((s) => busca(s.nombre + " " + s.rutina) && enFechas(s.dia) && (!rutina || s.rutina === rutina))
    .sort((a, b) => signo * (orden === "nombre" ? a.nombre.localeCompare(b.nombre, "es") : a.dia.localeCompare(b.dia)));
  const delaRutina = new Set(sesiones.filter((s) => !rutina || s.rutina === rutina).map((s) => s.id));
  const listaE = ejercicios.map((e) => ({ ...e, dias: e.dias.filter((d) => enFechas(d.dia) && delaRutina.has(d.entreno)) })).filter((e) => e.dias.length && busca(e.nombre))
    .sort((a, b) => signo * (orden === "nombre" ? a.nombre.localeCompare(b.nombre, "es") : orden === "veces" ? a.dias.length - b.dias.length : a.dias.at(-1)!.dia.localeCompare(b.dias.at(-1)!.dia)));
  const n = [rutina, desde, hasta].filter(Boolean).length;

  const abrirSesion = (x: SesionHecha) => {
    setSesion(x); setEjercicio(null); setMedida("cumple"); setVer("datos"); setDatos(undefined); ventana.current?.showModal();
    void seriesDe(persona, x.id).then(setDatos).catch(() => setDatos(null));
  };
  const abrirEjercicio = (e: EjercicioHecho) => { setEjercicio(e); setSesion(null); ventana.current?.showModal(); };

  const repetidas = sesion ? sesiones.filter((s) => s.nombre === sesion.nombre) : [];
  const dibujoS = DE_SESION.find((x) => x[0] === medida) ?? DE_SESION[0];

  return (
    <>
      <div className="res-tarjetas dos-t">
        <button type="button" aria-pressed={bloque === "sesiones"} onClick={() => { setBloque("sesiones"); if (orden === "veces") setOrden("fecha"); }}><b>{sesiones.length}</b>Sesiones realizadas</button>
        <button type="button" aria-pressed={bloque === "ejercicios"} onClick={() => setBloque("ejercicios")}><b>{ejercicios.length}</b>Ejercicios</button>
      </div>
      <div className="linea">
        <input className="in" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" aria-label="Buscar" />
        <button type="button" className="b s" aria-expanded={filtros} onClick={() => setFiltros(!filtros)}>Filtros{n ? ` (${n})` : ""}</button>
      </div>
      {filtros && (
        <div className="filtros">
          <label className="c">Rutina<select value={rutina} onChange={(e) => setRutina(e.target.value)}><option value="">Todas</option>{[...new Set(sesiones.map((s) => s.rutina))].map((r) => <option key={r}>{r}</option>)}</select></label>
          <div className="dos">
            <label className="c">Desde<input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
            <label className="c">Hasta<input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
          </div>
          {n > 0 && <button type="button" className="atras" onClick={() => { setRutina(""); setDesde(""); setHasta(""); }}>Quitar filtros</button>}
        </div>
      )}
      <div className="ordenar">
        <select className="in" style={{ width: "auto" }} value={orden} onChange={(e) => setOrden(e.target.value as typeof orden)} aria-label="Ordenar por">
          <option value="fecha">Por fecha</option><option value="nombre">Por nombre</option>{bloque === "ejercicios" && <option value="veces">Por veces hecho</option>}
        </select>
        <button type="button" className="b s" onClick={() => setSube(!sube)}>{sube ? "↑ Ascendente" : "↓ Descendente"}</button>
      </div>
      <div className="lista">
        {bloque === "sesiones" ? listaS.map((s) => (
          <button type="button" className="fila" key={s.id} onClick={() => abrirSesion(s)}><div><b>{s.nombre}</b><small>{larga(s.dia)} · {s.minutos} min · {cumple(s)} %</small></div><span className="gris">›</span></button>
        )) : listaE.map((e) => (
          <button type="button" className="fila" key={e.nombre} onClick={() => abrirEjercicio(e)}><div><b>{e.nombre}</b><small>{e.dias.length} {e.dias.length === 1 ? "vez" : "veces"} · última {larga(e.dias.at(-1)!.dia)}</small></div><span className="gris">›</span></button>
        ))}
        {!(bloque === "sesiones" ? listaS : listaE).length && <div className="fila"><small>{sesiones.length ? "No hay nada así." : "Todavía no ha entrenado."}</small></div>}
      </div>

      <dialog ref={ventana} className="ventana" onClick={(e) => { if (e.target === e.currentTarget) ventana.current?.close(); }}>
        <div>
          <div className="flechas"><b>{sesion?.nombre ?? ejercicio?.nombre}</b><button type="button" className="b s" onClick={() => ventana.current?.close()}>Cerrar</button></div>
          {sesion && (
            <>
              <p><small>{larga(sesion.dia)} · {sesion.rutina}</small></p>
              <div className="selector dos-pestanas">
                <button type="button" aria-pressed={ver === "datos"} onClick={() => setVer("datos")}>Datos</button>
                <button type="button" aria-pressed={ver === "estadisticas"} onClick={() => setVer("estadisticas")}>Estadísticas</button>
              </div>
              {ver === "datos" ? (
                datos ? <EntrenoHecho key={sesion.id} series={datos.series} resumen={datos.resumen} graficas={ejercicios} /> : <p><small>{datos === null ? "No se ha podido cargar." : "Cargando…"}</small></p>
              ) : (
                <>
                  <div className="est-cifras">
                    <div><b>{cumple(sesion)} %</b>Cumplimiento</div><div><b>{sesion.minutos} min</b>Duración</div>
                    <div><b>{num(Math.round(sesion.kilos))} kg</b>Kilos movidos</div><div><b>{sesion.esfuerzo ? sesion.esfuerzo + " / 10" : "—"}</b>Esfuerzo</div>
                  </div>
                  <h2>Esta sesión a lo largo del tiempo ({repetidas.length})</h2>
                  {repetidas.length > 1 && <select className="in" value={medida} onChange={(e) => setMedida(e.target.value)} aria-label="Qué dibujar">{DE_SESION.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}
                  <Grafica key={sesion.id + medida} titulo={dibujoS[1]} unidad={dibujoS[2]} puntos={repetidas.map((x) => ({ dia: x.dia, v: dibujoS[3](x) }))} />
                </>
              )}
            </>
          )}
          {ejercicio && <EvolucionEjercicio key={ejercicio.nombre} ejercicio={ejercicio} />}
        </div>
      </dialog>
    </>
  );
}
