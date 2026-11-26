import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BotaoGoogle, SeparadorOu } from "@/components/botao-google";
import { emailHabilitado } from "@/lib/email";
import { googleLigado } from "@/lib/google";
import { FormEntrar } from "./form-entrar";

export const metadata: Metadata = { title: "Entrar" };

export default function PaginaEntrar() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Entrar</h1>
      <p className="mt-1 text-secundario">Continue de onde parou.</p>
      {googleLigado ? (
        <div className="mt-7">
          <BotaoGoogle />
          <SeparadorOu />
        </div>
      ) : null}
      <div className={googleLigado ? "" : "mt-7"}>
        {/* O formulário lê ?aviso= da URL, por isso fica dentro do Suspense. */}
        <Suspense fallback={<p className="text-secundario">Carregando…</p>}>
          <FormEntrarNaExecucao />
        </Suspense>
      </div>
      <p className="mt-7 text-sm text-secundario">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-medium text-foco hover:text-foco-escuro">
          Criar conta grátis
        </Link>
      </p>
    </>
  );
}

// EMAIL_ENABLED é lido na execução, não no build (a página continua com a moldura estática).
async function FormEntrarNaExecucao() {
  await connection();
  return <FormEntrar emailLigado={emailHabilitado()} />;
}
