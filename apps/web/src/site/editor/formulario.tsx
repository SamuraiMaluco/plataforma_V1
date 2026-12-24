"use client";

import type { Campo, Campos } from "@app/validators";
import { urlVideoIncorporavel } from "@app/validators";
import { useState } from "react";
import type { MidiaPublica } from "@/lib/site";
import type { OpcoesReferencia } from "@/lib/site-admin";
import { Biblioteca, Miniatura } from "./biblioteca";
import { Dialogo } from "./dialogo";
import { EditorRico } from "./editor-rico";

// Formulário gerado a partir da descrição dos campos (validators/site/campos.ts):
// o mesmo lugar que define a validação define a tela. Um tipo de seção novo
// ganha formulário sem código de tela.

export type ContextoFormulario = {
  opcoes: OpcoesReferencia;
  midias: Record<string, MidiaPublica>;
  lembrarMidia: (m: MidiaPublica) => void;
};

type Valor = Record<string, unknown>;

const entrada = (erro?: string) =>
  `min-h-11 w-full min-w-0 rounded-xl border-[1.5px] bg-white px-3 text-[15px] font-normal outline-none focus:border-foco focus:ring-3 focus:ring-foco/15 ${
    erro ? "border-erro" : "border-borda-forte"
  }`;

/** Atalhos de destino comuns para os campos de link. */
const DESTINOS = ["/catalogo", "/cadastro", "/entrar", "#cursos", "#como-estudar", "/termos", "/privacidade"];

export function FormCampos({
  campos,
  valor,
  aoMudar,
  erros,
  prefixo = "",
  idBase,
  ctx,
  visivel,
}: {
  campos: Campos;
  valor: Valor;
  aoMudar: (novo: Valor) => void;
  /** Erros por caminho ("botoes.0.href"). */
  erros: Record<string, string>;
  prefixo?: string;
  idBase: string;
  ctx: ContextoFormulario;
  /** Esconde campos que não se aplicam à escolha atual (ex.: imagem lateral fora do formato com mídia). */
  visivel?: (chave: string, valor: Valor) => boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {Object.entries(campos).map(([chave, campo]) => {
        if (visivel && !visivel(chave, valor)) return null;
        const caminho = `${prefixo}${chave}`;
        return (
          <CampoForm
            key={chave}
            campo={campo}
            valor={valor[chave]}
            aoMudar={(v) => aoMudar({ ...valor, [chave]: v })}
            erros={erros}
            caminho={caminho}
            id={`${idBase}-${caminho.replace(/\./g, "-")}`}
            ctx={ctx}
          />
        );
      })}
    </div>
  );
}

function Rotulo({ id, campo, erro }: { id: string; campo: Campo; erro?: string }) {
  return (
    <>
      <label htmlFor={id} className="text-sm font-semibold">
        {campo.rotulo}
        {"obrigatorio" in campo && campo.obrigatorio ? <span className="text-erro"> *</span> : null}
      </label>
      {erro ? (
        <p id={`${id}-erro`} className="order-last text-sm text-erro">
          {erro}
        </p>
      ) : campo.ajuda ? (
        <p id={`${id}-ajuda`} className="order-last text-[13px] text-secundario">
          {campo.ajuda}
        </p>
      ) : null}
    </>
  );
}

