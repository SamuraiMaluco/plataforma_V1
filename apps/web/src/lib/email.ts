import "server-only";
import { lerConfigEmail, MENSAGEM_EMAIL_INDISPONIVEL } from "@app/validators";
import { Resend } from "resend";
import { NOME_APP } from "./marca";

type Mensagem = {
  para: string;
  assunto: string;
  texto: string;
  html: string;
  /** Mesmo envio repetido (clique duplo, nova tentativa) não sai duas vezes. */
  idempotencia?: string;
};

/** EMAIL_ENABLED=false: envio desligado de propósito (deploy sem Resend). Lido a cada uso. */
export function emailHabilitado(): boolean {
  return lerConfigEmail(process.env).habilitado;
}

/** Envio pedido com o e-mail desligado: nunca fingimos que saiu. */
export class EmailIndisponivel extends Error {
  constructor() {
    super(MENSAGEM_EMAIL_INDISPONIVEL);
    this.name = "EmailIndisponivel";
  }
}

// Sem RESEND_API_KEY em desenvolvimento, o e-mail aparece no terminal do
// `pnpm dev` (com o link clicável). Em produção, a falta da chave é erro:
// melhor o cadastro falhar visivelmente do que o aluno nunca receber o link.
export async function enviarEmail({ para, assunto, texto, html, idempotencia }: Mensagem) {
  // Envio desligado (EMAIL_ENABLED=false): falha de verdade, com o assunto no log
  // (nunca o destinatário nem o link). As telas avisam antes; isto é a garantia.
  if (!emailHabilitado()) {
    console.warn(JSON.stringify({ email: "indisponivel", assunto }));
    throw new EmailIndisponivel();
  }
  // Testes de ponta a ponta: grava o e-mail num arquivo para o teste pegar o link.
  // Nunca em produção, mesmo que a variável exista por engano.
  const pastaTeste = process.env.E2E_EMAIL_DIR;
  if (pastaTeste && process.env.NODE_ENV !== "production") {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const path = await import("node:path");
    await mkdir(pastaTeste, { recursive: true });
    await writeFile(path.join(pastaTeste, `${para}.json`), JSON.stringify({ para, assunto, texto }));
    return;
  }

  const chave = process.env.RESEND_API_KEY;
  if (!chave) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY não configurada em produção.");
    }
    // Só em desenvolvimento (em produção a falta da chave já parou acima).
    console.info(`\n[e-mail] Para: ${para}\n[e-mail] Assunto: ${assunto}\n${texto}\n`);
    return;
  }
  const resend = new Resend(chave);
  const { data, error } = await resend.emails.send(
    {
      from: process.env.EMAIL_FROM ?? `${NOME_APP} <nao-responda@example.com>`,
      to: para,
      subject: assunto,
      text: texto,
      html,
    },
    idempotencia ? { idempotencyKey: idempotencia } : undefined,
  );
  // No log só o id do envio e o status: nunca o destinatário, o texto nem o link.
  if (error) {
    console.error(JSON.stringify({ email: "falhou", assunto, motivo: error.name }));
    throw new Error("Falha ao enviar e-mail.");
  }
  console.info(JSON.stringify({ email: "enviado", assunto, id: data?.id }));
}

function escapar(texto: string) {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** E-mail simples com um botão. Sem imagens nem rastreamento. */
export function emailComBotao(opcoes: { titulo: string; paragrafo: string; botao: string; url: string }) {
  const { titulo, paragrafo, botao, url } = opcoes;
  const texto = `${titulo}\n\n${paragrafo}\n\n${botao}: ${url}\n\nSe não foi você, ignore este e-mail.`;
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;padding:32px 16px;background:#f5f7fa;font-family:Arial,sans-serif;color:#0f1b2d">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e3e8ef;border-radius:10px;padding:32px">
<p style="margin:0 0 16px;font-weight:bold;font-size:15px">${escapar(NOME_APP)}</p>
<h1 style="margin:0 0 12px;font-size:20px">${escapar(titulo)}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#5b6878">${escapar(paragrafo)}</p>
<a href="${escapar(url)}" style="display:inline-block;background:#1f5fa8;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">${escapar(botao)}</a>
<p style="margin:24px 0 0;font-size:13px;color:#5b6878">Se não foi você, ignore este e-mail.</p>
</div></body></html>`;
  return { texto, html };
}
