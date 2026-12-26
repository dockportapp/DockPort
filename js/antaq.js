/* Conferência ANTAQ (SDP): mostra, por atracação desatracada no mês, o que falta para o XML SDPv2. Só leitura. */
var ANTAQ = (function(){
  "use strict";
  function e(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function k(s){ return normH(String(s || "").trim()); }
  function dig(s){ return String(s || "").replace(/\D/g, ""); }
  function mes(s){ var m = /^(\d{4})-(\d{2})/.exec(s || "") || /^\d{2}\/(\d{2})\/(\d{4})/.exec(s || ""); return !m ? "" : String(s).indexOf("/") === 2 ? m[2] + "-" + m[1] : m[1] + "-" + m[2]; }
  /* não há campo para estes dados no DockPort (ou a tela não os recebe) */
  var SEM_CAMPO = ["Data e hora da chegada (depois de atracado, a tela só recebe a da atracação)", "Código e nacionalidade do armador", "Códigos ANTAQ de navegação, tipo de operação e natureza da carga", "Tipo de operação da carga, código IMDG e área de destino", "Tarifas"];

  function tela(el){
    var h = new Date(), ant = new Date(h.getFullYear(), h.getMonth() - 1, 1), D = null;
    el.innerHTML = '<div class="pg"><p class="nota">Escolha o mês da desatracação. Esta tela só confere: não altera dados e ainda não gera o XML.</p>' +
      '<div class="fg"><label><span>Mês</span><input type="month" data-mes value="' + ant.getFullYear() + "-" + ("0" + (ant.getMonth() + 1)).slice(-2) + '"></label></div><div data-r><p class="nota">Carregando…</p></div></div>';
    var mm = el.querySelector("[data-mes]"), r = el.querySelector("[data-r]");
    mm.onchange = function(){ if(D) pinta(); };
    Promise.all([post({acao: "lista", dias: 3650}), post({acao: "cad_lista", ent: "duimps"}), post({acao: "cad_lista", ent: "empresas"})]).then(function(x){
      D = {navios: x[0].navios || [], lotes: x[1].itens || [], emps: x[2].itens || []}; if(r.isConnected) pinta();
    }, function(err){ r.innerHTML = '<p class="msg bad">' + e(err.message) + '</p>'; });

    function cnpj(nome){
      var x = D.emps.filter(function(p){ return nome && (k(p.nome) === k(nome) || k(p.curto) === k(nome)); })[0];
      return x && dig(x.doc).length === 14;
    }
    function confere(n){
      var f = [];
      if(!/^\d{7}$/.test(dig(n.imo))) f.push("IMO");
      if(!n.cais) f.push("Berço");
      if(!n.nr_atrac) f.push("Número da atracação");
      if(!n.chegada) f.push("Data e hora da atracação");
      if(!n.saida) f.push("Data e hora da desatracação");
      if(!n.inicio_operacao) f.push("Início da operação");
      if(!n.fim_operacao) f.push("Término da operação");
      if(!cnpj(n.agencia)) f.push("CNPJ da agência (" + (n.agencia || "sem agência") + ")");
      var ls = D.lotes.filter(function(d){ return d.ativo !== "nao" && k(d.embarcacao) === k(n.navio); });
      var cargas = ls.map(function(d){
        var c = [];
        if(!dig(d.nome)) c.push("CE Mercante");
        if(dig(d.ncm || d.cod).length < 4) c.push("NCM");
        if(!(Number(String(d.qtd).replace(",", ".")) > 0)) c.push("peso");
        if(!cnpj(d.operador || n.operador)) c.push("CNPJ do operador");
        if(!d.porto_orig) c.push("porto de origem");
        if(!d.porto_dest) c.push("porto de destino");
        return c.length ? "CE " + d.nome + ": " + c.join(", ") : "";
      }).filter(Boolean);
      return {f: f, cargas: cargas, total: ls.length};
    }
    function pinta(){
      var l = D.navios.filter(function(n){ return /desatracad/i.test(n.situacao) && mes(n.saida) === mm.value; });
      var geral = '<section class="doc-g"><header><b>Falta em todas as atracações</b></header><p class="nota">Ainda não dá para preencher com o que o DockPort tem:</p><ul>' + SEM_CAMPO.map(function(t){ return "<li>" + e(t) + "</li>"; }).join("") + '</ul></section>';
      r.innerHTML = !l.length ? '<p class="nota">Nenhuma desatracação nesse mês.</p>' : geral + l.map(function(n){
        var c = confere(n), outras = D.navios.filter(function(o){ return k(o.navio) === k(n.navio); }).length > 1, tudo = c.f.concat(c.cargas);
        if(!c.total) tudo.push("Nenhuma carga (CE) ligada a esta embarcação");
        return '<section class="doc-g"><header><b>' + e(n.navio) + '</b><span>' + c.total + " CE · " + (tudo.length ? tudo.length + " pendência(s)" : "dados básicos completos") + '</span></header>' +
          (outras && c.total ? '<p class="msg bad">Este navio tem mais de uma escala: confira se os CEs são desta.</p>' : "") +
          (tudo.length ? "<ul>" + tudo.map(function(t){ return "<li>" + e(t) + "</li>"; }).join("") + "</ul>" : "") + "</section>";
      }).join("");
    }
  }
  return {tela: tela};
})();
