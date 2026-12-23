import { prisma } from "@app/db";
import type { Metadata } from "next";
import { CabecalhoSecao, EstadoVazio } from "@/components/admin";
import { Cartao, Selo } from "@/components/ui";
import { urlFoto } from "@/lib/autoria";
import { emailHabilitado } from "@/lib/email";
import { exigirAdmin } from "@/lib/sessao";
import { AvisosDaEquipe, BotaoAcao, FormConvite, FotoEquipe } from "./controles";

// Professores: só o admin (o proxy já devolve 404 para o professor).
export const instant = false;

export const metadata: Metadata = { title: "Professores" };

const dia = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "America/Sao_Paulo" });

const contagem = {
  select: { cursosAutor: true, aulasAutor: true, simuladosAutor: true },
} as const;

export default async function PaginaProfessores() {
  await exigirAdmin();
  const agora = new Date();
  const [equipe, revogados, convites] = await Promise.all([
    prisma.user.findMany({
      where: { papel: { in: ["ADMIN", "PROFESSOR"] } },
      orderBy: [{ papel: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        papel: true,
        fotoChave: true,
        professorDesde: true,
        _count: contagem,
      },
    }),
    prisma.user.findMany({
      where: { papel: "ALUNO", professorDesde: { not: null } },
      orderBy: { professorRevogadoEm: "desc" },
      select: { id: true, name: true, email: true, professorRevogadoEm: true, _count: contagem },
    }),
    prisma.conviteProfessor.findMany({
      where: { aceitoEm: null, canceladoEm: null },
      orderBy: { criadoEm: "desc" },
      select: { id: true, nome: true, email: true, criadoEm: true, expiraEm: true },
    }),
  ]);
  const obras = (c: { cursosAutor: number; aulasAutor: number; simuladosAutor: number }) =>
    [
      c.cursosAutor ? `${c.cursosAutor} ${c.cursosAutor === 1 ? "curso" : "cursos"}` : null,
      c.aulasAutor ? `${c.aulasAutor} ${c.aulasAutor === 1 ? "aula" : "aulas"}` : null,
      c.simuladosAutor ? `${c.simuladosAutor} ${c.simuladosAutor === 1 ? "simulado" : "simulados"}` : null,
    ]
      .filter(Boolean)
      .join(" · ") || "Nada criado ainda";

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoSecao
        titulo="Professores"
        descricao="Convide professores por e-mail. Eles entram na Área do professor para criar cursos, aulas, simulados e questões, e o que criarem leva o nome (e a foto) deles para os alunos. Financeiro, Segurança e esta página continuam só suas."
      />

      <Cartao>
        <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Convidar professor</h2>
        <FormConvite emailLigado={emailHabilitado()} />
      </Cartao>

      <AvisosDaEquipe>
        <div className="flex flex-col gap-6">
          <Cartao>
            <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
              Equipe ({equipe.length})
            </h2>
            <ul className="divide-y divide-borda">
              {equipe.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 sm:px-6">
                  <FotoEquipe usuarioId={p.id} nome={p.name} foto={urlFoto(p.id, p.fotoChave)} />
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {p.name}{" "}
                      {p.papel === "ADMIN" ? <Selo tom="foco">Admin</Selo> : <Selo tom="acerto">Professor</Selo>}
                    </p>
                    <p className="truncate text-[13px] text-secundario">
                      {p.email}
                      {p.professorDesde ? ` · desde ${dia.format(p.professorDesde)}` : ""} · {obras(p._count)}
                    </p>
                  </div>
                  {p.papel === "PROFESSOR" ? (
                    <BotaoAcao
                      acao="revogar"
                      id={p.id}
                      rotulo="Revogar acesso"
                      perigo
                      confirmar={`Revogar o acesso de ${p.name}? A conta volta a ser de aluno e ele sai na hora. O que ele criou continua com o nome dele.`}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </Cartao>

          <Cartao>
            <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
              Convites pendentes ({convites.length})
            </h2>
            {convites.length === 0 ? (
              <EstadoVazio titulo="Nenhum convite pendente" />
            ) : (
              <ul className="divide-y divide-borda">
                {convites.map((c) => {
                  const vencido = c.expiraEm <= agora;
                  return (
                    <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 sm:px-6">
                      <div className="min-w-0 flex-1 basis-56">
                        <p className="font-medium">{c.nome}</p>
                        <p className="truncate text-[13px] text-secundario">
                          {c.email} · enviado em {dia.format(c.criadoEm)} ·{" "}
                          {vencido ? "link vencido" : `vale até ${dia.format(c.expiraEm)}`}
                        </p>
                      </div>
                      <BotaoAcao acao="reenviar" id={c.id} rotulo={vencido ? "Enviar link novo" : "Reenviar"} />
                      <BotaoAcao
                        acao="cancelar"
                        id={c.id}
                        rotulo="Cancelar"
                        perigo
                        confirmar={`Cancelar o convite de ${c.nome}? O link deixa de valer.`}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </Cartao>

          {revogados.length ? (
            <Cartao>
              <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
                Acesso revogado ({revogados.length})
              </h2>
              <ul className="divide-y divide-borda">
                {revogados.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 sm:px-6">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-medium">{p.name}</p>
                      <p className="truncate text-[13px] text-secundario">
                        {p.email}
                        {p.professorRevogadoEm ? ` · revogado em ${dia.format(p.professorRevogadoEm)}` : ""} ·{" "}
                        {obras(p._count)}
                      </p>
                    </div>
                    <BotaoAcao acao="reativar" id={p.id} rotulo="Reativar" />
                  </li>
                ))}
              </ul>
            </Cartao>
          ) : null}
        </div>
      </AvisosDaEquipe>
    </div>
  );
}
