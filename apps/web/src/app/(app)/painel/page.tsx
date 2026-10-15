import type { Metadata } from "next";
import { Suspense } from "react";
import { Cartao } from "@/components/ui";
import { exigirUsuario } from "@/lib/sessao";

export const metadata: Metadata = { title: "Início" };

export default function Painel() {
  return (
    <div className="flex flex-col gap-7">
      <header>
        <Suspense
          fallback={<h1 className="text-[34px] font-semibold leading-tight tracking-[-0.025em]">Bom estudo</h1>}
        >
          <Saudacao />
        </Suspense>
        <p className="mt-1.5 text-secundario">Seu progresso vai aparecer aqui conforme você resolve questões.</p>
      </header>

      {/* Estado vazio de verdade: nada de número inventado enquanto não há dados. */}
      <Cartao className="px-6 py-10 text-center">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Ainda não há questões disponíveis</h2>
        <p className="mx-auto mt-2 max-w-md text-secundario">
          Assim que o banco de questões for aberto, você poderá filtrar por disciplina, banca e ano e começar a
          resolver.
        </p>
      </Cartao>
    </div>
  );
}

async function Saudacao() {
  const usuario = await exigirUsuario();
  const primeiroNome = usuario.nome.trim().split(/\s+/)[0];
  return <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.025em]">Bom estudo, {primeiroNome}</h1>;
}
