"use client";

import { useState } from "react";
import PanelFiltros from "../../PanelFiltros";
import { euros } from "@/lib/formato";
import styles from "../admin.module.css";
import Buscador from "../comunes/Buscador";
import { IconoContacto, IconoEditar, IconoFactura, IconoPerfil } from "../comunes/iconos";
import comunes from "../comunes/comunes.module.css";
import Link from "next/link";
import { leerNumeroFactura } from "@/lib/facturas";

export type FilaPago = {
  id: string;
  persona: string;
  userId: string | null; // null si la persona ya no existe
  telefono: string | null;
  email: string | null;
  tarifa: string;
  importe: number; // céntimos
  descuento: number; // céntimos
  metodo: string;
  metodoNombre: string;
  estado: string; // pagado | pendiente | anulado | rectificativa
  fecha: string; // instante ISO (cuándo se cobró, o cuándo se creó si sigue pendiente)
  facturas: { numero: string; enlace: string; emitida?: string }[]; // la factura de esta línea (en la línea «rectificativa», la rectificativa)
};

const ESTADOS: Record<string, string> = { pagado: "Cobrado", pendiente: "Pendiente", anulado: "Anulado", rectificativa: "Rectificativa" };

function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString("es-ES", { timeZone: "Europe/Madrid", dateStyle: "short", timeStyle: "short" });
}

// Teléfono para WhatsApp: solo cifras y con el prefijo de España si falta.
function paraWhatsapp(tel: string): string {
  const cifras = tel.replace(/\D/g, "");
  return cifras.length === 9 ? `34${cifras}` : cifras;
}

// Número escrito a mano en el filtro: «FS-2026-010» (con serie) o solo «10».
function leerFiltroNumero(texto: string): { serie: string | null; n: number } | null {
  const completo = leerNumeroFactura(texto);
  if (completo) return { serie: completo.serie, n: completo.numero };
  const suelto = /^\d{1,6}$/.exec(texto.trim());
  return suelto ? { serie: null, n: Number(suelto[0]) } : null;
}
const partesNumero = (numero: string) => {
  const m = /^(FS|FR|F)-\d{4}-(\d+)$/.exec(numero);
  return m ? { serie: m[1], n: Number(m[2]) } : null;
};

// Un pago con sus iconos a la derecha: editar, perfil, factura o recibo y contactar.
function FilaDePago({ p }: { p: FilaPago }) {
  const [contactando, setContactando] = useState(false);
  const factura = p.facturas[0];
  const puedeContactar = !!p.userId && !!(p.telefono || p.email);
  return (
    <div className={comunes.fila}>
      <div>
        <strong>{p.persona}</strong>
        <div className={styles.ayuda}>
          {p.tarifa} · {p.metodoNombre} · {fechaHora(p.fecha)}
          {p.descuento > 0 && ` · descuento −${euros(p.descuento)}`}
        </div>
        {contactando && (
          <div className={comunes.contactoPago}>
            {p.telefono && (
              <a href={`https://wa.me/${paraWhatsapp(p.telefono)}`} target="_blank" rel="noopener noreferrer">
                WhatsApp
              </a>
            )}
            {p.email && <a href={`mailto:${p.email}`}>Correo</a>}
            {p.telefono && <a href={`tel:${p.telefono.replace(/\s/g, "")}`}>Llamar</a>}
          </div>
        )}
      </div>
      <div className={comunes.importePago}>
        <strong>{euros(p.importe)}</strong>
        <div>
          <span className={p.estado === "pagado" ? styles.etiquetaSuave : styles.etiqueta}>{ESTADOS[p.estado] ?? p.estado}</span>
          {factura && <div className={styles.ayuda}>{factura.numero}</div>}
        </div>
      </div>
      <div className={comunes.accionesPago}>
        {p.userId && p.estado === "pagado" && (
          <Link href={`/admin/usuarios/${p.userId}/pagos?pestana=historial&editar=${p.id}#pago-${p.id}`} className={comunes.icono} aria-label="Editar el pago" title="Editar el pago">
            <IconoEditar />
          </Link>
        )}
        {p.userId && (
          <Link href={`/admin/usuarios/${p.userId}`} className={comunes.icono} aria-label="Ver perfil" title="Ver perfil">
            <IconoPerfil />
          </Link>
        )}
        {factura && (
          <a href={factura.enlace} download className={comunes.icono} aria-label={`Descargar ${factura.numero}`} title={`Descargar ${factura.numero}`}>
            <IconoFactura />
          </a>
        )}
        {puedeContactar && (
          <button type="button" className={comunes.icono} aria-expanded={contactando} onClick={() => setContactando((c) => !c)} aria-label="Contactar" title="Contactar">
            <IconoContacto />
          </button>
        )}
      </div>
    </div>
  );
}

