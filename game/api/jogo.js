// Valuation Game · função da Vercel (POST /api/jogo): conta, partidas e rosto no banco.
// Uma função só, com o campo "acao" no corpo, para não multiplicar partidas a frio.
//
// Variáveis de ambiente (só na Vercel; o repositório é público):
//   DATABASE_URL  conexão do papel game_valuation_app (pooler do Supabase, modo transação)
//   ROSTO_CHAVE   32 bytes em hex (64 caracteres) ou base64; sem ela, o rosto fica só no navegador
// Sem DATABASE_URL a função responde {banco:false} e o jogo segue no modo local de sempre.
//
// Segurança, do jeito que é (documentado, não acidental):
// - A conta é identificada pelo id aleatório de 24 caracteres que o navegador guarda: quem tem o
//   id é o dono. O id só sai daqui para quem confirmar e-mail + rosto.
// - O vetor do rosto é calculado no navegador. Não há prova de vida no servidor: uma foto boa da
//   pessoa, somada ao e-mail dela, abre a conta dela (que guarda só histórico de jogo).
// - Entrada 1:1: compara com o rosto da conta daquele e-mail, nunca com todos. 5 erros por e-mail
//   por hora bloqueiam novas tentativas.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import pg from "pg";

export const MODELO = "face-api-128-euclid-v2";
export const DIM = 128;
export const LIMIAR = 0.5; // mesmo DIST_LIMIAR do navegador
export const MAX_FALHAS = 5;
const ID_OK = /^[A-Za-z0-9_-]{24}$/;
const EMAIL_OK = /^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,24}$/;
const STATUS_OK = new Set(["fechado", "walk", "sem-rodada"]);

// ---------------------------------------------------------------- cifra do rosto
export function lerChave(t = process.env.ROSTO_CHAVE) {
  t = (t ?? "").trim();
  if (!t) return null;
  if (/^[0-9a-f]{64}$/i.test(t)) return Buffer.from(t, "hex");
  const b = Buffer.from(t, "base64");
  return b.length === 32 ? b : null;
}
export function cifrar(vetor, conta, chave) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  c.setAAD(Buffer.from(conta));
  const claro = Buffer.from(vetor.buffer, vetor.byteOffset, vetor.byteLength);
  const ct = Buffer.concat([c.update(claro), c.final()]);
  claro.fill(0);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}
export function decifrar(dados, conta, chave) {
  const d = createDecipheriv("aes-256-gcm", chave, dados.subarray(0, 12));
  d.setAAD(Buffer.from(conta));
  d.setAuthTag(dados.subarray(12, 28));
  const claro = Buffer.concat([d.update(dados.subarray(28)), d.final()]);
  if (claro.length !== DIM * 4) throw new Error("tamanho inesperado");
  const v = new Float32Array(new Uint8Array(claro).buffer);
  claro.fill(0);
  return v;
}
export const distancia = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); };

function vetorDe(x) {
  if (!Array.isArray(x) || x.length !== DIM) return null;
  const v = new Float32Array(DIM);
  for (let i = 0; i < DIM; i++) {
    const n = x[i];
    if (typeof n !== "number" || !Number.isFinite(n) || Math.abs(n) > 1) return null;
    v[i] = n;
  }
  return v;
}
const emailDe = (x) => (typeof x === "string" && EMAIL_OK.test(x.trim()) ? x.trim() : null);
const idDe = (x) => (typeof x === "string" && ID_OK.test(x) ? x : null);
const hashEmail = (e) => createHash("sha256").update(e.toLowerCase()).digest("hex");
const num = (x, min, max) => (typeof x === "number" && Number.isFinite(x) && x >= min && x <= max ? x : null);

async function partidasDe(q, conta) {
  const r = await q(
    `SELECT id, finalizado_em, status, pre_money_mi, diluicao_pct, runway_meses, credibilidade
       FROM game_valuation.sessoes WHERE conta_id = $1 ORDER BY criado_em DESC LIMIT 100`, [conta]);
  return r.reverse().map((l) => ({
    id: l.id, em: l.finalizado_em, status: l.status,
    pre: l.pre_money_mi == null ? null : Number(l.pre_money_mi),
    dil: l.diluicao_pct == null ? null : Number(l.diluicao_pct),
    runway: l.runway_meses, cred: l.credibilidade,
  }));
}

