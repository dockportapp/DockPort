/* Configurações gerais do porto: nome, logotipo, endereço, contatos, responsável, berços e line-up público.
   Os dados ficam na aba CONFIG da planilha de cada porto (ver Code.gs) e chegam em j.cfg a cada leitura.
   Aqui eles são aplicados sobre os valores de js/portos-config.js; a última versão fica guardada no aparelho para a página abrir já certa. */
var CFG_ASSINA = "", CFG_ATUAL = {publico: true}, CFG_LOGO_PADRAO = PORTO.logoPadrao || "assets/logo/logo.png";
function cfgEsc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }

function cfgNoPorto(c){   /* o que veio da planilha vale mais que o padrão do arquivo; campo apagado na planilha fica vazio */
  if(!c) return;
  CFG_ATUAL = c;
  if(c.nome){ PORTO.nome = c.nome; try{ localStorage.setItem("dp_nome_" + PORTO.id, c.nome); }catch(e){} }
  ["endereco", "telefones", "setor", "emails", "peso_min", "peso_max"].forEach(function(k){ if(k in c) PORTO[k] = c[k]; });
  if(c.resp) PORTO.responsavel = c.resp;
  window.DP_AGUA = c.agua !== false;   /* fundo animado: ligado, a menos que o administrador tenha desligado */
  if(window.AguaFundo) AguaFundo.ativar(window.DP_AGUA);
  var cr = c.cores || PORTO.cores || null;   /* cores escolhidas pelo administrador; sem elas, as do arquivo ou o azul original */
  CORES.aplicar(cr && cr.principal, cr && cr.destaque);
  if(typeof CONFIG !== "undefined"){
    CONFIG.endereco = PORTO.endereco; CONFIG.telefones = PORTO.telefones; CONFIG.setor = PORTO.setor; CONFIG.emails = PORTO.emails; CONFIG.responsavel = PORTO.responsavel;
  }
}
function cfgLogoPor(src){
  PORTO.logo = src;
  Array.prototype.forEach.call(document.querySelectorAll('img[data-logo], img[src*="assets/logo/logo.png"]'), function(im){ im.setAttribute("data-logo", ""); im.removeAttribute("data-logo-pend"); im.src = src; });
  var ic = document.querySelector('link[rel="icon"]'); if(ic) ic.href = src;
}
var CFG_LOGO_DOCK = "assets/logo/logo.png";   /* logo do DockPort: só entra se o porto não tiver logo nenhum (nem enviado em Configurações, nem logoPadrao próprio) */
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
      if(window.GATE) GATE.nomes();   /* o login mostra o nome e o link novos */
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
  if(PORTO.cores) CORES.aplicar(PORTO.cores.principal, PORTO.cores.destaque);
  /* logo do porto já na abertura, sem passar pelo do DockPort: 1) o último guardado neste aparelho; 2) o logoPadrao próprio do porto;
     3) o enviado em Configurações, buscado agora mesmo (sem esperar a leitura do line-up); 4) só se nada existir, o do DockPort */
  (function(){
    var guardado = null; try{ guardado = JSON.parse(localStorage.getItem("dp_logo_" + PORTO.id) || "null"); }catch(e){}
    function reserva(){ if(document.querySelector("img[data-logo-pend]")) cfgLogoPor(CFG_LOGO_PADRAO); }
    if(guardado && guardado.data) cfgLogoPor(guardado.data);
    else if(CFG_LOGO_PADRAO !== CFG_LOGO_DOCK) cfgLogoPor(CFG_LOGO_PADRAO);
    else if(PORTO.api){
      fetch(PORTO.api + (PORTO.api.indexOf("?") < 0 ? "?" : "&") + "acao=logo", {cache: "no-store"}).then(function(r){ return r.json(); }).then(function(j){
        if(j && j.ok && j.data){ try{ localStorage.setItem("dp_logo_" + PORTO.id, JSON.stringify({v: j.v, data: j.data})); }catch(e){} cfgLogoPor(j.data); }
        else reserva();
      }).catch(reserva);
      setTimeout(reserva, 7000);   /* rede lenta: não deixa o cabeçalho sem logo */
    } else reserva();
  })();
  var t = null; try{ t = localStorage.getItem("dp_cfg_" + PORTO.id); }catch(e){}
  if(!t) return;
  try{ var c = JSON.parse(t); CFG_ASSINA = t; cfgNoPorto(c); if(typeof PORTO_TEXTOS === "function") PORTO_TEXTOS(); if(window.GATE) GATE.nomes(); cfgLogo(c.logo_v); }catch(e){}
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

