import { prisma } from "@app/db";
import { MAX_BYTES_MATERIAL, nomeDeArquivo, pareceUmPdf } from "@app/validators";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { apagarArquivo, guardarPdf } from "@/lib/arquivos";
import { ETIQUETA_CATALOGO } from "@/lib/catalogo";
import { ehEquipe } from "@/lib/papeis";
import { usuarioOpcional } from "@/lib/sessao";

// Envio do PDF de uma aula (admin). Fica fora de /admin de propósito: o proxy
// guarda o corpo da requisição na memória e corta acima de 10 MB; aqui não passa
// pelo proxy, então a checagem completa (sessão + papel) é feita abaixo.

const nada = () => new Response("Não encontrado", { status: 404 });
const erro = (mensagem: string, status = 400) => Response.json({ ok: false, mensagem }, { status });

export async function POST(request: Request, { params }: RouteContext<"/api/admin/aulas/[id]/material">) {
  // Quem não é admin recebe 404, como no resto da área admin.
  const usuario = await usuarioOpcional();
  if (!ehEquipe(usuario?.papel)) return nada();

  // Só o próprio site envia (formulário de outro site com o cookie do admin não passa).
  const origem = request.headers.get("origin");
  if (!origem || new URL(origem).host !== new URL(request.url).host) return erro("Origem não permitida.", 403);

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return nada();
  const aula = await prisma.aula.findUnique({ where: { id }, select: { materialChave: true } });
  if (!aula) return nada();

  // Recusa pelo tamanho declarado antes de ler o corpo inteiro.
  const declarado = Number(request.headers.get("content-length") ?? "0");
  if (declarado > MAX_BYTES_MATERIAL + 64 * 1024) return erro("O PDF pode ter no máximo 30 MB.", 413);

  let arquivo: File | null = null;
  try {
    const dados = await request.formData();
    const campo = dados.get("arquivo");
    arquivo = campo instanceof File ? campo : null;
  } catch {
    return erro("Envio incompleto. Tente de novo.");
  }
  if (!arquivo || arquivo.size === 0) return erro("Escolha um arquivo PDF.");
  if (arquivo.size > MAX_BYTES_MATERIAL) return erro("O PDF pode ter no máximo 30 MB.", 413);
  const conteudo = new Uint8Array(await arquivo.arrayBuffer());
  // A extensão e o tipo mandados pelo navegador não provam nada: confere o começo do arquivo.
  if (!pareceUmPdf(conteudo)) return erro("Este arquivo não é um PDF.");

  let chave: string;
  try {
    chave = await guardarPdf(conteudo);
  } catch (e) {
    console.error("[material] erro ao gravar o arquivo", e);
    return erro("Não foi possível guardar o arquivo no servidor.", 500);
  }
  const nome = nomeDeArquivo(arquivo.name);
  try {
    await prisma.aula.update({
      where: { id },
      data: { materialChave: chave, materialNome: nome, materialBytes: conteudo.byteLength },
    });
  } catch (e) {
    console.error("[material] erro ao salvar no banco", e);
    await apagarArquivo(chave);
    return erro("Não foi possível salvar. Tente de novo.", 500);
  }
  // O arquivo antigo só sai depois que o novo está no lugar.
  await apagarArquivo(aula.materialChave);
  // Catálogo e cursos em cache mostram o material novo já na próxima visita.
  revalidateTag(ETIQUETA_CATALOGO, { expire: 0 });
  return Response.json({ ok: true, mensagem: `"${nome}" enviado.` });
}
