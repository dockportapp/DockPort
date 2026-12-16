/* =====================================================================================
   PRÉ-GATE: DESTINO DO VEÍCULO E FINALIDADE DA ENTRADA (js/pregate-destino.js)
   Passo a passo em uma janela: 1) Para onde o veículo vai?  2) Qual a finalidade da entrada?  3) Resumo da operação.
   · O veículo do Pré-Gate sempre vem de fora do porto: não existe "origem".
   · A lista de destinos e finalidades NÃO fica aqui: vem do servidor (DESTINOS_FIN_ em apps-script/Code.gs, entregue em def.destinos),
     então a tela e a validação usam sempre a mesma lista. Formato: [{d:"Embarcação", f:["Embarque de Produtos", ...]}, ...]
   · As finalidades mostradas são só as do destino escolhido. Ao trocar de destino, uma finalidade que não vale mais é limpa.
   Uso: DEST.abrir(catalogo, {destino, instalacao, finalidade} ou null, function(sel){ ... }, instalacoes)  → sel = {destino, instalacao, finalidade}
   · Destino "Instalação portuária" ou "Instalação de terceiros" (no servidor: inst:'porto'|'terc' em DESTINOS_FIN_) ganha uma etapa a mais, entre o destino e a
     finalidade: escolher QUAL instalação. A lista vem de Cadastros > Áreas (servidor: def.instalacoes = {porto:[...], terc:[...]}); terceiros = áreas com contrato
     (arrendadas, cedidas...) dentro da zona primária. O Tipo de entrada então fica  Destino → Instalação → Finalidade.
   · O "Tipo de entrada" é o resultado das duas escolhas, mostrado sempre como  Destino → Finalidade  (seta entre eles).
   · DEST.entrada(lista, id, function(r){ ... }) abre a AUTORIZAÇÃO DE ENTRADA enxuta do Pré-Gate, numa tela só: Autorização nº, Data, Tipo de entrada,
     Embarcação (se o destino for embarcação: lista do line-up programada/ao largo/atracada), Documento da carga (DI/DUIMP liberada daquela embarcação,
     só na descarga de carga), Transportadora, Motorista, Placa, Tipo de veículo, Placa da carreta, Bi-trem, Lacre e Observações. Entrada nova começa pelas duas perguntas.
   Depende de edit.js (dlg, post, say) e app.js (esc). Estilos: css/sistema.css (.dp-* e .pg-*).
   ===================================================================================== */
