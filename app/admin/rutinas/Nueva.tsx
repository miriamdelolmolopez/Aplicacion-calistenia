"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import type { Estado } from "../acciones";
import styles from "../admin.module.css";
import AyudaI from "../comunes/AyudaI";
import { crearRutina } from "./acciones";

export type OpcionRutina = { id: string; texto: string };

// Formulario para crear una rutina (en blanco o copiando otra). Sin «alumnoId» queda en Rutinas; con «alumnoId» es de ese cliente.
export function NuevaRutina({ rutinasBase, alumnoId }: { rutinasBase: OpcionRutina[]; alumnoId?: string }) {
  const router = useRouter();
  const [estado, accion, pendiente] = useActionState<Estado & { id?: string }, FormData>(crearRutina, {});

  useEffect(() => {
    if (estado.id) router.push(`/admin/rutinas/${estado.id}`);
  }, [estado.id, router]);

  return (
    <form action={accion} className={styles.tarjeta}>
      <input type="hidden" name="alumno" value={alumnoId ?? "plantilla"} />
      <div className={styles.campo}>
        <label htmlFor="nueva-nombre">Nombre <AyudaI texto="Cómo se llama la rutina, por ejemplo «Fuerza 4 semanas». Es lo que verás en la lista." /></label>
        <input id="nueva-nombre" name="nombre" required maxLength={80} placeholder="Fuerza 4 semanas" />
      </div>
      <div className={styles.campo}>
        <label htmlFor="nueva-desde">Empezar desde (opcional) <AyudaI texto="Copia las sesiones y ejercicios de otra rutina para no empezar de cero. Luego la editas sin cambiar la original." /></label>
        <select id="nueva-desde" name="desde" defaultValue="">
          <option value="">Rutina en blanco</option>
          {rutinasBase.map((r) => (
            <option key={r.id} value={r.id}>
              {r.texto}
            </option>
          ))}
        </select>
      </div>
      {estado.error && (
        <p className={styles.error} role="alert">
          {estado.error}
        </p>
      )}
      <button className={styles.boton} type="submit" disabled={pendiente}>
        {pendiente ? "Creando…" : "Crear y editar"}
      </button>
    </form>
  );
}
