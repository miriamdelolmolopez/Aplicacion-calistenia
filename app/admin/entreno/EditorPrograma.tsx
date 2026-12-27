"use client";

import { DndContext, DragOverlay, PointerSensor, TouchSensor, closestCenter, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { createPortal } from "react-dom";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { MUSCULOS } from "@/lib/ejercicios";
import { minutosDe, type Cat, type Item, type Programa, type Sesion } from "@/lib/entrenamiento";
import { COLUMNAS, columnasDe, serieNueva, textoColumna } from "@/lib/programa";
import { Elegir, EtiquetasLibres, limpio } from "./Selectores";
import Editor, { type EjercicioCreado } from "./ejercicio/[id]/Editor";
import { guardarPrograma, listaBiblioteca, opcionesEjercicio, traerSesion } from "./acciones";

const uid = () => crypto.randomUUID() as string;
const VISIBLES = COLUMNAS.filter((c) => !("oculta" in c && c.oculta));

const Reloj = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
const Pesa = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" /></svg>;
const Cadena = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1" /></svg>;

// Tres valores a elegir y, al final, el descanso.
const columnasNuevas = (tipo: string) => { const v = columnasDe(tipo).filter((c) => c && c !== "resto").slice(0, 3); while (v.length < 3) v.push(""); return [...v, "resto"]; };

function nuevoItem(e: Cat): Item {
  return { id: uid(), ejercicio_id: e.id, seccion: null, unido: false, nota: "", columnas: columnasNuevas(e.tipo), series: [serieNueva(e.tipo), serieNueva(e.tipo), serieNueva(e.tipo)], descanso_seg: 60, alternativas: [] };
}

// Copia con identificadores nuevos: lo que se cambie aquí no toca la sesión original de la biblioteca.
function copiaSesion(s: Sesion): Sesion {
  return { ...s, id: uid(), archivada: false, secciones: [], items: s.items.map((i) => ({ ...i, id: uid(), seccion: null, series: i.series.map((x) => ({ ...x })), columnas: [...i.columnas], alternativas: [...i.alternativas] })) };
}

// Las ventanas emergentes se pintan en el <body>: dentro del editor (que es un «contenedor») se quedarían pequeñas y transparentes.
function Modal({ titulo, cerrar, ancho, children }: { titulo: string; cerrar: () => void; ancho?: boolean; children: React.ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="ed-modal" role="dialog" aria-label={titulo} onClick={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
      <div className={"tarj" + (ancho ? " ancho" : "")}>{children}</div>
    </div>, document.body);
}

const Mas = () => <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M7 1.5v11M1.5 7h11" /></svg>;

function Ranura({ i, n, unido, alternar, anadir }: { i: number; n: number; unido: boolean; alternar: () => void; anadir: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `ranura:${i}` });
  return (
    <div ref={setNodeRef} className={"ed-ranura" + (isOver ? " sobre" : "") + (i === 0 ? " primera" : "")}>
      <span className="ed-raya" />
      {i > 0 && i < n && (
        <button type="button" className={"ed-cadena" + (unido ? " on" : "")} onClick={alternar} title={unido ? "Quitar superserie" : "Unir en superserie"} aria-pressed={unido}>
          <Cadena />{unido && <small>Superserie</small>}
        </button>
      )}
      {n > 0 && i > 0 && <button type="button" className="ed-cadena ed-suma" onClick={anadir} title="Añadir ejercicio aquí" aria-label="Añadir ejercicio aquí"><Mas /></button>}
    </div>
  );
}

function FilaBiblioteca({ e, onAnadir }: { e: Cat; onAnadir: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `bib:${e.id}` });
  return (
    <div ref={setNodeRef} className={"ed-bib" + (isDragging ? " arrastrando" : "")} {...attributes} {...listeners}>
      <span><b>{e.nombre}</b><small>{e.musculo}</small></span>
      <button type="button" aria-label={`Añadir ${e.nombre}`} onPointerDown={(x) => x.stopPropagation()} onClick={onAnadir}><Mas /></button>
    </div>
  );
}

