/* =====================================================================================
   PRÉ-GATE: AUTORIZAÇÃO DE ENTRADA (js/pregate-destino.js)
   Tudo em um formulário só, nesta ordem: Motorista e Placa → veículo e transportadora → Tipo de entrada → dados da carga.
   · "Tipo de entrada" é um selectbox só com as finalidades; as de instalação aparecem uma vez só.
   · A lista NÃO fica aqui: vem do servidor (DESTINOS_FIN_ em apps-script/Code.gs, entregue em def.destinos), então a tela e a validação usam
     sempre a mesma lista. Formato: [{d:"Embarcação", f:["Embarque de Produtos", ...]}, ...]
   · Instalação portuária ou de terceiros o segundo campo, obrigatório, diz o local e se é do Porto ou de terceiros (Cadastros > Áreas; def.instalacoes = {porto:[...], terc:[...]}).
   Uso: DEST.entrada(lista, id, function(r){ ... })
   Depende de edit.js (dlg, post, say) e app.js (esc). Estilos: css/sistema.css (.pg-*).
   ===================================================================================== */
var DEST = (function(){
  /* ---------- autorização de entrada do Pré-Gate ---------- */
  function agoraBr(){ var n = new Date(), p = function(x){ return ("0" + x).slice(-2); }; return p(n.getDate()) + "/" + p(n.getMonth() + 1) + "/" + n.getFullYear() + " " + p(n.getHours()) + ":" + p(n.getMinutes()); }
  function col(j, k){ return j.def.cols.filter(function(c){ return c.k === k; })[0] || {}; }
  function opcoes(lista, atual, vazio){
    var h = '<option value="">' + esc(vazio) + '</option>';
    if(atual && lista.indexOf(atual) < 0) h += '<option value="' + esc(atual) + '" selected>' + esc(atual) + ' (fora da lista)</option>';
    return h + lista.map(function(t){ return '<option value="' + esc(t) + '"' + (t === atual ? " selected" : "") + '>' + esc(t) + '</option>'; }).join("");
  }
  
  /* finalidades que só nascem na Balança (ex.: desembarque de veículo rodando) não aparecem no Pré-Gate */
  function catalogo(j){
    var fora = (j.def && j.def.finBalanca) || [];
    return ((j.def && j.def.destinos) || []).map(function(g){ return {d: g.d, h: g.h, inst: g.inst || "", f: g.f.filter(function(x){ return fora.indexOf(x) < 0; })}; });
  }
  /* Listas de motoristas e veículos: baixadas UMA vez ao abrir a entrada (ao abrir a tela) e filtradas aqui mesmo, letra por letra, sem esperar o servidor. */
  var LST = null, LST_T = 0, LST_P = null;   /* LST: motoristas (só na memória: têm CPF) */
  var VEI = null, VEI_IDX = {}, VEI_T = 0, CK = "dockport_veiculos_" + location.pathname;   /* VEI: veículos, já com a chave de busca pronta; também guardados no aparelho (localStorage) para abrir instantâneo */
  function compilaVei(bruto){   /* aceita texto ("PLACA"), lista [placa, carreta, tipo, empresa] ou objeto {p,r,t,e}; a chave de busca é feita UMA vez aqui, não a cada tecla */
    VEI_IDX = {};
    return (bruto || []).map(function(x){
      var v = typeof x === "string" ? {p: x, r: "", t: ""} : Array.isArray(x) ? {p: x[0], r: x[1] || "", t: x[2] || ""} : x;
      v.k = pk(v.p); v.kc = pk(v.r); VEI_IDX[v.k] = v; return v;
    });
  }
  function lerCacheVei(){
    try { var c = JSON.parse(localStorage.getItem(CK) || "null"); if(c && c.v && c.v.length){ VEI = compilaVei(c.v); VEI_T = c.t || 0; } } catch(e){}
  }
  function gravaCacheVei(bruto){
    try { localStorage.setItem(CK, JSON.stringify({t: Date.now(), v: bruto})); } catch(e){}   /* sem espaço ou bloqueado: segue sem cache */
  }
  function carregaListas(){
    if(!VEI) lerCacheVei();                                   /* abre na hora com a lista da última vez; a atualização vem em segundo plano */
    if(LST && VEI && Date.now() - LST_T < 300000) return;     /* ainda válida (5 min) */
    if(LST_P) return;
    LST_P = post({acao: "pregate_listas"}).then(function(r){
      LST = {mot: r.motoristas || []}; LST_T = Date.now();
      VEI = compilaVei(r.veiculos); VEI_T = Date.now(); gravaCacheVei(r.veiculos); LST_P = null;
    }, function(){ LST_P = null; });   /* se falhar, a busca pelo servidor continua valendo */
  }
  function nk(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
  function pk(t){ return String(t == null ? "" : t).toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function filtraMot(q){
    var t = nk(q), dig = String(q).replace(/\D/g, ""), soNum = /^[\d.\-\s]+$/.test(q) && dig.length >= 3, ps = t.split(/\s+/).filter(Boolean), ini = [], meio = [];
    LST.mot.forEach(function(m){
      var n = nk(m.n);
      if(soNum){ if(String(m.c).replace(/\D/g, "").indexOf(dig) >= 0) ini.push(m); return; }
      if(!ps.every(function(p){ return n.indexOf(p) >= 0; })) return;
      if(n.indexOf(ps[0]) === 0) ini.push(m); else meio.push(m);
    });
    return ini.concat(meio).slice(0, 20);
  }
  function filtraVei(q){
    var k = pk(q), ini = [], meio = [];
    for(var i = 0; i < VEI.length; i++){
      var v = VEI[i], a = v.k.indexOf(k), c = v.kc ? v.kc.indexOf(k) : -1;
      if(a === 0 || c === 0) ini.push(v); else if(a > 0 || c > 0) meio.push(v);
      if(ini.length >= 20) break;   /* já tem 20 que começam com o texto: não precisa varrer o resto */
    }
    return ini.concat(meio).slice(0, 20);
  }
  var PRE = null;
  function entrada(j, id, cb, pre){
    PRE = pre || null;   /* {embarcacao, ce}: vem da Operação de descarga */
    var rec = id ? j.itens.filter(function(o){ return o.id === id; })[0] : null;
    if(id && !rec) return;
    if(j.podeEditar) carregaListas();
    formulario(j, rec, cb);
  }

  function instalacoes(j){ return (j.def && j.def.instalacoes) || {porto: [], terc: []}; }
  /* Embarcações do line-up que ainda estão no porto ou chegando (programada, ao largo, atracada): vêm do servidor em def.navios = [{n, s}] */
  function norm(t){ return String(t || "").trim().toLowerCase(); }
  function navios(j, atual){
    var l = (j.def && j.def.navios) || [], tem = !atual || l.some(function(x){ return norm(x.n) === norm(atual); });
    return '<option value="">Selecione…</option>' + (tem ? "" : '<option value="' + esc(atual) + '" selected>' + esc(atual) + ' (fora do line-up)</option>') +
      l.map(function(x){ return '<option value="' + esc(x.n) + '"' + (norm(x.n) === norm(atual) ? " selected" : "") + '>' + esc(x.n) + (x.s ? " · " + esc(x.s) : "") + '</option>'; }).join("");
  }
  /* documentos (lotes liberados e com saldo) da embarcação escolhida; vêm do servidor em def.cols[ce].lbl (cada um com e = embarcação) */
  function lotes(j, emb, atual){
    var l = (col(j, "ce").lbl || []).filter(function(x){ return norm(x.e || String(x.g || "").split(" · viagem ")[0]) === norm(emb); });
    if(!emb) return '<option value="">Escolha a embarcação primeiro</option>';
    return (l.length ? '<option value="">Selecione…</option>' : '<option value="">Nenhum documento liberado para esta embarcação</option>') +
      (atual && !l.some(function(x){ return x.v === atual; }) ? '<option value="' + esc(atual) + '" selected>' + esc(atual) + '</option>' : "") +
      l.map(function(x){ return '<option value="' + esc(x.v) + '"' + (x.v === atual ? " selected" : "") + '>' + esc(x.t) + '</option>'; }).join("");
  }
  /* Documentos (lotes liberados) para carga em instalação portuária: o cliente é escolhido primeiro e a lista mostra só os documentos dele */
  function lotesPorto(j, cliente, atual){
    var l = cliente ? (col(j, "ce").lbl || []).filter(function(x){ return norm(x.c) === norm(cliente); }) : [];
    return (l.length ? '<option value="">Selecione…</option>' : '<option value="">' + (cliente ? "Nenhum documento liberado para este cliente" : "Escolha o cliente primeiro") + '</option>') +
      (atual && !l.some(function(x){ return x.v === atual; }) ? '<option value="' + esc(atual) + '" selected>' + esc(atual) + '</option>' : "") +
      l.map(function(x){ return '<option value="' + esc(x.v) + '"' + (x.v === atual ? " selected" : "") + '>' + esc(x.t + (x.e ? " · " + x.e : "")) + '</option>'; }).join("");
  }
  /* Texto do tipo de entrada, sem repetir o título do grupo: "Embarque de Produtos", "Retirada de carga no Armazém 1" */
  function rotulo(d, f, i){
    if(!i) return f || d || "";
    var p = String(i).split(/\s+/)[0].toLowerCase(), art = /(a|ção|são)$/.test(p) ? "na" : "no";
    return (f ? f + " " + art + " " : "") + i;
  }
  /* finalidades de instalação (Porto e terceiros), sem repetir */
  function finInst(cat){
    var l = [];
    cat.forEach(function(g){ if(g.inst) g.f.forEach(function(x){ if(l.indexOf(x) < 0) l.push(x); }); });
    return l;
  }
  /* selectbox "Tipo de entrada": Porto e terceiros dividem uma única lista de finalidades; quem é o local é escolhido no campo seguinte. Valor = destino|finalidade ("*" = instalação) */
  function opcoesTipo(cat, d, f){
    var achou = false, posInst = false;
    function eInst(dd){ return cat.some(function(g){ return g.d === dd && g.inst; }); }
    function op(dd, x){
      var on = x === f && (dd === "*" ? eInst(d) : dd === d); if(on) achou = true;
      return '<option value="' + esc(dd + "|" + x) + '"' + (on ? " selected" : "") + '>' + esc(x) + '</option>';
    }
    function grupo(t, itens){ return '<optgroup label="' + esc(t) + '">' + itens + '</optgroup>'; }
    var h = cat.map(function(g){
      if(!g.inst) return grupo(g.d, g.f.map(function(x){ return op(g.d, x); }).join(""));
      if(posInst) return "";
      posInst = true;
      return grupo("Instalações", finInst(cat).map(function(x){ return op("*", x); }).join(""));
    }).join("");
    return '<option value="">Selecione…</option>' + (d && !achou ? '<option value="' + esc(d + "|" + f) + '" selected>' + esc(f || d) + '</option>' : "") + h;
  }
  function formulario(j, rec, cb){
    var cat = catalogo(j), ro = !j.podeEditar, r0 = rec || {};
    var S = {d: r0.destino || "", i: r0.instalacao || "", f: r0.finalidade || ""};
    function tipoInst(){ var g = cat.filter(function(x){ return x.d === S.d; })[0]; return g && g.inst || ""; }   /* "porto", "terc" ou "" */
    var pedeLocal = !!tipoInst();   /* a finalidade escolhida é de instalação: o destino (Porto ou terceiros) vem do local */
    var transps = col(j, "transp").op || [], tiposV = col(j, "tipo_veic").o || [], dis = ro ? " disabled" : "";
    var dg = dlg('<h2>' + (rec ? "Autorização nº " + esc(r0.nome) : "Nova entrada") + '</h2>' +
      '<div class="pg-pane"><div class="fg">' +
        '<label><span>Autorização nº</span><input value="' + esc(rec ? r0.nome : "[Auto]") + '" disabled></label>' +
        '<label><span>Data</span><input value="' + esc(rec && r0.ent_em ? r0.ent_em : agoraBr()) + '" disabled></label>' +
        '<label class="w pg-mot"><span>Motorista (digite o nome ou o CPF)</span><input data-k="motorista" id="pg-mot" maxlength="80" value="' + esc(r0.motorista) + '" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="pg-sug"' + dis + '>' +
          '<input type="hidden" data-k="mot_cpf" id="pg-cpf" value="' + esc(r0.mot_cpf) + '"><ul class="pg-sug" id="pg-sug" role="listbox" hidden></ul><small class="pg-cpf" id="pg-cpf-i"></small></label>' +
        '<div class="w pg-viag" id="pg-viag" hidden></div>' +
        '<label class="pg-mot"><span>Placa * (digite para buscar no cadastro)</span><input data-k="placa" id="pg-placa" maxlength="12" value="' + esc(r0.placa) + '" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase" role="combobox" aria-expanded="false" aria-controls="pg-sug-p"' + dis + '>' +
          '<ul class="pg-sug" id="pg-sug-p" role="listbox" hidden></ul></label>' +
        '<label><span>Tipo de veículo</span><select data-k="tipo_veic"' + dis + '>' + opcoes(tiposV, r0.tipo_veic || "", "Selecione…") + '</select></label>' +
        '<label class="w"><span>Transportadora</span><select data-k="transp"' + dis + '>' + opcoes(transps, r0.transp || "", "Selecione…") + '</select></label>' +
        '<label class="w"><span>Tipo de entrada *</span><select id="pg-tipo"' + dis + '>' + opcoesTipo(cat, S.d, S.f) + '</select></label>' +
        '<label class="w" id="pg-inst-w" hidden><span>Local (Porto ou terceiros) *</span><select id="pg-inst"' + dis + '></select></label>' +
        '<label class="w" id="pg-emb-w" hidden><span>Embarcação (programada, ao largo ou atracada) *</span><select data-k="embarcacao" id="pg-emb"' + dis + '>' + navios(j, r0.embarcacao) + '</select></label>' +
        '<label class="w" id="pg-ce-w" hidden><span>Documento da carga *</span><select data-k="ce" id="pg-ce"' + dis + '>' + lotes(j, r0.embarcacao, r0.ce) + '</select></label>' +
        '<label id="pg-cli-w" hidden><span id="pg-cli-t">Cliente</span><select data-k="cliente" id="pg-cli"' + dis + '>' + opcoes(col(j, "cliente").op || [], r0.cliente || "", "Selecione…") + '</select></label>' +
        '<label class="w" id="pg-ce2-w" hidden><span>Documento</span><select data-k="ce" id="pg-ce2"' + dis + '>' + lotesPorto(j, r0.cliente, r0.ce) + '</select></label>' +
        '<label id="pg-prod-w" hidden><span>Produto</span><select data-k="produto" id="pg-prod"' + dis + '>' + opcoes(col(j, "produto").op || [], r0.produto || "", "Selecione…") + '</select></label>' +
        '<label class="w"><span>Observações</span><textarea class="cd-ta" data-k="obs" maxlength="300"' + dis + '>' + esc(r0.obs) + '</textarea></label>' +
      '</div></div>' +
      '<div class="msg" id="pg-msg"></div><div class="btns"><button class="btn" type="button" data-x>' + (ro ? "Fechar" : "Cancelar") + '</button>' + (ro ? "" : '<button class="btn pri" type="button" id="pg-ok">Salvar</button>') + '</div>', true);

    var selEmb = dg.querySelector("#pg-emb"), selCe = dg.querySelector("#pg-ce");
    function semLotes(){ var e = selEmb.value; return !!e && !((j.def && j.def.lotes) || []).some(function(l){ return norm(l.e) === norm(e); }); }   /* embarcação sem lotes: lança sem documento */
    function precisaDoc(){ return S.d === "Embarcação" && S.f === "Descarga de Produtos" && !semLotes(); }   /* só a descarga de produtos busca documento */
    var selTipo = dg.querySelector("#pg-tipo"), selInst = dg.querySelector("#pg-inst");
    function pintaInst(){   /* instalação: obriga a escolher o local, dizendo se é do Porto ou de terceiros */
      dg.querySelector("#pg-inst-w").hidden = !pedeLocal;
      if(!pedeLocal){ S.i = ""; return; }
      var achou = false, h = cat.filter(function(g){ return g.inst && g.f.indexOf(S.f) >= 0; }).map(function(g){
        var quem = g.inst === "terc" ? "Terceiros" : "Porto";
        return (instalacoes(j)[g.inst] || []).map(function(x){
          var on = g.d === S.d && x.n === S.i; if(on) achou = true;
          return '<option value="' + esc(g.d + "|" + x.n) + '"' + (on ? " selected" : "") + '>' + esc(quem + " - " + x.n) + '</option>';
        }).join("");
      }).join("");
      var atual = S.i && !achou ? '<option value="' + esc(S.d + "|" + S.i) + '" selected>' + esc(S.i) + ' (fora da lista)</option>' : "";
      selInst.innerHTML = '<option value="">' + (h ? "Selecione…" : "Nenhum local cadastrado em Cadastros > Áreas") + '</option>' + atual + h;
    }
    function pintaTipo(){
      pintaInst();
      dg.querySelector("#pg-emb-w").hidden = S.d !== "Embarcação";
      dg.querySelector("#pg-ce-w").hidden = !precisaDoc();
      if(S.d !== "Embarcação") selEmb.value = "";
      if(!precisaDoc()) selCe.value = "";
      pintaCarga();
    }
    var selCe2 = dg.querySelector("#pg-ce2"), selCli = dg.querySelector("#pg-cli"), selProd = dg.querySelector("#pg-prod");
    function retPorto(){ return tipoInst() === "porto" && S.f === "Retirada de carga"; }   /* caminhão busca carga do Porto: precisa do cliente */
    function comCarga(){ return !!tipoInst() && S.f !== "Serviços"; }                       /* entrega, retirada ou transferência de carga em instalação */
    function poeOpcao(sl, v){ if(!v) return; if(!Array.prototype.some.call(sl.options, function(o){ return o.value === v; })){ var o = document.createElement("option"); o.value = v; o.textContent = v; sl.appendChild(o); } sl.value = v; }
    function lote(){ return (col(j, "ce").lbl || []).filter(function(x){ return x.v === selCe2.value; })[0]; }
    function pintaCarga(){   /* escolhe o cliente; em instalação portuária aparecem os documentos dele; o documento escolhido define o produto */
      var c = comCarga(), porto = tipoInst() === "porto", lt = porto && selCe2.value ? lote() : null;
      dg.querySelector("#pg-ce2-w").hidden = !(c && porto);
      dg.querySelector("#pg-cli-w").hidden = !c; dg.querySelector("#pg-prod-w").hidden = !c;
      dg.querySelector("#pg-cli-t").textContent = retPorto() ? "Cliente *" : "Cliente";
      if(!(c && porto)) selCe2.value = "";
      selCli.disabled = ro; selProd.disabled = ro || !!lt;   /* com o documento escolhido, o produto vem dele */
    }
    function pintaLote(){   /* trocou o cliente: a lista de documentos acompanha; se o escolhido não é dele, sai */
      var at = selCe2.value, x = at ? lote() : null; if(x && norm(x.c) !== norm(selCli.value)) at = "";
      selCe2.innerHTML = lotesPorto(j, selCli.value, at); selCe2.value = at;
    }
    function escolheLote(){
      var x = selCe2.value ? lote() : null;
      if(x){ poeOpcao(selCli, x.c); poeOpcao(selProd, x.p); }
      pintaCarga();
    }
    function pintaDocs(){ selCe.innerHTML = lotes(j, selEmb.value, ""); }   /* trocou a embarcação: puxa os documentos dela */
    function ler(){
      var o = {}; if(rec) Object.keys(rec).forEach(function(k){ o[k] = rec[k]; });   /* o servidor grava o registro inteiro: o que não está nesta tela segue como estava */
      Array.prototype.forEach.call(dg.querySelectorAll("[data-k]"), function(f){ if(f.closest("[hidden]")) return; o[f.getAttribute("data-k")] = f.type === "checkbox" ? (f.checked ? "Sim" : "") : f.value; });
      if(!precisaDoc() && !(comCarga() && tipoInst() === "porto")) o.ce = "";
      if(S.d !== "Embarcação" && rec && rec.destino === "Embarcação") o.embarcacao = "";   /* mudou o destino: a embarcação anterior sai */
      o.destino = S.d; o.finalidade = S.f; o.instalacao = tipoInst() ? S.i : "";
      return o;
    }
    selTipo.onchange = function(){
      var p = selTipo.value.split("|"), d = p[0] || "";
      S.f = p[1] || ""; pedeLocal = d === "*";
      if(pedeLocal){   /* mantém o local já escolhido, se ele aceita a nova finalidade */
        if(!cat.some(function(g){ return g.d === S.d && g.inst && g.f.indexOf(S.f) >= 0; })){ S.d = ""; S.i = ""; }
      } else { S.d = d; S.i = ""; }
      pintaTipo();
    };
    selInst.onchange = function(){ var v = selInst.value, k = v.indexOf("|"); S.d = k < 0 ? "" : v.slice(0, k); S.i = k < 0 ? "" : v.slice(k + 1); pintaTipo(); };
    selEmb.onchange = function(){ pintaDocs(); dg.querySelector("#pg-ce-w").hidden = !precisaDoc(); if(!precisaDoc()) selCe.value = ""; };
    if(PRE && !rec){ var p0 = PRE; PRE = null; setTimeout(function(){   /* aberto pela Operação de descarga: navio e lote já escolhidos */
      selTipo.value = "Embarcação|Descarga de Produtos"; if(!selTipo.value) return; selTipo.onchange();
      selEmb.value = Array.prototype.map.call(selEmb.options, function(o){ return o.value; }).filter(function(v){ return v.toUpperCase() === p0.embarcacao.toUpperCase(); })[0] || "";
      pintaDocs(); selCe.value = p0.ce; if(selCe.onchange) selCe.onchange();
    }, 0); }
    selCli.onchange = function(){ if(tipoInst() === "porto"){ pintaLote(); pintaCarga(); } };
    selCe2.onchange = escolheLote;

    /* Sugestões do cadastro (Motorista e Placa). Ao digitar, o servidor procura em Cadastros e a lista aparece embaixo do campo; escolher um item preenche o campo e o que dá para completar.
       Enquanto busca aparece "Buscando…"; se der erro (sem conexão, servidor desatualizado) o motivo aparece na própria lista, em vez de não acontecer nada. Texto digitado e não escolhido segue valendo. */
    function sugestao(cf){
      var input = cf.input, ul = cf.ul, tm = 0, nm = 0, res = [], ativo = -1;
      function fecha(){ ul.hidden = true; input.setAttribute("aria-expanded", "false"); ativo = -1; }
      function abre(){ ul.hidden = false; input.setAttribute("aria-expanded", "true"); ativo = -1; if(ul.scrollIntoView) ul.scrollIntoView({block:"nearest"}); }
      function aviso(t){ ul.innerHTML = '<li class="pg-sug-vz">' + esc(t) + '</li>'; abre(); }
      function mostra(){ ul.innerHTML = res.map(function(x, i){ return '<li role="option" data-i="' + i + '">' + cf.linha(x) + '</li>'; }).join(""); abre(); }
      function marca(){ Array.prototype.forEach.call(ul.children, function(li, i){ li.classList.toggle("on", i === ativo); li.setAttribute("aria-selected", i === ativo); }); if(ul.children[ativo] && ul.children[ativo].scrollIntoView) ul.children[ativo].scrollIntoView({block:"nearest"}); }
      function escolhe(i){ var x = res[i]; if(!x) return; fecha(); cf.escolhe(x); }
      input.addEventListener("input", function(){
        clearTimeout(tm); var q = input.value.trim();
        if(!cf.minimo(q)){ nm++; res = []; fecha(); return; }
        clearTimeout(tm);
        if(!cf.pronto() && cf.local && LST_P){   /* lista ainda baixando: espera (não dispara uma busca lenta por letra) e refaz a busca quando chegar */
          var n0 = ++nm; res = []; aviso("Carregando o cadastro…");
          LST_P.then(function(){ if(n0 === nm) input.dispatchEvent(new Event("input")); });
          return;
        }
        if(cf.pronto() && cf.local){
          res = cf.local(q); if(res.length){ nm++; mostra(); return; }
          if(cf.fresco()){ nm++; res = []; aviso(cf.vazio); carregaListas(); return; }   /* lista recente e sem a placa: responde na hora (e já atualiza em segundo plano, caso tenha sido cadastrada há pouco) */
        }   /* lista antiga: confere no servidor */
        var n = ++nm; res = []; aviso("Buscando…");
        tm = setTimeout(function(){
          post(cf.pedido(q)).then(function(r){
            if(n !== nm) return;
            res = cf.lista(r) || [];
            if(!res.length){ aviso(cf.vazio); return; }
            mostra();
          }, function(e){ if(n === nm){ res = []; aviso("Não foi possível buscar agora: " + (e && e.message ? e.message : "erro desconhecido") + "."); } });
        }, 250);
      });
      input.addEventListener("keydown", function(e){
        if(ul.hidden || !res.length) return;
        if(e.key === "ArrowDown"){ e.preventDefault(); ativo = Math.min(res.length - 1, ativo + 1); marca(); }
        else if(e.key === "ArrowUp"){ e.preventDefault(); ativo = Math.max(0, ativo - 1); marca(); }
        else if(e.key === "Enter" && ativo >= 0){ e.preventDefault(); escolhe(ativo); }
        else if(e.key === "Escape"){ e.stopPropagation(); fecha(); }
      });
      ul.addEventListener("mousedown", function(e){ var li = e.target.closest("li[data-i]"); if(li){ e.preventDefault(); escolhe(+li.getAttribute("data-i")); } });   /* mousedown: antes de o campo perder o foco */
      input.addEventListener("blur", function(){ setTimeout(fecha, 150); });
    }
    function preenche(k, v){   /* completa o campo só se estiver em branco (e, nas listas, só se o valor existir nas opções) */
      var f = dg.querySelector('[data-k="' + k + '"]'); if(!f || !v || f.value) return;
      if(f.tagName === "SELECT"){ if(Array.prototype.some.call(f.options, function(o){ return o.value === v; })) f.value = v; } else f.value = v;
    }
    /* Últimas viagens do motorista escolhido: tocar em uma preenche o formulário (placa, tipo de entrada, embarcação, cliente, produto…) provisoriamente, para o operador só conferir e ajustar. */
    var boxV = dg.querySelector("#pg-viag");
    function ponta(sl, v){ if(!v) return false; var ok = Array.prototype.some.call(sl.options, function(o){ return o.value === v; }); if(ok) sl.value = v; return ok; }
    function aplicaViagem(v){
      var inP = dg.querySelector("#pg-placa"); inP.value = v.placa; ponta(dg.querySelector('[data-k="tipo_veic"]'), v.tipo_veic); ponta(dg.querySelector('[data-k="transp"]'), v.transp);
      var inst = cat.some(function(g){ return g.d === v.destino && g.inst; }), chave = (inst ? "*" : v.destino) + "|" + v.finalidade;
      selTipo.value = chave;
      if(selTipo.value !== chave){ say("pg-msg", "O tipo de entrada dessa viagem não existe mais. Escolha o tipo de entrada.", true); return; }
      selTipo.onchange();
      if(inst){ ponta(selInst, v.destino + "|" + v.instalacao); selInst.onchange(); }
      if(v.destino === "Embarcação"){ if(ponta(selEmb, v.embarcacao)){ pintaDocs(); ponta(selCe, v.ce); } }
      if(comCarga()){ ponta(selCli, v.cliente); if(tipoInst() === "porto"){ pintaLote(); pintaCarga(); ponta(selCe2, v.ce); if(selCe2.value) escolheLote(); } ponta(selProd, v.produto); }
      say("pg-msg", "Dados preenchidos da viagem de " + (v.em || "antes") + ". Confira antes de salvar.");
    }
    function viagens(m){
      if(!boxV || rec) return; boxV.hidden = true; boxV.innerHTML = "";
      post({acao: "motorista_viagens", nome: m.n, cpf: m.c || ""}).then(function(r){
        var l = (r && r.viagens) || []; if(!l.length || inMot.value !== m.n) return;
        boxV.innerHTML = '<b>Últimas viagens de ' + esc(m.n) + ' · toque para repetir</b>' + l.map(function(v, i){
          var t = rotulo(v.destino, v.finalidade, v.instalacao);
          return '<button type="button" class="pg-v" data-i="' + i + '"><span>' + esc(v.placa || "—") + (v.transp ? " · " + esc(v.transp) : "") + '</span><small>' + esc(t) + (v.embarcacao ? " · " + esc(v.embarcacao) : "") + (v.cliente ? " · " + esc(v.cliente) : "") + (v.em ? " · " + esc(v.em) : "") + '</small></button>';
        }).join("");
        boxV.hidden = false;
        boxV.onclick = function(e){ var b = e.target.closest(".pg-v"); if(b) aplicaViagem(l[+b.getAttribute("data-i")]); };
      }, function(){});   /* sem conexão ou servidor antigo: a lista só não aparece */
    }
    var inMot = dg.querySelector("#pg-mot"), inCpf = dg.querySelector("#pg-cpf"), cpfI = dg.querySelector("#pg-cpf-i");
    function mascara(c){ var d = String(c || "").replace(/\D/g, ""); return d.length === 11 ? "•••." + d.slice(3, 6) + "." + d.slice(6, 9) + "-••" : (c || ""); }
    function infoCpf(){ cpfI.textContent = inCpf.value ? "CPF vinculado: " + mascara(inCpf.value) : ""; }
    infoCpf();
    if(!ro){
      /* Motorista: nome ou CPF. Escolher grava também o CPF, que separa os homônimos. */
      inMot.addEventListener("input", function(){ inCpf.value = ""; infoCpf(); if(boxV) boxV.hidden = true; });   /* mudou o texto: o CPF escolhido antes não vale mais */
      sugestao({
        input: inMot, ul: dg.querySelector("#pg-sug"),
        minimo: function(q){ return q.replace(/\D/g, "").length >= 3 || q.length >= 2; },
        pedido: function(q){ return {acao: "motorista_buscar", q: q}; },
        lista: function(r){ return r.motoristas; },
        local: filtraMot, pronto: function(){ return !!LST; }, fresco: function(){ return Date.now() - LST_T < 300000; },
        linha: function(m){ return '<b>' + esc(m.n) + '</b><span>' + (m.c ? "CPF " + esc(mascara(m.c)) : "sem CPF no cadastro") + (m.e ? " · " + esc(m.e) : "") + '</span>'; },
        vazio: "Ninguém encontrado no cadastro de Motoristas. O nome digitado será cadastrado automaticamente ao salvar.",
        escolhe: function(m){ inMot.value = m.n; inCpf.value = m.c || ""; infoCpf(); preenche("transp", m.e); viagens(m); }   /* a empresa do motorista preenche a transportadora, se estiver em branco */
      });
      /* Placa: placa do cavalo. Ao escolher (ou digitar uma placa completa e sair do campo), o Tipo de veículo e a Transportadora se preenchem sozinhos, a partir do cadastro e da última entrada dessa placa. */
      var inPla = dg.querySelector("#pg-placa"), ULT = "", AUTO = {};
      function limpaAuto(){   /* trocou de placa: o que foi preenchido sozinho para a placa anterior sai (o que a pessoa mexeu fica) */
        Object.keys(AUTO).forEach(function(k){ var f = dg.querySelector('[data-k="' + k + '"]'); if(f && f.value === AUTO[k]) f.value = ""; });
        AUTO = {};
      }
      function poe(k, v){ var f = dg.querySelector('[data-k="' + k + '"]'); if(!v || !f || f.value) return; preenche(k, v); if(f.value === v) AUTO[k] = v; }
      function completaPlaca(placa, tipoCad){
        if(rec) return;                                        /* editando uma autorização já salva: não mexe no que está lá */
        var k = pk(placa); if(k.length < 5 || k === ULT) return;
        ULT = k; limpaAuto(); poe("tipo_veic", tipoCad);       /* o tipo do cadastro entra na hora; o resto vem do histórico */
        post({acao: "veiculo_ultimo", placa: placa}).then(function(r){
          if(pk(inPla.value) !== k) return;                    /* já mudou a placa enquanto buscava */
          var u = (r && r.ultimo) || {}; poe("tipo_veic", u.t); poe("transp", u.e);
        }, function(){ ULT = ""; });                           /* servidor antigo ou sem conexão: o preenchimento automático só não acontece */
      }
      inPla.addEventListener("input", function(){ var k = pk(inPla.value); if(k !== ULT && VEI_IDX[k]) completaPlaca(inPla.value, VEI_IDX[k].t); });   /* digitou uma placa que existe no cadastro: preenche sem precisar escolher na lista */
      inPla.addEventListener("blur", function(){ completaPlaca(inPla.value, ""); });                                                                       /* placa fora do cadastro: ainda usa o histórico de entradas */
      sugestao({
        input: inPla, ul: dg.querySelector("#pg-sug-p"),
        minimo: function(q){ return q.replace(/[^A-Za-z0-9]/g, "").length >= 2; },
        pedido: function(q){ return {acao: "veiculo_buscar", q: q.toUpperCase()}; },
        lista: function(r){ return r.veiculos; },
        local: filtraVei, pronto: function(){ return !!VEI; }, fresco: function(){ return Date.now() - VEI_T < 300000; },
        linha: function(v){ return '<b>' + esc(v.p) + '</b><span>' + [v.r ? "carreta " + esc(v.r) : "", esc(v.t)].filter(Boolean).join(" · ") + '</span>'; },
        vazio: "Nenhum veículo com essa placa no cadastro de Veículos. A placa digitada será cadastrada automaticamente ao salvar.",
        escolhe: function(v){ inPla.value = v.p; completaPlaca(v.p, v.t); }
      });
    }
    var ok = dg.querySelector("#pg-ok");
    if(ok) ok.onclick = function(){
      var o = ler();
      if(!String(o.placa || "").trim()){ say("pg-msg", "Preencha: Placa do veículo.", true); return; }
      if(pedeLocal && !S.d){ say("pg-msg", "Escolha o local (Porto ou terceiros).", true); return; }
      if(!rec && (!S.d || !S.f)){ say("pg-msg", "Escolha o tipo de entrada (destino e finalidade).", true); return; }
      if(!ro && tipoInst() && !S.i && (!rec || S.d !== rec.destino)){ say("pg-msg", "Escolha o local " + (tipoInst() === "terc" ? "de terceiros." : "no Porto."), true); return; }
      if(S.d === "Embarcação" && !o.embarcacao){ say("pg-msg", "Escolha a embarcação.", true); return; }
      if(retPorto() && !o.ce && !o.cliente){ say("pg-msg", "Retirada de carga: escolha o cliente.", true); return; }
      if(precisaDoc() && !o.ce){ say("pg-msg", "Escolha o documento da carga.", true); return; }
      ok.disabled = true; say("pg-msg", "Salvando…");
      post({acao: "cad_salvar", ent: "movimentos", registro: o}).then(function(r){ dg.close(); cb(r); }, function(e){ ok.disabled = false; say("pg-msg", e.message, true); });
    };
    pintaTipo();
    if(selCe2.value) escolheLote();
    var f1 = dg.querySelector('[data-k="motorista"]'); if(f1 && !ro && !rec && window.matchMedia("(min-width:861px)").matches) f1.focus();
  }
  return {entrada:entrada, rotulo:rotulo, preparar:carregaListas};   /* preparar: baixa a lista de motoristas e veículos antes de a pessoa abrir "Nova entrada" */
})();
