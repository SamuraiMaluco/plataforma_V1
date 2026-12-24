// Catálogo de tipos de seção da Personalização do Site.
//
// Para criar um tipo novo: acrescente a definição aqui (campos + padrão) e o
// componente que desenha em apps/web/src/site/secoes/ com uma linha no registro
// de lá. Nada mais muda: validação, leitura tolerante e formulário do editor
// saem dos campos.

import { z } from "zod";
import { errosPorCampo } from "../util";
import {
  type Campos,
  type ConfigDe,
  data,
  escolha,
  lerTolerante,
  liga,
  link,
  lista,
  midia,
  numero,
  referencias,
  rico,
  schemaEstrito,
  texto,
  videoUrl,
} from "./campos";
import { ancoraValida } from "./links";

// --- Opções reutilizadas --------------------------------------------------------

const FUNDOS = [
  ["branco", "Branco"],
  ["claro", "Papel (claro)"],
  ["escuro", "Escuro (cor da marca)"],
  ["acao", "Cor de ação"],
] as const;

const botoes = (max = 2) =>
  lista(
    "Botões",
    {
      texto: texto("Texto do botão", { max: 40, obrigatorio: true }),
      href: link("Leva para", { obrigatorio: true }),
      estilo: escolha(
        "Estilo",
        [
          ["principal", "Principal"],
          ["secundario", "Secundário (contorno)"],
        ],
        "principal",
      ),
    },
    { max, rotuloItem: "Botão" },
  );

export const ICONES = [
  ["livro", "Livro"],
  ["video", "Vídeo"],
  ["questao", "Questão"],
  ["relogio", "Relógio"],
  ["grafico", "Gráfico"],
  ["alvo", "Alvo"],
  ["certificado", "Certificado"],
  ["professor", "Professor"],
  ["celular", "Celular"],
  ["escudo", "Escudo"],
  ["estrela", "Estrela"],
  ["calendario", "Calendário"],
  ["pdf", "PDF"],
  ["conversa", "Conversa"],
  ["check", "Visto"],
  ["foguete", "Foguete"],
] as const;

// --- Aparência comum a toda seção ---------------------------------------------

export const camposAparencia = {
  fundo: escolha("Fundo da seção", FUNDOS, "branco"),
  espacamento: escolha(
    "Espaço em cima e embaixo",
    [
      ["compacto", "Compacto"],
      ["normal", "Normal"],
      ["amplo", "Amplo"],
    ],
    "normal",
  ),
  largura: escolha(
    "Largura do conteúdo",
    [
      ["estreita", "Estreita (texto)"],
      ["normal", "Normal"],
      ["total", "Tela inteira"],
    ],
    "normal",
  ),
  ancora: texto("Âncora (para links #)", {
    max: 41,
    ajuda: "Opcional. Letras minúsculas, números e hífen. Ex.: cursos → link #cursos.",
  }),
} satisfies Campos;
export type Aparencia = ConfigDe<typeof camposAparencia>;

// --- Tipos de seção -------------------------------------------------------------

type Definicao<C extends Campos> = {
  nome: string;
  descricao: string;
  grupo: "Destaques" | "Cursos e pessoas" | "Conteúdo" | "Contato e chamadas" | "Estrutura";
  campos: C;
  /** Configuração de uma seção recém-adicionada. */
  inicial: Partial<ConfigDe<C>>;
  aparenciaInicial?: Partial<Aparencia>;
  /** Regras que dependem de mais de um campo (servidor). */
  validar?: (c: ConfigDe<C>) => { caminho: string; mensagem: string }[];
};
const definir = <C extends Campos>(d: Definicao<C>) => d;

