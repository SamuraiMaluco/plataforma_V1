import { midiasDoDocumento } from "@app/validators";
import type { Metadata } from "next";
import { abrirPagina, midiasPorId, opcoesDeReferencia } from "@/lib/site-admin";
import { EditorPagina } from "@/site/editor/editor-pagina";

export const instant = false;
export const metadata: Metadata = { title: "Site: página inicial" };

export default async function EditorDoSite() {
  const [pagina, opcoes] = await Promise.all([abrirPagina("inicio"), opcoesDeReferencia()]);
  const midias = await midiasPorId([...midiasDoDocumento(pagina.conteudo)]);
  return (
    <EditorPagina
      inicial={{
        conteudo: pagina.conteudo as Parameters<typeof EditorPagina>[0]["inicial"]["conteudo"],
        revisao: pagina.revisao,
        publicada: pagina.publicada,
        pendente: pagina.pendente,
      }}
      opcoes={opcoes}
      midiasIniciais={midias}
    />
  );
}
