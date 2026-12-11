/* Valuation: o jogo da rodada — by Quick Solutions AI
   Jogo educativo inspirado no Game-Anything (HKUDS, MIT): as regras ensinam.
   Créditos e rosto seguem o padrão do Enxame (plano de 08/12/2026).
   Preços aprovados em 10/12/2026: 5 partidas grátis por conta (grátis
   expira em 14 dias), depois pacotes de 5 créditos por R$ 5 e 10 créditos
   por R$ 10 (R$ 1 por rodada); créditos pagos não expiram. Sem plano Pro.
   MODO DEMONSTRAÇÃO: conta, créditos e rosto ficam neste navegador (localStorage).
   Por isso o rosto cadastrado num aparelho NÃO aparece em outro: cada navegador tem
   a sua conta (o Mac é uma, o celular é outra). O caminho entre aparelhos é entrar
   por e-mail e vincular o rosto lá com 1 foto (ver oferecerVinculo). Com o backend
   ligado (API_BASE), a conta e o rosto vivem no servidor e o rosto vale em qualquer
   aparelho — ver server/rosto.js e as migrações do schema game_valuation.
   Em produção, tudo vive no dbEngenho, schema game_valuation (ver db/ e server/). */
"use strict";

/* ---------------- util ---------------- */
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const BRL = (v) => "R$ " + v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
const BRL2 = (v) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtMi = (v) => "R$ " + v.toFixed(2).replace(".", ",") + " mi";
const uid = (n = 24) => { const c = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"; let s = ""; const a = new Uint8Array(n); crypto.getRandomValues(a); for (const x of a) s += c[x % 64]; return s; };
function show(id) { $$(".screen").forEach((s) => (s.hidden = true)); $(id).hidden = false; window.scrollTo(0, 0); }
function msg(el, text, kind = "") { const e = $(el); e.textContent = text; e.className = "msg " + kind; }
function logGame(text) { const d = document.createElement("p"); d.textContent = text; $("#gameLog").prepend(d); }

/* ---------------- medição (Vercel Web Analytics) ----------------
   Acessos, visitantes, origem e aparelho vêm sozinhos do script da Vercel (pageview).
   Os eventos do jogo passam todos por medir(): no plano Pro a Vercel guarda no máximo
   2 propriedades por evento, só string/número/booleano, até 255 caracteres. Nunca vai
   e-mail, id de conta nem nada do rosto. Partidas do admin não contam; para testar sem
   sujar os números, abra o site com ?medir=0 uma vez (fica lembrado neste navegador).
   O script só carrega no site publicado: em localhost a rota /_vercel/insights não existe.
   Etapa 2 (banco + painel no jogo): acrescentar um segundo destino aqui dentro. */
window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
const EVENTOS = []; // cópia local dos eventos (inspeção e testes)
const NAO_MEDIR = "qv_nao_medir";
try {
  const q = new URLSearchParams(location.search).get("medir");
  if (q === "0") localStorage.setItem(NAO_MEDIR, "1");
  if (q === "1") localStorage.removeItem(NAO_MEDIR);
} catch {}
const NO_AR = location.protocol === "https:" && !/^(localhost|127\.|\[::1\]$)/.test(location.hostname);
if (NO_AR) {
  const s = document.createElement("script");
  s.defer = true; s.src = "_vercel/insights/script.js"; // relativo ao <base>: em /game-valuation/ a medição vai para o projeto do jogo
  s.dataset.endpoint = new URL("_vercel/insights", document.baseURI).pathname;
  document.head.append(s);
}
function medir(nome, dados) {
  try {
    if (localStorage.getItem(NAO_MEDIR) === "1" || ehAdmin(conta)) return;
  } catch {}
  const data = {};
  for (const [k, v] of Object.entries(dados || {}).slice(0, 2)) {
    data[k] = typeof v === "string" ? v.slice(0, 255) : (typeof v === "number" || typeof v === "boolean" || v === null) ? v : String(v).slice(0, 255);
  }
  EVENTOS.push({ nome, data });
  window.va("event", Object.keys(data).length ? { name: nome, data } : { name: nome });
}
const inicioPartida = { em: 0 };

/* ---------------- conta e créditos (padrão Enxame, modo demonstração) ---------------- */
const LS_KEY = "qv_conta_v1";
const GRATIS_DIAS = 14;
const PRECOS = {
  pacote5:  { nome: "Pacote 5 rodadas",  centavos: 500,  desc: "5 rodadas (R$ 1 cada)",  usos: 5,  dias: 3650 },
  pacote10: { nome: "Pacote 10 rodadas", centavos: 1000, desc: "10 rodadas (R$ 1 cada)", usos: 10, dias: 3650 },
};
// Admin: a conta do Marcelo não tem limite. O rosto cadastrado fica ligado a
// esta conta, então entrar por rosto ou por e-mail dá admin automaticamente.
const ADMIN_EMAILS = ["soufrater@gmail.com", "contato@quicksolutions-ai.com"];
function ehAdmin(c) { return !!c && ADMIN_EMAILS.includes((c.email || "").toLowerCase()); }
// Monetização DESLIGADA em 10/12/2026 (decisão do Marcelo): o jogo virou atração
// gratuita (LinkedIn) — todo mundo joga ilimitado, sem pagar. Preços, loja e as
// travas de crédito continuam no código abaixo; para religar a cobrança, volte
// MONETIZACAO_OFF para false. O admin acima continua valendo.
const MONETIZACAO_OFF = true;
function carregarConta() { try { return JSON.parse(localStorage.getItem(LS_KEY) || "null"); } catch { return null; } }
function salvarConta(c) { localStorage.setItem(LS_KEY, JSON.stringify(c)); }
function novaConta(email) {
  const c = {
    id: uid(), email: email || null, criadoEm: new Date().toISOString(),
    gratisExpiraEm: new Date(Date.now() + GRATIS_DIAS * 864e5).toISOString(),
    gratisRestantes: 5, passes: [], extrato: [], partidas: [], rosto: null,
  };
  c.extrato.push({ em: c.criadoEm, tipo: "bonus", creditos: 5, detalhe: "5 partidas grátis (expira em 14 dias)" });
  salvarConta(c);
  setTimeout(() => nuvem.sincronizar()); // depois de quem chamou atribuir a conta
  return c;
}
let conta = carregarConta();
// Migração do modelo antigo (1 grátis, booleano) para o aprovado em 10/12/2026
// (5 grátis, contador): quem já jogou a grátis fica com 4 restantes —
// o total por conta continua 5. Contas novas já nascem com gratisRestantes: 5.
if (conta && typeof conta.gratisRestantes !== "number") {
  conta.gratisRestantes = conta.gratisUsado ? 4 : 5;
  delete conta.gratisUsado;
  salvarConta(conta);
}
function passeAtivo(c, agora = Date.now()) {
  return (c.passes || []).filter((p) => Date.parse(p.expiraEm) > agora && (p.restantes === null || p.restantes > 0))
    .sort((a, b) => b.expiraEm.localeCompare(a.expiraEm));
}
function temPro(c, agora = Date.now()) { return passeAtivo(c, agora).some((p) => p.plano === "pro"); }
function podeJogar(c, agora = Date.now()) {
  if (!c) return { ok: false, motivo: "sem conta" };
  if (MONETIZACAO_OFF) return { ok: true, via: "grátis" };
  if (ehAdmin(c)) return { ok: true, via: "admin" };
  if (temPro(c, agora)) return { ok: true, via: "Pro" };
  if (passeAtivo(c, agora).length) return { ok: true, via: "passe" };
  if ((c.gratisRestantes ?? 0) > 0 && Date.parse(c.gratisExpiraEm) > agora) return { ok: true, via: "grátis" };
  return { ok: false, motivo: "sem passe" };
}
function consumirPartida(c) {
  const agora = Date.now();
  if (MONETIZACAO_OFF) return "grátis";
  if (ehAdmin(c)) return "admin";
  if (temPro(c, agora)) return "Pro";
  const ps = passeAtivo(c, agora);
  if (ps.length) { const p = ps[0]; if (p.restantes !== null) p.restantes -= 1; return p.plano; }
  if ((c.gratisRestantes ?? 0) > 0 && Date.parse(c.gratisExpiraEm) > agora) {
    c.gratisRestantes -= 1;
    if (c.gratisRestantes === 0) {
      // Regra do Enxame: depois da última partida grátis, o bônus expira na hora.
      c.extrato.push({ em: new Date().toISOString(), tipo: "ajuste", valor: 0, detalhe: "Bônus de boas-vindas usado (5 partidas grátis)" });
    }
    return "grátis";
  }
  return null;
}
function comprar(c, plano) {
  const p = PRECOS[plano]; const agora = new Date();
  const passe = { id: uid(12), plano, tamanho: p.desc, restantes: p.usos === 0 ? null : p.usos,
    expiraEm: new Date(agora.getTime() + p.dias * 864e5).toISOString(), compra: uid(12) };
  c.passes.push(passe);
  c.extrato.push({ em: agora.toISOString(), tipo: "compra", valor: p.centavos / 100, detalhe: `${p.nome} — ${BRL2(p.centavos / 100)} (demonstração, sem cobrança real)` });
  salvarConta(c); return passe;
}
function registrarPartida(c, resumo, decisoes) {
  c.partidas.push({ ...resumo, id: uid(), em: new Date().toISOString(), decisoes });
  salvarConta(c);
  nuvem.sincronizar();
}

/* ---------------- nuvem: conta, partidas e rosto no banco ----------------
   Fala com a função da Vercel (game/api/jogo.js → Supabase, schema game_valuation). Se ela não
   existir (servidor local sem DATABASE_URL, rede fora), o jogo segue igual, só no navegador:
   nada aqui bloqueia o jogo nem mostra erro. O que vai para o banco:
   - a conta (id aleatório + e-mail, se a pessoa deu) e o resumo de cada partida;
   - o rosto: só o vetor de 128 números, e só de quem tem e-mail e aceitou o termo desta versão.
     É cifrado lá (AES-256-GCM). Serve para recuperar a conta em outro aparelho: e-mail + rosto. */
const nuvem = {
  ligada: false, rosto: false, pronta: null,
  iniciar() {
    this.pronta ??= fetch("api/jogo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "estado" }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { this.ligada = Boolean(j?.banco); this.rosto = this.ligada && Boolean(j?.rosto); })
      .catch(() => {});
    return this.pronta;
  },
  async chamar(acao, dados) {
    await this.iniciar();
    if (!this.ligada) return null;
    try {
      const r = await fetch("api/jogo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao, ...dados }) });
      return await r.json();
    } catch { return null; }
  },
  /** Garante a conta no banco e manda as partidas que ainda não foram. Idempotente. */
  async sincronizar() {
    if (!conta) return;
    await this.iniciar();
    if (!this.ligada) return;
    const c = conta;
    const r = await this.chamar("conta", { id: c.id, email: c.email ?? null });
    if (!r?.ok) return;
    if (r.emailEmUso !== c.emailEmUso) { c.emailEmUso = r.emailEmUso || undefined; salvarConta(c); }
    for (const p of c.partidas) {
      if (p.sinc) continue;
      if (!p.id) p.id = uid();
      const ok = await this.chamar("partida", { conta: c.id, partida: { id: p.id, em: p.em, status: p.status, pre: p.pre, dil: p.dil, runway: p.runway, cred: p.cred, decisoes: p.decisoes } });
      if (ok?.ok) p.sinc = true;
    }
    if (c === conta) salvarConta(c);
  },
};

/* ---------------- rosto (padrão Enxame) ----------------
   Enxame (public/rosto.js + src/rosto.ts + rosto/servico.py): a tela só orienta —
   prévia espelhada com oval, instruções passo a passo com setas, barra de progresso e
   pontos por passo. Os frames vão SEM espelho, com o lado maior em até 640 px, para o
   serviço interno `rosto` (uniface: RetinaFace + HyperFace IR_50, 512 dimensões, e
   MiniFASNet de vivacidade), que devolve só o embedding. O servidor guarda o embedding
   cifrado (AES-256-GCM, AAD = id da conta) e decide 1:N (limiar 0,55, margem 0,1;
   duplicata 0,45, dúvida 0,3). Termo LGPD art. 11.
   MODO DEMONSTRAÇÃO (API_BASE vazio, sem backend): a análise roda neste navegador com
   face-api.js (128 dimensões) e o embedding fica só aqui (localStorage). Cadastro em
   1 foto só: o fluxo de 3 fotos/desafios (piscada, giro) só entra se a foto única não
   gerar um descritor usável. Os modelos são aquecidos em segundo plano assim que a
   tela de login abre; ao abrir, se a conta já tem rosto e já autorizou antes, a
   leitura começa sozinha, com teto rígido e volta imediata para o e-mail se falhar.
   Com o backend ligado (API_BASE com a URL do servidor),
   o jogo usa o serviço e não carrega modelo nenhum no navegador — ver server/rosto.js. */
const API_BASE = ""; // URL do backend do jogo (ex.: https://api.exemplo.com). Vazio = demonstração local.
/* Modo local (face-api.js, 128 dimensões). Os descritores desse modelo são comparados por
   DISTÂNCIA EUCLIDIANA, sem normalizar: é a métrica com que ele foi treinado (o FaceMatcher da
   própria biblioteca usa 0,6). Até 10/12/2026 o jogo usava cosseno ≥ 0,55, limiar copiado do
   modelo de 512 dimensões do servidor: com face-api, rostos de pessoas diferentes passam disso
   com folga, então qualquer pessoa entrava na conta cadastrada neste navegador.
   DIST_LIMIAR 0,5 é mais rígido que o 0,6 da biblioteca: prefere pedir o e-mail a abrir a conta
   errada. DIST_CONSISTENCIA: as amostras de uma leitura têm de concordar entre si. */
const ROSTO = {
  DIST_LIMIAR: 0.5, DIST_MARGEM: 0.08, DIST_CONSISTENCIA: 0.4,
  AMOSTRAS: 3, LEITURA_MS: 8000,
  MODELO_LOCAL: "face-api-128-euclid-v2",
  // 2026-12-10.3: o rosto passa a ter cópia no banco (contas com e-mail). Quem cadastrar de agora
  // em diante aceita este texto; os cadastros antigos seguem só no navegador até um novo cadastro.
  TERMO_VERSAO: "2026-12-10.3",
  TERMO: [
    "Ao cadastrar seu rosto, você autoriza a Quick Soluções de TI Ltda. a tratar um dado biométrico seu (LGPD, art. 11, I) com uma única finalidade: reconhecer você para abrir a sua conta do Valuation, neste e em outros aparelhos.",
    "A câmera analisa alguns quadros na hora, neste aparelho. Nenhuma imagem é guardada nem enviada a lugar nenhum: só sai daqui uma representação numérica do rosto (128 números).",
    "Essa representação fica cifrada neste navegador e, se a sua conta tiver e-mail, também no nosso banco de dados (Supabase, servidores nos EUA), cifrada com AES-256 e ligada só à sua conta. Para entrar em outro aparelho, você informa o e-mail e o rosto confirma que é você.",
    "Guardamos até você apagar. O botão \"Apagar meu rosto\" exclui na hora a cópia deste navegador e a do banco.",
    "O rosto não é obrigatório: dá para jogar sem cadastro ou só com o e-mail.",
    "Detalhes, operadores e seus direitos na política de privacidade (privacidade.html).",
  ],
};
// Leitura boa: um rosto só, nítido, perto, no centro e de frente, com luz.
const QUALIDADE = { score: 0.6, ladoMin: 0.22, centro: 0.22, giroMin: 0.35, giroMax: 0.65, brilhoMin: 30 };
const LADO_MAX = 640;
// Piscada: o olho fica fechado ~1 s e a foto sai no fim do passo, com tempo de reagir à instrução.
const MS_PASSO = { frente: 2200, esquerda: 2600, direita: 2600, abertos: 1300, fecha_direito: 1800, fecha_esquerdo: 1800 };
// Entrada passiva: espera a câmera acertar luz e foco, depois 1 foto só de frente.
const MS_PASSIVO = { aquecer: 900 };
const TEXTO = {
  frente: ["Olhe de frente para a câmera", "•"],
  esquerda: ["Vire o rosto devagar para a sua esquerda", "←"],
  direita: ["Vire o rosto devagar para a sua direita", "→"],
  // Olho DA PESSOA, nunca o lado da tela: a prévia é espelhada e "da tela" confundiria.
  abertos: ["Olhe para a câmera com os dois olhos abertos", "◉"],
  fecha_direito: ["Feche só o seu olho direito", "–"],
  fecha_esquerdo: ["Feche só o seu olho esquerdo", "–"],
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const FACE = { modelos: false, stream: null, fluxo: null, pendente: null, estado: null };
const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); };
/** Média simples dos descritores, SEM normalizar (a distância euclidiana do face-api usa o vetor cru). */
function faceMedia(descs) {
  const n = descs[0].length, m = new Array(n).fill(0);
  descs.forEach((d) => d.forEach((v, i) => (m[i] += v / descs.length)));
  return m;
}

/* ---------------- gravação: embedding cifrado neste navegador ----------------
   AES-256-GCM com WebCrypto. A chave é gerada como NÃO EXTRAÍVEL e guardada no IndexedDB:
   o script consegue usá-la, mas ninguém consegue lê-la nem copiá-la para outro lugar. O
   localStorage guarda só iv + cifra; AAD = id da conta (a cifra de uma conta não abre em outra).
   "Apagar meu rosto" apaga o cadastro E a chave: o que sobrar em backup fica ilegível. */
const ROSTO_IDB = "qv_rosto";
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function abrirIdb() {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(ROSTO_IDB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("chaves");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
}
async function idbOp(modo, fn) {
  const db = await abrirIdb();
  try {
    return await new Promise((ok, erro) => {
      const tx = db.transaction("chaves", modo);
      const req = fn(tx.objectStore("chaves"));
      tx.oncomplete = () => ok(req?.result);
      tx.onerror = tx.onabort = () => erro(tx.error);
    });
  } finally { db.close(); }
}
async function chaveRosto(criar) {
  let k = await idbOp("readonly", (s) => s.get("rosto")).catch(() => null);
  if (!k && criar) {
    k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    await idbOp("readwrite", (s) => s.put(k, "rosto"));
  }
  return k || null;
}
const apagarChaveRosto = () => idbOp("readwrite", (s) => s.delete("rosto")).catch(() => {});
async function cifrarRosto(vetor, contaId) {
  const k = await chaveRosto(true);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const claro = Float32Array.from(vetor);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(contaId) }, k, claro);
  claro.fill(0);
  return { iv: b64(iv), cifra: b64(new Uint8Array(ct)) };
}
/** Vetor decifrado, ou null (sem chave neste navegador, chave trocada ou cifra adulterada). */
async function decifrarRosto(r, contaId) {
  if (!r?.cifra || !r?.iv) return null;
  const k = await chaveRosto(false);
  if (!k) return null;
  try {
    const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(r.iv), additionalData: new TextEncoder().encode(contaId) }, k, deB64(r.cifra));
    const f = new Float32Array(claro);
    return f.length === 128 ? Array.from(f) : null;
  } catch { return null; }
}
/** Cadastro local com o modelo e o formato atuais (cifrado). Os antigos não servem mais. */
const rostoLocalValido = (r) => !!r && r.modelo === ROSTO.MODELO_LOCAL && !!r.cifra;
// Migração: cadastros antigos guardavam o descritor EM TEXTO PURO no localStorage e eram
// comparados por cosseno. Esse dado biométrico sai daqui agora; a pessoa vincula de novo
// (já cifrado, com o limiar novo). O cadastro remoto (sem descritor) não é tocado.
if (conta?.rosto?.descritor) {
  conta.rosto.descritor.fill(0);
  conta.rosto = null;
  conta.rostoRevincular = true;
  salvarConta(conta);
}

