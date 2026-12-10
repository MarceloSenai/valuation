/* Playtest 7: conta, partidas e rosto no banco, de ponta a ponta, em navegadores separados.
   Precisa do servidor local ligado a um banco (DATABASE_URL + ROSTO_CHAVE) com as migrações 000-004.
   Aparelho A: entra com e-mail, vincula o rosto (vai cifrado para o banco), joga uma partida.
   Aparelho B (navegador limpo): mesmo e-mail → o jogo pede o rosto → recupera a conta e o histórico.
   Aparelho C: mesmo e-mail com o rosto de outra pessoa → não entra.
   A apaga o rosto → o banco esquece. Câmera falsa + stub do face-api (o mesmo do playtest5).
   Uso: PUPPETEER_CORE=... CHROME_PATH=... BASE_URL=http://localhost:3000/ node test/playtest7.js */
const puppeteer = require(process.env.PUPPETEER_CORE || 'puppeteer-core');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = process.env.BASE_URL || 'http://localhost:3000/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let falhas = 0;
const check = (nome, ok, info) => { if (!ok) falhas++; console.log(`${ok ? 'PASS' : 'FAIL'} — ${nome}${info !== undefined ? ' :: ' + JSON.stringify(info) : ''}`); };
const waitFor = async (pg, fn, ms = 15000) => { const fim = Date.now() + ms; while (Date.now() < fim) { try { if (await pg.evaluate(fn)) return true; } catch {} await sleep(300); } return false; };
const api = async (corpo) => (await fetch(new URL('api/jogo', BASE), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })).json();
const contaLS = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem('qv_conta_v1') || 'null'));
const flowText = (pg) => pg.evaluate(() => document.querySelector('#faceFlow')?.textContent || '');
const clicar = (pg, texto) => pg.evaluate((t) => { const b = [...document.querySelectorAll('#faceFlow button')].find((x) => x.textContent.trim().includes(t) && !x.disabled); if (b) { b.click(); return true; } return false; }, texto);

const STUB = `(() => {
  window.__modo = 'ok';
  const titular = Array.from({ length: 128 }, (_, i) => Math.sin(i + 1) * 0.1);
  const outro = Array.from({ length: 128 }, (_, i) => Math.cos(i * 1.7 + 0.3) * 0.1);
  const ruido = (v) => Float32Array.from(v, (x) => x + (Math.random() - 0.5) * 0.01);
  const marcos = () => { const p = Array.from({ length: 68 }, () => ({ x: 320, y: 240 }));
    Object.assign(p[36], { x: 280, y: 200 }); Object.assign(p[39], { x: 300, y: 200 });
    Object.assign(p[42], { x: 340, y: 200 }); Object.assign(p[45], { x: 360, y: 200 }); Object.assign(p[30], { x: 320, y: 230 });
    return { positions: p }; };
  const leitura = () => [{ detection: { score: 0.95, box: { x: 220, y: 140, width: 200, height: 200 } }, landmarks: marcos(), descriptor: ruido(window.__modo === 'outro' ? outro : titular) }];
  window.faceapi = {
    tf: { ready: async () => {}, getBackend: () => 'webgl', setBackend: async () => {} },
    TinyFaceDetectorOptions: function () {},
    nets: { tinyFaceDetector: { loadFromUri: async () => {} }, faceLandmark68TinyNet: { loadFromUri: async () => {} }, faceRecognitionNet: { loadFromUri: async () => {} } },
    detectAllFaces: () => ({ withFaceLandmarks: () => ({ withFaceDescriptors: async () => leitura() }) }),
    detectSingleFace: () => ({ withFaceLandmarks: async () => ({ landmarks: leitura()[0].landmarks }) }),
  };
})();`;

async function aparelho(modo = 'ok') {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 390, height: 844, isMobile: true });
  pg.erros = [];
  pg.on('pageerror', (e) => pg.erros.push(e.message));
  await pg.setRequestInterception(true);
  pg.on('request', (r) => (r.url().includes('cdn.jsdelivr.net') || r.url().includes('_vercel') ? r.abort() : r.continue()));
  await pg.evaluateOnNewDocument(STUB);
  await pg.evaluateOnNewDocument((m) => { window.__modoInicial = m; }, modo);
  await pg.goto(BASE + '?medir=0', { waitUntil: 'networkidle2' });
  await pg.evaluate((m) => { window.__modo = m; }, modo);
  return { b, pg };
}
async function entrarComEmail(pg, email) {
  await pg.evaluate(() => { document.querySelector('#entrarConta').open = true; });
  await pg.click('#btnEmail'); await pg.type('#emailInput', email); await pg.click('#btnEmailGo');
}

