# plataforma_V1

Plataforma de estudos para concursos: banco de questões, gabarito comentado e desempenho por assunto.

## O que já funciona (nov/2026)

**Aluno**
- Cadastro com confirmação de e-mail, login com senha ou **Google**, recuperação de senha, sessões abertas, troca de senha e e-mail.
- **Catálogo** público com preço; escolhe o curso no cadastro e paga pelo **Mercado Pago** (o acesso só libera com pagamento confirmado).
- **Cursos** organizados em **módulos** com aulas (vídeo do YouTube com janela flutuante, PDF, marcar como assistida, anotações ao lado), materiais em PDF e simulados.
- **Questões** com filtros, correção no servidor e gabarito comentado; **simulados** com tempo e resultado por disciplina; **Anotações** por matéria; **Desempenho**.
- Termos de uso, privacidade e cookies, com aceite registrado por versão.

**Administração** (`/admin`)
- **Editor do curso**: criar o curso pelo nome e montar tudo numa página — informações, **módulos e aulas** (arrastar e soltar, renomear no lugar, duplicar, aula pronta/incompleta, painel lateral para a aula), materiais (do curso inteiro ou do módulo), revisão e publicação, e **Ver como aluno**.
- Banco de questões (editor, prévia, pendentes, importar JSON), banco de aulas, disciplinas e assuntos, simulados.
- **Financeiro**: pedidos (pagos, pendentes, estornados) e **Conectar Mercado Pago** (a conta que recebe é ligada por um botão).
- **Segurança**: registro de logins, falhas, bloqueios e mudanças de conta (90 dias).
- **Professores**: convite por e-mail, área do professor (só conteúdo), autoria com foto para o aluno, revogar e reativar acesso.
- **Compilados**: "playlists" da equipe em questões, aulas e simulados, com filtros por compilado, autor e mais recentes; um compilado de questões entra num simulado com um clique.

**Próximos passos:** comissão por venda, lixeira e histórico, verificação em duas etapas, desconto por período, assinatura mensal/anual, telefone opcional no perfil e deploy no Railway.

## Stack

| Camada | Ferramenta |
| --- | --- |
| Web | Next.js 16 (App Router, Cache Components) + React 19 |
| Visual | Tailwind CSS 4, fontes Bricolage Grotesque e Source Serif 4 |
| Banco | PostgreSQL (local com pgAdmin; produção no Railway) + Prisma 7 com adapter `pg` |
| Login | Better Auth (e-mail e senha, Google, verificação, recuperação) |
| Pagamento | Mercado Pago (Checkout Pro + OAuth para conectar a conta) |
| E-mail | Resend |
| Validação | Zod (mesmos schemas no navegador e nos testes) |
| Testes | Vitest + Playwright |
| Qualidade | Biome, TypeScript estrito, GitHub Actions, Gitleaks |
| Monorepo | pnpm workspaces + Turborepo |

```text
apps/web/            Next.js: telas, rotas de auth e de pagamento, proxy
packages/db/         schema.prisma, migrações, cliente Prisma, regras de venda e segurança
packages/validators/ schemas Zod e seus testes
docs/                mercado-pago.md, seguranca.md, incidentes.md
```

## Rodar no seu computador (Windows / PowerShell)

### 1. Instale uma vez

- **Node.js 22 LTS**: https://nodejs.org
- **pnpm** (o projeto não roda com `npm`): `npm install -g pnpm@10.34.7`. Se o PowerShell bloquear scripts, rode uma vez `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- **PostgreSQL 16 ou 17 com pgAdmin 4**: o instalador do PostgreSQL para Windows (https://www.postgresql.org/download/windows/) já traz o pgAdmin. Anote a senha do usuário `postgres` que ele pede.
- **Git**: https://git-scm.com

### 2. Banco de dados (pgAdmin)

1. Abra o pgAdmin, conecte em **Servers › PostgreSQL** com a senha do `postgres`.
2. Clique com o botão direito em **Databases › Create › Database…**, nome `plataforma`, e salve.
3. No `.env`, a conexão fica assim (troque `SUA_SENHA`):

```text
DATABASE_URL=postgresql://postgres:SUA_SENHA@localhost:5432/plataforma
DIRECT_URL=
```

Se a senha tiver caracteres especiais, troque-os pelo código na URL: `@` vira `%40`, `#` vira `%23`, `/` vira `%2F`.

