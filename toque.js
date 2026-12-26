/* Tocar com o dedo em qualquer coisa da partitura: escolhe e mostra o que da para mudar nela. */
"use strict";
const GLIFO_ACID = [["𝄫", -2], ["♭", -1], ["♮", 0], ["♯", 1], ["𝄪", 2]];
/** O sinal debaixo do dedo. folga: em pixels da tela, menor dentro da pauta para nao atrapalhar quem quer o compasso. */
function sinalEm(p, folga = 12) {
  const o = folha.getBoundingClientRect(), v = area.getBoundingClientRect(), l = alvosBorracha().filter(a => a.t !== "nota" && a.t !== "haste");
  for (const n of linhas) if (n.feita) {
    const k = n.div.getBoundingClientRect(); if (k.bottom < v.top || k.top > v.bottom) continue;
    const por = (busca, t) => n.div.querySelectorAll(busca).forEach(g => { if (["clef", "keySig", "meterSig"].includes(t) && !g.querySelector("use")) return; const c = g.getBoundingClientRect(); if (c.width || c.height) l.push({ g, t, l: n, x0: (c.left - o.left) / z, x1: (c.right - o.left) / z, y0: (c.top - o.top) / z, y1: (c.bottom - o.top) / z }); });
    por("g.clef", "clef"); por("g.keySig", "keySig"); por("g.meterSig", "meterSig"); por("g.label,g.labelAbbr", "nome"); por("g.mNum", "numero"); por("g.reh", "ensaio"); por("g.harm", "cifra"); por("g.verse", "letra");
  }
  let m = null;
  for (const a of l) {
    const d = (a.pts ? Math.min(...a.pts.map(q => Math.hypot(q.x - p.x, q.y - p.y))) : Math.hypot(Math.max(0, a.x0 - p.x, p.x - a.x1), Math.max(0, a.y0 - p.y, p.y - a.y1))) * z, q = alvo((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2), y = p.y - q.oy, dentro = y > q.q.topo - .3 * q.q.S && y < q.q.topo + 4.3 * q.q.S;
    if (d <= (dentro ? Math.min(folga, 4) : folga) && (!m || d < m.d - .01 || (Math.abs(d - m.d) <= .01 && (a.x1 - a.x0) * (a.y1 - a.y0) < (m.x1 - m.x0) * (m.y1 - m.y0)))) m = { ...a, d };
  }
  return m;
}
/** Distancia, em pixels da tela, do dedo ate a cabeca da nota. */
function longeDaNota(id, p) { const a = P.achar(id), l = a && linhaDe(a.m), n = l && geo(l).notas.get(id); if (!n) return 1e9; const S = geo(l).pautas[0].S; return Math.hypot(Math.max(0, Math.abs(l.div.offsetLeft + n.x - p.x) - .6 * S), Math.max(0, Math.abs(l.div.offsetTop + n.y - p.y) - .5 * S)) * z; }
const ondeEsta = a => { const me = a.g.closest("g.measure"), m = me ? a.l.a + [...a.l.div.querySelectorAll("g.measure")].indexOf(me) : a.l.a, st = a.g.closest("g.staff"), i = st && me ? [...me.querySelectorAll("g.staff")].indexOf(st) : pautasVis().findIndex(q => { const x = alvo(a.x1, (a.y0 + a.y1) / 2)?.q; return x && q.p === x.p && q.s === x.s; }); return { m, i: Math.max(0, i) }; };
const notaDoSinal = a => (a.g.closest("g.note") || a.g.closest("g.chord")?.querySelector("g.note"))?.id;
/** Abre a edicao do sinal tocado. Devolve false se nao ha o que mudar nele. */
function tocouSinal(a, cx, cy) {
  const { m, i } = ondeEsta(a), abre = (itens, titulo, grade) => { menu(cx, cy, itens, titulo); if (grade) $("#menu").classList.add("dins"); return true; }, compasso = () => { sel = []; selB = { i0: i, i1: i, m0: m, m1: m }; marcar(); };
  const destaca = () => { sel = []; selB = null; marcar(); a.g.classList.add("sel"); }, some = nome => ["Apagar" + (nome ? " " + nome : ""), () => { soltarLaco(); mudou(() => apagarSinal(a)); marcar(); }];
  if (["dynamics", "words", "wedge"].includes(a.t)) {
    const s = acharSinal(a); if (!s) return false; destaca(); a.achado = s; lacados = [a]; const { q, e } = s, d = s.o.el, muda = f => { soltarLaco(); mudou(() => P.editar(() => { P.tocar(q.p, q.m); f(); })); marcar(); };
    if (a.t === "dynamics") return abre([...DINAMICAS.map(n => [`<b><i>${n}</i></b>`, () => muda(() => e.replaceChildren(P.el(n)))]), some()], "Dinâmica", true);
    if (a.t === "wedge") { const abrindo = e.getAttribute("type") === "crescendo"; return abre([[abrindo ? "Trocar por diminuendo" : "Trocar por crescendo", () => muda(() => e.setAttribute("type", abrindo ? "diminuendo" : "crescendo"))], some()], abrindo ? "Crescendo" : "Diminuendo"); }
    const w = d.getElementsByTagName("words")[0], me = d.getElementsByTagName("metronome")[0], txt = w?.textContent.trim() || "";
    if (P.ehAndamento(d) && q.p === 0) return abre([["Editar andamento…", () => pedir("Andamento no compasso " + (q.m + 1), [["at", "Texto (Allegro, Andante…)", txt], ["ab", "Batidas por minuto", me ? texto(me, "per-minute") : "", "number"]], (t, b) => { soltarLaco(); mudou(() => P.andamento(q.m, t, +b || 0, me ? texto(me, "beat-unit", "quarter") : "quarter", !!me?.getElementsByTagName("beat-unit-dot").length)); marcar(); })], some()], "Andamento");
    if (!w) return abre([some()], "Texto");
    const acima = d.getAttribute("placement") !== "below";
    return abre([["Editar texto…", () => pedir("Editar texto", [["tx", "Texto", txt]], t => muda(() => { if (t) w.textContent = t; else d.remove(); }))], [acima ? "Pôr abaixo da pauta" : "Pôr acima da pauta", () => muda(() => d.setAttribute("placement", acima ? "below" : "above"))], some()], esc(txt.slice(0, 40)));
  }
  if (["slur", "tie", "fermata"].includes(a.t)) { if (!acharSinal(a)) return false; destaca(); return abre([some()], { slur: "Ligadura de expressão", tie: "Ligadura de valor", fermata: "Fermata" }[a.t]); }
  if (["acid", "artic", "pontos", "quialtera"].includes(a.t)) {
    if (!P.achar(a.id)) return false; selB = null; selecionar(a.id); const id = a.id, faz = f => () => { mudou(f); marcar(); };
    if (a.t === "acid") return abre([...GLIFO_ACID.map(([g, k]) => [`<b>${g}</b>`, faz(() => P.mudarAltura([id], x => ({ ...x, alter: k })))]), ["Apagar", faz(() => { const n = P.achar(id); P.mudarAltura([id], x => ({ ...x, alter: P.daArmadura(P.estado(n.p, n.m).fifths, x.grau) })); })]], "Acidente", true);
    if (a.t === "artic") return abre([["Apagar articulações", faz(() => P.limparArtic([id]))]], "Articulação");
    if (a.t === "quialtera") return abre([["Desfazer quiáltera", faz(() => P.desfazerQuialtera(id))]], "Quiáltera");
    const v = P.valorDe(id); if (!v) return false; return abre([[v.pontos > 1 ? "Um ponto só" : "Dois pontos", faz(() => esperta(id, { tipo: v.tipo, pontos: v.pontos > 1 ? 1 : 2 }))], ["Tirar o ponto", faz(() => esperta(id, { tipo: v.tipo, pontos: 0 }))]], "Ponto de aumento");
  }
  if (["clef", "keySig", "meterSig"].includes(a.t)) { compasso(); clearTimeout(tocouSinal.t); const k = { clef: "x:clave", keySig: "x:armadura", meterSig: "x:compasso" }[a.t]; tocouSinal.t = setTimeout(() => { if (toques.length < 2 && !dlg.open) CMD[k](); }, 330); return true; } // espera: tres toques na clave escolhem a pauta toda
  if (a.t === "numero") { compasso(); return true; }
  if (a.t === "nome") { const p = pautasVis()[i]?.p; if (p === undefined) return false; const sp = scorePart(p); pedir("Nome do instrumento", [["nn", "Nome no começo", texto(sp, "part-name")], ["na", "Abreviatura nas outras linhas", texto(sp, "part-abbreviation")]], (n, b) => renomearParte(p, n, b)); return true; }
  if (a.t === "ensaio") { const r = P.ler(0, m).outros.map(o => o.el.localName === "direction" && o.el.getElementsByTagName("rehearsal")[0]).find(Boolean); destaca(); return abre([["Editar marca…", () => pedir("Marca de ensaio", [["me", "Letra ou número", r?.textContent.trim() || ""]], t => { mudou(() => P.ensaio(m, t)); marcar(); })], ["Apagar", () => { mudou(() => P.ensaio(m, "")); marcar(); }]], "Marca de ensaio"); }
  if (a.t === "letra") { const id = notaDoSinal(a); if (!id || !P.achar(id)) return false; const irmaos = [...a.g.parentNode.children].filter(g => g.classList.contains("verse")), v = P.versoNo(id, irmaos.indexOf(a.g)); selB = null; if (LetraCaneta.fala(id, v)) { const o = folha.getBoundingClientRect(), r = a.g.getBoundingClientRect(); LetraCaneta.opcoes({ id, verso: v, x0: (r.left - o.left) / z, y1: (r.bottom - o.top) / z }); return true; } selecionar(id); letraMusica(v || 1)(); return true; }
  if (a.t === "cifra") { const q = pautasVis()[i], g = geo(a.l); let k = null; for (const e of P.ler(q.p, m).outros.filter(o => o.el.localName === "harmony")) for (const v of P.ler(q.p, m).vozes.values()) for (const n of v.evs) if (Math.abs(n.t - e.t) < 2) { const id = n.els[0].getAttribute("id"), w = g.notas.get(id); if (!w) continue; const d = Math.abs(a.l.div.offsetLeft + w.x - (a.x0 + a.x1) / 2); if (!k || d < k.d) k = { id, d }; } if (!k) return false; selB = null; selecionar(k.id); cifra(); return true; }
  return false;
}
const scorePart = p => { const id = P.partes[p].getAttribute("id"); return [...P.doc.getElementsByTagName("score-part")].find(x => x.getAttribute("id") === id); };
function renomearParte(p, nome, abrev) {
  if (!nome) return avisar("O instrumento precisa de um nome."); const sp = scorePart(p), n = filho(sp, "part-name"); n.textContent = nome; let b = filho(sp, "part-abbreviation"); if (!b) { b = P.el("part-abbreviation"); (filho(sp, "part-name-display") || n).after(b); } b.textContent = abrev || nome;
  filho(sp, "part-name-display")?.remove(); filho(sp, "part-abbreviation-display")?.remove(); for (const q of P.pautas) if (q.p === p) { q.nome = nome; q.abrev = abrev || nome; } remontar(); guardarLogo();
}
/** Perto do titulo, do letrista ou do compositor: o dedo nao precisa acertar as letras. */
function campoPerto(cx, cy) { for (const i of folha.querySelectorAll("h1 input,.autores input")) { const r = i.getBoundingClientRect(); if (Math.hypot(Math.max(0, r.left - cx, cx - r.right), Math.max(0, r.top - cy, cy - r.bottom)) < 18) { i.focus(); return true; } } return false; }
/** Dedo rapido na partitura. true se ja tratou. */
function dedoNoSinal(d, p, folga) {
  if (d.sh) return false; const s = sinalEm(p, folga); if (!s) return false; const id = notaEm(p.x, p.y, 1.1, .8); if (id && longeDaNota(id, p) <= s.d) return false; return tocouSinal(s, d.x, d.y);
}
