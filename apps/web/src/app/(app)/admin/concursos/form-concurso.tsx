"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { erroDe, MensagemAcao, useAcaoFormulario, valorDe } from "@/components/admin";
import { AreaTexto, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { salvarConcurso } from "./acoes";

type Concurso = {
  id: string;
  nome: string;
  descricao: string;
  disciplinaIds: string[];
  /** Em reais, como o admin digita ("49,90"); vazio = fora do catálogo. */
  preco: string;
  acessoMeses: string;
};

/**
 * Cria (sem `concurso`: só o nome, o resto se preenche no editor) ou edita as
 * informações de um curso. Ao criar, abre o editor dele. Publicar é um botão
 * próprio do editor.
 */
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
  // Com muitas matérias cadastradas, a lista fica enorme: as marcadas vêm primeiro e há uma busca.
  // As escondidas pela busca continuam no formulário (só somem da vista), então não se perdem ao salvar.
  const [filtro, setFiltro] = useState("");
  const normalizar = (t: string) =>
    t
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const ordenadas = [...disciplinas].sort((a, b) => Number(marcadas.has(b.id)) - Number(marcadas.has(a.id)));
  const prefixo = concurso ? "concurso" : "novo-concurso";

  return (
    <form key={versao} action={acao} className="flex flex-col gap-4 p-5 sm:p-6">
      {concurso ? <input type="hidden" name="id" value={concurso.id} /> : null}
      <MensagemAcao estado={estado} />
      <Campo
        id={`${prefixo}-nome`}
        name="nome"
        rotulo="Nome do curso"
        placeholder="Ex.: Polícia Federal – Agente 2026"
        defaultValue={valorDe(estado, "nome", concurso?.nome)}
        erro={erroDe(estado, "nome")}
        dica={concurso ? undefined : "Só o nome por enquanto: em seguida você monta módulos, aulas, preço e o resto."}
      />
      {concurso ? (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
            <Campo
              id={`${prefixo}-preco`}
              name="preco"
              rotulo="Preço (R$)"
              inputMode="decimal"
              placeholder="Ex.: 97,00"
              defaultValue={valorDe(estado, "preco", concurso?.preco)}
              erro={erroDe(estado, "preco")}
              dica="Em branco: fora do catálogo (não está à venda). 0: grátis, libera na hora."
            />
            <Campo
              id={`${prefixo}-acesso`}
              name="acessoMeses"
              rotulo="Meses de acesso"
              inputMode="numeric"
              placeholder="Vitalício"
              defaultValue={valorDe(estado, "acessoMeses", concurso?.acessoMeses)}
              erro={erroDe(estado, "acessoMeses")}
              dica="Em branco: vitalício. Ex.: 12 = um ano a partir da liberação."
            />
          </div>
          <AreaTexto
            id={`${prefixo}-descricao`}
            name="descricao"
            rotulo="Descrição (opcional)"
            dica="Aparece no catálogo: o que o curso cobre, para quem é, cargo, banca prevista."
            rows={3}
            defaultValue={valorDe(estado, "descricao", concurso?.descricao)}
            erro={erroDe(estado, "descricao")}
          />
          <fieldset aria-describedby={erroDisciplinas ? `${prefixo}-disciplinas-erro` : undefined}>
            <legend className="text-sm font-medium">Matérias do curso</legend>
            <p className="text-[13px] text-secundario">
              Liberam as questões destas matérias para quem compra e filtram o banco ao montar simulados. As matérias
              das aulas entram aqui sozinhas.
            </p>
            {disciplinas.length > 12 ? (
              <input
                type="search"
                value={filtro}
                onChange={(e) => setFiltro(e.target.value)}
                placeholder="Buscar matéria"
                aria-label="Buscar matéria"
                className="mt-2 min-h-10 w-full max-w-sm rounded-lg border border-borda-forte bg-cartao px-3 text-sm"
              />
            ) : null}
            {disciplinas.length === 0 ? (
              <p className="mt-1.5 text-sm text-secundario">Cadastre as disciplinas primeiro.</p>
            ) : (
              <div
                className={`mt-1.5 grid max-h-80 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2 lg:grid-cols-3 ${
                  erroDisciplinas ? "border-erro" : "border-borda-forte"
                }`}
              >
                {ordenadas.map((d) => (
                  <label
                    key={d.id}
                    className={`min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm hover:bg-superficie ${
                      filtro && !normalizar(d.nome).includes(normalizar(filtro)) ? "hidden" : "flex"
                    }`}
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
        </>
      ) : null}
      <div>
        <Botao type="submit" disabled={!pronto || pendente}>
          {pendente ? "Salvando…" : concurso ? "Salvar informações" : "Criar curso e abrir o editor"}
        </Botao>
      </div>
    </form>
  );
}
