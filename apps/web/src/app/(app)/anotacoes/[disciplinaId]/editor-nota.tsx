"use client";

import { contarCaracteres, LIMITE_CARACTERES_NOTA } from "@app/validators";
import Highlight from "@tiptap/extension-highlight";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { type Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Aviso } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { apagarNota, salvarNota } from "../acoes";

export type NotaParaEditar = {
  id: string;
  titulo: string;
  conteudo: unknown;
  assuntoId: string | null;
  atualizadaEm: string;
};

type Estado =
  | { tipo: "salvo"; em: string }
  | { tipo: "pendente" }
  | { tipo: "salvando" }
  | { tipo: "erro"; texto: string };

// Espera o aluno parar de digitar antes de salvar: menos idas ao servidor com milhares escrevendo ao mesmo tempo.
const ESPERA_MS = 1200;
const CHAVE_EXPANDIDO = "anotacoes:expandido";
/** Disparado ao entrar/sair da tela cheia (detail: boolean). O player da aula escuta. */
export const EVENTO_TELA_CHEIA = "anotacao:tela-cheia";
const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/**
 * Anotação rápida: título, assunto e texto curto com formatação simples, salvando
 * sozinho enquanto o aluno escreve. Fica sozinho num componente para, quando as
 * aulas chegarem, abrir ao lado do player sem mudar nada aqui.
 */
