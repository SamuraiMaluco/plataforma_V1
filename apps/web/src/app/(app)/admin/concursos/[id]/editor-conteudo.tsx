"use client";

import { type EstruturaCurso, idDoYoutube, situacaoDaAula } from "@app/validators";
import { type DragEvent, type KeyboardEvent, type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { erroDe, useAcaoFormulario, valorDe } from "@/components/admin";
import { Bolinha } from "@/components/bolinha";
import { AreaTexto, Aviso, Botao, Campo, Seletor } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import type { Resultado } from "@/lib/acao";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { MaterialAula } from "../../aulas/material";
import { SeletorAutor } from "../../autoria/seletor";
import {
  adicionarAulaExistente,
  apagarModulo,
  buscarAulasDoBanco,
  criarModulo,
  duplicarAula,
  excluirAulaDoCurso,
  renomearAula,
  renomearModulo,
  salvarAulaDoCurso,
  salvarEstrutura,
} from "../editor-acoes";
import { EnvioMaterial } from "./materiais";

// Gerenciador visual do curso: módulos com as aulas dentro, como pastas.
// Arrastar e soltar reordena (no computador); os botões Subir/Descer do menu
// fazem o mesmo pelo teclado e no celular. A tela muda na hora e o servidor
// confere a nova ordem (se recusar, volta como estava e avisa).

export type AulaDoEditor = {
  aulaId: string;
  titulo: string;
  videoId: string;
  status: string;
  disciplinaId: string;
  assuntoId: string | null;
  duracaoMinutos: number | null;
  descricao: string | null;
  material: { nome: string; bytes: number } | null;
  /** Em quantos OUTROS cursos a mesma aula está. */
  outrosCursos: number;
  autorId: string | null;
};
export type ModuloDoEditor = {
  id: string;
  titulo: string;
  aulas: AulaDoEditor[];
  materiais: { id: string; titulo: string }[];
};
type Disciplina = { id: string; nome: string; assuntos: { id: string; nome: string }[] };
type Mensagem = { tipo: "erro" | "sucesso"; texto: string } | null;
type Painel =
  | { tipo: "aula"; moduloId: string; aulaId?: string; recemCriada?: boolean; n: number }
  | { tipo: "material"; moduloId: string }
  | null;
type Arrasto = { tipo: "aula" | "modulo"; id: string } | null;
type Alvo = { tipo: "aula" | "modulo" | "fim"; id: string; depois: boolean } | null;

const linkDoVideo = (id: string) => (id ? `https://www.youtube.com/watch?v=${id}` : "");

export function EditorConteudo({
  concursoId,
  modulos,
  soltas,
  disciplinas,
  materiaPadrao,
  autores,
  admin,
}: {
  concursoId: string;
  modulos: ModuloDoEditor[];
  /** Aulas antigas do curso ainda sem módulo. */
  soltas: AulaDoEditor[];
  disciplinas: Disciplina[];
  materiaPadrao: string | null;
  autores: { id: string; nome: string }[];
  admin: boolean;
}) {
  const [local, setLocal] = useState<EstruturaCurso | null>(null);
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set());
  const [painel, setPainel] = useState<Painel>(null);
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const [pendente, iniciar] = useTransition();
  const arrasto = useRef<Arrasto>(null);
  const [alvo, setAlvoEstado] = useState<Alvo>(null);
  // O soltar lê daqui: o estado pode ainda não ter chegado ao handler.
  const alvoRef = useRef<Alvo>(null);
  const setAlvo = (a: Alvo) => {
    alvoRef.current = a;
    setAlvoEstado(a);
  };
  const [arrastando, setArrastando] = useState<string | null>(null);

  // Chegou a versão do servidor: a ordem otimista não é mais necessária.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reinicia quando o servidor manda dados novos.
  useEffect(() => setLocal(null), [modulos, soltas]);

  const todasAulas = new Map([...modulos.flatMap((m) => m.aulas), ...soltas].map((a) => [a.aulaId, a]));
  const porId = new Map(modulos.map((m) => [m.id, m]));
  const valida =
    local !== null &&
    local.length === modulos.length &&
    local.every((e) => porId.has(e.moduloId) && e.aulaIds.every((id) => todasAulas.has(id)));
  const vista: ModuloDoEditor[] = valida
    ? local.map((e) => ({
        ...(porId.get(e.moduloId) as ModuloDoEditor),
        aulas: e.aulaIds.map((id) => todasAulas.get(id) as AulaDoEditor),
      }))
    : modulos;
  const naVista = new Set(vista.flatMap((m) => m.aulas.map((a) => a.aulaId)));
  const soltasVista = soltas.filter((a) => !naVista.has(a.aulaId));
  const estrutura = (): EstruturaCurso => vista.map((m) => ({ moduloId: m.id, aulaIds: m.aulas.map((a) => a.aulaId) }));

  function rodar(acao: () => Promise<Resultado>, depois?: (r: Resultado) => void) {
    setMensagem(null);
    iniciar(async () => {
      try {
        const r = await acao();
        if (!r.ok) setMensagem({ tipo: "erro", texto: r.mensagem ?? "Não foi possível concluir." });
        else if (r.mensagem) setMensagem({ tipo: "sucesso", texto: r.mensagem });
        depois?.(r);
      } catch (falha) {
        setMensagem({ tipo: "erro", texto: mensagemDeErro(falha) });
      }
    });
  }

  function aplicar(nova: EstruturaCurso) {
    setLocal(nova);
    rodar(
      () => salvarEstrutura(concursoId, nova),
      (r) => {
        if (!r.ok) setLocal(null);
      },
    );
  }

  /** Põe a aula no módulo, na posição `indice` (contada sem ela). */
  function moverAula(aulaId: string, paraModulo: string, indice: number) {
    const nova = estrutura().map((m) => ({ ...m, aulaIds: m.aulaIds.filter((id) => id !== aulaId) }));
    const destino = nova.find((m) => m.moduloId === paraModulo);
    if (!destino) return;
    destino.aulaIds.splice(Math.max(0, Math.min(indice, destino.aulaIds.length)), 0, aulaId);
    aplicar(nova);
  }

  function moverModulo(moduloId: string, indice: number) {
    const nova = estrutura();
    const de = nova.findIndex((m) => m.moduloId === moduloId);
    if (de < 0) return;
    const [m] = nova.splice(de, 1);
    if (!m) return;
    nova.splice(Math.max(0, Math.min(indice, nova.length)), 0, m);
    aplicar(nova);
  }

  /** Subir/descer pelo menu: passa para o módulo vizinho nas pontas. */
  function passoAula(aulaId: string, direcao: -1 | 1) {
    const e = estrutura();
    const mi = e.findIndex((m) => m.aulaIds.includes(aulaId));
    if (mi < 0) {
      // Aula sem módulo: entra no fim do último módulo.
      const ultimo = e.at(-1);
      if (ultimo) moverAula(aulaId, ultimo.moduloId, ultimo.aulaIds.length);
      return;
    }
    const atual = e[mi] as EstruturaCurso[number];
    const alvoI = atual.aulaIds.indexOf(aulaId) + direcao;
    if (alvoI >= 0 && alvoI < atual.aulaIds.length) return moverAula(aulaId, atual.moduloId, alvoI);
    const vizinho = e[mi + direcao];
    if (vizinho) moverAula(aulaId, vizinho.moduloId, direcao === -1 ? vizinho.aulaIds.length : 0);
  }

  // --- Arrastar e soltar ------------------------------------------------------

  function comecar(e: DragEvent, item: NonNullable<Arrasto>) {
    arrasto.current = item;
    setArrastando(item.id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", item.id);
  }
  function terminar() {
    arrasto.current = null;
    setArrastando(null);
    setAlvo(null);
  }
  const metade = (e: DragEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return e.clientY > r.top + r.height / 2;
  };
  function sobreAula(e: DragEvent, aulaId: string) {
    if (arrasto.current?.tipo !== "aula" || arrasto.current.id === aulaId) return;
    e.preventDefault();
    e.stopPropagation();
    const depois = metade(e);
    if (alvo?.id !== aulaId || alvo.depois !== depois) setAlvo({ tipo: "aula", id: aulaId, depois });
  }
  function sobreModulo(e: DragEvent, moduloId: string) {
    const a = arrasto.current;
    if (!a) return;
    if (a.tipo === "modulo") {
      if (a.id === moduloId) return;
      e.preventDefault();
      const depois = metade(e);
      if (alvo?.id !== moduloId || alvo.depois !== depois) setAlvo({ tipo: "modulo", id: moduloId, depois });
    } else {
      // Aula solta na área do módulo (fora de outra aula): vai para o fim dele.
      e.preventDefault();
      if (alvo?.tipo !== "fim" || alvo.id !== moduloId) setAlvo({ tipo: "fim", id: moduloId, depois: true });
    }
  }
  function soltar(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    const a = arrasto.current;
    const destino = alvoRef.current;
    terminar();
    if (!a || !destino) return;
    const e2 = estrutura();
    if (a.tipo === "modulo" && destino.tipo === "modulo") {
      const semEle = e2.filter((m) => m.moduloId !== a.id);
      const i = semEle.findIndex((m) => m.moduloId === destino.id);
      moverModulo(a.id, i + (destino.depois ? 1 : 0));
    } else if (a.tipo === "aula" && destino.tipo === "aula") {
      const mod = e2.find((m) => m.aulaIds.includes(destino.id));
      if (!mod) return;
      const lista = mod.aulaIds.filter((id) => id !== a.id);
      moverAula(a.id, mod.moduloId, lista.indexOf(destino.id) + (destino.depois ? 1 : 0));
    } else if (a.tipo === "aula" && destino.tipo === "fim") {
      const mod = e2.find((m) => m.moduloId === destino.id);
      if (mod) moverAula(a.id, mod.moduloId, mod.aulaIds.filter((id) => id !== a.id).length);
    }
  }

  // --- Tela -------------------------------------------------------------------

  const todosRecolhidos = vista.length > 0 && vista.every((m) => recolhidos.has(m.id));
  const moduloDoPainel = painel ? vista.find((m) => m.id === painel.moduloId) : undefined;
  const aulaDoPainel = painel?.tipo === "aula" && painel.aulaId ? todasAulas.get(painel.aulaId) : undefined;

  return (
    <div aria-busy={pendente}>
      {mensagem ? (
        <div className="px-5 pt-4 sm:px-6">
          <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>
        </div>
      ) : null}

      {vista.length === 0 ? (
        <div className="px-5 py-8 text-center sm:px-6">
          <p className="text-[17px] font-semibold">Comece criando o primeiro módulo</p>
          <p className="mx-auto mt-1 max-w-md text-secundario">
            Módulos dividem o curso por assunto, etapa ou nível — como pastas. Depois é só colocar as aulas dentro.
          </p>
          <div className="mx-auto mt-5 max-w-md text-left">
            <NovoModulo concursoId={concursoId} sugestao="Módulo 1 — Introdução" destaque />
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 sm:px-6">
            <p className="text-[13px] text-secundario">
              <span className="hidden sm:inline">Arraste pelos pontinhos ⠿ para mudar a ordem. </span>
              Clique num título para renomear.
            </p>
            <button
              type="button"
              onClick={() => setRecolhidos(todosRecolhidos ? new Set() : new Set(vista.map((m) => m.id)))}
              className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-foco hover:bg-hover"
            >
              {todosRecolhidos ? "Expandir todos" : "Recolher todos"}
            </button>
          </div>
          <ol className="flex flex-col gap-3 p-5 sm:p-6">
            {vista.map((m, mi) => {
              const recolhido = recolhidos.has(m.id);
              const prontas = m.aulas.filter((a) => situacaoDaAula(a).pronta).length;
              const marca =
                alvo?.tipo === "modulo" && alvo.id === m.id
                  ? alvo.depois
                    ? "shadow-[0_3px_0_0_var(--color-foco)]"
                    : "shadow-[0_-3px_0_0_var(--color-foco)]"
                  : alvo?.tipo === "fim" && alvo.id === m.id
                    ? "ring-2 ring-foco/40"
                    : "";
              return (
                <li
                  key={m.id}
                  aria-label={`Módulo ${mi + 1}: ${m.titulo}`}
                  onDragOver={(e) => sobreModulo(e, m.id)}
                  onDrop={soltar}
                  className={`rounded-xl border border-borda-forte bg-cartao transition ${marca} ${
                    arrastando === m.id ? "opacity-50" : ""
                  }`}
                >
                  <div className="flex items-center gap-1 rounded-t-xl bg-superficie px-2 py-2 sm:px-3">
                    <span
                      draggable
                      onDragStart={(e) => comecar(e, { tipo: "modulo", id: m.id })}
                      onDragEnd={terminar}
                      title="Arraste para mudar a ordem do módulo"
                      aria-hidden="true"
                      className="hidden cursor-grab select-none px-1 text-lg leading-none text-secundario active:cursor-grabbing sm:block"
                    >
                      ⠿
                    </span>
                    <button
                      type="button"
                      aria-expanded={!recolhido}
                      aria-label={`${recolhido ? "Expandir" : "Recolher"} módulo ${m.titulo}`}
                      onClick={() =>
                        setRecolhidos((r) => {
                          const n = new Set(r);
                          if (n.has(m.id)) n.delete(m.id);
                          else n.add(m.id);
                          return n;
                        })
                      }
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg text-secundario hover:bg-cartao"
                    >
                      <span className={`transition ${recolhido ? "-rotate-90" : ""}`} aria-hidden="true">
                        ▾
                      </span>
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-apoio">Módulo {mi + 1}</p>
                      <TituloEditavel
                        valor={m.titulo}
                        rotulo={`Nome do módulo ${mi + 1}`}
                        className="text-[16px] font-semibold"
                        aoSalvar={(t) =>
                          new Promise((ok) =>
                            rodar(
                              () => renomearModulo(concursoId, m.id, t),
                              (r) => ok(r.ok),
                            ),
                          )
                        }
                      />
                    </div>
                    <span className="hidden shrink-0 text-[13px] text-secundario sm:inline">
                      {m.aulas.length === 0
                        ? "vazio"
                        : `${m.aulas.length} ${m.aulas.length === 1 ? "aula" : "aulas"} · ${prontas} ${
                            prontas === 1 ? "pronta" : "prontas"
                          }`}
                    </span>
                    <Menu rotulo={`Mais ações do módulo ${m.titulo}`}>
                      {(fechar) => (
                        <>
                          <ItemMenu
                            disabled={mi === 0 || pendente}
                            onClick={() => {
                              fechar();
                              moverModulo(m.id, mi - 1);
                            }}
                          >
                            Subir módulo
                          </ItemMenu>
                          <ItemMenu
                            disabled={mi === vista.length - 1 || pendente}
                            onClick={() => {
                              fechar();
                              moverModulo(m.id, mi + 1);
                            }}
                          >
                            Descer módulo
                          </ItemMenu>
                          <ItemMenu
                            perigo
                            disabled={pendente}
                            onClick={() => {
                              fechar();
                              const aviso =
                                m.aulas.length || m.materiais.length
                                  ? " As aulas saem do curso (continuam no banco de aulas) e os materiais passam para o curso inteiro."
                                  : "";
                              if (window.confirm(`Apagar o módulo "${m.titulo}"?${aviso}`)) {
                                rodar(() => apagarModulo(concursoId, m.id));
                              }
                            }}
                          >
                            Apagar módulo
                          </ItemMenu>
                        </>
                      )}
                    </Menu>
                  </div>

                  {recolhido ? null : (
                    <div className="px-2 pb-3 sm:px-3">
                      {m.aulas.length === 0 ? (
                        <p className="mx-1 mt-3 rounded-lg border border-dashed border-borda-forte px-4 py-5 text-center text-sm text-secundario">
                          Nenhuma aula neste módulo ainda.
                          <span className="hidden sm:inline"> Adicione abaixo ou arraste uma aula para cá.</span>
                        </p>
                      ) : (
                        <ol className="mt-2 flex flex-col">
                          {m.aulas.map((a, ai) => (
                            <LinhaAula
                              key={a.aulaId}
                              aula={a}
                              numero={ai + 1}
                              marca={alvo?.tipo === "aula" && alvo.id === a.aulaId ? alvo : null}
                              arrastando={arrastando === a.aulaId}
                              pendente={pendente}
                              primeira={mi === 0 && ai === 0}
                              ultima={mi === vista.length - 1 && ai === m.aulas.length - 1}
                              aoComecar={(e) => comecar(e, { tipo: "aula", id: a.aulaId })}
                              aoTerminar={terminar}
                              aoPassar={(e) => sobreAula(e, a.aulaId)}
                              aoSoltar={soltar}
                              aoEditar={() => setPainel({ tipo: "aula", moduloId: m.id, aulaId: a.aulaId, n: 0 })}
                              aoRenomear={(t) =>
                                new Promise((ok) =>
                                  rodar(
                                    () => renomearAula(concursoId, a.aulaId, t),
                                    (r) => ok(r.ok),
                                  ),
                                )
                              }
                              aoDuplicar={() => rodar(() => duplicarAula(concursoId, a.aulaId))}
                              aoMover={(d) => passoAula(a.aulaId, d)}
                              aoExcluir={() => {
                                const outros = a.outrosCursos
                                  ? ` Ela continua nos outros ${a.outrosCursos === 1 ? "curso" : `${a.outrosCursos} cursos`}.`
                                  : "";
                                if (window.confirm(`Excluir a aula "${a.titulo}" deste curso?${outros}`)) {
                                  rodar(() => excluirAulaDoCurso(concursoId, a.aulaId));
                                }
                              }}
                            />
                          ))}
                        </ol>
                      )}
                      {m.materiais.length ? (
                        <p className="mx-1 mt-2 text-[13px] text-secundario">
                          <span aria-hidden="true">📎 </span>
                          Materiais do módulo: {m.materiais.map((x) => x.titulo).join(", ")}
                        </p>
                      ) : null}
                      <div className="mx-1 mt-3 flex flex-wrap gap-2">
                        <Botao
                          type="button"
                          variante="secundario"
                          className="min-h-10! px-4!"
                          onClick={() => setPainel({ tipo: "aula", moduloId: m.id, n: Date.now() })}
                        >
                          + Adicionar aula
                        </Botao>
                        <Botao
                          type="button"
                          variante="texto"
                          className="min-h-10!"
                          onClick={() => setPainel({ tipo: "material", moduloId: m.id })}
                        >
                          + Material do módulo
                        </Botao>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="border-t border-borda px-5 py-4 sm:px-6">
            <NovoModulo concursoId={concursoId} sugestao={`Módulo ${vista.length + 1} — `} />
          </div>
        </>
      )}

      {soltasVista.length ? (
        <div className="border-t border-borda px-5 py-4 sm:px-6">
          <p className="text-sm font-semibold">Aulas sem módulo ({soltasVista.length})</p>
          <p className="text-[13px] text-secundario">
            Aulas antigas deste curso. Os alunos as veem no fim, em “Outras aulas”.
            {vista.length ? " Arraste para um módulo ou use “Pôr num módulo”." : " Crie um módulo para organizá-las."}
          </p>
          <ul className="mt-2 flex flex-col">
            {soltasVista.map((a) => (
              <li
                key={a.aulaId}
                draggable={vista.length > 0}
                onDragStart={(e) => comecar(e, { tipo: "aula", id: a.aulaId })}
                onDragEnd={terminar}
                className="flex flex-wrap items-center gap-2 border-b border-borda py-2 last:border-b-0"
              >
                <span className="min-w-0 flex-1 font-medium">{a.titulo}</span>
                <SeloAula aula={a} />
                {vista.length ? (
                  <button
                    type="button"
                    disabled={pendente}
                    onClick={() => passoAula(a.aulaId, 1)}
                    className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-foco hover:bg-hover disabled:opacity-55"
                  >
                    Pôr num módulo
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <PainelLateral
        aberto={painel !== null && moduloDoPainel !== undefined}
        titulo={
          painel?.tipo === "material"
            ? "Material do módulo"
            : painel?.aulaId
              ? painel.recemCriada
                ? "Aula adicionada"
                : "Editar aula"
              : "Nova aula"
        }
        subtitulo={moduloDoPainel ? `Módulo: ${moduloDoPainel.titulo}` : ""}
        aoFechar={() => setPainel(null)}
      >
        {painel?.tipo === "material" && moduloDoPainel ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-secundario">
              Aparece para o aluno dentro deste módulo. Para o curso inteiro, use “Materiais complementares”; para uma
              aula só, anexe o PDF na própria aula.
            </p>
            <EnvioMaterial
              concursoId={concursoId}
              modulos={[]}
              moduloFixo={{ id: moduloDoPainel.id, titulo: moduloDoPainel.titulo }}
            />
          </div>
        ) : painel?.tipo === "aula" && moduloDoPainel ? (
          <ConteudoPainelAula
            key={`${painel.aulaId ?? "nova"}-${painel.n}`}
            concursoId={concursoId}
            moduloId={moduloDoPainel.id}
            aula={aulaDoPainel}
            recemCriada={painel.recemCriada ?? false}
            disciplinas={disciplinas}
            autores={autores}
            admin={admin}
            materiaPadrao={moduloDoPainel.aulas.at(-1)?.disciplinaId ?? materiaPadrao}
            aoCriar={(aulaId) =>
              setPainel({ tipo: "aula", moduloId: moduloDoPainel.id, aulaId, recemCriada: true, n: 0 })
            }
            aoNovaAula={() => setPainel({ tipo: "aula", moduloId: moduloDoPainel.id, n: Date.now() })}
            aoFechar={() => setPainel(null)}
          />
        ) : null}
      </PainelLateral>
    </div>
  );
}

// --- Peças --------------------------------------------------------------------

function SeloAula({ aula }: { aula: AulaDoEditor }) {
  const s = situacaoDaAula(aula);
  // Bolinha do cartão-resposta: cheia = pronta; meia ocre = incompleta (rascunho).
  return s.pronta ? (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-tinta">
      <Bolinha estado="cheia" tamanho={14} />
      Pronta
    </span>
  ) : (
    <span
      title={s.falta ?? undefined}
      className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-rascunho"
    >
      <Bolinha estado="rascunho" tamanho={14} />
      Incompleta{s.falta === "falta o vídeo" ? ", sem vídeo" : ""}
    </span>
  );
}

function LinhaAula({
  aula,
  numero,
  marca,
  arrastando,
  pendente,
  primeira,
  ultima,
  aoComecar,
  aoTerminar,
  aoPassar,
  aoSoltar,
  aoEditar,
  aoRenomear,
  aoDuplicar,
  aoMover,
  aoExcluir,
}: {
  aula: AulaDoEditor;
  numero: number;
  marca: Alvo;
  arrastando: boolean;
  pendente: boolean;
  primeira: boolean;
  ultima: boolean;
  aoComecar: (e: DragEvent) => void;
  aoTerminar: () => void;
  aoPassar: (e: DragEvent) => void;
  aoSoltar: (e: DragEvent) => void;
  aoEditar: () => void;
  aoRenomear: (titulo: string) => Promise<boolean>;
  aoDuplicar: () => void;
  aoMover: (direcao: -1 | 1) => void;
  aoExcluir: () => void;
}) {
  const detalhes = [
    aula.duracaoMinutos ? `${aula.duracaoMinutos} min` : null,
    aula.material ? "PDF" : null,
    aula.outrosCursos ? `também em ${aula.outrosCursos} ${aula.outrosCursos === 1 ? "curso" : "cursos"}` : null,
  ].filter(Boolean);
  return (
    <li
      aria-label={`Aula ${numero}: ${aula.titulo}`}
      onDragOver={aoPassar}
      onDrop={aoSoltar}
      className={`flex items-center gap-1 rounded-lg border-b border-borda px-1 py-1.5 last:border-b-0 hover:bg-superficie/70 ${
        marca ? (marca.depois ? "shadow-[0_2px_0_0_var(--color-foco)]" : "shadow-[0_-2px_0_0_var(--color-foco)]") : ""
      } ${arrastando ? "opacity-40" : ""}`}
    >
      <span
        draggable
        onDragStart={aoComecar}
        onDragEnd={aoTerminar}
        title="Arraste para mudar a ordem"
        aria-hidden="true"
        className="hidden cursor-grab select-none px-1 text-base leading-none text-secundario active:cursor-grabbing sm:block"
      >
        ⠿
      </span>
      <span className="w-7 shrink-0 text-center text-[13px] tabular-nums text-secundario">{numero}</span>
      <div className="min-w-0 flex-1">
        <TituloEditavel valor={aula.titulo} rotulo={`Título da aula ${numero}`} aoSalvar={aoRenomear} />
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <SeloAula aula={aula} />
          {detalhes.length ? <span className="text-[12px] text-secundario">{detalhes.join(" · ")}</span> : null}
        </div>
      </div>
      <button
        type="button"
        onClick={aoEditar}
        aria-label={`Editar aula ${aula.titulo}`}
        className="min-h-9 shrink-0 rounded-lg px-2.5 text-sm font-medium text-foco hover:bg-hover"
      >
        Editar
      </button>
      <Menu rotulo={`Mais ações da aula ${aula.titulo}`}>
        {(fechar) => (
          <>
            <ItemMenu
              disabled={pendente}
              onClick={() => {
                fechar();
                aoDuplicar();
              }}
            >
              Duplicar
            </ItemMenu>
            <ItemMenu
              disabled={pendente || primeira}
              onClick={() => {
                fechar();
                aoMover(-1);
              }}
            >
              Subir
            </ItemMenu>
            <ItemMenu
              disabled={pendente || ultima}
              onClick={() => {
                fechar();
                aoMover(1);
              }}
            >
              Descer
            </ItemMenu>
            <ItemMenu
              perigo
              disabled={pendente}
              onClick={() => {
                fechar();
                aoExcluir();
              }}
            >
              Excluir aula
            </ItemMenu>
          </>
        )}
      </Menu>
    </li>
  );
}

/** Título que vira campo ao clicar. Enter salva, Esc desiste, sair do campo salva. */
function TituloEditavel({
  valor,
  rotulo,
  className = "font-medium",
  aoSalvar,
}: {
  valor: string;
  rotulo: string;
  className?: string;
  aoSalvar: (novo: string) => Promise<boolean>;
}) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(valor);
  const [salvando, setSalvando] = useState(false);
  // Fecha uma vez só: Enter, Esc e sair do campo podem chegar juntos.
  const aberto = useRef(false);

  function abrir() {
    setTexto(valor);
    aberto.current = true;
    setEditando(true);
  }
  async function concluir() {
    if (!aberto.current) return;
    aberto.current = false;
    const novo = texto.trim();
    if (!novo || novo === valor) {
      setTexto(valor);
      setEditando(false);
      return;
    }
    setSalvando(true);
    const ok = await aoSalvar(novo);
    setSalvando(false);
    if (ok) setEditando(false);
    else aberto.current = true;
  }
  function tecla(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      void concluir();
    } else if (e.key === "Escape") {
      e.preventDefault();
      // Esc dentro do painel não fecha nada além do campo.
      e.stopPropagation();
      aberto.current = false;
      setTexto(valor);
      setEditando(false);
    }
  }

  if (editando) {
    return (
      <input
        // biome-ignore lint/a11y/noAutofocus: o campo aparece porque o admin clicou para editar.
        autoFocus
        aria-label={rotulo}
        value={texto}
        maxLength={160}
        disabled={salvando}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={tecla}
        onBlur={() => void concluir()}
        className={`w-full rounded-md border border-foco bg-cartao px-2 py-0.5 outline-none ring-2 ring-foco/20 ${className}`}
      />
    );
  }
  return (
    <button
      type="button"
      onClick={abrir}
      title="Clique para renomear"
      aria-label={`${rotulo}: ${valor}. Clique para renomear`}
      className={`group block max-w-full truncate rounded-md px-1 -mx-1 text-left hover:bg-trilho ${className}`}
    >
      {valor}
      <span aria-hidden="true" className="ml-1.5 text-[13px] text-secundario opacity-0 group-hover:opacity-100">
        ✎
      </span>
    </button>
  );
}

/** Menu "⋯" com ações secundárias (fecha ao escolher, ao clicar fora ou com Esc). */
function Menu({ rotulo, children }: { rotulo: string; children: (fechar: () => void) => ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const fechar = () => ref.current?.removeAttribute("open");
  useEffect(() => {
    function fora(e: MouseEvent) {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) fechar();
    }
    document.addEventListener("click", fora);
    return () => document.removeEventListener("click", fora);
  });
  return (
    <details
      ref={ref}
      className="relative shrink-0"
      onKeyDown={(e) => {
        if (e.key === "Escape") fechar();
      }}
    >
      <summary
        aria-label={rotulo}
        className="flex size-9 cursor-pointer list-none items-center justify-center rounded-lg text-lg text-secundario hover:bg-trilho [&::-webkit-details-marker]:hidden"
      >
        ⋯
      </summary>
      <div className="absolute right-0 z-20 mt-1 flex w-48 flex-col rounded-lg border border-borda bg-cartao py-1 shadow-cartao">
        {children(fechar)}
      </div>
    </details>
  );
}

function ItemMenu({ perigo = false, ...props }: React.ComponentProps<"button"> & { perigo?: boolean }) {
  return (
    <button
      type="button"
      className={`min-h-10 px-3 text-left text-sm hover:bg-superficie disabled:opacity-40 ${
        perigo ? "text-erro" : "text-tinta"
      }`}
      {...props}
    />
  );
}

function NovoModulo({
  concursoId,
  sugestao,
  destaque = false,
}: {
  concursoId: string;
  sugestao: string;
  destaque?: boolean;
}) {
  const pronto = usePronto();
  const [titulo, setTitulo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <form
      className="flex flex-col gap-2 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        setErro(null);
        iniciar(async () => {
          try {
            const r = await criarModulo(concursoId, titulo);
            if (r.ok) setTitulo("");
            else setErro((!r.ok && (r.erros?.titulo ?? r.mensagem)) || "Não foi possível criar.");
          } catch (falha) {
            setErro(mensagemDeErro(falha));
          }
        });
      }}
    >
      <Campo
        id={destaque ? "primeiro-modulo" : "novo-modulo"}
        rotulo={destaque ? "Nome do módulo" : "Novo módulo"}
        placeholder={`Ex.: ${sugestao.endsWith("— ") ? `${sugestao}Conteúdo avançado` : sugestao}`}
        value={titulo}
        maxLength={120}
        onChange={(e) => setTitulo(e.target.value)}
        erro={erro ?? undefined}
        className="flex-1"
      />
      <Botao
        type="submit"
        variante={destaque ? "primario" : "secundario"}
        disabled={!pronto || pendente}
        className={erro ? "sm:mb-7" : ""}
      >
        {pendente ? "Criando…" : "Adicionar módulo"}
      </Botao>
    </form>
  );
}

/** Painel lateral (no celular, tela cheia). <dialog> cuida do foco e do Esc. */
function PainelLateral({
  aberto,
  titulo,
  subtitulo,
  aoFechar,
  children,
}: {
  aberto: boolean;
  titulo: string;
  subtitulo: string;
  aoFechar: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);
  return (
    <dialog
      ref={ref}
      aria-labelledby="painel-titulo"
      onClose={aoFechar}
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-xl overflow-y-auto border-l border-borda bg-cartao p-0 text-tinta shadow-2xl backdrop:bg-tinta/40"
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-borda bg-cartao px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="painel-titulo" className="text-[19px] font-semibold">
            {titulo}
          </h2>
          {subtitulo ? <p className="truncate text-sm text-secundario">{subtitulo}</p> : null}
        </div>
        <button
          type="button"
          onClick={aoFechar}
          aria-label="Fechar painel"
          className="flex size-10 shrink-0 items-center justify-center rounded-lg text-xl text-secundario hover:bg-superficie"
        >
          ×
        </button>
      </div>
      <div className="px-5 py-5 sm:px-6">{aberto ? children : null}</div>
    </dialog>
  );
}

function ConteudoPainelAula({
  concursoId,
  moduloId,
  aula,
  recemCriada,
  disciplinas,
  autores,
  admin,
  materiaPadrao,
  aoCriar,
  aoNovaAula,
  aoFechar,
}: {
  concursoId: string;
  moduloId: string;
  aula?: AulaDoEditor;
  recemCriada: boolean;
  disciplinas: Disciplina[];
  autores: { id: string; nome: string }[];
  admin: boolean;
  materiaPadrao: string | null;
  aoCriar: (aulaId: string) => void;
  aoNovaAula: () => void;
  aoFechar: () => void;
}) {
  const [aba, setAba] = useState<"nova" | "banco">("nova");
  if (aula) {
    return (
      <div className="flex flex-col gap-6">
        {recemCriada ? (
          <div className="flex flex-col gap-3 rounded-lg border border-acerto/30 bg-acerto-claro px-4 py-3">
            <p role="status" className="text-sm text-acerto">
              Aula “{aula.titulo}” adicionada ao módulo.
            </p>
            <div className="flex flex-wrap gap-2">
              <Botao type="button" className="min-h-10!" onClick={aoNovaAula}>
                + Adicionar outra aula
              </Botao>
              <Botao type="button" variante="secundario" className="min-h-10!" onClick={aoFechar}>
                Concluir
              </Botao>
            </div>
          </div>
        ) : null}
        <FormAula key={aula.aulaId} concursoId={concursoId} moduloId={moduloId} aula={aula} disciplinas={disciplinas} />
        <SeletorAutor tipo="AULA" id={aula.aulaId} autorId={aula.autorId} autores={autores} podeTrocar={admin} />
        <section aria-labelledby="pdf-aula" className="border-t border-borda pt-5">
          <h3 id="pdf-aula" className="font-semibold">
            PDF desta aula <span className="font-normal text-secundario">(opcional)</span>
          </h3>
          <p className="mb-3 text-[13px] text-secundario">Resumo ou slides que o aluno baixa na página da aula.</p>
          <MaterialAula aulaId={aula.aulaId} atual={aula.material} />
        </section>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="Como adicionar" className="grid grid-cols-2 rounded-lg bg-trilho p-1 text-sm">
        {(
          [
            ["nova", "Criar aula nova"],
            ["banco", "Usar aula que já existe"],
          ] as const
        ).map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={aba === id}
            onClick={() => setAba(id)}
            className={`min-h-10 rounded-md px-2 font-medium ${aba === id ? "bg-cartao shadow-sm" : "text-secundario"}`}
          >
            {rotulo}
          </button>
        ))}
      </div>
      {aba === "nova" ? (
        <FormAula
          key="nova"
          concursoId={concursoId}
          moduloId={moduloId}
          disciplinas={disciplinas}
          materiaPadrao={materiaPadrao}
          aoCriar={aoCriar}
        />
      ) : (
        <BancoDeAulas concursoId={concursoId} moduloId={moduloId} />
      )}
    </div>
  );
}

function FormAula({
  concursoId,
  moduloId,
  aula,
  disciplinas,
  materiaPadrao = null,
  aoCriar,
}: {
  concursoId: string;
  moduloId: string;
  aula?: AulaDoEditor;
  disciplinas: Disciplina[];
  materiaPadrao?: string | null;
  aoCriar?: (aulaId: string) => void;
}) {
  const pronto = usePronto();
  const { estado, acao, pendente, versao } = useAcaoFormulario(async (anterior, fd) => {
    const r = await salvarAulaDoCurso(anterior, fd);
    if (r.ok && !aula && r.id) aoCriar?.(r.id);
    return r;
  });
  const [video, setVideo] = useState(linkDoVideo(aula?.videoId ?? ""));
  const [disciplinaId, setDisciplinaId] = useState(aula?.disciplinaId ?? materiaPadrao ?? "");
  // Aula sem vídeo que ganha o vídeo já sai marcada como pronta (o vídeo era o que faltava).
  const [pronta, setPronta] = useState(aula ? aula.status === "PUBLICADO" || aula.videoId === "" : true);
  const idVideo = video.trim() ? idDoYoutube(video) : null;
  const assuntos = disciplinas.find((d) => d.id === disciplinaId)?.assuntos ?? [];
  const temExtras = Boolean(aula?.assuntoId || aula?.duracaoMinutos || aula?.descricao);
  const p = aula ? `aula-${aula.aulaId.slice(-6)}` : "nova-aula";

  return (
    <form key={versao} action={acao} className="flex flex-col gap-4">
      <input type="hidden" name="concursoId" value={concursoId} />
      {aula ? (
        <input type="hidden" name="aulaId" value={aula.aulaId} />
      ) : (
        <input type="hidden" name="moduloId" value={moduloId} />
      )}
      {estado?.mensagem && !(estado.ok && !aula) ? (
        <Aviso tipo={estado.ok ? "sucesso" : "erro"}>{estado.mensagem}</Aviso>
      ) : null}
      <Campo
        id={`${p}-titulo`}
        name="titulo"
        rotulo="Título da aula"
        placeholder="Ex.: Apresentação do curso"
        maxLength={160}
        autoFocus={!aula}
        defaultValue={valorDe(estado, "titulo", aula?.titulo)}
        erro={erroDe(estado, "titulo")}
      />
      <div className="flex flex-col gap-2">
        <Campo
          id={`${p}-video`}
          name="video"
          rotulo="Link do vídeo no YouTube"
          placeholder="https://www.youtube.com/watch?v=…"
          value={video}
          onChange={(e) => setVideo(e.target.value)}
          erro={erroDe(estado, "video") ?? (video.trim() && !idVideo ? "Link do YouTube não reconhecido." : undefined)}
          dica={
            video.trim() ? undefined : "Pode ficar para depois: sem vídeo, a aula fica incompleta e o aluno não vê."
          }
        />
        {idVideo ? (
          // biome-ignore lint/performance/noImgElement: miniatura externa do YouTube, sem otimização do Next
          <img
            src={`https://i.ytimg.com/vi/${encodeURIComponent(idVideo)}/mqdefault.jpg`}
            alt="Miniatura do vídeo"
            width={160}
            height={90}
            className="aspect-video w-40 rounded-md bg-superficie object-cover"
          />
        ) : null}
      </div>
      <Seletor
        id={`${p}-materia`}
        name="disciplinaId"
        rotulo="Matéria"
        value={disciplinaId}
        onChange={(e) => setDisciplinaId(e.target.value)}
        erro={erroDe(estado, "disciplinaId")}
        dica="Liga a aula às questões da matéria (o aluno pratica direto da aula)."
      >
        <option value="" disabled>
          Escolha a matéria
        </option>
        {disciplinas.map((d) => (
          <option key={d.id} value={d.id}>
            {d.nome}
          </option>
        ))}
      </Seletor>
      <label
        className={`flex items-start gap-3 rounded-lg border px-3 py-3 ${
          idVideo ? "cursor-pointer border-borda-forte" : "border-borda text-secundario"
        }`}
      >
        <input
          type="checkbox"
          name="pronta"
          checked={Boolean(idVideo) && pronta}
          disabled={!idVideo}
          onChange={(e) => setPronta(e.target.checked)}
          className="mt-0.5 size-4 accent-foco"
        />
        <span className="text-sm">
          <span className="block font-medium">Pronta para os alunos</span>
          {idVideo
            ? "Desmarque para guardar como rascunho (incompleta) e o aluno não ver ainda."
            : "Cole o link do vídeo para poder marcar."}
        </span>
      </label>
      <details open={temExtras || Boolean(estado && !estado.ok && estado.erros)} className="group">
        <summary className="cursor-pointer text-sm font-medium text-foco">
          Mais opções (assunto, duração, texto)
        </summary>
        <div className="mt-3 flex flex-col gap-4">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[1fr_160px]">
            <Seletor
              id={`${p}-assunto`}
              name="assuntoId"
              rotulo="Assunto (opcional)"
              defaultValue={valorDe(estado, "assuntoId", aula?.assuntoId ?? "")}
              key={disciplinaId}
              erro={erroDe(estado, "assuntoId")}
            >
              <option value="">Sem assunto</option>
              {assuntos.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                </option>
              ))}
            </Seletor>
            <Campo
              id={`${p}-duracao`}
              name="duracaoMinutos"
              rotulo="Duração (min)"
              inputMode="numeric"
              defaultValue={valorDe(estado, "duracaoMinutos", aula?.duracaoMinutos ? String(aula.duracaoMinutos) : "")}
              erro={erroDe(estado, "duracaoMinutos")}
            />
          </div>
          <AreaTexto
            id={`${p}-descricao`}
            name="descricao"
            rotulo="Texto da aula (opcional)"
            dica="Aparece abaixo do vídeo: resumo, links citados, exercícios."
            rows={4}
            defaultValue={valorDe(estado, "descricao", aula?.descricao ?? "")}
            erro={erroDe(estado, "descricao")}
          />
        </div>
      </details>
      {aula?.outrosCursos ? (
        <p className="text-[13px] text-secundario">
          Esta aula também está em {aula.outrosCursos} {aula.outrosCursos === 1 ? "outro curso" : "outros cursos"}: o
          que mudar aqui vale lá também.
        </p>
      ) : null}
      <div>
        <Botao type="submit" disabled={!pronto || pendente}>
          {pendente ? "Salvando…" : aula ? "Salvar aula" : "Adicionar aula"}
        </Botao>
      </div>
    </form>
  );
}

function BancoDeAulas({ concursoId, moduloId }: { concursoId: string; moduloId: string }) {
  const [termo, setTermo] = useState("");
  const [lista, setLista] = useState<Awaited<ReturnType<typeof buscarAulasDoBanco>> | null>(null);
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const [buscando, iniciarBusca] = useTransition();
  const [adicionando, iniciar] = useTransition();

  useEffect(() => {
    const t = setTimeout(() => {
      iniciarBusca(async () => {
        try {
          setLista(await buscarAulasDoBanco(concursoId, termo));
        } catch (falha) {
          setMensagem({ tipo: "erro", texto: mensagemDeErro(falha) });
        }
      });
    }, 300);
    return () => clearTimeout(t);
  }, [concursoId, termo]);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-secundario">
        Aulas do banco que ainda não estão neste curso. A mesma aula pode estar em vários cursos.
      </p>
      <Campo
        id="banco-busca"
        type="search"
        rotulo="Buscar pelo título"
        value={termo}
        onChange={(e) => setTermo(e.target.value)}
      />
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
      {lista === null || buscando ? (
        <p className="text-sm text-secundario">Buscando…</p>
      ) : lista.length === 0 ? (
        <p className="text-sm text-secundario">Nenhuma aula encontrada.</p>
      ) : (
        <ul className="divide-y divide-borda rounded-lg border border-borda">
          {lista.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{a.titulo}</p>
                <p className="text-[13px] text-secundario">
                  {a.disciplina}
                  {a.pronta ? "" : " · incompleta"}
                </p>
              </div>
              <Botao
                type="button"
                variante="secundario"
                className="min-h-9! px-3!"
                disabled={adicionando}
                onClick={() =>
                  iniciar(async () => {
                    try {
                      const r = await adicionarAulaExistente(concursoId, moduloId, a.id);
                      setMensagem({ tipo: r.ok ? "sucesso" : "erro", texto: r.mensagem ?? "Pronto." });
                      if (r.ok) setLista((l) => l?.filter((x) => x.id !== a.id) ?? null);
                    } catch (falha) {
                      setMensagem({ tipo: "erro", texto: mensagemDeErro(falha) });
                    }
                  })
                }
              >
                Adicionar
              </Botao>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
