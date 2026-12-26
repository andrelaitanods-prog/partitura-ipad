/* Modelo da partitura: edita diretamente o MusicXML, para nao perder o que o MuseScore gravou.
   So os compassos mexidos sao reescritos. Tempos em "divisions" (this.D por seminima). */
"use strict";

const TIPOS = [["long", 16], ["breve", 8], ["whole", 4], ["half", 2], ["quarter", 1], ["eighth", 1 / 2], ["16th", 1 / 4],
  ["32nd", 1 / 8], ["64th", 1 / 16], ["128th", 1 / 32], ["256th", 1 / 64]];
const QUARTOS = Object.fromEntries(TIPOS);
const PASSOS = "CDEFGAB";
const SEMITONS = [0, 2, 4, 5, 7, 9, 11];
const ACIDENTES = { "-2": "flat-flat", "-1.5": "three-quarters-flat", "-1": "flat", "-0.5": "quarter-flat", "0": "natural",
  "0.5": "quarter-sharp", "1": "sharp", "1.5": "three-quarters-sharp", "2": "double-sharp" };
// Ordem que o esquema do MusicXML exige dentro de <note> (o MuseScore confere ao abrir)
const ORDEM_NOTA = ["grace", "cue", "chord", "pitch", "unpitched", "rest", "duration", "tie", "instrument", "footnote", "level", "voice",
  "type", "dot", "accidental", "time-modification", "stem", "notehead", "notehead-text", "staff", "beam", "notations", "lyric", "play", "listen"];
const ORDEM_ATRIB = ["footnote", "level", "divisions", "key", "time", "staves", "part-symbol", "instruments", "clef", "staff-details",
  "transpose", "for-part", "directive", "measure-style"];

const mdc = (a, b) => b ? mdc(b, a % b) : a;
const mmc = (a, b) => a / mdc(a, b) * b;
const filhos = (el, nome) => [...el.children].filter(c => c.localName === nome);
const filho = (el, nome) => { for (const c of el.children) if (c.localName === nome) return c; return null; };
const texto = (el, nome, padrao = "") => { const c = el && filho(el, nome); return c ? c.textContent.trim() : padrao; };

class Partitura {
  constructor(xml) {
    this.doc = new DOMParser().parseFromString(xml, "application/xml");
    if (this.doc.querySelector("parsererror")) throw new Error("O arquivo não é um MusicXML válido.");
    const raiz = this.doc.documentElement;
    if (raiz.localName !== "score-partwise") throw new Error("Este MusicXML não está no formato por partes (score-partwise).");
    this.partes = filhos(raiz, "part");
    if (!this.partes.length) throw new Error("A partitura não tem nenhuma parte.");
    this.cont = 0;
    this.auto = new Set();       // pausas criadas so para completar o compasso
    this.cortesia = new Set();   // acidentes de precaucao que vieram no arquivo
    this.pilha = []; this.refeitos = []; this.trans = null;
    this.indexar();
    this.normalizar();
    for (const n of this.doc.getElementsByTagName("note")) n.setAttribute("id", this.novoId());
    for (const n of this.doc.getElementsByTagName("note")) { const x = [...n.childNodes].find(c => c.nodeType === 7 && c.target === "vaga"); if (x) { x.remove(); if (filho(n, "rest")) this.auto.add(n.getAttribute("id")); } }
    for (let p = 0; p < this.partes.length; p++) for (let m = 0; m < this.total; m++) this.acidentes(p, m, true);
  }

  // ---------- estrutura ----------
  novoId() { return "nt" + (++this.cont); }
  el(nome, txt) {
    const e = this.doc.createElement(nome);
    if (txt !== undefined) e.textContent = txt;
    return e;
  }
  indexar() {
    this.comp = this.partes.map(p => filhos(p, "measure"));
    this.total = Math.min(...this.comp.map(c => c.length));
    this.estados = this.partes.map(() => []);
    const lista = filho(this.doc.documentElement, "part-list");
    this.pautas = [];
    this.partes.forEach((p, i) => {
      const sp = filhos(lista, "score-part").find(s => s.getAttribute("id") === p.getAttribute("id"));
      const nome = texto(sp, "part-name", "Parte " + (i + 1));
      let n = 1;
      for (const s of p.getElementsByTagName("staves")) n = Math.max(n, +s.textContent);
      for (let s = 1; s <= n; s++) this.pautas.push({ p: i, s, nome, abrev: texto(sp, "part-abbreviation", nome), n });
    });
  }
  normalizar() {
    let D = 6720; // divisivel por 3, 5 e 7: quialteras fecham sem sobra
    for (const d of this.doc.getElementsByTagName("divisions")) D = mmc(D, Math.max(1, Math.round(+d.textContent)));
    if (D > 2e6) D = 6720;
    this.D = D;
    this.partes.forEach((p, i) => {
      let f = D;
      for (const m of this.comp[i]) for (const c of [...m.children]) {
        if (c.localName === "attributes") {
          const d = filho(c, "divisions");
          if (d) { f = D / +d.textContent; d.remove(); if (!c.children.length) c.remove(); }
        } else for (const t of ["duration", "offset"]) {
          const d = filho(c, t);
          if (d) d.textContent = Math.round(+d.textContent * f);
        }
      }
      const a = this.atributos(i, 0);
      this.porEm(a, this.el("divisions", D), ORDEM_ATRIB);
    });
  }
  atributos(p, m) {
    const c = this.comp[p][m];
    for (const x of c.children) {
      if (x.localName === "attributes") return x;
      if (x.localName === "note" || x.localName === "forward") break;
    }
    const a = this.el("attributes");
    const antes = [...c.children].find(x => !["print", "barline"].includes(x.localName) || (x.localName === "barline" && x.getAttribute("location") !== "left"));
    c.insertBefore(a, antes || null);
    return a;
  }
  porEm(pai, novo, ordem) {
    const k = ordem.indexOf(novo.localName);
    let ref = null;
    for (const c of pai.children) if (ordem.indexOf(c.localName) > k) { ref = c; break; }
    pai.insertBefore(novo, ref);
    return novo;
  }
  por(nota, novo) { return this.porEm(nota, novo, ORDEM_NOTA); }

  /** Armadura, compasso e claves em vigor no comeco do compasso m (ja com as mudancas que ele abre). */
  estado(p, m) {
    const cache = this.estados[p];
    if (cache[m]) return cache[m];
    let i = Math.min(m, cache.length);
    let e = i > 0 ? cache[i - 1] : { fifths: 0, beats: 4, tipo: 4, claves: {}, cromatico: 0, sinal: null };
    for (; i <= m; i++) {
      const fim = i > 0 ? this.lerAtribs(p, i - 1, e, false) : e;
      e = this.lerAtribs(p, i, fim, true);
      cache[i] = e;
    }
    return cache[m];
  }
  lerAtribs(p, m, base, inicio) {
    const e = { ...base, claves: { ...base.claves } };
    let t = 0;
    for (const c of this.comp[p][m].children) {
      const d = +texto(c, "duration", 0);
      if (c.localName === "note") { if (!filho(c, "chord") && !filho(c, "grace")) t += d; }
      else if (c.localName === "backup") t -= d;
      else if (c.localName === "forward") t += d;
      else if (c.localName === "attributes" && (t === 0) === inicio) this.aplicarAtrib(c, e);
    }
    return e;
  }
  aplicarAtrib(c, e) {
    for (const a of c.children) {
      if (a.localName === "key") e.fifths = +texto(a, "fifths", 0);
      if (a.localName === "time" && filho(a, "beats")) {
        e.beats = texto(a, "beats").split("+").reduce((x, y) => x + +y, 0); e.tipo = +texto(a, "beat-type", 4); e.sinal = a.getAttribute("symbol");
      }
      if (a.localName === "clef") e.claves[a.getAttribute("number") || 1] = { sign: texto(a, "sign", "G"), line: +texto(a, "line", 2), oct: +texto(a, "clef-octave-change", 0) };
      if (a.localName === "transpose") e.cromatico = +texto(a, "chromatic", 0) + 12 * +texto(a, "octave-change", 0);
    }
  }
  clave(p, m, s, t) {
    let e = this.estado(p, m);
    if (t > 0) {
      e = { ...e, claves: { ...e.claves } };
      for (const o of this.ler(p, m).outros) if (o.el.localName === "attributes" && o.t > 0 && o.t <= t) this.aplicarAtrib(o.el, e);
    }
    return e.claves[s] || { sign: "G", line: 2, oct: 0 };
  }
  /** Indice diatonico (oitava*7 + grau) da linha de baixo da pauta. */
  linhaBaixo(p, m, s, t) {
    const c = this.clave(p, m, s, t);
    const ref = { G: 32, F: 24, C: 28 }[c.sign] || 32;
    return ref - ((c.line || 2) - 1) * 2 + c.oct * 7;
  }
  nominal(p, m) { const e = this.estado(p, m); return Math.round(e.beats * 4 / e.tipo * this.D); }

  // ---------- leitura e escrita de um compasso ----------
  ler(p, m) {
    const outros = [], vozes = new Map();
    let t = 0, max = 0, ult = null, graces = [], vozAtual = "1";
    for (const c of this.comp[p][m].children) {
      const d = +texto(c, "duration", 0);
      if (c.localName === "backup") { t -= d; continue; }
      if (c.localName === "forward") { t += d; max = Math.max(max, t); continue; }
      if (c.localName !== "note") { outros.push({ el: c, t }); continue; }
      const v = texto(c, "voice", "1"); vozAtual = v;
      if (!vozes.has(v)) vozes.set(v, { evs: [], tups: [], s: +texto(c, "staff", 1) });
      if (filho(c, "grace")) { graces.push(c); continue; }
      if (filho(c, "chord") && ult) { ult.els.push(c); continue; }
      const tm = filho(c, "time-modification");
      ult = { t, dur: d, els: [c], pausa: !!filho(c, "rest"), graces, tm: tm ? { a: +texto(tm, "actual-notes"), n: +texto(tm, "normal-notes") } : null };
      graces = [];
      vozes.get(v).evs.push(ult);
      t += d; max = Math.max(max, t);
    }
    if (graces.length && ult) ult.gracesFim = graces;
    for (const v of vozes.values()) this.acharTupletos(v);
    return { outros, vozes, len: max || this.nominal(p, m) };
  }
  acharTupletos(v) {
    let g = null;
    for (const e of v.evs) {
      if (!e.tm) { g = null; continue; }
      const marcas = [...e.els[0].getElementsByTagName("tuplet")].map(x => x.getAttribute("type"));
      if (!g || marcas.includes("start") || g.a !== e.tm.a) { g = { t0: e.t, t1: e.t, ...e.tm }; v.tups.push(g); }
      g.t1 = e.t + e.dur; e.tup = g;
      if (marcas.includes("stop")) g = null;
    }
  }
  gravar(p, m, dados) {
    const c = this.comp[p][m], nl = [];
    let t = 0;
    const ir = x => {
      if (x === t) return;
      const e = this.el(x < t ? "backup" : "forward"); e.append(this.el("duration", Math.abs(x - t))); nl.push(e); t = x;
    };
    const desenhos = [...c.childNodes].filter(n => n.nodeType === 7 && n.target === "desenho"); // caneta livre: fica no compasso
    const fim = dados.outros.filter(o => o.el.localName === "barline" && o.el.getAttribute("location") !== "left");
    const meio = dados.outros.filter(o => !fim.includes(o)).map((o, i) => ({ ...o, i })).sort((a, b) => a.t - b.t || a.i - b.i);
    const vozes = [...dados.vozes.entries()].filter(([, v]) => v.evs.length).sort((a, b) => a[0] - b[0]);
    vozes.forEach(([, v], i) => {
      ir(0);
      for (const e of v.evs) {
        if (i === 0) while (meio.length && meio[0].t <= e.t) { const o = meio.shift(); ir(o.t); nl.push(o.el); }
        ir(e.t);
        nl.push(...(e.graces || []), ...e.els); t += e.dur;
        if (e.gracesFim) nl.push(...e.gracesFim);
      }
    });
    for (const o of meio) { ir(o.t); nl.push(o.el); }
    ir(dados.len);
    c.replaceChildren(...nl, ...fim.map(o => o.el), ...desenhos);
  }
  /** Numero MusicXML da voz vi (0 a 3) da pauta s. */
  numeroVoz(p, dados, s, vi) {
    const n = this.pautas.find(x => x.p === p).n;
    if (n === 1) return String(vi + 1);
    const daPauta = [...dados.vozes.entries()].filter(([, v]) => v.s === s).map(([k]) => +k).sort((a, b) => a - b);
    const padrao = (s - 1) * 4 + vi + 1;
    if (daPauta.includes(padrao)) return String(padrao);
    if (daPauta.length > vi && !daPauta.some(k => k > (s - 1) * 4 && k <= s * 4)) return String(daPauta[vi]);
    let k = padrao;
    while (dados.vozes.has(String(k))) k += this.pautas.length * 4;
    return String(k);
  }
  voz(p, dados, s, vi) {
    const k = this.numeroVoz(p, dados, s, vi);
    if (!dados.vozes.has(k)) dados.vozes.set(k, { evs: [], tups: [], s });
    const v = dados.vozes.get(k); v.k = k;
    return v;
  }
  indiceVoz(p, m, k) {
    const d = this.ler(p, m), v = d.vozes.get(String(k));
    for (let i = 0; i < 4; i++) if (this.numeroVoz(p, d, v.s, i) === String(k)) return i;
    return 0;
  }

