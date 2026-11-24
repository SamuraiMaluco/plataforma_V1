// Mensagem honesta (usada no navegador) para quando uma ação ou envio falha no navegador.
// Antes, qualquer falha virava "Sem conexão com o servidor", inclusive erro
// do próprio servidor, e isso escondia bugs de verdade. Agora:
//   - conexão: o navegador está offline ou o pedido nem chegou (fetch falhou);
//   - servidor: chegou e o servidor errou (mostra o código para o suporte).
// Erro de validação não passa por aqui: vem como resposta normal da ação
// ({ ok: false, erros }) e aparece junto do campo.

export type TipoDeFalha = "conexao" | "servidor";

export function tipoDeFalha(falha: unknown): TipoDeFalha {
  // Lido sem depender dos tipos do DOM (este pacote também roda no servidor).
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  if (nav?.onLine === false) return "conexao";
  if (falha instanceof Error && (falha.name === "AbortError" || falha.name === "TimeoutError")) return "conexao";
  // fetch (e as Server Actions, que usam fetch) rejeita com TypeError quando a
  // requisição não chega: "Failed to fetch" (Chrome), "NetworkError" (Firefox),
  // "Load failed" (Safari).
  if (falha instanceof TypeError && /fetch|network|load failed/i.test(falha.message)) return "conexao";
  return "servidor";
}

/** Código curto do erro no servidor (o "digest" do Next), para o suporte achar no log. */
function codigoDoErro(falha: unknown): string | null {
  if (falha && typeof falha === "object" && "digest" in falha) {
    const d = String((falha as { digest: unknown }).digest);
    if (/^[A-Za-z0-9_-]{4,40}$/.test(d)) return d;
  }
  return null;
}

export function mensagemDeErro(falha: unknown, depois = "Tente de novo."): string {
  if (tipoDeFalha(falha) === "conexao") {
    return `Sem conexão com o servidor: confira sua internet. ${depois}`.trim();
  }
  const codigo = codigoDoErro(falha);
  return `Erro no servidor${codigo ? ` (código ${codigo})` : ""}. ${depois} Se continuar, avise o suporte.`.replace(
    /\s+/g,
    " ",
  );
}
