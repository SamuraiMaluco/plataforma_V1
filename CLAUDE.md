# plataforma_V1: contexto do projeto

Plataforma de estudos para concursos de qualquer área. A V1 é um banco de questões com gabarito comentado, desempenho por assunto e assinatura paga. Aulas em vídeo ficam para depois. A planta completa (escopo, modelo de dados, regras, roteiro) está em https://claude.ai/code/artifact/e5478d6d-81f7-41e6-a4d6-4faa330d3ada e manda sobre este arquivo em caso de dúvida.

Desenvolvido no Windows com PowerShell e VS Code. Código e comentários em **português**; comentário explica *por quê*, não *o quê*.

## Fase atual

**Fase 0, Fundação** (feita): monorepo, Prisma + Postgres, Better Auth (cadastro, confirmação de e-mail, login, recuperação de senha), painel protegido, testes e CI.

Próxima: **fase 1, conteúdo e painel admin** (disciplinas, árvore de assuntos, bancas, órgãos, provas, editor de questão). Uma fase só começa quando a anterior passa no critério de pronto.

## Decisões já tomadas (não reabrir sem o Thiago pedir)

- Questões primeiro; aulas depois. Concursos de qualquer área.
- Pagamento: **PagBank, API de Checkout**, vendendo **acesso por período** (30 ou 365 dias, Pix ou cartão), sem renovação automática na V1.
- Visual: uma cor de foco (`#1F5FA8`), fundo oceano só na moldura e no menu, cartões brancos com raio de 10 px, Schibsted Grotesk na interface e Source Serif 4 no texto de questão. **Ícones só no menu.** Tokens em `apps/web/src/app/globals.css`.
- Nome da plataforma ainda não escolhido: fica em `apps/web/src/lib/marca.ts`.

## Estrutura

```text
apps/web/src/
  app/(conta)/   entrar, cadastro, esqueci-senha, redefinir-senha (fundo oceano + cartão)
  app/(app)/     área logada: menu + painel
  app/api/auth/  rotas do Better Auth
  lib/auth.ts    configuração do Better Auth (servidor)
  lib/sessao.ts  exigirUsuario(): ÚNICO lugar que decide se há sessão válida
  proxy.ts       redireciona quem nem tem cookie; NÃO é checagem de segurança
packages/db/      schema.prisma, migrações, cliente (adapter pg)
packages/validators/ schemas Zod compartilhados + testes
```

## Regras inegociáveis

1. **Só o webhook verificado do PagBank libera acesso** (fase 4). A página de retorno só mostra "confirmando". Confere o `x-authenticity-token` e consulta o pedido na API antes de liberar. Webhook idempotente.
2. **Gabarito nunca vai ao navegador antes da resposta.** Correção no servidor.
3. **Limite do plano grátis conferido no servidor**, em `America/Sao_Paulo`.
4. **Isolamento entre alunos**: recurso de outro aluno responde 404, não 403.
5. **Rotas de admin protegidas no servidor**, não só escondidas no menu. O papel nunca vem de formulário.
6. **Segredos só em variável de ambiente.** `.env` nunca no git; nem em log, print ou saída de terminal colada em chat.
7. **Migração aplicada nunca é editada.** Mudança de banco = migração nova (`pnpm db:migrate`).
8. **Toda tela tem os estados**: carregando, vazio, erro, sem conexão. Tela branca é bug.
9. **Nada de dado inventado na tela.** Sem dado real, estado vazio.
10. **Teste de regressão antes da correção**, para provar que reproduz o defeito.

## Armadilhas conhecidas

**Next 16 não é o Next que você conhece.** Leia `apps/web/node_modules/next/dist/docs/` antes de usar uma API nova. `middleware` agora é `proxy.ts`.

**Cache Components está ligado.** Ler sessão, `headers()` ou `cookies()` fora de um `<Suspense>` é erro de build. Componentes que chamam `exigirUsuario()` ficam dentro de `<Suspense>`.

**O proxy só protege a área logada.** Não redirecione quem tem cookie para fora de `/entrar`: cookie inválido cria laço infinito `/painel` ↔ `/entrar` (já aconteceu; há teste).

**Formulários de conta usam `usePronto()`.** O botão fica desativado até o JavaScript carregar. Sem isso, um clique rápido envia o formulário via GET e **a senha vai para a URL** (já aconteceu; há teste). Todo `<form>` novo tem `method="post"`.

**Toda ação assíncrona usa `try / catch / finally`** com o `finally` restaurando o loading. Sem isso o botão gira para sempre quando a API recusa.

**Prisma 7:** o cliente é gerado em `packages/db/src/generated` (fora do git) e exige o adapter `pg`. A config fica em `packages/db/prisma.config.ts` e lê o `.env` da raiz. Migrações usam `DIRECT_URL` (no Neon, a conexão sem pooling).

**Better Auth:** os modelos `User`, `Session`, `Account`, `Verification` e `RateLimit` precisam manter nomes de modelo e campo em inglês; as tabelas têm nomes em português via `@@map`. O limite de tentativas fica no banco e só liga em produção.

**E-mail:** sem `RESEND_API_KEY` em desenvolvimento, o e-mail sai no terminal. Em produção a falta da chave é erro de propósito. Nos testes e2e, `E2E_EMAIL_DIR` grava os e-mails em arquivo (nunca em produção).

**Variáveis no Turborepo:** o modo estrito filtra variáveis de ambiente. Variável nova usada no build vai em `turbo.json` → `tasks.build.env`.

## Antes de dizer que terminou

```powershell
pnpm lint; pnpm typecheck; pnpm test; pnpm e2e; pnpm build
```
