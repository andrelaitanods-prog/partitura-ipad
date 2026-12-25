/* Som dos instrumentos: gravacoes do MS Basic (MIT) baixadas so quando usadas, e o audio MuseSounds feito no PC. */
"use strict";
const Sons = (() => {
  const I = {"1":{"n":[28,32,36,40,44,48,52,56,60,64,68,72,76,80,84,88,92,96,100],"s":1},"7":{"n":[33,37,41,45,49,53,57,61,65,69,73,77,81,85],"s":1},"20":{"n":[36,40,44,48,52,56,60,64,68,72,76,80,84,88,92],"s":0},"25":{"n":[40,44,48,52,56,60,64,68,72,76,80],"s":1},"41":{"n":[55,59,63,67,71,75,79,83,87,91,95,99],"s":0},"42":{"n":[48,52,56,60,64,68,72,76,80,84,88],"s":0},"43":{"n":[36,40,44,48,52,56,60,64,68,72,76,80],"s":0},"44":{"n":[28,32,36,40,44,48,52,56,60],"s":0},"47":{"n":[31,35,39,43,47,51,55,59,63,67,71,75,79,83,87,91,95],"s":1},"48":{"n":[38,42,46,50,54,58],"s":1},"53":{"n":[40,44,48,52,56,60,64,68,72,76,80,84],"s":0},"57":{"n":[52,56,60,64,68,72,76,80,84,88],"s":0},"58":{"n":[38,42,46,50,54,58,62,66,70,74],"s":0},"59":{"n":[28,32,36,40,44,48,52,56,60,64],"s":0},"61":{"n":[38,42,46,50,54,58,62,66,70,74,78],"s":0},"66":{"n":[48,52,56,60,64,68,72,76,80,84],"s":0},"69":{"n":[58,62,66,70,74,78,82,86,90,94],"s":0},"71":{"n":[34,38,42,46,50,54,58,62,66,70,74],"s":0},"72":{"n":[50,54,58,62,66,70,74,78,82,86,90,94],"s":0},"73":{"n":[74,78,82,86,90,94,98,102,106],"s":0},"74":{"n":[59,63,67,71,75,79,83,87,91,95,99],"s":0}}, FAM = [[8, 1], [16, 47], [24, 20], [32, 25], [40, 44], [41, 41], [42, 42], [43, 43], [44, 44], [46, 41], [47, 47], [48, 48], [52, 41], [56, 53], [57, 57], [58, 58], [59, 59], [60, 57], [64, 61], [68, 66], [70, 69], [71, 71], [72, 72], [73, 73], [80, 74], [128, 1]], prontos = new Map(), indo = new Map();
  const qual = prog => I[prog] ? prog : FAM.find(f => prog <= f[0])?.[1] || 1;
  const programa = p => qual(+[...P.doc.getElementsByTagName("score-part")].find(s => s.getAttribute("id") === P.partes[p]?.getAttribute("id"))?.querySelector("midi-program")?.textContent || 1);
  async function pegar(url) { let c; try { c = await caches.open("sons-1"); const r = await c.match(url); if (r) return r.arrayBuffer(); } catch { /* sem guardar */ } const r = await fetch(url); if (!r.ok) throw new Error("som " + r.status); c?.put(url, r.clone()).catch(() => {}); return r.arrayBuffer(); }
  function carregar(a, prog) {
    if (!indo.has(prog)) indo.set(prog, (async () => {
      const buf = await a.decodeAudioData(await pegar(`sons/p${prog}.mp3`)), x = buf.getChannelData(0), R = buf.sampleRate, { n, s } = I[prog]; let k = 0, mx = 0; for (let i = 0; i < R * .13; i++) if (Math.abs(x[i]) > mx) { mx = Math.abs(x[i]); k = i; } // o estalo da marca, em .05 s
      const zero = k + Math.round(.049 * R), passo = 3.4 * R, L = Math.round(3.3 * R), i0 = Math.round(1.1 * R), i1 = Math.round(2.7 * R), F = Math.round(.35 * R);
      const notas = n.map((midi, j) => { const b = a.createBuffer(1, L, R), y = b.getChannelData(0), ini = Math.round(zero + j * passo); y.set(x.subarray(ini, Math.min(x.length, ini + L))); if (!s) for (let i = 0; i < F; i++) { const f = i / F, d = i1 - F + i; y[d] = y[d] * Math.cos(f * Math.PI / 2) + y[i0 - F + i] * Math.sin(f * Math.PI / 2); } return { midi, b }; }); // emenda do trecho que se repete na nota longa
      prontos.set(prog, { notas, s, i0: i0 / R, i1: i1 / R });
    })().catch(e => { indo.delete(prog); throw e; })); return indo.get(prog);
  }
  /** Toca e devolve as fontes, ou null se este som ainda nao foi baixado. */
  function tocarNota(a, prog, midi, ini, dur, vol) {
    const p = prontos.get(prog); if (!p) return null; const q = p.notas.reduce((m, o) => Math.abs(o.midi - midi) < Math.abs(m.midi - midi) ? o : m), o = a.createBufferSource(), g = a.createGain(), solta = p.s ? .5 : .12; o.buffer = q.b; o.playbackRate.value = 2 ** ((midi - q.midi) / 12);
    if (!p.s) { o.loop = true; o.loopStart = p.i0; o.loopEnd = p.i1; } g.gain.setValueAtTime(vol, ini); g.gain.setValueAtTime(vol, ini + Math.max(.03, dur)); g.gain.linearRampToValueAtTime(0, ini + Math.max(.03, dur) + solta);
    o.connect(g).connect(a.destination); o.start(ini); o.stop(ini + dur + solta + .05); return [o];
  }
  const faltam = () => [...new Set(P.partes.map((_, p) => programa(p)))].filter(x => !prontos.has(x));
  return { programa, carregar, tocarNota, faltam, prontos };
})();
