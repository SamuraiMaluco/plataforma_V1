# Segurança: o que foi feito e o que falta

Relatório da auditoria e do endurecimento de novembro de 2026. Nenhum sistema é "100% seguro": aqui está o que foi protegido, os riscos que diminuíram e o que ainda depende de configuração ou de trabalho futuro.

## Segurança implementada

- ✅ **Limite de tentativas no servidor** (`lib/seguranca.ts`):
  - login: 30 por IP e 8 por IP + e-mail em 15 min;
  - cadastro: 12 por IP e 4 por IP + e-mail por hora;
  - redefinição de senha: 10 por IP e 4 por IP + e-mail por hora;
  - login com Google: 30 por IP em 15 min;
  - vínculo com o Google: 15 por IP e 5 por conta em 15 min;
  - reenvio da confirmação, link de nova senha, troca de senha e troca de e-mail também têm limite.
  - Nunca bloqueia para sempre e responde com uma mensagem neutra (`Retry-After`). Se o IP não for confiável, o limite por IP fica de fora, para não virar um contador único que trave todo mundo.
- ✅ **Privacidade do limite**: as chaves são HMAC-SHA256 com `SECURITY_HASH_SECRET`; o banco não guarda IP nem e-mail. A chave é obrigatória em produção.
- ✅ **IP do cliente**: vem do último valor do `x-forwarded-for` (o que o proxy acrescenta), configurável em `IP_CABECALHO` e `IP_PROXIES_CONFIAVEIS`. IPv6 é contado por /64.
- ✅ **Log de segurança** (`eventos_seguranca`):
  - eventos: login com sucesso e com falha, bloqueio por excesso, cadastro, os três da redefinição de senha, os quatro do Google, troca de senha, troca de e-mail e sessão encerrada;
  - nunca grava senha, token nem cookie; IP e e-mail vão como HMAC;
  - retenção de 90 dias, e uma falha ao gravar o log nunca derruba o login;
  - aparece em **Administração › Segurança**.
- ✅ **Sessões**:
  - token próprio de 32 bytes, e o banco guarda só o SHA-256 dele (`lib/adapter-seguro.ts`);
  - cookie `__Host-sessao` em produção, com HttpOnly, Secure, SameSite=Lax, Path=/ e Priority=High, sem dado pessoal;
  - **sessão normal**: o cookie some ao fechar o navegador e a sessão vale até 7 dias no servidor;
  - **manter conectado**: até 30 dias sem uso, gravando a atividade no máximo a cada 6 h, com teto de 90 dias desde o login;
  - a sessão não guarda IP, e o User-Agent fica resumido ("Chrome · Windows").
- ✅ **Minha conta › Sessões abertas**: mostra navegador, sistema, data de entrada, último uso e qual é a sessão atual. Dá para encerrar uma, as outras ou todas; o servidor confere o dono pelo `where` (`id` + `userId`).
- ✅ **Senhas**: scrypt (a do Better Auth, mantida), de 8 a 128 caracteres. A troca pede a senha atual, a nova e a confirmação, recusa a mesma senha, derruba **todas** as sessões e pede login de novo.
- ✅ **Redefinição de senha**:
  - resposta sempre neutra, e o e-mail sai depois da resposta (`after`);
  - token de 32 bytes em base64url, guardado só em SHA-256;
  - vale 30 minutos e funciona uma vez; pedir um link novo invalida o anterior;
  - marcar como usado, gravar a senha e derrubar as sessões acontecem numa transação só;
  - avisa o dono da conta por e-mail.
