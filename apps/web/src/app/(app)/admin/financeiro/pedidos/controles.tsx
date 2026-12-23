"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { erroDe, MensagemAcao, useAcaoFormulario, valorDe } from "@/components/admin";
import { Aviso, Botao, Campo, Seletor } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import type { Resultado } from "@/lib/acao";
import { mensagemDeErro } from "@/lib/erro-cliente";
import {
  cancelarPedidoAdmin,
  concederPorEmail,
  conferirPedidosAgora,
  confirmarPagamento,
  marcarOcorrenciaResolvida,
} from "./acoes";

/** Confirmar pagamento / cancelar um pedido aberto. */
export function AcoesPedido({ id, numero, confirmarManual }: { id: string; numero: number; confirmarManual: boolean }) {
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  function rodar(acao: () => Promise<Resultado>) {
    setMensagem(null);
    iniciar(async () => {
      try {
        const r = await acao();
        setMensagem({ tipo: r.ok ? "sucesso" : "erro", texto: r.mensagem ?? (r.ok ? "Feito." : "Não foi possível.") });
      } catch (falha) {
        setMensagem({ tipo: "erro", texto: mensagemDeErro(falha) });
      }
    });
  }
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="flex flex-wrap justify-end gap-1">
        {/* Com o Mercado Pago ligado, só a confirmação dele libera (sem botão manual). */}
        {confirmarManual ? (
          <button
            type="button"
            disabled={pendente}
            onClick={() => {
              if (window.confirm(`Confirmar o pagamento do pedido ${numero}? O curso é liberado na hora.`)) {
                rodar(() => confirmarPagamento(id));
              }
            }}
            className="min-h-9 rounded-lg bg-foco px-3 text-sm font-semibold text-white hover:bg-foco-escuro disabled:opacity-55"
          >
            {pendente ? "Aguarde…" : "Confirmar pagamento"}
          </button>
        ) : null}
        <button
          type="button"
          disabled={pendente}
          onClick={() => {
            if (window.confirm(`Cancelar o pedido ${numero}?`)) rodar(() => cancelarPedidoAdmin(id));
          }}
          className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-erro hover:bg-erro-claro disabled:opacity-55"
        >
          Cancelar
        </button>
      </span>
      {mensagem?.tipo === "erro" ? (
        <span role="alert" className="max-w-60 text-right text-xs text-erro">
          {mensagem.texto}
        </span>
      ) : null}
    </span>
  );
}

/** Liberar um curso direto para um aluno, pelo e-mail. */
export function FormConceder({ cursos }: { cursos: { id: string; nome: string }[] }) {
  const router = useRouter();
  const pronto = usePronto();
  const { estado, acao, pendente, versao } = useAcaoFormulario(concederPorEmail, () => router.refresh());
  return (
    <form key={versao} action={acao} className="flex flex-col gap-4 p-5 sm:p-6">
      <MensagemAcao estado={estado} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
        <Campo
          id="conceder-email"
          name="email"
          type="email"
          rotulo="E-mail do aluno"
          defaultValue={valorDe(estado, "email")}
          erro={erroDe(estado, "email")}
        />
        <Seletor
          id="conceder-curso"
          name="concursoId"
          rotulo="Curso"
          defaultValue={valorDe(estado, "concursoId")}
          erro={erroDe(estado, "concursoId")}
        >
          <option value="">Escolha…</option>
          {cursos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Seletor>
        <div className="sm:pt-7">
          <Botao type="submit" variante="secundario" disabled={!pronto || pendente}>
            {pendente ? "Liberando…" : "Liberar curso"}
          </Botao>
        </div>
      </div>
      {cursos.length === 0 ? <Aviso tipo="erro">Crie um curso antes.</Aviso> : null}
    </form>
  );
}

/** Confere agora, com o Mercado Pago, os pedidos pendentes e os pagos recentes. */
export function BotaoConferir() {
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <Botao
        type="button"
        variante="secundario"
        disabled={pendente}
        onClick={() => {
          if (!window.confirm("Conferir agora os pedidos pendentes com o Mercado Pago? Pode levar alguns segundos."))
            return;
          setMensagem(null);
          iniciar(async () => {
            try {
              const r = await conferirPedidosAgora();
              setMensagem({
                tipo: r.ok ? "sucesso" : "erro",
                texto: r.mensagem ?? (r.ok ? "Feito." : "Não foi possível."),
              });
            } catch (falha) {
              setMensagem({ tipo: "erro", texto: mensagemDeErro(falha) });
            }
          });
        }}
      >
        {pendente ? "Conferindo…" : "Conferir com o Mercado Pago"}
      </Botao>
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
    </div>
  );
}

export function BotaoResolverOcorrencia({ id }: { id: string }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() => {
          if (!window.confirm("Marcar como resolvida? Faça isso depois de tratar o pagamento no Mercado Pago.")) return;
          setErro(null);
          iniciar(async () => {
            try {
              const r = await marcarOcorrenciaResolvida(id);
              if (!r.ok) setErro(r.mensagem ?? "Não foi possível.");
            } catch (falha) {
              setErro(mensagemDeErro(falha));
            }
          });
        }}
        className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-foco hover:bg-hover disabled:opacity-55"
      >
        {pendente ? "…" : "Marcar como resolvida"}
      </button>
      {erro ? (
        <span role="alert" className="max-w-60 text-right text-xs text-erro">
          {erro}
        </span>
      ) : null}
    </span>
  );
}
