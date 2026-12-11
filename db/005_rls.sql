-- Valuation Game · RLS em todas as tabelas do schema (depois da 004).
-- Aplicado no dbEngenho em 10/12/2026, junto com 000-004, numa transação só.
-- Só o papel do app passa; anon/authenticated (chaves públicas do Supabase) ficam de fora.
-- A tabela rostos já tinha RLS e política desde a 003.
ALTER TABLE game_valuation.contas ENABLE ROW LEVEL SECURITY;
CREATE POLICY contas_app ON game_valuation.contas FOR ALL TO game_valuation_app USING (true) WITH CHECK (true);
ALTER TABLE game_valuation.lancamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY lancamentos_app ON game_valuation.lancamentos FOR ALL TO game_valuation_app USING (true) WITH CHECK (true);
ALTER TABLE game_valuation.passes ENABLE ROW LEVEL SECURITY;
CREATE POLICY passes_app ON game_valuation.passes FOR ALL TO game_valuation_app USING (true) WITH CHECK (true);
ALTER TABLE game_valuation.compras ENABLE ROW LEVEL SECURITY;
CREATE POLICY compras_app ON game_valuation.compras FOR ALL TO game_valuation_app USING (true) WITH CHECK (true);
ALTER TABLE game_valuation.sessoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY sessoes_app ON game_valuation.sessoes FOR ALL TO game_valuation_app USING (true) WITH CHECK (true);
ALTER TABLE game_valuation.relatorios ENABLE ROW LEVEL SECURITY;
CREATE POLICY relatorios_app ON game_valuation.relatorios FOR ALL TO game_valuation_app USING (true) WITH CHECK (true);
ALTER TABLE game_valuation.tentativas_rosto ENABLE ROW LEVEL SECURITY;
CREATE POLICY tentativas_rosto_app ON game_valuation.tentativas_rosto FOR ALL TO game_valuation_app USING (true) WITH CHECK (true);
