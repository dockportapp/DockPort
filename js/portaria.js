/* =====================================================================================
   PORTARIA E BALANÇA (js/portaria.js)
   Autorização de Entrada (Pré-Gate), Registro de Saída e Trânsito no Terminal (Portão Principal), Pesagem, Ticket e Relatórios de Pesagem (Balança),
   Autorizar Saída (Portão Principal) e Veículos no Terminal (Relatórios, só consulta).
   · Os dados são a aba MOVIMENTOS (cadastro "movimentos" de apps-script/Code.gs; as regras ficam em movAntes_).
     Uma linha = uma passagem de veículo: Entrada → 1ª pesagem → 2ª pesagem → Autorização de saída → Saída.
   · O formulário é o mesmo motor dos cadastros (sistema.js, função form): aqui ficam as listas por etapa, o ticket e os relatórios.
     Cada lista abre o formulário já posicionado na seção da etapa (Pesagem, Autorização de saída, Saída).
   Depende de edit.js (post, toast, say, dlg, EDIT), app.js (esc, PORTO) e sistema.js (SIS.formMov, SIS.guarda).
   ===================================================================================== */
var PORT = (function(){
  var $ = function(id){ return document.getElementById(id); };
  var ENT = "movimentos", S = {item:"", root:null, j:null, f:{}, r:null, fopen:false};
  /* cada tela de lista: que situações mostra e em que seção do formulário abre */
  var ETAPAS = {
    "mv-entrada":  {tit:"Entradas autorizadas", lead:"Entradas autorizadas de hoje. Use “+ Nova entrada” para autorizar a entrada de um veículo. O registro de que o veículo entrou é outra etapa, feita no Portão Principal.", foco:"Entrada", so:null, hoje:true},
    "mv-pesagem":  {tit:"Veículos aguardando pesagem", lead:"Veículos no terminal aguardando pesagem. Toque no veículo para lançar o peso.", foco:"Pesagem", so:["No terminal", "1ª pesagem feita"]},
    "mv-autorizar":{tit:"Veículos para autorizar a saída", lead:"Veículos no terminal ainda sem autorização de saída. Toque no veículo para autorizar.", foco:"Autorização de saída", so:["No terminal", "1ª pesagem feita", "Pesagem concluída"]},
    "mv-saida":    {tit:"Veículos com saída autorizada", lead:"Veículos com saída autorizada. Toque no veículo para registrar a saída.", foco:"Saída", so:["Saída autorizada"]},
    "mv-terminal": {tit:"Veículos no terminal", lead:"Veículos que estão dentro do porto agora. Consulta: não altera nada. Use “Atualizar” para ver a situação mais recente.", foco:"Entrada", so:["No terminal", "1ª pesagem feita", "Pesagem concluída", "Saída autorizada"], leitura:true},
    "mv-transito": {tit:"Todos os veículos", lead:"Todos os veículos que passaram pelo terminal, com a permanência de cada um.", foco:"Entrada", so:null, completo:true}
  };
  var CHIP = {"No terminal":"warn", "1ª pesagem feita":"warn", "Pesagem concluída":"warn", "Saída autorizada":"ok", "Saiu":"off"};

  function norm(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
  function nf(v){ return v === "" || v == null ? "" : Number(v).toLocaleString("pt-BR", {maximumFractionDigits:3}); }
  function dh(s){ var m = /^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)$/.exec(s || ""); return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]) : null; }
  function iso(d){ return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function perm(o){   /* permanência em horas:minutos (até a saída, ou até agora se ainda está no terminal) */
    var a = dh(o.ent_em); if(!a) return "";
    var b = dh(o.sai_em) || new Date(), mi = Math.max(0, Math.round((b - a) / 60000));
    return Math.floor(mi / 60) + ":" + ("0" + (mi % 60)).slice(-2);
  }
  function sit(o){
    if(o.sai_em) return "Saiu";
    if(o.aut === "Autorizada") return "Saída autorizada";
    if(o.virou) return "Viagem encerrada";
    if(o.peso1 !== "" && (o.peso2 !== "" || o.vazio)) return "Pesagem concluída";
    if(o.peso1 !== "") return "1ª pesagem feita";
    return "No terminal";
  }
  /* Recebimento: 1ª pesagem = veículo cheio (bruto). Retirada: 1ª pesagem = veículo vazio (tara). */
  function bruto(o){ if(o.peso1 === "" || o.peso2 === "") return ""; return Math.max(o.peso1, o.peso2); }
  function tara(o){ if(o.peso1 === "" || o.peso2 === "") return ""; return Math.min(o.peso1, o.peso2); }
  function opts(lista, sel, vazio){ return '<option value="">'+esc(vazio)+'</option>' + lista.map(function(x){ return '<option'+(x === sel ? " selected" : "")+'>'+esc(x)+'</option>'; }).join(""); }
  function distintos(campo){ var m = {}; S.j.itens.forEach(function(o){ if(o[campo]) m[o[campo]] = 1; }); return Object.keys(m).sort(function(a, b){ return a.localeCompare(b, "pt-BR"); }); }
  /* destino e finalidade: a lista vem do servidor (def.destinos); valores antigos que saíram da lista continuam aparecendo no filtro (histórico) */
  function ordena(m){ return Object.keys(m).sort(function(a, b){ return a.localeCompare(b, "pt-BR"); }); }
  function listaDest(){ var m = {}; (S.j.def.destinos || []).forEach(function(g){ m[g.d] = 1; }); S.j.itens.forEach(function(o){ if(o.destino) m[o.destino] = 1; }); return ordena(m); }
  function listaFin(dest){
    var m = {}; (S.j.def.destinos || []).forEach(function(g){ if(!dest || g.d === dest) g.f.forEach(function(x){ m[x] = 1; }); });
    S.j.itens.forEach(function(o){ if(o.finalidade && (!dest || o.destino === dest)) m[o.finalidade] = 1; });
    return ordena(m);
  }
  /* descrição do destino (ex.: "Pátio/Cais/armazém/Administração/oficina"), vinda do servidor: aparece ao passar o mouse */
  function dicaDest(d){ var g = ((S.j && S.j.def && S.j.def.destinos) || []).filter(function(x){ return x.d === d; })[0]; return g && g.h ? d + ": " + g.h : d || ""; }
  function celDest(o){   /* Tipo de entrada em texto simples: destino, e embaixo a finalidade */
    var sub = [o.instalacao, o.finalidade, o.tipo].filter(Boolean).join(" · ");
    return o.destino || sub ? '<span class="tp-ent"'+(o.destino ? ' title="'+esc(dicaDest(o.destino))+'"' : "")+'>'+esc(o.destino || "—")+(sub ? '<small>'+esc(sub)+'</small>' : "")+'</span>' : "—";
  }
  /* Autorização de Entrada do Pré-Gate: janela enxuta (js/pregate-destino.js). Servidor antigo, sem a lista de destinos: cai no formulário geral. */
  function formEntrada(id){
    if(!window.DEST || !S.j.def.destinos) return SIS.formMov(id, "Entrada");
    DEST.entrada(S.j, id, function(r){ SIS.guarda(r); atualiza(r); toast("Salvo."); if(window.opqInvalida) opqInvalida(); });
  }
  function opcoesDef(k){ var c = S.j.def.cols.filter(function(x){ return x.k === k; })[0]; return c && c.op ? c.op : []; }

  /* ---------- entrada da tela ---------- */
  function tela(root, item){
    S.item = item; S.root = root; S.fopen = false; S.f = {q:"", de:"", ate:"", tp:"", transp:"", sit:"", cli:"", prod:"", todas:false, dest:"", fin:""};
    if(ETAPAS[item] && ETAPAS[item].hoje) S.f.de = S.f.ate = iso(new Date());   /* "de hoje": começo e fim no mesmo dia (o chip e o atalho Hoje refletem isso) */
    root.innerHTML = '<div class="cd-vazio">Carregando…</div>';
    if(item === "mv-entrada" && window.DEST && DEST.preparar) DEST.preparar();   /* já baixa motoristas e veículos para a "Nova entrada" sugerir na hora */
    post({acao:"cad_lista", ent:ENT}).then(function(j){
      if(S.item !== item) return;
      S.j = j; SIS.guarda(j); desenha();
    }, function(e){
      if(S.item !== item) return;
      root.innerHTML = '<div class="cd-vazio"><b>Não foi possível abrir</b>'+esc(e.message)+'<div style="margin-top:12px"><button class="btn" type="button" id="mv-tent">Tentar de novo</button></div></div>';
      $("mv-tent").onclick = function(){ tela(root, item); };
    });
  }
  function ativa(item){ return /^mv-/.test(item || "") && S.item === item; }
  function atualiza(r){ S.j = r; if(S.item) desenha(); }
  function desenha(){
    if(S.item === "mv-ticket") return telaTicket();
    if(S.item === "mv-reldest") return telaRelDest();
    if(S.item === "mv-rel" || S.item === "mv-relterc") return telaRel(S.item === "mv-relterc");
    if(S.item === "mv-balanca") return BAL.desenha(S.root, S.j, function(){ tela(S.root, S.item); });
    telaLista();
  }

  /* ---------- cartões no padrão do Line-up ----------
     Mesmas classes do Line-up (js/app.js rowBase + js/edit.js botoes): .row.ed com Berço/Embarcação/Carga/Agência/Datas/Progresso, chip de situação
     e a coluna "Botões de ação" com ícone + nome. Aqui: Entrada (nº) / Veículo / Carga / Tipo de entrada / Datas / Pesagem.
     Usado pelas listas desta tela, pelo Ticket e pelo "Trânsito no terminal" da Balança (balanca.js). */
  var IC = {
    peso:   bico('<path d="M12 4v16M7 20h10"/><path d="M5 8h14"/><path d="m5 8-2.5 6a2.5 2.5 0 0 0 5 0z"/><path d="m19 8-2.5 6a2.5 2.5 0 0 0 5 0z"/>'),
    ticket: bico('<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z"/><path d="M14.5 6.5v11" stroke-dasharray="1.6 2.2"/>'),
    reg:    bico('<path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M14 3.5V8h4M8.5 12h7M8.5 15.5h7"/>'),
    vazio:  bico('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12h7"/>'),
    ok:     bico('<circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.3 2.6 2.6 4.8-5.2"/>')
  };
  /* botão de ação, igual ao do Line-up (ícone + nome; o nome completo fica no title). attr = nome do atributo data-* que a tela usa para tratar o clique */
  function bi(attr, act, icone, nome, cls, rot, id){ return '<button class="btn ico'+(cls ? " "+cls : "")+'" type="button" data-'+attr+'="'+act+'" data-id="'+esc(id)+'" title="'+esc(nome)+'">'+icone+'<span class="bl">'+esc(rot || nome)+'</span></button>'; }
  function selo(v){ return v === "Balança" ? ' <small class="ba-sel" title="Peso lido da balança (leitura automática)">⚖ auto</small>' : v === "Manual" ? ' <small class="ba-sel man" title="Peso digitado">manual</small>' : ""; }
  function cabeca(){ return '<div class="row head ed">'+["Entrada", "Veículo", "Carga", "Tipo de entrada", "Datas", "Pesagem"].map(function(h){ return '<div>'+h+'</div>'; }).join("")+'<div class="h-acts">Botões de ação</div></div>'; }
  function linha(o, btns){
    var s = sit(o), sp = function(r, v){ return v ? '<div><span>'+r+'</span> <b>'+esc(v)+'</b></div>' : ""; };
    var kg = function(v){ return v === "" || v == null ? "—" : nf(v) + " kg"; };
    var tipo = o.destino ? '<b title="'+esc(dicaDest(o.destino))+'">'+esc(o.destino)+'</b><span class="meta">'+esc([o.instalacao, o.finalidade, o.tipo].filter(Boolean).join(" · "))+'</span>' : '<b>'+esc(o.oper || o.tipo || "Não informado")+'</b>';
    var cls = s === "Saída autorizada" ? "ok" : s === "Saiu" || s === "Viagem encerrada" ? "" : "warn";
    return '<div class="row ed mvr" data-id="'+esc(o.id)+'">'+
      '<div class="c-berth berth-n'+(String(o.nome).length > 3 ? " sm" : "")+'"><small>ENTRADA</small>'+esc(o.nome)+'</div>'+
      '<div class="c-ship"><div class="ship">'+esc(o.placa || "—")+(o.carreta ? ' <span class="meta">/ '+esc(o.carreta)+'</span>' : "")+'</div><div class="specs">'+sp("Motorista", o.motorista)+sp("Transportadora", o.transp)+'</div></div>'+
      '<div class="c-rest">'+
        '<div class="c-cargo"><span class="lab">Carga</span><div class="cargo">'+esc(o.produto || "Não informada")+'</div>'+(o.cliente ? '<div class="meta">Cliente: '+esc(o.cliente)+'</div>' : "")+(o.embarcacao ? '<div class="meta">Embarcação: '+esc(o.embarcacao)+'</div>' : "")+(o.di ? '<div class="meta">DI: '+esc(o.di)+'</div>' : "")+'</div>'+
        '<div class="c-who who"><span class="lab">Tipo de entrada</span>'+tipo+'</div>'+
        '<div class="c-when when"><span class="lab">Datas</span><div>Entrada '+esc(o.ent_em || "—")+'</div>'+(o.sai_em ? '<div>Saída '+esc(o.sai_em)+'</div>' : "")+'<div class="meta">Permanência '+esc(perm(o) || "—")+'</div></div>'+
        '<div class="c-prog prog"><span class="lab">Pesagem</span><div>1ª <b>'+kg(o.peso1)+'</b>'+selo(o.orig1)+'</div><div>2ª <b>'+(o.vazio ? "Vazio" : kg(o.peso2))+'</b>'+(o.vazio ? "" : selo(o.orig2))+'</div><div class="meta">Líquido <b>'+kg(o.liquido)+'</b></div></div>'+
      '</div><div class="acts"><span class="chip '+cls+'">'+esc(s)+'</span><div class="abtns">'+(btns || "")+'</div></div></div>';
  }
  /* botões das listas desta tela: o azul é o PRÓXIMO PASSO da etapa; o resto é comum a todas (Editar, Registro, Ticket, Duplicar, Excluir) */
  function botoesLinha(o, foco){
    var pode = S.j.podeEditar, h = "", b = function(a, ic, n, c, r){ return bi("act", a, ic, n, c, r, o.id); };
    if(pode){
      if(foco === "Pesagem") h += b("pesar", IC.peso, "Lançar o peso", "pri", "Pesagem");
      if(foco === "Autorização de saída") h += b("autorizar", IC.ok, "Autorizar a saída", "pri", "Autorizar");
      if(foco === "Saída") h += b("saida", BICO_SAIDA, "Registrar a saída", "pri", "Saída");
      h += b("editar", BICO_EDIT, "Editar a entrada", foco === "Entrada" ? "pri" : "", "Editar");
    }
    h += b("registro", IC.reg, "Imprimir a autorização de entrada", "", "Autorização");
    if(o.peso1 !== "") h += b("ticket", IC.ticket, "Imprimir o ticket de pesagem", foco === "Ticket" ? "pri" : "", "Ticket");
    if(pode) h += b("duplicar", BICO_COPIA, "Duplicar a entrada (copiar os dados do veículo)", "", "Duplicar");
    if(S.j.podeExcluir) h += b("excluir", BICO_LIXO, "Excluir a entrada", "dng", "Excluir");
    return h;
  }
  function acaoLinha(e){
    var bt = e.target.closest("button[data-act]"); if(!bt) return;
    var a = bt.getAttribute("data-act"), o = achar(bt.getAttribute("data-id")); if(!o) return;
    if(a === "pesar") SIS.formMov(o.id, "Pesagem");
    else if(a === "autorizar") autorizar(o.id);
    else if(a === "saida") registrarSaida(o.id);
    else if(a === "editar") formEntrada(o.id);
    else if(a === "registro") registroEntrada(o);
    else if(a === "ticket") ticket(o);
    else if(a === "duplicar") duplicar(o);
    else if(a === "excluir") excluir(o);
  }
  function excluir(o){
    if(!confirm("Excluir a entrada nº " + o.nome + " (" + o.placa + ")? Não dá para desfazer.")) return;
    post({acao:"cad_excluir", ent:ENT, id:o.id}).then(function(j){ SIS.guarda(j); atualiza(j); toast("Excluído."); }, function(x){ toast(x.message, true); });
  }
  /* Duplicar: nova entrada com os mesmos dados do veículo. Já pesado: segue a regra da Balança (Vira reaproveita a tara; as demais viram nova entrada). */
  function duplicar(o){
    if(o.peso1 !== "" && window.BAL) return BAL.viagem(o, S.j);
    if(!o.destino && S.j.def.destinos) return toast("Esta entrada é antiga e não tem destino. Use Editar para informar o destino e a finalidade e tente de novo.", true);
    var d = dlg('<h2>Duplicar entrada · '+esc(o.placa)+'</h2><p>Cria uma nova entrada com os mesmos dados do veículo, para registrar outra passagem. Pesos, autorização e saída começam em branco.</p>'+
      '<div class="msg" id="dp-m"></div><div class="btns"><button type="button" class="btn" data-x>Cancelar</button><button type="button" class="btn pri" id="dp-ok">Duplicar</button></div>');
    d.querySelector("#dp-ok").onclick = function(){
      var bt = this; bt.disabled = true; say("dp-m", "Salvando…");
      var reg = {}; Object.keys(o).forEach(function(k){ reg[k] = o[k]; });
      ["id", "nome", "ent_em", "peso1", "pes1_em", "peso2", "pes2_em", "liquido", "vazio", "virou", "aut", "aut_em", "conf", "sai_em", "gate_sai", "solicit", "orig1", "orig2"].forEach(function(k){ reg[k] = ""; });
      post({acao:"cad_salvar", ent:ENT, registro:reg}).then(function(r){ d.close(); SIS.guarda(r); atualiza(r); toast("Entrada duplicada."); }, function(x){ bt.disabled = false; say("dp-m", x.message, true); });
    };
  }
  function listaCartoes(its, LIM, foco){
    return '<div class="list mvl">'+cabeca()+its.slice(0, LIM).map(function(o){ return linha(o, botoesLinha(o, foco)); }).join("")+'</div>'+
      (its.length > LIM ? '<p class="cd-note">Mostrando os '+LIM+' mais recentes de '+its.length+'. Use o período ou a busca para ver os demais.</p>' : "");
  }

  /* ---------- listas por etapa ---------- */
  function filtra(){
    var f = S.f, cfg = ETAPAS[S.item], t = norm(f.q);
    var de = f.de ? new Date(f.de + "T00:00:00") : null, ate = f.ate ? new Date(f.ate + "T23:59:59") : null;
    return S.j.itens.filter(function(o){
      var s = sit(o), d = dh(o.ent_em);
      if(cfg.so && cfg.so.indexOf(s) < 0) return false;
      if(f.tp && o.tipo !== f.tp) return false;
      if(f.transp && o.transp !== f.transp) return false;
      if(f.dest && o.destino !== f.dest) return false;
      if(f.fin && o.finalidade !== f.fin) return false;
      if(f.sit && s !== f.sit) return false;
      if(de && (!d || d < de)) return false;
      if(ate && (!d || d > ate)) return false;
      if(t && norm([o.nome, o.placa, o.carreta, o.transp, o.motorista, o.produto, o.cliente, o.solicit, o.destino, o.finalidade].join(" ")).indexOf(t) < 0) return false;
      return true;
    }).sort(function(a, b){ return ((dh(b.ent_em) || 0) - (dh(a.ent_em) || 0)) || ((+b.nome) - (+a.nome)); });
  }
  /* ---------- filtros recolhíveis (Autorização de Entrada): atalhos de período, chips dos filtros ativos ---------- */
  var PRE = [["Hoje", 0, 0], ["Últimos 7 dias", -7, 0], ["Últimos 30 dias", -30, 0]];
  function fpre(p){ var h = new Date(); return [iso(new Date(h.getFullYear(), h.getMonth(), h.getDate() + p[1])), iso(new Date(h.getFullYear(), h.getMonth(), h.getDate() + p[2]))]; }
  function brd(v){ return v ? v.split("-").reverse().join("/") : ""; }
  function chipsF(){
    var f = S.f, o = [];
    if(f.de || f.ate) o.push(["date", "Entrada: " + (f.de && f.de === f.ate ? brd(f.de) : f.de && f.ate ? brd(f.de) + " – " + brd(f.ate) : f.de ? "a partir de " + brd(f.de) : "até " + brd(f.ate))]);
    if(f.transp) o.push(["transp", "Transportadora: " + f.transp]);
    if(f.tp) o.push(["tp", "Tipo: " + f.tp]);
    if(f.dest) o.push(["dest", "Destino: " + f.dest]);
    if(f.fin) o.push(["fin", "Finalidade: " + f.fin]);
    if(f.sit) o.push(["sit", "Situação: " + f.sit]);
    return o;
  }
  function limpaF(k){   /* tira um filtro e deixa os campos do painel de acordo */
    var f = S.f;
    if(k === "date"){ f.de = ""; f.ate = ""; if($("mv-de")) $("mv-de").value = ""; if($("mv-ate")) $("mv-ate").value = ""; return; }
    f[k] = ""; if($("mv-" + k)) $("mv-" + k).value = "";
    if(k === "dest"){ f.fin = ""; if($("mv-fin")) $("mv-fin").innerHTML = opts(listaFin(""), "", "Todas as finalidades"); }
  }
  function resumoF(){
    var box = $("mv-fsum"); if(!box) return;
    var ch = chipsF(), b = $("mv-fbadge"), f = S.f;
    if(b){ b.hidden = !ch.length; b.textContent = ch.length; }
    Array.prototype.forEach.call(document.querySelectorAll("#mv-fpanel [data-pre]"), function(x){ x.setAttribute("aria-pressed", String(x.getAttribute("data-from") === f.de && x.getAttribute("data-to") === f.ate)); });
    box.innerHTML = ch.map(function(c){ return '<span class="fchip">'+esc(c[1])+'<button type="button" data-rm="'+esc(c[0])+'" aria-label="Remover filtro '+esc(c[1])+'">×</button></span>'; }).join("") +
      (ch.length || f.q ? '<button class="fclear" type="button" data-clearall>Limpar tudo</button>' : "");
  }
  function telaLista(){
    var cfg = ETAPAS[S.item], j = S.j, f = S.f, pode = j.podeEditar;
    var novo = cfg.hoje || cfg.completo;   /* o botão de nova entrada aparece no Autorização de Entrada e no Trânsito */
    var temDest = !!S.j.def.destinos;
    var cQ = '<input class="q" id="mv-q" type="search" placeholder="Buscar por nº, placa, transportadora, produto…" aria-label="Buscar" autocomplete="off" value="'+esc(f.q)+'">';
    var bNovo = pode && novo ? '<button class="btn pri" id="mv-new" type="button">+ Nova entrada</button>' : "";
    var bImpA = cfg.hoje ? '<button class="btn" id="mv-impa" type="button" title="Imprimir a lista com os filtros aplicados">Imprimir</button>' : "";
    var bLeit = cfg.leitura ? '<button class="btn" id="mv-imp" type="button">Imprimir</button><button class="btn pri" id="mv-atu" type="button">Atualizar</button>' : "";
    var cabeca = '<p class="sis-lead">'+esc(cfg.lead)+'</p><div class="mv-cont" id="mv-cont"></div>';
    {
      /* filtros recolhidos atrás de um ícone, como no line-up: busca + ícone (com contador) + nova entrada; o painel abre embaixo e os filtros ativos viram "chips" */
      var ff = function(rot, corpo, w2){ return '<div class="ff'+(w2 ? " w2" : "")+'"><span class="fl">'+rot+'</span>'+corpo+'</div>'; };
      var pre = PRE.map(function(p){ var r = fpre(p); return '<button type="button" data-pre data-from="'+r[0]+'" data-to="'+r[1]+'" aria-pressed="'+(f.de === r[0] && f.ate === r[1])+'">'+p[0]+'</button>'; }).join("");
      var painel = (cfg.leitura ? "" : ff("Período · Entrada", '<div class="dr"><input type="date" id="mv-de" value="'+esc(f.de)+'" aria-label="De"><span>até</span><input type="date" id="mv-ate" value="'+esc(f.ate)+'" aria-label="Até"></div><div class="pre">'+pre+'</div>', true))+
        ff("Transportadora", '<select id="mv-transp" aria-label="Transportadora">'+opts(distintos("transp"), f.transp, "Todas as transportadoras")+'</select>')+
        ff("Tipo", '<select id="mv-tp" aria-label="Tipo">'+opts(["Recebimento", "Retirada"], f.tp, "Recebimentos e retiradas")+'</select>')+
        (temDest ? ff("Destino", '<select id="mv-dest" aria-label="Destino">'+opts(listaDest(), f.dest, "Todos os destinos")+'</select>')+ff("Finalidade", '<select id="mv-fin" aria-label="Finalidade">'+opts(listaFin(f.dest), f.fin, "Todas as finalidades")+'</select>') : "")+
        (cfg.completo ? ff("Situação", '<select id="mv-sit" aria-label="Situação">'+opts(["No terminal", "1ª pesagem feita", "Pesagem concluída", "Saída autorizada", "Saiu"], f.sit, "Todas as situações")+'</select>') : "");
      S.root.innerHTML = cabeca+
        '<div class="cd-top mv-tools">'+cQ+
        '<button class="btn-f ibtn mv-fbtn'+(S.fopen ? " on" : "")+'" id="mv-fbtn" type="button" aria-expanded="'+S.fopen+'" aria-controls="mv-fpanel" title="Filtros" aria-label="Filtros"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M6 12h12M10 18h4"/></svg><span class="badge" id="mv-fbadge" hidden>0</span></button>'+
        '<span class="n" id="mv-n"></span>'+bImpA+bNovo+bLeit+'</div>'+
        '<div class="fpanel mv-fpanel" id="mv-fpanel"'+(S.fopen ? "" : " hidden")+'>'+painel+'</div>'+
        '<div class="fsum mv-fsum" id="mv-fsum" aria-live="polite"></div>'+
        '<section class="mv-bloco"><h3 class="mv-h">'+esc(cfg.tit)+' <small id="mv-hn"></small></h3><div id="mv-lista"></div></section>';
      $("mv-fbtn").onclick = function(){
        S.fopen = !S.fopen; $("mv-fpanel").hidden = !S.fopen; this.setAttribute("aria-expanded", String(S.fopen)); this.classList.toggle("on", S.fopen);
        if(S.fopen) $("mv-fpanel").scrollIntoView({block:"nearest", behavior:"smooth"});
      };
      $("mv-fpanel").onclick = function(e){   /* atalhos de período (Hoje, 7 dias, 30 dias) */
        var b = e.target.closest("[data-pre]"); if(!b) return;
        var on = b.getAttribute("aria-pressed") === "true";
        f.de = on ? "" : b.getAttribute("data-from"); f.ate = on ? "" : b.getAttribute("data-to");
        if($("mv-de")) $("mv-de").value = f.de; if($("mv-ate")) $("mv-ate").value = f.ate; lista();
      };
      $("mv-fsum").onclick = function(e){
        var rm = e.target.closest("[data-rm]"), todos = ["date", "transp", "tp", "dest", "fin", "sit"];
        if(rm) limpaF(rm.getAttribute("data-rm"));
        else if(e.target.closest("[data-clearall]")){ todos.forEach(limpaF); f.q = ""; $("mv-q").value = ""; }
        else return;
        lista();
      };
    }
    var nova = {q:"mv-q", de:"mv-de", ate:"mv-ate", transp:"mv-transp", tp:"mv-tp", sit:"mv-sit"};
    Object.keys(nova).forEach(function(k){ var e = $(nova[k]); if(e) e[k === "q" ? "oninput" : "onchange"] = function(){ f[k] = e.value; lista(); }; });
    if($("mv-dest")){
      $("mv-dest").onchange = function(){ f.dest = this.value; f.fin = ""; $("mv-fin").innerHTML = opts(listaFin(f.dest), "", "Todas as finalidades"); lista(); };   /* trocou o destino: as finalidades do filtro acompanham */
      $("mv-fin").onchange = function(){ f.fin = this.value; lista(); };
    }
    if($("mv-new")) $("mv-new").onclick = function(){ formEntrada(""); };
    if($("mv-impa")) $("mv-impa").onclick = impLista;
    if($("mv-atu")) $("mv-atu").onclick = function(){ tela(S.root, S.item); };
    if($("mv-imp")) $("mv-imp").onclick = function(){ var its = filtra(); imprimir("Trânsito de Veículos no Porto", '<table><thead><tr><th>Entrada nº</th><th>Entrada em</th><th>Permanência</th><th>Placa</th><th>Transportadora</th><th>Produto</th><th>Cliente</th><th>Destino</th><th>Finalidade</th><th>Situação</th></tr></thead><tbody>'+its.map(function(o){ return '<tr><td>'+esc(o.nome)+'</td><td>'+esc(o.ent_em)+'</td><td>'+perm(o)+'</td><td>'+esc(o.placa)+'</td><td>'+esc(o.transp || "")+'</td><td>'+esc(o.produto || "")+'</td><td>'+esc(o.cliente || "")+'</td><td>'+esc((o.destino || "") + (o.instalacao ? " · " + o.instalacao : ""))+'</td><td>'+esc(o.finalidade || "")+'</td><td>'+esc(sit(o))+'</td></tr>'; }).join("")+'</tbody></table>'); };
    if(cfg.leitura) return lista();
    if(!cfg.leitura) $("mv-lista").onclick = acaoLinha;
    lista();
  }
  /* Imprimir a lista de Entradas autorizadas, respeitando busca e filtros (período, transportadora, tipo, destino, finalidade) */
  function impLista(){
    var its = filtra(), f = S.f, ch = chipsF().map(function(c){ return c[1]; });
    if(f.q) ch.unshift("Busca: " + f.q);
    if(!its.length) return toast("Não há entradas na lista para imprimir.", true);
    imprimir("Entradas autorizadas",
      (ch.length ? '<p class="foot">Filtros: '+esc(ch.join(" · "))+'</p>' : "")+
      '<table><thead><tr><th>Autorização nº</th><th>Autorizada em</th><th>Placa</th><th>Transportadora</th><th>Motorista</th><th>Produto</th><th>Cliente</th><th>Documento</th><th>Destino</th><th>Instalação</th><th>Finalidade</th></tr></thead><tbody>'+
      its.map(function(o){ return '<tr><td>'+esc(o.nome)+'</td><td>'+esc(o.ent_em)+'</td><td>'+esc(o.placa)+(o.carreta ? " / " + esc(o.carreta) : "")+'</td><td>'+esc(o.transp || "")+'</td><td>'+esc(o.motorista || "")+'</td><td>'+esc(o.produto || "")+'</td><td>'+esc(o.cliente || "")+'</td><td>'+esc(o.di || "")+'</td><td>'+esc(o.destino || "")+'</td><td>'+esc(o.instalacao || "")+'</td><td>'+esc(o.finalidade || "")+'</td></tr>'; }).join("")+
      '</tbody></table><p class="foot">'+its.length+' entrada'+(its.length === 1 ? "" : "s")+' · impresso em '+new Date().toLocaleString("pt-BR")+'</p>');
  }
  function achar(id){ return S.j.itens.filter(function(o){ return o.id === id; })[0]; }

  /* ---------- Autorizar Saída: janela enxuta, só o resumo do veículo e a decisão (autorizar ou não) ---------- */
  function resumoVeic(o){   /* quadro com os dados do veículo, usado nas janelas de Autorizar Saída e Registro de Saída */
    var L = function(r, v){ return v === "" || v == null ? "" : '<div><dt>'+esc(r)+'</dt><dd>'+esc(v)+'</dd></div>'; };
    return '<dl class="au-res">'+L("Placa", o.placa + (o.carreta ? " / " + o.carreta : "")) + L("Transportadora", o.transp) + L("Motorista", o.motorista) + L("Produto", o.produto) + L("Cliente", o.cliente) +
      L("Tipo de entrada", [o.destino, o.instalacao, o.finalidade].filter(Boolean).join(" → ")) + L("Entrada em", o.ent_em) + L("Permanência", perm(o)) + L("Situação", sit(o)) +
      L("Autorizada em", o.aut_em) + L("Peso líquido", o.liquido !== "" && o.liquido != null ? nf(o.liquido) + " kg" : "") + '</dl>';
  }
  function salvaDecisao(dg, o, mudancas, ok){   /* grava o registro inteiro com só as mudanças desta janela; erro mantém a janela aberta */
    var reg = {}; Object.keys(o).forEach(function(k){ reg[k] = o[k]; });
    Object.keys(mudancas).forEach(function(k){ reg[k] = mudancas[k]; });
    var trava = function(v){ Array.prototype.forEach.call(dg.querySelectorAll(".btns button:not([data-x])"), function(x){ x.disabled = v; }); };
    trava(true); say("au-msg", "Salvando…");
    post({acao:"cad_salvar", ent:ENT, registro:reg}).then(function(r){ dg.close(); SIS.guarda(r); atualiza(r); toast(ok); },
      function(er){ trava(false); say("au-msg", er.message, true); });
  }
  function autorizar(id){
    var o = achar(id); if(!o) return;
    var pode = S.j.podeEditar;
    var dg = dlg('<h2>Autorizar saída</h2><p class="dp-lead">Entrada nº <b>'+esc(o.nome)+'</b> · confira o veículo e decida.</p>'+resumoVeic(o)+
      (o.aut === "Não autorizada" ? '<p class="au-aviso">Esta saída está marcada como <b>não autorizada</b>'+(o.aut_motivo ? ": " + esc(o.aut_motivo) : "")+'.</p>' : "")+
      (pode ? '<label class="au-gate" id="au-mot" hidden><span>Motivo de não autorizar *</span><input id="au-motivo" maxlength="200" autocomplete="off" placeholder="Ex.: documentação pendente" value="'+esc(o.aut_motivo || "")+'"></label>' : "")+
      '<div class="msg" id="au-msg"></div>'+
      '<div class="btns"><button class="btn" type="button" data-x>'+(pode ? "Cancelar" : "Fechar")+'</button>'+
      (pode ? '<button class="btn dng" type="button" data-v="Não autorizada">Não autorizar</button><button class="btn pri" type="button" data-v="Autorizada">Autorizar saída</button>' : "")+'</div>');
    dg.onclick = function(e){
      var bt = e.target.closest("button[data-v]"); if(!bt) return;
      var v = bt.getAttribute("data-v");
      if(v === "Autorizada") return salvaDecisao(dg, o, {aut:v, aut_motivo:""}, "Saída autorizada.");
      if($("au-mot").hidden){   /* 1º toque em "Não autorizar": pede o motivo; o 2º confirma */
        $("au-mot").hidden = false; bt.textContent = "Confirmar: não autorizar"; $("au-motivo").focus(); return;
      }
      var mt = $("au-motivo").value.trim();
      if(!mt){ say("au-msg", "Informe o motivo de não autorizar a saída.", true); $("au-motivo").focus(); return; }
      salvaDecisao(dg, o, {aut:v, aut_motivo:mt}, "Saída marcada como não autorizada.");
    };
  }
  /* Registro de Saída: janela enxuta; escolher a portaria de saída e confirmar (o servidor preenche a data e a hora) */
  function registrarSaida(id){
    var o = achar(id); if(!o) return;
    var pode = S.j.podeEditar, gates = opcoesDef("gate_sai");
    if(!gates.length) return SIS.formMov(id, "Saída");   /* servidor antigo, sem a lista de portarias: usa o formulário geral */
    var g0 = o.gate_sai || (gates.length === 1 ? gates[0] : "");
    var dg = dlg('<h2>Registrar saída</h2><p class="dp-lead">Entrada nº <b>'+esc(o.nome)+'</b> · saída autorizada. Escolha a portaria e confirme.</p>'+resumoVeic(o)+
      (pode ? '<label class="au-gate"><span>Portaria de saída *</span><select id="sa-gate">'+opts(gates, g0, "Selecione…")+'</select></label>' : "")+
      '<div class="msg" id="au-msg"></div>'+
      '<div class="btns"><button class="btn" type="button" data-x>'+(pode ? "Cancelar" : "Fechar")+'</button>'+(pode ? '<button class="btn pri" type="button" id="sa-ok">Registrar saída</button>' : "")+'</div>');
    if($("sa-ok")) $("sa-ok").onclick = function(){
      var gt = $("sa-gate").value;
      if(!gt){ say("au-msg", "Escolha a portaria de saída.", true); return; }
      salvaDecisao(dg, o, {gate_sai:gt}, "Saída registrada.");
    };
  }
  function lista(){
    resumoF();
    var its = filtra(), todos = S.j.itens, LIM = 300, ver = its.slice(0, LIM);
    var dentro = todos.filter(function(o){ return !o.sai_em && !o.virou; }).length;
    var L = ETAPAS[S.item].leitura;
    $("mv-cont").innerHTML = L ? '<div class="mv-c"><b>'+dentro+'</b><span>No terminal agora</span></div><div class="mv-c"><b>'+todos.filter(function(o){ return sit(o) === "No terminal"; }).length+'</b><span>Aguardando pesagem</span></div><div class="mv-c"><b>'+todos.filter(function(o){ return sit(o) === "Saída autorizada"; }).length+'</b><span>Com saída autorizada</span></div>' : '<div class="mv-c"><b>'+dentro+'</b><span>No terminal agora</span></div><div class="mv-c"><b>'+its.length+'</b><span>'+(ETAPAS[S.item].completo ? "Entradas no filtro" : "Veículos nesta lista")+'</span></div>'+
      '<div class="mv-c"><b>'+its.filter(function(o){ return o.sai_em; }).length+'</b><span>Já saíram (no filtro)</span></div>';
    $("mv-n").textContent = its.length + (its.length === 1 ? " registro" : " registros");
    if($("mv-hn")) $("mv-hn").textContent = "(" + its.length + ")";
    if(L && its.length){
      $("mv-n").textContent = its.length + (its.length === 1 ? " veículo" : " veículos");
      $("mv-lista").innerHTML = '<table class="cd-tbl"><thead><tr><th>Placa</th><th>Transportadora</th><th>Produto</th><th>Cliente</th><th>Tipo de entrada</th><th>Entrada em</th><th>Permanência</th><th>Situação</th></tr></thead><tbody>'+ver.map(function(o){ var s = sit(o);
        return '<tr><td class="nm">'+esc(o.placa)+(o.carreta ? ' <span class="meta">/ '+esc(o.carreta)+'</span>' : "")+'</td><td data-l="Transportadora">'+(o.transp ? esc(o.transp) : "—")+'</td><td data-l="Produto">'+(o.produto ? esc(o.produto) : "—")+'</td><td data-l="Cliente">'+(o.cliente ? esc(o.cliente) : "—")+'</td><td data-l="Tipo de entrada">'+celDest(o)+'</td><td data-l="Entrada em">'+esc(o.ent_em)+'</td><td data-l="Permanência">'+perm(o)+'</td><td data-l="Situação"><span class="cd-chip '+(CHIP[s] || "")+'">'+esc(s)+'</span></td></tr>'; }).join("")+'</tbody></table>';
      return;
    }
    $("mv-lista").innerHTML = !its.length ? '<div class="cd-vazio"><b>'+(todos.length ? "Nada encontrado" : "Nenhum veículo registrado ainda")+'</b>'+(todos.length ? "Tente outro filtro." : (S.j.podeEditar && !ETAPAS[S.item].so ? "Use o botão “+ Nova entrada” para começar." : ""))+'</div>' : listaCartoes(its, LIM, ETAPAS[S.item].foco);
  }

  /* ---------- impressão (ticket e relatórios) ---------- */
  function imprimir(titulo, corpo){
    var w = window.open("", "_blank");
    if(!w){ toast("O navegador bloqueou a janela de impressão. Permita pop-ups para este site.", true); return; }
    var logo = ""; try{ logo = new URL(PORTO.logo || (typeof CFG_LOGO_PADRAO !== "undefined" ? CFG_LOGO_PADRAO : ""), location.href).href; }catch(x){}
    w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>'+esc(titulo)+'</title><style>'+
      /* mesma identidade das fichas do Line-up (js/ficha.js): logo, faixa azul-marinho e rótulos pequenos em caixa alta */
      'body{font:13px/1.4 Arial,Helvetica,sans-serif;color:#111;margin:24px}'+
      '.hd{display:flex;align-items:center;gap:14px;padding:0 0 10px;margin-bottom:14px;border-bottom:3px solid #1B3A6B}.hd img{height:48px;width:auto;max-width:120px;object-fit:contain}'+
      '.hd h1{font-size:15px;letter-spacing:.04em;text-transform:uppercase;margin:0;color:#1B3A6B}.hd p{margin:2px 0 0;font-size:12.5px;font-weight:700;color:#333}'+
      'table{border-collapse:collapse;width:100%;margin-top:10px}th,td{border:1px solid #9AA8B8;padding:5px 7px;text-align:left}th{background:#E8EEF6;color:#1B3A6B;font-size:11px;text-transform:uppercase;letter-spacing:.04em}td.n,th.n{text-align:right}'+
      '.t td{border:1px solid #C9D3DE;padding:7px 9px}.t td:first-child{width:36%;background:#EEF3F9;color:#1B3A6B;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}.big td{font-size:16px;font-weight:700;background:#E8EEF6}'+
      '.foot{margin-top:16px;font-size:11px;color:#555}tfoot td{font-weight:700;background:#EEF3F9}tr.sub td{background:#EEF3F9}'+
      '@media print{body{margin:10mm}}</style></head><body><div class="hd">'+(logo ? '<img src="'+esc(logo)+'" alt="">' : "")+'<div><h1>'+esc(PORTO.nome)+'</h1><p>'+esc(titulo)+'</p></div></div>'+corpo+
      '<div class="foot">Emitido em '+esc(new Date().toLocaleString("pt-BR"))+' por '+esc(EDIT.nome)+' · DockPort</div></body></html>');
    w.document.close(); w.focus(); setTimeout(function(){ try{ w.print(); }catch(x){} }, 250);
  }
  function ticket(o){
    var L = function(r, v){ return v === "" || v == null ? "" : '<tr><td>'+esc(r)+'</td><td>'+esc(v)+'</td></tr>'; };
    var b = bruto(o), t = tara(o);
    imprimir("Ticket de pesagem · Entrada nº " + o.nome, '<table class="t"><tbody>'+
      L("Entrada nº", o.nome) + L("Tipo", o.tipo) + L("Operação", o.oper) + L("Embarcação", o.embarcacao) + L("Documento", o.di) + L("Saída", o.vazio ? "Vazio" : "") + L("Entrada em", o.ent_em) + L("Transportadora", o.transp) + L("Motorista", o.motorista) + L("Placa", o.placa) + L("Placa da carreta", o.carreta) +
      L("Produto", o.produto) + L("Cliente", o.cliente) + L("Operador portuário", o.operador) + L("Solicitação", o.solicit) +
      L("1ª pesagem", o.peso1 !== "" ? nf(o.peso1) + " kg" + (o.pes1_em ? " · " + o.pes1_em : "") + (o.bal1 ? " · " + o.bal1 : "") + (o.orig1 === "Balança" ? " · leitura automática" : o.orig1 === "Manual" ? " · manual" : "") : "") +
      L("2ª pesagem", o.peso2 !== "" ? nf(o.peso2) + " kg" + (o.pes2_em ? " · " + o.pes2_em : "") + (o.bal2 ? " · " + o.bal2 : "") + (o.orig2 === "Balança" ? " · leitura automática" : o.orig2 === "Manual" ? " · manual" : "") : "") +
      L("Peso bruto", b !== "" ? nf(b) + " kg" : "") + L("Tara", t !== "" ? nf(t) + " kg" : "") +
      (o.liquido !== "" ? '<tr class="big"><td>Peso líquido</td><td>'+esc(nf(o.liquido))+' kg</td></tr>' : "")+'</tbody></table>');
  }

  function registroEntrada(o){
    var linhas = [["Entrada nº", o.nome], ["Entrada em", o.ent_em], ["Tipo de entrada", o.destino ? o.destino + (o.instalacao ? " → " + o.instalacao : "") + (o.finalidade ? " → " + o.finalidade : "") : ""], ["Gate", o.gate_ent], ["Transportadora", o.transp], ["Motorista", o.motorista], ["Placa", o.placa], ["Tipo de veículo", o.tipo_veic], ["Placa da carreta", o.carreta], ["Bi-trem", o.bitrem], ["OOG (entrada pelo gate)", o.oog_gate === "Sim" ? "Sim" : ""], ["OOG (pesagem)", o.oog_bal === "Sim" ? "Sim" : ""], ["Documentos", (o.doc_tipo ? o.doc_tipo + ": " : "") + (o.docs || "")], ["Lacre da carga", o.lacre], ["Operação", o.oper || o.tipo], ["Cliente", o.cliente], ["Produto", o.produto]];
    imprimir("Autorização de entrada nº " + o.nome, '<table class="t"><tbody>'+linhas.filter(function(l){ return l[1]; }).map(function(l){ return '<tr><td>'+esc(l[0])+'</td><td>'+esc(l[1])+'</td></tr>'; }).join("")+'</tbody></table>');
  }

  /* ---------- reimpressão de ticket (antigo OP0003): lista de entradas pesadas, em cartões, com busca ---------- */
  function telaTicket(){
    S.root.innerHTML = '<p class="sis-lead">Segunda via do ticket de pesagem. Busque pelo número da entrada, placa, motorista ou transportadora e toque em Ticket.</p>'+
      '<div class="cd-top"><input class="q" id="tk-q" type="search" placeholder="Buscar por nº, placa, motorista, transportadora…" aria-label="Buscar" autocomplete="off" value="'+esc(S.f.q)+'"><span class="n" id="tk-n"></span></div>'+
      '<section class="mv-bloco"><h3 class="mv-h">Entradas pesadas <small id="tk-hn"></small></h3><div id="mv-lista"></div></section>';
    function lista2(){
      var t = norm(S.f.q), LIM = 100;
      var its = S.j.itens.filter(function(o){ return o.peso1 !== "" && (!t || norm([o.nome, o.placa, o.carreta, o.motorista, o.transp, o.produto, o.cliente, o.solicit].join(" ")).indexOf(t) >= 0); })
        .sort(function(a, b){ return (+b.nome) - (+a.nome); });
      $("tk-n").textContent = its.length + (its.length === 1 ? " entrada" : " entradas"); $("tk-hn").textContent = "(" + its.length + ")";
      $("mv-lista").innerHTML = its.length ? listaCartoes(its, LIM, "Ticket") : '<div class="cd-vazio"><b>'+(t ? "Nada encontrado" : "Nenhuma entrada pesada ainda")+'</b>'+(t ? "Tente outro número ou placa." : "O ticket só existe depois da 1ª pesagem.")+'</div>';
    }
    $("tk-q").oninput = function(){ S.f.q = this.value; lista2(); };
    $("mv-lista").onclick = acaoLinha;
    lista2();
  }

  /* ---------- relatórios de pesagem (antigos OP0035 e OP0037) ---------- */
  function telaRel(terc){
    var f = S.f, j = S.j;
    S.root.innerHTML = '<p class="sis-lead">'+(terc ? "Pesagens de uma transportadora no período. Escolha a transportadora e as datas." : "Pesagens por período, cliente, produto e tipo de movimento. Só entram veículos com as duas pesagens, a menos que você marque a opção abaixo.")+'</p>'+
      '<div class="sis-box mv-box"><div class="fg">'+
      '<label><span>Data inicial</span><input type="date" id="rl-de" value="'+esc(f.de)+'"></label><label><span>Data final</span><input type="date" id="rl-ate" value="'+esc(f.ate)+'"></label>'+
      '<label class="w"><span>Transportadora'+(terc ? " *" : "")+'</span><select id="rl-transp">'+opts(distintos("transp"), f.transp, terc ? "Escolha a transportadora" : "Todas")+'</select></label>'+
      (terc ? "" : '<label><span>Cliente</span><select id="rl-cli">'+opts(distintos("cliente"), f.cli, "Todos")+'</select></label><label><span>Produto</span><select id="rl-prod">'+opts(distintos("produto"), f.prod, "Todos")+'</select></label>'+
        '<label><span>Tipo de movimento</span><select id="rl-tp">'+opts(["Recebimento", "Retirada"], f.tp, "Todos")+'</select></label>')+
      '<label class="w cd-chk"><input type="checkbox" id="rl-todas"'+(f.todas ? " checked" : "")+'><span>Incluir também veículos sem as duas pesagens (peso 0)</span></label></div>'+
      '<div class="msg" id="rl-msg"></div><div class="btns"><button class="btn" id="rl-print" type="button" disabled>Imprimir</button><button class="btn pri" id="rl-ok" type="button">Gerar relatório</button></div></div><div id="rl-res"></div>';
    function le(){
      f.de = $("rl-de").value; f.ate = $("rl-ate").value; f.transp = $("rl-transp").value; f.todas = $("rl-todas").checked;
      if(!terc){ f.cli = $("rl-cli").value; f.prod = $("rl-prod").value; f.tp = $("rl-tp").value; }
    }
    $("rl-ok").onclick = function(){
      le();
      if(terc && !f.transp){ say("rl-msg", "Escolha a transportadora.", true); return; }
      if(f.de && f.ate && f.de > f.ate){ say("rl-msg", "A data inicial está depois da final.", true); return; }
      say("rl-msg", "");
      var de = f.de ? new Date(f.de + "T00:00:00") : null, ate = f.ate ? new Date(f.ate + "T23:59:59") : null;
      var rows = j.itens.filter(function(o){
        var d = dh(o.ent_em);
        if(!f.todas && o.liquido === "") return false;
        if(f.transp && o.transp !== f.transp) return false;
        if(!terc && ((f.cli && o.cliente !== f.cli) || (f.prod && o.produto !== f.prod) || (f.tp && o.tipo !== f.tp))) return false;
        if(de && (!d || d < de)) return false; if(ate && (!d || d > ate)) return false;
        return true;
      }).sort(function(a, b){ return (dh(a.ent_em) || 0) - (dh(b.ent_em) || 0); });
      var tot = {}, geral = 0; rows.forEach(function(o){ var l = o.liquido === "" ? 0 : o.liquido; geral += l; var k = o.tipo || "Sem movimento de carga"; tot[k] = (tot[k] || 0) + l; });
      var periodo = (f.de ? "de " + f.de.split("-").reverse().join("/") : "") + (f.ate ? " até " + f.ate.split("-").reverse().join("/") : "") || "todo o período";
      var cab = '<table><thead><tr><th>Entrada</th><th>Data</th><th>Tipo</th>'+(terc ? "" : "<th>Transportadora</th>")+'<th>Placa</th><th>Produto</th><th>Cliente</th><th class="n">Bruto (kg)</th><th class="n">Tara (kg)</th><th class="n">Líquido (kg)</th></tr></thead><tbody>';
      var corpo = rows.map(function(o){ return '<tr><td>'+esc(o.nome)+'</td><td>'+esc(o.ent_em)+'</td><td>'+esc(o.tipo)+'</td>'+(terc ? "" : '<td>'+esc(o.transp)+'</td>')+'<td>'+esc(o.placa)+'</td><td>'+esc(o.produto)+'</td><td>'+esc(o.cliente)+'</td><td class="n">'+nf(bruto(o))+'</td><td class="n">'+nf(tara(o))+'</td><td class="n">'+nf(o.liquido)+'</td></tr>'; }).join("");
      var span = terc ? 6 : 7;
      var rod = '</tbody><tfoot>'+Object.keys(tot).map(function(k){ return '<tr><td colspan="'+(span + 1)+'">Total · '+esc(k)+'</td><td class="n" colspan="2">'+nf(tot[k])+' kg</td></tr>'; }).join("")+'<tr><td colspan="'+(span + 1)+'">Total geral · '+rows.length+(rows.length === 1 ? " veículo" : " veículos")+'</td><td class="n" colspan="2">'+nf(geral)+' kg</td></tr></tfoot></table>';
      var html = cab + corpo + rod, tit = (terc ? "Pesagem de terceiros · " + f.transp : "Relatório de pesagem") + " · " + periodo;
      $("rl-res").innerHTML = rows.length ? '<div class="mv-res"><h3>'+esc(tit)+'</h3><div class="mv-scroll">'+html.replace("<table>", '<table class="cd-tbl mv-rt">')+'</div></div>' : '<div class="cd-vazio"><b>Nada encontrado</b>Nenhum veículo atende a esses filtros.</div>';
      S.r = rows.length ? {tit:tit, html:html} : null; $("rl-print").disabled = !S.r;
    };
    $("rl-print").onclick = function(){ if(S.r) imprimir(S.r.tit, S.r.html); };
  }
  /* ---------- relatório gerencial: entradas por destino e finalidade ---------- */
  function telaRelDest(){
    var f = S.f, j = S.j;
    S.root.innerHTML = '<p class="sis-lead">Quantas entradas por destino e finalidade, no período. Entradas antigas, de antes do cadastro de destino, aparecem como “Não informado”.</p>'+
      '<div class="sis-box mv-box"><div class="fg">'+
      '<label><span>Data inicial</span><input type="date" id="rd-de" value="'+esc(f.de)+'"></label><label><span>Data final</span><input type="date" id="rd-ate" value="'+esc(f.ate)+'"></label>'+
      '<label><span>Destino</span><select id="rd-dest">'+opts(listaDest(), f.dest, "Todos os destinos")+'</select></label>'+
      '<label><span>Finalidade</span><select id="rd-fin">'+opts(listaFin(f.dest), f.fin, "Todas as finalidades")+'</select></label></div>'+
      '<div class="msg" id="rd-msg"></div><div class="btns"><button class="btn" id="rd-print" type="button" disabled>Imprimir</button><button class="btn pri" id="rd-ok" type="button">Gerar relatório</button></div></div><div id="rd-res"></div>';
    $("rd-dest").onchange = function(){ f.dest = this.value; f.fin = ""; $("rd-fin").innerHTML = opts(listaFin(f.dest), "", "Todas as finalidades"); };
    $("rd-ok").onclick = function(){
      f.de = $("rd-de").value; f.ate = $("rd-ate").value; f.dest = $("rd-dest").value; f.fin = $("rd-fin").value;
      if(f.de && f.ate && f.de > f.ate){ say("rd-msg", "A data inicial está depois da final.", true); return; }
      say("rd-msg", "");
      var de = f.de ? new Date(f.de + "T00:00:00") : null, ate = f.ate ? new Date(f.ate + "T23:59:59") : null;
      var rows = j.itens.filter(function(o){
        var d = dh(o.ent_em);
        if(f.dest && o.destino !== f.dest) return false; if(f.fin && o.finalidade !== f.fin) return false;
        if(de && (!d || d < de)) return false; if(ate && (!d || d > ate)) return false;
        return true;
      }).sort(function(a, b){ return (dh(a.ent_em) || 0) - (dh(b.ent_em) || 0); });
      var g = {}; rows.forEach(function(o){ var d = o.destino || "Não informado", fi = o.finalidade || "—"; (g[d] = g[d] || {})[fi] = (g[d][fi] || 0) + 1; });
      var ds = Object.keys(g).sort(function(a, b){ return a.localeCompare(b, "pt-BR"); });
      var resumo = '<table><thead><tr><th>Destino</th><th>Finalidade</th><th class="n">Entradas</th></tr></thead><tbody>'+ds.map(function(d){
        var fs = Object.keys(g[d]).sort(function(a, b){ return a.localeCompare(b, "pt-BR"); }), tot = fs.reduce(function(n, k){ return n + g[d][k]; }, 0);
        return fs.map(function(k){ return '<tr><td>'+esc(d)+'</td><td>'+esc(k)+'</td><td class="n">'+g[d][k]+'</td></tr>'; }).join("")+'<tr class="sub"><td colspan="2"><b>Total · '+esc(d)+'</b></td><td class="n"><b>'+tot+'</b></td></tr>';
      }).join("")+'</tbody><tfoot><tr><td colspan="2">Total geral</td><td class="n">'+rows.length+'</td></tr></tfoot></table>';
      var lista = '<table><thead><tr><th>Entrada</th><th>Data</th><th>Destino</th><th>Finalidade</th><th>Placa</th><th>Transportadora</th></tr></thead><tbody>'+rows.map(function(o){
        return '<tr><td>'+esc(o.nome)+'</td><td>'+esc(o.ent_em)+'</td><td>'+esc(o.destino || "Não informado")+'</td><td>'+esc(o.finalidade || "—")+'</td><td>'+esc(o.placa)+'</td><td>'+esc(o.transp || "")+'</td></tr>';
      }).join("")+'</tbody></table>';
      var periodo = (f.de ? "de " + f.de.split("-").reverse().join("/") : "") + (f.ate ? " até " + f.ate.split("-").reverse().join("/") : "") || "todo o período";
      var tit = "Entradas por destino e finalidade · " + periodo;
      $("rd-res").innerHTML = rows.length ? '<div class="mv-res"><h3>'+esc(tit)+'</h3><div class="mv-scroll">'+resumo.replace("<table>", '<table class="cd-tbl mv-rt">')+'</div><h3 style="margin-top:18px">Entradas do período</h3><div class="mv-scroll">'+lista.replace("<table>", '<table class="cd-tbl mv-rt">')+'</div></div>' : '<div class="cd-vazio"><b>Nada encontrado</b>Nenhuma entrada atende a esses filtros.</div>';
      S.r = rows.length ? {tit:tit, html:resumo + '<h2 style="margin-top:18px">Entradas do período</h2>' + lista} : null; $("rd-print").disabled = !S.r;
    };
    $("rd-print").onclick = function(){ if(S.r) imprimir(S.r.tit, S.r.html); };
  }
  return {ticket:ticket, entrada:registroEntrada, duplicar:duplicar, linha:linha, cabeca:cabeca, bi:bi, ico:IC, tela:tela, ativa:ativa, atualiza:atualiza, sair:function(){ S.item = ""; S.j = null; }};
})();