// Tarjeta de sesión: se arrastra para cambiar el orden dentro de la rutina.
function TarjetaSesion({ s, activa, onElige, onDuplica, onQuita }: { s: Sesion; activa: boolean; onElige: () => void; onDuplica: () => void; onQuita: () => void }) {
  const arr = useDraggable({ id: `ses:${s.id}` });
  const sol = useDroppable({ id: `sesdrop:${s.id}` });
  return (
    <div ref={(el) => { arr.setNodeRef(el); sol.setNodeRef(el); }} className={"ed-tarj" + (activa ? " sel" : "") + (sol.isOver && !arr.isDragging ? " sobre" : "") + (arr.isDragging ? " arrastrando" : "")} {...arr.attributes} {...arr.listeners}>
      <button type="button" className="ed-tarj-b" onClick={onElige}><b>{s.nombre || "Sin nombre"}</b><small>{s.items.length} {s.items.length === 1 ? "ejercicio" : "ejercicios"}{s.items.length ? ` · ${minutosDe(s.items)} min` : ""}</small></button>
      <details className="mn" onPointerDown={(x) => x.stopPropagation()}><summary aria-label="Opciones">⋮</summary><div><button type="button" onClick={onDuplica}>Duplicar</button><button type="button" onClick={onQuita}>Quitar</button></div></details>
    </div>
  );
}

function PanelEjercicios({ cat, onAnadir, onCreado }: { cat: Cat[]; onAnadir: (e: Cat) => void; onCreado: (e: Cat) => void }) {
  const [q, setQ] = useState("");
  const [musculo, setMusculo] = useState("");
  const [filtros, setFiltros] = useState(false);
  const [crear, setCrear] = useState(false);
  const [abierto, setAbierto] = useState(false); // solo se recoge en pantallas estrechas (lo decide el CSS)
  const [opc, setOpc] = useState<{ etiquetas: string[]; materiales: string[] } | null>(null);
  const lista = cat.filter((e) => limpio(e.nombre).includes(limpio(q)) && (!musculo || e.musculos.includes(musculo)));
  const abrirCrear = () => { setAbierto(true); setCrear(true); if (!opc) void opcionesEjercicio().then(setOpc); };
  return (
    <aside className={"ed-panel ed-ejerc" + (abierto ? "" : " cerrado")}>
      <div className="ed-panel-cab"><button type="button" className="ed-titulo-panel" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}><h3>Ejercicios</h3><span className="ed-flecha">{abierto ? "▴" : "▾"}</span></button><button type="button" className="ed-mas" aria-label="Crear ejercicio" onClick={abrirCrear}><Mas /></button></div>
      <div className="ed-cuerpo">
      <div className="ed-buscar"><input type="search" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar ejercicio" /><button type="button" className={"b s" + (musculo ? " act" : "")} onClick={() => setFiltros(!filtros)}>Filtros</button></div>
      {filtros && <Elegir titulo="Músculo" vacio="Todos los músculos" valor={musculo} onChange={setMusculo} opciones={MUSCULOS.map((m) => ({ valor: m.valor, texto: m.es }))} />}
      <div className="ed-lista">
        {lista.map((e) => <FilaBiblioteca key={e.id} e={e} onAnadir={() => onAnadir(e)} />)}
        {!lista.length && <small className="gris" style={{ padding: 10 }}>No hay ejercicios así</small>}
      </div>
      </div>
      {crear && (
        <Modal titulo="Crear ejercicio" ancho cerrar={() => setCrear(false)}>
          <div className="ed-panel-cab"><h3>Ejercicio nuevo</h3><button type="button" className="atras" onClick={() => setCrear(false)}>Cerrar</button></div>
          {opc ? <Editor id={null} e={{ nombre: "", tipo: "repeticiones", dificultad: "", descripcion: "", video: "", etiquetas: [], materiales: [], musculos: [] }} etiquetas={opc.etiquetas} materiales={opc.materiales}
            alGuardar={(x: EjercicioCreado) => { onCreado({ id: x.id, nombre: x.nombre, tipo: x.tipo, musculo: x.musculo, musculos: x.musculos }); setCrear(false); }} /> : <small className="gris">Cargando…</small>}
        </Modal>
      )}
    </aside>
  );
}

