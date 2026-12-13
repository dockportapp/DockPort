/* =====================================================================================
   FUNDO DE ÁGUA — marca d'água animada e discreta, como a água de uma piscina vista de cima.
   · Desenhada na placa de vídeo (WebGL): ondulação que vai para todos os lados, com a rede irregular de linhas de luz
     (cáusticas) que ela forma no fundo, deformada e cintilando. Nada de imagem nem biblioteca.
   · É só uma camada escura e translúcida sobre a cor de fundo da página (css/agua.css), por trás de todo o conteúdo.
   · Cuida do aparelho: resolução adaptativa, 30 quadros/s em telas de toque, para quando a aba fica escondida,
     fica parada se a pessoa pediu menos movimento e se desliga sozinha se o aparelho não der conta (ou sem WebGL).
   · Ajustes finos de aparência: bloco "AJUSTES" logo abaixo. Para desligar só no seu aparelho: acrescente ?agua=off ao endereço.
   · O administrador liga e desliga o fundo para o porto todo em Configurações do sistema (CONFIG.agua): js/config.js
     guarda a escolha em window.DP_AGUA e chama AguaFundo.ativar(true/false), que monta ou remove o canvas na hora.
   ===================================================================================== */
(function(){
  "use strict";
  if(/[?&]agua=off\b/.test(location.search)) return;

  /* ---------- AJUSTES ---------- */
  var AJ = {
    tinta:   [0.071, 0.239, 0.396],   /* cor das ondulações (azul-marinho), em RGB de 0 a 1 */
    forca:   0.21,                     /* intensidade máxima (opacidade). Subir deixa a marca d'água mais visível */
    ritmo:   0.55,                     /* velocidade das ondas (1 = padrão do código; menor = mais calmo) */
    escala:  1.0                       /* tamanho das ondas (maior = ondas mais largas) */
  };

  var canvas, gl, prog, U = {}, buf, ligado = false;
  var largura = 0, altura = 0, escalaPx = 1, passoEsc = 1;
  var rodando = false, parado = false, perdido = false, raf = 0, t0 = performance.now(), tPausa = 0;
  var toque = window.matchMedia && matchMedia("(pointer:coarse)").matches;
  var intervalo = toque ? 1000/30 : 1000/60;         /* tempo mínimo entre quadros */
  var calmo = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)");
  var ultimo = 0, amostras = [], degraus = 0, ultimoDt = 0, tInicio = 0, primeiro = true;

  var VS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

  var FS = [
    "precision PREC float;",
    "uniform vec2 uRes;uniform float uPx;uniform float uT;uniform vec3 uInk;uniform float uAmt;uniform float uSz;",
    "const float TAU=6.28318530718;",

    /* ruído suave (só para deformar a malha e variar a intensidade) */
    "float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
    "float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);",
    "  return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}",

    /* ONDULAÇÃO: ondas indo para todos os lados (ângulo áureo cobre todas as direções) e cada uma muda de rumo devagar,
       como água de piscina mexida de vários cantos. Uma arrasta a malha da outra, então as cristas nunca são retas. */
    "float ondas(vec2 p,float t){",
    "  float s=0.,pt=0.,peso=1.,fase=.8,freq=1.7,fi=0.;",
    "  for(int i=0;i<6;i++){",
    "    float ang=fi*2.399+.9*sin(t*.045*(1.+.37*fi)+fi*1.9);",
    "    vec2 d=vec2(cos(ang),sin(ang));",
    "    float x=dot(d,p)*freq+t*fase;",
    "    s+=sin(x)*peso;pt+=peso;",
    "    p+=d*cos(x)*.09*peso;",
    "    peso*=.72;fase*=1.18;freq*=1.38;fi+=1.;",
    "  }",
    "  return .5+.5*s/pt;",
    "}",

    /* REDE DE LUZ (cáusticas): pontos que orbitam devagar formam células irregulares; a borda entre as células,
       deformada pela ondulação, vira a rede fina de linhas de luz que se vê no fundo de uma piscina. */
    "vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}",
    "float rede(vec2 p,float t,float wd){",
    "  vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;",
    "  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){",
    "    vec2 g=vec2(float(x),float(y));",
    "    vec2 o=h22(i+g);o=.5+.42*sin(t+6.2831*o);",                                 /* cada ponto gira num pequeno círculo */
    "    vec2 r=g+o-f;float d=dot(r,r);",
    "    if(d<d1){d2=d1;d1=d;}else if(d<d2){d2=d;}",
    "  }",
    "  float e=sqrt(d2)-sqrt(d1);",                                                 /* distância até a borda da célula */
    "  float l=1.-smoothstep(0.,wd,e);",
    "  return l*l;",
    "}",

    "void main(){",
    "  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);",
    "  vec2 q=px*uPx/(100.*uSz);",                                                 /* 1 unidade = 100 px de tela */
    "  float t=uT;",
    "  vec2 w=vec2(vn(q*.22+vec2(0.,t*.030)),vn(q*.22+vec2(8.7,-t*.027)))-.5;",     /* respiração lenta e irregular da superfície */
    "  vec2 qw=q+w*1.5;",
    "  float e=.010/uSz;",
    "  float H=ondas(qw,t),Hx=ondas(qw+vec2(e,0.),t),Hy=ondas(qw+vec2(0.,e),t);",
    "  vec2 g=vec2(Hx-H,Hy-H)/e;",                                                 /* inclinação da superfície */
    "  vec3 n=normalize(vec3(-g*.30,1.));",
    "  vec3 L=normalize(vec3(-.55,-.65,.62));",
    "  float s=dot(n,L)-L.z/length(L);",
    "  float sombra=clamp(.5-s*1.5,0.,1.);",
    "  float fundo=.55*sombra+.45*smoothstep(.62,.30,H);",                         /* manchas macias de água mais escura */
    /* duas redes de luz, em escalas e ângulos diferentes. A ondulação as empurra com força (refração) e uma onda curta
       as faz serpentear, então as linhas são curvas, de espessura variável, e cintilam: nada de rachadura reta. */
    "  vec2 w2=vec2(vn(q*.33+vec2(3.3,t*.020)),vn(q*.33+vec2(-4.1,-t*.018)))-.5;",
    "  vec2 wob=vec2(sin(qw.y*3.3+t*.55)+.6*sin(qw.y*7.1-t*.4),sin(qw.x*2.9-t*.5)+.6*sin(qw.x*6.3+t*.45))*.055;",
    "  vec2 pa=(qw+g*.50+w2*1.0+wob)/.95;",
    "  vec2 pb=mat2(.62,.78,-.78,.62)*(qw*1.05-g*.40-w2*.8-wob)/1.55+7.3;",
    "  float wa=.10+.16*vn(q*.9+vec2(t*.04,2.2)),wb=.12+.18*vn(q*.7+vec2(-t*.035,6.1));",   /* espessura varia pelo caminho */
    "  float C1=rede(pa,t*.30,wa),C2=rede(pb,t*.22+2.,wb);",
    "  float s1=.30+.70*vn(q*.55+vec2(t*.06,9.)),s2=.30+.70*vn(q*.50+vec2(-t*.05,4.));",   /* a luz cintila: trechos mais e menos fortes */
    "  float C=clamp(C1*s1+.60*C2*s2,0.,1.);",
    "  float v=(.46+.54*fundo)*(1.-.80*C);",
    "  vec2 uv=px/uRes;",
    "  float prof=mix(.84,1.,smoothstep(0.,1.,uv.y));",                            /* um pouco mais profunda embaixo */
    "  float a=clamp(v*prof,0.,1.)*uAmt;",
    "  a+=(h21(gl_FragCoord.xy+fract(t))-.5)/255.;",                              /* dithering: sem faixas de cor */
    "  a=max(a,0.);",
    "  gl_FragColor=vec4(uInk*a,a);",                                              /* alfa pré-multiplicado */
    "}"
  ].join("\n");

  function shader(tipo, fonte){
    var s = gl.createShader(tipo); gl.shaderSource(s, fonte); gl.compileShader(s);
    if(!gl.getShaderParameter(s, gl.COMPILE_STATUS)){ throw new Error(gl.getShaderInfoLog(s) || "shader"); }
    return s;
  }

  function iniciaGL(){
    gl = canvas.getContext("webgl", {alpha:true, premultipliedAlpha:true, antialias:false, depth:false, stencil:false, powerPreference:"low-power", preserveDrawingBuffer:false})
      || canvas.getContext("experimental-webgl");
    if(!gl) throw new Error("sem webgl");
    var hp = gl.getShaderPrecisionFormat && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    var prec = hp && hp.precision > 0 ? "highp" : "mediump";
    prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS.replace("PREC", prec)));
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
    gl.useProgram(prog);
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);   /* um triângulo que cobre a tela */
    var loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ["uRes","uPx","uT","uInk","uAmt","uSz"].forEach(function(n){ U[n] = gl.getUniformLocation(prog, n); });
    gl.uniform3f(U.uInk, AJ.tinta[0], AJ.tinta[1], AJ.tinta[2]);
    gl.uniform1f(U.uAmt, AJ.forca);
    gl.uniform1f(U.uSz, AJ.escala);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    perdido = false;
  }

  /* resolução: acompanha a tela até 1,5x (as ondas são macias, então não precisa mais que isso), com teto de pixels */
  function dimensiona(forca){
    var w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var teto = toque ? 1.1e6 : 2.4e6;
    var esc = dpr * passoEsc;
    if(w * h * esc * esc > teto) esc = Math.sqrt(teto / (w * h));
    var bw = Math.max(2, Math.round(w * esc)), bh = Math.max(2, Math.round(h * esc));
    /* a barra de endereço do celular muda a altura o tempo todo: só refaz se mudou de verdade */
    if(!forca && largura === w && Math.abs(altura - h) < 140 && canvas.width === bw) return;
    largura = w; altura = h; escalaPx = esc;
    canvas.width = bw; canvas.height = bh;
    gl.viewport(0, 0, bw, bh);
    gl.uniform2f(U.uRes, bw, bh);
    gl.uniform1f(U.uPx, 1 / esc);
    desenha(agora());
  }

  function agora(){ return (performance.now() - t0) / 1000 * AJ.ritmo; }

  /* a água acompanha o tema do porto: é a cor principal (--blue-rgb) um pouco escurecida */
  function lerTom(){
    var c = getComputedStyle(document.documentElement).getPropertyValue("--blue-rgb").split(",").map(Number);
    if(c.length === 3 && c.every(isFinite)) AJ.tinta = c.map(function(v){ return v * .68 / 255; });
  }
  lerTom();
  new MutationObserver(function(){ lerTom(); if(parado) desenha(agora()); }).observe(document.documentElement, {attributes:true, attributeFilter:["style"]});

  function desenha(t){
    if(!gl || perdido) return;
    gl.uniform3f(U.uInk, AJ.tinta[0], AJ.tinta[1], AJ.tinta[2]);
    gl.uniform1f(U.uT, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* Se o aparelho não acompanha, primeiro baixa a resolução (até 3 vezes); se ainda assim não der, congela num quadro
     bonito. A avaliação é por tempo (a cada ~2,5 s), então reage rápido até em aparelhos bem fracos. */
  function vigia(dt, now){
    if(now - tInicio < 1500) return;                 /* ignora a partida (compilação do shader, layout da página) */
    amostras.push(Math.min(dt, 1500));
    var soma = amostras.reduce(function(a, b){ return a + b; }, 0);
    if(soma < 2500 && amostras.length < 40) return;
    var media = soma / amostras.length; amostras = [];
    if(media > intervalo * 1.55){
      if(degraus < 3){ degraus++; passoEsc *= .78; dimensiona(true); tInicio = now; }
      else { parar(true); }
    }
  }

  function laco(now){
    raf = 0; if(!rodando) return;
    raf = requestAnimationFrame(laco);
    if(now - ultimo < intervalo - 2) return;
    var dt = now - ultimo; ultimo = now;
    desenha(agora());
    if(primeiro){ primeiro = false; return; }      /* o 1º intervalo inclui a espera até começar: não conta */
    ultimoDt = dt; vigia(dt, now);
  }

  function iniciar(){
    if(!canvas || rodando || parado || perdido || document.hidden || (calmo && calmo.matches)) return;
    rodando = true; if(tPausa){ t0 += performance.now() - tPausa; tPausa = 0; }   /* o tempo das ondas continua de onde parou */
    ultimo = 0; amostras = []; primeiro = true; tInicio = performance.now();
    raf = requestAnimationFrame(laco);
  }
  function pausar(){ if(!rodando) return; rodando = false; tPausa = performance.now(); if(raf) cancelAnimationFrame(raf); raf = 0; }
  function parar(definitivo){ pausar(); if(definitivo) parado = true; }

  function visibilidade(){ if(document.hidden) pausar(); else iniciar(); }
  function movimento(){ if(!canvas) return; if(calmo.matches){ pausar(); desenha(40); } else iniciar(); }

  function montar(){
    if(canvas || window.DP_AGUA === false) return;     /* já montado, ou o administrador desligou o fundo animado */
    canvas = document.createElement("canvas");
    canvas.id = "agua"; canvas.setAttribute("aria-hidden", "true");
    document.body.insertBefore(canvas, document.body.firstChild);
    try{ iniciaGL(); }catch(e){ if(canvas.parentNode) canvas.parentNode.removeChild(canvas); canvas = null; gl = null; return; }

    canvas.addEventListener("webglcontextlost", function(ev){ ev.preventDefault(); perdido = true; pausar(); }, false);
    canvas.addEventListener("webglcontextrestored", function(){
      try{ iniciaGL(); dimensiona(true); iniciar(); }catch(e){ canvas.style.display = "none"; }
    }, false);

    if(!ligado){   /* os ouvintes da janela entram uma vez só, mesmo que o fundo seja desligado e ligado de novo */
      ligado = true;
      var espera = 0;
      window.addEventListener("resize", function(){ clearTimeout(espera); espera = setTimeout(function(){ if(canvas) dimensiona(false); }, 120); }, {passive:true});
      document.addEventListener("visibilitychange", visibilidade, false);
      if(calmo){ if(calmo.addEventListener) calmo.addEventListener("change", movimento); else if(calmo.addListener) calmo.addListener(movimento); }
    }

    dimensiona(true);
    canvas.className = "pronto";                    /* entra com um fade suave (css/agua.css) */
    if(calmo && calmo.matches) desenha(40); else iniciar();
  }

  /* desliga de vez: para o laço, solta a placa de vídeo e tira o canvas; a página volta ao fundo liso (css/agua.css) */
  function desmontar(){
    pausar();
    if(canvas){
      try{ var ext = gl && gl.getExtension("WEBGL_lose_context"); if(ext) ext.loseContext(); }catch(e){}
      if(canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
    canvas = null; gl = null; prog = null; buf = null; U = {};
    parado = false; perdido = false; degraus = 0; passoEsc = 1; amostras = []; largura = 0; altura = 0; tPausa = 0; t0 = performance.now();
  }
  function ativar(sim){ window.DP_AGUA = sim !== false; if(window.DP_AGUA) montar(); else desmontar(); }

  /* ganchos para testes e ajustes: AguaFundo.desenhar(40) mostra o quadro do segundo 40 */
  window.AguaFundo = {
    ativar: ativar,
    desenhar: function(t){ pausar(); desenha(t); },
    retomar: function(){ parado = false; iniciar(); },
    pausar: pausar,
    estado: function(){ if(!canvas) return {ativo:false}; return {ativo:true, amostras:amostras.length, rodando:rodando, parado:parado, degraus:degraus, escala:+escalaPx.toFixed(2), msPorQuadro:Math.round(ultimoDt), canvas:canvas.width+"x"+canvas.height}; }
  };

  if(document.body) montar(); else document.addEventListener("DOMContentLoaded", montar);
})();
