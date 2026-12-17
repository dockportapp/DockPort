/* BALANÇA (js/balanca.js): painel de pesagem (escolhe-se a autorização de entrada e digita-se ou lê-se o peso) com a lista de entradas autorizadas logo abaixo.
   O cadastro de veículos e motoristas fica em Cadastros; a entrada, no Pré-Gate. Regras por tipo de operação: movAntes_ (Code.gs). */
var BAL = (function(){
  var F = {q:"", aba:"pesar", sel:""}, J, ROOT, REC, AUTO;
  var $ = function(id){ return document.getElementById(id); };
  var ABAS = [["pesar","Aguardando 1ª pesagem"],["saida","Aguardando 2ª pesagem"],["feitos","Pesagem concluída"],["todos","Todas"]];
  function grupo(o){ return o.sai_em || o.virou ? "" : o.peso1 === "" ? "pesar" : o.peso2 === "" && !o.vazio ? "saida" : "feitos"; }
  function lista(k){ var c = J.def.cols.filter(function(x){ return x.k === k; })[0] || {}; return c.op || c.o || []; }
  function kg(v){ return v === "" || v == null ? "—" : Number(v).toLocaleString("pt-BR") + " kg"; }
  function sel_(v){ return v === "Balança" ? ' <small class="ba-sel" title="Peso lido da balança (leitura automática)">⚖ auto</small>' : v === "Manual" ? ' <small class="ba-sel man" title="Peso digitado">manual</small>' : ""; }
  function ehVira(o){ return /\(Vira\)/.test(o.oper || ""); }
  function gravar(reg){ return post({acao:"cad_salvar", ent:"movimentos", registro:reg}).then(function(j){ J = j; SIS.guarda(j); PORT.atualiza(j); return j; }); }
  var PEND = {};   /* pesagens sendo salvas em segundo plano, por id da entrada */
  function pesarFundo(o, m){
    PEND[o.id] = 1; if(typeof SALVANDO === "number") SALVANDO++;
    F.sel = ""; campoSel(); painel(); toast("Salvando pesagem " + o.placa + "…");
    function fim(){ delete PEND[o.id]; if(typeof SALVANDO === "number") SALVANDO--; if($("bl-pn")) painel(); }
    gravar(copia(o, m)).then(function(j){
      fim(); toast("Pesagem salva: " + o.placa);
      PORT.ticket(j.itens.filter(function(x){ return x.id === o.id; })[0]);
    }, function(x){
      fim();
      if(confirm("A pesagem da placa " + o.placa + " NÃO foi salva (" + kg(m.peso2 || m.peso1) + ").\n" + x.message + "\n\nTentar salvar de novo?")) pesarFundo(o, m);
    });
  }
  function copia(o, m){ return Object.assign({}, o, m); }
  function bt(a, o, t, c){ return '<button type="button" class="btn '+(c || "")+'" data-b="'+a+'" data-id="'+esc(o.id)+'">'+t+'</button>'; }

  function desenha(root, j, recarrega){
    ROOT = root; J = j; REC = recarrega;
    var antes = {sel:F.sel, v:[]};   /* a tela pode ser redesenhada quando um salvamento termina: não apagar o que está sendo digitado */
    if($("bl-pn")) Array.prototype.forEach.call($("bl-pn").querySelectorAll("[data-k],#bl-p"), function(el){ if(el.value && !el.classList.contains("bal-auto")) antes.v.push([el.id === "bl-p" ? "#bl-p" : '[data-k="' + el.getAttribute("data-k") + '"]', el.value]); });
    setTimeout(function(){ if(F.sel && F.sel === antes.sel && $("bl-pn")) antes.v.forEach(function(p){ var el = $("bl-pn").querySelector(p[0]); if(el && !el.readOnly) el.value = p[1]; }); }, 0);
    var n = {pesar:0, saida:0, feitos:0}; J.itens.forEach(function(o){ var g = grupo(o); if(g) n[g]++; });
    n.todos = n.pesar + n.saida + n.feitos;
    root.innerHTML = '<div id="bl-auto"></div>'+
      '<section class="bl-pes"><h3 class="sis-gt">Pesagem</h3><label class="bl-sel"><span>Autorização de entrada</span><input id="bl-sel" list="bl-sel-l" placeholder="Digite a placa ou o nº, ou escolha na lista" autocomplete="off" aria-label="Autorização de entrada"><datalist id="bl-sel-l"></datalist></label><div id="bl-pn"></div></section>'+
      '<h3 class="sis-gt">Entradas autorizadas</h3><div class="bl-abas" role="tablist">'+ABAS.map(function(a){ return '<button type="button" role="tab" class="bl-kpi" data-aba="'+a[0]+'" aria-selected="'+(F.aba === a[0])+'"><b>'+n[a[0]]+'</b><span>'+a[1]+'</span></button>'; }).join("")+'</div>'+
      '<div class="cd-top"><input class="q" id="bl-q" type="search" placeholder="Placa, motorista, DI, solicitação… (a busca inclui viagens anteriores)" aria-label="Buscar" value="'+esc(F.q)+'"><button type="button" class="btn" id="bl-atu">Atualizar</button>'+(J.podeEditar && J.def.finBalanca ? '<button type="button" class="btn pri" id="bl-dsb">+ Veículo desembarcado</button>' : "")+'</div>'+
      '<div id="bl-l"></div>';
    BALAUTO.monta($("bl-auto"), {admin: !!EDIT.admin, pode: !!J.podeEditar});   /* leitura automática da balança (js/balanca-auto.js) */
    $("bl-q").oninput = function(){ F.q = this.value; cartoes(); };
    $("bl-atu").onclick = REC;
    if($("bl-dsb")) $("bl-dsb").onclick = desembarcado;
    root.querySelector(".bl-abas").onclick = function(e){   /* só troca a lista: o que está no painel de pesagem não se perde */
      var b = e.target.closest("[data-aba]"); if(!b) return; F.aba = b.getAttribute("data-aba");
      Array.prototype.forEach.call(root.querySelectorAll("[data-aba]"), function(x){ x.setAttribute("aria-selected", x === b ? "true" : "false"); });
      cartoes();
    };
    $("bl-l").onclick = acao;
    campoSel();
    painel();
    cartoes();
  }
  /* ---------- painel de pesagem ---------- */
  function rotuloSel(o){ return "Nº " + o.nome + " · " + (o.placa || "—") + (o.transp ? " · " + o.transp : ""); }
  /* Tipo de operação sugerido a partir do destino e da finalidade da autorização de entrada (o Pré-Gate não pergunta a operação) */
  var OPER_DE = {
    "Embarcação|Descarga de Produtos":"Embarcação → Fora do porto (Descarga)", "Embarcação|Embarque de Produtos":"Fora do porto → Embarcação (Embarque)",
    "Embarcação|Embarque de veículo (rodando)":"Fora do porto → Embarcação (Embarque de veículo)", "Embarcação|Desembarque de veículo (rodando)":"Embarcação → Fora do porto (Desembarque de veículo)", "Embarcação|Equipamento para operação":"Equipamento para operação",
    "Instalação portuária|Entrega de carga":"Fora do porto → Armazém do porto", "Instalação portuária|Retirada de carga":"Armazém do porto → Fora do porto (Expedição)",
    "Instalação portuária|Transferência/remanejamento de carga":"Armazém do porto → Armazém do porto", "Instalação portuária|Serviços":"Entrada para serviços",
    "Instalação de terceiros|Retirada de carga":"Armazém/Pátio de terceiros → Fora do porto (Expedição de terceiros)", "Instalação de terceiros|Serviços":"Entrada para serviços",
    "Balança|Pesagem":"Apenas pesagem de aferição"
  };
  function operDe(o){
    if(o.oper) return o.oper;
    var v = OPER_DE[(o.destino || "") + "|" + (o.finalidade || "")];
    if(!v && o.destino === "Embarcação" && o.finalidade) v = "Entrada para serviços";   /* reparo, abastecimento, retirada de óleo/lixo… */
    return v && lista("oper").indexOf(v) >= 0 ? v : "";
  }
  function campoSel(){
    var its = J.itens.filter(function(o){ return grupo(o) === "pesar" || grupo(o) === "saida"; }).sort(function(a, b){ return +b.nome - +a.nome; });
    $("bl-sel-l").innerHTML = its.map(function(o){ return '<option value="'+esc(rotuloSel(o))+'">'; }).join("");
    var cur = F.sel && J.itens.filter(function(x){ return x.id === F.sel; })[0]; $("bl-sel").value = cur ? rotuloSel(cur) : "";
    $("bl-sel").oninput = function(){
      var v = this.value.trim().toUpperCase(), ach = null;
      if(v){
        var lim = v.replace(/[^A-Z0-9]/g, "");
        ach = J.itens.filter(function(o){ return rotuloSel(o).toUpperCase() === v; })[0]
          || J.itens.filter(function(o){ return (grupo(o) === "pesar" || grupo(o) === "saida") && (String(o.nome) === v.replace(/^N[º°O]?\s*/, "") || String(o.placa || "").toUpperCase().replace(/[^A-Z0-9]/g, "") === lim); })[0];
      }
      var novo = ach ? ach.id : ""; if(novo !== F.sel){ F.sel = novo; painel(); }
    };
  }
  function selecionar(id){
    F.sel = id; campoSel(); painel();
    var el = ROOT && ROOT.querySelector(".bl-pes"); if(el && el.scrollIntoView) el.scrollIntoView({behavior:"smooth", block:"start"});
  }
  function dado(r, v){ return v ? '<div><dt>'+r+'</dt><dd>'+esc(v)+'</dd></div>' : ""; }
  function painel(){
    if(AUTO){ AUTO.fim(); AUTO = null; }
    var host = $("bl-pn"); if(!host) return;
    var o = F.sel && J.itens.filter(function(x){ return x.id === F.sel; })[0];
    if(o && PEND[o.id]){ host.innerHTML = '<p class="bl-dica">Salvando a pesagem de <b>' + esc(o.placa) + '</b>… você já pode escolher outro veículo.</p>'; return; }
    if(!o){ F.sel = ""; host.innerHTML = '<p class="bl-dica">Escolha uma autorização de entrada para pesar. Os dados da entrada aparecem aqui e só falta o peso.</p>'; return; }
    var g = grupo(o), passo = g === "pesar" ? 1 : g === "saida" ? 2 : 0, rodando = /\(rodando\)/.test(o.finalidade || "");
    var dados = '<dl class="au-res bl-dados">'+dado("Entrada nº", o.nome)+dado("Placa", (o.placa || "") + (o.carreta ? " / " + o.carreta : ""))+dado("Motorista", o.motorista)+dado("Transportadora", o.transp)+
      dado("Cliente", o.cliente)+dado("Produto", o.produto)+dado("Documento", o.di)+dado("Embarcação", o.embarcacao)+dado("Tipo de entrada", PORT.txt(o))+(passo === 1 ? "" : dado("Operação", o.oper))+
      (passo === 2 ? dado("1ª pesagem", kg(o.peso1)) : "")+'</dl>' + (window.DESC ? DESC.resumo(J, o) : "");
    if(!passo){
      host.innerHTML = dados+'<p class="bl-dica">'+(o.sai_em || o.virou ? "Esta entrada já foi encerrada." : "A pesagem desta entrada já foi concluída.")+'</p><div class="btns"><button type="button" class="btn" id="bl-lp">Limpar</button>'+(o.peso1 !== "" ? '<button type="button" class="btn pri" id="bl-tk">Imprimir ticket</button>' : "")+'</div>';
      $("bl-lp").onclick = function(){ F.sel = ""; campoSel(); painel(); };
      if($("bl-tk")) $("bl-tk").onclick = function(){ PORT.ticket(o); };
      return;
    }
    var pode = J.podeEditar;
    host.innerHTML = dados+(pode ? '<div class="fg bl-ctl">'+
      (passo === 1 ? sel("oper", "Tipo de operação *", operDe(o), lista("oper")) : "")+
      sel("bal"+passo, "Balança", o["bal"+passo] || o.bal1, lista("bal1"))+
      '<label class="bl-peso"><span>Peso '+(passo === 1 ? "(1ª pesagem)" : "(2ª pesagem)")+' em kg *</span><input id="bl-p" inputmode="numeric" autocomplete="off" placeholder="0"></label>'+
      '<p class="w ba-mini" id="bl-aut" hidden></p></div>'+(passo === 2 && rodando ? '<p class="bl-dica">Veículo rodando: pode repetir o mesmo peso da 1ª pesagem (líquido 0).</p>' : "")+
      '<div class="msg" id="bl-m"></div><div class="btns"><button type="button" class="btn" id="bl-lp">Limpar</button>'+(passo === 2 ? '<button type="button" class="btn" id="bl-vz">Saída vazia</button>' : "")+'<button type="button" class="btn pri" id="bl-ok">Salvar e imprimir ticket</button></div>'
      : '<p class="bl-dica">Você não tem permissão para registrar pesagens.</p>');
    if(!pode) return;
    AUTO = BALAUTO.vinculaPeso($("bl-p"), {info: $("bl-aut"), ignoraArmado: passo === 2 && rodando});   /* peso vindo da balança: preenche e trava o campo; também pode ser digitado */
    $("bl-lp").onclick = function(){ F.sel = ""; campoSel(); painel(); };
    if($("bl-vz")) $("bl-vz").onclick = function(){ if(confirm("Saída vazia para " + o.placa + " (sem 2ª pesagem)?")) gravar(copia(o, {vazio:"Sim", peso2:"", pes2_em:""})).then(function(){ toast("Saída vazia registrada."); F.sel = ""; desenha(ROOT, J, REC); }, function(x){ toast(x.message, true); }); };
    $("bl-ok").onclick = function(){
      var p = +$("bl-p").value.replace(/\D/g, ""), m = {};
      Array.prototype.forEach.call(host.querySelectorAll("[data-k]"), function(el){ m[el.getAttribute("data-k")] = el.value.trim(); });
      if(!p) return say("bl-m", "Informe o peso.", true);
      if(passo === 1){
        var op = m.oper; if(!op) return say("bl-m", "Escolha o tipo de operação.", true);
        if(/^Fora/.test(op)) m.tipo = "Recebimento"; else if(/→/.test(op)) m.tipo = "Retirada";
      }
      var min = +PORTO.peso_min || 0, max = +PORTO.peso_max || 0;
      if(((min && p < min) || (max && p > max)) && !confirm("Peso " + kg(p) + " fora da faixa esperada. Salvar assim mesmo?")) return;
      m["peso"+passo] = p; m["orig"+passo] = AUTO.origem();   /* Balança (leitura automática) ou Manual: o servidor confere (movAntes_) */
      if(m["orig"+passo] === "Balança") AUTO.consumiu();   /* essa leitura não preenche o próximo veículo */
      pesarFundo(o, m);
    };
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
    if(PEND[o.id] && a !== "tk" && a !== "re") return toast("Aguarde: esta pesagem ainda está sendo salva.");
    if(a === "tk") return PORT.ticket(o);
    if(a === "re") return PORT.entrada(o);
    if(a === "ed") return SIS.formMov(o.id, "Pesagem");
    if(a === "ex"){ if(confirm("Excluir a entrada nº " + o.nome + " (" + o.placa + ")? Não dá para desfazer.")) post({acao:"cad_excluir", ent:"movimentos", id:o.id}).then(function(j){ J = j; SIS.guarda(j); PORT.atualiza(j); toast("Excluído."); }, function(x){ toast(x.message, true); }); return; }
    if(a === "vz"){ if(confirm("Saída vazia para " + o.placa + " (sem 2ª pesagem)?")) gravar(copia(o, {vazio:"Sim", peso2:"", pes2_em:""})).then(function(){ toast("Saída vazia registrada."); }, function(x){ toast(x.message, true); }); return; }
    if(a === "nv") return PORT.duplicar(o);   /* já pesado: regra da Vira/duplicar abaixo; ainda sem peso: cópia simples (portaria.js) */
    selecionar(o.id);   /* 1ª ou 2ª pesagem: carrega a entrada no painel de pesagem, no alto da tela */
  }
  function campo(k, r, v, ops){
    return '<label><span>'+r+'</span><input data-k="'+k+'" value="'+esc(v || "")+'" list="bl-'+k+'" autocomplete="off"><datalist id="bl-'+k+'">'+(ops || []).map(function(x){ return '<option value="'+esc(x)+'">'; }).join("")+'</datalist></label>';
  }
  function sel(k, r, v, ops){ return '<label><span>'+r+'</span><select data-k="'+k+'"><option value="">—</option>'+ops.map(function(x){ return '<option'+(x === v ? " selected" : "")+'>'+esc(x)+'</option>'; }).join("")+'</select></label>'; }
  /* Veículo que desce do navio rodando: não passa pelo Pré-Gate, nasce aqui. Pesa-se entrada e saída com o MESMO peso (zera a balança, líquido 0)
     e ele só sai do porto depois da autorização no Portão Principal. Destino e finalidade já vêm definidos (lista do servidor: def.finBalanca). */
  function desembarcado(){
    var d = dlg('<h2>Veículo desembarcado</h2><p class="dp-lead">Tipo de entrada: <b>Embarcação → '+esc(J.def.finBalanca[0])+'</b></p><div class="fg">'+
      campo("placa", "Placa *", "")+campo("motorista", "Motorista", "", [])+campo("transp", "Transportadora (ou AVULSO)", "", ["AVULSO"].concat(lista("transp")))+sel("embarcacao", "Embarcação (do Line-up)", "", (J.def.navios || []).map(function(x){ return x.n; }))+
      '</div><div class="msg" id="bl-m"></div><div class="btns"><button type="button" class="btn" data-x>Cancelar</button><button type="button" class="btn pri" id="bl-ok">Criar e pesar</button></div>');
    post({acao:"pregate_listas"}).then(function(r){ var dl = d.querySelector("#bl-motorista"); if(dl) dl.innerHTML = (r.motoristas || []).slice(0, 500).map(function(x){ return '<option value="'+esc(x.n)+'">'; }).join(""); }, function(){});   /* motoristas do cadastro */
    d.querySelector("#bl-ok").onclick = function(){
      var m = {destino:"Embarcação", finalidade:J.def.finBalanca[0], oper:"Embarcação → Fora do porto (Desembarque de veículo)"};
      Array.prototype.forEach.call(d.querySelectorAll("[data-k]"), function(el){ m[el.getAttribute("data-k")] = el.value.trim(); });
      if(!m.placa) return say("bl-m", "Informe a placa.", true);
      var ok = this; ok.disabled = true; say("bl-m", "Salvando…");
      gravar(m).then(function(j){
        d.close(); toast("Veículo registrado.");
        var novo = j.itens.slice().sort(function(a, b){ return +b.nome - +a.nome; })[0]; if(novo) selecionar(novo.id);   /* já carrega a 1ª pesagem no painel */
      }, function(x){ ok.disabled = false; say("bl-m", x.message, true); });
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
