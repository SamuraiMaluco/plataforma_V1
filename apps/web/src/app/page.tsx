import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { DESCRICAO_APP, NOME_APP } from "@/lib/marca";
import { sitePublicado } from "@/lib/site";
import { PaginaSite } from "@/site/pagina";

// Página inicial: montada a partir da versão publicada na Personalização do Site
// (Admin › Site). Enquanto nada foi publicado, mostra a página original
// (DOCUMENTO_PADRAO). Os dados ficam em cache até a próxima publicação.

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const { documento, tema, dados } = await sitePublicado();
  const nome = tema.nome || NOME_APP;
  const titulo = documento.seo.titulo || undefined;
  const descricao = documento.seo.descricao || DESCRICAO_APP;
  const imagem = documento.seo.imagemMidiaId ? dados.midias[documento.seo.imagemMidiaId] : undefined;
  const favicon = tema.faviconMidiaId ? dados.midias[tema.faviconMidiaId] : undefined;
  return {
    ...(titulo ? { title: { absolute: titulo } } : {}),
    description: descricao,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      siteName: nome,
      title: titulo ?? nome,
      description: descricao,
      ...(imagem?.tipo === "IMAGEM"
        ? {
            images: [
              {
                url: imagem.url,
                width: imagem.largura ?? undefined,
                height: imagem.altura ?? undefined,
                alt: imagem.alt,
              },
            ],
          }
        : {}),
    },
    ...(favicon?.tipo === "IMAGEM" ? { icons: { icon: [{ url: favicon.url, type: favicon.mime }] } } : {}),
  };
}

export default function Inicio() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" aria-busy="true" />}>
      <SitePublico />
    </Suspense>
  );
}

async function SitePublico() {
  await connection(); // banco só na execução (nunca no build); o horário decide as campanhas
  const { documento, tema, dados } = await sitePublicado();
  return <PaginaSite documento={documento} tema={tema} dados={dados} agora={new Date()} />;
}
