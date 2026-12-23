# Auditoria (Ciclos 2 a 8)

Achados classificados como o prompt pede (§19): **P0** crítico e impeditivo de lançamento, **P1** alta
prioridade, **P2** melhoria relevante, **P3** evolução opcional. Cada um diz se é **problema confirmado**
(reproduzido ou provado por teste), **risco potencial** (o código permite, não reproduzido),
**sugestão** ou **decisão comercial pendente**, e o que foi feito.

Branch: `redesign/identidade-estudantil`. Nada aqui foi publicado em produção.

## Resumo

| Id | Classe | Tipo | Achado | Situação |
|---|---|---|---|---|
| A-01 | P0 | confirmado | Estorno apagava/encurtava matrícula antiga sem pedido | corrigido (Ciclo 2) |
| A-02 | P0 | confirmado | Testes usavam a `DATABASE_URL` do `.env` (podia ser produção) e reaproveitavam servidor aberto | corrigido (Ciclo 2) |
| A-03 | P1 | risco | Duas liberações simultâneas do mesmo aluno/curso podiam perder meses | corrigido (Ciclo 2) |
| A-04 | P1 | confirmado | Aviso de "convite cancelado"/"reativado" sumia junto com a linha (admin não via o resultado) | corrigido (Ciclo 2) |
| A-05 | P2 | confirmado | Testes e2e intermitentes: o selo de desenvolvimento do Next cobria "Minha conta" | corrigido na infraestrutura de teste (Ciclo 2) |
| A-06 | P3 | sugestão | 15 exports e 24 tipos exportados sem uso (knip) | registrado, sem mudança (não é defeito) |
| A-07 | P3 | falso positivo | knip apontou `@tailwindcss/turbopack` e `@prisma/client` sem uso | os dois são usados (loader de CSS no `next.config`; runtime do cliente gerado): nada a remover |
| A-08 | P3 | confirmado | `LEIA-ME-ATUALIZACAO.txt` (de um zip antigo) foi para a raiz do repositório | apagar quando autorizar (não removido: §3 "não remover sem autorização") |

| A-09 | P0 | confirmado | Pagamento de teste ou de outra conta liberava curso (sem `live_mode`/`collector_id`) | corrigido (Ciclo 3) |
| A-10 | P0 | confirmado | Falha da conta conectada caía em silêncio no `MP_ACCESS_TOKEN` (outra conta) | corrigido (Ciclo 3) |
| A-11 | P1 | confirmado | Trocar/desconectar a conta apagava o histórico: pagamentos antigos sem acompanhamento | corrigido (Ciclo 3) |
| A-12 | P1 | confirmado | Reconciliação só olhava os 200 mais recentes; sem trava; sem registro | corrigido (Ciclo 3) |
| A-13 | P1 | confirmado | Duplicado e valor divergente só no log temporário | corrigido: ocorrências persistentes (Ciclo 3) |
| A-14 | P2 | confirmado | Desconectar a conta do Mercado Pago não pedia senha | corrigido (Ciclo 3) |
| A-15 | P2 | risco | Duas renovações do token OAuth juntas gastavam o mesmo refresh token | corrigido: trava por conta (Ciclo 3) |
| A-16 | P2 | risco | Link do checkout aceito sem conferir o domínio | corrigido (Ciclo 3) |
| A-17 | — | decisão comercial | Assinaturas, planos, tolerância, cancelamento, reembolso | pendente do proprietário (DA-05) |

| A-18 | P1 | confirmado | "Renda líquida" ignorava taxas e estornos (bruto tratado como lucro) | corrigido (Ciclo 4) |
| A-19 | P2 | confirmado | Sem data de aprovação/liberação do Mercado Pago nem distinção estorno × contestação | corrigido (Ciclo 4) |
| A-20 | P2 | confirmado | Selects com nome de curso comprido alargavam 3 telas no celular (360 px) | corrigido (Ciclo 4) |
| A-21 | P3 | sugestão | Categoria de despesa "Taxas de pagamento" pode levar a lançar a taxa do Mercado Pago duas vezes | aviso na tela; renomear ou remover a categoria é decisão sua |

