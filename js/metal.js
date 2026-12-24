/* Logos "escavados no metal": relevo e sombra suave, gerados no aparelho a partir da própria imagem.
   O desenho e as cores não mudam. Vale para o logo de qualquer porto; se algo falhar, fica o logo original. */
(function(){
  var SEL = ".gt-dock img",   /* o logo do porto fica na janela quadrada (css/premium.css), sem relevo */
     
      S = Math.min(4, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));   /* desenha na resolução real da tela */

  function reduz(img, w, h){   /* reduz pela metade em etapas: imagem grande não fica serrilhada */
    var f = img, fw = img.naturalWidth, fh = img.naturalHeight;
    while(fw > w*2 && fh > h*2){
      var c = document.createElement("canvas"); c.width = fw = Math.round(fw/2); c.height = fh = Math.round(fh/2);
      var g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(f, 0, 0, fw, fh); f = c;
    }
    return f;
  }

  function desfoca(a, w, h, r){   /* média em caixa, 3 passadas, nas duas direções */
    var s = a.slice(), t = new Float32Array(a.length), p, x, y, k, q;
    for(p = 0; p < 3; p++){
      for(y = 0; y < h; y++){
        q = 0; for(k = -r; k <= r; k++) q += s[y*w + Math.min(w-1, Math.max(0, k))];
        for(x = 0; x < w; x++){ t[y*w+x] = q/(2*r+1); q += s[y*w + Math.min(w-1, x+r+1)] - s[y*w + Math.max(0, x-r)]; }
      }
      for(x = 0; x < w; x++){
        q = 0; for(k = -r; k <= r; k++) q += t[Math.min(h-1, Math.max(0, k))*w + x];
        for(y = 0; y < h; y++){ s[y*w+x] = q/(2*r+1); q += t[Math.min(h-1, y+r+1)*w + x] - t[Math.max(0, y-r)*w + x]; }
      }
    }
    return s;
  }

  function escavar(img, cw, ch){   /* cw x ch: tamanho na tela; a imagem é desenhada com uma pequena margem para a borda */
    var w = Math.round(cw*S), h = Math.round(ch*S), c = document.createElement("canvas"); c.width = w; c.height = h;
    var g = c.getContext("2d"), m = 3*S, k = Math.min((w-2*m)/img.naturalWidth, (h-2*m)/img.naturalHeight),
        dw = img.naturalWidth*k, dh = img.naturalHeight*k;
    g.imageSmoothingQuality = "high";
    g.drawImage(reduz(img, dw, dh), (w-dw)/2, (h-dh)/2, dw, dh);
    var px = g.getImageData(0, 0, w, h), d = px.data, n = w*h, A = new Float32Array(n), B = new Float32Array(n), i, j, x, y;
    for(i = 0; i < n; i++){
      A[i] = d[i*4+3]/255;
      B[i] = A[i]*Math.max(0, Math.min(1, ((d[i*4]*.3 + d[i*4+1]*.59 + d[i*4+2]*.11)/255 - .72)*5));   /* partes claras ficam em relevo */
    }
    var cava = desfoca(A, w, h, S), relevo = desfoca(B, w, h, S), sombra = desfoca(A, w, h, 3*S);
    function alt(xx, yy){ var q = yy*w + xx; return (relevo[q]*3.2 - cava[q]*5)*S; }
    for(y = 0; y < h; y++) for(x = 0; x < w; x++){
      i = y*w + x;
      var nx = (alt(Math.max(0, x-1), y) - alt(Math.min(w-1, x+1), y))/2,
          ny = (alt(x, Math.max(0, y-1)) - alt(x, Math.min(h-1, y+1)))/2,
          len = Math.sqrt(nx*nx + ny*ny + 1); nx /= len; ny /= len;
      var nz = 1/len, dot = nx*-.45 + ny*-.7 + nz*.55,
          luz = 1 + (dot - .55)*(dot < .55 ? .5 : .95),
          brilho = Math.pow(Math.max(0, nx*-.26 + ny*-.41 + nz*.87), 28) - .02,
          a = A[i], dentro = a*(1 - sombra[Math.max(0, y-2*S)*w + Math.max(0, x-S)]);
      var borda = Math.max(0, Math.min(1, cava[i]*6))*(1 - a), dl = luz - 1,
          ab = borda*Math.min(.85, Math.abs(dl)*(dl > 0 ? 1.5 : .9)), t = a + ab*(1 - a);
      for(j = 0; j < 3; j++){
        var v = d[i*4+j]*(1 + (luz - 1)*.7)*(1 - dentro*.14) + brilho*70;
        v = Math.max(0, Math.min(255, v));
        d[i*4+j] = t ? (v*a + (dl > 0 ? 255 : 0)*ab*(1 - a))/t : 0;
      }
      d[i*4+3] = t*255;
    }
    g.putImageData(px, 0, 0);
    return c.toDataURL();
  }

  function aplicar(el){
    if(el.hasAttribute("data-logo-pend")) return;
    var atual = el.getAttribute("src");
    if(atual !== el._metal) el._orig = atual;   /* o sistema trocou o logo */
    var cw = el.offsetWidth, ch = el.offsetHeight;
    if(!cw || !ch || !el._orig) return;   /* escondido: o ResizeObserver chama de novo ao aparecer */
    var chave = el._orig + "|" + cw + "x" + ch;
    if(chave === el._chave && atual === el._metal) return;
    el._chave = chave;
    var img = new Image();
    img.onload = function(){
      if(el._chave !== chave) return;
      try{ el._metal = escavar(img, cw, ch); el.setAttribute("src", el._metal); }catch(e){}
    };
    img.src = el._orig;
  }

  var tam = window.ResizeObserver ? new ResizeObserver(function(l){ l.forEach(function(e){ aplicar(e.target); }); }) : null;
  Array.prototype.forEach.call(document.querySelectorAll(SEL), function(el){
    new MutationObserver(function(){ if(el.getAttribute("src") !== el._metal) aplicar(el); }).observe(el, {attributes: true, attributeFilter: ["src", "data-logo-pend"]});
    el.addEventListener("load", function(){ aplicar(el); });
    if(tam) tam.observe(el);
    aplicar(el);
  });
})();
