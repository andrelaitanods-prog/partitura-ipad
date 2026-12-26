/* Navegacao e comandos no jeito do StaffPad: o Pencil escreve, os dedos navegam e escolhem.
   Nada aqui usa a rolagem do Safari: ela cortava os tracos do Pencil no meio. */
"use strict";
const palco = $("#palco"); let z = 1, largF = 0;
function ajustarPalco() {
  largF = area.clientWidth; folha.style.width = largF + "px"; folha.style.minHeight = area.clientHeight / z + "px"; folha.style.transform = z === 1 ? "" : `scale(${z})`; folha.style.setProperty("--iz", 1 / z);
  palco.style.width = largF * z + "px"; palco.style.height = folha.offsetHeight * z + "px"; const b = $("#zoom"); b.hidden = Math.abs(z - 1) < .02; b.textContent = Math.round(z * 100) + "%";
}
new ResizeObserver(() => { palco.style.height = folha.offsetHeight * z + "px"; }).observe(folha);
function irZoom(n, cx, cy) {
  n = Math.min(5, Math.max(.3, n)); if (Math.abs(n - 1) < .03) n = 1; const o = folha.getBoundingClientRect(), px = (cx - o.left) / z, py = (cy - o.top) / z; z = n; ajustarPalco();
  const q = folha.getBoundingClientRect(); area.scrollLeft += q.left + px * z - cx; area.scrollTop += q.top + py * z - cy; pintar();
}
const zoomMeio = n => { const r = area.getBoundingClientRect(); irZoom(n, r.left + r.width / 2, r.top + r.height / 3); };
$("#zoom").onclick = () => zoomMeio(1);
area.addEventListener("wheel", e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); irZoom(z * Math.exp(-e.deltaY * .0025), e.clientX, e.clientY); }, { passive: false });
for (const n of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(n, e => e.preventDefault());

// ---------- dedos ----------
const dedos = new Map(); let gest = null, solta = 0, segura = 0, toques = [], ultCaneta = 0;
const meio = () => { const l = [...dedos.values()], n = l.length, x = l.reduce((s, d) => s + d.x, 0) / n, y = l.reduce((s, d) => s + d.y, 0) / n; return { x, y, r: l.reduce((s, d) => s + Math.hypot(d.x - x, d.y - y), 0) / n }; };
const tintaAberta = () => blocos.some(b => b.ts.length) || LetraCaneta.tinta.length > 0 || CifraCaneta.tinta.length > 0;
function largarDedos() { dedos.clear(); gest = null; clearTimeout(segura); cancelAnimationFrame(solta); folha.style.willChange = ""; }
function dedoDesce(e) {
  cancelAnimationFrame(solta); if (idCaneta !== null && !cfg.dedo) return; if (performance.now() - ultCaneta < 250 && e.pointerType === "touch") return; // palma logo depois do Pencil
  if (dedos.size >= 3) return; try { area.setPointerCapture(e.pointerId); } catch { /* evento simulado */ }
  dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), g: Math.max(e.width || 0, e.height || 0), sh: e.shiftKey, mouse: e.pointerType === "mouse" });
  clearTimeout(segura); const m = meio(); gest = { n: Math.max(dedos.size, gest?.n || 0), m0: m, m, z0: z, mexeu: gest?.mexeu && dedos.size > 1, v: [], alca: dedos.size === 1 && ferr !== "livre" ? alcaEm(e.clientX, e.clientY) : null, t: gest?.t || performance.now() };
  if (dedos.size === 1 && !gest.alca) { const x = e.clientX, y = e.clientY; if (ferr !== "livre" && !(tintaAberta() && temCaneta)) segura = setTimeout(() => { if (gest && !gest.mexeu && dedos.size === 1) { gest.menu = true; menuEm(x, y); } }, 500); }
}
function dedoMove(e) {
  const d = dedos.get(e.pointerId); if (!d || !gest) return; d.x = e.clientX; d.y = e.clientY; const m = meio();
  if (!gest.mexeu) { if (Math.hypot(m.x - gest.m0.x, m.y - gest.m0.y) < 9 && Math.abs(m.r - gest.m0.r) < 7) return; gest.mexeu = true; clearTimeout(segura); fecharMenu(); if (dedos.size === 2) folha.style.willChange = "transform"; }
  if (gest.menu) return; if (gest.alca) return esticar(d.x, d.y);
  if (dedos.size === 3) { gest.m = m; return; } if (gest.n === 3) return;
  area.scrollLeft -= m.x - gest.m.x; area.scrollTop -= m.y - gest.m.y;
  if (dedos.size === 2 && gest.m0.r > 5) irZoom(gest.z0 * m.r / gest.m0.r, m.x, m.y); else pintar();
  const t = performance.now(); gest.v.push({ t, x: m.x, y: m.y }); while (gest.v.length > 2 && t - gest.v[0].t > 90) gest.v.shift(); gest.m = m;
}
function dedoSobe(e) {
  const d = dedos.get(e.pointerId); if (!d) return; const g = gest, n = dedos.size, t = performance.now(); dedos.delete(e.pointerId); clearTimeout(segura);
  if (n > 1) { if (g.n === 3 && n === 3) tresDedos(g, t); if (g.n < 3) { const m = meio(); Object.assign(g, { m, m0: m, z0: z, v: [] }); } folha.style.willChange = ""; return; }
  gest = null; folha.style.willChange = ""; if (e.type === "pointercancel" || g.menu || g.n === 3) return; if (g.alca) { marcar(); return; }
  if (g.mexeu) { const a = g.v[0], b = g.v.at(-1); if (a && b && b.t > a.t && t - b.t < 60) deslizar((a.x - b.x) / (b.t - a.t), (a.y - b.y) / (b.t - a.t)); return; }
  if (g.n === 1 && t - d.t < 450 && !(d.g > 70 && !d.mouse)) tocouDedo(d, t);
}
function deslizar(vx, vy) { let u = performance.now(); const f = a => { const dt = Math.min(40, a - u); u = a; area.scrollLeft += vx * dt; area.scrollTop += vy * dt; pintar(); const k = .996 ** dt; vx *= k; vy *= k; if (Math.hypot(vx, vy) > .03) solta = requestAnimationFrame(f); }; solta = requestAnimationFrame(f); }
/** Tres dedos: esquerda desfaz, direita refaz, juntar copia, abrir cola, tocar mostra os comandos. */
function tresDedos(g, t) {
  if (g.feito) return; g.feito = true; const dx = g.m.x - g.m0.x, r = g.m.r / (g.m0.r || 1);
  if (ferr === "livre") { if (Math.abs(dx) > 50) (dx < 0 ? desfazer : refazer)(); return; }
  if (r < .72) copiar(); else if (r > 1.35) colar(); else if (dx < -50) desfazer(); else if (dx > 50) refazer(); else if (t - g.t < 500) { barraFixa = !barraFixa; comandos(); }
}
/** O dedo tocou num compasso sem tinta, e a caneta ja parou: nao e a palma. */
function dedoLonge(d) { const o = folha.getBoundingClientRect(), a = alvo((d.x - o.left) / z, (d.y - o.top) / z); return !!a && !blocos.some(b => b.ts.length && b.m === a.q.m && b.p === a.q.p && b.s === a.q.s); }
function tocouDedo(d, t) {
  if (ferr === "livre") { fecharMenu(); return; } // desenhando, o dedo so rola e da zoom
  toques = toques.filter(q => t - q.t < 380 && Math.hypot(q.x - d.x, q.y - d.y) < 30); toques.push({ t, x: d.x, y: d.y });
  if (tintaAberta() && temCaneta && !(t - ultCaneta > 1200 && dedoLonge(d))) return; // com o Pencil em uso, quem fecha o compasso e o Pencil (a palma nao pode converter)
  if (tintaAberta()) { if (blocos.some(b => b.ts.length && !b.ruim)) { entender(false); return; } }
  const o = folha.getBoundingClientRect(), p = { x: (d.x - o.left) / z, y: (d.y - o.top) / z }, a = alvo(p.x, p.y); fecharOpcoes(); fecharMenu(); if (!a) return;
  const S = a.q.S, fora = a.y < a.q.topo - 3 * S || a.y > a.q.topo + 7 * S || a.x > a.q.x1 + S, iP = pautasVis().findIndex(x => x.p === a.q.p && x.s === a.q.s);
  if (carimbo) { const id = notaPerto(a); if (id) usarCarimbo(id); return; }
  if (clip?.tipo === "notas" && colando) { colarEm(p); return; }
  if (toques.length === 1 && Revisor.toca(p, d.x, d.y)) return;
  if (toques.length === 1 && (campoPerto(d.x, d.y) || (soltarLaco(), dedoNoSinal(d, p)))) return;
  if (toques.length >= 2 && fora) { desmarcar(); return; }
  if (toques.length >= 3 && a.x < a.q.ini) { selB = { i0: iP, i1: iP, m0: 0, m1: P.total - 1 }; sel = []; marcar(); return; } // tres toques na clave: a pauta toda
  if (fora) { desmarcar(); return; }
  const id = notaEm(p.x, p.y, 1.1, .8); if (id && toques.length === 1) { selB = null; selecionar(id, d.sh); if (!d.sh) abrirOpcoes(id); return; }
  tocarFolha(p); sel = []; if (d.sh && selB) selB = { i0: Math.min(selB.i0, iP), i1: Math.max(selB.i1, iP), m0: Math.min(selB.m0, a.q.m), m1: Math.max(selB.m1, a.q.m) }; else selB = selB && selB.m0 === a.q.m && selB.m1 === a.q.m && selB.i0 === iP && toques.length === 1 ? null : { i0: iP, i1: iP, m0: a.q.m, m1: a.q.m };
  marcar();
}
function desmarcar() { soltarLaco(); selB = null; sel = []; entrada = false; colando = false; carimbo = null; if (ferr === "laco") ferr = "lapis"; fecharOpcoes(); fecharMenu(); marcar(); }
function notaPerto(a) { let m = null; for (const [id, n] of geo(a.l).notas) { if (n.pausa) continue; const s = P.achar(id); if (!s || s.p !== a.q.p || s.s !== a.q.s) continue; const d = Math.abs(n.x - a.x) + .2 * Math.abs(n.y - a.y); if (d < a.q.S * 4 && (!m || d < m.d)) m = { id, d }; } return m?.id; }

