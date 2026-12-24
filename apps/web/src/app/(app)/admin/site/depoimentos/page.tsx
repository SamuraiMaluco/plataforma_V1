import { prisma } from "@app/db";
import type { Metadata } from "next";
import { midiasPorId, opcoesDeReferencia } from "@/lib/site-admin";
import { ListaDepoimentos } from "./lista";

export const instant = false;
export const metadata: Metadata = { title: "Site: depoimentos" };

export default async function DepoimentosDoSite() {
  const [lista, opcoes] = await Promise.all([
    prisma.depoimento.findMany({ orderBy: [{ ordem: "asc" }, { criadoEm: "desc" }] }),
    opcoesDeReferencia(),
  ]);
  const midias = await midiasPorId(lista.map((d) => d.fotoMidiaId).filter((x): x is string => !!x));
  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-[70ch] text-secundario">
        Depoimentos e aprovações de alunos. Só vão para o site os publicados, e só é possível publicar com a autorização
        de divulgação registrada (quando e como o aluno autorizou). Nunca cadastre depoimento inventado.
      </p>
      <ListaDepoimentos
        opcoes={opcoes}
        midiasIniciais={midias}
        depoimentos={lista.map((d) => ({
          id: d.id,
          nome: d.nome,
          fotoMidiaId: d.fotoMidiaId,
          texto: d.texto,
          concurso: d.concurso,
          resultado: d.resultado,
          videoUrl: d.videoUrl,
          ordem: d.ordem,
          publicado: d.publicado,
          autorizacaoEm: d.autorizacaoEm ? d.autorizacaoEm.toISOString().slice(0, 10) : "",
          autorizacaoComo: d.autorizacaoComo,
        }))}
      />
    </div>
  );
}
