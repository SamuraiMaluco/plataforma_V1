"use client";

import { idDoYoutube, ROTULO_PUBLICACAO, STATUS_PUBLICACAO } from "@app/validators";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { erroDe, MensagemAcao, useAcaoFormulario, valorDe } from "@/components/admin";
import { AreaTexto, Botao, Campo, Seletor } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { VideoYoutube } from "@/components/video-youtube";
import type { OpcoesEditor } from "../questoes/opcoes";
import { salvarAula } from "./acoes";

export type ValoresAula = {
  id?: string;
  titulo: string;
  descricao: string;
  disciplinaId: string;
  assuntoId: string;
  video: string;
  duracaoMinutos: string;
  status: (typeof STATUS_PUBLICACAO)[number];
};

export const AULA_VAZIA: ValoresAula = {
  titulo: "",
  descricao: "",
  disciplinaId: "",
  assuntoId: "",
  video: "",
  duracaoMinutos: "",
  status: "RASCUNHO",
};

/** Cria (sem id) ou edita uma aula. Ao criar, abre a página da aula para enviar o PDF. */
export function FormAula({ inicial, opcoes }: { inicial: ValoresAula; opcoes: OpcoesEditor }) {
  const router = useRouter();
  const pronto = usePronto();
  const { estado, acao, pendente, versao } = useAcaoFormulario(async (anterior, fd) => {
    const r = await salvarAula(anterior, fd);
    if (r.ok && !inicial.id && r.id) router.push(`/admin/aulas/${r.id}?nova=1`);
    return r;
  });
  const [disciplinaId, setDisciplinaId] = useState(valorDe(estado, "disciplinaId", inicial.disciplinaId));
  const [video, setVideo] = useState(valorDe(estado, "video", inicial.video));
  const assuntos = opcoes.disciplinas.find((d) => d.id === disciplinaId)?.assuntos ?? [];
  const idVideo = idDoYoutube(video);

  return (
    <form
      key={versao}
      action={acao}
      className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
    >
      <div className="flex flex-col gap-4">
        {inicial.id ? <input type="hidden" name="id" value={inicial.id} /> : null}
        <MensagemAcao estado={estado} />
        <Campo
          id="aula-titulo"
          name="titulo"
          rotulo="Título"
          placeholder="Ex.: Crase – regra geral e casos proibidos"
          maxLength={160}
          defaultValue={valorDe(estado, "titulo", inicial.titulo)}
          erro={erroDe(estado, "titulo")}
        />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          <Seletor
            id="aula-disciplina"
            name="disciplinaId"
            rotulo="Disciplina"
            value={disciplinaId}
            onChange={(e) => setDisciplinaId(e.target.value)}
            erro={erroDe(estado, "disciplinaId")}
          >
            <option value="">Escolha…</option>
            {opcoes.disciplinas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </Seletor>
          <Seletor
            // Trocar de disciplina limpa o assunto (o de antes é de outra disciplina).
            key={disciplinaId}
            id="aula-assunto"
            name="assuntoId"
            rotulo="Assunto (opcional)"
            defaultValue={disciplinaId === inicial.disciplinaId ? valorDe(estado, "assuntoId", inicial.assuntoId) : ""}
            disabled={!disciplinaId}
            erro={erroDe(estado, "assuntoId")}
            dica="Liga a aula às questões do assunto (botão “Praticar” na tela do aluno)."
          >
            <option value="">Sem assunto</option>
            {assuntos.map((a) => (
              <option key={a.id} value={a.id}>
                {" ".repeat(a.nivel - 1)}
                {a.nome}
              </option>
            ))}
          </Seletor>
        </div>
        <Campo
          id="aula-video"
          name="video"
          rotulo="Link do vídeo no YouTube"
          placeholder="https://youtu.be/…"
          value={video}
          onChange={(e) => setVideo(e.target.value)}
          erro={erroDe(estado, "video") ?? (video.trim() && !idVideo ? "Link do YouTube não reconhecido." : undefined)}
          dica="Suba o vídeo como “Não listado” (não “Privado”: privado não toca fora do YouTube)."
        />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          <Campo
            id="aula-duracao"
            name="duracaoMinutos"
            rotulo="Duração em minutos (opcional)"
            inputMode="numeric"
            defaultValue={valorDe(estado, "duracaoMinutos", inicial.duracaoMinutos)}
            erro={erroDe(estado, "duracaoMinutos")}
          />
          <Seletor
            id="aula-status"
            name="status"
            rotulo="Status"
            defaultValue={valorDe(estado, "status", inicial.status)}
            erro={erroDe(estado, "status")}
            dica="Rascunho não aparece para o aluno nem entra em curso."
          >
            {STATUS_PUBLICACAO.map((s) => (
              <option key={s} value={s}>
                {ROTULO_PUBLICACAO[s]}
              </option>
            ))}
          </Seletor>
        </div>
        <AreaTexto
          id="aula-descricao"
          name="descricao"
          rotulo="Descrição (opcional)"
          rows={4}
          maxLength={2000}
          defaultValue={valorDe(estado, "descricao", inicial.descricao)}
          erro={erroDe(estado, "descricao")}
          dica="O que a aula cobre. Aparece abaixo do vídeo."
        />
        <div>
          <Botao type="submit" disabled={!pronto || pendente}>
            {pendente ? "Salvando…" : inicial.id ? "Salvar aula" : "Criar aula"}
          </Botao>
        </div>
      </div>

      <aside aria-label="Prévia do vídeo" className="flex flex-col gap-2 lg:sticky lg:top-6">
        <p className="text-[15px] font-semibold text-apoio">Prévia do vídeo</p>
        {idVideo ? (
          <VideoYoutube videoId={idVideo} titulo="prévia" />
        ) : (
          <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed border-borda-forte px-6 text-center text-sm text-secundario">
            Cole o link do YouTube para conferir se o vídeo toca aqui.
          </div>
        )}
      </aside>
    </form>
  );
}
