"use client";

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
import type { No } from "@/lib/arvore";
import { apagarAssunto, criarAssunto, renomearAssunto } from "../../acoes-cadastros";

const NIVEL_MAXIMO = 3;

export function ArvoreAssuntos({ disciplinaId, arvore }: { disciplinaId: string; arvore: No[] }) {
  return (
    <div>
      <div className="border-b border-borda p-5 sm:p-6">
        <FormNovoAssunto disciplinaId={disciplinaId} rotulo="Novo assunto" />
      </div>
      {arvore.length === 0 ? (
        <EstadoVazio titulo="Nenhum assunto ainda">
          Comece pelos grandes temas da disciplina e depois detalhe em subassuntos.
        </EstadoVazio>
      ) : (
        <ul className="py-2">
          {arvore.map((no) => (
            <ItemAssunto key={no.id} no={no} disciplinaId={disciplinaId} />
          ))}
        </ul>
      )}
    </div>
  );
}

function FormNovoAssunto({
  disciplinaId,
  paiId,
  rotulo,
  aoConcluir,
}: {
  disciplinaId: string;
  paiId?: string;
  rotulo: string;
  aoConcluir?: () => void;
}) {
  const { estado, acao, pendente, versao } = useAcaoFormulario(criarAssunto, () => aoConcluir?.());
  const idCampo = `assunto-${paiId ?? "raiz"}`;
  return (
    <form key={versao} action={acao} className="flex flex-col gap-3">
      <input type="hidden" name="disciplinaId" value={disciplinaId} />
      {paiId ? <input type="hidden" name="paiId" value={paiId} /> : null}
      <div className="flex flex-wrap items-start gap-3">
        <Campo
          id={idCampo}
          name="nome"
          rotulo={rotulo}
          placeholder="Ex.: Concordância verbal"
          defaultValue={valorDe(estado, "nome")}
          erro={erroDe(estado, "nome")}
          className="min-w-56 flex-1"
          autoFocus={Boolean(paiId)}
        />
        <div className="mt-[26px] flex gap-1">
          <Botao type="submit" disabled={pendente}>
            {pendente ? "Criando…" : "Criar"}
          </Botao>
          {aoConcluir ? (
            <Botao type="button" variante="texto" onClick={aoConcluir}>
              Cancelar
            </Botao>
          ) : null}
        </div>
      </div>
      {/* Sucesso no formulário da raiz; nos subassuntos o item novo já aparece na árvore. */}
      {estado && (!estado.ok || !paiId) ? <MensagemAcao estado={estado} /> : null}
    </form>
  );
}

function ItemAssunto({ no, disciplinaId }: { no: No; disciplinaId: string }) {
  const [modo, setModo] = useState<"ver" | "renomear" | "filho">("ver");
  const { estado, acao, pendente, versao } = useAcaoFormulario(renomearAssunto, () => setModo("ver"));

  const recuo = { paddingLeft: `${(no.nivel - 1) * 28 + 24}px` };

  return (
    <li>
      <div
        className="flex flex-wrap items-center justify-between gap-2 py-2 pr-5 hover:bg-superficie sm:pr-6"
        style={recuo}
      >
        {modo === "renomear" ? (
          <form key={versao} action={acao} className="flex w-full flex-wrap items-start gap-2">
            <input type="hidden" name="id" value={no.id} />
            <Campo
              id={`renomear-${no.id}`}
              name="nome"
              rotulo="Novo nome"
              defaultValue={valorDe(estado, "nome", no.nome)}
              erro={erroDe(estado, "nome")}
              className="min-w-56 flex-1"
              autoFocus
            />
            <div className="mt-[26px] flex gap-1">
              <Botao type="submit" disabled={pendente}>
                Salvar
              </Botao>
              <Botao type="button" variante="texto" onClick={() => setModo("ver")}>
                Cancelar
              </Botao>
            </div>
            <div className="w-full">
              <MensagemAcao estado={estado && !estado.ok ? estado : null} />
            </div>
          </form>
        ) : (
          <>
            <div className="min-w-0">
              <span className={no.nivel === 1 ? "font-semibold" : ""}>{no.nome}</span>
              <span className="ml-2 text-[13px] text-secundario">
                {no.questoes ?? 0} {no.questoes === 1 ? "questão" : "questões"}
              </span>
            </div>
            <div className="flex items-start gap-1">
              {no.nivel < NIVEL_MAXIMO ? <BotaoTexto onClick={() => setModo("filho")}>Subassunto</BotaoTexto> : null}
              <BotaoTexto onClick={() => setModo("renomear")}>Renomear</BotaoTexto>
              <BotaoApagar acao={apagarAssunto} id={no.id} descricao={`o assunto "${no.nome}"`} />
            </div>
          </>
        )}
      </div>

      {modo === "filho" ? (
        <div className="py-3 pr-5 sm:pr-6" style={{ paddingLeft: `${no.nivel * 28 + 24}px` }}>
          <FormNovoAssunto
            disciplinaId={disciplinaId}
            paiId={no.id}
            rotulo={`Subassunto de "${no.nome}"`}
            aoConcluir={() => setModo("ver")}
          />
        </div>
      ) : null}

      {no.filhos.length > 0 ? (
        <ul>
          {no.filhos.map((filho) => (
            <ItemAssunto key={filho.id} no={filho} disciplinaId={disciplinaId} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
