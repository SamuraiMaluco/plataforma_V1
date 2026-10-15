import "server-only";
import { prisma } from "@app/db";
import { SENHA_MAX, SENHA_MIN } from "@app/validators";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { emailComBotao, enviarEmail } from "./email";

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

  // Limite de tentativas guardado no banco (vale para todas as instâncias).
  // Desligado em desenvolvimento para não travar quem está testando.
  rateLimit: {
    enabled: process.env.NODE_ENV === "production",
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/request-password-reset": { window: 60, max: 3 },
      "/send-verification-email": { window: 60, max: 3 },
    },
  },

  telemetry: { enabled: false },

  // nextCookies precisa ser o último plugin.
  plugins: [nextCookies()],
});

export type Sessao = typeof auth.$Infer.Session;
