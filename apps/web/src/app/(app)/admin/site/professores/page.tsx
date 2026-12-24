import { prisma } from "@app/db";
import type { Metadata } from "next";
import { urlFoto } from "@/lib/autoria";
import { FormProfessor } from "./form";

export const instant = false;
export const metadata: Metadata = { title: "Site: professores" };

export default async function ProfessoresDoSite() {
  const equipe = await prisma.user.findMany({
    where: { papel: { in: ["ADMIN", "PROFESSOR"] } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      papel: true,
      fotoChave: true,
      perfilProfessor: true,
      cursosAutor: { where: { status: "PUBLICADO" }, orderBy: { nome: "asc" }, select: { nome: true } },
    },
  });
  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-[70ch] text-secundario">
        Como cada pessoa da equipe aparece nas seções “Professores” da página inicial. Só aparece quem estiver marcado
        como visível. A foto é a mesma do perfil da equipe; os cursos vêm da autoria dos cursos publicados.
      </p>
      <ul className="flex flex-col gap-3">
        {equipe.map((p) => (
          <li key={p.id}>
            <FormProfessor
              pessoa={{
                id: p.id,
                nome: p.name,
                foto: urlFoto(p.id, p.fotoChave),
                cursos: p.cursosAutor.map((c) => c.nome),
              }}
              inicial={{
                formacao: p.perfilProfessor?.formacao ?? "",
                especialidades: p.perfilProfessor?.especialidades ?? "",
                disciplinas: p.perfilProfessor?.disciplinas ?? "",
                bio: p.perfilProfessor?.bio ?? "",
                experiencia: p.perfilProfessor?.experiencia ?? "",
                redes: Array.isArray(p.perfilProfessor?.redes)
                  ? (p.perfilProfessor.redes as { rede: string; href: string }[])
                  : [],
                videoUrl: p.perfilProfessor?.videoUrl ?? "",
                ordem: p.perfilProfessor?.ordem ?? 0,
                visivelNoSite: p.perfilProfessor?.visivelNoSite ?? false,
              }}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
