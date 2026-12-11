/* Mapa do porto: marca cada embarcação atracada, encostada na linha de atracação e alinhada com ela, na posição do seu berço.
   Carrega ANTES do app.js; renderMapa() é chamada pelo renderBerths() do app.js.
   O desenho é um DADO de cada porto (planilha, aba MAPA; editado em Cadastros > Mapa do porto) e chega em j.mapa. Sem desenho salvo, vale o de fábrica abaixo.
   Formato (v2): mapas[] (cada um com imagem, tamanho em px, escala) > linhas[] (borda onde os berços ficam em sequência: pontos em px da imagem,
   lado da água, numeração dos cabeços) > bercos[] (nome, comprimento em metros, cabeços e defensas em metros) + cortes[] (frações 0..1 do comprimento da linha onde cada berço começa/termina).
   Berço = onde a embarcação fica (berço, cabeços, defensas). O desenho v1 (uma linha só) é convertido por mapaV2(). */
var MAPA = {W:1050, H:390, K:1050/2057};   /* tela do mapa (1050 de largura) e fator px do desenho -> tela, do mapa que está aberto */
var MAPAS = [], LINHAS = [], GEO = {}, MAPA_LAYOUT = null, MAPA_ASSINA = "", MAPA_ATIVO = 0;
var MAPA_PADRAO = {   /* desenhos de fábrica, por porto (formato v1 ou v2) */
  a: {"v":1,"w":2057,"h":764,"img":"assets/mapa/mapa-cais-desenho.png?v=20261020b","imgv":"","agua":"e","pxm":0,"cais":[[1868,242],[1313,225],[1092,341],[966,395],[835,458],[0,504]],"bercos":[{"n":"00-TA","l":180},{"n":"1","l":160},{"n":"2","l":228.51},{"n":"3","l":162.9},{"n":"4","l":200.29},{"n":"5","l":211.42},{"n":"6","l":196.59},{"n":"7","l":137},{"n":"8","l":120},{"n":"9","l":239.9}],"cortes":[0,0.091395,0.172636,0.288662,0.367074,0.463485,0.565252,0.663365,0.731738,0.791627,0.911354]}
};
function mapaV2(L){   /* v1 (uma linha) -> v2 */
  if(!L || L.mapas) return L || null;
  return {v:2, mapas:[{id:"m1", nome:"Mapa do porto", w:L.w, h:L.h, img:L.img, imgv:L.imgv || "", pxm:L.pxm || 0,
    linhas:[{id:"l1", nome:"Linha 1", agua:L.agua || "e", num:"continua", cais:L.cais, bercos:L.bercos, cortes:L.cortes}]}]};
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
function mapaItem(s, p0, p1, w, kind, faixa, agua){   /* embarcação encostada no cais, girada pela direção do cais; faixa 1 = segunda fileira, mais para dentro da água */
  var f = mapaFrame(p0, p1, agua), h = w*ASPECTO[kind], d = h/2 + 2.5 + (faixa ? h + 3 : 0);
  return {s:s, x:(p0.x + p1.x)/2 + f.nx*d, y:(p0.y + p1.y)/2 + f.ny*d, w:w, h:h, kind:kind, rot:Math.round(f.ang*10)/10, ux:f.ux, uy:f.uy, nx:f.nx, ny:f.ny};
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
    var G = GEO[k], Lb = G.L, sc = G.sc*MAPA.K, eixo = (G.b - G.a)*MAPA.K, ag = mapaAguaDe(k);   /* sc = px da tela por metro neste berço */
    [false, true].forEach(function(cb){                                       /* primeiro os encostados no cais; depois os a contra bordo (/CB), na fileira de fora */
      var ships = por[k].filter(function(s){ return ehCB(s.cais) === cb; }).sort(function(a, b){ var da = parseDate(a.chegada), db = parseDate(b.chegada); return (da?+da:0) - (db?+db:0); });
      if(!ships.length) return;
      var c = ships.map(compM), gap = 10, total = c.reduce(function(a, b){ return a + b; }, 0) + gap*(c.length-1), f = total > Lb ? Lb/total : 1, cur = (Lb - total*f)/2;
      ships.forEach(function(s, i){
        var m = c[i], w = Math.min(Math.max(m*sc*f, 30), eixo), p0 = mapaPt(k, cur/Lb), p1 = mapaPt(k, (cur + m*f)/Lb);
        cur += (m + gap)*f;
        itens.push(mapaItem(s, p0, p1, w, mapaTipo(m), cb || (ships.length >= 4 && i % 2), ag));
      });
    });
  });
  multi.forEach(function(g){                                                    /* embarcação em dois ou mais berços: ocupa os dois */
    var ks = g.ks.slice().sort(function(a, b){ return GEO[a].a - GEO[b].a; }), ag = mapaAguaDe(ks[0]), p0 = mapaPt(ks[0], 0), p1 = mapaPt(ks[ks.length-1], 1), len = mapaFrame(p0, p1, ag).len;
    itens.push(mapaItem(g.s, p0, p1, Math.max(30, Math.min(len, compM(g.s)*GEO[ks[0]].sc*MAPA.K)), mapaTipo(compM(g.s)), ehCB(g.s.cais) ? 1 : 0, ag));
  });
  for(var it = 0; it < 40; it++){                                               /* se dois desenhos ainda se tocarem, afasta um do outro ao longo da linha */
    var moved = false;
    for(var i = 0; i < itens.length; i++) for(var j = i+1; j < itens.length; j++){
      var A = itens[i], B = itens[j], dx = B.x - A.x, dy = B.y - A.y, along = dx*A.ux + dy*A.uy, across = dx*A.nx + dy*A.ny;
      var ox = (A.w + B.w)/2 + 2 - Math.abs(along), oy = (A.h + B.h)/2 + 1 - Math.abs(across);
      if(ox <= 0 || oy <= 0) continue;
      var sg = along < 0 ? -1 : 1, q = ox/2 + 0.1;
      A.x -= sg*q*A.ux; A.y -= sg*q*A.uy; B.x += sg*q*A.ux; B.y += sg*q*A.uy; moved = true;
    }
    if(!moved) break;
  }
  return itens;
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
    var info = "Berço " + s.cais + (bdTxt ? " · " + bdTxt : "");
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
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + m.w + " " + m.h + '"><rect width="100%" height="100%" fill="#EAF1F7"/></svg>');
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
  var ms = document.getElementById("mapa-sec"); if(ms && typeof state !== "undefined") ms.hidden = state.tab !== "atracados" || !mapaTem();
}
(function(){   /* ao abrir: o último desenho guardado neste aparelho (ou o de fábrica), sem esperar o servidor */
  var L = null, t = null; try{ t = localStorage.getItem("dp_mapa_" + PORTO.id); }catch(e){}
  if(t){ try{ L = mapaV2(JSON.parse(t)); }catch(e){ L = null; } }
  if(!L){ L = mapaV2(MAPA_PADRAO[PORTO.id] || null); t = JSON.stringify(L); }
  MAPA_ASSINA = t; mapaConfigurar(L, mapaAtivoGuardado()); mapaDom();
})();
