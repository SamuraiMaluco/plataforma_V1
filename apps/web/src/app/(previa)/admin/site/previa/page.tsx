import { lerPrevia, prisma } from "@app/db";
import { lerDocumento, lerTema } from "@app/validators";
import type { Metadata } from "next";
import { exigirAdmin } from "@/lib/sessao";
import { resolverDados } from "@/lib/site";
import { PaginaSite } from "@/site/pagina";
import { ControlePrevia } from "./controle";

// Prévia do editor do site: o MESMO renderizador da página pública, com o
// conteúdo ainda não salvo. Só admin (proxy + aqui) e só a prévia criada por ele.
// Abre dentro do painel (iframe da mesma origem; ver next.config.ts).

export const instant = false;
export const metadata: Metadata = { title: "Prévia do site", robots: { index: false, follow: false } };

export default async function PreviaSite({ searchParams }: PageProps<"/admin/site/previa">) {
  const usuario = await exigirAdmin();
  const { id } = await searchParams;
  const previaId = typeof id === "string" && /^[0-9a-f-]{36}$/.test(id) ? id : null;
  const previa = previaId ? await lerPrevia(prisma, previaId, usuario.id) : null;
  if (!previa) {
    return (
      <p className="p-8 text-center text-secundario">
        A prévia venceu ou não existe. Faça qualquer alteração no editor para gerar outra.
      </p>
    );
  }
  const documento = lerDocumento(previa.conteudo);
  const tema = lerTema(previa.tema);
  const dados = await resolverDados(documento, tema);
  return (
    <>
      <ControlePrevia />
      <PaginaSite documento={documento} tema={tema} dados={dados} agora={new Date()} previa />
    </>
  );
}
