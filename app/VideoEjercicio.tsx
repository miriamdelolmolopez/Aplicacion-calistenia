"use client";

import { useEffect, useState } from "react";
import { analizarVideo, portadaDeVideo } from "@/lib/video";

// Muestra el vídeo de un ejercicio dentro de la app (YouTube, Google Drive o un archivo subido).
// (Desde noviembre de 2026 los de Drive usan el reproductor de Drive: reenviarlos por nuestro servidor gastaba la cuota de Vercel.
// El código del reproductor del móvil sigue aquí por si algún día los vídeos se sirven desde un almacén propio.)
// Los de Drive se reproducían con el reproductor normal del móvil, con la forma real del vídeo (vertical u horizontal) y sin los
// controles gigantes de Drive; si Drive no deja (límite de descargas, por ejemplo), se vuelve a su reproductor de siempre.
export default function VideoEjercicio({
  url,
  titulo,
  proporcion = "16 / 9",
  redondeo = 12,
  alConocerForma,
}: {
  url: string | null;
  titulo: string;
  proporcion?: string;
  redondeo?: number;
  // Avisa de si el vídeo es vertical u horizontal en cuanto se sabe (para ajustar el tamaño de la caja que lo rodea).
  alConocerForma?: (ancho: number, alto: number) => void;
}) {
  const video = url ? analizarVideo(url) : null;
  const [forma, setForma] = useState<string | null>(null);
  const [falloDirecto, setFalloDirecto] = useState(false);
  const [elegida, setElegida] = useState<boolean | null>(null);
  // Drive no dice la forma del vídeo, pero su portada sí la tiene.
  const portada = video?.origen === "drive" ? portadaDeVideo(url) : null;
  useEffect(() => {
    if (!portada) return;
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      setForma(`${img.naturalWidth} / ${img.naturalHeight}`);
      alConocerForma?.(img.naturalWidth, img.naturalHeight);
    };
    img.src = portada;
    return () => { img.onload = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portada]);
  if (!video) return null;

  const nativo = video.origen === "archivo" || (video.origen === "drive" && !!video.directo && !falloDirecto);
  const origenNativo = video.origen === "archivo" ? video.embed : `${video.directo}#t=0.1`;

  const [a, b] = (forma ?? proporcion).split("/").map(Number);
  const vertical = elegida ?? b > a;
  // La forma elegida a mano manda; si coincide con la del vídeo, se usa la suya.
  const caja = forma && vertical === b > a ? forma : vertical ? "9 / 16" : "16 / 9";
  const [ancho, alto] = caja.split("/").map(Number);

  return (
    <>
    <div
      style={{
        position: "relative",
        // Un vídeo vertical no puede ser más alto que la pantalla: se estrecha (y se centra) para verse entero.
        width: vertical ? `min(100%, calc(55dvh * ${ancho / alto}))` : "100%",
        margin: "0 auto",
        aspectRatio: caja,
        // Con esquinas muy redondas se cortan los botones del reproductor de Drive.
        borderRadius: nativo ? redondeo : Math.min(redondeo, 4),
        overflow: "hidden",
        background: nativo ? "#000" : "var(--relleno)",
      }}
    >
      {nativo ? (
        <video
          src={origenNativo}
          controls
          playsInline
          preload="metadata"
          aria-label={titulo}
          onLoadedMetadata={(e) => {
            const { videoWidth: w, videoHeight: h } = e.currentTarget;
            if (w > 0 && h > 0) {
              setForma(`${w} / ${h}`);
              alConocerForma?.(w, h);
            }
          }}
          onError={() => video.origen === "drive" && setFalloDirecto(true)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", background: "#000" }}
        />
      ) : (
        <iframe
          src={video.embed}
          title={titulo}
          loading="lazy"
          allow="accelerometer; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          // Si se usa el reproductor de Drive, se pinta al doble de tamaño y se reduce a la mitad: así sus controles táctiles quedan pequeños.
          style={
            video.origen === "drive"
              ? { position: "absolute", top: 0, left: 0, width: "200%", height: "200%", transform: "scale(0.5)", transformOrigin: "0 0", border: 0 }
              : { position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }
          }
        />
      )}
    </div>
    <button type="button" onClick={() => setElegida(!vertical)} style={{ display: "block", margin: "4px auto 0", padding: "4px 10px", fontSize: 12, color: "var(--gr)" }}>
      {vertical ? "⇆ Horizontal" : "⇅ Vertical"}
    </button>
    </>
  );
}
