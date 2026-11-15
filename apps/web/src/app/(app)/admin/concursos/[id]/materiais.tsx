"use client";

import { MAX_BYTES_MATERIAL } from "@app/validators";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { Aviso, Botao, Campo, Seletor } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import type { Resultado } from "@/lib/acao";
import { mudarLugarDoMaterial } from "../editor-acoes";
import { moverMaterial, removerMaterialDoCurso } from "../materiais-acoes";

export type MaterialDoCurso = {
  id: string;
  titulo: string;
  arquivoNome: string;
  bytes: number;
  moduloId: string | null;
  /** Materiais antigos eram separados por matéria: o nome aparece como detalhe. */
  disciplina: string | null;
};
type Modulo = { id: string; titulo: string };
type Mensagem = { tipo: "erro" | "sucesso"; texto: string } | null;

export const tamanho = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.ceil(bytes / 1024)} KB`;

/**
 * Envio de um PDF para o curso. Com `moduloFixo`, o material vai para aquele
 * módulo; sem, o admin escolhe o lugar (curso inteiro ou um módulo).
 * Vai por fetch para a rota de upload (arquivo grande não cabe numa Server Action).
 */
export function EnvioMaterial({
  concursoId,
  modulos,
  moduloFixo,
  aoEnviar,
}: {
  concursoId: string;
  modulos: Modulo[];
  moduloFixo?: Modulo;
  aoEnviar?: () => void;
}) {
  const router = useRouter();
  const pronto = usePronto();
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const [versao, setVersao] = useState(0);
  const prefixo = moduloFixo ? `material-modulo-${moduloFixo.id.slice(-6)}` : "material";

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMensagem(null);
    setErros({});
    const dados = new FormData(e.currentTarget);
    const arquivo = dados.get("arquivo");
    if (arquivo instanceof File && arquivo.size > MAX_BYTES_MATERIAL) {
      setErros({ arquivo: "O PDF pode ter no máximo 30 MB." });
      return;
    }
    setEnviando(true);
    try {
      const resposta = await fetch(`/api/admin/cursos/${concursoId}/materiais`, { method: "POST", body: dados });
      const r = (await resposta.json().catch(() => null)) as {
        ok: boolean;
        mensagem?: string;
        erros?: Record<string, string>;
      } | null;
      if (!resposta.ok || !r?.ok) {
        setErros(r?.erros ?? {});
        setMensagem({ tipo: "erro", texto: r?.mensagem ?? "Não foi possível enviar. Tente de novo." });
      } else {
        setMensagem({ tipo: "sucesso", texto: r.mensagem ?? "Material adicionado." });
        setVersao((v) => v + 1);
        router.refresh();
        aoEnviar?.();
      }
    } catch {
      setMensagem({ tipo: "erro", texto: "Sem conexão com o servidor. Tente de novo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form key={versao} onSubmit={enviar} method="post" className="flex flex-col gap-4">
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
      <div className={moduloFixo ? "flex flex-col gap-4" : "grid gap-4 sm:grid-cols-[1fr_240px]"}>
        <Campo
          id={`${prefixo}-titulo`}
          name="titulo"
          rotulo="Título do material"
          placeholder="Ex.: Apostila de Crase"
          maxLength={160}
          erro={erros.titulo}
        />
        {moduloFixo ? (
          <input type="hidden" name="moduloId" value={moduloFixo.id} />
        ) : (
          <Seletor id={`${prefixo}-lugar`} name="moduloId" rotulo="Onde aparece" defaultValue="" erro={erros.moduloId}>
            <option value="">Curso inteiro</option>
            {modulos.map((m) => (
              <option key={m.id} value={m.id}>
                Módulo: {m.titulo}
              </option>
            ))}
          </Seletor>
        )}
      </div>
      <Campo
        id={`${prefixo}-arquivo`}
        name="arquivo"
        type="file"
        accept="application/pdf,.pdf"
        rotulo="Arquivo PDF"
        className="[&_input]:py-2"
        erro={erros.arquivo}
        dica="Só PDF, até 30 MB."
      />
      <div>
        <Botao type="submit" variante="secundario" disabled={!pronto || enviando}>
          {enviando ? "Enviando…" : "Adicionar material"}
        </Botao>
      </div>
    </form>
  );
}

/** Materiais do curso agrupados pelo lugar onde o aluno os vê. */
export function MateriaisCurso({
  concursoId,
  modulos,
  materiais,
}: {
  concursoId: string;
  modulos: Modulo[];
  materiais: MaterialDoCurso[];
}) {
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const [pendente, iniciar] = useTransition();

  function rodar(acao: () => Promise<Resultado>) {
    setMensagem(null);
    iniciar(async () => {
      try {
        const r = await acao();
        if (!r.ok) setMensagem({ tipo: "erro", texto: r.mensagem ?? "Não foi possível concluir." });
        else if (r.mensagem) setMensagem({ tipo: "sucesso", texto: r.mensagem });
      } catch {
        setMensagem({ tipo: "erro", texto: "Sem conexão com o servidor. Tente de novo." });
      }
    });
  }

  const grupos = [
    { id: null as string | null, titulo: "Curso inteiro", itens: materiais.filter((m) => !m.moduloId) },
    ...modulos.map((mod) => ({
      id: mod.id as string | null,
      titulo: `Módulo: ${mod.titulo}`,
      itens: materiais.filter((m) => m.moduloId === mod.id),
    })),
  ].filter((g) => g.itens.length > 0);

  return (
    <div>
      {mensagem ? (
        <div className="px-5 pt-4 sm:px-6">
          <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>
        </div>
      ) : null}
      {materiais.length === 0 ? (
        <p className="px-5 py-5 text-sm text-secundario sm:px-6">
          Nenhum material ainda. Apostilas, resumos e listas em PDF aparecem para quem tem o curso: no curso inteiro ou
          dentro de um módulo. O PDF de uma aula específica é anexado na própria aula.
        </p>
      ) : (
        <div aria-busy={pendente}>
          {grupos.map((g) => (
            <div key={g.id ?? "curso"} className="border-b border-borda last:border-b-0">
              <h3 className="bg-superficie px-5 py-2 text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario sm:px-6">
                {g.titulo}
              </h3>
              <ol className="divide-y divide-borda">
                {g.itens.map((m, i) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3 sm:px-6">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-medium">{m.titulo}</p>
                      <p className="truncate text-[13px] text-secundario">
                        {[m.disciplina, m.arquivoNome, tamanho(m.bytes)].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <label className="sr-only" htmlFor={`lugar-${m.id}`}>
                      Onde aparece {m.titulo}
                    </label>
                    <select
                      id={`lugar-${m.id}`}
                      value={m.moduloId ?? ""}
                      disabled={pendente}
                      onChange={(e) => rodar(() => mudarLugarDoMaterial(concursoId, m.id, e.target.value || null))}
                      className="min-h-9 max-w-52 rounded-lg border border-borda-forte bg-cartao px-2 text-sm"
                    >
                      <option value="">Curso inteiro</option>
                      {modulos.map((mod) => (
                        <option key={mod.id} value={mod.id}>
                          Módulo: {mod.titulo}
                        </option>
                      ))}
                    </select>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={`Subir ${m.titulo}`}
                        disabled={pendente || i === 0}
                        onClick={() => rodar(() => moverMaterial(m.id, -1))}
                        className="flex size-9 items-center justify-center rounded-lg text-secundario hover:bg-superficie disabled:opacity-35"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={`Descer ${m.titulo}`}
                        disabled={pendente || i === g.itens.length - 1}
                        onClick={() => rodar(() => moverMaterial(m.id, 1))}
                        className="flex size-9 items-center justify-center rounded-lg text-secundario hover:bg-superficie disabled:opacity-35"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        disabled={pendente}
                        onClick={() => {
                          if (window.confirm(`Remover "${m.titulo}"? O arquivo é apagado.`)) {
                            rodar(() => removerMaterialDoCurso(m.id));
                          }
                        }}
                        className="ml-1 min-h-9 rounded-lg px-2.5 text-sm font-medium text-erro hover:bg-erro-claro disabled:opacity-55"
                      >
                        Remover
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
      <div className="border-t border-borda p-5 sm:p-6">
        <p className="mb-3 text-sm font-semibold">Adicionar material</p>
        <EnvioMaterial concursoId={concursoId} modulos={modulos} />
      </div>
    </div>
  );
}
