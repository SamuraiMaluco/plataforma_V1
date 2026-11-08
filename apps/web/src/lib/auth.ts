import "server-only";
import { prisma, resumirNavegador } from "@app/db";
import { SENHA_MAX, SENHA_MIN } from "@app/validators";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { adapterSeguro } from "./adapter-seguro";
import { COOKIE_SEGURO, NOME_COOKIE_SESSAO } from "./cookies-sessao";
import { emailComBotao, enviarEmail } from "./email";
import {
  MENSAGEM_LIMITE_SEGURANCA,
  type NomeRegra,
  registrarEvento,
  verificarLimite,
  zerarLimiteDoEmail,
} from "./seguranca";
import { VERSAO_TERMOS } from "./termos";

// Rotas do Better Auth com limite de tentativas próprio (lib/seguranca.ts).
const LIMITE_POR_ROTA: Record<string, NomeRegra> = {
  "/sign-in/email": "LOGIN",
  "/sign-up/email": "CADASTRO",
  "/send-verification-email": "REENVIO_CONFIRMACAO",
  "/verify-email": "CONFIRMAR_EMAIL",
  "/sign-in/social": "OAUTH_LOGIN",
  "/callback/:id": "OAUTH_LOGIN",
  "/link-social": "OAUTH_VINCULO",
};

const emailDoCorpo = (corpo: unknown) =>
  corpo && typeof corpo === "object" && "email" in corpo && typeof corpo.email === "string" ? corpo.email : undefined;

const urlBase = process.env.BETTER_AUTH_URL;

const HORA = 60 * 60;
const DIA = 24 * HORA;
/** Sessão sem "manter conectado": cookie some ao fechar o navegador; no servidor vale até 7 dias. */
export const DURACAO_SESSAO_NORMAL = 7 * DIA;

// Rotas do Better Auth que este projeto não usa ou substitui por ações próprias
// (troca de senha e de e-mail, redefinição, sessões, vínculo de contas). Fora do
// ar, ninguém consegue chamá-las direto para pular as regras daqui.
const ROTAS_DESLIGADAS = [
  "/change-password",
  "/change-email",
  "/request-password-reset",
  "/reset-password",
  "/reset-password/:token",
  "/list-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/update-session",
  "/delete-user",
  "/delete-user/callback",
  "/verify-password",
  "/list-accounts",
  "/unlink-account",
  "/account-info",
  "/get-access-token",
  "/refresh-token",
];