export const TIPOS_SECAO = {
  hero: definir({
    nome: "Banner principal",
    descricao: "Título, chamada, botões e, ao lado, a questão demonstrativa, uma imagem ou um vídeo.",
    grupo: "Destaques",
    campos: {
      layout: escolha(
        "Formato",
        [
          ["questao", "Com a questão demonstrativa"],
          ["midia", "Com imagem ou vídeo ao lado"],
          ["centralizado", "Texto centralizado"],
          ["colunas", "Duas colunas de texto"],
        ],
        "questao",
      ),
      titulo: texto("Título", { max: 120, obrigatorio: true }),
      subtitulo: texto("Subtítulo", { max: 160 }),
      descricao: texto("Descrição", { max: 500, multilinha: true }),
      botoes: botoes(),
      imagemLateral: midia("Imagem ao lado", "imagem", "No formato com imagem ou vídeo."),
      videoLateral: videoUrl("Vídeo ao lado (YouTube ou Vimeo)", { ajuda: "Usado no lugar da imagem, se preenchido." }),
      videoLateralArquivo: midia("Ou vídeo enviado ao lado", "video"),
      colunaExtra: texto("Texto da segunda coluna", { max: 500, multilinha: true }),
      imagemFundo: midia("Imagem de fundo", "imagem"),
      videoFundo: midia("Vídeo de fundo (sem som, opcional)", "video"),
      sobreposicao: escolha(
        "Escurecer o fundo (contraste)",
        [
          ["suave", "Suave"],
          ["media", "Média"],
          ["forte", "Forte"],
        ],
        "media",
      ),
      gradiente: liga("Gradiente sobre o fundo", false),
      alinhamento: escolha(
        "Alinhamento do texto",
        [
          ["esquerda", "À esquerda"],
          ["centro", "Centralizado"],
        ],
        "esquerda",
      ),
      ladoMidia: escolha(
        "Lado da questão, imagem ou vídeo",
        [
          ["direita", "Direita"],
          ["esquerda", "Esquerda"],
        ],
        "direita",
      ),
      altura: escolha(
        "Altura",
        [
          ["compacta", "Compacta"],
          ["media", "Média"],
          ["alta", "Alta"],
          ["tela", "Tela inteira"],
        ],
        "media",
      ),
    },
    inicial: { titulo: "Estude para o seu concurso com método." },
    aparenciaInicial: { fundo: "escuro", espacamento: "amplo" },
  }),

  vitrine: definir({
    nome: "Vitrine de cursos",
    descricao: "Cursos do catálogo, escolhidos à mão ou automaticamente. Preço e acesso vêm do curso.",
    grupo: "Cursos e pessoas",
    campos: {
      titulo: texto("Título", { max: 100, padrao: "Cursos abertos" }),
      descricao: texto("Descrição", { max: 300, multilinha: true }),
      modo: escolha(
        "Quais cursos",
        [
          ["catalogo", "Na ordem do catálogo (A a Z)"],
          ["recentes", "Os mais novos"],
          ["manual", "Escolher à mão (destaques)"],
          ["gratuitos", "Só os gratuitos"],
          ["maisVendidos", "Os mais vendidos (pedidos pagos)"],
          ["materia", "De uma matéria"],
        ],
        "catalogo",
      ),
      cursos: referencias("Cursos (na ordem)", "cursos", 12, "Só no modo escolher à mão."),
      materia: referencias("Matéria", "disciplinas", 1, "Só no modo de uma matéria."),
      quantidade: numero("Quantos cursos mostrar", { min: 1, max: 12, padrao: 3 }),
      layout: escolha(
        "Formato",
        [
          ["lista", "Lista"],
          ["grade", "Grade"],
          ["carrossel", "Carrossel"],
        ],
        "lista",
      ),
      mostrarPreco: liga("Mostrar preço", true),
      mostrarAcesso: liga("Mostrar tempo de acesso", true),
      mostrarConteudo: liga("Mostrar o que vem no curso", true),
      mostrarAutor: liga("Mostrar o professor responsável", true),
      linkCatalogo: liga("Link para o catálogo completo", true),
    },
    inicial: { titulo: "Cursos abertos" },
    aparenciaInicial: { ancora: "cursos" },
    validar: (c) => [
      ...(c.modo === "manual" && c.cursos.length === 0
        ? [{ caminho: "cursos", mensagem: "Escolha ao menos um curso." }]
        : []),
      ...(c.modo === "materia" && c.materia.length === 0
        ? [{ caminho: "materia", mensagem: "Escolha a matéria." }]
        : []),
    ],
  }),

  professores: definir({
    nome: "Professores",
    descricao: "Equipe com foto, formação e biografia (cadastro em Personalização › Professores).",
    grupo: "Cursos e pessoas",
    campos: {
      titulo: texto("Título", { max: 100, padrao: "Quem ensina" }),
      descricao: texto("Descrição", { max: 300, multilinha: true }),
      modo: escolha(
        "Quais professores",
        [
          ["todos", "Todos os visíveis no site"],
          ["manual", "Escolher à mão"],
        ],
        "todos",
      ),
      professores: referencias("Professores (na ordem)", "professores", 24),
      layout: escolha(
        "Formato",
        [
          ["cartoes", "Cartões"],
          ["grade", "Grade compacta"],
          ["lista", "Lista"],
          ["carrossel", "Carrossel"],
        ],
        "cartoes",
      ),
      mostrarBio: liga("Mostrar biografia", true),
      mostrarRedes: liga("Mostrar redes sociais", true),
      mostrarCursos: liga("Mostrar os cursos de cada um", true),
    },
    inicial: { titulo: "Quem ensina" },
  }),

  indicadores: definir({
    nome: "Indicadores e aprovações",
    descricao: "Números REAIS com período e fonte. Sem números cadastrados, a seção não aparece.",
    grupo: "Destaques",
    campos: {
      titulo: texto("Título", { max: 100, padrao: "Resultados" }),
      descricao: texto("Descrição", { max: 300, multilinha: true }),
      layout: escolha(
        "Formato",
        [
          ["cartoes", "Cartões com números"],
          ["barras", "Barras"],
          ["evolucao", "Evolução ao longo do tempo"],
        ],
        "cartoes",
      ),
      itens: lista(
        "Números",
        {
          rotulo: texto("O que é", { max: 60, obrigatorio: true, ajuda: "Ex.: alunos aprovados no concurso X" }),
          valor: numero("Valor", { min: 0, max: 10_000_000, passo: 0.1 }),
          unidade: escolha(
            "Unidade",
            [
              ["numero", "Número"],
              ["percentual", "Percentual (%)"],
            ],
            "numero",
          ),
          detalhe: texto("Detalhe", { max: 120 }),
        },
        { max: 8, rotuloItem: "Número" },
      ),
      serie: lista(
        "Evolução (para o formato de evolução)",
        {
          periodo: texto("Período", { max: 20, obrigatorio: true }),
          valor: numero("Valor", { min: 0, max: 10_000_000, passo: 0.1 }),
        },
        { max: 12, rotuloItem: "Período" },
      ),
      periodo: texto("Período de referência", { max: 80, ajuda: "Ex.: concursos de 2025" }),
      fonte: texto("Origem dos dados e metodologia", {
        max: 400,
        multilinha: true,
        ajuda: "Obrigatório com números: de onde vêm e como foram contados.",
      }),
      animar: liga("Contadores animados (respeita quem prefere menos movimento)", false),
    },
    inicial: { titulo: "Resultados" },
    validar: (c) => {
      const temNumero = c.itens.length > 0 || c.serie.length > 0;
      const e: { caminho: string; mensagem: string }[] = [];
      if (temNumero && !c.fonte)
        e.push({ caminho: "fonte", mensagem: "Informe a origem e a metodologia dos números." });
      if (temNumero && !c.periodo) e.push({ caminho: "periodo", mensagem: "Informe o período de referência." });
      c.itens.forEach((i, n) => {
        if (i.valor === null) e.push({ caminho: `itens.${n}.valor`, mensagem: "Informe o valor." });
        if (i.unidade === "percentual" && (i.valor ?? 0) > 100)
          e.push({ caminho: `itens.${n}.valor`, mensagem: "Percentual até 100." });
      });
      c.serie.forEach((s, n) => {
        if (s.valor === null) e.push({ caminho: `serie.${n}.valor`, mensagem: "Informe o valor." });
      });
      return e;
    },
  }),

  depoimentos: definir({
    nome: "Depoimentos",
    descricao: "Depoimentos e aprovados cadastrados (só os publicados e com autorização registrada).",
    grupo: "Cursos e pessoas",
    campos: {
      titulo: texto("Título", { max: 100, padrao: "Quem estudou aqui" }),
      modo: escolha(
        "Quais depoimentos",
        [
          ["todos", "Todos os publicados"],
          ["manual", "Escolher à mão"],
        ],
        "todos",
      ),
      depoimentos: referencias("Depoimentos (na ordem)", "depoimentos", 24),
      quantidade: numero("Quantos mostrar", { min: 1, max: 24, padrao: 6 }),
      layout: escolha(
        "Formato",
        [
          ["cartoes", "Cartões"],
          ["lista", "Lista"],
          ["carrossel", "Carrossel"],
        ],
        "cartoes",
      ),
    },
    inicial: { titulo: "Quem estudou aqui" },
  }),

  campanha: definir({
    nome: "Banners e campanhas",
    descricao: "Banner único ou carrossel, com início e fim programados e contagem regressiva.",
    grupo: "Destaques",
    campos: {
      layout: escolha(
        "Formato",
        [
          ["unico", "Banner único (o primeiro no período)"],
          ["carrossel", "Carrossel"],
        ],
        "unico",
      ),
      banners: lista(
        "Banners",
        {
          titulo: texto("Título", { max: 100, obrigatorio: true }),
          texto: texto("Texto", { max: 240, multilinha: true }),
          imagem: midia("Imagem", "imagem"),
          botaoTexto: texto("Texto do botão", { max: 40 }),
          botaoHref: link("Botão leva para"),
          inicio: data("Começa em (horário de Brasília)", "Vazio = já está valendo."),
          fim: data("Termina em (horário de Brasília)", "Vazio = sem fim. Depois do fim, some sozinho."),
          contagem: liga("Contagem regressiva até o fim", false),
        },
        { min: 1, max: 6, rotuloItem: "Banner" },
      ),
    },
    inicial: {
      banners: [
        {
          titulo: "Novo curso aberto",
          texto: "",
          imagem: null,
          botaoTexto: "Ver cursos",
          botaoHref: "/catalogo",
          inicio: "",
          fim: "",
          contagem: false,
        },
      ],
    },
    aparenciaInicial: { fundo: "acao" },
    validar: (c) =>
      c.banners.flatMap((b, n) => [
        ...(b.inicio && b.fim && b.fim <= b.inicio
          ? [{ caminho: `banners.${n}.fim`, mensagem: "O fim precisa ser depois do início." }]
          : []),
        ...(b.contagem && !b.fim
          ? [{ caminho: `banners.${n}.fim`, mensagem: "A contagem precisa de uma data de fim." }]
          : []),
        ...(b.botaoTexto && !b.botaoHref
          ? [{ caminho: `banners.${n}.botaoHref`, mensagem: "Informe para onde o botão leva." }]
          : []),
      ]),
  }),

  texto: definir({
    nome: "Texto",
    descricao: "Texto formatado (negrito, listas, links), para apresentação institucional ou avisos.",
    grupo: "Conteúdo",
    campos: {
      titulo: texto("Título", { max: 120 }),
      conteudo: rico("Texto"),
      alinhamento: escolha(
        "Alinhamento",
        [
          ["esquerda", "À esquerda"],
          ["centro", "Centralizado"],
        ],
        "esquerda",
      ),
    },
    inicial: { titulo: "Sobre a plataforma" },
    aparenciaInicial: { largura: "estreita" },
  }),

  midia: definir({
    nome: "Imagem ou vídeo",
    descricao: "Uma imagem ou um vídeo (enviado ou do YouTube/Vimeo), com legenda.",
    grupo: "Conteúdo",
    campos: {
      titulo: texto("Título", { max: 120 }),
      imagem: midia("Imagem", "imagem"),
      video: videoUrl("Vídeo do YouTube ou Vimeo", { ajuda: "Se preenchido, aparece no lugar da imagem." }),
      videoArquivo: midia("Ou vídeo enviado", "video"),
      legenda: texto("Legenda", { max: 200 }),
      proporcao: escolha(
        "Proporção",
        [
          ["auto", "Original"],
          ["16:9", "16:9 (horizontal)"],
          ["4:3", "4:3"],
          ["1:1", "Quadrada"],
          ["9:16", "9:16 (vertical)"],
        ],
        "auto",
      ),
    },
    inicial: {},
  }),

  textoMidia: definir({
    nome: "Texto com imagem ou vídeo",
    descricao: "Texto de um lado e imagem ou vídeo do outro.",
    grupo: "Conteúdo",
    campos: {
      titulo: texto("Título", { max: 120, obrigatorio: true }),
      conteudo: rico("Texto"),
      imagem: midia("Imagem", "imagem"),
      video: videoUrl("Vídeo do YouTube ou Vimeo"),
      videoArquivo: midia("Ou vídeo enviado", "video"),
      lado: escolha(
        "Lado da imagem ou vídeo",
        [
          ["direita", "Direita"],
          ["esquerda", "Esquerda"],
        ],
        "direita",
      ),
      botoes: botoes(),
    },
    inicial: { titulo: "Estude no seu ritmo" },
  }),

  galeria: definir({
    nome: "Galeria de imagens",
    descricao: "Várias imagens em grade ou carrossel.",
    grupo: "Conteúdo",
    campos: {
      titulo: texto("Título", { max: 120 }),
      imagens: lista(
        "Imagens",
        { imagem: midia("Imagem", "imagem"), legenda: texto("Legenda", { max: 160 }) },
        { min: 1, max: 24, rotuloItem: "Imagem" },
      ),
      layout: escolha(
        "Formato",
        [
          ["grade", "Grade"],
          ["carrossel", "Carrossel"],
        ],
        "grade",
      ),
      colunas: escolha(
        "Colunas (grade)",
        [
          ["2", "2"],
          ["3", "3"],
          ["4", "4"],
        ],
        "3",
      ),
      proporcao: escolha(
        "Recorte",
        [
          ["original", "Sem recorte"],
          ["4:3", "4:3"],
          ["1:1", "Quadrado"],
          ["16:9", "16:9"],
        ],
        "4:3",
      ),
    },
    inicial: { imagens: [{ imagem: null, legenda: "" }] },
    validar: (c) =>
      c.imagens.flatMap((i, n) =>
        i.imagem ? [] : [{ caminho: `imagens.${n}.imagem`, mensagem: "Escolha a imagem." }],
      ),
  }),

  cartoes: definir({
    nome: "Cartões, diferenciais e ícones",
    descricao: "Blocos de ícone, título e texto: diferenciais, apresentação institucional, informações.",
    grupo: "Conteúdo",
    campos: {
      titulo: texto("Título", { max: 120 }),
      descricao: texto("Descrição", { max: 300, multilinha: true }),
      layout: escolha(
        "Formato",
        [
          ["cartoes", "Cartões"],
          ["icones", "Ícones e texto (sem cartão)"],
          ["lista", "Lista"],
        ],
        "cartoes",
      ),
      colunas: escolha(
        "Colunas",
        [
          ["2", "2"],
          ["3", "3"],
          ["4", "4"],
        ],
        "3",
      ),
      itens: lista(
        "Blocos",
        {
          icone: escolha("Ícone", ICONES, "check"),
          titulo: texto("Título", { max: 80, obrigatorio: true }),
          texto: texto("Texto", { max: 300, multilinha: true }),
          href: link("Link (opcional)"),
        },
        { min: 1, max: 12, rotuloItem: "Bloco" },
      ),
    },
    inicial: {
      titulo: "Por que estudar aqui",
      itens: [{ icone: "video", titulo: "Aulas com anotações", texto: "", href: "" }],
    },
  }),

  recursos: definir({
    nome: "Como é estudar (com ilustrações)",
    descricao: "O que a plataforma faz, com as ilustrações da interface (a seção original da página inicial).",
    grupo: "Conteúdo",
    campos: {
      titulo: texto("Título", { max: 120, padrao: "Como é estudar por aqui" }),
      descricao: texto("Descrição", { max: 400, multilinha: true }),
      itens: lista(
        "Recursos",
        {
          ilustracao: escolha(
            "Ilustração",
            [
              ["aula", "Aula com anotação"],
              ["questao", "Questão comentada"],
              ["simulado", "Simulado com relógio"],
              ["desempenho", "Desempenho por assunto"],
            ],
            "aula",
          ),
          titulo: texto("Título", { max: 80, obrigatorio: true }),
          texto: texto("Texto", { max: 300, multilinha: true }),
        },
        { min: 1, max: 8, rotuloItem: "Recurso" },
      ),
    },
    inicial: { itens: [{ ilustracao: "aula", titulo: "A aula e a sua anotação, lado a lado", texto: "" }] },
    aparenciaInicial: { fundo: "claro", ancora: "como-estudar" },
  }),

  perguntas: definir({
    nome: "Perguntas frequentes",
    descricao: "Perguntas e respostas que abrem com um toque.",
    grupo: "Contato e chamadas",
    campos: {
      titulo: texto("Título", { max: 120, padrao: "Perguntas frequentes" }),
      itens: lista(
        "Perguntas",
        {
          pergunta: texto("Pergunta", { max: 160, obrigatorio: true }),
          resposta: rico("Resposta", { maxCaracteres: 1500 }),
        },
        { min: 1, max: 20, rotuloItem: "Pergunta" },
      ),
    },
    inicial: {
      titulo: "Perguntas frequentes",
      itens: [{ pergunta: "Como funciona o acesso ao curso?", resposta: null }],
    },
    aparenciaInicial: { largura: "estreita" },
  }),

  chamada: definir({
    nome: "Chamada para ação",
    descricao: "Faixa com título curto e botões.",
    grupo: "Contato e chamadas",
    campos: {
      titulo: texto("Título", { max: 120, obrigatorio: true }),
      texto: texto("Texto", { max: 240 }),
      botoes: botoes(),
    },
    inicial: { titulo: "Comece pelo curso do seu concurso." },
    aparenciaInicial: { fundo: "escuro" },
  }),

  redes: definir({
    nome: "Redes sociais",
    descricao: "Links para as redes da plataforma.",
    grupo: "Contato e chamadas",
    campos: {
      titulo: texto("Título", { max: 120, padrao: "Acompanhe" }),
      links: lista(
        "Redes",
        {
          rede: escolha(
            "Rede",
            [
              ["instagram", "Instagram"],
              ["youtube", "YouTube"],
              ["tiktok", "TikTok"],
              ["facebook", "Facebook"],
              ["linkedin", "LinkedIn"],
              ["x", "X (Twitter)"],
              ["whatsapp", "WhatsApp"],
              ["telegram", "Telegram"],
              ["site", "Site"],
            ],
            "instagram",
          ),
          href: link("Endereço", { obrigatorio: true }),
        },
        { min: 1, max: 10, rotuloItem: "Rede" },
      ),
    },
    inicial: { links: [{ rede: "instagram", href: "https://instagram.com/" }] },
  }),

  contato: definir({
    nome: "Contato",
    descricao: "Formas de falar com a plataforma (só o que você preencher aparece).",
    grupo: "Contato e chamadas",
    campos: {
      titulo: texto("Título", { max: 120, padrao: "Fale com a gente" }),
      texto: texto("Texto", { max: 300, multilinha: true }),
      email: texto("E-mail", { max: 120 }),
      telefone: texto("Telefone", { max: 30 }),
      whatsapp: texto("WhatsApp (com DDD)", { max: 30 }),
      endereco: texto("Endereço", { max: 200, multilinha: true }),
      horario: texto("Horário de atendimento", { max: 120 }),
    },
    inicial: { titulo: "Fale com a gente" },
    validar: (c) => [
      ...(c.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)
        ? [{ caminho: "email", mensagem: "E-mail inválido." }]
        : []),
      ...(c.whatsapp && c.whatsapp.replace(/\D/g, "").length < 10
        ? [{ caminho: "whatsapp", mensagem: "Informe com DDD." }]
        : []),
    ],
  }),

  divisor: definir({
    nome: "Divisor",
    descricao: "Separação discreta entre seções.",
    grupo: "Estrutura",
    campos: {
      estilo: escolha(
        "Estilo",
        [
          ["linha", "Linha"],
          ["bolinhas", "Bolinhas do cartão-resposta"],
          ["espaco", "Só espaço"],
        ],
        "linha",
      ),
      tamanho: escolha(
        "Espaço",
        [
          ["p", "Pequeno"],
          ["m", "Médio"],
          ["g", "Grande"],
        ],
        "m",
      ),
    },
    inicial: {},
    aparenciaInicial: { espacamento: "compacto" },
  }),
} as const;