function h(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === false || v == null) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) e.append(f);
  return e;
}
// replaceChildren escreve null/false como texto ("null" aparecia na tela do rosto): filtra antes.
const trocar = (el, ...filhos) => el.replaceChildren(...filhos.flat().filter((f) => f != null && f !== false));

// Navegador embutido de app (WhatsApp, Instagram, Facebook, TikTok, LinkedIn…): no Android quase nunca libera a câmera.
const _ua = navigator.userAgent;
const _android = /Android/i.test(_ua);
const _embutido = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|TikTok|musical_ly|LinkedInApp|Snapchat|GSA\//i.test(_ua) || (_android && /; wv\)/.test(_ua));

function erroCamera(e) {
  if (!window.isSecureContext) return "A câmera só funciona em conexão segura (https).";
  if (_embutido) return "Este navegador de dentro do app não libera a câmera. Abra a página no Chrome (ou no Safari, no iPhone) e tente de novo.";
  if (e?.name === "NotAllowedError" || e?.name === "SecurityError") {
    return _android
      ? "A câmera está bloqueada para este site. No Chrome, toque no ícone ao lado do endereço, em Permissões, e ative a Câmera. Depois toque em Tentar de novo."
      : "Você não liberou a câmera. Libere o acesso nas permissões do navegador ou use o e-mail.";
  }
  if (e?.name === "NotFoundError" || e?.name === "OverconstrainedError") return "Não encontrei uma câmera neste aparelho. Use o e-mail.";
  if (e?.name === "NotReadableError") return "A câmera está em uso por outro app. Feche-o (ou reinicie o navegador) e tente de novo.";
  if (e?.name === "SemImagem") return "A câmera abriu mas não mostrou imagem. Feche outros apps que usam a câmera e tente de novo.";
  return "Não consegui abrir a câmera. Use o e-mail.";
}

/** Espera a câmera mostrar imagem de verdade (no Android pode levar alguns segundos). */
async function esperarImagem(video, meu, ms = 8000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    if (meu.cancelado) return false;
    if (video.readyState >= 2 && video.videoWidth > 0 && !video.paused) return true;
    if (video.paused) await video.play().catch(() => {});
    await espera(100);
  }
  return false;
}

/** Brilho médio de uma miniatura do vídeo (0 a 255): tela preta indica câmera ainda acordando. */
function brilho(video) {
  const c = document.createElement("canvas");
  c.width = 32; c.height = 24;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(video, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let s = 0;
  for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  return s / (d.length / 4);
}

/** Frame atual SEM espelho, com o lado maior em até 640 px, em JPEG base64. */
function quadro(video) {
  const w = video.videoWidth || 640;
  const hgt = video.videoHeight || 480;
  const f = Math.min(1, LADO_MAX / Math.max(w, hgt));
  const c = document.createElement("canvas");
  c.width = Math.round(w * f);
  c.height = Math.round(hgt * f);
  c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
  const dados = c.toDataURL("image/jpeg", 0.85);
  c.width = c.height = 0;
  return dados;
}

async function faceModelos() {
  if (FACE.modelos) return true;
  if (typeof faceapi === "undefined") return false;
  try {
    // O tfjs precisa do backend pronto antes de carregar os modelos. Com WebGL (celular/computador
    // normal) ele inicializa sozinho; sem WebGL (headless, alguns WebViews) o fallback é o wasm,
    // que só inicializa com setBackend explícito — sem isto o loadFromUri falha com "backend 'wasm'
    // has not yet been initialized".
    await faceapi.tf.ready().catch(() => {});
    if (!["webgl", "wasm"].includes(faceapi.tf.getBackend())) {
      await faceapi.tf.setBackend("wasm");
      await faceapi.tf.ready();
    }
    const base = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model";
    const carregar = (async () => {
      await faceapi.nets.tinyFaceDetector.loadFromUri(base);
      await faceapi.nets.faceLandmark68TinyNet.loadFromUri(base);
      await faceapi.nets.faceRecognitionNet.loadFromUri(base);
    })();
    await Promise.race([carregar, espera(20000).then(() => { throw new Error("tempo esgotado"); })]);
    FACE.modelos = true; return true;
  } catch (e) { console.warn("face-api: modelos indisponíveis", e); return false; }
}

/** Aquecimento em segundo plano: começa assim que a tela de login abre, para a
    leitura ser instantânea quando o usuário pedir (ou quando ela começar sozinha).
    Espera o script do face-api aparecer (defer/CDN) e carrega os modelos uma vez só;
    quem chama recebe a mesma promise — nunca carrega duas vezes. */
let FACE_AQUECIMENTO = null;
function aquecerFace() {
  if (API_BASE) return null;
  if (FACE.modelos) return Promise.resolve(true);
  if (FACE_AQUECIMENTO) return FACE_AQUECIMENTO;
  FACE_AQUECIMENTO = (async () => {
    const fim = Date.now() + 15000;
    while (typeof faceapi === "undefined" && Date.now() < fim) await espera(250);
    if (typeof faceapi === "undefined") return false;
    return faceModelos();
  })();
  return FACE_AQUECIMENTO;
}

function _pt(lm, i) { const p = lm.positions[i]; return [p.x, p.y]; }
function _earOlho(lm, idx) {
  const o = idx.map((i) => _pt(lm, i));
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  return (d(o[1], o[5]) + d(o[2], o[4])) / (2 * d(o[0], o[3]));
}
/** EAR dos dois olhos. Pontos 36–41: olho direito DA PESSOA; 42–47: olho esquerdo. */
function olhosDe(lm) {
  return { dir: _earOlho(lm, [36, 37, 38, 39, 40, 41]), esq: _earOlho(lm, [42, 43, 44, 45, 46, 47]) };
}
/** Razão nariz/olhos (sem unidade): de frente ≈ 0,5; virou para a esquerda da pessoa → perto de 1. */
function giroDe(lm) {
  const xDir = (_pt(lm, 36)[0] + _pt(lm, 39)[0]) / 2; // olho direito da pessoa = lado esquerdo da imagem
  const xEsq = (_pt(lm, 42)[0] + _pt(lm, 45)[0]) / 2;
  const nariz = _pt(lm, 30)[0];
  if (xEsq - xDir < 1) return null;
  return (nariz - xDir) / (xEsq - xDir);
}
async function landmarksDe(video) {
  const det = await faceapi.detectSingleFace(video, new faceapi.TinyFaceDetectorOptions()).withFaceLandmarks(true);
  return det ? det.landmarks : null;
}
/**
 * Uma amostra do vídeo com controle de qualidade. Antes o jogo pegava o quadro que estivesse
 * na tela depois de 900 ms, com qualquer rosto que o detector achasse (o mais forte, mesmo com
 * duas pessoas), de lado, longe ou borrado — e esse quadro virava o cadastro.
 * Devolve { descritor } ou { problema } com a instrução para a pessoa corrigir.
 */
async function lerAmostra(video) {
  const dets = await faceapi
    .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 }))
    .withFaceLandmarks(true).withFaceDescriptors();
  if (!dets?.length) return { problema: "Não vejo seu rosto. Encaixe o rosto no oval." };
  if (dets.length > 1) return { problema: "Tem mais de um rosto na imagem. Fique sozinho na frente da câmera." };
  const d = dets[0];
  const W = video.videoWidth, H = video.videoHeight, box = d.detection?.box;
  if ((d.detection?.score ?? 0) < QUALIDADE.score) return { problema: "Imagem pouco nítida. Melhore a luz e segure firme." };
  if (!box || !W || !H) return { problema: "Não vejo seu rosto. Encaixe o rosto no oval." };
  if (box.width < QUALIDADE.ladoMin * Math.min(W, H)) return { problema: "Aproxime o rosto da câmera." };
  const cx = (box.x + box.width / 2) / W - 0.5, cy = (box.y + box.height / 2) / H - 0.5;
  if (Math.abs(cx) > QUALIDADE.centro || Math.abs(cy) > QUALIDADE.centro) return { problema: "Centralize o rosto no oval." };
  const g = giroDe(d.landmarks);
  if (g == null || g < QUALIDADE.giroMin || g > QUALIDADE.giroMax) return { problema: "Olhe de frente para a câmera." };
  return { descritor: Array.from(d.descriptor) };
}
async function descritorDe(video) {
  try { return (await lerAmostra(video)).descritor ?? null; } catch { return null; }
}

/**
 * Leitura completa: junta AMOSTRAS boas seguidas (cerca de 1 a 2 s olhando para a câmera),
 * orientando a pessoa ao vivo, e só aceita se elas concordarem entre si. Devolve { media },
 * { erro } ou null (cancelada). As amostras são zeradas; fica só a média.
 */
async function lerRosto(video, meu, aviso) {
  const boas = [];
  const fim = Date.now() + ROSTO.LEITURA_MS;
  let problema = null;
  while (Date.now() < fim && !meu.cancelado && boas.length < ROSTO.AMOSTRAS) {
    const t0 = Date.now();
    if (brilho(video) < QUALIDADE.brilhoMin) problema = "Está escuro. Procure uma luz de frente para o rosto.";
    else {
      let a;
      try { a = await lerAmostra(video); } catch { a = { problema: "Não consegui analisar a imagem. Segure firme." }; }
      if (a.descritor) { boas.push(a.descritor); problema = null; }
      else problema = a.problema;
    }
    aviso(problema ?? (boas.length < ROSTO.AMOSTRAS ? "Isso, segure assim…" : "Pronto."), boas.length / ROSTO.AMOSTRAS);
    const gasto = Date.now() - t0;
    if (gasto < 150) await espera(150 - gasto);
  }
  if (meu.cancelado) { boas.forEach((b) => b.fill(0)); return null; }
  if (boas.length < ROSTO.AMOSTRAS) { boas.forEach((b) => b.fill(0)); return { erro: problema ?? "Não consegui uma leitura boa do rosto." }; }
  const media = faceMedia(boas);
  const oscilou = boas.some((b) => dist(b, media) > ROSTO.DIST_CONSISTENCIA);
  boas.forEach((b) => b.fill(0));
  if (oscilou) { media.fill(0); return { erro: "A leitura oscilou. Segure o celular firme, olhando de frente." }; }
  return { media };
}

/** Regra 1:N do Enxame, em distância: aceita só se o mais perto ficar abaixo do limiar e a uma margem do segundo. */
function decidirLocal(indice, alvo) {
  let melhor = null, segundo = Infinity;
  for (const it of indice) {
    const n = dist(it.vetor, alvo);
    if (!melhor || n < melhor.nota) { if (melhor) segundo = melhor.nota; melhor = { conta: it.conta, nota: n }; }
    else if (n < segundo) segundo = n;
  }
  if (!melhor) return { conta: null, nota: null, resultado: "vazio" };
  if (melhor.nota > ROSTO.DIST_LIMIAR) return { conta: null, nota: melhor.nota, resultado: "abaixo" };
  if (segundo - melhor.nota < ROSTO.DIST_MARGEM) return { conta: null, nota: melhor.nota, resultado: "ambiguo" };
  return { conta: melhor.conta, nota: melhor.nota, resultado: "aceito" };
}

/** Piscada: um olho sorteado, fechado 1 ou 2 vezes, com os dois abertos antes, entre e depois. */
function passosPiscadaLocal() {
  const fecha = Math.random() < 0.5 ? "fecha_direito" : "fecha_esquerdo";
  const vezes = 1 + Math.floor(Math.random() * 2);
  const passos = ["abertos"];
  for (let i = 0; i < vezes; i++) passos.push(fecha, "abertos");
  return passos;
}
function desafioLocal(para, modo) {
  const m = modo || "passivo";
  const passos = m === "passivo" ? ["frente"] // 1 foto só; os 3 passos só voltam como fallback
    : m === "piscada" ? passosPiscadaLocal()
    : ["frente", ...(Math.random() < 0.5 ? ["esquerda", "direita"] : ["direita", "esquerda"]), "frente"];
  return { nonce: uid(18), passos, modo: m, validoPor: 90 };
}

// ---------------------------------------------------------------- serviço (remoto ou demonstração local)
// A interface é a mesma do Enxame (GET /api/rosto, GET /api/rosto/desafio,
// POST /api/rosto/entrar|/cadastrar|/descartar|/apagar). Sem API_BASE, o "servidor"
// é local: mesma decisão 1:N, mesmos limiares, mas a análise é face-api.js (128 dim)
// neste navegador. Com API_BASE, nada disso roda no cliente — ver server/rosto.js.
const PENDENTES = new Map(); // token -> {vetor, criado} — leitura pendente, só em memória, 10 min
const servicoLocal = {
  async estado() {
    return { demo: true, ligado: true, cadastrado: rostoLocalValido(conta?.rosto), revincular: Boolean(conta?.rostoRevincular), temConta: Boolean(conta), termoVersao: ROSTO.TERMO_VERSAO, termo: ROSTO.TERMO };
  },
  async desafio() { return desafioLocal("entrar"); },
  desafioExtra() { return desafioLocal("entrar", "piscada"); },
  desafioGiro() { return desafioLocal("entrar", "giro"); },
  async enviar(para, { descritores, consentimento }) {
    if (!consentimento) return { ok: false, erro: "Marque o consentimento do termo para usar o rosto." };
    if (!descritores?.length) return { ok: false, erro: "Não consegui uma leitura boa do rosto. Tente de novo." };
    const media = faceMedia(descritores);
    descritores.forEach((d) => d.fill(0));
    // E-mail com rosto no banco (outro aparelho): a leitura vai para a função, que compara 1:1
    // com o rosto da conta desse e-mail e, se bater, devolve a conta e o histórico.
    if (para === "entrar" && FACE.emailNuvem) return entrarPelaNuvem(FACE.emailNuvem, media);
    // O cadastro guardado está cifrado: abre só aqui, na hora de comparar, e é zerado em seguida.
    let guardado = rostoLocalValido(conta?.rosto) ? await decifrarRosto(conta.rosto, conta.id) : null;
    if (conta?.rosto && !guardado) {
      // Não decifra (a chave sumiu com a limpeza do navegador, ou o cadastro é de formato antigo):
      // o cadastro não serve mais. Sai daqui e a leitura segue como de quem não tem cadastro.
      conta.rosto = null; conta.rostoRevincular = true; salvarConta(conta);
    }
    try {
      if (para === "entrar") {
        if (!guardado) {
          // Sem cadastro: a leitura pode virar o cadastro (fluxo pendente, como no Enxame).
          const token = uid(18);
          PENDENTES.set(token, { vetor: media, criado: Date.now() });
          return { ok: false, status: 404, naoReconhecido: true, podeCadastrar: true, pendente: token, validoPor: 600 };
        }
        const dec = decidirLocal([{ conta: conta.id, vetor: guardado }], media);
        media.fill(0);
        if (dec.resultado === "aceito") return { ok: true, nota: dec.nota };
        // Mesma mensagem para "nota baixa" e "ambíguo": não revela qual foi.
        return { ok: false, status: 404, naoReconhecido: true, erro: "Não reconheci seu rosto. Tente de novo com luz de frente, sozinho na imagem, ou use o e-mail." };
      }
      if (!conta) { media.fill(0); return { ok: false, erro: "Abra sua conta antes de cadastrar o rosto." }; }
      if (guardado) { media.fill(0); return { ok: false, status: 409, erro: "Esta conta já tem um rosto cadastrado. Para trocar, apague o cadastro atual antes." }; }
      return await gravarRostoLocal(media);
    } finally { guardado?.fill(0); }
  },
  async cadastrarPendente(token) {
    const p = PENDENTES.get(token); PENDENTES.delete(token);
    if (!p || Date.now() - p.criado > 600_000) { if (p) p.vetor.fill(0); return { ok: false, status: 410, expirou: true, erro: "A leitura do seu rosto expirou. Olhe para a câmera de novo para cadastrar." }; }
    if (!conta) conta = novaConta(null);
    if (rostoLocalValido(conta.rosto)) { p.vetor.fill(0); return { ok: false, status: 409, erro: "Esta conta já tem um rosto cadastrado. Para trocar, apague o cadastro atual antes." }; }
    return gravarRostoLocal(p.vetor);
  },
  descartarPendente(token) { const p = PENDENTES.get(token); if (p) { p.vetor.fill(0); PENDENTES.delete(token); } },
  async apagar() {
    if (conta) await nuvem.chamar("rosto_apagar", { conta: conta.id }); // apaga também a cópia do banco
    if (conta?.rosto) { conta.rosto = null; delete conta.rostoRevincular; salvarConta(conta); }
    await apagarChaveRosto();
    try { localStorage.removeItem(CHAVE_AUTORIZOU); } catch {}
    return { ok: true };
  },
};
async function entrarPelaNuvem(email, media) {
  const r = await nuvem.chamar("rosto_entrar", { email, vetor: Array.from(media) });
  if (!r?.ok) {
    media.fill(0);
    return { ok: false, status: 404, naoReconhecido: true, erro: r?.bloqueado
      ? "Muitas tentativas com este e-mail. Espere 1 hora ou jogue sem cadastro."
      : r ? "Não reconheci seu rosto para este e-mail. Tente de novo com luz de frente, sozinho na imagem."
      : "Sem conexão com o servidor. Tente de novo." };
  }
  // A conta do banco passa a ser a deste navegador. As partidas locais que ainda não tinham ido
  // para o banco vêm junto e são mandadas para a conta recuperada.
  const locais = (conta?.partidas ?? []).filter((p) => !p.sinc);
  const remotas = (r.partidas ?? []).map((p) => ({ ...p, sinc: true }));
  conta = {
    id: r.conta.id, email: r.conta.email, criadoEm: new Date().toISOString(),
    gratisExpiraEm: new Date(Date.now() + GRATIS_DIAS * 864e5).toISOString(), gratisRestantes: 5,
    passes: [], extrato: [], partidas: [...remotas, ...locais], rosto: null,
  };
  salvarConta(conta);
  FACE.emailNuvem = null;
  await gravarRostoLocal(media, { semNuvem: true }); // a próxima entrada neste aparelho é local; zera `media`
  nuvem.sincronizar();
  return { ok: true };
}

/** Grava o embedding cifrado na conta e zera o vetor em claro, dê certo ou não. Com o banco ligado
    e a conta com e-mail, manda também a cópia para o banco (cifrada lá, com a chave do servidor). */
