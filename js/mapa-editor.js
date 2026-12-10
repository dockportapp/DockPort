/* Editor do mapa do cais (só administrador): imagem de fundo, linha do cais, berços com comprimento em metros e onde cada um fica.
   Tudo é desenhado em SVG sobre a imagem, em px da imagem (w × h). O resultado é o "desenho" descrito no topo de js/mapa.js. */
function openMapaEditor(){
  if(!(typeof EDIT !== "undefined" && EDIT.on && EDIT.admin)) return;
  post({acao: "mapa_ler"}).then(function(j){ mpeAbrir(j.hist || []); }, function(e){ toast(e.message, true); });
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

function mpeAbrir(hist){
  var cp = function(o){ return JSON.parse(JSON.stringify(o)); };
  var base = MAPA_LAYOUT ? cp(MAPA_LAYOUT) : {v: 1, w: 1600, h: 640, img: "", imgv: "", agua: "e", pxm: 0, cais: [], bercos: [], cortes: []};
  var S = {L: base, ini: JSON.stringify(base), novaImg: "", href: "", tool: cp(base).cais.length ? "mover" : "tracar", sel: -1, selB: 0, view: {x: 0, y: 0, w: base.w, h: base.h}, esc: [], simOn: true, simM: 180, drag: null};
  var el = document.createElement("div"); el.className = "mpe"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Editor do mapa do cais");
  el.innerHTML =
    '<div class="mpe-top"><h2>Mapa do cais</h2><span class="mpe-dica" id="mpe-dica"></span><button class="btn" id="mpe-x" type="button">Cancelar</button><button class="btn pri" id="mpe-ok" type="button">Salvar mapa</button></div>' +
    '<div class="mpe-corpo"><div class="mpe-tela"><div class="mpe-tools">' +
      '<button class="btn" data-t="mover" type="button">Mover</button><button class="btn" data-t="tracar" type="button">Traçar o cais</button><button class="btn" data-t="escala" type="button">Calibrar escala</button><span class="sp"></span>' +
      '<button class="btn" id="mpe-zm" type="button" aria-label="Afastar">−</button><button class="btn" id="mpe-zp" type="button" aria-label="Aproximar">+</button><button class="btn" id="mpe-zf" type="button">Ver tudo</button></div>' +
      '<svg class="mpe-svg" id="mpe-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"></svg></div>' +
    '<aside class="mpe-lado">' +
      '<h3>1. Imagem de fundo</h3><p>Foto de satélite, planta ou desenho do porto. Ela é reduzida automaticamente. Sem imagem, o mapa mostra só a linha do cais.</p>' +
      '<div class="linha"><button class="btn" id="mpe-img" type="button">Escolher imagem</button><button class="btn ghost" id="mpe-noimg" type="button">Sem imagem</button></div><input type="file" id="mpe-file" accept="image/png,image/jpeg,image/webp" hidden>' +
      '<h3>2. Linha do cais</h3><p>Use <b>Traçar o cais</b> e clique ao longo da borda, no sentido da numeração dos berços. Depois ajuste arrastando os pontos.</p>' +
      '<p><b>De que lado fica a água?</b> Olhando no sentido do desenho (a seta mostra):</p>' +
      '<label class="r"><input type="radio" name="mpe-ag" value="e"> À esquerda</label><label class="r"><input type="radio" name="mpe-ag" value="d"> À direita</label>' +
      '<div class="linha"><button class="btn" id="mpe-inv" type="button">Inverter sentido da linha</button><button class="btn" id="mpe-delv" type="button">Apagar ponto</button><button class="btn dng" id="mpe-dell" type="button">Apagar linha</button></div>' +
      '<h3>3. Escala</h3><div id="mpe-esc"></div>' +
      '<h3>4. Berços</h3><p>Na ordem do cais, com o comprimento em metros. Depois arraste os losangos <b>◆</b> no mapa para acertar onde cada berço começa e termina. Nomes: só o número (1, 2, 3…) ou 00-TA.</p>' +
      '<div id="mpe-bl"></div><div class="linha"><button class="btn" id="mpe-add" type="button">+ Adicionar berço</button><button class="btn" id="mpe-prop" type="button">Distribuir proporcionalmente</button><button class="btn" id="mpe-dpx" type="button">Distribuir pela escala</button></div><p id="mpe-tot"></p>' +
      '<h3>5. Conferir com uma embarcação</h3><p>Desenha no berço selecionado uma embarcação do tamanho informado, para ver se cabe.</p>' +
      '<div class="linha"><label>Comprimento (m) <input type="number" id="mpe-sim" min="10" max="500" value="180" style="width:90px"></label><label class="r"><input type="checkbox" id="mpe-simon" checked> Mostrar</label></div>' +
      '<h3>Versões e original</h3><div class="linha" id="mpe-hv"></div>' +
      '<div class="mpe-msg" id="mpe-msg" role="status"></div></aside></div>';
  document.body.appendChild(el); document.body.classList.add("mpe-on");
  var $ = function(s){ return el.querySelector(s); }, svg = $("#mpe-svg");
  function msg(t, ruim){ var m = $("#mpe-msg"); m.textContent = t || ""; m.className = "mpe-msg" + (ruim ? " bad" : ""); }
  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function fmt(n, d){ return Number(n).toLocaleString("pt-BR", {maximumFractionDigits: d == null ? 1 : d}); }

  /* ---- geometria da linha do cais ---- */
  function arcs(c){ var a = [0]; for(var i = 1; i < c.length; i++) a[i] = a[i-1] + Math.hypot(c[i][0]-c[i-1][0], c[i][1]-c[i-1][1]); return a; }
  function total(){ var a = arcs(S.L.cais); return a.length ? a[a.length-1] : 0; }
  function ptAt(t, c, a){ c = c || S.L.cais; a = a || arcs(c); var tot = a[a.length-1], s = Math.max(0, Math.min(1, t)) * tot, i = 1; while(i < a.length-1 && s > a[i]) i++;
    var d = a[i] - a[i-1], f = d ? Math.max(0, Math.min(1, (s - a[i-1]) / d)) : 0; return [c[i-1][0] + (c[i][0]-c[i-1][0])*f, c[i-1][1] + (c[i][1]-c[i-1][1])*f]; }
  function perto(p){   /* ponto da linha mais próximo de p: {t, d, seg, q} */
    var c = S.L.cais, a = arcs(c), tot = a[a.length-1], best = null;
    for(var i = 1; i < c.length; i++){
      var dx = c[i][0]-c[i-1][0], dy = c[i][1]-c[i-1][1], l2 = dx*dx + dy*dy, f = l2 ? Math.max(0, Math.min(1, ((p[0]-c[i-1][0])*dx + (p[1]-c[i-1][1])*dy) / l2)) : 0;
      var q = [c[i-1][0] + dx*f, c[i-1][1] + dy*f], d = Math.hypot(p[0]-q[0], p[1]-q[1]);
      if(!best || d < best.d) best = {d: d, seg: i-1, q: q, t: tot ? (a[i-1] + Math.sqrt(l2)*f) / tot : 0};
    }
    return best;
  }
  function trecho(t0, t1){ var c = S.L.cais, a = arcs(c), tot = a[a.length-1], pts = [ptAt(t0, c, a)]; for(var i = 1; i < c.length-1; i++) if(a[i] > t0*tot && a[i] < t1*tot) pts.push(c[i]); pts.push(ptAt(t1, c, a)); return pts; }
  function dirEm(t){ var d = 0.004, p0 = ptAt(Math.max(0, t-d)), p1 = ptAt(Math.min(1, t+d)), dx = p1[0]-p0[0], dy = p1[1]-p0[1], n = Math.hypot(dx, dy) || 1; return {ux: dx/n, uy: dy/n}; }
  function normalAgua(u){ return S.L.agua === "d" ? [-u.uy, u.ux] : [u.uy, -u.ux]; }

  /* ---- desenho ---- */
  function px(){ var m = svg.getScreenCTM(); return m && m.a ? 1/m.a : 1; }
  function pintar(){
    var L = S.L, v = S.view, h = "";
    svg.setAttribute("viewBox", [v.x, v.y, v.w, v.h].join(" "));
    var u = px();
    h += '<defs><pattern id="mpe-grade" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#C9D6E3" stroke-width="1"/></pattern></defs>';
    h += '<rect x="0" y="0" width="' + L.w + '" height="' + L.h + '" fill="' + (S.href ? "#fff" : "#EAF1F7") + '"/>';
    if(S.href) h += '<image href="' + esc(S.href) + '" x="0" y="0" width="' + L.w + '" height="' + L.h + '" preserveAspectRatio="none"/>'; else h += '<rect x="0" y="0" width="' + L.w + '" height="' + L.h + '" fill="url(#mpe-grade)"/>';
    h += '<rect x="0" y="0" width="' + L.w + '" height="' + L.h + '" fill="none" stroke="#7F97B0" stroke-width="' + (1.5*u) + '"/>';
    var c = L.cais, a = arcs(c), tot = a.length ? a[a.length-1] : 0, n = L.bercos.length;
    if(c.length >= 2 && n){
      L.bercos.forEach(function(b, i){
        var pts = trecho(L.cortes[i], L.cortes[i+1]), sel = i === S.selB;
        h += '<polyline points="' + pts.map(function(q){ return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ") + '" fill="none" stroke="' + (sel ? "#D98200" : (i % 2 ? "#2A74B8" : "#12446D")) + '" stroke-opacity="' + (sel ? 0.8 : 0.55) + '" stroke-width="' + ((sel ? 15 : 11)*u) + '" stroke-linecap="butt" pointer-events="none"/>';
      });
    }
    if(c.length >= 2){
      h += '<polyline points="' + c.map(function(q){ return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ") + '" fill="none" stroke="#0B2D50" stroke-width="' + (2.5*u) + '" stroke-linejoin="round" stroke-linecap="round" pointer-events="none"/>';
      var passo = 70*u, nn = Math.min(90, Math.floor(tot / passo));   /* marcas do lado da água */
      for(var i = 1; i <= nn; i++){ var t = (i*passo) / tot, p = ptAt(t), d = dirEm(t), q = normalAgua(d); h += '<line x1="' + (p[0] + q[0]*9*u).toFixed(1) + '" y1="' + (p[1] + q[1]*9*u).toFixed(1) + '" x2="' + (p[0] + q[0]*19*u).toFixed(1) + '" y2="' + (p[1] + q[1]*19*u).toFixed(1) + '" stroke="#2A74B8" stroke-width="' + (2*u) + '" stroke-opacity=".75" stroke-linecap="round" pointer-events="none"/>'; }
      var ps = ptAt(0.03), ds = dirEm(0.03), as = 12*u; h += '<polygon points="' + [[ps[0] + ds.ux*as, ps[1] + ds.uy*as], [ps[0] - ds.ux*as*0.6 - ds.uy*as*0.6, ps[1] - ds.uy*as*0.6 + ds.ux*as*0.6], [ps[0] - ds.ux*as*0.6 + ds.uy*as*0.6, ps[1] - ds.uy*as*0.6 - ds.ux*as*0.6]].map(function(q){ return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ") + '" fill="#0B2D50" pointer-events="none"/>';
    }
    if(c.length >= 2 && n){   /* nomes dos berços (clicar seleciona) */
      L.bercos.forEach(function(b, i){
        var tm = (L.cortes[i] + L.cortes[i+1]) / 2, p = ptAt(tm), d = dirEm(tm), q = normalAgua(d), cx = p[0] - q[0]*24*u, cy = p[1] - q[1]*24*u, tx = b.n.length < 2 ? "0" + b.n : b.n, w = (tx.length*8 + 16)*u, sel = i === S.selB;
        h += '<g data-k="b" data-i="' + i + '" style="cursor:pointer"><rect data-k="b" data-i="' + i + '" x="' + (cx - w/2).toFixed(1) + '" y="' + (cy - 10*u).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (20*u) + '" rx="' + (10*u) + '" fill="' + (sel ? "#D98200" : "#fff") + '" stroke="' + (sel ? "#9A5B00" : "#1F5A94") + '" stroke-width="' + u + '"/><text data-k="b" data-i="' + i + '" x="' + cx.toFixed(1) + '" y="' + (cy + 0.5*u).toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="' + (12.5*u) + '" font-weight="700" fill="' + (sel ? "#fff" : "#1F5A94") + '" font-family="Montserrat,Arial,sans-serif">' + esc(tx) + '</text></g>';
      });
    }
    if(S.simOn && c.length >= 2 && n && L.bercos[S.selB]){   /* embarcação de teste no berço selecionado */
      var b = L.bercos[S.selB], t0 = L.cortes[S.selB], t1 = L.cortes[S.selB+1], sc = (t1 - t0) * tot / b.l, len = S.simM * sc, th = Math.max(len*0.22, 6*u), tm = (t0 + t1)/2, p = ptAt(tm), d = dirEm(tm), q = normalAgua(d);
      var cx = p[0] + q[0]*(th/2 + 3*u), cy = p[1] + q[1]*(th/2 + 3*u), ang = Math.atan2(d.uy, d.ux)*180/Math.PI, cabe = S.simM <= b.l + 1e-6;
      h += '<rect x="' + (cx - len/2).toFixed(1) + '" y="' + (cy - th/2).toFixed(1) + '" width="' + len.toFixed(1) + '" height="' + th.toFixed(1) + '" rx="' + (th/2).toFixed(1) + '" transform="rotate(' + ang.toFixed(2) + ' ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ')" fill="' + (cabe ? "rgba(30,140,80,.45)" : "rgba(200,40,40,.45)") + '" stroke="' + (cabe ? "#1E8C50" : "#C82828") + '" stroke-width="' + (1.5*u) + '" pointer-events="none"/>';
    }
    if(L.pxm > 0){ var bx = 30*u + v.x, by = v.y + v.h - 26*u, lm = L.pxm*100; h += '<g pointer-events="none"><line x1="' + bx + '" y1="' + by + '" x2="' + (bx + lm) + '" y2="' + by + '" stroke="#0B2D50" stroke-width="' + (3*u) + '"/><line x1="' + bx + '" y1="' + (by - 5*u) + '" x2="' + bx + '" y2="' + (by + 5*u) + '" stroke="#0B2D50" stroke-width="' + (2*u) + '"/><line x1="' + (bx + lm) + '" y1="' + (by - 5*u) + '" x2="' + (bx + lm) + '" y2="' + (by + 5*u) + '" stroke="#0B2D50" stroke-width="' + (2*u) + '"/><text x="' + (bx + lm/2) + '" y="' + (by - 8*u) + '" text-anchor="middle" font-size="' + (12*u) + '" font-weight="700" fill="#0B2D50" font-family="Montserrat,Arial,sans-serif">100 m</text></g>'; }
    S.esc.forEach(function(p){ h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (6*u) + '" fill="#C82828" stroke="#fff" stroke-width="' + (2*u) + '" pointer-events="none"/>'; });
    if(S.esc.length === 2) h += '<line x1="' + S.esc[0][0] + '" y1="' + S.esc[0][1] + '" x2="' + S.esc[1][0] + '" y2="' + S.esc[1][1] + '" stroke="#C82828" stroke-width="' + (2.5*u) + '" stroke-dasharray="' + (6*u) + " " + (4*u) + '" pointer-events="none"/>';
    if(c.length && S.tool !== "escala"){
      if(n) for(var j = 0; j <= n; j++){ var pc = ptAt(L.cortes[j]), r = 9*u; h += '<polygon data-k="c" data-i="' + j + '" points="' + [[pc[0], pc[1]-r], [pc[0]+r, pc[1]], [pc[0], pc[1]+r], [pc[0]-r, pc[1]]].map(function(q){ return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ") + '" fill="#fff" stroke="#D98200" stroke-width="' + (2.2*u) + '" style="cursor:ew-resize"/><circle data-k="c" data-i="' + j + '" cx="' + pc[0].toFixed(1) + '" cy="' + pc[1].toFixed(1) + '" r="' + (16*u) + '" fill="transparent" style="cursor:ew-resize"/>'; }
      c.forEach(function(q, i){ h += '<circle data-k="v" data-i="' + i + '" cx="' + q[0] + '" cy="' + q[1] + '" r="' + (6.5*u) + '" fill="' + (i === S.sel ? "#D98200" : "#fff") + '" stroke="#0B2D50" stroke-width="' + (2*u) + '"/><circle data-k="v" data-i="' + i + '" cx="' + q[0] + '" cy="' + q[1] + '" r="' + (15*u) + '" fill="transparent" style="cursor:move"/>'; });
      h += '<text x="' + (c[0][0] + 10*u) + '" y="' + (c[0][1] - 10*u) + '" font-size="' + (11*u) + '" font-weight="700" fill="#0B2D50" font-family="Montserrat,Arial,sans-serif" pointer-events="none">início</text>';
    }
    svg.innerHTML = h;
    svg.setAttribute("class", "mpe-svg" + (S.tool === "tracar" ? " tracando" : S.tool === "escala" ? " calibrando" : ""));
  }
  function ponto(e){ var q = svg.createSVGPoint(); q.x = e.clientX; q.y = e.clientY; var m = svg.getScreenCTM(); if(!m) return [0, 0]; var r = q.matrixTransform(m.inverse()); return [r.x, r.y]; }
  var DICAS = {mover: "Arraste os pontos ou os losangos. Arraste o fundo para mover a vista; a roda do mouse amplia.", tracar: "Clique ao longo da borda do cais, no sentido da numeração dos berços. Clique sobre a linha para inserir um ponto.", escala: "Clique em dois pontos cuja distância real você conhece, como as pontas de um berço."};
  function ferramenta(t){ S.tool = t; S.esc = t === "escala" ? [] : S.esc; Array.prototype.forEach.call(el.querySelectorAll("[data-t]"), function(b){ b.classList.toggle("on", b.getAttribute("data-t") === t); }); $("#mpe-dica").textContent = DICAS[t]; escPintar(); pintar(); }

  /* ---- escala ---- */
  function escPintar(){
    var L = S.L, b = $("#mpe-esc"), h = "";
    if(L.pxm > 0) h += '<p>Escala atual: <b>100 m = ' + fmt(L.pxm*100, 0) + ' px</b> no desenho' + (total() ? '. A linha do cais tem cerca de <b>' + fmt(total()/L.pxm, 0) + ' m</b>.' : '.') + '</p>'; else h += '<p>Ainda sem escala. Calibrar permite conferir se o desenho bate com os comprimentos dos berços.</p>';
    if(S.tool === "escala" && S.esc.length === 2){ var dpx = Math.hypot(S.esc[0][0]-S.esc[1][0], S.esc[0][1]-S.esc[1][1]); h += '<div class="linha"><label>Distância real (m) <input type="number" id="mpe-dm" min="1" step="any" style="width:100px"></label><button class="btn pri" id="mpe-aesc" type="button">Aplicar</button></div><small>Os dois pontos estão a ' + fmt(dpx, 0) + ' px.</small>'; }
    else h += '<div class="linha"><button class="btn" data-t="escala" type="button">Calibrar escala</button>' + (L.pxm > 0 ? '<button class="btn ghost" id="mpe-lesc" type="button">Limpar escala</button>' : "") + '</div>';
    b.innerHTML = h;
  }

  /* ---- berços ---- */
  function distProp(){ var L = S.L, tot = L.bercos.reduce(function(s, b){ return s + (+b.l || 0); }, 0), cum = 0; L.cortes = []; if(!L.bercos.length) return; L.cortes.push(0); L.bercos.forEach(function(b){ cum += (+b.l || 0); L.cortes.push(tot ? cum/tot : 1); }); for(var i = 1; i < L.cortes.length; i++) if(L.cortes[i] <= L.cortes[i-1]) L.cortes[i] = Math.min(1, L.cortes[i-1] + 0.001); }
  function distEscala(){
    var L = S.L, tot = total(); if(!(L.pxm > 0) || !tot) return false;
    var cum = 0, cs = [0]; L.bercos.forEach(function(b){ cum += (+b.l || 0) * L.pxm; cs.push(cum / tot); });
    if(cs[cs.length-1] > 1.0001){ return false; }
    L.cortes = cs; return true;
  }
  function info(i){
    var L = S.L, b = L.bercos[i], tot = total(); if(!tot || L.cortes.length < L.bercos.length + 1) return "";
    var sc = (L.cortes[i+1] - L.cortes[i]) * tot / (+b.l || 1);
    if(!(L.pxm > 0)) return "Ocupa " + fmt((L.cortes[i+1] - L.cortes[i])*100, 1) + "% da linha do cais.";
    var r = sc / L.pxm; if(r < 0.85) return "⚠ O desenho está " + fmt((1-r)*100, 0) + "% mais curto que a metragem.";
    if(r > 1.15) return "⚠ O desenho está " + fmt((r-1)*100, 0) + "% mais longo que a metragem."; return "✓ Confere com a escala.";
  }
  function listaB(){
    var L = S.L;
    $("#mpe-bl").innerHTML = L.bercos.map(function(b, i){
      return '<div class="mpe-b' + (i === S.selB ? " sel" : "") + '" data-i="' + i + '"><input type="text" data-f="n" maxlength="12" value="' + esc(b.n) + '" aria-label="Nome do berço ' + (i+1) + '" placeholder="Nº">' +
        '<label style="display:flex;gap:6px;align-items:center"><input type="number" data-f="l" min="1" step="any" value="' + esc(b.l) + '" aria-label="Comprimento do berço ' + esc(b.n) + ' em metros"> m</label>' +
        '<span class="bt"><button type="button" data-a="up" title="Subir"' + (i === 0 ? " disabled" : "") + '>↑</button><button type="button" data-a="dn" title="Descer"' + (i === L.bercos.length-1 ? " disabled" : "") + '>↓</button><button type="button" data-a="del" title="Remover">✕</button></span>' +
        '<span class="mpe-inf' + (/^⚠/.test(info(i)) ? " av" : "") + '" data-info="' + i + '">' + esc(info(i)) + '</span></div>';
    }).join("") || '<p>Nenhum berço ainda. Clique em “+ Adicionar berço”.</p>';
    totPintar();
  }
  function totPintar(){
    var L = S.L, soma = L.bercos.reduce(function(s, b){ return s + (+b.l || 0); }, 0), t = $("#mpe-tot");
    t.textContent = L.bercos.length ? "Soma dos berços: " + fmt(soma, 1) + " m" + (L.pxm > 0 && total() ? ". Linha do cais pela escala: " + fmt(total()/L.pxm, 0) + " m." : ".") : "";
  }
  function atualizaInfos(){ Array.prototype.forEach.call(el.querySelectorAll("[data-info]"), function(s){ var t = info(+s.getAttribute("data-info")); s.textContent = t; s.className = "mpe-inf" + (/^⚠/.test(t) ? " av" : ""); }); totPintar(); }
  function proximoNome(){ var m = 0; S.L.bercos.forEach(function(b){ if(/^\d+$/.test(b.n)) m = Math.max(m, +b.n); }); return String(m + 1); }

  /* ---- zoom / vista ---- */
  function ver(f, cx, cy){
    var L = S.L, v = S.view, w = Math.max(L.w/12, Math.min(L.w*1.6, v.w / f)), k = w / v.w; cx = cx == null ? v.x + v.w/2 : cx; cy = cy == null ? v.y + v.h/2 : cy;
    v.x = cx - (cx - v.x)*k; v.y = cy - (cy - v.y)*k; v.w = w; v.h = v.h*k; pintar();
  }
  function tudo(){ S.view = {x: 0, y: 0, w: S.L.w, h: S.L.h}; pintar(); }

  /* ---- interação no desenho ---- */
  function addPonto(p){
    var L = S.L, c = L.cais;
    if(c.length >= 2){ var n = perto(p); if(n.d < 12*px()){ c.splice(n.seg + 1, 0, [Math.round(n.q[0]*10)/10, Math.round(n.q[1]*10)/10]); S.sel = n.seg + 1; escPintar(); atualizaInfos(); return; } }
    var antes = total(), cortesPx = L.cortes.map(function(t){ return t * antes; });
    c.push([Math.round(Math.max(0, Math.min(L.w, p[0]))*10)/10, Math.round(Math.max(0, Math.min(L.h, p[1]))*10)/10]);
    var depois = total(); if(antes > 0 && depois > 0) L.cortes = cortesPx.map(function(x){ return x / depois; });   /* os berços ficam onde estavam; só a linha cresce */
    S.sel = c.length - 1; escPintar(); atualizaInfos();
  }
  svg.addEventListener("pointerdown", function(e){
    if(e.button > 0) return;
    var t = e.target, k = t.getAttribute && t.getAttribute("data-k"), p = ponto(e);
    if(k === "v"){ S.sel = +t.getAttribute("data-i"); S.drag = {t: "v", i: S.sel}; }
    else if(k === "c"){ S.drag = {t: "c", i: +t.getAttribute("data-i")}; }
    else if(k === "b"){ S.selB = +t.getAttribute("data-i"); listaB(); pintar(); return; }
    else if(S.tool === "tracar"){ addPonto(p); pintar(); return; }
    else if(S.tool === "escala"){ if(S.esc.length >= 2) S.esc = []; S.esc.push(p); escPintar(); pintar(); return; }
    else { S.sel = -1; S.drag = {t: "pan", x: e.clientX, y: e.clientY, vx: S.view.x, vy: S.view.y, u: px()}; }
    try{ svg.setPointerCapture(e.pointerId); }catch(x){}
    pintar();
  });
  svg.addEventListener("pointermove", function(e){
    var d = S.drag; if(!d) return; var L = S.L;
    if(d.t === "pan"){ S.view.x = d.vx - (e.clientX - d.x)*d.u; S.view.y = d.vy - (e.clientY - d.y)*d.u; pintar(); return; }
    var p = ponto(e);
    if(d.t === "v"){ L.cais[d.i] = [Math.round(Math.max(0, Math.min(L.w, p[0]))*10)/10, Math.round(Math.max(0, Math.min(L.h, p[1]))*10)/10]; }
    else if(d.t === "c"){ var n = perto(p), lo = d.i > 0 ? L.cortes[d.i-1] + 0.002 : 0, hi = d.i < L.cortes.length-1 ? L.cortes[d.i+1] - 0.002 : 1; L.cortes[d.i] = Math.max(lo, Math.min(hi, n.t)); }
    atualizaInfos(); pintar();
  });
  function solta(e){ S.drag = null; try{ svg.releasePointerCapture(e.pointerId); }catch(x){} }
  svg.addEventListener("pointerup", solta); svg.addEventListener("pointercancel", solta);
  svg.addEventListener("wheel", function(e){ e.preventDefault(); var p = ponto(e); ver(e.deltaY < 0 ? 1.18 : 1/1.18, p[0], p[1]); }, {passive: false});

  /* ---- painel ---- */
  el.addEventListener("click", function(e){
    var b = e.target.closest ? e.target.closest("button") : null; if(!b) return;
    var t = b.getAttribute("data-t"); if(t){ ferramenta(t); return; }
    var L = S.L, id = b.id, row = b.closest(".mpe-b");
    if(row && b.getAttribute("data-a")){
      var i = +row.getAttribute("data-i"), a = b.getAttribute("data-a");
      if(a === "up" && i > 0){ L.bercos.splice(i-1, 0, L.bercos.splice(i, 1)[0]); S.selB = i-1; }
      else if(a === "dn" && i < L.bercos.length-1){ L.bercos.splice(i+1, 0, L.bercos.splice(i, 1)[0]); S.selB = i+1; }
      else if(a === "del"){ L.bercos.splice(i, 1); S.selB = Math.max(0, Math.min(S.selB, L.bercos.length-1)); }
      distProp(); listaB(); pintar(); msg("As divisões voltaram à distribuição proporcional. Ajuste arrastando os losangos."); return;
    }
    if(id === "mpe-add"){ if(L.bercos.length >= 60){ msg("No máximo 60 berços.", true); return; } L.bercos.push({n: proximoNome(), l: 150}); S.selB = L.bercos.length-1; distProp(); listaB(); pintar(); msg("Berço adicionado. As divisões voltaram à distribuição proporcional."); }
    else if(id === "mpe-prop"){ distProp(); listaB(); pintar(); msg("Berços distribuídos de forma proporcional ao comprimento, ao longo de toda a linha."); }
    else if(id === "mpe-dpx"){ if(!(L.pxm > 0)){ msg("Calibre a escala primeiro (passo 3).", true); return; } if(distEscala()){ listaB(); pintar(); msg("Berços distribuídos pela escala, a partir do início da linha."); } else msg("Pela escala, os berços não cabem na linha desenhada. Estenda a linha do cais ou use a distribuição proporcional.", true); }
    else if(id === "mpe-inv"){ if(L.cais.length < 2) return; L.cais.reverse(); L.bercos.reverse(); L.cortes = L.cortes.map(function(t){ return 1 - t; }).reverse(); S.selB = Math.max(0, L.bercos.length-1 - S.selB); S.sel = -1; listaB(); pintar(); msg("Sentido da linha invertido; a ordem dos berços acompanhou."); }
    else if(id === "mpe-delv"){ if(S.sel < 0){ msg("Clique num ponto da linha para selecioná-lo.", true); return; } if(L.cais.length <= 2){ msg("A linha precisa de pelo menos 2 pontos.", true); return; } L.cais.splice(S.sel, 1); S.sel = -1; atualizaInfos(); pintar(); }
    else if(id === "mpe-dell"){ if(!L.cais.length || !confirm("Apagar a linha do cais inteira? Os berços continuam na lista.")) return; L.cais = []; S.sel = -1; ferramenta("tracar"); escPintar(); }
    else if(id === "mpe-aesc"){ var m = parseFloat(String($("#mpe-dm").value).replace(",", ".")); if(!(m > 0)){ msg("Informe a distância real em metros.", true); return; } var dpx = Math.hypot(S.esc[0][0]-S.esc[1][0], S.esc[0][1]-S.esc[1][1]); L.pxm = Math.round(dpx/m*1e4)/1e4; S.esc = []; ferramenta("mover"); listaB(); msg("Escala definida: 100 m = " + fmt(L.pxm*100, 0) + " px."); }
    else if(id === "mpe-lesc"){ L.pxm = 0; escPintar(); listaB(); pintar(); }
    else if(id === "mpe-img"){ $("#mpe-file").click(); }
    else if(id === "mpe-noimg"){ L.img = ""; S.novaImg = ""; S.href = ""; pintar(); msg("Sem imagem de fundo."); }
    else if(id === "mpe-zp") ver(1.3); else if(id === "mpe-zm") ver(1/1.3); else if(id === "mpe-zf") tudo();
    else if(id === "mpe-x") fechar(false);
    else if(id === "mpe-ok") salvar();
    else if(id === "mpe-orig") voltarOriginal();
    else if(id === "mpe-hist") carregarVersao();
  });
  el.addEventListener("input", function(e){
    var t = e.target, row = t.closest ? t.closest(".mpe-b") : null, L = S.L;
    if(row){ var i = +row.getAttribute("data-i"), f = t.getAttribute("data-f"); if(f === "n") L.bercos[i].n = t.value.trim().toUpperCase(); else if(f === "l"){ L.bercos[i].l = parseFloat(String(t.value).replace(",", ".")) || 0; atualizaInfos(); } S.selB = i; pintar(); return; }
    if(t.id === "mpe-sim"){ S.simM = parseFloat(t.value) || 0; pintar(); }
    else if(t.id === "mpe-simon"){ S.simOn = t.checked; pintar(); }
    else if(t.name === "mpe-ag"){ L.agua = t.value; pintar(); }
  });
  el.addEventListener("focusin", function(e){ var row = e.target.closest ? e.target.closest(".mpe-b") : null; if(row){ var i = +row.getAttribute("data-i"); if(i !== S.selB){ S.selB = i; Array.prototype.forEach.call(el.querySelectorAll(".mpe-b"), function(r){ r.classList.toggle("sel", +r.getAttribute("data-i") === i); }); pintar(); } } });
  $("#mpe-file").onchange = function(){
    var f = this.files && this.files[0]; if(!f) return; msg("Preparando a imagem…"); var inp = this;
    mpeImagem(f).then(function(r){
      var L = S.L, fx = r.w / L.w, fy = r.h / L.h;
      L.cais = L.cais.map(function(q){ return [Math.round(q[0]*fx*10)/10, Math.round(q[1]*fy*10)/10]; }); if(L.pxm > 0) L.pxm = Math.round(L.pxm*fx*1e4)/1e4;
      L.w = r.w; L.h = r.h; L.img = "enviada"; S.novaImg = r.data; S.href = r.data; S.view = {x: 0, y: 0, w: L.w, h: L.h};
      msg("Imagem pronta (" + r.w + " × " + r.h + " px). Ela só vale depois de salvar."); listaB(); escPintar(); pintar();
    }, function(er){ msg(er.message, true); });
    inp.value = "";
  };

  /* ---- versões, original, salvar, fechar ---- */
  function histPintar(){
    var h = "";
    if(hist.length) h += '<select id="mpe-hs" style="max-width:100%">' + hist.map(function(x, i){ return '<option value="' + i + '">' + esc(x.em + (x.por ? " — " + x.por : "")) + '</option>'; }).join("") + '</select><button class="btn" id="mpe-hist" type="button">Carregar no editor</button>';
    else h += '<small>Ainda não há versões anteriores. A cada salvamento, a versão anterior fica guardada (as 5 últimas). A imagem de fundo não entra nesse histórico.</small>';
    h += '<button class="btn ghost" id="mpe-orig" type="button">' + (MAPA_PADRAO[PORTO.id] ? "Voltar ao desenho original" : "Remover o mapa deste porto") + '</button>';
    $("#mpe-hv").innerHTML = h;
  }
  function carregarVersao(){
    var x = hist[+$("#mpe-hs").value]; if(!x) return; var L = S.L, o = x.layout, fx = L.w / o.w, fy = L.h / o.h;
    L.cais = o.cais.map(function(q){ return [Math.round(q[0]*fx*10)/10, Math.round(q[1]*fy*10)/10]; }); L.bercos = o.bercos.map(function(b){ return {n: b.n, l: b.l}; }); L.cortes = o.cortes.slice(); L.agua = o.agua; L.pxm = o.pxm ? Math.round(o.pxm*fx*1e4)/1e4 : 0; S.selB = 0; S.sel = -1;
    el.querySelector('input[name="mpe-ag"][value="' + L.agua + '"]').checked = true; listaB(); escPintar(); pintar(); msg("Versão de " + x.em + " carregada no editor. Ela só vale depois de salvar.");
  }
  function mudou(){ return JSON.stringify(S.L) !== S.ini || !!S.novaImg; }
  function fechar(forca){
    if(!forca && mudou() && !confirm("Descartar as alterações do mapa?")) return;
    document.removeEventListener("keydown", tecla); window.removeEventListener("resize", pintar); el.remove(); document.body.classList.remove("mpe-on");
  }
  function voltarOriginal(){
    var fab = !!MAPA_PADRAO[PORTO.id];
    if(!confirm(fab ? "Voltar ao desenho original do site? O desenho salvo deixa de valer (a versão fica no histórico)." : "Remover o mapa deste porto? A seção do mapa deixa de aparecer na página.")) return;
    post({acao: "mapa_padrao"}).then(function(){ mapaAplicar(null); fechar(true); toast(fab ? "Desenho original restaurado." : "Mapa removido."); }, function(er){ msg(er.message, true); });
  }
  function salvar(){
    var L = S.L, c = L.cais;
    if(c.length < 2){ msg("Trace a linha do cais com pelo menos 2 pontos.", true); return; }
    if(!L.bercos.length){ msg("Cadastre pelo menos um berço.", true); return; }
    var vistos = {};
    for(var i = 0; i < L.bercos.length; i++){
      var b = L.bercos[i], n = String(b.n || "").trim().toUpperCase(); if(/^\d{1,3}$/.test(n)) n = String(parseInt(n, 10));
      if(!(n === "00-TA" || /^[1-9]\d{0,2}$/.test(n))){ msg("O nome do berço " + (i+1) + " não vale. Use só o número (1, 2, 3…) ou 00-TA.", true); return; }
      if(vistos[n]){ msg("O berço " + n + " aparece duas vezes.", true); return; } vistos[n] = 1; b.n = n;
      if(!(+b.l > 0)){ msg("Informe o comprimento (em metros) do berço " + n + ".", true); return; }
    }
    var corpo = {acao: "mapa_salvar", layout: JSON.parse(JSON.stringify(L))}; corpo.layout.img = String(corpo.layout.img || "").replace(/\?.*$/, "");
    if(L.img === "enviada" && S.novaImg) corpo.imagem = S.novaImg;
    var bt = $("#mpe-ok"); bt.disabled = true; msg("Salvando…");
    post(corpo).then(function(j){
      var m = j.mapa;
      if(S.novaImg && m && m.layout){ try{ localStorage.setItem("dp_mapaimg_" + PORTO.id, JSON.stringify({v: m.layout.imgv, data: S.novaImg})); }catch(x){} }
      mapaAplicar(m); fechar(true); toast("Mapa salvo.");
    }, function(er){ bt.disabled = false; msg(er.message, true); });
  }
  function tecla(e){
    if(e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if(e.key === "Escape"){ e.preventDefault(); fechar(false); }
    else if((e.key === "Delete" || e.key === "Backspace") && S.sel >= 0 && S.L.cais.length > 2){ e.preventDefault(); S.L.cais.splice(S.sel, 1); S.sel = -1; atualizaInfos(); pintar(); }
  }
  document.addEventListener("keydown", tecla); window.addEventListener("resize", pintar);

  /* ---- partida ---- */
  if(S.L.cortes.length !== S.L.bercos.length + 1) distProp();
  el.querySelector('input[name="mpe-ag"][value="' + S.L.agua + '"]').checked = true;
  mapaImagem(S.L, function(src){ S.href = src; pintar(); });
  histPintar(); listaB(); escPintar(); ferramenta(S.tool); tudo();
}
