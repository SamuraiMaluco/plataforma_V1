// Identidade visual configurável (Personalização do Site › Identidade).
//
// Só valores fechados ou conferidos: cores em hex validadas por contraste (WCAG),
// fontes entre as instaladas, tamanhos dentro de faixas seguras. Nenhum CSS livre.
// O padrão é a identidade "Sala de leitura" do design system (docs/design-system.md).

import { z } from "zod";
import { hrefSeguro } from "./links";

const hex = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use uma cor no formato #RRGGBB.")
  .transform((v) => v.toLowerCase());

// --- Contraste (WCAG 2.x) ----------------------------------------------------

function luminancia(cor: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(cor.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste entre duas cores #rrggbb (1 a 21). */
export function razaoContraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
}

/** Mistura duas cores (t = 0 → a, 1 → b). Usada para tons de hover e de fundo suave. */
export function misturar(a: string, b: string, t: number): string {
  const canal = (cor: string, i: number) => Number.parseInt(cor.slice(i, i + 2), 16);
  const out = [1, 3, 5].map((i) => Math.round(canal(a, i) * (1 - t) + canal(b, i) * t));
  return `#${out.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

// --- Tema ---------------------------------------------------------------------

export const FONTES = {
  editorial: { rotulo: "Editorial: títulos em serifa, interface sem serifa", titulo: "editorial", corpo: "interface" },
  moderna: { rotulo: "Moderna: tudo sem serifa", titulo: "interface", corpo: "interface" },
  leitura: { rotulo: "Leitura: tudo em serifa", titulo: "editorial", corpo: "editorial" },
} as const;

export const RAIOS = { reto: 4, suave: 10, padrao: 18, arredondado: 28 } as const;
export const LARGURAS = { estreita: 1040, padrao: 1152, larga: 1280, ampla: 1440 } as const;
export const ESCALAS_TEXTO = { compacta: 0.94, padrao: 1, ampla: 1.08 } as const;

const linkMenu = z.object({
  texto: z.string().trim().min(1, "Escreva o texto do link.").max(30),
  href: z.string().trim().refine(hrefSeguro, "Link não permitido."),
});

export const temaSchema = z
  .object({
    nome: z.string().trim().max(60).default(""),
    logoMidiaId: z.uuid().nullable().default(null),
    faviconMidiaId: z.uuid().nullable().default(null),
    cores: z
      .object({
        acao: hex.default("#275c49"),
        destaque: hex.default("#dab77a"),
        escuro: hex.default("#172d28"),
        claro: hex.default("#f5f3ed"),
        texto: hex.default("#172d28"),
      })
      .default({ acao: "#275c49", destaque: "#dab77a", escuro: "#172d28", claro: "#f5f3ed", texto: "#172d28" }),
    fontes: z.enum(["editorial", "moderna", "leitura"]).default("editorial"),
    escalaTexto: z.enum(["compacta", "padrao", "ampla"]).default("padrao"),
    raio: z.enum(["reto", "suave", "padrao", "arredondado"]).default("padrao"),
    botoes: z.enum(["pilula", "arredondado", "reto"]).default("pilula"),
    sombras: z.enum(["nenhuma", "suave", "media"]).default("suave"),
    cartoes: z.enum(["borda", "sombra", "plano"]).default("borda"),
    largura: z.enum(["estreita", "padrao", "larga", "ampla"]).default("padrao"),
    decoracao: z.enum(["nenhuma", "bolinhas"]).default("nenhuma"),
    animacoes: z.boolean().default(true),
    cabecalho: z
      .object({
        estilo: z.enum(["escuro", "claro"]).default("escuro"),
        fixo: z.boolean().default(false),
        links: z
          .array(linkMenu)
          .max(6)
          .default([
            { texto: "Cursos", href: "/catalogo" },
            { texto: "Como funciona", href: "#como-estudar" },
          ]),
        mostrarEntrar: z.boolean().default(true),
        botao: z
          .object({
            texto: z.string().trim().max(30).default("Criar conta"),
            href: z
              .string()
              .trim()
              .refine((v) => v === "" || hrefSeguro(v), "Link não permitido.")
              .default("/cadastro"),
          })
          .default({ texto: "Criar conta", href: "/cadastro" }),
      })
      .default({
        estilo: "escuro",
        fixo: false,
        links: [
          { texto: "Cursos", href: "/catalogo" },
          { texto: "Como funciona", href: "#como-estudar" },
        ],
        mostrarEntrar: true,
        botao: { texto: "Criar conta", href: "/cadastro" },
      }),
    rodape: z
      .object({
        descricao: z.string().trim().max(200).default("Plataforma de estudos para concursos públicos."),
        links: z
          .array(linkMenu)
          .max(12)
          .default([
            { texto: "Cursos", href: "/catalogo" },
            { texto: "Entrar", href: "/entrar" },
            { texto: "Criar conta", href: "/cadastro" },
          ]),
        mostrarLegais: z.boolean().default(true),
      })
      .default({
        descricao: "Plataforma de estudos para concursos públicos.",
        links: [
          { texto: "Cursos", href: "/catalogo" },
          { texto: "Entrar", href: "/entrar" },
          { texto: "Criar conta", href: "/cadastro" },
        ],
        mostrarLegais: true,
      }),
  })
  .superRefine((t, ctx) => {
    // Contraste mínimo AA (4,5:1 para texto) nas combinações que o site usa.
    const regras: [string, string, string, string][] = [
      ["cores.texto", t.cores.texto, t.cores.claro, "O texto precisa de contraste com o fundo claro"],
      ["cores.texto", t.cores.texto, "#ffffff", "O texto precisa de contraste com o branco dos cartões"],
      ["cores.acao", "#ffffff", t.cores.acao, "O texto branco dos botões precisa de contraste com a cor de ação"],
      ["cores.acao", t.cores.acao, t.cores.claro, "Links na cor de ação precisam de contraste com o fundo claro"],
      ["cores.escuro", "#ffffff", t.cores.escuro, "Texto claro precisa de contraste com o fundo escuro"],
      ["cores.destaque", t.cores.destaque, t.cores.escuro, "O destaque precisa de contraste com o fundo escuro"],
      ["cores.destaque", t.cores.escuro, t.cores.destaque, "O texto do botão de destaque precisa de contraste"],
    ];
    for (const [caminho, frente, fundo, msg] of regras) {
      const r = razaoContraste(frente, fundo);
      if (r < 4.5) {
        ctx.addIssue({ code: "custom", path: caminho.split("."), message: `${msg} (${r}:1; o mínimo é 4,5:1).` });
      }
    }
  });

export type Tema = z.infer<typeof temaSchema>;
export const TEMA_PADRAO: Tema = temaSchema.parse({});

/** Leitura tolerante do tema publicado: inválido volta ao padrão (nunca quebra o site). */
export function lerTema(bruto: unknown): Tema {
  const r = temaSchema.safeParse(bruto ?? {});
  if (r.success) return r.data;
  // Contraste ou campo ruim: mantém o que for válido campo a campo? Mais seguro: padrão inteiro.
  return TEMA_PADRAO;
}

/**
 * Variáveis CSS do tema (só valores já validados: hex, números de tabelas fixas).
 * Aplicadas no elemento raiz das páginas do site; os componentes do site usam estas
 * variáveis e os nomes do design system.
 */
// Tons derivados do design system original: com a cor padrão, ficam exatamente
// os de antes (a identidade atual não muda nem um pixel).
const DERIVADOS_ORIGINAIS = {
  acaoEscuro: "#1d4637",
  acaoClaro: "#e5eee8",
  destaqueClaro: "#e6c993",
  escuro2: "#1f3a33",
  claroBorda: "#e4dfd3",
};

export function variaveisDoTema(t: Tema): Record<string, string> {
  const c = t.cores;
  const p = TEMA_PADRAO.cores;
  const original = <T extends string>(igual: boolean, chave: keyof typeof DERIVADOS_ORIGINAIS, calculado: T) =>
    igual ? DERIVADOS_ORIGINAIS[chave] : calculado;
  const sombra = {
    nenhuma: "none",
    suave: "0 1px 2px rgb(0 0 0 / 0.06)",
    media: "0 10px 30px -12px rgb(0 0 0 / 0.28)",
  }[t.sombras];
  const raio = RAIOS[t.raio];
  const raioBotao = { pilula: 999, arredondado: Math.min(raio, 14), reto: 4 }[t.botoes];
  const fonte = FONTES[t.fontes];
  const familia = (q: "editorial" | "interface") => `var(--font-${q})`;
  return {
    "--color-esmeralda": c.acao,
    "--color-foco": c.acao,
    "--color-esmeralda-escuro": original(c.acao === p.acao, "acaoEscuro", misturar(c.acao, "#000000", 0.22)),
    "--color-foco-escuro": original(c.acao === p.acao, "acaoEscuro", misturar(c.acao, "#000000", 0.22)),
    "--color-esmeralda-claro": original(c.acao === p.acao, "acaoClaro", misturar(c.acao, "#ffffff", 0.88)),
    "--color-foco-claro": original(c.acao === p.acao, "acaoClaro", misturar(c.acao, "#ffffff", 0.88)),
    "--color-dourado": c.destaque,
    "--color-dourado-claro": original(
      c.destaque === p.destaque,
      "destaqueClaro",
      misturar(c.destaque, "#ffffff", 0.25),
    ),
    "--color-floresta": c.escuro,
    "--color-oceano": c.escuro,
    "--color-floresta-2": original(c.escuro === p.escuro, "escuro2", misturar(c.escuro, "#ffffff", 0.06)),
    "--color-papel": c.claro,
    "--color-superficie": c.claro,
    "--color-papel-borda": original(
      c.claro === p.claro && c.texto === p.texto,
      "claroBorda",
      misturar(c.claro, c.texto, 0.12),
    ),
    "--color-tinta": c.texto,
    "--site-raio": `${raio}px`,
    "--site-raio-botao": `${raioBotao}px`,
    "--site-sombra": sombra,
    "--site-largura": `${LARGURAS[t.largura]}px`,
    "--site-escala": String(ESCALAS_TEXTO[t.escalaTexto]),
    "--site-fonte-titulo": familia(fonte.titulo),
    "--site-fonte-corpo": familia(fonte.corpo),
  };
}
