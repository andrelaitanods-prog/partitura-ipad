/* Le palavras (andamentos e expressoes conhecidas), "nota = numero" e formulas de compasso escritas a mao.
   Rede treinada com letras reais (UJI Pen Characters v2, UCI). As palavras sao comparadas com um vocabulario. */
const Texto = (() => {
  const R = typeof Rede !== "undefined" ? Rede : require("./rede.js"), CH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", IX = new Map([...CH].map((c, i) => [c, i]));
  const ANDAM = "Grave Largo Larghetto Lento Adagio Adagietto Andante Andantino Moderato Allegretto Allegro Vivace Vivo Presto Prestissimo Maestoso Allegrissimo Tempo Tranquillo Agitato Swing Marcha Valsa".split(" "), LIGA = "ma non troppo molto poco assai con moto brio fuoco spirito giusto di primo e piu meno mosso quasi a rubato".split(" ");
  const EXPR = "rit rall accel cresc dim dolce cantabile legato espressivo espress marcato leggiero tutti solo soli arco pizz div unis sempre sul ponticello tasto con sordina senza sord staccato tenuto simile morendo calando ritenuto ritardando rallentando accelerando crescendo diminuendo subito sub tempo a poco molto piu meno mosso rubato tranquillo agitato non troppo e".split(" "), PONTO = new Set("rit rall accel cresc dim espress pizz div unis sord sub".split(" "));
  const PARECE = { 0: "0oO", 1: "1lI", 2: "2zZ", 3: "3", 4: "4", 5: "5sS", 6: "6b", 7: "7", 8: "8", 9: "9gq" }; let W = null; const carregar = p => { W = R.montar(p); };
  const norma = ts => { const b = R.caixa(ts), e = Math.max(b.w, b.h, 1e-6) / 2; return ts.map(t => t.map(p => ({ x: (p.x - b.cx) / e, y: (p.y - b.cy) / e }))); }, prob = ts => R.votar(W, R.medidas(norma(ts))).p;
  const pLetra = (p, c) => { const a = IX.get(c), b = IX.get(c.toUpperCase()); return p[a] + (b !== undefined && b !== a ? p[b] : 0); }, pNum = (p, d) => { let s = 0; for (const c of PARECE[d]) s += p[IX.get(c)]; return s; };
  /** Corta tracos largos (letras emendadas) nos pontos baixos e altos do caminho para a direita. */
  function pedacos(ts, alt) {
    const r = []; for (const t of ts) { const b = R.caixa([t]); if (b.w < alt * .38 || t.length < 8) { r.push({ g: t, x: b.cx, ini: true }); continue; }
      const c = []; for (let i = 3; i < t.length - 3; i++) { const a = t[i - 2].y - t[i].y, d = t[i + 2].y - t[i].y; if (((a <= 0 && d < 0) || (a >= 0 && d > 0)) && t[i + 2].x >= t[i - 2].x - .02 * alt && (!c.length || i - c.at(-1) > 2)) c.push(i); }
      let k = 0; for (const i of [...c, t.length - 1]) { const g = t.slice(k, i + 1); if (g.length > 1) r.push({ g, x: R.caixa([g]).cx, ini: k === 0 }); k = i; } }
    return r.sort((a, b) => a.x - b.x); }
  const junta = l => { const r = []; for (const p of l) { const u = r.at(-1); if (u && !p.ini && Math.hypot(u.at(-1).x - p.g[0].x, u.at(-1).y - p.g[0].y) < 1e-6) r[r.length - 1] = [...u, ...p.g.slice(1)]; else r.push(p.g); } return r; };
  /** Melhor divisao dos pedacos nas letras da palavra: nota de 0 a 1 (media geometrica por letra). */
  function casar(L, memo, n, palavra, pr) {
    let est = new Map([[0, 0]]); for (const c of palavra) { const nx = new Map(); for (const [i, s] of est) for (let j = i + 1; j <= Math.min(n, i + 6); j++) { const k = i * 64 + j; if (!memo.has(k)) memo.set(k, prob(junta(L.slice(i, j)))); const v = s + Math.log(pr(memo.get(k), c) + .012); if (!(nx.get(j) >= v)) nx.set(j, v); } est = nx; }
    return est.has(n) ? Math.exp(est.get(n) / palavra.length) : 0; }
  function palavra(ts, vocab) { const b = R.caixa(ts), memos = [ts.map(t => ({ g: t, x: R.caixa([t]).cx, ini: true })).sort((a, b) => a.x - b.x), pedacos(ts, b.h * .6)].map(L => ({ L, m: new Map() })); let r = { t: "", nota: 0, dif: 0 };
    for (const w of vocab) { const l = w.toLowerCase(); let v = 0; for (const { L, m } of memos) if (L.length < 45 && l.length <= L.length) v = Math.max(v, casar(L, m, L.length, l, pLetra)); if (l.length < 3) v *= .8; if (v > r.nota) r = { t: w, nota: v, dif: v - r.nota }; else r.dif = Math.min(r.dif, r.nota - v); } return r; }
  function numero(ts, lista) { const L = ts.map(t => ({ g: t, x: R.caixa([t]).cx, ini: true })).sort((a, b) => a.x - b.x), m = new Map(); let r = { n: 0, nota: 0 }; if (!L.length || L.length > 9) return r; for (const n of lista) { const s = String(n); if (s.length > L.length) continue; const v = casar(L, m, L.length, s, pNum); if (v > r.nota) r = { n, nota: v }; } return r; }
  const BPM = Array.from({ length: 261 }, (_, i) => i + 20), CIMA = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 1], BAIXO = [4, 8, 2, 16];
  /** Formula no comeco do compasso: um numero em cima do outro, dentro da pauta. limite = x da primeira nota ja escrita. */
  function formula(ts, limite = 99) {
    if (!W) return null; const l = ts.map(t => ({ t, b: R.caixa([t]) })).filter(x => x.b.y0 > -1.3 && x.b.y1 < 5.4 && x.b.w < 4 && x.b.h < 4.2).sort((a, b) => a.b.x0 - b.b.x0); if (l.length < 2) return null;
    const g = [l[0]]; let x1 = l[0].b.x1; for (const x of l.slice(1)) { if (x.b.x0 > x1 + .45 || g.length > 7) break; g.push(x); x1 = Math.max(x1, x.b.x1); } const b = R.caixa(g.map(x => x.t)); if (b.w > 3.8 || b.h < 1.9 || b.x1 > limite || g.length < 2) return null;
    let melhor = null; for (const corte of [1.6, 2, 2.4]) { const c = g.filter(x => x.b.cy < corte), d = g.filter(x => x.b.cy >= corte); if (!c.length || !d.length) continue; const C = R.caixa(c.map(x => x.t)), D = R.caixa(d.map(x => x.t)); if (C.h < .65 || D.h < .65 || C.y1 > D.cy || D.y0 < C.cy || Math.abs(C.cx - D.cx) > 1.1) continue;
      const u = numero(c.map(x => x.t), CIMA), v = numero(d.map(x => x.t), BAIXO), nota = Math.sqrt(u.nota * v.nota); if (Math.min(u.nota, v.nota) > .45 && nota > .6 && (!melhor || nota > melhor.nota)) melhor = { b: u.n, t: v.n, nota, ts: g.map(x => x.t) }; }
    return melhor; }
  /** Texto fora da pauta. Devolve [{ts, x, acima, texto, bpm, unidade, ponto, andamento}] do que foi reconhecido com seguranca; incerto = parece texto mas nao foi lido. */
  function linhas(ts) {
    if (!W) return []; const r = [], fora = b => b.cy < -.7 && b.y1 < 1.2 && b.h < 6 ? -1 : b.cy > 5 && b.y0 > 3.4 && b.h < 6 ? 1 : 0, l = ts.map(t => ({ t, b: R.caixa([t]) }));
    for (const z of [-1, 1]) { const f = l.filter(x => fora(x.b) === z).sort((a, b) => a.b.x0 - b.b.x0); if (f.length < 2) continue; const uso = new Set(), G = R.caixa(f.map(x => x.t));
      // sinal de igual: dois tracinhos deitados, um sobre o outro
      const deit = f.filter(x => x.b.w > .25 && x.b.w < 2.6 && x.b.h < x.b.w * .55); let ig = null; for (const a of deit) for (const c of deit) if (a.b.cy < c.b.cy && c.b.cy - a.b.cy < 1.6 && Math.abs(a.b.cx - c.b.cx) < .6 * Math.max(a.b.w, c.b.w) && !ig) { const d = f.filter(x => x.b.cx > Math.max(a.b.x1, c.b.x1) && x.b.x0 < Math.max(a.b.x1, c.b.x1) + 9), n = numero(d.map(x => x.t), BPM); if (n.nota > .4) ig = { x0: Math.min(a.b.x0, c.b.x0), n: n.n, ts: [a, c, ...d] }; }
      const o = { acima: z < 0, x: G.x0, y1: G.y1, ts: [], texto: "" }; let antes = f;
      if (ig) { ig.ts.forEach(x => uso.add(x)); antes = f.filter(x => !uso.has(x) && x.b.x1 < ig.x0 + .3); const nt = []; let x0 = ig.x0; for (const x of [...antes].reverse()) { if (x0 - x.b.x1 > (nt.length ? .55 : 2.2) || ig.x0 - x.b.x0 > 4.2) break; nt.push(x); x0 = Math.min(x0, x.b.x0); }
        o.bpm = ig.n; o.unidade = "quarter"; if (nt.length) { const N = R.caixa(nt.map(x => x.t)), pt = nt.length > 1 && nt.find(x => x.b.w < .5 && x.b.h < .5 && x.b.cx > N.cx + .1 && N.h > 1.2), c = R.classificar(nt.filter(x => x !== pt).map(x => x.t)), p = c.p || c, q = k => p[R.CLASSES.indexOf(k)] || 0; o.unidade = q("half") > .6 ? "half" : q("eighth") > .6 ? "eighth" : "quarter"; o.ponto = !!pt && x0 < pt.b.x0 - .3; } nt.forEach(x => uso.add(x)); antes = antes.filter(x => !uso.has(x)); }
      // palavras: separadas por um espaco maior que os outros
      if (antes.length > 1) { const A = R.caixa(antes.map(x => x.t)), alt = Math.min(2.4, A.h), sep = Math.max(.7, alt * .42), ps = []; let fim = -99; for (const x of antes) { if (x.b.x0 > fim + sep) ps.push([]); ps.at(-1).push(x); fim = Math.max(fim, x.b.x1); }
        const grupos = [ps]; if (ps.length > 1) grupos.push([ps.flat()]); let bom = null; for (const g of grupos) { const w = g.map((p, i) => palavra(p.map(x => x.t), z < 0 ? (i ? [...LIGA, ...ANDAM, ...EXPR] : [...ANDAM, ...EXPR]) : EXPR)), nota = Math.min(...w.map(x => x.nota)); if (!bom || nota > bom.nota) bom = { w, nota }; }
        const larg = A.w > 2.6 && antes.length > 1; if (larg && bom.nota > (ig ? .2 : .3)) { const w = bom.w.map(x => x.t); o.andamento = z < 0 && ANDAM.includes(w[0]); o.texto = w.map((x, i) => PONTO.has(x) && i === w.length - 1 ? x + "." : x).join(" ").replace(/\bpiu\b/g, "più"); o.nota = bom.nota; antes.forEach(x => uso.add(x)); } else if (larg && ig) { o.incerto = antes.map(x => x.t); o.palpite = bom.w.map(x => x.t).join(" "); antes.forEach(x => uso.add(x)); } }
      if (o.bpm || o.texto) { o.ts = [...uso].map(x => x.t); if (o.bpm) o.andamento = true; r.push(o); } }
    return r; }
  return { CH, ANDAM, EXPR, carregar, prob, palavra, numero, formula, linhas, norma };
})();
if (typeof module !== "undefined") module.exports = Texto; if (typeof window !== "undefined") window.Texto = Texto;
