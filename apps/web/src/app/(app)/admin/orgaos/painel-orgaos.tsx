"use client";

import { ESFERAS, ROTULO_ESFERA, UFS } from "@app/validators";
import { useEffect, useState } from "react";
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
import { apagarOrgao, salvarOrgao } from "../acoes-cadastros";

type Orgao = {
  id: string;
  nome: string;
  sigla: string;
  esfera: (typeof ESFERAS)[number];
  uf: string;
  questoes: number;
};

export function PainelOrgaos({ orgaos }: { orgaos: Orgao[] }) {
  const [editando, setEditando] = useState<Orgao | null>(null);
  return (
    <div>
      <FormOrgao key={editando?.id ?? "novo"} orgao={editando} aoTerminar={() => setEditando(null)} />
      {orgaos.length === 0 ? (
        <EstadoVazio titulo="Nenhum órgão ainda" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-[0.05em] text-secundario">
                <th className="px-6 py-3 font-medium">Sigla</th>
                <th className="px-6 py-3 font-medium">Nome</th>
                <th className="px-6 py-3 font-medium">Esfera</th>
                <th className="px-6 py-3 font-medium">Questões</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-borda border-t border-borda">
              {orgaos.map((o) => (
                <tr key={o.id}>
                  <td className="px-6 py-3 font-semibold">{o.sigla}</td>
                  <td className="px-6 py-3">{o.nome}</td>
                  <td className="px-6 py-3 text-secundario">
                    {ROTULO_ESFERA[o.esfera]}
                    {o.uf ? ` · ${o.uf}` : ""}
                  </td>
                  <td className="px-6 py-3 tabular-nums text-secundario">{o.questoes}</td>
                  <td className="px-4 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      <BotaoTexto onClick={() => setEditando(o)}>Editar</BotaoTexto>
                      <BotaoApagar acao={apagarOrgao} id={o.id} descricao={`o órgão ${o.sigla}`} />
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

function FormOrgao({ orgao, aoTerminar }: { orgao: Orgao | null; aoTerminar: () => void }) {
  const { estado, acao, pendente, versao } = useAcaoFormulario(salvarOrgao, () => orgao && aoTerminar());
  // A esfera decide se a UF fica ativa. A cada envio o formulário é recriado
  // (versao) com o que foi digitado, e a esfera volta a acompanhar esse valor.
  const esferaDoFormulario = valorDe(estado, "esfera", orgao?.esfera ?? "FEDERAL");
  const [esfera, setEsfera] = useState(esferaDoFormulario);
  // biome-ignore lint/correctness/useExhaustiveDependencies: sincroniza só quando o formulário é recriado
  useEffect(() => setEsfera(esferaDoFormulario), [versao]);

  return (
    <form key={versao} action={acao} className="flex flex-col gap-3 border-b border-borda p-5 sm:p-6">
      {orgao ? <input type="hidden" name="id" value={orgao.id} /> : null}
      <p className="text-sm font-semibold">{orgao ? `Editando ${orgao.sigla}` : "Novo órgão"}</p>
      <div className="grid gap-3 sm:grid-cols-[140px_1fr_160px_110px] sm:items-start">
        <Campo
          id="orgao-sigla"
          name="sigla"
          rotulo="Sigla"
          placeholder="Ex.: TJ"
          defaultValue={valorDe(estado, "sigla", orgao?.sigla)}
          erro={erroDe(estado, "sigla")}
        />
        <Campo
          id="orgao-nome"
          name="nome"
          rotulo="Nome"
          placeholder="Ex.: Tribunal de Justiça"
          defaultValue={valorDe(estado, "nome", orgao?.nome)}
          erro={erroDe(estado, "nome")}
        />
        <Seletor
          id="orgao-esfera"
          name="esfera"
          rotulo="Esfera"
          defaultValue={esferaDoFormulario}
          onChange={(e) => setEsfera(e.target.value)}
          erro={erroDe(estado, "esfera")}
        >
          {ESFERAS.map((e) => (
            <option key={e} value={e}>
              {ROTULO_ESFERA[e]}
            </option>
          ))}
        </Seletor>
        <Seletor
          id="orgao-uf"
          name="uf"
          rotulo="UF"
          defaultValue={valorDe(estado, "uf", orgao?.uf)}
          erro={erroDe(estado, "uf")}
          disabled={esfera === "FEDERAL"}
          // Federal não tem UF: o campo desativado nem vai no envio.
          key={esfera === "FEDERAL" ? "uf-off" : "uf-on"}
        >
          <option value="">{esfera === "FEDERAL" ? "Não se aplica" : "Escolha"}</option>
          {UFS.map((uf) => (
            <option key={uf} value={uf}>
              {uf}
            </option>
          ))}
        </Seletor>
      </div>
      <div className="flex gap-1">
        <Botao type="submit" disabled={pendente}>
          {pendente ? "Salvando…" : orgao ? "Salvar" : "Criar órgão"}
        </Botao>
        {orgao ? (
          <Botao type="button" variante="texto" onClick={aoTerminar}>
            Cancelar
          </Botao>
        ) : null}
      </div>
      <MensagemAcao estado={estado} />
    </form>
  );
}
