/* Escrever juntos: varias pessoas na mesma partitura, direto entre aparelhos (WebRTC, cifrado).
   Quem cria a sala guarda a versao que vale e numera as mudancas; cada mudanca viaja por compasso (parte,compasso).
   Um servico publico (PeerJS) so apresenta os aparelhos; um STUN (Cloudflare) diz a cada um o proprio endereco. Nenhum ve a musica.
   O fim do codigo e um segredo que nunca vai ao servico: serve para um aparelho provar ao outro que tem o convite. */
"use strict";
const Grupo = (() => {
  const LETRAS = "abcdefghjkmnpqrstuvwxyz23456789", CORES_P = ["#c2410c", "#0f766e", "#7c3aed", "#be185d", "#4d7c0f", "#0369a1", "#a16207", "#9f1239"], MAX = 12, GUARDA = "partitura-sala";
  let G = null, dedo = false; const fila = [], sorteio = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => LETRAS[b % LETRAS.length]).join(""), so = c => String(c || "").toLowerCase().replace(/^.*sala=/, "").replace(/[^a-z0-9]/g, "").slice(0, 15), bonito = c => c.replace(/(.{5})(?=.)/g, "$1-"), idSala = c => "partitura-" + c.slice(0, 5);
  const nome = () => (cfg.nome || "").trim().slice(0, 24) || "Alguém", digital = sdp => /a=fingerprint:\S+ (\S+)/.exec(sdp || "")?.[1] || "";
  const prova = async (papel, dono, conv) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode([papel, G.cod, dono, conv].join("|"))))].map(b => b.toString(16).padStart(2, "0")).join("");

  /* ---- apresentacao dos aparelhos ---- */
  function sinal(id, ao) {
    const s = { fim: false, pronto: false }, abre = () => { const w = s.w = new WebSocket(`${window.SINAL || "wss://0.peerjs.com/peerjs"}?key=peerjs&id=${id}&token=${sorteio(10)}&version=1.5.4`);
      w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === "OPEN") { s.pronto = true; ao.pronto?.(); } else if (m.type === "ID-TAKEN") ao.ocupado?.(); else if (m.type === "EXPIRE") ao.ausente?.(m.src); else if (["OFFER", "ANSWER", "CANDIDATE"].includes(m.type) && m.payload) ao.chega(m.src, m.type, { c: m.payload.candidate, sdp: m.payload.sdp?.sdp, id: String(m.payload.connectionId || "") }); };
      w.onclose = () => { s.pronto = false; if (!s.fim) setTimeout(() => !s.fim && abre(), 3000); }; }; abre();
    const bat = setInterval(() => s.w.readyState === 1 && s.w.send('{"type":"HEARTBEAT"}'), 5000); s.diz = (dst, type, payload) => s.w.readyState === 1 && s.w.send(JSON.stringify({ type, dst, payload })); s.fecha = () => { s.fim = true; clearInterval(bat); s.w.close(); }; return s;
  }
  /** O servico so repassa mensagens no formato completo do PeerJS. */
  const carta = (c, tipo, d) => G?.sinal?.diz(c.quem, tipo, tipo === "CANDIDATE" ? { candidate: d, type: "data", connectionId: c.id } : { sdp: { type: tipo.toLowerCase(), sdp: d }, type: "data", connectionId: c.id, label: c.id, reliable: true, serialization: "raw", browser: "app" });
  function par(quem, chama) { // uma ligacao com outro aparelho
    const g = G, pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }] }), c = { quem, id: "dc_" + sorteio(10), pc, dc: null, ok: false, visto: Date.now(), espera: [], fim: Promise.resolve(), parte: "" };
    pc.onicecandidate = e => e.candidate && G === g && carta(c, "CANDIDATE", e.candidate.toJSON()); pc.onconnectionstatechange = () => ["failed", "closed"].includes(pc.connectionState) && caiu(c);
    const canal = dc => { c.dc = dc; dc.onopen = async () => { if (!g.dono && G === g) diz(c, { t: "ola", prova: await prova("convidado", digital(pc.remoteDescription.sdp), digital(pc.localDescription.sdp)), nome: nome(), eu: g.eu, ep: g.ep, seq: g.seq }); }; dc.onclose = () => caiu(c); dc.onmessage = e => { c.visto = Date.now(); const t = String(e.data); c.parte += t.slice(1); if (c.parte.length > 8e7) return caiu(c); if (t[0] === "1") { const x = c.parte; c.parte = ""; fila.push([c, x]); escoa(); } }; };
    if (chama) { canal(pc.createDataChannel("partitura")); pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => G === g && carta(c, "OFFER", pc.localDescription.sdp)).catch(() => caiu(c)); } else pc.ondatachannel = e => canal(e.channel);
    return c;
  }
  async function trata(c, tipo, x) { try { if (tipo === "CANDIDATE") { if (c.pc.remoteDescription) await c.pc.addIceCandidate(x.c); else c.espera.push(x.c); return; } await c.pc.setRemoteDescription({ type: tipo === "OFFER" ? "offer" : "answer", sdp: x.sdp }); for (const k of c.espera.splice(0)) await c.pc.addIceCandidate(k).catch(() => {}); if (tipo === "OFFER") { await c.pc.setLocalDescription(await c.pc.createAnswer()); carta(c, "ANSWER", c.pc.localDescription.sdp); } } catch (e) { console.warn(e); caiu(c); } }
  function diz(c, m) { // em pedacos, sem entupir o canal
    const t = JSON.stringify(m), N = 15000; c.fim = c.fim.then(async () => { for (let i = 0; i < t.length || !i; i += N) { while (c.dc?.readyState === "open" && c.dc.bufferedAmount > 1e6) await new Promise(r => setTimeout(r, 30)); if (c.dc?.readyState !== "open") return; c.dc.send((i + N >= t.length ? "1" : "0") + t.slice(i, i + N)); } }).catch(() => {});
  }
  const todos = (m, menos) => { if (G) for (const c of G.pares.values()) if (c.ok && c !== menos) diz(c, m); };
  function caiu(c) {
    if (!G || c.morto) return; c.morto = true; try { c.pc.close(); } catch { /* ja fechado */ }
    if (G.dono) { if (G.pares.get(c.quem) === c) G.pares.delete(c.quem); if (c.ok && ![...G.pares.values()].some(o => o.eu === c.eu)) { const p = G.gente.get(c.eu); G.gente.delete(c.eu); todos({ t: "saiu", id: c.eu }); if (p) avisar(p.nome + " saiu."); } }
    else if (G.host === c) { G.host = null; if (G.voo) { for (const k of G.voo.l) { G.sujo.add(k); G.x.delete(k); } G.tudo ||= G.voo.tudo; G.voo = null; } G.gente.clear(); if (G.entrou) lembrar(); religar(); }
    mostra();
  }
  function religar(ja) { if (!G || G.dono || G.host?.ok) return; clearTimeout(G.rel); G.rel = setTimeout(() => { if (!G || G.dono || G.host?.ok) return; if (G.host && Date.now() - G.host.nasceu < 12000) return religar(); if (G.host) { const h = G.host; h.morto = true; h.pc.close(); G.host = null; } if (!G.sinal.pronto) return religar(); G.host = par(idSala(G.cod), true); G.host.nasceu = Date.now(); religar(); }, ja ? 50 : 2500); }

  /* ---- a partitura em pedacos ---- */
  const limpo = n => { const c = n.cloneNode(true); for (const x of c.getElementsByTagName("note")) { if (P.auto.has(x.getAttribute("id")) && filho(x, "rest")) x.append(P.doc.createProcessingInstruction("vaga", "")); x.removeAttribute("id"); } return new XMLSerializer().serializeToString(c); };
  const doComp = k => { const [p, m] = k.split(",").map(Number); return limpo(P.comp[p][m]); }, cabecalhoXml = () => [...P.doc.documentElement.children].filter(c => c.localName !== "part").map(c => new XMLSerializer().serializeToString(c)).join("");
  const lerXml = t => { const d = new DOMParser().parseFromString(t, "text/xml"); if (d.getElementsByTagName("parsererror").length) throw new Error("xml"); return d.documentElement; };
  function esquecer(ks) { // o desfazer daqui nao pode apagar o que outra pessoa escreveu
    for (const n of ["pilha", "refeitos"]) { const l = P[n], i = l.findLastIndex(t => t.tudo); P[n] = l.slice(i + 1).filter(t => { for (const k of ks) t.antes.delete(k); return t.antes.size; }); } mudou.u = P.pilha.at(-1);
  }
  function porComp(k, xml) {
    const [p, m] = k.split(",").map(Number); if (!P.comp[p]?.[m]) throw new Error("compasso"); const r = lerXml(xml); if (r.localName !== "measure") throw new Error("compasso"); const n = P.doc.importNode(r, true);
    for (const x of n.getElementsByTagName("note")) { x.setAttribute("id", P.novoId()); const v = [...x.childNodes].find(c => c.nodeType === 7 && c.target === "vaga"); if (v) { v.remove(); if (filho(x, "rest")) P.auto.add(x.getAttribute("id")); } }
    P.trocar(k, n); P.estados = P.partes.map(() => []); P.acidentes(p, m, true); return m;
  }
  function porCab(xml) { const r = lerXml("<x>" + xml + "</x>"), l = filho(r, "part-list"); if (!l || filhos(l, "score-part").length !== P.partes.length) return; const raiz = P.doc.documentElement; for (const c of [...raiz.children]) if (c.localName !== "part") c.remove(); for (const c of [...r.children]) raiz.insertBefore(P.doc.importNode(c, true), P.partes[0]); P.indexar(); G.cab = cabecalhoXml(); montar(); }
  /** Poe na tela mudancas de outra pessoa. l: [chave, xml, versao] */
  function aplicar(l, cab) {
    const ms = new Set(), ks = []; G.mudo = true; try { for (const [k, xml, v] of l) { if (doComp(k) !== xml) { ms.add(porComp(k, xml)); ks.push(k); } G.v.set(k, v); G.x.set(k, xml); G.sujo.delete(k); } if (ks.length) { esquecer(ks); sel = sel.filter(id => P.achar(id)); fecharOpcoes(); atualizar([...ms]); } if (cab && cab !== cabecalhoXml()) porCab(cab); } finally { G.mudo = false; }
  }
  function porTudo(xml, r) { const c = cursor, x = area.scrollLeft, y = area.scrollTop, vis = visiveis, n = P?.partes.length; G.mudo = true; try { abrir(xml, r || reg); if (n === P.partes.length) visiveis = vis; if (c && P.comp[c.p]?.[c.m]) cursor = c; montar(); area.scrollLeft = x; area.scrollTop = y; guardarLogo(); } finally { G.mudo = false; } G.sujo.clear(); G.adiado.clear(); G.tudo = false; G.x.clear(); G.cab = cabecalhoXml(); }

  /* ---- o que mudou aqui ---- */
  function vigiar() { if (!P || P.vigiada) return; P.vigiada = true; const base = Partitura.prototype, marca = f => G && !G.mudo && f();
    P.tocar = function (p, m) { marca(() => G.sujo.add(p + "," + m)); return base.tocar.call(this, p, m); }; P.tocarTudo = function () { marca(() => G.tudo = true); return base.tocarTudo.call(this); }; P.reverter = function (t) { marca(() => { if (t.tudo) G.tudo = true; else for (const k of t.antes.keys()) G.sujo.add(k); }); return base.reverter.call(this, t); }; }
  let rel = 0; const mexeu = () => { if (!G || G.mudo) return; clearTimeout(rel); rel = setTimeout(levar, 90); };
  function levar() {
    if (!G || !P || G.reg !== reg.id || dedo) return dedo && mexeu(); if (!G.dono && (!G.host?.ok || G.voo)) { if (!G.host?.ok && G.entrou) lembrar(); return; }
    if (G.tudo) { G.tudo = false; G.sujo.clear(); G.x.clear(); G.cab = cabecalhoXml(); const xml = P.exportar(); if (G.dono) { G.ep = sorteio(8); G.seq++; G.v.clear(); todos({ t: "x", xml, ep: G.ep, seq: G.seq, quem: nome() }); } else { G.voo = { l: [], tudo: true }; diz(G.host, { t: "x", xml, ep: G.ep, seq: G.seq }); } return; }
    const l = [], volta = []; for (const k of G.sujo) { const [p, m] = k.split(",").map(Number); if (!P.comp[p]?.[m]) continue; const x = doComp(k); if (x !== G.x.get(k)) { G.x.set(k, x); l.push([k, x, G.v.get(k) || 0]); } else if (G.adiado.has(k)) volta.push(G.adiado.get(k)); G.adiado.delete(k); } G.sujo.clear(); if (volta.length) aplicar(volta); const c = cabecalhoXml(), cab = c !== G.cab ? c : undefined; G.cab = c; if (!l.length && !cab) return;
    if (G.dono) { for (const o of l) { o[2] = ++G.seq; G.v.set(o[0], G.seq); } todos({ t: "c", l, cab, seq: G.seq }); } else { G.voo = { l: l.map(o => o[0]), tudo: false }; diz(G.host, { t: "c", l, cab }); }
  }
  async function salvarCopia(xml) { const t = P.titulo + " (minha cópia)"; await Arquivos.guardar({ id: String(Date.now()), titulo: t, quando: Date.now(), xml }).catch(() => {}); avisar("A partitura do grupo mudou enquanto você estava sem ligação. Guardei a sua versão como “" + t + "”.", 8000); }

  /* ---- mensagens ---- */
  function escoa() { if (dedo) return; while (fila.length) { const [c, t] = fila.shift(); let m; try { m = JSON.parse(t); } catch { continue; } if (!G || c.morto) continue; const r = c.trava || Promise.resolve(); if (!c.ok || c.trava) { c.trava = r.then(() => G && !c.morto && chegou(c, m)).catch(e => { console.warn(e); }); const x = c.trava; x.then(() => { if (c.trava === x) c.trava = null; }); } else try { chegou(c, m); } catch (e) { console.warn(e); } } }
  window.addEventListener("pointerdown", () => dedo = true, true); for (const n of ["pointerup", "pointercancel"]) window.addEventListener(n, () => { dedo = false; setTimeout(escoa, 60); }, true);
  const estado = () => ({ gente: [...G.gente.entries()], ep: G.ep, seq: G.seq });
  function chegou(c, m) {
    if (m.t === "ping") return; if (G.dono) return c.ok ? doConvidado(c, m) : m.t === "ola" ? receber(c, m) : caiu(c); if (c !== G.host) return; if (!c.ok) return ["tudo", "mud", "cheia"].includes(m.t) ? daSala(c, m) : null;
    doDono(m);
  }
  async function receber(c, m) { // porta da sala
    const d = digital(c.pc.localDescription.sdp), q = digital(c.pc.remoteDescription.sdp); if (m.prova !== await prova("convidado", d, q)) return caiu(c); const p = await prova("dono", d, q); if (!G || c.morto) return; if (G.pares.size > MAX) { diz(c, { t: "cheia", prova: p }); return void setTimeout(() => caiu(c), 800); }
    if (dedo) await new Promise(r => { const i = setInterval(() => { if (!dedo) { clearInterval(i); r(); } }, 60); }); if (!G || c.morto) return; levar(); c.eu = String(m.eu).slice(0, 12); for (const o of [...G.pares.values()]) if (o !== c && o.eu === c.eu) { o.ok = false; caiu(o); } c.ok = true; const novo = !G.gente.has(c.eu), n = String(m.nome || "Alguém").slice(0, 24); G.gente.set(c.eu, { nome: n, cor: CORES_P[(G.ncor = (G.ncor || 0) + 1) % CORES_P.length] });
    if (m.ep === G.ep) diz(c, { t: "mud", prova: p, l: [...G.v].filter(([, v]) => v > m.seq).map(([k, v]) => [k, doComp(k), v]), cab: cabecalhoXml(), ...estado() }); else diz(c, { t: "tudo", prova: p, xml: P.exportar(), v: [...G.v], gould: reg.gould || null, ...estado() });
    todos({ t: "gente", ...estado() }, c); if (novo) avisar(n + " entrou."); mostra();
  }
  async function daSala(c, m) {
    if (m.prova !== await prova("dono", digital(c.pc.remoteDescription.sdp), digital(c.pc.localDescription.sdp))) { sair(); return avisar("Quem respondeu não provou ser o dono desta sala. Confira o código.", 6000); } if (!G || G.host !== c) return; if (m.t === "cheia") { sair(); return avisar("A sala está cheia.", 4000); }
    c.ok = true; const antes = G.entrou && (G.sujo.size || G.tudo) || G.pendente; G.pendente = false; G.gente = new Map(m.gente);
    if (m.t === "tudo") { if (antes && P && reg?.id === G.reg) { const x = P.exportar(); if (x !== m.xml) salvarCopia(x); } const id = "sala-" + G.cod.slice(0, 5), r = await Arquivos.pegar(id).catch(() => null); if (!G || G.host !== c) return; const nr = { ...(r || {}), id, gould: m.gould }; delete nr.apagada; G.reg = id; porTudo(m.xml, reg?.id === id ? reg : nr); G.v = new Map(m.v); }
    else { const perdi = m.l.filter(([k, x]) => G.sujo.has(k) && doComp(k) !== x); aplicar(m.l, m.cab); if (perdi.length) avisar(aviso(perdi.map(o => o[0])), 5000); }
    G.ep = m.ep; G.seq = m.seq; if (!G.entrou) { G.entrou = true; if (dlg.open) dlg.close(); avisar("Você entrou na sala. O que cada um escreve aparece para todos.", 4500); } else avisar("Ligação de volta."); lembrar(); mostra(); presenca(true); mexeu();
  }
  const aviso = ks => { const n = [...new Set(ks.map(k => +k.split(",")[1] + 1))]; return `Outra pessoa mexeu no compasso ${n.join(", ")} ao mesmo tempo. Ficou a versão dela.`; };
  function doConvidado(c, m) {
    const p = G.gente.get(c.eu); if (m.t === "p") { Object.assign(p, { p: m.p | 0, s: m.s | 0, m: m.m | 0 }); todos({ t: "p", id: c.eu, ...p }, c); return pintarGente(); }
    if (m.t === "c") { levar(); const ok = [], nao = [], vai = []; for (const [k, xml, v] of m.l) { if (!/^\d+,\d+$/.test(k) || !P.comp[+k.split(",")[0]]?.[+k.split(",")[1]]) continue; if ((G.v.get(k) || 0) !== v && doComp(k) !== xml) { nao.push([k, doComp(k), G.v.get(k) || 0]); continue; } try { lerXml(xml); } catch { nao.push([k, doComp(k), G.v.get(k) || 0]); continue; } const o = [k, xml, ++G.seq]; vai.push(o); ok.push([k, G.seq]); } aplicar(vai, m.cab); diz(c, { t: "ok", ok, nao, seq: G.seq }); if (vai.length || m.cab) todos({ t: "c", l: vai, cab: m.cab, seq: G.seq }, c); return; }
    if (m.t === "x") { levar(); if (m.ep !== G.ep || m.seq !== G.seq) return diz(c, { t: "naox", xml: P.exportar(), v: [...G.v], ep: G.ep, seq: G.seq }); try { new Partitura(m.xml); } catch { return diz(c, { t: "naox", xml: P.exportar(), v: [...G.v], ep: G.ep, seq: G.seq }); } porTudo(m.xml); G.ep = sorteio(8); G.seq++; G.v.clear(); diz(c, { t: "okx", ep: G.ep, seq: G.seq }); todos({ t: "x", xml: m.xml, ep: G.ep, seq: G.seq, quem: p.nome }, c); avisar(p.nome + " mudou a estrutura da partitura."); }
  }
  function doDono(m) {
    if (m.t === "c") { // o que ainda ia sair daqui sai primeiro, sobre a versao em que foi escrito: quem abriu a sala junta os dois e devolve
      if (m.l.some(([k]) => G.sujo.has(k))) levar(); const meu = k => G.voo?.l.includes(k) || G.sujo.has(k); for (const o of m.l) if (!G.voo?.l.includes(o[0]) && meu(o[0])) G.adiado.set(o[0], o); aplicar(m.l.filter(([k]) => !meu(k)), m.cab); G.seq = Math.max(G.seq, m.seq); }
    else if (m.t === "ok") { const depois = new Set(G.sujo); for (const [k, v] of m.ok) G.v.set(k, v); G.voo = null; if (m.nao.length) { aplicar(m.nao); avisar(aviso(m.nao.map(o => o[0])), 4500); } for (const k of depois) if (!m.nao.some(o => o[0] === k)) G.sujo.add(k); G.seq = m.seq; mexeu(); }
    else if (m.t === "okx") { G.voo = null; G.ep = m.ep; G.seq = m.seq; G.v.clear(); mexeu(); }
    else if (m.t === "naox" || m.t === "x") { const meu = m.t === "naox" || G.tudo || G.sujo.size || G.voo; porTudo(m.xml); G.voo = null; G.v = new Map(m.v || []); G.ep = m.ep; G.seq = m.seq; avisar(meu ? "Outra pessoa mudou a partitura ao mesmo tempo. Refaça a sua última mudança." : (m.quem || "Alguém") + " mudou a estrutura da partitura.", 4500); }
    else if (m.t === "gente") { G.gente = new Map(m.gente); mostra(); } else if (m.t === "p") { G.gente.set(m.id, m); pintarGente(); } else if (m.t === "saiu") { const p = G.gente.get(m.id); G.gente.delete(m.id); if (p) avisar(p.nome + " saiu."); mostra(); } else if (m.t === "acabou") { sair(); avisar("O dono fechou a sala. A partitura ficou guardada neste aparelho.", 6000); }
  }

  /* ---- quem esta onde ---- */
  let ultP = ""; function presenca(forca) { if (!G || !P || reg.id !== G.reg) return; const a = sel.length && P.achar(sel.at(-1)), o = selB ? { ...pautasSel()[0], m: selB.m0 } : a || cursor; if (!o) return; const e = { t: "p", p: o.p, s: o.s || 1, m: o.m }, t = JSON.stringify(e); if (t === ultP && !forca) return; ultP = t; if (G.dono) { const eu = G.gente.get(G.eu); Object.assign(eu, { p: e.p, s: e.s, m: e.m }); todos({ ...e, id: G.eu, nome: eu.nome, cor: eu.cor }); } else if (G.host?.ok) diz(G.host, e); }
  function pintarGente() {
    folha.querySelectorAll(".outro").forEach(x => x.remove()); if (!G || !P || reg.id !== G.reg) return; const cheio = new Map();
    for (const [id, p] of G.gente) { if (id === G.eu || p.m === undefined) continue; const l = linhas.find(l => l.feita && p.m >= l.a && p.m < l.b), q = l && geo(l).pautas.find(q => q.p === p.p && q.s === p.s && q.m === p.m); if (!q) continue; const k = p.p + "," + p.s + "," + p.m, n = cheio.get(k) || 0; cheio.set(k, n + 1); const d = document.createElement("div"), b = document.createElement("b"); d.className = "outro"; d.style.cssText = `left:${l.div.offsetLeft + q.x0}px;top:${l.div.offsetTop + q.topo - 3}px;width:${q.x1 - q.x0}px;height:${4 * q.S + 6}px`; d.style.borderColor = b.style.background = p.cor; b.textContent = p.nome; b.style.left = n * 64 + "px"; d.append(b); folha.append(d); }
  }
  setInterval(() => { if (!G) return; presenca(); pintarGente(); const t = Date.now(); if ((G.tique = (G.tique || 0) + 1) % 6 === 0) { if (G.dono) todos({ t: "ping" }); else if (G.host?.ok) diz(G.host, { t: "ping" }); } for (const c of G.dono ? [...G.pares.values()] : G.host ? [G.host] : []) if (c.ok ? t - c.visto > 22000 : G.dono && t - c.nasceu > 30000) caiu(c); }, 800);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && G && !G.dono) { if (G.host?.ok && Date.now() - G.host.visto > 9000) caiu(G.host); religar(true); } });

  /* ---- sala ---- */
  const lembrar = () => localStorage.setItem(GUARDA, JSON.stringify({ cod: G.cod, dono: G.dono, reg: G.reg, eu: G.eu, quando: Date.now(), sujo: !G.dono && !G.host?.ok && !!(G.sujo.size || G.tudo) }));
  const nova = (cod, dono, eu) => ({ cod, dono, eu: eu || sorteio(8), ep: null, seq: 0, v: new Map(), x: new Map(), sujo: new Set(), adiado: new Map(), tudo: false, voo: null, pares: new Map(), gente: new Map(), host: null, reg: null, mudo: false });
  function criar(cod, eu) {
    sair(true); G = nova(cod || sorteio(15), true, eu); const g = G; g.ep = sorteio(8); g.reg = reg.id; g.cab = cabecalhoXml(); g.gente.set(g.eu, { nome: nome(), cor: CORES_P[0] }); vigiar(); let tent = 0;
    const liga = () => g.sinal = sinal(idSala(g.cod), { pronto: () => { g.aberta = true; lembrar(); mostra(); if (dlg.open && $("#salaAqui")) janelaGrupo(); }, ocupado: () => { g.sinal.fecha(); if (cod && ++tent < 25) return void setTimeout(() => G === g && liga(), 4000); if (!cod) { g.cod = sorteio(15); liga(); } else { sair(); avisar("Não consegui reabrir a sala.", 4000); } }, chega: (quem, tipo, x) => { if (G !== g) return; let c = g.pares.get(quem); if (tipo === "OFFER") { if (g.pares.size > MAX + 3) return; if (c) { c.morto = true; c.pc.close(); } c = par(quem, false); c.id = x.id; c.nasceu = Date.now(); g.pares.set(quem, c); } if (c) trata(c, tipo, x); } }); liga(); mostra();
  }
  function entrar(cod, eu, pendente) {
    cod = so(cod); if (cod.length !== 15) return avisar("O código tem 15 letras e números.", 4000); sair(true); G = nova(cod, false, eu); const g = G; g.pendente = pendente; let avisado = false;
    g.sinal = sinal("partitura-c" + sorteio(12), { pronto: () => G === g && religar(true), ausente: () => { if (G !== g || g.host?.ok) return; if (!avisado) { avisado = true; avisar("A sala não respondeu. Quem criou precisa estar com o app aberto. Continuo tentando.", 6000); } }, chega: (quem, tipo, x) => { if (G === g && g.host && quem === g.host.quem) trata(g.host, tipo, x); } }); mostra();
  }
  function sair(quieto) { if (!G) return; const g = G; if (g.dono) todos({ t: "acabou" }); G = null; clearTimeout(g.rel); g.sinal?.fecha(); setTimeout(() => { for (const c of [...g.pares.values(), g.host].filter(Boolean)) { c.morto = true; c.pc.close(); } }, 400); localStorage.removeItem(GUARDA); fila.length = 0; mostra(); pintarGente(); if (!quieto && dlg.open && $("#salaAqui")) dlg.close(); }
  function mostra() { const b = $("#btGrupo"); if (!b) return; const n = G ? G.gente.size : 0; b.textContent = !G ? "Juntos" : G.dono ? (G.aberta ? `Juntos · ${n}` : "Abrindo…") : G.host?.ok ? `Juntos · ${n}` : "Ligando…"; b.classList.toggle("sel", !!G); if (G && dlg.open && $("#salaGente")) $("#salaGente").innerHTML = listaGente(); }
  const listaGente = () => [...G.gente].map(([id, p]) => `<div><i class="bola" style="background:${CORES_P.includes(p.cor) ? p.cor : "#666"}"></i> ${esc(String(p.nome))}${id === G.eu ? " (você)" : ""}</div>`).join("") || "<p>Procurando a sala…</p>";
  const link = () => location.origin + location.pathname + "#sala=" + bonito(G.cod);
  function janelaGrupo(cod = "") {
    const guardaNome = () => { cfg.nome = $("#salaNome").value.trim().slice(0, 24); salvarCfg(); };
    if (G) return janela(`<h2 id="salaAqui">Escrevendo juntos</h2><p>Código da sala:</p><p class="codigo">${bonito(G.cod)}</p><div class="op"><button class="forte" data-x="manda">Enviar convite</button><button data-x="copia">Copiar link</button></div><h3>Na sala</h3><div class="lista" id="salaGente">${listaGente()}</div><p><small>${G.dono ? "Deixe o app aberto: a sala funciona enquanto este aparelho estiver com ela na tela." : "Sua cópia fica guardada neste aparelho também."} Quem recebe o convite pode ver e mudar tudo.</small></p><div class="fim"><button data-x="sai">${G.dono ? "Fechar a sala" : "Sair da sala"}</button><button data-x="fechar">Voltar à partitura</button></div>`,
      { sai: () => { sair(); if (dlg.open) dlg.close(); }, copia: () => navigator.clipboard.writeText(link()).then(() => avisar("Link copiado."), () => avisar(link(), 8000)), manda: () => navigator.share ? navigator.share({ title: "Partitura", text: "Escreva comigo nesta partitura. Código: " + bonito(G.cod), url: link() }).catch(() => {}) : navigator.clipboard.writeText(link()).then(() => avisar("Link copiado. Mande para quem vai escrever com você.")) });
    janela(`<h2>Escrever juntos</h2><p>Várias pessoas na mesma partitura, ao mesmo tempo. A música vai direto de um aparelho ao outro, cifrada.</p><label>Seu nome, como os outros vão ver<input id="salaNome" maxlength="24" autocomplete="off" value="${esc(cfg.nome || "")}"></label><div class="op"><button ${cod ? "" : 'class="forte"'} data-x="cria" ${P ? "" : "disabled"}>Criar sala com esta partitura</button></div><label>Ou entre com o código que recebeu<input id="salaCod" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="abcde-fghij-kmnpq" value="${esc(cod)}"></label><div class="op"><button ${cod ? 'class="forte"' : ""} data-x="entra">Entrar na sala</button></div><p><small>Todos precisam estar com internet e o app aberto. Dois serviços públicos ajudam os aparelhos a se achar; eles veem o endereço de internet, não a música. Algumas redes de celular bloqueiam a ligação direta.</small></p><div class="fim"><button data-x="fechar">Fechar</button></div>`,
      { cria: () => { guardaNome(); if (blocos.length) return avisar("Há um compasso laranja para corrigir antes."); criar(); janelaGrupo(); }, entra: async () => { guardaNome(); const c = so($("#salaCod").value); if (c.length !== 15) return avisar("O código tem 15 letras e números.", 4000); if (P) await guardarJa(); entrar(c); janelaGrupo(); } });
  }
  function doLink() { const m = /sala=([\w-]+)/.exec(location.hash); if (!m) return false; history.replaceState(null, "", location.pathname + location.search); janelaGrupo(bonito(so(m[1]))); return true; }
  window.addEventListener("hashchange", doLink);
  function inicio() { let r; try { r = JSON.parse(localStorage.getItem(GUARDA)); } catch { /* nada guardado */ } if (doLink()) return; if (!r || Date.now() - r.quando > 6 * 3600e3 || !P || r.reg !== reg.id) return; if (r.dono) criar(r.cod, r.eu); else { entrar(r.cod, r.eu, r.sujo); G.reg = r.reg; } }
  function abriu() { if (!G || !P) return; if (!G.mudo && G.reg && reg.id !== G.reg) { sair(); return avisar("Você abriu outra partitura e saiu da sala.", 4000); } vigiar(); }
  return { janela: () => janelaGrupo(), mexeu, abriu, inicio, criar, entrar, sair, get g() { return G; } };
})();