export function EditorNota({
  nota,
  assuntos,
  caderno,
  aoApagar,
  origem,
}: {
  nota: NotaParaEditar;
  assuntos: { id: string; nome: string; nivel: number }[];
  caderno: string;
  /** Para onde ir depois de apagar (padrão: a matéria nas Anotações). */
  aoApagar?: string;
  /** De onde a anotação veio (ex.: "Feita na aula X"), mostrado acima do título. */
  origem?: string;
}) {
  const router = useRouter();
  const [titulo, setTitulo] = useState(nota.titulo);
  const [assuntoId, setAssuntoId] = useState(nota.assuntoId ?? "");
  const [estado, setEstado] = useState<Estado>({ tipo: "salvo", em: nota.atualizadaEm });
  const [apagando, iniciarApagar] = useTransition();
  const temporizador = useRef<number | null>(null);
  const emVoo = useRef(false);
  const deNovo = useRef(false);
  // Valores mais recentes para o salvamento ler sem recriar callbacks.
  const atual = useRef({ titulo, assuntoId });
  atual.current = { titulo, assuntoId };
  // O editor guarda o onUpdate da primeira renderização: ele chama sempre a versão atual.
  const agendarRef = useRef<() => void>(() => {});
  const ultimoNaLista = useRef(`${nota.titulo}|${nota.assuntoId ?? ""}`);
  // O último conteúdo que o servidor confirmou: igual a ele, nem envia.
  const ultimoSalvo = useRef<string | null>(null);
  const ultimaHora = useRef(nota.atualizadaEm);
  const [expandido, setExpandido] = useState(false);
  // Contador: começa pelo texto salvo (contado como o servidor conta) e acompanha cada edição.
  // Ler do editor na primeira renderização dava 0 até o aluno digitar.
  const [usados, setUsados] = useState(() => contarCaracteres(nota.conteudo));

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false } }),
      Highlight,
      Placeholder.configure({
        placeholder: "Anote o essencial: uma regra, um macete, uma pegadinha que caiu. Curto e direto.",
      }),
      // Anotação rápida, não caderno: para de aceitar texto no limite. Anotação antiga maior
      // que o limite abre inteira (sem cortar) e só pode diminuir; o servidor confere o mesmo.
      CharacterCount.configure({ limit: LIMITE_CARACTERES_NOTA, autoTrim: false }),
    ],
    content: nota.conteudo as object,
    // Next renderiza no servidor: o editor só existe no navegador.
    immediatelyRender: false,
    editorProps: { attributes: { class: "texto-nota", "aria-label": "Texto da anotação" } },
    onUpdate: ({ editor: e }) => {
      setUsados(e.state.doc.textContent.length);
      agendarRef.current();
    },
  });

  const salvar = useCallback(async () => {
    if (!editor) return;
    if (emVoo.current) {
      // Mudou durante o envio: salva de novo assim que este terminar.
      deNovo.current = true;
      return;
    }
    const pacote = {
      titulo: atual.current.titulo.trim() || "Sem título",
      assuntoId: atual.current.assuntoId || null,
      conteudo: JSON.stringify(editor.getJSON()),
    };
    const assinatura = JSON.stringify(pacote);
    if (assinatura === ultimoSalvo.current) {
      setEstado({ tipo: "salvo", em: ultimaHora.current });
      return;
    }
    emVoo.current = true;
    setEstado({ tipo: "salvando" });
    try {
      const r = await salvarNota(nota.id, pacote);
      if (r.ok) {
        ultimoSalvo.current = assinatura;
        ultimaHora.current = r.salvaEm;
        setEstado({ tipo: "salvo", em: r.salvaEm });
        // Título ou assunto mudou: atualiza a lista de anotações ao lado (o editor não remonta).
        const enviado = `${atual.current.titulo}|${atual.current.assuntoId}`;
        if (enviado !== ultimoNaLista.current) {
          ultimoNaLista.current = enviado;
          router.refresh();
        }
      } else setEstado({ tipo: "erro", texto: r.mensagem });
    } catch (falha) {
      setEstado({
        tipo: "erro",
        texto: mensagemDeErro(falha, "O texto continua aqui e tentamos salvar de novo sozinhos."),
      });
    } finally {
      emVoo.current = false;
      if (deNovo.current) {
        deNovo.current = false;
        void salvar();
      }
    }
  }, [editor, nota.id, router]);

  const agendar = useCallback(() => {
    setEstado({ tipo: "pendente" });
    if (temporizador.current) window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => {
      temporizador.current = null;
      void salvar();
    }, ESPERA_MS);
  }, [salvar]);
  agendarRef.current = agendar;

  // Trocou de anotação antes do salvamento automático: salva na saída.
  const salvarRef = useRef(salvar);
  salvarRef.current = salvar;
  useEffect(
    () => () => {
      if (temporizador.current) {
        window.clearTimeout(temporizador.current);
        void salvarRef.current();
      }
    },
    [],
  );

  // Sem conexão: tenta de novo a cada poucos segundos até conseguir.
  useEffect(() => {
    if (estado.tipo !== "erro") return;
    const id = window.setTimeout(() => void salvar(), 5000);
    return () => window.clearTimeout(id);
  }, [estado, salvar]);

  // Avisa antes de sair com algo ainda não salvo.
  const naoSalvo = estado.tipo !== "salvo";
  useEffect(() => {
    if (!naoSalvo) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [naoSalvo]);

  // Modo expandido: lembra a escolha neste navegador (só conveniência; pode falhar em aba anônima).
  useEffect(() => {
    try {
      if (window.localStorage.getItem(CHAVE_EXPANDIDO) === "1") setExpandido(true);
    } catch {
      // sem armazenamento: começa normal
    }
  }, []);
  useEffect(() => {
    try {
      window.localStorage.setItem(CHAVE_EXPANDIDO, expandido ? "1" : "0");
    } catch {
      // ignora
    }
    // Avisa a tela da aula: com a anotação em tela cheia, o vídeo vira janela flutuante por cima.
    window.dispatchEvent(new CustomEvent(EVENTO_TELA_CHEIA, { detail: expandido }));
    if (!expandido) return;
    // Tela cheia: a página de trás não rola, e Esc volta ao normal.
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const sair = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpandido(false);
    };
    window.addEventListener("keydown", sair);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener("keydown", sair);
      window.dispatchEvent(new CustomEvent(EVENTO_TELA_CHEIA, { detail: false }));
    };
  }, [expandido]);

  function apagar() {
    if (!window.confirm("Apagar esta anotação? Isso não pode ser desfeito.")) return;
    iniciarApagar(async () => {
      try {
        const r = await apagarNota(nota.id);
        if (!r.ok) {
          setEstado({ tipo: "erro", texto: r.mensagem });
          return;
        }
        if (temporizador.current) window.clearTimeout(temporizador.current);
        router.replace((aoApagar ?? `/anotacoes/${caderno}`) as Route);
      } catch (falha) {
        setEstado({ tipo: "erro", texto: mensagemDeErro(falha, "Tente apagar de novo.") });
      }
    });
  }

  return (
    // Expandir só troca as classes: o editor não remonta e nada do que foi digitado se perde.
    <article
      aria-label={expandido ? "Anotação em tela cheia" : undefined}
      className={expandido ? "fixed inset-0 z-50 overflow-y-auto bg-cartao" : ""}
    >
      <div
        className={
          expandido
            ? "mx-auto flex min-h-full max-w-[860px] flex-col gap-4 px-5 py-6 sm:px-10 sm:py-10"
            : "flex flex-col gap-4"
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-secundario">
          <label className="flex items-center gap-2">
            <span>Assunto</span>
            <select
              value={assuntoId}
              onChange={(e) => {
                setAssuntoId(e.target.value);
                agendar();
              }}
              className="min-h-9 max-w-64 rounded-lg border border-borda-forte bg-cartao px-2 text-sm text-tinta"
            >
              <option value="">Sem assunto</option>
              {assuntos.map((a) => (
                <option key={a.id} value={a.id}>
                  {" ".repeat(a.nivel - 1)}
                  {a.nome}
                </option>
              ))}
            </select>
          </label>
          <span className="flex items-center gap-3">
            <span role="status" aria-live="polite" className={estado.tipo === "erro" ? "text-erro" : ""}>
              {estado.tipo === "salvo"
                ? `Salvo às ${hora.format(new Date(estado.em))}`
                : estado.tipo === "erro"
                  ? "Não salvo"
                  : "Salvando…"}
            </span>
            <button
              type="button"
              onClick={() => setExpandido((v) => !v)}
              aria-pressed={expandido}
              className="min-h-9 rounded-lg border border-borda-forte px-3 font-medium text-tinta hover:bg-superficie"
            >
              {expandido ? "Sair da tela cheia" : "Tela cheia"}
            </button>
            <button
              type="button"
              onClick={apagar}
              disabled={apagando}
              className="min-h-9 rounded-lg px-2 font-medium text-erro hover:bg-erro-claro disabled:opacity-55"
            >
              {apagando ? "Apagando…" : "Apagar"}
            </button>
          </span>
        </div>

        {origem ? <p className="-mb-2 text-[13px] text-secundario">{origem}</p> : null}
        <label className="sr-only" htmlFor={`titulo-${nota.id}`}>
          Título da anotação
        </label>
        <input
          id={`titulo-${nota.id}`}
          value={titulo}
          onChange={(e) => {
            setTitulo(e.target.value);
            agendar();
          }}
          maxLength={120}
          placeholder="Título"
          className="w-full bg-transparent text-[28px] font-semibold tracking-[-0.02em] outline-none placeholder:text-secundario/60"
        />

        {estado.tipo === "erro" ? <Aviso tipo="erro">{estado.texto}</Aviso> : null}

        <BarraDeFormatacao editor={editor} />
        <EditorContent editor={editor} />
        <Contador usados={usados} />
        {expandido ? (
          <p className="mt-auto pt-6 text-center text-[12px] text-secundario">Esc para sair da tela cheia</p>
        ) : null}
      </div>
    </article>
  );
}

