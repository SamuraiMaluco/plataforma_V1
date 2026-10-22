import { prisma } from "@app/db";
import type { Metadata } from "next";
import { Cartao } from "@/components/ui";
import { exigirUsuario } from "@/lib/sessao";
import { FormNome, FormSenha, SairDeTodos } from "./formularios";

export const instant = false;

export const metadata: Metadata = { title: "Minha conta" };

const desde = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

export default async function MinhaConta() {
  const usuario = await exigirUsuario();
  const conta = await prisma.user.findUniqueOrThrow({
    where: { id: usuario.id },
    select: { name: true, email: true, createdAt: true },
  });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.025em]">Minha conta</h1>
        <p className="mt-1 text-secundario">Estudando aqui desde {desde.format(conta.createdAt)}.</p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Secao titulo="Seus dados">
          <FormNome nomeAtual={conta.name} />
          <dl className="mt-5 border-t border-borda pt-4">
            <dt className="text-sm font-medium">E-mail</dt>
            <dd className="mt-1 text-secundario">{conta.email}</dd>
          </dl>
        </Secao>

        <Secao titulo="Assinatura">
          {/* Fase 4 (PagBank). Até lá, nada de plano inventado na tela. */}
          <p className="text-secundario">
            Os planos de acesso chegam em breve. Por enquanto, tudo o que está publicado está liberado para você.
          </p>
        </Secao>

        <Secao titulo="Senha">
          <FormSenha />
        </Secao>

        <Secao titulo="Sessões">
          <p className="mb-4 text-secundario">
            Esqueceu a conta aberta em outro computador? Encerre a sessão em todos os aparelhos de uma vez.
          </p>
          <SairDeTodos />
        </Secao>
      </div>
    </div>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Cartao>
      <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">{titulo}</h2>
      <div className="p-5 sm:p-6">{children}</div>
    </Cartao>
  );
}
