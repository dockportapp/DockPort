/* DockPort · js/lineup.js: Line-up: tabela, filtros, impressão, ficha, mapa e página principal.
   Reúne, NA MESMA ORDEM de antes: tabela.js, impressao.js, filtros.js, ficha.js, mapa.js, mapa-zoom.js, app.js, links.js. */

/* ################################ tabela.js ################################ */
/* Visão "Tabela completa": mostra TODAS as colunas de cada lista, na mesma ordem da planilha original.
   Carrega ANTES do app.js; só roda depois que a página abre. */
var _D = ["Saída","Berço","Embarcação","CBO (Carimbo)","Compr.","Calado","Agência de navegação","Operador portuário","Carga","Modalidade","Procedência / destino da carga","Porto anterior","Próximo porto"];
var COLS_TAB = {
  desatracados: [["saida","Saída (data/hora)","d"],["cais",_D[1]],["navio",_D[2]],["cbo",_D[3]],["comp",_D[4]],["calado",_D[5]],["agencia",_D[6]],["operador",_D[7]],["carga",_D[8]],["modRaw",_D[9]],["origem",_D[10]],["anterior",_D[11]],["proximo",_D[12]],["mov","Tonelagem final","n"]],
  atracados: [["chegada","Atracação (data/hora)","d"],["saida","Previsão de saída","d"],["cais",_D[1]],["navio",_D[2]],["cbo",_D[3]],["comp",_D[4]],["calado",_D[5]],["agencia",_D[6]],["operador",_D[7]],["carga",_D[8]],["modRaw",_D[9]],["origem",_D[10]],["anterior",_D[11]],["proximo",_D[12]],["prev","Tonelagem prevista","n"],["mov","Tonelagem movimentada","n"],["saldo","Saldo","n"]],
  previstos: [["chegada","Previsão de chegada","d"],["atracacao","Previsão de atracação","d"],["saida","Previsão de saída","d"],["cais","Berço previsto"],["navio",_D[2]],["imo","IMO"],["comp",_D[4]],["calado",_D[5]],["agencia",_D[6]],["operador",_D[7]],["carga",_D[8]],["modRaw",_D[9]],["origem",_D[10]],["anterior",_D[11]],["proximo",_D[12]],["prev","Tonelagem prevista","n"]]
};
["desatracados","atracados","previstos"].forEach(function(id){
  var i = COLS_TAB[id].map(function(c){ return c[0]; }).indexOf("navio");
  COLS_TAB[id].splice(i + 1, 0, ["nacionalidade","Nacionalidade"], ["navegacao","Navegação"]);
});
COLS_TAB.rascunhos = COLS_TAB.previstos;
COLS_TAB.fundeados = COLS_TAB.previstos.map(function(c, i){ return i === 0 ? ["chegada","Chegada confirmada","d"] : c; });

COLS_TAB.todas = [["sit","Situação"]].concat(COLS_TAB.previstos.map(function(c, i){ return i === 0 ? ["chegada","Chegada / atracação","d"] : c; }));
function viewOf(id){ if(window.matchMedia && window.matchMedia("(max-width:700px)").matches) return "cartoes"; return (state.views && state.views[id]) || "cartoes"; }   /* toda lista abre primeiro em cartões; a tabela só quando a pessoa escolhe */

/* valor de texto de uma coluna, igual na tela e na impressão */
function valorCol(s, k){
  if(k === "sit") return ROT_SIT[s._etapa] || "";
  if(k === "saldo") return (s.prev || 0) - (s.mov || 0);
  if(k === "navegacao") return (navegacaoItem(s) || {}).nome || "";
  if(k === "nacionalidade"){ var p = acharPais(s.nacionalidade); return p ? p.nome.toUpperCase() : String(s.nacionalidade || "").toUpperCase(); }   /* gentílico: "Panamenha", não "Panamá" */
  if(k === "carga") return s.tipo ? String(s.tipo).toUpperCase() : cargaAbrevL(s);                                                       /* ↓ BARRILHA-GS (10.000 t) / ↑ AÇÚCAR-BB */
  if(k === "cliente") return fvals(s, "cliente").join(" / ");                                                      /* só existe para quem entrou */
  return s[k];
}
function tabelaHtml(id, items){
  var cols = COLS_TAB[id].slice(), ed = typeof EDIT !== "undefined" && EDIT.on;
  if(ed){ var ic = cols.map(function(c){ return c[0]; }).indexOf("carga"); if(ic >= 0) cols.splice(ic + 1, 0, ["cliente", "Cliente (só quem entrou)"]); var iv = cols.map(function(c){ return c[0]; }).indexOf("navegacao"); if(iv >= 0) cols.splice(iv + 1, 0, ["tipoEmb", "Tipo de embarcação"], ["dwt", "DWT (t)", "n"], ["gt", "GT", "n"]); if(id === "atracados" || id === "desatracados") cols.push(["inicio_operacao", "Início da operação", "d"], ["fim_operacao", "Fim da operação", "d"]); }   /* a impressão usa COLS_TAB direto: sem cliente */
  var h = '<div class="tbl-wrap"><table class="tbl"><thead><tr>' + cols.map(function(c){ return '<th' + (c[0] === 'navio' ? ' class="nv"' : '') + '>' + c[1] + '</th>'; }).join("") + (ed ? '<th>Ações</th>' : '') + '</tr></thead><tbody>';
  items.forEach(function(s){
    h += '<tr>' + cols.map(function(c){
      var v = valorCol(s, c[0]);
      if(c[2] === "d") v = String(v || "").slice(0, 16);
      else if(c[2] === "n") v = (v || v === 0) ? num(v) : "";
      var vazio = v === "" || v == null, k = [];
      if(c[0] === "navio") k.push("nv"); else if(c[2] === "n") k.push("r");
      if(/^(cbo|imo|comp|calado|cais)$/.test(c[0])) k.push("nw");
      if(vazio) k.push("vz");
      return '<td' + (k.length ? ' class="' + k.join(" ") + '"' : '') + ' data-label="' + esc(c[1]) + '">' + (vazio ? '<span class="meta">—</span>' : c[0] === "imo" ? imoLink(v) : esc(v)) + '</td>';
    }).join("") + (ed ? '<td class="ac">' + botoes(s) + '</td>' : '') + '</tr>';
  });
  return h + '</tbody></table></div>';
}

window.addEventListener("load", function(){
  state.views = state.views || {};
  renderPanel();
});
;

/* ################################ impressao.js ################################ */
/* DockPort — Visualizador de impressão e gerador de PDF (js/impressao.js + css/impressao.css)
   Serve para qualquer tela do sistema, no celular e no computador. Dá para:
     · ver as folhas antes de imprimir, já no formato certo (paisagem ou retrato) e com as quebras de página prontas;
     · trocar orientação, papel, margem e escala dentro do próprio visualizador;
     · Imprimir (abre a janela de impressão do aparelho, onde se escolhe a impressora);
     · Baixar PDF e Compartilhar (no celular abre o menu do aparelho: imprimir, WhatsApp, e-mail, Drive...).

   COMO USAR
   1) Botão sem escrever JavaScript — põe-se o atributo no botão e pronto:
        <button type="button" data-dp-alvo="#minha-tabela" data-dp-titulo="Entradas do dia" data-dp-orient="paisagem">Imprimir / PDF</button>
      data-dp-alvo   seletor do elemento a imprimir (uma tabela, ou uma caixa com tabelas e textos)
      data-dp-titulo título do documento (cabeçalho, rodapé e nome do arquivo)         [opcional]
      data-dp-orient "paisagem" ou "retrato" (já abre assim; dá para trocar na tela)      [padrão: paisagem]
      data-dp-papel  "A4", "A3", "Carta" ou "Ofício"                                      [padrão: A4]
      data-dp-sub    subtítulo (filtros aplicados, período...)                             [opcional]
      data-dp-arquivo nome do PDF, sem ".pdf"                                              [opcional]
      data-dp-fn     em vez de data-dp-alvo: nome de uma função global que devolve o HTML (ou {titulo, html, ...})
   2) Por JavaScript, com o HTML pronto:
        DockPrint.abrir({titulo:"Relatório X", html:"<table>…</table>", orientacao:"retrato"});
      Opções: titulo, html | alvo, orientacao, papel, margem (mm), escala ("auto" ou 50–100), subtitulo,
              arquivo, rodape (texto à esquerda do rodapé), cabecalho:false (se o html já traz o seu).
   3) Para montar o botão em HTML gerado por JavaScript:  DockPrint.botao({alvo:"#lista", titulo:"Lista", orient:"retrato"})

   REGRAS DA PAGINAÇÃO: cada elemento de primeiro nível do conteúdo é um bloco que não se parte;
   exceto <table>, que quebra por linha e repete o cabeçalho (thead) em cada folha. Para forçar folha nova,
   dê a classe "dp-quebra" ao bloco. Botões e elementos com .no-print ou data-dp-nao não saem na folha. */
(function(){
"use strict";

var MM = 96 / 25.4;                         /* pixels por milímetro */
var PAPEIS = {"A4":[210,297], "A3":[297,420], "Carta":[215.9,279.4], "Ofício":[216,330]};
var MARGENS = [["Estreita",6], ["Normal",10], ["Larga",15]];
var ESCALAS = [["Automática","auto"], ["100%",100], ["90%",90], ["80%",80], ["70%",70], ["60%",60]];
var RODAPE_MM = 6;                          /* faixa do rodapé (número da página) dentro da área da folha */
var ST = null;                              /* estado do visualizador aberto */
var PREF = lerPref();

/* ---------- utilidades ---------- */
function lerPref(){ try{ return JSON.parse(localStorage.getItem("dp:pref") || "{}") || {}; }catch(x){ return {}; } }
function gravarPref(){ try{ localStorage.setItem("dp:pref", JSON.stringify({papel:PREF.papel, margem:PREF.margem, escala:PREF.escala})); }catch(x){} }
function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function el(tag, cls, html){ var e = document.createElement(tag); if(cls) e.className = cls; if(html != null) e.innerHTML = html; return e; }
function p2(n){ return n < 10 ? "0" + n : "" + n; }
function agora(){ var d = new Date(); return p2(d.getDate()) + "/" + p2(d.getMonth()+1) + "/" + d.getFullYear() + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()); }
function slug(s){ var r = String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 60); return r || "documento"; }
function lista(x){ return Array.prototype.slice.call(x); }
function ehIOS(){ return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
function ehAndroid(){ return /Android/i.test(navigator.userAgent); }
function nomePorto(){ return (typeof PORTO !== "undefined" && PORTO && PORTO.nome) || "DockPort"; }
function urlLogo(){ return (typeof PORTO !== "undefined" && PORTO && PORTO.logo) || (typeof CFG_LOGO_PADRAO !== "undefined" && CFG_LOGO_PADRAO) || ""; }
function aviso(t, ruim){ if(typeof toast === "function") toast(t, ruim); else alert(t); }

var IC = {
  x:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  print:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 8.5V4h10v4.5"/><path d="M7 17H5.5a1.8 1.8 0 0 1-1.8-1.8v-4.9a1.8 1.8 0 0 1 1.8-1.8h13a1.8 1.8 0 0 1 1.8 1.8v4.9a1.8 1.8 0 0 1-1.8 1.8H17"/><path d="M7 13.5h10V20H7z"/></svg>',
  pdf:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="m7.5 11 4.5 4.5 4.5-4.5"/><path d="M5 19h14"/></svg>',
  share:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="m8 8 4-4 4 4"/><path d="M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  land:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="1.6"/></svg>',
  port:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="1.6"/></svg>'
};

/* ---------- geometria da folha ---------- */
function geo(){
  var p = PAPEIS[ST.papel] || PAPEIS.A4, w = p[0], h = p[1];
  if(ST.orient === "paisagem"){ var t = w; w = h; h = t; }
  var m = ST.margem;
  return {W:w, H:h, m:m, cwMM:w - 2*m, chMM:h - 2*m - RODAPE_MM, cw:(w - 2*m) * MM, ch:(h - 2*m - RODAPE_MM) * MM, pw:w * MM, ph:h * MM};
}

/* ---------- conteúdo de origem ---------- */
function limpar(r){ lista(r.querySelectorAll("script,button,.no-print,[data-dp-nao]")).forEach(function(n){ if(n.parentNode) n.parentNode.removeChild(n); }); }
function fonte(o){
  var raiz = el("div");
  if(o.alvo){
    var a = typeof o.alvo === "string" ? document.querySelector(o.alvo) : o.alvo;
    if(!a) return null;
    var c = a.cloneNode(true);
    if(/^(TABLE|UL|OL|P)$/.test(c.tagName)) raiz.appendChild(c); else while(c.firstChild) raiz.appendChild(c.firstChild);
  } else raiz.innerHTML = o.html || "";
  limpar(raiz);
  return raiz;
}
function blocos(raiz){
  var b = [];
  lista(raiz.childNodes).forEach(function(n){
    if(n.nodeType === 1) b.push(n);
    else if(n.nodeType === 3 && n.nodeValue.trim()){ var p = el("p"); p.textContent = n.nodeValue.trim(); b.push(p); }
  });
  return b;
}
function cabecalho(o){
  var por = (typeof EDIT !== "undefined" && EDIT && EDIT.on && EDIT.nome) ? " · por " + esc(EDIT.nome) : "";
  var logo = urlLogo();
  return el("div", "dp-hd", (logo ? '<img src="' + esc(logo) + '" alt="">' : "") +
    '<div class="dp-ht"><h1>' + esc(nomePorto()) + '</h1><p>' + esc(o.titulo) + '</p>' + (o.subtitulo ? '<small>' + esc(o.subtitulo) + '</small>' : "") + '</div>' +
    '<div class="dp-hdd">Emitido em <b>' + agora() + '</b>' + por + '</div>');
}

/* ---------- imagens: viram "data:" (o PDF não perde o logo por causa de CORS) e esperam carregar ---------- */
var CACHE_IMG = {};
function dataUri(src){
  if(!src || /^data:/.test(src)) return Promise.resolve(src);
  if(CACHE_IMG[src]) return CACHE_IMG[src];
  return CACHE_IMG[src] = new Promise(function(ok){
    var t = setTimeout(function(){ ok(src); }, 3000);
    fetch(src, {mode:"cors", cache:"force-cache"}).then(function(r){ if(!r.ok) throw 0; return r.blob(); }).then(function(b){
      var fr = new FileReader(); fr.onload = function(){ clearTimeout(t); ok(String(fr.result)); }; fr.onerror = function(){ clearTimeout(t); ok(src); }; fr.readAsDataURL(b);
    }).catch(function(){ clearTimeout(t); ok(src); });
  });
}
function aguardarImg(im){
  return new Promise(function(ok){
    if(im.complete && im.naturalWidth) return ok();
    var t = setTimeout(ok, 2500); im.onload = im.onerror = function(){ clearTimeout(t); ok(); };
  });
}
function prepararImagens(raiz, inlinar){
  return Promise.all(lista(raiz.querySelectorAll("img")).map(function(im){
    var src = im.getAttribute("src");
    var p = inlinar ? dataUri(src).then(function(u){ if(u && u !== src) im.setAttribute("src", u); }) : Promise.resolve();
    return p.then(function(){ return aguardarImg(im); });
  }));
}
function fontesProntas(){
  if(!document.fonts || !document.fonts.ready) return Promise.resolve();
  return Promise.race([document.fonts.ready, new Promise(function(ok){ setTimeout(ok, 1500); })]);
}

/* ---------- medidor invisível ---------- */
function criarMedidor(){
  var host = el("div", "dp-medidor");
  function esqueleto(){ var pg = el("div", "dp-page dp-med"), es = el("div", "dp-es"), bd = el("div", "dp-bd"); es.appendChild(bd); pg.appendChild(es); host.appendChild(pg); return {es:es, bd:bd}; }
  var a = esqueleto(), b = esqueleto();
  document.body.appendChild(host);
  return {
    mbd:a.bd, pbd:b.bd,
    largura:function(w){ a.es.style.width = b.es.style.width = w + "px"; },
    remover:function(){ if(host.parentNode) host.parentNode.removeChild(host); }
  };
}

/* escala: "auto" encolhe só se algum bloco for mais largo que a folha */
function fatorEscala(escala, bl, m, g){
  if(typeof escala === "number") return Math.max(.3, Math.min(1, escala / 100));
  m.largura(g.cw);
  var maior = 0;
  bl.forEach(function(b){ m.pbd.appendChild(b); maior = Math.max(maior, b.scrollWidth || 0, b.getBoundingClientRect().width || 0); });
  m.pbd.textContent = "";
  return maior > g.cw + 2 ? Math.max(.5, g.cw / (maior + 1)) : 1;
}

/* ---------- paginação ---------- */
function paginar(bl, m, lw, lh){
  var paginas = [], MAXH = lh - 2;
  m.largura(lw);
  var mbd = m.mbd;
  function cabe(){ return mbd.getBoundingClientRect().height <= MAXH; }
  function novaPg(){ if(mbd.childNodes.length) paginas.push(lista(mbd.childNodes)); mbd.textContent = ""; }

  function larguras(t){
    m.pbd.appendChild(t);
    var total = t.getBoundingClientRect().width, w = null;
    function de(linha){ var r = []; for(var i = 0; i < linha.cells.length; i++){ if(linha.cells[i].colSpan > 1) return null; r.push(linha.cells[i].getBoundingClientRect().width); } return r; }
    var corpo = t.tBodies[0] && t.tBodies[0].rows[0], cab = t.tHead && t.tHead.rows.length ? t.tHead.rows[t.tHead.rows.length - 1] : null;
    if(corpo) w = de(corpo);
    if(!w && cab) w = de(cab);
    m.pbd.removeChild(t);
    return w && w.length ? {w:w, total:total} : null;
  }
  function casca(t, cols, primeiro){
    var c = t.cloneNode(false);
    if(primeiro && t.caption) c.appendChild(t.caption.cloneNode(true));
    if(cols){
      c.style.tableLayout = "fixed"; c.style.width = cols.total + "px";
      var cg = el("colgroup"); cols.w.forEach(function(w){ var x = el("col"); x.style.width = w + "px"; cg.appendChild(x); }); c.appendChild(cg);
    }
    if(t.tHead) c.appendChild(t.tHead.cloneNode(true));
    c.appendChild(el("tbody"));
    return c;
  }
  function colocarTabela(t){
    var linhas = lista(t.rows).filter(function(r){ return r.parentNode && r.parentNode.tagName === "TBODY"; });
    var tfoot = t.tFoot, cols = larguras(t), i = 0, primeiro = true, guarda = 0;
    if(!linhas.length){ mbd.appendChild(t); return; }
    while(i < linhas.length && guarda++ < 5000){
      var ch = casca(t, cols, primeiro), tb = ch.tBodies[0], n = 0;
      mbd.appendChild(ch);
      while(i < linhas.length){
        tb.appendChild(linhas[i]);
        if(!cabe()){ tb.removeChild(linhas[i]); break; }
        i++; n++;
      }
      if(n === 0){
        mbd.removeChild(ch);
        if(mbd.childNodes.length){ novaPg(); continue; }
        ch = casca(t, cols, primeiro); ch.tBodies[0].appendChild(linhas[i]); mbd.appendChild(ch); i++;   /* uma linha maior que a folha: entra assim mesmo */
      }
      if(i >= linhas.length && tfoot){
        var tf = tfoot.cloneNode(true); ch.appendChild(tf);
        if(!cabe()){ ch.removeChild(tf); novaPg(); var c2 = casca(t, cols, false); c2.removeChild(c2.tBodies[0]); if(c2.tHead) c2.removeChild(c2.tHead); c2.appendChild(tf); mbd.appendChild(c2); }
      }
      if(i < linhas.length) novaPg();
      primeiro = false;
    }
  }
  function conteiner(b){ return /^(DIV|SECTION|ARTICLE|MAIN)$/.test(b.tagName) && b.children.length > 0; }
  function colocar(b){
    if(b.classList && b.classList.contains("dp-quebra") && mbd.childNodes.length) novaPg();
    mbd.appendChild(b);
    if(cabe()) return;
    mbd.removeChild(b);
    if(b.tagName === "TABLE"){ colocarTabela(b); return; }
    if(mbd.childNodes.length){
      novaPg(); mbd.appendChild(b);
      if(cabe()) return;
      mbd.removeChild(b);
      if(b.tagName === "TABLE"){ colocarTabela(b); return; }
    }
    if(conteiner(b)){ lista(b.children).forEach(colocar); return; }   /* bloco maior que a folha: separa o que tem dentro */
    mbd.appendChild(b);                                                /* sem jeito de partir: fica na folha, cortado no limite */
  }
  bl.forEach(colocar);
  novaPg();
  return paginas.length ? paginas : [[]];
}

/* ---------- monta as folhas ---------- */
function montarPaginas(pgs, g, f, lw, lh){
  var esq = nomePorto() + " · " + ST.titulo + (ST.rodape ? " · " + ST.rodape : "");
  return pgs.map(function(nodes, i){
    var pg = el("div", "dp-page");
    pg.style.cssText = "width:" + g.W + "mm;height:" + g.H + "mm;padding:" + g.m + "mm";
    var inn = el("div", "dp-in"); inn.style.cssText = "width:" + g.cwMM + "mm;height:" + g.chMM + "mm";
    var es = el("div", "dp-es"); es.style.cssText = "width:" + lw + "px;height:" + lh + "px;transform:scale(" + f + ")";
    var bd = el("div", "dp-bd"); nodes.forEach(function(n){ bd.appendChild(n); });
    es.appendChild(bd); inn.appendChild(es); pg.appendChild(inn);
    var ft = el("div", "dp-ft", '<span>' + esc(esq) + '</span><span>Página ' + (i + 1) + ' de ' + pgs.length + '</span>');
    ft.style.cssText = "left:" + g.m + "mm;right:" + g.m + "mm;bottom:" + g.m + "mm";
    pg.appendChild(ft);
    return pg;
  });
}
function refazer(){
  if(!ST) return Promise.resolve();
  var tok = ++ST.tok;
  msg("Preparando as páginas…");
  var raiz = ST.raiz.cloneNode(true);
  return prepararImagens(raiz, false).then(function(){
    if(!ST || tok !== ST.tok) return;
    var g = geo(), bl = blocos(raiz), m = criarMedidor();
    try{
      var f = fatorEscala(ST.escala, bl, m, g), lw = g.cw / f, lh = g.ch / f;
      var pgs = paginar(bl, m, lw, lh);
      ST.paginas = montarPaginas(pgs, g, f, lw, lh);
      ST.g = g; ST.f = f; ST.pdf = null;
    } finally { m.remover(); }
    desenhar(); info(); msg("");
  }).catch(function(e){ msg("Não foi possível montar as páginas.", true); if(window.console) console.error(e); });
}

/* ---------- visualização na tela ---------- */
function escalaVis(){
  var disp = ST.area.clientWidth - (window.innerWidth <= 700 ? 16 : 24);
  var fit = Math.max(.15, Math.min(disp / ST.g.pw, 1.15));
  return ST.zoom || fit;
}
function desenhar(){
  var area = ST.area; area.textContent = "";
  ST.paginas.forEach(function(p){ var w = el("div", "dpv-pg"); w.appendChild(p); area.appendChild(w); });
  reescalar();
  area.scrollTop = 0;
}
function reescalar(){
  if(!ST || !ST.g) return;
  var s = ST.escVis = escalaVis();
  lista(ST.area.children).forEach(function(w, i){
    if(!w.classList.contains("dpv-pg")) return;
    w.style.width = (ST.g.pw * s) + "px"; w.style.height = (ST.g.ph * s) + "px";
    var p = w.firstChild; p.style.transformOrigin = "0 0"; p.style.transform = "scale(" + s + ")";
  });
}
function info(){
  var n = ST.paginas.length;
  var t = n + (n === 1 ? " página" : " páginas") + " · " + ST.papel + " " + (ST.orient === "paisagem" ? "paisagem" : "retrato") + (ST.f < .995 ? " · ajustado a " + Math.round(ST.f * 100) + "%" : "");
  ST.ui.querySelector("#dpv-i").textContent = t;
}
function msg(t, ruim, ms){
  if(!ST) return;
  var s = ST.ui.querySelector("#dpv-st"); s.textContent = t || ""; s.style.background = ruim ? "#7A1F18" : "";
  clearTimeout(ST.tmsg); if(t && ms) ST.tmsg = setTimeout(function(){ if(ST) s.textContent = ""; }, ms);
}
function ocupado(sim){ lista(ST.ui.querySelectorAll(".dpv-b")).forEach(function(b){ b.disabled = !!sim; }); ST.ocupado = !!sim; }

/* ---------- imprimir (janela de impressão do aparelho) ---------- */
function imprimir(){
  if(!ST || !ST.paginas || !ST.paginas.length) return;
  var g = ST.g, pa = document.getElementById("print-area");
  if(!pa){ pa = el("div"); pa.id = "print-area"; pa.setAttribute("aria-hidden", "true"); document.body.appendChild(pa); }
  pa.textContent = "";
  ST.paginas.forEach(function(p){ var c = p.cloneNode(true); c.style.transform = "none"; c.style.height = (g.H - .6) + "mm"; pa.appendChild(c); });
  lista(document.querySelectorAll("style#print-page")).forEach(function(x){ x.parentNode.removeChild(x); });
  /* Android: o Chrome só reconhece a orientação sozinha; nos demais, vale o tamanho completo do papel */
  var tam = (ehAndroid() && ST.papel === "A4") ? (ST.orient === "paisagem" ? "landscape" : "portrait") : (ST.papel === "A4" ? "A4 " + (ST.orient === "paisagem" ? "landscape" : "portrait") : g.W + "mm " + g.H + "mm");
  var st = el("style"); st.id = "print-page"; st.textContent = "@page{size:" + tam + ";margin:0}@media print{@page{size:" + tam + ";margin:0}}";
  document.head.appendChild(st);
  document.body.classList.add("printing", "printing-dp");
  function fim(){ window.removeEventListener("afterprint", fim); document.body.classList.remove("printing", "printing-dp"); pa.textContent = ""; if(st.parentNode) st.parentNode.removeChild(st); }
  window.addEventListener("afterprint", fim);
  if(ehIOS()) msg("No iPhone/iPad a orientação vem do PDF: se sair torta, use Baixar PDF ou Compartilhar.", false, 7000);
  setTimeout(function(){ window.print(); }, 80);
}

/* ---------- PDF ---------- */
function carregarH2C(){
  return new Promise(function(ok, no){
    if(window.html2canvas) return ok(window.html2canvas);
    var s = document.createElement("script"); s.src = "js/vendor/html2canvas.min.js?v=1.4.1";
    s.onload = function(){ window.html2canvas ? ok(window.html2canvas) : no(new Error("gerador")); };
    s.onerror = function(){ no(new Error("Não foi possível carregar o gerador de PDF. Confira a conexão.")); };
    document.head.appendChild(s);
  });
}
function hex16(s){ var r = ""; for(var i = 0; i < s.length; i++) r += ("0000" + s.charCodeAt(i).toString(16)).slice(-4); return r.toUpperCase(); }
function montarPdf(pgs, titulo){
  var enc = new TextEncoder(), partes = [], tam = 0, pos = [0];
  function add(x){ var b = typeof x === "string" ? enc.encode(x) : x; partes.push(b); tam += b.length; }
  function obj(n, corpo){ pos[n] = tam; add(n + " 0 obj\n" + corpo + "\nendobj\n"); }
  var N = pgs.length, kids = [], d = new Date();
  for(var i = 0; i < N; i++) kids.push((4 + i * 3) + " 0 R");
  add(new Uint8Array([37,80,68,70,45,49,46,52,10,37,226,227,207,211,10]));                 /* %PDF-1.4 + marca de binário */
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + N + " >>");
  obj(3, "<< /Title <FEFF" + hex16(titulo) + "> /Producer (DockPort) /CreationDate (D:" + d.getFullYear() + p2(d.getMonth()+1) + p2(d.getDate()) + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()) + ") >>");
  pgs.forEach(function(p, i){
    var b = 4 + i * 3, W = p.pw.toFixed(2), H = p.ph.toFixed(2), cs = "q " + W + " 0 0 " + H + " 0 0 cm /Im0 Do Q";
    obj(b, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /XObject << /Im0 " + (b + 2) + " 0 R >> /ProcSet [/PDF /ImageC] >> /Contents " + (b + 1) + " 0 R >>");
    obj(b + 1, "<< /Length " + cs.length + " >>\nstream\n" + cs + "\nendstream");
    pos[b + 2] = tam;
    add((b + 2) + " 0 obj\n<< /Type /XObject /Subtype /Image /Width " + p.w + " /Height " + p.h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + p.jpg.length + " >>\nstream\n");
    add(p.jpg); add("\nendstream\nendobj\n");
  });
  var n = 4 + N * 3, xref = tam, x = "xref\n0 " + n + "\n0000000000 65535 f \n";
  for(var k = 1; k < n; k++) x += ("0000000000" + pos[k]).slice(-10) + " 00000 n \n";
  add(x + "trailer\n<< /Size " + n + " /Root 1 0 R /Info 3 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
  var out = new Uint8Array(tam), o = 0;
  partes.forEach(function(b){ out.set(b, o); o += b.length; });
  return out;
}
function jpegBytes(cv){
  var b64 = cv.toDataURL("image/jpeg", .92).split(",")[1], bin = atob(b64), r = new Uint8Array(bin.length);
  for(var i = 0; i < bin.length; i++) r[i] = bin.charCodeAt(i);
  return r;
}
function gerarPdf(){
  if(ST.pdf) return Promise.resolve(ST.pdf);
  var g = ST.g, tok = ST.tok, host, out = [];
  return carregarH2C().then(function(h2c){
    host = el("div", "dpv-off"); document.body.appendChild(host);
    var esc2 = Math.min(2, 4200 / g.pw);
    function uma(i){
      if(i >= ST.paginas.length) return Promise.resolve();
      msg("Gerando o PDF… página " + (i + 1) + " de " + ST.paginas.length);
      var c = ST.paginas[i].cloneNode(true); c.style.transform = "none"; host.textContent = ""; host.appendChild(c);
      return new Promise(function(ok){ setTimeout(ok, 30); }).then(function(){
        return h2c(c, {scale:esc2, backgroundColor:"#ffffff", useCORS:true, logging:false, scrollX:0, scrollY:0, windowWidth:Math.max(Math.ceil(g.pw) + 20, 1200), windowHeight:Math.ceil(g.ph) + 20});
      }).then(function(cv){
        out.push({pw:g.W / 25.4 * 72, ph:g.H / 25.4 * 72, w:cv.width, h:cv.height, jpg:jpegBytes(cv)});
        cv.width = cv.height = 0;
        return uma(i + 1);
      });
    }
    return uma(0);
  }).then(function(){
    if(host.parentNode) host.parentNode.removeChild(host);
    var blob = new Blob([montarPdf(out, ST.titulo)], {type:"application/pdf"});
    if(ST && tok === ST.tok) ST.pdf = blob;
    return blob;
  }, function(e){ if(host && host.parentNode) host.parentNode.removeChild(host); throw e; });
}
function nomeArquivo(){ return slug(ST.arquivo || ST.titulo) + ".pdf"; }
function baixar(){
  if(ST.ocupado) return;
  ocupado(true);
  gerarPdf().then(function(blob){
    var url = URL.createObjectURL(blob), a = el("a"); a.href = url; a.download = nomeArquivo(); document.body.appendChild(a); a.click();
    setTimeout(function(){ if(a.parentNode) a.parentNode.removeChild(a); URL.revokeObjectURL(url); }, 60000);
    msg("PDF gerado: " + nomeArquivo(), false, 4500);
  }).catch(function(e){ msg(e.message || "Não foi possível gerar o PDF.", true, 6000); }).then(function(){ if(ST) ocupado(false); });
}
function podeCompartilhar(){
  try{ return !!(navigator.share && navigator.canShare && navigator.canShare({files:[new File(["x"], "a.pdf", {type:"application/pdf"})]})); }catch(x){ return false; }
}
function compartilhar(){
  if(ST.ocupado) return;
  var pronto = !!ST.pdf;
  ocupado(true);
  gerarPdf().then(function(blob){
    var arq = new File([blob], nomeArquivo(), {type:"application/pdf"});
    return navigator.share({files:[arq], title:ST.titulo}).then(function(){ msg(""); }, function(e){
      if(e && e.name === "AbortError") return msg("");
      if(e && e.name === "NotAllowedError" && !pronto) return msg("PDF pronto. Toque em Compartilhar de novo para enviar.", false, 7000);
      throw e;
    });
  }).catch(function(e){ msg((e && e.message) || "Não foi possível compartilhar.", true, 6000); }).then(function(){ if(ST) ocupado(false); });
}

/* ---------- a janela ---------- */
function opcoes(lst, atual, rot){ return lst.map(function(x){ var v = Array.isArray(x) ? x[1] : x, t = Array.isArray(x) ? x[0] : x; return '<option value="' + esc(v) + '"' + (String(v) === String(atual) ? " selected" : "") + '>' + esc(t) + '</option>'; }).join(""); }
function criarUI(){
  var d = el("div", "dpv"); d.id = "dpv"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", "Visualizar impressão");
  d.innerHTML =
    '<div class="dpv-bar"><button type="button" class="dpv-x" data-dp-a="fechar" aria-label="Fechar o visualizador">' + IC.x + '</button>' +
      '<div class="dpv-tt"><b id="dpv-t"></b><span id="dpv-i">Preparando…</span></div>' +
      '<div class="dpv-acts">' + (podeCompartilhar() ? '<button type="button" class="dpv-b" data-dp-a="share">' + IC.share + '<span>Compartilhar</span></button>' : "") +
        '<button type="button" class="dpv-b" data-dp-a="pdf">' + IC.pdf + '<span>Baixar PDF</span></button>' +
        '<button type="button" class="dpv-b pri" data-dp-a="print" title="Imprimir" aria-label="Imprimir">' + IC.print + '</button></div></div>' +
    '<div class="dpv-opt">' +
      '<div class="dpv-seg" role="group" aria-label="Orientação"><button type="button" data-dp-o="paisagem">' + IC.land + 'Paisagem</button><button type="button" data-dp-o="retrato">' + IC.port + 'Retrato</button></div>' +
      '<label class="dpv-sel"><span>Papel</span><select data-dp-s="papel">' + opcoes(Object.keys(PAPEIS), ST.papel) + '</select></label>' +
      '<label class="dpv-sel"><span>Margem</span><select data-dp-s="margem">' + opcoes(MARGENS, ST.margem) + '</select></label>' +
      '<label class="dpv-sel"><span>Escala</span><select data-dp-s="escala">' + opcoes(ESCALAS, ST.escala) + '</select></label>' +
      '<div class="dpv-zm" role="group" aria-label="Zoom"><button type="button" data-dp-a="menos" aria-label="Diminuir">−</button><button type="button" data-dp-a="ajustar">Ajustar</button><button type="button" data-dp-a="mais" aria-label="Aumentar">+</button></div>' +
    '</div>' +
    '<div class="dpv-area" id="dpv-area" tabindex="0"><div class="dpv-vazio">Preparando as páginas…</div></div><div class="dpv-st" id="dpv-st" role="status" aria-live="polite"></div>';
  d.querySelector("#dpv-t").textContent = ST.titulo;
  d.addEventListener("click", function(e){
    var o = e.target.closest("[data-dp-o]");
    if(o){ trocar("orient", o.getAttribute("data-dp-o")); return; }
    var b = e.target.closest("[data-dp-a]"); if(!b) return;
    var a = b.getAttribute("data-dp-a");
    if(a === "fechar") fechar();
    else if(a === "print") imprimir();
    else if(a === "pdf") baixar();
    else if(a === "share") compartilhar();
    else if(a === "ajustar"){ ST.zoom = null; reescalar(); }
    else if(a === "mais" || a === "menos"){ if(ST.g){ ST.zoom = Math.max(.15, Math.min(3, ST.escVis * (a === "mais" ? 1.25 : .8))); reescalar(); } }
  });
  d.addEventListener("change", function(e){
    var s = e.target.getAttribute && e.target.getAttribute("data-dp-s"); if(!s) return;
    var v = e.target.value;
    if(s === "margem") v = +v; else if(s === "escala") v = v === "auto" ? "auto" : +v;
    trocar(s, v);
  });
  return d;
}
function marcarOrient(){ lista(ST.ui.querySelectorAll("[data-dp-o]")).forEach(function(b){ b.setAttribute("aria-pressed", b.getAttribute("data-dp-o") === ST.orient ? "true" : "false"); }); }
function trocar(chave, v){
  if(!ST || ST.ocupado || ST[chave] === v) return;
  ST[chave] = v; ST.zoom = null;
  if(chave !== "orient"){ PREF[chave] = v; gravarPref(); }
  marcarOrient(); refazer();
}

/* ---------- abrir / fechar ---------- */
function ori(x){ x = String(x || "").toLowerCase(); return /^(retrato|portrait|vertical)$/.test(x) ? "retrato" : "paisagem"; }
function abrir(o){
  o = o || {};
  if(ST) fechar(true);
  var raiz = fonte(o);
  if(!raiz){ aviso("Não encontrei o que imprimir nesta tela.", true); return; }
  var titulo = o.titulo || document.title || "Documento";
  var papel = PAPEIS[o.papel] ? o.papel : (PAPEIS[PREF.papel] ? PREF.papel : "A4");
  var margem = typeof o.margem === "number" ? o.margem : (typeof PREF.margem === "number" ? PREF.margem : 10);
  var escala = (typeof o.escala === "number" || o.escala === "auto") ? o.escala : (PREF.escala != null ? PREF.escala : "auto");
  ST = {titulo:titulo, subtitulo:o.subtitulo || "", arquivo:o.arquivo || "", rodape:o.rodape || "", orient:ori(o.orientacao || o.orient), papel:papel, margem:margem, escala:escala,
        raiz:null, paginas:[], g:null, f:1, zoom:null, tok:0, pdf:null, opener:o.opener || document.activeElement, ocupado:false};
  ST.ui = criarUI(); ST.area = ST.ui.querySelector("#dpv-area");
  document.body.appendChild(ST.ui); document.body.classList.add("dp-on");
  marcarOrient();
  ST.onKey = function(e){ if(e.key === "Escape" && !ST.ocupado){ e.preventDefault(); fechar(); } };
  ST.onResize = function(){ clearTimeout(ST.tr); ST.tr = setTimeout(function(){ if(ST && !ST.zoom) reescalar(); }, 120); };
  ST.onPop = function(){ if(ST){ ST.voltou = true; fechar(); } };
  document.addEventListener("keydown", ST.onKey); window.addEventListener("resize", ST.onResize); window.addEventListener("popstate", ST.onPop);
  try{ history.pushState({dp:1}, ""); ST.hist = true; }catch(x){}
  ST.ui.querySelector(".dpv-x").focus();

  /* cabeçalho + imagens em "data:" uma vez só; depois cada troca de opção só refaz as páginas */
  if(o.cabecalho !== false) raiz.insertBefore(cabecalho({titulo:titulo, subtitulo:o.subtitulo}), raiz.firstChild);
  var tok0 = ST;
  Promise.all([prepararImagens(raiz, true), fontesProntas()]).then(function(){
    if(ST !== tok0) return;
    ST.raiz = raiz; return refazer();
  });
}
function fechar(interno){
  if(!ST) return;
  var s = ST; ST = null;
  clearTimeout(s.tmsg); clearTimeout(s.tr);
  document.removeEventListener("keydown", s.onKey); window.removeEventListener("resize", s.onResize); window.removeEventListener("popstate", s.onPop);
  if(s.ui.parentNode) s.ui.parentNode.removeChild(s.ui);
  document.body.classList.remove("dp-on");
  if(s.hist && !s.voltou && !interno){ try{ history.back(); }catch(x){} }
  if(!interno && s.opener && s.opener.focus){ try{ s.opener.focus(); }catch(x){} }
}

/* ---------- botão pronto ---------- */
function botao(o){
  o = o || {};
  var a = "";
  if(o.alvo) a += ' data-dp-alvo="' + esc(o.alvo) + '"';
  if(o.fn) a += ' data-dp-fn="' + esc(o.fn) + '"';
  if(o.titulo) a += ' data-dp-titulo="' + esc(o.titulo) + '"';
  if(o.orient) a += ' data-dp-orient="' + esc(o.orient) + '"';
  if(o.papel) a += ' data-dp-papel="' + esc(o.papel) + '"';
  if(o.sub) a += ' data-dp-sub="' + esc(o.sub) + '"';
  if(o.arquivo) a += ' data-dp-arquivo="' + esc(o.arquivo) + '"';
  return '<button type="button" class="' + esc(o.classe || "btn") + ' dp-btn"' + a + ' title="Visualizar, imprimir ou gerar PDF" aria-label="Imprimir ou gerar PDF">' + IC.print.replace("<svg ", '<svg width="18" height="18" style="vertical-align:-3px;margin-right:0" ') + (o.rotulo && !/^imprimir/i.test(o.rotulo) ? " " + esc(o.rotulo) : "") + '</button>';
}
document.addEventListener("click", function(e){
  var b = e.target.closest && e.target.closest("[data-dp-alvo],[data-dp-fn]");
  if(!b || b.closest("#dpv")) return;
  e.preventDefault();
  var o = {titulo:b.getAttribute("data-dp-titulo") || "", orientacao:b.getAttribute("data-dp-orient") || "paisagem", papel:b.getAttribute("data-dp-papel") || "",
           subtitulo:b.getAttribute("data-dp-sub") || "", arquivo:b.getAttribute("data-dp-arquivo") || "", opener:b};
  var fn = b.getAttribute("data-dp-fn");
  if(fn){
    var r = typeof window[fn] === "function" ? window[fn](b) : null;
    if(!r) return;
    if(typeof r === "string") o.html = r; else for(var k in r) o[k] = r[k];
  } else o.alvo = b.getAttribute("data-dp-alvo");
  abrir(o);
});

window.DockPrint = {abrir:abrir, fechar:function(){ fechar(); }, botao:botao, versao:"1.0"};
})();
;