// ---------- compassos escolhidos ----------
let selB = null, clip = null, colando = false, carimbo = null, barraFixa = false;
const pautasSel = () => pautasVis().slice(selB.i0, selB.i1 + 1);
function caixasSel(s) { const r = []; for (const l of linhas) { if (!l.feita || l.b <= s.m0 || l.a > s.m1) continue; const q = geo(l).pautas, a = q.filter(x => x.m >= s.m0 && x.m <= s.m1); if (!a.length) continue; const v = pautasVis(), d = a.filter(x => { const i = v.findIndex(y => y.p === x.p && y.s === x.s); return i >= s.i0 && i <= s.i1; }); if (!d.length) continue;
  const S = d[0].S; r.push({ x0: l.div.offsetLeft + Math.min(...d.map(x => x.x0)), x1: l.div.offsetLeft + Math.max(...d.map(x => x.x1)), y0: l.div.offsetTop + Math.min(...d.map(x => x.topo)) - S, y1: l.div.offsetTop + Math.max(...d.map(x => x.topo + 4 * x.S)) + S, S }); } return r; }
function pintarSel(c) {
  if (!P) return; const p = (s, cor, borda) => caixasSel(s).forEach(b => { c.fillStyle = cor; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); if (borda) { c.strokeStyle = borda; c.lineWidth = 1.5 / z; c.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); } });
  if (clip?.onde) p(clip.onde, clip.cortado ? "#e0332a2b" : "#ffd40040"); if (!selB) return; p(selB, COR.sel + "2b", COR.sel);
  const k = caixasSel(selB); if (k.length) for (const [x, y] of [[k[0].x0, k[0].y0], [k.at(-1).x1, k.at(-1).y1]]) { c.beginPath(); c.arc(x, y, 8 / z, 0, 7); c.fillStyle = COR.sel; c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 2 / z; c.stroke(); }
}
function alcaEm(cx, cy) {
  if (!selB) return null; const o = folha.getBoundingClientRect(), k = caixasSel(selB); if (!k.length) return null; const x = (cx - o.left) / z, y = (cy - o.top) / z, d = (a, b) => Math.hypot(a - x, b - y) * z;
  return d(k.at(-1).x1, k.at(-1).y1) < 26 ? { fixoM: selB.m0, fixoI: selB.i0 } : d(k[0].x0, k[0].y0) < 26 ? { fixoM: selB.m1, fixoI: selB.i1 } : null;
}
function esticar(cx, cy) { const h = gest?.alca || arrasto?.alca; if (!h) return; const o = folha.getBoundingClientRect(), a = alvo((cx - o.left) / z, (cy - o.top) / z); if (!a) return; const i = pautasVis().findIndex(x => x.p === a.q.p && x.s === a.q.s); selB = { m0: Math.min(h.fixoM, a.q.m), m1: Math.max(h.fixoM, a.q.m), i0: Math.min(h.fixoI, i), i1: Math.max(h.fixoI, i) }; pintar(); comandos(); }