| A-22 | P2 | confirmado | `lerConvite` exportada de arquivo de Server Actions (endereço público sem limite) | corrigido (Ciclo 5) |
| A-23 | P1 | confirmado | Next 16.4.1 com 7 avisos de segurança (cache) | atualização avaliada em ramo separado; **aguarda autorização** |
| A-24 | P3 | risco | Avisos em dependências de linha de comando (Prisma CLI, Vite do Better Auth, mysql2) | sem exposição no site; acompanhar versões |
| A-25 | — | decisão | 2FA para admin | avaliado; decisão sua (docs/seguranca.md) |
| A-26 | — | limite técnico | Vídeo do YouTube é público para quem tem o id | documentado; alternativa paga é decisão comercial |
| A-27 | P3 | decisão já tomada | Professor edita todo o conteúdo (não só o que criou) | conforme CLAUDE.md; reavaliar se a equipe crescer |

| A-28 | P1 | confirmado | Sem verificação de saúde para o deploy e o monitor | corrigido: `/api/saude` (Ciclo 6) |
| A-29 | P2 | confirmado | Sem ferramenta de consistência banco × arquivos | corrigido: `pnpm db:arquivos` (Ciclo 6) |
| A-30 | P1 | risco | Backup nunca testado com restauração | procedimento testado localmente (Ciclo 6); repetir com backup real |
| A-31 | P2 | risco | Volume local = uma réplica só | documentado; S3/R2 só quando precisar de mais réplicas |

| A-32 | P2 | confirmado | Link da marca com nome acessível diferente do texto visível (WCAG 2.5.3), em 6 telas | corrigido (Ciclo 7, achado pelo axe) |
| A-33 | P2 | confirmado | Lacunas dos Termos com contraste 4,3:1 (abaixo de 4,5) | corrigido: token `rascunho` mais escuro (Ciclo 7) |
| A-34 | P3 | confirmado | Botão "+ Compilado" com nome acessível sem o texto visível | corrigido (Ciclo 7) |
| A-35 | P3 | sugestão | Página do curso lê o curso duas vezes (título + página); sessão conferida no proxy e na página | sem gargalo medido: não otimizado (§45) |
| A-36 | P3 | sugestão | Filtro por data de aprovação usa `COALESCE` sem índice próprio | ok no volume atual; índice de expressão quando houver milhares de pedidos |

| A-37 | P2 | confirmado | Favicon era o logotipo do Next.js (padrão desde a Fase 0) | trocado por ícone **provisório** com a marca (Ciclo 8) |
| A-38 | P2 | confirmado | Descrição do site falava só de "questões" (produto antigo) | corrigida para cursos (Ciclo 8) |
| A-39 | P3 | confirmado | Sem `robots.txt`, `sitemap.xml` e Open Graph | criados (Ciclo 8) |
| A-40 | — | decisão | Nome, logotipo, dados da empresa e políticas | pendentes do proprietário (checklist §3) |

## Ciclo 2: base

### Panorama do código (§19)

- TypeScript: 0 `any`, 0 `@ts-ignore`, 0 `catch {}` vazio, 0 `console.log`, 0 TODO/FIXME.
- 25 arquivos de Server Actions: 22 validam com Zod; os 3 restantes validam à mão (tipo e tamanho)
  e conferem sessão/papel no servidor (`confirmar-email`, `aceitar-termos`, conexão do Mercado Pago).
- 7 rotas de API; todas conferem sessão, papel, assinatura ou segredo antes de agir.
- Lint e typecheck limpos antes e depois.
- Organização: monorepo preservado (`apps/web`, `packages/db`, `packages/validators`); regras de
  dinheiro e acesso centralizadas em `packages/db/src/venda.ts` e `apps/web/src/lib/acesso.ts`.

### A-01 Estorno e matrículas antigas (§20) — P0, confirmado

Ver DA-02 em `docs/decisoes-arquiteturais.md`. Depois de aplicar a migração em produção, conferir as
matrículas marcadas para revisão:

```sql
SELECT u.email, c.nome, m."inicioEm", m."expiraEm"
FROM matriculas m JOIN usuarios u ON u.id = m."usuarioId" JOIN concursos c ON c.id = m."concursoId"
WHERE m."baseOrigem" = 'legado-revisar'
ORDER BY m."inicioEm";
```

### A-03 Concorrência (§21) — P1