  // ---------- transacoes (desfazer) ----------
  editar(fn) {
    if (this.trans) return fn();
    const tr = this.trans = { antes: new Map(), tudo: null, cont: 0 };
    let r;
    try { r = fn(); } catch (e) { this.trans = null; this.reverter(tr); throw e; }
    this.trans = null;
    if (tr.tudo || tr.antes.size) { this.pilha.push(tr); this.refeitos = []; if (this.pilha.length > 200) this.pilha.shift(); }
    return r;
  }
  tocar(p, m) {
    const k = p + "," + m;
    if (this.trans && !this.trans.tudo && !this.trans.antes.has(k)) this.trans.antes.set(k, this.comp[p][m].cloneNode(true));
  }
  tocarTudo() {
    if (this.trans.tudo) return;
    const copia = this.partes.map(p => p.cloneNode(true));
    for (const [k, v] of this.trans.antes) { const [p, m] = k.split(",").map(Number); filhos(copia[p], "measure")[m].replaceWith(v); }
    this.trans.antes.clear(); this.trans.tudo = copia;
  }
  trocar(k, novo) {
    const [p, m] = k.split(",").map(Number), velho = this.comp[p][m];
    velho.replaceWith(novo); this.comp[p][m] = novo;
    return velho;
  }
  reverter(tr) {
    const inv = { antes: new Map(), tudo: null };
    if (tr.tudo) {
      inv.tudo = this.partes;
      tr.tudo.forEach((n, i) => this.partes[i].replaceWith(n));
      this.partes = tr.tudo;
      this.indexar();
    } else for (const [k, v] of tr.antes) inv.antes.set(k, this.trocar(k, v));
    this.estados = this.partes.map(() => []);
    return inv;
  }
  desfazer() { const t = this.pilha.pop(); if (!t) return null; this.refeitos.push(this.reverter(t)); return t; }
  refazer() { const t = this.refeitos.pop(); if (!t) return null; this.pilha.push(this.reverter(t)); return t; }

  // ---------- valores ----------
  real(v) { let q = QUARTOS[v.tipo], s = q; for (let i = 0; i < (v.pontos || 0); i++) { q /= 2; s += q; } return s * this.D; }
  /** Valor escrito unico que dura d, ou null. */
  simples(d) {
    for (const [tipo] of TIPOS) for (let pontos = 0; pontos < 4; pontos++) if (Math.abs(this.real({ tipo, pontos }) - d) < 0.01) return { tipo, pontos };
    return null;
  }
  partir(t, d) {
    const r = [];
    while (d > 0.5) {
      const x = TIPOS.find(([, q]) => q <= 4 && q * this.D <= d + 0.01 && Math.abs(t % (q * this.D)) < 0.01) || TIPOS.find(([, q]) => q * this.D <= d + 0.01);
      if (!x) break;
      r.push({ tipo: x[0], pontos: 0, dur: x[1] * this.D });
      t += x[1] * this.D; d -= x[1] * this.D;
    }
    return r;
  }
  valorDe(id) {
    const n = this.nota(id); if (!n) return null;
    const tipo = texto(n, "type");
    return tipo ? { tipo, pontos: filhos(n, "dot").length } : null;
  }

  // ---------- criacao de elementos ----------
  altura(n) {
    const u = filho(n, "unpitched");
    if (u) return { grau: PASSOS.indexOf(texto(u, "display-step", "B")), oit: +texto(u, "display-octave", 4), alter: 0, unp: true };
    const p = filho(n, "pitch"); if (!p) return null;
    return { grau: PASSOS.indexOf(texto(p, "step")), oit: +texto(p, "octave"), alter: +texto(p, "alter", 0) };
  }
  porAltura(n, a) {
    const unp = a.unp || filho(n, "unpitched"), p = this.el(unp ? "unpitched" : "pitch"), pre = unp ? "display-" : "";
    p.append(this.el(pre + "step", PASSOS[a.grau]));
    if (a.alter && !unp) p.append(this.el("alter", a.alter));
    p.append(this.el(pre + "octave", a.oit));
    const velho = filho(n, "pitch") || filho(n, "rest") || filho(n, "unpitched");
    if (velho) velho.replaceWith(p); else this.por(n, p);
    filhos(n, "stem").forEach(x => x.remove());
  }
  criar(ev) { // {altura|null, dur, valor|null, voz, s, tup, acorde}
    const n = this.el("note");
    n.setAttribute("id", this.novoId());
    if (ev.acorde) n.append(this.el("chord"));
    if (ev.altura) this.porAltura(n, ev.altura);
    else { const r = this.el("rest"); if (!ev.valor) r.setAttribute("measure", "yes"); this.por(n, r); }
    this.por(n, this.el("duration", Math.round(ev.dur)));
    this.por(n, this.el("voice", ev.voz));
    if (ev.valor) {
      this.por(n, this.el("type", ev.valor.tipo));
      for (let i = 0; i < (ev.valor.pontos || 0); i++) this.por(n, this.el("dot"));
    }
    if (ev.tup) {
      const tm = this.el("time-modification");
      tm.append(this.el("actual-notes", ev.tup.a), this.el("normal-notes", ev.tup.n));
      this.por(n, tm);
    }
    this.por(n, this.el("staff", ev.s));
    return n;
  }
  notacoes(n) { return filho(n, "notations") || this.por(n, this.el("notations")); }
  limparNotacoes(n) { for (const x of filhos(n, "notations")) if (!x.children.length) x.remove(); }

  // ---------- nucleo: abrir espaco e completar ----------
  abrir(v, t0, t1) {
    for (const g of [...v.tups]) {
      const toca = g.t0 < t1 && g.t1 > t0, dentro = t0 >= g.t0 && t1 <= g.t1;
      if (toca && !dentro) { v.tups.splice(v.tups.indexOf(g), 1); v.evs = v.evs.filter(e => { if (e.tup === g) this.saiu(e); return e.tup !== g; }); }
    }
    v.evs = v.evs.filter(e => { const fora = e.t + e.dur <= t0 || e.t >= t1; if (!fora) this.saiu(e); return fora; });
  }
  saiu(e) { for (const n of e.els) if (n.getElementsByTagName("slur").length) this.temOrfa = true; }
  completar(p, m, dados, v) {
    const len = dados.len;
    v.evs.sort((a, b) => a.t - b.t);
    if (v.evs.every(e => e.pausa) && !v.tups.length && v.evs.length === 0) {
      const n = this.criar({ dur: len, voz: v.k, s: v.s }); this.auto.add(n.getAttribute("id"));
      v.evs = [{ t: 0, dur: len, els: [n], pausa: true, graces: [] }];
      return;
    }
    const cortes = [...new Set([len, ...v.tups.flatMap(g => [g.t0, g.t1])])].sort((a, b) => a - b);
    const novas = [];
    const tapar = (a, b) => {
      while (b - a > 0.5) {
        const c = Math.min(b, cortes.find(x => x > a + 0.5) ?? b);
        const g = v.tups.find(x => a >= x.t0 && c <= x.t1);
        const f = g ? g.a / g.n : 1, base = g ? g.t0 : 0;
        let t = a;
        for (const x of this.partir((a - base) * f, (c - a) * f)) {
          const n = this.criar({ dur: x.dur / f, valor: x, voz: v.k, s: v.s, tup: g });
          this.auto.add(n.getAttribute("id"));
          novas.push({ t, dur: x.dur / f, els: [n], pausa: true, graces: [], tup: g });
          t += x.dur / f;
        }
        a = c;
      }
    };
    let t = 0;
    for (const e of v.evs) { tapar(t, e.t); t = Math.max(t, e.t + e.dur); }
    tapar(t, len);
    v.evs = [...v.evs, ...novas].sort((a, b) => a.t - b.t);
  }
  acabar(p, m, dados, v) {
    this.completar(p, m, dados, v);
    for (const e of v.evs) for (const n of e.els) { for (const x of [...n.getElementsByTagName("tuplet")]) x.remove(); this.limparNotacoes(n); }
    for (const g of v.tups) {
      const ds = v.evs.filter(e => e.tup === g);
      if (!ds.length) continue;
      const marca = (e, tipo) => { const x = this.el("tuplet"); x.setAttribute("type", tipo); x.setAttribute("number", "1"); if (tipo === "start") x.setAttribute("bracket", "yes"); this.notacoes(e.els[0]).append(x); };
      marca(ds[0], "start"); marca(ds[ds.length - 1], "stop");
    }
    this.barras(p, m, v);
    this.gravar(p, m, dados);
    this.acidentes(p, m);
  }
  gruposTempo(p, m, len) {
    const { beats, tipo } = this.estado(p, m), u = 4 / tipo * this.D;
    let g;
    if (tipo >= 8 && beats % 3 === 0) g = Array(beats / 3).fill(3 * u);
    else if (tipo >= 8 && beats > 3) { g = []; let r = beats; while (r > 3) { g.push(2 * u); r -= 2; } g.push(r * u); }
    else if (tipo >= 8) g = [beats * u];
    else g = Array(beats).fill(u);
    const l = [0]; for (const x of g) l.push(l[l.length - 1] + x);
    while (l[l.length - 1] < len) l.push(l[l.length - 1] + this.D);
    return l;
  }
  barras(p, m, v) {
    const lim = this.gruposTempo(p, m, v.evs.reduce((a, e) => Math.max(a, e.t + e.dur), 0));
    const nivel = e => { const q = QUARTOS[texto(e.els[0], "type")]; return !e.pausa && q < 1 ? Math.round(-Math.log2(q)) : 0; };
    let grupos = [], g = null, i0 = -1;
    for (const e of v.evs) {
      e.els.forEach(n => filhos(n, "beam").forEach(b => b.remove()));
      const i = lim.findIndex((x, k) => e.t >= x && e.t < (lim[k + 1] ?? Infinity));
      const mv = this.modoViga?.(e); if (!nivel(e) || mv === "nao") { g = null; continue; }
      if (!g || (i !== i0 && mv !== "une") || mv === "inicio") { g = { evs: [], i, fixo: !!mv }; grupos.push(g); }
      if (mv === "une") g.fixo = true;
      g.evs.push(e); i0 = i;
    }
    const { beats, tipo } = this.estado(p, m);
    if (tipo === 4 && beats % 2 === 0) { // colcheias de 4 em 4, como no Sibelius
      const cheio = x => x.evs.length === 2 && x.evs.every(e => nivel(e) === 1 && !e.tup);
      grupos = grupos.reduce((r, x) => {
        const a = r[r.length - 1];
        if (a && !a.fixo && !x.fixo && a.i % 2 === 0 && x.i === a.i + 1 && cheio(a) && cheio(x)) a.evs.push(...x.evs); else r.push(x);
        return r;
      }, []);
    }
    for (const { evs } of grupos) {
      if (evs.length < 2) continue;
      const ns = evs.map(nivel);
      evs.forEach((e, k) => {
        for (let b = 1; b <= ns[k]; b++) {
          const antes = k > 0 && ns[k - 1] >= b, dep = k < ns.length - 1 && ns[k + 1] >= b;
          const x = this.el("beam", antes && dep ? "continue" : antes ? "end" : dep ? "begin" : k === 0 ? "forward hook" : "backward hook");
          x.setAttribute("number", b); this.por(e.els[0], x);
        }
      });
    }
  }
  daArmadura(fifths, grau) {
    const sus = [3, 0, 4, 1, 5, 2, 6];
    if (fifths > 0) return sus.indexOf(grau) < fifths ? 1 : 0;
    return 6 - sus.indexOf(grau) < -fifths ? -1 : 0;
  }
  /** Recalcula os acidentes escritos do compasso. Com detectar, so anota os de precaucao. */
  acidentes(p, m, detectar) {
    const { fifths } = this.estado(p, m), { vozes } = this.ler(p, m), lista = [];
    for (const v of vozes.values()) for (const e of v.evs) {
      for (const n of e.graces) lista.push({ n, t: e.t - 0.5 });
      for (const n of e.els) lista.push({ n, t: e.t });
    }
    lista.sort((a, b) => a.t - b.t);
    const est = {};
    for (const { n } of lista) {
      const a = this.altura(n); if (!a || a.unp) continue;
      const k = texto(n, "staff", 1) + "/" + a.grau + "/" + a.oit, id = n.getAttribute("id"), ac = filho(n, "accidental");
      const presa = filhos(n, "tie").some(x => x.getAttribute("type") === "stop");
      const vigor = est[k] ?? this.daArmadura(fifths, a.grau), precisa = vigor !== a.alter && !(presa && est[k] === undefined);
      if (!presa || est[k] !== undefined) est[k] = a.alter;
      if (detectar) { if (ac && !precisa) this.cortesia.add(id); continue; }
      if (precisa || this.cortesia.has(id)) {
        const nome = ACIDENTES[a.alter];
        if (ac) { if (nome && !(ac.textContent === "sharp-sharp" && a.alter === 2)) ac.textContent = nome; }
        else if (nome) this.por(n, this.el("accidental", nome));
      } else if (ac) ac.remove();
    }
  }
  alterEmVigor(p, m, s, t, grau, oit) {
    let a = this.daArmadura(this.estado(p, m).fifths, grau), melhor = -1;
    for (const v of this.ler(p, m).vozes.values()) for (const e of v.evs) if (e.t < t && e.t > melhor) for (const n of e.els) {
      const x = this.altura(n);
      if (x && x.grau === grau && x.oit === oit && +texto(n, "staff", 1) === s) { a = x.alter; melhor = e.t; }
    }
    return a;
  }

