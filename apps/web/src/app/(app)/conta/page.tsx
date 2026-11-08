import { prisma } from "@app/db";
import type { Metadata } from "next";
import { Cartao } from "@/components/ui";
import { exigirUsuario, idDaSessaoAtual } from "@/lib/sessao";
import { FormEmail, FormNome, FormSenha, ListaSessoes, type SessaoNaTela } from "./formularios";

export const instant = false;

export const metadata: Metadata = { title: "Minha conta" };

const quando = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const NOVENTA_DIAS = 90 * 24 * 60 * 60 * 1000;

const desde = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

export default async function MinhaConta() {
  const usuario = await exigirUsuario();
  const agora = new Date();
  const [conta, sessoes, atual] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: usuario.id },
      select: { name: true, email: true, createdAt: true },
    }),
    // Só as que ainda valem (nem vencidas, nem além do teto de 90 dias).
    prisma.session.findMany({
      where: {
        userId: usuario.id,
        expiresAt: { gt: agora },
        createdAt: { gt: new Date(agora.getTime() - NOVENTA_DIAS) },
      },
      select: { id: true, userAgent: true, createdAt: true, updatedAt: true, expiresAt: true },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
    idDaSessaoAtual(),
  ]);
  const naTela: SessaoNaTela[] = sessoes
    .map((s) => ({
      id: s.id,
      aparelho: s.userAgent || "Navegador desconhecido",
      criadaEm: quando.format(s.createdAt),
      usoEm: quando.format(s.updatedAt),
      atual: s.id === atual,
      // Sessão normal vence em até 7 dias; a mantida conectada, em 30.
      manterConectado: s.expiresAt.getTime() - s.updatedAt.getTime() > 8 * 24 * 60 * 60 * 1000,
    }))
    .sort((a, b) => Number(b.atual) - Number(a.atual));

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.025em]">Minha conta</h1>
        <p className="mt-1 text-secundario">Estudando aqui desde {desde.format(conta.createdAt)}.</p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Secao titulo="Seus dados">
          <FormNome nomeAtual={conta.name} />
        </Secao>

        <Secao titulo="E-mail de acesso">
          <p className="mb-4">
            <span className="text-secundario">Hoje:</span> <span className="font-medium">{conta.email}</span>
          </p>
          <FormEmail />
        </Secao>

        <Secao titulo="Senha">
          <FormSenha />
        </Secao>

        <Secao titulo="Sessões abertas">
          <p className="mb-4 text-secundario">
            Onde sua conta está aberta agora. Não reconhece algum aparelho? Encerre a sessão e troque a senha.
          </p>
          <ListaSessoes sessoes={naTela} />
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
