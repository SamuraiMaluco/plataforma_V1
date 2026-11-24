import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";

// Mercado Pago de mentira para os testes: o site fala com ele no lugar da API
// de verdade (MP_API_URL). Guarda preferências e pagamentos em memória; o teste
// cadastra pagamentos por POST /__simulado/pagamentos.

export const PORTA_MP = 4010;
export const URL_MP = `http://localhost:${PORTA_MP}`;
export const TOKEN_MP = "TEST-e2e-token";
export const SEGREDO_MP = "segredo-e2e-webhook";
export const CLIENT_ID_MP = "e2e-aplicacao";
export const CLIENT_SECRET_MP = "e2e-segredo-aplicacao";
export const CONTA_MP = "987654321";
/** Segredo do agendador (rota /api/tarefas/reconciliar) nos testes. */
export const SEGREDO_TAREFAS = "segredo-e2e-do-agendador-com-mais-de-32-caracteres";

type Pagamento = {
  id: string;
  status: string;
  external_reference: string;
  transaction_amount: number;
  currency_id: string;
};

export function iniciarMercadoPagoSimulado(): Promise<Server> {
  const pagamentos = new Map<string, Pagamento>();
  const preferencias = new Map<string, { ref: string; voltar: string }>();
  // OAuth: código -> desafio PKCE; tokens emitidos; último token usado numa preferência.
  const codigos = new Map<string, { desafio: string; redirect: string }>();
  const tokens = new Set<string>([TOKEN_MP]);
  let ultimoToken = "";
  let n = 0;
  // Falha temporária: as próximas N chamadas à API respondem 500.
  let falhas = 0;
  const servidor = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", URL_MP);
    let texto = "";
    for await (const parte of req) texto += parte;
    const json = (status: number, corpo: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(corpo));
    };
    if (url.pathname === "/__simulado/pagamentos" && req.method === "POST") {
      const p = JSON.parse(texto) as Pagamento;
      pagamentos.set(p.id, p);
      return json(201, p);
    }
    if (url.pathname === "/__simulado/ultimo-token") return json(200, { token: ultimoToken });
    if (url.pathname === "/__simulado/falhar" && req.method === "POST") {
      falhas = Number(JSON.parse(texto).vezes ?? 1);
      return json(200, { falhas });
    }
    if (falhas > 0 && url.pathname.startsWith("/v1/")) {
      falhas -= 1;
      return json(500, { message: "falha simulada" });
    }
    if (url.pathname === "/v1/payments/search" && req.method === "GET") {
      const ref = url.searchParams.get("external_reference");
      const results = [...pagamentos.values()].filter((p) => p.external_reference === ref).reverse();
      return json(200, { results, paging: { total: results.length } });
    }
    if (url.pathname === "/authorization") {
      // "Página de autorização": aprova na hora e volta ao site com o código.
      const p = url.searchParams;
      if (
        p.get("client_id") !== CLIENT_ID_MP ||
        p.get("code_challenge_method") !== "S256" ||
        !p.get("code_challenge")
      ) {
        return json(400, { message: "pedido de autorização inválido" });
      }
      const codigo = `TG-${++n}`;
      codigos.set(codigo, { desafio: p.get("code_challenge") as string, redirect: p.get("redirect_uri") as string });
      const volta = new URL(p.get("redirect_uri") as string);
      volta.searchParams.set("code", codigo);
      volta.searchParams.set("state", p.get("state") as string);
      res.writeHead(302, { location: volta.toString() });
      return res.end();
    }
    if (url.pathname === "/oauth/token" && req.method === "POST") {
      const corpo = JSON.parse(texto);
      if (corpo.client_id !== CLIENT_ID_MP || corpo.client_secret !== CLIENT_SECRET_MP)
        return json(401, { message: "app" });
      if (corpo.grant_type === "authorization_code") {
        const c = codigos.get(corpo.code);
        codigos.delete(corpo.code);
        const desafio = createHash("sha256")
          .update(String(corpo.code_verifier ?? ""))
          .digest("base64url");
        if (!c || c.desafio !== desafio || c.redirect !== corpo.redirect_uri)
          return json(400, { message: "invalid_grant" });
      } else if (corpo.grant_type !== "refresh_token") {
        return json(400, { message: "grant" });
      }
      const token = `APP_USR-oauth-${++n}`;
      tokens.add(token);
      return json(200, {
        access_token: token,
        refresh_token: `TG-refresh-${n}`,
        expires_in: 15_552_000,
        user_id: Number(CONTA_MP),
      });
    }
    if (url.pathname === "/checkout") {
      // "Página do Mercado Pago": mostra o pedido para o teste conferir.
      const pref = preferencias.get(url.searchParams.get("pref") ?? "");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(
        `<!doctype html><title>Checkout simulado</title><h1>Checkout simulado</h1><p id="ref">${pref?.ref ?? ""}</p><p id="voltar">${pref?.voltar ?? ""}</p>`,
      );
    }
    const bearer = (req.headers.authorization ?? "").replace(/^Bearer /, "");
    if (!tokens.has(bearer)) return json(401, { message: "invalid token" });
    if (url.pathname === "/checkout/preferences") ultimoToken = bearer;
    if (url.pathname === "/checkout/preferences" && req.method === "POST") {
      const corpo = JSON.parse(texto);
      const id = `pref-${++n}`;
      preferencias.set(id, { ref: corpo.external_reference, voltar: corpo.back_urls?.success ?? "" });
      return json(201, { id, init_point: `${URL_MP}/checkout?pref=${id}` });
    }
    const m = url.pathname.match(/^\/v1\/payments\/(\d+)$/);
    if (m && req.method === "GET") {
      const p = pagamentos.get(m[1] as string);
      return p ? json(200, p) : json(404, { message: "not found" });
    }
    json(404, { message: "rota desconhecida" });
  });
  return new Promise((ok) => servidor.listen(PORTA_MP, () => ok(servidor)));
}
