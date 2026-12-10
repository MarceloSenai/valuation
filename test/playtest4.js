/* Playtest 4 — tela de fim de partida: hero visual, donut, runway, heatmap, estrelas, mini-visuais. */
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
  const tunel = [];
  page.on('console', (m) => { if (m.type() === 'error') (m.text().includes('ERR_TUNNEL_CONNECTION_FAILED') ? tunel : errors).push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => tunel.push('requestfailed: ' + r.url()));
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const fim = () => page.evaluate(() => {
    const pct = (document.querySelector('#fimMarker')?.style.left || '').match(/([\d.]+)%/);
    const dash = [...document.querySelectorAll('.donut-seg')].map((s) => parseFloat(s.getAttribute('data-dash').split(' ')[0]));
    return {
      titulo: document.querySelector('#reportTitle')?.textContent,
      big: document.querySelector('.fim-big')?.textContent,
      markerPct: pct ? parseFloat(pct[1]) : null,
      veredito: document.querySelector('.fim-veredito')?.textContent,
      donutSegs: dash.length,
      donutSoma: +dash.reduce((a, b) => a + b, 0).toFixed(1),
      donutNum: document.querySelector('.donut-num')?.textContent,
      runwaySvg: !!document.querySelector('#fimRunway svg'),
      runwayAzul: !!document.querySelector('#fimRunway .run-note-blue'),
      heat: document.querySelectorAll('#sensHeat .heat-c').length,
      voce: document.querySelectorAll('#sensHeat .voce').length,
      voceTxt: document.querySelector('#sensHeat .voce')?.textContent,
      estOn: document.querySelectorAll('.estrelas .on').length,
      estOff: document.querySelectorAll('.estrelas .off').length,
      licaoVis: document.querySelectorAll('.licao-vis').length,
      miniBars: document.querySelectorAll('.licao-vis .runbar i').length,
      celebracao: !document.querySelector('#celebracao').hidden,
      desfecho: G.desfecho, cred: G.credibilidade,
    };
  });
  const login = async (email) => {
    await page.evaluate(() => localStorage.removeItem('qv_conta_v1'));
    await page.reload({ waitUntil: 'networkidle2' });
    await sleep(400);
    await page.click('#btnEmail');
    await page.type('#emailInput', email);
    await page.click('#btnEmailGo');
    await sleep(300);
    // Conta nova sem rosto: o jogo oferece vincular (1 foto) — dispensa para ir ao jogo.
    await page.evaluate(() => { [...document.querySelectorAll('#faceFlow button')].find((b) => b.textContent.includes('Agora não'))?.click(); });
    await sleep(300);
    await page.click('#btnPlay');
    await sleep(300);
    await page.click('#btnStartRound');
    await sleep(400);
  };
  const dcfBase = async () => { await page.click('#dcfGo'); await sleep(400); };
  const compsBons = async () => {
    await page.click('[data-c="nuvem"]'); await page.click('[data-c="clinica"]'); await page.click('[data-c="gestao"]');
    await sleep(200); await page.click('#multGo'); await sleep(400);
  };
  const berkus15 = async () => {
    await page.evaluate(() => {
      const vals = { ideia: 300, proto: 400, time: 500, relac: 200, tracao: 100 };
      document.querySelectorAll('#berkusList input').forEach((r) => { r.value = vals[r.dataset.b]; r.dispatchEvent(new Event('input', { bubbles: true })); });
    });
    await sleep(200); await page.click('#berkusGo'); await sleep(400);
  };

  await page.goto('http://localhost:8123/', { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(600);

  // Sanidade: DCF intacto, monetização off, admin intacto
  const san = await page.evaluate(() => ({
    dcf: [+dcf(0.25, 0.03).equity.toFixed(2), +dcf(0.18, 0.05).equity.toFixed(2), +dcf(0.35, 0).equity.toFixed(2)],
    off: MONETIZACAO_OFF, admin: typeof ehAdmin === 'function',
  }));
  check('DCF 5.43/10.42/2.95', san.dcf[0] === 5.43 && san.dcf[1] === 10.42 && Math.abs(san.dcf[2] - 2.95) < 0.02, san.dcf);
  check('monetização desligada', san.off === true);
  check('admin intacto', san.admin === true);

  // ---- Cenário A: vitória, cred 3 (contrapor, DCF base, comps bons, Berkus 1.5, fechar)
  await login('fim-a@vetta.com');
  await page.click('[data-a="contrapor"]'); await sleep(400);
  await dcfBase(); await compsBons(); await berkus15();
  await page.click('[data-f="fechar"]'); await sleep(900);
  await shot('30-fim-vitoria');
  let e = await fim();
  check('A: win, pre 6.93', e.desfecho.win === true && Math.abs(e.desfecho.pre - 6.93) < 0.01, e.desfecho);
  check('A: big = R$ 6,93 mi', e.big === 'R$ 6,93 mi', e.big);
  check('A: marcador ~73%', e.markerPct !== null && Math.abs(e.markerPct - 73.3) < 0.6, e.markerPct);
  check('A: donut 3 fatias somando ~326.7', e.donutSegs === 3 && Math.abs(e.donutSoma - 326.7) < 1.5, { segs: e.donutSegs, soma: e.donutSoma });
  check('A: donut centro 17,8%', e.donutNum === '17,8%', e.donutNum);
  check('A: runway com linha azul', e.runwaySvg && e.runwayAzul);
  check('A: heatmap 9 células', e.heat === 9, e.heat);
  check('A: célula jogada marcada (5,43)', e.voce === 1 && /5,43/.test(e.voceTxt || ''), e.voceTxt);
  check('A: 3 estrelas acesas', e.estOn === 3 && e.estOff === 0, { on: e.estOn, off: e.estOff });
  check('A: 2 lições com mini-visual', e.licaoVis === 2, e.licaoVis);
  check('A: mini-barras DCF+mult (4)', e.miniBars === 4, e.miniBars);
  check('A: celebração visível', e.celebracao === true);
  check('A: veredito faixa justa', /Na faixa justa/.test(e.veredito || ''), e.veredito);

  // ---- Cenário B: vitória, cred 2 (exigir -1, DCF base, comps bons, Berkus 1.5, fechar)
  await login('fim-b@vetta.com');
  await page.click('[data-a="exigir"]'); await sleep(400);
  await dcfBase(); await compsBons(); await berkus15();
  await page.click('[data-f="fechar"]'); await sleep(900);
  await shot('31-fim-cred2');
  e = await fim();
  check('B: win, cred 2, pre ~6.58', e.desfecho.win === true && e.cred === 2 && Math.abs(e.desfecho.pre - 6.58) < 0.02, { ...e.desfecho, cred: e.cred });
  check('B: marcador ~64.6%', e.markerPct !== null && Math.abs(e.markerPct - 64.6) < 0.6, e.markerPct);
  check('B: donut centro 18,6%', e.donutNum === '18,6%', e.donutNum);
  check('B: 2 estrelas acesas, 1 apagada', e.estOn === 2 && e.estOff === 1, { on: e.estOn, off: e.estOff });
  check('B: heatmap com célula jogada', e.heat === 9 && e.voce === 1, { heat: e.heat, voce: e.voce });
  check('B: runway azul presente', e.runwaySvg && e.runwayAzul);

  // ---- Cenário C: âncora aceita -> fecha a 4.0 (sem win, sem DCF jogado)
  await login('fim-c@vetta.com');
  await page.click('[data-a="aceitar"]'); await sleep(400);
  await page.click('[data-f="fechar"]'); await sleep(900);
  await shot('32-fim-ancora');
  e = await fim();
  check('C: sem win, pre 4.0', e.desfecho.win === false && e.desfecho.pre === 4.0, e.desfecho);
  check('C: marcador na âncora (0%)', e.markerPct === 0, e.markerPct);
  check('C: donut 3 fatias, centro 27,3%', e.donutSegs === 3 && e.donutNum === '27,3%', { segs: e.donutSegs, num: e.donutNum });
  check('C: runway com linha azul (rodada fechou)', e.runwaySvg && e.runwayAzul);
  check('C: heatmap sem célula jogada', e.heat === 9 && e.voce === 0, { heat: e.heat, voce: e.voce });
  check('C: sem celebração', e.celebracao === false);
  check('C: 2 lições com mini-visual (âncora + diluição)', e.licaoVis === 2, e.licaoVis);

  // ---- Cenário D: walk (exigir -1, comps ruins -1, pedir com cred 1)
  await login('fim-d@vetta.com');
  await page.click('[data-a="exigir"]'); await sleep(400);
  await dcfBase();
  await page.click('[data-c="eua"]'); await page.click('[data-c="mkt"]'); await page.click('[data-c="nuvem"]');
  await sleep(200); await page.click('#multGo'); await sleep(400);
  await berkus15();
  await page.click('[data-f="pedir"]'); await sleep(900);
  await shot('33-fim-walk');
  e = await fim();
  check('D: walk', e.desfecho.status === 'walk', e.desfecho);
  check('D: título investidor foi embora', /foi embora/.test(e.titulo || ''), e.titulo);
  check('D: big sem acordo', e.big === '—', e.big);
  check('D: donut sem acordo (85/15)', e.donutSegs === 2 && e.donutNum === '—', { segs: e.donutSegs, num: e.donutNum });
  check('D: runway só vermelha', e.runwaySvg && !e.runwayAzul);
  check('D: 1 estrela acesa', e.estOn === 1 && e.estOff === 2, { on: e.estOn, off: e.estOff });
  check('D: sem celebração', e.celebracao === false);

  // Fluxo volta ao menu e glossário intactos
  await page.click('#btnReportMenu'); await sleep(300);
  await page.click('#btnGloss'); await sleep(300);
  const gloss = await page.evaluate(() => document.querySelectorAll('#glossList .gloss-item').length);
  check('glossário: 22 termos', gloss === 22, gloss);

  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  console.log('TUNEL (CDN externo bloqueado no sandbox, pré-existente):', tunel.length ? [...new Set(tunel)].join('\n') : 'none');
  console.log(fails.length ? `FALHAS: ${fails.length} — ${fails.join(' | ')}` : 'TODOS OS TESTES PASSARAM');
  await browser.close();
  process.exit(fails.length || errors.length ? 1 : 0);
})().catch((e) => { console.error('TEST FAIL:', e.message); process.exit(1); });
