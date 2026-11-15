import type { Metadata } from "next";
import Link from "next/link";
import { CabecalhoSecao } from "@/components/admin";
import { Aviso, Cartao } from "@/components/ui";
import { conexaoDisponivel, situacaoConexao, urlNotificacoes, urlRetornoOAuth } from "@/lib/mercadopago-conexao";
import { exigirAdmin } from "@/lib/sessao";
import { SubabasFinanceiro } from "../../abas-admin";
import { CopiarTexto, Desconectar, FormConectar } from "./controles";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Mercado Pago" };

const quando = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const dia = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" });

const RETORNO: Record<string, { tipo: "erro" | "sucesso"; texto: string }> = {
  conectado: { tipo: "sucesso", texto: "Mercado Pago conectado. Os próximos pagamentos caem nesta conta." },
  negado: { tipo: "erro", texto: "A autorização foi cancelada no Mercado Pago. Nada mudou." },
  expirou: { tipo: "erro", texto: "A conexão demorou ou não veio desta sessão. Comece de novo." },
  falhou: { tipo: "erro", texto: "O Mercado Pago não confirmou a conexão. Tente de novo em instantes." },
};

export default async function PaginaMercadoPago({ searchParams }: PageProps<"/admin/financeiro/mercado-pago">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const busca = await searchParams;
  const chave = busca.conectado ? "conectado" : typeof busca.erro === "string" ? busca.erro : null;
  const retorno = chave ? (RETORNO[chave] ?? null) : null;
  const conexao = await situacaoConexao();
  const tokenDoServidor = Boolean(process.env.MP_ACCESS_TOKEN);
  const segredoNotificacoes = Boolean(process.env.MP_WEBHOOK_SECRET);
  const producao = process.env.NODE_ENV === "production";

  return (
    <div className="flex flex-col gap-6">
      <SubabasFinanceiro />
      <CabecalhoSecao
        titulo="Mercado Pago"
        descricao="A conta do Mercado Pago que recebe os pagamentos dos cursos. Conecte com um clique: você entra no Mercado Pago, autoriza e volta para cá."
      />
      {retorno ? <Aviso tipo={retorno.tipo}>{retorno.texto}</Aviso> : null}

      <Cartao className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        <h2 className="text-[17px] font-semibold">Conta que recebe</h2>
        {conexao ? (
          <>
            <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-secundario">Conta do Mercado Pago</dt>
                <dd className="font-medium">nº {conexao.contaId}</dd>
              </div>
              <div>
                <dt className="text-secundario">Modo</dt>
                <dd className={`font-medium ${conexao.modoTeste && producao ? "text-erro" : ""}`}>
                  {conexao.modoTeste ? "Teste (sem dinheiro de verdade)" : "Produção"}
                </dd>
              </div>
              <div>
                <dt className="text-secundario">Conectada</dt>
                <dd>
                  {quando.format(conexao.conectadoEm)}
                  {conexao.conectadoPor ? ` por ${conexao.conectadoPor}` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-secundario">Autorização</dt>
                <dd>válida até {dia.format(conexao.expiraEm)} (renova sozinha antes)</dd>
              </div>
            </dl>
            {conexao.modoTeste && producao ? (
              <Aviso tipo="erro">
                Conta de teste no site no ar: nenhum pagamento real vai entrar. Conecte a conta de produção.
              </Aviso>
            ) : null}
          </>
        ) : tokenDoServidor ? (
          <p className="text-secundario">
            Nenhuma conta conectada por aqui. Os pagamentos usam a chave configurada no servidor (MP_ACCESS_TOKEN).
            Conectar uma conta abaixo passa a valer no lugar dela.
          </p>
        ) : (
          <p className="text-secundario">
            Nenhuma conta conectada. Enquanto isso, os pedidos pagos esperam você confirmar em{" "}
            <Link href="/admin/financeiro/pedidos" className="font-medium text-foco">
              Pedidos
            </Link>
            .
          </p>
        )}

        {conexaoDisponivel ? (
          <div className="border-t border-borda pt-4">
            <FormConectar reconectar={Boolean(conexao)} producao={producao} />
          </div>
        ) : (
          <Aviso tipo="erro">
            Para o botão aparecer, a aplicação do Mercado Pago precisa estar cadastrada no servidor (uma vez só):
            MP_CLIENT_ID e MP_CLIENT_SECRET. Passo a passo em docs/mercado-pago.md.
          </Aviso>
        )}
        {conexao ? (
          <div>
            <Desconectar />
          </div>
        ) : null}
      </Cartao>

      <Cartao className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        <h2 className="text-[17px] font-semibold">Avisos de pagamento</h2>
        <p className="text-sm text-secundario">
          É por esses avisos que o curso é liberado sozinho. No painel de desenvolvedor do Mercado Pago (sua aplicação ›
          Webhooks), cadastre este endereço com o evento <strong>Pagamentos</strong>:
        </p>
        <CopiarTexto texto={urlNotificacoes()} rotulo="Endereço dos avisos" />
        <p className="text-sm">
          Chave secreta dos avisos (MP_WEBHOOK_SECRET):{" "}
          {segredoNotificacoes ? (
            <span className="font-medium text-acerto">configurada</span>
          ) : (
            <span className="font-medium text-erro">falta configurar no servidor</span>
          )}
        </p>
        {conexaoDisponivel ? (
          <details className="text-sm">
            <summary className="cursor-pointer font-medium text-foco">Endereço de retorno da aplicação</summary>
            <p className="mt-2 text-secundario">
              Na aplicação do Mercado Pago, em "URLs de redirecionamento", precisa estar exatamente:
            </p>
            <div className="mt-2">
              <CopiarTexto texto={urlRetornoOAuth()} rotulo="URL de redirecionamento" />
            </div>
          </details>
        ) : null}
      </Cartao>
    </div>
  );
}
