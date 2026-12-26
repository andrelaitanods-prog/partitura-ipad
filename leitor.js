/* Le um compasso inteiro de tinta: agrupa os tracos em simbolos (rede.js), acha barras e cabecas,
   e usa a soma dos tempos para decidir as notas duvidosas. y = 0 na linha de cima da pauta, 4 na de baixo. */
"use strict";
const Leitor = (() => {
  const R = typeof Rede !== "undefined" ? Rede : require("./rede.js"), cx = R.caixa, C = Object.fromEntries(R.CLASSES.map((c, i) => [c, i]));
  const NOTAS = ["quarter", "half", "eighth", "16th", "32nd", "64th"], NIVEL = ["quarter", "eighth", "16th", "32nd", "64th"], PAUSAS = { pausa4: "quarter", pausa8: "eighth", pausa16: "16th", pausa32: "32nd" };
  const Q = { whole: 4, half: 2, quarter: 1, eighth: .5, "16th": .25, "32nd": .125, "64th": .0625 };
  const comp = t => { let L = 0; for (let i = 1; i < t.length; i++) L += Math.hypot(t[i].x - t[i - 1].x, t[i].y - t[i - 1].y); return L; };
  const reta = t => { const L = comp(t); return L ? Math.hypot(t[t.length - 1].x - t[0].x, t[t.length - 1].y - t[0].y) / L : 0; };
  function passoFixo(t, d = .12) { const r = [t[0]]; for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i], L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(L / d); for (let k = 1; k <= n; k++) r.push({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n }); } return r; }
  /** O Safari pode entregar pontos do Pencil repetidos ou fora de ordem: o desenho parece certo, mas o traco vai e volta.
      Se seguir sempre o ponto mais proximo encurta muito o caminho, essa e a ordem verdadeira. */
  function endireitar(t, jan = 16) {
    if (t.length < 5) return t; const u = []; for (const p of t) if (!u.slice(-jan * 2).some(q => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 1e-6)) u.push(p); // repetidos
    if (u.length < 5) return u; const r = [], f = u.slice(0, jan); let i = f.length;
    // o comeco e a ponta do primeiro lote, a que fica mais longe do resto do traco
    let a = f[0]; const alvo = u[Math.min(u.length - 1, jan * 2)]; if (u.length > jan) for (const p of f) if (Math.hypot(p.x - alvo.x, p.y - alvo.y) > Math.hypot(a.x - alvo.x, a.y - alvo.y) * 1.02) a = p;
    if (u.length <= jan) { let m = -1; for (const p of f) for (const q of f) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d > m) { m = d; a = f.indexOf(p) < f.indexOf(q) ? p : q; } } }
    f.splice(f.indexOf(a), 1); r.push(a);
    while (f.length) { if (i < u.length) f.push(u[i++]); let k = 0, d = 1e9; f.forEach((p, j) => { const e = Math.hypot(p.x - a.x, p.y - a.y); if (e < d) { d = e; k = j; } }); a = f.splice(k, 1)[0]; r.push(a); }
    if (comp(t) < comp(r) * 1.45) return t;
    // Uma cabeca rabiscada tambem vai e volta. So e desordem se o resultado virar uma linha lisa, sem saltos nem quinas.
    const q = passoFixo(r, .12); let quinas = 0; for (let i = 2; i < q.length - 2; i++) { const ax = q[i].x - q[i - 2].x, ay = q[i].y - q[i - 2].y, bx = q[i + 2].x - q[i].x, by = q[i + 2].y - q[i].y; if (ax * bx + ay * by < .1 * Math.hypot(ax, ay) * Math.hypot(bx, by)) quinas++; }
    const passos = r.slice(1).map((p, i) => Math.hypot(p.x - r[i].x, p.y - r[i].y)), m = [...passos].sort((x, y) => x - y)[passos.length >> 1];
    return quinas > Math.max(2, q.length * .06) || Math.max(...passos) > Math.max(.45, m * 5) ? t : r;
  }
  /** Tira o tremor e o degrau dos pixels sem encolher as pontas. */
  function alisar(t) {
    if (t.length < 4) return t; const r = passoFixo(t, .06), n = 3; return r.map((p, i) => { const k = Math.min(n, i, r.length - 1 - i); let x = 0, y = 0; for (let j = i - k; j <= i + k; j++) { x += r[j].x; y += r[j].y; } return { x: x / (2 * k + 1), y: y / (2 * k + 1) }; }).filter((p, i, l) => i % 2 === 0 || i === l.length - 1);
  }
  function inversoes(t) { let n = 0, s = 0, ref = t[0].x; for (const p of t) { const d = p.x - ref; if (Math.abs(d) < .35) continue; const k = Math.sign(d); if (s && k !== s) n++; s = k; ref = p.x; } return n; }
  /** Maior pedaco quase reto e vertical (ou horizontal, com deitado) do traco. */
  function trecho(t, deitado) {
    let m = null; const A = deitado ? "y" : "x", B = deitado ? "x" : "y", incl = deitado ? .55 : .42;
    for (let i = 0; i < t.length - 2; i++) for (let j = t.length - 1; j > i + 2; j--) {
      const db = Math.abs(t[j][B] - t[i][B]);
      if (db < 1.1 || (m && db <= m.L)) continue;
      if (Math.abs(t[j][A] - t[i][A]) > incl * db + .12) continue;
      let ok = true; const s = Math.sign(t[j][B] - t[i][B]); let topo = t[i][B] * s;
      for (let k = i + 1; k <= j; k++) { const u = (t[k][B] - t[i][B]) / (t[j][B] - t[i][B] || 1), v = t[i][A] + (t[j][A] - t[i][A]) * u; if (Math.abs(t[k][A] - v) > .2 + .06 * db || t[k][B] * s < topo - .25) { ok = false; break; } topo = Math.max(topo, t[k][B] * s); }
      if (ok) m = { i, j, L: db };
    }
    return m;
  }
  const memoH = new WeakMap(), haste = t => { if (!memoH.has(t)) memoH.set(t, haste0(t)); return memoH.get(t); };
  function haste0(t) { const m = trecho(t); if (!m) return null; const a = t[m.i], b = t[m.j], [c, d] = a.y < b.y ? [a, b] : [b, a]; return { x0: c.x, y0: c.y, x1: d.x, y1: d.y, L: m.L, i: m.i, j: m.j, x: (c.x + d.x) / 2 }; }

  // ---------- barras de colcheia ----------
  function acharBarras(ts) {
    // haste-barra-haste num traco so: corta nos cantos
    const partes = [];
    for (const t of ts) {
      const b = cx([t]); let feito = false;
      if (b.w > 1.4 && b.h > 1.6) {
        const m = trecho(t, true);
        if (m && m.L > 1.3) {
          const a = t.slice(0, m.i + 1), z = t.slice(m.j), va = a.length > 3 && haste(a), vz = z.length > 3 && haste(z), y = (t[m.i].y + t[m.j].y) / 2;
          const ponta = v => v && v.L > 1.4 && Math.min(Math.abs(v.y0 - y), Math.abs(v.y1 - y)) < 1;
          if (ponta(va) && ponta(vz) || (ponta(va) || ponta(vz)) && m.L > 1.7 && ts.length > 1) { if (a.length > 2 && comp(a) > .3) partes.push({ t: a, o: t }); partes.push({ t: t.slice(m.i, m.j + 1), o: t, barra: true }); if (z.length > 2 && comp(z) > .3) partes.push({ t: z, o: t }); feito = true; }
        }
      }
      if (!feito) partes.push({ t, o: t });
    }
    partes.forEach(p => { p.b = cx([p.t]); p.h = haste(p.t); if (p.h && p.h.L < 1.6) p.h = null; });
    const hs = partes.filter(p => p.h && !p.barra), barras = [];
    for (const p of partes) {
      const { b, t } = p; if (b.w < 1.1 || (!p.barra && (b.h > b.w * .85 + .3 || reta(t) < .8))) continue;
      const em = x => { let m = t[0]; for (const q of t) if (Math.abs(q.x - x) < Math.abs(m.x - x)) m = q; return m.y; };
      const toca = hs.filter(q => q !== p).map(q => { const h = q.h, sobe = Math.abs(em(h.x0) - h.y0) < Math.abs(em(h.x1) - h.y1), x = sobe ? h.x0 : h.x1, y = sobe ? h.y0 : h.y1; return { q, x, sobe, d: Math.abs(em(x) - y), dx: Math.max(0, b.x0 - x, x - b.x1) }; })
        .filter(z => z.dx < .6 && z.d < Math.min(1.6, z.q.h.L * .52));
      const lado = toca.filter(z => z.sobe).length * 2 >= toca.length, us = toca.filter(z => z.sobe === lado).sort((a, z) => a.x - z.x);
      if (us.length >= 2 && us[us.length - 1].x - us[0].x > 1.05) { p.barra = true; barras.push({ p, us, sobe: lado }); } else if (p.barra) p.barra = false;
    }
    // segunda barra: paralela a uma ja achada, um pouco mais perto da cabeca
    for (const { us, sobe } of [...barras]) for (const p of partes) {
      const { b, t } = p; if (p.barra || b.w < 1.1 || b.h > b.w * .6 + .35 || reta(t) < .8) continue;
      const em = x => { let m = t[0]; for (const q of t) if (Math.abs(q.x - x) < Math.abs(m.x - x)) m = q; return m.y; };
      const vs = us.filter(u => u.q !== p && Math.max(0, b.x0 - u.x, u.x - b.x1) < .6 && (u.sobe ? em(u.x) - u.q.h.y0 : u.q.h.y1 - em(u.x)) < u.q.h.L * .72 && (u.sobe ? em(u.x) - u.q.h.y0 : u.q.h.y1 - em(u.x)) > -1.3);
      if (vs.length >= 2) { p.barra = true; barras.push({ p, us: vs, sobe }); }
    }
    barras.forEach(({ us }) => { const g = us.map(u => u.q.grupo).find(Boolean) || {}; us.forEach(u => u.q.grupo = g); });
    for (const { p, us, sobe } of barras) for (const { q } of us) { q.nivel = (q.nivel || 0) + 1; q.ponta = sobe ? "cima" : "baixo"; }
    // meia barra (colcheia pontuada + semicolcheia)
    for (const p of partes) if (!p.barra && p.b.w > .3 && p.b.w < 2 && p.b.h < .8 && reta(p.t) > .85) {
      const q = hs.find(q => q !== p && q.nivel && Math.max(0, p.b.x0 - q.h.x, q.h.x - p.b.x1) < .45 && Math.abs(p.b.cy - (q.ponta === "cima" ? q.h.y0 : q.h.y1)) < 1.5); if (q) { q.nivel++; p.barra = true; }
    }
    return partes;
  }

  // ---------- agrupamento ----------
  const perto = (a, b) => { const dx = Math.max(0, a.b.x0 - b.b.x1, b.b.x0 - a.b.x1), dy = Math.max(0, a.b.y0 - b.b.y1, b.b.y0 - a.b.y1); if (dx > .95 || dy > .95) return 9; let m = 9; for (const p of a.t) for (const q of b.t) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < m) m = d; } return m; };
  const lp = p => -Math.log(Math.max(p, 1e-4));
  function custo(g, r) { // menor custo de explicar o grupo com uma classe
    const b = g.b, n = g.is.length; let m = { k: 9e9 };
    const nivel = Math.max(0, ...g.ps.map(p => p.nivel || 0)), pn = NOTAS.reduce((s, c) => s + r.p[C[c]], 0);
    for (let c = 0; c < r.p.length; c++) {
      const nome = R.CLASSES[c]; let k = lp(nivel && c < 6 ? pn / 6 * (c === 0 ? 6 : 1) : r.p[c]) + .8;
      if (nome === "lixo") k += 2.6 * n; else if (nome === "haste") k += nivel ? 6 : 1.8; else if (nome === "cheia") k += 1.6;
      else if (nivel && c > 5) k += 4;
      if (nome.startsWith("pausa")) k += Math.max(0, Math.abs(b.cy - 2) - 1.2) * 1.3 + Math.max(0, .8 - b.h) * (nome === "pausaBloco" ? 0 : 3);
      if (nome === "ponto" && Math.max(b.w, b.h) > .7) k += 3 * (Math.max(b.w, b.h) - .7); if (c > 5 && nome !== "ponto" && Math.max(b.w, b.h) < .3) k += 4; if (c < 6 && b.h < 1.7) k += (1.7 - b.h) * 3;
      if (n > 1 && ["arco", "traco", "haste", "ponto"].includes(nome)) k += 1.5;
      if (k < m.k) m = { k, c, nome };
    }
    return m;
  }
  /** Um traco sozinho que ja e uma cabeca de nota: volta fechada, do tamanho de um espaco. */
  function bola(p) {
    if (p.nivel || p.t.length < 5) return false; const { b, t } = p; if (b.w < .4 || b.w > 1.8 || b.h < .4 || b.h > 1.5 || haste(t)) return false;
    if (Math.hypot(t[0].x - t.at(-1).x, t[0].y - t.at(-1).y) > .5 * Math.max(b.w, b.h) && comp(t) < 2.3 * (b.w + b.h)) return false;
    const q = R.classificar([t]).p; return q[C.aberta] + q[C.cheia] + q[C.pausaBloco] * .6 + q[C.ponto] > .5;
  }
  /** Duas cabecas uma em cima da outra, sem haste no grupo, sao duas notas e nunca um desenho so. */
  const pilha = ps => { const l = ps.filter(p => p.bola); return l.length > 1 && l.some(a => l.some(b => b.b.cy - a.b.cy > .55 && Math.abs(a.b.cx - b.b.cx) < .8)) && !ps.some(p => !p.bola && haste(p.t)); };
  function agrupar(ps, espiar) {
    for (const p of ps) p.bola = bola(p);
    const N = ps.length, viz = ps.map(() => []); for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (perto(ps[i], ps[j]) < .95) { viz[i].push(j); viz[j].push(i); }
    const cand = ps.map((p, i) => {
      const vistos = new Set(), lista = [], fila = [[i]];
      while (fila.length && lista.length < 90) {
        const is = fila.shift(), k = is.join(); if (vistos.has(k)) continue; vistos.add(k);
        const g = { is, ps: is.map(j => ps[j]) }; g.b = cx(g.ps.map(q => q.t)); if (is.length > 1 && (g.b.w > 3.6 || g.b.h > 8 || g.ps.filter(q => q.nivel).length > 1)) continue;
        const junta = is.length > 1 && pilha(g.ps);
        if (!junta) lista.push(g); if (is.length < 6) for (const j of new Set(is.flatMap(a => viz[a]))) if (j > i && !is.includes(j)) fila.push([...is, j].sort((a, b) => a - b));
      }
      for (const g of lista) { g.r = R.classificar(g.ps.map(q => q.t)); g.m = custo(g, g.r);
        if (g.is.length > 1) for (const q of g.ps) if (Math.max(q.b.w, q.b.h) < .5 && Math.min(...g.ps.filter(z => z !== q).map(z => perto(q, z))) > .28) g.m = { ...g.m, k: g.m.k + 2.6 };  }
      return lista;
    });
    if (espiar) return cand;
    const memo = new Map();
    const res = usado => { // cobre sempre o primeiro traco livre
      let i = 0; while (i < N && usado[i] === "1") i++; if (i === N) return { k: 0, gs: null }; if (memo.has(usado)) return memo.get(usado);
      let m = { k: 1e9 };
      for (const g of cand[i]) { if (g.is.some(j => usado[j] === "1")) continue; if (g.m.k >= m.k) continue; const u = usado.split(""); g.is.forEach(j => u[j] = "1"); const z = res(u.join("")); if (z.k + g.m.k < m.k) m = { k: z.k + g.m.k, g, gs: z }; }
      memo.set(usado, m); return m;
    };
    const r = []; let z = res("0".repeat(N)); while (z && z.g) { r.push(z.g); z = z.gs; } return r;
  }

  // ---------- onde esta a cabeca ----------
  function cabecas(g) {
    let h = null, dono = null; for (const p of g.ps) { const q = haste(p.t); if (q && (!h || q.L > h.L)) { h = q; dono = p; } }
    const pecas = [], por = t => { if (t.length < 2 && g.ps.length > 1) return; const b = cx([t]); if (b.h > 2.1 || b.w > 3) return; const { p } = R.classificar([t]); pecas.push({ b, ph: p[C.cheia] + p[C.aberta] + p[C.ponto] + p[C.pausaBloco] * .6 }); };
    for (const p of g.ps) if (p !== dono) por(p.t);
    if (!h) { const b = cx(g.ps.map(p => p.t)); return { h: null, cs: [{ x: b.cx, y: b.cy }] }; }
    // A cabeca vai ate a quina onde o traco vira haste, nao so ate onde a haste ja esta reta.
    const quina = (t, i, j) => { const a = t[0], z = t[j], L = Math.hypot(z.x - a.x, z.y - a.y) || 1; let c = i, m = -1; for (let k = i; k <= i + (j - i) * .35; k++) { const d = Math.abs((z.x - a.x) * (t[k].y - a.y) - (z.y - a.y) * (t[k].x - a.x)) / L; if (d > m + .02) { m = d; c = k; } } return t.slice(0, c + 1); };
    const vira = [...dono.t].reverse(), nn = vira.length - 1;
    for (const [t, c] of [[dono.t.slice(0, h.i + 1), () => quina(dono.t, h.i, h.j)], [dono.t.slice(h.j), () => quina(vira, nn - h.j, nn - h.i)]]) if (comp(t) > .3) { const q = c(); if (comp(q) > .45) por(q); }
    const nota = (q, cima) => { const y = cima ? h.y0 : h.y1, x = cima ? h.x0 : h.x1, d = Math.max(0, Math.abs(q.b.cy - y) - .5); if (d > 1.3) return 0; const lado = (cima ? q.b.cx - x : x - q.b.cx); return q.ph + .3 * Math.max(-1, Math.min(1, lado * 2)) - d * .35 + .05; };
    const melhor = cima => Math.max(0, ...pecas.map(q => nota(q, cima)));
    const ponta = g.ps.find(p => p.ponta)?.ponta, cima = ponta ? ponta === "baixo" : melhor(true) > melhor(false);
    const y = cima ? h.y0 : h.y1, lista = pecas.map(q => ({ q, n: nota(q, cima) })).sort((a, b) => b.n - a.n), cs = [];
    lista.forEach(({ q, n }, i) => {
      const noFim = Math.abs(q.b.cy - y) < 1.5; if (i > 0 && g.m && !["quarter", "half"].includes(g.m.nome) && (Math.abs(q.b.cy - y) > h.L * .45 || (!cima && q.b.cx > h.x + .3))) return; // bandeirola nao e nota do acorde
      if (!(i === 0 && n > .1) && !(q.ph > .55 && (noFim || q.b.w > .5) && q.b.h > .15 && q.b.w > .4)) return;
      const j = cs.find(c => Math.abs(c.b.cy - q.b.cy) < (q.ph > .6 && c.ph > .6 && Math.min(q.b.w, c.b.w) > .7 && Math.min(q.b.h, c.b.h) > .6 ? .5 : .6) && Math.abs(c.b.cx - q.b.cx) < (Math.abs(c.b.cy - q.b.cy) > .3 && q.ph > .8 && c.ph > .8 && q.b.w > .7 && c.b.w > .7 ? .6 : 1)); if (j) { const u = { x0: Math.min(j.b.x0, q.b.x0), x1: Math.max(j.b.x1, q.b.x1), y0: Math.min(j.b.y0, q.b.y0), y1: Math.max(j.b.y1, q.b.y1) }; j.b = { ...u, cx: (u.x0 + u.x1) / 2, cy: (u.y0 + u.y1) / 2 }; } else cs.push({ b: q.b, ph: q.ph });
    });
    if (!cs.length) cs.push({ b: { cx: cima ? h.x0 : h.x1, cy: y } });
    return { h, cima, cs: cs.map(c => ({ x: c.b.cx, y: c.b.cy })) };
  }

  /** Cabecas a mais presas na haste: tira do grupo antes de decidir o valor, senao parecem bandeirola. */
  function acorde(g) {
    if (g.ps.length < 2) return null; let h = null, dono = null; for (const p of g.ps) { const q = haste(p.t); if (q && (!h || q.L > h.L)) { h = q; dono = p; } } if (!h || h.L < 1.6) return null;
    const c0 = cabecas(g), cs = c0.cs[0], fim = c0.cima ? h.y1 : h.y0, ex = [];
    for (const p of g.ps) { if (p === dono || p.nivel) continue; const b = p.b; if (b.w < .45 || b.w > 2.3 || b.h < .28 || b.h > 1.7 || b.cy < h.y0 - 1 || b.cy > h.y1 + 1 || Math.abs(b.cx - h.x) > 1.4) continue;
      if (Math.abs(b.cy - cs.y) < .45 && Math.abs(b.cx - cs.x) < .7) continue; const t = p.t, L = comp(t), fecha = Math.hypot(t[0].x - t.at(-1).x, t[0].y - t.at(-1).y) < .45 * Math.max(b.w, b.h) || L > 2.3 * (b.w + b.h); if (!fecha) continue; const q = R.classificar([t]).p, ph = q[C.cheia] + q[C.aberta] + q[C.pausaBloco] * .6; if (ph > (Math.abs(b.cy - fim) < .9 ? .9 : .5)) ex.push(p); }
    if (!ex.length) return null; const ps = g.ps.filter(p => !ex.includes(p)), r = R.classificar(ps.map(p => p.t)), s = NOTAS.reduce((s, c) => s + r.p[C[c]], 0); if (s < .5) return null;
    return { ps, r, ex: ex.map(p => ({ x: p.b.cx, y: p.b.cy })) };
  }
  /** Notas desenhadas uma em cima da outra sao um acorde, cada uma com a sua haste ou nao. */
  function empilhar(saida) {
    for (let i = 0; i < saida.length; i++) for (let j = i + 1; j < saida.length; j++) {
      const a = saida[i], b = saida[j]; if (a.tipo !== "nota" || b.tipo !== "nota") continue; const inteiras = a.semHaste && b.semHaste, junta = a.cabecas.some(p => b.cabecas.some(q => { const dx = Math.abs(p.x - q.x), dy = Math.abs(p.y - q.y); return dx < (a.grupo || b.grupo ? .55 : .95) || (dx < .9 && dy > .85) || (dx < 1.3 && dy > .25 && dy < .8 && ((!a.h && !a.semHaste && b.h) || (!b.h && !b.semHaste && a.h))) || (inteiras && dx < 1.4 && dy > .3 && dy < .8); }));
      if (!junta || (a.grupo && b.grupo) || (a.h && b.h && Math.abs(a.h.x - b.h.x) > (a.grupo || b.grupo ? .5 : 2.6))) continue;
      const m = a.semHaste && !b.semHaste ? b : !a.semHaste && b.semHaste ? a : a.grupo ? a : b.grupo ? b : (a.h?.L || 0) >= (b.h?.L || 0) ? a : b, o = m === a ? b : a;
      if (!m.grupo && !m.semHaste && !o.semHaste) { const op = {}; for (const k of new Set([...Object.keys(m.op), ...Object.keys(o.op)])) op[k] = ((m.op[k] ?? 6) + (o.op[k] ?? 6)) / 2; m.op = op; } else if (o.semHaste && !m.semHaste && !m.grupo && m.op.half !== undefined) m.op = { ...m.op, half: Math.max(0, m.op.half - 1.5) };
      for (const c of o.cabecas) if (!m.cabecas.some(q => Math.abs(q.y - c.y) < .3 && Math.abs(q.x - c.x) < .8)) m.cabecas.push(c); if (o.h && m.h) m.h = { ...m.h, y0: Math.min(m.h.y0, o.h.y0), y1: Math.max(m.h.y1, o.h.y1) }; m.tr.push(...o.tr); m.pontos = Math.max(m.pontos, o.pontos); m.incerta = m.incerta && o.incerta;
      saida.splice(saida.indexOf(o), 1); i = -1; break;
    }
  }
  /** Numero 3 de quialtera: dois bojos para a direita, de cima para baixo. */
  function ehTres(t) {
    const b = cx([t]); if (b.h < .5 || b.h > 2.2 || b.w < .22 || b.w > 1.6 || b.w > b.h * 1.5) return false; const n = t.length, lim = b.w * .3; let dir = 1, ref = t[0].x, inv = [];
    for (const p of t) { if (dir > 0 ? p.x > ref : p.x < ref) ref = p.x; else if (Math.abs(p.x - ref) > lim) { inv.push(dir); dir = -dir; ref = p.x; } }
    return inv.join() === "1,-1,1" && t[n - 1].y - t[0].y > b.h * .6;
  }
  /** Crescendo ou diminuendo: angulo aberto, num traco (ida e volta) ou em dois. */
  function grampos(ts) {
    const r = [], usados = new Set(), faz = (x0, x1, y, abre) => r.push({ x0, x1, y, sentido: abre ? "crescendo" : "diminuendo" });
    const hastes = ts.map(t => [t, cx([t])]).filter(([, b]) => b.h > 1.5 && b.w < b.h), toca = (b, ...eu) => hastes.some(([t, h]) => !eu.includes(t) && h.x1 > b.x0 - .5 && h.x0 < b.x1 + .5 && h.y1 > b.y0 - .5 && h.y0 < b.y1 + .5); // barra de colcheia encosta em haste; crescendo nao
    for (const t of ts) { const b = cx([t]); if (b.w < 1.9 || b.h < .3 || b.h > b.w * .85 || (b.cy > -.4 && b.cy < 4.4) || toca(b, t)) continue;
      const a = t[0], z = t[t.length - 1]; let k = 0; t.forEach((p, i) => { if (Math.hypot(p.x - (a.x + z.x) / 2, p.y - (a.y + z.y) / 2) > Math.hypot(t[k].x - (a.x + z.x) / 2, t[k].y - (a.y + z.y) / 2)) k = i; });
      if (k < 3 || k > t.length - 4 || Math.abs(a.x - z.x) > b.w * .45 || Math.abs(a.y - z.y) < b.h * .45 || reta(t.slice(0, k + 1)) < .9 || reta(t.slice(k)) < .9) continue; usados.add(t); faz(b.x0, b.x1, b.cy, t[k].x < (a.x + z.x) / 2); }
    const rs = ts.filter(t => { const b = cx([t]); return !usados.has(t) && b.w > 1.9 && b.h < b.w * .6 && (b.cy < -.4 || b.cy > 4.4) && reta(t) > .93; });
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { if (usados.has(rs[i]) || usados.has(rs[j])) continue;
      const o = t => t[0].x < t[t.length - 1].x ? [t[0], t[t.length - 1]] : [t[t.length - 1], t[0]], [a, b] = o(rs[i]), [c, d] = o(rs[j]), e = Math.hypot(a.x - c.x, a.y - c.y), f = Math.hypot(b.x - d.x, b.y - d.y);
      if (!toca(cx([rs[i], rs[j]]), rs[i], rs[j]) && Math.min(e, f) < 1.3 && Math.max(e, f) > .6 && Math.max(e, f) < 5 && Math.max(e, f) > Math.min(e, f) * 1.8) { usados.add(rs[i]); usados.add(rs[j]); faz(Math.min(a.x, c.x), Math.max(b.x, d.x), (a.y + d.y) / 2, e < f); } }
    return { r, usados };
  }

  /** Tracos escritos por cima das hastes que ja existem: cada um e uma barra ou bandeirola a mais. notas: com hasteX/hasteY. */
  function bandeiras(tracos, notas) {
    const hs = notas.filter(n => n.hasteX !== undefined && ["quarter", "eighth", "16th", "32nd"].includes(n.tipo)), r = [], usados = new Set(); if (!hs.length) return { r, usados };
    for (const t of tracos) {
      if (t.length < 2) continue; const b = cx([t]), diag = Math.hypot(b.w, b.h); let comp = 0; for (let i = 1; i < t.length; i++) comp += Math.hypot(t[i].x - t[i - 1].x, t[i].y - t[i - 1].y);
      if (b.w < .4 || diag < .6 || comp > diag * 1.45 || b.h > 3.4) continue;
      if (tracos.some(o => { if (o === t) return false; const k = cx([o]); return k.x1 > b.x0 - .5 && k.x0 < b.x1 + .5 && k.y1 > b.y0 - 1 && k.y0 < b.y1 + 1 && (k.h > 2 || (k.h > .5 && k.w > .5 && k.w < 2 && k.h < 1.6 && Math.hypot(o[0].x - o.at(-1).x, o[0].y - o.at(-1).y) < .5)); })) continue; // faz parte de uma nota nova
      const yEm = x => { let m = t[0]; for (const p of t) if (Math.abs(p.x - x) < Math.abs(m.x - x)) m = p; return m; }, pega = n => { const q = yEm(n.hasteX), s = Math.sign(n.hasteY - n.y), ate = (n.hasteY - q.y) * s, cab = (q.y - n.y) * s; return Math.abs(q.x - n.hasteX) < .45 && ate > -.9 && cab > .75 && ate < 2.9; };
      const l = hs.filter(n => n.hasteX > b.x0 - .45 && n.hasteX < b.x1 + .45), bons = l.filter(pega); if (!bons.length) continue;
      const colunas = new Set(l.map(n => Math.round(n.hasteX * 4))), boas = new Set(bons.map(n => Math.round(n.hasteX * 4)));
      if (colunas.size > 1 ? boas.size < colunas.size || b.h > Math.max(1.2, b.w * .7) : b.w > 2.6 || b.cx < bons[0].hasteX - .35) continue;
      if (colunas.size === 1 && b.h < .65 && Math.abs(b.cx - bons[0].hasteX) < .3 && (bons[0].hasteY - b.cy) * Math.sign(bons[0].hasteY - bons[0].y) < .15) continue; // tenuto junto da ponta
      const curva = Math.max(...t.map(p => { const a = t[0], z = t.at(-1), c = Math.hypot(z.x - a.x, z.y - a.y) || 1; return Math.abs((z.x - a.x) * (a.y - p.y) - (a.x - p.x) * (z.y - a.y)) / c; })); if (colunas.size > 1 && curva > Math.max(.3, b.w * .09)) continue; // ligadura
      usados.add(t); r.push({ ids: bons.map(n => n.id) });
    }
    return { r, usados };
  }
  /** Linhas suplementares feitas a mao: tracos deitados, fora da pauta, com cabeca de nota encostada. Elas nao viram sinal nenhum, mas dizem a altura:
      quem escreve mede pela linha que acabou de fazer, e nao pela distancia da pauta. Devolve {usadas, acerta(x, y)}. */
  function suplementares(ts, velhas = []) {
    const nada = { usadas: new Set(), acerta: (x, y) => y, encosta: () => false }, l = ts.map(t => ({ t, b: cx([t]) })), fora = b => b.cy > 4.55 ? 1 : b.cy < -.55 ? -1 : 0;
    const ehCab = o => o.b.w > .35 && o.b.w < 2 && o.b.h < 1.25, deitado = ({ t, b }) => { if (!fora(b) || b.w < .95 || b.w > 4.2 || b.h > .55 || comp(t) > 1.25 * b.w) return false; const a = t[0], u = t.at(-1); return Math.abs(u.y - a.y) < .2 * Math.abs(u.x - a.x); };
    const cand = l.filter(deitado).filter(c => { const s = fora(c.b), d = y => s * (y - c.b.cy), sobre = l.filter(o => o !== c && o.b.x1 > c.b.x0 - .1 && o.b.x0 < c.b.x1 + .1 && !(deitado(o) && o.b.w > 1.5)), cab = sobre.filter(o => ehCab(o) && o.b.w < .85 * c.b.w && o.b.cx > c.b.x0 - .15 && o.b.cx < c.b.x1 + .15 && Math.abs(d(o.b.cy)) < 1.35);
      const haste = sobre.some(o => o.b.h > 1.2 && o.b.w < 1.9 && o.b.y0 < c.b.cy + .3 && o.b.y1 > c.b.cy - .3); // risco com bola e haste num traco so, ou a haste do acorde
      return cab.some(o => d(o.b.cy) > -.3) || (haste && (cab.length > 0 || c.b.w > 1.5 && sobre.some(o => o.b.h > 1.2 && o.b.w > .5 && o.b.w < 1.9 && Math.abs(c.b.cy - (s > 0 ? 5 : -1)) < .75 && s * ((s > 0 ? o.b.y0 : o.b.y1) - c.b.cy) > -.75))); });
    if (!cand.length) return nada; const pilhas = [];
    for (const c of cand.sort((a, b) => Math.abs(a.b.cy - 2) - Math.abs(b.b.cy - 2))) { const s = fora(c.b), p = pilhas.find(p => p.s === s && Math.min(p.x1, c.b.x1) - Math.max(p.x0, c.b.x0) > .4); if (p) { p.l.push(c); p.x0 = Math.min(p.x0, c.b.x0); p.x1 = Math.max(p.x1, c.b.x1); } else pilhas.push({ s, l: [c], x0: c.b.x0, x1: c.b.x1 }); }
    const usadas = new Set(); for (const p of pilhas) { let n = 0, u = null; p.y = []; for (const c of p.l) { const Y = p.s > 0 ? c.b.cy - 4 : -c.b.cy; if (u !== null && Y - u < .35) { usadas.add(c.t); continue; } n = u === null ? Math.max(1, Y < 1.85 ? 1 : Math.round(Y)) : n + Math.max(1, Math.round((Y - u) * .8)); p.y.push({ n, Y }); u = Y; usadas.add(c.t); } }
    return { usadas, encosta: b => b.w > .35 && b.w < 2 && b.h < 1.25 && pilhas.some(p => b.cx > p.x0 - .15 && b.cx < p.x1 + .15 && p.y.some(l => Math.abs((p.s > 0 ? b.cy - 4 : -b.cy) - l.Y) < 1.35)), acerta(x, y) {
      const s = y > 4 ? 1 : y < 0 ? -1 : 0, p = s && pilhas.find(p => p.s === s && x > p.x0 - .5 && x < p.x1 + .5); if (!p) return y; const Y = s > 0 ? y - 4 : -y, volta = v => s > 0 ? 4 + v : -v, em = p.y.find(l => Math.abs(l.Y - Y) < .27); if (em) return volta(em.n);
      const d = p.y.filter(l => l.Y < Y).at(-1), f = p.y.find(l => l.Y > Y); if (!d) return f.n === 1 ? (Y > .12 ? volta(.5) : y) : volta(Math.max(.5, Math.min(f.n - .5, Math.round(Y * 2) / 2))); if (f) return volta(f.n - d.n === 1 ? d.n + .5 : d.n + Math.round((Y - d.Y) / (f.Y - d.Y) * (f.n - d.n) * 2) / 2); return volta(d.n + (Y - d.Y < 1.1 ? .5 : Math.round((Y - d.Y) * 2) / 2)); } }; }
  /** Uma haste com duas ou mais cabecas empilhadas (bolinha pintada, risquinho inclinado ou volta aberta) e um acorde, por mais miudas que sejam.
      Devolve [{ts, cabecas, h, vazia}]; so quando nada mais encosta na ponta livre da haste (bandeirola, barra). */
  const risquinho = t => { const a = t.reduce((m, p) => p.x < m.x ? p : m), z = t.reduce((m, p) => p.y < m.y ? p : m), L = Math.hypot(z.x - a.x, z.y - a.y); return L > .3 && comp(t) < 1.75 * L && t.every(p => Math.abs((z.x - a.x) * (p.y - a.y) - (z.y - a.y) * (p.x - a.x)) / L < .27 * L); };
  function acordesNaHaste(ts, voz) {
    const r = [];
    const cabeca = t => { // 0 nao, 1 cheia, 2 vazia
      if (t.length < 3) return 0; const b = cx([t]), c = comp(t); if (b.w < .3 || b.w > 1.7 || b.h > 1.25 || Math.max(b.w, b.h) < .38) return 0;
      if (risquinho(t)) { const e = t.reduce((m, p) => p.x < m.x ? p : m), d = t.reduce((m, p) => p.y < m.y ? p : m), inc = (e.y - d.y) / Math.max(.05, d.x - e.x); return b.w > .42 && inc > (voz ? .2 : .35) && inc < 2.2 ? 1 : 0; }
      if (Math.hypot(t[0].x - t.at(-1).x, t[0].y - t.at(-1).y) > .5 * Math.max(b.w, b.h) && c < 2.3 * (b.w + b.h)) return 0; if (b.h < .25) return 0;
      return b.w > .6 && b.h > .55 && c < 2.1 * (b.w + b.h) ? 2 : 1; };
    const l = []; for (const t of ts) { const b = cx([t]), h = b.h > .9 && b.w < 1.9 ? haste(t) : null; if (h && h.L > .9) { const ini = t.slice(0, h.i + 1), fim = t.slice(h.j), k1 = comp(ini) > .5 ? cabeca(ini) : 0, k2 = comp(fim) > .5 ? cabeca(fim) : 0; l.push({ t, b, h, juntas: [k1 && { b: cx([ini]), k: k1 }, k2 && { b: cx([fim]), k: k2 }].filter(Boolean), sobras: [ini, fim].map(z => [z.length > 1 ? comp(z) : 0, cx([z]).cy]) }); } else l.push({ t, b, k: cabeca(t) }); }
    const usados = new Set();
    for (const a of l.filter(x => x.h).sort((p, q) => q.h.L - p.h.L)) {
      if (usados.has(a)) continue; const hs = [a, ...l.filter(x => x !== a && x.h && !usados.has(x) && Math.abs(x.h.x - a.h.x) < .4 && x.h.y0 < a.h.y1 + .4 && x.h.y1 > a.h.y0 - .4)];
      const H = { x: a.h.x, x0: a.h.x0, x1: a.h.x1, y0: Math.min(...hs.map(x => x.h.y0)), y1: Math.max(...hs.map(x => x.h.y1)), i: a.h.i, j: a.h.j }; H.L = H.y1 - H.y0; if (H.L < 1.6) continue;
      if (l.some(x => x.h && !hs.includes(x) && Math.abs(x.h.x - H.x) < 1.3 && x.h.y0 < H.y1 && x.h.y1 > H.y0)) continue; // sustenido, bequadro
      const lado = b => Math.min(Math.abs(b.x0 - H.x), Math.abs(b.x1 - H.x)) < .5 && Math.abs(b.cx - H.x) > .12 && Math.abs(b.cx - H.x) < 1.1;
      const perto = [...l.filter(x => !x.h && !usados.has(x) && x.b.x1 > H.x - 1.1 && x.b.x0 < H.x + 1.1 && x.b.y1 > H.y0 - 1.5 && x.b.y0 < H.y1 + 1.2), ...hs.flatMap(x => x.juntas)], cabs = perto.filter(x => x.k && lado(x.b)); if (cabs.length < 2) continue;
      const topo = cabs.reduce((s, x) => s + (x.b.cy - H.y0) - (H.y1 - x.b.cy), 0) < 0, cauda = topo ? H.y1 : H.y0, rabo = hs.some(x => x.sobras.some(([c, y]) => c > .4 && Math.abs(y - cauda) < .5 * H.L && Math.abs(y - cauda) < 1.6)), longe = b => topo ? cauda - b.cy : b.cy - cauda, bons = cabs.filter(x => longe(x.b) > 1.1 && (topo ? cauda - x.b.y1 : x.b.y0 - cauda) > .7); if (bons.length < 2 || rabo) continue;
      if (perto.some(x => !bons.includes(x) && Math.max(x.b.w, x.b.h) > .3 && x.b.cx > H.x - .5 && Math.max(0, x.b.x0 - H.x, H.x - x.b.x1) < .45 && (longe(x.b) < 1.6 || x.b.w > .9 && x.b.x1 > H.x + .2 && x.b.x0 < H.x + .2))) continue; // bandeirola, barra ou corte
      const cs = []; for (const x of bons.sort((p, q) => p.b.cy - q.b.cy)) { const j = cs.at(-1); if (j && x.b.cy - j.y < .5) { j.l.push(x); const u = j.l.reduce((m, z) => z.b.w * z.b.h > m.b.w * m.b.h ? z : m); j.x = u.b.cx; j.y = u.b.cy; } else cs.push({ x: x.b.cx, y: x.b.cy, l: [x] }); }
      if (cs.length < 2 || cs.some((c, i) => i && (c.y - cs[i - 1].y > 4 || Math.sign(c.x - H.x) !== Math.sign(cs[i - 1].x - H.x)))) continue; if (topo !== cs[0].x > H.x) continue; const pontaCab = topo ? cs[0].y - H.y0 : H.y1 - cs.at(-1).y; if (pontaCab > 1.3) continue;
      const vazias = cs.filter(c => c.l.every(x => x.k === 2)).length; if (vazias && vazias < cs.length) { if (vazias * 2 === cs.length) continue; }
      const us = [...hs, ...bons.filter(x => x.t)]; us.forEach(x => usados.add(x)); r.push({ ts: us.map(x => x.t), cabecas: cs.map(c => ({ x: c.x, y: c.y })).reverse(), h: H, vazia: vazias * 2 > cs.length });
    }
    return r;
  }
  /** Duas cabecas uma em cima da outra, sem uma ao lado da outra, nunca sao uma segunda: sao terca ou mais. */
  function abrirTercas(cs) { const l = [...cs].sort((a, b) => a.y - b.y), r = y => Math.round(y * 2) / 2; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i]; if (Math.abs(a.x - b.x) > .42 || b.y - a.y < .5 || r(b.y) - r(a.y) !== .5) continue; const sobe = Math.abs(r(b.y) - 1 - a.y) + Math.abs(r(b.y) - b.y), desce = Math.abs(r(a.y) - a.y) + Math.abs(r(a.y) + 1 - b.y); if (sobe < desce && (i < 2 || r(b.y) - 1 - r(l[i - 2].y) >= 1)) a.y = r(b.y) - 1; else b.y = r(a.y) + 1; } }
  /** ctx: {notas: ja escritas, livre: seminimas ainda vagas no compasso} */
  function ler(tracos, ctx) {
    const cmds = [], velhas = ctx.notas || [], estranhos = [];
    let ts = tracos.filter(t => t.length).map(t => { const r = endireitar(t); return r; });
    const sup = ctx.sup || suplementares(ts, velhas); ts = ts.filter(t => !sup.usadas.has(t));
    if (ts.length === 1) { const b = cx(ts); if (b.w < .4 && b.h < .4) { const a = velhas.find(n => Math.abs(n.x - b.cx) < .8 && (n.pausa || Math.abs(n.y - b.cy) < .55)); if (a) return { cmds: [{ tipo: "selecionar", id: a.id }], estranhos }; } }
    ts = ts.filter(t => { const b = cx([t]); if (b.w < 1.3 || inversoes(t) < 4) return true;
      const ids = velhas.filter(n => n.x > b.x0 - .3 && n.x < b.x1 + .3 && (n.pausa || (n.y > b.y0 - .7 && n.y < b.y1 + .7 && (b.w > 2 || b.h > 1.3 || Math.abs(n.y - b.cy) < .6)))).map(n => n.id); if (ids.length) cmds.push({ tipo: "apagar", ids }); return !ids.length; });
    const gp = grampos(ts); ts = ts.filter(t => !gp.usados.has(t));
    const ach = acordesNaHaste(ts, ctx.voz), doAc = new Set(ach.flatMap(a => a.ts)); ts = ts.filter(t => !doAc.has(t));
    const dn = typeof Letras !== "undefined" ? Letras.separar(ts) : { achadas: [], duvidas: [], resto: ts }; ts = dn.resto;
    const fora = new Set(cmds.flatMap(c => c.ids || [])), antigas = velhas.filter(n => !fora.has(n.id));
    const origem = new Map(ts.map(t => [passoFixo(alisar(t)), t])), partes = acharBarras([...origem.keys()]), tres = partes.filter(p => !p.barra && !p.nivel && ehTres(p.t) && (p.b.cy < -1 || p.b.cy > 5 || partes.some(q => q.barra && p.b.cx > q.b.x0 && p.b.cx < q.b.x1 && Math.abs(q.b.cy - p.b.cy) < 2.6)));
    const ps = partes.filter(p => !p.barra && !tres.includes(p)).sort((a, b) => a.b.x0 - b.b.x0), gs = agrupar(ps);
    const saida = ach.map(a => ({ tipo: "nota", x: a.cabecas[0].x, cabecas: a.cabecas, h: a.h, op: a.vazia ? { half: 0, quarter: 3 } : { quarter: 0, half: 3.5, eighth: 3 }, pontos: 0, tr: a.ts, ts: a.ts, p: R.classificar(a.ts).p, cl: a.vazia ? "half" : "quarter" })), soltas = [], acids = [], pontos = [], marcas = [], hastes = [];
    // risquinho inclinado ou bolinha na coluna de um acorde da mesma voz: mais uma cabeca, e nao tenuto ou staccato
    const maisUma = (g, nome) => { if (!["traco", "acento", "ponto"].includes(nome) || g.ps.length > 1) return false; const { b, t } = g.ps[0]; if (b.w > 1.6 || b.h > 1.2 || Math.max(b.w, b.h) < .42) return false; const a = t[0], z = t.at(-1), inc = (a.y - z.y) / (z.x - a.x || .01);
      if (!(nome !== "ponto" && risquinho(t) ? inc > .35 && inc < 2.2 && b.w > .42 : comp(t) > 1.6 * (b.w + b.h) && Math.min(b.w, b.h) > .33)) return false; return antigas.some(n => !n.pausa && !n.outra && Math.abs(n.x - b.cx) < .9 && Math.abs(n.y - b.cy) > .35 && Math.abs(n.y - b.cy) < 3.2 && !(n.hasteY !== undefined && Math.abs(n.hasteY - b.cy) < 1.2)); };
    for (const g of gs) {
      const nome = g.m.nome, tr = [...new Set(g.ps.map(p => origem.get(p.o)))], base = { tr, p: g.r.p, cl: nome, ts: g.ps.map(p => p.t) }; g.tr = tr;
      if (NOTAS.includes(nome)) {
        const ac = acorde(g); if (ac) { g.ps0 = g.ps; g.ps = ac.ps; g.r = ac.r; g.m = { ...g.m, nome: NOTAS.reduce((a, c) => ac.r.p[C[c]] > ac.r.p[C[a]] ? c : a) }; base.p = ac.r.p; base.cl = g.m.nome; base.ts = ac.ps.map(p => p.t); }
        const c = cabecas(g), nivel = Math.max(0, ...g.ps.map(p => p.nivel || 0)), op = {}; if (nivel) base.grupo = g.ps.find(p => p.grupo)?.grupo;
        if (nivel) { op[NIVEL[Math.min(4, nivel)]] = 0; if (nivel < 4) op[NIVEL[nivel + 1]] = 5; if (nivel > 1) op[NIVEL[nivel - 1]] = 4.6; } else for (const n of NOTAS) op[n] = lp(g.r.p[C[n]]) + ({ "32nd": .8, "64th": 2 }[n] || 0);
        const bs = (g.ps0 || g.ps).filter(p => p.bola), vazia = p => p.b.h > .6 && p.b.w > .6 && comp(p.t) < 2.1 * (p.b.w + p.b.h) && R.classificar([p.t]).p[C.aberta] > .6;
        if (!nivel && bs.length > 1 && bs.every(vazia)) { const m = Math.min(...Object.values(op)); for (const n in op) op[n] += n === "half" ? 0 : 2.5; op.half = Math.min(op.half, m); } // cabecas vazias: minima
        if (ac) for (const e of ac.ex) if (!c.cs.some(q => Math.abs(q.y - e.y) < .3 && Math.abs(q.x - e.x) < .7)) c.cs.push(e);
        saida.push({ tipo: "nota", x: c.cs[0].x, cabecas: c.cs, h: c.h, op, pontos: 0, ...base });
      } else if (nome === "aberta") saida.push({ tipo: "nota", x: g.b.cx, cabecas: [{ x: g.b.cx, y: g.b.cy }], op: { whole: 0, half: 3 }, semHaste: true, pontos: 0, ...base });
      else if (nome === "pausaBloco") { const y = g.b.cy; saida.push({ tipo: "pausa", x: g.b.cx, op: { whole: Math.max(0, y - 1.5) * 4, half: Math.max(0, 1.5 - y) * 4 }, pontos: 0, ...base }); }
      else if (PAUSAS[nome]) { const op = {}; for (const c in PAUSAS) op[PAUSAS[c]] = lp(g.r.p[C[c]]); saida.push({ tipo: "pausa", x: g.b.cx, op, pontos: 0, ...base }); }
      else if (nome === "cheia" || (sup.usadas.size && ["traco", "acento", "arco", "ponto"].includes(nome) && sup.encosta(g.b)) || maisUma(g, nome)) soltas.push({ g, base }); else if (nome === "haste") hastes.push({ g, base, h: haste(g.ps[0].t) || { x: g.b.cx, x0: g.b.cx, x1: g.b.cx, y0: g.b.y0, y1: g.b.y1 } });
      else if (["sustenido", "bemol", "bequadro", "dobrado"].includes(nome)) acids.push({ alter: { sustenido: 1, bemol: -1, bequadro: 0, dobrado: 2 }[nome], b: g.b, g, base });
      else if (nome === "ponto") pontos.push(g); else marcas.push({ nome, g });
    }
    for (const g of pontos.slice()) { // ponto grande demais, alinhado com a cabeca de uma nota: e outra cabeca
      const b = g.b; if (b.w < .5 || Math.max(b.w, b.h) < .62) continue; if (!saida.some(n => n.h && n.cabecas.some(c => Math.abs(c.x - b.cx) < .6) && b.cy > n.h.y0 - .8 && b.cy < n.h.y1 + .8) && !antigas.some(n => !n.pausa && Math.abs(n.x - b.cx) < .6 && Math.abs(n.y - b.cy) > .4)) continue;
      pontos.splice(pontos.indexOf(g), 1); soltas.push({ g, base: { tr: g.tr, p: g.r.p, cl: "cheia", ts: g.ps.map(p => p.t) } });
    }
    // semibreve que ganhou haste, cabeca longe da haste, cabeca a mais no acorde
    for (const H of hastes) {
      const pertoDe = (x, y) => Math.max(0, Math.abs(x - H.h.x) - .6) < .9 && y > H.h.y0 - 1.1 && y < H.h.y1 + 1.1;
      const w = saida.find(n => n.semHaste && pertoDe(n.x, n.cabecas[0].y)), s = soltas.find(z => !z.usada && pertoDe(z.g.b.cx, z.g.b.cy)), v = antigas.find(n => n.tipo === "whole" && !(n.outra && ctx.livre > 0) && pertoDe(n.x, n.y));
      if (w) { w.op = { half: 0, quarter: 1.5 }; w.semHaste = false; w.h = H.h; w.tr.push(...H.g.tr); } else if (s) { s.usada = true; saida.push({ tipo: "nota", x: s.g.b.cx, cabecas: [{ x: s.g.b.cx, y: s.g.b.cy }], h: H.h, op: { quarter: 0, half: 1.8, eighth: 2.2 }, pontos: 0, ...s.base, tr: [...s.g.tr, ...H.g.tr] }); }
      else if (v) cmds.push({ tipo: "valor", id: v.id, valor: "half" }); else if (H.g.b.h < 3.4) estranhos.push(...H.g.tr);
    }
    for (const s of soltas) if (!s.usada) {
      const { cx: x, cy: y } = s.g.b, n = saida.find(n => n.h && Math.abs(n.h.x - x) < 1.5 && y > n.h.y0 - .8 && y < n.h.y1 + .8) || (sup.encosta(s.g.b) && saida.find(n => n.tipo === "nota" && !n.grupo && n.cabecas.some(c => Math.abs(c.x - x) < .8 && Math.abs(c.y - y) < 1.6))), colunaDe = l => l.find(n => Math.abs(n.x - x) < .9) || l.find(n => Math.abs(n.x - x) < 1.35 && Math.abs(n.y - y) > .25 && Math.abs(n.y - y) < .8), v = colunaDe(antigas.filter(n => !n.pausa && !n.outra)) || (ctx.livre > 0 && antigas.some(n => n.outra) ? undefined : colunaDe(antigas.filter(n => !n.pausa)));
      if (n && n.cabecas.some(c => Math.abs(c.y - y) < .45 && Math.abs(c.x - x) < .9)) continue; // retoque na mesma cabeca
      if (n && s.g.b.w < .4) continue; // fiapo solto perto da haste
      if (n) n.cabecas.push({ x, y }); else if (v) cmds.push({ tipo: "somar", id: v.id, y }); else if (Math.max(s.g.b.w, s.g.b.h) < .55) pontos.push(s.g); else saida.push({ tipo: "nota", x, cabecas: [{ x, y }], op: s.base.cl === "cheia" ? { quarter: 1, half: 2.5, eighth: 2.5 } : { quarter: .5, half: 6, eighth: 2.5 }, incerta: true, pontos: 0, ...s.base });
    }
    empilhar(saida);
    const cab = () => [...saida.filter(n => n.tipo === "nota").flatMap(n => n.cabecas.map(c => ({ x: c.x, y: c.y, nova: n, c }))), ...antigas.filter(n => !n.pausa).map(n => ({ x: n.x, y: n.y, id: n.id }))];
    for (const p of pontos) {
      const { cx: x, cy: y } = p.b, l = [...cab(), ...saida.filter(n => n.tipo === "pausa").map(n => ({ x: n.x, y: 1.8, nova: n })), ...antigas.filter(n => n.pausa).map(n => ({ x: n.x, y: 1.8, id: n.id }))];
      const lado = l.filter(c => x - c.x > .45 && x - c.x < 2.8 && Math.abs(c.y - y) < 1.05).sort((a, b) => b.x - a.x)[0], v = cab().filter(c => Math.abs(c.x - x) < .95 && Math.abs(c.y - y) > .55 && Math.abs(c.y - y) < 3.2).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
      if (lado && !(v && Math.abs(v.x - x) < .4)) { if (lado.nova) { if (lado.nova.pontos < 2) lado.nova.pontos++; } else cmds.push({ tipo: "ponto", id: lado.id }); } else if (v) cmds.push({ tipo: "artic", alvo: v, nome: "staccato" });
    }
    for (const a of acids.sort((p, q) => q.b.cx - p.b.cx)) {
      const y = a.alter === -1 ? a.b.y1 - Math.min(.6, a.b.h * .25) : a.b.cy, t = cab().filter(c => c.x > a.b.cx + .2 && c.x - a.b.x1 < 3.2 && Math.abs(c.y - y) < 1.9 && c.c?.alter === undefined).sort((p, q) => Math.abs(p.y - y) * 1.5 + p.x - (Math.abs(q.y - y) * 1.5 + q.x))[0];
      if (!t) estranhos.push(...a.g.tr); else if (t.c) { t.c.alter = a.alter; t.nova.tr.push(...a.g.tr); } else cmds.push({ tipo: "acid", id: t.id, alter: a.alter });
    }
    for (const { nome, g } of marcas) {
      const b = g.b, todas = cab(), junto = todas.filter(c => Math.abs(c.x - b.cx) < 1).sort((a, c) => Math.abs(a.y - b.cy) - Math.abs(c.y - b.cy))[0];
      if ((nome === "arco" || nome === "traco") && b.w > 1.8) {
        const p = x => todas.filter(c => Math.abs(c.x - x) < 1.8 && Math.abs(c.y - b.cy) < 6).sort((a, c) => Math.abs(a.x - x) - Math.abs(c.x - x))[0], e = p(b.x0), d = p(b.x1);
        if (e && d && Math.abs(e.x - d.x) > .8) { cmds.push({ tipo: "ligadura", de: e, ate: d }); continue; }
      }
      const velha = antigas.find(n => n.hasteX !== undefined && Math.abs(n.hasteY - b.cy) < 1.7 && b.x0 < n.hasteX + .5 && b.x1 > n.hasteX - .3 && Math.abs(n.y - b.cy) > 1.2), k = velha ? NIVEL.indexOf(velha.tipo) : -1;
      if (k >= 0 && k < 4 && b.w < 2.4) { cmds.push({ tipo: "valor", id: velha.id, valor: NIVEL[k + 1] }); continue; }
      if (nome === "traco" && b.w < 3.2 && junto && Math.abs(junto.y - b.cy) < .8) continue; // linha suplementar
      const n = { acento: "accent", marcato: "strong-accent", arcoCima: "up-bow", arcoBaixo: "down-bow", fermata: "fermata", traco: "tenuto" }[nome];
      if (n && junto && Math.abs(junto.y - b.cy) < 6) cmds.push({ tipo: "artic", alvo: junto, nome: n }); else if (nome !== "traco" || (b.cy > -.6 && b.cy < 4.6)) estranhos.push(...g.tr);
    }
    saida.sort((a, b) => a.x - b.x);
    for (const d of dn.achadas) { // a dinamica vale para a nota (ou pausa) logo acima dela
      const l = [...saida.map(n => ({ x: n.x, nova: n })), ...antigas.map(n => ({ x: n.x, id: n.id }))].sort((a, b) => Math.abs(a.x - d.x) - Math.abs(b.x - d.x)); cmds.push({ tipo: "dinamica", nome: d.nome, acima: d.acima, x: d.x, alvo: l[0] || null, ts: d.ts });
    }
    for (const h of gp.r) { const l = cab().sort((a, b) => a.x - b.x), de = l.filter(c => c.x > h.x0 - 1.4)[0], ate = l.filter(c => c.x < h.x1 + 1).at(-1); if (de && ate && de.x < ate.x) cmds.push({ tipo: "grampo", de, ate, sentido: h.sentido }); }
    for (const p of tres) { // o 3 vale para a barra em que esta, ou para as tres notas em volta dele
      const n = saida.filter(n => n.grupo).sort((a, b) => Math.abs(a.x - p.b.cx) - Math.abs(b.x - p.b.cx))[0], g = n && saida.filter(x => x.grupo === n.grupo);
      if (g && g.length === 3 && p.b.cx > g[0].x - .5 && p.b.cx < g[2].x + 1.2) { n.grupo.tres = true; continue; }
      let m = null; for (let i = 0; i + 2 < saida.length; i++) { const d = Math.abs((saida[i].x + saida[i + 2].x) / 2 - p.b.cx); if (d < 2 && (!m || d < m.d) && !saida.slice(i, i + 3).some(x => x.grupo)) m = { d, i }; }
      if (m) { const g = { tres: true, solto: true }; saida.slice(m.i, m.i + 3).forEach(x => x.grupo = g); } else estranhos.push(origem.get(p.o));
    }
    for (const n of saida) if (n.cabecas) { for (const c of n.cabecas) c.y = sup.acerta(c.x, c.y); abrirTercas(n.cabecas); } for (const c of cmds) if (c.tipo === "somar") c.y = sup.acerta(velhas.find(n => n.id === c.id)?.x, c.y);
    ritmo(saida, ctx.livre, ctx.simples !== false);
    for (const d of dn.duvidas) cmds.push({ tipo: "qual", ...d });
    const sobra = [...new Set(estranhos)].filter(t => t && (b => b.h > .9 && b.h < 8 && b.w < 6 && ((b.cy > 4.7 && b.y1 > 5.2) || b.cy < -.9))(cx([t]))); // letra que ninguem entendeu, fora da pauta: pergunta em vez de jogar fora
    if (sobra.length) { const b = cx(sobra); if (b.w < 7) { cmds.push({ tipo: "qual", x: b.cx, y1: b.y1, acima: b.cy < 0, ts: sobra }); estranhos.splice(0, estranhos.length, ...estranhos.filter(t => !sobra.includes(t))); } }
    return { cmds: [...cmds.filter(c => c.tipo === "apagar"), ...saida, ...cmds.filter(c => c.tipo !== "apagar")], estranhos: [...new Set(estranhos)] };
  }
  /** Escolhe os valores: o conjunto mais provavel que feche o compasso, ou o que cabe nele.
      As notas presas na mesma barra mudam juntas (uma barra a mais ou a menos). */
  function ritmo(ns, livre, simples) {
    if (!ns.length) return;
    const U = 6720, NQ = { 3: 2, 5: 4, 6: 4, 7: 4 }, dur = (t, p) => Math.round(Q[t] * (2 - 2 ** -p) * U), alvo = livre === undefined ? null : Math.round(livre * U);
    const base = new Map(ns.map(n => [n, Object.entries(n.op).sort((a, b) => a[1] - b[1])[0][0]]));
    // cada barra: como esta, um nivel a mais, um a menos, ou quialtera
    const grupos = [...new Set(ns.map(n => n.grupo).filter(Boolean))].slice(0, 5).map(g => {
      const l = ns.filter(n => n.grupo === g), a = l.length, igual = new Set(l.map(n => base.get(n))).size === 1 && l.every(n => !n.pontos), o = [{ d: 0, k: g.tres ? 7 : 0 }];
      if (!g.solto) o.push({ d: 1, k: 3.6 }, { d: -1, k: 3.6 }); if (NQ[a] && (igual || g.tres) && (g.tres || simples)) o.push({ d: 0, a, n: NQ[a], k: g.tres ? 0 : a === 6 ? 2.2 : 1.2 }); return { g, o, a, trio: NQ[a] && igual && simples && a !== 6 };
    });
    let geral = null; const total = grupos.reduce((s, g) => s * g.o.length, 1);
    for (let c = 0; c < total; c++) {
      const muda = new Map(); let r = c, k0 = 0, solto = 0; for (const g of grupos) { const o = g.o[r % g.o.length]; r = Math.floor(r / g.o.length); muda.set(g.g, o); k0 += o.k; if (g.trio && !o.a) solto = 1.5; }
      let est = new Map([[0, { k: k0, l: null }]]);
      for (const n of ns) {
        const o = muda.get(n.grupo), menor = Math.min(...Object.values(n.op)), op = [];
        for (let [t, k] of Object.entries(n.op)) if (k - menor < 5.5) {
          if (o?.d) { const i = NIVEL.indexOf(t) + o.d; if (i < 1 || i > 3) continue; t = NIVEL[i]; }
          if (o?.a && t !== base.get(ns.find(x => x.grupo === n.grupo))) continue;
          for (let p = 0; p <= (o?.a ? 0 : 2); p++) { const d = Math.abs(p - n.pontos); if (!o?.a && (d > 1 || (p > 1 && !n.pontos))) continue; op.push({ t, p, k: k - menor + (d ? (p < n.pontos ? 4 : 3.4) : 0), v: dur(t, p) * (o?.a ? o.n / o.a : 1) }); }
        }
        const nx = new Map(); for (const [s, z] of est) for (const x of op) { const u = s + x.v, k = z.k + x.k, v = nx.get(u); if (!v || k < v.k) nx.set(u, { k, o: x, l: z }); } est = nx;
      }
      for (const [s, z] of est) { const k = z.k + (alvo === null || Math.abs(s - alvo) < 3 ? 0 : s < alvo ? 3 + solto : 9); if (!geral || k < geral.k) geral = { k, z, muda }; }
    }
    if (!geral) { ns.forEach(n => { n.valor = base.get(n); n.alts = [n.valor]; n.duvida = true; }); return; }
    let m = geral.z;
    for (let i = ns.length - 1; i >= 0; i--) {
      const n = ns[i], o = m.o, g = geral.muda.get(n.grupo); n.valor = o.t; n.pontos = o.p; m = m.l; if (g?.a) n.tup = { a: g.a, n: g.n, g: n.grupo };
      const l = Object.entries(n.op).sort((a, b) => a[1] - b[1]); n.alts = [...new Set([o.t, ...l.map(x => x[0])])].slice(0, 4);
      n.duvida = !!n.incerta || o.k > .7 || o.t !== base.get(n) || (l[1] && l[1][1] - l[0][1] < 1.2);
    }
  }
  return { suplementares, acordesNaHaste, ler, grampos, bandeiras, endireitar, alisar, cabecas, acharBarras, haste, inversoes, agrupar, passoFixo };
})();
if (typeof module !== "undefined") module.exports = Leitor; if (typeof window !== "undefined") window.Leitor = Leitor;
