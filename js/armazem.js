/* Armazenagem: estoque por lote (vem dos documentos e pesagens), endereços, etiquetas e histórico */
window.ARM = (function(){
  var el, tela_, J;
  function q(s){ return el.querySelector(s); }
  function n(v){ return (Number(v) || 0).toLocaleString("pt-BR", {maximumFractionDigits:3}); }
  function tab(cab, linhas){ return '<div class="arm-t"><table><tr>' + cab.map(function(c){ return '<th>' + c + '</th>'; }).join("") + '</tr>' + (linhas.join("") || '<tr><td colspan="' + cab.length + '">Nada para mostrar.</td></tr>') + '</table></div>'; }
  function tr(c){ return '<tr><td>' + c.join('</td><td>') + '</td></tr>'; }
  function lote(id){ return J.lotes.filter(function(l){ return l.id === id; })[0] || {}; }
  function ops(lista, v, t){ return lista.map(function(x){ return '<option value="' + esc(x[v]) + '">' + esc(t(x)) + '</option>'; }).join(""); }
  function enviar(b, ok){ b.acao = b.acao || "arm_lista"; return post(b).then(function(j){ J = j; desenha(); if(ok) toast(ok); }, function(e){ toast(e.message, true); }); }
  function tela(alvo, qual){
    el = alvo; tela_ = qual;
    el.innerHTML = '<style>.arm-t{overflow:auto}.arm-t table{width:100%;border-collapse:collapse;font-size:13px}.arm-t th,.arm-t td{padding:6px 8px;border-bottom:1px solid #8884;text-align:left}.arm-b{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;align-items:center}.arm-b input,.arm-b select{width:auto;max-width:100%}.arm-e{min-width:92px;padding:8px;border:0;border-radius:6px;color:#fff;cursor:pointer}.arm-livre{background:#2e7d4f}.arm-parcial{background:#a86b00}.arm-ocupado{background:#2c5f9e}.arm-bloqueado{background:#a33}</style><div>Carregando…</div>';
    enviar({});
  }
  function desenha(){
    var h = "";
    if(tela_ === "arm-estoque"){
      var est = J.lotes.filter(function(l){ return l.saldo > 0; }), travado = est.filter(function(l){ return /Amarelo|Vermelho|Cinza/.test(l.canal); });
      h = '<p><b>' + est.length + '</b> lote(s) em estoque · <b>' + n(est.reduce(function(s, l){ return s + l.saldo; }, 0)) + ' t</b> · <b>' + travado.length + '</b> em canal amarelo, vermelho ou cinza</p><div class="arm-b"><input id="arm-f" placeholder="Buscar documento, cliente, NCM, navio…"></div>' +
        tab(["Lote / mercadoria","Cliente","Documento","Canal / status","Saldo (t)","Alertas"], est.map(function(l){ return tr([esc(l.nome) + '<br>' + esc(l.produto) + (l.ncm ? " · " + esc(l.ncm) : ""), esc(l.cliente) + '<br>' + esc(l.navio), esc(l.di), esc(l.canal || "—") + '<br>' + esc(l.status), n(l.saldo), esc(l.alerta)]); }));
    } else if(tela_ === "arm-enderecos"){
      h = '<p>Toque numa posição para ver o conteúdo ou bloquear. As posições são criadas em Cadastros &gt; Áreas, abrindo o armazém ou pátio.</p>';
      var g = {};
      J.enderecos.forEach(function(e){ var k = e.area + " · " + e.rua + " · " + e.bloco; (g[k] = g[k] || []).push(e); });
      Object.keys(g).sort().forEach(function(k){ h += '<h3>' + esc(k) + '</h3><div class="arm-b">' + g[k].map(function(e){ return '<button class="arm-e arm-' + e.status + '" data-e="' + esc(e.codigo) + '">N' + esc(e.nivel) + " · " + e.qtd + "/" + e.cap + '<br>' + e.status + (e.uso !== "Normal" ? '<br>' + esc(e.uso) : "") + '</button>'; }).join("") + '</div>'; });
      h += '<div id="e-d"></div>';
    } else if(tela_ === "arm-etiquetas"){
      h = '<div class="arm-b"><select id="v-l">' + ops(J.lotes, "id", function(l){ return l.nome + " · " + l.cliente + " · " + l.produto; }) + '</select><select id="v-t"><option>Volume</option><option>Palete</option><option>Contêiner</option><option>Big Bag</option></select><input id="v-q" type="number" min="1" max="200" value="1" title="Quantidade de etiquetas"><input id="v-p" type="number" min="0" placeholder="kg por unidade"><input id="v-c" placeholder="Nº do contêiner"><button class="btn pri" data-a="gerar">Gerar etiquetas</button></div>' +
        '<div class="arm-b">Marcadas: <select id="v-e">' + ops(J.enderecos.filter(function(e){ return e.status === "livre" || e.status === "parcial"; }), "codigo", function(e){ return e.codigo + (e.uso !== "Normal" ? " (" + e.uso + ")" : ""); }) + '</select><button class="btn" data-a="mover">Endereçar</button><button class="btn" data-a="avaria">Registrar avaria</button><button class="btn dng" data-a="expedir">Dar saída</button><button class="btn" data-a="imprimir">Imprimir 10×15</button></div><div class="arm-b"><input id="arm-f" placeholder="Buscar etiqueta, contêiner, documento…"></div>' +
        tab(["","Etiqueta","Lote / documento","Tipo","Endereço","Peso (kg)","Situação"], J.volumes.map(function(v){ var l = lote(v.lote); return tr(['<input type="checkbox" value="' + esc(v.codigo) + '">', esc(v.codigo) + (v.conteiner ? '<br>' + esc(v.conteiner) : ""), esc(l.nome) + '<br>' + esc(l.di), esc(v.tipo), esc(v.endereco || "—"), n(v.peso), esc(v.status) + (v.avaria ? '<br>⚠ ' + esc(v.avaria) : "")]); }));
    } else h = '<div class="arm-b"><input id="arm-f" placeholder="Buscar etiqueta, endereço, usuário…"></div>' + tab(["Data","Usuário","Etiqueta","Movimento","Origem","Destino","Observação"], J.movs.map(function(m){ return tr(m.map(esc)); }));
    el.lastChild.innerHTML = '<div class="arm-b" role="tablist">' + [["arm-estoque","Estoque"],["arm-enderecos","Endereços e mapa"],["arm-etiquetas","Etiquetas e movimentação"],["arm-historico","Histórico"]].map(function(a){ return '<button type="button" role="tab" class="btn' + (a[0] === tela_ ? " pri" : "") + '" aria-selected="' + (a[0] === tela_) + '" data-tab="' + a[0] + '">' + a[1] + '</button>'; }).join("") + '</div>' + h;
    var f = q("#arm-f"); if(f) f.oninput = function(){ var t = f.value.toLowerCase(); [].forEach.call(el.querySelectorAll("tr"), function(r, i){ if(i) r.hidden = r.textContent.toLowerCase().indexOf(t) < 0; }); };
    el.lastChild.onclick = clique;
  }
  function clique(ev){
    var aba = ev.target.closest("[data-tab]"); if(aba){ tela_ = aba.getAttribute("data-tab"); return desenha(); }
    var p = ev.target.closest("[data-e]"), b = ev.target.closest("[data-a]");
    if(p){
      var e = J.enderecos.filter(function(x){ return x.codigo === p.getAttribute("data-e"); })[0];
      q("#e-d").innerHTML = '<h3>' + esc(e.codigo) + '</h3>' + tab(["Etiqueta","Cliente","Tipo"], J.volumes.filter(function(v){ return v.endereco === e.codigo; }).map(function(v){ return tr([esc(v.codigo), esc(lote(v.lote).cliente), esc(v.tipo)]); })) + '<button class="btn" data-a="bloq" data-c="' + esc(e.codigo) + '">' + (e.status === "bloqueado" ? "Desbloquear" : "Bloquear para manutenção") + '</button>';
      return;
    }
    if(!b) return;
    var a = b.getAttribute("data-a"), v = function(id){ return q(id).value; };
    if(a === "bloq") return enviar({acao:"arm_bloquear", codigo:b.getAttribute("data-c")}, "Posição atualizada.");
    if(a === "gerar") return enviar({acao:"arm_gerar", lote:v("#v-l"), tipo:v("#v-t"), qtd:v("#v-q"), peso:v("#v-p"), conteiner:v("#v-c")}, "Etiquetas geradas.");
    var ids = [].map.call(el.querySelectorAll("td input:checked"), function(c){ return c.value; });
    if(!ids.length) return toast("Marque ao menos uma etiqueta.", true);
    if(a === "imprimir") return imprimir(ids);
    var obs = "";
    if(a === "avaria"){ obs = (prompt("Descreva a avaria:") || "").trim(); if(!obs) return; }
    if(a === "expedir" && !confirm("Dar saída em " + ids.length + " etiqueta(s)?")) return;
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
    var d = dlg('<h2>Posições · ' + esc(area) + '</h2><p id="ps-t">Carregando…</p><div class="fg">' + campo("ps-r", "Ruas (corredores)") + campo("ps-b", "Blocos por rua") + campo("ps-n", "Níveis (altura)") + campo("ps-c", "Volumes por posição") +
      '<label><span>Finalidade</span><select id="ps-u"><option>Normal</option><option>Avaria</option><option>Retido</option><option>Vistoria</option></select></label></div><div class="msg" id="ps-m"></div><div class="btns"><button type="button" class="btn" data-x>Fechar</button><button type="button" class="btn pri" id="ps-ok">Criar posições</button></div>');
    var v = function(id){ return d.querySelector("#" + id).value; };
    var conta = function(j){ d.querySelector("#ps-t").textContent = j.enderecos.filter(function(e){ return e.area === area; }).length + " posição(ões) já cadastrada(s). As que já existem não são alteradas."; };
    post({acao:"arm_lista"}).then(conta, function(e){ say("ps-m", e.message, true); });
    d.querySelector("#ps-ok").onclick = function(){
      var bt = this; bt.disabled = true; say("ps-m", "Criando…");
      post({acao:"arm_enderecos", area:area, ruas:v("ps-r"), blocos:v("ps-b"), niveis:v("ps-n"), cap:v("ps-c"), uso:v("ps-u")}).then(function(j){ bt.disabled = false; conta(j); say("ps-m", "Pronto."); }, function(e){ bt.disabled = false; say("ps-m", e.message, true); });
    };
  }
  return {tela:tela, posicoes:posicoes};
})();
