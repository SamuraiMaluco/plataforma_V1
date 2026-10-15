// 20 questões de TESTE, escritas para este projeto (nada copiado de provas reais).
// Banca, órgão e concurso são fictícios. Servem para testar as telas do aluno.
//
// `assunto` é o caminho na árvore: ["Sintaxe", "Crase"] cria "Sintaxe" e,
// dentro dele, "Crase".

export type QuestaoSemente = {
  codigo: string;
  disciplina: string;
  assunto: string[];
  enunciado: string;
  comentario: string;
} & (
  | { tipo: "MULTIPLA_ESCOLHA"; alternativas: string[]; correta: "A" | "B" | "C" | "D" | "E" }
  | { tipo: "CERTO_ERRADO"; gabarito: "C" | "E" }
);

export const BANCA = { sigla: "EXEMPLO", nome: "Banca Exemplo (dados de teste)" };
export const ORGAO = { sigla: "OEX", nome: "Órgão Exemplo (dados de teste)", esfera: "FEDERAL" as const };
export const ANO = 2026;
export const CONCURSO = {
  nome: "Concurso Exemplo (dados de teste)",
  descricao: "Concurso fictício para testar o painel. Pode apagar quando cadastrar os de verdade.",
};
export const SIMULADO = { titulo: "Simulado de teste", tempoMinutos: 60 };

