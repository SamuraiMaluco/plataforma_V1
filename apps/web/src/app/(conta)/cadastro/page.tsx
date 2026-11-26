import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BotaoGoogle, SeparadorOu } from "@/components/botao-google";
import { emailHabilitado } from "@/lib/email";
import { googleLigado } from "@/lib/google";
import { cursosAVenda } from "@/lib/vitrine";
import { FormCadastro } from "./form-cadastro";

export const metadata: Metadata = { title: "Criar conta" };

// A moldura é estática; a lista de cursos vem do banco na hora do pedido (nunca no
// build: no Railway a rede privada do Postgres não existe durante o build).
export default function PaginaCadastro() {
  return (
    <>
      <Suspense fallback={<CarregandoCadastro />}>
        <CadastroComCursos />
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

async function CadastroComCursos() {
  // Marca este trecho como "só na execução". cursosAVenda() continua em cache
  // ("use cache" + etiqueta catalogo): só a primeira visita depois de expirar vai ao banco.
  await connection();
  // Lido na execução (nunca congelado no build): mudar EMAIL_ENABLED vale no próximo início.
  const emailLigado = emailHabilitado();
  const cursos = (await cursosAVenda()).map((c) => ({ id: c.id, nome: c.nome, precoCentavos: c.precoCentavos }));
  return (
    // O curso vindo do catálogo (?curso=) é lido no navegador.
    <Suspense fallback={<FormCadastro cursos={cursos} cursoInicial="" emailLigado={emailLigado} />}>
      <FormCadastro cursos={cursos} emailLigado={emailLigado} />
    </Suspense>
  );
}

/** Enquanto os cursos chegam: o título já aparece; os campos, só quando der para usar. */
function CarregandoCadastro() {
  return (
    <div aria-busy="true">
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Criar conta</h1>
      <p className="mt-1 text-secundario">Escolha seu curso; o pagamento vem depois de confirmar o e-mail.</p>
      <div className="mt-7 flex flex-col gap-5" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <span className="h-4 w-20 rounded bg-trilho" />
            <span className="h-11 rounded-xl bg-trilho" />
          </div>
        ))}
        <span className="h-11 rounded-full bg-trilho" />
      </div>
    </div>
  );
}
