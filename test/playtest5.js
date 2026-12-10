/* Playtest 5 — rosto: leitura com controle de qualidade, cadastro cifrado, limiar euclidiano,
   aquecimento em 2º plano, leitura automática, re-vínculo por e-mail e migração do formato antigo.
   Usa câmera falsa do Chrome + stub do faceapi, com o CDN do face-api bloqueado para o stub não
   ser sobrescrito. O stub tem modos (window.__modo): 'ok' (o titular, com ruído pequeno entre
   amostras), 'outro' (outra pessoa), 'dois' (dois rostos), 'lado' (de perfil), 'nulo' (sem rosto).
   Caminhos por variável de ambiente (padrões: os do ambiente onde o teste nasceu):
     PUPPETEER_CORE=<pasta do puppeteer-core>  CHROME_PATH=<binário do Chrome>  BASE_URL=http://localhost:8123/ */
const puppeteer = require(process.env.PUPPETEER_CORE || '/home/hatch/workspace/cbh-pdf/node_modules/puppeteer-core');
const CHROME = process.env.CHROME_PATH || '/home/hatch/workspace/cbh-pdf/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
const BASE = process.env.BASE_URL || 'http://localhost:8123/';
const AMOSTRAS = 3; // ROSTO.AMOSTRAS em game/app.js
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const check = (nome, cond, extra) => {
  console.log((cond ? 'PASS' : 'FAIL') + ' — ' + nome + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
  if (!cond) fails.push(nome);
};
const waitFor = async (page, fn, timeout = 12000, step = 300) => {
  const fim = Date.now() + timeout;
  while (Date.now() < fim) { try { if (await page.evaluate(fn)) return true; } catch {} await sleep(step); }
  return false;
};
const clickText = (pg, texto) => pg.evaluate((t) => {
  // Só dentro do fluxo de rosto: o botão do login ("Entrar com o rosto") tem o mesmo texto.
  const b = [...document.querySelectorAll('#faceFlow button')].find((x) => x.textContent.trim().includes(t) && !x.disabled);
  if (b) { b.click(); return true; } return false;
}, texto);
const clickPrimary = (pg, texto) => pg.evaluate((t) => {
  // O botão principal ("Fechar" do pintarCadastrado): há outro "Fechar" no cabeçalho.
  const b = [...document.querySelectorAll('#faceFlow button')].find((x) => x.textContent.trim() === t && x.classList.contains('btn'));
  if (b) { b.click(); return true; } return false;
}, texto);
const flowText = (pg) => pg.evaluate(() => document.querySelector('#faceFlow')?.textContent || '');
const visivel = (pg, sel) => pg.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.offsetParent !== null; }, sel);
const contaLS = (pg) => pg.evaluate(() => { try { return JSON.parse(localStorage.getItem('qv_conta_v1') || 'null'); } catch { return null; } });
const modo = (pg, m) => pg.evaluate((x) => { window.__modo = x; window.__detCalls = 0; }, m);
const detCalls = (pg) => pg.evaluate(() => window.__detCalls);
/** Abre "Entrar com o rosto" e marca a autorização (quando a caixa aparece). */
const abrirEntrar = async (pg) => {
  await pg.evaluate(() => { const d = document.querySelector('#entrarConta'); if (d) d.open = true; }); await pg.click('#btnFace'); await sleep(400);
  await clickText(pg, 'Entrar com o rosto'); await sleep(400);
  if (await pg.$('#rosto-ok')) { await pg.click('#rosto-ok'); await clickText(pg, 'Abrir a câmera'); }
};

