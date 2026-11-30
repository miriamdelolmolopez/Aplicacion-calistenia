// Dibuja la factura (simplificada, normal o rectificativa) en PDF. No depende de nada de la app,
// así sirve igual para las facturas de CalisCoach y para las que se hacen sueltas, fuera de la app.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export type DatosFactura = {
  numero: string; // FS-2026-001
  rectificativa: boolean;
  rectificaA?: string | null; // número de la factura que corrige
  motivo?: string | null;
  fechaEmision: string; // instante ISO o AAAA-MM-DD
  emisor: { nombre: string; nif: string; direccion: string; email?: string; telefono?: string };
  cliente?: { nombre: string; dni?: string | null } | null; // el DNI solo sale en facturas de 400 € o más
  concepto: string;
  cantidad: number;
  precio: number; // céntimos, precio de una unidad con IVA incluido (negativo en rectificativas)
  subtotal: number; // céntimos, cantidad × precio (antes del descuento)
  ivaPorcentaje: number;
  base: number; // céntimos, base imponible (sin IVA, ya con el descuento)
  iva: number; // céntimos
  total: number; // céntimos
  descuento?: { porcentaje: number; importe: number } | null; // importe en céntimos, con el mismo signo que el subtotal
  fechaPago: string;
  formaPago: string;
  mes?: string | null; // «noviembre 2026»
  cubre?: string | null; // «14 dic 2026 – 13 ene 2027»
  idioma?: "es" | "en";
};

// Las letras estándar de PDF no tienen todos los símbolos: lo que no existe se cambia por «?».
const limpiar = (s: string) => s.replace(/[^ -~ -ÿ–—‘’“”•…€]/g, "?");

const GRIS_CLARO = rgb(0.94, 0.94, 0.935); // fondo de banda, tabla y total
const TEXTO = rgb(0.169, 0.169, 0.165); // #2B2B2A
const GRIS = rgb(0.45, 0.45, 0.43);
const LINEA = rgb(0.85, 0.85, 0.84);

