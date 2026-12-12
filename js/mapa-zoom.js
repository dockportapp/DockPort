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
  var NAVY = "#1B3A6B", LARANJA = "#D98200", el = null, ultimoFoco = null;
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
    g += '<defs><linearGradient id="mzA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6FAFE"/><stop offset="1" stop-color="#D3E4F3"/></linearGradient>' +
         '<linearGradient id="mzC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#D3DCE8"/></linearGradient>' +
         '<linearGradient id="mzQ" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9ECF0"/><stop offset="1" stop-color="#CDD4DC"/></linearGradient></defs>';
    g += '<rect width="' + W + '" height="' + YQ + '" fill="url(#mzA)"/>';
    [[30,20],[W*0.4,34],[W*0.72,24],[W-50,60],[18,100],[W*0.55,112]].forEach(function(o){ g += '<path d="M' + o[0].toFixed(0) + ' ' + o[1] + ' q4 -3 8 0 t8 0 t8 0" fill="none" stroke="#B4CDE4" stroke-width=".9" stroke-linecap="round"/>'; });
    g += '<rect y="' + YQ + '" width="' + W + '" height="' + (H - YQ) + '" fill="url(#mzQ)"/><rect y="' + (YQ - 1) + '" width="' + W + '" height="3.4" fill="' + NAVY + '"/>';
    /* espias (só com a amarração registrada): da embarcação para cada cabeço registrado */
    if(usados.length){
      usados.forEach(function(u, k){ var fx = usados.length === 1 ? (x0 + x1)/2 : x0 + 20 + k*((len - 40)/(usados.length - 1));
        g += '<line x1="' + fx.toFixed(1) + '" y1="' + hy1 + '" x2="' + X[u].toFixed(1) + '" y2="' + (YQ + 36) + '" stroke="' + NAVY + '" stroke-width="1.5" stroke-linecap="round"/><rect x="' + (fx - 2.6).toFixed(1) + '" y="' + (hy1 - 2.6) + '" width="5.2" height="5.2" rx="1.2" fill="#fff" stroke="' + NAVY + '" stroke-width="1.2"/>'; });
    }
    /* casco (proa à direita; Bombordo ao cais espelha) */
    var casco = flip
      ? 'M' + (x0 + bico) + ' ' + hy0 + ' H' + (x1 - 8) + ' Q' + x1 + ' ' + hy0 + ' ' + x1 + ' ' + (hy0 + 8) + ' V' + (hy1 - 8) + ' Q' + x1 + ' ' + hy1 + ' ' + (x1 - 8) + ' ' + hy1 + ' H' + (x0 + bico) + ' Q' + (x0 + 6) + ' ' + (hy1 - 4) + ' ' + x0 + ' ' + ym + ' Q' + (x0 + 6) + ' ' + (hy0 + 4) + ' ' + (x0 + bico) + ' ' + hy0 + ' Z'
      : 'M' + (x0 + 8) + ' ' + hy0 + ' H' + (x1 - bico) + ' Q' + (x1 - 6) + ' ' + (hy0 + 4) + ' ' + x1 + ' ' + ym + ' Q' + (x1 - 6) + ' ' + (hy1 - 4) + ' ' + (x1 - bico) + ' ' + hy1 + ' H' + (x0 + 8) + ' Q' + x0 + ' ' + hy1 + ' ' + x0 + ' ' + (hy1 - 8) + ' V' + (hy0 + 8) + ' Q' + x0 + ' ' + hy0 + ' ' + (x0 + 8) + ' ' + hy0 + ' Z';
    g += '<path d="' + casco + '" fill="url(#mzC)" stroke="' + NAVY + '" stroke-width="1.8" stroke-linejoin="round"/>';
    var nh = Math.max(2, Math.min(7, Math.floor((len - bico - 60)/30)));
    for(i = 0; i < nh; i++){ var hx = (flip ? x0 + bico + 18 : x0 + 46) + i*((len - bico - 80)/Math.max(1, nh - 1)) * (nh > 1 ? 1 : 0); g += '<rect x="' + hx.toFixed(1) + '" y="' + (hy0 + 9) + '" width="20" height="28" rx="1.6" fill="#fff" stroke="#5C7595" stroke-width="1"/><path d="M' + (hx + 6.7).toFixed(1) + ' ' + (hy0 + 9) + ' V' + (hy0 + 37) + ' M' + (hx + 13.3).toFixed(1) + ' ' + (hy0 + 9) + ' V' + (hy0 + 37) + '" stroke="#B3C0CF" stroke-width=".7"/>'; }
    var ph = flip ? x1 - 44 : x0 + 12; g += '<rect x="' + ph + '" y="' + (hy0 + 7) + '" width="32" height="32" rx="3" fill="#EDF1F6" stroke="' + NAVY + '" stroke-width="1.1"/><circle cx="' + (ph + 16) + '" cy="' + ym + '" r="4.4" fill="#fff" stroke="' + NAVY + '" stroke-width="1"/>';
    g += '<text x="' + ((x0 + x1)/2).toFixed(1) + '" y="' + (hy0 - 7) + '" text-anchor="middle" ' + rot + ' font-size="10.5" font-weight="800" fill="' + NAVY + '">' + esc(s.navio) + '</text>';
    if(sabe){ g += '<text x="' + (flip ? x1 - 4 : x0 + 4) + '" y="' + (hy0 - 7) + '" text-anchor="' + (flip ? "end" : "start") + '" ' + rot + ' font-size="6.6" font-weight="700" letter-spacing="1.4" fill="#51657E">POPA</text><text x="' + (flip ? x0 + 4 : x1 - 4) + '" y="' + (hy0 - 7) + '" text-anchor="' + (flip ? "start" : "end") + '" ' + rot + ' font-size="6.6" font-weight="700" letter-spacing="1.4" fill="#51657E">PROA</text>'; }
    /* defensas: entre o casco e o cais, numeradas na ordem em que aparecem na lista abaixo */
    B.d.forEach(function(d, k){
      var x = xPos(d.p); if(x == null) return; var mv = d.c === "M", w = mv ? 20 : 15, col = mv ? LARANJA : "#2B3748";
      g += '<rect x="' + (x - w/2).toFixed(1) + '" y="' + (YQ - 10.5) + '" width="' + w + '" height="9.5" rx="2.4" fill="' + col + '"' + (mv ? ' stroke="#fff" stroke-width="1.2" stroke-dasharray="2.6 2"' : '') + '/>';
      g += '<circle cx="' + x.toFixed(1) + '" cy="' + (YQ + 15) + '" r="7.4" fill="' + col + '"/><text x="' + x.toFixed(1) + '" y="' + (YQ + 18.4) + '" text-anchor="middle" ' + rot + ' font-size="9.4" font-weight="700" fill="#fff">' + (k + 1) + '</text>';
    });
    /* cabeços */
    c.forEach(function(num){ var x = X[num], hit = usados.indexOf(num) >= 0;
      g += '<circle cx="' + x.toFixed(1) + '" cy="' + (YQ + 44) + '" r="9" fill="#fff" stroke="' + NAVY + '" stroke-width="' + (hit ? 2.4 : 1.7) + '"/><circle cx="' + x.toFixed(1) + '" cy="' + (YQ + 44) + '" r="3.1" fill="' + NAVY + '"/>' +
           '<rect x="' + (x - 11).toFixed(1) + '" y="' + (YQ + 58) + '" width="22" height="13" rx="3" fill="#fff" stroke="' + NAVY + '" stroke-width="1"/><text x="' + x.toFixed(1) + '" y="' + (YQ + 68) + '" text-anchor="middle" ' + rot + ' font-size="9.6" font-weight="700" fill="#0b2a5b">' + esc(num) + '</text>'; });
    g += '<text x="8" y="' + (H - 8) + '" ' + rot + ' font-size="6.4" font-weight="700" letter-spacing="1.5" fill="#51657E">' + (B.cais.length ? "CAIS " + esc(B.cais.join(" / ").toUpperCase()) + " · " : "CAIS · ") + 'BERÇO ' + esc(String(s.cais).toUpperCase().replace(/\s*\/\s*CB$/i, "")) + '</text>';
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
        '<ul class="mz-leg"><li><i class="lc"></i>Cabeço</li><li><i class="lf"></i>Defensa fixa</li><li><i class="lm"></i>Defensa móvel</li>' + (des.espias ? '<li><i class="le"></i>Espia (amarração)</li>' : "") + '</ul>' +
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
