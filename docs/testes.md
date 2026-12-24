# Testes

Como rodar, o que cada camada cobre e as regras de isolamento. Números da última execução
completa ficam no fim deste arquivo (atualizados a cada ciclo).

## Preparar uma vez (no seu computador)

1. Crie um banco **vazio** só para os testes, com "teste" no nome (pgAdmin › Create › Database):
   `plataforma_teste`.
2. No `.env` da raiz:
   ```
   DATABASE_URL_TESTE=postgresql://postgres:SUA_SENHA@localhost:5432/plataforma_teste
   ```
3. Aplique as migrações nele: `pnpm db:teste` (repita sempre que entrar migração nova).

## Rodar

| Comando | O quê | Banco |
|---|---|---|
| `pnpm lint` | Biome (formatação e regras) | — |
| `pnpm typecheck` | TypeScript em todos os pacotes | — |
| `pnpm test` | Vitest: regras puras (`packages/validators`) e regras no banco (`packages/db`) | `DATABASE_URL_TESTE` |
| `pnpm e2e` | Playwright: fluxos no navegador (computador e celular) | `DATABASE_URL_TESTE`, **apagado no começo** |
| `pnpm build` | Build de produção | não conecta |

## Isolamento (Ciclo 2, §22)

- **Os testes nunca usam `DATABASE_URL`.** Vitest e Playwright leem só `DATABASE_URL_TESTE`, conferida
  em `packages/db/src/banco-teste.ts`: precisa ter "test" no nome do banco, ficar nesta máquina
  (`localhost`) e ser diferente de `DATABASE_URL`. Qualquer outra coisa:
  - Vitest: os testes de banco são **pulados** e o motivo aparece no terminal;
  - Playwright: **para antes de começar**, com a instrução.
  Para um banco de teste em outra máquina, de propósito: `PERMITIR_BANCO_TESTE_REMOTO=1`.
- **O e2e começa do zero:** `e2e/global-setup.ts` confere de novo que o banco conectado é de teste,
  exige as migrações aplicadas e faz `TRUNCATE` em tudo (menos `_prisma_migrations`).
- **Servidor próprio na porta 3100**, sempre subido pelo teste (`reuseExistingServer: false`). Um
  `pnpm dev` aberto na 3000 não é reaproveitado (ele teria outras variáveis: banco, Mercado Pago, e-mail).
- **Nada de serviço de verdade:** Mercado Pago simulado (`e2e/mercadopago-simulado.ts`, porta 4010),
  e-mails gravados em arquivo (`E2E_EMAIL_DIR`), `RESEND_API_KEY` e Google vazios no servidor do teste.
  Credenciais do simulado são fixas e falsas (`TEST-e2e-token` etc.).
- **CI:** o job e2e usa um Postgres de serviço chamado `plataforma_teste`, aplica as migrações com
  `pnpm db:teste` e roda os testes de banco e o e2e. O job de qualidade não tem banco: lá os testes de
  banco aparecem como pulados (de propósito).

## Testes ignorados (explícitos)

São pulados **de propósito**, com o motivo no próprio teste, e nunca contam como aprovados:

- No projeto **celular**, os fluxos de administração, pagamentos, editor do curso, professores, gestão,
  reconciliação, aulas, segurança e cursos (`test.skip(({ isMobile }) => isMobile, "...")`): são telas de
  computador ou fluxos já cobertos no projeto **computador**.
- Testes de banco do Vitest sem `DATABASE_URL_TESTE` válida.

## Última execução completa (23/12/2026, Personalização do Site)

| Comando | Resultado |
|---|---|
| `pnpm lint` | 324 arquivos, nenhum problema |
| `pnpm typecheck` | 4 pacotes sem erro |
| `pnpm test` | **158 aprovados**, 0 reprovados: validators 98 (13 arquivos), db 60 (6 arquivos) |
| `pnpm e2e` | **81 aprovados, 0 reprovados**: computador 59 (+1 ignorado, só celular) em 8,6 min; celular 22 (38 ignorados explícitos) em 1,5 min |
| `pnpm build` | sucesso (`/` em pré-renderização parcial; `/admin/site/**` dinâmicas) |

O e2e foi rodado **por projeto** (`--project=computador`, depois `--project=celular`): na execução única,
o sistema da sessão matou o servidor de teste por falta de memória perto do fim (intermitência conhecida,
abaixo); por projeto, tudo passou. Novos: `e2e/site.spec.ts` (8 cenários: acesso negado a não admin,
rascunho/publicação/histórico/restauração, validação, mídias com transparência/duplicado/arquivo falso/vídeo
com Range/origem/mídia em uso, depoimento com autorização, identidade com contraste, os 17 tipos em 8
larguras de 320 a 2560 px sem rolagem lateral + axe, editor no celular) e 6 telas do admin no axe.

## Execução anterior (21/12/2026, fim do Ciclo 8)

| Comando | Resultado |
|---|---|
| `pnpm lint` | 274 arquivos, nenhum problema |
| `pnpm typecheck` | 4 pacotes sem erro |
| `pnpm test` | **128 aprovados**, 0 reprovados: validators 74 (12 arquivos), db 54 (5 arquivos) |
| `pnpm e2e` | **73 aprovados, 0 reprovados, 31 ignorados** (os explícitos do celular, acima) em 7,8 min |
| `pnpm build` | sucesso |

Antes dos ciclos: 111 testes de unidade/banco e 45 cenários e2e. Agora: 128 e 52 cenários e2e em 16 arquivos
(cada cenário roda no projeto computador e, quando não é ignorado, no celular).

**Intermitência conhecida do ambiente da sessão (não do código):** em duas execuções completas, o sistema
matou o servidor de teste por falta de memória perto do fim (`ERR_CONNECTION_REFUSED`, "Target crashed")
e 2 testes de simulado no celular falharam; rodados de novo, sozinhos, passaram (4/4). A última execução
completa passou inteira.

## Cobertura dos cenários do prompt (§41–§43)

| Área | Cenários com teste |
|---|---|
| Estudante | cadastro, confirmação, login, recuperação de senha, troca de nome/senha/e-mail, catálogo, compra, confirmação de pagamento, liberação, aulas, PDF, questões, simulados (inclusive tempo esgotado), anotações, desempenho, renovação (6 + 6 meses), **acesso vencido** |
| Admin e professores | convite, criação de conta, permissões (404), revogação, cursos, módulos, aulas, questões, importação, simulados, publicação, pedidos, financeiro, conexão do Mercado Pago, auditoria (log de segurança), reconciliação |
| Financeiro | aprovado, pendente, recusado, valor e moeda divergentes, referência de outro pedido, **ambiente errado**, **conta errada**, webhook inválido, duplicado e fora de ordem, pagamentos e estornos simultâneos, checkouts duplicados, **checkout vencido**, pagamento tardio, cancelamento, estorno, contestação, **matrícula antiga**, vitalício, cortesia, falha temporária da API, webhook perdido (reconciliação), **troca de conta**, **autorização OAuth vencida sem fallback** |
| Acessibilidade | axe (WCAG 2.1 A/AA) em 20 telas, sem problema sério ou crítico |

**Sem teste automatizado (limites conhecidos):** renovação concorrente do token OAuth (a trava existe;
testar exige relógio controlado dentro do servidor), regressão visual por imagem (as capturas dependem de
fontes e do sistema; as capturas manuais estão no relatório), assinaturas (não implementadas). Esses ficam
no roteiro de homologação (`docs/checklist-lancamento.md`).
