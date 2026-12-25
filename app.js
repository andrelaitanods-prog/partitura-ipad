/* Tela: desenho das linhas, selecao, cursor, caneta, teclado, keypad e janelas. */
"use strict";
const $ = s => document.querySelector(s);
const area = $("#area"), folha = $("#folha"), tela = $("#tinta"), dlg = $("#dlg");
const cfg = Object.assign({ escala: 75, espera: 750, dedo: false, keypad: true, meus: {} }, JSON.parse(localStorage.getItem("partitura-cfg") || "{}"));
const salvarCfg = () => localStorage.setItem("partitura-cfg", JSON.stringify(cfg));

let P = null, reg = null, vrv = null, linhas = [], visiveis = [];
let sel = [], cursor = null, entrada = false, vi = 0, layout = 0;
let armado = { tipo: "quarter", pontos: 0 }, acidArm = null, articArm = new Set(), ligaArm = false, ligarDe = null;

function avisar(t, ms = 2600) { const a = $("#aviso"); a.textContent = t; a.classList.add("ver"); clearTimeout(avisar.t); avisar.t = setTimeout(() => a.classList.remove("ver"), ms); }
const tentar = fn => { try { return fn(); } catch (e) { console.warn(e); avisar(e.message); return null; } };

// ---------- desenho ----------
const pautasVis = () => P.pautas.filter(x => visiveis.includes(x.p));
function montar() {
  const larg = area.clientWidth - 28, S = 18 * cfg.escala / 100, vis = pautasVis();
  folha.replaceChildren();
  const h = document.createElement("h1"); h.textContent = P.titulo; folha.append(h);
  linhas.forEach(l => obs.unobserve(l.div)); linhas = [];
  const cabe = Math.max(8, larg / S - 14); let a = 0, soma = 0;
  const peso = m => Math.max(14, ...visiveis.map(p => Math.max(0, ...[...P.ler(p, m).vozes.values()].map(v => v.evs.length)) * 3.6 + 3));
  const fechar = b => {
    const div = document.createElement("div"); div.className = "linha"; div.style.minHeight = vis.length * S * 9 + "px";
    const l = { a, b, div, geo: null, feita: false }; div._l = l; linhas.push(l); folha.append(div); a = b;
  };
  for (let m = 0; m < P.total; m++) { const w = peso(m); if (soma && soma + w > cabe) { fechar(m); soma = 0; } soma += w; }
  fechar(P.total);
  for (const id of ["cursor", "tocando"]) { const c = document.createElement("div"); c.id = id; c.hidden = true; folha.append(c); }
  linhas.forEach(l => obs.observe(l.div));
  desenhar(linhas[0]); marcar();
}
const obs = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting && !e.target._l.feita) { desenhar(e.target._l); marcar(); } }, { root: area, rootMargin: "500px" });

function desenhar(l) {
  const larg = area.clientWidth - 28;
  vrv.setOptions({ breaks: "auto", pageWidth: Math.max(100, larg * 100 / cfg.escala), pageHeight: 60000, adjustPageHeight: true, minLastJustification: 0, header: "none", footer: "none",
    scale: cfg.escala, pageMarginTop: 60, pageMarginBottom: 60, pageMarginLeft: 10, pageMarginRight: 10, spacingLinear: 0.3, spacingNonLinear: 0.55, spacingStaff: 14, mnumInterval: 1, svgRemoveXlink: true });
  vrv.loadData(P.trecho(l.a, l.b, visiveis));
  l.div.innerHTML = vrv.renderToSVG(1);
  l.div.style.minHeight = ""; l.feita = true; l.geo = null;
  for (const id of P.auto) { const g = l.div.querySelector("#" + id); if (g?.classList.contains("rest")) g.classList.add("vaga"); }
}
/** Redesenha so as linhas que contem os compassos pedidos. */
function atualizar(ms) {
  if (linhas.at(-1).b !== P.total) { const y = area.scrollTop; montar(); linhas.forEach(l => { if (l.div.offsetTop < y + area.clientHeight) desenhar(l); }); area.scrollTop = y; }
  else for (const l of linhas) if (l.feita && ms.some(m => m >= l.a && m < l.b)) desenhar(l);
  marcar(); guardarLogo();
}
function mudou(fn, ms) {
  const antes = P.pilha.length, r = tentar(fn);
  if (P.pilha.length !== antes || P.pilha.at(-1) !== mudou.u) { mudou.u = P.pilha.at(-1); atualizar(ms || tocados(P.pilha.at(-1))); }
  return r;
}
const tocados = tr => !tr ? [] : tr.tudo ? [...Array(P.total).keys()] : [...tr.antes.keys()].map(k => +k.split(",")[1]);

