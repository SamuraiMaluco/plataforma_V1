import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Marca } from "@/components/ui";
import { exigirUsuario } from "@/lib/sessao";
import { BotaoSair } from "./botao-sair";
import { ItemMenu } from "./item-menu";

// Moldura da área logada: menu numa coluna de tinta e o conteúdo direto sobre a
// névoa. No celular o menu vira uma faixa no topo.
export default function LayoutApp({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-superficie">
      <div className="flex min-h-screen flex-wrap">
        <nav
          aria-label="Navegação principal"
          className="flex min-w-0 flex-[1_1_232px] flex-col gap-9 bg-oceano px-4 py-7 text-white max-[791px]:gap-4 max-[791px]:py-4"
        >
          <Link href="/painel" className="self-start rounded-lg px-2">
            <Marca claro />
            <span className="sr-only">, início</span>
          </Link>

          <ul className="flex flex-col gap-1 max-[791px]:-mx-1 max-[791px]:flex-row max-[791px]:overflow-x-auto max-[791px]:px-1">
            <ItemMenu href="/painel" icone="inicio">
              Início
            </ItemMenu>
            {/* Tudo do curso (aulas, questões, simulados, materiais) mora em Cursos:
                o item fica marcado também nas questões e nos simulados. */}
            <ItemMenu href="/cursos" tambem={["/questoes", "/simulados"]} icone="cursos">
              Cursos
            </ItemMenu>
            <ItemMenu href="/anotacoes" icone="anotacoes">
              Anotações
            </ItemMenu>
            <ItemMenu href="/desempenho" icone="desempenho">
              Desempenho
            </ItemMenu>
          </ul>

          <div className="mt-auto max-[791px]:mt-0">
            <Suspense fallback={<div className="h-10" />}>
              <UsuarioNoMenu />
            </Suspense>
          </div>
        </nav>

        <main className="min-w-0 flex-[999_1_560px] px-[clamp(16px,4.5vw,56px)] pt-10 pb-18">
          <div className="mx-auto max-w-[1140px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

async function UsuarioNoMenu() {
  const usuario = await exigirUsuario();
  return (
    <div className="flex flex-col gap-4">
      {/* Só aparece para a equipe. Esconder o link não é a proteção: a área admin confere no servidor. */}
      {usuario.papel === "ADMIN" || usuario.papel === "PROFESSOR" ? (
        <Link
          href="/admin"
          className="flex min-h-11 items-center rounded-full border-[1.5px] border-white/15 px-4 text-sm font-semibold text-tinta-texto hover:border-white/40 hover:text-white"
        >
          {usuario.papel === "ADMIN" ? "Administração" : "Área do professor"}
        </Link>
      ) : null}
      <CartaoUsuario nome={usuario.nome} />
    </div>
  );
}

function CartaoUsuario({ nome }: { nome: string }) {
  const usuario = { nome };
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/6 p-3.5">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foco text-sm font-bold"
      >
        {usuario.nome.trim().charAt(0).toUpperCase()}
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <Link href="/conta" className="truncate text-sm font-semibold hover:underline">
          {usuario.nome}
        </Link>
        <span className="flex gap-3">
          <Link href="/conta" className="py-0.5 text-[13px] text-tinta-apoio hover:text-white hover:underline">
            Minha conta
          </Link>
          <BotaoSair />
        </span>
      </span>
    </div>
  );
}
