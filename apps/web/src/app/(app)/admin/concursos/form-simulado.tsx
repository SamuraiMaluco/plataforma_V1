"use client";

import { useRouter } from "next/navigation";
import { erroDe, MensagemAcao, useAcaoFormulario, valorDe } from "@/components/admin";
import { AreaTexto, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { salvarSimulado } from "./acoes";

type Simulado = { id: string; titulo: string; descricao: string; tempoMinutos: number | null };

/** Cria (sem `simulado`) ou edita os dados de um simulado. Ao criar, abre o montador. */
export function FormSimulado({ concursoId, simulado }: { concursoId: string; simulado?: Simulado }) {
  const router = useRouter();
  const pronto = usePronto();
  const { estado, acao, pendente, versao } = useAcaoFormulario(async (anterior, fd) => {
    const r = await salvarSimulado(anterior, fd);
    if (r.ok && !simulado && r.id) router.push(`/admin/concursos/${concursoId}/simulados/${r.id}`);
    return r;
  });
  const prefixo = simulado ? "simulado" : "novo-simulado";

  return (
    <form key={versao} action={acao} className="flex flex-col gap-4 p-5 sm:p-6">
      <input type="hidden" name="concursoId" value={concursoId} />
      {simulado ? <input type="hidden" name="id" value={simulado.id} /> : null}
      <MensagemAcao estado={estado} />
      <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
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
