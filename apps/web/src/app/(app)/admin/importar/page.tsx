import { prisma } from "@app/db";
import type { Metadata } from "next";
import Link from "next/link";
import { CabecalhoSecao } from "@/components/admin";
import { Cartao } from "@/components/ui";
import { exigirAdmin } from "@/lib/sessao";
import { BotaoCopiar, Importador } from "./importador";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Importar questões" };

// Para converter um PDF, uma página ou uma lista de questões com uma IA (Claude, ChatGPT...).
const PROMPT = `Converta as questões abaixo para JSON, exatamente neste formato, e responda só com o JSON:

{
  "origem": { "banca": "SIGLA DA BANCA", "orgao": { "sigla": "SIGLA", "nome": "Nome do órgão", "esfera": "FEDERAL | ESTADUAL | MUNICIPAL", "uf": "SP (só se estadual ou municipal)" }, "ano": 2024 },
  "questoes": [
    {
      "codigo": "identificador-unico-opcional",
      "disciplina": "Língua Portuguesa",
      "assunto": "Assunto > Subassunto",
      "enunciado": "Texto completo do enunciado, com o texto-base se houver.",
      "alternativas": ["texto da A", "texto da B", "texto da C", "texto da D", "texto da E"],
      "correta": "C",
      "comentario": "Por que a resposta certa está certa e as outras não."
    }
  ]
}

Regras:
- Múltipla escolha: "alternativas" com os textos na ordem, sem a letra na frente; "correta" é a letra.
- Certo ou errado: não use "alternativas"; "correta" é "Certo" ou "Errado".
- Use o gabarito oficial do material. Se uma questão não tiver gabarito, deixe-a de fora. Não invente gabarito.
- "disciplina" e "assunto" são obrigatórios em toda questão. Use o nome usual da matéria no edital ("Língua Portuguesa", "Direito Constitucional") e o assunto do jeito que aparece num edital ("Sintaxe > Crase").
- "comentario" é obrigatório: use a explicação do material; se não houver, escreva uma explicação curta e correta de por que o gabarito está certo (ela será revisada antes de publicar).
- "origem" vale para todas; se uma questão for de outra banca/órgão/ano, coloque "banca", "orgao" e "ano" nela.
- Se não souber banca, órgão ou ano, omita esses campos.

Questões:
[cole aqui]`;

export default async function PaginaImportar() {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const simulados = await prisma.simulado.findMany({
    orderBy: [{ concurso: { nome: "asc" } }, { titulo: "asc" }],
    select: { id: true, titulo: true, concurso: { select: { nome: true } } },
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/questoes" className="text-sm font-medium text-foco hover:text-foco-escuro">
          ← Banco de questões
        </Link>
        <div className="mt-2">
          <CabecalhoSecao
            titulo="Importar questões"
            descricao="Envie um arquivo .json com várias questões de uma vez. Primeiro verifique; nada é gravado até você confirmar."
          />
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Importador simulados={simulados.map((s) => ({ id: s.id, rotulo: `${s.concurso.nome} · ${s.titulo}` }))} />

        <aside className="flex flex-col gap-4">
          <Cartao className="p-5">
            <h2 className="text-[15px] font-semibold">Formato do arquivo</h2>
            <p className="mt-2 text-sm text-secundario">
              Por padrão, tudo entra em <strong className="font-semibold text-tinta">Pendentes</strong>: lá você vê cada
              questão como o aluno vai ver e publica com um clique.
            </p>
            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-sm text-secundario">
              <li>Uma lista de questões, ou um objeto com "origem" (banca, órgão e ano de todas) e "questoes".</li>
              <li>
                Com "alternativas" (4 ou 5) é múltipla escolha e "correta" é a letra. Sem alternativas é certo ou
                errado.
              </li>
              <li>Disciplina e assunto por nome; subassunto com "&gt;", como "Sintaxe &gt; Crase".</li>
              <li>
                "codigo" é opcional. Sem ele, a mesma disciplina com o mesmo enunciado é reconhecida: importar de novo
                não duplica.
              </li>
            </ul>
            <a
              href="/modelos/questoes-modelo.json"
              download
              className="mt-3 inline-flex min-h-9 items-center text-sm font-semibold text-foco hover:text-foco-escuro"
            >
              Baixar arquivo de exemplo
            </a>
          </Cartao>
          <Cartao className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold">Converter com IA</h2>
              <BotaoCopiar texto={PROMPT} rotulo="Copiar instruções" />
            </div>
            <p className="mt-2 text-sm text-secundario">
              Achou um compilado em PDF ou numa página? Copie estas instruções, cole numa IA junto com as questões e
              salve a resposta como arquivo .json. Confira o gabarito na prévia antes de importar.
            </p>
            <pre className="mt-3 max-h-56 overflow-auto rounded-lg bg-superficie p-3 text-[12px] leading-relaxed whitespace-pre-wrap">
              {PROMPT}
            </pre>
          </Cartao>
        </aside>
      </div>
    </div>
  );
}
