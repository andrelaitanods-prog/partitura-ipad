/* Tela: desenho das linhas, selecao, cursor, caneta, teclado, keypad e janelas. */
"use strict";
const $ = s => document.querySelector(s);
const area = $("#area"), folha = $("#folha"), tela = $("#tinta"), dlg = $("#dlg");
const cfg = Object.assign({ escala: 50, dedo: false, keypad: true, faixa: true, numeros: "intervalos", meus: [] }, JSON.parse(localStorage.getItem("partitura-cfg") || "{}"));
if (!Array.isArray(cfg.meus)) cfg.meus = [];
if (!cfg.densa) { cfg.densa = 1; cfg.escala = Math.min(cfg.escala, 50); } // desde 25/12/2026 cabe na linha o mesmo que no MuseScore; para escrever, aproxime com dois dedos
let ferr = "lapis";
const COR = { sel: "#1667d9", tinta: "#1b3f8f", nota: "#000000", papel: "#ffffff", duvida: "#d96a00" }; // as cores escolhidas em cores.js, para o que e desenhado por codigo
const salvarCfg = () => { try { localStorage.setItem("partitura-cfg", JSON.stringify(cfg)); } catch { try { diario = diario.slice(-40); localStorage.setItem("partitura-diario", JSON.stringify(diario)); localStorage.setItem("partitura-cfg", JSON.stringify(cfg)); return; } catch { /* sem espaco nem assim */ } cfg.meus = cfg.meus.filter((x, i) => !x.ok || i % 2); try { localStorage.setItem("partitura-cfg", JSON.stringify(cfg)); } catch (e) { console.warn(e); } } };

let P = null, reg = null, vrv = null, linhas = [], visiveis = [];
let sel = [], cursor = null, entrada = false, vi = 0, layout = 0;
let armado = { tipo: "quarter", pontos: 0 }, acidArm = null, articArm = new Set(), ligaArm = false, ligarDe = null;

function avisar(t, ms = 2600) { const a = $("#aviso"); a.textContent = t; a.classList.add("ver"); clearTimeout(avisar.t); avisar.t = setTimeout(() => a.classList.remove("ver"), ms); }
const tentar = fn => { try { return fn(); } catch (e) { console.warn(e); avisar(e.message); return null; } };

// ---------- desenho ----------
const pautasVis = () => P.pautas.filter(x => visiveis.includes(x.p));
function montar() {
  const larg = area.clientWidth - 28, S = 18 * cfg.escala / 100, vis = pautasVis();
  folha.replaceChildren(); montar.div = divisao();
  cabecalho();
  linhas.forEach(l => obs.unobserve(l.div)); linhas = [];
  const cabe = Math.max(8, larg / S - 11); let a = 0, soma = 0;
  const peso = m => Math.max(14, ...visiveis.map(p => { const n = Math.max(0, ...[...P.ler(p, m).vozes.values()].map(v => v.evs.length)); return Math.min(n, 8) * 2.5 + Math.max(0, n - 8) * 1.8 + 2; }));
  const fechar = b => {
    const div = document.createElement("div"); div.className = "linha"; div.style.minHeight = vis.length * S * 9 + "px";
    const l = { a, b, div, geo: null, feita: false }; div._l = l; linhas.push(l); folha.append(div); a = b;
  };
  const gl = reg?.gould && P.linhasGould(peso, cabe * 1.08, reg.gould.secoes);
  if (gl) gl.slice(1).forEach(fechar); else for (let m = 0; m < P.total; m++) { if (P.temJunto(m)) continue; let w = peso(m); for (let i = m + 1; i < P.total && P.temJunto(i); i++) w += peso(i); w = Math.min(w, cabe); if (soma && (soma + w > cabe || P.temQuebra(m))) { fechar(m); soma = 0; } soma += w; }
  fechar(P.total);
  for (const id of ["cursor", "tocando"]) { const c = document.createElement("div"); c.id = id; c.hidden = true; folha.append(c); }
  linhas.forEach(l => obs.observe(l.div));
  desenhar(linhas[0]); marcar(); LetraCaneta.remapeia(); CifraCaneta.remapeia(); if (blocos.length) remapear();
}
const obs = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting && !e.target._l.feita) { desenhar(e.target._l); marcar(); } }, { root: area, rootMargin: "500px" });

/** O Verovio ignora letra miuda, texto centrado e cor de cifra: vao marcados no arquivo e sao postos no desenho pronto. */
function marcarTextos(xml) {
  const ts = [], cs = []; if (/<words[^>]* (font-size|halign)="|<harmony[^>]* color="/.test(xml)) xml = xml.replace(/<words\b([^>]*)>/g, (t, a) => { const v = n => new RegExp(" " + n + '="([^"]*)"').exec(a)?.[1], f = +v("font-size"), t0 = f > 0 && f < 10 ? f : 0, c = v("halign") === "center"; if ((!t0 && !c) || ts.length > 4000) return t; ts.push({ f: t0, c, cor: v("color") || "" }); return "<words" + a.replace(/ color="[^"]*"/, "") + ` color="#fe${(ts.length - 1).toString(16).padStart(4, "0")}">`; })
    .replace(/<harmony\b([^>]*) color="([^"]*)"([^>]*)>([\s\S]*?)<\/harmony>/g, (t, a, cor, b, d) => { if (/^#0{6}$/.test(cor)) return t; let i = cs.indexOf(cor); if (i < 0) i = cs.push(cor) - 1; const m = "\u200b".repeat(i + 1); return "<harmony" + a + b + ">" + d.replace(/<kind([^>]*)>/, (k, x) => / text="/.test(x) ? k.replace(/ text="([^"]*)"/, (_, y) => ` text="${y}${m}"`) : /<kind[^>]*>major</.test(d) ? `<kind${x} text="${m}">` : k) + "</harmony>"; });
  return { xml, volta(div) {
    if (ts.length) for (const r of div.querySelectorAll('g.dir tspan[fill^="#fe"], g.tempo tspan[fill^="#fe"]')) { const t = ts[parseInt(r.getAttribute("fill").slice(3), 16)]; if (!t) continue; if (t.cor) r.setAttribute("fill", t.cor); else r.removeAttribute("fill"); if (t.f) r.querySelectorAll("tspan[font-size]").forEach(x => x.setAttribute("font-size", 36 * t.f + "px")); if (t.c) { const x = r.closest("text"); x.setAttribute("text-anchor", "middle"); for (const y of [x, ...x.querySelectorAll("[x]")]) y.setAttribute("x", +y.getAttribute("x") + 110); } }
    if (cs.length) for (const g of div.querySelectorAll("g.harm")) { const n = (g.textContent.match(/\u200b/g) || []).length; if (n && cs[n - 1]) g.setAttribute("fill", cs[n - 1]); }
  } };
}
function desenhar(l, aperto = 0) {
  const larg = area.clientWidth - 28, [lin, nlin] = [[.3, .55], [.2, .5], [.1, .45], [.04, .4]][Math.min(3, aperto)], esc = Math.round(cfg.escala * .85 ** Math.max(0, aperto - 3)); // de 4 em diante: linha presa pelo usuario, diminui ate caber
  vrv.setOptions({ breaks: "auto", pageWidth: Math.max(100, larg * 100 / esc), pageHeight: 60000, adjustPageHeight: true, minLastJustification: 0, header: "none", footer: "none",
    scale: esc, pageMarginTop: 60, pageMarginBottom: 60, pageMarginLeft: 10, pageMarginRight: 10, spacingLinear: lin, spacingNonLinear: nlin, spacingStaff: 14, mnumInterval: 1, measureMinWidth: 15, svgRemoveXlink: true });
  const mk = marcarTextos(P.trecho(l.a, l.b, visiveis)); vrv.loadData(mk.xml.replace(/<note\b[^>]*print-object="no"[^>]*>/g, t => t.replace(/ (print-object|color)="[^"]*"/g, "").replace("<note", '<note color="#aab0ba"')));
  l.div.innerHTML = vrv.renderToSVG(1); mk.volta(l.div); desenhar.n = (desenhar.n || 0) + 1;
  if (l.div.querySelectorAll("g.system").length > 1) { // nao coube numa linha so: aperta e, em ultimo caso, passa compassos para uma linha nova
    let presa = l.b - l.a > 1; for (let m = l.a + 1; m < l.b; m++) if (!P.temJunto(m)) presa = false; if (aperto < (presa ? 9 : 3)) return desenhar(l, aperto + 1);
    if (l.b - l.a > 1) { const meio = Math.ceil((l.a + l.b) / 2), div = l.div.cloneNode(false), n = { a: meio, b: l.b, div, geo: null, feita: false }; div._l = n; l.b = meio; l.div.after(div); linhas.splice(linhas.indexOf(l) + 1, 0, n); obs.observe(div); return desenhar(l); }
  }
  l.div.style.minHeight = ""; l.feita = true; l.geo = null;
  l.div.querySelectorAll("g.staff").forEach(st => st.querySelectorAll(":scope > g.layer").forEach((c, i, l) => { if (l.length > 1 && i) c.classList.add("voz" + Math.min(3, i)); }));
  for (const id of P.auto) { const g = l.div.querySelector("#" + id); if (g && (g.classList.contains("rest") || g.classList.contains("mRest"))) g.classList.add("vaga"); }
}
/** Refaz a folha inteira sem sair do lugar. */
function remontar() { const x = area.scrollLeft, y = area.scrollTop; montar(); linhas.forEach(l => { if (!l.feita && l.div.offsetTop * z < y + area.clientHeight) desenhar(l); }); palco.style.height = folha.offsetHeight * z + "px"; area.scrollTop = y; area.scrollLeft = x; marcar(); }
/** Redesenha so as linhas que contem os compassos pedidos. */
/** Quebras e compassos presos na mesma linha: mudou, a folha se divide de novo (tambem no desfazer). */
const divisao = () => { let r = ""; for (let m = 0; m < P.total; m++) r += P.temJunto(m) ? "j" : P.temQuebra(m) ? "q" : "."; return r; };
function atualizar(ms) {
  if (linhas.at(-1).b !== P.total || montar.div !== divisao()) remontar();
  else for (const l of linhas) if (l.feita && ms.some(m => m >= l.a && m < l.b)) desenhar(l);
  marcar(); LetraCaneta.remapeia(); CifraCaneta.remapeia(); if (blocos.length) remapear(); if (selB) { selB.m1 = Math.min(selB.m1, P.total - 1); if (selB.m0 >= P.total) selB = null; } pintar(); guardarLogo();
}
function mudou(fn, ms) {
  const antes = P.pilha.length, r = tentar(fn);
  if (P.pilha.length !== antes || P.pilha.at(-1) !== mudou.u) { mudou.u = P.pilha.at(-1); atualizar(ms || tocados(P.pilha.at(-1))); }
  return r;
}
const tocados = tr => !tr ? [] : tr.tudo ? [...Array(P.total).keys()] : [...tr.antes.keys()].map(k => +k.split(",")[1]);

/** Do desenho para a tela. O Safari nao conta o zoom da pagina (transform do CSS) em getScreenCTM: a escala certa sai do retangulo do svg de fora. */
function matriz(g) {
  let o = g.ownerSVGElement || g; while (o.ownerSVGElement) o = o.ownerSVGElement; const r = o.getBoundingClientRect(), k = r.width / (o.clientWidth || o.width.baseVal.value), m = o.getScreenCTM().inverse().multiply(g.getScreenCTM());
  return new DOMMatrix([k, 0, 0, k, r.left, r.top]).multiply(new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]));
}
/** Medidas da linha, em pixels relativos ao canto dela. */
function geo(l) {
  if (l.geo) return l.geo;
  if (!l.feita) desenhar(l);
  const o = l.div.getBoundingClientRect(), R = e => { const r = e.getBoundingClientRect(); return { x0: (r.left - o.left) / z, x1: (r.right - o.left) / z, y0: (r.top - o.top) / z, y1: (r.bottom - o.top) / z }; };
  const vis = pautasVis(), g = { pautas: [], notas: new Map() };
  l.div.querySelectorAll("g.measure").forEach((me, i) => me.querySelectorAll("g.staff").forEach((st, j) => {
    const ls = [...st.children].filter(c => c.localName === "path").map(R); if (!ls.length || !vis[j]) return;
    const ys = ls.map(r => (r.y0 + r.y1) / 2), S = ys.length > 1 ? (ys.at(-1) - ys[0]) / (ys.length - 1) : 18 * cfg.escala / 100;
    let ini = ls[0].x0 + S;
    st.querySelectorAll("g.clef,g.keySig,g.meterSig").forEach(c => { if (!c.querySelector("use")) return; const r = R(c); if (r.x0 < ls[0].x0 + S * 14 && !c.closest("g.layer")) ini = Math.max(ini, r.x1 + S); });
    g.pautas.push({ m: l.a + i, p: vis[j].p, s: vis[j].s, x0: ls[0].x0, x1: ls[0].x1, ini, topo: ys.length > 1 ? ys[0] : ys[0] - 2 * S, S });
  }));
  l.div.querySelectorAll("g.note,g.rest,g.mRest").forEach(n => {
    const c = n.classList.contains("note") ? n.querySelector("g.notehead") : n; if (!c) return;
    const r = R(c), d = { ...r, x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, pausa: !n.classList.contains("note") };
    const h = (n.querySelector("g.stem") || n.closest("g.chord")?.querySelector("g.stem"))?.querySelector("path");
    if (h) { const q = R(h); d.hasteX = (q.x0 + q.x1) / 2; d.hasteY = Math.abs(q.y0 - d.y) > Math.abs(q.y1 - d.y) ? q.y0 : q.y1; }
    g.notas.set(n.id, d);
  });
  return l.geo = g;
}
/** Compasso e pauta mais proximos de um ponto da folha. */
function alvo(x, y) {
  let melhor = null;
  for (const l of linhas) {
    const top = l.div.offsetTop, left = l.div.offsetLeft; if (y < top - 300 || y > top + l.div.offsetHeight + 300) continue;
    for (const q of geo(l).pautas) {
      const yy = y - top, xx = x - left, dy = Math.max(0, q.topo - yy, yy - q.topo - 4 * q.S), dx = Math.max(0, q.x0 - xx, xx - q.x1), d = dy + dx * 3;
      if (!melhor || d < melhor.d) melhor = { d, l, q, ox: left, oy: top, x: xx, y: yy };
    }
  }
  return melhor;
}
const linhaDe = m => linhas.find(l => m >= l.a && m < l.b);
function posDaNota(id) { const a = P.achar(id); return a && { p: a.p, s: a.s, vi: P.indiceVoz(a.p, a.m, a.k), m: a.m, t: a.t }; }

function marcar() {
  folha.querySelectorAll("g.sel").forEach(g => g.classList.remove("sel"));
  sel = sel.filter(id => P.nota(id));
  folha.querySelectorAll("g.duvida").forEach(g => g.classList.remove("duvida"));
  for (const [id, e] of escritas) if (e.duvida) folha.querySelector("#" + id)?.classList.add("duvida");
  for (const id of sel) folha.querySelector("#" + CSS.escape(id))?.classList.add("sel");
  document.querySelectorAll("[data-f]").forEach(b => b.classList.toggle("on", b.dataset.f === ferr)); area.dataset.f = ferr;
  const c = $("#cursor");
  if (c) {
    c.hidden = !entrada || !cursor;
    if (!c.hidden) {
      const l = linhaDe(cursor.m), g = l && geo(l), q = g?.pautas.find(x => x.m === cursor.m && x.p === cursor.p && x.s === cursor.s);
      if (!q) c.hidden = true;
      else {
        c.className = "v" + cursor.vi;
        Object.assign(c.style, { left: l.div.offsetLeft + xDe(cursor, g, q) - q.S * 0.3 + "px", top: l.div.offsetTop + q.topo - q.S * 1.5 + "px", height: q.S * 7 + "px" });
      }
    }
  }
  if ($("#titulo") !== document.activeElement) $("#titulo").value = P.titulo;
  document.querySelectorAll("[data-voz]").forEach(b => b.classList.toggle("on", +b.dataset.voz === vi));
  desenharKeypad(); comandos(); pintar();
}
function eventos(p, m, s, v) { const d = P.ler(p, m), k = P.numeroVoz(p, d, s, v); return { d, evs: d.vozes.get(k)?.evs || [] }; }
function xDe(pos, g, q) {
  const { d, evs } = eventos(pos.p, pos.m, pos.s, pos.vi);
  const e = evs.find(x => Math.abs(x.t - pos.t) < 1), n = e && g.notas.get(e.els[0].getAttribute("id"));
  if (n && !(e.pausa && e.dur >= d.len)) return n.x0;
  // sem evento nessa voz: interpola pelos das outras
  let a = { t: 0, x: q.ini }, b = { t: d.len, x: q.x1 };
  for (const v of d.vozes.values()) for (const y of v.evs) { const z = g.notas.get(y.els[0].getAttribute("id")); if (!z || (y.pausa && y.dur >= d.len)) continue; if (y.t <= pos.t && y.t >= a.t) a = { t: y.t, x: z.x0 }; else if (y.t > pos.t && y.t < b.t) b = { t: y.t, x: z.x0 }; }
  return a.x + (b.x - a.x) * (pos.t - a.t) / Math.max(1, b.t - a.t);
}
function mostrarCursor() {
  const m = cursor?.m, l = m !== undefined && linhaDe(m); if (!l) return;
  const top = l.div.offsetTop, fim = top + l.div.offsetHeight;
  if (top * z < area.scrollTop) area.scrollTo({ top: top * z - 20, behavior: "smooth" });
  else if (fim * z > area.scrollTop + area.clientHeight) area.scrollTo({ top: Math.min(top * z - 20, fim * z - area.clientHeight + 40), behavior: "smooth" });
}

// ---------- entrada por teclado ----------
function selecionar(id, somar) {
  sel = id ? somar ? [...new Set([...sel, id])] : [id] : [];
  const pos = id && posDaNota(id); if (pos) { cursor = pos; vi = pos.vi; }
  marcar();
}
function alturaPerto(grau, base, acima) {
  const b = base ? base.oit * 7 + base.grau : 34;
  let i = Math.floor(b / 7) * 7 + grau;
  if (acima) { while (i <= b) i += 7; while (i - b > 7) i -= 7; }
  else { while (i - b > 3) i -= 7; while (b - i > 3) i += 7; }
  return { grau: ((i % 7) + 7) % 7, oit: Math.floor(i / 7) };
}
function baseAltura() {
  const n = sel.length && P.nota(sel.at(-1)), a = n && P.altura(n); if (a) return a;
  const c = cursor; if (!c) return null;
  for (let m = c.m; m >= Math.max(0, c.m - 8); m--) { const e = eventos(c.p, m, c.s, c.vi).evs.filter(x => !x.pausa && (m < c.m || x.t < c.t)).at(-1); if (e) return P.altura(e.els[0]); }
  const i = P.linhaBaixo(c.p, c.m, c.s, c.t) + 4; return { grau: i % 7, oit: Math.floor(i / 7) };
}
function letra(grau, somar) {
  if (somar && sel.length) {
    const a = P.achar(sel.at(-1)); if (!a || a.e.pausa) return;
    const h = alturaPerto(grau, a.e.els.map(n => P.altura(n)).reduce((x, y) => y.oit * 7 + y.grau > x.oit * 7 + x.grau ? y : x), true);
    h.alter = acidArm ?? P.alterEmVigor(a.p, a.m, a.s, a.t, h.grau, h.oit); acidArm = null;
    const id = mudou(() => P.somar(sel.at(-1), h)); if (id) { sel = [id]; marcar(); bip(h, a.p, a.m); } return;
  }
  if (!entrada && sel.length === 1) {
    const a = P.achar(sel[0]);
    if (a && !a.e.pausa) { mudou(() => P.mudarAltura(sel, x => { const h = alturaPerto(grau, x); return { ...h, alter: P.alterEmVigor(a.p, a.m, a.s, a.t, h.grau, h.oit) }; })); bip(P.altura(P.nota(sel[0])), a.p, a.m); return; }
  }
  if (!cursor) { avisar("Toque no compasso onde quer começar."); return; }
  entrada = true;
  const h = alturaPerto(grau, baseAltura());
  h.alter = acidArm ?? P.alterEmVigor(cursor.p, cursor.m, cursor.s, cursor.t, h.grau, h.oit);
  escrever([h]);
}
function escrever(alturas) {
  const c = { ...cursor, vi }, r = mudou(() => P.editar(() => {
    const x = P.inserir(c, armado, alturas);
    if (alturas) {
      for (const a of articArm) { const [g, n] = a.split(":"); P.articular([x.ids[0]], g === "-" ? null : g, n); }
      if (ligarDe && P.nota(ligarDe)) P.ligaduraValor(ligarDe);
      ligarDe = ligaArm ? x.ids.at(-1) : null;
    }
    return x;
  }));
  if (!r) return;
  cursor = r.pos; sel = alturas ? [r.ids[0]] : []; acidArm = null; ligaArm = false;
  if (alturas) bip(alturas[0], c.p, c.m);
  marcar(); mostrarCursor();
}
function repetir() {
  const id = sel.at(-1), a = id && P.achar(id); if (!a || a.e.pausa) return;
  const alturas = a.e.els.map(n => P.altura(n));
  const { d, evs } = eventos(a.p, a.m, a.s, P.indiceVoz(a.p, a.m, a.k)), prox = a.t + a.e.dur;
  cursor = prox >= d.len - 1 ? { ...posDaNota(id), m: a.m + 1, t: 0 } : { ...posDaNota(id), t: evs.find(e => e.t >= prox - 1)?.t ?? prox };
  if (cursor.m >= P.total) mudou(() => P.acrescentar(1));
  const velho = armado; armado = P.valorDe(id) || armado; escrever(alturas); if (!entrada) armado = velho;
}
function andar(dir) {
  if (!cursor) return;
  const c = { ...cursor, vi }; let { evs } = eventos(c.p, c.m, c.s, c.vi);
  let i = evs.findIndex(e => Math.abs(e.t - c.t) < 1); if (i < 0) i = dir > 0 ? -1 : evs.length;
  i += dir; let m = c.m;
  if (i < 0) { if (!m) return; m--; evs = eventos(c.p, m, c.s, c.vi).evs; i = evs.length - 1; }
  if (i >= evs.length) { if (m + 1 >= P.total) return; m++; evs = eventos(c.p, m, c.s, c.vi).evs; i = 0; }
  const e = evs[i]; cursor = { ...c, m, t: e ? e.t : 0 }; sel = e ? [e.els[0].getAttribute("id")] : [];
  marcar(); mostrarCursor();
}
function apagarSel() {
  if (!sel.length) return;
  const f = mudou(() => P.apagar(sel)); sel = f ? [f] : []; if (f) cursor = posDaNota(f) || cursor; marcar();
}

