# Resposta a incidentes

Guia curto para quando algo der errado. Em qualquer caso: **primeiro conter, depois investigar, por último comunicar e registrar**. Nunca cole valores de segredos em chat, issue, print ou log (nem para "mostrar o erro").

## Onde olhar

- **Administração › Segurança**: logins, falhas, bloqueios por excesso, trocas de senha/e-mail, sessões encerradas (90 dias). Eventos do mesmo IP têm o mesmo código `IP #xxxxxx` (o IP em si não é guardado).
- **Logs do Railway** (serviço do site): linhas JSON `{"evento": ...}` e `{"email": "enviado" | "falhou", "id": ...}`.
- **Banco (pgAdmin)**: tabelas `eventos_seguranca`, `sessoes`, `tokens_conta`, `limites_seguranca`.

## Procedimentos básicos

### Trocar (rotacionar) um segredo
1. Gere o valor novo: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
2. Railway › serviço do site › Variables: substitua o valor e faça o redeploy.
3. Confirme em Administração › Segurança que logins voltaram a acontecer.

Efeito de cada um:

| Variável | O que acontece ao trocar |
| --- | --- |
| `BETTER_AUTH_SECRET` | Todos os cookies de sessão deixam de valer: **todo mundo sai**. |
| `SECURITY_HASH_SECRET` | Os contadores de tentativas recomeçam e os códigos de IP/e-mail dos eventos antigos não batem mais com os novos. Ninguém sai. |
| `RESEND_API_KEY` | Gere a chave nova no painel do Resend, troque aqui e **apague a antiga lá**. |
| `DATABASE_URL` | Troque a senha do Postgres no Railway (ele atualiza a variável de referência) e faça o redeploy. |

### Derrubar sessões
- De uma pessoa: no pgAdmin, `DELETE FROM sessoes WHERE "userId" = '<id>';`
- De todo mundo: trocar o `BETTER_AUTH_SECRET` **ou** `DELETE FROM sessoes;`

### Bloquear uma conta
Enquanto não existir tela para isso: troque a senha da conta pelo fluxo "Esqueci minha senha" (se o e-mail for seu) ou derrube as sessões e, no pgAdmin, troque o `password` da linha em `contas` (`providerId = 'credential'`) por um valor inválido, como `bloqueada`. Isso impede o login com senha até uma redefinição.

### Restaurar backup
Railway › Postgres › Backups: restaure para um **banco novo**, confira os dados e só então aponte o site para ele. Depois rode `pnpm db:deploy` para garantir as migrações.

## Casos

**API key vazada (Resend).** Revogue no painel do Resend na hora, gere outra, troque no Railway. Veja no Resend se houve envios que não foram do site.

**Senha de admin comprometida.** Redefina a senha pelo link do e-mail (derruba todas as sessões). Em Segurança, filtre "Mudanças na conta" e "Falhas e bloqueios" para ver o que foi feito. Revise cursos, preços e pedidos alterados no período.

**Banco comprometido.** Troque a senha do Postgres e o `BETTER_AUTH_SECRET` (as senhas estão em hash scrypt e os tokens de sessão e de links em SHA-256: um backup vazado não dá acesso direto às contas). Avise os alunos para trocarem a senha se ela for reaproveitada em outros sites. Avalie comunicação à ANPD (LGPD).

**Segredo do Google (OAuth) comprometido.** Google Cloud Console › Credenciais: crie um segredo novo, troque `GOOGLE_CLIENT_SECRET` no Railway, apague o antigo.

**Segredo do Mercado Pago comprometido.**
- `MP_CLIENT_SECRET`: gere outro na aplicação do Mercado Pago, troque no Railway e conecte a conta de novo em Financeiro › Mercado Pago.
- `MP_WEBHOOK_SECRET`: redefina a assinatura secreta em Webhooks, troque no Railway e confira os pedidos confirmados no período contra o painel do Mercado Pago (cada pedido pago mostra o número do pagamento).
- Conta que recebe trocada sem você saber: Segurança mostra "Conectou a conta do Mercado Pago" com quem fez; desconecte, troque a senha do admin e conecte a conta certa.

**Sessão roubada.** A própria pessoa pode encerrar em Minha conta › Sessões abertas e trocar a senha (isso derruba todas). Se ela não consegue entrar: derrube as sessões pelo banco e peça para usar "Esqueci minha senha".

**Envio de spam (cadastros ou e-mails em massa).** Confira os bloqueios em Segurança. Se o limite não estiver segurando, a causa mais comum é o IP não identificado: veja "Seu IP, como o servidor vê" e ajuste `IP_CABECALHO`/`IP_PROXIES_CONFIAVEIS`. Em último caso, desligue o envio trocando a `RESEND_API_KEY` por uma inválida (o site recusa cadastros novos até voltar).

**Comportamento suspeito** (muitos logins recusados no mesmo código de IP, muitas contas novas): anote o período, os códigos e os tipos de evento. Nada é apagado antes de 90 dias.

## Depois de qualquer incidente

Registre em `docs/incidentes/AAAA-MM-DD-titulo.md`: o que aconteceu, quando foi percebido, o que foi feito (com horários), quem foi avisado e o que muda para não repetir.
