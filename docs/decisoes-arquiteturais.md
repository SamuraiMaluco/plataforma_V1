# Decisões arquiteturais

Registro curto de cada decisão que muda estrutura (banco, fluxo de dinheiro, segurança, testes).
Formato: contexto, decisão, consequências, como desfazer. Status: **proposta** (aguarda o
proprietário), **implementada** (no ramo `redesign/identidade-estudantil`, sem produção) ou **aprovada**.

---

## DA-01 Banco e servidor exclusivos para testes

- **Status:** implementada (Ciclo 2, §22).
- **Contexto:** Vitest e Playwright liam a `DATABASE_URL` do `.env`. Se ela apontasse para o banco do
  Railway, `pnpm test`/`pnpm e2e` gravariam usuários, pedidos e matrículas de teste em produção. O
  Playwright também reaproveitava qualquer servidor na porta 3000. E a base de testes sujava entre uma
  execução e outra (listas crescendo), o que fazia testes de professores falharem só na suíte completa.
- **Decisão:** variável própria `DATABASE_URL_TESTE`, conferida em `packages/db/src/banco-teste.ts`
  (nome com "test", máquina local, diferente da `DATABASE_URL`); e2e com servidor próprio na 3100 e
  `TRUNCATE` no começo. Detalhes em `docs/testes.md`.
- **Consequências:** é preciso criar um banco de teste uma vez (`pnpm db:teste`). Sem ele, o e2e não roda.
- **Desfazer:** reverter o commit do Ciclo 2 de testes; nenhuma mudança de banco.

## DA-02 Origem do acesso: base da matrícula

- **Status:** implementada (Ciclo 2, §20). Migração `20261221000000_matricula_base` **não aplicada em produção**.
- **Contexto (problema confirmado):** `recalcularMatricula` (chamada no estorno) refazia a matrícula só
  com os pedidos pagos restantes. Uma matrícula sem pedido (anterior às vendas, dada fora do sistema)
  era **apagada** num estorno; uma mais longa que os pedidos era **encurtada**. Teste que prova:
  `packages/db/src/venda.test.ts` falha 3 vezes com o código antigo e passa com o novo.
- **O que já distinguia a origem:** compra (`confirmadoPor = mercadopago:<id>` ou `admin:<id>`),
  grátis (`gratis`) e cortesia (`cortesia:<id>`) já eram pedidos pagos. Faltava só o acesso **sem pedido**.
- **Decisão:** três colunas em `matriculas`: `baseOrigem` (`legado` | `legado-revisar`; vazio = sem
  base), `baseInicioEm`, `baseExpiraEm` (vazio com base = vitalícia). O estorno refaz a matrícula a
  partir da base e soma os pedidos pagos restantes; sem base e sem pedidos, aí sim a matrícula sai.
- **Por que não uma tabela de "direitos de acesso":** resolveria também as assinaturas, mas é uma
  reescrita de todo o acesso. Fica como proposta para quando as assinaturas forem aprovadas (DA-05);
  a base nas colunas é o menor passo que corrige o problema sem mudar o resto.
- **Migração (dados existentes):** só acrescenta colunas e preenche a base onde o acesso **não** é
  explicado pelos pedidos:
  1. matrícula sem pedido pago → `legado` com as datas atuais;
  2. vitalícia sem pedido pago vitalício → `legado` vitalícia;
  3. matrícula que começou mais de 1 min antes do primeiro pedido pago → `legado-revisar` com as datas
     atuais (não dá para saber até quando ia a parte antiga; fica a mais generosa, nunca tira acesso).
  Nenhuma data de matrícula muda. Conferido com dados sintéticos dos 3 casos + compra normal (não marcada).
- **Rollback:** a aplicação antiga ignora as colunas novas (continua funcionando). Para remover:
  `ALTER TABLE "matriculas" DROP COLUMN "baseOrigem", DROP COLUMN "baseInicioEm", DROP COLUMN "baseExpiraEm";`
  e apagar a linha da migração em `_prisma_migrations`. Fazer backup antes (docs/deploy.md).
