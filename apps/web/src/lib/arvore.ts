export type ItemPlano = { id: string; nome: string; paiId: string | null; questoes?: number };
export type No = ItemPlano & { filhos: No[]; nivel: number };

/** Lista plana (como vem do banco) -> árvore, com filhos em ordem alfabética. */
export function montarArvore(itens: ItemPlano[]): No[] {
  const porId = new Map<string, No>();
  for (const item of itens) porId.set(item.id, { ...item, filhos: [], nivel: 1 });
  const raizes: No[] = [];
  for (const no of porId.values()) {
    const pai = no.paiId ? porId.get(no.paiId) : undefined;
    if (pai) pai.filhos.push(no);
    else raizes.push(no);
  }
  const ordenar = (nos: No[], nivel: number) => {
    nos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    for (const n of nos) {
      n.nivel = nivel;
      ordenar(n.filhos, nivel + 1);
    }
  };
  ordenar(raizes, 1);
  return raizes;
}

/** Árvore -> lista em ordem de leitura, com o nível para indentar. */
export function achatar(nos: No[]): No[] {
  return nos.flatMap((n) => [n, ...achatar(n.filhos)]);
}

/** Caminho legível: "Concordância › Casos especiais". */
export function caminhos(itens: ItemPlano[]): Map<string, string> {
  const porId = new Map(itens.map((i) => [i.id, i]));
  const resultado = new Map<string, string>();
  for (const item of itens) {
    const partes = [item.nome];
    let atual = item.paiId ? porId.get(item.paiId) : undefined;
    while (atual) {
      partes.unshift(atual.nome);
      atual = atual.paiId ? porId.get(atual.paiId) : undefined;
    }
    resultado.set(item.id, partes.join(" › "));
  }
  return resultado;
}