export async function dibujarFactura(d: DatosFactura): Promise<Uint8Array> {
  const es = d.idioma !== "en";
  const loc = es ? "es-ES" : "en-GB";
  const euros = (c: number) => new Intl.NumberFormat(loc, { style: "currency", currency: "EUR" }).format(c / 100);
  const instante = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00Z`) : new Date(v));
  const fecha = (v: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric" }).format(instante(v)).replace(/\//g, " / ");
  const fechaLarga = (v: string) => new Intl.DateTimeFormat(loc, { timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric" }).format(instante(v));

  const pdf = await PDFDocument.create();
  pdf.setTitle(`${d.numero}`);
  pdf.setAuthor(d.emisor.nombre);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28;
  const H = 841.89;
  const M = 48;
  const pagina: PDFPage = pdf.addPage([W, H]);

  const t = (txt: string, x: number, y: number, tam: number, fuente: PDFFont = normal, color = TEXTO) =>
    pagina.drawText(limpiar(txt), { x, y, size: tam, font: fuente, color });
  const ancho = (txt: string, tam: number, fuente: PDFFont = normal) => fuente.widthOfTextAtSize(limpiar(txt), tam);
  const der = (txt: string, xDer: number, y: number, tam: number, fuente: PDFFont = normal, color = TEXTO) =>
    t(txt, xDer - ancho(txt, tam, fuente), y, tam, fuente, color);
  const raya = (y: number, color = LINEA, grosor = 0.7) => pagina.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: grosor, color });
  const partir = (txt: string, max: number, tam: number, fuente: PDFFont = normal): string[] => {
    const lineas: string[] = [];
    let actual = "";
    for (const palabra of limpiar(txt).split(/\s+/)) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (fuente.widthOfTextAtSize(prueba, tam) > max && actual) {
        lineas.push(actual);
        actual = palabra;
      } else actual = prueba;
    }
    if (actual) lineas.push(actual);
    return lineas;
  };

  // ── Título (banda gris clara sobre fondo blanco) ────────────────────────────────────────────
  const titulo = d.rectificativa
    ? es ? "FACTURA RECTIFICATIVA" : "CORRECTIVE INVOICE"
    : d.numero.startsWith("F-")
      ? es ? "FACTURA" : "INVOICE"
      : es ? "FACTURA SIMPLIFICADA" : "SIMPLIFIED INVOICE";
  pagina.drawRectangle({ x: M, y: H - M - 46, width: W - M * 2, height: 46, color: GRIS_CLARO });
  t(titulo, M + 18, H - M - 29, 18, negrita, TEXTO);

  // ── Fecha y número ──────────────────────────────────────────────────────────────────────────
  let y = H - M - 46 - 34;
  t(es ? "Fecha" : "Date", M, y, 8.5, normal, GRIS);
  t(fecha(d.fechaEmision), M, y - 17, 14, negrita);
  der(es ? "Nº de factura" : "Invoice no.", W - M, y, 8.5, normal, GRIS);
  der(d.numero, W - M, y - 17, 14, negrita);
  if (d.rectificativa && d.rectificaA) der(`${es ? "Rectifica a" : "Corrects"} ${d.rectificaA}`, W - M, y - 33, 9.5, normal, GRIS);

  // ── Datos de quien factura (y de la clienta, si hay) ───────────────────────────────────────
  y -= 62;
  const yDatos = y;
  t(es ? "DATOS DEL EMISOR" : "ISSUED BY", M, y, 8, negrita, GRIS);
  y -= 16;
  t(d.emisor.nombre, M, y, 11, negrita);
  y -= 14;
  t(`NIF ${d.emisor.nif}`, M, y, 9.5);
  y -= 13;
  for (const l of partir(d.emisor.direccion, 230, 9.5)) {
    t(l, M, y, 9.5, normal, GRIS);
    y -= 12.5;
  }
  if (d.emisor.email) {
    t(d.emisor.email, M, y, 9.5, normal, GRIS);
    y -= 12.5;
  }
  if (d.emisor.telefono) {
    t(d.emisor.telefono, M, y, 9.5, normal, GRIS);
    y -= 12.5;
  }
  let yFin = y;
  if (d.cliente) {
    const xC = 330;
    let yc = yDatos;
    t(es ? "FACTURADO A" : "BILLED TO", xC, yc, 8, negrita, GRIS);
    yc -= 16;
    t(d.cliente.nombre, xC, yc, 11, negrita);
    if (d.cliente.dni) {
      yc -= 14;
      t(`DNI/NIE ${d.cliente.dni}`, xC, yc, 9.5);
    }
    yFin = Math.min(yFin, yc);
  }
  y = yFin - 30;

  // ── Tabla: unidades, concepto, base imponible ───────────────────────────────────────────────
  const xUni = M + 14;
  const xConc = M + 66;
  const xPrecio = 418;
  const xBase = W - M - 14;
  pagina.drawRectangle({ x: M, y: y - 9, width: W - M * 2, height: 28, color: GRIS_CLARO });
  const cab = 8.5;
  t(es ? "UNIDADES" : "UNITS", xUni, y + 1, cab, negrita, TEXTO);
  t(es ? "CONCEPTO" : "DESCRIPTION", xConc, y + 1, cab, negrita, TEXTO);
  der(es ? "PRECIO UNITARIO" : "UNIT PRICE", xPrecio, y + 1, cab, negrita, TEXTO);
  der(es ? "BASE IMPONIBLE" : "TAXABLE BASE", xBase, y + 1, cab, negrita, TEXTO);
  y -= 32;

  const tasa = 1 + d.ivaPorcentaje / 100;
  const baseBruta = Math.round(d.subtotal / tasa); // base de la línea, antes del descuento
  const lineasConcepto = partir(d.concepto, xPrecio - 96 - xConc, 10.5, negrita);
  lineasConcepto.forEach((l, i) => t(l, xConc, y - i * 13, 10.5, negrita));
  t(String(d.cantidad), xUni + 18, y, 10.5);
  der(euros(Math.round(d.precio / tasa)), xPrecio, y, 10.5);
  der(euros(baseBruta), xBase, y, 10.5, negrita);
  y -= (lineasConcepto.length - 1) * 13;
  y -= 18;
  raya(y);

  // ── Totales: base, descuento (solo si hay), IVA, total ─────────────────────────────────────
  y -= 26;
  const xEt = 330;
  const xVal = W - M - 14;
  const fila = (etiqueta: string, valor: string) => {
    t(etiqueta, xEt, y, 10, normal, GRIS);
    der(valor, xVal, y, 10.5, negrita);
    y -= 20;
  };
  fila(es ? "Total base imponible" : "Total taxable base", euros(baseBruta));
  if (d.descuento && d.descuento.importe !== 0) {
    const descBase = baseBruta - d.base; // el descuento, ya sin IVA
    fila(`${es ? "Descuento" : "Discount"} (${d.descuento.porcentaje} %)`, `${descBase < 0 ? "+" : "-"}${euros(Math.abs(descBase))}`);
    fila(es ? "Base imponible (con DTO)" : "Taxable base (after discount)", euros(d.base));
  }
  fila(`IVA (${d.ivaPorcentaje} %)`, euros(d.iva));
  y -= 14; // aire para que la caja del total no tape la fila anterior
  pagina.drawRectangle({ x: xEt - 14, y: y - 12, width: W - M - xEt + 14, height: 36, color: GRIS_CLARO });
  const etTotal = d.rectificativa ? (es ? "Total a devolver" : "Total to refund") : es ? "Total a pagar" : "Total to pay";
  t(etTotal, xEt, y, 11, negrita);
  der(euros(d.total), xVal, y - 1, 15, negrita);
  y -= 64;

  // ── Resumen del pago ────────────────────────────────────────────────────────────────────────
  const resumen: [string, string][] = [
    [es ? "Fecha del pago" : "Payment date", fechaLarga(d.fechaPago)],
    [es ? "Forma de pago" : "Payment method", d.formaPago],
  ];
  if (d.mes) resumen.push([es ? "Mes al que corresponde" : "Month covered", d.mes]);
  if (d.cubre) resumen.push([es ? "Periodo cubierto" : "Period covered", d.cubre]);
  if (d.rectificativa && d.motivo) resumen.push([es ? "Motivo" : "Reason", d.motivo]);
  const altoRes = 38 + resumen.length * 19;
  pagina.drawRectangle({ x: M, y: y - altoRes + 24, width: W - M * 2, height: altoRes, borderColor: LINEA, borderWidth: 0.9, color: rgb(1, 1, 1) });
  t(es ? "RESUMEN DEL PAGO" : "PAYMENT SUMMARY", M + 16, y, 8, negrita, GRIS);
  y -= 22;
  for (const [et, val] of resumen) {
    t(et, M + 16, y, 9.5, normal, GRIS);
    t(val, M + 170, y, 10, negrita);
    y -= 19;
  }

  // ── Pie ─────────────────────────────────────────────────────────────────────────────────────
  const pie = d.rectificativa
    ? es ? "Factura rectificativa: anula la factura indicada. Los importes van en negativo." : "Corrective invoice: cancels the invoice shown. Amounts are negative."
    : d.numero.startsWith("F-")
      ? es ? "IVA incluido en el total." : "VAT included in the total."
      : es ? "Factura simplificada. IVA incluido en el total." : "Simplified invoice. VAT included in the total.";
  raya(78);
  t(pie, M, 60, 8.5, normal, GRIS);
  der(d.emisor.nombre, W - M, 60, 8.5, normal, GRIS);

  return pdf.save();
}
