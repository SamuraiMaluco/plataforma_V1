# Roadmap e continuidade

Para outra pessoa (ou outra sessão de IA) continuar sem ler a conversa inteira (§50).

## Estado (21/12/2026)

- **Último ciclo concluído:** Ciclo 8 (preparação do lançamento), no ramo `redesign/identidade-estudantil`.
  Nada foi publicado, enviado ao GitHub nem migrado em produção.
- **Prompt seguido:** "PLATAFORMA V1 — ULTRA MASTER PROMPT" (ciclos 1 a 8).
- **Ramo à parte:** `seguranca/next-16.4.5` (atualização do Next avaliada; aguarda autorização).

## O que cada ciclo entregou

| Ciclo | Entrega | Onde ler |
|---|---|---|
| 1 Identidade visual | design system "Sala de leitura" em todo o app, página inicial nova, índice do curso na aula | `docs/design-system.md` |
| 2 Estabilização | estorno preserva matrícula antiga, trava de concorrência, testes isolados | DA-01 a DA-03, `docs/testes.md` |
| 3 Mercado Pago | conta recebedora por pedido, ambientes, histórico de contas, ocorrências, reconciliação justa | DA-04, `docs/mercado-pago.md` |
| 4 Financeiro | números reais do Mercado Pago, indicadores separados (bruto não é lucro) | DA-06 |
| 5 Segurança | auditoria item a item, convite fora das Server Actions, dependências avaliadas | `docs/seguranca.md` |
| 6 Infraestrutura | `/api/saude`, `pnpm db:arquivos`, backup com restauração testada, guia de deploy | `docs/deploy.md` |
| 7 Testes | axe (acessibilidade), cenários que faltavam, medidas de desempenho | `docs/testes.md`, `docs/auditoria.md` |
| 8 Lançamento | metadados, robots, sitemap, ícone provisório, checklist | `docs/checklist-lancamento.md` |

## Decisões aprovadas

- Paleta e tipografia da proposta ("seguimos", 21/12): verde-floresta, esmeralda, dourado só no escuro,
  papel; Source Serif 4 + Instrument Sans; conceito "Sala de leitura".
- Seguir o prompt mestre à risca; executar todos os ciclos em sequência (21/12).

## Pendências (dependem do proprietário)

Ver `docs/checklist-lancamento.md` §3 e as decisões abertas em `docs/auditoria.md` (A-17, A-21, A-23, A-25,
A-26). Em resumo:

1. Aprovar a identidade visual aplicada no app inteiro.
2. Autorizar (ou não) a atualização do Next 16.4.5 (ramo pronto e testado).
3. Nome, logotipo e dados da empresa; políticas de cancelamento e reembolso.
4. Credenciais de teste do Mercado Pago para a homologação.
5. Decisões de assinatura (se entrarem no lançamento) e 2FA para admin.
6. Autorizar o envio do ramo ao GitHub, a migração em homologação e depois em produção.

## Próximos passos propostos

1. Revisão sua do ramo (capturas, relatório, este roadmap).
2. Merge no `main` (com sua autorização) → deploy em **homologação** → roteiro do checklist §2.
3. Ajustes da homologação → backup → migrações em produção → deploy → lançamento controlado (checklist §4).
4. Depois: assinaturas (DA-05), 2FA de admin, menu inferior fixo no celular (pendência do design system).