- ✅ **Troca de e-mail**: exige a senha atual. Só vale depois do clique no link enviado ao endereço novo, que é conferido de novo nessa hora. Derruba todas as sessões e avisa o endereço antigo.
- ✅ **Google**:
  - ID token conferido no servidor: assinatura, emissor, audiência (o nosso Client ID), idade do token e `email_verified`;
  - a conta é identificada pelo `sub`, e nenhum token do Google é guardado;
  - **conta existente com o mesmo e-mail não é vinculada sozinha**: o vínculo é feito em Minha conta, depois de digitar a senha (prova assinada de 5 minutos, presa à sessão);
  - não deixa desconectar o último jeito de entrar;
  - uma conta Google só pode estar ligada a uma conta daqui (índice único).
- ✅ **Rotas do Better Auth substituídas ou sem uso ficam desligadas**: troca de senha e de e-mail, redefinição, listar e revogar sessões, apagar conta, desvincular, tokens de acesso.
- ✅ **Termos, Privacidade e Cookies**: `/termos`, `/privacidade` e `/cookies`, com lacunas marcadas onde faltam os dados da empresa. O aceite é versionado (`termosVersaoAceita`, `termosAceitosEm`) e conferido no servidor. Não há banner de cookies, porque só existe cookie necessário.
- ✅ **Configuração**: em produção o servidor não sobe sem as variáveis críticas (`src/instrumentation.ts`, que lista só os nomes que faltam).
- ✅ **E-mail**: usa `Idempotency-Key`, e o log guarda só o id do envio e o status (sem destinatário nem link).
- ✅ **Autorização e IDOR**: toda ação confere sessão ou papel no servidor. Recurso de outra pessoa responde 404 ou "não encontrado". Há teste de ponta a ponta que troca o id da sessão no pedido.
- ✅ **Entradas**: ids validados como UUID ou texto simples (um objeto nunca vira operador do Prisma), Zod em todas as ações, limites de tamanho e listas por aluno limitadas.
- ✅ **Cabeçalhos** (já existiam): CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy e HSTS em produção.
- ✅ **Resposta a incidentes**: `docs/incidentes.md`.

## Pendências

- ⚠️ **IP no Railway**: confirmar depois do primeiro deploy em Administração › Segurança ("Seu IP, como o servidor vê"). Se aparecer um IP interno, ajuste `IP_CABECALHO`/`IP_PROXIES_CONFIAVEIS`.
- ⚠️ **Dados da empresa** nos Termos e na Privacidade (razão social, CNPJ, endereço, encarregado, política de reembolso, foro, prazo fiscal).
- ✅ **Webhook do Mercado Pago** (nov/2026): assinatura `x-signature` conferida, notificação registrada só com identificadores (`eventos_pagamento`, sem o corpo), pagamento sempre consultado na API antes de liberar, valor exato exigido, estorno tira o acesso. Ver `docs/mercado-pago.md`.
- ⚠️ **Desativar conta** ainda não existe como função. O procedimento manual está em `docs/incidentes.md`.

## Variáveis de produção necessárias

Nunca mostre os valores reais.

| Variável | Finalidade |
| --- | --- |
| `DATABASE_URL` | Banco Postgres |
| `BETTER_AUTH_SECRET` | Assina os cookies de sessão (32+ caracteres) |
| `BETTER_AUTH_URL` | Endereço do site, com `https://` |
| `SECURITY_HASH_SECRET` | HMAC das chaves de segurança (32+ caracteres, **diferente** do anterior) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Envio de e-mails |
| `ARQUIVOS_DIR` | PDFs (Volume do Railway) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Login com Google (opcional; as duas juntas) |
| `MP_CLIENT_ID`, `MP_CLIENT_SECRET` | Aplicação do Mercado Pago (botão "Conectar"; as duas juntas) |
| `MP_WEBHOOK_SECRET` | Chave secreta dos avisos do Mercado Pago (obrigatória com pagamento on-line) |
| `IP_CABECALHO`, `IP_PROXIES_CONFIAVEIS` | Só se o IP não for identificado com o padrão |

## Migrações criadas

