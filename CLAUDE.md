# plataforma_V1: contexto do projeto

Plataforma de estudos para concursos de qualquer área. A V1 vende **cursos** (aulas em vídeo com anotações ao lado, materiais em PDF, simulados e as questões comentadas das matérias do curso), com desempenho por assunto. A planta completa (escopo, modelo de dados, regras, roteiro) está em https://claude.ai/code/artifact/e5478d6d-81f7-41e6-a4d6-4faa330d3ada e manda sobre este arquivo em caso de dúvida.

Desenvolvido no Windows com PowerShell e VS Code. Código e comentários em **português**; comentário explica *por quê*, não *o quê*.

## Fase atual

- **Fase 0, Fundação** (feita): monorepo, Prisma + Postgres, Better Auth (cadastro, confirmação de e-mail, login, recuperação de senha), painel protegido, testes e CI. O deploy no Railway fica para depois.
- **Fase 1, Conteúdo e painel admin** (feita): disciplinas, árvore de assuntos (3 níveis), banco de questões com filtros e editor com pré-visualização. Critério de pronto: 20 questões reais cadastradas pelo painel.
- **Fase 1b, Concursos e simulados** (feita): a equipe cria o concurso (disciplinas do edital) e monta simulados com questões do banco, escolhendo uma a uma ou sorteando por disciplina/assunto. **Isto substitui o modelo de "prova" da planta**: a questão não pertence a prova nenhuma; de onde ela veio é só o campo de texto livre "onde caiu" (informa o aluno; vazio = inédita).

- **Fase 2a, Questões do aluno** (feita): `/questoes` com filtros (concurso, disciplina, assunto com subassuntos, "que não resolvi", "que já errei"), uma questão por vez, correção no servidor (`responderQuestao`), comentário depois da resposta, histórico em `respostas`, números de hoje e dos filtros, painel com números reais.

- **Fase 2b, Simulados do aluno** (feita): `/simulados` (lista por concurso), página do simulado com tentativas anteriores, prova com relógio, mapa de questões e resposta salva a cada clique (`respostas_simulado`), finalizar manual ou pelo fim do tempo, resultado com resumo, tabela por disciplina e correção comentada. Uma tentativa em andamento por aluno e simulado (índice parcial); pode refazer.

- **Fase 3, Área do aluno** (feita; menu revisto em out/2026): menu **Início · Cursos · Anotações · Desempenho** + **Minha conta** (no cartão do usuário).
  - **Cursos** (`/cursos`) é a porta de tudo o que o aluno contratou: dentro de cada curso estão aulas, questões por matéria, simulados, materiais e as anotações daquele curso. `/questoes` e `/simulados` não estão no menu; o item **Cursos** fica marcado nelas (via `tambem`) e elas têm "← curso" para voltar.
  - **Anotações** (o diferencial): a anotação **se localiza sozinha** pelo lugar onde nasceu (matéria › assunto, e a aula, se foi feita assistindo): aparece no **Início** (recentes), na **página do curso** (seção "Minhas anotações", por matéria; a feita numa aula abre na própria aula) e na aba **Anotações**, com as matérias **agrupadas por curso** (`lib/anotacoes.ts` + `components/lista-anotacoes.tsx`, que mostra o "endereço" de cada uma). Anotações **rápidas** por disciplina (até 2.000 caracteres cada, contador sempre visível; não é caderno infinito), agrupadas por assunto ou "sem assunto", editor Tiptap com formatação simples (títulos, negrito, itálico, destaque, listas, citação) e salvamento automático. `EditorNota` é um componente sozinho para abrir ao lado do player quando as aulas chegarem (player em janela flutuante + nota ganha `aulaId`).
  - **Desempenho**: respondidas, aproveitamento, dias de estudo, sequência, gráfico de 30 dias, progresso e acerto por matéria, assuntos para revisar, últimos simulados. Junta questões avulsas e simulados finalizados.
  - **Minha conta**: nome, troca de e-mail (com confirmação no endereço novo), troca de senha, login com Google e sessões abertas (ver Segurança da conta).

- **Revisão de escala e segurança** (feita): limite de ações por aluno no banco (`limites_acao`, `lib/limite.ts`), limpeza do documento das anotações no servidor (allowlist), máximo de 300 anotações por aluno e 2.000 caracteres de texto por anotação (`LIMITE_CARACTERES_NOTA`; o editor para no limite e o servidor confere; anotação antiga acima do limite só pode diminuir), CSP + HSTS, cache dos filtros (`lib/catalogo.ts`), índice `questoes(status, numero)`, coluna `notas.resumo` para as listas, pool de conexões configurável (`DB_POOL_MAX`), salvamento das notas só quando algo mudou. Modo **tela cheia** no editor de anotações.

- **Importação de questões em JSON** (feita): Administração › **Importar** (`/admin/importar`) e `pnpm db:importar arquivo.json [--gravar] [--publicar] [--atualizar] [--nao-criar]`. Formato e validação em `packages/validators/src/importacao.ts` (cada questão validada sozinha; aceita `correta` ou `gabarito`; tira "A)" da frente das alternativas). Gravação em `packages/db/src/importar.ts`: uma transação; "verificar" roda o mesmo caminho e desfaz; código estável (`codigo` do arquivo ou hash de disciplina + enunciado) evita duplicar; publicar sem comentário ou assunto vira rascunho. Modelo em `apps/web/public/modelos/questoes-modelo.json`; a tela tem as instruções para converter com IA.