function TarjetaEjercicio({ it, e, cat, onCambia, onQuita, enlazado }: { it: Item; e: Cat | undefined; cat: Cat[]; onCambia: (x: Item) => void; onQuita: () => void; enlazado: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `item:${it.id}` });
  const [alt, setAlt] = useState(false);
  const [qa, setQa] = useState("");
  const set = (p: Partial<Item>) => onCambia({ ...it, ...p });
  const celda = (n: number, c: string, v: string) => set({ series: it.series.map((s, k) => (k === n ? { ...s, [c]: v } : s)) });
  const opciones = (actual: string) => (actual && !VISIBLES.some((c) => c.valor === actual) ? [...VISIBLES, { valor: actual, texto: textoColumna(actual), ejemplo: "" }] : VISIBLES);
  const altCat = it.alternativas.map((id) => cat.find((x) => x.id === id)).filter(Boolean) as Cat[];
  return (
    <div ref={setNodeRef} className={"ed-item" + (isDragging ? " arrastrando" : "") + (it.unido || enlazado ? " unido" : "")}>
      <div className="ed-item-cab" {...attributes} {...listeners}>
        <span className="ed-asa" aria-label="Arrastrar">⋮⋮</span>
        <b>{e?.nombre ?? "Ejercicio"}</b>
        <details className="mn" onPointerDown={(x) => x.stopPropagation()}><summary aria-label="Opciones">⋮</summary>
          <div>
            <button type="button" onClick={(x) => { setAlt(true); (x.currentTarget.closest("details") as HTMLDetailsElement).open = false; }}>Añadir alternativa</button>
            <button type="button" onClick={onQuita}>Quitar ejercicio</button>
          </div>
        </details>
      </div>
      <textarea className="ampliable ed-nota" rows={1} placeholder="Notas para la persona (se ven mientras entrena)" maxLength={300} value={it.nota} onChange={(x) => set({ nota: x.target.value })} />
      <label className="ed-video">Vídeo (solo en esta rutina)<input type="url" placeholder="https://" maxLength={300} value={it.video ?? e?.video ?? ""} onChange={(x) => set({ video: x.target.value === (e?.video ?? "") ? undefined : x.target.value })} /></label>
      <div className="ed-series">
        <div className="ed-fila ed-cab">
          <span>Set</span>
          {it.columnas.map((c, k) => (
            <select key={k} value={c} onChange={(x) => set({ columnas: it.columnas.map((y, j) => (j === k ? x.target.value : y)) })} aria-label={`Valor ${k + 1}`}>
              <option value="">—</option>{opciones(c).map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
            </select>
          ))}
          <span />
        </div>
        {it.series.map((s, n) => (
          <div className="ed-fila" key={n}>
            <span className="ed-num">{n + 1}</span>
            {it.columnas.map((c, k) => (c ? <input key={k} value={s[c as keyof typeof s] ?? ""} placeholder={COLUMNAS.find((x) => x.valor === c)?.ejemplo} onChange={(x) => celda(n, c, x.target.value)} inputMode="text" aria-label={`${textoColumna(c)}, set ${n + 1}`} /> : <span key={k} />))}
            {it.series.length > 1 ? <button type="button" className="ed-x" aria-label={`Quitar set ${n + 1}`} onClick={() => set({ series: it.series.filter((_, j) => j !== n) })}>×</button> : <span />}
          </div>
        ))}
        <button type="button" className="ed-addset" onClick={() => set({ series: [...it.series, { ...(it.series[it.series.length - 1] ?? {}) }].slice(0, 20) })}><span><Mas /></span> Añadir set</button>
      </div>
      {altCat.length > 0 && (
        <div className="ed-alts"><small>Alternativas (la persona puede elegir):</small>
          {altCat.map((a) => <span className="chip puesta" key={a.id}>{a.nombre}<button type="button" aria-label={`Quitar ${a.nombre}`} onClick={() => set({ alternativas: it.alternativas.filter((x) => x !== a.id) })}>×</button></span>)}
        </div>
      )}
      {alt && (
        <div className="selector"><input autoFocus placeholder="Buscar ejercicio alternativo" value={qa} onChange={(x) => setQa(x.target.value)} />
          <div className="deslizar">
            {cat.filter((x) => x.id !== it.ejercicio_id && !it.alternativas.includes(x.id) && limpio(x.nombre).includes(limpio(qa))).slice(0, 40).map((x) => <button type="button" key={x.id} onClick={() => { set({ alternativas: [...it.alternativas, x.id] }); setAlt(false); setQa(""); }}>{x.nombre}</button>)}
          </div>
          <button type="button" className="atras" onClick={() => setAlt(false)}>Cerrar</button>
        </div>
      )}
    </div>
  );
}