- **Para o admin depois da migração:** conferir as linhas `legado-revisar` (consulta em `docs/auditoria.md`).

## DA-03 Trava por aluno e curso nas operações de acesso

- **Status:** implementada (Ciclo 2, §21).
- **Contexto (risco confirmado no código):** `matricular` lia a data de vencimento e depois gravava.
  Duas liberações simultâneas do mesmo aluno/curso (pagamento + cortesia, duas notificações) podiam ler
  a mesma data, e uma "comia" os meses da outra. Dois cliques em "comprar" podiam esbarrar no índice
  único e mostrar erro.
- **Decisão:** `pg_advisory_xact_lock` por par aluno/curso dentro da transação de `criarPedido`,
  `confirmarPedido`, `concederCurso`, `matricular` e do estorno. Só serializa o mesmo par; não bloqueia
  outros alunos nem outras tabelas. Sem mudança de banco.
- **Testes:** dois cliques juntos (um pedido), pagamento e cortesia juntos (os períodos somam), três
  estornos juntos (matrícula coerente).

## DA-04 Conta recebedora por pedido, ambientes e histórico de conexões

- **Status:** implementada (Ciclo 3, §24–§28). Migração `20261221010000_pagamento_seguro` não aplicada em produção.
- **Problemas confirmados no código:**
  1. Com a conta conectada falhando (token ilegível, vencido), o site caía em silêncio no `MP_ACCESS_TOKEN`:
     outra conta passava a receber.
  2. Nada conferia a conta que recebeu (`collector_id`) nem o ambiente (`live_mode`): um pagamento de
     teste, ou feito para outra conta com a referência do pedido, liberava o curso se o valor batesse.
  3. Conectar outra conta **sobrescrevia** a anterior e desconectar **apagava**: os pagamentos da conta
     antiga deixavam de poder ser consultados (estorno não chegava mais).
  4. Pagamento duplicado e valor divergente só iam para o log do servidor.
  5. A reconciliação pegava "os 200 mais recentes": com o sistema crescendo, os antigos nunca eram
     conferidos; duas rodadas podiam rodar juntas; nada registrava a última conferência.
  6. Desconectar a conta não pedia a senha (conectar já pedia).
- **Decisão:**
  - `conexoes_pagamento` vira histórico: uma linha por conta, `ativa` (só uma por provedor, índice
    parcial único), tokens guardados cifrados também das antigas. Nunca apagada.
  - `pedidos.mpContaId`: a conta ativa quando o checkout abriu. O pagamento só libera se `collector_id`
    for ela, e é consultado com o token dela.
  - `MP_AMBIENTE` (`producao` | `teste`; padrão `producao` com `NODE_ENV=production`): em produção, só
    `live_mode: true` libera, e conta/token de teste não abrem checkout.
  - Sem fallback: com conta ativa, a falha dela desliga o pagamento on-line. `MP_ACCESS_TOKEN` só vale
    sem conta ativa, e a conta dela vem do número no fim do token.
  - `ocorrencias_pagamento`: valor, moeda, conta, ambiente divergentes, pagamento duplicado, estorno de
    outro pagamento, conferência falhando. Uma por (tipo, referência); o admin marca como resolvida.
  - Reconciliação: `pedidos.mpConferidoEm` e `mpFalhasConferencia`; ordem "nunca conferidos primeiro";
    trava em `tarefas` (lease de 10 min); teto de 50 s; pausa de 150 ms entre chamadas; última rodada
    visível ao admin.
  - Renovação do token com trava por conta (`pg_try_advisory_xact_lock`): duas requisições não gastam o
    mesmo refresh token.
  - Desconectar pede a senha (reautenticação), como conectar.
  - **Acompanhamento ≠ recebimento:** notificações e reconciliação funcionam enquanto existir QUALQUER conta
    conhecida (ativa ou do histórico); só o checkout novo exige conta ativa. Desconectar a conta não para os
    estornos e contestações dos pedidos que ela recebeu (achado na revisão final).
  - O link do checkout só é seguido se for `https` no domínio do Mercado Pago.
