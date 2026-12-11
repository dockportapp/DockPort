/* Cores do porto: o administrador escolhe duas (principal e de destaque) em Configurações e o sistema inteiro
   (line-up público e área logada) se pinta a partir delas. Sem escolha, valem as cores originais do CSS.
   Como funciona: cada tom de azul do CSS é escrito como var(--c-xxxxxx, #XXXXXX), ou seja, a cor original é a reserva.
   Aqui calculamos, para cada tom original, o tom equivalente na paleta escolhida (mesma ideia de matiz, saturação e claridade
   em relação à cor-base) e gravamos em --c-xxxxxx. Tons de status (verde, laranja, vermelho) e a impressão não mudam. */
var CORES = (function(){
  var PADRAO = {principal: "#1F5A94", destaque: "#8DB4D3"};
  var PRIM = ["00263D", "004A8F", "0A2A47", "0A2A48", "0A2C4E", "0A2D50", "0B2D50", "0C3459", "0E3254", "0E3556", "0E3A5F", "0E3A60", "0F2A44", "0F3C66", "0F3E6B", "12263A", "122A48", "12385B", "12446D", "14456F", "14507F", "17263A", "1A5A93", "1A5C97", "1B2C42", "1B3A57", "1B3A6B", "1B5189", "1E3F66", "1F3249", "1F4468", "1F5A94", "2A67A3", "2A74B8", "2F6FA7", "385B82", "3F8AD0", "4F83B5"];
  var ACENTO = ["A6DCF2", "B3C8DD", "B7CBE0", "B9CDE2"];
  /* Visual premium: só tons sóbrios e suaves (estilo Pantone: dessaturados, nunca neon). Qualquer cor escolhida é "domada" para dentro destes limites.
     p = cor principal (escura, vira cabeçalho e botões); d = cor de destaque (clara, vira frisos e detalhes). s = saturação máxima, l0..l1 = faixa de claridade (HSL). */
  var LIM = {p: {s: .42, l0: .14, l1: .38}, d: {s: .38, l0: .58, l1: .82}};
  var PRESETS = [
    {nome: "Azul DockPort", p: "#1F5A94", d: "#8DB4D3"},
    {nome: "Marinho e areia", p: "#2B4568", d: "#C9B88E"},
    {nome: "Petróleo", p: "#2F6068", d: "#A8C5C7"},
    {nome: "Sálvia", p: "#3A5F4E", d: "#B2C4B0"},
    {nome: "Borgonha", p: "#6B2F3E", d: "#D3B3B9"},
    {nome: "Ameixa", p: "#524468", d: "#C2B8D2"},
    {nome: "Terracota", p: "#884B37", d: "#DABCAC"},
    {nome: "Ardósia", p: "#3C4857", d: "#ADB5C0"}
  ];
  function ok(h){ return /^#[0-9a-f]{6}$/i.test(String(h || "")); }
  function rgb(h){ return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function hex(c){ return "#" + c.map(function(v){ v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join("").toUpperCase(); }
  function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
  function hsl(h){
    var c = rgb(h).map(function(v){ return v / 255; }), mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), l = (mx + mn) / 2, s = 0, H = 0, d = mx - mn;
    if(d){
      s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      H = mx === c[0] ? (c[1] - c[2]) / d + (c[1] < c[2] ? 6 : 0) : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
      H *= 60;
    }
    return [H, s, l];
  }
  function deHsl(H, s, l){
    H = ((H % 360) + 360) % 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
    var a = s * Math.min(l, 1 - l);
    function f(n){ var k = (n + H / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }
    return hex([f(0) * 255, f(8) * 255, f(4) * 255]);
  }
  function mistura(a, b, t){ var x = rgb(a), y = rgb(b); return hex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]); }
  function lum(h){ var c = rgb(h).map(function(v){ v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
  function contraste(a, b){ var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
  /* tom original -> tom na paleta nova: leva junto a diferença de matiz, a proporção de saturação e a diferença de claridade da cor-base */
  function leva(orig, base0, base1){
    var o = hsl(orig), a = hsl(base0), b = hsl(base1);
    var sat = a[1] > .02 ? o[1] * (b[1] / a[1]) : o[1];
    var dl = o[2] > .8 ? 0 : (b[2] - a[2]) * (o[2] > .62 ? .5 : 1);
    return deHsl(o[0] + (b[0] - a[0]), Math.min(sat, Math.max(o[1], b[1])), o[2] + dl);
  }
  /* leva qualquer cor para a faixa sóbria do papel ("p" principal, "d" destaque). O azul padrão do DockPort é aceito como está. */
  function domar(h, papel){
    h = String(h).toUpperCase();
    if(h === (papel === "p" ? PADRAO.principal : PADRAO.destaque)) return h;
    var q = hsl(h), L = LIM[papel], s = Math.min(q[1], L.s), l = clamp(q[2], L.l0, L.l1), r = deHsl(q[0], s, l);
    if(papel === "p") while(contraste(r, "#FFFFFF") < 4.5 && l > .1){ l -= .02; r = deHsl(q[0], s, l); }   /* tons amarelados: escurece até o texto branco ficar legível */
    return r;
  }
  function eIgual(p, d){ return String(p).toUpperCase() === PADRAO.principal && String(d).toUpperCase() === PADRAO.destaque; }
  /* todas as variáveis CSS da paleta (nome -> valor) */
  function vars(p, d){
    var v = {}, P = hsl(p), D = hsl(d);
    PRIM.forEach(function(h){ v["--c-" + h.toLowerCase()] = leva("#" + h, PADRAO.principal, p); });
    ACENTO.forEach(function(h){ v["--c-" + h.toLowerCase()] = leva("#" + h, PADRAO.destaque, d); });
    v["--blue"] = p.toUpperCase(); v["--blue-rgb"] = rgb(p).join(",");
    v["--blue-dk-rgb"] = rgb(leva("#1B5189", PADRAO.principal, p)).join(",");
    v["--blue-soft"] = mistura(p, "#FFFFFF", .92);
    v["--head"] = leva("#12446D", PADRAO.principal, p);
    v["--foot"] = leva("#0E2F4D", PADRAO.principal, p);
    v["--focus"] = leva("#2F6FA7", PADRAO.principal, p);
    v["--head-muted"] = v["--foot-ink"] = deHsl(P[0], Math.min(.4, P[1] * .6), .86);
    v["--sun"] = d.toUpperCase();
    v["--sun-soft"] = mistura(d, "#FFFFFF", .86);
    v["--sun-ink"] = deHsl(D[0], clamp(D[1] * .9, .3, .6), .33);
    v["--on-blue"] = "#FFFFFF";
    return v;
  }
  function texto(p, d){ var v = vars(p, d); return Object.keys(v).map(function(k){ return k + ":" + v[k]; }).join(";"); }
  var NOMES = null;
  function aplicar(p, d){   /* p e d vazios (ou iguais ao padrão) = volta às cores originais do CSS */
    var el = document.documentElement;
    if(NOMES){ NOMES.forEach(function(k){ el.style.removeProperty(k); }); NOMES = null; }
    var meta = document.querySelector('meta[name="theme-color"]');
    if(!ok(p) || !ok(d) || eIgual(p, d)){ if(meta) meta.setAttribute("content", "#12446D"); return; }
    var v = vars(p, d); NOMES = Object.keys(v);
    NOMES.forEach(function(k){ el.style.setProperty(k, v[k]); });
    if(meta) meta.setAttribute("content", v["--head"]);
  }
  return {PADRAO: PADRAO, PRESETS: PRESETS, domar: domar, ok: ok, contraste: contraste, vars: vars, texto: texto, aplicar: aplicar, eIgual: eIgual,
          /* a cor principal precisa aguentar texto branco (botões, cabeçalho) */
          legivel: function(p){ return ok(p) && contraste(p, "#FFFFFF") >= 4.5; }};
})();
