// Guarda o app inteiro para abrir sem internet. 298a4cd3bc muda a cada build.
const C = "partitura-298a4cd3bc", A = ["./", "LICENCAS.txt", "app.js", "arquivos.js", "estilo.css", "icone-180.png", "icone-512.png", "icones.js", "index.html", "leitor.js", "manifest.webmanifest", "modelo.js", "pesos.js", "rede.js", "verovio.js"];
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(c => c.addAll(A.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("partitura-") && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => { if (e.request.method === "GET") e.respondWith(caches.open(C).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
