-- Valuation Game · papel que o app usa para conectar (rodar ANTES da 001).
-- As migrações 001-004 dão permissões a game_valuation_app; sem o papel elas falham.
-- A senha NÃO fica no repositório (ele é público): defina no SQL Editor do Supabase,
-- trocando o texto entre aspas, e use-a só na variável DATABASE_URL da Vercel:
--   ALTER ROLE game_valuation_app PASSWORD '<senha forte gerada por você>';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'game_valuation_app') THEN
    CREATE ROLE game_valuation_app LOGIN NOINHERIT;
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS game_valuation;
GRANT USAGE ON SCHEMA game_valuation TO game_valuation_app;