// ---------- keypad ----------
const V = (tipo, dica) => ({ dica, dur: tipo }), A = (grupo, nome, dica) => ({ dica, artic: grupo + ":" + nome }), C = (alter, dica) => ({ dica, acid: alter });
const LAYOUTS = [
  { nome: "Notas comuns", k: { "/": A("articulations", "accent", "Acento"), "*": A("articulations", "staccato", "Staccato"), "-": A("articulations", "tenuto", "Tenuto"),
    7: C(0, "Bequadro"), 8: C(1, "Sustenido"), 9: C(-1, "Bemol"), 4: V("quarter", "Semínima"), 5: V("half", "Mínima"), 6: V("whole", "Semibreve"), 1: V("32nd", "Fusa"), 2: V("16th", "Semicolcheia"), 3: V("eighth", "Colcheia"),
    0: { dica: "Pausa", pausa: 1 }, ".": { dica: "Ponto de aumento", pontos: 1 }, Enter: { dica: "Ligadura de valor", liga: 1 } } },
  { nome: "Mais notas", k: { 8: V("breve", "Breve"), 9: V("long", "Longa"), 4: V("64th", "Semifusa"), 5: V("128th", "Quartifusa"), 6: V("256th", "256 avos"), 2: { dica: "Duplo ponto", pontos: 2 }, 3: { dica: "Triplo ponto", pontos: 3 },
    0: { dica: "Limpar o compasso", limpa: 1 }, Enter: { dica: "Trocar enarmonia", enarm: 1 } } },
  { nome: "Trêmulos", k: { 1: { dica: "Trêmulo: 1 traço", trem: 1 }, 2: { dica: "Trêmulo: 2 traços", trem: 2 }, 3: { dica: "Trêmulo: 3 traços", trem: 3 }, 4: { dica: "Trêmulo: 4 traços", trem: 4 } } },
  { nome: "Articulações", k: { 7: A("articulations", "staccatissimo", "Staccatissimo"), 8: A("articulations", "strong-accent", "Marcato"), 9: A("articulations", "spiccato", "Staccatissimo em traço"),
    4: A("technical", "stopped", "Fechado / pizz. de mão esquerda (+)"), 5: A("technical", "up-bow", "Arco para cima"), 6: A("technical", "down-bow", "Arco para baixo"), 1: A("-", "fermata", "Fermata"), 0: { dica: "Remover articulações", limparArt: 1 } } },
  { nome: "Jazz, arpejos e repetições", k: {} },
  { nome: "Acidentes", k: { "/": C(2, "Dobrado sustenido"), "*": C(-2, "Dobrado bemol"), 7: C(0, "Bequadro"), 8: C(1, "Sustenido"), 9: C(-1, "Bemol"), 5: C(0.5, "1/4 de tom acima"), 6: C(-0.5, "1/4 de tom abaixo"), 2: C(1.5, "3/4 de tom acima"), 3: C(-1.5, "3/4 de tom abaixo") } }
];
const ORDEM = ["esc", "/", "*", "-", "7", "8", "9", "+", "4", "5", "6", "ap", "1", "2", "3", "Enter", "0", "."], ARQ = { "/": "div", "*": "mul", "-": "men", ".": "pto", Enter: "ent" };
function desenharKeypad() {
  const k = $("#keypad"); k.hidden = !cfg.keypad || !P; $("#btKeypad").classList.toggle("on", cfg.keypad); $("#btMouse").classList.toggle("on", cfg.dedo);
  if (k.hidden) return;
  if (!k.firstChild) {
    k.innerHTML = `<div class="pega"></div><div class="abas">${LAYOUTS.map((l, i) => `<button data-aba="${i}" title="${l.nome}" aria-label="${l.nome}">${ICONES["aba" + (i + 1)]}</button>`).join("")}</div>
      <div class="teclas">${ORDEM.map(t => `<button data-t="${t}" style="${t === "Enter" ? "grid-row:span 2" : t === "0" ? "grid-column:span 2" : ""}"></button>`).join("")}</div>
      <div class="letras">${[..."CDEFGAB"].map((x, i) => `<button data-g="${i}" aria-label="Nota ${["dó", "ré", "mi", "fá", "sol", "lá", "si"][i]}">${x}</button>`).join("")}</div>`;
  }
  k.querySelector(".pega").textContent = LAYOUTS[layout].nome;
  k.querySelectorAll("[data-aba]").forEach(b => b.classList.toggle("on", +b.dataset.aba === layout));
  const id = !entrada && sel.at(-1), v = id ? P.valorDe(id) : armado, alt = id && P.nota(id) ? P.altura(P.nota(id)) : null;
  const ac = id && P.nota(id) && filho(P.nota(id), "accidental") ? alt?.alter : null;
  k.querySelectorAll("[data-t]").forEach(b => {
    const t = b.dataset.t, c = LAYOUTS[layout].k[t];
    const ic = t === "esc" ? "esc" : t === "+" ? "proximo" : t === "ap" ? "apagar" : `k${layout + 1}_${ARQ[t] || t}`;
    if (b.dataset.ic !== ic + !!c) { b.dataset.ic = ic + !!c; b.innerHTML = ICONES[ic] || ""; }
    b.disabled = !c && !["esc", "+", "ap"].includes(t);
    b.title = c ? c.dica : { esc: "Sair (Esc)", "+": "Próximo layout (+)", ap: "Apagar" }[t] || "Ainda não disponível no iPad"; b.setAttribute("aria-label", b.title);
    b.classList.toggle("on", !!c && !!v && (c.dur ? c.dur === v.tipo : c.pontos ? c.pontos === v.pontos : c.acid !== undefined ? (id ? ac === c.acid : acidArm === c.acid)
      : c.artic ? (id ? P.temArtic(id, c.artic.split(":")[1]) : articArm.has(c.artic)) : c.pausa ? !!id && !alt : c.liga ? (id ? filhos(P.nota(id), "tie").some(x => x.getAttribute("type") === "start") : ligaArm) : false));
  });
}
function apertar(t) {
  if (t === "esc") return sair(); if (t === "ap") return apagarSel();
  if (t === "+") { layout = (layout + 1) % 6; return marcar(); }
  const c = LAYOUTS[layout].k[t]; if (!c) return;
  const id = sel.at(-1), edita = !entrada && sel.length;
  if (c.dur || c.pontos) {
    const base = edita ? P.valorDe(id) || { tipo: "whole", pontos: 0 } : armado;
    const novo = c.dur ? { tipo: c.dur, pontos: edita ? base.pontos : 0 } : { tipo: base.tipo, pontos: base.pontos === c.pontos ? 0 : c.pontos };
    armado = novo;
    if (edita) { const es = escritas.get(id), pz = P.achar(id)?.e.pausa; if (c.dur && es) aprender(id, (pz ? "r:" : "") + c.dur); const r = mudou(() => esperta(id, novo)); if (r) { if (es) escritas.set(r.ids[0], { ...es, duvida: false }); sel = [r.ids[0]]; cursor = posDaNota(sel[0]); } }
  } else if (c.acid !== undefined) { if (edita) { mudou(() => P.acidente(sel, c.acid)); const a = P.achar(id); if (a && !a.e.pausa) bip(P.altura(a.n), a.p, a.m); } else acidArm = acidArm === c.acid ? null : c.acid; }
  else if (c.artic) { const [g, n] = c.artic.split(":"); if (edita) mudou(() => P.articular(sel, g === "-" ? null : g, n)); else articArm.has(c.artic) ? articArm.delete(c.artic) : articArm.add(c.artic); }
  else if (c.pausa) { if (edita) apagarSel(); else if (cursor) { entrada = true; escrever(null); } }
  else if (c.liga) { if (edita) { const e = mudou(() => P.ligaduraValor(id)); if (e) avisar(e); } else ligaArm = !ligaArm; }
  else if (c.limparArt) { if (sel.length) mudou(() => P.limparArtic(sel)); articArm.clear(); }
  else if (c.trem && sel.length) mudou(() => P.tremolo(sel, c.trem));
  else if (c.limpa && cursor) mudou(() => P.limparCompasso({ ...cursor, vi }));
  else if (c.enarm && sel.length) mudou(() => P.mudarAltura(sel, enarmonia));
  marcar();
}
function enarmonia(x) {
  const som = x.oit * 12 + SEMITONS[x.grau] + x.alter;
  for (const d of [1, -1]) { const i = x.oit * 7 + x.grau + d, grau = i % 7, oit = Math.floor(i / 7), alter = som - oit * 12 - SEMITONS[grau]; if (Math.abs(alter) <= 1) return { grau, oit, alter }; }
  return x;
}
Partitura.prototype.tremolo = function (ids, n) {
  this.editar(() => { for (const id of ids) {
    const a = this.achar(id); if (!a || a.e.pausa) continue; this.tocar(a.p, a.m);
    const nt = this.notacoes(a.e.els[0]); let o = filho(nt, "ornaments"); const v = o && filho(o, "tremolo"), igual = v && +v.textContent === n;
    if (v) v.remove(); if (!igual) { if (!o) nt.append(o = this.el("ornaments")); const t = this.el("tremolo", n); t.setAttribute("type", "single"); o.append(t); }
    if (o && !o.children.length) o.remove(); this.limparNotacoes(a.e.els[0]);
  } });
};
Partitura.prototype.limparCompasso = function ({ p, s, vi, m }) {
  this.editar(() => { this.tocar(p, m); const d = this.ler(p, m), v = this.voz(p, d, s, vi); v.evs.forEach(e => this.saiu(e)); v.evs = []; v.tups = []; this.acabar(p, m, d, v); this.conferirLigaduras(p, m - 1, m + 1); });
};
function sair() { if (entrada) entrada = false; else sel = []; acidArm = null; ligaArm = false; ligarDe = null; marcar(); }

