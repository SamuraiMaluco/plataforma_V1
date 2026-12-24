# Design system — identidade estudantil "Sala de leitura"

Status: **aplicado em todo o app (Ciclo 1)**, aguardando a revisão final do proprietário.
Fonte única: o bloco `@theme` de `apps/web/src/app/globals.css`. Nenhuma tela usa cor solta
(`[#hex]`); os únicos hex fora do tema são o e-mail (HTML de e-mail não lê CSS do site) e o
gráfico do financeiro (ver Ciclo 4).

## Conceito

A plataforma é um lugar de leitura e prática: o aluno lê um enunciado, marca uma alternativa e
recebe o comentário. A identidade parte disso: fundo escuro de "sala" (floresta), superfícies de
papel onde se lê, serifa nos textos de leitura e uma sans sóbria na interface. O elemento
memorável é a própria questão: a página inicial abre com uma questão de exemplo que dá para
responder, no lugar de números ou promessas.

## Cores (`apps/web/src/app/globals.css`, bloco `@theme`)

O app inteiro usa os **nomes semânticos** abaixo (já existiam antes do redesign; trocar o valor
num só lugar repinta todas as telas). Os nomes da identidade (`floresta`, `esmeralda`...) são
os mesmos valores e servem às peças novas.

| Nome semântico | Valor | Papel |
|---|---|---|
| `oceano` | floresta #172D28 | menu lateral, molduras escuras (nome antigo mantido para não quebrar classes) |
| `superficie` | papel #F5F3ED | fundo das páginas |
| `cartao` | #FFFFFF | folhas e cartões |
| `borda` / `borda-forte` | #E4DFD3 / #C9C1AE | divisórias / contornos de campos |
| `trilho` | #EBE7DC | trilho de barras de progresso |
| `tinta` / `apoio` / `secundario` | #172D28 / #34433E / #5E6B66 | texto principal / forte / de apoio |
| `foco` / `foco-escuro` / `foco-claro` | esmeralda #275C49 / #1D4637 / #E5EEE8 | ação, link, anel de foco, item atual |
| `acerto` / `acerto-claro` | #16704A / #E4F1E9 | resposta certa (sempre com ✓) |
| `erro` / `erro-claro` | #B3261E / #F9E8E6 | resposta errada, erro de formulário (sempre com texto/risco) |
| `rascunho` / `rascunho-claro` | #8A6A2E / #F5EDDB | rascunho, pendência, lacuna |
| `hover` | #EFECE4 | hover de linhas e botões discretos |
| `desligado` | #8B938F | item sem uso (sempre acompanhado de texto) |
| `tinta-texto` / `tinta-apoio` | #DFE6E1 / #B9C7C0 | texto sobre o fundo escuro |

| Token | Hex | Uso |
|---|---|---|
| `floresta` | #172D28 | texto principal; fundos escuros (topo, faixas) |
| `floresta-2` | #1F3A33 | superfície sobre a floresta (rodapé) |
| `esmeralda` | #275C49 | ação: botões, links, alternativa correta |
| `esmeralda-escuro` | #1D4637 | hover da ação |
| `esmeralda-claro` | #E5EEE8 | fundo de hover/seleção suave |
| `dourado` | #DAB77A | destaque e conquista, **só sobre fundo escuro** |
| `dourado-escuro` | #8A6A2E | dourado para texto sobre fundo claro |
| `papel` | #F5F3ED | superfícies de leitura (enunciado, nota, seção) |
| `papel-borda` | #E4DFD3 | divisórias sobre branco e papel |
| `apoio-estudo` | #5E6B66 | texto de apoio sobre branco/papel |
| `sobre-escuro` | #EFEADF | texto sobre floresta |
| `apoio-escuro` | #B9C7C0 | texto de apoio sobre floresta |
| `correcao` | #B3261E | resposta errada — sempre com ✕/risco, nunca só a cor |

Contraste (WCAG 2.x, conferido):

| Texto | Fundo | Razão |
|---|---|---|
| floresta | papel | 13,1:1 |
| esmeralda | papel | 7,0:1 |
| branco | esmeralda | 7,7:1 |
| dourado | floresta | 7,6:1 |
| sobre-escuro | floresta | 12,1:1 |
| apoio-escuro | floresta | 8,3:1 |
| apoio-estudo | papel | 5,0:1 |
| correcao | papel | 5,9:1 |
| dourado-escuro | papel | 4,5:1 |
| dourado | papel | **1,7:1 — proibido para texto** |

## Tipografia

- **Interface** — Instrument Sans (variável), `font-interface`: navegação, botões, rótulos, textos curtos.
- **Leitura e títulos** — Source Serif 4 (variável, com eixo de tamanho óptico), `font-editorial`:
  títulos de seção, nome do curso, preço, enunciados e alternativas.
