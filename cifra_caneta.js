/* Ferramenta Cifra: a caneta escreve Am7 ou G/B em cima da pauta e cifra.js le. Tambem com o Lapis (daTinta).
   Aqui: em que tempo cai cada cifra, corrigir, aprender com a correcao e montar o acompanhamento. */
"use strict";
Object.assign(Partitura.prototype, {
  /** Cifras do compasso: [{el, t, s, txt}]. */
  cifrasDe(p, m) { return this.ler(p, m).outros.filter(o => o.el.localName === "harmony").map(o => ({ ...o, s: +texto(o.el, "staff", 1), txt: this.textoCifra(o.el) })).sort((a, b) => a.t - b.t); },
  textoCifra(el) {
    const n = (x, a) => { const e = filho(el, x); return e ? texto(e, x + "-step") + ({ 1: "#", "-1": "b" }[Math.round(+texto(e, a, 0))] || "") : ""; }, k = filho(el, "kind"), POR = { minor: "m", dominant: "7", "minor-seventh": "m7", "major-seventh": "7M", "half-diminished": "m7(b5)", "diminished-seventh": "°7", diminished: "°", augmented: "+", "major-sixth": "6", "minor-sixth": "m6", "suspended-fourth": "sus4", "suspended-second": "sus2", "dominant-ninth": "9", "major-minor": "m(7M)", "minor-ninth": "m9", "major-ninth": "7M(9)", "dominant-11th": "11", "dominant-13th": "13", power: "5" };
    let suf = k?.getAttribute("text") ?? POR[k?.textContent.trim()] ?? ""; for (const d of filhos(el, "degree")) if (k?.getAttribute("text") === null) suf += "(" + ({ 1: "#", "-1": "b" }[+texto(d, "degree-alter", 0)] || "") + texto(d, "degree-value") + ")"; const b = n("bass", "bass-alter"); return n("root", "root-alter") + suf + (b ? "/" + b : ""); },
  /** Poe (ou tira, com txt vazio) a cifra num tempo do compasso, haja ou nao nota ali. */
  cifraEm(p, s, m, t, txt) { const h = txt.trim() ? this.criarCifra(txt, s) : null; this.editar(() => { this.tocar(p, m); const d = this.ler(p, m); d.outros = d.outros.filter(o => !(o.el.localName === "harmony" && Math.abs(o.t - t) < 2 && +texto(o.el, "staff", 1) === s)); if (h) d.outros.push({ el: h, t }); this.gravar(p, m, d); }); }
});
const CifraCaneta = (() => {
  let ts = [], vivo = null, relogio = 0, ancora = null; const lidas = new Map(), ch = c => [c.p, c.s, c.m, Math.round(c.t)].join("|");
  const ocupado = () => vivo || atual || idCaneta !== null || dedos.size > 0 || ferr === "borracha";
  function agenda() { clearTimeout(relogio); if (ts.length) relogio = setTimeout(() => ocupado() ? agenda() : converte(), 1500); }
  /** Pauta que recebe a cifra: a que esta logo abaixo da escrita. */
  function dona(b) { const a = alvo(b.cx, b.cy); if (!a) return null; let m = null; for (const l of linhas) { const top = l.div.offsetTop; if (b.cy < top - 300 || b.cy > top + l.div.offsetHeight + 60) continue; for (const q of geo(l).pautas) { const y = top + q.topo, x = b.cx - l.div.offsetLeft, dx = Math.max(0, q.x0 - x, x - q.x1); if (y + .8 * q.S < b.cy || y - b.cy > 11 * q.S || dx > 3 * q.S) continue; const d = y - b.cy + dx * 3; if (!m || d < m.d) m = { d, l, q }; } } return m || { l: a.l, q: a.q }; }
  const contexto = (p, m) => { const v = new Map(); for (let i = Math.max(0, m - 24); i < Math.min(P.total, m + 24); i++) for (const c of P.cifrasDe(p, i)) v.set(c.txt, (v.get(c.txt) || 0) + 1); return { tom: P.estado(p, m).fifths, perto: [...v.keys()] }; };
  /** Tempos possiveis do compasso e onde eles ficam no papel: ataques das notas e batidas. */
  function tempos(l, q) {
    const g = geo(l), d = P.ler(q.p, q.m), e = P.estado(q.p, q.m), comp = e.tipo === 8 && e.beats % 3 === 0 && e.beats > 3, bat = (comp ? 1.5 : 4 / e.tipo) * P.D, r = new Map(), ini = g.pautas.filter(x => x.p === q.p && x.s === q.s)[0] === q;
    for (const v of d.vozes.values()) for (const n of v.evs) { if (n.pausa && n.dur >= d.len - 1) continue; for (const x of n.els) { const w = g.notas.get(x.getAttribute("id")); if (w) { const t = Math.round(n.t); if (!r.has(t) || w.x < r.get(t).x) r.set(t, { t, x: w.x, nota: true }); } } }
    const fix = [...r.values()].sort((a, b) => a.t - b.t), x0 = fix[0]?.t === 0 ? fix[0].x : Math.min(q.x0 + (ini ? (q.m ? 6 : 8) : 1.6) * q.S, q.x0 + .4 * (q.x1 - q.x0)); const P0 = [{ t: 0, x: x0 }, ...fix.filter(f => f.t > 0), { t: d.len, x: q.x1 }];
    for (let t = 0; t < d.len - 1; t += bat) { const k = Math.round(t); if (r.has(k)) continue; let i = 1; while (i < P0.length - 1 && P0[i].t <= t) i++; const a = P0[i - 1], b = P0[i]; r.set(k, { t: k, x: a.x + (b.x - a.x) * (t - a.t) / Math.max(1, b.t - a.t) }); }
    return [...r.values()].sort((a, b) => a.t - b.t); }
  /** Cada cifra lida no seu tempo, da esquerda para a direita. u: [{x0, x1, y0, y1}] em coordenadas da folha. */
  function lugares(us, d) {
    const S = d.q.S, dx = d.l.div.offsetLeft, qs = geo(d.l).pautas.filter(k => k.p === d.q.p && k.s === d.q.s).sort((a, b) => a.x0 - b.x0), todos = qs.flatMap(q => tempos(d.l, q).map(t => ({ ...t, m: q.m, q }))), r = []; let i0 = 0;
    us.forEach((u, k) => { const x = Math.min(u.x0 + .7 * S, (u.x0 + u.x1) / 2) - dx, resta = us.length - k - 1; let m = null; const q = qs.find(q => x < q.x1) || qs.at(-1); todos.forEach((t, i) => { if (i < i0 || i > todos.length - 1 - resta) return; const c = Math.abs(t.x - x) - (t.nota ? .5 * S : 0) + (t.m !== q.m ? 1.2 * S : 0); if (!m || c < m.c) m = { c, i, t }; }); if (!m) return; i0 = m.i + 1; r.push({ u, p: d.q.p, s: d.q.s, m: m.t.m, t: m.t.t }); });
    return r; }
  function poe(us, d, tinta) {
    const l = lugares(us, d); if (!l.length) return false; for (const c of l) P.cifraEm(c.p, c.s, c.m, c.t, c.u.t); for (const c of l) lidas.set(ch(c), { t: c.u.t, outras: c.u.outras, ts: c.u.ts, duvida: c.u.duvida, quando: Date.now() });
    diario.push({ cifra: l.map(c => c.u.t).join(" "), ts: tinta.map(t => t.map(p => [+p.x.toFixed(2), +p.y.toFixed(2)])) }); salvarDiario(); return true; }
  function converte() {
    clearTimeout(relogio); if (!ts.length || !P) return; const tinta = ts, b = Rede.caixa(tinta), d = dona(b); ts = []; if (!d) return; const us = Cifra.ler(tinta, contexto(d.q.p, d.q.m));
    if (!us.length) { avisar("Não li a cifra. Escreva de novo ou toque em Digitar.", 3500); pintar(); barra(); return; }
    mudou(() => P.editar(() => poe(us, d, tinta))); const n = us.filter(u => u.duvida).length; if (n) avisar(n > 1 ? "Fiquei em dúvida nas cifras sublinhadas. Toque nelas para corrigir." : "Fiquei em dúvida na cifra sublinhada. Toque nela para corrigir.", 3000); pintar(); barra(); }
  /** Com o Lapis: a tinta de um bloco, em espacos da pauta (y 0 = linha de cima). Devolve {ts, us} do que e cifra com certeza. */
  function daTinta(b, crus) {
    const l = crus.map(c => ({ c, b: Rede.caixa([c[3]]) })).filter(x => x.b.cy < -.8 && x.b.y1 < .5 && x.b.h < 7); if (!l.length || l.length > 60) return null; const G = Rede.caixa(l.map(x => x.c[3])); if (G.h < 1.1 || G.h > 8) return null;
    const ts = l.map(x => x.c[0]), us = Cifra.ler(ts, contexto(b.p, b.m)); if (!us.length) return null; const S = b.ref.S, ja = P.cifrasDe(b.p, b.m).length || (b.m && P.cifrasDe(b.p, b.m - 1).length);
    if (us.some(u => u.y1 - u.y0 < 1.1 * S || u.nota < .2 || u.pior < .01)) return null; const uma = us.length === 1 && us[0].partes.length === 1; if (uma && (us[0].nota < (ja ? .5 : .7) || us[0].y1 - us[0].y0 < 1.4 * S)) return null;
    if (l.some(x => (uma || x.b.w > 4) && Leitor.grampos([x.c[3]]).r.length)) return null; // crescendo
    const nz = Math.min(...us.map(u => u.nota)); if (nz < (uma ? (ja ? .9 : 9) : us.some(u => u.partes.length > 2) ? 0 : ja ? .3 : .55)) { const v = Leitor.ler(l.map(x => x.c[3]), { notas: [], livre: 4, simples: true }), n = v.cmds.filter(c => c.tipo === "nota"); if (n.length && !v.estranhos.length && (uma || !n.some(c => c.duvida))) return null; } // nota em linha suplementar
    const nota = us.reduce((s, u) => s + u.nota, 0) / us.length, tr = l.map(x => x.c[1]), s = Letras.separar(tr), colados = us.length > 1 && us.every(u => u.partes.length === 1) && us.every((u, i) => !i || u.x0 - us[i - 1].x1 < 2.5 * S); if (colados && s.achadas.length) return null; // ff nao e F F
    if (s.achadas.length && !s.resto.length && !s.duvidas.length && s.achadas.every(o => o.nota > nota)) return null; // dinamica
    const o = Texto.linhas(tr).find(o => o.bpm || o.nota > (o.texto?.length > 4 ? .75 * nota : nota)); if (o) return null; return { usados: new Set(l.map(x => x.c)), us }; }
  /** Dentro do editar do bloco. */
  const aplica = (b, r) => { const z = pautaDe(b.p, b.s, b.m); if (z) poe(r.us, z, r.us.flatMap(u => u.ts)); };

  // ---------- caneta ----------
  const desce = p => { if (ts.length) { const b = Rede.caixa(ts), S = ancora?.ref?.S || 9; if (p.y > b.y1 + 5 * S || p.y < b.y0 - 5 * S) converte(); } clearTimeout(relogio); vivo = [p]; };
  const anda = p => { const u = vivo.at(-1); if (Math.hypot(p.x - u.x, p.y - u.y) > .4 / z) vivo.push(p); };
  function sobe(tipo) {
    const t = vivo; vivo = null; const b = Rede.caixa([t]), mini = b.w < 5 / z && b.h < 5 / z;
    if (mini && !ts.length) { const c = cifraEm(b.cx, b.cy); if (c) return opcoes(c); if (tipo === "pen") toqueDuplo({ x: b.cx, y: b.cy }, t); return; }
    if (mini && Math.abs((ultPonta?.y ?? b.cy) - b.cy) < 3 / z) { if (tipo === "pen" && toqueDuplo({ x: b.cx, y: b.cy }, t)) return; } else ultPonta = null;
    if (!ts.length) { const d = dona(b); if (d) ancora = { p: d.q.p, s: d.q.s, m: d.q.m, ref: refDe(d.l, d.q) }; } ts.push(t); agenda(); barra(); }
  function remapeia() { if (!ts.length || !ancora) return; const k = pautaDe(ancora.p, ancora.s, ancora.m); if (!k) return; const n = refDe(k.l, k.q), v = ancora.ref; ancora.ref = n; const dx = n.x0 - v.x0, dy = n.topo - v.topo; if (Math.abs(dx) + Math.abs(dy) > .5) for (const t of ts) for (const p of t) { p.x += dx; p.y += dy; } }

  // ---------- corrigir ----------
  /** Que cifra do MusicXML e este desenho? */
  function achar(a) { const s = acharSinal({ ...a, t: "cifra" }); return s ? { p: s.q.p, s: s.q.s, m: s.q.m, t: s.o.t, el: s.o.el, txt: P.textoCifra(s.o.el), a } : null; }
  function cifraEm(x, y) { let m = null; for (const a of alvosBorracha(["cifra"])) { const d = Math.max(0, a.x0 - x, x - a.x1) + Math.max(0, a.y0 - y, y - a.y1); if (d < 8 / z && (!m || d < m.d)) m = { ...a, d }; } return m && achar(m); }
  function fala(c) { const l = lidas.get(ch(c)); return l && l.t === c.txt ? l : null; }
  function troca(c, txt) {
    txt = txt.trim(); if (txt === c.txt) { const l = fala(c); if (l) { l.duvida = false; aprende(l, txt, true); } pintar(); return; } if (txt && !Cifra.analisar(txt)) return avisar("Não entendi a cifra “" + txt + "”. Exemplos: Am, G7, C7M, F#m7(b5), D/F#.", 4500);
    const l = fala(c); mudou(() => P.cifraEm(c.p, c.s, c.m, c.t, txt)); if (l && txt) { lidas.set(ch(c), { ...l, t: txt, duvida: false }); aprende(l, txt, false); } else lidas.delete(ch(c)); pintar(); }
  function aprende(l, txt, certo) { if (l.feito) return 0; l.feito = true; let n = 0; for (const x of Cifra.alinhar(l.ts, txt)) { const b = Rede.caixa(x.ts), e = Math.max(b.w, b.h, 1) / 2; n += lembrarExemplo("cifra:" + x.c, x.ts.map(t => t.map(p => ({ x: (p.x - b.cx) / e, y: (p.y - b.cy) / e }))), certo); } if (n) { salvarCfg(); Memoria.mudou(); Cifra.ensinar(cfg.meus); if (!certo) avisar("Aprendi como você escreve essa cifra."); } return n; }
  /** O que foi lido sem duvida e ficou como estava tambem ensina. */
  function confirma(espera) { if (!P) return; for (const [k, l] of lidas) { if (l.feito || l.duvida || Date.now() - l.quando < espera) continue; const [p, s, m, t] = k.split("|").map(Number); if (m < P.total && P.partes[p] && P.cifrasDe(p, m).some(c => c.s === s && Math.abs(c.t - t) < 2 && c.txt === l.t)) aprende(l, l.t, true); else lidas.delete(k); } }
  function digita(c) { pedir("Cifra", [["cif", "Exemplos: Am7, F#m7(b5), G/B, C7M", c.txt]], v => troca(c, v)); }
  function opcoes(c) {
    const o = folha.getBoundingClientRect(), l = fala(c), it = (l?.outras || []).slice(0, 7).map(w => [`<b>${esc(w)}</b>`, () => troca(c, w)]); if (l?.duvida) it.unshift([`✓ <b>${esc(c.txt)}</b>`, () => troca(c, c.txt)]);
    menu(o.left + c.a.x0 * z, o.top + c.a.y1 * z, [...it, ["Digitar…", () => digita(c)], ["Apagar", () => { lidas.delete(ch(c)); mudou(() => P.cifraEm(c.p, c.s, c.m, c.t, "")); }], ["Montar acompanhamento…", janelaAcomp]], "Cifra " + esc(c.txt)); $("#menu").classList.add("dins"); return true; }

  // ---------- tela ----------
  function pinta(c) {
    if (!P) return; const r = t => { c.strokeStyle = c.fillStyle = COR.tinta; if (t.length < 3) { c.beginPath(); c.arc(t[0].x, t[0].y, 1.5, 0, 7); c.fill(); } for (let i = 1; i < t.length; i++) { c.lineWidth = 1 + 2 * (t[i].f || .4); c.beginPath(); c.moveTo(t[i - 1].x, t[i - 1].y); c.lineTo(t[i].x, t[i].y); c.stroke(); } }; ts.forEach(r); if (vivo) r(vivo);
    if ((ferr === "cifra" || ferr === "lapis") && [...lidas.values()].some(l => l.duvida)) for (const a of alvosBorracha(["cifra"])) { const k = achar(a); if (k && fala(k)?.duvida) { c.strokeStyle = COR.duvida; c.lineWidth = 2; c.beginPath(); c.moveTo(a.x0, a.y1 + 1); c.lineTo(a.x1, a.y1 + 1); c.stroke(); } } }
  function barra() {
    let e = $("#cifrabar"); const liga = !!P && ferr === "cifra"; if (!e) { if (!liga) return; e = document.createElement("div"); e.id = "cifrabar"; e.className = "pbar"; e.setAttribute("role", "toolbar"); e.setAttribute("aria-label", "Cifras"); $("#pinceis").after(e); e.addEventListener("click", clica); } e.hidden = !liga; if (!liga) return;
    e.innerHTML = `<small>Escreva em cima da pauta: <b>Am7</b>, <b>G/B</b>, <b>F#m7(b5)</b>. Toque numa cifra para corrigir.</small><div class="gr"><button data-l="acomp">Acompanhamento…</button><button data-l="limpa" ${ts.length ? "" : "disabled"}>Limpar tinta</button><button data-l="conv" ${ts.length ? "" : "disabled"}>Converter já</button><button data-l="fecha" class="forte">Pronto</button></div>`; }
  function clica(ev) { const d = ev.target.closest("button")?.dataset; if (!d) return; if (d.l === "limpa") { ts = []; clearTimeout(relogio); pintar(); barra(); } else if (d.l === "conv") converte(); else if (d.l === "acomp") { converte(); janelaAcomp(); } else if (d.l === "fecha") ferramenta("lapis"); }

  // ---------- acompanhamento ----------
  /** Todas as cifras da partitura, em ordem, na altura real (instrumento transpositor conta). */
  function todas() { const r = []; for (let m = 0; m < P.total; m++) { const v = []; P.partes.forEach((_, p) => { const tr = P.estado(p, m).cromatico || 0; for (const c of P.cifrasDe(p, m)) { if (v.some(x => Math.abs(x.t - c.t) < 2)) continue; const a = Cifra.analisar(c.txt); if (a) v.push({ m, t: c.t, p, a: tr % 12 ? Cifra.transpor(a, tr) : a }); } }); r.push(...v.sort((a, b) => a.t - b.t)); } return r; }
  const temNotas = (p, m) => [...P.ler(p, m).vozes.values()].some(v => v.evs.some(e => !e.pausa));
  /** Escreve o acompanhamento na parte alvo (duas pautas: direita e esquerda; uma pauta: so os acordes). Devolve quantos compassos escreveu. */
  function montar(alvoP, estilo, { m0 = 0, m1 = P.total - 1, porCima = false } = {}) {
    const cs = todas().filter(c => c.m <= m1); if (!cs.length) return 0; let ult = cs.at(-1).m; for (let m = P.total - 1; m > ult; m--) if (P.partes.some((_, p) => p !== alvoP && temNotas(p, m))) { ult = m; break; } ult = Math.min(ult, m1); const duas = P.pautas.filter(q => q.p === alvoP).length > 1, est = {}; let vale = null, n = 0, i = 0;
    P.editar(() => { for (let m = 0; m <= ult; m++) {
      const e = P.estado(alvoP, m), len = P.ler(alvoP, m).len, comp = e.tipo === 8 && e.beats % 3 === 0 && e.beats > 3, tr = []; let t = 0; for (; i < cs.length && cs[i].m === m; i++) { if (vale && cs[i].t > t + 1) tr.push({ t0: t, t1: cs[i].t, a: vale }); vale = cs[i].a; t = cs[i].t; } if (vale && t < len - 1) tr.push({ t0: t, t1: len, a: vale });
      if (m < m0 || !tr.length || (!porCima && temNotas(alvoP, m))) continue; if (porCima) P.esvaziar(P.pautas.filter(q => q.p === alvoP), m, m); n++; const cr = e.cromatico || 0;
      for (const x of Cifra.tocar({ len, comp, pulso: (comp ? 1.5 : 4 / e.tipo) * P.D, sub: P.D / 2, tr }, estilo, est)) { if (!x.notas.length || (x.mao && !duas)) continue; let t = x.t, antes = null; const um = P.simples(x.d), ns = cr ? x.notas.map(a => Cifra.desce(a, cr)) : x.notas;
        for (const v of um ? [{ ...um, dur: x.d }] : P.partir(x.t, x.d)) { const r = P.inserir({ p: alvoP, s: x.mao + 1, vi: 0, m, t: Math.round(t) }, { tipo: v.tipo, pontos: v.pontos }, ns), els = P.achar(r.ids[0]).e.els; if (antes) antes.forEach((a, i) => P.ligar(a, els[i])); antes = els; t += v.dur; } } } });
    return n; }
  const op = cfg.acomp = { estilo: "umpa", ...(cfg.acomp || {}) };
  function janelaAcomp() {
    if (!P) return; converte(); const cs = todas(); if (!cs.length) return janela(`<h2>Acompanhamento</h2><p>Primeiro escreva as cifras em cima da pauta: escolha <b>Cifra</b> na barra e escreva com a caneta, ou digite com Ctrl+K numa nota.</p><div class="fim"><button data-x="fechar">Fechar</button></div>`);
    const pn = P.partes.map((_, p) => p).filter(p => P.pautas.filter(q => q.p === p).length > 1), so = selB && selB.m1 > selB.m0;
    janela(`<h2>Acompanhamento pelas cifras</h2><label>Jeito de tocar<select id="aces">${Object.entries(Cifra.ESTILOS).map(([k, n]) => `<option value="${k}"${k === op.estilo ? " selected" : ""}>${n}</option>`).join("")}</select></label><label>Onde escrever<select id="acon">${pn.map(p => `<option value="${p}">${esc(nomeParte(p))}</option>`).join("")}<option value="novo">Piano novo, embaixo</option></select></label>${so ? `<label class="linha"><input type="checkbox" id="acse"> Só nos compassos escolhidos (${selB.m0 + 1} a ${selB.m1 + 1})</label>` : ""}<label class="linha"><input type="checkbox" id="accima"> Trocar o que já estiver escrito nessa parte</label><p><small>${cs.length} ${cs.length === 1 ? "cifra encontrada" : "cifras encontradas"}. Sem marcar a opção acima, só preenche compassos vazios. O piano novo limpa o histórico do Desfazer.</small></p><div class="fim"><button data-x="fechar">Cancelar</button><button class="forte" data-x="ok">Montar</button></div>`, { ok: () => {
      const onde = $("#acon").value, lim = so && $("#acse").checked ? { m0: selB.m0, m1: selB.m1 } : {}, porCima = $("#accima").checked; op.estilo = $("#aces").value; salvarCfg(); dlg.close(); let p = +onde;
      if (onde === "novo") { const xml = tentar(() => Partitura.comParte(P, INSTR.find(i => i.nome === "Piano"))); if (!xml) return; abrir(xml, reg); p = P.partes.length - 1; }
      let n = 0; mudou(() => { n = montar(p, op.estilo, { ...lim, porCima }); }); remontar(); guardarLogo(); avisar(n ? `Acompanhamento escrito em ${n} ${n === 1 ? "compasso" : "compassos"}. Toque em ▶ para ouvir.` : "Nada foi escrito: esses compassos já têm música. Marque “Trocar o que já estiver escrito” para refazer.", 5000); } }); }
  return { lidas, tempos, dona, daTinta, aplica, converte, desce, anda, sobe, pinta, barra, remapeia, cifraEm, achar, opcoes, digita, troca, confirma, todas, montar, janelaAcomp, agenda, tira: t => { ts = ts.filter(x => x !== t); }, volta: () => { if (!ts.length) return false; ts.pop(); agenda(); pintar(); barra(); return true; }, larga: () => { vivo = null; }, abriu: () => { ts = []; lidas.clear(); clearTimeout(relogio); barra(); },
    apaga(p, R) { const n = ts.length; ts = ts.filter(t => !t.some(q => Math.hypot(q.x - p.x, q.y - p.y) < R)); return ts.length !== n; }, get vivo() { return vivo; }, get tinta() { return ts; } };
})();
Cifra.ensinar(cfg.meus);