function VistaSesion({ s, cat, etq, onCambia, onAnadir }: { s: Sesion; cat: Cat[]; etq: string[]; onCambia: (s: Sesion) => void; onAnadir: (i: number) => void }) {
  const porId = useMemo(() => new Map(cat.map((e) => [e.id, e])), [cat]);
  return (
    <div className="ed-sesion">
      <input className="ed-titulo" value={s.nombre} maxLength={80} onChange={(e) => onCambia({ ...s, nombre: e.target.value })} aria-label="Nombre" placeholder="Nombre de la sesión" />
      <textarea className="ampliable" rows={2} placeholder="Descripción (opcional)" maxLength={1000} value={s.nota} onChange={(e) => onCambia({ ...s, nota: e.target.value })} aria-label="Descripción" />
      <div className="ed-datos"><span><Reloj /> {s.items.length ? `${minutosDe(s.items)} min` : "— min"}</span><span className="ed-sep" /><span><Pesa /> {s.items.length} {s.items.length === 1 ? "ejercicio" : "ejercicios"}</span></div>
      <EtiquetasLibres valor={s.etiquetas} onChange={(v) => onCambia({ ...s, etiquetas: v })} todas={etq} />
      {s.items.length === 0 && <Ranura i={0} n={0} unido={false} alternar={() => {}} anadir={() => onAnadir(0)} />}
      {s.items.length === 0 && <button type="button" className="ed-vacio" onClick={() => onAnadir(0)}><b>+ Añadir ejercicio</b><small>Púlsalo para elegir el primero.</small></button>}
      {s.items.map((it, i) => (
        <div key={it.id}>
          <Ranura anadir={() => onAnadir(i)} i={i} n={s.items.length} unido={it.unido} alternar={() => onCambia({ ...s, items: s.items.map((x, j) => (j === i ? { ...x, unido: !x.unido } : x)) })} />
          <TarjetaEjercicio enlazado={!!s.items[i + 1]?.unido} it={it} e={porId.get(it.ejercicio_id)} cat={cat} onCambia={(x) => onCambia({ ...s, items: s.items.map((y) => (y.id === x.id ? x : y)) })} onQuita={() => onCambia({ ...s, items: s.items.filter((y) => y.id !== it.id).map((y, j) => (j === i ? { ...y, unido: false } : y)) })} />
        </div>
      ))}
      {s.items.length > 0 && <Ranura i={s.items.length} n={s.items.length} unido={false} alternar={() => {}} anadir={() => onAnadir(s.items.length)} />}
    </div>
  );
}