const STUB = (modoInicial) => `(() => {
  window.__detCalls = 0;
  window.__modo = ${JSON.stringify(modoInicial)};
  // Descritores na escala do face-api (componentes ~±0,1; distância entre pessoas ~1).
  const titular = Array.from({ length: 128 }, (_, i) => Math.sin(i + 1) * 0.1);
  const outro = Array.from({ length: 128 }, (_, i) => Math.cos(i * 1.7 + 0.3) * 0.1);
  const ruido = (v) => Float32Array.from(v, (x) => x + (Math.random() - 0.5) * 0.01);
  // 68 pontos; olhos e nariz de um rosto de frente (giro = 0,5) ou de perfil (giro ≈ 0,9).
  const marcos = (lado) => {
    const p = Array.from({ length: 68 }, () => ({ x: 320, y: 240 }));
    const nariz = lado ? 344 : 320;
    Object.assign(p[36], { x: 280, y: 200 }); Object.assign(p[39], { x: 300, y: 200 });
    Object.assign(p[42], { x: 340, y: 200 }); Object.assign(p[45], { x: 360, y: 200 });
    Object.assign(p[30], { x: nariz, y: 230 });
    // pálpebras abertas (EAR ~0,3) para o desafio de piscada
    [[37, 38, 40, 41], [43, 44, 46, 47]].forEach(([a, b, c, d], k) => {
      const x0 = k ? 340 : 280;
      Object.assign(p[a], { x: x0 + 6, y: 197 }); Object.assign(p[b], { x: x0 + 14, y: 197 });
      Object.assign(p[c], { x: x0 + 14, y: 203 }); Object.assign(p[d], { x: x0 + 6, y: 203 });
    });
    return { positions: p };
  };
  const rosto = (desc, x = 220, lado = false) => ({
    detection: { score: 0.95, box: { x, y: 140, width: 200, height: 200 } },
    landmarks: marcos(lado), descriptor: ruido(desc),
  });
  const leitura = () => {
    const m = window.__modo;
    if (m === 'nulo') return [];
    if (m === 'outro') return [rosto(outro)];
    if (m === 'dois') return [rosto(titular, 60), rosto(outro, 380)];
    if (m === 'lado') return [rosto(titular, 220, true)];
    return [rosto(titular)];
  };
  window.faceapi = {
    tf: { ready: async () => {}, getBackend: () => 'webgl', setBackend: async () => {} },
    TinyFaceDetectorOptions: function () {},
    nets: {
      tinyFaceDetector: { loadFromUri: async () => {} },
      faceLandmark68TinyNet: { loadFromUri: async () => {} },
      faceRecognitionNet: { loadFromUri: async () => {} },
    },
    detectAllFaces: () => {
      window.__detCalls++;
      return { withFaceLandmarks: () => ({ withFaceDescriptors: async () => leitura() }) };
    },
    detectSingleFace: () => {
      const r = leitura()[0] || null;
      return { withFaceLandmarks: async () => r && { landmarks: r.landmarks } };
    },
  };
})();`;

const novoNavegador = (comCamera = true) => puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    ...(comCamera ? ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] : [])],
});
const novaPagina = async (browser, modoInicial, errors) => {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true });
  if (errors) {
    page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('ERR_TUNNEL') && !m.text().includes('ERR_FAILED')) errors.push('console: ' + m.text()); });
    // ERR_FAILED aqui é só o CDN do face-api bloqueado de propósito pelo teste (stub no lugar).
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  }
  await page.setRequestInterception(true);
  page.on('request', (r) => { r.url().includes('cdn.jsdelivr.net') ? r.abort() : r.continue(); });
  await page.evaluateOnNewDocument(STUB(modoInicial));
  await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(600);
  return page;
};

