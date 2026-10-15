"use client";

import { ESCOLARIDADES, ROTULO_ESCOLARIDADE } from "@app/validators";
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
import { Botao, Campo, Seletor } from "@/components/ui";
import { apagarProva, salvarProva } from "../acoes-cadastros";

type Opcao = { id: string; sigla: string; nome: string; uf?: string };
type Prova = {
  id: string;
  cargo: string;
  ano: number;
  escolaridade: (typeof ESCOLARIDADES)[number];
  bancaId: string;
  orgaoId: string;
  banca: string;
  orgao: string;
  questoes: number;
};

export function PainelProvas({ provas, bancas, orgaos }: { provas: Prova[]; bancas: Opcao[]; orgaos: Opcao[] }) {
  const [editando, setEditando] = useState<Prova | null>(null);
  return (
    <div>
      <FormProva
        key={editando?.id ?? "nova"}
        prova={editando}
        bancas={bancas}
        orgaos={orgaos}
        aoTerminar={() => setEditando(null)}
      />
      {provas.length === 0 ? (
        <EstadoVazio titulo="Nenhuma prova ainda" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-[0.05em] text-secundario">
                <th className="px-6 py-3 font-medium">Ano</th>
                <th className="px-6 py-3 font-medium">Banca</th>
                <th className="px-6 py-3 font-medium">Órgão</th>
                <th className="px-6 py-3 font-medium">Cargo</th>
                <th className="px-6 py-3 font-medium">Questões</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-borda border-t border-borda">
              {provas.map((p) => (
                <tr key={p.id}>
                  <td className="px-6 py-3 font-semibold tabular-nums">{p.ano}</td>
                  <td className="px-6 py-3">{p.banca}</td>
                  <td className="px-6 py-3">{p.orgao}</td>
                  <td className="px-6 py-3">
                    {p.cargo}
                    <span className="block text-xs text-secundario">{ROTULO_ESCOLARIDADE[p.escolaridade]}</span>
                  </td>
                  <td className="px-6 py-3 tabular-nums text-secundario">{p.questoes}</td>
                  <td className="px-4 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      <BotaoTexto onClick={() => setEditando(p)}>Editar</BotaoTexto>
                      <BotaoApagar acao={apagarProva} id={p.id} descricao={`a prova ${p.banca} ${p.orgao} ${p.ano}`} />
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

function FormProva({
  prova,
  bancas,
  orgaos,
  aoTerminar,
}: {
  prova: Prova | null;
  bancas: Opcao[];
  orgaos: Opcao[];
  aoTerminar: () => void;
}) {
  const { estado, acao, pendente, versao } = useAcaoFormulario(salvarProva, () => prova && aoTerminar());

  return (
    <form key={versao} action={acao} className="flex flex-col gap-3 border-b border-borda p-5 sm:p-6">
      {prova ? <input type="hidden" name="id" value={prova.id} /> : null}
      <p className="text-sm font-semibold">{prova ? "Editando prova" : "Nova prova"}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_110px_150px]">
        <Seletor
          id="prova-banca"
          name="bancaId"
          rotulo="Banca"
          defaultValue={valorDe(estado, "bancaId", prova?.bancaId)}
          erro={erroDe(estado, "bancaId")}
        >
          <option value="">Escolha</option>
          {bancas.map((b) => (
            <option key={b.id} value={b.id}>
              {b.sigla} · {b.nome}
            </option>
          ))}
        </Seletor>
        <Seletor
          id="prova-orgao"
          name="orgaoId"
          rotulo="Órgão"
          defaultValue={valorDe(estado, "orgaoId", prova?.orgaoId)}
          erro={erroDe(estado, "orgaoId")}
        >
          <option value="">Escolha</option>
          {orgaos.map((o) => (
            <option key={o.id} value={o.id}>
              {o.uf ? `${o.sigla}-${o.uf}` : o.sigla} · {o.nome}
            </option>
          ))}
        </Seletor>
        <Campo
          id="prova-ano"
          name="ano"
          rotulo="Ano"
          inputMode="numeric"
          placeholder="2024"
          defaultValue={valorDe(estado, "ano", prova ? String(prova.ano) : "")}
          erro={erroDe(estado, "ano")}
        />
        <Seletor
          id="prova-escolaridade"
          name="escolaridade"
          rotulo="Escolaridade"
          defaultValue={valorDe(estado, "escolaridade", prova?.escolaridade ?? "SUPERIOR")}
          erro={erroDe(estado, "escolaridade")}
        >
          {ESCOLARIDADES.map((e) => (
            <option key={e} value={e}>
              {ROTULO_ESCOLARIDADE[e]}
            </option>
          ))}
        </Seletor>
        <Campo
          id="prova-cargo"
          name="cargo"
          rotulo="Cargo"
          placeholder="Ex.: Analista Judiciário — Área Administrativa"
          defaultValue={valorDe(estado, "cargo", prova?.cargo)}
          erro={erroDe(estado, "cargo")}
          className="sm:col-span-2 lg:col-span-4"
        />
      </div>
      <div className="flex gap-1">
        <Botao type="submit" disabled={pendente}>
          {pendente ? "Salvando…" : prova ? "Salvar" : "Criar prova"}
        </Botao>
        {prova ? (
          <Botao type="button" variante="texto" onClick={aoTerminar}>
            Cancelar
          </Botao>
        ) : null}
      </div>
      <MensagemAcao estado={estado} />
    </form>
  );
}
