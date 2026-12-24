"use client";

import {
  type Campo,
  type Campos,
  errosPorCampo,
  FONTES,
  razaoContraste,
  TEMA_PADRAO,
  type Tema,
  temaSchema,
} from "@app/validators";
import { useEffect, useMemo, useState, useTransition } from "react";
import { z } from "zod";
import { publicarPagina, salvarPagina } from "@/app/(app)/admin/site/acoes";
import { Aviso } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import type { MidiaPublica } from "@/lib/site";
import { Dialogo } from "./dialogo";
import { type ContextoFormulario, FormCampos } from "./formulario";
import { Previa } from "./previa";

// Identidade visual: cores (com contraste conferido), fontes, formas, cabeçalho
// e rodapé. Só escolhas fechadas: nenhuma caixa de CSS. O padrão é a identidade
// atual ("Sala de leitura"); "Voltar ao original" restaura.

const qualquer = z.any();
const texto = (rotulo: string, max: number, ajuda?: string, multilinha = false) =>
  ({ tipo: "texto", rotulo, ajuda, max, obrigatorio: false, multilinha, padrao: "", schema: qualquer }) as const;
const escolha = (rotulo: string, opcoes: [string, string][], padrao: string) =>
  ({
    tipo: "escolha",
    rotulo,
    opcoes: opcoes.map(([valor, r]) => ({ valor, rotulo: r })),
    padrao,
    schema: qualquer,
  }) as const;
const liga = (rotulo: string) => ({ tipo: "liga", rotulo, padrao: false, schema: qualquer }) as const;
const linkMenu = (rotulo: string, max: number): Campo =>
  ({
    tipo: "lista",
    rotulo,
    min: 0,
    max,
    rotuloItem: "Link",
    padrao: [] as Record<string, unknown>[],
    schema: qualquer,
    campos: {
      texto: { ...texto("Texto", 30), obrigatorio: true },
      href: { tipo: "link", rotulo: "Leva para", padrao: "", schema: qualquer },
    },
  }) as Campo;

const CAMPOS_MARCA: Campos = {
  nome: texto(
    "Nome da plataforma",
    60,
    "Aparece no cabeçalho, no rodapé e no compartilhamento. Vazio = o nome padrão.",
  ),
  logoMidiaId: {
    tipo: "midia",
    rotulo: "Logotipo (no lugar das bolinhas e do nome)",
    ajuda: "PNG ou WebP com fundo transparente, horizontal. Ele aparece sobre o fundo do cabeçalho.",
    aceita: "imagem",
    padrao: null,
    schema: qualquer,
  },
  faviconMidiaId: {
    tipo: "midia",
    rotulo: "Ícone da aba do navegador (favicon)",
    ajuda: "Imagem quadrada, de preferência 512×512 PNG.",
    aceita: "imagem",
    padrao: null,
    schema: qualquer,
  },
};

const CAMPOS_FORMA: Campos = {
  fontes: escolha(
    "Tipografia",
    Object.entries(FONTES).map(([k, v]) => [k, v.rotulo]),
    "editorial",
  ),
  escalaTexto: escolha(
    "Tamanho dos textos",
    [
      ["compacta", "Menor"],
      ["padrao", "Normal"],
      ["ampla", "Maior"],
    ],
    "padrao",
  ),
  raio: escolha(
    "Cantos",
    [
      ["reto", "Retos"],
      ["suave", "Suaves"],
      ["padrao", "Arredondados"],
      ["arredondado", "Bem arredondados"],
    ],
    "padrao",
  ),
  botoes: escolha(
    "Botões",
    [
      ["pilula", "Pílula"],
      ["arredondado", "Arredondado"],
      ["reto", "Reto"],
    ],
    "pilula",
  ),
  cartoes: escolha(
    "Cartões",
    [
      ["borda", "Com borda"],
      ["sombra", "Com sombra"],
      ["plano", "Planos"],
    ],
    "borda",
  ),
  sombras: escolha(
    "Intensidade das sombras",
    [
      ["nenhuma", "Nenhuma"],
      ["suave", "Suave"],
      ["media", "Média"],
    ],
    "suave",
  ),
  largura: escolha(
    "Largura máxima do conteúdo",
    [
      ["estreita", "Estreita (1040 px)"],
      ["padrao", "Padrão (1152 px)"],
      ["larga", "Larga (1280 px)"],
      ["ampla", "Ampla (1440 px)"],
    ],
    "padrao",
  ),
  decoracao: escolha(
    "Decoração",
    [
      ["nenhuma", "Nenhuma"],
      ["bolinhas", "Bolinhas do cartão-resposta no banner"],
    ],
    "nenhuma",
  ),
  animacoes: liga("Pequenas animações (quem pede menos movimento no aparelho não vê)"),
};

