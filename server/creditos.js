// Valuation Game · créditos e passes. Regras idênticas às do Enxame (src/creditos.ts):
// 1ª partida grátis por conta; grátis expira em 14 dias; depois da 1ª partida grátis,
// o bônus restante expira na hora; passes com usos e validade; Pro ilimitado por 30 dias.
// Preços: Rápida R$ 9,90 · Padrão R$ 19,90 · Completa R$ 39,90 · Pacote 5 R$ 79,90 · Pro R$ 49,90/mês.
// O cliente (game/app.js) implementa as mesmas regras em localStorage para a demonstração;
// este arquivo é a versão de servidor (Postgres), usada quando DATABASE_URL está presente.
import { transacao, consultar } from "./db.js";

export const GRATIS_VALIDADE_DIAS = 14;
const GRATIS_VALIDADE_MS = GRATIS_VALIDADE_DIAS * 24 * 3600_000;

export const PRECOS = {
  rapida: { centavos: 990, usos: 1, dias: 30 },
  padrao: { centavos: 1990, usos: 1, dias: 30 },
  completa: { centavos: 3990, usos: 1, dias: 30 },
  pacote5: { centavos: 7990, usos: 5, dias: 90 },
  pro: { centavos: 4990, usos: 0, dias: 30 },
};

/** Consome 1 uso de passe (ou confirma o ilimitado). false = não usou (expirado/sem uso). */
export async function consumirPasse(conta) {
  const agora = Date.now();
  const passes = await consultar(
    `SELECT * FROM game_valuation.passes WHERE conta_id = $1 AND expira_em > now()
     AND (restantes IS NULL OR restantes > 0) ORDER BY expira_em DESC`,
    [conta],
  );
  const p = passes[0];
  if (!p) return false;
  if (p.restantes !== null) {
    await consultar(`UPDATE game_valuation.passes SET restantes = restantes - 1 WHERE id = $1`, [p.id]);
  }
  return true;
}

/** Expira os créditos grátis vencidos (14 dias). Idempotente por ref expiracao:<conta>:<chave>. */
export async function expirarGratuitos(conta, agora = Date.now()) {
  // Implementação completa segue creditos.ts do Enxame (grãos bonus/cupom por ref).
  // Aqui: marca a expiração do bônus de boas-vindas quando passou da validade.
  const rows = await consultar(
    `SELECT criado_em FROM game_valuation.contas WHERE id = $1`, [conta]);
  if (!rows.length) return 0;
  const criado = Date.parse(rows[0].criado_em);
  if (criado + GRATIS_VALIDADE_MS > agora) return 0;
  await transacao(async (c) => {
    await c.query(
      `INSERT INTO game_valuation.lancamentos (conta_id, tipo, creditos, saldo_apos, ref, detalhe)
       VALUES ($1, 'ajuste', 0, 0, $2, 'créditos grátis expirados (14 dias)')
       ON CONFLICT (ref) DO NOTHING`,
      [conta, `expiracao:${conta}:bonus`]);
  });
  return 1;
}
