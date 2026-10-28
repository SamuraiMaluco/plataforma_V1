import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Marca } from "@/components/ui";
import { exigirUsuario } from "@/lib/sessao";
import { BotaoSair } from "./botao-sair";
import { ItemMenu } from "./item-menu";

// Moldura da área logada: menu sobre o fundo oceano e o conteúdo num painel
// claro por cima. No celular o menu vai para cima e o painel embaixo.
export default function LayoutApp({ children }: { children: ReactNode }) {
  return (
    <div className="fundo-oceano min-h-screen">
      <div className="flex min-h-screen flex-wrap gap-3 p-3">
        <nav aria-label="Navegação principal" className="flex flex-[1_1_208px] flex-col gap-8 px-3 py-5 text-white">
          <Link href="/painel" aria-label="Início" className="self-start rounded-lg px-2">
            <Marca claro />
          </Link>

          <ul className="flex flex-col gap-0.5">
            <ItemMenu href="/painel" icone="inicio">
              Início
            </ItemMenu>
            <ItemMenu href="/cursos" icone="cursos">
              Meus cursos
            </ItemMenu>
            {/* Questões e simulados são o mesmo gesto (resolver): um item só, com abas dentro. */}
            <ItemMenu href="/questoes" tambem={["/simulados"]} icone="praticar">
              Praticar
            </ItemMenu>
            <ItemMenu href="/anotacoes" icone="anotacoes">
              Anotações
            </ItemMenu>
            <ItemMenu href="/desempenho" icone="desempenho">
              Desempenho
            </ItemMenu>
          </ul>

          <div className="mt-auto">
            <Suspense fallback={<div className="h-10" />}>
              <UsuarioNoMenu />
            </Suspense>
          </div>
        </nav>

        <main className="min-w-0 flex-[999_1_560px] rounded-2xl bg-superficie px-[clamp(20px,4vw,48px)] py-10 shadow-painel">
          <div className="mx-auto max-w-[1120px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

async function UsuarioNoMenu() {
  const usuario = await exigirUsuario();
  return (
    <div className="flex flex-col gap-4">
      {/* Só aparece para admin. Esconder o link não é a proteção: a área admin confere no servidor. */}
      {usuario.papel === "ADMIN" ? (
        <Link
          href="/admin"
          className="flex min-h-11 items-center rounded-lg border border-white/15 px-3 text-sm font-medium text-white/85 hover:bg-white/8 hover:text-white"
        >
          Administração
        </Link>
      ) : null}
      <CartaoUsuario nome={usuario.nome} />
    </div>
  );
}

function CartaoUsuario({ nome }: { nome: string }) {
  const usuario = { nome };
  return (
    <div className="flex items-center gap-2.5 px-2">
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/18 text-[13px] font-semibold"
      >
        {usuario.nome.trim().charAt(0).toUpperCase()}
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <Link href="/conta" className="truncate text-sm font-semibold hover:underline">
          {usuario.nome}
        </Link>
        <span className="flex gap-3">
          <Link href="/conta" className="py-0.5 text-[13px] text-white/75 hover:text-white hover:underline">
            Minha conta
          </Link>
          <BotaoSair />
        </span>
      </span>
    </div>
  );
}
