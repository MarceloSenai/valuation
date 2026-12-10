// Testa game/api/jogo.js contra um Postgres de verdade, conectado como game_valuation_app
// (as permissões das migrações entram no teste). Uso:
//   DATABASE_URL='postgresql://game_valuation_app@/postgres?host=/caminho/do/soquete&port=55433&sslmode=disable' \
//   ROSTO_CHAVE=<64 hex> node test/jogo-api.test.js
// Banco limpo: aplique db/000..004 antes (o teste cria contas com ids aleatórios e não apaga nada).
import { randomBytes } from "node:crypto";
import handler, { LIMIAR, MAX_FALHAS } from "../game/api/jogo.js";

let falhas = 0;
const check = (nome, ok, info) => { if (!ok) falhas++; console.log(`${ok ? "PASS" : "FAIL"} — ${nome}${info !== undefined ? " :: " + JSON.stringify(info) : ""}`); };
const uid = () => randomBytes(18).toString("base64url").slice(0, 24);

async function chamar(corpo, method = "POST") {
  let status = 200, json = null;
  const res = { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } };
  await handler({ method, body: corpo }, res);
  return { status, ...json };
}
// Vetor parecido com um descritor do face-api: valores pequenos, norma ~1.
function vetor(semente) { const v = []; let x = semente; for (let i = 0; i < 128; i++) { x = (x * 9301 + 49297) % 233280; v.push((x / 233280 - 0.5) * 0.18); } return v; }
const perto = (v, d) => { const u = v.map((x, i) => x + (i % 2 ? 1 : -1) * d / Math.sqrt(128)); return u; }; // distância exata d

const sufixo = uid().toLowerCase();
const A = { id: uid(), email: `ana.${sufixo}@exemplo.com` };
const B = { id: uid(), email: `bia.${sufixo}@exemplo.com` };
const rostoA = vetor(7), rostoB = vetor(99);

check("GET é recusado", (await chamar({}, "GET")).status === 405);
check("estado: banco e rosto ligados", (r => r.banco && r.rosto)(await chamar({ acao: "estado" })));
check("conta A criada", (await chamar({ acao: "conta", id: A.id, email: A.email })).ok);
check("conta A de novo é idempotente", (await chamar({ acao: "conta", id: A.id, email: A.email })).ok);
check("conta B criada", (await chamar({ acao: "conta", id: B.id, email: B.email })).ok);
const roubo = await chamar({ acao: "conta", id: uid(), email: A.email.toUpperCase() });
check("e-mail de A em outra conta → emailEmUso", roubo.ok && roubo.emailEmUso, roubo);
check("id inválido recusado", (await chamar({ acao: "conta", id: "curto" })).status === 400);
check("conta sem e-mail (jogar sem cadastro)", (await chamar({ acao: "conta", id: uid() })).ok);

const p1 = await chamar({ acao: "partida", conta: A.id, partida: { id: uid(), status: "fechado", pre: 6.8, dil: 18.1, runway: 23, cred: 3, decisoes: { r1: "contrapor" } } });
check("partida gravada", p1.ok, p1);
check("partida com status inválido recusada", (await chamar({ acao: "partida", conta: A.id, partida: { id: uid(), status: "x" } })).status === 400);
check("partida de conta inexistente recusada", (await chamar({ acao: "partida", conta: uid(), partida: { id: uid(), status: "walk" } })).status === 404);

let e = await chamar({ acao: "email", email: A.email });
check("e-mail de A: tem conta, sem rosto", e.temConta && !e.temRosto, e);
const semEmail = uid(); await chamar({ acao: "conta", id: semEmail });
check("rosto de conta sem e-mail recusado", (await chamar({ acao: "rosto_cadastrar", conta: semEmail, vetor: rostoA, consentimento: true, termoVersao: "t" })).status === 409);
check("rosto sem consentimento recusado", (await chamar({ acao: "rosto_cadastrar", conta: A.id, vetor: rostoA, termoVersao: "t" })).status === 400);
check("vetor fora do formato recusado", (await chamar({ acao: "rosto_cadastrar", conta: A.id, vetor: [1, 2], consentimento: true, termoVersao: "t" })).status === 400);
check("rosto de A cadastrado", (await chamar({ acao: "rosto_cadastrar", conta: A.id, vetor: rostoA, consentimento: true, termoVersao: "2026-12-10.3" })).ok);
check("rosto de B cadastrado", (await chamar({ acao: "rosto_cadastrar", conta: B.id, vetor: rostoB, consentimento: true, termoVersao: "2026-12-10.3" })).ok);
e = await chamar({ acao: "email", email: A.email });
check("e-mail de A: agora tem rosto", e.temRosto, e);

let r = await chamar({ acao: "rosto_entrar", email: A.email, vetor: perto(rostoA, LIMIAR * 0.6) });
check("A entra com leitura próxima", r.ok && r.conta?.id === A.id, { ok: r.ok });
check("entrada devolve o histórico", r.partidas?.length === 1 && r.partidas[0].pre === 6.8 && r.partidas[0].status === "fechado", r.partidas);
r = await chamar({ acao: "rosto_entrar", email: A.email, vetor: rostoB });
check("rosto de B não abre a conta de A", r.ok === false && !r.conta, r);
r = await chamar({ acao: "rosto_entrar", email: A.email, vetor: perto(rostoA, LIMIAR * 1.3) });
check("leitura acima do limiar recusada", r.ok === false, r);
r = await chamar({ acao: "rosto_entrar", email: `ninguem.${sufixo}@exemplo.com`, vetor: rostoA });
check("e-mail sem conta: mesma resposta de erro", r.ok === false && Object.keys(r).filter((k) => k !== "status").length === 1, r);

// bloqueio: já houve 2 erros para A; completa MAX_FALHAS e confirma que até o rosto certo para
for (let i = 2; i < MAX_FALHAS; i++) await chamar({ acao: "rosto_entrar", email: A.email, vetor: rostoB });
r = await chamar({ acao: "rosto_entrar", email: A.email, vetor: rostoA });
check(`${MAX_FALHAS} erros em 1 hora bloqueiam o e-mail`, r.ok === false && r.bloqueado === true, r);
r = await chamar({ acao: "rosto_entrar", email: B.email, vetor: rostoB });
check("bloqueio é por e-mail (B segue entrando)", r.ok && r.conta?.id === B.id, { ok: r.ok });

check("apagar o rosto de B", (await chamar({ acao: "rosto_apagar", conta: B.id })).ok);
e = await chamar({ acao: "email", email: B.email });
check("depois de apagar, B não tem rosto", e.temConta && !e.temRosto, e);
r = await chamar({ acao: "rosto_entrar", email: B.email, vetor: rostoB });
check("e B não entra mais com o rosto", r.ok === false, r);
check("ação desconhecida", (await chamar({ acao: "xyz" })).status === 400);

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTUDO OK");
process.exit(falhas ? 1 : 0);