{ // cliques e arrasto do keypad
  const k = $("#keypad"); let d = null;
  k.addEventListener("click", e => { const b = e.target.closest("button"); if (!b || !P) return; fecharOpcoes(); if (b.dataset.t !== "esc") entender(false); if (b.dataset.aba) { layout = +b.dataset.aba; marcar(); } else if (b.dataset.g) letra(+b.dataset.g, false); else apertar(b.dataset.t); b.blur(); });
  k.addEventListener("pointerdown", e => { if (!e.target.closest(".pega")) return; const r = k.getBoundingClientRect(); d = { x: e.clientX - r.left, y: e.clientY - r.top }; k.setPointerCapture(e.pointerId); });
  k.addEventListener("pointermove", e => { if (d) Object.assign(k.style, { left: Math.max(0, Math.min(innerWidth - 80, e.clientX - d.x)) + "px", top: Math.max(50, Math.min(innerHeight - 60, e.clientY - d.y)) + "px", right: "auto", bottom: "auto" }); });
  k.addEventListener("pointerup", () => d = null);
}
addEventListener("keydown", e => {
  if (!P || dlg.open || e.target.matches("input,select,textarea")) return;
  if (blocos.some(b => b.ts.length && !b.ruim) && !["Control", "Meta", "Shift", "Alt"].includes(e.key) && !((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")) { entender(false); if (e.key === "Enter") return e.preventDefault(); }
  fecharOpcoes();
  if (teclaSibelius(e)) return;
  const ctrl = e.ctrlKey || e.metaKey, k = e.key, l = k.toLowerCase(), dig = /^(Digit|Numpad)(\d)$/.exec(e.code)?.[2];
  const faz = f => { e.preventDefault(); f(); };
  if (e.altKey && dig >= 1 && dig <= 4) return faz(() => mudarVoz(dig - 1));
  if (ctrl) {
    if (l === "c") return faz(() => copiar()); if (l === "x") return faz(() => copiar(true)); if (l === "v") return faz(colar); if (l === "a") return faz(ACOES_BARRA.tudo); if (l === "r" && e.metaKey) return faz(refazer);
    if (k === "=" || k === "+") return faz(() => zoomMeio(z * 1.2)); if (k === "-") return faz(() => zoomMeio(z / 1.2)); if (k === "0") return faz(() => zoomMeio(1));
    if (l === "z") return faz(e.shiftKey ? refazer : desfazer); if (l === "y") return faz(refazer);
    if (l === "b") return faz(() => mudou(() => P.acrescentar(1))); if (l === "e") return faz(janelaInserir);
    if (dig >= 2 && dig <= 9) return faz(() => quialtera(+dig));
    if (k === "ArrowUp" || k === "ArrowDown") return faz(() => moverSel(k === "ArrowUp" ? 7 : -7));
    return;
  }
  if (/^[a-g]$/.test(l)) return faz(() => letra(PASSOS.indexOf(l.toUpperCase()), e.shiftKey));
  if (dig && !e.shiftKey) return faz(() => apertar(dig));
  if (["/", "*", "-"].includes(k)) return faz(() => apertar(k)); if (k === "." || k === "," || e.code === "NumpadDecimal") return faz(() => apertar("."));
  if (k === "Enter" || k === "+") return faz(() => apertar(k));
  const m = { ArrowUp: () => moverSel(1), ArrowDown: () => moverSel(-1), ArrowLeft: () => andar(-1), ArrowRight: () => andar(1), Escape: () => { if (selB || colando || carimbo || ferr === "laco") desmarcar(); else if (ferr === "livre" || ferr === "letra" || ferr === "cifra") ferramenta("lapis"); else sair(); }, Delete: () => ACOES_BARRA.apagar(), Backspace: () => ACOES_BARRA.apagar(), l: () => { ferr = ferr === "laco" ? "lapis" : "laco"; marcar(); }, " ": tocar,
    n: () => { if (!cursor) return avisar("Toque no compasso onde quer começar."); entrada = !entrada; marcar(); }, r: repetir, s: ligar2, h: () => grampo(e.shiftKey ? "diminuendo" : "crescendo"), p: () => ferramenta("livre"), k: janelaInserir, t: janelaInserir, q: janelaInserir }[k.length === 1 ? l : k];
  if (m) faz(m);
});
function moverSel(n) { if (!sel.length) return; mudou(() => P.mover(sel, n)); const a = P.achar(sel.at(-1)); if (a && !a.e.pausa) bip(P.altura(a.n), a.p, a.m); marcar(); }
function mudarVoz(v) { vi = v; if (cursor) cursor.vi = v; marcar(); }
function quialtera(a) {
  if (!cursor) return avisar("Toque no lugar da quiáltera primeiro.");
  const n = a === 2 ? 3 : 2 ** Math.floor(Math.log2(a - 1)), c = { ...cursor, vi };
  if (mudou(() => P.tupleto(c, armado, a, n))) { entrada = true; sel = []; cursor = c; marcar(); }
}
/** Primeira e ultima nota da selecao; com uma so, usa a nota seguinte. */
function pontas() {
  const l = sel.map(id => ({ id, a: P.achar(id) })).filter(x => x.a).sort((x, y) => x.a.m - y.a.m || x.a.t - y.a.t); if (!l.length) return null;
  if (l.length > 1) return [l[0].id, l.at(-1).id];
  const a = l[0].a, i = a.v.evs.indexOf(a.e), prox = a.v.evs.slice(i + 1).find(e => !e.pausa) || (a.m + 1 < P.total && P.ler(a.p, a.m + 1).vozes.get(a.k)?.evs.find(e => !e.pausa));
  return prox ? [l[0].id, prox.els[0].getAttribute("id")] : null;
}
function ligar2() { const p = pontas(); if (!p) return avisar("Escolha as notas da ligadura."); const e = mudou(() => P.ligaduraExpressao(...p)); if (e) avisar(e); }
function grampo(tipo) { const p = pontas(); if (!p) return avisar("Escolha a primeira e a última nota."); mudou(() => P.grampo(...p, tipo)); }
function desfazer() {
  fecharOpcoes(); if (LetraCaneta.volta() || CifraCaneta.volta()) { botaoPronto(); return; } if (ativo?.ts.length) { ativo.ts.pop(); ativo.ruim = false; pintar(); botaoPronto(); return; } // com tinta aberta, tira o ultimo traco
  const t = P.desfazer(); mudou.u = P.pilha.at(-1); if (t) { if (t.tudo) montar(); else atualizar(tocados(t)); guardarLogo(); }
  if (t?.tinta && !blocos.some(b => b.p === t.tinta.p && b.s === t.tinta.s && b.m === t.tinta.m)) { blocos.push(ativo = { ...t.tinta, ts: t.tinta.ts }); sel = []; marcar(); remapear(); avisar("A tinta voltou. Corrija e toque em Pronto."); } // a tinta volta
}
function refazer() { fecharOpcoes(); if (ativo) { blocos = blocos.filter(b => b !== ativo); ativo = null; pintar(); botaoPronto(); } const t = P.refazer(); mudou.u = P.pilha.at(-1); if (t) { if (t.tudo) montar(); else atualizar(tocados(t)); guardarLogo(); } }

// ---------- caneta ----------
/* A tinta fica em blocos, um por compasso e pauta. O bloco so vira nota quando a pessoa sai do compasso,
   como no StaffPad. Bloco laranja = a conta dos tempos nao fechou; a tinta continua ali para corrigir. */
let blocos = [], ativo = null, atual = null, riscados = null, lacoPts = null, ligaPend = null;
const escritas = new Map(); // nota criada pela caneta -> {alts, ts, cl, duvida}
const ctx = tela.getContext("2d");
function ajustarTela() {
  const r = area.getBoundingClientRect(), dp = devicePixelRatio || 1;
  Object.assign(tela.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
  tela.width = r.width * dp; tela.height = r.height * dp; ajustarPalco(); pintar();
}
function pintar() {
  const dp = devicePixelRatio || 1; ctx.setTransform(dp, 0, 0, dp, 0, 0); ctx.clearRect(0, 0, tela.width, tela.height);
  const o = folha.getBoundingClientRect(), a = area.getBoundingClientRect(); ctx.translate(o.left - a.left, o.top - a.top); ctx.scale(z, z); Livre.pintar(o, a); pintarSel(ctx);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const b of blocos) if (b.ref) { // compasso em que se esta escrevendo
    ctx.strokeStyle = b.ruim ? COR.duvida : "#12a150"; ctx.lineWidth = b.ref.S * .16; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(b.ref.x0, b.ref.topo + i * b.ref.S); ctx.lineTo(b.ref.x1, b.ref.topo + i * b.ref.S); ctx.stroke(); } // pauta verde: em uso; laranja: pendente
  }
  const risca = (t, cor) => {
    ctx.strokeStyle = ctx.fillStyle = cor; if (t.length === 1) { ctx.beginPath(); ctx.arc(t[0].x, t[0].y, 1.6, 0, 7); ctx.fill(); }
    for (let i = 1; i < t.length; i++) { ctx.lineWidth = 1.3 + 2.4 * (t[i].f || .4); ctx.beginPath(); ctx.moveTo(t[i - 1].x, t[i - 1].y); ctx.lineTo(t[i].x, t[i].y); ctx.stroke(); }
  };
  for (const b of blocos) for (const t of b.ts) risca(t, b.ruim ? COR.duvida : COR.tinta);
  if (atual) risca(atual, COR.tinta);
  if (lacoPts) { ctx.strokeStyle = COR.sel; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]); ctx.beginPath(); lacoPts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); ctx.setLineDash([]); }
  if (arrasto && !arrasto.sinal && !arrasto.alca) pintarArrasto();
  if (arrasto?.fio) { const s = arrasto.sinal, y = (s.y0 + s.y1) / 2, x = arrasto.parte === "fim" ? s.x0 : s.x1; ctx.strokeStyle = COR.sel; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(arrasto.fio.x, y); ctx.stroke(); }
  if (riscados?.p) { ctx.strokeStyle = "#8a4b4b"; ctx.lineWidth = 1.5; ctx.fillStyle = COR.papel + "aa"; ctx.beginPath(); ctx.arc(riscados.p.x, riscados.p.y, riscados.r, 0, 7); ctx.fill(); ctx.stroke(); }
  if (ferr !== "livre" && typeof Revisor !== "undefined") Revisor.pinta(ctx); Livre.pintarVivo(ctx); LetraCaneta.pinta(ctx); CifraCaneta.pinta(ctx);
}
const pautaDe = (p, s, m) => { const l = linhaDe(m), q = l && geo(l).pautas.find(x => x.m === m && x.p === p && x.s === s); return q && { l, q }; };
const refDe = (l, q) => ({ x0: l.div.offsetLeft + q.x0, x1: l.div.offsetLeft + q.x1, topo: l.div.offsetTop + q.topo, S: q.S });
/** Depois de redesenhar, leva a tinta pendente para onde o compasso foi parar. */
function remapear() {
  for (const b of blocos) {
    const z = pautaDe(b.p, b.s, b.m); if (!z) { b.ref = null; continue; } const n = refDe(z.l, z.q), v = b.ref; b.ref = n; if (!v) continue;
    const fx = (n.x1 - n.x0) / (v.x1 - v.x0), fy = n.S / v.S; if (Math.abs(fx - 1) < 1e-3 && Math.abs(fy - 1) < 1e-3 && Math.abs(n.x0 - v.x0) + Math.abs(n.topo - v.topo) < .5) continue;
    for (const t of b.ts) for (const p of t) { p.x = n.x0 + (p.x - v.x0) * fx; p.y = n.topo + (p.y - v.topo) * fy; }
  }
  blocos = blocos.filter(b => b.ref); if (!blocos.includes(ativo)) ativo = null; pintar(); botaoPronto();
}
function botaoPronto() {
  let b = $("#pronto"); if (!b) { b = document.createElement("button"); b.id = "pronto"; b.onclick = () => entender(b.classList.contains("ruim")); }
  const alvo = ativo || blocos.at(-1) || (ferr !== "letra" && LetraCaneta.tinta.length ? { ts: LetraCaneta.tinta, ref: LetraCaneta.ancora?.ref } : null); if (!alvo?.ref) { b.remove(); return; } if (!alvo || !alvo.ts.length) { b.remove(); return; }
  if (b.parentNode !== folha) folha.append(b);
  b.textContent = alvo.ruim ? "Converter mesmo assim" : "✓ Pronto"; b.classList.toggle("ruim", !!alvo.ruim);
  Object.assign(b.style, { left: Math.max(4, Math.min(folha.clientWidth - 190, alvo.ref.x1 - 96)) + "px", top: Math.max(2, alvo.ref.topo - 6.4 * alvo.ref.S - 20) + "px" });
}
const ehCaneta = e => e.pointerType === "pen" || (e.isPrimary && e.button === 0 && (cfg.dedo || (e.pointerType === "mouse" && ferr !== "lapis")));
const ponto = e => { const o = folha.getBoundingClientRect(); return { x: (e.clientX - o.left) / z, y: (e.clientY - o.top) / z, f: e.pressure || .4, t: e.timeStamp }; };
// No Safari, a caneta tambem rola a tela: isto impede (e segura a palma da mao)
for (const n of ["touchstart", "touchmove"]) area.addEventListener(n, e => { if (e.cancelable && !e.target.closest("button")) e.preventDefault(); }, { passive: false });
let idCaneta = null, temCaneta = false, arrasto = null, cortado = false;
area.addEventListener("contextmenu", e => { e.preventDefault(); if (P && ferr !== "livre" && !e.target.closest("button")) { largarDedos(); menuEm(e.clientX, e.clientY); } });
area.addEventListener("pointerdown", e => {
  if (!P || e.target.closest("button,input") || e.button === 2) return; document.activeElement?.matches?.("#folha input,#titulo") && document.activeElement.blur(); fecharMenu();
  if (cfg.dedo && e.pointerType === "touch" && (idCaneta !== null || dedos.size)) { // segundo dedo: era pinca, nao escrita
    if (idCaneta !== null && (atual || lacoPts || riscados || canetaExtra())) { const p = atual?.at(-1) || lacoPts?.at(-1) || riscados?.p || LetraCaneta.vivo?.at(-1) || CifraCaneta.vivo?.at(-1) || Livre.vivo.p || Livre.vivo.pts.at(-1), o = folha.getBoundingClientRect(); folha.querySelectorAll(".saindo").forEach(g => g.classList.remove("saindo")); if (atual && ativo && !ativo.ts.length) { blocos = blocos.filter(b => b !== ativo); ativo = null; } const id = idCaneta; atual = lacoPts = riscados = null; Livre.larga(); LetraCaneta.larga(); CifraCaneta.larga(); idCaneta = null; dedoDesce({ pointerId: id, clientX: p.x * z + o.left, clientY: p.y * z + o.top, pointerType: "touch" }); }
    dedoDesce(e); pintar(); return;
  }
  if (!ehCaneta(e)) { dedoDesce(e); return; }
  if (e.pointerType === "pen") { temCaneta = true; largarDedos(); }
  if (e.pointerType !== "touch") e.preventDefault();
  fecharOpcoes(); idCaneta = e.pointerId; cortado = false; horaPonto = 0; try { area.setPointerCapture(e.pointerId); } catch { /* evento simulado */ }
  if (ferr === "livre" || ferr === "letra" || ferr === "cifra") { (ferr === "letra" ? LetraCaneta : ferr === "cifra" ? CifraCaneta : Livre).desce(ponto(e)); pintar(); return; }
  const p = ponto(e), h = alcaEm(e.clientX, e.clientY); if (h) { arrasto = { alca: h }; return; }
  if (ferr === "borracha") { riscados = { alvos: alvosBorracha(), sai: new Set(), p, ini: p, r: Math.max(8 / z, Math.min(.6 * 18 * cfg.escala / 100, 16 / z)) }; apagarEm(p); return; }
  const n = sel.length && !tintaAberta() && notaEm(p.x, p.y, .9, .7); if (n && sel.includes(n)) { arrasto = { y: p.y, S: alvo(p.x, p.y).q.S, d: 0, id: n, ini: p, laco: ferr === "laco" && caixaDoLaco() }; return; } // arrastar o que esta escolhido
  if (ferr === "laco") { const c = caixaDoLaco(); if (c && p.x > c.x0 && p.x < c.x1 && p.y > c.y0 && p.y < c.y1) { arrasto = { y: p.y, S: alvo(p.x, p.y).q.S, d: 0, id: sel[0], laco: c, ini: p }; return; } lacoPts = [p]; selB = null; pintar(); return; }
  if (ferr === "lapis" && LetraCaneta.longe(p)) LetraCaneta.converte(); if (ferr === "lapis" && ativo?.ref && ativo.ts.length && !LetraCaneta.tinta.length && letraDepoisDasNotas(p)) entender(false);
  const pega = LetraCaneta.tinta.length ? null : pegavel(p), antes = blocos.length && ativo; escolherBloco(p); atual = [p]; if (pega) { atual.pega = pega; const t = atual; setTimeout(() => { if (atual === t && t.pega) comecarArrasto(); }, 300); } atual.saiu = !!antes && antes !== ativo; if (selB) { selB = null; comandos(); } pintar();
});
/** Terminou as notas do compasso e foi escrever la embaixo: as notas sao lidas ja, para a letra ter onde cair. */
function letraDepoisDasNotas(p) {
  const r = ativo.ref, S = r.S, u = ativo.ts.at(-1).at(-1); if (p.y < r.topo + 5.8 * S || p.y > r.topo + 13 * S || (u.t && p.t && p.t - u.t < 700)) return false;
  return ativo.ts.every(q => { const k = Rede.caixa([q]); return k.y0 < r.topo + 4.6 * S && Math.max(0, k.x0 - p.x, p.x - k.x1) + Math.max(0, k.y0 - p.y, p.y - k.y1) > 1.1 * S; });
}
/** O que esta sob a ponta e pode ser arrastado: nota, dinamica, texto ou crescendo. Nada, se ha tinta aberta neste compasso. */
function pegavel(p) {
  if (ferr !== "lapis" || carimbo || colando) return null; const a = alvo(p.x, p.y); if (!a || blocos.some(b => b.ts.length && b.p === a.q.p && b.s === a.q.s && b.m === a.q.m)) return null;
  const S = a.q.S, id = notaEm(p.x, p.y, Math.max(.6, 9 / z / S), Math.max(.48, 6 / z / S)); if (id && !P.achar(id)?.e.pausa) return { id, ini: p, S };
  const s = alvosBorracha(["dynamics", "words", "wedge"]).filter(o => p.x > o.x0 - .4 * S && p.x < o.x1 + .4 * S && p.y > o.y0 - .5 * S && p.y < o.y1 + .5 * S)[0];
  return s ? { sinal: s, ini: p, S, parte: s.t === "wedge" && s.x1 - s.x0 > 3 * S ? p.x < s.x0 + 1.1 * S ? "ini" : p.x > s.x1 - 1.1 * S ? "fim" : "" : "" } : null;
}
function comecarArrasto() {
  const g = atual.pega, p = atual.at(-1); atual = null; if (ativo && !ativo.ts.length) { blocos = blocos.filter(b => b !== ativo); ativo = null; }
  if (g.id) { if (!sel.includes(g.id)) selecionar(g.id); arrasto = { y: g.ini.y, S: g.S, d: 0, id: g.id }; } else { g.sinal.g.classList.add("sel"); arrasto = g; }
  arrastar(p); pintar(); botaoPronto();
}
/** Solta uma dinamica, um texto ou um crescendo noutro tempo, acima ou abaixo da pauta. */
function soltarSinal({ sinal: a, dx, dy, parte }) {
  const q0 = acharSinal(a); if (!q0) return; const { o, q, e } = q0, b = { p: q.p, s: q.s, m: q.m, ref: refDe(a.l, q) }, S = q.S, g = geo(a.l), ox = a.l.div.offsetLeft, X = x => (x - b.ref.x0) / S, meio = (a.y0 + a.y1) / 2 + (parte ? 0 : dy), acima = meio < a.l.div.offsetTop + q.topo + 2 * S;
  const perto = x => { let m = null; for (const w of g.pautas) if (w.p === q.p && w.s === q.s) for (const v of P.ler(w.p, w.m).vozes.values()) if (v.s === q.s) for (const f of v.evs) { const n = g.notas.get(f.els[0].getAttribute("id")); if (!n || P.ehVaga(f)) continue; const d = Math.abs(ox + n.x - x); if (d < 2.5 * S && (!m || d < m.d)) m = { d, m: w.m, t: f.t }; } return m || tempoEm(b, X(x)); };
  mudou(() => P.editar(() => {
    if (a.t === "wedge") { const de = parte === "fim" ? { m: q.m, t: o.t } : perto(a.x0 + dx + .6 * S), ate = parte === "ini" ? q0.fim : tempoEm(b, X(a.x1 + dx), de); q0.f(); P.grampoEm(q.p, q.s, de, ate && (ate.m > de.m || ate.t > de.t) ? ate : tempoEm(b, X(a.x1), de), e.getAttribute("type"), acima); return; }
    const para = perto((a.x0 + a.x1) / 2 + dx), el = o.el; P.tocar(q.p, q.m); P.tocar(q.p, para.m); let d = P.ler(q.p, q.m); d.outros = d.outros.filter(x => x.el !== el); P.gravar(q.p, q.m, d); d = P.ler(q.p, para.m);
    if (a.t === "dynamics") d.outros = d.outros.filter(x => !(Math.abs(x.t - para.t) < 1 && x.el.localName === "direction" && +texto(x.el, "staff", 1) === q.s && x.el.getElementsByTagName("dynamics").length));
    el.setAttribute("placement", acima ? "above" : "below"); for (const x of el.querySelectorAll("*")) for (const n of ["default-x", "default-y", "relative-x", "relative-y"]) x.removeAttribute(n); d.outros.push({ el, t: para.t }); P.gravar(q.p, para.m, d);
  }));
}
/** Retangulo em volta do que o laco pegou. */
function caixaDoLaco() {
  if (!sel.length && !lacados.length) return null; const r = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }, poe = (x0, x1, y0, y1) => { r.x0 = Math.min(r.x0, x0); r.x1 = Math.max(r.x1, x1); r.y0 = Math.min(r.y0, y0); r.y1 = Math.max(r.y1, y1); }, S = 18 * cfg.escala / 100;
  for (const l of linhas) if (l.feita) for (const id of sel) { const n = geo(l).notas.get(id); if (n) { poe(l.div.offsetLeft + n.x0, l.div.offsetLeft + n.x1, l.div.offsetTop + n.y, l.div.offsetTop + n.y); r.prim = Math.min(r.prim ?? 1e9, l.div.offsetLeft + n.x); } } for (const a of lacados) poe(a.x0, a.x1, a.y0, a.y1);
  if (r.x1 < r.x0) return null; r.prim ??= (r.x0 + r.x1) / 2; return { ...r, x0: r.x0 - S, x1: r.x1 + S, y0: r.y0 - 1.2 * S, y1: r.y1 + 1.2 * S };
}
const NOMES_N = ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"], SINAL_N = { "-2": "♭♭", "-1": "♭", 1: "♯", 2: "𝄪" };
/** Durante o arrasto: linhas suplementares, a linha ou o espaco onde a nota esta e o nome dela. */
function pintarArrasto() {
  const a = arrasto; if (a.levar) { const c = a.laco, dx = a.levar.x - a.ini.x, dy = a.levar.y - a.ini.y; ctx.strokeStyle = COR.sel; ctx.fillStyle = COR.sel + "18"; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.rect(c.x0 + dx, c.y0 + dy, c.x1 - c.x0, c.y1 - c.y0); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); return; }
  if (!a.d) return; for (const id of sel) for (const l of linhas) { const n = l.feita && geo(l).notas.get(id); if (!n || n.pausa) continue; const x = P.achar(id), q = geo(l).pautas.find(q => q.p === x.p && q.s === x.s && q.m === x.m), S = q.S, ox = l.div.offsetLeft, oy = l.div.offsetTop, y = oy + n.y - a.d * S / 2, w = (n.x1 - n.x0) / 2 + .35 * S, cx = ox + n.x, topo = oy + q.topo;
    ctx.strokeStyle = COR.nota; ctx.lineWidth = Math.max(1, .13 * S); for (let k = topo - S; k >= y - .1 * S; k -= S) { ctx.beginPath(); ctx.moveTo(cx - w, k); ctx.lineTo(cx + w, k); ctx.stroke(); } for (let k = topo + 5 * S; k <= y + .1 * S; k += S) { ctx.beginPath(); ctx.moveTo(cx - w, k); ctx.lineTo(cx + w, k); ctx.stroke(); }
    if (id !== a.id) continue; ctx.fillStyle = COR.sel + "26"; ctx.fillRect(ox + q.x0, y - .25 * S, q.x1 - q.x0, .5 * S);
    const h = P.altura(x.n), i = h.oit * 7 + h.grau + a.d, g = ((i % 7) + 7) % 7, o = Math.floor(i / 7), alt = a.d % 7 === 0 ? h.alter : P.alterEmVigor(x.p, x.m, x.s, x.t, g, o), t = NOMES_N[g] + (SINAL_N[alt] || "") + " " + (o - 1), tam = 15 / z; // oitava como se conta no Brasil: do central = Dó 3
    ctx.font = `600 ${tam}px system-ui, sans-serif`; const lw = ctx.measureText(t).width + tam, bx = cx + w + 12 / z + lw > folha.clientWidth ? cx - w - 12 / z - lw : cx + w + 12 / z; ctx.fillStyle = COR.sel; ctx.beginPath(); ctx.roundRect(bx, y - tam * .8, lw, tam * 1.6, tam * .4); ctx.fill(); ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.fillText(t, bx + tam / 2, y); }
}
function arrastar(p) {
  if (arrasto.laco) { const dx = Math.abs(p.x - arrasto.ini.x), dy = Math.abs(p.y - arrasto.ini.y); if (dx > 1.5 * arrasto.S && dx > 1.2 * dy) arrasto.levar = p; else if (arrasto.levar) arrasto.levar = dx > arrasto.S || dy > 6 * arrasto.S ? p : null; if (arrasto.levar) { if (arrasto.d) { arrasto.d = 0; semArrasto(); } pintar(); return; } pintar(); if (!sel.length) return; }
  if (arrasto.sinal) { const a = arrasto, m = matriz(a.sinal.g); a.dx = p.x - a.ini.x; a.dy = p.y - a.ini.y; a.esc ||= z / m.a; if (!a.parte) a.sinal.g.setAttribute("transform", `translate(${a.dx * a.esc} ${a.dy * a.esc})`); else { a.fio = p; pintar(); } return; }
  const d = Math.round((arrasto.y - p.y) / (arrasto.S / 2)); if (d === arrasto.d) return; arrasto.d = d; somArrasto(); esconderSuplementares();
  for (const id of sel) { const g = folha.querySelector("#" + CSS.escape(id)), m = g && matriz(g); if (m) g.setAttribute("transform", `translate(0 ${-d * arrasto.S / 2 * z / m.d})`); }
  pintar();
}
const semArrasto = () => { for (const id of sel) folha.querySelector("#" + CSS.escape(id))?.removeAttribute("transform"); esconderSuplementares(true); };
/** As linhas suplementares do lugar antigo somem enquanto a nota anda. */
function esconderSuplementares(volta) {
  if (volta) { folha.querySelectorAll("[data-sumiu]").forEach(g => { g.style.opacity = ""; delete g.dataset.sumiu; }); return; } if (folha.querySelector("[data-sumiu]")) return;
  for (const id of sel) { const n = folha.querySelector("#" + CSS.escape(id)), h = n?.querySelector("g.notehead")?.getBoundingClientRect(); if (!h) continue; n.closest("g.staff")?.querySelectorAll("g.ledgerLines path").forEach(g => { const c = g.getBoundingClientRect(); if (c.left < h.right && c.right > h.left && c.right - c.left < 4 * (h.right - h.left)) { g.style.opacity = 0; g.dataset.sumiu = 1; } }); }
}
function somArrasto() { const x = arrasto.id && P.achar(arrasto.id), h = x && P.altura(x.n); if (!h || h.unp) return; const i = h.oit * 7 + h.grau + arrasto.d, grau = ((i % 7) + 7) % 7, oit = Math.floor(i / 7); bip({ grau, oit, alter: arrasto.d % 7 === 0 ? h.alter : P.alterEmVigor(x.p, x.m, x.s, x.t, grau, oit) }, x.p, x.m); }
function escolherBloco(p) {
  if (ativo?.ref) { // continua no mesmo compasso enquanto estiver perto dele
    const r = ativo.ref, S = r.S, dy = Math.max(0, r.topo - p.y, p.y - r.topo - 4 * S), a = alvo(p.x, p.y), outra = a && (a.q.p !== ativo.p || a.q.s !== ativo.s);
    const dentro = outra && p.y > a.oy + a.q.topo - .3 * S && p.y < a.oy + a.q.topo + 4.3 * S && !ativo.ts.some(t => { const k = Rede.caixa([t]); return Math.max(0, k.x0 - p.x, p.x - k.x1) < 1.5 * S && Math.max(0, k.y0 - p.y, p.y - k.y1) < 1.5 * S; }); // comecou dentro das linhas da outra pauta
    if (!dentro && p.x > r.x0 - .6 * S && p.x < r.x1 + .5 * S && dy < (outra ? 4 : 9) * S) return;
    const lado = p.y < r.topo - .9 * S ? -1 : p.y > r.topo + 4.9 * S ? 1 : 0; // texto fora da pauta pode passar por cima da barra
    if (lado && !outra && dy < 9 * S && ativo.ts.some(t => { const k = Rede.caixa([t]); return (lado < 0 ? k.cy < r.topo - .3 * S : k.cy > r.topo + 4.3 * S) && p.x > k.x0 - S && p.x < k.x1 + 4 * S && Math.abs(p.y - k.cy) < 4 * S; })) return;
    entender(false, true);
  }
  const a = alvo(p.x, p.y); if (!a || p.y < a.oy + a.q.topo - 11 * a.q.S || p.y > a.oy + a.q.topo + 15 * a.q.S) return;
  ativo = blocos.find(b => b.p === a.q.p && b.s === a.q.s && b.m === a.q.m);
  if (!ativo) blocos.push(ativo = { p: a.q.p, s: a.q.s, m: a.q.m, ts: [], ref: refDe(a.l, a.q) });
}
/** Pontos novos deste movimento, na ordem em que a caneta passou. O Safari as vezes repete os de antes ou os entrega trocados. */
const entrega = { pontos: 0, repetidos: 0, trocados: 0, semHora: 0 }; // como este aparelho entrega os pontos: vai junto com as amostras de escrita
let horaPonto = 0; function emOrdem(e) {
  const c = [...(e.getCoalescedEvents?.() || [])]; if (!c.length) return [e]; entrega.pontos += c.length; if (c.some(x => !(x.timeStamp > 0))) { entrega.semHora += c.length; return c; } c.forEach((x, i) => { if (i && x.timeStamp < c[i - 1].timeStamp) entrega.trocados++; if (x.timeStamp < horaPonto) entrega.repetidos++; });
  const l = c.map((x, i) => [x, i]).sort((a, b) => a[0].timeStamp - b[0].timeStamp || a[1] - b[1]).map(a => a[0]).filter(x => x.timeStamp >= horaPonto); if (!l.length) return [e]; horaPonto = l.at(-1).timeStamp; return l; }
