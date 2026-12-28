/* A voz do Mestre Dubois: um senhor simpatico, feito de uma voz masculina (Piper, pt-BR) que roda no proprio aparelho.
   O motor e o do Leitor de PDF (mesmo endereco); aqui ela fica mais grave, mais devagar, um pouco tremula e com ar. Usado no iPad e na pagina de voz do PC. */
"use strict";
const Velho = (() => {
  const MODELO = "https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx", MB = 63;
  let motor = "../leitor-de-pdf/voz-worker.js", W = null, n = 0, vez = 0, avisa = () => { }, contexto = null, sono = 0; const espera = new Map(), nos = new Set(), prontas = new Map();
  /** Envelhece um trecho: amostras e taxa entram, amostras saem na mesma taxa. */
  function envelhece(x, R, { passo = .885, tremor = .013, fala = .075, ar = .03 } = {}) {
    const N = Math.floor(x.length / passo * 1.02) + 1, y = new Float32Array(N), w = 2 * Math.PI / R; let p = 1, k = 0, env = 0, g1 = 0, h1 = 0, h2 = 0, lento = 0, alvo = 0, sem = 7;
    const acaso = () => (sem = sem * 16807 % 2147483647) / 1073741824 - 1, a = 1 - Math.exp(-w * 260), b = 1 - Math.exp(-w * 3300), c = 1 - Math.exp(-w * 1400), sobe = 1 - Math.exp(-1 / (R * .008)), cai = 1 - Math.exp(-1 / (R * .05));
    for (; k < N && p < x.length - 3; k++) {
      const i = p | 0, f = p - i, A = x[i - 1], B = x[i], C = x[i + 1], D = x[i + 2]; let v = B + .5 * f * (C - A + f * (2 * A - 5 * B + 4 * C - D + f * (3 * (B - C) + D - A)));
      if (k % 1100 === 0) alvo = acaso(); lento += (alvo - lento) * .0006; // a mao do tempo: a altura nunca fica parada
      const T = Math.sin(w * 5.1 * k + 1.3 * Math.sin(w * .7 * k)); p += passo * (1 + tremor * T + .009 * lento);
      const m = Math.abs(v); env += (m - env) * (m > env ? sobe : cai);
      g1 += (v - g1) * a; h1 += (v - h1) * b; const r = acaso(); h2 += (r - h2) * c; // mais peito, menos brilho, um sopro que acompanha a voz
      y[k] = (h1 + .32 * (v - h1) + .3 * g1) * (1 + fala * T) + (r - h2) * env * ar; }
    let pico = .01; for (let i = 0; i < k; i++) pico = Math.max(pico, Math.abs(y[i])); const G = .82 / pico; for (let i = 0; i < k; i++) y[i] *= G; return y.subarray(0, k); }
  /** Pedacos curtos: o primeiro sai logo, e os outros vao sendo feitos enquanto ele fala. */
  function pedacos(t) { const out = []; for (const f of t.match(/[^.!?;:]+[.!?;:]*\s*/g) || []) { const u = out.at(-1); if (u && u.length + f.length < (out.length === 1 ? 70 : 170)) out[out.length - 1] += f; else if (f.length > 230) { let r = f; while (r.length > 230) { const c = Math.max(r.lastIndexOf(", ", 200), 0) || r.lastIndexOf(" ", 200); out.push(r.slice(0, c + 1)); r = r.slice(c + 1); } out.push(r); } else out.push(f); } return out.map(x => x.trim()).filter(x => /[\p{L}\d]/u.test(x)); }
  function acorda() {
    clearTimeout(sono); if (W) return W; W = new Worker(motor, { type: "module" });
    W.onmessage = ({ data: d }) => { if (d.progresso !== undefined) return void (d.progresso < 1 && avisa("baixando", d.progresso)); const q = espera.get(d.id); espera.delete(d.id); d.erro ? q?.erro(new Error(d.erro)) : q?.ok(d.blob); };
    W.onerror = e => { e.preventDefault?.(); for (const q of espera.values()) q.erro(new Error("o motor da voz não abriu")); espera.clear(); W = null; }; return W; }
  const pede = texto => new Promise((ok, erro) => { const id = ++n; espera.set(id, { ok, erro }); acorda().postMessage({ id, texto, voz: "faber" }); });
  async function faz(texto) { if (prontas.has(texto)) return prontas.get(texto); const b = await contexto.decodeAudioData(await (await pede(texto)).arrayBuffer()), y = envelhece(b.getChannelData(0), b.sampleRate), s = contexto.createBuffer(1, y.length, b.sampleRate); s.copyToChannel(y, 0); if (prontas.size > 40) prontas.delete(prontas.keys().next().value); prontas.set(texto, s); return s; }
  /** Sem o motor: a voz de vovo do aparelho, se houver (iPhone e iPad tem), ou outra em portugues, mais grave. */
  function sistema(t, minha) { const S = window.speechSynthesis, v = S?.getVoices().filter(x => /^pt[-_]BR/i.test(x.lang)) || []; if (!v.length) return false; const vovo = v.find(x => /grandpa|vov[ôo]\b/i.test(x.name)), u = new SpeechSynthesisUtterance(t); u.voice = vovo || v.find(x => /felipe|daniel|reed|eddy|male/i.test(x.name)) || v[0]; u.lang = "pt-BR"; u.rate = .92; u.pitch = vovo ? 1 : .7; u.onend = u.onerror = () => minha === vez && avisa("quieto"); S.speak(u); avisa("falando"); return true; }
  const guardada = async () => { try { return !!await (await caches.open("vozes-v1")).match(MODELO); } catch { return false; } };
  function para() { vez++; for (const s of nos) { try { s.stop(); } catch { } } nos.clear(); window.speechSynthesis?.cancel(); if (espera.size) { W?.postMessage({ limpar: 1 }); } avisa("quieto"); clearTimeout(sono); sono = setTimeout(() => { W?.terminate(); W = null; espera.clear(); }, 180000); }
  /** Fala o texto. Sem a voz guardada e sem ordem de baixar, usa a do aparelho. Devolve "velho", "sistema" ou "muda". */
  async function fala(texto, { ctx, baixar = false } = {}) {
    para(); const minha = vez; contexto = ctx; clearTimeout(sono); ctx.resume?.(); if (!baixar && !await guardada()) return minha !== vez ? "muda" : sistema(texto, minha) ? "sistema" : "muda";
    avisa("pensando"); const L = pedacos(texto); let t = 0, prox = L.length ? faz(L[0]) : null;
    try { for (let i = 0; i < L.length; i++) { const b = await prox; if (minha !== vez) return "velho"; prox = L[i + 1] ? faz(L[i + 1]) : null; prox?.catch(() => { }); const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); t = Math.max(t, ctx.currentTime + .06); s.start(t); t += b.duration; nos.add(s); if (!i) avisa("falando"); s.onended = () => { nos.delete(s); if (i === L.length - 1 && minha === vez) para(); }; } }
    catch (e) { if (minha !== vez) return "velho"; return sistema(texto, minha) ? "sistema" : (avisa("erro", e.message), "muda"); } return "velho"; }
  /** Microfone: escreve enquanto ouve e entrega a frase pronta. No iPad quem reconhece e o Safari (a fala pode passar pelos servidores da Apple; no Chrome, pelos do Google). */
  let mic = null; const temMic = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  function ouve({ parcial, fim, erro }) {
    if (mic) return void mic.stop(); para(); const C = window.SpeechRecognition || window.webkitSpeechRecognition; if (!C) return erro("sem"); const r = mic = new C(); let dito = "", falhou = "", abriu = 0; const t0 = Date.now(); r.lang = "pt-BR"; r.interimResults = true; r.maxAlternatives = 1;
    r.onresult = e => { dito = [...e.results].map(x => x[0].transcript).join(" ").replace(/\s+/g, " ").trim(); parcial(dito); }; r.onerror = e => { falhou = e.error; }; r.onstart = r.onaudiostart = () => { abriu ||= Date.now(); };
    const acaba = () => { if (mic !== r) return; mic = null; clearTimeout(guarda); if (dito) fim(dito); else erro(falhou && falhou !== "no-speech" ? falhou : !parou && Date.now() - (abriu || t0) < 1500 ? "fechou" : "no-speech"); };
    let parou = false; const guarda = setTimeout(() => { if (mic === r && !abriu && !dito) { falhou = "fechou"; try { r.abort?.(); } catch { } acaba(); } }, 9000); // o iPad as vezes nao abre nem avisa
    const pare = r.stop.bind(r); r.stop = () => { parou = true; pare(); }; r.onend = acaba;
    try { r.start(); } catch (e) { mic = null; clearTimeout(guarda); erro(String(e.name || e)); } }
  const queixa = e => ({ "no-speech": "Não ouvi nada. Aperte o microfone e fale mais perto.", "not-allowed": "O microfone está bloqueado. Libere-o nos ajustes ou use o microfone do teclado.", "service-not-allowed": "Aqui o reconhecimento de voz não abre. Toque no campo e use o microfone do teclado.", network: "O reconhecimento de voz precisa de internet. Escreva ou use o microfone do teclado.", sem: "Este navegador não ouve sozinho. Toque no campo e use o microfone do teclado.", aborted: "Parei de ouvir." })[e] || "Não consegui ouvir. Escreva ou use o microfone do teclado.";
  /** O rosto: careca, barba branca, pince-nez; a boca mexe quando ele fala (classe "fala"). */
  const rosto = `<svg class="velho" viewBox="0 0 120 120" aria-hidden="true"><path d="M14 120q4-26 30-30h32q26 4 30 30z" fill="#2c3440"/><path d="M48 90h24l-12 16z" fill="#fff"/><path d="M52 95l8 4 8-4v9l-8-4-8 4z" fill="#7a1f2b"/><circle cx="25" cy="56" r="7" fill="#efbf9f"/><circle cx="95" cy="56" r="7" fill="#efbf9f"/><ellipse cx="60" cy="50" rx="35" ry="38" fill="#f6cfb2"/><path d="M25 52q-7-17 4-27 1 14 1 22zM95 52q7-17-4-27-1 14-1 22z" fill="#e9e9ec"/><path d="M26 58q4 14 13 11 21-9 42 0 9 3 13-11 5 48-34 50-39-2-34-50z" fill="#f4f4f6"/><ellipse class="boca" cx="60" cy="80" rx="9" ry="3" fill="#8e3b3b"/><path d="M60 69q-9-6-18 1-5 5-11 3 9 9 21 5 6-2 8-5 2 3 8 5 12 4 21-5-6 2-11-3-9-7-18-1z" fill="#fff" stroke="#d9d9df"/><path d="M55 57q5 10 10 0" fill="#eab594"/><g class="olhos" fill="#3c2f2a"><circle cx="46" cy="49" r="3"/><circle cx="74" cy="49" r="3"/></g><g fill="none" stroke="#a8842c" stroke-width="2"><circle cx="46" cy="49" r="9"/><circle cx="74" cy="49" r="9"/><path d="M55 48q5-4 10 0"/></g><g fill="none" stroke="#e9e9ec" stroke-width="4" stroke-linecap="round"><path d="M36 36q9-6 17-1M84 36q-9-6-17-1"/></g><g fill="none" stroke="#dba88a" stroke-width="1.5"><path d="M44 24q16-5 32 0M47 18q13-4 26 0"/></g><circle cx="36" cy="61" r="5" fill="#f0a58d" opacity=".6"/><circle cx="84" cy="61" r="5" fill="#f0a58d" opacity=".6"/></svg>`;
  return { ouve, queixa, temMic, rosto, get ouvindo() { return !!mic; }, aquece() { guardada().then(g => { if (g && !W) acorda().postMessage({ id: 0, texto: "a", voz: "faber" }); }); }, fala, para, guardada, envelhece, pedacos, MB, motor(u) { motor = u; }, ao(f) { avisa = f; }, get falando() { return nos.size > 0; } };
})();
