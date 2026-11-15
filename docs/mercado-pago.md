# Mercado Pago: guia de configuração

Guia para ligar o pagamento dos cursos. Sem estas variáveis o site continua funcionando no modo manual (você confirma os pedidos em Financeiro › Pedidos). Com elas, o aluno paga na página do Mercado Pago e o curso é liberado sozinho.

> Os nomes dos menus do Mercado Pago mudam de vez em quando. Se algo não bater, procure pelo nome parecido no painel de desenvolvedores.

## O que você vai precisar

| Variável | Onde pegar | Para quê |
| --- | --- | --- |
| `MP_ACCESS_TOKEN` | Painel de desenvolvedores › sua aplicação › Credenciais | O site cria o link de pagamento e consulta cada pagamento |
| `MP_WEBHOOK_SECRET` | Painel de desenvolvedores › sua aplicação › Webhooks › Assinatura secreta | Confere que a notificação veio mesmo do Mercado Pago |

As duas vão juntas. Em produção, o site não sobe com só uma delas.

**Nunca** cole essas chaves em chat, print, commit ou arquivo que vá para o GitHub. Elas ficam só no `.env` (seu computador) e nas variáveis do Railway.

## 1. Conta do Mercado Pago

1. Crie (ou use) a conta do Mercado Pago que vai **receber** o dinheiro. Pode ser de pessoa física ou de CNPJ. Para receber como empresa, crie a conta com o CNPJ.
2. Complete a verificação de identidade que o app pedir (documento e selfie). Sem isso, a conta não recebe pagamentos de verdade.

## 2. Criar a aplicação

1. Entre em **mercadopago.com.br/developers** com essa conta e abra **Suas integrações**.
2. **Criar aplicação**:
   - nome: o nome da plataforma;
   - tipo de solução: **Pagamentos on-line**;
   - produto: **Checkout Pro**;
   - se perguntar se usa plataforma de e-commerce: **não** (é integração própria).
3. Abra a aplicação criada. Ela tem duas abas de credenciais: **teste** e **produção**.

## 3. Testar no seu computador (credenciais de teste)

1. Em **Credenciais de teste**, copie o **Access Token**.
2. No seu `.env`:
   ```
   MP_ACCESS_TOKEN=cole-aqui-o-token-de-teste
   MP_WEBHOOK_SECRET=qualquer-texto-longo-so-para-desenvolvimento
   ```
3. Em **Contas de teste**, crie uma conta de **comprador**. Use-a para pagar (abra o link de pagamento numa janela anônima e entre com ela). Os cartões de teste e os nomes que aprovam ou recusam um pagamento estão na documentação do Checkout Pro ("cartões de teste").
4. Rode `pnpm dev`, peça um curso pago e pague com a conta de teste.

No seu computador o Mercado Pago **não consegue** mandar notificações (o endereço `localhost` não existe para ele). Quem libera o curso é a página de volta (`/cursos/pedido/...`), que consulta o pagamento direto no Mercado Pago. Em produção valem as duas coisas.

## 4. Notificações (webhook)

1. Na aplicação, abra **Webhooks › Configurar notificações**.
2. Escolha o modo **Produção** e coloque a URL:
   ```
   https://SEU-DOMINIO/api/pagamentos/mercadopago
   ```
3. Marque o evento **Pagamentos** e salve.
4. Copie a **Assinatura secreta** que aparece: ela é o `MP_WEBHOOK_SECRET`.
5. Teste pelo botão **Simular notificação**. O site responde 200 e registra a notificação (o pagamento simulado não existe, então nada é liberado; é o esperado).

Cada link de pagamento também leva essa URL. Assim a notificação chega mesmo se o painel estiver configurado diferente.

## 5. Produção (dinheiro de verdade)

1. Na aplicação, ative as **Credenciais de produção**. O Mercado Pago pede dados do negócio (site, ramo).
2. Copie o **Access Token de produção**.
3. No Railway, serviço do site, em **Variables**:
   - `MP_ACCESS_TOKEN` = token de produção;
   - `MP_WEBHOOK_SECRET` = assinatura secreta do passo 4.
4. Faça o redeploy.
5. Teste de verdade: crie um curso de R$ 1,00, compre com o seu cartão ou Pix e confira que ele foi liberado. Depois, estorne a compra pelo painel do Mercado Pago e confira que o acesso saiu.

## Como funciona, em uma linha cada

- **Compra:** o aluno clica em "Quero este curso" e vai para a página do Mercado Pago (cartão, Pix, boleto). O link vale 24 h e é reaproveitado se ele voltar depois.
- **Liberação:** a notificação do Mercado Pago chega, o site confere a assinatura, consulta o pagamento na API e só libera se estiver **aprovado, em reais, para aquele pedido e com o valor exato**.
- **Pix:** costuma confirmar em segundos. **Boleto:** até 3 dias úteis.
- **Estorno ou contestação no cartão:** o pedido vira "Estornado" e o acesso que ele dava sai sozinho (se o aluno tinha renovado antes, continua só com o período que pagou).
- **Pagou duas vezes o mesmo pedido:** o segundo pagamento não dá nada a mais. Fica registrado no log do servidor como `pagamento_duplicado`; devolva pelo painel do Mercado Pago.
- **Valor diferente do pedido:** não libera. Aparece no log como `valor_divergente`.
- **Pagamento por fora** (Pix direto, cortesia): Financeiro › Pedidos › **Liberar curso**. Com o Mercado Pago ligado, não existe botão de confirmar pedido na mão.

## Se algo der errado

- **O curso não libera e o aluno pagou:** veja no painel do Mercado Pago, em Webhooks, se a notificação foi entregue (dá para reenviar de lá). No banco, a tabela `eventos_pagamento` mostra o resultado de cada notificação.
- **Token vazou:** gere um novo nas Credenciais e troque no Railway (veja `docs/incidentes.md`).
