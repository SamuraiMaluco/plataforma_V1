# Pagamentos híbridos: arquitetura proposta

Status: **proposta para aprovação** (24/11/2026). Nada disto está no banco ainda.

> **Revisão do Ciclo 3 (21/12/2026):** a proposta foi reavaliada e continua válida; as cinco camadas
> (oferta, contratação, cobrança, estado financeiro, direito de acesso) estão separadas como o prompt
> pede (§29). **Não implementada** porque depende das decisões da seção 8 (§30: "não tomar decisões
> comerciais unilateralmente"). O risco citado na seção 5 (estorno apagando matrícula antiga) **foi
> corrigido** no Ciclo 2 (DA-02 em `docs/decisoes-arquiteturais.md`). Quando as assinaturas entrarem,
> o período de assinatura soma ao acesso como uma origem a mais, sem tocar na base da matrícula.

Três modalidades convivem, independentes:

1. **Compra avulsa** de um curso (o que já existe: `Pedido` → `Matricula`, Checkout Pro).
2. **Assinatura por curso** (mensal ou anual).
3. **Assinatura geral**: todo o catálogo elegível, ou um conjunto escolhido de cursos (mensal ou anual).

O admin escolhe, curso a curso, quais modalidades existem. Tudo novo nasce **desligado** (`ASSINATURAS_LIGADAS` vazio) até os testes terminarem.

## 1. Cinco camadas separadas

| Camada | Pergunta que responde | Onde mora |
| --- | --- | --- |
| **Oferta** | O que está à venda, por quanto, em que ritmo? | `Concurso` (avulso, já existe) + `PlanoAssinatura` + `PlanoCurso` |
| **Contratação** | Quem contratou o quê, e em que estado está o contrato? | `Pedido` (avulso, já existe) + `Assinatura` |
| **Cobrança** | Cada tentativa de cobrar: quanto, quando, resultado | `Pedido` (avulso) + `CobrancaAssinatura` (uma linha por fatura do Mercado Pago) |
| **Estado financeiro** | Está em dia? Inadimplente? Quanto entra por mês? | Calculado das cobranças (nunca só do status da assinatura) |
| **Direito de acesso** | Este aluno pode ver este curso agora? | `Matricula` (avulso, já existe) **ou** `PeriodoAssinatura` vigente |

Regra central: **acesso por assinatura só nasce de cobrança aprovada e conferida na API**. Cada cobrança aprovada cria um `PeriodoAssinatura` (de tal dia a tal dia). O status "authorized" da assinatura no Mercado Pago **não** dá acesso sozinho.

## 2. O que o Mercado Pago oferece (conferido na documentação em 24/11/2026)

- **API de assinaturas**: `POST /preapproval` (criar), `GET/PUT /preapproval/{id}` (ler, cancelar, pausar, trocar valor), `GET /preapproval/search`; planos em `/preapproval_plan`; **faturas** (cada cobrança do ciclo) em `GET /authorized_payments/{id}` e `GET /authorized_payments/search?preapproval_id=`; o pagamento de cada fatura em `GET /v1/payments/{id}`.
- **Duas formas de contratar**:
  - *Sem plano associado, pagamento pendente*: criamos a assinatura com `status: "pending"` e o aluno conclui num link do Mercado Pago escolhendo como pagar. **É a escolha proposta**: nenhum dado de cartão passa pelo nosso site.
  - *Autorizada com cartão* (`card_token_id`, inclusive com plano associado): exige o formulário de cartão do Mercado Pago (Brick) dentro do nosso site. Fica como alternativa se o fluxo do link não servir.
- **Renovação**: o Mercado Pago gera e cobra cada fatura na data do ciclo; a primeira em até ~1 h depois da autorização.
- **Recusa**: a fatura recusada entra em `recycling` e passa por **até 4 novas tentativas numa janela de 10 dias**. Depois de **3 faturas recusadas** a assinatura é **cancelada automaticamente** pelo Mercado Pago.
- **Meios de pagamento**: a página geral de assinaturas no Brasil cita saldo em conta, Pix, cartão de crédito e débito e boleto, mas a página do fluxo não detalha quais valem para cobrança **automática**. **A confirmar no ambiente de testes** antes de prometer ao aluno (a hipótese mais provável é cartão para a recorrência automática).
- **A confirmar no ambiente de testes**: se o e-mail do pagador (`payer_email`) precisa ser o da conta Mercado Pago de quem paga; o nome exato dos tópicos de notificação de assinatura e de fatura; os status possíveis da assinatura e da fatura.

Fontes: [faturas e novas tentativas](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/integration-configuration/subscription-no-associated-plan/authorized-payments), [visão geral da API](https://www.mercadopago.com.br/developers/pt/reference/online-payments/subscriptions/overview), [pagamento pendente](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/integration-configuration/subscription-no-associated-plan/pending-payments), [criar assinatura](https://www.mercadopago.com.br/developers/pt/reference/online-payments/subscriptions/create-preapproval/post), [visão geral de assinaturas](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/overview).

## 3. Modelos Prisma propostos (só acrescentam)

```prisma
// --- Oferta ------------------------------------------------------------------

// Novos campos em Concurso (com valor padrão: nada muda para os cursos atuais).
//   vendaAvulsa              Boolean @default(true)   // compra avulsa ligada (como hoje)
//   elegivelAssinaturaGeral  Boolean @default(false)  // entra nos planos "todo o catálogo"

enum TipoPlano {
  CURSO          // assinatura de um curso
  GERAL_TODOS    // todo o catálogo elegível (Concurso.elegivelAssinaturaGeral)
  GERAL_SELECAO  // conjunto escolhido de cursos (PlanoCurso)
}

enum FrequenciaPlano {
  MENSAL
  ANUAL
}

model PlanoAssinatura {
  id             String          @id @default(uuid(7)) @db.Uuid
  nome           String
  descricao      String?
  tipo           TipoPlano
  frequencia     FrequenciaPlano
  valorCentavos  Int
  // Dias de acesso depois do fim do período pago enquanto o Mercado Pago tenta cobrar de novo.
  toleranciaDias Int             @default(7) @db.SmallInt
  // Rascunho = só o admin vê; publicado = aparece para o aluno (se ASSINATURAS_LIGADAS).
  publicado      Boolean         @default(false)
  // Plano encerrado não aceita contratos novos; os atuais seguem até cancelar.
  encerradoEm    DateTime?
  criadoEm       DateTime        @default(now())
  atualizadoEm   DateTime        @updatedAt
  cursos         PlanoCurso[]
  assinaturas    Assinatura[]

  @@map("planos_assinatura")
}

// Cursos de um plano CURSO (exatamente um) ou GERAL_SELECAO (vários).
model PlanoCurso {
  planoId    String          @db.Uuid
  plano      PlanoAssinatura @relation(fields: [planoId], references: [id], onDelete: Cascade)
  concursoId String          @db.Uuid
  concurso   Concurso        @relation(fields: [concursoId], references: [id], onDelete: Restrict)

  @@id([planoId, concursoId])
  @@index([concursoId])
  @@map("planos_cursos")
}

// --- Contratação --------------------------------------------------------------

enum StatusAssinatura {
  AGUARDANDO_AUTORIZACAO // criada, o aluno ainda não concluiu no Mercado Pago
  ATIVA                  // autorizada e com a última cobrança em dia
  INADIMPLENTE           // última cobrança recusada; o Mercado Pago está tentando de novo
  PAUSADA
  CANCELADA              // por nós, pelo aluno ou pelo Mercado Pago (3 recusas)
  EXPIRADA               // nunca autorizada dentro do prazo
}

model Assinatura {
  id                  String           @id @default(uuid(7)) @db.Uuid
  usuarioId           String
  usuario             User             @relation(fields: [usuarioId], references: [id], onDelete: Restrict)
  planoId             String           @db.Uuid
  plano               PlanoAssinatura  @relation(fields: [planoId], references: [id], onDelete: Restrict)
  // Fotografia do contrato: mudar o plano depois não altera quem já assinou.
  valorCentavos       Int
  frequencia          FrequenciaPlano
  toleranciaDias      Int              @db.SmallInt
  status              StatusAssinatura @default(AGUARDANDO_AUTORIZACAO)
  mpPreapprovalId     String?          @unique
  mpStatus            String?          // último status visto na API (texto cru, para auditoria)
  mpAtualizadoEm      DateTime?        // data de modificação na API: notificação mais velha é ignorada
  linkAutorizacao     String?
  proximaCobrancaEm   DateTime?        // quando o Mercado Pago informar
  criadaEm            DateTime         @default(now())
  autorizadaEm        DateTime?
  cancelamentoPedidoEm DateTime?       // o aluno pediu; o envio ao Mercado Pago é repetido até dar certo
  canceladaEm         DateTime?
  motivoCancelamento  String?          // "aluno", "admin:<id>", "mercadopago:recusas", "expirada"
  atualizadaEm        DateTime         @updatedAt
  cobrancas           CobrancaAssinatura[]
  periodos            PeriodoAssinatura[]

  // Um contrato em aberto por aluno e plano (clicar duas vezes não duplica).
  // Se o Prisma não aceitar o "in" no índice parcial, ele vai em SQL na migração.
  @@unique([usuarioId, planoId], where: { status: { in: [AGUARDANDO_AUTORIZACAO, ATIVA, INADIMPLENTE, PAUSADA] } }, map: "assinaturas_uma_aberta_key")
  @@index([status])
  @@index([usuarioId])
  @@map("assinaturas")
}

// --- Cobrança -----------------------------------------------------------------

enum StatusCobranca {
  AGENDADA
  PROCESSANDO     // "waiting for gateway"
  RECUSADA_TENTANDO // "recycling": o Mercado Pago vai tentar de novo
  APROVADA
  RECUSADA        // esgotou as tentativas
  ESTORNADA       // devolvida (estorno ou contestação): o período dela é revogado
}

// Uma linha por fatura do Mercado Pago (authorized_payment). É o histórico
// financeiro: nunca é apagada.
model CobrancaAssinatura {
  id                     String         @id @default(uuid(7)) @db.Uuid
  assinaturaId           String         @db.Uuid
  assinatura             Assinatura     @relation(fields: [assinaturaId], references: [id], onDelete: Restrict)
  mpFaturaId             String         @unique // authorized_payment id
  mpPagamentoId          String?        @unique // payment id que pagou a fatura
  valorCentavos          Int
  vencimentoEm           DateTime       // data de débito do ciclo
  status                 StatusCobranca
  tentativas             Int            @default(0) @db.SmallInt
  mpStatus               String?
  mpAtualizadoEm         DateTime?
  aprovadaEm             DateTime?
  estornadaEm            DateTime?
  criadaEm               DateTime       @default(now())
  atualizadaEm           DateTime       @updatedAt
  periodo                PeriodoAssinatura?

  @@index([assinaturaId, vencimentoEm])
  @@index([status])
  @@map("cobrancas_assinatura")
}

// --- Direito de acesso --------------------------------------------------------

// Cada cobrança APROVADA (conferida na API) compra um período. O acesso por
// assinatura é: existe período não revogado cobrindo agora (+ tolerância, só
// enquanto a assinatura estiver INADIMPLENTE). Estorno revoga o período daquela
// cobrança e de mais nada.
model PeriodoAssinatura {
  id           String             @id @default(uuid(7)) @db.Uuid
  assinaturaId String             @db.Uuid
  assinatura   Assinatura         @relation(fields: [assinaturaId], references: [id], onDelete: Restrict)
  cobrancaId   String             @unique @db.Uuid // uma cobrança dá no máximo um período
  cobranca     CobrancaAssinatura @relation(fields: [cobrancaId], references: [id], onDelete: Restrict)
  inicioEm     DateTime
  fimEm        DateTime
  revogadoEm   DateTime?

  @@index([assinaturaId, fimEm])
  @@map("periodos_assinatura")
}
```

`EventoPagamento` (já existe) continua sendo o registro de notificações para não processar a mesma duas vezes; passa a receber também as de assinatura e de fatura.

## 4. Como cada coisa funciona

**Contratar.** O aluno escolhe o plano → criamos `Assinatura` (AGUARDANDO_AUTORIZACAO, contrato fotografado) → `POST /preapproval` com `status: "pending"`, `external_reference = assinatura.id`, `X-Idempotency-Key = assinatura.id` → guardamos o id e o link → o aluno conclui no Mercado Pago. A volta para o site **só mostra o estado** e pede uma conferência na API; nunca libera nada.

**Cada cobrança.** Notificação (assinatura conferida, igual à de hoje) ou reconciliação → `GET /authorized_payments/{id}` → upsert de `CobrancaAssinatura` pelo id da fatura → se aprovada, conferimos o pagamento (`GET /v1/payments/{id}`: aprovado, em reais, valor da fatura, referência da assinatura) → numa transação: cobrança APROVADA + `PeriodoAssinatura` (de `max(fim do último período válido, data do pagamento)` até + 1 mês ou + 1 ano). O `cobrancaId` único garante que a mesma cobrança nunca dá dois períodos.

**Fora de ordem e repetida.** Toda notificação faz o site **reler o estado na API** e gravar só se a data de modificação da API for mais nova que a guardada (`mpAtualizadoEm`). Estados finais não voltam (CANCELADA não vira ATIVA). Repetida: `EventoPagamento` + chaves únicas.

**Recusa.** Fatura em `recycling` → cobrança RECUSADA_TENTANDO, assinatura INADIMPLENTE. O acesso continua até `fim do último período + toleranciaDias` (padrão 7, configurável por plano, documentado na tela do plano). Aprovada numa nova tentativa → volta a ATIVA, período novo. Três recusas → o Mercado Pago cancela → CANCELADA; o acesso vai até o fim do período já pago (sem a tolerância).

**Cancelar.** O aluno pede → `cancelamentoPedidoEm` (só a primeira vez conta) → `PUT /preapproval/{id}` com `status: "cancelled"` → CANCELADA. Se o Mercado Pago não responder, fica "cancelamento pedido" e a reconciliação reenvia. O acesso segue até o fim do período pago. **Cancelar uma assinatura nunca mexe em `Matricula` nem em outra assinatura.**

**Estorno e contestação.** Pagamento `refunded`/`charged_back` → cobrança ESTORNADA → `revogadoEm` no período dela (só dela). Os outros períodos e as matrículas avulsas não mudam.

**Acesso** (`lib/acesso.ts`, o único lugar que decide): cursos liberados = matrículas vigentes (como hoje) **∪** cursos cobertos por assinaturas com período vigente. Cobertura: plano CURSO → o curso dele; GERAL_SELECAO → `PlanoCurso`; GERAL_TODOS → cursos com `elegivelAssinaturaGeral`. A conta é feita na hora (sem tabela de acesso derivada), uma leitura por requisição, como hoje.

**Reconciliação** (a mesma rotina de hora em hora que já existe, sem depender de webhook): para cada assinatura não final → `GET /preapproval/{id}` e `GET /authorized_payments/search?preapproval_id=` → mesmo processamento das notificações; cobranças aprovadas dos últimos 45 dias → reconfere estorno; AGUARDANDO_AUTORIZACAO há mais de 7 dias → cancela no Mercado Pago e vira EXPIRADA; cancelamentos pedidos e não confirmados → reenvia.

**Valor do plano mudou.** Vale só para contratos novos. Contratos atuais mantêm o valor fotografado (mudar quem já assina exigiria `PUT /preapproval` com aviso ao aluno; fica fora desta fase).

## 5. Convivência com o que existe

- `Pedido` e `Matricula` **não mudam** (nenhuma coluna alterada, nenhum dado mexido). Toda compra avulsa e todo direito já adquirido continuam como estão.
- Aluno com o curso **vitalício** não vê a oferta de assinatura daquele curso. Aluno com assinatura que cobre o curso vê o aviso "já incluso na sua assinatura" antes de comprar avulso (pode comprar se quiser; os direitos somam).
- Risco já existente, a corrigir nesta fase: o estorno de um pedido refaz a matrícula **só a partir dos pedidos pagos**. Uma matrícula antiga criada sem pedido (anterior ao sistema de pedidos, ou por SQL) sumiria num estorno. Proposta: `recalcularMatricula` só remove o que os pedidos explicam (nunca reduz uma matrícula que já existia sem pedido). Com teste de regressão antes.

## 6. Plano de migração

Uma migração, **só acrescentando**:

1. Enums novos: `TipoPlano`, `FrequenciaPlano`, `StatusAssinatura`, `StatusCobranca`.
2. Colunas novas em `concursos` com valor padrão (`vendaAvulsa` = true, `elegivelAssinaturaGeral` = false): o comportamento atual não muda.
3. Tabelas novas: `planos_assinatura`, `planos_cursos`, `assinaturas`, `cobrancas_assinatura`, `periodos_assinatura` (chaves estrangeiras com `RESTRICT` onde há dinheiro: nada financeiro é apagado em cascata).
4. Índice parcial único de uma assinatura aberta por aluno e plano.

Nenhum `UPDATE` em dado existente, nenhum `DROP`. Desfazer = não usar (as tabelas ficam vazias com a chave desligada).

## 7. Interruptor e testes

- `ASSINATURAS_LIGADAS` (variável de ambiente): sem ela, nenhuma tela de assinatura aparece para o aluno e as ações recusam. O admin pode montar planos em rascunho antes.
- Testes no banco (`packages/db`): regras de período, tolerância, estorno, idempotência e corrida (duas notificações da mesma fatura ao mesmo tempo).
- Testes e2e com o Mercado Pago simulado (nunca cobrança real): assinatura criada e autorizada; primeira cobrança aprovada; renovação; recusa e nova tentativa; cancelamento (pelo aluno e pelo Mercado Pago depois de 3 recusas); estorno; notificação repetida; fora de ordem; falha temporária (reconciliação recupera); acesso sem assinatura válida (404); volta do checkout sem pagamento (nada liberado); cancelar a assinatura não tira o avulso.
- Antes de ligar em produção: rodada no ambiente de testes do Mercado Pago com usuários de teste, para confirmar os pontos marcados "a confirmar".

## 8. Decisões que ficam com o Thiago

1. **Tolerância padrão** depois de uma recusa: 7 dias?
2. **Cancelamento**: acesso até o fim do período pago, sem devolução proporcional (proposto)? Ou devolução em algum caso?
3. **Curso que sai de um plano** (ou deixa de ser elegível): quem já assina perde na hora (proposto, mais simples) ou mantém até o fim do período pago?
4. **Período de teste grátis** (o Mercado Pago permite): quer ter?
5. Fluxo de contratação: **link do Mercado Pago** (proposto) ou formulário de cartão no nosso site (Brick)?