  // ---------- localizar ----------
  nota(id) { return id ? this.doc.getElementById(id) : null; }
  achar(id) {
    const n = this.nota(id); if (!n) return null;
    const c = n.parentNode, p = this.partes.indexOf(c.parentNode), m = this.comp[p].indexOf(c), dados = this.ler(p, m);
    for (const [k, v] of dados.vozes) for (const e of v.evs) if (e.els.includes(n)) { v.k = k; return { n, p, m, dados, v, k, e, t: e.t, s: v.s }; }
    return null;
  }
  ehVaga(e) { return e.pausa && (this.auto.has(e.els[0].getAttribute("id")) || filho(e.els[0], "rest").getAttribute("measure") === "yes"); }

  // ---------- comandos ----------
  /** Escreve nota, acorde ou pausa em pos {p,s,vi,m,t}. Devolve {ids, pos} com o proximo lugar. */
  inserir(pos, valor, alturas) {
    return this.editar(() => {
      let { p, s, vi, m, t } = pos, ids = [], anterior = null;
      if (alturas && this.clave(p, m, s, t).sign === "percussion") alturas = alturas.map(a => ({ ...a, alter: 0, unp: true }));
      this.tocar(p, m);
      let dados = this.ler(p, m), v = this.voz(p, dados, s, vi);
      const g = v.tups.find(x => t >= x.t0 && t < x.t1);
      let resta = this.real(valor) * (g ? g.n / g.a : 1);
      if (g && t + resta > g.t1 + 0.5) throw new Error("Esse valor não cabe na quiáltera.");
      while (resta > 0.5) {
        const aqui = Math.min(resta, dados.len - t);
        const f = g ? g.a / g.n : 1, um = this.simples(aqui * f);
        const pedacos = um ? [{ ...um, dur: aqui * f }] : this.partir(t, aqui * f);
        this.abrir(v, t, t + aqui);
        const grupo = v.tups.includes(g) ? g : null;
        for (const x of pedacos) {
          const els = (alturas || [null]).map((a, i) => this.criar({ altura: a, dur: x.dur / f, valor: x, voz: v.k, s, tup: grupo, acorde: i > 0 }));
          v.evs.push({ t, dur: x.dur / f, els, pausa: !alturas, graces: [], tup: grupo });
          if (alturas) { if (anterior) anterior.forEach((a, i) => this.ligar(a, els[i])); anterior = els; }
          ids.push(els[0].getAttribute("id"));
          t += x.dur / f;
        }
        resta -= aqui;
        this.acabar(p, m, dados, v);
        if (t >= dados.len - 0.5) {
          m++; t = 0;
          if (m >= this.total) { if (resta <= 0.5 && this.semCrescer) break; this.acrescentar(1); }
          if (resta > 0.5) { this.tocar(p, m); dados = this.ler(p, m); v = this.voz(p, dados, s, vi); }
        }
      }
      this.conferirLigaduras(p, pos.m - 1, m + 1);
      return { ids, pos: { p, s, vi, m, t: Math.round(t) } };
    });
  }
  ligar(a, b) {
    for (const [n, tipo] of [[a, "start"], [b, "stop"]]) {
      if (filhos(n, "tie").some(x => x.getAttribute("type") === tipo)) continue;
      const x = this.el("tie"); x.setAttribute("type", tipo);
      if (tipo === "stop" && filho(n, "tie")) n.insertBefore(x, filho(n, "tie")); else this.por(n, x);
      const y = this.el("tied"); y.setAttribute("type", tipo); this.notacoes(n).append(y);
    }
  }
  soltar(n, tipo) {
    for (const x of [...filhos(n, "tie"), ...n.getElementsByTagName("tied")]) if (x.getAttribute("type") === tipo) x.remove();
    this.limparNotacoes(n);
  }
  igual(a, b) { const x = this.altura(a), y = this.altura(b); return x && y && x.grau === y.grau && x.oit === y.oit && x.alter === y.alter; }
  conferirLigaduras(p, m0, m1) {
    m0 = Math.max(0, m0); m1 = Math.min(this.total - 1, m1);
    const porVoz = new Map();
    for (let m = m0; m <= m1; m++) for (const [k, v] of this.ler(p, m).vozes) { if (!porVoz.has(k)) porVoz.set(k, []); porVoz.get(k).push(...v.evs.map(e => ({ e, m }))); }
    const tem = (n, x) => filhos(n, "tie").some(y => y.getAttribute("type") === x);
    for (const l of porVoz.values()) l.forEach(({ e, m }, i) => {
      const dep = l[i + 1]?.m <= m + 1 ? l[i + 1] : null, ant = l[i - 1]?.m >= m - 1 ? l[i - 1] : null; // a voz pode nao existir no compasso vizinho
      for (const n of e.els) {
        if (tem(n, "start") && (dep || m < m1 || m1 === this.total - 1) && !(dep && dep.e.els.some(x => this.igual(n, x) && tem(x, "stop")))) { this.tocar(p, m); this.soltar(this.nota(n.id || n.getAttribute("id")), "start"); }
        if (tem(n, "stop") && (ant || m > m0 || m0 === 0) && !(ant && ant.e.els.some(x => this.igual(n, x) && tem(x, "start")))) { this.tocar(p, m); this.soltar(this.nota(n.getAttribute("id")), "stop"); }
      }
    });
    if (this.temOrfa) { this.temOrfa = false; this.tirarOrfas(p); }
  }
  tirarOrfas(p) {
    const abertas = {};
    for (let m = 0; m < this.total; m++) for (const x of [...this.comp[p][m].getElementsByTagName("slur")]) {
      const k = x.getAttribute("number") || "1", tipo = x.getAttribute("type");
      if (tipo === "start") { if (abertas[k]) this.tirarSlur(p, abertas[k]); abertas[k] = { x, m }; }
      else if (tipo === "stop") { if (abertas[k]) delete abertas[k]; else this.tirarSlur(p, { x, m }); }
    }
    for (const a of Object.values(abertas)) this.tirarSlur(p, a);
  }
  tirarSlur(p, { x, m }) { this.tocar(p, m); const n = x.closest("note"); x.remove(); if (n) this.limparNotacoes(n); }