const CAMPOS_CABECALHO: Campos = {
  estilo: escolha(
    "Fundo do cabeçalho",
    [
      ["escuro", "Escuro"],
      ["claro", "Claro"],
    ],
    "escuro",
  ),
  fixo: liga("Fica preso no topo ao rolar"),
  links: linkMenu("Links do menu", 6),
  mostrarEntrar: liga("Mostrar “Entrar”"),
};

const CAMPOS_RODAPE: Campos = {
  descricao: texto("Frase do rodapé", 200, undefined, true),
  links: linkMenu("Links do rodapé", 12),
  mostrarLegais: liga("Mostrar Termos, Privacidade e Cookies"),
};

const CORES: { chave: keyof Tema["cores"]; rotulo: string; ajuda: string }[] = [
  { chave: "acao", rotulo: "Cor de ação", ajuda: "Botões e links sobre fundo claro." },
  { chave: "destaque", rotulo: "Cor de destaque", ajuda: "Botões e detalhes sobre o fundo escuro." },
  { chave: "escuro", rotulo: "Fundo escuro", ajuda: "Cabeçalho, banner, faixas e rodapé." },
  { chave: "claro", rotulo: "Fundo claro", ajuda: "Seções em tom de papel." },
  { chave: "texto", rotulo: "Texto", ajuda: "Textos sobre fundos claros." },
];

