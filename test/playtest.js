const puppeteer = require('/home/hatch/workspace/cbh-pdf/node_modules/puppeteer-core');
const fs = require('fs');
const OUT = '/home/hatch/workspace/game-anything-demo/test/shots';
fs.mkdirSync(OUT, { recursive: true });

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
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  await page.goto('http://localhost:8123/', { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(800);
  await shot('01-login');

  // DCF math check in page
  const dcfCheck = await page.evaluate(() => {
    const r = dcf(0.25, 0.03); const a = dcf(0.18, 0.05); const c = dcf(0.35, 0);
    return { base: +r.equity.toFixed(2), agressivo: +a.equity.toFixed(2), conservador: +c.equity.toFixed(2) };
  });
  console.log('DCF equity base/agressivo/conservador:', JSON.stringify(dcfCheck));

  // Email login
  await page.click('#btnEmail');
  await page.type('#emailInput', 'teste@vetta.com');
  await page.click('#btnEmailGo');
  await sleep(500);
  await shot('02-menu');

  // Play -> intro
  await page.click('#btnPlay');
  await sleep(400);
  await shot('03-intro');
  await page.click('#btnStartRound');
  await sleep(400);
  await shot('04-round1');

  // R1: contrapor
  await page.click('[data-a="contrapor"]');
  await sleep(400);
  await shot('05-round2-dcf');
  // R2: keep base, defender
  await page.click('#dcfGo');
  await sleep(400);
  await shot('06-round3-mult');
  // R3: pick 3 adequate comps
  await page.click('[data-c="nuvem"]');
  await page.click('[data-c="clinica"]');
  await page.click('[data-c="gestao"]');
  await sleep(300);
  await shot('07-round3-picked');
  await page.click('#multGo');
  await sleep(400);
  await shot('08-round4-berkus');
  // R4: set sliders 300/400/500/200/100
  await page.evaluate(() => {
    const vals = { ideia: 300, proto: 400, time: 500, relac: 200, tracao: 100 };
    document.querySelectorAll('#berkusList input').forEach((r) => {
      r.value = vals[r.dataset.b];
      r.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
  await sleep(300);
  await shot('09-round4-set');
  await page.click('#berkusGo');
  await sleep(400);
  await shot('10-round5-termsheet');
  // R5: fechar
  await page.click('[data-f="fechar"]');
  await sleep(500);
  await shot('11-report');
  const final = await page.evaluate(() => ({ pre: G.preFinal, desfecho: G.desfecho, reportText: document.querySelector('#reportFree').innerText.slice(0, 300) }));
  console.log('FINAL:', JSON.stringify(final, null, 1));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
})().catch((e) => { console.error('TEST FAIL:', e.message); process.exit(1); });
