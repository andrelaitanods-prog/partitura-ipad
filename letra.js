/* Ferramenta Letra: a caneta escreve a letra da musica embaixo das notas. canto.js le; aqui cada silaba vai para a sua nota.
   O arco em U (ou o botao Unir) junta silabas de palavras diferentes numa nota so. */
"use strict";
const LetraCaneta = (() => {
  const op = cfg.letra = { v: 1, ...(cfg.letra || {}) }; if (!Array.isArray(cfg.palavras)) cfg.palavras = []; if (!Array.isArray(cfg.vizinhas)) cfg.vizinhas = [];
  let ts = [], vivo = null, relogio = 0, lidas = new Map(), aberta = null, ancora = null, solta1 = false; // solta1: escrita com o Lapis, sem escolher a ferramenta
  const ch = (id, v = op.v) => id + "|" + v, limpa = s => s.replace(/[.,;:!?]+$/, "");
  const ocupado = () => vivo || atual || idCaneta !== null || dedos.size > 0 || ferr === "borracha";
  /** Espera a pessoa parar de escrever. Com o Lapis, uma dinamica sozinha vale antes. */
  function agenda(ms) { clearTimeout(relogio); relogio = 0; if (!ts.length) return; const espera = ms || (solta1 ? 2600 : 2000), n = ts.length;
    if (solta1 && !ms) { relogio = setTimeout(() => { if (ocupado()) return agenda(); if (ts.length === n && julga(ts) === "dinamica") { const t = ts; ts = []; devolve(t, true); return; } agenda(espera - 900); }, 900); return; }
    relogio = setTimeout(() => { if (ocupado()) agenda(solta1 ? 2600 : 1500); else converte(); }, espera); }

  /** Pauta dona da letra: a mais baixa que termina acima da escrita. */
  function dona(b) { let m = null; for (const l of linhas) { const top = l.div.offsetTop; if (b.cy < top - 300 || b.cy > top + l.div.offsetHeight + 400) continue; for (const q of geo(l).pautas) { const y = top + q.topo, x0 = l.div.offsetLeft + q.x0, x1 = l.div.offsetLeft + q.x1; if (y + 3.4 * q.S > b.cy) continue; const d = b.cy - y + .2 * Math.max(0, x0 - b.cx, b.cx - x1); if (!m || d < m.d) m = { d, l, q }; } } if (m) return m; const a = alvo(b.cx, b.cy); return a && { l: a.l, q: a.q }; }
  /** Notas que recebem letra na linha: sem pausas, sem notas ligadas da anterior, uma por acorde. */
  function notasDa(l, q) { const vistas = new Map(), dx = l.div.offsetLeft; for (const [id, d] of geo(l).notas) { if (d.pausa) continue; const a = P.achar(id); if (!a || a.e.pausa || a.p !== q.p || a.s !== q.s) continue; if (filhos(a.n, "grace").length || filhos(a.n, "tie").some(t => t.getAttribute("type") === "stop")) continue; const k = a.m + "," + a.t, u = vistas.get(k); if (!u || a.k < u.k) vistas.set(k, { id: a.e.els[0].getAttribute("id") || id, x: d.x + dx, m: a.m, t: a.t, k: a.k, S: q.S }); }
    const l0 = [...vistas.values()]; if (!l0.length) return l0; const voz = l0.reduce((s, n) => (s[n.k] = (s[n.k] || 0) + 1, s), {}), k = Object.entries(voz).sort((a, b) => b[1] - a[1])[0][0]; return l0.filter(n => String(n.k) === String(k)).sort((a, b) => a.x - b.x); }
  /** Cada item na sua nota, sempre da esquerda para a direita. Vale o passo entre as silabas, nao so o lugar: quem escreve maior do que o espaco
      das notas continua na nota seguinte. So pula uma nota quando ha um vao vazio em cima dela. em: tamanho da letra.
      Silabas da mesma palavra sem hifen escrito (junto: quanto custa) podem ficar numa nota so quando gruda. Nota que ja tem letra fora da tinta (tem) so em ultimo caso.
      fixa: o primeiro item e da primeira nota. Devolve null se nao couber. */
  function casar(itens, notas, em, fixa, gruda) { const N = notas.length, M = itens.length, S = notas[0].S, D = [], V = []; if (!M) return []; const fora = (i, j) => Math.min(.3, .15 * Math.abs(itens[i].x - notas[j].x) / S) + (notas[j].tem ? 5 : 0);
    const pulo = (i, a, b) => { let c = 0; const x0 = itens[i - 1].x1, x1 = itens[i].x0, g = (x1 - x0) / em; for (let k = a + 1; k < b; k++) c += notas[k].x > x0 && notas[k].x < x1 ? (g < 1.6 ? 1.5 : .2) : 6; return c; };
    for (let i = 0; i < M; i++) { D.push(Array(N).fill(1e9)); V.push(Array(N).fill(-1)); for (let j = 0; j < N; j++) { if (!i) { if (!fixa || !j) D[0][j] = .8 * Math.min(Math.abs(itens[0].x - notas[j].x), Math.abs(itens[0].x0 + .4 * em - notas[j].x) + .2 * S) / S + (notas[j].tem ? 5 : 0); continue; }
      if (gruda && itens[i].junto !== undefined) { const c = D[i - 1][j] + itens[i].junto + .5 * Math.abs(itens[i].x - itens[i - 1].x) / S; if (c < D[i][j]) { D[i][j] = c; V[i][j] = j; } }
      for (let a = 0; a < j; a++) { const c = D[i - 1][a] + .5 * Math.abs(itens[i].x - itens[i - 1].x - notas[j].x + notas[a].x) / S + pulo(i, a, j) + fora(i, j); if (c < D[i][j]) { D[i][j] = c; V[i][j] = a; } } } }
    const m = Math.min(...D[M - 1]); if (m > 1e8) return null; const r = []; let j = D[M - 1].indexOf(m); for (let i = M - 1; i >= 0; i--) { r[i] = notas[j]; j = V[i][j]; } return r; }
  /** A tinta comeca encostada numa silaba que ja virou texto, sem hifen nem arco no meio: a pessoa parou para pensar e continuou a mesma silaba. */
  function emendaCom(b, a, notas) {
    const S = a.q.S, e = linhasDoVerso(a.l, a.q).filter(k => b.cy > k.y0 - .6 * S && b.cy < k.y1 + 1.2 * S && k.x0 < b.x0 && b.x0 - k.x1 < .8 * S && b.x0 - k.x1 > -.5 * S).sort((x, y) => y.x1 - x.x1)[0]; if (!e) return null; const n = notas.find(k => k.id === P.achar(e.id)?.e.els[0].getAttribute("id")); if (!n || notas.some(k => k.x > n.x + 1 && Math.abs(k.x - b.x0 - .4 * S) < Math.abs(n.x - b.x0 - .4 * S))) return null; return { ...e, id: n.id }; }

  // ---------- com o Lapis, direto embaixo das notas ----------
  const reto = t => { let c = 0; for (let i = 1; i < t.length; i++) c += Math.hypot(t[i].x - t[i - 1].x, t[i].y - t[i - 1].y); return c < 1.25 * Math.hypot(t.at(-1).x - t[0].x, t.at(-1).y - t[0].y); };
  const perto = (b, S, dx = 9) => { const B = Rede.caixa(ts); return b.x0 < B.x1 + dx * S && b.x1 > B.x0 - 4 * S && b.cy > B.y0 - 1.8 * S && b.cy < B.y1 + 1.8 * S; };
  const linhasDoVerso = (l, q) => alvosBorracha(["letra"]).filter(a => a.l === l && P.achar(a.id)?.p === q.p && P.achar(a.id)?.s === q.s);
  /** O traco cai na pauta seguinte (a clave de fa do piano, o instrumento de baixo)? Entao e nota de la, e nao letra desta. */
  function naDeBaixo(b, d) {
    const a = alvo(b.cx, b.cy); if (!a || (a.l === d.l && a.q.p === d.q.p && a.q.s === d.q.s)) return false; const S = a.q.S, y = a.oy + a.q.topo; if (y < d.l.div.offsetTop + d.q.topo) return false;
    if (b.cy > y - .8 * S || (b.h > 2 * S && b.y1 > y + 1.2 * S)) return true;
    return b.y1 > y - 2.5 * S && blocos.some(k => k.p === a.q.p && k.s === a.q.s && k.m === a.q.m && k.ts.length); }
  /** Este traco do Lapis e letra de musica? Fica embaixo da pauta, onde ja ha notas, longe da tinta de notas. Na duvida entra; julga() decide depois. */
  function quer(t, mini) {
    const b = Rede.caixa([t]), d = dona(b); if (!d) return false; const S = d.q.S, y0 = d.l.div.offsetTop + d.q.topo + 4 * S;
    if (vi > 0 && !ts.length && b.y0 < y0 + 4 * S && !linhasDoVerso(d.l, d.q).some(k => b.cy > k.y0 - .5 * S)) return false; // na voz 2, embaixo da pauta e lugar de nota
    const baixo = naDeBaixo(b, d); if (ts.length && perto(b, S) && !(baixo && !ts.some(q => { const k = Rede.caixa([q]); return k.x0 < b.x1 + .8 * S && k.x1 > b.x0 - .8 * S; }))) {
      if (b.h > 2.2 * S && b.w < .9 * S && b.y0 < y0 - .1 * S) { const v = ts.filter(q => { const k = Rede.caixa([q]); return k.x0 < b.x1 + 1.2 * S && k.x1 > b.x0 - 1.2 * S; }); if (v.length && ts.length < 4) { ts = ts.filter(q => !v.includes(q)); devolve(v); agenda(); return false; } } // era uma nota grave: a haste entra na pauta
      ts.push(t); agenda(); return true; }
    if (ts.length) converte(); if (!mini) { solta1 = true; ts = [t]; if (remenda()) return true; ts = []; } if (baixo || mini || b.y0 < y0 + .5 * S || b.cy > y0 + 10 * S || (b.w > 2.6 * S && reto(t))) return false;
    if (blocos.some(k => k.ref && k.ts.some(q => { const c = Rede.caixa([q]); return Math.max(0, c.x0 - b.x1, b.x0 - c.x1) < 2.2 * S && Math.max(0, c.y0 - b.y1, b.y0 - c.y1) < 2.2 * S; }))) return false;
    if (!notasDa(d.l, d.q).some(n => Math.abs(n.x - b.cx) < 5 * S)) return false;
    solta1 = true; ts = [t]; prende(d, b); if (remenda()) return true; agenda(); return true; }
  const prende = (d, b) => { const x = b.cx - d.l.div.offsetLeft, q = geo(d.l).pautas.filter(k => k.p === d.q.p && k.s === d.q.s).reduce((m, k) => Math.abs((k.x0 + k.x1) / 2 - x) - (k.x1 - k.x0) / 2 < Math.abs((m.x0 + m.x1) / 2 - x) - (m.x1 - m.x0) / 2 ? k : m); ancora = { p: q.p, s: q.s, m: q.m, ref: refDe(d.l, q) }; };
  /** A partitura mudou de lugar: a tinta vai junto. */
  function remapeia() { if (!ts.length || !ancora) return; const k = pautaDe(ancora.p, ancora.s, ancora.m); if (!k) return; const n = refDe(k.l, k.q), v = ancora.ref; ancora.ref = n; const dx = n.x0 - v.x0, dy = n.topo - v.topo; if (Math.abs(dx) + Math.abs(dy) < .5) return; for (const t of ts) for (const p of t) { p.x += dx; p.y += dy; } }
  /** Cada pedaco da tinta e uma cabeca com a sua haste, e o conjunto nao forma palavra: sao notas. */
  function soNotas(c, L) {
    const g = []; for (const t of [...c].sort((x, y) => Rede.caixa([x]).x0 - Rede.caixa([y]).x0)) { const k = Rede.caixa([t]), u = g.at(-1); if (u && k.x0 < u.x1 + .3) { u.l.push(t); u.x1 = Math.max(u.x1, k.x1); } else g.push({ l: [t], x1: k.x1 }); }
    if (g.length < 2 && !vi || L.some(u => u.t.length > 1 && Canto.conhece(u.t))) return false;
    return g.every(u => { const k = Rede.caixa(u.l); if (u.l.length > 3 || k.h < 1.7 || k.w > 2.2) return false; const r = Leitor.ler(u.l, { notas: [], livre: 4, simples: true }); return !r.estranhos.length && r.cmds.length === 1 && r.cmds[0].tipo === "nota"; }); }
  /** letra, dinamica, texto (cresc., dolce) ou nota. */
  function julga(tinta, L) {
    const b = Rede.caixa(tinta), d = dona(b); if (!d) return "nota"; const x = b.cx - d.l.div.offsetLeft, q = geo(d.l).pautas.find(k => k.p === d.q.p && k.s === d.q.s && x >= k.x0 && x < k.x1) || d.q, r = refDe(d.l, q), c = tinta.map(t => Leitor.endireitar(t.map(p => ({ x: (p.x - r.x0) / r.S, y: (p.y - r.topo) / r.S }))));
    const fila = linhasDoVerso(d.l, d.q).some(k => b.cy > k.y0 - .5 * r.S && b.cy < k.y1 + 1.2 * r.S); // na mesma altura da letra ja escrita: e a continuacao dela
    const s = Letras.separar(c); if (tinta.length < 7 && s.achadas.length && !s.resto.length && !s.duvidas.length && s.achadas.every(o => o.nota > (fila ? .9 : .7))) { L = L || Canto.ler(tinta); if (!(L.length === 1 && L[0].nota > .6 && s.achadas[0].nota < .9 && Canto.conhece(L[0].t))) return "dinamica"; }
    L = L || Canto.ler(tinta); if (!L.length) return "nota"; if (fila) return "letra"; if (soNotas(c, L)) return "nota"; const media = L.reduce((a, u) => a + u.nota, 0) / L.length;
    if (!L.marcas && L.length < 4) { const o = Texto.linhas(c).find(o => o.ts.length === c.length && !o.bpm); if (o?.texto && o.nota > .42 && !o.texto.split(/[ .]+/).filter(Boolean).every(w => Canto.conhece(w)) && (o.nota > media || !Canto.conhece(L.map(u => u.t).join("")))) return "texto"; }
    if (L.length < 3 && media < .16) return "nota";
    if (L.length === 1 && c.length < 3 && !linhasDoVerso(d.l, d.q).length) { const k = Rede.classificar(c), i = k.p.indexOf(Math.max(...k.p)), n = Rede.CLASSES[i], vogal = /^[aeoéóêôáàiuy]$/i.test(L[0].t);
      if (!vogal && L[0].t.length === 1) return "nota"; if (/cheia|acento|marcato|fermata|arco|ponto|traco|bemol|bequadro|sustenido/.test(n) && k.p[i] > .8 && L[0].nota < .75) return "nota";
      if (n === "aberta" && b.cy < r.topo + 7 * r.S) { const nt = notasDa(d.l, d.q); if (!nt.some(m => Math.abs(m.x - b.cx) < 1.6 * r.S)) return "nota"; } }
    return "letra"; }
  /** Nao era letra: a tinta volta para o leitor de notas, no compasso dela. */
  function devolve(tinta, ja) {
    if (ja) { const S = dona(Rede.caixa(tinta))?.q.S || 9, g = []; for (const t of [...tinta].sort((x, y) => Rede.caixa([x]).x0 - Rede.caixa([y]).x0)) { const k = Rede.caixa([t]), u = g.at(-1); if (u && k.x0 < u.x1 + 2 * S) { u.l.push(t); u.x1 = Math.max(u.x1, k.x1); } else g.push({ l: [t], x1: k.x1 }); } if (g.length > 1) { for (const u of g) devolve(tinta.filter(t => u.l.includes(t)), true); return; } } // p num compasso e f no outro
    const b = Rede.caixa(tinta), a = alvo(b.cx, b.cy), d = dona(b) || a; if (!a) return; const x = b.cx - d.l.div.offsetLeft, q = geo(d.l).pautas.find(k => k.p === d.q.p && k.s === d.q.s && x >= k.x0 && x < k.x1) || a.q; let n = blocos.find(k => k.p === q.p && k.s === q.s && k.m === q.m); if (!n) blocos.push(n = { p: q.p, s: q.s, m: q.m, ts: [], ref: refDe(d.l, q) }); n.ts.push(...tinta); n.ruim = false; ativo = n; ancora = null; if (ja) entender(false); else { pintar(); botaoPronto(); esperarTinta(); } }
  /** So um arco ou um tracinho entre duas silabas ja escritas: une ou poe hifen na hora. */
  /** Agudo ou til riscado por cima de uma silaba que ja virou texto: poe o acento nela. */
  function acentuaPronta(t, b, d) {
    const S = d.q.S, D = Math.hypot(b.w, b.h), p = t[0], u = t.at(-1); if (D < .3 * S || D > 2.2 * S || Math.hypot(u.x - p.x, u.y - p.y) < .75 * D) return false;
    const agudo = b.h > .42 * b.w && ((u.x - p.x) * (u.y - p.y) < 0 || b.w < .3 * b.h), til = b.h < .42 * b.w, x = agudo ? .5 * b.cx + .5 * b.x0 : b.cx; if (!agudo && !til) return false;
    const a = linhasDoVerso(d.l, d.q).filter(a => x > a.x0 - .3 * S && x < a.x1 + .4 * S && b.y1 < a.y0 + (til ? .25 : .6) * (a.y1 - a.y0) && b.y1 > a.y0 - 1.3 * S).sort((m, n) => Math.abs((m.x0 + m.x1) / 2 - x) - Math.abs((n.x0 + n.x1) / 2 - x))[0]; if (!a) return false;
    const antes = P.letra(a.id, a.verso), l = [...antes], larg = c => /[il.,']/.test(c) ? .55 : /[mw]/i.test(c) ? 1.5 : 1, tot = l.reduce((s, c) => s + larg(c), 0); let m = null, k = 0; l.forEach((c, i) => { const cx = a.x0 + (k + larg(c) / 2) / tot * (a.x1 - a.x0); k += larg(c); if ((til ? /[aoâôáó]/i : /[aeiouâêôãõ]/i).test(c) && (!m || Math.abs(cx - x) < m.d)) m = { i, d: Math.abs(cx - x) }; }); if (!m) return false;
    l[m.i] = (l[m.i].normalize("NFD")[0] + (til ? "\u0303" : "\u0301")).normalize("NFC"); const novo = l.join(""), f = fala(a.id, a.verso), tp = P.tipoLetra(a.id, a.verso); mudou(() => P.porLetra(a.id, a.verso, novo, tp.antes ? (tp.depois ? "middle" : "end") : tp.depois ? "begin" : "single")); if (f) { const w = novo.split("‿"); lidas.set(ch(a.id, a.verso), { t: novo, un: f.un.map((o, i) => ({ ...o, t: w[i] ?? o.t, ts: null, duvida: false })) }); } if (aberta?.id === a.id) aberta = { ...aberta, t: comeco(a.id, a.verso) };
    ts = []; clearTimeout(relogio); pintar(); barra(); return true; }
  function remenda() {
    if (ts.length !== 1) return false; const t = ts[0], b = Rede.caixa([t]), d = dona(b); if (!d) return false; const S = d.q.S; if (acentuaPronta(t, b, d)) return true; if (b.h > .7 * b.w || b.w < .5 * S || b.w > 9 * S) return false;
    const l = linhasDoVerso(d.l, d.q).filter(a => b.cy > a.y0 - .2 * S && b.cy < a.y1 + 1.8 * S).sort((x, y) => x.x0 - y.x0), e = l.filter(a => (a.x0 + a.x1) / 2 < b.cx).at(-1), r = e && l.find(a => a.verso === e.verso && a.x0 > e.x0 && (a.x0 + a.x1) / 2 >= b.cx); if (!e || !r || proxima(e.id, e.verso) !== r.id) return false;
    const meio = t.filter(p => p.x > b.x0 + .3 * b.w && p.x < b.x1 - .3 * b.w), fundo = meio.length ? Math.max(...meio.map(p => p.y)) - (t[0].y + t.at(-1).y) / 2 : 0;
    if (b.cy < e.y1 - .1 * S && b.h < .35 * S && b.x0 > e.x0 && b.x1 < r.x1) { ts = []; mudou(() => P.editar(() => { P.tipoLetra(e.id, e.verso, { depois: true }); P.tipoLetra(r.id, e.verso, { antes: true }); })); }
    else if (b.x0 < e.x1 + .4 * S && b.x1 > r.x0 - .4 * S && (fundo > .08 * b.w || b.cy > e.y1)) { ts = []; une(e.id, r.id, e.verso); } else return false;
    clearTimeout(relogio); pintar(); barra(); return true; }
  const soSinal = l => l.length === 1 && (() => { const b = Rede.caixa(l); return b.h < .62 * b.w && b.w > 4 / z; })();

  // ---------- caneta ----------
  /** Com o Lapis: dois pontinhos um em cima do outro no meio da letra sao um i pequeno, e nao os dois toques da borracha (esses caem no mesmo lugar). */
  const pontoDoI = b => { if (!ts.length || !ultPonta?.t) return false; const S = ancora?.ref.S || 9, k = Rede.caixa(ts.filter(t => t !== ultPonta.t).length ? ts.filter(t => t !== ultPonta.t) : ts); return ts.includes(ultPonta.t) && Math.abs(ultPonta.y - b.cy) > .45 * S && Math.abs(ultPonta.x - b.cx) < .45 * S && b.x0 < k.x1 + 3 * S && b.x1 > k.x0 - 3 * S && b.cy > k.y0 - S && b.cy < k.y1 + .5 * S; };
  const desce = p => { if (ts.length) { const b = Rede.caixa(ts), S = dona(b)?.q.S || 9; if (p.y > b.y1 + 5 * S || p.y < b.y0 - 5 * S) converte(); } clearTimeout(relogio); solta1 = false; vivo = [p]; };
  const anda = p => { const u = vivo.at(-1); if (Math.hypot(p.x - u.x, p.y - u.y) > .4 / z) vivo.push(p); };
  function sobe(tipo) { const t = vivo; vivo = null; const b = Rede.caixa([t]), mini = b.w < 5 / z && b.h < 5 / z;
    if (mini && !ts.length) { const g = silabaEm(b.cx, b.cy); if (g) return opcoes(g); if (tipo === "pen") toqueDuplo({ x: b.cx, y: b.cy }, t); return; }
    // o corpinho do i e o pingo, feitos depressa, nao sao os dois toques da borracha: esses vem no mesmo ponto e longe da tinta
    const S0 = ancora?.ref.S || 9, noMeio = mini && (ts.some(x => { if (x === ultPonta?.t) return false; const c = Rede.caixa([x]); return Math.max(c.x0 - b.x1, b.x0 - c.x1) < 1.8 * S0 && Math.max(c.y0 - b.y1, b.y0 - c.y1) < 1.5 * S0; }) || !!ultPonta?.t && Math.abs(ultPonta.y - b.cy) > .3 * S0);
    if (mini && !noMeio) { if (tipo === "pen" && toqueDuplo({ x: b.cx, y: b.cy }, t)) return; } else ultPonta = null; if (!ts.length) { const d = dona(b); if (d) prende(d, b); } ts.push(t); if (remenda()) return; agenda(); barra(); }
  function silabaEm(x, y) { let m = null; for (const a of alvosBorracha(["letra"])) { const d = Math.max(0, a.x0 - x, x - a.x1) + Math.max(0, a.y0 - y, y - a.y1); if (d < 7 / z && (!m || d < m.d)) m = { ...a, d }; } return m; }

  // ---------- conversao ----------
  function converte() {
    clearTimeout(relogio); if (!ts.length || !P) return; if (soSinal(ts) && ferr !== "borracha") { const b = Rede.caixa(ts), d = dona(b); if (d && linhasDoVerso(d.l, d.q).some(k => k.x0 < b.cx && b.cy > k.y0 && b.cy < k.y1 + 2 * d.q.S)) return; } // arco ou hifen esperando a silaba seguinte
    let tinta = ts; ts = []; const livre = solta1; { const g = Rede.caixa(tinta.filter(t => t.length > 3)), S0 = dona(g)?.q.S || 9; tinta = tinta.filter(t => { const k = Rede.caixa([t]); return k.w + k.h > .3 * S0 || (k.cx > g.x0 - 2 * S0 && k.cx < g.x1 + 2 * S0); }); if (!tinta.length) { barra(); return; } } // pontinhos perdidos longe da letra
    const b = Rede.caixa(tinta), a = dona(b); if (!a) { barra(); return; }
    let lido = null; if (livre) { lido = Canto.ler(tinta); const j = julga(tinta, lido); if (j !== "letra") { devolve(tinta, j !== "nota"); return; } }
    const notas = notasDa(a.l, a.q); if (!notas.length) { avisar("Escreva a letra embaixo de notas: esta pauta ainda não tem nenhuma aqui."); ts = tinta; barra(); return; }
    let emenda = null; { const e = emendaCom(b, a, notas); if (e && !(lido || Canto.ler(tinta)).antes) emenda = e; }
    let vv = emenda ? emenda.verso : livre ? 1 : op.v; if (livre && !emenda) { const em = notas.filter(n => n.x > b.x0 - a.q.S && n.x < b.x1 + a.q.S); for (; vv < 6 && em.length; vv++) { if (em.filter(n => P.letra(n.id, vv)).length < em.length / 2) break; const f = linhasDoVerso(a.l, a.q).filter(k => k.verso === vv); if (!f.length || b.cy < Math.max(...f.map(k => k.y1)) + .15 * a.q.S) break; } } // embaixo de um verso pronto: e o verso seguinte
    if (emenda) { // le de novo a silaba inteira: a tinta guardada dela, no lugar em que esta impressa, com a que chegou agora
      const f = fala(emenda.id, vv), u = f?.un.at(-1), txt = P.letra(emenda.id, vv).split("‿"); emenda.antes = f ? f.un.slice(0, -1) : txt.slice(0, -1).map(t => ({ t })); emenda.tipo = P.tipoLetra(emenda.id, vv);
      emenda.prefixo = limpa(txt.at(-1)); if (u?.ts) { const k = Rede.caixa(u.ts), dx = Math.min(emenda.x1, b.x0 - .25 * a.q.S) - k.x1, dy = emenda.y0 + .8 * (emenda.y1 - emenda.y0) - k.y1; emenda.ts = u.ts.map(t => t.map(p => ({ ...p, x: p.x + dx, y: p.y + dy }))); } notas.splice(0, notas.findIndex(n => n.id === emenda.id)); }
    const prim = emenda ? notas[0] : notas.reduce((m, n) => Math.abs(n.x - b.x0 - a.q.S) < Math.abs(m.x - b.x0 - a.q.S) ? n : m), ant = emenda ? P.anteriorDaVoz(prim.id) : notas.filter(n => n.x < prim.x - 1).at(-1)?.id || P.anteriorDaVoz(prim.id), ab = ant && P.palavraAberta(ant, vv) || (aberta && aberta.v === vv && ant === aberta.id ? aberta : null);
    const pa = ant && P.letra(ant, vv) ? palavraEm(ant, vv) : null, antesDela = pa && P.anteriorDaVoz(pa.ini), ctx = !ant ? "^" : pa ? pa.t.toLowerCase() : null, ctx2 = antesDela && P.letra(antesDela, vv) ? palavraEm(antesDela, vv)?.t.toLowerCase() ?? null : null; // a palavra que ja estava escrita ajuda a ler a proxima
    const pre = emenda?.prefixo ? { prefixo: emenda.prefixo.toLowerCase() } : {}; let L = Canto.ler(tinta, { contexto: ctx, ...pre }), segue = false; if (ab) { const L2 = Canto.ler(tinta, { ...pre, contexto: ctx2, continua: ab.t.toLowerCase() + "-", obriga: !ab.incerta || L.antes === "-" }); if (L2.length && (!L.length || !ab.incerta || L.antes === "-" || L2.pontos > L.pontos)) { L = L2; segue = L2.segue || !ab.incerta; } }
    if (!segue && L.antes === "-" && ant && P.letra(ant, vv)) segue = true;
    if (!L.length && emenda) { L = Canto.ler(tinta); if (L.length) L[0].t = pre.prefixo + L[0].t.toLowerCase(); }
    if (!L.length) { avisar("Não consegui ler. Escreva de novo ou toque em Digitar."); pintar(); barra(); return; }
    diario.push({ letra: L.map(u => u.t + u.sep).join("|"), ts: tinta.map(t => t.map(p => [+p.x.toFixed(2), +p.y.toFixed(2)])) }); salvarDiario();
    const itens = []; let liga = segue; for (const u of L) { const uu = { t: u.t + u.v, outras: u.outras, ts: u.ts, duvida: u.duvida, nota: u.nota }, k = itens.at(-1); if (k && k.une) { k.un.push(uu); k.x1 = u.x1; k.x = (k.x0 + k.x1) / 2; k.une = u.sep === "‿"; k.sep = u.sep; } else itens.push({ un: [uu], x0: u.x0, x1: u.x1, x: (u.x0 + u.x1) / 2, une: u.sep === "‿", sep: u.sep }); }
    itens.forEach((k, i) => { const a = itens[i - 1]; if (a && !a.hifen && (a.sep === "-" || a.sep === "")) k.junto = .3; k.hifen = k.sep === "-" && L.some(u => u.hifen && u.x1 === k.x1); });
    if (emenda && itens.length) { const u = itens[0].un[0]; if (emenda.prefixo[0] !== emenda.prefixo[0].toLowerCase()) u.t = u.t[0].toUpperCase() + u.t.slice(1); u.ts = emenda.ts && u.ts ? [...emenda.ts, ...u.ts] : null; itens[0].un.unshift(...emenda.antes); if (emenda.tipo?.antes) liga = true; }
    if (!emenda && L.antes === "‿" && ant && P.letra(ant, vv)) { const k = itens.shift(), k0 = P.tipoLetra(ant, vv), dep = !itens.length ? k.sep === "-" && L.at(-1).hifen : k.sep === "-" || k.sep === "", t = P.letra(ant, vv) + "‿" + k.un.map(u => u.t).join("‿"), un = [...(fala(ant, vv)?.un || P.letra(ant, vv).split("‿").map(t => ({ t }))), ...k.un];
      mudou(() => P.porLetra(ant, vv, t, k0.antes ? (dep ? "middle" : "end") : dep ? "begin" : "single")); lidas.set(ch(ant, vv), { t, un, quando: Date.now() }); liga = dep; if (!itens.length) { aberta = null; pintar(); barra(); return; } } // o arco veio antes: junta com a silaba que ja estava escrita
    const depoisDe = !emenda && L.antes && ant ? notas.filter(n => n.x > (notas.find(m => m.id === ant)?.x ?? -1e9) + 1) : notas; if (depoisDe.length) notas.splice(0, notas.length, ...depoisDe);
    if (!emenda) { // a letra que ja estava pronta antes da tinta fica como esta: faltando nota, nada volta por cima dela
      const pronta = linhasDoVerso(a.l, a.q).filter(k => k.verso === vv), cx = new Map(pronta.map(k => [P.achar(k.id)?.e.els[0].getAttribute("id"), k])), coberta = k => itens.some(i => i.x0 < k.x1 - .2 * a.q.S && i.x1 > k.x0 + .2 * a.q.S); let ini = 0; notas.forEach((n, i) => { const k = cx.get(n.id); n.tem = !!k && !coberta(k); if (n.tem && (k.x0 + k.x1) / 2 < itens[0].x) ini = i + 1; }); if (ini && ini < notas.length) notas.splice(0, ini); else if (ini) { const n = P.seguinteLetra(notas.at(-1).id); if (n) notas.splice(0, notas.length, { id: n, x: itens[0].x, S: a.q.S }); } }
    const extra = [...notas]; for (let n = P.seguinteLetra(extra.at(-1).id), i = 1; n && i <= itens.length; n = P.seguinteLetra(n), i++) extra.push({ id: n, x: notas.at(-1).x + i * 5 * a.q.S, S: a.q.S });
    const em = L.em || 2 * a.q.S, bate = o => !!o && o.every((n, i) => { const g = itens.filter((_, k) => o[k] === n); return n.x > g[0].x0 - 1.6 * a.q.S && n.x < g.at(-1).x1 + 1.6 * a.q.S; }), sobra = []; let onde = casar(itens, extra, em, !!emenda);
    // quem usa hifens e escreveu "isso" sem nenhum, com cada pedaco certinho embaixo da sua nota, quer a palavra inteira numa nota so
    if (L.marcas && !bate(onde)) { const o = casar(itens, extra, em, !!emenda, true); if (bate(o)) onde = o; }
    while (itens.length && !onde) { sobra.unshift(itens.pop()); onde = casar(itens, extra, em, !!emenda); } if (!onde?.length) { pintar(); barra(); return; }
    if (sobra.length) { ts = tinta.filter(t => Rede.caixa([t]).cx > sobra[0].x0 - .05 * a.q.S); prende(a, Rede.caixa(ts.length ? ts : tinta)); avisar(`${sobra.length > 1 ? "Sobraram sílabas" : "Sobrou uma sílaba"} sem nota: ficou em azul. Escreva mais notas e toque em Pronto, ou una sílabas com o U.`); } // o que cabe entra; so a sobra espera
    for (let i = itens.length - 1; i > 0; i--) if (onde[i] === onde[i - 1]) { const k = itens[i - 1], n = itens[i], u = k.un.at(-1), v = n.un[0]; k.un.splice(-1, 1, { t: u.t + v.t, outras: [...(v.outras || []).slice(0, 4).map(o => u.t + o), ...(u.outras || []).slice(0, 3).map(o => o + v.t)], ts: u.ts && v.ts ? [...u.ts, ...v.ts] : null, duvida: u.duvida || v.duvida, nota: Math.min(u.nota ?? 1, v.nota ?? 1) }, ...n.un.slice(1)); k.sep = n.sep; k.x1 = n.x1; itens.splice(i, 1); onde.splice(i, 1); } // ficaram na mesma nota: uma silaba so
    const novos = [];
    const ult = L.at(-1), solto = ult.sep === "-" && !ult.hifen;
    itens.forEach((k, i) => { const fim = i === itens.length - 1, segueDepois = (k.sep === "-" || k.sep === "") && !(fim && solto); novos.push([onde[i].id, k.un.map(u => u.t).join("‿"), liga ? (segueDepois ? "middle" : "end") : segueDepois ? "begin" : "single", k.un]); liga = segueDepois; });
    mudou(() => P.editar(() => { if (segue && ant && !P.tipoLetra(ant, vv)?.depois) P.tipoLetra(ant, vv, { depois: true }); for (const [id, t, tipo] of novos) P.porLetra(id, vv, t, tipo); }));
    for (const [id, t, , un] of novos) lidas.set(ch(id, vv), { t, un, quando: Date.now() }); const f = novos.at(-1); aberta = solto || (!liga && f[1].length < 4 && !Canto.conhece(comeco(f[0], vv).replace(/-/g, ""))) ? { id: f[0], v: vv, t: comeco(f[0], vv), incerta: true } : null;
    pintar(); barra(); }
  const comeco = (id, v) => { let t = limpa(P.letra(id, v)).split("‿").at(-1), n = id; for (let i = 0; i < 9 && P.tipoLetra(n, v)?.antes && !P.letra(n, v).includes("‿"); i++) { n = P.anteriorDaVoz(n); if (!n || !P.letra(n, v)) break; t = P.letra(n, v).split("‿").at(-1) + "-" + t; } return t; };

  // ---------- corrigir tocando ----------
  const fala = (id, v) => { const l = lidas.get(ch(id, v)); return l && l.t === P.letra(id, v) ? l : null; };
  function opcoes(g) {
    const { id, verso: v } = g, t = P.letra(id, v); if (!t) return; const l = fala(id, v), partes = t.split("‿"), o = folha.getBoundingClientRect(), itens = [], tipo = P.tipoLetra(id, v), prox = proxima(id, v); sel = [id]; selB = null; marcar();
    partes.forEach((p, i) => (l?.un[i]?.outras || []).slice(0, partes.length > 1 ? 4 : 7).forEach(w => itens.push([partes.length > 1 ? partes.map((q, k) => k === i ? `<b>${esc(w)}</b>` : esc(q)).join("‿") : `<b>${esc(w)}</b>`, () => troca(id, v, partes.map((q, k) => k === i ? w + (/[.,]$/.exec(q)?.[0] || "") : q).join("‿"))])));
    const M = t[0] === t[0].toLowerCase() ? t[0].toUpperCase() + t.slice(1) : t[0].toLowerCase() + t.slice(1); if (M !== t) itens.push([`${t[0] === t[0].toLowerCase() ? "Maiúscula" : "Minúscula"}: <b>${esc(M)}</b>`, () => { const k = P.tipoLetra(id, v); mudou(() => P.porLetra(id, v, M, k.antes ? (k.depois ? "middle" : "end") : k.depois ? "begin" : "single")); if (l) lidas.set(ch(id, v), { ...l, t: M }); }]);
    itens.push(["Digitar…", () => { sel = [id]; letraMusica(v)(); }]);
    if (prox) itens.push([`Unir com “${esc(P.letra(prox, v))}” ‿`, () => une(id, prox, v)]); if (partes.length > 1) itens.push(["Separar em duas notas", () => separa(id, v)]);
    itens.push([tipo.depois ? "Tirar o hífen depois" : "Pôr hífen depois", () => mudou(() => P.editar(() => { P.tipoLetra(id, v, { depois: !tipo.depois }); if (prox) P.tipoLetra(prox, v, { antes: !tipo.depois }); }))]);
    itens.push(["Empurrar a letra para a direita →", () => empurra(id, v, 1)], ["← Puxar a letra para a esquerda", () => empurra(id, v, -1)], ["Apagar esta sílaba", () => { mudou(() => P.porLetra(id, v, "")); }]);
    menu(o.left + g.x0 * z, o.top + g.y1 * z, itens, esc(t)); }
  /** Correcao: guarda como a pessoa escreve cada letra e a palavra nova. */
  function aprende(l, texto) { const p = texto.split("‿"); if (!l || p.length !== l.un.length) return; let n = 0; p.forEach((w, i) => { const u = l.un[i]; w = limpa(w); if (!u.ts || !w || u.feito) return; const era = w === limpa(u.t); u.feito = true; const b = Rede.caixa(u.ts), e = Math.max(b.h, b.w * .4, 1) / 2, q = u.ts.map(t => t.map(p => ({ x: (p.x - b.cx) / e, y: (p.y - b.cy) / e }))); for (const x of Canto.alinhar(q, w)) { const c = "letra:" + x.c; if (era) { n += lembrarExemplo(c, x.ts, true); continue; } lembrarExemplo(c, x.ts); const g = cfg.meus.filter(y => y.c === c && !y.ok); if (g.length > 20) cfg.meus.splice(cfg.meus.indexOf(g[0]), 1); n++; } }); return n; }
  /** O que foi lido e ficou como estava tambem e memoria: as letras, a palavra e a palavra que veio antes. Nada que ainda esteja em duvida entra. */
  function confirma(espera = 40000) {
    if (!P) return 0; let n = 0; const t = Date.now(); for (const [k, l] of lidas) { if (l.visto || !l.quando || t - l.quando < espera) continue; l.visto = true; const i = k.lastIndexOf("|"), id = k.slice(0, i), v = +k.slice(i + 1); if (!P.achar(id) || fala(id, v) !== l) continue;
      let certa = true; for (const u of l.un) { if (u.duvida || !(u.nota > .45)) { certa = false; continue; } if (!u.ts || u.feito) continue; u.feito = true; const w = limpa(u.t), b = Rede.caixa(u.ts), e = Math.max(b.h, b.w * .4, 1) / 2; for (const x of Canto.alinhar(u.ts.map(t => t.map(p => ({ x: (p.x - b.cx) / e, y: (p.y - b.cy) / e }))), w)) n += lembrarExemplo("letra:" + x.c, x.ts, true); }
      if (certa) n += guardaPalavra(id, v, true); }
    if (n) { salvarCfg(); aprendeTudo(); Memoria.mudou(); } return n; }
  /** A palavra inteira (as silabas ligadas) em que esta a nota: {t, ini}. */
  function palavraEm(id, v) { let n = id; for (let i = 0; i < 9 && P.tipoLetra(n, v)?.antes; i++) { const a = P.anteriorDaVoz(n); if (!a || !P.letra(a, v)) break; n = a; } const ini = n; let w = P.letra(n, v).split("‿").at(n === id ? 0 : -1); for (let i = 0; i < 9 && P.tipoLetra(n, v)?.depois; i++) { n = P.seguinteLetra(n); if (!n || !P.letra(n, v)) return null; w += P.letra(n, v).split("‿")[0]; } return { t: limpa(w), ini }; }
  /** so: vale so palavra que o app ja conhece (ninguem conferiu a leitura). */
  function guardaPalavra(id, v, so) { const p = palavraEm(id, v), w = p?.t; if (!w || !/^[a-zà-ú]+$/i.test(w)) return 0; let n = 0; const boa = !so || cfg.palavras.includes(w) || Canto.existe(w);
    if (boa && w.length > 1 && !cfg.palavras.includes(w)) { cfg.palavras.push(w); if (cfg.palavras.length > 1500) cfg.palavras.shift(); n = 1; }
    const a = P.anteriorDaVoz(p.ini), b = boa && a && P.letra(a, v) && palavraEm(a, v)?.t; if (b && /^[a-zà-ú]+$/i.test(b)) { const k = (b + " " + w).toLowerCase(); if (!cfg.vizinhas.includes(k)) { cfg.vizinhas.push(k); if (cfg.vizinhas.length > 1500) cfg.vizinhas.shift(); n = 1; } } return n; }
  function corrigiu(id, v, antes, texto) { const l = antes; if (!l || !texto) return; const n = aprende(l, texto); if (!n) return; guardaPalavra(id, v); salvarCfg(); aprendeTudo(); Memoria.mudou(); avisar("Aprendi como você escreve essas letras."); }
  function troca(id, v, t) { const l = fala(id, v), k = P.tipoLetra(id, v); mudou(() => P.porLetra(id, v, t, k.antes ? (k.depois ? "middle" : "end") : k.depois ? "begin" : "single")); if (l) lidas.set(ch(id, v), { t, un: t.split("‿").map((w, i) => ({ ...l.un[i], t: w, duvida: false })) }); corrigiu(id, v, l, t); pintar(); }

  // ---------- unir, separar, empurrar ----------
  const proxima = (id, v) => { const n = P.seguinteLetra(id); return n && P.letra(n, v) ? n : null; };
  /** A nota e as seguintes que tem letra sem interrupcao. */
  const fila = (id, v) => { const r = []; for (let n = id; n && P.letra(n, v) && r.length < 2000; n = P.seguinteLetra(n)) r.push(n); return r; };
  const dado = (id, v) => { const k = P.tipoLetra(id, v); return { t: P.letra(id, v), tipo: k.antes ? (k.depois ? "middle" : "end") : k.depois ? "begin" : "single", l: lidas.get(ch(id, v)) }; };
  const grava = (id, v, d) => { P.porLetra(id, v, d?.t || "", d?.tipo); if (d?.l) lidas.set(ch(id, v), d.l); else lidas.delete(ch(id, v)); };
  function une(id, prox, v) { const a = dado(id, v), b = dado(prox, v), resto = fila(prox, v), D = resto.map(n => dado(n, v)), antes = /middle|end/.test(a.tipo), depois = /begin|middle/.test(b.tipo), t = a.t + "‿" + b.t, novo = { t, tipo: antes ? (depois ? "middle" : "end") : depois ? "begin" : "single", l: { t, un: [...(a.l?.un || a.t.split("‿").map(t => ({ t }))), ...(b.l?.un || b.t.split("‿").map(t => ({ t })))] } };
    mudou(() => P.editar(() => { grava(id, v, novo); resto.forEach((n, i) => grava(n, v, D[i + 1])); })); pintar(); }
  function separa(id, v) { const a = dado(id, v), p = a.t.split("‿"), resto = fila(id, v).slice(1), D = resto.map(n => dado(n, v)), n = P.seguinteLetra(id); if (!n) return avisar("Não há nota seguinte."); const livre = P.seguinteLetra(resto.at(-1) || id), t1 = p.slice(0, -1).join("‿"), un = a.l?.un || [], alvos = [...resto, livre].filter(Boolean); if (alvos.length <= D.length) return avisar("Não há nota livre depois da letra para abrir espaço.");
    const A = { t: t1, tipo: /middle|end/.test(a.tipo) ? "end" : "single", l: un.length ? { t: t1, un: un.slice(0, -1) } : null }, B = { t: p.at(-1), tipo: /begin|middle/.test(a.tipo) ? "begin" : "single", l: un.length ? { t: p.at(-1), un: un.slice(-1) } : null };
    mudou(() => P.editar(() => { grava(id, v, A); [B, ...D].forEach((d, i) => grava(alvos[i], v, d)); })); pintar(); }
  function empurra(id, v, d) { const f = fila(id, v), D = f.map(n => dado(n, v)); if (d > 0) { const livre = P.seguinteLetra(f.at(-1)); if (!livre) return avisar("Não há nota livre depois da letra."); const al = [...f.slice(1), livre]; mudou(() => P.editar(() => { grava(id, v, null); al.forEach((n, i) => grava(n, v, D[i])); })); } else { const a = P.anteriorDaVoz(id); if (!a) return avisar("Não há nota antes desta."); if (P.letra(a, v)) return avisar("A nota anterior já tem letra. Apague-a primeiro ou use Unir."); const al = [a, ...f]; mudou(() => P.editar(() => { al.forEach((n, i) => grava(n, v, D[i])); })); } pintar(); }

  // ---------- desenho e barra ----------
  function pinta(c) { if (!P) return; const r = t => { c.strokeStyle = c.fillStyle = COR.tinta; if (t.length < 3) { c.beginPath(); c.arc(t[0].x, t[0].y, 1.5, 0, 7); c.fill(); } for (let i = 1; i < t.length; i++) { c.lineWidth = 1 + 2 * (t[i].f || .4); c.beginPath(); c.moveTo(t[i - 1].x, t[i - 1].y); c.lineTo(t[i].x, t[i].y); c.stroke(); } }; ts.forEach(r); if (vivo) r(vivo);
    if ((ferr === "letra" || ferr === "lapis") && lidas.size) for (const a of alvosBorracha(["letra"])) { const l = fala(a.id, a.verso); if (l?.un.some(u => u.duvida)) { c.strokeStyle = COR.duvida; c.lineWidth = 2; c.beginPath(); c.moveTo(a.x0, a.y1 + 1); c.lineTo(a.x1, a.y1 + 1); c.stroke(); } } }
  function barra() { if (P) botaoPronto(); let e = $("#letrabar"); const liga = !!P && ferr === "letra"; if (!e) { if (!liga) return; e = document.createElement("div"); e.id = "letrabar"; e.className = "pbar"; e.setAttribute("role", "toolbar"); e.setAttribute("aria-label", "Letra da música"); $("#pinceis").after(e); e.addEventListener("click", clica); } e.hidden = !liga; if (!liga) return;
    e.innerHTML = `<div class="gr">Verso ${[1, 2, 3, 4].map(n => `<button data-v="${n}" class="${op.v === n ? "on" : ""}" aria-pressed="${op.v === n}">${n}</button>`).join("")}</div><small>Escreva embaixo das notas. <b>Hífen</b> separa sílabas; um <b>U</b> embaixo une duas na mesma nota. Toque numa sílaba para corrigir.</small><div class="gr"><button data-l="limpa" ${ts.length ? "" : "disabled"}>Limpar tinta</button><button data-l="conv" ${ts.length ? "" : "disabled"}>Converter já</button><button data-l="digita">Digitar</button><button data-l="fecha" class="forte">Pronto</button></div>`; }
  function clica(ev) { const b = ev.target.closest("button"); if (!b) return; const d = b.dataset; if (d.v) { converte(); op.v = +d.v; aberta = null; salvarCfg(); } else if (d.l === "limpa") { ts = []; clearTimeout(relogio); pintar(); } else if (d.l === "conv") converte(); else if (d.l === "digita") { converte(); if (!sel.length) return avisar("Toque numa sílaba ou nota com o dedo e escolha Digitar."); letraMusica(op.v)(); return; } else if (d.l === "fecha") { ferramenta("lapis"); return; } barra(); }
  const aprendeTudo = () => { Canto.ensinar(cfg.meus, cfg.palavras, cfg.vizinhas); Cifra.ensinar(cfg.meus); }; aprendeTudo();
  /** A borracha tambem apaga a tinta que ainda nao virou letra. */
  function apaga(p, R) { const n = ts.length; ts = ts.filter(t => !t.some((q, i) => { const a = t[i - 1] || q, L = Math.hypot(q.x - a.x, q.y - a.y), u = L ? Math.max(0, Math.min(1, ((p.x - a.x) * (q.x - a.x) + (p.y - a.y) * (q.y - a.y)) / L / L)) : 0; return Math.hypot(a.x + (q.x - a.x) * u - p.x, a.y + (q.y - a.y) * u - p.y) < R; })); return ts.length !== n; }
  return { pontoDoI, soNotas, confirma, quer, julga, remapeia, apaga, agenda, silabaEm, opcoes, tira: t => { ts = ts.filter(x => x !== t); }, volta: () => { if (!ts.length) return false; ts.pop(); agenda(); pintar(); barra(); return true; }, longe: p => { if (!ts.length) return false; const S = ancora?.ref.S || 9; return !perto({ x0: p.x, x1: p.x, cx: p.x, cy: p.y }, S, 12); }, get ancora() { return ancora; }, desce, anda, sobe, converte, pinta, barra, fala, corrigiu, aprendeTudo, larga: () => { vivo = null; }, get vivo() { return vivo; }, get tinta() { return ts; }, sai: () => { converte(); barra(); }, abriu: () => { ts = []; lidas.clear(); aberta = null; clearTimeout(relogio); barra(); } };
})();
/** Voz em que se escreve notas agora; com o compasso dela ja completo, volta a ser 0: ali um p e dinamica. */
Letras.voz = () => { const b = ativo || blocos.at(-1); if (!vi || !P || !b || b.m >= P.total) return vi; const { d, evs } = eventos(b.p, b.m, b.s, vi); return evs.reduce((s, e) => s + (P.ehVaga(e) ? 0 : e.dur), 0) >= d.len - 1 ? 0 : vi; };
