/* Instalar na tela de inicio e atualizar sozinho. Usa o que app.js e gestos.js ja definiram. */
const VERSAO = "6b11c759c2", instalado = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ehApple = /iPad|iPhone/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let registro = null, novaPronta = false, ultToque = 0, convite = null;

/* ---- atualizacao: baixa em segundo plano e troca quando nada esta sendo escrito ---- */
for (const t of ["pointerdown", "keydown"]) addEventListener(t, () => { ultToque = performance.now(); }, true);
const ocupado = () => blocos.length || idCaneta !== null || (P && dlg.open) || toque || (!document.hidden && performance.now() - ultToque < (P?.pilha?.length ? 20000 : 4000) && ultToque);
async function trocarVersao() {
  if (!novaPronta) return; if (ocupado()) return void setTimeout(trocarVersao, 2000);
  novaPronta = false; await guardarJa(); if (ocupado()) { novaPronta = true; return void setTimeout(trocarVersao, 2000); }
  sessionStorage.setItem("partitura-nova", VERSAO); location.reload();
}
async function procurarVersao(avisa) {
  if (!registro) return avisa && avisar("Abra o app pelo endereço da internet para atualizar."); if (avisa) avisar("Procurando atualização…", 8000);
  try { await registro.update(); } catch { return avisa && avisar("Sem internet agora. O app se atualiza sozinho quando a conexão voltar.", 4000); }
  if (avisa && !registro.installing && !registro.waiting && !novaPronta) avisar("Você já está na versão mais nova.");
  else if (avisa) { dlg.close(); avisar("Baixando a versão nova. O app troca sozinho.", 5000); }
}
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.search.includes("sw"))) {
  const jaTinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("message", e => { if (e.data === "versao-nova?") e.ports[0]?.postMessage("sei trocar"); });
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (jaTinha || registro?.trocas) { novaPronta = true; trocarVersao(); } if (registro) registro.trocas = 1; });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(r => { registro = r; r.trocas = navigator.serviceWorker.controller ? 1 : 0; r.update().catch(() => {}); }).catch(() => {});
  let ult = Date.now(); const talvez = () => { if (!document.hidden && Date.now() - ult > 60000) { ult = Date.now(); procurarVersao(false); } };
  document.addEventListener("visibilitychange", () => { talvez(); if (document.hidden) trocarVersao(); }); addEventListener("online", talvez); setInterval(talvez, 15 * 60000);
}
if (sessionStorage.getItem("partitura-nova")) { const v = sessionStorage.getItem("partitura-nova"); sessionStorage.removeItem("partitura-nova"); if (v !== VERSAO) setTimeout(() => avisar("App atualizado.", 3500), 800); }

/* ---- instalacao ---- */
addEventListener("beforeinstallprompt", e => { e.preventDefault(); convite = e; });
const COMPARTILHAR = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" style="vertical-align:-5px"><path d="M12 15V3M8 6.5 12 3l4 3.5M7 10H5v11h14V10h-2"/></svg>';
function janelaInstalar() {
  if (convite) { convite.prompt(); convite = null; return; }
  janela(`<h2>Instalar no iPad</h2><p>O app fica na tela de início, abre em tela cheia, funciona sem internet e se atualiza sozinho.</p>
    <ol class="passos"><li>No Safari, toque em <b>Compartilhar</b> ${COMPARTILHAR} no alto da tela.</li><li>Escolha <b>Adicionar à Tela de Início</b>. Se não aparecer, toque antes em <b>Ver mais</b>.</li><li>Se houver a opção <b>Abrir como App da Web</b>, deixe ligada. Toque em <b>Adicionar</b>.</li><li>Abra pelo ícone <b>Partitura</b>.</li></ol>
    <h3>Levar o que já está aqui</h3><p>O app instalado começa vazio: o iPad separa os dados dele dos dados do Safari. Guarde a cópia aqui e, no app instalado, abra <b>Arquivo → Trazer cópia</b>.</p>
    <div class="op"><button class="forte" data-x="copia">Guardar cópia</button></div><div class="fim"><button data-x="fechar">Fechar</button></div>`, { copia: guardarCopia });
}
async function guardarCopia() {
  await guardarJa(); const partituras = await Arquivos.listar(); const r = await Arquivos.enviar("copia-partitura-ipad.json", JSON.stringify({ tipo: "copia-partitura-ipad", partituras, cfg }));
  if (r !== "cancelado") avisar("Cópia guardada com " + partituras.length + (partituras.length === 1 ? " partitura." : " partituras."), 4000);
}
/** Junta a copia ao que ja existe; se a mesma partitura estiver nos dois lados, fica a mais recente. */
async function trazerCopia(texto) {
  let d; try { d = JSON.parse(texto); } catch { d = null; } if (d?.tipo !== "copia-partitura-ipad" || !Array.isArray(d.partituras)) throw new Error("Este arquivo não é uma cópia do Partitura iPad.");
  const aqui = new Map((await Arquivos.listar()).map(r => [String(r.id), r])); let n = 0;
  for (const r of d.partituras) { if (typeof r?.xml !== "string" || !r.id) continue; const v = aqui.get(String(r.id)); if (v && v.quando >= r.quando) continue; await Arquivos.guardar({ id: String(r.id).replace(/[^\w-]/g, ""), titulo: String(r.titulo || "Sem título"), quando: +r.quando || Date.now(), xml: r.xml, ...(r.arquivo ? { arquivo: String(r.arquivo) } : {}) }); if (reg && String(reg.id) === String(r.id)) reg.apagada = true; n++; }
  if (Array.isArray(d.cfg?.meus) && d.cfg.meus.length > cfg.meus.length) { cfg.meus = d.cfg.meus; for (const k of ["palavras", "vizinhas"]) if (Array.isArray(d.cfg[k])) cfg[k] = [...new Set([...d.cfg[k], ...cfg[k]])].filter(w => typeof w === "string").slice(-1500); Memoria.mudou(); salvarCfg(); Rede.ensinar(cfg.meus); Letras.ensinar(cfg.meus); LetraCaneta.aprendeTudo(); }
  return n;
}
const pedirCopia = () => { const i = document.createElement("input"); i.type = "file"; i.onchange = async () => { const f = i.files[0]; if (!f) return; try { const n = await trazerCopia(await f.text()); await janelaInicio(); avisar(n ? n + (n === 1 ? " partitura trazida." : " partituras trazidas.") : "Tudo o que está na cópia já estava aqui.", 4000); } catch (x) { avisar(x.message, 5000); } }; i.click(); };
$("#instalar").hidden = instalado || !(ehApple || "onbeforeinstallprompt" in window); $("#instalar").addEventListener("click", e => { e.stopPropagation(); janelaInstalar(); });
comecar();
if (location.hash === "#instalar" && !instalado) { const abre = () => vrv ? setTimeout(janelaInstalar, 300) : setTimeout(abre, 200); abre(); }
