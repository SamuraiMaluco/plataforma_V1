"use client";

import {
  type Campos,
  camposAparencia,
  type DocumentoPagina,
  LISTA_TIPOS,
  MAX_SECOES,
  novaSecao,
  type Secao,
  TIPOS_SECAO,
  type TipoSecao,
  validarDocumento,
} from "@app/validators";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { z } from "zod";
import { type ErroCampo, publicarPagina, salvarPagina } from "@/app/(app)/admin/site/acoes";
import { Aviso } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import type { MidiaPublica } from "@/lib/site";
import type { OpcoesReferencia } from "@/lib/site-admin";
import { Dialogo } from "./dialogo";
import { type ContextoFormulario, FormCampos } from "./formulario";
import { Previa } from "./previa";

// Editor da página inicial: seções à esquerda, prévia no centro, ajustes à
// direita (no celular, abas). Tudo o que muda fica no navegador até "Salvar
// rascunho"; o site só muda em "Publicar". O servidor valida de novo.

type Estado = { doc: DocumentoPagina; revisao: number; salvo: string };

// Campos que só fazem sentido com certas escolhas (o resto fica escondido para não confundir).
const VISIVEL: Partial<Record<TipoSecao, (chave: string, v: Record<string, unknown>) => boolean>> = {
  hero: (k, v) => {
    if (["imagemLateral", "videoLateral", "videoLateralArquivo"].includes(k)) return v.layout === "midia";
    if (k === "colunaExtra") return v.layout === "colunas";
    if (k === "ladoMidia") return v.layout === "midia" || v.layout === "questao";
    if (k === "sobreposicao") return !!(v.imagemFundo || v.videoFundo);
    return true;
  },
  vitrine: (k, v) => {
    if (k === "cursos") return v.modo === "manual";
    if (k === "materia") return v.modo === "materia";
    if (k === "quantidade") return v.modo !== "manual";
    return true;
  },
  professores: (k, v) => k !== "professores" || v.modo === "manual",
  depoimentos: (k, v) => (k === "depoimentos" ? v.modo === "manual" : k === "quantidade" ? v.modo !== "manual" : true),
  indicadores: (k, v) => (k === "serie" ? v.layout === "evolucao" : k === "itens" ? v.layout !== "evolucao" : true),
  galeria: (k, v) => k !== "colunas" || v.layout === "grade",
  cartoes: (k, v) => k !== "colunas" || v.layout !== "lista",
};

const CAMPOS_SEO: Campos = {
  titulo: {
    tipo: "texto",
    rotulo: "Título na aba do navegador e no Google",
    ajuda: "Até 70 caracteres. Vazio = o nome da plataforma.",
    max: 70,
    obrigatorio: false,
    multilinha: false,
    padrao: "",
    schema: z.string(),
  },
  descricao: {
    tipo: "texto",
    rotulo: "Descrição para buscadores e redes sociais",
    ajuda: "Até 170 caracteres.",
    max: 170,
    obrigatorio: false,
    multilinha: true,
    padrao: "",
    schema: z.string(),
  },
  imagemMidiaId: {
    tipo: "midia",
    rotulo: "Imagem ao compartilhar o link (1200×630 de preferência)",
    aceita: "imagem",
    padrao: null,
    schema: z.string().nullable(),
  },
};

const GRUPOS = ["Destaques", "Cursos e pessoas", "Conteúdo", "Contato e chamadas", "Estrutura"] as const;

const nomeDaSecao = (s: Secao) => s.nome || TIPOS_SECAO[s.tipo].nome;

