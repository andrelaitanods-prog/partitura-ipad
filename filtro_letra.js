/* Filtro de letra: escolhe so as silabas (como Pagina Inicial > Filtros > Letra no Sibelius) para copiar, recortar, apagar ou trocar de verso sem mexer nas notas. */
"use strict";
const FiltroLetra = (() => {
  let itens = [], guardada = null, ref = null; const vNum = l => +(l.getAttribute("number") || 1), chave = (id, v) => id + "|" + v, pl = (n, a, b) => n + " " + (n === 1 ? a : b);
  const caixa = document.createElement("div"); caixa.id = "filtroLetra"; caixa.hidden = true; caixa.setAttribute("role", "toolbar"); caixa.setAttribute("aria-label", "Letra escolhida"); document.body.append(caixa);
  const letras = (n, v) => filhos(n, "lyric").filter(l => !v || vNum(l) === v), versos = () => P ? [...new Set([...P.doc.getElementsByTagName("lyric")].map(vNum))].sort((a, b) => a - b) : [];
  /** Escolhe a letra do trecho escolhido; sem trecho, a da partitura inteira. verso 0 = todos. */
  function filtra(verso = 0, ids) {
    const l = ids || alvosQuaisquer(), base = l.length > 1 ? l : P.todos(pautasVis(), 0, P.total - 1), vi = new Set(), r = [];
    for (const id of base) { const a = P.achar(id); if (!a || a.e.pausa) continue; const n = a.e.els[0], k = n.getAttribute("id"); if (vi.has(k)) continue; vi.add(k); for (const x of letras(n, verso)) r.push({ id: k, v: vNum(x) }); }
    if (!r.length) return avisar(l.length > 1 ? "Não há letra no trecho escolhido." : "Não há letra na partitura."); selB = null; sel = []; itens = r; guardada = null; marcar();
  }
  /** As notas de uma voz que recebem silaba: sem pausas nem continuacao de ligadura de valor. */
  function linha(p, s, k) { const r = []; let t0 = 0; for (let m = 0; m < P.total; m++) { const d = P.ler(p, m); for (const [q, v] of d.vozes) if (v.s === s && (k === undefined || q === k)) for (const e of v.evs) if (!e.pausa && !e.els.every(n => filhos(n, "tie").some(t => t.getAttribute("type") === "stop"))) r.push({ id: e.els[0].getAttribute("id"), n: e.els[0], t: t0 + e.t, m, k: q }); t0 += P.ler(0, m).len; } return r; }
  function copia(corta) {
    if (!itens.length) return; const L = new Map(); for (const i of itens) { const a = P.achar(i.id); if (!a) continue; const q = a.p + "|" + a.s + "|" + a.k; if (!L.has(q)) L.set(q, { p: a.p, s: a.s, k: a.k, l: [] }); L.get(q).l.push(i); }
    const linhas = [...L.values()].sort((a, b) => a.p - b.p || a.s - b.s).map(o => { const ns = linha(o.p, o.s, o.k), pos = new Map(ns.map((x, i) => [x.id, i])), z = o.l.filter(i => pos.has(i.id)).map(i => ({ i: pos.get(i.id), t: ns[pos.get(i.id)].t, x: letras(P.achar(i.id).e.els[0], i.v)[0].cloneNode(true) })).sort((a, b) => a.i - b.i); return z; }).filter(z => z.length);
    if (!linhas.length) return; const t0 = Math.min(...linhas.map(z => z[0].t)), n = itens.length; guardada = linhas.map(z => ({ atraso: z[0].t - t0, sil: z.map(s => ({ di: s.i - z[0].i, dt: s.t - z[0].t, x: s.x })) })); ref = clip; if (corta) apaga(); itens = []; marcar();
    avisar(pl(n, "sílaba", "sílabas") + (corta ? " recortada" : " copiada") + (n === 1 ? "" : "s") + ". Toque na primeira nota e em Colar letra.", 4500);
  }
  function apaga() { if (!itens.length) return; const l = itens; itens = []; mudou(() => P.editar(() => { for (const i of l) P.cada([i.id], (_, a) => { for (const x of letras(a.e.els[0], i.v)) x.remove(); }); })); marcar(); }
  /** Passa as silabas para outro verso; se la ja houver letra, as duas trocam de lugar. */
  function troca(v) { const l = itens; itens = []; mudou(() => P.editar(() => { for (const i of l) if (i.v !== v) P.cada([i.id], (_, a) => { const n = a.e.els[0], de = letras(n, i.v), la = letras(n, v); for (const x of de) x.setAttribute("number", v); for (const x of la) x.setAttribute("number", i.v); }); })); itens = l.map(i => ({ id: i.id, v })); marcar(); }
  const vale = () => !!guardada && clip === ref;
  function cola() {
    let alvos; if (selB) alvos = pautasSel().map(q => ({ p: q.p, s: q.s, m: selB.m0, t: 0 })); else { const a = sel.length ? [...sel].map(i => P.achar(i)).filter(Boolean).sort((x, y) => x.m - y.m || x.t - y.t)[0] : cursor; if (!a) return avisar("Toque primeiro na nota onde a letra começa."), true; alvos = [{ p: a.p, s: a.s, k: sel.length ? a.k : undefined, m: a.m, t: a.t }]; }
    if (guardada.length > 1) { const ps = pautasVis(), i = ps.findIndex(q => q.p === alvos[0].p && q.s === alvos[0].s); alvos = guardada.map((_, k) => ps[i + k] && { ...alvos[0], p: ps[i + k].p, s: ps[i + k].s, k: k ? undefined : alvos[0].k }).filter(Boolean); }
    const novos = []; let falta = guardada.length > 1 ? guardada.slice(alvos.length).reduce((a, g) => a + g.sil.length, 0) : 0;
    mudou(() => P.editar(() => alvos.forEach((a, j) => {
      const g = guardada[guardada.length > 1 ? j : 0]; let ns = linha(a.p, a.s, a.k); if (a.k === undefined && ns.length) { const k = (ns.find(x => x.m >= a.m) || ns[0]).k; ns = ns.filter(x => x.k === k); } let ini = 0; for (let m = 0; m < a.m; m++) ini += P.ler(0, m).len; const z = ns.findIndex(x => x.t >= ini + a.t + g.atraso - 1); if (z < 0) { falta += g.sil.length; return; }
      const em = new Map(ns.slice(z).map(x => [Math.round(x.t - ns[z].t), x])), ritmo = g.sil.every(s => em.has(Math.round(s.dt))); // mesmo ritmo: cai no mesmo lugar; ritmo diferente: nota por nota
      for (const s of g.sil) { const d = ritmo ? em.get(Math.round(s.dt)) : ns[z + s.di]; if (!d) { falta++; continue; } const v = vNum(s.x); P.cada([d.id], (_, q) => { const n = q.e.els[0]; for (const x of letras(n, v)) x.remove(); P.por(n, P.doc.importNode(s.x, true)); }); novos.push({ id: d.id, v }); }
    })));
    if (novos.length) { selB = null; sel = []; itens = novos; } marcar(); avisar(novos.length ? pl(novos.length, "sílaba colada", "sílabas coladas") + (falta ? ". Faltou nota para " + falta + "." : ".") : "Não há notas a partir daqui.", 3500); return true;
  }
  function fecha() { itens = []; guardada = null; marcar(); }
  function pinta() {
    if (itens.length && (sel.length || selB)) itens = []; if (itens.length) itens = itens.filter(i => { const a = P.achar(i.id); return a && letras(a.e.els[0], i.v).length; });
    folha.querySelectorAll("g.verse.sel").forEach(g => g.classList.remove("sel"));
    if (itens.length) { const q = new Set(itens.map(i => chave(i.id, i.v))); for (const g of folha.querySelectorAll("g.verse")) { const n = g.closest("g.note") || g.closest("g.chord")?.querySelector("g.note"), a = n && P.achar(n.id); if (!a) continue; const id = a.e.els[0].getAttribute("id"); if (q.has(chave(id, P.versoNo(id, [...g.parentNode.children].filter(x => x.classList.contains("verse")).indexOf(g))))) g.classList.add("sel"); } }
    const c = !itens.length && vale(); caixa.hidden = !itens.length && !c; if (caixa.hidden) return; caixa.style.top = Math.max(0, area.getBoundingClientRect().top) + 8 + "px";
    caixa.innerHTML = c ? `<span>Letra copiada</span><button data-l="cola" class="forte">Colar letra</button><button data-l="fecha" aria-label="Fechar">✕</button>` : `<span>${pl(itens.length, "sílaba", "sílabas")}</span><button data-l="copia">Copiar</button><button data-l="corta">Recortar</button><button data-l="verso">Verso…</button><button data-l="apaga">Apagar</button><button data-l="fecha" aria-label="Fechar">✕</button>`;
  }
  caixa.addEventListener("click", e => { const l = e.target.closest("button")?.dataset.l; if (l === "copia") copia(); else if (l === "corta") copia(true); else if (l === "apaga") apaga(); else if (l === "cola") cola(); else if (l === "fecha") fecha(); else if (l === "verso") { const g = itens; escolha("Passar para qual verso?", [1, 2, 3, 4, 5, 6].map(v => v + "º verso"), i => { itens = g; troca(i + 1); }); } });
  function menu() { if (!P) return; const v = versos(); if (v.length < 2) return filtra(); const g = [...sel], b = selB; escolha("Filtro de letra", ["Todos os versos", ...v.map(x => x + "º verso")], i => { sel = g; selB = b; filtra(i ? v[i - 1] : 0); }); }
  return { esquece: () => { guardada = null; }, filtra, menu, copia, apaga, cola, troca, fecha, pinta, vale, get ativo() { return itens.length > 0; }, get itens() { return itens; } };
})();
{ // com a letra escolhida, Copiar, Recortar, Colar e Apagar (teclado, faixa e barra) valem para ela
  const m0 = marcar, a0 = apagarSel, c0 = copiar, l0 = colar, e0 = desmarcar;
  marcar = function (...x) { const r = m0(...x); FiltroLetra.pinta(); return r; };
  apagarSel = function (...x) { return FiltroLetra.ativo ? FiltroLetra.apaga() : a0(...x); };
  copiar = function (corta) { return FiltroLetra.ativo ? FiltroLetra.copia(!!corta) : (FiltroLetra.esquece(), c0(corta)); };
  colar = function (...x) { return FiltroLetra.vale() ? FiltroLetra.cola() : l0(...x); };
  desmarcar = function (...x) { if (FiltroLetra.ativo || FiltroLetra.vale()) FiltroLetra.fecha(); return e0(...x); };
  const a1 = ACOES_BARRA.apagar; ACOES_BARRA.apagar = (...x) => FiltroLetra.ativo ? FiltroLetra.apaga() : a1(...x); ACOES_BARRA.colar = () => colar();
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !dlg.open && (FiltroLetra.ativo || FiltroLetra.vale())) { e.stopPropagation(); FiltroLetra.fecha(); } }, true);
  CMD["x:filtroletra"] = () => FiltroLetra.menu();
  window.FAIXA.icones.x_filtroletra ||= '<path d="M3 4H29L19 15V27L13 23V15Z" stroke="#8d8423" stroke-width="1.2" fill="#b9ae35" stroke-linejoin="round"/><text x="16" y="13" font-size="10" font-weight="700" text-anchor="middle" fill="#3d1a5c" font-family="serif">la</text>';
  const b = () => ({ t: "Filtro\nde letra", i: "x_filtroletra", c: "x:filtroletra", g: 1, m: [] }), g = (a, n) => FX.find(x => x.n === a)?.grupos.find(x => x.n === n); g("Texto", "Letras")?.cols.push([b()]); g("Página Inicial", "Selecionar")?.cols.push([b()]); desenharFaixa();
}
