/* Dinamicas escritas a mao: letras p f m s z (minusculas ou maiusculas), juntas em palavras conhecidas.
   So olha a tinta fora da pauta (abaixo ou acima), onde uma dinamica pode estar. */
const Letras = (() => {
  const R = typeof Rede !== "undefined" ? Rede : require("./rede.js"), LETRAS = ["p", "f", "m", "s", "z", "outro"], PALAVRAS = ["p", "pp", "ppp", "mp", "mf", "f", "ff", "fff", "sf", "sfz", "fz", "fp"];
  let W = null, exemplos = [];
  const carregar = p => { W = R.montar(p); };
  function classificar(ts) {
    const { p, v } = R.votar(W, R.medidas(ts)); if (!exemplos.length) return { p, v };
    const nv = Math.hypot(...v) || 1; let melhor = 0, c = -1; for (const e of exemplos) { let d = 0; for (let i = 0; i < v.length; i++) d += v[i] * e.v[i]; d /= nv * e.n; if (d > melhor) { melhor = d; c = e.c; } }
    const k = .75 * Math.max(0, (melhor - .9) / .1); if (k) for (let i = 0; i < p.length; i++) p[i] = p[i] * (1 - k) + (i === c ? k : 0); return { p, v };
  }
  const ensinar = lista => { exemplos = []; if (W) for (const { c, ts } of lista) { const i = LETRAS.indexOf(c); if (i < 0) continue; const { v } = R.votar(W, R.medidas(ts)); exemplos.push({ c: i, v, n: Math.hypot(...v) || 1 }); } };
  /** Melhor palavra para um grupo de tracos: {nome, nota, partes} ou null. nota = probabilidade media por letra. */
  function palavra(ts) {
    if (!W || !ts.length || ts.length > 9) return null; const o = ts.map(t => ({ t, b: R.caixa([t]) })).sort((a, b) => a.b.cx - b.b.cx), N = o.length, memo = new Map();
    const letra = (i, j) => { const k = i * 16 + j; if (!memo.has(k)) memo.set(k, classificar(o.slice(i, j).map(x => x.t)).p); return memo.get(k); };
    let melhor = null;
    for (const nome of PALAVRAS) { const L = nome.length; if (L > N) continue; // cada letra usa de 1 a 4 tracos vizinhos
      let est = new Map([[0, { s: 0, c: [] }]]);
      for (const ch of nome) { const nx = new Map(), c = LETRAS.indexOf(ch); for (const [i, e] of est) for (let j = i + 1; j <= Math.min(N, i + 4); j++) { const s = e.s + Math.log(letra(i, j)[c] + 1e-4); if (!nx.has(j) || nx.get(j).s < s) nx.set(j, { s, c: [...e.c, [i, j]] }); } est = nx; }
      const f = est.get(N); if (!f) continue; const nota = Math.exp(f.s / L); if (!melhor || nota > melhor.nota + .02) melhor = { nome, nota, partes: f.c.map(([i, j]) => o.slice(i, j).map(x => x.t)) }; }
    return melhor;
  }
  /** Separa as dinamicas do resto. Devolve {achadas: [{nome, x, acima, ts, partes}], resto}. */
  function separar(ts) {
    const zona = b => b.h < 7 && b.w < 7 && (b.cy > 4.7 && b.y0 > 3 && b.y1 < 17 ? 1 : b.cy < -.9 && b.y1 < .7 && b.y0 > -11 ? -1 : 0), l = ts.map(t => ({ t, b: R.caixa([t]) })).map(x => ({ ...x, z: zona(x.b) })), grupos = [];
    for (const x of l.filter(x => x.z).sort((a, b) => a.b.x0 - b.b.x0)) {
      const g = grupos.find(g => g.z === x.z && x.b.x0 < g.b.x1 + 1.3 && x.b.y0 < g.b.y1 + .6 && x.b.y1 > g.b.y0 - .6); if (g) { g.l.push(x); g.b = R.caixa(g.l.map(y => y.t)); } else grupos.push({ z: x.z, l: [x], b: x.b });
    }
    const achadas = [], usados = new Set();
    for (const g of grupos) { if (g.b.h < .7) continue; const w = palavra(g.l.map(x => x.t)); if (w && w.nota > .6) { achadas.push({ nome: w.nome, nota: w.nota, x: g.b.cx, x0: g.b.x0, acima: g.z < 0, ts: g.l.map(x => x.t), partes: w.partes }); g.l.forEach(x => usados.add(x.t)); } }
    return { achadas, resto: ts.filter(t => !usados.has(t)) };
  }
  return { LETRAS, PALAVRAS, carregar, classificar, ensinar, palavra, separar };
})();
if (typeof module !== "undefined") module.exports = Letras; if (typeof window !== "undefined") window.Letras = Letras;
