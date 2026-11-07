import { describe, expect, it } from "vitest";
import { embaralharDentroDasDisciplinas, ordemDaTentativa, organizarPorDisciplina, sorteadorComSemente } from "./index";

const itens = [
  { id: "1", disciplinaId: "port" },
  { id: "2", disciplinaId: "dir" },
  { id: "3", disciplinaId: "port" },
  { id: "4", disciplinaId: "rl" },
  { id: "5", disciplinaId: "dir" },
  { id: "6", disciplinaId: "port" },
  { id: "7", disciplinaId: "rl" },
  { id: "8", disciplinaId: "port" },
];
const ids = (l: { id: string }[]) => l.map((x) => x.id);
// Disciplinas em blocos contíguos: cada uma aparece num trecho só.
const emBlocos = (l: { disciplinaId: string }[]) =>
  l.every(
    (q, i) =>
      i === 0 ||
      q.disciplinaId === l[i - 1]?.disciplinaId ||
      !l.slice(0, i).some((x) => x.disciplinaId === q.disciplinaId),
  );

describe("ordem do simulado", () => {
  it("organiza por disciplina na ordem do edital, mantendo a ordem dentro de cada uma", () => {
    expect(ids(organizarPorDisciplina(itens, ["dir", "port", "rl"]))).toEqual(["2", "5", "1", "3", "6", "8", "4", "7"]);
    // Sem edital: na ordem em que cada disciplina aparece primeiro.
    expect(ids(organizarPorDisciplina(itens))).toEqual(["1", "3", "6", "8", "2", "5", "4", "7"]);
  });

  it("embaralha dentro de cada disciplina sem misturar os blocos", () => {
    const r = embaralharDentroDasDisciplinas(itens, sorteadorComSemente("x"), ["dir", "port", "rl"]);
    expect(r.map((q) => q.disciplinaId)).toEqual(["dir", "dir", "port", "port", "port", "port", "rl", "rl"]);
    expect(ids(r).sort()).toEqual(ids(itens).sort());
  });

  it("cada tentativa tem a sua ordem, e a mesma tentativa sempre vê a mesma", () => {
    const a = ordemDaTentativa(itens, "EMBARALHADA", "tentativa-a");
    expect(ids(ordemDaTentativa(itens, "EMBARALHADA", "tentativa-a"))).toEqual(ids(a));
    expect(ids(a).sort()).toEqual(ids(itens).sort());
    // Em 20 tentativas, aparece mais de uma ordem (não é sempre a mesma).
    const ordens = new Set(
      Array.from({ length: 20 }, (_, i) => ids(ordemDaTentativa(itens, "EMBARALHADA", `t${i}`)).join()),
    );
    expect(ordens.size).toBeGreaterThan(5);
    expect(ids(ordemDaTentativa(itens, "FIXA", "qualquer"))).toEqual(ids(itens));
    for (let i = 0; i < 20; i++)
      expect(emBlocos(ordemDaTentativa(itens, "EMBARALHADA_POR_DISCIPLINA", `t${i}`))).toBe(true);
  });
});
