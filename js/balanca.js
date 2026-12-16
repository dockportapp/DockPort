/* BALANÇA (js/balanca.js): painel de pesagem com o trânsito no terminal logo abaixo.
   O cadastro de veículos e motoristas fica em Cadastros; a entrada, no Pré-Gate. Regras por tipo de operação: movAntes_ (Code.gs). */
var BAL = (function(){
  var F = {q:"", aba:"pesar"}, J, ROOT, REC;
  var $ = function(id){ return document.getElementById(id); };
  var ABAS = [["pesar","Aguardando 1ª pesagem"],["saida","Aguardando 2ª pesagem"],["feitos","Pesagem concluída"],["todos","Todos no terminal"]];
  function grupo(o){ return o.sai_em || o.virou ? "" : o.peso1 === "" ? "pesar" : o.peso2 === "" && !o.vazio ? "saida" : "feitos"; }
  function lista(k){ var c = J.def.cols.filter(function(x){ return x.k === k; })[0] || {}; return c.op || c.o || []; }
  function kg(v){ return v === "" || v == null ? "—" : Number(v).toLocaleString("pt-BR") + " kg"; }
  function sel_(v){ return v === "Balança" ? ' <small class="ba-sel" title="Peso lido da balança (leitura automática)">⚖ auto</small>' : v === "Manual" ? ' <small class="ba-sel man" title="Peso digitado">manual</small>' : ""; }
  function ehVira(o){ return /\(Vira\)/.test(o.oper || ""); }
  function gravar(reg){ return post({acao:"cad_salvar", ent:"movimentos", registro:reg}).then(function(j){ J = j; SIS.guarda(j); PORT.atualiza(j); return j; }); }
  function copia(o, m){ return Object.assign({}, o, m); }
  function bt(a, o, t, c){ return '<button type="button" class="btn '+(c || "")+'" data-b="'+a+'" data-id="'+esc(o.id)+'">'+t+'</button>'; }

  function desenha(root, j, recarrega){
    ROOT = root; J = j; REC = recarrega;
    var n = {pesar:0, saida:0, feitos:0}; J.itens.forEach(function(o){ var g = grupo(o); if(g) n[g]++; });
    n.todos = n.pesar + n.saida + n.feitos;
    root.innerHTML = '<div id="bl-auto"></div><div class="bl-abas" role="tablist">'+ABAS.map(function(a){ return '<button type="button" role="tab" class="bl-kpi" data-aba="'+a[0]+'" aria-selected="'+(F.aba === a[0])+'"><b>'+n[a[0]]+'</b><span>'+a[1]+'</span></button>'; }).join("")+'</div>'+
      '<div class="cd-top"><input class="q" id="bl-q" type="search" placeholder="Placa, motorista, DI, solicitação… (a busca inclui viagens anteriores)" aria-label="Buscar" value="'+esc(F.q)+'"><button type="button" class="btn" id="bl-atu">Atualizar</button>'+(J.podeEditar && J.def.finBalanca ? '<button type="button" class="btn pri" id="bl-dsb">+ Veículo desembarcado</button>' : "")+'</div>'+
      '<h3 class="sis-gt">Trânsito no terminal</h3><div id="bl-l"></div>';
    BALAUTO.monta($("bl-auto"), {admin: !!EDIT.admin, pode: !!J.podeEditar});   /* leitura automática da balança (js/balanca-auto.js) */
    $("bl-q").oninput = function(){ F.q = this.value; cartoes(); };
    $("bl-atu").onclick = REC;
    if($("bl-dsb")) $("bl-dsb").onclick = desembarcado;
    root.querySelector(".bl-abas").onclick = function(e){ var b = e.target.closest("[data-aba]"); if(!b) return; F.aba = b.getAttribute("data-aba"); desenha(ROOT, J, REC); };
    $("bl-l").onclick = acao;
    cartoes();
  }
  function cartoes(){
    var t = F.q.trim().toUpperCase(), pode = J.podeEditar;
    var its = J.itens.filter(function(o){
      if(t) return [o.nome, o.placa, o.carreta, o.motorista, o.transp, o.di, o.solicit, o.cliente].join(" ").toUpperCase().indexOf(t) >= 0;
      var g = grupo(o); return g && (F.aba === "todos" || g === F.aba);
    }).sort(function(a, b){ return +b.nome - +a.nome; }).slice(0, 100);
    var I = function(a, o, ic, nome, cls, rot){ return PORT.bi("b", a, ic, nome, cls, rot, o.id); };   /* mesmos botões (ícone + nome) dos cartões do Line-up */
    $("bl-l").innerHTML = its.length ? '<div class="list mvl">'+PORT.cabeca()+its.map(function(o){
      var g = grupo(o), b = "", ic = PORT.ico;
      if(pode){
        if(g === "pesar") b += I("p1", o, ic.peso, "Registrar a 1ª pesagem", "pri", "1ª pesagem");
        if(g === "saida"){ b += I("p2", o, ic.peso, "Registrar a saída (2ª pesagem)", "pri", "Pesar saída"); b += I("vz", o, ic.vazio, "Registrar saída vazia (sem 2ª pesagem)", "", "Vazio"); }
        b += I("nv", o, BICO_COPIA, ehVira(o) && o.peso1 !== "" ? "Nova viagem (Vira): reaproveita a tara" : "Duplicar a entrada (copiar os dados do veículo)", "", ehVira(o) && o.peso1 !== "" ? "Nova viagem" : "Duplicar");
        b += I("ed", o, BICO_EDIT, "Editar", "", "Editar");
      }
      b += I("re", o, ic.reg, "Autorização de entrada", "", "Autorização");
      if(o.peso1 !== "") b += I("tk", o, ic.ticket, "Ticket de pesagem", "", "Ticket");
      if(J.podeExcluir) b += I("ex", o, BICO_LIXO, "Excluir", "dng", "Excluir");
      return PORT.linha(o, b);
    }).join("")+'</div>' : '<div class="cd-vazio"><b>Nenhum veículo aqui</b>Os veículos aparecem após a Autorização de Entrada no Pré-Gate.</div>';
  }
  function acao(e){
    var b = e.target.closest("[data-b]"); if(!b) return;
    var a = b.getAttribute("data-b"), o = J.itens.filter(function(x){ return x.id === b.getAttribute("data-id"); })[0]; if(!o) return;
    if(a === "tk") return PORT.ticket(o);
    if(a === "re") return PORT.entrada(o);
    if(a === "ed") return SIS.formMov(o.id, "Pesagem");
    if(a === "ex"){ if(confirm("Excluir a entrada nº " + o.nome + " (" + o.placa + ")? Não dá para desfazer.")) post({acao:"cad_excluir", ent:"movimentos", id:o.id}).then(function(j){ J = j; SIS.guarda(j); PORT.atualiza(j); toast("Excluído."); }, function(x){ toast(x.message, true); }); return; }
    if(a === "vz"){ if(confirm("Saída vazia para " + o.placa + " (sem 2ª pesagem)?")) gravar(copia(o, {vazio:"Sim", peso2:"", pes2_em:""})).then(function(){ toast("Saída vazia registrada."); }, function(x){ toast(x.message, true); }); return; }
    if(a === "nv") return PORT.duplicar(o);   /* já pesado: regra da Vira/duplicar abaixo; ainda sem peso: cópia simples (portaria.js) */
    janela(o, a === "p2" ? 2 : 1);
  }
  function campo(k, r, v, ops){
    return '<label><span>'+r+'</span><input data-k="'+k+'" value="'+esc(v || "")+'" list="bl-'+k+'" autocomplete="off"><datalist id="bl-'+k+'">'+(ops || []).map(function(x){ return '<option value="'+esc(x)+'">'; }).join("")+'</datalist></label>';
  }
  function usados(k){ var m = {}; J.itens.forEach(function(x){ if(x[k]) m[x[k]] = 1; }); return Object.keys(m); }
  function sel(k, r, v, ops){ return '<label><span>'+r+'</span><select data-k="'+k+'"><option value="">—</option>'+ops.map(function(x){ return '<option'+(x === v ? " selected" : "")+'>'+esc(x)+'</option>'; }).join("")+'</select></label>'; }
  /* Veículo que desce do navio rodando: não passa pelo Pré-Gate, nasce aqui. Pesa-se entrada e saída com o MESMO peso (zera a balança, líquido 0)
     e ele só sai do porto depois da autorização no Portão Principal. Destino e finalidade já vêm definidos (lista do servidor: def.finBalanca). */
  function desembarcado(){
    var d = dlg('<h2>Veículo desembarcado</h2><p class="dp-lead">Tipo de entrada: <b>Embarcação → '+esc(J.def.finBalanca[0])+'</b></p><div class="fg">'+
      campo("placa", "Placa *", "")+campo("motorista", "Motorista", "", usados("motorista"))+campo("transp", "Transportadora (ou AVULSO)", "", ["AVULSO"].concat(lista("transp")))+campo("embarcacao", "Embarcação", "", usados("embarcacao"))+
      '</div><div class="msg" id="bl-m"></div><div class="btns"><button type="button" class="btn" data-x>Cancelar</button><button type="button" class="btn pri" id="bl-ok">Criar e pesar</button></div>');
    d.querySelector("#bl-ok").onclick = function(){
      var m = {destino:"Embarcação", finalidade:J.def.finBalanca[0], oper:"Embarcação → Fora do porto (Desembarque de veículo)"};
      Array.prototype.forEach.call(d.querySelectorAll("[data-k]"), function(el){ m[el.getAttribute("data-k")] = el.value.trim(); });
      if(!m.placa) return say("bl-m", "Informe a placa.", true);
      var ok = this; ok.disabled = true; say("bl-m", "Salvando…");
      gravar(m).then(function(j){
        d.close(); toast("Veículo registrado.");
        var novo = j.itens.slice().sort(function(a, b){ return +b.nome - +a.nome; })[0]; if(novo) janela(novo, 1);   /* já abre a 1ª pesagem */
      }, function(x){ ok.disabled = false; say("bl-m", x.message, true); });
    };
  }
  /* passo 1: dados da operação + peso; passo 2: só o peso de saída */
  function janela(o, passo){
    var d = dlg('<h2>'+(passo === 1 ? "1ª pesagem" : "Saída · 2ª pesagem")+' · '+esc(o.placa)+'</h2>'+(passo === 2 && /\(rodando\)/.test(o.finalidade || "") ? '<p class="dp-lead">Veículo rodando: pode repetir o mesmo peso da 1ª pesagem (líquido 0).</p>' : "")+'<div class="fg">'+
      (passo === 1 ? sel("oper", "Tipo de operação *", o.oper, lista("oper")) + campo("motorista", "Motorista", o.motorista, usados("motorista")) + campo("transp", "Transportadora (ou AVULSO)", o.transp, ["AVULSO"].concat(lista("transp"))) +
        campo("cliente", "Cliente", o.cliente, lista("cliente")) + campo("produto", "Mercadoria", o.produto, lista("produto")) + campo("embarcacao", "Embarcação", o.embarcacao, usados("embarcacao")) + campo("di", "DI / DUIMP", o.di) + campo("solicit", "Solicitação", o.solicit) : "")+
      sel("bal"+passo, "Balança", o["bal"+passo] || o.bal1, lista("bal1"))+
      '<label class="w bl-peso"><span>Peso (kg) *</span><input id="bl-p" inputmode="numeric" autocomplete="off" placeholder="0"></label><p class="w ba-mini" id="bl-aut" hidden></p></div><div class="msg" id="bl-m"></div><div class="btns"><button type="button" class="btn" data-x>Cancelar</button><button type="button" class="btn pri" id="bl-ok">Salvar e imprimir ticket</button></div>');
    var auto = BALAUTO.vinculaPeso(d.querySelector("#bl-p"), {info: d.querySelector("#bl-aut"), ignoraArmado: passo === 2 && /\(rodando\)/.test(o.finalidade || "")});   /* peso vindo da balança: preenche e trava o campo */
    d.addEventListener("close", auto.fim);
    d.querySelector("#bl-ok").onclick = function(){
      var p = +d.querySelector("#bl-p").value.replace(/\D/g, ""), m = {};
      Array.prototype.forEach.call(d.querySelectorAll("[data-k]"), function(el){ m[el.getAttribute("data-k")] = el.value.trim(); });
      if(!p) return say("bl-m", "Informe o peso.", true);
      if(passo === 1){
        if(!m.oper) return say("bl-m", "Escolha o tipo de operação.", true);
        if(/^Fora/.test(m.oper)) m.tipo = "Recebimento"; else if(/→/.test(m.oper)) m.tipo = "Retirada";
      }
      var min = +PORTO.peso_min || 0, max = +PORTO.peso_max || 0;
      if(((min && p < min) || (max && p > max)) && !confirm("Peso " + kg(p) + " fora da faixa esperada. Salvar assim mesmo?")) return;
      m["peso"+passo] = p; m["orig"+passo] = auto.origem();   /* Balança (leitura automática) ou Manual: o servidor confere (movAntes_) */
      var ok = this; ok.disabled = true; say("bl-m", "Salvando…");
      gravar(copia(o, m)).then(function(j){ if(m["orig"+passo] === "Balança") auto.consumiu(); d.close(); toast("Pesagem salva."); PORT.ticket(j.itens.filter(function(x){ return x.id === o.id; })[0]); }, function(x){ ok.disabled = false; say("bl-m", x.message, true); });
    };
  }
  /* Vira reaproveita a tara e pede só o peso carregado; as demais operações abrem nova entrada para pesar tara nova. */
  function viagem(o){
    var vira = ehVira(o);
    var d = dlg('<h2>'+(vira ? "Nova viagem (Vira)" : "Duplicar entrada")+' · '+esc(o.placa)+'</h2><p>'+(vira ? "Tara reaproveitada: <b>"+kg(o.peso1)+"</b>. Informe o peso carregado, ou deixe em branco para encerrar saindo vazio." : "Cria uma nova entrada com os mesmos dados, para pesar de novo.")+'</p>'+
      (vira ? '<div class="fg"><label class="w bl-peso"><span>Peso carregado (kg)</span><input id="bl-p" inputmode="numeric" autocomplete="off"></label></div>' : "")+
      '<div class="msg" id="bl-m"></div><div class="btns"><button type="button" class="btn" data-x>Cancelar</button>'+(vira ? '<button type="button" class="btn" id="bl-nt">Pesar tara nova</button>' : "")+'<button type="button" class="btn pri" id="bl-ok">Confirmar</button></div>');
    function criar(peso2, taraNova){
      if(!o.destino && J.def.destinos){   /* entrada antiga, de antes do cadastro de destino: a nova viagem precisa de destino e finalidade */
        toast("Esta entrada é antiga e não tem destino. Use Editar para informar o destino e a finalidade e tente de novo.", true);
        return;
      }
      var novo = copia(o, {id:"", nome:"", ent_em:"", peso1:"", pes1_em:"", peso2:"", pes2_em:"", liquido:"", vazio:"", virou:"", aut:"", aut_em:"", conf:"", sai_em:"", gate_sai:"", solicit:""});
      if(vira && !taraNova){ novo.peso1 = o.peso1; if(peso2) novo.peso2 = peso2; else novo.vazio = "Sim"; }
      var aberta = grupo(o);
      if(aberta === "saida") return say("bl-m", "Registre antes a saída da viagem atual.", true);
      Array.prototype.forEach.call(d.querySelectorAll("button"), function(x){ x.disabled = true; }); say("bl-m", "Salvando…");
      (aberta ? gravar(copia(o, {virou:"Sim"})) : Promise.resolve()).then(function(){ return gravar(novo); }).then(function(j){
        d.close(); toast("Nova viagem criada."); if(peso2) PORT.ticket(j.itens.slice().sort(function(a, b){ return +b.nome - +a.nome; })[0]);
      }, function(x){ Array.prototype.forEach.call(d.querySelectorAll("button"), function(y){ y.disabled = false; }); say("bl-m", x.message, true); });
    }
    d.querySelector("#bl-ok").onclick = function(){ var el = d.querySelector("#bl-p"); criar(el ? +el.value.replace(/\D/g, "") : 0); };
    if(vira) d.querySelector("#bl-nt").onclick = function(){ criar(0, true); };
  }
  return {desenha:desenha, viagem:function(o, j){ J = j; viagem(o); }};
})();
