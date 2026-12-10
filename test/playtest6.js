/* Playtest 6: visitante novo (LinkedIn). Joga sem cadastro uma partida inteira e confere:
   - "Jogar agora" leva direto à aula, sem pedir conta;
   - a sequência de eventos de medição e que nenhum valor carrega e-mail ou id de conta;
   - links da Quick com UTM, botão de compartilhar, tags de prévia do link;
   - nada estoura a largura em 320, 390, 768, 1024 e 1440 px; telas escondidas ficam escondidas.
   Uso: PUPPETEER_CORE=<pasta do puppeteer-core> CHROME_PATH=<binário do Chrome> BASE_URL=http://localhost:3000/ node test/playtest6.js */
const puppeteer = require(process.env.PUPPETEER_CORE || 'puppeteer-core');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = process.env.BASE_URL || 'http://localhost:3000/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let falhas = 0;
const check = (nome, ok, info) => { if (!ok) falhas++; console.log(`${ok ? 'PASS' : 'FAIL'} — ${nome}${info !== undefined ? ' :: ' + JSON.stringify(info) : ''}`); };

async function semEstouro(p, rotulo) {
  const r = await p.evaluate(() => ({
    sw: document.documentElement.scrollWidth, iw: innerWidth,
    telas: [...document.querySelectorAll('.screen')].filter((s) => getComputedStyle(s).display !== 'none').map((s) => s.id),
  }));
  check(`${rotulo}: sem rolagem lateral`, r.sw <= r.iw, r);
  check(`${rotulo}: só uma tela visível`, r.telas.length === 1, r.telas);
}

async function partida(b, vp) {
  const p = await b.newPage();
  await p.setViewport(vp);
  const erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/cdn\.jsdelivr|Failed to load resource/.test(m.text())) erros.push(m.text()); });
  await p.setRequestInterception(true);
  p.on('request', (r) => (r.url().includes('cdn.jsdelivr.net') ? r.abort() : r.continue()));
  await p.goto(BASE, { waitUntil: 'networkidle2' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'networkidle2' }); await sleep(300);
  const tag = `${vp.width}px`;
  await semEstouro(p, `${tag} entrada`);
  const dobra = await p.evaluate(() => document.querySelector('#btnJogarAgora').getBoundingClientRect().bottom <= innerHeight);
  check(`${tag} "Jogar agora" visível sem rolar`, dobra);
  await p.click('#btnJogarAgora'); await sleep(600);
  check(`${tag} vai direto para a aula`, await p.evaluate(() => !document.querySelector('#screen-intro').hidden));
  await sleep(1800); await semEstouro(p, `${tag} aula`);
  await p.click('#btnStartRound'); await sleep(500);
  await semEstouro(p, `${tag} rodada 1`);
  if (vp.width < 768) {
    const topo = await p.evaluate(() => document.querySelector('#roundBox').getBoundingClientRect().top);
    check(`${tag} decisão da rodada 1 começa na primeira tela`, topo < vp.height * 0.85, Math.round(topo));
  }
  await p.click('[data-a="contrapor"]'); await sleep(700);
  const vis = await p.evaluate(() => { const r = document.querySelector('#roundBox').getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight * 0.5; });
  check(`${tag} rodada 2 aparece na vista`, vis);
  await p.evaluate(() => document.querySelector('#dcfGo').click()); await sleep(300);
  await p.evaluate(() => { [...document.querySelectorAll('#compList [data-c]')].slice(0, 3).forEach((x) => x.click()); });
  await sleep(200); await p.evaluate(() => document.querySelector('#multGo').click());
  await sleep(300); await p.evaluate(() => document.querySelector('#berkusGo').click());
  await sleep(300); await semEstouro(p, `${tag} rodada 5`);
  await p.evaluate(() => document.querySelector('[data-f="fechar"]').click());
  await sleep(1500);
  await semEstouro(p, `${tag} relatório`);
  check(`${tag} relatório completo aberto e sem cadeado`, await p.evaluate(() => document.querySelector('#reportLocked').hidden && !document.querySelector('#reportFull').hidden));
  if (vp.width >= 1024) {
    await p.evaluate(() => { window.__abriu = []; window.open = (u) => { window.__abriu.push(u); return null; }; });
    await p.click('#btnCompartilhar'); await sleep(300);
    const abriu = await p.evaluate(() => window.__abriu);
    check(`${tag} compartilhar abre o LinkedIn com a URL do jogo`, abriu.length === 1 && abriu[0].startsWith('https://www.linkedin.com/sharing/share-offsite/?url=') && abriu[0].includes(encodeURIComponent('valuation-game-tau.vercel.app')), abriu);
  }
  await p.evaluate(() => document.querySelector('a[data-quick="fim"]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
  const ev = await p.evaluate(() => ({ local: EVENTOS, fila: (window.vaq || []).map((a) => [...a]), conta: JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.includes('conta')) || 'null')) }));
  await p.close();
  return { ev, erros };
}

