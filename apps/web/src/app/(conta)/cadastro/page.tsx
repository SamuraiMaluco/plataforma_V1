import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BotaoGoogle, SeparadorOu } from "@/components/botao-google";
import { googleLigado } from "@/lib/google";
import { cursosAVenda } from "@/lib/vitrine";
import { FormCadastro } from "./form-cadastro";

export const metadata: Metadata = { title: "Criar conta" };

export default async function PaginaCadastro() {
  // Lista de cursos à venda (em cache): o aluno já escolhe o curso aqui.
  const cursos = (await cursosAVenda()).map((c) => ({ id: c.id, nome: c.nome, precoCentavos: c.precoCentavos }));
  return (
    <>
      {/* O curso vindo do catálogo (?curso=) é lido no navegador: a página continua estática. */}
      <Suspense fallback={<FormCadastro cursos={cursos} cursoInicial="" />}>
        <FormCadastro cursos={cursos} />
      </Suspense>
      {googleLigado ? (
        <>
          <SeparadorOu />
          <BotaoGoogle texto="Criar conta com Google" />
        </>
      ) : null}
      <p className="mt-7 text-sm text-secundario">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-medium text-foco hover:text-foco-escuro">
          Entrar
        </Link>
      </p>
    </>
  );
}