export default function EditorPrograma({ modo, rutinaId, inicial, catalogo, etiquetas, encabezado }: {
  modo: "rutina" | "sesion"; rutinaId: string; inicial: Programa; catalogo: Cat[]; etiquetas: string[]; encabezado?: React.ReactNode;
}) {
  const [p, setP] = useState<Programa>(() => ({ ...inicial, sesiones: inicial.sesiones.filter((s) => !s.archivada).concat(inicial.sesiones.filter((s) => s.archivada)) }));
  const visibles = p.sesiones.filter((s) => !s.archivada);
  const [selId, setSelId] = useState(visibles[0]?.id ?? "");
  const [cat, setCat] = useState(catalogo);
  const [sucio, setSucio] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, guardar] = useTransition();
  const [agregar, setAgregar] = useState<null | "elegir" | "nueva" | "biblioteca">(null);
  const [nombreNueva, setNombreNueva] = useState("");
  const [biblio, setBiblio] = useState<{ id: string; nombre: string; etiquetas: string[]; ejercicios: number }[] | null>(null);
  const [qb, setQb] = useState("");
  const [sitio, setSitio] = useState<number | null>(null);
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const dndId = useId();
  const sel = visibles.find((s) => s.id === selId) ?? visibles[0];
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }));
  const todasEtq = useMemo(() => [...new Set([...etiquetas, ...p.sesiones.flatMap((s) => s.etiquetas), ...p.etiquetas])].sort((a, b) => a.localeCompare(b, "es")), [etiquetas, p]);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sucio) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [sucio]);

  const cambiaSesion = (s: Sesion) => { setP((a) => ({ ...a, sesiones: a.sesiones.map((x) => (x.id === s.id ? s : x)), ...(modo === "sesion" ? { nombre: s.nombre } : {}) })); setSucio(true); };
  const cambiaP = (x: Partial<Programa>) => { setP((a) => ({ ...a, ...x })); setSucio(true); };
  const insertar = (idx: number, e: Cat) => { if (!sel) return; const it = nuevoItem(e); cambiaSesion({ ...sel, items: [...sel.items.slice(0, idx), it, ...sel.items.slice(idx)] }); };
  const alFinal = (e: Cat) => sel && insertar(sel.items.length, e);

  function soltar(ev: DragEndEvent) {
    setArrastrando(null);
    const over = ev.over ? String(ev.over.id) : "";
    const act = String(ev.active.id);
    if (act.startsWith("ses:")) {
      if (!over.startsWith("sesdrop:")) return;
      const de = act.slice(4), a = over.slice(8);
      if (de === a) return;
      setP((x) => { const l = [...x.sesiones]; const i = l.findIndex((y) => y.id === de); const [m] = l.splice(i, 1); l.splice(l.findIndex((y) => y.id === a) + (i < l.length && i < x.sesiones.findIndex((y) => y.id === a) ? 1 : 0), 0, m); return { ...x, sesiones: l }; });
      setSucio(true);
      return;
    }
    if (!sel || !over.startsWith("ranura:")) return;
    const idx = Number(over.slice(7));
    const id = String(ev.active.id);
    if (id.startsWith("bib:")) { const e = cat.find((x) => x.id === id.slice(4)); if (e) insertar(idx, e); return; }
    const from = sel.items.findIndex((x) => `item:${x.id}` === id);
    if (from < 0 || idx === from || idx === from + 1) return;
    const lista = sel.items.map((x) => ({ ...x }));
    const siguiente = sel.items[from + 1]?.id;
    const [m] = lista.splice(from, 1);
    const a = idx > from ? idx - 1 : idx;
    lista.splice(a, 0, m);
    // Lo que se mueve deja de estar unido, y también lo que iba pegado a él por detrás.
    for (const x of lista) if (x.id === m.id || x.id === siguiente || x.id === lista[a + 1]?.id) x.unido = false;
    cambiaSesion({ ...sel, items: lista });
  }

  const nueva = () => { const s: Sesion = { id: uid(), nombre: nombreNueva.trim() || `Día ${visibles.length + 1}`, nota: "", etiquetas: [], archivada: false, secciones: [], items: [] }; setP((a) => ({ ...a, sesiones: [...a.sesiones, s] })); setSelId(s.id); setSucio(true); setAgregar(null); setNombreNueva(""); };
  const traer = (id: string) => { void (async () => { const s = await traerSesion(id); if (!s) { setAviso({ ok: false, t: "No se ha podido traer esa sesión." }); return; } const c = copiaSesion(s); setP((a) => ({ ...a, sesiones: [...a.sesiones, c] })); setSelId(c.id); setSucio(true); setAgregar(null); })(); };
  const abrirAgregar = () => setAgregar("elegir");
  const duplicar = (s: Sesion) => { const c = copiaSesion(s); c.nombre = `${s.nombre} (copia)`.slice(0, 80); setP((a) => ({ ...a, sesiones: [...a.sesiones, c] })); setSelId(c.id); setSucio(true); };
  const quitar = (s: Sesion) => { if (visibles.length <= 1) { setAviso({ ok: false, t: "Tiene que quedar al menos una sesión." }); return; } if (!window.confirm(`¿Quitar «${s.nombre}» de la rutina?`)) return; setP((a) => ({ ...a, sesiones: a.sesiones.filter((x) => x.id !== s.id) })); setSelId(visibles.find((x) => x.id !== s.id)!.id); setSucio(true); };

  const hacerGuardar = () => guardar(async () => {
    const r = await guardarPrograma(rutinaId, p);
    if (r.ok) { setSucio(false); setAviso({ ok: true, t: "Guardado" }); } else setAviso({ ok: false, t: r.error });
  });

  const arrastradoCat = arrastrando?.startsWith("bib:") ? cat.find((x) => x.id === arrastrando.slice(4)) : undefined;
  const arrastradoItem = arrastrando?.startsWith("item:") && sel ? sel.items.find((x) => `item:${x.id}` === arrastrando) : undefined;
  const nombreArr = arrastrando?.startsWith("ses:") ? p.sesiones.find((x) => `ses:${x.id}` === arrastrando)?.nombre : arrastradoCat?.nombre ?? (arrastradoItem ? cat.find((x) => x.id === arrastradoItem.ejercicio_id)?.nombre : "");

  return (
    <div className="ed" ref={raiz}>
      {encabezado}
      {modo === "rutina" && (
        <div className="ed-rutina">
          <input className="ed-titulo" value={p.nombre} maxLength={80} onChange={(e) => cambiaP({ nombre: e.target.value })} aria-label="Nombre de la rutina" placeholder="Nombre de la rutina" />
          <textarea className="ampliable" rows={2} placeholder="Descripción de la rutina (opcional)" maxLength={1000} value={p.nota} onChange={(e) => cambiaP({ nota: e.target.value })} aria-label="Descripción de la rutina" />
          <EtiquetasLibres titulo="Etiquetas de la rutina" valor={p.etiquetas} onChange={(v) => cambiaP({ etiquetas: v })} todas={todasEtq} />
        </div>
      )}
      <DndContext id={dndId} sensors={sensores} collisionDetection={(a) => { const pref = String(a.active.id).startsWith("ses:") ? "sesdrop:" : "ranura:"; return closestCenter({ ...a, droppableContainers: a.droppableContainers.filter((c) => String(c.id).startsWith(pref)) }); }} onDragStart={(e) => setArrastrando(String(e.active.id))} onDragEnd={soltar} onDragCancel={() => setArrastrando(null)}>
        <div className={modo === "rutina" ? "ed-rejilla tres" : "ed-rejilla dos"}>
          {modo === "rutina" && (
            <aside className="ed-panel ed-sesiones">
              <div className="ed-panel-cab"><h3>Sesiones</h3><button type="button" className="ed-mas" aria-label="Añadir sesión" onClick={abrirAgregar}><Mas /></button></div>
              {visibles.map((s) => <TarjetaSesion key={s.id} s={s} activa={s.id === sel?.id} onElige={() => setSelId(s.id)} onDuplica={() => duplicar(s)} onQuita={() => quitar(s)} />)}
            </aside>
          )}
          {modo === "sesion" && <PanelEjercicios cat={cat} onAnadir={alFinal} onCreado={(e) => setCat((c) => [...c, e].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")))} />}
          <div className="ed-centro">
            {sel ? <VistaSesion s={sel} cat={cat} etq={todasEtq} onCambia={cambiaSesion} onAnadir={setSitio} /> : <p className="gris">No hay ninguna sesión.</p>}
            <div className="ed-guardar">
              {aviso && <small className={aviso.ok ? "ok" : "mal"} role="status">{aviso.t}</small>}
              <button type="button" className="b ancho" disabled={guardando} onClick={hacerGuardar}>{guardando ? "Guardando…" : sucio ? "Guardar" : "Guardado"}</button>
            </div>
          </div>
          {modo === "rutina" && <PanelEjercicios cat={cat} onAnadir={alFinal} onCreado={(e) => setCat((c) => [...c, e].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")))} />}
        </div>
        <DragOverlay>{nombreArr ? <div className="ed-flota">{nombreArr}</div> : null}</DragOverlay>
      </DndContext>

      {sitio !== null && (
        <Modal titulo="Añadir ejercicio" cerrar={() => setSitio(null)}>
          <div className="flechas"><h3>Añadir ejercicio</h3><button type="button" className="b s" onClick={() => setSitio(null)}>Cerrar</button></div>
          <PanelEjercicios cat={cat} onAnadir={(e) => { insertar(sitio, e); setSitio(null); }} onCreado={(e) => setCat((c) => [...c, e].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")))} />
        </Modal>
      )}
      {agregar === "elegir" && (
        <Modal titulo="Añadir sesión" cerrar={() => setAgregar(null)}>
          <h3>Añadir sesión</h3>
          <button type="button" className="b ancho" onClick={() => setAgregar("nueva")}>Sesión nueva</button>
          <button type="button" className="b s ancho" onClick={() => { setAgregar("biblioteca"); if (!biblio) void listaBiblioteca().then(setBiblio); }}>Sesión de la biblioteca</button>
        </Modal>
      )}
      {agregar === "nueva" && (
        <Modal titulo="Sesión nueva" cerrar={() => setAgregar(null)}>
          <h3>Sesión nueva</h3>
          <input className="ed-campo" autoFocus placeholder="Nombre de la sesión" value={nombreNueva} maxLength={80} onChange={(e) => setNombreNueva(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") nueva(); }} />
          <button type="button" className="b ancho" onClick={nueva}>Crear</button>
        </Modal>
      )}
      {agregar === "biblioteca" && (
        <Modal titulo="Sesión de la biblioteca" cerrar={() => setAgregar(null)}>
          <h3>Sesión de la biblioteca</h3>
          <input type="search" autoFocus placeholder="Buscar" value={qb} onChange={(e) => setQb(e.target.value)} />
          <div className="ed-lista">
            {(biblio ?? []).filter((b) => limpio(b.nombre).includes(limpio(qb))).map((b) => <button type="button" className="ed-bib" key={b.id} onClick={() => traer(b.id)}><span><b>{b.nombre}</b><small>{b.ejercicios} ejercicios{b.etiquetas.length ? ` · ${b.etiquetas.join(", ")}` : ""}</small></span></button>)}
            {biblio && !biblio.length && <small className="gris" style={{ padding: 10 }}>No hay sesiones en la biblioteca.</small>}
            {!biblio && <small className="gris" style={{ padding: 10 }}>Cargando…</small>}
          </div>
        </Modal>
      )}
    </div>
  );
}
