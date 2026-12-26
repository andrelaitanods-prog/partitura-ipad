/* Reducao e distribuicao: varias vozes viram piano; piano (ou qualquer partitura) vira cordas ou coro.
   As notas sao copias das originais (ligaduras, quialteras, articulacoes) e a partitura de partida nunca e mexida. */
"use strict";
const Arranjo = (() => {
  const semi = a => a.oit * 12 + 12 + SEMITONS[a.grau] + (a.alter || 0), media = l => l.reduce((a, b) => a + b, 0) / (l.length || 1), OITAVA = (a, k) => ({ ...a, oit: a.oit + k });
  /* lugar: extensao em som real e centro, para decidir quem toca o que */
  const ALVOS = {
    piano: { nome: "Piano", partes: ["Piano"], curto: "piano" },
    quarteto: { nome: "Quarteto de cordas", partes: ["Violino I", "Violino II", "Viola", "Violoncelo"], curto: "quarteto", lug: [[55, 100, 76], [55, 93, 67], [48, 84, 60], [36, 76, 48]], dupla: true },
    cordas: { nome: "Orquestra de cordas", partes: ["Violino I", "Violino II", "Viola", "Violoncelo", "Contrabaixo"], curto: "cordas", lug: [[55, 100, 76], [55, 93, 67], [48, 84, 60], [36, 76, 48]], dupla: true, dobra: [28, 60] },
    coro: { nome: "Coro (SATB)", partes: ["Soprano", "Contralto", "Tenor", "Baixo"], curto: "coro", lug: [[60, 81, 71], [55, 74, 65], [48, 69, 58], [40, 62, 50]], canta: true }
  };

  // ---------- leitura ----------
  /** Vozes de um compasso: cada evento com as alturas em som real, do agudo ao grave. */
  function vozes(Q, fontes, m) {
    const r = []; for (const p of fontes) { const cr = Q.estado(p, m).cromatico || 0; for (const [k, v] of Q.ler(p, m).vozes) { const evs = v.evs.map(e => ({ t: e.t, dur: e.dur, tup: e.tup || null, e, ns: e.pausa ? [] : e.els.map(n => { const a = Q.altura(n); return a && !a.unp ? { n, a: cr ? Cifra.desce(a, -cr) : a } : null; }).filter(Boolean).map(x => ({ ...x, s: semi(x.a) })).sort((x, y) => y.s - x.s) })); if (evs.some(e => e.ns.length)) r.push({ k: p + "|" + v.s + "|" + k, p, evs }); } } return r;
  }
  const notasDe = f => f.evs.flatMap(e => e.ns), resumo = f => { const s = notasDe(f).map(n => n.s); f.lo = Math.min(...s); f.hi = Math.max(...s); f.med = media(s); return f; };
  /** Uma voz com acordes vira fios de uma nota so. A mais grave conta de baixo para cima, para o baixo nao pular de fio. */
  function fios(vs) {
    const r = [], baixa = vs.reduce((a, b) => !a || media(notasDe(b).map(n => n.s)) < media(notasDe(a).map(n => n.s)) ? b : a, null);
    for (const v of vs) { const n = Math.max(...v.evs.map(e => e.ns.length)), deBaixo = v === baixa && vs.length > 1; for (let i = 0; i < n; i++) r.push(resumo({ k: v.k, evs: v.evs.map(e => { const x = deBaixo ? e.ns.at(-1 - i) : e.ns[i]; return { ...e, ns: x ? [x] : [] }; }) })); }
    return r.sort((a, b) => b.med - a.med);
  }
  const ritmo = f => f.evs.map(e => Math.round(e.t) + ":" + Math.round(e.dur) + (e.ns.length ? "n" : "p")).join(" ");

  // ---------- escrita ----------
  function escritor(N, Q) {
    const f = N.D / Q.D, conta = { oitava: 0, fora: 0, aberto: 0 };
    /** Grava uma voz inteira: evs em tempo da origem, notas em som real. */
    function voz(p, s, i, m, evs, { canta = false, dados, len, cr = 0 }) {
      const k = String((s - 1) * 4 + i + 1), v = { evs: [], tups: [], s, k }, tups = new Map();
      for (const e of evs) {
        const tup = e.tup ? tups.get(e.tup) || (tups.set(e.tup, { ...e.tup, t0: e.tup.t0 * f, t1: e.tup.t1 * f }), v.tups.push(tups.get(e.tup)), tups.get(e.tup)) : null, dur = e.dur * f, base = e.e?.els[0], tipo = base && texto(base, "type"), valor = tipo ? { tipo, pontos: filhos(base, "dot").length } : N.simples(dur * (tup ? tup.a / tup.n : 1)); let els;
        if (!e.ns.length) els = [N.criar({ dur, valor: dur >= len - 1 && !tup ? null : valor, voz: k, s, tup })];
        else els = [...new Map(e.ns.map(n => [n.s, n])).values()].sort((a, b) => a.s - b.s).map((n, j) => {
          const el = N.criar({ altura: cr ? Cifra.desce(n.a, cr) : n.a, dur, valor, voz: k, s, tup, acorde: j > 0 }), nt = [];
          if (n.n) { for (const t of filhos(n.n, "tie")) N.por(el, N.doc.importNode(t, true)); for (const g of filhos(n.n, "notations")) for (const x of g.children) if (x.localName === "tied") nt.push(x); }
          if (!j && base) for (const g of filhos(base, "notations")) for (const x of g.children) if (["slur", "articulations", "fermata", "ornaments"].includes(x.localName)) nt.push(x);
          if (nt.length) { const g = N.notacoes(el); for (const x of nt) g.append(N.doc.importNode(x, true)); }
          if (!j && canta && base) for (const l of filhos(base, "lyric")) N.por(el, N.doc.importNode(l, true)); return el; });
        v.evs.push({ t: e.t * f, dur, els, pausa: !e.ns.length, graces: [], tup });
      }
      dados.vozes.set(k, v); return v;
    }
    return { voz, f, conta };
  }
  /** Traz para dentro da extensao: primeiro o compasso inteiro uma oitava, depois nota por nota. */
  function encaixa(evs, [lo, hi], conta) {
    const s = evs.flatMap(e => e.ns.map(n => n.s)); if (!s.length || s.every(x => x >= lo && x <= hi)) return evs; const fora = k => s.filter(x => x + 12 * k < lo || x + 12 * k > hi).length, k = [0, 1, -1, 2, -2].reduce((a, b) => fora(b) < fora(a) ? b : a);
    return evs.map(e => ({ ...e, ns: e.ns.map(n => { let q = k; while (n.s + 12 * q < lo) q++; while (n.s + 12 * q > hi && n.s + 12 * (q - 1) >= lo) q--; if (q) conta.oitava++; return q ? { ...n, a: OITAVA(n.a, q), s: n.s + 12 * q } : n; }) }));
  }

  // ---------- para piano ----------
  function maos(Q, fontes) { // que mao toca cada voz, pela altura media da musica toda
    const g = new Map(); let cheia = false; for (let m = 0; m < Q.total; m++) for (const v of vozes(Q, fontes, m)) { if (!g.has(v.k)) g.set(v.k, []); for (const e of v.evs) { if (e.ns.length > 1) cheia = true; for (const n of e.ns) g.get(v.k).push(n.s); } }
    const l = [...g].map(([k, s]) => ({ k, med: media(s) })).sort((a, b) => b.med - a.med), r = new Map(); if (l.length === 4 && !cheia && l[3].med < 57) l.forEach((x, i) => r.set(x.k, i < 2 ? 1 : 2)); else l.forEach(x => r.set(x.k, x.med >= 59.5 ? 1 : 2));
    if (l.length > 1 && l.every(x => r.get(x.k) === 1) && l.at(-1).med < 62) r.set(l.at(-1).k, 2); if (l.length > 1 && l.every(x => r.get(x.k) === 2)) r.set(l[0].k, 1); return { mao: r, ordem: l.map(x => x.k) };
  }
  const soando = (f, t) => f.evs.find(e => e.t <= t + 1 && e.t + e.dur > t + 1)?.ns || [];
  function compassoPiano(N, Q, w, vs, mapa, p, m) {
    const mao = new Map(vs.map(v => [v, mapa.mao.get(v.k)])), esq = vs.filter(v => mao.get(v) === 2).map(resumo).sort((a, b) => b.med - a.med), dir = vs.filter(v => mao.get(v) === 1).map(resumo);
    if (esq.length > 1) { // tenor longe demais do baixo: passa para a mao direita, se la couber
      const c = esq[0], b = esq.at(-1), longe = c.evs.some(e => e.ns.length && soando(b, e.t).length && e.ns[0].s - soando(b, e.t).at(-1).s > 16), cabe = c.evs.every(e => !e.ns.length || dir.every(d => { const x = soando(d, e.t); return !x.length || x[0].s - e.ns.at(-1).s <= 14; })); if (longe && cabe) mao.set(c, 1); else if (longe) w.conta.aberto++; }
    const dados = N.ler(p, m), len = dados.len, feitas = []; dados.vozes.clear();
    for (const s of [1, 2]) {
      const gr = new Map(); for (const v of vs) if (mao.get(v) === s) { const k = ritmo(v); if (gr.has(k)) { const g = gr.get(k); g.evs = g.evs.map((e, i) => ({ ...e, ns: [...e.ns, ...v.evs[i].ns] })); } else gr.set(k, { evs: v.evs.map(e => ({ ...e })) }); }
      const l = [...gr.values()].map(resumo).sort((a, b) => b.med - a.med), out = l.length > 1 ? [l[0], l.at(-1)] : l;
      for (const g of l.slice(1, -1)) for (const e of g.evs) { if (!e.ns.length) continue; const c = out.map(o => o.evs.find(x => x.ns.length && Math.abs(x.t - e.t) < 2)).filter(Boolean).sort((a, b) => Math.abs(a.dur - e.dur) - Math.abs(b.dur - e.dur))[0]; if (c) c.ns = [...c.ns, ...e.ns.map(n => ({ ...n, n: null }))]; else w.conta.fora += e.ns.filter(n => !out.some(o => soando(o, e.t).some(x => x.s === n.s))).length; }
      for (const g of out) for (const e of g.evs) { // o que uma mao nao alcanca: sai primeiro a nota do meio que ja esta dobrada
        let ns = [...new Map(e.ns.map(n => [n.s, n])).values()].sort((a, b) => b.s - a.s); const lim = out.length > 1 ? 4 : 5; while (ns.length > lim) { const i = ns.findIndex((n, i) => i && i < ns.length - 1 && ns.some((x, j) => j !== i && x.s % 12 === n.s % 12)), t = i > 0 ? i : ns.length >> 1; ns.splice(t, 1); if (i < 0) w.conta.fora++; } e.ns = ns; }
      out.forEach((g, i) => feitas.push(w.voz(p, s, i, m, g.evs, { dados, len }))); if (!out.length) feitas.push(w.voz(p, s, 0, m, [{ t: 0, dur: len / w.f, ns: [] }], { dados, len }));
    }
    return { dados, feitas };
  }

  // ---------- para cordas e coro ----------
  function assentar(l, alvo) { // escolhe o lugar de cada fio, sem cruzar, com a melodia em cima e o baixo embaixo
    const n = alvo.lug.length; let m = null; const vai = (i, de, r, c) => { if (m && c >= m.c) return; if (i === l.length) { m = { c, r }; return; } for (let j = de; j <= n - (l.length - i); j++) { const f = l[i], g = alvo.lug[j], fora = Math.max(0, g[0] - f.lo) + Math.max(0, f.hi - g[1]); vai(i + 1, j + 1, [...r, j], c + fora * 1.5 + Math.abs(f.med - g[2]) * .12 + (i === 0 && j && f.med >= 57 ? 5 : 0) + (i === l.length - 1 && l.length > 1 && j < n - 1 && f.med <= 60 ? 5 : 0)); } }; vai(0, 0, [], 0); return m.r;
  }
  /** Baixo de Alberti e arpejos: o violoncelo segura o baixo de cada tempo e a viola fica com a figura. */
  function figura(f, Q, m) {
    const ev = f.evs.filter(e => e.ns.length); if (ev.length < 4 || f.evs.length !== ev.length || f.evs.some(e => e.tup && e.tup.a !== 3)) return null; let salta = 0; for (let i = 1; i < ev.length; i++) if (Math.abs(ev[i].ns[0].s - ev[i - 1].ns[0].s) > 2) salta++; if (salta / (ev.length - 1) < .6) return null;
    const e = Q.estado(0, m), comp = e.tipo === 8 && e.beats % 3 === 0 && e.beats > 3, pulso = (comp ? 1.5 : 4 / e.tipo) * Q.D, len = ev.at(-1).t + ev.at(-1).dur; if (ev.some(x => x.dur >= pulso - 1)) return null; const r = [], grupo = t => (g => ev.filter(x => x.t >= t - 1 && x.t < t + g - 1)), firme = g => { for (let t = 0; t < len - 1; t += g) { const x = grupo(t)(g); if (!x.length || x.some(y => y.ns[0].s < x[0].ns[0].s)) return false; } return true; };
    const passo = [len, ...(e.beats % 2 ? [] : [len / 2]), pulso].find(g => Q.simples(g) && firme(g)) || pulso; // o maior trecho em que a primeira nota e o baixo
    for (let t = 0; t < len - 1; t += passo) { const g = grupo(t)(passo); if (!g.length) return null; const b = g.map(x => x.ns[0]).reduce((a, x) => x.s < a.s ? x : a), u = r.at(-1), dur = Math.min(passo, len - t); if (u && u.ns[0].s === b.s && Q.simples(u.dur + dur) && (!(u.t % (u.dur + dur)) || u.t === 0)) u.dur += dur; else r.push({ t, dur, tup: null, ns: [{ a: b.a, s: b.s, n: null }] }); } return resumo({ k: "baixo", evs: r });
  }
  function dividir(vs, alvo, w, Q, m, fixo) {
    const n = alvo.lug.length, lug = Array(n).fill(null); let l = fios(vs);
    if (fixo) { for (const f of l) lug[fixo.get(f.k)] = f; return lug; }
    if (!alvo.canta && l.length > 1 && l.length < n) { const b = l.at(-1), x = b.med < 67 && !l.some(o => o !== b && o.k === b.k) && figura(b, Q, m); if (x) { lug[n - 1] = x; lug[n - 2] = b; const c = l.slice(0, -1); lug[0] = c[0]; if (c[1]) lug[1] = c[1]; if (c.length <= n - 2) return lug; lug.fill(null); } }
    const igual = (o, f) => o.evs.length === f.evs.length && f.evs.every((e, q) => Math.abs(e.t - o.evs[q].t) < 2 && Math.abs(e.dur - o.evs[q].dur) < 2 && (!e.ns.length || o.evs[q].ns.length && (o.evs[q].ns[0].s - e.ns[0].s) % 12 === 0));
    for (let i = l.length - 2; i > 0 && l.length > n; i--) if (l.some((o, j) => j !== i && igual(o, l[i]))) l.splice(i, 1); // dobramento de oitava sai primeiro, um por vez
    while (l.length > n) { // sobra gente no meio: vira nota dupla quando da, ou fica de fora
      const meio = l.map((f, i) => i).slice(1, -1); let junta = null; if (alvo.dupla) for (const i of meio) { const a = l[i], b = l[i + 1]; if (i + 1 < l.length - 1 && !a.dupla && !b.dupla && ritmo(a) === ritmo(b) && a.evs.every((e, q) => !e.ns.length || !b.evs[q].ns.length || Math.abs(e.ns[0].s - b.evs[q].ns[0].s) <= 9)) { junta = i; break; } }
      if (junta !== null) { const a = l[junta], b = l[junta + 1]; l.splice(junta, 2, { ...resumo({ k: a.k, evs: a.evs.map((e, q) => ({ ...e, ns: [...e.ns, ...b.evs[q].ns] })) }), dupla: true }); }
      else { const i = meio.reduce((a, b) => notasDe(l[b]).length < notasDe(l[a]).length ? b : a); w.conta.fora += notasDe(l[i]).length; l.splice(i, 1); }
    }
    if (l.length) assentar(l, alvo).forEach((j, i) => lug[j] = l[i]); return lug;
  }
  /** Todas as vozes de uma nota so e em numero que cabe: cada uma fica com o mesmo instrumento do comeco ao fim. */
  function fixar(Q, fontes, alvo) { const g = new Map(); for (let m = 0; m < Q.total; m++) for (const v of vozes(Q, fontes, m)) { if (!g.has(v.k)) g.set(v.k, { k: v.k, evs: [] }); for (const e of v.evs) if (e.ns.length > 1) return null; g.get(v.k).evs.push(...v.evs); } if (!g.size || g.size > alvo.lug.length || g.size < 3) return null; const l = [...g.values()].map(resumo).sort((a, b) => b.med - a.med), r = assentar(l, alvo); return new Map(l.map((f, i) => [f.k, r[i]])); }

  // ---------- a partitura inteira ----------
  function fazer(Q, fontes, qual, embaixo) {
    const alvo = ALVOS[qual], insts = pega(alvo.partes); let base = Q, i0 = Q.partes.length;
    if (!embaixo) { const d = new DOMParser().parseFromString(Q.exportar(), "application/xml"), fica = Math.max(0, Q.partes.findIndex((_, p) => !(Q.estado(p, 0).cromatico % 12))), ps = [...d.documentElement.children].filter(c => c.localName === "part"), id = ps[fica].getAttribute("id"); ps.forEach((x, i) => i !== fica && x.remove()); for (const x of [...d.querySelector("part-list").children]) if (x.localName === "part-group" || x.getAttribute("id") !== id) x.remove(); base = new Partitura(new XMLSerializer().serializeToString(d)); i0 = 1; }
    let xml; for (const x of insts) { xml = Partitura.comParte(base, x); base = new Partitura(xml); } const N = base, w = escritor(N, Q), mapa = qual === "piano" ? maos(Q, fontes) : null, fixo = alvo.lug && fixar(Q, fontes, alvo); let ult = 0; for (let m = 0; m < Q.total; m++) if (vozes(Q, fontes, m).length) ult = m;
    const interessa = d => d.localName === "direction" && (d.getElementsByTagName("dynamics").length || d.getElementsByTagName("wedge").length), tempo = d => d.localName === "harmony" || d.localName === "direction" && (Q.ehAndamento(d) || d.getElementsByTagName("rehearsal").length || d.getElementsByTagName("segno").length || d.getElementsByTagName("coda").length);
    N.editar(() => {
      for (let m = 0; m < Q.total; m++) {
        const vs = vozes(Q, fontes, m), sai = []; if (qual === "piano") { sai.push({ p: i0, ...(vs.length ? compassoPiano(N, Q, w, vs, mapa, i0, m) : vazio(i0, m, 2)) }); }
        else { const lug = dividir(vs, alvo, w, Q, m, fixo); if (alvo.dobra) lug.push(lug.at(-1)); lug.forEach((g, i) => { const p = i0 + i, dobra = i >= alvo.lug.length; if (!g || !notasDe(g).length) return sai.push({ p, ...vazio(p, m, 1) }); const dados = N.ler(p, m), cr = N.estado(p, m).cromatico || 0; dados.vozes.clear(); const evs = encaixa(dobra ? g.evs.map(e => ({ ...e, ns: e.ns.slice(-1).map(x => ({ ...x, a: OITAVA(x.a, -1), s: x.s - 12 })) })) : g.evs, dobra ? alvo.dobra : alvo.lug[i], dobra ? { oitava: 0 } : w.conta); sai.push({ p, toca: true, dados, feitas: [w.voz(p, 1, 0, m, evs, { dados, len: dados.len, cr, canta: alvo.canta })] }); }); }
        function vazio(p, m, n) { const dados = N.ler(p, m), feitas = []; if (m > ult) return { dados, feitas }; dados.vozes.clear(); for (let s = 1; s <= n; s++) feitas.push(w.voz(p, s, 0, m, [{ t: 0, dur: dados.len / w.f, ns: [] }], { dados, len: dados.len })); return { dados, feitas }; }
        const outros0 = Q.ler(0, m).outros, dono = fontes.find(p => Q.ler(p, m).outros.some(o => interessa(o.el)));
        for (const { p, dados, feitas, toca } of sai) {
          N.tocar(p, m); const poe = (o, s) => { const c = N.doc.importNode(o.el, true); c.querySelectorAll?.("[id]").forEach(x => x.removeAttribute("id")); filhos(c, "staff").forEach(x => x.remove()); if (c.localName === "direction" && s) { const st = N.el("staff", 1), so = filho(c, "sound"); if (so) so.before(st); else c.append(st); } dados.outros.push({ el: c, t: o.t * w.f }); };
          for (const o of outros0) if (o.el.localName === "barline" && !dados.outros.some(x => x.el.localName === "barline" && (x.el.getAttribute("location") === "left") === (o.el.getAttribute("location") === "left"))) poe(o);
          if (dono !== undefined) for (const o of Q.ler(dono, m).outros) if (interessa(o.el) && !tempo(o.el) && (toca || qual === "piano" || o.el.getElementsByTagName("wedge").length)) { const c = o.el.cloneNode(true); if (alvo.canta) c.setAttribute("placement", "above"); poe({ el: c, t: o.t }, qual === "piano"); }
          if (!embaixo && p === i0) for (const f of new Set([0, ...fontes])) for (const o of f === 0 || fontes.includes(f) ? Q.ler(f, m).outros : []) if (tempo(o.el) && !dados.outros.some(x => x.de === o.el.textContent + o.t)) { poe(o, qual === "piano"); dados.outros.at(-1).de = o.el.textContent + o.t; }
          for (const v of feitas) N.acabar(p, m, dados, v); if (!feitas.length) N.gravar(p, m, dados);
        }
      }
      for (let p = i0; p < N.partes.length; p++) { N.conferirLigaduras(p, 0, N.total - 1); N.tirarOrfas(p); }
    });
    if (!embaixo) { const r = N.doc.documentElement, t = `${Q.titulo} (${alvo.curto})`; let wk = filho(r, "work"); if (!wk) r.prepend(wk = N.el("work")); let wt = filho(wk, "work-title"); if (!wt) wk.append(wt = N.el("work-title")); wt.textContent = t; const mt = filho(r, "movement-title"); if (mt) mt.textContent = t; xml = Partitura.semParte(N, 0); } else xml = N.exportar();
    return { xml, conta: w.conta, alvo, i0 };
  }

  // ---------- tela ----------
  const op = cfg.arranjo = { embaixo: false, ...(cfg.arranjo || {}) };
  const tecla = p => P.pautas.filter(q => q.p === p).length > 1, padrao = qual => { const t = P.partes.map((_, p) => p), s = t.filter(p => qual === "piano" ? !tecla(p) : tecla(p)); return s.length && t.some(p => !s.includes(p)) ? s : t; };
  async function passar(qual, fontes = padrao(qual), embaixo = op.embaixo) {
    if (!P) return; if (blocos.length) entender(false); if (blocos.length) return avisar("Há um compasso laranja para corrigir antes.", 4000); if (!fontes.length) return avisar("Escolha pelo menos uma pauta."); if (P.partes.every((_, p) => !fontes.includes(p) || !P.comp[p].some(c => c.querySelector("pitch")))) return avisar("Ainda não há notas para passar.");
    avisar("Escrevendo…", 8000); await new Promise(r => setTimeout(r, 30)); const r = tentar(() => fazer(P, fontes, qual, embaixo)); if (!r) return; await guardarJa(); abrir(r.xml, embaixo ? reg : { id: String(Date.now()) }); guardarLogo();
    const c = r.conta, n = [c.oitava && `${c.oitava} ${c.oitava > 1 ? "notas mudaram" : "nota mudou"} de oitava`, c.fora && `${c.fora} ${c.fora > 1 ? "notas ficaram" : "nota ficou"} de fora`, c.aberto && `${c.aberto} ${c.aberto > 1 ? "compassos com" : "compasso com"} abertura maior que uma décima`].filter(Boolean);
    avisar(`${r.alvo.nome} ${embaixo ? "embaixo da partitura" : "em uma partitura nova"}.${n.length ? " Confira: " + n.join("; ") + "." : ""}`, n.length ? 8000 : 4000); return r.conta;
  }
  function tela() {
    if (!P) return; const muitas = P.partes.length > 1, ini = P.partes.map((_, p) => p);
    janela(`<h2>Reduzir ou distribuir</h2>${muitas ? `<p>Pautas de partida</p><div class="lista">${ini.map(p => `<label class="marca"><input type="checkbox" data-fonte="${p}" checked> ${esc(nomeParte(p).replace(/\n/g, " "))}</label>`).join("")}</div>` : ""}<label class="marca baixo"><input type="checkbox" id="arbaixo" ${op.embaixo ? "checked" : ""}> Escrever embaixo, na mesma partitura</label><p>Passar para</p><div class="alvos">${Object.entries(ALVOS).map(([k, a]) => `<button data-x="vai|${k}">${a.nome}</button>`).join("")}</div><div class="fim"><button data-x="fechar">Cancelar</button></div>`,
      { vai: k => { op.embaixo = $("#arbaixo").checked; salvarCfg(); const f = muitas ? [...dlg.querySelectorAll("[data-fonte]")].filter(x => x.checked).map(x => +x.dataset.fonte) : ini; if (!f.length) return avisar("Escolha pelo menos uma pauta."); dlg.close(); passar(k, f); } });
  }
  return { fazer, passar, tela, ALVOS };
})();
CMD["x:reduzir"] = () => { Arranjo.passar("piano"); }; CMD["x:distribuir"] = () => Arranjo.tela();
{ const icone = (n, c) => (window.FAIXA.icones[n] ||= c), pauta = (y, s) => [0, 1, 2].map(i => `<path d="M4 ${y + i * 2.6}H28" stroke="#8a93a3" stroke-width=".9"/>`).join("") + `<ellipse cx="${s}" cy="${y + 2.6}" rx="2.6" ry="2" fill="#5b2a86"/>`;
  icone("x_revisor", '<circle cx="13" cy="13" r="8.5" fill="#fff" stroke="#5b2a86" stroke-width="2"/><path d="M19.5 19.5 27 27" stroke="#5b2a86" stroke-width="3" stroke-linecap="round"/><path d="M9 13l3 3 5-6" fill="none" stroke="#cf2222" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>');
  icone("x_reduzir", pauta(3, 9) + pauta(12, 15) + pauta(21, 21)); icone("x_distribuir", pauta(5, 12) + '<path d="M16 14v13m-5-4.500 5 4.500 5-4.500" fill="none" stroke="#5b2a86" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
  const B = (t, i, c) => [{ t, i, c, g: 1, m: [] }], rev = FX.find(a => a.n === "Revisão"), ini = FX.find(a => a.n === "Aplicações") || FX.at(-1), g1 = { n: "Escrita", cols: [B("Revisor", "x_revisor", "x:revisor"), B("Extensões", "x_revisor", "x:extensoes")], gal: [], x: [] }, g2 = { n: "Arranjo", cols: [B("Reduzir\npara piano", "x_reduzir", "x:reduzir"), B("Distribuir", "x_distribuir", "x:distribuir")], gal: [], x: [] };
  if (rev) rev.grupos.unshift(g1); else ini.grupos.unshift(g1); ini.grupos.unshift(g2); if (rev) rev.grupos.splice(1, 0, g2); desenharFaixa(); }