| Operação | Antes | Agora |
|---|---|---|
| Criar pedido | índice único de um pendente por aluno/curso (2º clique podia dar erro) | trava por aluno/curso: 2º clique recebe o mesmo pedido |
| Confirmar pagamento | `updateMany` condicional (idempotente) | idem + trava |
| Estorno | `updateMany` condicional | idem + trava; matrícula refeita dentro da trava |
| Cortesia | transação | idem + trava |
| Mesma cobrança liberando duas vezes | `mpPagamentoId` único + status condicional | sem mudança (já correto) |
| Webhook repetido | `eventos_pagamento` único por evento | sem mudança (já correto) |

### A-02 Isolamento dos testes (§22) — P0

Ver DA-01 e `docs/testes.md`.

## Ciclo 3: Mercado Pago

Ver DA-04. Checklist do §26 (checkout e pedidos):

| Item | Situação |
|---|---|
| Preço só do servidor, em centavos | já existia (`criarPedido` fotografa preço e acesso) |
| Comprador, referência única, curso + pedido + conta | já existia + `mpContaId` (Ciclo 3) |
| Reutilização segura da preferência | agora só reaproveita se a conta do link é a que recebe hoje |
| Expiração | preferência de 24 h (`expires`), link renovado com 10 min de folga |
| Checkout duplicado | 1 pendente por aluno/curso + trava (Ciclo 2) |
| URLs retornadas | `init_point` só se `https` no domínio do Mercado Pago (Ciclo 3) |
| Pagamento tardio | pedido cancelado que recebe pagamento aprovado vira pago; reconciliação olha cancelados também |
| Preço contratado preservado | já existia (valor fotografado no pedido) |
| API indisponível | mensagem ao aluno, nada liberado; reconciliação tenta de novo |
| Página de retorno não confirma pela URL | já existia: consulta a API (`conferirPagamento`) |

Webhooks (§27): assinatura HMAC conferida em tempo constante; repetição pela tabela `eventos_pagamento`;
fora de ordem e repetidos não regridem (sempre relê o estado atual na API; estornado não volta a pago);
falha devolve 500 e a notificação não é marcada como concluída; limite por IP; ocorrências persistentes;
nenhum reembolso automático.

## Ciclo 4: financeiro

Ver DA-06 (definições, datas, premissa a confirmar). Testes: fórmulas com números (validators), extração dos
números reais do pagamento (validators), gravação da taxa/líquido/liberação e marcação de contestação (e2e),
identidades da tela (e2e: líquida = bruto − taxas − reembolsos; resultado = líquida − despesas).

## Ciclo 6: infraestrutura

Ver `docs/deploy.md` (serviços, build/start, variáveis, migrações, healthcheck, arquivos, backups com
teste de restauração, rollback, monitoramento). Nada foi publicado nem migrado em produção.

## Ciclo 7: testes e desempenho

Números e resultados em `docs/testes.md`. Desempenho medido (não estimado):

| Medida | Resultado | Como |
|---|---|---|
| Tempo até o primeiro byte, páginas públicas | p50 ≈ 1,4 ms, p95 ≤ 3 ms (casca pré-renderizada) | `next start` local, 25 requisições por rota |
| Tempo total da página inicial e do catálogo | p50 ≈ 9 ms, p95 ≤ 12 ms (com a lista de cursos do banco) | idem |
| Peso da página inicial | JS 192 KB · CSS 12 KB · fontes 149 KB · HTML 14 KB (comprimidos) | Playwright, `encodedBodySize` |
| LCP local | 72–120 ms (celular e computador) | `largest-contentful-paint` |
| Carga: 20 conexões por 15 s | catálogo ~113 req/s (p50 234 ms, p99 364 ms); início ~108 req/s; saúde ~836 req/s; 0 erros | autocannon, máquina de 2 núcleos |
| Consultas por página logada | 12 a 27 (inclui sessão) | log do Postgres, banco local |
| N+1 | **não há** na página do curso: 27 consultas com 2 aulas e com 33 aulas | idem, antes e depois de 30 aulas a mais |
| Cache das páginas | todas `private, no-store` (nenhum HTML de aluno em cache compartilhado) | cabeçalhos do `next start` |

Esses números são **desta máquina** e servem de linha de base: não dizem quantos alunos simultâneos o
Railway aguenta (o prompt proíbe inventar capacidade). Para isso: repetir a carga contra a homologação.

## Ciclo 8: lançamento

`docs/checklist-lancamento.md` (critérios do §48 com o estado real, roteiro de homologação do Mercado Pago,
informações que dependem do proprietário, lançamento controlado) e `docs/roadmap.md`.