export type TipoSecao = keyof typeof TIPOS_SECAO;
export const LISTA_TIPOS = Object.keys(TIPOS_SECAO) as TipoSecao[];
export type ConfigSecao<T extends TipoSecao> = ConfigDe<(typeof TIPOS_SECAO)[T]["campos"]>;

// --- Seção e documento da página ----------------------------------------------

/** Versão do formato das seções; sobe quando um campo muda de sentido (com migração em lerDocumento). */
export const VERSAO_FORMATO = 1;

export type Secao<T extends TipoSecao = TipoSecao> = {
  id: string;
  tipo: T;
  ativa: boolean;
  /** Nome interno, só no editor ("Banner da Black Friday"). */
  nome: string;
  config: ConfigSecao<T>;
  aparencia: Aparencia;
};

export type DocumentoPagina = {
  formato: number;
  seo: { titulo: string; descricao: string; imagemMidiaId: string | null };
  secoes: Secao[];
};

const seoSchema = z.object({
  titulo: z.string().trim().max(70, "Título com no máximo 70 caracteres.").default(""),
  descricao: z.string().trim().max(170, "Descrição com no máximo 170 caracteres.").default(""),
  imagemMidiaId: z.uuid().nullable().default(null),
});

export const MAX_SECOES = 40;

/** Uma seção nova do tipo, com o padrão de cada campo e o conteúdo inicial. */
export function novaSecao<T extends TipoSecao>(tipo: T, id: string): Secao<T> {
  const d = TIPOS_SECAO[tipo];
  const config = lerTolerante(d.campos as Campos, d.inicial) as ConfigSecao<T>;
  const aparencia = lerTolerante(camposAparencia, (d as { aparenciaInicial?: object }).aparenciaInicial ?? {});
  return { id, tipo, ativa: true, nome: "", config, aparencia };
}