- **Pendentes (revisão antes de publicar)** (feita): Administração › **Pendentes** (`/admin/pendentes`) lista os rascunhos na ordem em que entraram, mostra cada um como o aluno vai ver (com gabarito e comentário) e publica com um clique, indo para a próxima. `revisarQuestao()` (`packages/validators/src/revisao.ts`) separa **bloqueios** (sem comentário, sem assunto, gabarito/alternativas inválidos: não publica) de **avisos** de formatação (letra na frente da alternativa, acentuação quebrada, hífen de quebra de linha, número da questão original, "Gabarito:" no enunciado). "Publicar as N sem aviso" publica em lote só as limpas. O servidor confere os bloqueios de novo (`publicarPendentes`). Banco de questões ganhou abas Todas / Publicadas / Rascunhos / Fora do ar. Importação entra como rascunho por padrão e as instruções da IA exigem assunto e comentário.

- **Aulas** (feita, out/2026): **banco de aulas** como o de questões (`aulas`: disciplina, assunto opcional, `videoId` do YouTube, duração, PDF opcional, status). O curso é montado no **editor do curso** (`/admin/concursos/[id]`, nov/2026): uma página com 4 etapas (informações · módulos e aulas · materiais · revisão e publicação). **Módulos** (`modulos`) são divisões livres do curso (assunto, etapa ou nível); `cursos_aulas.moduloId` põe a aula no módulo e `cursos_aulas.ordem` é um índice corrido do curso inteiro. Gerenciador em árvore (`editor-conteudo.tsx`): arrastar e soltar (HTML5) + Subir/Descer no menu ⋯, renomear no lugar, duplicar, excluir (apaga a aula de vez só se não estiver em outro curso nem tiver sido assistida), painel lateral (`<dialog>`) para criar/editar aula e anexar PDF. Aula sem vídeo fica **incompleta** (`videoId` vazio, rascunho); pronta = publicada com vídeo. A matéria da aula entra sozinha no curso. Materiais (`materiais.moduloId`): curso inteiro ou módulo; o PDF de uma aula fica na aula. Ações em `admin/concursos/editor-acoes.ts`; a migração `20261115020000_modulos` criou um módulo por matéria para os cursos antigos. O antigo `[id]/aulas` redireciona para o editor. O aluno vê o curso agrupado por **módulo** (`lib/cursos.ts` → `aulasPorModulo`, em cache com a etiqueta `catalogo`; aulas sem módulo em “Outras aulas”); a administração vê a **prévia** de curso em rascunho (`cursoParaPrevia`). Tela da aula: player (`PlayerAula`) que vira **janela flutuante** ao sair da tela ou quando a anotação abre em tela cheia, botão **marcar como assistida** (`aulas_assistidas`), **baixar PDF**, **praticar questões** do assunto, anterior/próxima e **anotações da aula** ao lado (`notas.aulaId`; também aparecem em Anotações). Progresso no Início e no Desempenho.

- **Cursos à venda** (feita, out/2026): na tela, **concurso virou "curso"** (no banco continua `concursos`/`Concurso`; não renomeie). O curso tem **preço** (`precoCentavos`; vazio = fora do catálogo, 0 = grátis) e **acesso** (`acessoMeses`; vazio = vitalício), **materiais em PDF** (`materiais`, por matéria ou geral), aulas e simulados; as matérias do curso definem as questões que o aluno resolve. **Catálogo público** `/catalogo` → cadastro já com o curso (`/cadastro?curso=`) → depois de confirmar o e-mail cai em `/cursos/catalogo?quero=` → **pedido** (`pedidos`, preço fotografado, um pendente por aluno e curso). Grátis libera na hora; pago espera o admin confirmar em **Administração › Pedidos** (onde também dá para liberar um curso por e-mail, como cortesia). Só a **matrícula** (`matriculas`) dá acesso; comprar de novo um curso por período soma meses a partir do fim atual. Aluno não troca de curso: **adiciona** outro pelo catálogo. Regras em `packages/db/src/venda.ts` (`criarPedido`, `confirmarPedido` idempotente, `cancelarPedido`, `concederCurso`), com testes no banco. Área do aluno: **Meus cursos** (`/cursos`), página do curso (`/cursos/[id]`: aulas, materiais, simulados, questões por matéria), aula em `/cursos/[id]/aulas/[aulaId]` (links antigos `/aulas/...` redirecionam).

- **Gestão do admin** (feita, nov/2026): abas **Visão geral · Cursos · Simulados · Banco de questões · Aulas · Financeiro · Disciplinas e assuntos · Segurança** (`abas-admin.tsx`; `tambem` marca a aba certa em rotas de outra pasta).
  - **Simulados** (`/admin/simulados`): todos os simulados, filtro por curso, criar escolhendo o curso, tempo e **ordem para o aluno** (`simulados.ordemAluno`: `FIXA`, `EMBARALHADA` ou `EMBARALHADA_POR_DISCIPLINA`). O montador continua em `/admin/concursos/[id]/simulados/[sid]` e ganhou **Organizar: por disciplina (ordem do edital) · embaralhar dentro de cada disciplina · embaralhar tudo** (`reordenarSimulado`, sorteio do `crypto`). Ordem embaralhada do aluno: `ordemDaTentativa()` (`packages/validators/src/ordem.ts`) com **semente = id da tentativa**: nada é guardado e a prova, a reabertura e a correção mostram a mesma ordem.
  - **Banco de questões** tem subabas **Questões · Pendentes · Importar** (as rotas `/admin/pendentes` e `/admin/importar` continuam as mesmas).
  - **Financeiro** (`/admin/financeiro`, subabas **Resumo · Pedidos · Despesas**; Pedidos mudou para `/admin/financeiro/pedidos`): receita bruta (pedidos pagos, pelo mês do pagamento em Brasília), despesas, **renda líquida = bruta − despesas**, a receber (pedidos pendentes), gráfico mês a mês (colunas bruta/despesas + linha líquida, com tabela), receita por curso e despesas por categoria; períodos 12 meses, 6 meses, ano, mês. **Despesas** (`despesas`): avulsa conta no mês dela; **mensal** conta todo mês até ser encerrada (`ate`). Cálculo puro em `packages/validators/src/financeiro.ts` (com testes), leitura em `lib/financeiro.ts`.

