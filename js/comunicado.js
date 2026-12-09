/* Comunicado Importante em janela de destaque.
   · Aparece sozinho quando há comunicado, ao abrir o Line-up.
   · Fecha só no botão "Entendi" (ou na tecla Esc). Fechado, não volta a cada atualização dos dados
     nem ao entrar no sistema: só reaparece se o texto mudar (ou em uma nova sessão do navegador).
   · app.js chama Comunicado.mostrar(lista de textos) a cada leitura. */
(function(){
  var KEY = "lu_comunicado", el = null, aberto = false, textoAtual = "", ultimoFoco = null, trava = "";
  function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function limpa(t){ t = String(t||"").trim(); if(t && t === t.toUpperCase()){ t = t.toLowerCase(); t = t.charAt(0).toUpperCase()+t.slice(1); } return t; }
  function lido(){ try{ return sessionStorage.getItem(KEY) || ""; }catch(e){ return ""; } }
  function marca(v){ try{ if(v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); }catch(e){} }
  var ICO = '<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17.4" r=".7" fill="currentColor" stroke="none"/></svg>';
  function monta(){
    if(el) return;
    el = document.createElement("div"); el.id = "comu"; el.hidden = true; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "comu-t"); el.setAttribute("aria-describedby", "comu-x");
    el.innerHTML = '<div class="comu-card" tabindex="-1">'+
      '<div class="comu-bar"></div>'+
      '<div class="comu-top"><span class="comu-ico">'+ICO+'</span><div class="comu-eye">Atenção</div><h2 id="comu-t">Comunicado Importante!</h2><div class="comu-orn" aria-hidden="true"><i></i><b></b><i></i></div></div>'+
      '<div class="comu-body" id="comu-x"></div>'+
      '<div class="comu-foot"><button class="comu-ok" id="comu-ok" type="button">Entendi</button></div></div>';
    document.body.appendChild(el);
    el.querySelector("#comu-ok").onclick = fecha;
    document.addEventListener("keydown", function(e){
      if(!aberto) return;
      if(e.key === "Escape"){ e.preventDefault(); e.stopPropagation(); fecha(); }
      else if(e.key === "Tab"){ e.preventDefault(); el.querySelector("#comu-ok").focus(); }   /* o foco fica preso no "Entendi" */
    }, true);
  }
  function abre(txt){
    monta(); textoAtual = txt;
    el.querySelector("#comu-x").textContent = txt;
    if(aberto) return;
    ultimoFoco = document.activeElement; aberto = true; el.hidden = false;
    trava = document.body.style.overflow; document.body.style.overflow = "hidden";
    void el.offsetWidth; el.classList.add("on");
    setTimeout(function(){ var b = el.querySelector("#comu-ok"); if(b) b.focus({preventScroll:true}); }, 30);
  }
  function fecha(){
    if(!aberto) return;
    aberto = false; marca(textoAtual); el.classList.remove("on"); el.hidden = true; document.body.style.overflow = trava;
    try{ if(ultimoFoco && ultimoFoco.focus) ultimoFoco.focus({preventScroll:true}); }catch(e){}
  }
  window.Comunicado = {
    mostrar: function(lista){
      var txt = (lista || []).map(limpa).filter(Boolean).join("\n\n");
      if(!txt){ if(aberto){ aberto = true; fecha(); } marca(""); return; }   /* o comunicado foi retirado */
      if(aberto){ if(txt !== textoAtual) abre(txt); return; }
      if(lido() !== txt) abre(txt);
    }
  };
})();
