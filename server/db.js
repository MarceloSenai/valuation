// Valuation Game · acesso ao dbEngenho (schema game_valuation).
// Espelha src/db.ts do Enxame: pg Pool com DATABASE_URL, sem DATABASE_URL o servidor
// segue com o jogo em modo demonstração (conta local, sem persistência no banco).
import pg from "pg";

const url = process.env.DATABASE_URL;
const pool = url
  ? new pg.Pool({ connectionString: url, max: 4, ssl: url.includes("sslmode=disable") ? false : { rejectUnauthorized: false } })
  : null;
pool?.on("error", (e) => console.error("[db] conexão:", e.message));

export const bancoLigado = () => Boolean(pool);

export async function transacao(fn) {
  if (!pool) throw new Error("banco desligado");
  const c = await pool.connect();
  try { await c.query("BEGIN"); const r = await fn(c); await c.query("COMMIT"); return r; }
  catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; }
  finally { c.release(); }
}

export async function consultar(sql, params = []) {
  if (!pool) throw new Error("banco desligado");
  return (await pool.query(sql, params)).rows;
}
