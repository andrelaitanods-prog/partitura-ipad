/* Trabalhador do canto: guarda as silabas gravadas e monta as frases sem travar a tela. */
"use strict";
importScripts("voz.js");
const regs = new Map();
onmessage = e => { const m = e.data; try {
  if (m.reg) { const r = regs.get(m.reg) || { midi: m.midi, un: {}, R: m.R, de: {}, grupo: m.reg[0] }; for (const k in m.un) { r.un[k] = m.un[k]; r.de[k] = { x: m.x, i0: Math.round(m.un[k].i) }; } r.som = k => r.de[k]; r.cache?.clear(); r.pas = null; regs.set(m.reg, r); return postMessage({ id: m.id }); }
  const l = [...regs.values()].filter(r => r.grupo === m.grupo), y = Voz.frase(m.silabas, x => l.reduce((a, b) => Math.abs(b.midi - x) < Math.abs(a.midi - x) ? b : a), m.op), z = new Float32Array(y); postMessage({ id: m.id, y: z, margem: y.margem }, [z.buffer]);
} catch (x) { postMessage({ id: m.id, erro: String(x?.stack || x) }); } };
