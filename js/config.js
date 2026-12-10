/* Configurações gerais do porto: nome, logotipo, endereço, contatos, responsável, berços e line-up público.
   Os dados ficam na aba CONFIG da planilha de cada porto (ver Code.gs) e chegam em j.cfg a cada leitura.
   Aqui eles são aplicados sobre os valores de js/portos-config.js; a última versão fica guardada no aparelho para a página abrir já certa. */
var CFG_ASSINA = "", CFG_ATUAL = {publico: true}, CFG_LOGO_PADRAO = "assets/logo/logo.png";
function cfgEsc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }

function cfgNoPorto(c){   /* o que veio da planilha vale mais que o padrão do arquivo; campo apagado na planilha fica vazio */
  if(!c) return;
  CFG_ATUAL = c;
  if(c.nome) PORTO.nome = c.nome;
  ["endereco", "telefones", "setor", "emails"].forEach(function(k){ if(k in c) PORTO[k] = c[k]; });
  if(c.resp) PORTO.responsavel = c.resp;
  if(c.bercos && c.bercos.length && !(typeof mapaTem === "function" && mapaTem())){ PORTO.bercos.length = 0; c.bercos.forEach(function(b){ PORTO.bercos.push(b); }); }
  if(typeof CONFIG !== "undefined"){
    CONFIG.endereco = PORTO.endereco; CONFIG.telefones = PORTO.telefones; CONFIG.setor = PORTO.setor; CONFIG.emails = PORTO.emails; CONFIG.responsavel = PORTO.responsavel;
  }
}
function cfgLogoPor(src){
  PORTO.logo = src;
  Array.prototype.forEach.call(document.querySelectorAll('img[data-logo], img[src*="assets/logo/logo.png"]'), function(im){ im.setAttribute("data-logo", ""); im.src = src; });
  var ic = document.querySelector('link[rel="icon"]'); if(ic) ic.href = src;
}
function cfgLogo(v){   /* a imagem só é baixada quando a versão muda; depois vem do aparelho */
  var ch = "dp_logo_" + PORTO.id;
  if(!v){ try{ localStorage.removeItem(ch); }catch(e){} cfgLogoPor(CFG_LOGO_PADRAO); return; }
  var c = null; try{ c = JSON.parse(localStorage.getItem(ch) || "null"); }catch(e){}
  if(c && c.v === v && c.data){ cfgLogoPor(c.data); return; }
  if(!PORTO.api) return;
  fetch(PORTO.api + (PORTO.api.indexOf("?") < 0 ? "?" : "&") + "acao=logo", {cache: "no-store"}).then(function(r){ return r.json(); }).then(function(j){
    if(j && j.ok && j.data){ try{ localStorage.setItem(ch, JSON.stringify({v: j.v, data: j.data})); }catch(e){} cfgLogoPor(j.data); }
  }).catch(function(){});
}
function cfgAplicar(c, desativado){   /* chamado a cada leitura do servidor */
  if(c){
    var ass = JSON.stringify(c);
    if(ass !== CFG_ASSINA){
      CFG_ASSINA = ass; cfgNoPorto(c);
      try{ localStorage.setItem("dp_cfg_" + PORTO.id, ass); }catch(e){}
      if(typeof PORTO_TEXTOS === "function") PORTO_TEXTOS();
      cfgLogo(c.logo_v);
      if(typeof renderSheetPorto === "function") renderSheetPorto();
      if(typeof renderRodape === "function") renderRodape();
      if(typeof renderAll === "function") renderAll();
    }
  }
  var g = document.getElementById("gate");
  if(desativado && !EDIT.on && window.GATE && g && g.hidden){ GATE.abrir(); GATE.aviso("O line-up público deste porto está desativado. Entre com seu usuário e senha."); }
}
(function(){   /* ao abrir: usa a última configuração guardada, sem esperar o servidor */
  var t = null; try{ t = localStorage.getItem("dp_cfg_" + PORTO.id); }catch(e){}
  if(!t) return;
  try{ var c = JSON.parse(t); CFG_ASSINA = t; cfgNoPorto(c); if(typeof PORTO_TEXTOS === "function") PORTO_TEXTOS(); cfgLogo(c.logo_v); }catch(e){}
})();

