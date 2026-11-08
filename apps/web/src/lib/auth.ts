import "server-only";
import { prisma } from "@app/db";
import { SENHA_MAX, SENHA_MIN } from "@app/validators";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailComBotao, enviarEmail } from "./email";
import {
  MENSAGEM_LIMITE_SEGURANCA,
  type NomeRegra,
  registrarEvento,
  verificarLimite,
  zerarLimiteDoEmail,
} from "./seguranca";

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

export const auth = betterAuth({
  baseURL: urlBase,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: urlBase ? [urlBase] : [],
  database: prismaAdapter(prisma, { provider: "postgresql" }),

  user: {
    additionalFields: {
      // O papel existe no banco, mas nunca vem do formulário (input: false).
      // Para tornar alguém admin, veja o README.
      papel: { type: "string", required: false, input: false },
    },
  },

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: SENHA_MIN,
    maxPasswordLength: SENHA_MAX,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      const { texto, html } = emailComBotao({
        titulo: "Redefinir sua senha",
        paragrafo: "Recebemos um pedido para trocar a senha da sua conta. O link vale por 1 hora.",
        botao: "Escolher nova senha",
        url,
      });
      await enviarEmail({ para: user.email, assunto: "Redefinir sua senha", texto, html });
    },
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
    // Sessão de 30 dias, renovada a cada dia de uso.
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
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
    user: {
      create: {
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
