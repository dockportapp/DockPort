/* Tela de login: escolhe o porto, entra com usuário e senha. Usa post/entrou/EDIT de edit.js. */
var GATE = (function(){
  var $ = function(i){ return document.getElementById(i); }, g = $("gate"), ocupado = false;
  function ligado(){ return !!PORTO.api; }
  function msg(t, ruim){ var m = $("gt-msg"); m.textContent = t || ""; m.className = "gt-msg" + (ruim ? " bad" : ""); }
  function travar(sim){ ocupado = sim; ["gt-u", "gt-p", "gt-go"].forEach(function(i){ $(i).disabled = sim || !ligado(); }); $("gt-porto").disabled = sim; }   /* a lista de portos fica livre mesmo com o porto desconectado */
  function pintarPortos(){
    var sel = $("gt-porto"), h = "";
    Object.keys(PORTOS_SISTEMA).forEach(function(k){ var p = PORTOS_SISTEMA[k]; h += '<option value="' + p.id + '"' + (p.id === PORTO.id ? " selected" : "") + '>' + p.nome + '</option>'; });
    sel.innerHTML = h;
    sel.onchange = function(){ if(sel.value !== PORTO.id) location.href = location.pathname + "?porto=" + sel.value; };   /* recarrega já configurado para o outro porto */
  }
  function pintar(){
    pintarPortos();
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
      ocupado = false; entrou(j); toast("Olá, " + j.nome + "!");
    }, function(e){ ocupado = false; pintar(); msg(e.message, true); $("gt-p").value = ""; $("gt-p").focus(); });
  }
  $("gt-go").onclick = entrar;
  $("gt-u").onkeydown = $("gt-p").onkeydown = function(e){ if(e.key === "Enter") entrar(); };
  $("gt-ver").onclick = function(){ var p = $("gt-p"), ver = p.type === "password"; p.type = ver ? "text" : "password"; this.textContent = ver ? "Ocultar" : "Mostrar"; };

  /* estado inicial */
  var publico = false, temToken = false;
  try{ publico = ligado() && /[?&]publico=1/.test(location.search); }catch(e){}
  try{ temToken = !!sessionStorage.getItem("lu_t_" + PORTO.id); }catch(e){}
  if(publico && !temToken) fechar();
  else{ pintarPortos(); if(temToken && ligado()){ ocupado = true; pintar(); msg("Verificando a sessão…"); } else pintar(); }
  return {abrir: abrir, fechar: fechar, livre: livre};
})();
