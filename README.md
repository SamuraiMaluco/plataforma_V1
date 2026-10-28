# plataforma_V1

Plataforma de estudos para concursos: banco de questões, gabarito comentado e desempenho por assunto.

**Fases prontas:** 0 (cadastro, confirmação de e-mail, login, recuperação de senha, painel protegido) 1 (painel admin: concursos e simulados montados com questões do banco, banco de questões reaproveitável com editor e pré-visualização, disciplinas e assuntos, "onde caiu" em texto livre na questão), 2a (aluno resolve questões com filtros, correção no servidor, gabarito comentado e histórico), 2b (aluno faz simulados com tempo, resultado por disciplina e correção comentada) e 3 (área do aluno: Praticar, Anotações rápidas por matéria, Desempenho e Minha conta), além das **Aulas** (vídeo do YouTube não listado com janela flutuante, anotações ao lado, PDF, aula assistida) e da **venda por curso** (catálogo público com preço, curso escolhido no cadastro, pedidos confirmados pelo admin até o PagBank entrar, materiais em PDF e o aluno vendo só o que comprou). As próximas estão na [Planta da V1](https://claude.ai/code/artifact/e5478d6d-81f7-41e6-a4d6-4faa330d3ada).

## Stack

| Camada | Ferramenta |
| --- | --- |
| Web | Next.js 16 (App Router, Cache Components) + React 19 |
| Visual | Tailwind CSS 4, fontes Schibsted Grotesk e Source Serif 4 |
| Banco | PostgreSQL (local com pgAdmin; produção no Railway) + Prisma 7 com adapter `pg` |
| Login | Better Auth (e-mail e senha, verificação, recuperação) |
| E-mail | Resend |
| Validação | Zod (mesmos schemas no navegador e nos testes) |
| Testes | Vitest + Playwright |
| Qualidade | Biome, TypeScript estrito, GitHub Actions, Gitleaks |
| Monorepo | pnpm workspaces + Turborepo |

```text
apps/web/            Next.js: telas, rotas de auth, proxy
packages/db/         schema.prisma, migrações, cliente Prisma
packages/validators/ schemas Zod e seus testes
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
code .env    # preencha DATABASE_URL e BETTER_AUTH_SECRET
```

Para gerar o `BETTER_AUTH_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Depois crie as tabelas e suba o app:

```powershell
pnpm db:deploy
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

## Importar questões em JSON

Em **Administração › Importar**: escolha o arquivo, clique em **Verificar arquivo** (mostra quantas são novas, quais já existem e quais têm erro, sem gravar nada) e depois em **Importar**. O formato e um exemplo estão na própria tela (`apps/web/public/modelos/questoes-modelo.json`), junto com as instruções prontas para pedir a uma IA que converta um PDF de prova. Reenviar o mesmo arquivo não duplica.

Por padrão as questões importadas entram como rascunho e aparecem em **Administração › Pendentes**: cada uma é mostrada como o aluno vai ver, com o que impede a publicação (falta de comentário, de assunto...) e avisos de formatação (letra repetida na alternativa, acento quebrado do PDF...). Confere e clica em **Publicar e ir para a próxima**.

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
   - `BETTER_AUTH_SECRET`: um novo, diferente do local
   - `BETTER_AUTH_URL`: o endereço gerado no passo 3
   - `RESEND_API_KEY` e `EMAIL_FROM`
   - `DB_POOL_MAX` (opcional, padrão 10): conexões com o banco por servidor
   - `ARQUIVOS_DIR=/data/arquivos`: pasta dos PDFs das aulas (passo 5)
5. **PDFs das aulas:** no serviço do site, **+ New › Volume** montado em `/data`. Sem volume, os PDFs somem a cada deploy (e o site recusa subir PDF sem `ARQUIVOS_DIR` em produção).
6. **Crescer:** sessão, limites e respostas ficam no banco, mas os PDFs ficam no volume, e **volume no Railway só funciona com 1 réplica**. Para várias réplicas, os PDFs precisam ir para um storage de objetos (Cloudflare R2 ou S3): é trocar só `apps/web/src/lib/arquivos.ts`. Regra das réplicas: réplicas × `DB_POOL_MAX` abaixo do limite de conexões do Postgres (~100 no plano padrão).
7. **Resend:** sem domínio próprio verificado, o Resend só entrega para o e-mail da sua conta Resend. Dá para testar a produção com o seu e-mail; para alunos reais, verifique um domínio.
8. **pgAdmin na produção:** no banco do Railway, aba **Connect**, use a URL **pública** para registrar um servidor novo no pgAdmin. Cuidado: ali é o banco dos alunos.

## Regras do projeto

Estão em [CLAUDE.md](./CLAUDE.md). As principais: segredo só em variável de ambiente, migração aplicada nunca é editada, toda tela tem os estados de carregando, vazio e erro, e nada de dado inventado na tela.
