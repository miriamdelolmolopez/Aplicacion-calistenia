import Cargando from "../Cargando";

export default function InicioLoading() {
  return (
    <main
      style={{
        minHeight: "60vh",
        display: "grid",
        placeItems: "center",
        padding: "48px 20px",
      }}
    >
      <Cargando />
    </main>
  );
}
