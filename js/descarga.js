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
      el.querySelector("[data-ds-abrir]").onclick = function(){ if(fechar && fechar() === false) return; SIS.descarga(navio); };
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
    var cab = [["Navio", o.navio], ["Viagem", o.viagem], ["OS Nº", os], ["CBO Atracação", o.s && o.s.cbo]].map(function(p){ return kpi(p[0], esc(p[1] || "—")); }).join("");
    var th = function(a){ return '<thead><tr>' + a.map(function(x){ return '<th>' + x + '</th>'; }).join("") + '</tr></thead>'; };
    var vazio = function(c){ return '<tr><td colspan="' + c + '">Nenhum lote de descarga nesta escala.</td></tr>'; };
    var conh = lotes.map(function(d){
      var v = navDoLote(d, o.s);
      return '<tr data-lt="' + esc(d.nome) + '"' + (lote === d.nome ? ' class="on"' : "") + '><td class="nm">' + esc(d.lote_num || "—") + '</td><td>' + esc(d.bl || "—") + '</td><td>' + esc(d.nome) + '</td><td>' + esc(d.cliente || "—") + '</td><td>' + num(d.fob, 2) + '</td><td>' + num((Number(d.qtd) || 0) * 1000, 2) + '</td><td>' +
        (d.vol_qtd ? num(d.vol_qtd) : "—") + (d.embalagem ? " (" + esc(String(d.embalagem).toUpperCase()) + ")" : "") + '</td><td>' + esc(((NAV[v] || "") + " " + String(d.modal || "").toUpperCase()).trim() || "—") + '</td></tr>';
    }).join("") || vazio(8);
    var itens = lotes.map(function(d){
      var mov = soma(feito(M.itens, d.nome)) * 1000, atual = d.emb_verif || "", ops = opEmb();
      if(atual && ops.indexOf(atual) < 0) ops = [atual].concat(ops);
      var sel = LJ.podeEditar ? '<select data-ev="' + esc(d.id) + '" aria-label="Embalagem verificada do lote ' + esc(d.lote_num || d.nome) + '"><option value="">—</option>' + ops.map(function(e){ return '<option value="' + esc(e) + '"' + (e === atual ? " selected" : "") + '>' + esc(e) + '</option>'; }).join("") + '</select>' : esc(atual || "—");
      return '<tr><td class="nm">' + esc(d.os || "—") + '</td><td>' + esc(d.lote_num || "—") + '</td><td>' + esc(d.bl || "—") + '</td><td>1</td><td>' + esc(d.produto || "—") + '</td><td>' + num(mov) + '</td><td>' + sel + '</td><td>' + esc(d.di || "—") + '</td></tr>';
    }).join("") || vazio(8);
    return '<div class="ds-kpi ds-escala">' + cab + '</div>' +
      '<h3>Conhecimentos</h3><div class="mv-scroll ds-sc"><table class="cd-tbl ds-conh">' + th(["Lote nº / ID", "BL / CTAC", "CE", "Consignatário", "Valor FOB (US$)", "Peso Bruto (kg)", "Itens do Conhecimento", "Operação"]) + '<tbody>' + conh + '</tbody></table></div>' +
      '<h3>Itens da descarga</h3><div class="mv-scroll ds-sc"><table class="cd-tbl ds-itens">' + th(["OS nº", "Lote nº", "Conhecimento (BL)", "Item", "Tipo de Mercadoria", "Quantidade Movimentada (kg)", "Embalagem Verificada", "Documento de Saída Antecipado"]) + '<tbody>' + itens + '</tbody></table></div>';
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
      return '<button type="button" class="ds-chip' + (o.k === sel ? " on" : "") + '" data-k="' + esc(o.k) + '" aria-pressed="' + (o.k === sel) + '"><i class="ds-pt ds-' + o.grupo.charAt(0).toLowerCase() + '" aria-hidden="true"></i><b>' + esc(o.rot) + '</b><small>' + (o.grupo === "Outras com lotes" ? "Fora do Line-up" : o.grupo.slice(0, -1)) + (pv ? " · ↓ " + t(pv) : "") + '</small></button>';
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
      var pode = o.atracada && M.podeEditar && d.sit === "Liberada" && q - x > 0;
      var linha = [f ? "Direto para fora: " + t(f) : "", a.tem ? "Para o armazém: " + t(a.ent) : "", a.ret ? "Retirado: " + t(a.ret) : "", a.tem ? "Em armazém: <b>" + t(a.saldo) + "</b>" : ""].filter(Boolean).join(" · ");
      return '<div class="ds-lote' + (lote === d.nome ? " on" : "") + '" data-ce="' + esc(d.nome) + '">' +
        '<div class="ds-top"><b>' + esc(d.bl ? "BL " + d.bl : "CE " + d.nome) + '</b>' + (d.di ? '<span>DI ' + esc(d.di) + '</span>' : "") + '<span>' + esc([d.cliente, d.produto].filter(Boolean).join(" · ") || "Sem cliente/mercadoria") + '</span>' +
        '<em>' + esc([d.modal, d.sit].filter(Boolean).join(" · ")) + '</em></div>' +
        '<div class="ds-bar"><i style="width:' + p.toFixed(1) + '%"></i></div>' +
        '<div class="ds-num"><span>' + t(x) + ' de ' + t(q) + ' · saldo <b>' + t(arred(q - x)) + '</b> · ' + v.length + ' viagens</span>' +
        (pEd ? '<button type="button" class="btn" data-ed="' + esc(d.id) + '">Editar</button>' : "") + (pode ? '<button type="button" class="btn pri" data-ent="' + esc(d.nome) + '">Registrar entrada</button>' : "") + '</div>' +
        (linha ? '<div class="ds-arm">' + linha + (a.saldo < 0 ? ' · <strong>retirada maior que a entrada, confira</strong>' : "") + '</div>' : "") + '</div>';
    }).join("");
    var movs = M.itens.filter(function(m){ return ls.some(function(d){ return (!lote || lote === d.nome) && (doNavio(m, d.nome) || (m.ce === d.nome && (entrou(m) || saiu(m)))); }) || (!lote && soltas.indexOf(m) >= 0); }).reverse();
    var prevD = o && o.s && typeof somaSent === "function" ? somaSent(o.s, "D") : 0, somaL = ls.reduce(function(s, d){ return s + (Number(d.qtd) || 0); }, 0);
    var avisoL = prevD > 0 && Math.abs(prevD - somaL) > 0.5 ? '<p class="cd-note">Os lotes somam <b>' + t(somaL) + '</b>, e a descarga prevista no Line-up é de <b>' + t(prevD) + '</b>. Confira se faltam lotes ou se a previsão precisa de ajuste.</p>' : "";

    var corpo;
    if(!o){
      corpo = '<div class="cd-vazio"><b>' + (foco ? "Esta embarcação não tem descarga programada" : "Nenhuma embarcação escolhida") + '</b>' + (foco ? "Cadastre um lote aqui ou informe um produto de <b>descarga</b> na aba Operação da embarcação." : "Abra a operação de descarga pelo botão <b>Descarga</b> do cartão da embarcação, no Line-up.") + (pEd && foco ? '<div class="ds-acoes"><button type="button" class="btn pri" id="ds-novo">+ Novo lote</button></div>' : "") + '</div>';
    } else {
      var quem = '<div class="ds-quem"><b>' + esc(o.navio) + '</b><span>' + esc(o.grupo.toLowerCase().replace(/s$/, "")) + (o.s && o.s.cais ? " · berço " + esc(o.s.cais) : "") + (o.s && o.s.cbo ? " · CBO " + esc(o.s.cbo) : "") + (o.viagem ? " · viagem " + esc(o.viagem) : "") + '</span></div>';
      corpo = quem + (navExterna(o, ls) ? htmlExterna(o, ls) : "") + (o.atracada ? "" : '<p class="cd-note">Esta embarcação ainda não está atracada (' + esc(o.grupo.toLowerCase()) + '). Dá para cadastrar e importar os lotes agora; a descarga só começa quando ela atracar.</p>') +
        /* 1) manual */
        (o.s ? '<h3><span class="ds-n">1</span>Lançado manualmente <small>toneladas por produto, no Line-up</small></h3>' + htmlManual(o, o.atracada) : "") +
        /* 2) automático */
        '<h3><span class="ds-n">2</span>Lançado automaticamente <small>pesagens da Balança</small></h3>' +
        (soltas.length ? '<div class="ds-kpi">' + kpi("Descarga pesada (sem lote)", t(soma(pesadas.filter(function(m){ return !emb(m); })))) + kpi("Embarque pesado (sem lote)", t(soma(pesadas.filter(emb)))) + kpi("Viagens sem lote", pesadas.length) + '</div>' : '<p class="meta">Nenhuma pesagem sem lote. As pesagens de cada lote aparecem em <b>Importado</b>, logo abaixo.</p>') +
        /* 3) importado */
        '<h3><span class="ds-n">3</span>Importado <small>lotes ANTAQ / DUIMP</small></h3>' +
        (pEd ? '<div class="ds-acoes"><button type="button" class="btn pri" id="ds-novo">+ Novo lote</button></div><p class="meta">Para importar os lotes do arquivo da ANTAQ, use o menu <b>EDI › Importar Escala/Cargas</b>.</p>' : "") +
        (ls.length ? avisoL + '<div class="ds-kpi">' + kpi("Declarado", t(decl)) + kpi("Descarregado", t(desc) + (decl ? " (" + (desc / decl * 100).toFixed(1).replace(".", ",") + "%)" : "")) +
          kpi("Saldo", t(arred(decl - desc))) + kpi("Viagens", viagens) + kpi("Direto para fora", t(fora)) + kpi("Em armazém", t(arred(noArm))) + (retir ? kpi("Retirado do armazém", t(retir)) : "") + '</div>' + cards
          : '<p class="cd-note">Esta embarcação não tem lotes' + (pEd ? ': use “+ Novo lote” ou importe o arquivo da ANTAQ pelo menu EDI.' : ".") + '</p>') +
        '<h3>Movimentações da Balança' + (lote ? " do lote " + esc(lote) : "") + '</h3><div class="mv-scroll"><table class="cd-tbl"><thead><tr><th>Entrada nº</th><th>Placa</th><th>Lote</th><th>Rumo</th><th>Peso líquido</th><th>Pesado em</th></tr></thead><tbody>' +
        (movs.map(function(m){ return '<tr><td>' + esc(m.nome) + '</td><td>' + esc(m.placa) + '</td><td>' + esc(m.ce || "—") + '</td><td>' + rumo(m) + '</td><td>' + (Number(m.liquido) > 0 ? Number(m.liquido).toLocaleString("pt-BR") + " kg" : "Aguardando pesagem") + '</td><td>' + esc(m.pes2_em || "—") + '</td></tr>'; }).join("") ||
          '<tr><td colspan="6">Nenhuma movimentação.</td></tr>') + '</tbody></table></div>';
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