- **Segurança da conta** (feita, nov/2026; auditoria pelo prompt de segurança do Thiago):
  - **Limite de tentativas próprio** (`lib/seguranca.ts`, tabela `limites_seguranca`): login 30/IP e 8/IP+e-mail em 15 min; cadastro 12/IP e 4/IP+e-mail por hora; redefinição 10/4 por hora; Google 30/IP; vínculo do Google 15/IP e 5/conta; troca de senha/e-mail por conta. Chaves em **HMAC-SHA256 com `SECURITY_HASH_SECRET`** (nada de IP ou e-mail cru). Sem IP confiável, o limite por IP é pulado (nunca um contador único para todos). IP: último valor do `x-forwarded-for` (`IP_CABECALHO`, `IP_PROXIES_CONFIAVEIS`). O limite embutido do Better Auth está desligado.
  - **Log de segurança** (`eventos_seguranca`, `registrarEvento`, nunca lança erro; 90 dias) e **Administração › Segurança** (mostra também o IP que o servidor vê).
  - **Tokens só em hash**: sessão (`lib/adapter-seguro.ts` envolve o adapter do Better Auth: token próprio de 32 bytes, banco guarda SHA-256, teto de 90 dias), links de redefinição e de troca de e-mail (`tokens_conta`, `packages/db/src/conta.ts`), verificações do Better Auth (`storeIdentifier: "hashed"`). Sessão não guarda IP; o User-Agent vira "Chrome · Windows".
  - **Cookie** `__Host-sessao` em produção (`lib/cookies-sessao.ts`), HttpOnly, Lax, `Priority=High` (acrescentado em `api/auth/[...all]/route.ts`). **Sessão normal** (sem "manter conectado"): cookie do navegador, 7 dias no servidor. **Manter conectado**: 30 dias sem uso, renovação no máximo a cada 6 h, teto de 90 dias.
  - **Senha e e-mail** por ações próprias (`app/(app)/conta/acoes.ts`, `(conta)/esqueci-senha`, `(conta)/redefinir-senha`, `(conta)/confirmar-email`): redefinição de 30 min, uso único, link novo mata o anterior, tudo numa transação; troca de senha exige a atual, recusa a mesma e derruba **todas** as sessões; troca de e-mail exige a senha e só vale depois do clique no endereço novo. As rotas do Better Auth equivalentes estão em `disabledPaths`.
  - **Termos**: `/termos`, `/privacidade`, `/cookies` (lacunas `<Lacuna>` para os dados da empresa). Aceite versionado (`usuarios.termosVersaoAceita`, `lib/termos.ts`): cadastro exige no servidor; versão nova ou conta do Google passam por `/aceitar-termos` (`exigirUsuario` redireciona).
  - **Google** (`lib/google.ts`, só com `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`): ID token conferido no servidor (assinatura, emissor, audiência, `email_verified`), conta pelo `sub`, sem tokens guardados. **Sem vínculo automático** com conta existente do mesmo e-mail (`disableImplicitLinking`): vincular só em Minha conta, depois de digitar a senha (cookie assinado `vinculo_google` conferido no hook `/link-social`). Não desconecta o último jeito de entrar.
  - Configuração de produção conferida ao subir (`src/instrumentation.ts`). Resposta a incidentes: `docs/incidentes.md`.

- **Mercado Pago (fase 4, feita nov/2026; substituiu o PagBank)**: Checkout Pro por pedido (`lib/mercadopago.ts`: `abrirCheckout` cria ou reaproveita a preferência de 24 h, `external_reference` = id do pedido). Quem libera é `POST /api/pagamentos/mercadopago`: limite por IP → assinatura `x-signature` (HMAC de `id:...;request-id:...;ts:...;` com `MP_WEBHOOK_SECRET`) → notificação repetida? (`eventos_pagamento`) → **consulta o pagamento na API** → `decidirPagamento` (aprovado, BRL, referência e **valor exato** do pedido) → `confirmarPedido(..., "mercadopago:<id>", agora, id)`. `refunded`/`charged_back` → `estornarPedido` (pedido `ESTORNADO`, matrícula refeita pelos pedidos pagos restantes). A volta do checkout (`/cursos/pedido/[id]`) só mostra o estado; ela chama `conferirPagamento` (POST, consulta a API) para não depender só da notificação. **Conta que recebe:** conectada pelo admin em Financeiro › Mercado Pago (OAuth com PKCE e senha do admin; `lib/mercadopago-conexao.ts`, rota de volta `GET /api/admin/mercadopago/retorno`, cookie assinado `mp_oauth` preso à sessão; tokens cifrados com AES-256-GCM em `conexoes_pagamento`, renovados sozinhos 30 dias antes dos 180). Precisa de `MP_CLIENT_ID`/`MP_CLIENT_SECRET` (aplicação, uma vez); sem conta conectada vale `MP_ACCESS_TOKEN`. `mercadoPagoAtivo()` é assíncrona (lê a conexão). Com o pagamento on-line ativo, o admin **não** confirma pedido à mão (só "Liberar curso" para pagamento por fora). Sem as variáveis, volta o modo manual. Guia: `docs/mercado-pago.md`. Nos e2e o Mercado Pago é simulado (`e2e/mercadopago-simulado.ts`, porta 4010).

