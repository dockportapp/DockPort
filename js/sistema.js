/* DockPort · js/sistema.js: menu do sistema, operação de descarga e importação.
   Reúne, NA MESMA ORDEM de antes: descarga.js, sistema.js, importador-docs.js. */

/* ################################ descarga.js ################################ */
/* Operação de descarga (Line-up): lotes da embarcação/viagem x pesagens da Balança.
   Abre sempre para UMA embarcação: pelo botão "Descarga" do cartão do Line-up ou pela janela de edição (aba Operação). Não é mais uma aba do Line-up.
   A importação do arquivo ANTAQ (XML) fica só no menu EDI.
   Descarga = pesagem do lote com destino "Embarcação". A retirada posterior do armazém não conta de novo.
   REGRA DA ABA: só entram embarcações PROGRAMADAS PARA DESCARGA, isto é, previstas, fundeadas ou atracadas que tenham
   produto de descarga (aba Operação da embarcação) ou lotes cadastrados/importados. Embarque puro, serviço e passageiros ficam de fora.
   A movimentação de uma embarcação tem 3 origens, sempre mostradas nesta ordem (aqui e na aba Operação da edição):
     1) lançada manualmente (toneladas por produto, no Line-up)  2) lançada automaticamente (pesagens da Balança)  3) importada (lotes ANTAQ/DUIMP). */
var DESC = (function(){
  var root, L, LJ, M, sel = "", lote = "", pre = "", foco = "", pend = null, ult = 0;
  function n(v){ return String(v || "").trim().toUpperCase(); }
  function t(v){ return Number(v || 0).toLocaleString("pt-BR", {maximumFractionDigits:3}) + " t"; }
  function doNavio(m, ce){ return m.ce === ce && (m.destino === "Embarcação" || (!m.destino && /^Embarcação →/.test(m.oper || ""))); }
  function feito(itens, ce){ return itens.filter(function(m){ return doNavio(m, ce) && Number(m.liquido) > 0; }); }
  function soma(a){ return a.reduce(function(s, m){ return s + (m.teste === "Sim" ? 0 : Number(m.liquido) || 0); }, 0) / 1000; }   /* pesagem de teste não conta */
  /* Armazém do porto: quem diz para onde a carga foi é o tipo de operação escolhido na Balança */
  function entrou(m){ return /→ Armazém do porto/.test(m.oper || "") && !/^Armazém/.test(m.oper); }
  function saiu(m){ return /^Armazém do porto → (Fora|Embarcação)/.test(m.oper || ""); }
  function direto(m){ return /^Embarcação → Fora/.test(m.oper || ""); }
  function arm(itens, ce){
    var a = itens.filter(function(m){ return m.ce === ce && Number(m.liquido) > 0; }), e = soma(a.filter(entrou)), r = soma(a.filter(saiu));
    return {ent:e, ret:r, saldo:Math.round((e - r) * 1000) / 1000, tem:!!(e || r)};
  }
  function rumo(m){ return m.teste === "Sim" ? "Pesagem de teste (não conta)" : /^Fora do porto → Embarcação/.test(m.oper || "") ? "Embarque" : direto(m) ? "Direto para fora" : saiu(m) ? "Retirada do armazém" : entrou(m) ? "Para o armazém" : "A definir na Balança"; }
  function arred(v){ return Math.round(v * 1000) / 1000; }

  /* ---------- dados (com um cache curto, para o Line-up e a edição não pedirem tudo de novo) ---------- */
  function carrega(forca){
    if(!forca && pend && Date.now() - ult < 5000) return pend;
    ult = Date.now();
    pend = Promise.all([post({acao:"cad_lista", ent:"duimps"}), post({acao:"cad_lista", ent:"movimentos"})]).then(function(r){
      LJ = r[0]; if(window.SIS && SIS.cache) SIS.cache("duimps", LJ);
      L = r[0].itens.filter(function(d){ return d.ativo !== "nao"; }); M = r[1];
      return {L:L, M:M, LJ:LJ};
    });
    pend.catch(function(){ pend = null; });
    return pend;
  }

  /* ---------- quem está programada para descarga ---------- */
  function temD(x){
    if(!x) return false;
    if(typeof linhasDe === "function" && linhasDe(x).some(function(l){ return l.s === "D"; })) return true;
    return typeof somaSent === "function" && somaSent(x, "D") > 0;
  }
  function lotesDe(navio){ return L ? L.filter(function(d){ return n(d.embarcacao) === n(navio); }) : []; }
  function programada(x){ return !!x && (temD(x) || lotesDe(x.navio).length > 0); }

  function noLineup(aba){ return typeof listOf === "function" ? listOf(aba) : []; }
  var GRUPOS = [["atracados", "Atracadas"], ["fundeados", "Fundeadas"], ["previstos", "Previstas"]];
  /* a fila traz as atracadas, fundeadas e previstas que têm descarga programada; as demais viagens que têm lotes ficam à parte */
  function opcoes(){
    var ops = [], usadas = {};
    function add(navio, s, grupo){
      var vs = lotesDe(navio).map(function(d){ return String(d.viagem); }).filter(function(v, i, a){ return a.indexOf(v) === i; });
      (vs.length ? vs : [""]).forEach(function(v){
        var k = n(navio) + "|" + v; if(usadas[k]) return; usadas[k] = 1;
        ops.push({k:k, navio:navio, viagem:v, s:s, rot:navio + (v ? " · viagem " + v : ""), grupo:grupo, atracada:grupo === "Atracadas"});
      });
    }
    GRUPOS.forEach(function(g){ noLineup(g[0]).filter(programada).forEach(function(x){ add(x.navio, x, g[1]); }); });
    if(pre && !ops.some(function(o){ return n(o.navio) === n(pre); })){   /* aberta pelo botão do cartão de uma embarcação que já saiu */
      var dx = noLineup("desatracados").filter(function(x){ return n(x.navio) === n(pre) && programada(x); })[0];
      if(dx) add(pre, dx, "Desatracadas");
    }
    L.slice().reverse().forEach(function(d){ add(d.embarcacao, null, "Outras com lotes"); });
    return foco ? ops.filter(function(o){ return n(o.navio) === n(foco); }) : ops;   /* a tela mostra só a embarcação aberta (e as suas viagens) */
  }
  function kpi(r, v){ return '<div><small>' + r + '</small><b>' + v + '</b></div>'; }
  /* pesagens da embarcação sem lote: valem a partir da chegada desta escala */
  function semLote(o){
    var ini = o.s && typeof parseDate === "function" ? parseDate(o.s.chegada || o.s.atracacao) : null;
    if(ini) ini.setHours(0, 0, 0, 0);
    return M.itens.filter(function(m){ return !m.ce && n(m.embarcacao) === n(o.navio) && (!ini || !parseDate(m.ent_em) || parseDate(m.ent_em) >= ini); });
  }
  function emb(m){ return /→ Embarcação/.test(m.oper || "") || m.finalidade === "Embarque de Produtos"; }

  /* ---------- 1) lançado manualmente (toneladas por produto, no Line-up) ---------- */
  function htmlManual(o, comBotao){
    var x = o.s; if(!x) return "";
    var h = "", sent = typeof somaSent === "function";
    [["D", "Descarga"], ["E", "Embarque"]].forEach(function(p){
      var pv = sent ? somaSent(x, p[0]) : 0, mv = sent ? somaSent(x, p[0], "m") : 0;
      if(pv || mv) h += kpi(p[1] + " prevista/o", t(pv)) + kpi(p[1] + " lançada/o", t(mv));
    });
    if(!h) h = kpi("Previsto", t(x.prev)) + kpi("Lançado", t(x.mov));
    var pode = comBotao && typeof window.pode === "function" && window.pode("atracados", "atracados", "ton_movimentada") && noLineup("atracados").indexOf(x) >= 0;
    return '<div class="ds-kpi">' + h + '</div>' + (pode ? '<div><button type="button" class="btn pri" id="ds-man">Lançar manualmente</button></div>' : "");
  }

  /* ---------- 2) lançado automaticamente (pesagens da Balança) ---------- */
  function resumoBalanca(o){
    var soltas = semLote(o), pes = soltas.filter(function(m){ return Number(m.liquido) > 0; }), ls = lotesDe(o.navio), nLot = 0, kgLot = 0, todas = pes.slice();
    ls.forEach(function(d){ var v = feito(M.itens, d.nome); nLot += v.length; kgLot += soma(v); todas = todas.concat(v); });
    var ultima = todas.map(function(m){ return m.pes2_em || ""; }).filter(Boolean).sort(function(a, b){ var da = parseDate(a), db = parseDate(b); return (db ? +db : 0) - (da ? +da : 0); })[0] || "";
    var pend = soltas.length - pes.length;
    return {descSem:soma(pes.filter(function(m){ return !emb(m); })), embSem:soma(pes.filter(emb)), nSem:pes.length, pend:pend, descLote:kgLot, nLote:nLot, ultima:ultima};
  }
  function htmlBalanca(o){
    var r = resumoBalanca(o);
    if(!r.nSem && !r.nLote && !r.pend) return '<p class="meta">Nenhuma pesagem da Balança ligada a esta embarcação até agora. Quando um caminhão for pesado com esta embarcação como origem ou destino, a pesagem aparece aqui sozinha.</p>';
    return '<div class="ds-kpi">' + kpi("Descarga pesada (sem lote)", t(r.descSem)) + kpi("Embarque pesado (sem lote)", t(r.embSem)) + kpi("Descarregado pelos lotes", t(r.descLote)) +
      kpi("Pesagens", r.nSem + r.nLote + (r.pend ? " (+" + r.pend + " aguardando)" : "")) + (r.ultima ? kpi("Última pesagem", esc(r.ultima)) : "") + '</div>';
  }

  /* ---------- 3) importado (lotes ANTAQ / DUIMP) ---------- */
  function htmlLotesResumo(o){
    var ls = lotesDe(o.navio);
    if(!ls.length) return '<p class="meta">Nenhum lote cadastrado ou importado para esta embarcação.</p>';
    var decl = 0, desc = 0;
    var linhas = ls.map(function(d){
      var q = Number(d.qtd) || 0, x = soma(feito(M.itens, d.nome)); decl += q; desc += x;
      return '<li><b>' + esc(d.bl ? "BL " + d.bl : "CE " + d.nome) + '</b>' + (d.viagem ? ' · viagem ' + esc(d.viagem) : "") + ' · ' + esc([d.cliente, d.produto].filter(Boolean).join(" · ") || "sem cliente/mercadoria") + ' · ' + t(x) + ' de ' + t(q) + '</li>';
    }).join("");
    return '<div class="ds-kpi">' + kpi("Declarado", t(decl)) + kpi("Descarregado", t(desc) + (decl ? " (" + (desc / decl * 100).toFixed(1).replace(".", ",") + "%)" : "")) + kpi("Saldo", t(arred(decl - desc))) + kpi("Lotes", ls.length) + '</div><ul class="ds-ll">' + linhas + '</ul>';
  }

  /* Painel de leitura dentro da janela de edição da embarcação (aba Operação) */
  function painel(el, tipo, s, fechar){
    var navio = s.navio || (s.rec && s.rec.navio), o = {navio:navio, s:s};
    carrega().then(function(){
      if(!el.isConnected) return;
      el.innerHTML = (tipo === "lotes" ? htmlLotesResumo(o) : htmlBalanca(o)) +
        '<div class="ds-pl-b"><button type="button" class="btn" data-ds-abrir>Abrir a operação de descarga' + (tipo === "lotes" ? " (cadastrar e editar lotes)" : "") + '</button></div>';
      el.querySelector("[data-ds-abrir]").onclick = function(){ var abrir = function(){ SIS.descarga(navio); }; if(fechar) fechar(abrir); else abrir(); };
    }, function(e){
      if(!el.isConnected) return;
      el.innerHTML = '<p class="meta">Não foi possível carregar agora' + (e && e.message ? ": " + esc(e.message) : "") + '.</p>';
    });
  }

  /* ---------- longo curso / Mercosul: cabeçalho da escala, conhecimentos e itens da descarga ---------- */
  var NAV = {LC:"LONGO CURSO", MS:"MERCOSUL"};
  function siglaNav(porto){ var v = porto && typeof navegacaoDe === "function" ? navegacaoDe(porto) || (typeof navegacaoPorRota === "function" ? navegacaoPorRota([porto]) : null) : null; return v ? v.sigla : ""; }
  /* "LC", "MS", "CAB" ou "" (não dá para saber): vale a origem do lote; sem ela, a do produto de descarga no Line-up */
  function navDoLote(d, s){
    if(d.natureza === "Cabotagem" || d.natureza === "Carga nacional") return "CAB";
    var x = siglaNav(d.porto_orig), ls = s && typeof linhasDe === "function" ? linhasDe(s).filter(function(l){ return l.s === "D"; }) : [];
    if(!x){ var l = ls.filter(function(l){ return n(l.p) === n(d.produto); })[0] || ls[0]; x = l ? siglaNav(l.od || s.origem) : siglaNav(s && s.origem); }
    if(!x && (d.natureza === "Importação" || d.navegacao === "Longo curso")) x = "LC";
    return x;
  }
  function navExterna(o, ls){
    if(ls.some(function(d){ var v = navDoLote(d, o.s); return d.fluxo !== "Embarque" && (v === "LC" || v === "MS"); })) return true;
    return !!(o.s && typeof linhasDe === "function" && linhasDe(o.s).some(function(l){ var v = l.s === "D" ? siglaNav(l.od || o.s.origem) : ""; return v === "LC" || v === "MS"; }));
  }
  function num(v, casas){ return v === "" || v == null ? "—" : Number(v).toLocaleString("pt-BR", {minimumFractionDigits:casas || 0, maximumFractionDigits:casas == null ? 3 : casas}); }
  function opEmb(){ var c = ((LJ.def && LJ.def.cols) || []).filter(function(c){ return c.k === "emb_verif"; })[0]; return (c && c.op) || []; }
  function htmlExterna(o, ls){
    var lotes = ls.filter(function(d){ var v = navDoLote(d, o.s); return d.fluxo !== "Embarque" && v !== "CAB"; });
    var os = lotes.map(function(d){ return d.os; }).filter(function(v, i, a){ return v && a.indexOf(v) === i; }).join(", ");
    var cab = [["Embarcação", o.navio], ["Viagem", o.viagem], ["OS Nº", os], ["CBO Atracação", o.s && o.s.cbo]].map(function(p){ return kpi(p[0], esc(p[1] || "—")); }).join("");
    var th = function(a){ return '<thead><tr>' + a.map(function(x){ return '<th>' + x + '</th>'; }).join("") + '</tr></thead>'; };
    var vazio = function(c){ return '<tr><td colspan="' + c + '">Nenhum lote de descarga nesta escala.</td></tr>'; };
    var rl = recorte("ds-conh", lotes, o.k, desenha), ri = recorte("ds-itens", lotes, o.k, desenha);
    var conh = rl.ver.map(function(d){
      var v = navDoLote(d, o.s);
      return '<tr data-lt="' + esc(d.nome) + '"' + (lote === d.nome ? ' class="on"' : "") + '><td class="nm">' + esc(d.lote_num || "—") + '</td><td>' + esc(d.bl || "—") + '</td><td>' + esc(d.nome) + '</td><td>' + esc(d.cliente || "—") + '</td><td>' + num(d.fob, 2) + '</td><td>' + num((Number(d.qtd) || 0) * 1000, 2) + '</td><td>' +
        (d.vol_qtd ? num(d.vol_qtd) : "—") + (d.embalagem ? " (" + esc(String(d.embalagem).toUpperCase()) + ")" : "") + '</td><td>' + esc(((NAV[v] || "") + " " + String(d.modal || "").toUpperCase()).trim() || "—") + '</td></tr>';
    }).join("") || vazio(8);
    var itens = ri.ver.map(function(d){
      var mov = soma(feito(M.itens, d.nome)) * 1000, atual = d.emb_verif || "", ops = opEmb();
      if(atual && ops.indexOf(atual) < 0) ops = [atual].concat(ops);
      var sel = LJ.podeEditar ? '<select data-ev="' + esc(d.id) + '" aria-label="Embalagem verificada do lote ' + esc(d.lote_num || d.nome) + '"><option value="">—</option>' + ops.map(function(e){ return '<option value="' + esc(e) + '"' + (e === atual ? " selected" : "") + '>' + esc(e) + '</option>'; }).join("") + '</select>' : esc(atual || "—");
      return '<tr><td class="nm">' + esc(d.os || "—") + '</td><td>' + esc(d.lote_num || "—") + '</td><td>' + esc(d.bl || "—") + '</td><td>1</td><td>' + esc(d.produto || "—") + '</td><td>' + num(mov) + '</td><td>' + sel + '</td><td>' + esc(d.di || "—") + '</td></tr>';
    }).join("") || vazio(8);
    return '<div class="ds-kpi ds-escala">' + cab + '</div>' +
      '<h3>Conhecimentos</h3><div class="mv-scroll ds-sc"><table class="cd-tbl ds-conh">' + th(["Lote nº / ID", "BL / CTAC", "CE", "Consignatário", "Valor FOB (US$)", "Peso Bruto (kg)", "Itens do Conhecimento", "Operação"]) + '<tbody>' + conh + '</tbody></table></div>' + rl.mais + '' +
      '<h3>Itens da descarga</h3><div class="mv-scroll ds-sc"><table class="cd-tbl ds-itens">' + th(["OS nº", "Lote nº", "Conhecimento (BL)", "Item", "Tipo de Mercadoria", "Quantidade Movimentada (kg)", "Embalagem Verificada", "Documento de Saída Antecipado"]) + '<tbody>' + itens + '</tbody></table></div>' + ri.mais + '';
  }

  /* ---------- a tela da aba ---------- */
  function tela(el){
    root = el; root.innerHTML = '<div class="cd-vazio">Carregando…</div>';
    carrega(true).then(function(){ if(root.isConnected) desenha(); }, function(e){ root.innerHTML = '<div class="cd-vazio"><b>Não foi possível abrir</b>' + esc(e.message) + '</div>'; });
  }
  function previstoD(op){   /* o que a embarcação vai descarregar: produtos do Line-up; sem eles, a soma dos lotes */
    var p = op.s && typeof somaSent === "function" ? somaSent(op.s, "D") : 0;
    return p || lotesDe(op.navio).filter(function(d){ return String(d.viagem) === op.viagem; }).reduce(function(s, d){ return s + (Number(d.qtd) || 0); }, 0);
  }
  function fila(ops, sel){   /* só aparece quando a embarcação tem mais de uma viagem com lotes */
    var vis = ops, outras = [];
    var chips = vis.map(function(o){
      var pv = previstoD(o);
      return '<button type="button" class="ds-chip' + (o.k === sel ? " on" : "") + '" data-k="' + esc(o.k) + '" aria-pressed="' + (o.k === sel) + '"><i class="ds-pt ds-' + o.grupo.charAt(0).toLowerCase() + '" aria-hidden="true"></i><b>' + esc(o.rot) + '</b><small>' + (o.grupo === "Outras com lotes" ? "Fora das Operações de Cais" : o.grupo.slice(0, -1)) + (pv ? " · ↓ " + t(pv) : "") + '</small></button>';
    }).join("");
    var mais = outras.length ? '<label class="ds-mais">Outras com lotes <select id="ds-outras"><option value="">Escolher…</option>' + outras.map(function(x){ return '<option value="' + esc(x.k) + '"' + (x.k === sel ? " selected" : "") + '>' + esc(x.rot) + '</option>'; }).join("") + '</select></label>' : "";
    return '<div class="ds-fila" role="group" aria-label="Viagens da embarcação">' + chips + mais + '</div>';
  }

  function desenha(){
    var ops = opcoes();
    if(pre){ var p = ops.filter(function(o){ return n(o.navio) === n(pre); })[0]; if(p){ sel = p.k; lote = ""; } }
    var o = ops.filter(function(x){ return x.k === sel; })[0] || ops[0];
    sel = o ? o.k : "";
    var ls = o ? L.filter(function(d){ return n(d.embarcacao) === n(o.navio) && String(d.viagem) === o.viagem; }) : [];
    var soltas = o ? semLote(o) : [], pesadas = soltas.filter(function(m){ return Number(m.liquido) > 0; });
    var decl = 0, desc = 0, viagens = 0, fora = 0, noArm = 0, retir = 0;
    var pEd = !!LJ.podeEditar;
    var cards = ls.map(function(d){
      var v = feito(M.itens, d.nome), q = Number(d.qtd) || 0, x = soma(v), p = q ? Math.min(100, x / q * 100) : 0;
      var a = arm(M.itens, d.nome), f = soma(v.filter(direto));
      decl += q; desc += x; viagens += v.length; fora += f; noArm += a.saldo; retir += a.ret;
      var pode = o.atracada && M.podeEditar && d.sit === "Liberada" && (q - x > 0 || d.modal === "Descarga direta");
      var linha = [f ? "Direto para fora: " + t(f) : "", a.tem ? "Para o armazém: " + t(a.ent) : "", a.ret ? "Retirado: " + t(a.ret) : "", a.tem ? "Em armazém: <b>" + t(a.saldo) + "</b>" : ""].filter(Boolean).join(" · ");
      return '<div class="ds-lote' + (lote === d.nome ? " on" : "") + '" data-ce="' + esc(d.nome) + '">' +
        '<div class="ds-top"><b>' + esc(d.bl ? "BL " + d.bl : "CE " + d.nome) + '</b>' + (d.di ? '<span>DI/DUIMP ' + esc(d.di) + '</span>' : "") + '<span>' + esc([d.cliente, d.produto].filter(Boolean).join(" · ") || "Sem cliente/mercadoria") + '</span>' +
        '<em>' + esc([d.modal, d.sit].filter(Boolean).join(" · ")) + '</em></div>' +
        '<div class="ds-bar"><i style="width:' + p.toFixed(1) + '%"></i></div>' +
        '<div class="ds-num"><span>' + t(x) + ' de ' + t(q) + ' · saldo <b>' + t(arred(q - x)) + '</b> · ' + v.length + ' viagens</span>' +
        (pEd ? '<button type="button" class="btn" data-ed="' + esc(d.id) + '">Editar</button>' : "") + (pode ? '<button type="button" class="btn pri" data-ent="' + esc(d.nome) + '">Registrar entrada</button>' : "") + '</div>' +
        (linha ? '<div class="ds-arm">' + linha + (a.saldo < 0 ? ' · <strong>retirada maior que a entrada, confira</strong>' : "") + '</div>' : "") +
        (d.alertas || []).map(function(al){ return '<p role="alert" style="margin:6px 0 0;padding:6px 8px;border-left:4px solid ' + (al.nivel === "amarelo" ? "#C99400" : "#B3261E") + '"><strong>' + esc(al.txt) + '</strong></p>'; }).join("") + '</div>';
    });
    var rc = recorte("ds-lotes", cards, o ? o.k : "", desenha);
    var movs = M.itens.filter(function(m){ return ls.some(function(d){ return (!lote || lote === d.nome) && (doNavio(m, d.nome) || (m.ce === d.nome && (entrou(m) || saiu(m)))); }) || (!lote && soltas.indexOf(m) >= 0); }).reverse();
    var rv = recorte("ds-movs", movs, (o ? o.k : "") + "|" + lote, desenha);
    var prevD = o && o.s && typeof somaSent === "function" ? somaSent(o.s, "D") : 0, somaL = ls.reduce(function(s, d){ return s + (Number(d.qtd) || 0); }, 0);
    var avisoL = prevD > 0 && Math.abs(prevD - somaL) > 0.5 ? '<p class="cd-note">Os lotes somam <b>' + t(somaL) + '</b>, e a descarga prevista nas Operações de Cais é de <b>' + t(prevD) + '</b>. Confira se faltam lotes ou se a previsão precisa de ajuste.</p>' : "";

    var corpo;
    if(!o){
      corpo = '<div class="cd-vazio"><b>' + (foco ? "Esta embarcação não tem descarga programada" : "Nenhuma embarcação escolhida") + '</b>' + (foco ? "Cadastre um lote aqui ou informe um produto de <b>descarga</b> na aba Operação da embarcação." : "Abra a operação de descarga pelo botão <b>Descarga</b> do cartão da embarcação, em Operações de Cais.") + (pEd && foco ? '<div class="ds-acoes"><button type="button" class="btn pri" id="ds-novo">+ Novo lote</button></div>' : "") + '</div>';
    } else {
      var quem = '<div class="ds-quem"><b>' + esc(o.navio) + '</b><span>' + esc(o.grupo.toLowerCase().replace(/s$/, "")) + (o.s && o.s.cais ? " · berço " + esc(o.s.cais) : "") + (o.s && o.s.cbo ? " · CBO " + esc(o.s.cbo) : "") + (o.viagem ? " · viagem " + esc(o.viagem) : "") + '</span></div>';
      corpo = quem + (navExterna(o, ls) ? htmlExterna(o, ls) : "") + (o.atracada ? "" : '<p class="cd-note">Esta embarcação ainda não está atracada (' + esc(o.grupo.toLowerCase()) + '). Dá para cadastrar e importar os lotes agora; a descarga só começa quando ela atracar.</p>') +
        /* 1) manual */
        (o.s ? '<h3><span class="ds-n">1</span>Lançado manualmente <small>toneladas por produto, em Operações de Cais</small></h3>' + htmlManual(o, o.atracada) : "") +
        /* 2) automático */
        '<h3><span class="ds-n">2</span>Lançado automaticamente <small>pesagens da Balança</small></h3>' +
        (soltas.length ? '<div class="ds-kpi">' + kpi("Descarga pesada (sem lote)", t(soma(pesadas.filter(function(m){ return !emb(m); })))) + kpi("Embarque pesado (sem lote)", t(soma(pesadas.filter(emb)))) + kpi("Viagens sem lote", pesadas.length) + '</div>' : '<p class="meta">Nenhuma pesagem sem lote. As pesagens de cada lote aparecem em <b>Importado</b>, logo abaixo.</p>') +
        /* 3) importado */
        '<h3><span class="ds-n">3</span>Importado <small>lotes ANTAQ / DUIMP</small></h3>' +
        (pEd ? '<div class="ds-acoes"><button type="button" class="btn pri" id="ds-novo">+ Novo lote</button></div><p class="meta">Para importar os lotes do arquivo da ANTAQ, use o menu <b>EDI › Importar Escala/Cargas</b>.</p>' : "") +
        (ls.length ? avisoL + '<div class="ds-kpi">' + kpi("Declarado", t(decl)) + kpi("Descarregado", t(desc) + (decl ? " (" + (desc / decl * 100).toFixed(1).replace(".", ",") + "%)" : "")) +
          kpi("Saldo", t(arred(decl - desc))) + kpi("Viagens", viagens) + kpi("Direto para fora", t(fora)) + kpi("Em armazém", t(arred(noArm))) + (retir ? kpi("Retirado do armazém", t(retir)) : "") + '</div>' + rc.ver.join("") + rc.mais
          : '<p class="cd-note">Esta embarcação não tem lotes' + (pEd ? ': use “+ Novo lote” ou importe o arquivo da ANTAQ pelo menu EDI.' : ".") + '</p>') +
        '<h3>Movimentações da Balança' + (lote ? " do lote " + esc(lote) : "") + '</h3><div class="mv-scroll"><table class="cd-tbl"><thead><tr><th>Entrada nº</th><th>Placa</th><th>Lote</th><th>Rumo</th><th>Peso líquido</th><th>Pesado em</th></tr></thead><tbody>' +
        (rv.ver.map(function(m){ return '<tr><td>' + esc(m.nome) + '</td><td>' + esc(m.placa) + '</td><td>' + esc(m.ce || "—") + '</td><td>' + rumo(m) + '</td><td>' + (Number(m.liquido) > 0 ? Number(m.liquido).toLocaleString("pt-BR") + " kg" : "Aguardando pesagem") + '</td><td>' + esc(m.pes2_em || "—") + '</td></tr>'; }).join("") ||
          '<tr><td colspan="6">Nenhuma movimentação.</td></tr>') + '</tbody></table></div>' + rv.mais;
    }
    root.innerHTML = '<div class="ds">' + (ops.length > 1 ? fila(ops, sel) : "") + corpo + '</div>';
    pre = "";

    Array.prototype.forEach.call(root.querySelectorAll(".ds-chip"), function(c){ c.onclick = function(){ sel = c.getAttribute("data-k"); lote = ""; desenha(); }; });
    var so = root.querySelector("#ds-outras"); if(so) so.onchange = function(){ if(this.value){ sel = this.value; lote = ""; desenha(); } };
    Array.prototype.forEach.call(root.querySelectorAll("[data-lt]"), function(r){ r.onclick = function(){ var c = r.getAttribute("data-lt"); lote = lote === c ? "" : c; desenha(); }; });
    Array.prototype.forEach.call(root.querySelectorAll("[data-ev]"), function(s){
      s.onchange = function(){
        var d = L.filter(function(x){ return x.id === s.getAttribute("data-ev"); })[0], reg = {}, k; if(!d) return;
        for(k in d) reg[k] = d[k]; reg.emb_verif = s.value; s.disabled = true;
        post({acao:"cad_salvar", ent:"duimps", registro:reg}).then(function(r){
          LJ = r; L = r.itens.filter(function(d){ return d.ativo !== "nao"; }); pend = null; if(window.SIS && SIS.cache) SIS.cache("duimps", r); toast("Salvo."); if(root.isConnected) desenha();
        }, function(e){ s.disabled = false; s.value = d.emb_verif || ""; toast(e.message); });
      };
    });
    var bn = root.querySelector("#ds-novo");
    if(bn) bn.onclick = function(){ SIS.lote(""); };
    var bm = root.querySelector("#ds-man");
    if(bm) bm.onclick = function(){
      avancar(o.s, "operacao");
      var dg = document.querySelector("dialog[open]"); if(dg) dg.addEventListener("close", function(){ setTimeout(function(){ if(root.isConnected) tela(root); }, 600); });
    };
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
    return '<p class="bl-dica ds-mini">Lote <b>' + esc(l.bl || l.v) + '</b> · declarado ' + t(l.q) + ' · descarregado ' + t(x) + ' · saldo a descarregar <b>' + t(arred(l.q - x)) + '</b>' + (a.tem ? ' · em armazém <b>' + t(a.saldo) + '</b>' : "") + '</p>';
  }

  return {tela:tela, resumo:resumo, painel:painel, programada:programada, abrir:function(navio){ pre = navio; foco = navio || ""; sel = ""; lote = ""; }};
})();
;