async function gravarRostoLocal(vetor, { semNuvem = false } = {}) {
  try {
    let naNuvem = false;
    if (!semNuvem && conta.email && !conta.emailEmUso) {
      await nuvem.sincronizar(); // a conta precisa existir no banco antes do rosto
      if (nuvem.rosto && !conta.emailEmUso) {
        const r = await nuvem.chamar("rosto_cadastrar", { conta: conta.id, vetor: Array.from(vetor), consentimento: true, termoVersao: ROSTO.TERMO_VERSAO });
        naNuvem = Boolean(r?.ok);
      }
    }
    const cifrado = await cifrarRosto(vetor, conta.id);
    conta.rosto = { ...cifrado, modelo: ROSTO.MODELO_LOCAL, termoVersao: ROSTO.TERMO_VERSAO, consentimentoEm: new Date().toISOString(), nuvem: naNuvem || semNuvem };
    delete conta.rostoRevincular;
    salvarConta(conta);
    return { ok: true };
  } catch (e) {
    console.warn("rosto: não consegui cifrar o cadastro", e);
    return { ok: false, erro: "Este navegador não deixou guardar o rosto com segurança (modo anônimo ou armazenamento bloqueado). Use o e-mail." };
  } finally { vetor.fill(0); }
}

const servicoRemoto = {
  _base() { return API_BASE.replace(/\/+$/, ""); },
  // O jogo ainda não tem sessão com cookie no servidor (o Enxame tem): o backend identifica a conta do
  // navegador pelo cabeçalho x-conta-id e valida o formato + a existência em game_valuation.contas.
  // Endurecimento futuro: o servidor emitir o cookie de sessão, como o gravarCookie do Enxame.
  _h() { return { "content-type": "application/json", ...(conta?.id ? { "x-conta-id": conta.id } : {}) }; },
  async estado() {
    const r = await fetch(`${this._base()}/api/rosto`, { credentials: "include", headers: this._h() });
    if (!r.ok) throw new Error("Backend do rosto fora do ar.");
    return { demo: false, ...(await r.json()) };
  },
  async desafio(para) {
    const r = await fetch(`${this._base()}/api/rosto/desafio?para=${para}`, { cache: "no-store", credentials: "include", headers: this._h() });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || "Não consegui iniciar a verificação.");
    return j;
  },
  async enviar(para, { nonce, frames, consentimento, termoVersao }) {
    const r = await fetch(`${this._base()}/api/rosto/${para}`, {
      method: "POST", headers: this._h(), credentials: "include",
      body: JSON.stringify({ nonce, frames, consentimento, ...(para === "cadastrar" ? { termoVersao } : {}) }),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, ...j } : { ok: false, status: r.status, ...j };
  },
  async cadastrarPendente(token, termoVersao) {
    const r = await fetch(`${this._base()}/api/rosto/cadastrar`, {
      method: "POST", headers: this._h(), credentials: "include",
      body: JSON.stringify({ pendente: token, consentimento: true, termoVersao }),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, ...j } : { ok: false, status: r.status, ...j };
  },
  descartarPendente(token) {
    fetch(`${this._base()}/api/rosto/descartar`, { method: "POST", headers: this._h(), body: JSON.stringify({ pendente: token }), keepalive: true }).catch(() => {});
  },
  async apagar() {
    const r = await fetch(`${this._base()}/api/rosto/apagar`, { method: "POST", credentials: "include", headers: this._h() });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { ok: true } : { ok: false, erro: j.erro || "Não consegui apagar agora." };
  },
};
const servico = API_BASE ? servicoRemoto : servicoLocal;

async function carregarEstado() {
  try { FACE.estado = await servico.estado(); }
  catch { FACE.estado = { demo: !API_BASE, ligado: false, cadastrado: Boolean(conta?.rosto), termoVersao: ROSTO.TERMO_VERSAO, termo: ROSTO.TERMO }; }
  return FACE.estado;
}

// Autorização de entrar pelo rosto, lembrada neste aparelho: só a primeira vez pede a caixa.
const CHAVE_AUTORIZOU = "qv_rosto_autorizou";
const autorizouEntrar = () => { try { return localStorage.getItem(CHAVE_AUTORIZOU) === "1"; } catch { return false; } };
const lembrarAutorizacao = () => { try { localStorage.setItem(CHAVE_AUTORIZOU, "1"); } catch {} };

function encerrarRosto() {
  if (!FACE.fluxo) return;
  FACE.fluxo.cancelado = true;
  FACE.fluxo.stream?.getTracks().forEach((t) => t.stop());
  FACE.fluxo = null;
}
function descartarPendente() {
  if (!FACE.pendente) return;
  const token = FACE.pendente;
  FACE.pendente = null;
  servico.descartarPendente(token);
}


/* ---------------- o jogo: Vetta ---------------- */
const CENARIO = {
  nome: "Vetta", arr: 1.2, caixa: 0.54, burn: 0.09, rodada: 1.5,
  receita: [1.9, 3.0, 4.6, 6.5, 8.5],           // R$ mi, anos 1-5
  ebitdaPct: [-0.10, 0.05, 0.15, 0.22, 0.28],
  capexWc: 0.10,                                 // R$ mi/ano
  ancora: 4.0,                                   // oferta inicial do investidor (pré-money, R$ mi)
};
const fcf = () => CENARIO.receita.map((r, i) => r * CENARIO.ebitdaPct[i] - CENARIO.capexWc);
function dcf(wacc, g) {
  const f = fcf(); let pv = 0;
  f.forEach((v, i) => (pv += v / Math.pow(1 + wacc, i + 1)));
  const tv = (f[4] * (1 + g)) / (wacc - g);
  const pvTv = tv / Math.pow(1 + wacc, 5);
  return { ev: pv + pvTv, pvFcf: pv, tv, pvTv, equity: pv + pvTv + CENARIO.caixa };
}
const COMPS = [
  { id: "nuvem", nome: "Nuvem Contábil", desc: "SaaS B2B brasileiro, early-stage, crescendo 6% ao mês", mult: 5.0, ok: true },
  { id: "clinica", nome: "ClínicaSoft", desc: "Healthtech brasileira, early-stage, ARR R$ 900 mil", mult: 6.0, ok: true },
  { id: "gestao", nome: "GestãoMed", desc: "SaaS brasileiro para gestão de clínicas, early-stage", mult: 5.5, ok: true },
  { id: "eua", nome: "SaaS listado nos EUA", desc: "Receita de US$ 200 mi, listado, liquidez diária", mult: 12.0, ok: false, pq: "escala e liquidez incomparáveis" },
  { id: "mkt", nome: "Marketplace BR", desc: "Marketplace de serviços, take rate de 12%", mult: 8.0, ok: false, pq: "modelo de negócio diferente" },
  { id: "distress", nome: "SaaS em dificuldade", desc: "Receita caindo, queimando caixa, à venda há 1 ano", mult: 2.0, ok: false, pq: "empresa em distress" },
  { id: "erp", nome: "ERP legado BR", desc: "Crescimento de 5% ao ano, base instalada antiga", mult: 3.5, ok: false, pq: "crescimento muito menor que o seu" },
];
const BERKUS = [
  { id: "ideia", nome: "Ideia", desc: "Problema real, solução clara para clínicas", teto: 500 },
  { id: "proto", nome: "Protótipo", desc: "Produto funcionando em 6 clínicas-piloto", teto: 500 },
  { id: "time", nome: "Time", desc: "Fundadoras com 2 exits em healthtech", teto: 500 },
  { id: "relac", nome: "Relacionamentos estratégicos", desc: "Parceria com rede de 40 clínicas", teto: 500 },
  { id: "tracao", nome: "Tração / rollout", desc: "Módulo novo ainda pré-receita, lista de espera com 120 clínicas", teto: 500 },
];

/* ---------------- didática: glossário, gráficos animados, aula visual ----------------
   Cada sigla do jogo tem explicação curta em português simples, com exemplo nos
   números da Vetta. O "?" ao lado de cada termo abre a explicação na hora; a tela
   Glossário (menu) lista todos. Os gráficos são SVG leve, sem biblioteca, animados
   com CSS transitions / requestAnimationFrame. */
/* Escrito para quem nunca ouviu falar do termo: def = em uma frase, sem sigla; pense = uma
   comparação do dia a dia; ex = o número na Vetta. Cada termo tem um gráfico animado em
   gloss-vis.js (visGloss), que roda ao abrir e com "Ver de novo". */
const GLOSSARIO = {
  valuation: { nome: "Valuation", sub: "Quanto a empresa vale", def: "É o preço que se combina para a empresa inteira numa negociação.", pense: "Como na venda de um apartamento: não existe preço de tabela. Cada lado chega com um número e com argumentos (metro quadrado, bairro, vizinhos parecidos) até os dois toparem.", ex: "O investidor começou em R$ 4 mi. Com bons argumentos, a Vetta vale entre R$ 6 e 7,5 mi." },
  premoney: { nome: "Pré-money", sub: "O valor antes do dinheiro entrar", def: "Quanto a empresa vale um minuto antes de o investidor colocar dinheiro nela.", pense: "Uma pizza vale R$ 70. Alguém traz R$ 15 de recheio extra e a pizza passa a valer R$ 85. Os R$ 70 do começo são o pré-money.", ex: "Fechando a R$ 7 mi pré-money, os R$ 1,5 mi do investidor compram 17,6% da Vetta." },
  postmoney: { nome: "Post-money", sub: "O valor logo depois do dinheiro entrar", def: "É o pré-money somado ao dinheiro novo.", pense: "Na mesma pizza: R$ 70 + R$ 15 = R$ 85. Quem trouxe os R$ 15 fica com 15 de 85 partes da pizza.", ex: "R$ 7 mi + R$ 1,5 mi = R$ 8,5 mi. O investidor fica com 1,5 de 8,5, ou seja, 17,6%." },
  arr: { nome: "ARR", sub: "Receita recorrente por ano", def: "Quanto a empresa fatura em um ano só com assinaturas, se todo mês fosse igual a este.", pense: "Numa academia: some as mensalidades de um mês e multiplique por 12.", ex: "R$ 100 mil por mês × 12 meses = R$ 1,2 mi por ano." },
  mrr: { nome: "MRR", sub: "Receita recorrente por mês", def: "O que entra todo mês com assinaturas, contando só o que se repete.", pense: "É a soma das mensalidades da academia num mês. A garrafinha vendida uma vez no balcão não entra.", ex: "As clínicas assinantes pagam R$ 100 mil por mês à Vetta." },
  dcf: { nome: "DCF", sub: "Fluxo de caixa descontado", def: "Calcula o valor da empresa somando o dinheiro que ela vai gerar nos próximos anos, convertido para quanto ele vale hoje.", pense: "R$ 100 prometidos para daqui a 5 anos valem menos que R$ 100 na sua mão agora: pode atrasar, pode não vir, e você poderia ter investido. Por isso cada ano futuro encolhe quando é trazido para hoje. O valor da empresa é a soma do que sobra.", ex: "Somando os anos já encolhidos (desconto de 25% ao ano), a Vetta vale cerca de R$ 5,4 mi para os sócios." },
  wacc: { nome: "WACC", sub: "A taxa de desconto", def: "Diz o quanto o dinheiro futuro encolhe por ano. Quanto mais arriscada a empresa, maior a taxa e menor o valor hoje.", pense: "Você emprestaria para um amigo confiável a juros baixos e para um desconhecido a juros bem maiores. Uma startup pequena é o desconhecido.", ex: "Com as mesmas projeções, a Vetta vale R$ 10,4 mi a 18% ao ano e só R$ 3,0 mi a 35%." },
  g: { nome: "Crescimento terminal (g)", sub: "Quanto ela cresce depois do ano 5", def: "Quanto a empresa continua crescendo por ano, para sempre, depois do último ano que a planilha projeta.", pense: "Funciona como juros compostos: como vale para sempre, uma diferença pequena no percentual vira uma diferença grande no total.", ex: "Subir de 3% para 5% ao ano soma R$ 420 mil ao valor da Vetta." },
  fcf: { nome: "Fluxo de caixa livre", sub: "O dinheiro que sobra no ano", def: "O que sobra no caixa no fim do ano, depois de pagar tudo: salários, servidores, impostos e investimentos.", pense: "É o que sobra do salário depois de pagar as contas do mês, inclusive a parcela do notebook novo. Se faltou dinheiro, o número é negativo.", ex: "No ano 1 a Vetta ainda gasta mais do que ganha (faltam R$ 290 mil). No ano 5 sobram R$ 2,28 mi." },
  ebitda: { nome: "EBITDA", sub: "O lucro da operação", def: "Mostra se o negócio em si dá lucro, antes de juros, impostos e ajustes contábeis.", pense: "Numa padaria: o que entra com pão menos farinha, salários e aluguel. Não conta o juro do empréstimo nem o desgaste do forno.", ex: "A Vetta sai de −10% (prejuízo) no ano 1 para 28% de lucro da operação no ano 5." },
  multiplo: { nome: "Múltiplo", sub: "Quantas vezes a receita", def: "Estima o valor olhando quanto empresas parecidas valem em relação ao que faturam por ano.", pense: "Como avaliar um apartamento pelo preço do metro quadrado dos vizinhos. Só funciona se os vizinhos forem parecidos: mesmo bairro, mesmo tamanho.", ex: "Empresas parecidas com a Vetta valem 5,5 vezes a receita anual: 5,5 × R$ 1,2 mi = R$ 6,6 mi." },
  berkus: { nome: "Método Berkus", sub: "O valor do que ainda não vende", def: "Para algo que ainda não fatura: dá valor a 5 pontos fortes, cada um com teto de R$ 500 mil.", pense: "Uma ficha com 5 quesitos: ideia, protótipo, time, parcerias e primeiros clientes. Nenhum quesito passa da nota máxima, por mais que você goste dele.", ex: "O módulo de agendamento com IA da Vetta ainda não fatura. Somando os 5 quesitos, ele vale no máximo R$ 2,5 mi." },
  captable: { nome: "Cap table", sub: "A tabela de sócios", def: "A lista de quem é dono de quanto da empresa.", pense: "Uma pizza com o nome do dono em cada fatia. Quando alguém novo entra, a pizza é refatiada: as fatias antigas ficam menores, mas a pizza ficou maior.", ex: "Hoje: fundadoras 85%, anjo 15%. Depois da rodada a R$ 7 mi: fundadoras 70%, anjo 12,4%, investidor 17,6%." },
  diluicao: { nome: "Diluição", sub: "A fatia que você entrega", def: "Quanto da empresa os sócios antigos cedem quando entra dinheiro novo.", pense: "Quanto mais barata você avalia a pizza, maior a fatia que o investidor leva pelo mesmo dinheiro.", ex: "Pelos mesmos R$ 1,5 mi: a R$ 4 mi pré-money você entrega 27,3%; a R$ 7 mi, só 17,6%." },
  burn: { nome: "Burn", sub: "A queima de caixa por mês", def: "Quanto a empresa gasta a mais do que ganha, todo mês.", pense: "Uma caixa d'água com o vazamento maior que a torneira: o nível desce um pouco todo mês.", ex: "A Vetta queima R$ 90 mil por mês." },
  runway: { nome: "Runway", sub: "Meses até o dinheiro acabar", def: "Quantos meses a empresa aguenta no ritmo atual antes de o caixa zerar.", pense: "É a pista do avião: quanto mais pista, mais tempo para decolar. A conta é o dinheiro em caixa dividido pelo que se queima por mês.", ex: "R$ 540 mil ÷ R$ 90 mil = 6 meses. Com o dinheiro da rodada, cerca de 23 meses." },
  margem: { nome: "Margem bruta", sub: "O que sobra de cada venda", def: "De cada real que entra, quanto sobra depois do custo direto de entregar o produto.", pense: "Num café: o cafezinho custa R$ 1 para fazer e sai por R$ 4. Sobram R$ 3, ou 75%, para pagar o resto da loja.", ex: "75%: de cada R$ 100 de assinatura, sobram R$ 75 para a Vetta." },
  seed: { nome: "Rodada seed", sub: "A primeira rodada com fundos", def: "O primeiro investimento grande de um fundo, quando a empresa já mostrou que funciona.", pense: "Seed é semente: já se sabe que a planta pega. Agora o dinheiro é para crescer rápido.", ex: "A Vetta busca R$ 1,5 mi para crescer e lançar o módulo de IA." },
  anjo: { nome: "Investidor-anjo", sub: "Quem aposta bem no começo", def: "Uma pessoa que investe o próprio dinheiro bem no início, antes dos fundos.", pense: "É quem acredita no time quando quase nada está pronto. Costuma ajudar também com contatos e conselhos.", ex: "O anjo da Vetta tem 15% e entrou antes desta rodada." },
  ancoragem: { nome: "Ancoragem", sub: "O peso do primeiro número", def: "O primeiro número dito na mesa puxa a negociação inteira para perto dele.", pense: "Na feira, o vendedor diz R$ 100. Você pechincha até R$ 80 e sai achando que ganhou, mesmo que valesse R$ 50. Os R$ 100 viraram a âncora.", ex: "O investidor abriu em R$ 4 mi. Aceitar de cara é negociar dentro do preço dele." },
  termsheet: { nome: "Term sheet", sub: "O resumo do acordo", def: "O documento com as condições principais da rodada: quanto entra, por quanto e quantos por cento.", pense: "É como o sinal na compra de um carro: fecha o combinado antes do contrato final.", ex: "Na rodada 5 você assina, ou não, o term sheet da Vetta." },
  equity: { nome: "Equity", sub: "O valor para os sócios", def: "Quanto a empresa vale para quem é dono: o valor do negócio, mais o dinheiro em caixa, menos as dívidas.", pense: "Uma casa de R$ 500 mil com R$ 200 mil de financiamento: o que é seu de verdade são R$ 300 mil.", ex: "Negócio R$ 4,89 mi + caixa R$ 540 mil − dívida zero = R$ 5,43 mi." },
};
function glossBtn(chave) {
  const g = GLOSSARIO[chave];
  const rotulo = g ? g.nome : chave;
  return `<button type="button" class="gq" data-g="${chave}" aria-label="O que é ${rotulo}?">?</button>`;
}
/* Desenha o gráfico do termo em el; gloss-vis.js pode faltar (cache antigo): aí só some o quadro. */
function desenharVis(chave, el) {
  if (!el) return;
  if (typeof window.visGloss === "function" && window.visGloss(chave, el)) { el.hidden = false; return; }
  el.hidden = true;
}
let glossAtual = null;
function abrirGloss(chave) {
  const g = GLOSSARIO[chave];
  if (!g) return;
  glossAtual = chave;
  medir("glossario", { termo: chave });
  $("#glossTitle").textContent = g.nome;
  $("#glossSub").textContent = g.sub || "";
  $("#glossDef").textContent = g.def;
  $("#glossPense").innerHTML = g.pense ? `<b>Pense assim:</b> ${g.pense}` : "";
  $("#glossPense").hidden = !g.pense;
  $("#glossEx").innerHTML = `<b>Na Vetta:</b> ${g.ex}`;
  $("#glossBackdrop").hidden = false;
  $("#glossSheet").hidden = false;
  $("#glossSheet").scrollTop = 0;
  desenharVis(chave, $("#glossVis"));
  $("#glossReplay").hidden = $("#glossVis").hidden;
  $("#glossClose").focus();
}
function fecharGloss() {
  $("#glossBackdrop").hidden = true;
  $("#glossSheet").hidden = true;
  glossAtual = null;
}
function montarGlossario() {
  $("#glossList").innerHTML = Object.entries(GLOSSARIO).map(([k, g]) => `
    <details class="gloss-item" data-g="${k}"><summary>${g.nome}${g.sub ? ` <span class="gloss-sub-inline">${g.sub}</span>` : ""}</summary>
    <p>${g.def}</p>
    ${g.pense ? `<p class="gloss-pense"><b>Pense assim:</b> ${g.pense}</p>` : ""}
    <div class="gloss-vis" hidden></div>
    <p class="gloss-ex"><b>Na Vetta:</b> ${g.ex}</p></details>`).join("");
  $("#glossList").querySelectorAll("details").forEach((d) => {
    d.addEventListener("toggle", () => { if (d.open) desenharVis(d.dataset.g, d.querySelector(".gloss-vis")); });
  });
}
document.addEventListener("click", (ev) => {
  const b = ev.target && ev.target.closest ? ev.target.closest(".gq") : null;
  if (b && b.dataset.g) { ev.preventDefault(); abrirGloss(b.dataset.g); }
});
$("#glossClose").onclick = fecharGloss;
$("#glossReplay").onclick = () => { if (glossAtual) desenharVis(glossAtual, $("#glossVis")); };
$("#glossBackdrop").onclick = fecharGloss;
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") fecharGloss(); });

/* Anima a entrada de um gráfico já montado: barras crescem, linhas se desenham,
   pontos aparecem e larguras (cap table / runway) deslizam até o valor final. */
function animarGrafico(el) {
  if (!el) return;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.querySelectorAll(".bar-rect").forEach((b) => { b.style.transform = "scaleY(1)"; });
    el.querySelectorAll(".run-line").forEach((l) => { l.style.strokeDashoffset = "0"; });
    el.querySelectorAll(".run-dot").forEach((d) => { d.style.opacity = "1"; });
    el.querySelectorAll("[data-w]").forEach((s) => { s.style.width = s.dataset.w + "%"; });
    el.querySelectorAll("[data-dash]").forEach((s) => { s.style.strokeDasharray = s.dataset.dash; });
  }));
}
/* Barras do fluxo de caixa livre A1–A5 (o que o DCF desconta). A1 é negativa: a barra
   desce abaixo da linha do zero, em vermelho — o ano 1 ainda queima caixa. */
