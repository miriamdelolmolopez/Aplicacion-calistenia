// Los vídeos de los ejercicios son enlaces de YouTube o de Google Drive, o un archivo subido a la app.
// Solo se aceptan estos sitios y se guarda un enlace "limpio", para que no se pueda incrustar
// cualquier dirección dentro de la app.
export type Video = {
  origen: "youtube" | "drive" | "archivo";
  embed: string; // dirección para mostrarlo dentro de la app
  enlace: string; // enlace limpio que se guarda
  directo?: string; // en Drive: dirección del archivo para reproducirlo con el reproductor del móvil (sin los controles de Drive)
};

const ID_YOUTUBE = /^[\w-]{11}$/;
const ID_DRIVE = /^[\w-]{10,}$/;

export function analizarVideo(texto: string): Video | null {
  let url: URL;
  try {
    url = new URL(texto.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;

  const host = url.hostname.replace(/^(www|m)\./, "");

  // Vídeo subido a la propia app (almacén «videos»).
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (base) {
    try {
      const propio = new URL(base);
      if (url.hostname === propio.hostname && /^\/storage\/v1\/object\/public\/videos\/[\w./-]+$/.test(url.pathname)) {
        return { origen: "archivo", embed: url.origin + url.pathname, enlace: url.origin + url.pathname };
      }
    } catch {
      // Sin dirección de la app no se reconocen los archivos propios.
    }
  }

  // YouTube: watch?v=ID, youtu.be/ID, /shorts/ID, /embed/ID, /live/ID
  let idYoutube: string | null = null;
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") {
      idYoutube = url.searchParams.get("v");
    } else {
      idYoutube = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/)?.[1] ?? null;
    }
  } else if (host === "youtu.be") {
    idYoutube = url.pathname.slice(1, 12);
  }
  if (idYoutube && ID_YOUTUBE.test(idYoutube)) {
    return {
      origen: "youtube",
      embed: `https://www.youtube-nocookie.com/embed/${idYoutube}?rel=0`,
      enlace: `https://youtu.be/${idYoutube}`,
    };
  }

  // Google Drive: /file/d/ID/view, open?id=ID, uc?id=ID
  if (host === "drive.google.com") {
    const idDrive =
      url.pathname.match(/^\/file\/d\/([\w-]{10,})/)?.[1] ??
      (url.pathname === "/open" || url.pathname === "/uc" ? url.searchParams.get("id") : null);
    if (idDrive && ID_DRIVE.test(idDrive)) {
      return {
        origen: "drive",
        embed: `https://drive.google.com/file/d/${idDrive}/preview`,
        // Sin «directo»: los de Drive se ven con el reproductor de Drive (no pasan por nuestro servidor, que gastaba la cuota de Vercel).
        enlace: `https://drive.google.com/file/d/${idDrive}/view`,
      };
    }
  }

  return null;
}

// Portada (imagen fija) de un vídeo de YouTube o de Google Drive, para usarla cuando un ejercicio no tiene ilustración.
// Los vídeos subidos a la propia app no tienen portada: devuelve null.
export function portadaDeVideo(texto?: string | null): string | null {
  if (!texto) return null;
  const v = analizarVideo(texto);
  if (!v) return null;
  if (v.origen === "youtube") {
    const id = v.enlace.match(/youtu\.be\/([\w-]{11})/)?.[1];
    return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
  }
  if (v.origen === "drive") {
    const id = v.enlace.match(/\/file\/d\/([\w-]+)/)?.[1];
    return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w800` : null;
  }
  return null;
}

// Imagen que representa a un ejercicio: su ilustración y, si no tiene, la portada de su primer vídeo.
export function imagenDeEjercicio(e: { foto_url?: string | null; video_url?: string | null; videos?: unknown }): string | null {
  if (e.foto_url) return e.foto_url;
  const lista = Array.isArray(e.videos) ? (e.videos as { url?: string }[]) : [];
  return portadaDeVideo(lista[0]?.url ?? e.video_url ?? null);
}
