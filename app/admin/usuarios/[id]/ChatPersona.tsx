"use client";

import { useEffect, useState, type ReactNode } from "react";
import Cargando from "../../../Cargando";
import { abrirPrivado } from "../../../chat/acciones";
import Chat from "../../../chat/Chat";
import estilos from "../usuarios.module.css";

// El chat de la ficha es el mismo chat de la app (fotos, vídeos, archivos, audios, emojis, GIF y stickers) y lo que escribes le llega a la persona.
// Si no se puede abrir (por ejemplo, la persona no es alumna), se enseña el chat sencillo de siempre.
export default function ChatPersona({ userId, fallback, textoInicial, alEnviar }: { userId: string; fallback: ReactNode; textoInicial?: string; alEnviar?: () => void }) {
  const [conv, setConv] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    let vivo = true;
    abrirPrivado(userId)
      .then((r) => {
        if (!vivo) return;
        if (r.ok && r.id) setConv(r.id);
        else setFallo(true);
      })
      .catch(() => vivo && setFallo(true));
    return () => {
      vivo = false;
    };
  }, [userId]);
  if (fallo) return <>{fallback}</>;
  if (!conv) return <Cargando />;
  return (
    <div className={estilos.rsChatAlto}>
      <Chat esEntrenador compacto convInicial={conv} textoInicial={textoInicial} alEnviar={alEnviar} />
    </div>
  );
}