- **Professores, autoria e compilados** (feita, nov/2026):
  - Papel **`PROFESSOR`** (`lib/papeis.ts`: `ehEquipe`, `rotaSoDoAdmin`). Equipe = ADMIN + PROFESSOR. O professor entra no mesmo painel (`/admin`, rótulo "Área do professor") e cuida do conteúdo; **Financeiro, Segurança e Professores são só do admin** (o `proxy.ts` devolve 404 real para o professor nessas rotas). Páginas e ações de conteúdo usam `exigirEquipe()` / `exigirEquipeNaAcao()`; as do admin continuam `exigirAdmin()`. Equipe vê todo o conteúdo como aluno (`acesso.admin`). Todo professor edita tudo; autoria é crédito.
  - **Convite** (`/admin/professores`, `convites_professor`): admin informa nome + e-mail → e-mail com link `/convite/[token]` (7 dias, token só em hash, convite novo cancela o anterior). Sem conta: cria a conta já como professor (e-mail do convite, verificado pelo link, aceite dos Termos) e vai para `/entrar?aviso=professor`. Com conta: entra com ela e aceita (`aceitarLogado`). Admin reenvia, cancela, **revoga** (volta a ALUNO e derruba todas as sessões; `professorRevogadoEm`) e **reativa**. Eventos `PROFESSOR_*` no log.
  - **Autoria**: `autorId` em cursos (`concursos`), `aulas` e `simulados`, gravado na criação; só o admin troca (`autoria/acoes.ts`, `SeletorAutor`). Questão não tem autoria para o aluno (o banco filtra por quem cadastrou, `criadoPorId`). O aluno vê **"Por Fulano"** com a foto (`components/autoria.tsx`) no catálogo, no curso, na aula e no simulado.
  - **Foto** (`usuarios.fotoChave`): `POST/DELETE /api/equipe/foto` (admin para qualquer pessoa da equipe, professor só a própria, em Minha conta), JPG/PNG/WebP conferidos pela assinatura, até 2 MB; servida em `/fotos/[usuarioId]` (pública, só de quem é ou foi professor).
  - **Compilados** (`compilados` + `compilados_questoes/aulas/simulados`): "playlists" internas da equipe em cada setor (questões, aulas, simulados); o aluno não vê. Faixa de compilados no topo de cada banco (atalhos de filtro, criar, renomear, apagar) + botão **"+ Compilado"** em cada linha; filtros **autor** e **ordem** (`lib/compilados.ts`, `admin/compilados/`). No montador de simulado, **"Trazer de um compilado"** adiciona as questões publicadas de um compilado.

- **Correções da auditoria (fase 1, nov/2026):**
  - **Reconciliação** dos pedidos avulsos sem depender do webhook (`lib/reconciliacao.ts`): pendentes com checkout aberto dos últimos 10 dias (busca `GET /v1/payments/search?external_reference=`) e pagos dos últimos 45 (estorno/contestação), sempre pelo mesmo `processarPagamento`. Rodada de hora em hora pelo agendador (`POST /api/tarefas/reconciliar`, `Authorization: Bearer TAREFAS_SEGREDO`; sem o segredo, 404; obrigatório em produção com Mercado Pago) e pelo botão **Conferir com o Mercado Pago** em Financeiro › Pedidos. Falha de um pedido não para os outros: conta em `falhas` e fica para a próxima rodada.
  - **Mensagens de falha honestas** (`mensagemDeErro` em `packages/validators/src/erros.ts`, reexportada por `lib/erro-cliente.ts`): offline ou pedido que não chegou = "Sem conexão com o servidor: confira sua internet."; erro do servidor = "Erro no servidor (código …)". Todo `catch` de formulário/botão usa ela. Validação continua vindo como `{ ok: false, erros }`.
  - Páginas em português: `app/not-found.tsx` (fora), `app/(app)/not-found.tsx` (dentro da área logada, com o menu), `app/error.tsx` (entrar, cadastro, catálogo, termos) e `app/global-error.tsx`.

Próximas (decididas com o Thiago em 24/11/2026): **pagamentos híbridos**: compra avulsa (Checkout Pro atual, preservada) + **assinatura recorrente por curso** + **assinatura geral** (catálogo inteiro elegível ou conjunto de cursos), mensal e anual, coexistindo sem conflito; o admin escolhe as modalidades de cada curso; tudo desligado até os testes terminarem. Separar oferta, contratação, cobrança, estado financeiro e direito de acesso; cada cobrança registrada (auditável, idempotente, com estorno); reconciliação sem depender de webhook; tolerância de inadimplência configurável e documentada; cancelar uma assinatura nunca tira acesso de compra avulsa ou de outra assinatura. **Antes de mexer no banco, apresentar os modelos Prisma e o plano de migração.** Protótipos aprovados e **redesign aplicado** (identidade cartão-resposta: base, menu, painel com o cartão-resposta de hoje e os módulos em bolinhas, questão, editor do curso). Depois: comissão por venda, lixeira e histórico; desconto por período; telefone opcional; 2FA; deploy no Railway.

