/* Classificador de simbolos: medidas do desenho + rede neural pequena (pesos em pesos.js, treinados em treino/).
   Usado tambem pelo treino, para as medidas serem exatamente as mesmas. Coordenadas em espacos da pauta. */
"use strict";
const Rede = (() => {
  const CLASSES = ["quarter", "half", "eighth", "16th", "32nd", "64th", "aberta", "cheia", "haste", "pausa4", "pausa8", "pausa16", "pausa32", "pausaBloco",
    "sustenido", "bemol", "bequadro", "dobrado", "ponto", "acento", "marcato", "fermata", "arcoCima", "arcoBaixo", "arco", "traco", "lixo"];
  const G = 9, E = 5, DIM = G * G * 4 + E * E + 12;
  const caixa = ts => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const t of ts) for (const p of t) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; } return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; };
  function medidas(ts) {
    const b = caixa(ts), e = Math.max(b.w, b.h, 0.12), f = new Float32Array(DIM), ox = b.cx - e / 2, oy = b.cy - e / 2, passo = e / 28;
    let tot = 0;
    const por = (base, n, px, py, v) => { // espalha entre as 4 casas vizinhas
      const x = Math.min(n - 1.001, Math.max(0, px * (n - 1))), y = Math.min(n - 1.001, Math.max(0, py * (n - 1))), i = x | 0, j = y | 0, a = x - i, c = y - j;
      f[base + j * n + i] += v * (1 - a) * (1 - c); f[base + j * n + i + 1] += v * a * (1 - c); f[base + (j + 1) * n + i] += v * (1 - a) * c; f[base + (j + 1) * n + i + 1] += v * a * c;
    };
    for (const t of ts) {
      for (let k = 1; k < t.length; k++) {
        const dx = t[k].x - t[k - 1].x, dy = t[k].y - t[k - 1].y, L = Math.hypot(dx, dy); if (L < 1e-6) continue;
        let a = Math.atan2(dy, dx); if (a < 0) a += Math.PI; a = a / Math.PI * 4; const o = Math.floor(a) % 4, q = a - Math.floor(a), n = Math.max(1, Math.ceil(L / passo));
        for (let i = 0; i < n; i++) { const u = (i + .5) / n, px = (t[k - 1].x + dx * u - ox) / e, py = (t[k - 1].y + dy * u - oy) / e, v = L / n / e; por(o * G * G, G, px, py, v * (1 - q)); por((o + 1) % 4 * G * G, G, px, py, v * q); }
        tot += L;
      }
      const z = t[t.length - 1]; por(G * G * 4, E, (t[0].x - ox) / e, (t[0].y - oy) / e, .5); por(G * G * 4, E, (z.x - ox) / e, (z.y - oy) / e, .5);
    }
    for (let i = 0; i < G * G * 4; i++) f[i] = Math.sqrt(f[i] * 2);
    let k = G * G * 4 + E * E;
    f[k++] = Math.log(b.w + .15); f[k++] = Math.log(b.h + .15); f[k++] = Math.log(tot + .15); f[k++] = Math.min(4, tot / e) / 2; f[k++] = b.w / (b.w + b.h + .05); f[k++] = Math.min(6, tot * tot / (b.w * b.h + .1) / 10);
    f[k + Math.min(5, ts.length) - 1] = 1;
    return f;
  }
  const REDES = []; let exemplos = []; // varias redes votam juntas; a primeira tambem compara com as correcoes da pessoa
  const carregar = p => { REDES.push(montar(p)); };
  function montar(p) { // {dims, dados: base64 de int8, escalas}
    const bin = typeof atob === "function" ? Uint8Array.from(atob(p.dados), c => c.charCodeAt(0)) : new Uint8Array(Buffer.from(p.dados, "base64")), q = new Int8Array(bin.buffer, bin.byteOffset, bin.length);
    const W = []; let o = 0;
    p.camadas.forEach(([a, b, s, vies]) => { const w = new Float32Array(a * b); for (let i = 0; i < w.length; i++) w[i] = q[o + i] * s; o += a * b; W.push({ a, b, w, v: Float32Array.from(vies) }); });
    W.media = Float32Array.from(p.media); W.desvio = Float32Array.from(p.desvio); return W;
  }
  /** Devolve {p: probabilidade por classe, v: vetor da ultima camada}. */
  function votar(W, f) {
    let x = new Float32Array(DIM); for (let i = 0; i < DIM; i++) x[i] = (f[i] - W.media[i]) / W.desvio[i];
    let v = null;
    W.forEach((c, n) => {
      const y = Float32Array.from(c.v);
      for (let i = 0; i < c.a; i++) { const xi = x[i]; if (!xi) continue; const o = i * c.b; for (let j = 0; j < c.b; j++) y[j] += xi * c.w[o + j]; }
      if (n < W.length - 1) for (let j = 0; j < c.b; j++) if (y[j] < 0) y[j] = 0;
      if (n === W.length - 2) v = y; x = y;
    });
    let m = -1e9; for (const z of x) if (z > m) m = z; let s = 0; const p = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) s += p[i] = Math.exp(x[i] - m); for (let i = 0; i < x.length; i++) p[i] /= s;
    return { p, v };
  }
  function classificar(ts, memoria = true) {
    const f = medidas(ts), { p, v } = votar(REDES[0], f); for (let k = 1; k < REDES.length; k++) { const q = votar(REDES[k], f).p; for (let i = 0; i < p.length; i++) p[i] += q[i]; } for (let i = 0; i < p.length; i++) p[i] /= REDES.length;
    if (memoria && exemplos.length) { // o que a pessoa corrigiu pesa mais, quando o desenho e parecido
      const nv = Math.hypot(...v) || 1, voto = new Float32Array(p.length); let forca = 0;
      for (const e of exemplos) { let d = 0; for (let i = 0; i < v.length; i++) d += v[i] * e.v[i]; d /= nv * e.n; const w = Math.max(0, (d - .78) / .22); if (w > 0) { voto[e.c] += w * w; forca = Math.max(forca, w); } }
      const t = voto.reduce((a, b) => a + b, 0); if (t) { const k = .75 * forca; for (let i = 0; i < p.length; i++) p[i] = p[i] * (1 - k) + k * voto[i] / t; }
    }
    return { p, v };
  }
  function ensinar(lista) { exemplos = []; for (const { c, ts } of lista) { const i = CLASSES.indexOf(c); if (i < 0) continue; const { v } = classificar(ts, false); exemplos.push({ c: i, v, n: Math.hypot(...v) || 1 }); } }
  return { CLASSES, DIM, medidas, montar, votar, carregar, classificar, ensinar, caixa };
})();
if (typeof module !== "undefined") module.exports = Rede; if (typeof window !== "undefined") window.Rede = Rede;
