"use client";

import { MAX_BYTES_IMPORTACAO, MAX_QUESTOES_IMPORTACAO } from "@app/validators";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Aviso, Botao, Cartao, Selo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { processarImportacao, type RespostaImportacao } from "./acoes";

type Opcoes = {
  status: "RASCUNHO" | "PUBLICADA";
  criarFaltantes: boolean;
  duplicadas: "pular" | "atualizar";
  simuladoId: string;
};

const ROTULO_RESULTADO = { nova: "Nova", atualizada: "Atualizada", pulada: "Já existe", erro: "Erro" } as const;
const TOM_RESULTADO = { nova: "acerto", atualizada: "foco", pulada: "neutro", erro: "erro" } as const;

export function Importador({ simulados }: { simulados: { id: string; rotulo: string }[] }) {
  const pronto = usePronto();
  const [texto, setTexto] = useState("");
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [opcoes, setOpcoes] = useState<Opcoes>({
    status: "RASCUNHO",
    criarFaltantes: true,
    duplicadas: "pular",
    simuladoId: "",
  });
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Extract<RespostaImportacao, { ok: true }> | null>(null);
  const [pendente, iniciar] = useTransition();

  // Mudou arquivo ou opção: a prévia anterior não vale mais.
  function mudarOpcoes(parcial: Partial<Opcoes>) {
    setOpcoes((o) => ({ ...o, ...parcial }));
    setResultado(null);
  }

  async function lerArquivo(arquivo: File | undefined) {
    setErro(null);
    setResultado(null);
    if (!arquivo) return;
    if (arquivo.size > MAX_BYTES_IMPORTACAO) {
      setErro("Arquivo maior que 5 MB. Divida em partes.");
      return;
    }
    setNomeArquivo(arquivo.name);
    setTexto(await arquivo.text());
  }

  function enviar(gravar: boolean) {
    setErro(null);
    // Erro de sintaxe aparece na hora, sem ir ao servidor.
    try {
      JSON.parse(texto.replace(/^﻿/, ""));
    } catch (e) {
      setErro(`O conteúdo não é um JSON válido: ${e instanceof Error ? e.message : ""}`);
      return;
    }
    iniciar(async () => {
      try {
        const r = await processarImportacao(texto, { ...opcoes, simuladoId: opcoes.simuladoId || undefined }, gravar);
        if (!r.ok) {
          setErro(r.mensagem);
          setResultado(null);
          return;
        }
        setResultado(r);
      } catch {
        setErro("Sem conexão com o servidor (ou arquivo grande demais para enviar). Tente de novo.");
      }
    });
  }

  const rel = resultado?.relatorio;
  const errosValidacao = resultado?.errosArquivo ?? [];
  const totalErros = (rel?.comErro ?? 0) + errosValidacao.length;
  const aGravar = rel ? rel.novas + rel.atualizadas : 0;
  const criados = rel
    ? [
        ["disciplinas", rel.criados.disciplinas],
        ["assuntos", rel.criados.assuntos],
        ["bancas", rel.criados.bancas],
        ["órgãos", rel.criados.orgaos],
      ].filter(([, lista]) => (lista as string[]).length > 0)
    : [];

  return (
    <div className="flex flex-col gap-6">
      <Cartao className="flex flex-col gap-5 p-5 sm:p-6">
        <div>
          <label htmlFor="arquivo-json" className="text-sm font-medium">
            Arquivo .json
          </label>
          <input
            id="arquivo-json"
            type="file"
            accept=".json,application/json"
            onChange={(e) => lerArquivo(e.target.files?.[0])}
            className="mt-1.5 block w-full text-sm file:mr-3 file:min-h-10 file:rounded-lg file:border file:border-borda-forte file:bg-cartao file:px-4 file:font-semibold hover:file:bg-[#eef2f7]"
          />
          <p className="mt-1.5 text-[13px] text-secundario">
            Até {MAX_QUESTOES_IMPORTACAO} questões e 5 MB por arquivo.
            {nomeArquivo ? ` Carregado: ${nomeArquivo}.` : ""}
          </p>
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-medium text-foco">Ou colar o JSON aqui</summary>
          <label htmlFor="json-colado" className="sr-only">
            JSON das questões
          </label>
          <textarea
            id="json-colado"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setNomeArquivo(null);
              setResultado(null);
            }}
            rows={10}
            spellCheck={false}
            className="mt-2 w-full rounded-lg border border-borda-forte bg-cartao px-3 py-2 font-mono text-[13px]"
          />
        </details>

        <fieldset className="grid gap-4 border-t border-borda pt-5 sm:grid-cols-2">
          <legend className="sr-only">Opções</legend>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Como entram</span>
            {(
              [
                ["RASCUNHO", "Como rascunho (revisar antes de publicar)"],
                ["PUBLICADA", "Publicadas (as sem comentário ou assunto entram como rascunho)"],
              ] as const
            ).map(([valor, rotulo]) => (
              <label key={valor} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="status"
                  checked={opcoes.status === valor}
                  onChange={() => mudarOpcoes({ status: valor })}
                  className="mt-1 accent-foco"
                />
                {rotulo}
              </label>
            ))}
          </div>
          <div className="flex flex-col gap-3">
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={opcoes.criarFaltantes}
                onChange={(e) => mudarOpcoes({ criarFaltantes: e.target.checked })}
                className="mt-1 accent-foco"
              />
              Criar disciplinas, assuntos, bancas e órgãos que ainda não existem
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Questão que já existe no banco</span>
              <select
                value={opcoes.duplicadas}
                onChange={(e) => mudarOpcoes({ duplicadas: e.target.value as Opcoes["duplicadas"] })}
                className="min-h-10 rounded-lg border border-borda-forte bg-cartao px-2"
              >
                <option value="pular">Pular (não mexe)</option>
                <option value="atualizar">Atualizar com o texto do arquivo</option>
              </select>
            </label>
            {simulados.length > 0 ? (
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Colocar as publicadas num simulado (opcional)</span>
                <select
                  value={opcoes.simuladoId}
                  onChange={(e) => mudarOpcoes({ simuladoId: e.target.value })}
                  className="min-h-10 rounded-lg border border-borda-forte bg-cartao px-2"
                >
                  <option value="">Nenhum</option>
                  {simulados.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.rotulo}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        </fieldset>

        {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}

        <div className="flex flex-wrap items-center gap-3">
          <Botao
            type="button"
            variante="secundario"
            onClick={() => enviar(false)}
            disabled={!pronto || pendente || !texto}
          >
            {pendente && !resultado ? "Verificando…" : "Verificar arquivo"}
          </Botao>
          {resultado && !resultado.gravado && aGravar > 0 ? (
            <Botao type="button" onClick={() => enviar(true)} disabled={pendente}>
              {pendente ? "Importando…" : `Importar ${aGravar} ${aGravar === 1 ? "questão" : "questões"}`}
            </Botao>
          ) : null}
        </div>
      </Cartao>

      {resultado && rel ? (
        <Cartao>
          <div className="border-b border-borda px-5 pt-5 pb-4 sm:px-6">
            <h2 className="text-[17px] font-semibold">
              {resultado.gravado ? "Importação concluída" : "Prévia: nada foi gravado ainda"}
            </h2>
            {resultado.gravado ? (
              <p role="status" className="mt-1 text-sm text-acerto">
                {rel.novas} novas, {rel.atualizadas} atualizadas.{" "}
                {rel.itens.some((i) => i.status === "RASCUNHO" && i.resultado === "nova") ? (
                  <Link href="/admin/pendentes" className="font-medium text-foco">
                    Revisar e publicar as pendentes
                  </Link>
                ) : (
                  <Link href="/admin/questoes" className="font-medium text-foco">
                    Ver no banco de questões
                  </Link>
                )}
              </p>
            ) : null}
          </div>
          <dl className="grid grid-cols-2 gap-4 px-5 py-4 sm:grid-cols-5 sm:px-6">
            {[
              ["No arquivo", resultado.total],
              ["Novas", rel.novas],
              ["Atualizadas", rel.atualizadas],
              ["Já existiam", rel.puladas],
              ["Com erro", totalErros],
            ].map(([rotulo, valor]) => (
              <div key={rotulo}>
                <dt className="text-[13px] text-secundario">{rotulo}</dt>
                <dd className="text-2xl font-semibold tabular-nums">{valor}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-2 px-5 pb-4 text-sm sm:px-6">
            {rel.comoRascunho > 0 ? (
              <p>{rel.comoRascunho} vão como rascunho por falta de comentário ou assunto.</p>
            ) : null}
            {opcoes.simuladoId ? <p>{rel.noSimulado} entram no simulado escolhido.</p> : null}
            {criados.length > 0 ? (
              <p>
                {resultado.gravado ? "Criados" : "Serão criados"}:{" "}
                {criados.map(([nome, lista]) => `${(lista as string[]).length} ${nome}`).join(", ")}
                <span className="text-secundario">
                  {" "}
                  (
                  {criados
                    .flatMap(([, lista]) => lista as string[])
                    .slice(0, 12)
                    .join("; ")}
                  {criados.flatMap(([, l]) => l as string[]).length > 12 ? "…" : ""})
                </span>
              </p>
            ) : null}
          </div>
          {totalErros > 0 ? (
            <div className="border-t border-borda px-5 py-4 sm:px-6">
              <h3 className="text-sm font-semibold text-erro">Questões com erro (ficam de fora)</h3>
              <ul className="mt-2 flex max-h-72 flex-col gap-1 overflow-y-auto text-sm">
                {[
                  ...errosValidacao.map((e) => ({ indice: e.indice, mensagem: e.mensagens.join(" ") })),
                  ...rel.itens
                    .filter((i) => i.resultado === "erro")
                    .map((i) => ({ indice: i.indice, mensagem: i.mensagem })),
                ]
                  .sort((a, b) => a.indice - b.indice)
                  .map((e) => (
                    <li key={e.indice}>
                      <strong className="font-semibold">Questão {e.indice + 1}:</strong> {e.mensagem}
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
          <div className="overflow-x-auto border-t border-borda">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-[0.05em] text-secundario">
                  <th className="px-6 py-3 font-medium">#</th>
                  <th className="px-4 py-3 font-medium">Resultado</th>
                  <th className="px-4 py-3 font-medium">Código</th>
                  <th className="px-6 py-3 font-medium">Observação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borda border-t border-borda">
                {rel.itens.slice(0, 100).map((i) => (
                  <tr key={`${i.indice}-${i.codigo}`}>
                    <td className="px-6 py-2.5 tabular-nums">{i.indice + 1}</td>
                    <td className="px-4 py-2.5">
                      <Selo tom={TOM_RESULTADO[i.resultado]}>{ROTULO_RESULTADO[i.resultado]}</Selo>
                    </td>
                    <td className="max-w-48 truncate px-4 py-2.5 font-mono text-[12px] text-secundario">{i.codigo}</td>
                    <td className="px-6 py-2.5 text-secundario">
                      {i.mensagem ?? (i.status === "PUBLICADA" ? "Publicada" : "Rascunho")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rel.itens.length > 100 ? (
              <p className="px-6 py-3 text-[13px] text-secundario">Mostrando 100 de {rel.itens.length}.</p>
            ) : null}
          </div>
        </Cartao>
      ) : null}
    </div>
  );
}

/** Botão que copia um texto (o prompt de conversão) para a área de transferência. */
export function BotaoCopiar({ texto, rotulo = "Copiar" }: { texto: string; rotulo?: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
          window.setTimeout(() => setCopiado(false), 2000);
        } catch {
          setCopiado(false);
        }
      }}
      className="min-h-9 rounded-lg border border-borda-forte px-3 text-sm font-semibold hover:bg-[#eef2f7]"
    >
      {copiado ? "Copiado" : rotulo}
    </button>
  );
}
