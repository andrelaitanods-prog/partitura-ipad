/* Biblioteca no aparelho (IndexedDB), leitura de .mxl e envio do arquivo. */
"use strict";
const Arquivos = (() => {
  let bd;
  const abrir = () => bd ||= new Promise((ok, er) => {
    const r = indexedDB.open("partitura-ipad", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("partituras", { keyPath: "id" });
    r.onsuccess = () => ok(r.result); r.onerror = () => er(r.error);
  });
  const op = async (modo, f) => { const b = await abrir(); return new Promise((ok, er) => { const t = b.transaction("partituras", modo), r = f(t.objectStore("partituras")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => er(t.error); }); };

  async function descompactar(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), arqs = {};
    let f = buf.byteLength - 22;
    while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
    if (f < 0) throw new Error("O arquivo compactado está danificado.");
    let p = v.getUint32(f + 16, true);
    for (let i = v.getUint16(f + 10, true); i > 0; i--) {
      const met = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), ini = v.getUint32(p + 42, true);
      const nome = new TextDecoder().decode(u.subarray(p + 46, p + 46 + n));
      const d = ini + 30 + v.getUint16(ini + 26, true) + v.getUint16(ini + 28, true);
      arqs[nome] = { met, dados: u.slice(d, d + tam) };
      p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    const ler = async a => new Uint8Array(await new Response(a.met === 8 ? new Blob([a.dados]).stream().pipeThrough(new DecompressionStream("deflate-raw")) : new Blob([a.dados])).arrayBuffer());
    const cont = arqs["META-INF/container.xml"];
    let nome = cont && new DOMParser().parseFromString(new TextDecoder().decode(await ler(cont)), "application/xml").querySelector("rootfile")?.getAttribute("full-path");
    if (!arqs[nome]) nome = Object.keys(arqs).find(x => !x.startsWith("META-INF") && /\.(xml|musicxml)$/i.test(x));
    if (!nome) throw new Error("Não achei a partitura dentro do arquivo.");
    return decodificar(await ler(arqs[nome]));
  }
  function decodificar(u) {
    if (u[0] === 0xFE && u[1] === 0xFF) return new TextDecoder("utf-16be").decode(u);
    if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder("utf-16le").decode(u);
    return new TextDecoder().decode(u);
  }
  async function ler(file) {
    if (/\.(mscz|mscx|sib)$/i.test(file.name)) throw new Error("Abra o arquivo .musicxml: o programa do PC cria um ao lado do .mscz.");
    const buf = await file.arrayBuffer(), u = new Uint8Array(buf);
    return u[0] === 0x50 && u[1] === 0x4B ? descompactar(buf) : decodificar(u);
  }
  /** Folha de compartilhar do iPad (Salvar em Arquivos > Google Drive); no computador, baixa. */
  async function enviar(nome, xml) {
    const toque = navigator.maxTouchPoints > 1;
    if (toque && navigator.canShare) for (const type of ["application/vnd.recordare.musicxml+xml", "text/xml", "application/octet-stream"]) {
      const f = new File([xml], nome, { type });
      if (!navigator.canShare({ files: [f] })) continue;
      try { await navigator.share({ files: [f] }); return "enviado"; } catch (e) { if (e.name === "AbortError") return "cancelado"; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([xml], { type: "application/octet-stream" })); a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return "baixado";
  }
  return { ler, enviar, guardar: r => op("readwrite", s => s.put(r)), pegar: id => op("readonly", s => s.get(id)), apagar: id => op("readwrite", s => s.delete(id)), listar: () => op("readonly", s => s.getAll()) };
})();
window.Arquivos = Arquivos;