var DEST = (function(){
  /* Descrições curtas (aparecem embaixo do botão). A do destino vem do servidor (h) quando existir; estas são o complemento. Para mudar o texto, edite aqui. */
  var DESC_D = {"Embarcação":"Navio atracado ou fundeado", "Instalação portuária":"Pátio, cais, armazém, administração ou oficina", "Instalação de terceiros":"Pátio ou armazém de terceiros", "Balança":"Pesagem avulsa de veículo"};
  var DESC_F = {"Embarque de Produtos":"Produtos do veículo vão para o navio", "Descarga de Produtos":"Produtos do navio vêm para o veículo",
    "Embarque de veículo (rodando)":"O próprio veículo embarca no navio", "Desembarque de veículo (rodando)":"O próprio veículo desembarca do navio",
    "Embarque de Passageiros":"Ônibus ou van levando passageiros para o navio", "Reparo":"Provisões, peças e serviços de manutenção",
    "Abastecimento":"Fornecimento de combustível ou água", "Retirada de óleo":"Recolhimento de resíduo oleoso da embarcação", "Retirada de lixo":"Recolhimento de lixo da embarcação", "Entrega de carga":"Veículo traz carga para deixar", "Retirada de carga":"Veículo vem buscar carga",
    "Transferência/remanejamento de carga":"Carga muda de local ou de posição", "Serviços":"Serviço prestado no local",
    "Outros":"Não se enquadra nas demais opções"};
  /* Tipo de entrada = Destino → Finalidade */
  var SETA = '<i class="dp-seta" aria-hidden="true">→</i>';
  function via(d, f, i){ return '<div class="dp-via" role="group" aria-label="Tipo de entrada: '+esc(d)+(i ? ', '+esc(i) : '')+' para '+esc(f)+'"><b>'+esc(d)+'</b>'+(i ? SETA+'<b>'+esc(i)+'</b>' : '')+SETA+'<b>'+esc(f)+'</b></div>'; }
  function abrir(cat, ini, cb, inst){
    cat = cat || []; inst = inst || {};
    var S = {d: ini && ini.destino || "", i: ini && ini.instalacao || "", f: ini && ini.finalidade || "", p: 1};   /* p: 1 destino · 2 instalação (só instalações) · 3 finalidade · 4 resumo */
    function grupo(){ return cat.filter(function(x){ return x.d === S.d; })[0]; }
    function tipoInst(){ var g = grupo(); return g && g.inst || ""; }   /* "porto", "terc" ou "" (destino sem escolha de instalação) */
    function listaInst(){ return inst[tipoInst()] || []; }
    function total(){ return tipoInst() ? 3 : 2; }
    function nomeInst(){ return tipoInst() === "terc" ? "instalação de terceiros" : "instalação portuária"; }
    /* a finalidade guardada só vale se pertence ao destino escolhido */
    function limpa(){ var g = grupo(); if(!g || g.f.indexOf(S.f) < 0) S.f = ""; }
    function unica(){ var g = grupo(); if(g && g.f.length === 1) S.f = g.f[0]; }   /* destino com uma só finalidade (ex.: Balança): não pergunta, já assume */
    limpa(); unica();
    if(!tipoInst()) S.i = "";
    if(S.d && S.f && (!tipoInst() || S.i)) S.p = 4;   /* já tem tudo (ex.: ao alterar): abre direto no resumo, com "Voltar e corrigir" */

    var dg = dlg('<div id="dp-w"></div>');
    var w = dg.querySelector("#dp-w");

    /* dicas (opcional): descrição curta mostrada embaixo do nome, por posição */
    function botoes(lista, atual, attr, dicas){
      return lista.map(function(t, i){
        var d = dicas && dicas[i];
        return '<button type="button" class="dp-op'+(t === atual ? " on" : "")+'" '+attr+'="'+i+'" aria-pressed="'+(t === atual)+'">'+
          '<span class="dp-t">'+esc(t)+'</span>'+(d ? '<span class="dp-d">'+esc(d)+'</span>' : "")+'</button>';
      }).join("");
    }
    /* texto pequeno embaixo do nome da instalação: tipo da área, código do PDZ e, em terceiros, arrendatária e contrato */
    function descInst(x){ return [x.t, x.k ? "PDZ " + x.k : "", x.e, x.c].filter(Boolean).join(" · "); }
    function ver(){
      var g = grupo(), h = "";
      if(S.p === 1){
        h = '<h2>Para onde o veículo vai?</h2><p class="dp-lead">Passo 1 de '+total()+' · toque no destino</p>'+
          '<div class="dp-grid" role="group" aria-label="Destino do veículo">'+botoes(cat.map(function(x){ return x.d; }), S.d, "data-d", cat.map(function(x){ return x.h || DESC_D[x.d] || ""; }))+'</div>'+
          '<div class="btns"><button class="btn" type="button" data-x>Cancelar</button></div>';
      } else if(S.p === 2){
        var li = listaInst(), lead = '<p class="dp-lead">Passo 2 de 3 · destino: <b>'+esc(S.d)+'</b></p>';
        h = '<h2>Qual '+nomeInst()+'?</h2>'+lead+
          (li.length ? '<div class="dp-grid dp-lista" role="group" aria-label="Instalação de destino">'+botoes(li.map(function(x){ return x.n; }), S.i, "data-i", li.map(descInst))+'</div>'
            : '<p class="dp-lead">Nenhuma '+nomeInst()+' cadastrada. Peça ao administrador para cadastrá-la em Cadastros &gt; Áreas'+(tipoInst() === "terc" ? ' (área com "Possui contrato" = Sim, arrendada ou cedida)' : ' (área sem contrato)')+'.</p>')+
          '<div class="btns"><button class="btn" type="button" data-a="v1">← Voltar</button><button class="btn" type="button" data-x>Cancelar</button></div>';
      } else if(S.p === 3){
        h = '<h2>Qual a finalidade da entrada?</h2><p class="dp-lead">Passo '+total()+' de '+total()+' · destino: <b>'+esc(S.d)+'</b>'+(S.i ? ' · <b>'+esc(S.i)+'</b>' : "")+'</p>'+
          '<div class="dp-grid dp-lista" role="group" aria-label="Finalidade da entrada">'+botoes(g ? g.f : [], S.f, "data-f", g ? g.f.map(function(t){ return DESC_F[t] || ""; }) : [])+'</div>'+
          '<div class="btns"><button class="btn" type="button" data-a="vf">← Voltar</button><button class="btn" type="button" data-x>Cancelar</button></div>';
      } else {
        h = '<h2>Resumo da operação</h2>'+
          '<p class="dp-lead" style="margin-bottom:6px">Tipo de entrada</p>'+via(S.d, S.f, S.i)+
          '<p class="dp-lead">Depois de confirmar, informe os dados do veículo e salve a entrada.</p>'+
          '<div class="btns"><button class="btn" type="button" data-a="v1">Voltar e corrigir</button><button class="btn pri" type="button" data-a="ok">Confirmar cadastro</button></div>';
      }
      w.innerHTML = h;
      var on = w.querySelector(".dp-op.on"); if(on && on.scrollIntoView) on.scrollIntoView({block:"nearest"});
    }
    w.onclick = function(e){
      var b = e.target.closest("button"); if(!b) return;
      if(b.hasAttribute("data-d")){
        var novo = cat[+b.getAttribute("data-d")].d;
        if(novo !== S.d){ S.d = novo; S.i = ""; limpa(); }   /* trocou de destino: a instalação e a finalidade anteriores que não servem mais saem */
        unica();
        if(tipoInst()){ S.p = 2; ver(); return; }   /* instalação portuária ou de terceiros: antes da finalidade, escolhe qual instalação */
        if(S.f && grupo().f.length === 1){ dg.close(); cb({destino:S.d, instalacao:"", finalidade:S.f}); return; }   /* só uma finalidade: vai direto para o formulário */
        S.p = 3; ver(); return;
      }
      if(b.hasAttribute("data-i")){
        var it = listaInst()[+b.getAttribute("data-i")]; if(!it) return;
        S.i = it.n; S.p = 3; ver(); return;
      }
      if(b.hasAttribute("data-f")){
        var g = grupo(); if(!g) return;
        S.f = g.f[+b.getAttribute("data-f")]; S.p = 4; ver(); return;
      }
      var a = b.getAttribute("data-a");
      if(a === "v1"){ S.p = 1; ver(); return; }
      if(a === "vf"){ S.p = tipoInst() ? 2 : 1; ver(); return; }   /* voltar da finalidade: para a instalação, se houver essa etapa */
      if(a === "ok"){ if(!S.d || !S.f || (tipoInst() && !S.i)) return; dg.close(); cb({destino:S.d, instalacao:S.i, finalidade:S.f}); }
    };
    ver();
    return dg;
  }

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
  /* Listas de motoristas e veículos: baixadas UMA vez ao abrir a entrada (enquanto a pessoa ainda escolhe destino e finalidade) e filtradas aqui mesmo, letra por letra, sem esperar o servidor. */
  var LST = null, LST_T = 0, LST_P = null;
  function carregaListas(){
    if(LST && Date.now() - LST_T < 120000) return;   /* ainda válida (2 min) */
    if(LST_P) return;
    LST_P = post({acao: "pregate_listas"}).then(function(r){ LST = {mot: r.motoristas || [], vei: r.veiculos || []}; LST_T = Date.now(); LST_P = null; }, function(){ LST_P = null; });   /* se falhar, a busca pelo servidor continua valendo */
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
    LST.vei.forEach(function(v){
      var p = pk(v.p), c = pk(v.r);
      if(p.indexOf(k) === 0 || c.indexOf(k) === 0) ini.push(v); else if(p.indexOf(k) > 0 || c.indexOf(k) > 0) meio.push(v);
    });
    return ini.concat(meio).slice(0, 20);
  }
  function entrada(j, id, cb){
    var cat = catalogo(j), rec = id ? j.itens.filter(function(o){ return o.id === id; })[0] : null;
    if(id && !rec) return;
    if(j.podeEditar) carregaListas();
    if(rec) return formulario(j, rec, {destino: rec.destino || "", instalacao: rec.instalacao || "", finalidade: rec.finalidade || ""}, cb);
    abrir(cat, null, function(sel){ formulario(j, null, sel, cb); }, instalacoes(j));   /* entrada nova: primeiro as duas perguntas, depois os dados do veículo */
  }

  function instalacoes(j){ return (j.def && j.def.instalacoes) || {porto: [], terc: []}; }
  /* Embarcações do line-up que ainda estão no porto ou chegando (programada, ao largo, atracada): vêm do servidor em def.navios = [{n, s}] */
  function norm(t){ return String(t || "").trim().toLowerCase(); }
  function navios(j, atual){
    var l = (j.def && j.def.navios) || [], tem = !atual || l.some(function(x){ return norm(x.n) === norm(atual); });
    return '<option value="">Selecione…</option>' + (tem ? "" : '<option value="' + esc(atual) + '" selected>' + esc(atual) + ' (fora do line-up)</option>') +
      l.map(function(x){ return '<option value="' + esc(x.n) + '"' + (norm(x.n) === norm(atual) ? " selected" : "") + '>' + esc(x.n) + (x.s ? " · " + esc(x.s) : "") + '</option>'; }).join("");
  }
  /* documentos (lotes DI/DUIMP liberados e com saldo) da embarcação escolhida; vêm do servidor em def.cols[ce].lbl (cada um com e = embarcação) */
  function lotes(j, emb, atual){
    var l = (col(j, "ce").lbl || []).filter(function(x){ return norm(x.e || String(x.g || "").split(" · viagem ")[0]) === norm(emb); });
    if(!emb) return '<option value="">Escolha a embarcação primeiro</option>';
    return (l.length ? '<option value="">Selecione…</option>' : '<option value="">Nenhum documento liberado para esta embarcação</option>') +
      (atual && !l.some(function(x){ return x.v === atual; }) ? '<option value="' + esc(atual) + '" selected>' + esc(atual) + '</option>' : "") +
      l.map(function(x){ return '<option value="' + esc(x.v) + '"' + (x.v === atual ? " selected" : "") + '>' + esc(x.t) + '</option>'; }).join("");
  }
  /* DI/DUIMP (lotes liberados) para carga em instalação portuária: não depende de embarcação; se já há cliente escolhido, mostra só os lotes dele */
  function lotesPorto(j, cliente, atual){
    var l = (col(j, "ce").lbl || []).filter(function(x){ return !cliente || norm(x.c) === norm(cliente); });
    return (l.length ? '<option value="">Selecione…</option>' : '<option value="">' + (cliente ? "Nenhuma DI/DUIMP liberada para este cliente" : "Nenhuma DI/DUIMP liberada") + '</option>') +
      (atual && !l.some(function(x){ return x.v === atual; }) ? '<option value="' + esc(atual) + '" selected>' + esc(atual) + '</option>' : "") +
      l.map(function(x){ return '<option value="' + esc(x.v) + '"' + (x.v === atual ? " selected" : "") + '>' + esc(x.t + (x.e ? " · " + x.e : "")) + '</option>'; }).join("");
  }
  function formulario(j, rec, sel, cb){
    var cat = catalogo(j), ro = !j.podeEditar, r0 = rec || {};
    var S = {d: sel.destino || "", i: sel.instalacao || "", f: sel.finalidade || ""};
    function tipoInst(){ var g = cat.filter(function(x){ return x.d === S.d; })[0]; return g && g.inst || ""; }   /* "porto", "terc" ou "" */
    var transps = col(j, "transp").op || [], tiposV = col(j, "tipo_veic").o || [], dis = ro ? " disabled" : "";
    var dg = dlg('<h2>' + (rec ? "Autorização nº " + esc(r0.nome) : "Nova entrada") + '</h2>' +
      '<div class="pg-pane"><div class="fg">' +
        '<label><span>Autorização nº</span><input value="' + esc(rec ? r0.nome : "[Auto]") + '" disabled></label>' +
        '<label><span>Data</span><input value="' + esc(rec && r0.ent_em ? r0.ent_em : agoraBr()) + '" disabled></label>' +
        '<div class="w pg-tipo"><span class="pg-lb">Tipo de entrada</span><div class="pg-tipo-in"><div id="pg-via"></div>' + (ro ? "" : '<button class="btn" type="button" data-a="alt" id="pg-alt"></button>') + '</div></div>' +
        '<label class="w" id="pg-emb-w" hidden><span>Embarcação (programada, ao largo ou atracada) *</span><select data-k="embarcacao" id="pg-emb"' + dis + '>' + navios(j, r0.embarcacao) + '</select></label>' +
        '<label class="w" id="pg-ce-w" hidden><span>Documento da carga (DI/DUIMP liberada) *</span><select data-k="ce" id="pg-ce"' + dis + '>' + lotes(j, r0.embarcacao, r0.ce) + '</select></label>' +
        '<label class="w" id="pg-ce2-w" hidden><span id="pg-ce2-t">DI/DUIMP da carga</span><select data-k="ce" id="pg-ce2"' + dis + '>' + lotesPorto(j, r0.cliente, r0.ce) + '</select></label>' +
        '<label id="pg-cli-w" hidden><span id="pg-cli-t">Cliente</span><select data-k="cliente" id="pg-cli"' + dis + '>' + opcoes(col(j, "cliente").op || [], r0.cliente || "", "Selecione…") + '</select></label>' +
        '<label id="pg-prod-w" hidden><span>Produto</span><select data-k="produto" id="pg-prod"' + dis + '>' + opcoes(col(j, "produto").op || [], r0.produto || "", "Selecione…") + '</select></label>' +
        '<p class="w pg-dica" id="pg-dica" hidden></p>' +
        '<label class="w"><span>Transportadora</span><select data-k="transp"' + dis + '>' + opcoes(transps, r0.transp || "", "Selecione…") + '</select></label>' +
        '<label class="w pg-mot"><span>Motorista (digite o nome ou o CPF)</span><input data-k="motorista" id="pg-mot" maxlength="80" value="' + esc(r0.motorista) + '" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="pg-sug"' + dis + '>' +
          '<input type="hidden" data-k="mot_cpf" id="pg-cpf" value="' + esc(r0.mot_cpf) + '"><ul class="pg-sug" id="pg-sug" role="listbox" hidden></ul><small class="pg-cpf" id="pg-cpf-i"></small></label>' +
        '<label class="pg-mot"><span>Placa * (digite para buscar no cadastro)</span><input data-k="placa" id="pg-placa" maxlength="12" value="' + esc(r0.placa) + '" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase" role="combobox" aria-expanded="false" aria-controls="pg-sug-p"' + dis + '>' +
          '<ul class="pg-sug" id="pg-sug-p" role="listbox" hidden></ul></label>' +
        '<label><span>Tipo de veículo</span><select data-k="tipo_veic"' + dis + '>' + opcoes(tiposV, r0.tipo_veic || "", "Selecione…") + '</select></label>' +
        '<label><span>Placa da carreta (boogie)</span><input data-k="carreta" maxlength="12" value="' + esc(r0.carreta) + '" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase"' + dis + '></label>' +
        '<label><span>Bi-trem</span><input data-k="bitrem" maxlength="12" value="' + esc(r0.bitrem) + '" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase"' + dis + '></label>' +
        '<label class="w"><span>Lacre da carga</span><input data-k="lacre" maxlength="40" value="' + esc(r0.lacre) + '" autocomplete="off"' + dis + '></label>' +
        '<label class="w"><span>Observações</span><textarea class="cd-ta" data-k="obs" maxlength="300"' + dis + '>' + esc(r0.obs) + '</textarea></label>' +
      '</div></div>' +
      '<div class="msg" id="pg-msg"></div><div class="btns"><button class="btn" type="button" data-x>' + (ro ? "Fechar" : "Cancelar") + '</button>' + (ro ? "" : '<button class="btn pri" type="button" id="pg-ok">Salvar</button>') + '</div>', true);

    var selEmb = dg.querySelector("#pg-emb"), selCe = dg.querySelector("#pg-ce");
    function precisaDoc(){ return S.d === "Embarcação" && S.f === "Descarga de Produtos"; }   /* só a descarga de produtos busca documento (DI/DUIMP) */
    function pintaVia(){
      if(!tipoInst()) S.i = "";
      dg.querySelector("#pg-via").innerHTML = S.d && S.f ? via(S.d, S.f, S.i) : '<span class="dp-vazio">Não informado</span>';
      dg.querySelector("#pg-emb-w").hidden = S.d !== "Embarcação";
      dg.querySelector("#pg-ce-w").hidden = !precisaDoc();
      if(S.d !== "Embarcação") selEmb.value = "";
      if(!precisaDoc()) selCe.value = "";
      var b = dg.querySelector("#pg-alt"); if(b) b.textContent = S.d && S.f ? "Alterar" : "Escolher";
      pintaCarga();
    }
    var selCe2 = dg.querySelector("#pg-ce2"), selCli = dg.querySelector("#pg-cli"), selProd = dg.querySelector("#pg-prod");
    function retPorto(){ return tipoInst() === "porto" && S.f === "Retirada de carga"; }   /* caminhão busca carga do Porto: precisa de DI/DUIMP e/ou cliente */
    function comCarga(){ return !!tipoInst() && S.f !== "Serviços"; }                       /* entrega, retirada ou transferência de carga em instalação */
    function poeOpcao(sl, v){ if(!v) return; if(!Array.prototype.some.call(sl.options, function(o){ return o.value === v; })){ var o = document.createElement("option"); o.value = v; o.textContent = v; sl.appendChild(o); } sl.value = v; }
    function lote(){ return (col(j, "ce").lbl || []).filter(function(x){ return x.v === selCe2.value; })[0]; }
    function pintaCarga(){   /* campos de carga: DI/DUIMP só em instalação portuária; cliente e produto em qualquer instalação (controle do que fica armazenado) */
      var c = comCarga(), porto = tipoInst() === "porto", dica = dg.querySelector("#pg-dica"), lt = porto && selCe2.value ? lote() : null;
      dg.querySelector("#pg-ce2-w").hidden = !(c && porto);
      dg.querySelector("#pg-cli-w").hidden = !c; dg.querySelector("#pg-prod-w").hidden = !c;
      dg.querySelector("#pg-ce2-t").textContent = retPorto() ? "DI/DUIMP da carga a retirar (e/ou cliente) *" : "DI/DUIMP da carga (opcional)";
      dg.querySelector("#pg-cli-t").textContent = retPorto() ? "Cliente (e/ou DI/DUIMP) *" : "Cliente (opcional)";
      if(!(c && porto)) selCe2.value = "";
      /* escolhida a DI/DUIMP, cliente e produto vêm dela e não se alteram aqui */
      selCli.disabled = ro || !!lt; selProd.disabled = ro || !!lt;
      dica.hidden = !c;
      dica.textContent = !c ? "" : retPorto() ? "Informe a DI/DUIMP e/ou o cliente. Escolhendo a DI/DUIMP, cliente e produto são preenchidos por ela; escolhendo só o cliente, a lista de DI/DUIMP mostra apenas as dele."
        : porto ? "Cliente, produto e DI/DUIMP são opcionais e ajudam a controlar o que fica armazenado no Porto."
        : "Instalação de terceiros: a DI/DUIMP não é vinculada (a carga deixa de ser responsabilidade do Porto). Cliente e produto são opcionais, só para controle do que fica armazenado.";
    }
    function pintaLote(){   /* trocou o cliente: a lista de DI/DUIMP acompanha; se a escolhida não é dele, sai */
      var at = selCe2.value, x = at ? lote() : null; if(x && selCli.value && norm(x.c) !== norm(selCli.value)) at = "";
      selCe2.innerHTML = lotesPorto(j, selCli.value, at); selCe2.value = at;
    }
    function escolheLote(){
      var x = selCe2.value ? lote() : null;
      if(x){ selCli.disabled = false; selProd.disabled = false; poeOpcao(selCli, x.c); poeOpcao(selProd, x.p); }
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
    dg.onclick = function(e){
      var b = e.target.closest("button"); if(!b) return;
      if(b.getAttribute("data-a") === "alt") abrir(cat, {destino: S.d, instalacao: S.i, finalidade: S.f}, function(s2){ S.d = s2.destino; S.i = s2.instalacao || ""; S.f = s2.finalidade; pintaVia(); }, instalacoes(j));
    };
    selEmb.onchange = pintaDocs;
    selCli.onchange = function(){ if(tipoInst() === "porto") pintaLote(); };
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
        if(!LST && cf.local && LST_P){   /* lista ainda baixando: espera (não dispara uma busca lenta por letra) e refaz a busca quando chegar */
          var n0 = ++nm; res = []; aviso("Carregando o cadastro…");
          LST_P.then(function(){ if(n0 === nm) input.dispatchEvent(new Event("input")); });
          return;
        }
        if(LST && cf.local){ res = cf.local(q); if(res.length){ nm++; mostra(); return; } }   /* lista já baixada: filtra na hora; se não achou nada, confere no servidor (pode ter sido cadastrado há pouco) */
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
    var inMot = dg.querySelector("#pg-mot"), inCpf = dg.querySelector("#pg-cpf"), cpfI = dg.querySelector("#pg-cpf-i");
    function mascara(c){ var d = String(c || "").replace(/\D/g, ""); return d.length === 11 ? "•••." + d.slice(3, 6) + "." + d.slice(6, 9) + "-••" : (c || ""); }
    function infoCpf(){ cpfI.textContent = inCpf.value ? "CPF vinculado: " + mascara(inCpf.value) : ""; }
    infoCpf();
    if(!ro){
      /* Motorista: nome ou CPF. Escolher grava também o CPF, que separa os homônimos. */
      inMot.addEventListener("input", function(){ inCpf.value = ""; infoCpf(); });   /* mudou o texto: o CPF escolhido antes não vale mais */
      sugestao({
        input: inMot, ul: dg.querySelector("#pg-sug"),
        minimo: function(q){ return q.replace(/\D/g, "").length >= 3 || q.length >= 2; },
        pedido: function(q){ return {acao: "motorista_buscar", q: q}; },
        lista: function(r){ return r.motoristas; },
        local: filtraMot,
        linha: function(m){ return '<b>' + esc(m.n) + '</b><span>' + (m.c ? "CPF " + esc(mascara(m.c)) : "sem CPF no cadastro") + (m.e ? " · " + esc(m.e) : "") + '</span>'; },
        vazio: "Ninguém encontrado no cadastro de Motoristas. O nome digitado será usado assim mesmo.",
        escolhe: function(m){ inMot.value = m.n; inCpf.value = m.c || ""; infoCpf(); preenche("transp", m.e); }   /* a empresa do motorista preenche a transportadora, se estiver em branco */
      });
      /* Placa: placa do cavalo (ou da carreta). Escolher preenche também carreta, tipo de veículo e transportadora, se estiverem em branco. */
      var inPla = dg.querySelector("#pg-placa");
      sugestao({
        input: inPla, ul: dg.querySelector("#pg-sug-p"),
        minimo: function(q){ return q.replace(/[^A-Za-z0-9]/g, "").length >= 2; },
        pedido: function(q){ return {acao: "veiculo_buscar", q: q.toUpperCase()}; },
        lista: function(r){ return r.veiculos; },
        local: filtraVei,
        linha: function(v){ return '<b>' + esc(v.p) + '</b><span>' + [v.r ? "carreta " + esc(v.r) : "", esc(v.t), esc(v.e)].filter(Boolean).join(" · ") + '</span>'; },
        vazio: "Nenhum veículo com essa placa no cadastro de Veículos. A placa digitada será usada assim mesmo.",
        escolhe: function(v){ inPla.value = v.p; preenche("carreta", v.r); preenche("tipo_veic", v.t); preenche("transp", v.e); }
      });
    }
    var ok = dg.querySelector("#pg-ok");
    if(ok) ok.onclick = function(){
      var o = ler();
      if(!String(o.placa || "").trim()){ say("pg-msg", "Preencha: Placa do veículo.", true); return; }
      if(!rec && (!S.d || !S.f)){ say("pg-msg", "Escolha o tipo de entrada (destino e finalidade).", true); return; }
      if(!ro && tipoInst() && !S.i && (!rec || S.d !== rec.destino)){ say("pg-msg", "Escolha a " + (tipoInst() === "terc" ? "instalação de terceiros" : "instalação portuária") + " de destino (botão Alterar).", true); return; }
      if(S.d === "Embarcação" && !o.embarcacao){ say("pg-msg", "Escolha a embarcação.", true); return; }
      if(retPorto() && !o.ce && !o.cliente){ say("pg-msg", "Retirada de carga: informe a DI/DUIMP e/ou o cliente que vai retirar.", true); return; }
      if(precisaDoc() && !o.ce){ say("pg-msg", "Escolha o documento (DI/DUIMP) da carga.", true); return; }
      ok.disabled = true; say("pg-msg", "Salvando…");
      post({acao: "cad_salvar", ent: "movimentos", registro: o}).then(function(r){ dg.close(); cb(r); }, function(e){ ok.disabled = false; say("pg-msg", e.message, true); });
    };
    pintaVia();
    if(selCe2.value) escolheLote();
    var f1 = dg.querySelector('[data-k="placa"]'); if(f1 && !ro && !rec && window.matchMedia("(min-width:861px)").matches) f1.focus();
  }
  return {abrir:abrir, entrada:entrada, preparar:carregaListas};   /* preparar: baixa a lista de motoristas e veículos antes de a pessoa abrir "Nova entrada" */
})();