function openConfig(parte, aba){   /* "dados" (do porto), "sistema" ou "balanca"; o restante fica oculta, mas vai junto ao salvar, sem mudar */
  var bal = parte === "balanca", sis = parte === "sistema" || bal;   /* "balanca" (antigo) abre Configurações do sistema na aba Balança */
  if(!(typeof EDIT !== "undefined" && EDIT.on && EDIT.admin)) return;
  var R = PORTO.responsavel || {}, novoLogo = null, tirarLogo = false;
  function campo(k, rot, val, extra, larg){ return '<label' + (larg ? ' class="w"' : '') + '><span>' + rot + '</span><input data-k="' + k + '" autocomplete="off" ' + (extra || "") + ' value="' + cfgEsc(val) + '"></label>'; }
  var abaIni = aba || (bal ? "balanca" : "aparencia");
  var ABAS = [["aparencia", "Aparência"], ["acesso", "Acesso"], ["balanca", "Balança"], ["permissoes", "Permissões"]];
  function pn(id, conteudo){ var vis = sis ? id === abaIni : id === "dados"; return '<section class="cf-pn" data-pn="' + id + '"' + (vis ? "" : " hidden") + '>' + conteudo + '</section>'; }
  var abas = sis ? '<div class="cf-tabs" role="tablist" aria-label="Assuntos">' + ABAS.map(function(a){ return '<button type="button" role="tab" class="cf-tab" data-aba="' + a[0] + '" aria-selected="' + (a[0] === abaIni ? "true" : "false") + '">' + a[1] + '</button>'; }).join("") + '</div>' : "";
  var d = dlg('<div class="cf"><h2>' + (sis ? 'Configurações do sistema' : 'Dados e informações do porto') + '</h2><p class="cf-lead">' + (sis ? 'Aparência, acesso e balança · <b>' + cfgEsc(PORTO.nome) + '</b>' : 'Dados · <b>' + cfgEsc(PORTO.nome) + '</b> · aparecem no cabeçalho, no rodapé, na ficha e na impressão') + '. Só administradores alteram.' + (sis ? ' As configurações gravadas valem para todos na hora; a leitura do indicador (aba Balança) vale só para este computador.' : ' A mudança vale para todo mundo na hora.') + '</p>' + abas +
    pn("dados", '<div class="cf-card"><h3 class="cf-sec">Logotipo</h3>' + '<div class="cf-logo"><img id="cf-img" alt="Logotipo do porto" src="' + cfgEsc(PORTO.logo || CFG_LOGO_PADRAO) + '"><div><b>Logotipo</b><small>PNG, JPG ou WebP. A imagem é reduzida automaticamente.</small>' +
    '<div class="btns"><button class="btn" id="cf-esc" type="button">Escolher imagem</button><button class="btn ghost" id="cf-rem" type="button">Usar o logotipo padrão</button></div>' +
    '<input type="file" id="cf-file" accept="image/png,image/jpeg,image/webp" hidden></div></div>' + '</div>' +
      '<div class="cf-card"><h3 class="cf-sec">Identificação</h3>' + '<div class="fg">' + campo("nome", "Nome do porto *", PORTO.nome, 'maxlength="60"', true) +
      campo("endereco", "Endereço", PORTO.endereco || "", 'maxlength="200"', true) +
      campo("telefones", "Telefone", PORTO.telefones || "", 'maxlength="120" inputmode="tel"') +
      campo("emails", "E-mail", PORTO.emails || "", 'maxlength="160" inputmode="email" autocapitalize="none" spellcheck="false"') +
      campo("setor", "Setor", PORTO.setor || "", 'maxlength="120"', true) + '</div>' +
    '</div><div class="cf-card"><h3 class="cf-sec">Coordenador responsável</h3><p class="cf-nota">Aparece no cabeçalho enquanto ainda não há atualização registrada. Depois, a página mostra quem atualizou por último.</p>' +
    '<div class="fg">' + campo("resp_nome", "Nome", R.nome || "", 'maxlength="80"') + campo("resp_cargo", "Cargo", R.cargo || "", 'maxlength="80"') +
      campo("resp_email", "E-mail", R.email || "", 'maxlength="120" inputmode="email" autocapitalize="none" spellcheck="false"') + campo("resp_telefone", "Telefone", R.telefone || "", 'maxlength="40" inputmode="tel"') + '</div>' + '</div>') +
    pn("aparencia", '<div class="cf-card"><h3 class="cf-sec">Cores do sistema</h3>' + '<p class="cf-nota">Escolha as duas cores do porto. A <b>principal</b> pinta o cabeçalho, os botões e os títulos; a de <b>destaque</b> dá os frisos e os detalhes claros. Para manter o visual premium do sistema, só valem tons suaves e sóbrios: se escolher uma cor muito forte, ela é ajustada sozinha para um tom discreto. Vale para o line-up público e para a área logada. As cores de situação (atracada, fundeada…) não mudam.</p>' +
    '<div class="cf-pal" id="cf-pal" role="group" aria-label="Paletas prontas">' + CORES.PRESETS.map(function(q, i){ return '<button type="button" class="cf-pre" data-pre="' + i + '" aria-pressed="false"><i style="background:' + q.p + '"></i><i style="background:' + q.d + '"></i><span>' + cfgEsc(q.nome) + '</span></button>'; }).join("") + '</div>' +
    '<div class="cf-cores">' +
      '<label class="cf-cor"><span>Cor principal</span><span class="cf-cor-in"><input type="color" id="cf-cp" aria-label="Escolher a cor principal"><input type="text" id="cf-hp" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-label="Código da cor principal"></span></label>' +
      '<label class="cf-cor"><span>Cor de destaque</span><span class="cf-cor-in"><input type="color" id="cf-cd" aria-label="Escolher a cor de destaque"><input type="text" id="cf-hd" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-label="Código da cor de destaque"></span></label>' +
    '</div>' +
    '<div class="cf-prev" id="cf-prev" aria-hidden="true"><div class="pv-top"><span class="pv-dot"></span><b>Line-up do porto</b><em>Prévia</em></div><div class="pv-faixa"></div>' +
      '<div class="pv-corpo"><div class="pv-tabs"><span class="on">Atracadas</span><span>Fundeadas</span><span>Previstas</span></div>' +
      '<div class="pv-lin"><b>MV EXEMPLO</b><i>Berço 3</i><u>Ver detalhes →</u><span class="pv-btn">Entrar</span></div></div></div>' +
    '<div class="cf-av" id="cf-av" role="status"></div>' +
    '<div class="btns cf-rest"><button class="btn ghost" id="cf-padrao" type="button">Restaurar as cores padrão</button></div>' + '</div>' +
      '<div class="cf-card"><h3 class="cf-sec">Fundo da tela</h3>' +
      '<label class="chk"><input type="checkbox" id="cf-agua"' + (CFG_ATUAL.agua === false ? "" : " checked") + '><span><b>Fundo animado (ondas de água)</b> — desmarque para deixar o fundo liso, sem animação. Vale para todos os usuários e deixa o sistema mais leve em aparelhos mais simples</span></label></div>') +
    pn("acesso", '<div class="cf-card"><h3 class="cf-sec">Acesso público</h3>' +
      '<label class="chk"><input type="checkbox" id="cf-pub"' + (CFG_ATUAL.publico === false ? "" : " checked") + '><span><b>Permitir a consulta pública do line-up</b> — quem tem o link vê as embarcações sem entrar com usuário e senha</span></label></div>') +
    pn("balanca", '<div class="cf-card"><h3 class="cf-sec">Faixa de peso</h3><p class="cf-nota">Peso esperado nas pesagens (kg). Fora dela, a balança pede confirmação. Vale para todos e é gravada com o botão <b>Salvar configurações</b>, no fim da página.</p><div class="fg">' + campo("peso_min", "Peso mínimo", PORTO.peso_min || "", 'inputmode="numeric"') + campo("peso_max", "Peso máximo", PORTO.peso_max || "", 'inputmode="numeric"') + '</div></div>' +
      '<div class="cf-card"><h3 class="cf-sec">Leitura automática do indicador</h3><p class="cf-nota">Conexão com o indicador desta balança, diagnóstico e ajustes finos. Vale só para <b>este computador</b> e tem o botão próprio <b>Salvar leitura da balança</b>.</p><div id="cf-bal"></div></div>') +
    pn("permissoes", '<div class="cf-card cf-breve"><h3 class="cf-sec">Permissões dos usuários</h3><p class="cf-nota">Aqui ficará o controle do que cada perfil pode ver e fazer em cada área (Portaria, Balança, Line-up, Cadastros, Relatórios, EDI…), junto com a gestão de usuários do administrador.</p><p class="cf-breve-tag">Em breve — a organização das permissões será feita quando o sistema estiver montado. Por enquanto, as permissões continuam como estão (Usuários, no menu do usuário).</p></div>') +
    '<div class="msg" id="cfmsg"></div>' +
    '<div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn pri" id="cf-ok" type="button">Salvar configurações</button></div></div>', true);
  var balFecha = null;
  function balLiga(){ if(balFecha || !window.BALAUTO) return; var h = d.querySelector("#cf-bal"); if(h) balFecha = BALAUTO.configurar(h); }
  function vaiAba(k){
    Array.prototype.forEach.call(d.querySelectorAll(".cf-pn"), function(x){ x.hidden = x.getAttribute("data-pn") !== k; });
    Array.prototype.forEach.call(d.querySelectorAll(".cf-tab"), function(b){ b.setAttribute("aria-selected", b.getAttribute("data-aba") === k ? "true" : "false"); });
    if(k === "balanca") balLiga();
  }
  var tb = d.querySelector(".cf-tabs"); if(tb) tb.onclick = function(e){ var b = e.target.closest("[data-aba]"); if(b) vaiAba(b.getAttribute("data-aba")); };
  d.addEventListener("close", function(){ if(balFecha) balFecha(); });
  if(sis && abaIni === "balanca") balLiga();
  var img = d.querySelector("#cf-img"), file = d.querySelector("#cf-file");
  d.querySelector("#cf-esc").onclick = function(){ file.click(); };
  file.onchange = function(){
    var f = file.files && file.files[0]; if(!f) return; say("cfmsg", "Preparando a imagem…");
    cfgImagem(f).then(function(url){ novoLogo = url; tirarLogo = false; img.src = url; say("cfmsg", "Logotipo novo escolhido. Ele só vale depois de salvar."); }, function(e){ say("cfmsg", e.message, true); });
    file.value = "";
  };
  d.querySelector("#cf-rem").onclick = function(){ novoLogo = null; tirarLogo = true; img.src = CFG_LOGO_PADRAO; say("cfmsg", "O logotipo padrão volta a valer depois de salvar."); };
  /* cores: prévia ao vivo, paletas prontas e conferência de contraste */
  var padraoPorto = PORTO.cores || CORES.PADRAO, ini = CFG_ATUAL.cores || padraoPorto, corP = ini.principal.toUpperCase(), corD = ini.destaque.toUpperCase();
  var pv = d.querySelector("#cf-prev"), cP = d.querySelector("#cf-cp"), hP = d.querySelector("#cf-hp"), cD = d.querySelector("#cf-cd"), hD = d.querySelector("#cf-hd"), btOk = d.querySelector("#cf-ok"), av = d.querySelector("#cf-av");
  function hexDe(t){ t = String(t || "").trim(); if(t && t.charAt(0) !== "#") t = "#" + t; return CORES.ok(t) ? t.toUpperCase() : null; }
  var ajustou = false;   /* a cor escolhida foi suavizada para caber no visual sóbrio */
  function pintaCores(digitando){
    var bom = CORES.legivel(corP);
    pv.setAttribute("style", CORES.texto(corP, corD));
    cP.value = corP.toLowerCase(); cD.value = corD.toLowerCase();
    if(digitando !== "p") hP.value = corP; if(digitando !== "d") hD.value = corD;
    Array.prototype.forEach.call(d.querySelectorAll("[data-pre]"), function(b){ var q = CORES.PRESETS[+b.getAttribute("data-pre")]; b.setAttribute("aria-pressed", q.p.toUpperCase() === corP && q.d.toUpperCase() === corD ? "true" : "false"); });
    av.className = "cf-av" + (bom ? (ajustou ? " info" : "") : " bad");
    av.textContent = !bom ? "Esta cor principal é clara demais: o texto branco do cabeçalho e dos botões ficaria difícil de ler. Escolha um tom mais escuro." : (ajustou ? "Ajustamos o tom para manter o visual sóbrio e premium do sistema." : "");
    btOk.disabled = !bom;
  }
  function escolhe(papel, h, digitando){   /* aplica a cor já suavizada */
    var t = CORES.domar(h, papel); ajustou = t !== h.toUpperCase();
    if(papel === "p") corP = t; else corD = t;
    pintaCores(ajustou ? null : digitando);
  }
  cP.oninput = function(){ escolhe("p", cP.value); };
  cD.oninput = function(){ escolhe("d", cD.value); };
  hP.oninput = function(){ var h = hexDe(hP.value); if(h) escolhe("p", h, "p"); };
  hD.oninput = function(){ var h = hexDe(hD.value); if(h) escolhe("d", h, "d"); };
  hP.onblur = hD.onblur = function(){ pintaCores(); };
  d.querySelector("#cf-pal").onclick = function(e){ var b = e.target.closest("[data-pre]"); if(!b) return; var q = CORES.PRESETS[+b.getAttribute("data-pre")]; corP = q.p.toUpperCase(); corD = q.d.toUpperCase(); ajustou = false; pintaCores(); };
  d.querySelector("#cf-padrao").onclick = function(){ corP = padraoPorto.principal.toUpperCase(); corD = padraoPorto.destaque.toUpperCase(); ajustou = false; pintaCores(); say("cfmsg", "As cores padrão voltam a valer depois de salvar."); };
  pintaCores();
  d.querySelector("#cf-ok").onclick = function(){
    var c = {acao: "cfg_salvar", publico: d.querySelector("#cf-pub").checked, agua: d.querySelector("#cf-agua").checked};
    var igual = corP === padraoPorto.principal.toUpperCase() && corD === padraoPorto.destaque.toUpperCase();
    if(!CORES.legivel(corP)){ say("cfmsg", "Escolha uma cor principal mais escura.", true); return; }
    c.cor_principal = igual ? "" : corP; c.cor_destaque = igual ? "" : corD;   /* vazio = volta às cores padrão do porto */
    Array.prototype.forEach.call(d.querySelectorAll("[data-k]"), function(el){ c[el.getAttribute("data-k")] = el.value.trim(); });
    if(!c.nome){ say("cfmsg", "Escreva o nome do porto.", true); return; }
    if(novoLogo) c.logo = novoLogo; else if(tirarLogo) c.logo_remover = true;
    var bt = d.querySelector("#cf-ok"); bt.disabled = true; say("cfmsg", "Salvando…");
    post(c).then(function(j){
      if(novoLogo && j.cfg && j.cfg.logo_v){ try{ localStorage.setItem("dp_logo_" + PORTO.id, JSON.stringify({v: j.cfg.logo_v, data: novoLogo})); }catch(e){} }   /* já usa a imagem enviada, sem baixar de novo */
      d.close(); cfgAplicar(j.cfg);
      if(!c.agua && !(j.cfg && "agua" in j.cfg)) toast("Configurações salvas, mas o fundo animado continua ligado: o Apps Script deste porto precisa ser atualizado (ver README).", true);
      else if(c.cor_principal && !(j.cfg && j.cfg.cores)) toast("Configurações salvas, mas as cores não foram gravadas: o Apps Script deste porto precisa ser atualizado (ver README).", true);
      else toast("Configurações salvas.");
    },
      function(e){ bt.disabled = false; say("cfmsg", e.message, true); });
  };
}
