import { historicoDaPagina, prisma, rascunhoDaPagina } from "@app/db";
import type { Metadata } from "next";
import { ListaHistorico } from "./lista";

export const instant = false;
export const metadata: Metadata = { title: "Site: histórico" };

export default async function HistoricoDoSite() {
  const [inicio, global, rascunhoInicio, rascunhoGlobal] = await Promise.all([
    historicoDaPagina(prisma, "inicio"),
    historicoDaPagina(prisma, "global"),
    rascunhoDaPagina(prisma, "inicio"),
    rascunhoDaPagina(prisma, "global"),
  ]);
  const autores = [...new Set([...inicio, ...global].map((v) => v.autorId).filter((x): x is string => !!x))];
  const nomes = new Map(
    (await prisma.user.findMany({ where: { id: { in: autores } }, select: { id: true, name: true } })).map((u) => [
      u.id,
      u.name,
    ]),
  );
  const mapa = (lista: typeof inicio) =>
    lista.map((v) => ({
      id: v.id,
      numero: v.numero,
      noAr: v.estado === "PUBLICADA",
      nota: v.nota,
      em: v.publicadaEm?.toISOString() ?? null,
      autor: (v.autorId && nomes.get(v.autorId)) || null,
    }));
  return (
    <div className="flex flex-col gap-10">
      <ListaHistorico pagina="inicio" titulo="Página inicial" versoes={mapa(inicio)} temRascunho={!!rascunhoInicio} />
      <ListaHistorico
        pagina="global"
        titulo="Identidade visual"
        versoes={mapa(global)}
        temRascunho={!!rascunhoGlobal}
      />
    </div>
  );
}