area.addEventListener("pointermove", e => {
  if (e.pointerId !== idCaneta) return dedoMove(e);
  if (e.pointerType === "pen") ultCaneta = performance.now(); if (arrasto) { if (arrasto.alca) esticar(e.clientX, e.clientY); else arrastar(ponto(e)); return; }
  for (const x of emOrdem(e)) { const p = ponto(x); if (canetaExtra()) canetaExtra().anda(p); else if (riscados) apagarEm(p); else { const l = atual || lacoPts, u = l?.at(-1); if (l && Math.hypot(p.x - u.x, p.y - u.y) > .5 / z) l.push(p); if (atual?.pega) { const g = atual.pega, dx = Math.abs(p.x - g.ini.x), dy = Math.abs(p.y - g.ini.y); if (g.id && dy > .5 * g.S && dy > 1.8 * dx) comecarArrasto(); else if (Math.max(dx, dy) > (g.id ? .75 : .35) * g.S) { if (g.id || g.parte) atual.pega = null; else comecarArrasto(); } } } }
  pintar();
});
const soltar = e => {
  if (e.pointerId !== idCaneta) return dedoSobe(e);
  if (e.type === "pointercancel" && (atual || Livre.vivo?.pts || LetraCaneta.vivo || CifraCaneta.vivo) && canetaToque) { cortado = true; return; } // o Safari largou o ponteiro, mas o Pencil segue na tela: continua pelos eventos de toque
  fimTraco(e.pointerType);
};
/** Dois toques rapidos com a ponta do Pencil, no mesmo lugar: troca entre lapis e borracha. */
const canetaExtra = () => Livre.vivo ? Livre : LetraCaneta.vivo ? LetraCaneta : CifraCaneta.vivo ? CifraCaneta : null; // caneta que nao escreve notas
let voltaLapis = "lapis";
const ferramenta = f => { if (f !== "borracha" && f !== ferr && ferr !== "borracha") { LetraCaneta.converte(); CifraCaneta.converte(); } if (f === "borracha") voltaLapis = ferr === "letra" || ferr === "cifra" ? ferr : "lapis"; if (f !== "laco" || ferr !== "laco") { soltarLaco(); colando = false; } ferr = (f === "livre" || f === "letra" || f === "cifra") && ferr === f ? "lapis" : f; if (P) { if (ferr === "laco" || ferr === "livre" || ferr === "letra" || ferr === "cifra") entender(false); if (ferr === "livre" || ferr === "letra" || ferr === "cifra") { sel = []; selB = null; entrada = false; } marcar(); } Livre.barra(); LetraCaneta.barra(); CifraCaneta.barra(); if (f !== "borracha") { LetraCaneta.agenda(); CifraCaneta.agenda(); } pintar(); };
let ultPonta = null;
function toqueDuplo(p, t) {
  const S = 18 * cfg.escala / 100, u = ultPonta, agora = performance.now(); ultPonta = { x: p.x, y: p.y, q: agora, t }; if (!u || agora - u.q > 420 || Math.hypot(u.x - p.x, u.y - p.y) > Math.max(.7 * S, 9 / z)) return false;
  ultPonta = null; LetraCaneta.tira(u.t); CifraCaneta.tira(u.t); for (const b of blocos) b.ts = b.ts.filter(x => x !== u.t); blocos = blocos.filter(b => b.ts.length); if (!blocos.includes(ativo)) ativo = null; fecharOpcoes(); sel = [];
  ferramenta(ferr === "borracha" ? voltaLapis : "borracha"); avisar(ferr === "borracha" ? "Borracha. Dois toques voltam ao lápis." : ferr === "letra" ? "Letra." : ferr === "cifra" ? "Cifra." : "Lápis.", 1500); pintar(); botaoPronto(); return true;
}
function fimTraco(tipo) {
  idCaneta = null; cortado = false; if (tipo !== "mouse") ultCaneta = performance.now();
  if (canetaExtra()) { canetaExtra().sobe(tipo); pintar(); return; }
  if (tipo === "touch" && atual && ferr === "lapis" && !carimbo && atual.every(q => Math.hypot(q.x - atual[0].x, q.y - atual[0].y) < 6 / z) && !blocos.some(b => b.ts.length)) { const p = atual[0], o = folha.getBoundingClientRect(); if (dedoNoSinal({ x: o.left + p.x * z, y: o.top + p.y * z }, p, 3)) { atual = null; ativo = null; blocos = []; pintar(); return; } } // escrevendo com o dedo: tocar num sinal abre a edicao dele
  if (atual?.pega?.id) { const g = atual.pega, p = atual.at(-1), dy = Math.abs(p.y - g.ini.y); if (dy > .3 * g.S && dy > 1.5 * Math.abs(p.x - g.ini.x)) comecarArrasto(); } // um grau so: movimento curto
  if (arrasto) { const a = arrasto; arrasto = null; if (a.alca) { marcar(); return; } if (a.sinal) { a.sinal.g.classList.remove("sel"); if (Math.hypot(a.dx || 0, a.dy || 0) > .5 * a.S) soltarSinal(a); if (a.sinal.g.isConnected) a.sinal.g.removeAttribute("transform"); pintar(); return; } esconderSuplementares(true); if (a.levar) { semArrasto(); colarEm({ x: a.laco.prim + a.levar.x - a.ini.x, y: a.levar.y }); pintar(); return; } if (a.laco && !a.d) { pintar(); const n = notaEm(a.ini.x, a.ini.y, .9, .7); if (n) abrirOpcoes(n); return; } if (a.d) { mudou(() => P.mover(sel, a.d)); const x = P.achar(a.id); if (x) bip(P.altura(x.n), x.p, x.m); marcar(); } else abrirOpcoes(a.id); return; }
  if (riscados) { const r = riscados; riscados = null; const leve = !r.sai.size && Math.hypot(r.p.x - r.ini.x, r.p.y - r.ini.y) < 8 / z; fimBorracha(r); if (leve && tipo === "pen") toqueDuplo(r.p); else ultPonta = null; } else if (lacoPts) { const l = lacoPts; lacoPts = null; fimLaco(l); }
  else if (atual) {
    const t = atual; atual = null; const b = Rede.caixa([t]), S = ativo?.ref?.S || 13, anda = t.reduce((s, q, i) => i ? s + Math.hypot(q.x - t[i - 1].x, q.y - t[i - 1].y) : 0, 0), mini = anda < Math.max(1.1 * S, 12 / z) && b.w < Math.max(4.5 / z, .22 * S) && b.h < Math.max(4.5 / z, .22 * S);
    if (!mini || (ferr === "lapis" && LetraCaneta.pontoDoI(b))) ultPonta = null; else if (tipo === "pen" && !carimbo && !colando && toqueDuplo({ x: b.cx, y: b.cy }, t)) return;
    if (ferr === "lapis" && !carimbo && !colando && LetraCaneta.quer(t, mini)) { if (ativo && !ativo.ts.length) { blocos = blocos.filter(x => x !== ativo); ativo = null; } pintar(); botaoPronto(); return; }
    if (mini && !ativo?.ts.length) { // toque do Pencil sem tinta aberta
      const novo = ativo; blocos = blocos.filter(x => x !== novo); ativo = null; pintar(); botaoPronto(); const a = alvo(b.cx, b.cy);
      if (carimbo) { const id = a && notaPerto(a); if (id) usarCarimbo(id); return; } if (colando && clip) { colarEm({ x: b.cx, y: b.cy }); return; }
      if (t.saiu) return; const sb = LetraCaneta.silabaEm(b.cx, b.cy); if (sb) { LetraCaneta.opcoes(sb); return; } const n = notaEm(b.cx, b.cy, .75, .55); if (n) { selecionar(n); abrirOpcoes(n); return; }
      if (sel.length) { sel = []; marcar(); return; } if (!novo) return; // um pontinho perto de uma nota ainda pode ser ponto de aumento ou staccato
      if (!notaEm(b.cx, b.cy, 3, 3.4)) return; blocos.push(ativo = novo);
    } else if (mini && ativo.ref && Math.max(ativo.ref.topo - b.cy, b.cy - ativo.ref.topo - 4 * S) > 3 * S && !ativo.ts.some(q => { const k = Rede.caixa([q]); return Math.max(0, k.x0 - b.cx, b.cx - k.x1) + Math.max(0, k.y0 - b.cy, b.cy - k.y1) < 2.5 * S; })) { entender(false); return; } // toque fora: converte
    if (ativo) { const u = ativo.ts.at(-1), f = u?.at(-1); if (f && t[0].t - f.t < 55 && Math.hypot(t[0].x - f.x, t[0].y - f.y) < .35 * S) u.push(...t); else ativo.ts.push(t); ativo.ruim = false; } // traco que o aparelho partiu em dois
  }
  pintar(); botaoPronto(); esperarTinta();
}
area.addEventListener("pointerup", soltar); area.addEventListener("pointercancel", soltar);
let canetaToque = false; const stylus = e => [...e.changedTouches].find(t => t.touchType === "stylus");
area.addEventListener("touchstart", e => { if (stylus(e)) canetaToque = true; }, { passive: true });
area.addEventListener("touchmove", e => { const t = cortado && (atual || canetaExtra()) && stylus(e); if (t) { const p = ponto({ clientX: t.clientX, clientY: t.clientY, pressure: t.force, timeStamp: e.timeStamp }); if (atual) atual.push(p); else canetaExtra().anda(p); pintar(); } }, { passive: true });
for (const n of ["touchend", "touchcancel"]) area.addEventListener(n, e => { if (!stylus(e)) return; canetaToque = false; if (cortado) { diario.push({ corte: n }); fimTraco("pen"); } }, { passive: true });
area.addEventListener("scroll", pintar, { passive: true });
function notaEm(x, y, rx, ry) {
  const a = alvo(x, y); if (!a) return null; let m = null;
  for (const [id, n] of geo(a.l).notas) { const dx = Math.abs(n.x - a.x) / a.q.S, dy = Math.abs(n.y - a.y) / a.q.S; if (dx < rx && dy < (n.pausa ? 1.4 : ry) && !P.auto.has(id) && (!m || dx + dy < m.d)) m = { id, d: dx + dy }; }
  return m?.id;
}
function tocarFolha(p, somar) {
  const a = alvo(p.x, p.y); if (!a) return;
  const g = geo(a.l), S = a.q.S; let m = null;
  for (const [id, n] of g.notas) { const d = Math.hypot((n.x - a.x), (n.pausa ? .5 : 1) * (n.y - a.y)); if (d < S * 1.5 && (!m || d < m.d)) m = { id, d }; }
  if (m) { selecionar(m.id, somar); if (!somar) abrirOpcoes(m.id); return; }
  const { evs } = eventos(a.q.p, a.q.m, a.q.s, vi); let t = 0, id = null;
  for (const e of evs) { const n = g.notas.get(e.els[0].getAttribute("id")); if (n && (n.x0 - S < a.x || e === evs[0])) { t = e.t; id = e.els[0].getAttribute("id"); } }
  cursor = { p: a.q.p, s: a.q.s, vi, m: a.q.m, t }; sel = id && !entrada ? [id] : []; marcar();
}

