import type { ReactNode } from "react";
import type { Tom } from "./base";

// Texto formatado das seções (documento do editor, já limpo no servidor pela
// mesma lista das anotações). Vira elementos React, nunca HTML cru: não há
// innerHTML nem como um script passar.

type No = { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: No[]; content?: No[] };

export function temTexto(doc: unknown): boolean {
  const visitar = (n: No | undefined): boolean =>
    !!n && ((typeof n.text === "string" && n.text.trim() !== "") || (n.content ?? []).some(visitar));
  return !!doc && typeof doc === "object" && visitar(doc as No);
}

export function TextoRico({ doc, tom, className = "" }: { doc: unknown; tom: Tom; className?: string }) {
  if (!temTexto(doc)) return null;
  const link = tom === "claro" ? "text-esmeralda" : tom === "escuro" ? "text-dourado" : "text-white";
  return (
    <div className={`site-rico ${className}`} data-tom={tom}>
      {filhos(doc as No, link)}
    </div>
  );
}

function filhos(no: No, link: string): ReactNode[] {
  return (no.content ?? []).map((f, i) => desenhar(f, i, link));
}

function desenhar(no: No, chave: number, link: string): ReactNode {
  switch (no.type) {
    case "paragraph":
      return <p key={chave}>{filhos(no, link)}</p>;
    case "heading":
      return no.attrs?.level === 3 ? <h4 key={chave}>{filhos(no, link)}</h4> : <h3 key={chave}>{filhos(no, link)}</h3>;
    case "bulletList":
      return <ul key={chave}>{filhos(no, link)}</ul>;
    case "orderedList":
      return (
        <ol key={chave} start={typeof no.attrs?.start === "number" ? no.attrs.start : undefined}>
          {filhos(no, link)}
        </ol>
      );
    case "listItem":
      return <li key={chave}>{filhos(no, link)}</li>;
    case "blockquote":
      return <blockquote key={chave}>{filhos(no, link)}</blockquote>;
    case "codeBlock":
      return (
        <pre key={chave}>
          <code>{filhos(no, link)}</code>
        </pre>
      );
    case "hardBreak":
      return <br key={chave} />;
    case "horizontalRule":
      return <hr key={chave} />;
    case "text":
      return marcar(no.text ?? "", no.marks ?? [], chave, link);
    default:
      return null;
  }
}

function marcar(texto: string, marcas: No[], chave: number, link: string): ReactNode {
  let el: ReactNode = texto;
  for (const m of marcas) {
    if (m.type === "bold") el = <strong>{el}</strong>;
    else if (m.type === "italic") el = <em>{el}</em>;
    else if (m.type === "underline") el = <u>{el}</u>;
    else if (m.type === "strike") el = <s>{el}</s>;
    else if (m.type === "code") el = <code>{el}</code>;
    else if (m.type === "highlight") el = <mark>{el}</mark>;
    else if (m.type === "link" && typeof m.attrs?.href === "string" && /^(https?:\/\/|mailto:)/i.test(m.attrs.href)) {
      const externo = /^https?:\/\//i.test(m.attrs.href);
      el = (
        <a
          href={m.attrs.href}
          className={`${link} font-semibold underline underline-offset-4`}
          {...(externo ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
        >
          {el}
        </a>
      );
    }
  }
  return <span key={chave}>{el}</span>;
}