(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const tamanhos = [
    { width: 320, height: 640, isMobile: true, hasTouch: true },
    { width: 390, height: 844, isMobile: true, hasTouch: true },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
  ];
  let ultima;
  for (const vp of tamanhos) { const r = await partida(b, vp); ultima = r; check(`${vp.width}px sem erros de console`, r.erros.length === 0, r.erros); }

  const nomes = ultima.ev.local.map((e) => e.nome);
  const esperado = ['entrada', 'partida_inicio', 'aula_concluida', 'rodada_1', 'rodada_2', 'rodada_3', 'rodada_4', 'rodada_5', 'partida_fim', 'partida_tempo', 'partida_placar', 'compartilhar', 'clique_quick'];
  check('sequência de eventos da partida', JSON.stringify(nomes) === JSON.stringify(esperado), nomes);
  check('mesma sequência na fila da Vercel (window.vaq)', ultima.ev.fila.length === esperado.length && ultima.ev.fila.every((a) => a[0] === 'event'), ultima.ev.fila.length);
  check('no máximo 2 propriedades por evento', ultima.ev.local.every((e) => Object.keys(e.data).length <= 2));
  const fim = ultima.ev.local.find((e) => e.nome === 'partida_fim');
  check('fim da partida traz desfecho e pré-money', fim && typeof fim.data.desfecho === 'string' && typeof fim.data.pre === 'number', fim);
  const txt = JSON.stringify(ultima.ev.local);
  const id = ultima.ev.conta?.id;
  check('nenhum evento leva e-mail', !/@/.test(txt));
  check('nenhum evento leva o id da conta', !!id && !txt.includes(id));

  // páginas estáticas: tags e links
  const p = await b.newPage();
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  const meta = await p.evaluate(() => ({
    og: document.querySelector('meta[property="og:image"]')?.content,
    links: [...document.querySelectorAll('[data-quick]')].map((a) => a.href),
    script: [...document.scripts].some((s) => s.src.includes('_vercel/insights')),
  }));
  check('prévia do link tem imagem PNG absoluta', /^https:\/\/.+\.png$/.test(meta.og || ''), meta.og);
  check('3 links da Quick, todos com UTM', meta.links.length === 3 && meta.links.every((h) => h.startsWith('https://quicksolutions-ai.com/') && h.includes('utm_source=valuation-game')), meta.links);
  check('script da Vercel não carrega em localhost', !meta.script);
  const og = await p.goto(new URL('assets/og.png', BASE).href);
  check('assets/og.png responde', og.status() === 200, og.status());

  // glossário abre e fecha (o [hidden] global não pode quebrar a folha)
  await p.goto(BASE, { waitUntil: 'networkidle2' });
  await p.evaluate(() => document.querySelector('.gq[data-g="arr"]').click()); await sleep(400);
  const gl = await p.evaluate(() => { const el = document.querySelector('#glossSheet'); return el && !el.hidden && getComputedStyle(el).display !== 'none'; });
  check('glossário abre pelo "?"', gl);
  check('glossário gera evento', await p.evaluate(() => EVENTOS.some((e) => e.nome === 'glossario' && e.data.termo === 'arr')));

  // ?medir=0: partidas do próprio dono não contam
  await p.goto(BASE + '?medir=0', { waitUntil: 'networkidle2' });
  await p.evaluate(() => localStorage.removeItem('qv_conta'));
  await p.evaluate(() => { medir('teste', { x: 1 }); });
  check('?medir=0 desliga a medição', (await p.evaluate(() => EVENTOS.length)) === 0);
  await p.goto(BASE + '?medir=1', { waitUntil: 'networkidle2' });
  await b.close();
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