// ---------- da tinta para as notas ----------
/** Converte os blocos pendentes. Com forcar, aplica tambem o que passou do compasso, ate onde couber. */
function entender(forcar, fica, voltas = 0) {
  if (!P) return; if (!fica && !voltas) { LetraCaneta.converte(); CifraCaneta.converte(); } const lista = blocos.filter(b => b.ts.length && b.ref && (forcar || !b.ruim)); ativo = null;
  blocos = blocos.filter(b => b.ts.length); for (const b of lista) converter(b, forcar); if (!fica && voltas < 5 && lista.length && blocos.some(b => !lista.includes(b) && b.ts.length && b.ref && !b.ruim)) return entender(forcar, false, voltas + 1); pintar(); botaoPronto();
}
function converter(b, forcar, soVer) { // soVer: so diz se a tinta inteira ja e uma formula ou bandeirolas a mais
  const z = pautaDe(b.p, b.s, b.m); if (!z) return;
  const { l, q } = z, g = geo(l), r = b.ref, conv = p => ({ x: (p.x - r.x0) / r.S, y: (p.y - r.topo) / r.S }), d = P.ler(b.p, b.m), daqui = new Set(eventos(b.p, b.m, b.s, vi).evs.flatMap(e => e.els.map(n => n.getAttribute("id")))), notas = []; let ocupado = 0;
  for (const v of d.vozes.values()) for (const e of v.evs) if (!P.ehVaga(e)) for (const n of e.els) {
    const id = n.getAttribute("id"), w = g.notas.get(id); if (!w || +texto(n, "staff", 1) !== b.s) continue;
    const X = x => (x - q.x0) / q.S, Y = y => (y - q.topo) / q.S;
    notas.push({ id, outra: !daqui.has(id), x: X(w.x), y: Y(w.y), x0: X(w.x0), x1: X(w.x1), pausa: w.pausa, tipo: texto(n, "type"), hasteX: w.hasteX === undefined ? undefined : X(w.hasteX), hasteY: w.hasteY === undefined ? undefined : Y(w.hasteY) });
  }
  for (const e of eventos(b.p, b.m, b.s, vi).evs) if (!P.ehVaga(e)) ocupado += e.dur;
  // crescendo e diminuendo valem em qualquer lugar, tambem em compasso vazio ou passando de compasso
  const crus = b.ts.map(t => { const c = t.map(conv), e = Leitor.endireitar(c); return [t, e, Leitor.grampos([c]).r.length ? c : e, c]; }), crua = new Map(crus.map(c => [c[3], c[1]])), acharF = l => { const f = b.semFormula ? null : Texto.formula(l.map(c => c[3]), { tratados: l.map(c => c[1]), nota: Math.min(99, ...notas.map(n => n.x)), larg: (r.x1 - r.x0) / r.S }); if (f) f.ts = f.ts.map(t => crua.get(t)); return f; };
  let fm = acharF(crus); if (fm?.duvida) fm = null; const daF = new Set(fm?.ts || []), cf = CifraCaneta.daTinta(b, crus); if (cf && fm?.ts.some(t => [...cf.usados].some(c => c[1] === t))) { fm = null; daF.clear(); } for (const c of cf?.usados || []) daF.add(c[1]);
  const gp = Leitor.grampos(crus.filter(c => !daF.has(c[1])).map(c => c[2])), resto1 = crus.filter(c => !gp.usados.has(c[2])), sp = Leitor.suplementares(resto1.map(c => c[1])), dAc = new Set(Leitor.acordesNaHaste(resto1.map(c => c[1]), vi).flatMap(a => a.ts)), bd = Leitor.bandeiras(resto1.filter(c => !daF.has(c[1]) && !dAc.has(c[1]) && !(sp.usadas.size && (sp.usadas.has(c[1]) || sp.encosta(Rede.caixa([c[1]]))))).map(c => c[1]), notas.filter(n => !n.pausa)), resto0 = resto1.filter(c => !bd.usados.has(c[1]) && !cf?.usados.has(c));
  // formula de compasso no comeco, e textos fora da pauta (Allegro, nota = 80, cresc...)
  fm = fm || acharF(resto0); if (fm && b.formula) fm = { ...fm, ...b.formula, duvida: false };
  if (soVer && cf && !fm && !bd.r.length && !gp.r.length && !resto0.length) return "calma";
  if (soVer && !fm && !bd.r.length) { // dinamica ou crescendo sozinhos tambem valem na hora, com um pouco mais de espera
    if (Leitor.suplementares(resto0.map(c => c[1])).usadas.size || Leitor.acordesNaHaste(resto0.map(c => c[1]), vi).length) return false; // acorde ainda sem haste
    const s = Letras.separar(resto0.map(c => c[1])); return !s.resto.length && !s.duvidas.length && s.achadas.every(o => o.nota > .7) && s.achadas.length + gp.r.length > 0 ? "calma" : false; }
  if (soVer) return !gp.r.length && (fm && !fm.duvida && fm.nota > .7 ? fm.ts.length === resto0.length : !fm && bd.r.length > 0 && !resto0.length);
  if (fm?.duvida) { b.ruim = true; perguntarFormula(b, fm); return; }
  const mf = fm?.proximo && b.m + 1 < P.total ? b.m + 1 : b.m, lidos = new Set([...(fm ? fm.ts : []), ...(cf ? [...cf.usados].map(c => c[1]) : [])]), textos = Texto.linhas(resto0.map(c => c[1]).filter(t => !lidos.has(t))).filter(o => o.bpm || !(w => w.achadas.length && !w.resto.length && !w.duvidas.length)(Letras.separar(o.ts))).filter(o => o.bpm || !(LetraCaneta.soNotas(o.ts, []) || Leitor.suplementares(o.ts).usadas.size || Leitor.acordesNaHaste(o.ts, vi).length));
  for (const o of textos) for (const t of [...o.ts, ...(o.incerto || [])]) lidos.add(t); let resto = resto0.filter(c => !lidos.has(c[1])).map(c => c[0]); const len = fm && mf === b.m ? fm.b * 4 / fm.t : d.len / P.D;
  // o que nao era texto e esta alem da barra pertence ao compasso vizinho: vira tinta pendente de la
  const larg = (r.x1 - r.x0) / r.S, alem = resto.filter(t => { const k = Rede.caixa([t.map(conv)]); return k.x0 > larg + .3 && !(k.w > 3 && k.h < k.w * .5); });
  if (alem.length) { const vz = geo(l).pautas.filter(x => x.p === b.p && x.s === b.s).map(x => ({ x, ref: refDe(l, x) })), ja = resto.length === alem.length && !gp.r.length && !fm && !textos.length; for (const t of alem) { const k = Rede.caixa([t]), v = vz.find(v => k.cx >= v.ref.x0 && k.cx < v.ref.x1); if (!v || v.x.m === b.m) continue; let n = blocos.find(o => o.p === b.p && o.s === b.s && o.m === v.x.m); if (!n) blocos.push(n = { p: b.p, s: b.s, m: v.x.m, ts: [], ref: v.ref }); n.ts.push(t); resto = resto.filter(o => o !== t); b.ts = b.ts.filter(o => o !== t); } if (ja && !resto.length) { blocos = blocos.filter(x => x !== b); return; } }
  // arco que passa para outro compasso
  const arcos = [], ts = [], volta = new Map();
  for (const t of resto) { const c = t.map(conv), k = Rede.caixa([c]); volta.set(c, t); if (k.w > 3 && k.h < k.w * .5 && (k.x1 > larg + 1.2 || k.x0 < -1.2)) arcos.push(k); else ts.push(c); }
  const res = ts.length ? Leitor.ler(ts, { notas, voz: vi, livre: Math.max(0, len - ocupado / P.D), simples: (fm && mf === b.m ? fm.t : P.estado(b.p, b.m).tipo) <= 4 }) : { cmds: [], estranhos: [] };
  let ultimo = null, novos = [];
  const antes = P.pilha.length;
  const linhasAntes = fm || textos.some(o => o.andamento);
  try { P.editar(() => { if (fm) P.formula(mf, fm.b, fm.t); for (const x of bd.r) P.passo(x.ids, 1); for (const o of textos) porTexto(b, o); if (cf) CifraCaneta.aplica(b, cf); [ultimo, novos] = aplicar({ q, cmds: res.cmds, notas }, forcar); for (const h of gp.r) { const de = tempoEm(b, h.x0), ate = tempoEm(b, h.x1, de); P.grampoEm(b.p, b.s, de, ate, h.sentido, h.y < 0); } }); }
  catch (e) { b.ruim = true; avisar(e.message + " Corrija a tinta com a borracha, ou toque em “Converter mesmo assim”.", 5000); anotar(b, ts, res, "nao coube"); return; }
  blocos = blocos.filter(x => x !== b);
  const tr = P.pilha.at(-1); if (P.pilha.length > antes || (tr && tr !== mudou.u)) { mudou.u = tr; tr.tinta = { p: b.p, s: b.s, m: b.m, ts: b.ts, ref: b.ref }; atualizar(tocados(tr)); }
  anotar(b, ts, res, novos.map(n => n.id)); const qual = res.cmds.find(c => c.tipo === "qual"); if (linhasAntes) remontar(); if (qual) perguntarDinamica(b, r, qual); const inc = textos.find(o => o.incerto); if (inc) pergunta("Não li o andamento", [["qt", "Texto antes de = " + inc.bpm, ""]], t => t && mudou(() => P.andamento(b.m, t, inc.bpm, inc.unidade, inc.ponto)));
  for (const k of arcos) ligarArco(b, k, novos);
  if (ligaPend && ligaPend.p === b.p && ligaPend.s === b.s && ligaPend.m === b.m && novos.length) { const pr = novos.find(n => n.nota); const de = ligaPend.de; ligaPend = null; if (pr) mudou(() => juntar2(de, pr.id)); }
  const du = novos.filter(n => escritas.get(n.id)?.duvida).length;
  if (res.estranhos.length) avisar("Não entendi parte do desenho e deixei de fora. Desfazer traz a tinta de volta.", 4000); else if (du) avisar(du === 1 ? "Fiquei em dúvida na nota laranja. Toque nela para corrigir." : `Fiquei em dúvida em ${du} notas laranja. Toque nelas para corrigir.`, 3500);
  if (ultimo && P.nota(ultimo)) { entrada = false; selecionar(ultimo); sel = []; marcar(); }
}
/** Formula em que o app ficou na duvida: pergunta, sem mexer na tinta. */
function perguntarFormula(b, fm) {
  const o = folha.getBoundingClientRect(), k = Rede.caixa(fm.ts), r = b.ref, vai = f => { b.ruim = false; Object.assign(b, f); if (!blocos.includes(b)) blocos.push(b); entender(false); }, l = [...new Set([fm.b + "/" + fm.t, "4/4", "3/4", "2/4", "6/8", "9/8", "12/8", "3/8", "2/2", "5/4"])];
  menu(o.left + (r.x0 + k.x1 * r.S) * z, o.top + (r.topo + 4.6 * r.S) * z, [...l.map(f => [`<b>${f}</b>`, () => vai({ formula: { b: +f.split("/")[0], t: +f.split("/")[1] } })]), ["São notas", () => vai({ semFormula: true })]], "Que fórmula é esta?"); $("#menu").classList.add("dins");
}
/** Pouco depois do ultimo traco: formula de compasso e bandeirola a mais valem na hora, sem esperar sair do compasso. */
let esperaTinta = 0;
function esperarTinta() {
  clearTimeout(esperaTinta); const b = ativo; if (!b?.ref || !b.ts.length) return;
  const vale = () => ativo === b && !atual && !riscados && idCaneta === null && b.ts.length && converter(b, false, true);
  esperaTinta = setTimeout(() => { const v = vale(); if (v === "calma") esperaTinta = setTimeout(() => { if (vale()) entender(false); }, 500); else if (v) entender(false); }, 700);
}
/** Onde (compasso e tempo) cai o x da tinta. Com de, procura o fim de um sinal que comeca em de. */
function tempoEm(b, X, de) {
  const { l } = pautaDe(b.p, b.s, b.m), g = geo(l), ox = l.div.offsetLeft, S = b.ref.S, x = b.ref.x0 + X * S - ox, qs = g.pautas.filter(q => q.p === b.p && q.s === b.s).sort((u, v) => u.x0 - v.x0), q = qs.find(q => x < q.x1 + (de ? .8 : -.8) * S) || qs.at(-1), m = q.m;
  const { d, evs } = eventos(b.p, m, b.s, vi), e0 = P.estado(b.p, m), bat = Math.min(d.len, 4 / e0.tipo * P.D), arr = Math.max(0, Math.min(1, (x - q.x0) / (q.x1 - q.x0))) * d.len;
  const px = e => { for (const n of e.els) { const w = g.notas.get(n.getAttribute("id")); if (w) return w.x; } const n = aplicar.xs && m === b.m && e.els.map(n => aplicar.xs.get(n.getAttribute("id"))).find(v => v !== undefined); return n === undefined || n === false || n === null ? null : b.ref.x0 - ox + n * S; };
  const l2 = evs.filter(e => !P.ehVaga(e)).map(e => ({ e, x: px(e) })).filter(o => o.x !== null);
  if (!de) { const o = l2.find(o => o.x > x - 1.4 * S); if (o) return { m, t: o.e.t }; const u = l2.at(-1), min = u ? u.e.t + u.e.dur : 0; return { m, t: Math.max(min >= d.len - 1 ? u.e.t : min, Math.min(d.len - bat, Math.round(arr / bat) * bat)) }; }
  const u = l2.filter(o => o.x < x + S).at(-1); let t = u ? u.e.t + u.e.dur : 0; if (!u || l2.at(-1) === u) t = Math.max(t, Math.min(d.len, Math.round(arr / bat) * bat)); if (l2.length && l2.at(-1) !== u) t = Math.min(t || d.len, l2.find(o => o.x >= x + S).e.t);
  if (m > de.m && t < 1) { const a = eventos(b.p, m - 1, b.s, vi).d.len; return m - 1 > de.m || a > de.t ? { m: m - 1, t: a } : { m, t: bat }; }
  if (m < de.m || (m === de.m && t <= de.t + 1)) { const e = eventos(b.p, de.m, b.s, vi), f = e.evs.find(e => !P.ehVaga(e) && e.t + e.dur > de.t + 1); return { m: de.m, t: f ? f.t + f.dur : e.d.len }; } return { m, t };
}
/** Texto lido da tinta: andamento (vale para todos, no comeco do compasso) ou expressao na nota mais proxima. */
function porTexto(b, o) {
  if (o.andamento) { const v = P.andamentoDe(b.m); if (o.incerto) return P.andamento(b.m, v.txt, o.bpm, o.unidade, o.ponto); return P.andamento(b.m, o.texto || v.txt, o.bpm || v.bpm, o.bpm ? o.unidade : v.unidade, o.bpm ? o.ponto : v.ponto); }
  const w = tempoEm(b, o.x), { evs } = eventos(b.p, w.m, b.s, vi), e = evs.filter(e => e.t <= w.t + 1).at(-1) || evs[0]; if (e) P.textoLivre(e.els[0].getAttribute("id"), o.texto, o.acima);
}
/** Letra fora da pauta que nao deu para ler: mostra as dinamicas; a escolhida fica como exemplo da letra do usuario. */
function perguntarDinamica(b, r, c) {
  const o = folha.getBoundingClientRect(), evs = eventos(b.p, b.m, b.s, vi).evs, g = geo(pautaDe(b.p, b.s, b.m).l), X = e => { const w = g.notas.get(e.els[0].getAttribute("id")); return w ? (w.x + pautaDe(b.p, b.s, b.m).l.div.offsetLeft - r.x0) / r.S : 0; };
  const e = evs.reduce((a, e) => !a || Math.abs(X(e) - c.x) < Math.abs(X(a) - c.x) ? e : a, null), id = e?.els[0].getAttribute("id"); if (!id) return;
  menu(o.left + (r.x0 + c.x * r.S) * z, o.top + (r.topo + (c.y1 + .6) * r.S) * z, [...["p", "mp", "mf", "f", "ff", "pp", "sf", "sfz", "fp", "ppp", "fff"].map(n => [`<i class="din">${n}</i>`, () => { mudou(() => P.dinamica(id, n, c.acima)); guardarExemplo(n, c.ts); }]), ["Outro texto…", () => pergunta("Texto", [["qt", "Escreva o texto", ""]], t => { if (!t) return; if (c.acima && Texto.ANDAM.some(a => t.toLowerCase().startsWith(a.toLowerCase()))) mudou(() => { const v = P.andamentoDe(b.m); P.andamento(b.m, t, v.bpm, v.unidade, v.ponto); }); else mudou(() => P.textoLivre(id, t, c.acima)); })], ["Nenhum", () => {}]], "O que está escrito?"); $("#menu").classList.add("dins");
}
function juntar2(a, b) { const x = P.achar(a), y = P.achar(b); if (!x || !y) return; const e = P.igual(x.n, y.n) && (x.m === y.m ? x.v.evs[x.v.evs.indexOf(x.e) + 1] === y.e || Math.abs(x.t + x.e.dur - y.t) < 1 : y.m === x.m + 1 && y.t < 1 && x.t + x.e.dur >= x.dados.len - 1) ? P.ligaduraValor(a) : P.ligaduraExpressao(a, b); if (e) avisar(e); }
function ligarArco(b, k, novos) {
  const lista = m => { const o = []; if (m < 0 || m >= P.total) return o; for (const e of eventos(b.p, m, b.s, vi).evs) if (!e.pausa) o.push(e.els[0].getAttribute("id")); return o; };
  const aqui = lista(b.m), larg = (b.ref.x1 - b.ref.x0) / b.ref.S;
  if (k.x1 > larg + 1) { const de = aqui.at(-1), ate = lista(b.m + 1)[0]; if (!de) return; if (ate) mudou(() => juntar2(de, ate)); else ligaPend = { p: b.p, s: b.s, m: b.m + 1, de }; }
  else { const de = lista(b.m - 1).at(-1); if (de && aqui[0]) mudou(() => juntar2(de, aqui[0])); }
}
/** Pelo keypad e pelo menu: acerta as vizinhas se der; se nao der, faz como o Sibelius e escreve por cima. */
function esperta(id, valor) { try { const r = P.duracaoEsperta(id, valor); if (r?.mexi) avisar("Encurtei a nota seguinte para o compasso fechar.", 2500); return r; } catch (e) { if (!e.cheio) throw e; return P.duracao(id, valor); } }
function aplicar({ q, cmds, notas }, forcar) {
  const xs = aplicar.xs = new Map(notas.map(n => [n.id, n.x])), base = { p: q.p, s: q.s, vi, m: q.m }, novos = [], feitas = new Set(); let ult = null;
  const altura = (c, t) => { const i = P.linhaBaixo(q.p, q.m, q.s, t) + Math.round((4 - c.y) * 2), grau = ((i % 7) + 7) % 7, oit = Math.floor(i / 7); return { grau, oit, alter: c.alter ?? P.alterEmVigor(q.p, q.m, q.s, t, grau, oit) }; };
  const alvoDe = x => x.id || x.nova?.id, livre = (evs, t0, t1) => !evs.some(e => !P.ehVaga(e) && e.t < t1 - 1 && e.t + e.dur > t0 + 1);
  for (const c of cmds) try {
    if (c.tipo === "nota" || c.tipo === "pausa") {
      let { d, evs } = eventos(q.p, q.m, q.s, vi), ant = null, junto = null;
      for (const e of evs) if (!P.ehVaga(e)) { const id = e.els.map(n => n.getAttribute("id")).find(i => xs.has(i)), x = xs.get(id); if (x === undefined) continue; if (!e.pausa && Math.abs(x - c.x) < .85 && notas.some(n => n.id === id)) junto = e; else if (x < c.x) ant = e; }
      if (junto && c.tipo === "nota") { const id = junto.els[0].getAttribute("id"); for (const h of c.cabecas) { const n = P.somar(id, altura(h, junto.t)); xs.set(n, c.x); ult = c.id = n; } continue; }
      const t = ant ? ant.t + ant.dur : 0;
      if (c.tup && !feitas.has(c.tup.g)) { feitas.add(c.tup.g); const d1 = P.real({ tipo: c.valor, pontos: 0 }) * c.tup.n; if (t + d1 > d.len + 1 || !livre(evs, t, t + d1)) throw Object.assign(new Error("A quiáltera não cabe no compasso."), { cheio: true }); P.tupleto({ ...base, t }, { tipo: c.valor, pontos: 0 }, c.tup.a, c.tup.n); evs = eventos(q.p, q.m, q.s, vi).evs; }
      const g = evs.find(e => e.tup && t >= e.tup.t0 - 1 && t < e.tup.t1 - 1)?.tup; let v = { tipo: c.valor, pontos: c.pontos }, dur = P.real(v) * (g ? g.n / g.a : 1);
      if (!g && !c.tup && t + dur > d.len + 1 && t < d.len - 1 && c === cmds.filter(x => x.tipo === "nota" || x.tipo === "pausa").at(-1)) { const s = P.simples(d.len - t); if (s && s.pontos < 2 && livre(evs, t, d.len)) { v = s; dur = P.real(s); c.duvida = true; avisar("A última nota passava do compasso: encurtei. Toque nela se não for isso.", 4000); } }
      if (t + dur > d.len + 1) throw Object.assign(new Error("O que você escreveu passa do tamanho do compasso."), { cheio: true });
      if (!livre(evs, t, t + dur)) throw Object.assign(new Error("Já há notas nesse lugar."), { cheio: true });
      const vistas = new Set(), alt = c.tipo === "nota" ? c.cabecas.map(h => altura(h, t)).filter(h => { const k = h.oit * 7 + h.grau; return !vistas.has(k) && vistas.add(k); }) : null;
      const r = P.inserir({ ...base, t }, v, alt);
      for (const id of r.ids) { P.auto.delete(id); P.achar(id).e.els.forEach(n => xs.set(n.getAttribute("id"), c.x)); }
      ult = c.id = r.ids[0]; armado = v; novos.push({ id: c.id, nota: c.tipo === "nota" });
      escritas.set(c.id, { alts: alternativas(c), ts: c.ts, cl: c.cl, duvida: c.duvida, barra: !!c.grupo, p: c.p, quando: Date.now() }); if (cfg.meus.length && c.ts && !c.grupo) { const top = x => x.indexOf(Math.max(...x)); if (top(Rede.classificar(c.ts).p) !== top(Rede.classificar(c.ts, false).p)) cfg.ajudou = (cfg.ajudou || 0) + 1; }
    } else if (c.tipo === "somar") { const a = P.achar(c.id); if (a) ult = P.somar(c.id, altura(c, a.t)); }
    else if (c.tipo === "apagar") { P.apagar(c.ids); ult = null; }
    else if (c.tipo === "selecionar") ult = c.id;
    else if (c.tipo === "acid") { P.acidente([c.id], c.alter); ult = c.id; }
    else if (c.tipo === "valor" || c.tipo === "ponto") {
      const a = P.achar(c.id), v = P.valorDe(c.id); if (!a || !v) continue;
      const n = c.tipo === "valor" ? { tipo: c.valor, pontos: v.pontos } : { tipo: v.tipo, pontos: v.pontos + 1 }, f = a.e.tup ? a.e.tup.n / a.e.tup.a : 1;
      if (a.e.tup && (a.t + P.real(n) * f > a.dados.len + 1 || !livre(a.v.evs, a.t + a.e.dur, a.t + P.real(n) * f))) throw Object.assign(new Error("Não cabe neste compasso."), { cheio: true });
      const rd = P.duracaoEsperta(c.id, n); if (rd.mexi) avisar("Encurtei a nota seguinte para o compasso fechar.", 2500); ult = rd.ids[0]; const x = xs.get(c.id); P.achar(ult).e.els.forEach(y => xs.set(y.getAttribute("id"), x)); cmds.forEach(y => { if (y.alvo?.id === c.id) y.alvo.id = ult; });
    } else if (c.tipo === "artic") { const id = alvoDe(c.alvo), g = { stopped: "technical", "up-bow": "technical", "down-bow": "technical", fermata: null }; if (id) P.articular([id], c.nome in g ? g[c.nome] : "articulations", c.nome); }
    else if (c.tipo === "dinamica") { const id = c.alvo && alvoDe(c.alvo) || eventos(q.p, q.m, q.s, vi).evs[0]?.els[0].getAttribute("id") || [...P.ler(q.p, q.m).vozes.values()].find(v => v.s === q.s)?.evs[0]?.els[0].getAttribute("id"); if (id) P.dinamica(id, c.nome, c.acima); }
    else if (c.tipo === "grampo") { const a = alvoDe(c.de), b = alvoDe(c.ate); if (a && b) P.grampo(a, b, c.sentido); }
    else if (c.tipo === "ligadura") { const a = alvoDe(c.de), b = alvoDe(c.ate); if (a && b) juntar2(a, b); }
  } catch (e) { if (e.cheio && !forcar) throw e; if (!e.cheio) console.warn(e); }
  return [ult, novos];
}
const CL_VALOR = { quarter: "quarter", half: "half", eighth: "eighth", "16th": "16th", "32nd": "32nd", "64th": "64th", aberta: "whole", pausa4: "r:quarter", pausa8: "r:eighth", pausa16: "r:16th", pausa32: "r:32nd" };
function alternativas(c) {
  const pref = c.tipo === "pausa" ? "r:" : "", l = [pref + c.valor, ...c.alts.map(a => pref + a)];
  if (c.p) [...c.p].map((p, i) => [p, CL_VALOR[Rede.CLASSES[i]]]).filter(x => x[1] && x[0] > .02).sort((a, b) => b[0] - a[0]).slice(0, 4).forEach(x => l.push(x[1]));
  return [...new Set(l)].slice(0, 5);
}

