"use client";

import Highlight from "@tiptap/extension-highlight";
import { CharacterCount } from "@tiptap/extensions";
import { type Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useState } from "react";

// Texto formatado das seções: o mesmo editor das anotações (Tiptap), com a
// mesma lista de formatos que o servidor aceita. Nada de HTML colado passa:
// o editor só conhece estes formatos e o servidor limpa de novo.

const DOC_VAZIO = { type: "doc", content: [{ type: "paragraph" }] };

export function EditorRico({
  id,
  rotulo,
  valor,
  max,
  erro,
  onChange,
}: {
  id: string;
  rotulo: string;
  valor: unknown;
  max: number;
  erro?: string;
  onChange: (doc: unknown) => void;
}) {
  const [usados, setUsados] = useState(0);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, protocols: ["http", "https", "mailto"], autolink: true },
      }),
      Highlight,
      CharacterCount.configure({ limit: max }),
    ],
    content: (valor && typeof valor === "object" ? valor : DOC_VAZIO) as object,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        id,
        class: "site-rico min-h-28 px-3.5 py-2.5 outline-none",
        "aria-label": rotulo,
        ...(erro ? { "aria-invalid": "true" } : {}),
      },
    },
    onCreate: ({ editor: e }) => setUsados(e.state.doc.textContent.length),
    onUpdate: ({ editor: e }) => {
      setUsados(e.state.doc.textContent.length);
      onChange(e.isEmpty ? null : e.getJSON());
    },
  });
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-semibold" id={`${id}-rotulo`}>
        {rotulo}
      </span>
      <div
        className={`overflow-hidden rounded-xl border-[1.5px] bg-cartao focus-within:border-foco focus-within:ring-3 focus-within:ring-foco/15 ${
          erro ? "border-erro" : "border-borda-forte"
        }`}
      >
        {editor ? <Barra editor={editor} /> : <div className="h-11 border-b border-borda" />}
        <EditorContent editor={editor} />
      </div>
      <div className="flex justify-between gap-3 text-[13px]">
        <span className="text-erro">{erro}</span>
        <span className="text-secundario tabular-nums">
          {usados.toLocaleString("pt-BR")}/{max.toLocaleString("pt-BR")}
        </span>
      </div>
    </div>
  );
}

function Barra({ editor }: { editor: Editor }) {
  const ativo = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      negrito: e.isActive("bold"),
      italico: e.isActive("italic"),
      titulo: e.isActive("heading", { level: 2 }),
      lista: e.isActive("bulletList"),
      numerada: e.isActive("orderedList"),
      citacao: e.isActive("blockquote"),
      link: e.isActive("link"),
      marca: e.isActive("highlight"),
    }),
  });
  const [link, setLink] = useState<string | null>(null);
  const botao = (rotulo: string, ligado: boolean, acao: () => void, texto: string) => (
    <button
      type="button"
      aria-label={rotulo}
      aria-pressed={ligado}
      title={rotulo}
      onMouseDown={(e) => e.preventDefault()}
      onClick={acao}
      className={`flex min-h-9 min-w-9 items-center justify-center rounded-lg px-2 text-[14px] font-semibold ${
        ligado ? "bg-foco-claro text-foco" : "text-apoio hover:bg-hover"
      }`}
    >
      {texto}
    </button>
  );
  const aplicarLink = () => {
    const href = (link ?? "").trim();
    if (!href) editor.chain().focus().unsetLink().run();
    else if (/^(https?:\/\/|mailto:)/i.test(href))
      editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setLink(null);
  };
  return (
    <div className="border-b border-borda bg-superficie/60 p-1">
      <div className="flex flex-wrap gap-0.5" role="toolbar" aria-label="Formatação">
        {botao("Negrito", ativo.negrito, () => editor.chain().focus().toggleBold().run(), "N")}
        {botao("Itálico", ativo.italico, () => editor.chain().focus().toggleItalic().run(), "I")}
        {botao("Subtítulo", ativo.titulo, () => editor.chain().focus().toggleHeading({ level: 2 }).run(), "T")}
        {botao("Lista", ativo.lista, () => editor.chain().focus().toggleBulletList().run(), "•")}
        {botao("Lista numerada", ativo.numerada, () => editor.chain().focus().toggleOrderedList().run(), "1.")}
        {botao("Citação", ativo.citacao, () => editor.chain().focus().toggleBlockquote().run(), "“”")}
        {botao("Marca-texto", ativo.marca, () => editor.chain().focus().toggleHighlight().run(), "M")}
        {botao(
          "Link",
          ativo.link,
          () => setLink((editor.getAttributes("link").href as string | undefined) ?? "https://"),
          "Link",
        )}
      </div>
      {link !== null ? (
        <div className="mt-1 flex flex-wrap items-center gap-2 p-1">
          <label className="sr-only" htmlFor="link-rico">
            Endereço do link
          </label>
          <input
            id="link-rico"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                aplicarLink();
              }
              if (e.key === "Escape") setLink(null);
            }}
            placeholder="https://… ou mailto:…"
            className="min-h-9 min-w-0 flex-1 rounded-lg border border-borda-forte bg-white px-2.5 text-[14px]"
          />
          <button
            type="button"
            onClick={aplicarLink}
            className="min-h-9 rounded-lg bg-foco px-3 text-[14px] font-semibold text-white"
          >
            {link.trim() ? "Aplicar" : "Tirar link"}
          </button>
          <button type="button" onClick={() => setLink(null)} className="min-h-9 rounded-lg px-3 text-[14px]">
            Cancelar
          </button>
        </div>
      ) : null}
    </div>
  );
}