/* Imagem escolhida -> reduzida (até 320 px) e convertida no navegador, para caber na planilha */
function cfgImagem(file){
  return new Promise(function(ok, ruim){
    if(!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) return ruim(new Error("Use uma imagem PNG, JPG ou WebP."));
    var fr = new FileReader(); fr.onerror = function(){ ruim(new Error("Não consegui ler esta imagem.")); };
    fr.onload = function(){
      var im = new Image(); im.onerror = function(){ ruim(new Error("Esta imagem não pôde ser aberta.")); };
      im.onload = function(){
        var lado = 320, res = null;
        for(var t = 0; t < 5 && !res; t++){
          var k = Math.min(1, lado / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
          var cv = document.createElement("canvas"); cv.width = w; cv.height = h; cv.getContext("2d").drawImage(im, 0, 0, w, h);
          var d = cv.toDataURL("image/png");
          if(d.length > 140000){ var wp = cv.toDataURL("image/webp", 0.9); if(/^data:image\/webp/.test(wp) && wp.length < d.length) d = wp; }
          if(d.length <= 140000) res = d; else lado = Math.round(lado * 0.75);
        }
        res ? ok(res) : ruim(new Error("Esta imagem é complexa demais. Use um logotipo mais simples."));
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

function openConfig(){
  if(!(typeof EDIT !== "undefined" && EDIT.on && EDIT.admin)) return;
  var R = PORTO.responsavel || {}, novoLogo = null, tirarLogo = false;
  function campo(k, rot, val, extra, larg){ return '<label' + (larg ? ' class="w"' : '') + '><span>' + rot + '</span><input data-k="' + k + '" autocomplete="off" ' + (extra || "") + ' value="' + cfgEsc(val) + '"></label>'; }
  var d = dlg('<h2>Configurações do porto</h2><p>Dados do <b>' + cfgEsc(PORTO.nome) + '</b> que aparecem no cabeçalho, no rodapé, na ficha e na impressão. Só administradores alteram, e a mudança vale para todo mundo na hora.</p>' +
    '<div class="cf-logo"><img id="cf-img" alt="Logotipo do porto" src="' + cfgEsc(PORTO.logo || CFG_LOGO_PADRAO) + '"><div><b>Logotipo</b><small>PNG, JPG ou WebP. A imagem é reduzida automaticamente.</small>' +
    '<div class="btns"><button class="btn" id="cf-esc" type="button">Escolher imagem</button><button class="btn ghost" id="cf-rem" type="button">Usar o logotipo padrão</button></div>' +
    '<input type="file" id="cf-file" accept="image/png,image/jpeg,image/webp" hidden></div></div>' +
    '<div class="fg">' + campo("nome", "Nome do porto *", PORTO.nome, 'maxlength="60"', true) +
      campo("endereco", "Endereço", PORTO.endereco || "", 'maxlength="200"', true) +
      campo("telefones", "Telefone", PORTO.telefones || "", 'maxlength="120" inputmode="tel"') +
      campo("emails", "E-mail", PORTO.emails || "", 'maxlength="160" inputmode="email" autocapitalize="none" spellcheck="false"') +
      campo("setor", "Setor", PORTO.setor || "", 'maxlength="120"', true) + '</div>' +
    '<h3 class="cf-sec">Coordenador responsável</h3><p class="cf-nota">Aparece no cabeçalho enquanto ainda não há atualização registrada. Depois, a página mostra quem atualizou por último.</p>' +
    '<div class="fg">' + campo("resp_nome", "Nome", R.nome || "", 'maxlength="80"') + campo("resp_cargo", "Cargo", R.cargo || "", 'maxlength="80"') +
      campo("resp_email", "E-mail", R.email || "", 'maxlength="120" inputmode="email" autocapitalize="none" spellcheck="false"') + campo("resp_telefone", "Telefone", R.telefone || "", 'maxlength="40" inputmode="tel"') + '</div>' +
    '<h3 class="cf-sec">Berços</h3>' +
    '<label class="w"><span>Lista de berços do porto</span><textarea data-k="bercos" rows="2" maxlength="400" spellcheck="false">' + cfgEsc((PORTO.bercos || []).join(", ")) + '</textarea></label><p class="cf-nota">Separe por vírgula. Exemplo: 00-TA, 1, 2, 3. É esta lista que liga o campo Cais das embarcações ao mapa.</p>' +
    '<h3 class="cf-sec">Acesso público</h3>' +
    '<label class="chk"><input type="checkbox" id="cf-pub"' + (CFG_ATUAL.publico === false ? "" : " checked") + '><span><b>Permitir a consulta pública do line-up</b> — quem tem o link vê as embarcações sem entrar com usuário e senha</span></label>' +
    '<div class="msg" id="cfmsg"></div>' +
    '<div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn pri" id="cf-ok" type="button">Salvar configurações</button></div>', true);
  var img = d.querySelector("#cf-img"), file = d.querySelector("#cf-file");
  d.querySelector("#cf-esc").onclick = function(){ file.click(); };
  file.onchange = function(){
    var f = file.files && file.files[0]; if(!f) return; say("cfmsg", "Preparando a imagem…");
    cfgImagem(f).then(function(url){ novoLogo = url; tirarLogo = false; img.src = url; say("cfmsg", "Logotipo novo escolhido. Ele só vale depois de salvar."); }, function(e){ say("cfmsg", e.message, true); });
    file.value = "";
  };
  d.querySelector("#cf-rem").onclick = function(){ novoLogo = null; tirarLogo = true; img.src = CFG_LOGO_PADRAO; say("cfmsg", "O logotipo padrão volta a valer depois de salvar."); };
  d.querySelector("#cf-ok").onclick = function(){
    var c = {acao: "cfg_salvar", publico: d.querySelector("#cf-pub").checked};
    Array.prototype.forEach.call(d.querySelectorAll("[data-k]"), function(el){ c[el.getAttribute("data-k")] = el.value.trim(); });
    if(!c.nome){ say("cfmsg", "Escreva o nome do porto.", true); return; }
    if(novoLogo) c.logo = novoLogo; else if(tirarLogo) c.logo_remover = true;
    var bt = d.querySelector("#cf-ok"); bt.disabled = true; say("cfmsg", "Salvando…");
    post(c).then(function(j){
      if(novoLogo && j.cfg && j.cfg.logo_v){ try{ localStorage.setItem("dp_logo_" + PORTO.id, JSON.stringify({v: j.cfg.logo_v, data: novoLogo})); }catch(e){} }   /* já usa a imagem enviada, sem baixar de novo */
      d.close(); cfgAplicar(j.cfg); toast("Configurações salvas.");
    },
      function(e){ bt.disabled = false; say("cfmsg", e.message, true); });
  };
}