// ---------- correcao rapida ----------
const ICONE_VALOR = { whole: "k1_6", half: "k1_5", quarter: "k1_4", eighth: "k1_3", "16th": "k1_2", "32nd": "k1_1", "64th": "k2_4", breve: "k2_8" }, NOME_VALOR = { whole: "semibreve", half: "mínima", quarter: "semínima", eighth: "colcheia", "16th": "semicolcheia", "32nd": "fusa", "64th": "semifusa" };
const GLIFO_PAUSA = { whole: "𝄻", half: "𝄼", quarter: "𝄽", eighth: "𝄾", "16th": "𝄿", "32nd": "𝅀", "64th": "𝅁" };
function fecharOpcoes() { $("#opcoes")?.remove(); }
function abrirOpcoes(id) {
  fecharOpcoes(); const e = escritas.get(id), a = P.achar(id); if (!a || P.auto.has(id)) return;
  const l = linhaDe(a.m), n = geo(l).notas.get(id); if (!n) return; const d = document.createElement("div"); d.id = "opcoes";
  const agora = (a.e.pausa ? "r:" : "") + (P.valorDe(id)?.tipo || "whole"), lista = [...new Set([agora, ...(e?.alts || []).slice(0, 3), ...["half", "quarter", "eighth", "16th"].map(x => (a.e.pausa ? "r:" : "") + x)])].slice(0, 7);
  d.innerHTML = lista.map(v => { const r = v.startsWith("r:"), t = v.replace("r:", ""), nome = (r ? "Pausa de " : "") + NOME_VALOR[t]; return `<button data-v="${v}" class="${v === agora ? "on" : ""}" title="${nome}" aria-label="${nome}">${r ? `<small>pausa</small>${ICONES[{ quarter: "k1_0" }[t]] && t === "quarter" ? "𝄽" : GLIFO_PAUSA[t]}` : ICONES[ICONE_VALOR[t]] || t}</button>`; }).join("") +
    (a.e.pausa ? "" : `<button data-v="+" aria-label="Subir">↑</button><button data-v="-" aria-label="Descer">↓</button>`) + `<button data-v="x" aria-label="Apagar">${ICONES.apagar}</button>`;
  folha.append(d); const x = l.div.offsetLeft + n.x - d.offsetWidth / 2, S = 18 * cfg.escala / 100;
  Object.assign(d.style, { left: Math.max(4, Math.min(folha.clientWidth - d.offsetWidth - 4, x)) + "px", top: l.div.offsetTop + Math.max(n.y1, n.hasteY || 0) + S * 1.3 + "px" });
  d.onclick = ev => {
    const v = ev.target.closest("button")?.dataset.v; if (!v) return;
    if (v === "+" || v === "-") { mudou(() => P.mover([id], v === "+" ? 1 : -1)); bip(P.altura(P.nota(id)), a.p, a.m); certa(id); abrirOpcoes(id); return; }
    if (v === "x") { fecharOpcoes(); sel = [id]; apagarSel(); return; }
    aprender(id, v); if (v === agora) { certa(id); fecharOpcoes(); return; }
    const r = v.startsWith("r:"), val = { tipo: v.replace("r:", ""), pontos: P.valorDe(id)?.pontos || 0 }, x = P.achar(id);
    const novo = mudou(() => r === x.e.pausa ? esperta(id, val) : P.inserir({ p: x.p, s: x.s, vi: P.indiceVoz(x.p, x.m, x.k), m: x.m, t: x.t }, val, r ? null : [{ ...meioDaPauta(x), alter: 0 }]));
    if (novo) { const nid = novo.ids[0]; P.auto.delete(nid); escritas.set(nid, { ...(e || {}), duvida: false }); selecionar(nid); abrirOpcoes(nid); }
  };
}
const meioDaPauta = x => { const i = P.linhaBaixo(x.p, x.m, x.s, x.t) + 4; return { grau: i % 7, oit: Math.floor(i / 7) }; };
function certa(id) { const e = escritas.get(id); if (e) e.duvida = false; marcar(); }
/** Guarda o desenho com o nome certo; o reconhecedor passa a preferir isso em desenhos parecidos. */
function aprender(id, v) {
  const e = escritas.get(id); if (!e?.ts || e.barra) return; const c = Object.keys(CL_VALOR).find(k => CL_VALOR[k] === v); if (!c) return;
  // quem troca uma nota lida com certeza pode so ter mudado de ideia: nesse caso, aprende na segunda vez igual
  const k = e.cl + ">" + c, certo = e.cl !== c && !e.duvida && !(e.p && e.p[Rede.CLASSES.indexOf(c)] > .01);
  cfg.quase ||= {}; if (certo && !cfg.quase[k]) { cfg.quase[k] = 1; salvarCfg(); return; }
  guardarExemplo(c, e.ts); avisar(`Guardei na base da sua escrita (${cfg.meus.length} exemplos).`); diario.push({ correcao: c, era: e.cl, ts: enxuto(e.ts) }); salvarDiario();
}
/** O que voce escreveu, foi lido e ficou como estava tambem entra na memoria, depois de 40 s. */
const ESPERA_CONF = 40000;
function confirmarEscrita(ja) {
  if (!P) return; LetraCaneta.confirma(ja ? 4000 : ESPERA_CONF); CifraCaneta.confirma(ja ? 4000 : ESPERA_CONF); const t = Date.now(); let n = 0; for (const [id, e] of escritas) { if (e.visto || e.duvida || e.barra || !e.ts || !e.cl || t - e.quando < (ja ? 4000 : ESPERA_CONF)) continue; const a = P.achar(id); if (!a) { escritas.delete(id); continue; } e.visto = true; if (CL_VALOR[e.cl] !== (a.e.pausa ? "r:" : "") + P.valorDe(id)?.tipo) continue; n += lembrarExemplo(e.cl, e.ts, true); }
  if (n) { salvarCfg(); Memoria.mudou(); Rede.ensinar(cfg.meus); Letras.ensinar(cfg.meus); LetraCaneta.aprendeTudo(); }
}
setInterval(confirmarEscrita, 15000);
const enxuto = ts => ts.map(t => t.filter((p, i) => i % 2 === 0 || i === t.length - 1).map(p => [+p.x.toFixed(2), +p.y.toFixed(2)]));
/** conf: lido certo e nao corrigido (ate 14 por simbolo); os corrigidos valem mais e ficam ate 40. */
function lembrarExemplo(c, ts, conf) {
  const ralo = t => { const k = Math.max(1, Math.ceil(t.length / 32)); return t.filter((p, i) => i % k === 0 || i === t.length - 1); };
  cfg.meus.push({ c, ts: ts.map(t => ralo(t).map(p => ({ x: +p.x.toFixed(2), y: +p.y.toFixed(2) }))), ...(conf ? { ok: 1 } : {}) });
  const iguais = cfg.meus.filter(x => x.c === c && !!x.ok === !!conf); if (iguais.length > (conf ? 14 : 40)) cfg.meus.splice(cfg.meus.indexOf(iguais[0]), 1); return 1;
}
function guardarExemplo(c, ts) {
  lembrarExemplo(c, ts);
  salvarCfg(); Memoria.mudou(); (Rede.ensinar(cfg.meus), Letras.ensinar(cfg.meus), typeof LetraCaneta !== "undefined" && LetraCaneta.aprendeTudo());
}
let diario = []; try { diario = JSON.parse(localStorage.getItem("partitura-diario") || "[]"); } catch { /* vazio */ }
function salvarDiario() { while (diario.length > 250) diario.shift(); try { localStorage.setItem("partitura-diario", JSON.stringify(diario)); } catch { diario = diario.slice(-60); } }
function anotar(b, ts, r, fim) { diario.push({ ts: enxuto(ts), lido: r.cmds.map(c => [c.tipo, c.valor || c.nome || c.alter, c.pontos, c.cabecas?.map(h => +h.y.toFixed(1))]), estranhos: r.estranhos.length, ok: Array.isArray(fim) }); salvarDiario(); }

// ---------- borracha e laco ----------
function alvosBorracha(so) {
  const o = folha.getBoundingClientRect(), v = area.getBoundingClientRect(), r = [];
  for (const l of linhas) if (l.feita) { const k = l.div.getBoundingClientRect(); if (k.bottom < v.top || k.top > v.bottom) continue;
    const cx = (g, f) => { if (so && !so.includes(f.t)) return; const c = g.getBoundingClientRect(); if (c.width || c.height) r.push({ g, x0: (c.left - o.left) / z, x1: (c.right - o.left) / z, y0: (c.top - o.top) / z, y1: (c.bottom - o.top) / z, l, ...f }); };
    l.div.querySelectorAll("g.note").forEach(g => { g.querySelectorAll("g.notehead").forEach(c => cx(c, { t: "nota", id: g.id })); g.querySelectorAll("g.accid").forEach(c => cx(c, { t: "acid", id: g.id })); });
    l.div.querySelectorAll("g.rest").forEach(g => { if (!P.auto.has(g.id)) cx(g, { t: "nota", id: g.id }); });
    l.div.querySelectorAll("g.artic,g.dots").forEach(g => { const n = g.closest("g.note") || g.closest("g.chord")?.querySelector("g.note") || g.closest("g.rest"); if (n) cx(g, { t: g.classList.contains("dots") ? "pontos" : "artic", id: n.id }); });
    l.div.querySelectorAll("g.tupletNum").forEach(g => { const n = g.closest("g.tuplet")?.querySelector("g.note,g.rest"); if (n) cx(g, { t: "quialtera", id: n.id, sozinha: true }); });
    l.div.querySelectorAll("g.flag").forEach(g => { const n = g.closest("g.note") || g.closest("g.chord")?.querySelector("g.note"); if (n) cx(g, { t: "haste", ids: [n.id], grupo: n }); });
    l.div.querySelectorAll("g.beam > polygon").forEach(g => { const c = g.getBoundingClientRect(), x0 = (c.left - o.left) / z, x1 = (c.right - o.left) / z, dx = l.div.offsetLeft, S = geo(l).pautas[0].S, ids = [...geo(l).notas].filter(([id, n]) => n.hasteX !== undefined && n.hasteX + dx > x0 - .3 * S && n.hasteX + dx < x1 + .3 * S && g.parentNode.querySelector("#" + id)).map(a => a[0]); if (!ids.length) return;
      const m = matriz(g), q = [...g.points].map(p => DOMPoint.fromPoint(p).matrixTransform(m)).map(p => ({ x: (p.x - o.left) / z, y: (p.y - o.top) / z })).sort((a, b) => a.x - b.x), a = { x: q[0].x, y: (q[0].y + q[1].y) / 2 }, b = { x: q[2].x, y: (q[2].y + q[3].y) / 2 }; cx(g, { t: "haste", ids, grupo: g.parentNode, pts: Array.from({ length: 40 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / 39, y: a.y + (b.y - a.y) * i / 39 })) }); });
    l.div.querySelectorAll("g.verse").forEach(g => { const n = g.closest("g.note") || g.closest("g.chord")?.querySelector("g.note"); if (n) cx(g, { t: "letra", id: n.id, sozinha: true, verso: P.versoNo(n.id, [...g.parentNode.children].filter(x => x.classList.contains("verse")).indexOf(g)) }); });
    l.div.querySelectorAll("g.fermata").forEach(g => cx(g, { t: "fermata" })); l.div.querySelectorAll("g.dynam").forEach(g => cx(g, { t: "dynamics" })); l.div.querySelectorAll("g.hairpin").forEach(g => cx(g, { t: "wedge" })); l.div.querySelectorAll("g.dir,g.tempo").forEach(g => cx(g, { t: "words" })); l.div.querySelectorAll("g.harm").forEach(g => cx(g, { t: "cifra" }));
    l.div.querySelectorAll("g.slur,g.tie").forEach(g => { const p = g.querySelector("path"); if (!p) return; const n = p.getTotalLength(), m = matriz(p), pts = Array.from({ length: 40 }, (_, i) => { const q = DOMPoint.fromPoint(p.getPointAtLength(n * i / 39)).matrixTransform(m); return { x: (q.x - o.left) / z, y: (q.y - o.top) / z }; }); cx(g, { t: g.classList.contains("tie") ? "tie" : "slur", pts }); });
  }
  return r;
}
function apagarEm(p) {
  riscados.p = p; (riscados.rastro ||= []).push(p); const R = riscados.r; if (LetraCaneta.apaga(p, R)) riscados.tinta = true; if (CifraCaneta.apaga(p, R)) riscados.tinta = true;
  for (const b of blocos) { const n = b.ts.length; b.ts = b.ts.filter(t => !t.some((q, i) => { const a = t[i - 1] || q, L = Math.hypot(q.x - a.x, q.y - a.y), u = L ? Math.max(0, Math.min(1, ((p.x - a.x) * (q.x - a.x) + (p.y - a.y) * (q.y - a.y)) / L / L)) : 0; return Math.hypot(a.x + (q.x - a.x) * u - p.x, a.y + (q.y - a.y) * u - p.y) < R; })); if (b.ts.length !== n) { b.ruim = false; riscados.tinta = true; } }
  for (const a of riscados.alvos) if (!riscados.sai.has(a) && !(a.t === "haste" && [...riscados.sai].some(x => x.grupo === a.grupo && x.ids.some(i => a.ids.includes(i)))) && (a.pts ? a.pts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < R) : Math.hypot(Math.max(0, a.x0 - p.x, p.x - a.x1), Math.max(0, a.y0 - p.y, p.y - a.y1)) < R * .55)) { riscados.sai.add(a); a.g.classList.add("saindo"); }
  pintar();
}
function fimBorracha(r) {
  blocos = blocos.filter(b => b.ts.length); if (!blocos.includes(ativo)) ativo = null;
  const l = [...r.sai], notas = l.filter(a => a.t === "nota").map(a => a.id), outros = l.filter(a => a.t !== "nota" && !(a.id && notas.includes(a.id))); if (!l.length) { if (!r.tinta && r.rastro) Livre.borrar(r.rastro); pintar(); botaoPronto(); return; }
  if (outros.some(a => a.t === "haste") && notas.length) outros.splice(0, outros.length, ...outros.filter(a => a.t !== "haste" || !a.ids.some(i => notas.includes(i))));
  sel = [];
  // se a nota inteira foi apagada, os sinais dela vao junto; senao, sai so o sinal
  mudou(() => P.editar(() => {
    for (const a of outros) {
      if (a.t === "acid") P.mudarAltura([a.id], x => ({ ...x, alter: P.daArmadura(P.estado(P.achar(a.id).p, P.achar(a.id).m).fifths, x.grau) }));
      else if (a.t === "haste") P.passo(a.ids, -1);
      else if (a.t === "quialtera") P.desfazerQuialtera(a.id);
      else if (a.t === "artic") P.limparArtic([a.id]);
      else if (a.t === "letra") P.porLetra(a.id, a.verso, "");
      else if (a.t === "pontos") { const v = P.valorDe(a.id); if (v?.pontos) esperta(a.id, { tipo: v.tipo, pontos: 0 }); }
      else if (notas.length && ["slur", "tie"].includes(a.t)) continue;
      else apagarSinal(a);
    }
    if (notas.length) P.apagar(notas.filter(id => P.nota(id)));
  }));
  folha.querySelectorAll(".saindo").forEach(g => g.classList.remove("saindo")); pintar(); botaoPronto();
}
const apagarSinal = a => acharSinal(a)?.f();
function acharSinal(a) { // acha no MusicXML o sinal desenhado mais perto
  const g = geo(a.l), ox = a.l.div.offsetLeft, oy = a.l.div.offsetTop, S = 18 * cfg.escala / 100, x = a.pts ? Math.min(a.pts[0].x, a.pts.at(-1).x, a.x0 + S) : a.t === "wedge" ? a.x0 : (a.x0 + a.x1) / 2, y = (a.y0 + a.y1) / 2; let m = null;
  const ver = (px, py, f, mais) => { const d = Math.abs(px - x) + Math.abs(py - y) * .35; if (!m || d < m.d) m = { d, f, ...mais }; };
  for (const q of g.pautas) {
    const d = P.ler(q.p, q.m);
    if (["slur", "tie", "fermata"].includes(a.t)) { for (const v of d.vozes.values()) for (const e of v.evs) for (const n of e.els) {
      const z = g.notas.get(n.getAttribute("id")); if (!z || +texto(n, "staff", 1) !== q.s) continue; const id = n.getAttribute("id");
      if (a.t === "tie") { if (filhos(n, "tie").some(t => t.getAttribute("type") === "start")) ver(ox + z.x1, oy + z.y, () => P.ligaduraValor(id)); }
      else if (a.t === "fermata") { if (n.getElementsByTagName("fermata").length) ver(ox + z.x, oy + z.y, () => P.articular([id], null, "fermata")); }
      else for (const s of n.getElementsByTagName("slur")) if (s.getAttribute("type") === "start") ver(ox + z.x, oy + z.y, () => { P.tirarSlur(q.p, { x: s, m: q.m }); P.tirarOrfas(q.p); });
    } }
    else if (a.t === "cifra") { for (const o of d.outros) if (o.el.localName === "harmony" && +texto(o.el, "staff", 1) === q.s) { const w = CifraCaneta.tempos(a.l, q).find(w => Math.abs(w.t - o.t) < 2); ver(ox + (w ? w.x : q.x0 + (q.x1 - q.x0) * o.t / d.len) + S, oy + q.topo - 2.5 * q.S, () => { P.tocar(q.p, q.m); o.el.remove(); }, { o, q, e: o.el }); } }
    else for (const o of d.outros) if (o.el.localName === "direction" && +texto(o.el, "staff", 1) === q.s) {
      const e = o.el.getElementsByTagName(a.t)[0] || (a.t === "words" && o.el.getElementsByTagName("metronome")[0]); if (!e || (a.t === "wedge" && e.getAttribute("type") === "stop")) continue;
      ver(ox + xDe({ p: q.p, s: q.s, m: q.m, t: o.t, vi: 0 }, g, q), oy + q.topo + 2 * q.S, () => {
        P.tocar(q.p, q.m); o.el.remove(); if (a.t !== "wedge") return;
        const k = e.getAttribute("number") || "1"; for (let i = q.m; i < P.total; i++) { const f = [...P.comp[q.p][i].getElementsByTagName("wedge")].find(w => (w.getAttribute("number") || "1") === k && w.getAttribute("type") === "stop" && (i > q.m || o.t <= 0 || true)); if (f) { P.tocar(q.p, i); f.closest("direction").remove(); break; } }
      }, { o, q, e, get fim() { const k = e.getAttribute("number") || "1"; for (let i = q.m; i < P.total; i++) { const x = P.ler(q.p, i).outros.find(w => w.el.localName === "direction" && [...w.el.getElementsByTagName("wedge")].some(w => (w.getAttribute("number") || "1") === k && w.getAttribute("type") === "stop") && (i > q.m || w.t > o.t)); if (x) return { m: i, t: x.t }; } return null; } });
    }
  }
  return m && m.d < S * 9 ? m : null;
}
function fimLaco(l) {
  const cl = Rede.caixa([l]), lm = Math.max(9 / z, .9 * 18 * cfg.escala / 100), toqueSo = cl.w < lm && cl.h < lm; // o Pencil treme: um toque vem com dezenas de pontos
  if (toqueSo && clip?.tipo === "notas" && colando) { const id = notaEm(l[0].x, l[0].y, 1, .8); if (!id || !sel.includes(id)) { pintar(); return colarEm(l[0]); } }
  soltarLaco();
  const dentro = (x, y) => { let d = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i].y > y) !== (l[j].y > y) && x < (l[j].x - l[i].x) * (y - l[i].y) / (l[j].y - l[i].y) + l[i].x) d = !d; return d; };
  sel = []; for (const z of linhas) if (z.feita) for (const [id, n] of geo(z).notas) if (!P.auto.has(id) && dentro(z.div.offsetLeft + n.x, z.div.offsetTop + n.y)) sel.push(id);
  if (toqueSo) sel = []; else for (const a of alvosBorracha(["dynamics", "words", "wedge"])) { const y = (a.y0 + a.y1) / 2; if (dentro((a.x0 + a.x1) / 2, y) || (a.t === "wedge" && dentro(a.x0 + 2, y) && dentro(a.x1 - 2, y))) { a.achado = acharSinal(a); if (a.achado) lacados.push(a); } }
  if (toqueSo) { const id = notaEm(l[0].x, l[0].y, 1, .8); if (id) sel = [id]; } if (sel.length) { entrada = false; const p = posDaNota(sel[0]); if (p) cursor = p; } marcar(); pintar();
  if (sel.length || lacados.length) { const c = tentar(() => P.copiarNotas(sel, dirsDoLaco())); if (c) { clip = c; colando = true; lacados.feito = true; for (const a of lacados) a.g.classList.add("sel"); avisar("Copiado. Toque onde quer colar.", 3000); } } else colando = false;
  comandos();
}

