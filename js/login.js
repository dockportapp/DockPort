/* Tela de login: escolhe o porto, entra com usuário e senha. Usa post/entrou/EDIT de edit.js. */
var GATE = (function(){
  var $ = function(i){ return document.getElementById(i); }, g = $("gate"), ocupado = false;
  var chavePub = "dp_pub_" + PORTO.id;
  function ligado(){ return !!PORTO.api; }
  function msg(t, ruim){ var m = $("gt-msg"); m.textContent = t || ""; m.className = "gt-msg" + (ruim ? " bad" : ""); }
  function travar(sim){ ocupado = sim; ["gt-u", "gt-p", "gt-go"].forEach(function(i){ $(i).disabled = sim || !ligado(); }); }
  function pintarPortos(){
    var h = "";
    Object.keys(PORTOS_SISTEMA).forEach(function(k){
      var p = PORTOS_SISTEMA[k], on = p.id === PORTO.id;
      h += '<button type="button" role="radio" aria-checked="' + on + '" class="gt-porto' + (on ? " on" : "") + '" data-p="' + p.id + '"><b>' + p.sigla + '</b><span>' + p.nome + '</span></button>';
    });
    $("gt-portos").innerHTML = h;
    Array.prototype.forEach.call($("gt-portos").querySelectorAll("[data-p]"), function(b){
      b.onclick = function(){
        if(b.getAttribute("data-p") === PORTO.id) return;
        try{ sessionStorage.removeItem(chavePub); }catch(e){}
        location.href = location.pathname + "?porto=" + b.getAttribute("data-p");   /* recarrega já configurado para o outro porto */
      };
    });
  }
  function pintar(){
    pintarPortos();
    var pub = $("gt-pub");
    pub.hidden = !(GATE_PUBLICO && ligado());
    pub.textContent = "Consultar o line-up público do " + PORTO.nome;
    if(!ligado()){ msg("O " + PORTO.nome + " ainda não foi conectado ao sistema. Peça ao administrador para concluir a instalação.", true); travar(false); }
    else if(!ocupado) msg("");
    travar(ocupado);
  }
  function abrir(){ g.hidden = false; document.body.classList.add("gate-on"); $("gt-p").value = ""; ocupado = false; pintar(); setTimeout(function(){ try{ $("gt-u").focus(); }catch(e){} }, 30); }
  function fechar(){ g.hidden = true; document.body.classList.remove("gate-on"); $("gt-p").value = ""; msg(""); }
  function livre(){ ocupado = false; pintar(); }
  function entrar(){
    var u = $("gt-u").value.trim(), pw = $("gt-p").value;
    if(!u || !pw){ msg("Escreva o usuário e a senha.", true); return; }
    travar(true); msg("Verificando…"); EDIT.token = "";
    post({acao: "login", usuario: u, senha: pw}).then(function(j){
      if(!portoConfere(j)){ ocupado = false; pintar(); msg(MSG_PORTO, true); return; }
      try{ sessionStorage.removeItem(chavePub); }catch(e){}
      ocupado = false; entrou(j); toast("Olá, " + j.nome + "!");
    }, function(e){ ocupado = false; pintar(); msg(e.message, true); $("gt-p").value = ""; $("gt-p").focus(); });
  }
  $("gt-go").onclick = entrar;
  $("gt-u").onkeydown = $("gt-p").onkeydown = function(e){ if(e.key === "Enter") entrar(); };
  $("gt-ver").onclick = function(){ var p = $("gt-p"), ver = p.type === "password"; p.type = ver ? "text" : "password"; this.textContent = ver ? "Ocultar" : "Mostrar"; };
  $("gt-pub").onclick = function(){ try{ sessionStorage.setItem(chavePub, "1"); }catch(e){} fechar(); };

  /* estado inicial */
  var publico = false, temToken = false;
  try{ publico = GATE_PUBLICO && ligado() && (sessionStorage.getItem(chavePub) === "1" || /[?&]publico=1/.test(location.search)); }catch(e){}
  try{ temToken = !!sessionStorage.getItem("lu_t_" + PORTO.id); }catch(e){}
  if(publico && !temToken) fechar();
  else{ pintarPortos(); if(temToken && ligado()){ ocupado = true; pintar(); msg("Verificando a sessão…"); } else pintar(); }
  return {abrir: abrir, fechar: fechar, livre: livre};
})();