- **Ciclos do prompt mestre (dez/2026, ramo `redesign/identidade-estudantil`)**. Resumo em `docs/roadmap.md`; detalhes nos docs citados. Regras novas que valem daqui em diante:
  - **Visual:** só tokens do `@theme` de `globals.css` (nada de `bg-[#...]`); nomes semânticos (`oceano`, `superficie`, `foco`, `acerto`...) com a paleta "Sala de leitura"; `h1` em serifa. Grade de uma coluna no celular com `grid-cols-[minmax(0,1fr)]`. Regras em `docs/design-system.md`.
  - **Testes:** nunca na `DATABASE_URL`. Banco próprio `DATABASE_URL_TESTE` (nome com "teste", local), preparado com `pnpm db:teste`; o e2e zera esse banco e sobe o próprio servidor na porta 3100. Todo spec importa `test`/`expect` de `e2e/base.ts`. `e2e/acessibilidade.spec.ts` roda o axe (WCAG A/AA).
  - **Acesso:** `matriculas.baseOrigem/baseInicioEm/baseExpiraEm` = acesso que não veio de pedido; o estorno refaz a partir dela (DA-02). Operações de acesso de um aluno/curso passam pela trava `travarAcesso` em `venda.ts` (DA-03).
  - **Mercado Pago:** cada pedido guarda `mpContaId`; pagamento só libera se `collector_id` for ela; `MP_AMBIENTE` (`producao` exige `live_mode`); conexões são histórico (uma `ativa`, nunca apagadas); sem fallback para `MP_ACCESS_TOKEN` com conta ativa; desconectar pede senha; divergências viram `ocorrencias_pagamento`; reconciliação com trava em `tarefas` e ordem "nunca conferidos primeiro" (DA-04).
  - **Financeiro:** taxa, líquido, aprovação e liberação vêm do Mercado Pago (`mpTaxaCentavos`...), nunca estimados; definições dos indicadores em `packages/validators/src/financeiro.ts` (DA-06).
  - **Operação:** `/api/saude` (healthcheck), `pnpm db:arquivos` (consistência banco × arquivos), backups e rollback em `docs/deploy.md`.

- **Personalização do Site (dez/2026, ramo `feat/personalizacao-site`)**: Admin › Site monta a página inicial por seções (17 tipos), identidade visual, mídias, professores, depoimentos, histórico. Tudo em `docs/personalizacao-site.md` (DA-07, DA-08). Regras:
  - A página inicial **não é mais código fixo**: `app/page.tsx` desenha a versão publicada (`lib/site.ts` → `site/pagina.tsx`). Mudança de conteúdo é pelo painel; mudança de layout de um tipo é no componente em `site/secoes/`.
  - **Tipo de seção novo** = entrada em `TIPOS_SECAO` (`validators/site/secoes.ts`) + componente + uma linha em `site/registro.tsx`. Nunca HTML/CSS livre vindo do painel.
  - Publicar/restaurar chamam `updateTag("site")`; gravações que mudam o que aparece na página (mídia, professor, depoimento) também.
  - Indicadores só com número real, **período e fonte**; depoimento só **publicado e com autorização registrada**; vitrine "mais vendidos" só com pedidos PAGOS.

## Decisões já tomadas (não reabrir sem o Thiago pedir)

- Questões primeiro; aulas depois (feitas). Concursos de qualquer área.
- **Vídeo das aulas no YouTube, não listado** (escolha do Thiago: grátis e simples). Quem tiver o link assiste sem pagar; trocar por Panda Video/Bunny depois é trocar `VideoYoutube` e o campo `videoId`. Guardamos só o id (11 caracteres), nunca o link colado.
- **Banco de questões único, reaproveitável.** A mesma questão entra em simulados de concursos diferentes (`simulados_questoes`). Quem cria concurso, questão e simulado é **só a equipe (admin)**; aluno só consome.
- **Curso (no banco, concurso) → matérias, aulas, materiais, simulados.** Roteiros de estudo ficam para depois.
- **O aluno compra curso a curso** (decisão do Thiago, out/2026; substitui a "assinatura da plataforma"). Cada curso define preço e se o acesso é vitalício ou por X meses. Não existe troca de curso: para ter outro, ele adiciona (novo pedido). O aluno **só vê o conteúdo dos cursos que tem** (questões das matérias do curso, aulas, materiais, simulados); admin vê tudo.
- Só questão **publicada** entra em simulado; simulado publicado não fica vazio e suas questões não voltam a rascunho (anular pode).
- Pagamento: **Mercado Pago, Checkout Pro**, por curso (cartão, Pix, boleto), numa conta só (a da plataforma). Substituiu o PagBank (decisão do Thiago, nov/2026). Assinatura do catálogo vem depois.
- Visual (redesign aprovado em 24/11/2026, substitui o "fundo oceano"): identidade **cartão-resposta**. Névoa `#EEF1F6` no fundo, folhas brancas, tinta `#13203A` no texto e no menu (coluna escura; o token ainda se chama `oceano`), caneta azul `#2348C7` para ação e marcação, acerto `#16704A`, correção `#C23A22`, rascunho `#8A6A00`, marca-texto `#F2E35B` (raro). **Bricolage Grotesque** na interface e nos títulos (títulos estreitos e pesados, `font-stretch` ~86%) e **Source Serif 4** em enunciado, comentário e anotação. Botões em pílula; cantos assimétricos só nos blocos de destaque. A **bolinha** (`components/bolinha.tsx`) é o desenho: cheia = certa/pronta/concluída, anel vermelho = errada, fatia = em andamento, meia ocre = incompleta, tracejada = por fazer/em branco; sempre com texto ou `aria-label` junto. Nada de rótulo em caixa alta, nem "→" no fim de link (link de volta usa `SetaVoltar`). Movimento só em resposta ao aluno (`.pega-tinta`, `.sobe`), e nada anima com "reduzir movimento". Ícones só no menu. Tokens em `apps/web/src/app/globals.css`.
- Nome da plataforma ainda não escolhido: fica em `apps/web/src/lib/marca.ts`.
- **Banco e hospedagem:** em desenvolvimento, Postgres local administrado pelo **pgAdmin**. Produção no **Railway** (site e Postgres no mesmo projeto; migrações no Pre-Deploy com `pnpm db:deploy`). Não usamos Neon nem Vercel.
- Gerenciador de pacotes é **pnpm**. `npm install` não funciona neste monorepo.

