/* Acesso rápido: o brilho do cartão acompanha o ponteiro (só enfeite; sem isso os atalhos funcionam igual). */
(function(){
  if(!window.matchMedia || !matchMedia("(hover:hover)").matches) return;
  var g = document.getElementById("lk-grid"); if(!g) return;
  g.addEventListener("pointermove", function(e){
    var c = e.target.closest ? e.target.closest(".lk-card") : null; if(!c) return;
    var r = c.getBoundingClientRect();
    c.style.setProperty("--mx", (e.clientX - r.left) + "px"); c.style.setProperty("--my", (e.clientY - r.top) + "px");
  });
})();

/* ===== Acesso rápido editável (só administrador, no modo edição) =====
   Os 10 atalhos originais continuam no index.html (servem de padrão e de plano B). Quando a aba LINKS da planilha tem atalhos,
   a lista que vem do servidor (j.links, ver Code.gs) substitui os do HTML. Quem não é administrador só vê os cartões, como antes. */
var LK_PADRAO = null, LK_ATUAL = null, LK_ASSINA = "", LK_EDIT = false;
var LK_LAPIS = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 19.8l.9-3.9L16.6 4.4a2 2 0 0 1 2.8 2.8L7.9 18.9z"/><path d="M14.6 6.4l3 3"/></svg>';
var LK_ELO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
function lkEsc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function lkUrlOk(u){ return /^https?:\/\/[^\s<>"']+$/i.test(String(u || "")); }
function lkLerDom(){   /* os cartões que estão na página agora, no formato da lista */
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll("#lk-grid .lk-card"), function(a){
    var im = a.querySelector("img.lk-logo"), tx = a.querySelector(".lk-tx"), b = tx && tx.querySelector("b"), sp = tx && tx.querySelector("span"), em = tx && tx.querySelector("em");
    out.push({nome: b ? b.textContent : "", desc: sp ? sp.textContent : "", etiqueta: em ? em.textContent : "", url: a.getAttribute("href") || "", icone: im ? (im.getAttribute("src") || "").replace(/\?.*$/, "") : ""});
  });
  return out;
}
function lkCartao(l, i){
  var logo = l.icone ? '<img class="lk-logo" src="' + lkEsc(l.icone) + '" alt="" loading="lazy" decoding="async">' : LK_ELO;
  return '<li><a class="lk-card" href="' + lkEsc(lkUrlOk(l.url) ? l.url : "#") + '" target="_blank" rel="noopener noreferrer" aria-label="' + lkEsc(l.nome) + ' (abre em nova guia)">' +
    '<span class="lk-ic' + (l.icone ? ' lk-ic--logo' : '') + '" aria-hidden="true">' + logo + '</span>' +
    '<span class="lk-tx"><b>' + lkEsc(l.nome) + '</b>' + (l.desc ? '<span>' + lkEsc(l.desc) + '</span>' : '') + (l.etiqueta ? '<em>' + lkEsc(l.etiqueta) + '</em>' : '') + '</span>' +
    '<span class="lk-go" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></svg></span></a>' +
    (LK_EDIT ? '<button class="lk-ed" type="button" data-i="' + i + '" title="Editar este atalho" aria-label="Editar o atalho ' + lkEsc(l.nome) + '">' + LK_LAPIS + '</button>' : '') + '</li>';
}
function lkPintar(){
  var g = document.getElementById("lk-grid"); if(!g) return;
  var lista = LK_ATUAL || LK_PADRAO || [];
  var ass = JSON.stringify(lista) + (LK_EDIT ? "|e" : "");
  var head = document.querySelector(".f-lk-head"), bt = document.getElementById("lk-edit");
  if(LK_EDIT && head && !bt){
    bt = document.createElement("button"); bt.id = "lk-edit"; bt.type = "button"; bt.className = "lk-edit-btn";
    bt.innerHTML = LK_LAPIS + " Editar atalhos"; bt.addEventListener("click", function(){ linksEditor(); }); head.appendChild(bt);
  }
  if(bt) bt.hidden = !LK_EDIT;
  if(ass === LK_ASSINA) return;   /* nada mudou: não redesenha (evita repetir a animação a cada leitura) */
  LK_ASSINA = ass;
  g.innerHTML = lista.map(lkCartao).join("");
}
function linksAplicar(lista){   /* chamado a cada leitura do servidor; lista vazia/ausente = atalhos do index.html */
  LK_ATUAL = (Array.isArray(lista) && lista.length) ? lista.filter(function(l){ return l && l.nome && lkUrlOk(l.url); }) : null;
  if(LK_ATUAL && !LK_ATUAL.length) LK_ATUAL = null;
  lkPintar();
}
function linksModo(){
  LK_EDIT = !!(typeof EDIT !== "undefined" && EDIT.on && EDIT.admin);
  lkPintar();
}
function linksEditor(foco){
  if(!(typeof EDIT !== "undefined" && EDIT.on && EDIT.admin)) return;
  var L = (LK_ATUAL || LK_PADRAO || []).map(function(l){ return {nome: l.nome, desc: l.desc || "", etiqueta: l.etiqueta || "", url: l.url, icone: l.icone || ""}; });
  var d = dlg('<h2>Acesso rápido</h2><p>Os atalhos que aparecem no rodapé da página, na ordem em que aparecem. Só administradores alteram. A mudança vale para todo mundo na hora.</p>' +
    '<div id="lkl" class="lkl"></div>' +
    '<div class="btns lktop"><button class="btn" id="lk-add" type="button">+ Adicionar atalho</button><button class="btn ghost" id="lk-rst" type="button">Restaurar padrão</button></div>' +
    '<div class="msg" id="lkmsg"></div>' +
    '<div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn pri" id="lk-ok" type="button">Salvar atalhos</button></div>', true);
  function ler(){
    Array.prototype.forEach.call(d.querySelectorAll(".lkr"), function(r, i){
      ["nome", "desc", "etiqueta", "url"].forEach(function(k){ L[i][k] = r.querySelector('[data-k="' + k + '"]').value.trim(); });
    });
  }
  function pintar(f){
    d.querySelector("#lkl").innerHTML = L.map(function(l, i){
      return '<div class="lkr" data-i="' + i + '"><div class="lkr-h"><span class="lkr-n">' + (i + 1) + '</span>' +
        '<span class="lkr-t">' + lkEsc(l.nome || "Novo atalho") + '</span>' +
        '<span class="lkr-b"><button type="button" class="btn ico" data-a="up" data-i="' + i + '" title="Mover para cima"' + (i === 0 ? " disabled" : "") + '>↑</button>' +
        '<button type="button" class="btn ico" data-a="down" data-i="' + i + '" title="Mover para baixo"' + (i === L.length - 1 ? " disabled" : "") + '>↓</button>' +
        '<button type="button" class="btn ico dng" data-a="del" data-i="' + i + '" title="Remover este atalho">✕</button></span></div>' +
        '<div class="fg"><label><span>Nome *</span><input data-k="nome" maxlength="60" autocomplete="off" value="' + lkEsc(l.nome) + '"></label>' +
        '<label><span>Etiqueta (texto pequeno, opcional)</span><input data-k="etiqueta" maxlength="40" autocomplete="off" value="' + lkEsc(l.etiqueta) + '"></label>' +
        '<label class="w"><span>Endereço (link) *</span><input data-k="url" type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://" value="' + lkEsc(l.url) + '"></label>' +
        '<label class="w"><span>Descrição (opcional)</span><input data-k="desc" maxlength="140" autocomplete="off" value="' + lkEsc(l.desc) + '"></label></div></div>';
    }).join("");
    if(f != null){ var r = d.querySelector('.lkr[data-i="' + f + '"]'); if(r){ r.scrollIntoView({block: "center"}); var inp = r.querySelector('[data-k="' + (L[f].nome ? "url" : "nome") + '"]'); if(inp) inp.focus(); } }
  }
  d.addEventListener("click", function(e){
    var b = e.target.closest("[data-a]"); if(!b) return;
    ler(); var i = +b.getAttribute("data-i"), a = b.getAttribute("data-a");
    if(a === "up" && i > 0){ L.splice(i - 1, 0, L.splice(i, 1)[0]); pintar(i - 1); }
    else if(a === "down" && i < L.length - 1){ L.splice(i + 1, 0, L.splice(i, 1)[0]); pintar(i + 1); }
    else if(a === "del"){ if(L.length <= 1){ say("lkmsg", "Mantenha pelo menos um atalho.", true); return; } L.splice(i, 1); pintar(); say("lkmsg", ""); }
  });
  d.querySelector("#lk-add").onclick = function(){
    if(L.length >= 30){ say("lkmsg", "No máximo 30 atalhos.", true); return; }
    ler(); L.push({nome: "", desc: "", etiqueta: "", url: "", icone: ""}); pintar(L.length - 1); say("lkmsg", "");
  };
  function enviar(corpo, ok){
    var bt = d.querySelector("#lk-ok"); bt.disabled = true; d.querySelector("#lk-rst").disabled = true; say("lkmsg", "Salvando…");
    post(corpo).then(function(j){ d.close(); linksAplicar(j.links); toast(ok); },
      function(er){ bt.disabled = false; d.querySelector("#lk-rst").disabled = false; say("lkmsg", er.message, true); });
  }
  d.querySelector("#lk-rst").onclick = function(){
    if(!confirm("Voltar aos atalhos originais da página? Os atalhos que você editou deixam de aparecer.")) return;
    enviar({acao: "links_salvar", restaurar: true}, "Atalhos originais restaurados.");
  };
  d.querySelector("#lk-ok").onclick = function(){
    ler();
    for(var i = 0; i < L.length; i++){
      if(!L[i].nome){ say("lkmsg", "Atalho " + (i + 1) + ": escreva o nome.", true); return; }
      if(!lkUrlOk(L[i].url)){ say("lkmsg", "Atalho " + (i + 1) + " (" + L[i].nome + "): o endereço precisa começar com http:// ou https://.", true); return; }
    }
    enviar({acao: "links_salvar", links: L}, "Atalhos atualizados.");
  };
  pintar(foco);
}
(function(){
  var g = document.getElementById("lk-grid"); if(!g) return;
  LK_PADRAO = lkLerDom(); LK_ASSINA = JSON.stringify(LK_PADRAO);
  g.addEventListener("click", function(e){   /* o lápis fica FORA do link: clicar nele não abre o site */
    var b = e.target.closest ? e.target.closest(".lk-ed") : null; if(!b) return;
    e.preventDefault(); linksEditor(+b.getAttribute("data-i"));
  });
})();
