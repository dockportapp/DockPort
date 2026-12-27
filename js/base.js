/* DockPort · js/base.js: portos, cores, países e NCM.
   Reúne, NA MESMA ORDEM de antes: portos-config.js, cores.js, paises.js, ncm.js. */

/* ################################ listas em partes ################################ */
/* Toda lista longa mostra LOTE_LISTA registros por vez, com "Carregar mais": a tela não precisa desenhar milhares de linhas de uma vez.
   Busca, contadores, totais, ordenação e impressão continuam considerando TODOS os registros. */
var LOTE_LISTA = 30, LOTES = {};
function barraMais(vis, total, attr){
  return total > vis ? '<div class="pg-mais lista-mais"><span>Mostrando <b>' + vis + '</b> de <b>' + total + '</b></span><button type="button" class="btn" ' + attr + '>Carregar mais ' + Math.min(LOTE_LISTA, total - vis) + '</button></div>' : "";
}
/* chave = qual lista; ass = busca/filtro atual (mudou, volta ao começo); redesenha = função que desenha a lista de novo */
function recorte(chave, itens, ass, redesenha){
  var s = LOTES[chave]; if(!s || s.ass !== ass) s = LOTES[chave] = {n:LOTE_LISTA, ass:ass};
  s.r = redesenha;
  return {ver:itens.slice(0, s.n), mais:barraMais(Math.min(s.n, itens.length), itens.length, 'data-verlote="' + chave + '"')};
}
/* tabelas com campos já preenchidos (importação): as linhas ficam escondidas, sem perder o que foi digitado */
function linhaOculta(i){ return i >= LOTE_LISTA ? " hidden" : ""; }
function maisLinhas(total){ return barraMais(Math.min(LOTE_LISTA, total), total, 'data-verlinhas'); }
document.addEventListener("click", function(e){
  var b = e.target && e.target.closest ? e.target.closest("[data-verlote],[data-verlinhas]") : null; if(!b) return;
  e.preventDefault();
  if(b.hasAttribute("data-verlote")){ var s = LOTES[b.getAttribute("data-verlote")]; if(s){ s.n += LOTE_LISTA; s.r(); } return; }
  var barra = b.parentNode, caixa = barra.previousElementSibling, ocultas = caixa.querySelectorAll("tr[hidden],[data-ln][hidden]");
  Array.prototype.slice.call(ocultas, 0, LOTE_LISTA).forEach(function(x){ x.hidden = false; });
  var total = caixa.querySelectorAll("[data-ln]").length, resta = Math.max(0, ocultas.length - LOTE_LISTA);
  if(!resta) return barra.remove();
  barra.querySelector("b").textContent = total - resta;
  b.textContent = "Carregar mais " + Math.min(LOTE_LISTA, resta);
});

/* ################################ portos-config.js ################################ */
/* =====================================================================
   PORTOS DO SISTEMA — é aqui que se cadastra cada porto.
   Hoje só o Porto do Recife (id "a") está em uso. O bloco "b" é um MODELO desligado (ativo: false),
   guardado para o dia de criar um segundo porto (passo a passo no README).
   Cada porto tem a SUA planilha e o SEU Apps Script: os dados e os usuários
   de um porto nunca se misturam com os do outro.
   Para ligar um porto: preencha api (URL do Apps Script, terminada em /exec) e troque ativo para true.
   ativo = true/false. Porto desligado não aparece na lista do login e o seu link volta para o porto padrão.
   id   = código interno (a, b...): NÃO muda nunca, os dados do aparelho e da planilha dependem dele.
   slug = o nome que aparece no endereço do site (?porto=recife). Só letras minúsculas, números, - e _.
          Escolha um nome curto e fixo: se mudar o slug, os links já divulgados deixam de apontar para ele
          (os links antigos com ?porto=a continuam abrindo o porto certo e o endereço é corrigido sozinho).
   cores = (opcional) cores iniciais do porto, antes de o administrador escolher as suas em Configurações:
          cores: {principal: "#1F5A94", destaque: "#8DB4D3"}. Sem esta linha, vale o azul original do DockPort.
   ===================================================================== */
/* ===== Cadastros em caixa alta: o que se digita nos formulários é gravado em maiúsculas =====
   Ficam de fora: login, usuário, senha, e-mail, endereços (URL/IP), buscas, Configurações e o comunicado. */
(function(){
  var SEL = "input:not([type]), input[type=text], textarea";
  var FORA = "#gate *, .cf-pg *, [data-c], #atx, [autocapitalize=none], [type=email], [inputmode=email], [inputmode=url], [autocomplete*=password], [autocomplete=username]";
  function subir(e){
    var el = e.target;
    if(e.isComposing || !el || !el.matches || !el.matches(SEL) || el.matches(FORA)) return;   /* teclado do celular: converte ao fechar a palavra */
    var v = el.value, m = v.toLocaleUpperCase("pt-BR"); if(v === m) return;
    var a = el.selectionStart, b = el.selectionEnd;
    el.value = m;
    if(document.activeElement === el && a != null) el.setSelectionRange(a, b);
  }
  ["input", "change", "compositionend"].forEach(function(t){ document.addEventListener(t, subir, true); });   /* captura: roda antes das telas lerem o valor */
})();

