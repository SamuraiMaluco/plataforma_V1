-- Personalização do Site (CMS). Só acrescenta: nenhuma tabela existente muda de
-- dado. Rollback: DROP das 5 tabelas e 2 tipos novos (os 3 valores novos do log
-- de segurança podem ficar). Ver docs/personalizacao-site.md.

ALTER TYPE "TipoEventoSeguranca" ADD VALUE 'SITE_PUBLICADO';
ALTER TYPE "TipoEventoSeguranca" ADD VALUE 'SITE_RESTAURADO';
ALTER TYPE "TipoEventoSeguranca" ADD VALUE 'MIDIA_APAGADA';

CREATE TYPE "EstadoVersaoSite" AS ENUM ('RASCUNHO', 'PUBLICADA', 'ARQUIVADA');
CREATE TYPE "TipoMidia" AS ENUM ('IMAGEM', 'VIDEO');

CREATE TABLE "versoes_site" (
    "id" UUID NOT NULL,
    "pagina" TEXT NOT NULL,
    "estado" "EstadoVersaoSite" NOT NULL,
    "numero" INTEGER NOT NULL DEFAULT 0,
    "conteudo" JSONB NOT NULL,
    "revisao" INTEGER NOT NULL DEFAULT 1,
    "nota" TEXT,
    "autorId" TEXT,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadaEm" TIMESTAMP(3) NOT NULL,
    "publicadaEm" TIMESTAMP(3),
    CONSTRAINT "versoes_site_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "versoes_site_um_rascunho_key" ON "versoes_site"("pagina") WHERE ("estado" = 'RASCUNHO');
CREATE UNIQUE INDEX "versoes_site_uma_publicada_key" ON "versoes_site"("pagina") WHERE ("estado" = 'PUBLICADA');
CREATE INDEX "versoes_site_pagina_estado_numero_idx" ON "versoes_site"("pagina", "estado", "numero");

CREATE TABLE "previas_site" (
    "id" UUID NOT NULL,
    "pagina" TEXT NOT NULL,
    "conteudo" JSONB NOT NULL,
    "tema" JSONB,
    "autorId" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "previas_site_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "previas_site_expiraEm_idx" ON "previas_site"("expiraEm");

CREATE TABLE "midias" (
    "id" UUID NOT NULL,
    "tipo" "TipoMidia" NOT NULL,
    "chave" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "largura" INTEGER,
    "altura" INTEGER,
    "variantes" JSONB,
    "nome" TEXT NOT NULL,
    "alt" TEXT NOT NULL DEFAULT '',
    "legenda" TEXT NOT NULL DEFAULT '',
    "pasta" TEXT NOT NULL DEFAULT '',
    "focoX" SMALLINT NOT NULL DEFAULT 50,
    "focoY" SMALLINT NOT NULL DEFAULT 50,
    "hash" TEXT NOT NULL,
    "autorId" TEXT,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadaEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "midias_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "midias_chave_key" ON "midias"("chave");
CREATE UNIQUE INDEX "midias_hash_key" ON "midias"("hash");
CREATE INDEX "midias_tipo_criadaEm_idx" ON "midias"("tipo", "criadaEm");
CREATE INDEX "midias_pasta_idx" ON "midias"("pasta");

CREATE TABLE "perfis_professor" (
    "usuarioId" TEXT NOT NULL,
    "formacao" TEXT NOT NULL DEFAULT '',
    "especialidades" TEXT NOT NULL DEFAULT '',
    "disciplinas" TEXT NOT NULL DEFAULT '',
    "bio" TEXT NOT NULL DEFAULT '',
    "experiencia" TEXT NOT NULL DEFAULT '',
    "redes" JSONB,
    "videoUrl" TEXT NOT NULL DEFAULT '',
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "visivelNoSite" BOOLEAN NOT NULL DEFAULT false,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "perfis_professor_pkey" PRIMARY KEY ("usuarioId")
);
CREATE INDEX "perfis_professor_visivelNoSite_ordem_idx" ON "perfis_professor"("visivelNoSite", "ordem");
ALTER TABLE "perfis_professor" ADD CONSTRAINT "perfis_professor_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "depoimentos" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "fotoMidiaId" UUID,
    "texto" TEXT NOT NULL,
    "concurso" TEXT NOT NULL DEFAULT '',
    "resultado" TEXT NOT NULL DEFAULT '',
    "videoUrl" TEXT NOT NULL DEFAULT '',
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "publicado" BOOLEAN NOT NULL DEFAULT false,
    "autorizacaoEm" TIMESTAMP(3),
    "autorizacaoComo" TEXT NOT NULL DEFAULT '',
    "autorId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "depoimentos_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "depoimentos_publicado_ordem_idx" ON "depoimentos"("publicado", "ordem");
ALTER TABLE "depoimentos" ADD CONSTRAINT "depoimentos_fotoMidiaId_fkey" FOREIGN KEY ("fotoMidiaId") REFERENCES "midias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
