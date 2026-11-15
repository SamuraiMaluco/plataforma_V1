import { createServer, type Server } from "node:http";

// Mercado Pago de mentira para os testes: o site fala com ele no lugar da API
// de verdade (MP_API_URL). Guarda preferências e pagamentos em memória; o teste
// cadastra pagamentos por POST /__simulado/pagamentos.

export const PORTA_MP = 4010;
export const URL_MP = `http://localhost:${PORTA_MP}`;
export const TOKEN_MP = "TEST-e2e-token";
export const SEGREDO_MP = "segredo-e2e-webhook";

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
  let n = 0;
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
    if (url.pathname === "/checkout") {
      // "Página do Mercado Pago": mostra o pedido para o teste conferir.
      const pref = preferencias.get(url.searchParams.get("pref") ?? "");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(
        `<!doctype html><title>Checkout simulado</title><h1>Checkout simulado</h1><p id="ref">${pref?.ref ?? ""}</p><p id="voltar">${pref?.voltar ?? ""}</p>`,
      );
    }
    if (req.headers.authorization !== `Bearer ${TOKEN_MP}`) return json(401, { message: "invalid token" });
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
