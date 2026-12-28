/* Motor de QML: abre no navegador as janelas dos plugins do MuseScore, sem converter nada a mao.
   Tres partes: leitor da linguagem, propriedades que se atualizam sozinhas e o calculo de posicao (ancoras, linhas, colunas). */
"use strict";
const Qml = (() => {
  // ================= leitor =================
  function analisar(src) {
    let i = 0; const N = src.length, erro = m => { throw new Error(`QML, linha ${src.slice(0, i).split("\n").length}: ${m}`); };
    const pula = () => { for (;;) { while (i < N && /[\s;]/.test(src[i])) i++; if (src.startsWith("//", i)) { while (i < N && src[i] !== "\n") i++; } else if (src.startsWith("/*", i)) i = src.indexOf("*/", i) + 2; else return; } };
    const nome = () => { const m = /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*/.exec(src.slice(i, i + 200)); if (!m) erro("esperava um nome em " + JSON.stringify(src.slice(i, i + 25))); i += m[0].length; return m[0]; };
    const cadeia = () => { const q = src[i++]; while (i < N && src[i] !== q) { if (src[i] === "\\") i++; else if (q === "`" && src.startsWith("${", i)) { i++; bloco(); continue; } i++; } i++; };
    const regexp = () => { i++; let c = false; while (i < N && (src[i] !== "/" || c)) { if (src[i] === "\\") i++; else if (src[i] === "[") c = true; else if (src[i] === "]") c = false; i++; } i++; while (/[a-z]/.test(src[i])) i++; };
    /** Um pedaco de codigo: devolve o ultimo sinal lido, para saber se "/" e divisao. */
    const ehRegex = ant => !ant || /[(,=:[!&|?{};+\-*%<>~^\n]$/.test(ant) || /(^|\W)(return|typeof|case|in|of|do|else)$/.test(ant);
    function bloco() { let f = 0, ant = ""; do { const c = src[i]; if (i >= N) erro("bloco sem fim"); if (c === '"' || c === "'" || c === "`") { cadeia(); ant = "x"; continue; } if (src.startsWith("//", i)) { while (src[i] !== "\n") i++; continue; } if (src.startsWith("/*", i)) { i = src.indexOf("*/", i) + 2; continue; } if (c === "/" && ehRegex(ant)) { regexp(); ant = "x"; continue; } if ("{([".includes(c)) f++; if ("})]".includes(c)) f--; if (/\S/.test(c)) ant = /[\w$]/.test(c) && /[\w$]/.test(src[i - 1]) ? ant + c : c; i++; } while (f > 0); }
    /** Expressao: vai ate o fim da linha, a nao ser que a conta continue na linha de baixo. */
    function expr() {
      const a = i; let ant = "", seIf = /^if\s*\(/.test(src.slice(i, i + 6)), meioIf = false;
      while (i < N) {
        const c = src[i]; if (c === "}" || c === ";") break; if (c === '"' || c === "'" || c === "`") { cadeia(); ant = "x"; meioIf = false; continue; } if (src.startsWith("//", i)) { while (i < N && src[i] !== "\n") i++; continue; } if (src.startsWith("/*", i)) { i = src.indexOf("*/", i) + 2; continue; }
        if (c === "/" && ehRegex(ant)) { regexp(); ant = "x"; continue; }
        if ("{([".includes(c)) { bloco(); if (c === "{" ) { const k = i; pulaLinha(); if (/^(else|catch|finally)\b/.test(src.slice(i, i + 8))) { ant = ""; continue; } i = k; } ant = c === "(" ? ")" : "x"; meioIf = c === "(" && seIf; seIf = false; continue; }
        if (c === "\n") { const k = i; pulaLinha(); const r = src.slice(i, i + 12); if (meioIf || /[-+*%&|^=<>?:,!~.]$/.test(ant) || /^([-+*%&|^=<>?.,]|:(?!\/)|else\b|instanceof\b|in\b)/.test(r)) { ant = ant || "\n"; continue; } i = k; break; }
        if (/\S/.test(c)) { ant = /[\w$]/.test(c) && /[\w$]/.test(src[i - 1]) ? ant + c : c; meioIf = false; } i++;
      }
      let s = src.slice(a, i).trim(); const el = i; if (src[i] === ";") { const k = i; i++; pulaLinha(); if (/^else\b/.test(src.slice(i, i + 6))) { const r = expr(); return s + "; " + r; } i = k; } else i = el; return s;
    }
    const pulaLinha = () => { for (;;) { while (i < N && /\s/.test(src[i])) i++; if (src.startsWith("//", i)) { while (i < N && src[i] !== "\n") i++; } else if (src.startsWith("/*", i)) i = src.indexOf("*/", i) + 2; else return; } };
    const linha = () => src.slice(0, i).split("\n").length;
    /** Valor depois dos dois pontos: outro objeto, um bloco de comandos, ou uma conta. */
    function valor() {
      pula(); const m = /^([A-Z]\w*(\.[A-Z]\w*)*)\s*\{/.exec(src.slice(i, i + 120)); if (m) return { obj: objeto() };
      if (src[i] === "[") { const k = i; i++; pula(); if (/^[A-Z]\w*\s*\{/.test(src.slice(i, i + 80))) { const l = []; while (src[i] !== "]") { l.push(objeto()); pula(); if (src[i] === ",") i++; pula(); } i++; return { lista: l }; } i = k; }
      const l = linha(); if (src[i] === "{") { const a = i; bloco(); return { bloco: src.slice(a, i), l }; } return { expr: expr(), l };
    }
    function objeto() {
      const o = { tipo: nome(), props: [], decl: [], sinais: [], funcs: [], filhos: [], comps: {}, sobre: [], l: linha() }; pula(); if (src[i] !== "{") erro("esperava { depois de " + o.tipo); i++; membros(o, ""); return o;
    }
    function membros(o, pre) {
      for (;;) {
        pula(); if (i >= N) erro("faltou fechar " + o.tipo); if (src[i] === "}") { i++; return; } const m = /^(readonly |default |required )*property\s+([\w<>.]+)\s+(\w+)/.exec(src.slice(i, i + 200));
        if (m) { i += m[0].length; const d = { tipo: m[2], n: m[3] }; pulaEspaco(); if (src[i] === ":") { i++; Object.assign(d, valor()); } o.decl.push(d); continue; }
        const s = /^signal\s+(\w+)\s*(\(([^)]*)\))?/.exec(src.slice(i, i + 200)); if (s) { i += s[0].length; o.sinais.push({ n: s[1], args: (s[3] || "").split(",").map(x => x.trim().split(/\s+/).pop()).filter(Boolean) }); continue; }
        const f = /^function\s+(\w+)\s*\(([^)]*)\)\s*(:\s*\w+\s*)?/.exec(src.slice(i, i + 400)); if (f) { i += f[0].length; const a = i, l = linha(); bloco(); o.funcs.push({ n: f[1], args: f[2], src: src.slice(a, i), l }); continue; }
        const c = /^component\s+(\w+)\s*:\s*/.exec(src.slice(i, i + 200)); if (c) { i += c[0].length; o.comps[c[1]] = objeto(); continue; }
        const k = i, n = nome(); const b = /^\s+on\s+([\w.]+)\s*\{/.exec(src.slice(i, i + 100)); if (b) { i = k; const tipo = nome(); i += /^\s+on\s+[\w.]+\s*/.exec(src.slice(i, i + 100))[0].length + 1; const x = { tipo, props: [], decl: [], sinais: [], funcs: [], filhos: [], comps: {}, sobre: [] }; membros(x, ""); o.sobre.push({ alvo: b[1], obj: x }); continue; }
        pulaEspaco(); if (src[i] === "{") { if (/^[a-z]/.test(n)) { i++; membros(o, pre + n + "."); } else { i = k; o.filhos.push(objeto()); } continue; }
        if (src[i] !== ":") erro("esperava : depois de " + n); i++; if (n === "id" && !pre) { pula(); o.id = nome(); continue; } o.props.push({ n: pre + n, ...valor() });
      }
    }
    const pulaEspaco = () => { while (/[ \t]/.test(src[i])) i++; if (/[\r\n]/.test(src[i])) { const k = i; pulaLinha(); if (src[i] !== "{" && src[i] !== ":") i = k; } };
    for (;;) { pula(); const m = /^(import|pragma)[^\n]*/.exec(src.slice(i, i + 300)); if (!m) break; i += m[0].length; } return objeto();
  }

  // ================= propriedades que se atualizam =================
  const fins = new Set(), aoFim = () => { for (const f of fins) f(); }; let atual = null, fundo = 0, marcadas = false, provisorios = null; const fila = new Set();
  class Cel {
    constructor(f, v) { this.f = f; this.v = v; this.sujo = !!f; this.subs = new Set(); this.deps = new Set(); }
    get() { if (atual && atual !== this) { atual.deps.add(this); this.subs.add(atual); } if (this.sujo) this.calc(); return this.v; }
    solta() { for (const d of this.deps) d.subs.delete(this); this.deps.clear(); }
    calc() {
      if (this.girando) return this.v; this.solta(); const ant = atual, dono = !provisorios; if (dono) provisorios = new Map(); atual = this; this.girando = true; let n = this.v;
      try { n = this.f(); } catch (e) { if (!this.calada) { this.calada = true; aviso(e, this.onde); } if (this.erro !== undefined) n = this.erro; } finally { this.girando = false; atual = ant; this.sujo = false; }
      this.v = n; if (dono) { const p = provisorios; provisorios = null; for (const [c, v] of p) if (c.v !== v) c.espalha(); }
    }
    set(v) {
      if (this.f) { this.f = null; this.solta(); this.sujo = false; if (v === this.v && !this.nova) { return; } } else if (Object.is(v, this.v)) return;
      if (provisorios) { if (!provisorios.has(this)) provisorios.set(this, this.v); this.v = v; return; } // escrita no meio de uma conta: so vale se ficar
      this.v = v; this.espalha();
    }
    liga(f) { this.f = f; this.sujo = true; this.calada = false; this.espalha(); }
    espalha() { for (const s of this.subs) if (!s.sujo) { s.sujo = true; if (s.efeito) fila.add(s); s.espalha(); } if (fila.size) marcar2(); }
  }
  const efeito = (f, dono) => { const c = new Cel(f); c.efeito = true; c.id = ++efeito.n; dono?.efeitos.push(c); fila.add(c); marcar2(); return c; }; efeito.n = 0;
  const marcar2 = () => { if (fundo || marcadas) return; marcadas = true; queueMicrotask(() => { marcadas = false; escoar(); }); };
  function escoar() { let n = 0; while (fila.size) { if (++n > 60) { fila.clear(); console.warn("QML: as propriedades nao param de mudar"); break; } const l = [...fila].sort((a, b) => a.id - b.id); fila.clear(); for (const c of l) if (c.sujo && !c.morto) c.calc(); } }
  /** Toda entrada (toque, relogio, abertura) passa por aqui: no fim, a tela alcanca as propriedades. */
  function entrar(f) { fundo++; try { return f(); } catch (e) { aviso(e); } finally { if (!--fundo) { escoar(); aoFim(); } } }
  const semLer = f => { const a = atual; atual = null; try { return f(); } finally { atual = a; } };
  const avisos = []; function aviso(e, onde) { const t = (e?.message || e) + (onde ? " (" + onde + ")" : ""); if (avisos.length < 200) avisos.push(t); console.warn("plugin:", t, e?.stack?.split("\n")[1] || ""); }

  // ================= objetos =================
  const GEO = new Set(["x", "y", "width", "height", "implicitWidth", "implicitHeight", "visible", "enabled"]);
  const ITEM = "x y z width height implicitWidth implicitHeight visible opacity enabled rotation scale clip parent children focus state activeFocus".split(" ");
  const FONTE = "font", TEXTO = "text color wrapMode elide textFormat horizontalAlignment verticalAlignment lineHeight lineHeightMode paintedWidth paintedHeight contentWidth contentHeight lineCount maximumLineCount linkColor hoveredLink readOnly selectByMouse selectedText " + FONTE;
  const NOMES = { // o que cada tipo tem, alem do que todo item tem
    Text: TEXTO, Label: TEXTO + " background padding", TextEdit: TEXTO + " selectionColor", TextInput: TEXTO + " selectionColor maximumLength", TextArea: TEXTO + " background padding placeholderText", Rectangle: "color radius border gradient", Canvas: "available", Image: "source fillMode smooth mipmap sourceSize status asynchronous", MouseArea: "pressed containsMouse hoverEnabled cursorShape mouseX mouseY acceptedButtons preventStealing propagateComposedEvents",
    Row: "spacing padding leftPadding rightPadding topPadding bottomPadding layoutDirection", Repeater: "model delegate count", RowLayout: "spacing layoutDirection", GridLayout: "columns rows columnSpacing rowSpacing flow", StackLayout: "currentIndex count", Flickable: "contentX contentY contentWidth contentHeight contentItem boundsBehavior interactive flickableDirection moving atYEnd atYBeginning", ListView: "model delegate spacing currentIndex count header footer orientation cacheBuffer highlightMoveDuration topMargin bottomMargin",
    Button: "text down pressed hovered checked checkable flat highlighted contentItem background padding topPadding bottomPadding leftPadding rightPadding font icon display", CheckBox: "text checked down pressed font contentItem indicator background spacing", ComboBox: "model currentIndex currentText displayText count popup textRole editable font", TabBar: "currentIndex count contentItem background spacing", Popup: "modal padding background contentItem closePolicy enter exit opened margins dim topPadding bottomPadding leftPadding rightPadding", ScrollView: "contentWidth contentHeight contentItem",
    Timer: "interval repeat running triggeredOnStart", ListModel: "count dynamicRoles", FileIO: "source", NumberAnimation: "target property from to duration easing running loops", SequentialAnimation: "running loops", MuseScore: "version menuPath description pluginType dockArea requiresScore title categoryCode thumbnailName", SystemPalette: "window windowText base text mid button buttonText highlight highlightedText alternateBase light dark midlight shadow colorGroup" };
  Object.assign(NOMES, { Column: NOMES.Row, Flow: NOMES.Row, Grid: NOMES.Row + " columns rows columnSpacing rowSpacing", ColumnLayout: NOMES.RowLayout, TabButton: NOMES.Button, ToolButton: NOMES.Button, RadioButton: NOMES.CheckBox, Switch: NOMES.CheckBox, Dialog: NOMES.Popup, OpacityAnimator: NOMES.NumberAnimation, ColorAnimation: NOMES.NumberAnimation, ParallelAnimation: NOMES.SequentialAnimation, PropertyAnimation: NOMES.NumberAnimation, RotationAnimation: NOMES.NumberAnimation });
  NOMES.ListView += " " + NOMES.Flickable; const TEM = {}; for (const k in NOMES) TEM[k] = new Set(NOMES[k].split(" "));
  const SEMTELA = new Set(["Timer", "ListModel", "ListElement", "FileIO", "NumberAnimation", "SequentialAnimation", "ParallelAnimation", "PropertyAnimation", "RotationAnimation", "ColorAnimation", "OpacityAnimator", "PauseAnimation", "ScriptAction", "SystemPalette", "Component", "Repeater", "Transition", "Behavior", "Connections", "QtObject", "ScrollBar", "FontLoader", "Shortcut", "Gradient", "GradientStop", "Audio", "SoundEffect"]);
  const PADRAO = { opacity: 1, scale: 1, rotation: 0, z: 0, spacing: 0, radius: 0, clip: false, focus: false, "border.width": 0, "border.color": "#000000", text: "", "font.pixelSize": 13, "font.bold": false, "font.italic": false, "font.letterSpacing": 0, "font.family": "Nunito", wrapMode: 0, elide: 0, textFormat: 2, horizontalAlignment: 1, verticalAlignment: 32, pressed: false, down: false, containsMouse: false, hovered: false, checked: false, currentIndex: 0, count: 0, contentX: 0, contentY: 0, interval: 1000, repeat: false, running: false, duration: 250, modal: false, padding: 0, opened: false, columns: 4, columnSpacing: 5, rowSpacing: 5, source: "", lineHeight: 1, readOnly: false, loops: 1, activeFocus: false, state: "" };
  const LAYOUTS = new Set(["RowLayout", "ColumnLayout", "GridLayout", "StackLayout"]), POS = new Set(["Row", "Column", "Flow", "Grid"]), TX = new Set(["Text", "Label", "TextEdit", "TextArea", "TextInput"]);
  const cru = p => p && (typeof p === "object" || typeof p === "function") ? p.$cru || null : null;

  class Obj {
    constructor(tipo, base, ctx, pai) { this.tipo = tipo; this.base = base; this.ctx = ctx; this.pai = pai; this.cs = new Map(); this.fn = Object.create(null); this.manip = new Map(); this.kids = []; this.efeitos = []; this.dono = null; this.gerido = ""; this.anim = {}; this.linhasC = {}; this.px = new Proxy(function () { }, ARM(this)); }
    tem(n) { return this.cs.has(n) || n in this.fn || (this.base !== "Repeater" && !SEMTELA.has(this.base) && ITEM.includes(n)) || TEM[this.base]?.has(n) || false; }
    cel(n) {
      let c = this.cs.get(n); if (c) return c;
      if (GEO.has(n)) { c = new Cel(() => GEOM[n](this), n === "visible" || n === "enabled" ? true : 0); c.onde = this.tipo + "." + n; }
      else if (CALC[n] && CALC[n][0](this)) c = new Cel(() => CALC[n][1](this)); else { const p = PADRAO_T[this.base]?.[n]; c = new Cel(null, p !== undefined ? p : PADRAO[n]); }
      this.cs.set(n, c); return c;
    }
    val(n) { return this.cel(n).get(); }
    /** Valor pedido no arquivo, para as medidas que o motor tambem calcula. */
    ped(n) { const c = this.cs.get("!" + n); return c ? c.get() : undefined; }
    por(n, v) { if (this.tiposP?.[n]) v = COERCE(this.tiposP[n], v); if (GEO.has(n)) { let c = this.cs.get("!" + n); if (!c) { c = new Cel(null, undefined); this.cs.set("!" + n, c); this.cel(n).sujo = true; this.cel(n).espalha(); } c.set(v); return; } this.cel(n).set(v); this.sincroniza?.(n, v); }
    liga(n, f, onde) { const k = GEO.has(n) ? "!" + n : n; let c = this.cs.get(k); if (!c) { c = new Cel(null, PADRAO[n]); this.cs.set(k, c); } c.onde = onde; const t = this.tiposP?.[n]; c.liga(t ? () => COERCE(t, f()) : f); }
    chama(s, ...a) { const l = this.manip.get(s); if (l) for (const f of l) f(...a); }
    ouve(s, f) { if (!this.manip.has(s)) this.manip.set(s, []); this.manip.get(s).push(f); }
    morre() { this.morto = true; for (const c of this.efeitos) { c.morto = true; c.solta(); } for (const c of this.cs.values()) c.solta(); for (const k of this.kids) k.morre(); for (const k of [this.conteudo, this.fundoO]) k?.morre(); this.el?.remove(); clearTimeout(this.rel); clearInterval(this.rel); }
  }
  const COERCE = (t, v) => t === "string" ? v === undefined || v === null ? "" : String(v) : t === "int" ? (typeof v === "number" ? Math.trunc(v) || 0 : v === undefined ? 0 : Math.trunc(+v) || 0) : t === "real" || t === "double" ? +v || 0 : t === "bool" ? !!v : t === "color" ? cor(v) : v;
  const cor = v => { v = String(v ?? "transparent"); return /^#[0-9a-f]{8}$/i.test(v) ? "#" + v.slice(3) + v.slice(1, 3) : v; }; // no QML a transparencia vem na frente
  const LINHAS = new Set(["left", "right", "top", "bottom", "horizontalCenter", "verticalCenter", "baseline"]), GRUPOS = new Set(["font", "anchors", "border", "Layout", "easing", "Window"]);
  const ARM = o => ({
    get(_, n) {
      if (n === "$cru") return o; if (typeof n === "symbol") return n === Symbol.toPrimitive ? () => o.tipo + "(QML)" : undefined; if (n in o.fn) return o.fn[n]; if (o.cs.has(n)) return o.val(n);
      if (n === "parent") return (o.itemPai || o.pai)?.px ?? null; if (n === "children" || n === "data") return itens(o).map(k => k.px); if (LINHAS.has(n) && !SEMTELA.has(o.base)) return { linha: n, o }; if (GRUPOS.has(n)) return n === "Window" ? janelaAnexa(o) : grupo(o, n); if (METODOS[n]) { const m = METODOS[n]; if (!m.so || m.so(o)) return (...a) => m.f(o, ...a); } if (o.tem(n)) return o.val(n); return undefined;
    },
    set(_, n, v) { o.por(n, v); return true; }, has(_, n) { return typeof n === "string" && (o.tem(n) || n === "parent"); }, ownKeys: () => [...o.cs.keys()].filter(k => k[0] !== "!" && k[0] !== "#").concat("prototype"), getOwnPropertyDescriptor: (t, n) => n === "prototype" ? Object.getOwnPropertyDescriptor(t, n) : { configurable: true, enumerable: true, value: o.cs.has(n) ? o.val(n) : undefined }
  });
  const grupo = (o, g) => o.linhasC[g] ||= new Proxy({}, { get: (_, n) => typeof n === "string" ? o.val(g + "." + n) : undefined, set: (_, n, v) => { o.por(g + "." + n, v); return true; } });
  const janelaAnexa = o => { const h = o.ctx.motor.casa; return { get width() { return h.val("width"); }, get height() { return h.val("height"); }, window: o.ctx.motor.janela }; };

  // ================= posicao =================
  const itens = o => o.cel("#itens").get() || []; // filhos que aparecem na tela, com os do Repeater no lugar deles
  const visiveis2 = o => itens(o).filter(k => k.val("visible"));
  const an = (o, n) => o.cs.has("anchors." + n) ? o.val("anchors." + n) : undefined, marg = (o, l) => an(o, l + "Margin") ?? an(o, "margins") ?? 0;
  const itemPai = o => o.itemPai || o.pai;
  /** Posicao de uma linha de ancora no sistema do pai de o. */
  const linhaEm = (o, L) => { if (!L?.linha) return 0; const t = L.o, dentro = t === itemPai(o), x = dentro ? 0 : t.val("x"), y = dentro ? 0 : t.val("y"); return { left: () => x, right: () => x + t.val("width"), horizontalCenter: () => x + t.val("width") / 2, top: () => y, bottom: () => y + t.val("height"), verticalCenter: () => y + t.val("height") / 2, baseline: () => y }[L.linha](); };
  const tamanho = (o, W) => { // W: "width" ou "height"
    const p = itemPai(o), lx = W === "width"; if (o.gerido === "layout") return p.val(lx ? "#lx" : "#ly")?.get(o)?.t ?? 0; if (o.gerido === "dentro") return Math.max(0, p.val(W) - pad(p, lx ? "left" : "top") - pad(p, lx ? "right" : "bottom")); if (o.gerido === "fundo") return p.val(W);
    const f = cru(an(o, "fill")); if (f) return Math.max(0, f.val(W) - marg(o, lx ? "left" : "top") - marg(o, lx ? "right" : "bottom")); const a = an(o, lx ? "left" : "top"), b = an(o, lx ? "right" : "bottom"); if (a && b) return Math.max(0, linhaEm(o, b) - marg(o, lx ? "right" : "bottom") - linhaEm(o, a) - marg(o, lx ? "left" : "top"));
    const v = o.ped(W); return v !== undefined && v === v ? +v || 0 : o.val(lx ? "implicitWidth" : "implicitHeight");
  };
  const lugar = (o, X) => {
    const p = itemPai(o), lx = X === "x", W = lx ? "width" : "height"; if (o.gerido === "layout") return p.val(lx ? "#lx" : "#ly")?.get(o)?.p ?? 0; if (o.gerido === "dentro") return pad(p, lx ? "left" : "top"); if (o.gerido === "fundo") return 0; if (o.gerido === "pos" && (POSX[p.base] || "xy").includes(X)) return p.val("#pos").get(o)?.[X] ?? 0;
    const f = cru(an(o, "fill")); if (f) return (f === p ? 0 : f.val(X)) + marg(o, lx ? "left" : "top"); const c = cru(an(o, "centerIn")); if (c) return (c === p ? 0 : c.val(X)) + (c.val(W) - o.val(W)) / 2 + (an(o, lx ? "horizontalCenterOffset" : "verticalCenterOffset") || 0);
    const a = an(o, lx ? "left" : "top"); if (a) return linhaEm(o, a) + marg(o, lx ? "left" : "top"); const b = an(o, lx ? "right" : "bottom"); if (b) return linhaEm(o, b) - marg(o, lx ? "right" : "bottom") - o.val(W); const m = an(o, lx ? "horizontalCenter" : "verticalCenter"); if (m) return linhaEm(o, m) - o.val(W) / 2 + (an(o, lx ? "horizontalCenterOffset" : "verticalCenterOffset") || 0);
    return +o.ped(X) || 0;
  };
  const POSX = { Row: "x", Column: "y", Flow: "xy", Grid: "xy", ListView: "y" };
  const pad = (o, l) => { const n = l + "Padding"; return +(o.cs.has(n) ? o.val(n) : o.cs.has("padding") ? o.val("padding") : PADC[o.base]?.[l === "left" || l === "right" ? 0 : 1] ?? 0) || 0; }, PADC = { Button: [12, 7], TabButton: [12, 9], ToolButton: [8, 6], Popup: [12, 12], Dialog: [12, 12], TextArea: [8, 8] };
  function posicoes(o) { // Row, Column, Flow, Grid, ListView
    const r = new Map(), s = +o.val("spacing") || 0, l = o.base === "ListView" ? itens(o) : visiveis2(o), a = pad(o, "left"), t = pad(o, "top"); let x = a, y = t, w = 0, h = 0, alto = 0;
    if (o.base === "Row") for (const k of l) { if (x > a) x += s; r.set(k, { x, y: 0 }); x += k.val("width"); w = x; h = Math.max(h, (k.gerido === "pos" && (an(k, "verticalCenter") || an(k, "centerIn") || an(k, "bottom")) ? 0 : +k.ped("y") || 0) + k.val("height")); }
    else if (o.base === "Column" || o.base === "ListView") for (const [i, k] of l.entries()) { if (i) y += s; r.set(k, { x: 0, y }); y += k.val("height"); h = y - t; w = Math.max(w, k.val("width") + (+k.ped("x") || 0)); }
    else if (o.base === "Grid") { const c = o.val("columns"), sx = o.cs.has("columnSpacing") ? o.val("columnSpacing") : s, sy = o.cs.has("rowSpacing") ? o.val("rowSpacing") : s, ws = []; l.forEach((k, i) => ws[i % c] = Math.max(ws[i % c] || 0, k.val("width"))); l.forEach((k, i) => { if (i && i % c === 0) { y += alto + sy; alto = 0; x = a; } r.set(k, { x, y }); x += ws[i % c] + sx; alto = Math.max(alto, k.val("height")); }); w = ws.reduce((p, q) => p + q, 0) + sx * Math.max(0, ws.length - 1); h = y - t + alto; }
    else { const max = o.val("width") - pad(o, "right"); for (const k of l) { const kw = k.val("width"); if (x > a && x + kw > max + .5) { x = a; y += alto + s; alto = 0; } r.set(k, { x, y }); w = Math.max(w, x + kw); x += kw + s; alto = Math.max(alto, k.val("height")); h = y - t + alto; } }
    r.w = o.base === "Row" ? Math.max(0, w - a) : w; r.h = h; return r;
  }
  // ---- RowLayout, ColumnLayout, GridLayout
  const lay = (o, n) => o.cs.has("Layout." + n) ? o.val("Layout." + n) : undefined, lm = (o, l) => +(lay(o, l + "Margin") ?? lay(o, "margins") ?? 0) || 0;
  const estica = (o, lx) => { const f = lay(o, lx ? "fillWidth" : "fillHeight"); return f !== undefined ? !!f : LAYOUTS.has(o.base) && maximo(o, lx) === Infinity; };
  const maximo = (o, lx) => !LAYOUTS.has(o.base) ? Infinity : o.base === "StackLayout" || visiveis2(o).some(k => estica(k, lx)) ? Infinity : o.val(lx ? "implicitWidth" : "implicitHeight");
  function pede(o, lx) {
    const W = lx ? "Width" : "Height", fill = estica(o, lx), pw = lay(o, "preferred" + W), im = pw !== undefined && pw >= 0 ? +pw : o.val("implicit" + W) > 0 ? o.val("implicit" + W) : +(o.ped(W.toLowerCase()) ?? 0) || 0, mn = lay(o, "minimum" + W), mx = lay(o, "maximum" + W), min = mn !== undefined ? +mn : fill ? 0 : im, max = mx !== undefined && mx >= 0 ? +mx : fill ? Infinity : im, pref = Math.max(min, Math.min(Math.max(max, min), im));
    return { k: o, min, pref, max: Math.max(min, max), fill, a: lm(o, lx ? "left" : "top"), b: lm(o, lx ? "right" : "bottom") };
  }
  /** Divide o espaco como o Qt: quem estica cresce na proporcao do tamanho pedido. */
  function dividir(l, tot) {
    let sobra = tot - l.reduce((s, x) => s + x.pref + x.a + x.b, 0); l.forEach(x => { x.t = x.pref; x.casa = 0; });
    if (sobra > .01) { let v = l.filter(x => x.fill); if (!v.length) { l.forEach(x => x.casa = sobra / l.length); return; } while (sobra > .01 && v.length) { const peso = v.reduce((s, x) => s + (x.pref || .001), 0); let cheio = null; const alvo = v.reduce((s, x) => s + x.t, 0) + sobra; for (const x of v) { const q = alvo * (x.pref || .001) / peso; if (q > x.max) { cheio = x; break; } } if (cheio) { sobra -= cheio.max - cheio.t; cheio.t = cheio.max; v = v.filter(x => x !== cheio); continue; } const menor = v.find(x => alvo * (x.pref || .001) / peso < x.min); if (menor) { v = v.filter(x => x !== menor); continue; } v.forEach(x => x.t = alvo * (x.pref || .001) / peso); sobra = 0; } }
    else if (sobra < -.01) { const v = l.filter(x => x.pref > x.min), d = v.reduce((s, x) => s + x.pref - x.min, 0); if (d > 0) v.forEach(x => x.t = x.pref - Math.min(1, -sobra / d) * (x.pref - x.min)); }
  }
  const alinha = (o, lx) => { const a = lay(o, "alignment") || 0; return lx ? a & 4 ? .5 : a & 2 ? 1 : 0 : a & 32 ? 0 : a & 64 ? 1 : .5; };
  function solucao(o, lx) {
    const r = new Map(), l = visiveis2(o).map(k => pede(k, lx)), tot = o.val(lx ? "width" : "height"); if (o.base === "StackLayout") { itens(o).forEach(k => r.set(k, { p: 0, t: tot })); return r; }
    const cruz = x => { const cabe = Math.max(0, tot - x.a - x.b), t = x.fill ? Math.max(x.min, Math.min(x.max, cabe)) : x.pref; r.set(x.k, { p: x.a + (cabe - t) * alinha(x.k, lx), t }); };
    if (o.base === "GridLayout") { const c = o.val("columns"), g = [], s = o.val(lx ? "columnSpacing" : "rowSpacing"); l.forEach((x, i) => { const j = lx ? i % c : Math.floor(i / c), q = g[j] ||= { min: 0, pref: 0, max: 0, a: 0, b: 0, fill: false, l: [] }; q.min = Math.max(q.min, x.min + x.a + x.b); q.pref = Math.max(q.pref, x.pref + x.a + x.b); q.max = Math.max(q.max, x.max); q.fill ||= x.fill; q.l.push(x); }); dividir(g, tot - s * (g.length - 1)); let p = 0; for (const q of g) { for (const x of q.l) { const cabe = q.t + q.casa - x.a - x.b, t = x.fill ? Math.min(x.max, cabe) : x.pref; r.set(x.k, { p: p + x.a + (cabe - t) * alinha(x.k, lx), t }); } p += q.t + q.casa + s; } return r; }
    if ((o.base === "RowLayout") !== lx) { l.forEach(cruz); return r; } const s = +o.val("spacing"); dividir(l, tot - s * Math.max(0, l.length - 1)); let p = 0; for (const x of l) { r.set(x.k, { p: p + x.a + x.casa * alinha(x.k, lx), t: x.t }); p += x.a + x.t + x.b + x.casa + s; } return r;
  }
  function pedido(o, lx) { // tamanho natural de um layout
    const l = visiveis2(o).map(k => pede(k, lx)), t = x => x.pref + x.a + x.b; if (!l.length) return 0; if (o.base === "StackLayout") return Math.max(...l.map(t));
    if (o.base === "GridLayout") { const c = o.val("columns"), g = []; l.forEach((x, i) => { const j = lx ? i % c : Math.floor(i / c); g[j] = Math.max(g[j] || 0, t(x)); }); return g.reduce((a, b) => a + b, 0) + o.val(lx ? "columnSpacing" : "rowSpacing") * (g.length - 1); }
    return (o.base === "RowLayout") === lx ? l.reduce((s, x) => s + t(x), 0) + o.val("spacing") * (l.length - 1) : Math.max(...l.map(t));
  }
  // ---- texto
  const FAMILIA = f => ["Nunito", "Varela Round", "Quicksand"].includes(f) ? `"${f}", ui-rounded, "SF Pro Rounded", "Segoe UI", system-ui, sans-serif` : /^courier/i.test(f) ? `"Courier New", Courier, monospace` : `"${f}", system-ui, sans-serif`;
  const medidor = document.createElement("div"); medidor.className = "qMede"; const medidas = new Map();
  const estiloTexto = o => { const F = n => o.val("font." + n), pt = o.cs.has("font.pointSize") ? F("pointSize") * 1.33 : 0; return `font:${F("italic") ? "italic " : ""}${F("bold") ? 700 : (F("weight") > 100 ? F("weight") : 400)} ${pt && !o.cs.has("font.pixelSize") ? pt : F("pixelSize")}px ${FAMILIA(F("family"))};letter-spacing:${F("letterSpacing")}px;${F("underline") ? "text-decoration:underline;" : ""}${o.val("lineHeight") !== 1 ? `line-height:${1.36 * o.val("lineHeight")};` : ""}`; };
  const rico = o => { const f = o.val("textFormat"), t = String(o.val("text") ?? ""); return f === 0 ? false : f === 2 || f === undefined ? /<(b|i|br|font|p|h\d|table|span|a|sup|sub|u|ul|div|img)\b[^>]*\/?>/i.test(t) : f !== 0; };
  /** HTML que os plugins escrevem: so formatacao, nada que rode codigo. */
  const limpar = t => { const d = new DOMParser().parseFromString("<body>" + t, "text/html"); for (const e of [...d.body.querySelectorAll("*")]) { if (/^(script|iframe|object|embed|link|meta|style|form|input|svg|math|base)$/i.test(e.localName)) { e.remove(); continue; } for (const a of [...e.attributes]) if (/^on/i.test(a.name) || (["src", "xlink:href"].includes(a.name) && !/^data:image\//i.test(a.value))) e.removeAttribute(a.name); } return d.body.innerHTML; };
  function mede(o, larg) {
    const t = String(o.val("text") ?? ""), h = rico(o), e = estiloTexto(o), k = e + "|" + (larg === null ? "" : Math.round(larg * 4)) + "|" + h + t; let m = medidas.get(k); if (m) return m;
    if (!medidor.isConnected) document.body.append(medidor); medidor.style.cssText = e + (larg === null ? "width:max-content;" : `width:${larg}px;`) + `white-space:${h ? (larg === null ? "nowrap" : "normal") : larg === null ? "pre" : "pre-wrap"}`; if (h) medidor.innerHTML = limpar(t); else medidor.textContent = t || "\u200b"; const r = medidor.getBoundingClientRect(); m = { w: t ? Math.ceil(r.width) : 0, h: Math.ceil(r.height) }; if (medidas.size > 4000) medidas.clear(); medidas.set(k, m); return m;
  }
  const quebra = o => (o.val("wrapMode") || (TX.has(o.base) && o.base === "TextArea")) && (o.gerido === "layout" || o.gerido === "dentro" || o.gerido === "fundo" || o.cs.has("!width") || an(o, "fill") || (an(o, "left") && an(o, "right")));
  const alturaTexto = o => mede(o, quebra(o) ? Math.max(1, o.val("width") - pad(o, "left") - pad(o, "right")) : null).h + pad(o, "top") + pad(o, "bottom");
  const naturais = { // largura e altura naturais por tipo
    Button: [o => (o.conteudo ? o.conteudo.val("implicitWidth") : mede(o, null).w) + pad(o, "left") + pad(o, "right"), o => Math.max(o.fundoO ? 0 : 32, (o.conteudo ? o.conteudo.val("implicitHeight") : mede(o, null).h) + pad(o, "top") + pad(o, "bottom"))], CheckBox: [o => mede(o, null).w + 34, () => 32], ComboBox: [() => 140, () => 34],
    TabBar: [o => itens(o).reduce((s, k) => s + k.val("implicitWidth"), 0), o => Math.max(0, ...itens(o).map(k => k.val("implicitHeight")))], Popup: [o => (o.conteudo?.val("implicitWidth") || 0) + pad(o, "left") + pad(o, "right"), o => (o.conteudo?.val("implicitHeight") || 0) + pad(o, "top") + pad(o, "bottom")], Image: [o => o.val("#natural")?.w || 0, o => o.val("#natural")?.h || 0]
  };
  naturais.TabButton = naturais.ToolButton = naturais.Button; naturais.RadioButton = naturais.Switch = naturais.CheckBox; naturais.Dialog = naturais.Popup;
  const natural = (o, lx) => { const p = o.ped(lx ? "implicitWidth" : "implicitHeight"); if (p !== undefined) return +p || 0; if (TX.has(o.base)) return lx ? mede(o, null).w + pad(o, "left") + pad(o, "right") : alturaTexto(o); if (LAYOUTS.has(o.base)) return pedido(o, lx); if (POS.has(o.base)) { const r = o.val("#pos"); return lx ? r.w + pad(o, "left") + pad(o, "right") : r.h + pad(o, "top") + pad(o, "bottom"); } return naturais[o.base]?.[lx ? 0 : 1](o) || 0; };
  const GEOM = { x: o => lugar(o, "x"), y: o => lugar(o, "y"), width: o => tamanho(o, "width"), height: o => tamanho(o, "height"), implicitWidth: o => natural(o, true), implicitHeight: o => natural(o, false),
    visible: o => { if (POPUP.has(o.base)) return o.val("opened"); const v = o.ped("visible"); if (v !== undefined && !v) return false; const p = itemPai(o); if (p?.base === "StackLayout" && itens(p).indexOf(o) !== p.val("currentIndex")) return false; return p ? p.val("visible") : true; }, enabled: o => { const v = o.ped("enabled"); return (v === undefined || !!v) && (!itemPai(o) || itemPai(o).val("enabled")); } };
  const POPUP = new Set(["Popup", "Dialog"]);
  const CALC = { "#itens": [() => true, o => { const r = []; for (const k of o.cel("#kids").get() || []) if (k.base === "Repeater") r.push(...(k.cel("#feitos").get() || [])); else if (!SEMTELA.has(k.base) && !POPUP.has(k.base)) r.push(k); return r; }], "#pos": [() => true, posicoes], "#lx": [() => true, o => solucao(o, true)], "#ly": [() => true, o => solucao(o, false)],
    paintedWidth: [o => TX.has(o.base), o => mede(o, quebra(o) ? o.val("width") : null).w], paintedHeight: [o => TX.has(o.base), alturaTexto], contentWidth: [o => TX.has(o.base), o => mede(o, null).w], contentHeight: [o => TX.has(o.base) || o.base === "ListView", o => TX.has(o.base) ? alturaTexto(o) : o.miolo.val("#pos").h], count: [o => o.base === "Repeater" || o.base === "ListView" || o.base === "ListModel" || o.base === "TabBar" || o.base === "StackLayout", o => o.base === "ListModel" ? (o.cel("#linhas").get() || []).length : o.base === "Repeater" ? (o.cel("#feitos").get() || []).length : itens(o.miolo || o).length],
    currentText: [o => o.base === "ComboBox", o => { const m = lista(o.val("model")); return String(m[o.val("currentIndex")] ?? ""); }], availableWidth: [() => true, o => o.val("width") - pad(o, "left") - pad(o, "right")], availableHeight: [() => true, o => o.val("height") - pad(o, "top") - pad(o, "bottom")] };
  const PADRAO_T = { RowLayout: { spacing: 5 }, ColumnLayout: { spacing: 5 }, Rectangle: { color: "#ffffff" }, Text: { color: "#000000" }, Label: { color: "var(--texto)" }, TextEdit: { color: "#000000" }, TextArea: { color: "var(--texto)" }, NumberAnimation: {}, GridLayout: { columns: 1e6 }, SystemPalette: { window: "#f4f5f8", windowText: "#1c2536", base: "#ffffff", text: "#1c2536", mid: "#a9b1bf", button: "#e3e7ef", buttonText: "#1c2536", highlight: "#2b579a", highlightedText: "#ffffff", alternateBase: "#eef1f6", light: "#ffffff", dark: "#7b8494", midlight: "#d6dbe5", shadow: "#444a55" } };
  const lista = m => { const o = cru(m); if (o?.base === "ListModel") return o.cel("#linhas").get(); if (typeof m === "number") return Array.from({ length: Math.max(0, Math.floor(m)) }, (_, i) => i); return Array.isArray(m) ? m : m && typeof m === "object" && typeof m.length === "number" ? Array.from(m) : m === undefined || m === null ? [] : [m]; };

  // ================= metodos =================
  const so = (...l) => o => l.includes(o.base), anim = so("NumberAnimation", "SequentialAnimation", "ParallelAnimation", "PropertyAnimation", "RotationAnimation", "ColorAnimation", "OpacityAnimator");
  const METODOS = {
    requestPaint: { so: so("Canvas"), f: o => { if (o.pintando) return; o.pintando = true; requestAnimationFrame(() => { o.pintando = false; if (!o.morto) pintaCanvas(o); }); } }, getContext: { so: so("Canvas"), f: o => o.c2d },
    open: { so: so("Popup", "Dialog"), f: o => { if (o.val("opened")) return; o.chama("aboutToShow"); o.por("opened", true); o.chama("opened"); } }, close: { so: so("Popup", "Dialog"), f: o => { if (!o.val("opened")) return; o.chama("aboutToHide"); o.por("opened", false); o.chama("closed"); } },
    start: { so: o => o.base === "Timer" || anim(o), f: o => o.base === "Timer" ? o.por("running", true) : anima(o) }, stop: { so: o => o.base === "Timer" || anim(o), f: o => o.base === "Timer" ? o.por("running", false) : 0 }, restart: { so: o => o.base === "Timer" || anim(o), f: o => { if (o.base !== "Timer") return anima(o); o.por("running", true); o.cel("#volta").set((o.val("#volta") || 0) + 1); } },
    append: { so: so("ListModel"), f: (o, v) => o.cel("#linhas").set([...(o.val("#linhas") || []), ...(Array.isArray(v) ? v : [v]).map(x => ({ ...x }))]) }, clear: { so: so("ListModel"), f: o => o.cel("#linhas").set([]) }, get: { so: so("ListModel"), f: (o, i) => (o.val("#linhas") || [])[i] }, remove: { so: so("ListModel"), f: (o, i, n = 1) => o.cel("#linhas").set((o.val("#linhas") || []).filter((_, j) => j < i || j >= i + n)) }, setProperty: { so: so("ListModel"), f: (o, i, n, v) => o.cel("#linhas").set((o.val("#linhas") || []).map((x, j) => j === i ? { ...x, [n]: v } : x)) }, set: { so: so("ListModel"), f: (o, i, v) => o.cel("#linhas").set((o.val("#linhas") || []).map((x, j) => j === i ? { ...x, ...v } : x)) },
    positionViewAtBeginning: { so: so("ListView"), f: o => o.por("contentY", 0) }, positionViewAtIndex: { so: so("ListView"), f: (o, i) => { const k = itens(o.miolo)[i]; if (k) o.por("contentY", Math.max(0, k.val("y"))); } }, positionViewAtEnd: { so: so("ListView"), f: o => o.por("contentY", 1e9) },
    itemAt: { so: so("Repeater"), f: (o, i) => (o.val("#feitos") || [])[i]?.px ?? null }, forceActiveFocus: { f: () => { } }, selectAll: { so: so("TextEdit", "TextArea"), f: o => getSelection().selectAllChildren(o.el) }, copy: { so: so("TextEdit", "TextArea"), f: () => document.execCommand("copy") }, toggle: { so: so("CheckBox"), f: o => o.por("checked", !o.val("checked")) }, mapToItem: { f: (o, t, x, y) => { const a = o.el.getBoundingClientRect(), b = (cru(t) || o.ctx.motor.casa).el.getBoundingClientRect(); return { x: a.left - b.left + x, y: a.top - b.top + y }; } },
    exists: { so: so("FileIO"), f: o => o.ctx.motor.arquivos.tem(o.val("source")) }, read: { so: so("FileIO"), f: o => o.ctx.motor.arquivos.ler(o.val("source")) ?? "" }, write: { so: so("FileIO"), f: (o, t) => o.ctx.motor.arquivos.gravar(o.val("source"), t) }
  };
  function pintaCanvas(o) {
    const c = o.tela, w = o.val("width"), h = o.val("height"), dp = Math.min(3, (devicePixelRatio || 1) * (o.ctx.motor.escala || 1)); if (!(w > 0 && h > 0) || !o.val("visible")) { o.faltaPintar = true; return; } o.faltaPintar = false;
    const W = Math.round(w * dp), H = Math.round(h * dp); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } o.c2d.setTransform(dp, 0, 0, dp, 0, 0); entrar(() => o.chama("paint", { x: 0, y: 0, width: w, height: h }));
  }
  const CURVA = { OutCubic: "cubic-bezier(.22,.61,.36,1)", OutBack: "cubic-bezier(.34,1.56,.64,1)" };
  function anima(o) {
    const passos = o.base === "SequentialAnimation" || o.base === "ParallelAnimation" ? o.kids.filter(anim) : [o]; let t = 0;
    for (const k of passos) { const alvoA = cru(k.val("target")) || cru(o.val("target")) || itemPai(o), p = k.val("property"), d = k.val("duration"), para = k.val("to"), de = k.cs.has("from") ? k.val("from") : undefined; setTimeout(() => { if (alvoA.morto || o.morto) return; const c = CURVA[k.val("easing.type")] || "ease"; if (alvoA.el && ["scale", "opacity", "rotation"].includes(p)) alvoA.el.style.transition = `transform ${d}ms ${c}, opacity ${d}ms ${c}`; entrar(() => { if (de !== undefined) alvoA.por(p, de); alvoA.por(p, para); }); }, t); if (o.base !== "ParallelAnimation") t += d; }
    if (o.manip.has("finished") || o.manip.has("stopped")) setTimeout(() => entrar(() => { o.chama("finished"); o.chama("stopped"); }), t);
  }

  // ================= montagem =================
  const codigos = new Map(), GLOBAIS = "Math,JSON,Object,Array,String,Number,Date,RegExp,parseInt,parseFloat,isNaN,Boolean,Error";
  const compila = (src, args, expr) => { const k = args + "|" + expr + "|" + src; let f = codigos.get(k); if (!f) { try { f = new Function("$", ...(args ? args.split(",") : []), "with($){" + (expr ? "return (" + src + "\n)" : src) + "}"); } catch (e) { if (expr) { codigos.set(k, f = compila(src, args, false)); return f; } throw new Error(e.message + ": " + src.slice(0, 120)); } codigos.set(k, f); } return f; };
  /** Onde cada nome e procurado: ids, o proprio objeto, a raiz do componente, dados do modelo e, por fim, o que esta em volta. */
  const escopo = o => o.esc ||= new Proxy(Object.create(null), {
    has: (_, n) => { if (typeof n !== "string") return false; if (o.tem(n) || n === "parent" || METODOS[n] && (!METODOS[n].so || METODOS[n].so(o)) || GRUPOS.has(n) && n !== "Window") return true; for (let c = o.ctx; c; c = c.fora) if (n in c.ids || c.raiz?.tem(n) || n in c.vars) return true; return n in o.ctx.motor.globais; },
    get: (_, n) => { if (typeof n !== "string") return undefined; const c0 = o.ctx; if (n in c0.ids) return c0.ids[n].px; if (o.tem(n) || n === "parent" || METODOS[n] && (!METODOS[n].so || METODOS[n].so(o)) || GRUPOS.has(n) && n !== "Window") return o.px[n]; for (let c = c0; c; c = c.fora) { if (n in c.ids) return c.ids[n].px; if (c.raiz?.tem(n)) return c.raiz.px[n]; if (n in c.vars) return c.vars[n]; } if (n === "Window") return { ...janelaConst, ...Object.getOwnPropertyDescriptors({}), get width() { return o.ctx.motor.casa.val("width"); }, get height() { return o.ctx.motor.casa.val("height"); }, window: o.ctx.motor.janela }; const g = o.ctx.motor.globais[n]; return typeof g === "function" && g.$leitura ? g() : g; },
    set: (_, n, v) => { if (o.tem(n)) { o.por(n, v); return true; } for (let c = o.ctx; c; c = c.fora) if (c.raiz?.tem(n)) { c.raiz.por(n, v); return true; } else if (n in c.vars) { c.vars[n] = v; return true; } return false; }
  });
  const janelaConst = { FullScreen: 5, Windowed: 2, Maximized: 4 };
  const maiu = s => s[0].toUpperCase() + s.slice(1), minu = s => s[0].toLowerCase() + s.slice(1);
  const ARGS = { clicked: "mouse", pressed: "mouse", released: "mouse", paint: "region", linkActivated: "link", triggered: "", toggled: "", activated: "index" };

  function criar(ast, ctx, pai, extra = {}) { // extra: {gerido, raiz}
    const comp = achaComp(ast.tipo, ctx);
    if (comp) { // componente escrito no proprio arquivo: monta ele e poe por cima o que este uso pede
      const c = { ids: Object.create(null), raiz: null, vars: Object.create(null), fora: comp.ctx, motor: ctx.motor }, o = criar(comp.ast, c, pai, { gerido: extra.gerido, raiz: c, espera: true }); o.tipo = ast.tipo; const meio = o.ctx; aplicar(o, ast, ctx, extra); void meio; return o;
    }
    const base = ast.tipo.split(".").pop(), o = new Obj(ast.tipo, NOMES[base] || SEMTELA.has(base) || base === "Item" || POPUP.has(base) ? base : "Item", ctx, pai); if (o.base === "Item" && base !== "Item") aviso("tipo que o motor nao conhece: " + ast.tipo);
    if (extra.gerido) o.gerido = extra.gerido; if (extra.raiz) extra.raiz.raiz = o; nasce(o); aplicar(o, ast, ctx, extra); return o;
  }
  const achaComp = (n, ctx) => { for (let c = ctx; c; c = c.fora) if (c.comps && n in c.comps) return { ast: c.comps[n], ctx: c }; return null; };
  function gestao(o) { const p = o.pai; if (!p || o.gerido || SEMTELA.has(o.base) || POPUP.has(o.base)) return; if (LAYOUTS.has(p.base)) o.gerido = "layout"; else if (POS.has(p.base)) o.gerido = "pos"; }
  function aplicar(o, ast, ctx, extra) {
    const outro = o.ctx !== ctx, visto = outro ? (o.fora = { ctx }, novaVista(o, ctx)) : o; if (ast.id) ctx.ids[ast.id] = o; if (Object.keys(ast.comps).length) { ctx.comps = Object.assign(ctx.comps || Object.create(null), ast.comps); } gestao(o);
    for (const d of ast.decl) { (o.tiposP ||= {})[d.n] = d.tipo; const v0 = { string: "", int: 0, real: 0, double: 0, bool: false, color: "#000000" }[d.tipo]; if (!GEO.has(d.n)) { const c = new Cel(null, v0); c.nova = false; o.cs.set(d.n, c); } }
    for (const s of ast.sinais) { o.fn[s.n] = (...a) => o.chama(s.n, ...a); (o.argsS ||= {})[s.n] = s.args.join(","); }
    if (ast.funcs.length) { const f = ast.funcs.map(x => `function ${x.n}(${x.args})${x.src}`).join("\n"), r = compila(`const [${GLOBAIS}]=$$g;\n${f}\nreturn {${ast.funcs.map(x => x.n).join(",")}};`, "$$g", false)(visto.escV || escopo(visto), GLOBAIS.split(",").map(g => globalThis[g])); for (const n in r) o.fn[n] = r[n]; }
    const esc = visto.escV || escopo(visto);
    for (const d of ast.decl) if (d.expr !== undefined || d.bloco || d.obj || d.lista) valor(o, d.n, d, ctx, esc);
    for (const p of ast.props) prop(o, p, ctx, esc);
    for (const b of ast.sobre) { const a = b.obj.filhos[0], dur = +(a?.props.find(x => x.n === "duration")?.expr) || 250; o.anim[b.alvo] = [dur, CURVA[String(a?.props.find(x => x.n === "easing.type")?.expr || "").replace("Easing.", "")] || "ease"]; }
    const dest = o.miolo || (POPUP.has(o.base) && !o.conteudo && ast.filhos.some(f => !SEMTELA.has(f.tipo)) ? (o.conteudo = novoItem(o, "dentro")) : o);
    if (o.base === "Repeater" || o.base === "ListView" || o.base === "Component") { const d = ast.filhos.find(f => !["ScrollBar", "Component"].includes(f.tipo)) || null; if (d && !o.delegado) o.delegado = { ast: d, ctx }; } else for (const f of ast.filhos) { if (f.tipo === "ScrollBar" || f.tipo === "Component") { if (f.id) ctx.ids[f.id] = Object.assign(new Obj("Component", "Component", ctx, o), { delegado: { ast: f.filhos[0], ctx } }); continue; } dest.kids.push(criar(f, ctx, dest)); }
    if (!extra.espera) pronto(o); else o.espera = true; if (extra.espera !== true && o.espera) { o.espera = false; }
  }
  /** Um uso de componente enxerga os nomes de quem o usa, nao os de dentro dele. */
  function novaVista(o, ctx) { const v = Object.create(o); Object.defineProperty(v, "ctx", { value: ctx }); v.esc = null; v.escV = escopo2(o, ctx); return v; }
  const escopo2 = (o, ctx) => { const f = { tem: n => o.tem(n), por: (n, v) => o.por(n, v), px: o.px, ctx, base: o.base, esc: null }; return escopo(f); };
  const novoItem = (pai, gerido) => { const i = new Obj("Item", "Item", pai.ctx, pai); i.gerido = gerido; nasce(i); pronto(i); return i; };
  const IGNORA = /^(ScrollBar|ScrollIndicator|Accessible|ToolTip|KeyNavigation|activeFocusOnTab|antialiasing|smooth|mipmap|renderType|layer)\b/;
  function prop(o, p, ctx, esc) {
    if (IGNORA.test(p.n)) return; let m;
    if (p.n === "Component.onCompleted") { const f = manipulador(p, "", esc); ctx.motor.completar.push(f); return; } if (/^Keys\./.test(p.n)) return;
    if ((m = /^on([A-Z]\w*)$/.exec(p.n))) { const s = minu(m[1]), ch = /^(.+)Changed$/.exec(s), n = ch && ch[1]; if (ch && !(o.argsS && s in o.argsS)) { const f = manipulador(p, "", esc); mudaDe(o, n in (o.tiposP || {}) ? n : o.tem(n) ? n : n, f); return; } o.ouve(s, manipulador(p, o.argsS?.[s] ?? ARGS[s] ?? "", esc)); return; }
    valor(o, p.n, p, ctx, esc);
  }
  function manipulador(p, args, esc) { const src = p.bloco || p.expr; if (/^(function\b|\([\w\s,]*\)\s*=>)/.test(src)) { const f = compila(src, "", true)(esc); return (...a) => entrar(() => f(...a)); } const f = compila(p.bloco ? src.replace(/^\{/, "").replace(/\}$/, "") : src, args, false); return (...a) => entrar(() => f(esc, ...a)); }
  /** Chama f quando o valor muda de fato (nao na primeira vez). */
  function mudaDe(o, n, f) { let ant, primeira = true; efeito(() => { const v = o.val(n); if (primeira) { primeira = false; ant = v; return; } if (Object.is(v, ant)) return; ant = v; semLer(f); }, o); }
  function valor(o, n, p, ctx, esc) {
    if (p.lista) { o.por(n, p.lista.map(a => criar(a, ctx, o).px)); return; }
    if (p.obj) {
      if (n === "delegate" || n === "sourceComponent" || n === "header" || n === "footer") { if (n === "delegate") o.delegado = { ast: p.obj.tipo === "Component" ? p.obj.filhos[0] : p.obj, ctx }; return; }
      if (n === "enter" || n === "exit") { o[n] = p.obj; return; } if (n === "contentItem") { o.conteudo?.morre(); o.conteudo = criar(p.obj, ctx, o, { gerido: "dentro" }); return; } if (n === "background") { o.fundoO = criar(p.obj, ctx, o, { gerido: "fundo" }); return; } if (n === "indicator" || n === "popup" || n === "gradient") return; o.por(n, criar(p.obj, ctx, o).px); return;
    }
    const src = p.bloco || p.expr, lit = /^(-?\d+(\.\d+)?|true|false|"[^"\\\n]*")$/.test(src) ? JSON.parse(src) : undefined; if (lit !== undefined) { const k = GEO.has(n) ? "!" + n : n; if (!o.cs.has(k)) o.cs.set(k, new Cel(null, undefined)); o.por(n, lit); return; }
    const f = compila(p.bloco ? src.replace(/^\{/, "").replace(/\}$/, "") : src, "", !p.bloco); o.liga(n, () => f(esc), o.tipo + "." + n + " linha " + p.l);
  }

  // ---- cada tipo na tela
  function nasce(o) {
    o.cel("#kids"); if (SEMTELA.has(o.base)) return; const nat = { Image: "img" }[o.base] || "div", e = o.el = document.createElement(nat); e.className = "q q" + o.base;
    if (o.base === "Canvas") { /* o desenho fica dentro de um div: filho de <canvas> nao recebe toque */ const c = o.c2d = (o.tela = e.appendChild(Object.assign(document.createElement("canvas"), { className: "qTela" }))).getContext("2d"), d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "font"); Object.defineProperty(c, "font", { get: () => d.get.call(c), set: v => d.set.call(c, String(v).replace(/['"]?(Nunito|Varela Round|Quicksand)['"]?/, m => FAMILIA(m.replace(/['"]/g, "")))) }); if (!c.reset) c.reset = () => c.clearRect(0, 0, 1e5, 1e5); }
    if (o.base === "Flickable" || o.base === "ListView" || o.base === "ScrollView") { const m = o.miolo = new Obj(o.base === "ListView" ? "ListView" : "Item", o.base === "ListView" ? "ListView" : "Item", o.ctx, o); m.miolo = null; m.interno = true; m.el = document.createElement("div"); m.el.className = "q"; m.cel("#kids"); m.itemPai = o; m.liga("width", () => o.base !== "ListView" && o.cs.has("contentWidth") && o.val("contentWidth") > 0 ? o.val("contentWidth") : o.val("width")); m.liga("spacing", () => o.val("spacing")); m.liga("height", () => o.base === "ListView" ? m.val("#pos").h : Math.max(o.cs.has("contentHeight") ? o.val("contentHeight") : 0, o.base === "ScrollView" ? Math.max(o.val("height"), ...itens(m).map(k => k.val("implicitHeight"))) : 0)); e.append(m.el); e.addEventListener("scroll", () => { if (o.rolando) return; o.cel("contentY").v = e.scrollTop; o.cel("contentY").espalha(); }, { passive: true }); }
  }
  const px = v => (Math.round(v * 100) / 100) + "px";
  function pronto(o) {
    if (o.feito) return; o.feito = true; o.cel("#kids").set(o.kids.slice()); if (o.miolo) { pronto(o.miolo); } if (o.base === "Timer") return relogio(o); if (o.base === "Repeater") return repetidor(o, o, "#feitos", o.pai); if (!o.el) return; const e = o.el, S = e.style;
    if (o.base === "ListView" && !o.interno) repetidor(o, o.miolo, "#kids", o.miolo);
    efeito(() => { // caixa
      const vis = o.val("visible"); S.display = vis ? "" : "none"; if (!vis) return; S.left = px(o.val("x")); S.top = px(o.val("y")); const w = o.val("width"), h = o.val("height"); S.width = px(w); S.height = px(h); const op = o.val("opacity"), r = o.val("rotation"), s = o.val("scale"); S.opacity = op === 1 ? "" : op; S.transform = r || s !== 1 ? `rotate(${r}deg) scale(${s})` : ""; S.zIndex = o.val("z") || ""; if (o.val("clip") && !o.miolo) S.overflow = "hidden"; if (o.base === "Canvas" && (o.faltaPintar || o.ultW !== w || o.ultH !== h)) { o.ultW = w; o.ultH = h; METODOS.requestPaint.f(o); }
    }, o);
    if (Object.keys(o.anim).length) { const l = Object.entries(o.anim).map(([k, [d, c]]) => `${{ x: "left", y: "top", color: "background-color", scale: "transform", rotation: "transform" }[k] || k} ${d}ms ${c}`).join(","); setTimeout(() => S.transition = l, 50); }
    if (o.base === "Rectangle") efeito(() => { S.background = cor(o.val("color")); S.borderRadius = px(Math.min(o.val("radius"), 9999)); const b = o.val("border.width") || (o.cs.has("border.color") && !o.cs.has("border.width") ? 1 : 0); S.boxShadow = b > 0 ? `inset 0 0 0 ${b}px ${cor(o.val("border.color"))}` : ""; }, o);
    if (TX.has(o.base)) texto(o); if (o.base === "MouseArea") rato(o); if (["Button", "TabButton", "ToolButton"].includes(o.base)) botao(o); if (["CheckBox", "RadioButton", "Switch"].includes(o.base)) caixinha(o); if (o.base === "ComboBox") combo(o); if (POPUP.has(o.base)) popup(o); if (o.base === "TabBar") abas(o);
    if (o.base === "Image") { e.onload = () => entrar(() => o.cel("#natural").set({ w: e.naturalWidth, h: e.naturalHeight })); efeito(() => { const s = String(o.val("source") || ""); if (/^data:image\//.test(s)) e.src = s; else e.removeAttribute("src"); S.objectFit = o.val("fillMode") === 2 ? "cover" : o.val("fillMode") === 1 ? "contain" : "fill"; }, o); }
    if (o.miolo) { efeito(() => { const y = o.val("contentY"); void o.val("visible"); o.miolo.val("height"); o.rolando = true; queueMicrotask(() => { if (Math.abs(e.scrollTop - y) > 1) e.scrollTop = y; o.rolando = false; }); }, o); return; }
    efeito(() => { const l = [o.tela, o.fundoO?.el, ...itens(o).map(k => k.el), o.conteudo?.el].filter(Boolean); let i = 0; for (const k of l) { if (e.children[i] !== k) e.insertBefore(k, e.children[i] || null); i++; } while (e.children.length > i && !TX.has(o.base) && !o.nativo) e.lastChild.remove(); }, o);
  }
  function texto(o) { const S = o.el.style, le = o.base === "TextEdit" || o.base === "TextArea"; let ult = null; if (le) o.el.classList.add("qSel"); o.el.addEventListener("click", e => { const a = e.target.closest("a"); if (!a) return; e.preventDefault(); entrar(() => o.chama("linkActivated", a.getAttribute("href"))); });
    efeito(() => { if (!o.val("visible")) return; const t = String(o.val("text") ?? ""), h = rico(o), chave = h + t; if (chave !== ult) { ult = chave; if (h) o.el.innerHTML = limpar(t); else o.el.textContent = t; o.el.classList.toggle("qHtml", h); if (h && o.manip.has("linkActivated")) o.el.classList.add("qLink"); }
      const w = o.val("width"), W = S.width, H = S.height, L = S.left, T = S.top, D = S.display, O = S.opacity, X = S.transform, Z = S.zIndex, V = o.val("verticalAlignment"), q = quebra(o), al = o.val("horizontalAlignment"); S.cssText = estiloTexto(o); Object.assign(S, { width: W, height: H, left: L, top: T, display: D, opacity: O, transform: X, zIndex: Z, color: cor(o.val("color")), textAlign: al === 4 ? "center" : al === 2 ? "right" : "left", whiteSpace: h ? (q ? "normal" : "nowrap") : q ? "pre-wrap" : "pre" });
      const sobra = o.val("height") - alturaTexto(o); if (!q && !h && !le && w > 0) { const falta = mede(o, null).w + 2 * pad(o, "left"); if (falta > w + .5) S.fontSize = Math.max(.72, w / falta) * o.val("font.pixelSize") + "px"; } S.paddingTop = px(pad(o, "top") + (V === 128 ? Math.max(0, sobra / 2) : V === 64 ? Math.max(0, sobra) : 0)); S.paddingLeft = S.paddingRight = px(pad(o, "left")); if (o.val("elide") && !q) { S.overflow = "hidden"; S.textOverflow = "ellipsis"; } void w; }, o); }
  const toque = (o, e, clique) => { e.addEventListener("pointerdown", ev => { if (!o.val("enabled")) return; ev.stopPropagation(); entrar(() => { o.por("pressed", true); if (o.base !== "MouseArea") o.por("down", true); o.chama("pressed", rat(o, ev)); }); }); const larga = ev => { if (!o.val("pressed")) return; entrar(() => { o.por("pressed", false); if (o.base !== "MouseArea") o.por("down", false); o.chama("released", rat(o, ev)); }); }; for (const n of ["pointerup", "pointercancel", "pointerleave"]) e.addEventListener(n, larga); e.addEventListener("click", ev => { ev.stopPropagation(); if (o.val("enabled")) entrar(() => clique(ev)); }); };
  const rat = (o, e) => { const r = o.el.getBoundingClientRect(), k = o.ctx.motor.escala || 1; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k, button: 1, accepted: true }; };
  function rato(o) { toque(o, o.el, ev => o.chama("clicked", rat(o, ev))); o.el.addEventListener("pointerenter", e => e.pointerType === "mouse" && o.val("hoverEnabled") && entrar(() => { o.por("containsMouse", true); o.chama("entered"); })); o.el.addEventListener("pointerleave", () => o.val("containsMouse") && entrar(() => { o.por("containsMouse", false); o.chama("exited"); })); efeito(() => { o.el.style.pointerEvents = o.val("enabled") ? "" : "none"; }, o); }
  function botao(o) { const e = o.el, S = e.style; e.setAttribute("role", "button"); if (!o.fundoO) e.classList.add("qBt"); toque(o, e, () => { if (o.base === "TabButton") { const p = itemPai(o), i = itens(p).indexOf(o); if (p.base === "TabBar") p.por("currentIndex", i); } if (o.val("checkable")) o.por("checked", !o.val("checked")); o.chama("clicked"); }); let t; if (!o.conteudo) { t = document.createElement("span"); e.append(t); o.nativo = true; } efeito(() => { if (t) { t.textContent = o.val("text"); t.style.cssText = estiloTexto(o); } e.setAttribute("aria-label", o.val("text")); e.classList.toggle("qOff", !o.val("enabled")); if (o.base === "TabButton") { const p = itemPai(o); e.classList.toggle("qAba", itens(p).indexOf(o) === p.val("currentIndex")); } void S; }, o); }
  function caixinha(o) { o.nativo = true; const e = o.el, i = document.createElement("input"), t = document.createElement("span"); i.type = "checkbox"; i.tabIndex = -1; e.append(i, t); e.classList.add("qCx"); toque(o, e, () => { o.por("checked", !o.val("checked")); o.chama("toggled"); o.chama("clicked"); }); efeito(() => { i.checked = !!o.val("checked"); t.textContent = o.val("text"); t.style.cssText = estiloTexto(o); }, o); }
  function combo(o) { o.nativo = true; const s = document.createElement("select"); o.el.append(s); s.onchange = () => entrar(() => { o.por("currentIndex", s.selectedIndex); o.chama("activated", s.selectedIndex); }); efeito(() => { const m = lista(o.val("model")); s.replaceChildren(...m.map(x => new Option(typeof x === "object" ? x[o.val("textRole")] ?? "" : x))); s.selectedIndex = o.val("currentIndex"); }, o); }
  function abas(o) { for (const k of itens(o)) { const l = k; l.gerido = "aba"; } efeito(() => { const l = itens(o), w = o.val("width") / Math.max(1, l.length); l.forEach((k, i) => { k.por("x", i * w); k.por("width", w); k.por("height", o.val("height")); }); }, o); }
  function popup(o) {
    const m = o.ctx.motor, veu = document.createElement("div"); veu.className = "qVeu"; veu.append(o.el); o.el.classList.add("qPop"); o.itemPai = o.pai; let aberto = false; if (!o.fundoO) o.el.classList.add("qPopP"); veu.addEventListener("click", e => { if (e.target === veu && o.val("closePolicy") !== 0) entrar(() => METODOS.close.f(o)); });
    efeito(() => { const ab = o.val("opened"); if (ab === aberto) return; aberto = ab; if (!ab) { veu.remove(); return; } m.casa.el.append(veu); const sobe = o.enter?.filhos.some(f => f.props.some(p => p.n === "property" && p.expr === '"y"')); o.el.animate?.(sobe ? [{ transform: "translateY(100%)" }, { transform: "none" }] : [{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: sobe ? 240 : 140, easing: CURVA.OutCubic }); }, o);
  }
  function relogio(o) { efeito(() => { const lig = o.val("running"), ms = Math.max(1, o.val("interval")); o.val("#volta"); clearTimeout(o.rel); if (!lig) return; const bate = () => { if (o.morto) return; if (o.val("repeat")) o.rel = setTimeout(bate, ms); else o.cel("running").set(false); o.chama("triggered"); }; o.rel = setTimeout(bate, ms); }, o); }
  /** Repeater e ListView: uma copia do delegado para cada linha do modelo. */
  function repetidor(o, onde, nome, pai) {
    let ult, feitos = [];
    efeito(() => { const m = o.val("model"), l = lista(m); if (l === ult || (typeof m === "number" && ult?.length === l.length)) return; ult = l; semLer(() => { feitos.forEach(k => k.morre()); feitos = []; if (o.delegado) l.forEach((d, i) => { const c = { ids: Object.create(null), raiz: null, vars: Object.assign(Object.create(null), cru(m)?.base === "ListModel" ? d : null, { modelData: d, index: i, model: d && typeof d === "object" ? { ...d, index: i, modelData: d } : { modelData: d, index: i } }), fora: o.delegado.ctx, motor: o.ctx.motor }; try { feitos.push(criar(o.delegado.ast, c, pai, { gerido: LAYOUTS.has(pai.base) ? "layout" : POS.has(pai.base) || pai.base === "ListView" ? "pos" : "", raiz: c })); } catch (e) { aviso(e, "delegado linha " + o.delegado.ast.l); } }); onde.kids = nome === "#kids" ? feitos : onde.kids; onde.cel(nome).set(feitos.slice()); o.ctx.motor.completa(); }); }, o);
    const morre = o.morre.bind(o); o.morre = () => { morre(); if (nome !== "#kids") feitos.forEach(k => k.morre()); };
  }

  // ================= abrir =================
  const QT = { AlignLeft: 1, AlignRight: 2, AlignHCenter: 4, AlignTop: 32, AlignBottom: 64, AlignVCenter: 128, AlignCenter: 132, PointingHandCursor: 13, ArrowCursor: 0, LeftButton: 1, RightButton: 2, Horizontal: 1, Vertical: 2, Key_Escape: 0x01000000, fontFamilies: () => ["Nunito", "Arial", "Courier New"], darker: (c, f = 2) => mexe(c, 1 / f), lighter: (c, f = 1.5) => mexe(c, f), rgba: (r, g, b, a = 1) => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`, size: (width, height) => ({ width, height }), point: (x, y) => ({ x, y }), callLater: (f, ...a) => setTimeout(() => entrar(() => f(...a))), platform: { os: "ios" }, formatDateTime: d => d.toLocaleString("pt-BR") };
  const mexe = (c, f) => { const m = /^#(..)(..)(..)/.exec(c); return m ? "#" + m.slice(1).map(x => Math.min(255, Math.round(parseInt(x, 16) * f)).toString(16).padStart(2, "0")).join("") : c; };
  const T = { NoWrap: 0, WordWrap: 1, WrapAnywhere: 3, Wrap: 4, WrapAtWordBoundaryOrAnywhere: 4, ElideNone: 0, ElideLeft: 1, ElideRight: 2, ElideMiddle: 3, PlainText: 0, RichText: 1, AutoText: 2, StyledText: 4, MarkdownText: 3, AlignLeft: 1, AlignRight: 2, AlignHCenter: 4, AlignTop: 32, AlignBottom: 64, AlignVCenter: 128, ProportionalHeight: 0 };
  /** ast ou texto do plugin; casa: elemento da tela. globais: o que o MuseScore oferece. */
  function abrir(fonte, casa, { globais = {}, arquivos = {}, base = "", depois, criarQml, abrirFora } = {}) {
    const ast = typeof fonte === "string" ? analisar(fonte) : fonte, m = { completar: [], arquivos: { tem: () => false, ler: () => "", gravar: () => false, ...arquivos }, escala: 1 }; avisos.length = 0; if (depois) fins.add(depois);
    m.completa = () => { while (m.completar.length) m.completar.shift()(); };
    const c0 = { ids: Object.create(null), raiz: null, vars: Object.create(null), fora: null, motor: m }, h = m.casa = new Obj("Janela", "Item", c0, null); h.el = casa; h.fixo = true; h.cs.set("!width", new Cel(null, 1000)); h.cs.set("!height", new Cel(null, 700)); h.cel("#kids"); const vis = new Cel(null, 2); m.janela = { get visibility() { return vis.get(); }, set visibility(v) { vis.set(v); m.aoJanela?.(v); }, showFullScreen: () => vis.set(5), showNormal: () => vis.set(2) };
    m.globais = Object.assign(Object.create(null), { Qt: { ...QT, resolvedUrl: s => "file:///plugins/" + base + s, openUrlExternally: u => /^https?:/.test(u) ? !!window.open(u, "_blank", "noopener") : !!abrirFora?.(u), createQmlObject: t => { if (criarQml) return criarQml(t); throw new Error("nao ha QtMultimedia aqui"); }, quit: () => m.fechar?.() }, Text: T, TextEdit: T, Label: T, TextArea: T, Font: { Bold: 700, DemiBold: 600, Normal: 400, Medium: 500, Light: 300, Black: 900, AllUppercase: 1 }, Easing: new Proxy({}, { get: (_, n) => n }), Image: { Stretch: 0, PreserveAspectFit: 1, PreserveAspectCrop: 2, Ready: 1 }, Popup: { NoAutoClose: 0, CloseOnEscape: 4, CloseOnPressOutside: 1, CloseOnPressOutsideParent: 2 }, Flickable: { StopAtBounds: 0, VerticalFlick: 2 }, ListView: { Vertical: 2, Beginning: 0, Contain: 4, Center: 1 }, ScrollBar: { AlwaysOn: 2, AsNeeded: 0, AlwaysOff: 1 }, Animation: { Infinite: -1 }, Audio: { PlayingState: 1 }, qsTr: s => s }, globais);
    m.tamanho = (w, hh, esc = 1) => entrar(() => { m.escala = esc; h.por("width", w); h.por("height", hh); });
    m.raiz = entrar(() => { const r = criar(ast, c0, h, { raiz: c0 }); h.kids.push(r); r.liga("width", () => h.val("width")); r.liga("height", () => h.val("height")); casa.replaceChildren(r.el); m.completa(); return r; }); if (!m.raiz) throw new Error(avisos.at(-1) || "o plugin nao abriu");
    m.rodar = () => entrar(() => m.raiz.chama("run")); m.sair = () => { fins.delete(depois); m.raiz.morre(); casa.replaceChildren(); }; m.avisos = avisos; m.px = m.raiz.px; return m;
  }
  return { limpar, analisar, abrir, entrar, cru, itens, avisos, Obj };
})();
if (typeof module !== "undefined") module.exports = Qml;
