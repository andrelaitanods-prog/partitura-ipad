/* Caneta livre: riscar, circular e escrever por cima da partitura, sem virar nota.
   Cada traco mora dentro do compasso em que foi feito (instrucao <?desenho ...?> no MusicXML): anda com ele, entra no desfazer,
   e guardado junto e chega a quem escreve na mesma partitura. O MuseScore ignora essas instrucoes. */
"use strict";
const Livre = (() => {
  const PINCEIS = { caneta: ["Caneta", .2], lapis: ["Lápis", .2], pincel: ["Pincel", .45], pena: ["Pena", .5], marca: ["Marca-texto", 1.3] };
  const CORES = [["auto", "Cor das notas"], ["#d92b2b", "Vermelho"], ["#e67700", "Laranja"], ["#ffd21f", "Amarelo"], ["#1f9d4d", "Verde"], ["#1b6ef3", "Azul"], ["#7b3fc4", "Roxo"], ["#e64980", "Rosa"], ["#ffffff", "Branco"]];
  const op = cfg.livre = { b: "caneta", cores: { marca: "#ffd21f" }, tam: {}, dela: "#00a3a3", oculto: false, ...(cfg.livre || {}) };
  if (!PINCEIS[op.b]) op.b = "caneta";
  const corDe = b => op.cores[b] || (b === "marca" ? "#ffd21f" : "#1b6ef3"), tamDe = b => op.tam[b] || PINCEIS[b][1], tinta = c => c === "auto" ? COR.nota : c;
  let vivo = null, borracha = false, versao = 0, chave = "", graos = new Map();

  // ---------- pinceis ----------
  /** Textura do lapis: um pedaco de papel com graos, na cor pedida. */
  function grao(c, cor) {
    if (!graos.has(cor)) {
      const k = document.createElement("canvas"); k.width = k.height = 64; const x = k.getContext("2d"); x.fillStyle = cor; let s = 7;
      for (let i = 0; i < 4096; i++) { s = (s * 48271) % 2147483647; const v = s / 2147483647; x.globalAlpha = v < .2 ? .35 : .6 + v * .4; x.fillRect(i % 64, i >> 6, 1, 1); }
      if (graos.size > 24) graos.clear(); graos.set(cor, k);
    }
    return c.createPattern(graos.get(cor), "repeat");
  }
  /** pts: [{x, y, f}] na folha; w: espessura em pixels da folha. */
  function risca(c, b, cor, w, pts) {
    if (!pts.length) return; const n = pts.length, k = tinta(cor); c.save(); c.lineCap = c.lineJoin = "round"; c.strokeStyle = c.fillStyle = k;
    if (b === "marca") {
      c.globalAlpha = .38; c.lineWidth = w; c.beginPath(); c.moveTo(pts[0].x, pts[0].y); if (n === 1) c.lineTo(pts[0].x + .01, pts[0].y);
      for (let i = 1; i < n - 1; i++) c.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2); if (n > 1) c.lineTo(pts[n - 1].x, pts[n - 1].y); c.stroke(); c.restore(); return;
    }
    if (b === "pena") { // ponta chata a 45 graus
      const d = w * .5, e = Math.max(.35, w * .16), q = p => .75 + .5 * (p.f ?? .4); c.lineWidth = e;
      for (let i = 0; i < n; i++) { const p = pts[Math.max(0, i - 1)], u = pts[i], a = d * q(p), z = d * q(u); c.beginPath(); c.moveTo(p.x - a, p.y + a); c.lineTo(p.x + a, p.y - a); c.lineTo(u.x + z, u.y - z); c.lineTo(u.x - z, u.y + z); c.closePath(); c.fill(); c.stroke(); }
      c.restore(); return;
    }
    if (b === "lapis") c.strokeStyle = c.fillStyle = grao(c, k);
    const larg = f => b === "pincel" ? w * (.12 + 2.1 * Math.pow(f, 1.3)) : b === "lapis" ? w * (.55 + .8 * f) : w * (.65 + .8 * f); let m = larg(pts[0].f ?? .4); const ws = pts.map(p => m += (larg(p.f ?? .4) - m) * .35);
    if (b === "pincel" && n > 6) { const r = Math.min(9, Math.floor(n / 3)); for (let i = 0; i < r; i++) { const t = .25 + .75 * i / r; ws[i] *= t; ws[n - 1 - i] *= t; } } // as pontas afinam
    if (n === 1) { c.beginPath(); c.arc(pts[0].x, pts[0].y, ws[0] * .6, 0, 7); c.fill(); c.restore(); return; }
    const meio = i => ({ x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 });
    for (let i = 0; i < n; i++) { const a = i ? meio(i - 1) : pts[0], z = i < n - 1 ? meio(i) : pts[n - 1]; c.lineWidth = Math.max(.3, ws[i]); c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo(pts[i].x, pts[i].y, z.x, z.y); c.stroke(); }
    c.restore();
  }

  // ---------- do papel para o compasso e de volta ----------
  /* Traco pequeno: guarda o centro (parte do compasso) e o resto em espacos, sem deformar. Traco que atravessa compassos: cada ponto sabe em que compasso esta. */
  const E = 50, lidos = new WeakMap();
  function guardar(v) {
    const xs = v.pts.map(p => p.x), ys = v.pts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), cx = (x0 + x1) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, a = alvo(cx, cy); if (!a) return;
    const S = a.q.S, larg = a.q.x1 - a.q.x0, largo = x1 - x0 > .8 * larg, mesmas = geo(a.l).pautas.filter(q => q.p === a.q.p && q.s === a.q.s), ini = largo ? mesmas.find(q => x0 - a.ox < q.x1) || mesmas.at(-1) : a.q;
    let u = null; const pts = v.pts.filter((p, i) => { if (u && i < v.pts.length - 1 && Math.hypot(p.x - u.x, p.y - u.y) < .07 * S) return false; u = p; return true; }), r = [];
    const pos = x => { const q = mesmas.find(q => x - a.ox < q.x1) || mesmas.at(-1); return q.m - ini.m + Math.max(0, (x - a.ox - q.x0) / (q.x1 - q.x0)); };
    for (const p of pts) r.push(largo ? Math.round(pos(p.x) * 2000) : Math.round((p.x - cx) / S * E), Math.round((p.y - a.oy - a.q.topo) / S * E), Math.round(Math.min(1, p.f ?? .4) * 20));
    const d = { b: v.b, c: v.cor, w: +v.w.toFixed(3), s: a.q.s, ...(largo ? { l: 1 } : { a: +((cx - a.ox - a.q.x0) / larg).toFixed(4) }), p: r };
    mudou(() => P.editar(() => { P.tocar(a.q.p, ini.m); P.comp[a.q.p][ini.m].append(P.doc.createProcessingInstruction("desenho", JSON.stringify(d))); }), []);
  }
  const nos = (p, m) => [...P.comp[p][m].childNodes].filter(n => n.nodeType === 7 && n.target === "desenho");
  const ler = no => { if (!lidos.has(no)) { let d = null; try { d = JSON.parse(no.data); if (!PINCEIS[d.b] || !Array.isArray(d.p) || !(d.c === "auto" || /^#[0-9a-f]{6}$/i.test(d.c))) d = null; } catch { /* desenho estragado: ignora */ } lidos.set(no, d); } return lidos.get(no); };
  /** Tracos na folha: [{no, p, m, b, c, w, partes: [[pontos]]}], so das linhas que estao na tela. */
  function achar() {
    const r = [], o = folha.getBoundingClientRect(), v = area.getBoundingClientRect(), alto = (v.top - o.top) / z - 400, baixo = (v.bottom - o.top) / z + 400;
    linhas.forEach((l, il) => {
      if (!l.feita || l.div.offsetTop > baixo || l.div.offsetTop + l.div.offsetHeight < alto) return; const g = geo(l), ox = l.div.offsetLeft, oy = l.div.offsetTop;
      for (const p of new Set(g.pautas.map(q => q.p))) for (let m = l.a; m < l.b; m++) for (const no of nos(p, m)) {
        const d = ler(no); if (!d) continue; const q = g.pautas.find(q => q.p === p && q.m === m && q.s === (d.s || 1)) || g.pautas.find(q => q.p === p && q.m === m); if (!q) continue; const S = q.S, partes = [[]];
        if (!d.l) { const cx = ox + q.x0 + d.a * (q.x1 - q.x0); for (let i = 0; i + 2 < d.p.length; i += 3) partes[0].push({ x: cx + d.p[i] / E * S, y: oy + q.topo + d.p[i + 1] / E * S, f: d.p[i + 2] / 20 }); }
        else { let antes = l; for (let i = 0; i + 2 < d.p.length; i += 3) { const k = Math.min(P.total - 1 - m, Math.floor(d.p[i] / 2000)), n = m + k < l.b ? l : linhas.slice(il).find(n => m + k < n.b); if (!n?.feita) continue; const w = n === l && m + k === q.m ? q : geo(n).pautas.find(w => w.p === p && w.s === q.s && w.m === m + k); if (!w) continue; if (n !== antes) { partes.push([]); antes = n; } partes.at(-1).push({ x: n.div.offsetLeft + w.x0 + (d.p[i] / 2000 - k) * (w.x1 - w.x0), y: n.div.offsetTop + w.topo + d.p[i + 1] / E * w.S, f: d.p[i + 2] / 20 }); } }
        r.push({ no, p, m, b: d.b, c: d.c, w: d.w * S, partes });
      }
    });
    return r;
  }

  // ---------- tela ----------
  const quadro = $("#desenho"), cx2 = quadro.getContext("2d");
  /** So redesenha quando algo mudou de lugar: a tinta azul se repinta a cada movimento da caneta. */
  function pintarLivre(o, a) {
    const dp = devicePixelRatio || 1, k = [o.left - a.left, o.top - a.top, z, dp, a.width, a.height, versao, desenhar.n, COR.nota, op.oculto].join(); if (k === chave) return; chave = k;
    if (quadro.width !== tela.width || quadro.height !== tela.height) { quadro.width = tela.width; quadro.height = tela.height; } quadro.style.cssText = tela.style.cssText;
    cx2.setTransform(1, 0, 0, 1, 0, 0); cx2.clearRect(0, 0, quadro.width, quadro.height); if (!P || op.oculto) return; cx2.setTransform(dp * z, 0, 0, dp * z, dp * (o.left - a.left), dp * (o.top - a.top));
    const l = achar(); for (const marca of [true, false]) for (const d of l) if ((d.b === "marca") === marca) { cx2.globalAlpha = d.sai ? .2 : 1; for (const t of d.partes) risca(cx2, d.b, d.c, d.w, t); }
  }
  const desce = p => { if (op.oculto) { op.oculto = false; versao++; barra(); } if (borracha) { vivo = { apaga: true, sai: new Set(), l: achar(), p, ini: p }; apaga(p); return; } const a = alvo(p.x, p.y), S = a?.q.S || 9; vivo = { b: op.b, cor: corDe(op.b), w: tamDe(op.b), S, pts: [p] }; };
  function anda(p) { if (!vivo) return; if (vivo.apaga) { apaga(p); return; } const u = vivo.pts.at(-1); if (Math.hypot(p.x - u.x, p.y - u.y) > .5 / z) vivo.pts.push(p); }
  const perto = (d, p, R) => d.partes.some(t => t.some((q, i) => { const a = t[i - 1] || q, L = (q.x - a.x) ** 2 + (q.y - a.y) ** 2, u = L ? Math.max(0, Math.min(1, ((p.x - a.x) * (q.x - a.x) + (p.y - a.y) * (q.y - a.y)) / L)) : 0; return Math.hypot(a.x + (q.x - a.x) * u - p.x, a.y + (q.y - a.y) * u - p.y) < R + d.w / 2; }));
  function apaga(p) { vivo.p = p; vivo.r = 9 / z; for (const d of vivo.l) if (!vivo.sai.has(d) && perto(d, p, vivo.r)) vivo.sai.add(d); }
  function tirar(ds) { if (!ds.length) return; mudou(() => P.editar(() => { for (const d of ds) P.tocar(d.p, d.m); for (const d of ds) d.no.remove(); }), []); versao++; pintar(); }
  function sobe(tipo) {
    const v = vivo; vivo = null; if (!v) return; if (v.apaga) { if (tipo === "pen" && !v.sai.size && Math.hypot(v.p.x - v.ini.x, v.p.y - v.ini.y) < 4.5 / z) toque2({ cx: v.p.x, cy: v.p.y }); else ult = null; tirar([...v.sai]); return; }
    const c = Rede.caixa([v.pts]); if (tipo === "pen" && Math.max(c.w, c.h) < 4.5 / z) { if (toque2(c)) return; } else ult = null;
    guardar(v); versao++; pintar();
  }
  /** Dois toques com a ponta trocam entre pincel e borracha, como no lapis. */
  let ult = null; function toque2(c) { const agora = performance.now(), u = ult; ult = { q: agora, x: c.cx, y: c.cy }; if (!u || agora - u.q > 420 || Math.hypot(u.x - c.cx, u.y - c.cy) > 9 / z) return false; ult = null; const t = P.pilha.at(-1); if (!borracha && t && t === mudou.u && !t.tudo && [...t.antes.keys()].length === 1) desfazer(); borracha = !borracha; barra(); avisar(borracha ? "Borracha do desenho. Dois toques voltam ao pincel." : "Pincel.", 1500); return true; }
  /** O traco que esta sendo feito, na camada de cima. */
  function pintarVivo(c) {
    if (!vivo) return; if (!vivo.apaga) return risca(c, vivo.b, vivo.cor, vivo.w * vivo.S, vivo.pts);
    c.globalAlpha = .75; for (const d of vivo.sai) for (const t of d.partes) risca(c, "marca", COR.papel, d.w * 1.3 + 2, t); c.globalAlpha = 1;
    c.strokeStyle = "#8a4b4b"; c.lineWidth = 1.5 / z; c.beginPath(); c.arc(vivo.p.x, vivo.p.y, vivo.r, 0, 7); c.stroke();
  }

  // ---------- barra dos pinceis ----------
  const salva = () => { clearTimeout(salva.t); salva.t = setTimeout(salvarCfg, 300); };
  function amostra(k, b) {
    const dp = devicePixelRatio || 1, c = k.getContext("2d"), W = 54, H = 24; k.width = W * dp; k.height = H * dp; c.scale(dp, dp); const w = Math.max(1.4, Math.min(11, tamDe(b) * 9));
    risca(c, b, corDe(b), w, Array.from({ length: 26 }, (_, i) => ({ x: 7 + i * 1.6, y: 12 - 5 * Math.sin(i / 25 * Math.PI * 2), f: .15 + .6 * Math.sin(i / 25 * Math.PI) })));
  }
  function barra() {
    const e = $("#pinceis"), liga = !!P && ferr === "livre"; e.hidden = !liga; document.body.classList.toggle("desenhando", liga); // so desenha por cima: nada embaixo recebe toque
    if (!liga) return; const cor = corDe(op.b), dela = !CORES.some(c => c[0] === cor);
    e.innerHTML = `<div class="gr">${Object.entries(PINCEIS).map(([k, [n]]) => `<button data-b="${k}" class="${!borracha && k === op.b ? "on" : ""}" aria-pressed="${!borracha && k === op.b}"><canvas></canvas>${n}</button>`).join("")}<button data-l="borracha" class="${borracha ? "on" : ""}" aria-pressed="${borracha}"><i class="bor"></i>Borracha</button></div>
      <div class="gr cor">${CORES.map(([c, n]) => `<button data-c="${c}" class="${c === cor ? "on" : ""}" aria-label="${n}" title="${n}" style="--c:${tinta(c)}"></button>`).join("")}<label class="${dela ? "on" : ""}" title="Outra cor" style="--c:${dela ? cor : op.dela}"><input type="color" value="${dela ? cor : op.dela}" aria-label="Outra cor"></label></div>
      <div class="gr"><label class="tam">Espessura<input type="range" min="0" max="100" value="${Math.round(Math.sqrt((tamDe(op.b) - .06) / 2.94) * 100)}"></label><button data-l="ver">${op.oculto ? "Mostrar" : "Esconder"}</button><button data-l="limpar">Limpar</button><button data-l="fechar" class="forte">Pronto</button></div>`;
    e.querySelectorAll("[data-b] canvas").forEach(k => amostra(k, k.parentNode.dataset.b));
    e.querySelector("[type=range]").oninput = x => { op.tam[op.b] = +(.06 + 2.94 * (x.target.value / 100) ** 2).toFixed(3); amostra(e.querySelector(`[data-b="${op.b}"] canvas`), op.b); salva(); };
    const c = e.querySelector("[type=color]"); c.oninput = () => { op.dela = op.cores[op.b] = c.value; c.parentNode.style.setProperty("--c", c.value); amostra(e.querySelector(`[data-b="${op.b}"] canvas`), op.b); salva(); }; c.onchange = () => { borracha = false; barra(); };
  }
  $("#pinceis").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.b) { op.b = d.b; borracha = false; } else if (d.c) { op.cores[op.b] = d.c; borracha = false; } else if (d.l === "borracha") borracha = !borracha;
    else if (d.l === "ver") { op.oculto = !op.oculto; versao++; pintar(); } else if (d.l === "fechar") { ferramenta("lapis"); return; }
    else if (d.l === "limpar") { const n = P.comp.reduce((s, c, p) => s + c.reduce((t, _, m) => t + nos(p, m).length, 0), 0); if (!n) { avisar("Não há desenhos nesta partitura."); return; } janela(`<h2>Limpar os desenhos?</h2><p>Saem ${n === 1 ? "o único traço" : `os ${n} traços`} da caneta livre em toda a partitura. As notas ficam. O botão Desfazer traz tudo de volta.</p><div class="fim"><button data-x="fechar">Cancelar</button><button class="forte" data-x="limpa">Limpar</button></div>`, { limpa: () => { dlg.close(); const l = []; P.comp.forEach((c, p) => c.forEach((_, m) => nos(p, m).forEach(no => l.push({ no, p, m })))); tirar(l); } }); return; }
    salva(); barra();
  });
  /** A borracha comum so apaga desenho se nao pegou nenhuma nota nem sinal. */
  const borrar = l => { if (op.oculto) return false; const R = 8 / z, ds = achar().filter(d => l.some(p => perto(d, p, R))); tirar(ds); return ds.length > 0; };
  return { desce, anda, sobe, pintar: pintarLivre, pintarVivo, barra, borrar, larga: () => { vivo = null; }, get vivo() { return vivo; }, mudou: () => versao++, achar, risca };
})();
