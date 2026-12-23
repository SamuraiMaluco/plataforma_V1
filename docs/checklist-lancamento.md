# Checklist de lançamento

Estado em 21/12/2026, ramo `redesign/identidade-estudantil` (nada publicado). Legenda: ✅ feito e
verificado · 🟡 feito, falta uma verificação sua ou no ar · ⛔ depende de você · ⬜ não começado.

## 1. Critérios de liberação (§48)

| Critério | Estado | Evidência / o que falta |
|---|---|---|
| Identidade visual aprovada | 🟡 | design system aplicado em todo o app; **aguarda sua aprovação** (capturas no relatório) |
| Responsividade validada | ✅ | 31 telas × 6 larguras (360–1920) sem rolagem lateral; 3 telas corrigidas no Ciclo 4 |
| Funcionalidades existentes preservadas | ✅ | suíte e2e completa passando (desktop e celular); nenhuma função removida |
| Sem bugs críticos conhecidos | ✅ | P0 da auditoria corrigidos (A-01, A-02, A-09, A-10) |
| Riscos relevantes corrigidos ou aceitos | 🟡 | P1 abertos: A-23 (Next 16.4.5, aguarda autorização) e A-30 (repetir restauração com backup real) |
| Lint, typecheck, build | ✅ | ver `docs/testes.md` |
| Testes necessários aprovados | ✅ | ver `docs/testes.md` |
| Pagamentos homologados | ⛔ | seção 2: precisa das suas credenciais e contas de teste do Mercado Pago |
| Permissões verificadas | ✅ | e2e de admin/professor/aluno (404 fora do papel), auditoria do Ciclo 5 |
| Backups configurados e testados | 🟡 | procedimento testado localmente; configurar no Railway e testar restauração com backup real |
| Persistência de arquivos garantida | 🟡 | Volume no Railway (`ARQUIVOS_DIR`), conferir que está montado; `pnpm db:arquivos` |
| Monitoramento operacional | 🟡 | `/api/saude` pronto; criar o monitor externo e o healthcheck do Railway (`docs/deploy.md` §8) |
| Documentos institucionais finalizados | ⛔ | seção 3 |
| Rollback documentado | ✅ | `docs/deploy.md` §7 e cada DA em `docs/decisoes-arquiteturais.md` |
| Aprovação expressa do proprietário | ⛔ | — |

## 2. Homologação do Mercado Pago (§47)

Num serviço de **homologação** (banco próprio, `MP_AMBIENTE=teste`, credenciais de teste, `docs/deploy.md`).
Pagamento real só com sua autorização explícita (último item). Anote data e resultado em cada linha.

| # | Cenário | Como | Esperado |
|---|---|---|---|
| 1 | Conectar a conta de teste | Financeiro › Mercado Pago, "Conta de teste" | "Mercado Pago conectado", nº da conta de teste |
| 2 | Compra avulsa com cartão aprovado | aluno de teste compra; cartão de teste APRO | curso liberado sozinho; pedido com taxa e liberação preenchidas |
| 3 | Pix | aluno paga com Pix de teste | liberado ao confirmar |
| 4 | Cartão recusado | cartão de teste OTHE | pedido segue pendente; nada liberado |
| 5 | Pagamento pendente | cartão de teste CONT | pendente; libera quando aprovar |
| 6 | Webhook | painel do MP › Webhooks › simular | `eventos_pagamento` com resultado; repetir não duplica |
| 7 | Webhook com assinatura errada | trocar `MP_WEBHOOK_SECRET` por um minuto | 401; nada muda |
| 8 | Estorno total | estornar pelo painel do MP | pedido Estornado, acesso sai, "Reembolsos" no Financeiro |
| 9 | Contestação | (se o MP de teste permitir) | Estornado com tipo contestação |
| 10 | Notificação perdida | desligar o webhook, pagar, rodar a conferência | liberado pela reconciliação |
| 11 | Troca de conta | conectar outra conta de teste com pedido aberto na anterior | pedido antigo continua liberando; checkout novo na conta nova |
| 12 | Pagamento para outra conta | pagar uma preferência criada por outra conta com a referência do pedido | não libera; ocorrência "outra conta" |
| 13 | Permissões | aluno e professor acessando Financeiro | 404 |
| 14 | **Premissa da taxa no estorno** (DA-06) | conferir no extrato do MP se a tarifa volta no estorno | ajustar a fórmula se não voltar |
| 15 | `live_mode` dos usuários de teste | ver no pagamento (API) se vem `false` | confirma a regra de ambiente (DA-04) |
| 16 | Produção, pagamento real controlado | **só com sua autorização**: curso de R$ 1,00, compra e estorno | liberado e retirado |

## 3. Informações institucionais que dependem de você (§46)

Nada disto foi inventado. Onde aparece hoje, está marcado como lacuna (`<Lacuna>`, fundo amarelo).

| Item | Onde vai | Estado |
|---|---|---|
| Nome comercial definitivo | `apps/web/src/lib/marca.ts` (`NOME_APP`) | ⛔ hoje "[Nome]" |
| Logotipo definitivo | substitui `app/icon.svg`, `favicon.ico`, `apple-icon.png` | ⛔ hoje um ícone **provisório** com a marca do cartão-resposta |
| Razão social, CNPJ, endereço, cidade/UF (foro) | Termos e Privacidade | ⛔ |
| E-mail de contato e de suporte | Termos, Privacidade, rodapé | ⛔ |
| Encarregado de dados (LGPD): nome e e-mail | Privacidade | ⛔ |
| Política de cancelamento e de reembolso | Termos | ⛔ (decisão comercial) |
| Prazo fiscal de guarda de dados | Privacidade | ⛔ (confirmar com contador) |
| Revisão jurídica de Termos, Privacidade e Cookies | — | ⛔ recomendado antes de vender |
| Decisões de assinatura (DA-05) | `docs/arquitetura-pagamentos.md` §8 | ⛔ só se for lançar com assinatura |
| 2FA para admin (obrigatório no lançamento?) | `docs/seguranca.md` | ⛔ |

## 4. Lançamento controlado (§49)

1. **Grupo fechado** (10 a 30 alunos convidados), com cupom de cortesia (Liberar curso) ou preço normal.
2. **Duas semanas** acompanhando, todo dia:
   - cadastros e confirmações de e-mail (Resend: entregues × falhas);
   - logins e bloqueios (Administração › Segurança);
   - compras, pagamentos e liberações (Financeiro › Pedidos, ocorrências em aberto = 0);
   - conferência automática rodando (Financeiro › Mercado Pago);
   - erros (logs do Railway) e tempo de resposta (monitor de `/api/saude`);
   - suporte e feedback (um formulário ou e-mail combinado com o grupo).
3. Corrigir o que aparecer; só então abrir ao público.
