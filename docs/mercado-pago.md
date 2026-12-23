# Mercado Pago: guia de configuração

Guia para ligar o pagamento dos cursos. Sem isto, o site continua funcionando no modo manual (você confirma os pedidos em Financeiro › Pedidos). Com isto, o aluno paga na página do Mercado Pago e o curso é liberado sozinho.

São duas partes:

1. **Uma vez só, no servidor:** cadastrar a "aplicação" do Mercado Pago e pôr 3 chaves nas variáveis do Railway. É o que faz existir o botão.
2. **No painel do site:** Administração › Financeiro › **Mercado Pago** › **Conectar Mercado Pago**. Você entra na sua conta do Mercado Pago, autoriza e volta. Para trocar a conta que recebe, é só conectar de novo.

> Os nomes dos menus do Mercado Pago mudam de vez em quando. Se algo não bater, procure pelo nome parecido no painel de desenvolvedores.

## Parte 1: a aplicação (uma vez)

### Conta do Mercado Pago

1. Crie (ou use) a conta do Mercado Pago que vai **receber** o dinheiro. Pode ser de pessoa física ou de CNPJ.
2. Complete a verificação de identidade que o app pedir. Sem isso, a conta não recebe pagamentos de verdade.

### Criar a aplicação

1. Entre em **mercadopago.com.br/developers** e abra **Suas integrações** › **Criar aplicação**:
   - nome: o nome da plataforma;
   - tipo de solução: **Pagamentos on-line**;
   - produto: **Checkout Pro**;
   - plataforma de e-commerce: **não** (integração própria).
2. Na aplicação, em **Editar** (detalhes da aplicação):
   - em **URLs de redirecionamento**, coloque exatamente o endereço que aparece no painel do site, em Administração › Financeiro › Mercado Pago › "Endereço de retorno da aplicação". É `https://SEU-DOMINIO/api/admin/mercadopago/retorno`;
   - se houver a opção de **PKCE**, ative (o site já usa).
3. Em **Credenciais de produção**, copie o **Client ID** (ou "App ID") e o **Client Secret**.

### Avisos de pagamento (webhook)

1. Na aplicação, abra **Webhooks › Configurar notificações**, modo **Produção**.
2. Cole o endereço que aparece no painel do site, em "Avisos de pagamento" (botão **Copiar**). É `https://SEU-DOMINIO/api/pagamentos/mercadopago`.
3. Marque o evento **Pagamentos** e salve.
4. Copie a **Assinatura secreta** que aparece.

### Variáveis no Railway

No serviço do site, em **Variables**:

| Variável | Valor |
| --- | --- |
| `MP_CLIENT_ID` | Client ID da aplicação |
| `MP_CLIENT_SECRET` | Client Secret da aplicação |
| `MP_WEBHOOK_SECRET` | Assinatura secreta dos webhooks |
| `TAREFAS_SEGREDO` | Segredo do agendador (gere um valor novo, 32+ caracteres; veja abaixo) |

Faça o redeploy. Em produção o site confere essas chaves ao subir: se faltar uma delas, ele para com a lista do que falta.

**Nunca** cole essas chaves em chat, print, commit ou arquivo que vá para o GitHub.

### Conferência de hora em hora (agendador)

Se a notificação do Mercado Pago se perder e o aluno não voltar à página do pedido, quem acha o pagamento é a **conferência automática**. Ela procura no Mercado Pago os pagamentos dos pedidos pendentes dos últimos 10 dias e confere de novo os pagos dos últimos 45 dias, para pegar estornos e contestações. Pode rodar quantas vezes for preciso: nada é liberado em dobro.