/**
 * Leitura tolerante do documento salvo (página publicada, rascunho, versão antiga):
 * tipo desconhecido (de uma versão futura ou removida) é ignorado; campo inválido
 * vira o padrão. Nunca lança.
 */
export function lerDocumento(bruto: unknown): DocumentoPagina {
  const fonte = bruto && typeof bruto === "object" ? (bruto as Record<string, unknown>) : {};
  const seo = seoSchema.safeParse(fonte.seo ?? {});
  const secoes: Secao[] = [];
  const vistos = new Set<string>();
  for (const s of Array.isArray(fonte.secoes) ? fonte.secoes.slice(0, MAX_SECOES) : []) {
    if (!s || typeof s !== "object") continue;
    const { id, tipo, ativa, nome, config, aparencia } = s as Record<string, unknown>;
    if (typeof tipo !== "string" || !(tipo in TIPOS_SECAO)) continue;
    if (typeof id !== "string" || !z.uuid().safeParse(id).success || vistos.has(id)) continue;
    vistos.add(id);
    const d = TIPOS_SECAO[tipo as TipoSecao];
    secoes.push({
      id,
      tipo: tipo as TipoSecao,
      ativa: ativa !== false,
      nome: typeof nome === "string" ? nome.slice(0, 60) : "",
      config: lerTolerante(d.campos as Campos, config) as ConfigSecao<TipoSecao>,
      aparencia: lerTolerante(camposAparencia, aparencia),
    });
  }
  return {
    formato: VERSAO_FORMATO,
    seo: seo.success ? seo.data : { titulo: "", descricao: "", imagemMidiaId: null },
    secoes,
  };
}