/** Medidas da linha, em pixels relativos ao canto dela. */
function geo(l) {
  if (l.geo) return l.geo;
  if (!l.feita) desenhar(l);
  const o = l.div.getBoundingClientRect(), R = e => { const r = e.getBoundingClientRect(); return { x0: r.left - o.left, x1: r.right - o.left, y0: r.top - o.top, y1: r.bottom - o.top }; };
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
  for (const id of sel) folha.querySelector("#" + CSS.escape(id))?.classList.add("sel");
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
  $("#titulo").textContent = P.titulo;
  document.querySelectorAll("[data-voz]").forEach(b => b.classList.toggle("on", +b.dataset.voz === vi));
  desenharKeypad();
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
  if (top < area.scrollTop) area.scrollTo({ top: top - 20, behavior: "smooth" });
  else if (fim > area.scrollTop + area.clientHeight) area.scrollTo({ top: Math.min(top - 20, fim - area.clientHeight + 40), behavior: "smooth" });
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
    if (edita) { const r = mudou(() => P.duracao(id, novo)); if (r) { sel = [r.ids[0]]; cursor = posDaNota(sel[0]); } }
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
  k.addEventListener("click", e => { const b = e.target.closest("button"); if (!b || !P) return; if (b.dataset.aba) { layout = +b.dataset.aba; marcar(); } else if (b.dataset.g) letra(+b.dataset.g, false); else apertar(b.dataset.t); b.blur(); });
  k.addEventListener("pointerdown", e => { if (!e.target.closest(".pega")) return; const r = k.getBoundingClientRect(); d = { x: e.clientX - r.left, y: e.clientY - r.top }; k.setPointerCapture(e.pointerId); });
  k.addEventListener("pointermove", e => { if (d) Object.assign(k.style, { left: Math.max(0, Math.min(innerWidth - 80, e.clientX - d.x)) + "px", top: Math.max(50, Math.min(innerHeight - 60, e.clientY - d.y)) + "px", right: "auto", bottom: "auto" }); });
  k.addEventListener("pointerup", () => d = null);
}
addEventListener("keydown", e => {
  if (!P || dlg.open || e.target.matches("input,select,textarea")) return;
  const ctrl = e.ctrlKey || e.metaKey, k = e.key, l = k.toLowerCase(), dig = /^(Digit|Numpad)(\d)$/.exec(e.code)?.[2];
  const faz = f => { e.preventDefault(); f(); };
  if (e.altKey && dig >= 1 && dig <= 4) return faz(() => mudarVoz(dig - 1));
  if (ctrl) {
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
  const m = { ArrowUp: () => moverSel(1), ArrowDown: () => moverSel(-1), ArrowLeft: () => andar(-1), ArrowRight: () => andar(1), Escape: sair, Delete: apagarSel, Backspace: apagarSel, " ": tocar,
    n: () => { if (!cursor) return avisar("Toque no compasso onde quer começar."); entrada = !entrada; marcar(); }, r: repetir, s: ligar2, h: () => grampo(e.shiftKey ? "diminuendo" : "crescendo"), k: janelaInserir, t: janelaInserir, q: janelaInserir }[k.length === 1 ? l : k];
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
function desfazer() { const t = P.desfazer(); mudou.u = P.pilha.at(-1); if (t) { if (t.tudo) montar(); else atualizar(tocados(t)); guardarLogo(); } }
function refazer() { const t = P.refazer(); mudou.u = P.pilha.at(-1); if (t) { if (t.tudo) montar(); else atualizar(tocados(t)); guardarLogo(); } }

// ---------- caneta ----------
let tracos = [], atual = null, relogio = 0, pautaTinta = null, vermelhos = [];
const ctx = tela.getContext("2d");
function ajustarTela() {
  const r = area.getBoundingClientRect(), z = devicePixelRatio || 1;
  Object.assign(tela.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
  tela.width = r.width * z; tela.height = r.height * z; pintar();
}
function pintar() {
  const z = devicePixelRatio || 1; ctx.setTransform(z, 0, 0, z, 0, 0); ctx.clearRect(0, 0, tela.width, tela.height);
  const o = folha.getBoundingClientRect(), a = area.getBoundingClientRect(); ctx.translate(o.left - a.left, o.top - a.top);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [ls, cor] of [[vermelhos, "#d33a2c"], [atual ? [...tracos, atual] : tracos, "#1b3f8f"]]) for (const t of ls) {
    ctx.strokeStyle = ctx.fillStyle = cor;
    if (t.length === 1) { ctx.beginPath(); ctx.arc(t[0].x, t[0].y, 1.6, 0, 7); ctx.fill(); }
    for (let i = 1; i < t.length; i++) { ctx.lineWidth = 1.3 + 2.4 * (t[i].f || 0.4); ctx.beginPath(); ctx.moveTo(t[i - 1].x, t[i - 1].y); ctx.lineTo(t[i].x, t[i].y); ctx.stroke(); }
  }
}
const ehCaneta = e => e.pointerType === "pen" || (cfg.dedo && e.isPrimary && e.button === 0);
const ponto = e => { const o = folha.getBoundingClientRect(); return { x: e.clientX - o.left, y: e.clientY - o.top, f: e.pressure || 0.4 }; };
// No Safari, a caneta tambem rola a tela: isto impede (e segura a palma da mao)
for (const n of ["touchstart", "touchmove"]) area.addEventListener(n, e => { if (atual || cfg.dedo || [...e.changedTouches].some(t => t.touchType === "stylus")) if (e.cancelable) e.preventDefault(); }, { passive: false });
let inicioDedo = null;
area.addEventListener("pointerdown", e => {
  if (!P) return;
  if (!ehCaneta(e)) { inicioDedo = atual ? null : { x: e.clientX, y: e.clientY, sh: e.shiftKey }; return; }
  if (e.pointerType !== "touch") e.preventDefault();
  clearTimeout(relogio);
  const p = ponto(e), a = alvo(p.x, p.y);
  if (tracos.length && pautaTinta && a && (a.q.p !== pautaTinta.p || a.q.s !== pautaTinta.s) && distPauta(p) > pautaTinta.S * 4) entender();
  if (!tracos.length && a) pautaTinta = { p: a.q.p, s: a.q.s, S: a.q.S, topo: a.oy + a.q.topo };
  atual = [p]; atual.id = e.pointerId; try { area.setPointerCapture(e.pointerId); } catch { /* evento simulado */ } pintar();
});
const distPauta = p => Math.max(0, pautaTinta.topo - p.y, p.y - pautaTinta.topo - 4 * pautaTinta.S);
area.addEventListener("pointermove", e => {
  if (!atual || e.pointerId !== atual.id) return;
  for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = ponto(x), u = atual.at(-1); if (Math.hypot(p.x - u.x, p.y - u.y) > 0.6) atual.push(p); }
  pintar();
});
const soltar = e => {
  if (atual && e.pointerId === atual.id) { tracos.push(atual); atual = null; clearTimeout(relogio); relogio = setTimeout(entender, cfg.espera); pintar(); return; }
  if (inicioDedo && e.type === "pointerup" && Math.hypot(e.clientX - inicioDedo.x, e.clientY - inicioDedo.y) < 9) tocarFolha(ponto(e), inicioDedo.sh);
  inicioDedo = null;
};
area.addEventListener("pointerup", soltar); area.addEventListener("pointercancel", soltar);
area.addEventListener("scroll", pintar, { passive: true });

function tocarFolha(p, somar) {
  const a = alvo(p.x, p.y); if (!a) return;
  const g = geo(a.l), S = a.q.S; let m = null;
  for (const [id, n] of g.notas) { const d = Math.hypot((n.x - a.x), (n.pausa ? 0.5 : 1) * (n.y - a.y)); if (d < S * 1.5 && (!m || d < m.d)) m = { id, d }; }
  if (m) return selecionar(m.id, somar);
  const { evs } = eventos(a.q.p, a.q.m, a.q.s, vi); let t = 0, id = null;
  for (const e of evs) { const n = g.notas.get(e.els[0].getAttribute("id")); if (n && (n.x0 - S < a.x || e === evs[0])) { t = e.t; id = e.els[0].getAttribute("id"); } }
  cursor = { p: a.q.p, s: a.q.s, vi, m: a.q.m, t }; sel = id && !entrada ? [id] : []; marcar();
}

function entender() {
  clearTimeout(relogio);
  if (!tracos.length || !P) return;
  const lote = tracos, grupos = new Map(); tracos = [];
  for (const t of lote) { // cada traco vai para o compasso onde esta o seu meio
    const b = Tinta.caixa(t), a = alvoNaPauta(b.cx, b.cy); if (!a) continue;
    if (!grupos.has(a.q.m)) grupos.set(a.q.m, { a, ts: [] }); grupos.get(a.q.m).ts.push(t);
  }
  const ruins = [], falta = []; let ultimo = null;
  const prontos = [...grupos.values()].sort((x, y) => x.a.q.m - y.a.q.m).map(({ a, ts }) => {
    const { q, ox, oy } = a, g = geo(a.l), conv = p => ({ x: (p.x - ox) / q.S, y: (p.y - oy - q.topo) / q.S });
    const { d } = eventos(q.p, q.m, q.s, 0), notas = [];
    for (const v of d.vozes.values()) for (const e of v.evs) if (!P.ehVaga(e)) for (const n of e.els) {
      const id = n.getAttribute("id"), z = g.notas.get(id); if (!z || +texto(n, "staff", 1) !== q.s) continue;
      const c = conv({ x: z.x + ox, y: z.y + oy });
      notas.push({ id, ...c, x0: (z.x0) / q.S, x1: (z.x1) / q.S, pausa: z.pausa, tipo: texto(n, "type"), hasteX: z.hasteX === undefined ? undefined : z.hasteX / q.S, hasteY: z.hasteY === undefined ? undefined : (z.hasteY - q.topo) / q.S });
    }
    const mapa = ts.map(t => t.map(conv)), r = Tinta.reconhecer(mapa, { notas }), volta = l => l.map(x => ts[mapa.indexOf(x)]).filter(Boolean);
    falta.push(...volta(r.pendentes)); ruins.push(...volta(r.estranhos));
    return { q, cmds: r.cmds, notas };
  });
  if (prontos.some(x => x.cmds.length)) mudou(() => P.editar(() => { for (const x of prontos) ultimo = aplicar(x) || ultimo; }));
  if (ultimo && P.nota(ultimo)) { entrada = false; selecionar(ultimo); const a = P.achar(ultimo); if (a && !a.e.pausa && !prontos.every(x => x.cmds.every(c => c.tipo === "selecionar"))) bip(P.altura(a.n), a.p, a.m); }
  tracos = falta;
  if (ruins.length) { vermelhos = ruins; clearTimeout(entender.t); entender.t = setTimeout(() => { vermelhos = []; pintar(); }, 1100); avisar("Não entendi esse desenho."); }
  if (falta.length) { clearTimeout(entender.f); entender.f = setTimeout(() => { if (tracos.length && tracos.every(t => falta.includes(t)) && !atual) { tracos = []; pintar(); avisar("Faltou a haste ou a cabeça da nota."); } }, 6000); }
  pintar();
}
function alvoNaPauta(x, y) { // mantem a pauta onde a escrita comecou, mesmo com linhas suplementares
  const a = alvo(x, Math.min(Math.max(y, pautaTinta.topo + pautaTinta.S), pautaTinta.topo + 3 * pautaTinta.S)); return a && a.q.p === pautaTinta.p && a.q.s === pautaTinta.s ? a : alvo(x, y);
}
function aplicar({ q, cmds, notas }) {
  const xs = new Map(notas.map(n => [n.id, n.x])), base = { p: q.p, s: q.s, vi, m: q.m }; let ult = null;
  const erro = e => { if (!(e instanceof Error)) throw e; avisar(e.message); };
  const altura = (c, t) => { const i = P.linhaBaixo(q.p, q.m, q.s, t) + Math.round((4 - c.y) * 2), grau = ((i % 7) + 7) % 7, oit = Math.floor(i / 7); return { grau, oit, alter: c.alter ?? P.alterEmVigor(q.p, q.m, q.s, t, grau, oit) }; };
  const alvoDe = x => x.id || x.nova?.id;
  const livre = (evs, t0, t1) => !evs.some(e => !P.ehVaga(e) && e.t < t1 - 1 && e.t + e.dur > t0 + 1);
  for (const c of cmds) try {
    if (c.tipo === "nota" || c.tipo === "pausa") {
      const { d, evs } = eventos(q.p, q.m, q.s, vi); let ant = null, junto = null;
      for (const e of evs) if (!P.ehVaga(e)) { const id = e.els.map(n => n.getAttribute("id")).find(i => xs.has(i)), x = xs.get(id); if (x === undefined) continue; if (!e.pausa && Math.abs(x - c.x) < 0.85) junto = e; else if (x < c.x) ant = e; }
      if (junto && c.tipo === "nota") {
        const id = junto.els[0].getAttribute("id");
        for (const h of c.cabecas) { const n = P.somar(id, altura(h, junto.t)); xs.set(n, c.x); ult = c.id = n; }
        continue;
      }
      const t = ant ? ant.t + ant.dur : 0, g = evs.find(e => e.tup && t >= e.tup.t0 - 1 && t < e.tup.t1 - 1)?.tup;
      const v = { tipo: c.valor, pontos: c.pontos }, dur = P.real(v) * (g ? g.n / g.a : 1);
      if (t + dur > d.len + 1) throw new Error("Não cabe neste compasso.");
      if (!livre(evs, t, t + dur)) throw new Error("Já há notas nesse lugar. Rabisque por cima para apagar.");
      const r = P.inserir({ ...base, t }, v, c.tipo === "nota" ? c.cabecas.map(h => altura(h, t)) : null);
      for (const id of r.ids) { P.auto.delete(id); P.achar(id).e.els.forEach(n => xs.set(n.getAttribute("id"), c.x)); }
      ult = c.id = r.ids[0]; armado = v;
    } else if (c.tipo === "apagar") { P.apagar(c.ids); ult = null; }
    else if (c.tipo === "selecionar") ult = c.id;
    else if (c.tipo === "acid") { P.acidente([c.id], c.alter); ult = c.id; }
    else if (c.tipo === "valor" || c.tipo === "ponto") {
      const a = P.achar(c.id), v = P.valorDe(c.id); if (!a || !v) continue;
      const n = c.tipo === "valor" ? { tipo: c.valor, pontos: v.pontos } : { tipo: v.tipo, pontos: v.pontos + 1 }, f = a.e.tup ? a.e.tup.n / a.e.tup.a : 1;
      if (a.t + P.real(n) * f > a.dados.len + 1 || !livre(a.v.evs, a.t + a.e.dur, a.t + P.real(n) * f)) throw new Error("Não cabe neste compasso.");
      ult = P.duracao(c.id, n).ids[0];
      const x = xs.get(c.id); P.achar(ult).e.els.forEach(y => xs.set(y.getAttribute("id"), x)); cmds.forEach(y => { if (y.alvo?.id === c.id) y.alvo.id = ult; });
    } else if (c.tipo === "artic") { const id = alvoDe(c.alvo), g = { stopped: "technical", "up-bow": "technical", "down-bow": "technical", fermata: null }; if (id) P.articular([id], c.nome in g ? g[c.nome] : "articulations", c.nome); }
    else if (c.tipo === "ligadura") {
      const a = alvoDe(c.de), b = alvoDe(c.ate); if (!a || !b) continue;
      const x = P.achar(a), y = P.achar(b), viz = x.v.evs[x.v.evs.indexOf(x.e) + 1];
      const e = x.m === y.m && viz && viz.t === y.t && P.igual(x.n, y.n) ? P.ligaduraValor(a) : P.ligaduraExpressao(a, b); if (e) avisar(e);
    }
  } catch (e) { erro(e); }
  return ult;
}

// ---------- som ----------
let som = null, toque = null;
const audio = () => { som ||= new (window.AudioContext || window.webkitAudioContext)(); if (som.state === "suspended") som.resume(); return som; };
function nota(freq, ini, dur, vol = 0.13) {
  const a = audio(), g = a.createGain(), o = a.createOscillator(), o2 = a.createOscillator(), g2 = a.createGain();
  o.type = "triangle"; o2.type = "sine"; o.frequency.value = freq; o2.frequency.value = freq * 2; g2.gain.value = 0.25;
  g.gain.setValueAtTime(0, ini); g.gain.linearRampToValueAtTime(vol, ini + 0.012); g.gain.exponentialRampToValueAtTime(vol * 0.45, ini + Math.max(0.05, dur * 0.6)); g.gain.linearRampToValueAtTime(0.0001, ini + dur + 0.05);
  o.connect(g); o2.connect(g2).connect(g); g.connect(a.destination); for (const x of [o, o2]) { x.start(ini); x.stop(ini + dur + 0.08); }
  return [o, o2];
}
const freq = (h, trans) => 440 * 2 ** ((h.oit * 12 + SEMITONS[h.grau] + h.alter + trans - 57) / 12);
function bip(h, p, m) { if (h && !h.unp) try { nota(freq(h, P.estado(p, Math.min(m, P.total - 1)).cromatico), audio().currentTime, 0.3); } catch (e) { console.warn(e); } }
function tocar() {
  if (toque) return pararToque();
  const a = audio(), bpm = +(P.doc.querySelector("sound[tempo]")?.getAttribute("tempo") || 100), seg = 60 / bpm / P.D;
  toque = { m: cursor?.m || 0, t: a.currentTime + 0.12, osc: [], marcas: [], presas: new Map() };
  $("#btTocar").textContent = "■ Parar";
  const passo = () => {
    if (!toque) return;
    while (toque.m < P.total && toque.t < a.currentTime + 1.2) {
      const m = toque.m; let len = 0;
      for (let p = 0; p < P.partes.length; p++) {
        const d = P.ler(p, m), tr = P.estado(p, m).cromatico; len = Math.max(len, d.len);
        for (const v of d.vozes.values()) for (const e of v.evs) if (!e.pausa) for (const n of e.els) {
          const h = P.altura(n); if (!h || h.unp || filhos(n, "tie").some(x => x.getAttribute("type") === "stop")) continue;
          let dur = e.dur, mm = m, ev = e, vv = v, nn = n; // soma as ligadas
          while (nn && filhos(nn, "tie").some(x => x.getAttribute("type") === "start")) {
            let i = vv.evs.indexOf(ev) + 1; if (i >= vv.evs.length) { if (++mm >= P.total) break; const k = texto(nn, "voice", "1"); vv = P.ler(p, mm).vozes.get(k); i = 0; if (!vv) break; }
            ev = vv.evs[i]; nn = ev?.els.find(x => P.igual(x, n)); if (nn) dur += ev.dur;
          }
          toque.osc.push(...nota(freq(h, tr), toque.t + e.t * seg, Math.max(0.05, dur * seg - 0.03), 0.13 / Math.sqrt(P.partes.length)));
        }
      }
      toque.marcas.push({ m, t0: toque.t, t1: toque.t + len * seg }); toque.t += len * seg; toque.m++;
    }
    const x = toque.marcas.find(q => a.currentTime < q.t1), r = $("#tocando");
    if (!x && toque.m >= P.total) return pararToque();
    if (x && r) {
      const l = linhaDe(x.m), q = geo(l).pautas.filter(z => z.m === x.m);
      if (q.length) { const f = Math.max(0, (a.currentTime - x.t0) / (x.t1 - x.t0)); r.hidden = false; Object.assign(r.style, { left: l.div.offsetLeft + q[0].ini + (q[0].x1 - q[0].ini) * f + "px", top: l.div.offsetTop + q[0].topo - 8 + "px", height: q.at(-1).topo + 4 * q[0].S - q[0].topo + 16 + "px" }); }
      if (toque.vista !== l) { toque.vista = l; if (l.div.offsetTop + l.div.offsetHeight > area.scrollTop + area.clientHeight || l.div.offsetTop < area.scrollTop) area.scrollTo({ top: l.div.offsetTop - 30, behavior: "smooth" }); }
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
  janela(`<h2>Partituras</h2><div class="op"><button class="forte" data-x="nova">Nova partitura</button><button data-x="abrir">Abrir arquivo do MuseScore</button></div>
    <p>No iPad, escolha o arquivo <b>.musicxml</b> na pasta “Partitura iPad” do Google Drive.</p>
    <h3>Neste aparelho</h3><div class="lista">${l.map(r => `<div><button class="nome" data-x="ir|${r.id}">${esc(r.titulo)} <small>${new Date(r.quando).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</small></button><button data-x="apagar|${r.id}" aria-label="Apagar ${esc(r.titulo)}">Apagar</button></div>`).join("") || "<p>Nenhuma ainda.</p>"}</div>
    <h3>Ajustes</h3><label>Tempo de espera antes de entender o desenho <select id="esp">${[[450, "Curto"], [750, "Normal"], [1200, "Longo"], [1800, "Bem longo"]].map(([v, n]) => `<option value="${v}" ${v === cfg.espera ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    <div class="op"><button data-x="ensinar">Ensinar minha letra</button><button data-x="ajuda">Como escrever</button></div>${P ? '<div class="fim"><button data-x="fechar">Voltar</button></div>' : ""}`, {
    nova: janelaNova, abrir: () => $("#arquivo").click(), ensinar: janelaEnsinar, ajuda: janelaAjuda,
    ir: async id => { await guardarJa(); const r = await Arquivos.pegar(id); if (tentar(() => { abrir(r.xml, r); return 1; })) dlg.close(); },
    apagar: async (id, b) => { if (b.dataset.certo) { await Arquivos.apagar(id); if (reg?.id === id) reg.apagada = true; janelaInicio(); } else { b.dataset.certo = 1; b.textContent = "Apagar mesmo?"; } }
  });
  $("#esp").onchange = e => { cfg.espera = +e.target.value; salvarCfg(); };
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
  if (!cursor) return avisar("Toque primeiro no lugar da partitura.");
  const m = cursor.m, e = P.estado(cursor.p, m), id = sel.at(-1), f = fn => (...a) => { fn(...a); dlg.close(); marcar(); };
  janela(`<h2>Inserir</h2><h3>Dinâmica na nota escolhida</h3><div class="op">${["ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "sf", "sfz", "fp"].map(d => `<button class="musica" data-x="din|${d}" ${id ? "" : "disabled"}>${d}</button>`).join("")}<button data-x="din|" ${id ? "" : "disabled"}>Tirar</button></div>
    <div class="op" style="margin-top:8px"><button data-x="cresc" ${id ? "" : "disabled"}>Crescendo (H)</button><button data-x="dim" ${id ? "" : "disabled"}>Diminuendo (Shift+H)</button><button data-x="lig" ${id ? "" : "disabled"}>Ligadura (S)</button></div>
    <h3>Texto</h3><div class="op"><input type="text" id="tx" placeholder="pizz., Allegro, dolce…" style="flex:1;width:auto"><button data-x="tec" ${id ? "" : "disabled"}>Acima</button><button data-x="exp" ${id ? "" : "disabled"}>Abaixo</button></div>
    <h3>Quiáltera com o valor do keypad</h3><div class="op">${[2, 3, 4, 5, 6, 7].map(n => `<button data-x="qui|${n}">${n}</button>`).join("")}</div>
    <h3>A partir do compasso ${m + 1}</h3><div class="cols"><label>Tonalidade<select id="it">${opTons(cursor && P.estado(0, m).cromatico % 12 === 0 ? P.estado(0, m).fifths : e.fifths)}</select></label><label>Compasso<input type="text" id="ic" value="${e.beats}/${e.tipo}"></label>
    <label>Clave desta pauta<select id="iv"><option value="">Não mudar</option>${Object.keys(CLAVES).map(c => `<option>${c}</option>`).join("")}</select></label></div><div class="op"><button data-x="aplicar">Aplicar mudanças</button></div>
    <h3>Compassos</h3><div class="op"><button data-x="mais|1">+1 no fim</button><button data-x="mais|8">+8 no fim</button><button data-x="tirar">Apagar o compasso ${m + 1}</button></div>
    <div class="fim"><button data-x="fechar">Fechar</button></div>`, {
    din: f(d => mudou(() => P.dinamica(id, d))), cresc: f(() => grampo("crescendo")), dim: f(() => grampo("diminuendo")), lig: f(ligar2), qui: f(n => quialtera(+n)),
    tec: f(() => $("#tx").value.trim() && mudou(() => P.textoLivre(id, $("#tx").value.trim(), true))), exp: f(() => $("#tx").value.trim() && mudou(() => P.textoLivre(id, $("#tx").value.trim(), false))),
    mais: f(n => mudou(() => P.acrescentar(+n))), tirar: f(() => { mudou(() => P.tirarCompasso(m)); sel = []; cursor = { ...cursor, m: Math.min(m, P.total - 1), t: 0 }; montar(); }),
    aplicar: f(() => {
      const [b, t] = $("#ic").value.split("/").map(Number), k = +$("#it").value, c = CLAVES[$("#iv").value], ref = P.estado(0, m).cromatico % 12 === 0 ? P.estado(0, m).fifths : e.fifths;
      mudou(() => P.editar(() => {
        if (k !== ref) P.armadura(m, k);
        if ((b !== e.beats || t !== e.tipo) && b > 0 && b < 65 && [1, 2, 4, 8, 16, 32].includes(t)) P.formula(m, b, t);
        if (c) P.mudarClave(cursor.p, m, cursor.s, { sign: c[0], line: c[1], oct: c[2] });
      }));
      if (cursor) cursor.t = 0; montar();
    })
  });
}
function janelaAjuda() {
  janela(`<h2>Como escrever</h2><h3>Com o Pencil</h3><ul><li><b>Notas:</b> desenhe a cabeça e a haste. A cabeça preta pode ser um risquinho inclinado ou um rabisco pequeno.</li><li><b>Colcheias:</b> bandeirola em cada nota, ou uma barra ligando as hastes.</li><li><b>Acidentes:</b> à esquerda da cabeça, antes ou depois dela.</li><li><b>Pausas:</b> no meio da pauta. Escreva da esquerda para a direita.</li><li><b>Ponto:</b> à direita aumenta o valor; acima ou abaixo é staccato.</li><li><b>Arco entre duas notas:</b> ligadura. Se for a mesma nota, vira ligadura de valor.</li><li><b>Apagar:</b> rabisque em zigue-zague por cima da nota.</li><li><b>Toque na nota:</b> seleciona. O dedo rola a página.</li></ul>
    <h3>Com o teclado</h3><ul><li><b>N</b> começa, <b>A–G</b> escreve, <b>1–9</b>, <b>0</b> e <b>.</b> funcionam como o keypad do Sibelius.</li><li><b>Shift + letra</b> soma ao acorde; <b>R</b> repete; <b>↑ ↓</b> mudam a altura e <b>Ctrl + ↑ ↓</b> a oitava.</li><li><b>S</b> ligadura, <b>H</b> crescendo, <b>Shift + H</b> diminuendo, <b>Ctrl + 3</b> tercina, <b>Ctrl + E</b> dinâmicas e o resto.</li></ul><div class="fim"><button data-x="volta">Voltar</button></div>`, { volta: janelaInicio });
}
function janelaEnsinar() {
  const nomes = { bemol: "Bemol", bequadro: "Bequadro", sustenido: "Sustenido", pausa4: "Pausa de semínima", pausa8: "Pausa de colcheia", pausa16: "Pausa de semicolcheia", acento: "Acento", marcato: "Marcato", fermata: "Fermata", arcoCima: "Arco para cima", arcoBaixo: "Arco para baixo" };
  janela(`<h2>Ensinar minha letra</h2><p>Escolha o sinal, desenhe do seu jeito e guarde. Três ou quatro exemplos de cada já ajudam.</p><select id="es">${Object.entries(nomes).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select><p id="eq"></p><canvas id="quadro"></canvas>
    <div class="fim"><button data-x="esquecer">Esquecer este sinal</button><button data-x="limpar">Limpar</button><button data-x="volta">Voltar</button><button class="forte" data-x="guardar">Guardar exemplo</button></div>`, {
    volta: janelaInicio, limpar: () => { ts = []; pinta(); }, esquecer: () => { delete cfg.meus[$("#es").value]; fim(); },
    guardar: () => { if (!ts.length) return; (cfg.meus[$("#es").value] ||= []).push(ts.map(t => t.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })))); fim(); }
  });
  const q = $("#quadro"), c = q.getContext("2d"); let ts = [], t = null; q.width = q.clientWidth * 2; q.height = q.clientHeight * 2; c.scale(2, 2);
  const pinta = () => { c.clearRect(0, 0, 3000, 3000); c.lineWidth = 2.5; c.lineCap = "round"; c.strokeStyle = "#1b3f8f"; for (const x of ts) { c.beginPath(); x.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke(); } };
  const conta = () => $("#eq").textContent = `Exemplos guardados: ${(cfg.meus[$("#es").value] || []).length}`, fim = () => { ts = []; pinta(); conta(); salvarCfg(); Tinta.carregar(cfg.meus); };
  $("#es").onchange = () => { ts = []; pinta(); conta(); }; conta();
  const pt = e => { const r = q.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  q.onpointerdown = e => { t = [pt(e)]; ts.push(t); q.setPointerCapture(e.pointerId); }; q.onpointermove = e => { if (t) { t.push(pt(e)); pinta(); } }; q.onpointerup = q.onpointercancel = () => t = null;
}

// ---------- abrir, guardar, enviar ----------
function abrir(xml, r) {
  const nova = new Partitura(xml); pararToque();
  P = nova; reg = r || { id: String(Date.now()) }; visiveis = P.partes.map((_, i) => i); sel = []; entrada = false; vi = 0; cursor = { p: 0, s: 1, vi: 0, m: 0, t: 0 }; tracos = []; mudou.u = undefined; area.scrollTop = 0;
  localStorage.setItem("partitura-ultima", reg.id); montar(); ajustarTela();
}
let relGuardar = 0;
function guardarLogo() { clearTimeout(relGuardar); relGuardar = setTimeout(guardarJa, 900); }
async function guardarJa() {
  clearTimeout(relGuardar); if (!P || !reg || reg.apagada) return;
  Object.assign(reg, { titulo: P.titulo, quando: Date.now(), xml: P.exportar() });
  try { await Arquivos.guardar({ ...reg }); } catch (e) { console.error(e); avisar("Não consegui guardar no aparelho. Envie ao PC para não perder.", 6000); }
}
async function enviar() {
  entender(); await guardarJa();
  const nome = (reg.arquivo || P.titulo).replace(/ \(iPad\)$/, "").replace(/[\\/:*?"<>|]/g, "-") + " (iPad).musicxml", r = await Arquivos.enviar(nome, P.exportar());
  if (r === "baixado") avisar("Arquivo baixado: " + nome); else if (r === "enviado") avisar("Pronto. Se salvou na pasta “Partitura iPad” do Drive, o PC converte sozinho.", 4500);
}
$("#arquivo").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try { const xml = await Arquivos.ler(f); await guardarJa(); abrir(xml, { id: String(Date.now()), arquivo: f.name.replace(/\.[^.]+$/, "") }); if (dlg.open) dlg.close(); guardarLogo(); } catch (x) { console.warn(x); avisar(x.message, 5000); }
};
const zoom = d => { cfg.escala = Math.min(150, Math.max(35, cfg.escala + d)); salvarCfg(); montar(); };
const ACOES = { inicio: janelaInicio, desfazer: () => desfazer(), refazer: () => refazer(), tocar, menos: () => zoom(-10), mais: () => zoom(10), pautas: janelaPautas, inserir: janelaInserir, enviar,
  mouse: () => { cfg.dedo = !cfg.dedo; salvarCfg(); marcar(); avisar(cfg.dedo ? "O dedo e o mouse agora escrevem." : "O dedo volta a rolar a página."); }, keypad: () => { cfg.keypad = !cfg.keypad; salvarCfg(); marcar(); } };
$("#barra").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; b.blur(); if (b.dataset.voz) { if (P) mudarVoz(+b.dataset.voz); } else if (P || b.dataset.a === "inicio") ACOES[b.dataset.a](); });
let larguraAntes = 0;
addEventListener("resize", () => { clearTimeout(ajustarTela.t); ajustarTela.t = setTimeout(() => { ajustarTela(); if (P && area.clientWidth !== larguraAntes) { larguraAntes = area.clientWidth; montar(); } }, 200); });
document.addEventListener("visibilitychange", () => { if (document.hidden) guardarJa(); });
dlg.addEventListener("cancel", e => { if (!P) e.preventDefault(); });

verovio.module.onRuntimeInitialized = async () => {
  vrv = new verovio.toolkit(); Tinta.carregar(cfg.meus); larguraAntes = area.clientWidth; ajustarTela();
  navigator.storage?.persist?.();
  const u = localStorage.getItem("partitura-ultima"), r = u && await Arquivos.pegar(u).catch(() => null);
  if (r) tentar(() => abrir(r.xml, r)); if (!P) janelaInicio();
};
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
