import { prisma } from "@app/db";
import type { Metadata } from "next";
import { Cartao } from "@/components/ui";
import { urlFoto } from "@/lib/autoria";
import { emailHabilitado } from "@/lib/email";
import { googleLigado } from "@/lib/google";
import { ehEquipe } from "@/lib/papeis";
import { exigirUsuario, idDaSessaoAtual } from "@/lib/sessao";
import { FotoEquipe } from "../admin/professores/controles";
import {
  FormEmail,
  FormNome,
  FormSenha,
  type GoogleNaTela,
  ListaSessoes,
  SecaoGoogle,
  type SessaoNaTela,
} from "./formularios";

export const instant = false;

export const metadata: Metadata = { title: "Minha conta" };

const quando = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const NOVENTA_DIAS = 90 * 24 * 60 * 60 * 1000;

const desde = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

// Volta do Google (?google= e, em erro, ?error=).
const RETORNO_GOOGLE: Record<string, { tipo: "erro" | "sucesso"; texto: string }> = {
  conectado: { tipo: "sucesso", texto: "Google conectado. Agora você também pode entrar com ele." },
  erro: {
    tipo: "erro",
    texto: "Não foi possível conectar o Google. Use a conta Google do mesmo e-mail e tente de novo.",
  },
};

export default async function MinhaConta({ searchParams }: PageProps<"/conta">) {
  const usuario = await exigirUsuario();
  const busca = await searchParams;
  const retorno = typeof busca.google === "string" ? (RETORNO_GOOGLE[busca.google] ?? null) : null;
  const agora = new Date();
  const [conta, sessoes, atual, contas] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: usuario.id },
      select: { name: true, email: true, createdAt: true, fotoChave: true },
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
    prisma.account.findMany({
      where: { userId: usuario.id },
      select: { providerId: true, password: true, emailVinculo: true, ultimoLoginEm: true },
    }),
  ]);
  const vinculoGoogle = contas.find((c) => c.providerId === "google");
  const google: GoogleNaTela = vinculoGoogle
    ? {
        email: vinculoGoogle.emailVinculo,
        ultimoLogin: vinculoGoogle.ultimoLoginEm ? quando.format(vinculoGoogle.ultimoLoginEm) : null,
      }
    : null;
  const temSenha = contas.some((c) => c.providerId === "credential" && Boolean(c.password));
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

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <Secao titulo="Seus dados">
          <FormNome nomeAtual={conta.name} />
        </Secao>

        {ehEquipe(usuario.papel) ? (
          <Secao titulo="Foto de professor">
            <p className="mb-4 text-secundario">
              Aparece para os alunos ao lado do seu nome nos cursos, aulas e simulados que você criou.
            </p>
            <FotoEquipe usuarioId={usuario.id} nome={conta.name} foto={urlFoto(usuario.id, conta.fotoChave)} proprio />
          </Secao>
        ) : null}

        <Secao titulo="E-mail de acesso">
          <p className="mb-4">
            <span className="text-secundario">Hoje:</span> <span className="font-medium">{conta.email}</span>
          </p>
          <FormEmail emailLigado={emailHabilitado()} />
        </Secao>

        <Secao titulo="Senha">
          <FormSenha />
        </Secao>

        <Secao titulo="Login com Google">
          <SecaoGoogle google={google} temSenha={temSenha} disponivel={googleLigado} retorno={retorno} />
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