export const auth = betterAuth({
  baseURL: urlBase,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: urlBase ? [urlBase] : [],
  // Tokens de sessão só em SHA-256 no banco e teto absoluto de 90 dias (lib/adapter-seguro.ts).
  database: adapterSeguro(prismaAdapter(prisma, { provider: "postgresql" })),
  disabledPaths: ROTAS_DESLIGADAS,

  user: {
    additionalFields: {
      // O papel existe no banco, mas nunca vem do formulário (input: false).
      // Para tornar alguém admin, veja o README.
      papel: { type: "string", required: false, input: false },
      // Aceite dos Termos: gravado pelo servidor (databaseHooks), nunca vindo do formulário.
      termosVersaoAceita: { type: "string", required: false, input: false },
      termosAceitosEm: { type: "date", required: false, input: false },
    },
  },

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: SENHA_MIN,
    maxPasswordLength: SENHA_MAX,
    // Redefinição de senha é nossa (lib/conta.ts): token de 32 bytes em hash,
    // 30 minutos, uso único, tudo numa transação.
  },

  emailVerification: {
    sendOnSignUp: true,
    // Quem tenta entrar sem ter confirmado recebe o link de novo.
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      const { texto, html } = emailComBotao({
        titulo: "Confirme seu e-mail",
        paragrafo: `Olá, ${user.name}. Falta só confirmar seu e-mail para começar a resolver questões.`,
        botao: "Confirmar e-mail",
        url,
      });
      await enviarEmail({ para: user.email, assunto: "Confirme seu e-mail", texto, html });
    },
  },

  session: {
    // "Manter conectado": vence depois de 30 dias SEM USO (a validade anda a
    // cada uso, gravando no banco no máximo a cada 6 horas). Teto absoluto de
    // 90 dias desde o login, mesmo com uso (adapter-seguro.ts). Sessão normal:
    // ver databaseHooks.session.
    expiresIn: 30 * DIA,
    updateAge: 6 * HORA,
  },

  // Tokens de verificação (ex.: estado do login com Google) também só em hash.
  verification: { storeIdentifier: "hashed" },

  advanced: {
    // O prefixo __Secure- automático é trocado pelo __Host- (mais forte), no nome abaixo.
    useSecureCookies: false,
    defaultCookieAttributes: { secure: COOKIE_SEGURO, httpOnly: true, sameSite: "lax", path: "/" },
    cookies: { session_token: { name: NOME_COOKIE_SESSAO } },
  },

  // O limite embutido do Better Auth fica desligado: ele guardava o IP cru e,
  // sem IP confiável atrás do proxy, juntava todo mundo num contador só. O
  // nosso (lib/seguranca.ts) roda nos hooks abaixo.
  rateLimit: { enabled: false },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const regra = LIMITE_POR_ROTA[ctx.path];
      if (!regra) return;
      const r = await verificarLimite(regra, { cabecalhos: ctx.headers, email: emailDoCorpo(ctx.body) });
      if (!r.ok) {
        await registrarEvento(regra === "LOGIN" ? "RATE_LIMIT_LOGIN" : "RATE_LIMIT", {
          cabecalhos: ctx.headers,
          email: emailDoCorpo(ctx.body),
          detalhe: regra,
        });
        throw new APIError(
          "TOO_MANY_REQUESTS",
          { message: MENSAGEM_LIMITE_SEGURANCA, code: "MUITAS_TENTATIVAS" },
          { "Retry-After": String(r.segundos) },
        );
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-in/email") {
        const email = emailDoCorpo(ctx.body);
        const sessao = ctx.context.newSession;
        if (sessao) {
          if (email) await zerarLimiteDoEmail("LOGIN", ctx.headers, email);
          await registrarEvento("LOGIN_SUCESSO", { cabecalhos: ctx.headers, usuarioId: sessao.user.id });
        } else {
          const retorno = ctx.context.returned;
          const codigo =
            retorno instanceof APIError && typeof retorno.body?.code === "string" ? retorno.body.code : "desconhecido";
          // Muitas tentativas já foram registradas no "before".
          if (codigo !== "MUITAS_TENTATIVAS") {
            await registrarEvento("LOGIN_FALHA", { cabecalhos: ctx.headers, email, detalhe: codigo });
          }
        }
      }
    }),
  },

  databaseHooks: {
    session: {
      create: {
        before: async (sessao, ctx) => {
          const corpo = ctx?.body as { rememberMe?: unknown } | undefined;
          const normal = corpo?.rememberMe === false;
          return {
            data: {
              ...sessao,
              // Nada de IP nem User-Agent inteiro: só "Chrome · Windows", para a
              // pessoa reconhecer o aparelho na lista de sessões.
              ipAddress: null,
              userAgent: resumirNavegador(sessao.userAgent),
              ...(normal ? { expiresAt: new Date(Date.now() + DURACAO_SESSAO_NORMAL * 1000) } : {}),
            },
          };
        },
      },
    },
    user: {
      create: {
        // Cadastro com e-mail e senha exige o aceite dos Termos (a caixa do
        // formulário), e o servidor grava a versão e a data. Quem entra pelo
        // Google aceita na primeira tela depois do login (/aceitar-termos).
        before: async (usuario, ctx) => {
          if (ctx?.path !== "/sign-up/email") return;
          const corpo = ctx.body as { aceiteTermos?: unknown } | undefined;
          if (corpo?.aceiteTermos !== true) {
            throw new APIError("BAD_REQUEST", {
              message: "Para criar a conta, aceite os Termos de uso.",
              code: "TERMOS_NAO_ACEITOS",
            });
          }
          return { data: { ...usuario, termosVersaoAceita: VERSAO_TERMOS, termosAceitosEm: new Date() } };
        },
        // Aqui (e não no hook da rota) porque o cadastro com e-mail repetido
        // responde igual ao de sucesso, de propósito: só conta conta criada de verdade.
        after: async (usuario, ctx) => {
          await registrarEvento("CADASTRO_SUCESSO", { cabecalhos: ctx?.headers, usuarioId: usuario.id });
        },
      },
    },
  },

  telemetry: { enabled: false },

  // nextCookies precisa ser o último plugin.
  plugins: [nextCookies()],
});

export type Sessao = typeof auth.$Infer.Session;