  apagar(ids) {
    return this.editar(() => {
      let foco = null;
      for (const id of ids) {
        const a = this.achar(id); if (!a) continue;
        this.tocar(a.p, a.m);
        const { v, e, dados } = a;
        if (e.els.length > 1) {
          const i = e.els.indexOf(a.n);
          e.els.splice(i, 1);
          if (i === 0) { // a primeira nota do acorde carrega as articulacoes e barras
            filho(e.els[0], "chord")?.remove();
            const nt = filho(a.n, "notations");
            if (nt && !filho(e.els[0], "notations")) this.por(e.els[0], nt);
          }
          foco = e.els[0].getAttribute("id");
        } else {
          this.saiu(e);
          v.evs.splice(v.evs.indexOf(e), 1);
          if (!v.evs.some(x => !x.pausa)) { v.evs = v.evs.filter(x => !this.ehVaga(x)); if (!v.evs.length) v.tups = []; }
          foco = null;
        }
        this.acabar(a.p, a.m, dados, v);
        if (!foco) foco = v.evs.find(x => x.t <= a.t && x.t + x.dur > a.t)?.els[0].getAttribute("id") || null;
        this.conferirLigaduras(a.p, a.m - 1, a.m + 1);
      }
      return foco;
    });
  }
  somar(id, altura) {
    return this.editar(() => {
      const a = this.achar(id); if (!a || a.e.pausa) return null;
      const ja = a.e.els.find(n => { const x = this.altura(n); return x && x.grau === altura.grau && x.oit === altura.oit; });
      if (ja) return ja.getAttribute("id");
      if (this.altura(a.n).unp) altura = { ...altura, alter: 0, unp: true };
      this.tocar(a.p, a.m);
      const n = this.criar({ altura, dur: a.e.dur, valor: this.valorDe(id), voz: a.k, s: a.s, tup: a.e.tup, acorde: true });
      a.e.els.push(n);
      this.acabar(a.p, a.m, a.dados, a.v);
      return n.getAttribute("id");
    });
  }
  mudarAltura(ids, fn) {
    this.editar(() => {
      for (const id of ids) {
        const a = this.achar(id); if (!a || a.e.pausa) continue;
        const nova = fn(this.altura(a.n), a);
        if (!nova || nova.oit < 0 || nova.oit > 9) continue;
        this.tocar(a.p, a.m);
        this.porAltura(a.n, nova); this.cortesia.delete(id);
        this.acidentes(a.p, a.m);
        this.conferirLigaduras(a.p, a.m - 1, a.m + 1);
      }
    });
  }
  mover(ids, graus) {
    this.mudarAltura(ids, (x, a) => {
      const i = x.oit * 7 + x.grau + graus, grau = i % 7, oit = Math.floor(i / 7);
      return { grau, oit, alter: graus % 7 === 0 ? x.alter : this.alterEmVigor(a.p, a.m, a.s, a.t, grau, oit) };
    });
  }
  acidente(ids, alter) { this.mudarAltura(ids, x => ({ ...x, alter })); }
  duracao(id, valor) {
    return this.editar(() => {
      const a = this.achar(id); if (!a) return null;
      const alturas = a.e.pausa ? null : a.e.els.map(n => this.altura(n));
      const artic = filho(a.e.els[0], "notations")?.cloneNode(true);
      const r = this.inserir({ p: a.p, s: a.s, vi: this.indiceVoz(a.p, a.m, a.k), m: a.m, t: a.t }, valor, alturas);
      if (artic && alturas) {
        for (const x of [...artic.children]) if (!["articulations", "technical", "fermata", "ornaments"].includes(x.localName)) x.remove();
        const n = this.nota(r.ids[0]);
        if (artic.children.length) { const nt = this.notacoes(n); [...artic.children].forEach(x => nt.append(x)); }
      }
      return r;
    });
  }
  /** Muda o valor e acerta as vizinhas para o compasso continuar fechando: minima com ponto encurta a minima seguinte para seminima; seminima com ponto antes de duas colcheias faz delas semicolcheias. Tirar o ponto desfaz o acerto. Nada e apagado. */
  duracaoEsperta(id, valor) {
    const a0 = this.achar(id); if (!a0 || a0.e.tup) return this.duracao(id, valor); this.aparas ||= new Map();
    return this.editar(() => {
      const a = this.achar(id), { v, dados, e, p, m } = a, novo = this.real(valor), fim = e.t + novo, D = this.D, idDe = x => x.els[0].getAttribute("id"), chave = l => l.map(x => idDe(x) + ":" + Math.round(x.t) + ":" + Math.round(x.dur)).join(), muda = new Map([[e, { t: e.t, dur: novo, valor }]]);
      if (fim > dados.len + 1) throw Object.assign(new Error("Não cabe neste compasso."), { cheio: true });
      const seg = v.evs.filter(x => x.t > e.t + 1 && !this.ehVaga(x)).sort((x, y) => x.t - y.t); let mexi = false;
      if (novo > e.dur + 1 && seg.length && seg[0].t < fim - 1) {
        const ini = seg[0].t, falta = fim - ini; let feito = false;
        for (let k = 1; k <= seg.length && !feito; k++) { const g = seg.slice(0, k), z = g[k - 1]; if (g.some(x => x.tup) || (k > 1 && Math.abs(g[k - 2].t + g[k - 2].dur - z.t) > 1)) break; const total = z.t + z.dur - ini, r = (total - falta) / total; if (r <= .01) continue;
          const vs = k === 1 ? [this.simples(total - falta)] : Math.abs(r - .5) < .001 ? g.map(x => this.simples(x.dur / 2)) : [null]; if (vs.some(x => !x || x.pontos > 1 || this.real(x) < D / 16 - 1)) continue;
          const antes = g.map(x => ({ id: idDe(x), t: x.t, dur: x.dur, valor: this.simples(x.dur) })); g.forEach((x, i) => muda.set(x, { t: fim + (x.t - ini) * r, dur: x.dur * r, valor: vs[i] })); this._apara = { antes, base: this.valorDe(id) }; feito = mexi = true; }
        if (!feito) throw Object.assign(new Error("Não cabe: as notas seguintes não têm como encurtar."), { cheio: true });
      }
      const ap = this.aparas.get(id); if (novo < e.dur - 1 && ap && Math.abs(this.real(ap.base) - novo) < 1) { const g = ap.antes.map(o => v.evs.find(x => idDe(x) === o.id)); if (g.every(Boolean) && chave(g) === ap.depois) g.forEach((x, i) => muda.set(x, ap.antes[i])); }
      this.tocar(p, m); const vem = new Map([...muda].map(([x, n]) => [Math.round(x.t), n.t])); for (const o of dados.outros) if (o.el.localName === "direction" && +texto(o.el, "staff", 1) === v.s && vem.has(Math.round(o.t))) o.t = vem.get(Math.round(o.t));
      for (const [x, n] of muda) { x.t = n.t; x.dur = n.dur; x.pausa && filho(x.els[0], "rest")?.removeAttribute("measure"); for (const el of x.els) { let y = filho(el, "type"); if (!y) { y = this.el("type"); this.por(el, y); } y.textContent = n.valor.tipo; for (const q of filhos(el, "dot")) q.remove(); for (let i = 0; i < (n.valor.pontos || 0); i++) this.por(el, this.el("dot")); filho(el, "duration").textContent = Math.round(n.dur); } }
      if (mexi) { const ids = this._apara.antes.map(o => o.id); this.aparas.set(id, { ...this._apara, depois: chave(ids.map(i => v.evs.find(x => idDe(x) === i))) }); } else this.aparas.delete(id);
      v.k = a.k; v.evs = v.evs.filter(x => x.tup || !this.ehVaga(x)); this.auto.delete(id); this.acabar(p, m, dados, v); this.conferirLigaduras(p, m - 1, m + 1); return { ids: e.els.map(n => n.getAttribute("id")), mexi };
    });
  }
  /** Traco a mais (d = 1) ou a menos (d = -1) na haste: colcheia <-> semicolcheia... As notas seguidas continuam seguidas. */
  passo(ids, d) {
    return this.editar(() => {
      const N = ["quarter", "eighth", "16th", "32nd", "64th"], grupos = new Map(), k = d > 0 ? .5 : 2;
      for (const id of ids) { const a = this.achar(id); if (!a || a.e.pausa) continue; const c = [a.p, a.m, a.k].join(); if (!grupos.has(c)) grupos.set(c, { p: a.p, m: a.m, k: a.k, ids: new Set() }); grupos.get(c).ids.add(id); }
      for (const G of grupos.values()) {
        const dados = this.ler(G.p, G.m), v = dados.vozes.get(G.k), l = v.evs.filter(e => e.els.some(n => G.ids.has(n.getAttribute("id")))).sort((a, b) => a.t - b.t), rs = []; v.k = G.k;
        for (const e of l) { const i = N.indexOf(texto(e.els[0], "type")) + d; if (i - d < 0 || i < 0 || i >= N.length) throw new Error("Este valor não muda com mais ou menos um traço."); const u = rs.at(-1), z = u?.at(-1); if (z && !e.tup && !z.tup && Math.abs(z.t + z.dur - e.t) < 1) u.push(e); else rs.push([e]); }
        if (d < 0 && l.some(e => e.tup)) throw new Error("Dentro da quiáltera, mude o valor pelo keypad.");
        const novo = new Map();
        for (const r of rs) { const t0 = r[0].t, fim = r.at(-1).t + r.at(-1).dur, f2 = t0 + (fim - t0) * k;
          if (f2 > dados.len + 1 || v.evs.some(e => !r.includes(e) && !this.ehVaga(e) && e.t < f2 - 1 && e.t + e.dur > t0 + 1)) throw new Error("Não cabe: a nota ficaria mais longa que o espaço livre. Apague antes a seguinte.");
          for (const e of r) novo.set(e, t0 + (e.t - t0) * k); }
        this.tocar(G.p, G.m);
        for (const o of dados.outros) { if (o.el.localName !== "direction" || +texto(o.el, "staff", 1) !== v.s) continue; const e = l.find(e => Math.abs(e.t - o.t) < 1); if (e) o.t = novo.get(e); }
        for (const [e, t] of novo) { e.t = t; e.dur *= k; for (const n of e.els) { const y = filho(n, "type"); y.textContent = N[N.indexOf(y.textContent) + d]; filho(n, "duration").textContent = Math.round(e.dur); } }
        v.evs = v.evs.filter(e => e.tup || !this.ehVaga(e));
        this.acabar(G.p, G.m, dados, v); this.conferirLigaduras(G.p, G.m - 1, G.m + 1);
      }
      return [...ids];
    });
  }
  ligaduraValor(id) {
    return this.editar(() => {
      const a = this.achar(id); if (!a || a.e.pausa) return "Escolha uma nota.";
      let i = a.v.evs.indexOf(a.e), prox = a.v.evs[i + 1], m = a.m;
      if (!prox && m + 1 < this.total) { m++; prox = this.ler(a.p, m).vozes.get(a.k)?.evs[0]; }
      const par = prox?.els.find(x => this.igual(a.n, x));
      if (!par) return "A nota seguinte precisa ter a mesma altura.";
      this.tocar(a.p, a.m); this.tocar(a.p, m);
      if (filhos(a.n, "tie").some(x => x.getAttribute("type") === "start")) { this.soltar(a.n, "start"); this.soltar(par, "stop"); }
      else this.ligar(a.n, par);
      this.acidentes(a.p, m);
      return null;
    });
  }
  ligaduraExpressao(id1, id2) {
    return this.editar(() => {
      const a = this.achar(id1), b = this.achar(id2);
      if (!a || !b || a.p !== b.p || a.e.pausa || b.e.pausa || a.n === b.n) return "Escolha duas notas da mesma parte.";
      this.tocar(a.p, a.m); this.tocar(a.p, b.m);
      const usados = new Set([...a.n.getElementsByTagName("slur"), ...b.n.getElementsByTagName("slur")].map(x => x.getAttribute("number")));
      let k = 1; while (usados.has(String(k))) k++;
      for (const [x, tipo] of [[a.e.els[0], "start"], [b.e.els[0], "stop"]]) {
        const y = this.el("slur"); y.setAttribute("type", tipo); y.setAttribute("number", k); this.notacoes(x).append(y);
      }
      return null;
    });
  }
  /** grupo: articulations | technical | null (fermata) */
  articular(ids, grupo, nome) {
    this.editar(() => {
      for (const id of ids) {
        const a = this.achar(id); if (!a || (a.e.pausa && nome !== "fermata")) continue;
        this.tocar(a.p, a.m);
        const n = a.e.els[0], nt = this.notacoes(n);
        if (!grupo) { const f = filho(nt, nome); if (f) f.remove(); else nt.append(this.el(nome)); }
        else {
          let g = filho(nt, grupo); if (!g) nt.append(g = this.el(grupo));
          const f = filho(g, nome); if (f) f.remove(); else g.append(this.el(nome));
          if (!g.children.length) g.remove();
        }
        this.limparNotacoes(n);
      }
    });
  }
  temArtic(id, nome) { const a = this.achar(id); return !!a && !!filho(a.e.els[0], "notations")?.getElementsByTagName(nome).length; }
  limparArtic(ids) {
    this.editar(() => { for (const id of ids) { const a = this.achar(id); if (!a) continue; this.tocar(a.p, a.m); const nt = filho(a.e.els[0], "notations"); if (!nt) continue; for (const x of ["articulations", "technical", "fermata"]) filhos(nt, x).forEach(y => y.remove()); this.limparNotacoes(a.e.els[0]); } });
  }
  direcao(id, conteudo, depois) {
    this.editar(() => {
      const a = this.achar(id); if (!a) return;
      this.tocar(a.p, a.m);
      const d = this.el("direction"), dt = this.el("direction-type");
      d.setAttribute("placement", conteudo.acima ? "above" : "below");
      dt.append(conteudo.el); d.append(dt, this.el("voice", a.k), this.el("staff", a.s));
      a.dados.outros.push({ el: d, t: depois ? a.t + a.e.dur : a.t });
      this.gravar(a.p, a.m, a.dados);
    });
  }
  dinamica(id, nome, acima) {
    this.editar(() => {
      const a = this.achar(id); if (!a) return;
      this.tocar(a.p, a.m);
      for (const o of a.dados.outros.filter(o => o.t === a.t && o.el.localName === "direction" && +texto(o.el, "staff", 1) === a.s && o.el.getElementsByTagName("dynamics").length))
        a.dados.outros.splice(a.dados.outros.indexOf(o), 1);
      this.gravar(a.p, a.m, a.dados);
      if (!nome) return;
      const x = this.el("dynamics"); x.append(this.el(nome));
      this.direcao(id, { el: x, acima });
    });
  }
  grampo(id1, id2, tipo) {
    this.editar(() => {
      const cria = t => { const w = this.el("wedge"); w.setAttribute("type", t); w.setAttribute("number", "1"); return { el: w }; };
      this.direcao(id1, cria(tipo)); this.direcao(id2, cria("stop"), true);
    });
  }
  textoLivre(id, t, acima) { this.editar(() => { const w = this.el("words", t); if (!acima) w.setAttribute("font-style", "italic"); this.direcao(id, { el: w, acima }); }); }
  tupleto(pos, valor, a, n) {
    return this.editar(() => {
      const { p, s, vi, m, t } = pos, dur = this.real(valor) * n;
      const dados = this.ler(p, m), v = this.voz(p, dados, s, vi);
      if (v.tups.some(g => t >= g.t0 && t < g.t1)) throw new Error("Já existe uma quiáltera aqui.");
      if (t + dur > dados.len + 0.5) throw new Error("A quiáltera não cabe no resto do compasso.");
      this.tocar(p, m);
      this.abrir(v, t, t + dur);
      const g = { t0: t, t1: t + dur, a, n }; v.tups.push(g);
      for (let i = 0; i < a; i++) {
        const t0 = Math.round(i * dur / a), d = Math.round((i + 1) * dur / a) - t0; // 7 e afins nao dividem exato: reparte a sobra
        const el = this.criar({ dur: d, valor, voz: v.k, s, tup: g }); this.auto.add(el.getAttribute("id"));
        v.evs.push({ t: t + t0, dur: d, els: [el], pausa: true, graces: [], tup: g });
      }
      this.acabar(p, m, dados, v);
      this.conferirLigaduras(p, m - 1, m + 1);
      return pos;
    });
  }