| Migração | Finalidade |
| --- | --- |
| `20261108000000_limites_seguranca` | Contador de tentativas com chaves em HMAC; apaga a tabela antiga (`limites_requisicao`), que guardava IP cru |
| `20261108010000_eventos_seguranca` | Log de eventos de segurança |
| `20261108020000_tokens_em_hash` | Links de conta em hash (`tokens_conta`); **apaga as sessões e verificações antigas** (todo mundo entra de novo uma vez) |
| `20261108030000_aceite_termos` | Versão e data do aceite dos Termos |
| `20261108040000_login_google` | E-mail no vínculo, último login, apagar tokens OAuth, vínculo único por conta do provedor |
| `20261223000000_personalizacao_site` | Versões do site, prévias, mídias, perfis de professor, depoimentos; eventos `SITE_PUBLICADO`, `SITE_RESTAURADO`, `MIDIA_APAGADA` |

## Rotas protegidas

| Rota | Mecanismo |
| --- | --- |
| `/api/auth/sign-in/email`, `/sign-up/email` | Limite por IP e por IP + e-mail, log, aceite dos Termos no servidor |
| `/api/auth/sign-in/social`, `/callback/google` | Limite por IP, ID token conferido, sem vínculo automático, log |
| `/api/auth/link-social` | Sessão + prova assinada de senha recente, limite, uso único |
| `/api/auth/send-verification-email`, `/verify-email` | Limite |
| Rotas do Better Auth desligadas (`disabledPaths`) | 404 |
| Ações de conta (senha, e-mail, sessões, Google) | Sessão, limite por conta, senha atual quando sensível, dono conferido |
| `/esqueci-senha`, `/redefinir-senha`, `/confirmar-email` | Limite, resposta neutra, token em hash de uso único, confirmação por POST |
| `/admin/**` | Proxy (sessão + papel, 404 de verdade) e `exigirAdmin` na página e nas ações |
| Downloads de PDF | Matrícula vigente conferida |
| Upload de PDF | Admin, `Origin`, 30 MB, assinatura `%PDF-` |
| `/admin/site/**` (Personalização do Site) | Só ADMIN (professor recebe 404 no proxy), `exigirAdmin` na página, `exigirAdminNaAcao` nas ações; validação estrita no servidor (sem HTML/CSS/JS livre, links e vídeos em lista de permissões) |
| `/admin/site/previa` | Admin + prévia do próprio autor, vence em 2 h; única rota emoldurável (`frame-ancestors 'self'`) |
| `/api/site/midias` (envio de mídias) | Sessão + papel ADMIN, `Origin`, imagem ≤ 10 MB (JPG/PNG/WebP pelos bytes, SVG recusado, reprocessada sem metadados), vídeo ≤ 80 MB em fluxo (MP4/WebM pelos bytes) |
| `/midia/<chave>` | Público; só chaves cadastradas em `midias` (arquivos de aula nunca), `nosniff`, `CSP default-src 'none'` |

## Testes executados

- Unidade e banco (`pnpm test`):
  - IP do cliente (x-forwarded-for, proxies, cabeçalho único, IPv6 /64);
  - HMAC e segredo obrigatório em produção;
  - tokens de 32 bytes;
  - contador de tentativas (janela, recomeço, concorrência);
  - prova de vínculo;
  - resumo do navegador;
  - links de conta: hash, link novo invalida o anterior, uso único, vencido, tipo errado, dois cliques ao mesmo tempo, conta só com Google ganha senha;
  - troca de senha derruba sessões e links;
  - troca de e-mail e endereço já em uso.
  - Resultado: **84 passando**.
