/* Voz cantada: junta silabas gravadas e poe cada uma na altura e na duracao da nota.
   O som e refeito periodo por periodo (TD-PSOLA): a altura muda e o timbre da vogal fica. Sem vibrato e sem portamento, so uma oscilacao de poucos cents. */
"use strict";
const Voz = (() => {
  const SURDA = /^(p|t|k|f|s|sh|ch|h|SP)$/, VOGAL = /^(a|ax|an|e|eh|en|i|in|o|oh|on|u|un)$/, PERTO = { ax: "a", eh: "e", oh: "o", an: "a", en: "e", in: "i", on: "o", un: "u" };
  const FORCA = { n: .65, m: .7, b: .6, r: 1.4 }; // medido contra a voz inteira (testes/compara_voz.py)
  /** b: {midi, un: {nome: {a, v, b, ph}}, som: nome -> {x: amostras, i0: onde a unidade comeca}, R}. */
  function unidade(b, nome) {
    b.cache ||= new Map(); if (b.cache.has(nome)) return b.cache.get(nome); const u = b.un[nome], z = u && b.som(nome); if (!z) { b.cache.set(nome, null); return null; }
    const R = b.R, folga = Math.round(.03 * R), i0 = Math.max(0, z.i0 - folga), n = Math.min(z.x.length - i0, Math.round((u.b - u.a) * R) + 2 * folga), x = new Float32Array(n), k = z.x instanceof Int16Array ? 1 / 32768 : 1; for (let i = 0; i < n; i++) x[i] = z.x[i0 + i] * k;
    const o = { nome, x, R, a: (z.i0 - i0) / R, dur: u.b - u.a, v: u.v ? u.v - u.a : 0, ph: [] }; let t = 0; for (const [p, d] of u.ph || []) { o.ph.push({ p, t0: t, t1: t + d, surda: SURDA.test(p) }); t += d; } const ult = nome[0] === ">" ? nome.slice(1) : nome.includes(">") ? nome.split(">")[1] : nome.replace("_", "").split("+").at(-1); o.ph.push({ p: ult, t0: o.v, t1: 9, surda: SURDA.test(ult) });
    o.ep = epocas(x, R, R / (440 * 2 ** ((b.midi - 69) / 12))); o.T = R / (440 * 2 ** ((b.midi - 69) / 12)); b.cache.set(nome, o); return o;
  }
  /** Marca cada periodo pelo pico da fundamental: assim silabas diferentes emendam em fase. */
  function epocas(x, R, T) {
    const n = x.length, L = Math.round(T / 2), w = new Float32Array(2 * L + 1), y = new Float32Array(n); let s = 0; for (let i = -L; i <= L; i++) s += w[i + L] = .5 + .5 * Math.cos(Math.PI * i / (L + 1)); for (let i = 0; i < n; i++) { let a = 0; const j0 = Math.max(-L, -i), j1 = Math.min(L, n - 1 - i); for (let j = j0; j <= j1; j++) a += x[i + j] * w[j + L]; y[i] = a / s; }
    const pico = (c, f) => { let m = -1, k = Math.round(c); for (let i = Math.max(1, Math.round(c - f)); i <= Math.min(n - 2, Math.round(c + f)); i++) if (y[i] > m) { m = y[i]; k = i; } if (k < 1 || k > n - 2) return c; const d = y[k - 1] - 2 * y[k] + y[k + 1]; return m < 1e-4 || d >= 0 || !(y[k] >= y[k - 1] && y[k] >= y[k + 1]) ? c : k + Math.max(-.5, Math.min(.5, .5 * (y[k - 1] - y[k + 1]) / d)); };
    let m = 0, c = n * .7 | 0; for (let i = n * .4 | 0; i < n * .85; i++) if (y[i] > m) { m = y[i]; c = i; } const r = [pico(c, 2)]; for (let e = r[0]; e > T;) { e = pico(e - T, T * .22); r.push(e); } r.reverse(); for (let e = r.at(-1); e < n - T;) { e = pico(e + T, T * .22); r.push(e); } return Float64Array.from(r);
  }
  /** O fim de cada silaba gravada ja vai para a consoante da silaba seguinte: serve de passagem "vogal > consoante". u.x: primeira consoante da vizinha. */
  function passagens(b) { const r = {}; for (const k in b.un) { const u = b.un[k], v = k.split("+")[1]; if (v && u.x) r[v + ">" + u.x] ||= k; } return r; }
  const perto = (ep, s) => { let a = 0, b = ep.length - 1; while (b - a > 1) { const m = a + b >> 1; if (ep[m] < s) a = m; else b = m; } return s - ep[a] < ep[b] - s ? a : b; };
  function nivel(b) { // iguala o volume das regioes gravadas
    if (b.niv) return b.niv; const r = {}; let s = 0, n = 0; for (const v of ["a", "e", "i", "o", "u"]) { const u = unidade(b, v + "_"); if (!u) continue; let e = 0, c = 0; for (let i = u.R * .35 | 0; i < u.R * 1.1 && i < u.x.length; i++) { e += u.x[i] ** 2; c++; } r[v] = Math.sqrt(e / c); s += r[v]; n++; } b.med = n ? s / n : .1; return b.niv = r;
  }
  const lisa = t => t <= 0 ? 0 : t >= 1 ? 1 : .5 - .5 * Math.cos(Math.PI * t);
  /** silabas: [{t: inicio da vogal (s), fim, o, n, f, solta, notas: [{t, midi, n0, n1}]}], tempos a partir do comeco da frase; bancos(midi) da a regiao gravada mais perto.
      Devolve as amostras; o instante zero da frase fica em .margem segundos. */
  function frase(silabas, bancos, { R = 44100, formante = 1, cents = 0, semente = 1 } = {}) {
    const MG = .35, fimT = silabas.filter(s => !s.muda).at(-1).fim + .3, N = Math.ceil((MG + fimT) * R), y = new Float32Array(N), segs = [], notas = silabas.flatMap((s, i) => s.notas.map((n, j) => ({ ...n, nova: !j, f: s.f || 0, solta: s.solta })));
    const seg = (b, nome, s0, vel, t0, t1, ent, sai, segura) => { const u = unidade(b, nome); if (!u || t1 <= t0) return null; nivel(b); const g = { u, s0, vel, t0, t1, ent, sai, segura, g: .11 / b.med }; segs.push(g); return g; };
    const consoante = (b, c, v) => [c + "+" + v, c + "+" + (PERTO[v] || "a"), c + "+a", c + "+i"].find(k => b.un[k]);
    silabas.forEach((s, i) => {
      const b0 = bancos(s.notas[0].midi), ant = silabas[i - 1], colada = ant && !ant.solta, v0 = s.n[0], livre = colada ? Math.max(.03, Math.min((s.t - ant.t) * .45, (s.t - ant.notas.at(-1).t) * .55)) : .3; let ch = s.o.join("") + "+" + v0, partes = [];
      if (!b0.un[ch]) { const alt = s.o.join("") + "+" + PERTO[v0]; if (s.o.length > 1 && !b0.un[alt]) { for (const c of s.o.slice(0, -1)) { const k = consoante(b0, c, v0); if (k) partes.push(k); } ch = s.o.at(-1) + "+" + v0; } if (!b0.un[ch]) ch = consoante(b0, s.o.at(-1) || "", v0) || "+" + v0; } // encontro que nao foi gravado: consoante por consoante
      const u = unidade(b0, ch), durs = [...partes.map(k => unidade(b0, k).v), u.v], soma = durs.reduce((a, x) => a + x, 0), q = Math.min(1, livre / (soma || 1)); let t = s.t - soma * q; s.ini = t; s.b0 = b0; s.u = u;
      partes.forEach((k, j) => { const d = durs[j] * q; if (!s.muda) seg(b0, k, 0, 1 / q, t, t + d + .015, j || colada ? .012 : .03, .015); t += d; });
      // vogal
      const vs = s.n.filter((p, j) => !j || VOGAL.test(p)), cauda = s.n.slice(1).filter(p => !VOGAL.test(p)), prox = silabas[i + 1], ate = s.solta || !prox ? s.fim : null; s.vs = vs; s.cauda = cauda; s.ate = ate; s.q = q; s.t1 = t; s.ch = ch; s.colada = colada;
    });
    silabas.forEach((s, i) => {
      if (s.muda) return; const prox = silabas[i + 1], fim = s.ate ?? prox.ini, total = fim - s.t, dc = s.cauda.map(p => /^[wy]$/.test(p) ? Math.min(.2, total * .32) : p === "r" ? Math.min(.085, total * .25) : /^(s|z|sh)$/.test(p) ? Math.min(.14, total * .3) : Math.min(.07, total * .2)), curta = Math.max(.02, fim - s.notas.at(-1).t) * .5, somaC = dc.reduce((a, x) => a + x, 0); if (somaC > curta) dc.forEach((x, k) => { dc[k] = x * curta / somaC; }); const fv = fim - dc.reduce((a, x) => a + x, 0), solta = s.ate !== null, u = s.u, semOnset = !s.o.length;
      // trechos de vogal: troca de vogal (di-a) e troca de regiao gravada quando a nota muda muito
      const corte = [s.t]; for (let k = 1; k < s.vs.length; k++) corte.push(s.t + (fv - s.t) * (k / s.vs.length) * (s.vs.length === 2 ? .84 : 1)); const pts = []; s.vs.forEach((v, k) => { const a = corte[k], z = corte[k + 1] ?? fv; let b = null; s.notas.forEach((n, j) => { const na = Math.max(a, n.t), nz = Math.min(z, s.notas[j + 1]?.t ?? 1e9); if (nz <= na) return; const nb = b && Math.abs(b.midi - n.midi) <= 4.2 ? b : bancos(n.midi); if (nb === b) pts.at(-1).z = nz; else { pts.push({ v, a: na, z: nz, b: nb }); b = nb; } }); });
      const fimSai = s.cauda.length ? .07 : solta ? .13 : prox?.o.length ? .02 : .08, extra = s.cauda.length ? .035 : solta ? .09 : prox?.o.length ? .006 : .04;
      const pas = !s.cauda.length && !solta && prox?.o.length ? (pts.at(-1).b.pas ||= passagens(pts.at(-1).b))[s.vs.at(-1) + ">" + prox.o[0]] : null, pu = pas && total > .16 ? unidade(pts.at(-1).b, pas) : null; if (pu) seg(pts.at(-1).b, pas, pu.dur - .09, 1, fim - .09, fim + .006, .05, .02);
      pts.forEach((p, k) => { const ult = k === pts.length - 1, z = ult && pu ? fim - .04 : p.z + (ult ? extra : .04), sai = ult ? pu ? .05 : fimSai : .08, L = p.v + "_";
        if (!k) { const de = semOnset && s.colada ? u.v + .09 : 0, ent = semOnset && s.colada ? .08 : s.colada ? .012 : .03, t0 = semOnset && s.colada ? s.t - .04 : s.t1, x = u.dur - u.v - .1; const cabe = Math.min(.3, x);
          if (de) seg(p.b, L, .15, 1, t0, z, ent, sai, true); else { const g = z - s.t > cabe + .02; const A = seg(s.b0, s.ch, 0, 1 / s.q, t0, g ? s.t + cabe : z, ent, g ? .16 : sai); if (A) A.dobra = s.t; if (g) seg(p.b, L, .3, 1, s.t + cabe - .16, z, .16, sai, true); } }
        else seg(p.b, L, .3, 1, p.a - .04, z, .08, sai, true); });
      let t = fv; const vb = pts.at(-1)?.b || s.b0, vv = s.vs.at(-1); s.cauda.forEach((c, k) => { const d = dc[k], ult = k === s.cauda.length - 1, sai = ult ? solta ? .1 : prox?.o.length ? .03 : .06 : .04, z = t + d + (ult ? solta ? .05 : prox?.o.length ? .012 : .03 : .02);
        if (/^[wyr]$/.test(c)) { const nome = [vv + ">" + c, (PERTO[vv] || "a") + ">" + c].find(q => vb.un[q]), w = unidade(vb, nome); if (w) { const pre = .08; seg(vb, nome, w.v - pre, 1, t - pre + .035, z, .07, sai).segura2 = Math.min(w.dur - .05, w.v + .15); } } else if (c === "z" && prox && consoante(vb, "z", "i")) { const nome = consoante(vb, "z", "i"), w = unidade(vb, nome); seg(vb, nome, 0, w.v / Math.max(d, .06), t, z, .015, .015); } else if (/^(s|z|sh)$/.test(c)) seg(vb, ">" + c, unidade(vb, ">" + c).v - .02, 1, t - .02, z, .03, sai); else { const nome = consoante(vb, c, "a"); if (nome) seg(vb, nome, 0, 1, t, t + Math.min(d, unidade(vb, nome).v), .015, .015); } t += d; });
    });
    // altura: troca curta, pronta quando a vogal comeca; dentro da mesma silaba, centrada na nota
    const alt = t => { let k = 0; while (k + 1 < notas.length && t >= notas[k + 1].t - .1) k++; const n = notas[k], p = notas[k - 1]; let m = n.midi; if (p && !(n.nova && p.solta)) { const c = n.nova ? n.t - .045 : n.t, l = .08; m = p.midi + (n.midi - p.midi) * lisa((t - c + l / 2) / l); } return m; };
    const mov = t => { let k = 0; while (k + 1 < notas.length && t >= notas[k + 1].t) k++; const q = t - notas[k].t; return 4 * lisa((q - .35) / .5) * Math.sin(2 * Math.PI * (4.7 + .25 * Math.sin(k * 1.7 + semente)) * q + semente) + 2.5 * Math.sin(2 * Math.PI * .37 * t + semente * 2) + cents; };
    const fonte = (g, t) => { if (g.dobra !== undefined && t > g.dobra) return g.u.v + (t - g.dobra); let s = g.s0 + (t - g.t0) * g.vel; if (g.segura) { const a = .2, b = Math.min(g.u.dur - .12, 1.38), L = b - a; if (s > a) { let r = (s - a) % (2 * L); s = a + (r > L ? 2 * L - r : r); } } else if (g.segura2 && s > g.segura2) s = g.segura2 - (s - g.segura2) % .06; return s; };
    const peso = (g, t) => Math.min(lisa((t - g.t0) / g.ent), lisa((g.t1 - t) / g.sai)), surda = (g, s) => { for (const p of g.u.ph) if (s < p.t1) return p.surda; return false; };
    const forca = (g, s) => { for (const p of g.u.ph) if (s < p.t1) return FORCA[p.p] || 1; return 1; };
    segs.sort((a, b) => a.t0 - b.t0); let i0 = 0; const x4 = (x, p) => { const i = Math.floor(p), f = p - i; if (i < 1 || i + 2 >= x.length) return 0; const a = x[i - 1], b = x[i], c = x[i + 1], d = x[i + 2]; return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
    for (let t = -MG; t < fimT;) { const hz = 440 * 2 ** ((alt(t) + mov(t) / 100 - 69) / 12), To = R / hz; while (i0 < segs.length && segs[i0].t1 < t - 1) i0++;
      for (let k = i0; k < segs.length && segs[k].t0 < t; k++) { const g = segs[k]; if (t > g.t1) continue; const s = fonte(g, t), w = peso(g, t) * g.g * forca(g, s); if (w < 1e-4 || surda(g, s)) continue; const u = g.u, c = u.ep[perto(u.ep, (s + u.a) * u.R)], H = Math.min(u.T / formante, To) * (To > u.T ? 1.04 : 1), o = (t + MG) * R, j0 = Math.max(0, Math.ceil(o - H)), j1 = Math.min(N - 1, Math.floor(o + H)); for (let j = j0; j <= j1; j++) { const d = j - o; y[j] += w * (.5 + .5 * Math.cos(Math.PI * d / H)) * x4(u.x, c + d * formante); } }
      t += 1 / hz; }
    { const h = Math.round(.005 * R); for (const g of segs) { if (!g.u.ph.some(p => p.surda)) continue; for (let j = Math.floor((g.t0 + MG) * R / h); j * h < (g.t1 + MG) * R; j++) { const o = j * h, t = o / R - MG, s = fonte(g, t), w = peso(g, t) * g.g; if (w < 1e-4 || !surda(g, s)) continue; const c = Math.round((s + g.u.a) * g.u.R); for (let d = -h + 1; d < h; d++) { const q = o + d, z = c + d; if (q >= 0 && q < N && z >= 0 && z < g.u.x.length) y[q] += w * (.5 + .5 * Math.cos(Math.PI * d / h)) * g.u.x[z]; } } } }
    // dinamica escrita, silaba fraca um pouco mais leve, e menos brilho no piano
    const gan = t => { let k = 0; while (k + 1 < notas.length && t >= notas[k + 1].t - .03) k++; const n = notas[k], z = notas[k + 1]?.t ?? fimT, f = Math.max(0, Math.min(1, (t - n.t) / (z - n.t))); return ((n.n0 ?? .64) + ((n.n1 ?? n.n0 ?? .64) - (n.n0 ?? .64)) * f) * (n.f < 0 ? .75 : 1); }; let ga = gan(-MG), lp = 0;
    for (let i = 0; i < N; i++) { if (i % 64 === 0) ga += (gan(i / R - MG) - ga) * .06; lp += .22 * (y[i] - lp); const e = Math.max(0, Math.min(.6, (.46 - ga) * 1.6)); y[i] = (y[i] * (1 - e) + lp * e) * ga / .64; }
    return Object.assign(y, { margem: MG });
  }
  return { frase, unidade, epocas };
})();
if (typeof module !== "undefined") module.exports = Voz;