/** Quanto ainda cabe. Fica visível o tempo todo: deixa claro que é anotação curta. */
function Contador({ usados }: { usados: number }) {
  const limite = LIMITE_CARACTERES_NOTA;
  const perto = usados >= limite * 0.9;
  const fmt = (n: number) => n.toLocaleString("pt-BR");
  return (
    <p className={`text-[12px] tabular-nums ${perto ? "font-medium text-erro" : "text-secundario"}`}>
      {usados > limite
        ? `${fmt(usados)} de ${fmt(limite)} caracteres: anotação antiga, maior que o limite. Ela só pode diminuir.`
        : usados >= limite
          ? `${fmt(limite)} de ${fmt(limite)} caracteres. Chegou ao limite: crie outra anotação.`
          : `${fmt(usados)} de ${fmt(limite)} caracteres`}
    </p>
  );
}

/** Botões com texto (o projeto só usa ícones no menu). */
function BarraDeFormatacao({ editor }: { editor: Editor | null }) {
  const ativo = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            h2: e.isActive("heading", { level: 2 }),
            h3: e.isActive("heading", { level: 3 }),
            negrito: e.isActive("bold"),
            italico: e.isActive("italic"),
            destaque: e.isActive("highlight"),
            lista: e.isActive("bulletList"),
            numerada: e.isActive("orderedList"),
            citacao: e.isActive("blockquote"),
          }
        : null,
  });
  if (!editor || !ativo) return <div className="h-10" />;
  const cadeia = () => editor.chain().focus();
  const botoes = [
    { rotulo: "Título", ativo: ativo.h2, fazer: () => cadeia().toggleHeading({ level: 2 }).run() },
    { rotulo: "Subtítulo", ativo: ativo.h3, fazer: () => cadeia().toggleHeading({ level: 3 }).run() },
    { rotulo: "Negrito", ativo: ativo.negrito, fazer: () => cadeia().toggleBold().run(), classe: "font-bold" },
    { rotulo: "Itálico", ativo: ativo.italico, fazer: () => cadeia().toggleItalic().run(), classe: "italic" },
    { rotulo: "Destacar", ativo: ativo.destaque, fazer: () => cadeia().toggleHighlight().run() },
    { rotulo: "Lista", ativo: ativo.lista, fazer: () => cadeia().toggleBulletList().run() },
    { rotulo: "Lista numerada", ativo: ativo.numerada, fazer: () => cadeia().toggleOrderedList().run() },
    { rotulo: "Citação", ativo: ativo.citacao, fazer: () => cadeia().toggleBlockquote().run() },
  ];
  return (
    <div
      role="toolbar"
      aria-label="Formatação"
      className="sticky top-3 z-10 flex flex-wrap gap-1 rounded-lg border border-borda bg-cartao/95 p-1 backdrop-blur"
    >
      {botoes.map((b) => (
        <button
          key={b.rotulo}
          type="button"
          aria-pressed={b.ativo}
          onMouseDown={(e) => e.preventDefault()}
          onClick={b.fazer}
          className={`min-h-8 rounded-md px-2.5 text-[13px] ${b.classe ?? "font-medium"} ${
            b.ativo ? "bg-foco-claro text-foco" : "text-secundario hover:bg-superficie hover:text-tinta"
          }`}
        >
          {b.rotulo}
        </button>
      ))}
    </div>
  );
}