function CampoForm({
  campo,
  valor,
  aoMudar,
  erros,
  caminho,
  id,
  ctx,
}: {
  campo: Campo;
  valor: unknown;
  aoMudar: (v: unknown) => void;
  erros: Record<string, string>;
  caminho: string;
  id: string;
  ctx: ContextoFormulario;
}) {
  const erro = erros[caminho];
  const aria = {
    "aria-invalid": erro ? true : undefined,
    "aria-describedby": erro ? `${id}-erro` : campo.ajuda ? `${id}-ajuda` : undefined,
  };
  const caixa = "flex min-w-0 flex-col gap-1.5";
  switch (campo.tipo) {
    case "texto": {
      const v = typeof valor === "string" ? valor : "";
      return (
        <div className={caixa}>
          <Rotulo id={id} campo={campo} erro={erro} />
          {campo.multilinha ? (
            <textarea
              id={id}
              value={v}
              maxLength={campo.max}
              rows={3}
              onChange={(e) => aoMudar(e.target.value)}
              className={`${entrada(erro)} py-2 leading-relaxed`}
              {...aria}
            />
          ) : (
            <input
              id={id}
              value={v}
              maxLength={campo.max}
              onChange={(e) => aoMudar(e.target.value)}
              className={entrada(erro)}
              {...aria}
            />
          )}
          {campo.max >= 100 && v.length > campo.max * 0.8 ? (
            <span className="text-right text-[12px] text-secundario tabular-nums">
              {v.length}/{campo.max}
            </span>
          ) : null}
        </div>
      );
    }
    case "rico":
      return (
        <EditorRico
          id={id}
          rotulo={campo.rotulo}
          valor={valor}
          max={campo.maxCaracteres}
          erro={erro}
          onChange={aoMudar}
        />
      );
    case "link": {
      const v = typeof valor === "string" ? valor : "";
      return (
        <div className={caixa}>
          <Rotulo
            id={id}
            campo={{
              ...campo,
              ajuda: campo.ajuda ?? "Caminho do site (/catalogo), âncora (#cursos), https://, mailto: ou tel:.",
            }}
            erro={erro}
          />
          <input
            id={id}
            value={v}
            list="destinos-site"
            inputMode="url"
            onChange={(e) => aoMudar(e.target.value.trim())}
            className={entrada(erro)}
            {...aria}
          />
          <datalist id="destinos-site">
            {DESTINOS.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>
      );
    }
    case "videoUrl": {
      const v = typeof valor === "string" ? valor : "";
      const ok = v ? urlVideoIncorporavel(v) : null;
      return (
        <div className={caixa}>
          <Rotulo id={id} campo={campo} erro={erro} />
          <input
            id={id}
            value={v}
            inputMode="url"
            placeholder="https://www.youtube.com/watch?v=…"
            onChange={(e) => aoMudar(e.target.value.trim())}
            className={entrada(erro)}
            {...aria}
          />
          {v && !erro ? (
            <span className={`text-[13px] ${ok ? "text-acerto" : "text-erro"}`}>
              {ok
                ? `Vídeo do ${ok.provedor === "youtube" ? "YouTube" : "Vimeo"} reconhecido.`
                : "Use um link do YouTube ou do Vimeo."}
            </span>
          ) : null}
        </div>
      );
    }
    case "midia":
      return (
        <CampoMidia
          campo={campo}
          valor={typeof valor === "string" ? valor : null}
          aoMudar={aoMudar}
          erro={erro}
          id={id}
          ctx={ctx}
        />
      );
    case "escolha": {
      const v = typeof valor === "string" ? valor : String(campo.padrao);
      if (campo.opcoes.length <= 3 && campo.opcoes.every((o) => o.rotulo.length <= 14)) {
        return (
          <fieldset className={caixa}>
            <legend className="mb-1.5 text-sm font-semibold">{campo.rotulo}</legend>
            <div className="flex flex-wrap gap-1 rounded-xl bg-trilho p-1">
              {campo.opcoes.map((o) => (
                <label
                  key={o.valor}
                  className={`flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 text-center text-[14px] font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-foco ${
                    v === o.valor ? "bg-white text-tinta shadow-sm" : "text-apoio"
                  }`}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={id}
                    value={o.valor}
                    checked={v === o.valor}
                    onChange={() => aoMudar(o.valor)}
                  />
                  {o.rotulo}
                </label>
              ))}
            </div>
            {erro ? <p className="text-sm text-erro">{erro}</p> : null}
          </fieldset>
        );
      }
      return (
        <div className={caixa}>
          <Rotulo id={id} campo={campo} erro={erro} />
          <select id={id} value={v} onChange={(e) => aoMudar(e.target.value)} className={entrada(erro)} {...aria}>
            {campo.opcoes.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.rotulo}
              </option>
            ))}
          </select>
        </div>
      );
    }
    case "liga":
      return (
        <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
          <input
            id={id}
            type="checkbox"
            checked={valor === true}
            onChange={(e) => aoMudar(e.target.checked)}
            className="size-5 shrink-0 accent-foco"
          />
          <span className="min-w-0">{campo.rotulo}</span>
        </label>
      );
    case "numero": {
      const v = typeof valor === "number" ? String(valor) : "";
      return (
        <div className={caixa}>
          <Rotulo id={id} campo={campo} erro={erro} />
          <input
            id={id}
            type="number"
            inputMode="decimal"
            min={campo.min}
            max={campo.max}
            step={campo.passo}
            value={v}
            onChange={(e) => aoMudar(e.target.value === "" ? null : Number(e.target.value))}
            className={`${entrada(erro)} max-w-48`}
            {...aria}
          />
        </div>
      );
    }
    case "data":
      return (
        <div className={caixa}>
          <Rotulo id={id} campo={campo} erro={erro} />
          <div className="flex flex-wrap gap-2">
            <input
              id={id}
              type="datetime-local"
              value={typeof valor === "string" ? valor : ""}
              onChange={(e) => aoMudar(e.target.value)}
              className={`${entrada(erro)} max-w-64`}
              {...aria}
            />
            {valor ? (
              <button
                type="button"
                onClick={() => aoMudar("")}
                className="min-h-11 rounded-full px-3 text-sm font-semibold text-foco hover:bg-foco-claro"
              >
                Limpar
              </button>
            ) : null}
          </div>
        </div>
      );
    case "referencias":
      return (
        <CampoReferencias
          campo={campo}
          valor={Array.isArray(valor) ? (valor as string[]) : []}
          aoMudar={aoMudar}
          erro={erro}
          id={id}
          ctx={ctx}
        />
      );
    case "lista":
      return (
        <CampoLista
          campo={campo}
          valor={Array.isArray(valor) ? (valor as Valor[]) : []}
          aoMudar={aoMudar}
          erros={erros}
          caminho={caminho}
          id={id}
          ctx={ctx}
        />
      );
    default:
      return null;
  }
}