## Estrutura

```text
apps/web/src/
  app/(conta)/   entrar, cadastro, esqueci-senha, redefinir-senha (fundo de tinta + cartão)
  app/(app)/     área logada: painel, cursos (catálogo, página do curso, aulas), questoes + simulados (dentro de Cursos), anotacoes, desempenho, conta
  app/api/auth/  rotas do Better Auth
  lib/auth.ts    configuração do Better Auth (servidor)
  app/(app)/admin/  painel admin: concursos e simulados (montador), banco de questões (editor + prévia), pendentes (revisão), importar JSON, cadastros, Server Actions
  lib/sessao.ts  exigirUsuario() / exigirAdmin() / exigirEquipe() (+ versões NaAcao): ÚNICO lugar que decide acesso; papéis em lib/papeis.ts
  lib/acao.ts    formato de resposta das Server Actions e tradução dos erros do banco
  site/          renderizador da página inicial (seções, tema) e editor do admin (site/editor); lib/site.ts, lib/midias.ts
  app/(app)/admin/site/  Personalização do Site (só admin); prévia em app/(previa)/admin/site/previa
  proxy.ts       área do aluno: redireciona quem nem tem cookie. /admin: checagem completa (404 real)
packages/db/      schema.prisma, migrações, cliente (adapter pg)
packages/validators/ schemas Zod compartilhados + testes
```

## Regras inegociáveis

1. **Só pagamento confirmado libera acesso**: com o Mercado Pago ligado, **só o pagamento consultado na API do Mercado Pago** (via notificação com assinatura conferida, ou pela volta do checkout), aprovado e com o valor exato do pedido. A página de retorno só mostra o estado; parâmetros da URL nunca liberam nada. Notificação idempotente. Sem o Mercado Pago configurado, o admin confirma em Financeiro › Pedidos.
2. **Gabarito nunca vai ao navegador antes da resposta.** Correção no servidor.
3. **Limite do plano grátis conferido no servidor**, em `America/Sao_Paulo`.
4. **Isolamento entre alunos**: recurso de outro aluno responde 404, não 403. Conteúdo de curso que o aluno não tem também é 404 (ou leva ao catálogo).
5. **Rotas de admin protegidas no servidor**, não só escondidas no menu. O papel nunca vem de formulário.
6. **Segredos só em variável de ambiente.** `.env` nunca no git; nem em log, print ou saída de terminal colada em chat.
7. **Migração aplicada nunca é editada.** Mudança de banco = migração nova (`pnpm db:migrate`).
8. **Toda tela tem os estados**: carregando, vazio, erro, sem conexão. Tela branca é bug.
9. **Nada de dado inventado na tela.** Sem dado real, estado vazio.
10. **Teste de regressão antes da correção**, para provar que reproduz o defeito.

## Armadilhas conhecidas

**Layout e página renderizam EM PARALELO.** Checar admin só no layout não protege: a página roda as consultas e o conteúdo vai junto na resposta, mesmo com 404 (já aconteceu; há teste). Toda página admin, todo `generateMetadata` e toda função que lê dados de admin chamam `exigirAdmin()` antes do banco. Server Action chama `exigirAdminNaAcao()` na primeira linha.

**404 de verdade no admin vem do proxy.** Em produção o Next envia o começo da página antes de terminar; um `notFound()` dentro dela chega como 200. Por isso o `proxy.ts` confere sessão + papel em `/admin`.

**Formulário com Server Action: use `useAcaoFormulario` + `key={versao}` no `<form>`.** Depois de cada envio o React reinicia o formulário e os `<select>` voltam ao valor de quando a página abriu (sumia a disciplina escolhida). Já aconteceu; há teste.

**Next 16 mantém a página anterior escondida no DOM** (volta instantânea). Nos testes Playwright, use `getByRole` ou `.filter({ visible: true })`; `getByLabel` sozinho acha o elemento escondido também.

**Gerar migração neste projeto:** `pnpm db:migrate` (Prisma cria a pasta em `packages/db/prisma/migrations`). Regras como "uma correta por questão" usam índice parcial (`previewFeatures = ["partialIndexes"]`); não troque por checagem só no código.

**Next 16 não é o Next que você conhece.** Leia `apps/web/node_modules/next/dist/docs/` antes de usar uma API nova. `middleware` agora é `proxy.ts`.

**Cache Components está ligado.** Ler sessão, `headers()` ou `cookies()` fora de um `<Suspense>` é erro de build. Componentes que chamam `exigirUsuario()` ficam dentro de `<Suspense>`.

**O proxy só protege a área logada.** Não redirecione quem tem cookie para fora de `/entrar`: cookie inválido cria laço infinito `/painel` ↔ `/entrar` (já aconteceu; há teste).

