-- Valuation Game · schema game_valuation no dbEngenho (Supabase, ref eozmcxklolqpxfbnovzw).
-- Espelha o padrão do Enxame (schema previsor, db/001-003): contas anônimas por navegador,
-- extrato idempotente por ref, compras pelo Asaas, role de app com grants mínimos.
-- Rodar uma vez, como dono do banco, numa transação:
--   psql "$DATABASE_URL_OWNER" -X -v ON_ERROR_STOP=1 -1 -f db/001_contas.sql
-- NÃO aplicado ainda (sem DATABASE_URL_OWNER neste ambiente): aplicar pelo SQL Editor
-- do painel do Supabase ou via psql quando a conexão estiver disponível.

CREATE SCHEMA IF NOT EXISTS game_valuation;

-- Uma conta anônima por navegador (id aleatório do cookie). CPF/nome ficam só no Asaas.
CREATE TABLE IF NOT EXISTS game_valuation.contas (
  id             text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{24}$'),
  email          text,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  ip             inet NOT NULL,
  saldo          bigint NOT NULL DEFAULT 0 CHECK (saldo >= 0),
  asaas_cliente  text
);

-- Extrato. ref única torna cada lançamento idempotente:
--   bonus:<conta> · partida:<sessao> · compra:<id> · expiracao:<conta>:<chave> · ajuste:<motivo>
-- 1ª partida grátis por conta; créditos grátis expiram em 14 dias (regra do Enxame).
CREATE TABLE IF NOT EXISTS game_valuation.lancamentos (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conta_id    text NOT NULL REFERENCES game_valuation.contas (id),
  criado_em   timestamptz NOT NULL DEFAULT now(),
  tipo        text NOT NULL CHECK (tipo IN ('bonus', 'partida', 'melhorar', 'compra', 'ajuste')),
  creditos    bigint NOT NULL,
  saldo_apos  bigint NOT NULL CHECK (saldo_apos >= 0),
  ref         text UNIQUE,
  detalhe     text
);
CREATE INDEX IF NOT EXISTS lancamentos_conta ON game_valuation.lancamentos (conta_id, id DESC);

-- Passes (padrão creditos.ts do Enxame): quantos usos a compra cria (0 = ilimitado por 30 dias, o Pro).
CREATE TABLE IF NOT EXISTS game_valuation.passes (
  id          text PRIMARY KEY,
  conta_id    text NOT NULL REFERENCES game_valuation.contas (id),
  criado_em   timestamptz NOT NULL DEFAULT now(),
  plano       text NOT NULL CHECK (plano IN ('rapida', 'padrao', 'completa', 'pacote5', 'pro')),
  tamanho     text NOT NULL,
  restantes   int CHECK (restantes IS NULL OR restantes >= 0),
  expira_em   timestamptz NOT NULL,
  compra_id   uuid
);
CREATE INDEX IF NOT EXISTS passes_conta ON game_valuation.passes (conta_id, expira_em DESC);

-- Compras pelo Asaas (PIX/cartão). Preços: R$ 9,90 / 19,90 / 39,90; pacote 5 R$ 79,90; Pro R$ 49,90/mês.
CREATE TABLE IF NOT EXISTS game_valuation.compras (
  id               uuid PRIMARY KEY,
  conta_id         text NOT NULL REFERENCES game_valuation.contas (id),
  criado_em        timestamptz NOT NULL DEFAULT now(),
  pacote           text NOT NULL,
  creditos         int  NOT NULL CHECK (creditos > 0),
  centavos         int  NOT NULL CHECK (centavos > 0),
  forma            text NOT NULL CHECK (forma IN ('PIX', 'CARTAO')),
  asaas_pagamento  text UNIQUE,
  status           text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'paga')),
  paga_em          timestamptz
);
CREATE INDEX IF NOT EXISTS compras_conta ON game_valuation.compras (conta_id, criado_em DESC);

GRANT SELECT, INSERT ON game_valuation.contas, game_valuation.lancamentos, game_valuation.passes, game_valuation.compras TO game_valuation_app;
GRANT UPDATE (saldo, asaas_cliente, email) ON game_valuation.contas TO game_valuation_app;
GRANT UPDATE (restantes) ON game_valuation.passes TO game_valuation_app;
GRANT UPDATE (asaas_pagamento, status, paga_em) ON game_valuation.compras TO game_valuation_app;
