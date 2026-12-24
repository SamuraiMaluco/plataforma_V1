// A página inicial de antes da Personalização do Site, como documento de seções.
// É o que o site mostra enquanto nada foi publicado, e o ponto de partida do
// primeiro rascunho: a transição não muda nada para o visitante.

import { type DocumentoPagina, lerDocumento, VERSAO_FORMATO } from "./secoes";

// Identificadores fixos: o padrão é sempre o mesmo documento.
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

export const DOCUMENTO_PADRAO: DocumentoPagina = lerDocumento({
  formato: VERSAO_FORMATO,
  seo: { titulo: "", descricao: "", imagemMidiaId: null },
  secoes: [
    {
      id: id(1),
      tipo: "hero",
      ativa: true,
      nome: "Abertura",
      config: {
        layout: "questao",
        titulo: "Estude para o seu concurso com método.",
        descricao:
          "Videoaulas com anotações ao lado, questões com o comentário logo depois da resposta, simulados cronometrados e o seu desempenho por assunto, tudo dentro do curso que você escolher.",
        botoes: [
          { texto: "Ver os cursos", href: "/catalogo", estilo: "principal" },
          { texto: "Já tenho conta", href: "/entrar", estilo: "secundario" },
        ],
      },
      aparencia: { fundo: "escuro", espacamento: "amplo" },
    },
    {
      id: id(2),
      tipo: "vitrine",
      ativa: true,
      nome: "Cursos",
      config: { titulo: "Cursos abertos", modo: "catalogo", quantidade: 3, layout: "lista" },
      aparencia: { fundo: "branco", espacamento: "amplo", ancora: "cursos" },
    },
    {
      id: id(3),
      tipo: "recursos",
      ativa: true,
      nome: "Como é estudar",
      config: {
        titulo: "Como é estudar por aqui",
        descricao:
          "Você compra só o curso de que precisa e encontra nele as aulas, os materiais em PDF, as questões e os simulados das matérias daquele concurso.",
        itens: [
          {
            ilustracao: "aula",
            titulo: "A aula e a sua anotação, lado a lado",
            texto:
              "Assista e anote sem trocar de tela. Se a nota abrir em tela cheia, o vídeo continua numa janela flutuante. Cada anotação fica guardada na matéria e na aula em que nasceu.",
          },
          {
            ilustracao: "questao",
            titulo: "O comentário logo depois da resposta",
            texto:
              "Filtre por curso, matéria e assunto, ou só pelas que você ainda não resolveu ou já errou. O gabarito só aparece depois que você responde.",
          },
          {
            ilustracao: "simulado",
            titulo: "Simulado com relógio, como no dia da prova",
            texto:
              "A resposta é salva a cada clique. No fim, o resultado vem por disciplina, com a correção comentada de cada questão.",
          },
          {
            ilustracao: "desempenho",
            titulo: "O que revisar, por assunto",
            texto: "Seu acerto por matéria e por assunto, dias de estudo e sequência mostram onde vale a pena voltar.",
          },
        ],
      },
      aparencia: { fundo: "claro", espacamento: "amplo", ancora: "como-estudar" },
    },
    {
      id: id(4),
      tipo: "chamada",
      ativa: true,
      nome: "Chamada final",
      config: {
        titulo: "Comece pelo curso do seu concurso.",
        texto: "Criar a conta é grátis; você paga só pelos cursos que escolher.",
        botoes: [{ texto: "Ver os cursos", href: "/catalogo", estilo: "principal" }],
      },
      aparencia: { fundo: "escuro", espacamento: "normal" },
    },
  ],
});