- **Não feito (depende de decisão):** reembolso automático (§27: "não executar sem política aprovada");
  2FA para admin (avaliado em `docs/seguranca.md`).
- **Testes:** unidade (`decidirPagamento` com conta e ambiente; link do checkout; conta do token;
  ocorrências; trava da tarefa) e e2e (troca de conta com pedido antigo liberando; desconectar com senha;
  pagamento para outra conta; pago duas vezes; valor errado; admin resolve a ocorrência).
- **Rollback:** a aplicação antiga não roda sobre a migração nova (a chave de `conexoes_pagamento`
  mudou). Para voltar: backup antes; `DROP TABLE ocorrencias_pagamento, tarefas; DROP TYPE
  "TipoOcorrenciaPagamento"`; em `pedidos`, `DROP COLUMN` das 3 colunas; em `conexoes_pagamento`, apagar
  as linhas inativas, `DROP CONSTRAINT conexoes_pagamento_pkey`, `ADD PRIMARY KEY ("provedor")` e
  `DROP COLUMN` das colunas novas; apagar a linha da migração em `_prisma_migrations`.

## DA-05 Assinaturas (pagamentos híbridos)

- **Status:** proposta (`docs/arquitetura-pagamentos.md`), **aguarda as decisões comerciais** da seção 8
  daquele documento. Não implementada: o prompt (§30) proíbe decidir modalidades, preços, tolerância,
  cancelamento e reembolso sem o proprietário. Nenhuma tela ou chave de assinatura existe.

## DA-06 Números financeiros reais e definições dos indicadores

- **Status:** implementada (Ciclo 4, §31–§32). Migração `20261221020000_financeiro_real` (só colunas vazias).
- **Problema confirmado:** a tela chamava de "renda líquida" o bruto menos despesas: ignorava as taxas do
  Mercado Pago e os estornos (bruto tratado como lucro). Não havia data de aprovação no Mercado Pago, data
  de liberação do dinheiro, nem distinção entre estorno e contestação.
- **Decisão:** o pedido guarda os números **informados** pelo Mercado Pago para o pagamento que o liberou
  (`mpTaxaCentavos` = soma do `fee_details` pago pelo vendedor, `mpLiquidoCentavos` =
  `net_received_amount`, `mpAprovadoEm` = `date_approved`, `mpLiberacaoEm` = `money_release_date`),
  atualizados a cada conferência; `estornoTipo` = `estorno` | `contestacao` | `admin`. Nada é estimado:
  o que não veio fica vazio e a tela conta "vendas sem taxa informada".
- **Definições** (código: `packages/validators/src/financeiro.ts`; testes com números):

| Indicador | Fórmula | Data que conta |
|---|---|---|
| Faturamento bruto | soma dos pedidos pagos (inclui os depois estornados) | aprovação |
| Taxas do Mercado Pago | soma das taxas informadas, só das vendas que seguem pagas | aprovação |
| Reembolsos | soma dos estornos e contestações | estorno |
| Receita líquida | bruto − taxas − reembolsos | — |
| Despesas operacionais | lançadas pelo admin (avulsa no mês; mensal todo mês ativo) | data da despesa |
| Resultado operacional | receita líquida − despesas (não é lucro contábil: sem impostos nem depreciação) | — |
| Quantidade de vendas | pedidos pagos com valor > 0 (cortesia e grátis fora) | aprovação |
| Ticket médio | bruto ÷ quantidade de vendas | aprovação |
| A receber | líquido informado das vendas pagas com liberação no futuro | liberação |
| Pagamentos pendentes | pedidos aguardando pagamento hoje | situação atual |
| Divergentes / duplicados | ocorrências em aberto | situação atual |

- **Filtros:** período (já existia) e curso (novo; com curso, as despesas ficam de fora porque não são por
  curso, e o resultado operacional não aparece). **Modalidade** e **status** não viraram filtro do painel:
  só existe uma modalidade (compra avulsa) até as assinaturas serem aprovadas, e o status já é a navegação
  de Financeiro › Pedidos. Indicadores de assinatura (MRR, ARR, churn...) entram com a DA-05.
