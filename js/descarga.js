/* Operação de descarga (Acostagem): lotes da embarcação/viagem x pesagens da Balança.
   Descarga = pesagem do lote com destino "Embarcação". A retirada posterior do armazém não conta de novo. */
var DESC = (function(){
  var root, L, M, sel = "", lote = "", pre = "";
  function n(v){ return String(v || "").trim().toUpperCase(); }
  function t(v){ return Number(v || 0).toLocaleString("pt-BR", {maximumFractionDigits:3}) + " t"; }
  function doNavio(m, ce){ return m.ce === ce && (m.destino === "Embarcação" || (!m.destino && /^Embarcação →/.test(m.oper || ""))); }
  function feito(itens, ce){ return itens.filter(function(m){ return doNavio(m, ce) && Number(m.liquido) > 0; }); }
  function soma(a){ return a.reduce(function(s, m){ return s + (Number(m.liquido) || 0); }, 0) / 1000; }
  function chave(d){ return d.embarcacao + " · viagem " + d.viagem; }

  function tela(el){
    root = el; root.innerHTML = '<div class="cd-vazio">Carregando…</div>';
    Promise.all([post({acao:"cad_lista", ent:"duimps"}), post({acao:"cad_lista", ent:"movimentos"})]).then(function(r){
      if(!root.isConnected) return;
      L = r[0].itens.filter(function(d){ return d.ativo !== "nao"; }); M = r[1]; desenha();
    }, function(e){ root.innerHTML = '<div class="cd-vazio"><b>Não foi possível abrir</b>' + esc(e.message) + '</div>'; });
  }

  function desenha(){
    var grupos = L.map(chave).filter(function(x, i, a){ return a.indexOf(x) === i; }).reverse();
    if(pre){ sel = grupos.filter(function(g){ return n(g.split(" · viagem ")[0]) === n(pre); })[0] || "-"; lote = ""; }
    if(!sel || (sel !== "-" && grupos.indexOf(sel) < 0)) sel = grupos[0] || "-";
    var ls = L.filter(function(d){ return chave(d) === sel; }), decl = 0, desc = 0, viagens = 0;
    var cards = ls.map(function(d){
      var v = feito(M.itens, d.nome), q = Number(d.qtd) || 0, x = soma(v), p = q ? Math.min(100, x / q * 100) : 0;
      decl += q; desc += x; viagens += v.length;
      var pode = M.podeEditar && d.sit === "Liberada" && q - x > 0;
      return '<div class="ds-lote' + (lote === d.nome ? " on" : "") + '" data-ce="' + esc(d.nome) + '">' +
        '<div class="ds-top"><b>' + esc(d.bl ? "BL " + d.bl : "CE " + d.nome) + '</b><span>' + esc([d.cliente, d.produto].filter(Boolean).join(" · ") || "Sem cliente/mercadoria") + '</span>' +
        '<em>' + esc([d.modal, d.sit].filter(Boolean).join(" · ")) + '</em></div>' +
        '<div class="ds-bar"><i style="width:' + p.toFixed(1) + '%"></i></div>' +
        '<div class="ds-num"><span>' + t(x) + ' de ' + t(q) + ' · saldo <b>' + t(Math.round((q - x) * 1000) / 1000) + '</b> · ' + v.length + ' viagens</span>' +
        (pode ? '<button type="button" class="btn pri" data-ent="' + esc(d.nome) + '">Registrar entrada</button>' : "") + '</div></div>';
    }).join("");
    var movs = M.itens.filter(function(m){ return ls.some(function(d){ return (!lote || lote === d.nome) && doNavio(m, d.nome); }); }).reverse();
    function kpi(r, v){ return '<div><small>' + r + '</small><b>' + v + '</b></div>'; }
    root.innerHTML = '<div class="ds"><label class="ds-sel">Embarcação e viagem <select id="ds-v">' +
      (sel === "-" ? '<option value="-">' + esc(pre ? pre + " (sem lotes)" : "Nenhum lote") + '</option>' : "") +
      grupos.map(function(g){ return '<option' + (g === sel ? " selected" : "") + '>' + esc(g) + '</option>'; }).join("") + '</select></label>' +
      (!ls.length ? '<div class="cd-vazio"><b>Sem lotes</b>Cadastre ou importe os lotes em Acostagem › Cargas dos navios.</div>' :
      '<div class="ds-kpi">' + kpi("Declarado", t(decl)) + kpi("Descarregado", t(desc) + (decl ? " (" + (desc / decl * 100).toFixed(1).replace(".", ",") + "%)" : "")) +
        kpi("Saldo", t(Math.round((decl - desc) * 1000) / 1000)) + kpi("Viagens", viagens) + '</div>' + cards +
      '<h3>Movimentações' + (lote ? " do lote " + esc(lote) : "") + '</h3><div class="mv-scroll"><table class="cd-tbl"><thead><tr><th>Entrada nº</th><th>Placa</th><th>Lote</th><th>Peso líquido</th><th>Pesado em</th></tr></thead><tbody>' +
        (movs.map(function(m){ return '<tr><td>' + esc(m.nome) + '</td><td>' + esc(m.placa) + '</td><td>' + esc(m.ce) + '</td><td>' + (Number(m.liquido) > 0 ? Number(m.liquido).toLocaleString("pt-BR") + " kg" : "Aguardando pesagem") + '</td><td>' + esc(m.pes2_em || "—") + '</td></tr>'; }).join("") ||
          '<tr><td colspan="5">Nenhuma movimentação.</td></tr>') + '</tbody></table></div>') + '</div>';
    pre = "";
    root.querySelector("#ds-v").onchange = function(){ sel = this.value; lote = ""; desenha(); };
    Array.prototype.forEach.call(root.querySelectorAll(".ds-lote"), function(c){
      c.onclick = function(e){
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
    if(!l || o.destino !== "Embarcação") return "";
    var x = soma(feito(j.itens, o.ce));
    return '<p class="bl-dica ds-mini">Lote <b>' + esc(l.bl || l.v) + '</b> · declarado ' + t(l.q) + ' · descarregado ' + t(x) + ' · saldo <b>' + t(Math.round((l.q - x) * 1000) / 1000) + '</b></p>';
  }

  return {tela:tela, resumo:resumo, abrir:function(navio){ pre = navio; }};
})();
