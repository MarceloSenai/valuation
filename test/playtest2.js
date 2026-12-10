const puppeteer = require('/home/hatch/workspace/cbh-pdf/node_modules/puppeteer-core');
const fs = require('fs');
const OUT = '/home/hatch/workspace/game-anything-demo/test/shots';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/home/hatch/workspace/cbh-pdf/chrome/linux-160.0.8195.19/chrome-linux64/chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  await page.goto('http://localhost:8123/', { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(500);
  // Face login fallback (CDN blocked in this Chrome): should degrade gracefully
  await page.click('#btnFace');
  await page.waitForSelector('.rosto-como', { timeout: 10000 });
  await page.evaluate(() => { [...document.querySelectorAll('#faceFlow .btn.primary')].find((b) => /Entrar com o rosto/.test(b.textContent))?.click(); });
  await page.waitForSelector('.rosto-consent', { timeout: 10000 });
  await page.click('#rosto-ok');
  await page.evaluate(() => document.querySelector('.rosto-consent .btn[type=submit]').click());
  await sleep(3000);
  const faceStatus = await page.evaluate(() => document.querySelector('#faceFlow').innerText.replace(/\s+/g, ' '));
  console.log('FACE STATUS:', faceStatus.slice(0, 200));
  await shot('12-face-fallback');
  await page.evaluate(() => { [...document.querySelectorAll('#faceFlow .linklike')].find((b) => b.textContent === 'Fechar')?.click(); });

  // Email login as second account to test losing path (accept anchor)
  await page.evaluate(() => localStorage.removeItem('qv_conta_v1'));
  await page.reload({ waitUntil: 'networkidle2' });
  await sleep(400);
  await page.click('#btnEmail');
  await page.type('#emailInput', 'perdedor@vetta.com');
  await page.click('#btnEmailGo');
  await sleep(400);
  await page.click('#btnPlay');
  await sleep(300);
  await page.click('#btnStartRound');
  await sleep(300);
  await page.click('[data-a="aceitar"]');
  await sleep(400);
  await shot('13-round5-anchor');
  await page.click('[data-f="fechar"]');
  await sleep(400);
  const lose = await page.evaluate(() => ({ pre: G.preFinal, desfecho: G.desfecho, titulo: document.querySelector('#reportTitle').textContent }));
  console.log('LOSE PATH:', JSON.stringify(lose));
  await shot('14-report-anchor');

  // Store + ledger
  await page.click('#btnReportMenu');
  await sleep(300);
  await page.click('#btnStore');
  await sleep(300);
  await shot('15-store');
  await page.click('[data-buy="pacote5"]');
  await sleep(300);
  const ledger = await page.evaluate(() => document.querySelector('#ledgerList').innerText);
  console.log('LEDGER:', ledger.split('\n').slice(0, 3).join(' | '));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
})().catch((e) => { console.error('TEST FAIL:', e.message); process.exit(1); });
