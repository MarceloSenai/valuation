-- Valuation Game · conta, partidas e rosto no banco (depois da 003). Usado pela função
-- da Vercel game/api/jogo.js. Ordem completa no SQL Editor do Supabase:
--   000_papel_app.sql → 001_contas.sql → 002_sessoes.sql → 003_rostos.sql → 004_jogo_online.sql
--
-- O que muda em relação às 001-003 (escritas para o servidor Express + serviço Python):
-- - o IP não é guardado: a coluna deixa de ser obrigatória (minimização, LGPD art. 6º, III);
-- - um e-mail pertence a uma conta só (é por ele que a entrada com o rosto acha a conta);
-- - o rosto agora é o vetor de 128 números do face-api.js, calculado no navegador
--   (modelo 'face-api-128-euclid-v2'), cifrado na função com AES-256-GCM (ROSTO_CHAVE, AAD = id
--   da conta) e comparado por distância 1:1 com a conta do e-mail informado. Nunca imagem;
-- - tentativas de entrada com o rosto erradas ficam registradas por 1 hora (hash do e-mail, nunca
--   o e-mail em claro), para limitar quem tenta adivinhar.

ALTER TABLE game_valuation.contas ALTER COLUMN ip DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS contas_email_unico
  ON game_valuation.contas (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS game_valuation.tentativas_rosto (
  chave  text NOT NULL,                      -- sha256 do e-mail em minúsculas
  em     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tentativas_rosto_chave ON game_valuation.tentativas_rosto (chave, em DESC);

GRANT SELECT, INSERT, DELETE ON game_valuation.tentativas_rosto TO game_valuation_app;
-- A função lê o rosto junto com a conta e apaga o cadastro quando a pessoa pede.
GRANT SELECT, INSERT, UPDATE, DELETE ON game_valuation.rostos TO game_valuation_app;