var PORTOS_SISTEMA = {
  a: {
    id: "a", slug: "recife", sigla: "A", ativo: true, nome: "Porto do Recife S.A.",   /* nome de partida; o administrador altera em Configurações */
    logoPadrao: "assets/logo/Logo_Porto_apenas_simbolo.svg",
    logos: {   /* logotipos oficiais (fixos): com "logos", o logo enviado em Configurações é ignorado */
      simbolo: "assets/logo/Logo_Porto_apenas_simbolo.svg",   /* onde o nome do porto já está escrito ao lado, e no fundo */
      azul: "assets/logo/Logo_Porto_texto_azul.svg",          /* com nome, para fundo claro */
      branco: "assets/logo/Logo_Porto_texto_branco.svg"       /* com nome, para fundo escuro */
    },
    sheetId: "18vmDSZnUBPpipbPieAi2Yhd0MKxVnV4hh362W7nPuq8",
    api: "https://script.google.com/macros/s/AKfycby_VvHYJ5asfHmQl6Hy_ddD90TXkhn7aq74Q-1kHbYInf8ZtIvcYvlNNvpWHaOBzuEJxg/exec",
    endereco: "Praça Comunidade Luso-Brasileira, 70, Bairro do Recife, Recife/PE — CEP: 50030-280",
    telefones: "(81) 3183-1919",
    setor: "COOPE — Coordenadoria de Operações do Porto do Recife",
    emails: "operacoes@portodorecife.pe.gov.br",
    responsavel: {nome: "Pedro Guarines", cargo: "Coordenador de Operações", email: "pedro.guarines@portodorecife.pe.gov.br", telefone: ""},
    extras: ["MARINA"],                            /* locais que não são berço, para o campo Berço da embarcação */
    bercos: ["00-TA", "1", "2", "3", "4", "5", "6", "7", "8", "9"]   /* berços de fábrica (filhos de um cais); valem até o desenho do Mapa do porto trazer os dele. O cais de cada berço vem de Cadastros > Cais */
  },
  b: {
    id: "b", slug: "porto-b", sigla: "B", ativo: false, nome: "Porto B",   /* MODELO desligado */
    logoPadrao: "assets/logo/logo.png",   /* troque pelo logo do porto, ex.: assets/logo/logo-b.png */
    sheetId: "",   /* ← ID da planilha do Porto B (bd_dockport_porto_B.xlsx importada no Google Planilhas) */
    api: "https://script.google.com/macros/s/AKfycbxaFBiDwXPxspq8Vv0_0waAy-jDDlhR2TDZPmuqTWSVBvZ0nwg9E5aNkRl915UoJcdb/exec",
    endereco: "Av. do Cais, 200 — Porto B — CEP: 00000-000",
    telefones: "(00) 0000-0000",
    setor: "Coordenadoria de Operações do Porto B",
    emails: "operacoes.b@dockport.example",
    responsavel: {nome: "Responsável Demo B", cargo: "Coordenador de Operações", email: "responsavel.b@dockport.example", telefone: ""},
    extras: [],
    bercos: ["1", "2", "3", "4"]                  /* ← ajuste aos berços reais do Porto B (cada berço pertence a um cais, em Cadastros > Cais) */
  }
};
var PORTO_PADRAO = "a";
/* Logo do porto na versão pedida ("simbolo", "azul" ou "branco"). Porto sem "logos" usa sempre o mesmo logo. */
function logoPorto(v){ return (PORTO.logos && PORTO.logos[v]) || PORTO.logo || CFG_LOGO_PADRAO; }
/* Portos em uso (ativo diferente de false). Só eles aparecem no login e respondem pelo endereço. */
function PORTOS_ATIVOS(){ return Object.keys(PORTOS_SISTEMA).filter(function(k){ return PORTOS_SISTEMA[k].ativo !== false; }); }
function portoAtivo(k){ return !!(k && Object.prototype.hasOwnProperty.call(PORTOS_SISTEMA, k) && PORTOS_SISTEMA[k].ativo !== false); }
/* Endereço → porto: vale o slug de cada porto e, para os links antigos, o código interno (?porto=a). */
var PORTO_POR_ENDERECO = {};
Object.keys(PORTOS_SISTEMA).forEach(function(k){
  var p = PORTOS_SISTEMA[k];
  p.slug = String(p.slug || p.id).toLowerCase().replace(/[^a-z0-9_-]/g, "") || p.id;
});
PORTOS_ATIVOS().forEach(function(k){ PORTO_POR_ENDERECO[PORTOS_SISTEMA[k].slug] = k; });
PORTOS_ATIVOS().forEach(function(k){ if(!Object.prototype.hasOwnProperty.call(PORTO_POR_ENDERECO, k)) PORTO_POR_ENDERECO[k] = k; });
Object.keys(PORTOS_SISTEMA).forEach(function(k){   /* nome que o administrador deu ao porto em Configurações, guardado neste aparelho: a lista de portos do login mostra o nome certo mesmo antes de o servidor responder */
  try{ var n = localStorage.getItem("dp_nome_" + k); if(n) PORTOS_SISTEMA[k].nome = n; }catch(e){}
});
Object.keys(PORTOS_SISTEMA).forEach(function(k){ PORTOS_SISTEMA[k].logo = PORTOS_SISTEMA[k].logoPadrao; });   /* cada porto abre com o seu logo; o logotipo enviado em Configurações (js/config.js) passa na frente */

/* Qual porto está valendo: ?porto=recife na URL > último da sessão > último usado > padrão. */
var PORTO = (function(){
  var id = "", cru = "";
  try{ cru = ((/[?&]porto=([a-z0-9_-]+)/i.exec(location.search) || [])[1] || "").toLowerCase(); }catch(e){}
  if(Object.prototype.hasOwnProperty.call(PORTO_POR_ENDERECO, cru)) id = PORTO_POR_ENDERECO[cru];
  if(!portoAtivo(id)){ try{ id = sessionStorage.getItem("dp_porto") || ""; }catch(e){} }
  if(!portoAtivo(id)){ try{ id = localStorage.getItem("dp_porto_ult") || ""; }catch(e){} }
  if(!portoAtivo(id)) id = PORTO_PADRAO;
  try{ sessionStorage.setItem("dp_porto", id); localStorage.setItem("dp_porto_ult", id); }catch(e){}
  try{   /* o porto que está aberto fica sempre escrito no endereço pelo slug (?porto=recife): recarregar, voltar ou abrir o login nunca troca de porto, e links antigos (?porto=a) são corrigidos */
    var slug = PORTOS_SISTEMA[id].slug, q = location.search, achou = /[?&]porto=([a-z0-9_-]*)/i.exec(q);
    if(!achou || achou[1].toLowerCase() !== slug){
      var nq = achou ? q.replace(/([?&]porto=)[a-z0-9_-]*/i, "$1" + slug) : (q ? q + "&" : "?") + "porto=" + slug;
      history.replaceState(null, "", location.pathname + nq + location.hash);
    }
  }catch(e){}
  return PORTOS_SISTEMA[id];
})();

/* Troca os textos fixos do HTML pelo nome do porto (data-pt-t, data-pt-aria, data-pt-alt). Roda de novo quando a configuração muda. */
function PORTO_TEXTOS(){
  function tpl(s){ return String(s).replace(/\{nome\}/g, PORTO.nome); }
  [["data-pt-t", function(el, v){ el.textContent = v; }],
   ["data-pt-aria", function(el, v){ el.setAttribute("aria-label", v); }],
   ["data-pt-alt", function(el, v){ el.setAttribute("alt", v); }]].forEach(function(p){
    Array.prototype.forEach.call(document.querySelectorAll("[" + p[0] + "]"), function(el){ p[1](el, tpl(el.getAttribute(p[0]))); });
  });
  document.title = "DockPort · Operações Portuárias · " + PORTO.nome;
}
PORTO_TEXTOS();
;

/* ################################ cores.js ################################ */
/* Cores do sistema: TODA cor das telas sai de uma única escala, feita só com as cores do tema e suas variações
   (mais claras ou mais escuras). No tema DockPort são as cores do logotipo do Porto do Recife.
   - A escala tem um tom para cada claridade de 0 a 100: var(--t0) … var(--t100) (e var(--tNN-rgb) para transparências).
     Os valores do tema DockPort estão no começo de css/visual.css; os outros temas são calculados aqui.
   - Ícones em data: URI não aceitam var(): ficam nas variáveis --u… e são repintados aqui.
   - Exceções (ficam fixas em qualquer tema): vermelho (excluir, sair, erro), âmbar (atenção) e verde (concluído).
   Regra para código novo: não escreva cor nova. Use var(--tNN) no CSS e CORES.cor(NN) no JavaScript. */