export type ResultadoValidacao =
  | { ok: true; documento: DocumentoPagina }
  | { ok: false; erros: { secaoId: string | null; caminho: string; mensagem: string }[] };

/**
 * Validação estrita (servidor, antes de salvar o rascunho e de publicar): cada
 * campo com a regra dele, mais as regras entre campos. Devolve o documento limpo
 * (texto formatado passa pela limpeza das anotações) ou a lista de erros.
 */
export function validarDocumento(bruto: unknown): ResultadoValidacao {
  const erros: { secaoId: string | null; caminho: string; mensagem: string }[] = [];
  const fonte = bruto && typeof bruto === "object" ? (bruto as Record<string, unknown>) : {};
  const seo = seoSchema.safeParse(fonte.seo ?? {});
  if (!seo.success)
    for (const [caminho, mensagem] of Object.entries(errosPorCampo(seo.error)))
      erros.push({ secaoId: null, caminho: `seo.${caminho}`, mensagem });
  const brutas = Array.isArray(fonte.secoes) ? fonte.secoes : [];
  if (brutas.length > MAX_SECOES)
    erros.push({ secaoId: null, caminho: "secoes", mensagem: `No máximo ${MAX_SECOES} seções.` });
  const secoes: Secao[] = [];
  const vistos = new Set<string>();
  for (const s of brutas.slice(0, MAX_SECOES)) {
    const r = s && typeof s === "object" ? (s as Record<string, unknown>) : {};
    const id = typeof r.id === "string" && z.uuid().safeParse(r.id).success ? r.id : null;
    if (!id || vistos.has(id)) {
      erros.push({ secaoId: id, caminho: "id", mensagem: "Seção com identificador inválido." });
      continue;
    }
    vistos.add(id);
    if (typeof r.tipo !== "string" || !(r.tipo in TIPOS_SECAO)) {
      erros.push({ secaoId: id, caminho: "tipo", mensagem: "Tipo de seção desconhecido." });
      continue;
    }
    const tipo = r.tipo as TipoSecao;
    const d = TIPOS_SECAO[tipo];
    const config = schemaEstrito(d.campos as Campos).safeParse(r.config ?? {});
    const aparencia = schemaEstrito(camposAparencia).safeParse(r.aparencia ?? {});
    if (!config.success)
      for (const [caminho, mensagem] of Object.entries(errosPorCampo(config.error)))
        erros.push({ secaoId: id, caminho, mensagem });
    if (!aparencia.success)
      for (const [caminho, mensagem] of Object.entries(errosPorCampo(aparencia.error)))
        erros.push({ secaoId: id, caminho: `aparencia.${caminho}`, mensagem });
    if (aparencia.success && !ancoraValida(aparencia.data.ancora))
      erros.push({ secaoId: id, caminho: "aparencia.ancora", mensagem: "Âncora: letras minúsculas, números e hífen." });
    if (config.success && "validar" in d && d.validar) {
      for (const e of (d.validar as (c: unknown) => { caminho: string; mensagem: string }[])(config.data))
        erros.push({ secaoId: id, ...e });
    }
    if (config.success && aparencia.success) {
      secoes.push({
        id,
        tipo,
        ativa: r.ativa !== false,
        nome: typeof r.nome === "string" ? r.nome.trim().slice(0, 60) : "",
        config: config.data as ConfigSecao<TipoSecao>,
        aparencia: aparencia.data,
      });
    }
  }
  // Âncoras repetidas quebrariam os links "#".
  const ancoras = secoes.map((s) => s.aparencia.ancora).filter(Boolean);
  for (const a of new Set(ancoras.filter((a, i) => ancoras.indexOf(a) !== i))) {
    erros.push({
      secaoId: secoes.find((s) => s.aparencia.ancora === a)?.id ?? null,
      caminho: "aparencia.ancora",
      mensagem: `Âncora #${a} repetida.`,
    });
  }
  if (erros.length) return { ok: false, erros };
  return {
    ok: true,
    documento: {
      formato: VERSAO_FORMATO,
      seo: seo.success ? seo.data : { titulo: "", descricao: "", imagemMidiaId: null },
      secoes,
    },
  };
}

/** Todas as mídias citadas por um documento (para "onde está sendo usada"). */
export function midiasDoDocumento(doc: unknown): Set<string> {
  const achadas = new Set<string>();
  const re = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
  for (const m of JSON.stringify(doc ?? {}).matchAll(re)) achadas.add(m[0]);
  return achadas;
}
