# Deploy e operação (Railway)

Como o site sobe, o que precisa estar configurado, como voltar atrás e como não perder dados.
**Nada aqui é executado sozinho:** publicar, migrar o banco de produção e restaurar backup são passos
manuais, feitos por você (o prompt mestre proíbe deploy e migração em produção sem autorização).

## 1. Serviços

| Serviço | Para quê | Observação |
|---|---|---|
| **site** (produção) | o site de vendas | `MP_AMBIENTE=producao` (ou vazio) |
| **Postgres** (produção) | banco | backups diários do Railway + `pg_dump` semanal guardado fora (seção 6) |
| **Volume** do site | PDFs e fotos (`ARQUIVOS_DIR`) | **uma réplica só** (seção 5) |
| **Cron** | conferência de pagamentos de hora em hora | `POST /api/tarefas/reconciliar` |
| **site-homolog** + Postgres próprio (recomendado) | homologação do Mercado Pago e testes de aceite | `MP_AMBIENTE=teste`, credenciais de teste, **nunca** o banco de produção |

## 2. Build e start

- Build: `pnpm install --frozen-lockfile && pnpm db:generate && pnpm build`
- Start: `pnpm start` (raiz do repositório)
- **Antes** de cada deploy que traz migração nova: `pnpm db:deploy` contra o banco daquele ambiente
  (pre-deploy command do Railway, ou à mão). Migração nova primeiro em homologação.
- Healthcheck do deploy: caminho **`/api/saude`** (200 = banco e pasta de arquivos respondendo; 503 = algo fora).
  Em Railway › serviço › Settings › Healthcheck Path.
- Ao subir, o servidor confere as variáveis críticas e **não sobe** se faltar alguma (`instrumentation.ts`):
  a lista do que falta aparece no log (só os nomes, nunca valores).

## 3. Variáveis

Lista completa e explicada em `.env.example`. Obrigatórias em produção:

| Variável | Observação |
|---|---|
| `DATABASE_URL` | referência ao Postgres do Railway |
| `BETTER_AUTH_SECRET`, `SECURITY_HASH_SECRET` | 32+ caracteres, diferentes entre si |
| `BETTER_AUTH_URL` | `https://` + domínio |
| `ARQUIVOS_DIR` | caminho do Volume montado |
| `RESEND_API_KEY`, `EMAIL_FROM` | ou `EMAIL_ENABLED=false` (as telas avisam) |
| `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_WEBHOOK_SECRET`, `TAREFAS_SEGREDO` | com pagamento on-line |
| `MP_AMBIENTE` | vazio ou `producao` no site; `teste` só em homologação |
| `DB_POOL_MAX` | conexões por réplica (padrão 10); réplicas × este valor < limite do Postgres |

Testes: `DATABASE_URL_TESTE` só no seu computador e na CI (nunca no Railway).

## 4. Domínio, HTTPS, e-mail, Google e Mercado Pago

1. Domínio no Railway (Settings › Domains) e o `BETTER_AUTH_URL` igual a ele, com `https://`. O `robots.txt` e o
   `sitemap.xml` usam esse endereço e ficam fixos no build: trocou o domínio, faça um deploy novo.
2. Resend: domínio verificado (SPF/DKIM) e `EMAIL_FROM` nesse domínio.
3. Google (opcional): URI de redirecionamento `<BETTER_AUTH_URL>/api/auth/callback/google`.
4. Mercado Pago: `docs/mercado-pago.md` (aplicação, URL de retorno do OAuth, webhook com evento Pagamentos,
   conectar a conta pelo painel).
5. Cron: serviço Cron do Railway, a cada hora, `curl -fsS -X POST -H "Authorization: Bearer $TAREFAS_SEGREDO" https://<dominio>/api/tarefas/reconciliar`.
   A tela Financeiro › Mercado Pago avisa se a última rodada tem mais de 3 h.

## 5. Arquivos (PDFs e fotos)

