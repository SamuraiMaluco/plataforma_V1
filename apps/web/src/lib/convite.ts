import "server-only";
import { hashToken, prisma } from "@app/db";

// Leitura do convite de professor pelo token do link. Fica fora do arquivo de
// Server Actions de propósito: lá, toda função exportada vira um endereço que
// qualquer um pode chamar (sem limite de tentativas). Aqui só o servidor usa.

const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

export type SituacaoConvite =
  | { ok: true; id: string; nome: string; email: string }
  | { ok: false; motivo: "invalido" | "expirado" | "usado" | "cancelado" };

export async function lerConvite(token: string): Promise<SituacaoConvite> {
  if (!TOKEN.test(token)) return { ok: false, motivo: "invalido" };
  const c = await prisma.conviteProfessor.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!c) return { ok: false, motivo: "invalido" };
  if (c.aceitoEm) return { ok: false, motivo: "usado" };
  if (c.canceladoEm) return { ok: false, motivo: "cancelado" };
  if (c.expiraEm <= new Date()) return { ok: false, motivo: "expirado" };
  return { ok: true, id: c.id, nome: c.nome, email: c.email };
}
