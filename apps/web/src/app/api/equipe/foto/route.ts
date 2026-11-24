import { prisma } from "@app/db";
import { MAX_BYTES_FOTO, tipoDeImagem } from "@app/validators";
import { revalidateTag } from "next/cache";
import { apagarArquivo, guardarImagem } from "@/lib/arquivos";
import { ETIQUETA_CATALOGO } from "@/lib/catalogo";
import { ehEquipe } from "@/lib/papeis";
import { usuarioOpcional } from "@/lib/sessao";

// Foto do professor. O admin troca a de qualquer pessoa da equipe; o
// professor, só a própria. Fora de /admin pelo mesmo motivo dos PDFs (corpo
// grande no proxy); a checagem completa é feita aqui.

const nada = () => new Response("Não encontrado", { status: 404 });
const erro = (mensagem: string, status = 400) => Response.json({ ok: false, mensagem }, { status });

async function alvo(request: Request, usuarioPedido: string | null) {
  const eu = await usuarioOpcional();
  if (!ehEquipe(eu?.papel) || !eu) return { falha: nada() };
  const origem = request.headers.get("origin");
  if (!origem || new URL(origem).host !== new URL(request.url).host)
    return { falha: erro("Origem não permitida.", 403) };
  const id = usuarioPedido || eu.id;
  if (id !== eu.id && eu.papel !== "ADMIN") return { falha: nada() };
  const pessoa = await prisma.user.findFirst({
    where: { id, OR: [{ papel: { in: ["ADMIN", "PROFESSOR"] } }, { professorDesde: { not: null } }] },
    select: { id: true, fotoChave: true },
  });
  if (!pessoa) return { falha: nada() };
  return { pessoa };
}

export async function POST(request: Request) {
  const usuarioPedido = new URL(request.url).searchParams.get("usuario");
  const a = await alvo(request, usuarioPedido);
  if (a.falha) return a.falha;
  const declarado = Number(request.headers.get("content-length") ?? "0");
  if (declarado > MAX_BYTES_FOTO + 64 * 1024) return erro("A foto pode ter no máximo 2 MB.", 413);
  let arquivo: File | null = null;
  try {
    const campo = (await request.formData()).get("arquivo");
    arquivo = campo instanceof File ? campo : null;
  } catch {
    return erro("Envio incompleto. Tente de novo.");
  }
  if (!arquivo || arquivo.size === 0) return erro("Escolha uma foto.");
  if (arquivo.size > MAX_BYTES_FOTO) return erro("A foto pode ter no máximo 2 MB.", 413);
  const conteudo = new Uint8Array(await arquivo.arrayBuffer());
  const tipo = tipoDeImagem(conteudo);
  if (!tipo) return erro("Use uma foto em JPG, PNG ou WebP.");
  let chave: string;
  try {
    chave = await guardarImagem(conteudo, tipo);
  } catch (e) {
    console.error("[foto] erro ao gravar o arquivo", e);
    return erro("Não foi possível guardar a foto no servidor.", 500);
  }
  try {
    await prisma.user.update({ where: { id: a.pessoa.id }, data: { fotoChave: chave } });
  } catch (e) {
    await apagarArquivo(chave);
    console.error("[foto] erro ao salvar", e);
    return erro("Não foi possível salvar. Tente de novo.", 500);
  }
  await apagarArquivo(a.pessoa.fotoChave);
  revalidateTag(ETIQUETA_CATALOGO, { expire: 0 });
  return Response.json({ ok: true, mensagem: "Foto salva." });
}

export async function DELETE(request: Request) {
  const usuarioPedido = new URL(request.url).searchParams.get("usuario");
  const a = await alvo(request, usuarioPedido);
  if (a.falha) return a.falha;
  if (!a.pessoa.fotoChave) return Response.json({ ok: true, mensagem: "Sem foto." });
  await prisma.user.update({ where: { id: a.pessoa.id }, data: { fotoChave: null } });
  await apagarArquivo(a.pessoa.fotoChave);
  revalidateTag(ETIQUETA_CATALOGO, { expire: 0 });
  return Response.json({ ok: true, mensagem: "Foto removida." });
}
