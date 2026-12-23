import { normalizarEmail, prisma } from "@app/db";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { lerConvite } from "@/lib/convite";
import { NOME_APP } from "@/lib/marca";
import { usuarioOpcional } from "@/lib/sessao";
import { FormAceitarLogado, FormCadastroProfessor } from "../formularios";

export const metadata: Metadata = { title: "Convite para professor", robots: { index: false } };

const MOTIVOS = {
  invalido: "Este link de convite não existe. Confira se copiou o endereço inteiro.",
  expirado: "Este convite venceu. Peça um link novo a quem convidou você.",
  usado: "Este convite já foi usado. Entre com a sua conta.",
  cancelado: "Este convite foi cancelado. Fale com quem convidou você.",
} as const;

export default function PaginaConvite({ params }: PageProps<"/convite/[token]">) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Convite para professor</h1>
      <Suspense fallback={<p className="mt-6 text-secundario">Carregando…</p>}>
        <Conteudo params={params} />
      </Suspense>
    </>
  );
}

async function Conteudo({ params }: { params: PageProps<"/convite/[token]">["params"] }) {
  const { token } = await params;
  const convite = await lerConvite(token);
  if (!convite.ok) {
    return (
      <div className="mt-4 flex flex-col gap-4">
        <p className="text-secundario">{MOTIVOS[convite.motivo]}</p>
        <Link href="/entrar" className="font-medium text-foco">
          Ir para Entrar
        </Link>
      </div>
    );
  }
  const usuario = await usuarioOpcional();
  if (usuario) {
    if (normalizarEmail(usuario.email) !== normalizarEmail(convite.email)) {
      return (
        <p className="mt-4 text-secundario">
          Você está com a conta <strong className="font-semibold text-tinta">{usuario.email}</strong>, mas o convite é
          para outro e-mail. Saia (em Minha conta) e abra este link de novo.
        </p>
      );
    }
    return (
      <>
        <p className="mt-3 text-secundario">
          Olá, {usuario.nome}! Ao aceitar, sua conta passa a ter a Área do professor do {NOME_APP}: você cria cursos,
          aulas e simulados com o seu nome.
        </p>
        <FormAceitarLogado token={token} />
      </>
    );
  }
  const temConta = await prisma.user.findUnique({ where: { email: convite.email }, select: { id: true } });
  if (temConta) {
    return (
      <div className="mt-3 flex flex-col gap-4">
        <p className="text-secundario">
          Já existe uma conta com o e-mail <strong className="font-semibold text-tinta">{convite.email}</strong>. Entre
          com ela e depois abra este link de novo para aceitar.
        </p>
        <Link href="/entrar" className="font-medium text-foco">
          Entrar
        </Link>
      </div>
    );
  }
  return (
    <>
      <p className="mt-3 text-secundario">
        Olá, {convite.nome}! Crie sua senha para entrar como professor do {NOME_APP}. Tudo o que você criar leva o seu
        nome para os alunos.
      </p>
      <FormCadastroProfessor token={token} nome={convite.nome} email={convite.email} />
    </>
  );
}