  // ---------- compassos, armadura, formula, clave ----------
  acrescentar(n) {
    this.editar(() => {
      this.tocarTudo();
      for (let p = 0; p < this.partes.length; p++) for (let i = 0; i < n; i++) {
        const u = this.comp[p][this.comp[p].length - 1], c = this.el("measure"), e = this.estado(p, this.comp[p].length - 1);
        c.setAttribute("number", (parseInt(u.getAttribute("number")) || this.comp[p].length) + 1);
        const fim = filhos(u, "barline").find(b => texto(b, "bar-style") === "light-heavy" && !filho(b, "repeat"));
        const len = Math.round(e.beats * 4 / e.tipo * this.D), nPautas = this.pautas.find(x => x.p === p).n;
        for (let s = 1; s <= nPautas; s++) {
          if (s > 1) { const b = this.el("backup"); b.append(this.el("duration", len)); c.append(b); }
          const r = this.criar({ dur: len, voz: String((s - 1) * 4 + 1), s }); this.auto.add(r.getAttribute("id")); c.append(r);
        }
        if (fim) c.append(fim);
        this.partes[p].append(c); this.comp[p].push(c);
      }
      this.indexar();
    });
  }
  tirarCompasso(m) {
    if (this.total < 2) return;
    this.editar(() => {
      const est = this.partes.map((_, p) => m + 1 < this.total ? this.estado(p, m) : null);
      this.tocarTudo();
      this.partes.forEach((_, p) => {
        const c = this.comp[p][m];
        if (est[p] && (m === 0 || c.getElementsByTagName("attributes").length)) { // o que valia aqui passa para o proximo
          const a = this.atributos(p, m + 1), novo = this.atribCompleto(p, est[p]);
          for (const x of [...a.children]) for (const y of [...novo.children]) if (y.localName === x.localName && y.getAttribute("number") === x.getAttribute("number")) y.remove();
          for (const y of [...novo.children]) if (m === 0 || !["divisions", "staves"].includes(y.localName)) this.porEm(a, y, ORDEM_ATRIB);
        }
        for (const x of this.comp[p].slice(m + 1)) { const n = x.getAttribute("number"); if (/^\d+$/.test(n)) x.setAttribute("number", n - 1); }
        c.remove();
      });
      this.indexar();
      this.partes.forEach((_, p) => { this.temOrfa = true; this.conferirLigaduras(p, m - 1, m + 1); });
    });
  }
  atribCompleto(p, e, esconderTempo) {
    const a = this.el("attributes"), n = this.pautas.find(x => x.p === p).n;
    a.append(this.el("divisions", this.D));
    const k = this.el("key"); k.append(this.el("fifths", e.fifths)); a.append(k);
    const t = this.el("time"); if (e.sinal) t.setAttribute("symbol", e.sinal); if (esconderTempo) t.setAttribute("print-object", "no");
    t.append(this.el("beats", e.beats), this.el("beat-type", e.tipo)); a.append(t);
    if (n > 1) a.append(this.el("staves", n));
    for (let s = 1; s <= n; s++) a.append(this.elClave(e.claves[s] || { sign: "G", line: 2, oct: 0 }, n > 1 ? s : 0));
    return a;
  }
  elClave(c, num) {
    const x = this.el("clef"); if (num) x.setAttribute("number", num);
    x.append(this.el("sign", c.sign)); if (c.line) x.append(this.el("line", c.line));
    if (c.oct) x.append(this.el("clef-octave-change", c.oct));
    return x;
  }
  mudarAtrib(p, m, novo) {
    this.tocar(p, m);
    const a = this.atributos(p, m), num = novo.getAttribute("number");
    for (const x of filhos(a, novo.localName)) if ((x.getAttribute("number") || "1") === (num || "1")) x.remove();
    this.porEm(a, novo, ORDEM_ATRIB);
    this.estados[p] = [];
  }
  armadura(m, fifths) {
    this.editar(() => this.partes.forEach((_, p) => {
      if (this.clave(p, m, 1, 0).sign === "percussion") return;
      // instrumento transpositor: mantem a diferenca que ja existia entre as partes
      const crom = ((this.estado(p, 0).cromatico % 12) + 12) % 12;
      let f = fifths + (crom ? ((-crom * 7 % 12) + 12) % 12 : 0); while (f > 6) f -= 12; while (f < -6) f += 12;
      if (!crom) f = fifths;
      const k = this.el("key"); k.append(this.el("fifths", f));
      this.mudarAtrib(p, m, k);
      for (let i = m; i < this.total; i++) { if (i > m && this.comp[p][i].getElementsByTagName("key").length) break; this.tocar(p, i); this.acidentes(p, i); }
    }));
  }
  formula(m, beats, tipo) {
    this.editar(() => {
      const len = beats * 4 / tipo * this.D;
      let fim = m + 1; while (fim < this.total && !this.comp[0][fim].getElementsByTagName("time").length) fim++;
      const vazias = (p, i) => [...this.ler(p, i).vozes.values()].every(v => v.evs.every(e => e.pausa));
      const ini = m === 0 && fim > 1 && this.ler(0, 0).len < this.nominal(0, 0) - 1 ? 1 : m; // anacruse fica como esta
      for (let p = 0, r = false; p < this.partes.length && !r; p++) for (let i = ini; i < fim; i++) if (!vazias(p, i) && Math.abs(this.ler(p, i).len - len) > 0.5) { this.redividir(m, ini, fim, Math.round(len), beats, tipo); return; }
      this.partes.forEach((_, p) => {
        const t = this.el("time"); t.append(this.el("beats", beats), this.el("beat-type", tipo));
        this.mudarAtrib(p, m, t);
        for (let i = m; i < fim; i++) {
          this.tocar(p, i);
          const d = this.ler(p, i);
          if (vazias(p, i)) { d.len = Math.round(len); d.outros.forEach(o => o.t = Math.min(o.t, d.len)); for (const [k, v] of d.vozes) { v.k = k; v.evs = []; v.tups = []; this.completar(p, i, d, v); } this.gravar(p, i, d); }
        }
      });
    });
  }
  /** Troca a formula de compassos ja escritos: a musica corre pelas barras novas, com ligadura nas notas partidas (como no Sibelius). */
  redividir(m, ini, fim, len, beats, tipo) {
    const lens = []; for (let i = ini; i < fim; i++) lens.push(this.ler(0, i).len); const total = lens.reduce((a, b) => a + b, 0), n = Math.max(1, Math.ceil((total - 1) / len));
    const partes = this.partes.map((_, p) => {
      const vozes = new Map(), outros = [], base = []; let o = 0;
      for (let i = ini; i < fim; i++) { const d = this.ler(p, i);
        for (const [k, v] of d.vozes) { if (!base.some(x => x.s === v.s)) base.push({ k, s: v.s }); if (!vozes.has(k)) vozes.set(k, { s: v.s, evs: [], tups: [] }); const w = vozes.get(k); for (const g of v.tups) if (v.evs.some(e => e.tup === g && !this.ehVaga(e))) w.tups.push({ g, t0: g.t0 + o, t1: g.t1 + o }); for (const e of v.evs) if (!this.ehVaga(e)) w.evs.push({ ...e, t: e.t + o }); }
        for (const x of d.outros) outros.push({ el: x.el, t: x.t + o, ini: o, fim: o + d.len }); o += lens[i - ini]; }
      for (const v of vozes.values()) for (const g of v.tups) if (Math.floor((g.t0 + 1) / len) !== Math.floor((g.t1 - 1) / len)) throw new Error(`Uma quiáltera ficaria atravessada na barra nova. Desfaça a quiáltera perto do compasso ${ini + 1 + lens.findIndex((_, i) => lens.slice(0, i + 1).reduce((a, b) => a + b, 0) > g.t0 + 1)} e tente de novo.`);
      return { vozes, outros, base };
    });
    this.tocarTudo(); const dif = n - (fim - ini); if (dif > 0) this.inserirCompassos(fim, dif); for (let i = 0; i < -dif; i++) this.tirarCompasso(fim - 1 - i);
    const pinta = (e, x, dur, parte, ult) => e.els.map(o => { // um pedaco da nota: o primeiro guarda tudo, os outros so a altura
      const nn = parte ? o.cloneNode(true) : o; if (parte) { nn.setAttribute("id", this.novoId()); for (const k of ["lyric", "notations", "tie", "beam", "accidental"]) filhos(nn, k).forEach(q => q.remove()); }
      for (const k of ["type", "dot"]) filhos(nn, k).forEach(q => q.remove()); filho(nn, "duration").textContent = Math.round(dur); this.por(nn, this.el("type", x.tipo)); for (let i = 0; i < (x.pontos || 0); i++) this.por(nn, this.el("dot")); void ult; return nn; });
    this.partes.forEach((_, p) => {
      const { vozes, outros, base } = partes[p], d = Array.from({ length: n }, () => ({ outros: [], vozes: new Map(), len })), cai = t => Math.max(0, Math.min(n - 1, Math.floor((t + .5) / len)));
      for (const o of outros) { const nome = o.el.localName, dir = nome === "barline" && o.el.getAttribute("location") !== "left", i = dir ? Math.max(0, Math.min(n - 1, Math.ceil((o.fim - .5) / len) - 1)) : cai(o.t); if (nome === "attributes") filhos(o.el, "time").forEach(x => x.remove()); if (nome === "attributes" && !o.el.children.length) continue;
        const inicio = nome === "print" || nome === "barline" || (nome === "attributes" && (o.t <= o.ini + 1 && !filho(o.el, "clef") || filho(o.el, "divisions"))); d[i].outros.push({ el: o.el, t: dir ? len : inicio ? 0 : Math.min(len, o.t - i * len) }); }
      for (let i = 0; i < n; i++) for (const b of base) d[i].vozes.set(b.k, { evs: [], tups: [], s: b.s, k: b.k });
      for (const [k, v] of vozes) { const em = i => { if (!d[i].vozes.has(k)) d[i].vozes.set(k, { evs: [], tups: [], s: v.s, k }); return d[i].vozes.get(k); }, mapa = new Map();
        for (const g of v.tups) { const i = cai(g.t0), x = { ...g.g, t0: g.t0 - i * len, t1: g.t1 - i * len }; mapa.set(g.g, x); em(i).tups.push(x); }
        for (const e of v.evs) { const i = cai(e.t), t = e.t - i * len; if (t + e.dur <= len + .5 || e.tup) { em(i).evs.push({ ...e, t, tup: mapa.get(e.tup) }); continue; }
          const segue = e.els.map(x => filhos(x, "tie").some(y => y.getAttribute("type") === "start")); let falta = e.dur, j = i, tt = t, ant = null, c = 0; if (!e.pausa) e.els.forEach(x => this.soltar(x, "start"));
          while (falta > .5 && j < n) { const aqui = Math.min(falta, len - tt), um = this.simples(aqui); for (const x of um ? [{ ...um, dur: aqui }] : this.partir(tt, aqui)) { const els = pinta(e, x, x.dur, c++); em(j).evs.push({ t: tt, dur: x.dur, els, pausa: e.pausa, graces: c === 1 ? e.graces : [] }); if (ant && !e.pausa) ant.forEach((a, q) => this.ligar(a, els[q])); ant = els; tt += x.dur; } falta -= aqui; j++; tt = 0; }
          if (!e.pausa) ant.forEach((x, q) => { if (segue[q]) { const a = this.el("tie"), b = this.el("tied"); a.setAttribute("type", "start"); b.setAttribute("type", "start"); this.por(x, a); this.notacoes(x).append(b); } }); } }
      this.estados[p] = [];
      d.forEach((x, i) => { this.gravar(p, ini + i, x); });
      const t = this.el("time"); t.append(this.el("beats", beats), this.el("beat-type", tipo)); this.mudarAtrib(p, m, t);
      for (let i = 0; i < n; i++) { const y = this.ler(p, ini + i); y.len = len; for (const [k, v] of d[i].vozes) { if (!y.vozes.has(k)) y.vozes.set(k, { evs: [], tups: [], s: v.s }); const w = y.vozes.get(k); w.k = k; w.tups = v.tups; w.evs = v.evs; } for (const [k, w] of y.vozes) { w.k = k; this.acabar(p, ini + i, y, w); } }
      this.temOrfa = true; this.conferirLigaduras(p, m - 1, ini + n);
    });
  }
  /** Crescendo ou diminuendo entre dois tempos quaisquer, {m, t}. O que ja havia no meio e trocado. */
  grampoEm(p, s, de, ate, tipo, acima) {
    this.editar(() => {
      const w = o => o.el.localName === "direction" && +texto(o.el, "staff", 1) === s && o.el.getElementsByTagName("wedge")[0]; let tirar = 0;
      for (let m = de.m; m < this.total; m++) { const d = this.ler(p, m), fora = new Set(); for (const o of d.outros) { const x = w(o); if (!x) continue; const para = x.getAttribute("type") === "stop", antes = m < ate.m || (m === ate.m && o.t < ate.t - 1); if (!para && antes && (m > de.m || o.t >= de.t - 1)) { fora.add(o); tirar++; } else if (para && tirar) { fora.add(o); tirar--; } } if (fora.size) { this.tocar(p, m); d.outros = d.outros.filter(o => !fora.has(o)); this.gravar(p, m, d); } if (m >= ate.m && !tirar) break; }
      const por = ({ m, t }, tp) => { this.tocar(p, m); const d = this.ler(p, m), x = this.el("direction"), dt = this.el("direction-type"), y = this.el("wedge"), v = [...d.vozes].find(([, v]) => v.s === s); y.setAttribute("type", tp); y.setAttribute("number", "1"); x.setAttribute("placement", acima ? "above" : "below"); dt.append(y); x.append(dt, this.el("voice", v ? v[0] : 1), this.el("staff", s)); const o = { el: x, t: Math.round(t) }; if (tp === "stop") d.outros.unshift(o); else d.outros.push(o); this.gravar(p, m, d); };
      por(de, tipo); por(ate, "stop");
    });
  }
  mudarClave(p, m, s, c) { this.editar(() => this.mudarAtrib(p, m, this.elClave(c, this.pautas.find(x => x.p === p).n > 1 ? s : 0))); }