/* ################################ filtros.js ################################ */
/* Filtros: busca, painel de filtros recolhível, resumo dos filtros ativos e seletor Cartões/Tabela.
   Cada aba (Atracados, Previstos...) guarda os seus próprios filtros. Carrega ANTES do app.js.
   Para criar um novo filtro de lista (ex.: "Calado"), basta incluir uma linha em FMS abaixo. */

/* Filtros de múltipla escolha: k = campo da embarcação, label = nome na tela. */
var FMS = [
  {k:"cais",     label:"Berço"},
  {k:"agencia",  label:"Agência de navegação"},
  {k:"operador", label:"Operador portuário"},
  {k:"cliente",  label:"Cliente"},          /* só aparece para quem entrou: o público não recebe o cliente */
  {k:"carga",    label:"Produto"},
  {k:"caract",   label:"Característica"},
  {k:"origem",   label:"Procedência / destino"},
  {k:"anterior", label:"Porto anterior"},
  {k:"proximo",  label:"Próximo porto"}
];
var FMODS  = [["","Todos"],["IMPORTAÇÃO","Importação"],["EXPORTAÇÃO","Exportação"],["_SEM","Sem carga"]];
var FDATE  = {todas:"chegada", rascunhos:"chegada", atracados:"chegada", previstos:"chegada", fundeados:"chegada", desatracados:"saida"};
var FDLAB  = {todas:"Chegada ou atracação", rascunhos:"Previsão de chegada", atracados:"Atracação", previstos:"Previsão de chegada", fundeados:"Chegada confirmada", desatracados:"Saída"};
/* atalhos de período: [rótulo, dias a partir de hoje (início), dias a partir de hoje (fim)] — "mes" = mês atual */
var FPRE = {
  todas:       [["Hoje",0,0],["Próx. 48 horas",0,2],["Próx. 7 dias",0,7],["Últimos 7 dias",-7,0]],
  desatracados:[["Últimos 7 dias",-7,0],["Últimos 30 dias",-30,0],["Últimos 90 dias",-90,0],["Este mês","mes"]],
  atracados:   [["Hoje",0,0],["Últimos 7 dias",-7,0],["Últimos 30 dias",-30,0]],
  previstos:   [["Hoje",0,0],["Próx. 48 horas",0,2],["Próx. 7 dias",0,7],["Próx. 30 dias",0,30]],
  fundeados:   [["Hoje",0,0],["Últimos 7 dias",-7,0]],
  rascunhos:   [["Hoje",0,0],["Próx. 48 horas",0,2],["Próx. 7 dias",0,7],["Próx. 30 dias",0,30]]
};
var FSORT = [["","Padrão"],["data-desc","Data: mais recente"],["data-asc","Data: mais antiga"],["navio","Embarcação (A–Z)"],["cais","Berço"],["ton","Maior tonelagem"]];

function fnew(){ var f = {mod:"", from:"", to:"", cmin:"", cmax:"", sort:""}; FMS.forEach(function(m){ f[m.k] = []; }); return f; }
function fget(id){ id = id || state.tab; state.f = state.f || {}; return state.f[id] || (state.f[id] = fnew()); }
function fkey(v){ return String(v).trim().toUpperCase(); }
function iso(d){ return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate()); }
function pdate(v, fim){ var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v); return m ? new Date(+m[1], +m[2]-1, +m[3], fim?23:0, fim?59:0, fim?59:0) : null; }
function brd(v){ var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v||""); return m ? m[3]+"/"+m[2]+"/"+m[1] : ""; }
function fpre(p){   /* [de, ate] em AAAA-MM-DD */
  var h = new Date();
  if(p[1] === "mes") return [iso(new Date(h.getFullYear(), h.getMonth(), 1)), iso(new Date(h.getFullYear(), h.getMonth()+1, 0))];
  return [iso(new Date(h.getFullYear(), h.getMonth(), h.getDate()+p[1])), iso(new Date(h.getFullYear(), h.getMonth(), h.getDate()+p[2]))];
}

/* valores de um campo numa embarcação (sempre uma lista; o cais "0 E 1" vale para os dois cais) */
function fvals(s, k){
  if(k === "cais"){ var ks = caisKeys(s.cais); return ks.length ? ks : (s.cais ? [s.cais] : []); }
  function dist(f){ var o = [], seen = {}; linhasDe(s).forEach(function(l){ var v = String(f(l) || "").trim(), c = v.toUpperCase(); if(v && !seen[c]){ seen[c] = 1; o.push(v); } }); return o; }
  if(k === "carga"){
    if(s.tipo) return [cap(String(s.tipo))];
    return dist(function(l){ return cap(String(l.p)); });
  }
  if(k === "operador"){ var ops = opsDe(s); return ops.length ? ops : (s.operador ? [s.operador] : []); }   /* um por produto */
  if(k === "cliente") return dist(function(l){ return l.cli; });
  if(k === "origem"){ var ods = dist(function(l){ return l.od; }); return ods.length ? ods : (s.origem ? [s.origem] : []); }
  if(k === "caract"){ var cs = []; linhasDe(s).forEach(function(l){ l.e.forEach(function(i){ var n = EMBS[i][0] + " (" + EMBS[i][1] + ")"; if(cs.indexOf(n) < 0) cs.push(n); }); }); return cs; }
  return s[k] ? [s[k]] : [];
}
function caisN(l){ var k = caisKeys(l)[0]; return k === undefined ? 99999 : BERCOS.indexOf(k); }   /* 00-TA vale 0 (primeiro); 1 a 9 em ordem; o que não for berço vai para o fim */
function fopts(id, k){
  var m = {}, out = [];
  listOf(id).forEach(function(s){
    fvals(s, k).forEach(function(v){ var key = fkey(v); if(!m[key]){ m[key] = {key:key, label:v, n:0}; out.push(m[key]); } m[key].n++; });
  });
  out.sort(k === "cais" ? function(a, b){ return caisN(a.label) - caisN(b.label) || a.label.localeCompare(b.label); }
                        : function(a, b){ return a.label.localeCompare(b.label, "pt-BR"); });
  return out;
}

function matches(s){
  var id = state.tab, f = fget(id);
  if(f.mod){ if(f.mod === "_SEM"){ if(!s.tipo) return false; } else if(String(s.mod || "").indexOf(f.mod) < 0) return false; }   /* embarcação com descarga e embarque aparece nos dois filtros */
  for(var i = 0; i < FMS.length; i++){
    var k = FMS[i].k;
    if(f[k].length && !fvals(s, k).some(function(v){ return f[k].indexOf(fkey(v)) >= 0; })) return false;
  }
  if(f.from || f.to){
    var d = parseDate(s[FDATE[id]]); if(!d) return false;
    if(f.from && d < pdate(f.from)) return false;
    if(f.to && d > pdate(f.to, true)) return false;
  }
  if(f.cmin !== "" || f.cmax !== ""){
    var c = toNum(s.comp); if(!c) return false;
    if(f.cmin !== "" && c < toNum(f.cmin)) return false;
    if(f.cmax !== "" && c > toNum(f.cmax)) return false;
  }
  if(state.q){
    var hay = [s.navio, s.carga, s.agencia, s.operador, s.origem, s.tipo, s.cais, s.cbo, s.imo, s.anterior, s.proximo, linhasDe(s).map(function(l){ return l.cli + " " + l.op + " " + l.od; }).join(" ")].join(" ").toLowerCase();
    if(hay.indexOf(state.q) < 0) return false;
  }
  return true;
}
function fsort(items){
  var f = fget(), t = f.sort || (state.tab === "desatracados" ? "data-desc" : ""); if(!t) return items;   /* histórico: as saídas mais recentes primeiro */
  var campo = FDATE[state.tab];
  function dd(s){ var d = parseDate(s[campo]); return d ? +d : null; }
  var cmp = {
    "navio": function(a, b){ return a.navio.localeCompare(b.navio, "pt-BR"); },
    "cais":  function(a, b){ return caisN(String(a.cais).toUpperCase()) - caisN(String(b.cais).toUpperCase()) || a.navio.localeCompare(b.navio, "pt-BR"); },
    "ton":   function(a, b){ return (b.mov || b.prev || 0) - (a.mov || a.prev || 0); },
    "data-asc":  function(a, b){ var x = dd(a), y = dd(b); return x === null ? 1 : y === null ? -1 : x - y; },
    "data-desc": function(a, b){ var x = dd(a), y = dd(b); return x === null ? 1 : y === null ? -1 : y - x; }
  }[t];
  return cmp ? items.slice().sort(cmp) : items;
}

/* ---------- painel ---------- */
function renderFilters(force){
  var P = document.getElementById("fpanel"), id = state.tab;
  var busy = P.contains(document.activeElement) || P.querySelector(".ms-p:not([hidden])");
  if(!force && busy && P.getAttribute("data-tab") === id){ renderFsum(); return; }
  var f = fget(id), h = "";

  h += '<div class="ff w2"><span class="fl">Operação</span><div class="seg" role="group" aria-label="Operação">' +
    FMODS.map(function(m){ return '<button type="button" data-mod="'+esc(m[0])+'" aria-pressed="'+(f.mod===m[0])+'">'+m[1]+'</button>'; }).join("") + '</div></div>';

  h += '<div class="ff w2"><span class="fl">Período · '+FDLAB[id]+'</span>' +
    '<div class="dr"><input type="date" data-d="from" value="'+esc(f.from)+'" aria-label="De"><span>até</span><input type="date" data-d="to" value="'+esc(f.to)+'" aria-label="Até"></div>' +
    '<div class="pre">' + (FPRE[id]||[]).map(function(p){ var r = fpre(p); return '<button type="button" data-pre data-from="'+r[0]+'" data-to="'+r[1]+'" aria-pressed="'+(f.from===r[0]&&f.to===r[1])+'">'+p[0]+'</button>'; }).join("") + '</div></div>';

  FMS.forEach(function(m){
    var opts = fopts(id, m.k); if(!opts.length) return;
    h += '<div class="ff" data-ms="'+m.k+'"><span class="fl">'+m.label+'</span><div class="ms">' +
      '<button type="button" class="ms-b" aria-haspopup="true" aria-expanded="false"><span class="ms-t"></span>' +
        '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>' +
      '<div class="ms-p" hidden>' + (opts.length > 7 ? '<input class="ms-s" type="search" placeholder="Buscar…" aria-label="Buscar em '+m.label+'">' : '') +
        '<div class="ms-l">' + opts.map(function(o){
          return '<label class="ms-o"><input type="checkbox" value="'+esc(o.key)+'"'+(f[m.k].indexOf(o.key)>=0?' checked':'')+'><span>'+(m.k==="cais"?"Berço ":"")+esc(o.label)+'</span><em>'+o.n+'</em></label>';
        }).join("") + '</div>' +
        '<div class="ms-f"><button type="button" data-clear>Limpar seleção</button></div></div></div></div>';
  });

  h += '<div class="ff"><span class="fl">Comprimento (em metros)</span><div class="dr"><input type="number" inputmode="numeric" min="0" placeholder="mín." data-c="cmin" value="'+esc(f.cmin)+'" aria-label="Comprimento mínimo"><span>a</span><input type="number" inputmode="numeric" min="0" placeholder="máx." data-c="cmax" value="'+esc(f.cmax)+'" aria-label="Comprimento máximo"></div></div>';

  h += '<div class="ff"><span class="fl">Ordenar por</span><select data-sort aria-label="Ordenar por">' +
    FSORT.map(function(o){ return '<option value="'+o[0]+'"'+(f.sort===o[0]?' selected':'')+'>'+o[1]+'</option>'; }).join("") + '</select></div>';

  h += '<div class="ff wall fprint"><button type="button" class="btn-print" data-print title="Imprimir a relação filtrada" aria-label="Imprimir a relação filtrada">' + ICO_PRINT + '<span class="bp-t"><span id="fp-n"></span></span></button>' +
    '<small>Imprime apenas as embarcações que estão na tela agora, na aba <b>' + esc(rotuloAba(id)) + '</b>, com os filtros e a busca aplicados.</small></div>';

  if(P._h !== h || force){ P.innerHTML = h; P._h = h; }
  P.setAttribute("data-tab", id);
  P.hidden = !state.fopen;
  document.body.setAttribute("data-aba", id);   /* o CSS do celular usa a aba ativa para mostrar o Filtrar só em Atracadas */
  var bf = document.getElementById("btn-filtros"); bf.setAttribute("aria-expanded", String(!!state.fopen)); bf.classList.toggle("on", !!state.fopen);
  syncLabels(); renderFsum();
}
function syncLabels(){
  var f = fget();
  FMS.forEach(function(m){
    var box = document.querySelector('#fpanel [data-ms="'+m.k+'"]'); if(!box) return;
    var sel = f[m.k], t = box.querySelector(".ms-t"), b = box.querySelector(".ms-b");
    var lab = "Todos";
    if(sel.length === 1){ var o = fopts(state.tab, m.k).filter(function(x){ return x.key === sel[0]; })[0]; lab = (m.k==="cais"?"Berço ":"") + (o ? o.label : sel[0]); }
    else if(sel.length > 1) lab = sel.length + " selecionados";
    t.textContent = lab; b.classList.toggle("has", sel.length > 0);
  });
  Array.prototype.forEach.call(document.querySelectorAll("#fpanel [data-pre]"), function(b){
    b.setAttribute("aria-pressed", String(b.getAttribute("data-from") === f.from && b.getAttribute("data-to") === f.to));
  });
}
function fchips(){
  var id = state.tab, f = fget(id), out = [];
  if(f.mod) out.push(["mod", FMODS.filter(function(m){ return m[0] === f.mod; })[0][1]]);
  FMS.forEach(function(m){
    var opts = fopts(id, m.k);
    f[m.k].forEach(function(key){ var o = opts.filter(function(x){ return x.key === key; })[0]; out.push([m.k+"|"+key, m.label.split(" ")[0]+": "+(o ? o.label : key)]); });
  });
  if(f.from || f.to) out.push(["date", FDLAB[id]+": "+(f.from ? brd(f.from) : "…")+" – "+(f.to ? brd(f.to) : "…")]);
  if(f.cmin !== "" || f.cmax !== "") out.push(["comp", "Compr.: "+(f.cmin !== "" ? f.cmin : "…")+" – "+(f.cmax !== "" ? f.cmax : "…")+" m"]);
  return out;
}
function renderFsum(){
  var box = document.getElementById("fsum"), chips = fchips(), n = state.n;
  var badge = document.getElementById("f-badge");
  var nb = chips.filter(function(c, i){ return i === chips.findIndex(function(x){ return x[0].split("|")[0] === c[0].split("|")[0]; }); }).length;
  badge.hidden = !nb; badge.textContent = nb;
  var pn = document.getElementById("fp-n"); if(pn) pn.textContent = n ? "(" + n[0] + ")" : "";
  var h = "";
  if(n) h += '<span class="fcount"><b>'+n[0]+'</b>'+(n[0] !== n[1] ? ' de '+n[1] : '')+' embarcaç'+(n[0] === 1 && n[0] === n[1] ? 'ão' : 'ões')+'</span>';
  chips.forEach(function(c){ h += '<span class="fchip">'+esc(c[1])+'<button type="button" data-rm="'+esc(c[0])+'" aria-label="Remover filtro '+esc(c[1])+'">×</button></span>'; });
  if(chips.length || state.q) h += '<button class="fclear" type="button" data-clearall>Limpar tudo</button>';
  box.innerHTML = h;
}
function syncView(){
  Array.prototype.forEach.call(document.querySelectorAll("#viewsw [data-v]"), function(b){ b.setAttribute("aria-pressed", String(b.getAttribute("data-v") === viewOf(state.tab))); });
}
function fApply(){ renderPanel(); syncLabels(); }
function closeMs(){
  Array.prototype.forEach.call(document.querySelectorAll("#fpanel .ms-p"), function(p){ p.hidden = true; });
  Array.prototype.forEach.call(document.querySelectorAll("#fpanel .ms-b"), function(b){ b.setAttribute("aria-expanded", "false"); });
}