- Ponta a ponta (`pnpm e2e`):
  - token em hash no banco; cookie HttpOnly, Lax, Priority=High, de sessão ou persistente;
  - sessões em Minha conta, inclusive **tentativa de IDOR** (trocar o id pelo de outra pessoa);
  - troca de senha (senha atual errada, mesma senha, derruba tudo);
  - redefinição (resposta neutra, link novo mata o anterior, reuso recusado);
  - troca de e-mail;
  - Termos (cadastro sem aceite recusado direto na API, versão nova pede aceite);
  - Google (vínculo sem prova recusado, último método protegido, conta existente explicada);
  - admin com 404 para aluno e visitante.
  - Resultado: **49 passando** (15 pulados de propósito no celular; um teste do admin falhou por demora na primeira compilação e passou ao repetir).
- Manuais, com o limite ligado (`LIMITE_TENTATIVAS=ligado`):
  - 8 senhas erradas, e a 9ª tentativa recebe 429 com `Retry-After`;
  - outro e-mail no mesmo IP continua liberado;
  - eventos gravados sem IP nem e-mail;
  - produção sem `SECURITY_HASH_SECRET` não sobe;
  - com credenciais de teste do Google, o início do login vai para `accounts.google.com` com o Client ID certo e o estado é guardado em hash.

## Riscos residuais

- **O fluxo completo com o Google** (do clique até a volta) só pode ser testado com credenciais de verdade. O código confere o ID token, mas vale testar uma vez em produção: conta nova, conta já vinculada, e-mail que já tem conta e vínculo em Minha conta.
- **Confirmação de e-mail do cadastro**: o Better Auth usa um link assinado (JWT) de 1 hora que não é de uso único. Clicar de novo só confirma de novo. O login automático depois da confirmação abre uma sessão "manter conectado".
- **Tempo de resposta do "esqueci a senha"**: o e-mail sai depois da resposta, mas quem tem conta ainda faz duas gravações no banco a mais. É uma diferença pequena, que o limite de tentativas torna inútil para descobrir contas.
- **CSP com `'unsafe-inline'` em scripts**: é uma exigência do Next sem nonce, e trocar por nonce desligaria o cache das páginas. Não existe HTML de usuário renderizado (as anotações são limpas no servidor), o que reduz o risco.
- **Logs de erro** mostram o objeto de erro do Prisma: sem segredos, mas verboso. Vale padronizar num próximo ciclo.
- **Dependências** (`pnpm audit`): 7 avisos em pacotes que o site não usa em produção:
  - `mysql2`, que vem com o Better Auth (o site usa Postgres);
  - `deepmerge-ts` e `fast-uri`, do Prisma CLI.
  - Quando houver versões novas do Better Auth e do Prisma, atualizar e rodar `pnpm audit` de novo.
- **PDFs em disco**: exigem uma réplica só no Railway (já documentado).
- **Próxima versão**: desativar conta pela tela, aviso de login em aparelho novo, e 2FA opcional para o admin.


## Ciclo 5 (dez/2026): auditoria do prompt mestre

Revisão item a item do §33–§36, no ramo `redesign/identidade-estudantil`. Achados com número estão em
`docs/auditoria.md`.

### Checagens feitas

