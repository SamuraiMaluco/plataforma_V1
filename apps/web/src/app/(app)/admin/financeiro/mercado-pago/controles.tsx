"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Aviso, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { desconectarConta, iniciarConexao } from "./acoes";

/** Confirma a senha e leva à página de autorização do Mercado Pago. */
export function FormConectar({ reconectar, producao }: { reconectar: boolean; producao: boolean }) {
  const pronto = usePronto();
  const [erro, setErro] = useState<string | null>(null);
  const [erroSenha, setErroSenha] = useState<string | undefined>();
  const [indo, setIndo] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setErro(null);
    setErroSenha(undefined);
    setIndo(true);
    try {
      const r = await iniciarConexao({
        senhaAtual: String(fd.get("senhaAtual") ?? ""),
        teste: fd.get("teste") === "on",
      });
      if (!r.ok) {
        if (r.erros?.senhaAtual) setErroSenha(r.erros.senhaAtual);
        else setErro(r.mensagem);
        setIndo(false);
        return;
      }
      // Sai do site para a página do Mercado Pago (e volta sozinho depois).
      if (r.url) window.location.assign(r.url);
    } catch (falha) {
      setErro(mensagemDeErro(falha));
      setIndo(false);
    }
  }

  return (
    <form onSubmit={enviar} method="post" noValidate className="flex max-w-md flex-col gap-4">
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      <p className="text-sm text-secundario">
        {reconectar
          ? "Para trocar a conta que recebe, conecte de novo (pode ser outra conta do Mercado Pago)."
          : "Use a conta do Mercado Pago que vai receber o dinheiro dos cursos."}{" "}
        Por segurança, confirme sua senha.
      </p>
      <Campo
        id="mp-senha"
        name="senhaAtual"
        type="password"
        rotulo="Sua senha"
        autoComplete="current-password"
        erro={erroSenha}
      />
      {producao ? null : (
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" name="teste" defaultChecked className="mt-0.5 size-4 accent-foco" />
          <span>
            Conta de teste
            <span className="block text-secundario">Para testar sem dinheiro de verdade (só fora do site no ar).</span>
          </span>
        </label>
      )}
      <div>
        <Botao type="submit" disabled={!pronto || indo}>
          {indo ? "Abrindo o Mercado Pago…" : reconectar ? "Conectar outra conta" : "Conectar Mercado Pago"}
        </Botao>
      </div>
    </form>
  );
}

/** Desconectar pede a senha de novo (mexe na conta que recebe o dinheiro). */
export function Desconectar() {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{ ok: boolean; texto: string } | null>(null);
  const [erroSenha, setErroSenha] = useState<string | undefined>();

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setOcupado(true);
    setErroSenha(undefined);
    try {
      const r = await desconectarConta({ senhaAtual: String(fd.get("senhaAtual") ?? "") });
      if (!r.ok && r.erros?.senhaAtual) setErroSenha(r.erros.senhaAtual);
      else setMensagem({ ok: r.ok, texto: r.mensagem ?? "" });
      if (r.ok) {
        setAberto(false);
        router.refresh();
      }
    } catch (falha) {
      setMensagem({ ok: false, texto: mensagemDeErro(falha) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {mensagem ? <Aviso tipo={mensagem.ok ? "sucesso" : "erro"}>{mensagem.texto}</Aviso> : null}
      {aberto ? (
        <form onSubmit={enviar} method="post" noValidate className="flex max-w-md flex-col gap-3">
          <p className="text-sm text-secundario">
            Novos pagamentos param até conectar outra conta. Os pedidos já pagos nesta conta continuam sendo conferidos.
          </p>
          <Campo
            id="mp-senha-desconectar"
            name="senhaAtual"
            type="password"
            rotulo="Sua senha para desconectar"
            autoComplete="current-password"
            erro={erroSenha}
          />
          <div className="flex flex-wrap gap-2">
            <Botao type="submit" disabled={ocupado} className="bg-erro hover:bg-erro">
              {ocupado ? "Desconectando…" : "Desconectar"}
            </Botao>
            <Botao type="button" variante="secundario" onClick={() => setAberto(false)}>
              Cancelar
            </Botao>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setMensagem(null);
            setAberto(true);
          }}
          className="min-h-9 self-start rounded-lg px-2.5 text-sm font-medium text-erro hover:bg-erro-claro"
        >
          Desconectar conta
        </button>
      )}
    </div>
  );
}

export function CopiarTexto({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="sr-only">{rotulo}:</span>
      <code className="break-all rounded-lg border border-borda bg-superficie px-3 py-2 text-[13px]">{texto}</code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(texto);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          } catch {
            setCopiado(false);
          }
        }}
        className="min-h-9 rounded-lg border border-borda-forte px-3 text-sm font-medium hover:bg-superficie"
      >
        {copiado ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}