var CORES = (function(){
  var LOGO = {escuro: "#163E68", principal: "#1B4A7C", destaque: "#6B9FD0", claro: "#9AC6E8"};   /* os quatro azuis do logotipo */
  var PADRAO = {principal: LOGO.principal, destaque: LOGO.destaque};
  /* Temas: a cor principal (escura, cabeçalho e botões) e a de destaque (clara). Qualquer cor escolhida é suavizada para estes limites (HSL). */
  var LIM = {p: {s: .42, l0: .14, l1: .38}, d: {s: .38, l0: .58, l1: .82}};
  var CINZA = {principal: "#4A4A4A", destaque: "#9E9E9E"};   /* este tema, além dos tons de cinza, usa barras claras (css/visual.css, .tema-win) */
  var PRESETS = [
    {nome: "Azul DockPort", p: PADRAO.principal, d: PADRAO.destaque},
    {nome: "Cinza Windows", p: CINZA.principal, d: CINZA.destaque},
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
  function lum(h){ var c = rgb(h).map(function(v){ v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
  function claridade(h){ var y = lum(h); return y > .008856 ? 116 * Math.pow(y, 1 / 3) - 16 : 903.3 * y; }   /* L* (0 a 100), a claridade que o olho percebe */
  function contraste(a, b){ var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
  /* a escala do tema: do preto ao branco passando pelas cores do tema, um tom para cada claridade */
  function escala(p, d){
    p = p.toUpperCase(); d = d.toUpperCase();
    var padrao = p === PADRAO.principal && d === PADRAO.destaque;
    var escuro = padrao ? LOGO.escuro : mistura(p, "#000000", .17), claro = padrao ? LOGO.claro : mistura(d, "#FFFFFF", .34);
    var pontos = ["#000000", escuro, p, d, claro, "#FFFFFF"].map(function(h){ return {h: h, l: claridade(h)}; }).sort(function(a, b){ return a.l - b.l; });
    var tons = [];
    for(var L = 0, i = 0; L <= 100; L++){
      while(i < pontos.length - 2 && L > pontos[i + 1].l) i++;
      var a = pontos[i], b = pontos[i + 1], x = 0, y = 1;
      for(var n = 0; n < 20; n++){ var m = (x + y) / 2; if(claridade(mistura(a.h, b.h, m)) < L) x = m; else y = m; }
      var tom = mistura(a.h, b.h, (x + y) / 2);
      tons.push(padrao && L >= 86 ? mistura(tom, "#FFFFFF", .55) : tom);   /* tema DockPort: os azuis bem claros ficam quase brancos */
    }
    return tons;
  }
  /* leva qualquer cor para a faixa sóbria do papel ("p" principal, "d" destaque). As cores do logotipo são aceitas como estão. */
  function domar(h, papel){
    h = String(h).toUpperCase();
    if(h === (papel === "p" ? PADRAO.principal : PADRAO.destaque)) return h;
    var q = hsl(h), L = LIM[papel], s = Math.min(q[1], L.s), l = clamp(q[2], L.l0, L.l1), r = deHsl(q[0], s, l);
    if(papel === "p") while(contraste(r, "#FFFFFF") < 4.5 && l > .1){ l -= .02; r = deHsl(q[0], s, l); }   /* tons amarelados: escurece até o texto branco ficar legível */
    return r;
  }
  function eIgual(p, d){ return String(p).toUpperCase() === PADRAO.principal && String(d).toUpperCase() === PADRAO.destaque; }
  /* variáveis CSS de um tema (nome -> valor) */
  function vars(p, d){
    var v = {}, tons = escala(p, d);
    tons.forEach(function(h, L){ v["--t" + L] = h; v["--t" + L + "-rgb"] = rgb(h).join(","); });
    v["--blue"] = p.toUpperCase(); v["--blue-rgb"] = rgb(p).join(",");
    v["--sun"] = d.toUpperCase();
    return v;
  }
  function texto(p, d){ var v = vars(p, d); return Object.keys(v).map(function(k){ return k + ":" + v[k]; }).join(";"); }
  var atual = null, NOMES = null, ICONES = null, padraoTons = null;
  function tons(){ return atual || padraoTons || (padraoTons = escala(PADRAO.principal, PADRAO.destaque)); }
  function cor(L){ return tons()[L]; }   /* tom do tema em uso, para o que é desenhado pelo JavaScript */
  /* variáveis --u… (ícones em data: URI) definidas na folha de estilo */
  function icones(){
    if(ICONES) return ICONES;
    var cs = window.getComputedStyle(document.documentElement), achou = [];
    for(var i = 1; ; i++){ var v = cs.getPropertyValue("--u" + i); if(!v) break; achou.push(v.trim()); }
    if(achou.length) ICONES = achou;
    return achou;
  }
  /* símbolo do porto no fundo da tela, redesenhado nas cores do tema (mesmas formas de Logo_Porto_apenas_simbolo.svg) */
  function marcaDoTema(p, d){
    var claro = mistura(d, "#FFFFFF", .34), escuro = mistura(p, "#000000", .17);
    function grad(id, a, b){ return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>'; }
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="130 -10 290 290" width="290" height="290"><defs>' + grad("c", claro, d) + grad("m", p, escuro) +
      '<clipPath id="q"><rect x="148" y="8" width="254" height="254" rx="22"/></clipPath></defs><rect x="140" width="270" height="270" rx="28" fill="#fff"/>' +
      '<g clip-path="url(#q)"><path d="M148 8H402V262H148Z" fill="url(#c)"/><path d="M148 165L262 82Q275 74 288 82L402 165V262H148Z" fill="#fff"/><path d="M148 182L262 118Q275 111 288 118L402 182V262H148Z" fill="url(#m)"/></g>' +
      '<rect x="148" y="8" width="254" height="254" rx="22" fill="none" stroke="#fff" stroke-width="8"/></svg>';
    return 'url("data:image/svg+xml,' + encodeURIComponent(s) + '")';
  }
  function aplicar(p, d){   /* p e d vazios (ou iguais ao padrão) = volta às cores do logotipo, definidas no CSS */
    var el = document.documentElement;
    if(NOMES){ NOMES.forEach(function(k){ el.style.removeProperty(k); }); NOMES = null; }
    atual = null;
    el.classList.toggle("tema-outro", ok(p) && ok(d) && !eIgual(p, d));   /* no tema DockPort, os fundos claros partem do azul claro do logotipo (--tinta no CSS) */
    el.classList.toggle("tema-win", String(p).toUpperCase() === CINZA.principal && String(d).toUpperCase() === CINZA.destaque);
    var meta = document.querySelector('meta[name="theme-color"]');
    if(!ok(p) || !ok(d) || eIgual(p, d)){ if(meta) meta.setAttribute("content", LOGO.escuro); return; }
    var ic = icones(), v = vars(p, d);
    atual = escala(p, d);
    ic.forEach(function(u, i){ v["--u" + (i + 1)] = u.replace(/%23([0-9a-f]{6})/gi, function(_, h){ return "%23" + atual[Math.round(claridade("#" + h))].slice(1); }); });
    v["--marca-tema"] = marcaDoTema(p, d);
    NOMES = Object.keys(v);
    NOMES.forEach(function(k){ el.style.setProperty(k, v[k]); });
    if(meta) meta.setAttribute("content", p.toUpperCase());
  }
  return {LOGO: LOGO, PADRAO: PADRAO, PRESETS: PRESETS, domar: domar, ok: ok, contraste: contraste, claridade: claridade, escala: escala, cor: cor, vars: vars, texto: texto, aplicar: aplicar, eIgual: eIgual,
          /* a cor principal precisa aguentar texto branco (botões, cabeçalho) */
          legivel: function(p){ return ok(p) && contraste(p, "#FFFFFF") >= 4.5; }};
})();
;

/* ################################ paises.js ################################ */
/* Países e bandeiras (origem: paises_bandeiras_svg.json). Cada linha: [código de 2 letras, código de 3 letras, país, nome da bandeira].
   O desenho da bandeira (SVG pequeno) vem do endereço abaixo + código de 2 letras (ex.: .../4x3/br.svg).
   Carrega ANTES do edit.js, tabela.js e app.js. */
var BANDEIRA_URL = "https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.3.2/flags/4x3/";
var PAISES = [
  ["af", "AFG", "Afeganistão", "afegã"],
  ["al", "ALB", "Albânia", "albanesa"],
  ["de", "DEU", "Alemanha", "alemã"],
  ["ad", "AND", "Andorra", "andorrana"],
  ["ao", "AGO", "Angola", "angolana"],
  ["ag", "ATG", "Antígua e Barbuda", "antiguana"],
  ["ar", "ARG", "Argentina", "argentina"],
  ["dz", "DZA", "Argélia", "argelina"],
  ["am", "ARM", "Armênia", "armênia"],
  ["sa", "SAU", "Arábia Saudita", "saudita"],
  ["au", "AUS", "Austrália", "australiana"],
  ["az", "AZE", "Azerbaijão", "azerbaijana"],
  ["bs", "BHS", "Bahamas", "bahamense"],
  ["bd", "BGD", "Bangladesh", "bengali"],
  ["bb", "BRB", "Barbados", "barbadiana"],
  ["bh", "BHR", "Barein", "bareinita"],
  ["bz", "BLZ", "Belize", "belizenha"],
  ["bj", "BEN", "Benin", "beninense"],
  ["by", "BLR", "Bielorrússia", "bielorrussa"],
  ["bo", "BOL", "Bolívia", "boliviana"],
  ["bw", "BWA", "Botsuana", "botsuanesa"],
  ["br", "BRA", "Brasil", "brasileira"],
  ["bn", "BRN", "Brunei", "bruneana"],
  ["bg", "BGR", "Bulgária", "búlgara"],
  ["bf", "BFA", "Burkina Faso", "burquinense"],
  ["bi", "BDI", "Burundi", "burundiana"],
  ["bt", "BTN", "Butão", "butanesa"],
  ["be", "BEL", "Bélgica", "belga"],
  ["ba", "BIH", "Bósnia e Herzegovina", "bósnia"],
  ["cv", "CPV", "Cabo Verde", "cabo-verdiana"],
  ["cm", "CMR", "Camarões", "camaronesa"],
  ["kh", "KHM", "Camboja", "cambojana"],
  ["ca", "CAN", "Canadá", "canadense"],
  ["qa", "QAT", "Catar", "catariana"],
  ["kz", "KAZ", "Cazaquistão", "cazaque"],
  ["td", "TCD", "Chade", "chadiana"],
  ["cl", "CHL", "Chile", "chilena"],
  ["cn", "CHN", "China", "chinesa"],
  ["cy", "CYP", "Chipre", "cipriota"],
  ["co", "COL", "Colômbia", "colombiana"],
  ["km", "COM", "Comores", "comorense"],
  ["cd", "COD", "Congo (República Democrática do)", "congolesa"],
  ["cg", "COG", "Congo (República do)", "congolesa"],
  ["kp", "PRK", "Coreia do Norte", "norte-coreana"],
  ["kr", "KOR", "Coreia do Sul", "sul-coreana"],
  ["ci", "CIV", "Costa do Marfim", "marfinense"],
  ["cr", "CRI", "Costa Rica", "costa-riquenha"],
  ["hr", "HRV", "Croácia", "croata"],
  ["cu", "CUB", "Cuba", "cubana"],
  ["dk", "DNK", "Dinamarca", "dinamarquesa"],
  ["dj", "DJI", "Djibuti", "djibutiana"],
  ["dm", "DMA", "Dominica", "dominicana"],
  ["eg", "EGY", "Egito", "egípcia"],
  ["sv", "SLV", "El Salvador", "salvadorenha"],
  ["ae", "ARE", "Emirados Árabes Unidos", "emiradense"],
  ["ec", "ECU", "Equador", "equatoriana"],
  ["er", "ERI", "Eritreia", "eritreia"],
  ["sk", "SVK", "Eslováquia", "eslovaca"],
  ["si", "SVN", "Eslovênia", "eslovena"],
  ["es", "ESP", "Espanha", "espanhola"],
  ["us", "USA", "Estados Unidos", "estadunidense"],
  ["ee", "EST", "Estônia", "estoniana"],
  ["sz", "SWZ", "Eswatini", "suazi"],
  ["et", "ETH", "Etiópia", "etíope"],
  ["fj", "FJI", "Fiji", "fijiana"],
  ["ph", "PHL", "Filipinas", "filipina"],
  ["fi", "FIN", "Finlândia", "finlandesa"],
  ["fr", "FRA", "França", "francesa"],
  ["ga", "GAB", "Gabão", "gabonesa"],
  ["gh", "GHA", "Gana", "ganesa"],
  ["ge", "GEO", "Geórgia", "georgiana"],
  ["gd", "GRD", "Granada", "granadina"],
  ["gr", "GRC", "Grécia", "grega"],
  ["gt", "GTM", "Guatemala", "guatemalteca"],
  ["gy", "GUY", "Guiana", "guianense"],
  ["gn", "GIN", "Guiné", "guineana"],
  ["gq", "GNQ", "Guiné Equatorial", "equato-guineana"],
  ["gw", "GNB", "Guiné-Bissau", "guineense"],
  ["gm", "GMB", "Gâmbia", "gambiana"],
  ["ht", "HTI", "Haiti", "haitiana"],
  ["hn", "HND", "Honduras", "hondurenha"],
  ["hk", "HKG", "Hong Kong", "hongkonguesa"],
  ["hu", "HUN", "Hungria", "húngara"],
  ["mh", "MHL", "Ilhas Marshall", "marshalliana"],
  ["sb", "SLB", "Ilhas Salomão", "salomonense"],
  ["id", "IDN", "Indonésia", "indonésia"],
  ["iq", "IRQ", "Iraque", "iraquiana"],
  ["ie", "IRL", "Irlanda", "irlandesa"],
  ["ir", "IRN", "Irã", "iraniana"],
  ["is", "ISL", "Islândia", "islandesa"],
  ["il", "ISR", "Israel", "israelense"],
  ["it", "ITA", "Itália", "italiana"],
  ["ye", "YEM", "Iêmen", "iemenita"],
  ["jm", "JAM", "Jamaica", "jamaicana"],
  ["jp", "JPN", "Japão", "japonesa"],
  ["jo", "JOR", "Jordânia", "jordaniana"],
  ["ki", "KIR", "Kiribati", "quiribatiana"],
  ["xk", "XKX", "Kosovo", "kosovar"],
  ["kw", "KWT", "Kuwait", "kuwaitiana"],
  ["la", "LAO", "Laos", "laosiana"],
  ["ls", "LSO", "Lesoto", "lesotiana"],
  ["lv", "LVA", "Letônia", "letã"],
  ["lr", "LBR", "Libéria", "liberiana"],
  ["li", "LIE", "Liechtenstein", "liechtensteinense"],
  ["lt", "LTU", "Lituânia", "lituana"],
  ["lu", "LUX", "Luxemburgo", "luxemburguesa"],
  ["lb", "LBN", "Líbano", "libanesa"],
  ["ly", "LBY", "Líbia", "líbia"],
  ["mk", "MKD", "Macedônia do Norte", "macedônia"],
  ["mg", "MDG", "Madagascar", "malgaxe"],
  ["mv", "MDV", "Maldivas", "maldiva"],
  ["ml", "MLI", "Mali", "malinesa"],
  ["mt", "MLT", "Malta", "maltesa"],
  ["my", "MYS", "Malásia", "malaia"],
  ["mw", "MWI", "Maláui", "malauiana"],
  ["ma", "MAR", "Marrocos", "marroquina"],
  ["mr", "MRT", "Mauritânia", "mauritana"],
  ["mu", "MUS", "Maurício", "mauriciana"],
  ["mm", "MMR", "Mianmar", "mianmarense"],
  ["fm", "FSM", "Micronésia", "micronésia"],
  ["md", "MDA", "Moldávia", "moldava"],
  ["mn", "MNG", "Mongólia", "mongol"],
  ["me", "MNE", "Montenegro", "montenegrina"],
  ["mz", "MOZ", "Moçambique", "moçambicana"],
  ["mx", "MEX", "México", "mexicana"],
  ["mc", "MCO", "Mônaco", "monegasca"],
  ["na", "NAM", "Namíbia", "namibiana"],
  ["nr", "NRU", "Nauru", "nauruana"],
  ["np", "NPL", "Nepal", "nepalesa"],
  ["ni", "NIC", "Nicarágua", "nicaraguense"],
  ["ng", "NGA", "Nigéria", "nigeriana"],
  ["no", "NOR", "Noruega", "norueguesa"],
  ["nz", "NZL", "Nova Zelândia", "neozelandesa"],
  ["ne", "NER", "Níger", "nigerina"],
  ["om", "OMN", "Omã", "omanense"],
  ["pw", "PLW", "Palau", "palauana"],
  ["ps", "PSE", "Palestina", "palestina"],
  ["pa", "PAN", "Panamá", "panamenha"],
  ["pg", "PNG", "Papua-Nova Guiné", "papua"],
  ["pk", "PAK", "Paquistão", "paquistanesa"],
  ["py", "PRY", "Paraguai", "paraguaia"],
  ["nl", "NLD", "Países Baixos (Holanda)", "holandesa"],
  ["pe", "PER", "Peru", "peruana"],
  ["pl", "POL", "Polônia", "polonesa"],
  ["pt", "PRT", "Portugal", "portuguesa"],
  ["kg", "KGZ", "Quirguistão", "quirguiz"],
  ["ke", "KEN", "Quênia", "queniana"],
  ["gb", "GBR", "Reino Unido", "britânica"],
  ["cf", "CAF", "República Centro-Africana", "centro-africana"],
  ["do", "DOM", "República Dominicana", "dominicana"],
  ["cz", "CZE", "República Tcheca (Tchéquia)", "tcheca"],
  ["ro", "ROU", "Romênia", "romena"],
  ["rw", "RWA", "Ruanda", "ruandesa"],
  ["ru", "RUS", "Rússia", "russa"],
  ["ws", "WSM", "Samoa", "samoana"],
  ["sm", "SMR", "San Marino", "sanmarinense"],
  ["lc", "LCA", "Santa Lúcia", "santa-lucense"],
  ["sc", "SYC", "Seicheles", "seichelense"],
  ["sn", "SEN", "Senegal", "senegalesa"],
  ["sl", "SLE", "Serra Leoa", "serra-leonesa"],
  ["sg", "SGP", "Singapura", "singapuriana"],
  ["so", "SOM", "Somália", "somali"],
  ["lk", "LKA", "Sri Lanka", "cingalesa"],
  ["sd", "SDN", "Sudão", "sudanesa"],
  ["ss", "SSD", "Sudão do Sul", "sul-sudanesa"],
  ["sr", "SUR", "Suriname", "surinamesa"],
  ["se", "SWE", "Suécia", "sueca"],
  ["ch", "CHE", "Suíça", "suíça"],
  ["kn", "KNA", "São Cristóvão e Nevis", "são-cristovense"],
  ["st", "STP", "São Tomé e Príncipe", "santomense"],
  ["vc", "VCT", "São Vicente e Granadinas", "sãovicentina"],
  ["rs", "SRB", "Sérvia", "sérvia"],
  ["sy", "SYR", "Síria", "síria"],
  ["th", "THA", "Tailândia", "tailandesa"],
  ["tw", "TWN", "Taiwan", "taiwanesa"],
  ["tj", "TJK", "Tajiquistão", "tadjique"],
  ["tz", "TZA", "Tanzânia", "tanzaniana"],
  ["tl", "TLS", "Timor-Leste", "timorense"],
  ["tg", "TGO", "Togo", "togolesa"],
  ["to", "TON", "Tonga", "tonganesa"],
  ["tt", "TTO", "Trinidad e Tobago", "trinitária"],
  ["tn", "TUN", "Tunísia", "tunisiana"],
  ["tm", "TKM", "Turcomenistão", "turcomena"],
  ["tr", "TUR", "Turquia", "turca"],
  ["tv", "TUV", "Tuvalu", "tuvaluana"],
  ["ua", "UKR", "Ucrânia", "ucraniana"],
  ["ug", "UGA", "Uganda", "ugandense"],
  ["uy", "URY", "Uruguai", "uruguaia"],
  ["uz", "UZB", "Uzbequistão", "uzbeque"],
  ["vu", "VUT", "Vanuatu", "vanuatuense"],
  ["va", "VAT", "Vaticano", "vaticana"],
  ["ve", "VEN", "Venezuela", "venezuelana"],
  ["vn", "VNM", "Vietnã", "vietnamita"],
  ["zw", "ZWE", "Zimbábue", "zimbabuana"],
  ["zm", "ZMB", "Zâmbia", "zambiana"],
  ["za", "ZAF", "África do Sul", "sul-africana"],
  ["at", "AUT", "Áustria", "austríaca"],
  ["in", "IND", "Índia", "indiana"],
  ["mo", "MAC", "Macau", "macaense"],
  ["pr", "PRI", "Porto Rico", "porto-riquenha"],
  ["gl", "GRL", "Groenlândia", "groenlandesa"],
  ["fo", "FRO", "Ilhas Faroé", "feroesa"],
  ["gi", "GIB", "Gibraltar", "gibraltarina"],
  ["je", "JEY", "Jersey", "jersiana"],
  ["gg", "GGY", "Guernsey", "guernesiana"],
  ["im", "IMN", "Ilha de Man", "manesa"],
  ["ky", "CYM", "Ilhas Cayman", "caymanesa"],
  ["bm", "BMU", "Bermudas", "bermudense"],
  ["aw", "ABW", "Aruba", "arubana"],
  ["cw", "CUW", "Curaçao", "curaçauense"],
  ["sx", "SXM", "São Martinho (parte neerlandesa)", "são-martinhense"],
  ["nc", "NCL", "Nova Caledônia", "caledoniana"],
  ["pf", "PYF", "Polinésia Francesa", "polinésia"],
  ["gu", "GUM", "Guam", "guamense"],
  ["as", "ASM", "Samoa Americana", "samoana-americana"],
  ["vi", "VIR", "Ilhas Virgens Americanas", "virginense-americana"],
  ["vg", "VGB", "Ilhas Virgens Britânicas", "virginense-britânica"],
  ["ai", "AIA", "Anguila", "anguillana"],
  ["fk", "FLK", "Ilhas Malvinas", "malvinense"],
].map(function(r){ return {a2:r[0], a3:r[1], pais:r[2], nome:r[3], svg:BANDEIRA_URL + r[0] + ".svg"}; });

var PAISES_BASE = PAISES.slice();   /* lista padrão; os países cadastrados à parte (Cadastros > Países) entram por cima, em paisesAplicar() */
var PAISES_IDX = {_k: function(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }};
function _paisesIndexar(){
  Object.keys(PAISES_IDX).forEach(function(k){ if(k !== "_k") delete PAISES_IDX[k]; });
  PAISES.forEach(function(p){ [p.pais, p.nome, p.a2, p.a3].forEach(function(t){ var c = PAISES_IDX._k(t); if(c && !PAISES_IDX[c]) PAISES_IDX[c] = p; }); });
}
/* lista = países cadastrados à parte, vindos do servidor: [{nome, a2, a3, nac}] */
function paisesAplicar(lista){
  PAISES.length = 0; PAISES_BASE.forEach(function(p){ PAISES.push(p); });
  (lista || []).forEach(function(c){
    var a2 = String(c.a2 || "").toLowerCase(); if(!/^[a-z]{2}$/.test(a2) || !c.nome) return;
    PAISES.push({a2:a2, a3:String(c.a3 || "").toUpperCase(), pais:c.nome, nome:c.nac || c.nome, svg:BANDEIRA_URL + a2 + ".svg", extra:true});
  });
  _paisesIndexar();
}
_paisesIndexar();

/* Acha o país a partir do que foi digitado (nome do país, nome da bandeira ou código). Devolve null se não achar. */
function acharPais(txt){ var c = PAISES_IDX._k(txt); return c ? (PAISES_IDX[c] || null) : null; }
/* Bandeirinha pronta para colocar no HTML ("" se o texto não for um país da lista). */
function bandeiraHtml(txt){
  var p = acharPais(txt); if(!p) return "";
  return '<img class="flag" src="' + p.svg + '" alt="Bandeira: ' + p.pais + '" title="' + p.pais + '" width="20" height="15" loading="lazy" decoding="async" onerror="this.remove()">';
}

/* Tipo de navegação, deduzido do país da bandeira:
   Argentina, Uruguai, Paraguai e Bolívia -> Mercosul (MS) · Brasil -> Cabotagem (CAB) · demais países -> Longo curso (LC).
   Para mudar quais países são Mercosul, edite a lista abaixo (códigos de 2 letras). */
var MERCOSUL = ["ar", "uy", "py", "bo"];
function navegacaoDe(txt){
  var p = acharPais(txt); if(!p) return null;
  if(p.a2 === "br") return {sigla:"CAB", nome:"Cabotagem"};
  if(MERCOSUL.indexOf(p.a2) >= 0) return {sigla:"MS", nome:"Mercosul"};
  return {sigla:"LC", nome:"Longo curso"};
}

/* Tipo de navegação da embarcação (usado nos cartões e na tabela).
   1) Se a bandeira estiver preenchida, vale a regra acima (navegacaoDe).
   2) Se a bandeira estiver vazia (casos de dados antigos ou ainda não preenchidos), deduz pela rota,
      olhando Procedência/Destino, Porto anterior e Próximo porto:
        qualquer porto estrangeiro fora do Mercosul -> Longo curso · senão, porto do Mercosul -> Mercosul · senão, só portos brasileiros -> Cabotagem.
      Porto que não está nas listas abaixo é ignorado; se nenhum for reconhecido, não mostra nada.
      Para ensinar um porto novo ao sistema, acrescente o nome (sem acento, maiúsculo) na lista certa. */
var PORTOS_BR = ("ACU,ANGRA DOS REIS,ANTONINA,ARACAJU,ARATU,AREIA BRANCA,BARCARENA,BARRA DOS COQUEIROS,BELEM,BRASIL,BUZIOS,CABEDELO,COTEGIPE,F NORONHA,FERNANDO DE NORONHA,FORTALEZA,ILHEUS,IMBITUBA,ITAGUAI,ITAJAI,ITAQUI,LUIS CORREIA,MACAE,MACAPA,MACEIO,MANAUS,MUCURIPE,NATAL,NORONHA,NAVEGANTES,NITEROI,PARANAGUA,PECEM,PIACAGUERA,PINA,PORTO ALEGRE,PORTOCEL,PRAIA MOLE,RIO DE JANEIRO,RIO GRANDE,SALVADOR,SANTAREM,SANTOS,SAO F DO SUL,SAO FRANCISCO DO SUL,SAO LUIS,SAO SEBASTIAO,SEPETIBA,SERGIPE,SUAPE,TERMISA,TUBARAO,VILA DO CONDE,VITORIA").split(",");
var PORTOS_MS = ("ARGENTINA,ASUNCION,BAHIA BLANCA,BOLIVIA,BUENOS AIRES,LA PLATA,MAR DEL PLATA,MONTEVIDEO,MONTEVIDEU,NECOCHEA,NUEVA PALMIRA,PARAGUAI,PUERTO MADRYN,PUNTA DEL ESTE,ROSARIO,SAN LORENZO,SAN NICOLAS,URUGUAI,USHUAIA,ZARATE").split(",");
var PORTOS_EXT = ("ABIDJAN,ANTUERPIA,ARGEL,BALBOA,BALTIMORE,BANJUL,BATUMI,CARTAGENA,CHANGSHU,CHINA,DAKAR,DERINCE,DOUALA,FORT DE FRANCE,GIBRALTAR,GUANTA,HUELVA,LA ROMANA,LAS PALMAS,LOME,LONGVIEW,LUANDA,MARIN,MATADI,MINDELO,MURMANSK,NANTONG,NOUAKCHOTT,PHUOC AN PORT,POINT LISAS,PORTLAND,PRAIA,PUERTO CABELLO,PUNTA ARENAS,QINGDAO,RIO HAINA,ROUEN,SAN DIEGO,SANTANDER,ST PETERSBURG,TEMA,TIANJIN,TORONTO,UST LUGA,VANCOUVER,VARNA,WALVIS BAY,XINGANG,ZHENJIANG").split(",");
function _portoKey(t){
  return String(t == null ? "" : t).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
/* ---- Lista de portos (data/portos.json: portos com UN/LOCODE) + portos cadastrados na planilha (aba PORTOS) ----
   Lista fechada: o campo só aceita porto da lista ou cadastrado. A lista oficial é baixada sob demanda; os cadastrados vêm do servidor.
   Serve para: (1) sugerir portos nos campos Porto anterior / Próximo porto / Origem-destino;
               (2) deduzir o tipo de navegação pelo país do porto quando ele não está nas listas abaixo. */
var PORTOS_DB = {lista:null, idx:{}, estado:"", espera:[], cad:[], uso:[], extra:[]};   /* cad = uso (portos das embarcações na tela) + extra (achados na busca do servidor); a aba PORTOS pode ter milhares e nunca vem inteira */
var PORTOS_URL = "data/portos.json?v=20261207a";
function _paisPt(a2){ var p = acharPais(a2); return p ? p.pais : ""; }
function _portosReindexar(){
  var idx = {};
  function add(k, o){ if(k){ (idx[k] = idx[k] || []).push(o); } }
  (PORTOS_DB.lista || []).forEach(function(o){ o.ks.forEach(function(k){ add(k, o); }); });
  PORTOS_DB.cad.forEach(function(c){
    var ms = (PORTOS_DB.lista || []).filter(function(o){ return (c.loc && o.loc === c.loc) || o.ks.indexOf(c.key) >= 0; });
    var unico = ms.length && ms.every(function(o){ return o.pais === ms[0].pais; });   /* mesmo nome em países diferentes (Portland): não adivinha */
    if(unico){
      if(!c.pais) c.pais = ms[0].pais; if(!c.loc) c.loc = ms[0].loc;
      ms.forEach(function(o){ o.ks.forEach(function(k){ if(c.ks.indexOf(k) < 0) c.ks.push(k); }); });   /* o cadastrado também responde pelos outros nomes do porto (ANTUÉRPIA = ANTWERPEN) */
    }
    c.ks.forEach(function(k){ add(k, c); });
  });
  PORTOS_DB.idx = idx;
}
function _portoObj(c){ var nome = String(c.nome || "").toUpperCase(); return {nome:nome, key:_portoKey(nome), ks:[_portoKey(nome)], pais:c.pais || "", loc:c.locode || "", cad:true}; }
function _portosMontarCad(){
  var vistos = {}; PORTOS_DB.cad = [];
  PORTOS_DB.uso.concat(PORTOS_DB.extra).forEach(function(c){ if(vistos[c.key]) return; vistos[c.key] = 1; PORTOS_DB.cad.push(c); });
  _portosReindexar();
}
function catalogoPortosAplicar(lista){   /* portos que as embarcações da leitura usam (o servidor não manda a aba inteira) */
  if(!lista) return;
  PORTOS_DB.uso = lista.map(_portoObj); _portosMontarCad();
}
function catalogoPortosAcrescentar(lista){   /* portos achados na busca do servidor ou recém-cadastrados: ficam disponíveis para sugestão e conferência */
  if(!lista || !lista.length) return;
  var ja = {}; PORTOS_DB.extra.forEach(function(c){ ja[c.key] = 1; });
  lista.map(_portoObj).forEach(function(c){ if(!ja[c.key]){ ja[c.key] = 1; PORTOS_DB.extra.push(c); } });
  if(PORTOS_DB.extra.length > 400) PORTOS_DB.extra = PORTOS_DB.extra.slice(-400);   /* limite: a memória da página não cresce sem fim */
  _portosMontarCad();
}
var _pbBusca = {t:0, n:0};
/* Pergunta ao servidor os portos que combinam com o texto (no máximo 30) e chama cb() quando chegarem. Espera 250 ms depois da última tecla. */
function portosBuscarServidor(txt, cb){
  var parte = String(txt == null ? "" : txt).split("/").pop().trim();
  clearTimeout(_pbBusca.t);
  if(_portoKey(parte).length < 2 || typeof post !== "function") return;
  var n = ++_pbBusca.n;
  _pbBusca.t = setTimeout(function(){
    post({acao:"porto_buscar", q:parte}).then(function(j){ catalogoPortosAcrescentar(j.portos); if(n === _pbBusca.n && cb) cb(); }, function(){});
  }, 250);
}
function carregarPortos(cb){
  if(cb){ if(PORTOS_DB.lista){ try{ cb(PORTOS_DB.lista); }catch(e){} return; } PORTOS_DB.espera.push(cb); }
  if(PORTOS_DB.estado) return;
  PORTOS_DB.estado = "carregando";
  fetch(PORTOS_URL).then(function(r){ if(!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function(j){
    PORTOS_DB.lista = (j.p || []).map(function(x){
      var nome = String(x[1] || "").toUpperCase(), ks = [_portoKey(nome)].concat((x[2] || []).map(_portoKey)).filter(Boolean);
      return {nome:nome, key:ks[0], ks:ks, pais:_paisPt(String(x[0]).slice(0, 2)), loc:x[0], cad:false};
    });
    _portosReindexar(); PORTOS_DB.estado = "pronto";
    var e = PORTOS_DB.espera; PORTOS_DB.espera = []; e.forEach(function(f){ try{ f(PORTOS_DB.lista); }catch(x){} });
  }).catch(function(){ PORTOS_DB.estado = ""; var e = PORTOS_DB.espera; PORTOS_DB.espera = []; e.forEach(function(f){ try{ f(null); }catch(x){} }); });   /* sem o arquivo (ou abrindo direto do disco) o sistema segue só com os portos cadastrados e as listas internas */
}
/* Porto da lista oficial que já está cadastrado (mesmo código, ou o nome cadastrado é um nome dele) */
function _jaCadastrado(o){ return PORTOS_DB.cad.some(function(c){ return (c.loc && c.loc === o.loc) || o.ks.indexOf(c.key) >= 0; }); }
/* Portos que combinam com o texto digitado (sem acento, sem diferenciar maiúsculas): primeiro os cadastrados, depois a lista oficial; em cada grupo, os que começam com ele. */
function buscarPortos(txt, max){
  var k = _portoKey(txt); if(k.length < 2) return [];
  var lim = max || 40, ini = [], meio = [], iniL = [], meioL = [];
  function olha(o, a, b){ var at = -1; for(var i = 0; i < o.ks.length; i++){ var p = o.ks[i].indexOf(k); if(p === 0){ at = 0; break; } if(p > 0 && at < 0) at = p; } if(at === 0) a.push(o); else if(at > 0) b.push(o); }
  PORTOS_DB.cad.forEach(function(o){ olha(o, ini, meio); });
  (PORTOS_DB.lista || []).forEach(function(o){ if(!_jaCadastrado(o)) olha(o, iniL, meioL); });
  return ini.concat(meio, iniL, meioL).slice(0, lim);
}
/* O porto exato (nome ou nome alternativo) na lista: o cadastrado primeiro; devolve null se não achar */
function acharPorto(txt){
  var k = _portoKey(txt); if(!k) return null;
  var c = PORTOS_DB.cad.filter(function(o){ return o.key === k; })[0] || PORTOS_DB.cad.filter(function(o){ return o.ks.indexOf(k) >= 0; })[0]; if(c) return c;
  var l = (PORTOS_DB.lista || []).filter(function(o){ return o.ks.indexOf(k) >= 0; });
  if(!l.length) return null;
  var cad = PORTOS_DB.cad.filter(function(o){ return l.some(function(x){ return (o.loc && o.loc === x.loc) || x.ks.indexOf(o.key) >= 0; }); })[0];
  return cad || l[0];
}
/* País (em pt-BR) de um porto, ou "" se não existir ou se o nome existir em países diferentes. */
function paisDoPorto(k){
  var a = PORTOS_DB.idx && PORTOS_DB.idx[k]; if(!a || !a.length) return "";
  var p = a[0].pais; for(var i = 1; i < a.length; i++) if(a[i].pais !== p) return "";
  return p;
}
function navegacaoPorRota(portos){
  var br = 0, ms = 0, ext = 0;
  (portos || []).forEach(function(txt){
    String(txt == null ? "" : txt).split("/").forEach(function(parte){
      var k = _portoKey(parte); if(!k) return;
      if(PORTOS_EXT.indexOf(k) >= 0) ext++;
      else if(PORTOS_MS.indexOf(k) >= 0) ms++;
      else if(PORTOS_BR.indexOf(k) >= 0) br++;
      else {   /* fora das listas acima: usa o país do porto na base mundial (se já carregada e sem ambiguidade) */
        var nv = navegacaoDe(paisDoPorto(k));
        if(nv) { if(nv.sigla === "LC") ext++; else if(nv.sigla === "MS") ms++; else br++; }
      }
    });
  });
  if(ext) return {sigla:"LC", nome:"Longo curso"};
  if(ms)  return {sigla:"MS", nome:"Mercosul"};
  if(br)  return {sigla:"CAB", nome:"Cabotagem"};
  return null;
}
/* Navegação de um item (embarcação) da lista: bandeira primeiro, rota como alternativa. */
function navegacaoItem(s){
  if(!s) return null;
  return navegacaoDe(s.nacionalidade) || navegacaoPorRota([s.origem, s.anterior, s.proximo]);
}
;

/* ################################ ncm.js ################################ */
/* NCM (Receita Federal): busca por nome ou por código.
   data/ncm.json (gerado por tools/gerar_ncm.py) só é baixado quando alguém usa o campo de NCM: 1,5 MB na origem, uns 230 KB no ar.
   Cada item guarda o caminho dele (ex.: "Carbonato dissódico › Anidro") e o título da posição de 4 dígitos fica uma vez só. */
var NCM = (function(){
  var J = null, IDX = null, POR = {}, PEND = null, ARQ = "data/ncm.json?v=20261212a";
  function sem(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function dig(c){ return String(c == null ? "" : c).replace(/\D/g, ""); }
  function fmt(c){ c = dig(c); return c.length === 8 ? c.slice(0, 4) + "." + c.slice(4, 6) + "." + c.slice(6) : c; }
  function montar(j){
    J = j; POR = {};
    IDX = j.ncm.map(function(x){ var pos = j.pos[x[0].slice(0, 4)] || ""; var o = {c:x[0], t:x[1], p:pos, kt:sem(x[1]), kp:sem(pos)}; POR[x[0]] = o; return o; });
  }
  function carregar(){
    if(IDX) return Promise.resolve();
    if(PEND) return PEND;
    PEND = fetch(ARQ).then(function(r){ if(!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(montar).catch(function(e){ PEND = null; throw e; });
    return PEND;
  }
  function item(c){ return POR[dig(c)] || null; }
  function rotulo(it){ var s = it.t.split(" › ").slice(-2).join(" › "); return s.length > 140 ? s.slice(0, 137) + "…" : s; }
  function posicao(it){ var s = it.p || ""; return s.length > 110 ? s.slice(0, 107) + "…" : s; }
  /* prefixos: ["283620", "7208"] (só dígitos) -> os itens desses grupos vêm primeiro (ou, sem texto, são a própria lista).
     mapa: {PRODUTO: [prefixos]} -> o que é de produto do porto sobe na lista, e escrever o nome do produto (ex.: barrilha) já mostra os NCM dele. */
  function buscar(txt, o){
    o = o || {}; var max = o.max || 30, pref = (o.prefixos || []).map(dig).filter(Boolean), mapa = o.mapa || null, q = String(txt || "").trim(), r = [];
    function dosProd(it){ return pref.some(function(p){ return it.c.indexOf(p) === 0; }); }
    if(!q){ r = pref.length ? IDX.filter(dosProd) : []; }
    else if(/^[\d.\-\s]+$/.test(q) && dig(q).length >= 2){ var d = dig(q); r = IDX.filter(function(it){ return it.c.indexOf(d) === 0; }); }
    else {
      var tk = sem(q).split(/\s+/).filter(Boolean), nomes = [], vis = {};
      if(mapa && sem(q).length >= 3) Object.keys(mapa).forEach(function(n){ if(sem(n).indexOf(sem(q)) === 0) nomes = nomes.concat(mapa[n] || []); });
      nomes = nomes.map(dig).filter(Boolean);
      if(nomes.length) IDX.forEach(function(it){ if(nomes.some(function(p){ return it.c.indexOf(p) === 0; })){ r.push(it); vis[it.c] = 1; } });
      var achados = IDX.map(function(it){
        var sc = 0;
        for(var i = 0; i < tk.length; i++){ var k = tk[i]; if(it.kt.indexOf(k) >= 0) sc += 2; else if(it.kp.indexOf(k) >= 0) sc += 1; else return null; if(it.kp.indexOf(k) === 0 || it.kt.indexOf(k) === 0) sc += 2; }
        return {it:it, sc:sc + (dosProd(it) ? 3 : 0) + (mapa && produtoDe(it.c, mapa) ? 4 : 0)};
      }).filter(Boolean).sort(function(a, b){ return b.sc - a.sc || (a.it.c < b.it.c ? -1 : 1); }).map(function(x){ return x.it; });
      achados.forEach(function(it){ if(!vis[it.c]) r.push(it); });
    }
    return {itens:r.slice(0, max), total:r.length};
  }
  /* produto do catálogo a que um NCM pertence: vale o prefixo mais comprido. mapa = {"AÇÚCAR": ["1701"], ...} */
  function produtoDe(c, mapa){
    c = dig(c); var melhor = "", tam = 0;
    Object.keys(mapa || {}).forEach(function(nome){ (mapa[nome] || []).forEach(function(p){ p = dig(p); if(p && c.indexOf(p) === 0 && p.length > tam){ melhor = nome; tam = p.length; } }); });
    return melhor;
  }
  /* nome curto para cadastrar um produto novo a partir de um NCM: o último nível que diga alguma coisa, só com letras permitidas */
  function sugestaoNome(it){
    if(!it) return "";
    var partes = (it.p ? [it.p] : []).concat(it.t.split(" › ")).reverse(), generico = /^(outros?|outras?|demais|anidro|anidra|em gr[aã]o|inteiro ou partido|de outros?)$/i, nome = "";
    for(var i = 0; i < partes.length; i++){ if(!generico.test(sem(partes[i]).trim()) && sem(partes[i]).trim()){ nome = partes[i]; break; } }
    nome = String(nome).replace(/\([^)]*\)/g, " ").split(/[;,:]/)[0].toUpperCase().replace(/[^A-ZÀ-ÖØ-Þ0-9 .\-]/g, " ").replace(/\s+/g, " ").trim();
    nome = nome.replace(/\s(E|OU)\s.*$/, "").replace(/^(OUTROS?|OUTRAS?|DEMAIS)\s+/, "").trim();
    if(nome.length > 40){ nome = nome.slice(0, 40); nome = nome.slice(0, Math.max(nome.lastIndexOf(" "), 10)).trim(); }
    return nome;
  }
  return {carregar:carregar, pronto:function(){ return !!IDX; }, carregarDe:montar, buscar:buscar, item:item, fmt:fmt, dig:dig, rotulo:rotulo, posicao:posicao, produtoDe:produtoDe, sugestaoNome:sugestaoNome, meta:function(){ return J && J.meta; }};
})();
;

/* #### placa.js #### Máscara das placas enquanto se digita: maiúsculas, sem traço; antiga AAA9999 ou Mercosul AAA9A99. O servidor repete a regra (placaValor_). */
var PLACA = {
  limpa: function(t){
    var p = "", c = String(t == null ? "" : t).toUpperCase();
    for(var i = 0; i < c.length && p.length < 7; i++){
      var re = p.length < 3 ? /[A-Z]/ : p.length === 4 ? /[A-Z0-9]/ : /[0-9]/;
      if(re.test(c[i])) p += c[i];
    }
    return p;
  },
  ok: function(t){ return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(t); }
};
if(typeof document !== "undefined"){
  var SEL_PLACA = 'input[data-k="placa"],input[data-k="carreta"],input[data-k="bitrem"],input[data-placa]';
  var ehPlaca = function(el){ return el && el.matches && el.matches(SEL_PLACA) && el.type !== "checkbox"; };
  document.addEventListener("input", function(e){   /* captura: ajusta ANTES de a busca de veículos ler o campo */
    var el = e.target; if(!ehPlaca(el)) return;
    var v = PLACA.limpa(el.value); if(v !== el.value) el.value = v;
  }, true);
  document.addEventListener("change", function(e){
    var el = e.target; if(ehPlaca(el) && el.value && !PLACA.ok(el.value) && window.toast) toast("Placa incompleta ou inválida: use ABC1234 ou ABC1D23.", true);
  }, true);
}
