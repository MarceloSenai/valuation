const puppeteer = require('/home/hatch/workspace/cbh-pdf/node_modules/puppeteer-core');
const fs = require('fs');
const OUT = '/home/hatch/workspace/game-anything-demo/test/shots';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const check = (nome, cond, extra) => {
  console.log((cond ? 'PASS' : 'FAIL') + ' — ' + nome + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
  if (!cond) fails.push(nome);
};

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/home/hatch/workspace/cbh-pdf/chrome/linux-160.0.8195.19/chrome-linux64/chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const estado = () => page.evaluate(() => ({
    pontos: G.pontos, fases: G.fases, rodada: G.rodada, cred: G.credibilidade,
    selos: (conta.selos || []), humor: document.querySelector('#cena')?.dataset.humor,
    fala: document.querySelector('#falaInvestidor')?.textContent,
    xp: document.querySelector('#xpLabel')?.textContent,
    mapa: [...document.querySelectorAll('#mapaFases li')].map((li) => li.className),
    cartas: [...document.querySelectorAll('#cena .carta')].map((c) => c.className),
    menuSelos: document.querySelector('#selosRow')?.innerText.slice(0, 120),
    desfecho: G.desfecho,
  }));

  await page.goto('http://localhost:8123/', { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(700);
  await page.evaluate(() => localStorage.removeItem('qv_conta_v1'));
  await page.reload({ waitUntil: 'networkidle2' });
  await sleep(500);

  // DCF math intact
  const dcf = await page.evaluate(() => {
    const r = dcf(0.25, 0.03), a = dcf(0.18, 0.05), c = dcf(0.35, 0);
    return { base: +r.equity.toFixed(2), agressivo: +a.equity.toFixed(2), conservador: +c.equity.toFixed(2) };
  });
  check('DCF base 5.43', dcf.base === 5.43, dcf);
  check('DCF agressivo 10.42', dcf.agressivo === 10.42, dcf);
  check('DCF conservador ~2.95', Math.abs(dcf.conservador - 2.95) < 0.02, dcf);

  // Login por e-mail
  await page.click('#btnEmail');
  await page.type('#emailInput', 'jogadora@vetta.com');
  await page.click('#btnEmailGo');
  await sleep(400);
  await shot('20-menu');
  let e = await estado();
  check('menu: selos vazios', /Nenhum selo/.test(e.menuSelos || ''), e.menuSelos);

  // Intro -> rodada 1: cena, mapa, XP, humor neutro
  await page.click('#btnPlay');
  await sleep(400);
  await page.click('#btnStartRound');
  await sleep(500);
  await shot('21-round1-cena');
  e = await estado();
  check('cena existe + humor neutro', e.humor === 'neutro', e.humor);
  check('fala R1', /R\$ 4 mi/.test(e.fala || ''), e.fala);
  check('XP 0/600', e.xp === '0 / 600 pts', e.xp);
  check('mapa R1 atual', e.mapa[0] === 'atual' && e.mapa[4] === 'travada', e.mapa);
  check('carta DCF travada no início', e.cartas[0].includes('carta') && !e.cartas[0].includes('ativa'), e.cartas);

  // R1 contrapor: +100, selo ancora, humor pressiona, fase 1 feita
  await page.click('[data-a="contrapor"]');
  await sleep(500);
  await shot('22-round2');
  e = await estado();
  check('R1: 100 pts', e.pontos === 100, e.pontos);
  check('R1: selo ancora', e.selos.includes('ancora'), e.selos);
  check('R1: humor pressiona', e.humor === 'pressiona', e.humor);
  check('R1: fase 1 feita', e.fases.includes(1) && e.mapa[0] === 'feita', e.mapa);

  // R2 DCF base -> defender: +100, selo dcf, humor recua, carta DCF ativa
  await page.click('#dcfGo');
  await sleep(500);
  await shot('23-round3');
  e = await estado();
  check('R2: 200 pts', e.pontos === 200, e.pontos);
  check('R2: selo dcf', e.selos.includes('dcf'), e.selos);
  check('R2: humor recua', e.humor === 'recua', e.humor);
  check('R2: carta DCF ativa', e.cartas[0].includes('ativa'), e.cartas);
  check('R2: carta Múltiplos atual', e.cartas[1].includes('atual'), e.cartas);

  // R3: 3 comps bons -> defender: +100, selo comps
  await page.click('[data-c="nuvem"]');
  await page.click('[data-c="clinica"]');
  await page.click('[data-c="gestao"]');
  await sleep(300);
  await page.click('#multGo');
  await sleep(500);
  await shot('24-round4');
  e = await estado();
  check('R3: 300 pts', e.pontos === 300, e.pontos);
  check('R3: selo comps', e.selos.includes('comps'), e.selos);
  check('R3: carta Múltiplos ativa', e.cartas[1].includes('ativa'), e.cartas);

  // R4 Berkus 300/400/500/200/100 = 1.5 -> defender: +100, selo berkus
  await page.evaluate(() => {
    const vals = { ideia: 300, proto: 400, time: 500, relac: 200, tracao: 100 };
    document.querySelectorAll('#berkusList input').forEach((r) => {
      r.value = vals[r.dataset.b];
      r.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
  await sleep(300);
  await page.click('#berkusGo');
  await sleep(500);
  await shot('25-round5');
  e = await estado();
  check('R4: 400 pts', e.pontos === 400, e.pontos);
  check('R4: selo berkus', e.selos.includes('berkus'), e.selos);
  check('R4: fase 4 feita', e.fases.includes(4), e.fases);

  // R5 fechar -> win: +200 = 600, selos faixa+runway, celebração + confete
  await page.click('[data-f="fechar"]');
  await sleep(600);
  await shot('26-report-win');
  e = await estado();
  const cel = await page.evaluate(() => !document.querySelector('#celebracao').hidden);
  const confete = await page.evaluate(() => document.querySelectorAll('.confete').length);
  check('R5: 600 pts', e.pontos === 600, e.pontos);
  check('R5: win', e.desfecho && e.desfecho.win === true, e.desfecho);
  check('R5: selos faixa+runway', e.selos.includes('faixa') && e.selos.includes('runway'), e.selos);
  check('R5: celebração visível', cel === true);
  check('R5: confete no ar', confete > 0, confete);
  check('R5: pre final 6-7.5', e.desfecho.pre >= 6 && e.desfecho.pre <= 7.5, e.desfecho.pre);
  check('R5: mapa todo feito', e.mapa.every((m) => m === 'feita'), e.mapa);

  // Voltar ao menu: selos aparecem
  await page.click('#btnReportMenu');
  await sleep(400);
  await shot('27-menu-selos');
  e = await estado();
  check('menu: 6 selos', (e.selos || []).length === 6, e.selos);
  check('menu: selos renderizados', /Negociadora da âncora/.test(e.menuSelos || ''), e.menuSelos);

  // Caminho perdedor: aceitar âncora -> fechar, sem selos de vitória, sem celebração
  await page.evaluate(() => localStorage.removeItem('qv_conta_v1'));
  await page.reload({ waitUntil: 'networkidle2' });
  await sleep(400);
  await page.click('#btnEmail');
  await page.type('#emailInput', 'perdedor@vetta.com');
  await page.click('#btnEmailGo');
  await sleep(300);
  await page.click('#btnPlay');
  await sleep(300);
  await page.click('#btnStartRound');
  await sleep(300);
  await page.click('[data-a="aceitar"]');
  await sleep(400);
  e = await estado();
  check('perdedor: humor feliz do investidor', e.humor === 'feliz', e.humor);
  await page.click('[data-f="fechar"]');
  await sleep(500);
  await shot('28-report-lose');
  e = await estado();
  const cel2 = await page.evaluate(() => !document.querySelector('#celebracao').hidden);
  check('perdedor: sem win', e.desfecho && e.desfecho.win === false, e.desfecho);
  check('perdedor: 0 pts', e.pontos === 0, e.pontos);
  check('perdedor: sem celebração', cel2 === false);

  // Glossário e loja continuam funcionando
  await page.click('#btnReportMenu');
  await sleep(300);
  await page.click('#btnGloss');
  await sleep(300);
  const gloss = await page.evaluate(() => document.querySelectorAll('#glossList .gloss-item').length);
  check('glossário: 22 termos', gloss === 22, gloss);
  await page.click('#btnGlossBack');
  await sleep(200);

  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  console.log(fails.length ? `FALHAS: ${fails.length} — ${fails.join(' | ')}` : 'TODOS OS TESTES PASSARAM');
  await browser.close();
  process.exit(fails.length || errors.length ? 1 : 0);
})().catch((e) => { console.error('TEST FAIL:', e.message); process.exit(1); });
