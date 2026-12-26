/* Dinamicas escritas a mao: letras p f m s z (minusculas ou maiusculas), juntas em palavras conhecidas.
   So olha a tinta fora da pauta (abaixo ou acima), onde uma dinamica pode estar. */
const Letras = (() => {
  const R = typeof Rede !== "undefined" ? Rede : require("./rede.js"), LETRAS = ["p", "f", "m", "s", "z", "outro", "mf", "mp", "ff", "sf"], PALAVRAS = ["p", "pp", "ppp", "mp", "mf", "f", "ff", "fff", "sf", "sfz", "fz", "fp"];
  const SOLETRAR = n => { const r = [[...n]]; for (const d of ["mf", "mp", "ff", "sf"]) if (n.startsWith(d) && n !== "fff") r.push([d, ...n.slice(2)]); return r; }, FORMAS = PALAVRAS.flatMap(n => SOLETRAR(n).map(l => [n, l]));
  let W = null, exemplos = [], palavras = [];
  const carregar = p => { W = R.montar(p); };
  function classificar(ts) {
    const { p, v } = R.votar(W, R.medidas(ts)); if (!exemplos.length) return { p, v };
    const nv = Math.hypot(...v) || 1; let melhor = 0, c = -1; for (const e of exemplos) { let d = 0; for (let i = 0; i < v.length; i++) d += v[i] * e.v[i]; d /= nv * e.n; if (d > melhor) { melhor = d; c = e.c; } }
    const k = .75 * Math.max(0, (melhor - .9) / .1); if (k) for (let i = 0; i < p.length; i++) p[i] = p[i] * (1 - k) + (i === c ? k : 0); return { p, v };
  }
  const ensinar = lista => { exemplos = []; palavras = []; if (W) for (const { c, ts } of lista) if (PALAVRAS.includes(c) && ts.length > 1) { const { v } = R.votar(W, R.medidas(ts)); palavras.push({ c, v, n: Math.hypot(...v) || 1 }); } if (W) for (const { c, ts } of lista) { const i = LETRAS.indexOf(c); if (i < 0) continue; const { v } = R.votar(W, R.medidas(ts)); exemplos.push({ c: i, v, n: Math.hypot(...v) || 1 }); } };
  /** Melhor palavra para um grupo de tracos: {nome, nota, partes} ou null. nota = probabilidade media por letra. */
  function palavra(ts) {
    if (!W || !ts.length || ts.length > 9) return null; const o = ts.map(t => ({ t, b: R.caixa([t]) })).sort((a, b) => a.b.cx - b.b.cx), N = o.length, memo = new Map();
    const letra = (i, j) => { const k = i * 16 + j; if (!memo.has(k)) memo.set(k, classificar(o.slice(i, j).map(x => x.t)).p); return memo.get(k); };
    let melhor = null;
    for (const [nome, soletra] of FORMAS) { const L = soletra.length; if (L > N) continue; // cada letra usa de 1 a 4 tracos vizinhos
      let est = new Map([[0, { s: 0, c: [] }]]);
      for (const ch of soletra) { const nx = new Map(), c = LETRAS.indexOf(ch); for (const [i, e] of est) for (let j = i + 1; j <= Math.min(N, i + 4); j++) { const s = e.s + Math.log(letra(i, j)[c] + 1e-4); if (!nx.has(j) || nx.get(j).s < s) nx.set(j, { s, c: [...e.c, [i, j]] }); } est = nx; }
      const f = est.get(N); if (!f) continue; const nota = Math.exp(f.s / L); if (!melhor || nota > melhor.nota + .02) melhor = { nome, nota, partes: f.c.map(([i, j]) => o.slice(i, j).map(x => x.t)) }; }
    if (palavras.length) { const { v } = R.votar(W, R.medidas(ts)), nv = Math.hypot(...v) || 1; for (const e of palavras) { let d = 0; for (let i = 0; i < v.length; i++) d += v[i] * e.v[i]; d /= nv * e.n; const nota = .5 + (d - .93) * 7; if (d > .93 && (!melhor || nota > melhor.nota)) melhor = { nome: e.c, nota, partes: null }; } }
    return melhor;
  }
  /** Separa as dinamicas do resto. Devolve {achadas: [{nome, x, acima, ts, partes}], duvidas: [{x, acima, ts}], resto}.
      O f e alto: quase sempre encosta na pauta. Tinta que entra nela (solta) so vale com letra bem reconhecida e que nao seja so p, igual a uma nota. */
  /** Escrevendo na voz 2, 3 ou 4, cabeca com haste para baixo e nota, e nao p: so uma sigla de letras juntas, ou bem embaixo, e dinamica. voz(): 0 = voz 1. */
  const eNota = (g, w) => api.voz() > 0 && g.z > 0 && g.b.y0 < 8 && (/^p+$/.test(w.nome) && (w.nome.length < 2 || g.b.w > 1.9 * w.nome.length) || (w.nome === "f" && w.nota < .9));
  function separar(ts) {
    const zona = b => b.h > 8 || b.w > 7 ? 0 : b.cy > 4.7 && b.y0 > 3 && b.y1 < 17 ? 1 : b.cy < -.9 && b.y1 < .7 && b.y0 > -11 ? -1 : b.cy > 3 && b.y0 > 1 && b.y1 > 5 && b.y1 < 17 ? 2 : 0; // acima, a haste com colchete parece um f: la a letra nao pode encostar na pauta
    const l = ts.map(t => ({ t, b: R.caixa([t]) })).map(x => ({ ...x, z: zona(x.b) })), grupos = [], pega = (g, x) => { g.l.push(x); g.b = R.caixa(g.l.map(y => y.t)); if (Math.abs(x.z) !== 1) g.solto = true; };
    for (const x of l.filter(x => x.z).sort((a, b) => a.b.x0 - b.b.x0)) {
      const g = grupos.find(g => g.z === Math.sign(x.z) && x.b.x0 < g.b.x1 + Math.max(1.3, .4 * Math.min(5, g.b.h)) && x.b.y0 < g.b.y1 + .6 && x.b.y1 > g.b.y0 - .6); if (g) pega(g, x); else grupos.push({ z: Math.sign(x.z), l: [x], b: x.b, solto: Math.abs(x.z) === 2 });
    }
    for (const x of l.filter(x => !x.z)) { const g = grupos.find(g => x.b.cx > g.b.x0 - .5 && x.b.cx < g.b.x1 + .8 && x.b.cy > g.b.y0 - .3 && x.b.cy < g.b.y1 + .3 && g.z > 0 && x.b.cy > 2 && x.b.h < 2.5 && x.b.w < 3.5); if (g) pega(g, x); } // o corte do f, ou o m, dentro da pauta
    const achadas = [], duvidas = [], usados = new Set();
    for (const g of grupos) { if (g.b.h < .7) continue; let tr = g.l.map(x => x.t), w = palavra(tr);
      if (w && /^[fp]/.test(w.nome)) { const viz = l.filter(x => !x.z && !g.l.includes(x) && x.b.x1 > g.b.x0 - 1.2 && x.b.cx < g.b.x0 + .3 && x.b.h < 2.2 && g.z > 0 && x.b.cy > 2.6).map(x => x.t), w2 = viz.length && viz.length < 4 && palavra([...viz, ...tr]); if (w2 && w2.nota > .8 && /^m/.test(w2.nome)) { w = w2; tr = [...viz, ...tr]; } } // o m ficou dentro da pauta
      if (w && eNota(g, w)) continue;
      const base = { x: g.b.cx, x0: g.b.x0, y1: g.b.y1, acima: g.z < 0, solto: g.solto, ts: tr };
      if (w && (g.solto ? w.nota > .75 && /[fsz]/.test(w.nome) : w.nota > .55)) achadas.push({ ...base, nome: w.nome, nota: w.nota, partes: w.partes }); else if (w && !g.solto && w.nota > .35) duvidas.push(base); else continue; tr.forEach(t => usados.add(t)); }
    return { achadas, duvidas, resto: ts.filter(t => !usados.has(t)) };
  }
  const api = { LETRAS, PALAVRAS, carregar, classificar, ensinar, palavra, separar, voz: () => 0 }; return api;
})();
if (typeof module !== "undefined") module.exports = Letras; if (typeof window !== "undefined") window.Letras = Letras;
