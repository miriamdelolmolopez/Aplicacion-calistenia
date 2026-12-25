import { Pestanas } from "../../ui";

// Cabecera común de la sección Pagos: título y pestañas.
export default function CabPagos({ actual }: { actual: "pagos" | "descuentos" | "formas" }) {
  return (
    <>
      <h1>Pagos</h1>
      <Pestanas actual={actual} items={[["pagos", "Pagos", "/admin/pagos"], ["descuentos", "Descuentos", "/admin/pagos/descuentos"], ["formas", "Formas de pago", "/admin/pagos/formas"]]} />
    </>
  );
}
