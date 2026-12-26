/* Comandos do modelo que completam os do Sibelius no MuseScore: letra, cifra, ensaio, ornamentos, cabecas, cor, ocultar,
   intervalos, enarmonia, dobro/metade, vigas a mao, quebra de sistema, expandir, instrumentos, titulos. */
(() => {
  const PI = (n, nome) => [...n.childNodes].find(c => c.nodeType === 7 && c.target === nome), S = [0, 2, 4, 5, 7, 9, 11];
  const TIPOS_CIFRA = [["", "major"], ["m7(b5)", "half-diminished"], ["m7b5", "half-diminished"], ["ø", "half-diminished"], ["dim7", "diminished-seventh"], ["°7", "diminished-seventh"], ["º7", "diminished-seventh"], ["dim", "diminished"], ["°", "diminished"], ["º", "diminished"], ["aug", "augmented"], ["+", "augmented"], ["7M", "major-seventh"], ["maj7", "major-seventh"], ["M7", "major-seventh"], ["m(maj7)", "major-minor"], ["m7M", "major-minor"], ["m7", "minor-seventh"], ["m6", "minor-sixth"], ["m9", "minor-ninth"], ["m11", "minor-11th"], ["m", "minor"], ["min", "minor"], ["7", "dominant"], ["6", "major-sixth"], ["9", "dominant-ninth"], ["11", "dominant-11th"], ["13", "dominant-13th"], ["maj9", "major-ninth"], ["sus4", "suspended-fourth"], ["4", "suspended-fourth"], ["sus2", "suspended-second"], ["5", "power"]];
  const novos = {
    /** fn(nota, a) em cada nota escolhida, com o compasso guardado para desfazer. */
    cada(ids, fn, pausas) { return this.editar(() => { const l = []; for (const id of ids) { const a = this.achar(id); if (!a || (a.e.pausa && !pausas)) continue; this.tocar(a.p, a.m); l.push(fn(a.n, a)); } return l; }); },
    seguinte(id, pausa) { // proxima nota da mesma voz
      const a = this.achar(id); if (!a) return null; let m = a.m, i = a.v.evs.indexOf(a.e) + 1, v = a.v; const vi = this.indiceVoz(a.p, a.m, a.k);
      for (;;) { for (; v && i < v.evs.length; i++) if (pausa || !v.evs[i].pausa) return v.evs[i].els[0].getAttribute("id"); if (++m >= this.total) return null; const d = this.ler(a.p, m); v = d.vozes.get(this.numeroVoz(a.p, d, a.s, vi)); i = 0; }
    },
    letra(id, verso) { const a = this.achar(id), l = a && filhos(a.e.els[0], "lyric").find(x => (x.getAttribute("number") || "1") === String(verso)); return l ? filhos(l, "text").map(t => t.textContent).join("‿") : ""; },
    /** Hifen antes e depois da silaba. novo: {antes, depois} muda. Numa elisao, "antes" e da primeira parte e "depois" da ultima. */
    tipoLetra(id, verso, novo) { const a = this.achar(id), l = a && filhos(a.e.els[0], "lyric").find(x => (x.getAttribute("number") || "1") === String(verso)), s = l ? filhos(l, "syllabic") : [], k = s.length ? { antes: /middle|end/.test(s[0].textContent), depois: /begin|middle/.test(s.at(-1).textContent) } : l ? { antes: false, depois: false } : null; if (!novo || !k) return k; const q = { ...k, ...novo }; this.porLetra(id, verso, this.letra(id, verso), q.antes ? (q.depois ? "middle" : "end") : q.depois ? "begin" : "single"); return q; },
/** Nota que nao recebe silaba: ornamento ou continuacao de uma ligadura de valor. */
    semLetra(id) { const a = this.achar(id); return !!a && (filhos(a.e.els[0], "grace").length > 0 || filhos(a.e.els[0], "tie").some(t => t.getAttribute("type") === "stop")); },
    seguinteLetra(id) { let n = this.seguinte(id); while (n && this.semLetra(n)) n = this.seguinte(n); return n; },
    anteriorDaVoz(id) {
      const a = this.achar(id); if (!a) return null; let m = a.m, v = a.v, i = v.evs.indexOf(a.e) - 1; const vi = this.indiceVoz(a.p, a.m, a.k);
      for (;;) { for (; v && i >= 0; i--) if (!v.evs[i].pausa) { const n = v.evs[i].els[0].getAttribute("id"); if (!this.semLetra(n)) return n; } if (--m < 0) return null; const d = this.ler(a.p, m); v = d.vozes.get(this.numeroVoz(a.p, d, a.s, vi)); i = v ? v.evs.length - 1 : 0; }
    },
    /** Numero do verso que aparece na linha i (0 = a de cima). */
    versoNo(id, i) { const a = this.achar(id), l = a ? [...new Set(filhos(a.e.els[0], "lyric").map(x => +(x.getAttribute("number") || 1)))].sort((x, y) => x - y) : []; return l[i] || i + 1; },
    /** Se a silaba da nota termina com hifen: o comeco da palavra ("co-ra"). */
    palavraAberta(id, verso) { const k = this.tipoLetra(id, verso); if (!k?.depois) return null; let n = id, t = this.letra(id, verso).split("‿").at(-1); for (let i = 0; i < 9 && this.tipoLetra(n, verso)?.antes && !this.letra(n, verso).includes("‿"); i++) { const a = this.anteriorDaVoz(n); if (!a || !this.letra(a, verso)) break; n = a; t = this.letra(a, verso).split("‿").at(-1) + "-" + t; } return { id, t }; },
    porLetra(id, verso, txt, liga) { // liga: single begin middle end; txt vazio apaga; "_" prolonga
      this.cada([id], (_, a) => { const n = a.e.els[0]; filhos(n, "lyric").filter(x => (x.getAttribute("number") || "1") === String(verso)).forEach(x => x.remove()); if (!txt) return; const l = this.el("lyric"); l.setAttribute("number", verso);
        if (txt === "_") l.append(this.el("extend")); else { const p = txt.split("‿").filter(Boolean), an = /middle|end/.test(liga || ""), de = /begin|middle/.test(liga || ""), u = p.length - 1; p.forEach((t, i) => { if (i) l.append(this.el("elision", "‿")); const x = !i && an, y = i === u && de; l.append(this.el("syllabic", x ? (y ? "middle" : "end") : y ? "begin" : "single"), this.el("text", t)); }); if (!p.length) return; } this.por(n, l); });
    },
    outro(id, el, testa) { // troca um elemento solto (cifra) no lugar da nota
      this.editar(() => { const a = this.achar(id); if (!a) return; this.tocar(a.p, a.m); const o = a.dados.outros; for (const x of o.filter(x => x.t === a.t && testa(x.el))) o.splice(o.indexOf(x), 1); if (el) o.push({ el, t: a.t }); this.gravar(a.p, a.m, a.dados); });
    },
    criarCifra(txt, s) {
      const r = /^([A-G])([#♯b♭]?)(.*?)(?:\/([A-G])([#♯b♭]?))?$/.exec(txt.trim()); if (!r) throw new Error("Não entendi a cifra “" + txt + "”. Exemplos: Am, G7, C7M, F#m7(b5), D/F#.");
      const alt = x => ({ "#": 1, "♯": 1, b: -1, "♭": -1 })[x], tipo = TIPOS_CIFRA.find(t => t[0] === r[3])?.[1] || "other", h = this.el("harmony"); h.setAttribute("placement", "above");
      const raiz = this.el("root"); raiz.append(this.el("root-step", r[1])); if (r[2]) raiz.append(this.el("root-alter", alt(r[2]))); const k = this.el("kind", tipo); if (r[3]) k.setAttribute("text", r[3]); h.append(raiz, k);
      if (r[4]) { const b = this.el("bass"); b.append(this.el("bass-step", r[4])); if (r[5]) b.append(this.el("bass-alter", alt(r[5]))); h.append(b); } h.append(this.el("staff", s)); return h;
    },
    cifra(id, txt) { const h = txt.trim() ? this.criarCifra(txt, this.achar(id).s) : null; this.outro(id, h, e => e.localName === "harmony"); },
    ensaio(m, txt) {
      this.editar(() => { this.tocar(0, m); const d = this.ler(0, m), o = d.outros; for (const x of o.filter(x => x.el.localName === "direction" && x.el.getElementsByTagName("rehearsal").length)) o.splice(o.indexOf(x), 1);
        if (txt) { const e = this.el("direction"), dt = this.el("direction-type"), r = this.el("rehearsal", txt); r.setAttribute("enclosure", "square"); e.setAttribute("placement", "above"); dt.append(r); e.append(dt, this.el("staff", 1)); o.unshift({ el: e, t: 0 }); } this.gravar(0, m, d); });
    },
    proximoEnsaio() { const n = [...this.doc.getElementsByTagName("rehearsal")].map(x => x.textContent.trim()); let i = 0; const nome = i => String.fromCharCode(65 + i % 26).repeat(1 + Math.floor(i / 26)); while (n.includes(nome(i))) i++; return nome(i); },
    ornamento(ids, nome) { this.articular(ids, "ornaments", nome); },
    glissando(a, b) {
      const x = this.achar(a), y = this.achar(b); if (!x || !y) return; const tem = [...x.n.getElementsByTagName("glissando")].some(g => g.getAttribute("type") === "start");
      this.editar(() => { for (const [q, tipo] of [[x, "start"], [y, "stop"]]) { this.tocar(q.p, q.m); const n = this.nota(q.n.getAttribute("id")); [...n.getElementsByTagName("glissando")].filter(g => g.getAttribute("type") === tipo).forEach(g => g.remove()); if (!tem) { const g = this.el("glissando"); g.setAttribute("type", tipo); g.setAttribute("number", "1"); g.setAttribute("line-type", "wavy"); this.notacoes(n).append(g); } this.limparNotacoes(n); } });
    },
    sinal(id, nome) { this.direcao(id, { el: this.el(nome), acima: true }); },
    cabeca(ids, tipo) { // normal x diamond slash slash-sem none sem-haste
      this.cada(ids, (n, a) => { const alvo = tipo === "none" || tipo === "sem-haste" ? [n] : [n]; for (const q of alvo) { if (tipo !== "sem-haste") { filho(q, "notehead")?.remove(); if (tipo !== "normal") this.por(q, this.el("notehead", tipo.replace("-sem", ""))); } }
        if (["sem-haste", "slash-sem", "normal"].includes(tipo)) for (const q of a.e.els) { const h = filho(q, "stem"); if (h && (tipo !== "normal" || h.textContent === "none")) h.remove(); if (tipo !== "normal") this.por(q, this.el("stem", "none")); } });
    },
    cor(ids, c) { this.cada(ids, n => { if (!c || /^#0{6}$/.test(c)) n.removeAttribute("color"); else n.setAttribute("color", c); }, true); },
    ocultar(ids, como) { const l = ids.map(i => this.achar(i)).filter(Boolean), v = como ?? !l.every(a => a.n.getAttribute("print-object") === "no"); this.cada(ids, n => { if (v) n.setAttribute("print-object", "no"); else n.removeAttribute("print-object"); }, true); },
    intervalo(ids, n) { // n: 3 = terca acima, -3 = terca abaixo; a partir da nota de fora de cada acorde
      return this.editar(() => { const feito = new Set(), r = []; for (const id of ids) { const a = this.achar(id); if (!a || a.e.pausa) continue; const k = a.e.els[0].getAttribute("id"); if (feito.has(k)) continue; feito.add(k);
        const esc = a.e.els.filter(e => ids.includes(e.getAttribute("id"))).map(e => this.altura(e)).sort((x, y) => x.oit * 7 + x.grau - y.oit * 7 - y.grau), b = n > 0 ? esc.at(-1) : esc[0]; if (n === 1) { r.push(id); continue; } const i = b.oit * 7 + b.grau + (n > 0 ? n - 1 : n + 1), grau = ((i % 7) + 7) % 7, oit = Math.floor(i / 7);
        const x = this.somar(id, { grau, oit, alter: Math.abs(n) === 8 ? b.alter : this.alterEmVigor(a.p, a.m, a.s, a.t, grau, oit) }); if (x) r.push(x); } return r; });
    },
    enarmonia(ids) { this.mudarAltura(ids, x => { if (x.unp) return x; const midi = x.oit * 12 + S[x.grau] + x.alter; for (const d of x.alter < 0 ? [-1, 1] : [1, -1]) { const i = x.oit * 7 + x.grau + d, g = ((i % 7) + 7) % 7, o = Math.floor(i / 7), a = midi - o * 12 - S[g]; if (Math.abs(a) <= 1) return { grau: g, oit: o, alter: a }; } return x; }); },
    /** Muda os valores de um trecho copiado: fator 2 ou 0.5. */
    escalar(clip, k) { if (clip.tups?.length) throw new Error("Isto não funciona com quiálteras."); const i = TIPOS.map(t => t[0]), novo = v => { const q = i[i.indexOf(v.tipo) + (k > 1 ? -1 : 1)]; if (!q) throw new Error("Não há valor de nota " + (k > 1 ? "maior" : "menor") + " que este."); return { ...v, tipo: q }; }; return { ...clip, evs: clip.evs.map(e => ({ ...e, t: e.t * k, valor: novo(e.valor) })) }; },
    esticar(ids, k) {
      return this.editar(() => { const c = this.copiarNotas(ids); if (!c || c.evs.some(e => e.i || e.vi !== c.evs[0].vi)) throw new Error("Escolha notas de uma só pauta e voz."); const l = ids.map(i => this.achar(i)).filter(Boolean).sort((a, b) => a.m - b.m || a.t - b.t), a = l[0], clip = this.escalar(c, k);
        const pos = { p: a.p, s: a.s, m: a.m, t: a.t }; if (k < 1) this.apagar(ids); return this.colarNotas(clip, pos); });
    },
    viga(ids, modo) { // auto, nao, inicio, une: fica guardado numa instrucao que o MuseScore ignora
      this.cada(ids, (_, a) => { const n = a.e.els[0]; PI(n, "viga")?.remove(); if (modo !== "auto") n.append(this.doc.createProcessingInstruction("viga", modo)); this.acabar(a.p, a.m, a.dados, a.v); });
    },
    modoViga(e) { return PI(e.els[0], "viga")?.data || ""; },
    quebra(m, tipo = "new-system") { // quebra pedida aqui; as que vieram do PC valem so no papel
      this.editar(() => { this.tocar(0, m); const c = this.comp[0][m]; let p = filho(c, "print"); if (p && PI(p, "ipad") && p.hasAttribute(tipo)) { PI(p, "ipad").remove(); p.removeAttribute(tipo); if (!p.children.length && !p.attributes.length) p.remove(); return; }
        if (!p) c.prepend(p = this.el("print")); p.setAttribute(tipo, "yes"); if (!PI(p, "ipad")) p.append(this.doc.createProcessingInstruction("ipad", "")); });
    },
    temQuebra(m) { const p = filho(this.comp[0][m], "print"); return !!p && !!PI(p, "ipad"); },
    expandir(pautas, m0, m1) { // acordes da primeira pauta repartidos entre todas, do agudo para o grave
      this.editar(() => { const [a, ...resto] = pautas, clip = this.copiar([a], m0, m1), i0 = this.pautas.findIndex(q => q.p === a.p && q.s === a.s); resto.forEach((q, k) => { this.colar(clip, this.pautas.findIndex(x => x.p === q.p && x.s === q.s), m0); void k; }); void i0;
        pautas.forEach((q, k) => { const fora = []; for (let m = m0; m <= m1; m++) for (const v of this.ler(q.p, m).vozes.values()) if (v.s === q.s) for (const e of v.evs) if (!e.pausa && e.els.length > 1) { const o = [...e.els].sort((x, y) => { const u = this.altura(x), w = this.altura(y); return w.oit * 7 + w.grau - u.oit * 7 - u.grau; }), fica = o[Math.min(k, o.length - 1)]; fora.push(...o.filter(x => x !== fica).map(x => x.getAttribute("id"))); } if (fora.length) this.apagar(fora); });
      });
    },
    filtrar(ids, tipo) {
      const ac = ids.map(i => this.achar(i)).filter(Boolean), h = n => { const x = this.altura(n); return x.oit * 7 + x.grau; }, ordem = a => a.e.els.filter(e => h(e) > h(a.n)).length, notas = ac.filter(a => !a.e.pausa), f = { aguda: a => a.e.els.every(e => h(e) <= h(a.n)), grave: a => a.e.els.every(e => h(e) >= h(a.n)), nota2: a => ordem(a) === 1, nota3: a => ordem(a) === 2, acorde: a => a.e.els.length > 1, alterada: a => !!this.altura(a.n).alter, artic: a => !!filho(a.e.els[0], "notations")?.querySelector("articulations,technical,fermata") };
      const l = tipo === "pausa" ? ac.filter(a => a.e.pausa && !this.ehVaga(a.e)) : tipo.startsWith("voz") ? ac.filter(a => this.indiceVoz(a.p, a.m, a.k) === +tipo.slice(3) - 1) : tipo.startsWith("val:") ? notas.filter(a => texto(a.n, "type") === tipo.slice(4)) : notas.filter(f[tipo]); return l.map(a => a.n.getAttribute("id"));
    },
    todos(pautas, m0, m1) { const r = []; for (const { p, s } of pautas) for (let m = m0; m <= m1; m++) for (const v of this.ler(p, m).vozes.values()) if (v.s === s) for (const e of v.evs) r.push(...e.els.map(n => n.getAttribute("id"))); return r; },
    criador(tipo) { const id = filho(this.doc.documentElement, "identification"), c = id && filhos(id, "creator").find(x => x.getAttribute("type") === tipo); return c ? c.textContent.trim() : ""; },
    creditos({ titulo, compositor, letrista }) {
      const r = this.doc.documentElement; let w = filho(r, "work"); if (!w) r.prepend(w = this.el("work")); let t = filho(w, "work-title"); if (!t) w.append(t = this.el("work-title")); t.textContent = titulo; filho(r, "movement-title")?.remove();
      for (const c of filhos(r, "credit")) c.remove(); // o MuseScore refaz o cabecalho com estes dados
      let id = filho(r, "identification"); if (!id) (filho(r, "defaults") || filho(r, "part-list")).before(id = this.el("identification")); for (const [tipo, x] of [["lyricist", letrista], ["composer", compositor]]) { filhos(id, "creator").filter(c => c.getAttribute("type") === tipo).forEach(c => c.remove()); if (x) { const c = this.el("creator", x); c.setAttribute("type", tipo); id.prepend(c); } }
    }
  };
  for (const k in novos) Partitura.prototype[k] = novos[k];
  /** MusicXML com mais uma parte vazia no fim, no mesmo desenho de compassos e tonalidades. */
  Partitura.comParte = (P, inst) => {
    const d = new DOMParser().parseFromString(P.exportar(), "application/xml"), n = new DOMParser().parseFromString(Partitura.nova({ titulo: "x", partes: [inst], compassos: 1, beats: 4, tipo: 4, fifths: 0 }).exportar(), "application/xml"), usados = [...d.querySelectorAll("score-part")].map(x => x.id || x.getAttribute("id")); let k = usados.length + 1; while (usados.includes("P" + k)) k++;
    const sp = d.importNode(n.querySelector("score-part"), true), pt = d.createElement("part"), at0 = n.querySelector("attributes"), nst = +(at0.querySelector("staves")?.textContent || 1), el = (nome, t) => { const e = d.createElement(nome); if (t !== undefined) e.textContent = t; return e; };
    sp.setAttribute("id", "P" + k); for (const x of sp.querySelectorAll("[id]")) x.setAttribute("id", x.getAttribute("id").replace(/^P\d+/, "P" + k)); pt.setAttribute("id", "P" + k); filho(d.documentElement, "part-list").append(sp); d.documentElement.append(pt); const mudas = [];
    [...d.querySelector("part").children].filter(c => c.localName === "measure").forEach((c, m) => {
      const e = P.estado(0, m), ant = m ? P.estado(0, m - 1) : null, me = el("measure"), dur = e.beats * 32 / e.tipo; for (const a of ["number", "implicit"]) if (c.hasAttribute(a)) me.setAttribute(a, c.getAttribute(a));
      if (!m || e.fifths !== ant.fifths || e.beats !== ant.beats || e.tipo !== ant.tipo) { const at = !m ? d.importNode(at0, true) : el("attributes"); if (!m) at.querySelector("divisions").textContent = 8; for (const x of filhos(at, "time")) x.remove(); if (!filho(at, "key")) { const q = el("key"); q.append(el("fifths", 0)); at.append(q); } const tm = el("time"); tm.append(el("beats", e.beats), el("beat-type", e.tipo)); filho(at, "key").after(tm); me.append(at); mudas.push(m); }
      for (let s = 1; s <= nst; s++) { if (s > 1) { const b = el("backup"); b.append(el("duration", dur)); me.append(b); } const no = el("note"), r = el("rest"); r.setAttribute("measure", "yes"); no.append(r, el("duration", dur), el("voice", (s - 1) * 4 + 1)); if (nst > 1) no.append(el("staff", s)); me.append(no); } pt.append(me);
    });
    const N = new Partitura(new XMLSerializer().serializeToString(d)), crom = f => { for (const p of P.partes.keys()) if (P.estado(p, 0).cromatico % 12 === 0) return P.estado(p, f).fifths; return P.estado(0, f).fifths; }; N.editar(() => { for (const m of mudas) N.armadura(m, crom(m)); }); return N.exportar();
  };
  Partitura.semParte = (P, i) => { const d = new DOMParser().parseFromString(P.exportar(), "application/xml"), p = [...d.documentElement.children].filter(c => c.localName === "part")[i]; [...d.querySelectorAll("score-part")].find(x => x.getAttribute("id") === p.getAttribute("id")).remove(); p.remove(); return new XMLSerializer().serializeToString(d); };
})();
