/* Playtest 5 — rosto: 1 foto, aquecimento em 2º plano, leitura automática, re-vínculo por e-mail.
   Usa câmera falsa do Chrome + stub do faceapi (descritor determinístico de 128 dims),
   com o CDN do face-api bloqueado para o stub não ser sobrescrito. */
const puppeteer = require('/home/hatch/workspace/cbh-pdf/node_modules/puppeteer-core');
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

const STUB = (nulo) => `(() => {
  window.__detCalls = 0;
  const desc = new Float32Array(128);
  for (let i = 0; i < 128; i++) desc[i] = Math.sin(i + 1) * 0.5 + 0.5;
  window.faceapi = {
    tf: { ready: async () => {}, getBackend: () => 'webgl', setBackend: async () => {} },
    TinyFaceDetectorOptions: function () {},
    nets: {
      tinyFaceDetector: { loadFromUri: async () => {} },
      faceLandmark68TinyNet: { loadFromUri: async () => {} },
      faceRecognitionNet: { loadFromUri: async () => {} },
    },
    detectSingleFace: () => {
      window.__detCalls++;
      const lm = { positions: Array.from({ length: 68 }, (_, i) => ({ x: 100 + i, y: 100 })) };
      const alvo = ${nulo ? 'null' : '{ descriptor: desc }'};
      return { withFaceLandmarks: () => ({ landmarks: lm, withFaceDescriptor: async () => alvo }) };
    },
  };
})();`;

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/home/hatch/workspace/cbh-pdf/chrome/linux-160.0.8195.19/chrome-linux64/chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('ERR_TUNNEL') && !m.text().includes('ERR_FAILED')) errors.push('console: ' + m.text()); });
  // ERR_FAILED aqui é só o CDN do face-api bloqueado de propósito pelo teste (stub no lugar).
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.setRequestInterception(true);
  page.on('request', (r) => { r.url().includes('cdn.jsdelivr.net') ? r.abort() : r.continue(); });
  await page.evaluateOnNewDocument(STUB(false));

  await page.goto('http://localhost:8123/', { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(800);

  // ---- 1. Aquecimento em 2º plano ao abrir o login
  const warm = await page.evaluate(() => { try { return FACE.modelos; } catch (e) { return 'ERR:' + e.message; } });
  check('1. modelos aquecidos ao abrir o login', warm === true, warm);

  // ---- 2. Cadastro por rosto: 1 foto só
  await page.click('#btnFace'); await sleep(500);
  check('2. tela "Entrar com o rosto"', (await flowText(page)).includes('Entrar com o rosto'));
  await clickText(page, 'Entrar com o rosto'); await sleep(400);
  await page.click('#rosto-ok'); await clickText(page, 'Abrir a câmera');
  const achou = await waitFor(page, () => document.querySelector('#faceFlow')?.textContent.includes('Não encontrei cadastro'));
  check('2. leitura sem cadastro oferece cadastrar', achou, await flowText(page));
  const detCalls = await page.evaluate(() => window.__detCalls);
  check('2. captura única: 1 chamada ao descritor', detCalls === 1, detCalls);
  await page.click('#rosto-ok'); await clickText(page, 'Cadastrar meu rosto');
  const okCad = await waitFor(page, () => document.querySelector('#faceFlow')?.textContent.includes('Rosto cadastrado'));
  check('2. rosto cadastrado', okCad, await flowText(page));
  let c = await contaLS(page);
  check('2. localStorage tem descritor 128 dims', c?.rosto?.descritor?.length === 128 && c?.rosto?.modelo === 'face-api-128', { dims: c?.rosto?.descritor?.length, modelo: c?.rosto?.modelo });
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

  // ---- 4. Leitura automática ao abrir (com autorização lembrada)
  await page.evaluate(() => localStorage.setItem('qv_rosto_autorizou', '1'));
  await page.reload({ waitUntil: 'networkidle2' }); await sleep(600);
  await page.click('#btnSair');
  const autoMenu = await waitFor(page, () => !document.querySelector('#screen-menu').hidden, 10000);
  check('4. sair → leitura automática → menu, sem tocar em nada', autoMenu);
  const detAuto = await page.evaluate(() => window.__detCalls);
  check('4. leitura automática com 1 foto', detAuto === 1, detAuto);
  check('4. menu "Vincular" escondido (rosto já existe aqui)', await page.evaluate(() => document.querySelector('#btnVincular').hidden) === true);

  // ---- 5. Re-vínculo por e-mail (simula outro aparelho: conta nova)
  await page.evaluate(() => { localStorage.removeItem('qv_conta_v1'); localStorage.removeItem('qv_rosto_autorizou'); });
  await page.reload({ waitUntil: 'networkidle2' }); await sleep(600);
  await page.click('#btnEmail'); await page.type('#emailInput', 'contato@quicksolutions-ai.com');
  await page.click('#btnEmailGo'); await sleep(600);
  check('5. após e-mail, oferece vincular o rosto', (await flowText(page)).includes('Vincular meu rosto aqui'), await flowText(page));
  await page.click('#rosto-ok'); await clickText(page, 'Vincular com 1 foto');
  const okVinc = await waitFor(page, () => document.querySelector('#faceFlow')?.textContent.includes('Rosto cadastrado'));
  check('5. vínculo com 1 foto conclui', okVinc, await flowText(page));
  const detVinc = await page.evaluate(() => window.__detCalls);
  check('5. vínculo usou 1 foto', detVinc === 1, detVinc);
  c = await contaLS(page);
  check('5. nova conta tem e-mail + rosto', c?.email === 'contato@quicksolutions-ai.com' && c?.rosto?.descritor?.length === 128, { email: c?.email, dims: c?.rosto?.descritor?.length });
  await clickPrimary(page, 'Fechar'); await sleep(400);
  check('5. após vincular, entra no menu', await visivel(page, '#screen-menu'));

  // ---- 6. Fallback: foto única sem rosto → oferece o desafio com movimento
  const page2 = await browser.newPage();
  await page2.setViewport({ width: 390, height: 844, isMobile: true });
  await page2.setRequestInterception(true);
  page2.on('request', (r) => { r.url().includes('cdn.jsdelivr.net') ? r.abort() : r.continue(); });
  await page2.evaluateOnNewDocument(STUB(true));
  await page2.goto('http://localhost:8123/', { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(600);
  await page2.evaluate(() => localStorage.removeItem('qv_conta_v1'));
  await page2.reload({ waitUntil: 'networkidle2' }); await sleep(600);
  await page2.click('#btnFace'); await sleep(400);
  await page2.evaluate(() => { [...document.querySelectorAll('#faceFlow button')].find((x) => x.textContent.trim().includes('Entrar com o rosto'))?.click(); });
  await sleep(400);
  await page2.click('#rosto-ok');
  await page2.evaluate(() => { [...document.querySelectorAll('#faceFlow button')].find((x) => x.textContent.trim().includes('Abrir a câmera'))?.click(); });
  const giro = await waitFor(page2, () => [...document.querySelectorAll('#faceFlow button')].some((b) => b.textContent.includes('Virar a cabeça')), 15000);
  check('6. sem rosto na foto única → fallback "Virar a cabeça"', giro, await page2.evaluate(() => document.querySelector('#faceFlow')?.textContent));
  const temEmail = await page2.evaluate(() => [...document.querySelectorAll('#faceFlow button')].some((b) => b.textContent.includes('Usar o e-mail')));
  check('6. fallback mostra "Usar o e-mail"', temEmail);
  await page2.evaluate(() => { [...document.querySelectorAll('#faceFlow button')].find((b) => b.textContent.includes('Usar o e-mail'))?.click(); });
  await sleep(400);
  check('6. "Usar o e-mail" abre a caixa de e-mail', await visivel(page2, '#emailBox'));

  // ---- 7. Fallback: sem câmera → erro com saída para o e-mail (navegador sem câmera falsa)
  const browser2 = await puppeteer.launch({
    executablePath: '/home/hatch/workspace/cbh-pdf/chrome/linux-160.0.8195.19/chrome-linux64/chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  });
  const page3 = await browser2.newPage();
  await page3.setViewport({ width: 390, height: 844, isMobile: true });
  await page3.setRequestInterception(true);
  page3.on('request', (r) => { r.url().includes('cdn.jsdelivr.net') ? r.abort() : r.continue(); });
  await page3.evaluateOnNewDocument(STUB(false));
  await page3.goto('http://localhost:8123/', { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(600);
  await page3.evaluate(() => localStorage.removeItem('qv_conta_v1'));
  await page3.reload({ waitUntil: 'networkidle2' }); await sleep(600);
  await page3.click('#btnFace'); await sleep(400);
  await page3.evaluate(() => { [...document.querySelectorAll('#faceFlow button')].find((x) => x.textContent.trim().includes('Entrar com o rosto'))?.click(); });
  await sleep(400);
  await page3.click('#rosto-ok');
  await page3.evaluate(() => { [...document.querySelectorAll('#faceFlow button')].find((x) => x.textContent.trim().includes('Abrir a câmera'))?.click(); });
  const semCam = await waitFor(page3, () => document.querySelector('#faceFlow')?.textContent.includes('Usar o e-mail'), 15000);
  check('7. sem câmera → erro com saída para o e-mail', semCam, await page3.evaluate(() => document.querySelector('#faceFlow')?.textContent));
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
