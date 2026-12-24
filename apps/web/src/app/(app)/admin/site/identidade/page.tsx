import type { Tema } from "@app/validators";
import type { Metadata } from "next";
import { abrirPagina, midiasPorId, opcoesDeReferencia } from "@/lib/site-admin";
import { EditorTema } from "@/site/editor/editor-tema";

export const instant = false;
export const metadata: Metadata = { title: "Site: identidade visual" };

export default async function IdentidadeDoSite() {
  const [pagina, opcoes] = await Promise.all([abrirPagina("global"), opcoesDeReferencia()]);
  const tema = pagina.conteudo as Tema;
  const midias = await midiasPorId([tema.logoMidiaId, tema.faviconMidiaId].filter((x): x is string => !!x));
  return (
    <EditorTema
      inicial={{ conteudo: tema, revisao: pagina.revisao, publicada: pagina.publicada, pendente: pagina.pendente }}
      midiasIniciais={midias}
      opcoes={opcoes}
    />
  );
}