- Pacotes: `@fontsource-variable/instrument-sans` (adicionado neste ciclo) e
  `@fontsource-variable/source-serif-4` (já existia, agora com o eixo de tamanho óptico), importados
  uma vez em `app/layout.tsx`. A Bricolage Grotesque (identidade anterior) saiu das dependências.
- `h1` (título de página) é serifado em todo o app; `h2` e o resto da interface ficam na sans.
- Escala usada: título principal `clamp(40px, 5.6vw, 60px)`; títulos de seção `clamp(30px, 3.6vw, 40px)`;
  enunciado 19–20px; corpo 16–19px com entrelinha 1,6; apoio 14–15px.
- Regras: sem caixa-alta em rótulos; sem destacar uma palavra só no título; linhas até ~65 caracteres.

## Componentes

- `Botao` / `BotaoLink` (`components/ui.tsx`): `primario` (esmeralda), `secundario` (contorno),
  `texto`; e, só sobre fundo escuro, `destaque` (dourado) e `contorno-escuro`.
- `Campo`, `Seletor`, `AreaTexto` (`components/ui.tsx`): rótulo ligado, erro/dica com
  `aria-describedby`, alvo de 44px. Todo `<select>` tem `max-width: 100%` (opção comprida não
  alarga a página no celular).
- `Selo`, `Aviso` (erro/sucesso), `Cartao`; no admin, `CabecalhoSecao`, `EstadoVazio`, `BotaoApagar`
  (`components/admin.tsx`).
- `Marca` — seis bolinhas; `claro` para fundo escuro (destaque dourado), sem `claro` no fundo claro
  (destaque esmeralda).
- `Bolinha` (`components/bolinha.tsx`) — indicador de progresso do cartão-resposta (cheia, parcial,
  rascunho, errada, vazia), com as cores do tema.
- `ConteudoCurso` (aula) — índice do curso com módulos, aulas assistidas e aula atual.
- `QuestaoAmostra` (`app/questao-amostra.tsx`) — questão de exemplo da página inicial. É conteúdo fixo
  no código, **não** sai do banco; as questões reais continuam corrigidas só no servidor.
- Bolinha de alternativa: vazia (contorno) → marcada (preenchida floresta) → correta (esmeralda com ✓)
  / errada (contorno vermelho e texto riscado). Estado nunca indicado só pela cor.
- Raio: cartões de leitura 18–22px; a questão de exemplo usa canto inferior esquerdo menor (6px),
  lembrando uma folha. Botões em pílula.

## Regras de uso

1. Nenhum número, depoimento, avaliação ou parceiro inventado. Cursos, preços e contagens vêm do banco
   (`cursosAVenda()`); contagens zeradas não aparecem.
2. Dourado sobre claro só como `dourado-escuro`.
3. Movimento só em resposta a ação do aluno (marcar, responder); `prefers-reduced-motion` é respeitado
   globalmente.
4. Alvos de toque com pelo menos 44px de altura nos links de navegação; foco visível (contorno de 3px).
5. Sem cartões em excesso: listas de cursos são linhas editoriais com divisórias.
6. Nada de cor solta (`bg-[#...]`) em componente: se faltar um tom, ele entra no `@theme` com nome.
7. Grade que vira uma coluna no celular usa `grid-cols-[minmax(0,1fr)]` como base (sem isso a coluna
   automática cresce com o conteúdo e a página ganha rolagem lateral).

## Verificação feita (Ciclo 1)

31 telas (públicas, aluno e admin) × 6 larguras (360, 390, 768, 1024, 1440, 1920): sem rolagem
lateral, sem erro de página. Script de captura fora do repositório (ambiente da sessão); os testes
e2e continuam sendo a verificação automatizada do projeto.

## Identidade configurável (Personalização do Site)

A página inicial aplica o tema publicado como variáveis CSS no elemento `.site` (`variaveisDoTema`,
`packages/validators/src/site/tema.ts`): os tokens `esmeralda`/`foco`, `dourado`, `floresta`/`oceano`,
`papel`/`superficie`, `tinta` e os derivados são sobrescritos só ali, mais `--site-raio`, `--site-raio-botao`,
`--site-sombra`, `--site-largura`, `--site-escala`, `--site-fonte-titulo` e `--site-fonte-corpo` (classes
`.site-h1`, `.site-h2`, `.site-cartao`, `.site-botao` em `globals.css`). Com o tema padrão, os valores são
exatamente os desta página (teste em `site.test.ts`). Cor nova só entra com contraste ≥ 4,5:1 nas combinações
usadas. O painel e a área do aluno não mudam com o tema.

## Pendências conhecidas

- Menu do aluno no celular: barra horizontal com rolagem (os itens do fim ficam fora da tela até
  rolar). Funciona e é acessível por teclado, mas vale avaliar um menu inferior fixo.
- Nome e logotipo definitivos dependem do proprietário (hoje "[Nome]", ver `lib/marca.ts`).
