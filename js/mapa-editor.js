/* Editor do mapa do porto (só administrador).
   Mapas (cada um com sua imagem e escala) > TRECHOS DE CAIS (no mapa e no código chamam-se "linhas": a borda desenhada onde os berços ficam em sequência) > BERÇOS do trecho.
   O editor NÃO CADASTRA NADA: cais, trechos, berços (e seus comprimentos) e cabeços vêm de Cadastros > Cais e Cadastros > Berços (j.cad, do servidor).
   Aqui só se desenha: escolher qual trecho cadastrado cada linha representa, traçar a linha, posicionar as divisões dos berços, escala e imagem de fundo.
   Tudo é desenhado em SVG sobre a imagem, em px da imagem (w × h). O resultado é o desenho v2 descrito no topo de js/mapa.js (a linha guarda nome = cais e trecho = trecho cadastrado). */
/* host (opcional): elemento onde o editor é montado, dentro do menu do sistema (sistema.js). Sem host, abre em tela cheia sobre a página.
   cb("salvo" | "cancelar"): avisa o sistema quando o editor fecha. ativo(): diz se a tela do editor ainda é a que está aberta (a pessoa pode ter trocado de tela enquanto carregava). */
function openMapaEditor(host, cb, ativo){
  if(!(typeof EDIT !== "undefined" && EDIT.on && EDIT.admin)) return;
  post({acao: "mapa_ler"}).then(function(j){
    if(typeof ativo === "function" && !ativo()) return;
    mpeAbrir(j.hist || [], host, cb, j.cad || {cais: [], bercos: {}});
  }, function(e){ toast(e.message, true); if(host) host.innerHTML = '<p class="sis-lead">Não foi possível abrir o editor do mapa.</p>'; });
}
function mpeImagem(file){   /* imagem escolhida -> reduzida (até 1600 px de largura) e convertida no navegador, para caber na planilha */
  return new Promise(function(ok, ruim){
    if(!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) return ruim(new Error("Use uma imagem PNG, JPG ou WebP."));
    var fr = new FileReader(); fr.onerror = function(){ ruim(new Error("Não consegui ler esta imagem.")); };
    fr.onload = function(){
      var im = new Image(); im.onerror = function(){ ruim(new Error("Esta imagem não pôde ser aberta.")); };
      im.onload = function(){
        var larguras = [1600, 1300, 1050, 850, 650], res = null, fim = 0;
        for(var t = 0; t < larguras.length && !res; t++){
          var k = Math.min(1, larguras[t] / im.width), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
          var cv = document.createElement("canvas"); cv.width = w; cv.height = h; var cx = cv.getContext("2d");
          var cand = [];
          if(file.type === "image/png") cand.push(function(){ cx.clearRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h); return cv.toDataURL("image/png"); });
          [0.85, 0.72, 0.6].forEach(function(q){ cand.push(function(){ cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h); var d = cv.toDataURL("image/webp", q); return /^data:image\/webp/.test(d) ? d : cv.toDataURL("image/jpeg", q); }); });
          for(var c = 0; c < cand.length && !res; c++){ var d = cand[c](); if(d.length <= 440000){ res = d; fim = [w, h]; } }
        }
        res ? ok({data: res, w: fim[0], h: fim[1]}) : ruim(new Error("Esta imagem é detalhada demais para guardar. Use uma imagem mais simples ou menor."));
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}


function mpeAbrir(hist, host, cb, cad){
  var cp = function(o){ return JSON.parse(JSON.stringify(o)); };
  var CAD = {cais: (cad && cad.cais) || [], bercos: (cad && cad.bercos) || {}};   /* só leitura: o que foi cadastrado */
  function novaLinha(n){ return {id: "l" + n, nome: "", trecho: "", agua: "e", num: "continua", cais: [], bercos: [], cortes: []}; }   /* linha vazia: ainda sem trecho cadastrado */
  function novoMapa(n){ return {id: "m" + n, nome: "Mapa " + n, w: 1600, h: 640, img: "", imgv: "", pxm: 0, linhas: [novaLinha(1)]}; }
  var base = MAPA_LAYOUT ? cp(MAPA_LAYOUT) : {v: 2, mapas: [Object.assign(novoMapa(1), {nome: "Mapa do porto"})]};
  var S = {L: base, ini: JSON.stringify(base), imgs: {}, mi: Math.min(MAPA_ATIVO || 0, base.mapas.length - 1), li: 0, tool: "mover", sel: -1, selB: 0, view: null, esc: [], simOn: true, simM: 180, drag: null};
  var el = document.createElement("div"); el.className = host ? "mpe mpe-in" : "mpe"; el.setAttribute("role", host ? "region" : "dialog"); if(!host) el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Editor do mapa do porto");
  var I = function(d){ return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var IC = {
    mover: '<path d="M5 3.5 18.5 10l-5.6 1.9L10.7 18z"/>',
    tracar: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    escala: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0z"/><path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2"/>',
    img: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    inv: '<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
    del: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/>'
  };
  var ferr = function(t, ic, nome){ return '<button class="mpe-fb" data-t="' + t + '" type="button" title="' + nome + '" aria-label="' + nome + '">' + I(IC[ic]) + '</button>'; };
  el.innerHTML =
    '<header class="mpe-bar"><h2>Mapa do porto</h2>' +
      '<select id="mpe-mapa" aria-label="Mapa" title="Mapa"></select><button class="mpe-ib" id="mpe-mnovo" type="button" title="Novo mapa" aria-label="Novo mapa">+</button><span class="sp"></span>' +
      '<div class="mpe-zoom"><button class="mpe-ib" id="mpe-zm" type="button" title="Afastar (−)" aria-label="Afastar">−</button><button class="mpe-zv" id="mpe-zf" type="button" title="Ver tudo (0)"><span id="mpe-zv">100%</span></button><button class="mpe-ib" id="mpe-zp" type="button" title="Aproximar (+)" aria-label="Aproximar">+</button></div><span class="sp"></span>' +
      '<button class="btn" id="mpe-x" type="button">Cancelar</button><button class="btn pri" id="mpe-ok" type="button">Salvar</button></header>' +
    '<div class="mpe-corpo">' +
      '<nav class="mpe-ferr" aria-label="Ferramentas">' +
        ferr("mover", "mover", "Mover (V)") + ferr("tracar", "tracar", "Traçar o trecho (P)") + ferr("escala", "escala", "Calibrar escala (R)") + '<i class="sep"></i>' +
        '<button class="mpe-fb" id="mpe-img" type="button" title="Imagem de fundo" aria-label="Imagem de fundo">' + I(IC.img) + '</button><input type="file" id="mpe-file" accept="image/png,image/jpeg,image/webp" hidden><i class="sep"></i>' +
        '<button class="mpe-fb" id="mpe-inv" type="button" title="Inverter sentido do trecho" aria-label="Inverter sentido do trecho">' + I(IC.inv) + '</button>' +
        '<button class="mpe-fb" id="mpe-delv" type="button" title="Apagar ponto selecionado (Del)" aria-label="Apagar ponto selecionado">' + I(IC.del) + '</button></nav>' +
      '<div class="mpe-tela"><svg class="mpe-svg" id="mpe-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"></svg>' +
        '<div class="mpe-stat"><span id="mpe-dica"></span><span class="mpe-msg" id="mpe-msg" role="status"></span></div></div>' +
      '<aside class="mpe-lado">' +
        '<details class="mpe-sec" open><summary>Trecho de cais</summary><div class="mp">' +
          '<div class="r"><select id="mpe-linha" aria-label="Trecho no mapa"></select><button class="mpe-ib" id="mpe-lnova" type="button" title="Colocar outro trecho cadastrado no mapa" aria-label="Colocar outro trecho cadastrado no mapa">+</button><button class="mpe-ib dng" id="mpe-ldel" type="button" title="Tirar este trecho do mapa (não apaga o cadastro)" aria-label="Tirar este trecho do mapa">' + I(IC.del) + '</button></div>' +
          '<label class="mpe-lb">Trecho cadastrado<select id="mpe-vinc" aria-label="Trecho cadastrado (Cadastros > Cais)"></select></label>' +
          '<p class="mpe-nota" id="mpe-vnota"></p>' +
          '<div class="r"><div class="mpe-seg" role="group" aria-label="Lado da água"><label title="Água à esquerda do sentido do traçado"><input type="radio" name="mpe-ag" value="e"><span>◀ Água</span></label><label title="Água à direita do sentido do traçado"><input type="radio" name="mpe-ag" value="d"><span>Água ▶</span></label></div></div>' +
          '<div class="r"><button class="btn ghost sm" id="mpe-dell" type="button">Limpar traçado</button></div></div></details>' +
        '<details class="mpe-sec" open><summary>Berços</summary><div class="mp">' +
          '<div id="mpe-bl"></div><div class="mpe-tot" id="mpe-tot"></div>' +
          '<p class="mpe-nota">Vêm do cadastro (Cadastros &gt; Cais e Berços). Para incluir, tirar ou mudar o comprimento de um berço, altere lá.</p>' +
          '<div class="r"><button class="btn sm" id="mpe-prop" type="button" title="Distribuir proporcional ao comprimento">Proporcional</button><button class="btn sm" id="mpe-dpx" type="button" title="Distribuir pela escala">Pela escala</button></div></div></details>' +
        '<details class="mpe-sec"><summary>Escala</summary><div class="mp"><div id="mpe-esc"></div></div></details>' +
        '<details class="mpe-sec"><summary>Teste de embarcação</summary><div class="mp"><div class="r"><input type="number" id="mpe-sim" min="10" max="500" value="180" aria-label="Comprimento da embarcação em metros"><span>m</span><label class="chk"><input type="checkbox" id="mpe-simon" checked> Mostrar</label></div></div></details>' +
        '<details class="mpe-sec"><summary>Mapa</summary><div class="mp">' +
          '<div class="r"><input type="text" id="mpe-mnome" maxlength="40" aria-label="Nome do mapa" placeholder="Nome do mapa"><button class="mpe-ib dng" id="mpe-mdel" type="button" title="Remover mapa" aria-label="Remover mapa">' + I(IC.del) + '</button></div>' +
          '<div class="r"><button class="btn ghost sm" id="mpe-noimg" type="button">Sem imagem de fundo</button></div></div></details>' +
        '<details class="mpe-sec"><summary>Versões</summary><div class="mp"><div class="r col" id="mpe-hv"></div></div></details>' +
      '</aside></div>';
  if(host){ host.innerHTML = ""; host.appendChild(el); } else { document.body.appendChild(el); document.body.classList.add("mpe-on"); }
  window.MPE = {sair: function(forca){ if(!forca && mudou() && !confirm("Descartar as alterações do mapa?")) return false; fechar(true); return true; }};
  var $ = function(s){ return el.querySelector(s); }, svg = $("#mpe-svg");
  var MP = function(){ return S.L.mapas[S.mi]; }, LN = function(){ return MP().linhas[S.li]; };
  function msg(t, ruim){ var m = $("#mpe-msg"); m.textContent = t || ""; m.className = "mpe-msg" + (ruim ? " bad" : ""); }
  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function fmt(n, d){ return Number(n).toLocaleString("pt-BR", {maximumFractionDigits: d == null ? 1 : d}); }
  function r1(x){ return Math.round(x*10)/10; }

  /* ---- geometria do cais selecionado ---- */
  function arcs(c){ var a = [0]; for(var i = 1; i < c.length; i++) a[i] = a[i-1] + Math.hypot(c[i][0]-c[i-1][0], c[i][1]-c[i-1][1]); return a; }
  function total(ln){ ln = ln || LN(); var a = arcs(ln.cais); return a.length ? a[a.length-1] : 0; }
  function ptAt(t, c, a){ c = c || LN().cais; a = a || arcs(c); var tot = a[a.length-1], s = Math.max(0, Math.min(1, t)) * tot, i = 1; while(i < a.length-1 && s > a[i]) i++;
    var d = a[i] - a[i-1], f = d ? Math.max(0, Math.min(1, (s - a[i-1]) / d)) : 0; return [c[i-1][0] + (c[i][0]-c[i-1][0])*f, c[i-1][1] + (c[i][1]-c[i-1][1])*f]; }
  function perto(p, c){   /* ponto da linha mais próximo de p: {t, d, seg, q} */
    c = c || LN().cais; var a = arcs(c), tot = a[a.length-1], best = null;
    for(var i = 1; i < c.length; i++){
      var dx = c[i][0]-c[i-1][0], dy = c[i][1]-c[i-1][1], l2 = dx*dx + dy*dy, f = l2 ? Math.max(0, Math.min(1, ((p[0]-c[i-1][0])*dx + (p[1]-c[i-1][1])*dy) / l2)) : 0;
      var q = [c[i-1][0] + dx*f, c[i-1][1] + dy*f], d = Math.hypot(p[0]-q[0], p[1]-q[1]);
      if(!best || d < best.d) best = {d: d, seg: i-1, q: q, t: tot ? (a[i-1] + Math.sqrt(l2)*f) / tot : 0};
    }
    return best;
  }
  function trecho(ln, t0, t1){ var c = ln.cais, a = arcs(c), tot = a[a.length-1], pts = [ptAt(t0, c, a)]; for(var i = 1; i < c.length-1; i++) if(a[i] > t0*tot && a[i] < t1*tot) pts.push(c[i]); pts.push(ptAt(t1, c, a)); return pts; }
  function dirEm(ln, t){ var c = ln.cais, a = arcs(c), d = 0.004, p0 = ptAt(Math.max(0, t-d), c, a), p1 = ptAt(Math.min(1, t+d), c, a), dx = p1[0]-p0[0], dy = p1[1]-p0[1], n = Math.hypot(dx, dy) || 1; return {ux: dx/n, uy: dy/n}; }
  function normalAgua(ln, u){ return ln.agua === "d" ? [-u.uy, u.ux] : [u.uy, -u.ux]; }
  function pts(c){ return c.map(function(q){ return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" "); }

  /* ---- desenho ---- */
  function px(){ var m = svg.getScreenCTM(); return m && m.a ? 1/m.a : 1; }
  function pintar(){
    var M = MP(), N = LN(), v = S.view; if(!v) return; var h = "";
    svg.setAttribute("viewBox", [v.x, v.y, v.w, v.h].join(" "));
    var zv = $("#mpe-zv"); if(zv) zv.textContent = Math.round(M.w / v.w * 100) + "%";
    var u = px(), href = (S.imgs[M.id] || {}).href;
    h += '<defs><pattern id="mpe-grade" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#C9D6E3" stroke-width="1"/></pattern></defs>';
    h += '<rect x="0" y="0" width="' + M.w + '" height="' + M.h + '" fill="' + (href ? "#fff" : "#EAF1F7") + '"/>';
    if(href) h += '<image href="' + esc(href) + '" x="0" y="0" width="' + M.w + '" height="' + M.h + '" preserveAspectRatio="none"/>'; else h += '<rect x="0" y="0" width="' + M.w + '" height="' + M.h + '" fill="url(#mpe-grade)"/>';
    h += '<rect x="0" y="0" width="' + M.w + '" height="' + M.h + '" fill="none" stroke="#7F97B0" stroke-width="' + (1.5*u) + '"/>';
    M.linhas.forEach(function(ln, li){   /* todas as linhas do mapa; a selecionada é a editável */
      var sel = li === S.li, c = ln.cais, n = ln.bercos.length; if(c.length < 2) return;
      if(n) ln.bercos.forEach(function(b, i){
        var pp = trecho(ln, ln.cortes[i], ln.cortes[i+1]), sb = sel && i === S.selB;
        h += '<polyline points="' + pts(pp) + '" fill="none" stroke="' + (sb ? "#D98200" : (i % 2 ? "var(--c-2a74b8,#2A74B8)" : "var(--c-12446d,#12446D)")) + '" stroke-opacity="' + (sel ? (sb ? 0.8 : 0.55) : 0.3) + '" stroke-width="' + ((sb ? 15 : 11)*u) + '" stroke-linecap="butt" pointer-events="none"/>';
      });
      h += '<polyline data-k="ln" data-i="' + li + '" points="' + pts(c) + '" fill="none" stroke="var(--c-0b2d50,#0B2D50)" stroke-opacity="' + (sel ? 1 : 0.5) + '" stroke-width="' + ((sel ? 2.5 : 2)*u) + '" stroke-linejoin="round" stroke-linecap="round"' + (sel ? ' pointer-events="none"' : ' style="cursor:pointer" pointer-events="stroke"') + '/>';
      if(!sel) h += '<polyline data-k="ln" data-i="' + li + '" points="' + pts(c) + '" fill="none" stroke="transparent" stroke-width="' + (16*u) + '" style="cursor:pointer"/>';
      var a = arcs(c), tot = a[a.length-1], passo = 70*u, nn = Math.min(90, Math.floor(tot / passo));   /* marcas do lado da água */
      for(var i = 1; i <= nn; i++){ var t = (i*passo) / tot, p = ptAt(t, c, a), d = dirEm(ln, t), q = normalAgua(ln, d); h += '<line x1="' + (p[0] + q[0]*9*u).toFixed(1) + '" y1="' + (p[1] + q[1]*9*u).toFixed(1) + '" x2="' + (p[0] + q[0]*19*u).toFixed(1) + '" y2="' + (p[1] + q[1]*19*u).toFixed(1) + '" stroke="var(--c-2a74b8,#2A74B8)" stroke-width="' + (2*u) + '" stroke-opacity="' + (sel ? 0.75 : 0.35) + '" stroke-linecap="round" pointer-events="none"/>'; }
      var ps = ptAt(0.03, c, a), ds = dirEm(ln, 0.03), as = 12*u;
      h += '<polygon points="' + pts([[ps[0] + ds.ux*as, ps[1] + ds.uy*as], [ps[0] - ds.ux*as*0.6 - ds.uy*as*0.6, ps[1] - ds.uy*as*0.6 + ds.ux*as*0.6], [ps[0] - ds.ux*as*0.6 + ds.uy*as*0.6, ps[1] - ds.uy*as*0.6 - ds.ux*as*0.6]]) + '" fill="var(--c-0b2d50,#0B2D50)" fill-opacity="' + (sel ? 1 : 0.5) + '" pointer-events="none"/>';
      if(n) ln.bercos.forEach(function(b, i){   /* nomes dos berços (clicar seleciona) */
        var tm = (ln.cortes[i] + ln.cortes[i+1]) / 2, p = ptAt(tm, c, a), d = dirEm(ln, tm), q = normalAgua(ln, d), cx = p[0] - q[0]*24*u, cy = p[1] - q[1]*24*u, tx = b.n.length < 2 ? "0" + b.n : b.n, w = (tx.length*8 + 16)*u, sb = sel && i === S.selB;
        h += '<g data-k="b" data-l="' + li + '" data-i="' + i + '" style="cursor:pointer" opacity="' + (sel ? 1 : 0.6) + '"><rect data-k="b" data-l="' + li + '" data-i="' + i + '" x="' + (cx - w/2).toFixed(1) + '" y="' + (cy - 10*u).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (20*u) + '" rx="' + (10*u) + '" fill="' + (sb ? "#D98200" : "#fff") + '" stroke="' + (sb ? "#9A5B00" : "var(--c-1f5a94,#1F5A94)") + '" stroke-width="' + u + '"/><text data-k="b" data-l="' + li + '" data-i="' + i + '" x="' + cx.toFixed(1) + '" y="' + (cy + 0.5*u).toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="' + (12.5*u) + '" font-weight="700" fill="' + (sb ? "#fff" : "var(--c-1f5a94,#1F5A94)") + '" font-family="Montserrat,Arial,sans-serif">' + esc(tx) + '</text></g>';
      });
    });
    var c = N.cais, n = N.bercos.length, tot = total();
    if(S.simOn && c.length >= 2 && n && N.bercos[S.selB] && +N.bercos[S.selB].l > 0 && N.cortes.length === n + 1){   /* embarcação de teste no berço selecionado */
      var b = N.bercos[S.selB], t0 = N.cortes[S.selB], t1 = N.cortes[S.selB+1], sc = (t1 - t0) * tot / b.l, len = S.simM * sc, th = Math.max(len*0.22, 6*u), tm = (t0 + t1)/2, p = ptAt(tm), d = dirEm(N, tm), q = normalAgua(N, d);
      var cx = p[0] + q[0]*(th/2 + 3*u), cy = p[1] + q[1]*(th/2 + 3*u), ang = Math.atan2(d.uy, d.ux)*180/Math.PI, cabe = S.simM <= b.l + 1e-6;
      h += '<rect x="' + (cx - len/2).toFixed(1) + '" y="' + (cy - th/2).toFixed(1) + '" width="' + len.toFixed(1) + '" height="' + th.toFixed(1) + '" rx="' + (th/2).toFixed(1) + '" transform="rotate(' + ang.toFixed(2) + ' ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ')" fill="' + (cabe ? "rgba(30,140,80,.45)" : "rgba(200,40,40,.45)") + '" stroke="' + (cabe ? "#1E8C50" : "#C82828") + '" stroke-width="' + (1.5*u) + '" pointer-events="none"/>';
    }
    if(M.pxm > 0){ var bx = 30*u + v.x, by = v.y + v.h - 26*u, lm = M.pxm*100, L2 = function(x1, y1, x2, y2, w){ return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="var(--c-0b2d50,#0B2D50)" stroke-width="' + (w*u) + '"/>'; };
      h += '<g pointer-events="none">' + L2(bx, by, bx + lm, by, 3) + L2(bx, by - 5*u, bx, by + 5*u, 2) + L2(bx + lm, by - 5*u, bx + lm, by + 5*u, 2) + '<text x="' + (bx + lm/2) + '" y="' + (by - 8*u) + '" text-anchor="middle" font-size="' + (12*u) + '" font-weight="700" fill="var(--c-0b2d50,#0B2D50)" font-family="Montserrat,Arial,sans-serif">100 m</text></g>'; }
    S.esc.forEach(function(p){ h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (6*u) + '" fill="#C82828" stroke="#fff" stroke-width="' + (2*u) + '" pointer-events="none"/>'; });
    if(S.esc.length === 2) h += '<line x1="' + S.esc[0][0] + '" y1="' + S.esc[0][1] + '" x2="' + S.esc[1][0] + '" y2="' + S.esc[1][1] + '" stroke="#C82828" stroke-width="' + (2.5*u) + '" stroke-dasharray="' + (6*u) + " " + (4*u) + '" pointer-events="none"/>';
    if(c.length && S.tool !== "escala"){
      if(n && c.length >= 2 && N.cortes.length === n + 1) for(var j = 0; j <= n; j++){ var pc = ptAt(N.cortes[j]), r = 9*u; h += '<polygon data-k="c" data-i="' + j + '" points="' + pts([[pc[0], pc[1]-r], [pc[0]+r, pc[1]], [pc[0], pc[1]+r], [pc[0]-r, pc[1]]]) + '" fill="#fff" stroke="#D98200" stroke-width="' + (2.2*u) + '" style="cursor:ew-resize"/><circle data-k="c" data-i="' + j + '" cx="' + pc[0].toFixed(1) + '" cy="' + pc[1].toFixed(1) + '" r="' + (16*u) + '" fill="transparent" style="cursor:ew-resize"/>'; }
      c.forEach(function(q, i){ h += '<circle data-k="v" data-i="' + i + '" cx="' + q[0] + '" cy="' + q[1] + '" r="' + (6.5*u) + '" fill="' + (i === S.sel ? "#D98200" : "#fff") + '" stroke="var(--c-0b2d50,#0B2D50)" stroke-width="' + (2*u) + '"/><circle data-k="v" data-i="' + i + '" cx="' + q[0] + '" cy="' + q[1] + '" r="' + (15*u) + '" fill="transparent" style="cursor:move"/>'; });
      h += '<text x="' + (c[0][0] + 10*u) + '" y="' + (c[0][1] - 10*u) + '" font-size="' + (11*u) + '" font-weight="700" fill="var(--c-0b2d50,#0B2D50)" font-family="Montserrat,Arial,sans-serif" pointer-events="none">início</text>';
    }
    svg.innerHTML = h;
    svg.setAttribute("class", "mpe-svg" + (S.tool === "tracar" ? " tracando" : S.tool === "escala" ? " calibrando" : ""));
  }
  function ponto(e){ var q = svg.createSVGPoint(); q.x = e.clientX; q.y = e.clientY; var m = svg.getScreenCTM(); if(!m) return [0, 0]; var r = q.matrixTransform(m.inverse()); return [r.x, r.y]; }
  var DICAS = {mover: "Arraste pontos e losangos · arraste o fundo para mover a vista · roda do mouse: zoom", tracar: "Clique ao longo do trecho de cais, no sentido da numeração · clique no traço para inserir um ponto", escala: "Clique em dois pontos de distância real conhecida"};
  function ferramenta(t){ S.tool = t; if(t === "escala") S.esc = []; Array.prototype.forEach.call(el.querySelectorAll("[data-t]"), function(b){ b.classList.toggle("on", b.getAttribute("data-t") === t); }); $("#mpe-dica").textContent = DICAS[t]; escPintar(); pintar(); }

  /* ---- escala ---- */
  function escPintar(){
    var M = MP(), b = $("#mpe-esc"), h = "", tot = total();
    h += M.pxm > 0 ? '<p class="mpe-nota">100 m = <b>' + fmt(M.pxm*100, 0) + ' px</b>' + (tot ? ' · cais ≈ <b>' + fmt(tot/M.pxm, 0) + ' m</b>' : '') + '</p>' : '<p class="mpe-nota">Sem escala</p>';
    if(S.tool === "escala" && S.esc.length === 2){ h += '<div class="r"><input type="number" id="mpe-dm" min="1" step="any" placeholder="Distância real (m)" aria-label="Distância real em metros"><button class="btn pri sm" id="mpe-aesc" type="button">Aplicar</button></div>'; }
    else h += '<div class="r"><button class="btn sm" data-t="escala" type="button">Calibrar</button>' + (M.pxm > 0 ? '<button class="btn ghost sm" id="mpe-lesc" type="button">Limpar</button>' : "") + '</div>';
    b.innerHTML = h;
  }

  /* ---- berços do cais ---- */
  function distProp(N){ N = N || LN(); var tt = N.bercos.reduce(function(s, b){ return s + (+b.l || 0); }, 0), cum = 0; N.cortes = []; if(!N.bercos.length) return; N.cortes.push(0); N.bercos.forEach(function(b){ cum += (+b.l || 0); N.cortes.push(tt ? cum/tt : 1); }); for(var i = 1; i < N.cortes.length; i++) if(N.cortes[i] <= N.cortes[i-1]) N.cortes[i] = Math.min(1, N.cortes[i-1] + 0.001); }
  function distEscala(){
    var M = MP(), N = LN(), tot = total(); if(!(M.pxm > 0) || !tot) return false;
    var cum = 0, cs = [0]; N.bercos.forEach(function(b){ cum += (+b.l || 0) * M.pxm; cs.push(cum / tot); });
    if(cs[cs.length-1] > 1.0001) return false;
    N.cortes = cs; return true;
  }
  /* ---- vínculo com o cadastro (somente leitura) ---- */
  function ch(t){ return String(t == null ? "" : t).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]+/g, " ").trim(); }
  function fontes(){ var o = []; CAD.cais.forEach(function(c){ c.t.forEach(function(t){ o.push({cais: c.n, trecho: t.n, b: t.b, solto: c.solto || [], k: ch(c.n) + "|" + ch(t.n), rot: c.n + (t.n ? " — " + t.n : "")}); }); }); return o; }
  function chaveL(ln){ return ch(ln.nome) + "|" + ch(ln.trecho); }
  function fonteDe(ln){ if(!ln.nome) return null; var k = chaveL(ln); return fontes().filter(function(f){ return f.k === k; })[0] || null; }
  function usadas(exceto){ var u = {}; S.L.mapas.forEach(function(m){ m.linhas.forEach(function(l){ if(l !== exceto && l.nome) u[chaveL(l)] = 1; }); }); return u; }
  function livres(){ var u = usadas(null); return fontes().filter(function(f){ return !u[f.k]; }); }
  function rotL(ln){ return ln.nome ? ln.nome + (ln.trecho ? " — " + ln.trecho : "") : ""; }
  function compL(n){ return Math.round((CAD.bercos[n] || 0) * 100) / 100; }
  function sync(ln){   /* traz do cadastro os berços do trecho (e os comprimentos); devolve true se algo mudou. A ordem dos berços no desenho é a do traçado (pode estar invertida). */
    var f = fonteDe(ln); if(!f) return false;
    var atual = ln.bercos.map(function(b){ return b.n; }), mesmo = atual.length === f.b.length && f.b.every(function(n){ return atual.indexOf(n) >= 0; }), mud = false;
    if(mesmo){ ln.bercos.forEach(function(b){ var l = compL(b.n); if(Math.abs((+b.l || 0) - l) > 1e-9){ b.l = l; mud = true; } }); return mud; }
    var velhos = {}; ln.bercos.forEach(function(b){ velhos[b.n] = b; });
    ln.bercos = f.b.map(function(n){ var o = velhos[n]; return {n: n, l: compL(n), cab: o && o.cab ? o.cab : [], def: o && o.def ? o.def : []}; });
    distProp(ln); return true;
  }
  function vincular(ln, f){ ln.nome = f.cais; ln.trecho = f.trecho; sync(ln); }
  function reconciliar(){   /* abertura do editor (e versão antiga carregada): liga as linhas aos trechos cadastrados e atualiza os berços pelo cadastro. Devolve {mud, sem} */
    var mud = 0, sem = 0, uso = {};
    S.L.mapas.forEach(function(m){ m.linhas.forEach(function(ln){ if(fonteDe(ln)) uso[chaveL(ln)] = 1; }); });
    S.L.mapas.forEach(function(m){ m.linhas.forEach(function(ln){
      if(!ln.nome && !ln.bercos.length) return;                       /* linha vazia, esperando um trecho */
      var mexeu = false;
      if(!fonteDe(ln)){                                               /* desenho antigo ou trecho que mudou de nome: procura o trecho que tem os mesmos berços */
        var nomes = ln.bercos.map(function(b){ return b.n; }), melhor = null, mx = 0;
        fontes().forEach(function(f){ if(uso[f.k]) return; var k = f.b.filter(function(x){ return nomes.indexOf(x) >= 0; }).length * 2 + (ch(f.cais) === ch(ln.nome) ? 1 : 0); if(k > mx && k >= 2){ mx = k; melhor = f; } });
        if(melhor){ ln.nome = melhor.cais; ln.trecho = melhor.trecho; uso[melhor.k] = 1; mexeu = true; }
      }
      if(fonteDe(ln)){ if(sync(ln) || mexeu) mud++; } else sem++;
    }); });
    return {mud: mud, sem: sem};
  }
  function avisoCad(r){ var t = []; if(r.mud) t.push(r.mud + (r.mud === 1 ? " trecho foi atualizado" : " trechos foram atualizados") + " pelo cadastro (salve para aplicar)"); if(r.sem) t.push(r.sem + (r.sem === 1 ? " linha está sem trecho cadastrado" : " linhas estão sem trecho cadastrado") + ": escolha o trecho em “Trecho de cais”"); if(t.length) msg(t.join(" · ") + ".", !!r.sem); }
  function info(i){
    var M = MP(), N = LN(), b = N.bercos[i], tot = total(); if(!b) return "";
    if(!(+b.l > 0)) return "⚠ Sem comprimento em Cadastros > Berços.";
    if(!tot || N.cortes.length < N.bercos.length + 1) return "";
    var sc = (N.cortes[i+1] - N.cortes[i]) * tot / (+b.l || 1);
    if(!(M.pxm > 0)) return "";
    var r = sc / M.pxm; if(r < 0.85) return "⚠ O desenho está " + fmt((1-r)*100, 0) + "% mais curto que a metragem.";
    if(r > 1.15) return "⚠ O desenho está " + fmt((r-1)*100, 0) + "% mais longo que a metragem."; return "✓ Confere com a escala.";
  }
  function listaB(){
    var N = LN();
    $("#mpe-bl").innerHTML = N.bercos.map(function(b, i){
      var t = info(i);
      return '<div class="mpe-b' + (i === S.selB ? " sel" : "") + '" data-i="' + i + '"><b class="mpe-bn">' + esc(b.n) + '</b><span class="mpe-bm">' + (+b.l > 0 ? fmt(b.l, 2) + ' m' : '—') + '</span>' +
        '<span class="mpe-inf' + (/^⚠/.test(t) ? " av" : "") + '" data-info="' + i + '">' + esc(t) + '</span></div>';
    }).join("") || '<p class="mpe-nota">' + (N.nome ? 'Sem berços' : 'Escolha o trecho cadastrado') + '</p>';
    totPintar();
  }
  function totPintar(){
    var M = MP(), N = LN(), soma = N.bercos.reduce(function(s, b){ return s + (+b.l || 0); }, 0), t = $("#mpe-tot");
    t.textContent = N.bercos.length ? "Soma: " + fmt(soma, 1) + " m" + (M.pxm > 0 && total() ? " · cais pela escala: " + fmt(total()/M.pxm, 0) + " m" : "") : "";
  }
  function atualizaInfos(){ Array.prototype.forEach.call(el.querySelectorAll("[data-info]"), function(s){ var t = info(+s.getAttribute("data-info")); s.textContent = t; s.className = "mpe-inf" + (/^⚠/.test(t) ? " av" : ""); }); totPintar(); }

  /* ---- mapas e linhas (seletores) ---- */
  function seletores(){
    var M = MP(), N = LN();
    $("#mpe-mapa").innerHTML = S.L.mapas.map(function(m, i){ return '<option value="' + i + '"' + (i === S.mi ? " selected" : "") + '>' + esc(m.nome) + '</option>'; }).join("");
    $("#mpe-mnome").value = M.nome;
    $("#mpe-linha").innerHTML = M.linhas.map(function(l, i){ return '<option value="' + i + '"' + (i === S.li ? " selected" : "") + '>' + esc(rotL(l) || "(escolha o trecho)") + (l.nome ? ' (' + l.bercos.length + ' berços)' : '') + (l.nome && !fonteDe(l) ? ' ⚠' : '') + '</option>'; }).join("");
    el.querySelector('input[name="mpe-ag"][value="' + N.agua + '"]').checked = true;
    vincPintar();
  }
  function vincPintar(){   /* qual trecho cadastrado esta linha representa (só os que ainda não estão no mapa) */
    var N = LN(), cur = fonteDe(N), uso = usadas(N), h = '<option value="">— Escolha o trecho cadastrado —</option>';
    if(N.nome && !cur) h += '<option value="__atual" selected>' + esc(rotL(N)) + ' (fora do cadastro)</option>';
    fontes().forEach(function(f){ if(uso[f.k]) return; h += '<option value="' + esc(f.k) + '"' + (cur && cur.k === f.k ? " selected" : "") + '>' + esc(f.rot) + '</option>'; });
    $("#mpe-vinc").innerHTML = h;
    var n = [];
    if(!CAD.cais.length) n.push("Nenhum cais com berços cadastrado. Cadastre em Cadastros > Cais.");
    else if(!N.nome) n.push("Escolha o trecho que esta linha representa.");
    else if(!cur) n.push("⚠ Este trecho não existe mais no cadastro. Escolha outro acima (o traçado é mantido).");
    else if(cur.solto.length) n.push("Berços do cais " + cur.cais + " sem trecho (não entram no mapa): " + cur.solto.join(", ") + ". Atribua em Cadastros > Cais.");
    var v = $("#mpe-vnota"); v.textContent = n.join(" "); v.hidden = !n.length;
  }
  function trocar(mi, li){ S.mi = mi; S.li = Math.max(0, Math.min(li, MP().linhas.length-1)); S.selB = 0; S.sel = -1; S.esc = []; S.drag = null; }
  function tudo(){ var M = MP(); S.view = {x: 0, y: 0, w: M.w, h: M.h}; pintar(); }
  function tudoCompleto(){ seletores(); listaB(); escPintar(); tudo(); }
  function carregaImagem(m){ mapaImagem(m, function(src){ S.imgs[m.id] = S.imgs[m.id] || {}; S.imgs[m.id].href = src; if(MP() === m) pintar(); }); }

  /* ---- zoom / vista ---- */
  function ver(f, cx, cy){
    var M = MP(), v = S.view, w = Math.max(M.w/12, Math.min(M.w*1.6, v.w / f)), k = w / v.w; cx = cx == null ? v.x + v.w/2 : cx; cy = cy == null ? v.y + v.h/2 : cy;
    v.x = cx - (cx - v.x)*k; v.y = cy - (cy - v.y)*k; v.w = w; v.h = v.h*k; pintar();
  }

  /* ---- interação no desenho ---- */
  function addPonto(p){
    var M = MP(), N = LN(), c = N.cais;
    if(c.length >= 2){ var n = perto(p); if(n.d < 12*px()){ c.splice(n.seg + 1, 0, [r1(n.q[0]), r1(n.q[1])]); S.sel = n.seg + 1; escPintar(); atualizaInfos(); return; } }
    var antes = total(), cortesPx = N.cortes.map(function(t){ return t * antes; });
    c.push([r1(Math.max(0, Math.min(M.w, p[0]))), r1(Math.max(0, Math.min(M.h, p[1])))]);
    var depois = total(); if(antes > 0 && depois > 0) N.cortes = cortesPx.map(function(x){ return x / depois; });   /* os berços ficam onde estavam; só a linha cresce */
    S.sel = c.length - 1; escPintar(); atualizaInfos();
  }
  svg.addEventListener("pointerdown", function(e){
    if(e.button > 0) return;
    var t = e.target, k = t.getAttribute && t.getAttribute("data-k"), p = ponto(e), M = MP();
    if(k === "ln"){ var li = +t.getAttribute("data-i"); if(li !== S.li && S.tool !== "escala"){ S.li = li; S.selB = 0; S.sel = -1; seletores(); listaB(); escPintar(); pintar(); return; } k = null; }
    if(k === "b"){ var lb = +t.getAttribute("data-l"); if(lb !== S.li){ S.li = lb; seletores(); escPintar(); } S.selB = +t.getAttribute("data-i"); listaB(); pintar(); return; }
    if(k === "v"){ S.sel = +t.getAttribute("data-i"); S.drag = {t: "v", i: S.sel}; }
    else if(k === "c"){ S.drag = {t: "c", i: +t.getAttribute("data-i")}; }
    else if(S.tool === "tracar"){ addPonto(p); pintar(); return; }
    else if(S.tool === "escala"){ if(S.esc.length >= 2) S.esc = []; S.esc.push(p); escPintar(); pintar(); return; }
    else { S.sel = -1; S.drag = {t: "pan", x: e.clientX, y: e.clientY, vx: S.view.x, vy: S.view.y, u: px()}; }
    try{ svg.setPointerCapture(e.pointerId); }catch(x){}
    pintar();
  });
  svg.addEventListener("pointermove", function(e){
    var d = S.drag; if(!d) return; var M = MP(), N = LN();
    if(d.t === "pan"){ S.view.x = d.vx - (e.clientX - d.x)*d.u; S.view.y = d.vy - (e.clientY - d.y)*d.u; pintar(); return; }
    var p = ponto(e);
    if(d.t === "v"){ N.cais[d.i] = [r1(Math.max(0, Math.min(M.w, p[0]))), r1(Math.max(0, Math.min(M.h, p[1])))]; }
    else if(d.t === "c"){ var n = perto(p), lo = d.i > 0 ? N.cortes[d.i-1] + 0.002 : 0, hi = d.i < N.cortes.length-1 ? N.cortes[d.i+1] - 0.002 : 1; N.cortes[d.i] = Math.max(lo, Math.min(hi, n.t)); }
    atualizaInfos(); pintar();
  });
  function solta(e){ S.drag = null; try{ svg.releasePointerCapture(e.pointerId); }catch(x){} }
  svg.addEventListener("pointerup", solta); svg.addEventListener("pointercancel", solta);
  svg.addEventListener("wheel", function(e){ e.preventDefault(); var p = ponto(e); ver(e.deltaY < 0 ? 1.18 : 1/1.18, p[0], p[1]); }, {passive: false});

  /* ---- painel ---- */
  el.addEventListener("click", function(e){
    var b = e.target.closest ? e.target.closest("button") : null;
    if(!b){ var rw = e.target.closest ? e.target.closest(".mpe-b") : null; if(rw){ S.selB = +rw.getAttribute("data-i"); Array.prototype.forEach.call(el.querySelectorAll(".mpe-b"), function(r){ r.classList.toggle("sel", r === rw); }); pintar(); } return; }   /* clicar no berço da lista só o seleciona */
    var t = b.getAttribute("data-t"); if(t){ ferramenta(t); return; }
    var M = MP(), N = LN(), id = b.id;
    if(id === "mpe-prop"){ distProp(); listaB(); pintar(); msg("Berços distribuídos de forma proporcional ao comprimento, ao longo de todo o trecho."); }
    else if(id === "mpe-dpx"){ if(!(M.pxm > 0)){ msg("Calibre a escala primeiro.", true); return; } if(distEscala()){ listaB(); pintar(); msg("Berços distribuídos pela escala, a partir do início do trecho."); } else msg("Pela escala, os berços não cabem no trecho desenhado. Estenda o traço ou use a distribuição proporcional.", true); }
    else if(id === "mpe-inv"){ if(N.cais.length < 2) return; N.cais.reverse(); N.bercos.reverse(); N.bercos.forEach(function(x){ var L = +x.l || 0; (x.cab || []).forEach(function(c){ c.m = Math.max(0, L - c.m); }); (x.def || []).forEach(function(d){ d.m = Math.max(0, L - d.m); }); x.cab && x.cab.reverse(); x.def && x.def.reverse(); }); N.cortes = N.cortes.map(function(t){ return 1 - t; }).reverse(); S.selB = Math.max(0, N.bercos.length-1 - S.selB); S.sel = -1; listaB(); pintar(); msg("Sentido do trecho invertido; a ordem dos berços acompanhou."); }
    else if(id === "mpe-delv"){ if(S.sel < 0){ msg("Clique num ponto do cais para selecioná-lo.", true); return; } if(N.cais.length <= 2){ msg("O cais precisa de pelo menos 2 pontos.", true); return; } N.cais.splice(S.sel, 1); S.sel = -1; atualizaInfos(); pintar(); }
    else if(id === "mpe-dell"){ if(!N.cais.length || !confirm("Apagar todos os pontos deste trecho? Os berços continuam na lista (vêm do cadastro).")) return; N.cais = []; S.sel = -1; ferramenta("tracar"); }
    else if(id === "mpe-aesc"){ var m = parseFloat(String($("#mpe-dm").value).replace(",", ".")); if(!(m > 0)){ msg("Informe a distância real em metros.", true); return; } var dpx = Math.hypot(S.esc[0][0]-S.esc[1][0], S.esc[0][1]-S.esc[1][1]); M.pxm = Math.round(dpx/m*1e4)/1e4; S.esc = []; ferramenta("mover"); listaB(); msg("Escala definida: 100 m = " + fmt(M.pxm*100, 0) + " px."); }
    else if(id === "mpe-lesc"){ M.pxm = 0; escPintar(); listaB(); pintar(); }
    else if(id === "mpe-img"){ $("#mpe-file").click(); }
    else if(id === "mpe-noimg"){ M.img = ""; (S.imgs[M.id] = S.imgs[M.id] || {}).novo = ""; S.imgs[M.id].href = ""; pintar(); msg("Sem imagem de fundo neste mapa."); }
    else if(id === "mpe-mnovo"){ if(S.L.mapas.length >= 8){ msg("No máximo 8 mapas.", true); return; } var k = S.L.mapas.length + 1; while(S.L.mapas.some(function(x){ return x.id === "m" + k; })) k++; var nm = novoMapa(k); S.L.mapas.push(nm); var f0 = livres()[0]; if(f0) vincular(nm.linhas[0], f0); trocar(S.L.mapas.length-1, 0); tudoCompleto(); ferramenta("tracar"); msg(f0 ? "Mapa novo. Escolha a imagem e trace o trecho " + f0.rot + "." : "Mapa novo. Todos os trechos cadastrados já estão em outros mapas; cadastre mais em Cadastros > Cais.", !f0); }
    else if(id === "mpe-mdel"){ if(S.L.mapas.length <= 1){ msg("O porto precisa de pelo menos um mapa.", true); return; } if(!confirm("Remover o mapa \"" + M.nome + "\" com todos os seus trechos? O cadastro (cais, berços) não é alterado.")) return; S.L.mapas.splice(S.mi, 1); trocar(Math.max(0, S.mi-1), 0); tudoCompleto(); ferramenta("mover"); }
    else if(id === "mpe-lnova"){
      if(M.linhas.length >= 12){ msg("No máximo 12 trechos por mapa.", true); return; }
      var lv = livres(); if(!lv.length){ msg("Todos os trechos cadastrados já estão no mapa. Para ter outro, cadastre em Cadastros > Cais.", true); return; }
      var q = M.linhas.length + 1; while(M.linhas.some(function(x){ return x.id === "l" + q; })) q++;
      var nl = novaLinha(q); vincular(nl, lv[0]); M.linhas.push(nl); S.li = M.linhas.length-1; S.selB = 0; S.sel = -1; seletores(); listaB(); escPintar(); ferramenta("tracar");
      msg("Trecho " + lv[0].rot + " colocado no mapa. Trace-o no mapa (ou troque o trecho em “Trecho cadastrado”).");
    }
    else if(id === "mpe-ldel"){ if(M.linhas.length <= 1){ msg("O mapa precisa de pelo menos um trecho.", true); return; } if(!confirm("Tirar o trecho \"" + (rotL(N) || "sem nome") + "\" deste mapa? Só o desenho sai do mapa; o cadastro não é alterado.")) return; M.linhas.splice(S.li, 1); S.li = Math.max(0, S.li-1); S.selB = 0; S.sel = -1; seletores(); listaB(); escPintar(); pintar(); }
    else if(id === "mpe-zp") ver(1.3); else if(id === "mpe-zm") ver(1/1.3); else if(id === "mpe-zf") tudo();
    else if(id === "mpe-x") fechar(false, "cancelar");
    else if(id === "mpe-ok") salvar();
    else if(id === "mpe-orig") voltarOriginal();
    else if(id === "mpe-hist") carregarVersao();
  });
  el.addEventListener("input", function(e){
    var t = e.target, M = MP(), N = LN();
    if(t.id === "mpe-sim"){ S.simM = parseFloat(t.value) || 0; pintar(); }
    else if(t.id === "mpe-simon"){ S.simOn = t.checked; pintar(); }
    else if(t.name === "mpe-ag"){ N.agua = t.value; pintar(); }
    else if(t.id === "mpe-mnome"){ M.nome = t.value; var o = $("#mpe-mapa").options[S.mi]; if(o) o.textContent = t.value || "Mapa"; }
  });
  el.addEventListener("change", function(e){
    var t = e.target;
    if(t.id === "mpe-mapa"){ trocar(+t.value, 0); tudoCompleto(); }
    else if(t.id === "mpe-linha"){ S.li = +t.value; S.selB = 0; S.sel = -1; seletores(); listaB(); escPintar(); pintar(); }
    else if(t.id === "mpe-vinc"){
      var f = fontes().filter(function(x){ return x.k === t.value; })[0], N0 = LN();
      if(f){ vincular(N0, f); S.selB = 0; S.sel = -1; seletores(); listaB(); escPintar(); pintar(); msg("Trecho vinculado: " + f.rot + ". Os berços vieram do cadastro" + (N0.cais.length >= 2 ? "." : "; trace o trecho no mapa.")); }
      else vincPintar();   /* "escolha…" ou o valor fora do cadastro: nada muda */
    }
  });
  $("#mpe-file").onchange = function(){
    var f = this.files && this.files[0]; if(!f) return; msg("Preparando a imagem…"); var inp = this;
    mpeImagem(f).then(function(r){
      var M = MP(), fx = r.w / M.w, fy = r.h / M.h;
      M.linhas.forEach(function(ln){ ln.cais = ln.cais.map(function(q){ return [r1(q[0]*fx), r1(q[1]*fy)]; }); });
      if(M.pxm > 0) M.pxm = Math.round(M.pxm*fx*1e4)/1e4;
      M.w = r.w; M.h = r.h; M.img = "enviada"; S.imgs[M.id] = {novo: r.data, href: r.data}; S.view = {x: 0, y: 0, w: M.w, h: M.h};
      msg("Imagem pronta (" + r.w + " × " + r.h + " px). Ela só vale depois de salvar."); listaB(); escPintar(); pintar();
    }, function(er){ msg(er.message, true); });
    inp.value = "";
  };

  /* ---- versões, original, salvar, fechar ---- */
  function histPintar(){
    var h = "";
    if(hist.length) h += '<select id="mpe-hs" aria-label="Versão anterior">' + hist.map(function(x, i){ return '<option value="' + i + '">' + esc(x.em + (x.por ? " — " + x.por : "")) + '</option>'; }).join("") + '</select><button class="btn sm" id="mpe-hist" type="button">Carregar versão</button>';
    else h += '<p class="mpe-nota">Sem versões anteriores</p>';
    h += '<button class="btn ghost sm" id="mpe-orig" type="button">' + (MAPA_PADRAO[PORTO.id] ? "Voltar ao desenho original" : "Remover o mapa deste porto") + '</button>';
    $("#mpe-hv").innerHTML = h;
  }
  function carregarVersao(){
    var x = hist[+$("#mpe-hs").value]; if(!x) return;
    if(mudou() && !confirm("Trocar o desenho do editor por essa versão? As alterações feitas agora serão perdidas.")) return;
    S.L = cp(x.layout); S.imgs = {}; S.L.mapas.forEach(carregaImagem); var rc = reconciliar(); S.L.mapas.forEach(function(m){ m.linhas.forEach(function(ln){ if(ln.cortes.length !== ln.bercos.length + 1) distProp(ln); }); }); trocar(0, 0); tudoCompleto(); ferramenta("mover"); msg("Versão de " + x.em + " carregada no editor. Ela só vale depois de salvar."); if(rc.mud || rc.sem) avisoCad(rc);
  }
  function mudou(){ return JSON.stringify(S.L) !== S.ini || Object.keys(S.imgs).some(function(k){ return S.imgs[k].novo; }); }
  function fechar(forca, motivo){
    if(!forca && mudou() && !confirm("Descartar as alterações do mapa?")) return;
    document.removeEventListener("keydown", tecla); window.removeEventListener("resize", pintar); el.remove(); document.body.classList.remove("mpe-on");
    window.MPE = null;
    if(motivo && typeof cb === "function") cb(motivo);   /* sem motivo = o sistema é quem está trocando de tela */
  }
  function voltarOriginal(){
    var fab = !!MAPA_PADRAO[PORTO.id];
    if(!confirm(fab ? "Voltar ao desenho original do site? O desenho salvo deixa de valer (a versão fica no histórico)." : "Remover o mapa deste porto? A seção do mapa deixa de aparecer na página.")) return;
    post({acao: "mapa_padrao"}).then(function(){ mapaAplicar(null); fechar(true, "salvo"); toast(fab ? "Desenho original restaurado." : "Mapa removido."); }, function(er){ msg(er.message, true); });
  }
  function salvar(){
    var vistos = {}, L = S.L;
    for(var mi = 0; mi < L.mapas.length; mi++){ var M = L.mapas[mi];
      for(var li = 0; li < M.linhas.length; li++){ var N = M.linhas[li], rot = '"' + (rotL(N) || "sem trecho") + '" (' + M.nome + ')';
        if(!fonteDe(N)){ trocar(mi, li); tudoCompleto(); msg(N.nome ? "O trecho " + rot + " não existe mais em Cadastros > Cais. Escolha outro em “Trecho cadastrado” ou tire-o do mapa." : "Escolha, em “Trecho cadastrado”, o trecho que a linha " + (li + 1) + " do mapa " + M.nome + " representa (ou tire-a do mapa).", true); return; }
        if(N.cais.length < 2){ trocar(mi, li); tudoCompleto(); msg("Trace o trecho " + rot + " com pelo menos 2 pontos.", true); return; }
        for(var i = 0; i < N.bercos.length; i++){ var b = N.bercos[i], n = b.n;
          if(vistos[n]){ trocar(mi, li); S.selB = i; tudoCompleto(); msg("O berço " + n + " aparece duas vezes no mapa. Cada berço fica em um trecho só (Cadastros > Cais).", true); return; } vistos[n] = 1;
          if(!(+b.l > 0)){ trocar(mi, li); S.selB = i; tudoCompleto(); msg("O berço " + n + " não tem comprimento. Informe em Cadastros > Berços.", true); return; } }
      } }
    var corpo = {acao: "mapa_salvar", layout: cp(L), imagens: {}};
    corpo.layout.mapas.forEach(function(m){ m.img = String(m.img || "").replace(/\?.*$/, ""); var im = S.imgs[m.id]; if(m.img === "enviada" && im && im.novo) corpo.imagens[m.id] = im.novo; });
    var bt = $("#mpe-ok"); bt.disabled = true; msg("Salvando…");
    post(corpo).then(function(j){
      var m = j.mapa;
      if(m && m.layout) m.layout.mapas.forEach(function(mp){ var im = S.imgs[mp.id]; if(mp.img === "enviada" && im && im.novo){ try{ localStorage.setItem("dp_mapaimg_" + PORTO.id + "_" + mp.id, JSON.stringify({v: mp.imgv, data: im.novo})); }catch(x){} } });
      mapaAplicar(m); fechar(true, "salvo"); toast("Mapa salvo.");
    }, function(er){ bt.disabled = false; msg(er.message, true); });
  }
  function tecla(e){
    if(e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if(e.key === "Escape"){ e.preventDefault(); fechar(false, "cancelar"); }
    else if(!e.ctrlKey && !e.metaKey && !e.altKey && /^[vVpPrR]$/.test(e.key)){ ferramenta({v: "mover", p: "tracar", r: "escala"}[e.key.toLowerCase()]); }
    else if(e.key === "+" || e.key === "="){ ver(1.3); } else if(e.key === "-" || e.key === "_"){ ver(1/1.3); } else if(e.key === "0"){ tudo(); }
    else if((e.key === "Delete" || e.key === "Backspace") && S.sel >= 0 && LN().cais.length > 2){ e.preventDefault(); LN().cais.splice(S.sel, 1); S.sel = -1; atualizaInfos(); pintar(); }
  }
  document.addEventListener("keydown", tecla); window.addEventListener("resize", pintar);

  /* ---- partida ---- */
  var rc0 = reconciliar();   /* liga as linhas aos trechos cadastrados e traz os berços/comprimentos do cadastro */
  S.L.mapas.forEach(function(m){ m.linhas.forEach(function(ln){ if(ln.cortes.length !== ln.bercos.length + 1) distProp(ln); }); });
  S.mi = Math.max(0, Math.min(S.mi, S.L.mapas.length - 1)); S.li = 0;
  S.L.mapas.forEach(carregaImagem);
  S.tool = LN().cais.length ? "mover" : "tracar";
  histPintar(); tudoCompleto(); ferramenta(S.tool); avisoCad(rc0);
}