- **Premissa a confirmar na homologação:** quando o Mercado Pago devolve um pagamento, ele pode devolver a
  tarifa também. Por isso a taxa de venda estornada não entra em "Taxas" (só o valor devolvido entra em
  "Reembolsos"). Conferir com o extrato da conta de testes (docs/checklist-lancamento.md).
- **Gráfico:** receita líquida e despesas em colunas, resultado operacional em linha, um eixo só; cores
  conferidas com o validador da skill de gráficos; tabela completa em "Ver em tabela".

## DA-07 Página inicial como documento de seções versionado (Personalização do Site)

- **Status:** implementada (dez/2026). Migração `20261223000000_personalizacao_site` (só tabelas novas).
- **Problema:** a página inicial era código fixo; qualquer mudança exigia programador e deploy.
- **Decisão:** a página é um **documento JSON de seções** (`DocumentoPagina`), e a identidade é outro
  documento (`Tema`), guardados em `versoes_site` com estados RASCUNHO / PUBLICADA / ARQUIVADA (um rascunho
  e uma publicada por página, por índice único parcial). Cada tipo de seção é descrito **uma vez** por uma
  DSL de campos (`validators/site/campos.ts`) que gera validação estrita (servidor, ao salvar e publicar),
  leitura tolerante (renderização: campo inválido vira o padrão, tipo desconhecido é ignorado), o tipo TS
  e o formulário do editor. Um **renderizador único** (`apps/web/src/site`) desenha a página pública e a
  prévia. Sem dados publicados, vale `DOCUMENTO_PADRAO` + `TEMA_PADRAO` = a página e a identidade de antes.
- **Por que não tabelas por seção:** 17 tipos com campos aninhados (listas de botões, banners, números)
  virariam dezenas de tabelas e migrações a cada tipo novo; a versão inteira como JSON torna publicar e
  restaurar uma cópia atômica. O preço (sem integridade referencial dentro do JSON) é pago na leitura: toda
  referência (mídia, curso, professor, depoimento) é resolvida na hora e, se sumiu, some da página.
- **Concorrência:** publicar/salvar/restaurar rodam em transação com `pg_advisory_xact_lock` por página;
  o rascunho tem revisão otimista (duas abas não se sobrescrevem).
- **Histórico:** 50 versões publicadas por página; restaurar copia para o rascunho (nunca direto ao público).
- **Sem HTML livre:** texto formatado é o JSON do Tiptap limpo pela mesma lista das anotações e desenhado
  como React; links e vídeos passam por listas de permissões; tema só aceita valores fechados e cores com
  contraste ≥ 4,5:1.

## DA-08 Mídias do site no armazenamento de arquivos, otimizadas no envio

- **Status:** implementada (dez/2026). Dependência nova: `sharp` 0.35.5 (já vinha com o Next, agora direta).
- **Decisão:** imagens e vídeos ficam em `ARQUIVOS_DIR` (o Volume que já guarda os PDFs; trocar por S3/R2 =
  reescrever `lib/arquivos.ts`); a tabela `midias` guarda só os dados. Imagem é reprocessada com sharp
  (WebP, ≤ 2400 px, sem metadados, alfa preservado, variantes 480/960/1600). Vídeo é gravado em disco
  enquanto chega (sem carregar na memória), até 80 MB. Dedupe por SHA-256. Rota pública `/midia/<chave>`
  só para chaves cadastradas, imutável em cache, com `Range`.
- **Por que não serviço externo:** sem custo novo nem conta de terceiro (exigência da missão); o Volume já
  existe. Para muito vídeo, a recomendação continua YouTube/Vimeo por link (suportado), como nas aulas.
- **Apagar com segurança:** mídia citada no rascunho, na versão publicada ou num depoimento não é apagada;
  a tela mostra onde e oferece "trocar por outra" (rascunhos e depoimentos).