- Ficam no Volume (`ARQUIVOS_DIR`). Sobrevivem a deploys; **não** são compartilhados entre réplicas: com
  mais de uma réplica do site, um PDF enviado numa não aparece na outra. Enquanto houver uma réplica, está
  certo. Se um dia precisar de mais de uma: trocar por armazenamento compatível com S3 (Cloudflare R2,
  por exemplo). Só `apps/web/src/lib/arquivos.ts` muda. Hoje não há justificativa para isso (§38).
- Consistência banco × pasta: `pnpm db:arquivos` (só lista) e `pnpm db:arquivos --mover` (órfãos vão para
  `_orfaos/`, nada é apagado). Use **caminho absoluto** em `ARQUIVOS_DIR` e os dados do mesmo ambiente.
  Saída com "faltando" = registro sem arquivo: restaurar do backup.

## 6. Backups, retenção e restauração

| O quê | Como | Frequência | Retenção sugerida |
|---|---|---|---|
| Banco | backups automáticos do Postgres no Railway | diário | o do plano do Railway |
| Banco (cópia fora do Railway) | `pg_dump -Fc "$DATABASE_URL" -f plataforma-AAAA-MM-DD.dump` | semanal e antes de toda migração | 8 semanas + 1 por mês por 12 meses |
| Arquivos | `tar czf arquivos-AAAA-MM-DD.tgz -C "$ARQUIVOS_DIR" .` | semanal | igual ao banco |

**Restauração (testar antes de confiar; §39):**

```bash
createdb plataforma_restauro                                   # banco novo, ISOLADO
pg_restore --no-owner -d plataforma_restauro plataforma-AAAA-MM-DD.dump
mkdir /tmp/arquivos && tar xzf arquivos-AAAA-MM-DD.tgz -C /tmp/arquivos
DATABASE_URL=postgresql://.../plataforma_restauro ARQUIVOS_DIR=/tmp/arquivos pnpm db:arquivos   # "faltando: 0"
```

**Teste feito em 21/12/2026 (ambiente local isolado, banco de desenvolvimento):** dump de 195 KB →
restauração num banco novo → 39 tabelas, 1.486 linhas, **0 diferenças** de contagem, checksum dos pedidos
igual, 23 migrações registradas; 44 arquivos restaurados idênticos (`diff -r`), conferência banco × pasta
com 0 faltando. **Falta repetir com um backup real de produção** num banco isolado (checklist de lançamento).

## 7. Rollback

1. **Código:** Railway › Deployments › redeploy do deploy anterior (o código antigo volta em segundos).
2. **Banco:** as migrações deste trabalho só acrescentam colunas e tabelas, mas a de pagamentos muda a chave
   de `conexoes_pagamento` (ver DA-04): **voltar o código para antes dela exige desfazer a migração** (SQL em
   `docs/decisoes-arquiteturais.md`). Por isso: backup antes, migração em homologação primeiro.
3. Pior caso: restaurar o backup tirado antes da migração (seção 6) e redeploy do código anterior.

## 8. Monitoramento e alertas

| O quê | Onde |
|---|---|
| Site no ar | monitor externo (UptimeRobot, Better Stack: plano gratuito) chamando `/api/saude` a cada 5 min, alerta por e-mail |
| Erros e falhas | logs do Railway (linhas JSON: `mercadopago`, `reconciliacao`, `email`, `evento`) e alerta de deploy com falha do Railway |
| Pagamentos | Financeiro › Pedidos › **Ocorrências** (persistentes) e o indicador "Divergentes e duplicados" |
| Agendador | Financeiro › Mercado Pago › "Última conferência automática" (vermelho com mais de 3 h) |
| Segurança | Administração › Segurança (logins, bloqueios, conexões do Mercado Pago) |

## 9. Rotação de segredos e incidentes

`docs/incidentes.md` (rotação de cada segredo e o efeito, derrubar sessões, vazamento de chave do Mercado
Pago, conta comprometida).
