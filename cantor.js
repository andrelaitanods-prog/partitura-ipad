/* Cantar a letra: tira da partitura as frases de cada voz (silabas, alturas, duracoes, dinamicas), pede ao trabalhador que as cante e toca no tempo certo.
   Voz: banco de silabas gravado com a CHiAKi (DiffSinger). Pronuncia: norma PB Cantado (norma.js). */
"use strict";
const Cantor = (() => {
  const op = cfg.canto = { ligado: false, coro: 1, verso: 1, vozes: {}, ...(cfg.canto || {}) }, TIPOS_V = { S: ["Soprano", "f", 1, -.4], A: ["Contralto", "f", .975, -.15], T: ["Tenor", "m", 1, .15], B: ["Baixo", "m", .97, .4] };
  const letraDe = n => { const ls = filhos(n, "lyric"), l = ls.find(x => (x.getAttribute("number") || "1") === String(op.verso)) || (op.verso > 1 ? ls.find(x => (x.getAttribute("number") || "1") === "1") : null); if (!l) return null; let t = ""; const sy = []; for (const c of l.children) { if (c.localName === "text") t += c.textContent; else if (c.localName === "elision") t += "_"; else if (c.localName === "syllabic") sy.push(c.textContent.trim()); } t = t.replace(/‿/g, "_"); if (!Norma.limpa(t)) return null; const an = /middle|end/.test(sy[0] || ""), de = /begin|middle/.test(sy.at(-1) || ""); return { t, s: an && de ? "middle" : an ? "end" : de ? "begin" : "single", an, de }; };
  const temLetra = () => !!P && [...P.doc.getElementsByTagName("lyric")].some(l => l.getElementsByTagName("text").length);
  const versos = () => Math.max(1, ...[...P.doc.getElementsByTagName("lyric")].map(l => +l.getAttribute("number") || 1));
  const nomeVoz = q => { const n = q.nome.toLowerCase().trim(); return /sax|clarin|flaut|trombon|trompet|contrabai|viol|guit|el[eé]tric/.test(n) ? "" : /mezzo|sopran|^s\.?( ?\d)?$|menin|criança/.test(n) ? "S" : /contralt|^altos?\b|^a\.?( ?\d)?$/.test(n) ? "A" : /tenor|^t\.?( ?\d)?$/.test(n) ? "T" : /bar[ií]tono|^baixos?\b|^bass|^b\.?( ?\d)?$/.test(n) ? "B" : ""; };
  /** Linhas cantadas de toda a partitura: [{p, voz, evs: [{t0, d (em tempos do arquivo), midi, els, sil, ...}]}] */
  function linhas_() {
    const r = [], ini = []; let s = 0; for (let m = 0; m < P.total; m++) { ini.push(s); s += P.ler(0, m).len; } const como = Sons.interprete();
    P.partes.forEach((_, p) => { const L = new Map(), abertas = new Map(); for (let m = 0; m < P.total; m++) { const d = P.ler(p, m), tr = P.estado(p, m).cromatico || 0; for (const [k, v] of d.vozes) for (const e of v.evs) { if (e.pausa) continue; const q = P.pautas.find(x => x.p === p && x.s === v.s), sil = e.els.map(letraDe).find(Boolean) || null, max = e.els.length, dur = e.dur, x = como(p, m, e, e.els[0], dur);
        const ns = e.els.map(n => ({ n, h: P.altura(n) })).filter(x => x.h && !x.h.unp).map(x => ({ ...x, midi: midiDe(x.h, tr) })).sort((a, b) => b.midi - a.midi); ns.forEach((n, i) => { const id = k + "|" + i; let l = L.get(id); if (!l) L.set(id, l = { p, q, k, i, evs: [] }); const t0 = ini[m] + e.t, ult = l.evs.at(-1);
          if (ult && filhos(n.n, "tie").some(t => t.getAttribute("type") === "stop") && ult.midi === n.midi && Math.abs(ult.t0 + ult.d - t0) < 2) { ult.d += dur; ult.els.push(n.n); ult.n1 = x.n1; return; } l.evs.push({ t0, d: dur, midi: n.midi, els: [n.n], sil, m, n0: Math.min(1.1, x.n0 * x.acento), n1: x.n1, art: x.art }); }); } }
      r.push(...L.values()); });
    return { linhas: r.filter(l => l.evs.length), ini, fim: s };
  }
  /** Junta silabas e notas em frases. Voz de coro sem letra acompanha as silabas da voz que tem. */
  function frases() {
    const { linhas, ini } = linhas_(), dona = linhas.filter(l => l.evs.some(e => e.sil)), r = [];
    for (const l of dona) { const S = l.evs.filter(e => e.sil), v = S.map((e, i) => ({ t: e.sil.t, s: e.sil.s, ac: i > 0 && (/[,.;:!?]["”»]?$/.test(S[i - 1].sil.t) || S[i - 1].t0 + S[i - 1].d < l.evs[l.evs.indexOf(e)].t0 - 2 && l.evs.indexOf(e) > 0 && l.evs[l.evs.indexOf(e) - 1].t0 + l.evs[l.evs.indexOf(e) - 1].d < e.t0 - 2) })); Norma.verso(v).forEach((f, i) => { if (f) S[i].fon = f; S[i].resp = v[i].ac; }); }
    for (const l of linhas) {
      let fonte = l; const tipo = op.vozes[l.q.nome] || nomeVoz(l.q); if (tipo === "-") continue; if (!dona.includes(l)) { if (l.i) fonte = dona.find(d => d.p === l.p && d.k === l.k && d.i === 0); else fonte = null; fonte ||= dona.find(d => d.p === l.p && d.q.s === l.q.s) || (tipo ? dona.find(d => Math.abs(d.p - l.p) === 1) || dona[0] : null); if (!fonte) continue; const em = new Map(fonte.evs.filter(e => e.fon).map(e => [Math.round(e.t0), e])); for (const e of l.evs) { const x = em.get(Math.round(e.t0)); if (x) { e.fon = x.fon; e.resp = x.resp; e.pt = x.sil?.t; } else { const a = fonte.evs.filter(y => y.fon && y.t0 < e.t0).at(-1); e.vem = a?.fon; } } }
      const med = l.evs.reduce((a, e) => a + e.midi, 0) / l.evs.length, voz = tipo || (med >= 66 ? "S" : med >= 59 ? "A" : med >= 53 ? "T" : "B"); let f = null; const fecha = () => { if (f?.sil.length) r.push(f); f = null; };
      l.evs.forEach((e, i) => { const ant = l.evs[i - 1], cola = ant && Math.abs(ant.t0 + ant.d - e.t0) < 2; if (!cola) fecha(); if (!f) { if (!e.fon && !e.vem && !(l === fonte)) return; if (!e.fon && l === fonte && !(l.evs.slice(0, i).some(x => x.fon) && cola)) return; f = { p: l.p, voz, sil: [], t0: e.t0 }; }
        if (e.fon || !f.sil.length) { const fo = e.fon || { o: [], n: [(e.vem || l.evs.slice(0, i).filter(x => x.fon).at(-1)?.fon)?.n[0] || "a"], f: 0 }; f.sil.push({ o: fo.o, n: fo.n, f: fo.f, pt: e.sil?.t || e.pt || "", notas: [] }); if (e.resp && f.sil.length > 1) f.sil.at(-2).resp = true; } f.sil.at(-1).notas.push(e); }); fecha();
    }
    return { frases: r, ini };
  }
  /** Do tempo da partitura para segundos, com as mudancas de andamento. seg0: segundos por unidade no comeco. */
  function relogio(m0) { const em = m => +P.comp[0][m].querySelector("sound[tempo]")?.getAttribute("tempo") || 0; let b = 0; for (let m = m0; m >= 0 && !b; m--) b = em(m); let seg = 60 / (b || 100) / P.D, t = 0, u = 0; const l = []; for (let m = 0; m < P.total; m++) { const len = P.ler(0, m).len; if (m >= m0) { const n = em(m); if (n) seg = 60 / n / P.D; l.push([u, t, seg]); t += len * seg; } u += len; } return x => { let k = 0; while (k + 1 < l.length && l[k + 1][0] <= x) k++; return l[k][1] + (x - l[k][0]) * l[k][2]; }; }
  /** Tudo o que falta cantar a partir do compasso m0, em segundos. Frase comprida e cortada antes de consoante muda, onde a emenda some. */
  function plano(m0 = 0) {
    const { frases: fs, ini } = frases(), S = relogio(m0), T0 = ini[m0], ids = new Set(), r = [];
    for (const f of fs) {
      let sil = f.sil.map(s => ({ ...s, notas: s.notas.filter(e => e.t0 >= T0 - 1) })).map((s, i) => s.notas.length < f.sil[i].notas.length && s.notas.length ? { ...s, o: [] } : s).filter(s => s.notas.length); if (!sil.length) continue; for (const s of sil) for (const e of s.notas) for (const n of e.els) ids.add(n.getAttribute("id"));
      const v = sil.map((s, i) => { const u = s.notas.at(-1), px = sil[i + 1]; let fim = S(u.t0 + u.d), solta = !px; const dur = fim - S(u.t0); if (u.art === "c") { fim = S(u.t0) + Math.max(.12, dur * .5); solta = true; } else if (px && s.resp) { fim -= Math.min(.2, dur * .3); solta = true; } else if (!px) fim -= Math.min(.04, dur * .1); return { t: S(s.notas[0].t0), fim, solta, o: s.o, n: s.n, f: s.f, pt: s.pt, notas: s.notas.map(e => ({ t: S(e.t0), midi: e.midi, n0: e.n0, n1: e.n1 })) }; });
      let g = []; const solta = px => { if (!g.length) return; const z = g[0].t, a = px ? [...g, { ...px, muda: true }] : g; r.push({ p: f.p, voz: f.voz, t: z, fim: g.at(-1).fim, sil: a.map(s => ({ ...s, t: s.t - z, fim: s.fim - z, notas: s.notas.map(n => ({ ...n, t: n.t - z })) })) }); g = []; };
      v.forEach((s, i) => { if (g.length && s.t - g[0].t > 5 && !g.at(-1).solta && /^(p|t|k|ch)$/.test(s.o[0] || "") || g.length && g.at(-1).solta && s.t - g[0].t > 3) solta(g.at(-1).solta ? null : s); g.push(s); }); solta();
    }
    return { itens: r.sort((a, b) => a.t - b.t), ids };
  }

  // ---------- banco e trabalhador ----------
  let trab = null, nid = 0, idx = null; const espera = new Map(), prontas = new Map();
  const pede = (m, tr = []) => new Promise((ok, no) => { if (!trab) { trab = new Worker("voz_trab.js"); trab.onmessage = e => { const x = espera.get(e.data.id); espera.delete(e.data.id); if (e.data.erro) x?.[1](new Error(e.data.erro)); else x?.[0](e.data); }; trab.onerror = e => { for (const x of espera.values()) x[1](new Error(e.message || "canto")); espera.clear(); trab = null; prontas.clear(); }; } const id = ++nid; espera.set(id, [ok, no]); trab.postMessage({ ...m, id }, tr); });
  async function pegar(url) { let c; try { c = await caches.open("vozes-1"); const r = await c.match(url); if (r) return r; } catch { /* sem guardar */ } const r = await fetch(url); if (!r.ok) throw new Error("voz " + r.status); await c?.put(url, r.clone()).catch(() => {}); return r; }
  const indice = async () => { if (!idx) { idx = await (await pegar("vozes/indice.json?v=236cf0e8")).json(); caches.open("vozes-1").then(async c => { for (const k of await c.keys()) if (!k.url.endsWith("?v=236cf0e8")) await c.delete(k); }).catch(() => {}); } return idx; }; // vozes de uma versao antiga saem do iPad
  /** As regioes e os grupos de silabas que esta musica usa. */
  function precisa(itens) {
    const q = new Set(), reg = Object.entries(idx); for (const it of itens) { const g = TIPOS_V[it.voz][1], l = reg.filter(r => r[0][0] === g), z = m => l.reduce((a, b) => Math.abs(b[1].midi - m) < Math.abs(a[1].midi - m) ? b : a); for (const s of it.sil) for (const n of s.notas) { const [r, e] = z(n.midi); q.add(r + "_1"); const u = e.un[s.o.join("") + "+" + s.n[0]]; if (u) q.add(r + "_" + u[0]); else if (s.o.length) { q.add(r + "_2"); q.add(r + "_3"); } for (const c of s.n.slice(1)) if (/^[bfgv]$/.test(c)) q.add(r + "_2"); } } return [...q];
  }
  async function carrega(a, k) {
    const [r, g] = k.split("_"), e = idx[r], buf = await a.decodeAudioData(await (await pegar(`vozes/${k}.mp3?v=236cf0e8`)).arrayBuffer()), y = buf.getChannelData(0), R = buf.sampleRate; let z = 0, mx = 0; for (let i = 0; i < R * .13; i++) if (Math.abs(y[i]) > mx) { mx = Math.abs(y[i]); z = i; } const zero = z + Math.round(.049 * R), x = new Int16Array(y.length); for (let i = 0; i < y.length; i++) x[i] = Math.max(-32768, Math.min(32767, y[i] * 32767)); const un = {}; for (const n in e.un) { const u = e.un[n]; if (u[0] === +g) un[n] = { a: 0, v: u[2], b: u[3], ph: u[4], x: u[5], i: zero + u[1] * R }; } await pede({ reg: r, midi: e.midi, R, un, x }, [x.buffer]);
  }
  async function preparar(a, itens, aviso) { await indice(); const fal = precisa(itens).filter(k => !prontas.has(k)); let n = 0; for (const k of fal) { aviso?.(n++, fal.length); const p = carrega(a, k); prontas.set(k, p); try { await p; } catch (e) { prontas.delete(k); throw e; } } }
  async function canta(it, R) { const T = TIPOS_V[it.voz], n = op.coro > 1 ? 3 : 1, ys = []; for (let k = 0; k < n; k++) ys.push(await pede({ silabas: it.sil, grupo: T[1], op: { R, formante: T[2] * [1, 1.02, .985][k], cents: [0, 7, -6][k], semente: 1 + k * 2.3 + it.p } })); return ys; }

  // ---------- tocar ----------
  /** Prepara o canto para o tocador. Devolve {ids: notas que serao cantadas, passo(t agora), para()} ou null. */
  async function comeca(a, m0, aviso) {
    const pl = plano(m0); if (!pl.itens.length) return null; await preparar(a, pl.itens, aviso); const s = { ids: pl.ids, itens: pl.itens, fontes: [], i: 0, vivo: true, zero: null, prontos: [] }, ganho = 1.9 / Math.sqrt(Math.max(2, P.partes.length));
    const toca = (it, ys) => { if (!s.vivo) return; ys.forEach((r, k) => { const b = a.createBuffer(1, r.y.length, a.sampleRate); b.copyToChannel(r.y, 0); const o = a.createBufferSource(), g = a.createGain(); o.buffer = b; g.gain.value = ganho / Math.sqrt(ys.length); o.connect(g).connect(Sons.entrada(a, "canto" + it.voz + k, TIPOS_V[it.voz][3] + [0, -.12, .12][k])); const t = s.zero + it.t - r.margem + [0, .014, .024][k]; if (t >= a.currentTime) o.start(t); else o.start(0, a.currentTime - t); s.fontes.push(o); o.onended = () => { s.fontes = s.fontes.filter(x => x !== o); }; }); };
    s.adianta = async ate => { while (s.vivo && s.i < s.itens.length && s.itens[s.i].t < ate) { const it = s.itens[s.i++], y = await canta(it, a.sampleRate); if (s.zero === null) s.prontos.push([it, y]); else toca(it, y); } };
    s.solta = t => { s.zero = t; for (const [it, y] of s.prontos) toca(it, y); s.prontos = []; }; let indo = null; s.passo = agora => { if (!indo && s.zero !== null) indo = s.adianta(agora - s.zero + 14).catch(e => { console.warn(e); s.vivo = false; avisar("O canto parou. Toque em Cantar de novo."); }).finally(() => { indo = null; }); }; s.stop = () => { s.vivo = false; for (const o of s.fontes) try { o.stop(); } catch { /* ja parou */ } }; await s.adianta(7); return s;
  }

  // ---------- botao e opcoes ----------
  function botao() { const b = $("#btCantar"); if (!b) return; const t = temLetra(); b.hidden = !t; b.classList.toggle("on", op.ligado && t); b.setAttribute("aria-pressed", op.ligado && t); }
  function alterna(v = !op.ligado) { if (v && !temLetra()) return avisar("Primeiro escreva a letra: escolha Letra na barra.", 4000); op.ligado = v; salvarCfg(); botao(); pararToque(); if (v) tocar(); }
  function opcoes() {
    const nv = versos(), qs = [...new Map(P.pautas.map(q => [q.nome, q])).values()]; janela(`<h2>Canto</h2>${nv > 1 ? `<label>Verso<select id="cvs">${Array.from({ length: nv }, (_, i) => `<option value="${i + 1}" ${op.verso === i + 1 ? "selected" : ""}>${i + 1}º verso</option>`).join("")}</select></label>` : ""}<label>Quantos cantam<select id="cco"><option value="1">Um cantor por voz</option><option value="3" ${op.coro > 1 ? "selected" : ""}>Coro, três por voz</option></select></label><h3>Quem canta cada pauta</h3>${qs.map((q, i) => `<label>${esc(q.nome.replace(/\n/g, " "))}<select id="cq${i}"><option value="">Automático</option>${Object.entries(TIPOS_V).map(([k, v]) => `<option value="${k}" ${op.vozes[q.nome] === k ? "selected" : ""}>${v[0]}</option>`).join("")}<option value="-" ${op.vozes[q.nome] === "-" ? "selected" : ""}>Não cantar, só tocar</option></select></label>`).join("")}<p class="nota">Vocal: CHiAKi (DiffSinger). Pronúncia pela norma PB Cantado.</p><div class="fim"><button data-x="fechar">Cancelar</button><button class="forte" data-x="ok">Guardar</button></div>`, { ok: () => { if (nv > 1) op.verso = +$("#cvs").value; op.coro = +$("#cco").value; qs.forEach((q, i) => { const v = $("#cq" + i).value; if (v) op.vozes[q.nome] = v; else delete op.vozes[q.nome]; }); salvarCfg(); pararToque(); dlg.close(); } });
  }
  return { op, frases, plano, preparar, canta, comeca, temLetra, botao, alterna, opcoes, indice, get liga() { return op.ligado && temLetra(); } };
})();
CMD["x:cantar"] = () => Cantor.alterna(); CMD["x:canto"] = () => Cantor.opcoes();
{ window.FAIXA.icones.x_cantar ||= '<rect x="11.5" y="3" width="9" height="15" rx="4.5" fill="#5b2a86"/><path d="M7 14.500c0 5 4 8.500 9 8.500s9-3.500 9-8.500M16 23v5m-5 0h10" fill="none" stroke="#5b2a86" stroke-width="2.200" stroke-linecap="round"/>'; const a = FX.find(a => a.n === "Reproduzir"), g = { n: "Canto", cols: [[{ t: "Cantar\na letra", i: "x_cantar", c: "x:cantar", g: 1, m: [] }], [{ t: "Vozes\ne verso", i: "x_cantar", c: "x:canto", g: 1, m: [] }]], gal: [], x: [] }; if (a) { a.grupos.push(g); desenharFaixa(); } }