function graficoDCF() {
  const el = $("#dcfChart");
  if (!el) return;
  const vals = fcf();
  const zeroY = 168, px = 62, x0 = 24, slot = 104, bw = 62;
  const fmt = (v) => (v < 0 ? "−" : "") + Math.abs(v).toFixed(2).replace(".", ",");
  const bars = vals.map((v, i) => {
    const x = x0 + i * slot + (slot - bw) / 2;
    const hgt = Math.abs(v) * px;
    const y = v >= 0 ? zeroY - hgt : zeroY;
    const cor = v >= 0 ? "#4B85F0" : "#E5484D";
    const origem = v >= 0 ? "bottom" : "top";
    const ly = v >= 0 ? y - 8 : y + hgt + 16;
    return `<rect class="bar-rect" x="${x}" y="${y.toFixed(1)}" width="${bw}" height="${hgt.toFixed(1)}" rx="4" fill="${cor}" style="transform: scaleY(0); transform-origin: ${origem};"/>
    <text x="${(x + bw / 2).toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" class="run-val">${fmt(v)}</text>
    <text x="${(x + bw / 2).toFixed(1)}" y="214" text-anchor="middle" class="run-label">A${i + 1}</text>`;
  }).join("");
  el.innerHTML = `
    <svg viewBox="0 0 560 228" role="img" aria-label="Fluxo de caixa livre projetado da Vetta, anos 1 a 5">
      <line x1="16" y1="${zeroY}" x2="544" y2="${zeroY}" class="run-axis"/>
      ${bars}
    </svg>
    <p class="chart-cap">Fluxo de caixa livre por ano (R$ mi) = receita × margem EBITDA − capex. O DCF traz cada barra para o presente, descontada pelo WACC — por isso o ano 1, ainda negativo, pesa menos que o ano 5.</p>`;
  animarGrafico(el);
}
/* Linha do caixa: sem a rodada zera no mês 6; com o aporte de R$ 1,5 mi, dura ~23 meses.
   `fim` é o mês em que o caixa zera com a rodada (null = sem acordo, só a linha vermelha). */
function graficoRunway(el, fim) {
  el = el || $("#runwayChart");
  if (!el) return;
  if (fim === undefined) fim = (CENARIO.caixa + CENARIO.rodada) / CENARIO.burn;
  const X0 = 46, X1 = 548, Y0 = 14, Y1 = 168, MAXV = 2.1, MAXM = 24;
  const x = (m) => X0 + (m / MAXM) * (X1 - X0);
  const y = (v) => Y1 - (v / MAXV) * (Y1 - Y0);
  const grid = [0.5, 1.0, 1.5, 2.0].map((v) => `
    <line x1="${X0}" y1="${y(v).toFixed(1)}" x2="${X1}" y2="${y(v).toFixed(1)}" class="run-grid"/>
    <text x="6" y="${(y(v) + 4).toFixed(1)}" class="run-label">${v.toFixed(1).replace(".", ",")}</text>`).join("");
  const xt = [0, 6, 12, 18, 24].map((m) => `<text x="${x(m).toFixed(1)}" y="188" text-anchor="middle" class="run-label">mês ${m}</text>`).join("");
  const azul = fim ? `
      <path class="run-line" d="M ${x(0).toFixed(1)} ${y(0.54).toFixed(1)} L ${x(0).toFixed(1)} ${y(2.04).toFixed(1)} L ${x(fim).toFixed(1)} ${y(0).toFixed(1)}" stroke="#4B85F0" pathLength="1" style="stroke-dasharray: 1; stroke-dashoffset: 1;"/>
      <circle class="run-dot" cx="${x(fim).toFixed(1)}" cy="${y(0).toFixed(1)}" r="4.5" fill="#4B85F0" style="opacity: 0;"/>
      <text x="${(x(fim) - 4).toFixed(1)}" y="${(y(0) - 10).toFixed(1)}" text-anchor="end" class="run-note-blue">mês ${Math.round(fim)} · caixa zero</text>
      <text x="${(x(0) + 8).toFixed(1)}" y="66" class="run-note-blue">+ R$ 1,5 mi</text>` : "";
  el.innerHTML = `
    <svg viewBox="0 0 560 196" role="img" aria-label="Queima de caixa da Vetta: sem rodada o caixa zera no mês 6${fim ? `; com a rodada, no mês ${Math.round(fim)}` : ""}">
      <text x="6" y="12" class="run-label">R$ mi</text>
      ${grid}
      <line x1="${X0}" y1="${Y1}" x2="${X1}" y2="${Y1}" class="run-axis"/>
      <path class="run-line" d="M ${x(0).toFixed(1)} ${y(0.54).toFixed(1)} L ${x(6).toFixed(1)} ${y(0).toFixed(1)}" stroke="#E5484D" pathLength="1" style="stroke-dasharray: 1; stroke-dashoffset: 1;"/>
      ${azul}
      <circle class="run-dot" cx="${x(6).toFixed(1)}" cy="${y(0).toFixed(1)}" r="4.5" fill="#E5484D" style="opacity: 0;"/>
      <text x="${(x(6) + 4).toFixed(1)}" y="${(y(0) - 10).toFixed(1)}" class="run-note-red">mês 6 · caixa zero</text>
      ${xt}
    </svg>
    <p class="chart-cap">${fim ? `Sem a rodada, o caixa zera no mês 6. Com os R$ 1,5 mi, o mesmo burn de R$ 90 mil/mês dura ~${Math.round(fim)} meses — é por isso que o term sheet exige runway acima de 18 meses.` : "Sem acordo, o caixa zera no mês 6 — a Vetta fica sem fôlego para negociar de novo."}</p>`;
  animarGrafico(el);
}
/* Cap table antes/depois da rodada, num dado pré-money: todo mundo dilui junto. */
function capBarsHTML(pre) {
  const inv = (CENARIO.rodada / (pre + CENARIO.rodada)) * 100;
  const fund = 85 * (1 - inv / 100), anjo = 15 * (1 - inv / 100);
  const f1 = (v) => v.toFixed(1).replace(".", ",");
  return `
    <p class="muted small">Antes da rodada</p>
    <div class="capbar"><i class="seg-fund" data-w="85" style="width:0"></i><i class="seg-anjo" data-w="15" style="width:0"></i></div>
    <div class="capleg"><span><b style="background:var(--blue)"></b>Fundadoras 85%</span><span><b style="background:var(--slate)"></b>Anjo 15%</span></div>
    <p class="muted small">Depois da rodada (pré-money ${fmtMi(pre)})</p>
    <div class="capbar"><i class="seg-fund" data-w="${fund.toFixed(1)}" style="width:0"></i><i class="seg-anjo" data-w="${anjo.toFixed(1)}" style="width:0"></i><i class="seg-inv" data-w="${inv.toFixed(1)}" style="width:0"></i></div>
    <div class="capleg"><span><b style="background:var(--blue)"></b>Fundadoras ${f1(fund)}%</span><span><b style="background:var(--slate)"></b>Anjo ${f1(anjo)}%</span><span><b style="background:var(--good)"></b>Investidor ${f1(inv)}%</span></div>
    <p class="chart-cap">Todo mundo dilui na mesma proporção — o investidor entra com ${f1(inv)}% e as fatias antigas encolhem juntas.</p>`;
}
function graficoCapTable(pre) {
  const el = $("#capChart");
  if (!el) return;
  el.innerHTML = `<h3>Quem fica com quanto</h3>` + capBarsHTML(pre);
  animarGrafico(el);
}
/* Aula visual da introdução: cap table do passo 4, mini-barras do runway e o
   marcador do valuation deslizando da âncora (R$ 4 mi) até o defendido (R$ 7 mi). */
function graficoAula() {
  const cap = $("#aulaCap");
  if (cap) cap.innerHTML = capBarsHTML(7.0);
  const rw = $("#aulaRunway");
  if (rw) {
    rw.innerHTML = `
      <p class="muted small">Runway — meses de caixa</p>
      <div class="runbar-row"><span>Sem rodada</span><div class="runbar"><i class="seg-sem" data-w="25" style="width:0"></i></div><b>6 meses</b></div>
      <div class="runbar-row"><span>Com a rodada</span><div class="runbar"><i class="seg-com" data-w="96" style="width:0"></i></div><b>23 meses</b></div>`;
  }
  animarGrafico($("#screen-intro"));
  const mk = $("#aulaMarker");
  if (mk) {
    mk.style.transition = "none"; mk.style.left = "calc(0% - 2px)";
    void mk.offsetWidth;
    mk.style.transition = "";
    setTimeout(() => { mk.style.left = "calc(75% - 2px)"; }, 600);
  }
}
/* Revela os números da introdução progressivamente, em vez de tudo de uma vez. */
function revelarIntro() {
  const els = $$("#screen-intro .reveal");
  els.forEach((el) => el.classList.remove("in"));
  void document.body.offsetHeight;
  els.forEach((el, i) => setTimeout(() => el.classList.add("in"), 140 + i * 110));
}

/* ---------- tela de fim de partida: donut, heatmap, mini-visuais ---------- */
/* Rosca do cap table final: fundadoras / anjo / investidor, com o equity
   entregue no centro. Sem acordo, mostra só a divisão pré-rodada (85/15). */
function donutCap(pre) {
  const fechou = pre != null;
  const inv = fechou ? (CENARIO.rodada / (pre + CENARIO.rodada)) * 100 : 0;
  const fund = 85 * (1 - inv / 100), anjo = 15 * (1 - inv / 100);
  const C = 2 * Math.PI * 52, f1 = (v) => v.toFixed(1).replace(".", ",");
  const segs = fechou ? [["#4B85F0", fund], ["#6B7C93", anjo], ["#2FBF71", inv]] : [["#4B85F0", 85], ["#6B7C93", 15]];
  let acc = 0;
  const circ = segs.map(([cor, v]) => {
    const len = (v / 100) * C;
    const s = `<circle class="donut-seg" cx="75" cy="75" r="52" fill="none" stroke="${cor}" stroke-width="22" stroke-dasharray="0 ${C.toFixed(1)}" data-dash="${len.toFixed(1)} ${(C - len).toFixed(1)}" stroke-dashoffset="${(-acc).toFixed(1)}" transform="rotate(-90 75 75)"/>`;
    acc += len; return s;
  }).join("");
  return `<svg class="donut-svg" viewBox="0 0 150 150" role="img" aria-label="Cap table final da Vetta">${circ}
    <text x="75" y="72" text-anchor="middle" class="donut-num">${fechou ? f1(inv) + "%" : "—"}</text>
    <text x="75" y="90" text-anchor="middle" class="donut-sub">${fechou ? "equity entregue" : "sem acordo"}</text></svg>
  <div class="capleg">${fechou
    ? `<span><b style="background:#4B85F0"></b>Fundadoras ${f1(fund)}%</span><span><b style="background:#6B7C93"></b>Anjo ${f1(anjo)}%</span><span><b style="background:#2FBF71"></b>Investidor ${f1(inv)}%</span>`
    : `<span><b style="background:#4B85F0"></b>Fundadoras 85%</span><span><b style="background:#6B7C93"></b>Anjo 15%</span>`}</div>`;
}
/* Mapa de calor da sensibilidade do DCF: 9 cenários (WACC × g), célula do
   cenário jogado marcada. A tabela com os mesmos números continua abaixo. */
function graficoSensibilidade() {
  const el = $("#sensHeat");
  if (!el) return;
  const ws = [0.18, 0.25, 0.35], gs = [0, 0.03, 0.05];
  const vals = ws.map((w) => gs.map((g) => dcf(w, g).equity));
  const min = Math.min(...vals.flat()), max = Math.max(...vals.flat());
  const f = (v) => v.toFixed(2).replace(".", ",");
  let h = `<div class="heat"><span class="heat-h">WACC \\ g</span>${gs.map((g) => `<span class="heat-h">${Math.round(g * 100)}%</span>`).join("")}`;
  ws.forEach((w, i) => {
    h += `<span class="heat-h">${Math.round(w * 100)}%</span>`;
    gs.forEach((g, j) => {
      const v = vals[i][j], a = 0.14 + 0.66 * ((v - min) / (max - min));
      const eu = G.dcf && G.dcf.w === w && G.dcf.g === g;
      h += `<span class="heat-c${eu ? " voce" : ""}" style="background:rgba(30,99,233,${a.toFixed(2)});animation-delay:${(i * 3 + j) * 70}ms" title="WACC ${Math.round(w * 100)}%, g ${Math.round(g * 100)}% — equity R$ ${f(v)} mi">${f(v)}${eu ? " ★" : ""}</span>`;
    });
  });
  el.innerHTML = h + `</div><p class="chart-cap">Equity (R$ mi) — quanto mais azul, maior o valuation. A célula marcada é o cenário que você jogou: o mesmo DCF vai de R$ ${f(min)} mi a R$ ${f(max)} mi só mudando as premissas.</p>`;
}
/* Mini-barra reutilizável (mesmo padrão do .runbar): rótulo, barra, valor. */
function miniBar(rot, pct, cls, val) {
  return `<div class="runbar-row"><span>${rot}</span><div class="runbar"><i class="${cls}" data-w="${Math.min(100, Math.max(0, pct)).toFixed(0)}" style="width:0"></i></div><b>${val}</b></div>`;
}
/* Um mini-visual animado para cada lição de "O que esta partida te ensinou". */
function miniVis(tipo) {
  const d = G.desfecho;
  if (tipo === "ancora") return `<div class="val-gauge"><div class="val-fair"></div><div class="val-marker" style="left:calc(0% - 2px)"></div></div><p class="chart-cap">A âncora ficou em R$ 4 mi — a faixa justa só começa em R$ 6 mi.</p>`;
  if (tipo === "dcf" && G.dcf) {
    const w = G.dcf.w, vs = [0, 0.03, 0.05].map((g) => dcf(w, g).equity);
    return [0, 0.03, 0.05].map((g, i) => miniBar(`g ${Math.round(g * 100)}%`, (vs[i] / 10.42) * 100, g === G.dcf.g ? "seg-azul" : "seg-cinza", `R$ ${vs[i].toFixed(1).replace(".", ",")} mi`)).join("") +
      `<p class="chart-cap">Equity no seu WACC (${Math.round(w * 100)}%) para cada g — só o crescimento terminal move o valuation.</p>`;
  }
  if (tipo === "mult" && G.mult) {
    const m = G.mult;
    return miniBar("mediana", (m.ev / 6.6) * 100, "seg-cinza", fmtMi(m.ev)) +
      (m.okN < 3 ? miniBar("após corte", (m.evEfetivo / 6.6) * 100, "seg-azul", fmtMi(m.evEfetivo)) : "") +
      `<p class="chart-cap">O múltiplo mediano vale ${fmtMi(m.ev)}${m.okN < 3 ? " — o corte dos comparáveis inadequados tirou a diferença." : ", sem desconto."}</p>`;
  }
  if (tipo === "berkus" && G.berkus) {
    const t = G.berkus.total, ef = G.berkus.efetivo;
    return miniBar("módulo", (t / 2.5) * 100, "seg-azul", fmtMi(t)) +
      `<p class="chart-cap">Berkus de ${fmtMi(t)} sobre o teto de R$ 2,5 mi${ef < t ? ` — o investidor travou em ${fmtMi(ef)}.` : "."}</p>`;
  }
  if (tipo === "diluicao") return miniBar("equity", (d.dil / 25) * 100, d.dil <= 20 ? "seg-com" : "seg-sem", d.dil.toFixed(1).replace(".", ",") + "%") +
    `<p class="chart-cap">${d.dil <= 20 ? "Abaixo do limite prático de 20% — fôlego para as próximas rodadas." : "Acima do limite prático de 20% — as próximas rodadas custam mais caro."}</p>`;
  return "";
}
/* Anima o hero do fim de partida: marcador do valuation desliza até o
   pré-money fechado, donut e barras crescem, linha do runway se desenha. */
function animarFim() {
  const d = G.desfecho, fechou = d.status === "fechado";
  const mk = $("#fimMarker");
  if (mk && fechou) {
    const pct = Math.max(0, Math.min(100, ((d.pre - 4) / 4) * 100));
    setTimeout(() => { mk.style.left = `calc(${pct.toFixed(1)}% - 2px)`; }, 400);
  }
  graficoRunway($("#fimRunway"), fechou ? (CENARIO.caixa + CENARIO.rodada) / CENARIO.burn : null);
  animarGrafico($("#reportFree"));
}

