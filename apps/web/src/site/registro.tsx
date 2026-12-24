import type { Secao, TipoSecao } from "@app/validators";
import type { ReactNode } from "react";
import type { Contexto, Tom } from "./base";
import { Campanha } from "./secoes/campanha";
import {
  Cartoes,
  Chamada,
  Contato,
  Divisor,
  Galeria,
  MidiaSecao,
  Perguntas,
  Recursos,
  Redes,
  Texto,
  TextoMidia,
} from "./secoes/conteudo";
import { Hero } from "./secoes/hero";
import { Indicadores } from "./secoes/indicadores";
import { Depoimentos, Professores } from "./secoes/pessoas";
import { Vitrine } from "./secoes/vitrine";

// Registro: tipo de seção → componente que desenha. Um tipo novo = uma linha
// aqui + a definição em packages/validators/src/site/secoes.ts. O TypeScript
// acusa se faltar algum tipo.

export type PropsSecao<T extends TipoSecao> = { secao: Secao<T>; ctx: Contexto; tom: Tom; nivel: 1 | 2 };

export const RENDERIZADORES: { [T in TipoSecao]: (p: PropsSecao<T>) => ReactNode } = {
  hero: Hero,
  vitrine: Vitrine,
  professores: Professores,
  indicadores: Indicadores,
  depoimentos: Depoimentos,
  campanha: Campanha,
  texto: Texto,
  midia: MidiaSecao,
  textoMidia: TextoMidia,
  galeria: Galeria,
  cartoes: Cartoes,
  recursos: Recursos,
  perguntas: Perguntas,
  chamada: Chamada,
  redes: Redes,
  contato: Contato,
  divisor: Divisor,
};