  // ---------- blocos de compassos (copiar, colar, transpor...) ----------
  /** Poe n compassos vazios antes do compasso m. */
  inserirCompassos(m, n) {
    if (m >= this.total) return this.acrescentar(n);
    this.editar(() => {
      const est = this.partes.map((_, p) => this.estado(p, Math.max(0, m - 1)));
      this.tocarTudo();
      this.partes.forEach((parte, p) => {
        const alvo = this.comp[p][m], e = est[p], len = Math.round(e.beats * 4 / e.tipo * this.D), nP = this.pautas.find(x => x.p === p).n, num = parseInt(alvo.getAttribute("number")) || m + 1, novos = [];
        for (let i = 0; i < n; i++) {
          const c = this.el("measure"); c.setAttribute("number", num + i);
          for (let s = 1; s <= nP; s++) {
            if (s > 1) { const b = this.el("backup"); b.append(this.el("duration", len)); c.append(b); }
            const r = this.criar({ dur: len, voz: String((s - 1) * 4 + 1), s }); this.auto.add(r.getAttribute("id")); c.append(r);
          }
          alvo.before(c); novos.push(c);
        }
        if (m === 0) { const a = filho(alvo, "attributes"); if (a) novos[0].prepend(a); }
        for (const x of this.comp[p].slice(m)) { const k = x.getAttribute("number"); if (/^\d+$/.test(k)) x.setAttribute("number", +k + n); }
      });
      this.indexar();
      this.partes.forEach((_, p) => { this.temOrfa = true; this.conferirLigaduras(p, m - 1, m + n); });
    });
  }
  /** pautas: lista de {p,s}. Guarda tudo o que esta escrito nelas entre os compassos m0 e m1. */
  copiar(pautas, m0, m1) {
    const compassos = [];
    for (let m = m0; m <= m1; m++) compassos.push(pautas.map(({ p, s }) => {
      const d = this.ler(p, m), vozes = [];
      for (const [k, v] of d.vozes) if (v.s === s) vozes.push({ vi: this.indiceVoz(p, m, k), evs: v.evs.map(e => ({ t: e.t, dur: e.dur, pausa: e.pausa, vaga: this.ehVaga(e), els: e.els.map(x => x.cloneNode(true)), graces: e.graces.map(x => x.cloneNode(true)), gracesFim: e.gracesFim?.map(x => x.cloneNode(true)) })) });
      return { len: d.len, D: this.D, vozes, dir: d.outros.filter(o => o.el.localName === "direction" && +texto(o.el, "staff", 1) === s).map(o => ({ t: o.t, el: o.el.cloneNode(true) })) };
    }));
    return { tipo: "barras", n: pautas.length, compassos };
  }
  colar(clip, i0, m0, pautas) {
    this.editar(() => {
      if (m0 + clip.compassos.length > this.total) this.acrescentar(m0 + clip.compassos.length - this.total);
      clip.compassos.forEach((linha, j) => linha.forEach((c, i) => {
        const q = pautas[i0 + i], m = m0 + j; if (!q) return;
        const d = this.ler(q.p, m), f = this.D / c.D;
        if (Math.abs(d.len - c.len * f) > 1) throw new Error(`O compasso ${m + 1} tem outro tamanho. Não dá para colar aqui.`);
        this.tocar(q.p, m); this.limparPauta(d, q.s);
        for (const o of c.dir) { const el = this.doc.importNode(o.el, true), st = filho(el, "staff"); if (st) st.textContent = q.s; else el.append(this.el("staff", q.s)); d.outros.push({ el, t: o.t * f }); }
        const novas = c.vozes.length ? c.vozes : [{ vi: 0, evs: [] }];
        for (const w of novas) {
          const v = this.voz(q.p, d, q.s, w.vi);
          const pronto = x => { const n = this.doc.importNode(x, true); n.setAttribute("id", this.novoId()); const t = (nome, val) => { const y = filho(n, nome); if (y) y.textContent = val; else this.por(n, this.el(nome, val)); }; t("voice", v.k); t("staff", q.s); if (f !== 1 && filho(n, "duration")) t("duration", Math.round(+texto(n, "duration") * f)); return n; };
          v.evs = w.evs.map(e => { const r = { t: e.t * f, dur: e.dur * f, pausa: e.pausa, els: e.els.map(pronto), graces: e.graces.map(pronto), gracesFim: e.gracesFim?.map(pronto) }, tm = filho(r.els[0], "time-modification"); r.tm = tm ? { a: +texto(tm, "actual-notes"), n: +texto(tm, "normal-notes") } : null; if (e.vaga) this.auto.add(r.els[0].getAttribute("id")); return r; });
          v.tups = []; this.acharTupletos(v); this.acabar(q.p, m, d, v);
        }
        this.temOrfa = true; this.acidentes(q.p, m);
      }));
      for (const p of new Set(pautas.slice(i0, i0 + clip.n).map(q => q.p))) this.conferirLigaduras(p, m0 - 1, m0 + clip.compassos.length);
    });
  }
  limparPauta(d, s) { for (const [k, v] of [...d.vozes]) if (v.s === s) d.vozes.delete(k); d.outros = d.outros.filter(o => !(o.el.localName === "direction" && +texto(o.el, "staff", 1) === s)); }
  esvaziar(pautas, m0, m1) {
    this.editar(() => { for (const { p, s } of pautas) {
      for (let m = m0; m <= m1; m++) { const d = this.ler(p, m); this.tocar(p, m); this.limparPauta(d, s); const v = this.voz(p, d, s, 0); this.acabar(p, m, d, v); }
      this.temOrfa = true; this.conferirLigaduras(p, m0 - 1, m1 + 1);
    } });
  }
  /** Notas soltas (laco): guarda valor, alturas, articulacoes e a distancia da primeira. */
  /** dirs: [{p, s, m, t, el, fim}] = dinamicas, textos e crescendos que vao junto. Ligaduras e quialteras inteiras tambem vao. */
  copiarNotas(ids, dirs = []) {
    const mais = new Set(ids); for (const id of ids) { const a = this.achar(id); if (a?.e.tup) for (const e of a.v.evs) if (e.tup && e.tup.t0 === a.e.tup.t0 && e !== a.e) for (const n of e.els) mais.add(n.getAttribute("id")); } ids = [...mais];
    const evs = new Map(); let ini = null;
    for (const id of ids) { const a = this.achar(id); if (!a) continue; const k = a.e.els[0].getAttribute("id"); if (!evs.has(k)) evs.set(k, { a, ids: [] }); evs.get(k).ids.push(id); }
    const abs = a => { let t = a.t; for (let i = 0; i < a.m; i++) t += this.ler(a.p, i).len; return t; }, l = [...evs.values()].map(x => ({ ...x, t: abs(x.a), i: this.pautas.findIndex(q => q.p === x.a.p && q.s === x.a.s), vi: this.indiceVoz(x.a.p, x.a.m, x.a.k) }));
    if (!l.length && !dirs.length) return null; l.sort((a, b) => a.t - b.t);
    const pa = (s, p) => this.pautas.findIndex(q => q.p === p && q.s === s), sd = dirs.map(o => ({ o, t: abs(o), t2: o.fim ? abs({ p: o.p, ...o.fim }) : null, i: pa(o.s, o.p) })); ini = Math.min(...l.map(x => x.t), ...sd.map(x => x.t)); const i0 = Math.min(...l.map(x => x.i), ...sd.map(x => x.i));
    const t0 = [...l.map(x => [x.t, x.a.t]), ...sd.map(x => [x.t, x.o.t])].sort((a, b) => a[0] - b[0])[0][1], quais = new Set(l.map(x => x.a.e.els[0].getAttribute("id"))), locais = new Map(l.map(x => [x.i + "," + x.a.m, x.a])), ms = l.map(x => x.a.m);
    const cheio = l.length > 0 && [...locais.values()].every(a => { let inteiro = false; for (const v of a.dados.vozes.values()) if (v.s === a.s) { const e = v.evs.filter(e => !this.ehVaga(e)); if (!e.every(e => quais.has(e.els[0].getAttribute("id")))) return false; if (Math.abs(e.reduce((s, e) => s + e.dur, 0) - a.dados.len) < 2) inteiro = true; } return inteiro; });
    const tups = [], slurs = [], ties = []; for (const x of l) { const g = x.a.e.tup; if (!g) continue; const t = x.t - x.a.t + g.t0; if (!tups.some(u => u.t === t - ini && u.i === x.i - i0 && u.vi === x.vi)) tups.push({ t: t - ini, i: x.i - i0, vi: x.vi, a: g.a, n: g.n, valor: this.simples((g.t1 - g.t0) / g.n) }); }
    const ab = []; l.forEach((x, k) => { const s = x.a.e.els.flatMap(n => [...n.getElementsByTagName("slur")]); for (const y of s) if (y.getAttribute("type") === "stop") { const j = ab.findIndex(o => o.p === x.a.p && o.n === (y.getAttribute("number") || "1")); if (j >= 0) slurs.push([ab.splice(j, 1)[0].k, k]); } for (const y of s) if (y.getAttribute("type") === "start") ab.push({ k, p: x.a.p, n: y.getAttribute("number") || "1" });
      x.ids.forEach((id, j) => { const n = this.nota(id); if (filhos(n, "tie").some(q => q.getAttribute("type") === "start") && l.some(w => w.i === x.i && w.vi === x.vi && Math.abs(w.t - x.t - x.a.e.dur) < 1 && w.ids.some(z => this.igual(this.nota(z), n)))) ties.push([k, j]); }); });
    return { t0, cheio, compassos: ms.length ? Math.max(...ms) - Math.min(...ms) + 1 : 0, tups, slurs, ties, dirs: sd.map(x => ({ t: x.t - ini, t2: x.t2 === null ? null : x.t2 - ini, i: x.i - i0, el: x.o.el.cloneNode(true) })),  tipo: "notas", D: this.D, evs: l.sort((a, b) => a.t - b.t).map(x => ({ t: x.t - ini, i: x.i - i0, vi: x.vi, valor: this.valorDe(x.ids[0]), alturas: x.a.e.pausa ? null : x.ids.map(id => this.altura(this.nota(id))), sinais: [...(filho(x.a.e.els[0], "notations")?.children || [])].filter(c => ["articulations", "technical", "fermata", "ornaments"].includes(c.localName)).map(c => c.cloneNode(true)) })) };
  }
  colarNotas(clip, pos) {
    return this.editar(() => {
      const i0 = this.pautas.findIndex(q => q.p === pos.p && q.s === pos.s), ids = [], feitas = [];
      const onde = (q, dt, fim) => { let m = pos.m, t = pos.t + dt * this.D / clip.D; for (;;) { if (m >= this.total) this.acrescentar(m - this.total + 1); const len = this.ler(q.p, m).len; if (t < len - .5 || (fim && t < len + .5)) return { m, t }; t -= len; m++; } };
      for (const g of clip.tups || []) { const q = this.pautas[i0 + g.i]; if (!q) continue; const { m, t } = onde(q, g.t), len = this.ler(q.p, m).len; if (t + this.real(g.valor) * g.n > len + 1) throw new Error("A quiáltera ficaria atravessada na barra. Cole em outro tempo."); this.tupleto({ p: q.p, s: q.s, vi: g.vi, m, t }, g.valor, g.a, g.n); }
      for (const [k, e] of clip.evs.entries()) {
        const q = this.pautas[i0 + e.i]; if (!q || !e.valor) continue;
        const { m, t } = onde(q, e.t);
        const r = this.inserir({ p: q.p, s: q.s, vi: e.vi, m, t }, e.valor, e.alturas); r.ids.forEach(id => this.auto.delete(id)); ids.push(...r.ids); feitas[k] = r.ids;
        if (e.sinais.length && e.alturas) { const n = this.nota(r.ids[0]); if (n) for (const c of e.sinais) this.notacoes(n).append(this.doc.importNode(c, true)); }
      }
      for (const [k, j] of clip.ties || []) { const id = feitas[k]?.[j], n = id && this.nota(id); if (n && !filhos(n, "tie").some(x => x.getAttribute("type") === "start")) this.ligaduraValor(id); }
      for (const [a, b] of clip.slurs || []) if (feitas[a] && feitas[b]) this.ligaduraExpressao(feitas[a][0], feitas[b][0]);
      for (const o of clip.dirs || []) { const q = this.pautas[i0 + o.i]; if (!q) continue; const de = onde(q, o.t), w = o.el.getElementsByTagName("wedge")[0], acima = o.el.getAttribute("placement") === "above"; if (w) { if (o.t2 !== null) this.grampoEm(q.p, q.s, de, onde(q, o.t2, true), w.getAttribute("type"), acima); continue; }
        this.tocar(q.p, de.m); const d = this.ler(q.p, de.m), el = this.doc.importNode(o.el, true); for (const x of filhos(el, "voice")) x.remove(); const st = filho(el, "staff"); if (st) st.textContent = q.s; else if (q.n > 1) el.append(this.el("staff", q.s));
        if (el.getElementsByTagName("dynamics").length) d.outros = d.outros.filter(x => !(Math.abs(x.t - de.t) < 1 && x.el.localName === "direction" && +texto(x.el, "staff", 1) === q.s && x.el.getElementsByTagName("dynamics").length)); d.outros.push({ el, t: de.t }); this.gravar(q.p, de.m, d); }
      return ids;
    });
  }
  /** Notas de um trecho de compassos. */
  notasDe(pautas, m0, m1) { const r = []; for (const { p, s } of pautas) for (let m = m0; m <= m1; m++) for (const v of this.ler(p, m).vozes.values()) if (v.s === s) for (const e of v.evs) if (!e.pausa) r.push(...e.els.map(n => n.getAttribute("id"))); return r; }
  transpor(ids, graus, semis) {
    const S = [0, 2, 4, 5, 7, 9, 11];
    this.mudarAltura(ids, x => {
      if (x.unp) return x; const alvo = x.oit * 12 + S[x.grau] + x.alter + semis; let i = x.oit * 7 + x.grau + graus, r;
      for (const d of [0, 1, -1]) { const g = (((i + d) % 7) + 7) % 7, o = Math.floor((i + d) / 7), a = alvo - o * 12 - S[g]; if (!r || Math.abs(a) < Math.abs(r.alter) && Math.abs(r.alter) > 1) r = { grau: g, oit: o, alter: a }; }
      return r;
    });
  }
  /** Fixa a direcao das hastes: dir = Map(id -> "up"|"down"). */
  hastes(dir) { this.editar(() => { for (const [id, d] of dir) { const a = this.achar(id); if (!a || a.e.pausa) continue; this.tocar(a.p, a.m); for (const n of a.e.els) { filho(n, "stem")?.remove(); if (d) this.por(n, this.el("stem", d)); } } }); }
  trocarVozes(pautas, m0, m1, x, y) {
    this.editar(() => { for (const { p, s } of pautas) for (let m = m0; m <= m1; m++) {
      const d = this.ler(p, m), a = this.numeroVoz(p, d, s, x), b = this.numeroVoz(p, d, s, y), va = d.vozes.get(a), vb = d.vozes.get(b); if (!va && !vb) continue;
      this.tocar(p, m); d.vozes.delete(a); d.vozes.delete(b);
      for (const [v, k] of [[va, b], [vb, a]]) { if (!v) continue; for (const e of v.evs) for (const n of [...e.graces, ...e.els]) { const w = filho(n, "voice"); if (w) w.textContent = k; filho(n, "stem")?.remove(); } if (v.evs.some(e => !this.ehVaga(e)) || k === this.numeroVoz(p, d, s, 0)) d.vozes.set(k, { ...v, k }); }
      if (![...d.vozes.values()].some(v => v.s === s)) { const v = this.voz(p, d, s, 0); this.completar(p, m, d, v); }
      this.gravar(p, m, d); this.temOrfa = true; this.conferirLigaduras(p, m - 1, m + 1);
    } });
  }
  /** Transforma notas seguidas em quialtera (3 no lugar de 2, 5/6/7 no lugar de 4). */
  virarQuialtera(ids) {
    return this.editar(() => {
      const l = [...new Map(ids.map(id => this.achar(id)).filter(Boolean).map(a => [a.e.els[0], a])).values()].sort((a, b) => a.t - b.t), A = l[0], a = l.length, n = { 2: 3, 3: 2, 4: 3, 5: 4, 6: 4, 7: 4, 9: 8 }[a];
      if (!n) throw new Error("Escolha de 2 a 7 notas seguidas."); if (l.some(x => x.m !== A.m || x.p !== A.p || x.k !== A.k)) throw new Error("As notas precisam estar no mesmo compasso e na mesma voz.");
      if (l.some(x => x.e.tup)) throw new Error("Essas notas já estão numa quiáltera."); if (l.some(x => Math.abs(x.e.dur - A.e.dur) > .5)) throw new Error("As notas precisam ter o mesmo valor.");
      const { dados, v } = A, t0 = A.t, u = A.e.dur * n / a, evs = l.map(x => v.evs.find(e => e.els[0] === x.e.els[0]));
      if (n > a && evs.length && t0 + u * a > dados.len + 1) throw new Error("A quiáltera não cabe no compasso.");
      const novo = t0 + u * a; this.tocar(A.p, A.m); v.evs = v.evs.filter(e => evs.includes(e) || !this.ehVaga(e));
      if (n > a) { if (v.evs.some(e => !evs.includes(e) && e.t < novo - .5 && e.t + e.dur > t0 + .5)) throw new Error("Não há espaço para a quiáltera."); }
      const g = { t0, t1: novo, a, n }; v.tups.push(g);
      evs.forEach((e, i) => { e.t = t0 + i * u; e.dur = u; e.tup = g; for (const x of e.els) { filho(x, "duration").textContent = Math.round(u); filho(x, "time-modification")?.remove(); const tm = this.el("time-modification"); tm.append(this.el("actual-notes", a), this.el("normal-notes", n)); this.por(x, tm); } });
      this.acabar(A.p, A.m, dados, v); this.conferirLigaduras(A.p, A.m - 1, A.m + 1);
    });
  }
  desfazerQuialtera(id) {
    this.editar(() => {
      const A = this.achar(id), g = A?.e.tup; if (!g) return; const { dados, v } = A, evs = v.evs.filter(e => e.tup === g), f = g.a / g.n; let fim = g.t0; for (const e of evs) fim += e.dur * f;
      v.evs = v.evs.filter(e => e.tup === g || !this.ehVaga(e));
      if (fim > dados.len + .5 || v.evs.some(e => e.tup !== g && e.t < fim - .5 && e.t >= g.t1 - .5)) throw new Error("Sem a quiáltera, as notas não cabem no compasso.");
      this.tocar(A.p, A.m); let t = g.t0; v.tups.splice(v.tups.indexOf(g), 1);
      for (const e of evs) { e.t = t; e.dur *= f; t += e.dur; e.tup = null; e.tm = null; for (const x of e.els) { filho(x, "duration").textContent = Math.round(e.dur); filho(x, "time-modification")?.remove(); } }
      this.acabar(A.p, A.m, dados, v); this.conferirLigaduras(A.p, A.m - 1, A.m + 1);
    });
  }
  linhaBarra(p, m, lado) {
    const c = this.comp[p][m]; let b = filhos(c, "barline").find(x => (x.getAttribute("location") || "right") === lado);
    if (!b) { b = this.el("barline"); b.setAttribute("location", lado); if (lado === "left") c.prepend(b); else c.append(b); }
    return b;
  }
  /** Barra no fim do compasso m: regular, light-light, light-heavy, dashed, dotted, none, repete (fim) ou inicia (comeco da repeticao no compasso m). */
  barra(m, tipo) {
    this.editar(() => this.partes.forEach((_, p) => {
      this.tocar(p, m); const lado = tipo === "inicia" ? "left" : "right", b = this.linhaBarra(p, m, lado), casa = filho(b, "ending"); for (const x of [...b.children]) if (x !== casa) x.remove();
      const rep = d => { const r = this.el("repeat"); r.setAttribute("direction", d); return r; };
      if (tipo === "repete") { b.prepend(this.el("bar-style", "light-heavy")); b.append(rep("backward")); } else if (tipo === "inicia") { b.prepend(this.el("bar-style", "heavy-light")); b.append(rep("forward")); }
      else if (tipo !== "regular") b.prepend(this.el("bar-style", tipo)); if (!b.children.length) b.remove();
    }));
  }
  tirarRepeticao(m) { this.editar(() => this.partes.forEach((_, p) => { this.tocar(p, m); for (const b of filhos(this.comp[p][m], "barline")) if (filho(b, "repeat") || filho(b, "ending")) b.remove(); })); }
  casa(m0, m1, num) {
    this.editar(() => this.partes.forEach((_, p) => {
      this.tocar(p, m0); this.tocar(p, m1); const poe = (m, lado, tipo) => { const b = this.linhaBarra(p, m, lado); filho(b, "ending")?.remove(); const e = this.el("ending", tipo === "start" ? num + "." : undefined); e.setAttribute("number", num); e.setAttribute("type", tipo); const r = filho(b, "repeat"); if (r) r.before(e); else b.append(e); };
      poe(m0, "left", "start"); poe(m1, "right", num === 1 ? "stop" : "discontinue");
    }));
  }
  ehAndamento(d) { return d.localName === "direction" && !!(d.getElementsByTagName("metronome").length || filho(d, "sound")?.hasAttribute("tempo")); }
  andamentoDe(m) { const d = filhos(this.comp[0][m], "direction").find(d => this.ehAndamento(d)), me = d?.getElementsByTagName("metronome")[0]; return { txt: d?.getElementsByTagName("words")[0]?.textContent || "", bpm: me ? +texto(me, "per-minute") || 0 : 0, unidade: me ? texto(me, "beat-unit", "quarter") : "quarter", ponto: !!me && !!filho(me, "beat-unit-dot") }; }
  andamento(m, txt, bpm, unidade = "quarter", ponto = false) {
    this.editar(() => {
      this.tocar(0, m); const c = this.comp[0][m]; for (const d of filhos(c, "direction")) if (this.ehAndamento(d)) d.remove();
      if (!txt && !bpm) return; const d = this.el("direction"); d.setAttribute("placement", "above");
      if (txt) { const t = this.el("direction-type"), w = this.el("words", txt); w.setAttribute("font-weight", "bold"); t.append(w); d.append(t); }
      if (bpm) { const t = this.el("direction-type"), x = this.el("metronome"); x.append(this.el("beat-unit", unidade)); if (ponto) x.append(this.el("beat-unit-dot")); x.append(this.el("per-minute", bpm)); t.append(x); d.append(t); }
      d.append(this.el("staff", 1)); const usual = { grave: 40, largo: 50, larghetto: 60, lento: 52, adagio: 70, adagietto: 74, andante: 90, andantino: 94, moderato: 110, allegretto: 114, allegro: 130, vivace: 160, vivo: 150, presto: 180, prestissimo: 200, maestoso: 88 }[(txt || "").toLowerCase().split(/[ ,]/)[0]], som = bpm ? bpm * ({ whole: 4, half: 2, eighth: .5, "16th": .25 }[unidade] || 1) * (ponto ? 1.5 : 1) : usual; // com som, o MuseScore entende como andamento
      if (som) { const s = this.el("sound"); s.setAttribute("tempo", som); d.append(s); }
      const dados = this.ler(0, m); dados.outros.push({ el: d, t: 0 }); this.gravar(0, m, dados);
    });
  }