export function EditorPagina({
  inicial,
  opcoes,
  midiasIniciais,
}: {
  inicial: {
    conteudo: DocumentoPagina;
    revisao: number;
    publicada: { numero: number; em: string | null } | null;
    pendente: boolean;
  };
  opcoes: OpcoesReferencia;
  midiasIniciais: Record<string, MidiaPublica>;
}) {
  const [estado, setEstado] = useState<Estado>(() => ({
    doc: inicial.conteudo,
    revisao: inicial.revisao,
    salvo: JSON.stringify(inicial.conteudo),
  }));
  const [publicada, setPublicada] = useState(inicial.publicada);
  const [pendentePublicar, setPendentePublicar] = useState(inicial.pendente);
  const [selecionada, setSelecionada] = useState<string>(inicial.conteudo.secoes[0]?.id ?? "pagina");
  const [aba, setAba] = useState<"conteudo" | "aparencia">("conteudo");
  const [painel, setPainel] = useState<"secoes" | "editar" | "previa">("secoes");
  const [midias, setMidias] = useState(midiasIniciais);
  const [mensagem, setMensagem] = useState<{ tipo: "erro" | "sucesso"; texto: string; conflito?: boolean } | null>(
    null,
  );
  const [errosServidor, setErrosServidor] = useState<ErroCampo[] | null>(null);
  const [mostrarErros, setMostrarErros] = useState(false);
  const [adicionar, setAdicionar] = useState(false);
  const [remover, setRemover] = useState<Secao | null>(null);
  const [publicar, setPublicar] = useState(false);
  const [nota, setNota] = useState("");
  const [ampliada, setAmpliada] = useState(false);
  const [pendente, iniciar] = useTransition();
  const arrastando = useRef<string | null>(null);
  const [alvoArraste, setAlvoArraste] = useState<string | null>(null);

  const { doc } = estado;
  const sujo = JSON.stringify(doc) !== estado.salvo;
  const validacao = useMemo(() => validarDocumento(doc), [doc]);
  const erros: ErroCampo[] = errosServidor ?? (validacao.ok ? [] : validacao.erros);
  const errosDa = (id: string | null) =>
    Object.fromEntries(erros.filter((e) => e.secaoId === id).map((e) => [e.caminho, e.mensagem]));
  const secaoComErro = (id: string) => erros.some((e) => e.secaoId === id);

  const mudar = useCallback((f: (d: DocumentoPagina) => DocumentoPagina) => {
    setErrosServidor(null);
    setEstado((e) => ({ ...e, doc: f(e.doc) }));
  }, []);
  const mudarSecao = (id: string, f: (s: Secao) => Secao) =>
    mudar((d) => ({ ...d, secoes: d.secoes.map((s) => (s.id === id ? f(s) : s)) }));

  const ctx: ContextoFormulario = useMemo(
    () => ({ opcoes, midias, lembrarMidia: (m) => setMidias((x) => ({ ...x, [m.id]: m })) }),
    [opcoes, midias],
  );

  // Aviso ao sair com alterações não salvas.
  useEffect(() => {
    if (!sujo) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [sujo]);

  const salvar = useCallback(
    () =>
      iniciar(async () => {
        try {
          const r = await salvarPagina("inicio", estado.doc, estado.revisao);
          if (r.ok) {
            setEstado((e) => ({ ...e, revisao: r.revisao, salvo: JSON.stringify(estado.doc) }));
            setPendentePublicar(true);
            setMensagem({ tipo: "sucesso", texto: r.mensagem });
          } else {
            if (r.erros) {
              setErrosServidor(r.erros);
              setMostrarErros(true);
            }
            setMensagem({ tipo: "erro", texto: r.mensagem, conflito: r.conflito });
          }
        } catch (e) {
          setMensagem({ tipo: "erro", texto: mensagemDeErro(e) });
        }
      }),
    [estado],
  );

  // Ctrl+S / Cmd+S salva o rascunho.
  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (sujo && !pendente) salvar();
      }
    };
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, [sujo, pendente, salvar]);

  const confirmarPublicacao = () =>
    iniciar(async () => {
      try {
        const r = await publicarPagina("inicio", estado.doc, estado.revisao, nota);
        setPublicar(false);
        if (r.ok) {
          setEstado((e) => ({ ...e, revisao: r.revisao, salvo: JSON.stringify(estado.doc) }));
          setPublicada({ numero: r.numero ?? (publicada?.numero ?? 0) + 1, em: new Date().toISOString() });
          setPendentePublicar(false);
          setNota("");
          setMensagem({ tipo: "sucesso", texto: r.mensagem });
        } else {
          if (r.erros) {
            setErrosServidor(r.erros);
            setMostrarErros(true);
          }
          setMensagem({ tipo: "erro", texto: r.mensagem, conflito: r.conflito });
        }
      } catch (e) {
        setPublicar(false);
        setMensagem({ tipo: "erro", texto: mensagemDeErro(e) });
      }
    });

  // --- Operações nas seções ---
  const indice = (id: string) => doc.secoes.findIndex((s) => s.id === id);
  const inserir = (tipo: TipoSecao) => {
    const nova = novaSecao(tipo, crypto.randomUUID());
    // Âncora sugerida pelo tipo não pode repetir uma que já existe.
    if (nova.aparencia.ancora && doc.secoes.some((s) => s.aparencia.ancora === nova.aparencia.ancora))
      nova.aparencia = { ...nova.aparencia, ancora: "" };
    const pos = selecionada !== "pagina" && indice(selecionada) >= 0 ? indice(selecionada) + 1 : doc.secoes.length;
    mudar((d) => ({ ...d, secoes: [...d.secoes.slice(0, pos), nova, ...d.secoes.slice(pos)] }));
    setSelecionada(nova.id);
    setAba("conteudo");
    setAdicionar(false);
    setPainel("editar");
  };
  const duplicar = (s: Secao) => {
    const copia: Secao = {
      ...structuredClone(s),
      id: crypto.randomUUID(),
      nome: `${nomeDaSecao(s)} (cópia)`.slice(0, 60),
      aparencia: { ...s.aparencia, ancora: "" },
    };
    const pos = indice(s.id) + 1;
    mudar((d) => ({ ...d, secoes: [...d.secoes.slice(0, pos), copia, ...d.secoes.slice(pos)] }));
    setSelecionada(copia.id);
  };
  const mover = (id: string, para: number) =>
    mudar((d) => {
      const de = d.secoes.findIndex((s) => s.id === id);
      if (de < 0 || para < 0 || para >= d.secoes.length || de === para) return d;
      const n = [...d.secoes];
      const [x] = n.splice(de, 1);
      n.splice(para, 0, x as Secao);
      return { ...d, secoes: n };
    });

  const atual = doc.secoes.find((s) => s.id === selecionada) ?? null;
  const totalErros = erros.length;

  // --- Partes da tela ---
  const listaSecoes = (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold">Seções</h2>
        <button
          type="button"
          onClick={() => setAdicionar(true)}
          disabled={doc.secoes.length >= MAX_SECOES}
          className="min-h-10 rounded-full bg-foco px-4 text-sm font-semibold text-white hover:bg-foco-escuro disabled:opacity-50"
        >
          + Adicionar
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          setSelecionada("pagina");
          setPainel("editar");
        }}
        aria-pressed={selecionada === "pagina"}
        className={`flex min-h-11 items-center rounded-xl border-2 px-3 text-left text-[15px] font-semibold ${
          selecionada === "pagina"
            ? "border-foco bg-foco-claro"
            : "border-transparent bg-cartao hover:border-borda-forte"
        }`}
      >
        Busca e compartilhamento (SEO)
      </button>
      {doc.secoes.length === 0 ? (
        <p className="rounded-xl bg-cartao p-4 text-sm text-secundario">
          A página está sem seções. Adicione a primeira.
        </p>
      ) : null}
      <ol className="flex flex-col gap-2" aria-label="Ordem das seções na página">
        {doc.secoes.map((s, i) => (
          <li
            key={s.id}
            draggable
            onDragStart={(e) => {
              arrastando.current = s.id;
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", s.id);
            }}
            onDragOver={(e) => {
              if (!arrastando.current) return;
              e.preventDefault();
              setAlvoArraste(s.id);
            }}
            onDragLeave={() => setAlvoArraste((a) => (a === s.id ? null : a))}
            onDrop={(e) => {
              e.preventDefault();
              if (arrastando.current) mover(arrastando.current, i);
              arrastando.current = null;
              setAlvoArraste(null);
            }}
            onDragEnd={() => {
              arrastando.current = null;
              setAlvoArraste(null);
            }}
            className={`rounded-xl border-2 bg-cartao transition ${
              s.id === selecionada
                ? "border-foco"
                : alvoArraste === s.id
                  ? "border-dashed border-foco"
                  : "border-transparent"
            } ${s.ativa ? "" : "opacity-70"}`}
          >
            <div className="flex items-center gap-1 p-1.5">
              <span
                aria-hidden="true"
                title="Arraste para reordenar"
                className="cursor-grab px-1 text-secundario select-none"
              >
                ⋮⋮
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelecionada(s.id);
                  setPainel("editar");
                }}
                aria-current={s.id === selecionada ? "true" : undefined}
                className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left"
              >
                <span className="truncate text-[15px] font-semibold">{nomeDaSecao(s)}</span>
                <span className="truncate text-[12px] text-secundario">
                  {TIPOS_SECAO[s.tipo].nome}
                  {s.ativa ? "" : " · oculta"}
                  {secaoComErro(s.id) ? <span className="text-erro"> · com erro</span> : null}
                </span>
              </button>
              <button
                type="button"
                onClick={() => mover(s.id, i - 1)}
                disabled={i === 0}
                aria-label={`Subir ${nomeDaSecao(s)}`}
                className="size-9 shrink-0 rounded-lg hover:bg-hover disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => mover(s.id, i + 1)}
                disabled={i === doc.secoes.length - 1}
                aria-label={`Descer ${nomeDaSecao(s)}`}
                className="size-9 shrink-0 rounded-lg hover:bg-hover disabled:opacity-30"
              >
                ↓
              </button>
            </div>
            <div className="flex flex-wrap gap-1 border-t border-borda px-2 py-1">
              <label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-[13px] font-semibold">
                <input
                  type="checkbox"
                  checked={s.ativa}
                  onChange={(e) => mudarSecao(s.id, (x) => ({ ...x, ativa: e.target.checked }))}
                  className="size-4 accent-foco"
                />
                Visível
              </label>
              <button
                type="button"
                onClick={() => duplicar(s)}
                disabled={doc.secoes.length >= MAX_SECOES}
                className="min-h-9 rounded-lg px-2 text-[13px] font-semibold text-foco hover:bg-foco-claro disabled:opacity-40"
              >
                Duplicar
              </button>
              <button
                type="button"
                onClick={() => setRemover(s)}
                className="min-h-9 rounded-lg px-2 text-[13px] font-semibold text-erro hover:bg-erro-claro"
              >
                Remover
              </button>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-[12px] text-secundario">Arraste as seções ou use ↑ ↓ para mudar a ordem.</p>
    </div>
  );

  const ajustes =
    selecionada === "pagina" ? (
      <div className="flex min-w-0 flex-col gap-4">
        <h2 className="text-[17px] font-semibold">Busca e compartilhamento</h2>
        <p className="text-sm text-secundario">
          Como a página inicial aparece no Google e quando o link é compartilhado.
        </p>
        <FormCampos
          campos={CAMPOS_SEO}
          valor={doc.seo as unknown as Record<string, unknown>}
          aoMudar={(v) => mudar((d) => ({ ...d, seo: v as DocumentoPagina["seo"] }))}
          erros={Object.fromEntries(
            erros.filter((e) => e.caminho.startsWith("seo.")).map((e) => [e.caminho.slice(4), e.mensagem]),
          )}
          idBase="seo"
          ctx={ctx}
        />
      </div>
    ) : atual ? (
      <div className="flex min-w-0 flex-col gap-4" key={atual.id}>
        <div>
          <p className="text-[13px] font-semibold text-secundario">{TIPOS_SECAO[atual.tipo].nome}</p>
          <h2 className="text-[19px] font-semibold [overflow-wrap:anywhere]">{nomeDaSecao(atual)}</h2>
          <p className="mt-1 text-sm text-secundario">{TIPOS_SECAO[atual.tipo].descricao}</p>
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Nome interno (só aparece aqui)
          <input
            value={atual.nome}
            maxLength={60}
            placeholder={TIPOS_SECAO[atual.tipo].nome}
            onChange={(e) => mudarSecao(atual.id, (s) => ({ ...s, nome: e.target.value }))}
            className="min-h-11 rounded-xl border-[1.5px] border-borda-forte bg-white px-3 text-[15px] font-normal"
          />
        </label>
        <div role="tablist" aria-label="Ajustes da seção" className="flex gap-1 rounded-xl bg-trilho p-1">
          {(["conteudo", "aparencia"] as const).map((a) => (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={aba === a}
              onClick={() => setAba(a)}
              className={`min-h-10 flex-1 rounded-lg text-[14px] font-semibold ${aba === a ? "bg-white shadow-sm" : "text-apoio"}`}
            >
              {a === "conteudo" ? "Conteúdo" : "Aparência"}
              {(
                a === "conteudo"
                  ? erros.some((e) => e.secaoId === atual.id && !e.caminho.startsWith("aparencia."))
                  : erros.some((e) => e.secaoId === atual.id && e.caminho.startsWith("aparencia."))
              ) ? (
                <span className="text-erro"> •</span>
              ) : null}
            </button>
          ))}
        </div>
        <div role="tabpanel">
          {aba === "conteudo" ? (
            <FormCampos
              campos={TIPOS_SECAO[atual.tipo].campos as Campos}
              valor={atual.config as Record<string, unknown>}
              aoMudar={(v) => mudarSecao(atual.id, (s) => ({ ...s, config: v as Secao["config"] }))}
              erros={errosDa(atual.id)}
              idBase={`s${atual.id.slice(0, 8)}`}
              ctx={ctx}
              visivel={VISIVEL[atual.tipo]}
            />
          ) : (
            <FormCampos
              campos={camposAparencia}
              valor={atual.aparencia as Record<string, unknown>}
              aoMudar={(v) => mudarSecao(atual.id, (s) => ({ ...s, aparencia: v as Secao["aparencia"] }))}
              erros={Object.fromEntries(
                erros
                  .filter((e) => e.secaoId === atual.id && e.caminho.startsWith("aparencia."))
                  .map((e) => [e.caminho.slice(10), e.mensagem]),
              )}
              idBase={`a${atual.id.slice(0, 8)}`}
              ctx={ctx}
            />
          )}
        </div>
      </div>
    ) : (
      <p className="text-secundario">Escolha uma seção à esquerda para editar.</p>
    );

  const status = sujo
    ? { texto: "Alterações não salvas", cor: "bg-rascunho-claro text-rascunho" }
    : pendentePublicar
      ? { texto: "Rascunho salvo, ainda não publicado", cor: "bg-foco-claro text-foco" }
      : {
          texto: publicada ? `No ar: versão ${publicada.numero}` : "No ar: página original",
          cor: "bg-acerto-claro text-acerto",
        };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Barra de ações */}
      <div className="sticky top-0 z-30 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-borda bg-cartao/95 px-3 py-2.5 backdrop-blur">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span role="status" className={`rounded-full px-3 py-1 text-[13px] font-semibold ${status.cor}`}>
            {status.texto}
          </span>
          {totalErros ? (
            <button
              type="button"
              onClick={() => setMostrarErros(true)}
              className="rounded-full bg-erro-claro px-3 py-1 text-[13px] font-semibold text-erro"
            >
              {totalErros} {totalErros === 1 ? "campo precisa" : "campos precisam"} de ajuste
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sujo ? (
            <button
              type="button"
              onClick={() => {
                setEstado((e) => ({ ...e, doc: JSON.parse(e.salvo) }));
                setErrosServidor(null);
              }}
              className="min-h-10 rounded-full px-3 text-sm font-semibold text-apoio hover:bg-hover"
            >
              Descartar alterações
            </button>
          ) : null}
          <button
            type="button"
            onClick={salvar}
            disabled={!sujo || pendente}
            className="min-h-10 rounded-full border-[1.5px] border-borda-forte bg-white px-4 text-sm font-semibold disabled:opacity-50"
          >
            {pendente ? "Salvando…" : "Salvar rascunho"}
          </button>
          <button
            type="button"
            onClick={() => (totalErros ? setMostrarErros(true) : setPublicar(true))}
            disabled={pendente || (!sujo && !pendentePublicar && !!publicada)}
            className="min-h-10 rounded-full bg-foco px-4 text-sm font-semibold text-white hover:bg-foco-escuro disabled:opacity-50"
          >
            Publicar…
          </button>
        </div>
      </div>

      {mensagem ? (
        <div className="flex flex-col gap-2">
          <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>
          {mensagem.conflito ? (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="self-start text-sm font-semibold text-foco underline"
            >
              Recarregar a página
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Abas do celular */}
      <div role="tablist" aria-label="Partes do editor" className="flex gap-1 rounded-xl bg-trilho p-1 lg:hidden">
        {(
          [
            ["secoes", "Seções"],
            ["editar", "Editar"],
            ["previa", "Prévia"],
          ] as const
        ).map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={painel === id}
            onClick={() => setPainel(id)}
            className={`min-h-11 flex-1 rounded-lg text-[15px] font-semibold ${painel === id ? "bg-white shadow-sm" : "text-apoio"}`}
          >
            {rotulo}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[250px_minmax(0,1fr)_minmax(0,340px)]">
        <section aria-label="Seções" className={`${painel === "secoes" ? "" : "max-lg:hidden"} min-w-0`}>
          {listaSecoes}
        </section>
        <section aria-label="Prévia" className={`${painel === "previa" ? "" : "max-lg:hidden"} min-w-0 lg:order-none`}>
          <Previa
            documento={doc}
            secao={selecionada === "pagina" ? null : selecionada}
            ampliada={ampliada}
            aoAmpliar={setAmpliada}
          />
        </section>
        <section aria-label="Ajustes" className={`${painel === "editar" ? "" : "max-lg:hidden"} min-w-0`}>
          <div className="rounded-2xl border border-borda bg-cartao p-4 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
            {ajustes}
          </div>
        </section>
      </div>

      {/* Janelas */}
      <Dialogo aberto={adicionar} aoFechar={() => setAdicionar(false)} titulo="Adicionar seção" largo>
        <p className="mb-4 text-sm text-secundario">
          A seção entra {selecionada !== "pagina" && atual ? `depois de “${nomeDaSecao(atual)}”` : "no fim da página"}.
        </p>
        <div className="flex flex-col gap-6">
          {GRUPOS.map((g) => (
            <div key={g}>
              <h3 className="mb-2 text-[15px] font-semibold text-apoio">{g}</h3>
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {LISTA_TIPOS.filter((t) => TIPOS_SECAO[t].grupo === g).map((t) => (
                  <li key={t}>
                    <button
                      type="button"
                      onClick={() => inserir(t)}
                      className="flex h-full w-full flex-col rounded-xl border-[1.5px] border-borda bg-white p-3 text-left hover:border-foco"
                    >
                      <span className="font-semibold">{TIPOS_SECAO[t].nome}</span>
                      <span className="mt-1 text-[13px] text-secundario">{TIPOS_SECAO[t].descricao}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Dialogo>

      <Dialogo
        aberto={remover !== null}
        aoFechar={() => setRemover(null)}
        titulo={`Remover “${remover ? nomeDaSecao(remover) : ""}”?`}
      >
        <p>
          A seção sai do rascunho. Se você ainda não salvou, dá para voltar com “Descartar alterações”; depois de
          publicar, pelo histórico.
        </p>
        <p className="mt-2 text-sm text-secundario">Para só esconder do site, desmarque “Visível”.</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setRemover(null)} className="min-h-11 rounded-full px-5 font-semibold">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              if (!remover) return;
              const i = indice(remover.id);
              mudar((d) => ({ ...d, secoes: d.secoes.filter((s) => s.id !== remover.id) }));
              setSelecionada(doc.secoes[i + 1]?.id ?? doc.secoes[i - 1]?.id ?? "pagina");
              setRemover(null);
            }}
            className="min-h-11 rounded-full bg-erro px-5 font-semibold text-white"
          >
            Remover
          </button>
        </div>
      </Dialogo>

      <Dialogo aberto={publicar} aoFechar={() => setPublicar(false)} titulo="Publicar a página inicial?">
        <p>
          Quem visitar o site passa a ver esta versão{sujo ? " (as alterações ainda não salvas são salvas antes)" : ""}.
          A versão atual vai para o histórico e pode ser restaurada.
        </p>
        <label className="mt-4 flex flex-col gap-1.5 text-sm font-semibold">
          Nota da versão (opcional)
          <input
            value={nota}
            maxLength={200}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Ex.: banner da campanha de janeiro"
            className="min-h-11 rounded-xl border-[1.5px] border-borda-forte bg-white px-3 text-[15px] font-normal"
          />
        </label>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setPublicar(false)} className="min-h-11 rounded-full px-5 font-semibold">
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmarPublicacao}
            disabled={pendente}
            className="min-h-11 rounded-full bg-foco px-5 font-semibold text-white"
          >
            {pendente ? "Publicando…" : "Publicar agora"}
          </button>
        </div>
      </Dialogo>

      <Dialogo
        aberto={mostrarErros && totalErros > 0}
        aoFechar={() => setMostrarErros(false)}
        titulo="Campos para ajustar"
      >
        <ul className="flex flex-col gap-2">
          {erros.map((e, i) => {
            const s = doc.secoes.find((x) => x.id === e.secaoId);
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: lista de mensagens.
              <li key={i}>
                <button
                  type="button"
                  onClick={() => {
                    setSelecionada(s ? s.id : "pagina");
                    setAba(e.caminho.startsWith("aparencia.") ? "aparencia" : "conteudo");
                    setPainel("editar");
                    setMostrarErros(false);
                  }}
                  className="w-full rounded-xl bg-erro-claro px-3 py-2 text-left text-sm"
                >
                  <span className="font-semibold">{s ? nomeDaSecao(s) : "Página"}:</span> {e.mensagem}
                </button>
              </li>
            );
          })}
        </ul>
      </Dialogo>
      <p className="text-[13px] text-secundario">
        Dica: Ctrl+S salva o rascunho. Versões publicadas ficam no{" "}
        <Link href="/admin/site/historico" className="font-semibold text-foco underline">
          histórico
        </Link>
        .
      </p>
    </div>
  );
}
