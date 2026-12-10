// Valuation Game · entrar com o rosto. Espelha src/rosto.ts do Enxame, adaptado:
// - serviço interno `rosto` (uniface, 512 dimensões) confere vivacidade e devolve o embedding;
// - embedding cifrado com AES-256-GCM, AAD = id da conta, guardado em game_valuation.rostos;
// - 1:N por cosseno: limiar 0,55, margem 0,1, duplicata 0,45, dúvida 0,3;
// - 3 fotos passivas, ou desafio extra (piscada / giro); termo v2026-12-10 (LGPD art. 11);
// - sem ROSTO_URL, ROSTO_CHAVE (32 bytes) ou banco, a função fica desligada e o login por
//   rosto some da tela — o e-mail continua valendo.
// Diferenças para o Enxame (documentadas, não acidentais):
// - o jogo ainda não tem sessão com cookie no servidor: a conta do navegador chega pelo
//   cabeçalho x-conta-id e é validada (formato + existência em game_valuation.contas).
//   Endurecimento futuro: o servidor emitir o cookie de sessão, como o gravarCookie do Enxame.
// - na entrada com o rosto o servidor devolve a conta recuperada (id, saldo, passes) no JSON;
//   o cliente troca o id local por ela. No Enxame isso é feito pelo cookie.
// - a alternativa ao rosto é o e-mail (o Enxame usa um código de recuperação).
// - só há LojaBanco (game_valuation.rostos); sem banco, o rosto fica indisponível.
import { createCipheriv, createDecipheriv, randomBytes, randomInt } from "node:crypto";
import express from "express";
import { consultar, transacao } from "./db.js";

const num = (v, padrao) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : padrao);

export const LIMIAR = num(process.env.ROSTO_LIMIAR, 0.55);
export const MARGEM = num(process.env.ROSTO_MARGEM, 0.1);
export const LIMIAR_DUPLICATA = num(process.env.ROSTO_LIMIAR_DUPLICATA, 0.45);
// Faixa de dúvida no cadastro: o mesmo rosto capturado de jeitos diferentes (com giro e de frente) já
// ficou abaixo de 0,45 (dois cadastros da mesma pessoa em 03/12/2026). Entre DUVIDA e DUPLICATA o
// cadastro não é gravado: a pessoa é mandada entrar com o rosto. Recalibrar com as notas do log.
export const LIMIAR_DUVIDA = num(process.env.ROSTO_LIMIAR_DUVIDA, 0.3);

/** Decide o cadastro pela nota do rosto mais parecido de OUTRA conta (null = índice vazio). */
export function decidirCadastro(nota) {
  if (nota == null) return "gravar";
  if (nota >= LIMIAR_DUPLICATA) return "duplicata";
  if (nota >= Math.min(LIMIAR_DUVIDA, LIMIAR_DUPLICATA)) return "duvida";
  return "gravar";
}

const URL_SERVICO = (process.env.ROSTO_URL ?? "").replace(/\/+$/, "");
const DIM = 512;
const NONCE_MS = 90_000;
const NONCE_MIN_MS = { giro: 2_000, piscada: 2_000, passivo: 700 }; // ninguém faz os passos em menos que isso
// Entrar e cadastrar sem virar a cabeça (3 fotos de frente) quando não há sinal de risco. O risco de um
// cadastro passivo é baixo: quem cadastra o rosto de outra pessoa só liga esse rosto à própria conta.
// ROSTO_ENTRAR_PASSIVO=0 desliga e volta ao giro em toda entrada e todo cadastro.
const PASSIVO = !["0", "false", "nao", "não"].includes((process.env.ROSTO_ENTRAR_PASSIVO ?? "").trim().toLowerCase());
// Verificação extra quando há dúvida: piscar um olho sorteado (padrão) ou virar a cabeça (ROSTO_DESAFIO=giro).
// O giro continua sempre disponível como saída para quem não consegue fechar um olho só.
const DESAFIO_EXTRA = (process.env.ROSTO_DESAFIO ?? "").trim().toLowerCase() === "giro" ? "giro" : "piscada";
const SERVICO_MS = 25_000;
// Prazo que o serviço recebe (x-prazo-ms): um pouco menor que o nosso, para ele desistir antes de nós e a
// resposta ainda chegar. Sem isso o Python analisava pedidos que o Node já tinha abandonado.
const PRAZO_SERVICO_MS = SERVICO_MS - 2_000;

export const TERMO_VERSAO = "2026-12-10";
export const TERMO = [
  "Ao cadastrar seu rosto, você autoriza a Quick Soluções de TI Ltda. a tratar um dado biométrico seu (LGPD, art. 11) com uma única finalidade: reconhecer você para recuperar esta conta do Valuation e o saldo em outro navegador ou aparelho.",
  "Durante a verificação a câmera tira algumas fotos. Elas são analisadas na hora, em memória, e descartadas: nenhuma imagem é guardada.",
  "Guardamos só uma representação numérica do rosto (embedding), cifrada e ligada a esta conta, até você apagá-la. O botão \"Apagar meu rosto\" a exclui na hora.",
  "O rosto não é obrigatório: o e-mail continua valendo como alternativa.",
  "Detalhes (controlador, operadores, transferência internacional e seus direitos) na política de privacidade do acesso com o rosto.",
];

function lerChave() {
  const t = (process.env.ROSTO_CHAVE ?? "").trim();
  if (!t) return null;
  if (/^[0-9a-f]{64}$/i.test(t)) return Buffer.from(t, "hex");
  const b = Buffer.from(t, "base64");
  return b.length === 32 ? b : null;
}
const CHAVE = lerChave();