function copiar(cortar) {
  if (selB) { clip = P.copiar(pautasSel(), selB.m0, selB.m1); clip.onde = { ...selB }; clip.cortado = !!cortar; if (cortar) { const ps = pautasSel(), s = selB; mudou(() => P.esvaziar(ps, s.m0, s.m1)); } avisar(cortar ? "Recortado. Escolha outro compasso e toque em Colar." : "Copiado. Escolha outro compasso e toque em Colar."); selB = null; marcar(); return; }
  if (!sel.length && !lacados.length) return avisar("Escolha um compasso ou notas primeiro."); const c = tentar(() => P.copiarNotas(sel, dirsDoLaco())); if (!c) return; clip = c; if (cortar) apagarLaco(); sel = []; colando = true; if (ferr === "laco") ferr = "lapis"; marcar(); avisar("Copiado. Toque com o dedo ou o Pencil onde quer colar.", 3500);
}
/** Sinais (dinamica, texto, crescendo) circulados com o laco, alem das notas em sel. */
let lacados = [];
function soltarLaco() { for (const a of lacados) a.g.classList.remove("sel"); lacados = []; }
const dirsDoLaco = () => { const vi = new Set(); return lacados.map(a => a.achado).filter(x => x && !vi.has(x.o.el) && vi.add(x.o.el)).map(x => ({ p: x.q.p, s: x.q.s, m: x.q.m, t: x.o.t, el: x.o.el, fim: x.e.localName === "wedge" ? x.fim : null })).filter(x => x.el.getElementsByTagName("wedge").length === 0 || x.fim); };
function apagarLaco() { const l = lacados; mudou(() => P.editar(() => { for (const a of l) acharSinal(a)?.f(); if (sel.length) P.apagar(sel.filter(id => P.nota(id))); })); lacados = []; sel = []; }
/** Cola no tempo tocado: junto da nota que estiver ali ou no tempo mais proximo do compasso vazio. Da para colar varias vezes. */
/** Compassos inteiros vao para o comeco do compasso tocado. Um trecho, num compasso vazio, fica no mesmo tempo de onde saiu: tanto faz onde se toca. */
function ondeColar(q, m, senao) {
  const d = P.ler(q.p, m), vazio = [...d.vozes.values()].every(v => v.s !== q.s || v.evs.every(e => P.ehVaga(e))); if (clip.cheio) return { p: q.p, s: q.s, vi, m, t: 0, limpa: !vazio };
  if (vazio && clip.t0 !== undefined) { const t = clip.t0 * P.D / clip.D; return { p: q.p, s: q.s, vi, m, t: t < d.len - 1 ? t : 0 }; } const x = senao(); return { p: q.p, s: q.s, vi, m: x.m, t: x.t };
}
const porClip = o => P.editar(() => { if (o.limpa) { const i = P.pautas.findIndex(q => q.p === o.p && q.s === o.s); const m1 = Math.min(P.total - 1, o.m + clip.compassos - 1); for (const k of new Set(clip.evs.map(e => e.i))) if (P.pautas[i + k]) P.esvaziar([P.pautas[i + k]], o.m, m1); } return P.colarNotas(clip, o); });
function colarEm(p) {
  const a = alvo(p.x, p.y); if (!a) return; const b = { p: a.q.p, s: a.q.s, m: a.q.m, ref: refDe(a.l, a.q) };
  const o = ondeColar(b, b.m, () => { const X = (p.x - b.ref.x0) / a.q.S, id = notaEm(p.x, p.y, 1.3, 9), n = id && P.achar(id); return n && n.p === b.p && n.s === b.s ? n : tempoEm(b, X); });
  cursor = { p: o.p, s: o.s, vi, m: o.m, t: o.t }; const r = mudou(() => porClip(o)); if (!r) return; soltarLaco(); sel = r; selB = null; colando = true; marcar(); comandos(); avisar(clip.cheio ? "Compasso colado. Toque em outro para colar de novo." : "Colado. Toque em outro lugar para colar de novo.", 2500);
}
function colar() {
  if (!clip) return avisar("Nada copiado ainda.");
  if (clip.tipo === "barras") { const s = selB || (cursor && { m0: cursor.m, i0: pautasVis().findIndex(x => x.p === cursor.p && x.s === cursor.s) }); if (!s) return avisar("Escolha onde colar."); const v = pautasVis(); mudou(() => P.colar(clip, s.i0, s.m0, v)); selB = { i0: s.i0, i1: Math.min(v.length, s.i0 + clip.n) - 1, m0: s.m0, m1: s.m0 + clip.compassos.length - 1 }; clip.onde = null; marcar(); return; }
  if (!cursor) return avisar("Toque onde quer colar."); const o = ondeColar(cursor, cursor.m, () => cursor); const r = mudou(() => porClip(o)); if (r) { sel = r; selB = null; marcar(); }
}
const alvosNotas = () => selB ? P.notasDe(pautasSel(), selB.m0, selB.m1) : sel.filter(id => P.altura(P.nota(id)));
function inverterHastes() {
  const dir = new Map(); for (const id of alvosNotas()) { const a = P.achar(id), l = linhaDe(a.m), n = geo(l).notas.get(id); if (!n || n.hasteY === undefined) continue; dir.set(a.e.els[0].getAttribute("id"), n.hasteY < n.y ? "down" : "up"); } if (dir.size) mudou(() => P.hastes(dir));
}
const ACOES_BARRA = {
  apagar: () => { if (selB) { const ps = pautasSel(), s = selB; mudou(() => P.esvaziar(ps, s.m0, s.m1)); } else apagarLaco(); marcar(); }, recortar: () => copiar(true), copiar: () => copiar(false), colar, inverter: inverterHastes, transpor: () => janelaTranspor(),
  tudo: () => { selB = { i0: 0, i1: pautasVis().length - 1, m0: 0, m1: P.total - 1 }; sel = []; marcar(); }, mais: () => { const n = selB.m1 - selB.m0 + 1, m = selB.m0; mudou(() => P.inserirCompassos(m, n)); marcar(); },
  menos: () => { const s = selB; if (s.m1 - s.m0 + 1 >= P.total) return avisar("A partitura precisa de pelo menos um compasso."); selB = null; mudou(() => P.editar(() => { for (let m = s.m1; m >= s.m0; m--) P.tirarCompasso(m); })); cursor = null; marcar(); },
  vozes: () => { const s = selB, ps = pautasSel(); mudou(() => P.trocarVozes(ps, s.m0, s.m1, 0, 1)); }, quialtera: () => mudou(() => P.virarQuialtera(sel)), desfazer: () => desfazer(), refazer: () => refazer(), fechar: () => { barraFixa = false; clip && (clip.onde = null); desmarcar(); }
};
function comandos() {
  const c = $("#comandos"), notas = !selB && (sel.length > 1 || lacados.length || (sel.length && ferr === "laco")); if (!P || !(selB || notas || barraFixa || colando || carimbo)) { c.hidden = true; return; }
  const b = (k, n, on = true) => `<button data-c="${k}" ${on ? "" : "disabled"}>${n}</button>`;
  c.innerHTML = (carimbo ? `<span>Toque nas notas que recebem <b>${esc(carimbo.nome)}</b></span>` : colando && !selB && !notas ? "<span>Toque onde colar</span>" : colando && lacados.feito ? "<span><b>Copiado.</b> Toque onde quer colar</span>" : "") + (selB || notas ? b("apagar", "Apagar") + b("recortar", "Recortar") + b("copiar", "Copiar") : barraFixa && !carimbo ? b("copiar", "Copiar", sel.length) : "") + (clip && !carimbo && !(colando && !selB) ? b("colar", "Colar") : "") +
    (selB ? b("tudo", "Selecionar tudo") + b("mais", "+ Compassos") + b("menos", "− Compassos") + (selB.m1 > selB.m0 ? b("juntar", "Juntar compassos") : "") : "") + (selB || notas ? b("inverter", "Inverter hastes") + b("transpor", "Transpor") : "") + (selB ? b("vozes", "Trocar vozes 1 e 2") : "") + (notas ? b("quialtera", "Quiáltera") : "") + (barraFixa ? b("desfazer", "Desfazer", P.pilha.length) + b("refazer", "Refazer", P.refeitos.length) : "") + b("fechar", "✕");
  c.hidden = false;
}
$("#comandos").onclick = e => { const b = e.target.closest("button"); if (!b) return; fecharMenu(); fecharOpcoes(); ACOES_BARRA[b.dataset.c](); pintar(); comandos(); };