  // ---------- saida ----------
  /** MusicXML so dos compassos [a,b) das partes pedidas, para desenhar uma linha da tela. */
  trecho(a, b, partes) {
    const raiz = this.doc.documentElement, r = this.el("score-partwise"); r.setAttribute("version", "4.0");
    const pl = this.el("part-list"), todas = partes.length === this.partes.length;
    for (const x of filho(raiz, "part-list").children) {
      if (x.localName === "part-group" ? !todas : !partes.some(p => this.partes[p].getAttribute("id") === x.getAttribute("id"))) continue;
      const c = x.cloneNode(true);
      if (c.localName === "score-part" && a > 0) { const n = filho(c, "part-name"); if (n) n.textContent = texto(c, "part-abbreviation", n.textContent); }
      pl.append(c);
    }
    r.append(pl);
    for (const p of partes) {
      const np = this.el("part"); np.setAttribute("id", this.partes[p].getAttribute("id"));
      for (let m = a; m < b; m++) {
        const c = this.comp[p][m].cloneNode(true);
        filhos(c, "print").forEach(x => x.remove()); for (const x of [...c.childNodes]) if (x.nodeType === 7) x.remove();
        if (m === a) {
          const mudaTempo = m === 0 || filhos(c, "attributes").some(x => filho(x, "time"));
          const prim = [...c.children].find(x => ["attributes", "note", "forward"].includes(x.localName));
          if (prim && prim.localName === "attributes") prim.remove();
          c.prepend(this.atribCompleto(p, this.estado(p, m), !mudaTempo));
        }
        np.append(c);
      }
      r.append(np);
    }
    return new XMLSerializer().serializeToString(r);
  }
  exportar() {
    const d = this.doc.cloneNode(true);
    for (const n of d.getElementsByTagName("note")) { if (this.auto.has(n.getAttribute("id")) && filho(n, "rest")) n.append(d.createProcessingInstruction("vaga", "")); n.removeAttribute("id"); } // so este app le: pausa que ninguem escreveu
    const s = new XMLSerializer().serializeToString(d.documentElement);
    return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n' + s;
  }
  get titulo() { return texto(filho(this.doc.documentElement, "work"), "work-title") || texto(this.doc.documentElement, "movement-title") || "Sem título"; }

