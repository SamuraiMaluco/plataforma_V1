"use client";

import { REDES } from "@app/validators";
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { FotoEquipe } from "../../professores/controles";
import { salvarPerfilProfessor } from "../acoes-cadastros";

type Perfil = {
  formacao: string;
  especialidades: string;
  disciplinas: string;
  bio: string;
  experiencia: string;
  redes: { rede: string; href: string }[];
  videoUrl: string;
  ordem: number;
  visivelNoSite: boolean;
};

const entrada = (erro?: string) =>
  `min-h-11 w-full rounded-xl border-[1.5px] bg-white px-3 text-[15px] font-normal ${erro ? "border-erro" : "border-borda-forte"}`;

export function FormProfessor({
  pessoa,
  inicial,
}: {
  pessoa: { id: string; nome: string; foto: string | null; cursos: string[] };
  inicial: Perfil;
}) {
  const [aberto, setAberto] = useState(false);
  const [p, setP] = useState(inicial);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const id = `prof-${pessoa.id}`;
  const campo = (k: keyof Perfil, rotulo: string, max: number, multilinha = false, ajuda?: string) => (
    <div className="flex flex-col gap-1.5 text-sm font-semibold">
      <label htmlFor={`${id}-${k}`}>{rotulo}</label>
      {multilinha ? (
        <textarea
          id={`${id}-${k}`}
          rows={5}
          maxLength={max}
          value={p[k] as string}
          onChange={(e) => setP({ ...p, [k]: e.target.value })}
          className={`${entrada(erros[k])} py-2 leading-relaxed`}
        />
      ) : (
        <input
          id={`${id}-${k}`}
          maxLength={max}
          value={p[k] as string}
          onChange={(e) => setP({ ...p, [k]: e.target.value })}
          className={entrada(erros[k])}
        />
      )}
      {erros[k] ? (
        <span className="font-normal text-erro">{erros[k]}</span>
      ) : ajuda ? (
        <span className="font-normal text-secundario">{ajuda}</span>
      ) : null}
    </div>
  );
  return (
    <div className="rounded-2xl border border-borda bg-cartao">
      <button
        type="button"
        onClick={() => setAberto(!aberto)}
        aria-expanded={aberto}
        aria-controls={id}
        className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="min-w-0">
          <span className="block font-semibold">{pessoa.nome}</span>
          <span className="block text-sm text-secundario">
            {p.visivelNoSite ? "Visível no site" : "Oculto no site"}
            {p.formacao ? `, ${p.formacao}` : ""}
          </span>
        </span>
        <span aria-hidden="true" className="text-secundario">
          {aberto ? "▾" : "▸"}
        </span>
      </button>
      {aberto ? (
        <div id={id} className="flex flex-col gap-4 border-t border-borda p-4">
          <FotoEquipe usuarioId={pessoa.id} nome={pessoa.nome} foto={pessoa.foto} />
          <label className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
            <input
              type="checkbox"
              checked={p.visivelNoSite}
              onChange={(e) => setP({ ...p, visivelNoSite: e.target.checked })}
              className="size-5 accent-foco"
            />
            Mostrar no site
          </label>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
            {campo("formacao", "Formação", 200, false, "Ex.: Mestre em Direito Constitucional (USP)")}
            {campo("experiencia", "Experiência", 300, false, "Ex.: 12 anos preparando para tribunais")}
            {campo("especialidades", "Especialidades", 200)}
            {campo("disciplinas", "Disciplinas que ensina", 200)}
          </div>
          {campo("bio", "Biografia", 1500, true)}
          {campo("videoUrl", "Vídeo de apresentação (YouTube ou Vimeo)", 300)}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">Redes e links (até 6)</legend>
            {p.redes.map((r, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: posição é a identidade.
              <div key={i} className="flex flex-wrap gap-2">
                <select
                  aria-label={`Rede ${i + 1}`}
                  value={r.rede}
                  onChange={(e) =>
                    setP({ ...p, redes: p.redes.map((x, j) => (j === i ? { ...x, rede: e.target.value } : x)) })
                  }
                  className={`${entrada()} w-44`}
                >
                  {REDES.map(([v, rotulo]) => (
                    <option key={v} value={v}>
                      {rotulo}
                    </option>
                  ))}
                </select>
                <input
                  aria-label={`Endereço da rede ${i + 1}`}
                  value={r.href}
                  placeholder="https://"
                  onChange={(e) =>
                    setP({ ...p, redes: p.redes.map((x, j) => (j === i ? { ...x, href: e.target.value.trim() } : x)) })
                  }
                  className={`${entrada(erros[`redes.${i}.href`])} min-w-0 flex-1 basis-56`}
                />
                <button
                  type="button"
                  aria-label={`Tirar a rede ${i + 1}`}
                  onClick={() => setP({ ...p, redes: p.redes.filter((_, j) => j !== i) })}
                  className="size-11 rounded-xl text-erro hover:bg-erro-claro"
                >
                  ×
                </button>
                {erros[`redes.${i}.href`] ? (
                  <p className="w-full text-sm text-erro">{erros[`redes.${i}.href`]}</p>
                ) : null}
              </div>
            ))}
            {p.redes.length < 6 ? (
              <button
                type="button"
                onClick={() => setP({ ...p, redes: [...p.redes, { rede: "instagram", href: "" }] })}
                className="min-h-10 self-start rounded-full border-[1.5px] border-dashed border-borda-forte px-4 text-sm font-semibold text-foco"
              >
                + Adicionar rede
              </button>
            ) : null}
          </fieldset>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Ordem (menor aparece antes)
            <input
              type="number"
              min={0}
              max={999}
              value={p.ordem}
              onChange={(e) => setP({ ...p, ordem: Number(e.target.value) || 0 })}
              className={`${entrada(erros.ordem)} w-32`}
            />
          </label>
          {pessoa.cursos.length ? (
            <p className="text-sm text-secundario">Cursos publicados como responsável: {pessoa.cursos.join(", ")}.</p>
          ) : null}
          {msg ? <Aviso tipo={msg.tipo}>{msg.texto}</Aviso> : null}
          <button
            type="button"
            disabled={pendente}
            onClick={() =>
              iniciar(async () => {
                try {
                  const r = await salvarPerfilProfessor(pessoa.id, p);
                  setErros(r.ok ? {} : (r.erros ?? {}));
                  setMsg({ tipo: r.ok ? "sucesso" : "erro", texto: r.mensagem });
                } catch (e) {
                  setMsg({ tipo: "erro", texto: mensagemDeErro(e) });
                }
              })
            }
            className="min-h-11 self-start rounded-full bg-foco px-6 font-semibold text-white disabled:opacity-60"
          >
            {pendente ? "Salvando…" : "Salvar"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
