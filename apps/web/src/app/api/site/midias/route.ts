import { dadosMidiaSchema, MAX_BYTES_IMAGEM, MAX_BYTES_VIDEO, tipoDeImagem, tipoDeVideo } from "@app/validators";
import { ArquivoGrandeDemais, descartarFluxo, receberFluxo } from "@/lib/arquivos";
import { guardarImagemDoSite, guardarVideoDoSite, ImagemInvalida } from "@/lib/midias";
import { usuarioOpcional } from "@/lib/sessao";

// Envio de imagens e vídeos para a biblioteca do site (só admin). Fica fora de
// /admin pelo mesmo motivo dos PDFs: o proxy guardaria o corpo inteiro na
// memória. Aqui a checagem completa (sessão + papel + origem) é feita abaixo.
//
// Imagem: formulário (campo "arquivo"), até 10 MB, reprocessada no servidor.
// Vídeo: o arquivo direto no corpo (Content-Type video/mp4 ou video/webm), gravado
// em disco enquanto chega (nunca inteiro na memória), até 80 MB.

const nada = () => new Response("Não encontrado", { status: 404 });
const erro = (mensagem: string, status = 400) => Response.json({ ok: false, mensagem }, { status });
const mb = (b: number) => `${Math.round(b / 1024 / 1024)} MB`;

export async function POST(request: Request) {
  const usuario = await usuarioOpcional();
  if (usuario?.papel !== "ADMIN") return nada();
  const origem = request.headers.get("origin");
  if (!origem || new URL(origem).host !== new URL(request.url).host) return erro("Origem não permitida.", 403);

  const url = new URL(request.url);
  const pasta = dadosMidiaSchema.shape.pasta.safeParse(url.searchParams.get("pasta") ?? "");
  if (!pasta.success) return erro("Nome de pasta inválido.");
  const tipoConteudo = request.headers.get("content-type") ?? "";
  const declarado = Number(request.headers.get("content-length") ?? "0");

  if (tipoConteudo.startsWith("video/")) {
    if (declarado > MAX_BYTES_VIDEO) return erro(`O vídeo pode ter no máximo ${mb(MAX_BYTES_VIDEO)}.`, 413);
    if (!request.body) return erro("Escolha um vídeo.");
    let nome = "Vídeo";
    try {
      nome = decodeURIComponent(request.headers.get("x-nome-arquivo") ?? "Vídeo").slice(0, 200);
    } catch {}
    let recebido: Awaited<ReturnType<typeof receberFluxo>>;
    try {
      recebido = await receberFluxo(request.body, MAX_BYTES_VIDEO);
    } catch (e) {
      if (e instanceof ArquivoGrandeDemais) return erro(`O vídeo pode ter no máximo ${mb(MAX_BYTES_VIDEO)}.`, 413);
      console.error("[midias] erro ao receber o vídeo", e);
      return erro("Envio incompleto. Tente de novo.");
    }
    const tipo = tipoDeVideo(recebido.inicio);
    if (!tipo || recebido.bytes === 0) {
      await descartarFluxo(recebido.temporario);
      return erro("Use um vídeo MP4 (H.264) ou WebM.");
    }
    try {
      const r = await guardarVideoDoSite({ ...recebido, tipo }, nome, usuario.id, pasta.data);
      if (!r.usouTemporario) await descartarFluxo(recebido.temporario);
      return Response.json({
        ok: true,
        id: r.midia.id,
        mensagem: r.duplicada ? "Este vídeo já estava na biblioteca." : `“${r.midia.nome}” enviado.`,
      });
    } catch (e) {
      await descartarFluxo(recebido.temporario);
      console.error("[midias] erro ao guardar o vídeo", e);
      return erro("Não foi possível guardar o vídeo.", 500);
    }
  }

  if (declarado > MAX_BYTES_IMAGEM + 64 * 1024)
    return erro(`A imagem pode ter no máximo ${mb(MAX_BYTES_IMAGEM)}.`, 413);
  let arquivo: File | null = null;
  try {
    const campo = (await request.formData()).get("arquivo");
    arquivo = campo instanceof File ? campo : null;
  } catch {
    return erro("Envio incompleto. Tente de novo.");
  }
  if (!arquivo || arquivo.size === 0) return erro("Escolha uma imagem.");
  if (arquivo.size > MAX_BYTES_IMAGEM) return erro(`A imagem pode ter no máximo ${mb(MAX_BYTES_IMAGEM)}.`, 413);
  const conteudo = new Uint8Array(await arquivo.arrayBuffer());
  // O começo do arquivo decide (extensão e tipo do navegador não provam nada). SVG fica de fora (pode ter script).
  if (!tipoDeImagem(conteudo)) return erro("Use uma imagem JPG, PNG ou WebP.");
  try {
    const r = await guardarImagemDoSite(conteudo, arquivo.name, usuario.id, pasta.data);
    return Response.json({
      ok: true,
      id: r.midia.id,
      mensagem: r.duplicada ? "Esta imagem já estava na biblioteca." : `“${r.midia.nome}” enviada.`,
    });
  } catch (e) {
    if (e instanceof ImagemInvalida) return erro("Não foi possível ler esta imagem. Tente outro arquivo.");
    console.error("[midias] erro ao guardar a imagem", e);
    return erro("Não foi possível guardar a imagem.", 500);
  }
}
