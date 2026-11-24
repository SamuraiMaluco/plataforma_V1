import { redirect } from "next/navigation";
import { exigirEquipe } from "@/lib/sessao";

// O antigo "Montar curso" virou parte do editor do curso (módulos e aulas).
export default async function MontarCurso({ params }: PageProps<"/admin/concursos/[id]/aulas">) {
  await exigirEquipe();
  const { id } = await params;
  redirect(`/admin/concursos/${encodeURIComponent(id)}#conteudo`);
}
