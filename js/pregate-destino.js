/* =====================================================================================
   PRÉ-GATE: DESTINO DO VEÍCULO E FINALIDADE DA ENTRADA (js/pregate-destino.js)
   Passo a passo em uma janela: 1) Para onde o veículo vai?  2) Qual a finalidade da entrada?  3) Resumo da operação.
   · O veículo do Pré-Gate sempre vem de fora do porto: não existe "origem".
   · A lista de destinos e finalidades NÃO fica aqui: vem do servidor (DESTINOS_FIN_ em apps-script/Code.gs, entregue em def.destinos),
     então a tela e a validação usam sempre a mesma lista. Formato: [{d:"Embarcação", f:["Embarque de carga", ...]}, ...]
   · As finalidades mostradas são só as do destino escolhido. Ao trocar de destino, uma finalidade que não vale mais é limpa.
   Uso: DEST.abrir(catalogo, {destino, finalidade} ou null, function(sel){ ... })  → sel = {destino, finalidade}
   · O "Tipo de entrada" é o resultado das duas escolhas, mostrado sempre como  Destino → Finalidade  (seta entre eles).
   · DEST.entrada(lista, id, function(r){ ... }) abre o REGISTRO DE ENTRADA enxuto do Pré-Gate (igual ao sistema antigo):
     aba "Registro do veículo" (Entrada nº, Data, Tipo de entrada, Gate, Transportadora, Motorista, Placa, Tipo de veículo, Placa da carreta,
     Bi-trem, OOG) e aba "Documentos" (Tipo, Nº dos documentos, Lacre, Observações). Entrada nova começa pelas duas perguntas.
   Depende de edit.js (dlg, post, say) e app.js (esc). Estilos: css/sistema.css (.dp-* e .pg-*).
   ===================================================================================== */