export function EditorTema({
  inicial,
  midiasIniciais,
  opcoes,
}: {
  inicial: { conteudo: Tema; revisao: number; publicada: { numero: number } | null; pendente: boolean };
  midiasIniciais: Record<string, MidiaPublica>;
  opcoes: ContextoFormulario["opcoes"];
}) {
  const [tema, setTema] = useState<Tema>(inicial.conteudo);
  const [salvo, setSalvo] = useState(JSON.stringify(inicial.conteudo));
  const [revisao, setRevisao] = useState(inicial.revisao);
  const [pendentePublicar, setPendentePublicar] = useState(inicial.pendente);
  const [midias, setMidias] = useState(midiasIniciais);
  const [msg, setMsg] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  const [publicar, setPublicar] = useState(false);
  const [painel, setPainel] = useState<"ajustes" | "previa">("ajustes");
  const [ampliada, setAmpliada] = useState(false);
  const [pendente, iniciar] = useTransition();
  const sujo = JSON.stringify(tema) !== salvo;
  const validacao = useMemo(() => temaSchema.safeParse(tema), [tema]);
  const erros = validacao.success ? {} : errosPorCampo(validacao.error);
  const ctx: ContextoFormulario = useMemo(
    () => ({ opcoes, midias, lembrarMidia: (m) => setMidias((x) => ({ ...x, [m.id]: m })) }),
    [opcoes, midias],
  );
  const sub = (prefixo: string) =>
    Object.fromEntries(
      Object.entries(erros)
        .filter(([k]) => k.startsWith(prefixo))
        .map(([k, v]) => [k.slice(prefixo.length), v]),
    );

  useEffect(() => {
    if (!sujo) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [sujo]);

  const agir = (publicando: boolean) =>
    iniciar(async () => {
      try {
        const r = publicando
          ? await publicarPagina("global", tema, revisao, "")
          : await salvarPagina("global", tema, revisao);
        setPublicar(false);
        if (r.ok) {
          setRevisao(r.revisao);
          setSalvo(JSON.stringify(tema));
          setPendentePublicar(!publicando);
        }
        setMsg({ tipo: r.ok ? "sucesso" : "erro", texto: r.mensagem });
      } catch (e) {
        setPublicar(false);
        setMsg({ tipo: "erro", texto: mensagemDeErro(e) });
      }
    });

  const totalErros = Object.keys(erros).length;
  const contraste = (a: string, b: string) =>
    /^#[0-9a-f]{6}$/i.test(a) && /^#[0-9a-f]{6}$/i.test(b) ? razaoContraste(a, b) : 0;

  const ajustes = (
    <div className="flex min-w-0 flex-col gap-8">
      <section aria-labelledby="t-marca" className="flex flex-col gap-4">
        <h2 id="t-marca" className="text-[18px] font-semibold">
          Marca
        </h2>
        <FormCampos
          campos={CAMPOS_MARCA}
          valor={tema as unknown as Record<string, unknown>}
          aoMudar={(v) =>
            setTema((t) => ({
              ...t,
              nome: v.nome as string,
              logoMidiaId: v.logoMidiaId as string | null,
              faviconMidiaId: v.faviconMidiaId as string | null,
            }))
          }
          erros={erros}
          idBase="marca"
          ctx={ctx}
        />
      </section>

      <section aria-labelledby="t-cores" className="flex flex-col gap-4">
        <h2 id="t-cores" className="text-[18px] font-semibold">
          Cores
        </h2>
        <p className="text-sm text-secundario">
          O contraste é conferido em cada combinação usada no site (mínimo 4,5:1, WCAG AA). Combinação ilegível não
          salva.
        </p>
        {CORES.map(({ chave, rotulo, ajuda }) => {
          const valor = tema.cores[chave];
          const erro = erros[`cores.${chave}`];
          return (
            <div key={chave} className="flex flex-col gap-1.5">
              <label htmlFor={`cor-${chave}`} className="text-sm font-semibold">
                {rotulo}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label={`${rotulo}: escolher no seletor`}
                  value={/^#[0-9a-f]{6}$/i.test(valor) ? valor : "#000000"}
                  onChange={(e) => setTema((t) => ({ ...t, cores: { ...t.cores, [chave]: e.target.value } }))}
                  className="h-11 w-14 shrink-0 cursor-pointer rounded-lg border-[1.5px] border-borda-forte bg-white p-1"
                />
                <input
                  id={`cor-${chave}`}
                  value={valor}
                  maxLength={7}
                  onChange={(e) =>
                    setTema((t) => ({ ...t, cores: { ...t.cores, [chave]: e.target.value.trim().toLowerCase() } }))
                  }
                  aria-invalid={erro ? true : undefined}
                  aria-describedby={`cor-${chave}-ajuda`}
                  className={`min-h-11 w-32 rounded-xl border-[1.5px] bg-white px-3 font-mono text-[15px] ${erro ? "border-erro" : "border-borda-forte"}`}
                />
                {valor !== TEMA_PADRAO.cores[chave] ? (
                  <button
                    type="button"
                    onClick={() => setTema((t) => ({ ...t, cores: { ...t.cores, [chave]: TEMA_PADRAO.cores[chave] } }))}
                    className="min-h-10 rounded-full px-2 text-[13px] font-semibold text-foco hover:bg-foco-claro"
                  >
                    Original
                  </button>
                ) : null}
              </div>
              <p id={`cor-${chave}-ajuda`} className={`text-[13px] ${erro ? "text-erro" : "text-secundario"}`}>
                {erro ?? ajuda}
              </p>
            </div>
          );
        })}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 text-[13px] min-[420px]:grid-cols-2">
          <Amostra
            fundo={tema.cores.escuro}
            frente="#ffffff"
            rotulo="Texto no fundo escuro"
            razao={contraste("#ffffff", tema.cores.escuro)}
          />
          <Amostra
            fundo={tema.cores.escuro}
            frente={tema.cores.destaque}
            rotulo="Destaque no escuro"
            razao={contraste(tema.cores.destaque, tema.cores.escuro)}
          />
          <Amostra
            fundo={tema.cores.acao}
            frente="#ffffff"
            rotulo="Botão de ação"
            razao={contraste("#ffffff", tema.cores.acao)}
          />
          <Amostra
            fundo={tema.cores.claro}
            frente={tema.cores.texto}
            rotulo="Texto no fundo claro"
            razao={contraste(tema.cores.texto, tema.cores.claro)}
          />
        </div>
      </section>

      <section aria-labelledby="t-forma" className="flex flex-col gap-4">
        <h2 id="t-forma" className="text-[18px] font-semibold">
          Tipografia, formas e espaços
        </h2>
        <FormCampos
          campos={CAMPOS_FORMA}
          valor={tema as unknown as Record<string, unknown>}
          aoMudar={(v) => setTema((t) => ({ ...t, ...(v as Partial<Tema>) }))}
          erros={erros}
          idBase="forma"
          ctx={ctx}
        />
      </section>

      <section aria-labelledby="t-cab" className="flex flex-col gap-4">
        <h2 id="t-cab" className="text-[18px] font-semibold">
          Cabeçalho e menu
        </h2>
        <FormCampos
          campos={CAMPOS_CABECALHO}
          valor={tema.cabecalho as unknown as Record<string, unknown>}
          aoMudar={(v) =>
            setTema((t) => ({ ...t, cabecalho: { ...t.cabecalho, ...(v as Partial<Tema["cabecalho"]>) } }))
          }
          erros={sub("cabecalho.")}
          prefixo=""
          idBase="cab"
          ctx={ctx}
        />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Texto do botão do cabeçalho
            <input
              value={tema.cabecalho.botao.texto}
              maxLength={30}
              onChange={(e) =>
                setTema((t) => ({
                  ...t,
                  cabecalho: { ...t.cabecalho, botao: { ...t.cabecalho.botao, texto: e.target.value } },
                }))
              }
              className="min-h-11 rounded-xl border-[1.5px] border-borda-forte bg-white px-3 text-[15px] font-normal"
            />
            <span className="font-normal text-[13px] text-secundario">Vazio = sem botão.</span>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Botão leva para
            <input
              value={tema.cabecalho.botao.href}
              list="destinos-site"
              onChange={(e) =>
                setTema((t) => ({
                  ...t,
                  cabecalho: { ...t.cabecalho, botao: { ...t.cabecalho.botao, href: e.target.value.trim() } },
                }))
              }
              aria-invalid={erros["cabecalho.botao.href"] ? true : undefined}
              className={`min-h-11 rounded-xl border-[1.5px] bg-white px-3 text-[15px] font-normal ${erros["cabecalho.botao.href"] ? "border-erro" : "border-borda-forte"}`}
            />
            {erros["cabecalho.botao.href"] ? (
              <span className="font-normal text-erro">{erros["cabecalho.botao.href"]}</span>
            ) : null}
          </label>
        </div>
      </section>

      <section aria-labelledby="t-rod" className="flex flex-col gap-4">
        <h2 id="t-rod" className="text-[18px] font-semibold">
          Rodapé
        </h2>
        <FormCampos
          campos={CAMPOS_RODAPE}
          valor={tema.rodape as unknown as Record<string, unknown>}
          aoMudar={(v) => setTema((t) => ({ ...t, rodape: { ...t.rodape, ...(v as Partial<Tema["rodape"]>) } }))}
          erros={sub("rodape.")}
          idBase="rod"
          ctx={ctx}
        />
      </section>
    </div>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="sticky top-0 z-30 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-borda bg-cartao/95 px-3 py-2.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <span
            role="status"
            className={`rounded-full px-3 py-1 text-[13px] font-semibold ${
              sujo
                ? "bg-rascunho-claro text-rascunho"
                : pendentePublicar
                  ? "bg-foco-claro text-foco"
                  : "bg-acerto-claro text-acerto"
            }`}
          >
            {sujo
              ? "Alterações não salvas"
              : pendentePublicar
                ? "Rascunho salvo, ainda não publicado"
                : "Identidade no ar"}
          </span>
          {totalErros ? (
            <span className="rounded-full bg-erro-claro px-3 py-1 text-[13px] font-semibold text-erro">
              {totalErros} {totalErros === 1 ? "ajuste necessário" : "ajustes necessários"}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTema(TEMA_PADRAO)}
            className="min-h-10 rounded-full px-3 text-sm font-semibold text-apoio hover:bg-hover"
          >
            Voltar ao original
          </button>
          <button
            type="button"
            onClick={() => agir(false)}
            disabled={!sujo || pendente || totalErros > 0}
            className="min-h-10 rounded-full border-[1.5px] border-borda-forte bg-white px-4 text-sm font-semibold disabled:opacity-50"
          >
            {pendente ? "Salvando…" : "Salvar rascunho"}
          </button>
          <button
            type="button"
            onClick={() => setPublicar(true)}
            disabled={pendente || totalErros > 0 || (!sujo && !pendentePublicar && !!inicial.publicada)}
            className="min-h-10 rounded-full bg-foco px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            Publicar…
          </button>
        </div>
      </div>
      {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}
      <div role="tablist" aria-label="Partes do editor" className="flex gap-1 rounded-xl bg-trilho p-1 lg:hidden">
        {(
          [
            ["ajustes", "Ajustes"],
            ["previa", "Prévia"],
          ] as const
        ).map(([id, r]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={painel === id}
            onClick={() => setPainel(id)}
            className={`min-h-11 flex-1 rounded-lg text-[15px] font-semibold ${painel === id ? "bg-white shadow-sm" : "text-apoio"}`}
          >
            {r}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div
          className={`${painel === "ajustes" ? "" : "max-lg:hidden"} min-w-0 rounded-2xl border border-borda bg-cartao p-4 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto`}
        >
          {ajustes}
        </div>
        <div className={`${painel === "previa" ? "" : "max-lg:hidden"} min-w-0`}>
          {/* Tema inválido não vai para a prévia (ela mostraria o padrão): fica o último válido. */}
          <Previa tema={validacao.success ? tema : undefined} ampliada={ampliada} aoAmpliar={setAmpliada} />
        </div>
      </div>
      <Dialogo aberto={publicar} aoFechar={() => setPublicar(false)} titulo="Publicar a identidade visual?">
        <p>
          Cores, fontes, cabeçalho e rodapé mudam na página inicial para todos os visitantes. A identidade atual vai
          para o histórico e pode ser restaurada.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setPublicar(false)} className="min-h-11 rounded-full px-5 font-semibold">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => agir(true)}
            disabled={pendente}
            className="min-h-11 rounded-full bg-foco px-5 font-semibold text-white"
          >
            {pendente ? "Publicando…" : "Publicar agora"}
          </button>
        </div>
      </Dialogo>
    </div>
  );
}

function Amostra({ fundo, frente, rotulo, razao }: { fundo: string; frente: string; rotulo: string; razao: number }) {
  const ok = razao >= 4.5;
  return (
    <div
      className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
      style={{ background: fundo, color: frente }}
    >
      <span className="font-semibold">{rotulo}</span>
      <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-tinta">
        {razao.toLocaleString("pt-BR")}:1 {ok ? "✓" : "✗"}
      </span>
    </div>
  );
}