### 3. Configure e suba

```powershell
cd plataforma_V1
pnpm install
Copy-Item .env.example .env
code .env    # preencha DATABASE_URL, BETTER_AUTH_SECRET e SECURITY_HASH_SECRET
```

`BETTER_AUTH_SECRET` e `SECURITY_HASH_SECRET` são dois segredos **diferentes**. Gere cada um com:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

O resto do `.env` é opcional no seu computador:

| Variável | Para quê | Sem ela |
| --- | --- | --- |
| `RESEND_API_KEY`, `EMAIL_FROM` | Enviar e-mails de verdade | O e-mail aparece no terminal do `pnpm dev` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Botão "Entrar com Google" | O botão não aparece |
| `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_WEBHOOK_SECRET` | Pagamento pelo Mercado Pago (ver [docs/mercado-pago.md](./docs/mercado-pago.md)) | Pedidos ficam pendentes e o admin confirma à mão |
| `ARQUIVOS_DIR` | Pasta dos PDFs | Usa `apps/web/.arquivos` |

O `.env` nunca vai para o Git (está no `.gitignore`).

Depois crie as tabelas e suba o app:

```powershell
pnpm atualizar
pnpm dev
```

Abra http://localhost:3000. Sem `RESEND_API_KEY`, o e-mail de confirmação aparece **no terminal** do `pnpm dev`, com o link para clicar.

No pgAdmin, as tabelas ficam em **plataforma › Schemas › public › Tables** (`usuarios`, `questoes`, `alternativas`…). Botão direito na tabela › **View/Edit Data** para ver as linhas.

## Comandos

| Comando | O que faz |
| --- | --- |
| `pnpm dev` | Confere se o banco está atualizado e sobe o app em modo desenvolvimento |
| `pnpm lint` | Biome: lint e formatação (use `pnpm format` para corrigir) |
| `pnpm typecheck` | TypeScript em todos os pacotes |
| `pnpm test` | Testes unitários e regras do banco (Vitest; as do banco precisam de `DATABASE_URL`) |
| `pnpm e2e` | Testes no navegador (Playwright). Na primeira vez: `pnpm --filter web exec playwright install chromium` |
| `pnpm build` | Build de produção |
| `pnpm db:migrate` | Cria uma migração nova a partir do schema (desenvolvimento) |
| `pnpm db:deploy` | Aplica as migrações pendentes |
| `pnpm db:studio` | Abre o Prisma Studio para ver os dados |
| `pnpm atualizar` | Depois de baixar uma versão nova: instala pacotes, aplica as migrações e gera o cliente do banco |
| `pnpm db:importar arquivo.json` | Importa questões de um JSON (só mostra o que faria; `--gravar` para gravar, `--publicar` para publicar as completas) |
| `pnpm db:seed` | Cadastra 20 questões de teste e um concurso de exemplo com um simulado publicado. Precisa de um admin. Pode rodar de novo sem duplicar |

## Atualizar para uma versão nova

Recebeu arquivos novos (zip) ou fez `git pull`? Com o `pnpm dev` fechado:

```powershell
pnpm atualizar     # instala pacotes, aplica as migrações novas e gera o cliente do banco
pnpm dev
```

Se aparecer erro de migração, não edite a migração: copie a mensagem e peça ajuda.

## Montar um curso