// ---------------------------------------------------------------- ações
// q(sql, params) → linhas. Separado do pg para os testes passarem um banco falso.
export async function tratar(acao, c, q, chave) {
  switch (acao) {
    case "estado":
      return { banco: true, rosto: Boolean(chave), modelo: MODELO };

    case "conta": {
      const id = idDe(c.id); if (!id) return { status: 400, erro: "conta inválida" };
      const email = c.email == null ? null : emailDe(c.email);
      if (c.email != null && !email) return { status: 400, erro: "e-mail inválido" };
      let emailEmUso = false;
      if (email) {
        const outra = await q(`SELECT 1 FROM game_valuation.contas WHERE lower(email) = lower($1) AND id <> $2`, [email, id]);
        emailEmUso = outra.length > 0;
      }
      await q(
        `INSERT INTO game_valuation.contas (id, email) VALUES ($1, $2)
         ON CONFLICT (id) DO UPDATE SET email = COALESCE(EXCLUDED.email, game_valuation.contas.email)`,
        [id, emailEmUso ? null : email]);
      return { ok: true, emailEmUso };
    }

    case "email": {
      const email = emailDe(c.email); if (!email) return { status: 400, erro: "e-mail inválido" };
      const r = await q(
        `SELECT (r.conta_id IS NOT NULL) AS rosto FROM game_valuation.contas c
           LEFT JOIN game_valuation.rostos r ON r.conta_id = c.id AND r.modelo = $2
          WHERE lower(c.email) = lower($1)`, [email, MODELO]);
      return { ok: true, temConta: r.length > 0, temRosto: Boolean(r[0]?.rosto) && Boolean(chave) };
    }

    case "partida": {
      const id = idDe(c.conta); const p = c.partida ?? {};
      const pid = idDe(p.id);
      if (!id || !pid || !STATUS_OK.has(p.status)) return { status: 400, erro: "partida inválida" };
      const existe = await q(`SELECT 1 FROM game_valuation.contas WHERE id = $1`, [id]);
      if (!existe.length) return { status: 404, erro: "conta não encontrada" };
      const cred = num(p.cred, 0, 3);
      await q(
        `INSERT INTO game_valuation.sessoes
           (id, conta_id, finalizado_em, status, pre_money_mi, diluicao_pct, runway_meses, credibilidade, decisoes)
         VALUES ($1, $2, COALESCE($3::timestamptz, now()), $4, $5, $6, $7, $8, $9::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [pid, id, typeof p.em === "string" && !Number.isNaN(Date.parse(p.em)) ? p.em : null, p.status,
          num(p.pre, 0, 99999), num(p.dil, 0, 100), num(p.runway, 0, 999) == null ? null : Math.round(p.runway),
          cred == null ? null : Math.round(cred), JSON.stringify(p.decisoes && typeof p.decisoes === "object" ? p.decisoes : {})]);
      return { ok: true };
    }

    case "rosto_cadastrar": {
      if (!chave) return { status: 503, erro: "rosto indisponível" };
      const id = idDe(c.conta); const v = vetorDe(c.vetor);
      if (!id || !v || c.consentimento !== true || typeof c.termoVersao !== "string") return { status: 400, erro: "cadastro inválido" };
      try {
        const r = await q(`SELECT email FROM game_valuation.contas WHERE id = $1`, [id]);
        if (!r.length) return { status: 404, erro: "conta não encontrada" };
        if (!r[0].email) return { status: 409, erro: "a conta precisa de e-mail para guardar o rosto" };
        await q(
          `INSERT INTO game_valuation.rostos (conta_id, embedding, modelo, consentimento_em, termo_versao)
           VALUES ($1, $2, $3, now(), $4)
           ON CONFLICT (conta_id) DO UPDATE SET embedding = EXCLUDED.embedding, modelo = EXCLUDED.modelo,
             consentimento_em = EXCLUDED.consentimento_em, termo_versao = EXCLUDED.termo_versao`,
          [id, cifrar(v, id, chave), MODELO, c.termoVersao.slice(0, 40)]);
        return { ok: true };
      } finally { v.fill(0); }
    }

    case "rosto_entrar": {
      if (!chave) return { status: 503, erro: "rosto indisponível" };
      const email = emailDe(c.email); const v = vetorDe(c.vetor);
      if (!email || !v) return { status: 400, erro: "leitura inválida" };
      const h = hashEmail(email);
      let guardado = null;
      try {
        const [{ n }] = await q(
          `SELECT count(*)::int AS n FROM game_valuation.tentativas_rosto WHERE chave = $1 AND em > now() - interval '1 hour'`, [h]);
        if (n >= MAX_FALHAS) return { ok: false, bloqueado: true };
        const r = await q(
          `SELECT c.id, c.email, r.embedding FROM game_valuation.contas c
             JOIN game_valuation.rostos r ON r.conta_id = c.id AND r.modelo = $2
            WHERE lower(c.email) = lower($1)`, [email, MODELO]);
        let ok = false;
        if (r.length === 1) {
          try { guardado = decifrar(r[0].embedding, r[0].id, chave); ok = distancia(guardado, v) <= LIMIAR; }
          catch { ok = false; }
        }
        if (!ok) {
          await q(`INSERT INTO game_valuation.tentativas_rosto (chave) VALUES ($1)`, [h]);
          await q(`DELETE FROM game_valuation.tentativas_rosto WHERE em < now() - interval '1 day'`, []);
          return { ok: false };
        }
        await q(`DELETE FROM game_valuation.tentativas_rosto WHERE chave = $1`, [h]);
        return { ok: true, conta: { id: r[0].id, email: r[0].email }, partidas: await partidasDe(q, r[0].id) };
      } finally { v.fill(0); guardado?.fill(0); }
    }

    case "rosto_apagar": {
      const id = idDe(c.conta); if (!id) return { status: 400, erro: "conta inválida" };
      await q(`DELETE FROM game_valuation.rostos WHERE conta_id = $1`, [id]);
      return { ok: true };
    }

    default:
      return { status: 400, erro: "ação desconhecida" };
  }
}

// ---------------------------------------------------------------- handler (Vercel e Express)
let pool = null;
function consulta() {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  pool ??= new pg.Pool({ connectionString: url, max: 1, ssl: url.includes("sslmode=disable") ? false : { rejectUnauthorized: false } });
  return async (sql, params) => (await pool.query(sql, params)).rows;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ erro: "use POST" }); }
  let corpo = req.body;
  if (typeof corpo === "string") { try { corpo = JSON.parse(corpo); } catch { corpo = null; } }
  if (!corpo || typeof corpo !== "object") return res.status(400).json({ erro: "corpo inválido" });
  const q = consulta();
  if (!q) return res.status(corpo.acao === "estado" ? 200 : 503).json({ banco: false });
  try {
    const r = await tratar(corpo.acao, corpo, q, lerChave());
    const { status = 200, ...resto } = r;
    return res.status(status).json(resto);
  } catch (e) {
    console.error("[jogo]", corpo.acao, e?.code ?? "", e?.message);
    return res.status(500).json({ erro: "falha no servidor" });
  }
}