| Área | Resultado |
|---|---|
| Autenticação, sessões, cookies, recuperação de senha, troca de e-mail | sem mudança: o que está acima continua valendo (testes e2e de `seguranca.spec.ts` e `conta.spec.ts` passando) |
| Autorização no servidor | toda página de admin chama `exigirAdmin`/`exigirEquipe`; toda ação, `exigirAdminNaAcao`/`exigirEquipeNaAcao`; o `proxy.ts` só adianta o 404 |
| Server Actions expostas | 25 arquivos; todo export confere sessão/papel ou é fluxo público por token com limite. **Achado A-22:** `lerConvite` era exportada de um arquivo de ações (endereço público sem limite) e saiu para `lib/convite.ts` |
| IDOR | downloads de material e PDF de aula filtram pela matrícula (`acessoDoAluno`); anotações, tentativas e pedidos sempre com `usuarioId` no `where`; foto pública só de quem é/foi professor |
| SQL injection | nenhum `queryRawUnsafe`/`executeRawUnsafe`; SQL só com template do Prisma (parâmetros) |
| XSS | nenhum `dangerouslySetInnerHTML`; anotações limpas no servidor (allowlist); CSP sem script de fora |
| CSRF | Server Actions com a checagem de origem do Next; rotas POST de upload conferem `Origin`; cookie `SameSite=Lax` |
| Uploads | PDF conferido pela assinatura `%PDF-`; imagens pela assinatura; limites de tamanho; nomes gerados pelo servidor |
| Cache de conteúdo pago | downloads com `Cache-Control: private, no-store` e `nosniff`; `"use cache"` só em dados públicos do catálogo (nenhum dado de aluno em cache compartilhado) |
| Manipulação de preço/pagamento | preço só do banco; pagamento só liberado por consulta à API, com conta, ambiente, valor e moeda conferidos (Ciclo 3) |
| Gabarito antes da resposta | continua só no servidor (testes e2e de questões e simulados) |
| Variáveis críticas | conferidas ao subir (`instrumentation.ts`), agora também `MP_AMBIENTE` |
| Segredos | `.env` fora do git (`git check-ignore`), Gitleaks na CI, tokens do Mercado Pago cifrados, nenhum `process.env` secreto em componente de cliente |

### Dependências (`pnpm audit --prod`, 21/12/2026)

20 avisos. Exposição real avaliada um a um:

| Pacote | Gravidade | Caminho | Exposição | Ação |
|---|---|---|---|---|
| `next` 16.4.1 | 7 moderados | direto | **real**: vários atingem Cache Components e `use cache`, que o site usa | atualizar para 16.4.5 (patch). Avaliado num ramo separado (`seguranca/next-16.4.5`): ver o relatório do ciclo. **Aguarda sua autorização** |
| `vite` | crítico | better-auth › vitest › vite | só servidor de desenvolvimento do Vite, que não roda em produção | acompanhar versão nova do Better Auth |
| `cross-spawn` | crítico/alto | prisma › @prisma/dev | linha de comando do Prisma no Windows (`prisma dev`), não roda no site | atualizar o Prisma quando sair a correção |
| `mysql2` | alto/moderado | better-auth | não usado (o banco é Postgres) | idem Better Auth |
| `deepmerge-ts`, `effect`, `fast-uri` | alto/moderado/baixo | Prisma CLI | só na linha de comando | idem Prisma |
| `semver` | moderado | next › sharp | só no build | vem com o Next |

### Autenticação em dois fatores (avaliação, §25 e §34)

Não implementada: o prompt pede avaliar **sem modificar o sistema atual unilateralmente**.

- **Quem precisa:** admin (mexe na conta que recebe o dinheiro e nas permissões). Aluno e professor: opcional.
- **Caminho proposto:** plugin `twoFactor` do Better Auth (TOTP: Google Authenticator, Authy) + códigos de
  recuperação, obrigatório para `ADMIN`. As telas próprias de login/sessão (adapter seguro, cookie
  `__Host-`) precisam ser adaptadas ao fluxo de dois passos; estimativa: um ciclo curto com testes e2e.
- **Enquanto isso:** conectar/desconectar o Mercado Pago, trocar senha e trocar e-mail já pedem a senha de
  novo (reautenticação), e há o log de segurança.
- **Decisão sua:** obrigatório para admin no lançamento, ou depois?

### Vídeos das aulas (limite técnico, §35)

As aulas são vídeos do YouTube (`youtube-nocookie`). O site só mostra a aula a quem tem o curso, mas o
vídeo em si é público para quem tiver o link ou o id (o YouTube não permite exigir login nosso). **Não há
como prometer proteção contra cópia, gravação de tela ou redistribuição.** O que reduz o risco: vídeo
"não listado" no YouTube; e, se um dia for necessário, hospedagem com URL assinada e expiração (Bunny Stream,
Cloudflare Stream, Vimeo com domínio restrito), que é custo e decisão comercial sua.
