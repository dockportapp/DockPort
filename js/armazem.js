/* Armazenagem: estoque por lote (vem dos documentos e pesagens), endereços, etiquetas e histórico */
window.ARM = (function(){
  var CSS = '<style>.arm-t{overflow:auto}.arm-t table{width:100%;border-collapse:collapse;font-size:13px}.arm-t th,.arm-t td{padding:6px 8px;border-bottom:1px solid #8884;text-align:left}.arm-b{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;align-items:center}.arm-b input,.arm-b select{width:auto;max-width:100%}.arm-e{min-width:92px;padding:8px;border:0;border-radius:6px;color:#fff;cursor:pointer}.arm-livre{background:#2e7d4f}.arm-parcial{background:#a86b00}.arm-ocupado{background:#2c5f9e}.arm-bloqueado{background:#a33}.arm-planta{overflow:auto;border:3px solid #8888;border-radius:8px;padding:10px;margin-bottom:14px}.arm-rua{display:flex;gap:4px;align-items:center}.arm-rua>b{min-width:36px}.arm-rua .arm-e{flex:none;min-width:64px}.arm-corredor{height:18px;margin:4px 0 4px 40px;border-top:1px dashed #8886;border-bottom:1px dashed #8886}.arm-img{position:relative;touch-action:pan-y;user-select:none}.arm-img img{display:block;width:100%}.arm-img .arm-e{position:absolute;min-width:0;padding:0;font-size:11px;overflow:hidden;opacity:.82;border:1px solid #fff}.arm-img.marcando{touch-action:none;cursor:crosshair}.arm .pg-cmds{grid-auto-flow:row;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));flex:1 1 100%}.arm .arm-b{background:#fff;color:#1d2b3a;padding:10px;border-radius:12px}.arm .arm-rolo .pg-tab{min-width:760px}.arm .pg-tab th,.arm .pg-tab td{padding:9px 10px;text-align:left}.arm .arm-planta,.arm [data-planta]{background:#fff;color:#1d2b3a;border-radius:12px}.arm [data-planta]{padding:8px}</style>';
  var el, tela_, J;
  function q(s){ return el.querySelector(s); }
  function n(v){ return (Number(v) || 0).toLocaleString("pt-BR", {maximumFractionDigits:3}); }
  function tab(cab, linhas){ return '<div class="pg-rolo arm-rolo"><table class="pg-tab"><thead><tr>' + cab.map(function(c){ return '<th>' + c + '</th>'; }).join("") + '</tr></thead><tbody>' + (linhas.join("") || '<tr><td colspan="' + cab.length + '">Nada para mostrar.</td></tr>') + '</tbody></table></div>'; }
  function tr(c){ return '<tr><td>' + c.join('</td><td>') + '</td></tr>'; }
  function lote(id){ return J.lotes.filter(function(l){ return l.id === id; })[0] || {}; }
  function ops(lista, v, t){ return lista.map(function(x){ return '<option value="' + esc(x[v]) + '">' + esc(t(x)) + '</option>'; }).join(""); }
  function enviar(b, ok){ b.acao = b.acao || "arm_lista"; return post(b).then(function(j){ J = j; desenha(); if(ok) toast(ok); }, function(e){ toast(e.message, true); }); }
  /* planta baixa vista de cima: cada linha é uma rua, cada quadro um bloco (somando os níveis), com o corredor entre as ruas */
  function planta(lista){
    var ruas = {}, cmp = function(a, b){ return a.localeCompare(b, "pt-BR", {numeric:true}); };
    lista.forEach(function(e){ var r = ruas[e.rua] = ruas[e.rua] || {}; (r[e.bloco] = r[e.bloco] || []).push(e); });
    return '<div class="arm-planta">' + Object.keys(ruas).sort(cmp).map(function(r){
      return '<div class="arm-rua"><b>' + esc(r) + '</b>' + Object.keys(ruas[r]).sort(cmp).map(function(b){
        var p = ruas[r][b], qtd = 0, cap = 0, usos = [];
        p.forEach(function(e){ qtd += e.qtd; if(e.status !== "bloqueado") cap += e.cap; if(e.uso !== "Normal" && usos.indexOf(e.uso) < 0) usos.push(e.uso); });
        var st = !cap ? "bloqueado" : !qtd ? "livre" : qtd < cap ? "parcial" : "ocupado";
        return '<button type="button" class="arm-e arm-' + st + '" data-pl="' + esc([p[0].area, r, b].join("|")) + '" title="' + st + '">' + esc(b) + '<br>' + qtd + "/" + cap + (usos.length ? '<br>' + esc(usos.join(", ")) : "") + '</button>';
      }).join("") + '</div>';
    }).join('<div class="arm-corredor"></div>') + '</div>';
  }
  /* gestor de armazéns: lista por local, conferência dos caminhões e lançamentos manuais */
  var LOCAL = "";
  function movimentos(){   /* pesagens (com o que o conferente informou) + lançamentos manuais */
    var conf = {}, L = [];
    (J.gestao || []).forEach(function(r){
      if(r[9]) conf[r[9]] = r;
      else L.push({area:r[2], entra:r[3] === "E", produto:r[4], cliente:r[5], t:Number(r[6]) || 0, un:Number(r[7]) || 0, emb:r[8], em:r[0], ref:"Manual · " + r[1], obs:r[10], ok:true});
    });
    (J.pesagens || []).forEach(function(p){
      var c = conf[p.id];
      L.push({id:p.id, area:c ? c[2] : p.area, entra:p.entra, produto:c ? c[4] : p.produto.toUpperCase(), cliente:p.cliente.toUpperCase(), t:p.kg / 1000, un:c ? Number(c[7]) || 0 : 0, emb:c ? c[8] : "", em:p.em, ref:p.placa + " · " + p.num, obs:c ? c[10] : "", ok:!!c, motorista:p.motorista});
    });
    return L;
  }
  function saldos(L){   /* por produto e cliente; unidades separadas por embalagem */
    var S = {};
    L.forEach(function(m){
      var k = m.produto + "|" + m.cliente, s = S[k] = S[k] || {produto:m.produto, cliente:m.cliente, t:0, un:{}}, sinal = m.entra ? 1 : -1;
      s.t += sinal * m.t; if(m.un) s.un[m.emb || "un"] = (s.un[m.emb || "un"] || 0) + sinal * m.un;
    });
    return Object.keys(S).map(function(k){ return S[k]; });
  }
  var qtdT = function(t){ return t < -0.0005 ? '<b style="color:#d33">' + n(t) + ' t</b>' : n(t) + ' t'; };
  var unid = function(u){ return Object.keys(u).map(function(k){ return n(u[k]) + " " + esc(k); }).join(", ") || "—"; };
  var botao = function(txt, g, v, pri){ return '<button type="button" class="btn' + (pri ? " pri" : "") + '" data-g="' + g + '" data-v="' + esc(v || "") + '">' + txt + '</button>'; };
  var linha = function(g, v, c){ return '<tr tabindex="0" style="cursor:pointer" data-g="' + g + '" data-v="' + esc(v) + '"><td>' + c.join('</td><td>') + '</td></tr>'; };
  function baixa(){   /* planta baixa do local aberto: imagem marcada ou ruas e blocos */
    var l = J.enderecos.filter(function(e){ return e.area === LOCAL; }), img = J.comPlanta && J.comPlanta.indexOf(LOCAL) >= 0;
    if(!img && !l.length && !EDIT.admin) return "";
    return '<h3>Planta baixa</h3>' + (img ? '<div data-planta="' + esc(LOCAL) + '">' + planta(l) + '</div>' : l.length ? planta(l) : '<p>Nenhuma posição criada.</p>') +
      (EDIT.admin ? '<p><a href="#" data-pos="' + esc(LOCAL) + '">Editar planta e posições</a></p>' : "") + '<div id="e-d"></div>';
  }
  function gestor(){
    var L = movimentos(), pend = L.filter(function(m){ return !m.ok && (!LOCAL || !m.area || m.area === LOCAL); });
    var h = '<div id="g-f"></div>';
    if(pend.length) h += '<h3>Caminhões para conferir (' + pend.length + ')</h3><p>Toque no caminhão para conferir.</p>' + tab(["Placa","Movimento","Carga","Peso","Local"], pend.slice(-30).reverse().map(function(m){
      return linha("conf", m.id, ['<b>' + esc(m.ref) + '</b><br>' + esc(m.motorista), m.entra ? "▲ Entrada" : "▼ Saída", esc(m.produto) + '<br>' + esc(m.cliente), n(m.t) + " t", esc(m.area || "a definir")]);
    }));
    if(!LOCAL){
      return h + '<div class="pg-busca"><input class="q" id="arm-f" type="search" aria-label="Buscar" placeholder="Buscar armazém, silo, produto, cliente…"></div>' + tab(["Local","Tipo","Produtos","Saldo","Unidades","Ocupação"], J.gestAreas.map(function(a){
        var S = saldos(L.filter(function(m){ return m.area === a.nome; })), t = 0, un = {};
        S.forEach(function(s){ t += s.t; Object.keys(s.un).forEach(function(k){ un[k] = (un[k] || 0) + s.un[k]; }); });
        var pc = a.cap ? Math.round(t / a.cap * 100) : null;
        return linha("abrir", a.nome, ['<b>' + esc(a.nome) + '</b>', esc(a.tipo), S.filter(function(s){ return s.t > 0.0005 || Object.keys(s.un).length; }).map(function(s){ return esc(s.produto) + (s.cliente ? " <small>" + esc(s.cliente) + "</small>" : ""); }).join("<br>") || "vazio", qtdT(t), unid(un),
          pc === null ? "—" : '<progress max="100" value="' + Math.max(0, pc) + '"></progress> ' + pc + '%']);
      })) + '<h3>Planta geral</h3>' + geral();
    }
    var doLocal = L.filter(function(m){ return m.area === LOCAL; }), quando = function(s){ var x = /(\d\d)\/(\d\d)\/(\d{4}) ?(.*)/.exec(s); return x ? x[3] + x[2] + x[1] + x[4] : ""; };
    doLocal.sort(function(a, b){ return quando(b.em).localeCompare(quando(a.em)); });
    return h + '<div class="arm-b">' + botao("← Todos os locais", "abrir", "") + '<h3 style="margin:0 8px">' + esc(LOCAL) + '</h3>' + botao("Lançar", "man", "", 1) + '</div>' +
      tab(["Produto","Cliente","Saldo","Unidades"], saldos(doLocal).map(function(s){ return tr([esc(s.produto), esc(s.cliente), qtdT(s.t), unid(s.un)]); })) +
      baixa() + '<h3>Movimentação</h3>' + tab(["Data","Origem","Movimento","Produto","Quantidade","Observação"], doLocal.slice(0, 200).map(function(m){
        return tr([esc(m.em), esc(m.ref) + (m.ok ? "" : " <small>(a conferir)</small>"), m.entra ? "▲ Entrada" : "▼ Saída", esc(m.produto) + '<br>' + esc(m.cliente), (m.t ? n(m.t) + " t" : "") + (m.un ? " " + n(m.un) + " " + esc(m.emb) : ""), esc(m.obs)]);
      }));
  }
  function gAcao(acao, v){
    if(acao === "abrir"){ LOCAL = v; tela_ = "arm-armazens"; desenha(); return el.scrollIntoView(); }
    if(acao === "fechar"){ q("#g-f").innerHTML = ""; return; }
    if(acao === "salvar") return gSalvar(v);
    var m = acao === "conf" ? movimentos().filter(function(x){ return x.id === v; })[0] : {area:LOCAL, produto:"", cliente:"", t:""};
    var campo = function(r, c){ return '<label>' + r + '<br>' + c + '</label>'; };
    q("#g-f").innerHTML = '<fieldset style="border-radius:12px;padding:12px;margin:8px 0"><legend><b>' + (m.id ? "Conferir " + esc(m.ref) + " · " + (m.entra ? "entrada" : "saída") + " · " + n(m.t) + " t" : "Lançamento manual em " + esc(LOCAL)) + '</b></legend><div class="arm-b">' +
      (m.id ? "" : campo("Movimento", '<select id="g-m"><option value="+">Entrada</option><option value="-">Saída</option></select>')) +
      (m.id ? campo("Local", '<select id="g-a"><option value="">Escolha…</option>' + J.gestAreas.map(function(a){ return '<option' + (a.nome === m.area ? " selected" : "") + '>' + esc(a.nome) + '</option>'; }).join("") + '</select>') : "") +
      campo("Produto", '<input id="g-p" value="' + esc(m.produto) + '">') +
      (m.id ? "" : campo("Cliente", '<input id="g-c">') + campo("Toneladas (granel)", '<input id="g-t" type="number" min="0" step="0.001" inputmode="decimal">')) +
      campo("Unidades (se houver)", '<input id="g-u" type="number" min="0" step="1" inputmode="numeric">') +
      campo("Embalagem", '<select id="g-e"><option value="">Granel</option><option>big bag</option><option>saco</option><option>palete</option><option>contêiner</option><option>volume</option><option>unidade</option></select>') +
      campo(m.id ? "Observação" : "Motivo", '<input id="g-o">') + '</div>' +
      (m.id ? '<p><label><input type="checkbox" id="g-ok"> Conferi a placa e o produto no caminhão</label></p>' : "") +
      '<div class="arm-b">' + botao("Confirmar", "salvar", m.id || "", 1) + botao("Cancelar", "fechar") + '</div></fieldset>';
    q("#g-f").scrollIntoView({behavior:"smooth", block:"nearest"});
  }
  function gSalvar(v){
    var val = function(id){ var e = q(id); return e ? e.value : ""; }, manual = !v;
    if(!manual && !q("#g-ok").checked) return toast("Marque que conferiu a placa e o produto.", true);
    if(val("#g-u") > 0 && !val("#g-e")) return toast("Escolha a embalagem das unidades.", true);
    enviar({acao:"arm_gestao", id:manual ? "" : v, entra:val("#g-m") === "+", area:manual ? LOCAL : val("#g-a"), produto:val("#g-p"), cliente:val("#g-c"), t:val("#g-t"), un:val("#g-u"), emb:val("#g-e"), obs:val("#g-o")}, "Registrado.");
  }
  /* planta geral: contornos georreferenciados (Cadastros > Áreas) sobre a mesma imagem do Mapa do porto.
     ALI = [a, b, tx, ty] leva metros (norte, leste) para a imagem com 1568 de largura; o padrão vale para o desenho de fábrica do Porto do Recife. */
  var COR = {"Armazém":"#2F8FFF", "Pátio":"#FFB02E", "Silo":"#21D19F", "Tanque":"#FF5A5A"}, OUTRA = "#B9C0CF";
  var ALI_PADRAO = [0.630577, -0.272345, 1042.12, 248.64], ALI = null, ALINHANDO = null, FUNDO = "assets/mapa/mapa-cais-desenho.png", ALT = 624;
  var metros = function(p){ return [(p[1] + 8.05) * 111320, (p[0] + 34.869) * 111320 * Math.cos(8.05 * Math.PI / 180)]; };
  var naImagem = function(m){ var t = ALI || ALI_PADRAO; return [t[0] * m[0] - t[1] * m[1] + t[2], t[1] * m[0] + t[0] * m[1] + t[3]]; };
  var caixa = function(q){ var x = q.map(function(p){ return p[0]; }), y = q.map(function(p){ return p[1]; }); return [Math.min.apply(null, x), Math.min.apply(null, y), Math.max.apply(null, x), Math.max.apply(null, y)]; };
  var meio = function(b){ return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
  function contornos(){
    return (J.mapa || []).map(function(a, i){
      var g; try { g = JSON.parse(a.geo); } catch(e){ g = []; }
      var rs = g.map(function(r){ return r.map(metros); }), maior = null;
      rs.forEach(function(r){ var b = caixa(r); if(!maior || (b[2] - b[0]) * (b[3] - b[1]) > (maior[2] - maior[0]) * (maior[3] - maior[1])) maior = b; });
      return {a:a, i:i, r:rs, c:maior && meio(maior)};
    }).filter(function(x){ return x.c; });
  }
  function geral(){
    var L = contornos();
    if(!L.length) return '<p><b>Nenhuma área com localização no mapa.</b> '+(EDIT.admin ? 'Para a planta aparecer, grave a localização das áreas (atualizarAreasPDZ, no Apps Script).' : 'Peça ao administrador para cadastrar a localização das áreas.')+'</p>';
    var formas = "", rotulos = "", tipos = [], todos = [];
    L.forEach(function(x){
      var cor = COR[x.a.tipo] || OUTRA, t = COR[x.a.tipo] ? x.a.tipo : "Outra", c = naImagem(x.c);
      if(tipos.indexOf(t) < 0) tipos.push(t);
      var d = x.r.map(function(r){ return "M" + r.map(function(m){ var p = naImagem(m); todos.push(p); return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L") + "Z"; }).join("");
      formas += '<path class="ag-a" data-ar="' + x.i + '" tabindex="0" role="button" aria-label="' + esc(x.a.nome) + '" d="' + d + '" fill="' + cor + '" fill-opacity=".38" stroke="' + cor + '" stroke-width="2" fill-rule="evenodd"><title>' + esc(x.a.nome) + '</title></path>';
      rotulos += '<text x="' + c[0].toFixed(1) + '" y="' + (c[1] + 4).toFixed(1) + '">' + esc(x.a.cod || x.a.nome) + '</text>';
    });
    var b = caixa(todos), vb = ALINHANDO ? [0, 0, 1568, ALT] : [b[0] - 40, b[1] - 40, b[2] - b[0] + 80, b[3] - b[1] + 80];
    setTimeout(fundo, 0);
    return '<style>.ag{overflow-x:auto;background:#0A1C30;border-radius:14px;padding:8px}.ag svg{display:block;width:100%;min-width:900px}.ag-a{cursor:pointer}.ag-a:hover,.ag-a:focus{fill-opacity:.75;outline:none}.ag text{fill:#fff;font:700 12px sans-serif;text-anchor:middle;pointer-events:none;paint-order:stroke;stroke:#0A1C30;stroke-width:3px}.ag-l{display:flex;flex-wrap:wrap;gap:14px;margin:10px 0;align-items:center}.ag-l i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px}</style>' +
      '<div class="ag"><svg id="ag-s" viewBox="' + vb.map(Math.round).join(" ") + '" aria-label="Planta geral de armazenagem"><image id="ag-i" href="' + FUNDO + '" width="1568" height="' + ALT + '" preserveAspectRatio="none"/>' + (ALINHANDO ? "" : formas + rotulos) + '</svg></div>' +
      '<div class="ag-l">' + tipos.map(function(t){ return '<span><i style="background:' + (COR[t] || OUTRA) + '"></i>' + esc(t) + '</span>'; }).join("") + (EDIT.admin ? '<a href="#" id="ag-al">' + (ALINHANDO ? "Cancelar" : "Ajustar alinhamento") + '</a>' : "") + '</div><div id="ag-d" aria-live="polite"><p>' +
      (ALINHANDO ? '<b>Toque na imagem, no centro da área ' + esc(ALINHANDO.anc[ALINHANDO.p.length].a.nome) + '.</b>' : "Toque numa área para ver os detalhes.") + '</p></div>';
  }
  /* imagem do primeiro mapa do porto (a enviada pelo administrador, se houver) e o alinhamento salvo */
  var carregado = false;
  function fundo(){
    var por = function(u){
      var im = new Image();
      im.onload = function(){
        var alt = Math.round(1568 * im.naturalHeight / im.naturalWidth) || ALT, mudou = u !== FUNDO || alt !== ALT;
        FUNDO = u; ALT = alt; if(mudou && tela_ === "arm-armazens") desenha();
      };
      im.src = u;
    };
    var b = q("#ag-al"); if(b) b.onclick = function(e){ e.preventDefault(); alinhar(); };
    var s = q("#ag-s"); if(s && ALINHANDO) s.onclick = ponto;
    if(carregado) return; carregado = true;
    if(typeof MAPAS !== "undefined" && MAPAS[0] && MAPAS[0].img) mapaImagem(MAPAS[0], por);
    post({acao:"arm_planta", area:"__planta__"}).then(function(j){ if(j.marcas && j.marcas.t){ ALI = j.marcas.t; if(tela_ === "arm-armazens") desenha(); } }, function(){});
  }
  /* alinhamento: o administrador toca no centro de duas áreas distantes e o resto se ajusta */
  function alinhar(){
    if(ALINHANDO){ ALINHANDO = null; return desenha(); }
    var L = contornos(), par = null, maior = 0;
    L.forEach(function(x){ L.forEach(function(y){ var d = Math.hypot(x.c[0] - y.c[0], x.c[1] - y.c[1]); if(d > maior){ maior = d; par = [x, y]; } }); });
    if(!par) return toast("São necessárias duas áreas com localização.", true);
    ALINHANDO = {anc:par, p:[]}; desenha();
  }
  function ponto(e){
    var s = q("#ag-s"), pt = s.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; pt = pt.matrixTransform(s.getScreenCTM().inverse());
    ALINHANDO.p.push([pt.x, pt.y]);
    if(ALINHANDO.p.length < 2) return desenha();
    var A = ALINHANDO.anc[0].c, B = ALINHANDO.anc[1].c, P = ALINHANDO.p[0], Q = ALINHANDO.p[1], du = B[0] - A[0], dv = B[1] - A[1], dx = Q[0] - P[0], dy = Q[1] - P[1], n2 = du * du + dv * dv;
    var a = (du * dx + dv * dy) / n2, c = (du * dy - dv * dx) / n2;
    ALI = [a, c, P[0] - a * A[0] + c * A[1], P[1] - c * A[0] - a * A[1]]; ALINHANDO = null; desenha();
    post({acao:"arm_planta_salvar", area:"__planta__", img:"", marcas:{t:ALI}}).then(function(){ toast("Alinhamento salvo."); }, function(x){ toast(x.message, true); });
  }
  function detalhe(i){
    var a = J.mapa[i], S = saldos(movimentos().filter(function(m){ return m.area === a.nome; })).filter(function(s){ return Math.abs(s.t) > 0.0005 || Object.keys(s.un).length; });
    var abre = J.gestAreas.some(function(g){ return g.nome === a.nome; });
    q("#ag-d").innerHTML = '<h3>' + esc(a.nome) + '</h3><p>' + esc(a.tipo) + (a.m2 ? ' · ' + n(a.m2) + ' m²' : '') + (a.cap ? ' · capacidade ' + n(a.cap) + ' t' : '') + '</p>' +
      (S.length ? '<ul>' + S.map(function(s){ return '<li>' + esc(s.produto) + (s.cliente ? ' · ' + esc(s.cliente) : '') + ': ' + qtdT(s.t) + (Object.keys(s.un).length ? ' · ' + unid(s.un) : '') + '</li>'; }).join("") + '</ul>' : '<p>Sem carga registrada.</p>') +
      (abre ? botao("Abrir", "abrir", a.nome, 1) : "");
  }
  /* imagem da planta com os blocos marcados por cima (posições em % da imagem) */
  function desenho(img, marcas, lista, marcando){
    return '<div class="arm-img' + (marcando ? " marcando" : "") + '"><img src="' + esc(img) + '" alt="Planta baixa" draggable="false">' + Object.keys(marcas).map(function(k){
      var p = lista.filter(function(e){ return e.rua + "|" + e.bloco === k; }), m = marcas[k]; if(!p.length) return "";
      var qtd = 0, cap = 0; p.forEach(function(e){ qtd += e.qtd; if(e.status !== "bloqueado") cap += e.cap; });
      var st = !cap ? "bloqueado" : !qtd ? "livre" : qtd < cap ? "parcial" : "ocupado";
      return '<button type="button" class="arm-e arm-' + st + '" data-pl="' + esc(p[0].area + "|" + k) + '" title="' + st + '" style="left:' + Number(m[0]) + '%;top:' + Number(m[1]) + '%;width:' + Number(m[2]) + '%;height:' + Number(m[3]) + '%">' + esc(k.replace("|", " ")) + '<br>' + qtd + "/" + cap + '</button>';
    }).join("") + '</div>';
  }
  function carregarPlantas(){
    [].forEach.call(el.querySelectorAll("[data-planta]"), function(div){
      var area = div.getAttribute("data-planta");
      post({acao:"arm_planta", area:area}).then(function(j){
        if(!j.img) return;
        var l = J.enderecos.filter(function(e){ return e.area === area; }), fora = l.filter(function(e){ return !j.marcas[e.rua + "|" + e.bloco]; });
        div.innerHTML = desenho(j.img, j.marcas, l) + (fora.length ? '<p>Blocos ainda não marcados na planta:</p>' + planta(fora) : "");
      }, function(e){ toast(e.message, true); });
    });
  }
  /* reduz a imagem antes de enviar, para caber na planilha */
  function reduzir(arquivo, ok){
    var r = new FileReader();
    r.onload = function(){
      var im = new Image();
      im.onload = function(){
        var lado = 1600, c = document.createElement("canvas"), url;
        do { var f = Math.min(1, lado / Math.max(im.width, im.height)); c.width = Math.round(im.width * f); c.height = Math.round(im.height * f);
          var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
          url = c.toDataURL("image/jpeg", 0.8); lado *= 0.8; } while(url.length > 880000);
        ok(url);
      };
      im.onerror = function(){ toast("Envie a planta em imagem (JPG ou PNG).", true); };
      im.src = r.result;
    };
    r.readAsDataURL(arquivo);
  }
  function editor(d, area){
    var img = "", marcas = {}, lista = [], novaImg = false, ini = null;
    var $d = function(id){ return d.querySelector("#" + id); };
    function pinta(){
      var sel = $d("pm-s").value, blocos = lista.map(function(e){ return e.rua + "|" + e.bloco; }).filter(function(k, i, a){ return a.indexOf(k) === i; }).sort();
      $d("pm-s").innerHTML = blocos.map(function(k){ return '<option value="' + esc(k) + '">' + esc(k.replace("|", " ")) + (marcas[k] ? " ✓" : "") + '</option>'; }).join("");
      if(blocos.indexOf(sel) >= 0) $d("pm-s").value = sel;
      $d("pm-d").innerHTML = img ? desenho(img, marcas, lista, true) : "<p>Nenhuma imagem enviada.</p>";
    }
    function carrega(){ post({acao:"arm_planta", area:area}).then(function(j){ img = j.img; marcas = j.marcas; pinta(); }, function(e){ say("ps-m", e.message, true); }); }
    $d("pm-f").onchange = function(){ if(this.files[0]) reduzir(this.files[0], function(u){ img = u; novaImg = true; marcas = {}; pinta(); say("ps-m", "Imagem carregada. Marque os blocos e salve."); }); };
    var ponto = function(e, box){ var r = box.getBoundingClientRect(), p = function(v){ return Math.max(0, Math.min(100, v * 100)); }; return [p((e.clientX - r.left) / r.width), p((e.clientY - r.top) / r.height)]; };
    $d("pm-d").onpointerdown = function(e){ var box = e.target.closest(".arm-img"); if(!box || !$d("pm-s").value) return; e.preventDefault(); ini = ponto(e, box); box.setPointerCapture(e.pointerId); };
    $d("pm-d").onpointerup = function(e){
      var box = d.querySelector("#pm-d .arm-img"); if(!ini || !box) return;
      var f = ponto(e, box), w = Math.abs(f[0] - ini[0]), h = Math.abs(f[1] - ini[1]);
      marcas[$d("pm-s").value] = w < 2 || h < 2 ? [Math.min(ini[0], 90), Math.min(ini[1], 92), 10, 8] : [Math.min(ini[0], f[0]), Math.min(ini[1], f[1]), w, h];
      ini = null; pinta();
    };
    $d("pm-x").onclick = function(){ delete marcas[$d("pm-s").value]; pinta(); };
    $d("pm-ok").onclick = function(){
      if(!img) return say("ps-m", "Envie a imagem da planta primeiro.", true);
      var bt = this; bt.disabled = true; say("ps-m", "Salvando…");
      post({acao:"arm_planta_salvar", area:area, img:novaImg ? img : "", marcas:marcas}).then(function(){ bt.disabled = false; novaImg = false; say("ps-m", "Planta salva."); }, function(e){ bt.disabled = false; say("ps-m", e.message, true); });
    };
    carrega();
    return function(l){ lista = l; pinta(); };
  }
  function tela(alvo, qual){
    el = alvo; tela_ = qual;
    el.innerHTML = '' + CSS + '<div class="pg arm"><header class="pg-topo"><h2>Armazenagem</h2></header><p>Carregando…</p></div>';
    enviar({});
  }
  function desenha(){
    if(tela_ === "arm-enderecos" || tela_ === "arm-geral") tela_ = "arm-armazens";
    var h = "";
    if(tela_ === "arm-armazens"){
      h = gestor();
    } else if(tela_ === "arm-confirmar"){
      var P = J.pendentes || [];
      h = '<p>Pesagens que entraram ou saíram do armazém. Indique onde a carga foi guardada ou de onde saiu.</p>' + (P.length ? tab(["Entrada / placa","Movimento","Carga","Peso (kg)","Posição",""], P.map(function(p){
        var l = J.enderecos.filter(function(e){
          if(!p.entra) return J.volumes.some(function(v){ return v.lote === p.lote && v.endereco === e.codigo && v.status !== "Expedida"; });
          return (e.status === "livre" || e.status === "parcial") && (!p.instalacao || e.area === p.instalacao);
        }).map(function(e){ return {v:e.codigo, t:e.codigo}; });
        if(p.entra) (p.instalacao ? [{nome:p.instalacao}] : J.areas).forEach(function(a){ l.push({v:a.nome, t:a.nome + " (sem posição)"}); });
        else if(!l.length) l.push({v:"-", t:"Sem posição no mapa"});
        return tr([esc(p.num) + '<br>' + esc(p.placa), p.entra ? "Guardar" + (p.instalacao ? "<br>" + esc(p.instalacao) : "") : "Retirar",
          esc(p.produto) + '<br>' + esc(p.cliente) + (p.doc ? '<br>' + esc(p.doc) : "") + (p.bl ? ' · BL ' + esc(p.bl) : ""), n(p.kg),
          '<select data-pe="' + esc(p.id) + '" aria-label="Posição">' + ops(l, "v", function(x){ return x.t; }) + '</select>',
          '<button type="button" class="btn pri" data-a="confirmar" data-id="' + esc(p.id) + '">Confirmar</button>']);
      })) : '<p><b>Nada a confirmar.</b></p>');
    } else if(tela_ === "arm-estoque"){
      var est = J.lotes.filter(function(l){ return l.saldo > 0; }), travado = est.filter(function(l){ return /Amarelo|Vermelho|Cinza/.test(l.canal); });
      h = '<p><b>' + est.length + '</b> lote(s) em estoque · <b>' + n(est.reduce(function(s, l){ return s + l.saldo; }, 0)) + ' t</b> · <b>' + travado.length + '</b> em canal amarelo, vermelho ou cinza</p><div class="pg-busca"><input class="q" id="arm-f" type="search" aria-label="Buscar" placeholder="Buscar documento, cliente, NCM, navio…"></div>' +
        tab(["Lote / mercadoria","Cliente","Documento","Canal / status","Saldo (t)","Alertas"], est.map(function(l){ return tr([esc(l.nome) + '<br>' + esc(l.produto) + (l.ncm ? " · " + esc(l.ncm) : ""), esc(l.cliente) + '<br>' + esc(l.navio), esc((l.tipo_doc ? l.tipo_doc + " " : "") + l.di), esc(l.canal || "—") + '<br>' + esc(l.status), n(l.saldo), esc(l.alerta)]); }));
    } else if(tela_ === "arm-etiquetas"){
      h = '<div class="arm-b"><select id="v-l">' + ops(J.lotes, "id", function(l){ return l.nome + " · " + l.cliente + " · " + l.produto; }) + '</select><select id="v-t"><option>Volume</option><option>Palete</option><option>Contêiner</option><option>Big Bag</option></select><input id="v-q" type="number" min="1" max="200" value="1" title="Quantidade de etiquetas"><input id="v-p" type="number" min="0" placeholder="kg por unidade"><input id="v-c" placeholder="Nº do contêiner"><button class="btn pri" data-a="gerar">Gerar etiquetas</button></div>' +
        '<div class="arm-b">Marcadas: <select id="v-e">' + ops(J.enderecos.filter(function(e){ return e.status === "livre" || e.status === "parcial"; }), "codigo", function(e){ return e.codigo + (e.uso !== "Normal" ? " (" + e.uso + ")" : ""); }) + '</select><button class="btn" data-a="mover">Endereçar</button><button class="btn" data-a="avaria">Registrar avaria</button><button class="btn dng" data-a="expedir">Dar saída</button><button class="btn" data-a="imprimir" title="Imprimir etiquetas 10×15" aria-label="Imprimir etiquetas 10×15"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><path d="M7 8.5V4h10v4.5"/><path d="M7 17H5.5a1.8 1.8 0 0 1-1.8-1.8v-4.9a1.8 1.8 0 0 1 1.8-1.8h13a1.8 1.8 0 0 1 1.8 1.8v4.9a1.8 1.8 0 0 1-1.8 1.8H17"/><path d="M7 13.5h10V20H7z"/></svg> 10×15</button></div><div class="pg-busca"><input class="q" id="arm-f" type="search" aria-label="Buscar" placeholder="Buscar etiqueta, contêiner, documento…"></div>' +
        tab(["","Etiqueta","Lote / documento","Tipo","Endereço","Peso (kg)","Situação"], J.volumes.map(function(v){ var l = lote(v.lote); return tr(['<input type="checkbox" value="' + esc(v.codigo) + '">', esc(v.codigo) + (v.conteiner ? '<br>' + esc(v.conteiner) : ""), esc(l.nome) + '<br>' + esc(l.di), esc(v.tipo), esc(v.endereco || "—"), n(v.peso), esc(v.status) + (v.avaria ? '<br>⚠ ' + esc(v.avaria) : "")]); }));
    } else if(tela_ === "arm-aduaneiro"){
      h = '<div class="arm-b"><select id="r-t"><option value="Bloqueio">Bloquear mercadoria</option><option value="Amostra">Retirada de amostra</option><option value="Desdobramento">Desdobrar lote</option><option value="Entreposto">Registrar entreposto</option></select><select id="r-l">' + ops(J.lotes, "id", function(l){ return l.nome + " · " + l.cliente + " · " + l.produto; }) + '</select></div>' +
        '<div class="arm-b"><input id="r-n" placeholder="Órgão, dono da parte ou beneficiário"><input id="r-q" type="number" min="0" step="0.001" placeholder="Quantidade"><label>Vencimento <input id="r-v" type="date"></label><input id="r-o" placeholder="Motivo ou observação"><button class="btn pri" data-a="rotina">Registrar</button></div>' +
        '<p>Amostra: quantidade na unidade coletada. Desdobramento: toneladas (não altera o saldo do lote).</p><div class="pg-busca"><input class="q" id="arm-f" type="search" aria-label="Buscar" placeholder="Buscar lote, rotina, nome…"></div>' +
        tab(["Rotina","Lote","Nome / quantidade","Vencimento","Observação","Registro","Situação"], J.rotinas.map(function(r){ return tr([esc(r.tipo), esc(lote(r.lote).nome), esc(r.nome) + (r.qtd ? '<br>' + esc(r.qtd) : ""), esc(r.venc.split("-").reverse().join("/")), esc(r.obs), esc(r.data) + '<br>' + esc(r.usuario), r.fim ? "Encerrado " + esc(r.fim) + '<br>' + esc(r.fimPor) + ": " + esc(r.fimMotivo) : r.tipo === "Amostra" ? "Registrada" : '<button type="button" class="btn" data-a="encerrar" data-id="' + esc(r.id) + '">' + (r.tipo === "Bloqueio" ? "Desbloquear" : "Encerrar") + '</button>']); }));
    } else h = '<div class="pg-busca"><input class="q" id="arm-f" type="search" aria-label="Buscar" placeholder="Buscar etiqueta, endereço, usuário…"></div>' + tab(["Data","Usuário","Etiqueta","Movimento","Origem","Destino","Observação"], J.movs.map(function(m){ return tr(m.map(esc)); }));
    var menu = '<style>.arm-m{position:relative}.arm-m summary{list-style:none;cursor:pointer;width:40px;height:40px;display:flex;align-items:center;justify-content:center;border:1px solid #fff5;border-radius:10px;color:#fff}.arm-m summary::-webkit-details-marker{display:none}.arm-m div{position:absolute;right:0;top:46px;z-index:30;min-width:220px;background:#0B1E33;border:1px solid #fff3;border-radius:12px;padding:6px;box-shadow:0 10px 30px #0006}.arm-m button{display:block;width:100%;text-align:left;background:none;border:0;border-radius:8px;color:#fff;font:inherit;padding:10px 12px;cursor:pointer}.arm-m button:hover,.arm-m button.on{background:#fff2}</style>' +
      '<details class="arm-m"><summary aria-label="Menu da armazenagem" title="Menu da armazenagem"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></summary><div>' +
      [["arm-armazens","Armazéns"],["arm-estoque","Estoque por lote"],["arm-confirmar","Posições a guardar (" + (J.pendentes || []).length + ")"],["arm-etiquetas","Etiquetas"],["arm-aduaneiro","Aduaneiro"],["arm-historico","Histórico"]].map(function(a){ return '<button type="button"' + (a[0] === tela_ ? ' class="on" aria-current="page"' : "") + ' data-tab="' + a[0] + '">' + a[1] + '</button>'; }).join("") + '</div></details>';
    el.lastChild.innerHTML = '<header class="pg-topo" style="display:flex;flex-direction:row;align-items:center;justify-content:space-between"><h2>Armazenagem</h2>' + menu + '</header>' + h;
    var f = q("#arm-f"); if(f) f.oninput = function(){ var t = f.value.toLowerCase(); [].forEach.call(el.querySelectorAll("tbody tr"), function(r){ r.hidden = r.textContent.toLowerCase().indexOf(t) < 0; }); };
    el.lastChild.onclick = clique;
    if(LOCAL && tela_ === "arm-armazens") carregarPlantas();
  }
  async function clique(ev){
    var aba = ev.target.closest("[data-tab]"); if(aba){ tela_ = aba.getAttribute("data-tab"); LOCAL = ""; ALINHANDO = null; return desenha(); }
    var p = ev.target.closest("[data-e]"), b = ev.target.closest("[data-a]");
    var cp = ev.target.closest("[data-pos]"); if(cp) ev.preventDefault(); if(cp) return posicoes(cp.getAttribute("data-pos")).addEventListener("close", function(){ enviar({}); });
    var gx = ev.target.closest("[data-g]"); if(gx) return gAcao(gx.getAttribute("data-g"), gx.getAttribute("data-v"));
    var ar = ev.target.closest("[data-ar]"); if(ar) return detalhe(Number(ar.getAttribute("data-ar")));
    var pl = ev.target.closest("[data-pl]");
    if(pl){   /* bloco da planta: mostra os níveis dele */
      q("#e-d").innerHTML = '<h3>' + esc(pl.getAttribute("data-pl").split("|").join(" · ")) + '</h3><div class="arm-b">' + J.enderecos.filter(function(x){ return [x.area, x.rua, x.bloco].join("|") === pl.getAttribute("data-pl"); }).map(function(x){ return '<button type="button" class="arm-e arm-' + x.status + '" data-e="' + esc(x.codigo) + '">Nível ' + esc(x.nivel) + '<br>' + x.qtd + "/" + x.cap + '</button>'; }).join("") + '</div>';
      return;
    }
    if(p){
      var e = J.enderecos.filter(function(x){ return x.codigo === p.getAttribute("data-e"); })[0];
      q("#e-d").innerHTML = '<h3>' + esc(e.codigo) + '</h3>' + tab(["Etiqueta","Cliente","Tipo"], J.volumes.filter(function(v){ return v.endereco === e.codigo; }).map(function(v){ return tr([esc(v.codigo), esc(lote(v.lote).cliente), esc(v.tipo)]); })) + '<button class="btn" data-a="bloq" data-c="' + esc(e.codigo) + '">' + (e.status === "bloqueado" ? "Desbloquear" : "Bloquear para manutenção") + '</button>';
      return;
    }
    if(!b) return;
    var a = b.getAttribute("data-a"), v = function(id){ return q(id).value; };
    if(a === "confirmar"){ var id = b.getAttribute("data-id"), s = [].filter.call(el.querySelectorAll("[data-pe]"), function(x){ return x.getAttribute("data-pe") === id; })[0]; b.disabled = true; return enviar({acao:"arm_confirmar", mov:id, endereco:s.value}, "Confirmado."); }
    if(a === "rotina") return enviar({acao:"arm_rotina", tipo:v("#r-t"), lote:v("#r-l"), nome:v("#r-n"), qtd:v("#r-q"), venc:v("#r-v"), obs:v("#r-o")}, "Registrado.");
    if(a === "encerrar"){ var mot = (await perguntar("Motivo:", {campo: true}) || "").trim(); if(mot) enviar({acao:"arm_encerrar", id:b.getAttribute("data-id"), obs:mot}, "Encerrado."); return; }
    if(a === "bloq") return enviar({acao:"arm_bloquear", codigo:b.getAttribute("data-c")}, "Posição atualizada.");
    if(a === "gerar") return enviar({acao:"arm_gerar", lote:v("#v-l"), tipo:v("#v-t"), qtd:v("#v-q"), peso:v("#v-p"), conteiner:v("#v-c")}, "Etiquetas geradas.");
    var ids = [].map.call(el.querySelectorAll("td input:checked"), function(c){ return c.value; });
    if(!ids.length) return toast("Marque ao menos uma etiqueta.", true);
    if(a === "imprimir") return imprimir(ids);
    var obs = "";
    if(a === "avaria"){ obs = (await perguntar("Descreva a avaria:", {campo: true}) || "").trim(); if(!obs) return; }
    if(a === "expedir" && !await perguntar("Dar saída em " + ids.length + " etiqueta(s)?")) return;
    enviar({acao:"arm_mover", op:a, ids:ids, endereco:a === "mover" ? v("#v-e") : "", obs:obs}, "Registrado.");
  }
  function imprimir(ids){
    var w = window.open("", "_blank"); if(!w) return toast("Libere a janela de impressão no navegador.", true);
    w.document.write('<meta charset="utf-8"><style>@page{size:100mm 150mm;margin:0}body{margin:0;font-family:Arial}section{width:100mm;height:149mm;box-sizing:border-box;padding:6mm;text-align:center;page-break-after:always}svg{width:60mm;height:60mm}</style>' + J.volumes.filter(function(x){ return ids.indexOf(x.codigo) >= 0; }).map(function(x){
      var l = lote(x.lote), c = qrcode(0, "M"); c.addData(x.codigo); c.make();
      return '<section>' + c.createSvgTag(4, 0) + '<h2>' + esc(x.codigo) + '</h2><p><b>' + esc(l.cliente) + '</b><br>' + esc(l.produto) + '<br>Lote ' + esc(l.nome) + ' · ' + esc(l.di) + '</p><p>' + esc(x.tipo) + ' ' + esc(x.conteiner) + ' · ' + n(x.peso) + ' kg<br>Endereço: ' + esc(x.endereco || "—") + '</p>' + (x.avaria ? '<h3>AVARIA</h3>' : "") + '</section>';
    }).join(""));
    w.document.close(); w.focus(); w.print();
  }
  /* cadastro das posições: aberto dentro de Cadastros > Áreas */
  function posicoes(area){
    var campo = function(id, t){ return '<label><span>' + t + '</span><input id="' + id + '" type="number" min="1" value="1"></label>'; };
    var d = dlg(CSS + '<h2>Planta baixa · ' + esc(area) + '</h2><p id="ps-t">Carregando…</p><div class="fg">' + campo("ps-r", "Ruas (corredores)") + campo("ps-b", "Blocos por rua") + campo("ps-n", "Níveis (altura)") + campo("ps-c", "Volumes por posição") +
      '<label><span>Finalidade</span><select id="ps-u"><option>Normal</option><option>Avaria</option><option>Retido</option><option>Vistoria</option></select></label></div><h3>Imagem da planta</h3><div class="arm-b"><input id="pm-f" type="file" accept="image/png,image/jpeg"></div><div class="arm-b">Escolha o bloco e arraste sobre a imagem: <select id="pm-s"></select><button type="button" class="btn" id="pm-x">Tirar bloco</button><button type="button" class="btn pri" id="pm-ok">Salvar planta</button></div><div id="pm-d"></div><div class="msg" id="ps-m"></div><div class="btns"><button type="button" class="btn" data-x>Fechar</button><button type="button" class="btn pri" id="ps-ok">Criar posições</button></div>', true);
    var v = function(id){ return d.querySelector("#" + id).value; };
    var conta = function(j){ var l = j.enderecos.filter(function(e){ return e.area === area; }); d.querySelector("#ps-t").textContent = l.length + " posição(ões) já cadastrada(s). As que já existem não são alteradas."; marcar(l); };
    var marcar = editor(d, area);
    post({acao:"arm_lista"}).then(conta, function(e){ say("ps-m", e.message, true); });
    d.querySelector("#ps-ok").onclick = function(){
      var bt = this; bt.disabled = true; say("ps-m", "Criando…");
      post({acao:"arm_enderecos", area:area, ruas:v("ps-r"), blocos:v("ps-b"), niveis:v("ps-n"), cap:v("ps-c"), uso:v("ps-u")}).then(function(j){ bt.disabled = false; conta(j); say("ps-m", "Pronto."); }, function(e){ bt.disabled = false; say("ps-m", e.message, true); });
    };
    return d;
  }
  return {tela:tela, posicoes:posicoes};
})();
