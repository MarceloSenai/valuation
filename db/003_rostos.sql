-- Valuation Game · entrar com o rosto (depois da 001). Espelha previsor.rostos (db/004_rosto.sql).
-- LGPD art. 11 (dado biométrico): só o embedding, cifrado com AES-256-GCM no app (chave em
-- ROSTO_CHAVE, id da conta como AAD). Nunca imagem. O titular apaga na hora: por isso o app tem DELETE.
-- Diferença para o Enxame: aqui o embedding do servidor é de 512 dimensões (uniface, como no
-- Enxame); o cliente de demonstração usa face-api.js (128 dimensões) e, em produção, o vetor
-- de 128 é enviado ao serviço `rosto`, que devolve o de 512 — ou o serviço passa a aceitar
-- o modelo do cliente. Trocar de modelo exige recadastro (campo `modelo`).
--   psql "$DATABASE_URL_OWNER" -X -v ON_ERROR_STOP=1 -1 -f db/003_rostos.sql

CREATE TABLE IF NOT EXISTS game_valuation.rostos (
  conta_id          text PRIMARY KEY REFERENCES game_valuation.contas (id) ON DELETE CASCADE,
  embedding         bytea NOT NULL,          -- iv(12) ‖ tag(16) ‖ cifra(512 float32)
  modelo            text NOT NULL,           -- ex.: hyperface_ir_50; trocar de modelo exige recadastro
  consentimento_em  timestamptz NOT NULL,
  termo_versao      text NOT NULL,
  criado_em         timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON game_valuation.rostos TO game_valuation_app;

-- RLS: o app conecta como game_valuation_app (DATABASE_URL); a tabela de rostos fica
-- protegida contra leitura por qualquer outro role. (No Enxame, `rostos` não tinha RLS —
-- aqui já nasce com ela.)
ALTER TABLE game_valuation.rostos ENABLE ROW LEVEL SECURITY;
CREATE POLICY rostos_app ON game_valuation.rostos
  FOR ALL TO game_valuation_app USING (true) WITH CHECK (true);