/* ---------- impressão da relação filtrada ---------- */
var ICO_PRINT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z" fill="#fff"/></svg>';
function rotuloAba(id){ var t = todasAbas().filter(function(x){ return x.id === id; })[0]; return t ? t.label : id; }
function agoraBR(){ var d = new Date(); return p2(d.getDate())+"/"+p2(d.getMonth()+1)+"/"+d.getFullYear()+" "+p2(d.getHours())+":"+p2(d.getMinutes()); }
function tabelaImpressao(id, items){
  var cols = COLS_TAB[id];
  var h = '<table class="pt"><thead><tr><th class="pn">Nº</th>' + cols.map(function(c){ return '<th>' + esc(c[1]) + '</th>'; }).join("") + '</tr></thead><tbody>';
  items.forEach(function(s, i){
    h += '<tr><td class="pn">' + (i + 1) + '</td>' + cols.map(function(c){
      var v = valorCol(s, c[0]);
      if(c[2] === "d") v = String(v || "").slice(0, 16);
      else if(c[2] === "n") v = (v || v === 0) ? num(v) : "";
      var k = [];
      if(c[0] === "navio") k.push("nv"); else if(c[2] === "n") k.push("r");
      if(/^(cbo|imo|comp|calado|cais)$/.test(c[0]) || c[2] === "d") k.push("nw");
      return '<td' + (k.length ? ' class="' + k.join(" ") + '"' : '') + '>' + (v === "" || v == null ? "—" : esc(v)) + '</td>';
    }).join("") + '</tr>';
  });
  return h + '</tbody></table>';
}
function imprimirRelacao(semFiltro){   /* semFiltro: imprime a aba inteira, sem filtros nem busca (botão de imprimir do topo fora de Atracadas) */
  var id = state.tab, all = listOf(id), items = fsort(semFiltro ? all.slice() : all.filter(matches)), f = fget(id);
  if(!items.length){ var m = "Não há embarcações para imprimir com esses filtros."; if(typeof toast === "function") toast(m, true); else alert(m); return; }
  var chips = semFiltro ? [] : fchips().map(function(c){ return c[1]; });
  if(state.q && !semFiltro) chips.push("Busca: “" + state.q + "”");
  var ord = FSORT.filter(function(o){ return o[0] && o[0] === f.sort; })[0];
  var filtros = chips.length ? chips.map(function(c){ return '<span class="pf">' + esc(c) + '</span>'; }).join("") : '<span class="pf-0">nenhum — lista completa</span>';
  var atual = (document.getElementById("stamp") || {}).textContent;
  var h = '<div class="ph"><div class="phl"><img class="lg-nome" src="'+logoPorto("azul")+'" alt="'+esc(PORTO.nome)+'"></div><div class="pht"><h1>' + nomeModulo() + ' — ' + esc(rotuloAba(id)) + '</h1>' +
    '<p>MEP — Movimentação de embarcações no '+PORTO.nome+'</p></div>' +
    '<div class="phd">Impresso em <b>' + agoraBR() + '</b>' + (atual && atual !== "—" ? '<br>Dados atualizados em <b>' + esc(atual) + '</b>' : '') + '</div></div>' +
    '<div class="pm"><div><b>Relação impressa:</b> ' + items.length + (items.length !== all.length ? ' de ' + all.length : '') + ' embarcaç' + (items.length === 1 ? 'ão' : 'ões') + ' · aba ' + esc(rotuloAba(id)) + (ord ? ' · ordenação: ' + esc(ord[1]) : '') + '</div>' +
    '<div><b>Filtros aplicados:</b> ' + filtros + '</div>' +
    (id === "rascunhos" ? '<div class="pw">Documento interno: rascunhos ainda não publicados no MEP.</div>' : '') + '</div>' +
    tabelaImpressao(id, items) +
    (legendaEmb(items).length ? '<div class="pleg"><b>Legendas</b>' + legendaLista(legendaEmb(items)) + '</div>' : '') +
    '<div class="pfoot">' + esc(CONFIG.endereco || "") + ' · Telefone: ' + esc(CONFIG.telefones || "") + ' · ' + esc(CONFIG.setor || "") + '</div>';
  /* visualizador do sistema (js/impressao.js): folhas em paisagem, quebra de página, imprimir / PDF / compartilhar */
  if(window.DockPrint){
    DockPrint.abrir({titulo:nomeModulo() + " — " + rotuloAba(id), arquivo:"lineup-" + id, orientacao:"paisagem", html:h, cabecalho:false, subtitulo:""});
    return;
  }
  var pa = document.getElementById("print-area"); pa.innerHTML = h;
  /* paisagem: tira qualquer @page antigo (ex.: da ficha, em retrato) e usa "size: landscape", a forma que o Chrome do Android reconhece */
  Array.prototype.forEach.call(document.querySelectorAll("style#print-page"), function(x){ x.parentNode.removeChild(x); });
  var st = document.createElement("style"); st.id = "print-page"; st.textContent = "@page{size:landscape;margin:9mm 8mm}@media print{@page{size:landscape;margin:9mm 8mm}}"; document.head.appendChild(st);
  document.body.classList.add("printing");
  function fim(){ window.removeEventListener("afterprint", fim); document.body.classList.remove("printing"); pa.innerHTML = ""; if(st.parentNode) st.parentNode.removeChild(st); }
  window.addEventListener("afterprint", fim);
  setTimeout(function(){ window.print(); }, 60);
}

/* ---------- eventos ---------- */
(function(){
  var P = document.getElementById("fpanel");

  document.getElementById("btn-filtros").addEventListener("click", function(){
    state.fopen = !state.fopen; closeMs(); renderFilters(true);
    if(state.fopen) P.scrollIntoView({block:"nearest", behavior:"smooth"});
  });
  document.getElementById("btn-print-aba").addEventListener("click", function(){ imprimirRelacao(); });
  document.getElementById("panel").addEventListener("click", function(e){
    if(!e.target.closest("[data-mais]")) return;
    state.lote += LOTE; renderPanel();
  });
  document.getElementById("viewsw").addEventListener("click", function(e){
    var b = e.target.closest("[data-v]"); if(!b) return;
    state.views = state.views || {}; state.views[state.tab] = b.getAttribute("data-v"); renderPanel();
  });

  P.addEventListener("click", function(e){
    var t = e.target, f = fget(), x;
    if((x = t.closest("[data-mod]"))){
      f.mod = x.getAttribute("data-mod");
      Array.prototype.forEach.call(x.parentNode.children, function(b){ b.setAttribute("aria-pressed", String(b === x)); });
      fApply(); return;
    }
    if((x = t.closest("[data-pre]"))){
      var on = x.getAttribute("aria-pressed") === "true";
      f.from = on ? "" : x.getAttribute("data-from"); f.to = on ? "" : x.getAttribute("data-to");
      P.querySelector('[data-d="from"]').value = f.from; P.querySelector('[data-d="to"]').value = f.to;
      fApply(); return;
    }
    if((x = t.closest(".ms-b"))){
      var pop = x.parentNode.querySelector(".ms-p"), abrir = pop.hidden;
      closeMs();
      if(abrir){ pop.hidden = false; x.setAttribute("aria-expanded", "true"); var si = pop.querySelector(".ms-s"); if(si) si.focus(); }
      return;
    }
    if(t.closest("[data-print]")){ imprimirRelacao(); return; }
    if((x = t.closest("[data-clear]"))){
      var box = x.closest("[data-ms]"); f[box.getAttribute("data-ms")] = [];
      Array.prototype.forEach.call(box.querySelectorAll("input[type=checkbox]"), function(c){ c.checked = false; });
      fApply();
    }
  });
  P.addEventListener("change", function(e){
    var t = e.target, f = fget();
    if(t.matches(".ms-o input")){
      var k = t.closest("[data-ms]").getAttribute("data-ms"), i = f[k].indexOf(t.value);
      if(t.checked && i < 0) f[k].push(t.value);
      if(!t.checked && i >= 0) f[k].splice(i, 1);
      fApply();
    } else if(t.matches("[data-d]")){ f[t.getAttribute("data-d")] = t.value; fApply(); }
    else if(t.matches("[data-sort]")){ f.sort = t.value; fApply(); }
  });
  P.addEventListener("input", function(e){
    var t = e.target, f = fget();
    if(t.matches("[data-c]")){ f[t.getAttribute("data-c")] = t.value; fApply(); }
    else if(t.matches(".ms-s")){
      var q = t.value.trim().toLowerCase();
      Array.prototype.forEach.call(t.parentNode.querySelectorAll(".ms-o"), function(o){ o.hidden = q && o.textContent.toLowerCase().indexOf(q) < 0; });
    }
  });

  document.addEventListener("click", function(e){
    if(!e.target.closest(".ms")) closeMs();
    var rm = e.target.closest("[data-rm]");
    if(rm){
      var f = fget(), v = rm.getAttribute("data-rm"), p = v.split("|");
      if(v === "mod") f.mod = "";
      else if(v === "date"){ f.from = ""; f.to = ""; }
      else if(v === "comp"){ f.cmin = ""; f.cmax = ""; }
      else { var i = f[p[0]].indexOf(p.slice(1).join("|")); if(i >= 0) f[p[0]].splice(i, 1); }
      renderFilters(true); renderPanel(); return;
    }
    if(e.target.closest("[data-clearall]")){
      var id = state.tab, keep = fget(id).sort; state.f[id] = fnew(); state.f[id].sort = keep;
      state.q = ""; document.getElementById("q").value = "";
      renderFilters(true); renderPanel();
    }
  });
  document.addEventListener("keydown", function(e){ if(e.key === "Escape") closeMs(); });
})();
;

/* ################################ ficha.js ################################ */
/* Ficha "Manobras de Acostagem" para imprimir (uma por folha A4, na metade de cima), já preenchida com os dados da embarcação.
   O que ainda não foi registrado fica em branco para o coordenador preencher à mão.
   Carrega depois do edit.js e do filtros.js (usa dlg, sitKey, esc, parseDate, cargaAbrev, num, p2, agoraBR). */

function fchM(x){   /* metros: 189.98 -> "189,98"; 169 -> "169"; vazio -> "" */
  var n = Number(String(x == null ? "" : x).replace(",", "."));
  return n > 0 ? String(+n.toFixed(2)).replace(".", ",") : "";
}
function fchPes(x){ var n = Number(String(x == null ? "" : x).replace(",", ".")); return n > 0 ? Math.round(n * 3.28084) + "'" : ""; }
function fchHora(v){ var m = /(\d{1,2}):(\d{2})/.exec(String(v == null ? "" : v)); return m ? p2(+m[1]) + ":" + m[2] : ""; }   /* só se o registro tem hora; data sem hora fica em branco */
function fchData(v){ var d = parseDate(v); return d ? p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + "/" + d.getFullYear() : ""; }

/* Croqui da amarração (vista de cima): embarcação, lançantes/traveses/springs, defensas, cabeços numerados e cais.
   O bordo (Boreste/Bombordo) define para que lado fica a proa: com o lado do cais em Boreste a proa aponta para a direita,
   com Bombordo para a esquerda. Sem bordo registrado, a embarcação é desenhada sem marcar proa/popa. */
function fchCroqui(cabecos, bordo, berco){
  var vistos = {}, nums = (String(cabecos || "").match(/\d+/g) || []).map(function(x){ return parseInt(x, 10); }).filter(function(x){ if(x < 1 || vistos[x]) return false; vistos[x] = 1; return true; })
    .sort(function(a, b){ return a - b; }).slice(0, 12).map(String);
  var n = Math.max(4, nums.length), i, W = 400, H = 144;
  var bb = String(bordo || "").toLowerCase();
  var cn = berco && typeof caisNomeDe === "function" ? caisNomeDe(berco) : "";   /* nome do cais (pai) a que o berço pertence, se cadastrado */
  var flip = bb.indexOf("bomb") === 0, sabe = flip || bb.indexOf("bore") === 0;
  function X(x){ return flip ? W - x : x; }
  var YQ = 102, YF = 86, YC = 112;                      /* borda do cais, costado da embarcação (lado do cais), centro dos cabeços */
  var cx = [], fx = [];
  for(i = 0; i < n; i++) fx.push(X(96 + i * (190 / (n - 1))));
  fx.sort(function(a, b){ return a - b; });             /* da esquerda para a direita, na mesma ordem dos cabeços (também com a embarcação espelhada) */
  for(i = 0; i < n; i++) cx.push(fx[i] + (i / (n - 1) * 2 - 1) * 38);   /* pontas abertas (lançantes), meio reto (traveses) */
  var navy = CORES.cor(25), rot = 'font-family="Arial,Helvetica,sans-serif"', g = "";
  g += '<defs>' +
    '<linearGradient id="fcAgua" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + CORES.cor(98) + '"/><stop offset="1" stop-color="' + CORES.cor(91) + '"/></linearGradient>' +
    '<linearGradient id="fcCasco" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="' + CORES.cor(87) + '"/></linearGradient>' +
    '<linearGradient id="fcCais" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + CORES.cor(93) + '"/><stop offset="1" stop-color="' + CORES.cor(85) + '"/></linearGradient>' +
    '<pattern id="fcHat" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="' + CORES.cor(77) + '" stroke-width=".6"/></pattern>' +
    '</defs>';
  /* água, com ondas discretas longe dos textos */
  g += '<rect x="0" y="0" width="' + W + '" height="' + YQ + '" fill="url(#fcAgua)"/>';
  var ondas = [[150, 14], [226, 20], [330, 12], [20, 62], [372, 66], [18, 92], [196, 95], [350, 94]];
  for(i = 0; i < ondas.length; i++)
    g += '<path d="M' + ondas[i][0] + ' ' + ondas[i][1] + ' q4 -3 8 0 t8 0 t8 0" fill="none" stroke="' + CORES.cor(81) + '" stroke-width=".8" stroke-linecap="round"/>';
  /* cais: concreto hachurado, friso azul e defensas de borracha */
  g += '<rect x="0" y="' + YQ + '" width="' + W + '" height="' + (H - YQ) + '" fill="url(#fcCais)"/><rect x="0" y="' + YQ + '" width="' + W + '" height="' + (H - YQ) + '" fill="url(#fcHat)" opacity=".55"/>' +
       '<rect x="0" y="' + (YQ - 1) + '" width="' + W + '" height="3.2" fill="' + navy + '"/>';
  for(i = 0; i < 9; i++){
    var dx = 20 + i * 44;
    g += '<rect x="' + dx + '" y="' + (YQ - 6.5) + '" width="12" height="5.6" rx="1.8" fill="' + CORES.cor(23) + '"/><rect x="' + (dx + 1.8) + '" y="' + (YQ - 5.3) + '" width="8.4" height="1.3" rx=".65" fill="' + CORES.cor(51) + '"/>';
  }
  /* embarcação: desenhada com a proa à direita e depois escalada/espelhada conforme o bordo */
  var s = '';
  s += '<path d="M74 42 H262 C300 42 328 56 350 72 C328 88 300 102 262 102 H74 Q62 102 62 90 V54 Q62 42 74 42 Z" fill="url(#fcCasco)" stroke="' + navy + '" stroke-width="1.8" stroke-linejoin="round"/>';
  s += '<path d="M80 48.5 H260 C294 48.5 318 60 336 72 C318 84 294 95.5 260 95.5 H80 Q70 95.5 70 89 V55 Q70 48.5 80 48.5 Z" fill="none" stroke="' + CORES.cor(66) + '" stroke-width=".8"/>';
  s += '<rect x="86" y="50.5" width="40" height="43" rx="3" fill="' + CORES.cor(95) + '" stroke="' + navy + '" stroke-width="1.1"/>' +
       '<rect x="92" y="56" width="28" height="32" rx="2" fill="#fff" stroke="' + navy + '" stroke-width="1"/>' +
       '<path d="M96 62 H116 M96 67 H116 M96 72 H116" stroke="' + CORES.cor(71) + '" stroke-width=".8"/>' +
       '<circle cx="106" cy="80" r="4.6" fill="#fff" stroke="' + navy + '" stroke-width="1"/><circle cx="106" cy="80" r="1.8" fill="' + navy + '"/>';
  for(i = 0; i < 4; i++){
    var hx = 140 + i * 29;
    s += '<rect x="' + hx + '" y="56" width="23" height="32" rx="1.8" fill="#fff" stroke="' + CORES.cor(48) + '" stroke-width="1"/>' +
         '<path d="M' + (hx + 7.7) + ' 56 V88 M' + (hx + 15.3) + ' 56 V88" stroke="' + CORES.cor(77) + '" stroke-width=".7"/>' +
         '<rect x="' + (hx + 1.6) + '" y="57.6" width="19.8" height="28.8" rx="1" fill="none" stroke="' + CORES.cor(84) + '" stroke-width=".6"/>';
  }
  for(i = 0; i < 3; i++) s += '<circle cx="' + (166.2 + i * 29) + '" cy="91.6" r="1.9" fill="#fff" stroke="' + navy + '" stroke-width=".9"/>';
  s += '<circle cx="296" cy="66" r="3.6" fill="#fff" stroke="' + navy + '" stroke-width="1"/><circle cx="296" cy="66" r="1.2" fill="' + navy + '"/>' +
       '<circle cx="296" cy="78" r="3.6" fill="#fff" stroke="' + navy + '" stroke-width="1"/><circle cx="296" cy="78" r="1.2" fill="' + navy + '"/>' +
       '<path d="M306 72 H330" stroke="' + CORES.cor(71) + '" stroke-width=".8" stroke-dasharray="2 2"/>';
  /* escala 0,9 e centro da embarcação em x=200, linha d'água central em y=59 */
  var tf = 'translate(14.6 -5.8) scale(.9)';
  g += '<g transform="' + (flip ? 'translate(' + W + ' 0) scale(-1 1) ' : '') + tf + '">' + s + '</g>';
  /* amarras: lançantes e traveses (cheias), springs (tracejadas) */
  var L = '';
  for(i = 0; i < n; i++)
    L += '<line x1="' + fx[i].toFixed(1) + '" y1="' + YF + '" x2="' + cx[i].toFixed(1) + '" y2="' + (YC - 1) + '" stroke="' + navy + '" stroke-width="1.2" stroke-linecap="round"/>';
  if(n >= 4){
    L += '<line x1="' + fx[1].toFixed(1) + '" y1="' + YF + '" x2="' + cx[2].toFixed(1) + '" y2="' + (YC - 1) + '" stroke="' + CORES.cor(46) + '" stroke-width="1.05" stroke-dasharray="3.4 2.4" stroke-linecap="round"/>' +
         '<line x1="' + fx[n - 2].toFixed(1) + '" y1="' + YF + '" x2="' + cx[n - 3].toFixed(1) + '" y2="' + (YC - 1) + '" stroke="' + CORES.cor(46) + '" stroke-width="1.05" stroke-dasharray="3.4 2.4" stroke-linecap="round"/>';
  }
  for(i = 0; i < n; i++) L += '<rect x="' + (fx[i] - 2.3).toFixed(1) + '" y="' + (YF - 2.3) + '" width="4.6" height="4.6" rx="1.1" fill="#fff" stroke="' + navy + '" stroke-width="1.1"/>';
  g += L;
  /* cabeços numerados (caixinha tracejada em branco quando o número ainda não foi registrado) */
  for(i = 0; i < n; i++){
    var x = cx[i].toFixed(1);
    g += '<circle cx="' + x + '" cy="' + YC + '" r="5.8" fill="#fff" stroke="' + navy + '" stroke-width="1.7"/>' +
         '<circle cx="' + x + '" cy="' + YC + '" r="2.3" fill="' + navy + '"/>' +
         '<rect x="' + (cx[i] - 10.5).toFixed(1) + '" y="123" width="21" height="11" rx="2.8" fill="#fff" stroke="' + (nums[i] ? navy : CORES.cor(66)) + '" stroke-width="' + (nums[i] ? 1.1 : .8) + '"' + (nums[i] ? '' : ' stroke-dasharray="2 1.6"') + '/>' +
         (nums[i] ? '<text x="' + x + '" y="131.2" text-anchor="middle" ' + rot + ' font-size="9.4" font-weight="700" fill="' + CORES.cor(18) + '">' + esc(nums[i]) + '</text>' : '');
  }
  /* rótulos: proa/popa só quando o bordo é conhecido; o lado do cais vai na faixa do cais */
  if(sabe){
    g += '<text x="' + X(100).toFixed(1) + '" y="26" text-anchor="middle" ' + rot + ' font-size="7.2" font-weight="700" letter-spacing="1.8" fill="' + navy + '">POPA</text>' +
         '<text x="' + X(290).toFixed(1) + '" y="26" text-anchor="middle" ' + rot + ' font-size="7.2" font-weight="700" letter-spacing="1.8" fill="' + navy + '">PROA</text>' +
         '<path d="M' + X(311).toFixed(1) + ' 22.8 l' + (flip ? '-' : '') + '8 -3.6 v7.2 z" fill="' + navy + '"/>';
  }
  g += '<text x="8" y="141" ' + rot + ' font-size="6.2" font-weight="700" letter-spacing="1.5" fill="' + CORES.cor(42) + '">CAIS' + (cn ? ' ' + esc(cn.toUpperCase()) : '') + (berco ? ' · BERÇO ' + esc(String(berco).toUpperCase()) : '') + (sabe ? ' · ' + (flip ? 'BOMBORDO' : 'BORESTE') + ' AO CAIS' : '') + '</text>';
  g += '<text x="392" y="141" text-anchor="end" ' + rot + ' font-size="5.6" font-weight="700" letter-spacing="1" fill="' + CORES.cor(42) + '">CABEÇOS</text>';
  g += '<g ' + rot + ' font-size="5.8" fill="' + CORES.cor(42) + '" font-weight="700" letter-spacing=".5">' +
       '<line x1="8" y1="11" x2="26" y2="11" stroke="' + navy + '" stroke-width="1.2"/><text x="31" y="13">LANÇANTES / TRAVESES</text>' +
       '<line x1="8" y1="21" x2="26" y2="21" stroke="' + CORES.cor(46) + '" stroke-width="1.05" stroke-dasharray="3.4 2.4"/><text x="31" y="23">SPRINGS</text></g>';
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" aria-label="Croqui da amarração" preserveAspectRatio="xMidYMid meet">' + g + '</svg>';
}

