"use client";

import { MAX_BYTES_MATERIAL } from "@app/validators";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { Aviso, Botao, Campo, Seletor } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import type { Resultado } from "@/lib/acao";
import { moverMaterial, removerMaterialDoCurso } from "../materiais-acoes";

type Material = { id: string; titulo: string; arquivoNome: string; bytes: number; disciplina: string | null };
type Mensagem = { tipo: "erro" | "sucesso"; texto: string } | null;

const tamanho = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.ceil(bytes / 1024)} KB`;

/** Lista e envio dos PDFs do curso. O envio vai por fetch para a rota de upload (arquivo grande). */
export function MateriaisCurso({
  concursoId,
  disciplinas,
  materiais,
}: {
  concursoId: string;
  disciplinas: { id: string; nome: string }[];
  materiais: Material[];
}) {
  const router = useRouter();
  const pronto = usePronto();
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const [versao, setVersao] = useState(0);
  const [pendente, iniciar] = useTransition();

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMensagem(null);
    setErros({});
    const dados = new FormData(e.currentTarget);
    const arquivo = dados.get("arquivo");
    if (arquivo instanceof File && arquivo.size > MAX_BYTES_MATERIAL) {
      setErros({ arquivo: "O PDF pode ter no máximo 30 MB." });
      return;
    }
    setEnviando(true);
    try {
      const resposta = await fetch(`/api/admin/cursos/${concursoId}/materiais`, { method: "POST", body: dados });
      const r = (await resposta.json().catch(() => null)) as {
        ok: boolean;
        mensagem?: string;
        erros?: Record<string, string>;
      } | null;
      if (!resposta.ok || !r?.ok) {
        setErros(r?.erros ?? {});
        setMensagem({ tipo: "erro", texto: r?.mensagem ?? "Não foi possível enviar. Tente de novo." });
      } else {
        setMensagem({ tipo: "sucesso", texto: r.mensagem ?? "Material adicionado." });
        setVersao((v) => v + 1);
        router.refresh();
      }
    } catch {
      setMensagem({ tipo: "erro", texto: "Sem conexão com o servidor. Tente de novo." });
    } finally {
      setEnviando(false);
    }
  }

  function rodar(acao: () => Promise<Resultado>) {
    setMensagem(null);
    iniciar(async () => {
      try {
        const r = await acao();
        if (!r.ok) setMensagem({ tipo: "erro", texto: r.mensagem ?? "Não foi possível concluir." });
        else if (r.mensagem) setMensagem({ tipo: "sucesso", texto: r.mensagem });
      } catch {
        setMensagem({ tipo: "erro", texto: "Sem conexão com o servidor. Tente de novo." });
      }
    });
  }

  return (
    <div>
      {materiais.length === 0 ? (
        <p className="px-5 py-5 text-sm text-secundario sm:px-6">
          Nenhum material ainda. Apostilas, resumos e listas em PDF aparecem para quem tem o curso.
        </p>
      ) : (
        <ol className="divide-y divide-borda" aria-busy={pendente}>
          {materiais.map((m, i) => (
            <li key={m.id} className="flex items-center gap-3 px-5 py-3 sm:px-6">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{m.titulo}</p>
                <p className="truncate text-[13px] text-secundario">
                  {[m.disciplina ?? "Geral", m.arquivoNome, tamanho(m.bytes)].join(" · ")}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  aria-label={`Subir ${m.titulo}`}
                  disabled={pendente || i === 0}
                  onClick={() => rodar(() => moverMaterial(m.id, -1))}
                  className="flex size-9 items-center justify-center rounded-lg text-secundario hover:bg-superficie disabled:opacity-35"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Descer ${m.titulo}`}
                  disabled={pendente || i === materiais.length - 1}
                  onClick={() => rodar(() => moverMaterial(m.id, 1))}
                  className="flex size-9 items-center justify-center rounded-lg text-secundario hover:bg-superficie disabled:opacity-35"
                >
                  ↓
                </button>
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() => {
                    if (window.confirm(`Remover "${m.titulo}"? O arquivo é apagado.`)) {
                      rodar(() => removerMaterialDoCurso(m.id));
                    }
                  }}
                  className="ml-1 min-h-9 rounded-lg px-2.5 text-sm font-medium text-erro hover:bg-erro-claro disabled:opacity-55"
                >
                  Remover
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <form
        key={versao}
        onSubmit={enviar}
        method="post"
        className="flex flex-col gap-4 border-t border-borda p-5 sm:p-6"
      >
        <p className="text-sm font-semibold">Adicionar material</p>
        {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
        <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
          <Campo
            id="material-titulo"
            name="titulo"
            rotulo="Título"
            placeholder="Ex.: Apostila de Crase"
            maxLength={160}
            erro={erros.titulo}
          />
          <Seletor
            id="material-disciplina"
            name="disciplinaId"
            rotulo="Matéria"
            defaultValue=""
            erro={erros.disciplinaId}
          >
            <option value="">Geral (todo o curso)</option>
            {disciplinas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </Seletor>
        </div>
        <Campo
          id="material-arquivo"
          name="arquivo"
          type="file"
          accept="application/pdf,.pdf"
          rotulo="Arquivo PDF"
          className="[&_input]:py-2"
          erro={erros.arquivo}
          dica="Só PDF, até 30 MB."
        />
        <div>
          <Botao type="submit" variante="secundario" disabled={!pronto || enviando}>
            {enviando ? "Enviando…" : "Adicionar material"}
          </Botao>
        </div>
      </form>
    </div>
  );
}