function CampoMidia({
  campo,
  valor,
  aoMudar,
  erro,
  id,
  ctx,
}: {
  campo: Extract<Campo, { tipo: "midia" }>;
  valor: string | null;
  aoMudar: (v: unknown) => void;
  erro?: string;
  id: string;
  ctx: ContextoFormulario;
}) {
  const [aberto, setAberto] = useState(false);
  const m = valor ? ctx.midias[valor] : undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-semibold" id={id}>
        {campo.rotulo}
      </span>
      <div
        className={`flex items-center gap-3 rounded-xl border-[1.5px] bg-white p-2 ${erro ? "border-erro" : "border-borda-forte"}`}
      >
        {m ? (
          <span className="w-20 shrink-0 overflow-hidden rounded-lg">
            <Miniatura m={m} className="aspect-square" />
          </span>
        ) : (
          <span className="flex size-20 shrink-0 items-center justify-center rounded-lg bg-trilho text-[12px] text-secundario">
            {valor ? "Apagada" : "Nenhuma"}
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setAberto(true)}
            aria-describedby={id}
            className="min-h-10 rounded-full px-3 text-sm font-semibold text-foco hover:bg-foco-claro"
          >
            {valor ? "Trocar" : "Escolher"}
          </button>
          {valor ? (
            <button
              type="button"
              onClick={() => aoMudar(null)}
              className="min-h-10 rounded-full px-3 text-sm font-semibold text-apoio hover:bg-hover"
            >
              Tirar
            </button>
          ) : null}
        </div>
      </div>
      {m && m.tipo === "IMAGEM" && !m.alt ? (
        <p className="text-[13px] text-rascunho">Esta imagem está sem texto alternativo (preencha na biblioteca).</p>
      ) : null}
      {erro ? (
        <p className="text-sm text-erro">{erro}</p>
      ) : campo.ajuda ? (
        <p className="text-[13px] text-secundario">{campo.ajuda}</p>
      ) : null}
      <Dialogo
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo={campo.aceita === "video" ? "Escolher vídeo" : "Escolher imagem"}
        largo
      >
        <Biblioteca
          aceita={campo.aceita}
          aoEscolher={(escolhida) => {
            ctx.lembrarMidia(escolhida);
            aoMudar(escolhida.id);
            setAberto(false);
          }}
        />
      </Dialogo>
    </div>
  );
}

