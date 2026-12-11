/* Tela de login: escolhe o porto, entra com usuário e senha. Usa post/entrou/EDIT de edit.js. */
var GATE = (function(){
  var $ = function(i){ return document.getElementById(i); }, g = $("gate"), card = $("gt-card"), ocupado = false, tFecha = 0, trocando = false;
  function ligado(){ return !!PORTO.api; }
  function msg(t, ruim){ var m = $("gt-msg"); m.textContent = t || ""; m.className = "gt-msg" + (ruim ? " bad" : ""); }
  function travar(sim){ ocupado = sim; $("gt-go").textContent = sim && ligado() ? "Entrando…" : "Entrar"; ["gt-u", "gt-p", "gt-go"].forEach(function(i){ $(i).disabled = sim || !ligado(); }); $("gt-porto").disabled = sim; }   /* a lista de portos fica livre mesmo com o porto desconectado */
  function pintarPortos(){
    var sel = $("gt-porto"), h = "";
    Object.keys(PORTOS_SISTEMA).forEach(function(k){ var p = PORTOS_SISTEMA[k]; h += '<option value="' + p.id + '"' + (p.id === PORTO.id ? " selected" : "") + '>' + p.nome + '</option>'; });
    sel.innerHTML = h;
    sel.value = PORTO.id;                      /* sempre o porto que estava aberto (o do line-up de onde veio o cadeado) */
    marca(PORTO.id);
    sel.onchange = function(){
      var k = sel.value; if(k === PORTO.id || trocando) return;
      trocando = true; marca(k, true);        /* mostra já o logo do porto escolhido e só então recarrega configurado para ele */
      setTimeout(function(){ location.href = location.pathname + "?porto=" + PORTOS_SISTEMA[k].slug; }, 320);
    };
  }
  function logoDe(k){   /* porto aberto: o logo em uso (inclui o enviado em Configurações); os outros: o último guardado neste aparelho ou o padrão */
    var p = PORTOS_SISTEMA[k]; if(!p) return "";
    if(k === PORTO.id) return PORTO.logo || p.logoPadrao;
    try{ var c = JSON.parse(localStorage.getItem("dp_logo_" + k) || "null"); if(c && c.data) return c.data; }catch(e){}
    return p.logoPadrao;
  }
  function marca(k, suave){   /* espaço do logo do porto na tela de login */
    var p = PORTOS_SISTEMA[k], im = $("gt-plogo"), lk = $("gt-lineup"); if(!p || !im) return;
    function poe(){   /* só o logo (o nome fica no texto alternativo); o atalho leva ao line-up público do porto escolhido */
      im.src = logoDe(k); im.alt = "Logotipo do " + p.nome; im.classList.remove("troca");
      lk.href = location.pathname + "?porto=" + p.slug + "&publico=1"; lk.textContent = "Ver o line-up do " + p.nome + " →";
    }
    if(suave){ im.classList.add("troca"); setTimeout(poe, 150); } else poe();
  }
  function pintar(){
    pintarPortos();
    if(!ligado()){ msg("O " + PORTO.nome + " ainda não foi conectado ao sistema. Peça ao administrador para concluir a instalação.", true); travar(false); }
    else if(!ocupado) msg("");
    travar(ocupado);
  }
  function abrir(){ clearTimeout(tFecha); g.classList.remove("sai"); g.hidden = false; document.body.classList.add("gate-on"); $("gt-p").value = ""; ocupado = false; pintar(); setTimeout(function(){ try{ $("gt-u").focus(); }catch(e){} }, 30); }
  function fechar(rapido){
    $("gt-p").value = ""; msg("");
    clearTimeout(tFecha);
    if(rapido === true){ g.hidden = true; document.body.classList.remove("gate-on"); return; }
    g.classList.add("sai");                                   /* some devagar e só então mostra a página */
    tFecha = setTimeout(function(){ g.hidden = true; g.classList.remove("sai"); document.body.classList.remove("gate-on"); }, 460);
  }
  function erro(){   /* o cartão balança quando o login falha */
    var reduz = false; try{ reduz = matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){}
    if(reduz || !card.animate) return;
    card.animate([{transform: "translateX(0)"}, {transform: "translateX(-7px)"}, {transform: "translateX(7px)"}, {transform: "translateX(-4px)"}, {transform: "translateX(3px)"}, {transform: "translateX(0)"}], {duration: 420, easing: "cubic-bezier(.36,.07,.19,.97)"});
  }
  function aviso(t){ msg(t, false); }
  function livre(){ ocupado = false; pintar(); }
  function entrar(){
    var u = $("gt-u").value.trim(), pw = $("gt-p").value;
    if(!u || !pw){ msg("Escreva o usuário e a senha.", true); return; }
    travar(true); msg(""); EDIT.token = "";
    post({acao: "login", usuario: u, senha: pw}).then(function(j){
      if(!portoConfere(j)){ ocupado = false; pintar(); msg(MSG_PORTO, true); erro(); return; }
      ocupado = false; entrou(j); toast("Olá, " + j.nome + "!");
    }, function(e){ ocupado = false; pintar(); msg(e.message, true); erro(); $("gt-p").value = ""; $("gt-p").focus(); });
  }
  $("gt-go").onclick = entrar;
  $("gt-u").onkeydown = $("gt-p").onkeydown = function(e){ if(e.key === "Enter") entrar(); };
  $("gt-ver").onclick = function(){ var p = $("gt-p"), ver = p.type === "password"; p.type = ver ? "text" : "password"; this.textContent = ver ? "Ocultar" : "Mostrar"; };

  /* estado inicial */
  var publico = false, temToken = false;
  try{ publico = ligado() && /[?&]publico=1/.test(location.search); }catch(e){}
  try{ temToken = !!sessionStorage.getItem("lu_t_" + PORTO.id); }catch(e){}
    if(publico && !temToken) fechar(true);
  else{ pintarPortos(); if(temToken && ligado()){ ocupado = true; pintar(); msg("Verificando a sessão…"); } else pintar(); }
  return {nomes: pintarPortos, abrir: abrir, fechar: fechar, livre: livre, aviso: aviso};
})();