const G = {
  rodada: 0, credibilidade: 3, aceitouAncora: false, exigiuDemais: false,
  dcf: null, mult: null, berkus: null, preFinal: null, desfecho: null,
  pontos: 0, fases: [],
};
function credTxt() { return "●".repeat(Math.max(0, G.credibilidade)) + "○".repeat(Math.max(0, 3 - G.credibilidade)); }
function hud() {
  $("#hudRound").textContent = `${G.rodada}/5`;
  $("#hudCred").textContent = credTxt();
  $("#hudRunway").textContent = G.desfecho ? (G.desfecho.runway >= 18 ? `${G.desfecho.runway} meses` : `${G.desfecho.runway} meses`) : "6 meses";
  $("#hudVal").textContent = G.preFinal ? fmtMi(G.preFinal) : (G.dcf ? fmtMi(G.dcf.equity) : "—");
  // Medidor do valuation defendido na escala R$ 4–8 mi, com a faixa justa marcada.
  const gv = G.preFinal ?? (G.dcf ? G.dcf.equity : null);
  const mk = $("#valMarker");
  if (mk) {
    if (gv == null) mk.hidden = true;
    else { mk.hidden = false; mk.style.left = `calc(${Math.min(100, Math.max(0, ((gv - 4) / 4) * 100)).toFixed(1)}% - 2px)`; }
  }
  atualizarMapa(); atualizarXP(); atualizarMetodos();
}

/* ---------------- cara de game: fases, pontos, selos, cena ----------------
   Só visual: pontos, selos, humor do investidor e mapa de fases não mudam
   nenhuma regra do jogo. O placar e a lógica de vitória seguem intactos. */
const PONTOS_MAX = 600;
const REDUZIR_MOVIMENTO = matchMedia("(prefers-reduced-motion: reduce)").matches;
const SELOS = {
  ancora: { nome: "Negociadora da âncora", desc: "Reancorou com método na Rodada 1" },
  dcf: { nome: "Defendeu o DCF", desc: "DCF base, sem inflar nem vender barato" },
  comps: { nome: "Comparáveis de ouro", desc: "3 de 3 comparáveis adequados" },
  berkus: { nome: "Berkus com teto", desc: "Módulo valorado sem estourar o teto" },
  runway: { nome: "Runway salvo", desc: "Fechou com 18+ meses de fôlego" },
  faixa: { nome: "Na faixa justa", desc: "Pré-money entre R$ 6,0 e 7,5 mi" },
};
function feedback(tipo, texto) {
  const box = $("#toasts");
  if (!box) return;
  while (box.children.length >= 3) box.firstChild.remove();
  const t = document.createElement("div");
  t.className = "toast " + tipo;
  t.textContent = texto;
  box.append(t);
  setTimeout(() => t.remove(), 2600);
}
function pontuar(n, motivo) {
  G.pontos = (G.pontos || 0) + n;
  atualizarXP();
  feedback("good", `+${n} pts — ${motivo}`);
  comemorarFundadora();
}
function darSelo(id) {
  if (!conta) return;
  if (!conta.selos) conta.selos = [];
  if (conta.selos.includes(id)) return;
  conta.selos.push(id);
  salvarConta(conta);
  feedback("selo", `★ Selo desbloqueado: ${SELOS[id].nome}`);
  renderSelos();
}
function completarFase(n) {
  if (!G.fases.includes(n)) G.fases.push(n);
}
function setHumor(estado) {
  const c = $("#cena");
  if (c) c.dataset.humor = estado;
}
function fala(texto) {
  const f = $("#falaInvestidor");
  if (!f) return;
  f.textContent = texto;
  f.classList.remove("fala-in");
  void f.offsetWidth;
  f.classList.add("fala-in");
}
function atualizarMapa() {
  $$("#mapaFases li").forEach((li, i) => {
    const n = i + 1;
    const feito = G.fases.includes(n) || !!G.desfecho;
    const el = li.querySelector("i");
    li.classList.toggle("feita", feito);
    li.classList.toggle("atual", !feito && !G.desfecho && G.rodada === n);
    li.classList.toggle("travada", !feito && !G.desfecho && G.rodada !== n);
    if (el) el.textContent = feito ? "✓" : (G.rodada === n && !G.desfecho ? String(n) : "🔒");
  });
}
function atualizarXP() {
  const fill = $("#xpFill"), lab = $("#xpLabel");
  const p = G.pontos || 0;
  if (fill) fill.style.width = Math.min(100, (p / PONTOS_MAX) * 100) + "%";
  if (lab) lab.textContent = `${p} / ${PONTOS_MAX} pts`;
}
function atualizarMetodos() {
  const mapa = { dcf: 2, multiplo: 3, berkus: 4 };
  $$("#cena .carta").forEach((c) => {
    const n = mapa[c.dataset.metodo];
    c.classList.toggle("ativa", G.fases.includes(n));
    c.classList.toggle("atual", !G.fases.includes(n) && G.rodada === n);
  });
}
function comemorarFundadora() {
  if (REDUZIR_MOVIMENTO) return;
  const f = $("#fundadora");
  if (!f) return;
  f.classList.remove("comemora");
  void f.getBoundingClientRect();
  f.classList.add("comemora");
  setTimeout(() => f.classList.remove("comemora"), 700);
}
function celebrar() {
  const cel = $("#celebracao");
  if (cel) {
    cel.hidden = false;
    cel.innerHTML = `<h2>★ Rodada fechada na faixa justa! ★</h2><p>Pré-money ${fmtMi(G.desfecho.pre)} · diluição ${G.desfecho.dil.toFixed(1)}% · runway ${G.desfecho.runway} meses. Você defendeu o valor com método.</p>`;
  }
  if (REDUZIR_MOVIMENTO) return;
  const cores = ["#1E63E9", "#4B85F0", "#2FBF71", "#F5A524", "#EAF1F8"];
  for (let i = 0; i < 28; i++) {
    const p = document.createElement("i");
    p.className = "confete";
    p.style.left = (4 + Math.random() * 92) + "vw";
    p.style.background = cores[i % cores.length];
    p.style.animationDelay = (Math.random() * 0.9).toFixed(2) + "s";
    p.style.animationDuration = (2.2 + Math.random() * 1.2).toFixed(2) + "s";
    document.body.append(p);
    setTimeout(() => p.remove(), 4200);
  }
}
function renderSelos() {
  const el = $("#selosRow");
  if (!el || !conta) return;
  const meus = conta.selos || [];
  el.innerHTML = meus.length
    ? meus.map((id) => `<span class="selo" title="${SELOS[id].desc}">★ ${SELOS[id].nome}</span>`).join("")
    : `<span class="selos-vazio">Nenhum selo ainda — jogue para desbloquear.</span>`;
}
function perderCred(n, pq) {
  G.credibilidade = Math.max(0, G.credibilidade - n);
  logGame(`Credibilidade −${n}: ${pq}`);
  feedback("bad", `Credibilidade −${n} — ${pq}`);
  const c = $("#hudCred");
  if (c) { const cell = c.closest("div"); if (cell) { cell.classList.remove("shake"); void cell.offsetWidth; cell.classList.add("shake"); } }
}

/* ---------- Rodada 1: a âncora ---------- */
function round1() {
  G.rodada = 1; hud();
  setHumor("neutro"); fala("R$ 4 mi pré-money. Fecha?");
  $("#roundBox").innerHTML = `
    <div class="card"><h2>Rodada 1 — A âncora${glossBtn("ancoragem")}</h2>
    <p>O investidor abre a reunião: <strong>“A gente entra com R$ 1,5 mi a R$ 4 mi pré-money.”</strong>${glossBtn("premoney")}</p>
    <p class="muted">O primeiro número da mesa ancora a negociação — tudo depois dele é medido contra ele. Aceitar de cara entrega <strong>27,3%</strong> da Vetta por R$ 1,5 mi. Pesquisas de negociação mostram: quem ancora primeiro, puxa o acordo para o seu lado.</p>
    <div class="porque"><b>Por que isso importa:</b> o acordo nunca começa do zero — começa do primeiro número dito em voz alta. Se você aceita a âncora dele, negocia dentro do preço dele.</div>
    <button class="btn choice" data-a="aceitar">Aceitar os R$ 4 mi<small>Fecha rápido — e entrega 27,3% da empresa. O investidor sai feliz; você, nem tanto.</small></button>
    <button class="btn choice" data-a="contrapor">Contrapor: “R$ 7 mi, e eu mostro por quê”<small>Você ancora de volta — com método. O investidor pede para ver os números.</small></button>
    <button class="btn choice" data-a="exigir">Exigir R$ 10 mi, sem mostrar conta<small>Âncora alta sem justificativa. O investidor pode rir — ou ir embora.</small></button>
    <p class="proximo">Próximo passo: defender o valor com o DCF — Rodada 2.</p>
    </div>`;
  $$("#roundBox [data-a]").forEach((b) => (b.onclick = () => {
    medir("rodada_1", { escolha: b.dataset.a });
    completarFase(1);
    if (b.dataset.a === "aceitar") { G.aceitouAncora = true; setHumor("feliz"); fala("Fechado! Ótimo negócio… para mim."); logGame("Você aceitou a âncora de R$ 4 mi."); round5(true); }
    if (b.dataset.a === "contrapor") { pontuar(100, "Reancorou com método"); darSelo("ancora"); setHumor("pressiona"); fala("R$ 7 mi? Me mostra a conta."); logGame("Você ancorou de volta em R$ 7 mi — com método. O investidor pede os números."); round2(); }
    if (b.dataset.a === "exigir") { G.exigiuDemais = true; setHumor("irritado"); fala("R$ 10 mi? Sem conta, nem conversamos."); perderCred(1, "exigir R$ 10 mi sem mostrar conta"); logGame("O investidor torce o nariz: “R$ 10 mi? Me mostra a conta.”"); round2(); }
  }));
}

/* ---------- Rodada 2: DCF ---------- */
function round2() {
  G.rodada = 2; hud();
  fala("Quero ver o DCF. Me convence.");
  const box = $("#roundBox");
  box.innerHTML = `
    <div class="card"><h2>Rodada 2 — DCF: o valor está nas premissas${glossBtn("dcf")}</h2>
    <p>Fluxo de caixa descontado${glossBtn("dcf")}: o valor é o presente dos fluxos futuros. Troque o <strong>WACC</strong>${glossBtn("wacc")} (quanto maior o risco, maior o desconto) e o <strong>crescimento terminal</strong>${glossBtn("g")} e veja o valuation balançar.</p>
    <div class="porque"><b>Por que isso importa:</b> o DCF é o método que o investidor mais respeita — mas o resultado depende das premissas que <i>você</i> escolhe. Mude o WACC e veja o valuation triplicar sem mudar uma projeção.</div>
    <label>WACC — taxa de desconto <select id="dcfWacc">
      <option value="0.18">18% — otimista (risco baixo)</option>
      <option value="0.25" selected>25% — base (early-stage no Brasil)</option>
      <option value="0.35">35% — conservador (risco alto)</option></select></label>
    <label>Crescimento terminal (g) <select id="dcfG">
      <option value="0">0% — sem crescimento após o ano 5</option>
      <option value="0.03" selected>3% — base (inflação + um pouco)</option>
      <option value="0.05">5% — otimista (cresce para sempre acima da inflação)</option></select></label>
    <div id="dcfOut"></div>
    <div id="dcfChart" class="chart"></div>
    <table class="sens" id="dcfSens"></table>
    <button class="btn primary big" id="dcfGo" type="button">Defender este DCF</button>
    <p class="muted small">Fluxos: A1 −R$ 290 mil · A2 R$ 50 mil · A3 R$ 590 mil · A4 R$ 1,33 mi · A5 R$ 2,28 mi. Caixa de R$ 540 mil somado ao final (dívida zero).</p>
    <p class="proximo">Próximo passo: testar os múltiplos de mercado — Rodada 3.</p>
    </div>`;
  const calc = () => {
    const w = parseFloat($("#dcfWacc").value), g = parseFloat($("#dcfG").value);
    const r = dcf(w, g);
    $("#dcfOut").innerHTML = `<div class="kv"><span>Valor da empresa (EV)</span><b>${fmtMi(r.ev)}</b></div>
      <div class="kv"><span>Valor terminal (ano 5)</span><b>${fmtMi(r.tv)}</b></div>
      <div class="kv"><span>Equity (EV + caixa)</span><b>${fmtMi(r.equity)}</b></div>`;
    let t = `<tr><th>WACC \\ g</th><th>0%</th><th>3%</th><th>5%</th></tr>`;
    [0.18, 0.25, 0.35].forEach((ww) => {
      t += `<tr class="${ww === w ? "hl" : ""}"><td>${Math.round(ww * 100)}%</td>${[0, 0.03, 0.05].map((gg) => `<td>${gg === g && ww === w ? "<b>" : ""}${dcf(ww, gg).equity.toFixed(1)}${gg === g && ww === w ? "</b>" : ""}</td>`).join("")}</tr>`;
    });
    $("#dcfSens").innerHTML = t + `<caption class="muted small" style="caption-side:bottom;text-align:left;padding-top:6px">Equity (R$ mi) para cada combinação. Note como o valuation mais que triplica entre o canto conservador e o agressivo — com as mesmas projeções.</caption>`;
    return { w, g, ...r };
  };
  $("#dcfWacc").onchange = calc; $("#dcfG").onchange = calc;
  const cur = calc();
  graficoDCF();
  $("#dcfGo").onclick = () => {
    const r = calc(); G.dcf = r;
    medir("rodada_2", { wacc: Math.round(r.w * 100), g: Math.round(r.g * 100) });
    completarFase(2);
    if (r.w === 0.18 && r.g === 0.05) { setHumor("irritado"); fala("Suas projeções não sustentam isso."); perderCred(1, "DCF agressivo (WACC 18% + g 5%): “suas projeções não sustentam isso”"); logGame(`DCF agressivo: equity ${fmtMi(r.equity)} — o investidor não engoliu.`); }
    else if (r.w === 0.35 && r.g === 0) { pontuar(50, "DCF conservador"); setHumor("recua"); fala("Prudente… mas você se vendeu barato."); logGame(`DCF conservador: equity ${fmtMi(r.equity)} — o investidor gostou, mas você se vendeu barato.`); }
    else { pontuar(100, "DCF base defendido"); darSelo("dcf"); setHumor("recua"); fala("Ok, os números fecham. E os comparáveis?"); logGame(`DCF defendido: equity ${fmtMi(r.equity)} (WACC ${Math.round(r.w * 100)}%, g ${Math.round(r.g * 100)}%).`); }
    round3();
  };
}

/* ---------- Rodada 3: múltiplos ---------- */
function round3() {
  G.rodada = 3; hud();
  fala("E os comparáveis?");
  const box = $("#roundBox");
  box.innerHTML = `
    <div class="card"><h2>Rodada 3 — Múltiplos: comparável é quem parece com você${glossBtn("multiplo")}</h2>
    <p>EV/Receita${glossBtn("multiplo")} × ARR${glossBtn("arr")} (R$ 1,2 mi). Escolha <strong>3 comparáveis</strong>. O múltiplo mediano vira o seu argumento — mas o investidor conhece cada um deles.</p>
    <div class="porque"><b>Por que isso importa:</b> múltiplo errado = valuation errado. O investidor conhece cada comparável — se você citar um que não parece com a Vetta, perde credibilidade e ele corta o valor.</div>
    <div id="compList"></div>
    <div id="multOut"></div>
    <button class="btn primary big" id="multGo" type="button" disabled>Defender estes comparáveis</button>
    <p class="proximo">Próximo passo: valorar o módulo pré-receita com o Berkus — Rodada 4.</p>
    </div>`;
  const sel = new Set();
  const render = () => {
    $("#compList").innerHTML = COMPS.map((c) => `
      <button class="btn choice ${sel.has(c.id) ? "picked" : ""}" data-c="${c.id}" type="button">
        <span class="tag">${c.mult.toFixed(1)}x</span><strong>${c.nome}</strong>
        <small>${c.desc}</small></button>`).join("");
    $$("#compList [data-c]").forEach((b) => (b.onclick = () => {
      if (sel.has(b.dataset.c)) sel.delete(b.dataset.c);
      else if (sel.size < 3) sel.add(b.dataset.c);
      render();
    }));
    if (sel.size === 3) {
      const ms = [...sel].map((id) => COMPS.find((c) => c.id === id).mult).sort((a, b) => a - b);
      const med = ms[1], ev = med * CENARIO.arr;
      const okN = [...sel].filter((id) => COMPS.find((c) => c.id === id).ok).length;
      $("#multOut").innerHTML = `<div class="kv"><span>Múltiplo mediano</span><b>${med.toFixed(1)}x EV/Receita</b></div>
        <div class="kv"><span>Valor por múltiplos</span><b>${fmtMi(ev)}</b></div>
        <div class="kv"><span>Comparáveis adequados</span><b>${okN}/3</b></div>`;
      $("#multGo").disabled = false;
    } else {
      $("#multOut").innerHTML = `<p class="muted">Escolha ${3 - sel.size} comparável(is).</p>`;
      $("#multGo").disabled = true;
    }
  };
  render();
  $("#multGo").onclick = () => {
    const ms = [...sel].map((id) => COMPS.find((c) => c.id === id).mult).sort((a, b) => a - b);
    const med = ms[1], ev = med * CENARIO.arr;
    const ruins = [...sel].map((id) => COMPS.find((c) => c.id === id)).filter((c) => !c.ok);
    const okN = 3 - ruins.length;
    G.mult = { med, ev, okN };
    medir("rodada_3", { adequados: okN, mediana: +med.toFixed(1) });
    completarFase(3);
    if (ruins.length) {
      setHumor("irritado"); fala("Esse comparável não tem nada a ver com vocês.");
      perderCred(1, `comparáveis inadequados: ${ruins.map((c) => `${c.nome} (${c.pq})`).join("; ")}`);
      G.mult.evEfetivo = ev * 0.75;
      logGame(`Múltiplos: ${med.toFixed(1)}x → ${fmtMi(ev)}, mas o investidor cortou 25% pelos comparáveis ruins: ${fmtMi(G.mult.evEfetivo)}.`);
    } else {
      pontuar(100, "Comparáveis adequados"); darSelo("comps"); setHumor("recua"); fala("Comparáveis justos. E o módulo novo?");
      G.mult.evEfetivo = ev;
      logGame(`Múltiplos defendidos: ${med.toFixed(1)}x → ${fmtMi(ev)}. Comparáveis adequados, sem desconto.`);
    }
    round4();
  };
}

