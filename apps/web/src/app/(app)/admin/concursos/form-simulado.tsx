"use client";

import { ORDENS_SIMULADO, type OrdemSimulado, ROTULO_ORDEM } from "@app/validators";
import { useRouter } from "next/navigation";
import { erroDe, MensagemAcao, useAcaoFormulario, valorDe } from "@/components/admin";
import { AreaTexto, Botao, Campo, Seletor } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { salvarSimulado } from "./acoes";

type Simulado = {
  id: string;
  titulo: string;
  descricao: string;
  tempoMinutos: number | null;
  ordemAluno: OrdemSimulado;
};

/**
 * Cria (sem `simulado`) ou edita os dados de um simulado. Ao criar, abre o montador.
 * Dentro de um curso, o curso já vem dado (`concursoId`); na aba Simulados, o
 * admin escolhe o curso (`cursos`).
 */
export function FormSimulado({
  concursoId,
  cursos,
  simulado,
}: {
  concursoId?: string;
  cursos?: { id: string; nome: string }[];
  simulado?: Simulado;
}) {
  const router = useRouter();
  const pronto = usePronto();
  const { estado, acao, pendente, versao } = useAcaoFormulario(async (anterior, fd) => {
    const r = await salvarSimulado(anterior, fd);
    const curso = concursoId ?? fd.get("concursoId");
    if (r.ok && !simulado && r.id && typeof curso === "string") {
      router.push(`/admin/concursos/${curso}/simulados/${r.id}`);
    }
    return r;
  });
  const prefixo = simulado ? "simulado" : "novo-simulado";

  return (
    <form key={versao} action={acao} className="flex flex-col gap-4 p-5 sm:p-6">
      {concursoId ? <input type="hidden" name="concursoId" value={concursoId} /> : null}
      {simulado ? <input type="hidden" name="id" value={simulado.id} /> : null}
      <MensagemAcao estado={estado} />
      {!concursoId && cursos ? (
        <Seletor
          id={`${prefixo}-curso`}
          name="concursoId"
          rotulo="Curso"
          defaultValue={valorDe(estado, "concursoId")}
          erro={erroDe(estado, "concursoId")}
          dica="As questões vêm das matérias deste curso."
        >
          <option value="">Escolha…</option>
          {cursos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Seletor>
      ) : null}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[1fr_180px]">
        <Campo
          id={`${prefixo}-titulo`}
          name="titulo"
          rotulo="Título"
          placeholder="Ex.: Simulado 1 – Conhecimentos básicos"
          defaultValue={valorDe(estado, "titulo", simulado?.titulo)}
          erro={erroDe(estado, "titulo")}
        />
        <Campo
          id={`${prefixo}-tempo`}
          name="tempoMinutos"
          rotulo="Tempo (minutos)"
          inputMode="numeric"
          placeholder="Sem limite"
          defaultValue={valorDe(estado, "tempoMinutos", simulado?.tempoMinutos ? String(simulado.tempoMinutos) : "")}
          erro={erroDe(estado, "tempoMinutos")}
        />
      </div>
      <Seletor
        id={`${prefixo}-ordem`}
        name="ordemAluno"
        rotulo="Ordem das questões para o aluno"
        defaultValue={valorDe(estado, "ordemAluno", simulado?.ordemAluno ?? "FIXA")}
        erro={erroDe(estado, "ordemAluno")}
        dica="Embaralhada: cada aluno (e cada tentativa) recebe uma ordem diferente, o que dificulta passar a cola."
      >
        {ORDENS_SIMULADO.map((o) => (
          <option key={o} value={o}>
            {ROTULO_ORDEM[o]}
          </option>
        ))}
      </Seletor>
      {simulado ? (
        <AreaTexto
          id={`${prefixo}-descricao`}
          name="descricao"
          rotulo="Descrição (opcional)"
          rows={2}
          defaultValue={valorDe(estado, "descricao", simulado.descricao)}
          erro={erroDe(estado, "descricao")}
        />
      ) : null}
      <div>
        <Botao type="submit" variante={simulado ? "secundario" : "primario"} disabled={!pronto || pendente}>
          {pendente ? "Salvando…" : simulado ? "Salvar dados" : "Criar e montar"}
        </Botao>
      </div>
    </form>
  );
}
