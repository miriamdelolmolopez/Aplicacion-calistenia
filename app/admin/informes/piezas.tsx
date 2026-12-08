"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import b from "../../inicio/bento.module.css";
import { dibujarColumnas, dibujarLineas, type SerieGrafica } from "../../inicio/graficasBento";
import IconoBento, { type NombreIconoBento } from "../../inicio/IconoBento";
import i from "./bentoInformes.module.css";
import Segmentado from "./Segmentado";

// Piezas interactivas de Informes (tarjetas de cifra con ventana de detalle, gráficas, anillos y mosaicos). Mismo estilo que el Inicio.

export type Formato = "eur" | "ent" | "pct" | "dias";
const num = (n: number, dec = 0) => n.toLocaleString("es-ES", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const FORMATOS: Record<Formato, (n: number) => string> = {
  eur: (n) => `${num(n)} €`,
  ent: (n) => num(n),
  pct: (n) => `${num(n)} %`,
  dias: (n) => `${num(n, 1)} días`,
};
const COL = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--suave)"];

// Número que sube desde cero al aparecer.
function Cifra({ valor, f }: { valor: number; f: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = f(valor);
      return;
    }
    const t0 = performance.now();
    let id = 0;
    const paso = (t: number) => {
      const u = Math.min(1, (t - t0) / 900);
      el.textContent = f(valor * (1 - Math.pow(1 - u, 3)));
      if (u < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [valor, f]);
  return <span ref={ref}>{f(valor)}</span>;
}

// Gráfica de líneas o columnas. Se anima al aparecer y al cambiar de gráfica, pero no al cambiar el ancho de la pantalla.
export function Grafica({ meses, series, formato, modo, alto = 230 }: { meses: string[]; series: SerieGrafica[]; formato: Formato; modo: "lineas" | "columnas"; alto?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const f = FORMATOS[formato];
    const pintar = (animar: boolean) => (modo === "lineas" ? dibujarLineas(el, meses, series, f, { alto, animar }) : dibujarColumnas(el, meses, series, f, { alto }));
    let ancho = el.clientWidth;
    if (ancho > 0) pintar(true);
    let q = 0;
    const ro = new ResizeObserver(() => {
      if (q) return;
      q = requestAnimationFrame(() => {
        q = 0;
        if (el.clientWidth > 0 && ancho === 0) {
          ancho = el.clientWidth;
          pintar(true);
        } else if (Math.abs(el.clientWidth - ancho) > 2) {
          ancho = el.clientWidth;
          pintar(false);
        }
      });
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (q) cancelAnimationFrame(q);
    };
  }, [meses, series, formato, modo, alto]);
  return <div ref={ref} className={b.grafico} />;
}

export function Alternar({ modo, onCambio }: { modo: "lineas" | "columnas"; onCambio: (m: "lineas" | "columnas") => void }) {
  return (
    <Segmentado
      etiqueta="Tipo de gráfica"
      activo={modo}
      onElegir={(id) => onCambio(id as "lineas" | "columnas")}
      opciones={[
        { id: "lineas", texto: "Líneas", icono: "lineas" },
        { id: "columnas", texto: "Columnas", icono: "columnas" },
      ]}
    />
  );
}

// Tarjeta con una gráfica de meses y el selector Líneas / Columnas.
export function TarjetaGrafica({ titulo, icono, meses, series, formato, leyenda, ancho = "s4", pie }: { titulo: string; icono: NombreIconoBento; meses: string[]; series: SerieGrafica[]; formato: Formato; leyenda?: { n: string; c: string }[]; ancho?: "s2" | "s4"; pie?: ReactNode }) {
  const [modo, setModo] = useState<"lineas" | "columnas">("lineas");
  return (
    <section className={`${b.t} ${b[ancho]}`}>
      <div className={b.cabG}>
        <span className={b.eti}>
          <span className={b.ic}>
            <IconoBento n={icono} />
          </span>
          {titulo}
        </span>
        <Alternar modo={modo} onCambio={setModo} />
      </div>
      {leyenda && (
        <div className={b.leyenda}>
          {leyenda.map((l) => (
            <span key={l.n}>
              <i style={{ ["--c" as string]: l.c }} />
              {l.n}
            </span>
          ))}
        </div>
      )}
      <Grafica meses={meses} series={series} formato={formato} modo={modo} />
      {pie}
    </section>
  );
}

export type SerieKpi = { meses: string[]; d: number[]; p?: number[] };

// Tarjeta de cifra: al pulsarla se abre una ventana con la explicación y, si hay datos mes a mes, su gráfica.
export function TarjetaKpi({ titulo, icono, valor, formato, notas, serie, exp, textoValor, nombreSerie = "Últimos 12 meses" }: { titulo: string; icono: NombreIconoBento; valor: number; formato: Formato; notas?: ReactNode; serie?: SerieKpi; exp: string; textoValor?: string; nombreSerie?: string }) {
  const [abierto, setAbierto] = useState(false);
  const [modo, setModo] = useState<"lineas" | "columnas">("lineas");
  const dlg = useRef<HTMLDialogElement>(null);
  const f = FORMATOS[formato];

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  const ultimos = serie ? serie.d.slice(-6) : [];
  const mx = Math.max(...ultimos, 1);
  const series: SerieGrafica[] = serie ? [{ n: nombreSerie, d: serie.d, c: "var(--acento)" }, ...(serie.p ? [{ n: "Mismo mes del año anterior", d: serie.p, c: "var(--sec)", dash: true }] : [])] : [];

  return (
    <>
      <button type="button" className={`${b.t} ${b.kpi}`} onClick={() => setAbierto(true)} aria-haspopup="dialog">
        <span className={b.ayuda}>
          <IconoBento n="duda" s={16} />
        </span>
        <span className={b.eti}>
          <span className={b.ic}>
            <IconoBento n={icono} />
          </span>
          {titulo}
        </span>
        <span className={b.num}>{textoValor ? textoValor : <Cifra valor={valor} f={f} />}</span>
        {notas}
        {serie && (
          <span className={b.barritas} aria-hidden="true">
            {ultimos.map((v, k) => (
              <span key={k} className={b.bc}>
                <i style={{ height: `${Math.max(4, Math.round((v / mx) * 40))}px`, ["--d" as string]: `${k * 60}ms` }} />
                <em>{serie.meses[serie.meses.length - ultimos.length + k]?.slice(0, 3)}</em>
              </span>
            ))}
          </span>
        )}
      </button>
      <dialog
        ref={dlg}
        className={b.detalle}
        onClose={() => setAbierto(false)}
        onClick={(e) => {
          if (e.target === dlg.current) setAbierto(false);
        }}
      >
        {abierto && (
          <div className={b.in}>
            <button type="button" className={b.x} aria-label="Cerrar" onClick={() => setAbierto(false)} style={{ position: "absolute", top: 14, right: 16, width: 36, height: 36, borderRadius: "50%", background: "var(--suave)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <IconoBento n="x" s={18} />
            </button>
            <div className={i.detalleSerie}>
              <span className={i.detalleTit}>
                <span className={b.ic}>
                  <IconoBento n={icono} />
                </span>
                {titulo}
              </span>
              <span className={i.detalleNum}>{textoValor ? textoValor : f(valor)}</span>
              <p className={b.exp} style={{ padding: 14, borderRadius: 16, background: "var(--suave)", fontSize: "0.95rem", color: "var(--body)" }}>
                {exp}
              </p>
              {serie && (
                <>
                  <Alternar modo={modo} onCambio={setModo} />
                  <div className={b.leyenda}>
                    {series.map((x) => (
                      <span key={x.n}>
                        <i style={{ ["--c" as string]: x.c }} />
                        {x.n}
                      </span>
                    ))}
                  </div>
                  <Grafica meses={serie.meses} series={series} formato={formato} modo={modo} alto={210} />
                </>
              )}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

export type ItemAro = { n: string; v: number; texto?: string };

// Anillo con el reparto; al pasar el ratón por un trozo o una etiqueta se resalta y cambia el centro.
export function Aro({ items, centro, sub, formato = "ent" }: { items: ItemAro[]; centro: string; sub: string; formato?: Formato }) {
  const [sobre, setSobre] = useState<number | null>(null);
  const [listo, setListo] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setListo(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const f = FORMATOS[formato];
  const r = 50;
  const L = 2 * Math.PI * r;
  const suma = items.reduce((a, x) => a + x.v, 0);
  const largos = items.map((it) => (suma > 0 ? (it.v / suma) * L : 0));
  const desplazos = largos.map((_, k) => -largos.slice(0, k).reduce((a, c) => a + c, 0));
  return (
    <div className={b.anillo}>
      <div className={b.rw}>
        <svg viewBox="0 0 130 130" aria-hidden="true">
          <circle cx="65" cy="65" r={r} stroke="var(--suave)" style={{ cursor: "default" }} />
          {items.map((it, k) => {
            if (largos[k] <= 0) return null;
            return (
              <circle
                key={it.n}
                className={sobre === k ? b.on : ""}
                cx="65"
                cy="65"
                r={r}
                stroke={COL[k % COL.length]}
                strokeDashoffset={desplazos[k]}
                style={{ strokeDasharray: listo ? `${Math.max(0, largos[k] - 3)} ${L}` : `0 ${L}`, ["--d" as string]: `${k * 140}ms` }}
                onMouseEnter={() => setSobre(k)}
                onMouseLeave={() => setSobre(null)}
              />
            );
          })}
        </svg>
        <div className={b.cen}>
          <b>{sobre !== null ? (items[sobre].texto ?? f(items[sobre].v)) : centro}</b>
          <span>{sobre !== null ? items[sobre].n.toLowerCase() : sub}</span>
        </div>
      </div>
      <div className={b.chips}>
        {items.map((it, k) => (
          <span key={it.n} className={`${b.chip} ${sobre === k ? b.on : ""}`} onMouseEnter={() => setSobre(k)} onMouseLeave={() => setSobre(null)}>
            <i style={{ background: COL[k % COL.length] }} />
            <span>{it.n}</span>
            <b className={b.cn}>{it.texto ?? f(it.v)}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

export type ItemMosaico = { n: string; v: number; exp: string };

// Mosaico proporcional: el tamaño de cada cuadro es su peso. Al pasar el ratón crece; al pulsar, explica la cifra.
export function Mosaico({ items, unidad }: { items: ItemMosaico[]; unidad: string }) {
  const [elegido, setElegido] = useState<number | null>(null);
  const total = items.reduce((a, x) => a + x.v, 0) || 1;
  if (items.length < 2) return null;
  const pc = (x: ItemMosaico) => Math.round((x.v / total) * 100);
  const [a, ...resto] = items;
  const sr = resto.reduce((s, x) => s + x.v, 0) || 1;
  const anchoA = Math.min(65, Math.max(35, (a.v / total) * 100));
  const minH = resto.length > 2 ? 24 : 28;
  const hs0 = resto.map((x) => Math.max(minH, (x.v / sr) * 100));
  const sh = hs0.reduce((s, x) => s + x, 0);
  const hs = hs0.map((x) => (x / sh) * 100);
  const cuadro = (it: ItemMosaico, k: number, chico: boolean) => (
    <button key={it.n} type="button" className={`${i.mzc} ${i[`mz${Math.min(k + 1, 4)}`]} ${chico ? i.chico : ""}`} aria-pressed={elegido === k} onClick={() => setElegido(elegido === k ? null : k)} style={k === 0 ? { flexBasis: `${anchoA}%` } : undefined}>
      <b>{pc(it)} %</b>
      <span>{it.n}</span>
      <small>
        {num(it.v)} {unidad}
      </small>
    </button>
  );
  const sel = elegido === null ? null : items[elegido];
  return (
    <>
      <div className={i.mz}>
        {cuadro(a, 0, false)}
        <div className={i.mzCol} style={{ gridTemplateRows: hs.map((x) => `${x.toFixed(1)}fr`).join(" ") }}>
          {resto.map((it, k) => cuadro(it, k + 1, hs[k] < 34))}
        </div>
      </div>
      <p className={i.mzExp} aria-live="polite">
        {sel ? (
          <>
            <b>
              {sel.n} · {num(sel.v)} ({pc(sel)} %).
            </b>{" "}
            {sel.exp}
          </>
        ) : (
          "Pulsa un cuadro para ver qué significa."
        )}
      </p>
    </>
  );
}
