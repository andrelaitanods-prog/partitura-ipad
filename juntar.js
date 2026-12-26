/* Juntar compassos: manter um grupo na mesma linha (como "Make into system" do Sibelius) ou unir varios num compasso so. */
{ const PI = (n, nome) => n && [...n.childNodes].find(c => c.nodeType === 7 && c.target === nome);
Object.assign(Partitura.prototype, {
  /** O compasso m fica na mesma linha do anterior. */
  temJunto(m) { return m > 0 && !!PI(filho(this.comp[0][m], "print"), "junto"); },
  juntos(m0, m1) { if (m1 <= m0) return false; for (let m = m0 + 1; m <= m1; m++) if (!this.temJunto(m)) return false; return true; },
  juntarLinha(m0, m1) {
    this.editar(() => {
      this.soltarLinha(m0, m1);
      for (let m = m0 + 1; m <= m1; m++) { this.tocar(0, m); const c = this.comp[0][m]; let p = filho(c, "print"); if (!p) c.prepend(p = this.el("print")); PI(p, "ipad")?.remove(); for (const a of ["new-system", "new-page"]) p.removeAttribute(a); p.append(this.doc.createProcessingInstruction("junto", "")); }
      for (const m of [m0, m1 + 1]) if (m > 0 && m < this.total && !this.temQuebra(m)) this.quebra(m);
    });
  },
  /** Desfaz os grupos que tocam no trecho, com as quebras que prendiam as pontas. */
  soltarLinha(m0, m1) {
    this.editar(() => {
      let a = m0, b = m1; while (this.temJunto(a)) a--; while (b + 1 < this.total && this.temJunto(b + 1)) b++; let havia = false;
      for (let m = a + 1; m <= b; m++) if (this.temJunto(m)) { havia = true; this.tocar(0, m); const p = filho(this.comp[0][m], "print"); PI(p, "junto").remove(); if (!p.children.length && !p.attributes.length && !p.childNodes.length) p.remove(); }
      if (havia) for (const m of [a, b + 1]) if (m > 0 && m < this.total && this.temQuebra(m)) { const p = filho(this.comp[0][m], "print"); this.quebra(m, p.hasAttribute("new-page") ? "new-page" : "new-system"); }
    });
  },
  /** Os compassos m0 a m1 viram um compasso so, com a soma dos tempos; o que vem depois guarda a formula que tinha. */
  unirCompassos(m0, m1) {
    this.editar(() => {
      const fs = []; let den = 1, len = 0; for (let m = m0; m <= m1; m++) { const e = this.estado(0, m), l = this.ler(0, m).len; len += l; den = Math.max(den, +e.tipo); fs.push(l); }
      for (let p = 0; p < this.partes.length; p++) for (let m = m0; m <= m1; m++) for (const b of filhos(this.comp[p][m], "barline")) { const esq = b.getAttribute("location") === "left"; if (m === m0 && esq || m === m1 && !esq) continue; if (filho(b, "repeat") || filho(b, "ending")) throw new Error("Há uma repetição ou casa no meio destes compassos. Tire antes de juntar."); this.tocar(p, m); b.remove(); }
      while (den < 64 && Math.abs(len * den / 4 / this.D - Math.round(len * den / 4 / this.D)) > .01) den *= 2; const beats = Math.round(len * den / 4 / this.D); if (beats > 64) throw new Error("O compasso ficaria grande demais. Junte menos compassos.");
      this.soltarLinha(m0, m1);
      if (m1 + 1 < this.total && !this.comp[0][m1 + 1].getElementsByTagName("time").length) this.partes.forEach((_, p) => { const e = this.estado(p, m1 + 1), t = this.el("time"); if (e.sinal) t.setAttribute("symbol", e.sinal); t.append(this.el("beats", e.beats), this.el("beat-type", e.tipo)); this.mudarAtrib(p, m1 + 1, t); });
      this.redividir(m0, m0, m1 + 1, len, beats, den);
    });
  }
});
const vaiJuntar = tipo => { const s = selB; if (!s || s.m1 <= s.m0) return avisar("Escolha dois ou mais compassos: toque no primeiro e arraste a bolinha azul.", 4000);
  if (blocos.length) entender(false); const { m0, m1 } = s, n = m1 - m0;
  if (tipo === "um") { const antes = P.total; mudou(() => P.unirCompassos(m0, m1)); if (P.total === antes) return; selB = { ...s, m1: m0 }; cursor = null; remontar(); avisar(`${n + 1} compassos viraram um só.`); }
  else if (tipo === "solta") { mudou(() => P.soltarLinha(m0, m1)); remontar(); avisar("Compassos soltos: o app volta a dividir as linhas."); }
  else { mudou(() => P.juntarLinha(m0, m1)); remontar(); avisar(`Compassos ${m0 + 1} a ${m1 + 1} na mesma linha.`); } };
ACOES_BARRA.juntar = () => { const r = $("#comandos [data-c=juntar]")?.getBoundingClientRect(), l = selB && P.juntos(selB.m0, selB.m1); menu(r ? r.left : innerWidth / 2 - 120, r ? r.top - 190 : innerHeight / 2, [l ? ["Soltar da mesma linha", () => vaiJuntar("solta")] : ["Na mesma linha", () => vaiJuntar("linha")], ["Num compasso só", () => vaiJuntar("um")]], "Juntar compassos"); };
CMD["x:junta-linha"] = () => vaiJuntar(selB && P.juntos(selB.m0, selB.m1) ? "solta" : "linha"); CMD["x:junta-um"] = () => vaiJuntar("um");
{ const a = FX.find(a => a.grupos.some(g => g.cols.flat().some(b => b.c === "system-break"))), g = a?.grupos.find(g => g.cols.flat().some(b => b.c === "system-break")); if (g) { const i = g.cols.flat().find(b => b.c === "system-break").i || ""; g.cols.push([{ t: "Juntar na linha", i, c: "x:junta-linha", m: [] }, { t: "Unir compassos", i, c: "x:junta-um", m: [] }]); } }
}