function fchHtml(r, tipo, sit){
  var des = tipo === "desatracacao", p = des ? "d_" : "";
  /* cada ficha é um documento: a de atracação usa a data e hora da ATRACAÇÃO; a de desatracação, a da DESATRACAÇÃO (saída) */
  var fonte = des ? r.saida : ((sit === "atracados" || sit === "desatracados") ? (r.chegada || r.previsao_atracacao) : (r.previsao_atracacao || r.chegada));
  var data = fchData(fonte), hora = fchHora(fonte);
  var carga = r.carga ? cargaParse(r.carga).map(function(x){ return cargaRotulos(x).join(" + "); }).join(" / ") : (r.operacao || "");   /* só os nomes dos produtos, sem quantidades */
  /* a ficha de desatracação traz os mesmos dados da atracação (bordo, cabeços, prático, rebocadores) quando a saída ainda não tem os seus */
  function dv(k){ var x = r[p + k]; return (x == null || String(x).trim() === "") && des && /^(bordo|cabecos|pratico|rebocadores)$/.test(k) ? r[k] : x; }
  var cal = {proa: r[p + "calado_proa"], popa: r[p + "calado_popa"], max: r.calado};
  function f(rot, val, un, st){ return '<div class="fch-f"' + (st ? ' style="' + st + '"' : '') + '><span class="fch-l">' + rot + '</span><span class="fch-v">' + esc(val || "") + (val && un ? '<em>' + un + '</em>' : '') + '</span></div>'; }
  function row(cols, html){ return '<div class="fch-r" style="grid-template-columns:' + cols + '">' + html + '</div>'; }
  function cl(rot, v){ return '<div class="fch-c"><span class="fch-cl">' + rot + '</span><span class="fch-cv">' + esc(fchM(v)) + (fchM(v) ? '<em>m</em>' : '') + '</span><span class="fch-cv fch-cs">' + esc(fchPes(v)) + (fchPes(v) ? '<em>pés</em>' : '') + '</span></div>'; }
  var logo = '<div class="fch-logo"><img class="lg-nome" src="'+logoPorto("azul")+'" alt=""></div>';
  return '<section class="fch">' +
    '<div class="fch-h">' + logo + '<div class="fch-ht"><h1>MANOBRAS DE ACOSTAGEM</h1><p>Ficha de ' + (des ? 'desatracação' : 'atracação') + ' · Coordenação de Operações</p></div>' +
      '<div class="fch-bd ' + (des ? 'fch-bd-d' : '') + '"><small>MANOBRA</small><b>' + (des ? 'DESATRACAÇÃO' : 'ATRACAÇÃO') + '</b></div></div>' +
    row("1fr 23mm 20mm 27mm", f("Embarcação", r.navio) + f("Comp.", fchM(r.comprimento), "m") + f("Berço", r.cais) + f("Data", data)) +
    row("1fr 1fr", f("Produto", carga) + f("Agência responsável", r.agencia)) +
    row("1fr 1fr 1fr 1fr", f("Prático a bordo", r[p + "hora_pratico"], "h") + f(des ? "Largada do último cabo" : "Amarração", r[p + "hora_amarracao"], "h") + f("Início da manobra", r[p + "inicio_manobra"], "h") + f("Término da manobra", r[p + "termino_manobra"], "h")) +
    row("0.8fr 0.8fr 1fr 1.7fr", f(des ? "Bordo de desatracação" : "Bordo de atracação", dv("bordo")) + f(des ? "Hora da desatracação" : "Hora da atracação", hora, "h") + f("Prático", dv("pratico")) + f("Rebocadores", dv("rebocadores"))) +
    '<div class="fch-m"><div class="fch-box fch-cq"><div class="fch-t">CROQUI DE AMARRAÇÃO</div>' + fchCroqui(dv("cabecos"), dv("bordo"), r.cais) + '</div>' +
      '<div class="fch-box fch-cal"><div class="fch-t">CALADOS</div>' + cl("Proa", cal.proa) + cl("Popa", cal.popa) + cl("Máx.", cal.max) + '</div></div>' +
    '<div class="fch-r fch-ro" style="grid-template-columns:1fr">' + f("Observações", r.observacoes) + '</div>' +
    '<div class="fch-s"><div class="fch-sg"><i></i><span>ACOSTAGEM</span></div><div class="fch-sg"><i></i><span>COORDENADOR DE OPERAÇÕES</span></div>' +
      '<div class="fch-cb"><span class="fch-cbl">CBO · CARIMBO</span><span class="fch-cbv">' + esc(r.cbo || "") + '</span></div></div>' +
    '<div class="fch-ft"><span>'+(EDIT.on ? 'Operações de Cais · ' : 'Line-up ')+PORTO.nome+'</span><span>Impresso em ' + agoraBR() + '</span></div>' +
  '</section>';
}

function fichaImprimir(s, tipo){
  var h = fchHtml(s.rec, tipo, sitKey(s));
  var pa = document.getElementById("print-area");
  pa.innerHTML = '<div class="fch-sheet">' + h + '</div>';
  var st = document.createElement("style"); st.id = "print-page"; st.textContent = "@page{size:A4 portrait;margin:0}"; document.head.appendChild(st);
  document.body.classList.add("printing", "printing-ficha");
  function fim(){ window.removeEventListener("afterprint", fim); document.body.classList.remove("printing", "printing-ficha"); pa.innerHTML = ""; if(st.parentNode) st.parentNode.removeChild(st); }
  window.addEventListener("afterprint", fim);
  var img = pa.querySelector("img"), go = function(){ setTimeout(function(){ window.print(); }, 60); };
  if(img && !img.complete){ var t = setTimeout(go, 1200); img.onload = img.onerror = function(){ clearTimeout(t); go(); }; } else go();
}

/* Abre direto a impressão da ficha (atracação ou desatracação), sem janela de confirmação */
function abrirFicha(s, tipo){
  fichaImprimir(s, tipo === "desatracacao" ? "desatracacao" : "atracacao");
}
;

/* ################################ mapa.js ################################ */
/* Mapa do porto: marca cada embarcação atracada, encostada no cais (borda desenhada) e alinhada com ele, na posição do seu berço.
   Carrega ANTES do app.js; renderMapa() é chamada pelo renderBerths() do app.js.
   O desenho é um DADO de cada porto (planilha, aba MAPA; editado em Cadastros > Mapa do porto) e chega em j.mapa. Sem desenho salvo, vale o de fábrica abaixo.
   Formato (v2): mapas[] (cada um com imagem, tamanho em px, escala) > linhas[] (CADA LINHA É UM CAIS: a borda onde os berços ficam em sequência: pontos em px da imagem,
   lado da água, numeração dos cabeços) > bercos[] (os berços do cais: nome, comprimento em metros, cabeços e defensas em metros) + cortes[] (frações 0..1 do comprimento do cais onde cada berço começa/termina).
   Cais = pai; berço = filho = onde a embarcação fica. Os nomes dos campos salvos (linhas, bercos) não mudaram, para o desenho já salvo continuar valendo.
   O desenho v1 (um cais só) é convertido por mapaV2(). */
var MAPA = {W:1050, H:390, K:1050/2057};   /* tela do mapa (1050 de largura) e fator px do desenho -> tela, do mapa que está aberto */
var MAPAS = [], LINHAS = [], GEO = {}, MAPA_LAYOUT = null, MAPA_ASSINA = "", MAPA_ATIVO = 0;
var MAPA_PADRAO = {   /* desenhos de fábrica, por porto (formato v1 ou v2) */
  a: {"v":1,"w":1289,"h":513,"img":"assets/mapa/mapa-cais-desenho.png?v=20261221b","imgv":"","agua":"e","pxm":0,"cais":[[1217,238],[889,237],[606,395],[500,402],[0,438]],"bercos":[{"n":"00-TA","l":180},{"n":"1","l":160},{"n":"2","l":228.51},{"n":"3","l":162.9},{"n":"4","l":200.29},{"n":"5","l":211.42},{"n":"6","l":196.59},{"n":"7","l":137},{"n":"8","l":120},{"n":"9","l":239.9}],"cortes":[0,0.082445,0.155729,0.260392,0.335004,0.426742,0.523578,0.613621,0.67637,0.731333,0.841214]}
};
function mapaCorrigeFabrica(L){   /* desenho salvo que ainda é o de fábrica antigo (cais fora da beira da imagem): troca pelo alinhado. Desenho ajustado à mão não é tocado. */
  if(!L || !L.mapas) return L;
  L.mapas.forEach(function(m){
    var ln = m.linhas && m.linhas[0];
    if(!ln || m.w !== 2057 || m.h !== 764 || String(m.img).indexOf("assets/mapa/mapa-cais-desenho.png") !== 0) return;
    if(JSON.stringify(ln.cais) !== "[[1868,242],[1313,225],[1092,341],[966,395],[835,458],[0,504]]" || JSON.stringify(ln.cortes) !== "[0,0.091395,0.172636,0.288662,0.367074,0.463485,0.565252,0.663365,0.731738,0.791627,0.911354]") return;
    var f = MAPA_PADRAO.a;
    m.w = f.w; m.h = f.h; m.img = f.img; ln.cais = JSON.parse(JSON.stringify(f.cais)); ln.cortes = f.cortes.slice();
  });
  return L;
}
function mapaV2(L){   /* v1 (uma linha) -> v2 */
  if(!L || L.mapas) return mapaCorrigeFabrica(L || null);
  return {v:2, mapas:[{id:"m1", nome:"Mapa do porto", w:L.w, h:L.h, img:L.img, imgv:L.imgv || "", pxm:L.pxm || 0,
    linhas:[{id:"l1", nome:"Cais 1", agua:L.agua || "e", num:"continua", cais:L.cais, bercos:L.bercos, cortes:L.cortes}]}]};
}
function mapaTem(){ return !!MAPA_LAYOUT; }
function mapaAtivar(i){   /* qual mapa está na tela; ajusta o fator de escala da tela */
  if(!MAPAS.length) return;
  MAPA_ATIVO = Math.max(0, Math.min(MAPAS.length - 1, i || 0));
  var m = MAPAS[MAPA_ATIVO]; MAPA.W = 1050; MAPA.K = 1050/m.w; MAPA.H = Math.round(m.h*MAPA.K*10)/10;
}
function mapaConfigurar(L, ativo){
  L = mapaV2(L); MAPA_LAYOUT = L || null; MAPAS = []; LINHAS = []; GEO = {};
  if(!L) return;
  MAPAS = L.mapas;
  var nomes = [];
  L.mapas.forEach(function(m, mi){
    m.linhas.forEach(function(ln){
      var arc = [0], c = ln.cais;
      for(var i = 1; i < c.length; i++) arc[i] = arc[i-1] + Math.sqrt(Math.pow(c[i][0]-c[i-1][0], 2) + Math.pow(c[i][1]-c[i-1][1], 2));
      var tot = arc[arc.length-1], li = LINHAS.length;
      LINHAS.push({mapa:mi, pts:c, arc:arc, tot:tot, agua:ln.agua === "d" ? "d" : "e", num:ln.num, nome:ln.nome});
      ln.bercos.forEach(function(b, j){   /* cada berço ocupa o pedaço da linha entre duas divisões; sc = px do desenho por metro neste berço */
        var a = ln.cortes[j]*tot, z = ln.cortes[j+1]*tot;
        GEO[b.n] = {L:b.l, a:a, b:z, sc:(z - a)/b.l, li:li, mapa:mi, cab:b.cab || [], def:b.def || []}; nomes.push(b.n);
      });
    });
  });
  if(typeof PORTO !== "undefined" && PORTO.bercos){ PORTO.bercos.length = 0; nomes.forEach(function(n){ PORTO.bercos.push(n); }); }   /* os berços válidos passam a ser os do desenho, na ordem dele */
  mapaAtivar(ativo);
}
function mapaArc(s, li){   /* ponto da linha li a s px do começo, já na escala da tela */
  var ln = LINHAS[li], arc = ln.arc, c = ln.pts; s = Math.max(0, Math.min(ln.tot, s));
  var i = 1; while(i < arc.length - 1 && s > arc[i]) i++;
  var f = Math.max(0, Math.min(1, (s - arc[i-1])/((arc[i] - arc[i-1]) || 1))), a = c[i-1], b = c[i];
  return {x:(a[0] + (b[0]-a[0])*f)*MAPA.K, y:(a[1] + (b[1]-a[1])*f)*MAPA.K};
}
function mapaPt(k, t){ var g = GEO[k]; return mapaArc(g.a + (g.b - g.a)*t, g.li); }   /* t = 0 (começo do berço, no sentido da linha) a 1 (fim) */
function mapaFrame(p0, p1, agua){   /* direção da linha entre dois pontos: ang = giro do desenho; (nx,ny) aponta para a água */
  var dx = p1.x - p0.x, dy = p1.y - p0.y;
  if(agua === "d"){ dx = -dx; dy = -dy; }   /* água à direita do sentido da linha: vale o sentido contrário */
  var n = Math.sqrt(dx*dx + dy*dy) || 1, ux = dx/n, uy = dy/n;
  return {ux:ux, uy:uy, nx:uy, ny:-ux, ang:Math.atan2(-uy, -ux)*180/Math.PI, len:n};
}
function mapaAguaDe(k){ return LINHAS[GEO[k].li].agua; }
function cbHost(s){   /* embarcação a contra bordo: de qual outra? Usa o que foi informado; senão, a única embarcação encostada no cais naquele berço */
  if(!ehCB(s.cais)) return "";
  if(s.cbDe) return s.cbDe;
  var k = caisKeys(s.cais)[0]; if(!k) return "";
  var m = listOf("atracados").filter(function(x){ return x !== s && !ehCB(x.cais) && caisKeys(x.cais).indexOf(k) >= 0; });
  return m.length === 1 ? m[0].navio : "";
}
function mapaBordo(s){   /* bordo de atracação: "BE" (boreste, lado direito) ou "BB" (bombordo, lado esquerdo); "" se não registrado */
  var b = String(s.bordo || (s.rec && s.rec.bordo) || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  return /^bombordo|^bb\b/.test(b) ? "BB" : /^boreste|^be\b/.test(b) ? "BE" : "";
}
function compM(s){ var n = parseFloat(String(s.comp||"").replace(",", ".")); return n > 0 ? n : 90; }
function mapaTipo(m){ return m < 60 ? "boat" : m <= 150 ? "mid" : "big"; }
var ASPECTO = {boat:0.38, mid:0.22, big:0.22};   /* altura / largura do desenho */
function mapaTrechos(li){   /* trechos retos da linha: segmentos seguidos com menos de 6 graus de diferença contam como o mesmo trecho (px do desenho) */
  var ln = LINHAS[li], c = ln.pts, segs = [], retos = [];
  for(var i = 1; i < c.length; i++){
    var g = {a:ln.arc[i-1], b:ln.arc[i], ang:Math.atan2(c[i][1]-c[i-1][1], c[i][0]-c[i-1][0])*180/Math.PI}; if(g.b <= g.a) continue;
    segs.push(g);
    var r = retos[retos.length-1];
    if(r && Math.abs(((g.ang - r.ang + 540) % 360) - 180) <= 6) r.b = g.b; else retos.push({a:g.a, b:g.b, ang:g.ang});
  }
  return {segs:segs, retos:retos};
}
function mapaNo(lista, s){ for(var i = 0; i < lista.length - 1 && s > lista[i].b; i++); return lista[i]; }
function mapaAjusta(it){   /* mantém a embarcação inteira dentro do trecho reto em que está o meio dela, sem dobrar a quina do cais */
  var t = mapaNo(mapaTrechos(it.li).retos, it.c), m = it.wa/2;
  if(t.b - t.a >= it.wa) it.c = Math.max(t.a + m, Math.min(t.b - m, it.c));
}
function mapaEncosta(it){   /* posição e giro: paralela ao cais desenhado e do lado da água */
  var T = mapaTrechos(it.li), a = it.c - it.wa/2, z = it.c + it.wa/2, g = mapaNo(T.segs, it.c);
  if(a < g.a - 0.5 || z > g.b + 0.5){ var r = mapaNo(T.retos, it.c); g = r.b - r.a >= it.wa ? r : {a:a, b:z}; }   /* cabe num segmento: segue o segmento; senão, o trecho reto */
  var f = mapaFrame(mapaArc(g.a, it.li), mapaArc(g.b, it.li), LINHAS[it.li].agua), p0 = mapaArc(a, it.li), p1 = mapaArc(z, it.li), mx = (p0.x + p1.x)/2, my = (p0.y + p1.y)/2;
  var pts = [p0, p1].concat(LINHAS[it.li].arc.filter(function(s){ return s > a && s < z; }).map(function(s){ return mapaArc(s, it.li); }));
  var base = Math.max.apply(null, pts.map(function(q){ return (q.x - mx)*f.nx + (q.y - my)*f.ny; }));   /* o casco nunca invade a terra */
  var d = base + it.h/2 + 2.5 + (it.faixa ? it.h + 3 : 0);
  it.x = mx + f.nx*d; it.y = my + f.ny*d; it.rot = Math.round(f.ang*10)/10; it.ux = f.ux; it.uy = f.uy; it.nx = f.nx; it.ny = f.ny;
}
function mapaItem(s, k, li, c, w, kind, faixa){   /* c = meio da embarcação ao longo da linha (px do desenho); faixa 1 = segunda fileira */
  return {s:s, k:k, li:li, c:c, w:w, wa:w/MAPA.K, h:w*ASPECTO[kind], kind:kind, faixa:faixa ? 1 : 0};
}
function mapaPos(lista){
  var por = {}, multi = [], itens = [];
  lista.forEach(function(s){
    var ks = caisKeys(s.cais); if(!ks.length) return;
    var g0 = GEO[ks[0]]; if(!g0 || g0.mapa !== MAPA_ATIVO) return;           /* só as embarcações dos berços do mapa que está na tela */
    ks = ks.filter(function(k){ return GEO[k] && GEO[k].li === g0.li; });    /* berços de linhas diferentes não formam uma fileira só */
    if(ks.length > 1) multi.push({s:s, ks:ks}); else (por[ks[0]] = por[ks[0]] || []).push(s);
  });
  Object.keys(por).forEach(function(k){
    var G = GEO[k], Lb = G.L, sc = G.sc*MAPA.K, eixo = (G.b - G.a)*MAPA.K;   /* sc = px da tela por metro neste berço */
    [false, true].forEach(function(cb){                                       /* primeiro os encostados no cais; depois os a contra bordo (/CB), na fileira de fora */
      var ships = por[k].filter(function(s){ return ehCB(s.cais) === cb; }).sort(function(a, b){ var da = parseDate(a.chegada), db = parseDate(b.chegada); return (da?+da:0) - (db?+db:0); });
      if(!ships.length) return;
      var c = ships.map(compM), gap = 10, total = c.reduce(function(a, b){ return a + b; }, 0) + gap*(c.length-1), f = total > Lb ? Lb/total : 1, cur = (Lb - total*f)/2;
      ships.forEach(function(s, i){
        var m = c[i], w = Math.min(Math.max(m*sc*f, 30), eixo), c0 = G.a + (G.b - G.a)*(cur + m*f/2)/Lb;
        cur += (m + gap)*f;
        itens.push(mapaItem(s, k, G.li, c0, w, mapaTipo(m), cb || (ships.length >= 4 && i % 2)));
      });
    });
  });
  multi.forEach(function(g){                                                    /* embarcação em dois ou mais berços: ocupa os dois */
    var ks = g.ks.slice().sort(function(a, b){ return GEO[a].a - GEO[b].a; }), a = GEO[ks[0]].a, z = GEO[ks[ks.length-1]].b;
    var w = Math.max(30, Math.min((z - a)*MAPA.K, compM(g.s)*GEO[ks[0]].sc*MAPA.K));
    itens.push(mapaItem(g.s, ks[0], GEO[ks[0]].li, (a + z)/2, w, mapaTipo(compM(g.s)), ehCB(g.s.cais)));
  });
  /* a contra bordo: fica ao lado da embarcação em que está encostada */
  var diretos = itens.filter(function(i){ return !ehCB(i.s.cais); }), fora = {};
  itens.forEach(function(i){
    if(!ehCB(i.s.cais)) return;
    var nome = cbHost(i.s), h = diretos.filter(function(x){ return x.s.navio === nome; })[0] || diretos.filter(function(x){ return caisKeys(x.s.cais).indexOf(i.k) >= 0; })[0];
    if(h && h.li === i.li) i.host = h;
  });
  var soltos = itens.filter(function(i){ return !i.host; });
  /* posiciona e confere o desenho na tela; se ainda houver toque (quina do cais, trecho curto, tamanho mínimo), reduz só as embarcações que se tocam */
  for(var volta = 0; volta < 30; volta++){
    soltos.forEach(mapaAjusta);
    for(var it = 0; it < 40; it++){                                             /* afasta ao longo da linha */
      var moved = false;
      for(var i = 0; i < soltos.length; i++) for(var j = i+1; j < soltos.length; j++){
        var A = soltos[i], B = soltos[j]; if(A.li !== B.li || A.faixa !== B.faixa) continue;
        var dist = B.c - A.c, falta = (A.wa + B.wa)/2 + 3/MAPA.K - Math.abs(dist);
        if(falta <= 0.5) continue;
        var sg = dist < 0 ? -1 : 1, q = falta/2 + 0.1, fim = LINHAS[A.li].tot;
        A.c = Math.max(0, Math.min(fim, A.c - sg*q)); B.c = Math.max(0, Math.min(fim, B.c + sg*q));
        mapaAjusta(A); mapaAjusta(B); moved = true;
      }
      if(!moved) break;
    }
    soltos.forEach(mapaEncosta);
    var fora = {};
    itens.forEach(function(i){
      var h = i.host; if(!h) return;
      var p = fora[h.s.navio] || h, d = p.h/2 + 2 + i.h/2;   /* várias a contra bordo da mesma: uma por fora da outra */
      i.x = p.x + h.nx*d; i.y = p.y + h.ny*d; i.rot = h.rot; i.ux = h.ux; i.uy = h.uy; i.nx = h.nx; i.ny = h.ny; fora[h.s.navio] = i;
    });
    var tocam = [];
    for(var a = 0; a < itens.length; a++) for(var b = a+1; b < itens.length; b++)
      if(mapaToca(itens[a], itens[b])) [itens[a], itens[b]].forEach(function(x){ if(tocam.indexOf(x) < 0) tocam.push(x); });
    if(!tocam.length) break;
    tocam.forEach(function(x){ x.w *= 0.94; x.h *= 0.94; x.wa = x.w/MAPA.K; });
  }
  return itens;
}
function mapaToca(A, B){   /* os dois retângulos girados se encostam? (folga de 1 px; teste do eixo separador) */
  var dx = B.x - A.x, dy = B.y - A.y;
  return [[A.ux, A.uy], [A.nx, A.ny], [B.ux, B.uy], [B.nx, B.ny]].every(function(e){
    var raio = function(o){ return Math.abs(o.ux*e[0] + o.uy*e[1])*o.w/2 + Math.abs(o.nx*e[0] + o.ny*e[1])*o.h/2; };
    return Math.abs(dx*e[0] + dy*e[1]) < raio(A) + raio(B) + 1;
  });
}
function mapaSvg(kind){
  if(kind === "boat") return '<svg viewBox="0 0 100 38" aria-hidden="true"><path class="h" d="M1 19C12 4 30 2 48 2H92Q99 2 99 9V29Q99 36 92 36H48C30 36 12 34 1 19Z"/><rect class="c" x="58" y="9" width="26" height="20" rx="4"/><rect class="c" x="38" y="14" width="12" height="10" rx="3"/></svg>';
  var n = kind === "big" ? 4 : 2, x0 = kind === "big" ? 27 : 36, w = kind === "big" ? 11.5 : 19, step = kind === "big" ? 13.5 : 22, hat = "";
  for(var i = 0; i < n; i++) hat += '<rect class="t" x="' + (x0 + i*step) + '" y="5" width="' + w + '" height="12" rx="1"/>';
  return '<svg viewBox="0 0 100 22" aria-hidden="true"><path class="h" d="M1 11C9 3 18 1.5 28 1.5H95Q99 1.5 99 5V17Q99 20.5 95 20.5H28C18 20.5 9 19 1 11Z"/>' + hat + '<rect class="c" x="83" y="4.5" width="11" height="13" rx="1.5"/></svg>';
}
function mapaBercos(){                                                          /* número de cada berço, na calçada, bem ao lado do trecho que ele ocupa */
  var sv = document.getElementById("bercos"); if(!sv || sv.getAttribute("data-ok") || !MAPAS.length) return;
  sv.setAttribute("data-ok", "1");
  var mp = MAPAS[MAPA_ATIVO], linha = "";
  if(!mp.img) LINHAS.forEach(function(ln){ if(ln.mapa === MAPA_ATIVO) linha += '<polyline class="cais-lin" points="' + ln.pts.map(function(q){ return (q[0]*MAPA.K).toFixed(1) + "," + (q[1]*MAPA.K).toFixed(1); }).join(" ") + '"/>'; });   /* sem imagem de fundo, a própria linha aparece */
  sv.innerHTML = linha + Object.keys(GEO).filter(function(k){ return GEO[k].mapa === MAPA_ATIVO; }).map(function(k){
    var f = mapaFrame(mapaPt(k, 0), mapaPt(k, 1), mapaAguaDe(k)), m = mapaPt(k, 0.5), t = k.length < 2 ? "0" + k : k, w = t.length*8 + 16, cx = m.x - f.nx*15, cy = m.y - f.ny*15;   /* do lado da terra, para não ficar embaixo das embarcações */
    return '<g><rect x="' + (cx - w/2).toFixed(1) + '" y="' + (cy - 10).toFixed(1) + '" width="' + w + '" height="20" rx="10"/><text x="' + cx.toFixed(1) + '" y="' + (cy + 0.5).toFixed(1) + '">' + t + '</text></g>';
  }).join("");
}
function renderMapa(){
  var box = document.getElementById("dots"); if(!box || !MAPA_LAYOUT) return;
  mapaBercos(); mapaAbas();
  box.innerHTML = mapaPos(listOf("atracados")).map(function(d){
    var s = d.s, cls = s.mod === "IMPORTAÇÃO" ? "imp" : s.mod === "EXPORTAÇÃO" ? "exp" : comCarga(s.mod) ? "mix" : "out", fx = d.x / MAPA.W;
    /* O desenho vem com a proa para o oeste (sentido do cais). Boreste atracado: a proa fica nesse sentido. Bombordo atracado: espelha, proa para o leste. */
    var bd = mapaBordo(s), cb = cbHost(s), cbTxt = ehCB(s.cais) ? "a contra bordo" + (cb ? " de " + cb : " de outra embarcação") : "";
    var bdTxt = bd === "BE" ? "Boreste" : bd === "BB" ? "Bombordo" : "";
    var cn = typeof caisNomeDe === "function" ? caisNomeDe(s.cais) : "", info = (cn ? "Cais " + cn + " · " : "") + "Berço " + s.cais + (bdTxt ? " · " + bdTxt : "");
    return '<button type="button" class="navmap ' + cls + (fx > 0.85 ? " r" : fx < 0.12 ? " l" : "") + '" style="left:' + (fx*100).toFixed(2) + '%;top:' + (d.y/MAPA.H*100).toFixed(2) + '%;width:' + (d.w/MAPA.W*100).toFixed(2) +
      '%' + (d.rot ? ';--giro:' + d.rot + 'deg' : '') + (bd === "BB" ? ';--esp:-1' : '') + '" aria-label="' + esc(s.navio + ", " + info + (cbTxt ? ", " + cbTxt : "")) + '">' + mapaSvg(d.kind) + '<span>' + esc(s.navio) + '<small>' + esc(info) + '</small>' + (cbTxt ? '<small>' + esc(cbTxt) + '</small>' : '') + '</span></button>';
  }).join("");
}
window.addEventListener("load", function(){
  var box = document.getElementById("dots"); if(!box) return;
  document.addEventListener("click", function(e){        /* toque na embarcação abre o nome; toque fora fecha */
    var b = e.target.closest ? e.target.closest(".navmap") : null;
    Array.prototype.forEach.call(box.querySelectorAll(".navmap.on"), function(x){ if(x !== b) x.classList.remove("on"); });
    if(b) b.classList.toggle("on");
  });
});

/* ---- Aplicar o desenho na página (abas, imagem de fundo, tamanho, números dos berços) ---- */
function mapaVazio(m){   /* sem imagem: um fundo claro com a proporção do desenho */
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + m.w + " " + m.h + '"><rect width="100%" height="100%" fill="' + CORES.cor(95) + '"/></svg>');
}
function mapaImagem(m, cb){   /* entrega o endereço da imagem do mapa m; a enviada pelo administrador só é baixada quando a versão muda */
  if(m.img === "enviada"){
    var ch = "dp_mapaimg_" + PORTO.id + "_" + m.id, c = null; try{ c = JSON.parse(localStorage.getItem(ch) || "null"); }catch(e){}
    if(c && c.v === m.imgv && c.data){ cb(c.data); return; }
    cb(mapaVazio(m)); if(!PORTO.api) return;
    fetch(PORTO.api + (PORTO.api.indexOf("?") < 0 ? "?" : "&") + "acao=mapa_img&id=" + encodeURIComponent(m.id), {cache: "no-store"}).then(function(r){ return r.json(); }).then(function(j){
      if(j && j.ok && j.data){ try{ localStorage.setItem(ch, JSON.stringify({v: j.v, data: j.data})); }catch(e){} cb(j.data); }
    }).catch(function(){});
  }else if(m.img) cb(m.img);
  else cb(mapaVazio(m));
}
function mapaContagem(){   /* quantas embarcações atracadas em cada mapa */
  var n = MAPAS.map(function(){ return 0; });
  if(typeof listOf !== "function") return n;
  listOf("atracados").forEach(function(s){ var k = caisKeys(s.cais)[0]; if(k && GEO[k]) n[GEO[k].mapa]++; });
  return n;
}
function mapaAbas(){   /* com mais de um mapa, abas para alternar (cada uma mostra quantas embarcações tem) */
  var mp = document.getElementById("mapa"), box = document.getElementById("mapa-abas"); if(!mp) return;
  if(MAPAS.length < 2){ if(box) box.remove(); return; }
  if(!box){ box = document.createElement("div"); box.id = "mapa-abas"; box.className = "mapa-abas"; box.setAttribute("role", "tablist"); mp.parentNode.insertBefore(box, mp);
    box.addEventListener("click", function(e){ var b = e.target.closest ? e.target.closest("button[data-i]") : null; if(!b) return; mapaIr(+b.getAttribute("data-i")); }); }
  var n = mapaContagem();
  box.innerHTML = MAPAS.map(function(m, i){ return '<button type="button" role="tab" data-i="' + i + '" aria-selected="' + (i === MAPA_ATIVO) + '" class="' + (i === MAPA_ATIVO ? "on" : "") + '">' + esc(m.nome) + (n[i] ? ' <b>' + n[i] + '</b>' : "") + '</button>'; }).join("");
}
function mapaIr(i){
  if(i === MAPA_ATIVO) return;
  try{ sessionStorage.setItem("dp_mapa_ativo_" + PORTO.id, String(i)); }catch(e){}
  mapaAtivar(i); mapaDom(); if(typeof renderMapa === "function") renderMapa();
}
function mapaDom(){
  var L = MAPA_LAYOUT, mp = document.getElementById("mapa"); if(!mp || !L) return;
  var m = MAPAS[MAPA_ATIVO], im = mp.querySelector("img"), sv = document.getElementById("bercos");
  im.setAttribute("width", m.w); im.setAttribute("height", m.h);
  sv.setAttribute("viewBox", "0 0 " + MAPA.W + " " + MAPA.H); sv.removeAttribute("data-ok");
  mapaImagem(m, function(src){ if(MAPA_LAYOUT === L && MAPAS[MAPA_ATIVO] === m) im.src = src; });
  mapaBercos(); mapaAbas();
}
function mapaAtivoGuardado(){ var i = 0; try{ i = parseInt(sessionStorage.getItem("dp_mapa_ativo_" + PORTO.id), 10) || 0; }catch(e){} return i; }
function mapaAplicar(m){   /* chamado a cada leitura do servidor (j.mapa); sem desenho salvo, vale o de fábrica do porto */
  var L = mapaV2((m && m.layout) ? m.layout : (MAPA_PADRAO[PORTO.id] || null)), ass = JSON.stringify(L);
  if(ass === MAPA_ASSINA) return;
  MAPA_ASSINA = ass;
  try{ if(m && m.layout) localStorage.setItem("dp_mapa_" + PORTO.id, ass); else localStorage.removeItem("dp_mapa_" + PORTO.id); }catch(e){}
  mapaConfigurar(L, mapaAtivoGuardado()); mapaDom();
  if(typeof renderMapa === "function") renderMapa();
  var ms = document.getElementById("mapa-sec"); if(ms && typeof state !== "undefined") ms.hidden = (state.tab !== "atracados" && state.tab !== "todas") || !mapaTem();
}
(function(){   /* ao abrir: o último desenho guardado neste aparelho (ou o de fábrica), sem esperar o servidor */
  var L = null, t = null; try{ t = localStorage.getItem("dp_mapa_" + PORTO.id); }catch(e){}
  if(t){ try{ L = mapaV2(JSON.parse(t)); }catch(e){ L = null; } }
  if(!L){ L = mapaV2(MAPA_PADRAO[PORTO.id] || null); t = JSON.stringify(L); }
  MAPA_ASSINA = t; mapaConfigurar(L, mapaAtivoGuardado()); mapaDom();
})();
;