var DEST = (function(){
  /* Descrições curtas (aparecem embaixo do botão). A do destino vem do servidor (h) quando existir; estas são o complemento. Para mudar o texto, edite aqui. */
  var DESC_D = {"Embarcação":"Navio atracado ou fundeado", "Instalação portuária":"Pátio, cais, armazém, administração ou oficina", "Instalação de terceiros":"Pátio ou armazém de terceiros", "Balança/aferição":"Pesagem avulsa ou aferição da balança"};
  var DESC_F = {"Embarque de carga":"Carga do veículo vai para o navio", "Descarga de carga":"Carga do navio vem para o veículo",
    "Embarque de veículo (rodando)":"O próprio veículo embarca no navio", "Desembarque de veículo (rodando)":"O próprio veículo desembarca do navio",
    "Serviços e manutenção naval":"Equipe ou material para serviço no navio", "Entrega de materiais e suprimentos":"Provisões, peças e insumos",
    "Abastecimento":"Fornecimento de combustível ou água", "Entrega de carga":"Veículo traz carga para deixar", "Retirada de carga":"Veículo vem buscar carga",
    "Transferência de carga":"Carga passa de um local para outro", "Recebimento de mercadoria":"Mercadoria recebida no destino",
    "Remanejamento de carga":"Troca de lugar dentro do porto", "Armazenagem":"Guarda da carga em armazém ou pátio",
    "Pesagem de entrada":"Pesar o veículo ao entrar", "Pesagem de saída":"Pesar o veículo ao sair", "Aferição de equipamentos":"Teste e calibração da balança",
    "Outros":"Não se enquadra nas demais opções"};
  /* Tipo de entrada = Destino → Finalidade */
  function via(d, f){ return '<div class="dp-via" role="group" aria-label="Tipo de entrada: '+esc(d)+' para '+esc(f)+'"><b>'+esc(d)+'</b><i class="dp-seta" aria-hidden="true">→</i><b>'+esc(f)+'</b></div>'; }
  function abrir(cat, ini, cb){
    cat = cat || [];
    var S = {d: ini && ini.destino || "", f: ini && ini.finalidade || "", p: 1};
    function grupo(){ return cat.filter(function(x){ return x.d === S.d; })[0]; }
    /* a finalidade guardada só vale se pertence ao destino escolhido */
    function limpa(){ var g = grupo(); if(!g || g.f.indexOf(S.f) < 0) S.f = ""; }
    limpa();
    if(S.d && S.f) S.p = 3;   /* já tem os dois (ex.: ao alterar): abre direto no resumo, com "Voltar e corrigir" */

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
    function ver(){
      var g = grupo(), h = "";
      if(S.p === 1){
        h = '<h2>Para onde o veículo vai?</h2><p class="dp-lead">Passo 1 de 2 · toque no destino</p>'+
          '<div class="dp-grid" role="group" aria-label="Destino do veículo">'+botoes(cat.map(function(x){ return x.d; }), S.d, "data-d", cat.map(function(x){ return x.h || DESC_D[x.d] || ""; }))+'</div>'+
          '<div class="btns"><button class="btn" type="button" data-x>Cancelar</button></div>';
      } else if(S.p === 2){
        h = '<h2>Qual a finalidade da entrada?</h2><p class="dp-lead">Passo 2 de 2 · destino: <b>'+esc(S.d)+'</b></p>'+
          '<div class="dp-grid dp-lista" role="group" aria-label="Finalidade da entrada">'+botoes(g ? g.f : [], S.f, "data-f", g ? g.f.map(function(t){ return DESC_F[t] || ""; }) : [])+'</div>'+
          '<div class="btns"><button class="btn" type="button" data-a="v1">← Voltar</button><button class="btn" type="button" data-x>Cancelar</button></div>';
      } else {
        h = '<h2>Resumo da operação</h2>'+
          '<p class="dp-lead" style="margin-bottom:6px">Tipo de entrada</p>'+via(S.d, S.f)+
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
        if(novo !== S.d){ S.d = novo; limpa(); }   /* trocou de destino: a finalidade anterior que não serve mais sai */
        S.p = 2; ver(); return;
      }
      if(b.hasAttribute("data-f")){
        var g = grupo(); if(!g) return;
        S.f = g.f[+b.getAttribute("data-f")]; S.p = 3; ver(); return;
      }
      var a = b.getAttribute("data-a");
      if(a === "v1"){ S.p = 1; ver(); return; }
      if(a === "ok"){ if(!S.d || !S.f) return; dg.close(); cb({destino:S.d, finalidade:S.f}); }
    };
    ver();
    return dg;
  }

  /* ---------- registro de entrada do Pré-Gate ---------- */
  function agoraBr(){ var n = new Date(), p = function(x){ return ("0" + x).slice(-2); }; return p(n.getDate()) + "/" + p(n.getMonth() + 1) + "/" + n.getFullYear() + " " + p(n.getHours()) + ":" + p(n.getMinutes()); }
  function col(j, k){ return j.def.cols.filter(function(c){ return c.k === k; })[0] || {}; }
  function opcoes(lista, atual, vazio){
    var h = '<option value="">' + esc(vazio) + '</option>';
    if(atual && lista.indexOf(atual) < 0) h += '<option value="' + esc(atual) + '" selected>' + esc(atual) + ' (fora da lista)</option>';
    return h + lista.map(function(t){ return '<option value="' + esc(t) + '"' + (t === atual ? " selected" : "") + '>' + esc(t) + '</option>'; }).join("");
  }
  function partes(t){ return String(t || "").split(";").map(function(x){ return x.trim(); }).filter(Boolean); }

  /* finalidades que só nascem na Balança (ex.: desembarque de veículo rodando) não aparecem no Pré-Gate */
  function catalogo(j){
    var fora = (j.def && j.def.finBalanca) || [];
    return ((j.def && j.def.destinos) || []).map(function(g){ return {d: g.d, h: g.h, f: g.f.filter(function(x){ return fora.indexOf(x) < 0; })}; });
  }
  function entrada(j, id, cb){
    var cat = catalogo(j), rec = id ? j.itens.filter(function(o){ return o.id === id; })[0] : null;
    if(id && !rec) return;
    if(rec) return formulario(j, rec, {destino: rec.destino || "", finalidade: rec.finalidade || ""}, cb);
    abrir(cat, null, function(sel){ formulario(j, null, sel, cb); });   /* entrada nova: primeiro as duas perguntas, depois os dados do veículo */
  }

  /* lotes liberados e com saldo, agrupados por embarcação (vêm do servidor em def.cols[ce].lbl) */
  function lotes(j, atual){
    var l = col(j, "ce").lbl || [], g = {};
    l.forEach(function(x){ (g[x.g] = g[x.g] || []).push(x); });
    return '<option value="">Selecione…</option>' + (atual && !l.some(function(x){ return x.v === atual; }) ? '<option value="' + esc(atual) + '" selected>' + esc(atual) + '</option>' : "") +
      Object.keys(g).map(function(k){ return '<optgroup label="' + esc(k) + '">' + g[k].map(function(x){ return '<option value="' + esc(x.v) + '"' + (x.v === atual ? " selected" : "") + '>' + esc(x.t) + '</option>'; }).join("") + '</optgroup>'; }).join("");
  }
  function formulario(j, rec, sel, cb){
    var cat = catalogo(j), ro = !j.podeEditar, r0 = rec || {};
    var S = {d: sel.destino || "", f: sel.finalidade || "", docs: partes(r0.docs)};
    var gates = col(j, "gate_ent").op || [], transps = col(j, "transp").op || [], tiposV = col(j, "tipo_veic").o || [], tiposD = col(j, "doc_tipo").op || col(j, "doc_tipo").o || [];
    var gate0 = r0.gate_ent || (!rec && gates.length === 1 ? gates[0] : ""), dis = ro ? " disabled" : "";
    var ck = function(k, txt){ return '<label class="w cd-chk"><input type="checkbox" data-k="' + k + '"' + (r0[k] === "Sim" ? " checked" : "") + dis + '><span>' + esc(txt) + '</span></label>'; };
    var dg = dlg('<h2>' + (rec ? "Entrada nº " + esc(r0.nome) : "Nova entrada") + '</h2>' +
      '<div class="pg-tabs" role="tablist"><button type="button" class="pg-tab on" role="tab" data-tab="v">Registro do veículo</button><button type="button" class="pg-tab" role="tab" data-tab="d">Documentos</button></div>' +
      '<div class="pg-pane" data-pane="v"><div class="fg">' +
        '<label><span>Entrada nº</span><input value="' + esc(rec ? r0.nome : "[Auto]") + '" disabled></label>' +
        '<label><span>Data</span><input value="' + esc(rec && r0.ent_em ? r0.ent_em : agoraBr()) + '" disabled></label>' +
        '<div class="w pg-tipo"><span class="pg-lb">Tipo de entrada</span><div class="pg-tipo-in"><div id="pg-via"></div>' + (ro ? "" : '<button class="btn" type="button" data-a="alt" id="pg-alt"></button>') + '</div></div>' +
        '<label class="w" id="pg-ce-w" hidden><span>Lote da carga (DI/DUIMP liberada, por embarcação)</span><select data-k="ce"' + dis + '>' + lotes(j, r0.ce) + '</select></label>' +
        '<label><span>Gate</span><select data-k="gate_ent"' + dis + '>' + opcoes(gates, gate0, "Selecione…") + '</select></label>' +
        '<label><span>Transportadora</span><select data-k="transp"' + dis + '>' + opcoes(transps, r0.transp || "", "Selecione…") + '</select></label>' +
        '<label class="w"><span>Motorista</span><input data-k="motorista" maxlength="80" value="' + esc(r0.motorista) + '" autocomplete="off"' + dis + '></label>' +
        '<label><span>Placa *</span><input data-k="placa" maxlength="12" value="' + esc(r0.placa) + '" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase"' + dis + '></label>' +
        '<label><span>Tipo de veículo</span><select data-k="tipo_veic"' + dis + '>' + opcoes(tiposV, r0.tipo_veic || "", "Selecione…") + '</select></label>' +
        '<label><span>Placa da carreta (boogie)</span><input data-k="carreta" maxlength="12" value="' + esc(r0.carreta) + '" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase"' + dis + '></label>' +
        '<label><span>Bi-trem</span><input data-k="bitrem" maxlength="12" value="' + esc(r0.bitrem) + '" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase"' + dis + '></label>' +
        ck("oog_gate", "Veículo/carga com dimensões que impeçam a entrada OOG (Out of Gauge) pelo gate.") +
        ck("oog_bal", "Veículo/carga com dimensões que impeçam a pesagem OOG (Out of Gauge) pela balança.") +
      '</div></div>' +
      '<div class="pg-pane" data-pane="d" hidden><div class="fg">' +
        '<label><span>Tipo de documento</span><select data-k="doc_tipo"' + dis + '>' + opcoes(tiposD, r0.doc_tipo || "", "Selecione…") + '</select></label>' +
        '<label><span>Quantidade de documentos</span><input id="pg-qtd" value="0" disabled></label>' +
        '<div class="w pg-nd"><span class="pg-lb">Nº do documento</span>' + (ro ? "" : '<div class="pg-nd-in"><input id="pg-nd" maxlength="40" placeholder="Digite o número e toque em Adicionar" autocomplete="off"><button class="btn" type="button" data-a="add">Adicionar</button></div>') + '<ul class="pg-lst" id="pg-lst"></ul></div>' +
        '<label class="w"><span>Lacre da carga</span><input data-k="lacre" maxlength="40" value="' + esc(r0.lacre) + '" autocomplete="off"' + dis + '></label>' +
        '<label class="w"><span>Observações</span><textarea class="cd-ta" data-k="obs" maxlength="300"' + dis + '>' + esc(r0.obs) + '</textarea></label>' +
      '</div></div>' +
      '<div class="msg" id="pg-msg"></div><div class="btns"><button class="btn" type="button" data-x>' + (ro ? "Fechar" : "Cancelar") + '</button>' + (ro ? "" : '<button class="btn pri" type="button" id="pg-ok">Salvar</button>') + '</div>', true);

    function pintaVia(){
      dg.querySelector("#pg-via").innerHTML = S.d && S.f ? via(S.d, S.f) : '<span class="dp-vazio">Não informado</span>';
      var cw = dg.querySelector("#pg-ce-w"); if(cw) cw.hidden = !(S.d === "Embarcação" && S.f === "Descarga de carga");
      var b = dg.querySelector("#pg-alt"); if(b) b.textContent = S.d && S.f ? "Alterar" : "Escolher";
    }
    function pintaDocs(){
      dg.querySelector("#pg-qtd").value = S.docs.length;
      dg.querySelector("#pg-lst").innerHTML = S.docs.length ? S.docs.map(function(n, i){ return '<li><span>' + esc(n) + '</span>' + (ro ? "" : '<button type="button" class="pg-x" data-rm="' + i + '" aria-label="Remover documento ' + esc(n) + '">×</button>') + '</li>'; }).join("") : '<li class="pg-vz">Nenhum documento informado</li>';
    }
    function aba(k){
      Array.prototype.forEach.call(dg.querySelectorAll(".pg-tab"), function(t){ var on = t.getAttribute("data-tab") === k; t.classList.toggle("on", on); t.setAttribute("aria-selected", on); });
      Array.prototype.forEach.call(dg.querySelectorAll(".pg-pane"), function(p){ p.hidden = p.getAttribute("data-pane") !== k; });
    }
    function adicionar(){
      var inp = dg.querySelector("#pg-nd"); if(!inp) return;
      var n = inp.value.replace(/;/g, " ").trim(); if(!n) return;
      if(S.docs.indexOf(n) >= 0){ say("pg-msg", "O documento " + n + " já está na lista.", true); return; }
      if(S.docs.concat(n).join("; ").length > 400){ say("pg-msg", "Lista de documentos grande demais. Use a observação para o restante.", true); return; }
      S.docs.push(n); inp.value = ""; say("pg-msg", ""); pintaDocs(); inp.focus();
    }
    function ler(){
      var o = {}; if(rec) Object.keys(rec).forEach(function(k){ o[k] = rec[k]; });   /* o servidor grava o registro inteiro: o que não está nesta tela segue como estava */
      Array.prototype.forEach.call(dg.querySelectorAll("[data-k]"), function(f){ o[f.getAttribute("data-k")] = f.type === "checkbox" ? (f.checked ? "Sim" : "") : f.value; });
      if(!(S.d === "Embarcação" && S.f === "Descarga de carga")) o.ce = "";
      o.destino = S.d; o.finalidade = S.f; o.docs = S.docs.join("; ");
      return o;
    }
    dg.onclick = function(e){
      var b = e.target.closest("button"); if(!b) return;
      if(b.hasAttribute("data-tab")){ aba(b.getAttribute("data-tab")); return; }
      if(b.hasAttribute("data-rm")){ S.docs.splice(+b.getAttribute("data-rm"), 1); pintaDocs(); return; }
      var a = b.getAttribute("data-a");
      if(a === "add") adicionar();
      else if(a === "alt") abrir(cat, {destino: S.d, finalidade: S.f}, function(s2){ S.d = s2.destino; S.f = s2.finalidade; pintaVia(); });
    };
    dg.addEventListener("keydown", function(e){ if(e.key === "Enter" && e.target.id === "pg-nd"){ e.preventDefault(); adicionar(); } });
    var ok = dg.querySelector("#pg-ok");
    if(ok) ok.onclick = function(){
      var o = ler();
      if(!String(o.placa || "").trim()){ aba("v"); say("pg-msg", "Preencha: Placa do veículo.", true); return; }
      if(!rec && (!S.d || !S.f)){ aba("v"); say("pg-msg", "Escolha o tipo de entrada (destino e finalidade).", true); return; }
      ok.disabled = true; say("pg-msg", "Salvando…");
      post({acao: "cad_salvar", ent: "movimentos", registro: o}).then(function(r){ dg.close(); cb(r); }, function(e){ ok.disabled = false; say("pg-msg", e.message, true); });
    };
    pintaVia(); pintaDocs();
    var f1 = dg.querySelector('[data-k="placa"]'); if(f1 && !ro && !rec && window.matchMedia("(min-width:861px)").matches) f1.focus();
  }
  return {abrir:abrir, entrada:entrada};
})();
