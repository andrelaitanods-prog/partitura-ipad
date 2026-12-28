/* Letra -> fonemas, pela norma PB Cantado (Kayama et al., Opus 13(2), 2007). Mesmas regras do Coro Virtual (src/norma.py): mudou la, gerar de novo a conferencia em testes/norma.js. */
"use strict";
const Norma = (() => {
  const V = "aeiouáéíóúâêôãõàü", ABRE = new Set("acontece acorda acorde acordes adora adoram adormece adoro afeto alegra alegre alegres alegro alerta amanhece anoitece aparece aparecem aquela aquelas atroz avó bosque bosques breves cervo chora choram chove choça colher colo começa começo completo copo copos corpos corta cortam dela delas desce descem deve devem devota devoto dezenove dorme dormem ela elas espero esquece febre feroz ferro ferve floresce foge fogem forma formas forte fortes gesto gestos glosa gosta gostam implora imploro joga jogam leves levo logo maior maiores melhor melhores menor menores merece merecem mestre mestres moda modo modos molha mora moram morre morrem morte move mulher mulheres namora nego nervo neto netos norma norte nossa nossas nosso nossos nota notas nove novos noz nó oferece olhos ossos parece pede pedem pele peles persegue peça peças pior piores pode podem posso povos pressa promessa promessas pó qualquer quer queres quero quieto redor regra regras remoto resto reza rezam rezo roda rodas rota rotas roça roças secreto segue seguem serpe serve servo servos sete sobe sobem solo solos solta soltas sopra sorte suor só teto toca tocam toco troca velha velhas velho velhos veloz volta voltam vossa vossas vosso vossos voto votos voz".split(" ")), FECHA = new Set("acesas apelo apelos besta bestas cabelo cabelos camelo camelos careta caretas cebola cebolas cera cheta compelo dele deles deste destes ele eles elo elos erro erros esposa esposas este estes estrela estrelas etas gelo leta neste nestes pela pelas pelo pelos pera preta pretas selo selos sequestro tolas zelo".split(" ")), ATONAS = new Set("a ao aos as com da das de do dos e em lhe me meu na nas no nos o os por que se sem seu te teu um uma à às".split(" "));
  const PROPRIAS = {"nosso": [["n", "oh"], ["s", "u"]], "nossa": [["n", "oh"], ["s", "ax"]], "terra": [["t", "eh"], ["h", "ax"]], "alleluia": [["a"], ["l", "e"], ["l", "u"], ["y", "ax"]], "aleluia": [["a"], ["l", "e"], ["l", "u"], ["y", "ax"]]}; // palavra -> fonemas por silaba
  const FIM = /(el[ao]s?|err[ao]s?|[^p]osas|[^p]osa|ovas?|estas?|oras?|olas?|ortes?|ortas?|ordas?|eras?|ev[ae]s?|ernos?|ernas?|ersos?|ertos?|ertas?|etas?|edras?|obres?|estes?|essas?)$/;
  const BASE = { a: "a", á: "a", à: "a", â: "ax", ã: "an", é: "eh", ê: "e", e: "e", í: "i", i: "i", ó: "oh", ô: "o", o: "o", õ: "on", ú: "u", u: "u", ü: "u" }, NAS = { a: "an", ax: "an", e: "en", eh: "en", i: "in", o: "on", oh: "on", u: "un", an: "an", on: "on" };
  const limpa = s => s.toLowerCase().replace(/[^a-zà-ü]/g, ""), aberta = w => ABRE.has(w) || !FECHA.has(w) && FIM.test(w), NUC = new Set([...Object.values(BASE), ...Object.values(NAS)]);
  const SON = new Set("b d g v z j dj m n nh l lh r".split(" "));
  function tonica(S) { const w = S.join(""); for (let i = 0; i < S.length; i++) if (/[áéíóúâêô]/.test(S[i])) return i; for (let i = 0; i < S.length; i++) if (/[ãõ]/.test(S[i])) return i; return S.length === 1 ? 0 : /([aeo]s?|[ae]m|ens)$/.test(w) ? S.length - 2 : S.length - 1; }
  /** S: silabas limpas -> [[ataque, nucleo e coda]] */
  function palavra(S) {
    const w = S.join(""), t = tonica(S), atona = ATONAS.has(w) && w !== "meu" && w !== "seu" && w !== "teu" && w !== "sem" && w !== "um", R = [];
    if (PROPRIAS[w]?.length === S.length) return PROPRIAS[w].map(f => { let i = f.findIndex(x => NUC.has(x)); if (i > 1 && /^[wy]$/.test(f[i - 1])) i--; return [f.slice(0, i), f.slice(i)]; });
    S.forEach((s, n) => {
      const ult = n === S.length - 1, pre = n ? S[n - 1] : "", prox = ult ? "" : S[n + 1], m = new RegExp(`^(qu(?=[eiéêí])|gu(?=[eiéêí])|[^${V}]*)(.*)$`).exec(s); let on = m[1], rest = m[2]; if ((on === "q" || on === "g") && /^u[aoáãâôó]/.test(rest)) { on += "u"; rest = rest.slice(1); }
      const k = new RegExp(`^([${V}]+)(.*)$`).exec(rest); if (!k) { R.push([[], [rest ? "a" : "i"]]); return; } const vg = k[1], co = k[2], o = [], fim1 = co === "" || co === "s", hiato = ult && /^[iu][ao]$/.test(vg) && fim1 && !/[áéíóúâêôãõ]/.test(w) && on !== "q" && on !== "g" && (on || !n), fr = /^[eiéêí]/.test(vg);
      for (let i = 0; i < on.length;) { const d = on.slice(i, i + 2), c = on[i], brando = fr && i + 1 === on.length, dois = { ch: ["sh"], lh: ["lh"], nh: ["nh"], rr: ["h"], ss: ["s"], sc: fr && i + 2 === on.length ? ["s"] : ["s", "k"], sç: ["s"], xc: ["s"], qu: fr ? ["k"] : ["k", "w"], gu: fr ? ["g"] : ["g", "w"] }[d]; if (dois) { o.push(...dois); i += 2; continue; }
        const pf = pre.slice(-1); if (c === "c") o.push(brando ? "s" : "k"); else if (c === "ç") o.push("s"); else if (c === "g") o.push(brando ? "j" : "g"); else if (c === "h") { /* muda */ } else if (c === "r") o.push(i === 0 && (!n || /[rnls]/.test(pf)) ? "h" : "r"); else if (c === "s") o.push(i === 0 && n && pf && V.includes(pf) ? "z" : "s"); else if (c === "x") o.push("sh"); else if (c === "q") o.push("k"); else o.push(c); i++; }
      const ton = n === t && !atona; let v = vg[0], resto = vg.slice(1), b = BASE[v];
      if (ult && n && !on && /^[iu][aeo]$/.test(vg) && fim1 && /[aeoáéóâêô]$/.test(pre) && R.length) { R.at(-1)[1].push(v === "i" ? "y" : "w"); R.push([[], [{ a: "ax", e: "i", o: "u" }[resto], ...(co ? ["s"] : [])]]); return; }
      if (hiato && b === "i" && (o.at(-1) === "d" || o.at(-1) === "t")) o[o.length - 1] = { d: "dj", t: "ch" }[o.at(-1)];
      if (hiato) { R.push([o, [b, resto === "a" ? "ax" : "u", ...(co ? ["s"] : [])]]); return; }
      if (vg.length > 1 && /[iu]/.test(v) && /[aeoáéóâêôã]/.test(vg[1])) { o.push(v === "i" ? "y" : "w"); v = vg[1]; resto = vg.slice(2); b = BASE[v]; }
      if (ult && !ton && !resto) b = fim1 ? { a: "ax", e: "i", o: "u" }[v] || b : b;
      if (ult && ton && !resto && co === "l" && /[eo]/.test(v) && w !== "gol") b = { e: "eh", o: "oh" }[v]; if (ton && !resto && /[eo]/.test(v) && aberta(w) && !/^[mn]/.test(co)) b = { e: "eh", o: "oh" }[v];
      const nasal = /[ãõ]/.test(v) || /^[mn]/.test(co) || /[aâ]/.test(v) && ton && /^[mn]/.test(prox); if (nasal) b = NAS[b] || b;
      const nu = [b]; for (const x of resto) nu.push(/[ieíé]/.test(x) ? "y" : "w"); let c2 = co;
      if (nasal && /^[mn]/.test(c2)) { if (ult && c2[0] === "m" || ult && c2 === "ns" && /[eéê]/.test(v)) { if (/[eéê]/.test(v)) nu.push("y"); else if (/[oaõ]/.test(v)) nu.push("w"); } c2 = c2.slice(1); }
      if (c2.endsWith("r") && prox[0] === "r" || c2.endsWith("s") && /^(s|c[eiéêí]|ç)/.test(prox)) c2 = c2.slice(0, -1);
      for (const x of c2) if (x === "l") nu.push("w"); else if (x === "r") nu.push("r"); else if (/[szx]/.test(x)) nu.push("s"); else if (/[ptkbdfgv]/.test(x)) nu.push(x);
      if ((o.at(-1) === "t" || o.at(-1) === "d") && /^(i|in|i0)$/.test(nu[0])) o[o.length - 1] = { t: "ch", d: "dj" }[o.at(-1)]; R.push([o, nu]);
    }); return R;
  }
  /** notas: [{t: silaba (duas numa nota: "te_a"), s: single|begin|middle|end, ac: respira antes}] -> [{o: ataque, n: nucleo e coda, f: 1 tonica, -1 depois dela, 0 resto}] */
  function verso(notas) {
    const P = [], L = [], fo = []; let cur = [];
    notas.forEach((n, i) => { const ped = n.t.split(/[\s_\u203f\u00a0~]+|,(?=[\wà-ü])/i).filter(limpa); ped.forEach((p, j) => { const ini = j > 0 || n.s === "single" || n.s === "begin", fim = j < ped.length - 1 || n.s === "single" || n.s === "end"; if (ini && cur.length) { P.push(cur); cur = []; } cur.push([limpa(p), i, /[,.;:!?]/.test(p)]); if (fim) { P.push(cur); cur = []; } }); }); if (cur.length) P.push(cur);
    for (const W of P) { const S = W.map(x => x[0]), PL = palavra(S), u = PL.at(-1)[1].slice(0, 2).join(" "), tn = ["i ax", "i u", "u ax", "u u"].includes(u) ? S.length - 1 : tonica(S), at = ATONAS.has(S.join(""));
      W.forEach((x, q) => { const f = at ? 0 : q === tn ? 1 : q > tn ? -1 : 0; fo[x[1]] = fo[x[1]] === undefined ? f : Math.max(f, fo[x[1]]); }); PL.forEach(([o, nu], q) => L.push([W[q][1], [...o], [...nu], W[q][2], q === W.length - 1])); }
    for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i]; if (notas[b[0]].ac) continue; const x = b[1].length ? b[1][0] : b[2][0]; if (a[2].at(-1) === "s" && (SON.has(x) || NUC.has(x))) a[2][a[2].length - 1] = "z"; if (!b[1].length && /^[zr]$/.test(a[2].at(-1)) && a[2].length > 1 && a[4]) b[1].unshift(a[2].pop()); }
    const out = []; for (const [i, o, nu] of L) { if (!out[i]) { out[i] = { o, n: nu, f: fo[i] }; continue; } const z = out[i], g = { i: "y", u: "w", e: "y", o: "w" }[z.n[0]]; if (g && !o.length) { z.o.push(g); z.n = nu; } else z.n = [...z.n, ...o, ...nu]; } return out;
  }
  return { verso, palavra, tonica, limpa };
})();
if (typeof module !== "undefined") module.exports = Norma;