1. **Administração › Cursos › Criar curso**: só o nome. Você cai direto no editor do curso.
2. **Módulos e aulas**: crie um módulo (ex.: "Módulo 1 — Introdução") e use **+ Adicionar aula** dentro dele. Cole o link do YouTube e escolha a matéria. Sem vídeo, a aula fica **incompleta** e o aluno não vê; dá para colar depois.
3. Arraste pelos pontinhos ⠿ para mudar a ordem (no celular, use **Subir/Descer** no menu ⋯). Clique num título para renomear.
4. **Materiais complementares**: PDF do curso inteiro ou de um módulo. O PDF de uma aula fica na própria aula.
5. **Informações**: preço (em branco = fora do catálogo; 0 = grátis), meses de acesso, descrição.
6. **Revisão e publicação**: veja o que falta, use **Ver como aluno** e clique em **Publicar curso**.

## Pagamentos (Mercado Pago)

O passo a passo completo está em [docs/mercado-pago.md](./docs/mercado-pago.md). Em resumo: cadastre a aplicação uma vez no painel de desenvolvedor do Mercado Pago, coloque `MP_CLIENT_ID`, `MP_CLIENT_SECRET` e `MP_WEBHOOK_SECRET` no servidor e, em **Administração › Financeiro › Mercado Pago**, clique em **Conectar Mercado Pago**. O acesso ao curso só é liberado quando o Mercado Pago confirma o pagamento (estorno tira o acesso).

## Importar questões em JSON

Em **Administração › Importar**: escolha o arquivo, clique em **Verificar arquivo** (mostra quantas são novas, quais já existem e quais têm erro, sem gravar nada) e depois em **Importar**. O formato e um exemplo estão na própria tela (`apps/web/public/modelos/questoes-modelo.json`), junto com as instruções prontas para pedir a uma IA que converta um PDF de prova. Reenviar o mesmo arquivo não duplica.

Por padrão as questões importadas entram como rascunho e aparecem em **Administração › Pendentes**: cada uma é mostrada como o aluno vai ver, com o que impede a publicação (falta de comentário, de assunto...) e avisos de formatação (letra repetida na alternativa, acento quebrado do PDF...). Confere e clica em **Publicar e ir para a próxima**.

## Professores

Em **Administração › Professores**, informe nome e e-mail e clique em **Enviar convite**. O professor recebe um link (vale 7 dias), cria a senha e entra na **Área do professor**: cursos, aulas, simulados, questões e matérias. Financeiro, Segurança e Professores continuam só do admin. Tudo o que ele criar aparece para o aluno como "Por Nome", com a foto (o admin põe a foto na lista da equipe, ou o próprio professor em Minha conta). **Revogar acesso** devolve a conta a aluno e encerra as sessões na hora; **Reativar** devolve o acesso.

## Tornar alguém administrador

O painel admin fica em `/admin` e aparece no menu só para admins. Quem não é admin recebe 404. O papel nunca vem do formulário de cadastro. Para promover uma conta, abra o **Query Tool** do pgAdmin no banco `plataforma` (ou o console do Postgres no Railway, em produção) e rode:

```sql
UPDATE usuarios SET papel = 'ADMIN' WHERE email = 'seu-email@exemplo.com';
```

## Deploy (Railway: site + banco)

Site e banco ficam no mesmo projeto do Railway. Ainda não feito; quando for a hora:

1. **Projeto:** no Railway, **New Project › Deploy from GitHub repo** e escolha `plataforma_V1`.
2. **Banco:** no mesmo projeto, **+ New › Database › PostgreSQL**.
3. **Configurações do serviço do site** (Settings):
   - **Build Command:** `pnpm turbo run build --filter=web`
   - **Pre-Deploy Command:** `pnpm db:deploy` (aplica as migrações antes de cada versão nova subir)
   - **Start Command:** `pnpm --filter web start`
   - **Networking › Generate Domain** para ter o endereço `https://…up.railway.app`
