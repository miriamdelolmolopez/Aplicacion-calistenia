"use client";

import Nuevo from "../comunes/Nuevo";
import { NuevaRutina, type OpcionRutina } from "./Nueva";

// Botón «+ Nueva rutina» de la ficha de un cliente: la rutina queda en su perfil.
export default function NuevaRutinaCliente({ alumnoId, rutinasBase }: { alumnoId: string; rutinasBase: OpcionRutina[] }) {
  return <Nuevo etiqueta="Nueva rutina" titulo="Nueva rutina para este cliente" render={() => <NuevaRutina alumnoId={alumnoId} rutinasBase={rutinasBase} />} />;
}
