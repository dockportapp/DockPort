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
  var n = ST.paginas.length, g = ST.g;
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
        '<button type="button" class="dpv-b pri" data-dp-a="print">' + IC.print + '<span>Imprimir</span></button></div></div>' +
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
  return '<button type="button" class="' + esc(o.classe || "btn") + ' dp-btn"' + a + ' title="Visualizar, imprimir ou gerar PDF">' + IC.print.replace("<svg ", '<svg width="18" height="18" style="vertical-align:-3px;margin-right:6px" ') + esc(o.rotulo || "Imprimir / PDF") + '</button>';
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