/* ---------- Rodada 4: Berkus ---------- */
function round4() {
  G.rodada = 4; hud();
  fala("O módulo novo não fatura nada. Quanto vale?");
  const box = $("#roundBox");
  const vals = Object.fromEntries(BERKUS.map((b) => [b.id, 0]));
  box.innerHTML = `
    <div class="card"><h2>Rodada 4 — Berkus: o módulo pré-receita${glossBtn("berkus")}</h2>
    <p>O módulo novo de agendamento com IA ainda não fatura — e não está nas projeções do DCF${glossBtn("dcf")}. O método Berkus${glossBtn("berkus")} valora pré-receita em <strong>5 fatores, cada um com teto de R$ 500 mil</strong> (teto total: R$ 2,5 mi). Dê uma nota honesta a cada fator.</p>
    <div class="porque"><b>Por que isso importa:</b> o módulo novo não fatura nada, então não entra no DCF. O Berkus dá um valor <i>com teto</i> — sem teto, qualquer um inventa número.</div>
    <div id="berkusList"></div>
    <div id="berkusOut"></div>
    <button class="btn primary big" id="berkusGo" type="button">Defender o Berkus</button>
    <p class="proximo">Próximo passo: juntar tudo no term sheet — Rodada 5.</p>
    </div>`;
  const render = () => {
    $("#berkusList").innerHTML = BERKUS.map((b) => `
      <label>${b.nome} <span class="muted">— ${b.desc}</span>
      <input type="range" min="0" max="500" step="50" value="${vals[b.id]}" data-b="${b.id}">
      <span class="muted"><b class="bval" data-v="${b.id}">R$ ${vals[b.id]} mil</b> (teto R$ 500 mil)</span></label>`).join("");
    $$("#berkusList input").forEach((r) => (r.oninput = () => { vals[r.dataset.b] = parseInt(r.value, 10); $(`[data-v="${r.dataset.b}"]`).textContent = `R$ ${vals[r.dataset.b]} mil`; total(); }));
    total();
  };
  const total = () => {
    const t = Object.values(vals).reduce((a, b) => a + b, 0);
    $("#berkusOut").innerHTML = `<div class="kv"><span>Valor do módulo (Berkus)</span><b>R$ ${t.toLocaleString("pt-BR")} mil</b></div>
      <div class="kv"><span>Teto do método</span><b>R$ 2,5 mi</b></div>`;
    return t;
  };
  render();
  $("#berkusGo").onclick = () => {
    const t = total() / 1000; // R$ mi
    G.berkus = { total: t };
    medir("rodada_4", { berkus_mil: Math.round(t * 1000) });
    completarFase(4);
    if (t > 1.6) { setHumor("irritado"); fala("Nota máxima em tudo? Não é crível."); perderCred(1, "Berkus inflado: nota máxima em tudo não é crível — o investidor travou o módulo em R$ 1,5 mi"); G.berkus.efetivo = 1.5; logGame(`Berkus de ${fmtMi(t)} — o investidor não aceitou: módulo travado em R$ 1,5 mi.`); }
    else { pontuar(100, "Berkus com teto"); darSelo("berkus"); setHumor("recua"); fala("Justo. Vamos ao term sheet?"); G.berkus.efetivo = t; logGame(`Berkus defendido: módulo vale ${fmtMi(t)}.`); }
    round5(false);
  };
}

/* ---------- Rodada 5: fechamento ---------- */
function round5(ancoraAceita) {
  G.rodada = 5; hud();
  if (!ancoraAceita) { fala("Vamos fechar? Mostra o term sheet."); }
  const box = $("#roundBox");
  let pre, como;
  if (ancoraAceita || G.aceitouAncora) { pre = CENARIO.ancora; como = "Você aceitou a âncora."; }
  else {
    const dcfEq = G.dcf ? G.dcf.equity : 5.43;
    const berk = G.berkus ? G.berkus.efetivo : 0;
    const triang = dcfEq + berk;
    const credFator = 0.85 + 0.05 * G.credibilidade;
    pre = Math.min(8.0, Math.max(4.0, triang * credFator));
    como = `Triangulação: DCF ${fmtMi(dcfEq)} + Berkus ${fmtMi(berk)} = ${fmtMi(triang)}, ajustado pela credibilidade (${G.credibilidade}/3).`;
  }
  G.preFinal = pre;
  const dil = (CENARIO.rodada / (pre + CENARIO.rodada)) * 100;
  const runway = Math.round((CENARIO.caixa + CENARIO.rodada) / CENARIO.burn);
  box.innerHTML = `
    <div class="card"><h2>Rodada 5 — O term sheet${glossBtn("termsheet")}</h2>
    <p>${como}</p>
    <div class="kv"><span>Pré-money${glossBtn("premoney")}</span><b>${fmtMi(pre)}</b></div>
    <div class="kv"><span>Investimento</span><b>${fmtMi(CENARIO.rodada)}</b></div>
    <div class="kv"><span>Equity entregue${glossBtn("diluicao")}</span><b class="${dil <= 20 ? "good" : "bad"}">${dil.toFixed(1)}%</b></div>
    <div class="kv"><span>Runway após a rodada${glossBtn("runway")}</span><b class="${runway >= 18 ? "good" : "bad"}">${runway} meses</b></div>
    <div class="kv"><span>Post-money${glossBtn("postmoney")}</span><b>${fmtMi(pre + CENARIO.rodada)}</b></div>
    <div id="capChart" class="chart"></div>
    <p class="muted">Faixa justa para a Vetta: R$ 6,0–7,5 mi pré-money, diluição até 20%, runway acima de 18 meses.</p>
    <div class="porque"><b>Por que isso importa:</b> aqui tudo se junta — o pré-money decide quanto da empresa você entrega e quantos meses de fôlego ganha. Um número bonito com diluição alta ou runway curto é um acordo ruim.</div>
    <button class="btn primary choice" data-f="fechar">Assinar nestes termos<small>Fechar a rodada agora.</small></button>
    ${!ancoraAceita && pre < 7.5 ? `<button class="btn choice" data-f="pedir">Pedir +R$ 500 mil<small>Arriscar: com credibilidade ${G.credibilidade}/3, o investidor pode aceitar — ou ir embora.</small></button>` : ""}
    ${G.exigiuDemais ? `<button class="btn choice" data-f="recuar">Recuar para R$ 7 mi<small>Você pediu R$ 10 mi sem conta. Recuar agora salva a rodada.</small></button>` : ""}
    <button class="btn choice" data-f="sair">Sair e buscar outro investidor<small>Você tem 6 meses de caixa. Sem rodada, a Vetta para em junho.</small></button>
    </div>`;
  graficoCapTable(pre);
  $$("#roundBox [data-f]").forEach((b) => (b.onclick = () => {
    const f = b.dataset.f;
    medir("rodada_5", { decisao: f });
    if (f === "fechar") return fim(pre, dil, runway, "fechado");
    if (f === "pedir") {
      if (G.credibilidade >= 2) { logGame("O investidor aceitou +R$ 500 mil — sua credibilidade sustentou."); return fim(pre + 0.5, (CENARIO.rodada / (pre + 0.5 + CENARIO.rodada)) * 100, runway, "fechado"); }
      logGame("Você pediu demais com credibilidade baixa. O investidor levantou e foi embora."); return fim(pre, dil, 6, "walk");
    }
    if (f === "recuar") { logGame("Você recuou para R$ 7 mi. O investidor aceitou — aliviado."); return fim(7.0, (CENARIO.rodada / 8.5) * 100, runway, "fechado"); }
    if (f === "sair") { logGame("Você saiu da mesa. Seis meses depois, a Vetta ficou sem caixa."); return fim(pre, dil, 6, "sem-rodada"); }
  }));
}
function fim(pre, dil, runway, status) {
  const win = status === "fechado" && pre >= 6.0 && pre <= 7.5 && dil <= 20 && runway >= 18;
  const bom = status === "fechado" && pre >= 5.0 && pre < 6.0;
  G.desfecho = { pre, dil, runway, status, win, bom };
  completarFase(5);
  if (win) { pontuar(200, "Fechou na faixa justa"); darSelo("faixa"); if (runway >= 18) darSelo("runway"); setHumor("feliz"); fala("Fechado! Boa negociação."); celebrar(); }
  else if (bom) { pontuar(100, "Rodada fechada"); setHumor("feliz"); fala("Fechado!"); }
  else if (status === "walk") { setHumor("irritado"); fala("Eu que agradeço. Até nunca."); }
  else if (status === "sem-rodada") { setHumor("neutro"); }
  hud();
  // Desfecho em uma palavra (o painel da Vercel agrupa por valor) + pré-money; o tempo vai num evento à parte.
  const desfecho = win ? "faixa_justa" : bom ? "abaixo_da_faixa" : status === "fechado" ? (pre < 5 ? "ancora" : "caro") : status;
  medir("partida_fim", { desfecho, pre: status === "fechado" ? +pre.toFixed(1) : null });
  if (inicioPartida.em) medir("partida_tempo", { minutos: Math.round((Date.now() - inicioPartida.em) / 6000) / 10, desfecho });
  medir("partida_placar", { credibilidade: G.credibilidade, pontos: G.pontos });
  registrarPartida(conta, { pre, dil: +dil.toFixed(1), runway, status, cred: G.credibilidade }, {
    ancora: G.aceitouAncora ? "aceitou" : G.exigiuDemais ? "exigiu" : "contrapos",
    wacc: G.dcf ? Math.round(G.dcf.w * 100) : null, g: G.dcf ? Math.round(G.dcf.g * 100) : null,
    comps_ok: G.mult?.okN ?? null, berkus_mi: G.berkus ? +G.berkus.total.toFixed(2) : null,
    pontos: G.pontos, desfecho,
  });
  relatorio();
}

/* ---------------- relatório ---------------- */
function relatorio() {
  show("#screen-report");
  const d = G.desfecho;
  const titulo = d.status === "fechado" ? (d.win ? "Rodada fechada — e bem fechada." : d.bom ? "Rodada fechada — dá para melhorar." : "Rodada fechada — cara demais.") :
    d.status === "walk" ? "O investidor foi embora." : "Sem rodada, sem runway.";
  $("#reportTitle").textContent = titulo;
  const licoes = [];
  if (G.aceitouAncora) licoes.push({ t: "ancora", s: "Você aceitou a primeira âncora (R$ 4 mi). Quem ancora primeiro puxa o acordo — aceite só depois de ancorar de volta, com método." });
  if (G.dcf) licoes.push({ t: "dcf", s: `DCF: com WACC ${Math.round(G.dcf.w * 100)}% e g ${Math.round(G.dcf.g * 100)}%, o equity ficou em ${fmtMi(G.dcf.equity)}. O mesmo DCF vale de R$ 3,0 mi a R$ 10,4 mi conforme as premissas — DCF sem premissa explícita é chute com planilha.` });
  if (G.mult) licoes.push({ t: "mult", s: `Múltiplos: mediana de ${G.mult.med.toFixed(1)}x sobre ARR de R$ 1,2 mi → ${fmtMi(G.mult.ev)}${G.mult.okN < 3 ? `, cortado para ${fmtMi(G.mult.evEfetivo)}` : ", sem desconto"}. Comparável bom é o que parece com você: estágio, crescimento e modelo.` });
  if (G.berkus) licoes.push({ t: "berkus", s: `Berkus: módulo pré-receita valorado em ${fmtMi(G.berkus.total)}${G.berkus.total > 1.6 ? ` — inflado; o investidor travou em ${fmtMi(G.berkus.efetivo)}` : ""}. Berkus tem teto (R$ 2,5 mi) e só vale para pré-receita.` });
  licoes.push({ t: "diluicao", s: `Diluição: ${d.dil.toFixed(1)}% por R$ 1,5 mi. Regra prática do seed: passar de 20–25% numa rodada cobra caro nas próximas.` });
  const veredito = d.win ? "Na faixa justa — você defendeu o valor com método." : d.bom ? "Fechou abaixo da faixa justa — dá para defender mais na próxima." :
    d.status === "fechado" ? "Fechou caro demais — a diluição passou do ideal." :
    d.status === "walk" ? "O investidor levantou e foi embora — sem acordo, sem runway." : "Sem rodada, sem runway — a Vetta fica com 6 meses de caixa.";
  const estrelas = [0, 1, 2].map((i) => `<span class="${i < G.credibilidade ? "on" : "off"}" style="animation-delay:${320 + i * 170}ms">★</span>`).join("");
  $("#reportFree").innerHTML = `
    <p class="fim-rotulo">${d.status === "fechado" ? "Pré-money fechado" : "Sem acordo"}</p>
    <p class="fim-big">${d.status === "fechado" ? fmtMi(d.pre) : "—"}</p>
    <div class="val-gauge"><div class="val-fair"></div><div class="val-marker" id="fimMarker" style="left:calc(0% - 2px)"></div></div>
    <div class="val-scale"><span>âncora: R$ 4 mi</span><span class="val-fair-label">faixa justa: R$ 6–7,5 mi</span><span>R$ 8 mi</span></div>
    <p class="fim-veredito">${veredito}</p>
    <div class="fim-grid">
      <div><h3>Quem fica com quanto</h3>${donutCap(d.status === "fechado" ? d.pre : null)}</div>
      <div><h3>Runway — meses de caixa</h3><div id="fimRunway" class="chart"></div></div>
    </div>
    <div class="fim-cred"><span class="estrelas">${estrelas}</span><span>Credibilidade final ${G.credibilidade}/3</span></div>
    <h3>O que esta partida te ensinou</h3>
    <ul>${licoes.slice(0, 2).map((l) => `<li>${l.s}<div class="licao-vis">${miniVis(l.t)}</div></li>`).join("")}</ul>
    <p class="muted small">${MONETIZACAO_OFF ? "O relatório completo tem as outras lições, a análise decisão por decisão e a tabela de sensibilidade do DCF." : "Resumo grátis. O relatório completo tem as outras lições, a análise decisão por decisão e a tabela de sensibilidade do DCF."}</p>`;
  const desbloqueado = MONETIZACAO_OFF || ehAdmin(conta) || temPro(conta) || (conta.ultimoRelatorio && conta.ultimoRelatorio === d.pre);
  $("#reportLocked").hidden = desbloqueado;
  $("#reportFull").hidden = !desbloqueado;
  const cel = $("#celebracao");
  if (cel && !d.win) cel.hidden = true;
  if (desbloqueado) montarRelatorioCompleto();
  animarFim();
}
function montarRelatorioCompleto() {
  const d = G.desfecho;
  const linhas = [0.18, 0.25, 0.35].map((w) => `<tr><td>${Math.round(w * 100)}%</td>${[0, 0.03, 0.05].map((g) => `<td>${dcf(w, g).equity.toFixed(2)}</td>`).join("")}</tr>`).join("");
  $("#reportFull").innerHTML = `
    <h2>Relatório completo</h2>
    <h3>Decisão por decisão</h3>
    <ul>
      <li><strong>Âncora:</strong> ${G.aceitouAncora ? "aceita (R$ 4 mi) — erro clássico de ancoragem" : "reancorada com método"}. ${G.exigiuDemais ? "Exigência de R$ 10 mi sem conta custou credibilidade." : ""}</li>
      <li><strong>DCF:</strong> WACC ${G.dcf ? Math.round(G.dcf.w * 100) + "%" : "—"}, g ${G.dcf ? Math.round(G.dcf.g * 100) + "%" : "—"} → EV ${G.dcf ? fmtMi(G.dcf.ev) : "—"}, equity ${G.dcf ? fmtMi(G.dcf.equity) : "—"}.</li>
      <li><strong>Múltiplos:</strong> mediana ${G.mult ? G.mult.med.toFixed(1) + "x" : "—"} → ${G.mult ? fmtMi(G.mult.evEfetivo) : "—"} (${G.mult ? G.mult.okN : "—"}/3 comparáveis adequados).</li>
      <li><strong>Berkus:</strong> módulo em ${G.berkus ? fmtMi(G.berkus.efetivo) : "—"} (teto R$ 2,5 mi).</li>
    </ul>
    <h3>Sensibilidade do DCF — equity (R$ mi)</h3>
    <div id="sensHeat"></div>
    <table class="sens"><tr><th>WACC \\ g</th><th>0%</th><th>3%</th><th>5%</th></tr>${linhas}</table>
    <h3>Mapa das objeções do investidor</h3>
    <ul>
      <li><strong>“Suas projeções são agressivas?”</strong> → responda com o DCF base (WACC 25%, g 3%) e mostre a sensibilidade.</li>
      <li><strong>“Por que esse múltiplo?”</strong> → só comps brasileiros early-stage; listado nos EUA não é comparável.</li>
      <li><strong>“O módulo novo não fatura nada.”</strong> → exato: por isso Berkus, com teto — não DCF sobre receita que não existe.</li>
    </ul>
    <p class="muted small">Jogue de novo mudando uma decisão e compare os números.</p>`;
  graficoSensibilidade();
}
$("#btnUnlockReport").onclick = () => {
  const p = comprar(conta, "pacote5");
  conta.ultimoRelatorio = G.desfecho.pre; salvarConta(conta);
  msg("#reportTitle", ""); $("#reportLocked").hidden = true; $("#reportFull").hidden = false;
  montarRelatorioCompleto(); atualizarMenu(); logGame("Relatório desbloqueado (Pacote 5 rodadas, R$ 5,00 — demonstração).");
};
$("#btnAgain").onclick = () => { Object.assign(G, { rodada: 0, credibilidade: 3, aceitouAncora: false, exigiuDemais: false, dcf: null, mult: null, berkus: null, preFinal: null, desfecho: null, pontos: 0, fases: [] }); $("#gameLog").innerHTML = ""; iniciarPartida(); };
$("#btnReportMenu").onclick = () => { atualizarMenu(); show("#screen-menu"); };

/* ---------------- loja e extrato ---------------- */
function renderStore() {
  $("#storeList").innerHTML = Object.entries(PRECOS).map(([k, p]) => `
    <div class="item"><div><b>${p.nome}</b><span>${p.desc}</span></div>
    <span class="price">${BRL2(p.centavos / 100)}</span>
    <button class="btn primary" data-buy="${k}" type="button">Simular compra</button></div>`).join("");
  $$("#storeList [data-buy]").forEach((b) => (b.onclick = () => {
    comprar(conta, b.dataset.buy); renderStore(); atualizarMenu();
    msg("#storeList", "Compra registrada no extrato (demonstração — sem cobrança real).", "ok");
  }));
  const ex = [...(conta.extrato || [])].reverse().slice(0, 12);
  $("#ledgerList").innerHTML = ex.length ? ex.map((l) => {
    const val = l.tipo === "compra" ? `${l.tipo === "compra" ? "−" : "+"}${BRL2(l.valor || 0)}`
      : (l.creditos ? `${l.creditos > 0 ? "+" : "−"}${Math.abs(l.creditos)} partida${Math.abs(l.creditos) > 1 ? "s" : ""}` : "—");
    return `<div><span>${new Date(l.em).toLocaleDateString("pt-BR")} — ${l.detalhe}</span><b>${val}</b></div>`;
  }).join("") : "<p class='muted'>Sem lançamentos.</p>";
}
$("#btnStore").onclick = () => { renderStore(); show("#screen-store"); };
$("#btnStoreBack").onclick = () => { atualizarMenu(); show("#screen-menu"); };