/* ################################ mapa-zoom.js ################################ */
/* Mapa ampliado: ao tocar numa embarcação do mapa, abre uma janela com o cais/berço visto de cima e em vetor (sempre nítido):
   cabeços numerados na ordem do cais, defensas (fixas ou móveis) e a embarcação encostada.
   Quem está logado também vê as espias (amarração) ligadas aos cabeços registrados na atracação.
   Cais (pai) e berço (filho): a embarcação atraca num BERÇO; o cais dele vem de Cadastros > Cais (lista "b" de cada cais).
   Os cabeços e as defensas pertencem ao cais (públicos); a amarração da embarcação continua só para quem está logado. */
var CAIS_PUB = [], CAIS_DO_BERCO = {};
function bercoKey(n){ n = String(n == null ? "" : n).toUpperCase().trim(); return /^\d+$/.test(n) ? String(parseInt(n, 10)) : n; }
function caisAplicar(lista){   /* chamado a cada leitura do servidor (j.cais) */
  CAIS_PUB = []; CAIS_DO_BERCO = {};
  (lista || []).forEach(function(c){ CAIS_PUB.push(c); (c.b || []).forEach(function(b){ CAIS_DO_BERCO[bercoKey(b)] = c; }); });
}
function caisDoBerco(k){ return CAIS_DO_BERCO[bercoKey(caisBase(k))] || null; }   /* o cais (cadastro) a que o berço pertence, ou null */
function caisNomeDe(k){ var c = caisDoBerco(k); return c ? String(c.n) : ""; }
(function(){
  var el = null, ultimoFoco = null;
  function posTxt(p){
    p = String(p || ""); var m;
    if((m = /^<(\d+)$/.exec(p))) return "Antes do cabeço " + m[1];
    if((m = /^>(\d+)$/.exec(p))) return "Depois do cabeço " + m[1];
    if((m = /^(\d+)-(\d+)$/.exec(p))) return "Entre os cabeços " + m[1] + " e " + m[2];
    if((m = /^(\d+)$/.exec(p))) return "Junto ao cabeço " + m[1];
    return "";
  }
  function dadosBerco(s){   /* cabeços e defensas do(s) cais dos berços que a embarcação ocupa, da esquerda para a direita (oeste -> leste); cada cais conta uma vez só */
    var ks = caisKeys(s.cais).slice().sort(function(a, b){ return (GEO[b] ? GEO[b].a : 0) - (GEO[a] ? GEO[a].a : 0); }), c = [], d = [], L = 0, ach = 0, vistos = [], nomes = [];
    ks.forEach(function(k){ var b = caisDoBerco(k); if(!b || vistos.indexOf(b) >= 0) return; vistos.push(b); nomes.push(String(b.n)); ach++; (b.c || []).forEach(function(x){ if(c.indexOf(x) < 0) c.push(x); }); d = d.concat(b.d || []); L += parseFloat(b.l) || 0; });
    return {ks:ks, c:c, d:d, L:L, ok:ach > 0, cais:nomes};
  }
  function desenho(s, B, bordo){
    var c = B.c, n = c.length, sp = 54, pad = 46, W = Math.max(340, pad*2 + Math.max(0, n - 1)*sp), H = 236, YQ = 152, X = {}, i;
    c.forEach(function(x, k){ X[x] = n === 1 ? W/2 : pad + k*sp; });
    function xPos(p){ var m; p = String(p || "");
      if((m = /^<(\d+)$/.exec(p)) && X[m[1]] != null) return X[m[1]] - sp*0.55;
      if((m = /^>(\d+)$/.exec(p)) && X[m[1]] != null) return X[m[1]] + sp*0.55;
      if((m = /^(\d+)-(\d+)$/.exec(p)) && X[m[1]] != null && X[m[2]] != null) return (X[m[1]] + X[m[2]])/2;
      if((m = /^(\d+)$/.exec(p)) && X[m[1]] != null) return X[m[1]];
      return null; }
    var usados = (String(s.cabecos || (s.rec && s.rec.cabecos) || "").match(/\d+/g) || []).map(function(x){ return String(parseInt(x, 10)); }).filter(function(x, k, a){ return X[x] != null && a.indexOf(x) === k; }).sort(function(a, b){ return X[a] - X[b]; });
    var span = n > 1 ? X[c[n-1]] - X[c[0]] : 0, comp = compM(s), len, cx;
    if(usados.length > 1){ len = X[usados[usados.length-1]] - X[usados[0]] + 70; cx = (X[usados[0]] + X[usados[usados.length-1]])/2; }
    else { len = Math.max(130, Math.min(W - 24, (B.L > 0 ? comp/B.L : 0.72) * (span + sp*1.6))); cx = W/2; }
    len = Math.min(len, W - 16); var x0 = Math.max(8, Math.min(W - 8 - len, cx - len/2)), x1 = x0 + len, hy1 = YQ - 12, hy0 = hy1 - 46, ym = (hy0 + hy1)/2, bico = Math.min(44, len*0.22);
    var flip = bordo === "BB", sabe = bordo === "BE" || bordo === "BB", g = "", rot = 'font-family="Arial,Helvetica,sans-serif"';
    g += '<defs><linearGradient id="mzA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + CORES.cor(98) + '"/><stop offset="1" stop-color="' + CORES.cor(90) + '"/></linearGradient>' +
         '<linearGradient id="mzC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="' + CORES.cor(87) + '"/></linearGradient>' +
         '<linearGradient id="mzQ" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + CORES.cor(93) + '"/><stop offset="1" stop-color="' + CORES.cor(85) + '"/></linearGradient></defs>';
    g += '<rect width="' + W + '" height="' + YQ + '" fill="url(#mzA)"/>';
    [[30,20],[W*0.4,34],[W*0.72,24],[W-50,60],[18,100],[W*0.55,112]].forEach(function(o){ g += '<path d="M' + o[0].toFixed(0) + ' ' + o[1] + ' q4 -3 8 0 t8 0 t8 0" fill="none" stroke="' + CORES.cor(81) + '" stroke-width=".9" stroke-linecap="round"/>'; });
    g += '<rect y="' + YQ + '" width="' + W + '" height="' + (H - YQ) + '" fill="url(#mzQ)"/><rect y="' + (YQ - 1) + '" width="' + W + '" height="3.4" fill="' + CORES.cor(25) + '"/>';
    /* espias (só com a amarração registrada): da embarcação para cada cabeço registrado */
    if(usados.length){
      usados.forEach(function(u, k){ var fx = usados.length === 1 ? (x0 + x1)/2 : x0 + 20 + k*((len - 40)/(usados.length - 1));
        g += '<line x1="' + fx.toFixed(1) + '" y1="' + hy1 + '" x2="' + X[u].toFixed(1) + '" y2="' + (YQ + 36) + '" stroke="' + CORES.cor(25) + '" stroke-width="1.5" stroke-linecap="round"/><rect x="' + (fx - 2.6).toFixed(1) + '" y="' + (hy1 - 2.6) + '" width="5.2" height="5.2" rx="1.2" fill="#fff" stroke="' + CORES.cor(25) + '" stroke-width="1.2"/>'; });
    }
    /* casco (proa à direita; Bombordo ao cais espelha) */
    var casco = flip
      ? 'M' + (x0 + bico) + ' ' + hy0 + ' H' + (x1 - 8) + ' Q' + x1 + ' ' + hy0 + ' ' + x1 + ' ' + (hy0 + 8) + ' V' + (hy1 - 8) + ' Q' + x1 + ' ' + hy1 + ' ' + (x1 - 8) + ' ' + hy1 + ' H' + (x0 + bico) + ' Q' + (x0 + 6) + ' ' + (hy1 - 4) + ' ' + x0 + ' ' + ym + ' Q' + (x0 + 6) + ' ' + (hy0 + 4) + ' ' + (x0 + bico) + ' ' + hy0 + ' Z'
      : 'M' + (x0 + 8) + ' ' + hy0 + ' H' + (x1 - bico) + ' Q' + (x1 - 6) + ' ' + (hy0 + 4) + ' ' + x1 + ' ' + ym + ' Q' + (x1 - 6) + ' ' + (hy1 - 4) + ' ' + (x1 - bico) + ' ' + hy1 + ' H' + (x0 + 8) + ' Q' + x0 + ' ' + hy1 + ' ' + x0 + ' ' + (hy1 - 8) + ' V' + (hy0 + 8) + ' Q' + x0 + ' ' + hy0 + ' ' + (x0 + 8) + ' ' + hy0 + ' Z';
    g += '<path d="' + casco + '" fill="url(#mzC)" stroke="' + CORES.cor(25) + '" stroke-width="1.8" stroke-linejoin="round"/>';
    var nh = Math.max(2, Math.min(7, Math.floor((len - bico - 60)/30)));
    for(i = 0; i < nh; i++){ var hx = (flip ? x0 + bico + 18 : x0 + 46) + i*((len - bico - 80)/Math.max(1, nh - 1)) * (nh > 1 ? 1 : 0); g += '<rect x="' + hx.toFixed(1) + '" y="' + (hy0 + 9) + '" width="20" height="28" rx="1.6" fill="#fff" stroke="' + CORES.cor(48) + '" stroke-width="1"/><path d="M' + (hx + 6.7).toFixed(1) + ' ' + (hy0 + 9) + ' V' + (hy0 + 37) + ' M' + (hx + 13.3).toFixed(1) + ' ' + (hy0 + 9) + ' V' + (hy0 + 37) + '" stroke="' + CORES.cor(77) + '" stroke-width=".7"/>'; }
    var ph = flip ? x1 - 44 : x0 + 12; g += '<rect x="' + ph + '" y="' + (hy0 + 7) + '" width="32" height="32" rx="3" fill="' + CORES.cor(95) + '" stroke="' + CORES.cor(25) + '" stroke-width="1.1"/><circle cx="' + (ph + 16) + '" cy="' + ym + '" r="4.4" fill="#fff" stroke="' + CORES.cor(25) + '" stroke-width="1"/>';
    g += '<text x="' + ((x0 + x1)/2).toFixed(1) + '" y="' + (hy0 - 7) + '" text-anchor="middle" ' + rot + ' font-size="10.5" font-weight="800" fill="' + CORES.cor(25) + '">' + esc(s.navio) + '</text>';
    if(sabe){ g += '<text x="' + (flip ? x1 - 4 : x0 + 4) + '" y="' + (hy0 - 7) + '" text-anchor="' + (flip ? "end" : "start") + '" ' + rot + ' font-size="6.6" font-weight="700" letter-spacing="1.4" fill="' + CORES.cor(42) + '">POPA</text><text x="' + (flip ? x0 + 4 : x1 - 4) + '" y="' + (hy0 - 7) + '" text-anchor="' + (flip ? "start" : "end") + '" ' + rot + ' font-size="6.6" font-weight="700" letter-spacing="1.4" fill="' + CORES.cor(42) + '">PROA</text>'; }
    /* defensas: entre o casco e o cais, numeradas na ordem em que aparecem na lista abaixo */
    B.d.forEach(function(d, k){
      var x = xPos(d.p); if(x == null) return; var mv = d.c === "M", w = mv ? 20 : 15, col = mv ? CORES.cor(63) : CORES.cor(23);
      g += '<rect x="' + (x - w/2).toFixed(1) + '" y="' + (YQ - 10.5) + '" width="' + w + '" height="9.5" rx="2.4" fill="' + col + '"' + (mv ? ' stroke="#fff" stroke-width="1.2" stroke-dasharray="2.6 2"' : '') + '/>';
      g += '<circle cx="' + x.toFixed(1) + '" cy="' + (YQ + 15) + '" r="7.4" fill="' + col + '"/><text x="' + x.toFixed(1) + '" y="' + (YQ + 18.4) + '" text-anchor="middle" ' + rot + ' font-size="9.4" font-weight="700" fill="#fff">' + (k + 1) + '</text>';
    });
    /* cabeços */
    c.forEach(function(num){ var x = X[num], hit = usados.indexOf(num) >= 0;
      g += '<circle cx="' + x.toFixed(1) + '" cy="' + (YQ + 44) + '" r="9" fill="#fff" stroke="' + CORES.cor(25) + '" stroke-width="' + (hit ? 2.4 : 1.7) + '"/><circle cx="' + x.toFixed(1) + '" cy="' + (YQ + 44) + '" r="3.1" fill="' + CORES.cor(25) + '"/>' +
           '<rect x="' + (x - 11).toFixed(1) + '" y="' + (YQ + 58) + '" width="22" height="13" rx="3" fill="#fff" stroke="' + CORES.cor(25) + '" stroke-width="1"/><text x="' + x.toFixed(1) + '" y="' + (YQ + 68) + '" text-anchor="middle" ' + rot + ' font-size="9.6" font-weight="700" fill="' + CORES.cor(18) + '">' + esc(num) + '</text>'; });
    g += '<text x="8" y="' + (H - 8) + '" ' + rot + ' font-size="6.4" font-weight="700" letter-spacing="1.5" fill="' + CORES.cor(42) + '">' + (B.cais.length ? "CAIS " + esc(B.cais.join(" / ").toUpperCase()) + " · " : "CAIS · ") + 'BERÇO ' + esc(String(s.cais).toUpperCase().replace(/\s*\/\s*CB$/i, "")) + '</text>';
    return {svg:'<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + (B.cais.length ? "Cais " + esc(B.cais.join(" / ")) + ", berço " : "Berço ") + esc(s.cais) + ' visto de cima, com cabeços e defensas">' + g + '</svg>', W:W, centro:(x0 + x1)/2, espias:usados.length};
  }
  function monta(){
    if(el) return; el = document.createElement("div"); el.id = "mz"; el.hidden = true;
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "mz-t");
    el.addEventListener("click", function(e){ if(e.target === el || e.target.closest(".mz-x")) fecha(); });
    document.addEventListener("keydown", function(e){ if(!el.hidden && e.key === "Escape") fecha(); });
    document.body.appendChild(el);
  }
  function fecha(){ if(!el || el.hidden) return; el.classList.remove("on"); document.body.classList.remove("mz-on"); setTimeout(function(){ el.hidden = true; el.innerHTML = ""; if(ultimoFoco && ultimoFoco.focus) ultimoFoco.focus(); }, 220); }
  function abre(s, botao){
    monta(); ultimoFoco = botao || null;
    var B = dadosBerco(s), bd = mapaBordo(s), bdTxt = bd === "BE" ? "Boreste ao cais" : bd === "BB" ? "Bombordo ao cais" : "", cb = ehCB(s.cais) ? "A contra bordo" + (cbHost(s) ? " de " + cbHost(s) : "") : "", html, des = null;
    var cab = '<div class="mz-h"><div><div class="mz-eye">' + (B.cais.length ? "Cais " + esc(B.cais.join(" / ")) + " · " : "") + 'Berço ' + esc(String(s.cais).replace(/\s*\/\s*CB$/i, "")) + (bdTxt ? " · " + bdTxt : "") + '</div><h3 id="mz-t">' + esc(s.navio) + '</h3>' + (cb ? '<div class="mz-sub">' + esc(cb) + '</div>' : "") + '</div><button type="button" class="mz-x" aria-label="Fechar">✕</button></div>';
    if(B.ok && B.c.length){
      des = desenho(s, B, bd);
      var fx = B.d.filter(function(d){ return d.c !== "M"; }).length, mv = B.d.length - fx;
      html = cab + '<div class="mz-sc" id="mz-sc">' + des.svg + '</div>' +
        '<p class="legenda-t mz-leg-t">Legendas</p><ul class="mz-leg"><li><i class="lc"></i>Cabeço</li><li><i class="lf"></i>Defensa fixa</li><li><i class="lm"></i>Defensa móvel</li>' + (des.espias ? '<li><i class="le"></i>Espia (amarração)</li>' : "") + '</ul>' +
        (B.d.length ? '<div class="mz-t2">Defensas <small>' + (fx ? fx + (fx === 1 ? " fixa" : " fixas") : "") + (fx && mv ? " · " : "") + (mv ? mv + (mv === 1 ? " móvel" : " móveis") : "") + '</small></div><ul class="mz-def">' + B.d.map(function(d, k){
          var mvl = d.c === "M"; return '<li class="' + (mvl ? "m" : "") + '"><span class="mz-n">' + (k + 1) + '</span><div><b>' + esc(d.t) + '</b> <em>' + (mvl ? "Móvel" : "Fixa") + '</em><small>' + esc([posTxt(d.p), d.o].filter(Boolean).join(" · ")) + '</small></div></li>'; }).join("") + '</ul>' : '<p class="mz-v">Nenhuma defensa cadastrada neste cais.</p>') +
        (des.espias ? "" : '<p class="mz-v">A posição da embarcação no cais é aproximada.</p>');
    } else {
      html = cab + '<p class="mz-v">' + (B.ok ? "Os cabeços e as defensas deste cais ainda não foram cadastrados." : "Este berço ainda não está ligado a nenhum cais cadastrado, ou o cais ainda não tem cabeços e defensas.") + '</p>';
    }
    el.innerHTML = '<div class="mz-card" tabindex="-1">' + html + '<div class="mz-f"><button type="button" class="mz-ok mz-x">Fechar</button></div></div>';
    el.hidden = false; document.body.classList.add("mz-on"); void el.offsetWidth; el.classList.add("on");
    var sc = el.querySelector("#mz-sc"); if(sc && des) sc.scrollLeft = Math.max(0, des.centro - sc.clientWidth/2);
    var ok = el.querySelector(".mz-ok"); if(ok) ok.focus();
  }
  document.addEventListener("click", function(e){
    var b = e.target.closest ? e.target.closest(".navmap") : null; if(!b) return;
    var box = document.getElementById("dots"); if(!box || !box.contains(b)) return;
    var i = Array.prototype.indexOf.call(box.children, b), lista = mapaPos(listOf("atracados")), d = lista[i];
    if(!d) return; e.stopPropagation(); abre(d.s, b);
  }, true);
})();
;

/* ################################ app.js ################################ */
/* =====================================================================
   CONFIGURAÇÃO — é só aqui que se mexe.
   ===================================================================== */
var CONFIG = {
  /* Código da planilha: o trecho entre /d/ e /edit no endereço dela. (bd_dockport_porto_A) */
  sheetId: PORTO.sheetId,

  /* BANCO ÚNICO: uma aba só (BANCO), uma linha por embarcação; a coluna "Situação" (Previsto, Fundeado,
     Atracado, Desatracado) decide em qual lista a embarcação aparece. Para voltar a ler 4 abas separadas,
     apague o bloco "banco" abaixo.
     "url": opcional. Se a aba BANCO foi publicada na web em CSV, cole o link aqui (é o caminho mais
     garantido; sem ele a página lê direto da planilha compartilhada). */
  banco: {sheet:"BANCO", url:""},

  /* (Só vale se o bloco "banco" acima for apagado.) Nome de cada aba, exatamente como aparece embaixo na planilha.
     "layout" diz em que colunas estão os dados (veja LAYOUTS abaixo).
     "url": opcional. Se a aba foi publicada na web em CSV, cole o link aqui. */
  tabs: {
    atracados:    {sheet:"ATRACADOS",    layout:"atracados", url:""},
    previstos:    {sheet:"PREVISTOS",    layout:"previstos", url:""},
    fundeados:    {sheet:"FUNDEADOS",    layout:"previstos", url:""},
    desatracados: {sheet:"DESATRACADOS", layout:"desatracados", url:""}
  },

  /* A página relê a planilha sozinha a cada tantos segundos. */
  api: PORTO.api,   /* cole aqui o endereço do Apps Script (termina em /exec). Com ele, entra o login por pessoa e a página passa a ler direto do Apps Script */
  diasDesatracados: 9999,   /* quantos dias os desatracados continuam aparecendo na lista */
  refreshSeconds: 60,

  /* Rodapé, na ordem: endereço, telefone, setor. O e-mail é opcional: deixe "" para não mostrar. */
  endereco: PORTO.endereco,
  telefones: PORTO.telefones,
  setor: PORTO.setor,
  emails: PORTO.emails,

  /* Responsável pelo preenchimento (aparece junto da data de atualização). Pode ser coordenador, gerente etc.
     Para trocar sem mexer no código: na aba BANCO, coluna Situação = RESPONSÁVEL; ao lado o nome e, nas colunas
     seguintes (em qualquer ordem, ambos opcionais), o cargo e o e-mail. Exemplo: RESPONSÁVEL | Maria Souza | Gerente de Operações | maria@... */
  responsavel: PORTO.responsavel
};

/* Posição de cada informação na linha da planilha (A = 0, B = 1, C = 2...). */
var LAYOUTS = {
  atracados: {chegada:0, saida:1, cais:2, navio:3, cbo:4, comp:5, calado:6, agencia:7, operador:8, carga:9, mod:10, origem:11, anterior:12, proximo:13, prev:14, mov:15},
  desatracados: {saida:0, cais:1, navio:2, cbo:3, comp:4, calado:5, agencia:6, operador:7, carga:8, mod:9, origem:10, anterior:11, proximo:12, prev:13, mov:13},
  previstos: {chegada:0, atracacao:1, saida:2, cais:3, navio:4, imo:5, comp:6, calado:7, agencia:8, operador:9, carga:10, mod:11, origem:12, anterior:13, proximo:14, prev:15}
};

/* ===== LEITURA DA PLANILHA ===== */
var TABS = [
  {id:"rascunhos",label:"Rascunhos"},   /* só aparece para quem é da previsão (acostagem) e entrou com login */
  {id:"previstos",label:"Previstas"},
  {id:"fundeados",label:"Fundeadas"},
  {id:"atracados",label:"Atracadas"},
  {id:"desatracados",label:"Desatracadas"}
];
/* Line-up (dentro do sistema): uma aba para cada situação (Rascunhos, Previstas, Fundeadas, Atracadas).
   "todas" NÃO é etapa da planilha: é montada em montaTodas() a partir das outras e já não tem aba. window.LU_MODO diz o que a barra de abas mostra:
   "lineup" (as etapas em andamento), "hist" (só Desatracadas, aba Histórico) ou vazio (página pública: as 5 etapas de sempre). */
var TABS_LU = [{id:"rascunhos",label:"Rascunhos"},{id:"previstos",label:"Previstas"},{id:"fundeados",label:"Fundeadas"},{id:"atracados",label:"Atracadas"},{id:"desatracados",label:"Desatracadas"}];   /* cada situação na sua própria aba (a lista única "Todas" saiu da tela) */
var ORD_ETAPA = ["atracados","fundeados","previstos","rascunhos"];
var ROT_SIT = {atracados:"Atracada",fundeados:"Fundeada",previstos:"Prevista",rascunhos:"Rascunho",desatracados:"Desatracada"};
var TELA_INICIAL = "atracados";   /* aba que abre por padrão, independente da ordem dos botões */