export function rostoEstado() {
  if (!URL_SERVICO) return { ligado: false, motivo: "sem ROSTO_URL" };
  if (!CHAVE) return { ligado: false, motivo: process.env.ROSTO_CHAVE ? "ROSTO_CHAVE inválida (precisa de 32 bytes em hex ou base64)" : "sem ROSTO_CHAVE" };
  return { ligado: true, motivo: null };
}

// ---------------------------------------------------------------- cifra

export function cifrar(vetor, conta, chave = CHAVE) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  c.setAAD(Buffer.from(conta));
  // byteOffset/byteLength: Buffer.from(vetor.buffer) leria o pool inteiro quando o vetor é uma vista.
  const ct = Buffer.concat([c.update(Buffer.from(vetor.buffer, vetor.byteOffset, vetor.byteLength)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}

export function decifrar(dados, conta, chave = CHAVE) {
  const d = createDecipheriv("aes-256-gcm", chave, dados.subarray(0, 12));
  d.setAAD(Buffer.from(conta));
  d.setAuthTag(dados.subarray(12, 28));
  const claro = Buffer.concat([d.update(dados.subarray(28)), d.final()]);
  if (claro.length !== DIM * 4) throw new Error("tamanho inesperado");
  // Cópia alinhada: o Buffer pode começar num offset que não é múltiplo de 4.
  return new Float32Array(new Uint8Array(claro).buffer);
}

// ---------------------------------------------------------------- decisão 1:N

export const cosseno = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/** Melhor e segundo colocados entre os cadastros do mesmo modelo (os vetores vêm normalizados). */
export function ranquear(indice, alvo, modelo, exceto) {
  let melhor = null;
  let segundo = -1;
  for (const it of indice) {
    if (it.modelo !== modelo || it.conta === exceto) continue;
    const n = cosseno(it.vetor, alvo);
    if (!melhor || n > melhor.nota) {
      if (melhor) segundo = melhor.nota;
      melhor = { conta: it.conta, nota: n };
    } else if (n > segundo) segundo = n;
  }
  return { melhor, segundo };
}

/** Regra 1:N: aceita só se o melhor passar do limiar e ficar a uma margem do segundo. */
export function decidir(indice, alvo, modelo, limiar = LIMIAR, margem = MARGEM) {
  const { melhor, segundo } = ranquear(indice, alvo, modelo);
  if (!melhor) return { conta: null, nota: null, resultado: "vazio" };
  if (melhor.nota < limiar) return { conta: null, nota: melhor.nota, resultado: "abaixo" };
  if (melhor.nota - Math.max(0, segundo) < margem) return { conta: null, nota: melhor.nota, resultado: "ambiguo" };
  return { conta: melhor.conta, nota: melhor.nota, resultado: "aceito" };
}

// ---------------------------------------------------------------- armazenamento

class LojaBanco {
  async todos() {
    const r = await consultar(`SELECT conta_id, embedding, modelo FROM game_valuation.rostos`);
    return r.map((l) => ({ conta: l.conta_id, cifra: l.embedding, modelo: l.modelo }));
  }
  async gravar(r) {
    await consultar(
      `INSERT INTO game_valuation.rostos (conta_id, embedding, modelo, consentimento_em, termo_versao) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (conta_id) DO UPDATE SET embedding = EXCLUDED.embedding, modelo = EXCLUDED.modelo,
         consentimento_em = EXCLUDED.consentimento_em, termo_versao = EXCLUDED.termo_versao`,
      [r.conta, r.cifra, r.modelo, r.consentimentoEm, r.termoVersao],
    );
  }
  async apagar(conta) {
    await consultar(`DELETE FROM game_valuation.rostos WHERE conta_id = $1`, [conta]);
  }
  async tem(conta) {
    return (await consultar(`SELECT 1 FROM game_valuation.rostos WHERE conta_id = $1`, [conta])).length > 0;
  }
}

const loja = new LojaBanco();
export const lojaRostosDescricao = () => "Postgres (game_valuation.rostos)";

// Índice em memória: decifrado uma vez e mantido em RAM (suficiente para alguns milhares de contas).
const indice = new Map();
let carregado = false;
let ultimaCarga = 0;
let carregando = null;

/** Carrega o índice. Falha (ex.: tabela ainda não criada) deixa a função indisponível e tenta de novo depois de 1 min. */
function garantirIndice() {
  if (carregado) return Promise.resolve(true);
  if (carregando) return carregando;
  if (Date.now() - ultimaCarga < 60_000) return Promise.resolve(false);
  ultimaCarga = Date.now();
  carregando = (async () => {
    try {
      let ruins = 0;
      for (const r of await loja.todos()) {
        try {
          indice.set(r.conta, { conta: r.conta, modelo: r.modelo, vetor: decifrar(r.cifra, r.conta) });
        } catch {
          ruins++; // chave trocada ou registro corrompido: fica fora do índice, sem derrubar nada
        }
      }
      carregado = true;
      console.log(`[rosto] índice: ${indice.size} cadastros${ruins ? ` · ${ruins} não decifraram (chave trocada?)` : ""}`);
      return true;
    } catch (e) {
      console.error("[rosto] não carreguei os cadastros:", e.message);
      return false;
    } finally {
      carregando = null;
    }
  })();
  return carregando;
}

/** Índice atual como lista (compat: o esqueleto antigo devolvia as linhas do banco). */
export async function carregarIndice() {
  if (!(await garantirIndice())) return [];
  return Array.from(indice.values());
}

// ---------------------------------------------------------------- conta e IP

const ID_CONTA = /^[A-Za-z0-9_-]{24}$/;

async function contaExiste(conta) {
  if (!conta || !ID_CONTA.test(conta)) return false;
  try {
    return (await consultar(`SELECT 1 FROM game_valuation.contas WHERE id = $1`, [conta])).length > 0;
  } catch {
    return false;
  }
}

/** Conta do navegador: cabeçalho x-conta-id (ver o comentário no topo). null = sem conta válida. */
async function contaDe(req) {
  const id = req.get("x-conta-id");
  if (!id || !ID_CONTA.test(id)) return null;
  return (await contaExiste(id)) ? id : null;
}

const ipDe = (req) => {
  const f = req.get("x-forwarded-for");
  if (f) return f.split(",")[0].trim();
  return req.socket?.remoteAddress ?? "desconhecido";
};

/** Conta recuperada pelo rosto, com saldo e passes, para o cliente trocar o id local por ela. */
async function estadoConta(conta) {
  const rows = await consultar(`SELECT id, email, saldo, criado_em FROM game_valuation.contas WHERE id = $1`, [conta]);
  if (!rows.length) return null;
  const passes = await consultar(
    `SELECT id, plano, restantes, expira_em FROM game_valuation.passes
     WHERE conta_id = $1 AND expira_em > now() AND (restantes IS NULL OR restantes > 0) ORDER BY expira_em DESC`,
    [conta],
  );
  const jogou = await consultar(`SELECT 1 FROM game_valuation.lancamentos WHERE conta_id = $1 AND tipo = 'partida' LIMIT 1`, [conta]);
  const criado = Date.parse(rows[0].criado_em);
  const gratisExpiraEm = new Date(criado + 14 * 24 * 3600_000).toISOString();
  const gratisUsado = jogou.length > 0 || Date.now() > criado + 14 * 24 * 3600_000;
  return {
    id: rows[0].id, email: rows[0].email, saldo: Number(rows[0].saldo),
    passes: passes.map((p) => ({ id: p.id, plano: p.plano, restantes: p.restantes, expiraEm: p.expira_em })),
    gratisUsado, gratisExpiraEm,
  };
}

/**
 * O navegador estava numa conta sem rosto (ex.: criou a conta antes de entrar): os passes e o saldo dela
 * vêm junto, senão somem da vista quando o id trocar. Conta com rosto é de alguém: essa nunca é fundida.
 */
async function trazerDoNavegador(atual, destino) {
  if (!atual || atual === destino) return 0;
  if (!(await contaExiste(atual))) return 0;
  if (await loja.tem(atual)) return 0;
  return transacao(async (c) => {
    const passes = (await c.query(`UPDATE game_valuation.passes SET conta_id = $2 WHERE conta_id = $1 RETURNING id`, [atual, destino])).rows;
    const saldoRow = (await c.query(`SELECT saldo FROM game_valuation.contas WHERE id = $1`, [atual])).rows[0];
    const saldo = Number(saldoRow?.saldo ?? 0);
    if (saldo > 0) {
      await c.query(`UPDATE game_valuation.contas SET saldo = 0 WHERE id = $1`, [atual]);
      await c.query(`UPDATE game_valuation.contas SET saldo = saldo + $2 WHERE id = $1`, [destino, saldo]);
      await c.query(
        `INSERT INTO game_valuation.lancamentos (conta_id, tipo, creditos, saldo_apos, ref, detalhe)
         VALUES ($1, 'ajuste', $2, (SELECT saldo FROM game_valuation.contas WHERE id = $1), $3, 'saldo trazido do navegador (entrada com rosto)')
         ON CONFLICT (ref) DO NOTHING`,
        [destino, saldo, `ajuste:rosto:${atual}`],
      );
    }
    return passes.length;
  });
}

// ---------------------------------------------------------------- desafio (nonce de uso único)

// Olho "direito"/"esquerdo" é o DA PESSOA, nunca o lado da tela (o serviço converte para a imagem).
const MAX_DESAFIOS = 5_000;
const desafios = new Map();

/** Piscada: um olho sorteado, fechado 1 ou 2 vezes, com os dois abertos antes, entre e depois. */
function passosPiscada() {
  const fecha = randomInt(2) ? "fecha_direito" : "fecha_esquerdo";
  const vezes = 1 + randomInt(2);
  return ["abertos", ...Array.from({ length: vezes }, () => [fecha, "abertos"]).flat()];
}

/** O servidor decide o modo e sorteia os passos; o cliente só os segue e não tem como pular a verificação. */
function novoDesafio(para, ip, modo) {
  const lados = randomInt(2) ? ["esquerda", "direita"] : ["direita", "esquerda"];
  const passos =
    modo === "passivo" ? ["frente", "frente", "frente"] : modo === "piscada" ? passosPiscada() : ["frente", ...lados, "frente"];
  const nonce = randomBytes(18).toString("base64url");
  if (desafios.size >= MAX_DESAFIOS) desafios.delete(desafios.keys().next().value);
  desafios.set(nonce, { passos, para, modo, ip, criado: Date.now() });
  return { nonce, passos, modo, validoPor: NONCE_MS / 1000 };
}

/** Consome o nonce (uso único, mesmo se falhar depois). */
function consumirDesafio(nonce, para, ip) {
  if (typeof nonce !== "string") return "Desafio inválido. Recomece.";
  const d = desafios.get(nonce);
  desafios.delete(nonce);
  if (!d || d.para !== para || d.ip !== ip) return "Desafio inválido ou já usado. Recomece.";
  const idade = Date.now() - d.criado;
  if (idade > NONCE_MS) return "O desafio expirou. Recomece.";
  if (idade < NONCE_MIN_MS[d.modo]) return "Desafio inválido. Recomece.";
  return d;
}

// ---------------------------------------------------------------- leitura pendente (entrar → cadastrar)

// "Entrar com o rosto" é o caminho único: se a leitura de entrada (vivacidade já provada) não acha cadastro,
// o vetor dela fica SÓ EM MEMÓRIA, preso a um token de uso único, enquanto a pessoa lê o termo. Nada vai para a
// loja antes do aceite; ao recusar, fechar a janela ou passar o prazo, o vetor é zerado e descartado. O cliente
// recebe só o token, nunca o vetor.
const PENDENTE_MS = 10 * 60_000;
const MAX_PENDENTES = 1_000;
const pendentes = new Map();

function descartarPendente(token) {
  const p = pendentes.get(token);
  if (!p) return false;
  p.vetor.fill(0);
  pendentes.delete(token);
  return true;
}

function guardarPendente(p) {
  // Sem "uma por IP": uma rede de empresa (mesmo IP) pode ter várias pessoas lendo o termo ao mesmo tempo. Quem
  // cria pendentes já passou pela vivacidade e pelo limite de tentativas por IP; o teto e o prazo fecham o resto.
  if (pendentes.size >= MAX_PENDENTES) descartarPendente(pendentes.keys().next().value);
  const token = randomBytes(18).toString("base64url");
  pendentes.set(token, { ...p, criado: Date.now() });
  return token;
}

/** Tira a leitura pendente do mapa (uso único). Só vale no mesmo IP e, se havia conta na leitura, na mesma conta. */
function tomarPendente(token, ip, conta) {
  if (typeof token !== "string") return null;
  const p = pendentes.get(token);
  pendentes.delete(token);
  if (!p) return null;
  if (p.ip !== ip || (p.conta != null && p.conta !== conta) || Date.now() - p.criado > PENDENTE_MS) {
    p.vetor.fill(0);
    return null;
  }
  return p;
}

// ---------------------------------------------------------------- limite de tentativas

// Por IP e por navegador (id da conta). Cada tentativa conta antes de chamar o serviço; falhas
// seguidas levam a bloqueio progressivo (1, 2, 4… até 60 min), que só zera depois de 24 h sem bloqueio.
const JANELA = 15 * 60_000;
const LIMITES = { desafios: 30, tentativas: 12, falhas: 5 };
// riscoAte: até quando a entrada exige a verificação extra (vivacidade duvidosa no modo passivo).
// giroAte: até quando exige o giro (uma piscada falhou: o giro testa a forma 3D do rosto, a piscada não).
const contadores = new Map();

function contador(chave) {
  let c = contadores.get(chave);
  if (!c) contadores.set(chave, (c = { desafios: [], tentativas: [], falhas: [], bloqueadoAte: 0, nivel: 0, ultimoBloqueio: 0, riscoAte: 0, giroAte: 0 }));
  const agora = Date.now();
  for (const k of ["desafios", "tentativas", "falhas"]) c[k] = c[k].filter((t) => agora - t < JANELA);
  if (c.nivel && agora - c.ultimoBloqueio > 24 * 3600_000) c.nivel = 0;
  return c;
}

/** Devolve a mensagem de bloqueio, ou null e registra o uso. */
function permitir(chaves, tipo) {
  const agora = Date.now();
  const cs = chaves.map(contador);
  const bloqueio = Math.max(...cs.map((c) => c.bloqueadoAte));
  if (bloqueio > agora) return `Muitas tentativas. Espere ${Math.ceil((bloqueio - agora) / 60_000)} min ou use o e-mail.`;
  if (cs.some((c) => c[tipo].length >= LIMITES[tipo])) return "Muitas tentativas nos últimos 15 minutos. Tente mais tarde ou use o e-mail.";
  for (const c of cs) c[tipo].push(agora);
  return null;
}

/**
 * Devolve a tentativa quando o serviço respondeu 503 (fila cheia ou prazo) sem analisar as fotos.
 * Não abre brecha de força bruta: sem análise não há resposta a aproveitar, o nonce já foi gasto
 * e cada nova tentativa precisa de um desafio novo, que segue no limite (30 em 15 min).
 */
function devolverTentativa(chaves) {
  for (const c of chaves.map(contador)) c.tentativas.pop();
}

function falhou(chaves) {
  const agora = Date.now();
  for (const c of chaves.map(contador)) {
    c.falhas.push(agora);
    if (c.falhas.length >= LIMITES.falhas) {
      c.bloqueadoAte = agora + Math.min(60, 2 ** c.nivel) * 60_000;
      c.nivel++;
      c.ultimoBloqueio = agora;
      c.falhas = [];
    }
  }
}

/**
 * Leitura de entrada que não achou cadastro e virou cadastro gravado: aquela falha era de um usuário novo, não de
 * um ataque. Tira só ela (pelo instante exato); se já tinha virado bloqueio, o bloqueio fica.
 */
function desfazerFalha(chaves, em) {
  for (const c of chaves.map(contador)) {
    const i = c.falhas.lastIndexOf(em);
    if (i >= 0) c.falhas.splice(i, 1);
  }
}

/**
 * Giro depois de uma piscada que falhou; passivo só sem sinal de risco (nenhuma falha na janela, nenhum bloqueio
 * nas últimas 24 h, nada suspeito); senão, a verificação extra (piscada, ou giro com ROSTO_DESAFIO=giro).
 */
function modoPorRisco(chaves) {
  const agora = Date.now();
  const cs = chaves.map(contador);
  if (cs.some((c) => c.giroAte > agora)) return "giro";
  if (!PASSIVO) return DESAFIO_EXTRA;
  return cs.some((c) => c.falhas.length > 0 || c.nivel > 0 || c.riscoAte > agora) ? DESAFIO_EXTRA : "passivo";
}

function marcarRisco(chaves) {
  const ate = Date.now() + JANELA;
  for (const c of chaves.map(contador)) c.riscoAte = Math.max(c.riscoAte, ate);
}

/** Piscada recusada: este IP/navegador passa a fazer o giro na janela seguinte (15 min). */
function exigirGiro(chaves) {
  const ate = Date.now() + JANELA;
  for (const c of chaves.map(contador)) c.giroAte = Math.max(c.giroAte, ate);
}

setInterval(() => {
  const agora = Date.now();
  for (const [n, d] of desafios) if (agora - d.criado > NONCE_MS) desafios.delete(n);
  for (const [t, p] of pendentes) if (agora - p.criado > PENDENTE_MS) descartarPendente(t);
  for (const [k, c] of contadores) {
    if (c.bloqueadoAte < agora && c.riscoAte < agora && c.giroAte < agora && agora - c.ultimoBloqueio > 24 * 3600_000 && [...c.desafios, ...c.tentativas, ...c.falhas].every((t) => agora - t >= JANELA)) {
      contadores.delete(k);
    }
  }
}, 60_000).unref();

// ---------------------------------------------------------------- serviço de análise

// real: notas de vivacidade (MiniFASNet) por foto, quando o serviço chegou a medir. Vão para o log só como
// média/mínimo, para calibrar ROSTO_REAL_MIN e ROSTO_REAL_MIN_PASSIVO com tráfego real; não são dado biométrico.
const numeros = (x, max = 8) =>
  Array.isArray(x) && x.length <= max && x.every((n) => typeof n === "number" && Number.isFinite(n));

/**
 * Giros da cabeça por foto (razão nariz/olhos, sem unidade), olhos por foto (P(aberto) do olho direito e do
 * esquerdo da pessoa) e a foto que falhou: só números, para o log.
 */
function detalhesRecusa(detalhes) {
  const d = detalhes ?? {};
  const giros = numeros(d.giros) ? d.giros : null;
  const olhos = Array.isArray(d.olhos) && d.olhos.length <= 8 && d.olhos.every((o) => numeros(o, 2) && o.length === 2) ? d.olhos : null;
  const frame = typeof d.frame === "number" && Number.isInteger(d.frame) && d.frame >= 0 && d.frame < 8 ? d.frame : null;
  return { giros, olhos, frame };
}

function notasReal(detalhes) {
  const r = detalhes?.real;
  return Array.isArray(r) && r.length > 0 && r.length <= 8 && r.every((x) => typeof x === "number" && Number.isFinite(x)) ? r : null;
}

function framesValidos(frames, n) {
  return (
    Array.isArray(frames) && frames.length === n &&
    frames.every((f) => typeof f === "string" && f.length < 900_000 && /^(data:image\/jpeg;base64,)?[A-Za-z0-9+/=]+$/.test(f))
  );
}

async function analisar(frames, passos) {
  let r;
  try {
    r = await fetch(`${URL_SERVICO}/analisar`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-prazo-ms": String(PRAZO_SERVICO_MS) },
      body: JSON.stringify({ frames, passos }),
      signal: AbortSignal.timeout(SERVICO_MS),
    });
  } catch (e) {
    console.error("[rosto] serviço fora do ar:", e.name);
    return { ok: false, motivo: "O reconhecimento facial está indisponível agora. Use o e-mail.", status: 503 };
  }
  if (r.status === 503) {
    // Fila cheia ou prazo esgotado no serviço: não é recusa das fotos, não conta como falha.
    await r.body?.cancel().catch(() => {});
    console.error("[rosto] serviço ocupado (503)");
    return { ok: false, motivo: "O reconhecimento facial está ocupado agora. Tente de novo em alguns segundos ou use o e-mail.", status: 503, ocupado: true };
  }
  const j = await r.json().catch(() => null);
  if (r.status === 200 && j?.ok === false && typeof j.motivo === "string") {
    return {
      ok: false, motivo: j.motivo.slice(0, 200), status: 422, desafio: j.desafio === true,
      real: notasReal(j.detalhes), ...detalhesRecusa(j.detalhes),
    };
  }
  if (r.status !== 200 || j?.ok !== true || typeof j.modelo !== "string" || !Array.isArray(j.embedding) || j.embedding.length !== DIM ||
      !j.embedding.every((x) => typeof x === "number" && Number.isFinite(x))) {
    console.error("[rosto] resposta inesperada do serviço:", r.status);
    return { ok: false, motivo: "Não consegui analisar as fotos agora. Tente de novo em instantes.", status: 502 };
  }
  const vetor = Float32Array.from(j.embedding);
  const norma = Math.hypot(...vetor) || 1;
  for (let i = 0; i < DIM; i++) vetor[i] /= norma;
  return { ok: true, vetor, modelo: j.modelo, passivo: j.passivo === true, real: notasReal(j.detalhes) };
}

// ---------------------------------------------------------------- rotas

export const rotasRosto = express.Router();
const json = express.json({ limit: "3mb" }); // 4 JPEGs de até ~640 px em base64; o serviço aceita até 4 MB
const curto = (conta) => `${conta.slice(0, 6)}…`; // o id inteiro é o código da conta: nunca no log
/** modo, real (média/mínimo da vivacidade), giros, olhos e motivo da recusa servem para calibrar; nunca vai foto nem vetor. */
const log = (acao, conta, nota, resultado, extra = {}) => {
  const a = extra.a;
  const r = a?.real;
  const real = r ? `${(r.reduce((x, y) => x + y, 0) / r.length).toFixed(3)}/${Math.min(...r).toFixed(3)}` : "-";
  const recusa = a && !a.ok && a.status === 422
    ? ` motivo="${a.motivo.replace(/"/g, "'")}"${a.giros ? ` giros=${a.giros.map((g) => g.toFixed(2)).join(",")}` : ""}` +
      `${a.olhos ? ` olhos=${a.olhos.map((o) => o.map((x) => x.toFixed(2)).join("/")).join(",")}` : ""}${a.frame != null ? ` foto=${a.frame + 1}` : ""}`
    : "";
  console.log(
    `[rosto] ${acao} conta=${conta ? curto(conta) : "-"} nota=${nota == null ? "-" : nota.toFixed(3)} resultado=${resultado}` +
      `${extra.modo ? ` modo=${extra.modo}` : ""} real=${real}${recusa}`,
  );
};

// Cadastros um de cada vez: a checagem de duplicata e a gravação não podem se cruzar.
let fila = Promise.resolve();
const emFila = (fn) => {
  const p = fila.then(fn, fn);
  fila = p.catch(() => {});
  return p;
};

const indisponivel = (res) => res.status(503).json({ erro: "O acesso com o rosto está indisponível agora. Use o e-mail." });
const chavesDe = (req, conta) => [`ip:${ipDe(req)}`, ...(conta ? [`conta:${conta}`] : [])];

rotasRosto.get("/api/rosto", async (req, res) => {
  const estado = rostoEstado();
  const conta = await contaDe(req).catch(() => null);
  const pronto = estado.ligado && (await garantirIndice());
  // "cadastrado" olha a loja, não o índice: um registro que não decifra (chave trocada) ainda pode ser apagado.
  const cadastrado = conta ? (indice.has(conta) || (await loja.tem(conta).catch(() => false))) : false;
  res.set("cache-control", "no-store").json({
    ligado: pronto,
    temConta: Boolean(conta),
    cadastrado,
    termoVersao: TERMO_VERSAO,
    termo: TERMO,
  });
});

rotasRosto.get("/api/rosto/desafio", async (req, res) => {
  if (!rostoEstado().ligado || !(await garantirIndice())) return indisponivel(res);
  const para = req.query.para === "cadastrar" ? "cadastrar" : "entrar";
  const conta = await contaDe(req).catch(() => null);
  const chaves = chavesDe(req, conta);
  const bloqueio = permitir(chaves, "desafios");
  if (bloqueio) return res.status(429).json({ erro: bloqueio });
  res.set("cache-control", "no-store").json(novoDesafio(para, ipDe(req), modoPorRisco(chaves)));
});

/**
 * Analisa as fotos e trata o modo passivo (igual para entrar e cadastrar). Devolve a análise aceita, ou null
 * quando já respondeu: 428 com um desafio extra, piscada ou giro (vivacidade duvidosa, fotos idênticas, risco
 * surgido depois do nonce, serviço antigo), ou o erro da recusa. Piscada recusada passa a exigir o giro: o erro
 * já traz um nonce de giro, e quem não consegue fechar um olho só segue por ele.
 */
async function analisarOuResponder(req, res, para, d, frames, chaves, conta) {
  // Câmera de verdade não gera dois JPEGs idênticos; imagem parada injetada, sim.
  const repetidas = new Set(frames).size < frames.length;
  // O modo vale na hora de usar, não só na de emitir: um nonce passivo pego antes do risco não fura o giro.
  const riscoAgora = d.modo === "passivo" && modoPorRisco(chaves) !== "passivo";
  // Idem para a piscada: um nonce de piscada pego antes de uma piscada falhar não fura o giro exigido.
  if (d.modo === "piscada" && modoPorRisco(chaves) === "giro") {
    log(para, conta, null, "desafio_giro_exigido", { modo: d.modo });
    res.status(428).json({ precisaDesafio: true, erro: "Preciso de uma verificação extra.", desafio: novoDesafio(para, ipDe(req), "giro") });
    return null;
  }

  const a = d.modo === "passivo" && (repetidas || riscoAgora) ? null : await analisar(frames, d.passos);
  // Serviço antigo (sem o corte passivo) responde ok sem "passivo": trata como dúvida e pede o giro.
  const semCortePassivo = d.modo === "passivo" && a?.ok === true && !a.passivo;
  if (d.modo === "passivo" && (!a || (!a.ok && a.desafio) || semCortePassivo)) {
    // Não conta como falha (não pesa no bloqueio), mas este IP/navegador passa a exigir a verificação extra.
    marcarRisco(chaves);
    const motivo = repetidas ? "desafio_repetidas" : riscoAgora ? "desafio_risco" : semCortePassivo ? "desafio_servico_antigo" : "desafio_vivacidade";
    log(para, conta, null, motivo, { modo: d.modo, a });
    res.status(428).json({
      precisaDesafio: true,
      erro: "Preciso de uma verificação extra.",
      desafio: novoDesafio(para, ipDe(req), modoPorRisco(chaves)), // piscada, ou giro se uma piscada já falhou
    });
    return null;
  }
  if (!a || !a.ok) {
    const st = a ? a.status : 422;
    if (st === 422) falhou(chaves);
    if (a?.ok === false && a.ocupado) devolverTentativa(chaves);
    log(para, conta, null, st === 422 ? "recusado_servico" : "erro_servico", { modo: d.modo, a });
    // Piscada recusada (olho, vivacidade ou mesma pessoa): daqui em diante só o giro, decidido aqui. O erro já
    // traz o nonce de giro para a tela seguir direto; a falha contou acima, então insistir leva ao mesmo bloqueio.
    const giro = st === 422 && d.modo === "piscada" ? (exigirGiro(chaves), novoDesafio(para, ipDe(req), "giro")) : undefined;
    res.status(st).json({ erro: a ? a.motivo : "Fotos inválidas. Recomece.", ...(giro ? { giro } : {}) });
    return null;
  }
  return a;
}

// Cadastro com fotos novas (nonce + frames) ou com a leitura pendente de uma entrada que não achou cadastro
// (pendente: o token que /api/rosto/entrar devolveu). Nos dois casos, só com o consentimento marcado.
rotasRosto.post("/api/rosto/cadastrar", json, async (req, res) => {
  const b = req.body ?? {};
  const porPendente = typeof b.pendente === "string";
  // Qualquer saída antes de usar a leitura pendente a descarta: ela nunca sobra na memória por engano.
  const largar = () => porPendente && descartarPendente(b.pendente);
  if (!rostoEstado().ligado || !(await garantirIndice())) return largar(), indisponivel(res);
  const conta = await contaDe(req).catch(() => null);
  if (!conta) {
    largar();
    return res.status(400).json({ erro: "Abra sua conta antes de cadastrar o rosto (recarregue a página ou crie a conta com e-mail)." });
  }
  if (b.consentimento !== true || b.termoVersao !== TERMO_VERSAO) {
    largar();
    return res.status(400).json({ erro: "Para cadastrar o rosto, leia o termo e marque o consentimento." });
  }
  const chaves = chavesDe(req, conta);
  const bloqueio = permitir(chaves, "tentativas");
  if (bloqueio) return largar(), res.status(429).json({ erro: bloqueio });

  let a;
  let modo;
  let pend = null;
  if (porPendente) {
    pend = tomarPendente(b.pendente, ipDe(req), conta);
    // Expirou, já foi usada ou veio de outro IP/conta: a tela volta à câmera.
    if (!pend) return res.status(410).json({ expirou: true, erro: "A leitura do seu rosto expirou. Olhe para a câmera de novo para cadastrar." });
    a = { ok: true, vetor: pend.vetor, modelo: pend.modelo, passivo: pend.modo === "passivo", real: null };
    modo = `${pend.modo}+entrada`; // no log: cadastro feito com a leitura da entrada, sem fotos novas
  } else {
    const d = consumirDesafio(b.nonce, "cadastrar", ipDe(req));
    if (typeof d === "string") return res.status(400).json({ erro: d });
    if (!framesValidos(b.frames, d.passos.length)) return res.status(400).json({ erro: "Fotos inválidas. Recomece." });
    const r = await analisarOuResponder(req, res, "cadastrar", d, b.frames, chaves, conta);
    if (!r) return;
    a = r;
    modo = d.modo;
  }
  const d = { modo };
  try {
    const r = await emFila(async () => {
      // A leitura pendente não reconheceu o dono desta conta: se ela já tem rosto, não troca por este.
      if (pend && (indice.has(conta) || (await loja.tem(conta)))) return { decisao: "conta_com_rosto", nota: null };
      const { melhor } = ranquear(indice.values(), a.vetor, a.modelo, conta);
      const nota = melhor?.nota ?? null;
      const decisao = decidirCadastro(nota);
      if (decisao !== "gravar") return { decisao, nota };
      const consentimentoEm = new Date().toISOString();
      await loja.gravar({ conta, cifra: cifrar(a.vetor, conta), modelo: a.modelo, consentimentoEm, termoVersao: TERMO_VERSAO });
      indice.set(conta, { conta, modelo: a.modelo, vetor: a.vetor });
      return { decisao, nota };
    });
    if (r.decisao === "conta_com_rosto") {
      log("cadastrar", conta, null, "conta_com_rosto", { modo: d.modo });
      return res.status(409).json({ erro: "Esta conta já tem um rosto cadastrado. Para trocar, apague o cadastro atual antes." });
    }
    if (r.decisao === "duplicata") {
      falhou(chaves);
      log("cadastrar", conta, r.nota, "duplicata", { modo: d.modo, a });
      return res.status(409).json({ duplicata: true, erro: "Este rosto já está cadastrado em outra conta. Entre com o rosto para abrir essa conta." });
    }
    if (r.decisao === "duvida") {
      // Não conta como falha: costuma ser a própria pessoa com outra captura, não um ataque.
      log("cadastrar", conta, r.nota, "duvida", { modo: d.modo, a });
      return res.status(409).json({ duplicata: true, erro: "Parece que você já tem uma conta com rosto. Entre com o rosto para abri-la; se não for você, tente o cadastro de novo com boa luz." });
    }
    // A entrada que não achou cadastro contou como falha; era um usuário novo, então ela sai da conta.
    if (pend) desfazerFalha(pend.chaves, pend.falhaEm);
    // A nota do mais parecido vai para o log também quando grava: é com ela que se recalibra a faixa.
    log("cadastrar", conta, r.nota, "gravado", { modo: d.modo, a });
    res.json({ ok: true });
  } catch (e) {
    console.error("[rosto] gravar falhou", curto(conta), e.message);
    res.status(500).json({ erro: "Não consegui guardar seu cadastro agora. Tente de novo em instantes." });
  } finally {
    // Gravado, o vetor passa a ser o do índice; em qualquer outro desfecho a leitura pendente é zerada.
    if (pend && indice.get(conta)?.vetor !== pend.vetor) pend.vetor.fill(0);
  }
});

// "Agora não" ou janela fechada depois de uma entrada que não achou cadastro: a leitura é descartada na hora.
rotasRosto.post("/api/rosto/descartar", json, (req, res) => {
  const b = req.body ?? {};
  const p = typeof b.pendente === "string" ? pendentes.get(b.pendente) : undefined;
  if (p && p.ip === ipDe(req)) descartarPendente(b.pendente);
  res.json({ ok: true });
});

rotasRosto.post("/api/rosto/entrar", json, async (req, res) => {
  if (!rostoEstado().ligado || !(await garantirIndice())) return indisponivel(res);
  const b = req.body ?? {};
  if (b.consentimento !== true) return res.status(400).json({ erro: "Marque a autorização para usar a câmera e o reconhecimento." });
  const atual = await contaDe(req).catch(() => null);
  const chaves = chavesDe(req, atual);
  const bloqueio = permitir(chaves, "tentativas");
  if (bloqueio) return res.status(429).json({ erro: bloqueio });
  const d = consumirDesafio(b.nonce, "entrar", ipDe(req));
  if (typeof d === "string") return res.status(400).json({ erro: d });
  if (!framesValidos(b.frames, d.passos.length)) return res.status(400).json({ erro: "Fotos inválidas. Recomece." });

  const a = await analisarOuResponder(req, res, "entrar", d, b.frames, chaves, null);
  if (!a) return;
  const dec = decidir(indice.values(), a.vetor, a.modelo);
  if (dec.resultado !== "aceito" || !dec.conta) {
    const falhaEm = Date.now();
    falhou(chaves);
    // Caminho único: o rosto sem cadastro (a vivacidade já passou acima) pode virar o cadastro desta conta, depois
    // do termo. Só quando o cadastro passaria (nada parecido em outra conta: nem duplicata nem dúvida) e quando a
    // conta do navegador ainda não tem rosto: senão o cadastro trocaria o rosto do dono por um que não o reconheceu.
    const contaTemRosto = atual ? indice.has(atual) || (await loja.tem(atual).catch(() => true)) : false;
    const parecido = ranquear(indice.values(), a.vetor, a.modelo, atual ?? undefined).melhor?.nota ?? null;
    const podeCadastrar = !contaTemRosto && decidirCadastro(parecido) === "gravar";
    log("entrar", null, dec.nota, podeCadastrar ? `${dec.resultado}+oferece_cadastro` : dec.resultado, { modo: d.modo, a });
    if (podeCadastrar) {
      // Nada é gravado aqui: o vetor fica só em memória, preso a um token, até o aceite do termo (ou o descarte).
      const pendente = guardarPendente({ vetor: a.vetor, modelo: a.modelo, ip: ipDe(req), conta: atual, chaves, modo: d.modo, falhaEm });
      return res.status(404).json({ naoReconhecido: true, podeCadastrar: true, pendente, validoPor: PENDENTE_MS / 1000 });
    }
    // Mesma mensagem para "nota baixa", "ambíguo" e "parecido demais com outro cadastro": não revela qual foi.
    return res.status(404).json({
      naoReconhecido: true,
      erro: "Não reconheci seu rosto. Tente de novo com luz de frente, sozinho na imagem, ou use o e-mail.",
    });
  }
  const estado = await estadoConta(dec.conta).catch((e) => {
    console.error("[rosto] conferir conta", e.message);
    return null;
  });
  if (!estado) {
    // Conta sumiu (tabela apagada à mão, por exemplo): o cadastro órfão sai junto.
    indice.delete(dec.conta);
    await loja.apagar(dec.conta).catch(() => {});
    log("entrar", dec.conta, dec.nota, "conta_inexistente", { modo: d.modo, a });
    return res.status(404).json({ erro: "Não reconheci seu rosto com segurança. Use o e-mail." });
  }
  // O navegador estava numa conta sem rosto (ex.: criou a conta antes de entrar): os passes e o saldo dela
  // vêm junto, senão somem da vista quando o id trocar. Conta com rosto é de alguém: essa nunca é fundida.
  const trazidos = await trazerDoNavegador(atual, dec.conta).catch(() => 0);
  log("entrar", dec.conta, dec.nota, "aceito", { modo: d.modo, a });
  // Sem cookie de sessão no jogo (ver o topo): o cliente troca o id local por esta conta.
  res.json({
    ok: true, conta: estado.id, email: estado.email, saldo: estado.saldo,
    passes: estado.passes, gratisUsado: estado.gratisUsado, gratisExpiraEm: estado.gratisExpiraEm,
    modelo: a.modelo, trazidos,
  });
});

// Exclusão imediata a pedido do titular (quem tem a conta no navegador). Não depende do serviço, da chave
// nem do índice: apaga na loja e, se estiver lá, no índice.
rotasRosto.post("/api/rosto/apagar", async (req, res) => {
  const conta = await contaDe(req).catch(() => null);
  if (!conta) return res.status(400).json({ erro: "Nenhuma conta neste navegador." });
  try {
    await loja.apagar(conta);
    indice.delete(conta);
    log("apagar", conta, null, "apagado");
    res.json({ ok: true });
  } catch (e) {
    console.error("[rosto] apagar falhou", curto(conta), e.message);
    res.status(500).json({ erro: "Não consegui apagar agora. Tente de novo em instantes." });
  }
});

/** Para o log de subida. */
export function rostoDescricao() {
  const e = rostoEstado();
  return e.ligado ? `ligado · serviço ${URL_SERVICO} · loja em ${lojaRostosDescricao()} · limiar ${LIMIAR} margem ${MARGEM}` : `desligado (${e.motivo})`;
}
if (rostoEstado().ligado) void garantirIndice();
