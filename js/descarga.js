/* Operação de descarga (Acostagem): lotes da embarcação/viagem x pesagens da Balança.
   Descarga = pesagem do lote com destino "Embarcação". A retirada posterior do armazém não conta de novo. */
var DESC = (function(){
  var root, L, LJ, M, sel = "", lote = "", pre = "";
  function n(v){ return String(v || "").trim().toUpperCase(); }
  function t(v){ return Number(v || 0).toLocaleString("pt-BR", {maximumFractionDigits:3}) + " t"; }
  function doNavio(m, ce){ return m.ce === ce && (m.destino === "Embarcação" || (!m.destino && /^Embarcação →/.test(m.oper || ""))); }
  function feito(itens, ce){ return itens.filter(function(m){ return doNavio(m, ce) && Number(m.liquido) > 0; }); }
  function soma(a){ return a.reduce(function(s, m){ return s + (Number(m.liquido) || 0); }, 0) / 1000; }
  /* Armazém do porto: quem diz para onde a carga foi é o tipo de operação escolhido na Balança */
  function entrou(m){ return /→ Armazém do porto/.test(m.oper || "") && !/^Armazém/.test(m.oper); }
  function saiu(m){ return /^Armazém do porto → (Fora|Embarcação)/.test(m.oper || ""); }
  function direto(m){ return /^Embarcação → Fora/.test(m.oper || ""); }
  function arm(itens, ce){
    var a = itens.filter(function(m){ return m.ce === ce && Number(m.liquido) > 0; }), e = soma(a.filter(entrou)), r = soma(a.filter(saiu));
    return {ent:e, ret:r, saldo:Math.round((e - r) * 1000) / 1000, tem:!!(e || r)};
  }
  function rumo(m){ return /^Fora do porto → Embarcação/.test(m.oper || "") ? "Embarque" : direto(m) ? "Direto para fora" : saiu(m) ? "Retirada do armazém" : entrou(m) ? "Para o armazém" : "A definir na Balança"; }
  function chave(d){ return d.embarcacao + " · viagem " + d.viagem; }

  function tela(el){
    root = el; root.innerHTML = '<div class="cd-vazio">Carregando…</div>';
    Promise.all([post({acao:"cad_lista", ent:"duimps"}), post({acao:"cad_lista", ent:"movimentos"})]).then(function(r){
      if(!root.isConnected) return;
      LJ = r[0]; if(window.SIS && SIS.cache) SIS.cache("duimps", LJ); L = r[0].itens.filter(function(d){ return d.ativo !== "nao"; }); M = r[1]; desenha();
    }, function(e){ root.innerHTML = '<div class="cd-vazio"><b>Não foi possível abrir</b>' + esc(e.message) + '</div>'; });
  }

  function emb(m){ return /→ Embarcação/.test(m.oper || "") || m.finalidade === "Embarque de Produtos"; }
  function noLineup(aba){ return typeof listOf === "function" ? listOf(aba) : []; }
  /* a caixa traz TODAS as atracadas (com ou sem lote) e, depois, as demais viagens que têm lotes */
  function opcoes(){
    var ops = [], usadas = {};
    function add(navio, s, grupo){
      var vs = L.filter(function(d){ return n(d.embarcacao) === n(navio); }).map(function(d){ return String(d.viagem); }).filter(function(v, i, a){ return a.indexOf(v) === i; });
      (vs.length ? vs : [""]).forEach(function(v){
        var k = n(navio) + "|" + v; if(usadas[k]) return; usadas[k] = 1;
        ops.push({k:k, navio:navio, viagem:v, s:s, rot:navio + (v ? " · viagem " + v : " · sem lotes"), grupo:grupo, atracada:grupo === "Atracadas"});
      });
    }
    [["atracados", "Atracadas"], ["fundeados", "Fundeadas"], ["previstos", "Previstas"]].forEach(function(g){ noLineup(g[0]).forEach(function(x){ add(x.navio, x, g[1]); }); });
    if(pre && !ops.some(function(o){ return n(o.navio) === n(pre); })) add(pre, noLineup("desatracados").filter(function(x){ return n(x.navio) === n(pre); })[0], "Desatracadas");
    L.slice().reverse().forEach(function(d){ add(d.embarcacao, null, "Outras com lotes"); });
    return ops;
  }
  function kpi(r, v){ return '<div><small>' + r + '</small><b>' + v + '</b></div>'; }
  /* pesagens da embarcação sem lote: valem a partir da chegada desta escala */
  function semLote(o){
    var ini = o.s && typeof parseDate === "function" ? parseDate(o.s.chegada || o.s.atracacao) : null;
    if(ini) ini.setHours(0, 0, 0, 0);
    return M.itens.filter(function(m){ return !m.ce && n(m.embarcacao) === n(o.navio) && (!ini || !parseDate(m.ent_em) || parseDate(m.ent_em) >= ini); });
  }
  /* o que foi lançado à mão no Line-up (botão Operação) */
  function manual(o){
    var x = o.s; if(!x) return "";
    var h = "", sent = typeof somaSent === "function";
    [["D", "Descarga"], ["E", "Embarque"]].forEach(function(p){
      var pv = sent ? somaSent(x, p[0]) : 0, mv = sent ? somaSent(x, p[0], "m") : 0;
      if(pv || mv) h += kpi(p[1] + " prevista/o", t(pv)) + kpi(p[1] + " lançada/o", t(mv));
    });
    if(!h) h = kpi("Previsto", t(x.prev)) + kpi("Lançado", t(x.mov));
    var pode = typeof window.pode === "function" && window.pode("atracados", "atracados", "ton_movimentada") && noLineup("atracados").indexOf(x) >= 0;
    return '<h3>Lançamento manual (Line-up)' + (x.cais ? " · berço " + esc(x.cais) : "") + (x.cbo ? " · CBO " + esc(x.cbo) : "") + '</h3><div class="ds-kpi">' + h + '</div>' +
      (pode ? '<div><button type="button" class="btn pri" id="ds-man">Lançar manualmente</button></div>' : "");
  }

  function desenha(){
    var ops = opcoes();
    if(pre){ var p = ops.filter(function(o){ return n(o.navio) === n(pre); })[0]; if(p){ sel = p.k; lote = ""; } }
    var o = ops.filter(function(x){ return x.k === sel; })[0] || ops[0];
    sel = o ? o.k : "";
    var ls = o ? L.filter(function(d){ return n(d.embarcacao) === n(o.navio) && String(d.viagem) === o.viagem; }) : [];
    var soltas = o ? semLote(o) : [], pesadas = soltas.filter(function(m){ return Number(m.liquido) > 0; });
    var decl = 0, desc = 0, viagens = 0, fora = 0, noArm = 0, retir = 0;
    var cards = ls.map(function(d){
      var v = feito(M.itens, d.nome), q = Number(d.qtd) || 0, x = soma(v), p = q ? Math.min(100, x / q * 100) : 0;
      var a = arm(M.itens, d.nome), f = soma(v.filter(direto));
      decl += q; desc += x; viagens += v.length; fora += f; noArm += a.saldo; retir += a.ret;
      var pode = o.atracada && M.podeEditar && d.sit === "Liberada" && q - x > 0;
      var linha = [f ? "Direto para fora: " + t(f) : "", a.tem ? "Para o armazém: " + t(a.ent) : "", a.ret ? "Retirado: " + t(a.ret) : "", a.tem ? "Em armazém: <b>" + t(a.saldo) + "</b>" : ""].filter(Boolean).join(" · ");
      return '<div class="ds-lote' + (lote === d.nome ? " on" : "") + '" data-ce="' + esc(d.nome) + '">' +
        '<div class="ds-top"><b>' + esc(d.bl ? "BL " + d.bl : "CE " + d.nome) + '</b>' + (d.di ? '<span>DI ' + esc(d.di) + '</span>' : "") + '<span>' + esc([d.cliente, d.produto].filter(Boolean).join(" · ") || "Sem cliente/mercadoria") + '</span>' +
        '<em>' + esc([d.modal, d.sit].filter(Boolean).join(" · ")) + '</em></div>' +
        '<div class="ds-bar"><i style="width:' + p.toFixed(1) + '%"></i></div>' +
        '<div class="ds-num"><span>' + t(x) + ' de ' + t(q) + ' · saldo <b>' + t(Math.round((q - x) * 1000) / 1000) + '</b> · ' + v.length + ' viagens</span>' +
        (pEd ? '<button type="button" class="btn" data-ed="' + esc(d.id) + '">Editar</button>' : "") + (pode ? '<button type="button" class="btn pri" data-ent="' + esc(d.nome) + '">Registrar entrada</button>' : "") + '</div>' +
        (linha ? '<div class="ds-arm">' + linha + (a.saldo < 0 ? ' · <strong>retirada maior que a entrada, confira</strong>' : "") + '</div>' : "") + '</div>';
    }).join("");
    var movs = M.itens.filter(function(m){ return ls.some(function(d){ return (!lote || lote === d.nome) && (doNavio(m, d.nome) || (m.ce === d.nome && (entrou(m) || saiu(m)))); }) || (!lote && soltas.indexOf(m) >= 0); }).reverse();
    var prevD = o && o.s && typeof somaSent === "function" ? somaSent(o.s, "D") : 0, somaL = ls.reduce(function(s, d){ return s + (Number(d.qtd) || 0); }, 0);
    var avisoL = prevD > 0 && Math.abs(prevD - somaL) > 0.5 ? '<p class="cd-note">Os lotes somam <b>' + t(somaL) + '</b>, e a descarga prevista no Line-up é de <b>' + t(prevD) + '</b>. Confira se faltam lotes ou se a previsão precisa de ajuste.</p>' : "";
    var emE = pesadas.filter(emb), emD = pesadas.filter(function(m){ return !emb(m); });
    var pEd = !!LJ.podeEditar;
    root.innerHTML = '<div class="ds"><div class="ds-topo"><label class="ds-sel">Embarcação <select id="ds-v">' +
      ["Atracadas", "Fundeadas", "Previstas", "Desatracadas", "Outras com lotes"].map(function(g){
        var a = ops.filter(function(x){ return x.grupo === g; });
        return a.length ? '<optgroup label="' + g + '">' + a.map(function(x){ return '<option value="' + esc(x.k) + '"' + (x.k === sel ? " selected" : "") + '>' + esc(x.rot) + '</option>'; }).join("") + '</optgroup>' : "";
      }).join("") + '</select></label>' +
      (pEd ? '<span class="ds-acoes"><button type="button" class="btn pri" id="ds-novo">+ Novo lote</button><button type="button" class="btn" id="ds-xml">Importar arquivo ANTAQ (XML)</button></span>' : "") + '</div>' +
      (!o ? '<div class="cd-vazio"><b>Nenhuma embarcação no Line-up</b></div>' : (o.atracada ? "" : '<p class="cd-note">Esta embarcação ainda não está atracada (' + esc(o.grupo.toLowerCase()) + '). Dá para cadastrar e importar os lotes agora; a descarga e o embarque só começam quando ela atracar.</p>') + (o.atracada ? manual(o) : "") +
      (soltas.length ? '<h3>Balança (sem lote)</h3><div class="ds-kpi">' + kpi("Descarga pesada", t(soma(emD))) + kpi("Embarque pesado", t(soma(emE))) + kpi("Viagens", pesadas.length) + '</div>' : "") +
      (ls.length ? '<h3>Lotes</h3>' + avisoL : '<p class="cd-note">Esta embarcação não tem lotes' + (pEd ? ': use “+ Novo lote” ou importe o arquivo ANTAQ.' : ".") + '</p>') + (!ls.length ? "" :
      '<div class="ds-kpi">' + kpi("Declarado", t(decl)) + kpi("Descarregado", t(desc) + (decl ? " (" + (desc / decl * 100).toFixed(1).replace(".", ",") + "%)" : "")) +
        kpi("Saldo", t(Math.round((decl - desc) * 1000) / 1000)) + kpi("Viagens", viagens) + kpi("Direto para fora", t(fora)) + kpi("Em armazém", t(Math.round(noArm * 1000) / 1000)) + (retir ? kpi("Retirado do armazém", t(retir)) : "") + '</div>' + cards) +
      '<h3>Movimentações da Balança' + (lote ? " do lote " + esc(lote) : "") + '</h3><div class="mv-scroll"><table class="cd-tbl"><thead><tr><th>Entrada nº</th><th>Placa</th><th>Lote</th><th>Rumo</th><th>Peso líquido</th><th>Pesado em</th></tr></thead><tbody>' +
        (movs.map(function(m){ return '<tr><td>' + esc(m.nome) + '</td><td>' + esc(m.placa) + '</td><td>' + esc(m.ce || "—") + '</td><td>' + rumo(m) + '</td><td>' + (Number(m.liquido) > 0 ? Number(m.liquido).toLocaleString("pt-BR") + " kg" : "Aguardando pesagem") + '</td><td>' + esc(m.pes2_em || "—") + '</td></tr>'; }).join("") ||
          '<tr><td colspan="6">Nenhuma movimentação.</td></tr>') + '</tbody></table></div>') + '</div>';
    pre = "";
    var bn = root.querySelector("#ds-novo"), bx = root.querySelector("#ds-xml");
    if(bn) bn.onclick = function(){ SIS.lote(""); };
    if(bx) bx.onclick = function(){ if(!o) return toast("Selecione a embarcação.", true); SIS.importar(LJ, o.navio); };
    var bm = root.querySelector("#ds-man");
    if(bm) bm.onclick = function(){
      avancar(o.s, "operacao");
      var dg = document.querySelector("dialog[open]"); if(dg) dg.addEventListener("close", function(){ setTimeout(function(){ if(root.isConnected) tela(root); }, 600); });
    };
    root.querySelector("#ds-v").onchange = function(){ sel = this.value; lote = ""; desenha(); };
    Array.prototype.forEach.call(root.querySelectorAll(".ds-lote"), function(c){
      c.onclick = function(e){
        var ed = e.target.closest("[data-ed]");
        if(ed) return SIS.lote(ed.getAttribute("data-ed"));
        var b = e.target.closest("[data-ent]");
        if(!b){ lote = lote === c.getAttribute("data-ce") ? "" : c.getAttribute("data-ce"); return desenha(); }
        var d = L.filter(function(x){ return x.nome === b.getAttribute("data-ent"); })[0];
        DEST.entrada(M, null, function(r){ M = r; SIS.guarda(r); toast("Salvo."); desenha(); }, {embarcacao:d.embarcacao, ce:d.nome});
      };
    });
  }

  /* resumo do lote na janela de pesagem da Balança */
  function resumo(j, o){
    var l = ((j.def && j.def.lotes) || []).filter(function(x){ return x.v === o.ce; })[0];
    if(!l) return "";
    var x = soma(feito(j.itens, o.ce)), a = arm(j.itens, o.ce);
    return '<p class="bl-dica ds-mini">Lote <b>' + esc(l.bl || l.v) + '</b> · declarado ' + t(l.q) + ' · descarregado ' + t(x) + ' · saldo a descarregar <b>' + t(Math.round((l.q - x) * 1000) / 1000) + '</b>' + (a.tem ? ' · em armazém <b>' + t(a.saldo) + '</b>' : "") + '</p>';
  }

  return {tela:tela, resumo:resumo, abrir:function(navio){ pre = navio; }};
})();
