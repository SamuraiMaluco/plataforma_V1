"use client";

import { MAX_BYTES_MATERIAL } from "@app/validators";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Aviso, Botao } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { removerMaterial } from "./acoes";

type Mensagem = { tipo: "erro" | "sucesso"; texto: string } | null;

const tamanho = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.ceil(bytes / 1024)} KB`;

/** Envia, troca ou remove o PDF da aula. O envio vai por fetch para a rota de upload (arquivo grande). */
export function MaterialAula({ aulaId, atual }: { aulaId: string; atual: { nome: string; bytes: number } | null }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [removendo, iniciarRemover] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem>(null);

  async function enviar(arquivo: File) {
    setMensagem(null);
    // Confere aqui também para não esperar o envio inteiro só para ouvir "grande demais".
    if (arquivo.size > MAX_BYTES_MATERIAL) {
      setMensagem({ tipo: "erro", texto: "O PDF pode ter no máximo 30 MB." });
      return;
    }
    setEnviando(true);
    try {
      const dados = new FormData();
      dados.set("arquivo", arquivo);
      const resposta = await fetch(`/api/admin/aulas/${aulaId}/material`, { method: "POST", body: dados });
      const r = (await resposta.json().catch(() => null)) as { ok: boolean; mensagem?: string } | null;
      if (!resposta.ok || !r?.ok) {
        setMensagem({ tipo: "erro", texto: r?.mensagem ?? "Não foi possível enviar. Tente de novo." });
      } else {
        setMensagem({ tipo: "sucesso", texto: r.mensagem ?? "Material enviado." });
        router.refresh();
      }
    } catch (falha) {
      setMensagem({ tipo: "erro", texto: mensagemDeErro(falha) });
    } finally {
      setEnviando(false);
      if (entrada.current) entrada.current.value = "";
    }
  }

  function remover() {
    if (!window.confirm("Remover o PDF desta aula?")) return;
    setMensagem(null);
    iniciarRemover(async () => {
      try {
        const r = await removerMaterial(aulaId);
        setMensagem({
          tipo: r.ok ? "sucesso" : "erro",
          texto: r.mensagem ?? (r.ok ? "Removido." : "Não foi possível remover."),
        });
      } catch (falha) {
        setMensagem({ tipo: "erro", texto: mensagemDeErro(falha) });
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {atual ? (
        <p className="text-sm">
          <a href={`/cursos/material-aula/${aulaId}`} className="font-medium text-foco hover:text-foco-escuro">
            {atual.nome}
          </a>{" "}
          <span className="text-secundario">({tamanho(atual.bytes)})</span>
        </p>
      ) : (
        <p className="text-sm text-secundario">Sem material. O aluno vê só o vídeo.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="material-pdf">
          Arquivo PDF
        </label>
        <input
          ref={entrada}
          id="material-pdf"
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(e) => {
            const arquivo = e.currentTarget.files?.[0];
            if (arquivo) void enviar(arquivo);
          }}
        />
        <Botao
          type="button"
          variante="secundario"
          disabled={enviando || removendo}
          onClick={() => entrada.current?.click()}
        >
          {enviando ? "Enviando…" : atual ? "Trocar PDF" : "Enviar PDF"}
        </Botao>
        {atual ? (
          <Botao
            type="button"
            variante="texto"
            className="text-erro! hover:bg-erro-claro!"
            disabled={enviando || removendo}
            onClick={remover}
          >
            {removendo ? "Removendo…" : "Remover"}
          </Botao>
        ) : null}
      </div>
      <p className="text-[13px] text-secundario">Só PDF, até 30 MB. O aluno baixa pela página da aula.</p>
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
    </div>
  );
}
