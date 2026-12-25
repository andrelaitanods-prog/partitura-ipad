/* Reconhecimento da escrita a mao. Recebe tracos ja medidos em espacos da pauta:
   x em espacos, y = 0 na linha de cima e 4 na de baixo. Devolve comandos musicais. */
"use strict";

const Tinta = (() => {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const caixa = ps => {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of ps) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  };
  const comp = ps => { let s = 0; for (let i = 1; i < ps.length; i++) s += dist(ps[i - 1], ps[i]); return s; };
  const juntar = cs => cs.reduce((a, c) => ({ x0: Math.min(a.x0, c.x0), x1: Math.max(a.x1, c.x1), y0: Math.min(a.y0, c.y0), y1: Math.max(a.y1, c.y1) }));
  const medir = b => ({ ...b, w: b.x1 - b.x0, h: b.y1 - b.y0, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2 });

  function reamostrar(ps, n) {
    const L = comp(ps); if (L < 1e-6) return Array(n).fill(ps[0]);
    const I = L / (n - 1), r = [ps[0]]; let D = 0, a = ps[0];
    for (let i = 1; i < ps.length;) {
      const d = dist(a, ps[i]);
      if (D + d >= I && d > 0) { const q = { x: a.x + (I - D) / d * (ps[i].x - a.x), y: a.y + (I - D) / d * (ps[i].y - a.y) }; r.push(q); a = q; D = 0; if (r.length === n) break; }
      else { D += d; a = ps[i]; i++; }
    }
    while (r.length < n) r.push(ps[ps.length - 1]);
    return r;
  }
  function inversoes(ps) {
    let n = 0, sinal = 0, ref = ps[0].x;
    for (const p of ps) { const d = p.x - ref; if (Math.abs(d) < 0.35) continue; const s = Math.sign(d); if (sinal && s !== sinal) n++; sinal = s; ref = p.x; }
    return n;
  }

  // ---------- reconhecedor $P (nuvem de pontos) ----------
  const N = 32;
  function nuvem(tracos) {
    const tot = tracos.reduce((s, t) => s + comp(t), 0) || 1;
    let ps = [];
    tracos.forEach(t => ps.push(...reamostrar(t, Math.max(2, Math.round(N * comp(t) / tot)))));
    while (ps.length > N) ps.splice(Math.floor(ps.length / 2), 1);
    while (ps.length < N) ps.push(ps[ps.length - 1]);
    const b = caixa(ps), e = Math.max(b.w, b.h) || 1;
    ps = ps.map(p => ({ x: (p.x - b.x0) / e, y: (p.y - b.y0) / e }));
    const cx = ps.reduce((s, p) => s + p.x, 0) / N, cy = ps.reduce((s, p) => s + p.y, 0) / N;
    return ps.map(p => ({ x: p.x - cx, y: p.y - cy }));
  }
  function distNuvem(a, b, ini) {
    const livre = Array(N).fill(true); let s = 0, i = ini;
    do {
      let m = Infinity, k = 0;
      for (let j = 0; j < N; j++) if (livre[j]) { const d = dist(a[i], b[j]); if (d < m) { m = d; k = j; } }
      livre[k] = false;
      s += (1 - ((i - ini + N) % N) / N) * m;
      i = (i + 1) % N;
    } while (i !== ini);
    return s;
  }
  function compararNuvens(a, b) { let m = Infinity; for (let i = 0; i < N; i += 5) m = Math.min(m, distNuvem(a, b, i), distNuvem(b, a, i)); return m; }

  const L = s => s.split("|").map(t => t.trim().split(" ").map(p => { const [x, y] = p.split(",").map(Number); return { x, y }; }));
  const arco = (cx, cy, rx, ry, a, b, n = 12) => Array.from({ length: n }, (_, i) => { const t = (a + (b - a) * i / (n - 1)) * Math.PI / 180; return `${cx + rx * Math.cos(t)},${cy + ry * Math.sin(t)}`; }).join(" ");
  const PADRAO = {
    sustenido: ["3,0 3,10|6,0 6,10|1,4 8,3|1,7 8,6"],
    bemol: ["0,0 0,10 3,8 4,6.4 3,5 0,6", "0,0 0,10|0,6 2,5 4,6 3,8 0,10", "0,0 0,10 0,6 2,5 4,6 3,8 0,10"],
    bequadro: ["0,0 0,7 4,6|0,3.5 4,2.5 4,10", "0,0 0,7|0,3.5 4,2.5|0,7 4,6|4,2.5 4,10", "0,0 0,7 4,6 4,10|0,3.5 4,2.5 4,6"],
    dobrado: ["0,0 5,5|5,0 0,5"],
    pausa4: ["1,0 4,3 1.5,5 4.5,8 2,7.5 1.5,9 3.5,11", "1,0 4,3 1.5,5 4.5,8 1.8,8 3,11", "1,0 4,3 1,5 4,8 1,11", "0,0 3,3 0,6 3,9"],
    pausa8: ["0.5,1 1.5,2 4,0.5 2,8", "1,0.6 0.3,1.2 1,1.8 2.5,1.6 4,0.4 2,8", "0,0 4,0 2,8"],
    pausa16: ["0.5,1 1.5,2 4,0.5 1.5,11|0,4.6 1,5.6 3,4.6", "0,0 4,0 1.5,11|0,4 3,4"],
    acento: ["0,0 6,2 0,4"], marcato: ["0,5 2,0 4,5"], arcoCima: ["0,0 2,5 4,0"], arcoBaixo: ["0,5 0,0 5,0 5,5"],
    fermata: [arco(5, 5, 5, 5, 180, 360) + "|4.8,4 5.2,4.2"],
    mais: ["0,3 6,3|3,0 3,6"]
  };
  let modelos = [];
  function carregar(extra) {
    modelos = [];
    for (const [nome, ls] of Object.entries(PADRAO)) for (const s of ls) modelos.push({ nome, nuvem: nuvem(L(s)) });
    for (const [nome, ls] of Object.entries(extra || {})) for (const t of ls) modelos.push({ nome, nuvem: nuvem(t), meu: true });
  }
  carregar({});
  function classificar(tracos, permitidos) {
    const c = nuvem(tracos); let m = { nome: null, d: Infinity };
    for (const x of modelos) if (permitidos.includes(x.nome)) { const d = compararNuvens(c, x.nuvem) * (x.meu ? 0.85 : 1); if (d < m.d) m = { nome: x.nome, d }; }
    return m;
  }

  // ---------- formas basicas ----------
  function reta(ps) { const L = comp(ps); return L ? dist(ps[0], ps[ps.length - 1]) / L : 0; }
  function ehHaste(ps) { const b = caixa(ps); return b.h > 1.7 && b.w < Math.max(0.55, b.h * 0.3) && reta(ps) > 0.88; }
  function ehHoriz(ps) { const b = caixa(ps); return b.w > 0.45 && b.h < b.w * 0.75 && reta(ps) > 0.92; }
  /** "cheia", "vazia" ou null */
  function cabeca(ps) {
    const b = caixa(ps), Lc = comp(ps);
    if (b.w < 0.4 || b.w > 2.4 || b.h > 1.9) return null;
    if (b.h < 0.3) return null;
    const volta = Math.PI * (b.w + b.h) / 2, abre = dist(ps[0], ps[ps.length - 1]);
    if (Lc > volta * 1.55) return "cheia";
    if (Lc > volta * 0.72 && abre < Math.max(b.w, b.h) * 0.42 && b.w > 0.55) return "vazia";
    if (reta(ps) > 0.8 && Lc < 1.9 && Lc > 0.5 && b.h > 0.3 && b.w / b.h < 2.6 && b.w > b.h * 0.75) return "cheia"; // risquinho inclinado
    return null;
  }
  /** Separa um traco unico em haste + resto, quando a pessoa nao levanta a caneta. */
  function separar(ps) {
    const r = reamostrar(ps, 72);
    const pref = v => {
      let k = 0;
      for (let i = 3; i < v.length; i++) {
        const t = v.slice(0, i + 1), dx = Math.abs(v[i].x - v[0].x), dy = Math.abs(v[i].y - v[0].y);
        if (dy > 0.3 && (dx > Math.max(0.3, dy * 0.28) || reta(t) < 0.955)) break;
        k = i;
      }
      return k;
    };
    const op = [];
    for (const v of [r, [...r].reverse()]) {
      const k = pref(v), haste = v.slice(0, k + 1), resto = v.slice(k);
      if (haste.length > 4 && caixa(haste).h > 1.7 && resto.length > 4 && comp(resto) > 0.5) op.push({ haste, resto });
    }
    return op.sort((a, b) => caixa(b.haste).h - caixa(a.haste).h)[0] || null;
  }

  const TIPO = ["quarter", "eighth", "16th", "32nd", "64th", "128th"];

  /** ctx.notas: [{id,x,y,x0,x1,pausa,tipo,hasteY,hasteX}] ja escritas, na mesma medida. */
  function reconhecer(tracos, ctx) {
    const cmds = [], notas = ctx.notas || [];
    let T = tracos.filter(t => t.length).map((ps, i) => ({ ps, i, b: caixa(ps) }));
    const usados = new Set();
    const usar = (...xs) => xs.forEach(x => usados.add(x.i));
    const livres = () => T.filter(t => !usados.has(t.i));

    // toque: seleciona a nota
    if (T.length === 1 && T[0].b.w < 0.4 && T[0].b.h < 0.4) {
      const alvo = notas.find(n => Math.abs(n.x - T[0].b.cx) < 0.75 && (n.pausa || Math.abs(n.y - T[0].b.cy) < 0.55));
      if (alvo) return { cmds: [{ tipo: "selecionar", id: alvo.id }], pendentes: [], estranhos: [] };
    }
    // rabisco por cima: apaga
    for (const t of T) if (t.b.w > 1.1 && inversoes(t.ps) >= 4) {
      const ids = notas.filter(n => n.x > t.b.x0 - 0.3 && n.x < t.b.x1 + 0.3 && (n.pausa || (n.y > t.b.y0 - 0.7 && n.y < t.b.y1 + 0.7) || (n.hasteY !== undefined && Math.min(n.y, n.hasteY) < t.b.cy && Math.max(n.y, n.hasteY) > t.b.cy))).map(n => n.id);
      if (ids.length) { cmds.push({ tipo: "apagar", ids }); usar(t); }
    }

    // sustenido: duas verticais proximas cruzadas por duas horizontais
    const acids = [];
    const vert = livres().filter(t => t.b.h > 1 && t.b.h < 4.2 && t.b.w < t.b.h * 0.45 && reta(t.ps) > 0.88);
    for (const a of vert) for (const b of vert) {
      if (a.i >= b.i || usados.has(a.i) || usados.has(b.i)) continue;
      const dx = Math.abs(a.b.cx - b.b.cx);
      if (dx < 0.15 || dx > 1.3 || Math.abs(a.b.cy - b.b.cy) > 1) continue;
      const u = medir(juntar([a.b, b.b]));
      const hs = livres().filter(t => t !== a && t !== b && ehHoriz(t.ps) && t.b.w < 2.8 && t.b.x0 < u.x0 + 0.3 && t.b.x1 > u.x1 - 0.3 && t.b.cy > u.y0 && t.b.cy < u.y1);
      if (hs.length >= 2) { usar(a, b, hs[0], hs[1]); acids.push({ alter: 1, b: medir(juntar([a.b, b.b, hs[0].b, hs[1].b])) }); }
    }
    // dobrado sustenido: dois riscos curtos em X
    const diag = livres().filter(t => t.b.w > 0.5 && t.b.w < 1.8 && t.b.h > 0.5 && t.b.h < 1.8 && reta(t.ps) > 0.92);
    const sobe = t => { const a = t.ps[0], b = t.ps[t.ps.length - 1]; return (b.x - a.x) * (b.y - a.y) < 0; };
    for (const a of diag) for (const b of diag) if (a.i < b.i && !usados.has(a.i) && !usados.has(b.i) && sobe(a) !== sobe(b) && Math.hypot(a.b.cx - b.b.cx, a.b.cy - b.b.cy) < 0.45) {
      usar(a, b); acids.push({ alter: 2, b: medir(juntar([a.b, b.b])) });
    }

    // cabecas, hastes e o que sobra
    const heads = [], hastes = [], soltos = [];
    const porCabeca = (t, tipo, b) => heads.push({ tipo, b, x: b.cx, y: b.cy, t });
    for (const t of livres()) {
      const { b, ps } = t;
      if (b.w < 0.42 && b.h < 0.42) { soltos.push({ ...t, ponto: true }); continue; }
      if (ehHaste(ps)) { hastes.push({ x: b.cx, y0: b.y0, y1: b.y1, t, n: 0 }); continue; }
      const c = cabeca(ps);
      if (c) { porCabeca(t, c, b); continue; }
      if (b.h > 1.9) {
        const s = separar(ps);
        if (s) {
          const hb = caixa(s.haste), rb = caixa(s.resto), haste = { x: hb.cx, y0: hb.y0, y1: hb.y1, t, n: 0 };
          let cr = cabeca(s.resto);
          const embaixo = rb.cy > hb.cy, direita = rb.cx > hb.cx;
          if (cr && !(embaixo && direita && cr === "vazia")) { // haste na esquerda subindo com bojo aberto = bemol
            hastes.push(haste); haste.junto = true; porCabeca(t, cr, rb); continue;
          }
          if (!cr && rb.w > 0.25 && rb.h < 3) { haste.bandeira = { ...t, ps: s.resto, b: rb }; hastes.push(haste); continue; }
        }
      }
      soltos.push(t);
    }

    // notas = haste + cabecas proximas
    const novas = [];
    for (const h of hastes) {
      h.heads = heads.filter(c => !c.haste && h.x > c.b.x0 - 0.45 && h.x < c.b.x1 + 0.45 && c.y > h.y0 - 0.8 && c.y < h.y1 + 0.8);
      h.heads.forEach(c => c.haste = h);
      if (!h.heads.length) continue;
      const ym = h.heads.reduce((s, c) => s + c.y, 0) / h.heads.length;
      h.ponta = Math.abs(ym - h.y0) > Math.abs(ym - h.y1) ? h.y0 : h.y1;
      novas.push(h);
      if (h.bandeira) { h.n++; }
    }
    // haste solta: completa uma nota ja escrita, ou sobra para os simbolos
    for (const h of hastes) if (!h.heads.length) {
      const alvo = notas.find(n => !n.pausa && h.x > n.x0 - 0.5 && h.x < n.x1 + 0.5 && n.y > h.y0 - 0.9 && n.y < h.y1 + 0.9);
      if (alvo && alvo.tipo === "whole") { cmds.push({ tipo: "valor", id: alvo.id, valor: "half" }); usar(h.t); }
      else soltos.push(h.t);
    }

    // barras e bandeirolas
    const resto = [];
    for (const t of soltos) {
      if (t.ponto) { resto.push(t); continue; }
      const reto = reta(t.ps) > 0.9 && t.b.h < Math.max(0.6, t.b.w * 0.8);
      const tocadas = novas.filter(h => h.x > t.b.x0 - 0.45 && h.x < t.b.x1 + 0.45 && t.b.y0 < h.ponta + 2 && t.b.y1 > h.ponta - 2
        && !h.heads.some(c => Math.abs(c.y - t.b.cy) < 0.7));
      if (reto && tocadas.length >= 2) { tocadas.forEach(h => { h.n++; h.barra = true; }); continue; }
      if (tocadas.length && t.b.w < 2.4 && t.b.h < 3) {
        const h = tocadas.reduce((a, b) => Math.abs(b.x - t.b.x0) < Math.abs(a.x - t.b.x0) ? b : a);
        if (t.ps.some(p => Math.abs(p.x - h.x) < 0.45)) { h.n++; continue; }
      }
      // bandeirola numa nota ja escrita
      const velha = notas.find(n => n.hasteX !== undefined && Math.abs(n.hasteY - t.b.cy) < 1.6 && t.ps.some(p => Math.abs(p.x - n.hasteX) < 0.4) && t.b.x0 > n.hasteX - 0.5 && t.b.w < 2 && t.b.w > 0.3);
      const k = velha ? TIPO.indexOf(velha.tipo) : -1;
      if (velha && k >= 0 && k < 5) { cmds.push({ tipo: "valor", id: velha.id, valor: TIPO[k + 1] }); continue; }
      resto.push(t);
    }

    const saida = [];
    for (const h of novas) {
      const vazia = h.heads.some(c => c.tipo === "vazia") && !h.n;
      saida.push({ tipo: "nota", x: h.heads.reduce((s, c) => s + c.x, 0) / h.heads.length, cabecas: h.heads.map(c => ({ y: c.y, x: c.x })), valor: vazia ? "half" : TIPO[Math.min(h.n, 5)], pontos: 0 });
    }
    const pendentes = [];
    for (const c of heads) if (!c.haste) {
      if (c.tipo === "cheia") {
        // retangulo achatado colado na linha: pausa de minima ou semibreve
        if (c.b.w > c.b.h * 1.7 && c.b.w > 0.9 && c.b.cy > 0.9 && c.b.cy < 2.05) saida.push({ tipo: "pausa", x: c.x, valor: c.b.cy < 1.5 ? "whole" : "half", pontos: 0 });
        else pendentes.push(c.t);
      } else {
        const j = saida.find(n => n.valor === "whole" && n.tipo === "nota" && Math.abs(n.x - c.x) < 0.7);
        if (j) j.cabecas.push({ y: c.y, x: c.x });
        else saida.push({ tipo: "nota", x: c.x, cabecas: [{ y: c.y, x: c.x }], valor: "whole", pontos: 0 });
      }
    }

    const cabecasTodas = () => [...saida.filter(n => n.tipo === "nota").flatMap(n => n.cabecas.map(c => ({ x: c.x, y: c.y, x1: c.x + 0.6, nova: n, c }))),
      ...notas.filter(n => !n.pausa).map(n => ({ x: n.x, y: n.y, x1: n.x1, id: n.id }))];
    const pausasTodas = () => [...saida.filter(n => n.tipo === "pausa").map(n => ({ x: n.x, y: 2, nova: n })), ...notas.filter(n => n.pausa).map(n => ({ x: n.x, y: 2, id: n.id }))];

    // junta tracos vizinhos em simbolos
    const pontos = resto.filter(t => t.ponto), formas = resto.filter(t => !t.ponto), grupos = [];
    for (const t of formas) {
      const perto = grupos.filter(g => t.b.x0 < g.b.x1 + 0.25 && t.b.x1 > g.b.x0 - 0.25 && t.b.y0 < g.b.y1 + 0.25 && t.b.y1 > g.b.y0 - 0.25);
      const g = { ts: [t], b: t.b };
      for (const p of perto) { g.ts.push(...p.ts); g.b = juntar([g.b, p.b]); grupos.splice(grupos.indexOf(p), 1); }
      grupos.push(g);
    }
    const estranhos = [];
    for (const g of grupos) {
      const b = medir(g.b), ps = g.ts[0].ps, um = g.ts.length === 1;
      const todas = cabecasTodas();
      // arco largo: ligadura
      if (um && b.w > 1.9 && b.h < b.w * 0.6 && reta(ps) > 0.55 && inversoes(ps) === 0) {
        const perto = x => todas.filter(c => Math.abs(c.x - x) < 1.6 && Math.abs(c.y - b.cy) < 5).sort((a, c) => Math.abs(a.x - x) - Math.abs(c.x - x))[0];
        const e = perto(b.x0), d = perto(b.x1);
        if (e && d && e !== d && Math.abs(e.x - d.x) > 0.8) { cmds.push({ tipo: "ligadura", de: e, ate: d }); continue; }
        const acima = todas.find(c => Math.abs(c.x - b.cx) < 0.9);
        if (!(acima && b.w < 2.6)) { if (Math.abs(b.cy - 2) > 2.3 && reta(ps) > 0.95) continue; estranhos.push(...g.ts); continue; }
      }
      // linha suplementar: nao significa nada sozinha
      const alinhada = todas.filter(c => Math.abs(c.x - b.cx) < 0.9);
      if (um && ehHoriz(ps) && b.h < 0.45) {
        const dist0 = Math.min(...alinhada.map(c => Math.abs(c.y - b.cy)), 99);
        if ((b.cy < -0.5 || b.cy > 4.5) && dist0 < 0.75) continue;
        if (alinhada.length && dist0 < 3.5) { cmds.push({ tipo: "artic", alvo: alinhada.sort((a, c) => Math.abs(a.y - b.cy) - Math.abs(c.y - b.cy))[0], nome: "tenuto" }); continue; }
        if (b.cy < -0.5 || b.cy > 4.5) continue;
      }
      const direita = todas.filter(c => c.x > b.x1 - 0.2 && c.x - b.x1 < 2.6 && Math.abs(c.y - (b.y1 - b.h * 0.35)) < 1.6);
      const opcoes = [];
      const tracosG = g.ts.map(t => t.ps);
      if (direita.length || !alinhada.length) opcoes.push("sustenido", "bemol", "bequadro");
      if (!alinhada.length && b.cy > -0.5 && b.cy < 4.5 && b.h > 1) { if (um) opcoes.push("pausa4", "pausa8"); opcoes.push("pausa16"); }
      if (alinhada.length) opcoes.push("acento", "marcato", "arcoCima", "arcoBaixo", "fermata", "mais");
      const r = classificar(tracosG, opcoes);
      if (!r.nome || r.d > 4.6) { estranhos.push(...g.ts); continue; }
      if (["sustenido", "bemol", "bequadro"].includes(r.nome)) acids.push({ alter: { sustenido: 1, bemol: -1, bequadro: 0 }[r.nome], b, ts: g.ts });
      else if (r.nome.startsWith("pausa")) saida.push({ tipo: "pausa", x: b.cx, valor: { pausa4: "quarter", pausa8: "eighth", pausa16: "16th" }[r.nome], pontos: 0 });
      else cmds.push({ tipo: "artic", alvo: alinhada.sort((a, c) => Math.abs(a.y - b.cy) - Math.abs(c.y - b.cy))[0], nome: { acento: "accent", marcato: "strong-accent", arcoCima: "up-bow", arcoBaixo: "down-bow", fermata: "fermata", mais: "stopped" }[r.nome] });
    }
    // acidentes: vao para a cabeca a direita; se ainda nao existe, esperam
    acids.sort((a, b) => b.b.cx - a.b.cx);
    for (const a of acids) {
      const yc = a.alter === -1 ? a.b.y1 - 0.55 : a.b.cy;
      const alvo = cabecasTodas().filter(c => c.x > a.b.cx + 0.3 && c.x - a.b.x1 < 2.6 && Math.abs(c.y - yc) < 1.1 && !(c.c && c.c.alter !== undefined))
        .sort((p, q) => (Math.abs(p.y - yc) * 2 + p.x) - (Math.abs(q.y - yc) * 2 + q.x))[0];
      if (!alvo) { pendentes.push(...tracosNaCaixa(T, a.b)); continue; }
      if (alvo.c) alvo.c.alter = a.alter; else cmds.push({ tipo: "acid", id: alvo.id, alter: a.alter });
    }
    // pontos
    for (const t of pontos) {
      const todas = [...cabecasTodas(), ...pausasTodas()];
      const lado = todas.filter(c => t.b.cx - c.x > 0.6 && t.b.cx - c.x < 2.3 && Math.abs(c.y - t.b.cy) < 0.9).sort((a, c) => c.x - a.x)[0];
      if (lado) { if (lado.nova) lado.nova.pontos++; else cmds.push({ tipo: "ponto", id: lado.id }); continue; }
      const v = cabecasTodas().filter(c => Math.abs(c.x - t.b.cx) < 0.85 && Math.abs(c.y - t.b.cy) > 0.6 && Math.abs(c.y - t.b.cy) < 3).sort((a, c) => Math.abs(a.y - t.b.cy) - Math.abs(c.y - t.b.cy))[0];
      if (v) cmds.push({ tipo: "artic", alvo: v, nome: "staccato" }); else estranhos.push(t);
    }
    saida.sort((a, b) => a.x - b.x);
    return { cmds: [...saida, ...cmds], pendentes: [...new Set(pendentes.map(t => t.i))].map(i => tracos[i]), estranhos: estranhos.map(t => tracos[t.i]) };
  }
  const tracosNaCaixa = (T, b) => T.filter(t => t.b.cx >= b.x0 - 0.05 && t.b.cx <= b.x1 + 0.05 && t.b.cy >= b.y0 - 0.05 && t.b.cy <= b.y1 + 0.05);

  return { reconhecer, carregar, classificar, PADRAO, caixa };
})();
if (typeof module !== "undefined") module.exports = Tinta;
if (typeof window !== "undefined") window.Tinta = Tinta;
