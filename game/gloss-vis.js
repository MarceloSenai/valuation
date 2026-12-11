/* Gráficos animados do glossário. visGloss(chave, el) desenha um SVG leve dentro de el
   e devolve true; devolve false se o termo não tem gráfico. Sem biblioteca: as peças
   nascem no estado inicial e a classe "on" (dois frames depois) dispara as transições
   CSS de styles.css (.gv-*). Com prefers-reduced-motion, tudo aparece já no fim.
   Números intermediários sem fonte no jogo aparecem só como altura, nunca como valor. */
(function () {
  const C = {
    azul: "var(--blue)", claro: "var(--blue-light)", bom: "var(--good)", ruim: "var(--bad)",
    alerta: "var(--warn)", cinza: "var(--slate)", tinta: "var(--ink)", fraco: "var(--ink-dim)", linha: "var(--line)",
  };
  const W = 320;
  const n = (v) => String(Math.round(v * 10) / 10).replace(".", ",");
  const svg = (h, corpo, rotulo) => `<svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${rotulo}">${corpo}</svg>`;
  const ret = (x, y, w, h, cor, cls = "", d = 0, extra = "") =>
    `<rect x="${x}" y="${y}" width="${Math.max(w, 0)}" height="${Math.max(h, 0)}" rx="3" class="${cls}" style="fill:${cor};--d:${d}s;${extra}"/>`;
  const fantasma = (x, y, w, h, d = 0) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" class="gv-f gv-fantasma" style="--d:${d}s"/>`;
  const txt = (x, y, s, o = {}) =>
    `<text x="${x}" y="${y}" text-anchor="${o.a || "middle"}" class="${o.cls ?? "gv-f"}" style="fill:${o.cor || C.fraco};font-size:${o.t || 11}px;font-weight:${o.b ? 700 : 400};--d:${o.d || 0}s">${s}</text>`;

  /* Barras verticais (aceita negativos). itens: {v, rot, cor, val?}. */
  function barras(itens, o = {}) {
    const max = Math.max(o.max ?? 0, ...itens.map((i) => i.v)), min = Math.min(0, ...itens.map((i) => i.v));
    const topo = 22, alt = 100, zero = topo + (alt * max) / (max - min), esc = alt / (max - min);
    const larg = 260 / itens.length, bw = Math.min(40, larg * 0.6);
    let s = "";
    if (o.teto != null) {
      const y = zero - o.teto * esc;
      s += `<line x1="24" x2="300" y1="${y}" y2="${y}" class="gv-f gv-tracejada" style="--d:.2s"/>`;
      s += txt(300, y - 5, o.tetoRot, { a: "end", d: 0.2, cor: C.alerta, t: 10 });
    }
    s += `<line x1="24" x2="300" y1="${zero}" y2="${zero}" style="stroke:${C.linha}"/>`;
    itens.forEach((i, k) => {
      const x = 30 + k * larg + (larg - bw) / 2, h = Math.abs(i.v) * esc, d = 0.15 + k * 0.18;
      s += i.v >= 0 ? ret(x, zero - h, bw, h, i.cor || C.azul, "gv-g", d) : ret(x, zero, bw, h, i.cor || C.ruim, "gv-gd", d);
      s += txt(x + bw / 2, 142, i.rot, { d });
      if (i.val) s += txt(x + bw / 2, i.v >= 0 ? zero - h - 5 : zero - 5, i.val, { d: d + 0.5, cor: i.v >= 0 ? C.tinta : C.ruim, b: true });
    });
    return svg(150, s, o.rotulo || "");
  }

  /* Barra horizontal empilhada. partes: {v, cor, nome, val}. */
  function pilha(partes, total, rotulo) {
    const soma = partes.reduce((a, p) => a + p.v, 0), esc = 270 / soma;
    let s = "", x = 25;
    partes.forEach((p, k) => {
      const w = p.v * esc, d = 0.15 + k * 0.7, meio = x + w / 2;
      s += ret(x, 34, w, 34, p.cor, "gv-w", d);
      s += txt(meio, 88, p.nome, { d: d + 0.3 });
      s += txt(meio, 102, p.val, { d: d + 0.3, cor: C.tinta, b: true });
      x += w;
    });
    s += txt(25, 22, total, { a: "start", d: 0.2 + partes.length * 0.7, cor: C.tinta, b: true, t: 12 });
    return svg(112, s, rotulo);
  }

  /* Linhas horizontais, uma por item, na mesma régua. itens: {v, cor, nome, val}. */
  function linhas(itens, o) {
    const esc = 270 / o.max;
    let s = "";
    itens.forEach((i, k) => {
      const y = 26 + k * 46, d = 0.15 + k * 0.6;
      s += txt(25, y - 6, i.nome, { a: "start", d });
      s += `<rect x="25" y="${y}" width="270" height="20" rx="3" style="fill:${C.linha};opacity:.35"/>`;
      s += ret(25, y, i.v * esc, 20, i.cor, "gv-w", d);
      s += txt(25 + i.v * esc - 6, y + 14, i.val, { a: "end", d: d + 0.6, cor: "#fff", b: true });
    });
    const yFim = 26 + itens.length * 46 - 22;
    if (o.marca != null) {
      const x = 25 + o.marca * esc;
      s += `<line x1="${x}" x2="${x}" y1="14" y2="${yFim}" class="gv-f gv-tracejada" style="--d:${0.3 + itens.length * 0.6}s"/>`;
      s += txt(x, yFim + 14, o.marcaRot, { d: 0.3 + itens.length * 0.6, cor: C.alerta, t: 10 });
    }
    if (o.entre) s += txt(160, 26 + 46 - 16, o.entre, { d: 0.5, cor: C.alerta, b: true, t: 12, a: "end" });
    return svg(yFim + 22, s, o.rotulo || "");
  }

  /* Pizzas lado a lado. pizzas: {titulo, fatias:[{p, cor, nome}]}. */
  function pizzas(lista, rotulo) {
    let s = "";
    const cx0 = lista.length === 1 ? [160] : [82, 238];
    lista.forEach((pz, k) => {
      const cx = cx0[k], cy = 72, d0 = 0.15 + k * 0.9;
      s += txt(cx, 14, pz.titulo, { d: d0, cor: C.tinta, b: true });
      let ini = 0;
      pz.fatias.forEach((f, j) => {
        const d = d0 + j * 0.25;
        s += `<circle cx="${cx}" cy="${cy}" r="34" pathLength="100" transform="rotate(-90 ${cx} ${cy})" class="gv-p" style="stroke:${f.cor};--p:${f.p};stroke-dashoffset:${-ini};--d:${d}s"/>`;
        s += `<rect x="${cx - 52}" y="${126 + j * 14}" width="8" height="8" rx="2" class="gv-f" style="fill:${f.cor};--d:${d}s"/>`;
        s += txt(cx - 40, 134 + j * 14, `${f.nome} ${n(f.p)}%`, { a: "start", d, t: 10 });
        ini += f.p;
      });
    });
    const maxF = Math.max(...lista.map((p) => p.fatias.length));
    return svg(130 + maxF * 14, s, rotulo);
  }

  /* Régua de 0 a 10 mi com marcas. */
  function regua(extra, rotulo) {
    const x = (v) => 20 + v * 28;
    let s = `<line x1="20" x2="300" y1="96" y2="96" style="stroke:${C.linha};stroke-width:2"/>`;
    for (let v = 0; v <= 10; v += 2) s += `<line x1="${x(v)}" x2="${x(v)}" y1="92" y2="100" style="stroke:${C.linha}"/>` + txt(x(v), 114, `${v}`, { cls: "", t: 10 });
    s += txt(300, 128, "R$ milhões", { a: "end", cls: "", t: 10 });
    return svg(134, s + extra(x), rotulo);
  }

  /* Linha do tempo das rodadas, com uma etapa em destaque. */
  function trilha(destaque, rotulo) {
    const et = ["Ideia", "Anjo", "Seed", "Série A"];
    let s = `<line x1="40" x2="280" y1="56" y2="56" class="gv-l" pathLength="100" style="stroke:${C.linha};stroke-width:3"/>`;
    et.forEach((e, k) => {
      const x = 40 + k * 80, d = 0.2 + k * 0.3, eh = k === destaque;
      s += `<circle cx="${x}" cy="56" r="${eh ? 11 : 7}" class="gv-f" style="fill:${eh ? C.alerta : C.claro};--d:${d}s"/>`;
      s += txt(x, 88, e, { d, cor: eh ? C.tinta : C.fraco, b: eh, t: eh ? 13 : 11 });
    });
    s += txt(40, 24, "começo", { a: "start", cls: "", t: 10 }) + txt(280, 24, "empresa maior", { a: "end", cls: "", t: 10 });
    return svg(100, s, rotulo);
  }

  /* Barras que encolhem ao ser trazidas para hoje (DCF / WACC). */
  function encolher(itens, rotulo) {
    const larg = 260 / itens.length, bw = Math.min(46, larg * 0.6), base = 118;
    let s = `<line x1="24" x2="300" y1="${base}" y2="${base}" style="stroke:${C.linha}"/>`;
    itens.forEach((i, k) => {
      const x = 30 + k * larg + (larg - bw) / 2, h = i.h, d = 0.9 + k * 0.25;
      s += fantasma(x, base - h, bw, h, 0.1);
      s += ret(x, base - h, bw, h, i.cor || C.azul, "gv-s", d, `--k:${i.k}`);
      s += txt(x + bw / 2, 134, i.rot, { cls: "" });
      s += txt(x + bw / 2, 148, i.sub, { d: d + 0.4, cor: C.alerta, b: true });
      if (i.val) s += txt(x + bw / 2, base - h * i.k - 5, i.val, { d: d + 0.6, cor: C.tinta, b: true });
    });
    return svg(156, s, rotulo);
  }

  const V = {
    valuation: () => [regua((x) =>
      `<rect x="${x(6)}" y="48" width="${x(7.5) - x(6)}" height="40" rx="4" class="gv-f" style="fill:${C.bom};opacity:.85;--d:.9s"/>` +
      txt(x(6.75), 40, "faixa justa", { d: 0.9, cor: C.bom, b: true }) +
      `<line x1="${x(4)}" x2="${x(4)}" y1="48" y2="96" class="gv-f" style="stroke:${C.alerta};stroke-width:3;--d:.2s"/>` +
      txt(x(4), 40, "investidor", { d: 0.2, cor: C.alerta, b: true }), "Régua de valor"),
      "O investidor começa em R$ 4 mi. Com método, você mostra que a Vetta fica entre R$ 6 e 7,5 mi."],
    premoney: () => [pilha([{ v: 7, cor: C.azul, nome: "Pré-money", val: "R$ 7 mi" }, { v: 1.5, cor: C.bom, nome: "Dinheiro novo", val: "+ R$ 1,5 mi" }], "Post-money: R$ 8,5 mi", "Pré-money mais o dinheiro novo"),
      "A parte azul existia antes da rodada: esse é o pré-money."],
    postmoney: () => [pilha([{ v: 7, cor: C.azul, nome: "Pré-money", val: "R$ 7 mi" }, { v: 1.5, cor: C.bom, nome: "Dinheiro novo", val: "+ R$ 1,5 mi" }], "Post-money: R$ 8,5 mi", "Pré-money mais o dinheiro novo"),
      "A barra inteira, azul e verde juntos, é o post-money."],
    arr: () => {
      let s = "";
      for (let m = 0; m < 12; m++) s += ret(25 + m * 22.5, 22, 19, 26, C.claro, "gv-f", 0.1 + m * 0.09) + txt(25 + m * 22.5 + 9.5, 62, `${m + 1}`, { d: 0.1 + m * 0.09, t: 9 });
      s += txt(25, 14, "R$ 100 mil por mês", { a: "start", cls: "", t: 10 });
      s += ret(25, 76, 268, 26, C.azul, "gv-w", 1.3) + txt(159, 94, "R$ 1,2 mi por ano", { d: 1.9, cor: "#fff", b: true });
      return [svg(110, s, "Doze meses viram um ano"), "Doze meses de R$ 100 mil formam o ARR de R$ 1,2 mi."];
    },
    mrr: () => {
      const meses = ["jan", "fev", "mar", "abr", "mai", "jun"];
      let s = barras(meses.map((m) => ({ v: 100, rot: m, cor: C.claro })), { max: 130, rotulo: "Mensalidades iguais todo mês" });
      return [s, "Todo mês entra o mesmo valor das assinaturas: R$ 100 mil. Uma venda avulsa não entra na conta."];
    },
    dcf: () => [encolher([
      { h: 40, k: 0.8, rot: "Ano 1", sub: "× 0,80" }, { h: 55, k: 0.64, rot: "Ano 2", sub: "× 0,64" },
      { h: 70, k: 0.51, rot: "Ano 3", sub: "× 0,51" }, { h: 82, k: 0.41, rot: "Ano 4", sub: "× 0,41" },
      { h: 94, k: 0.33, rot: "Ano 5", sub: "× 0,33" }], "Dinheiro futuro encolhendo ao ser trazido para hoje"),
      "A barra pontilhada é o dinheiro de cada ano no futuro. A parte azul é quanto ele vale hoje, com desconto de 25% ao ano. Somando as partes azuis, chega-se ao valor da empresa."],
    wacc: () => [encolher([
      { h: 96, k: 0.437, rot: "18% ao ano", sub: "pouco risco", val: "R$ 44", cor: C.bom },
      { h: 96, k: 0.328, rot: "25% ao ano", sub: "médio", val: "R$ 33", cor: C.claro },
      { h: 96, k: 0.223, rot: "35% ao ano", sub: "muito risco", val: "R$ 22", cor: C.ruim }], "R$ 100 daqui a 5 anos, trazidos para hoje"),
      "Os mesmos R$ 100 prometidos para daqui a 5 anos. Quanto maior a taxa, menos eles valem hoje."],
    g: () => {
      const px = (t) => 30 + t * 9, py = (v) => 120 - ((v - 1) / 3.32) * 96;
      const cam = (r) => Array.from({ length: 31 }, (_, t) => `${t ? "L" : "M"}${px(t).toFixed(1)},${py(Math.pow(1 + r, t)).toFixed(1)}`).join(" ");
      let s = `<line x1="30" x2="300" y1="120" y2="120" style="stroke:${C.linha}"/>`;
      s += `<path d="${cam(0.03)}" pathLength="100" class="gv-l" style="stroke:${C.claro};stroke-width:3;fill:none;--d:.1s"/>`;
      s += `<path d="${cam(0.05)}" pathLength="100" class="gv-l" style="stroke:${C.bom};stroke-width:3;fill:none;--d:.4s"/>`;
      s += txt(300, py(2.43) + 33, "3% ao ano: 2,4×", { a: "end", d: 1.5, cor: C.claro, b: true });
      s += txt(232, py(4.32) + 4, "5% ao ano: 4,3×", { a: "end", d: 1.8, cor: C.bom, b: true });
      s += txt(30, 136, "hoje", { a: "start", cls: "", t: 10 }) + txt(300, 136, "30 anos", { a: "end", cls: "", t: 10 });
      return [svg(142, s, "Crescimento composto de 3% e 5%"), "Em 30 anos, 2 pontos a mais por ano quase dobram o tamanho final."];
    },
    fcf: () => [barras([
      { v: -0.29, rot: "Ano 1", val: "−290 mil" }, { v: 0.3, rot: "Ano 2" }, { v: 0.9, rot: "Ano 3" },
      { v: 1.6, rot: "Ano 4" }, { v: 2.28, rot: "Ano 5", val: "2,28 mi", cor: C.bom }], { rotulo: "Dinheiro que sobra por ano" }),
      "Abaixo da linha, faltou dinheiro. Acima, sobrou. A Vetta cruza a linha depois do primeiro ano."],
    ebitda: () => [barras([
      { v: -10, rot: "Ano 1", val: "−10%" }, { v: 3, rot: "Ano 2" }, { v: 12, rot: "Ano 3" },
      { v: 20, rot: "Ano 4" }, { v: 28, rot: "Ano 5", val: "28%", cor: C.bom }], { rotulo: "Lucro da operação por ano" }),
      "Abaixo da linha, a operação dá prejuízo. No ano 5, sobram 28 de cada 100 reais de receita."],
    multiplo: () => [linhas([
      { v: 1.2, cor: C.claro, nome: "Receita do ano", val: "1,2" },
      { v: 6.6, cor: C.azul, nome: "Valor da empresa", val: "R$ 6,6 mi" }], { max: 7, entre: "× 5,5", rotulo: "Receita vezes o múltiplo" }),
      "A barra de baixo é a de cima repetida 5,5 vezes, como nas empresas parecidas."],
    berkus: () => [barras([
      { v: 400, rot: "Ideia" }, { v: 300, rot: "Protótipo" }, { v: 500, rot: "Time", cor: C.bom },
      { v: 250, rot: "Parcerias" }, { v: 350, rot: "Clientes" }], { max: 560, teto: 500, tetoRot: "teto: R$ 500 mil cada", rotulo: "Cinco quesitos com teto" }),
      "Cada quesito ganha uma nota em reais, mas nenhum passa da linha. As notas aqui são um exemplo."],
    captable: () => [pizzas([
      { titulo: "Hoje", fatias: [{ p: 85, cor: C.azul, nome: "Fundadoras" }, { p: 15, cor: C.claro, nome: "Anjo" }] },
      { titulo: "Depois da rodada", fatias: [{ p: 70, cor: C.azul, nome: "Fundadoras" }, { p: 12.4, cor: C.claro, nome: "Anjo" }, { p: 17.6, cor: C.alerta, nome: "Investidor" }] }],
    "Sócios antes e depois da rodada"), "As fatias antigas encolhem, mas a pizza inteira passou a valer mais."],
    diluicao: () => [pizzas([
      { titulo: "A R$ 4 mi", fatias: [{ p: 72.7, cor: C.azul, nome: "Sócios" }, { p: 27.3, cor: C.alerta, nome: "Investidor" }] },
      { titulo: "A R$ 7 mi", fatias: [{ p: 82.4, cor: C.azul, nome: "Sócios" }, { p: 17.6, cor: C.alerta, nome: "Investidor" }] }],
    "Fatia entregue em dois preços"), "O mesmo R$ 1,5 mi compra uma fatia bem maior quando a empresa é avaliada mais barato."],
    burn: () => {
      let s = `<rect x="110" y="18" width="100" height="110" rx="6" style="fill:none;stroke:${C.linha};stroke-width:2"/>`;
      s += ret(113, 21, 94, 104, C.claro, "gv-s gv-lento", 0.4, "--k:.5");
      s += txt(160, 12, "caixa", { cls: "", t: 10 });
      s += txt(100, 50, "entra", { a: "end", d: 0.2, cor: C.bom, b: true }) + txt(100, 64, "menos", { a: "end", d: 0.2, t: 10 });
      s += txt(220, 108, "sai", { a: "start", d: 0.2, cor: C.ruim, b: true }) + txt(220, 122, "mais", { a: "start", d: 0.2, t: 10 });
      s += txt(160, 146, "−R$ 90 mil por mês", { d: 1.4, cor: C.ruim, b: true, t: 12 });
      return [svg(152, s, "Caixa d'água descendo"), "A cada mês sai mais do que entra: em 3 meses, o caixa cai pela metade."];
    },
    runway: () => [linhas([
      { v: 6, cor: C.ruim, nome: "Hoje", val: "6 meses" },
      { v: 23, cor: C.bom, nome: "Com o dinheiro da rodada", val: "~23 meses" }], { max: 24, marca: 18, marcaRot: "investidor quer pelo menos 18", rotulo: "Meses até o caixa acabar" }),
      "Quanto mais longa a pista, mais tempo para a empresa decolar antes de o dinheiro acabar."],
    margem: () => [pilha([{ v: 25, cor: C.ruim, nome: "Custo de entregar", val: "R$ 25" }, { v: 75, cor: C.bom, nome: "Sobra", val: "R$ 75" }], "De cada R$ 100 de assinatura", "Custo e sobra de cada venda"),
      "A parte verde é a margem bruta: 75%."],
    seed: () => [trilha(2, "Etapas de investimento"), "A seed vem depois do anjo, quando o produto já mostrou que funciona."],
    anjo: () => [trilha(1, "Etapas de investimento"), "O anjo entra cedo, logo depois da ideia, antes dos fundos."],
    ancoragem: () => [regua((x) =>
      `<line x1="${x(4)}" x2="${x(4)}" y1="40" y2="96" class="gv-f" style="stroke:${C.alerta};stroke-width:3;--d:.2s"/>` +
      txt(x(4), 32, "primeiro número", { d: 0.2, cor: C.alerta, b: true }) +
      `<g class="gv-m" style="--dx:-56px;--d:.9s"><circle cx="${x(7)}" cy="72" r="9" style="fill:${C.claro}"/>${txt(x(7), 58, "acordo", { cls: "", cor: C.tinta, b: true })}</g>`, "Âncora puxando o acordo"),
      "Sem argumento, o acordo escorrega para perto do primeiro número dito."],
    termsheet: () => {
      const l = ["Investimento: R$ 1,5 mi", "Pré-money: R$ 7 mi", "Fatia do investidor: 17,6%", "Assinatura: ____________"];
      let s = `<rect x="70" y="8" width="180" height="124" rx="8" style="fill:var(--navy);stroke:${C.linha}"/>`;
      s += txt(160, 30, "Term sheet", { cls: "", cor: C.tinta, b: true, t: 12 });
      l.forEach((t, k) => { s += txt(84, 56 + k * 20, t, { a: "start", d: 0.3 + k * 0.4, cor: k === 3 ? C.alerta : C.fraco }); });
      return [svg(140, s, "Resumo do acordo"), "Uma página com o combinado. O contrato completo vem depois."];
    },
    equity: () => [pilha([{ v: 4.89, cor: C.azul, nome: "Negócio", val: "R$ 4,89 mi" }, { v: 0.54, cor: C.bom, nome: "Caixa", val: "+ 0,54" }], "Equity: R$ 5,43 mi (dívida: zero)", "Negócio mais caixa menos dívida"),
      "O que é dos sócios: o negócio, mais o dinheiro guardado, menos o que se deve."],
  };

  window.visGloss = function (chave, el) {
    const f = V[chave];
    if (!f || !el) return false;
    const [grafico, legenda] = f();
    el.innerHTML = `<div class="gv">${grafico}</div><p class="gv-cap">${legenda}</p>`;
    const gv = el.firstChild;
    requestAnimationFrame(() => requestAnimationFrame(() => gv.classList.add("on")));
    return true;
  };
})();
