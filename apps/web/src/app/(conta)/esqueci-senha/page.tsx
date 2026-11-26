import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AvisoEmailIndisponivel } from "@/components/aviso-email";
import { emailHabilitado } from "@/lib/email";
import { FormEsqueciSenha } from "./form-esqueci-senha";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function PaginaEsqueciSenha() {
  return (
    <>
      <Suspense fallback={<TituloRecuperar />}>
        <RecuperarNaExecucao />
      </Suspense>
      <p className="mt-7 text-sm text-secundario">
        Lembrou?{" "}
        <Link href="/entrar" className="font-medium text-foco hover:text-foco-escuro">
          Voltar para entrar
        </Link>
      </p>
    </>
  );
}

function TituloRecuperar() {
  return <h1 className="text-2xl font-semibold tracking-[-0.02em]">Recuperar senha</h1>;
}

// EMAIL_ENABLED é lido na execução, não no build. Desligado: nem mostramos o
// formulário (o link nunca chegaria); a ação também recusa no servidor.
async function RecuperarNaExecucao() {
  await connection();
  if (emailHabilitado()) return <FormEsqueciSenha />;
  return (
    <>
      <TituloRecuperar />
      <div className="mt-6">
        <AvisoEmailIndisponivel>
          A recuperação de senha depende de um link por e-mail e não está disponível agora. Fale com a equipe da
          plataforma.
        </AvisoEmailIndisponivel>
      </div>
    </>
  );
}
