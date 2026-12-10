-- Valuation Game · partidas e relatórios (depois da 001).
--   psql "$DATABASE_URL_OWNER" -X -v ON_ERROR_STOP=1 -1 -f db/002_sessoes.sql

-- Uma partida = 5 rodadas de negociação. decisoes guarda as escolhas (âncora, WACC/g,
-- comparáveis, notas do Berkus); relatorio guarda o veredito e as lições.
CREATE TABLE IF NOT EXISTS game_valuation.sessoes (
  id            text PRIMARY KEY,
  conta_id      text NOT NULL REFERENCES game_valuation.contas (id),
  criado_em     timestamptz NOT NULL DEFAULT now(),
  finalizado_em timestamptz,
  status        text NOT NULL DEFAULT 'rodando' CHECK (status IN ('rodando', 'fechado', 'walk', 'sem-rodada', 'erro')),
  pre_money_mi  numeric(8,3),
  diluicao_pct  numeric(5,2),
  runway_meses  int,
  credibilidade int CHECK (credibilidade BETWEEN 0 AND 3),
  decisoes      jsonb NOT NULL DEFAULT '{}'::jsonb,
  relatorio     jsonb,
  custo_usd     numeric(10,4)
);
CREATE INDEX IF NOT EXISTS sessoes_conta ON game_valuation.sessoes (conta_id, criado_em DESC);

-- Relatório completo (paywall): só é gravado/consultado com passe válido (regra no app).
CREATE TABLE IF NOT EXISTS game_valuation.relatorios (
  sessao_id     text PRIMARY KEY REFERENCES game_valuation.sessoes (id) ON DELETE CASCADE,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  sensibilidade jsonb NOT NULL DEFAULT '{}'::jsonb,
  objecoes      jsonb NOT NULL DEFAULT '[]'::jsonb,
  pdf_bytes     bytea
);

GRANT SELECT, INSERT ON game_valuation.sessoes, game_valuation.relatorios TO game_valuation_app;
GRANT UPDATE (finalizado_em, status, pre_money_mi, diluicao_pct, runway_meses, credibilidade, decisoes, relatorio, custo_usd) ON game_valuation.sessoes TO game_valuation_app;