(async () => {
  const estado = await api({ acao: 'estado' });
  if (!estado.banco || !estado.rosto) { console.log('Servidor sem banco ou sem ROSTO_CHAVE:', estado); process.exit(2); }
  const email = `ana.${Date.now().toString(36)}@exemplo.com`;

  // ---------------- aparelho A
  const A = await aparelho('ok');
  await entrarComEmail(A.pg, email);
  check('A: e-mail novo oferece vincular o rosto', await waitFor(A.pg, () => !!document.querySelector('#rosto-ok')));
  check('A: oferta mostra o termo novo', (await flowText(A.pg)).includes('nosso banco de dados'));
  await A.pg.click('#rosto-ok'); await clicar(A.pg, 'Vincular meu rosto');
  check('A: rosto cadastrado', await waitFor(A.pg, () => (document.querySelector('#faceFlow')?.textContent || '').includes('Pronto'), 20000));
  const contaA = await contaLS(A.pg);
  check('A: cópia local marcada como também no banco', contaA?.rosto?.nuvem === true, contaA?.rosto && { nuvem: contaA.rosto.nuvem });
  let e = await api({ acao: 'email', email });
  check('banco: e-mail tem conta e rosto', e.temConta && e.temRosto, e);
  await A.pg.evaluate(() => registrarPartida(conta, { pre: 6.8, dil: 18.1, runway: 23, status: 'fechado', cred: 3 }, { ancora: 'contrapos', wacc: 25, g: 3 }));
  check('A: partida sobe para o banco', await waitFor(A.pg, () => conta.partidas.every((p) => p.sinc)));
  check('A: nada de "null" na tela do rosto', !(await flowText(A.pg)).includes('null'));

  // ---------------- aparelho B (mesma pessoa, navegador limpo)
  const B = await aparelho('ok');
  await entrarComEmail(B.pg, email);
  check('B: e-mail com rosto no banco pede o rosto', await waitFor(B.pg, () => !!document.querySelector('#rosto-ok') || (document.querySelector('#faceFlow')?.textContent || '').includes('Olhe')));
  if (await B.pg.$('#rosto-ok')) { await B.pg.click('#rosto-ok'); await clicar(B.pg, 'Abrir a câmera'); }
  check('B: reconhecido e no menu', await waitFor(B.pg, () => !document.querySelector('#screen-menu').hidden, 25000), await flowText(B.pg));
  const contaB = await contaLS(B.pg);
  check('B: é a mesma conta de A', contaB?.id === contaA.id);
  check('B: histórico veio do banco', contaB?.partidas?.length === 1 && contaB.partidas[0].pre === 6.8, contaB?.partidas);
  check('B: rosto também gravado neste navegador', !!contaB?.rosto?.cifra || !!contaB?.rosto?.iv, contaB?.rosto && Object.keys(contaB.rosto));

  // ---------------- aparelho C (outra pessoa, mesmo e-mail)
  const C = await aparelho('outro');
  await entrarComEmail(C.pg, email);
  await waitFor(C.pg, () => !!document.querySelector('#rosto-ok'));
  if (await C.pg.$('#rosto-ok')) { await C.pg.click('#rosto-ok'); await clicar(C.pg, 'Abrir a câmera'); }
  check('C: rosto de outra pessoa é recusado', await waitFor(C.pg, () => (document.querySelector('#faceFlow')?.textContent || '').includes('Não reconheci'), 25000), await flowText(C.pg));
  check('C: continua sem a conta de A', (await contaLS(C.pg))?.id !== contaA.id);
  check('C: nada de "null" na tela do rosto', !(await flowText(C.pg)).includes('null'));

  // ---------------- A apaga o rosto
  await A.pg.evaluate(() => servicoLocal.apagar());
  e = await api({ acao: 'email', email });
  check('depois de apagar, o banco não tem mais o rosto', e.temConta && !e.temRosto, e);

  for (const x of [A, B, C]) { check('sem erros de página', x.pg.erros.length === 0, x.pg.erros); await x.b.close(); }
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