function janelaTranspor() {
  const ids = alvosNotas(), s = selB; if (!ids.length) return avisar("Não há notas para transpor aqui.");
  const I = [["Mesma nota, meio tom", 0, 1], ["2ª menor", 1, 1], ["2ª maior", 1, 2], ["3ª menor", 2, 3], ["3ª maior", 2, 4], ["4ª justa", 3, 5], ["4ª aumentada", 3, 6], ["5ª diminuta", 4, 6], ["5ª justa", 4, 7], ["6ª menor", 5, 8], ["6ª maior", 5, 9], ["7ª menor", 6, 10], ["7ª maior", 6, 11], ["8ª justa", 7, 12], ["9ª menor", 8, 13], ["9ª maior", 8, 14], ["10ª menor", 9, 15], ["10ª maior", 9, 16], ["11ª justa", 10, 17], ["12ª justa", 11, 19], ["13ª maior", 12, 21], ["15ª justa", 14, 24]], todas = s && s.i0 === 0 && s.i1 === P.pautas.length - 1;
  janela(`<h2>Transpor</h2><label>Intervalo<select id="ti">${I.map((x, i) => `<option value="${i}" ${i === 2 ? "selected" : ""}>${x[0]}</option>`).join("")}</select></label>${todas ? `<label class="chk"><input type="checkbox" id="tk" checked> Mudar também a armadura</label>` : ""}<div class="fim"><button data-x="fechar">Cancelar</button><button data-x="vai|-1">Para baixo</button><button class="forte" data-x="vai|1">Para cima</button></div>`, {
    vai: d => { const [, g, n] = I[$("#ti").value], k = $("#tk")?.checked && g; dlg.close(); mudou(() => P.editar(() => {
      if (k) { const df = d * (7 * n - 12 * g), quinta = f => { while (f > 7) f -= 12; while (f < -7) f += 12; return f; }, crom = P.partes.findIndex((_, p) => P.estado(p, 0).cromatico % 12 === 0), r = Math.max(0, crom), volta = s.m1 + 1 < P.total ? P.estado(r, s.m1 + 1).fifths : null, muda = [];
        for (let m = s.m0; m <= s.m1; m++) if (m === s.m0 || P.estado(r, m).fifths !== P.estado(r, m - 1).fifths) muda.push([m, quinta(P.estado(r, m).fifths + df)]); for (const [m, f] of muda) P.armadura(m, f); if (volta !== null) P.armadura(s.m1 + 1, volta); }
      P.transpor(ids, d * g, d * n);
    }), [...Array(P.total).keys()]); marcar(); }
  });
}