(async () => {
  const browser = await novoNavegador();
  const errors = [];
  const page = await novaPagina(browser, 'ok', errors);

  // ---- 1. Visitante novo não baixa os modelos; eles aquecem ao abrir "Entrar com rosto ou e-mail"
  const frio = await page.evaluate(() => { try { return FACE.modelos; } catch (e) { return 'ERR:' + e.message; } });
  check('1. modelos não baixam só por abrir o login', frio !== true, frio);
  await page.evaluate(() => { document.querySelector('#entrarConta').open = true; }); await sleep(800);
  const warm = await page.evaluate(() => { try { return FACE.modelos; } catch (e) { return 'ERR:' + e.message; } });
  check('1. modelos aquecidos ao abrir a entrada com conta', warm === true, warm);

  // ---- 2. Cadastro por rosto: leitura com amostras boas, gravado cifrado
  await modo(page, 'ok');
  await abrirEntrar(page);
  const achou = await waitFor(page, () => document.querySelector('#faceFlow')?.textContent.includes('Não encontrei cadastro'));
  check('2. leitura sem cadastro oferece cadastrar', achou, await flowText(page));
  check(`2. leitura junta ${AMOSTRAS} amostras boas`, (await detCalls(page)) === AMOSTRAS, await detCalls(page));
  await page.click('#rosto-ok'); await clickText(page, 'Cadastrar meu rosto');
  const okCad = await waitFor(page, () => document.querySelector('#faceFlow')?.textContent.includes('Rosto cadastrado'));
  check('2. rosto cadastrado', okCad, await flowText(page));
  let c = await contaLS(page);
  check('2. localStorage guarda só a cifra (sem descritor em claro)',
    !!c?.rosto?.cifra && !!c?.rosto?.iv && c?.rosto?.descritor === undefined && c?.rosto?.modelo === 'face-api-128-euclid-v2',
    { chaves: c?.rosto && Object.keys(c.rosto), modelo: c?.rosto?.modelo });
  const chaveOk = await page.evaluate(async () => { const k = await chaveRosto(false); return !!k && k.extractable === false; });
  check('2. chave AES no IndexedDB, não extraível', chaveOk === true, chaveOk);
  await clickPrimary(page, 'Fechar'); await sleep(400);
  check('2. depois de cadastrar, entra no menu', await visivel(page, '#screen-menu'));

  // ---- 3. Estado cadastrado visível (sem auto-start: tira a autorização lembrada)
  await page.evaluate(() => localStorage.removeItem('qv_rosto_autorizou'));
  await page.reload({ waitUntil: 'networkidle2' }); await sleep(600);
  check('3. menu após reload (conta existe)', await visivel(page, '#screen-menu'));
  await page.click('#btnSair'); await sleep(600);
  check('3. login mostra "Rosto cadastrado ✓"', (await page.evaluate(() => document.querySelector('#faceStatus')?.textContent)) === 'Rosto cadastrado ✓');
  check('3. botão único "Entrar com rosto"', (await page.evaluate(() => document.querySelector('#btnFace')?.textContent)) === 'Entrar com rosto');
  check('3. sem autorização lembrada, não dispara a câmera sozinha', await visivel(page, '#faceBox') === false);

  // ---- 3b. Outra pessoa NÃO entra na conta (antes, com cosseno ≥ 0,55, entrava)
  await modo(page, 'outro');
  await abrirEntrar(page);
  const recusou = await waitFor(page, () => document.querySelector('#faceFlow')?.textContent.includes('Não reconheci seu rosto'));
  check('3b. rosto de outra pessoa é recusado', recusou, await flowText(page));
  check('3b. continua fora do menu', await visivel(page, '#screen-menu') === false);
  await clickText(page, 'Fechar'); await sleep(300);

  // ---- 3c. Dois rostos ou de perfil: não lê, e diz o que corrigir
  await modo(page, 'dois');
  await abrirEntrar(page);
  const doisMsg = await waitFor(page, () => document.querySelector('#faceFlow')?.textContent.includes('mais de um rosto'), 15000);
  check('3c. dois rostos → pede para ficar sozinho', doisMsg, await flowText(page));
  await clickText(page, 'Fechar'); await sleep(300);
  await modo(page, 'lado');
  await abrirEntrar(page);
  const ladoMsg = await waitFor(page, () => document.querySelector('#faceFlow')?.textContent.includes('Olhe de frente'), 15000);
  check('3c. de perfil → pede para olhar de frente', ladoMsg, await flowText(page));
  await clickText(page, 'Fechar'); await sleep(300);

  // ---- 3d. O titular entra
  await modo(page, 'ok');
  await abrirEntrar(page);
  const entrou = await waitFor(page, () => !document.querySelector('#screen-menu').hidden, 12000);
  check('3d. o titular entra pelo rosto', entrou, await flowText(page));

  // ---- 4. Leitura automática ao abrir (com autorização lembrada)
  await page.evaluate(() => localStorage.setItem('qv_rosto_autorizou', '1'));
  await page.reload({ waitUntil: 'networkidle2' }); await sleep(600);
  await modo(page, 'ok');
  await page.click('#btnSair');
  const autoMenu = await waitFor(page, () => !document.querySelector('#screen-menu').hidden, 10000);
  check('4. sair → leitura automática → menu, sem tocar em nada', autoMenu);
  check(`4. leitura automática com ${AMOSTRAS} amostras`, (await detCalls(page)) === AMOSTRAS, await detCalls(page));
  check('4. menu "Vincular" escondido (rosto já existe aqui)', await page.evaluate(() => document.querySelector('#btnVincular').hidden) === true);

  // ---- 4b. Apagar o rosto apaga o cadastro, a chave e a autorização lembrada
  await page.evaluate(() => { localStorage.removeItem('qv_rosto_autorizou'); });
  await page.click('#btnSair'); await sleep(400);
  await page.evaluate(() => { const d = document.querySelector('#entrarConta'); if (d) d.open = true; }); await page.click('#btnFace'); await sleep(400);
  page.once('dialog', (d) => d.accept());
  await clickText(page, 'Apagar meu rosto');
  await waitFor(page, () => (document.querySelector('#loginMsg')?.textContent || '').includes('apagado'));
  c = await contaLS(page);
  const semChave = await page.evaluate(async () => (await chaveRosto(false)) === null);
  check('4b. apagar remove o cadastro e a chave', c?.rosto === null && semChave, { rosto: c?.rosto, semChave });

  // ---- 5. Re-vínculo por e-mail (simula outro aparelho: conta nova)
  await page.evaluate(() => { localStorage.removeItem('qv_conta_v1'); localStorage.removeItem('qv_rosto_autorizou'); });
  await page.reload({ waitUntil: 'networkidle2' }); await sleep(600);
  await modo(page, 'ok');
  await page.evaluate(() => { const d = document.querySelector('#entrarConta'); if (d) d.open = true; }); await page.click('#btnEmail'); await page.type('#emailInput', 'teste@exemplo.com');
  await page.click('#btnEmailGo'); await sleep(600);
  check('5. após e-mail, oferece vincular o rosto', (await flowText(page)).includes('Vincular meu rosto aqui'), await flowText(page));
  await page.click('#rosto-ok'); await clickText(page, 'Vincular meu rosto');
  const okVinc = await waitFor(page, () => document.querySelector('#faceFlow')?.textContent.includes('Rosto cadastrado'));
  check('5. vínculo conclui', okVinc, await flowText(page));
  check(`5. vínculo usou ${AMOSTRAS} amostras`, (await detCalls(page)) === AMOSTRAS, await detCalls(page));
  c = await contaLS(page);
  check('5. nova conta tem e-mail + rosto cifrado', c?.email === 'teste@exemplo.com' && !!c?.rosto?.cifra, { email: c?.email, rosto: c?.rosto && Object.keys(c.rosto) });
  await clickPrimary(page, 'Fechar'); await sleep(400);
  check('5. após vincular, entra no menu', await visivel(page, '#screen-menu'));

  // ---- 5b. Migração: cadastro antigo (descritor em texto puro) é apagado e pede novo vínculo
  await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem('qv_conta_v1'));
    c.rosto = { descritor: Array.from({ length: 128 }, () => 0.1), modelo: 'face-api-128', termoVersao: '2026-12-10' };
    localStorage.setItem('qv_conta_v1', JSON.stringify(c));
  });
  await page.reload({ waitUntil: 'networkidle2' }); await sleep(600);
  c = await contaLS(page);
  check('5b. descritor antigo em claro sai do localStorage', c?.rosto === null && c?.rostoRevincular === true, { rosto: c?.rosto, revincular: c?.rostoRevincular });
  await page.click('#btnSair'); await sleep(400);
  check('5b. login avisa para vincular de novo', ((await page.evaluate(() => document.querySelector('#faceStatus')?.textContent)) || '').includes('vincule o rosto de novo'));

  // ---- 6. Fallback: nenhum rosto na leitura → oferece o desafio com movimento
  const page2 = await novaPagina(browser, 'nulo');
  await page2.evaluate(() => localStorage.removeItem('qv_conta_v1'));
  await page2.reload({ waitUntil: 'networkidle2' }); await sleep(600);
  await abrirEntrar(page2);
  const giro = await waitFor(page2, () => [...document.querySelectorAll('#faceFlow button')].some((b) => b.textContent.includes('Virar a cabeça')), 15000);
  check('6. sem rosto na leitura → fallback "Virar a cabeça"', giro, await flowText(page2));
  const temEmail = await page2.evaluate(() => [...document.querySelectorAll('#faceFlow button')].some((b) => b.textContent.includes('Usar o e-mail')));
  check('6. fallback mostra "Usar o e-mail"', temEmail);
  await page2.evaluate(() => { [...document.querySelectorAll('#faceFlow button')].find((b) => b.textContent.includes('Usar o e-mail'))?.click(); });
  await sleep(400);
  check('6. "Usar o e-mail" abre a caixa de e-mail', await visivel(page2, '#emailBox'));

  // ---- 7. Fallback: sem câmera → erro com saída para o e-mail (navegador sem câmera falsa)
  const browser2 = await novoNavegador(false);
  const page3 = await novaPagina(browser2, 'ok');
  await page3.evaluate(() => localStorage.removeItem('qv_conta_v1'));
  await page3.reload({ waitUntil: 'networkidle2' }); await sleep(600);
  await abrirEntrar(page3);
  const semCam = await waitFor(page3, () => document.querySelector('#faceFlow')?.textContent.includes('Usar o e-mail'), 15000);
  check('7. sem câmera → erro com saída para o e-mail', semCam, await flowText(page3));
  await browser2.close();

  // ---- 8. Sanidade: DCF, monetização off, admin, fim de partida intactos
  const san = await page.evaluate(() => ({
    dcf: [+dcf(0.25, 0.03).equity.toFixed(2), +dcf(0.18, 0.05).equity.toFixed(2)],
    off: MONETIZACAO_OFF, admin: typeof ehAdmin === 'function',
    fim: typeof animarFim === 'function' && typeof donutCap === 'function',
  }));
  check('8. DCF 5.43/10.42 intacto', san.dcf[0] === 5.43 && san.dcf[1] === 10.42, san.dcf);
  check('8. monetização desligada', san.off === true);
  check('8. admin intacto', san.admin === true);
  check('8. tela de fim intacta', san.fim === true);

  check('sem erros reais de console/página', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  console.log(fails.length ? `\n${fails.length} FALHA(S): ${fails.join(' | ')}` : '\nTODOS OS CHECKS PASSARAM');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('ERRO NO TESTE:', e); process.exit(1); });
