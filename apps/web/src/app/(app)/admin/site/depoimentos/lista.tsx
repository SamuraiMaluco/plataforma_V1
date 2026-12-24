"use client";

import type { Campos } from "@app/validators";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { z } from "zod";
import { Aviso } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import type { MidiaPublica } from "@/lib/site";
import type { OpcoesReferencia } from "@/lib/site-admin";
import { Dialogo } from "@/site/editor/dialogo";
import { type ContextoFormulario, FormCampos } from "@/site/editor/formulario";
import { apagarDepoimento, salvarDepoimento } from "../acoes-cadastros";

type Depoimento = {
  id: string;
  nome: string;
  fotoMidiaId: string | null;
  texto: string;
  concurso: string;
  resultado: string;
  videoUrl: string;
  ordem: number;
  publicado: boolean;
  autorizacaoEm: string;
  autorizacaoComo: string;
};

const q = z.any();
const t = (rotulo: string, max: number, o: { obrigatorio?: boolean; multilinha?: boolean; ajuda?: string } = {}) => ({
  tipo: "texto" as const,
  rotulo,
  max,
  obrigatorio: !!o.obrigatorio,
  multilinha: !!o.multilinha,
  ajuda: o.ajuda,
  padrao: "",
  schema: q,
});

const CAMPOS: Campos = {
  nome: t("Nome do aluno (como autorizou aparecer)", 80, { obrigatorio: true }),
  texto: t("Depoimento", 600, { obrigatorio: true, multilinha: true }),
  resultado: t("Resultado", 120, { ajuda: "Ex.: Aprovado em 3º lugar" }),
  concurso: t("Concurso", 120, { ajuda: "Ex.: TRF 2ª Região, 2025" }),
  fotoMidiaId: { tipo: "midia", rotulo: "Foto (opcional)", aceita: "imagem", padrao: null, schema: q },
  videoUrl: { tipo: "videoUrl", rotulo: "Vídeo do depoimento (YouTube ou Vimeo, opcional)", padrao: "", schema: q },
  ordem: { tipo: "numero", rotulo: "Ordem (menor aparece antes)", min: 0, max: 999, passo: 1, padrao: 0, schema: q },
  autorizacaoComo: t("Como foi a autorização", 200, { ajuda: "Ex.: termo assinado por e-mail em 10/03/2026" }),
  publicado: { tipo: "liga", rotulo: "Publicado (aparece nas seções de depoimentos)", padrao: false, schema: q },
};

const VAZIO: Omit<Depoimento, "id"> = {
  nome: "",
  fotoMidiaId: null,
  texto: "",
  concurso: "",
  resultado: "",
  videoUrl: "",
  ordem: 0,
  publicado: false,
  autorizacaoEm: "",
  autorizacaoComo: "",
};