/* ---------------- menu, histórico, início da partida ---------------- */
function atualizarMenu() {
  const ps = passeAtivo(conta);
  const partes = [];
  if (ehAdmin(conta)) partes.push("Admin — partidas ilimitadas");
  if ((conta.gratisRestantes ?? 0) > 0 && Date.parse(conta.gratisExpiraEm) > Date.now()) partes.push(`${conta.gratisRestantes} partida${conta.gratisRestantes > 1 ? "s" : ""} grátis restantes (expira ${new Date(conta.gratisExpiraEm).toLocaleDateString("pt-BR")})`);
  ps.forEach((p) => partes.push(`${PRECOS[p.plano].nome}: ${p.restantes === null ? "ilimitado" : p.restantes + " restante(s)"} — ${Date.parse(p.expiraEm) > Date.now() + 2 * 365 * 864e5 ? "sem expiração" : "até " + new Date(p.expiraEm).toLocaleDateString("pt-BR")}`));
  $("#creditsLine").textContent = partes.length ? partes.join(" · ") : "Sem passes — compre um passe ou use a grátis";
  $("#playsLine").textContent = String(conta.partidas.length);
  const melhores = conta.partidas.filter((p) => p.status === "fechado");
  $("#bestLine").textContent = melhores.length ? fmtMi(Math.max(...melhores.map((p) => p.pre))) : "—";
  $("#accountLabel").textContent = (conta.email || "jogando sem cadastro") + (ehAdmin(conta) ? " · admin" : "");
  // Monetização desligada: nada de loja nem passes — jogo gratuito e ilimitado.
  if (MONETIZACAO_OFF) { $("#creditsLine").textContent = "Jogo gratuito — partidas ilimitadas"; const bs = $("#btnStore"); if (bs) bs.hidden = true; }
  // Medidor do bloco "O que é isso?": desliza da âncora (R$ 4 mi) até o defendido (R$ 7 mi).
  const mk = $("#menuMarker");
  // Vincular o rosto neste aparelho: só aparece enquanto a conta não tem rosto aqui.
  const bv = $("#btnVincular");
  if (bv) bv.hidden = Boolean(conta?.rosto);
  if (mk) {
    mk.style.transition = "none"; mk.style.left = "calc(0% - 2px)";
    void mk.offsetWidth;
    mk.style.transition = "";
    setTimeout(() => { mk.style.left = "calc(75% - 2px)"; }, 350);
  }
  renderSelos();
}
$("#btnHistory").onclick = () => {
  const el = $("#historyList"); el.hidden = !el.hidden;
  el.innerHTML = conta.partidas.length ? `<h3>Minhas partidas</h3>` + [...conta.partidas].reverse().map((p) =>
    `<div class="kv"><span>${new Date(p.em).toLocaleDateString("pt-BR")} — ${p.status}</span><b>${p.status === "fechado" ? fmtMi(p.pre) + " · " + p.dil + "%" : "sem acordo"}</b></div>`).join("") : "<p class='muted'>Nenhuma partida ainda.</p>";
};
function iniciarPartida() {
  const chk = podeJogar(conta);
  if (!chk.ok) { msg("#menuMsg", "Você não tem passes. Compre um passe para jogar.", "err"); renderStore(); show("#screen-store"); return; }
  const via = consumirPartida(conta); salvarConta(conta);
  logGame(`Partida iniciada (via: ${via}).`);
  inicioPartida.em = Date.now();
  medir("partida_inicio", { n: conta.partidas.length + 1 });
  Object.assign(G, { rodada: 0, credibilidade: 3, aceitouAncora: false, exigiuDemais: false, dcf: null, mult: null, berkus: null, preFinal: null, desfecho: null, pontos: 0, fases: [] });
  $("#gameLog").innerHTML = "";
  show("#screen-intro");
  graficoAula(); graficoRunway(); revelarIntro();
}
$("#btnPlay").onclick = iniciarPartida;
$("#btnGloss").onclick = () => { montarGlossario(); show("#screen-gloss"); };
$("#btnGlossBack").onclick = () => { atualizarMenu(); show("#screen-menu"); };
$("#btnStartRound").onclick = () => { medir("aula_concluida"); show("#screen-game"); round1(); };

/* ---------------- login ---------------- */
function entrar() {
  $("#accountBadge").hidden = false;
  atualizarMenu(); show("#screen-menu");
}
// Caminho principal de quem chega pelo LinkedIn: joga sem cadastro. A conta é criada só
// neste navegador (ou reaproveitada, depois de "sair") e a partida começa na aula.
$("#btnJogarAgora").onclick = () => {
  encerrarRosto(); descartarPendente();
  const nova = !conta;
  if (!conta) conta = novaConta(null);
  medir("entrada", { metodo: "sem_cadastro", nova });
  entrar();
  iniciarPartida();
};
$("#btnEmail").onclick = () => { encerrarRosto(); descartarPendente(); $("#emailBox").hidden = false; $("#faceBox").hidden = true; $("#emailInput").focus(); };
$("#btnEmailGo").onclick = async () => {
  const email = $("#emailInput").value.trim();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return msg("#loginMsg", "Informe um e-mail válido.", "err");
  // Este e-mail já tem conta com rosto no banco (cadastrada em outro aparelho) e não é a conta
  // deste navegador: recuperar a conta exige confirmar com o rosto. Só o e-mail não basta.
  const ehDaqui = conta?.email && conta.email.toLowerCase() === email.toLowerCase() && !conta.emailEmUso;
  if (!ehDaqui) {
    const botao = $("#btnEmailGo"); botao.disabled = true;
    const info = await nuvem.chamar("email", { email });
    botao.disabled = false;
    if (info?.temRosto) {
      FACE.emailNuvem = email;
      $("#emailBox").hidden = true; $("#faceBox").hidden = false;
      medir("entrada_nuvem", { etapa: "pediu_rosto" });
      return pintarConsentimento("entrar");
    }
    if (info?.temConta) {
      // Conta de outro aparelho, sem rosto: não há como provar que é sua. Segue com uma conta
      // deste navegador; o e-mail fica só aqui e não é ligado à conta do banco.
      msg("#loginMsg", "Este e-mail já tem conta em outro aparelho, sem rosto cadastrado. Seguimos com uma conta só deste navegador.", "");
    }
  }
  const nova = !conta;
  if (!conta) conta = novaConta(email); else { conta.email = email; salvarConta(conta); }
  medir("entrada", { metodo: "email", nova });
  // Entrou por e-mail e este aparelho ainda não tem o rosto: oferece vincular com 1 foto
  // só — é assim que o rosto passa a existir aqui (sem servidor, não há como puxar o
  // cadastro de outro aparelho). Recusar vai direto para o jogo; a oferta volta no
  // próximo login por e-mail e no menu ("Vincular meu rosto neste aparelho").
  if (!conta.rosto) { oferecerVinculo(); return; }
  msg("#loginMsg", "Conta aberta. Bem-vinda de volta, fundadora.", "ok");
  entrar();
};
/** Oferta de re-vínculo rápido: 1 foto só, com o consentimento na mesma tela — sem o
    fluxo de "como funciona" nem os 3 passos. "Agora não" vai direto para o jogo. */
function oferecerVinculo() {
  encerrarRosto(); descartarPendente();
  $("#faceBox").hidden = false; $("#emailBox").hidden = true;
  const marca = h("input", { type: "checkbox", id: "rosto-ok" });
  const seguir = h("button", { type: "submit", class: "btn primary", disabled: true }, "Vincular meu rosto");
  marca.addEventListener("change", () => (seguir.disabled = !marca.checked));
  const form = h("form", { class: "rosto-consent", onsubmit: (ev) => { ev.preventDefault(); if (marca.checked) capturar("cadastrar"); } },
    h("h3", {}, "Vincular meu rosto aqui"),
    conta?.rostoRevincular
      ? h("p", { class: "msg" }, "Melhoramos o reconhecimento do rosto e o cadastro antigo foi apagado. Vincule de novo para continuar entrando só olhando para a câmera.")
      : null,
    h("p", {}, "Você entrou com o e-mail. Quer vincular seu rosto aqui? Depois, basta olhar para a câmera para entrar. Leva uns 2 segundos."),
    h("details", { class: "rosto-termo-dobra" }, h("summary", {}, "Ler o termo"),
      h("div", { class: "rosto-termo" }, ROSTO.TERMO.map((p) => h("p", {}, p)), linkPolitica(ROSTO.TERMO_VERSAO))),
    h("label", { class: "rosto-marca", for: "rosto-ok" }, marca, " Tenho 18 anos ou mais, li a política e autorizo o tratamento do meu rosto (dado biométrico) para esta finalidade."),
    h("p", { class: "muted small" }, nuvem.rosto
      ? "O rosto fica cifrado neste navegador e no nosso banco, para você entrar em outro aparelho. Nenhuma imagem é guardada."
      : "O rosto fica só neste navegador, cifrado. Nenhuma imagem é guardada."),
    seguir,
    h("p", { class: "rosto-alternativa" }, h("button", { type: "button", class: "linklike", onclick: () => { fecharFace(); entrar(); } }, "Agora não — ir para o jogo")),
  );
  $("#faceFlow").replaceChildren(form);
}
/* ---------------- rosto: telas (espelham public/rosto.js do Enxame) ---------------- */
function irParaEmail() {
  encerrarRosto(); descartarPendente(); FACE.emailNuvem = null;
  $("#faceBox").hidden = true; $("#emailBox").hidden = false; $("#emailInput").focus();
}
function fecharFace() {
  encerrarRosto(); descartarPendente(); FACE.emailNuvem = null;
  $("#faceBox").hidden = true;
  // Veio do menu ("Vincular meu rosto neste aparelho"): fechar volta para o jogo.
  if (FACE.deMenu) { FACE.deMenu = false; entrar(); }
}
function cabecalhoFace(titulo) {
  return h("div", { class: "rosto-topo" },
    h("h3", {}, titulo),
    h("button", { type: "button", class: "linklike", onclick: fecharFace }, "Fechar"),
  );
}
function pintarComoFunciona(para) {
  const e = FACE.estado || {};
  const passo = (titulo, texto, ativo) => h("li", { class: ativo ? "atual" : null }, h("b", {}, titulo), h("span", {}, texto));
  const como = h("ol", { class: "rosto-como" },
    passo("Olhe para a câmera", "Uns 2 segundos, sozinho e com luz de frente.", true),
    passo("Já cadastrou?", "Você entra na sua conta, com o histórico de partidas, sem senha nem código.", false),
    passo("Primeira vez?", nuvem.rosto
      ? "Mostramos o termo e, se aceitar, o rosto fica cifrado neste navegador e, se a conta tiver e-mail, no nosso banco. Em outro aparelho, entre com o e-mail e confirme com o rosto."
      : "Mostramos o termo e, se aceitar, o rosto fica cifrado neste navegador. Em outro aparelho, entre com o e-mail e vincule o rosto lá.", false),
  );
  trocar($("#faceFlow"),
    cabecalhoFace("Entrar com o rosto"),
    e.revincular && !e.cadastrado
      ? h("p", { class: "msg" }, "Melhoramos o reconhecimento do rosto e o cadastro antigo foi apagado. Olhe para a câmera para cadastrar de novo.")
      : null,
    e.cadastrado
      ? h("p", { class: "msg ok" }, conta?.rosto?.nuvem
        ? "Seu rosto está cadastrado. Em outro aparelho, entre com o e-mail e confirme com o rosto."
        : "Seu rosto está cadastrado neste navegador. Em outro aparelho, entre com o e-mail e vincule o rosto lá.")
      : como,
    h("div", { class: "rosto-botoes rosto-botoes-grandes" },
      h("button", { type: "button", class: "btn primary", onclick: () => pintarConsentimento(para) }, "Entrar com o rosto")),
    e.cadastrado ? h("button", { type: "button", class: "linklike danger", onclick: apagarRosto }, "Apagar meu rosto") : null,
    h("p", { class: "muted small" }, nuvem.rosto
      ? "Já cadastrou em outro aparelho? Use o e-mail: o rosto confirma que é você."
      : "Conta e rosto ficam só neste navegador."),
    h("p", { class: "rosto-alternativa" }, h("button", { type: "button", class: "linklike", onclick: irParaEmail }, "Usar o e-mail")),
  );
}

function linkPolitica(versao) {
  return h("p", { class: "muted small" }, `Termo versão ${versao}. `,
    h("a", { href: "privacidade.html", target: "_blank", rel: "noopener" }, "Política de privacidade"), ".");
}
function pintarConsentimento(para, erro) {
  if (para === "entrar" && !erro && autorizouEntrar()) return capturar(para);
  const e = FACE.estado || {};
  const termo = e.termo ?? ROSTO.TERMO;
  const marca = h("input", { type: "checkbox", id: "rosto-ok" });
  const seguir = h("button", { type: "submit", class: "btn primary", disabled: true }, "Abrir a câmera");
  marca.addEventListener("change", () => (seguir.disabled = !marca.checked));
  const form = h("form", { class: "rosto-consent", onsubmit: (ev) => { ev.preventDefault(); if (!marca.checked) return; if (para === "entrar") lembrarAutorizacao(); capturar(para); } },
    // Entrar: sem texto antes da câmera (quem já tem cadastro só quer entrar). Os avisos de cadastro aparecem
    // depois da leitura, e só se o rosto não for encontrado (pintarCadastroPendente).
    para === "cadastrar"
      ? h("div", { class: "rosto-termo" }, termo.map((p) => h("p", {}, p)), linkPolitica(e.termoVersao ?? ROSTO.TERMO_VERSAO))
      : null,
    h("label", { class: "rosto-marca", for: "rosto-ok" }, marca,
      para === "cadastrar"
        ? " Tenho 18 anos ou mais, li a política e autorizo o tratamento do meu rosto (dado biométrico) para esta finalidade."
        : " Autorizo usar a câmera e o reconhecimento facial agora, para entrar na minha conta."),
    erro ? h("p", { class: "msg err", role: "alert" }, erro) : null,
    h("ol", { class: "rosto-dicas" },
      h("li", {}, "Marque a caixa acima e toque em \"Abrir a câmera\"."),
      h("li", {}, "Se o navegador perguntar, toque em \"Permitir\" a câmera."),
      h("li", {}, "Segure o celular na altura do rosto, sozinho e com luz de frente, e olhe para o oval por uns 3 segundos."),
      h("li", {}, "Às vezes pedimos um passo a mais, como fechar um olho: é só seguir a instrução na tela.")),
    seguir,
    h("p", { class: "rosto-alternativa" }, h("button", { type: "button", class: "linklike", onclick: irParaEmail }, "Usar o e-mail")),
  );
  $("#faceFlow").replaceChildren(cabecalhoFace(para === "cadastrar" ? "Cadastrar meu rosto" : "Entrar com o rosto"), form);
}

/** giro: a piscada não passou e o servidor passou a exigir o giro; manda o desafio pronto. */
function pintarErro(para, texto, { duplicata = false, giro = null } = {}) {
  // Leitura automática ao abrir: falhou sem ninguém ter tocado em nada — volta ao login
  // em silêncio, com o botão "Entrar com rosto" à vista, em vez de uma tela de erro.
  if (FACE.auto) { FACE.auto = false; fecharFace(); return; }
  $("#faceFlow").replaceChildren(...[
    cabecalhoFace(para === "cadastrar" ? "Cadastrar meu rosto" : "Entrar com o rosto"),
    h("p", { class: "msg err", role: "alert" }, texto),
    giro ? h("p", { class: "muted" }, "Agora a verificação é virando a cabeça devagar para os lados, quando pedido.") : null,
    h("div", { class: "rosto-botoes" },
      giro ? h("button", { type: "button", class: "btn primary", onclick: () => capturar(para, giro) }, "Virar a cabeça") : null,
      // Rosto já cadastrado em outra conta: o caminho é entrar nela, não tentar cadastrar de novo.
      duplicata
        ? h("button", { type: "button", class: "btn primary", onclick: () => pintarConsentimento("entrar") }, "Entrar com o rosto")
        : giro ? null : h("button", { type: "button", class: "btn primary", onclick: () => pintarConsentimento(para) }, "Tentar de novo"),
      h("button", { type: "button", class: "btn", onclick: irParaEmail }, "Usar o e-mail"),
    ),
  ].filter(Boolean));
}

function servicoGiro() { return API_BASE ? null : servicoLocal.desafioGiro(); }