function CampoReferencias({
  campo,
  valor,
  aoMudar,
  erro,
  id,
  ctx,
}: {
  campo: Extract<Campo, { tipo: "referencias" }>;
  valor: string[];
  aoMudar: (v: unknown) => void;
  erro?: string;
  id: string;
  ctx: ContextoFormulario;
}) {
  const opcoes = ctx.opcoes[campo.fonte];
  const porId = new Map(opcoes.map((o) => [o.id, o]));
  const restantes = opcoes.filter((o) => !valor.includes(o.id));
  const mover = (i: number, d: -1 | 1) => {
    const n = [...valor];
    const [x] = n.splice(i, 1);
    n.splice(i + d, 0, x as string);
    aoMudar(n);
  };
  const unico = campo.max === 1;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Rotulo id={id} campo={campo} erro={erro} />
      {valor.length ? (
        <ol className="flex flex-col gap-1">
          {valor.map((v, i) => {
            const o = porId.get(v);
            return (
              <li key={v} className="flex min-h-11 items-center gap-1 rounded-xl bg-superficie px-3 text-[15px]">
                <span className="min-w-0 flex-1 truncate">
                  {o ? o.rotulo : <span className="text-erro">Não existe mais</span>}
                  {o?.detalhe ? <span className="text-secundario"> ({o.detalhe})</span> : null}
                </span>
                {!unico ? (
                  <>
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={() => mover(i, -1)}
                      aria-label={`Subir ${o?.rotulo ?? "item"}`}
                      className="size-9 rounded-lg hover:bg-hover disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={i === valor.length - 1}
                      onClick={() => mover(i, 1)}
                      aria-label={`Descer ${o?.rotulo ?? "item"}`}
                      className="size-9 rounded-lg hover:bg-hover disabled:opacity-30"
                    >
                      ↓
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => aoMudar(valor.filter((x) => x !== v))}
                  aria-label={`Tirar ${o?.rotulo ?? "item"}`}
                  className="size-9 rounded-lg text-erro hover:bg-erro-claro"
                >
                  ×
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}
      {valor.length < campo.max ? (
        restantes.length ? (
          <select
            id={id}
            value=""
            onChange={(e) => e.target.value && aoMudar(unico ? [e.target.value] : [...valor, e.target.value])}
            className={entrada(erro)}
          >
            <option value="">{valor.length ? "Adicionar outro…" : "Escolher…"}</option>
            {restantes.map((o) => (
              <option key={o.id} value={o.id}>
                {o.rotulo}
                {o.detalhe ? ` (${o.detalhe})` : ""}
              </option>
            ))}
          </select>
        ) : (
          <p className="text-[13px] text-secundario">
            {opcoes.length ? "Todos já foram escolhidos." : "Nada cadastrado ainda para escolher."}
          </p>
        )
      ) : null}
    </div>
  );
}

function CampoLista({
  campo,
  valor,
  aoMudar,
  erros,
  caminho,
  id,
  ctx,
}: {
  campo: Extract<Campo, { tipo: "lista" }>;
  valor: Valor[];
  aoMudar: (v: unknown) => void;
  erros: Record<string, string>;
  caminho: string;
  id: string;
  ctx: ContextoFormulario;
}) {
  const [aberto, setAberto] = useState<number | null>(valor.length === 1 ? 0 : null);
  const novoItem = (): Valor =>
    Object.fromEntries(Object.entries(campo.campos).map(([k, c]) => [k, structuredClone(c.padrao)]));
  const mover = (i: number, d: -1 | 1) => {
    const n = [...valor];
    const [x] = n.splice(i, 1);
    n.splice(i + d, 0, x as Valor);
    aoMudar(n);
    setAberto(i + d);
  };
  const resumo = (item: Valor, i: number) => {
    const texto = Object.values(item).find((v) => typeof v === "string" && v.trim() && !/^[0-9a-f-]{36}$/.test(v));
    return (texto as string | undefined) ?? `${campo.rotuloItem} ${i + 1}`;
  };
  const temErro = (i: number) => Object.keys(erros).some((k) => k.startsWith(`${caminho}.${i}.`));
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1.5 text-sm font-semibold">
        {campo.rotulo}{" "}
        <span className="font-normal text-secundario">
          ({valor.length} de no máximo {campo.max})
        </span>
      </legend>
      {erros[caminho] ? <p className="text-sm text-erro">{erros[caminho]}</p> : null}
      <ol className="flex flex-col gap-2">
        {valor.map((item, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: itens sem id; a posição é a identidade.
          <li key={i} className={`rounded-xl border-[1.5px] bg-white ${temErro(i) ? "border-erro" : "border-borda"}`}>
            <div className="flex items-center gap-1 p-1 pl-3">
              <button
                type="button"
                onClick={() => setAberto(aberto === i ? null : i)}
                aria-expanded={aberto === i}
                className="min-h-10 min-w-0 flex-1 truncate text-left text-[15px] font-semibold"
              >
                <span aria-hidden="true" className="mr-2 inline-block w-3 text-secundario">
                  {aberto === i ? "▾" : "▸"}
                </span>
                {resumo(item, i)}
                {temErro(i) ? <span className="ml-2 text-[13px] font-normal text-erro">com erro</span> : null}
              </button>
              <button
                type="button"
                disabled={i === 0}
                onClick={() => mover(i, -1)}
                aria-label={`Subir ${campo.rotuloItem} ${i + 1}`}
                className="size-9 rounded-lg hover:bg-hover disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                disabled={i === valor.length - 1}
                onClick={() => mover(i, 1)}
                aria-label={`Descer ${campo.rotuloItem} ${i + 1}`}
                className="size-9 rounded-lg hover:bg-hover disabled:opacity-30"
              >
                ↓
              </button>
              <button
                type="button"
                disabled={valor.length <= campo.min}
                onClick={() => {
                  aoMudar(valor.filter((_, j) => j !== i));
                  setAberto(null);
                }}
                aria-label={`Remover ${campo.rotuloItem} ${i + 1}`}
                className="size-9 rounded-lg text-erro hover:bg-erro-claro disabled:opacity-30"
              >
                ×
              </button>
            </div>
            {aberto === i ? (
              <div className="border-t border-borda p-3">
                <FormCampos
                  campos={campo.campos}
                  valor={item}
                  aoMudar={(novo) => aoMudar(valor.map((x, j) => (j === i ? novo : x)))}
                  erros={erros}
                  prefixo={`${caminho}.${i}.`}
                  idBase={id}
                  ctx={ctx}
                />
              </div>
            ) : null}
          </li>
        ))}
      </ol>
      {valor.length < campo.max ? (
        <button
          type="button"
          onClick={() => {
            aoMudar([...valor, novoItem()]);
            setAberto(valor.length);
          }}
          className="min-h-11 self-start rounded-full border-[1.5px] border-dashed border-borda-forte px-4 text-sm font-semibold text-foco hover:border-foco"
        >
          + Adicionar {campo.rotuloItem.toLowerCase()}
        </button>
      ) : null}
    </fieldset>
  );
}