// Historial de todos los pagos. Arriba: buscar por persona o tarifa y filtrar con el embudo.
export default function HistorialPagos({ pagos }: { pagos: FilaPago[] }) {
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("todos");
  const [metodo, setMetodo] = useState("todos");
  const [tarifa, setTarifa] = useState("todas");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [numDesde, setNumDesde] = useState("");
  const [numHasta, setNumHasta] = useState("");
  const [descargando, setDescargando] = useState<string | null>(null);
  const [avisoDescarga, setAvisoDescarga] = useState("");

  const tarifas = [...new Set(pagos.map((p) => p.tarifa))].sort((a, b) => a.localeCompare(b, "es"));
  const metodos = [...new Map(pagos.map((p) => [p.metodo, p.metodoNombre])).entries()];

  const dia = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/Madrid" });
  const q = busqueda.trim().toLowerCase();
  const nDesde = leerFiltroNumero(numDesde);
  const nHasta = leerFiltroNumero(numHasta);
  const enRangoNumero = (p: FilaPago) => {
    if (!nDesde && !nHasta) return true;
    return p.facturas.some((fa) => {
      const x = partesNumero(fa.numero);
      if (!x) return false;
      return (!nDesde || ((!nDesde.serie || nDesde.serie === x.serie) && x.n >= nDesde.n)) && (!nHasta || ((!nHasta.serie || nHasta.serie === x.serie) && x.n <= nHasta.n));
    });
  };
  // El periodo se mira por la fecha de la factura; si el pago no tiene factura, por la del pago.
  const fechaDe = (p: FilaPago) => dia(p.facturas[0]?.emitida ?? p.fecha);
  const visibles = pagos.filter(
    (p) =>
      (q === "" || p.persona.toLowerCase().includes(q) || p.tarifa.toLowerCase().includes(q) || p.facturas.some((fa) => fa.numero.toLowerCase().includes(q))) &&
      enRangoNumero(p) &&
      (estado === "todos" || p.estado === estado) &&
      (metodo === "todos" || p.metodo === metodo) &&
      (tarifa === "todas" || p.tarifa === tarifa) &&
      (desde === "" || fechaDe(p) >= desde) &&
      (hasta === "" || fechaDe(p) <= hasta),
  );
  const filtros = [estado !== "todos", metodo !== "todos", tarifa !== "todas", desde !== "", hasta !== "", numDesde.trim() !== "", numHasta.trim() !== ""].filter(Boolean).length;
  const facturasVisibles = [...new Map(visibles.flatMap((p) => p.facturas).map((fa) => [fa.enlace, fa])).values()];

  // Baja las facturas que se ven ahora (con el buscador y los filtros) y las junta en un solo archivo ZIP.
  async function descargarTodas() {
    if (facturasVisibles.length === 0 || descargando) return;
    setAvisoDescarga("");
    const { zipSync } = await import("fflate");
    const archivos: Record<string, Uint8Array> = {};
    let hechas = 0;
    let falladas = 0;
    const cola = [...facturasVisibles];
    setDescargando(`0 de ${cola.length}`);
    const trabajador = async () => {
      for (let fa = cola.shift(); fa; fa = cola.shift()) {
        try {
          const r = await fetch(fa.enlace);
          if (!r.ok) throw new Error(String(r.status));
          const nombre = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? `${fa.numero}.pdf`;
          archivos[nombre] = new Uint8Array(await r.arrayBuffer());
        } catch {
          falladas++;
        }
        hechas++;
        setDescargando(`${hechas} de ${facturasVisibles.length}`);
      }
    };
    await Promise.all([trabajador(), trabajador(), trabajador(), trabajador()]);
    if (Object.keys(archivos).length > 0) {
      const url = URL.createObjectURL(new Blob([zipSync(archivos, { level: 0 }) as BlobPart], { type: "application/zip" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "facturas.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    setDescargando(null);
    setAvisoDescarga(falladas ? `Se han descargado ${Object.keys(archivos).length} facturas; ${falladas} no se han podido bajar. Prueba otra vez.` : "");
  }
  const total = visibles.filter((p) => p.estado === "pagado").reduce((s, p) => s + p.importe, 0);

  return (
    <div>
      <PanelFiltros activos={filtros} buscador={<Buscador valor={busqueda} alCambiar={setBusqueda} placeholder="Buscar persona, tarifa o nº de factura…" />}>
        <div className={styles.campo}>
          <label htmlFor="hp-estado">Estado</label>
          <select id="hp-estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="todos">Todos</option>
            <option value="pagado">Cobrados</option>
            <option value="pendiente">Pendientes</option>
            <option value="anulado">Anulados</option>
            <option value="rectificativa">Rectificativas</option>
          </select>
        </div>
        <div className={styles.campo}>
          <label htmlFor="hp-metodo">Forma de pago</label>
          <select id="hp-metodo" value={metodo} onChange={(e) => setMetodo(e.target.value)}>
            <option value="todos">Todas</option>
            {metodos.map(([clave, nombre]) => (
              <option key={clave} value={clave}>
                {nombre}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.campo}>
          <label htmlFor="hp-tarifa">Tarifa</label>
          <select id="hp-tarifa" value={tarifa} onChange={(e) => setTarifa(e.target.value)}>
            <option value="todas">Todas</option>
            {tarifas.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.campo}>
          <label htmlFor="hp-ndesde">Desde la factura nº</label>
          <input id="hp-ndesde" type="text" inputMode="text" placeholder="FS-2026-010 o 10" value={numDesde} onChange={(e) => setNumDesde(e.target.value)} />
        </div>
        <div className={styles.campo}>
          <label htmlFor="hp-nhasta">Hasta la factura nº</label>
          <input id="hp-nhasta" type="text" inputMode="text" placeholder="FS-2026-030 o 30" value={numHasta} onChange={(e) => setNumHasta(e.target.value)} />
        </div>
        <div className={styles.campo}>
          <label htmlFor="hp-desde">Desde</label>
          <input id="hp-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </div>
        <div className={styles.campo}>
          <label htmlFor="hp-hasta">Hasta</label>
          <input id="hp-hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
      </PanelFiltros>

      <p className={styles.ayuda}>
        {visibles.length} {visibles.length === 1 ? "pago" : "pagos"} · cobrado en estos: <strong>{euros(total)}</strong>
      </p>
      <p>
        <button type="button" className={styles.botonSecundario} onClick={descargarTodas} disabled={facturasVisibles.length === 0 || !!descargando}>
          {descargando ? `Preparando facturas… ${descargando}` : `Descargar facturas (${facturasVisibles.length}) en un ZIP`}
        </button>
      </p>
      {avisoDescarga && <p className={styles.ayuda}>{avisoDescarga}</p>}
      {visibles.length === 0 && <p className={comunes.sinResultados}>No hay pagos con ese filtro.</p>}
      {visibles.map((p) => (
        <FilaDePago key={p.id} p={p} />
      ))}
    </div>
  );
}