**Cadastro exige o aceite dos Termos** (caixa no formulário + conferência no servidor). Nos e2e, `cadastrarEConfirmar` já marca a caixa; cadastro escrito à mão precisa de `getByLabel("Li e aceito os Termos de uso").check()`.

**Formulários de conta usam `usePronto()`.** O botão fica desativado até o JavaScript carregar. Sem isso, um clique rápido envia o formulário via GET e **a senha vai para a URL** (já aconteceu; há teste). Todo `<form>` novo tem `method="post"`.

**Gabarito fora da página.** A consulta da tela do aluno nunca seleciona `correta` nem `comentario`; eles só saem de `responderQuestao`, depois de gravar a resposta. Há teste olhando o HTML. A navegação é por número da questão (`?q=`), não por página, para o filtro "que não resolvi" não pular questão.

**Prazo do simulado é do servidor.** `tentativas.prazo` é gravado ao começar; o relógio da tela só mostra. `salvarRespostaSimulado` recusa depois do prazo (+15 s de folga) e finaliza; abrir uma tentativa vencida também finaliza. `finalizar()` é idempotente (`updateMany ... where finalizadaEm null`). Simulado que alguém já fez não pode ser apagado (RESTRICT).

**Documento do editor vai como texto.** `salvarNota` recebe `conteudo` como JSON em string: os objetos internos do Tiptap não são "objetos simples" e o React não os serializa numa Server Action (o Prisma quebrava com "temporary client reference"). O servidor faz `JSON.parse`, valida com `notaSchema` (limite de tamanho) e extrai o texto puro.

**Limite de ações.** Toda Server Action do aluno chama `dentroDoLimite(acao, usuarioId)` logo depois de conferir a sessão (limites em `lib/limite.ts`). A contagem é um upsert atômico no banco (`registrarAcao`, com teste de concorrência): vale com vários servidores. Ação nova do aluno = entrada nova em `LIMITES`.

**Cache do catálogo.** `opcoesDosFiltros()` e `assuntosDaDisciplina()` usam `"use cache"` com a etiqueta `catalogo`. Toda gravação do admin que passa por `gravar()` chama `updateTag("catalogo")`. Gravação fora do painel (seed, SQL no pgAdmin) aparece nos filtros em até ~1 min. A validade de um filtro na URL nunca depende da lista em cache.

**Anotações: o servidor limpa o documento.** `limparDocumento()` só deixa passar os nós e marcas que o editor usa; link só `http(s)`/`mailto`. Extensão nova no editor = incluir na allowlist de `packages/validators/src/notas.ts`, senão some ao salvar.

**Toda ação assíncrona usa `try / catch / finally`** com o `finally` restaurando o loading. Sem isso o botão gira para sempre quando a API recusa.

**Prisma 7:** o cliente é gerado em `packages/db/src/generated` (fora do git) e exige o adapter `pg`. A config fica em `packages/db/prisma.config.ts` e lê o `.env` da raiz. Migrações usam `DIRECT_URL` se existir (só necessário com pooler na frente do banco); senão, `DATABASE_URL`.

**Better Auth:** os modelos `User`, `Session`, `Account` e `Verification` precisam manter nomes de modelo e campo em inglês; as tabelas têm nomes em português via `@@map`. O limite de tentativas é o nosso (`lib/seguranca.ts`), no banco, e só liga em produção (para testar: `LIMITE_TENTATIVAS=ligado`).

**Token de sessão em hash.** Nunca procure sessão por `token` direto no Prisma (o banco tem o SHA-256): use `idDaSessaoAtual()` e apague por `id` + `userId`. Mexeu em algo que muda credencial (senha, e-mail, desativar conta)? Apague **todas** as sessões da pessoa na mesma transação e registre o evento. Rota nova do Better Auth que mexa em conta: avalie pôr em `disabledPaths` e fazer ação própria.

**E-mails de conta saem depois da resposta** (`after()`), para o tempo de resposta não denunciar quem tem conta. Nos e2e, use `linkDoEmail(email, "/trecho-do-link")` para esperar o e-mail certo (o anterior para o mesmo endereço pode ainda estar no arquivo).

**E-mail:** sem `RESEND_API_KEY` em desenvolvimento, o e-mail sai no terminal. Em produção a falta da chave é erro de propósito. **`EMAIL_ENABLED=false`** (só "false" desliga; vazia = ligado) dispensa as credenciais em produção: `enviarEmail` loga o assunto e **lança** `EmailIndisponivel` (nunca finge que enviou); as telas leem a variável na execução (`emailHabilitado()`, com `connection()` nas páginas estáticas) e avisam com `AvisoEmailIndisponivel`; senha esquecida, troca de e-mail e convite recusam no servidor; a confirmação continua obrigatória (admin confirma no banco). Regra pura e testada: `lerConfigEmail` em `packages/validators`. A subida em produção loga primeiro `resumoDaConfiguracao` (commit do Railway + variáveis definidas/ausentes, nunca valores). Nos testes e2e, `E2E_EMAIL_DIR` grava os e-mails em arquivo (nunca em produção).

**Banco atrasado em relação ao código** dá "The column `(not available)` does not exist" só quando a tela usa a coluna nova (aconteceu nas anotações). O `pnpm dev` da raiz roda antes `pnpm --filter @app/db conferir`, que compara as pastas de migração com `_prisma_migrations` e para com a instrução `pnpm atualizar`.

**Variável vazia no `.env` é "", não undefined.** Para cair no valor seguinte use `||`, nunca `??` (o `DIRECT_URL=` vazio quebrou o `db:deploy`).

