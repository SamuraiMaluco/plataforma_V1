"use client";

import { CATEGORIAS_DESPESA } from "@app/validators";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { erroDe, MensagemAcao, useAcaoFormulario, valorDe } from "@/components/admin";
import { Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import type { Resultado } from "@/lib/acao";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { apagarDespesa, encerrarDespesa, salvarDespesa } from "./acoes";

/** Lançar despesa: avulsa (um mês) ou mensal (todo mês até encerrar). */
export function FormDespesa({ hoje }: { hoje: string }) {
  const router = useRouter();
  const pronto = usePronto();
  const { estado, acao, pendente, versao } = useAcaoFormulario(salvarDespesa, () => router.refresh());
  const [mensal, setMensal] = useState(valorDe(estado, "mensal") === "on");
  return (
    <form key={versao} action={acao} className="flex flex-col gap-4 p-5 sm:p-6">
      <MensagemAcao estado={estado} />
      <Campo
        id="despesa-descricao"
        name="descricao"
        rotulo="Descrição"
        placeholder="Ex.: Servidor no Railway"
        maxLength={120}
        defaultValue={valorDe(estado, "descricao")}
        erro={erroDe(estado, "descricao")}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
        <Campo
          id="despesa-valor"
          name="valor"
          rotulo="Valor (R$)"
          inputMode="decimal"
          placeholder="Ex.: 25,00"
          defaultValue={valorDe(estado, "valor")}
          erro={erroDe(estado, "valor")}
        />
        <Campo
          id="despesa-categoria"
          name="categoria"
          rotulo="Categoria"
          list="categorias-despesa"
          placeholder="Outros"
          maxLength={40}
          defaultValue={valorDe(estado, "categoria")}
          erro={erroDe(estado, "categoria")}
        />
        <datalist id="categorias-despesa">
          {CATEGORIAS_DESPESA.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
        <Campo
          id="despesa-data"
          name="data"
          type="date"
          rotulo={mensal ? "Começa em" : "Data"}
          defaultValue={valorDe(estado, "data", hoje)}
          erro={erroDe(estado, "data")}
        />
        {mensal ? (
          <Campo
            id="despesa-ate"
            name="ate"
            type="date"
            rotulo="Termina em (opcional)"
            defaultValue={valorDe(estado, "ate")}
            erro={erroDe(estado, "ate")}
            dica="Em branco: conta todo mês até você encerrar."
          />
        ) : null}
      </div>
      <label className="flex min-h-11 items-center gap-2.5 text-sm">
        <input
          type="checkbox"
          name="mensal"
          checked={mensal}
          onChange={(e) => setMensal(e.target.checked)}
          className="size-4 accent-foco"
        />
        Repete todo mês (assinatura, servidor, salário)
      </label>
      <div>
        <Botao type="submit" disabled={!pronto || pendente}>
          {pendente ? "Lançando…" : "Lançar despesa"}
        </Botao>
      </div>
    </form>
  );
}

/** Encerrar (mensal em andamento) e apagar. */
export function AcoesDespesa({
  id,
  descricao,
  podeEncerrar,
}: {
  id: string;
  descricao: string;
  podeEncerrar: boolean;
}) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  function rodar(acao: () => Promise<Resultado>) {
    setErro(null);
    iniciar(async () => {
      try {
        const r = await acao();
        if (!r.ok) setErro(r.mensagem ?? "Não foi possível.");
      } catch (falha) {
        setErro(mensagemDeErro(falha));
      }
    });
  }
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="flex gap-1">
        {podeEncerrar ? (
          <button
            type="button"
            disabled={pendente}
            onClick={() => {
              if (window.confirm(`Encerrar "${descricao}"? Ela deixa de contar a partir do mês que vem.`)) {
                rodar(() => encerrarDespesa(id));
              }
            }}
            className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-secundario hover:bg-superficie disabled:opacity-55"
          >
            Encerrar
          </button>
        ) : null}
        <button
          type="button"
          disabled={pendente}
          onClick={() => {
            if (window.confirm(`Apagar "${descricao}"? Ela some de todos os meses.`)) rodar(() => apagarDespesa(id));
          }}
          className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-erro hover:bg-erro-claro disabled:opacity-55"
        >
          Apagar
        </button>
      </span>
      {erro ? (
        <span role="alert" className="text-xs text-erro">
          {erro}
        </span>
      ) : null}
    </span>
  );
}
