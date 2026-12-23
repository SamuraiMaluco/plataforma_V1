-- Ciclo 2 (§20): origem do acesso. Só acrescenta colunas e registra, nas
-- matrículas que já existem, o acesso que NÃO é explicado pelos pedidos pagos.
-- Nenhuma matrícula muda de data nem some. Rollback: ver docs/decisoes-arquiteturais.md (DA-02).

ALTER TABLE "matriculas"
  ADD COLUMN "baseOrigem" TEXT,
  ADD COLUMN "baseInicioEm" TIMESTAMP(3),
  ADD COLUMN "baseExpiraEm" TIMESTAMP(3);

-- 1) Matrícula sem nenhum pedido pago: o acesso inteiro é anterior às vendas.
UPDATE "matriculas" m
SET "baseOrigem" = 'legado', "baseInicioEm" = m."inicioEm", "baseExpiraEm" = m."expiraEm"
WHERE NOT EXISTS (
  SELECT 1 FROM "pedidos" p
  WHERE p."usuarioId" = m."usuarioId" AND p."concursoId" = m."concursoId" AND p."status" = 'PAGO'
);

-- 2) Vitalícia sem nenhum pedido pago vitalício: a parte vitalícia não veio de pedido.
UPDATE "matriculas" m
SET "baseOrigem" = 'legado', "baseInicioEm" = m."inicioEm", "baseExpiraEm" = NULL
WHERE m."baseOrigem" IS NULL AND m."expiraEm" IS NULL AND NOT EXISTS (
  SELECT 1 FROM "pedidos" p
  WHERE p."usuarioId" = m."usuarioId" AND p."concursoId" = m."concursoId" AND p."status" = 'PAGO' AND p."acessoMeses" IS NULL
);

-- 3) Acesso que começou antes do primeiro pedido pago: havia base antes da compra.
--    Não dá para saber até quando ela ia: fica a data atual (nunca tira acesso).
--    São as linhas "legado-revisar": o admin confere (consulta em docs/auditoria.md).
UPDATE "matriculas" m
SET "baseOrigem" = 'legado-revisar', "baseInicioEm" = m."inicioEm", "baseExpiraEm" = m."expiraEm"
WHERE m."baseOrigem" IS NULL AND m."inicioEm" < (
  SELECT min(p."pagoEm") FROM "pedidos" p
  WHERE p."usuarioId" = m."usuarioId" AND p."concursoId" = m."concursoId" AND p."status" = 'PAGO'
) - INTERVAL '1 minute';