// ---------- som ----------
let som = null, toque = null;
const audio = () => { som ||= new (window.AudioContext || window.webkitAudioContext)(); if (som.state !== "running") som.resume().catch(() => 0); /* no iPad pode ser "interrupted" */ return som; };
/** Troca a saida de som que travou (no iPad, depois do microfone) por uma nova. */
audio.nova = () => { const v = som; som = null; try { v?.close().catch(() => 0); } catch { } return audio(); };
function nota(freq, ini, dur, vol = 0.13) {
  const a = audio(), g = a.createGain(), o = a.createOscillator(), o2 = a.createOscillator(), g2 = a.createGain();
  o.type = "triangle"; o2.type = "sine"; o.frequency.value = freq; o2.frequency.value = freq * 2; g2.gain.value = 0.25;
  g.gain.setValueAtTime(0, ini); g.gain.linearRampToValueAtTime(vol, ini + 0.012); g.gain.exponentialRampToValueAtTime(vol * 0.45, ini + Math.max(0.05, dur * 0.6)); g.gain.linearRampToValueAtTime(0.0001, ini + dur + 0.05);
  o.connect(g); o2.connect(g2).connect(g); g.connect(a.destination); for (const x of [o, o2]) { x.start(ini); x.stop(ini + dur + 0.08); }
  return [o, o2];
}
const midiDe = (h, trans) => h.oit * 12 + SEMITONS[h.grau] + h.alter + trans + 12;
const freq = (h, trans) => 440 * 2 ** ((h.oit * 12 + SEMITONS[h.grau] + h.alter + trans - 57) / 12);
function bip(h, p, m) { if (h && !h.unp) try { const pr = Sons.programa(p), tr = P.estado(p, Math.min(m, P.total - 1)).cromatico, a = audio(); if (!Sons.tocarNota(a, pr, midiDe(h, tr), a.currentTime, .35, .5)) { nota(freq(h, tr), a.currentTime, 0.3); Sons.carregar(a, pr).catch(() => {}); } } catch (e) { console.warn(e); } }
let carregando = 0;
async function tocar() {
  if (toque) return pararToque(); if (carregando) { carregando = 0; $("#btTocar").textContent = "▶ Tocar"; return; }
  const canta = Cantor.liga, au = canta ? null : reg?.audio; if (au?.blob instanceof Blob) { if (semDesenho(au.de) === semDesenho(P.exportar())) return tocarMuse(au.blob); if (!au.avisei) { au.avisei = true; avisar("A partitura mudou desde o áudio MuseSounds. Tocando com os sons do iPad; envie de novo ao PC para atualizar.", 5000); } }
  const a = audio(), falta = Sons.faltam(); if (falta.length) { const eu = carregando = Date.now(), de = P; $("#btTocar").textContent = "Baixando sons…"; await Promise.allSettled(falta.map(x => Sons.carregar(a, x))); if (carregando !== eu || P !== de) return; carregando = 0; if (Sons.faltam().length) avisar("Sem internet para baixar os sons. Tocando com o som simples.", 3500); }
  if (!canta) return tocarJa();
  const eu = carregando = Date.now(), de = P, bt = $("#btTocar"); bt.textContent = "Preparando vozes…"; let voz = null; try { voz = await Cantor.comeca(a, cursor?.m || 0, (i, n) => { if (carregando === eu) bt.textContent = `Vozes ${i + 1} de ${n}…`; }); } catch (e) { console.warn(e); if (carregando === eu) avisar("Não consegui preparar as vozes. Na primeira vez é preciso internet. Tocando sem cantar.", 5000); }
  if (carregando !== eu || P !== de) { voz?.stop(); return; } carregando = 0; tocarJa(voz);
}
/** Audio feito pelo MuseScore do PC com MuseSounds; a linha segue pelo tempo de cada compasso. */
const semDesenho = x => String(x).replace(/<\?desenho [^?]*\?>/g, ""); // riscar por cima nao muda o som
function tocarMuse(blob) {
  const el = new Audio(URL.createObjectURL(blob)), marcas = []; let t = 0, seg = .6 / P.D; for (let m = 0; m < P.total; m++) { const v = +P.comp[0][m].querySelector("sound[tempo]")?.getAttribute("tempo") || 0; if (v) seg = 60 / v / P.D; else if (!m) seg = 60 / 120 / P.D; const d = P.ler(0, m).len * seg; marcas.push({ m, t0: t, t1: t + d }); t += d; }
  const ini = marcas[cursor?.m || 0]?.t0 || 0; toque = { osc: [{ stop() { el.pause(); URL.revokeObjectURL(el.src); } }], muse: el }; $("#btTocar").textContent = "■ Parar"; el.onended = pararToque; el.onloadedmetadata = () => { if (ini) el.currentTime = ini; };
  el.play().catch(e => { console.warn(e); pararToque(); avisar("Não consegui tocar este áudio."); }); const eu = toque, passo = () => { if (toque !== eu) return; const x = marcas.find(q => el.currentTime < q.t1), r = $("#tocando"); if (x && r) linhaTocando(r, x, (el.currentTime - x.t0) / (x.t1 - x.t0)); toque.q = requestAnimationFrame(passo); }; passo();
}
function linhaTocando(r, x, f) { const l = linhaDe(x.m); if (!l?.feita) { if (l) desenhar(l); else return; } const q = geo(l).pautas.filter(w => w.m === x.m); if (!q.length) return; r.hidden = false; Object.assign(r.style, { left: l.div.offsetLeft + q[0].ini + (q[0].x1 - q[0].ini) * Math.max(0, Math.min(1, f)) + "px", top: l.div.offsetTop + q[0].topo - 10 + "px", height: q.at(-1).topo + 4 * q.at(-1).S - q[0].topo + 20 + "px" }); }
function tocarJa(voz) {
  const a = audio(), tempoEm = m => +P.comp[0][m].querySelector("sound[tempo]")?.getAttribute("tempo") || 0; let bpm = 0, seg; for (let m = cursor?.m || 0; m >= 0 && !bpm; m--) bpm = tempoEm(m); seg = 60 / (bpm || 100) / P.D;
  toque = { m: cursor?.m || 0, t: a.currentTime + 0.12, osc: [], marcas: [], presas: new Map() }; const como = Sons.interprete();
  if (voz) { toque.osc.push(voz); toque.t = a.currentTime + .4; voz.solta(toque.t); }
  $("#btTocar").textContent = "■ Parar";
  const passo = () => {
    if (!toque) return; voz?.passo(a.currentTime);
    while (toque.m < P.total && toque.t < a.currentTime + 1.2) {
      const m = toque.m; let len = 0; const novoT = tempoEm(m); if (novoT) seg = 60 / novoT / P.D;
      for (let p = 0; p < P.partes.length; p++) {
        const d = P.ler(p, m), tr = P.estado(p, m).cromatico; len = Math.max(len, d.len);
        for (const v of d.vozes.values()) for (const e of v.evs) if (!e.pausa) for (const n of e.els) {
          const h = P.altura(n); if (!h || h.unp || voz?.ids.has(n.getAttribute("id")) || filhos(n, "tie").some(x => x.getAttribute("type") === "stop")) continue;
          let dur = e.dur, mm = m, ev = e, vv = v, nn = n; // soma as ligadas
          while (nn && filhos(nn, "tie").some(x => x.getAttribute("type") === "start")) {
            let i = vv.evs.indexOf(ev) + 1; if (i >= vv.evs.length) { if (++mm >= P.total) break; const k = texto(nn, "voice", "1"); vv = P.ler(p, mm).vozes.get(k); i = 0; if (!vv) break; }
            ev = vv.evs[i]; nn = ev?.els.find(x => P.igual(x, n)); if (nn) dur += ev.dur;
          }
          { const ti = toque.t + e.t * seg, du = Math.max(0.05, dur * seg - 0.03); toque.osc.push(...(Sons.tocarNota(a, Sons.programa(p), midiDe(h, tr), ti + Math.random() * .008, du, .42 / Math.sqrt(P.partes.length), como(p, m, e, n, dur)) || nota(freq(h, tr), ti, du, 0.13 / Math.sqrt(P.partes.length)))); }
        }
      }
      toque.marcas.push({ m, t0: toque.t, t1: toque.t + len * seg }); toque.t += len * seg; toque.m++;
    }
    const x = toque.marcas.find(q => a.currentTime < q.t1), r = $("#tocando");
    if (!x && toque.m >= P.total) return pararToque();
    if (x && r) {
      const l = linhaDe(x.m), q = geo(l).pautas.filter(z => z.m === x.m);
      if (q.length) { const f = Math.max(0, (a.currentTime - x.t0) / (x.t1 - x.t0)); r.hidden = false; Object.assign(r.style, { left: l.div.offsetLeft + q[0].ini + (q[0].x1 - q[0].ini) * f + "px", top: l.div.offsetTop + q[0].topo - 8 + "px", height: q.at(-1).topo + 4 * q[0].S - q[0].topo + 16 + "px" }); }
      if (toque.vista !== l) { toque.vista = l; if ((l.div.offsetTop + l.div.offsetHeight) * z > area.scrollTop + area.clientHeight || l.div.offsetTop * z < area.scrollTop) area.scrollTo({ top: l.div.offsetTop * z - 30, behavior: "smooth" }); }
    }
    toque.q = requestAnimationFrame(passo);
  };
  passo();
}
function pararToque() { if (!toque) return; cancelAnimationFrame(toque.q); for (const o of toque.osc) try { o.stop(); } catch { /* ja parou */ } toque = null; $("#btTocar").textContent = "▶ Tocar"; if ($("#tocando")) $("#tocando").hidden = true; }

// ---------- janelas ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function janela(html, acoes) {
  dlg.innerHTML = html; if (!dlg.open) dlg.showModal();
  dlg.onclick = e => { const b = e.target.closest("[data-x]"); if (!b) return; const [n, ...r] = b.dataset.x.split("|"); if (n === "fechar") dlg.close(); else acoes[n]?.(...r, b); };
}
const CORDA = [["Violino I", "Vln. I", 41, [["G", 2]]], ["Violino II", "Vln. II", 41, [["G", 2]]], ["Viola", "Vla.", 42, [["C", 3]]], ["Violoncelo", "Vc.", 43, [["F", 4]]], ["Contrabaixo", "Cb.", 44, [["F", 4]], -12]];
const INSTR = [["Flauta", "Fl.", 74, [["G", 2]]], ["Oboé", "Ob.", 69, [["G", 2]]], ["Clarinete em Si♭", "Cl.", 72, [["G", 2]], -2, -1], ["Fagote", "Fg.", 71, [["F", 4]]], ["Trompa em Fá", "Tpa.", 61, [["G", 2]], -7, -4], ["Trompete em Si♭", "Tpt.", 57, [["G", 2]], -2, -1], ["Trombone", "Tbn.", 58, [["F", 4]]], ["Tuba", "Tba.", 59, [["F", 4]]],
  ...CORDA, ["Violino", "Vln.", 41, [["G", 2]]], ["Soprano", "S.", 53, [["G", 2]]], ["Contralto", "A.", 53, [["G", 2]]], ["Tenor", "T.", 53, [["G", 2, -1]]], ["Baixo", "B.", 53, [["F", 4]]], ["Piano", "Pno.", 1, [["G", 2], ["F", 4]]], ["Violão", "Viol.", 25, [["G", 2, -1]]]]
  .map(([nome, abrev, midi, claves, cromatico, diatonico]) => ({ nome, abrev, midi, claves, cromatico, diatonico }));
const pega = ns => ns.map(n => INSTR.find(i => i.nome === n));
const MODELOS = { "Uma pauta (violino)": pega(["Violino"]), "Quarteto de cordas": pega(["Violino I", "Violino II", "Viola", "Violoncelo"]), "Orquestra de cordas": pega(CORDA.map(c => c[0])), "Piano": pega(["Piano"]), "Coro (SATB)": pega(["Soprano", "Contralto", "Tenor", "Baixo"]), "Coro e piano": pega(["Soprano", "Contralto", "Tenor", "Baixo", "Piano"]) };
const TONS = ["Dó♭ maior / lá♭ menor", "Sol♭ maior / mi♭ menor", "Ré♭ maior / si♭ menor", "Lá♭ maior / fá menor", "Mi♭ maior / dó menor", "Si♭ maior / sol menor", "Fá maior / ré menor", "Dó maior / lá menor", "Sol maior / mi menor", "Ré maior / si menor", "Lá maior / fá♯ menor", "Mi maior / dó♯ menor", "Si maior / sol♯ menor", "Fá♯ maior / ré♯ menor", "Dó♯ maior / lá♯ menor"];
const opTons = v => TONS.map((n, i) => `<option value="${i - 7}" ${i - 7 === v ? "selected" : ""}>${n}</option>`).join("");