**Variáveis no Turborepo:** o modo estrito filtra variáveis de ambiente. Variável nova usada no build vai em `turbo.json` → `tasks.build.env`.

## Antes de dizer que terminou

```powershell
pnpm lint; pnpm typecheck; pnpm test; pnpm e2e; pnpm build
```

**Bancas e órgãos não existem mais (out/2026).** Viraram o campo `Questao.ondeCaiu` (texto livre, até 200). A migração `onde_caiu` converteu banca · órgão · ano antigos nesse texto. Filtros do banco de questões: matéria (disciplina) e concurso (pelas disciplinas do edital); a busca acha também em "onde caiu". O importador ainda aceita JSON antigo com `origem`/`banca`/`orgao`/`ano` e transforma em "onde caiu". Não recrie cadastro de banca/órgão sem pedido.

**Aulas: PDF fora das Server Actions.** O upload vai por `POST /api/admin/aulas/[id]/material` (fora de `/admin` de propósito: o proxy guarda o corpo na memória e corta acima de 10 MB). A rota confere sessão + papel (não admin = 404), a origem (`Origin` igual ao host), o tamanho (30 MB) e a **assinatura `%PDF-`** do arquivo. Os arquivos ficam em `ARQUIVOS_DIR` (`lib/arquivos.ts`; nome gerado pelo servidor, nunca vindo do navegador). Download do aluno em `/cursos/material-aula/[aulaId]`: só quem tem um curso vigente que contém a aula. No Railway: Volume, e só 1 réplica enquanto os PDFs estiverem em disco.

**Aulas: o iframe nunca muda de lugar.** A janela flutuante só troca classes do contêiner; mover o iframe na árvore recarrega o vídeo. A CSP libera só `frame-src https://www.youtube-nocookie.com` e `img-src https://i.ytimg.com` (miniaturas). O `referrerPolicy` do iframe é obrigatório para o YouTube tocar fora do site deles. Nos e2e o YouTube é simulado com `page.route` (o teste não depende da internet).

**Contador da anotação começa pelo texto salvo** (`contarCaracteres(nota.conteudo)`), não pela extensão CharacterCount: o storage dela devolve 0 até o editor terminar de criar (já aconteceu; há teste).

**Acesso a conteúdo pago: só por `lib/acesso.ts`.** `acessoDoAluno(usuarioId, papel)` (uma leitura por requisição) diz os cursos com matrícula vigente e as disciplinas deles; admin vê tudo. Toda tela **e toda ação/rota** de conteúdo pago confere de novo: `/questoes` (consulta com `questoesLiberadas`) e `responderQuestao` (sem isso, um POST direto dava o gabarito de qualquer questão), `/simulados`, `/simulados/[id]` e `iniciarTentativa` (tentativa já começada pode terminar), página da aula, `criarNotaDaAula`, `criarNota` (anotação nova só em matéria liberada; as antigas continuam do aluno), downloads `/cursos/material/[id]` e `/cursos/material-aula/[aulaId]`. Conteúdo novo pago = checar com `podeVerCurso`/`podeVerDisciplina` no servidor.

**Materiais do curso:** upload por `POST /api/admin/cursos/[id]/materiais` (mesmas regras do PDF da aula: fora do proxy, admin, origem, 30 MB, `%PDF-`). As rotas de upload chamam `revalidateTag("catalogo", { expire: 0 })` (rota não pode usar `updateTag`), senão o catálogo mostraria a contagem antiga. Curso com materiais, simulados ou alunos não é apagado (RESTRICT): volta a rascunho.

**Banco nunca no build.** No Railway a rede privada do Postgres (`postgres.railway.internal`) não existe durante o build, e com Cache Components toda página sem dado dinâmico é pré-renderizada no build, rodando as funções `"use cache"`. Página pública que lê o banco (catálogo, cadastro) põe a parte do banco num componente dentro de `<Suspense>` que começa com `await connection()` (de `next/server`); o `"use cache"` continua, só que preenchido no primeiro acesso. Página logada já é dinâmica (lê a sessão). Para conferir: `pnpm build` com `DATABASE_URL` apontando para um host que não existe tem de passar. Migrações só no Pre-Deploy (`pnpm db:deploy`), que roda com a rede privada.

**Catálogo em cache:** `cursosAVenda()` (`lib/vitrine.ts`) e `cursosPublicados()` usam a etiqueta `catalogo`. Curso criado direto no banco (seed, SQL, teste) só aparece no catálogo depois de uma gravação pelo painel ou em ~1 min.

**Testes e2e e matrícula:** `criarQuestaoPublicada(email)` já cria um curso com a disciplina e matricula o dono do e-mail; `criarSimuladoPublicado(ids, dados, email)` idem; `matricular(email, cursoId)` para os demais. Sem matrícula, o aluno não vê nada (é o comportamento certo). Depois de confirmar o e-mail, o aluno cai em `/cursos/catalogo`, não no painel.

**`next dev` some no meio dos e2e no ambiente de nuvem:** é falta de memória do contêiner (OOM), não bug. Rode os e2e em lotes, reiniciando o servidor entre eles.

**Valores em reais sem `tabular-nums`.** Na fonte da interface, os números tabulares espaçam a vírgula e o ponto ("R$ 1 . 843 , 00"). Em dinheiro, use o texto normal.


**Hidratação no `<html>`.** Extensões do navegador (modo escuro, barras de rolagem) mudam `style`/`class` do `<html>` antes do React; o `layout.tsx` tem `suppressHydrationWarning` só nessa tag. Aviso de hidratação em outro elemento é bug de verdade.