1. Gere o segredo: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` e coloque em `TAREFAS_SEGREDO` no serviço do site.
2. No projeto do Railway, crie um serviço novo do tipo **Cron**, com a agenda `0 * * * *` (de hora em hora), a mesma variável `TAREFAS_SEGREDO` (use uma referência à do site) e este comando:

   ```sh
   curl -fsS -X POST -H "Authorization: Bearer $TAREFAS_SEGREDO" https://SEU-SITE/api/tarefas/reconciliar
   ```

3. A resposta traz só contagens (`pendentesConferidos`, `liberados`, `estornados`, `falhas`). Uma `falha` é um pedido que não deu para conferir naquela hora (Mercado Pago fora do ar, rede): ele fica para a próxima rodada.

Sem o segredo, a rota responde "não encontrado". Em produção com pagamento on-line, o site não sobe sem `TAREFAS_SEGREDO`.

Também dá para conferir na hora: Financeiro › Pedidos › **Conferir com o Mercado Pago**.

## Parte 2: conectar a conta (no painel)

1. Entre como admin › **Financeiro** › **Mercado Pago**.
2. Digite sua senha (trocar a conta que recebe o dinheiro é uma operação sensível) e clique em **Conectar Mercado Pago**.
3. Na página do Mercado Pago, entre com a conta que vai receber e clique em **Autorizar**.
4. Você volta para o painel com "Mercado Pago conectado". Os próximos pagamentos caem nessa conta.

O que o site guarda: o número da conta e os tokens de acesso, **cifrados** no banco (quem lê o banco não consegue usá-los). A autorização vale 180 dias, e o site renova sozinho antes de vencer. Conectar e desconectar fica registrado em Administração › Segurança.

Trocou o `SECURITY_HASH_SECRET`? Os tokens cifrados ficam ilegíveis: é só conectar de novo.

### Trocar ou desconectar a conta (Ciclo 3)

- **Trocar:** conecte outra conta pelo mesmo botão. A anterior **não é apagada**: vai para "Contas
  anteriores", e os pedidos que ela recebeu continuam sendo conferidos com o token dela (estornos e
  contestações dela continuam chegando). Pedido aberto antes da troca ganha um link novo na conta nova
  quando o aluno volta a pagar.
- **Desconectar** pede a sua senha de novo. Sem conta ativa, vale a chave `MP_ACCESS_TOKEN` (se houver);
  sem nenhuma das duas, volta o modo manual.
- **Nunca troca sozinho:** se a conta conectada falhar (token ilegível, autorização vencida), o pagamento
  on-line fica indisponível. O site não passa a usar outra conta nem a `MP_ACCESS_TOKEN` por conta própria.
- Cada pedido guarda a conta que o recebe. Pagamento recebido por **outra** conta não libera nada.

## Ambientes: produção e homologação

`MP_AMBIENTE` diz o que este servidor aceita:

| | `producao` (padrão no ar) | `teste` (homologação) |
|---|---|---|
| Pagamento de teste (`live_mode: false`) | **nunca libera curso** | libera |
| Conta conectada como "Conta de teste" | pagamento on-line desligado | aceita |
| `MP_ACCESS_TOKEN` `TEST-...` | o servidor não sobe | aceita |

**Homologação** = um segundo serviço no Railway (ex.: `plataforma-homolog`) com **banco próprio**,
`MP_AMBIENTE=teste` e credenciais de teste. Nunca ponha `teste` no serviço de vendas: o servidor avisa no
log ao subir. O roteiro de homologação está em `docs/checklist-lancamento.md`.

## Testar antes (no seu computador)

- **Mais simples:** em **Credenciais de teste**, copie o Access Token e ponha no `.env` como `MP_ACCESS_TOKEN` (junto com qualquer texto em `MP_WEBHOOK_SECRET`). O site usa essa chave enquanto não houver conta conectada pelo painel.
- **Testar o botão:** ponha `MP_CLIENT_ID` e `MP_CLIENT_SECRET` no `.env` e cadastre `http://localhost:3000/api/admin/mercadopago/retorno` nas URLs de redirecionamento da aplicação (se o Mercado Pago aceitar `localhost`). No painel, deixe marcado **Conta de teste**.
- Para pagar, crie uma conta de **comprador** em **Contas de teste** e use os cartões de teste da documentação do Checkout Pro.
- No seu computador, o Mercado Pago não consegue mandar avisos (`localhost` não existe para ele). Quem libera o curso é a página de volta (`/cursos/pedido/...`), que consulta o pagamento direto no Mercado Pago.

## Teste final no ar

Crie um curso de R$ 1,00, compre com o seu cartão ou Pix e confira que ele foi liberado. Depois, estorne a compra pelo painel do Mercado Pago e confira que o acesso saiu.

## Como funciona, em uma linha cada

- **Compra:** o aluno clica em "Quero este curso" e vai para a página do Mercado Pago (cartão, Pix, boleto). O link vale 24 h e é reaproveitado se ele voltar depois.
- **Liberação:** a notificação do Mercado Pago chega, o site confere a assinatura, consulta o pagamento na API e só libera se estiver **aprovado, em reais, para aquele pedido e com o valor exato**.
- **Pix:** costuma confirmar em segundos. **Boleto:** até 3 dias úteis.
- **Estorno ou contestação no cartão:** o pedido vira "Estornado" e o acesso que ele dava sai sozinho (se o aluno tinha renovado antes, continua só com o período que pagou).
- **Pagou duas vezes o mesmo pedido:** o segundo pagamento não dá nada a mais e vira uma **ocorrência**
  em Financeiro › Pedidos ("Pago duas vezes"). Devolva pelo painel do Mercado Pago e marque como resolvida.
- **Valor ou moeda diferente, outra conta, pagamento de teste em produção:** não libera e vira ocorrência.
  Nenhum reembolso é automático.
- **Conferência automática:** de hora em hora; primeiro os pedidos nunca conferidos, depois os conferidos
  há mais tempo (pendentes e cancelados de até 15 dias; pagos de até 180 dias, por causa das contestações).
  Uma rodada por vez, com teto de 50 s. Um pedido que falha 5 vezes seguidas vira ocorrência. A tela
  Mercado Pago mostra a última rodada e avisa se o agendador parou (mais de 3 h).
- **Pagamento por fora** (Pix direto, cortesia): Financeiro › Pedidos › **Liberar curso**. Com o Mercado Pago ligado, não existe botão de confirmar pedido na mão.

## Se algo der errado

- **O curso não libera e o aluno pagou:** veja primeiro as **ocorrências** em Financeiro › Pedidos (valor,
  conta ou ambiente diferente). Depois clique em **Conferir com o Mercado Pago**. Se continuar pendente, veja no painel do Mercado Pago, em Webhooks, se a notificação foi entregue (dá para reenviar de lá). No banco, a tabela `eventos_pagamento` mostra o resultado de cada notificação.
- **Desconfia que a conta conectada foi trocada sem você saber:** veja Administração › Segurança (eventos "Conectou a conta do Mercado Pago") e conecte de novo a conta certa.
- **Client Secret vazou:** gere outro na aplicação do Mercado Pago, troque `MP_CLIENT_SECRET` no Railway e conecte a conta de novo (veja `docs/incidentes.md`).
