/* Ferramenta Letra: a caneta escreve a letra da musica embaixo das notas. canto.js le; aqui cada silaba vai para a sua nota.
   O arco em U (ou o botao Unir) junta silabas de palavras diferentes numa nota so. */
"use strict";
const LetraCaneta = (() => {
  const op = cfg.letra = { v: 1, ...(cfg.letra || {}) }; if (!Array.isArray(cfg.palavras)) cfg.palavras = [];
  let ts = [], vivo = null, relogio = 0, lidas = new Map(), aberta = null, ultimoX = null;
  const ch = (id, v = op.v) => id + "|" + v, limpa = s => s.replace(/[.,;:!?]+$/, "");
  const agenda = ms => { clearTimeout(relogio); relogio = ts.length ? setTimeout(() => { if (vivo) agenda(500); else converte(); }, ms || 1500) : 0; };

  /** Pauta dona da letra: a mais baixa que termina acima da escrita. */
  function dona(b) { let m = null; for (const l of linhas) { const top = l.div.offsetTop; if (b.cy < top - 300 || b.cy > top + l.div.offsetHeight + 400) continue; for (const q of geo(l).pautas) { const y = top + q.topo, x0 = l.div.offsetLeft + q.x0, x1 = l.div.offsetLeft + q.x1; if (y + 3.4 * q.S > b.cy) continue; const d = b.cy - y + .2 * Math.max(0, x0 - b.cx, b.cx - x1); if (!m || d < m.d) m = { d, l, q }; } } if (m) return m; const a = alvo(b.cx, b.cy); return a && { l: a.l, q: a.q }; }
  /** Notas que recebem letra na linha: sem pausas, sem notas ligadas da anterior, uma por acorde. */
  function notasDa(l, q) { const vistas = new Map(), dx = l.div.offsetLeft; for (const [id, d] of geo(l).notas) { if (d.pausa) continue; const a = P.achar(id); if (!a || a.e.pausa || a.p !== q.p || a.s !== q.s) continue; if (filhos(a.n, "grace").length || filhos(a.n, "tie").some(t => t.getAttribute("type") === "stop")) continue; const k = a.m + "," + a.t, u = vistas.get(k); if (!u || a.k < u.k) vistas.set(k, { id: a.e.els[0].getAttribute("id") || id, x: d.x + dx, m: a.m, t: a.t, k: a.k, S: q.S }); }
    const l0 = [...vistas.values()]; if (!l0.length) return l0; const voz = l0.reduce((s, n) => (s[n.k] = (s[n.k] || 0) + 1, s), {}), k = Object.entries(voz).sort((a, b) => b[1] - a[1])[0][0]; return l0.filter(n => String(n.k) === String(k)).sort((a, b) => a.x - b.x); }
  /** Cada item na sua nota, sempre da esquerda para a direita. Vale o passo entre as silabas, nao so o lugar: quem escreve maior do que o espaco
      das notas continua na nota seguinte. So pula uma nota quando ha um vao vazio em cima dela. em: tamanho da letra. */
  function casar(itens, notas, em) { const N = notas.length, M = Math.min(itens.length, N), S = notas[0].S, D = [], V = []; if (!M) return []; const fora = (i, j) => Math.min(.3, .15 * Math.abs(itens[i].x - notas[j].x) / S);
    const pulo = (i, a, b) => { let c = 0; const x0 = itens[i - 1].x1, x1 = itens[i].x0, g = (x1 - x0) / em; for (let k = a + 1; k < b; k++) c += notas[k].x > x0 && notas[k].x < x1 ? (g < 1.6 ? 1.5 : .2) : 6; return c; };
    for (let i = 0; i < M; i++) { D.push(Array(N).fill(1e9)); V.push(Array(N).fill(-1)); for (let j = i; j < N; j++) { if (!i) { D[0][j] = .8 * Math.min(Math.abs(itens[0].x - notas[j].x), Math.abs(itens[0].x0 + .4 * em - notas[j].x) + .2 * S) / S; continue; }
      for (let a = i - 1; a < j; a++) { const c = D[i - 1][a] + .5 * Math.abs(itens[i].x - itens[i - 1].x - notas[j].x + notas[a].x) / S + pulo(i, a, j) + fora(i, j); if (c < D[i][j]) { D[i][j] = c; V[i][j] = a; } } } }
    const r = []; let j = D[M - 1].indexOf(Math.min(...D[M - 1])); for (let i = M - 1; i >= 0; i--) { r[i] = notas[j]; j = V[i][j]; } return r; }

  // ---------- caneta ----------
  const desce = p => { if (ts.length) { const b = Rede.caixa(ts), S = dona(b)?.q.S || 9; if (p.y > b.y1 + 5 * S || p.y < b.y0 - 5 * S) converte(); } clearTimeout(relogio); vivo = [p]; };
  const anda = p => { const u = vivo.at(-1); if (Math.hypot(p.x - u.x, p.y - u.y) > .4 / z) vivo.push(p); };
  function sobe(tipo) { const t = vivo; vivo = null; const b = Rede.caixa([t]), mini = b.w < 5 / z && b.h < 5 / z;
    if (mini && !ts.length) { const g = silabaEm(b.cx, b.cy); if (g) return opcoes(g); if (tipo === "pen") toqueDuplo({ x: b.cx, y: b.cy }, t); return; }
    ultPonta = null; ts.push(t); agenda(); barra(); }
  function silabaEm(x, y) { let m = null; for (const a of alvosBorracha(["letra"])) { const d = Math.max(0, a.x0 - x, x - a.x1) + Math.max(0, a.y0 - y, y - a.y1); if (d < 7 / z && (!m || d < m.d)) m = { ...a, d }; } return m; }

  // ---------- conversao ----------
  function converte() {
    clearTimeout(relogio); if (!ts.length || !P) return; const tinta = ts; ts = []; const b = Rede.caixa(tinta), a = dona(b); if (!a) { barra(); return; }
    const notas = notasDa(a.l, a.q); if (!notas.length) { avisar("Escreva a letra embaixo de notas: esta pauta ainda não tem nenhuma aqui."); ts = tinta; barra(); return; }
    const vv = op.v, prim = notas.reduce((m, n) => Math.abs(n.x - b.x0 - a.q.S) < Math.abs(m.x - b.x0 - a.q.S) ? n : m), ant = notas.filter(n => n.x < prim.x - 1).at(-1)?.id || P.anteriorDaVoz(prim.id), ab = ant && P.palavraAberta(ant, vv) || (aberta && aberta.v === vv && ant === aberta.id ? aberta : null);
    let L = Canto.ler(tinta), segue = false; if (ab) { const L2 = Canto.ler(tinta, { continua: ab.t.toLowerCase() + "-", obriga: !ab.incerta }); if (L2.length && (!L.length || !ab.incerta || L2.pontos > L.pontos)) { L = L2; segue = L2.segue || !ab.incerta; } }
    if (!L.length) { avisar("Não consegui ler. Escreva de novo ou toque em Digitar."); pintar(); barra(); return; }
    const itens = []; let liga = segue; for (const u of L) { const uu = { t: u.t + u.v, outras: u.outras, ts: u.ts, duvida: u.duvida }, k = itens.at(-1); if (k && k.une) { k.un.push(uu); k.x1 = u.x1; k.x = (k.x0 + k.x1) / 2; k.une = u.sep === "‿"; k.sep = u.sep; } else itens.push({ un: [uu], x0: u.x0, x1: u.x1, x: (u.x0 + u.x1) / 2, une: u.sep === "‿", sep: u.sep }); }
    const extra = [...notas]; for (let n = P.seguinteLetra(extra.at(-1).id), i = 1; n && i <= itens.length; n = P.seguinteLetra(n), i++) extra.push({ id: n, x: notas.at(-1).x + i * 5 * a.q.S, S: a.q.S });
    const onde = itens.length > extra.length ? [] : casar(itens, extra, L.em || 2 * a.q.S), novos = []; if (!onde.length) { avisar("Há mais sílabas do que notas. Escreva mais notas ou una sílabas com o U."); ts = tinta; barra(); return; }
    const ult = L.at(-1), solto = ult.sep === "-" && !ult.hifen;
    itens.forEach((k, i) => { const fim = i === itens.length - 1, segueDepois = (k.sep === "-" || k.sep === "") && !(fim && solto); novos.push([onde[i].id, k.un.map(u => u.t).join("‿"), liga ? (segueDepois ? "middle" : "end") : segueDepois ? "begin" : "single", k.un]); liga = segueDepois; });
    mudou(() => P.editar(() => { if (segue && ab?.incerta) P.tipoLetra(ab.id, vv, { depois: true }); for (const [id, t, tipo] of novos) P.porLetra(id, vv, t, tipo); }));
    for (const [id, t, , un] of novos) lidas.set(ch(id, vv), { t, un }); const f = novos.at(-1); aberta = solto || (!liga && f[1].length < 4) ? { id: f[0], v: vv, t: comeco(f[0], vv), incerta: true } : null;
    pintar(); barra(); }
  const comeco = (id, v) => { let t = limpa(P.letra(id, v)).split("‿").at(-1), n = id; for (let i = 0; i < 9 && P.tipoLetra(n, v)?.antes && !P.letra(n, v).includes("‿"); i++) { n = P.anteriorDaVoz(n); if (!n || !P.letra(n, v)) break; t = P.letra(n, v).split("‿").at(-1) + "-" + t; } return t; };

  // ---------- corrigir tocando ----------
  const fala = (id, v) => { const l = lidas.get(ch(id, v)); return l && l.t === P.letra(id, v) ? l : null; };
  function opcoes(g) {
    const { id, verso: v } = g, t = P.letra(id, v); if (!t) return; const l = fala(id, v), partes = t.split("‿"), o = folha.getBoundingClientRect(), itens = [], tipo = P.tipoLetra(id, v), prox = proxima(id, v); sel = [id]; selB = null; marcar();
    partes.forEach((p, i) => (l?.un[i]?.outras || []).slice(0, partes.length > 1 ? 4 : 7).forEach(w => itens.push([partes.length > 1 ? partes.map((q, k) => k === i ? `<b>${esc(w)}</b>` : esc(q)).join("‿") : `<b>${esc(w)}</b>`, () => troca(id, v, partes.map((q, k) => k === i ? w + (/[.,]$/.exec(q)?.[0] || "") : q).join("‿"))])));
    itens.push(["Digitar…", () => { sel = [id]; letraMusica(v)(); }]);
    if (prox) itens.push([`Unir com “${esc(P.letra(prox, v))}” ‿`, () => une(id, prox, v)]); if (partes.length > 1) itens.push(["Separar em duas notas", () => separa(id, v)]);
    itens.push([tipo.depois ? "Tirar o hífen depois" : "Pôr hífen depois", () => mudou(() => P.editar(() => { P.tipoLetra(id, v, { depois: !tipo.depois }); if (prox) P.tipoLetra(prox, v, { antes: !tipo.depois }); }))]);
    itens.push(["Empurrar a letra para a direita →", () => empurra(id, v, 1)], ["← Puxar a letra para a esquerda", () => empurra(id, v, -1)], ["Apagar esta sílaba", () => { mudou(() => P.porLetra(id, v, "")); }]);
    menu(o.left + g.x0 * z, o.top + g.y1 * z, itens, esc(t)); }
  /** Correcao: guarda como a pessoa escreve cada letra e a palavra nova. */
  function aprende(l, texto) { const p = texto.split("‿"); if (!l || p.length !== l.un.length) return; let n = 0; p.forEach((w, i) => { const u = l.un[i]; w = limpa(w); if (!u.ts || !w || w === limpa(u.t) || u.feito) return; u.feito = true; const b = Rede.caixa(u.ts), e = Math.max(b.h, b.w * .4, 1) / 2, q = u.ts.map(t => t.map(p => ({ x: (p.x - b.cx) / e, y: (p.y - b.cy) / e }))); for (const x of Canto.alinhar(q, w)) { const c = "letra:" + x.c; lembrarExemplo(c, x.ts); const g = cfg.meus.filter(y => y.c === c); if (g.length > 12) cfg.meus.splice(cfg.meus.indexOf(g[0]), 1); n++; } }); return n; }
  function guardaPalavra(id, v) { let n = id; for (let i = 0; i < 9 && P.tipoLetra(n, v)?.antes; i++) { const a = P.anteriorDaVoz(n); if (!a || !P.letra(a, v)) break; n = a; } let w = P.letra(n, v).split("‿").at(n === id ? 0 : -1); for (let i = 0; i < 9 && P.tipoLetra(n, v)?.depois; i++) { n = P.seguinteLetra(n); if (!n || !P.letra(n, v)) break; w += P.letra(n, v).split("‿")[0]; } w = limpa(w); if (w.length > 1 && /^[a-zà-ú]+$/i.test(w) && !cfg.palavras.includes(w)) { cfg.palavras.push(w); if (cfg.palavras.length > 400) cfg.palavras.shift(); } }
  function corrigiu(id, v, antes, texto) { const l = antes; if (!l || !texto) return; const n = aprende(l, texto); if (!n) return; guardaPalavra(id, v); salvarCfg(); Canto.ensinar(cfg.meus, cfg.palavras); avisar("Aprendi como você escreve essas letras."); }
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
    if (ferr === "letra" && lidas.size) for (const a of alvosBorracha(["letra"])) { const l = fala(a.id, a.verso); if (l?.un.some(u => u.duvida)) { c.strokeStyle = COR.duvida; c.lineWidth = 2; c.beginPath(); c.moveTo(a.x0, a.y1 + 1); c.lineTo(a.x1, a.y1 + 1); c.stroke(); } } }
  function barra() { let e = $("#letrabar"); const liga = !!P && ferr === "letra"; if (!e) { if (!liga) return; e = document.createElement("div"); e.id = "letrabar"; e.className = "pbar"; e.setAttribute("role", "toolbar"); e.setAttribute("aria-label", "Letra da música"); $("#pinceis").after(e); e.addEventListener("click", clica); } e.hidden = !liga; if (!liga) return;
    e.innerHTML = `<div class="gr">Verso ${[1, 2, 3, 4].map(n => `<button data-v="${n}" class="${op.v === n ? "on" : ""}" aria-pressed="${op.v === n}">${n}</button>`).join("")}</div><small>Escreva embaixo das notas. <b>Hífen</b> separa sílabas; um <b>U</b> embaixo une duas na mesma nota. Toque numa sílaba para corrigir.</small><div class="gr"><button data-l="limpa" ${ts.length ? "" : "disabled"}>Limpar tinta</button><button data-l="conv" ${ts.length ? "" : "disabled"}>Converter já</button><button data-l="digita">Digitar</button><button data-l="fecha" class="forte">Pronto</button></div>`; }
  function clica(ev) { const b = ev.target.closest("button"); if (!b) return; const d = b.dataset; if (d.v) { converte(); op.v = +d.v; aberta = null; salvarCfg(); } else if (d.l === "limpa") { ts = []; clearTimeout(relogio); pintar(); } else if (d.l === "conv") converte(); else if (d.l === "digita") { converte(); if (!sel.length) return avisar("Toque numa sílaba ou nota com o dedo e escolha Digitar."); letraMusica(op.v)(); return; } else if (d.l === "fecha") { ferramenta("lapis"); return; } barra(); }
  const aprendeTudo = () => Canto.ensinar(cfg.meus, cfg.palavras); aprendeTudo();
  return { desce, anda, sobe, converte, pinta, barra, fala, corrigiu, aprendeTudo, larga: () => { vivo = null; }, get vivo() { return vivo; }, get tinta() { return ts; }, sai: () => { converte(); barra(); }, abriu: () => { ts = []; lidas.clear(); aberta = null; clearTimeout(relogio); barra(); } };
})();