export function ListaDepoimentos({
  depoimentos,
  opcoes,
  midiasIniciais,
}: {
  depoimentos: Depoimento[];
  opcoes: OpcoesReferencia;
  midiasIniciais: Record<string, MidiaPublica>;
}) {
  const router = useRouter();
  const [editando, setEditando] = useState<{ id: string | null; dados: Omit<Depoimento, "id"> } | null>(null);
  const [apagar, setApagar] = useState<Depoimento | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  const [midias, setMidias] = useState(midiasIniciais);
  const [pendente, iniciar] = useTransition();
  const ctx: ContextoFormulario = useMemo(
    () => ({ opcoes, midias, lembrarMidia: (m) => setMidias((x) => ({ ...x, [m.id]: m })) }),
    [opcoes, midias],
  );
  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={() => {
          setErros({});
          setEditando({ id: null, dados: { ...VAZIO } });
        }}
        className="min-h-11 self-start rounded-full bg-foco px-5 font-semibold text-white"
      >
        + Novo depoimento
      </button>
      {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}
      {depoimentos.length === 0 ? (
        <p className="rounded-2xl bg-cartao p-5 text-secundario">Nenhum depoimento cadastrado.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-borda rounded-2xl border border-borda bg-cartao">
          {depoimentos.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 flex-1 basis-64">
                <p className="font-semibold">
                  {d.nome}{" "}
                  <span
                    className={`ml-1 rounded-full px-2 py-0.5 text-[12px] ${d.publicado ? "bg-acerto-claro text-acerto" : "bg-trilho text-apoio"}`}
                  >
                    {d.publicado ? "publicado" : "não publicado"}
                  </span>
                </p>
                <p className="line-clamp-2 text-sm text-secundario">{d.texto}</p>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setErros({});
                    const { id, ...dados } = d;
                    setEditando({ id, dados });
                  }}
                  className="min-h-10 rounded-full px-3 text-sm font-semibold text-foco hover:bg-foco-claro"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setApagar(d)}
                  className="min-h-10 rounded-full px-3 text-sm font-semibold text-erro hover:bg-erro-claro"
                >
                  Apagar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialogo
        aberto={editando !== null}
        aoFechar={() => setEditando(null)}
        titulo={editando?.id ? "Editar depoimento" : "Novo depoimento"}
        largo
      >
        {editando ? (
          <div className="flex flex-col gap-4">
            <FormCampos
              campos={CAMPOS}
              valor={editando.dados as unknown as Record<string, unknown>}
              aoMudar={(v) => setEditando((e) => (e ? { ...e, dados: v as unknown as Omit<Depoimento, "id"> } : e))}
              erros={erros}
              idBase="dep"
              ctx={ctx}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="dep-autorizacaoEm" className="text-sm font-semibold">
                Data da autorização de divulgação
              </label>
              <input
                id="dep-autorizacaoEm"
                type="date"
                value={editando.dados.autorizacaoEm}
                onChange={(e) =>
                  setEditando((x) => (x ? { ...x, dados: { ...x.dados, autorizacaoEm: e.target.value } } : x))
                }
                aria-invalid={erros.autorizacaoEm ? true : undefined}
                className={`min-h-11 max-w-56 rounded-xl border-[1.5px] bg-white px-3 text-[15px] ${erros.autorizacaoEm ? "border-erro" : "border-borda-forte"}`}
              />
              {erros.autorizacaoEm ? <p className="text-sm text-erro">{erros.autorizacaoEm}</p> : null}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditando(null)}
                className="min-h-11 rounded-full px-5 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={pendente}
                onClick={() =>
                  iniciar(async () => {
                    try {
                      const r = await salvarDepoimento(editando.id, editando.dados);
                      if (r.ok) {
                        setEditando(null);
                        setMsg({ tipo: "sucesso", texto: r.mensagem });
                        router.refresh();
                      } else {
                        setErros(r.erros ?? {});
                      }
                    } catch (e) {
                      setErros({ nome: mensagemDeErro(e) });
                    }
                  })
                }
                className="min-h-11 rounded-full bg-foco px-5 font-semibold text-white"
              >
                {pendente ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </div>
        ) : null}
      </Dialogo>

      <Dialogo
        aberto={apagar !== null}
        aoFechar={() => setApagar(null)}
        titulo={`Apagar o depoimento de ${apagar?.nome}?`}
      >
        <p>Ele sai do site na hora e não pode ser recuperado.</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setApagar(null)} className="min-h-11 rounded-full px-5 font-semibold">
            Cancelar
          </button>
          <button
            type="button"
            disabled={pendente}
            onClick={() =>
              iniciar(async () => {
                if (!apagar) return;
                try {
                  const r = await apagarDepoimento(apagar.id);
                  setMsg({ tipo: r.ok ? "sucesso" : "erro", texto: r.mensagem });
                  router.refresh();
                } catch (e) {
                  setMsg({ tipo: "erro", texto: mensagemDeErro(e) });
                }
                setApagar(null);
              })
            }
            className="min-h-11 rounded-full bg-erro px-5 font-semibold text-white"
          >
            Apagar
          </button>
        </div>
      </Dialogo>
    </div>
  );
}