/* ################################ sistema.js ################################ */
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
  /* ícones do painel de Cadastros (um por item) */
  var IC_CAD = {
    empresas:'<path d="M4 21V5l9-2v18M13 9h7v12M2.5 21h19M7.5 8h2M7.5 12h2M7.5 16h2M16.5 13h.01M16.5 17h.01"/>',
    embalagens:'<path d="M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10"/>',
    produtos:'<path d="M3 12V4h8l10 10-7 7z"/><path d="M7.5 8h.01"/>',
    tiposcontainer:'<rect x="2.5" y="6" width="19" height="12" rx="1.5"/><path d="M6.5 9v6M10 9v6M14 9v6M17.5 9v6"/>',
    paises:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/>',
    portos:'<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 11h8M4 13c0 5 3.5 8 8 8s8-3 8-8"/>',
    cais:'<path d="M3 9h18M6 9v7M12 9v7M18 9v7M3 19c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/>',
    berco:'<path d="M3 4v16M7 13h14l-3 5H9zM10 13V8h6l2 5"/>',
    areas:'<path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
    equipamentos:'<path d="M5 21V4h15M5 9l5-5M17 4v7M14.5 11h5v4h-5zM2.5 21h9"/>',
    embarcacoes:'<path d="M3 15h18l-2 4H5z"/><path d="M6 15V9h8l3 6M12 9V5"/>',
    motoristas:'<circle cx="12" cy="8" r="4"/><path d="M4.5 21c0-4.5 3.5-7 7.5-7s7.5 2.5 7.5 7"/>',
    veiculos:'<path d="M2.5 6h11v10h-11zM13.5 9h4l4 4v3h-8"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    tiposdocumento:'<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7"/>',
    tiposocorrencia:'<path d="M12 4 2.5 20h19zM12 10v4.5M12 17.5h.01"/>'
  };
  /* telas ainda não construídas: [id, nome, descrição, regra de visibilidade, 1 = em construção] */
  function ec(nomes){ return nomes.map(function(n){ return ["ec-" + n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-"), n, "Em construção", null, 1]; }); }
  var ABAS = ["todas","rascunhos","previstos","fundeados","atracados","desatracados"];   /* as etapas do Line-up (mesmos ids de TABS em app.js) */
  /* Armazenagem: uma única janela (js/armazem.js); estas são as abas dela */
  var ARM_ = [["arm-armazens","Armazenagem"],["arm-estoque","Armazenagem"],["arm-enderecos","Armazenagem"],["arm-etiquetas","Armazenagem"],["arm-aduaneiro","Armazenagem"],["arm-historico","Armazenagem"]];
  var SECOES = [
    {id:"cadastros", ver:function(){ return !!EDIT.admin; }, nome:"Cadastros", ic:ic('<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v14.5H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/><path d="M9 8.5h6"/>'), itens:[
      ["empresas","Empresas"],["embarcacoes","Embarcações"],
      ["embalagens","Embalagens"],["produtos","Produtos"],["tiposcontainer","Tipos de contêiner"],
      ["paises","Países"],["portos","Portos"],
      ["cais","Cais"],["berco","Berços"],["areas","Áreas"],["equipamentos","Equipamentos"],
      ["motoristas","Motoristas"],["veiculos","Veículos"],
      ["tiposdocumento","Tipos de documento"],["tiposocorrencia","Tipos de ocorrência"]],
      grp:{empresas:"Empresas",embarcacoes:"Navegação",embalagens:"Cargas",produtos:"Cargas",tiposcontainer:"Cargas",paises:"Localidades",portos:"Localidades",cais:"Infraestrutura",berco:"Infraestrutura",areas:"Infraestrutura",equipamentos:"Infraestrutura",motoristas:"Logística",veiculos:"Logística",tiposdocumento:"Documentos e ocorrências",tiposocorrencia:"Documentos e ocorrências"},
      icones:IC_CAD, colunas:["empresas","paises","motoristas"]},   /* colunas: o item que abre cada coluna do painel (computador) */
    {id:"mapa", oculta:true, direto:"editor", nome:"Mapa do porto", desc:"Monta o mapa a partir dos cadastros de infraestrutura já feitos (administrador).", ver:function(){ return !!EDIT.admin; }, ic:ic('<path d="M9 4 3.5 6.5v13L9 17l6 2.5 5.5-2.5v-13L15 6.5z"/><path d="M9 4v13M15 6.5v13"/>'), itens:[
      ["editor","Editor do mapa","Organiza os dados cadastrados: cais, berços, cabeços, defensas, áreas, armazéns e pátios", function(){ return !!EDIT.admin; }]]},
    {id:"pregate", direto:"mv-entrada", nome:"Pré-Gate", desc:"Triagem e fila de veículos antes da entrada no terminal.", ic:ic('<path d="M2.5 8.5h6.6"/><path d="M3.8 8.5V20M7.8 8.5V20"/><path d="M5.8 11.6v2.4"/><rect x="11.5" y="3.5" width="10.5" height="13.5" rx="2"/><rect x="13.9" y="6.3" width="5.7" height="3.4" rx=".6"/><path d="M14.3 13.4h.01M19.2 13.4h.01"/><path d="M14 17v3M19.5 17v3"/><path d="M2.5 20h19"/>'), itens:[["mv-entrada","Autorização de Entrada","Autorização de entrada de veículo no terminal (Portão Principal)"]]},
    {id:"portao", direto:"mv-portao", nome:"Portão Principal", desc:"Controle de entrada e saída de veículos no portão do terminal.", ic:ic('<rect x="3.5" y="4" width="17" height="3.2"/><path d="M5.2 7.2V20M18.8 7.2V20"/><path d="M2.5 20h19"/><rect x="10.2" y="13.6" width="3.6" height="6.4"/><path d="M10.2 15 7.8 12.6M13.8 15l2.4-2.4"/>'), itens:[["mv-portao","Portão Principal","Registrar a entrada e a saída dos veículos"]]},
    {id:"balanca", direto:"mv-balanca", nome:"Balança", desc:"Pesagem de veículos.", ic:ic('<rect x="3" y="3.8" width="10.5" height="10.2"/><path d="M13.5 7.2h3.6l3.4 3.8V14h-7"/><circle cx="7.4" cy="15.7" r="1.6"/><circle cx="17" cy="15.7" r="1.6"/><path d="M2.5 21.2 4.6 19.2h14.8l2.1 2z"/>'), itens:[["mv-balanca","Operação de pesagem","Escolha a autorização de entrada e registre a 1ª e a 2ª pesagem"]] },
    {id:"acostagem", direto:"atracados", nome:"Operações de Cais", desc:"Gestão das embarcações: previsão, fundeio, atracação, operação de descarga e desatracação.", ic:ic('<path d="M3 15h18l-2 4H5z"/><path d="M6 15V9h8l3 6"/><path d="M12 9V5"/>'), grp:{atracados:"Operações de Cais", comunicado:"Operações de Cais", editor:"Operações de Cais"}, itens:[
      ["atracados","Operações de Cais","Previstas, fundeadas e atracadas, cada uma na sua aba"],
      ["comunicado","Comunicado geral","Aviso em destaque para quem abre o Line-up", function(){ return typeof podeAviso === "function" && podeAviso(); }],
      ["editor","Mapa do porto","Desenhar e editar o mapa", function(){ return !!EDIT.admin; }]]},
    {id:"armazens", direto:"arm-armazens", nome:"Armazenagem", desc:"Estoque, planta, etiquetas, rotinas aduaneiras e histórico dos armazéns.", ic:ic('<path d="M2.5 11 5.6 7.4 12 5.2l6.4 2.2 3.1 3.6"/><path d="M4.8 10.2V20M19.2 10.2V20"/><path d="M2.5 20h19"/><rect x="8" y="12.8" width="8" height="7.2"/><path d="M8 16.4h8"/><path d="M9.4 9.7h.01M12 9.7h.01M14.6 9.7h.01"/>'), itens:ARM_},
    {id:"relatorios", nome:"Relatórios", desc:"Consultas e impressões.", ic:ic('<path d="M5 20V10M12 20V4M19 20v-7"/><path d="M3 20h18"/>'), itens:[
      ["desatracados","Histórico de Embarcações","Embarcações desatracadas, que já deixaram o cais (consulta, filtro e impressão)"],
      ["mv-terminal","Trânsito de Veículos no Porto","Quais caminhões estão dentro do porto agora (consulta)"],
      ["mv-relent","Entradas Autorizadas","Imprimir as entradas do período"],
      ["mv-reldest","Entradas por Destino e Finalidade","Quantas entradas por destino e finalidade, no período (gerencial)"],
      ["filtros","Filtrar / Imprimir o Histórico","Abre as desatracadas já com o painel de filtros"]].concat(ec(["Comercial","Entradas e Saídas","Histórico de Lote","Consulta de Container","Importações por Continente","Média de Permanência / Movimentação",
      "Posição de Estoque","Processo de Descarga Marítima","Processo de Carregamento","Relatório Geral"]))},
    {id:"edi", nome:"EDI", desc:"Troca eletrônica de dados e importação de documentos.", ver:function(){ return window.IMPDOC && IMPDOC.pode(); }, ic:ic('<path d="M4 8h14l-3-3M20 16H6l3 3"/>'), itens:[
      ["imp-sdp","Importar Escala/Cargas (XML SDPv2 ANTAQ)","Lotes e cargas do arquivo da ANTAQ", function(){ return IMPDOC.pode(); }],
      ["imp-cct","Atualizar Liberações (CSV/XLSX CCT Siscomex)","Documento de saída e situação aduaneira por CE", function(){ return IMPDOC.pode(); }],
      ["imp-nfe","Importar NF-e / CT-e (XML Fiscal)","Nota fiscal, placa e vínculo com o lote", function(){ return IMPDOC.pode(); }]].concat([["antaq-conf","Conferência ANTAQ (SDP)","O que falta em cada atracação para enviar os dados", function(){ return IMPDOC.pode(); }]])},
    {id:"sistema", oculta:true, ver:function(){ return !!EDIT.admin; }, nome:"Sistema", desc:"Configurações do sistema e dos equipamentos (administrador).", ic:ic('<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>'), itens:[
      ["cfg-aparencia","Aparência","Cores do porto e fundo animado da tela"],
      ["cfg-acesso","Acesso","Consulta pública do Line-up"],
      ["cfg-balanca","Balança","Faixa de peso e leitura automática do indicador"],
      ["cfg-permissoes","Permissões","Perfis e o que cada um pode fazer (em breve)"]]},
    {id:"sobre", nome:"Sobre", desc:"Versão, desenvolvedor e sua conta.", ic:ic('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.2"/><circle cx="12" cy="7.9" r=".6" fill="currentColor"/>'), itens:[]}
  ];
  var VERSAO = "1.0 · dezembro de 2026";
  var st = {sec:"", item:"", aberta:"", cache:{}, busca:"", tp:""}, montado = false, el = {};

  var FEM = {empresas:1, embarcacoes:1, areas:1, embalagens:1, gates:1, movimentos:1};   /* cadastros de nome feminino ("Nova área", "Nenhuma empresa cadastrada"); ao criar um cadastro feminino novo, acrescente aqui */
  function gn(ent){ return FEM[ent] ? ["Nova", "Nenhuma", "cadastrada"] : ["Novo", "Nenhum", "cadastrado"]; }
  function sec(id){ return SECOES.filter(function(s){ return s.id === id; })[0]; }
  function setores(){   /* quem só tem Pré-Gate, Balança e/ou Portão vê apenas o próprio setor */
    var e = (EDIT.etapas || []).filter(function(k){ return !/^x_/.test(k); });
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
        '<div class="sis-brand'+(PORTO.logos ? ' com-nome' : '')+'"><img src="'+(PORTO.logo || CFG_LOGO_PADRAO)+'" alt="">'+(PORTO.logos ? '<span class="sis-nome-img" role="img" aria-label="'+esc(PORTO.nome)+'" style="--logo-nome:url(\''+new URL(PORTO.logos.branco, document.baseURI).href+'\')"></span>' : '')+'<div><b data-pt-t="{nome}">'+esc(PORTO.nome)+'</b></div><button type="button" class="sis-x" id="sis-x" aria-label="Fechar menu">'+ic('<path d="M6 6l12 12M18 6L6 18"/>').replace('<svg','<svg width="20" height="20"')+'</button></div>'+
        '<nav class="sis-menu" id="sis-menu"></nav>'+
        '<div class="sis-user"><b id="sis-un"></b><small id="sis-uc"></small><div class="sis-bt"><button type="button" data-a="senha">Minha senha</button><button type="button" data-a="usuarios" id="sis-bu" hidden>Usuários</button><button type="button" data-a="cfg-dados" id="sis-bd" hidden>Dados e informações do porto</button><button type="button" data-a="cfg-sis" id="sis-bs" hidden>Configurações do sistema</button><button type="button" data-a="sair">Sair</button></div></div>'+
      '</aside><div class="sis-bg" id="sis-bg"></div>'+
      '<section class="sis-main"><header class="sis-bar"><button class="mn" id="sis-mn" type="button" aria-label="Abrir menu" aria-controls="sis-nav">'+ic('<path d="M4 7h16M4 12h16M4 17h16"/>').replace('<svg','<svg width="22" height="22"')+'</button><h1 id="sis-h"></h1><button class="go" id="sis-go" type="button">Abrir Operações de Cais</button></header><div class="sis-faixa" id="sis-faixa" hidden></div><div class="sis-body" id="sis-body"><div class="sis-in" id="sis-in"></div></div></section>';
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
    window.addEventListener("resize", function(){ });
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ });   /* a fonte muda a largura das abas */
    el.root.querySelector(".sis-user").tabIndex = 0;
  }
  function pintarMenu(){
    el.menu.innerHTML = secoes().map(function(s){
      var its = s.direto ? [] : visiveis(s), ult = "";   /* direto: abre a tela ao tocar, sem submenu */
      return '<button class="sis-sec" type="button" data-s="'+s.id+'" aria-expanded="false">'+s.ic+s.nome+(its.length ? CV : "")+'</button>'+
        (its.length ? '<div class="sis-sub'+(its.length > 5 ? ' duas' : '')+(s.colunas ? ' cols' : '')+'" data-sub="'+s.id+'"><div class="sis-ph"><div><b>'+esc(s.nome)+'</b>'+'</div></div>'+its.map(function(i){ var g = s.grp ? s.grp[i[0]] || "" : "", rot = g && g !== ult ? '<div class="sis-gr">'+esc(g)+'</div>' : ""; ult = g || ult;
          var col = s.colunas && s.colunas.indexOf(i[0]) >= 0 ? (i[0] === s.colunas[0] ? '' : '</div>')+'<div class="sis-col">' : "";
          return col+rot+'<button class="sis-it" type="button" data-s="'+s.id+'" data-i="'+i[0]+'">'+(s.icones && s.icones[i[0]] ? ic(s.icones[i[0]]) : "")+'<span class="sis-tx">'+esc(i[1])+'</span></button>'; }).join("")+(s.colunas ? '</div>' : "")+'</div>' : "");
    }).join("");
    /* item que sobra sozinho na última linha do grupo ocupa a largura toda */
    Array.prototype.forEach.call(el.menu.querySelectorAll(".sis-sub"), function(sub){
      var grupo = [];
      function fecha(){ if(grupo.length % 2) grupo[grupo.length - 1].classList.add("larga"); grupo = []; }
      Array.prototype.forEach.call(sub.querySelectorAll(".sis-gr,.sis-it"), function(n){ if(n.classList.contains("sis-gr")) fecha(); else grupo.push(n); });
      fecha();
    });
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
      b.classList.toggle("atual", s === (st.aberta || (st.sec === "mapa" ? "acostagem" : (st.sec || "inicio"))));   /* com um submenu aberto, o destaque é do botão dele */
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
  /* SUBMENU colado no cabeçalho: a barra de abas que a tela desenha dentro do painel (Line-up) é levada para #sis-faixa, logo abaixo do cabeçalho.
     Ao trocar de aba a barra NÃO é recriada: só muda a aba marcada, a cor de fundo */
  function assinaturaBarra(b){ return (b.getAttribute("aria-label") || "") + "|" + Array.prototype.map.call(b.querySelectorAll("button"), function(x){ return x.getAttribute("data-lab") || x.getAttribute("data-aba") || ""; }).join(","); }
  function moveInd(barra){   /* leva o bloco azul até a aba marcada, na barra que está na tela */
    var bs = Array.prototype.slice.call(barra.querySelectorAll("[data-lab]")); if(!bs.length) return;
    var novo = bs.map(function(b){ return b.getAttribute("aria-selected"); }).indexOf("true");
    var antes = +barra.style.getPropertyValue("--i");
    if(novo < 0 || novo === antes) return;
    barra.setAttribute("data-dir", novo < antes ? "e" : "d");
    barra.style.setProperty("--i", novo);
  }
  function hoist(){
    if(!el.sub) return;
    var nova = el.in.querySelector(":scope > .sis-abas");
    if(!nova){ if(!el.sub.hidden){ el.sub.hidden = true; el.sub.innerHTML = ""; el.sub.removeAttribute("data-t"); } return; }
    var ant = el.sub.firstElementChild;
    if(ant && assinaturaBarra(ant) === assinaturaBarra(nova)){
      Array.prototype.forEach.call(nova.querySelectorAll("button"), function(b, n){ if(b.hasAttribute("aria-selected")) ant.querySelectorAll("button")[n].setAttribute("aria-selected", b.getAttribute("aria-selected")); });
      ant.setAttribute("data-t", nova.getAttribute("data-t") || "");
      moveInd(ant);
      nova.parentNode.removeChild(nova);
    } else { el.sub.innerHTML = ""; el.sub.appendChild(nova); }
    el.sub.setAttribute("data-t", (el.sub.firstElementChild.getAttribute("data-t") || ""));
    el.sub.hidden = false;
    contagens();
  }
  /* etapas do Line-up (Rascunhos a Desatracadas) recolhidas num ícone à direita do título; os botões continuam os mesmos da faixa */
  function menuLU(){
    if(!el.sub) return;
    var bt = $("lu-menu");
    if(!bt){
      var P = "html body .sis .sis-faixa:not(#_):not(#__):not(#___):not(#____):not(#_____)", A = P + " .sis-abas";
      var st_ = document.createElement("style");
      st_.textContent = "#lu-menu{margin-left:auto;flex:none;width:40px;height:40px;display:flex;align-items:center;justify-content:center;background:none;border:1px solid currentColor;border-radius:10px;color:inherit;cursor:pointer}#lu-menu[hidden]{display:none}" +
        P + "{position:relative;height:0;min-height:0;margin:0;padding:0;border:0;background:none;box-shadow:none;overflow:visible;z-index:40}" +
        A + "{display:none}" +
        P + ".aberto .sis-abas{display:flex;flex-direction:column;gap:2px;position:absolute;top:4px;right:12px;width:240px;height:auto;padding:6px;margin:0;background:#0B1E33;border:1px solid #fff3;border-radius:12px;box-shadow:0 10px 30px #0006}" +
        A + " .sis-ind," + A + "::before," + A + "::after," + A + " button::before," + A + " button::after{display:none}" +
        A + " button[data-lab]{display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:10px;width:100%;min-height:44px;margin:0;padding:8px 12px;background:none;border:0;border-radius:8px;box-shadow:none;color:#fff;text-align:left}" +
        A + " button[data-lab][aria-selected=true]{background:#ffffff2e}" +
        A + " button[data-lab] svg{position:static;width:20px;height:20px;flex:none;margin:0}" +
        A + " button[data-lab] .sis-n{position:static;order:2;margin:0 0 0 auto;font-size:14px;color:#fff;background:none;border:0}";
      document.head.appendChild(st_);
      bt = document.createElement("button"); bt.type = "button"; bt.id = "lu-menu"; bt.title = "Etapas do Line-up";
      bt.setAttribute("aria-label", "Etapas do Line-up"); bt.setAttribute("aria-expanded", "false");
      bt.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
      el.h.parentNode.appendChild(bt);
      var abre = function(v){ el.sub.classList.toggle("aberto", v); bt.setAttribute("aria-expanded", String(v)); };
      bt.onclick = function(){ abre(!el.sub.classList.contains("aberto")); };
      document.addEventListener("click", function(e){ if(!bt.contains(e.target)) abre(false); });
      document.addEventListener("keydown", function(e){ if(e.key === "Escape") abre(false); });
      new MutationObserver(function(){ bt.hidden = el.sub.hidden; }).observe(el.sub, {attributes:true, attributeFilter:["hidden"]});
    }
    bt.hidden = el.sub.hidden;
  }
  function ir(s, i){ var r = irBase(s, i); hoist(); menuLU(); return r; }
  function irBase(s, i){
    if(!EDIT.on) return;
    if(i === "comunicado"){ if(typeof podeAviso === "function" && podeAviso()) pagina(openAviso); return; }
    if(i.indexOf("cfg-") === 0 && s === "sistema"){ if(EDIT.admin) pagina(function(){ openConfig("sistema", i.slice(4)); }); return; }
    if(i === "mv-config"){ if(EDIT.admin) pagina(function(){ openConfig("balanca"); }); return; }
    if(s === "acostagem" && i === "editor") s = "mapa";   /* o Mapa do porto fica no menu Acostagem, mas abre como tela própria (tela cheia) */
    if(s === "mapa" && !i && EDIT.admin) i = "editor";   /* Mapa do porto abre direto no editor */
    if(window.MPE){   /* editor do mapa aberto: clicar nele de novo não faz nada; ir para outra tela pergunta antes de descartar alterações */
      if(s === "mapa" && i === "editor"){ el.root.classList.remove("open"); return; }
      if(!window.MPE.sair(false, function(){ ir(s, i); })) return;
    }
    if(s === "operacional" && i === "lineup") return ir("acostagem", "atracados");   /* rota antiga: o Line-up agora é a Acostagem */
    if(s === "operacional" && (i === "nova" || i === "aviso")){   /* ações: mostram o Line-up por trás e abrem a janela */
      ir("acostagem", aba());
      setTimeout(function(){ if(i === "nova") abrirNovo(); else openAviso(); }, 60);
      return;
    }
    if(s === "cadastros" && i === "mapa") return ir("mapa", "editor");   /* rota antiga (memória da sessão) */
    if(s === "mapa" && i === "editor" && !EDIT.admin) return;
    if(s === "relatorios" && i === "filtros"){ ir("relatorios", "desatracados"); setTimeout(function(){ var b = $("btn-filtros"); if(b) b.click(); }, 60); return; }
    /* acostagem|desatracados = aba do Line-up (com edição); relatorios|desatracados = relatório Histórico */
    if(s === "acostagem" && (!i || i === "todas")) i = "atracados";   /* o Line-up abre na aba Atracadas (a lista única "Todas" saiu da tela) */
    if(s === "acostagem" && i === "rascunhos" && !(typeof verRascunhos === "function" && verRascunhos())) i = "atracados";   /* Rascunhos só para quem é da previsão */
    var so = setores();
    if(so && s !== "sobre" && so.indexOf(s) < 0){ s = so.length === 1 ? so[0] : ""; i = s === "balanca" ? "mv-balanca" : ""; }
    if(/^mv-(ticket|rel|relterc)$/.test(i || "")){ s = "balanca"; i = "mv-balanca"; }   /* Reimpressão de Ticket e Relatórios de Pesagem saíram da Balança (rotas antigas guardadas na sessão) */
    if(s === "balanca") i = "mv-balanca";   /* a Balança abre direto na Operação de pesagem */
    if(s === "pregate") i = "mv-entrada";   /* o Pré-Gate abre direto na Autorização de Entrada (inclui rotas antigas guardadas na sessão) */
    if(s === "portao") i = "mv-portao";   /* o Portão Principal abre numa tela só, igual à do Pré-Gate (inclui rotas antigas guardadas na sessão) */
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
    if(s === "edi" && i === "antaq-conf"){ if(!IMPDOC.pode()) return inicio(); titulo(itemNome(x, i), false); return ANTAQ.tela(el.in); }
    if(s === "edi" && /^imp-/.test(i || "")){ if(!IMPDOC.pode()) return inicio(); titulo(itemNome(x, i), false); return IMPDOC.tela(i, el.in, titulo); }   /* importação de documentos: js/importador-docs.js */
    if(/^arm-/.test(i || "")){ titulo(itemNome(x, i), false); return ARM.tela(el.in, i); }   /* js/armazem.js */
    if(s === "cadastros" && i) return cadastro(i);
    if(s === "sobre") return sobre();
    if(s === "pregate" || s === "portao") return pregateTela(i);
    if(/^mv-/.test(i || "")){
      titulo(itemNome(x, i), true);
      if(!/^mv-balanca$/.test(i)) return PORT.tela(el.in, i);
      el.in.innerHTML = '<div id="mv-form"></div>';
      return PORT.tela($("mv-form"), i);
    }   /* Portaria e balança: js/portaria.js */
    var obra = i && x.itens.filter(function(it){ return it[0] === i && it[4]; })[0];
    if(obra) return construcao(obra[1]);
    inicio();
  }
  /* Pré-Gate: uma tela só (Autorização de Entrada), sem abas */
  /* Line-up: uma aba para cada situação (Rascunhos, Previstas, Fundeadas, Atracadas). O Histórico saiu daqui: fica em Relatórios.
     A Descarga também saiu das abas: agora é aberta de dentro de cada embarcação (botão "Descarga" do cartão e janela de edição). */
  var volta = {s:"acostagem", i:"atracados"};   /* para onde o botão "Voltar" da Operação de descarga leva */
  function abasLU(atual){
    var A = [["previstos", "Previstas"], ["fundeados", "Fundeadas"], ["atracados", "Atracadas"], ["desatracados", "Desatracadas"]];
    if(typeof verRascunhos === "function" && verRascunhos()) A.unshift(["rascunhos", "Rascunhos"]);
    var k = A.some(function(a){ return a[0] === atual; }) ? atual : "atracados";
    return '<div class="sis-abas" role="tablist" aria-label="Operações de Cais" data-t="' + k + '" style="--n:' + A.length + ';--i:' + A.map(function(a){ return a[0]; }).indexOf(k) + '"><i class="sis-ind" aria-hidden="true"></i>' + A.map(function(a){ return '<button type="button" role="tab" data-lab="' + a[0] + '" aria-selected="' + (a[0] === k) + '">' + ((typeof TAB_ICO !== "undefined" && TAB_ICO[a[0]]) || "") + a[1] + '<span class="sis-n"></span></button>'; }).join("") +
      '</div>';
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
    titulo(i === "mv-portao" ? "Portão Principal" : "Autorização de Entrada", true);
    el.in.innerHTML = '<div id="mv-form"></div>';
    return PORT.tela($("mv-form"), i);
  }
  function mapaTela(){   /* o editor do mapa abre dentro do sistema, com o menu lateral */
    titulo("Mapa do porto", false);
    el.in.innerHTML = '<p class="sis-lead">Abrindo o editor do mapa…</p>';
    if(typeof openMapaEditor !== "function"){ el.in.innerHTML = '<p class="sis-lead">O editor do mapa não está disponível.</p>'; return; }
    openMapaEditor(null, function(m){ if(m === "salvo") ir("mapa", "editor"); else if(m === "cancelar") ir("", ""); }, function(){ return st.sec === "mapa" && st.item === "editor"; });
  }
  /* Comandos no topo do Line-up (só dentro do sistema; a página pública não os mostra):
     "Comunicado" (todas as etapas, para quem pode) e "Pesquisar" e "Imprimir". "Nova embarcação" fica ao lado de Imprimir. */
  function buscaLU(abre){   /* campo de busca: aparece só quando se toca em "Pesquisar" */
    el.root.classList.toggle("lu-busca", !!abre);
    var b = $("lu-busca"); if(b) b.setAttribute("aria-expanded", String(!!abre));
  }
  function cmdNova(){
    var ft = document.querySelector(".ftitle"); if(!ft) return;
    var box = $("lu-cmds");
    if(!box){
      box = document.createElement("div"); box.id = "lu-cmds"; box.className = "lu-cmds";
      var svg = function(d){ return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
      box.innerHTML = '<button type="button" class="btn lu-aco" id="lu-busca" aria-expanded="false" aria-controls="q">' + svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>') + '<span>Pesquisar</span></button>' +
        '<button type="button" class="btn lu-aco" id="lu-imp" title="Imprimir" aria-label="Imprimir">' + svg('<path d="M7 8.5V4h10v4.5"/><path d="M7 17H5.5a1.8 1.8 0 0 1-1.8-1.8v-4.9a1.8 1.8 0 0 1 1.8-1.8h13a1.8 1.8 0 0 1 1.8 1.8v4.9a1.8 1.8 0 0 1-1.8 1.8H17"/><path d="M7 13.5h10V20H7z"/>') + '<span>Imprimir</span></button>';
      box.querySelector("#lu-imp").insertAdjacentHTML("beforebegin", '<button type="button" class="btn lu-aco" id="lu-nova" title="Cadastrar nova embarcação" hidden>' + svg('<path d="M12 5v14M5 12h14"/>') + '<span>Nova embarcação</span></button>');
      ft.appendChild(box);
      $("lu-nova").onclick = function(){ if(typeof abrirNovo === "function") abrirNovo(); };
      
      $("lu-imp").onclick = function(){ if(typeof imprimirRelacao === "function") imprimirRelacao(); };
      $("lu-busca").onclick = function(){ if(el.root.classList.contains("lu-busca")) $("q-x").click(); else { buscaLU(true); $("q").focus(); } };
      $("q-x").addEventListener("click", function(){ buscaLU(false); });
      $("q").addEventListener("keydown", function(e){ if(e.key === "Escape"){ e.preventDefault(); $("q-x").click(); } });
    }
    
    var hist = window.LU_MODO === "hist";   /* no Histórico continuam a busca e o filtro de sempre */
    var temBusca = hist || st.item === "desatracados";   /* a aba Desatracadas usa a busca e a impressão da própria lista */
    $("lu-busca").hidden = temBusca; $("lu-imp").hidden = temBusca;
    /* no celular só o Histórico (Desatracadas) tem busca: nas outras abas, um texto digitado antes não pode ficar filtrando a lista escondido */
    if(!hist && window.matchMedia("(max-width:860px)").matches && typeof state !== "undefined" && state.q){ state.q = ""; $("q").value = ""; if(typeof renderPanel === "function") renderPanel(); }
    buscaLU(!hist && !!(typeof state !== "undefined" && state.q));
    var semNova = !(ABAS.indexOf(st.item) >= 0 && st.item !== "desatracados" && opcoesNovo().length > 0);
    $("lu-nova").hidden = semNova;
  }
  function aba(){ return st.sec === "acostagem" && ABAS.indexOf(st.item) >= 0 ? st.item : "atracados"; }   /* etapa do Line-up em exibição (ou a padrão) */
  function lineup(tab){
    var hist = tab === "desatracados" && st.sec === "relatorios";
    titulo(hist ? "Histórico de Embarcações" : "Operações de Cais", hist);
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
    if(window.MPE && !window.MPE.sair(false, function(){ pagina(abre); })) return;
    lineupDevolve(); el.root.classList.remove("lu", "mp", "open"); vazio(false);
    st.sec = "conta"; st.item = ""; st.aberta = ""; marcarMenu(); el.in.innerHTML = ""; titulo("", false); memo(""); el.body.scrollTop = 0;
    if(document.activeElement) document.activeElement.blur();
    naPagina = true; abre();
    hoist();   /* tira do cabeçalho a barra de abas da tela anterior (Rascunhos, Previstas...): só o ir() fazia isso */
  }
  function alvo(){ var a = naPagina ? el.in : null; naPagina = false; return a; }
  function fechouPagina(){ if(st.sec === "conta" && !el.in.querySelector("dialog.pagina")) ir("", ""); }
  function titulo(t, mostrarGo){ el.in.setAttribute("data-t", t); el.h.textContent = t; $("sis-go").hidden = !mostrarGo || !!setores(); document.title = t + " · DockPort · " + PORTO.nome; }
  function vazio(sim){ el.root.classList.toggle("vazio", sim); document.body.classList.toggle("sis-vazio", sim); }
  /* não há mais tela de início: a tela principal é o Line-up na aba Atracadas. Quem só tem um setor (Pré-Gate, Balança ou Portão) vai direto para a tela dele. */
  function inicio(){
    var so = setores();
    if(!so || so.indexOf("acostagem") >= 0) return ir("acostagem", "atracados");
    ir(so[0], so[0] === "balanca" ? "mv-balanca" : so[0] === "pregate" ? "mv-entrada" : "mv-portao");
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
    if(c.t === "check") return v === "Sim" ? '<span class="cd-chip bad">Sim</span>' : "Não";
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
    var dados = null;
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
  /* ---------- Molde das listas de cadastro: o mesmo visual das Entradas autorizadas (.pg) ---------- */
  function pgIco(p){ return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>'; }
  function pgMolde(o){
    var b = st.busca || "";
    return '<div class="pg cd-pg"><header class="pg-topo"><h2>'+esc(o.titulo)+'</h2><div class="pg-cmds">'+
        '<button class="pg-b" id="cd-bbusca" type="button" aria-expanded="'+!!b+'" aria-controls="cd-q">'+pgIco('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>')+'<span>Pesquisar</span></button>'+
        (o.novo ? '<button class="pg-b novo" id="cd-new" type="button">'+pgIco('<path d="M12 5v14M5 12h14"/>')+'<span>'+esc(o.novo)+'</span></button>' : "")+
      '</div></header>'+
      '<div class="pg-busca" id="cd-busca"'+(b ? "" : " hidden")+'><input class="q" id="cd-q" type="search" placeholder="'+esc(o.dica)+'" aria-label="Buscar" autocomplete="off" value="'+esc(b)+'"></div>'+
      (o.filtros || "")+'<div class="pg-barra"><span id="cd-n"></span></div><div id="cd-lista"></div><div class="cd-pag" id="cd-pag"></div></div>';
  }
  function pgBusca(){   /* botão Pesquisar: abre e fecha o campo; fechar limpa a busca */
    $("cd-bbusca").onclick = function(){
      var box = $("cd-busca"), q = $("cd-q"), abre = box.hidden; box.hidden = !abre; this.setAttribute("aria-expanded", String(abre));
      if(abre) q.focus(); else if(q.value){ q.value = ""; q.dispatchEvent(new Event("input")); }
    };
  }
  var POR_PAG = 30;
  /* a mesma barra de páginas em todos os cadastros; some quando tudo cabe numa página */
  function pgPaginas(total, pag, limite){
    var n = Math.ceil(total / limite), ini = (pag - 1) * limite, f = function(x){ return x.toLocaleString("pt-BR"); };
    $("cd-pag").innerHTML = n > 1 ? '<button type="button" class="btn" data-p="'+(pag - 1)+'"'+(pag <= 1 ? " disabled" : "")+'>‹ Anterior</button><span class="cd-pn">'+f(ini + 1)+'–'+f(Math.min(ini + limite, total))+' de '+f(total)+' · página '+pag+' de '+n+'</span><button type="button" class="btn" data-p="'+(pag + 1)+'"'+(pag >= n ? " disabled" : "")+'>Próxima ›</button>' : "";
  }
  function pgTrocar(redesenha){   /* cliques em Anterior / Próxima nas listas filtradas na própria tela */
    $("cd-pag").onclick = function(e){ var b = e.target.closest("[data-p]"); if(!b || b.disabled) return; st.pag = +b.getAttribute("data-p"); redesenha(); $("cd-n").scrollIntoView({block:"start", behavior:"smooth"}); };
  }
  /* cols: [{t: título, semOrdem}] · linhas: [{id, cls, cel: [html], val: [valor para ordenar]}] · ord: {i, dir} ou null (sem classificação) */
  function pgTabela(cols, linhas, ord, vazio, editavel, pag, semAcoes){
    if(ord && ord.i >= 0 && cols[ord.i]) linhas = linhas.slice().sort(function(a, b){ return String(a.val[ord.i]).localeCompare(String(b.val[ord.i]), "pt-BR", {numeric:true}) * ord.dir; });
    if(pag){   /* a ordem vale para a lista inteira; só depois se recorta a página */
      var total = linhas.length; st.pag = Math.min(Math.max(1, st.pag || 1), Math.ceil(total / POR_PAG) || 1);
      pgPaginas(total, st.pag, POR_PAG); linhas = linhas.slice((st.pag - 1) * POR_PAG, st.pag * POR_PAG);
    }
    var lapis = pgIco('<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>');
    return '<div class="pg-rolo"><table class="pg-tab cd-pgtab"><thead><tr>'+cols.map(function(c, i){
        var at = ord && ord.i === i, cl = i ? "" : ' class="c-placa"';
        if(!ord || c.semOrdem) return '<th'+cl+'><button type="button" tabindex="-1">'+esc(c.t)+'</button></th>';
        return '<th'+cl+' aria-sort="'+(at ? (ord.dir > 0 ? "ascending" : "descending") : "none")+'"><button type="button" data-ord="'+i+'">'+esc(c.t)+'<i aria-hidden="true">'+(at ? (ord.dir > 0 ? "▲" : "▼") : "↕")+'</i></button></th>';
      }).join("")+(semAcoes ? "" : '<th class="c-acts">Ações</th>')+'</tr></thead><tbody>'+(!linhas.length ? '<tr class="pg-nada"><td colspan="'+(cols.length + (semAcoes ? 0 : 1))+'">'+vazio+'</td></tr>' :
      linhas.map(function(l){
        return '<tr'+(l.id ? ' tabindex="0" data-id="'+esc(l.id)+'"' : "")+' class="'+(l.cls || "")+(l.id ? "" : " ro")+'">'+l.cel.map(function(h, i){ return i ? '<td>'+h+'</td>' : '<td class="c-placa"><b>'+h+'</b></td>'; }).join("")+
          (semAcoes ? "" : '<td class="c-acts"><div>'+(l.id ? '<button type="button" class="btn ico" title="'+(editavel ? "Editar" : "Ver")+'" aria-label="'+(editavel ? "Editar" : "Ver")+'">'+lapis+'</button>' : "")+'</div></td>')+'</tr>';
      }).join(""))+'</tbody></table></div>';
  }
  function pgOrdenar(e, ent, redesenha){   /* clique no título da coluna: ordena e inverte */
    var b = e.target.closest("button[data-ord]"); if(!b) return false;
    var i = +b.getAttribute("data-ord"), o = st.ords[ent]; st.ords[ent] = {i:i, dir: o.i === i ? -o.dir : 1};
    st.pag = 1; redesenha(); var n = $("cd-lista").querySelector('[data-ord="'+i+'"]'); if(n) n.focus({preventScroll:true});
    return true;
  }
  function pgOrdem(ent){ st.ords = st.ords || {}; return st.ords[ent] = st.ords[ent] || {i:-1, dir:1}; }
  function chip(txt, cls){ return '<span class="chip '+(cls || "")+'">'+esc(txt)+'</span>'; }
  function cadTela(ent){
    if(ent === "paises") return paisesDesenha();
    if(ent === "portos") return portosDesenha();
    var j = st.cache[ent], d = j.def, cols = d.cols.filter(function(c){ return c.l && !(ent === "produtos" && c.k === "tipo"); });
    var tcol = ent === "empresas" || ent === "areas" ? d.cols.filter(function(c){ return c.k === (ent === "areas" ? "tipo" : "tipos"); })[0] : null;   /* Empresas e Áreas: filtro por tipo ao lado da busca */
    var filtros = tcol ? '<div class="cd-filtros"><select class="cd-tp" id="cd-tp" aria-label="Filtrar por tipo"><option value="">Todos os tipos</option>'+tcol.o.map(function(o){ return '<option'+(o === st.tp ? " selected" : "")+'>'+esc(o)+'</option>'; }).join("")+'</select></div>' : "";
    if(ent === "empresas") filtros += '<div class="cd-chips" id="cd-chips" role="group" aria-label="Categorias de empresa">'+[["", "Todas"], ["Agência de navegação", "Agências"], ["Operador portuário", "Operadores"], ["Cliente", "Clientes"]].map(function(x){ return '<button type="button" class="cd-chp" data-tp="'+esc(x[0])+'" aria-pressed="'+(x[0] === st.tp ? "true" : "false")+'">'+x[1]+'</button>'; }).join("")+'</div>';
    el.in.innerHTML = pgMolde({titulo:d.rot, dica:"Buscar em "+d.rot.toLowerCase()+"…", novo: j.podeEditar ? gn(ent)[0]+" "+d.un : "", filtros:filtros});
    pgBusca();
    var q = $("cd-q");
    if(ent === "duimps" && j.podeEditar){
      el.in.querySelector(".pg-cmds").insertAdjacentHTML("beforeend", '<button class="pg-b" type="button" id="cd-xml">'+pgIco('<path d="M12 15V4m-4 4 4-4 4 4M5 15v5h14v-5"/>')+'<span>Importar arquivo ANTAQ (XML)</span></button>');
      $("cd-xml").onclick = function(){ importaXml(j); };
    }
    function lista(){
      st.busca = q.value; var t = norm2(q.value);
      var tpf = tcol && $("cd-tp") ? $("cd-tp").value : "";
      var its = j.itens.filter(function(o){ return (!t || norm2(d.cols.map(function(c){ return o[c.k]; }).join(" ")).indexOf(t) >= 0) && (!tpf || String(o[tcol.k] || "").split(";").map(function(x){ return x.trim(); }).indexOf(tpf) >= 0); });
      $("cd-n").textContent = its.length + (its.length === 1 ? " registro" : " registros");
      var colunas = cols.map(function(c){ return {t:c.r.replace(/ \(.*\)$/, "")}; });
      if(!d.semAtivo) colunas.push({t:"Situação"});
      var linhas = its.map(function(o){
        var off = o.ativo === "nao", cel = cols.map(function(c){ return celula(c, o); }), val = cols.map(function(c){ var v = o[c.k] == null ? "" : o[c.k]; return c.t === "data" ? dIso(v) : v; });
        if(!d.semAtivo){ cel.push(chip(off ? "Inativo" : "Ativo", off ? "" : "ok")); val.push(off ? 1 : 0); }
        return {id:o.id, cls: off ? "off" : o.proibida === "Sim" ? "s-warn" : "s-ok", cel:cel, val:val};
      });
      var vazio = '<b>'+(j.itens.length ? "Nada encontrado" : gn(ent)[1]+" "+esc(d.un)+" "+gn(ent)[2]+" ainda")+'</b> '+(j.itens.length ? "Tente outra busca." : (j.podeEditar ? "Use o botão “"+gn(ent)[0]+" "+esc(d.un)+"” para começar." : ""));
      $("cd-lista").innerHTML = pgTabela(colunas, linhas, pgOrdem(ent), vazio, j.podeEditar, true);
    }
    function chips(){ Array.prototype.forEach.call(document.querySelectorAll("#cd-chips .cd-chp"), function(b){ b.setAttribute("aria-pressed", b.getAttribute("data-tp") === st.tp ? "true" : "false"); }); }
    q.oninput = function(){ st.pag = 1; lista(); }; if($("cd-tp")) $("cd-tp").onchange = function(){ st.tp = this.value; st.pag = 1; chips(); lista(); };
    if($("cd-chips")) $("cd-chips").onclick = function(e){ var b = e.target.closest(".cd-chp"); if(!b) return; st.tp = b.getAttribute("data-tp"); if($("cd-tp")) $("cd-tp").value = st.tp; st.pag = 1; chips(); lista(); };
    if(st.pagDe !== ent){ st.pagDe = ent; st.pag = 1; }   /* voltando do formulário, continua na mesma página */
    lista(); pgTrocar(lista);
    $("cd-lista").onclick = function(e){ if(pgOrdenar(e, ent, lista)) return; var tr = e.target.closest("tr[data-id]"); if(tr) form(ent, tr.getAttribute("data-id")); };
    $("cd-lista").onkeydown = function(e){ if(e.key === "Enter"){ var tr = e.target.closest("tr[data-id]"); if(tr) form(ent, tr.getAttribute("data-id")); } };
    if($("cd-new")) $("cd-new").onclick = function(){ form(ent, ""); };
  }
  /* Portos: a aba PORTOS pode ter milhares de linhas, então a tela nunca carrega todos: o servidor devolve 50 por vez (ordem alfabética)
     e faz a busca (nome, país ou UN/LOCODE), os filtros (país, situação, letra) e a página. O estado dos filtros fica em st.pf. */
  var PT = {t:0, n:0};
  function portosArgs(){ var f = st.pf = st.pf || {pais:"", letra:"", fil:"", pag:1}; return {q:st.busca || "", pais:f.pais, letra:f.letra, fil:f.fil, pag:f.pag}; }
  function portosDesenha(){
    var j = st.cache.portos, f = st.pf = st.pf || {pais:"", letra:"", fil:"", pag:1};
    el.in.innerHTML = pgMolde({titulo:"Portos", dica:"Buscar porto, país ou UN/LOCODE…", novo: j.podeEditar ? "Novo porto" : "",
      filtros:'<div class="cd-filtros"><select class="cd-tp" id="cd-pais" aria-label="Filtrar por país"></select>'+
        '<select class="cd-tp cd-fil" id="cd-fil" aria-label="Filtrar por situação"><option value="">Qualquer situação</option><option value="ativo">Só ativos</option><option value="inativo">Só inativos</option><option value="sempais">Sem país</option><option value="semloc">Sem UN/LOCODE</option></select></div>'+
        '<div class="cd-az" id="cd-az" role="group" aria-label="Filtrar pela letra inicial"></div>'});
    pgBusca();
    var q = $("cd-q"); $("cd-fil").value = f.fil;
    function tabela(){
      var jj = st.cache.portos, e2 = jj.extra || {}, its = jj.itens || [];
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
      var linhas = its.map(function(o){
        var off = o.ativo === "nao", fl = o.pais && typeof bandeiraHtml === "function" ? bandeiraHtml(o.pais) : "";
        return {id:o.id, cls: off ? "off" : "s-ok", cel:[esc(o.nome), o.pais ? '<span class="cd-pa">'+fl+esc(o.pais)+'</span>' : chip("Sem país", "warn"), o.locode ? '<code class="cd-loc">'+esc(o.locode)+'</code>' : "—", chip(off ? "Inativo" : "Ativo", off ? "" : "ok")]};
      });
      $("cd-lista").innerHTML = pgTabela([{t:"Porto"}, {t:"País"}, {t:"UN/LOCODE"}, {t:"Situação"}], linhas, null, '<b>'+(e2.total ? "Nada encontrado" : "Nenhum porto cadastrado ainda")+'</b> '+(e2.total ? "Tente outra parte do nome, ou limpe os filtros." : "Use “Novo porto” ou cole os portos na aba PORTOS da planilha."), j.podeEditar);
      /* paginação */
      pgPaginas(its.length ? e2.achados || its.length : 0, e2.pag || 1, e2.limite || 50);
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
    el.in.innerHTML = pgMolde({titulo:"Países", dica:"Buscar país, sigla ou nacionalidade…", novo: j.podeEditar ? "Novo país" : ""});
    pgBusca();
    var q = $("cd-q");
    function desenha(){
      st.busca = q.value; var t = norm2(q.value);
      var todos = extras.map(function(o){ return {pais:o.nome, a2:o.a2, a3:o.a3, nome:o.nac || "", svg:BANDEIRA_URL + o.a2 + ".svg", id:o.id, off:o.ativo === "nao"}; })
        .concat(base.map(function(p){ return {pais:p.pais, a2:p.a2, a3:p.a3, nome:p.nome, svg:p.svg}; }))
        .sort(function(a, b){ return a.pais.localeCompare(b.pais, "pt-BR"); });
      var its = todos.filter(function(p){ return !t || norm2([p.pais, p.a2, p.a3, p.nome].join(" ")).indexOf(t) >= 0; });
      $("cd-n").textContent = its.length + (its.length === 1 ? " país" : " países");
      var linhas = its.map(function(p){
        var nv = navegacaoDe(p.pais), nav = nv ? nv.nome : "", origem = p.id ? (p.off ? "Cadastrado · inativo" : "Cadastrado") : "Padrão";
        return {id:p.id, cls: p.off ? "off" : p.id ? "s-ok" : "", cel:['<img class="flag" src="'+esc(p.svg)+'" alt="" width="20" height="15" loading="lazy" onerror="this.remove()"> '+esc(p.pais), esc(String(p.a2).toUpperCase()), esc(p.a3 || ""), esc(p.nome), esc(nav), p.id ? chip(origem, p.off ? "" : "ok") : origem], val:[p.pais, p.a2, p.a3 || "", p.nome, nav, origem]};
      });
      $("cd-lista").innerHTML = pgTabela([{t:"País"}, {t:"Sigla (2)"}, {t:"Sigla (3)"}, {t:"Nacionalidade"}, {t:"Navegação"}, {t:"Origem"}], linhas, pgOrdem("paises"), '<b>Nada encontrado</b> Se o país não está na lista, use “Novo país”.', j.podeEditar, true, true);
    }
    q.oninput = function(){ st.pag = 1; desenha(); };
    if(st.pagDe !== "paises"){ st.pagDe = "paises"; st.pag = 1; }
    desenha(); pgTrocar(desenha);
    $("cd-lista").onclick = function(e){ if(pgOrdenar(e, "paises", desenha)) return; var tr = e.target.closest("tr[data-id]"); if(tr) form("paises", tr.getAttribute("data-id")); };
    $("cd-lista").onkeydown = function(e){ if(e.key === "Enter"){ var tr = e.target.closest("tr[data-id]"); if(tr) form("paises", tr.getAttribute("data-id")); } };
    if($("cd-new")) $("cd-new").onclick = function(){ form("paises", ""); };
  }
  function norm2(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
  function fmtNcm(c){ return c.length >= 6 ? c.slice(0, 4) + "." + c.slice(4, 6) + (c.length > 6 ? "." + c.slice(6) : "") : c; }   /* 17011400 -> 1701.14.00 · 283620 -> 2836.20 · 1701 -> 1701 */
  function codigos(v){ return String(v == null ? "" : v).split(/[\s,;]+/).map(function(x){ return x.replace(/\D/g, ""); }).filter(function(x, i, a){ return x && a.indexOf(x) === i; }); }

  /* ---------- formulário de Produtos: igual ao da janela da embarcação (NCM da Receita, grupo em lista) ---------- */
  function formProduto(ent, id){
    var j = st.cache[ent], rec = id ? j.itens.filter(function(o){ return o.id === id; })[0] : null;
    if(id && !rec) return;
    var ro = !j.podeEditar, r0 = rec || {nome:"", grupo:"", ncm:"", ativo:"sim"}, ncms = codigos(r0.ncm);
    var mapa = {}, outros = {}, exatos = {}, grupos = {};
    j.itens.forEach(function(o){
      var c = codigos(o.ncm); if(c.length) mapa[o.nome] = c; if(o.grupo) grupos[o.grupo] = 1;
      if(rec && o.id === rec.id) return;
      if(c.length) outros[o.nome] = c; c.forEach(function(x){ if(x.length === 8) exatos[x] = o.nome; });
    });
    var gl = Object.keys(grupos).sort(), gAtual = r0.grupo || "";
    var gp = '<option value="">Sem nome popular (mostra o nome real)</option>' + gl.map(function(g){ return '<option value="'+esc(g)+'"'+(g === gAtual ? " selected" : "")+'>'+esc(g)+'</option>'; }).join("") + (ro ? "" : '<option value="__novo">+ Novo grupo…</option>');
    var dg = dlg('<h2>'+(rec ? "Editar" : "Novo")+' produto</h2><div class="fg">'+
      '<label class="w"><span>Nome curto <small>(é o que o público vê)</small>'+(rec ? "" : " *")+'</span><input data-k="nome" maxlength="40" autocomplete="off" placeholder="Ex.: Sulfato de amônio" value="'+esc(r0.nome)+'"'+(ro || rec ? " disabled" : "")+'></label>'+
      (rec ? '<small class="pr-dica">O nome não pode ser trocado: o histórico das embarcações usa o nome.</small>' : '<small class="pr-dica">Um produto de cada vez. Sem sacos, granel ou big bag no nome.</small>')+
      '<label class="w"><span>Nome popular <small>(o que aparece no Line-up público)</small></span><select id="pr-g"'+(ro ? " disabled" : "")+'>'+gp+'</select></label>'+
      '<label class="w" id="pr-gn" hidden><span>Novo nome popular</span><input id="pr-gni" maxlength="40" autocomplete="off" placeholder="Ex.: FERTILIZANTE"></label>'+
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
      if(sg.value === "__novo" && !g){ say("cd-msg", "Escreva o novo nome popular ou escolha “Sem nome popular”.", true); return; }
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
        var at = String(rec0[c.k] || ""), gs = {};
        c.lbl.forEach(function(x){ (gs[x.g] = gs[x.g] || []).push(x); });
        return '<label class="w"><span>Lote / documento (por embarcação)</span><select data-k="'+c.k+'"><option value="">—</option>'+(at && !c.lbl.some(function(x){ return x.v === at; }) ? '<option value="'+esc(at)+'" selected>'+esc(at)+'</option>' : "")+Object.keys(gs).map(function(g){ return '<optgroup label="'+esc(g)+'">'+gs[g].map(function(x){ return '<option value="'+esc(x.v)+'"'+(x.v === at ? " selected" : "")+'>'+esc(x.t)+'</option>'; }).join("")+'</optgroup>'; }).join("")+'</select></label>';
      }
      if(ent === "movimentos" && (c.k === "tipo" || c.k === "orig1" || c.k === "orig2")) return "";   /* preenchidos pelo servidor (tipo: a partir da operação; origem do peso: ver movAntes_) */
      if(ent === "movimentos" && d.destinos && (c.k === "destino" || c.k === "finalidade")){   /* Pré-Gate: destino e finalidade (a lista vem do servidor); a finalidade só mostra as do destino escolhido */
        var vd = rec0.destino || "", vf = rec0.finalidade || "", gd = d.destinos.filter(function(x){ return x.d === vd; })[0], ast = rec ? "" : " *";
        var op = function(lista, v){ return lista.map(function(t){ return '<option value="'+esc(t)+'"'+(t === v ? " selected" : "")+'>'+esc(window.DEST ? DEST.fin(t) : t)+'</option>'; }).join(""); };
        if(c.k === "destino") return '<label><span>Para onde o veículo vai?'+ast+'</span><select data-k="destino"'+(ro ? " disabled" : "")+'><option value="">Selecione…</option>'+(vd && !gd ? '<option value="'+esc(vd)+'" selected>'+esc(vd)+' (fora da lista)</option>' : "")+op(d.destinos.map(function(x){ return x.d; }), vd)+'</select></label>';
        var lf = gd ? gd.f : [];
        return '<label><span>Qual a finalidade da entrada?'+ast+'</span><select data-k="finalidade"'+(ro || (!gd && !vf) ? " disabled" : "")+'><option value="">Selecione…</option>'+(vf && lf.indexOf(vf) < 0 ? '<option value="'+esc(vf)+'" selected>'+esc(vf)+' (fora da lista)</option>' : "")+op(lf, vf)+'</select></label>';
      }
      if(ent === "movimentos" && (c.k === "destino" || c.k === "finalidade")) return "";   /* servidor sem a lista de destinos: não mostra */
      if(ent === "empresas" && c.k === "natureza") return "";   /* sempre jurídica: o servidor grava sozinho */
      if(c.t === "ativo") return rec ? '<label class="w cd-chk"><input type="checkbox" data-k="ativo"'+(rec0.ativo === "nao" ? "" : " checked")+(ro ? " disabled" : "")+'><span>'+esc(c.r)+' <small style="font-weight:500">(desmarque para tirar das listas sem apagar)</small></span></label>' : "";
      var v = rec0[c.k] == null ? "" : rec0[c.k], w = c.t === "area" || c.k === "nome" || (c.k === "vocacao" && ent === "cais") ? " w" : "";
      if(c.t === "seq") return '<label><span>'+esc(c.r)+'</span><input data-k="'+c.k+'" value="'+esc(rec ? rec0[c.k] : "[Auto]")+'" disabled></label>';   /* número automático (servidor) */
      if(c.ro || /^(peso[12]|orig[12]|lib_motivo|vazio)$/.test(c.k)) return '<label><span>'+esc(c.r)+'</span><input data-k="'+c.k+'" value="'+esc(c.t === "num" && c.ro ? fmtNum(v) : v)+'" disabled></label>';   /* calculado pelo servidor */
      if(c.t === "datahora") return '<label><span>'+esc(c.r)+'</span><input type="datetime-local" data-k="'+c.k+'" value="'+esc(dhIso(v))+'"'+(ro ? " disabled" : "")+'></label>';
      if(c.t === "cabmod") return "";   /* aparece dentro do bloco de cabeços */
      if(c.t === "cabecos" || c.t === "defensas" || c.t === "bercos" || c.t === "prods" || c.t === "trechos") return '<div class="w ber-w" data-bw="'+c.t+'"></div>';
      if(c.t === "check") return '<label class="cd-chk cd-fim"><input type="checkbox" data-k="'+c.k+'"'+(v === "Sim" ? " checked" : "")+(ro ? " disabled" : "")+'><span>'+esc(c.r)+'</span></label>';
      if(c.t === "radio") return '<fieldset class="w cd-multi cd-radio"><legend>'+esc(c.r)+'</legend>'+c.o.map(function(op){ return '<label class="cd-op"><input type="radio" name="r-'+c.k+'" data-k="'+c.k+'" value="'+esc(op)+'"'+(op === (v || c.o[0]) ? " checked" : "")+(ro ? " disabled" : "")+'><span>'+esc(op)+'</span></label>'; }).join("")+'</fieldset>';
      if(c.t === "multi"){
        var sel = String(v).split(";").map(function(t){ return t.trim(); });
        return '<fieldset class="w cd-multi" data-km="'+c.k+'"><legend>'+esc(c.r)+'</legend>'+c.o.map(function(op){ return '<label class="cd-op"><input type="checkbox" value="'+esc(op)+'"'+(sel.indexOf(op) >= 0 ? " checked" : "")+(ro ? " disabled" : "")+'><span>'+esc(op)+'</span></label>'; }).join("")+'</fieldset>';
      }
      var fora = c.op && v && c.op.indexOf(v) < 0;   /* valor antigo que não está no cadastro: continua aparecendo até ser trocado */
      var inp = c.op ? '<select data-k="'+c.k+'"'+(ro ? " disabled" : "")+'><option value="">—</option>'+(fora ? '<option value="'+esc(v)+'" selected>'+esc(v)+' (fora do cadastro)</option>' : "")+c.op.map(function(o){ return '<option value="'+esc(o)+'"'+(o === v ? " selected" : "")+'>'+esc(o)+'</option>'; }).join("")+'</select>'+(c.op.length || ro ? "" : '<small>Nada disponível. Cadastre antes em Cadastros &gt; '+esc(c.de)+'.</small>') : c.t === "data" ? '<input type="date" data-k="'+c.k+'" value="'+esc(dIso(v))+'"'+(ro ? " disabled" : "")+'>' : c.t === "sel" ? '<select data-k="'+c.k+'"'+(ro ? " disabled" : "")+'><option value="">—</option>'+c.o.map(function(o){ return '<option'+(o === v ? " selected" : "")+'>'+esc(o)+'</option>'; }).join("")+'</select>' :
        c.t === "area" ? '<textarea class="cd-ta" data-k="'+c.k+'" maxlength="'+c.max+'"'+(ro ? " disabled" : "")+'>'+esc(v)+'</textarea>' :
        '<input data-k="'+c.k+'"'+(ent === "veiculos" && c.k === "nome" ? " data-placa" : "")+' maxlength="'+c.max+'" '+(c.t === "num" ? 'inputmode="decimal" value="'+esc(fmtNum(v))+'"' : 'value="'+esc(v)+'"'+(c.ph ? ' placeholder="'+esc(c.ph)+'"' : ""))+(ro ? " disabled" : "")+' autocomplete="off">';
      return '<label class="'+(w+(c.linha ? " cd-ini" : "")).trim()+'"><span>'+esc(c.r)+(c.req ? " *" : "")+'</span>'+inp+'</label>';
    }
    var ORD = ["Entrada", "Documentos", "Pesagem", "Autorização de saída", "Saída", "Observações"];
    var cols = d.cols.slice();
    if(ent === "empresas"){   /* número e CEP aparecem logo depois do endereço */
      var fim = cols.filter(function(c){ return c.k === "num" || c.k === "cep"; });
      cols = cols.filter(function(c){ return fim.indexOf(c) < 0; });
      var ie = cols.map(function(c){ return c.k; }).indexOf("end");
      if(ie >= 0) Array.prototype.splice.apply(cols, [ie + 1, 0].concat(fim));
    }
    var secAnt = "";   /* sec: título de seção do formulário (ex.: Movimento de veículos) */
    var campos = cols.filter(function(c){ return c.t !== "ativo" && !c.fim; }).concat(cols.filter(function(c){ return c.fim; }), cols.filter(function(c){ return c.t === "ativo"; })).sort(function(a, b){ var p = function(c){ return ORD.indexOf(c.sec) * 3 + (c.k === "nome" ? 0 : c.k === "oper" || c.k === "destino" || c.k === "finalidade" ? 1 : 2); }; return ent === "movimentos" ? p(a) - p(b) : (a.gr || 0) - (b.gr || 0); }).map(function(c){
      var h = campoForm(c), sh = "";
      if(h && c.sec && c.sec !== secAnt){ secAnt = c.sec; sh = '<h3 class="w cd-sec" data-sec="'+esc(c.sec)+'">'+esc(c.sec)+'</h3>'; }
      /* tp: só aparece quando um dos tipos marcados em "tipos" é um dos listados; se: só aparece quando o outro campo tem aquele valor */
      return sh + (h && c.tp ? '<div class="cd-tpw" data-tp="'+esc(c.tp.join("|"))+'" hidden>'+h+'</div>' : h && c.se ? '<div class="cd-tpw" data-se="'+esc(c.se[0]+"="+c.se[1])+'" hidden>'+h+'</div>' : h);
    }).join("");
    var dg = dlg('<h2>'+(rec ? "Editar" : gn(ent)[0])+' '+esc(d.un)+'</h2><div class="fg">'+campos+'</div><div class="msg" id="cd-msg"></div><div class="btns">'+(rec && j.podeExcluir && !d.semExcluir ? '<button class="btn dng" type="button" id="cd-del" style="margin-right:auto">Excluir</button>' : "")+'<button class="btn" data-x type="button">'+(ro ? "Fechar" : "Cancelar")+'</button>'+(ro ? "" : '<button class="btn pri" type="button" id="cd-ok">Salvar</button>')+'</div>');
    var cepEl = dg.querySelector('[data-k="cep"]');
    if(cepEl){ cepEl.inputMode = "numeric"; cepEl.addEventListener("input", function(){ var n = this.value.replace(/\D/g, "").slice(0, 8); this.value = n.length > 5 ? n.slice(0, 5) + "-" + n.slice(5) : n; }); }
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
        sf.innerHTML = '<option value="">Selecione…</option>'+(g ? g.f.map(function(t){ return '<option value="'+esc(t)+'">'+esc(window.DEST ? DEST.fin(t) : t)+'</option>'; }).join("") : "");
        sf.value = ""; sf.disabled = !g || ro;
      });
    }
    if(foco){ var hs = dg.querySelector('[data-sec="'+foco+'"]'); if(hs) setTimeout(function(){ hs.scrollIntoView({block:"start"}); }, 40); }   /* abre já na seção da etapa (Pesagem, Saída...) */
    var berco = ent === "cais" ? caisWidgets(dg, rec0, ro, j.itens, d.cols) : null;
    function tiposMarcados(){ var g = dg.querySelector('[data-km="tipos"]'); return g ? Array.prototype.map.call(g.querySelectorAll("input:checked"), function(i){ return i.value; }) : []; }
    function tpOk(c, tipos){ return !c.tp || c.tp.some(function(t){ return tipos.indexOf(t) >= 0; }); }
    if(ent === "areas" && rec && EDIT.admin && /armaz|p[aá]tio/i.test(rec.tipo)){   /* posições do armazém/pátio (js/armazem.js) */
      var bp = document.createElement("button"); bp.type = "button"; bp.className = "btn"; bp.textContent = "Planta e posições";
      bp.onclick = function(){ ARM.posicoes(rec.nome); }; dg.querySelector(".btns").prepend(bp);
    }
    var pb = dg.querySelector('[data-k="proibida"]'), pm = dg.querySelector('[data-k="proib_motivo"]');   /* o motivo só se preenche com a proibição marcada */
    if(pb && pm && !ro){ var travaMotivo = function(){ pm.disabled = !pb.checked; pm.placeholder = pb.checked ? "Escreva o motivo" : "Marque Entrada Proibida para informar o motivo"; }; pb.addEventListener("change", travaMotivo); travaMotivo(); }
    if(dg.querySelector("[data-se]")){   /* campos condicionais: aparecem conforme o valor de outro campo (ex.: contrato só se "Possui contrato" = Sim) */
      var vse = function(){ Array.prototype.forEach.call(dg.querySelectorAll("[data-se]"), function(w){ var p = w.getAttribute("data-se").split("="), ct = dg.querySelector('[data-k="'+p[0]+'"]'); w.hidden = !ct || ct.value !== p[1]; }); };
      dg.addEventListener("change", vse); vse();
    }
    if(dg.querySelector("[data-tp]")){   /* mostra/esconde os campos específicos de cada tipo conforme as marcações */
      var gt = dg.querySelector('[data-km="tipos"]'), mostra = function(){ var t = tiposMarcados(); Array.prototype.forEach.call(dg.querySelectorAll("[data-tp]"), function(w){ w.hidden = !w.getAttribute("data-tp").split("|").some(function(x){ return t.indexOf(x) >= 0; }); }); };
      if(gt) gt.addEventListener("change", mostra); mostra();
    }
    function ler(){ var o = rec ? {id:rec.id} : {}; Array.prototype.forEach.call(dg.querySelectorAll("[data-k]"), function(f){ if(f.type === "radio" && !f.checked) return; o[f.getAttribute("data-k")] = f.type === "checkbox" ? (f.checked ? "sim" : "nao") : f.value; });
      Array.prototype.forEach.call(dg.querySelectorAll("[data-km]"), function(g){ o[g.getAttribute("data-km")] = Array.prototype.map.call(g.querySelectorAll("input:checked"), function(i){ return i.value; }).join("; "); });
      if(berco){ var bo = berco.ler(); Object.keys(bo).forEach(function(k){ o[k] = bo[k]; }); }
      return o; }
    function fim(r){ st.cache[ent] = r; if(ent === "embarcacoes" && window.embCadAplicar) embCadAplicar(r.itens); dg.close(); if(st.item === ent) cadTela(ent); else if(ent === "duimps" && st.item === "descarga") ir("acostagem", "descarga"); else if(window.PORT && PORT.ativa(st.item)) PORT.atualiza(r); }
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
    if($("cd-del")) $("cd-del").onclick = async function(){
      if(!await perguntar("Excluir “" + rec.nome + "” de " + d.rot.toLowerCase() + "? Isso não pode ser desfeito.")) return;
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
  function entrou(){   /* ao entrar ou recarregar a página, abre sempre na tela principal: Line-up, aba Atracadas */
    abrir("acostagem", "atracados");
    setTimeout(function(){ if(EDIT.on && window.PORT && PORT.preparar) PORT.preparar(); }, 1200);   /* adianta a lista do Pré-Gate */
  }
  function doLineup(){}   /* chamado por edit.js ao entrar pelo cadeado; a tela de abertura é sempre a mesma */
  function saiu(){
    lineupDevolve();
    if(!montado){ return; }
    if(typeof state !== "undefined" && state.tab !== "atracados"){ state.tab = "atracados"; if(typeof renderAll === "function") renderAll(); }   /* a página pública também volta para Atracadas */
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
      Array.prototype.forEach.call(el.root.querySelectorAll(".sis-abas"), moveInd);
      if(el.sub && !el.sub.hidden){ el.sub.setAttribute("data-t", atual); if(el.sub.firstElementChild) el.sub.firstElementChild.setAttribute("data-t", atual); }
    }
  }
  return {abas:abas, alvo:alvo, fechouPagina:fechouPagina, abrir:abrir, fechar:fechar, entrou:entrou, sair:saiu, doLineup:doLineup,
    podeBalanca:function(){ var so = setores(); return !so || so.indexOf("balanca") >= 0; },
    formMov:function(id, foco){ form("movimentos", id, foco); }, guarda:function(j){ st.cache.movimentos = j; }, movs:function(){ return st.cache.movimentos || null; },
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
;

/* ################################ importador-docs.js ################################ */
/* =====================================================================================
   IMPORTADOR DE DOCUMENTOS (js/importador-docs.js)
   Menu EDI: três importações, todas com tela de conferência ANTES de gravar.
     1) XML SDPv2 da ANTAQ  -> lotes (CE Mercante) da escala: fluxo, natureza, NCM, portos, peso, operador
     2) CSV/XLSX do CCT (Siscomex) -> documento de saída (DUIMP, DI, DTA, DUE) e situação aduaneira de cada CE
     3) XML de NF-e / CT-e   -> documento fiscal, placa/transportadora, vínculo com o lote e agendamento no Pré-Gate
   O arquivo é lido AQUI, no navegador (nada do arquivo sobe cru). O servidor (apps-script/Code.gs, ação importar_documentos)
   responde duas vezes: primeiro só SIMULA (devolve linha a linha o que vai acontecer), depois, com confirmar:true, grava.
   Regras de negócio (natureza, trava aduaneira, upsert) ficam no servidor, num lugar só. Aqui ficam: leitura dos formatos,
   normalização (CE sem zero à esquerda, documentos, portos, NCM) e a tela.
   Depende de edit.js (post, dlg, toast, say, EDIT), app.js (esc) e, opcionalmente, ncm.js (descrição do NCM).
   ===================================================================================== */
var IMPDOC = (function(){
  var $ = function(id){ return document.getElementById(id); };
  var TIPOS = {
    "imp-sdp": {tipo:"sdp",    nome:"Importar Escala/Cargas (XML SDPv2 ANTAQ)",       accept:".xml,text/xml", multi:false, ajuda:"Arquivo XML do SDP da ANTAQ (escala da embarcação). Cria ou atualiza os lotes de cada CE Mercante. Nada é gravado antes da sua conferência."},
    "imp-cct": {tipo:"cct",    nome:"Atualizar Liberações (CSV/XLSX CCT Siscomex)",   accept:".csv,.txt,.xlsx", multi:false, ajuda:"Planilha exportada do Portal Único Siscomex (estoque / entregas do CCT). Atualiza o documento de saída (DUIMP, DI, DTA, DUE) e a situação aduaneira de cada CE: Liberado ou Bloqueado."},
    "imp-nfe": {tipo:"fiscal", nome:"Importar NF-e / CT-e (XML Fiscal)",              accept:".xml,text/xml", multi:true,  ajuda:"XML de nota fiscal (ou conhecimento de transporte) enviado pelo despachante ou transportador. Vincula ao lote pelo DUIMP, DI ou CE citado na nota e pode criar o agendamento no Pré-Gate com a placa."}
  };

  /* ---------------------------------------------------------------- utilidades */
  function sem(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
  function dig(t){ return String(t == null ? "" : t).replace(/\D/g, ""); }
  function ceNorm(t){ return dig(t).replace(/^0+/, ""); }   /* 072605031632404 -> 72605031632404 (o servidor repete esta regra) */
  function num(t){
    var s = String(t == null ? "" : t).trim().replace(/\s/g, ""); if(!s) return 0;
    if(s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", "."); else if((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
    var n = parseFloat(s); return isFinite(n) ? n : 0;
  }
  function dhBr(s){ var m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/.exec(s || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] + " " + m[4] + ":" + m[5] : (s || ""); }
  function t3(n){ return Number(n || 0).toLocaleString("pt-BR", {maximumFractionDigits:3}); }
  function E(s){ return typeof esc === "function" ? esc(s) : String(s == null ? "" : s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }

  /* ---------------------------------------------------------------- leitura de arquivos */
  function lerBuffer(f){ return new Promise(function(ok, no){ var r = new FileReader(); r.onload = function(){ ok(r.result); }; r.onerror = function(){ no(new Error("Não consegui ler o arquivo " + f.name + ".")); }; r.readAsArrayBuffer(f); }); }
  function decodifica(buf){   /* UTF-8; se não for, Windows-1252 (planilhas do Excel em português) */
    var u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), txt;
    try { txt = new TextDecoder("utf-8", {fatal:true}).decode(u8); } catch(e){ txt = new TextDecoder("windows-1252").decode(u8); }
    return txt.replace(/^\uFEFF/, "");
  }
  function xmlDe(texto){
    var doc = new DOMParser().parseFromString(texto, "text/xml");
    if(doc.getElementsByTagName("parsererror").length) throw new Error("O arquivo não é um XML válido.");
    return doc;
  }
  /* o XML do governo usa namespace: procura sempre pelo nome local */
  function filhos(el, nome){ var r = []; if(!el) return r; for(var n = el.firstChild; n; n = n.nextSibling) if(n.nodeType === 1 && (n.localName || n.nodeName.replace(/^.*:/, "")) === nome) r.push(n); return r; }
  function filho(el, nome){ return filhos(el, nome)[0] || null; }
  function desc(el, nome){ if(!el) return null; var l = el.getElementsByTagNameNS("*", nome); return l.length ? l[0] : null; }
  function txt(el){ return el ? String(el.textContent || "").trim() : ""; }
  function val(el, nomes){   /* primeiro filho direto com algum dos nomes; depois, qualquer descendente */
    if(!el) return ""; if(typeof nomes === "string") nomes = [nomes];
    for(var i = 0; i < nomes.length; i++){ var f = filho(el, nomes[i]); if(f && txt(f)) return txt(f); }
    for(var j = 0; j < nomes.length; j++){ var d = desc(el, nomes[j]); if(d && txt(d)) return txt(d); }
    return "";
  }
  function caminho(el, nomes){ for(var i = 0; i < nomes.length && el; i++) el = filho(el, nomes[i]); return el; }

  /* ---------------------------------------------------------------- 1) XML SDPv2 (ANTAQ) */
  function parseSdp(doc){
    var at = desc(doc, "Atracacao");
    if(!at) throw new Error("Este arquivo não parece ser do SDP da ANTAQ (não tem a marcação Atracacao).");
    var A = {numero:val(at, "NumeroAtracacao"), imo:val(at, ["IMON", "IMO"]), berco:val(at, "LocalAtracacao"), chegada:val(at, "DataHoraChegada"), atracacao:val(at, "DataHoraAtracacao"), desatracacao:val(at, "DataHoraDesatracacao"), viagem:val(at, ["NumeroViagem", "Viagem", "NumViagem"]), inicioOp:val(at, "DataHoraInicioOperacao"), terminoOp:val(at, "DataHoraTerminoOperacao")};
    var todas = Array.prototype.slice.call(doc.getElementsByTagNameNS("*", "Carga")), semCe = 0;
    var cargas = todas.map(function(c){
      return {ce:val(c, "CEMercante"), sentido:val(c, ["Sentido", "SentidoCarga"]), nav:val(c, ["Navegacao", "TipoNavegacao"]), cod:dig(val(c, "CodigoCarga")), peso:num(val(c, "PesoCargaBruta")),
        };
    }).filter(function(c){ if(!ceNorm(c.ce)){ semCe++; return false; } return true; });   /* sentido 1 = descarga (importação), 2 = embarque (exportação): os dois entram */
    return {atracacao:A, cargas:cargas, semCe:semCe};
  }

  function ncmTexto(cod){   /* descrição do código da carga (4 dígitos = posição, 8 = NCM), para a conferência */
    if(!cod || typeof NCM === "undefined" || !NCM.pronto || !NCM.pronto()) return "";
    try { var r = NCM.buscar(cod, {max:1}); var it = r.itens[0]; if(!it) return ""; return cod.length >= 8 ? NCM.rotulo(it) : NCM.posicao(it); } catch(e){ return ""; }
  }

  /* ---------------------------------------------------------------- 2) planilha CCT (CSV ou XLSX) */
  function parseCsv(texto){
    var prim = texto.split(/\r?\n/)[0] || "", cont = function(c){ return (prim.match(new RegExp(c === "\t" ? "\\t" : "\\" + c, "g")) || []).length; };
    var sep = ";"; if(cont(",") > cont(";") && cont(",") >= cont("\t")) sep = ","; if(cont("\t") > cont(";") && cont("\t") > cont(",")) sep = "\t";
    var rows = [], row = [], cel = "", asp = false;
    for(var i = 0; i < texto.length; i++){
      var ch = texto[i];
      if(asp){ if(ch === '"'){ if(texto[i + 1] === '"'){ cel += '"'; i++; } else asp = false; } else cel += ch; }
      else if(ch === '"') asp = true;
      else if(ch === sep){ row.push(cel); cel = ""; }
      else if(ch === "\n" || ch === "\r"){ if(ch === "\r" && texto[i + 1] === "\n") i++; row.push(cel); cel = ""; if(row.some(function(x){ return String(x).trim() !== ""; })) rows.push(row); row = []; }
      else cel += ch;
    }
    row.push(cel); if(row.some(function(x){ return String(x).trim() !== ""; })) rows.push(row);
    return rows;
  }
  /* XLSX = ZIP de XMLs. Leitor mínimo (sem biblioteca): diretório central + inflate nativo do navegador (DecompressionStream). */
  function inflar(dados){
    if(typeof DecompressionStream === "undefined") return Promise.reject(new Error("Este navegador não abre .xlsx. Salve a planilha como CSV e importe de novo."));
    return new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer().then(function(b){ return new Uint8Array(b); });
  }
  function zipEntradas(buf){
    var u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), eocd = -1;
    for(var i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if(dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; }
    if(eocd < 0) throw new Error("O arquivo não é um .xlsx válido.");
    var n = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true), out = {};
    for(var k = 0; k < n; k++){
      if(dv.getUint32(p, true) !== 0x02014b50) break;
      var metodo = dv.getUint16(p + 10, true), comp = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      var nome = new TextDecoder("utf-8").decode(u8.subarray(p + 46, p + 46 + nl)); out[nome] = {metodo:metodo, comp:comp, lo:lo};
      p += 46 + nl + el + cl;
    }
    out._u8 = u8; out._dv = dv; return out;
  }
  function zipLer(z, nome){
    var e = z[nome]; if(!e) return Promise.resolve(null);
    var lo = e.lo, ini = lo + 30 + z._dv.getUint16(lo + 26, true) + z._dv.getUint16(lo + 28, true), dados = z._u8.subarray(ini, ini + e.comp);
    return (e.metodo === 0 ? Promise.resolve(dados) : inflar(dados)).then(function(b){ return decodifica(b); });
  }
  function colIdx(ref){ var m = /^([A-Z]+)/.exec(ref || ""), n = 0; if(!m) return 0; for(var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }
  function lerXlsx(buf){
    var z = zipEntradas(buf), folhas = Object.keys(z).filter(function(k){ return /^xl\/worksheets\/[^\/]+\.xml$/.test(k); }).sort();
    if(!folhas.length) throw new Error("Não achei nenhuma planilha dentro do .xlsx.");
    var folha = z["xl/worksheets/sheet1.xml"] ? "xl/worksheets/sheet1.xml" : folhas[0];
    return Promise.all([zipLer(z, "xl/sharedStrings.xml"), zipLer(z, folha)]).then(function(r){
      var sst = [];
      if(r[0]) Array.prototype.forEach.call(xmlDe(r[0]).getElementsByTagNameNS("*", "si"), function(si){
        sst.push(Array.prototype.filter.call(si.getElementsByTagNameNS("*", "t"), function(t){ return !(t.parentNode && t.parentNode.localName === "rPh"); }).map(function(t){ return t.textContent; }).join(""));
      });
      var rows = [];
      Array.prototype.forEach.call(xmlDe(r[1]).getElementsByTagNameNS("*", "row"), function(rw){
        var linha = [];
        Array.prototype.forEach.call(rw.getElementsByTagNameNS("*", "c"), function(c){
          var t = c.getAttribute("t"), v = desc(c, "v"), vv = v ? v.textContent : "", s;
          if(t === "s") s = sst[+vv] || ""; else if(t === "inlineStr") s = txt(desc(c, "is")); else s = vv;
          linha[colIdx(c.getAttribute("r"))] = s;
        });
        for(var i = 0; i < linha.length; i++) if(linha[i] == null) linha[i] = "";
        if(linha.some(function(x){ return String(x).trim() !== ""; })) rows.push(linha);
      });
      return rows;
    });
  }
  /* cabeçalhos do Siscomex mudam de nome entre telas: o sistema sugere as colunas e quem importa confirma */
  var CAMPOS_CCT = [
    ["ce", "CE Mercante / identificação", /ce.?mercante|numero do ce|^ce$|\bce\b|identificacao|conhecimento/],
    ["tipo", "Tipo do documento de saída", /tipo.*(documento|doc).*(saida|entrega)|tipo do documento|tipo doc/],
    ["doc", "Documento de saída (número)", /(documento|doc).*(saida|entrega)|numero.*(documento|doc)|^documento$|duimp|\bdi\b/],
    ["sit", "Situação", /situacao|status|desembaraco/],
    ["blq", "Bloqueio (opcional)", /bloqueio|bloqueada|retencao|impedimento/]
  ];
  function sugereColunas(cab){
    var m = {}, usadas = {};
    CAMPOS_CCT.forEach(function(c){
      for(var i = 0; i < cab.length; i++) if(!usadas[i] && c[2].test(sem(cab[i]))){ m[c[0]] = i; usadas[i] = 1; break; }
      if(m[c[0]] == null) m[c[0]] = -1;
    });
    return m;
  }
  function acharCabecalho(rows){   /* o cabeçalho pode vir depois de linhas de título do relatório */
    for(var i = 0; i < Math.min(rows.length, 15); i++) if(rows[i].some(function(c){ return /ce.?mercante|\bce\b|identificacao|conhecimento/.test(sem(c)); }) && rows[i].filter(function(c){ return String(c).trim(); }).length >= 2) return i;
    return 0;
  }
  function tipoDoc(s){ var t = sem(s); return /duimp/.test(t) ? "DUIMP" : /^di$|declaracao de importacao|\bdi\b/.test(t) ? "DI" : /dta|transito aduaneiro/.test(t) ? "DTA" : /\bdue\b|exportacao/.test(t) ? "DUE" : ""; }
  function docDeTexto(s){   /* "DUIMP 26BR0002482316-4", "DI 26/0789403-3", "DTA 123..." numa célula só */
    s = String(s || ""); var m;
    if((m = /\b(DTA|DUE)\b\D*([A-Z0-9\/.\-]{6,})/i.exec(s))) return {tipo:m[1].toUpperCase(), numero:m[2]};   /* a palavra vem primeiro: o número de uma DTA parece o de uma DI */
    if((m = /\b\d{2}BR\d{10}-?\d\b/i.exec(s))) return {tipo:"DUIMP", numero:m[0]};
    if((m = /\b\d{2}\/?\d{7}-?\d\b/.exec(s)) && !/\d{12,}/.test(s)) return {tipo:"DI", numero:m[0]};
    return {tipo:"", numero:s.trim()};
  }
  function statusDe(sit, blq, temColBlq){
    var s = sem(sit), b = sem(blq);
    if(/^(sim|s|1|true|ativo|bloquead)/.test(b) || /bloquead|retid|retenc|impedid/.test(s)) return "BLOQUEADO";
    if(/desembaracad|liberad|entregue|autorizad|apto|desbloquead/.test(s)) return "LIBERADO";
    return "PENDENTE";
  }
  function itensCct(rows, hdr, m){
    var out = [];
    for(var i = hdr + 1; i < rows.length; i++){
      var r = rows[i], bruto = m.ce >= 0 ? String(r[m.ce] == null ? "" : r[m.ce]).trim() : "", aviso = "";
      if(!bruto && !(m.doc >= 0 && r[m.doc])) continue;
      if(/e\+/i.test(bruto)){ aviso = "CE em notação científica (" + bruto + "): exporte a coluna como texto."; bruto = ""; }
      var ce = (bruto.match(/\d{14,15}/) || [dig(bruto)])[0] || "";
      var dtxt = m.doc >= 0 ? String(r[m.doc] == null ? "" : r[m.doc]).trim() : "", tp = m.tipo >= 0 ? tipoDoc(r[m.tipo]) : "", d = docDeTexto(dtxt);
      out.push({linha:i + 1, ce:ce, tipo_doc:tp || d.tipo, numero:d.numero, status:statusDe(m.sit >= 0 ? r[m.sit] : "", m.blq >= 0 ? r[m.blq] : "", m.blq >= 0), sit_original:m.sit >= 0 ? String(r[m.sit] || "") : "", aviso:aviso});
    }
    return out;
  }

  /* ---------------------------------------------------------------- 3) NF-e / CT-e */
  function candidatos(texto, excluir){
    var out = [], vistos = {}, add = function(t, v){ var k = t + v; if(!vistos[k]){ vistos[k] = 1; out.push({tipo:t, valor:v}); } };
    (texto.match(/\b\d{2}BR\d{10,12}(?:-\d)?\b/ig) || []).forEach(function(v){ add("DUIMP", v.toUpperCase()); });
    (texto.match(/\b\d{2}\/\d{7}-\d\b/g) || []).forEach(function(v){ add("DI", v); });
    (texto.match(/\b0?\d{14}\b/g) || []).forEach(function(v){ if(excluir.indexOf(dig(v)) < 0) add("CE", ceNorm(v)); });   /* CNPJ também tem 14 dígitos: o do emitente/destinatário não conta */
    return out;
  }
  function parseFiscal(doc, arquivo){
    var inf = desc(doc, "infNFe"), cte = desc(doc, "infCte"), d;
    if(inf){
      var ide = filho(inf, "ide"), emit = filho(inf, "emit"), dest = filho(inf, "dest"), tot = caminho(inf, ["total", "ICMSTot"]), tr = filho(inf, "transp");
      var chave = dig(inf.getAttribute("Id")) || dig(val(doc, "chNFe")), dets = filhos(inf, "det"), ncms = [], cfops = [];
      dets.forEach(function(x){ var pr = filho(x, "prod"), n = dig(val(pr, "NCM")), c = dig(val(pr, "CFOP")); if(n && ncms.indexOf(n) < 0) ncms.push(n); if(c) cfops.push(c); });
      var pesoB = filhos(tr, "vol").reduce(function(s, v){ return s + num(val(v, "pesoB")); }, 0), veic = filho(tr, "veicTransp");
      var infCpl = val(filho(inf, "infAdic"), "infCpl") + " " + filhos(filho(inf, "infAdic"), "obsCont").map(function(o){ return txt(o); }).join(" ");
      var ec = dig(val(emit, ["CNPJ", "CPF"])), dc = dig(val(dest, ["CNPJ", "CPF"]));
      d = {tipo:"NF-e", chave:chave, numero:val(ide, "nNF"), emit_cnpj:ec, emit_nome:val(emit, "xNome"), dest_cnpj:dc, dest_nome:val(dest, "xNome"), valor:num(val(tot, "vNF")), ncms:ncms, ncm1:ncms[0] || "",
        peso_kg:pesoB, transp_nome:val(caminho(tr, ["transporta"]), "xNome"), placa:String(val(veic, "placa")).toUpperCase().replace(/[^A-Z0-9]/g, ""), uf_placa:val(veic, "UF"),
        reboques:filhos(tr, "reboque").map(function(r){ return String(val(r, "placa")).toUpperCase().replace(/[^A-Z0-9]/g, ""); }).filter(Boolean),
        cfopTipo:cfops.length && cfops.every(function(c){ return c[0] === "7"; }) ? "exportacao" : cfops.some(function(c){ return c[0] === "3"; }) ? "importacao" : "nacional", infCpl:infCpl.trim()};
      d.candidatos = candidatos(infCpl, [ec, dc]);
    } else if(cte){
      var ide2 = filho(cte, "ide"), em = filho(cte, "emit"), de = filho(cte, "dest"), ic = filho(cte, "infCTeNorm"), carga = filho(ic || cte, "infCarga"), obs = val(filho(cte, "compl"), "xObs");
      var peso = filhos(carga, "infQ").reduce(function(s, q){ return s + (/kg|01/i.test(val(q, "cUnid") + " " + val(q, "tpMed")) || /peso/i.test(val(q, "tpMed")) ? num(val(q, "qCarga")) : 0); }, 0);
      var ec2 = dig(val(em, ["CNPJ", "CPF"])), dc2 = dig(val(de, ["CNPJ", "CPF"]));
      d = {tipo:"CT-e", chave:dig(cte.getAttribute("Id")) || dig(val(doc, "chCTe")), numero:val(ide2, "nCT"), emit_cnpj:ec2, emit_nome:val(em, "xNome"), dest_cnpj:dc2, dest_nome:val(de, "xNome"), valor:num(val(filho(cte, "vPrest"), "vTPrest")),
        ncms:[], ncm1:"", peso_kg:peso, transp_nome:val(em, "xNome"), placa:String(val(desc(cte, "veic"), "placa") || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), uf_placa:"", reboques:[], cfopTipo:"", infCpl:obs};
      d.candidatos = candidatos(obs, [ec2, dc2]);
    } else throw new Error("O arquivo " + arquivo + " não é uma NF-e nem um CT-e.");
    d.arquivo = arquivo; d.criarLote = false; d.criarPregate = false;
    if(dig(d.chave).length !== 44) throw new Error("A chave de acesso de " + arquivo + " não tem 44 dígitos.");
    return d;
  }

  /* ---------------------------------------------------------------- tela */
  var S = null;   /* importação em andamento: {cfg, dados, d (janela), sim, req} */
  function chip(acao){ var m = {novo:["ok", "Novo"], atualiza:["", "Atualiza"], sem_mudanca:["off", "Igual"], ignorado:["warn", "Ignorado"]}[acao] || ["", acao]; return '<span class="cd-chip ' + m[0] + '">' + m[1] + '</span>'; }
  function tabela(sim){
    var L = sim.linhas || [], max = 1000;
    if(!L.length) return '<div class="cd-vazio"><b>Nada para mostrar</b></div>';
    return '<table class="cd-tbl idoc-tb"><thead><tr><th>Item</th><th>O que vai acontecer</th><th>Detalhe</th></tr></thead><tbody>' + L.slice(0, max).map(function(l, i){
      return '<tr data-ln' + linhaOculta(i) + '><td class="nm">' + E(l.ref) + '</td><td data-l="Ação">' + chip(l.acao) + '</td><td data-l="Detalhe">' + E(l.detalhe) +
        (l.mudancas || []).map(function(m){ return '<small class="idoc-mu">' + E(m) + '</small>'; }).join("") +
        (l.avisos || []).map(function(a){ return '<small class="idoc-av">⚠ ' + E(a) + '</small>'; }).join("") + '</td></tr>';
    }).join("") + '</tbody></table>' + maisLinhas(Math.min(L.length, max)) + (L.length > max ? '<p class="cd-note">Mostrando ' + max + ' de ' + L.length + ' linhas.</p>' : "");
  }
  function resumoHtml(r){ return '<p class="idoc-res"><b>' + r.novos + '</b> novos · <b>' + r.atualizados + '</b> atualizados · ' + r.semMudanca + ' sem mudança · ' + r.ignorados + ' ignorados</p>'; }

  /* EDIÇÃO ANTES DE SALVAR: toda linha lida vira uma linha editável (e pode ser tirada da importação). O que for editado vai na simulação,
     o servidor revalida (CE, documento, trava aduaneira...) e a tabela de baixo mostra o resultado já corrigido. */
  var SN_ = ["", "Sim", "Não"], NAT_ = ["", "Importação", "Exportação", "Cabotagem", "Carga nacional"], ST_ = ["LIBERADO", "BLOQUEADO", "PENDENTE"], TD_ = ["", "DUIMP", "DI", "DTA", "DUE"];
  var COLS_SDP = [{k:"ce", r:"CE Mercante"}, {k:"peso", r:"Peso (t)", n:1}, {k:"cod", r:"Código da carga"}, {k:"natureza", r:"Natureza", o:NAT_, auto:1}, {k:"requer", r:"Exige desembaraço", o:SN_, auto:1}];
  var COLS_CCT = [{k:"ce", r:"CE Mercante"}, {k:"tipo_doc", r:"Tipo", o:TD_}, {k:"numero", r:"Documento de saída"}, {k:"status", r:"Situação", o:ST_}];
  var COLS_NF = [{k:"placa", r:"Placa"}, {k:"transp_nome", r:"Transportadora"}, {k:"peso_kg", r:"Peso bruto (kg)", n:1}, {k:"ncm1", r:"NCM"}, {k:"vinculo_txt", r:"DUIMP · DI · CE do lote"}];
  function edHtml(itens, cols, rotulo, max){
    max = max || 500;
    return '<div class="idoc-ed"><table class="cd-tbl idoc-tb"><thead><tr><th>Importar</th>' + cols.map(function(c){ return '<th>' + E(c.r) + '</th>'; }).join("") + '</tr></thead><tbody>' + itens.slice(0, max).map(function(it, i){
      return '<tr data-ln' + linhaOculta(i) + '><td class="nm"><label class="idoc-inc"><input type="checkbox" data-ed data-i="' + i + '" data-k="_inc"' + (it._inc === false ? "" : " checked") + '> ' + E(rotulo ? rotulo(it, i) : "") + '</label></td>' + cols.map(function(c){
        var v = it[c.k] == null ? "" : it[c.k];
        if(c.o) return '<td data-l="' + E(c.r) + '"><select data-ed data-i="' + i + '" data-k="' + c.k + '">' + c.o.map(function(o){ return '<option value="' + E(o) + '"' + (o === v ? " selected" : "") + '>' + E(o || (c.auto ? "(automático)" : "—")) + '</option>'; }).join("") + '</select></td>';
        return '<td data-l="' + E(c.r) + '"><input data-ed data-i="' + i + '" data-k="' + c.k + '"' + (c.n ? ' data-num inputmode="decimal"' : "") + ' value="' + E(c.n ? (v === "" ? "" : String(v).replace(".", ",")) : v) + '" autocomplete="off"></td>';
      }).join("") + '</tr>';
    }).join("") + '</tbody></table>' + maisLinhas(Math.min(itens.length, max)) + (itens.length > max ? '<p class="cd-note">Mostrando ' + max + ' de ' + itens.length + ' linhas para editar (as demais entram como lidas).</p>' : "") + '</div>';
  }
  function edLiga(e){
    var t = e.target; if(!S || !t.hasAttribute || !t.hasAttribute("data-ed")) return;
    var it = S.itens[+t.getAttribute("data-i")], k = t.getAttribute("data-k"); if(!it) return;
    it[k] = t.type === "checkbox" ? t.checked : t.hasAttribute("data-num") ? num(t.value) : t.value.trim();
    if(k === "_inc") it._inc = t.checked;
    simula();
  }
  function ativos(l){ return l.filter(function(x){ return x._inc !== false; }); }
  function carga(payloadExtra){ return Object.assign({acao:"importar_documentos", tipo:S.cfg.tipo}, payloadExtra); }
  function payload(){
    var d = S.dados, g = function(id){ var e = S.d.querySelector("#" + id); return e ? e.value.trim() : ""; };
    if(S.cfg.tipo === "sdp") return {cargas:ativos(d.cargas).map(function(c){ return {ce:c.ce, sentido:c.sentido, nav:c.nav, cod:dig(c.cod), peso:c.peso, natureza:c.natureza, requer:c.requer}; }), atrac:d.atracacao.numero, imo:d.atracacao.imo, embarcacao:g("idoc-emb"), viagem:g("idoc-vg")};
    if(S.cfg.tipo === "cct") return {itens:ativos(d.itens)};
    var lib = S.d.querySelector("#idoc-lib"), modo = S.d.querySelector('input[name="idoc-modo"]:checked');
    var docs = ativos(d.docs).map(function(x){ var c = Object.assign({}, x); if(x.vinculo_txt !== x.vinculo_ini){ c.candidatos = candidatos(x.vinculo_txt, []); if(!c.candidatos.length && dig(x.vinculo_txt)) c.candidatos = [{tipo:"CE", valor:ceNorm(x.vinculo_txt)}]; } return c; });
    return {docs:docs, liberarSemExigencia:!!(lib && lib.checked), pregate:{modo:modo ? modo.value : "embarcacao", instalacao:g("idoc-inst")}};
  }
  var tmr = null;
  function simula(){
    clearTimeout(tmr); tmr = setTimeout(function(){
      var n = ++S.req, btn = S.d.querySelector("#idoc-ok"), alvo = S.d.querySelector("#idoc-sim");
      btn.disabled = true; alvo.innerHTML = '<p class="cd-note">Conferindo com o cadastro…</p>';
      post(carga(Object.assign(payload(), {confirmar:false}))).then(function(r){
        if(!S || n !== S.req) return; S.sim = r;
        alvo.innerHTML = resumoHtml(r.resumo) + tabela(r);
        if(S.cfg.tipo === "sdp" && r.lineup) lineupInfo(r.lineup);
        btn.disabled = !(r.resumo.novos + r.resumo.atualizados);
      }, function(e){ if(S && n === S.req){ alvo.innerHTML = ""; say("idoc-m", e.message, true); } });
    }, 250);
  }
  function lineupInfo(l){
    var el = S.d.querySelector("#idoc-lu"); if(!el) return;
    var A = S.dados.atracacao;
    if(!l.achou){ el.innerHTML = '<p class="cd-note">Nenhuma embarcação das Operações de Cais tem o IMO ' + E(A.imo || "—") + ': escolha a embarcação abaixo.</p>'; return; }
    var dif = A.berco && l.cais && String(A.berco).replace(/^0+/, "") !== String(l.cais).replace(/^0+/, "");
    el.innerHTML = '<p class="cd-note">Operações de Cais: <b>' + E(l.navio) + '</b> (IMO ' + E(A.imo) + ')' + (l.situacao ? ' · ' + E(l.situacao) : "") + (dif ? ' · <span class="idoc-av">berço do arquivo (' + E(A.berco) + ') difere das Operações de Cais (' + E(l.cais) + '): confira a atracação</span>' : "") + '</p>';
    var sel = S.d.querySelector("#idoc-emb"); if(sel && !sel.value){ Array.prototype.forEach.call(sel.options, function(o){ if(sem(o.value) === sem(l.navio)) sel.value = o.value; }); }
  }
  function confirmar(){
    var btn = S.d.querySelector("#idoc-ok");
    if(S.cfg.tipo === "sdp"){ var p = payload(); if(!p.embarcacao) return say("idoc-m", "Escolha a embarcação.", true); if(!p.viagem) return say("idoc-m", "Informe a viagem (ex.: 281/26).", true); }
    btn.disabled = true; say("idoc-m", "Gravando…");
    post(carga(Object.assign(payload(), {confirmar:true}))).then(function(r){
      var pg = (r.pregates || []).map(function(x){ return '<li>' + (x.ok ? '✔ Pré-Gate criado: ' : '✖ Pré-Gate NÃO criado: ') + E(x.placa) + (x.ok ? "" : " — " + E(x.erro)) + '</li>'; }).join("");
      S.d.querySelector("#idoc-corpo").innerHTML = '<h3>Importação concluída</h3>' + resumoHtml(r.resumo) + (pg ? '<ul class="idoc-pg">' + pg + '</ul>' : "") + tabela(r) + '<div class="btns"><button type="button" class="btn pri" data-x>Fechar</button></div>';
      toast(r.resumo.novos + " novos, " + r.resumo.atualizados + " atualizados.");
    }, function(e){ btn.disabled = false; say("idoc-m", e.message, true); });
  }
  function abrirConferencia(cfg, dados, extraHtml, aposAbrir){
    var corpo = '<div id="idoc-corpo"><h2>' + E(cfg.nome) + '</h2>' + extraHtml + '<div id="idoc-sim"></div><div class="msg" id="idoc-m"></div>' +
      '<div class="btns"><button type="button" class="btn" data-x>Cancelar</button><button type="button" class="btn pri" id="idoc-ok" disabled>Confirmar importação</button></div></div>';
    S = {cfg:cfg, dados:dados, itens:dados.cargas || dados.itens || dados.docs || [], req:0, sim:null}; S.d = dlg(corpo, true);
    S.d.addEventListener("input", edLiga); S.d.addEventListener("change", edLiga);
    S.d.addEventListener("close", function(){ S = null; });
    S.d.querySelector("#idoc-ok").onclick = confirmar;
    S.d.addEventListener("input", function(e){ if(e.target.closest("[data-sim]")) simula(); });
    S.d.addEventListener("change", function(e){ if(e.target.closest("[data-sim]")) simula(); });
    if(aposAbrir) aposAbrir(S.d);
    simula();
  }
  function avisosHtml(L){ L = L.filter(Boolean); return L.length ? '<ul class="idoc-lw">' + L.map(function(x){ return '<li>⚠ ' + E(x) + '</li>'; }).join("") + '</ul>' : ""; }

  /* --- SDP --- */
  function abrirSdp(arq){
    return Promise.all([lerBuffer(arq), null, typeof NCM !== "undefined" && NCM.carregar ? NCM.carregar().catch(function(){}) : null, post({acao:"cad_lista", ent:"duimps"})]).then(function(r){
      var s = parseSdp(xmlDe(decodifica(r[0]))), A = s.atracacao, avisos = [];
      s.cargas.forEach(function(c){ c.ncm_txt = ncmTexto(c.cod); });
      if(s.semCe) avisos.push(s.semCe + " carga(s) sem CE Mercante foram ignoradas.");
      var semNcm = s.cargas.filter(function(c){ return c.cod && typeof NCM !== "undefined" && NCM.pronto && NCM.pronto() && !c.ncm_txt; }).length; if(semNcm) avisos.push(semNcm + " carga(s) com código que não está em data/ncm.json.");
      var nav = (r[3].def || {}).naviosSdp || (((r[3].def || {}).cols || []).filter(function(c){ return c.k === "embarcacao"; })[0] || {}).op || [];
      var tot = s.cargas.reduce(function(x, c){ return x + c.peso; }, 0), desc = {}; s.cargas.forEach(function(c){ if(c.ncm_txt) desc[c.cod] = c.ncm_txt; });
      var html = '<p class="idoc-lead">Atracação <b>' + E(A.numero) + '</b> · IMO <b>' + E(A.imo || "—") + '</b> · berço <b>' + E(A.berco || "—") + '</b><br>' +
        'Chegada ' + E(dhBr(A.chegada) || "—") + ' · Atracação ' + E(dhBr(A.atracacao) || "—") + ' · Operação ' + E(dhBr(A.inicioOp) || "—") + ' a ' + E(dhBr(A.terminoOp) || "—") + ' · Desatracação ' + E(dhBr(A.desatracacao) || "—") + '<br>' +
        '<b>' + s.cargas.length + '</b> cargas · <b>' + t3(tot) + ' t</b> </p><div id="idoc-lu"></div>' + avisosHtml(avisos) +
        (Object.keys(desc).length ? '<details class="idoc-det"><summary>Códigos de carga reconhecidos</summary>' + Object.keys(desc).map(function(k){ return '<div><b>' + E(k) + '</b> ' + E(desc[k]) + '</div>'; }).join("") + '</details>' : "") +
        '<h3 class="idoc-h">Confira e corrija os lotes</h3>' + edHtml(s.cargas, COLS_SDP, function(c){ return c.ncm_txt ? c.ncm_txt.slice(0, 40) : ""; }) +
        '<div class="fg" data-sim><label><span>Embarcação (Operações de Cais) *</span><select id="idoc-emb"><option value="">— escolha —</option>' + nav.map(function(n){ return '<option>' + E(n) + '</option>'; }).join("") + '</select></label>' +
        '<label><span>Viagem *</span><input id="idoc-vg" maxlength="20" placeholder="ex.: 281/26" autocomplete="off" value="' + E((A.viagem || A.numero || "").slice(0, 20)) + '"></label></div>' +
        '<p class="cd-note">Viagem: vem preenchida com o nº da viagem do arquivo ou, se não houver, com o nº da atracação da ANTAQ (já existe antes de atracar). Pode trocar. Depois que o lote tiver entrada de veículo, a viagem não muda mais.</p>' +
        '';
      abrirConferencia(TIPOS["imp-sdp"], s, html);
    });
  }

  /* --- CCT --- */
  function abrirCct(arq){
    var ext = (arq.name.split(".").pop() || "").toLowerCase();
    return lerBuffer(arq).then(function(buf){ return ext === "xlsx" ? lerXlsx(buf) : parseCsv(decodifica(buf)); }).then(function(rows){
      if(rows.length < 2) throw new Error("A planilha está vazia.");
      var hdr = acharCabecalho(rows), cab = rows[hdr].map(function(c){ return String(c).trim(); }), m = sugereColunas(cab), dados = {rows:rows, hdr:hdr, m:m, itens:[]};
      var sels = CAMPOS_CCT.map(function(c){ return '<label><span>' + E(c[1]) + '</span><select data-col="' + c[0] + '" data-sim><option value="-1">— não tem —</option>' + cab.map(function(h, i){ return '<option value="' + i + '"' + (m[c[0]] === i ? " selected" : "") + '>' + E(h || "(coluna " + (i + 1) + ")") + '</option>'; }).join("") + '</select></label>'; }).join("");
      var html = '<p class="idoc-lead"><b>' + (rows.length - hdr - 1) + '</b> linhas em <b>' + E(arq.name) + '</b>. Confira se o sistema entendeu as colunas:</p><div class="fg">' + sels + '</div>' +
        '<div id="idoc-av"></div><h3 class="idoc-h">Confira e corrija as linhas</h3><div id="idoc-edw"></div>';
      var refaz = function(d){
        Array.prototype.forEach.call(d.querySelectorAll("[data-col]"), function(s){ dados.m[s.getAttribute("data-col")] = +s.value; });
        dados.itens = itensCct(dados.rows, dados.hdr, dados.m);
        var av = []; if(dados.m.ce < 0) av.push("Escolha a coluna do CE Mercante."); var sc = dados.itens.filter(function(i){ return i.aviso; }).length; if(sc) av.push(sc + " linha(s) com CE em notação científica (precisa exportar como texto).");
        d.querySelector("#idoc-av").innerHTML = avisosHtml(av); S.itens = dados.itens; d.querySelector("#idoc-edw").innerHTML = edHtml(dados.itens, COLS_CCT, function(i){ return "linha " + i.linha; });
      };
      abrirConferencia(TIPOS["imp-cct"], dados, html, function(d){ refaz(d); d.addEventListener("change", function(e){ if(e.target.hasAttribute("data-col")) refaz(d); }, true); });
      dados.itens = itensCct(dados.rows, dados.hdr, dados.m);
      simula();
    });
  }

  /* --- NF-e / CT-e --- */
  function abrirFiscal(arqs){
    return Promise.all([Promise.all(arqs.map(function(a){ return lerBuffer(a).then(function(b){ try { return {d:parseFiscal(xmlDe(decodifica(b)), a.name)}; } catch(e){ return {erro:a.name + ": " + e.message}; } }); })), post({acao:"cad_lista", ent:"movimentos"})]).then(function(r){
      var docs = r[0].filter(function(x){ return x.d; }).map(function(x){ return x.d; }), erros = r[0].filter(function(x){ return x.erro; }).map(function(x){ return x.erro; });
      if(!docs.length) throw new Error(erros.join(" ") || "Nenhum XML válido.");
      docs.forEach(function(d){ d.vinculo_txt = d.vinculo_ini = d.candidatos.slice(0, 3).map(function(c){ return c.valor; }).join(" "); });
      var inst = (((r[1].def || {}).instalacoes || {}).porto || []).map(function(x){ return x.n; });
      var html = '<p class="idoc-lead"><b>' + docs.length + '</b> documento(s) lido(s).</p>' + avisosHtml(erros) +
        '<h3 class="idoc-h">Confira e corrija os documentos</h3>' + edHtml(docs, COLS_NF, function(d){ return d.tipo + " " + (d.numero || "") + " · " + (d.emit_nome || "").slice(0, 30); }) +
        '<div class="idoc-ck">' + docs.map(function(d, i){ return '<label class="idoc-rd"><input type="checkbox" data-ed data-i="' + i + '" data-k="criarLote"' + (d.tipo !== "NF-e" ? " disabled" : "") + '> Criar lote para ' + E(d.tipo + " " + (d.numero || "")) + ' se não houver lote</label><label class="idoc-rd"><input type="checkbox" data-ed data-i="' + i + '" data-k="criarPregate"' + (d.placa ? "" : " disabled") + '> Agendar no Pré-Gate a placa ' + E(d.placa || "(sem placa)") + '</label>'; }).join("") + '</div>' +
        '<div class="fg" data-sim><label class="w"><span>Agendamento no Pré-Gate (para as notas marcadas)</span></label>' +
        '<label class="idoc-rd"><input type="radio" name="idoc-modo" value="embarcacao" checked> Descarga da embarcação (destino Embarcação)</label>' +
        '<label class="idoc-rd"><input type="radio" name="idoc-modo" value="instalacao"> Retirada em instalação portuária</label>' +
        '<label><span>Instalação (só para retirada)</span><select id="idoc-inst"><option value="">—</option>' + inst.map(function(n){ return '<option>' + E(n) + '</option>'; }).join("") + '</select></label>' +
        '<label class="idoc-rd w"><input type="checkbox" id="idoc-lib"> Liberar automaticamente os lotes criados por nota (carga nacional) quando cliente e produto forem identificados</label></div>' +
        '<p class="cd-note">“Criar lote” só vale para nota sem lote encontrado e que não seja de exportação/importação: carga nacional e cabotagem não exigem DUIMP/DI. O lote vinculado precisa estar liberado pelo coordenador para o Pré-Gate aceitar.</p>';
      abrirConferencia(TIPOS["imp-nfe"], {docs:docs}, html);
    });
  }

  /* --- pasta de rede (Edge/Chrome): o navegador só lê a pasta que a pessoa escolher; nada é gravado nela --- */
  var PASTAS = {};   /* pasta escolhida em cada importação; vale até fechar ou recarregar a página */
  function varrer(dir, exts, pre, nivel, achados){
    var it = dir.values();
    function prox(){
      return it.next().then(function(x){
        if(x.done || achados.length >= 2000) return achados;
        var h = x.value;
        if(h.kind === "directory") return (nivel < 2 ? varrer(h, exts, pre + h.name + "/", nivel + 1, achados) : Promise.resolve()).then(prox);
        if(exts.indexOf("." + h.name.split(".").pop().toLowerCase()) < 0) return prox();
        return h.getFile().then(function(f){ achados.push({nome:pre + f.name, f:f}); }, function(){}).then(prox);
      });
    }
    return prox();
  }
  function listarPasta(cfg, host, abrir){
    var alvo = host.querySelector("#idoc-lista"), exts = cfg.accept.split(",").filter(function(e){ return e.charAt(0) === "."; });
    say("idoc-t", "Lendo a pasta…");
    varrer(PASTAS[cfg.tipo], exts, "", 0, []).then(function(L){
      say("idoc-t", L.length ? "" : "Nenhum arquivo " + exts.join(", ") + " nesta pasta.", !L.length);
      L.sort(function(a, b){ return b.f.lastModified - a.f.lastModified; });
      var max = 30;
      alvo.innerHTML = !L.length ? "" : '<p class="cd-note">Pasta <b>' + E(PASTAS[cfg.tipo].name) + '</b>: ' + Math.min(L.length, max) + ' de ' + L.length + ' arquivo(s), mais recentes primeiro.</p><table class="cd-tbl idoc-tb"><tbody>' +
        L.slice(0, max).map(function(x, i){ return '<tr><td class="nm">' + E(x.nome) + '</td><td>' + E(new Date(x.f.lastModified).toLocaleString("pt-BR")) + '</td><td><button type="button" class="btn" data-arq="' + i + '">Abrir</button></td></tr>'; }).join("") + '</tbody></table>';
      alvo.onclick = function(e){ var b = e.target.closest("[data-arq]"); if(b) abrir([L[+b.getAttribute("data-arq")].f]); };
    }).catch(function(e){ say("idoc-t", "Não consegui ler a pasta: " + e.message, true); });
  }

  /* --- ponto de entrada (item do menu EDI) --- */
  function tela(id, host, setTitulo){
    var cfg = TIPOS[id]; if(!cfg) return;
    setTitulo(cfg.nome);
    var comPasta = !cfg.multi && !!window.showDirectoryPicker;
    host.innerHTML = '<div class="idoc"><label class="idoc-f"><span>Arquivo' + (cfg.multi ? "s" : "") + '</span><input type="file" id="idoc-f" accept="' + cfg.accept + '"' + (cfg.multi ? " multiple" : "") + '></label>' +
      (comPasta ? '<p><button type="button" class="btn" id="idoc-pasta">Escolher pasta</button> <button type="button" class="btn" id="idoc-atu">Atualizar lista</button></p><div id="idoc-lista"></div>' : "") + '<div class="msg" id="idoc-t"></div></div>';
    function abrir(fs, inp){
      say("idoc-t", "Lendo o arquivo…");
      var p = cfg.tipo === "sdp" ? abrirSdp(fs[0]) : cfg.tipo === "cct" ? abrirCct(fs[0]) : abrirFiscal(fs);
      p.then(function(){ say("idoc-t", ""); if(inp) inp.value = ""; }, function(e){ say("idoc-t", e.message, true); if(inp) inp.value = ""; });
    }
    $("idoc-f").onchange = function(){ var fs = Array.prototype.slice.call(this.files || []); if(fs.length) abrir(fs, this); };
    if(!comPasta) return;
    function escolher(){
      window.showDirectoryPicker({id:"dockport-" + cfg.tipo}).then(function(h){ PASTAS[cfg.tipo] = h; listarPasta(cfg, host, abrir); },
        function(e){ if(e.name !== "AbortError") say("idoc-t", "Não consegui abrir a pasta: " + e.message, true); });
    }
    $("idoc-pasta").onclick = escolher;
    $("idoc-atu").onclick = function(){ if(PASTAS[cfg.tipo]) listarPasta(cfg, host, abrir); else escolher(); };
    if(PASTAS[cfg.tipo]) listarPasta(cfg, host, abrir);
  }
  var api = {tela:tela, pode:function(){ return !!(typeof EDIT !== "undefined" && (EDIT.admin || (EDIT.etapas || []).indexOf("coordenador") >= 0)); },
    _t:{ceNorm:ceNorm, num:num, parseSdp:parseSdp, parseFiscal:parseFiscal, parseCsv:parseCsv, lerXlsx:lerXlsx, sugereColunas:sugereColunas, acharCabecalho:acharCabecalho, itensCct:itensCct, statusDe:statusDe, docDeTexto:docDeTexto, tipoDoc:tipoDoc, candidatos:candidatos, decodifica:decodifica, xmlDe:xmlDe}};
  if(typeof module !== "undefined" && module.exports) module.exports = api;
  return api;
})();
;
