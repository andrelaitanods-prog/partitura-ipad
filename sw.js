// Guarda o app inteiro para abrir sem internet. 91b9822bc7 muda a cada build.
const V = "91b9822bc7", C = "partitura-" + V, A = ["./", "LICENCAS.txt", "app.js", "arquivos.js", "arranjo.js", "atualizar.js", "canto.js", "cantor.js", "cifra.js", "cifra_caneta.js", "cores.js", "desenho.js", "dicionario.js", "dubois.js", "estilo.css", "extras.js", "faixa.js", "faixa_dados.js", "filtro_letra.js", "gestos.js", "gould.js", "grupo.js", "icone-180.png", "icone-512.png", "icones.js", "index.html", "juntar.js", "leitor.js", "letra.js", "letras.js", "lingua.js", "manifest.webmanifest", "memoria.js", "meus_plugins.js", "modelo.js", "musescore.js", "norma.js", "palavras.js", "pesos.js", "pesos_canto.js", "pesos_canto2.js", "pesos_cifra.js", "pesos_letras.js", "pesos_texto.js", "plugins.js", "qml.js", "rede.js", "revisor.js", "sons.js", "texto.js", "toque.js", "velho.js", "verovio.js", "voz.js", "voz_trab.js"];
// ?v= evita que a rede devolva um arquivo velho guardado no caminho e misture duas versoes.
const baixar = c => Promise.all(A.map(async u => { const r = await fetch(u + "?v=" + V, { cache: "reload" }); if (!r.ok) throw new Error(u + " " + r.status); await c.put(u, r); }));
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(baixar).then(() => self.skipWaiting())));
// Paginas novas trocam sozinhas na hora certa; as de antes de 25/12/2026 nao sabem, entao sao reabertas daqui.
async function avisarPagina(p) {
  const sabe = await new Promise(ok => { const m = new MessageChannel(); m.port1.onmessage = () => ok(true); setTimeout(() => ok(false), 2500); p.postMessage("versao-nova?", [m.port2]); });
  if (!sabe) await p.navigate(p.url).catch(() => {});
}
self.addEventListener("activate", e => e.waitUntil((async () => {
  const velhas = (await caches.keys()).filter(x => x.startsWith("partitura-") && x !== C); await Promise.all(velhas.map(x => caches.delete(x))); await self.clients.claim();
  if (velhas.length) self.clients.matchAll({ type: "window" }).then(l => l.forEach(avisarPagina));
})()));
self.addEventListener("fetch", e => { if (e.request.method === "GET" && new URL(e.request.url).origin === location.origin) e.respondWith(caches.open(C).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