function parseCsv(text){
  var rows = [], row = [], cell = "", q = false, i = 0, c;
  text = String(text).replace(/^\uFEFF/,"");
  for(; i<text.length; i++){
    c = text[i];
    if(q){
      if(c==='"'){ if(text[i+1]==='"'){ cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if(c==='"'){ q = true; }
    else if(c===","){ row.push(cell); cell = ""; }
    else if(c==="\n" || c==="\r"){
      if(c==="\r" && text[i+1]==="\n") i++;
      row.push(cell); cell = ""; rows.push(row); row = [];
    } else cell += c;
  }
  if(cell!=="" || row.length){ row.push(cell); rows.push(row); }
  return rows;
}
function clean(v){
  v = String(v==null?"":v).trim();
  var u = v.toUpperCase();
  return (u==="N/I" || u==="N/A" || u==="-" ) ? "" : v;
}
function toNum(v){
  var s = String(v==null?"":v).trim().replace(/[^\d.,-]/g,""); if(!s) return 0;
  if(s.indexOf(",")>=0) s = s.replace(/\./g,"").replace(",",".");          /* 1.234,5 -> 1234.5 */
  else if(/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g,"");      /* 10.000 -> 10000 */
  var n = parseFloat(s); return isNaN(n)?0:n;
}
function cap(s){ return s ? s.charAt(0)+s.slice(1).toLowerCase() : s; }

/* ---- Carga com vários produtos: "BOBINAS DE AÇO / BARRILHA (GRANEL SÓLIDO + BIG BAGS)" ----
   Cada produto é separado por " / " e as embalagens ficam entre parênteses, ligadas por " + ".
   Para mudar a lista ou as abreviações, edite só EMBS: [nome completo, abreviação]. */
var EMBS = [["Granel sólido","GS"],["Granel líquido","GL"],["Sacos","SC"],["Big Bags","BB"],["Carga Geral","CG"],["Contêiner","CT"]];
var EMB_CG = 4, EMB_GL = 1, EMB_CT = 5;   /* posição de Carga Geral e de Granel líquido na lista acima */
/* Produtos que são combustível: ao digitar, a embalagem Granel líquido já vem marcada. */
function ehCombustivel(p){ return /diesel|gasolina|combustiv|querosene|\bqav\b|bunker|nafta|\bmgo\b|\bvlsfo\b|\bifo\b/.test(embNorm(p).toLowerCase()); }
/* ---- Etapa 2 das estatísticas: produtos padronizados (igual ao Code.gs; o servidor também padroniza ao salvar e ao ler) ----
   PRODUTOS_PADRAO é a lista oficial. ALIAS_PROD recolhe grafias antigas e abreviadas (chave: sem acento, maiúsculas, só letras e números). */
var PRODUTOS_PADRAO = ["AÇÚCAR","BARRILHA","BOBINAS DE AÇO","CLÍNQUER","COMBUSTÍVEL","CONTÊINERES","DIVERSOS","ETANOL","FERTILIZANTE","MALTE-CEVADA","MILHO","PRODUTOS SIDERÚRGICOS","RESÍDUOS SÓLIDOS","SULFATO","TRIGO","TRILHOS"];
var ALIAS_PROD = {"ACUCAR":"AÇÚCAR","MALTE":"MALTE-CEVADA","MALTE CEVADA":"MALTE-CEVADA","MALTE DE CEVADA":"MALTE-CEVADA","FERTILIZANTES":"FERTILIZANTE","FERTILIZ":"FERTILIZANTE","BOB ACO":"BOBINAS DE AÇO","BOBINA DE ACO":"BOBINAS DE AÇO","BOBINAS ACO":"BOBINAS DE AÇO","BOBINAS":"BOBINAS DE AÇO","COMBUSTIVEIS":"COMBUSTÍVEL","COMBUST":"COMBUSTÍVEL","CLINQUER":"CLÍNQUER","TRILHO":"TRILHOS","CONTEINER":"CONTÊINERES","CONTAINER":"CONTÊINERES","CONTAINERS":"CONTÊINERES","PRODUTO SIDERURGICO":"PRODUTOS SIDERÚRGICOS","ALCOOL":"ETANOL","RESIDUOS":"RESÍDUOS SÓLIDOS","RESIDUO SOLIDO":"RESÍDUOS SÓLIDOS","LIXO":"RESÍDUOS SÓLIDOS"};
function chaveProd(s){ return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim(); }
function prodPadrao(p){
  var k = chaveProd(p); if(!k) return String(p == null ? "" : p).trim();
  if(ALIAS_PROD[k]) return ALIAS_PROD[k];
  for(var i = 0; i < PRODUTOS_PADRAO.length; i++){ if(chaveProd(PRODUTOS_PADRAO[i]) === k) return PRODUTOS_PADRAO[i]; }
  return String(p).trim().toUpperCase();
}
function prodNaLista(p){ var c = prodPadrao(p); return PRODUTOS_PADRAO.indexOf(c) >= 0; }
var PROD_NCM = {}, PROD_GRUPO = {};   /* PROD_GRUPO: grupo (opcional) de cada produto, que junta produtos parecidos na lista */   /* PROD_NCM: começo do código NCM de cada produto da lista */   /* tipo de carga padrão de cada produto da lista (GS, GL, CG...), vindo da aba PRODUTOS */
function catalogoAplicar(lista){   /* a lista fechada de produtos vem do servidor a cada leitura de quem entrou; sem ela vale a lista acima */
  if(!lista || !lista.length) return;
  PRODUTOS_PADRAO = lista.map(function(x){ return x.nome; }); PROD_NCM = {}; PROD_GRUPO = {};
  lista.forEach(function(x){ if(x.grupo) PROD_GRUPO[x.nome] = x.grupo; if(x.ncm && x.ncm.length) PROD_NCM[x.nome] = x.ncm; });
}
function embNorm(s){ return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim(); }
function embStem(s){ return embNorm(s).replace(/(ES|S)$/, ""); }
function embIdx(t){   /* "BIG BAGS" -> 0; "gr" -> 4; desconhecido -> -1 */
  var n = embNorm(t), st = embStem(t);
  for(var i = 0; i < EMBS.length; i++){ if(n === EMBS[i][1] || st === embStem(EMBS[i][0])) return i; }
  if(n === "GR" || n === "GRANEL") return 0;   /* nome antigo (Granel / GR) = Granel sólido: registros já salvos continuam lendo certo */
  return -1;
}
function qtdLimpa(v, dec){ v = String(v == null ? "" : v).replace(/\./g, "").replace(dec ? /[^\d,]/g : /\D/g, ""); if(dec){ var i = v.indexOf(","); if(i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/,/g, ""); } return v; }
function qtdFmt(v){ v = qtdLimpa(v, true); if(!v) return ""; var p = v.split(","); p[0] = (p[0].replace(/^0+(?=\d)/, "") || "0").replace(/\B(?=(\d{3})+(?!\d))/g, "."); return p.join(","); }
function qtdNum(v){ var n = parseFloat(qtdLimpa(v, true).replace(",", ".")); return isNaN(n) ? 0 : n; }
function cargaParse(txt){   /* texto -> [{p:produto, e:[índices das embalagens], u:unidades (só contêiner/bobina), pu:peso unitário em t, t:toneladas}]; o que não for reconhecido fica como produto, sem perder nada */
  return String(txt == null ? "" : txt).split(/\s+\/\s+/).map(function(part){
    part = part.trim(); if(!part) return null;
    var u = "", pu = "", t = "", teu = "", mq = /^(.*?)\s*\[([^\[\]]*)\]$/.exec(part);
    if(mq){
      var ok = mq[2].split(/\s*·\s*/).every(function(x){ var m = /^([\d.,]+)\s*(T\/UN|UN|TEU|T)$/i.exec(x.trim()); if(!m) return false; var kk = m[2].toUpperCase(); if(kk === "UN") u = qtdFmt(m[1]); else if(kk === "T/UN") pu = qtdFmt(m[1]); else if(kk === "TEU") teu = qtdFmt(m[1]); else t = qtdFmt(m[1]); return true; });
      if(ok && mq[1]) part = mq[1]; else { u = ""; pu = ""; t = ""; teu = ""; }
    }
    var m = /^(.*?)\s*\(([^()]*)\)$/.exec(part);
    if(m){
      var idx = m[2].split(/\s*\+\s*/).map(embIdx);
      if(m[1] && idx.length && idx.every(function(i){ return i >= 0; })) return {p:m[1].trim(), e:idx.filter(function(i, j){ return idx.indexOf(i) === j; }).sort(function(a, b){ return a - b; }), u:u, pu:pu, t:t, teu:teu};
    }
    return {p:part, e:[], u:u, pu:pu, t:t, teu:teu};
  }).filter(Boolean);
}
/* Como a carga aparece para o público: PRODUTO-EMBALAGEM (ex.: BARRILHA-GS, BARRILHA-BB, DIVERSOS-CG).
   Produto com duas embalagens vira dois rótulos, ligados por " + ". Quantidades vão entre parênteses. */
function cargaRotulos(r){
  var P = String(r.p).trim().toUpperCase();
  return r.e.length ? r.e.map(function(i){ return P + "-" + EMBS[i][1]; }) : [P];
}
/* ---- Produtos da embarcação (linhas): cada produto tem sentido (descarga/embarque), característica, toneladas, operador, origem/destino e,
   só para quem está logado, cliente. O servidor (Code.gs) manda a lista em "cargas"; a embarcação só passa a ter "linhas" depois do toItem (edit.js). */
function numStr(x){ return (x === "" || x == null) ? "" : qtdFmt(String(x).replace(".", ",")); }
function linhaFront(l){   /* formato da API (embalagens em siglas, números) -> formato da tela (índices, textos formatados) */
  return {id:l.id, s:l.s || "", p:l.p || "", e:(l.e || []).map(embIdx).filter(function(i){ return i >= 0; }), u:numStr(l.u), pu:numStr(l.pu), teu:numStr(l.teu), t:numStr(l.t), m:numStr(l.m), cli:l.cli || "", op:l.op || "", od:l.od || "", n:l.n || "", w:l.w || "", wx:l.wx || "", wpor:l.wpor || "", wem:l.wem || "", wq:l.wq || "", tol:numStr(l.tol), src:l.src || "", mb:l.mb || "", am:l.am || null, amb:l.amb || ""};
}
function linhasDe(s){   /* sem lista vinda da API (leitura direta da planilha), monta a partir do texto da carga */
  if(s.linhas) return s.linhas;
  return cargaParse(s.carga).map(function(r, i){ return {id:"l" + i, s:s.mod === "EXPORTAÇÃO" ? "E" : "D", p:r.p, e:r.e, u:r.u, pu:r.pu, teu:r.teu, t:r.t, m:"", cli:"", op:"", od:""}; });
}
function opsDe(s){ var o = [], k = {}; linhasDe(s).forEach(function(l){ var v = String(l.op || "").trim(), c = v.toUpperCase(); if(v && !k[c]){ k[c] = 1; o.push(v); } }); return o; }
function somaSent(s, sent, campo){ var t = 0; linhasDe(s).forEach(function(l){ if(!sent || l.s === sent) t += qtdNum(l[campo || "t"]); }); return t; }
function subtotHtml(s, campo){   /* embarcação que descarrega e embarca: mostra o subtotal de cada sentido sem tirar o total da embarcação */
  var d = somaSent(s, "D", campo), e = somaSent(s, "E", campo);
  return d > 0 && e > 0 ? '<div class="meta">Descarga ' + num(d) + ' t · Embarque ' + num(e) + ' t</div>' : "";
}
function linhaQtd(l, lista){
  var t = qtdNum(l.t), q = [];
  if(l.m !== "" && (lista === "atracados" || lista === "desatracados")) q.push(lista === "atracados" && t > 0 ? num(qtdNum(l.m)) + " de " + num(t) + " t" : num(qtdNum(l.m)) + " t");
  else if(t > 0) q.push(num(t) + " t");
  if(l.u) q.push(l.u + " un");
  if(l.teu) q.push(l.teu + " TEU");
  return q.join(" · ");
}
/* ---- Natureza da carga: (Navegação: Importação de Mercosul), (exportação / longo curso), (descarga / cabotagem), (embarque / cabotagem) ----
   Cada produto da embarcação tem a sua própria origem/destino, então cada um é classificado separadamente:
   porto ou país do Brasil -> cabotagem (descarga/embarque) · Mercosul -> importação/exportação / mercosul · demais -> importação/exportação / longo curso. */
function navCarga(l, s){
  var t = String((l && l.od) || "").trim() || String((s && s.origem) || "").trim();
  if(!t) return null;
  var nv = navegacaoDe(t) || navegacaoPorRota([t]);
  if(!nv && typeof PORTOS_DB !== "undefined" && PORTOS_DB.estado === "" && typeof carregarPortos === "function") carregarPortos(function(){ renderAll(); });   /* porto fora das listas internas: busca o país na base mundial (uma vez) e redesenha */
  return nv;
}
function naturezaCarga(l, s){   /* {t:"importação / mercosul", exp:false} ou null se não der para saber a origem/destino */
  var nv = navCarga(l, s); if(!nv) return null;
  if(!s.linhas && /\+/.test(s.mod || "")) return null;   /* só o texto da planilha e modalidade mista: não dá para saber qual produto é qual */
  var sent = (l && l.s) || (s.mod === "EXPORTAÇÃO" ? "E" : s.mod === "IMPORTAÇÃO" ? "D" : ""); if(!sent) return null;
  var exp = sent === "E";
  return {exp:exp, ab:(nv.sigla === "CAB" ? (exp ? "EMB" : "DESC") : (exp ? "EXP" : "IMP")) + "-" + (nv.sigla === "CAB" ? "CB" : nv.sigla), t:(nv.sigla === "CAB" ? (exp ? "Embarque" : "Descarga") : (exp ? "Exportação" : "Importação")) + " de " + (nv.sigla === "CAB" ? "Cabotagem" : nv.sigla === "MS" ? "Mercosul" : "Longo Curso")};   /* ex.: Embarque de Cabotagem, Importação de Mercosul */
}
function naturezaDominante(s){   /* a natureza com MAIS toneladas decide a etiqueta da embarcação (empate: a do primeiro produto) */
  var ls = linhasDe(s), soma = {}, ordem = [], ref = {};
  ls.forEach(function(l){
    var n = naturezaCarga(l, s); if(!n) return;
    if(!(n.t in soma)){ soma[n.t] = 0; ordem.push(n.t); ref[n.t] = n; }
    soma[n.t] += qtdNum(l.t);
  });
  var best = null; ordem.forEach(function(t){ if(best === null || soma[t] > soma[best]) best = t; });
  return best === null ? null : ref[best];
}
function naturezaHtml(s){   /* abaixo da carga, no lugar de "Importação"/"Exportação" */
  var n = naturezaDominante(s); return n ? '<div class="meta cargo-nav">Navegação: <abbr title="' + esc(n.t) + '">' + esc(n.ab) + '</abbr></div>' : modPill(s.mod);   /* texto simples, sem balão */
}
function cargaHtmlL(s, lista){   /* cartão: um produto por linha, com ↓ descarga / ↑ embarque. O cliente só aparece para quem entrou. */
  var ed = typeof EDIT !== "undefined" && EDIT.on;
  var unico = linhasDe(s).length === 1;
  return linhasDe(s).map(function(l){
    var P = String(l.p).trim().toUpperCase(), rot = l.e.length ? l.e.map(function(i){ return '<abbr title="' + esc(EMBS[i][0]) + '">' + esc(P + "-" + EMBS[i][1]) + '</abbr>'; }).join(" + ") : esc(P);
    var ic = l.s ? '<span class="sent ' + (l.s === "E" ? "e" : "d") + '" title="' + (l.s === "E" ? "Embarque (exportação)" : "Descarga (importação)") + '">' + (l.s === "E" ? "↑" : "↓") + '</span> ' : "";
    var q = linhaQtd(l, unico ? "" : lista);   /* um produto só: o movimentado já está no total da embarcação, então fica só a tonelagem do produto */
    var sub = "";   /* abaixo do produto: "Origem: Buenos Aires (1.000 t)"; sem origem/destino cadastrado, só "(1.000 t)" */
    if(l.od) sub += (l.s === "E" ? "Destino: " : l.s ? "Origem: " : "Origem/destino: ") + esc(l.od);
    if(q) sub += (sub ? " " : "") + "(" + esc(q) + ")";
    return '<div class="cargo-l">' + ic + rot + (sub ? '<div class="meta cargo-o">' + sub + '</div>' : '') + (l.op ? '<div class="meta cargo-o cargo-op">Operador: ' + esc(l.op) + '</div>' : '') + (ed && l.cli ? '<div class="meta cli">Cliente: ' + esc(l.cli) + '</div>' : '') + '</div>';
  }).join("");
}
function cargaAbrevL(s){   /* texto simples (tabela e impressão; nunca leva o cliente): ↓ BARRILHA-GS (10.000 t) / ↑ AÇÚCAR-BB (4.500 t) (Navegação: Importação de Mercosul) */
  var n = naturezaDominante(s);
  return linhasDe(s).map(function(l){
    var P = String(l.p).trim().toUpperCase(), rot = l.e.length ? l.e.map(function(i){ return P + "-" + EMBS[i][1]; }).join(" + ") : P, q = linhaQtd(l, "");
    return (l.s ? (l.s === "E" ? "↑ " : "↓ ") : "") + rot + (q ? " (" + q + ")" : "");
  }).join(" / ") + (n ? " (Navegação: " + n.ab + ")" : "");
}
function legendaEmb(itens){   /* "BB = Big Bags · CG = Carga Geral": só as siglas que aparecem na lista mostrada */
  var usa = {};
  (itens || []).forEach(function(s){ if(s.tipo) return; linhasDe(s).forEach(function(r){ r.e.forEach(function(i){ usa[i] = 1; }); }); });
  var out = EMBS.filter(function(m, i){ return usa[i]; }).map(function(m){ return '<b>' + m[1] + '</b> = ' + m[0]; });
  var nv = {}; (itens || []).forEach(function(s){ if(s.tipo) return; var n = naturezaDominante(s); if(n) nv[n.ab] = n.t; });   /* siglas da navegação que aparecem na lista */
  Object.keys(nv).sort().forEach(function(k){ out.push('<b>' + k + '</b> = ' + nv[k]); });
  if((itens || []).some(function(s){ return ehCB(s.cais); })) out.push('<b>C/B</b> = a contra bordo (embarcação atracada ao lado de outra, e não direto no cais)');
  if((itens || []).some(function(s){ return s.cbo; })) out.push('<b>CBO</b> = Carimbo: número de registro que a embarcação recebe no porto a cada atracação');
  return out;
}
function legendaLista(l){   /* uma sigla por linha: sigla numa coluna, significado na outra */
  return '<ul class="legenda-l">' + l.map(function(t){ var p = t.split(' = '); return '<li>' + p[0] + '<span>' + p.slice(1).join(' = ') + '</span></li>'; }).join('') + '</ul>';
}
function legendaHtml(itens){
  var l = legendaEmb(itens); if(!l.length) return "";
  return '<div class="legenda legenda-emb"><p class="legenda-t">Legendas</p>' + legendaLista(l) + '</div>';
}

var DATE_RE = /^\d\d\/\d\d\/\d{4}/;

/* Lê as colunas pelo NOME do cabeçalho (cada aba pode ter colunas em posições diferentes). */
var HDR = {chegada:/chegada/, saida:/saida|desatrac/, cais:/^cais/, navio:/^navio|embarcac/, cbo:/^cbo/, imo:/^imo/, comp:/compr/, calado:/calado/, agencia:/agencia/, operador:/operador/, carga:/^carga/, mod:/modalidade/, origem:/proced|destino/, anterior:/anterior/, proximo:/proximo/, prev:/tonelagem.*prev|^prev.*ton/, mov:/movimentad/, ton:/^tonelagem$/, atracacao:/atracacao/};
function normH(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim(); }
function layoutPorCabecalho(rows){
  for(var i=0;i<Math.min(rows.length,8);i++){
    if(!/^(chegada|saida|previs)/.test(normH(rows[i][0]))) continue;
    var L = {};
    rows[i].forEach(function(h,c){ var t = normH(h); Object.keys(HDR).forEach(function(k){ if(L[k]==null && HDR[k].test(t)) L[k] = c; }); });
    if(L.ton!=null && L.mov==null){ L.mov = L.ton; L.prev = L.ton; }   /* aba com uma só coluna "Tonelagem" */
    return L.navio!=null ? L : null;
  }
  return null;
}
function recente(s){ var d = parseDate(s.saida||s.chegada); return !d || +d >= Date.now()-(CONFIG.diasDesatracados||7)*864e5; }

function mapRows(rows, layout){
  var L = LAYOUTS[layout] || LAYOUTS.atracados;
  L = layoutPorCabecalho(rows) || L;
  var items = [], aviso = "", atualizado = "";
  rows.forEach(function(r, idx){
    var a = String(r[0]||"").trim();
    if(/^NOTA/i.test(a)){ var t = String(r[1]||"").trim(); if(t) aviso = t; return; }
    if(idx<4 && !atualizado){
      for(var k=0;k<r.length;k++){ if(/^\d\d\/\d\d\/\d{4} \d\d:\d\d/.test(String(r[k]||"").trim())){ atualizado = String(r[k]).trim(); break; } }
    }
    if(!DATE_RE.test(a)) return;
    var navio = clean(r[L.navio]);
    if(!navio) return;
    var s = {
      chegada: L.chegada!=null ? a : "",
      saida: clean(r[L.saida]),
      atracacao: L.atracacao!=null ? clean(r[L.atracacao]) : "",
      cais: clean(r[L.cais]),
      navio: navio,
      cbo: L.cbo!=null ? clean(r[L.cbo]) : "",
      imo: L.imo!=null ? imoLimpo(clean(r[L.imo])) : "",
      comp: clean(r[L.comp]),
      calado: clean(r[L.calado]),
      agencia: clean(r[L.agencia]),
      operador: clean(r[L.operador]),
      carga: clean(r[L.carga]),
      mod: clean(r[L.mod]).toUpperCase(),
      origem: clean(r[L.origem]),
      anterior: clean(r[L.anterior]),
      proximo: clean(r[L.proximo]),
      prev: toNum(r[L.prev]),
      mov: L.mov!=null ? toNum(r[L.mov]) : 0,
      tipo: ""
    };
    s.row=idx+1; s.raw=r; s.modRaw=s.mod;
    if(s.mod!=="IMPORTAÇÃO" && s.mod!=="EXPORTAÇÃO" && !s.prev){
      var t2 = s.mod || s.carga;
      if(t2){ s.tipo = cap(t2); s.mod = ""; }
    }
    if(!/ m$/i.test(s.comp) && s.comp) s.comp += " m";
    items.push(s);
  });
  return {items:items, aviso:aviso, atualizado:atualizado};
}

function tabUrl(t){
  if(t.url) return t.url;
  return "https://docs.google.com/spreadsheets/d/"+encodeURIComponent(CONFIG.sheetId)+"/gviz/tq?tqx=out:csv&sheet="+encodeURIComponent(t.sheet);
}
function loadTab(id){
  var t = CONFIG.tabs[id];
  return fetch(tabUrl(t), {cache:"no-store"}).then(function(res){
    if(!res.ok) throw new Error("HTTP "+res.status);
    return res.text();
  }).then(function(text){
    if(/^\s*<(!doctype|html)/i.test(text)) throw new Error("login");
    var r = mapRows(parseCsv(text), t.layout);
    if(id==="desatracados") r.items = r.items.filter(recente);   /* só os últimos dias */
    return r;
  });
}

/* ===== BANCO ÚNICO (aba BANCO) =====
   Lê as colunas pelo NOME do cabeçalho, então a ordem das colunas na planilha pode mudar à vontade.
   Colunas esperadas: Situação, Previsão de Chegada, Previsão de Atracação, Atracação, Previsão Desatracação,
   Desatracação, Previsão de Cais, Cais Atracado, Navio, IMO, CBO, Compr., Calado, Agência de Navegação,
   Operador Portuário, Carga, Modalidade, Procedência / Destino da Carga, Porto Anterior, Próximo Porto,
   Tonelagem Prevista, Tonelagem Movimentada, Saldo, Tonelagem final. (Saldo é recalculado pela página.)
   DATA "Atualizado em" (topo da página): vem de uma linha da aba BANCO com Situação = ATUALIZADO e, ao lado, a data e hora
   (ex.: ATUALIZADO | 18/10/2026 14:30). Só muda quando o responsável alterar essa célula; sem essa linha a página mostra "—". */
var BCOL = {
  situacao:[/^situacao$/], navio:[/^navio/,/embarcac/], imo:[/^imo$/], cbo:[/^cbo$/],
  prevChegada:[/^previsao de chegada/], chegadaConf:[/^chegada confirmada/],
  prevAtrac:[/^previsao de atracacao/], atrac:[/^atracacao$/,/^chegada$/],
  prevSaida:[/^previsao (de )?(desatracacao|saida)/], saida:[/^desatracacao$/,/^saida$/],
  prevCais:[/^previsao de cais/], cais:[/^cais atracado/,/^cais$/],
  comp:[/^compr/], calado:[/^calado/], agencia:[/^agencia/], operador:[/^operador/], carga:[/^carga$/], mod:[/^modalidade/],
  origem:[/^proced|destino/], anterior:[/^porto anterior/], proximo:[/^proximo porto/],
  prev:[/^tonelagem prevista/], mov:[/^tonelagem movimentada/], final:[/^tonelagem final/],
  paxD:[/^passageiros desembarcados/], paxE:[/^passageiros embarcados/], triD:[/^tripulantes desembarcados/], triE:[/^tripulantes embarcados/],
  paxT:[/^passageiros em transito/], triT:[/^tripulantes em transito/]
};
function bancoCols(rows){
  for(var i=0;i<Math.min(rows.length,6);i++){
    var h = rows[i].map(normH);
    if(h.indexOf("situacao")<0 || !h.some(function(t){ return /^navio/.test(t); })) continue;
    var L = {hdr:i};
    Object.keys(BCOL).forEach(function(k){
      BCOL[k].forEach(function(re){ if(L[k]==null) h.forEach(function(t,c){ if(L[k]==null && re.test(t)) L[k] = c; }); });
    });
    return L;
  }
  return null;
}
function dataBR(v){   /* aceita 22/10/2026 07:00(:00) e 2026-10-22 07:00; devolve dd/mm/aaaa hh:mm */
  v = String(v==null?"":v).trim();
  var m = /^(\d\d\/\d\d\/\d{4})(?:[ T](\d\d:\d\d))?/.exec(v);
  if(m) return m[1]+(m[2]?" "+m[2]:"");
  m = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d:\d\d))?/.exec(v);
  return m ? m[3]+"/"+m[2]+"/"+m[1]+(m[4]?" "+m[4]:"") : "";
}
function sitDe(v){
  var t = normH(v);
  if(/^previst|^programad/.test(t)) return "previstos";
  if(/^fundead|^aguard|^ao largo/.test(t)) return "fundeados";
  if(/^desatrac/.test(t)) return "desatracados";
  if(/^atrac/.test(t)) return "atracados";
  return "";
}
function mapBanco(rows){
  var L = bancoCols(rows); if(!L) throw new Error("cabecalho");
  var by = {previstos:[], fundeados:[], atracados:[], desatracados:[]}, aviso = "", avisos = {geral:[], previstos:[], fundeados:[], atracados:[]}, resp = null, atualizado = "";
  rows.forEach(function(r, idx){
    if(idx <= L.hdr) return;
    var a = String(r[L.situacao]||"").trim();
    if(/^atualiza/.test(normH(a))){   /* linha "ATUALIZADO | 18/10/2026 14:30": a data só muda quando o responsável a altera na planilha */
      for(var k = L.situacao+1; k < r.length; k++){ var dv = dataBR(r[k]); if(dv){ atualizado = dv; break; } }
      return;
    }
    if(/^respons/.test(normH(a))){   /* linha "RESPONSÁVEL | nome | e-mail" */
      var rn = String(r[L.situacao+1]||"").trim();
      if(rn){
        resp = {nome:rn, cargo:"", email:""};
        [r[L.situacao+2], r[L.situacao+3]].forEach(function(v){ v = String(v||"").trim(); if(!v) return; if(v.indexOf("@")>=0) resp.email = v; else resp.cargo = v; });
      }
      return;
    }
    /* Avisos: coluna Situação = AVISO (geral, acima das abas) ou AVISO ATRACADOS / AVISO PREVISTOS / AVISO FUNDEADOS (só naquela aba); o texto vai na coluna ao lado. */
    var av = /^(nota|aviso)s?\s*[-:·]?\s*(previst|fundead|atracad)?/.exec(normH(a));
    if(av){
      var t = String(r[L.situacao+1]||"").trim();
      if(t){ var alvo = av[2] ? {previst:"previstos", fundead:"fundeados", atracad:"atracados"}[av[2]] : "geral"; avisos[alvo].push(t); if(alvo==="geral") aviso = t; }
      return;
    }
    var sit = sitDe(a);
    var g = function(k){ return L[k]==null ? "" : clean(r[L[k]]); };
    var d = function(k){ return L[k]==null ? "" : dataBR(r[L[k]]); };
    var navio = g("navio"); if(!sit || !navio) return;
    var prevL = sit==="previstos" || sit==="fundeados", desat = sit==="desatracados";
    var s = {
      chegada: prevL ? (d("chegadaConf") || d("prevChegada") || d("atrac")) : (d("atrac") || d("chegadaConf") || d("prevChegada")),
      atracacao: d("prevAtrac"),
      saida: desat ? (d("saida") || d("prevSaida")) : d("prevSaida"),
      cais: prevL ? (g("prevCais") || g("cais")) : (g("cais") || g("prevCais")),
      navio: navio, cbo: g("cbo"), imo: imoLimpo(g("imo")),
      comp: g("comp"), calado: g("calado"), agencia: g("agencia"), operador: g("operador"), carga: g("carga"),
      mod: g("mod").toUpperCase(), origem: g("origem"), anterior: g("anterior"), proximo: g("proximo"),
      prev: toNum(g("prev")), mov: toNum(desat ? g("final") : g("mov")), tipo: "",
      pd: toNum(g("paxD")), pe: toNum(g("paxE")), td: toNum(g("triD")), te: toNum(g("triE")), pt: toNum(g("paxT")), tt: toNum(g("triT"))   /* navio de passageiros: pessoas, não toneladas */
    };
    s.id = sit+"-"+(idx+1); s.row = idx+1; s.raw = r; s.modRaw = s.mod;
    if(s.mod!=="IMPORTAÇÃO" && s.mod!=="EXPORTAÇÃO" && !s.prev){
      var t2 = s.mod || s.carga;
      if(t2){ s.tipo = cap(t2); s.mod = ""; }
    }
    if(!/ m$/i.test(s.comp) && s.comp) s.comp += " m";
    by[sit].push(s);
  });
  if(typeof ord === "function") Object.keys(by).forEach(function(k){ by[k].sort(function(x, y){ return ord(k, x, y); }); });
  return {by:by, aviso:aviso, avisos:avisos, resp:resp, atualizado:atualizado};
}
function loadBanco(){
  var b = CONFIG.banco;
  var url = b.url || "https://docs.google.com/spreadsheets/d/"+encodeURIComponent(CONFIG.sheetId)+"/gviz/tq?tqx=out:csv&sheet="+encodeURIComponent(b.sheet);
  return fetch(url, {cache:"no-store"}).then(function(res){
    if(!res.ok) throw new Error("HTTP "+res.status);
    return res.text();
  }).then(function(text){
    if(/^\s*<(!doctype|html)/i.test(text)) throw new Error("login");
    return mapBanco(parseCsv(text));
  });
}
function refreshBanco(){
  return loadBanco().then(function(r){
    AVISOS = r.avisos; RESP = r.resp;
    var d = new Date();
    TABS.forEach(function(t){
      var items = r.by[t.id]; if(t.id==="desatracados") items = items.filter(recente);   /* só os últimos dias; o histórico fica na planilha */
      data[t.id] = {items:items, aviso:r.aviso, atualizado:r.atualizado}; errors[t.id] = false;
    });
    lastOk = p2(d.getHours())+":"+p2(d.getMinutes()); lastErr = ""; leituraOk();
  }).catch(function(e){ lastErr = String((e && e.message) || ""); falhou(); }).then(renderAll);
}
function nomeAba(id){ return (CONFIG.banco && !CONFIG.api) ? CONFIG.banco.sheet : ((CONFIG.tabs[id] || {}).sheet || "BANCO"); }

/* === INTERFACE === */
/* "Line-up" é o nome da consulta do público; para o porto, logado, o mesmo lugar é a gestão das Operações de Cais */
function nomeModulo(){ return EDIT.on ? "Operações de Cais" : "Line-up de embarcações"; }
var MES = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
var HEADS = {
  rascunhos:["Berço","Embarcação","Carga","Agência","Datas","Tonelagem prevista"],
  todas:["Berço","Embarcação","Carga","Agência","Datas","Carga / tonelagem"],
  atracados:["Berço","Embarcação","Carga","Agência","Datas","Carga movimentada"],
  previstos:["Berço","Embarcação","Carga","Agência","Datas","Tonelagem prevista"],
  fundeados:["Berço","Embarcação","Carga","Agência","Datas","Carga prevista"],
  desatracados:["Berço","Embarcação","Carga","Agência","Datas","Carga movimentada"]
};
var EMPTY = {
  rascunhos:"Nenhum rascunho. Use \"+ Nova embarcação\" para começar uma previsão; ela só vai para o público quando você publicar no MEP.",
  todas:"Nenhuma embarcação no momento.",
  atracados:"Nenhuma embarcação atracada no momento.",
  previstos:"Nenhuma embarcação prevista no momento.",
  fundeados:"Nenhuma embarcação fundeada no momento.",
  desatracados:"Nenhuma embarcação desatracada nesta lista."
};
var state = {tab:"atracados", q:"", f:{}, fopen:false};
var data = {};      /* id -> {items, aviso, atualizado} da última leitura boa */
var errors = {};    /* id -> true quando a última leitura falhou */
var lastOk = null, lastErr = "";
var RESP = null;     /* coordenador responsável lido da planilha; se não houver, vale CONFIG.responsavel */
var AVISOS = null;   /* avisos lidos da planilha: {geral:[], previstos:[], fundeados:[], atracados:[]} */

function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function $(id){return document.getElementById(id)}
function p2(n){return ("0"+n).slice(-2)}
function parseDate(s){
  var m = /^(\d\d)\/(\d\d)\/(\d{4})(?: (\d\d):(\d\d))?/.exec(s||"");
  return m ? new Date(+m[3],+m[2]-1,+m[1],+(m[4]||0),+(m[5]||0)) : null;
}
function fmt(s){
  var d = parseDate(s); if(!d) return "";
  var t = d.getDate()+" "+MES[d.getMonth()];
  if(d.getFullYear()!==new Date().getFullYear()) t += " "+d.getFullYear();
  return t+" · "+p2(d.getHours())+":"+p2(d.getMinutes());
}
function rel(s,verb){
  var d = parseDate(s); if(!d) return "";
  var h = (d - new Date())/36e5;
  if(h<=0) return "";
  var n = h<24 ? Math.max(1,Math.round(h)) : Math.round(h/24), un = h<24 ? "hora" : "dia";
  return verb+" em "+n+" "+un+(n===1 ? "" : "s");   /* 1 dia / 2 dias, 1 hora / 2 horas */
}
function num(n){return Number(n||0).toLocaleString("pt-BR")}
function modPill(m){   /* sem balão: só o texto da modalidade (usado quando não dá para saber a navegação da carga) */
  if(!m) return "";
  return '<div class="meta cargo-nav">'+String(m).split(" + ").map(function(x){ return esc(cap(x)); }).join(" + ")+'</div>';
}
function listOf(id){ return (data[id] && data[id].items) || []; }

/* IMO: tira espaços e o ".0" que a planilha às vezes coloca (9346811.0 -> 9346811) */
function imoLimpo(v){ return String(v == null ? "" : v).replace(/\s+/g, "").replace(/\.0+$/, ""); }
/* IMO vira link que abre o MAPA AO VIVO com a embarcação (nova guia). Só se o IMO tiver 6 ou 7 números.
   Para trocar o site do mapa, mude só IMO_MAPA_URL ({imo} é substituído pelo número). Alternativas:
     MarineTraffic (página da embarcação, posição mais recente): https://www.marinetraffic.com/en/ais/details/ships/imo:{imo}
     VesselFinder (mapa ao vivo; embarcação longe da costa pode aparecer com posição de dias atrás): https://www.vesselfinder.com/?imo={imo} */
var IMO_MAPA_URL = "https://www.marinetraffic.com/en/ais/details/ships/imo:{imo}";
function imoLink(imo){
  var n = imoLimpo(imo);
  if(!/^\d{6,7}$/.test(n)) return esc(n);
  return '<a class="imo-link" href="' + IMO_MAPA_URL.replace("{imo}", n) + '" target="_blank" rel="noopener noreferrer" title="Ver esta embarcação ao vivo no mapa">' + esc(n) + '</a>';
}
function dt(v){ return '<span class="dt">'+esc(fmt(v))+'</span>'; }   /* data inteira numa linha só: quem quebra é o rótulo, não a data */
/* Navio de passageiros: no lugar das toneladas, mostra quantas pessoas desembarcaram e embarcaram */
function paxEh(s){ return /passageir|cruzeir/.test(normH(s.modRaw)) || /passageir|cruzeir/.test(normH(s.tipo)); }
function paxHtml(s){
  function linha(rot, d, e, t){ return (d || e || t) ? '<div style="margin-bottom:4px"><span class="meta">'+rot+'</span>'+((d || e) ? '<div style="white-space:nowrap"><span class="sent d" title="Desembarque">↓</span><b>'+num(d)+'</b> <span class="sent e" title="Embarque">↑</span><b>'+num(e)+'</b></div>' : "")+(t ? '<div class="meta">'+num(t)+' em trânsito</div>' : "")+'</div>' : ""; }
  return linha("Passageiros", s.pd, s.pe, s.pt) + linha("Tripulantes", s.td, s.te, s.tt) || '<span class="meta">Movimentação de passageiros</span>';
}
function rowBase(s,lista){
  var prevList = lista==="rascunhos" || lista==="previstos" || lista==="fundeados", special = !!s.tipo;
  var pct = s.prev>0 ? Math.min(100,Math.round((s.mov||0)/s.prev*100)) : 0;
  var ops = opsDe(s), meta = [];   /* dados da embarcação, um embaixo do outro: nunca quebram no meio */
  function sp(r, v, mono){ return '<div><span>'+r+'</span> <b'+(mono?' class="mono"':'')+'>'+esc(v)+'</b></div>'; }
  if(s.cbo) meta.push(sp('<abbr title="Carimbo: registro que a embarcação recebe no porto a cada atracação">CBO (Carimbo)</abbr>', s.cbo, 1));
  meta.push('<div'+(ehCB(s.cais)?' title="Berço '+esc(caisBase(s.cais))+' · a contra bordo (atracada ao lado de outra embarcação)"':'')+'><span>Berço</span> <b>'+(s.cais?esc(s.cais):"—")+'</b></div>');   /* logo depois do carimbo */
  if(imoLimpo(s.imo)) meta.push('<div><span>IMO</span> <b class="mono">'+imoLink(s.imo)+'</b></div>');
  if(s.comp) meta.push(sp("Compr.", s.comp));
  if(s.calado) meta.push(sp("Calado", s.calado));
  if(prevList && s.anterior) meta.push(sp("Último porto", s.anterior));   /* o último porto fica junto da embarcação, não do peso */
  if(ehCB(s.cais)){ var hcb = typeof cbHost === "function" ? cbHost(s) : ""; meta.push(sp("A contra bordo de", hcb || "outra embarcação")); }
  var cargo = special
    ? '<div class="cargo">'+esc(String(s.tipo).toUpperCase())+'</div>'
    : '<div class="cargo" title="'+esc(cap(s.carga)||"")+'">'+(cargaHtmlL(s,lista)||"Não informada")+'</div>'+naturezaHtml(s)+(!s.linhas&&s.origem?'<div class="meta">'+(s.mod==="IMPORTAÇÃO"?"Origem":s.mod==="EXPORTAÇÃO"?"Destino":"Origem/destino")+': '+esc(s.origem)+'</div>':'');
  var when, prog;
  if(prevList){
    var chega = rel(s.chegada,"chega");
    when = '<div>'+(lista==="fundeados"?'Chegada confirmada ':'Previsão de chegada ')+dt(s.chegada)+'</div>'+(chega?'<div class="rel">'+esc(chega)+'</div>':'')+(s.atracacao?'<div>Previsão de atracação '+dt(s.atracacao)+'</div>':'')+(s.saida?'<div>Previsão de saída '+dt(s.saida)+'</div>':'');
    prog = '<div><b>'+num(s.prev)+'</b> t</div>'+subtotHtml(s);
  } else {
    when = '<div>Atracação '+dt(s.chegada)+'</div>'+
      (s.saida?'<div>Previsão de saída '+dt(s.saida)+'</div>'+(lista==="atracados"?'<div class="rel">'+esc(rel(s.saida,"sai"))+'</div>':''):'<div class="meta">Previsão de saída não informada</div>');
    if(special || !s.prev){ prog = '<span class="meta">Sem movimentação de carga</span>'; }
    else if(lista==="fundeados"){ prog = '<div><b>'+num(s.prev)+'</b> t previstas</div>'+subtotHtml(s); }
    else { prog = '<div class="bar"><i style="width:'+pct+'%"></i></div><div><b>'+num(s.mov)+'</b> de '+num(s.prev)+' t · '+pct+'%</div><div class="meta">Saldo '+num(s.prev-(s.mov||0))+' t</div>'+subtotHtml(s); }
  }
  if(lista==="desatracados"){
    when = (s.chegada?'<div>Atracação '+dt(s.chegada)+'</div>':'')+(s.saida?'<div>Saída '+dt(s.saida)+'</div>':'<div class="meta">Saída não informada</div>');
    if(!special && (s.mov||s.prev)) prog = '<div><b>'+num(s.mov||s.prev)+'</b> t movimentadas</div>'+(s.mov ? subtotHtml(s,"m") : subtotHtml(s));
  }
  if(paxEh(s)) prog = paxHtml(s);   /* passageiros: pessoas, não toneladas */
  return '<div class="row r2">'+
    '<div class="c-ship"><div class="ship">'+bandeiraHtml(s.nacionalidade)+esc(s.navio)+'</div><div class="specs">'+meta.join("")+'</div>'+
      '<div class="ag who"><span>Agência</span> <b>'+esc(s.agencia||"Não informada")+'</b>'+((special||!ops.length) && (ops.length||s.operador) ? '<span class="meta">Operador: '+esc(ops.length ? ops.join(" / ") : s.operador)+'</span>' : '')   /* sem operador (ex.: operação sem carga): não mostra nada */+'</div>'+
    '</div>'+
    '<div class="c-rest">'+
      '<div class="c-cargo"><span class="lab">Carga</span>'+cargo+'</div>'+
      '<div class="c-when when"><span class="lab">Datas</span>'+when+'</div>'+
      '<div class="c-prog prog"><span class="lab">'+esc(paxEh(s) ? "Passageiros e tripulantes" : HEADS[lista][5])+'</span>'+prog+'</div>'+
    '</div></div>';
}
/* matches() e fsort() ficam em js/filtros.js */
function todasAbas(){ return TABS.concat([{id:"todas",label:"Todas"}]); }
function tabsAtivas(){
  var m = window.LU_MODO;
  if(m === "lineup") return TABS_LU.filter(tabVisivel);
  if(m === "hist") return TABS.filter(function(t){ return t.id === "desatracados"; });
  return TABS.filter(tabVisivel);
}
/* a aba em exibição tem de existir na barra do momento (ex.: saiu do sistema e "todas" não existe na página pública) */
function ajustaAba(){
  var ids = tabsAtivas().map(function(t){ return t.id; });
  if(ids.indexOf(state.tab) < 0) state.tab = window.LU_MODO === "lineup" ? "atracados" : window.LU_MODO === "hist" ? "desatracados" : TELA_INICIAL;
}
/* junta as etapas em andamento numa lista só; cada embarcação guarda em _etapa onde está */
function montaTodas(){
  if(!ORD_ETAPA.some(function(id){ return data[id]; })){ delete data.todas; return; }
  var items = [];
  ORD_ETAPA.forEach(function(id){
    if(!data[id] || !tabVisivel({id:id})) return;
    var l = data[id].items.slice();
    if(id !== "atracados") l.sort(function(x, y){ var dx = parseDate(x.chegada), dy = parseDate(y.chegada); return dx && dy ? dx - dy : dx ? -1 : dy ? 1 : 0; });
    l.forEach(function(s){ s._etapa = id; items.push(s); });
  });
  var base = data.atracados || data.fundeados || data.previstos || {};
  data.todas = {items:items, aviso:base.aviso, atualizado:base.atualizado};
  errors.todas = !!(errors.atracados && errors.fundeados && errors.previstos);
}
function tabVisivel(t){ return t.id !== "rascunhos" || (typeof verRascunhos === "function" && verRascunhos()); }
/* Ícones das abas: traço fino, desenhados aqui mesmo (nada externo). Para trocar um, mude só o desenho da etapa. */
function icoAba(d){ return '<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>'; }
var TAB_ICO = {
  todas: icoAba('<path d="M4 6.5h16M4 12h16M4 17.5h16"/><circle cx="2.2" cy="6.5" r=".4"/><circle cx="2.2" cy="12" r=".4"/><circle cx="2.2" cy="17.5" r=".4"/>'),   /* família de ícones: o mesmo barquinho em todas as etapas, com um complemento que diz a situação */
  rascunhos: icoAba('<path d="M4.2 19.8l.9-3.9L16.6 4.4a2 2 0 0 1 2.8 2.8L7.9 18.9z"/><path d="M14.6 6.4l3 3"/>'),   /* lápis */
  previstos: icoAba('<rect x="3.5" y="5" width="17" height="15.5" rx="3.4"/><path d="M8 3.2v3.2M16 3.2v3.2"/><path d="M10.2 12.6v-1.8a.8.8 0 0 1 .8-.8h2a.8.8 0 0 1 .8.8v1.8"/><path d="M7.9 12.6h8.2l-.9 3.4a1.1 1.1 0 0 1-1.05.8h-4.3a1.1 1.1 0 0 1-1.05-.8z"/>'),   /* barco dentro do calendário */
  fundeados: icoAba('<path d="M9 9V5.4a1.2 1.2 0 0 1 1.2-1.2h3.6A1.2 1.2 0 0 1 15 5.4V9"/><path d="M5.6 9h12.8l-1.7 4.5a1.4 1.4 0 0 1-1.3.9H8.6a1.4 1.4 0 0 1-1.3-.9z"/><path d="M3 17.4c1.5 1.4 3 1.4 4.5 0s3-1.4 4.5 0 3 1.4 4.5 0 3-1.4 4.5 0M3 20.7c1.5 1.4 3 1.4 4.5 0s3-1.4 4.5 0 3 1.4 4.5 0 3-1.4 4.5 0"/>'),   /* barco sobre as ondas */
  atracados: icoAba('<path d="M5.4 12.2V8.6a1.1 1.1 0 0 1 1.1-1.1h3.6a1.1 1.1 0 0 1 1.1 1.1v3.6"/><path d="M2.6 12.2h11.2l-1.5 4.7a1.4 1.4 0 0 1-1.3.9H5.4a1.4 1.4 0 0 1-1.3-.9z"/><path d="M15.8 12.2h5.2M15.8 12.2v8"/><circle cx="16.9" cy="10.5" r="1.15" fill="currentColor" stroke="none"/>'),   /* barco junto ao cais (linha do casco) com o cabeço de amarração na ponta */
  desatracados: icoAba('<path d="M5.4 12.2V8.6a1.1 1.1 0 0 1 1.1-1.1h3.6a1.1 1.1 0 0 1 1.1 1.1v3.6"/><path d="M2.6 12.2h11.2l-1.5 4.7a1.4 1.4 0 0 1-1.3.9H5.4a1.4 1.4 0 0 1-1.3-.9z"/><path d="M16.6 13.4h5M19.2 10.8l2.6 2.6-2.6 2.6"/>')   /* barco seguindo em frente */
};
var TAB_SUB = {
  todas:"Atracadas, fundeadas e previstas, com a situação de cada uma",
  desatracados:"Já deixaram o cais"
};
function replay(el, cls){ if(!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
/* As abas são montadas UMA vez; depois só mudam número e seleção. Assim o bloco colorido (.tab-ind) desliza de verdade
   (a posição vem de --i e --n, e a cor da etapa de data-t na pasta) em vez de ser recriado a cada atualização. */
function renderTabs(){
  var vis = tabsAtivas(), box = $("tabs"), ids = vis.map(function(t){ return t.id; }), sig = ids.join(",");
  if(box.getAttribute("data-sig") !== sig){
    box.setAttribute("data-sig", sig);
    box.innerHTML = '<i class="tab-ind" aria-hidden="true"></i>' + vis.map(function(t){
      return '<button class="tab" role="tab" type="button" data-t="'+t.id+'" aria-controls="panel">'+(TAB_ICO[t.id]||"")+'<span class="tx"><span class="n"></span><span class="l">'+esc(t.label)+'</span></span></button>';
    }).join("");
  }
  box.className = "tabs" + (vis.length > 4 ? " t5" : "");
  var idx = 0;
  vis.forEach(function(t, i){
    var b = box.querySelector('.tab[data-t="'+t.id+'"]'); if(!b) return;
    var sel = t.id === state.tab; if(sel) idx = i;
    b.setAttribute("aria-selected", sel ? "true" : "false"); b.tabIndex = sel ? 0 : -1;
    var n = b.querySelector(".n"), d = data[t.id], v = d && d.items ? String(d.items.length) : "—";
    if(n.textContent !== v){ var primeira = n.textContent === ""; n.textContent = v; if(!primeira) replay(n, "bump"); }
  });
  box.style.setProperty("--n", vis.length); box.style.setProperty("--i", idx);
  if(window.SIS && SIS.abas){ var cont = {}; todasAbas().forEach(function(t){ var d = data[t.id]; cont[t.id] = d && d.items ? d.items.length : null; }); SIS.abas(state.tab, cont); }   /* menu do sistema: etapa atual e números */
  /* sentido da troca: para a direita se a nova aba está à direita da anterior */
  var antes = state._tabId, mudou = !!antes && antes !== state.tab;
  if(mudou){ var pi = ids.indexOf(antes); if(pi >= 0 && pi !== idx) state.dir = idx > pi ? 1 : -1; }
  state._tabId = state.tab;
  box.setAttribute("data-dir", state.dir < 0 ? "e" : "d");   /* sentido em que o azul das abas corre */
  var fo = $("folder"); if(fo) fo.setAttribute("data-t", state.tab);   /* o tom da etapa (bloco ativo, pontinho e barras de progresso) vem daqui */
  var cur = todasAbas().filter(function(t){ return t.id === state.tab; })[0], tt = $("ft-t");
  if(cur && tt){
    var novoTit = tt.textContent !== cur.label;
    tt.textContent = cur.label; $("ft-s").textContent = TAB_SUB[cur.id] || "";
    if(novoTit && mudou){ replay(tt, "swap"); replay($("ft-s"), "swap"); replay($("ft-dot"), "swap"); }
  }
}
/* Troca de aba com animação: a lista atual sai para um lado, a nova entra do lado oposto (o sentido segue a direção da troca). */
function trocarAba(id){
  if(id === state.tab) return;
  var el = $("panel"), calmo = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  state.tab = id; renderTabs();
  function fim(){
    clearTimeout(state._swap); state._swap = 0;
    el.classList.remove("leaving"); el.removeAttribute("data-leave");
    renderAvisos(); renderFilters(); renderPanel();
  }
  clearTimeout(state._swap);
  if(calmo || !el.firstElementChild){ fim(); return; }
  el.classList.remove("enter"); el.setAttribute("data-leave", state.dir < 0 ? "prev" : "next"); el.classList.add("leaving");
  state._swap = setTimeout(fim, 230);
}
var BERCOS = PORTO.bercos;
function ehCB(c){ return /\/\s*CB\s*$/i.test(String(c == null ? "" : c)); }                 /* "7 / CB": a contra bordo de outra embarcação, no berço 7 */
function caisBase(c){ return String(c == null ? "" : c).replace(/\s*\/\s*CB\s*$/i, "").trim(); }
function caisKeys(c){   /* "2" -> ["2"]; "0 E 1" -> ["00-TA","1"]; "7 / CB" -> ["7"]; "5-6" -> ["5","6"]; "T-37" -> ["T-37"]; "MARINA" -> []. Vale o que for berço do desenho do porto (BERCOS). */
  var out = [];
  function tenta(t){
    var k = (t === "TA" || /^0+$/.test(t)) ? "00-TA" : (/^\d+$/.test(t) ? String(parseInt(t, 10)) : t);
    if(BERCOS.indexOf(k) < 0) return false;
    if(out.indexOf(k) < 0) out.push(k); return true;
  }
  String(c == null ? "" : c).toUpperCase().split(/[^A-Z0-9._-]+/).forEach(function(t){
    if(!t || tenta(t)) return;
    if(t.indexOf("-") > 0) t.split("-").forEach(function(p){ if(p) tenta(p); });   /* "5-6": os dois berços */
  });
  return out;
}
function renderBerths(){ if(typeof renderMapa === "function") renderMapa(); }   /* a antiga grade "Ocupação dos berços" saiu; o mapa é a ocupação */
var LOTE = 20;
function renderPanel(){
  if(state.tab !== "desatracados" && state.q){ state.q = ""; $("q").value = ""; }   /* sem pesquisa nesta aba: nada fica filtrando escondido */
  var id = state.tab, el = $("panel");
  if(el.classList.contains("leaving")) return;   /* a lista anterior ainda está saindo; a troca termina em trocarAba() */
  el.classList.remove("enter");   /* animação de entrada só quando a aba muda (ou na 1ª abertura), não a cada atualização automática */
  if(data[id] && state._abaVista !== id){ state._abaVista = id; el.setAttribute("data-dir", state.dir < 0 ? "prev" : "next"); void el.offsetWidth; el.classList.add("enter"); }   /* só conta como "vista" depois que os dados chegaram */
  el.classList.remove("wide");   /* só a tabela completa usa a largura quase total da tela */
  var ms = document.getElementById("mapa-sec"); if(ms) ms.hidden = (id !== "atracados" && id !== "todas") || !(typeof mapaTem === "function" && mapaTem());
   /* mapa só faz sentido para quem está atracado */
  if(typeof syncView === "function") syncView();
  if(!data[id]){
    state.n = null; renderFsum();
    el.innerHTML = errors[id]
      ? '<div class="empty">Não foi possível ler a aba '+esc(nomeAba(id))+'. Veja a mensagem no topo da página.</div>'
      : '<div class="loading" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span><span class="loading-t">Carregando dados</span></div>';
    return;
  }
  var all = data[id].items, items = fsort(all.filter(matches));
  state.n = [items.length, all.length]; renderFsum();
  /* a lista mostra LOTE por vez (o Histórico tem centenas); trocar de aba, busca, filtro ou modo volta ao início. A impressão continua com todas */
  var chave = id + "|" + viewOf(id) + "|" + state.q + "|" + JSON.stringify(fget(id)), total = items.length;
  if(state.loteDe !== chave){ state.loteDe = chave; state.lote = LOTE; }
  items = items.slice(0, state.lote);
  var mais = total > items.length ? '<div class="mais"><span>Mostrando <b>' + items.length + '</b> de <b>' + total + '</b> embarcações</span><button type="button" class="btn" data-mais>Carregar mais ' + Math.min(LOTE, total - items.length) + '</button></div>' : '';
  if(!items.length){
    el.innerHTML = '<div class="empty">'+(all.length ? 'Nenhuma embarcação encontrada com esses filtros.<br><button class="fclear" type="button" data-clearall>Limpar filtros</button>' : EMPTY[id])+'</div>';
    return;
  }
  if(viewOf(id)==="tabela"){ el.innerHTML = tabelaHtml(id, items) + legendaHtml(items) + mais; el.classList.add("wide"); return; }
  var ed = typeof EDIT !== "undefined" && EDIT.on;   /* editor logado: coluna extra "Botões de ação" */
  el.innerHTML = '<div class="row head'+(ed ? ' ed' : '')+'">'+HEADS[id].map(function(h){return '<div>'+h+'</div>'}).join("")+(ed ? '<div class="h-acts">Botões de ação</div>' : '')+'</div>' +
    (id === "todas" ? gruposTodas(items) : items.map(function(s){ return row(s,id); }).join("")) + legendaHtml(items) + mais;
}
/* "Todas": uma faixa de título por situação (Atracadas, Fundeadas, Previstas, Rascunhos). Dentro de cada faixa vale a ordem escolhida nos filtros. */
function gruposTodas(items){
  return ORD_ETAPA.map(function(et){
    var g = items.filter(function(s){ return s._etapa === et; }); if(!g.length) return "";
    return '<div class="grp-t st-'+et+'" role="heading" aria-level="3"><span class="sitchip st-'+et+'">'+esc(ROT_SIT[et] || et)+'</span><b>'+g.length+'</b></div>' + g.map(function(s){ return row(s, et); }).join("");
  }).join("");
}
function avisoHtml(rot, txt){
  if(txt === txt.toUpperCase()){ txt = txt.toLowerCase(); txt = txt.charAt(0).toUpperCase()+txt.slice(1); }
  return '<div class="aviso"><strong>'+esc(rot)+'</strong><span>'+esc(txt)+'</span></div>';
}
function renderAvisos(){
  var ger = AVISOS ? AVISOS.geral : (data.atracados && data.atracados.aviso ? [data.atracados.aviso] : []);
  if(window.Comunicado) Comunicado.mostrar(ger);   /* janela de destaque (js/comunicado.js) */
  var lista = AVISOS && AVISOS[state.tab] ? AVISOS[state.tab] : [];
  var nome = todasAbas().filter(function(t){ return t.id===state.tab; })[0];
  var ta = $("tabnotice"); ta.hidden = !lista.length;
  ta.innerHTML = lista.map(function(t){ return avisoHtml("Aviso · "+(nome?nome.label:""), t); }).join("");
}
var ICO_MAIL = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>';
var ICO_TEL = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>';
function telHref(t){ var d = String(t||"").replace(/\D/g,""); return "tel:"+(d.length>=10 && d.slice(0,2)!=="55" ? "+55" : "+")+d; }
/* Gaveta de informações (celular): responsável + contatos, em botões que ligam / escrevem / abrem o mapa */
function pill(href, ico, txt, ext){ return '<a class="ms-btn" href="'+href+'"'+(ext?' target="_blank" rel="noopener noreferrer"':'')+'>'+ico+'<span>'+esc(txt)+'</span></a>'; }
function renderSheetResp(rp){
  var box = $("ms-resp"); box.hidden = !(rp && rp.nome);
  if(box.hidden) return;
  var ini = rp.nome.split(/\s+/).filter(Boolean); ini = (ini[0].charAt(0) + (ini.length>1 ? ini[ini.length-1].charAt(0) : "")).toUpperCase();
  $("ms-av").textContent = ini; $("ms-rn").textContent = rp.nome; $("ms-rc").textContent = rp.cargo || "";
  var l = [];
  if(rp.telefone) l.push(pill(telHref(rp.telefone), ICO_TEL, rp.telefone));
  if(rp.email) l.push(pill("mailto:"+esc(rp.email), ICO_MAIL, rp.email));
  $("ms-rl").innerHTML = l.join(""); $("ms-rl").hidden = !l.length;
}
function renderSheetPorto(){
  $("ms-setor").textContent = CONFIG.setor || "";
  var a = $("ms-end"); a.textContent = (CONFIG.endereco || "").replace(/(\d{5})-(\d{3})/, "$1‑$2");   /* hífen sem quebra: o CEP não parte no meio */ a.hidden = !CONFIG.endereco;
  a.href = "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(CONFIG.endereco || "");
  var l = [];
  if(CONFIG.telefones) l.push(pill(telHref(CONFIG.telefones), ICO_TEL, CONFIG.telefones));
  if(CONFIG.emails) l.push(pill("mailto:"+esc(CONFIG.emails), ICO_MAIL, CONFIG.emails));
  $("ms-pl").innerHTML = l.join("");
}
function sheet(open){
  var s = $("msheet"), b = $("btn-info");
  if(open){ s.hidden = false; requestAnimationFrame(function(){ s.classList.add("on"); }); document.documentElement.classList.add("ms-lock"); b.setAttribute("aria-expanded","true"); var x = s.querySelector(".ms-x"); if(x) x.focus(); }
  else { s.classList.remove("on"); document.documentElement.classList.remove("ms-lock"); b.setAttribute("aria-expanded","false"); setTimeout(function(){ if(!s.classList.contains("on")) s.hidden = true; }, 260); b.focus(); }
}
$("btn-info").addEventListener("click", function(){ sheet(true); });
$("msheet").addEventListener("click", function(e){ if(e.target.closest("[data-close]")) sheet(false); });
document.addEventListener("keydown", function(e){ if(e.key === "Escape" && !$("msheet").hidden) sheet(false); });
/* sombra do cabeçalho só depois que a página rola */
(function(){ var t = document.querySelector(".top"), on = false;
  function f(){ var v = window.scrollY > 4; if(v !== on){ on = v; t.classList.toggle("stuck", v); } }
  window.addEventListener("scroll", f, {passive:true}); f(); })();
/* Alturas do cabeçalho fixo (e do aviso de erro, se houver): o menu de situações se apoia nelas (ver abas.css) */
function syncTop(){
  var t = document.querySelector(".top"), w = $("warn"), root = document.documentElement.style;
  var h = t ? t.offsetHeight : 0;
  root.setProperty("--top-h", h+"px");
  root.setProperty("--hdr-h", (h + (w && !w.hidden ? w.offsetHeight : 0))+"px");
}
syncTop(); window.addEventListener("resize", syncTop); window.addEventListener("load", syncTop);
if(window.ResizeObserver){ var _ro = new ResizeObserver(syncTop); _ro.observe(document.querySelector(".top")); _ro.observe($("warn")); }
/* a dica "deslize" do mapa some assim que a pessoa mexe nele */
(function(){ var w = document.querySelector(".mapa-wrap"), c = document.querySelector(".mapa-card"); if(w && c) w.addEventListener("scroll", function(){ c.classList.add("moved"); }, {once:true, passive:true}); })();
function renderHead(){
  var base = data.atracados || data.previstos || null;
  var stampTxt = (base && base.atualizado) || "—";
  $("stamp").textContent = stampTxt;
  $("stamp-m").textContent = stampTxt; $("ms-stamp").textContent = stampTxt;
  renderAvisos();
  var rp = RESP || CONFIG.responsavel, rb = $("resp"); rb.hidden = !(rp && rp.nome);
  renderSheetResp(rp);
  if(!rb.hidden){
    $("resp-n").textContent = rp.nome;
    $("resp-c").textContent = rp.cargo ? " · "+rp.cargo : "";
    var ct = [];
    if(rp.email) ct.push('<a class="ct" href="mailto:'+esc(rp.email)+'">'+ICO_MAIL+esc(rp.email)+'</a>');
    if(rp.telefone) ct.push('<a class="ct" href="'+telHref(rp.telefone)+'">'+ICO_TEL+esc(rp.telefone)+'</a>');
    $("resp-ct").innerHTML = ct.join(""); $("resp-ct").hidden = !ct.length;
  }
  var bad = TABS.filter(function(t){return errors[t.id] && tabVisivel(t)}).map(function(t){return nomeAba(t.id)}).filter(function(n,i,a){return a.indexOf(n)===i});
  var w = $("warn");
  $("live").classList.toggle("off", bad.length > 0);   /* pontinho âmbar quando a última leitura falhou */
  if(bad.length){
    w.hidden = false;
    $("warn-t").textContent = "Não foi possível ler "+(bad.length>1?"as abas ":"a aba ")+bad.join(", ")+". Confira se a planilha está compartilhada como \"Qualquer pessoa com o link\" (leitor) e se o nome da aba está igual ao da planilha."+(lastErr==="cabecalho"?" A primeira linha da aba precisa ter as colunas Situação e Nome da Embarcação.":"")+(lastOk?" Os dados abaixo são da última leitura, às "+lastOk+".":"");
  } else w.hidden = true;
}
function renderAll(){ montaTodas(); ajustaAba(); renderHead(); syncTop(); renderTabs(); renderBerths(); renderFilters(); renderPanel(); }

/* Falha de leitura NÃO vira aviso vermelho na hora. Ao voltar de outro app/aba a rede ainda está acordando e várias leituras
   (volta à aba, relógio automático, nova tentativa) falham juntas por alguns segundos. Por isso:
   · só existe UMA leitura por vez (as demais esperam);
   · a falha é contada por TEMPO: o aviso só aparece se nada for lido por mais de 45 s (ou se ainda não há nenhum dado para mostrar);
   · enquanto falha, tenta de novo sozinho (3 s, 6 s, 9 s, 10 s...). */
var PACIENCIA_MS = 45000;
var falhas = 0, _retry = null, _t0 = 0, _lendo = false, _de = 0, _pend = false;
function leituraOk(){ falhas = 0; _t0 = 0; clearTimeout(_retry); }
function falhou(){
  falhas++; if(!_t0) _t0 = Date.now();
  var persiste = Date.now() - _t0 > PACIENCIA_MS;
  TABS.forEach(function(t){ errors[t.id] = !data[t.id] || persiste; });
  clearTimeout(_retry); _retry = setTimeout(refresh, Math.min(10, 3 * falhas) * 1000);
}
function refresh(){
  if(_lendo && Date.now() - _de < 20000){ _pend = true; return Promise.resolve(); }   /* já há uma leitura em andamento */
  _lendo = true; _de = Date.now();
  function fim(){ _lendo = false; if(_pend){ _pend = false; refresh(); } }
  return Promise.resolve(lerAgora()).then(fim, fim);
}
function lerAgora(){
  if(CONFIG.api) return refreshApi();
  if(CONFIG.banco) return refreshBanco();
  var jobs = TABS.map(function(t){
    return loadTab(t.id).then(function(r){ data[t.id] = r; errors[t.id] = false; return true; },
                              function(){ errors[t.id] = !data[t.id]; return false; });
  });
  return Promise.all(jobs).then(function(oks){
    if(oks.some(Boolean)){ var d = new Date(); lastOk = p2(d.getHours())+":"+p2(d.getMinutes()); leituraOk(); }
    else falhou();
    renderAll();
  });
}

$("tabs").addEventListener("click",function(e){
  var b = e.target.closest(".tab"); if(!b) return;
  trocarAba(b.getAttribute("data-t"));
});
$("tabs").addEventListener("keydown",function(e){   /* setas, Home e End percorrem as abas */
  var k = e.key; if(k !== "ArrowLeft" && k !== "ArrowRight" && k !== "Home" && k !== "End") return;
  var bs = Array.prototype.slice.call($("tabs").querySelectorAll(".tab")), i = bs.indexOf(document.activeElement); if(i < 0) return;
  e.preventDefault();
  i = k === "Home" ? 0 : k === "End" ? bs.length - 1 : (i + (k === "ArrowRight" ? 1 : -1) + bs.length) % bs.length;
  trocarAba(bs[i].getAttribute("data-t")); bs[i].focus();
});
$("q").addEventListener("input",function(e){ state.q = e.target.value.trim().toLowerCase(); renderPanel(); });
(function(){
  var row = document.querySelector(".tools-row"), q = $("q"), x = $("q-x");
  function celular(){ return window.matchMedia && window.matchMedia("(max-width:700px)").matches; }
  function fechar(limpar){ row.classList.remove("busca-on"); if(limpar && q.value){ q.value = ""; state.q = ""; renderPanel(); } }
  q.addEventListener("focus", function(){ if(celular()) row.classList.add("busca-on"); });
  q.addEventListener("blur", function(){ if(!q.value) setTimeout(function(){ if(document.activeElement !== q) fechar(false); }, 150); });
  x.addEventListener("click", function(){ fechar(true); q.blur(); });
})();
document.addEventListener("visibilitychange",function(){ if(!document.hidden) refresh(); });

function renderRodape(){   /* endereço, telefone, setor e e-mail do rodapé; roda de novo quando a configuração do porto muda */
  $("f-end").textContent = CONFIG.endereco || "";
  $("f-tel").innerHTML = CONFIG.telefones ? '<a href="'+telHref(CONFIG.telefones)+'">'+esc(CONFIG.telefones)+'</a>' : "";
  $("f-setor").textContent = CONFIG.setor || "";
  if(CONFIG.emails){ $("f-mail").innerHTML = '<a href="mailto:'+esc(CONFIG.emails)+'">'+esc(CONFIG.emails)+'</a>'; $("f-mail-box").hidden = false; }
  else $("f-mail-box").hidden = true;
}
renderRodape();
renderSheetPorto();
state.tab = TELA_INICIAL;
renderAll();
refresh();
setInterval(refresh, Math.max(15, CONFIG.refreshSeconds)*1000);

/* Girar o aparelho ou redimensionar a janela cruzando os 700px troca o layout (cartões do celular x tabela do computador) */
if(window.matchMedia){ var _mq = window.matchMedia("(max-width:700px)"); (_mq.addEventListener ? _mq.addEventListener("change", function(){ renderAll(); }) : _mq.addListener(function(){ renderAll(); })); }
;

/* ################################ links.js ################################ */
/* Acesso rápido: o brilho do cartão acompanha o ponteiro (só enfeite; sem isso os atalhos funcionam igual). */
(function(){
  if(!window.matchMedia || !matchMedia("(hover:hover)").matches) return;
  var g = document.getElementById("lk-grid"); if(!g) return;
  g.addEventListener("pointermove", function(e){
    var c = e.target.closest ? e.target.closest(".lk-card") : null; if(!c) return;
    var r = c.getBoundingClientRect();
    c.style.setProperty("--mx", (e.clientX - r.left) + "px"); c.style.setProperty("--my", (e.clientY - r.top) + "px");
  });
})();

/* ===== Acesso rápido editável (só administrador, no modo edição) =====
   Os 10 atalhos originais continuam no index.html (servem de padrão e de plano B). Quando a aba LINKS da planilha tem atalhos,
   a lista que vem do servidor (j.links, ver Code.gs) substitui os do HTML. Quem não é administrador só vê os cartões, como antes. */
var LK_PADRAO = null, LK_ATUAL = null, LK_ASSINA = "", LK_EDIT = false;
var LK_LAPIS = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 19.8l.9-3.9L16.6 4.4a2 2 0 0 1 2.8 2.8L7.9 18.9z"/><path d="M14.6 6.4l3 3"/></svg>';
var LK_ELO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
function lkEsc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function lkUrlOk(u){ return /^https?:\/\/[^\s<>"']+$/i.test(String(u || "")); }
function lkLerDom(){   /* os cartões que estão na página agora, no formato da lista */
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll("#lk-grid .lk-card"), function(a){
    var im = a.querySelector("img.lk-logo"), tx = a.querySelector(".lk-tx"), b = tx && tx.querySelector("b"), sp = tx && tx.querySelector("span"), em = tx && tx.querySelector("em");
    out.push({nome: b ? b.textContent : "", desc: sp ? sp.textContent : "", etiqueta: em ? em.textContent : "", url: a.getAttribute("href") || "", icone: im ? (im.getAttribute("src") || "").replace(/\?.*$/, "") : ""});
  });
  return out;
}
function lkCartao(l, i){
  var logo = l.icone ? '<img class="lk-logo" src="' + lkEsc(l.icone) + '" alt="" loading="lazy" decoding="async">' : LK_ELO;
  return '<li><a class="lk-card" href="' + lkEsc(lkUrlOk(l.url) ? l.url : "#") + '" target="_blank" rel="noopener noreferrer" aria-label="' + lkEsc(l.nome) + ' (abre em nova guia)">' +
    '<span class="lk-ic' + (l.icone ? ' lk-ic--logo' : '') + '" aria-hidden="true">' + logo + '</span>' +
    '<span class="lk-tx"><b>' + lkEsc(l.nome) + '</b>' + (l.desc ? '<span>' + lkEsc(l.desc) + '</span>' : '') + (l.etiqueta ? '<em>' + lkEsc(l.etiqueta) + '</em>' : '') + '</span>' +
    '<span class="lk-go" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></svg></span></a>' +
    (LK_EDIT ? '<button class="lk-ed" type="button" data-i="' + i + '" title="Editar este atalho" aria-label="Editar o atalho ' + lkEsc(l.nome) + '">' + LK_LAPIS + '</button>' : '') + '</li>';
}
function lkPintar(){
  var g = document.getElementById("lk-grid"); if(!g) return;
  var lista = LK_ATUAL || LK_PADRAO || [];
  var ass = JSON.stringify(lista) + (LK_EDIT ? "|e" : "");
  var head = document.querySelector(".f-lk-head"), bt = document.getElementById("lk-edit");
  if(LK_EDIT && head && !bt){
    bt = document.createElement("button"); bt.id = "lk-edit"; bt.type = "button"; bt.className = "lk-edit-btn";
    bt.innerHTML = LK_LAPIS + " Editar atalhos"; bt.addEventListener("click", function(){ linksEditor(); }); head.appendChild(bt);
  }
  if(bt) bt.hidden = !LK_EDIT;
  if(ass === LK_ASSINA) return;   /* nada mudou: não redesenha (evita repetir a animação a cada leitura) */
  LK_ASSINA = ass;
  g.innerHTML = lista.map(lkCartao).join("");
}
function linksAplicar(lista){   /* chamado a cada leitura do servidor; lista vazia/ausente = atalhos do index.html */
  LK_ATUAL = (Array.isArray(lista) && lista.length) ? lista.filter(function(l){ return l && l.nome && lkUrlOk(l.url); }) : null;
  if(LK_ATUAL && !LK_ATUAL.length) LK_ATUAL = null;
  lkPintar();
}
function linksModo(){
  LK_EDIT = !!(typeof EDIT !== "undefined" && EDIT.on && EDIT.admin);
  lkPintar();
}
function linksEditor(foco){
  if(!(typeof EDIT !== "undefined" && EDIT.on && EDIT.admin)) return;
  var L = (LK_ATUAL || LK_PADRAO || []).map(function(l){ return {nome: l.nome, desc: l.desc || "", etiqueta: l.etiqueta || "", url: l.url, icone: l.icone || ""}; });
  var d = dlg('<h2>Acesso rápido</h2><p>Os atalhos que aparecem no rodapé da página, na ordem em que aparecem. Só administradores alteram. A mudança vale para todo mundo na hora.</p>' +
    '<div id="lkl" class="lkl"></div>' +
    '<div class="btns lktop"><button class="btn" id="lk-add" type="button">+ Adicionar atalho</button><button class="btn ghost" id="lk-rst" type="button">Restaurar padrão</button></div>' +
    '<div class="msg" id="lkmsg"></div>' +
    '<div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn pri" id="lk-ok" type="button">Salvar atalhos</button></div>', true);
  function ler(){
    Array.prototype.forEach.call(d.querySelectorAll(".lkr"), function(r, i){
      ["nome", "desc", "etiqueta", "url"].forEach(function(k){ L[i][k] = r.querySelector('[data-k="' + k + '"]').value.trim(); });
    });
  }
  function pintar(f){
    d.querySelector("#lkl").innerHTML = L.map(function(l, i){
      return '<div class="lkr" data-i="' + i + '"><div class="lkr-h"><span class="lkr-n">' + (i + 1) + '</span>' +
        '<span class="lkr-t">' + lkEsc(l.nome || "Novo atalho") + '</span>' +
        '<span class="lkr-b"><button type="button" class="btn ico" data-a="up" data-i="' + i + '" title="Mover para cima"' + (i === 0 ? " disabled" : "") + '>↑</button>' +
        '<button type="button" class="btn ico" data-a="down" data-i="' + i + '" title="Mover para baixo"' + (i === L.length - 1 ? " disabled" : "") + '>↓</button>' +
        '<button type="button" class="btn ico dng" data-a="del" data-i="' + i + '" title="Remover este atalho">✕</button></span></div>' +
        '<div class="fg"><label><span>Nome *</span><input data-k="nome" maxlength="60" autocomplete="off" value="' + lkEsc(l.nome) + '"></label>' +
        '<label><span>Etiqueta (texto pequeno, opcional)</span><input data-k="etiqueta" maxlength="40" autocomplete="off" value="' + lkEsc(l.etiqueta) + '"></label>' +
        '<label class="w"><span>Endereço (link) *</span><input data-k="url" type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://" value="' + lkEsc(l.url) + '"></label>' +
        '<label class="w"><span>Descrição (opcional)</span><input data-k="desc" maxlength="140" autocomplete="off" value="' + lkEsc(l.desc) + '"></label></div></div>';
    }).join("");
    if(f != null){ var r = d.querySelector('.lkr[data-i="' + f + '"]'); if(r){ r.scrollIntoView({block: "center"}); var inp = r.querySelector('[data-k="' + (L[f].nome ? "url" : "nome") + '"]'); if(inp) inp.focus(); } }
  }
  d.addEventListener("click", function(e){
    var b = e.target.closest("[data-a]"); if(!b) return;
    ler(); var i = +b.getAttribute("data-i"), a = b.getAttribute("data-a");
    if(a === "up" && i > 0){ L.splice(i - 1, 0, L.splice(i, 1)[0]); pintar(i - 1); }
    else if(a === "down" && i < L.length - 1){ L.splice(i + 1, 0, L.splice(i, 1)[0]); pintar(i + 1); }
    else if(a === "del"){ if(L.length <= 1){ say("lkmsg", "Mantenha pelo menos um atalho.", true); return; } L.splice(i, 1); pintar(); say("lkmsg", ""); }
  });
  d.querySelector("#lk-add").onclick = function(){
    if(L.length >= 30){ say("lkmsg", "No máximo 30 atalhos.", true); return; }
    ler(); L.push({nome: "", desc: "", etiqueta: "", url: "", icone: ""}); pintar(L.length - 1); say("lkmsg", "");
  };
  function enviar(corpo, ok){
    var bt = d.querySelector("#lk-ok"); bt.disabled = true; d.querySelector("#lk-rst").disabled = true; say("lkmsg", "Salvando…");
    post(corpo).then(function(j){ d.close(); linksAplicar(j.links); toast(ok); },
      function(er){ bt.disabled = false; d.querySelector("#lk-rst").disabled = false; say("lkmsg", er.message, true); });
  }
  d.querySelector("#lk-rst").onclick = async function(){
    if(!await perguntar("Voltar aos atalhos originais da página? Os atalhos que você editou deixam de aparecer.")) return;
    enviar({acao: "links_salvar", restaurar: true}, "Atalhos originais restaurados.");
  };
  d.querySelector("#lk-ok").onclick = function(){
    ler();
    for(var i = 0; i < L.length; i++){
      if(!L[i].nome){ say("lkmsg", "Atalho " + (i + 1) + ": escreva o nome.", true); return; }
      if(!lkUrlOk(L[i].url)){ say("lkmsg", "Atalho " + (i + 1) + " (" + L[i].nome + "): o endereço precisa começar com http:// ou https://.", true); return; }
    }
    enviar({acao: "links_salvar", links: L}, "Atalhos atualizados.");
  };
  pintar(foco);
}
(function(){
  var g = document.getElementById("lk-grid"); if(!g) return;
  LK_PADRAO = lkLerDom(); LK_ASSINA = JSON.stringify(LK_PADRAO);
  g.addEventListener("click", function(e){   /* o lápis fica FORA do link: clicar nele não abre o site */
    var b = e.target.closest ? e.target.closest(".lk-ed") : null; if(!b) return;
    e.preventDefault(); linksEditor(+b.getAttribute("data-i"));
  });
})();
;

/* ################################ mapa-pinca.js ################################ */
/* Zoom no mapa com dois dedos. Só muda a largura do desenho (.mapa): imagem, embarcações e números crescem juntos e a
   proporção é sempre a mesma. Limites: do mapa inteiro na tela até MAX vezes o tamanho normal (acima disso a imagem borra). */
(function(){
  var mp = document.getElementById("mapa"); if(!mp) return;
  var cx = mp.parentNode, MAX = 2.5, z = 1, base = 0, g = null, alt = "";
  function dist(t){ return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
  function meio(t){ return {x:(t[0].clientX + t[1].clientX)/2, y:(t[0].clientY + t[1].clientY)/2}; }
  function limpa(){ z = 1; base = 0; g = null; mp.style.width = mp.style.minWidth = ""; cx.style.height = cx.style.overflowY = ""; }
  cx.style.touchAction = "pan-x pan-y";   /* um dedo continua deslizando; a pinça fica por nossa conta */
  cx.addEventListener("touchstart", function(e){
    if(e.touches.length !== 2) return;
    if(!base){ base = mp.offsetWidth; alt = cx.style.height = cx.offsetHeight + "px"; cx.style.overflowY = "auto"; }
    var m = meio(e.touches), r = mp.getBoundingClientRect();
    g = {d:dist(e.touches) || 1, z:z, fx:(m.x - r.left)/r.width, fy:(m.y - r.top)/r.height};   /* ponto do mapa que está entre os dedos */
  }, {passive:true});
  cx.addEventListener("touchmove", function(e){
    if(!g || e.touches.length !== 2) return;
    e.preventDefault();
    var min = Math.min(1, cx.clientWidth/base), m = meio(e.touches);
    z = Math.max(min, Math.min(MAX, g.z*dist(e.touches)/g.d));
    mp.style.width = mp.style.minWidth = (base*z) + "px";
    cx.style.height = z < 1 ? "" : alt;   /* reduzido: o quadro acompanha o mapa, sem sobrar espaço vazio */
    var r = mp.getBoundingClientRect();
    cx.scrollLeft += r.left + g.fx*r.width - m.x; cx.scrollTop += r.top + g.fy*r.height - m.y;
  }, {passive:false});
  function fim(e){ if(e.touches.length < 2){ g = null; if(Math.abs(z - 1) < .04) limpa(); } }
  cx.addEventListener("touchend", fim); cx.addEventListener("touchcancel", fim);
  var larg = window.innerWidth;
  window.addEventListener("resize", function(){ if(window.innerWidth !== larg){ larg = window.innerWidth; limpa(); } });   /* girou o celular: volta ao normal */
})();