  static nova({ titulo, partes, compassos, beats, tipo, fifths }) {
    const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    let pl = "", corpo = "";
    partes.forEach((x, i) => {
      const id = "P" + (i + 1), len = beats * 4 / tipo * 960, cr = (((x.cromatico || 0) % 12) + 12) % 12;
      let f = fifths + (cr ? ((-cr * 7 % 12) + 12) % 12 : 0); while (f > 6) f -= 12; if (!cr) f = fifths;
      pl += `<score-part id="${id}"><part-name>${esc(x.nome)}</part-name><part-abbreviation>${esc(x.abrev || x.nome)}</part-abbreviation><score-instrument id="${id}-I1"><instrument-name>${esc(x.nome)}</instrument-name></score-instrument><midi-instrument id="${id}-I1"><midi-channel>${i % 15 + 1 + (i % 15 >= 9 ? 1 : 0)}</midi-channel><midi-program>${x.midi || 1}</midi-program></midi-instrument></score-part>`;
      corpo += `<part id="${id}">`;
      for (let m = 1; m <= compassos; m++) {
        corpo += `<measure number="${m}">`;
        if (m === 1) corpo += `<attributes><divisions>960</divisions><key><fifths>${f}</fifths></key><time><beats>${beats}</beats><beat-type>${tipo}</beat-type></time>${x.claves.length > 1 ? `<staves>${x.claves.length}</staves>` : ""}` +
          x.claves.map((c, s) => `<clef number="${s + 1}"><sign>${c[0]}</sign><line>${c[1]}</line>${c[2] ? `<clef-octave-change>${c[2]}</clef-octave-change>` : ""}</clef>`).join("") +
          (x.cromatico ? `<transpose>${x.diatonico !== undefined ? `<diatonic>${x.diatonico}</diatonic>` : ""}<chromatic>${x.cromatico % 12}</chromatic>${Math.trunc(x.cromatico / 12) ? `<octave-change>${Math.trunc(x.cromatico / 12)}</octave-change>` : ""}</transpose>` : "") + `</attributes>`;
        x.claves.forEach((_, s) => { corpo += (s ? `<backup><duration>${len}</duration></backup>` : "") + `<note><rest measure="yes"/><duration>${len}</duration><voice>${s * 4 + 1}</voice><staff>${s + 1}</staff><?vaga?></note>`; });
        if (m === compassos) corpo += `<barline location="right"><bar-style>light-heavy</bar-style></barline>`;
        corpo += `</measure>`;
      }
      corpo += `</part>`;
    });
    return new Partitura(`<score-partwise version="4.0"><work><work-title>${esc(titulo)}</work-title></work><part-list>${pl}</part-list>${corpo}</score-partwise>`);
  }
}

if (typeof window !== "undefined") Object.assign(window, { Partitura, TIPOS, QUARTOS, PASSOS, SEMITONS, filho, filhos, texto });