4. **Variáveis do site** (Variables):
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (referência ao banco do mesmo projeto)
   - `BETTER_AUTH_SECRET` e `SECURITY_HASH_SECRET`: novos, diferentes entre si e dos locais
   - `BETTER_AUTH_URL`: o endereço gerado no passo 3 (com `https://`)
   - `RESEND_API_KEY` e `EMAIL_FROM`
   - `DB_POOL_MAX` (opcional, padrão 10): conexões com o banco por servidor
   - `ARQUIVOS_DIR=/data/arquivos`: pasta dos PDFs das aulas (passo 5)
   - Opcionais: `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` e as do Mercado Pago (`MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_WEBHOOK_SECRET`). Se faltar alguma obrigatória, o site não sobe e o log mostra o nome do que falta (nunca o valor).
5. **PDFs das aulas:** no serviço do site, **+ New › Volume** montado em `/data`. Sem volume, os PDFs somem a cada deploy (e o site recusa subir PDF sem `ARQUIVOS_DIR` em produção).
6. **Crescer:** sessão, limites e respostas ficam no banco, mas os PDFs ficam no volume, e **volume no Railway só funciona com 1 réplica**. Para várias réplicas, os PDFs precisam ir para um storage de objetos (Cloudflare R2 ou S3): é trocar só `apps/web/src/lib/arquivos.ts`. Regra das réplicas: réplicas × `DB_POOL_MAX` abaixo do limite de conexões do Postgres (~100 no plano padrão).
7. **Resend:** sem domínio próprio verificado, o Resend só entrega para o e-mail da sua conta Resend. Dá para testar a produção com o seu e-mail; para alunos reais, verifique um domínio.
8. **pgAdmin na produção:** no banco do Railway, aba **Connect**, use a URL **pública** para registrar um servidor novo no pgAdmin. Cuidado: ali é o banco dos alunos.

## Produção sem e-mail por enquanto (`EMAIL_ENABLED=false`)

Para subir antes de configurar o Resend: siga o deploy acima, mas em vez de `RESEND_API_KEY` e `EMAIL_FROM` use `EMAIL_ENABLED=false`. Nada é enviado (o código do Resend continua lá) e o log avisa a cada subida. As telas dizem a verdade antes e depois: o cadastro cria a conta e avisa que o link não foi enviado; entrar com conta não confirmada explica que não há link para reenviar; "Esqueci minha senha", troca de e-mail e convite de professor ficam indisponíveis (e as ações recusam no servidor).

A confirmação de e-mail continua obrigatória. Para liberar alguém, no console do Postgres do Railway:

```sql
UPDATE usuarios SET "emailVerified" = true WHERE email = 'pessoa@exemplo.com';
UPDATE usuarios SET papel = 'ADMIN' WHERE email = 'seu-email@exemplo.com'; -- só para você
```

**Conferir o que subiu.** A primeira linha do log de cada subida diz o commit no ar e o que o servidor recebeu (só "definida"/"ausente", nunca valores):

```json
{"configuracao":"subida","commit":"44dbe4e","EMAIL_ENABLED":"false","DATABASE_URL":"definida","BETTER_AUTH_URL":"definida",...}
```

Se `commit` não for o último do GitHub, o Railway está rodando código antigo. Se `EMAIL_ENABLED` vier `ausente (vale true)`, a variável não chegou ao serviço do site (confira se foi criada no serviço certo e se as mudanças pendentes foram aplicadas com **Deploy**).

Ao configurar o Resend: `RESEND_API_KEY`, `EMAIL_FROM` e `EMAIL_ENABLED=true` (ou apague a variável). Com o envio ligado, faltar uma credencial impede o site de subir.

## Documentação

- [docs/mercado-pago.md](./docs/mercado-pago.md): configurar pagamentos.
- [docs/seguranca.md](./docs/seguranca.md): o que protege o quê (senhas, sessões, limites, logs).
- [docs/incidentes.md](./docs/incidentes.md): o que fazer se algo vazar ou der errado.

## Regras do projeto

Estão em [CLAUDE.md](./CLAUDE.md). As principais: segredo só em variável de ambiente, migração aplicada nunca é editada, toda tela tem os estados de carregando, vazio e erro, e nada de dado inventado na tela.