async function capturar(para, desafioDado) {
  encerrarRosto();
  const meu = (FACE.fluxo = { para, stream: null, cancelado: false });
  const flow = $("#faceFlow");
  const video = h("video", { class: "rosto-video", autoplay: true, muted: true, playsinline: true });
  // O atributo muted posto por script não liga a propriedade: sem isto o Chrome pode barrar o play().
  video.muted = true;
  video.playsInline = true;
  const instrucao = h("p", { class: "rosto-instrucao", "aria-live": "assertive" }, "Abrindo a câmera…");
  const seta = h("span", { class: "rosto-seta", "aria-hidden": "true" });
  const barra = h("div", { class: "rosto-barra" }, h("i"));
  const passosUl = h("ol", { class: "rosto-passos", "aria-hidden": "true" });
  const palco = h("div", { class: "rosto-palco" }, video, h("div", { class: "rosto-oval" }), seta);
  trocar(flow,
    cabecalhoFace(para === "cadastrar" ? "Cadastrar meu rosto" : "Entrar com o rosto"),
    palco, instrucao, barra, passosUl,
    h("p", { class: "muted small" }, "A câmera desliga antes de enviar. Nenhuma foto é guardada."),
  );

  // Com backend, o navegador não carrega modelo nenhum: a análise é do serviço.
  if (!API_BASE) {
    instrucao.textContent = "Carregando modelos de rosto…";
    // Modelos já aquecidos em segundo plano ao abrir o login: aqui só se espera o resto,
    // com teto rígido de 8 s — nunca trava sem resposta; falhou, cai para o e-mail.
    const pronto = await Promise.race([aquecerFace(), espera(8000).then(() => false)]);
    if (!pronto) { if (meu.cancelado) return; encerrarRosto(); return pintarErro(para, "O rosto demorou demais aqui. Use o e-mail."); }
  }
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: _embutido ? "Embutido" : "NotFoundError" });
    try {
      meu.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    } catch (e) {
      // Alguns Android recusam as dimensões pedidas: tenta de novo só com a câmera frontal.
      if (e?.name !== "OverconstrainedError" && e?.name !== "NotReadableError") throw e;
      meu.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    }
  } catch (e) { if (meu.cancelado) return; encerrarRosto(); return pintarErro(para, erroCamera(e)); }
  if (meu.cancelado) return meu.stream.getTracks().forEach((t) => t.stop());
  video.srcObject = meu.stream;
  await video.play().catch(() => {});
  if (!(await esperarImagem(video, meu))) { if (meu.cancelado) return; encerrarRosto(); return pintarErro(para, erroCamera({ name: "SemImagem" })); }
  // A prévia mostra o quadro inteiro, igual à foto enviada (no celular em pé ele vem vertical).
  const prop = video.videoWidth / video.videoHeight;
  palco.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
  palco.style.width = `min(100%, calc(52vh * ${prop.toFixed(4)}))`; // em pé, não passa de metade da tela
  // Câmera de celular ainda ajusta luz e foco no começo: espera clarear (até ~2,5 s) antes de fotografar.
  instrucao.textContent = "Ajustando a câmera…";
  for (let i = 0; i < 25 && !meu.cancelado && brilho(video) < 35; i++) await espera(100);
  await espera(400);

  // O desafio (modo e ordem dos lados) vem do servidor e vale 90 s.
  let desafio = desafioDado;
  if (!desafio) {
    try { desafio = await servico.desafio(para); }
    catch (e) { encerrarRosto(); return pintarErro(para, e?.message || "Não consegui iniciar a verificação. Tente de novo."); }
  }
  if (meu.cancelado) return;
  const passivo = desafio.modo === "passivo";
  passosUl.replaceChildren(...(passivo ? [] : desafio.passos.map((p) => h("li", { "data-passo": p }, TEXTO[p][1]))));

  const frames = [];
  const descritores = [];

  // Amostra olhos/giro durante um passo (só no modo demonstração; com backend, a vivacidade é do serviço).
  async function amostrar(ms) {
    const olhos = [], giros = [];
    const fim = Date.now() + ms;
    while (Date.now() < fim && !meu.cancelado) {
      const t0 = Date.now();
      try {
        const lm = await landmarksDe(video);
        if (lm) {
          olhos.push(olhosDe(lm));
          const g = giroDe(lm);
          if (g != null) giros.push(g);
        }
      } catch {}
      const gasto = Date.now() - t0;
      if (gasto < 200) await espera(200 - gasto);
    }
    return { olhos, giros };
  }

  if (passivo) {
    instrucao.textContent = "Olhe para a câmera";
    if (!API_BASE) {
      // Lê até juntar amostras boas, dizendo ao vivo o que corrigir (luz, distância, de frente,
      // sozinho). A barra anda com as amostras aceitas, não com o relógio.
      barra.firstChild.style.transition = "width 200ms linear";
      barra.firstChild.style.width = "0%";
      const r = await lerRosto(video, meu, (texto, progresso) => {
        instrucao.textContent = texto;
        barra.firstChild.style.width = `${Math.round(progresso * 100)}%`;
      });
      if (!r) return; // cancelada
      if (r.erro) {
        encerrarRosto();
        return pintarErro(para, `${r.erro} Tente de novo — ou vire a cabeça para verificar.`, { giro: servicoGiro() });
      }
      descritores.push(r.media);
    } else {
      // O servidor manda N passos "frente" e exige exatamente N fotos (framesValidos). Antes o
      // cliente mandava 1 só e toda entrada passiva voltava 400 "Fotos inválidas".
      const total = MS_PASSIVO.aquecer + desafio.passos.length * 350;
      barra.firstChild.style.transition = `width ${total}ms linear`;
      barra.offsetWidth;
      barra.firstChild.style.width = "100%";
      await espera(MS_PASSIVO.aquecer);
      for (let i = 0; i < desafio.passos.length && !meu.cancelado; i++) {
        if (i) await espera(350);
        frames.push(quadro(video));
      }
    }
  } else {
    for (const [i, passo] of desafio.passos.entries()) {
      if (meu.cancelado) return;
      passosUl.children[i]?.classList.add("atual");
      instrucao.textContent = TEXTO[passo][0];
      seta.textContent = passo === "esquerda" || passo === "direita" ? TEXTO[passo][1] : "";
      seta.dataset.lado = passo;
      const ms = MS_PASSO[passo];
      barra.firstChild.style.transition = "none";
      barra.firstChild.style.width = "0%";
      barra.offsetWidth; // reinicia a animação
      barra.firstChild.style.transition = `width ${ms}ms linear`;
      barra.firstChild.style.width = "100%";
      let amostras = { olhos: [], giros: [] };
      if (!API_BASE) amostras = await amostrar(ms);
      else await espera(ms);
      if (meu.cancelado) return;
      if (!API_BASE && (passo === "fecha_direito" || passo === "fecha_esquerdo")) {
        const alvo = passo === "fecha_direito" ? "dir" : "esq";
        const outro = passo === "fecha_direito" ? "esq" : "dir";
        const viu = amostras.olhos.filter((o) => o[alvo] < 0.2 && o[outro] > 0.2).length >= 2;
        if (!viu) {
          encerrarRosto();
          return pintarErro(para, "Não vi você fechar o olho pedido. Tente de novo, fechando só o olho pedido — ou vire a cabeça.", { giro: servicoGiro() });
        }
      } else if (!API_BASE && (passo === "esquerda" || passo === "direita")) {
        const ultimas = amostras.giros.slice(-3);
        const ok = passo === "esquerda" ? (g) => g > 0.65 : (g) => g < 0.35;
        if (ultimas.filter(ok).length < 2) {
          encerrarRosto();
          return pintarErro(para, `Não vi a cabeça virar para a ${passo === "esquerda" ? "esquerda" : "direita"}. Tente de novo, virando um pouco mais.`);
        }
      }
      // Sem backend, nenhum quadro precisa sair do vídeo: só o descritor, calculado aqui.
      if (API_BASE) frames.push(quadro(video));
      if ((passo === "frente" || passo === "abertos") && !API_BASE) {
        const d = await descritorDe(video);
        if (!d) { encerrarRosto(); return pintarErro(para, "Não achei um rosto bom na imagem: sozinho, de frente, perto e com luz. Tente de novo."); }
        descritores.push(d);
      }
      passosUl.children[i]?.classList.replace("atual", "feito");
    }
  }

  encerrarRosto(); // a câmera desliga antes de enviar
  flow.replaceChildren(cabecalhoFace(para === "cadastrar" ? "Cadastrar meu rosto" : "Entrar com o rosto"),
    h("p", { class: "msg" }, "Conferindo…"));
  let res;
  try {
    res = await servico.enviar(para, { nonce: desafio.nonce, frames, descritores, consentimento: true, termoVersao: FACE.estado?.termoVersao });
  } catch {
    res = { ok: false, erro: "Sem conexão. Tente de novo." };
  }
  if ($("#faceBox").hidden) return;
  // Vivacidade duvidosa no modo passivo: o servidor manda o desafio extra (piscada ou giro), que segue na hora.
  if (res.precisaDesafio && res.desafio?.nonce) {
    FACE.extras = (FACE.extras || 0) + 1;
    if (FACE.extras > 2) return pintarErro(para, "Não consegui confirmar a vivacidade. Use o e-mail.");
    flow.replaceChildren(cabecalhoFace(para === "cadastrar" ? "Cadastrar meu rosto" : "Entrar com o rosto"),
      h("p", { class: "rosto-instrucao", role: "status" }, `Só mais um passo: ${res.desafio.modo === "giro" ? "vire a cabeça quando pedido." : "feche um olho quando pedido."}`));
    await espera(1500);
    if ($("#faceBox").hidden) return;
    return capturar(para, res.desafio);
  }
  // Rosto sem cadastro (com vivacidade): o servidor guardou a leitura só em memória e manda o termo de cadastro.
  if (para === "entrar" && res.podeCadastrar && typeof res.pendente === "string") {
    FACE.pendente = res.pendente;
    return pintarCadastroPendente();
  }
  if (!res.ok) {
    return pintarErro(para, res.erro ?? "Não deu certo. Tente de novo.", {
      duplicata: res.status === 409 && res.duplicata,
      giro: res.status === 422 && res.giro?.nonce ? res.giro : null,
    });
  }
  await carregarEstado();
  atualizarBotaoFace();
  if (para === "entrar") {
    // Entrada remota: o servidor devolve a conta recuperada (id, passes). O navegador passa a ser ela;
    // o bônus grátis não é concedido de novo (a conta já existia quando foi criada).
    if (res.conta && res.conta !== conta?.id) {
      conta = {
        id: res.conta, email: res.email ?? conta?.email ?? null, criadoEm: new Date().toISOString(),
        gratisExpiraEm: res.gratisExpiraEm ?? new Date().toISOString(),
        gratisRestantes: typeof res.gratisRestantes === "number" ? res.gratisRestantes : (res.gratisUsado ? 4 : 5),
        passes: (res.passes ?? []).map((p) => ({ id: p.id, plano: p.plano, restantes: p.restantes, expiraEm: p.expiraEm })),
        extrato: [], partidas: [],
        rosto: { modelo: res.modelo ?? "hyperface_ir_50", termoVersao: FACE.estado?.termoVersao ?? ROSTO.TERMO_VERSAO, consentimentoEm: new Date().toISOString() },
      };
      salvarConta(conta);
    }
    medir("entrada", { metodo: "rosto", nova: false });
    msg("#loginMsg", "Reconheci você. Bem-vinda de volta.", "ok");
    entrar();
  } else pintarCadastrado();
}

function pintarCadastrado() {
  trocar($("#faceFlow"),
    cabecalhoFace("Rosto cadastrado"),
    h("p", { class: "msg ok" }, "Pronto. Neste navegador, basta olhar para a câmera para entrar. Em outro aparelho, entre com o e-mail e vincule o rosto lá."),
    h("p", { class: "muted small" }, "Para excluir o cadastro, use \"Apagar meu rosto\" na tela de entrada."),
    h("button", { type: "button", class: "btn primary", onclick: () => { fecharFace(); entrar(); } }, "Fechar"),
  );
}

/**
 * Entrada sem cadastro: os avisos e o consentimento do cadastro (os mesmos do cadastro direto).
 * Só depois do aceite o servidor grava a leitura já feita; nada de câmera de novo.
 */
function pintarCadastroPendente(erro) {
  const e = FACE.estado || {};
  const termo = e.termo ?? ROSTO.TERMO;
  const marca = h("input", { type: "checkbox", id: "rosto-ok" });
  const seguir = h("button", { type: "submit", class: "btn primary", disabled: true }, "Cadastrar meu rosto");
  marca.addEventListener("change", () => (seguir.disabled = !marca.checked));
  const agoraNao = () => { descartarPendente(); fecharFace(); };
  const form = h("form", { class: "rosto-consent", onsubmit: (ev) => { ev.preventDefault(); if (marca.checked) confirmarCadastroPendente(); } },
    h("p", {}, "Não encontrei cadastro para este rosto. Quer cadastrá-lo nesta conta? Assim, neste navegador, você entra só olhando para a câmera. Não precisa olhar de novo: usamos a leitura que acabou de fazer."),
    h("div", { class: "rosto-termo" }, termo.map((p) => h("p", {}, p)), linkPolitica(e.termoVersao ?? ROSTO.TERMO_VERSAO)),
    h("label", { class: "rosto-marca", for: "rosto-ok" }, marca,
      " Tenho 18 anos ou mais, li a política e autorizo o tratamento do meu rosto (dado biométrico) para esta finalidade."),
    erro ? h("p", { class: "msg err", role: "alert" }, erro) : null,
    h("p", { class: "muted small" }, "Se não aceitar, a leitura é apagada agora e nada fica guardado."),
    nuvem.rosto && !conta?.email
      ? h("p", { class: "muted small" }, "Sem e-mail, o rosto fica só neste navegador. Para entrar em outro aparelho, use o e-mail e vincule o rosto.")
      : null,
    h("div", { class: "rosto-botoes rosto-botoes-grandes" },
      seguir,
      h("button", { type: "button", class: "btn", onclick: agoraNao }, "Agora não")),
  );
  $("#faceFlow").replaceChildren(cabecalhoFace("Primeira vez com o rosto"), form);
}

async function confirmarCadastroPendente() {
  if (!FACE.pendente) return pintarErro("cadastrar", "A leitura do seu rosto expirou. Olhe para a câmera de novo.");
  $("#faceFlow").replaceChildren(cabecalhoFace("Cadastrar meu rosto"), h("p", { class: "msg" }, "Guardando…"));
  const token = FACE.pendente;
  FACE.pendente = null; // o servidor consome o token nesta chamada, dê certo ou não
  let res;
  try { res = await servico.cadastrarPendente(token, FACE.estado?.termoVersao); }
  catch { res = { ok: false, erro: "Sem conexão. Tente de novo." }; }
  await carregarEstado();
  atualizarBotaoFace();
  if ($("#faceBox").hidden) return;
  if (!res.ok) return pintarErro("cadastrar", res.erro ?? "Não deu certo. Tente de novo.", { duplicata: res.status === 409 && res.duplicata });
  pintarCadastrado();
}

async function abrirFace(para) {
  encerrarRosto();
  descartarPendente();
  FACE.auto = false;
  FACE.extras = 0;
  $("#faceBox").hidden = false; $("#emailBox").hidden = true;
  msg("#loginMsg", "");
  $("#faceFlow").replaceChildren(h("p", { class: "msg" }, "Abrindo…"));
  await carregarEstado();
  pintarComoFunciona(para);
}

/** Leitura automática ao abrir o login: só quando a conta já tem rosto E já autorizou
    o rosto antes neste aparelho (a câmera já foi liberada aqui). Espera os modelos
    (teto 8 s); qualquer falha volta ao login em silêncio — nunca trava, nunca erra
    na cara do usuário. Só roda com a tela de login à vista e sem a caixa de e-mail aberta. */
async function tentarEntrarAutomatico() {
  if (!conta?.rosto || !autorizouEntrar()) return;
  const parado = () => $("#screen-login").hidden || !$("#emailBox").hidden;
  if (parado()) return;
  const pronto = await Promise.race([aquecerFace(), espera(8000).then(() => false)]);
  if (!pronto || !conta?.rosto || parado()) return;
  FACE.auto = true;
  $("#faceBox").hidden = false; $("#emailBox").hidden = true;
  msg("#loginMsg", "");
  try { await capturar("entrar"); } finally { FACE.auto = false; }
}

async function apagarRosto() {
  if (!confirm("Apagar o cadastro do seu rosto agora? O e-mail continua valendo.")) return;
  const res = await servico.apagar().catch(() => ({ ok: false, erro: "Não consegui apagar agora." }));
  if (!res.ok) return msg("#loginMsg", res.erro || "Não consegui apagar agora.", "err");
  msg("#loginMsg", "Cadastro do rosto apagado.", "ok");
  await carregarEstado();
  atualizarBotaoFace();
  pintarComoFunciona("entrar");
}

function atualizarBotaoFace() {
  const b = $("#btnFace");
  if (!b) return;
  const st = $("#faceStatus");
  if (conta?.rosto) {
    b.textContent = "Entrar com rosto";
    if (st) { st.hidden = false; st.textContent = "Rosto cadastrado ✓"; }
  } else {
    b.textContent = "Entrar com o rosto";
    if (st) {
      st.hidden = !conta?.rostoRevincular;
      st.textContent = "Reconhecimento atualizado: vincule o rosto de novo.";
    }
  }
}

$("#btnFace").onclick = () => abrirFace("entrar");
const _bv0 = $("#btnVincular");
if (_bv0) _bv0.onclick = () => { FACE.deMenu = true; show("#screen-login"); abrirFace("cadastrar"); };
$("#btnSair").onclick = () => { encerrarRosto(); descartarPendente(); $("#accountBadge").hidden = true; show("#screen-login"); tentarEntrarAutomatico(); };

/* ---------------- código aberto: de onde veio este jogo ---------------- */
const _origem = $("#origemDialog");
$("#btnOrigem").onclick = () => {
  medir("codigo_aberto");
  _origem.classList.remove("on");
  _origem.showModal();
  _origem.scrollTop = 0;
  // A classe "on" dispara as animações (styles.css, .origem.on); tirar e pôr de novo as repete.
  requestAnimationFrame(() => requestAnimationFrame(() => _origem.classList.add("on")));
};

/* ---------------- Quick, compartilhar e rolagem entre rodadas ---------------- */
// Todo link para o site da Quick carrega data-quick com o lugar do clique (topo, fim, rodapé).
document.addEventListener("click", (ev) => {
  const a = ev.target?.closest?.("[data-quick]");
  if (a) medir("clique_quick", { local: a.dataset.quick });
});
const URL_JOGO = "https://quicksolutions-ai.com/game-valuation";
$("#btnCompartilhar").onclick = async () => {
  const d = G.desfecho;
  const resultado = d && d.status === "fechado"
    ? `Fechei a rodada da Vetta a ${fmtMi(d.pre)} pré-money, entregando ${d.dil.toFixed(1).replace(".", ",")}% da empresa.`
    : d && d.status === "walk" ? "Pedi demais e o investidor levantou da mesa."
    : "Saí da mesa sem rodada e a Vetta ficou sem caixa.";
  const texto = `${resultado} Valuation: o jogo da rodada, da Quick Solutions AI. Consegue fazer melhor?`;
  const url = `${URL_JOGO}?utm_source=linkedin&utm_medium=compartilhar`;
  // Celular: a folha de compartilhar do sistema (inclui o app do LinkedIn). Computador: o
  // compartilhador do LinkedIn, que só aceita a URL; o texto vai para a área de transferência.
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ title: "Valuation: o jogo da rodada", text: texto, url }); medir("compartilhar", { canal: "sistema" }); }
    catch {}
    return;
  }
  // Abre a janela antes de qualquer await: depois dele o Safari trata como pop-up e bloqueia.
  window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`, "_blank", "noopener");
  medir("compartilhar", { canal: "linkedin" });
  try { await navigator.clipboard.writeText(`${texto} ${url}`); msg("#compartilharMsg", "Texto copiado: cole no post do LinkedIn.", "ok"); } catch {}
};
// Rodadas 2 a 5 trocam o conteúdo de #roundBox sem rolar: traz a pergunta nova para a vista.
new MutationObserver(() => {
  if ($("#screen-game").hidden || G.rodada < 2) return;
  const box = $("#roundBox"), r = box.getBoundingClientRect();
  if (r.top < 0 || r.top > innerHeight * 0.5) {
    box.scrollIntoView({ behavior: REDUZIR_MOVIMENTO ? "auto" : "smooth", block: "start" });
  }
}).observe($("#roundBox"), { childList: true });
// Clique fora da caixa (no fundo escuro) também fecha.
_origem.addEventListener("click", (ev) => {
  if (ev.target !== _origem) return;
  const r = _origem.getBoundingClientRect();
  const dentro = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
  if (!dentro) _origem.close();
});

/* ---------------- init ---------------- */
nuvem.iniciar().then(() => nuvem.sincronizar()); // contas e partidas antigas sobem na primeira visita
atualizarBotaoFace();
if (conta) { $("#accountBadge").hidden = false; atualizarMenu(); show("#screen-menu"); }
else { show("#screen-login"); }
// O rosto agora é caminho secundário: os modelos (alguns MB) só baixam quando a pessoa abre
// "Entrar com rosto ou e-mail", ainda antes de pedir a câmera.
$("#entrarConta").addEventListener("toggle", (ev) => { if (ev.target.open) aquecerFace(); });
