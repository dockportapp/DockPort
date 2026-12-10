/* Fundo de água em movimento da tela de login (WebGL, com plano B em CSS).
   - luz que dança no fundo (cáusticas), com um foco de luz que segue o mouse/dedo
   - toque ou clique cria uma onda
   - pausa quando a aba está escondida ou a tela de login fecha
   - com "reduzir movimento" ligado no sistema, mostra um quadro parado */
var AGUA = (function(){
  var VS = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";
  var FS = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH", "precision highp float;", "#else", "precision mediump float;", "#endif",
    "uniform vec2 uRes; uniform float uT; uniform vec2 uM; uniform vec3 uR;",
    "const float TAU = 6.28318530718;",
    "float caustic(vec2 uv, float time){",
    "  vec2 p = mod(uv * TAU, TAU) - 250.0; vec2 i = p; float c = 1.0; float inten = 0.005;",
    "  for(int n = 0; n < 5; n++){",
    "    float t = time * (1.0 - (3.5 / float(n + 1)));",
    "    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));",
    "    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));",
    "  }",
    "  c /= 5.0; c = 1.17 - pow(c, 1.4); return pow(abs(c), 8.0);",
    "}",
    "float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }",
    "void main(){",
    "  vec2 q = gl_FragCoord.xy / uRes; float asp = uRes.x / uRes.y;",
    "  vec2 p = vec2(q.x * asp, q.y); vec2 m = vec2(uM.x * asp, uM.y);",
    "  vec2 d = p - vec2(uR.x * asp, uR.y); float r = length(d);",
    "  float ring = exp(-pow((r - uR.z * 0.45) * 14.0, 2.0)) * exp(-uR.z * 1.6);",
    "  vec2 uv = p + normalize(d + 1e-4) * ring * 0.03;",
    "  float dm = length(p - m);",
    "  vec3 deep = vec3(0.010, 0.045, 0.085); vec3 mid = vec3(0.035, 0.19, 0.30);",
    "  float sun = exp(-length(q - vec2(0.15, 0.98)) * 1.5);",
    "  vec3 col = mix(deep, mid, clamp(sun * 0.95 + 0.08, 0.0, 1.0));",
    "  float caus = caustic(uv * 1.1, uT * 0.35) + caustic(uv * 1.9 + 3.1, uT * 0.5 + 7.0) * 0.6;",
    "  float lamp = exp(-dm * dm * 7.0);",
    "  col += vec3(0.30, 0.62, 0.78) * caus * (0.30 + 0.9 * sun + 1.2 * lamp) * 0.55;",
    "  col += vec3(0.70, 0.90, 1.00) * ring * 0.25;",
    "  col += pow(caus, 2.0) * 0.12;",
    "  col *= 1.0 - 0.55 * pow(length(q - 0.5) * 1.2, 2.0);",
    "  col += (hash(gl_FragCoord.xy + uT) - 0.5) / 128.0;",
    "  gl_FragColor = vec4(col, 1.0);",
    "}"
  ].join("\n");

  var cv, host, gl, U = {}, raf = 0, ok = false, rodando = false, t0 = 0;
  var reduz = false; try{ reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){}
  var alvo = {x: 0.6, y: 0.5}, pos = {x: 0.6, y: 0.5}, ultimoMov = -1e9, onda = {x: 0.5, y: 0.5, t: -1e9};

  function sh(tipo, src){ var s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); if(!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function montar(){
    gl = cv.getContext("webgl", {antialias: false, alpha: false, powerPreference: "low-power"}) || cv.getContext("experimental-webgl");
    if(!gl) throw new Error("sem webgl");
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error("link");
    gl.useProgram(pr);
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   /* um triângulo que cobre a tela */
    var a = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ["uRes", "uT", "uM", "uR"].forEach(function(n){ U[n] = gl.getUniformLocation(pr, n); });
    cv.addEventListener("webglcontextlost", function(e){ e.preventDefault(); falhar(); });
  }
  function falhar(){ ok = false; parar(); if(host) host.classList.add("sem-gl"); }
  function tamanho(){
    var esc = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6;          /* resolução menor: a luz é suave e fica leve em celular */
    var w = Math.max(2, Math.round(cv.clientWidth * esc)), h = Math.max(2, Math.round(cv.clientHeight * esc));
    if(cv.width !== w || cv.height !== h){ cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
  }
  function quadro(agora){
    tamanho();
    var t = reduz ? 6.0 : (agora - t0) / 1000;
    if(!reduz && agora - ultimoMov > 2500){ alvo.x = 0.5 + 0.30 * Math.sin(t * 0.20); alvo.y = 0.5 + 0.25 * Math.cos(t * 0.27); }   /* sem mouse: a luz passeia sozinha */
    pos.x += (alvo.x - pos.x) * 0.06; pos.y += (alvo.y - pos.y) * 0.06;
    gl.uniform2f(U.uRes, cv.width, cv.height); gl.uniform1f(U.uT, t); gl.uniform2f(U.uM, pos.x, pos.y);
    gl.uniform3f(U.uR, onda.x, onda.y, Math.min((agora - onda.t) / 1000, 99));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function laco(agora){ if(!rodando) return; quadro(agora); raf = requestAnimationFrame(laco); }
  function coord(e){ var r = cv.getBoundingClientRect(); return {x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height}; }

  function iniciar(canvas, caixa){
    cv = canvas; host = caixa;
    try{ montar(); ok = true; }catch(e){ falhar(); return; }
    host.addEventListener("pointermove", function(e){ var c = coord(e); alvo.x = c.x; alvo.y = c.y; ultimoMov = performance.now(); });
    host.addEventListener("pointerdown", function(e){ var c = coord(e); onda.x = c.x; onda.y = c.y; onda.t = performance.now(); if(reduz) quadro(performance.now()); });
    window.addEventListener("resize", function(){ if(ok && !rodando && !host.hidden) quadro(performance.now()); });
    document.addEventListener("visibilitychange", function(){ if(document.hidden) pausar(); else if(!host.hidden) ligar(); });
  }
  function ligar(){ if(!ok || rodando) return; if(reduz){ quadro(performance.now()); return; } rodando = true; t0 = t0 || performance.now(); raf = requestAnimationFrame(laco); }
  function pausar(){ rodando = false; if(raf) cancelAnimationFrame(raf); raf = 0; }
  function parar(){ pausar(); }
  return {iniciar: iniciar, ligar: ligar, parar: parar};
})();
