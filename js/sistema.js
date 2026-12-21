/* =====================================================================================
   MENU DO SISTEMA (js/sistema.js)
   Depois do login (cadeado) abre esta tela: Cadastros, Pré-Gate, Portão Principal, Balança, Contêineres, Line-up, Armazéns, Aduaneiro, Relatórios, EDI e Sobre.
   · Tudo do modo edição vive aqui dentro. Line-up (antes Acostagem) mostra a própria página do Line-up (movida para dentro desta tela);
     "+ Nova embarcação" e "Comunicado" são botões no topo do próprio Line-up (Acostagem); Minha senha, Usuários e Sair ficam no pé do menu lateral.
   · Cadastros: uma tela só serve para todos; os campos de cada cadastro vêm do servidor (apps-script/Code.gs, lista CAD_).
   Depende de edit.js (EDIT, post, dlg, toast, say, sair, openSenha, openUsuarios, abrirNovo, openAviso, opcoesNovo, podeAviso) e de app.js (esc).
   ===================================================================================== */
var SIS = (function(){
  var $ = function(id){ return document.getElementById(id); };
  function ic(d){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>'; }
  var CV = '<svg class="cv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  /* telas ainda não construídas: [id, nome, descrição, regra de visibilidade, 1 = em construção] */
  function ec(nomes){ return nomes.map(function(n){ return ["ec-" + n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-"), n, "Em construção", null, 1]; }); }
  var ABA_AGENDA = "ec-solicitacoes-e-agendamentos";   /* aba do Pré-Gate (id gerado por ec) */
  var ABAS = ["todas","rascunhos","previstos","fundeados","atracados","desatracados"];   /* as etapas do Line-up (mesmos ids de TABS em app.js) */
  /* Armazenagem: os itens dos armazéns e, como submenu, os de Contêineres */
  var ARM_ = ec(["Armazém Geral","Desova/Descarga","Carregamento","Locação / Remoção","Etiquetas","Posição de Estoque"]),
      CNT_ = ec(["Repesagem de Container","Solicitação Inspeção M.A.","Posicionamento Inspeção M.A.","Relatório de Containers Vistoriados","Remoção de Container"]), GRP_ARM = {};
  ARM_.forEach(function(x){ GRP_ARM[x[0]] = "Armazéns"; }); CNT_.forEach(function(x){ GRP_ARM[x[0]] = "Contêineres"; });
  var SECOES = [
    {id:"cadastros", ver:function(){ return !!EDIT.admin; }, nome:"Cadastros", desc:"Dados-base: empresas (agências, operadores, clientes…), cargas, infraestrutura (cais, trechos de cais, berços, cabeços) e logística. O Mapa do porto é montado a partir deles.", ic:ic('<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v14.5H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/><path d="M9 8.5h6"/>'), itens:[
      ["empresas","Empresas","Cadastro único: agências de navegação, operadores portuários, clientes, arrendatários e outros tipos"],
      ["embalagens","Embalagens","Granel, sacos, big bags…"],["produtos","Produtos","Lista usada no Line-up (com NCM)"],["tiposcontainer","Tipos de contêiner","Tipo, tamanho, tara e códigos ANTAQ e ISO"],
      ["paises","Países","Lista oficial de países, com bandeira, códigos e tipo de navegação (consulta)"],["portos","Portos","Portos de origem, destino, anterior e próximo: nome, país e UN/LOCODE"],
      ["cais","Cais","Trechos e berços do cais, comprimento, calado, retroárea, vocação, cabeços e defensas"],["berco","Berços","Berços de atracação (depois são vinculados a um cais)"],["areas","Áreas","Áreas do PDZ: cais, pátios, armazéns, alfandegamento e contratos"],["equipamentos","Equipamentos","Guindastes, empilhadeiras, balanças…"],
      ["motoristas","Motoristas","Condutores e empresas"],["veiculos","Veículos","Caminhões, carretas e placas"],
      ["tiposdocumento","Tipos de documento","Conhecimentos, DTA, notas fiscais e demais documentos"],["tiposocorrencia","Tipos de ocorrência","Avarias, faltas e outras ocorrências"]],
      grp:{empresas:"Empresas",embalagens:"Cargas",produtos:"Cargas",tiposcontainer:"Cargas",paises:"Localidades",portos:"Localidades",cais:"Infraestrutura",berco:"Infraestrutura",areas:"Infraestrutura",equipamentos:"Infraestrutura",motoristas:"Logística",veiculos:"Logística",tiposdocumento:"Documentos e ocorrências",tiposocorrencia:"Documentos e ocorrências"}},
    {id:"mapa", oculta:true, direto:"editor", nome:"Mapa do porto", desc:"Monta o mapa a partir dos cadastros de infraestrutura já feitos (administrador).", ver:function(){ return !!EDIT.admin; }, ic:ic('<path d="M9 4 3.5 6.5v13L9 17l6 2.5 5.5-2.5v-13L15 6.5z"/><path d="M9 4v13M15 6.5v13"/>'), itens:[
      ["editor","Editor do mapa","Organiza os dados cadastrados: cais, berços, cabeços, defensas, áreas, armazéns e pátios", function(){ return !!EDIT.admin; }]]},
    {id:"pregate", direto:"mv-entrada", nome:"Pré-Gate", desc:"Triagem e fila de veículos antes da entrada no terminal.", ic:ic('<path d="M4 20V9l8-4 8 4v11"/><path d="M9 20v-6h6v6"/><path d="M3 20h18"/>'), itens:[["mv-entrada","Autorização de Entrada","Autorização de entrada de veículo no terminal (Portão Principal)"]].concat(ec(["Solicitações e Agendamentos"]))},
    {id:"portao", nome:"Portão Principal", desc:"Controle de entrada e saída de veículos no portão do terminal.", ic:ic('<path d="M5 20V6M19 20V6"/><path d="M5 9h14M5 14h14"/><path d="M3 20h18"/>'), itens:ec(["Entrada de Veículos"]).concat([["mv-autorizar","Autorizar Saída","Libera a saída dos veículos"],["mv-saida","Registro de Saída","Saída de veículos pela portaria"],["mv-transito","Trânsito no Terminal","Todos os veículos: entrada, saída e permanência"]])},
    {id:"balanca", direto:"mv-balanca", nome:"Balança", desc:"Pesagem de veículos.", ic:ic('<path d="M12 4v16M7 20h10"/><path d="M5 8h14"/><path d="m5 8-2.5 6a2.5 2.5 0 0 0 5 0zM19 8l-2.5 6a2.5 2.5 0 0 0 5 0z"/>'), itens:[["mv-balanca","Operação de pesagem","Escolha a autorização de entrada e registre a 1ª e a 2ª pesagem"]] },
    {id:"acostagem", direto:"atracados", nome:"Line-up", desc:"Gestão das embarcações: previsão, fundeio, atracação, operação de descarga e desatracação.", ic:ic('<path d="M3 15h18l-2 4H5z"/><path d="M6 15V9h8l3 6"/><path d="M12 9V5"/>'), grp:{atracados:"Line-up", comunicado:"Line-up", editor:"Line-up"}, itens:[
      ["atracados","Line-up de embarcações","Previstas, fundeadas e atracadas, cada uma na sua aba"],
      ["comunicado","Comunicado geral","Aviso em destaque para quem abre o Line-up", function(){ return typeof podeAviso === "function" && podeAviso(); }],
      ["editor","Mapa do porto","Desenhar e editar o mapa", function(){ return !!EDIT.admin; }]]},
    {id:"armazens", nome:"Armazenagem", desc:"Armazéns (geral, desova, carregamento, estoque) e Contêineres (repesagem, inspeção M.A. e remoção).", ic:ic('<path d="M3 10.5 12 4l9 6.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9 20v-6h6v6"/>'), itens:ARM_.concat(CNT_), grp:GRP_ARM},
    {id:"aduaneiro", nome:"Aduaneiro", desc:"Rotinas aduaneiras e controle de mercadorias.", ic:ic('<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>'), itens:ec(["Registro de DTA","Desdobramento de Lote","Retirada de Amostras","Classificação de Mercadoria (NCM)","Bloqueio de Mercadoria","Registro de Entreposto","Documento de Saída","Relatórios"])},
    {id:"relatorios", nome:"Relatórios", desc:"Consultas e impressões.", ic:ic('<path d="M5 20V10M12 20V4M19 20v-7"/><path d="M3 20h18"/>'), itens:[
      ["desatracados","Histórico de Embarcações","Embarcações desatracadas, que já deixaram o cais (consulta, filtro e impressão)"],
      ["mv-terminal","Trânsito de Veículos no Porto","Quais caminhões estão dentro do porto agora (consulta)"],
      ["mv-reldest","Entradas por Destino e Finalidade","Quantas entradas por destino e finalidade, no período (gerencial)"],
      ["filtros","Filtrar / Imprimir o Line-up","Abre o Line-up já com o painel de filtros"]].concat(ec(["Comercial","Entradas e Saídas","Histórico de Lote","Consulta de Container","Importações por Continente","Média de Permanência / Movimentação",
      "Posição de Estoque","Processo de Descarga Marítima","Processo de Carregamento","Relatório Geral"]))},
    {id:"edi", nome:"EDI", desc:"Troca eletrônica de dados e importação de documentos.", ver:function(){ return window.IMPDOC && IMPDOC.pode(); }, ic:ic('<path d="M4 8h14l-3-3M20 16H6l3 3"/>'), itens:[
      ["imp-sdp","Importar Escala/Cargas (XML SDPv2 ANTAQ)","Lotes e cargas do arquivo da ANTAQ", function(){ return IMPDOC.pode(); }],
      ["imp-cct","Atualizar Liberações (CSV/XLSX CCT Siscomex)","Documento de saída e situação aduaneira por CE", function(){ return IMPDOC.pode(); }],
      ["imp-nfe","Importar NF-e / CT-e (XML Fiscal)","Nota fiscal, placa e vínculo com o lote", function(){ return IMPDOC.pode(); }]].concat(ec(["ANTAQ - Integração ao SDP"]))},
    {id:"sistema", oculta:true, ver:function(){ return !!EDIT.admin; }, nome:"Sistema", desc:"Configurações do sistema e dos equipamentos (administrador).", ic:ic('<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>'), itens:[
      ["cfg-aparencia","Aparência","Cores do porto e fundo animado da tela"],
      ["cfg-acesso","Acesso","Consulta pública do Line-up"],
      ["cfg-balanca","Balança","Faixa de peso e leitura automática do indicador"],
      ["cfg-permissoes","Permissões","Perfis e o que cada um pode fazer (em breve)"]]},
    {id:"sobre", nome:"Sobre", desc:"Versão, desenvolvedor e sua conta.", ic:ic('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.2"/><circle cx="12" cy="7.9" r=".6" fill="currentColor"/>'), itens:[]}
  ];
  var VERSAO = "1.0 · dezembro de 2026";
  var st = {sec:"", item:"", aberta:"", cache:{}, busca:"", tp:""}, montado = false, el = {};

  var FEM = {empresas:1, areas:1, embalagens:1, gates:1, movimentos:1};   /* cadastros de nome feminino ("Nova área", "Nenhuma empresa cadastrada"); ao criar um cadastro feminino novo, acrescente aqui */
  function gn(ent){ return FEM[ent] ? ["Nova", "Nenhuma", "cadastrada"] : ["Novo", "Nenhum", "cadastrado"]; }
  function sec(id){ return SECOES.filter(function(s){ return s.id === id; })[0]; }
  function setores(){   /* quem só tem Pré-Gate, Balança e/ou Portão vê apenas o próprio setor */
    var e = EDIT.etapas || [];
    return !EDIT.admin && e.length && e.every(function(k){ return /^(pregate|balanca|portao)$/.test(k); }) ? e : null;
  }
  function secoes(){ var so = setores(); return SECOES.filter(function(s){ return !s.oculta && (!s.ver || s.ver()) && (!so || so.indexOf(s.id) >= 0 || s.id === "sobre"); }); }
  function itemNome(s, k){ var x = s.itens.filter(function(i){ return i[0] === k; })[0]; return x ? x[1] : ""; }
  function memo(v){ try{ sessionStorage.setItem("lu_sis_"+PORTO.id, v); }catch(x){} }
  function visiveis(x){ return x.itens.filter(function(i){ return !i[3] || i[3](); }); }
  var LU = {nos:null, ref:null};   /* a página do Line-up (aviso de erro + conteúdo) é movida para dentro desta tela e devolvida ao sair */
  function lineupPara(destino){
    if(!LU.nos){ var w = $("warn"), m = document.querySelector("main.wrap"); if(!w || !m) return; LU.ref = document.createComment("lineup"); w.parentNode.insertBefore(LU.ref, w); LU.nos = [w, m]; }
    LU.nos.forEach(function(n){ destino.appendChild(n); });
  }
  function lineupDevolve(){
    var antesLU = window.LU_MODO; window.LU_MODO = "";
    if(antesLU && typeof ajustaAba === "function" && typeof state !== "undefined"){ var t0 = state.tab; ajustaAba(); if(state.tab !== t0 && typeof renderAll === "function") renderAll(); }   /* a página pública não tem "Todas" */
    if(!LU.nos || !LU.ref || !LU.ref.parentNode) return;
    var p = LU.ref.parentNode; LU.nos.forEach(function(n){ p.insertBefore(n, LU.ref); });
  }

  /* ---------- estrutura ---------- */
  function montar(){
    if(montado) return; montado = true;
    var d = document.createElement("div"); d.className = "sis"; d.id = "sis"; d.hidden = true;
    d.innerHTML =
      '<aside class="sis-nav" id="sis-nav" aria-label="Menu do sistema">'+
        '<div class="sis-brand"><img src="'+(PORTO.logo || CFG_LOGO_PADRAO)+'" alt=""><div><b data-pt-t="{nome}">'+esc(PORTO.nome)+'</b></div><button type="button" class="sis-x" id="sis-x" aria-label="Fechar menu">'+ic('<path d="M6 6l12 12M18 6L6 18"/>').replace('<svg','<svg width="20" height="20"')+'</button></div>'+
        '<nav class="sis-menu" id="sis-menu"></nav>'+
        '<div class="sis-user"><b id="sis-un"></b><small id="sis-uc"></small><div class="sis-bt"><button type="button" data-a="senha">Minha senha</button><button type="button" data-a="usuarios" id="sis-bu" hidden>Usuários</button><button type="button" data-a="cfg-dados" id="sis-bd" hidden>Dados e informações do porto</button><button type="button" data-a="cfg-sis" id="sis-bs" hidden>Configurações do sistema</button><button type="button" data-a="sair">Sair</button></div></div>'+
      '</aside><div class="sis-bg" id="sis-bg"></div>'+
      '<section class="sis-main"><header class="sis-bar"><button class="mn" id="sis-mn" type="button" aria-label="Abrir menu" aria-controls="sis-nav">'+ic('<path d="M4 7h16M4 12h16M4 17h16"/>').replace('<svg','<svg width="22" height="22"')+'</button><h1 id="sis-h"></h1><button class="go" id="sis-go" type="button">Abrir o Line-up</button></header><div class="sis-faixa" id="sis-faixa" hidden></div><div class="sis-body" id="sis-body"><div class="sis-in" id="sis-in"></div></div></section>';
    document.body.appendChild(d);
    el.root = d; el.menu = $("sis-menu"); el.in = $("sis-in"); el.sub = $("sis-faixa"); el.h = $("sis-h"); el.body = $("sis-body");
    $("sis-mn").onclick = function(){ d.classList.toggle("open"); };
    $("sis-x").onclick = function(){ d.classList.remove("open"); };
    $("sis-bg").onclick = function(){ d.classList.remove("open"); };
    $("sis-go").onclick = function(){ ir("acostagem", "atracados"); };
    d.addEventListener("click", function(e){
      var b = e.target.closest("[data-a]"); if(!b) return;
      var a = b.getAttribute("data-a");
      if(a === "senha") pagina(openSenha); else if(a === "usuarios") pagina(openUsuarios); else if(a === "cfg-dados") pagina(function(){ openConfig("dados"); }); else if(a === "cfg-sis") pagina(function(){ openConfig("sistema"); }); else if(a === "sair") sair();
    });
    document.addEventListener("keydown", function(e){ if(e.key === "Escape") d.classList.remove("open"); });
    ligaTopo();
    pintarMenu();
  }
  /* menu no topo (PC, css/menu-topo.css): os submenus são painéis suspensos */
  var TOPO = window.matchMedia("(min-width:861px)"), tFecha = 0, tAbriu = 0;
  function abrePainel(s){ clearTimeout(tFecha); if(st.aberta === s) return; st.aberta = s; tAbriu = Date.now(); marcarMenu(); }
  function fechaPainel(){ clearTimeout(tFecha); if(!st.aberta) return; st.aberta = ""; marcarMenu(); }
  function ligaTopo(){
    el.menu.addEventListener("pointerover", function(e){
      if(!TOPO.matches || e.pointerType !== "mouse") return;
      clearTimeout(tFecha);
      var b = e.target.closest(".sis-sec"); if(!b) return;
      if(b.hasAttribute("aria-expanded") && el.menu.querySelector('.sis-sub[data-sub="'+b.getAttribute("data-s")+'"]')) abrePainel(b.getAttribute("data-s")); else fechaPainel();
    });
    el.menu.addEventListener("pointerleave", function(e){ if(TOPO.matches && e.pointerType === "mouse") tFecha = setTimeout(fechaPainel, 260); });
    document.addEventListener("pointerdown", function(e){ if(TOPO.matches && !e.target.closest("#sis-menu")) fechaPainel(); });
    document.addEventListener("keydown", function(e){ if(TOPO.matches && e.key === "Escape") fechaPainel(); });
    window.addEventListener("resize", function(){ if(TOPO.matches && st.aberta) marcarMenu(); });
    window.addEventListener("resize", function(){ posInd(); });
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ posInd(); });   /* a fonte muda a largura das abas */
    el.root.querySelector(".sis-user").tabIndex = 0;
  }
  function pintarMenu(){
    el.menu.innerHTML = secoes().map(function(s){
      var its = s.direto ? [] : visiveis(s), ult = "";   /* direto: abre a tela ao tocar, sem submenu */
      return '<button class="sis-sec" type="button" data-s="'+s.id+'" aria-expanded="false">'+s.ic+s.nome+(its.length ? CV : "")+'</button>'+
        (its.length ? '<div class="sis-sub'+(its.length > 5 ? ' duas' : '')+'" data-sub="'+s.id+'"><div class="sis-ph"><div><b>'+esc(s.nome)+'</b><p>'+esc(s.desc || "")+'</p></div></div>'+its.map(function(i){ var g = s.grp ? s.grp[i[0]] || "" : "", rot = g && g !== ult ? '<div class="sis-gr">'+esc(g)+'</div>' : ""; ult = g || ult; return rot+'<button class="sis-it" type="button" data-s="'+s.id+'" data-i="'+i[0]+'"><span class="sis-tx">'+esc(i[1])+(i[2] ? '<small>'+esc(i[2])+'</small>' : "")+'</span></button>'; }).join("")+'</div>' : "");
    }).join("");
    contagens();
    el.menu.onclick = function(e){
      var b = e.target.closest("button"); if(!b) return;
      var s = b.getAttribute("data-s"), i = b.getAttribute("data-i");
      if(i) return ir(s, i);
      var x = sec(s);
      if(x.direto){ st.aberta = ""; return ir(s, x.direto); }
      if(visiveis(x).length){
        if(st.aberta !== s){ abrePainel(s); if(!TOPO.matches && b.nextElementSibling) b.nextElementSibling.scrollIntoView({block:"nearest", behavior:"smooth"}); }
        else if(!TOPO.matches || Date.now() - tAbriu > 500) fechaPainel();
        return;
      }
      ir(s, "");
    };
  }
  function marcarMenu(){
    Array.prototype.forEach.call(el.menu.querySelectorAll(".sis-sec[data-s]"), function(b){
      var s = b.getAttribute("data-s"), aberto = s === st.aberta;   /* só abre o que a pessoa tocar */
      b.classList.toggle("atual", s === (st.sec === "mapa" ? "acostagem" : (st.sec || "inicio")));
      if(b.hasAttribute("aria-expanded")) b.setAttribute("aria-expanded", aberto ? "true" : "false");
    });
    Array.prototype.forEach.call(el.menu.querySelectorAll(".sis-sub"), function(sub){ sub.classList.toggle("on", sub.getAttribute("data-sub") === st.aberta);
      var b = sub.previousElementSibling;
      if(TOPO.matches && sub.classList.contains("on")){
        sub.style.left = Math.max(12, Math.min(b.offsetLeft, b.offsetParent.clientWidth - sub.offsetWidth - 12)) + "px";
        sub.style.top = (b.offsetTop + b.offsetHeight + 10) + "px";
      } else { sub.style.left = sub.style.top = ""; }
    });
    var atual = st.sec === "acostagem" && (ABAS.indexOf(st.item) >= 0 || st.item === "descarga") ? "atracados" : st.item;   /* Previstas, Fundeadas, Atracadas e a Operação de descarga ficam todas dentro do item "Line-up de embarcações" */
    Array.prototype.forEach.call(el.menu.querySelectorAll(".sis-it"), function(b){
      if((b.getAttribute("data-s") === st.sec || (st.sec === "mapa" && b.getAttribute("data-s") === "acostagem")) && b.getAttribute("data-i") === atual) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
  }

  /* ---------- navegação ---------- */
  /* SUBMENU colado no cabeçalho: a barra de abas que a tela desenha dentro do painel (Line-up, Pré-Gate) é levada para #sis-faixa, logo abaixo do cabeçalho.
     Ao trocar de aba a barra NÃO é recriada: só muda a aba marcada, a cor de fundo e o bloco branco desliza até a nova aba. */
  function assinaturaBarra(b){ return (b.getAttribute("aria-label") || "") + "|" + Array.prototype.map.call(b.querySelectorAll("button"), function(x){ return x.getAttribute("data-lab") || x.getAttribute("data-aba") || ""; }).join(","); }
  function posInd(){
    var b = el.sub && el.sub.firstElementChild; if(!b || el.sub.hidden) return;
    var a = b.querySelector('[aria-selected="true"]');
    if(a){ b.style.setProperty("--x", a.offsetLeft + "px"); b.style.setProperty("--w", a.offsetWidth + "px"); }
    if(!b.classList.contains("pronto")) requestAnimationFrame(function(){ b.classList.add("pronto"); });   /* só depois da 1ª posição liga o deslizar */
  }
  function hoist(){
    if(!el.sub) return;
    var nova = el.in.querySelector(":scope > .sis-abas");
    if(!nova){ if(!el.sub.hidden){ el.sub.hidden = true; el.sub.innerHTML = ""; el.sub.removeAttribute("data-t"); } return; }
    var ant = el.sub.firstElementChild;
    if(ant && assinaturaBarra(ant) === assinaturaBarra(nova)){
      Array.prototype.forEach.call(nova.querySelectorAll("button"), function(b, n){ ant.querySelectorAll("button")[n].setAttribute("aria-selected", b.getAttribute("aria-selected")); });
      ant.setAttribute("data-t", nova.getAttribute("data-t") || "");
      nova.parentNode.removeChild(nova);
    } else { el.sub.innerHTML = ""; el.sub.appendChild(nova); }
    el.sub.setAttribute("data-t", (el.sub.firstElementChild.getAttribute("data-t") || ""));
    el.sub.hidden = false;
    contagens(); posInd();
  }
  function ir(s, i){ var r = irBase(s, i); hoist(); return r; }
  function irBase(s, i){
    if(!EDIT.on) return;
    if(i === "comunicado"){ if(typeof podeAviso === "function" && podeAviso()) pagina(openAviso); return; }
    if(i.indexOf("cfg-") === 0 && s === "sistema"){ if(EDIT.admin) pagina(function(){ openConfig("sistema", i.slice(4)); }); return; }
    if(i === "mv-config"){ if(EDIT.admin) pagina(function(){ openConfig("balanca"); }); return; }
    if(s === "acostagem" && i === "editor") s = "mapa";   /* o Mapa do porto fica no menu Acostagem, mas abre como tela própria (tela cheia) */
    if(s === "mapa" && !i && EDIT.admin) i = "editor";   /* Mapa do porto abre direto no editor */
    if(window.MPE){   /* editor do mapa aberto: clicar nele de novo não faz nada; ir para outra tela pergunta antes de descartar alterações */
      if(s === "mapa" && i === "editor"){ el.root.classList.remove("open"); return; }
      if(!window.MPE.sair()) return;
    }
    if(s === "operacional" && i === "lineup") return ir("acostagem", "atracados");   /* rota antiga: o Line-up agora é a Acostagem */
    if(s === "operacional" && (i === "nova" || i === "aviso")){   /* ações: mostram o Line-up por trás e abrem a janela */
      ir("acostagem", aba());
      setTimeout(function(){ if(i === "nova") abrirNovo(); else openAviso(); }, 60);
      return;
    }
    if(s === "cadastros" && i === "mapa") return ir("mapa", "editor");   /* rota antiga (memória da sessão) */
    if(s === "mapa" && i === "editor" && !EDIT.admin) return;
    if(s === "relatorios" && i === "filtros"){ ir("acostagem", aba()); setTimeout(function(){ var b = $("btn-filtros"); if(b) b.click(); }, 60); return; }
    if(s === "acostagem" && i === "desatracados") s = "relatorios";   /* o Histórico (desatracadas) agora é um relatório */
    if(s === "acostagem" && (!i || i === "todas")) i = "atracados";   /* o Line-up abre na aba Atracadas (a lista única "Todas" saiu da tela) */
    if(s === "acostagem" && i === "rascunhos" && !(typeof verRascunhos === "function" && verRascunhos())) i = "atracados";   /* Rascunhos só para quem é da previsão */
    var so = setores();
    if(so && s !== "sobre" && so.indexOf(s) < 0){ s = so.length === 1 ? so[0] : ""; i = s === "balanca" ? "mv-balanca" : ""; }
    if(/^mv-(ticket|rel|relterc)$/.test(i || "")){ s = "balanca"; i = "mv-balanca"; }   /* Reimpressão de Ticket e Relatórios de Pesagem saíram da Balança (rotas antigas guardadas na sessão) */
    if(s === "balanca") i = "mv-balanca";   /* a Balança abre direto na Operação de pesagem */
    if(s === "pregate" && i !== ABA_AGENDA) i = "mv-entrada";   /* o Pré-Gate abre direto na Autorização de Entrada (inclui rotas antigas guardadas na sessão) */
    st.sec = s; st.item = i || ""; st.busca = ""; st.tp = ""; naPagina = false; vazio(false);
    if(TOPO.matches){ st.aberta = ""; if(document.activeElement && el.menu.contains(document.activeElement)) document.activeElement.blur(); }
    el.root.classList.toggle("mp", s === "mapa" && i === "editor");   /* o editor do mapa usa a área toda, sem margens */
    el.root.classList.remove("open"); marcarMenu(); el.body.scrollTop = 0; memo(s + "|" + (i || ""));
    var ehLU = (s === "acostagem" && ABAS.indexOf(i) >= 0) || (s === "relatorios" && i === "desatracados");
    if(!ehLU){ lineupDevolve(); el.root.classList.remove("lu"); }
    var x = sec(s);
    if(!s || !x) return inicio();   /* seção antiga guardada na memória da sessão */
    if(ehLU) return lineup(i);
    if(s === "mapa" && i === "editor") return mapaTela();
    if(s === "cadastros" && i === "paises") return paisesTela();
    if(s === "acostagem" && i === "descarga"){   /* Operação de descarga de UMA embarcação: abre pelo botão "Descarga" do cartão ou pela janela de edição, e não é mais uma aba do Line-up */
      titulo("Operação de descarga", true);
      el.in.innerHTML = '<div class="ds-voltar"><button type="button" class="btn" id="ds-volta">← Voltar</button></div><div id="ds-corpo"></div>';
      $("ds-volta").onclick = function(){ ir(volta.s, volta.i); };
      return DESC.tela($("ds-corpo"));
    }
    if(s === "acostagem" && i === "duimps") return ir("acostagem", "atracados");   /* rota antiga: os lotes agora ficam na Operação de descarga de cada embarcação */
    if(s === "edi" && /^imp-/.test(i || "")){ if(!IMPDOC.pode()) return inicio(); titulo(itemNome(x, i), false); return IMPDOC.tela(i, el.in, titulo); }   /* importação de documentos: js/importador-docs.js */
    if(s === "cadastros" && i) return cadastro(i);
    if(s === "sobre") return sobre();
    if(s === "pregate") return pregateTela(i);
    if(/^mv-/.test(i || "")){
      titulo(itemNome(x, i), true);
      if(!/^mv-(balanca|autorizar|saida)$/.test(i)) return PORT.tela(el.in, i);
      el.in.innerHTML = '<div id="mv-form"></div>';
      return PORT.tela($("mv-form"), i);
    }   /* Portaria e balança: js/portaria.js */
    var obra = i && x.itens.filter(function(it){ return it[0] === i && it[4]; })[0];
    if(obra) return construcao(obra[1]);
    inicio();
  }
  /* Pré-Gate: uma tela só (Autorização de Entrada), com abas */
  /* Line-up: uma aba para cada situação (Rascunhos, Previstas, Fundeadas, Atracadas), no mesmo padrão do Pré-Gate. O Histórico saiu daqui: fica em Relatórios.
     A Descarga também saiu das abas: agora é aberta de dentro de cada embarcação (botão "Descarga" do cartão e janela de edição). */
  var volta = {s:"acostagem", i:"atracados"};   /* para onde o botão "Voltar" da Operação de descarga leva */
  function abasLU(atual){
    var A = [["previstos", "Previstas"], ["fundeados", "Fundeadas"], ["atracados", "Atracadas"]];
    if(typeof verRascunhos === "function" && verRascunhos()) A.unshift(["rascunhos", "Rascunhos"]);
    var k = A.some(function(a){ return a[0] === atual; }) ? atual : "atracados";
    return '<div class="sis-abas" role="tablist" aria-label="Line-up" data-t="' + k + '">' + A.map(function(a){ return '<button type="button" role="tab" data-lab="' + a[0] + '" aria-selected="' + (a[0] === k) + '">' + a[1] + '<span class="sis-n"></span></button>'; }).join("") + '</div>';
  }
  function ligaAbasLU(){
    Array.prototype.forEach.call(el.in.querySelectorAll("[data-lab]"), function(b){
      b.onclick = function(){
        var k = b.getAttribute("data-lab");
        if(b.getAttribute("aria-selected") === "true") return;
        ir("acostagem", k);
      };
    });
    contagens();
  }
  function pregateTela(i){
    titulo("Autorização de Entrada", true);
    var abasPG = [["mv-entrada", "Entradas autorizadas"], [ABA_AGENDA, "Solicitações e agendamentos"]];
    el.in.innerHTML = '<div class="sis-abas" role="tablist" aria-label="Autorização de Entrada" data-t="pregate">'+abasPG.map(function(a){ return '<button type="button" role="tab" data-aba="'+a[0]+'" aria-selected="'+(a[0] === i)+'">'+a[1]+'</button>'; }).join("")+'</div><div id="mv-form" role="tabpanel"></div>';
    Array.prototype.forEach.call(el.in.querySelectorAll("[data-aba]"), function(b){ b.onclick = function(){ var k = b.getAttribute("data-aba"); if(k !== st.item) ir("pregate", k); }; });
    if(i === "mv-entrada") return PORT.tela($("mv-form"), i);
    PORT.sair();   /* descarta um carregamento da outra aba que ainda esteja a caminho */
    $("mv-form").innerHTML = '<div class="cd-vazio"><b>Em construção</b></div>';
  }
  function mapaTela(){   /* o editor do mapa abre dentro do sistema, com o menu lateral */
    titulo("Mapa do porto", false);
    el.in.innerHTML = '<p class="sis-lead">Abrindo o editor do mapa…</p>';
    if(typeof openMapaEditor !== "function"){ el.in.innerHTML = '<p class="sis-lead">O editor do mapa não está disponível.</p>'; return; }
    openMapaEditor(null, function(m){ if(m === "salvo") ir("mapa", "editor"); else if(m === "cancelar") ir("", ""); }, function(){ return st.sec === "mapa" && st.item === "editor"; });
  }
  /* Comandos no topo do Line-up (só dentro do sistema; a página pública não os mostra):
     "Comunicado" (todas as etapas, para quem pode) e "+ Nova embarcação" (Rascunhos e Previstas, onde a escala nasce). */
  function cmdNova(){
    var ft = document.querySelector(".ftitle"); if(!ft) return;
    var box = $("lu-cmds");
    if(!box){
      box = document.createElement("div"); box.id = "lu-cmds"; box.className = "lu-cmds";
      box.innerHTML = '<button type="button" class="btn pri lu-nova" id="lu-nova">+ Nova embarcação</button>';
      ft.appendChild(box);
      
      $("lu-nova").onclick = function(){ if(typeof abrirNovo === "function") abrirNovo(); };
    }
    
    $("lu-nova").hidden = !(ABAS.indexOf(st.item) >= 0 && st.item !== "desatracados" && opcoesNovo().length > 0);
  }
  function aba(){ return st.sec === "acostagem" && ABAS.indexOf(st.item) >= 0 ? st.item : "atracados"; }   /* etapa do Line-up em exibição (ou a padrão) */
  function lineup(tab){
    var hist = tab === "desatracados";
    titulo(hist ? "Histórico de Embarcações" : "Line-up de embarcações", hist);
    window.LU_MODO = hist ? "hist" : "lineup";   /* o que a barra de abas do Line-up mostra (js/app.js) */
    el.in.innerHTML = hist ? "" : abasLU(tab); if(!hist) ligaAbasLU(); el.root.classList.add("lu");
    lineupPara(el.in);
    if(typeof state !== "undefined"){ if(tab && state.tab !== tab){ state.dir = ABAS.indexOf(tab) > ABAS.indexOf(state.tab) ? 1 : -1; state.tab = tab; } state._abaVista = null; }
    if(typeof renderAll === "function") renderAll();
    cmdNova();
    window.dispatchEvent(new Event("resize"));
  }
  var naPagina = false;
  function pagina(abre){
    if(window.MPE && !window.MPE.sair()) return;
    lineupDevolve(); el.root.classList.remove("lu", "mp", "open"); vazio(false);
    st.sec = "conta"; st.item = ""; st.aberta = ""; marcarMenu(); el.in.innerHTML = ""; titulo("", false); memo(""); el.body.scrollTop = 0;
    if(document.activeElement) document.activeElement.blur();
    naPagina = true; abre();
  }
  function alvo(){ var a = naPagina ? el.in : null; naPagina = false; return a; }
  function fechouPagina(){ if(st.sec === "conta" && !el.in.querySelector("dialog.pagina")) ir("", ""); }
  function titulo(t, mostrarGo){ el.in.setAttribute("data-t", t); el.h.textContent = t; $("sis-go").hidden = !mostrarGo || !!setores(); document.title = t + " · DockPort · " + PORTO.nome; }
  function vazio(sim){ el.root.classList.toggle("vazio", sim); document.body.classList.toggle("sis-vazio", sim); }
  /* tela inicial: logotipo DockPort flutuando sobre a água (visual em css/inicio.css; o desenho é assets/logo/DockPort_vetor.svg) */
  var INI_ESTRELAS = [[18, 30, 20, 0], [78, 22, 26, 1.6], [64, 62, 18, 3.1], [30, 70, 22, 4.4], [88, 52, 16, 2.3], [46, 14, 24, 5.2]];
  function inicioHtml(){
    return '<div class="ini"><div class="ini-palco"><div class="ini-halo"></div><div class="ini-ondas"><i></i><i></i><i></i></div><div class="ini-sombra"></div>' +
      '<div class="ini-flut"><div class="ini-tilt"><div class="ini-logo"><img src="assets/logo/DockPort_vetor.svg" alt="DockPort" draggable="false"></div><div class="ini-brilho"></div><div class="ini-vidro"></div></div></div>' +
      INI_ESTRELAS.map(function(e){ return '<i class="ini-st" style="left:' + e[0] + '%;top:' + e[1] + '%;--s:' + e[2] + 'px;--d:' + e[3] + 's"></i>'; }).join("") + '</div></div>';
  }
  function inicioLiga(){   /* o logotipo inclina de leve e o reflexo acompanha o ponteiro (não roda para quem pediu menos movimento) */
    var ini = el.in.querySelector(".ini"); if(!ini || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    ini.addEventListener("pointermove", function(e){
      var r = ini.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      ini.style.setProperty("--rx", (x * 10).toFixed(2)); ini.style.setProperty("--ry", (y * 10).toFixed(2));
      ini.style.setProperty("--lx", (50 + x * 60).toFixed(1) + "%"); ini.style.setProperty("--ly", (30 + y * 40).toFixed(1) + "%");
    });
    ini.addEventListener("pointerleave", function(){ ["--rx", "--ry", "--lx", "--ly"].forEach(function(k){ ini.style.removeProperty(k); }); });
  }
  function inicio(){   /* tela limpa: só o menu e o logotipo sobre a água */
    titulo("Início", false); el.h.textContent = ""; el.in.innerHTML = inicioHtml(); vazio(true); inicioLiga();
  }
  function construcao(nome){
    titulo(nome, true);
    el.in.innerHTML = '<div class="cd-vazio"><b>Em construção</b></div>';
  }
  function sobre(){
    titulo("Sobre", true);
    var et = EDIT.admin ? "Administrador" : EDIT.etapas.map(function(e){ return ETAPA_NOME[e]; }).join(", ");
    el.in.innerHTML = '<div class="sis-box"><h2>Gestão de Operações Portuárias</h2><p>Sistema de gestão geral das operações do '+PORTO.nome+'</p>'+
      '<dl><dt>Versão</dt><dd>'+esc(VERSAO)+'</dd><dt>Desenvolvedor</dt><dd>DockPort</dd><dt>Usuário</dt><dd>'+esc(EDIT.nome)+(EDIT.cargo ? " · "+esc(EDIT.cargo) : "")+'</dd><dt>Permissões</dt><dd>'+esc(et || "somente consulta")+'</dd></dl>'+
      '<div class="sis-bt"><button class="btn" type="button" data-a="senha">Minha senha</button>'+(EDIT.admin ? '<button class="btn" type="button" data-a="usuarios">Usuários</button>' : "")+'<button class="btn dng" type="button" data-a="sair">Sair</button></div></div>';
  }

  /* ---------- cadastros ---------- */
  function fmtNum(v){ return v === "" || v == null ? "" : Number(v).toLocaleString("pt-BR", {maximumFractionDigits:3}); }
  function dhIso(br){ var m = /^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)/.exec(br || ""); return m ? m[3]+"-"+m[2]+"-"+m[1]+"T"+m[4]+":"+m[5] : ""; }   /* dd/MM/aaaa HH:mm -> campo datetime-local */
  function dIso(br){ var m = /^(\d\d)\/(\d\d)\/(\d{4})/.exec(br || ""); return m ? m[3]+"-"+m[2]+"-"+m[1] : ""; }
  function validade(br){   /* situação do certificado: vencido, vence em até 60 dias, ou em dia */
    var iso = dIso(br); if(!iso) return {t:"Sem data", c:"off"};
    var h = new Date(); h = new Date(h.getFullYear(), h.getMonth(), h.getDate());
    var dias = Math.round((new Date(iso + "T00:00:00") - h) / 864e5);
    return dias < 0 ? {t:"Vencido", c:"bad"} : dias <= 60 ? {t:"Vence em " + dias + (dias === 1 ? " dia" : " dias"), c:"warn"} : {t:"Em dia", c:"ok"};
  }
  function celula(c, o){
    var v = o[c.k];
    if(c.t === "num") return fmtNum(v);
    if(c.t === "data"){ if(!v) return '<span class="cd-chip off">Sem data</span>'; var x = validade(v); return '<span class="cd-val">'+esc(v)+' <span class="cd-chip '+x.c+'">'+esc(x.t)+'</span></span>'; }
    if(c.t === "cabecos"){ var cs0 = String(v == null ? "" : v).split(/[\s,;]+/).filter(Boolean); return cs0.length ? '<span class="cd-tags">'+cs0.slice(0, 4).map(function(x){ return '<span class="cd-tag">'+esc(x)+'</span>'; }).join("")+(cs0.length > 4 ? '<span class="cd-tag">+'+(cs0.length - 4)+'</span>' : "")+'</span>' : "—"; }
    if(c.t === "bercos"){ var bs0 = String(v == null ? "" : v).split(/[\s,;]+/).filter(Boolean); return bs0.length ? '<span class="cd-tags">'+bs0.slice(0, 6).map(function(x){ return '<span class="cd-tag">'+esc(x)+'</span>'; }).join("")+(bs0.length > 6 ? '<span class="cd-tag">+'+(bs0.length - 6)+'</span>' : "")+'</span>' : "—"; }
    if(c.t === "trechos"){ var ts0 = []; try{ ts0 = JSON.parse(v || "[]"); }catch(e){} return ts0.length ? '<span class="cd-tags">'+ts0.slice(0, 3).map(function(x){ return '<span class="cd-tag" title="'+esc((x.b || []).join(", "))+'">'+esc(x.n)+'</span>'; }).join("")+(ts0.length > 3 ? '<span class="cd-tag">+'+(ts0.length - 3)+'</span>' : "")+'</span>' : "—"; }
    if(st.item === "cais" && c.k === "vocacao") return v ? '<span class="cd-voc" title="'+esc(v)+'">'+esc(v)+'</span>' : "—";
    if(c.t === "defensas"){ var ds0 = []; try{ ds0 = JSON.parse(v || "[]"); }catch(e){} var mv0 = ds0.filter(function(x){ return x.c === "M"; }).length; return ds0.length ? ds0.length + (ds0.length === 1 ? " defensa" : " defensas") + (mv0 ? " · " + mv0 + (mv0 === 1 ? " móvel" : " móveis") : "") : "—"; }
    if(st.item === "produtos" && c.k === "ncm"){
      var cs = codigos(v); if(!cs.length) return '<span class="cd-chip warn">Sem NCM</span>';
      return '<span class="cd-tags">'+cs.slice(0, 2).map(function(x){ return '<span class="cd-tag">'+esc(fmtNcm(x))+'</span>'; }).join("")+(cs.length > 2 ? '<span class="cd-tag">+'+(cs.length - 2)+'</span>' : "")+'</span>';
    }
    if(st.item === "produtos" && c.k === "grupo") return v ? esc(v) : "—";
    if(c.t === "multi"){
      var ts = v ? String(v).split(";").map(function(t){ return t.trim(); }).filter(Boolean) : [], lim = st.item === "empresas" ? 2 : ts.length;   /* Empresas pode ter muitos tipos: mostra 2 e o resto em "+n" */
      return ts.length ? '<span class="cd-tags">'+ts.slice(0, lim).map(function(t){ return '<span class="cd-tag">'+esc(t)+'</span>'; }).join("")+(ts.length > lim ? '<span class="cd-tag">+'+(ts.length - lim)+'</span>' : "")+'</span>' : "—";
    }
    return esc(v);
  }
  function cadastro(ent){
    var x = sec("cadastros"); titulo(ent === "duimps" ? "Operação de descarga" : "Cadastros · " + itemNome(x, ent), true);
    el.in.innerHTML = '<div class="cd-vazio">Carregando…</div>';
    post(ent === "portos" ? Object.assign({acao:"cad_lista", ent:ent}, portosArgs()) : {acao:"cad_lista", ent:ent}).then(function(j){ if(st.item !== ent) return; st.cache[ent] = j; cadTela(ent); },
      function(e){ if(st.item === ent) el.in.innerHTML = '<div class="cd-vazio"><b>Não foi possível abrir</b>'+esc(e.message)+'<div style="margin-top:12px"><button class="btn" type="button" id="cd-tent">Tentar de novo</button></div></div>', $("cd-tent").onclick = function(){ cadastro(ent); }; });
  }
  /* lê o XML no navegador, mostra o resumo e manda só os lotes de desembarque (Sentido 1) */
  function importaXml(j, navio){
    var emb = (j.def.cols.filter(function(c){ return c.k === "embarcacao"; })[0] || {}).op || [], dados = null;
    var d = dlg('<h2>Importar arquivo ANTAQ</h2><div class="fg"><label class="w"><span>Arquivo XML</span><input type="file" id="ix-f" accept=".xml,text/xml"></label><div class="w" id="ix-r"></div>'+
      '<label><span>Viagem *</span><input id="ix-v" maxlength="20" placeholder="ex.: 281/26" autocomplete="off"></label><p class="w">Embarcação: <b>'+esc(navio)+'</b></p></div><div class="msg" id="ix-m"></div><div class="btns"><button type="button" class="btn" data-x>Cancelar</button><button type="button" class="btn pri" id="ix-ok" disabled>Importar lotes</button></div>');
    var t = function(e, k){ var x = e.getElementsByTagNameNS("*", k)[0]; return x ? x.textContent.trim() : ""; };
    d.querySelector("#ix-f").onchange = function(){
      var f = this.files[0]; if(!f) return;
      var fr = new FileReader();
      fr.onload = function(){
        var x = new DOMParser().parseFromString(fr.result, "text/xml"), at = x.getElementsByTagNameNS("*", "Atracacao")[0];
        if(!at){ say("ix-m", "Este arquivo não parece ser do ANTAQ (sem Atracacao).", true); return; }
        var todos = Array.prototype.map.call(x.getElementsByTagNameNS("*", "Carga"), function(c){ return {ce:t(c,"CEMercante"), cod:t(c,"CodigoCarga"), peso:parseFloat(t(c,"PesoCargaBruta")) || 0, cnpj:t(c,"CnpjOperador"), sent:t(c,"Sentido")}; });
        var lotes = todos.filter(function(l){ return l.sent === "1" && l.ce; }), tot = lotes.reduce(function(s, l){ return s + l.peso; }, 0);
        dados = {atrac:t(at,"NumeroAtracacao"), agente:t(at,"CnpjAgente"), lotes:lotes};
        d.querySelector("#ix-r").innerHTML = '<p>Atracação <b>'+esc(dados.atrac)+'</b> · berço '+esc(t(at,"LocalAtracacao"))+' · IMO '+esc(t(at,"IMON"))+'<br><b>'+lotes.length+'</b> lotes de desembarque · <b>'+tot.toLocaleString("pt-BR",{maximumFractionDigits:3})+' t</b>'+(todos.length > lotes.length ? ' · '+(todos.length - lotes.length)+' de outro sentido ignorados' : "")+'</p>';
        d.querySelector("#ix-ok").disabled = !lotes.length; say("ix-m", "");
      };
      fr.readAsText(f);
    };
    d.querySelector("#ix-ok").onclick = function(){
      var e = navio, vg = d.querySelector("#ix-v").value.trim(); if(!e) return say("ix-m", "Informe a embarcação.", true); if(!vg) return say("ix-m", "Informe a viagem (ex.: 281/26).", true);
      var bt = this, extra = {};
      if(bt.pend){   /* nomes das empresas novas */
        extra.empresas = Array.prototype.map.call(d.querySelectorAll("[data-cnpj]"), function(i){ return {cnpj:i.getAttribute("data-cnpj"), nome:i.value.trim()}; });
        if(extra.empresas.some(function(x){ return !x.nome; })) return say("ix-m", "Informe o nome de todas as empresas.", true);
      }
      bt.disabled = true; say("ix-m", "Importando…");
      post(Object.assign({acao:"duimp_importar", embarcacao:e, viagem:vg, atrac:dados.atrac, agente:dados.agente, lotes:dados.lotes}, extra)).then(function(r){
        if(r.pendentes){
          bt.pend = true; bt.disabled = false; bt.textContent = "Cadastrar empresas e importar"; say("ix-m", "");
          d.querySelector("#ix-r").insertAdjacentHTML("beforeend", '<p><b>Empresas do arquivo ainda não cadastradas.</b> Informe o nome de cada uma:</p>'+r.pendentes.map(function(p){ return '<label class="w"><span>'+esc(p.papel)+' · CNPJ '+esc(p.cnpj)+'</span><input data-cnpj="'+esc(p.cnpj)+'" maxlength="120" autocomplete="off"></label>'; }).join(""));
          return;
        }
        st.cache.duimps = r; d.close(); toast(r.importados + " lotes importados" + (r.ignorados ? " (" + r.ignorados + " já existiam)" : "") + "."); if(st.item === "descarga") ir("acostagem", "descarga"); else cadTela("duimps"); }, function(x){ d.querySelector("#ix-ok").disabled = false; say("ix-m", x.message, true); });
    };
  }
  function cadTela(ent){
    if(ent === "paises") return paisesDesenha();
    if(ent === "portos") return portosDesenha();
    var j = st.cache[ent], d = j.def, cols = d.cols.filter(function(c){ return c.l && !(ent === "produtos" && c.k === "tipo"); });
    var tcol = ent === "empresas" || ent === "areas" ? d.cols.filter(function(c){ return c.k === (ent === "areas" ? "tipo" : "tipos"); })[0] : null;   /* Empresas e Áreas: filtro por tipo ao lado da busca */
    el.in.innerHTML = '<div class="cd-top"><input class="q" id="cd-q" type="search" placeholder="Buscar em '+esc(d.rot.toLowerCase())+'…" aria-label="Buscar" autocomplete="off" value="'+esc(st.busca)+'">'+(tcol ? '<select class="cd-tp" id="cd-tp" aria-label="Filtrar por tipo"><option value="">Todos os tipos</option>'+tcol.o.map(function(o){ return '<option'+(o === st.tp ? " selected" : "")+'>'+esc(o)+'</option>'; }).join("")+'</select>' : "")+'<span class="n" id="cd-n"></span>'+(j.podeEditar ? '<button class="btn pri" id="cd-new" type="button">+ '+gn(ent)[0]+' '+esc(d.un)+'</button>' : "")+'</div>'+(ent === "empresas" ? '<div class="cd-chips" id="cd-chips" role="group" aria-label="Categorias de empresa">'+[["", "Todas"], ["Agência de navegação", "Agências"], ["Operador portuário", "Operadores"], ["Cliente", "Clientes"]].map(function(x){ return '<button type="button" class="cd-chp" data-tp="'+esc(x[0])+'" aria-pressed="'+(x[0] === st.tp ? "true" : "false")+'">'+x[1]+'</button>'; }).join("")+'</div>' : "")+'<div id="cd-lista"></div>'+
      (ent === "produtos" ? '<p class="cd-note">Esta é a mesma lista usada nas embarcações. O tipo de carga (granel, big bag...) se escolhe na própria embarcação. Produto novo nasce de um NCM da tabela da Receita Federal e cada NCM pertence a um produto só. O nome não muda depois de criado, porque o histórico usa o nome. Produtos não são apagados: desmarque “Cadastro ativo” para tirar da lista.</p>' : "")+
      (ent === "cais" ? '<p class="cd-note">O cais é o pai e o berço é o filho: um cais tem vários berços, e cada berço pertence a um cais só (o nome do berço é único no porto). A embarcação atraca no berço. Um cais pode ter vários trechos (cada trecho agrupa alguns dos seus berços e, no Mapa do porto, é desenhado como uma linha). Os cabeços de amarração e as defensas ficam no cais. O Editor do mapa não cadastra nada: ele só usa o que está aqui (cais, trechos, berços e seus comprimentos). Estes dados alimentam a janela ampliada do Line-up e o Mapa do porto.</p>' : ent === "embalagens" ? '' : "");
    var q = $("cd-q");
    if(ent === "duimps" && j.podeEditar){
      q.parentNode.insertAdjacentHTML("beforeend", '<button class="btn pri" type="button" id="cd-xml">Importar arquivo ANTAQ (XML)</button>');
      $("cd-xml").onclick = function(){ importaXml(j); };
    }
    function lista(){
      st.busca = q.value; var t = norm2(q.value);
      var tpf = tcol && $("cd-tp") ? $("cd-tp").value : "";
      var its = j.itens.filter(function(o){ return (!t || norm2(d.cols.map(function(c){ return o[c.k]; }).join(" ")).indexOf(t) >= 0) && (!tpf || String(o[tcol.k] || "").split(";").map(function(x){ return x.trim(); }).indexOf(tpf) >= 0); });
      $("cd-n").textContent = its.length + (its.length === 1 ? " registro" : " registros");
      $("cd-lista").innerHTML = !its.length ? '<div class="cd-vazio"><b>'+(j.itens.length ? "Nada encontrado" : gn(ent)[1]+" "+esc(d.un)+" "+gn(ent)[2]+" ainda")+'</b>'+(j.itens.length ? "Tente outra busca." : (j.podeEditar ? "Use o botão “+ "+gn(ent)[0]+"” para começar." : ""))+'</div>' :
        '<table class="cd-tbl"><thead><tr>'+cols.map(function(c){ return '<th>'+esc(c.r.replace(/ \(.*\)$/, ""))+'</th>'; }).join("")+'<th>Situação</th></tr></thead><tbody>'+its.map(function(o){
          return '<tr tabindex="0" data-id="'+esc(o.id)+'"'+(o.ativo === "nao" ? ' class="off"' : "")+'>'+cols.map(function(c, i){ return '<td'+(i === 0 ? ' class="nm"' : ' data-l="'+esc(c.r.replace(/ \(.*\)$/, ""))+'"')+'>'+celula(c, o)+'</td>'; }).join("")+'<td data-l="Situação"><span class="cd-chip'+(o.ativo === "nao" ? " off" : "")+'">'+(o.ativo === "nao" ? "Inativo" : "Ativo")+'</span></td></tr>'; }).join("")+'</tbody></table>';
    }
    function chips(){ Array.prototype.forEach.call(document.querySelectorAll("#cd-chips .cd-chp"), function(b){ b.setAttribute("aria-pressed", b.getAttribute("data-tp") === st.tp ? "true" : "false"); }); }
    q.oninput = lista; if($("cd-tp")) $("cd-tp").onchange = function(){ st.tp = this.value; chips(); lista(); };
    if($("cd-chips")) $("cd-chips").onclick = function(e){ var b = e.target.closest(".cd-chp"); if(!b) return; st.tp = b.getAttribute("data-tp"); if($("cd-tp")) $("cd-tp").value = st.tp; chips(); lista(); };
    lista();
    $("cd-lista").onclick = function(e){ var tr = e.target.closest("tr[data-id]"); if(tr) form(ent, tr.getAttribute("data-id")); };
    $("cd-lista").onkeydown = function(e){ if(e.key === "Enter"){ var tr = e.target.closest("tr[data-id]"); if(tr) form(ent, tr.getAttribute("data-id")); } };
    if($("cd-new")) $("cd-new").onclick = function(){ form(ent, ""); };
  }
  /* Portos: a aba PORTOS pode ter milhares de linhas, então a tela nunca carrega todos: o servidor devolve 50 por vez (ordem alfabética)
     e faz a busca (nome, país ou UN/LOCODE), os filtros (país, situação, letra) e a página. O estado dos filtros fica em st.pf. */
  var PT = {t:0, n:0};
  function portosArgs(){ var f = st.pf = st.pf || {pais:"", letra:"", fil:"", pag:1}; return {q:st.busca || "", pais:f.pais, letra:f.letra, fil:f.fil, pag:f.pag}; }
  function portosDesenha(){
    var j = st.cache.portos, f = st.pf = st.pf || {pais:"", letra:"", fil:"", pag:1};
    el.in.innerHTML = '<div class="cd-top"><input class="q" id="cd-q" type="search" placeholder="Buscar porto, país ou UN/LOCODE…" aria-label="Buscar" autocomplete="off" value="'+esc(st.busca)+'">'+
      '<select class="cd-tp" id="cd-pais" aria-label="Filtrar por país"></select>'+
      '<select class="cd-tp cd-fil" id="cd-fil" aria-label="Filtrar por situação"><option value="">Qualquer situação</option><option value="ativo">Só ativos</option><option value="inativo">Só inativos</option><option value="sempais">Sem país</option><option value="semloc">Sem UN/LOCODE</option></select>'+
      (j.podeEditar ? '<button class="btn pri" type="button" id="cd-new">+ Novo porto</button>' : "")+'</div>'+
      '<div class="cd-meta"><span class="n" id="cd-n"></span><details class="cd-help"><summary>Como funciona</summary><p>Lista fechada usada em Origem/Destino, Porto anterior e Próximo porto. O país é obrigatório (a navegação — cabotagem, Mercosul ou longo curso — depende dele) e o UN/LOCODE tem 5 letras. O nome não muda depois de criado, porque o histórico usa o nome. Portos não são apagados: desmarque “Cadastro ativo” para tirar da lista. Para cadastrar muitos de uma vez, cole as linhas na aba PORTOS da planilha (Porto, País, UN/LOCODE, Ativo).</p></details></div>'+
      '<div class="cd-az" id="cd-az" role="group" aria-label="Filtrar pela letra inicial"></div><div id="cd-lista"></div><div class="cd-pag" id="cd-pag"></div>';
    var q = $("cd-q"); $("cd-fil").value = f.fil;
    function tabela(){
      var jj = st.cache.portos, e2 = jj.extra || {}, its = jj.itens || [], ini = ((e2.pag || 1) - 1) * (e2.limite || 50);
      /* contador */
      var nTxt = e2.achados != null ? e2.achados.toLocaleString("pt-BR") + (e2.achados === 1 ? " porto" : " portos") : its.length + " portos";
      if(e2.total != null && e2.achados !== e2.total) nTxt += " de " + e2.total.toLocaleString("pt-BR");
      if(e2.sempais) nTxt += " · " + e2.sempais.toLocaleString("pt-BR") + " sem país";
      $("cd-n").textContent = nTxt;
      /* seletor de país (com a contagem de cada um) */
      var ps = e2.paises || [], sel = f.pais, achou = ps.some(function(x){ return x.p === sel; });
      $("cd-pais").innerHTML = '<option value="">Todos os países</option>'+(sel && !achou ? '<option value="'+esc(sel)+'" selected>'+esc(sel)+' (0)</option>' : "")+ps.map(function(x){ return '<option value="'+esc(x.p)+'"'+(x.p === sel ? " selected" : "")+'>'+esc(x.p)+' ('+x.n+')</option>'; }).join("");
      /* barra A–Z */
      var L = e2.letras || {}, ab = ["#"].concat("ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""));
      $("cd-az").innerHTML = '<button type="button" class="cd-l" data-l="" aria-pressed="'+(!f.letra ? "true" : "false")+'">Todas</button>'+ab.map(function(l){ return '<button type="button" class="cd-l" data-l="'+l+'" aria-pressed="'+(f.letra === l ? "true" : "false")+'"'+(!L[l] && f.letra !== l ? " disabled" : "")+'>'+l+'</button>'; }).join("");
      /* tabela */
      $("cd-lista").innerHTML = !its.length ? '<div class="cd-vazio"><b>'+(e2.total ? "Nada encontrado" : "Nenhum porto cadastrado ainda")+'</b>'+(e2.total ? "Tente outra parte do nome, ou limpe os filtros." : "Use “+ Novo porto” ou cole os portos na aba PORTOS da planilha.")+'</div>' :
        '<table class="cd-tbl cd-portos"><thead><tr><th>Porto</th><th>País</th><th>UN/LOCODE</th><th>Situação</th></tr></thead><tbody>'+its.map(function(o){
          var fl = o.pais && typeof bandeiraHtml === "function" ? bandeiraHtml(o.pais) : "";
          return '<tr tabindex="0" data-id="'+esc(o.id)+'"'+(o.ativo === "nao" ? ' class="off"' : "")+'><td class="nm">'+esc(o.nome)+'</td><td data-l="País">'+(o.pais ? '<span class="cd-pa">'+fl+esc(o.pais)+'</span>' : '<span class="cd-chip warn">Sem país</span>')+'</td><td data-l="UN/LOCODE">'+(o.locode ? '<code class="cd-loc">'+esc(o.locode)+'</code>' : '<span class="cd-nada">—</span>')+'</td><td data-l="Situação"><span class="cd-chip'+(o.ativo === "nao" ? " off" : " ok")+'">'+(o.ativo === "nao" ? "Inativo" : "Ativo")+'</span></td></tr>';
        }).join("")+'</tbody></table>';
      /* paginação */
      var pg = e2.paginas || 1, at = e2.pag || 1;
      $("cd-pag").innerHTML = its.length && pg > 1 ? '<button type="button" class="btn" data-p="'+(at - 1)+'"'+(at <= 1 ? " disabled" : "")+'>‹ Anterior</button><span class="cd-pn">'+(ini + 1).toLocaleString("pt-BR")+'–'+(ini + its.length).toLocaleString("pt-BR")+' de '+e2.achados.toLocaleString("pt-BR")+' · página '+at+' de '+pg+'</span><button type="button" class="btn" data-p="'+(at + 1)+'"'+(at >= pg ? " disabled" : "")+'>Próxima ›</button>' : "";
    }
    function buscar(espera){
      clearTimeout(PT.t); var n = ++PT.n;
      PT.t = setTimeout(function(){
        post(Object.assign({acao:"cad_lista", ent:"portos"}, portosArgs())).then(function(r){ if(n !== PT.n || st.item !== "portos") return; st.cache.portos = r; var e = r.extra || {}; if(e.f) f.pag = e.f.pag; tabela(); }, function(e){ if(st.item === "portos") toast(e.message, true); });
      }, espera);
    }
    q.oninput = function(){ st.busca = q.value; f.pag = 1; buscar(300); };
    $("cd-pais").onchange = function(){ f.pais = this.value; f.pag = 1; buscar(0); };
    $("cd-fil").onchange = function(){ f.fil = this.value; f.pag = 1; buscar(0); };
    $("cd-az").onclick = function(e){ var b = e.target.closest("[data-l]"); if(!b || b.disabled) return; f.letra = b.getAttribute("data-l"); f.pag = 1; buscar(0); };
    $("cd-pag").onclick = function(e){ var b = e.target.closest("[data-p]"); if(!b || b.disabled) return; f.pag = +b.getAttribute("data-p"); buscar(0); window.scrollTo && $("cd-az").scrollIntoView({block:"start", behavior:"smooth"}); };
    tabela();
    var ef = (j.extra || {}).f, a = portosArgs();
    if(!ef || ef.q !== a.q || ef.pais !== a.pais || ef.letra !== a.letra || ef.fil !== a.fil || ef.pag !== a.pag) buscar(0);   /* voltou do formulário (a lista vem sem filtros): refaz os filtros que estavam na tela */
    $("cd-lista").onclick = function(e){ var tr = e.target.closest("tr[data-id]"); if(tr) form("portos", tr.getAttribute("data-id")); };
    $("cd-lista").onkeydown = function(e){ if(e.key === "Enter"){ var tr = e.target.closest("tr[data-id]"); if(tr) form("portos", tr.getAttribute("data-id")); } };
    if($("cd-new")) $("cd-new").onclick = function(){ form("portos", ""); };
  }
  /* Países: a lista padrão do sistema (js/paises.js, só consulta) + os países cadastrados à parte (CAD_PAISES), que podem ser criados e editados aqui.
     Os cadastrados entram na lista do sistema todo: bandeira, campo de país da embarcação e tipo de navegação. */
  function paisesTela(){
    var x = sec("cadastros"); titulo("Cadastros · " + itemNome(x, "paises"), true);
    el.in.innerHTML = '<div class="cd-vazio">Carregando…</div>';
    post({acao:"cad_lista", ent:"paises"}).then(function(j){ if(st.item !== "paises") return; st.cache.paises = j; paisesAplicarDe(j); cadTela("paises"); },
      function(e){ if(st.item === "paises") el.in.innerHTML = '<div class="cd-vazio"><b>Não foi possível abrir</b>'+esc(e.message)+'</div>'; });
  }
  function paisesAplicarDe(j){ if(typeof paisesAplicar === "function") paisesAplicar((j.itens || []).filter(function(o){ return o.ativo !== "nao"; }).map(function(o){ return {nome:o.nome, a2:o.a2, a3:o.a3, nac:o.nac}; })); }
  function paisesDesenha(){
    var j = st.cache.paises, base = PAISES_BASE.slice(), extras = j.itens || [];
    el.in.innerHTML = '<div class="cd-top"><input class="q" id="cd-q" type="search" placeholder="Buscar país, sigla ou nacionalidade…" aria-label="Buscar" autocomplete="off" value="'+esc(st.busca)+'"><span class="n" id="cd-n"></span>'+(j.podeEditar ? '<button class="btn pri" type="button" id="cd-new">+ Novo país</button>' : "")+'</div>'+
      '<p class="cd-note">Esta é a lista de países usada nas bandeiras e na navegação: Brasil é cabotagem; Argentina, Uruguai, Paraguai e Bolívia são Mercosul; os demais são longo curso. A lista padrão do sistema é fixa. Se faltar algum país, use “+ Novo país”: informe a sigla de 2 letras (ISO) para aparecer a bandeira. Os países cadastrados por você ficam com a marca “Cadastrado” e podem ser editados.</p><div id="cd-lista"></div>';
    var q = $("cd-q");
    function desenha(){
      st.busca = q.value; var t = norm2(q.value);
      var todos = extras.map(function(o){ return {pais:o.nome, a2:o.a2, a3:o.a3, nome:o.nac || "", svg:BANDEIRA_URL + o.a2 + ".svg", id:o.id, off:o.ativo === "nao"}; })
        .concat(base.map(function(p){ return {pais:p.pais, a2:p.a2, a3:p.a3, nome:p.nome, svg:p.svg}; }))
        .sort(function(a, b){ return a.pais.localeCompare(b.pais, "pt-BR"); });
      var its = todos.filter(function(p){ return !t || norm2([p.pais, p.a2, p.a3, p.nome].join(" ")).indexOf(t) >= 0; });
      $("cd-n").textContent = its.length + (its.length === 1 ? " país" : " países");
      $("cd-lista").innerHTML = !its.length ? '<div class="cd-vazio"><b>Nada encontrado</b>Se o país não está na lista, use “+ Novo país”.</div>' :
        '<table class="cd-tbl"><thead><tr><th>País</th><th>Sigla (2)</th><th>Sigla (3)</th><th>Nacionalidade</th><th>Navegação</th><th>Origem</th></tr></thead><tbody>'+its.map(function(p){
          var nv = navegacaoDe(p.pais);
          return '<tr'+(p.id ? ' tabindex="0" data-id="'+esc(p.id)+'"' : ' class="ro"')+(p.off ? ' class="off"' : "")+'><td class="nm"><img class="flag" src="'+esc(p.svg)+'" alt="" width="20" height="15" loading="lazy" onerror="this.remove()"> '+esc(p.pais)+'</td><td data-l="Sigla (2)">'+esc(String(p.a2).toUpperCase())+'</td><td data-l="Sigla (3)">'+esc(p.a3 || "")+'</td><td data-l="Nacionalidade">'+esc(p.nome)+'</td><td data-l="Navegação">'+esc(nv ? nv.nome : "")+'</td><td data-l="Origem">'+(p.id ? '<span class="cd-bd'+(p.off ? " off" : "")+'">'+(p.off ? "Cadastrado · inativo" : "Cadastrado")+'</span>' : "Padrão")+'</td></tr>';
        }).join("")+'</tbody></table>';
    }
    q.oninput = desenha; desenha();
    $("cd-lista").onclick = function(e){ var tr = e.target.closest("tr[data-id]"); if(tr) form("paises", tr.getAttribute("data-id")); };
    $("cd-lista").onkeydown = function(e){ if(e.key === "Enter"){ var tr = e.target.closest("tr[data-id]"); if(tr) form("paises", tr.getAttribute("data-id")); } };
    if($("cd-new")) $("cd-new").onclick = function(){ form("paises", ""); };
  }
  function norm2(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
  function nomeEmb(sg){ var m = EMBS.filter(function(x){ return x[1] === sg; })[0]; return m ? m[0] : sg; }
  function fmtNcm(c){ return c.length >= 6 ? c.slice(0, 4) + "." + c.slice(4, 6) + (c.length > 6 ? "." + c.slice(6) : "") : c; }   /* 17011400 -> 1701.14.00 · 283620 -> 2836.20 · 1701 -> 1701 */
  function codigos(v){ return String(v == null ? "" : v).split(/[\s,;]+/).map(function(x){ return x.replace(/\D/g, ""); }).filter(function(x, i, a){ return x && a.indexOf(x) === i; }); }

  /* ---------- formulário de Produtos: igual ao da janela da embarcação (NCM da Receita, grupo em lista) ---------- */
  function formProduto(ent, id){
    var j = st.cache[ent], d = j.def, rec = id ? j.itens.filter(function(o){ return o.id === id; })[0] : null;
    if(id && !rec) return;
    var ro = !j.podeEditar, r0 = rec || {nome:"", grupo:"", ncm:"", ativo:"sim"}, ncms = codigos(r0.ncm);
    var mapa = {}, outros = {}, exatos = {}, grupos = {};
    j.itens.forEach(function(o){
      var c = codigos(o.ncm); if(c.length) mapa[o.nome] = c; if(o.grupo) grupos[o.grupo] = 1;
      if(rec && o.id === rec.id) return;
      if(c.length) outros[o.nome] = c; c.forEach(function(x){ if(x.length === 8) exatos[x] = o.nome; });
    });
    var gl = Object.keys(grupos).sort(), gAtual = r0.grupo || "";
    var gp = '<option value="">Sem grupo</option>' + gl.map(function(g){ return '<option value="'+esc(g)+'"'+(g === gAtual ? " selected" : "")+'>'+esc(g)+'</option>'; }).join("") + (ro ? "" : '<option value="__novo">+ Novo grupo…</option>');
    var dg = dlg('<h2>'+(rec ? "Editar" : "Novo")+' produto</h2><div class="fg">'+
      '<label class="w"><span>Nome curto <small>(é o que o público vê)</small>'+(rec ? "" : " *")+'</span><input data-k="nome" maxlength="40" autocomplete="off" placeholder="Ex.: Sulfato de amônio" value="'+esc(r0.nome)+'"'+(ro || rec ? " disabled" : "")+'></label>'+
      (rec ? '<small class="pr-dica">O nome não pode ser trocado: o histórico das embarcações usa o nome.</small>' : '<small class="pr-dica">Um produto de cada vez. Sem sacos, granel ou big bag no nome.</small>')+
      '<label class="w"><span>Grupo <small>(opcional)</small></span><select id="pr-g"'+(ro ? " disabled" : "")+'>'+gp+'</select></label>'+
      '<label class="w" id="pr-gn" hidden><span>Nome do novo grupo</span><input id="pr-gni" maxlength="40" autocomplete="off" placeholder="Ex.: FERTILIZANTE"></label>'+
      '<div class="pr-w ncm-w"><span class="ncm-lab">NCM <small>(Receita Federal'+(rec ? "" : " · pelo menos um")+')</small></span><div class="pr-chips" id="pr-chips"></div>'+
      (ro ? "" : '<input class="ncm-in" id="pr-q" autocomplete="off" maxlength="60" placeholder="Digite o nome ou o código. Ex.: açúcar, 1701"><div class="ncm-res" id="pr-res" hidden></div>')+'</div>'+
      (rec ? '<label class="w cd-chk"><input type="checkbox" data-k="ativo"'+(r0.ativo === "nao" ? "" : " checked")+(ro ? " disabled" : "")+'><span>Cadastro ativo <small style="font-weight:500">(desmarque para tirar das listas sem apagar)</small></span></label>' : "")+
      '</div><div class="msg" id="cd-msg"></div><div class="btns"><button class="btn" data-x type="button">'+(ro ? "Fechar" : "Cancelar")+'</button>'+(ro ? "" : '<button class="btn pri" type="button" id="cd-ok">Salvar</button>')+'</div>');
    var nomeIn = dg.querySelector('[data-k="nome"]'), q = dg.querySelector("#pr-q"), res = dg.querySelector("#pr-res"), chips = dg.querySelector("#pr-chips");
    function chip(c){
      var carregada = NCM.pronto(), it = c.length === 8 && carregada ? NCM.item(c) : null, txt = "";
      if(c.length === 8) txt = it ? NCM.rotulo(it) : (carregada ? "" : "…");
      else txt = "Grupo: todos os NCM que começam com " + c + (carregada ? " ("+NCM.buscar(c, {max:1}).total+")" : "");
      var ver = c.length < 8 && carregada ? '<button type="button" class="ncm-x" data-ver="'+c+'">'+(abertos[c] ? "Ocultar" : "Ver")+'</button>' : "";
      var lista = "";
      if(abertos[c] && carregada) lista = '<div class="ncm-res" style="display:block;max-height:220px;overflow:auto">'+NCM.buscar(c, {max:500}).itens.map(function(it){ return '<div class="ncm-op off" style="cursor:default"><b>'+esc(NCM.fmt(it.c))+'</b><span>'+esc(NCM.rotulo(it))+'</span></div>'; }).join("")+'</div>';
      return '<div class="ncm-chip"><b>'+esc(fmtNcm(c))+'</b><span>'+esc(txt)+'</span>'+ver+(ro ? "" : '<button type="button" class="ncm-x" data-rm="'+c+'">Remover</button>')+'</div>'+lista;
    }
    var abertos = {};
    function desenha(){ chips.innerHTML = ncms.length ? ncms.map(chip).join("") + (ncms.some(function(c){ return c.length < 8; }) ? '<div class="ncm-msg">O público vê só o nome do produto. Cada embarcação guarda o NCM exato de 8 dígitos. Para um nome mais específico (ex.: só querosene de aviação), cadastre outro produto com aquele NCM de 8 dígitos: o mais específico vence.</div>' : "") : '<div class="ncm-msg">Nenhum NCM ainda.</div>'; }
    desenha();
    if(ncms.length) NCM.carregar().then(function(){ if(document.body.contains(dg)) desenha(); }, function(){});
    function mostra(){
      var t = q.value.trim(); if(!t){ res.hidden = true; res.innerHTML = ""; return; }
      res.hidden = false; res.innerHTML = '<div class="ncm-msg">Carregando a tabela da Receita Federal…</div>';
      NCM.carregar().then(function(){
        if(q.value.trim() !== t) return;
        var r = NCM.buscar(t, {mapa:mapa, max:30}), itens = r.itens;
        function coberto(it){ return ncms.filter(function(c){ return it.c.indexOf(c) === 0; })[0] || ""; }   /* já neste produto: aparece marcado, não some */
        res.innerHTML = itens.length ? itens.map(function(it){
          var cob = coberto(it), exato = exatos[it.c], dono = exato || cob ? "" : NCM.produtoDe(it.c, outros);   /* exato = ocupado; dono = só um começo de código de outro produto (o mais específico vence) */
          return '<button type="button" class="ncm-op'+(exato || cob ? " off" : "")+'" data-ok="'+it.c+'"'+(exato || cob ? " disabled" : "")+'><b>'+esc(NCM.fmt(it.c))+'</b>'+(cob ? '<em class="in">já incluído neste produto ('+esc(fmtNcm(cob))+')</em>' : exato ? '<em>já é de '+esc(exato)+'</em>' : dono ? '<em class="in">dentro de '+esc(dono)+'</em>' : "")+'<span>'+esc(NCM.rotulo(it))+'</span><small>'+esc(NCM.posicao(it))+'</small></button>';
        }).join("") + (r.total > r.itens.length ? '<div class="ncm-msg">Mostrando '+r.itens.length+' de '+r.total+'. Escreva mais para filtrar.</div>' : "") : '<div class="ncm-msg">Nada encontrado. Tente outra palavra ou o código (ex.: 1701).</div>';
      }, function(){ res.innerHTML = '<div class="ncm-msg">Não consegui carregar a tabela de NCM agora. Tente de novo em instantes.</div>'; });
    }
    if(q){
      q.oninput = mostra;
      res.addEventListener("mousedown", function(e){ e.preventDefault(); });
      res.onclick = function(e){
        var b = e.target.closest("[data-ok]"); if(!b || b.disabled) return;
        var c = b.getAttribute("data-ok"); ncms.push(c);
        if(!rec && !nomeIn.value.trim()) nomeIn.value = NCM.sugestaoNome(NCM.item(c));   /* nome sugerido a partir do NCM; dá para trocar */
        q.value = ""; res.hidden = true; res.innerHTML = ""; desenha(); q.focus();
      };
      chips.onclick = function(e){ var v = e.target.closest("[data-ver]"); if(v){ var k = v.getAttribute("data-ver"); abertos[k] = !abertos[k]; desenha(); return; } var b = e.target.closest("[data-rm]"); if(!b) return; var c = b.getAttribute("data-rm"); ncms = ncms.filter(function(x){ return x !== c; }); desenha(); };
    }
    var sg = dg.querySelector("#pr-g"), gn = dg.querySelector("#pr-gn");
    sg.onchange = function(){ gn.hidden = sg.value !== "__novo"; if(!gn.hidden) dg.querySelector("#pr-gni").focus(); };
    function fim(r){ st.cache[ent] = r; if(r.produtos && typeof catalogoAplicar === "function") catalogoAplicar(r.produtos); if(r.portos && typeof catalogoPortosAplicar === "function") catalogoPortosAplicar(r.portos); if(ent === "paises") paisesAplicarDe(r); dg.close(); if(st.item === ent) cadTela(ent); }
    if($("cd-ok")) $("cd-ok").onclick = function(){
      var g = sg.value === "__novo" ? dg.querySelector("#pr-gni").value.trim() : sg.value;
      var o = {nome:nomeIn.value.trim(), grupo:g, ncm:ncms.join(", ")};
      if(rec){ o.id = rec.id; o.ativo = dg.querySelector('[data-k="ativo"]').checked ? "sim" : "nao"; }
      if(!o.nome){ say("cd-msg", "Preencha o nome do produto.", true); nomeIn.focus(); return; }
      if(!rec && !ncms.length){ say("cd-msg", "Escolha pelo menos um NCM: produto novo só nasce de um NCM da Receita Federal.", true); q.focus(); return; }
      if(sg.value === "__novo" && !g){ say("cd-msg", "Escreva o nome do novo grupo ou escolha “Sem grupo”.", true); return; }
      $("cd-ok").disabled = true; say("cd-msg", "Salvando…");
      post({acao:"cad_salvar", ent:ent, registro:o}).then(function(r){ fim(r); toast("Salvo."); if(window.opqInvalida) opqInvalida(); }, function(e){ $("cd-ok").disabled = false; say("cd-msg", e.message, true); });
    };
    if(!rec && !ro && nomeIn && window.matchMedia("(min-width:861px)").matches) (q || nomeIn).focus();
  }
  /* sugestão de nome curto: tira "LTDA/S.A./EIRELI" e "SERVIÇOS PORTUÁRIOS" do fim (BROOKFIELD SERVIÇOS PORTUÁRIOS LTDA -> BROOKFIELD) */
  function sugCurto(nome){
    var w = String(nome || "").trim().toUpperCase().replace(/[.,]/g, " ").split(/\s+/).filter(Boolean), N = function(x){ return opqNorm(x); },
        FIM = /^(ltda|eireli|sa|me|epp|cia|s|a)$/, FRASE = /^(servicos portuarios|operacoes portuarias|operador portuario|operadora portuaria)$/, mudou = true;
    while(mudou && w.length > 1){
      mudou = false;
      if(FIM.test(N(w[w.length - 1]))){ w.pop(); mudou = true; }
      else if(w.length > 2 && FRASE.test(N(w[w.length - 2]) + " " + N(w[w.length - 1]))){ w.length -= 2; mudou = true; }
    }
    var r = w.join(" "); return r.length > 30 ? r.slice(0, 30).replace(/\s+\S*$/, "") || r.slice(0, 30) : r;
  }
  /* ---------- Cais: berços do cais + cabeços na ordem do cais + defensas (fixa ou móvel, e onde estão) ---------- */
  function caisWidgets(dg, r0, ro, caisTodos, cols){
    var CAB = [], DEF = [], seen = {};
    String(r0.cabecos || "").split(/[\s,;]+/).forEach(function(x){ if(/^\d+$/.test(x) && +x > 0 && !seen[+x]){ seen[+x] = 1; CAB.push(String(+x)); } });
    try{ var a0 = JSON.parse(r0.defensas || "[]"); if(Array.isArray(a0)) DEF = a0.map(function(x){ return {t:String(x.t || ""), c:x.c === "M" ? "M" : "F", p:String(x.p || ""), o:String(x.o || "")}; }); }catch(e){}
    var BER = [], bb = dg.querySelector('[data-bw="bercos"]');
    String(r0.bercos || "").split(/[\s,;]+/).forEach(function(x){ if(x && BER.indexOf(x) < 0) BER.push(x); });
    var bc = dg.querySelector('[data-bw="cabecos"]'), bd = dg.querySelector('[data-bw="defensas"]'), msg = function(t){ say("cd-msg", t || "", !!t); };
    var col = function(k){ return (cols || []).filter(function(c){ return c.k === k; })[0] || {}; };
    var DOP = col("defensas").op || [], MOP = col("cabmod").op || [], cabmod = r0.cabmod || "";   /* só o que está em Cadastros > Equipamentos */
    function opts(lista, v, vazio){
      return '<option value="">'+vazio+'</option>'+(v && lista.indexOf(v) < 0 ? '<option value="'+esc(v)+'" selected>'+esc(v)+' (fora do cadastro)</option>' : "")+lista.map(function(n){ return '<option value="'+esc(n)+'"'+(n === v ? " selected" : "")+'>'+esc(n)+'</option>'; }).join("");
    }
    function chip(txt, i, total, p, nome){
      return '<span class="ber-r"><b>'+esc(txt)+'</b>'+(ro ? "" : '<button type="button" data-'+p+'u="'+i+'" aria-label="Mover '+esc(nome)+' para antes"'+(i ? "" : " disabled")+'>‹</button><button type="button" data-'+p+'d="'+i+'" aria-label="Mover '+esc(nome)+' para depois"'+(i < total - 1 ? "" : " disabled")+'>›</button><button type="button" class="x" data-'+p+'x="'+i+'" aria-label="Remover '+esc(nome)+'">✕</button>')+'</span>';
    }
    var VOC = String(r0.vocacao || "").split(";").map(function(x){ return x.trim(); }).filter(Boolean), VOP = col("vocacao").op || [], bv = dg.querySelector('[data-bw="prods"]');
    function pintaVoc(){
      var livres = VOP.filter(function(n){ return VOC.indexOf(n) < 0; });
      var h = VOC.length ? '<div class="ber-l">'+VOC.map(function(n, i){ return '<span class="ber-r"><b>'+esc(n)+(VOP.indexOf(n) < 0 ? " (fora do cadastro)" : "")+'</b>'+(ro ? "" : '<button type="button" class="x" data-vx="'+i+'" aria-label="Remover '+esc(n)+'">✕</button>')+'</span>'; }).join("")+'</div>' : '<div class="ber-v">Nenhum produto selecionado.</div>';
      bv.innerHTML = '<div class="ber-t">Vocação principal <small>produtos do cais</small></div>'+h+(ro ? "" : VOP.length ? '<select id="vc-add" aria-label="Adicionar produto"'+(livres.length ? "" : " disabled")+'>'+opts(livres, "", "+ Adicionar produto")+'</select>' : '<div class="ber-h">Cadastre antes em Cadastros &gt; Produtos.</div>');
    }
    if(bv){
      pintaVoc();
      bv.onchange = function(e){ if(e.target.id === "vc-add" && e.target.value){ VOC.push(e.target.value); pintaVoc(); } };
      bv.onclick = function(e){ var b = e.target.closest("[data-vx]"); if(b){ VOC.splice(+b.getAttribute("data-vx"), 1); pintaVoc(); } };
    }
    var BOP = col("bercos").op || [];
    var donos = {};   /* berço -> cais a que já pertence (os outros cais); um berço só pode estar em um cais */
    (caisTodos || []).forEach(function(o){ if(r0.id && o.id === r0.id) return; String(o.bercos || "").split(/[\s,;]+/).forEach(function(x){ if(x) donos[x] = o.nome; }); });
    function bercosLivres(){ return BOP.filter(function(n){ return BER.indexOf(n) < 0 && !donos[n]; }); }
    function pintaBer(){
      var h = BER.length ? '<div class="ber-l">'+BER.map(function(b, i){ return chip(b, i, BER.length, "b", "berço " + b); }).join("")+'</div>' : '<div class="ber-v">Nenhum berço neste cais ainda.</div>';
      bb.innerHTML = '<div class="ber-t">Berços <small>do cais, na ordem em que ficam</small></div>'+h+(ro ? "" : BOP.length ? '<select id="bb-add" aria-label="Adicionar berço"'+(bercosLivres().length ? "" : " disabled")+'>'+opts(bercosLivres(), "", "+ Adicionar berço")+'</select><div class="ber-h">Cada berço pertence a um cais só.</div>' : '<div class="ber-h">Cadastre antes em Cadastros &gt; Berços.</div>');
    }
    /* Trechos de cais: um cais pode ter vários (no Editor do mapa, cada trecho é uma linha desenhada). Cada trecho = nome + berços DESTE cais; cada berço fica em um trecho só. */
    var TRE = [], bt = dg.querySelector('[data-bw="trechos"]');
    try{ var t0 = JSON.parse(r0.trechos || "[]"); if(Array.isArray(t0)) TRE = t0.map(function(x){ return {n:String(x.n || ""), b:(x.b || []).map(String)}; }); }catch(e){}
    function treSoltos(){ return BER.filter(function(n){ return !TRE.some(function(t){ return t.b.indexOf(n) >= 0; }); }); }
    function pintaTre(){
      if(!bt) return;
      var soltos = treSoltos();
      var h = TRE.length ? TRE.map(function(t, i){
        var chips = t.b.length ? t.b.map(function(n, j){
          return '<span class="ber-r"><b>'+esc(n)+'</b>'+(ro ? "" : '<button type="button" data-tbu="'+i+':'+j+'" aria-label="Mover berço '+esc(n)+' para antes"'+(j ? "" : " disabled")+'>‹</button><button type="button" data-tbd="'+i+':'+j+'" aria-label="Mover berço '+esc(n)+' para depois"'+(j < t.b.length - 1 ? "" : " disabled")+'>›</button><button type="button" class="x" data-tbx="'+i+':'+j+'" aria-label="Tirar berço '+esc(n)+' do trecho">✕</button>')+'</span>';
        }).join("") : '<span class="ber-v">Nenhum berço neste trecho.</span>';
        return '<div class="tre-c"><div class="tre-h"><input class="tre-n" data-ti="'+i+'" maxlength="40" placeholder="Nome do trecho (ex.: Trecho A)" aria-label="Nome do trecho '+(i + 1)+'" value="'+esc(t.n)+'"'+(ro ? " disabled" : "")+' autocomplete="off">'+(ro ? "" : '<button type="button" class="x" data-tx="'+i+'" aria-label="Remover trecho '+esc(t.n || String(i + 1))+'">✕</button>')+'</div><div class="ber-l">'+chips+'</div>'+
          (ro ? "" : '<select class="tre-add" data-ti="'+i+'" aria-label="Adicionar berço ao trecho"'+(soltos.length ? "" : " disabled")+'>'+opts(soltos, "", "+ Adicionar berço ao trecho")+'</select>')+'</div>';
      }).join("") : '<div class="ber-v">Nenhum trecho: o cais vale como um trecho único, com todos os berços.</div>';
      bt.innerHTML = '<div class="ber-t">Trechos de cais <small>'+(TRE.length ? TRE.length + (TRE.length === 1 ? " trecho" : " trechos") : "")+'</small></div>'+h+
        (TRE.length && soltos.length ? '<div class="ber-h tre-av">Berços sem trecho (não aparecem no mapa): '+soltos.map(esc).join(", ")+'.</div>' : "")+
        (ro ? "" : '<button type="button" class="btn ber-nova" id="tr-ad"'+(BER.length ? "" : " disabled")+'>+ Adicionar trecho</button><div class="ber-h">'+(BER.length ? "Use quando o cais tem partes separadas no mapa (cada trecho é desenhado como uma linha no Editor do mapa)." : "Adicione antes os berços do cais.")+'</div>');
    }
    function opcoes(){   /* posições possíveis, na ordem em que aparecem no cais */
      var L = []; if(!CAB.length) return L;
      L.push({v:"<" + CAB[0], t:"Antes do cabeço " + CAB[0]});
      CAB.forEach(function(c, i){ L.push({v:c, t:"Junto ao cabeço " + c}); if(i < CAB.length - 1) L.push({v:c + "-" + CAB[i + 1], t:"Entre os cabeços " + c + " e " + CAB[i + 1]}); });
      L.push({v:">" + CAB[CAB.length - 1], t:"Depois do cabeço " + CAB[CAB.length - 1]});
      return L;
    }
    function rotPos(p){ var o = opcoes().filter(function(x){ return x.v === p; })[0]; return o ? o.t : ""; }
    function usaCabeco(c){ return DEF.filter(function(d){ return (d.p.match(/\d+/g) || []).indexOf(c) >= 0; }); }
    function pintaCab(){
      var h = CAB.length ? '<div class="ber-l">'+CAB.map(function(c, i){ return chip(c, i, CAB.length, "c", "cabeço " + c); }).join("")+'</div>' : '<div class="ber-v">Nenhum cabeço cadastrado ainda.</div>';
      var mod = '<label class="ber-mod"><span>Modelo de cabeço</span><select id="bc-mod"'+(ro ? " disabled" : "")+'>'+opts(MOP, cabmod, "—")+'</select>'+(MOP.length || ro ? "" : '<small>Nenhum ainda: cadastre em Equipamentos, tipo “Cabeço de amarração”.</small>')+'</label>';
      bc.innerHTML = '<div class="ber-t">Cabeços <small>na ordem em que ficam no cais</small></div>'+mod+h+(ro ? "" : '<div class="ber-add"><input id="bc-in" inputmode="numeric" placeholder="Número ou faixa: 7  ou  1-12" autocomplete="off" aria-label="Cabeço a adicionar"><button type="button" class="btn" id="bc-ad">Adicionar</button></div>');
    }
    function pintaDef(){
      var op = opcoes(), fx = DEF.filter(function(d){ return d.c === "F"; }).length, mv = DEF.length - fx;
      var h = DEF.length ? DEF.map(function(d, i){
        var sel = '<option value="">'+(CAB.length ? "Posição" : "Cadastre os cabeços primeiro")+'</option>'+op.map(function(o){ return '<option value="'+esc(o.v)+'"'+(o.v === d.p ? " selected" : "")+'>'+esc(o.t)+'</option>'; }).join("")+(d.p && !rotPos(d.p) ? '<option value="'+esc(d.p)+'" selected>Posição antiga ('+esc(d.p)+')</option>' : "");
        var dis = ro ? " disabled" : "";
        return '<div class="ber-d"><select class="df-t" data-i="'+i+'" aria-label="Defensa"'+dis+'>'+opts(DOP.map(function(x){ return x.n; }), d.t, "Escolha a defensa")+'</select>'+
          '<select class="df-p" data-i="'+i+'" aria-label="Posição"'+(ro || !CAB.length ? " disabled" : "")+'>'+sel+'</select>'+
          '<input class="df-o" data-i="'+i+'" maxlength="120" placeholder="Observação (opcional)" aria-label="Observação" value="'+esc(d.o)+'"'+dis+' autocomplete="off">'+
          (ro ? "" : '<button type="button" class="x" data-dx="'+i+'" aria-label="Remover defensa">✕</button>')+'</div>';
      }).join("") : '<div class="ber-v">Nenhuma defensa neste cais ainda.</div>';
      bd.innerHTML = '<div class="ber-t">Defensas <small>'+(DEF.length ? fx + (fx === 1 ? " fixa" : " fixas") + " · " + mv + (mv === 1 ? " móvel" : " móveis") : "")+'</small></div>'+h+(ro ? "" : DOP.length ? '<button type="button" class="btn ber-nova" id="df-ad">+ Adicionar defensa</button>' : '<div class="ber-h">Para adicionar, cadastre antes em Equipamentos, tipo “Defensa fixa” ou “Defensa móvel”.</div>');
    }
    function ordenaDef(){   /* defensas na ordem do cais; sem posição, no fim */
      var ord = {}; opcoes().forEach(function(o, k){ ord[o.v] = k; });
      DEF = DEF.map(function(d, k){ return {d:d, k:k, r:ord[d.p] == null ? 9999 : ord[d.p]}; }).sort(function(a, b){ return a.r - b.r || a.k - b.k; }).map(function(x){ return x.d; });
    }
    ordenaDef(); pintaBer(); pintaTre(); pintaCab(); pintaDef();
    if(ro) return {ler:function(){ return {}; }, valida:function(){ return ""; }};
    bb.onchange = function(e){
      var n = e.target.value; if(e.target.id !== "bb-add" || !n) return;
      if(BER.length >= 40){ msg("O máximo é 40 berços por cais."); return; }
      BER.push(n); msg(""); pintaBer();
    };
    bb.onclick = function(e){
      var b = e.target.closest("button"); if(!b) return;
      var i;
      if(b.hasAttribute("data-bu") || b.hasAttribute("data-bd")){ i = +(b.getAttribute("data-bu") != null ? b.getAttribute("data-bu") : b.getAttribute("data-bd")); var j2 = b.hasAttribute("data-bu") ? i - 1 : i + 1; if(j2 >= 0 && j2 < BER.length){ var t2 = BER[i]; BER[i] = BER[j2]; BER[j2] = t2; msg(""); pintaBer(); } return; }
      if(b.hasAttribute("data-bx")){ BER.splice(+b.getAttribute("data-bx"), 1); TRE.forEach(function(t){ t.b = t.b.filter(function(n){ return BER.indexOf(n) >= 0; }); }); msg(""); pintaBer(); pintaTre(); }
    };
    if(bt){
      bt.oninput = function(e){ var i = e.target.getAttribute("data-ti"); if(e.target.classList.contains("tre-n") && i != null) TRE[+i].n = e.target.value; };
      bt.onchange = function(e){
        var el = e.target; if(!el.classList.contains("tre-add") || !el.value) return;
        TRE[+el.getAttribute("data-ti")].b.push(el.value); msg(""); pintaTre();
      };
      bt.onclick = function(e){
        var b = e.target.closest("button"); if(!b) return;
        if(b.id === "tr-ad"){ if(TRE.length >= 12){ msg("O máximo é 12 trechos por cais."); return; } TRE.push({n:"Trecho " + String.fromCharCode(65 + TRE.length), b:[]}); msg(""); pintaTre(); var ns = bt.querySelectorAll(".tre-n"); ns[ns.length - 1].focus(); ns[ns.length - 1].select(); return; }
        if(b.hasAttribute("data-tx")){ TRE.splice(+b.getAttribute("data-tx"), 1); msg(""); pintaTre(); return; }
        var at = ["data-tbu", "data-tbd", "data-tbx"].filter(function(a){ return b.hasAttribute(a); })[0]; if(!at) return;
        var p = b.getAttribute(at).split(":"), L = TRE[+p[0]].b, j = +p[1];
        if(at === "data-tbx") L.splice(j, 1);
        else { var k = at === "data-tbu" ? j - 1 : j + 1; if(k < 0 || k >= L.length) return; var x = L[j]; L[j] = L[k]; L[k] = x; }
        msg(""); pintaTre();
      };
    }
    function adicionar(){
      var inp = bc.querySelector("#bc-in"), tx = inp.value.replace(/(\d+)\s*(?:-|–|—|a|até)\s*(\d+)/gi, "$1-$2"), novos = [], rep = [];
      tx.split(/[,;\s]+/).filter(Boolean).forEach(function(t){
        var m = /^(\d+)-(\d+)$/.exec(t), L = [];
        if(m){ var a = +m[1], b = +m[2], passo = a <= b ? 1 : -1; if(Math.abs(b - a) > 99){ L = null; } else for(var n = a; passo > 0 ? n <= b : n >= b; n += passo) L.push(n); }
        else if(/^\d+$/.test(t)) L = [+t];
        else L = null;
        if(!L){ novos = null; return; }
        if(novos) L.forEach(function(n){ if(n < 1 || n > 999) return; var c = String(n); if(CAB.indexOf(c) >= 0 || novos.indexOf(c) >= 0) rep.push(c); else novos.push(c); });
      });
      if(!novos){ msg("Cabeço inválido. Use só números, por exemplo 7, 1-12 ou 3, 4, 5."); return; }
      if(!novos.length){ msg(rep.length ? "Cabeço " + rep.join(", ") + " já está na lista." : "Digite o número do cabeço."); return; }
      if(CAB.length + novos.length > 60){ msg("O máximo é 60 cabeços por cais."); return; }
      CAB = CAB.concat(novos); msg(rep.length ? "Já estavam na lista: " + rep.join(", ") + "." : ""); pintaCab(); pintaDef(); bc.querySelector("#bc-in").focus();
    }
    bc.onclick = function(e){
      var b = e.target.closest("button"); if(!b) return;
      if(b.id === "bc-ad"){ adicionar(); return; }
      var i;
      if(b.hasAttribute("data-cu") || b.hasAttribute("data-cd")){ i = +(b.getAttribute("data-cu") != null ? b.getAttribute("data-cu") : b.getAttribute("data-cd")); var j = b.hasAttribute("data-cu") ? i - 1 : i + 1; if(j >= 0 && j < CAB.length){ var t = CAB[i]; CAB[i] = CAB[j]; CAB[j] = t; msg(""); pintaCab(); pintaDef(); } return; }
      if(b.hasAttribute("data-cx")){
        i = +b.getAttribute("data-cx"); var us = usaCabeco(CAB[i]);
        if(us.length){ msg("Há defensa posicionada pelo cabeço " + CAB[i] + " (" + us.map(function(d){ return d.t || "sem nome"; }).join(", ") + "). Mude a posição dela antes de tirar o cabeço."); return; }
        CAB.splice(i, 1); msg(""); pintaCab(); pintaDef();
      }
    };
    bc.addEventListener("keydown", function(e){ if(e.key === "Enter" && e.target.id === "bc-in"){ e.preventDefault(); adicionar(); } });
    bd.onclick = function(e){
      var b = e.target.closest("button"); if(!b) return;
      if(b.id === "df-ad"){ DEF.push({t:"", c:"F", p:"", o:""}); pintaDef(); var ins = bd.querySelectorAll(".df-t"); ins[ins.length - 1].focus(); return; }
      if(b.hasAttribute("data-dx")){ DEF.splice(+b.getAttribute("data-dx"), 1); pintaDef(); return; }
    };
    bd.oninput = function(e){ var el = e.target, i = el.getAttribute("data-i"); if(i == null) return; if(el.classList.contains("df-o")) DEF[+i].o = el.value; };
    bd.onchange = function(e){
      var el = e.target, i = +el.getAttribute("data-i");
      if(el.classList.contains("df-p")) DEF[i].p = el.value;
      else if(el.classList.contains("df-t")){ DEF[i].t = el.value; var a = DOP.filter(function(x){ return x.n === el.value; })[0]; if(a) DEF[i].c = a.c; pintaDef(); }
    };
    bc.addEventListener("change", function(e){ if(e.target.id === "bc-mod") cabmod = e.target.value; });
    return {
      valida:function(){
        if(DEF.some(function(d){ return !d.t.trim(); })) return "Escolha a defensa em todas as linhas (ou remova a linha).";
        var vis = {};
        for(var i = 0; i < TRE.length; i++){
          var n = TRE[i].n.trim(); if(!n) return "Dê um nome a todos os trechos de cais (ou remova o trecho).";
          var k = n.toUpperCase(); if(vis[k]) return "O trecho “" + n + "” aparece duas vezes.";
          vis[k] = 1; if(!TRE[i].b.length) return "O trecho “" + n + "” precisa de pelo menos um berço (ou remova o trecho).";
        }
        return "";
      },
      ler:function(){
        ordenaDef(); var L = DEF.map(function(d){ return {d:d}; });
        return {vocacao:VOC.join("; "), cabmod:cabmod, bercos:BER.join(", "), cabecos:CAB.join(", "), trechos:TRE.length ? JSON.stringify(TRE.map(function(t){ return {n:t.n.trim(), b:t.b}; })) : "", defensas:L.length ? JSON.stringify(L.map(function(x){ return {t:x.d.t.trim(), c:x.d.c, p:x.d.p, o:x.d.o.trim()}; })) : ""};
      }
    };
  }
  function form(ent, id, foco){
    if(ent === "produtos") return formProduto(ent, id);
    var j = st.cache[ent], d = j.def, rec = id ? j.itens.filter(function(o){ return o.id === id; })[0] : null;
    if(id && !rec) return;
    var ro = !j.podeEditar, rec0 = rec || {ativo:"sim"};
    function campoForm(c){
      if(ent === "duimps" && /^(saldo|libpor|libem|lote_num)$/.test(c.k)) return "";   /* calculados pelo servidor */
      if(c.lbl){   /* documentos liberados e com saldo, agrupadas por embarcação */
        var at = String(o[c.k] || ""), gs = {};
        c.lbl.forEach(function(x){ (gs[x.g] = gs[x.g] || []).push(x); });
        return '<label class="w"><span>Lote / documento (por embarcação)</span><select data-k="'+c.k+'"><option value="">—</option>'+(at && !c.lbl.some(function(x){ return x.v === at; }) ? '<option value="'+esc(at)+'" selected>'+esc(at)+'</option>' : "")+Object.keys(gs).map(function(g){ return '<optgroup label="'+esc(g)+'">'+gs[g].map(function(x){ return '<option value="'+esc(x.v)+'"'+(x.v === at ? " selected" : "")+'>'+esc(x.t)+'</option>'; }).join("")+'</optgroup>'; }).join("")+'</select></label>';
      }
      if(ent === "movimentos" && (c.k === "tipo" || c.k === "orig1" || c.k === "orig2")) return "";   /* preenchidos pelo servidor (tipo: a partir da operação; origem do peso: ver movAntes_) */
      if(ent === "movimentos" && d.destinos && (c.k === "destino" || c.k === "finalidade")){   /* Pré-Gate: destino e finalidade (a lista vem do servidor); a finalidade só mostra as do destino escolhido */
        var vd = rec0.destino || "", vf = rec0.finalidade || "", gd = d.destinos.filter(function(x){ return x.d === vd; })[0], ast = rec ? "" : " *";
        var op = function(lista, v){ return lista.map(function(t){ return '<option value="'+esc(t)+'"'+(t === v ? " selected" : "")+'>'+esc(t)+'</option>'; }).join(""); };
        if(c.k === "destino") return '<label><span>Para onde o veículo vai?'+ast+'</span><select data-k="destino"'+(ro ? " disabled" : "")+'><option value="">Selecione…</option>'+(vd && !gd ? '<option value="'+esc(vd)+'" selected>'+esc(vd)+' (fora da lista)</option>' : "")+op(d.destinos.map(function(x){ return x.d; }), vd)+'</select></label>';
        var lf = gd ? gd.f : [];
        return '<label><span>Qual a finalidade da entrada?'+ast+'</span><select data-k="finalidade"'+(ro || (!gd && !vf) ? " disabled" : "")+'><option value="">Selecione…</option>'+(vf && lf.indexOf(vf) < 0 ? '<option value="'+esc(vf)+'" selected>'+esc(vf)+' (fora da lista)</option>' : "")+op(lf, vf)+'</select></label>';
      }
      if(ent === "movimentos" && (c.k === "destino" || c.k === "finalidade")) return "";   /* servidor sem a lista de destinos: não mostra */
      if(c.t === "ativo") return rec ? '<label class="w cd-chk"><input type="checkbox" data-k="ativo"'+(rec0.ativo === "nao" ? "" : " checked")+(ro ? " disabled" : "")+'><span>'+esc(c.r)+' <small style="font-weight:500">(desmarque para tirar das listas sem apagar)</small></span></label>' : "";
      var v = rec0[c.k] == null ? "" : rec0[c.k], w = c.t === "area" || c.k === "nome" || (c.k === "vocacao" && ent === "cais") ? " w" : "";
      if(c.t === "seq") return '<label><span>'+esc(c.r)+'</span><input data-k="'+c.k+'" value="'+esc(rec ? rec0[c.k] : "[Auto]")+'" disabled></label>';   /* número automático (servidor) */
      if(c.ro) return '<label><span>'+esc(c.r)+'</span><input data-k="'+c.k+'" value="'+esc(fmtNum(v))+'" disabled></label>';   /* calculado pelo servidor */
      if(c.t === "datahora") return '<label><span>'+esc(c.r)+'</span><input type="datetime-local" data-k="'+c.k+'" value="'+esc(dhIso(v))+'"'+(ro ? " disabled" : "")+'></label>';
      if(c.t === "cabmod") return "";   /* aparece dentro do bloco de cabeços */
      if(c.t === "cabecos" || c.t === "defensas" || c.t === "bercos" || c.t === "prods" || c.t === "trechos") return '<div class="w ber-w" data-bw="'+c.t+'"></div>';
      if(c.t === "multi"){
        var sel = String(v).split(";").map(function(t){ return t.trim(); });
        return '<fieldset class="w cd-multi" data-km="'+c.k+'"><legend>'+esc(c.r)+'</legend>'+c.o.map(function(op){ return '<label class="cd-op"><input type="checkbox" value="'+esc(op)+'"'+(sel.indexOf(op) >= 0 ? " checked" : "")+(ro ? " disabled" : "")+'><span>'+esc(op)+'</span></label>'; }).join("")+'</fieldset>';
      }
      var fora = c.op && v && c.op.indexOf(v) < 0;   /* valor antigo que não está no cadastro: continua aparecendo até ser trocado */
      var inp = c.op ? '<select data-k="'+c.k+'"'+(ro ? " disabled" : "")+'><option value="">—</option>'+(fora ? '<option value="'+esc(v)+'" selected>'+esc(v)+' (fora do cadastro)</option>' : "")+c.op.map(function(o){ return '<option value="'+esc(o)+'"'+(o === v ? " selected" : "")+'>'+esc(o)+'</option>'; }).join("")+'</select>'+(c.op.length || ro ? "" : '<small>Nada disponível. Cadastre antes em Cadastros &gt; '+esc(c.de)+'.</small>') : c.t === "data" ? '<input type="date" data-k="'+c.k+'" value="'+esc(dIso(v))+'"'+(ro ? " disabled" : "")+'>' : c.t === "sel" ? '<select data-k="'+c.k+'"'+(ro ? " disabled" : "")+'><option value="">—</option>'+c.o.map(function(o){ return '<option'+(o === v ? " selected" : "")+'>'+esc(o)+'</option>'; }).join("")+'</select>' :
        c.t === "area" ? '<textarea class="cd-ta" data-k="'+c.k+'" maxlength="'+c.max+'"'+(ro ? " disabled" : "")+'>'+esc(v)+'</textarea>' :
        '<input data-k="'+c.k+'" maxlength="'+c.max+'" '+(c.t === "num" ? 'inputmode="decimal" value="'+esc(fmtNum(v))+'"' : 'value="'+esc(v)+'"'+(c.ph ? ' placeholder="'+esc(c.ph)+'"' : ""))+(ro ? " disabled" : "")+' autocomplete="off">';
      return '<label class="'+w.trim()+'"><span>'+esc(c.r)+(c.req ? " *" : "")+'</span>'+inp+'</label>';
    }
    var ORD = ["Entrada", "Documentos", "Pesagem", "Autorização de saída", "Saída", "Observações"];
    var secAnt = "";   /* sec: título de seção do formulário (ex.: Movimento de veículos) */
    var campos = d.cols.filter(function(c){ return c.t !== "ativo" && !c.fim; }).concat(d.cols.filter(function(c){ return c.fim; }), d.cols.filter(function(c){ return c.t === "ativo"; })).sort(function(a, b){ var p = function(c){ return ORD.indexOf(c.sec) * 3 + (c.k === "nome" ? 0 : c.k === "oper" || c.k === "destino" || c.k === "finalidade" ? 1 : 2); }; return ent === "movimentos" ? p(a) - p(b) : 0; }).map(function(c){
      var h = campoForm(c), sh = "";
      if(h && c.sec && c.sec !== secAnt){ secAnt = c.sec; sh = '<h3 class="w cd-sec" data-sec="'+esc(c.sec)+'">'+esc(c.sec)+'</h3>'; }
      /* tp: só aparece quando um dos tipos marcados em "tipos" é um dos listados; se: só aparece quando o outro campo tem aquele valor */
      return sh + (h && c.tp ? '<div class="cd-tpw" data-tp="'+esc(c.tp.join("|"))+'" hidden>'+h+'</div>' : h && c.se ? '<div class="cd-tpw" data-se="'+esc(c.se[0]+"="+c.se[1])+'" hidden>'+h+'</div>' : h);
    }).join("");
    var dg = dlg('<h2>'+(rec ? "Editar" : gn(ent)[0])+' '+esc(d.un)+'</h2><div class="fg">'+campos+'</div><div class="msg" id="cd-msg"></div><div class="btns">'+(rec && j.podeExcluir && !d.semExcluir ? '<button class="btn dng" type="button" id="cd-del" style="margin-right:auto">Excluir</button>' : "")+'<button class="btn" data-x type="button">'+(ro ? "Fechar" : "Cancelar")+'</button>'+(ro ? "" : '<button class="btn pri" type="button" id="cd-ok">Salvar</button>')+'</div>');
    if(ent === "empresas"){   /* nome curto sugerido a partir do nome oficial (editável) quando a empresa é Operador portuário */
      var ni = dg.querySelector('[data-k="nome"]'), ci = dg.querySelector('[data-k="curto"]'), ult = "";
      var ehOp = function(){ return tiposMarcados().indexOf("Operador portuário") >= 0; };
      if(ni && ci && !ci.disabled){
        if(!ci.value && ni.value && ehOp()){ ci.value = ult = sugCurto(ni.value); }
        ni.addEventListener("blur", function(){ if(ehOp() && ni.value.trim() && (!ci.value || ci.value === ult)){ ci.value = ult = sugCurto(ni.value); } });
      }
    }
    if(ent === "movimentos" && d.destinos){   /* trocou o destino: a lista de finalidades acompanha e a finalidade anterior sai */
      var sd = dg.querySelector('select[data-k="destino"]'), sf = dg.querySelector('select[data-k="finalidade"]');
      if(sd && sf) sd.addEventListener("change", function(){
        var g = d.destinos.filter(function(x){ return x.d === sd.value; })[0];
        sf.innerHTML = '<option value="">Selecione…</option>'+(g ? g.f.map(function(t){ return '<option value="'+esc(t)+'">'+esc(t)+'</option>'; }).join("") : "");
        sf.value = ""; sf.disabled = !g || ro;
      });
    }
    if(foco){ var hs = dg.querySelector('[data-sec="'+foco+'"]'); if(hs) setTimeout(function(){ hs.scrollIntoView({block:"start"}); }, 40); }   /* abre já na seção da etapa (Pesagem, Saída...) */
    var berco = ent === "cais" ? caisWidgets(dg, rec0, ro, j.itens, d.cols) : null;
    function tiposMarcados(){ var g = dg.querySelector('[data-km="tipos"]'); return g ? Array.prototype.map.call(g.querySelectorAll("input:checked"), function(i){ return i.value; }) : []; }
    function tpOk(c, tipos){ return !c.tp || c.tp.some(function(t){ return tipos.indexOf(t) >= 0; }); }
    if(dg.querySelector("[data-se]")){   /* campos condicionais: aparecem conforme o valor de outro campo (ex.: contrato só se "Possui contrato" = Sim) */
      var vse = function(){ Array.prototype.forEach.call(dg.querySelectorAll("[data-se]"), function(w){ var p = w.getAttribute("data-se").split("="), ct = dg.querySelector('[data-k="'+p[0]+'"]'); w.hidden = !ct || ct.value !== p[1]; }); };
      dg.addEventListener("change", vse); vse();
    }
    if(dg.querySelector("[data-tp]")){   /* mostra/esconde os campos específicos de cada tipo conforme as marcações */
      var gt = dg.querySelector('[data-km="tipos"]'), mostra = function(){ var t = tiposMarcados(); Array.prototype.forEach.call(dg.querySelectorAll("[data-tp]"), function(w){ w.hidden = !w.getAttribute("data-tp").split("|").some(function(x){ return t.indexOf(x) >= 0; }); }); };
      if(gt) gt.addEventListener("change", mostra); mostra();
    }
    function ler(){ var o = rec ? {id:rec.id} : {}; Array.prototype.forEach.call(dg.querySelectorAll("[data-k]"), function(f){ o[f.getAttribute("data-k")] = f.type === "checkbox" ? (f.checked ? "sim" : "nao") : f.value; });
      Array.prototype.forEach.call(dg.querySelectorAll("[data-km]"), function(g){ o[g.getAttribute("data-km")] = Array.prototype.map.call(g.querySelectorAll("input:checked"), function(i){ return i.value; }).join("; "); });
      if(berco){ var bo = berco.ler(); Object.keys(bo).forEach(function(k){ o[k] = bo[k]; }); }
      return o; }
    function fim(r){ st.cache[ent] = r; dg.close(); if(st.item === ent) cadTela(ent); else if(ent === "duimps" && st.item === "descarga") ir("acostagem", "descarga"); else if(window.PORT && PORT.ativa(st.item)) PORT.atualiza(r); }
    if($("cd-ok")) $("cd-ok").onclick = function(){
      var o = ler(), tm = tiposMarcados(), falta = d.cols.filter(function(c){ return c.req && tpOk(c, tm) && !String(o[c.k] || "").trim(); })[0];
      if(falta){ say("cd-msg", "Preencha: " + falta.r + ".", true); return; }
      if(ent === "movimentos" && d.destinos && (!rec || o.destino || o.finalidade)){   /* entrada nova exige destino e finalidade; registro antigo sem eles continua editável */
        if(!o.destino){ say("cd-msg", "Escolha para onde o veículo vai (destino).", true); return; }
        if(!o.finalidade){ say("cd-msg", "Escolha a finalidade da entrada.", true); return; }
      }
      var ev = berco && berco.valida(); if(ev){ say("cd-msg", ev, true); return; }
      $("cd-ok").disabled = true; say("cd-msg", "Salvando…");
      post({acao:"cad_salvar", ent:ent, registro:o}).then(function(r){ fim(r); toast("Salvo."); if(window.opqInvalida) opqInvalida(); }, function(e){ $("cd-ok").disabled = false; say("cd-msg", e.message, true); });
    };
    if($("cd-del")) $("cd-del").onclick = function(){
      if(!confirm("Excluir “" + rec.nome + "” de " + d.rot.toLowerCase() + "? Isso não pode ser desfeito.")) return;
      $("cd-del").disabled = true;
      post({acao:"cad_excluir", ent:ent, id:rec.id}).then(function(r){ fim(r); toast("Excluído."); if(window.opqInvalida) opqInvalida(); }, function(e){ $("cd-del").disabled = false; say("cd-msg", e.message, true); });
    };
    var f1 = dg.querySelector("input:not([type=checkbox]):not([type=date]),select"); if(f1 && !ro && !rec && window.matchMedia("(min-width:861px)").matches) f1.focus();
  }

  /* ---------- abrir / fechar ---------- */
  function atualizarUsuario(){ $("sis-un").textContent = EDIT.nome; $("sis-uc").textContent = EDIT.admin ? "Administrador" : (EDIT.cargo || ""); $("sis-bu").hidden = !EDIT.admin; $("sis-bd").hidden = $("sis-bs").hidden = !EDIT.admin; }
  function abrir(s, i){
    if(!EDIT.on) return; montar(); atualizarUsuario(); st.aberta = ""; pintarMenu();   /* o menu sempre começa recolhido */
    el.root.hidden = false; document.body.classList.add("sis-on"); window.scrollTo(0, 0);
    ir(s || "", i || "");
  }
  function fechar(){ abrir("acostagem", "atracados"); }
  /* chamados por edit.js */
  function entrou(){
    var v = ""; try{ v = sessionStorage.getItem("lu_sis_"+PORTO.id) || ""; }catch(x){}
    if(v === "lineup" || v === "operacional|lineup") v = "acostagem|atracados";   /* valores das versões anteriores */
    var p = v.split("|"), x = p[0] && sec(p[0]);
    if(p[0] === "acostagem" && (p[1] === "todas" || p[1] === "descarga")) p[1] = "atracados";   /* a lista "Todas" e a aba Descarga saíram do Line-up */
    var ehAbaLU = p[0] === "acostagem" && ABAS.indexOf(p[1]) >= 0;
    var doPublico = veioDoLineup; veioDoLineup = false;
    if(doPublico) abrir("acostagem", aba0());   /* entrou pelo cadeado da página pública: continua no Line-up */
    else if(x && (!p[1] || ehAbaLU || x.itens.some(function(it){ return it[0] === p[1]; }))) abrir(p[0], p[1] || "");   /* página recarregada: volta para onde estava */
    else abrir("", "");   /* nos demais casos, a página inicial é o Início */
  }
  var veioDoLineup = false;
  function aba0(){ return typeof state !== "undefined" && ABAS.indexOf(state.tab) >= 0 && (state.tab !== "rascunhos" || verRascunhos()) ? state.tab : "atracados"; }   /* continua na etapa que a pessoa estava vendo na página pública */
  function doLineup(){ veioDoLineup = true; }
  function saiu(){
    lineupDevolve();
    if(!montado){ return; }
    if(window.MPE) window.MPE.sair(true);
    el.root.hidden = true; el.root.classList.remove("open", "lu", "mp"); document.body.classList.remove("sis-on", "sis-vazio"); st.cache = {}; st.sec = st.item = "";
    try{ sessionStorage.removeItem("lu_sis_"+PORTO.id); }catch(x){}
    document.title = "DockPort · Operações Portuárias · " + PORTO.nome; window.scrollTo(0, 0);
  }
  /* chamado por app.js (renderTabs): acompanha a etapa em exibição e atualiza os números ao lado de cada etapa no menu */
  var CONT = null;
  function contagens(){
    if(!montado) return;
    Array.prototype.forEach.call(el.menu.querySelectorAll('.sis-it[data-s="acostagem"]'), function(b){
      var k = b.getAttribute("data-i"); if(ABAS.indexOf(k) < 0) return;
      var n = b.querySelector(".sis-n"), v = CONT && CONT[k] != null ? String(CONT[k]) : "";
      if(!n){ n = document.createElement("span"); n.className = "sis-n"; b.appendChild(n); }
      if(n.textContent !== v) n.textContent = v;
    });
    Array.prototype.forEach.call(el.root.querySelectorAll(".sis-abas [data-lab] .sis-n"), function(n){   /* número de embarcações ao lado de cada aba do Line-up */
      var k = n.parentNode.getAttribute("data-lab"), v = CONT && CONT[k] != null ? String(CONT[k]) : "";
      if(n.textContent !== v) n.textContent = v;
    });
  }
  function abas(atual, cont){
    if(!montado) return;
    CONT = cont; contagens();
    if(el.root.classList.contains("lu") && st.sec === "acostagem" && st.item !== atual && ABAS.indexOf(atual) >= 0){
      st.item = atual; memo("acostagem|" + atual); marcarMenu(); cmdNova();
      Array.prototype.forEach.call(el.root.querySelectorAll(".sis-abas [data-lab]"), function(b){ b.setAttribute("aria-selected", b.getAttribute("data-lab") === atual ? "true" : "false"); });
      if(el.sub && !el.sub.hidden){ el.sub.setAttribute("data-t", atual); if(el.sub.firstElementChild) el.sub.firstElementChild.setAttribute("data-t", atual); posInd(); }
    }
  }
  return {abas:abas, alvo:alvo, fechouPagina:fechouPagina, abrir:abrir, fechar:fechar, entrou:entrou, sair:saiu, doLineup:doLineup,
    formMov:function(id, foco){ form("movimentos", id, foco); }, guarda:function(j){ st.cache.movimentos = j; },
    descarga:function(navio){
      if(!(st.sec === "acostagem" && st.item === "descarga")){   /* guarda de onde veio, para o botão "Voltar" */
        var doLU = st.sec === "acostagem" && ABAS.indexOf(st.item) >= 0, doHist = st.sec === "relatorios" && st.item === "desatracados";
        volta = doLU || doHist ? {s:st.sec, i:st.item} : {s:"acostagem", i:"atracados"};
      }
      DESC.abrir(navio); ir("acostagem", "descarga");
    },
    cache:function(ent, j){ st.cache[ent] = j; },
    lote:function(id){ form("duimps", id || ""); },
    importar:function(j, navio){ importaXml(j, navio); }};   /* usados por js/portaria.js */
})();
