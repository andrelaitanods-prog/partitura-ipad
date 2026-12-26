/* Revisor: enquanto se escreve, marca quintas e oitavas paralelas, nota fora da extensao e salto dificil de cantar.
   A conta e toda refeita um instante depois de cada mudanca; so os compassos mexidos sao lidos de novo. */
"use strict";
const Revisor = (() => {
  const op = cfg.revisor = { ligado: true, par: true, ext: true, salto: true, limites: {}, ...(cfg.revisor || {}) };
  const NOMES = ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"], semi = a => a.oit * 12 + 12 + SEMITONS[a.grau] + (a.alter || 0), diat = a => a.oit * 7 + a.grau;
  const nomeNota = a => NOMES[a.grau] + ({ 1: "♯", "-1": "♭", 2: "𝄪", "-2": "𝄫" }[a.alter] || ""), nomeMidi = n => ["Dó", "Dó♯", "Ré", "Mi♭", "Mi", "Fá", "Fá♯", "Sol", "Lá♭", "Lá", "Si♭", "Si"][n % 12] + " (" + ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"][n % 12] + (Math.floor(n / 12) - 1) + ")";
  /* Extensoes em som real, do grave ao agudo (numero MIDI). O usuario pode mudar cada uma. */
  const VOZES = { S: [60, 81], M: [57, 79], A: [55, 74], T: [48, 69], R: [43, 66], B: [40, 62], X: [40, 81] };
  const INSTRS = [[/piccolo|flautim/, 74, 108], [/flauta doce|recorder|blockfl/, 0, 0], [/fl[aâ]ut|flute|fl[oö]te/, 60, 96], [/corne ingl|english horn|cor anglais/, 52, 81], [/obo/, 58, 91], [/clarone|bass clarinet|clarinete baixo/, 34, 82], [/clarin/, 50, 94], [/contrafagote|contrabassoon/, 22, 53], [/fagot|bassoon/, 34, 75], [/sax.*(sopran)/, 56, 88], [/sax.*(tenor)/, 44, 76], [/sax.*(bar[ií]t)/, 36, 69], [/sax/, 49, 81],
    [/trompa|french horn|horn in|^horns?\b/, 35, 77], [/trompete|trumpet|flugel/, 52, 82], [/trombone baixo|bass trombone/, 34, 70], [/trombon/, 40, 72], [/tuba/, 26, 65], [/euf[oô]ni|bombardino|euphon/, 34, 70], [/violoncel|cello/, 36, 84], [/contrabaix|contrabass|double bass/, 28, 67], [/viol[aã]o|guitar/, 40, 83], [/viola\b/, 48, 88], [/violin|violon\b/, 55, 100], [/harpa|harp\b/, 23, 103], [/piano|teclado|[oó]rg[aã]o|organ|cravo|harpsi/, 21, 108]];
  const CELLO = /violoncel|cello/i, CBASS = /contrabaix|contrabass|double bass/i; // o contrabaixo dobra o violoncelo por oficio
  const vocal = nome => { const n = nome.toLowerCase().trim(); if (/sax|clarin|flaut|flute|trombon|trompet|obo|viol|guit|el[eé]tric|contrabai|contrabass|double|drum|tuba/.test(n)) return null;
    return /mezzo/.test(n) ? "M" : /sopran|^s\.?( ?\d)?$/.test(n) ? "S" : /contralt|^altos?\b|^a\.?( ?\d)?$/.test(n) ? "A" : /tenor|^t\.?( ?\d)?$/.test(n) ? "T" : /bar[ií]tono|baritone/.test(n) ? "R" : /^baixos?( ?\d| ?i+)?$|^bass(es|o)?( ?\d| ?i+)?$|^b\.?( ?\d)?$/.test(n) ? "B" : /^(voz|vozes|canto|coro|voice|choir|vocal)/.test(n) ? "X" : null; };
  /** O que se sabe de uma pauta: se e cantada, a que familia pertence e qual a extensao de cada voz dela. */
  function quem(q) {
    const nomes = q.nome.split(/\n|\/|,| e | and /).map(x => x.trim()).filter(Boolean), v = vocal(q.nome) || (nomes.length > 1 && nomes.every(vocal) ? "X" : null), satb = q.n === 2 && /satb|s\.?a\.?t\.?b/i.test(q.nome) ? ["S", "A", "T", "B"].slice(q.s * 2 - 2, q.s * 2) : null;
    if (satb) return { canta: true, fam: "voz", lim: i => VOZES[satb[Math.min(1, i)]] };
    if (v) { const duas = nomes.length > 1 ? nomes.map(vocal) : null; return { canta: true, fam: "voz", lim: i => op.limites[q.nome] || VOZES[duas ? duas[Math.min(i, duas.length - 1)] : v] }; }
    const i = INSTRS.find(x => x[0].test(q.nome.toLowerCase())), l = op.limites[q.nome] || (i && i[1] ? [i[1], i[2]] : null); return { canta: false, fam: q.n > 1 ? "p" + q.p : "inst", lim: () => l };
  }
  const nomeDe = v => { const q = v.q, muitas = P.pautas.filter(x => x.nome === q.nome && x.p !== q.p).length; return q.nome.replace(/\n/g, " ") + (muitas ? " " + (q.p + 1) : "") + (q.n > 1 ? q.s === 1 ? ", mão direita" : ", mão esquerda" : "") + (v.i ? `, voz ${v.i + 1}` : ""); };

  // ---------- leitura, com memoria por compasso ----------
  const guardado = new WeakMap();
  function ler(p, m) {
    const c = P.comp[p][m], cr = P.estado(p, m).cromatico || 0, sig = cr + "|" + c.getElementsByTagName("chord").length + "|" + c.getElementsByTagName("tie").length + "|" + c.textContent; let g = guardado.get(c); if (g?.sig === sig && g.ids === c.querySelector("note")?.getAttribute("id")) return g.d;
    const d = P.ler(p, m), vs = []; for (const [k, v] of d.vozes) { const evs = v.evs.map(e => ({ t: e.t, dur: e.dur, ns: e.pausa ? [] : e.els.map(n => { let a = P.altura(n); if (!a || a.unp) return null; if (cr) a = Cifra.desce(a, -cr); return { id: n.getAttribute("id"), a, s: semi(a), d: diat(a) }; }).filter(Boolean).sort((x, y) => y.s - x.s) })); if (evs.some(e => e.ns.length)) vs.push({ k, s: v.s, i: P.pautas.find(x => x.p === p).n === 1 ? +k - 1 : (+k - 1) % 4, evs }); }
    const r = { vs, len: d.len, letra: !!c.getElementsByTagName("lyric").length }; guardado.set(c, { sig, ids: c.querySelector("note")?.getAttribute("id"), d: r }); return r;
  }

  // ---------- regras ----------
  const QUAL = [[0, 1], [1, 2], [3, 4], [5, 5], [7, 7], [8, 9], [10, 11]];
  /** Nome do intervalo quando e dificil de cantar; vazio quando nao e. */
  function dificil(d, s) {
    if (d < 0 || (d === 0 && s < 0)) { d = -d; s = -s; } if (d === 0) return ""; if (d > 7) return "maior que uma oitava"; if (d === 7) return s === 12 ? "" : "oitava alterada"; const [a, b] = QUAL[d], n = ["", "segunda", "terça", "quarta", "quinta", "sexta", "sétima"][d];
    if (d === 6) return s === 11 ? "sétima maior" : s === 10 ? "sétima menor" : s < 10 ? "sétima diminuta" : "sétima aumentada"; return s > b ? n + " aumentada" : s < a ? n + " diminuta" : ""; }
  const liga = (a, b) => a.length === b.length ? b.map((n, i) => [a[i], n, i]) : !a.length || !b.length ? [] : [[a[0], b[0], 0], ...(a.length > 1 && b.length > 1 ? [[a.at(-1), b.at(-1), 9]] : [])];
  function revisar(dados) {
    const achados = [], ant = new Map(), series = new Map(), qs = P.pautas.map(q => ({ q, ...quem(q) })), letra = P.partes.map((_, p) => dados[p].some(d => d.letra)); let base = 0;
    const poe = f => { f.chave = [f.tipo, f.m, Math.round(f.t), ...f.ns.map(n => n.s)].join("|"); achados.push(f); };
    for (let m = 0; m < P.total; m++) {
      const ataques = new Map(); let len = 0;
      for (let p = 0; p < P.partes.length; p++) { const c = dados[p][m]; len = Math.max(len, c.len); for (const v of c.vs) { const q = qs.find(x => x.q.p === p && x.q.s === v.s); if (!q) continue; for (const e of v.evs) if (e.ns.length) { const k = p + "|" + v.s + "|" + v.i; let l = ataques.get(Math.round(e.t)); if (!l) ataques.set(Math.round(e.t), l = []); l.push({ k, q: q.q, i: v.i, fam: q.fam, canta: q.canta || letra[p] && q.q.n === 1, lim: q.lim(v.i), e }); } } }
      for (const t of [...ataques.keys()].sort((a, b) => a - b)) {
        const move = [];
        for (const v of ataques.get(t)) {
          const a = ant.get(v.k), junto = a && Math.abs(a.fim - (base + t)) < 2, pares = junto ? liga(a.ns, v.e.ns) : [];
          for (const [x, y, r] of pares) move.push({ v, r, x, y });
          if (op.ext && v.lim) for (const n of v.e.ns) if (n.s < v.lim[0] || n.s > v.lim[1]) { const baixo = n.s < v.lim[0]; if (pares.some(([x, y]) => y === n && x.s === n.s)) continue; poe({ tipo: "ext", m, t, ns: [n], baixo, txt: `${nomeNota(n.a)} ${baixo ? "grave" : "agudo"} demais para ${nomeDe(v)}. ${baixo ? "A nota mais grave" : "A mais aguda"} é ${nomeMidi(baixo ? v.lim[0] : v.lim[1])}.`, curto: baixo ? "↓" : "↑" }); }
          let passo = null;
          if (v.canta) for (const [x, y, r] of pares) { if (r) continue; const dd = y.d - x.d, ds = y.s - x.s; passo = { x, dd, ds }; if (!op.salto) continue;
            const ruim = dificil(dd, ds); if (ruim) poe({ tipo: "salto", m, t, ns: [x, y], txt: `Salto difícil em ${nomeDe(v)}: ${ruim}.`, curto: Math.abs(dd) > 7 ? ">8ª" : Math.abs(dd) + 1 + "ª" });
            else if (a.passo && Math.abs(dd) > 1 && Math.abs(a.passo.dd) > 1 && Math.sign(dd) === Math.sign(a.passo.dd)) { const D = dd + a.passo.dd, s = ds + a.passo.ds, r2 = Math.abs(D) >= 6 && dificil(D, s); if (r2) poe({ tipo: "salto", m, t, ns: [a.passo.x, x, y], txt: `Dois saltos seguidos para o mesmo lado em ${nomeDe(v)}: somam ${/oitava$/.test(r2) ? "mais que uma oitava" : "uma " + r2}.`, curto: "2×" }); } }
          ant.set(v.k, { ns: v.e.ns, fim: base + t + v.e.dur, passo });
        }
        if (op.par) for (let i = 0; i < move.length; i++) for (let j = i + 1; j < move.length; j++) {
          let a = move[i], b = move[j]; if (a.v.fam !== b.v.fam || CELLO.test(a.v.q.nome) && CBASS.test(b.v.q.nome) || CBASS.test(a.v.q.nome) && CELLO.test(b.v.q.nome)) continue; if (a.y.s < b.y.s) [a, b] = [b, a]; const k = a.v.k < b.v.k || a.v.k === b.v.k && a.r < b.r ? a.v.k + ":" + a.r + "/" + b.v.k + ":" + b.r : b.v.k + ":" + b.r + "/" + a.v.k + ":" + a.r;
          const tipo = (x, y) => { const s = Math.abs(x.s - y.s), d = Math.abs(x.d - y.d); return s % 12 === 0 && d % 7 === 0 ? 8 : s % 12 === 7 && d % 7 === 4 ? 5 : 0; }, i0 = tipo(a.x, b.x), i1 = tipo(a.y, b.y); let serie = series.get(k);
          if (i0 !== 8 || i1 !== 8) { serie = null; series.delete(k); } if (!i1 || i0 !== i1) continue; const da = a.y.s - a.x.s, db = b.y.s - b.x.s; if (!da || !db || Math.sign(da) !== Math.sign(db)) continue;
          const uni = i1 === 8 && a.y.s === b.y.s && a.x.s === b.x.s, f = { tipo: "par", m, t, ns: [a.x, a.y, b.x, b.y], abs: base + t, int: i1, curto: i1 === 5 ? "5ª" : uni ? "1ª" : "8ª", txt: `${i1 === 5 ? "Quintas paralelas" : uni ? "Uníssonos paralelos" : "Oitavas paralelas"} entre ${nomeDe(b.v)}${b.v.k === a.v.k ? " (nota de baixo)" : ""} e ${nomeDe(a.v)}${b.v.k === a.v.k ? " (nota de cima)" : ""}.` };
          if (i1 === 8) { if (!serie) series.set(k, serie = { n: 0 }); serie.n++; f.serie = serie; } poe(f);
        }
      }
      base += len;
    }
    // tres ou mais seguidas em oitava ou unissono: e dobramento de proposito, nao erro. E a mesma dupla dobrada por outro instrumento aparece uma vez so
    const vistos = new Set(); return achados.filter(f => { if (f.serie?.n >= 3) return false; if (f.tipo === "par") { const c = [f.abs, f.int, f.ns[1].s % 12, f.ns[3].s % 12, f.ns[0].s % 12].join("|"); if (vistos.has(c)) return false; vistos.add(c); } return !(reg?.ignora || []).includes(f.chave); });
  }

  // ---------- quando rodar ----------
  let lista = [], antes = null, rel = 0, vez = 0, aberto = false, novo = null, relNovo = 0;
  async function roda() {
    const eu = ++vez, dono = P; if (!P || !op.ligado) { lista = []; antes = null; mostra(); pintar(); return; }
    const dados = P.partes.map(() => []); let t0 = performance.now(); // partitura grande: le aos poucos, sem travar a caneta
    for (let m = 0; m < P.total; m++) { for (let p = 0; p < P.partes.length; p++) dados[p].push(ler(p, m)); if (performance.now() - t0 > 14) { await new Promise(r => setTimeout(r)); if (eu !== vez || P !== dono) return; t0 = performance.now(); } }
    if (dados.some(d => d.length !== P.total)) return; lista = revisar(dados); const ch = new Set(lista.map(f => f.chave)), n = antes && lista.filter(f => !antes.has(f.chave)); antes = ch;
    if (n?.length && n.length < 6) { novo = n[0]; clearTimeout(relNovo); relNovo = setTimeout(() => { novo = null; mostra(); }, 6000); } else if (novo && !ch.has(novo.chave)) novo = null; mostra(); pintar();
  }
  const mexeu = () => { clearTimeout(rel); rel = setTimeout(() => roda().catch(console.warn), 220); };

  // ---------- na partitura ----------
  let marcas = []; const CORES = { par: "#cf2222", ext: "#b45f06", salto: "#7a2ea0" };
  function pinta(c) {
    marcas = []; if (!op.ligado || !lista.length || !P) return; const topo = area.scrollTop / z - 300, fim = (area.scrollTop + area.clientHeight) / z + 300, on = new Map();
    const onde = (id, m) => { for (const k of [m, m - 1, m - 2]) { const l = k >= 0 && linhaDe(k); if (!l || !l.feita || l.div.offsetTop > fim || l.div.offsetTop + l.div.offsetHeight < topo) continue; if (!on.has(l)) on.set(l, geo(l)); const n = on.get(l).notas.get(id); if (n) return { x: l.div.offsetLeft + n.x, y: l.div.offsetTop + n.y, l, S: on.get(l).pautas[0]?.S || 9 }; } return null; };
    c.save(); c.lineCap = "round"; const usados = [];
    for (const f of lista) {
      const ps = f.ns.map(n => onde(n.id, f.m)), ult = ps.at(-1); if (!ult) continue; const S = ult.S, cor = CORES[f.tipo]; c.strokeStyle = c.fillStyle = cor; let x, y;
      if (f.tipo === "ext") { c.lineWidth = S * .2; c.beginPath(); c.ellipse(ult.x, ult.y, S * 1.05, S * .85, 0, 0, 7); c.stroke(); x = ult.x + S * 2; y = ult.y; }
      else { c.globalAlpha = .75; c.lineWidth = S * .22; if (f.tipo === "salto") c.setLineDash([S * .5, S * .5]); const pares = f.tipo === "par" ? [[ps[0], ps[1]], [ps[2], ps[3]]] : ps.slice(1).map((b, i) => [ps[i], b]);
        for (const [a, b] of pares) { if (!b) continue; const de = a && a.l === b.l ? a : { x: b.x - S * 3, y: b.y }; c.beginPath(); c.moveTo(de.x, de.y); c.lineTo(b.x, b.y); c.stroke(); } c.setLineDash([]); c.globalAlpha = 1;
        const a = ps[0]?.l === ult.l ? ps[0] : { x: ult.x - S * 3 }; x = (a.x + ult.x) / 2; const ys = ps.filter(p => p && p.l === ult.l).map(p => p.y); y = f.tipo === "par" ? (Math.min(...ys) + Math.max(...ys)) / 2 : Math.min(...ys) - S * 2.2; }
      const r = Math.max(S * 1.05, 8.5 / z), larg = r * (f.curto.length > 2 ? 1.45 : 1.15); for (let v = 0; v < 6 && usados.some(u => Math.abs(u.x - x) < larg * 1.9 && Math.abs(u.y - y) < r * 1.9); v++) y -= r * 2; usados.push({ x, y });
      c.beginPath(); c.ellipse(x, y, larg, r, 0, 0, 7); c.fill(); c.fillStyle = "#fff"; c.font = `700 ${r * 1.15}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(f.curto, x, y + r * .06); marcas.push({ x, y, f });
    }
    c.restore();
  }
  /** Toque do dedo numa marca: explica e deixa ignorar. */
  function toca(p, cx, cy) { let m = null; for (const k of marcas) { const d = Math.hypot(k.x - p.x, k.y - p.y) * z; if (d < 20 && (!m || d < m.d)) m = { ...k, d }; } if (!m) return false; opcoes(m.f, cx, cy); return true; }
  const TIPO = { par: "quintas e oitavas", ext: "extensão", salto: "saltos" };
  function opcoes(f, x, y) { menu(x, y, [["Ignorar este aviso", () => { (reg.ignora ||= []).push(f.chave); guardarLogo(); roda(); }], [`Não avisar mais sobre ${TIPO[f.tipo]}`, () => { op[f.tipo] = false; salvarCfg(); roda(); }], ...(f.tipo === "ext" ? [["Mudar as extensões…", extensoes]] : []), ["Ver a lista", () => { aberto = true; mostra(); }]], `Compasso ${f.m + 1}: ${esc(f.txt)}`); }
  function vai(f) {
    const l = linhaDe(f.m); if (!l) return; if (!l.feita) desenhar(l); const q = geo(l).pautas.filter(x => x.m === f.m), n = f.ns.map(n => geo(l).notas.get(n.id)).filter(Boolean), y = n.length ? Math.min(...n.map(n => n.y0)) : q[0]?.topo || 0;
    area.scrollTop = (l.div.offsetTop + y) * z - area.clientHeight * .35; if (q[0]) area.scrollLeft = Math.max(0, (l.div.offsetLeft + q[0].x0) * z - area.clientWidth * .3); if (!n.length) return pintar(); const S = q[0]?.S || 9, x0 = Math.min(...n.map(n => n.x0)) - S, x1 = Math.max(...n.map(n => n.x1)) + S, y1 = Math.max(...n.map(n => n.y1)) + S;
    const d = document.createElement("div"); d.className = "pisca"; Object.assign(d.style, { left: l.div.offsetLeft + x0 + "px", top: l.div.offsetTop + y - S + "px", width: x1 - x0 + "px", height: y1 - y + S + "px" }); folha.append(d); setTimeout(() => d.remove(), 1900); pintar();
  }

  // ---------- botao e lista ----------
  const el = document.createElement("section"); el.id = "revisor"; el.setAttribute("aria-label", "Revisor"); $("#aviso").before(el); let mostrados = 60;
  function mostra() {
    el.hidden = !P || !op.ligado || !lista.length && !aberto; if (el.hidden) return; const c = `<button class="pilula" data-r="abre" aria-expanded="${aberto}"><b>${lista.length}</b> ${lista.length === 1 ? "aviso" : "avisos"}</button>`;
    if (!aberto) { el.innerHTML = (novo ? `<button class="novo ${novo.tipo}" data-r="novo"><b>${esc(novo.txt)}</b> <span>compasso ${novo.m + 1}</span></button>` : "") + c; return; }
    const y = el.querySelector(".avisos")?.scrollTop || 0; el.innerHTML = `<div class="quadro"><header><b>Revisor</b><button data-r="abre" aria-label="Fechar a lista">✕</button></header><div class="tipos">${[["par", "Quintas e oitavas"], ["ext", "Extensão"], ["salto", "Saltos"]].map(([k, n]) => `<label class="${k}"><input type="checkbox" data-t="${k}" ${op[k] ? "checked" : ""}> ${n}</label>`).join("")}</div>
      <div class="avisos">${lista.slice(0, mostrados).map((f, i) => `<button data-i="${i}"><i class="${f.tipo}">${f.curto}</i><span>${esc(f.txt)}</span><small>c. ${f.m + 1}</small></button>`).join("") || "<p>Nenhum problema encontrado.</p>"}${lista.length > mostrados ? `<button data-r="mais">Mostrar mais ${lista.length - mostrados}</button>` : ""}</div>
      <footer><button data-r="ext">Extensões…</button>${reg?.ignora?.length ? `<button data-r="volta">Voltar a mostrar ${reg.ignora.length} ignorado${reg.ignora.length > 1 ? "s" : ""}</button>` : ""}<button data-r="desliga">Desligar</button></footer></div>`; const a = el.querySelector(".avisos"); a.scrollTop = y;
  }
  const liga2 = v => { op.ligado = v; aberto = v; salvarCfg(); antes = null; roda(); if (!v) { mostra(); avisar("Revisor desligado. Para ligar: aba Revisão, botão Revisor.", 3500); } };
  el.addEventListener("click", e => { const b = e.target.closest("[data-r],[data-i]"); if (!b) return; if (b.dataset.i) return vai(lista[+b.dataset.i]);
    ({ abre: () => { aberto = !aberto; novo = null; mostrados = 60; mostra(); }, novo: () => { const f = novo; novo = null; mostra(); if (f) vai(f); }, mais: () => { mostrados += 200; mostra(); }, ext: extensoes, volta: () => { reg.ignora = []; guardarLogo(); roda(); }, desliga: () => liga2(false) })[b.dataset.r]?.(); });
  el.addEventListener("change", e => { const k = e.target.dataset.t; if (k) { op[k] = e.target.checked; salvarCfg(); roda(); } });
  function extensoes() {
    const qs = [...new Map(P.pautas.map(q => [q.nome, q])).values()], ops = v => Array.from({ length: 88 }, (_, i) => `<option value="${i + 21}" ${i + 21 === v ? "selected" : ""}>${nomeMidi(i + 21)}</option>`).join("");
    janela(`<h2>Extensões</h2><p>Notas fora destes limites recebem um aviso. Valem para todas as partituras.</p>${qs.map((q, i) => { const l = quem(q).lim(0) || [21, 108]; return `<label>${esc(q.nome)}<span class="par"><select id="ex${i}a">${ops(l[0])}</select> até <select id="ex${i}b">${ops(l[1])}</select></span></label>`; }).join("")}<div class="fim"><button data-x="padrao">Voltar ao padrão</button><button data-x="fechar">Cancelar</button><button class="forte" data-x="ok">Guardar</button></div>`, {
      padrao: () => { for (const q of qs) delete op.limites[q.nome]; salvarCfg(); dlg.close(); roda(); }, ok: () => { qs.forEach((q, i) => { const a = +$(`#ex${i}a`).value, b = +$(`#ex${i}b`).value, l = quem(q).lim(0) || [21, 108]; if (a !== l[0] || b !== l[1]) op.limites[q.nome] = [Math.min(a, b), Math.max(a, b)]; }); salvarCfg(); dlg.close(); roda(); } });
  }
  return { mexeu, pinta, toca, roda, extensoes, abriu() { antes = null; novo = null; lista = []; aberto = false; mostrados = 60; mostra(); mexeu(); }, botao() { if (!op.ligado) return liga2(true); aberto = !aberto; mostra(); }, get lista() { return lista; }, get marcas() { return marcas; }, op, vai, dificil };
})();
CMD["x:revisor"] = () => Revisor.botao(); CMD["x:extensoes"] = () => Revisor.extensoes();
