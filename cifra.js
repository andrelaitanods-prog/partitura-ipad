/* Cifras: le Am7, F#m7(b5), G/B escritas a mao, sabe que notas cada uma tem e monta um acompanhamento simples.
   A rede (pesos_cifra.js, letras reais do UJI) da a chance de cada simbolo; a gramatica das cifras decide entre os parecidos. */
"use strict";
const Cifra = (() => {
  const R = typeof Rede !== "undefined" ? Rede : require("./rede.js"), CH = "ABCDEFGmMb#12345679ajdiusgn°()/+-Δø", IX = new Map([...CH].map((c, i) => [c, i])), SEMI = [0, 2, 4, 5, 7, 9, 11], LET = "CDEFGAB";
  // ---------- o que cada cifra quer dizer ----------
  /** "F#m7(b5)/C" -> {raiz:{grau, alter}, suf, baixo, notas:[{g: graus acima da raiz, s: semitons}]} ou null. */
  function analisar(txt) {
    const r = /^([A-Ga-g])([#♯b♭]?)(.*?)(?:\/([A-G])([#♯b♭]?))?$/.exec(String(txt).trim().replace(/\s+/g, "")); if (!r) return null; const notas = intervalos(r[3]); if (!notas) return null;
    const alt = x => x === "#" || x === "♯" ? 1 : x ? -1 : 0, raiz = { grau: LET.indexOf(r[1].toUpperCase()), alter: alt(r[2]) }; return { txt: String(txt).trim(), raiz, suf: r[3], baixo: r[4] ? { grau: LET.indexOf(r[4]), alter: alt(r[5]) } : null, notas }; }
  function intervalos(suf) {
    let s = suf.replace(/♭/g, "b").replace(/♯/g, "#").replace(/º/g, "°"), x, t3 = [2, 4], t5 = [4, 7], t7 = null, mais = new Map(), diz = 0; const come = re => { x = re.exec(s); if (!x) return false; s = s.slice(x[0].length); return true; };
    const poe = (g, a) => { g = +g; if (g === 5) t5 = [4, 7 + a]; else if (g === 9) mais.set(8 + a / 10, [8, 14 + a]); else if (g === 11) mais.set(10, [10, 17 + a]); else if (g === 13) mais.set(12, [12, 21 + a]); };
    if (s === "5") return [{ g: 0, s: 0 }, { g: 4, s: 7 }];
    if (come(/^(?:°|dim)/)) { t3 = [2, 3]; t5 = [4, 6]; t7 = [6, 9]; come(/^7(?!M)/); } else if (come(/^(?:ø7?)/)) { t3 = [2, 3]; t5 = [4, 6]; t7 = [6, 10]; } else if (come(/^(?:aug|\+)/)) t5 = [4, 8]; else if (come(/^(?:min|mi(?!n)|m(?!aj)|-(?!\d*[59]))/)) t3 = [2, 3];
    while (s && diz++ < 20) {
      if (come(/^[(),/]/)) continue;
      if (come(/^(?:maj|M|Δ|7M|7\+(?!\d))(7|9|11|13)?/)) { t7 = [6, 11]; if (x[1] > 8) { poe(9, 0); if (x[1] > 9) poe(x[1], 0); } continue; }
      if (come(/^(?:sus|4sus)(2|4)?/)) { t3 = x[1] === "2" ? [1, 2] : [3, 5]; continue; }
      if (come(/^add(b|#)?(2|9|4|11|13|6)/)) { const g = { 2: 9, 4: 11, 6: 13 }[x[2]] || x[2]; poe(g, x[1] === "b" ? -1 : x[1] ? 1 : 0); continue; }
      if (come(/^([b#+-])(5|9|11|13|6)/)) { poe(x[2] === "6" ? 13 : x[2], x[1] === "b" || x[1] === "-" ? -1 : 1); continue; } if (come(/^(5|9|11|13)([+-])/)) { poe(x[1], x[2] === "-" ? -1 : 1); continue; }
      if (come(/^(?:aug)/)) { t5 = [4, 8]; continue; } if (come(/^13|^11|^9/)) { const so = !t7 && !mais.has(5) && !suf.includes("("); if (so) t7 = [6, 10]; poe(x[0], 0); continue; }
      if (come(/^7/)) { t7 = t7 || [6, 10]; continue; } if (come(/^6/)) { mais.set(5, [5, 9]); continue; } if (come(/^4/)) { t3 = [3, 5]; continue; } if (come(/^2/)) { poe(9, 0); continue; } if (come(/^5/)) continue;
      return null; }
    return [[0, 0], t3, t5, ...(t7 ? [t7] : []), ...mais.values()].map(([g, s]) => ({ g, s })); }
  /** Nota da cifra: grau (0 = do), alteracao e altura MIDI sem oitava. */
  function nota(raiz, n) { const g = raiz.grau + n.g, grau = g % 7, alvo = SEMI[raiz.grau] + raiz.alter + n.s; let alter = ((alvo - SEMI[grau]) % 12 + 18) % 12 - 6; let q = { grau, alter, cl: ((alvo % 12) + 12) % 12, g: n.g }; if (Math.abs(alter) > 1) { const f = SEMI.indexOf(q.cl); q = f >= 0 ? { ...q, grau: f, alter: 0 } : { ...q, grau: SEMI.indexOf((q.cl + (alter > 0 ? 11 : 1)) % 12), alter: alter > 0 ? 1 : -1 }; } return q; }
  const notasDe = a => a.notas.map(n => nota(a.raiz, n));

  // ---------- leitura da caneta ----------
  // sufixos conhecidos e o custo de cada um (quanto mais raro, mais certeza a escrita precisa dar)
  const SUF = [["", 0], ["m", .1], ["7", .1], ["m7", .15], ["7M", .5], ["maj7", 1], ["M7", .9], ["6", .9], ["m6", 1], ["9", 1.1], ["m9", 1.2], ["°", .9], ["dim", .9], ["°7", 1.6], ["dim7", 1.4], ["ø", 1.8], ["m7(b5)", .5], ["m7b5", .7], ["m7/b5", 1.6], ["sus4", .7], ["sus2", 1.1], ["sus", 1.2], ["4", 1.3], ["7sus4", 1.1], ["7(4)", 1.8], ["7/4", 1.8], ["7(9)", 1], ["7/9", 1.2], ["7(b9)", 1], ["7b9", 1.3], ["7(#9)", 1.3], ["7#9", 1.5], ["7(13)", 1.4], ["7(b13)", 1.4], ["7(#11)", 1.5], ["7(#5)", 1.5], ["7(b5)", 1.5], ["m7(9)", 1.3], ["m7(11)", 1.6], ["7M(9)", 1.3], ["7M(#11)", 1.8], ["7M(#5)", 2], ["add9", 1], ["(9)", 1.4], ["6/9", 1.6], ["6(9)", 1.6], ["m(7M)", 1.7], ["m7M", 1.8], ["m(add9)", 1.7], ["+", 1.4], ["aug", 1.4], ["(#5)", 1.6], ["5+", 1.8], ["7+", 1.9], ["5", 1.5], ["11", 1.9], ["13", 1.6], ["m11", 1.6], ["maj9", 1.7], ["-7", 2], ["-", 2.4], ["min", 2], ["min7", 2.2], ["Δ", 1.9], ["Δ7", 2]];
  const K = { eps: .004, beta: .55, sep: 1.1, vao: 1.5, baixo: .7, tam: 1.8, mem: .8, tom: 1.5, bx: 1 }; let W = null, redes = [], exemplos = [], T = null;
  const TAM = c => /[A-GbM#d()/13579]|[246fjΔ]/.test(c) ? [.95, .5] : c === "°" ? [.4, .25] : c === "ø" ? [.55, .35] : c === "-" ? [.08, .5] : c === "+" ? [.55, .5] : [.6, .6]; // altura e centro, em relacao a letra maiuscula
  function trie() { // estados: raiz, acidente, sufixo, barra, baixo
    let n = 0; const no = () => ({ id: n++, f: new Map(), fim: null }), ini = no(), suf = no(), pos = no(), pos2 = no(); for (const c of "ABCDEFG") ini.f.set(c, pos); pos.f.set("#", suf); pos.f.set("b", suf);
    for (const [w, c] of SUF) { let x = suf; for (const l of w) { if (!x.f.has(l)) x.f.set(l, no()); x = x.f.get(l); } x.fim = c; } const baixo = no(), b1 = no(), b2 = no(); for (const c of "ABCDEFG") baixo.f.set(c, b1); b1.f.set("#", b2); b1.f.set("b", b2); b1.fim = b2.fim = K.baixo;
    // com um 6 ou um 7, a barra tanto pode abrir um baixo como 6/9 e 7/9
    const vis = new Set(), anda = x => { if (vis.has(x)) return; vis.add(x); for (const y of [...x.f.values()]) if (y !== baixo) anda(y); if (x.fim !== null) { const b = x.f.get("/"); if (b) for (const [c, y] of baixo.f) b.f.set(c, y); else x.f.set("/", baixo); } }; anda(suf); for (const [c, y] of suf.f) if (!pos.f.has(c)) pos.f.set(c, y); pos.fim = 0; return { ini, n }; }
  /** Custo musical: acorde fora do tom e baixo estranho ao acorde pedem uma escrita mais clara. fifths: armadura; perto: outras cifras da musica. */
  const memoG = new Map();
  function gosto(t, o) {
    const k = t + "|" + o.tom + "|" + (o.perto?.join() || ""); if (memoG.has(k)) return memoG.get(k); const a = analisar(t); let s = 0; if (!a) return 3; const cl = n => ((SEMI[n.grau] + n.alter) % 12 + 12) % 12, r = cl(a.raiz), ns = a.notas.map(n => (r + n.s) % 12);
    if (a.baixo) { const b = cl(a.baixo); if (b === r) s += 1.5; else if (!ns.includes(b)) s += ((r - b + 12) % 12 === 2 || (r - b + 12) % 12 === 1 ? .5 : 1.1) * K.bx; }
    if (/^(E#|B#|Cb|Fb)/.test(t)) s += 1.6;
    if (o.tom !== undefined && o.tom !== null) { const do_ = ((o.tom * 7) % 12 + 12) % 12, esc = [0, 2, 4, 5, 7, 9, 11].map(x => (x + do_) % 12), fora = ns.filter(n => !esc.includes(n)).length, dom = a.notas.some(n => n.g === 6 && n.s === 10) && a.notas.some(n => n.s === 4), raizes = esc.includes(r); s += K.tom * (fora === 0 ? 0 : dom && raizes ? .35 : r === (do_ + 4) % 12 ? .3 : raizes ? .6 : .9);
      if (a.raiz.alter && Math.sign(a.raiz.alter) !== Math.sign(o.tom || a.raiz.alter)) s += .3 * K.tom; }
    if (o.perto?.length) s -= o.perto.includes(t) ? .5 : o.perto.some(x => x.replace(/\/.*/, "") === t.replace(/\/.*/, "")) ? .3 : 0;
    memoG.set(k, s); if (memoG.size > 4000) memoG.clear(); return s; }
  const norma = ts => { const b = R.caixa(ts), e = Math.max(b.w, b.h, 1e-6) / 2; return ts.map(t => t.map(p => ({ x: (p.x - b.cx) / e, y: (p.y - b.cy) / e }))); };
  function prob(ts) { const f0 = R.medidas(norma(ts)), { p, v } = R.votar(W, f0); for (const r of redes.slice(1)) { const o = R.votar(r, f0).p; for (let i = 0; i < p.length; i++) p[i] += o[i]; } if (redes.length > 1) for (let i = 0; i < p.length; i++) p[i] /= redes.length; if (!exemplos.length) return p; const q = Float32Array.from(p), nv = Math.hypot(...v) || 1, m = new Map(); for (const e of exemplos) { let d = 0; for (let i = 0; i < v.length; i++) d += v[i] * e.v[i]; d /= nv * e.n; if (d > .8 && d > (m.get(e.c) || 0)) m.set(e.c, d); } if (m.size) { const mx = Math.max(...m.values()), f = K.mem * Math.min(1, (mx - .8) / .12); let s = 0; for (const [, d] of m) s += Math.exp((d - mx) * 40); for (let i = 0; i < q.length; i++) q[i] *= 1 - f; for (const [c, d] of m) q[c] += f * Math.exp((d - mx) * 40) / s; } return q; }
  /** Pedacos da esquerda para a direita; tracos largos (m7 emendado) podem ser cortados nos pontos baixos e altos. */
  function pedacos(ts) {
    const l = ts.filter(t => t.length).map(t => ({ g: t, b: R.caixa([t]), ini: true })), hs = l.map(x => x.b.h).sort((a, b) => a - b), mx = hs.at(-1) || 1, altos = hs.filter(h => h > .6 * mx), em = altos[altos.length >> 1] || 1, r = [];
    for (const x of l) { const { g, b } = x; if (b.w < 1.15 * em || g.length < 10 || b.h < .3 * em) { r.push(x); continue; } const c = []; for (let i = 3; i < g.length - 3; i++) { const a = g[i - 2].y - g[i].y, d = g[i + 2].y - g[i].y; if (((a <= 0 && d < 0) || (a >= 0 && d > 0)) && g[i + 2].x >= g[i - 2].x && (!c.length || i - c.at(-1) > 2)) c.push(i); }
      let k = 0; for (const i of [...c, g.length - 1]) { const p = g.slice(k, i + 1); if (p.length > 1) r.push({ g: p, b: R.caixa([p]), ini: k === 0 }); k = i; } }
    // um traco que cai dentro da largura de outro (corte do A, tracos do sustenido) fica junto dele
    r.sort((a, b) => a.b.cx - b.b.cx); return { l: r, em }; }
  const junta = l => { const r = []; for (const p of l) { const k = p.ini ? -1 : r.findIndex(u => Math.hypot(u.at(-1).x - p.g[0].x, u.at(-1).y - p.g[0].y) < 1e-6); if (k >= 0) r[k] = [...r[k], ...p.g.slice(1)]; else r.push(p.g); } return r; };
  const uniao = l => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const x of l) { a = Math.min(a, x.b.x0); b = Math.max(b, x.b.x1); c = Math.min(c, x.b.y0); d = Math.max(d, x.b.y1); } return { x0: a, x1: b, y0: c, y1: d, w: b - a, h: d - c, cx: (a + b) / 2, cy: (c + d) / 2 }; };
  /** Le uma ou mais cifras lado a lado. Devolve [{t, nota 0..1, ts, x0, x1, y0, y1, outras, partes:[{c, ts}], duvida}]. */
  function ler(ts, o = {}) {
    if (!W || !ts.length) return []; T ||= trie(); const { l, em } = pedacos(ts), n = l.length; if (!n || n > 90) return []; const memo = new Map(), esq = Array(n + 1).fill(1e9), dir = [-1e9]; for (let i = n - 1; i >= 0; i--) esq[i] = Math.min(esq[i + 1], l[i].b.x0); for (let i = 0; i < n; i++) dir.push(Math.max(dir[i], l[i].b.x1));
    const ver = (i, j) => { const k = i * 128 + j; if (!memo.has(k)) { const g = l.slice(i, j), b = uniao(g); memo.set(k, b.w > 2.1 * em || b.h > 2.6 * em ? null : { p: prob(junta(g)), b }); } return memo.get(k); };
    const vao = i => i <= 0 || i >= n ? 9 : l[i].ini ? (esq[i] - dir[i]) / em : -9;
    const custo = (i, j, c, ref) => { const q = ver(i, j); if (!q) return null; const [h, cy] = TAM(c), alt = Math.max(q.b.h, c === "-" ? 0 : q.b.w * .35) / em; let s = -Math.log(q.p[IX.get(c)] + K.eps) - K.beta; if (c !== "-") s += K.tam * Math.max(0, Math.abs(Math.log(alt / h)) - .55); if (c === "°") s += alt > .75 ? 1.5 : 0; if (ref) { const y = (q.b.cy - ref.y0) / Math.max(ref.h, 1); if (c === "°") s += Math.max(0, y - .6) * 3; else if (c === "-") s += Math.max(0, Math.abs(y - .5) - .3) * 3; } return s; };
    // melhor caminho por (pedaco, estado); ref: a caixa da letra raiz da cifra corrente
    const E = Array.from({ length: n + 1 }, () => new Map()); E[0].set(0, { s: 0, no: T.ini, a: null, ref: null });
    const poe = (i, id, e) => { const v = E[i].get(id); if (!v || e.s < v.s) E[i].set(id, e); };
    for (let i = 0; i <= n; i++) { // fecha a cifra e abre outra
      if (i && i < n) for (const e of [...E[i].values()]) if (e.no.fim !== null && e.no !== T.ini) { const g = vao(i); if (g > -.2) poe(i, 0, { s: e.s + e.no.fim + K.sep + Math.max(0, .9 - g) * 3, no: T.ini, a: e, corte: true, ref: null }); }
      for (const e of [...E[i].values()]) for (const [c, y] of e.no.f) for (let j = i + 1; j <= Math.min(n, i + 5); j++) { const k = custo(i, j, c, e.ref); if (k === null || k > 5) continue; const g = e.no === T.ini ? 0 : vao(i); const ra = e.no === T.ini ? IX.get(c) + 1 : e.ra; poe(j, ra * 4096 + y.id, { ra, s: e.s + k + Math.max(0, g - .55) * K.vao, no: y, a: e, c, i, j, ref: e.ref || ver(i, j).b, nota: k }); } }
    const fins = [...E[n].values()].filter(e => e.no.fim !== null && e.no !== T.ini).map(e => ({ ...e, s: e.s + e.no.fim })).sort((a, b) => a.s - b.s); if (!fins.length) return [];
    const abre = f => { const r = []; let at = []; for (let e = f; e; e = e.a) { if (e.c) at.unshift(e); if (e.corte || !e.a) { if (at.length) r.unshift(at); at = []; } } return r.map(p => { const L = l.slice(p[0].i, p.at(-1).j), b = uniao(L); return { t: escrita(p.map(x => x.c).join("")), nota: Math.exp(-p.reduce((s, x) => s + Math.max(0, x.nota + K.beta), 0) / p.length), pior: Math.exp(-Math.max(...p.map(x => x.nota + K.beta))), ts: junta(L), x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, i: p[0].i, j: p.at(-1).j, partes: p.map(x => ({ c: x.c, ts: junta(l.slice(x.i, x.j)) })) }; }); };
    const r = abre(fins[0]); r.pontos = fins[0].s;
    const lista = f => { const v = []; for (const x of f) { const q = abre(x); if (q.length === 1 && !v.some(y => y.t === q[0].t)) v.push({ t: q[0].t, s: x.s + gosto(q[0].t, o), u: q[0] }); if (v.length > 23) break; } return v.sort((a, b) => a.s - b.s).slice(0, 8); };
    if (o.so) { r.lista = lista(fins); return r; }
    for (const u of r) { const v = r.length === 1 ? lista(fins) : ler(u.ts, { ...o, so: true }).lista || []; if (v[0] && v[0].t !== u.t) { const { t, nota, pior, partes } = v[0].u; Object.assign(u, { t, nota, pior, partes }); } const o1 = v.filter(x => x.t !== u.t), meu = v.find(x => x.t === u.t); u.outras = o1.map(x => x.t); u.duvida = u.nota < .45 || u.pior < .15 || (o1.length > 0 && !!meu && o1[0].s - meu.s < .7); }
    return r; }
  const escrita = t => t.replace(/^(.)(.*)$/, (_, a, b) => a + b);
  /** Os simbolos dentro de uma cifra que a pessoa corrigiu: [{c, ts}] para a memoria. */
  function alinhar(ts, txt) {
    if (!W) return []; const t = [...txt.replace(/♯/g, "#").replace(/♭/g, "b").replace(/º/g, "°")]; if (!t.length || t.some(c => !IX.has(c))) return []; const { l, em } = pedacos(ts), n = l.length, m = t.length; if (n < m) return []; const D = Array.from({ length: m + 1 }, () => Array(n + 1).fill(null)); D[0][0] = { s: 0 };
    for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) if (D[k][i]) for (let j = i + 1; j <= Math.min(n, i + 5); j++) { const g = l.slice(i, j), b = uniao(g); if (b.w > 2.4 * em) break; const p = prob(junta(g)), [h] = TAM(t[k]), s = D[k][i].s - Math.log(p[IX.get(t[k])] + .01) + (t[k] === "-" ? 0 : Math.max(0, Math.abs(Math.log(Math.max(b.h, b.w * .35) / em / h)) - .5)); if (!D[k + 1][j] || s < D[k + 1][j].s) D[k + 1][j] = { s, i, a: D[k][i] }; }
    let e = D[m][n], j = n; if (!e) return []; const r = []; for (let k = m; k > 0; k--) { r.unshift({ c: t[k - 1], ts: junta(l.slice(e.i, j)) }); j = e.i; e = e.a; } return r; }
  function ensinar(lista) { exemplos = []; if (W) for (const { c, ts } of lista) { if (!c.startsWith("cifra:")) continue; const i = IX.get(c.slice(6)); if (i === undefined) continue; const { v } = R.votar(W, R.medidas(norma(ts))); exemplos.push({ c: i, v, n: Math.hypot(...v) || 1 }); } }

  // ---------- acompanhamento ----------
  /** Posicao do acorde perto da anterior: de 3 a 4 notas entre lo e hi (MIDI), sem repetir a fundamental se ela esta no baixo. */
  function abertura(a, antes, lo = 55, hi = 74) {
    let ns = notasDe(a); if (ns.length > 4) ns = ns.filter(n => n.g !== 0); if (ns.length > 4) ns = ns.filter(n => n.g !== 4); ns = ns.slice(-4); const ms = []; for (let k = 0; k < ns.length; k++) for (let base = lo; base <= hi; base++) { if (base % 12 !== ns[k].cl) continue; const v = [{ ...ns[k], m: base }]; let u = base; const q = [...ns.slice(k + 1), ...ns.slice(0, k)].sort((x, y) => (x.cl - ns[k].cl + 12) % 12 - (y.cl - ns[k].cl + 12) % 12); for (const n of q) { let m = u + 1; while (m % 12 !== n.cl) m++; v.push({ ...n, m }); u = m; } if (u <= hi + 3) ms.push(v); }
    const alvo = antes || null, meio = (lo + hi) / 2, nota1 = v => (alvo ? Math.min(...[0, 1, -1].map(d => v.reduce((s, x, i) => s + Math.abs(x.m - (alvo[Math.max(0, Math.min(alvo.length - 1, i + d))]?.m ?? x.m)), 0) / v.length)) * 1.5 : 0) + Math.abs(v.reduce((s, x) => s + x.m, 0) / v.length - meio) * (alvo ? .5 : 1) + (v[1] && v[1].m - v[0].m < 2 ? .7 : 0);
    return ms.sort((x, y) => nota1(x) - nota1(y))[0] || []; }
  const baixoDe = (a, antes) => { const n = a.baixo ? { ...a.baixo, cl: (SEMI[a.baixo.grau] + a.baixo.alter + 12) % 12 } : nota(a.raiz, { g: 0, s: 0 }); let r = null; for (let m = 36; m <= 52; m++) if (m % 12 === n.cl && (!r || Math.abs(m - (antes ?? 43)) < Math.abs(r - (antes ?? 43)))) r = m; return { ...n, m: r }; };
  /** Altura do modelo {grau, alter, oit} de uma nota com MIDI. */
  const altura = n => ({ grau: n.grau, alter: n.alter, oit: Math.round((n.m - n.alter - SEMI[n.grau]) / 12) - 1 });
  /** A cifra soa c semitons acima do que esta escrito (instrumento transpositor). */
  function transpor(a, c) { const g = Math.round(c * 7 / 12), m = r => { if (!r) return null; const n = nota({ grau: ((r.grau + g) % 7 + 7) % 7, alter: 0 }, { g: 0, s: ((SEMI[r.grau] + r.alter + c - SEMI[((r.grau + g) % 7 + 7) % 7]) % 12 + 18) % 12 - 6 }); return { grau: n.grau, alter: n.alter }; }; return { ...a, txt: a.txt + "~" + c, raiz: m(a.raiz), baixo: m(a.baixo) }; }
  /** Altura real -> escrita, num instrumento que soa c semitons acima do escrito. */
  function desce(x, c) { const i = x.oit * 7 + x.grau - Math.round(c * 7 / 12), alvo = x.oit * 12 + SEMI[x.grau] + x.alter - c; let r = null; for (const d of [0, 1, -1]) { const g = (((i + d) % 7) + 7) % 7, o = Math.floor((i + d) / 7), a = alvo - o * 12 - SEMI[g]; if (!r || Math.abs(a) < Math.abs(r.alter)) r = { grau: g, oit: o, alter: a }; } return r; }
  const ESTILOS = { longo: "Acordes longos", batida: "Um acorde por tempo", umpa: "Baixo e acordes", arpejo: "Arpejo" };
  /** Trechos com a mesma cifra num compasso -> o que cada mao toca. c: {len, pulso, sub, tr:[{t0, t1, a}]}, tempos em divisoes. est: memoria entre compassos.
      Devolve [{mao: 0 direita | 1 esquerda, t, d, notas:[altura]}], em ordem. */
  function tocar(c, estilo, est = {}) {
    const r = []; for (const { t0, t1, a } of c.tr) { const v = est.a === a.txt && est.v ? est.v : abertura(a, est.v), b = baixoDe(a, est.b); est.a = a.txt; est.v = v; est.b = b.m; const mao = (m, t, d, l) => r.push({ mao: m, t, d, notas: l.map(altura) }), V = v;
      if (estilo === "longo") { mao(0, t0, t1 - t0, V); mao(1, t0, t1 - t0, [b]); continue; }
      const batidas = []; for (let t = t0; t < t1 - 1;) { const f = Math.min(t1, (Math.floor(t / c.pulso + 1e-6) + 1) * c.pulso); batidas.push([t, f - t]); t = f; }
      if (estilo === "batida") { mao(1, t0, t1 - t0, [b]); for (const [t, d] of batidas) mao(0, t, d, V); continue; }
      if (estilo === "umpa") {
        if (c.comp) { for (const [t, d] of batidas) { if (d <= c.sub + 1) { mao(1, t, d, [b]); mao(0, t, d, V); continue; } mao(1, t, d, [b]); mao(0, t, c.sub, null_); for (let u = t + c.sub; u < t + d - 1; u += c.sub) mao(0, u, c.sub, V); } continue; }
        if (batidas.length < 2) { mao(1, t0, t1 - t0, [b]); mao(0, t0, t1 - t0, V); continue; } const forte = c.len / c.pulso === 4 && batidas.length === 4 ? [0, 2] : [0]; const q5 = b.m >= 43 ? -5 : 7, quinta = !a.baixo && a.notas.some(n => n.g === 4 && n.s === 7) ? { ...nota(a.raiz, { g: 4, s: 7 }), m: b.m + q5 } : b;
        batidas.forEach(([t, d], i) => { const k = forte.indexOf(i); if (k >= 0) { mao(1, t, d, [k ? quinta : b]); mao(0, t, d, null_); } else { mao(1, t, d, null_); mao(0, t, d, V); } }); continue; }
      // arpejo
      mao(1, t0, t1 - t0, [b]); const ord = V.length > 3 ? [0, 1, 2, 3, 2, 1] : [0, 1, 2, 1]; let i = 0; for (let t = t0; t < t1 - 1; i++) { const f = Math.min(t1, (Math.floor(t / c.sub + 1e-6) + 1) * c.sub); mao(0, t, f - t, [V[ord[i % ord.length] % V.length]]); t = f; } }
    return r; }
  const null_ = [];
  return { K, CH, SUF, ESTILOS, analisar, notasDe, ler, alinhar, ensinar, abertura, baixoDe, altura, tocar, transpor, desce, carregar: p => { redes.push(R.montar(p)); W = redes[0]; } };
})();
if (typeof module !== "undefined") module.exports = Cifra; if (typeof window !== "undefined") window.Cifra = Cifra;
