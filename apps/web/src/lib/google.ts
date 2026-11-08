import "server-only";
import { type GoogleProfile, verifyGoogleIdToken } from "better-auth/social-providers";

// Login com Google. Só liga com GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET.
export const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? "";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? "";
export const googleLigado = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);

type Tokens = { idToken?: string };

/**
 * Lê o usuário do ID token do Google conferindo, aqui no servidor: assinatura
 * (chaves públicas do Google), emissor, audiência (o nosso Client ID), validade
 * e e-mail verificado pelo Google. O identificador da conta é o `sub`, que
 * nunca muda; o e-mail vale só para o cadastro. Foto não é usada.
 */
export async function usuarioDoGoogle(tokens: Tokens) {
  if (!tokens.idToken) return null;
  try {
    // Confere assinatura (chaves públicas do Google), emissor, audiência e idade do token.
    const payload = await verifyGoogleIdToken({ token: tokens.idToken, audience: GOOGLE_CLIENT_ID });
    if (!payload) return null;
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") return null;
    if (payload.email_verified !== true) return null;
    const nome = typeof payload.name === "string" && payload.name.trim() ? payload.name.trim().slice(0, 80) : "";
    return {
      user: {
        email: payload.email.toLowerCase(),
        name: nome || payload.email.split("@")[0] || "Aluno",
        emailVerified: true,
      },
      data: payload as unknown as GoogleProfile,
    };
  } catch {
    return null;
  }
}

export const socialGoogle = googleLigado
  ? {
      google: {
        clientId: GOOGLE_CLIENT_ID,
        clientSecret: GOOGLE_CLIENT_SECRET,
        // Escopos padrão (openid, email, profile): só identidade, nada de Drive, Agenda etc.
        prompt: "select_account" as const,
        getUserInfo: usuarioDoGoogle,
      },
    }
  : {};

/** Nome do cookie da confirmação de senha antes de vincular o Google. */
export const COOKIE_VINCULO = "vinculo_google";
export const VALIDADE_VINCULO_MS = 5 * 60 * 1000;
