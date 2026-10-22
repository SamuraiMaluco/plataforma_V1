// Revisão antes de publicar (tela Pendentes do admin).
// - bloqueios: sem resolver, a questão não pode ser publicada (mesmas regras do editor);
// - avisos: sinais comuns de texto mal convertido (PDF, cópia, IA). Não impedem
//   publicar, mas chamam o olho do revisor para o lugar certo.

export type QuestaoParaRevisar = {
  tipo: "MULTIPLA_ESCOLHA" | "CERTO_ERRADO";
  enunciado: string;
  comentario: string | null;
  alternativas: { letra: string; texto: string; correta: boolean }[];
  assuntos: number;
};

export type Revisao = { bloqueios: string[]; avisos: string[] };

const LETRA_NA_FRENTE = /^\(?[A-Ea-e]\s*[).:-]\s+/;
// Palavra cortada na quebra de linha do PDF: "concur-\nso".
const HIFEN_DE_QUEBRA = /\p{L}-\n\p{L}/u;
// Acentuação quebrada (UTF-8 lido como Latin-1) ou caractere perdido.
const TEXTO_QUEBRADO = /Ã[\u0080-¿]|â€|�/;
const RESPOSTA_NO_TEXTO = /\b(gabarito|resposta correta|alternativa correta [ée])\b\s*[:-]/i;

function avisosDoTexto(onde: string, texto: string): string[] {
  const avisos: string[] = [];
  if (TEXTO_QUEBRADO.test(texto)) avisos.push(`${onde}: acentuação quebrada (ex.: "Ã§", "â€").`);
  if (HIFEN_DE_QUEBRA.test(texto)) avisos.push(`${onde}: palavra cortada com hífen na quebra de linha.`);
  if (/ {2,}|\t/.test(texto)) avisos.push(`${onde}: espaços repetidos.`);
  if (/\n{3,}/.test(texto)) avisos.push(`${onde}: linhas em branco demais.`);
  return avisos;
}

export function revisarQuestao(q: QuestaoParaRevisar): Revisao {
  const bloqueios: string[] = [];
  const avisos: string[] = [];
  const enunciado = q.enunciado.trim();

  if (enunciado.length < 10) bloqueios.push("Enunciado curto demais.");
  if (!q.comentario?.trim()) bloqueios.push("Falta o comentário do gabarito.");
  if (q.assuntos === 0) bloqueios.push("Falta o assunto.");

  const corretas = q.alternativas.filter((a) => a.correta).length;
  if (q.tipo === "MULTIPLA_ESCOLHA") {
    if (q.alternativas.length < 4 || q.alternativas.length > 5) bloqueios.push("Precisa de 4 ou 5 alternativas.");
    if (corretas !== 1) bloqueios.push("Precisa de exatamente uma alternativa correta.");
    const textos = q.alternativas.map((a) => a.texto.trim().toLowerCase());
    if (new Set(textos).size !== textos.length) bloqueios.push("Há alternativas com o mesmo texto.");
    if (q.alternativas.some((a) => !a.texto.trim())) bloqueios.push("Há alternativa vazia.");
    for (const a of q.alternativas) {
      if (LETRA_NA_FRENTE.test(a.texto.trim()))
        avisos.push(`Alternativa ${a.letra}: começa com uma letra ("A)", "b."...).`);
      avisos.push(...avisosDoTexto(`Alternativa ${a.letra}`, a.texto));
    }
    const tamanhos = q.alternativas.map((a) => a.texto.trim().length);
    const maior = Math.max(...tamanhos);
    if (tamanhos.length > 0 && maior > 400 && maior > 4 * Math.min(...tamanhos)) {
      avisos.push("Uma alternativa é muito maior que as outras: veja se o texto-base não foi parar nela.");
    }
  } else if (corretas !== 1) {
    bloqueios.push("Falta marcar Certo ou Errado.");
  }

  avisos.push(...avisosDoTexto("Enunciado", q.enunciado));
  if (RESPOSTA_NO_TEXTO.test(q.enunciado)) avisos.push('Enunciado parece conter a resposta ("Gabarito:").');
  if (/^\s*(\d+|Q\s*\d+|quest[ãa]o\s*\d+)\s*[).:-]/i.test(q.enunciado)) {
    avisos.push("Enunciado começa com o número da questão da prova original.");
  }
  if (q.comentario) avisos.push(...avisosDoTexto("Comentário", q.comentario));

  return { bloqueios, avisos };
}