export const QUESTOES: QuestaoSemente[] = [
  // --- Língua Portuguesa -----------------------------------------------------
  {
    codigo: "seed-01",
    disciplina: "Língua Portuguesa",
    assunto: ["Sintaxe", "Concordância verbal"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado: "Assinale a alternativa em que a concordância verbal está de acordo com a norma-padrão.",
    alternativas: [
      "Fazem dez anos que ele trabalha no mesmo órgão.",
      "Houveram muitas reclamações sobre o edital.",
      "Mais de um candidato recorreu do resultado preliminar.",
      "Devem haver vagas remanescentes no próximo concurso.",
      "Aluga-se salas comerciais próximas ao fórum.",
    ],
    correta: "C",
    comentario:
      'Expressões como "mais de um" levam o verbo ao singular, por isso a C está correta. Em A, "fazer" indicando tempo decorrido é impessoal: Faz dez anos. Em B e D, "haver" no sentido de existir é impessoal e passa essa impessoalidade ao auxiliar: Houve, Deve haver. Em E, a voz passiva sintética concorda com o sujeito "salas": Alugam-se salas.',
  },
  {
    codigo: "seed-02",
    disciplina: "Língua Portuguesa",
    assunto: ["Sintaxe", "Concordância verbal"],
    tipo: "CERTO_ERRADO",
    enunciado:
      'Na frase "Fazem cinco anos que estudo para concursos", a concordância verbal está de acordo com a norma-padrão.',
    gabarito: "E",
    comentario:
      'O verbo "fazer", quando indica tempo decorrido, é impessoal e fica sempre no singular. O correto é "Faz cinco anos que estudo para concursos".',
  },
  {
    codigo: "seed-03",
    disciplina: "Língua Portuguesa",
    assunto: ["Sintaxe", "Crase"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado: "Assinale a alternativa em que o acento indicativo de crase está empregado corretamente.",
    alternativas: [
      "Fui à Brasília para a posse.",
      "Entregou o documento à ela.",
      "Chegamos à uma hora da tarde.",
      "Ele começou à estudar cedo.",
    ],
    correta: "C",
    comentario:
      'Há crase diante da indicação de hora determinada: "à uma hora". Em A, "Brasília" não admite artigo (vou a Brasília), salvo se vier qualificada (à Brasília dos anos 60). Em B, não há crase antes de pronome pessoal. Em D, não há crase antes de verbo.',
  },
  {
    codigo: "seed-04",
    disciplina: "Língua Portuguesa",
    assunto: ["Sintaxe", "Crase"],
    tipo: "CERTO_ERRADO",
    enunciado: 'Em "Refiro-me à pessoa que chegou ontem", o emprego do acento grave é obrigatório.',
    gabarito: "C",
    comentario:
      'O verbo "referir-se" exige a preposição "a", e o substantivo feminino "pessoa" vem determinado pelo artigo "a". A fusão de preposição e artigo gera a crase: refiro-me à pessoa.',
  },
  {
    codigo: "seed-05",
    disciplina: "Língua Portuguesa",
    assunto: ["Sintaxe", "Regência verbal"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado: "Assinale a alternativa que respeita a regência verbal da norma-padrão.",
    alternativas: [
      "Assisti o filme ontem à noite.",
      "Prefiro estudar do que trabalhar.",
      "Aspiro ao cargo de analista.",
      "Obedeça o regulamento do concurso.",
      "Esqueci do compromisso marcado.",
    ],
    correta: "C",
    comentario:
      '"Aspirar", no sentido de desejar, pede a preposição "a": aspiro ao cargo. Em A, "assistir" (ver) também pede "a": assisti ao filme. Em B, "preferir" se constrói com "a": prefiro estudar a trabalhar. Em D, "obedecer" pede "a": obedeça ao regulamento. Em E, ou "esqueci o compromisso" ou "esqueci-me do compromisso".',
  },

  // --- Direito Constitucional ------------------------------------------------
  {
    codigo: "seed-06",
    disciplina: "Direito Constitucional",
    assunto: ["Princípios fundamentais"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado:
      "Segundo a Constituição Federal de 1988, são fundamentos da República Federativa do Brasil os listados abaixo, EXCETO:",
    alternativas: [
      "a soberania.",
      "a cidadania.",
      "a dignidade da pessoa humana.",
      "o pluralismo político.",
      "garantir o desenvolvimento nacional.",
    ],
    correta: "E",
    comentario:
      'Os fundamentos estão no art. 1º da CF/88: soberania, cidadania, dignidade da pessoa humana, valores sociais do trabalho e da livre iniciativa e pluralismo político. "Garantir o desenvolvimento nacional" é um dos objetivos fundamentais, previstos no art. 3º.',
  },
  {
    codigo: "seed-07",
    disciplina: "Direito Constitucional",
    assunto: ["Direitos e garantias fundamentais"],
    tipo: "CERTO_ERRADO",
    enunciado:
      "De acordo com a CF/88, a casa é asilo inviolável do indivíduo, mas nela se pode penetrar sem o consentimento do morador, durante o dia, por determinação judicial.",
    gabarito: "C",
    comentario:
      "É o que diz o art. 5º, XI: sem consentimento do morador, só se entra em caso de flagrante delito, desastre ou para prestar socorro (a qualquer hora) ou, durante o dia, por determinação judicial.",
  },
  {
    codigo: "seed-08",
    disciplina: "Direito Constitucional",
    assunto: ["Direitos e garantias fundamentais"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado: "Conforme a CF/88, constitui crime inafiançável e imprescritível:",
    alternativas: ["a tortura.", "a prática do racismo.", "o tráfico ilícito de entorpecentes.", "o terrorismo."],
    correta: "B",
    comentario:
      "O racismo é inafiançável e imprescritível (art. 5º, XLII), assim como a ação de grupos armados contra a ordem constitucional (XLIV). Tortura, tráfico e terrorismo são inafiançáveis e insuscetíveis de graça ou anistia (XLIII), mas não imprescritíveis.",
  },
  {
    codigo: "seed-09",
    disciplina: "Direito Constitucional",
    assunto: ["Organização do Estado"],
    tipo: "CERTO_ERRADO",
    enunciado: "Pela CF/88, os Estados podem legislar sobre direito penal de forma concorrente com a União.",
    gabarito: "E",
    comentario:
      "Legislar sobre direito penal é competência privativa da União (art. 22, I). Lei complementar pode autorizar os Estados a legislar sobre questões específicas dessas matérias (parágrafo único), mas isso não torna a competência concorrente.",
  },
  {
    codigo: "seed-10",
    disciplina: "Direito Constitucional",
    assunto: ["Direitos políticos"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado: "Segundo a CF/88, a idade mínima exigida como condição de elegibilidade para o cargo de Senador é de:",
    alternativas: ["18 anos.", "21 anos.", "30 anos.", "35 anos.", "25 anos."],
    correta: "D",
    comentario:
      'O art. 14, § 3º, VI, "a", fixa 35 anos para Presidente, Vice-Presidente e Senador. Para Governador e Vice são 30 anos; para Deputado, Prefeito e Vice, 21; para Vereador, 18.',
  },

  // --- Raciocínio Lógico -----------------------------------------------------
  {
    codigo: "seed-11",
    disciplina: "Raciocínio Lógico",
    assunto: ["Lógica proposicional", "Negação"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado: 'A negação da proposição "Todos os candidatos estudaram" é:',
    alternativas: [
      "Nenhum candidato estudou.",
      "Algum candidato não estudou.",
      "Todos os candidatos não estudaram.",
      "Algum candidato estudou.",
      "Nenhum candidato deixou de estudar.",
    ],
    correta: "B",
    comentario:
      'Para negar "todos", basta mostrar um caso contrário: "algum... não". "Nenhum candidato estudou" é mais forte do que a negação exige, e "todos não estudaram" diz o mesmo que "nenhum".',
  },
  {
    codigo: "seed-12",
    disciplina: "Raciocínio Lógico",
    assunto: ["Lógica proposicional", "Negação"],
    tipo: "CERTO_ERRADO",
    enunciado: 'A negação de "Estudo e passo no concurso" é "Não estudo e não passo no concurso".',
    gabarito: "E",
    comentario:
      'Pelas leis de De Morgan, a negação de "p e q" é "não p ou não q": "Não estudo ou não passo no concurso".',
  },
  {
    codigo: "seed-13",
    disciplina: "Raciocínio Lógico",
    assunto: ["Lógica proposicional", "Equivalências"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado: 'É logicamente equivalente a "Se chove, então a rua fica molhada":',
    alternativas: [
      "Se a rua fica molhada, então chove.",
      "Se não chove, então a rua não fica molhada.",
      "Se a rua não fica molhada, então não chove.",
      "Chove e a rua não fica molhada.",
    ],
    correta: "C",
    comentario:
      'A condicional "se p, então q" equivale à contrapositiva "se não q, então não p". A é a recíproca e B é a inversa: nenhuma das duas é equivalente. D é a negação da condicional.',
  },
  {
    codigo: "seed-14",
    disciplina: "Raciocínio Lógico",
    assunto: ["Lógica proposicional", "Tabela-verdade"],
    tipo: "CERTO_ERRADO",
    enunciado: 'A proposição "p ou não p" é uma tautologia.',
    gabarito: "C",
    comentario:
      'Se p for verdadeira, a disjunção é verdadeira; se p for falsa, "não p" é verdadeira e a disjunção também. Ela é verdadeira em todas as linhas da tabela, ou seja, é uma tautologia.',
  },
  {
    codigo: "seed-15",
    disciplina: "Raciocínio Lógico",
    assunto: ["Matemática básica", "Porcentagem"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado: "Um candidato acertou 36 das 48 questões de uma prova. O percentual de acertos foi de:",
    alternativas: ["70%", "72%", "75%", "78%", "80%"],
    correta: "C",
    comentario: "36 ÷ 48 = 0,75, ou seja, 75%. Outra forma: 36/48 simplifica para 3/4.",
  },

  // --- Informática -----------------------------------------------------------
  {
    codigo: "seed-16",
    disciplina: "Informática",
    assunto: ["Segurança da informação"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado: 'Em segurança da informação, "phishing" é:',
    alternativas: [
      "um programa que se replica anexando-se a outros arquivos.",
      "uma técnica que engana o usuário para obter dados pessoais, geralmente por mensagens falsas.",
      "um programa que exibe propagandas sem o consentimento do usuário.",
      "um programa que registra as teclas digitadas.",
      "um ataque que sobrecarrega um servidor com requisições.",
    ],
    correta: "B",
    comentario:
      "Phishing usa mensagens e páginas falsas para induzir a vítima a entregar senhas e dados. As outras descrevem, na ordem, vírus, adware, keylogger e negação de serviço (DoS).",
  },
  {
    codigo: "seed-17",
    disciplina: "Informática",
    assunto: ["Planilhas eletrônicas"],
    tipo: "CERTO_ERRADO",
    enunciado: "Em uma planilha eletrônica, a fórmula =SOMA(A1:A3) soma apenas os valores das células A1 e A3.",
    gabarito: "E",
    comentario:
      "Os dois-pontos indicam intervalo: A1:A3 inclui A1, A2 e A3. Para somar só A1 e A3, usa-se ponto e vírgula: =SOMA(A1;A3).",
  },
  {
    codigo: "seed-18",
    disciplina: "Informática",
    assunto: ["Planilhas eletrônicas"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado:
      "Em uma planilha eletrônica, a referência que permanece totalmente fixa (linha e coluna) quando a fórmula é copiada para outras células é:",
    alternativas: ["A1", "$A$1", "A$1", "#A#1"],
    correta: "B",
    comentario:
      "O cifrão trava o que vem depois dele. $A$1 trava coluna e linha. A$1 trava só a linha, e A1 é relativa. #A#1 não é uma referência válida.",
  },
  {
    codigo: "seed-19",
    disciplina: "Informática",
    assunto: ["Segurança da informação", "Backup"],
    tipo: "CERTO_ERRADO",
    enunciado:
      "O backup incremental copia apenas os arquivos criados ou alterados desde o último backup, seja ele completo ou incremental.",
    gabarito: "C",
    comentario:
      "É a definição de incremental. O diferencial, por outro lado, copia tudo o que mudou desde o último backup COMPLETO.",
  },
  {
    codigo: "seed-20",
    disciplina: "Informática",
    assunto: ["Redes e internet"],
    tipo: "MULTIPLA_ESCOLHA",
    enunciado: "O protocolo usado para o envio de e-mails entre servidores é o:",
    alternativas: ["SMTP", "POP3", "IMAP", "HTTP", "FTP"],
    correta: "A",
    comentario:
      "SMTP envia e transfere mensagens entre servidores. POP3 e IMAP servem para o usuário receber ou acessar as mensagens. HTTP é o protocolo da web e FTP, o de transferência de arquivos.",
  },
];
