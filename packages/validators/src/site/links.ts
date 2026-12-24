// Links e vídeos aceitos na Personalização do Site. Nada de javascript:, data:,
// links "//outro-site" disfarçados de internos, nem iframe de qualquer endereço.

/**
 * Destino de botão ou link: página do site ("/catalogo"), âncora ("#cursos"),
 * https/http, mailto: ou tel:. Qualquer outro protocolo é recusado.
 */
export function hrefSeguro(href: string): boolean {
  const v = href.trim();
  if (!v || v.length > 500) return false;
  // Telefone pode ter espaços ("tel:+55 21 99999-0000"); qualquer outro link, não.
  if (/^tel:\+?[0-9()\-\s.]{6,20}$/i.test(v)) return true;
  if (/[\s<>"'`\\]/.test(v)) return false;
  if (v.startsWith("#")) return /^#[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(v);
  if (v.startsWith("/")) return !v.startsWith("//") && /^\/[A-Za-z0-9/_\-.?=&%#~+]*$/.test(v);
  if (/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/i.test(v)) return true;
  try {
    const u = new URL(v);
    return (
      (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password && u.hostname.includes(".")
    );
  } catch {
    return false;
  }
}

/** Link que abre outro site (para marcar com rel="noopener" e target="_blank"). */
export function ehLinkExterno(href: string): boolean {
  return /^https?:\/\//i.test(href.trim());
}

export type VideoIncorporado = {
  provedor: "youtube" | "vimeo";
  id: string;
  /** Shorts do YouTube são verticais (9:16). */
  vertical: boolean;
  /** Endereço do player (sem cookies no YouTube). */
  src: string;
};

/**
 * Converte o link que o admin colou no endereço do player. Só YouTube e Vimeo
 * (os dois estão liberados na política de segurança do site); qualquer outro: null.
 */
export function urlVideoIncorporavel(url: string): VideoIncorporado | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  const idYoutube = /^[A-Za-z0-9_-]{11}$/;
  const yt = (id: string | null | undefined, vertical = false): VideoIncorporado | null =>
    id && idYoutube.test(id)
      ? { provedor: "youtube", id, vertical, src: `https://www.youtube-nocookie.com/embed/${id}?rel=0` }
      : null;
  if (host === "youtu.be") return yt(u.pathname.slice(1).split("/")[0]);
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") return yt(u.searchParams.get("v"));
    const m = /^\/(embed|shorts|live)\/([^/]+)/.exec(u.pathname);
    if (m) return yt(m[2], m[1] === "shorts");
    return null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = /^\/(?:video\/)?(\d{6,12})(?:\/([0-9a-f]{6,20}))?\/?$/.exec(u.pathname);
    if (!m) return null;
    const h = m[2] ? `?h=${m[2]}` : "";
    return {
      provedor: "vimeo",
      id: m[1] as string,
      vertical: false,
      src: `https://player.vimeo.com/video/${m[1]}${h}`,
    };
  }
  return null;
}

/** Âncora de seção (id no HTML): letras, números e hífen. Vazio = sem âncora. */
export function ancoraValida(v: string): boolean {
  return v === "" || /^[a-z0-9][a-z0-9-]{0,40}$/.test(v);
}
