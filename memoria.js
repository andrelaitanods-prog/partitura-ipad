/* A memoria da escrita da pessoa (desenhos, palavras e palavras vizinhas) tem uma segunda copia no aparelho, fora do espaco apertado das preferencias. */
"use strict";
const Memoria = (() => {
  let bd, relogio, ultima = "";
  const abrirBd = () => bd ||= new Promise((ok, er) => { const r = indexedDB.open("partitura-escrita", 1); r.onupgradeneeded = () => r.result.createObjectStore("base"); r.onsuccess = () => ok(r.result); r.onerror = () => er(r.error); });
  const op = async (modo, f) => { const b = await abrirBd(); return new Promise((ok, er) => { const t = b.transaction("base", modo), r = f(t.objectStore("base")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => er(t.error); }); };
  const dados = () => ({ vez: cfg.vezMem || 0, meus: cfg.meus, palavras: cfg.palavras || [], vizinhas: cfg.vizinhas || [], ajudou: cfg.ajudou || 0 });
  /** Grava ja a segunda copia. */
  async function gravar() { clearTimeout(relogio); relogio = 0; const d = JSON.stringify(dados()); if (d === ultima) return; await op("readwrite", s => s.put(d, "meu")); ultima = d; }
  /** A memoria mudou: conta a vez (para saber qual copia e a mais nova) e agenda a gravacao. */
  function mudou() { cfg.vezMem = (cfg.vezMem || 0) + 1; clearTimeout(relogio); relogio = setTimeout(() => gravar().catch(console.warn), 1500); }
  /** Ao abrir: se as preferencias perderam a memoria, ela volta da segunda copia. */
  async function recuperar() { const t = await op("readonly", s => s.get("meu")); if (!t) { if (cfg.meus.length) await gravar(); return 0; } const d = JSON.parse(t); if ((d.vez || 0) <= (cfg.vezMem || 0) || !Array.isArray(d.meus)) return 0; const n = d.meus.length - cfg.meus.length; Object.assign(cfg, { meus: d.meus, palavras: d.palavras || [], vizinhas: d.vizinhas || [], ajudou: d.ajudou || 0, vezMem: d.vez }); return Math.max(0, n); }
  return { mudou, gravar, recuperar };
})();
