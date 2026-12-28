/* Letra de musica escrita com a caneta: separa as silabas, le cada uma e junta as palavras.
   A rede (pesos_canto.js) da a chance de cada letra; as palavras e silabas do portugues (palavras.js) decidem entre as parecidas.
   Hifen separa silabas; o arco em forma de U (elisao) une duas silabas de palavras diferentes na mesma nota. */
"use strict";
const Canto = (() => {
  const R = typeof Rede !== "undefined" ? Rede : require("./rede.js"), CH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZáàâãéêíóôõúç", IX = new Map([...CH].map((c, i) => [c, i]));
  const SEM = { á: "a", à: "a", â: "a", ã: "a", é: "e", ê: "e", í: "i", ó: "o", ô: "o", õ: "o", ú: "u", ç: "c" }, COM = {}; for (const c in SEM) (COM[SEM[c]] ||= []).push(c);
  const K = { beta: .6, eps: .004, lam: .9, oov: 5, silaba: [1.3, 2.2, 3.6], nivel: [.9, 2.6, 3.6], raro: 5.3, semTraco: 3, freq: [.9, .36], par: .5, conf: .6, feixe: 150, cola: 5, colaP: .4, qb: 9, qe: 1.3, lim: .6, mem: .8 };
  let W = null, redes = [], exemplos = [], raiz = null, raizS = null, minhas = [], dados = null;

  // ---------- silabas ----------
  const vog = /[aeiouáàâãéêíóôõúü]/, forte = /[aeoáàâãéêóôõ]/, ENC = /^([pbtdcgfv][rl]|[lnc]h)$/;
  /** Divide uma palavra em silabas cantadas: co-ra-ção, gló-ria, a-le-gri-a. */
  function silabas(p) {
    const w = p.toLowerCase(), n = w.length, v = i => i >= 0 && i < n && vog.test(w[i]) && !(/[uü]/.test(w[i]) && ((w[i - 1] === "q" && i + 1 < n && vog.test(w[i + 1])) || (w[i - 1] === "g" && i + 1 < n && /[eiéêíaáãoô]/.test(w[i + 1])))), acento = /[áâéêóôãõíú]/.test(w), nuc = [];
    for (let i = 0; i < n;) { if (!v(i)) { i++; continue; } let j = i + 1; const a = w[i], b = w[j];
      if (v(j)) {
        const seg = w[j + 1] || "", trava = b !== undefined && /[iu]/.test(b) && ((/[nmrlz]/.test(seg) && (j + 2 >= n || (!v(j + 2) && !(w[j + 2] === "h" && /[l]/.test(seg))))) || (seg === "n" && w[j + 2] === "h"));
        if (/[ãõ]/.test(a) && /[oei]/.test(b)) j++;
        else if (/[iu]/.test(b) && a !== b && !trava && (forte.test(a) || /[iuú]/.test(a))) j++;
        else if (/[iu]/.test(a) && /[aeo]/.test(b) && acento && !/[áâéêóôãõíú]/.test(a) && (j + 1 === n || (j + 2 === n && /[sm]/.test(w[j + 1]))) && /[áâéêóôíú]/.test(w.slice(0, i))) j++; // gloria com acento: termina junto
        else if (a === "a" && b === "o" && n <= 3) j++;
      }
      nuc.push([i, j]); i = j; }
    if (nuc.length < 2) return [p]; const cortes = [];
    for (let k = 1; k < nuc.length; k++) { const a = nuc[k - 1][1], b = nuc[k][0]; let c = w.slice(a, b), ini = b; // consoantes entre as vogais: a ultima (ou o encontro) vai para a direita
      if (c.length && /[uü]$/.test(c) && /[qg]/.test(c.at(-2))) { ini = b - 2; } else if (c.length >= 2 && ENC.test(c.slice(-2))) ini = b - 2; else if (c.length) ini = b - 1; cortes.push(Math.max(a, ini)); }
    const r = []; let i = 0; for (const c of [...cortes, n]) { r.push(p.slice(i, c)); i = c; } return r; }

  // ---------- arvores de palavras e silabas ----------
  // O dicionario grande (raras) entra na arvore aos poucos: cada no so abre os filhos quando o leitor chega nele.
  let raras = []; class No { constructor() { this.g = null; this.fim = null; this.c = 0; this.lz = null; } get f() { if (this.lz) abre(this); return this.g; } set f(v) { this.g = v; } }
  function abre(x) { const [a, b, d] = x.lz; x.lz = null; let i = a; if (raras[i]?.length === d) i++; const limite = (i, c) => { let lo = i, hi = b; while (lo < hi) { const m = (lo + hi) >> 1; if (raras[m][d] === c) lo = m + 1; else hi = m; } return lo; };
    while (i < b) { const w = raras[i], j = limite(i, w[d]), y = filho(x, w[d]); y.id ||= ++conta; y.lz = [i, j, d + 1]; if (w.length === d + 1 && y.fim === null) { y.fim = w.replace(/-/g, ""); y.c = K.raro; if (/[aeiou]$/.test(w)) { const s = filho(y, "s"); s.id ||= ++conta; if (s.fim === null) { s.fim = y.fim + "s"; s.c = K.raro + .3; } } } i = j; } }
  const no = () => new No(), filho = (x, c) => (x.f ||= new Map()).get(c) || (x.f.set(c, no()), x.f.get(c));
  let conta = 0; const desce = (r, s) => { let x = r; for (const c of s) x = filho(x, c); x.id ||= ++conta; return x; };
  function poePalavra(w, custo) { const l = silabas(w.toLowerCase()).join("-"), x = desce(raiz, l); if (!x.fim) { x.fim = w; x.c = custo; } else if (custo < x.c) x.c = custo; return x; }
  function montar() { if (raiz || !dados) return; raiz = no(); raizS = no(); dados[0].forEach((t, k) => t.split(" ").forEach(w => w && (poePalavra(w, K.nivel[k]).base = true))); comuns.forEach((t, k) => t.split(" ").forEach(w => w && poePalavra(w, Math.min(K.raro - .05, K.freq[0] + K.freq[1] * k / 2)))); dados[1].forEach((t, k) => t.split(" ").forEach(s => { if (!s) return; const x = desce(raizS, s); x.fim = s; x.c = K.silaba[k]; }));
    minhas.forEach(w => poePalavra(w, .4).base = true); const marca = x => { x.id ||= ++conta; x.g?.forEach(marca); }; marca(raiz); marca(raizS); if (raras.length) raiz.lz = [0, raras.length, 0]; }
  // ---------- a lingua: palavras comuns e que palavra costuma vir depois de qual ----------
  let comuns = [], meusPares = new Set(); const pares = new Map();
  const lingua = (f, p) => { comuns = f; pares.clear(); for (const l of p.split("|")) { const i = l.search(/[0-9]/); pares.set(l.slice(0, i), l.slice(i)); } raiz = null; };
  const MASC = /^(o|um|do|no|ao|pelo|meu|teu|seu|nosso|este|esse|aquele)$/, FEM = /^(a|uma|da|na|à|pela|minha|tua|sua|nossa|esta|essa|aquela)$/, PLUM = /^(os|uns|dos|nos|aos|pelos|meus|teus|seus|nossos|estes|esses|aqueles)$/, PLUF = /^(as|umas|das|nas|às|pelas|minhas|tuas|suas|nossas|estas|essas|aquelas)$/;
  /** Quanto a palavra w combina depois de a: positivo se costumam andar juntas. Sem par conhecido, vale a concordancia do artigo. */
  function combina(a, w) {
    if (a === null || a === undefined) return 0; if (w && meusPares.has(a + " " + w)) return Math.max(4, base(a, w)); return base(a, w); }
  function base(a, w) {
    let m = pares.get(a); if (m === undefined) return 0; if (typeof m === "string") { const o = { novo: -m[0] / 2, p: new Map() }; let k = 0; for (const t of m.slice(1).split(" ")) if (t) { if (t[0] <= "9") k = +t / 2; else o.p.set(t, k); } pares.set(a, m = o); }
    const g = w && m.p.get(w); if (g !== undefined && g !== null) return g; let s = m.novo; if (!w) return s;
    if (MASC.test(a)) s += /(o|or|ão|im|em|al|el|um)$/.test(w) ? .8 : /(a|ade|ção|as|os)$/.test(w) ? -.6 : 0; else if (FEM.test(a)) s += /(a|ade|ção|gem|ez)$/.test(w) ? .8 : /([^ã]o|or|as|os)$/.test(w) ? -.6 : 0; else if (PLUM.test(a)) s += /(os|es|ns|is)$/.test(w) ? .8 : /[^s]$/.test(w) ? -1 : 0; else if (PLUF.test(a)) s += /(as|es)$/.test(w) ? .8 : /[^s]$/.test(w) ? -1 : 0;
    return s; }
  /** Dicionario grande: palavras com hifens entre as silabas, em ordem; cada uma comeca com quantas letras repete da anterior (em base 36). */
  const dicionario = s => { let a = ""; raras = s.split(" ").map(w => a = a.slice(0, parseInt(w[0], 36)) + w.slice(1)); raiz = null; };
  const palavras = (p, s) => { dados = [p, s]; raiz = null; };

  // ---------- letras ----------
  const norma = ts => { const b = R.caixa(ts), e = Math.max(b.w, b.h, 1e-6) / 2; return ts.map(t => t.map(p => ({ x: (p.x - b.cx) / e, y: (p.y - b.cy) / e }))); };
  function classificar(ts) { const f = R.medidas(norma(ts)), { p, v } = R.votar(W, f); for (let k = 1; k < redes.length; k++) { const q = R.votar(redes[k], f).p; for (let i = 0; i < p.length; i++) p[i] += q[i]; } if (redes.length > 1) for (let i = 0; i < p.length; i++) p[i] /= redes.length; if (!exemplos.length) return { p, v };
    const nv = Math.hypot(...v) || 1, voto = new Float32Array(p.length); let forca = 0; for (const e of exemplos) { let d = 0; for (let i = 0; i < v.length; i++) d += v[i] * e.v[i]; d /= nv * e.n; const w = Math.max(0, (d - K.lim) / (1 - K.lim)); if (w > 0) { voto[e.c] += e.k * w ** 4; forca = Math.max(forca, w); } }
    const t = voto.reduce((a, b) => a + b, 0), k = K.mem * forca; if (t) for (let i = 0; i < p.length; i++) p[i] = p[i] * (1 - k) + k * voto[i] / t; return { p, v }; }
  function chances(p, ag) { const r = {}; for (let i = 0; i < 26; i++) { const c = CH[i], m = p[i] + p[i + 26]; let s = m; for (const a of COM[c] || []) { const q = p[IX.get(a)]; s += (ag ? .02 : .2) * q; } r[c] = Math.log(s + K.eps) + K.beta; for (const a of COM[c] || []) r[a] = Math.log(p[IX.get(a)] + .22 * m + .12 * (s - m) + K.eps * .7) + K.beta; } return r; } // quem esquece o acento ainda acerta a palavra

  // ---------- a tinta ----------
  const med = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
  /** O Safari pode entregar pontos repetidos ou fora de ordem: na tela o risco parece certo, mas o caminho vai e volta. Tira as repeticoes e desfaz os nos. */
  function desembaraca(t, em) {
    if (t.length < 5) return t; const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), tol = .025 * em, r = [t[0]];
    for (let i = 1; i < t.length; i++) { const p = t[i]; let rep = d(p, r.at(-1)) < 1e-6; for (let k = r.length - 2; k >= 0 && k > r.length - 18 && !rep; k--) if (d(p, r[k]) < tol) rep = true; if (!rep || i === t.length - 1) r.push(p); }
    for (let v = 0, mudou = true; mudou && v < 6; v++) { mudou = false; for (let i = 0; i < r.length - 2; i++) { let m = .04 * em, q = 0; for (let j = i + 2; j < Math.min(r.length, i + 12); j++) { const g = d(r[i], r[i + 1]) + (r[j + 1] ? d(r[j], r[j + 1]) : 0) - d(r[i], r[j]) - (r[j + 1] ? d(r[i + 1], r[j + 1]) : 0); if (g > m) { m = g; q = j; } } if (q) { r.splice(i + 1, q - i, ...r.slice(i + 1, q + 1).reverse()); mudou = true; } } }
    return r; }
  /** A Pencil manda pontos muito juntos, arredondados e tremidos: refaz o traco com passo igual e sem tremor. */
  function alisa(t, em) {
    t = desembaraca(t, em); if (t.length < 3) return t; const passo = .03 * em, r = [t[0]]; let falta = passo; for (let i = 1; i < t.length; i++) { let a = t[i - 1]; const b = t[i]; let d = Math.hypot(b.x - a.x, b.y - a.y); while (d >= falta) { const k = falta / d; a = { ...b, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; r.push(a); d -= falta; falta = passo; } falta -= d; }
    r.push(t.at(-1)); let l = r; for (let v = 0; v < 2; v++) l = l.map((p, i) => { const m = Math.min(2, i, l.length - 1 - i); let x = 0, y = 0; for (let k = i - m; k <= i + m; k++) { x += l[k].x; y += l[k].y; } return { ...p, x: x / (2 * m + 1), y: y / (2 * m + 1) }; });
    return l.filter((_, i) => i % 2 === 0 || i === l.length - 1); }
  /** Acento agudo: um risco reto, subindo para a direita (ou quase em pe), inteiro por cima de uma letra. */
  function ehAgudo(x, l) {
    const { t, b } = x, D = Math.hypot(b.w, b.h); if (t.length < 2 || b.h < .42 * b.w) return false; let c = 0; for (let i = 1; i < t.length; i++) c += Math.hypot(t[i].x - t[i - 1].x, t[i].y - t[i - 1].y); const p = t[0], u = t.at(-1), reta = Math.hypot(u.x - p.x, u.y - p.y); if (reta < .8 * D || c > 1.6 * D) return false;
    if ((u.x - p.x) * (u.y - p.y) > 0 && b.w > .3 * b.h) return false; const pe = p.y > u.y ? p.x : u.x;
    return l.some(o => o !== x && o.b.h > .8 * b.h && o.b.y0 > b.y1 - .3 * b.h && o.b.y0 < b.y1 + 1.3 * o.b.h && o.b.y1 > b.y1 + .7 * b.h && Math.min(Math.abs(b.cx - o.b.cx), Math.abs(pe - o.b.cx)) < .5 * o.b.w + .3 * o.b.h); }
  /** Tira hifens, arcos de elisao e virgulas; corta o resto em pedacos da esquerda para a direita. */
  function preparar(ts) {
    let l = ts.filter(t => t.length).map(t => ({ t, b: R.caixa([t]) })); if (!l.length) return null; for (const x of l) x.ag = ehAgudo(x, l); const hm = Math.max(...l.map(x => x.b.h), 1e-6), altos = l.filter(x => !x.ag && x.b.h > .33 * hm && x.b.h > .3 * x.b.w), alt = l.filter(x => !x.ag && x.b.h > .2 * hm && x.b.h > .3 * x.b.w).map(x => x.b.h).sort((a, b) => a - b), em = Math.max(Math.min(med(altos.map(x => x.b.h)) || hm, alt[(alt.length - 1) >> 1] * 1.15 || hm), hm * .4); l = l.map(x => { const t = alisa(x.t, em); return { t, b: R.caixa([t]), ag: x.ag && x.b.h > .16 * em && x.b.h < 1.25 * em }; }); const base = med(altos.map(x => x.b.y1)), topo = med(altos.map(x => x.b.y0));
    const arcos = [], hifens = [], virg = [], letras = [], cobre = (b, y0 = -1e9, y1 = 1e9) => { let c = 0; for (const o of l) if (o.b !== b && o.b.h > .3 * em && o.b.y0 < y1 && o.b.y1 > y0) c = Math.max(c, (Math.min(b.x1, o.b.x1) - Math.max(b.x0, o.b.x0)) / Math.max(b.w, .05 * em)); return c; };
    const cruzado = b => l.some(o => o.b !== b && o.b.h > .45 * em && o.b.y0 < b.cy - .2 * em && o.b.y1 > b.cy + .2 * em && o.t.some(p => Math.abs(p.y - b.cy) < .1 * em && p.x > b.x0 + .02 * em && p.x < b.x1 - .02 * em)); // o corte do t nao e hifen
    for (const x of l) { const { t, b } = x, m = t.filter(p => p.x > b.x0 + b.w * .3 && p.x < b.x1 - b.w * .3), lado = t[0].x < t.at(-1).x ? [t[0], t.at(-1)] : [t.at(-1), t[0]], fundo = m.length ? Math.max(...m.map(p => p.y)) : b.cy, funda = fundo - (lado[0].y + lado[1].y) / 2, vaiEVem = t.length > 2 && Math.abs(lado[1].x - lado[0].x) > .72 * b.w;
      const copo = b.y0 > base - .42 * em && b.cy > base - .16 * em && fundo > base + .1 * em && funda > .3 * b.w; // um U bem fundo, embaixo da linha: o arco dele
      if (l.length > 1 && vaiEVem && b.w > (copo ? .3 : .45) * em && b.h < (copo ? .9 : .62) * b.w && b.cy > base - .32 * em && b.y0 > base - .6 * em && (copo || b.y0 > base - .3 * em || fundo > base + .16 * em) && !(b.w < 1.4 * em && funda < .16 * b.w && l.some(o => o !== x && o.b.y1 > Math.max(base + .35 * em, b.cy + .15 * em) && o.b.y0 < b.y0 && o.b.x1 > b.x0 + .05 * em && o.b.x0 < b.x1 - .05 * em)) && (funda > .1 * b.w || (b.y0 > base + .02 * em && b.w > .8 * em && funda > -.08 * b.w))) { arcos.push(x); continue; }
      if (l.length > 1 && b.h < .34 * em && b.w > .2 * em && b.w < 1.7 * em && b.h < .75 * b.w && b.cy > topo - .05 * em && b.cy < base + .12 * em && cobre(b, b.cy - .5 * em, b.cy + .5 * em) < .3 && !cruzado(b)) { hifens.push(x); continue; }
      const pingo = l.some(o => o !== x && o.b.h < .4 * em && o.b.w < .45 * em && Math.abs(o.b.cx - b.cx) < .4 * em && o.b.y1 < b.y0 + .02 * em && b.y0 - o.b.y1 < 1.4 * em); // com pingo em cima e um i pequeno, nao virgula
      if (l.length > 1 && !pingo && b.h < .42 * em && b.w < .32 * em && b.cy > base - .16 * em && cobre(b) < .4 && l.some(o => o !== x && o.b.cx < b.cx)) { virg.push({ ...x, c: b.h > .14 * em || b.w > .14 * em ? "," : "." }); continue; }
      letras.push(x); }
    const P = [], sobre = []; for (const x of letras) { const { t, b } = x; if (x.ag || (b.h < .3 * em && b.w < 1.6 * em) || (b.h < .3 * b.w && b.h < .4 * em)) { sobre.push(x); continue; }
      if (b.w < .5 * em || t.length < 8) { P.push({ g: t, x: b.cx, ini: true, b }); continue; }
      const c = []; for (let i = 3; i < t.length - 3; i++) { const a = t[i - 2].y - t[i].y, d = t[i + 2].y - t[i].y; if (((a <= 0 && d < 0) || (a >= 0 && d > 0)) && t[i + 2].x >= t[i - 2].x - .02 * em && (!c.length || i - c.at(-1) > 2)) c.push(i); }
      let k = 0; for (const i of [...c, t.length - 1]) { const g = t.slice(k, i + 1); if (g.length > 1) { const bb = R.caixa([g]); P.push({ g, x: bb.cx, ini: k === 0, b: bb, corta: true }); } k = i; } }
    for (const x of sobre) { let m = null, d = (x.ag ? 1.1 : .75) * em; const cx = x.ag ? .5 * x.b.cx + .5 * x.b.x0 : x.b.cx; for (const p of P) { if (p.marca || (x.ag && p.b.y0 < x.b.y1 - .45 * em && p.b.y1 < x.b.y1 + .2 * em)) continue; const q = Math.max(0, p.b.x0 - cx, cx - p.b.x1) + .25 * Math.abs(p.x - cx) + (x.ag && p.b.y0 < x.b.y0 ? .5 * em : 0); if (q < d) { d = q; m = p; } } P.push({ g: x.t, x: m ? m.x + 1e-4 * em : x.b.cx, ini: true, b: x.b, marca: true, presa: !!m, ag: x.ag && !!m }); }
    P.sort((a, b) => a.x - b.x); const n = P.length; if (!n) return null;
    const vao = [0]; let dir = -1e9; const esq = Array(n + 1).fill(1e9); for (let i = n - 1; i >= 0; i--) esq[i] = Math.min(esq[i + 1], P[i].presa ? 1e9 : P[i].b.x0); for (let i = 1; i <= n; i++) { if (!P[i - 1].presa) dir = Math.max(dir, P[i - 1].b.x1); vao.push(P[i] && (!P[i].ini || P[i].presa) ? -9 : (esq[i] - dir) / em); }
    const F = Array.from({ length: n + 1 }, () => ({})); // fronteira antes do pedaco i
    for (const h of hifens) { let i = P.findIndex(p => p.x > h.b.cx); if (i < 0) i = n; F[i].h = true; }
    for (const a of arcos) { let m = -1, v = -1e9; for (let i = 1; i < n; i++) { const x = (P[i - 1].b.x1 + P[i].b.x0) / 2; if (x < a.b.x0 - .35 * em || x > a.b.x1 + .35 * em) continue; const q = Math.max(-1, Math.min(1, vao[i])) - .9 * Math.abs(x - a.b.cx) / em; if (q > v) { v = q; m = i; } } if (m > 0) { F[m].u = true; F[m].h = false; } else a.solto = true; }
    for (const v of virg) { let i = P.findIndex(p => p.x > v.b.cx); if (i < 0) i = n; F[i].v = v.c; }
    const antes = arcos.some(a => a.solto && a.b.cx < P[0].b.x1 && a.b.x0 < P[0].b.x0) ? "‿" : F[0].h ? "-" : ""; return { P, F, vao, em, base, topo, n, antes, memo: new Map(), hifens: hifens.length, arcos: arcos.length }; }
  const junta = l => { const r = []; for (const p of l) { const k = p.ini ? -1 : r.findIndex(u => Math.hypot(u.at(-1).x - p.g[0].x, u.at(-1).y - p.g[0].y) < 1e-6); if (k >= 0) r[k] = [...r[k], ...p.g.slice(1)]; else r.push(p.g); } return r; };
  const AGUDO = { a: "á", e: "é", i: "í", o: "ó", u: "ú" };
  /** Com um agudo por cima, a letra e lida sem ele e vira a vogal acentuada. */
  function lerLetra(l) {
    const { p, v } = classificar(junta(l)), s = l.filter(x => !x.ag); if (s.length === l.length) return { l: chances(p), p, v }; const n = new Float32Array(p.length); if (!s.length) return { l: chances(n), p: n, v };
    const b = classificar(junta(s)).p; for (let i = 0; i < p.length; i++) n[i] = .3 * p[i] + .02 * b[i]; for (const c in AGUDO) { const i = CH.indexOf(c), k = IX.get(AGUDO[c]); n[k] += .68 * (b[i] + b[i + 26] + b[k] + (c === "i" ? .8 * (b[CH.indexOf("l")] + b[CH.indexOf("I")]) : 0)); n[i] *= .1; n[i + 26] *= .1; }
    return { l: chances(n, true), p: n, v }; }
  function letra(q, i, j) { const k = i * 512 + j; let r = q.memo.get(k); if (r === undefined) { r = null; const l = q.P.slice(i, j), b = l.reduce((a, p) => ({ x0: Math.min(a.x0, p.b.x0), x1: Math.max(a.x1, p.b.x1) }), { x0: 1e9, x1: -1e9 }); if (b.x1 - b.x0 < 2.6 * q.em) { r = lerLetra(l); } q.memo.set(k, r); } return r; }
  const quebra = g => g < 0 ? K.qb : g < .7 ? K.qb * (1 - g / .7) ** K.qe + .3 : .15 * Math.max(0, 2 - g), junto = g => g < .35 ? 0 : Math.min(7, 5 * (g - .35));

  /** Feixe da esquerda para a direita. op: {de, ate, soSilaba, continua, fixo}. Devolve as melhores leituras. */
  function buscar(q, op = {}) {
    montar(); const de = op.de || 0, ate = op.ate ?? q.n, B = Array.from({ length: ate + 1 }, () => new Map()), livre = !!op.soSilaba;
    const poe = (i, h) => { const k = h.x.id + "|" + h.z + "|" + (h.u ? h.u.n + h.u.t : "") + "|" + h.t + "|" + h.ant, a = B[i].get(k); if (!a || a.s < h.s) B[i].set(k, h); };
    const inicio = (i, h) => { if (op.fixo) { poe(i, { ...h, x: op.fixo, z: 0 }); return; } if (!livre) poe(i, { ...h, x: raiz, z: 0 }); poe(i, { ...h, x: raizS, z: 1, s: h.s - (livre ? 0 : K.oov * K.lam) }); };
    raiz.id ||= ++conta; raizS.id ||= ++conta; if (op.prefixo) { // a silaba ja comecou, em letra impressa: so vale o que continua dela
      const vai = (x, w) => { for (const c of w) x = x?.f?.get(c); return x?.f ? x : null; }, co = op.continua ? { n: 0, t: "+", prev: null } : null, b = { t: op.prefixo, a: de, u: co, l: null, nl: 0, ant: op.contexto ?? null }, x = !livre && vai(raiz, (op.continua || "") + op.prefixo), y = vai(raizS, op.prefixo); if (x) poe(de, { ...b, s: 0, x, z: 0 }); if (y) poe(de, { ...b, s: livre ? 0 : -K.oov * K.lam, x: y, z: 1 }); }
    else if (!op.obriga) inicio(de, { s: 0, t: "", a: de, u: null, l: null, nl: 0, ant: op.contexto ?? null });
    if (op.continua && !livre && !op.prefixo) { let x = raiz; for (const c of op.continua) { x = x?.f?.get(c); } const co = { n: 0, t: "+", prev: null }; if (x) poe(de, { s: 1.5, t: "", a: de, u: co, l: null, nl: 0, x, z: 0, ant: op.contexto ?? null }); poe(de, { s: -1.5, t: "", a: de, u: co, l: null, nl: 0, x: raizS, z: 1, ant: op.contexto ?? null }); }
    const fins = [];
    for (let i = de; i <= ate; i++) {
      const f = q.F[i], g = q.vao[i], cruza = i > de && i < ate, L = [...B[i].values()];
      // fronteiras: fim de silaba ou de palavra neste ponto
      for (const h of L) { if (!h.t || h.a === i) continue; const u = sep => ({ n: (h.u?.n || 0) + 1, t: h.t, a: h.a, b: i, sep, l: h.l, prev: h.u, s: h.s });
        const fimP = h.x.fim !== null, pal = h.z ? null : h.x.fim?.toLowerCase() ?? null, liga = fimP && !livre && K.par ? K.par * combina(h.ant, pal) : 0, traco = h.z ? (fimP ? raizS : null) : h.x.f?.get("-");
        if (i === ate) { if (livre) { if (fimP) fins.push({ s: h.s - K.lam * h.x.c * .7, u: u("") }); continue; }
          if (fimP) fins.push({ s: h.s + liga - K.lam * h.x.c - (f.h ? 4 : 0), u: { ...u(f.h ? "-" : " "), fim: h.z ? null : h.x.fim } }); if (traco) fins.push({ s: h.s - (h.z ? K.lam * h.x.c : 1.2) - (f.h ? 0 : 1.4), u: u("-") }); continue; }
        if (livre || !cruza) continue; const forca = f.h || f.u || f.v, cq = forca ? 0 : quebra(g);
        if (fimP) inicio(i, { ant: pal, s: h.s + liga - K.lam * h.x.c - cq - (f.h ? 4 : 0), t: "", a: i, u: { ...u(f.u ? "‿" : " "), fim: h.z ? null : h.x.fim }, l: null, nl: h.nl });
        if (traco && !f.u && !f.v) { const c = (h.z ? K.lam * h.x.c : 0), b = { t: "", a: i, l: null, nl: h.nl, x: traco, z: h.z, ant: h.ant }; poe(i, { ...b, s: h.s - c - cq - (f.h ? 0 : q.hifens > 0 && g > .5 ? K.semTraco : .5), u: u("-") }); if (!f.h && g < .6) poe(i, { ...b, s: h.s - c - junto(g) - (h.z ? K.cola : K.colaP), u: u("") }); } }
      if (i === ate) break;
      let C = [...B[i].values()].filter(h => h.a === i || !(f.h || f.u || f.v)); C.sort((a, b) => b.s - a.s); if (C.length > K.feixe) C = C.slice(0, K.feixe);
      for (let j = i + 1; j <= Math.min(ate, i + 7); j++) { if (j > i + 1) { const w = q.F[j - 1]; if (w.h || w.u || w.v || q.vao[j - 1] > 1.1) break; } const e = letra(q, i, j); if (!e) break; let dentro = 0; for (let k = i + 1; k < j; k++) dentro += junto(q.vao[k]) * .5;
        for (const h of C) { if (!h.x.f) continue; const c0 = h.a === i ? 0 : junto(g); for (const [c, x] of h.x.f) { if (c === "-") continue; const s = h.s + e.l[c] - dentro - c0 - .12 * Math.max(0, j - i - 3); if (s < -200) continue; poe(j, { s, x, z: h.z, t: h.t + c, a: h.a, u: h.u, l: { c, i, j, prev: h.l }, nl: h.nl + 1, ant: h.ant }); } } } }
    fins.sort((a, b) => b.s - a.s); return fins; }
  const lista = (u, r = []) => { for (; u; u = u.prev) if (u.t !== "+") r.unshift(u); return r; }, continuou = u => { for (; u; u = u.prev) if (u.t === "+") return true; return false; }, letrasDe = u => { const r = []; for (let l = u.l; l; l = l.prev) r.unshift(l); return r; };

  /** Le a tinta de uma linha da letra. op.continua: comeco da palavra que ficou aberta antes ("co-ra-"). op.contexto: a palavra anterior, ou "^" no comeco da letra.
      Devolve [{t, sep, ts, x0, x1, nota, outras}]; sep: " " fim de palavra, "-" continua na proxima nota, "" continua sem espaco escrito, "‿" elisao com a proxima. */
  let ultTs = null, ultQ = null; // a mesma tinta lida de novo, com outro contexto, nao refaz as letras
  function ler(ts, op = {}) {
    if (!W || !dados) return []; const q = ts === ultTs ? ultQ : preparar(ts); ultTs = ts; ultQ = q; if (!q) return []; const fins = buscar(q, op); if (!fins.length) return [];
    const L = lista(fins[0].u); let ini = 0; const r = [], segue = continuou(fins[0].u); r.pontos = fins[0].s; r.segue = segue; r.em = q.em; r.antes = q.antes; r.marcas = q.hifens + q.arcos;
    L.forEach((u, k) => { const ls = letrasDe(u), pd = q.P.slice(u.a, u.b), b = { x0: Math.min(...pd.map(p => p.b.x0)), x1: Math.max(...pd.map(p => p.b.x1)), y0: Math.min(...pd.map(p => p.b.y0)), y1: Math.max(...pd.map(p => p.b.y1)) };
      const m = ls.reduce((s, l) => s + letra(q, l.i, l.j).l[l.c] - K.beta, 0) / Math.max(1, ls.length); r.push({ t: u.t, sep: u.sep, ts: junta(pd), ...b, nota: Math.exp(m), v: q.F[u.b].v || "", hifen: !!q.F[u.b].h, _: { q, a: u.a, b: u.b, ls } });
      if (u.sep === " " || u.sep === "‿" || k === L.length - 1) { const w = r.slice(ini), nome = u.fim; if (nome && nome !== nome.toLowerCase() && !(segue && !ini)) w[0].t = w[0].t[0].toUpperCase() + w[0].t.slice(1); else if (w[0].t && !(op.prefixo && !ini) && grande(q, w[0]) && !(ini === 0 && segue)) w[0].t = w[0].t[0].toUpperCase() + w[0].t.slice(1); ini = r.length; } });
    for (const x of r) { const o = new Map(); const cas = s => x.t[0] !== x.t[0].toLowerCase() ? s[0].toUpperCase() + s.slice(1) : s; for (const f of fins.slice(0, 40)) for (const u of lista(f.u)) if (u.a === x._.a && u.b === x._.b && !o.has(cas(u.t))) o.set(cas(u.t), f.s - fins[0].s); const S = buscar(q, { de: x._.a, ate: x._.b, soSilaba: true, prefixo: x === r[0] ? op.prefixo : null }); if (S.length) for (const f of S.slice(0, 14)) { const t = cas(f.u.t); if (!o.has(t)) o.set(t, f.s - S[0].s - .8); }
      o.delete(x.t); x.outras = [...o].sort((a, b) => b[1] - a[1]).slice(0, 7).map(e => e[0]); const rasa = w => [...w.toLowerCase()].map(c => SEM[c] || c).join(""), rival = Math.max(-9, ...[...o].filter(e => rasa(e[0]) !== rasa(x.t)).map(e => e[1])); x.duvida = x.nota < .3 || rival > -.7; }
    return unidas(r); }
  /** Quem poe hifens na palavra e nao poe entre duas vogais quer as duas na mesma nota: Pie-do-so, e nao Pi-e-do-so. */
  function unidas(r) {
    const s = []; let ini = 0; for (let i = 0; i < r.length; i++) if (r[i].sep === " " || r[i].sep === "‿" || i === r.length - 1) { const w = r.slice(ini, i + 1), tem = w.some(x => x.hifen); ini = i + 1;
      for (const x of w) { const a = s.at(-1); if (tem && a && a !== s.fim && a.sep !== " " && a.sep !== "‿" && !a.hifen && x.x0 - a.x1 < .9 * (r.em || 1e9) && /[aeiouáéíóúâêôãõ]$/i.test(a.t) && /^[aeiouáéíóúâêôãõ]/i.test(x.t)) { const t = a.t; s[s.length - 1] = { ...x, t: t + x.t, ts: [...a.ts, ...x.ts], x0: Math.min(a.x0, x.x0), x1: Math.max(a.x1, x.x1), y0: Math.min(a.y0, x.y0), y1: Math.max(a.y1, x.y1), nota: Math.min(a.nota, x.nota), duvida: a.duvida || x.duvida, outras: [...x.outras.slice(0, 4).map(o => t + o), ...a.outras.slice(0, 3).map(o => o + x.t)], _: { ...x._, a: a._.a, ls: [...a._.ls, ...x._.ls] } }; } else s.push(x); }
      s.fim = s.at(-1); }
    delete s.fim; for (const k of ["pontos", "segue", "em", "antes", "marcas"]) s[k] = r[k]; return s; }
  /** A primeira letra e maiuscula? Pelas formas diferentes ou, nas iguais, pelo tamanho. */
  function grande(q, x) { const l = x._.ls[0], p = letra(q, l.i, l.j).p, c = SEM[l.c] || l.c, m = IX.get(c); if (m === undefined || m > 25 || (c === "l" && l.i)) return false; const h = i => { const P = q.P.slice(i.i, i.j).filter(p => !p.marca || p.b.y1 > q.topo); return P.length ? Math.max(...P.map(p => p.b.y1)) - Math.min(...P.map(p => p.b.y0)) : 0; }, baixas = x._.ls.slice(1).filter(l => /[aceimnorsuvxz]/.test(SEM[l.c] || l.c)).map(h);
    if (/[abdefghilmnqrt]/.test(c)) return p[m + 26] > 3 * p[m] && p[m + 26] > .4 && (!baixas.length || /[bdfhlt]/.test(c) || h(l) > 1.25 * med(baixas)); return baixas.length > 0 && h(l) > (l.i ? 2.4 : 1.6) * med(baixas) && p[m + 26] > .15; }
  /** Reparte a tinta de uma silaba pelas letras de um texto conhecido (para aprender com a correcao). */
  function alinhar(ts, txt) { if (!W) return []; const q = preparar(ts); if (!q) return []; q.F.forEach(f => { f.h = f.u = false; f.v = ""; }); const t = txt.toLowerCase().replace(/[^a-záàâãéêíóôõúç]/g, ""); if (!t) return []; montar(); const x = no(), y = desce(x, t); y.fim = t; let k = 1e7; const m = n => { n.id ||= ++k; n.f?.forEach(m); }; m(x); const f = buscar(q, { fixo: x })[0]; return f ? letrasDe(f.u).map((l, i) => ({ c: i === 0 && txt[0] !== txt[0].toLowerCase() && !SEM[l.c] ? l.c.toUpperCase() : l.c, ts: junta(q.P.slice(l.i, l.j)) })) : []; }
  /** lista: correcoes da pessoa, {c: "letra:a", ts}; palavras: as que ela ja escreveu a mao. */
  function ensinar(l, pal = [], viz = []) { exemplos = []; ultTs = null; if (W) for (const { c, ts, ok } of l) { if (!c.startsWith("letra:")) continue; const i = IX.get(c.slice(6)); if (i === undefined) continue; const { v } = R.votar(W, R.medidas(norma(ts))); exemplos.push({ c: i, v, n: Math.hypot(...v) || 1, k: ok ? K.conf : 1 }); } meusPares = new Set(viz); if (pal.join() !== minhas.join()) { minhas = [...pal]; raiz = null; } }
  const conhece = w => { montar(); let x = raiz; for (const c of silabas(w.toLowerCase()).join("-")) { x = x.f?.get(c); if (!x) return false; } return x.fim !== null && !!x.base; };
  /** Esta em alguma lista, inclusive no dicionario grande? */
  const existe = w => { montar(); let x = raiz; for (const c of silabas(w.toLowerCase()).join("-")) { x = x.f?.get(c); if (!x) return false; } return x.fim !== null; };
  return { K, CH, existe, alisa, silabas, conhece, palavras, dicionario, lingua, combina, carregar: p => { redes.push(R.montar(p)); W = redes[0]; }, ler, alinhar, ensinar, preparar, refaz: () => { raiz = null; } };
})();
if (typeof module !== "undefined") module.exports = Canto; if (typeof window !== "undefined") window.Canto = Canto;
