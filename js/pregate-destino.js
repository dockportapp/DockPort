/* =====================================================================================
   PRÉ-GATE: DESTINO DO VEÍCULO E FINALIDADE DA ENTRADA (js/pregate-destino.js)
   Passo a passo em uma janela: 1) Para onde o veículo vai?  2) Qual a finalidade da entrada?  3) Resumo da operação.
   · O veículo do Pré-Gate sempre vem de fora do porto: não existe "origem".
   · A lista de destinos e finalidades NÃO fica aqui: vem do servidor (DESTINOS_FIN_ em apps-script/Code.gs, entregue em def.destinos),
     então a tela e a validação usam sempre a mesma lista. Formato: [{d:"Embarcação", f:["Embarque de carga", ...]}, ...]
   · As finalidades mostradas são só as do destino escolhido. Ao trocar de destino, uma finalidade que não vale mais é limpa.
   Uso: DEST.abrir(catalogo, {destino, finalidade} ou null, function(sel){ ... })  → sel = {destino, finalidade}
   Depende de edit.js (dlg) e app.js (esc). Estilos: css/sistema.css (.dp-*).
   ===================================================================================== */
var DEST = (function(){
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

    function botoes(lista, atual, attr){
      return lista.map(function(t, i){
        return '<button type="button" class="dp-op'+(t === atual ? " on" : "")+'" '+attr+'="'+i+'" aria-pressed="'+(t === atual)+'">'+esc(t)+'</button>';
      }).join("");
    }
    function ver(){
      var g = grupo(), h = "";
      if(S.p === 1){
        h = '<h2>Para onde o veículo vai?</h2><p class="dp-lead">Passo 1 de 2 · toque no destino</p>'+
          '<div class="dp-grid" role="group" aria-label="Destino do veículo">'+botoes(cat.map(function(x){ return x.d; }), S.d, "data-d")+'</div>'+
          '<div class="btns"><button class="btn" type="button" data-x>Cancelar</button></div>';
      } else if(S.p === 2){
        h = '<h2>Qual a finalidade da entrada?</h2><p class="dp-lead">Passo 2 de 2 · destino: <b>'+esc(S.d)+'</b></p>'+
          '<div class="dp-grid dp-lista" role="group" aria-label="Finalidade da entrada">'+botoes(g ? g.f : [], S.f, "data-f")+'</div>'+
          '<div class="btns"><button class="btn" type="button" data-a="v1">← Voltar</button><button class="btn" type="button" data-x>Cancelar</button></div>';
      } else {
        h = '<h2>Resumo da operação</h2>'+
          '<dl class="dp-res"><div><dt>Destino</dt><dd>'+esc(S.d)+'</dd></div><div><dt>Finalidade</dt><dd>'+esc(S.f)+'</dd></div></dl>'+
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
  return {abrir:abrir};
})();
