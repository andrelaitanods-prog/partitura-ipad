/* Aplicacoes do MuseScore no iPad: Formatar partitura e partes (regras de Elaine Gould, o mesmo GouldRegras.js do PC) e Ler partitura (o PC le, pela ponte). */
"use strict";
const OP_GOULD = [["linhas", "Dividir os sistemas com equilíbrio", 1], ["secoes", "Seções, repetições e letras de ensaio no começo da linha", 1], ["dinamicas", "Texto que é dinâmica (p, mf…) vira dinâmica, no lado certo da pauta", 1], ["andamentos", "Andamento escrito (Allegro…) passa a valer no som", 1], ["posicoes", "Devolver ao lugar o que foi empurrado à mão", 1], ["nomes", "Nomes abreviados a partir da segunda linha", 1], ["final", "Barra dupla final no último compasso", 1], ["tamanho", "Tamanho da pauta conforme o número de instrumentos", 0]];
const opGould = () => Object.fromEntries(OP_GOULD.map(([k, , v]) => [k, cfg.gould?.[k] ?? !!v]));
Object.assign(Partitura.prototype, {
  /** Arruma a partitura num passo so do desfazer. Devolve o que mudou, em palavras. */
  formatar(op) {
    const feito = []; if (!op.dinamicas && !op.andamentos && !op.posicoes && !op.final && !op.nomes) return feito; const D = "direction", conta = {}; const mais = k => conta[k] = (conta[k] || 0) + 1;
    this.editar(() => {
      this.partes.forEach((_, p) => { const letra = new Set(); for (let m = 0; m < this.total; m++) for (const l of this.comp[p][m].getElementsByTagName("lyric")) letra.add(+texto(l.parentNode, "staff", 1));
        for (let m = 0; m < this.total; m++) { const c = this.comp[p][m], ds = filhos(c, D);
          for (const d of ds) { const w = [...d.getElementsByTagName("words")], s = +texto(d, "staff", 1);
            if (op.dinamicas && w.length === 1 && filhos(d, "direction-type").length === 1) { const n = Gould.dinamica(w[0].textContent); if (n) { this.tocar(p, m); const y = this.el("dynamics"); y.append(this.el(SINAIS_XML.has(n) ? n : "other-dynamics", SINAIS_XML.has(n) ? undefined : n)); w[0].parentNode.replaceChildren(y); mais("texto que era dinâmica"); } }
            if (op.dinamicas && (d.getElementsByTagName("dynamics").length || d.getElementsByTagName("wedge").length)) { const lado = letra.has(s) ? "above" : "below"; if ((d.getAttribute("placement") || "below") !== lado) { this.tocar(p, m); d.setAttribute("placement", lado); mais("dinâmica no lado certo"); } }
            if (op.andamentos && p === 0 && w.length && !d.getElementsByTagName("metronome").length && !c.querySelector("sound[tempo]")) { const b = Gould.andamento(w.map(x => x.textContent).join(" ")); if (b) { this.tocar(p, m); const s = this.el("sound"); s.setAttribute("tempo", b); d.append(s); mais("andamento que passou a soar"); } }
          }
          if (op.posicoes) { const l = [...c.querySelectorAll("direction *, notations *, lyric, harmony, stem, rest")].filter(x => ["default-x", "default-y", "relative-x", "relative-y"].some(a => x.hasAttribute(a))); if (l.length) { this.tocar(p, m); for (const x of l) for (const a of ["default-x", "default-y", "relative-x", "relative-y"]) x.removeAttribute(a); mais("compasso com sinais de volta ao lugar"); } }
        } });
      const u = this.total - 1, b = filhos(this.comp[0][u], "barline").find(x => x.getAttribute("location") !== "left"); if (op.final && !(b && (filho(b, "repeat") || texto(b, "bar-style") === "light-heavy"))) { this.barra(u, "light-heavy"); mais("barra final"); }
    });
    if (op.nomes) { const l = filho(this.doc.documentElement, "part-list"); for (const s of filhos(l, "score-part")) { const n = texto(s, "part-name", ""), a = Gould.abreviar(n); const tem = texto(s, "part-abbreviation", ""); if (!n || !a || a === tem || (tem && tem !== n)) continue; let e = filho(s, "part-abbreviation"); if (!e) { e = this.el("part-abbreviation"); (filho(s, "part-name-display") || filho(s, "part-name")).after(e); } e.textContent = a; mais("nome abreviado"); } this.indexar(); }
    return Object.entries(conta).map(([k, n]) => k + (n > 1 ? ` (${n})` : ""));
  },
  /** Onde comeca cada linha, segundo Gould: larguras parecidas, sem compasso sozinho no fim, secoes no comeco. */
  linhasGould(peso, cabe, secoes) {
    const n = this.total, us = [], w = [], quebra = [], pref = []; for (let m = 0; m < n; m++) { if (this.temJunto(m)) { w[w.length - 1] = Math.min(cabe, w.at(-1) + peso(m)); continue; } us.push(m); w.push(peso(m)); quebra.push(m && this.temQuebra(m) ? 1 : 0); let v = 0; if (m && secoes) { const c = this.comp[0][m], a = this.comp[0][m - 1]; if (c.getElementsByTagName("rehearsal").length) v = .09; else if (c.querySelector('repeat[direction="forward"]') || a.querySelector('repeat[direction="backward"]') || /light-light/.test(texto(filhos(a, "barline").at(-1), "bar-style"))) v = .06; } pref.push(v); }
    const l = Gould.sistemas(w, cabe, cabe, quebra, pref); if (!l.length) return null; return l.reduce((a, b) => b.custo / b.n + b.n * .004 < a.custo / a.n + a.n * .004 ? b : a).inicios.map(i => us[i] ?? n);
  }
});
const SINAIS_XML = new Set("p pp ppp pppp ppppp pppppp f ff fff ffff fffff ffffff mp mf sf sfp sfpp fp rf rfz sfz sffz fz n pf sfzp".split(" "));
function formatarGould(partes) {
  if (!P) return; if (blocos.length) return avisar("Há um compasso laranja para corrigir antes.", 4000); const op = opGould(); if (op.tamanho) { const g = Gould.altura({ pautas: P.pautas.length, partes: P.partes.length, vocais: 0, alturaMm: 257 }); cfg.escala = Math.round(100 * g.mm / 7); salvarCfg(); }
  const r = mudou(() => P.formatar(op)); if (!r) return; reg.gould = op.linhas ? { secoes: op.secoes } : null; if (partes && P.partes.length > 1 && visiveis.length > 1) visiveis = [selB ? pautasSel()[0].p : cursor?.p ?? 0]; montar(); guardarLogo();
  avisar(r.length || op.linhas ? "Formatado: " + [...(op.linhas ? ["sistemas equilibrados"] : []), ...r].join(", ") + "." : "Já estava tudo no lugar.", 5000);
}
function opcoesGould() { const op = opGould(); janela(`<h2>Formatar: opções</h2><div class="lista">${OP_GOULD.map(([k, t]) => `<label class="marca"><input type="checkbox" id="g_${k}" ${op[k] ? "checked" : ""}> ${t}</label>`).join("")}</div>${reg?.gould ? '<div class="op"><button data-x="livre">Voltar à divisão automática das linhas</button></div>' : ""}<div class="fim"><button data-x="fechar">Fechar</button><button class="forte" data-x="ok">Formatar</button></div>`, { livre: () => { reg.gould = null; dlg.close(); montar(); guardarLogo(); }, ok: () => { cfg.gould = Object.fromEntries(OP_GOULD.map(([k]) => [k, $("#g_" + k).checked])); salvarCfg(); dlg.close(); formatarGould(); } }); }
/** O leitor (OCR) e um programa do PC. Daqui o PDF ou a foto vai para a pasta do Drive; a ponte le e devolve um .musicxml. */
function janelaLer() {
  janela(`<h2>Ler partitura</h2><p>Quem lê é o seu PC, com o mesmo leitor do MuseScore. Escolha o PDF ou a foto e salve na pasta <b>Partitura iPad</b> do Google Drive. Com a ponte ligada no PC, o arquivo <b>.musicxml</b> aparece na mesma pasta em alguns minutos.</p><div class="op"><button class="forte" data-x="pega">Escolher PDF ou foto</button><button data-x="abrir">Abrir o que já foi lido</button></div><div class="fim"><button data-x="fechar">Fechar</button></div>`,
    { abrir: () => { dlg.close(); $("#arquivo").click(); }, pega: () => { const i = Object.assign(document.createElement("input"), { type: "file", accept: "application/pdf,image/*", multiple: true }); i.onchange = () => { const fs = [...i.files]; if (!fs.length) return;
      janela(`<h2>Mandar para o PC ler</h2><p>${fs.map(f => esc(f.name)).join("<br>")}</p><div class="fim"><button data-x="fechar">Cancelar</button><button class="forte" data-x="vai">Salvar na pasta do Drive</button></div>`, { vai: async () => { if (!navigator.canShare?.({ files: fs })) { dlg.close(); return avisar("Este navegador não compartilha arquivos. Copie o PDF para a pasta do Drive.", 5000); } try { await navigator.share({ files: fs }); dlg.close(); avisar("Pronto. O PC lê e devolve o .musicxml na mesma pasta.", 5000); } catch (e) { if (e.name !== "AbortError") avisar("Não consegui compartilhar: " + e.message, 4000); } } }); }; i.click(); } });
}
function trocarParte(d) { if (!P) return; const n = P.partes.length; if (n < 2) return avisar("A partitura tem uma parte só."); const p = visiveis.length === 1 ? (visiveis[0] + d + n) % n : d > 0 ? 0 : n - 1; visiveis = [p]; selB = null; if (cursor && cursor.p !== p) cursor = null; montar(); avisar("Parte: " + nomeParte(p) + ". W volta à partitura."); }
