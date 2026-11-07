"use server";

import { prisma } from "@app/db";
import { despesaSchema, diaEmSaoPaulo } from "@app/validators";
import { refresh } from "next/cache";
import { z } from "zod";
import { falhaDeValidacao, gravar, lerFormulario, type Resultado } from "@/lib/acao";
import { exigirAdminNaAcao } from "@/lib/sessao";

// Despesas do financeiro: o admin lança o que gasta para ver a renda líquida.

const idSchema = z.uuid();
const MAX_DESPESAS = 5000;

export async function salvarDespesa(_: Resultado | null, fd: FormData): Promise<Resultado> {
  await exigirAdminNaAcao();
  const valores = lerFormulario(fd);
  const v = despesaSchema.safeParse(valores);
  if (!v.success) return falhaDeValidacao(v.error, valores);
  if ((await prisma.despesa.count()) >= MAX_DESPESAS) {
    return { ok: false, mensagem: "Limite de despesas lançadas atingido. Apague as antigas.", valores };
  }
  return gravar(
    async () => {
      await prisma.despesa.create({
        data: {
          descricao: v.data.descricao,
          categoria: v.data.categoria,
          valorCentavos: v.data.valor,
          // Data pura (sem hora): meia-noite UTC, gravada como DATE.
          data: new Date(`${v.data.data}T00:00:00Z`),
          mensal: v.data.mensal,
          ate: v.data.ate ? new Date(`${v.data.ate}T00:00:00Z`) : null,
        },
      });
      refresh();
      return { ok: true, mensagem: "Despesa lançada." };
    },
    {},
    valores,
  );
}

export async function apagarDespesa(id: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Despesa inválida." };
  return gravar(async () => {
    await prisma.despesa.delete({ where: { id } });
    refresh();
    return { ok: true, mensagem: "Despesa apagada." };
  }, {});
}

/** Despesa mensal que acabou (cancelou o serviço): deixa de contar depois deste mês. */
export async function encerrarDespesa(id: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Despesa inválida." };
  const d = await prisma.despesa.findUnique({ where: { id }, select: { mensal: true, data: true, ate: true } });
  if (!d?.mensal || d.ate) return { ok: false, mensagem: "Só despesa mensal em andamento pode ser encerrada." };
  const hoje = new Date(`${diaEmSaoPaulo(new Date())}T00:00:00Z`);
  return gravar(async () => {
    // Se começou no futuro, encerra no próprio início (conta um mês).
    await prisma.despesa.update({ where: { id }, data: { ate: hoje < d.data ? d.data : hoje } });
    refresh();
    return { ok: true, mensagem: "Despesa encerrada: deixa de contar a partir do mês que vem." };
  }, {});
}