// ---------- tocar e segurar: menu ----------
function fecharMenu() { $("#menu").hidden = true; }
function menu(x, y, itens, titulo) {
  const m = $("#menu"); m.classList.remove("dins"); m.innerHTML = (titulo ? `<b>${titulo}</b>` : "") + itens.map((i, k) => `<button data-i="${k}">${i[0]}</button>`).join(""); m.hidden = false; m.style.left = Math.max(6, Math.min(innerWidth - m.offsetWidth - 6, x - 20)) + "px"; m.style.top = Math.max(6, Math.min(innerHeight - m.offsetHeight - 6, y + 12)) + "px"; m.scrollTop = 0;
  m.onclick = e => { const b = e.target.closest("button"); if (!b) return; fecharMenu(); itens[+b.dataset.i][1](); };
}
function pedir(titulo, campos, ok) { janela(`<h2>${titulo}</h2>${campos.map(([id, nome, v, tipo]) => `<label>${nome}<input type="${tipo || "text"}" id="${id}" value="${esc(v ?? "")}"></label>`).join("")}<div class="fim"><button data-x="fechar">Cancelar</button><button class="forte" data-x="ok">Aplicar</button></div>`, { ok: () => { const r = campos.map(c => $("#" + c[0]).value.trim()); dlg.close(); ok(...r); } }); }
function menuEm(cx, cy) {
  if (!P) return; const o = folha.getBoundingClientRect(), px = (cx - o.left) / z, py = (cy - o.top) / z, a = alvo(px, py); if (!a) return; fecharOpcoes(); const { q } = a, m = q.m, S = q.S, id = notaEm(px, py, 1.1, .9);
  if (a.x < q.x0 - S) return menu(cx, cy, [["Mostrar ou esconder pautas…", janelaPautas]], P.pautas.find(x => x.p === q.p && x.s === q.s).nome);
  const aplica = f => { mudou(f); if (cursor) cursor.t = 0; remontar(); }, perto = notaPerto(a), texto1 = acima => pedir(acima ? "Texto acima da pauta" : "Texto abaixo da pauta", [["tx", "Texto (arco, pizz., dolce…)", ""]], t => { const n = perto || eventos(q.p, m, q.s, 0).evs[0]?.els[0].getAttribute("id"); if (t && n) mudou(() => P.textoLivre(n, t, acima)); });
  if (id && !P.auto.has(id)) { const e = P.achar(id).e; selB = null; if (!sel.includes(id)) selecionar(id); return menu(cx, cy, [...(e.tup ? [["Desfazer quiáltera", () => mudou(() => P.desfazerQuialtera(id))]] : [["Criar quiáltera", () => quialteraDe(id)]]), ["Inverter haste", inverterHastes], ["Dinâmica, texto e mais…", janelaInserir], ["Copiar", () => copiar()], ["Apagar", apagarSel]]); }
  if (Math.abs(a.x - q.x1) < 1.1 * S && a.y > q.topo - S && a.y < q.topo + 5 * S) return menu(cx, cy, [["Simples", "regular"], ["Dupla", "light-light"], ["Final", "light-heavy"], ["Tracejada", "dashed"], ["Pontilhada", "dotted"], ["Invisível", "none"], ["Fim de repetição", "repete"], ...(m + 1 < P.total ? [["Começo de repetição", "inicia"]] : [])].map(([n, t]) => [n, () => aplica(() => P.barra(t === "inicia" ? m + 1 : m, t))]), "Barra de compasso");
  if (a.y < q.topo - 1.5 * S) return menu(cx, cy, [["Inserir texto…", () => texto1(true)], ["Andamento…", () => pedir("Andamento no compasso " + (m + 1), [["at", "Texto (Allegro, Andante…)", ""], ["ab", "Semínimas por minuto", "", "number"]], (t, b) => mudou(() => P.andamento(m, t, +b || 0)))]]);
  if (a.y > q.topo + 5.5 * S) return menu(cx, cy, [["Inserir texto…", () => texto1(false)], ["Dinâmica…", () => { if (perto) selecionar(perto); janelaInserir(); }]]);
  const e = P.estado(q.p, m), sB = selB && m >= selB.m0 && m <= selB.m1 ? selB : { m0: m, m1: m }, formula = (b, t) => aplica(() => P.formula(m, b, t));
  menu(cx, cy, [
    [`Fórmula de compasso (${e.beats}/${e.tipo})`, () => menu(cx, cy, [...[[4, 4], [3, 4], [2, 4], [5, 4], [2, 2], [3, 8], [6, 8], [7, 8], [9, 8], [12, 8]].map(([b, t]) => [`${b}/${t}`, () => formula(b, t)]), ["Outra…", () => pedir("Fórmula de compasso", [["fc", "Por exemplo 11/8", ""]], v => { const [b, t] = v.split("/").map(Number); if (b > 0 && b < 65 && [1, 2, 4, 8, 16, 32].includes(t)) formula(b, t); else avisar("Escreva no formato 11/8."); })]])],
    ["Armadura", () => menu(cx, cy, TONS.map((n, i) => [n, () => aplica(() => P.armadura(m, i - 7))]))], ["Clave", () => menu(cx, cy, Object.entries(CLAVES).map(([n, c]) => [n, () => aplica(() => P.mudarClave(q.p, m, q.s, { sign: c[0], line: c[1], oct: c[2] }))]))],
    ["Repetir este trecho", () => aplica(() => P.editar(() => { P.barra(sB.m0, "inicia"); P.barra(sB.m1, "repete"); }))], ["1ª casa", () => aplica(() => P.editar(() => { P.casa(sB.m0, sB.m1, 1); P.barra(sB.m1, "repete"); }))], ["2ª casa", () => aplica(() => P.casa(sB.m0, sB.m1, 2))], ["Tirar repetição e casas", () => aplica(() => P.editar(() => { for (let i = sB.m0; i <= sB.m1; i++) P.tirarRepeticao(i); }))],
    ["Inserir compasso antes", () => mudou(() => P.inserirCompassos(m, 1))], ["Escolher tudo", () => ACOES_BARRA.tudo()]
  ], `Compasso ${m + 1}`);
}
/** Quialtera a partir de uma nota: usa a barra em que ela esta, ou as tres seguidas a partir dela. */
function quialteraDe(id) {
  const a = P.achar(id), evs = a.v.evs, i = evs.indexOf(a.e), viga = e => filhos(e.els[0], "beam").find(b => (b.getAttribute("number") || "1") === "1")?.textContent; let i0 = i, i1 = i;
  if (viga(a.e)) { while (i0 > 0 && viga(evs[i0]) !== "begin") i0--; while (i1 < evs.length - 1 && viga(evs[i1]) !== "end") i1++; if (i1 - i0 === 3) i1 = Math.max(i, i0 + 2), i0 = i1 - 2; } else i1 = i + 2;
  const l = evs.slice(i0, i1 + 1); if (sel.length > 1) return mudou(() => P.virarQuialtera(sel)); if (l.length < 2 || l.some(e => P.ehVaga(e))) return avisar("Escreva as notas da quiáltera primeiro, ou circule-as com o laço."); mudou(() => P.virarQuialtera(l.map(e => e.els[0].getAttribute("id"))));
}
function usarCarimbo(id) { carimbo.fn(id); }