async function janelaInicio() {
  const l = (await Arquivos.listar()).sort((a, b) => b.quando - a.quando);
  janela(`<h2>Partituras</h2><div class="op"><button class="forte" data-x="nova">Nova partitura</button><button data-x="abrir">Abrir arquivo ou áudio do PC</button></div>
    <p>No iPad, escolha o arquivo <b>.musicxml</b> na pasta “Partitura iPad” do Google Drive.</p>
    <h3>Neste aparelho</h3><div class="lista">${l.map(r => `<div><button class="nome" data-x="ir|${r.id}">${esc(r.titulo)} <small>${new Date(r.quando).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</small></button><button data-x="apagar|${r.id}" aria-label="Apagar ${esc(r.titulo)}">Apagar</button></div>`).join("") || "<p>Nenhuma ainda.</p>"}</div>
    <h3>Escrita à mão</h3><div class="op"><button data-x="escrita">Minha escrita (${cfg.meus.length})</button><button data-x="ensinar">Ensinar minha letra</button><button data-x="ajuda">Como escrever</button><button data-x="diario">Enviar amostras da minha escrita</button></div><h3>Aparência</h3><div class="op"><button data-x="cores">Cores</button></div><h3>Tamanho da pauta (muda quantos compassos cabem na linha)</h3><div class="op"><button data-x="tam|-10">Menor</button><button data-x="tam|10">Maior</button></div><h3>Números de cima do teclado</h3><div class="op"><button data-x="num">${cfg.numeros === "valores" ? "Valores das notas (como no keypad)" : "Intervalos (como no Sibelius)"}</button></div><h3>Aplicativo</h3><div class="op">${instalado ? "" : '<button data-x="instalar">Instalar</button>'}<button data-x="versao">Procurar atualização</button><button data-x="copia">Guardar cópia de tudo</button><button data-x="trazer">Trazer cópia</button></div><p><small>Versão ${VERSAO}. Atualiza sozinho com internet.</small></p>${P ? '<div class="fim"><button data-x="fechar">Voltar</button></div>' : ""}`, {
    num: () => { cfg.numeros = cfg.numeros === "valores" ? "intervalos" : "valores"; salvarCfg(); janelaInicio(); }, instalar: janelaInstalar, versao: () => procurarVersao(true), copia: guardarCopia, trazer: pedirCopia,
    nova: janelaNova, abrir: () => $("#arquivo").click(), ensinar: janelaEnsinar, escrita: janelaEscrita, cores: () => janelaCores(), ajuda: janelaAjuda, tam: d => { if (P) tamanho(+d); },
    diario: async () => { if (!diario.length) return avisar("Escreva alguma coisa primeiro."); const r = await Arquivos.enviar("minha-escrita.json", JSON.stringify({ exemplos: cfg.meus, diario, entrega })); if (r !== "cancelado") avisar("Amostras salvas. Elas servem para eu treinar o reconhecimento com a sua letra.", 4500); },
    ir: async id => { await guardarJa(); const r = await Arquivos.pegar(id); if (tentar(() => { abrir(r.xml, r); return 1; })) dlg.close(); },
    apagar: async (id, b) => { if (b.dataset.certo) { await Arquivos.apagar(id); if (reg?.id === id) reg.apagada = true; janelaInicio(); } else { b.dataset.certo = 1; b.textContent = "Apagar mesmo?"; } }
  });
}
function janelaNova() {
  let lista = MODELOS["Uma pauta (violino)"];
  janela(`<h2>Nova partitura</h2><label>Título<input type="text" id="nt" value="Sem título"></label>
    <h3>Instrumentos</h3><div class="op">${Object.keys(MODELOS).map(n => `<button data-x="mod|${n}">${n}</button>`).join("")}</div>
    <label>Acrescentar instrumento<select id="ni"><option value="">Escolha…</option>${INSTR.map((x, i) => `<option value="${i}">${x.nome}</option>`).join("")}</select></label><div id="nl"></div>
    <div class="cols"><label>Tonalidade<select id="nk">${opTons(0)}</select></label><label>Compasso<select id="nc">${["4/4", "3/4", "2/4", "2/2", "3/8", "6/8", "9/8", "12/8", "5/4", "5/8", "7/8"].map(x => `<option>${x}</option>`).join("")}</select></label><label>Quantos compassos<input type="number" id="nq" value="32" min="1" max="500"></label></div>
    <div class="fim"><button data-x="volta">Cancelar</button><button class="forte" data-x="criar">Criar</button></div>`, {
    mod: n => { lista = [...MODELOS[n]]; ver(); }, volta: janelaInicio, tira: i => { lista = lista.filter((_, j) => j !== +i); ver(); },
    criar: async () => {
      if (!lista.length) return avisar("Escolha ao menos um instrumento.");
      const [beats, tipo] = $("#nc").value.split("/").map(Number); await guardarJa();
      const nova = Partitura.nova({ titulo: $("#nt").value.trim() || "Sem título", partes: lista, compassos: Math.min(500, Math.max(1, +$("#nq").value || 32)), beats, tipo, fifths: +$("#nk").value });
      abrir(nova.exportar()); dlg.close(); cursor = { p: 0, s: 1, vi: 0, m: 0, t: 0 }; guardarLogo();
    }
  });
  const ver = () => $("#nl").innerHTML = `<div class="op">${lista.map((x, i) => `<button data-x="tira|${i}" title="Tirar">${x.nome} ✕</button>`).join("")}</div>`;
  $("#ni").onchange = e => { if (e.target.value) { lista = [...lista, INSTR[+e.target.value]]; e.target.value = ""; ver(); } }; ver();
}
function janelaPautas() {
  janela(`<h2>Pautas na tela</h2><p>Mostrar menos pautas deixa mais espaço para escrever. O arquivo continua com todas.</p>
    <div class="op"><button data-x="todas">Todas</button>${cursor ? `<button data-x="so">Só ${esc(P.pautas.find(x => x.p === cursor.p).nome)}</button>` : ""}</div>
    ${P.partes.map((_, i) => `<label class="chk"><input type="checkbox" value="${i}" ${visiveis.includes(i) ? "checked" : ""}> ${esc(P.pautas.find(x => x.p === i).nome)}</label>`).join("")}
    <div class="fim"><button data-x="fechar">Cancelar</button><button class="forte" data-x="ok">Mostrar</button></div>`, {
    todas: () => dlg.querySelectorAll("input").forEach(i => i.checked = true), so: () => dlg.querySelectorAll("input").forEach(i => i.checked = +i.value === cursor.p),
    ok: () => { const v = [...dlg.querySelectorAll("input:checked")].map(i => +i.value); if (!v.length) return avisar("Escolha ao menos uma."); visiveis = v; if (cursor && !v.includes(cursor.p)) { cursor = null; sel = []; entrada = false; } dlg.close(); montar(); }
  });
}
const CLAVES = { "Sol": ["G", 2, 0], "Sol 8ª abaixo": ["G", 2, -1], "Fá": ["F", 4, 0], "Dó na 3ª (viola)": ["C", 3, 0], "Dó na 4ª (tenor)": ["C", 4, 0] };
function janelaInserir() {
  cursor ||= { p: 0, s: 1, vi: 0, m: 0, t: 0 };
  const m = cursor.m, e = P.estado(cursor.p, m), id = sel.at(-1), f = fn => (...a) => { fn(...a); dlg.close(); marcar(); };
  janela(`<h2>Inserir</h2><h3>${id ? "Dinâmica na nota escolhida" : "Dinâmica: escolha e depois toque nas notas"}</h3><div class="op">${["ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "sf", "sfz", "fp"].map(d => `<button class="musica" data-x="din|${d}">${d}</button>`).join("")}<button data-x="din|" ${id ? "" : "disabled"}>Tirar</button></div>
    <div class="op" style="margin-top:8px"><button data-x="cresc" ${id ? "" : "disabled"}>Crescendo (H)</button><button data-x="dim" ${id ? "" : "disabled"}>Diminuendo (Shift+H)</button><button data-x="lig" ${id ? "" : "disabled"}>Ligadura (S)</button></div>
    <h3>Texto</h3><div class="op"><input type="text" id="tx" placeholder="pizz., Allegro, dolce…" style="flex:1;width:auto"><button data-x="tec" ${id ? "" : "disabled"}>Acima</button><button data-x="exp" ${id ? "" : "disabled"}>Abaixo</button></div>
    <h3>Quiáltera com o valor do keypad</h3><div class="op">${[2, 3, 4, 5, 6, 7].map(n => `<button data-x="qui|${n}">${n}</button>`).join("")}</div>
    <h3>A partir do compasso ${m + 1}</h3><div class="cols"><label>Tonalidade<select id="it">${opTons(cursor && P.estado(0, m).cromatico % 12 === 0 ? P.estado(0, m).fifths : e.fifths)}</select></label><label>Compasso<input type="text" id="ic" value="${e.beats}/${e.tipo}"></label>
    <label>Clave desta pauta<select id="iv"><option value="">Não mudar</option>${Object.keys(CLAVES).map(c => `<option>${c}</option>`).join("")}</select></label></div><div class="op"><button data-x="aplicar">Aplicar mudanças</button></div>
    <h3>Compassos</h3><div class="op"><button data-x="mais|1">+1 no fim</button><button data-x="mais|8">+8 no fim</button><button data-x="tirar">Apagar o compasso ${m + 1}</button></div>
    <div class="fim"><button data-x="fechar">Fechar</button></div>`, {
    din: f(d => { if (id) mudou(() => P.dinamica(id, d)); else if (d) { carimbo = { nome: d, fn: x => mudou(() => P.dinamica(x, d)) }; comandos(); } }), cresc: f(() => grampo("crescendo")), dim: f(() => grampo("diminuendo")), lig: f(ligar2), qui: f(n => quialtera(+n)),
    tec: f(() => $("#tx").value.trim() && mudou(() => P.textoLivre(id, $("#tx").value.trim(), true))), exp: f(() => $("#tx").value.trim() && mudou(() => P.textoLivre(id, $("#tx").value.trim(), false))),
    mais: f(n => mudou(() => P.acrescentar(+n))), tirar: f(() => { mudou(() => P.tirarCompasso(m)); sel = []; cursor = { ...cursor, m: Math.min(m, P.total - 1), t: 0 }; remontar(); }),
    aplicar: f(() => {
      const [b, t] = $("#ic").value.split("/").map(Number), k = +$("#it").value, c = CLAVES[$("#iv").value], ref = P.estado(0, m).cromatico % 12 === 0 ? P.estado(0, m).fifths : e.fifths;
      mudou(() => P.editar(() => {
        if (k !== ref) P.armadura(m, k);
        if ((b !== e.beats || t !== e.tipo) && b > 0 && b < 65 && [1, 2, 4, 8, 16, 32].includes(t)) P.formula(m, b, t);
        if (c) P.mudarClave(cursor.p, m, cursor.s, { sign: c[0], line: c[1], oct: c[2] });
      }));
      if (cursor) cursor.t = 0; remontar();
    })
  });
}
function janelaAjuda() {
  janela(`<h2>Como usar</h2><h3>Pencil</h3><ul><li><b>Escreva o compasso inteiro.</b> A pauta fica verde. Ela vira nota quando você escreve em outro compasso, toca fora com o Pencil ou toca em <b>Pronto</b>. Pode apoiar a mão.</li><li><b>Pauta laranja:</b> os tempos passaram do tamanho. Corrija a tinta e toque em Pronto.</li><li><b>Nota laranja:</b> fiquei em dúvida. Toque nela e escolha a certa.</li><li><b>Quiálteras:</b> junte as notas com a barra; se precisar, escreva um 3 em cima.</li><li><b>Fórmula de compasso:</b> escreva um número sobre o outro no começo do compasso (3/4, 6/8…).</li><li><b>Andamento e textos:</b> escreva Allegro, ♩ = 80, dolce, rit… fora da pauta.</li><li><b>Borracha rápida:</b> dois toques com a ponta do Pencil no mesmo lugar; mais dois voltam ao lápis.</li><li><b>Dinâmicas:</b> escreva p, pp, mp, mf, f, ff, sf, sfz… abaixo ou acima da pauta, fora das linhas.</li><li><b>Crescendo e diminuendo:</b> desenhe abaixo da pauta.</li><li><b>Arrastar:</b> ponha a ponta na cabeça da nota e puxe para cima ou para baixo: a nota passa por cada linha e espaço, com o nome e o som. Dinâmicas, textos e crescendos também andam; segure a ponta de um crescendo para esticá-lo.</li><li><b>Mais um traço na haste</b> muda colcheia em semicolcheia; a borracha na barra faz o contrário.</li><li><b>O compasso se acerta:</b> se você põe um ponto numa mínima, a mínima seguinte vira semínima. Tirar o ponto desfaz.</li></ul>
    <h3>Dedos</h3><ul><li><b>Um dedo</b> move a página; <b>dois dedos</b> aproximam e afastam.</li><li><b>Toque em qualquer coisa</b> para mudar: nota, dinâmica, texto, andamento, crescendo, ligadura, acidente, clave, armadura, fórmula, letra, cifra, título, autores e nome do instrumento.</li><li><b>Toque num compasso</b> para escolher; puxe as bolinhas azuis para pegar mais. Embaixo aparecem copiar, colar, transpor e o resto.</li><li><b>Toque e segure</b> no compasso, na barra de compasso, numa nota, acima ou abaixo da pauta: abre o menu daquele lugar.</li><li><b>Três dedos:</b> para a esquerda desfaz, para a direita refaz, juntar copia, abrir cola.</li><li><b>Três toques na clave</b> escolhem a pauta inteira; <b>dois toques</b> fora dela desmarcam.</li></ul>
    <h3>Filtro de letra</h3><ul><li>Em <b>Texto</b> ou <b>Página Inicial</b>, <b>Filtro de letra</b> escolhe só as sílabas do trecho escolhido, ou da partitura inteira.</li><li>Dá para copiar, recortar, apagar ou passar para outro verso, sem mexer nas notas.</li><li>Para colar, toque na primeira nota e em <b>Colar letra</b>. Se escolher compassos de várias pautas, a mesma letra vai para todas.</li></ul>
    <h3>Cantar a letra</h3><ul><li>Com letra escrita, aparece o botão <b>Cantar</b> ao lado de Tocar. As vozes cantam as sílabas e os instrumentos acompanham. Na primeira vez é preciso internet para baixar as vozes.</li><li>Na aba <b>Reproduzir</b>, <b>Vozes e verso</b> escolhe quem canta cada pauta, o verso e se é um cantor ou um coro.</li><li>Naipe do coro sem letra canta as sílabas do naipe que tem. Vírgula ou ponto na letra faz respirar.</li></ul>
    <h3>Revisor</h3><ul><li>Enquanto você escreve, o app marca <b>quintas e oitavas paralelas</b>, nota <b>fora da extensão</b> e <b>salto difícil</b> de cantar. Toque na marca com o dedo para ler ou ignorar.</li><li>O botão de avisos, embaixo à esquerda, abre a lista. Ali você escolhe o que revisar e muda as extensões.</li><li>Três ou mais oitavas seguidas contam como dobramento, sem aviso.</li></ul>
    <h3>Reduzir e distribuir</h3><ul><li>Na aba <b>Revisão</b>: <b>Reduzir para piano</b> junta as vozes em duas mãos; <b>Distribuir</b> passa a música para quarteto, orquestra de cordas, coro ou piano. A partitura original não muda.</li></ul>
    <h3>Juntar compassos</h3><ul><li>Escolha dois ou mais compassos e toque em <b>Juntar compassos</b>. <b>Na mesma linha</b> deixa todos num sistema só; <b>Num compasso só</b> soma os tempos (dois de 2/4 viram um de 4/4).</li></ul>
    <h3>Desenhar, voz 2 e Dubois</h3><ul><li><b>Perguntar</b>, no menu do <b>Dubois</b>, é aula particular: fale ou escreva “por que ④6 no compasso 5?”, “e se eu puser ⑥ aí?”, “tem outra opção?”. Ele justifica, compara e responde com voz.</li><li>No menu do <b>Dubois</b>: <b>Lições</b> abre o passo a passo que vem antes dos exercícios (também na lista de cantos, em cada etapa), <b>O que aprender</b> comenta o canto depois de pronto, <b>Como Dubois fez</b> mostra também as cadências, e <b>Imprimir</b> abre a folha do canto.</li><li><b>Desenhar</b> só risca por cima: a caneta não escolhe notas nem abre textos, e o dedo só rola e dá zoom.</li><li>Com a <b>voz 2</b> escolhida, o que você escreve embaixo da pauta é nota. Para pôr um <b>p</b> ali, volte à voz 1 ou complete antes o compasso da voz 2.</li><li>O plugin do <b>Dubois</b> abre num menu que flutua sobre a partitura. Arraste pela barra verde; ⤢ abre a tela completa dele.</li></ul>
    <h3>Cifras e acompanhamento</h3><ul><li>Escreva a cifra <b>em cima da pauta</b>: Am7, G/B, F#m7(b5), C7M, Bb. O <b>Lápis</b> já reconhece quando fica claro; o botão <b>Cifra</b> lê só cifras e acerta mais. Vale em compasso vazio também: ela cai na nota ou no tempo mais perto.</li><li>Cifra sublinhada é dúvida do app. <b>Toque numa cifra</b> para escolher outra leitura, digitar ou apagar. A correção entra na base de como você escreve.</li><li><b>Acompanhamento…</b> (botão Cifra, ou aba Texto) monta um piano a partir das cifras: acordes longos, um por tempo, baixo e acorde, ou arpejo. Cada cifra vale até a próxima.</li></ul>
    <h3>Letra da música</h3><ul><li>Com o <b>Lápis</b> mesmo, escreva embaixo das notas. Quando você para uns 3 segundos (ou toca em <b>✓ Pronto</b>), cada sílaba vai para a sua nota. Escrevendo embaixo de um verso pronto, começa o verso seguinte.</li><li>O botão <b>Letra</b> serve para escolher o verso e escrever só letra, sem o app pensar em notas ou dinâmicas.</li><li><b>Hífen</b> entre as sílabas da mesma palavra: co - ra - ção. Se a letra for maior que o espaço das notas, pode seguir escrevendo: vale a ordem.</li><li><b>Unir sílabas</b> de palavras diferentes na mesma nota: desenhe um <b>U</b> embaixo, entre as duas (que‿a). Vale também depois, embaixo da letra já pronta. Ou toque na sílaba e escolha <b>Unir</b>.</li><li>Sílaba <b>sublinhada em laranja</b> é dúvida. Toque nela para escolher outra opção ou digitar: o app aprende a sua letra com cada correção.</li></ul><h3>Borracha e laço</h3><ul><li><b>Borracha:</b> toque ou passe sobre tinta, notas, acidentes, pontos, ligaduras, dinâmicas ou o número da quiáltera.</li><li><b>Laço:</b> circule o que quiser (notas, dinâmicas, ligaduras, textos) e toque onde quer colar, quantas vezes precisar. Ou puxe a seleção para o lado: ela é copiada no lugar onde você soltar.</li></ul><h3>Escrever juntos</h3><ul><li>Toque em <b>Juntos</b>, crie a sala e mande o convite. Todos precisam estar com o app aberto. No app instalado, digite o código em vez de abrir o link.</li></ul><h3>Aplicações</h3><ul><li><b>Formatar partitura</b> e <b>Formatar partes</b> arrumam tudo pelas regras de Gould, como no MuseScore. <b>Ler partitura</b> manda um PDF ou foto para o PC ler.</li><li><b>Meus plugins</b>: os seus plugins do MuseScore (Hindemith, Dubois, Cherubini…) abrem aqui e escrevem nesta partitura. Na primeira vez, toque em <b>Trazer plugins</b> e escolha <b>Meus plugins.json</b> na pasta “Partitura iPad” do Google Drive. Depois disso eles se atualizam sozinhos quando mudam no PC. <b>Ver partitura</b> esconde o plugin sem fechar; <b>Metade</b> mostra os dois juntos.</li></ul><h3>MuseSounds</h3><ul><li>Toque em <b>Enviar ao PC</b> e salve na pasta “Partitura iPad” do Drive. Com a ponte ligada, o PC cria ao lado um arquivo “MuseSounds.mp3”. Abra esse arquivo aqui, em Arquivo → Abrir arquivo: o botão <b>Tocar</b> passa a usar esse som até você mudar a partitura.</li></ul>
    <h3>Com o teclado</h3><ul><li><b>N</b> começa, <b>A–G</b> escreve. O <b>teclado numérico</b> é o keypad do Sibelius; os <b>números de cima</b> põem intervalos (Shift: para baixo). Sem teclado numérico, troque em Arquivo → Números de cima.</li><li><b>Shift + letra</b> soma ao acorde; <b>R</b> repete; <b>↑ ↓</b> mudam a altura e <b>Ctrl + ↑ ↓</b> a oitava.</li><li><b>S</b> ligadura, <b>H</b> crescendo, <b>Shift + H</b> diminuendo, <b>Ctrl + 3</b> tercina, <b>Ctrl + E</b> expressão, <b>Ctrl + L</b> letra, <b>Ctrl + K</b> cifra, <b>Ctrl + T</b> texto, <b>K</b> armadura, <b>Q</b> clave, <b>T</b> fórmula, <b>I</b> instrumentos, <b>W</b> partes, <b>X</b> haste.</li></ul><div class="fim"><button data-x="volta">Voltar</button></div>`, { volta: janelaInicio });
}
function janelaEnsinar() {
  const nomes = { quarter: "Semínima", half: "Mínima", eighth: "Colcheia (sozinha)", "16th": "Semicolcheia (sozinha)", aberta: "Semibreve", pausa4: "Pausa de semínima", pausa8: "Pausa de colcheia", pausa16: "Pausa de semicolcheia", pausaBloco: "Pausa de mínima ou semibreve", sustenido: "Sustenido", bemol: "Bemol", bequadro: "Bequadro", dobrado: "Dobrado sustenido", acento: "Acento", marcato: "Marcato", fermata: "Fermata", p: "Dinâmica: letra p", f: "Dinâmica: letra f", m: "Dinâmica: letra m", s: "Dinâmica: letra s", z: "Dinâmica: letra z", arcoCima: "Arco para cima", arcoBaixo: "Arco para baixo" };
  janela(`<h2>Ensinar minha letra</h2><p>Escolha o sinal, desenhe na pauta do seu jeito e guarde. Três ou quatro exemplos de cada já ajudam.</p><select id="es">${Object.entries(nomes).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select><p id="eq"></p><canvas id="quadro"></canvas>
    <div class="fim"><button data-x="esquecer">Esquecer este sinal</button><button data-x="limpar">Limpar</button><button data-x="volta">Voltar</button><button class="forte" data-x="guardar">Guardar exemplo</button></div>`, {
    volta: janelaInicio, limpar: () => { ts = []; pinta(); }, esquecer: () => { cfg.meus = cfg.meus.filter(x => x.c !== $("#es").value); salvarCfg(); (Rede.ensinar(cfg.meus), Letras.ensinar(cfg.meus), typeof LetraCaneta !== "undefined" && LetraCaneta.aprendeTudo()); fim(); },
    guardar: () => { if (!ts.length) return; guardarExemplo($("#es").value, ts.map(t => t.map(p => ({ x: p.x / 18, y: (p.y - 74) / 18 })))); fim(); }
  });
  const q = $("#quadro"), c = q.getContext("2d"); let ts = [], t = null; q.width = q.clientWidth * 2; q.height = q.clientHeight * 2; c.scale(2, 2);
  const pinta = () => { c.clearRect(0, 0, 3000, 3000); c.lineCap = "round"; c.lineWidth = 1; c.strokeStyle = "#9aa3b2"; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(0, 74 + i * 18); c.lineTo(3000, 74 + i * 18); c.stroke(); } c.lineWidth = 2.5; c.strokeStyle = "#1b3f8f"; for (const x of ts) { c.beginPath(); x.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke(); } };
  const conta = () => $("#eq").textContent = `Exemplos guardados: ${cfg.meus.filter(x => x.c === $("#es").value).length}`, fim = () => { ts = []; pinta(); conta(); };
  $("#es").onchange = fim; fim();
  const pt = e => { const r = q.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  q.onpointerdown = e => { t = [pt(e)]; ts.push(t); q.setPointerCapture(e.pointerId); }; q.onpointermove = e => { if (t) { t.push(pt(e)); pinta(); } }; q.onpointerup = q.onpointercancel = () => t = null;
}

// ---------- abrir, guardar, enviar ----------
function abrir(xml, r) {
  const nova = new Partitura(xml); pararToque();
  P = nova; reg = r || { id: String(Date.now()) }; visiveis = P.partes.map((_, i) => i); sel = []; entrada = false; vi = 0; cursor = { p: 0, s: 1, vi: 0, m: 0, t: 0 }; blocos = []; ativo = null; selB = null; carimbo = null; colando = false; if (clip) clip.onde = null; mudou.u = undefined; area.scrollTop = 0; escritas.clear(); ligaPend = null; fecharOpcoes(); Livre.mudou();
  localStorage.setItem("partitura-ultima", reg.id); montar(); ajustarTela(); Livre.barra(); LetraCaneta.abriu(); CifraCaneta.abriu(); Grupo.abriu(); Revisor.abriu(); Cantor.botao();
}
let relGuardar = 0;
function guardarLogo() { Grupo.mexeu(); Revisor.mexeu(); clearTimeout(guardarLogo.c); guardarLogo.c = setTimeout(Cantor.botao, 250); clearTimeout(relGuardar); relGuardar = setTimeout(guardarJa, 900); }
async function guardarJa() {
  clearTimeout(relGuardar); if (!P || !reg || reg.apagada) return;
  Object.assign(reg, { titulo: P.titulo, quando: Date.now(), xml: P.exportar() });
  try { await Arquivos.guardar({ ...reg }); } catch (e) { console.error(e); avisar("Não consegui guardar no aparelho. Envie ao PC para não perder.", 6000); }
}
async function enviar() {
  entender(false); if (blocos.length) return avisar("Há um compasso laranja para corrigir antes de enviar.", 4000); await guardarJa();
  const nome = (reg.arquivo || P.titulo).replace(/ \(iPad\)$/, "").replace(/[\\/:*?"<>|]/g, "-") + " (iPad).musicxml", xmlDe = P.exportar(), r = await Arquivos.enviar(nome, xmlDe); if (r !== "cancelado") reg.enviada = xmlDe;
  if (r === "baixado") avisar("Arquivo baixado: " + nome); else if (r === "enviado") avisar("Pronto. Se salvou na pasta “Partitura iPad” do Drive, o PC converte sozinho.", 4500);
}
$("#arquivo").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  if (/\.(mp3|m4a|wav)$/i.test(f.name) || f.type.startsWith("audio/")) { if (!P) return avisar("Abra antes a partitura deste áudio.", 4000); reg.audio = { blob: new Blob([await f.arrayBuffer()], { type: f.type || "audio/mpeg" }), de: reg.enviada || P.exportar(), nome: f.name }; await guardarJa(); if (dlg.open) dlg.close(); return avisar(semDesenho(reg.audio.de) === semDesenho(P.exportar()) ? "Áudio guardado. O botão Tocar agora usa MuseSounds." : "Áudio guardado, mas a partitura mudou depois do envio. Envie de novo ao PC.", 5000); }
  try { const xml = await Arquivos.ler(f); await guardarJa(); abrir(xml, { id: String(Date.now()), arquivo: f.name.replace(/\.[^.]+$/, "") }); if (dlg.open) dlg.close(); guardarLogo(); } catch (x) { console.warn(x); avisar(x.message, 5000); }
};
const tamanho = d => { cfg.escala = Math.min(150, Math.max(35, cfg.escala + d)); salvarCfg(); remontar(); };
const ACOES = { inicio: janelaInicio, grupo: () => Grupo.janela(), desfazer: () => desfazer(), refazer: () => refazer(), tocar, cantar: () => Cantor.alterna(), pautas: janelaPautas, inserir: janelaInserir, enviar,
  mouse: () => { cfg.dedo = !cfg.dedo; salvarCfg(); marcar(); avisar(cfg.dedo ? "O dedo e o mouse agora escrevem." : "O dedo volta a rolar a página."); }, keypad: () => { cfg.keypad = !cfg.keypad; salvarCfg(); marcar(); } };
$("#barra").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; b.blur(); fecharOpcoes(); if (b.dataset.f) { ferramenta(b.dataset.f); return; } if (P && !["desfazer", "refazer", "keypad", "mouse"].includes(b.dataset.a)) entender(false); if (b.dataset.voz) { if (P) mudarVoz(+b.dataset.voz); } else if (P || b.dataset.a === "inicio") ACOES[b.dataset.a](); });
let larguraAntes = 0;
addEventListener("resize", () => { clearTimeout(ajustarTela.t); ajustarTela.t = setTimeout(() => { ajustarTela(); if (P && area.clientWidth !== larguraAntes) { larguraAntes = area.clientWidth; montar(); } }, 200); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { guardarJa(); try { confirmarEscrita(true); } catch (e) { console.warn(e); } Memoria.gravar().catch(console.warn); } }); // fechou o app: o que foi escrito agora tambem fica na memoria
dlg.addEventListener("cancel", e => { if (!P) e.preventDefault(); });

/* O motor pode ficar pronto antes de chegarmos aqui (e ai o aviso dele se perde) ou depois: tenta ate dar. */
async function comecar() {
  if (vrv) return; try { vrv = new verovio.toolkit(); } catch { vrv = null; setTimeout(comecar, 60); return; }
  try { const n = await Memoria.recuperar(); if (n) { salvarCfg(); avisar(`Recuperei a memória da sua escrita (${cfg.meus.length} desenhos).`, 4000); } } catch (e) { console.warn(e); }
  (Rede.ensinar(cfg.meus), Letras.ensinar(cfg.meus), typeof LetraCaneta !== "undefined" && LetraCaneta.aprendeTudo()); larguraAntes = area.clientWidth; ajustarTela();
  navigator.storage?.persist?.();
  const u = localStorage.getItem("partitura-ultima"), r = u && await Arquivos.pegar(u).catch(() => null);
  if (r && !P) tentar(() => abrir(r.xml, r)); if (!P) janelaInicio(); Grupo.inicio(); // sem passar por cima do que ja foi aberto enquanto isto carregava
}
/* O registro do service worker e a troca de versao ficam em atualizar.js. */
