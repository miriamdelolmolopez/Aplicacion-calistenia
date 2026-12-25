import { Pestanas } from "../../ui";

// Cabecera común de la sección Tarifas: título y pestañas.
export default function CabTarifas({ actual }: { actual: "tarifas" | "servicios" | "enlaces" }) {
  return (
    <>
      <h1>Tarifas</h1>
      <Pestanas actual={actual} items={[["tarifas", "Tarifas", "/admin/tarifas"], ["servicios", "Tipos de servicio", "/admin/tarifas/servicios"], ["enlaces", "Enlaces de prueba", "/admin/tarifas/enlaces"]]} />
    </>
  );
}
