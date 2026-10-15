"use client";

import { ROTULO_PUBLICACAO, STATUS_PUBLICACAO } from "@app/validators";
import { useRouter } from "next/navigation";
import { erroDe, MensagemAcao, useAcaoFormulario, valorDe } from "@/components/admin";
import { AreaTexto, Botao, Campo, Seletor } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { salvarConcurso } from "./acoes";

type Concurso = {
  id: string;
  nome: string;
  descricao: string;
  status: (typeof STATUS_PUBLICACAO)[number];
  disciplinaIds: string[];
};

/** Cria (sem `concurso`) ou edita um concurso. Ao criar, abre a página dele. */
export function FormConcurso({
  concurso,
  disciplinas,
}: {
  concurso?: Concurso;
  disciplinas: { id: string; nome: string }[];
}) {
  const router = useRouter();
  const pronto = usePronto();
  const { estado, acao, pendente, versao } = useAcaoFormulario(async (anterior, fd) => {
    const r = await salvarConcurso(anterior, fd);
    if (r.ok && !concurso && r.id) router.push(`/admin/concursos/${r.id}`);
    return r;
  });
  // Depois de um erro, volta marcado o que o admin tinha marcado.
  const marcadas = new Set(
    estado && !estado.ok && estado.valores?.disciplinaIds !== undefined
      ? estado.valores.disciplinaIds.split(",").filter(Boolean)
      : (concurso?.disciplinaIds ?? []),
  );
  const erroDisciplinas = erroDe(estado, "disciplinaIds");
  const prefixo = concurso ? "concurso" : "novo-concurso";

  return (
    <form key={versao} action={acao} className="flex flex-col gap-4 p-5 sm:p-6">
      {concurso ? <input type="hidden" name="id" value={concurso.id} /> : null}
      <MensagemAcao estado={estado} />
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <Campo
          id={`${prefixo}-nome`}
          name="nome"
          rotulo="Nome do concurso"
          placeholder="Ex.: Polícia Federal – Agente 2026"
          defaultValue={valorDe(estado, "nome", concurso?.nome)}
          erro={erroDe(estado, "nome")}
        />
        {concurso ? (
          <Seletor
            id={`${prefixo}-status`}
            name="status"
            rotulo="Status"
            defaultValue={valorDe(estado, "status", concurso.status)}
            erro={erroDe(estado, "status")}
          >
            {STATUS_PUBLICACAO.map((s) => (
              <option key={s} value={s}>
                {ROTULO_PUBLICACAO[s]}
              </option>
            ))}
          </Seletor>
        ) : null}
      </div>
      <AreaTexto
        id={`${prefixo}-descricao`}
        name="descricao"
        rotulo="Descrição (opcional)"
        dica="O que o aluno precisa saber: cargo, escolaridade, banca prevista, data provável."
        rows={3}
        defaultValue={valorDe(estado, "descricao", concurso?.descricao)}
        erro={erroDe(estado, "descricao")}
      />
      <fieldset aria-describedby={erroDisciplinas ? `${prefixo}-disciplinas-erro` : undefined}>
        <legend className="text-sm font-medium">Disciplinas do edital</legend>
        {disciplinas.length === 0 ? (
          <p className="mt-1.5 text-sm text-secundario">Cadastre as disciplinas primeiro.</p>
        ) : (
          <div
            className={`mt-1.5 grid gap-1 rounded-lg border p-2 sm:grid-cols-2 lg:grid-cols-3 ${
              erroDisciplinas ? "border-erro" : "border-borda-forte"
            }`}
          >
            {disciplinas.map((d) => (
              <label
                key={d.id}
                className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm hover:bg-superficie"
              >
                <input
                  type="checkbox"
                  name="disciplinaIds"
                  value={d.id}
                  defaultChecked={marcadas.has(d.id)}
                  className="size-4 accent-foco"
                />
                {d.nome}
              </label>
            ))}
          </div>
        )}
        {erroDisciplinas ? (
          <p id={`${prefixo}-disciplinas-erro`} className="mt-1.5 text-sm text-erro">
            {erroDisciplinas}
          </p>
        ) : null}
      </fieldset>
      <div>
        <Botao type="submit" disabled={!pronto || pendente}>
          {pendente ? "Salvando…" : concurso ? "Salvar concurso" : "Criar concurso"}
        </Botao>
      </div>
    </form>
  );
}
