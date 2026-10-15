"use client";

import Link from "next/link";
import { useState } from "react";
import {
  BotaoApagar,
  BotaoTexto,
  EstadoVazio,
  erroDe,
  MensagemAcao,
  useAcaoFormulario,
  valorDe,
} from "@/components/admin";
import { Botao, Campo } from "@/components/ui";
import { apagarDisciplina, criarDisciplina, renomearDisciplina } from "../acoes-cadastros";

type Disciplina = { id: string; nome: string; assuntos: number; questoes: number };

export function ListaDisciplinas({ disciplinas }: { disciplinas: Disciplina[] }) {
  const { estado, acao, pendente, versao } = useAcaoFormulario(criarDisciplina);

  return (
    <div>
      <form key={versao} action={acao} className="flex flex-col gap-3 border-b border-borda p-5 sm:p-6">
        <div className="flex flex-wrap items-start gap-3">
          <Campo
            id="nova-disciplina"
            name="nome"
            rotulo="Nova disciplina"
            placeholder="Ex.: Língua Portuguesa"
            defaultValue={valorDe(estado, "nome")}
            erro={erroDe(estado, "nome")}
            className="min-w-60 flex-1"
          />
          <Botao type="submit" disabled={pendente} className="mt-[26px]">
            {pendente ? "Criando…" : "Criar disciplina"}
          </Botao>
        </div>
        <MensagemAcao estado={estado} />
      </form>

      {disciplinas.length === 0 ? (
        <EstadoVazio titulo="Nenhuma disciplina ainda">Crie a primeira acima.</EstadoVazio>
      ) : (
        <ul className="divide-y divide-borda">
          {disciplinas.map((d) => (
            <LinhaDisciplina key={d.id} disciplina={d} />
          ))}
        </ul>
      )}
    </div>
  );
}

function LinhaDisciplina({ disciplina: d }: { disciplina: Disciplina }) {
  const [editando, setEditando] = useState(false);
  const { estado, acao, pendente, versao } = useAcaoFormulario(renomearDisciplina, () => setEditando(false));

  if (editando) {
    return (
      <li className="p-5 sm:px-6">
        <form key={versao} action={acao} className="flex flex-wrap items-start gap-2">
          <input type="hidden" name="id" value={d.id} />
          <Campo
            id={`nome-${d.id}`}
            name="nome"
            rotulo="Novo nome"
            defaultValue={valorDe(estado, "nome", d.nome)}
            erro={erroDe(estado, "nome")}
            className="min-w-60 flex-1"
            autoFocus
          />
          <div className="mt-[26px] flex gap-1">
            <Botao type="submit" disabled={pendente}>
              Salvar
            </Botao>
            <Botao type="button" variante="texto" onClick={() => setEditando(false)}>
              Cancelar
            </Botao>
          </div>
        </form>
        <div className="mt-2">
          <MensagemAcao estado={estado} />
        </div>
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
      <div className="min-w-0">
        <Link href={`/admin/disciplinas/${d.id}`} className="font-semibold text-tinta hover:text-foco">
          {d.nome}
        </Link>
        <p className="text-[13px] text-secundario">
          {d.assuntos} {d.assuntos === 1 ? "assunto" : "assuntos"} · {d.questoes}{" "}
          {d.questoes === 1 ? "questão" : "questões"}
        </p>
      </div>
      <div className="flex items-start gap-1">
        <Link
          href={`/admin/disciplinas/${d.id}`}
          className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-sm font-medium text-foco hover:bg-[#eef2f7]"
        >
          Assuntos
        </Link>
        <BotaoTexto onClick={() => setEditando(true)}>Renomear</BotaoTexto>
        <BotaoApagar acao={apagarDisciplina} id={d.id} descricao={`a disciplina "${d.nome}"`} />
      </div>
    </li>
  );
}
