const Gould = (() => {
// Contas de diagramacao segundo Elaine Gould, "Behind Bars". So matematica: nada aqui toca na partitura,
// por isso da para testar com o node (ver testes/gould_teste.js).

// Altura da pauta em mm (tabela de tamanhos "Rastral", p. 483; parte ideal, p. 557).
// i: { pautas, partes, vocais (pautas com letra), alturaMm (altura util da pagina) }
function altura(i) {
    if (i.pautas === 1) return { mm: 7.0, tipo: "parte" }
    if (i.partes === 1 || (i.partes === 2 && i.pautas === 3)) return { mm: 6.5, tipo: "piano" }
    if (i.vocais >= 3 && i.vocais * 2 >= i.pautas) return cabe([5.5, 4.8], i, "coro")
    if (i.pautas <= 5) return cabe([6.0, 5.5, 4.8], i, "camara")
    return cabe([5.5, 4.8, 4.3, 3.7], i, i.partes >= 8 ? "orquestra" : "camara")
}
function cabe(lista, i, tipo) {
    for (var k = 0; k < lista.length; k++)
        if (alturaSistema(i.pautas, lista[k]) <= i.alturaMm) return { mm: lista[k], tipo: tipo }
    var menor = Math.min(lista[lista.length - 1], 3.7)
    return { mm: menor, tipo: tipo, aperta: alturaSistema(i.pautas, menor) > i.alturaMm }
}
// pautas a pelo menos uma pauta de distancia (p. 488), mais folga para linhas suplementares e titulo
function alturaSistema(n, mm) { var sp = mm / 4; return (n * 4 + (n - 1) * 5.2 + 14) * sp }

// Divide os compassos em sistemas (p. 487-489).
// w[i]: largura natural do compasso; a0/a: espaco para musica no primeiro sistema e nos outros;
// quebra[i]: 1 = sistema novo obrigatorio no compasso i; prefere[i]: quanto custa o compasso i ficar no meio
// de um sistema (secao, letra de ensaio, repeticao).
// Devolve custo[n] e a divisao para cada numero possivel de sistemas.
function sistemas(w, a0, a, quebra, prefere) {
    var n = w.length, INF = 1e9, ALVO = .82
    var custo = [[0]], volta = [[-1]]
    var soma = [0], pref = [0]
    for (var i = 0; i < n; i++) { soma.push(soma[i] + w[i]); pref.push(pref[i] + (prefere[i] || 0)) }
    function um(i, j) {        // sistema com os compassos i..j-1
        var cheio = (soma[j] - soma[i]) / (i === 0 ? a0 : a), so = j - i === 1
        if (cheio > 1 && !so) return INF
        var c = Math.min(cheio, 1.2) - ALVO
        c = c > 0 ? c * c * 3 : c * c
        if (so && cheio < .5 && n > 1) c += .25                       // compasso sozinho e esticado (p. 489)
        var final = j === n || quebra[j]
        if (final && cheio < .5) c += (.5 - cheio) * .5               // ultimo sistema quase vazio
        return c + pref[j] - pref[i + 1]
    }
    var res = []
    var ant = []; for (var z = 0; z <= n; z++) ant.push(z ? INF : 0)
    var voltas = []
    for (var s = 1; s <= n; s++) {
        var at = [], v = [], algum = false
        for (var j = 0; j <= n; j++) {
            at.push(INF); v.push(-1)
            for (var i2 = j - 1; i2 >= 0; i2--) {
                if (i2 < j - 1 && quebra[i2 + 1]) break
                if (j - i2 > 1 && soma[j] - soma[i2] > Math.max(a0, a)) break
                if (ant[i2] >= INF) continue
                var c = um(i2, j)
                if (c < INF && ant[i2] + c < at[j]) { at[j] = ant[i2] + c; v[j] = i2 }
            }
            if (at[j] < INF) algum = true
        }
        voltas.push(v)
        if (at[n] < INF) {
            var ini = [], p = n
            for (var k = s - 1; k >= 0; k--) { p = voltas[k][p]; ini.unshift(p) }
            res.push({ n: s, custo: at[n], inicios: ini })
        }
        ant = at
        if (!algum || (res.length && s > res[0].n * 1.8 + 2)) break
    }
    return res
}

// Reparte n sistemas em paginas: numero parecido em cada uma (p. 487) e, para o musico, virada
// da pagina direita (impar) onde houver tempo (p. 559-561).
// c1/c: quantos sistemas cabem na 1a pagina e nas outras; folga[i]: segundos de pausa em volta do inicio
// do sistema i (null = partitura de regente: a virada nao importa).
function paginas(n, c1, c, folga) {
    if (n <= c1) return { custo: 0, inicios: [0], viradas: [] }
    var melhor = [{ custo: 0, inicios: [], pag: 0 }], INF = 1e9
    var minimas = 1 + Math.ceil((n - c1) / c), extra = folga ? 2 : 0
    var tab = [], p, i, j
    // tab[p][i]: melhor custo com p paginas cobrindo i sistemas
    tab.push([]); for (i = 0; i <= n; i++) tab[0].push(i ? null : { custo: 0, ant: -1 })
    var fim = null
    for (p = 1; p <= minimas + extra; p++) {
        var l = [], cap = p === 1 ? c1 : c, alvo = n / (minimas + (c1 < c ? (c1 - c) / c : 0))
        for (i = 0; i <= n; i++) {
            l.push(null)
            for (j = Math.max(0, i - cap); j < i; j++) {
                var a = tab[p - 1][j]; if (!a) continue
                var cheio = (i - j) / cap, k = (1 - cheio) * (1 - cheio) * .5
                if (j > 0 && folga && (p - 1) % 2 === 1) {        // sai de uma pagina direita: vira
                    var t = folga[j]
                    k += t >= 4 ? 0 : (4 - t) * .35
                }
                if (!l[i] || a.custo + k < l[i].custo) l[i] = { custo: a.custo + k, ant: j }
            }
        }
        tab.push(l)
        if (l[n] && (!fim || l[n].custo + p * .3 < fim.total)) fim = { total: l[n].custo + p * .3, custo: l[n].custo, p: p }
    }
    if (!fim) return null
    var ini = [], x = n
    for (p = fim.p; p > 0; p--) { x = tab[p][x].ant; ini.unshift(x) }
    var vir = []
    if (folga) for (p = 1; p < ini.length; p += 2) vir.push({ sistema: ini[p], segundos: folga[ini[p]] })
    return { custo: fim.custo, inicios: ini, viradas: vir }
}

// Junta as duas coisas. pausas[i]: segundos de pausa antes/depois do inicio do compasso i, ou null.
function diagramar(w, a0, a, quebra, prefere, c1, c, pausas) {
    var ops = sistemas(w, a0, a, quebra, prefere), melhor = null
    for (var k = 0; k < ops.length; k++) {
        var o = ops[k]
        var folga = pausas ? o.inicios.map(function (m) { return pausas[m] }) : null
        var pg = paginas(o.n, c1, c, folga)
        if (!pg) continue
        var ultima = o.n - pg.inicios[pg.inicios.length - 1]
        var total = o.custo / o.n * 6 + pg.custo / pg.inicios.length + pg.inicios.length * .04
        if (pg.inicios.length > 1 && ultima < 2 && c > 2) total += .3            // pagina com um sistema so
        if (!melhor || total < melhor.total) melhor = { total: total, sistemas: o.inicios, paginas: pg.inicios, viradas: pg.viradas }
    }
    return melhor
}

// Texto solto que na verdade e dinamica ou andamento.
var DINAMICAS = ["pppp", "ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "ffff", "fp", "sf", "sfz", "sffz", "sfp", "rfz", "rf", "fz"]
function dinamica(txt) { var t = simples(txt).toLowerCase(); return DINAMICAS.indexOf(t) >= 0 ? t : "" }
function simples(txt) { return String(txt).replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/^\s+|\s+$/g, "") }
var ANDAMENTOS = { "grave": 40, "largo": 50, "lento": 52, "larghetto": 63, "adagio": 71, "adagietto": 74, "andante": 92,
                   "andantino": 94, "moderato": 114, "allegretto": 116, "allegro": 144, "vivace": 172, "presto": 187, "prestissimo": 200 }
function andamento(txt) {
    var m = /^(molto |poco |più |piu |assai |un poco )?([a-zà-ú]+)\b/i.exec(simples(txt))
    if (!m || simples(txt).length > 40) return 0
    return ANDAMENTOS[m[2].toLowerCase()] || 0
}

// Mudancas gradativas de andamento, que valem para todos.
function agogica(txt) { return /^(molto |poco |un poco |poco a poco )?(rit|riten|ritard|rall|accel|string|allarg|a tempo|tempo primo|tempo i\b)[a-z. ]*$/i.test(simples(txt)) }

// Abreviaturas usuais. "Violino II" -> "Vln. II", "Clarinete em Bb" -> "Cl."
var CURTOS = [[/^picc|^flautim/, "Picc."], [/^flaut|^flute/, "Fl."], [/^obo/, "Ob."], [/^(corne ingl|english horn|cor anglais)/, "C.I."],
    [/^clarinete baixo|^clarone|^bass clar/, "Cl.b."], [/^clarin/, "Cl."], [/^contrafag|^contrabassoon/, "Cfg."], [/^fagot|^bassoon/, "Fg."],
    [/^sax.*sopran|^sopran.*sax/, "Sx.S."], [/^sax.*(alto|contralto)|^alto sax/, "Sx.A."], [/^sax.*tenor|^tenor sax/, "Sx.T."], [/^sax.*bar|^bari.*sax/, "Sx.B."],
    [/^tromp(a|as)$|^trompa |^(french )?horn/, "Tpa."], [/^trompet|^trumpet/, "Tpt."], [/^trombone baixo|^bass trombone/, "Tbn.b."], [/^trombon/, "Tbn."],
    [/^(eu[pf]|bombardin)/, "Euf."], [/^tuba/, "Tba."], [/^t[ií]mpan/, "Tímp."], [/^percuss/, "Perc."], [/^bateria|^drum/, "Bat."], [/^harpa?$/, "Hp."],
    [/^piano/, "Pno."], [/^[oó]rg/, "Órg."], [/^cravo|^harpsi/, "Crv."], [/^viol[aã]o|^guitar/, "Vlão."], [/^violin/, "Vln."], [/^violoncel|^cello/, "Vc."],
    [/^viola/, "Vla."], [/^(contrabaixo|double bass|contrabass)/, "Cb."], [/^sopran/, "S."], [/^mezzo/, "Mz."], [/^(contralto|alto)/, "A."], [/^tenor/, "T."],
    [/^bar[ií]tono/, "Bar."], [/^baixo|^bass$/, "B."]]
function abreviar(nome) {
    var n = simples(nome), l = n.toLowerCase(), num = /\s((?:I{1,3}|IV|V|\d+)(?:[,.\- ]+(?:I{1,3}|IV|\d+))*)\.?$/.exec(n)
    for (var i = 0; i < CURTOS.length; i++) if (CURTOS[i][0].test(l)) return CURTOS[i][1] + (num ? " " + num[1] : "")
    return n.length <= 6 ? n : n.substring(0, 4) + "." + (num ? " " + num[1] : "")
}

return { altura, sistemas, dinamica, andamento, abreviar };
})();
