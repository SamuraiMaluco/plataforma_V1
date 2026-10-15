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
import { apagarBanca, salvarBanca } from "../acoes-cadastros";

type Banca = { id: string; nome: string; sigla: string; questoes: number };

export function PainelBancas({ bancas }: { bancas: Banca[] }) {
  const [editando, setEditando] = useState<Banca | null>(null);
  return (
    <div>
      {/* A key troca ao editar outra banca: o formulário recomeça com os dados dela. */}
      <FormBanca key={editando?.id ?? "nova"} banca={editando} aoTerminar={() => setEditando(null)} />
      {bancas.length === 0 ? (
        <EstadoVazio titulo="Nenhuma banca ainda" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-[0.05em] text-secundario">
                <th className="px-6 py-3 font-medium">Sigla</th>
                <th className="px-6 py-3 font-medium">Nome</th>
                <th className="px-6 py-3 font-medium">Questões</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-borda border-t border-borda">
              {bancas.map((b) => (
                <tr key={b.id}>
                  <td className="px-6 py-3 font-semibold">{b.sigla}</td>
                  <td className="px-6 py-3">{b.nome}</td>
                  <td className="px-6 py-3 tabular-nums text-secundario">{b.questoes}</td>
                  <td className="px-4 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      <BotaoTexto onClick={() => setEditando(b)}>Editar</BotaoTexto>
                      <BotaoApagar acao={apagarBanca} id={b.id} descricao={`a banca ${b.sigla}`} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function FormBanca({ banca, aoTerminar }: { banca: Banca | null; aoTerminar: () => void }) {
  const { estado, acao, pendente, versao } = useAcaoFormulario(salvarBanca, () => banca && aoTerminar());
  return (
    <form key={versao} action={acao} className="flex flex-col gap-3 border-b border-borda p-5 sm:p-6">
      {banca ? <input type="hidden" name="id" value={banca.id} /> : null}
      <p className="text-sm font-semibold">{banca ? `Editando ${banca.sigla}` : "Nova banca"}</p>
      <div className="grid gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-start">
        <Campo
          id="banca-sigla"
          name="sigla"
          rotulo="Sigla"
          placeholder="Ex.: FGV"
          defaultValue={valorDe(estado, "sigla", banca?.sigla)}
          erro={erroDe(estado, "sigla")}
        />
        <Campo
          id="banca-nome"
          name="nome"
          rotulo="Nome"
          placeholder="Ex.: Fundação Getulio Vargas"
          defaultValue={valorDe(estado, "nome", banca?.nome)}
          erro={erroDe(estado, "nome")}
        />
        <div className="flex gap-1 sm:mt-[26px]">
          <Botao type="submit" disabled={pendente}>
            {pendente ? "Salvando…" : banca ? "Salvar" : "Criar banca"}
          </Botao>
          {banca ? (
            <Botao type="button" variante="texto" onClick={aoTerminar}>
              Cancelar
            </Botao>
          ) : null}
        </div>
      </div>
      <MensagemAcao estado={estado} />
    </form>
  );
}
