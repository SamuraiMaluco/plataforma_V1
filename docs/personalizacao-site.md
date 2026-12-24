# Personalização do Site (Admin › Site)

Central para o admin montar a **página inicial** e a **identidade visual** sem código e sem novo deploy:
seções modulares, mídias, professores, depoimentos, indicadores, campanhas, prévia em várias telas,
rascunho, publicação e histórico com restauração. Feita em dez/2026 (missão "Modernização da
plataforma_V1"). Decisões em `docs/decisoes-arquiteturais.md` (DA-07 e DA-08).

## Como usar (admin)

1. **Admin › Site › Página inicial.** À esquerda, as seções na ordem da página; no centro, a prévia; à
   direita, os ajustes da seção escolhida (abas Conteúdo e Aparência). No celular, as três partes viram abas
   (Seções · Editar · Prévia).
   - **+ Adicionar** abre o catálogo de seções (a nova entra depois da selecionada).
   - Reordene **arrastando** ou com **↑ ↓** (estes funcionam no celular e pelo teclado).
   - **Visível** esconde a seção do site sem apagá-la. **Duplicar** cria uma cópia. **Remover** pede confirmação.
   - **Busca e compartilhamento (SEO)**: título da aba, descrição e imagem do link compartilhado.
2. **Prévia**: Celular (390 px), Tablet (768), Computador (1280) e Tela larga (1920); "Ampliar" abre em
   tela cheia. É o mesmo código da página pública, com o conteúdo ainda não salvo. Ela avisa (em caixa
   tracejada) o que **não apareceria** no site: indicador sem números, campanha fora do período, vitrine
   sem cursos, depoimentos sem autorização etc.
3. **Salvar rascunho** (ou Ctrl+S) guarda sem mudar o site. **Publicar…** pede confirmação (com nota
   opcional) e vale na próxima visita. Erros de preenchimento aparecem no campo e numa lista
   ("N campos precisam de ajuste"); com erro, não salva nem publica.
4. **Identidade visual**: nome, logotipo, favicon, 5 cores (contraste conferido: combinação abaixo de
   4,5:1 não salva), tipografia, tamanho dos textos, cantos, botões, cartões, sombras, largura, decoração,
   animações, cabeçalho (links, "Entrar", botão, fixo) e rodapé. "Voltar ao original" restaura a
   identidade "Sala de leitura". Também tem rascunho, prévia e publicação.
5. **Mídias**: enviar (arrastar ou escolher), buscar, filtrar por tipo/pasta/uso, descrever (nome, texto
   alternativo, legenda, pasta), escolher o **ponto de foco** (o que fica à vista quando a imagem é
   recortada), ver **onde está sendo usada**, **trocar por outra** e **apagar** (bloqueado se estiver no
   rascunho, na versão publicada ou num depoimento: a tela mostra onde e oferece a troca).
6. **Professores**: apresentação de cada pessoa da equipe (formação, especialidades, disciplinas, biografia,
   experiência, redes, vídeo, ordem, "Mostrar no site"). Foto = a do perfil da equipe; cursos = autoria dos
   cursos publicados.
7. **Depoimentos**: só vão ao site **publicados e com a autorização de divulgação registrada** (data e
   como foi). Nunca cadastrar depoimento inventado.
8. **Histórico**: cada publicação vira uma versão (as 50 mais recentes por página). "Ver" abre a prévia da
   versão; "Restaurar…" a traz de volta **para o rascunho** (o site só muda ao publicar).

## Tipos de seção (17)

| Grupo | Tipo | O que mostra / regras |
|---|---|---|
| Destaques | Banner principal (`hero`) | Título, subtítulo, descrição, até 2 botões; ao lado: **questão demonstrativa** (a original), imagem/vídeo, ou texto em 2 colunas; centralizado; fundo com imagem/vídeo (escurecido para contraste), gradiente, altura, lado. O primeiro banner é o único `h1` da página. |
| Destaques | Indicadores e aprovações (`indicadores`) | Cartões, barras ou evolução (colunas). **Exige período e origem/metodologia** quando há número; sem números, não aparece. Contadores animados opcionais (respeitam "reduzir movimento"); leitores de tela recebem o valor final e uma tabela. |
| Destaques | Banners e campanhas (`campanha`) | Banner único ou carrossel, início/fim no horário de Brasília (aparece e some sozinho, conferido a cada visita), contagem regressiva até o fim. Só texto, imagem e link: **não muda preço nem pagamento**. |
| Cursos e pessoas | Vitrine de cursos (`vitrine`) | Do catálogo real (`cursosAVenda`): ordem do catálogo, mais novos, escolhidos à mão, gratuitos, mais vendidos (**só pedidos PAGOS**; sem venda, a seção não aparece) ou de uma matéria. Lista, grade ou carrossel; mostrar ou não preço, acesso, conteúdo e professor. Preço e acesso vêm do curso (nada duplicado). Botão leva a `/cadastro?curso=…` (o mesmo fluxo de antes). Promoção não existe na plataforma, então não há modo de promoção. |
| Cursos e pessoas | Professores (`professores`) | Todos os visíveis ou escolhidos à mão; cartões, grade, lista ou carrossel. |
| Cursos e pessoas | Depoimentos (`depoimentos`) | Todos os publicados ou escolhidos; cartões, lista ou carrossel. |
| Conteúdo | Texto (`texto`) | Texto formatado (o editor das anotações). |
| Conteúdo | Imagem ou vídeo (`midia`) | Imagem, vídeo enviado ou YouTube/Vimeo; proporção; legenda. |
| Conteúdo | Texto com imagem ou vídeo (`textoMidia`) | Lado escolhido, botões. |
| Conteúdo | Galeria (`galeria`) | Grade (2/3/4 colunas) ou carrossel, recorte com ponto de foco. |
| Conteúdo | Cartões, diferenciais e ícones (`cartoes`) | Cartões, ícones ou lista; 16 ícones desenhados no código; link opcional. |
| Conteúdo | Como é estudar (`recursos`) | A seção original com as ilustrações da interface. |
| Contato e chamadas | Perguntas frequentes (`perguntas`) | Abrem com um toque (`details`, sem JS). |
| Contato e chamadas | Chamada para ação (`chamada`) | Faixa com título e botões. |
| Contato e chamadas | Redes sociais (`redes`) | Links (texto, sem logotipos de marca). |
| Contato e chamadas | Contato (`contato`) | E-mail, telefone, WhatsApp (link wa.me), endereço, horário; só o preenchido. |
| Estrutura | Divisor (`divisor`) | Linha, bolinhas do cartão-resposta ou espaço. |

Toda seção tem a **aparência** comum: fundo (branco, papel, escuro, cor de ação), espaço, largura e âncora
(para links `#…`, sem repetir).

## Arquitetura

```text
packages/validators/src/site/
  campos.ts    DSL de campos: texto, rico, link, videoUrl, midia, escolha, liga, numero, data, referencias, lista.
               Cada campo gera: validação estrita (salvar), leitura tolerante (mostrar), tipo TS e formulário.
  secoes.ts    TIPOS_SECAO (registro dos 17 tipos), aparência comum, lerDocumento (tolerante), validarDocumento (estrito).
  tema.ts      temaSchema (contraste WCAG no servidor), TEMA_PADRAO (= identidade atual), variaveisDoTema → CSS vars.
  links.ts     hrefSeguro (só /caminho, #âncora, https, mailto, tel), urlVideoIncorporavel (YouTube/Vimeo, https).
  cadastros.ts mídias (limites, tipoDeVideo), professores, depoimentos, agendamento (horário de Brasília).
  padrao.ts    DOCUMENTO_PADRAO = a página inicial de antes, em seções.
packages/db/src/site.ts      rascunho (revisão otimista), publicar, restaurar, histórico, prévias; trava por página.
apps/web/src/lib/site.ts     sitePublicado() em cache (etiqueta "site" + "catalogo"); resolverDados(); urlMidia.
apps/web/src/lib/midias.ts   sharp (otimização, variantes), dedupe por hash, usos, apagar, trocar.
apps/web/src/site/           RENDERIZADOR COMPARTILHADO: pagina.tsx, registro.tsx, secoes/*, base.tsx, rico.tsx…
apps/web/src/site/editor/    editor (client): editor-pagina, editor-tema, formulario (gerado), biblioteca, previa…
apps/web/src/app/(app)/admin/site/   páginas do admin + Server Actions (acoes.ts, acoes-cadastros.ts)
apps/web/src/app/(previa)/admin/site/previa  prévia (iframe da mesma origem)
apps/web/src/app/api/site/midias     envio de mídias (fora de /admin: o proxy guardaria o corpo na memória)
apps/web/src/app/midia/[chave]       mídia pública (só chaves cadastradas; Range para vídeo; cache imutável)
```

**Fluxo da página pública:** `app/page.tsx` → `sitePublicado()` (cache) → versão publicada de `inicio` e
`global` (ou o padrão) → `resolverDados` (mídias, cursos, professores, depoimentos) → `PaginaSite`. As
campanhas são filtradas pelo horário da visita (fora do cache). Publicar chama `updateTag("site")`.

### Como criar um tipo de seção novo

1. Em `packages/validators/src/site/secoes.ts`, acrescente a entrada em `TIPOS_SECAO` (nome, descrição,
   grupo, `campos`, `inicial`, e `validar` se houver regra entre campos).
2. Crie o componente em `apps/web/src/site/secoes/` (recebe `secao`, `ctx`, `tom`, `nivel`; use `Moldura`
   e as peças de `base.tsx`) e acrescente **uma linha** em `site/registro.tsx`.

O formulário do editor, a validação no servidor, a leitura tolerante e a prévia saem sozinhos. O TypeScript
acusa se o registro esquecer um tipo. Documentos antigos continuam válidos: campo novo entra com o padrão;
tipo desconhecido é ignorado (nunca quebra a página). Se um campo mudar de **sentido**, suba
`VERSAO_FORMATO` e migre em `lerDocumento`.

## Banco (migração `20261223000000_personalizacao_site`, só acrescenta)

- `versoes_site` (pagina, estado RASCUNHO/PUBLICADA/ARQUIVADA, numero, conteudo JSON, revisao, nota, autor):
  índices únicos parciais = **um rascunho e uma publicada por página**.
- `previas_site` (conteúdo não salvo, vence em 2 h, só o autor abre).
- `midias` (chave do arquivo, tipo, mime, bytes, dimensões, variantes, nome, alt, legenda, pasta, foco, hash único).
- `perfis_professor` (1:1 com o usuário, cascade), `depoimentos` (foto → mídia, `Restrict`).
- `TipoEventoSeguranca` + `SITE_PUBLICADO`, `SITE_RESTAURADO`, `MIDIA_APAGADA` (log de auditoria).
- Rollback: `DROP` das 5 tabelas e dos 2 tipos novos (os valores novos do enum podem ficar). Nenhum dado existente muda.

## Mídias

- Imagem: JPG/PNG/WebP até 10 MB (conferida pelos bytes do começo; **SVG recusado**, pode ter script).
  Reprocessada com **sharp**: girada pela orientação, **sem metadados** (GPS etc.), até 2400 px, WebP com
  **transparência preservada**, versões de 480/960/1600 px para `srcset`. Limite de pixels contra "bombas".
- Vídeo: MP4/WebM até 80 MB, **gravado em disco enquanto chega** (nunca inteiro na memória), formato
  conferido pelos bytes; QuickTime (.mov) recusado (não toca em todo navegador). YouTube/Vimeo por link.
- Mesmo arquivo enviado de novo = a mesma mídia (hash SHA-256). Nada de mídia no banco: arquivos no
  armazenamento (`ARQUIVOS_DIR`, o Volume do Railway, o mesmo dos PDFs). Nenhum serviço pago.
- Rota pública `/midia/<chave>` só serve chaves cadastradas na tabela (PDF de aula não sai por ali),
  `Cache-Control: immutable` (a chave muda a cada envio) e `Range` (206) para vídeo.

## Segurança

- Admin conferido no proxy (`/admin/site` em `SO_ADMIN`: professor e aluno recebem 404), em cada página
  (`exigirAdmin`) e em cada Server Action/rota (`exigirAdminNaAcao`, sessão + papel na rota de envio).
- Tudo validado **no servidor** (o que a tela valida é conforto). Sem HTML/CSS/JS livre: texto vira texto,
  texto formatado é o JSON do editor limpo pela lista das anotações e desenhado como React (sem
  `innerHTML`), links só `/`, `#`, `https`, `mailto`, `tel` (nada de `javascript:` ou `data:`), vídeo só
  YouTube/Vimeo montado pelo servidor, cores só `#rrggbb` com contraste, demais estilos só valores de listas.
- Envio de mídia: origem conferida (outro site com a sessão do admin = 403), tamanho e formato pelos bytes.
- Rascunho nunca chega ao público: a página pública só lê a versão publicada; a prévia exige admin e é do autor.
- Duas abas não se sobrescrevem: revisão otimista ("outra aba salvou… recarregue").
- CSP: `frame-src` ganhou `'self'` (prévia) e `player.vimeo.com`; só `/admin/site/previa` aceita ser
  emoldurada, e só pelo próprio site (`frame-ancestors 'self'`).
- Log: publicação, restauração e mídia apagada em Admin › Segurança; cada versão guarda quem publicou.

## Desempenho, SEO e acessibilidade

- Página pública em cache até a próxima publicação (ou mudança de curso/professor); o editor não pesa nela
  (código do editor só no admin). JS no visitante: só carrossel, contagem, contadores e a questão demonstrativa.
- Imagens com largura/altura reais (sem pulo de layout), `srcset`, `loading="lazy"` (exceto o topo, com
  `fetchpriority="high"`), iframes de vídeo com `loading="lazy"`.
- SEO configurável (título, descrição, imagem Open Graph), canônico `/`, um único `h1`, títulos de seção `h2`.
- "Pular para o conteúdo", foco visível, alvos ≥ 44 px, menu do celular sem JS, contraste conferido,
  texto alternativo por mídia (o editor avisa se faltar), "reduzir movimento" respeitado (vídeo de fundo
  some, contadores não animam), palavra longa quebra em vez de alargar a página (sem `overflow: hidden` global).

## Limitações conhecidas

- Só a **página inicial** é montada por seções (a arquitetura aceita outras páginas: `pagina` é um texto;
  falta a rota e o item no editor). O cabeçalho/rodapé configuráveis valem na página inicial; as demais
  páginas públicas seguem com a marca fixa.
- Vídeo enviado não tem miniatura nem dimensões (sem ffmpeg no servidor); toca com `preload="metadata"`.
- Sem recorte de imagem no navegador: o recorte é pela proporção da seção + ponto de foco.
- Mídia de rascunho fica acessível a quem souber a chave (uuid aleatório, não adivinhável).
- Favicon enviado vale na página inicial (as outras páginas usam o ícone padrão).
- "Promoção" na vitrine não existe porque a plataforma não tem preço promocional.
