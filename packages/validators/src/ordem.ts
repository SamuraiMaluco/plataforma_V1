// Ordem das questões de um simulado.
//
// Admin: organiza por disciplina ou embaralha (a ordem salva no banco).
// Aluno: se o simulado é "embaralhado", cada tentativa tem a sua ordem,
// calculada a partir do id da tentativa (semente). Assim não precisa guardar
// nada: reabrir a prova, ver o resultado ou a correção mostra a mesma ordem.

export const ORDENS_SIMULADO = ["FIXA", "EMBARALHADA", "EMBARALHADA_POR_DISCIPLINA"] as const;
export type OrdemSimulado = (typeof ORDENS_SIMULADO)[number];

export const ROTULO_ORDEM: Record<OrdemSimulado, string> = {
  FIXA: "Fixa (a ordem montada aqui)",
  EMBARALHADA: "Embaralhada para cada aluno",
  EMBARALHADA_POR_DISCIPLINA: "Embaralhada para cada aluno, em blocos por disciplina",
};

type ComDisciplina = { disciplinaId: string };

/** Número aleatório (0 a 1) que sempre se repete para a mesma semente (FNV-1a + mulberry32). */
export function sorteadorComSemente(semente: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < semente.length; i++) {
    h ^= semente.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates com o sorteador dado (cópia; a lista original não muda). */
export function embaralharCom<T>(lista: readonly T[], sortear: () => number): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(sortear() * (i + 1));
    [copia[i], copia[j]] = [copia[j] as T, copia[i] as T];
  }
  return copia;
}

/**
 * Agrupa por disciplina, na ordem dada (edital); disciplina fora da lista vai
 * para o fim, na ordem em que aparece. Dentro de cada uma, mantém a ordem atual.
 */
export function organizarPorDisciplina<T extends ComDisciplina>(
  itens: readonly T[],
  ordemDisciplinas: string[] = [],
): T[] {
  const posicao = new Map(ordemDisciplinas.map((id, i) => [id, i]));
  const primeira = new Map<string, number>();
  itens.forEach((q, i) => {
    if (!primeira.has(q.disciplinaId)) primeira.set(q.disciplinaId, i);
  });
  const chave = (id: string) => posicao.get(id) ?? ordemDisciplinas.length + (primeira.get(id) ?? 0);
  // sort é estável: dentro da disciplina fica a ordem de antes.
  return [...itens].sort((a, b) => chave(a.disciplinaId) - chave(b.disciplinaId));
}

/** Blocos por disciplina (na ordem de `organizarPorDisciplina`), embaralhando dentro de cada bloco. */
export function embaralharDentroDasDisciplinas<T extends ComDisciplina>(
  itens: readonly T[],
  sortear: () => number,
  ordemDisciplinas: string[] = [],
): T[] {
  const blocos = new Map<string, T[]>();
  for (const q of organizarPorDisciplina(itens, ordemDisciplinas)) {
    blocos.set(q.disciplinaId, [...(blocos.get(q.disciplinaId) ?? []), q]);
  }
  return [...blocos.values()].flatMap((bloco) => embaralharCom(bloco, sortear));
}

/** A ordem que ESTE aluno vê nesta tentativa. */
export function ordemDaTentativa<T extends ComDisciplina>(
  itens: readonly T[],
  modo: OrdemSimulado,
  tentativaId: string,
): T[] {
  if (modo === "FIXA") return [...itens];
  const sortear = sorteadorComSemente(tentativaId);
  // Os blocos seguem a ordem montada pelo admin (primeira aparição de cada disciplina).
  return modo === "EMBARALHADA" ? embaralharCom(itens, sortear) : embaralharDentroDasDisciplinas(itens, sortear);
}
