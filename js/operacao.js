/* DockPort · js/operacao.js: balança, pré-gate e portaria.
   Reúne, NA MESMA ORDEM de antes: balanca-auto.js, balanca.js, pregate-destino.js, portaria.js. */

/* ################################ balanca-auto.js ################################ */
/* LEITURA AUTOMÁTICA DA BALANÇA — parte da tela (js/balanca-auto.js). Vem do SISPLAN OFF (js/balanca.js do app Electron).

   - Cadastro em Configurações do sistema › Balança (só administrador): quantas balanças forem precisas, cada uma com a sua conexão
     e a sua chave de leitura automática. A tela de pesagem não liga nem desliga nada.
   - Na janela de pesagem, a balança escolhida define de onde vem o peso: o campo é preenchido quando estabiliza e fica TRAVADO (campo verde).
     Sem sinal, o campo é liberado para digitar. Com a leitura desativada, o peso é digitado.
   - Depois de uma pesagem automática, o próximo preenchimento só acontece depois que a balança esvaziar (evita pegar o veículo anterior).
   - O peso gravado leva a origem (Balança ou Manual) nas colunas "Origem da 1ª/2ª pesagem" de MOVIMENTOS.
   - A configuração é DESTE computador (guardada no navegador): cada balança tem o seu cabo e o seu IP.
   Leitura dos quadros: js/balanca-leitor.js. */
var BALAUTO = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var CHAVE = "dockport_balanca_" + PORTO.id;
  var B = {cfg: null, leitor: null, estado: "parado", msg: "", amostra: null, subs: [], raw: null, sel: null, teste: null, portas: {}, gasto: {}, voltou: false, redet: 0};

  /* ---------- configuração (por computador): uma lista de balanças, cada uma com a sua ---------- */
  function novoId() { return "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function urlOk(u) { return /^wss?:\/\/[\w.\-]+(:\d{1,5})?(\/\S*)?$/.test(u); }
  function ipOk(ip) { return /^(\d{1,3}\.){3}\d{1,3}$/.test(ip) && ip.split(".").every(function (n) { return +n <= 255; }); }
  function balPadrao() {
    return {id: novoId(), nome: "", ativa: false, transporte: "ponte", ip: "", porta: 9000, ponteUrl: "ws://127.0.0.1:9100", serial: {baud: "auto", formato: "auto", ultimo: null},
      opcoes: {quadrosIguais: 8, usarBitMovimento: true, campoPeso: "primeiro", pesoMin: 500}};   /* pesoMin: abaixo disso a balança é considerada vazia */
  }
  function balanca(x) {
    var d = balPadrao(); if (!x || typeof x !== "object") return d;
    if (typeof x.id === "string" && x.id) d.id = x.id;
    if (typeof x.nome === "string") d.nome = x.nome.trim().slice(0, 60);
    d.ativa = x.ativa === true;
    if (x.transporte === "serial" || x.transporte === "ponte") d.transporte = x.transporte;
    if (typeof x.ip === "string" && ipOk(x.ip.trim())) d.ip = x.ip.trim();
    var p = Number(x.porta); if (p >= 1 && p <= 65535 && p % 1 === 0) d.porta = p;
    if (typeof x.ponteUrl === "string" && urlOk(x.ponteUrl.trim())) d.ponteUrl = x.ponteUrl.trim();
    var s = x.serial; if (s && typeof s === "object") {
      if (BALLEIT.VELOCIDADES.indexOf(Number(s.baud)) >= 0) d.serial.baud = Number(s.baud);
      if (BALLEIT.FORMATOS[s.formato]) d.serial.formato = s.formato;
      if (s.ultimo && s.ultimo.baud) d.serial.ultimo = s.ultimo;
    }
    var o = x.opcoes; if (o) {
      var q = Number(o.quadrosIguais); if (q >= 2 && q <= 50 && q % 1 === 0) d.opcoes.quadrosIguais = q;
      if (typeof o.usarBitMovimento === "boolean") d.opcoes.usarBitMovimento = o.usarBitMovimento;
      if (o.campoPeso === "segundo") d.opcoes.campoPeso = "segundo";
      var m = Number(o.pesoMin); if (m >= 0 && m <= 50000) d.opcoes.pesoMin = Math.round(m);
    }
    return d;
  }
  function mescla(x) {
    var r = {balancas: [], atual: ""}; if (!x || typeof x !== "object") return r;
    if (Array.isArray(x.balancas)) { r.balancas = x.balancas.map(balanca); r.atual = String(x.atual || ""); return r; }
    if (x.lados) {   /* configuração antiga (Lado Terra / Lado Mar): vira duas balanças */
      ["terra", "mar"].forEach(function (l) {
        var b = x.lados[l]; if (!b) return;
        r.balancas.push(balanca(Object.assign({}, b, {id: l, ativa: x.ativa === true, ponteUrl: x.ponteUrl, opcoes: x.opcoes})));
      });
      r.atual = x.lado === "mar" ? "mar" : "terra";
    }
    return r;
  }
  function carrega() { var x = null; try { x = JSON.parse(localStorage.getItem(CHAVE) || "null"); } catch (e) {} B.cfg = mescla(x); }
  function guarda() { try { localStorage.setItem(CHAVE, JSON.stringify(B.cfg)); return true; } catch (e) { return false; } }
  carrega();
  function porId(id) { return B.cfg.balancas.filter(function (b) { return b.id === id; })[0] || null; }
  function atual() { return B.teste || porId(B.sel); }
  function lendo() { var b = atual(); return b && (B.teste || b.ativa) ? b : null; }
  function norm(t) { return String(t || "").trim().toUpperCase(); }

  var ESPERA_SINAL = 6000;   /* ms "conectando" antes de liberar a digitação */

  /* ---------- o leitor (um só por aba) ---------- */
  function ajusta() {
    var b = lendo();
    var ass = b ? JSON.stringify([b.id, b.transporte, b.ip, b.porta, b.serial.baud, b.serial.formato, b.ponteUrl, b.opcoes, B.redet]) : "";
    if (B.leitor && B.leitor._ass !== ass) { B.leitor.descartar(); B.leitor = null; B.estado = "parado"; B.msg = ""; B.amostra = null; }
    if (b && !B.leitor) {
      B.voltou = true;
      B.leitor = new BALLEIT.Leitor({
        lado: b.id, transporte: b.transporte, serial: {baud: b.serial.baud, formato: b.serial.formato, ultimo: b.serial.ultimo}, ponte: {url: b.ponteUrl, ip: b.ip, porta: b.porta}, opcoes: b.opcoes,
        onStatus: function (s) { B.estado = s.estado; B.msg = s.msg || ""; if (s.estado !== "ok") B.amostra = null; avisa(); },
        onDados: function (a) {
          B.amostra = a; B.estado = "ok";
          if (a.valido && a.estavel) {   /* balança vazia (ou, ao voltar a ela, com outro peso): libera o próximo preenchimento */
            if (a.peso < b.opcoes.pesoMin || (B.voltou && Math.abs(a.peso - B.gasto[b.id]) > 100)) delete B.gasto[b.id];
            B.voltou = false;
          }
          avisa();
        },
        onRaw: function (r) { if (B.raw) B.raw(r); },
        onSerialDetectada: function (i) { b.serial.ultimo = i; guarda(); }
      });
      B.leitor._ass = ass; B.leitor.iniciar(B.portas[b.id]);
    }
  }
  function avisa() { B.subs = B.subs.filter(function (f) { try { return f() !== false; } catch (e) { return false; } }); }
  function assina(f) { B.subs.push(f); f(); }
  function parar() { B.teste = null; B.raw = null; B.gasto = {}; if (B.leitor) { B.leitor.descartar(); B.leitor = null; } B.estado = "parado"; B.amostra = null; B.subs = []; }

  /* ao abrir a tela da Balança: já conecta na última balança usada que tenha a leitura ativada */
  function liga() {
    carrega();
    var u = porId(B.cfg.atual), a = u && u.ativa ? u : B.cfg.balancas.filter(function (b) { return b.ativa; })[0];
    B.sel = a ? a.id : null; ajusta();
  }
  /* balança escolhida na janela de pesagem: vale a configuração com o mesmo nome do cadastro.
     Com uma só balança configurada e no máximo uma no cadastro, o nome não precisa coincidir. */
  function usa(nome, noCadastro) {
    var l = B.cfg.balancas, m = l.filter(function (b) { return norm(b.nome) === norm(nome); })[0];
    if (!m && l.length === 1 && noCadastro <= 1) m = l[0];
    B.sel = m ? m.id : null;
    if (m) { B.cfg.atual = m.id; guarda(); }
    ajusta(); avisa();
  }
  function nomeAtual() { var b = porId(B.sel); return b ? b.nome : ""; }

  function fmt(n) { return Number(n).toLocaleString("pt-BR"); }
  function resumo() {   /* texto do estado para a janela de pesagem */
    var c = lendo(), a = B.amostra;
    if (!c) return {t: "Leitura automática desligada: os pesos são digitados.", cor: "off", peso: "", est: ""};
    var nome = c.nome || "sem nome";
    if (B.estado === "ok" && a) {
      var est = !a.valido ? (a.sobrecarga ? "sobrecarga" : "leitura inválida") : a.movimento ? "em movimento" : a.estavel ? (a.peso < c.opcoes.pesoMin ? "balança vazia" : "estável") : "pesando…";
      return {t: nome, cor: a.valido && a.estavel ? "ok" : "esp", peso: fmt(a.peso) + " kg", est: est};
    }
    if (B.estado === "erro" || B.estado === "sem_dados") return {t: "Sem sinal da balança (" + nome + "): digite o peso.", cor: "erro", peso: "", est: B.msg};
    return {t: "Conectando à balança (" + nome + ")…", cor: "esp", peso: "", est: B.msg};
  }

  /* ---------- campo de peso da janela de pesagem ---------- */
  /* el = <input> do peso; op.info = elemento de texto do estado; op.ignoraArmado = pode repetir o veículo que ainda está na balança (veículo rodando, 2ª pesagem).
     Devolve {origem(): "Balança"|"Manual", consumiu(), fim()}. */
  function vinculaPeso(el, op) {
    op = op || {}; var c = {auto: false, travado: false, valor: 0, bal: null, livre: false, espera: null};
    el.readOnly = true;
    var fim = false;
    function solta() { clearTimeout(c.espera); c.espera = null; }
    function pinta() {
      if (fim || !document.body.contains(el)) { solta(); return false; }
      var b = lendo(), r = resumo(), a = B.amostra;
      if (c.bal !== (b ? b.id : null)) { el.value = ""; c.bal = b ? b.id : null; c.auto = c.travado = c.livre = false; solta(); }   /* trocou de balança */
      var min = b && b.opcoes.pesoMin, ok = b && B.estado === "ok", estavel = ok && a && a.valido && a.estavel;
      /* SEM SINAL libera a digitação e continua liberada durante as tentativas de reconexão (senão o campo travaria no meio da digitação); só a leitura de volta trava de novo */
      if (ok) { if (c.livre) { el.value = ""; c.livre = false; } solta(); }   /* o sinal voltou: o que foi digitado não vale */
      else if (!b || B.estado === "erro" || B.estado === "sem_dados") { c.livre = true; solta(); }
      else if (!c.livre && !c.espera) c.espera = setTimeout(function () { c.espera = null; c.livre = true; pinta(); }, ESPERA_SINAL);   /* conexão que não responde também é sem sinal */
      if (estavel && a.peso < min && c.auto) c.travado = true;   /* o veículo saiu da balança: congela o valor */
      var pode = op.ignoraArmado || !(b && b.id in B.gasto);
      if (estavel && a.peso >= min && pode && !c.travado) { el.value = fmt(a.peso); c.auto = true; c.valor = a.peso; }
      var manual = c.livre && !c.auto;   /* peso já lido da balança continua travado, mesmo que o sinal caia depois */
      el.readOnly = !manual;
      el.classList.toggle("bal-auto", c.auto);
      el.placeholder = manual ? "Digite o peso" : !pode && a && a.peso >= min ? "Retire o veículo anterior" : "Aguardando a balança";
      if (op.info) {
        op.info.textContent = c.auto && !ok ? r.t : manual ? (b ? "Sem sinal da balança (" + (b.nome || "sem nome") + "): digite o peso." : "Sem leitura automática: digite o peso.") : r.t + (r.peso ? " · " + r.peso + (r.est ? " · " + r.est : "") : "");
        op.info.className = "ba-mini " + (manual ? "erro" : r.cor); op.info.hidden = false;
      }
    }
    el.addEventListener("input", function () { if (!el.readOnly) el.value = el.value.replace(/\D/g, ""); });
    assina(pinta);
    return {
      origem: function () { return !el.value ? "" : c.auto ? "Balança" : el.readOnly ? "" : "Manual"; },
      consumiu: function () { if (c.bal) B.gasto[c.bal] = c.valor; },   /* o próximo preenchimento só depois que a balança esvaziar */
      fim: function () { fim = true; solta(); }
    };
  }
  function visivel(t) { return t.replace(/[\x00-\x1f\x7f]/g, function (ch) { return "⟨" + ch.charCodeAt(0).toString(16).padStart(2, "0") + "⟩"; }); }
  /* host = onde o cadastro é montado. Devolve {salva(): true se ficou gravado, encerra()} */
  function configurar(host) {
    carrega();
    var lista = JSON.parse(JSON.stringify(B.cfg.balancas)), nomes = [], mudou = false, raw = {t: [], h: []};
    var bauds = ["auto"].concat(BALLEIT.VELOCIDADES.slice().sort(function (a, b) { return a - b; })), forms = ["auto"].concat(Object.keys(BALLEIT.FORMATOS));
    function opc(v, atual, rot) { return '<option value="' + v + '"' + (String(atual) === String(v) ? " selected" : "") + '>' + rot + '</option>'; }
    function inp(k, rot, v, extra, m, larg) { return '<label' + (larg ? ' class="w"' : "") + (m ? ' data-m="' + m + '"' : "") + '><span>' + rot + '</span><input data-c="' + k + '" value="' + esc(v) + '" autocomplete="off" ' + (extra || "") + '></label>'; }
    function cartao(d, i) {
      return '<fieldset class="ba-lado-cfg" data-i="' + i + '"><legend>' + esc(d.nome || "Balança " + (i + 1)) + '</legend><div class="fg">' +
        '<label class="ba-ck w"><input type="checkbox" data-c="ativa"' + (d.ativa ? " checked" : "") + '><span><b>Leitura automática ativada</b></span></label>' +
        inp("nome", "Nome da balança *", d.nome, 'maxlength="60" list="ba-nomes"', "", true) +
        '<label class="w"><span>Conexão com o indicador</span><select data-c="transporte">' + opc("ponte", d.transporte, "Rede (IP, via ponte)") + opc("serial", d.transporte, "Cabo serial (adaptador USB)") + '</select></label>' +
        inp("ip", "IP do indicador", d.ip, 'inputmode="decimal" placeholder="ex.: 10.81.2.40"', "ponte") + inp("porta", "Porta TCP", d.porta, 'inputmode="numeric"', "ponte") +
        '<div class="w" data-m="ponte"><p class="meta">Para a leitura funcionar, instale <b>uma única vez</b> no computador da balança: baixe o arquivo, abra-o e espere aparecer PRONTO. Depois disso ela liga sozinha com o Windows.</p><a class="btn" href="tools/instalar-balanca.bat" download>Instalar leitura neste computador</a></div>' +
        '<label data-m="serial"><span>Velocidade</span><select data-c="baud">' + bauds.map(function (b) { return opc(b, d.serial.baud, b === "auto" ? "automática" : b); }).join("") + '</select></label>' +
        '<label data-m="serial"><span>Formato</span><select data-c="formato">' + forms.map(function (f) { return opc(f, d.serial.formato, f === "auto" ? "automático" : f); }).join("") + '</select></label>' +
        inp("ponteUrl", "Endereço da ponte (não precisa mudar)", d.ponteUrl, "", "ponte", true) +
        '<label><span>Bloco que traz o peso</span><select data-c="campoPeso">' + opc("primeiro", d.opcoes.campoPeso, "1º bloco (padrão)") + opc("segundo", d.opcoes.campoPeso, "2º bloco") + '</select></label>' +
        inp("quadrosIguais", "Quadros iguais para estável", d.opcoes.quadrosIguais, 'inputmode="numeric"') +
        inp("pesoMin", "Balança vazia abaixo de (kg)", d.opcoes.pesoMin, 'inputmode="numeric"') +
        '<label class="ba-ck w"><input type="checkbox" data-c="usarBitMovimento"' + (d.opcoes.usarBitMovimento ? " checked" : "") + '><span>Exigir também "sem movimento" informado pelo indicador</span></label>' +
        '</div><div class="btns"><button type="button" class="btn" data-ac="testar">Testar leitura</button><button type="button" class="btn" data-ac="porta" data-m="serial">Selecionar porta</button><button type="button" class="btn dng" data-ac="excluir">Excluir balança</button></div></fieldset>';
    }
    host.innerHTML = '<div id="ba-dg" class="ba-emb"><p class="meta">Vale para <b>este computador</b>. Use o mesmo nome da balança em Cadastros › Equipamentos.</p>' +
      '<datalist id="ba-nomes"></datalist><div id="ba-lista"></div>' +
      '<div class="btns"><button type="button" class="btn" id="ba-add">+ Adicionar balança</button></div>' +
      '<div id="ba-diag" hidden><div class="ba-live"><div><label class="ba-lb">Teste · <span id="ba-dl"></span></label><pre id="ba-dv"></pre></div><div><label class="ba-lb">Peso no mostrador do indicador (kg), para conferir</label><input id="ba-real" inputmode="numeric" placeholder="ex.: 14390" autocomplete="off"></div></div>' +
      '<div class="ba-raw"><div><label class="ba-lb">Dados brutos (⟨hh⟩ = caractere de controle)</label><pre id="ba-rt"></pre></div><div><label class="ba-lb">Em hexadecimal</label><pre id="ba-rh"></pre></div></div>' +
      '<div class="btns"><button type="button" class="btn" id="ba-det">Detectar de novo</button><button type="button" class="btn" id="ba-cp">Copiar captura</button><button type="button" class="btn" id="ba-fim">Encerrar teste</button></div></div>' +
      '<div class="msg" id="ba-m"></div></div>';
    var dg = host.querySelector("#ba-dg"), box = host.querySelector("#ba-lista");
    function campo(fs, k) { return fs.querySelector('[data-c="' + k + '"]'); }
    function lerCartao(i) {   /* o que está na tela, ainda sem validar */
      var fs = box.querySelector('[data-i="' + i + '"]'), v = function (k) { return campo(fs, k).value.trim(); }, o = lista[i];
      return {id: o.id, nome: v("nome"), ativa: campo(fs, "ativa").checked, transporte: v("transporte"), ip: v("ip"), porta: v("porta"), ponteUrl: v("ponteUrl"),
        serial: {baud: v("baud"), formato: v("formato"), ultimo: o.serial.ultimo},
        opcoes: {campoPeso: v("campoPeso"), quadrosIguais: v("quadrosIguais"), pesoMin: v("pesoMin"), usarBitMovimento: campo(fs, "usarBitMovimento").checked}};
    }
    function lerTudo() { lista = lista.map(function (x, i) { return lerCartao(i); }); }
    function confere(o) {   /* texto do erro, ou "" */
      var n = o.nome || "balança sem nome", q = +o.opcoes.quadrosIguais, m = +o.opcoes.pesoMin, p = +o.porta;
      if (!o.nome) return "Escreva o nome de cada balança.";
      if (o.transporte === "ponte") {
        if ((o.ip || o.ativa) && !ipOk(o.ip)) return "Confira o IP da " + n + ".";
        if (!(p >= 1 && p <= 65535 && p % 1 === 0)) return "Confira a porta TCP da " + n + ".";
        if (!urlOk(o.ponteUrl)) return "Endereço da ponte inválido na " + n + " (ex.: ws://127.0.0.1:9100).";
      }
      if (!(q >= 2 && q <= 50)) return n + ": quadros iguais de 2 a 50.";
      if (!(m >= 0 && m <= 50000)) return n + ": balança vazia de 0 a 50.000 kg.";
      return "";
    }
    function modos(fs) { var m = campo(fs, "transporte").value; Array.prototype.forEach.call(fs.querySelectorAll("[data-m]"), function (x) { x.hidden = x.getAttribute("data-m") !== m; }); }
    function desenha() {
      box.innerHTML = lista.length ? lista.map(function (x, i) { return cartao(x, i); }).join("") : '<p class="meta">Nenhuma balança cadastrada neste computador.</p>';
      Array.prototype.forEach.call(box.querySelectorAll(".ba-lado-cfg"), modos);
    }
    function fimTeste() { if (!B.teste) return; B.teste = null; B.raw = null; ajusta(); avisa(); if ($("ba-diag")) $("ba-diag").hidden = true; }
    function testar(i) {
      var o = lerCartao(i), erro = confere(Object.assign({}, o, {nome: o.nome || "balança", ativa: true}));
      if (erro) return say("ba-m", erro, true);
      say("ba-m", "");
      raw = {t: [], h: []}; $("ba-rt").textContent = $("ba-rh").textContent = "";
      B.teste = balanca(Object.assign({}, o, {ativa: true}));
      B.raw = function (r) { raw.t.push(visivel(r.texto)); raw.h.push(r.hex); if (raw.t.length > 160) { raw.t = raw.t.slice(-80); raw.h = raw.h.slice(-80); } if ($("ba-rt")) { $("ba-rt").textContent = raw.t.slice(-40).join("\n"); $("ba-rh").textContent = raw.h.slice(-40).join("\n"); $("ba-rt").scrollTop = $("ba-rt").scrollHeight; $("ba-rh").scrollTop = $("ba-rh").scrollHeight; } };
      $("ba-diag").hidden = false; ajusta();
      assina(function () {
        if (!$("ba-dv") || !B.teste) return false;
        var a = B.amostra, t = B.teste;
        $("ba-dl").textContent = (t.nome || "balança") + " · " + (t.transporte === "serial" ? "cabo serial" : t.ip + ":" + t.porta + " via ponte");
        $("ba-dv").textContent = "Conexão: " + B.estado + (B.msg ? " (" + B.msg + ")" : "") + "\n" + (a ? "Peso (decodificado): " + a.peso + " kg\nTara (2º bloco): " + a.tara + "\nEstável: " + (a.estavel ? "sim" : "não") + "   Movimento: " + (a.movimento ? "sim" : "não") + "\nStatus: " + a.status : "Sem leitura decodificada ainda.");
      });
      $("ba-diag").scrollIntoView({block: "nearest"});
    }
    desenha();
    post({acao: "cad_lista", ent: "equipamentos"}).then(function (j) {
      nomes = (j.itens || []).filter(function (x) { return x.tipo === "Balança"; }).map(function (x) { return x.nome; });
      if ($("ba-nomes")) $("ba-nomes").innerHTML = nomes.map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join("");
    }, function () {});
    dg.addEventListener("input", function () { mudou = true; });
    dg.addEventListener("change", function (e) {
      mudou = true;
      var fs = e.target.closest(".ba-lado-cfg"); if (!fs) return;
      var k = e.target.getAttribute("data-c");
      if (k === "transporte") modos(fs);
      if (k === "nome") fs.querySelector("legend").textContent = e.target.value.trim() || "Balança " + (+fs.getAttribute("data-i") + 1);
    });
    box.addEventListener("click", async function (e) {
      var bt = e.target.closest("[data-ac]"); if (!bt) return;
      var i = +bt.closest(".ba-lado-cfg").getAttribute("data-i"), ac = bt.getAttribute("data-ac");
      if (ac === "testar") return testar(i);
      if (ac === "excluir") {
        if (!await perguntar("Excluir esta balança deste computador?")) return;
        fimTeste(); lerTudo(); lista.splice(i, 1); mudou = true; desenha(); return say("ba-m", "Balança excluída. Vale depois de salvar.");
      }
      if (!BALLEIT.suportaSerial()) return say("ba-m", "Este navegador não lê porta serial. Use o Chrome ou o Edge.", true);
      var id = lista[i].id;
      navigator.serial.requestPort().then(function (p) { B.portas[id] = p; B.redet++; lista[i].serial.ultimo = null; mudou = true; say("ba-m", "Porta selecionada."); testar(i); },
        function (x) { if (x && x.name !== "NotFoundError") say("ba-m", "Não foi possível abrir a porta: " + x.message, true); });
    });
    $("ba-add").onclick = function () {
      lerTudo(); lista.push(balPadrao()); mudou = true; desenha();
      var fs = box.querySelector('[data-i="' + (lista.length - 1) + '"]'); campo(fs, "nome").focus();
    };
    $("ba-fim").onclick = fimTeste;
    $("ba-det").onclick = function () { if (!B.teste) return; B.teste.serial.ultimo = null; delete B.portas[B.teste.id]; B.redet++; ajusta(); say("ba-m", "Procurando a balança de novo…"); };
    $("ba-cp").onclick = function () {
      var a = B.amostra, t = B.teste || {}, txt = ["DockPort · captura da balança · " + new Date().toLocaleString("pt-BR"), "Balança: " + (t.nome || "") + " (" + B.estado + (B.msg ? ": " + B.msg : "") + ")", "Peso no indicador: " + ($("ba-real").value || "(não informado)"), "Decodificado: " + (a ? JSON.stringify(a) : "(nada)"), "", "--- TEXTO ---"].concat(raw.t.slice(-40), ["", "--- HEX ---"], raw.h.slice(-40)).join("\n");
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { say("ba-m", "Captura copiada."); }, function () { say("ba-m", "Não foi possível copiar automaticamente.", true); });
    };
    return {
      salva: function () {
        if (!mudou) return true;
        lerTudo();
        var vistos = {};
        for (var i = 0; i < lista.length; i++) {
          var erro = confere(lista[i]) || (vistos[norm(lista[i].nome)] ? "Há duas balanças com o nome " + lista[i].nome + "." : "");
          if (erro) { say("ba-m", erro, true); return false; }
          vistos[norm(lista[i].nome)] = 1;
        }
        B.cfg.balancas = lista.map(balanca);
        if (!guarda()) { say("ba-m", "Este navegador não deixou gravar a configuração.", true); return false; }
        mudou = false; return true;
      },
      encerra: fimTeste
    };
  }

  return {liga: liga, usa: usa, nomeAtual: nomeAtual, vinculaPeso: vinculaPeso, parar: parar, configurar: configurar, estado: function () { return {cfg: B.cfg, estado: B.estado, amostra: B.amostra, sel: B.sel}; }, _mescla: mescla};
})();
;

/* ################################ balanca.js ################################ */
/* BALANÇA (js/balanca.js): painel de pesagem (escolhe-se a autorização de entrada e digita-se ou lê-se o peso) com a lista de entradas autorizadas logo abaixo.
   O cadastro de veículos e motoristas fica em Cadastros; a entrada, no Pré-Gate. Regras por tipo de operação: movAntes_ (Code.gs). */
/* ---- Documentos da carga de navio (usados no Pré-Gate e na Balança) ---- */
function noronhaCarga(j, navio, cliente){   /* navio ou cliente de Noronha: não se exige cliente, produto nem documento */
  var k = String(navio || "").trim().toLowerCase();
  return String(cliente || "").trim().toUpperCase() === "EMBARCAÇÕES NORONHA" || ((j.def && j.def.navios) || []).some(function(n){ return n.nor && n.n.trim().toLowerCase() === k; });
}
function docsDe(j, navio, finalidade){   /* só longo curso / Mercosul (ext), no sentido da entrada */
  var k = String(navio || "").trim().toLowerCase(), fl = /^Embarque/.test(finalidade || "") ? "Embarque" : "Descarga";
  return k ? ((j.def && j.def.lotes) || []).filter(function(x){ return x.at && x.ext && x.fl === fl && x.e.trim().toLowerCase() === k; }) : [];
}
/* "Vai pesar?" do produto nesta embarcação (marcado no Line-up › Operação): "S", "A" (só amostra), "N" ou "" (não informado ou cartões divergentes) */
function pesoDe(j, navio, produto, cliente, finalidade, oper){
  var k = function(t){ t = String(t || "").trim(); return (typeof prodPadrao === "function" ? prodPadrao(t) : t).toUpperCase(); };
  var nv = ((j.def && j.def.navios) || []).filter(function(n){ return String(n.n).trim().toUpperCase() === String(navio || "").trim().toUpperCase(); })[0];
  if(!nv || !produto) return "";
  var s = /^Embarque/.test(finalidade || "") || /→ Embarcação/.test(oper || "") ? "E" : "D";
  var c = (nv.ps || []).filter(function(x){ return x.s === s && k(x.p) === k(produto); });
  if(c.length > 1){ var d = c.filter(function(x){ return String(x.c).trim().toUpperCase() === String(cliente || "").trim().toUpperCase(); }); if(d.length) c = d; }
  return c.length && c.every(function(x){ return x.w === c[0].w; }) ? c[0].w : "";
}
var PESO_TXT = {S:"Este produto <b>pesa tudo</b>: o movimentado vem da balança.", A:"Este produto é pesado <b>só por amostra</b>.", N:"Este produto <b>não precisa pesar</b>: a quantidade é lançada em Operações de Cais › Operação."};
function campoTeste(marcado, un){
  return '<label class="w mv-chk"><input type="checkbox" data-k="teste" value="Sim"'+(marcado ? " checked" : "")+'> Pesagem de teste (não soma no total)</label>'+
    '<label class="w"><span>Unidades neste veículo (se for teste)</span><input data-k="teste_un" inputmode="numeric" autocomplete="off" maxlength="6" value="'+esc(un || "")+'"></label>';
}
function textoDoc(x){ return [x.d ? "Doc. " + x.d : "Sem número de documento", x.c, x.p, "CE " + x.v, x.sit].filter(Boolean).join(" · "); }
/* ---- filtro recolhido num botão e histórico de saídas: iguais no Pré-Gate, no Portão Principal e na Balança ---- */
function botaoFiltro(id, n, aberto){
  return '<button type="button" class="pg-b" id="'+id+'" aria-expanded="'+!!aberto+'"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16l-6 7v6l-4 2v-8z"/></svg><span>Filtrar'+(n ? " ("+n+")" : "")+'</span></button>';
}
function campoFiltro(k, rot, ops, v){
  return '<label><span>'+rot+'</span><select data-filtro="'+k+'">'+ops.map(function(o){ return '<option value="'+esc(o[0])+'"'+(o[0] === (v || "") ? " selected" : "")+'>'+esc(o[1])+'</option>'; }).join("")+'</select></label>';
}
function tabelaHistorico(its, max, aberta, botoes){
  var linhas = its.slice(0, max).map(function(o){
    var b = botoes(o), ab = aberta === o.id;
    return '<tr data-id="'+esc(o.id)+'"'+(ab ? ' class="aberta"' : "")+'><td class="c-placa"><b>'+esc(o.placa || "—")+'</b>'+(o.carreta ? '<small>'+esc(o.carreta)+'</small>' : "")+'</td>'+
      '<td class="c-num">'+esc(o.nome)+'</td><td class="c-ent">'+esc(o.ent_em || "—")+'</td><td class="c-mot">'+esc(o.motorista || "—")+'</td><td class="c-transp">'+esc(o.transp || "—")+'</td><td class="c-prod">'+esc(o.produto || "—")+'</td>'+
      '<td class="c-liq">'+(o.liquido === "" || o.liquido == null ? "—" : Number(o.liquido).toLocaleString("pt-BR"))+'</td><td class="c-sit"><span class="chip">'+esc(o.sai_em ? "Saiu " + o.sai_em : "Viagem encerrada")+'</span></td><td class="c-acts"><div>'+b+'</div></td></tr>'+
      (ab ? '<tr class="pg-acoes"><td colspan="9"><div>'+b+'</div></td></tr>' : "");
  }).join("");
  return '<h3 class="hist-h">Histórico de saídas <small>'+its.length+'</small></h3>'+(!its.length ? '<p class="meta">Nenhuma saída para mostrar.</p>' :
    '<div class="pg-rolo"><table class="pg-tab hist-tab"><thead><tr><th>Placa</th><th>Nº</th><th>Entrada</th><th>Motorista</th><th>Transportadora</th><th>Carga</th><th>Líquido (kg)</th><th>Saída</th><th class="c-acts">Ações</th></tr></thead><tbody>'+linhas+'</tbody></table></div>'+
    (its.length > max ? '<div class="pg-mais"><span>Mostrando '+max+' de '+its.length+'</span><button type="button" class="pg-b" data-mais>Carregar mais</button></div>' : ""));
}

var BAL = (function(){
  var LOTE = 30, F = {q:"", aba:"", transp:"", fopen:false, hmax:30, haberta:"", ord:"ent", dir:-1, max:LOTE, aberta:""}, J, ROOT, REC;
  var $ = function(id){ return document.getElementById(id); };
  function saiuHoje(o){ var n = new Date(), p = function(x){ return ("0" + x).slice(-2); }; return String(o.sai_em || "").indexOf(p(n.getDate()) + "/" + p(n.getMonth() + 1) + "/" + n.getFullYear()) === 0; }
  function grupo(o){
    if(o.virou) return "";
    if(o.sai_em) return saiuHoje(o) && o.peso1 !== "" && (o.peso2 !== "" || o.vazio) ? "feitos" : "";   /* quem saiu hoje continua em "Pesagem concluída" (ticket à mão) */
    return o.peso1 === "" ? "pesar" : o.peso2 === "" && !o.vazio ? "saida" : "feitos";
  }
  function lista(k){ var c = J.def.cols.filter(function(x){ return x.k === k; })[0] || {}; return c.op || c.o || []; }
  function kg(v){ return v === "" || v == null ? "—" : Number(v).toLocaleString("pt-BR") + " kg"; }
  function ehVira(o){ return /\(Vira\)/.test(o.oper || ""); }
  function gravar(reg){ return post({acao:"cad_salvar", ent:"movimentos", registro:reg}).then(function(j){ J = j; SIS.guarda(j); PORT.atualiza(j); return j; }); }
  var PEND = {};   /* pesagens sendo salvas em segundo plano, por id da entrada */
  function pesarFundo(o, m){
    PEND[o.id] = 1; if(typeof SALVANDO === "number") SALVANDO++;
    cartoes(); toast("Salvando pesagem " + o.placa + "…");
    function fim(){ delete PEND[o.id]; if(typeof SALVANDO === "number") SALVANDO--; if($("bl-l")) cartoes(); }
    gravar(copia(o, m)).then(function(j){
      fim(); toast("Pesagem salva: " + o.placa);
      PORT.ticket(j.itens.filter(function(x){ return x.id === o.id; })[0]);
    }, async function(x){
      fim();
      if(await perguntar("A pesagem da placa " + o.placa + " NÃO foi salva (" + kg(m.peso2 || m.peso1) + ").\n" + x.message + "\n\nTentar salvar de novo?")) pesarFundo(o, m);
    });
  }
  function copia(o, m){ return Object.assign({}, o, m); }

  function svg(d){ return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  /* mesmo visual da tela do Pré-Gate (classes .pg / .pg-tab); o peso é lançado numa janela */
  function desenha(root, j, recarrega){
    ROOT = root; J = j; REC = recarrega;
    var foco = document.activeElement, fid = foco && foco.id && root.contains(foco) ? foco.id : "", sc = $("pg-rolo"), px = sc ? sc.scrollLeft : 0, py = sc ? sc.scrollTop : 0;
    var n = {pesar:0, saida:0, feitos:0}; J.itens.forEach(function(o){ var g = grupo(o); if(g) n[g]++; });
    n.todos = n.pesar + n.saida + n.feitos;
    root.innerHTML = '<div class="pg bl-pg"><header class="pg-topo"><h2>Balança</h2><div class="pg-cmds">'+
        '<button type="button" class="pg-b" id="bl-atu">'+svg('<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/>')+'<span>Atualizar</span></button>'+
        (J.podeEditar && J.def.finBalanca ? '<button type="button" class="pg-b novo" id="bl-dsb">'+svg('<path d="M12 5v14M5 12h14"/>')+'<span>Veículo desembarcado</span></button>' : "")+
        botaoFiltro("bl-fbtn", (F.aba ? 1 : 0) + (F.transp ? 1 : 0), F.fopen)+
      '</div></header>'+
      '<div class="pg-busca"><input class="q" id="bl-q" type="search" placeholder="Placa ou nº + Enter" aria-label="Buscar" autocomplete="off" value="'+esc(F.q)+'"></div>'+
      '<div class="pg-filtros" id="bl-filtros"'+(F.fopen ? "" : " hidden")+'>'+campoFiltro("aba", "Situação", [["","Todas"],["pesar","Aguardando 1ª pesagem"],["saida","Aguardando 2ª pesagem"],["feitos","Pesagem concluída"]], F.aba)+
        campoFiltro("transp", "Transportadora", [["","Todas"]].concat(J.itens.map(function(o){ return o.transp; }).filter(function(v, i, l){ return v && l.indexOf(v) === i; }).sort().map(function(v){ return [v, v]; })), F.transp)+'</div>'+
      '<div class="pg-rolo" id="pg-rolo"><table class="pg-tab bl-tab"><thead><tr>'+
        COLS.map(function(c){ return '<th class="c-'+c[0]+'" aria-sort="'+(F.ord === c[0] ? (F.dir > 0 ? "ascending" : "descending") : "none")+'"><button type="button" data-ord="'+c[0]+'">'+c[1]+'<i aria-hidden="true">'+(F.ord === c[0] ? (F.dir > 0 ? "▲" : "▼") : "↕")+'</i></button></th>'; }).join("")+
        '<th class="c-acts">Ações</th></tr></thead><tbody id="bl-l"></tbody></table></div><div id="bl-mais"></div><div id="bl-hist"></div></div>';
    BALAUTO.liga();   /* leitura automática: cadastrada em Configurações do sistema › Balança */
    $("bl-q").oninput = function(){ F.q = this.value; F.max = LOTE; cartoes(); };
    $("bl-q").onkeydown = function(e){
      if(e.key !== "Enter" || !J.podeEditar) return;
      var t = chave(this.value); if(!t) return;
      var abertos = J.itens.filter(function(o){ var g = grupo(o); return (g === "pesar" || g === "saida") && !PEND[o.id]; });
      var ach = abertos.filter(function(o){ return chave(o.placa) === t || String(o.nome) === t; });
      if(ach.length === 1) pesar(ach[0].id);
    };
    $("bl-atu").onclick = REC;
    if($("bl-dsb")) $("bl-dsb").onclick = desembarcado;
    $("bl-fbtn").onclick = function(){ F.fopen = !F.fopen; $("bl-filtros").hidden = !F.fopen; this.setAttribute("aria-expanded", String(F.fopen)); };
    $("bl-filtros").onchange = function(e){ F[e.target.getAttribute("data-filtro")] = e.target.value; F.max = LOTE; F.hmax = 30; desenha(ROOT, J, REC); };
    $("bl-hist").onclick = function(e){
      if(e.target.closest("button[data-b]")) return acao(e);
      if(e.target.closest("[data-mais]")){ F.hmax += 30; return cartoes(); }
      var tr = e.target.closest("tr[data-id]"); if(!tr) return;
      var id = tr.getAttribute("data-id"); F.haberta = F.haberta === id ? "" : id; cartoes();
    };
    Array.prototype.forEach.call(root.querySelectorAll("[data-ord]"), function(b){
      b.onclick = function(){
        var k = b.getAttribute("data-ord");
        if(F.ord === k) F.dir = -F.dir; else { F.ord = k; F.dir = /^(ent|num|p1|p2|liq)$/.test(k) ? -1 : 1; }
        desenha(ROOT, J, REC);
      };
    });
    $("bl-l").onclick = function(e){
      if(e.target.closest("button[data-b]")) return acao(e);
      var tr = e.target.closest("tr[data-id]"); if(!tr) return;   /* no celular as ações aparecem ao tocar na linha */
      var id = tr.getAttribute("data-id"); F.aberta = F.aberta === id ? "" : id; cartoes();
    };
    cartoes();
    $("pg-rolo").scrollLeft = px; $("pg-rolo").scrollTop = py;
    if(fid && $(fid)) $(fid).focus({preventScroll:true});
  }
  /* ---------- painel de pesagem ---------- */
  /* Tipo de operação sugerido a partir do destino e da finalidade da autorização de entrada (o Pré-Gate não pergunta a operação) */
  var OPER_DE = {
    "Embarcação|Descarga de Produtos":"Embarcação → Fora do porto (Descarga)", "Embarcação|Embarque de Produtos":"Fora do porto → Embarcação (Embarque)",
    "Embarcação|Embarque de veículo (rodando)":"Fora do porto → Embarcação (Embarque de veículo)", "Embarcação|Desembarque de veículo (rodando)":"Embarcação → Fora do porto (Desembarque de veículo)", "Embarcação|Equipamento para operação":"Equipamento para operação",
    "Instalação portuária|Entrega de carga":"Fora do porto → Armazém do porto", "Instalação portuária|Retirada de carga":"Armazém do porto → Fora do porto (Expedição)",
    "Instalação portuária|Transferência/remanejamento de carga":"Armazém do porto → Armazém do porto", "Instalação portuária|Serviços":"Entrada para serviços",
    "Instalação de terceiros|Retirada de carga":"Armazém/Pátio de terceiros → Fora do porto (Expedição de terceiros)", "Instalação de terceiros|Serviços":"Entrada para serviços",
    "Balança|Pesagem":"Apenas pesagem de aferição"
  };
  function operDe(o){
    if(o.oper) return o.oper;
    if(o.destino === "Embarcação" && o.finalidade === "Descarga de Produtos" && o.instalacao) return "Embarcação → Armazém do porto (Vira)";
    var v = OPER_DE[(o.destino || "") + "|" + (o.finalidade || "")];
    if(!v && o.destino === "Embarcação" && o.finalidade) v = "Entrada para serviços";   /* reparo, abastecimento, retirada de óleo/lixo… */
    return v && lista("oper").indexOf(v) >= 0 ? v : "";
  }
  function dado(r, v){ return v ? '<div><dt>'+r+'</dt><dd>'+esc(v)+'</dd></div>' : ""; }
  function pesar(id){
    var o = J.itens.filter(function(x){ return x.id === id; })[0]; if(!o) return;
    if(PEND[o.id]) return toast("Aguarde: esta pesagem ainda está sendo salva.");
    var g = grupo(o), passo = g === "pesar" ? 1 : g === "saida" ? 2 : 0, rodando = /\(rodando\)/.test(o.finalidade || "");
    if(!passo || !J.podeEditar) return;
    var operFixa = passo === 1 ? operDe(o) : "";   /* vem da entrada autorizada: aparece junto dos dados e não se altera na Balança */
    var dados = '<dl class="au-res bl-dados">'+dado("Entrada nº", o.nome)+dado("Placa", (o.placa || "") + (o.carreta ? " / " + o.carreta : ""))+dado("Motorista", o.motorista)+dado("Transportadora", o.transp)+
      dado("Cliente", o.cliente)+dado("Produto", o.produto)+dado("Documento", o.di)+dado("Embarcação", o.embarcacao)+dado("Tipo de entrada", PORT.txt(o))+dado(passo === 1 ? "Tipo de operação" : "Operação", passo === 1 ? operFixa : o.oper)+
      (passo === 2 ? '<div class="bl-ref"><dt>1ª pesagem</dt><dd>'+esc(kg(o.peso1))+'</dd></div>' : "")+'</dl>' + (window.DESC ? DESC.resumo(J, o) : "");
    var docs = passo === 1 && !o.ce && /^(Embarque|Descarga) de Produtos$/.test(o.finalidade || "") && o.destino === "Embarcação" && !noronhaCarga(J, o.embarcacao, o.cliente) ? docsDe(J, o.embarcacao, o.finalidade) : [];
    var lib = docs.filter(function(x){ return x.sit === "Liberada"; }), ceAtual = o.ce || (lib.length === 1 ? lib[0].v : "");
    var campoDoc = !docs.length ? "" : '<label class="w"><span>Documento da carga *</span><select data-k="ce"><option value="">' + (lib.length ? "Selecione…" : "Nenhum documento liberado para este navio") + '</option>' +
      lib.map(function(x){ return '<option value="' + esc(x.v) + '"' + (x.v === ceAtual ? " selected" : "") + '>' + esc(textoDoc(x)) + '</option>'; }).join("") + '</select></label>';
    var d = dlg('<h2>'+(passo === 1 ? "1ª pesagem" : "2ª pesagem")+' · '+esc(o.placa)+'</h2>'+dados+(passo === 1 && PORTO.bal_ent_auto === false && !o.ent_reg_em && !/Desembarque de veículo/.test(o.finalidade || "") ? '<p class="bl-dica"><b>Entrada ainda não registrada no Portão Principal.</b> A pesagem só será salva depois desse registro.</p>' : "")+'<div class="fg bl-ctl">'+
      (passo === 1 && !operFixa ? sel("oper", "Tipo de operação *", "", lista("oper")) : "")+campoDoc+
      (function(){ var w = pesoDe(J, o.embarcacao, o.produto, o.cliente, o.finalidade, o.oper || operDe(o)); return (w ? '<p class="w bl-dica">'+PESO_TXT[w]+'</p>' : "") + (w === "A" || o.teste === "Sim" ? campoTeste(o.teste === "Sim", o.teste_un) : ""); })()+
      sel("bal"+passo, "Balança", o["bal"+passo] || o.bal1 || (lista("bal1").indexOf(BALAUTO.nomeAtual()) >= 0 ? BALAUTO.nomeAtual() : lista("bal1").length === 1 ? lista("bal1")[0] : ""), lista("bal1"))+
      '<label class="bl-peso"><span>Peso da '+passo+'ª pesagem *</span><span class="bl-visor"><input id="bl-p" inputmode="numeric" autocomplete="off" placeholder="0"><i aria-hidden="true">kg</i></span></label>'+
      '<p class="w ba-mini" id="bl-aut" hidden></p></div>'+(passo === 2 && rodando ? '<p class="bl-dica">Veículo rodando: pode repetir o mesmo peso da 1ª pesagem (líquido 0).</p>' : "")+
      '<div class="msg" id="bl-m"></div><div class="btns"><button type="button" class="btn" data-x>Cancelar</button>'+'<button type="button" class="btn pri" id="bl-ok">Salvar e imprimir ticket</button></div>', true);
    d.classList.add("bl-jan");
    var sb = d.querySelector('[data-k="bal'+passo+'"]');
    var escolhe = function(){ BALAUTO.usa(sb ? sb.value : "", lista("bal1").length); };
    if(sb) sb.addEventListener("change", escolhe);
    escolhe();
    var auto = BALAUTO.vinculaPeso(d.querySelector("#bl-p"), {info: d.querySelector("#bl-aut"), ignoraArmado: passo === 2 && rodando});   /* com sinal: peso da balança, campo travado; sem sinal: campo liberado para digitar */
    d.addEventListener("close", function(){ auto.fim(); });
    d.querySelector("#bl-ok").onclick = async function(){
      var p = +d.querySelector("#bl-p").value.replace(/\D/g, ""), m = {};
      Array.prototype.forEach.call(d.querySelectorAll("[data-k]"), function(el){ m[el.getAttribute("data-k")] = el.type === "checkbox" ? (el.checked ? "Sim" : "") : el.value.trim(); });
      if(m.teste === "Sim" && !(+m.teste_un > 0)) return say("bl-m", "Informe quantas unidades o veículo leva no teste.", true);
      if(!p || !auto.origem()) return say("bl-m", d.querySelector("#bl-p").readOnly ? "Aguarde a leitura da balança." : "Informe o peso.", true);
      if(campoDoc && !m.ce) return say("bl-m", "Escolha o documento da carga.", true);
      if(passo === 1){
        var op = operFixa || m.oper; if(!op) return say("bl-m", "Escolha o tipo de operação.", true);
        m.oper = op;
        if(/^Fora/.test(op)) m.tipo = "Recebimento"; else if(/→/.test(op)) m.tipo = "Retirada";
      }
      var min = +PORTO.peso_min || 0, max = +PORTO.peso_max || 0;
      if(((min && p < min) || (max && p > max)) && !await perguntar("Peso " + kg(p) + " fora da faixa esperada. Salvar assim mesmo?")) return;
      m["peso"+passo] = p; m["orig"+passo] = auto.origem();   /* Balança (leitura automática) ou Manual: o servidor confere (movAntes_) */
      if(m["orig"+passo] === "Balança") auto.consumiu();   /* essa leitura não preenche o próximo veículo */
      var atual = J.itens.filter(function(x){ return x.id === o.id; })[0] || o;
      F.q = ""; if($("bl-q")) $("bl-q").value = "";
      d.close(); pesarFundo(atual, m);
    };
  }
  function chave(t){ return String(t == null ? "" : t).toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function quando(t){ var m = /^(\d\d)\/(\d\d)\/(\d{4})(?: (\d\d):(\d\d))?/.exec(t || ""); return m ? +(m[3] + m[2] + m[1] + (m[4] || "00") + (m[5] || "00")) : 0; }
  function situacao(o){
    if(PEND[o.id]) return ["Salvando…", "warn"];
    var g = grupo(o);
    if(g === "pesar") return ["Aguardando 1ª pesagem", "warn"];
    if(g === "saida") return ["Aguardando 2ª pesagem", "warn"];
    if(g === "feitos") return [o.sai_em ? "Saída registrada" : o.vazio ? "Saída vazia" : "Pesagem concluída", "ok"];
    return [o.virou ? "Viagem encerrada" : "Saiu", ""];
  }
  /* [chave, título, valor para ordenar] */
  var COLS = [
    ["placa", "Placa", function(o){ return o.placa || ""; }],
    ["num", "Nº", function(o){ return +o.nome || 0; }],
    ["ent", "Entrada", function(o){ return quando(o.ent_em); }],
    ["mot", "Motorista", function(o){ return o.motorista || ""; }],
    ["transp", "Transportadora", function(o){ return o.transp || ""; }],
    ["prod", "Carga", function(o){ return o.produto || ""; }],
    ["p1", "1ª pesagem", function(o){ return +o.peso1 || 0; }],
    ["p2", "2ª pesagem", function(o){ return +o.peso2 || 0; }],
    ["liq", "Líquido (kg)", function(o){ return +o.liquido || 0; }],
    ["sit", "Situação", function(o){ return situacao(o)[0]; }]
  ];
  function cartoes(){
    if(!$("bl-l")) return;   /* pesagem aberta pela tela da operação */
    var t = F.q.trim().toUpperCase(), tp = chave(t), pode = J.podeEditar, c = COLS.filter(function(x){ return x[0] === F.ord; })[0];
    var achou = function(o){ return (!F.transp || o.transp === F.transp) && (!t || [o.nome, o.placa, o.carreta, o.motorista, o.transp, o.di, o.solicit, o.cliente].join(" ").toUpperCase().indexOf(t) >= 0 || (!!tp && chave(o.placa).indexOf(tp) >= 0)); };
    var its = J.itens.filter(function(o){   /* quem já saiu vai para o histórico, embaixo */
      var g = grupo(o); return !o.sai_em && !o.virou && g && (!F.aba || g === F.aba) && achou(o);
    }).sort(function(a, b){
      var x = c[2](a), y = c[2](b), r = typeof x === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR", {numeric:true});
      return r * F.dir || (+b.nome) - (+a.nome);
    });
    var I = function(a, o, ic, nome, cls, rot){ return PORT.bi("b", a, ic, nome, cls, rot, o.id); };
    var d2 = new Date(), hoje = ("0" + d2.getDate()).slice(-2) + "/" + ("0" + (d2.getMonth() + 1)).slice(-2) + "/" + d2.getFullYear();
    var num = function(v){ return v === "" || v == null ? "—" : Number(v).toLocaleString("pt-BR"); };
    $("bl-l").innerHTML = !its.length ? '<tr class="pg-nada"><td colspan="11">' + (t ? "Nada encontrado" : "Nenhum veículo aqui. Os veículos aparecem após a Autorização de Entrada no Pré-Gate.") + '</td></tr>' :
      its.slice(0, F.max).map(function(o){
        var g = grupo(o), b = "", ic = PORT.ico, s = situacao(o), ab = F.aberta === o.id, ent = String(o.ent_em || "—");
        if(pode && !PEND[o.id]){
          if(g === "pesar") b += I("p1", o, ic.peso, "Registrar a 1ª pesagem", "pri bl-pesar", "Pesar");
          if(g === "saida"){ b += I("p2", o, ic.peso, "Registrar a 2ª pesagem", "pri bl-pesar", "2ª pesagem"); }
        }
        if(o.peso1 !== "") b += I("tk", o, ic.ticket, "Imprimir o ticket de pesagem", g === "feitos" ? "pri bl-pesar" : "", "Ticket");
        b += I("re", o, ic.reg, "Autorização de entrada", "", "Autorização");
        if(pode){
          b += I("nv", o, BICO_COPIA, ehVira(o) && o.peso1 !== "" ? "Nova viagem (Vira): reaproveita a tara" : "Duplicar a entrada (copiar os dados do veículo)", "", ehVira(o) && o.peso1 !== "" ? "Nova viagem" : "Duplicar");
        }
        return '<tr data-id="'+esc(o.id)+'" class="'+(s[1] ? "s-" + s[1] : "")+(ab ? " aberta" : "")+'">'+
          '<td class="c-placa"><b>'+esc(o.placa || "—")+'</b>'+(o.carreta ? '<small>'+esc(o.carreta)+'</small>' : "")+'</td>'+
          '<td class="c-num">'+esc(o.nome)+'</td><td class="c-ent">'+esc(ent.indexOf(hoje) === 0 ? ent.slice(11) : ent)+'</td>'+
          '<td class="c-mot">'+esc(o.motorista || "—")+'</td><td class="c-transp">'+esc(o.transp || "—")+'</td><td class="c-prod">'+esc(o.produto || "—")+(o.teste === "Sim" ? '<small class="bl-tag">Pesagem de teste</small>' : pesoDe(J, o.embarcacao, o.produto, o.cliente, o.finalidade, o.oper) === "N" ? '<small class="bl-tag">Não precisa pesar</small>' : "")+'</td>'+
          '<td class="c-liq">'+num(o.peso1)+'</td><td class="c-liq">'+num(o.peso2)+'</td><td class="c-liq"><b>'+num(o.liquido)+'</b></td>'+
          '<td class="c-sit"><span class="chip '+s[1]+'">'+esc(s[0])+'</span></td><td class="c-acts"><div>'+b+'</div></td></tr>'+
          (ab ? '<tr class="pg-acoes"><td colspan="11"><div>'+b+'</div></td></tr>' : "");
      }).join("");
    $("bl-mais").innerHTML = its.length > F.max ? '<div class="pg-mais"><span>Mostrando '+F.max+' de '+its.length+'</span><button type="button" class="pg-b" id="bl-maisb">Carregar mais</button></div>' : "";
    if($("bl-maisb")) $("bl-maisb").onclick = function(){ F.max += LOTE; cartoes(); };
    var fora = J.itens.filter(function(o){ return (o.sai_em || o.virou) && achou(o); }).sort(function(a, b){ return quando(b.sai_em || b.ent_em) - quando(a.sai_em || a.ent_em); });
    $("bl-hist").innerHTML = tabelaHistorico(fora, F.hmax, F.haberta, function(o){
      var ic = PORT.ico, h = (o.peso1 !== "" ? I("tk", o, ic.ticket, "Imprimir o ticket de pesagem", "", "Ticket") : "") + I("re", o, ic.reg, "Autorização de entrada", "", "Autorização");
      if(pode) h += I("nv", o, BICO_COPIA, ehVira(o) && o.peso1 !== "" ? "Nova viagem (Vira): reaproveita a tara" : "Duplicar a entrada (copiar os dados do veículo)", "", ehVira(o) && o.peso1 !== "" ? "Nova viagem" : "Duplicar");
      return h;
    });
  }
  function acao(e){
    var b = e.target.closest("[data-b]"); if(!b) return;
    var a = b.getAttribute("data-b"), o = J.itens.filter(function(x){ return x.id === b.getAttribute("data-id"); })[0]; if(!o) return;
    if(PEND[o.id] && a !== "tk" && a !== "re") return toast("Aguarde: esta pesagem ainda está sendo salva.");
    if(a === "tk") return PORT.ticket(o);
    if(a === "re") return PORT.entrada(o);
    if(a === "nv") return PORT.duplicar(o);   /* já pesado: regra da Vira/duplicar abaixo; ainda sem peso: cópia simples (portaria.js) */
    pesar(o.id);   /* 1ª ou 2ª pesagem: abre a janela de pesagem */
  }
  function campo(k, r, v, ops){
    return '<label><span>'+r+'</span><input data-k="'+k+'" value="'+esc(v || "")+'" list="bl-'+k+'" autocomplete="off"><datalist id="bl-'+k+'">'+(ops || []).map(function(x){ return '<option value="'+esc(x)+'">'; }).join("")+'</datalist></label>';
  }
  function sel(k, r, v, ops){ return '<label><span>'+r+'</span><select data-k="'+k+'"><option value="">—</option>'+ops.map(function(x){ return '<option'+(x === v ? " selected" : "")+'>'+esc(x)+'</option>'; }).join("")+'</select></label>'; }
  /* Veículo que desce do navio rodando: não passa pelo Pré-Gate, nasce aqui. Pesa-se entrada e saída com o MESMO peso (zera a balança, líquido 0)
     e ele só sai do porto depois da autorização no Portão Principal. Destino e finalidade já vêm definidos (lista do servidor: def.finBalanca). */
  function desembarcado(){
    var d = dlg('<h2>Veículo desembarcado</h2><p class="dp-lead">Tipo de entrada: <b>Embarcação → '+esc(J.def.finBalanca[0])+'</b></p><div class="fg">'+
      campo("placa", "Placa *", "")+campo("motorista", "Motorista", "", [])+campo("transp", "Transportadora (ou AVULSO)", "", ["AVULSO"].concat(lista("transp")))+sel("embarcacao", "Embarcação (das Operações de Cais)", "", (J.def.navios || []).map(function(x){ return x.n; }))+
      '</div><div class="msg" id="bl-m"></div><div class="btns"><button type="button" class="btn" data-x>Cancelar</button><button type="button" class="btn pri" id="bl-ok">Criar e pesar</button></div>');
    post({acao:"pregate_listas"}).then(function(r){ var dl = d.querySelector("#bl-motorista"); if(dl) dl.innerHTML = (r.motoristas || []).slice(0, 500).map(function(x){ return '<option value="'+esc(x.n)+'">'; }).join(""); }, function(){});   /* motoristas do cadastro */
    d.querySelector("#bl-ok").onclick = function(){
      var m = {destino:"Embarcação", finalidade:J.def.finBalanca[0], oper:"Embarcação → Fora do porto (Desembarque de veículo)"};
      Array.prototype.forEach.call(d.querySelectorAll("[data-k]"), function(el){ m[el.getAttribute("data-k")] = el.value.trim(); });
      if(!m.placa) return say("bl-m", "Informe a placa.", true);
      var ok = this; ok.disabled = true; say("bl-m", "Salvando…");
      gravar(m).then(function(j){
        d.close(); toast("Veículo registrado.");
        var novo = j.itens.slice().sort(function(a, b){ return +b.nome - +a.nome; })[0]; if(novo) pesar(novo.id);   /* já abre a janela da 1ª pesagem */
      }, function(x){ ok.disabled = false; say("bl-m", x.message, true); });
    };
  }
  /* Vira reaproveita a tara e pede só o peso carregado; as demais operações abrem nova entrada para pesar tara nova. */
  function viagem(o){
    var vira = ehVira(o);
    var d = dlg('<h2>'+(vira ? "Nova viagem (Vira)" : "Duplicar entrada")+' · '+esc(o.placa)+'</h2><p>'+(vira ? "Tara reaproveitada: <b>"+kg(o.peso1)+"</b>. O peso carregado é lido na balança." : "Cria uma nova entrada com os mesmos dados, para pesar de novo.")+'</p>'+
      
      '<div class="msg" id="bl-m"></div><div class="btns"><button type="button" class="btn" data-x>Cancelar</button>'+(vira ? '<button type="button" class="btn" id="bl-nt">Pesar tara nova</button>' : "")+'<button type="button" class="btn pri" id="bl-ok">Confirmar</button></div>');
    function criar(taraNova){
      if(!o.destino && J.def.destinos){   /* entrada antiga, de antes do cadastro de destino: a nova viagem precisa de destino e finalidade */
        toast("Esta entrada é antiga e não tem destino. Use Editar para informar o destino e a finalidade e tente de novo.", true);
        return;
      }
      var novo = copia(o, {teste:"", teste_un:"", id:"", nome:"", ent_em:"", peso1:"", pes1_em:"", peso2:"", pes2_em:"", liquido:"", vazio:"", virou:"", aut:"", aut_em:"", conf:"", lib_motivo:"", orig2:"", sai_em:"", gate_sai:"", solicit:""});
      if(vira && !taraNova){ novo.peso1 = o.peso1; }
      var aberta = grupo(o);
      if(aberta === "saida") return say("bl-m", "Registre antes a saída da viagem atual.", true);
      Array.prototype.forEach.call(d.querySelectorAll("button"), function(x){ x.disabled = true; }); say("bl-m", "Salvando…");
      (aberta ? gravar(copia(o, {virou:"Sim"})) : Promise.resolve()).then(function(){ return gravar(novo); }).then(function(j){
        d.close(); toast("Nova viagem criada."); if(vira && !taraNova){ J = j; pesar(j.itens.slice().sort(function(a, b){ return +b.nome - +a.nome; })[0].id); }
      }, function(x){ Array.prototype.forEach.call(d.querySelectorAll("button"), function(y){ y.disabled = false; }); say("bl-m", x.message, true); });
    }
    d.querySelector("#bl-ok").onclick = function(){ criar(); };
    if(vira) d.querySelector("#bl-nt").onclick = function(){ criar(true); };
  }
  return {desenha:desenha, pesar:function(id, j){ J = j; pesar(id); }, viagem:function(o, j){ J = j; viagem(o); }};
})();
;

/* ################################ pregate-destino.js ################################ */
/* =====================================================================================
   PRÉ-GATE: AUTORIZAÇÃO DE ENTRADA (js/pregate-destino.js)
   Tudo em um formulário só, nesta ordem: Motorista e Placa → veículo e transportadora → Tipo de entrada → dados da carga.
   · "Tipo de entrada" é um selectbox só com as finalidades; as de instalação aparecem uma vez só.
   · A lista NÃO fica aqui: vem do servidor (DESTINOS_FIN_ em apps-script/Code.gs, entregue em def.destinos), então a tela e a validação usam
     sempre a mesma lista. Formato: [{d:"Embarcação", f:["Embarque de Produtos", ...]}, ...]
   · Instalação portuária ou de terceiros o segundo campo, obrigatório, diz o local e se é do Porto ou de terceiros (Cadastros > Áreas; def.instalacoes = {porto:[...], terc:[...]}).
   Uso: DEST.entrada(lista, id, function(r){ ... })
   Depende de edit.js (dlg, post, say) e app.js (esc). Estilos: css/sistema.css (.pg-*).
   ===================================================================================== */
var DEST = (function(){
  /* ---------- autorização de entrada do Pré-Gate ---------- */
  function agoraBr(){ var n = new Date(), p = function(x){ return ("0" + x).slice(-2); }; return p(n.getDate()) + "/" + p(n.getMonth() + 1) + "/" + n.getFullYear() + " " + p(n.getHours()) + ":" + p(n.getMinutes()); }
  function col(j, k){ return j.def.cols.filter(function(c){ return c.k === k; })[0] || {}; }
  function opcoes(lista, atual, vazio){
    var h = '<option value="">' + esc(vazio) + '</option>';
    if(atual && lista.indexOf(atual) < 0) h += '<option value="' + esc(atual) + '" selected>' + esc(atual) + ' (fora da lista)</option>';
    return h + lista.map(function(t){ return '<option value="' + esc(t) + '"' + (t === atual ? " selected" : "") + '>' + esc(t) + '</option>'; }).join("");
  }
  
  /* finalidades que só nascem na Balança (ex.: desembarque de veículo rodando) não aparecem no Pré-Gate */
  function catalogo(j){
    var fora = (j.def && j.def.finBalanca) || [];
    return ((j.def && j.def.destinos) || []).map(function(g){ return {d: g.d, h: g.h, inst: g.inst || "", f: g.f.filter(function(x){ return fora.indexOf(x) < 0; })}; });
  }
  /* Listas de motoristas e veículos: baixadas UMA vez ao abrir a entrada (ao abrir a tela) e filtradas aqui mesmo, letra por letra, sem esperar o servidor. */
  var LST = null, LST_T = 0, LST_P = null;   /* LST: motoristas (só na memória: têm CPF) */
  var VEI = null, VEI_IDX = {}, VEI_T = 0, CK = "dockport_veiculos_" + location.pathname;   /* VEI: veículos, já com a chave de busca pronta; também guardados no aparelho (localStorage) para abrir instantâneo */
  function compilaVei(bruto){   /* aceita texto ("PLACA"), lista [placa, carreta, tipo, empresa] ou objeto {p,r,t,e}; a chave de busca é feita UMA vez aqui, não a cada tecla */
    VEI_IDX = {};
    return (bruto || []).map(function(x){
      var v = typeof x === "string" ? {p: x, r: "", t: ""} : Array.isArray(x) ? {p: x[0], r: x[1] || "", t: x[2] || ""} : x;
      v.k = pk(v.p); v.kc = pk(v.r); VEI_IDX[v.k] = v; return v;
    });
  }
  function lerCacheVei(){
    try { var c = JSON.parse(localStorage.getItem(CK) || "null"); if(c && c.v && c.v.length){ VEI = compilaVei(c.v); VEI_T = c.t || 0; } } catch(e){}
  }
  function gravaCacheVei(bruto){
    try { localStorage.setItem(CK, JSON.stringify({t: Date.now(), v: bruto})); } catch(e){}   /* sem espaço ou bloqueado: segue sem cache */
  }
  function carregaListas(){
    if(!VEI) lerCacheVei();                                   /* abre na hora com a lista da última vez; a atualização vem em segundo plano */
    if(LST && VEI && Date.now() - LST_T < 300000) return;     /* ainda válida (5 min) */
    if(LST_P) return;
    LST_P = post({acao: "pregate_listas"}).then(function(r){
      LST = {mot: r.motoristas || [], completo: !!r.cadMot}; LST_T = Date.now();
      VEI = compilaVei(r.veiculos); VEI_T = Date.now(); gravaCacheVei(r.veiculos); LST_P = null;
    }, function(){ LST_P = null; });   /* se falhar, a busca pelo servidor continua valendo */
  }
  function nk(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
  function pk(t){ return String(t == null ? "" : t).toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function filtraMot(q){
    var t = nk(q), dig = String(q).replace(/\D/g, ""), soNum = /^[\d.\-\s]+$/.test(q) && dig.length >= 3, ps = t.split(/\s+/).filter(Boolean), ini = [], meio = [];
    LST.mot.forEach(function(m){
      var n = nk(m.n);
      if(soNum){ if(String(m.c).replace(/\D/g, "").indexOf(dig) >= 0) ini.push(m); return; }
      if(!ps.every(function(p){ return n.indexOf(p) >= 0; })) return;
      if(n.indexOf(ps[0]) === 0) ini.push(m); else meio.push(m);
    });
    return ini.concat(meio).slice(0, 20);
  }
  function filtraVei(q){
    var k = pk(q), ini = [], meio = [];
    for(var i = 0; i < VEI.length; i++){
      var v = VEI[i], a = v.k.indexOf(k), c = v.kc ? v.kc.indexOf(k) : -1;
      if(a === 0 || c === 0) ini.push(v); else if(a > 0 || c > 0) meio.push(v);
      if(ini.length >= 20) break;   /* já tem 20 que começam com o texto: não precisa varrer o resto */
    }
    return ini.concat(meio).slice(0, 20);
  }
  var PRE = null;
  function entrada(j, id, cb, pre){
    PRE = pre || null;   /* {embarcacao, ce}: vem da Operação de descarga · {copia: entrada}: botão Duplicar do Pré-Gate */
    var rec = id ? j.itens.filter(function(o){ return o.id === id; })[0] : null;
    if(id && !rec) return;
    if(j.podeEditar) carregaListas();
    formulario(j, rec, cb);
  }

  function instalacoes(j){ return (j.def && j.def.instalacoes) || {porto: [], terc: []}; }
  /* Embarcações do line-up que ainda estão no porto ou chegando (programada, ao largo, atracada): vêm do servidor em def.navios = [{n, s}] */
  function norm(t){ return String(t || "").trim().toLowerCase(); }
  function navios(j, atual){
    var l = (j.def && j.def.navios) || [], tem = !atual || l.some(function(x){ return norm(x.n) === norm(atual); });
    return '<option value="">Selecione…</option>' + (tem ? "" : '<option value="' + esc(atual) + '" selected>' + esc(atual) + ' (fora das Operações de Cais)</option>') +
      l.map(function(x){ return '<option value="' + esc(x.n) + '"' + (norm(x.n) === norm(atual) ? " selected" : "") + '>' + esc(x.n) + (x.s ? " · " + esc(x.s) : "") + '</option>'; }).join("");
  }
  /* documentos (lotes liberados e com saldo) da embarcação escolhida; vêm do servidor em def.cols[ce].lbl (cada um com e = embarcação) */
  /* Documentos (lotes liberados) para carga em instalação portuária: o cliente é escolhido primeiro e a lista mostra só os documentos dele */
  function lotesPorto(j, cliente, atual){
    var l = cliente ? (col(j, "ce").lbl || []).filter(function(x){ return norm(x.c) === norm(cliente); }) : [];
    return (l.length ? '<option value="">Selecione…</option>' : '<option value="">' + (cliente ? "Nenhum documento liberado para este cliente" : "Escolha o cliente primeiro") + '</option>') +
      (atual && !l.some(function(x){ return x.v === atual; }) ? '<option value="' + esc(atual) + '" selected>' + esc(atual) + '</option>' : "") +
      l.map(function(x){ return '<option value="' + esc(x.v) + '"' + (x.v === atual ? " selected" : "") + '>' + esc(x.t + (x.e ? " · " + x.e : "")) + '</option>'; }).join("");
  }
  /* Texto do tipo de entrada, sem repetir o título do grupo: "Embarque de Produtos", "Retirada de carga no Armazém 1" */
  /* Nome na TELA: diz o que o CAMINHÃO faz ("descarga" sozinha confundia caminhão com embarcação). O valor gravado não muda. */
  var FIN_NOME = {"Descarga de Produtos": "Retirar carga da embarcação (descarga)", "Embarque de Produtos": "Levar carga à embarcação (embarque)"};
  function fin(f){ return FIN_NOME[f] || f || ""; }
  function rotulo(d, f, i){
    f = fin(f);
    if(!i) return f || d || "";
    var p = String(i).split(/\s+/)[0].toLowerCase(), art = /(a|ção|são)$/.test(p) ? "na" : "no";
    return (f ? f + " " + art + " " : "") + i;
  }
  /* finalidades de instalação (Porto e terceiros), sem repetir */
  function finInst(cat){
    var l = [];
    cat.forEach(function(g){ if(g.inst) g.f.forEach(function(x){ if(l.indexOf(x) < 0) l.push(x); }); });
    return l;
  }
  /* selectbox "Tipo de entrada": Porto e terceiros dividem uma única lista de finalidades; quem é o local é escolhido no campo seguinte. Valor = destino|finalidade ("*" = instalação) */
  function opcoesTipo(cat, d, f){
    var achou = false, posInst = false;
    function eInst(dd){ return cat.some(function(g){ return g.d === dd && g.inst; }); }
    function op(dd, x){
      var on = x === f && (dd === "*" ? eInst(d) : dd === d); if(on) achou = true;
      return '<option value="' + esc(dd + "|" + x) + '"' + (on ? " selected" : "") + '>' + esc(fin(x)) + '</option>';
    }
    function grupo(t, itens){ return '<optgroup label="' + esc(t) + '">' + itens + '</optgroup>'; }
    var h = cat.map(function(g){
      if(!g.inst) return grupo(g.d, g.f.map(function(x){ return op(g.d, x); }).join(""));
      if(posInst) return "";
      posInst = true;
      return grupo("Instalações", finInst(cat).map(function(x){ return op("*", x); }).join(""));
    }).join("");
    return '<option value="">Selecione…</option>' + (d && !achou ? '<option value="' + esc(d + "|" + f) + '" selected>' + esc(fin(f) || d) + '</option>' : "") + h;
  }
  function formulario(j, rec, cb){
    var cat = catalogo(j), ro = !j.podeEditar;
    /* Duplicar: é uma entrada NOVA, só com os campos preenchidos a partir de outra. Nada é gravado até o operador tocar em Salvar. */
    var dup = !rec && PRE && PRE.copia || null; if(dup) PRE = null;
    var r0 = rec || {};
    if(dup) ["motorista", "mot_cpf", "placa", "carreta", "bitrem", "tipo_veic", "transp", "destino", "instalacao", "finalidade", "embarcacao", "ce", "cliente", "produto", "obs", "operador", "gate_ent"].forEach(function(k){ r0[k] = dup[k] || ""; });
    var S = {d: r0.destino || "", i: r0.instalacao || "", f: r0.finalidade || ""};
    function tipoInst(){ var g = cat.filter(function(x){ return x.d === S.d; })[0]; return g && g.inst || ""; }   /* "porto", "terc" ou "" */
    var pedeLocal = !!tipoInst();   /* a finalidade escolhida é de instalação: o destino (Porto ou terceiros) vem do local */
    var transps = col(j, "transp").op || [], tiposV = col(j, "tipo_veic").o || [], dis = ro ? " disabled" : "";
    if(dup && tiposV.indexOf(r0.tipo_veic) < 0) r0.tipo_veic = "";   /* entrada duplicada é nova: tipo da lista antiga não vai junto */
    var dg = dlg('<h2>' + (rec ? "Autorização nº " + esc(r0.nome) : "Nova entrada") + '</h2>' +
      '<div class="pg-pane"><div class="fg">' +
        '<label><span>Autorização nº</span><input value="' + esc(rec ? r0.nome : "[Auto]") + '" disabled></label>' +
        '<label><span>Data</span><input value="' + esc(rec && r0.ent_em ? r0.ent_em : agoraBr()) + '" disabled></label>' +
        '<label class="w pg-mot"><span>Motorista (digite o nome ou o CPF)</span><input data-k="motorista" id="pg-mot" maxlength="80" value="' + esc(r0.motorista) + '" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="pg-sug"' + dis + '>' +
          '<input type="hidden" data-k="mot_cpf" id="pg-cpf" value="' + esc(r0.mot_cpf) + '"><ul class="pg-sug" id="pg-sug" role="listbox" hidden></ul><small class="pg-cpf" id="pg-cpf-i"></small></label>' +
        '<fieldset class="pg-mx" id="pg-mx" hidden><legend>Completar cadastro do motorista</legend><p id="pg-mx-aviso" hidden></p><div class="pg-mx-g">' +
        [["cpf", "CPF *", 'inputmode="numeric" maxlength="14"'], ["cnh", "Nº da CNH *", 'inputmode="numeric" maxlength="20"'], ["cnh_val", "Validade da CNH *", 'type="date"'], ["cat", "Categoria da CNH", ""], ["rg", "R.G.", 'maxlength="20"']].map(function(c){
          return '<label data-mxl="' + c[0] + '" hidden><span>' + c[1] + '</span>' + (c[0] === "cat" ? '<select data-mx="cat">' + opcoes(["A", "B", "C", "D", "E", "AB", "AC", "AD", "AE"], "", "—") + '</select>' : '<input data-mx="' + c[0] + '" autocomplete="off" ' + c[2] + '>') + '</label>';
        }).join("") + '</div></fieldset><div class="pg-sec">Veículo</div>' +
        '<div class="w pg-viag" id="pg-viag" hidden></div>' +
        '<label class="pg-mot"><span>Placa * (digite para buscar no cadastro)</span><input data-k="placa" id="pg-placa" maxlength="12" value="' + esc(r0.placa) + '" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase" role="combobox" aria-expanded="false" aria-controls="pg-sug-p"' + dis + '>' +
          '<ul class="pg-sug" id="pg-sug-p" role="listbox" hidden></ul></label>' +
        '<label><span>Tipo de veículo</span><select data-k="tipo_veic"' + dis + '>' + opcoes(tiposV, r0.tipo_veic || "", "Selecione…") + '</select></label>' +
        '<label class="w"><span>Transportadora</span><select data-k="transp"' + dis + '>' + opcoes(["AVULSO"].concat(transps.filter(function(t){ return t.toUpperCase() !== "AVULSO"; })), r0.transp || "", "Selecione…") + '</select></label>' +
        '<label class="w cd-chk"><input type="checkbox" id="pg-avulso"' + (r0.transp === "AVULSO" ? " checked" : "") + dis + '><span>Sem transportadora (AVULSO)</span></label>' +
        '<label class="w"><span>Tipo de entrada *</span><select id="pg-tipo"' + dis + '>' + opcoesTipo(cat, S.d, S.f) + '</select></label>' +
        '<label class="w" id="pg-inst-w" hidden><span>Local (Porto ou terceiros) *</span><select id="pg-inst"' + dis + '></select></label>' +
        '<label class="w" id="pg-dc-w" hidden><span>Para onde vai a carga</span><select id="pg-dc"' + dis + '>' + opcoes(instalacoes(j).porto.map(function(x){ return x.n; }), r0.instalacao || "", "Fora do porto (saída direta)") + '</select></label>' +
        '<label class="w" id="pg-emb-w" hidden><span>Embarcação (programada, ao largo ou atracada) *</span><select data-k="embarcacao" id="pg-emb"' + dis + '>' + navios(j, r0.embarcacao) + '</select></label>' +
        '<label class="w" id="pg-ce-w" hidden><span>DI/DUIMP que o caminhão vai buscar *</span><select data-k="ce" id="pg-ce"' + dis + '></select></label>' +
        '<div class="w" id="pg-docs" hidden></div>' +
        '<label id="pg-cli-w" hidden><span id="pg-cli-t">Cliente</span><select data-k="cliente" id="pg-cli"' + dis + '>' + opcoes(col(j, "cliente").op || [], r0.cliente || "", "Selecione…") + '</select></label>' +
        '<label class="w" id="pg-ce2-w" hidden><span>Documento</span><select data-k="ce" id="pg-ce2"' + dis + '>' + lotesPorto(j, r0.cliente, r0.ce) + '</select></label>' +
        '<label id="pg-prod-w" hidden><span>Produto</span><select data-k="produto" id="pg-prod"' + dis + '>' + opcoes(col(j, "produto").op || [], r0.produto || "", "Selecione…") + '</select></label>' +
        '<div class="w" id="pg-peso" hidden><p class="bl-dica"></p><div class="fg" id="pg-teste">' + campoTeste(r0.teste === "Sim" && !dup, dup ? "" : r0.teste_un) + '</div></div>' +
        '<label class="w"><span>Observações</span><textarea class="cd-ta" data-k="obs" maxlength="300"' + dis + '>' + esc(r0.obs) + '</textarea></label>' +
      '</div></div>' +
      '<div class="msg" id="pg-msg"></div><div class="btns"><button class="btn" type="button" data-x>' + (ro ? "Fechar" : "Cancelar") + '</button>' + (ro ? "" : '<button class="btn pri" type="button" id="pg-ok">Salvar</button>') + '</div>', true);

    dg.classList.add("pg-form");   /* título com a chapa de aço (css/premium.css) */
    var selTr = dg.querySelector('[data-k="transp"]'), chkAv = dg.querySelector("#pg-avulso");
    function pintaAvulso(){ chkAv.checked = selTr.value === "AVULSO"; selTr.disabled = ro || chkAv.checked; }
    chkAv.onchange = function(){ selTr.value = chkAv.checked ? "AVULSO" : ""; selTr.disabled = chkAv.checked; };
    selTr.addEventListener("change", pintaAvulso);
    pintaAvulso();
    var selEmb = dg.querySelector("#pg-emb"), ceIni = r0.ce || "", embIni = r0.embarcacao || "", selCe = dg.querySelector("#pg-ce"), autoDoc = false;
    var selTipo = dg.querySelector("#pg-tipo"), selInst = dg.querySelector("#pg-inst");
    function pintaInst(){   /* instalação: obriga a escolher o local, dizendo se é do Porto ou de terceiros */
      dg.querySelector("#pg-inst-w").hidden = !pedeLocal;
      if(!pedeLocal){ S.i = ""; return; }
      var achou = false, h = cat.filter(function(g){ return g.inst && g.f.indexOf(S.f) >= 0; }).map(function(g){
        var quem = g.inst === "terc" ? "Terceiros" : "Porto";
        return (instalacoes(j)[g.inst] || []).map(function(x){
          var on = g.d === S.d && x.n === S.i; if(on) achou = true;
          return '<option value="' + esc(g.d + "|" + x.n) + '"' + (on ? " selected" : "") + '>' + esc(quem + " - " + x.n) + '</option>';
        }).join("");
      }).join("");
      var atual = S.i && !achou ? '<option value="' + esc(S.d + "|" + S.i) + '" selected>' + esc(S.i) + ' (fora da lista)</option>' : "";
      selInst.innerHTML = '<option value="">' + (h ? "Selecione…" : "Nenhum local cadastrado em Cadastros > Áreas") + '</option>' + atual + h;
    }
    function pintaTipo(){
      pintaInst();
      dg.querySelector("#pg-emb-w").hidden = S.d !== "Embarcação";
      dg.querySelector("#pg-dc-w").hidden = !ehDescarga();
      if(S.d !== "Embarcação") selEmb.value = "";
      pintaCarga();
    }
    var selCe2 = dg.querySelector("#pg-ce2"), selCli = dg.querySelector("#pg-cli"), selProd = dg.querySelector("#pg-prod");
    function ehDescarga(){ return S.d === "Embarcação" && S.f === "Descarga de Produtos"; }
    function retPorto(){ return tipoInst() === "porto" && S.f === "Retirada de carga"; }   /* caminhão busca carga do Porto: precisa do cliente */
    function comCarga(){ return !!tipoInst() && S.f !== "Serviços"; }                       /* entrega, retirada ou transferência de carga em instalação */
    /* embarque ou descarga: pede cliente e produto (Noronha não exige). O documento é escolhido depois, na Balança; aqui só se mostra a lista. */
    function cargaNavio(){ return S.d === "Embarcação" && (S.f === "Embarque de Produtos" || S.f === "Descarga de Produtos"); }
    function noronha(){ return noronhaCarga(j, selEmb.value, selCli.value); }
    /* descarga de longo curso / Mercosul: o operador escolhe a DI/DUIMP; cliente e produto vêm dela */
    function pedeDoc(){ return S.d === "Embarcação" && S.f === "Descarga de Produtos" && !!selEmb.value && !noronha() && ((j.def && j.def.navios) || []).some(function(n){ return n.ext && n.n === selEmb.value; }); }
    function docsPortao(){   /* liberadas, com número e com saldo (descarga direta não depende de saldo) */
      var comSaldo = {}; (col(j, "ce").lbl || []).forEach(function(x){ if(x.sn !== 0) comSaldo[x.v] = 1; });
      return docsDe(j, selEmb.value, S.f).filter(function(x){ return x.sit === "Liberada" && x.d && (comSaldo[x.v] || x.modal === "Descarga direta"); });
    }
    /* por que os documentos importados ainda não podem ser escolhidos */
    function pendencias(box, docs){
      var saldo = {}; (col(j, "ce").lbl || []).forEach(function(x){ saldo[x.v] = 1; });
      var l = docs.map(function(x){
        var f = [];
        if(!x.d) f.push("falta o nº da DI/DUIMP");
        if(x.sit !== "Liberada") f.push("não está liberado");
        if(!x.c) f.push("falta o cliente");
        if(!x.p) f.push("falta o produto");
        if(!f.length && !saldo[x.v] && x.modal !== "Descarga direta") f.push("sem saldo");
        return f.length ? "CE " + x.v + (x.p ? " (" + x.p + ")" : "") + ": " + f.join(", ") : "";
      }).filter(Boolean);
      var el = box.querySelector(".pg-pend");
      if(!el){ el = document.createElement("small"); el.className = "pg-pend"; el.style.display = "block"; box.appendChild(el); }
      el.textContent = l.length ? "Ainda não disponíveis (o coordenador ajusta em Cargas dos navios): " + l.slice(0, 4).join(" · ") + (l.length > 4 ? " · e mais " + (l.length - 4) : "") : "";
      el.hidden = !l.length;
    }
    function docEscolhido(){ return docsDe(j, selEmb.value, S.f).filter(function(x){ return x.v === selCe.value; })[0]; }
    function pintaEscolha(){
      var on = pedeDoc(), box = dg.querySelector("#pg-ce-w");
      box.hidden = !on;
      if(on){
        var l = docsPortao(), mesmo = selEmb.value === embIni, at = selCe.value || (mesmo ? ceIni : "");
        if(!l.some(function(x){ return x.v === at; }) && !(mesmo && at === ceIni)) at = "";
        if(!at && l.length === 1) at = l[0].v;
        selCe.innerHTML = '<option value="">' + (l.length ? "Selecione…" : "Nenhuma DI/DUIMP liberada para este navio: peça ao coordenador") + '</option>' +
          (at && !l.some(function(x){ return x.v === at; }) ? '<option value="' + esc(at) + '">' + esc((docsDe(j, selEmb.value, S.f).filter(function(x){ return x.v === at; })[0] || {}).d || "CE " + at) + '</option>' : "") +
          l.map(function(x){ return '<option value="' + esc(x.v) + '">' + esc(x.d) + '</option>'; }).join("");
        selCe.value = at;
        pendencias(box, docsDe(j, selEmb.value, S.f));
      } else selCe.value = "";
      var x = on && selCe.value ? docEscolhido() : null;
      if(x){ selCli.value = ""; selProd.value = ""; poeOpcao(selCli, x.c); poeOpcao(selProd, x.p); autoDoc = true; }
      else if(autoDoc){ selCli.value = ""; selProd.value = ""; autoDoc = false; }
      selCli.disabled = ro || !!(x && x.c); if(x && x.p) selProd.disabled = true;
    }
    function pintaDocs(){
      var box = dg.querySelector("#pg-docs"), l = cargaNavio() && !pedeDoc() && S.f === "Embarque de Produtos" && !noronha() ? docsDe(j, selEmb.value, S.f) : [];
      box.hidden = !l.length;
      box.innerHTML = l.length ? '<b>Documentos da carga (longo curso / Mercosul)</b><ul>' + l.map(function(x){ return '<li>' + esc(textoDoc(x)) + '</li>'; }).join("") + '</ul>' : "";
    }
    function pintaPeso(){   /* o que foi marcado no Line-up para este produto */
      var box = dg.querySelector("#pg-peso"), w = cargaNavio() ? pesoDe(j, selEmb.value, selProd.value, selCli.value, S.f) : "";
      box.hidden = !w; box.querySelector("p").innerHTML = w ? PESO_TXT[w] : "";
      dg.querySelector("#pg-teste").hidden = w !== "A";
    }
    selProd.addEventListener("change", pintaPeso); selCli.addEventListener("change", pintaPeso);
    function poeOpcao(sl, v){ if(!v) return; if(!Array.prototype.some.call(sl.options, function(o){ return o.value === v; })){ var o = document.createElement("option"); o.value = v; o.textContent = v; sl.appendChild(o); } sl.value = v; }
    function lote(){ return (col(j, "ce").lbl || []).filter(function(x){ return x.v === selCe2.value; })[0]; }
    function pintaCarga(){   /* escolhe o cliente; em instalação portuária aparecem os documentos dele; o documento escolhido define o produto */
      var cn = cargaNavio(), c = comCarga(), porto = tipoInst() === "porto", lt = porto && selCe2.value ? lote() : null;
      dg.querySelector("#pg-ce2-w").hidden = !(c && porto);
      dg.querySelector("#pg-cli-w").hidden = !(c || cn); dg.querySelector("#pg-prod-w").hidden = !(c || cn);
      dg.querySelector("#pg-cli-t").textContent = retPorto() || (cn && !noronha()) ? "Cliente *" : "Cliente";
      dg.querySelector("#pg-prod-w > span").textContent = cn && !noronha() ? "Produto *" : "Produto";
      if(!(c && porto)) selCe2.value = "";
      selCli.disabled = ro; selProd.disabled = ro || !!lt;   /* com o documento escolhido, o produto vem dele */
      pintaEscolha(); pintaDocs(); pintaPeso();
      if(c && porto) pendencias(dg.querySelector("#pg-ce2-w"), !selCli.value ? [] : ((j.def && j.def.lotes) || []).filter(function(x){ return x.at && x.fl === "Descarga" && norm(x.c) === norm(selCli.value); }));
    }
    function pintaLote(){   /* trocou o cliente: a lista de documentos acompanha; se o escolhido não é dele, sai */
      var at = selCe2.value, x = at ? lote() : null; if(x && norm(x.c) !== norm(selCli.value)) at = "";
      selCe2.innerHTML = lotesPorto(j, selCli.value, at); selCe2.value = at;
    }
    function escolheLote(){
      var x = selCe2.value ? lote() : null;
      if(x){ poeOpcao(selCli, x.c); poeOpcao(selProd, x.p); }
      pintaCarga();
    }
    function ler(){
      var o = {}; if(rec) Object.keys(rec).forEach(function(k){ o[k] = rec[k]; });   /* o servidor grava o registro inteiro: o que não está nesta tela segue como estava */
      if(dup){   /* da entrada copiada, fora da tela, só vão portaria, operador e (se for o mesmo veículo) as carretas */
        var mesmoVei = pk(dg.querySelector("#pg-placa").value) === pk(r0.placa);
        (mesmoVei ? ["operador", "gate_ent", "carreta", "bitrem"] : ["operador", "gate_ent"]).forEach(function(k){ if(r0[k]) o[k] = r0[k]; });
      }
      Array.prototype.forEach.call(dg.querySelectorAll("[data-k]"), function(f){ if(f.closest("[hidden]")) return; o[f.getAttribute("data-k")] = f.type === "checkbox" ? (f.checked ? "Sim" : "") : f.value; });
      if(cargaNavio()){ if(!pedeDoc()) o.ce = selEmb.value === embIni ? ceIni : ""; }   /* documento já vinculado (na Balança ou pela Operação de descarga) segue, se o navio é o mesmo */
      else if(!(comCarga() && tipoInst() === "porto")) o.ce = "";
      if(S.d !== "Embarcação" && rec && rec.destino === "Embarcação") o.embarcacao = "";   /* mudou o destino: a embarcação anterior sai */
      o.destino = S.d; o.finalidade = S.f; o.instalacao = tipoInst() ? S.i : ehDescarga() ? dg.querySelector("#pg-dc").value : "";
      if(rec && rec.instalacao && !o.instalacao && !rec.peso1 && /\(Vira\)/.test(o.oper || "")) o.oper = "";
      return o;
    }
    selTipo.onchange = function(){
      var p = selTipo.value.split("|"), d = p[0] || "";
      S.f = p[1] || ""; pedeLocal = d === "*";
      if(pedeLocal){   /* mantém o local já escolhido, se ele aceita a nova finalidade */
        if(!cat.some(function(g){ return g.d === S.d && g.inst && g.f.indexOf(S.f) >= 0; })){ S.d = ""; S.i = ""; }
      } else { S.d = d; S.i = ""; }
      pintaTipo();
    };
    selInst.onchange = function(){ var v = selInst.value, k = v.indexOf("|"); S.d = k < 0 ? "" : v.slice(0, k); S.i = k < 0 ? "" : v.slice(k + 1); pintaTipo(); };
    selEmb.onchange = pintaCarga;
    selCe.onchange = pintaCarga;
    /* as DI/DUIMP vão sendo lançadas ao longo do dia: ao abrir a janela, busca a lista atual */
    if(!ro) post({acao: "cad_lista", ent: "movimentos"}).then(function(r){ if(r && r.def){ j.def = r.def; if(dg.isConnected) pintaCarga(); } }, function(){});
    if(PRE && !rec){ var p0 = PRE; PRE = null; setTimeout(function(){   /* aberto pela Operação de descarga: navio e lote já escolhidos */
      selTipo.value = "Embarcação|Descarga de Produtos"; if(!selTipo.value) return; selTipo.onchange();
      selEmb.value = Array.prototype.map.call(selEmb.options, function(o){ return o.value; }).filter(function(v){ return v.toUpperCase() === p0.embarcacao.toUpperCase(); })[0] || "";
      ceIni = p0.ce || ""; embIni = selEmb.value; pintaCarga();
      var x = docsDe(j, selEmb.value, S.f).filter(function(d){ return d.v === ceIni; })[0]; if(x){ poeOpcao(selCli, x.c); poeOpcao(selProd, x.p); pintaCarga(); }
    }, 0); }
    selCli.onchange = function(){ if(tipoInst() === "porto") pintaLote(); pintaCarga(); };
    selCe2.onchange = escolheLote;

    /* Sugestões do cadastro (Motorista e Placa). Ao digitar, o servidor procura em Cadastros e a lista aparece embaixo do campo; escolher um item preenche o campo e o que dá para completar.
       Enquanto busca aparece "Buscando…"; se der erro (sem conexão, servidor desatualizado) o motivo aparece na própria lista, em vez de não acontecer nada. Texto digitado e não escolhido segue valendo. */
    function sugestao(cf){
      var input = cf.input, ul = cf.ul, tm = 0, nm = 0, res = [], ativo = -1;
      function fecha(){ ul.hidden = true; input.setAttribute("aria-expanded", "false"); ativo = -1; }
      function abre(){ ul.hidden = false; input.setAttribute("aria-expanded", "true"); ativo = -1; if(ul.scrollIntoView) ul.scrollIntoView({block:"nearest"}); }
      function aviso(t){ ul.innerHTML = '<li class="pg-sug-vz">' + esc(t) + '</li>'; abre(); }
      function mostra(){ ul.innerHTML = res.map(function(x, i){ return '<li role="option" data-i="' + i + '">' + cf.linha(x) + '</li>'; }).join(""); abre(); }
      function marca(){ Array.prototype.forEach.call(ul.children, function(li, i){ li.classList.toggle("on", i === ativo); li.setAttribute("aria-selected", i === ativo); }); if(ul.children[ativo] && ul.children[ativo].scrollIntoView) ul.children[ativo].scrollIntoView({block:"nearest"}); }
      function escolhe(i){ var x = res[i]; if(!x) return; fecha(); cf.escolhe(x); }
      input.addEventListener("input", function(){
        clearTimeout(tm); var q = input.value.trim();
        if(!cf.minimo(q)){ nm++; res = []; fecha(); return; }
        clearTimeout(tm);
        if(!cf.pronto() && cf.local && LST_P){   /* lista ainda baixando: espera (não dispara uma busca lenta por letra) e refaz a busca quando chegar */
          var n0 = ++nm; res = []; aviso("Carregando o cadastro…");
          LST_P.then(function(){ if(n0 === nm) input.dispatchEvent(new Event("input")); });
          return;
        }
        if(cf.pronto() && cf.local){
          res = cf.local(q); if(res.length){ nm++; mostra(); return; }
          if(cf.fresco()){ nm++; res = []; aviso(cf.vazio); carregaListas(); return; }   /* lista recente e sem a placa: responde na hora (e já atualiza em segundo plano, caso tenha sido cadastrada há pouco) */
        }   /* lista antiga: confere no servidor */
        var n = ++nm; res = []; aviso("Buscando…");
        tm = setTimeout(function(){
          post(cf.pedido(q)).then(function(r){
            if(n !== nm) return;
            res = cf.lista(r) || [];
            if(!res.length){ aviso(cf.vazio); return; }
            mostra();
          }, function(e){ if(n === nm){ res = []; aviso("Não foi possível buscar agora: " + (e && e.message ? e.message : "erro desconhecido") + "."); } });
        }, 250);
      });
      input.addEventListener("keydown", function(e){
        if(ul.hidden || !res.length) return;
        if(e.key === "ArrowDown"){ e.preventDefault(); ativo = Math.min(res.length - 1, ativo + 1); marca(); }
        else if(e.key === "ArrowUp"){ e.preventDefault(); ativo = Math.max(0, ativo - 1); marca(); }
        else if(e.key === "Enter" && ativo >= 0){ e.preventDefault(); escolhe(ativo); }
        else if(e.key === "Escape"){ e.stopPropagation(); fecha(); }
      });
      ul.addEventListener("mousedown", function(e){ var li = e.target.closest("li[data-i]"); if(li){ e.preventDefault(); escolhe(+li.getAttribute("data-i")); } });   /* mousedown: antes de o campo perder o foco */
      input.addEventListener("blur", function(){ setTimeout(fecha, 150); });
    }
    function preenche(k, v){   /* completa o campo só se estiver em branco (e, nas listas, só se o valor existir nas opções) */
      var f = dg.querySelector('[data-k="' + k + '"]'); if(!f || !v || f.value) return;
      if(f.tagName === "SELECT"){ if(Array.prototype.some.call(f.options, function(o){ return o.value === v; })) f.value = v; } else f.value = v;
      if(k === "transp") pintaAvulso();
    }
    /* Últimas viagens do motorista escolhido: tocar em uma preenche o formulário (placa, tipo de entrada, embarcação, cliente, produto…) provisoriamente, para o operador só conferir e ajustar. */
    var boxV = dg.querySelector("#pg-viag");
    function ponta(sl, v){ if(!v) return false; var ok = Array.prototype.some.call(sl.options, function(o){ return o.value === v; }); if(ok) sl.value = v; return ok; }
    function aplicaViagem(v){
      var inP = dg.querySelector("#pg-placa"); inP.value = v.placa; ponta(dg.querySelector('[data-k="tipo_veic"]'), v.tipo_veic); ponta(dg.querySelector('[data-k="transp"]'), v.transp); pintaAvulso();
      var inst = cat.some(function(g){ return g.d === v.destino && g.inst; }), chave = (inst ? "*" : v.destino) + "|" + v.finalidade;
      selTipo.value = chave;
      if(selTipo.value !== chave){ say("pg-msg", "O tipo de entrada dessa viagem não existe mais. Escolha o tipo de entrada.", true); return; }
      selTipo.onchange();
      if(inst){ ponta(selInst, v.destino + "|" + v.instalacao); selInst.onchange(); }
      if(v.destino === "Embarcação"){ if(ponta(selEmb, v.embarcacao)){ pintaCarga(); if(ponta(selCe, v.ce)) pintaCarga(); } }
      if(cargaNavio() && !pedeDoc()){ ponta(selCli, v.cliente); ponta(selProd, v.produto); pintaCarga(); }
      if(comCarga()){ ponta(selCli, v.cliente); if(tipoInst() === "porto"){ pintaLote(); pintaCarga(); ponta(selCe2, v.ce); if(selCe2.value) escolheLote(); } ponta(selProd, v.produto); }
      say("pg-msg", "Dados preenchidos da viagem de " + (v.em || "antes") + ". Confira antes de salvar.");
    }
    function viagens(m){
      if(!boxV || rec) return; boxV.hidden = true; boxV.innerHTML = "";
      post({acao: "motorista_viagens", nome: m.n, cpf: m.c || ""}).then(function(r){
        var l = (r && r.viagens) || []; if(!l.length || inMot.value !== m.n) return;
        boxV.innerHTML = '<b>Últimas viagens de ' + esc(m.n) + ' · toque para repetir</b>' + l.map(function(v, i){
          var t = rotulo(v.destino, v.finalidade, v.instalacao);
          return '<button type="button" class="pg-v" data-i="' + i + '"><span>' + esc(v.placa || "—") + (v.transp ? " · " + esc(v.transp) : "") + '</span><small>' + esc(t) + (v.embarcacao ? " · " + esc(v.embarcacao) : "") + (v.cliente ? " · " + esc(v.cliente) : "") + (v.em ? " · " + esc(v.em) : "") + '</small></button>';
        }).join("");
        boxV.hidden = false;
        boxV.onclick = function(e){ var b = e.target.closest(".pg-v"); if(b) aplicaViagem(l[+b.getAttribute("data-i")]); };
      }, function(){});   /* sem conexão ou servidor antigo: a lista só não aparece */
    }
    var inMot = dg.querySelector("#pg-mot"), inCpf = dg.querySelector("#pg-cpf"), cpfI = dg.querySelector("#pg-cpf-i");
    function mascara(c){ var d = String(c || "").replace(/\D/g, ""); return d.length === 11 ? "•••." + d.slice(3, 6) + "." + d.slice(6, 9) + "-••" : (c || ""); }
    function infoCpf(){ cpfI.textContent = inCpf.value ? "CPF vinculado: " + mascara(inCpf.value) : ""; }
    infoCpf();
    /* Cadastro incompleto do motorista: os campos que faltam aparecem aqui e a entrada só salva com os obrigatórios. Na edição, só quando o motorista é trocado. */
    var MX = {nome: "", faltam: [], pend: false};
    function mxCampo(k){ return dg.querySelector('[data-mx="' + k + '"]'); }
    function mxMostra(r){
      MX.faltam = (r && r.faltam) || [];
      ["cpf", "cnh", "cnh_val", "cat", "rg"].forEach(function(k){ var l = dg.querySelector('[data-mxl="' + k + '"]'); l.hidden = MX.faltam.indexOf(k) < 0; });
      var av = dg.querySelector("#pg-mx-aviso"), t = [];
      dg.querySelector("#pg-mx").hidden = !MX.faltam.length && !(r && r.vencida);
      if(r && r.vencida) t.push("ATENÇÃO: a CNH deste motorista está VENCIDA.");
      av.textContent = t.join(" "); av.hidden = !t.length;
    }
    /* Pela lista já baixada: resposta imediata. Mesma regra do servidor (com CPF, ele decide; senão o nome, sem homônimo). Quem não está na lista é motorista novo. */
    function achaLocal(nome){
      var c = inCpf.value.replace(/\D/g, ""), mesmos = LST.mot.filter(function(m){ return nk(m.n) === nk(nome); });
      if(c) return mesmos.filter(function(m){ return String(m.c).replace(/\D/g, "") === c; })[0] || mesmos.filter(function(m){ return !m.c; })[0] || null;
      return mesmos.filter(function(m){ return !m.c; })[0] || (mesmos.length === 1 ? mesmos[0] : null);
    }
    function focaFalta(){
      var k = ["cpf", "cnh", "cnh_val"].filter(function(k){ return MX.faltam.indexOf(k) >= 0 && !mxCampo(k).value; })[0];
      if(k) mxCampo(k).focus();
    }
    function confereMot(){
      var nome = inMot.value.trim(), chave = nome + "|" + inCpf.value;
      if(!nome || (rec && nome === String(rec.motorista || "").trim())){ MX.nome = chave; MX.pend = false; mxMostra(null); return; }
      if(MX.nome === chave) return;
      ["cpf", "cnh", "cnh_val", "cat", "rg"].forEach(function(k){ mxCampo(k).value = ""; }); mxMostra(null);
      MX.nome = chave;
      if(LST && LST.completo){
        var m = achaLocal(nome);
        MX.pend = false; mxMostra(m ? {faltam: m.f || [], vencida: !!m.v} : {faltam: ["cpf", "cnh", "cnh_val", "cat", "rg"]});
        return;
      }
      MX.pend = true;   /* lista ainda não chegou: pergunta ao servidor */
      post({acao: "motorista_dados", nome: nome, cpf: inCpf.value}).then(function(r){ if(MX.nome !== chave) return; MX.pend = false; mxMostra(r); },
        function(){ if(MX.nome !== chave) return; MX.pend = false; MX.nome = ""; });   /* sem conexão: confere de novo ao salvar */
    }
    if(!ro){
      inMot.addEventListener("blur", function(){ setTimeout(confereMot, 250); });   /* espera o toque na sugestão */
      /* Motorista: nome ou CPF. Escolher grava também o CPF, que separa os homônimos. */
      inMot.addEventListener("input", function(){ inCpf.value = ""; infoCpf(); if(boxV) boxV.hidden = true; });   /* mudou o texto: o CPF escolhido antes não vale mais */
      sugestao({
        input: inMot, ul: dg.querySelector("#pg-sug"),
        minimo: function(q){ return q.replace(/\D/g, "").length >= 3 || q.length >= 2; },
        pedido: function(q){ return {acao: "motorista_buscar", q: q}; },
        lista: function(r){ return r.motoristas; },
        local: filtraMot, pronto: function(){ return !!LST; }, fresco: function(){ return Date.now() - LST_T < 300000; },
        linha: function(m){ return '<b>' + esc(m.n) + '</b><span>' + (m.c ? "CPF " + esc(mascara(m.c)) : "sem CPF no cadastro") + (m.p ? " · <b>ENTRADA PROIBIDA: " + esc(m.p) + "</b>" : "") + '</span>'; },
        vazio: "Ninguém encontrado no cadastro de Motoristas. O nome digitado será cadastrado automaticamente ao salvar.",
        escolhe: function(m){ inMot.value = m.n; inCpf.value = m.c || ""; infoCpf(); viagens(m); confereMot(); focaFalta(); }
      });
      /* Placa: placa do cavalo. Ao escolher (ou digitar uma placa completa e sair do campo), o Tipo de veículo e a Transportadora se preenchem sozinhos, a partir do cadastro e da última entrada dessa placa. */
      var inPla = dg.querySelector("#pg-placa"), ULT = "", AUTO = {};
      if(dup){ ULT = pk(r0.placa); if(r0.tipo_veic) AUTO.tipo_veic = r0.tipo_veic; }   /* se trocar a placa, o tipo de veículo copiado dá lugar ao do novo veículo */
      function limpaAuto(){   /* trocou de placa: o que foi preenchido sozinho para a placa anterior sai (o que a pessoa mexeu fica) */
        Object.keys(AUTO).forEach(function(k){ var f = dg.querySelector('[data-k="' + k + '"]'); if(f && f.value === AUTO[k]) f.value = ""; });
        AUTO = {}; pintaAvulso();
      }
      function poe(k, v){ var f = dg.querySelector('[data-k="' + k + '"]'); if(!v || !f || f.value) return; preenche(k, v); if(f.value === v) AUTO[k] = v; }
      function completaPlaca(placa, tipoCad){
        if(rec) return;                                        /* editando uma autorização já salva: não mexe no que está lá */
        var k = pk(placa); if(k.length < 5 || k === ULT) return;
        ULT = k; limpaAuto(); poe("tipo_veic", tipoCad);       /* o tipo do cadastro entra na hora; o resto vem do histórico */
        post({acao: "veiculo_ultimo", placa: placa}).then(function(r){
          if(pk(inPla.value) !== k) return;                    /* já mudou a placa enquanto buscava */
          var u = (r && r.ultimo) || {}; poe("tipo_veic", u.t); poe("transp", u.e);
        }, function(){ ULT = ""; });                           /* servidor antigo ou sem conexão: o preenchimento automático só não acontece */
      }
      inPla.addEventListener("input", function(){ var k = pk(inPla.value); if(k !== ULT && VEI_IDX[k]) completaPlaca(inPla.value, VEI_IDX[k].t); });   /* digitou uma placa que existe no cadastro: preenche sem precisar escolher na lista */
      inPla.addEventListener("blur", function(){ completaPlaca(inPla.value, ""); });                                                                       /* placa fora do cadastro: ainda usa o histórico de entradas */
      sugestao({
        input: inPla, ul: dg.querySelector("#pg-sug-p"),
        minimo: function(q){ return q.replace(/[^A-Za-z0-9]/g, "").length >= 2; },
        pedido: function(q){ return {acao: "veiculo_buscar", q: q.toUpperCase()}; },
        lista: function(r){ return r.veiculos; },
        local: filtraVei, pronto: function(){ return !!VEI; }, fresco: function(){ return Date.now() - VEI_T < 300000; },
        linha: function(v){ return '<b>' + esc(v.p) + '</b><span>' + [v.r ? "carreta " + esc(v.r) : "", esc(v.t)].filter(Boolean).join(" · ") + '</span>'; },
        vazio: "Nenhum veículo com essa placa no cadastro de Veículos. A placa digitada será cadastrada automaticamente ao salvar.",
        escolhe: function(v){ inPla.value = v.p; completaPlaca(v.p, v.t); }
      });
    }
    var ok = dg.querySelector("#pg-ok");
    if(ok) ok.onclick = function(){
      var o = ler();
      if(!String(o.placa || "").trim()){ say("pg-msg", "Preencha: Placa do veículo.", true); return; }
      if(pedeLocal && !S.d){ say("pg-msg", "Escolha o local (Porto ou terceiros).", true); return; }
      if(!rec && (!S.d || !S.f)){ say("pg-msg", "Escolha o tipo de entrada (destino e finalidade).", true); return; }
      if(!ro && tipoInst() && !S.i && (!rec || S.d !== rec.destino)){ say("pg-msg", "Escolha o local " + (tipoInst() === "terc" ? "de terceiros." : "no Porto."), true); return; }
      if(S.d === "Embarcação" && !o.embarcacao){ say("pg-msg", "Escolha a embarcação.", true); return; }
      if(retPorto() && !o.ce && !o.cliente){ say("pg-msg", "Retirada de carga: escolha o cliente.", true); return; }
      if(pedeDoc() && !o.ce && (!rec || S.f !== rec.finalidade || o.embarcacao !== rec.embarcacao)){ say("pg-msg", "Escolha a DI/DUIMP que o caminhão vai buscar.", true); return; }
      if(cargaNavio() && !noronha() && (!rec || S.d !== rec.destino || S.f !== rec.finalidade)){
        if(!o.cliente){ say("pg-msg", "Escolha o cliente.", true); return; }
        if(!o.produto){ say("pg-msg", "Escolha o produto.", true); return; }
      }
      var motDados = null;
      if(String(o.motorista || "").trim() && !(rec && String(o.motorista).trim() === String(rec.motorista || "").trim())){
        if(MX.nome !== inMot.value.trim() + "|" + inCpf.value) confereMot();
        if(MX.pend){ say("pg-msg", "Conferindo o cadastro do motorista… toque em Salvar de novo.", true); return; }
        if(MX.faltam.length){
          var falta = ["cpf", "cnh", "cnh_val"].filter(function(k){ return MX.faltam.indexOf(k) >= 0 && !mxCampo(k).value.trim(); })[0];
          if(falta){ say("pg-msg", "Complete o cadastro do motorista: " + {cpf: "CPF", cnh: "Nº da CNH", cnh_val: "validade da CNH"}[falta] + ".", true); mxCampo(falta).focus(); return; }
          motDados = {}; MX.faltam.forEach(function(k){ motDados[k] = mxCampo(k).value.trim(); });
        }
      }
      /* salva em segundo plano: a janela fecha na hora e o porteiro segue trabalhando; se o servidor recusar ou a rede cair, ela volta preenchida com o motivo */
      var placaSalva = String(o.placa).toUpperCase();
      ok.disabled = true; say("pg-msg", "");
      dg._segura = true; dg.close(); dg.remove();
      if(typeof SALVANDO === "number") SALVANDO++;
      toast("Salvando a entrada de " + placaSalva + "…"); clearTimeout(toast.t);
      var fim = function(){ if(typeof SALVANDO === "number") SALVANDO--; };
      var motSalvo = motDados && LST && LST.completo ? achaLocal(String(o.motorista).trim()) : null;
      post({acao: "cad_salvar", ent: "movimentos", registro: o, motorista_dados: motDados}).then(function(r){
        fim(); LST_T = 0; if(motSalvo) motSalvo.f = (motSalvo.f || []).filter(function(k){ return !motDados[k]; }); cb(r); }, function(e){
        fim(); ok.disabled = false; dg._segura = false; document.body.appendChild(dg); dg.showModal(); say("pg-msg", e.message, true); toast("Não salvou: " + placaSalva, true);
      });
    };
    pintaTipo();
    if(!ro && !rec && inMot.value) confereMot();   /* entrada duplicada já vem com o motorista */
    if(selCe2.value) escolheLote();
    if(dup) say("pg-msg", "Dados copiados da entrada nº " + dup.nome + ". Confira e altere o que mudou antes de salvar." + (!dup.sai_em && !dup.virou ? " Atenção: essa entrada ainda está sem saída; a mesma placa só pode entrar de novo depois de registrada a saída." : ""));
    var f1 = dg.querySelector('[data-k="motorista"]'); if(f1 && !ro && !rec && window.matchMedia("(min-width:861px)").matches) f1.focus();
  }
  return {fin: fin, entrada:entrada, rotulo:rotulo, preparar:carregaListas};   /* preparar: baixa a lista de motoristas e veículos antes de a pessoa abrir "Nova entrada" */
})();
;

/* ################################ portaria.js ################################ */
/* =====================================================================================
   PORTARIA E BALANÇA (js/portaria.js)
   Autorização de Entrada (Pré-Gate), Registro de Saída e Trânsito no Terminal (Portão Principal), Pesagem, Ticket e Relatórios de Pesagem (Balança),
   Autorizar Saída (Portão Principal) e Veículos no Terminal (Relatórios, só consulta).
   · Os dados são a aba MOVIMENTOS (cadastro "movimentos" de apps-script/Code.gs; as regras ficam em movAntes_).
     Uma linha = uma passagem de veículo: Entrada → 1ª pesagem → 2ª pesagem → Autorização de saída → Saída.
   · O formulário é o mesmo motor dos cadastros (sistema.js, função form): aqui ficam as listas por etapa, o ticket e os relatórios.
     Cada lista abre o formulário já posicionado na seção da etapa (Pesagem, Autorização de saída, Saída).
   Depende de edit.js (post, toast, say, dlg, EDIT), app.js (esc, PORTO) e sistema.js (SIS.formMov, SIS.guarda).
   ===================================================================================== */
var PORT = (function(){
  var $ = function(id){ return document.getElementById(id); };
  var ENT = "movimentos", S = {item:"", root:null, j:null, f:{}, r:null, fopen:false};
  /* cada tela de lista: que situações mostra e em que seção do formulário abre */
  var ETAPAS = {
    "mv-entrada":  {tit:"Autorização de Entrada", lead:"Todos os veículos e a etapa em que cada um está. Use “+ Nova entrada” para autorizar a entrada de um veículo. O registro de que o veículo entrou é outra etapa, feita no Portão Principal.", foco:"Entrada", so:null, hoje:true},
    "mv-portao":   {tit:"Portão Principal", foco:"Portão", so:null, hoje:true},
    "mv-relent":   {tit:"Entradas autorizadas", so:null},
    "mv-terminal": {tit:"Veículos no terminal", lead:"Veículos que estão dentro do porto agora. Consulta: não altera nada. Use “Atualizar” para ver a situação mais recente.", foco:"Entrada", so:["No terminal", "1ª pesagem feita", "Pesagem concluída", "Saída autorizada"], leitura:true},
  };
  var CHIP = {"No terminal":"warn", "1ª pesagem feita":"warn", "Pesagem concluída":"warn", "Saída autorizada":"ok", "Saiu":"off"};

  function norm(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
  function nf(v){ return v === "" || v == null ? "" : Number(v).toLocaleString("pt-BR", {maximumFractionDigits:3}); }
  function dh(s){ var m = /^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)$/.exec(s || ""); return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]) : null; }
  function iso(d){ return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function perm(o){   /* permanência em horas:minutos (até a saída, ou até agora se ainda está no terminal) */
    var a = dh(o.ent_em); if(!a) return "";
    var b = dh(o.sai_em) || new Date(), mi = Math.max(0, Math.round((b - a) / 60000));
    return Math.floor(mi / 60) + ":" + ("0" + (mi % 60)).slice(-2);
  }
  function sit(o){
    if(o.sai_em) return "Saiu";
    if(o.aut === "Autorizada") return "Saída autorizada";
    if(o.virou) return "Viagem encerrada";
    if(o.peso1 !== "" && (o.peso2 !== "" || o.vazio)) return "Pesagem concluída";
    if(o.peso1 !== "") return "1ª pesagem feita";
    return "No terminal";
  }
  /* Recebimento: 1ª pesagem = veículo cheio (bruto). Retirada: 1ª pesagem = veículo vazio (tara). */
  function bruto(o){ if(o.peso1 === "" || o.peso2 === "") return ""; return Math.max(o.peso1, o.peso2); }
  function tara(o){ if(o.peso1 === "" || o.peso2 === "") return ""; return Math.min(o.peso1, o.peso2); }
  function opts(lista, sel, vazio){ return '<option value="">'+esc(vazio)+'</option>' + lista.map(function(x){ return '<option value="'+esc(x)+'"'+(x === sel ? " selected" : "")+'>'+esc(window.DEST ? DEST.fin(x) : x)+'</option>'; }).join(""); }
  function distintos(campo){ var m = {}; S.j.itens.forEach(function(o){ if(o[campo]) m[o[campo]] = 1; }); return Object.keys(m).sort(function(a, b){ return a.localeCompare(b, "pt-BR"); }); }
  /* destino e finalidade: a lista vem do servidor (def.destinos); valores antigos que saíram da lista continuam aparecendo no filtro (histórico) */
  function ordena(m){ return Object.keys(m).sort(function(a, b){ return a.localeCompare(b, "pt-BR"); }); }
  function listaDest(){ var m = {}; (S.j.def.destinos || []).forEach(function(g){ m[g.d] = 1; }); S.j.itens.forEach(function(o){ if(o.destino) m[o.destino] = 1; }); return ordena(m); }
  function listaFin(dest){
    var m = {}; (S.j.def.destinos || []).forEach(function(g){ if(!dest || g.d === dest) g.f.forEach(function(x){ m[x] = 1; }); });
    S.j.itens.forEach(function(o){ if(o.finalidade && (!dest || o.destino === dest)) m[o.finalidade] = 1; });
    return ordena(m);
  }
  /* descrição do destino (ex.: "Pátio/Cais/armazém/Administração/oficina"), vinda do servidor: aparece ao passar o mouse */
  function txtDest(o){ return [window.DEST ? DEST.rotulo(o.destino, o.finalidade, o.instalacao) : o.finalidade, o.tipo].filter(Boolean).join(" - "); }   /* Tipo de entrada: texto corrido, sem cor nem destaque */
  function celDest(o){ return esc(txtDest(o) || "—"); }
  /* Autorização de Entrada do Pré-Gate: janela enxuta (js/pregate-destino.js). Servidor antigo, sem a lista de destinos: cai no formulário geral. */
  function formEntrada(id, pre){
    if(!window.DEST || !S.j.def.destinos) return SIS.formMov(id, "Entrada");
    DEST.entrada(S.j, id, function(r){ SIS.guarda(r); atualiza(r); toast("Salvo."); if(window.opqInvalida) opqInvalida(); }, pre);
  }
  function opcoesDef(k){ var c = S.j.def.cols.filter(function(x){ return x.k === k; })[0]; return c && c.op ? c.op : []; }

  /* ---------- entrada da tela ---------- */
  var PED = null;   /* pedido da lista em andamento: ninguém pede a mesma lista duas vezes ao mesmo tempo */
  function busca(){
    if(PED) return PED;
    var base = SIS.movs(), tk = EDIT.token;
    PED = post({acao:"cad_lista", ent:ENT}).then(function(j){
      PED = null;
      if(tk !== EDIT.token) throw new Error("Sessão encerrada.");
      var atual = SIS.movs();
      if(atual && atual !== base) return atual;   /* algo foi salvo enquanto a resposta vinha: vale o que foi salvo */
      SIS.guarda(j); return j;
    }, function(e){ PED = null; throw e; });
    return PED;
  }
  function preparar(){ if(!SIS.movs()) busca().catch(function(){}); }   /* logo após o login, deixa a lista pronta */
  function tela(root, item){
    S.item = item; S.root = root; S.fopen = false; PG.max = PG_LOTE; S.f = {q:"", de:"", ate:"", tp:"", transp:"", sit:"", cli:"", prod:"", todas:false, dest:"", fin:"", num:"", placa:"", mot:""};
    if(item === "mv-relent") S.f.de = S.f.ate = iso(new Date());   /* relatório começa em "hoje"; o Trânsito no Porto mostra todos: ninguém some da lista */
    if(/^mv-/.test(item) && window.DEST && DEST.preparar) DEST.preparar();   /* já baixa motoristas e veículos para a "Nova entrada" sugerir na hora */
    /* Listas (Pré-Gate, Portão): mostra na hora a última lista recebida e atualiza por trás. Balança, ticket e relatórios têm campos sendo preenchidos: esperam a resposta. */
    var guardada = /^mv-(balanca|ticket|rel)/.test(item) ? null : SIS.movs();
    if(guardada){ S.j = guardada; desenha(); }
    else root.innerHTML = moldura(item, '<div class="cd-vazio">Carregando…</div>');
    busca().then(function(j){
      if(S.item !== item) return;
      var igual = guardada && JSON.stringify(guardada.itens) === JSON.stringify(j.itens);
      S.j = j; if(!igual) desenha();
    }, function(e){
      if(S.item !== item) return;
      if(guardada) return toast("Não foi possível atualizar a lista: " + e.message, true);
      root.innerHTML = moldura(item, '<div class="cd-vazio"><b>Não foi possível abrir</b>'+esc(e.message)+'<div style="margin-top:12px"><button class="btn" type="button" id="mv-tent">Tentar de novo</button></div></div>');
      $("mv-tent").onclick = function(){ tela(root, item); };
    });
  }
  /* enquanto carrega, a janela já abre com a mesma moldura da tela pronta (antes aparecia um quadro claro e "pulava") */
  function moldura(item, corpo){
    var t = item === "mv-balanca" ? "Balança" : item === "mv-entrada" || item === "mv-portao" ? ETAPAS[item].tit : "";
    return t ? '<div class="pg"><header class="pg-topo"><h2>' + esc(t) + '</h2></header><div class="pg-rolo">' + corpo + '</div></div>' : corpo;
  }
  function ativa(item){ return /^mv-/.test(item || "") && S.item === item; }
  function atualiza(r){ S.j = r; if(S.item && S.root && S.root.isConnected) desenha(); }   /* resposta que chega depois de trocar de tela só guarda os dados */
  function desenha(){
    if(S.item === "mv-ticket") return telaTicket();
    if(S.item === "mv-reldest") return telaRelDest();
    if(S.item === "mv-relent") return telaRelEnt();
    if(S.item === "mv-rel" || S.item === "mv-relterc") return telaRel(S.item === "mv-relterc");
    if(S.item === "mv-balanca") return BAL.desenha(S.root, S.j, function(){ tela(S.root, S.item); });
    telaLista();
  }

  /* ---------- cartões no padrão do Line-up ----------
     Mesmas classes do Line-up (js/app.js rowBase + js/edit.js botoes): .row.ed com Berço/Embarcação/Carga/Agência/Datas/Progresso, chip de situação
     e a coluna "Botões de ação" com ícone + nome. Aqui: Entrada (nº) / Veículo / Carga / Tipo de entrada / Datas / Pesagem.
     Usado pelas listas desta tela, pelo Ticket e pelo "Trânsito no terminal" da Balança (balanca.js). */
  var IC = {
    peso:   bico('<path d="M12 4v16M7 20h10"/><path d="M5 8h14"/><path d="m5 8-2.5 6a2.5 2.5 0 0 0 5 0z"/><path d="m19 8-2.5 6a2.5 2.5 0 0 0 5 0z"/>'),
    ticket: bico('<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z"/><path d="M14.5 6.5v11" stroke-dasharray="1.6 2.2"/>'),
    reg:    bico('<path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M14 3.5V8h4M8.5 12h7M8.5 15.5h7"/>'),
    ok:     bico('<circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.3 2.6 2.6 4.8-5.2"/>')
  };
  /* botão de ação, igual ao do Line-up (ícone + nome; o nome completo fica no title). attr = nome do atributo data-* que a tela usa para tratar o clique */
  function bi(attr, act, icone, nome, cls, rot, id){ return '<button class="btn ico'+(cls ? " "+cls : "")+'" type="button" data-'+attr+'="'+act+'" data-id="'+esc(id)+'" title="'+esc(nome)+'">'+icone+'<span class="bl">'+esc(rot || nome)+'</span></button>'; }
  function selo(v){ return v === "Balança" ? ' <small class="ba-sel" title="Peso lido da balança (leitura automática)">⚖ auto</small>' : v === "Manual" ? ' <small class="ba-sel man" title="Peso digitado">manual</small>' : ""; }
  function cabeca(){ return '<div class="row head ed">'+["Entrada", "Veículo", "Carga", "Tipo de entrada", "Datas", "Pesagem"].map(function(h){ return '<div>'+h+'</div>'; }).join("")+'<div class="h-acts">Botões de ação</div></div>'; }
  function linha(o, btns){
    var s = rotSit(o), sp = function(r, v){ return v ? '<div><span>'+r+'</span> <b>'+esc(v)+'</b></div>' : ""; };
    var kg = function(v){ return v === "" || v == null ? "—" : nf(v) + " kg"; };
    var tipo = '<div class="tp-txt">'+esc(txtDest(o) || o.oper || "Não informado")+'</div>';
    var cls = clsSit(s);
    return '<div class="row ed mvr" data-id="'+esc(o.id)+'">'+
      '<div class="c-berth berth-n'+(String(o.nome).length > 3 ? " sm" : "")+'"><small>ENTRADA</small>'+esc(o.nome)+'</div>'+
      '<div class="c-ship"><div class="ship">'+esc(o.placa || "—")+(o.carreta ? ' <span class="meta">/ '+esc(o.carreta)+'</span>' : "")+'</div><div class="specs">'+sp("Motorista", o.motorista)+sp("Transportadora", o.transp)+'</div></div>'+
      '<div class="c-rest">'+
        '<div class="c-cargo"><span class="lab">Carga</span><div class="cargo">'+esc(o.produto || "Não informada")+'</div>'+(o.cliente ? '<div class="meta">Cliente: '+esc(o.cliente)+'</div>' : "")+(o.embarcacao ? '<div class="meta">Embarcação: '+esc(o.embarcacao)+'</div>' : "")+(o.di ? '<div class="meta">DI: '+esc(o.di)+'</div>' : "")+'</div>'+
        '<div class="c-who"><span class="lab">Tipo de entrada</span>'+tipo+'</div>'+
        '<div class="c-when when"><span class="lab">Datas</span><div>Entrada '+esc(o.ent_em || "—")+'</div>'+(o.sai_em ? '<div>Saída '+esc(o.sai_em)+'</div>' : "")+'<div class="meta">Permanência '+esc(perm(o) || "—")+'</div></div>'+
        '<div class="c-prog prog"><span class="lab">Pesagem</span><div>1ª <b>'+kg(o.peso1)+'</b>'+selo(o.orig1)+'</div><div>2ª <b>'+(o.vazio ? "Vazio" : kg(o.peso2))+'</b>'+(o.vazio ? "" : selo(o.orig2))+'</div><div class="meta">Líquido <b>'+kg(o.liquido)+'</b></div></div>'+
      '</div><div class="acts"><span class="chip '+cls+'">'+esc(s)+'</span><div class="abtns">'+(btns || "")+'</div></div></div>';
  }
  /* botões das listas desta tela: o azul é o PRÓXIMO PASSO da etapa; o resto é comum a todas (Editar, Registro, Ticket, Duplicar, Excluir) */
  function botoesLinha(o, foco){
    var pode = S.j.podeEditar, h = "", b = function(a, ic, n, c, r){ var x = {entrar:"x_ent", balanca:"x_pes", saida:"x_sai", autorizar:"x_sai"}[a]; if(x && !podeAc(x) && !(a === "autorizar" && podeAc("x_lib"))) return ""; return bi("act", a, ic, n, c, r, o.id); };
    if(pode){
      if(foco === "Portão" && !o.sai_em && !o.virou){   /* Portão Principal: registra a entrada, autoriza e registra a saída na própria linha */
        if(controlaEntrada() && !o.ent_reg_em && sit(o) === "No terminal") h += b("entrar", IC.ok, "Registrar a entrada", "pri rotulo", "Registrar entrada");
        if(o.aut === "Autorizada") h += b("saida", BICO_SAIDA, "Registrar a saída", "pri rotulo", "Registrar saída");
        else if(passo(o) === "saida") h += b("autorizar", IC.ok, "Autorizar a saída", "pri rotulo", "Autorizar saída");
        else if(podeAc("x_lib") && passo(o) !== "entrada") h += b("autorizar", IC.ok, "Liberar a saída sem pesagem (administrador)", "rotulo", "Liberar sem pesar");
      }
      if(foco === "Entrada" && S.j.podeExcluir) h += b("editar", BICO_EDIT, "Editar a entrada", "pri", "Editar");   /* editar e excluir: só no Pré-Gate */
    }
    if(pode && ETAPAS[S.item].hoje && SIS.podeBalanca() && /^p[12]$/.test(passo(o)) && !semPeso(o)) h = b("balanca", IC.peso, "Abrir a pesagem", "pri rotulo", passo(o) === "p1" ? "1ª pesagem" : "2ª pesagem") + h;
    h += b("registro", IC.reg, "Imprimir a autorização de entrada", "", "Autorização");
    if(o.peso1 !== "") h += b("ticket", IC.ticket, "Imprimir o ticket de pesagem", foco === "Ticket" ? "pri" : "", "Ticket");
    if(pode && foco !== "Portão") h += b("duplicar", BICO_COPIA, "Duplicar a entrada (copiar os dados do veículo)", "", "Duplicar");
    if(foco === "Entrada" && S.j.podeExcluir) h += b("excluir", BICO_LIXO, "Excluir a entrada", "dng", "Excluir");
    return h;
  }
  function acaoLinha(e){
    var bt = e.target.closest("button[data-act]"); if(!bt) return;
    var a = bt.getAttribute("data-act"), o = achar(bt.getAttribute("data-id")); if(!o) return;
    if(a === "balanca") BAL.pesar(o.id, S.j);
    else if(a === "autorizar") autorizar(o.id);
    else if(a === "entrar") registrarEntrada(o.id);
    else if(a === "saida") registrarSaida(o.id);
    else if(a === "editar") formEntrada(o.id);
    else if(a === "registro") registroEntrada(o);
    else if(a === "ticket") ticket(o);
    else if(a === "duplicar"){ if(S.item === "mv-entrada") formEntrada("", {copia: o}); else duplicar(o); }   /* Pré-Gate: abre o cadastro preenchido; nada é gravado sozinho */
    else if(a === "excluir") excluir(o);
  }
  /* exclusão só com motivo: ele é gravado no banco, junto com quem excluiu e quando */
  function excluir(o){
    if(!S.j.motivoExclusao) return toast("Para excluir, atualize o Apps Script (Code.gs) e publique uma nova versão.", true);
    var d = dlg('<h2>Excluir entrada · '+esc(o.placa)+'</h2><p>A entrada nº <b>'+esc(o.nome)+'</b> sai do sistema, fica guardada no banco para auditoria e o saldo volta para a origem.</p>'+
      '<label class="au-gate"><span>Motivo da exclusão *</span><input id="ex-motivo" maxlength="200" autocomplete="off" placeholder="Ex.: lançamento em duplicidade"></label>'+
      '<div class="msg" id="ex-m"></div><div class="btns"><button type="button" class="btn" data-x>Cancelar</button><button type="button" class="btn dng" id="ex-ok">Excluir</button></div>');
    d.querySelector("#ex-ok").onclick = function(){
      var bt = this, campo = d.querySelector("#ex-motivo"), motivo = campo.value.trim();
      if(!motivo){ say("ex-m", "Informe o motivo da exclusão.", true); campo.focus(); return; }
      bt.disabled = true; say("ex-m", "Excluindo…");
      post({acao:"cad_excluir", ent:ENT, id:o.id, motivo:motivo}).then(function(j){ d.close(); SIS.guarda(j); atualiza(j); toast("Excluído."); }, function(x){ bt.disabled = false; say("ex-m", x.message, true); });
    };
  }
  /* Duplicar: nova entrada com os mesmos dados do veículo. Já pesado: segue a regra da Balança (Vira reaproveita a tara; as demais viram nova entrada). */
  function duplicar(o){
    if(o.peso1 !== "" && window.BAL) return BAL.viagem(o, S.j);
    if(!o.destino && S.j.def.destinos) return toast("Esta entrada é antiga e não tem destino. Use Editar para informar o destino e a finalidade e tente de novo.", true);
    var d = dlg('<h2>Duplicar entrada · '+esc(o.placa)+'</h2><p>Cria uma nova entrada com os mesmos dados do veículo, para registrar outra passagem. Pesos, autorização e saída começam em branco.</p>'+
      '<div class="msg" id="dp-m"></div><div class="btns"><button type="button" class="btn" data-x>Cancelar</button><button type="button" class="btn pri" id="dp-ok">Duplicar</button></div>');
    d.querySelector("#dp-ok").onclick = function(){
      var bt = this; bt.disabled = true; say("dp-m", "Salvando…");
      var reg = {}; Object.keys(o).forEach(function(k){ reg[k] = o[k]; });
      ["id", "nome", "ent_em", "peso1", "pes1_em", "peso2", "pes2_em", "liquido", "vazio", "virou", "aut", "aut_em", "conf", "sai_em", "gate_sai", "solicit", "orig1", "orig2", "teste", "teste_un", "lib_motivo", "aut_motivo"].forEach(function(k){ reg[k] = ""; });
      post({acao:"cad_salvar", ent:ENT, registro:reg}).then(function(r){ d.close(); SIS.guarda(r); atualiza(r); toast("Entrada duplicada."); }, function(x){ bt.disabled = false; say("dp-m", x.message, true); });
    };
  }
  function listaCartoes(its, foco, redesenha){
    var r = recorte("mv-" + S.item, its, JSON.stringify(S.f), redesenha);
    return '<div class="list mvl">'+cabeca()+r.ver.map(function(o){ return linha(o, botoesLinha(o, foco)); }).join("")+'</div>'+r.mais;
  }

  /* ---------- listas por etapa ---------- */
  function filtra(){
    var f = S.f, cfg = ETAPAS[S.item], t = norm(f.q);
    var de = f.de ? new Date(f.de + "T00:00:00") : null, ate = f.ate ? new Date(f.ate + "T23:59:59") : null;
    return S.j.itens.filter(function(o){
      var s = sit(o), d = dh(o.ent_em);
      if(cfg.so && cfg.so.indexOf(s) < 0) return false;
      if(f.tp && o.tipo !== f.tp) return false;
      if(f.transp && o.transp !== f.transp) return false;
      if(f.dest && o.destino !== f.dest) return false;
      if(f.fin && o.finalidade !== f.fin) return false;
      if(f.sit && rotSit(o) !== f.sit) return false;
      if(cfg.semReg && o.ent_reg_em) return false;
      if(f.num && String(o.nome).indexOf(f.num.trim()) < 0) return false;
      if(f.placa && norm(o.placa + " " + (o.carreta || "")).indexOf(norm(f.placa).replace(/[\s-]/g, "")) < 0) return false;
      if(f.mot && norm(o.motorista || "").indexOf(norm(f.mot)) < 0) return false;
      if(f.prod && o.produto !== f.prod) return false;
      if(de && (!d || d < de)) return false;
      if(ate && (!d || d > ate)) return false;
      if(t && norm([o.nome, o.placa, o.carreta, o.transp, o.motorista, o.produto, o.cliente, o.solicit, o.destino, o.finalidade, window.DEST ? DEST.fin(o.finalidade) : ""].join(" ")).indexOf(t) < 0) return false;
      return true;
    }).sort(function(a, b){ return ((dh(b.ent_em) || 0) - (dh(a.ent_em) || 0)) || ((+b.nome) - (+a.nome)); });
  }
  /* ---------- filtros recolhíveis (Autorização de Entrada): atalhos de período, chips dos filtros ativos ---------- */
  var PRE = [["Hoje", 0, 0], ["Últimos 7 dias", -7, 0], ["Últimos 30 dias", -30, 0]];
  function fpre(p){ var h = new Date(); return [iso(new Date(h.getFullYear(), h.getMonth(), h.getDate() + p[1])), iso(new Date(h.getFullYear(), h.getMonth(), h.getDate() + p[2]))]; }
  function brd(v){ return v ? v.split("-").reverse().join("/") : ""; }
  function chipsF(){
    var f = S.f, o = [];
    if(f.de || f.ate) o.push(["date", "Entrada: " + (f.de && f.de === f.ate ? brd(f.de) : f.de && f.ate ? brd(f.de) + " – " + brd(f.ate) : f.de ? "a partir de " + brd(f.de) : "até " + brd(f.ate))]);
    if(f.transp) o.push(["transp", "Transportadora: " + f.transp]);
    if(f.tp) o.push(["tp", "Tipo: " + f.tp]);
    if(f.dest) o.push(["dest", "Destino: " + f.dest]);
    if(f.fin) o.push(["fin", "Finalidade: " + (window.DEST ? DEST.fin(f.fin) : f.fin)]);
    if(f.sit) o.push(["sit", "Situação: " + f.sit]);
    return o;
  }
  function limpaF(k){   /* tira um filtro e deixa os campos do painel de acordo */
    var f = S.f;
    if(k === "date"){ f.de = ""; f.ate = ""; if($("mv-de")) $("mv-de").value = ""; if($("mv-ate")) $("mv-ate").value = ""; return; }
    f[k] = ""; if($("mv-" + k)) $("mv-" + k).value = "";
    if(k === "dest"){ f.fin = ""; if($("mv-fin")) $("mv-fin").innerHTML = opts(listaFin(""), "", "Todas as finalidades"); }
  }
  function resumoF(){
    var box = $("mv-fsum"); if(!box) return;
    var ch = chipsF(), b = $("mv-fbadge"), f = S.f;
    if(b){ b.hidden = !ch.length; b.textContent = ch.length; }
    Array.prototype.forEach.call(document.querySelectorAll("#mv-fpanel [data-pre]"), function(x){ x.setAttribute("aria-pressed", String(x.getAttribute("data-from") === f.de && x.getAttribute("data-to") === f.ate)); });
    box.innerHTML = ch.map(function(c){ return '<span class="fchip">'+esc(c[1])+'<button type="button" data-rm="'+esc(c[0])+'" aria-label="Remover filtro '+esc(c[1])+'">×</button></span>'; }).join("") +
      (ch.length || f.q ? '<button class="fclear" type="button" data-clearall>Limpar tudo</button>' : "");
  }
  function telaLista(){
    var cfg = ETAPAS[S.item], j = S.j, f = S.f, pode = j.podeEditar;
    if(cfg.hoje) return telaPG();
    var novo = cfg.hoje || cfg.completo;   /* o botão de nova entrada aparece no Autorização de Entrada e no Trânsito */
    var temDest = !!S.j.def.destinos;
    var cQ = '<input class="q" id="mv-q" type="search" placeholder="Buscar por nº, placa, transportadora, produto…" aria-label="Buscar" autocomplete="off" value="'+esc(f.q)+'">';
    var bNovo = pode && novo ? '<button class="btn pri" id="mv-new" type="button">+ Nova entrada</button>' : "";
    var bImpA = cfg.hoje ? '<button class="btn" id="mv-impa" type="button" title="Imprimir a lista com os filtros aplicados" aria-label="Imprimir a lista"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><path d="M7 8.5V4h10v4.5"/><path d="M7 17H5.5a1.8 1.8 0 0 1-1.8-1.8v-4.9a1.8 1.8 0 0 1 1.8-1.8h13a1.8 1.8 0 0 1 1.8 1.8v4.9a1.8 1.8 0 0 1-1.8 1.8H17"/><path d="M7 13.5h10V20H7z"/></svg></button>' : "";
    var bLeit = cfg.leitura ? '<button class="btn" id="mv-imp" type="button" title="Imprimir" aria-label="Imprimir"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><path d="M7 8.5V4h10v4.5"/><path d="M7 17H5.5a1.8 1.8 0 0 1-1.8-1.8v-4.9a1.8 1.8 0 0 1 1.8-1.8h13a1.8 1.8 0 0 1 1.8 1.8v4.9a1.8 1.8 0 0 1-1.8 1.8H17"/><path d="M7 13.5h10V20H7z"/></svg></button><button class="btn pri" id="mv-atu" type="button">Atualizar</button>' : "";
    var cabeca = '<div class="mv-cont" id="mv-cont"></div>';
    {
      /* filtros recolhidos atrás de um ícone, como no line-up: busca + ícone (com contador) + nova entrada; o painel abre embaixo e os filtros ativos viram "chips" */
      var ff = function(rot, corpo, w2){ return '<div class="ff'+(w2 ? " w2" : "")+'"><span class="fl">'+rot+'</span>'+corpo+'</div>'; };
      var pre = PRE.map(function(p){ var r = fpre(p); return '<button type="button" data-pre data-from="'+r[0]+'" data-to="'+r[1]+'" aria-pressed="'+(f.de === r[0] && f.ate === r[1])+'">'+p[0]+'</button>'; }).join("");
      var painel = (cfg.leitura ? "" : ff("Período · Entrada", '<div class="dr"><input type="date" id="mv-de" value="'+esc(f.de)+'" aria-label="De"><span>até</span><input type="date" id="mv-ate" value="'+esc(f.ate)+'" aria-label="Até"></div><div class="pre">'+pre+'</div>', true))+
        ff("Transportadora", '<select id="mv-transp" aria-label="Transportadora">'+opts(distintos("transp"), f.transp, "Todas as transportadoras")+'</select>')+
        ff("Tipo", '<select id="mv-tp" aria-label="Tipo">'+opts(["Recebimento", "Retirada"], f.tp, "Recebimentos e retiradas")+'</select>')+
        (temDest ? ff("Destino", '<select id="mv-dest" aria-label="Destino">'+opts(listaDest(), f.dest, "Todos os destinos")+'</select>')+ff("Finalidade", '<select id="mv-fin" aria-label="Finalidade">'+opts(listaFin(f.dest), f.fin, "Todas as finalidades")+'</select>') : "")+
        (cfg.completo ? ff("Situação", '<select id="mv-sit" aria-label="Situação">'+opts(["Entrada autorizada", "Entrada registrada", "1ª pesagem realizada", "Pesagem realizada", "Saída autorizada", "Saída registrada"], f.sit, "Todas as situações")+'</select>') : "");
      S.root.innerHTML = cabeca+
        '<div class="cd-top mv-tools">'+cQ+
        '<button class="btn-f ibtn mv-fbtn'+(S.fopen ? " on" : "")+'" id="mv-fbtn" type="button" aria-expanded="'+S.fopen+'" aria-controls="mv-fpanel" title="Filtros" aria-label="Filtros"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M6 12h12M10 18h4"/></svg><span class="badge" id="mv-fbadge" hidden>0</span></button>'+
        '<span class="n" id="mv-n"></span>'+bImpA+bNovo+bLeit+'</div>'+
        '<div class="fpanel mv-fpanel" id="mv-fpanel"'+(S.fopen ? "" : " hidden")+'>'+painel+'</div>'+
        '<div class="fsum mv-fsum" id="mv-fsum" aria-live="polite"></div>'+
        '<section class="mv-bloco"><h3 class="mv-h">'+esc(cfg.tit)+' <small id="mv-hn"></small></h3><div id="mv-lista"></div></section>';
      $("mv-fbtn").onclick = function(){
        S.fopen = !S.fopen; $("mv-fpanel").hidden = !S.fopen; this.setAttribute("aria-expanded", String(S.fopen)); this.classList.toggle("on", S.fopen);
        if(S.fopen) $("mv-fpanel").scrollIntoView({block:"nearest", behavior:"smooth"});
      };
      $("mv-fpanel").onclick = function(e){   /* atalhos de período (Hoje, 7 dias, 30 dias) */
        var b = e.target.closest("[data-pre]"); if(!b) return;
        var on = b.getAttribute("aria-pressed") === "true";
        f.de = on ? "" : b.getAttribute("data-from"); f.ate = on ? "" : b.getAttribute("data-to");
        if($("mv-de")) $("mv-de").value = f.de; if($("mv-ate")) $("mv-ate").value = f.ate; lista();
      };
      $("mv-fsum").onclick = function(e){
        var rm = e.target.closest("[data-rm]"), todos = ["date", "transp", "tp", "dest", "fin", "sit"];
        if(rm) limpaF(rm.getAttribute("data-rm"));
        else if(e.target.closest("[data-clearall]")){ todos.forEach(limpaF); f.q = ""; $("mv-q").value = ""; }
        else return;
        lista();
      };
    }
    var nova = {q:"mv-q", de:"mv-de", ate:"mv-ate", transp:"mv-transp", tp:"mv-tp", sit:"mv-sit"};
    Object.keys(nova).forEach(function(k){ var e = $(nova[k]); if(e) e[k === "q" ? "oninput" : "onchange"] = function(){ f[k] = e.value; lista(); }; });
    if($("mv-dest")){
      $("mv-dest").onchange = function(){ f.dest = this.value; f.fin = ""; $("mv-fin").innerHTML = opts(listaFin(f.dest), "", "Todas as finalidades"); lista(); };   /* trocou o destino: as finalidades do filtro acompanham */
      $("mv-fin").onchange = function(){ f.fin = this.value; lista(); };
    }
    if($("mv-new")) $("mv-new").onclick = function(){ formEntrada(""); };
    if($("mv-impa")) $("mv-impa").onclick = impLista;
    if($("mv-atu")) $("mv-atu").onclick = function(){ tela(S.root, S.item); };
    if($("mv-imp")) $("mv-imp").onclick = function(){ var its = filtra(); imprimir("Trânsito de Veículos no Porto", '<table><thead><tr><th>Entrada nº</th><th>Entrada em</th><th>Permanência</th><th>Placa</th><th>Transportadora</th><th>Produto</th><th>Cliente</th><th>Destino</th><th>Finalidade</th><th>Situação</th></tr></thead><tbody>'+its.map(function(o){ return '<tr><td>'+esc(o.nome)+'</td><td>'+esc(o.ent_em)+'</td><td>'+perm(o)+'</td><td>'+esc(o.placa)+'</td><td>'+esc(o.transp || "")+'</td><td>'+esc(o.produto || "")+'</td><td>'+esc(o.cliente || "")+'</td><td>'+esc((o.destino || "") + (o.instalacao ? " · " + o.instalacao : ""))+'</td><td>'+esc(o.finalidade || "")+'</td><td>'+esc(rotSit(o))+'</td></tr>'; }).join("")+'</tbody></table>'); };
    if(cfg.leitura) return lista();
    if(!cfg.leitura) $("mv-lista").onclick = acaoLinha;
    lista();
  }
  /* ---------- Pré-Gate: tabela compacta (centenas de entradas por dia), com ordenação e filtro nas próprias colunas ---------- */
  /* etapa em que o veículo está (o nome que aparece na tela) */
  function rotSit(o){
    var s = sit(o);
    if(s === "No terminal") return o.ent_reg_em ? "Entrada registrada" : "Entrada autorizada";
    return {"1ª pesagem feita":"1ª pesagem realizada", "Pesagem concluída":"Pesagem realizada", "Saiu":"Saída registrada"}[s] || s;
  }
  function clsSit(s){ return /^(Entrada|Saída) autorizada$|^Entrada registrada$/.test(s) ? "ok" : s === "Saída registrada" || s === "Viagem encerrada" ? "" : "warn"; }
  var PG_LOTE = 30, PG = {ord:"ent", dir:-1, max:PG_LOTE, aberta:"", hmax:30, haberta:""};   /* PG_LOTE: quantas entradas a lista mostra de cada vez */
  /* [chave, título, valor para ordenar] · a tabela só tem classificação (clique no título da coluna) */
  var COLS = [
    ["placa", "Placa", function(o){ return o.placa || ""; }, "texto", "placa"],
    ["num", "Nº", function(o){ return +o.nome || 0; }, "texto", "num"],
    ["ent", "Entrada", function(o){ return +dh(o.ent_em) || 0; }, "datas"],
    ["mot", "Motorista", function(o){ return o.motorista || ""; }, "texto", "mot"],
    ["transp", "Transportadora", function(o){ return o.transp || ""; }, "lista", "transp"],
    ["prod", "Carga", function(o){ return o.produto || ""; }, "lista", "prod"],
    ["dest", "Destino", function(o){ return txtDest(o); }, "lista", "dest"],
    ["liq", "Líquido (kg)", function(o){ return +o.liquido || 0; }],
    ["sit", "Situação", function(o){ return rotSit(o); }, "lista", "sit"]
  ];
  function icoPG(d){ return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  /* Controle de entrada pela guarda: opcional (Configurações › Balança) */
  function controlaEntrada(){ return PORTO.bal_ent_auto === false; }
  function semPeso(o){
    var w = pesoDe(S.j, o.embarcacao, o.produto, o.cliente, o.finalidade, o.oper);
    if(!/^(Embarque|Descarga|Desembarque|Entrega|Retirada de carga|Transferência|Pesagem)/.test(o.finalidade || "")) return true;   /* serviços, reparo, passageiros etc. não têm carga */
    return !!o.lib_motivo || w === "N" || w === "A" || (w !== "S" && /^BOBINA/i.test(o.produto || ""));
  }
  function passo(o){
    var s = sit(o);
    if(o.sai_em || o.virou) return "saiu";
    if(s === "1ª pesagem feita") return "p2";
    if(s !== "No terminal") return "saida";
    if(controlaEntrada() && !o.ent_reg_em && !/^Desembarque de veículo/.test(o.finalidade || "")) return "entrada";
    return semPeso(o) ? "saida" : "p1";
  }
  function doMov(o){ var m = S.f.mov; return !m || (m === "D" ? /^(Descarga|Desembarque)/ : /^Embarque/).test(o.finalidade || ""); }
  function telaPG(){
    var cfg = ETAPAS[S.item], f = S.f, foco = document.activeElement, fid = foco && foco.id && S.root.contains(foco) ? foco.id : "", sc = $("pg-rolo"), px = sc ? sc.scrollLeft : 0, py = sc ? sc.scrollTop : 0;
    S.root.innerHTML = '<div class="pg">' +
      '<header class="pg-topo"><h2>' + esc(cfg.tit) + '</h2><div class="pg-cmds">' +
        '<button class="pg-b" id="pg-bbusca" type="button" aria-expanded="' + !!f.q + '" aria-controls="mv-q">' + icoPG('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>') + '<span>Pesquisar</span></button>' +
        (S.j.podeEditar && podeAc("x_aut") && S.item !== "mv-portao" ? '<button class="pg-b novo" id="mv-new" type="button">' + icoPG('<path d="M12 5v14M5 12h14"/>') + '<span>Nova entrada</span></button>' : "") +
        botaoFiltro("pg-fbtn", (f.etapa ? 1 : 0) + (f.mov ? 1 : 0) + (f.transp ? 1 : 0), S.fopen) +
      '</div></header>' +
      '<div class="pg-busca" id="pg-busca"' + (f.q ? "" : " hidden") + '><input class="q" id="mv-q" type="search" placeholder="Buscar por nº, placa, motorista, transportadora, carga…" aria-label="Buscar" autocomplete="off" value="' + esc(f.q) + '"></div>' +
      '<div class="pg-filtros" id="pg-filtros"' + (S.fopen ? "" : " hidden") + '>' +
        campoFiltro("etapa", "Etapa", [["","Todas"]].concat([["entrada","Aguardando entrada"],["p1","1ª pesagem"],["p2","2ª pesagem"],["saida","Saída"]].filter(function(p){ return p[0] !== "entrada" || controlaEntrada(); })), f.etapa) +
        campoFiltro("mov", "Operação", [["","Descarga e embarque"],["D","Descarga"],["E","Embarque"]], f.mov) +
        campoFiltro("transp", "Transportadora", [["","Todas"]].concat(distintos("transp").map(function(v){ return [v, v]; })), f.transp) +
      '</div><div class="pg-barra"><span id="mv-n"></span></div>' +
      '<div class="pg-rolo" id="pg-rolo"><table class="pg-tab' + (S.item === "mv-portao" ? " po-tab" : "") + '"><thead><tr>' +
        COLS.map(function(c){ return '<th class="c-' + c[0] + '" aria-sort="' + (PG.ord === c[0] ? (PG.dir > 0 ? "ascending" : "descending") : "none") + '"><button type="button" data-ord="' + c[0] + '">' + esc(c[1]) + '<i aria-hidden="true">' + (PG.ord === c[0] ? (PG.dir > 0 ? "▲" : "▼") : "↕") + '</i></button></th>'; }).join("") +
        '<th class="c-acts">Ações</th></tr></thead><tbody id="mv-lista"></tbody></table></div><div id="pg-mais"></div><div id="pg-hist"></div></div>';
    Array.prototype.forEach.call(S.root.querySelectorAll("[data-ord]"), function(b){
      b.onclick = function(){
        var k = b.getAttribute("data-ord");
        if(PG.ord === k) PG.dir = -PG.dir; else { PG.ord = k; PG.dir = k === "ent" || k === "num" || k === "liq" ? -1 : 1; }
        telaPG();
        var n = S.root.querySelector('[data-ord="' + k + '"]'); if(n) n.focus({preventScroll:true});
      };
    });
    $("pg-fbtn").onclick = function(){ S.fopen = !S.fopen; $("pg-filtros").hidden = !S.fopen; this.setAttribute("aria-expanded", String(S.fopen)); };
    $("pg-filtros").onchange = function(e){ f[e.target.getAttribute("data-filtro")] = e.target.value; PG.max = PG_LOTE; PG.hmax = 30; telaPG(); };
    $("pg-hist").onclick = function(e){
      if(e.target.closest("button[data-act]")) return acaoLinha(e);
      if(e.target.closest("[data-mais]")){ PG.hmax += 30; return lista(); }
      var tr = e.target.closest("tr[data-id]"); if(!tr) return;
      var id = tr.getAttribute("data-id"); PG.haberta = PG.haberta === id ? "" : id; lista();
    };
    $("mv-q").oninput = function(){ f.q = this.value; PG.max = PG_LOTE; PG.hmax = 30; lista(); };
    $("pg-bbusca").onclick = function(){
      var box = $("pg-busca"), abre = box.hidden; box.hidden = !abre; this.setAttribute("aria-expanded", String(abre));
      if(abre) $("mv-q").focus(); else if(f.q){ f.q = ""; $("mv-q").value = ""; lista(); }
    };
    if($("mv-new")) $("mv-new").onclick = function(){ formEntrada(""); };
    $("mv-lista").onclick = function(e){
      if(e.target.closest("button[data-act]")) return acaoLinha(e);
      var tr = e.target.closest("tr[data-id]"); if(!tr) return;   /* no celular as ações aparecem ao tocar na linha */
      var id = tr.getAttribute("data-id"); PG.aberta = PG.aberta === id ? "" : id; lista();
    };
    lista();
    $("pg-rolo").scrollLeft = px; $("pg-rolo").scrollTop = py;
    if(fid && $(fid)) $(fid).focus({preventScroll:true});   /* um salvamento que termina em segundo plano não tira o cursor de quem está pesquisando */
  }
  function linhasPG(its){
    var c = COLS.filter(function(x){ return x[0] === PG.ord; })[0];
    its = its.slice().sort(function(a, b){
      var x = c[2](a), y = c[2](b), r = typeof x === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR", {numeric:true});
      return r * PG.dir || (+b.nome) - (+a.nome);
    });
    var hoje = brd(iso(new Date()));
    $("mv-lista").innerHTML = !its.length ? '<tr class="pg-nada"><td colspan="10">' + (S.j.itens.length ? "Nada encontrado" : "Nenhum veículo registrado ainda") + '</td></tr>' :
      its.slice(0, PG.max).map(function(o){
        var s = rotSit(o), cls = clsSit(s);
        var ent = String(o.ent_em || "—"), btns = botoesLinha(o, ETAPAS[S.item].foco), ab = PG.aberta === o.id;
        return '<tr data-id="' + esc(o.id) + '" class="' + (cls ? "s-" + cls : "") + (ab ? " aberta" : "") + '">' +
          '<td class="c-placa"><b>' + esc(o.placa || "—") + '</b>' + (o.carreta ? '<small>' + esc(o.carreta) + '</small>' : "") + '</td>' +
          '<td class="c-num">' + esc(o.nome) + '</td>' +
          '<td class="c-ent">' + esc(ent.indexOf(hoje) === 0 ? ent.slice(11) : ent) + '</td>' +
          '<td class="c-mot">' + esc(o.motorista || "—") + '</td><td class="c-transp">' + esc(o.transp || "—") + '</td><td class="c-prod">' + esc(o.produto || "—") + '</td>' +
          '<td class="c-dest">' + celDest(o) + '</td><td class="c-liq">' + (o.liquido === "" || o.liquido == null ? "—" : nf(o.liquido)) + '</td>' +
          '<td class="c-sit"><span class="chip ' + cls + '">' + esc(s) + '</span></td><td class="c-acts"><div>' + btns + '</div></td></tr>' +
          (ab ? '<tr class="pg-acoes"><td colspan="10"><div>' + btns + '</div></td></tr>' : "");
      }).join("");
    $("pg-mais").innerHTML = its.length > PG.max ? '<div class="pg-mais"><span>Mostrando ' + PG.max + ' de ' + its.length + '</span><button type="button" class="pg-b" id="pg-maisb">Carregar mais</button></div>' : "";
    if($("pg-maisb")) $("pg-maisb").onclick = function(){ PG.max += PG_LOTE; lista(); };
  }
  /* Relatórios > Entradas autorizadas: escolhe o período e os filtros e imprime */
  function telaRelEnt(){
    var f = S.f;
    var campo = function(rot, corpo){ return '<label><span>' + rot + '</span>' + corpo + '</label>'; };
    S.root.innerHTML = '<div class="fg pg-rel">' +
      campo("De", '<input type="date" id="re-de" value="' + esc(f.de) + '">') + campo("Até", '<input type="date" id="re-ate" value="' + esc(f.ate) + '">') +
      campo("Transportadora", '<select id="re-transp">' + opts(distintos("transp"), f.transp, "Todas") + '</select>') +
      campo("Destino", '<select id="re-dest">' + opts(listaDest(), f.dest, "Todos") + '</select>') +
      campo("Finalidade", '<select id="re-fin">' + opts(listaFin(f.dest), f.fin, "Todas") + '</select>') +
      '</div><div class="pg-relpe"><b id="re-n"></b><button type="button" class="btn pri" id="re-imp" title="Imprimir" aria-label="Imprimir"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><path d="M7 8.5V4h10v4.5"/><path d="M7 17H5.5a1.8 1.8 0 0 1-1.8-1.8v-4.9a1.8 1.8 0 0 1 1.8-1.8h13a1.8 1.8 0 0 1 1.8 1.8v4.9a1.8 1.8 0 0 1-1.8 1.8H17"/><path d="M7 13.5h10V20H7z"/></svg></button></div>';
    var conta = function(){ var n = filtra().length; $("re-n").textContent = n + (n === 1 ? " entrada" : " entradas"); };
    ["de", "ate", "transp", "dest", "fin"].forEach(function(k){
      $("re-" + k).onchange = function(){ f[k] = this.value; if(k === "dest"){ f.fin = ""; $("re-fin").innerHTML = opts(listaFin(f.dest), "", "Todas"); } conta(); };
    });
    $("re-imp").onclick = impLista;
    conta();
  }
  /* Imprimir a lista de Entradas autorizadas, respeitando busca e filtros (período, transportadora, tipo, destino, finalidade) */
  function impLista(){
    var its = filtra(), f = S.f, ch = chipsF().map(function(c){ return c[1]; });
    if(f.q) ch.unshift("Busca: " + f.q);
    if(!its.length) return toast("Não há entradas na lista para imprimir.", true);
    imprimir("Entradas autorizadas",
      (ch.length ? '<p class="foot">Filtros: '+esc(ch.join(" · "))+'</p>' : "")+
      '<table><thead><tr><th>Autorização nº</th><th>Autorizada em</th><th>Placa</th><th>Transportadora</th><th>Motorista</th><th>Produto</th><th>Cliente</th><th>Documento</th><th>Destino</th><th>Instalação</th><th>Finalidade</th></tr></thead><tbody>'+
      its.map(function(o){ return '<tr><td>'+esc(o.nome)+'</td><td>'+esc(o.ent_em)+'</td><td>'+esc(o.placa)+(o.carreta ? " / " + esc(o.carreta) : "")+'</td><td>'+esc(o.transp || "")+'</td><td>'+esc(o.motorista || "")+'</td><td>'+esc(o.produto || "")+'</td><td>'+esc(o.cliente || "")+'</td><td>'+esc(o.di || "")+'</td><td>'+esc(o.destino || "")+'</td><td>'+esc(o.instalacao || "")+'</td><td>'+esc(o.finalidade || "")+'</td></tr>'; }).join("")+
      '</tbody></table><p class="foot">'+its.length+' entrada'+(its.length === 1 ? "" : "s")+' · impresso em '+new Date().toLocaleString("pt-BR")+'</p>');
  }
  function achar(id){ return S.j.itens.filter(function(o){ return o.id === id; })[0]; }

  /* ---------- Autorizar Saída: janela enxuta, só o resumo do veículo e a decisão (autorizar ou não) ---------- */
  function resumoVeic(o){   /* quadro com os dados do veículo, usado nas janelas de Autorizar Saída e Registro de Saída */
    var L = function(r, v){ return v === "" || v == null ? "" : '<div><dt>'+esc(r)+'</dt><dd>'+esc(v)+'</dd></div>'; };
    return '<dl class="au-res">'+L("Placa", o.placa + (o.carreta ? " / " + o.carreta : "")) + L("Transportadora", o.transp) + L("Motorista", o.motorista) + L("Produto", o.produto) + L("Cliente", o.cliente) +
      L("Tipo de entrada", txtDest(o)) + L("Entrada em", o.ent_em) + L("Permanência", perm(o)) + L("Situação", rotSit(o)) + L("Entrada registrada em", o.ent_reg_em) +
      L("Autorizada em", o.aut_em) + L("Peso líquido", o.liquido !== "" && o.liquido != null ? nf(o.liquido) + " kg" : "") + '</dl>';
  }
  function salvaDecisao(dg, o, mudancas, ok){   /* grava o registro inteiro com só as mudanças desta janela; erro mantém a janela aberta */
    var reg = {}; Object.keys(o).forEach(function(k){ reg[k] = o[k]; });
    Object.keys(mudancas).forEach(function(k){ reg[k] = mudancas[k]; });
    var trava = function(v){ Array.prototype.forEach.call(dg.querySelectorAll(".btns button:not([data-x])"), function(x){ x.disabled = v; }); };
    trava(true); say("au-msg", "Salvando…");
    post({acao:"cad_salvar", ent:ENT, registro:reg}).then(function(r){ dg.close(); SIS.guarda(r); atualiza(r); toast(ok); },
      function(er){ trava(false); say("au-msg", er.message, true); });
  }
  function autorizar(id){
    var o = achar(id); if(!o) return;
    var pode = S.j.podeEditar;
    var dg = dlg('<h2>Autorizar saída</h2><p class="dp-lead">Entrada nº <b>'+esc(o.nome)+'</b> · confira o veículo e decida.</p>'+resumoVeic(o)+
      (o.aut === "Não autorizada" ? '<p class="au-aviso">Esta saída está marcada como <b>não autorizada</b>'+(o.aut_motivo ? ": " + esc(o.aut_motivo) : "")+'.</p>' : "")+
      (pode ? '<label class="au-gate" id="au-mot" hidden><span>Motivo de não autorizar *</span><input id="au-motivo" maxlength="200" autocomplete="off" placeholder="Ex.: documentação pendente" value="'+esc(o.aut_motivo || "")+'"></label>' : "")+
      (pode && podeAc("x_lib") && (o.peso1 === "" || o.peso2 === "") ? '<label class="au-gate"><span>Liberar sem pesagem (só administrador): motivo</span><input id="au-lib" maxlength="200" autocomplete="off" value="'+esc(o.lib_motivo || "")+'"></label>' : "")+
      '<div class="msg" id="au-msg"></div>'+
      '<div class="btns"><button class="btn" type="button" data-x>'+(pode ? "Cancelar" : "Fechar")+'</button>'+
      (pode ? '<button class="btn dng" type="button" data-v="Não autorizada">Não autorizar</button><button class="btn pri" type="button" data-v="Autorizada">Autorizar saída</button>' : "")+'</div>');
    dg.onclick = function(e){
      var bt = e.target.closest("button[data-v]"); if(!bt) return;
      var v = bt.getAttribute("data-v");
      if(v === "Autorizada") return salvaDecisao(dg, o, Object.assign($("au-lib") ? {lib_motivo:$("au-lib").value.trim()} : {}, {aut:v, aut_motivo:""}), "Saída autorizada.");
      if($("au-mot").hidden){   /* 1º toque em "Não autorizar": pede o motivo; o 2º confirma */
        $("au-mot").hidden = false; bt.textContent = "Confirmar: não autorizar"; $("au-motivo").focus(); return;
      }
      var mt = $("au-motivo").value.trim();
      if(!mt){ say("au-msg", "Informe o motivo de não autorizar a saída.", true); $("au-motivo").focus(); return; }
      salvaDecisao(dg, o, Object.assign($("au-lib") ? {lib_motivo:$("au-lib").value.trim()} : {}, {aut:v, aut_motivo:mt}), "Saída marcada como não autorizada.");
    };
  }
  /* Registro de Entrada (Portão Principal): confirma que o veículo passou pelo portão; o servidor grava a data e a hora */
  function registrarEntrada(id){
    var o = achar(id); if(!o) return;
    if(!S.j.def.cols.some(function(c){ return c.k === "ent_reg_em"; })) return toast("Para registrar a entrada, atualize o Apps Script (Code.gs) e publique uma nova versão.", true);
    var pode = S.j.podeEditar, gates = opcoesDef("gate_ent");
    var g0 = o.gate_ent || (gates.length === 1 ? gates[0] : "");
    var dg = dlg('<h2>Registrar entrada</h2><p class="dp-lead">Entrada nº <b>'+esc(o.nome)+'</b> · confira o veículo e confirme.</p>'+resumoVeic(o)+
      (pode && gates.length ? '<label class="au-gate"><span>Portaria de entrada *</span><select id="en-gate">'+opts(gates, g0, "Selecione…")+'</select></label>' : "")+
      '<div class="msg" id="au-msg"></div>'+
      '<div class="btns"><button class="btn" type="button" data-x>'+(pode ? "Cancelar" : "Fechar")+'</button>'+(pode ? '<button class="btn pri" type="button" id="en-ok">Registrar entrada</button>' : "")+'</div>');
    if($("en-ok")) $("en-ok").onclick = function(){
      var m = {registrar_entrada:"Sim"};
      if($("en-gate")){ m.gate_ent = $("en-gate").value; if(!m.gate_ent){ say("au-msg", "Escolha a portaria de entrada.", true); return; } }
      salvaDecisao(dg, o, m, "Entrada registrada.");
    };
  }
  /* Registro de Saída: janela enxuta; escolher a portaria de saída e confirmar (o servidor preenche a data e a hora) */
  function registrarSaida(id){
    var o = achar(id); if(!o) return;
    var pode = S.j.podeEditar, gates = opcoesDef("gate_sai");
    if(!gates.length) return SIS.formMov(id, "Saída");   /* servidor antigo, sem a lista de portarias: usa o formulário geral */
    var g0 = o.gate_sai || (gates.length === 1 ? gates[0] : "");
    var dg = dlg('<h2>Registrar saída</h2><p class="dp-lead">Entrada nº <b>'+esc(o.nome)+'</b> · saída autorizada. Escolha a portaria e confirme.</p>'+resumoVeic(o)+
      (pode ? '<label class="au-gate"><span>Portaria de saída *</span><select id="sa-gate">'+opts(gates, g0, "Selecione…")+'</select></label>' : "")+
      '<div class="msg" id="au-msg"></div>'+
      '<div class="btns"><button class="btn" type="button" data-x>'+(pode ? "Cancelar" : "Fechar")+'</button>'+(pode ? '<button class="btn pri" type="button" id="sa-ok">Registrar saída</button>' : "")+'</div>');
    if($("sa-ok")) $("sa-ok").onclick = function(){
      var gt = $("sa-gate").value;
      if(!gt){ say("au-msg", "Escolha a portaria de saída.", true); return; }
      salvaDecisao(dg, o, {gate_sai:gt}, "Saída registrada.");
    };
  }
  function lista(){
    resumoF();
    var its = filtra(), todos = S.j.itens;
    var dentro = todos.filter(function(o){ return !o.sai_em && !o.virou; }).length;
    var L = ETAPAS[S.item].leitura;
    if(L) $("mv-cont").innerHTML = '<div class="mv-c"><b>'+dentro+'</b><span>No terminal agora</span></div><div class="mv-c"><b>'+todos.filter(function(o){ return sit(o) === "No terminal"; }).length+'</b><span>Aguardando pesagem</span></div><div class="mv-c"><b>'+todos.filter(function(o){ return sit(o) === "Saída autorizada"; }).length+'</b><span>Com saída autorizada</span></div>';
    $("mv-n").textContent = its.length + (its.length === 1 ? " registro" : " registros");
    if(ETAPAS[S.item].hoje){
      its = its.filter(doMov);
      var fora = its.filter(function(o){ return passo(o) === "saiu"; }).sort(function(a, b){ return (+dh(b.sai_em || b.ent_em) || 0) - (+dh(a.sai_em || a.ent_em) || 0); });
      its = its.filter(function(o){ return passo(o) !== "saiu" && (!S.f.etapa || passo(o) === S.f.etapa); });
      $("pg-hist").innerHTML = tabelaHistorico(fora, PG.hmax, PG.haberta, function(o){ return botoesLinha(o, ETAPAS[S.item].foco); });
      $("mv-n").textContent = its.length + (its.length === 1 ? " veículo" : " veículos");
      return linhasPG(its);
    }
    if($("mv-hn")) $("mv-hn").textContent = "(" + its.length + ")";
    if(L && its.length){
      $("mv-n").textContent = its.length + (its.length === 1 ? " veículo" : " veículos");
      var r = recorte("mv-" + S.item, its, JSON.stringify(S.f), lista);
      $("mv-lista").innerHTML = '<table class="cd-tbl"><thead><tr><th>Placa</th><th>Transportadora</th><th>Produto</th><th>Cliente</th><th>Tipo de entrada</th><th>Entrada em</th><th>Permanência</th><th>Situação</th></tr></thead><tbody>'+r.ver.map(function(o){ var s = sit(o);
        return '<tr><td class="nm">'+esc(o.placa)+(o.carreta ? ' <span class="meta">/ '+esc(o.carreta)+'</span>' : "")+'</td><td data-l="Transportadora">'+(o.transp ? esc(o.transp) : "—")+'</td><td data-l="Produto">'+(o.produto ? esc(o.produto) : "—")+'</td><td data-l="Cliente">'+(o.cliente ? esc(o.cliente) : "—")+'</td><td data-l="Tipo de entrada">'+celDest(o)+'</td><td data-l="Entrada em">'+esc(o.ent_em)+'</td><td data-l="Permanência">'+perm(o)+'</td><td data-l="Situação"><span class="cd-chip '+(CHIP[s] || "")+'">'+esc(rotSit(o))+'</span></td></tr>'; }).join("")+'</tbody></table>'+r.mais;
      return;
    }
    $("mv-lista").innerHTML = !its.length ? '<div class="cd-vazio"><b>'+(todos.length ? "Nada encontrado" : "Nenhum veículo registrado ainda")+'</b>'+(todos.length ? "Tente outro filtro." : (S.j.podeEditar && !ETAPAS[S.item].so ? "Use o botão “+ Nova entrada” para começar." : ""))+'</div>' : listaCartoes(its, ETAPAS[S.item].foco, lista);
  }

  /* ---------- impressão (ticket e relatórios) ---------- */
  function imprimir(titulo, corpo, orient){
    /* visualizador do sistema (js/impressao.js). Tabela com cabeçalho (lista/relatório) abre em paisagem; ticket e autorização, em retrato. */
    if(!window.DockPrint){ toast("O visualizador de impressão não carregou. Atualize a página.", true); return; }
    DockPrint.abrir({titulo:titulo, html:corpo, orientacao:orient || (/<thead/.test(corpo) ? "paisagem" : "retrato"), arquivo:titulo});
  }
  /* Ticket de pesagem (modelo do porto): três vias iguais na mesma folha A4, com o logotipo do porto. */
  function escalaDe(nome){   /* CBO e viagem da embarcação no Line-up: a atracada vem primeiro */
    var n = norm(nome), achou = null;
    if(!n || typeof listOf !== "function") return {};
    ["atracados", "desatracados", "fundeados", "previstos"].forEach(function(t){
      if(!achou) achou = (listOf(t) || []).filter(function(s){ return norm(s.navio) === n; })[0] || null;
    });
    return achou ? {cbo: achou.cbo || (achou.rec && achou.rec.cbo) || "", viagem: achou.viagem || (achou.rec && achou.rec.viagem) || ""} : {};
  }
  function ticket(o){
    var e = escalaDe(o.embarcacao), b = bruto(o), t = tara(o), saiu = o.peso2 !== "" || !!o.vazio;
    var kg = function(v){ return v === "" || v == null ? "" : nf(v); };
    var L = function(r, v){ return '<div class="tk-l"><span>' + r + ' :</span><b>' + esc(v || "Não informado") + '</b></div>'; };   /* nenhum item do ticket fica em branco */
    var P = function(r, v){ return '<div class="tk-p"><span>' + r + ' :</span><b>' + esc(v || "-") + '</b></div>'; };
    var viagem = o.viagem || e.viagem, navio = o.embarcacao ? o.embarcacao + (viagem ? " / " + viagem : "") : "";
    /* só com a 1ª pesagem ainda não há líquido: mostra o peso no lugar certo (recebimento entra cheio; retirada entra vazio) e "-" no que falta */
    var p1 = kg(o.peso1);
    var pesos = b !== "" ? P("Peso Bruto", kg(b)) + P("Tara", kg(t)) + P("Peso Líquido", kg(o.liquido))
      : o.tipo === "Recebimento" || o.tipo === "Retirada" ? P("Peso Bruto", o.tipo === "Recebimento" ? p1 : "") + P("Tara", o.tipo === "Retirada" ? p1 : "") + P("Peso Líquido", "")
      : P("1ª pesagem", p1) + P("2ª pesagem", "") + P("Peso Líquido", "");
    if(o.vazio) pesos += P("Saída", "Vazio");
    /* "de carga" só quando há carga; abaixo do título vai o tipo de entrada */
    var titulo = "PESAGEM DE " + (saiu ? "SAÍDA" : "ENTRADA") + (o.produto || o.tipo ? " DE CARGA" : "");
    var tipoEnt = /aferi/i.test(o.oper || "") ? "Pesagem de aferição" : txtDest(o) || o.oper || "Tipo de entrada não informado";
    var hoje = new Date().toLocaleDateString("pt-BR"), logo = logoPorto("azul");
    var via = function(n){
      return '<section class="tk-via">' +
        '<div class="tk-top"><img src="' + esc(logo) + '" alt="' + esc(PORTO.nome) + '"><div><div class="tk-faixa">' + titulo + '</div><div class="tk-tipo">' + esc(tipoEnt.toUpperCase()) + '</div><div class="tk-num">ENTRADA Nº ' + esc(o.nome) + '</div></div></div>' +
        '<div class="tk-dados"><div>' +
          L("Motorista", o.motorista) + L("Transportadora", o.transp) + L("Veículo", [o.placa, o.carreta, o.bitrem].filter(Boolean).join(" / ")) +
          L("Cliente", o.cliente) + L("Mercadoria", o.produto) + L("Embarcação / Viagem", navio) + L("Atracação CBO", e.cbo) +
        '</div><div class="tk-datas"><div>Entrada em <b>' + esc(o.ent_em || "-") + '</b></div><div>Saída em <b>' + esc((saiu && (o.sai_em || o.pes2_em)) || "-") + '</b></div>' + '</div></div>' +
        '<div class="tk-quadros"><div><h4>Dados de Pesagem</h4>' + pesos + '</div>' +
          '<div><h4>Dados da Carga</h4>' + P("Carga", o.produto) + P("Tamanho", "") + P("Tara", "") + P("Lacres", o.lacre) + '</div></div>' +
        '<div class="tk-pe"><span>DockPort · Impresso em ' + hoje + '</span><span>Impressão ' + n + ' de 3</span></div></section>';
    };
    var css = '<style>' +
      '.tk{font-family:Arial,Helvetica,sans-serif;color:#000;font-size:11px;line-height:1.35;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '.tk b{font-weight:700}.tk-via{padding:0 0 8px;margin:0 0 9px;border-bottom:2px dashed #000}.tk-via:last-child{border-bottom:0;margin:0}' +
      '.tk-top{display:grid;grid-template-columns:130px 1fr;gap:10px;align-items:center}.tk-top img{display:block;max-width:125px;max-height:78px;margin:0 auto;object-fit:contain}' +
      '.tk-faixa{background:#c0c0c0;text-align:center;font-weight:700;font-size:13px;letter-spacing:.14em;padding:2px 4px}.tk-num{text-align:center;font-weight:700;font-size:15px;letter-spacing:.06em;padding-top:2px}' +
      '.tk-dados{display:grid;grid-template-columns:1fr 215px;gap:8px;border-top:1px solid #000;margin-top:4px;padding-top:2px;min-height:96px}' +
      '.tk-tipo{text-align:center;font-weight:700;font-size:12px;letter-spacing:.06em;padding-top:2px}' +
      '.tk-l{display:grid;grid-template-columns:96px 1fr}.tk-l span{font-weight:700}.tk-l b{overflow-wrap:anywhere}' +
      '.tk-datas{text-align:right}.tk-datas b{font-size:12px}' +
      '.tk-quadros{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px}.tk-quadros h4{margin:0 0 2px;padding:0;text-align:center;font:400 11px Arial,Helvetica,sans-serif;border-bottom:1px solid #000;color:#000}' +
      '.tk-p{display:grid;grid-template-columns:90px minmax(0,160px);min-height:15px}.tk-p b{text-align:right}' +
      '.tk-pe{display:flex;justify-content:space-between;border-top:1px solid #000;margin-top:3px;font-size:9px}' +
      '</style>';
    if(!window.DockPrint){ toast("O visualizador de impressão não carregou. Atualize a página.", true); return; }
    DockPrint.abrir({titulo:"Ticket de pesagem · Entrada nº " + o.nome, html:css + '<div class="tk">' + via(1) + via(2) + via(3) + '</div>', orientacao:"retrato", arquivo:"ticket-" + o.nome, cabecalho:false});
  }

  /* Autorização de Entrada / Saída impressa (modelo do porto), com QR code no lugar do código de barras. */
  function registroEntrada(o){
    post({acao:"autorizacao_dados", id:o.id}).then(function(r){ imprimeAutorizacao(o, r.dados || {}); }, function(){
      toast("Impresso sem CNH e berço: não consegui buscar no servidor (confira se o Code.gs novo está publicado).", true);
      imprimeAutorizacao(o, {});
    });
  }
  function qrImg(texto){
    if(!window.qrcode) return "";
    qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
    var q = qrcode(0, "M"); q.addData(texto); q.make();
    return '<img class="ae-qr" alt="QR code da autorização" src="'+q.createDataURL(6, 0)+'">';
  }
  function titulosAut(o, d){
    var emb = o.destino === "Embarcação", f = o.finalidade || "";
    var sentido = (emb && /Descarga/.test(f)) || f === "Retirada de carga" ? "Saída de carga" : (emb && /Embarque/.test(f)) || /Entrega/.test(f) ? "Entrada de carga" : f;
    var proc = d.modal || (window.DEST ? DEST.fin(f) : f);
    return [sentido.toUpperCase(), proc ? ("Movimentação ref. processo " + proc).toUpperCase() : ""];
  }
  function imprimeAutorizacao(o, d){
    var t = titulosAut(o, d), data = function(v){ return /^\d{4}-\d\d-\d\d/.test(v || "") ? brd(v.slice(0, 10)) : (v || ""); };
    var L = function(r, v, sempre){ return v || sempre ? '<div class="ae-l"><span>'+r+' :</span><b>'+esc(v || "")+'</b></div>' : ""; };
    var placas = [o.placa, o.carreta, o.bitrem].filter(Boolean).join(" / ");
    var atr = o.embarcacao ? o.embarcacao + (o.viagem ? " / " + o.viagem : "") : "";
    var conts = [1, 2, 3, 4].map(function(n){ return '<div class="ae-ct"><span>Container '+n+' :</span><i></i><i class="m"></i>-<i class="p"></i><span class="lc">Lacre : <b>'+esc(n === 1 ? o.lacre || "" : "")+'</b></span></div>'; }).join("");
    var docTipo = o.doc_tipo || (o.di ? "Documento da carga" : ""), docNum = [o.di, o.docs].filter(function(v, i, a){ return v && a.indexOf(v) === i; }).join("; ");
    var logo = logoPorto("azul");
    var html = '<style>'+
      '.ae{font-family:Arial,Helvetica,sans-serif;color:#000;font-size:13px;line-height:1.45}.ae b{font-weight:700}'+
      '.ae-top{display:flex;gap:16px;align-items:flex-start}.ae-marca{width:190px;text-align:center}.ae-marca img{display:block;margin:0 auto 6px;max-width:170px;max-height:125px}.ae-marca b{font-size:14px}'+
      '.ae-tit{flex:1;text-align:center;font-weight:700}.ae-tit .a{font-size:21px}.ae-tit .b{font-size:18px;margin-top:4px}.ae-tit .c{font-size:13px;margin-top:2px}'+
      '.ae-meio{display:flex;gap:16px;margin-top:16px}.ae-campos{flex:1;min-width:0}.ae-reg{width:170px;text-align:center}.ae-qr{width:130px;height:130px;image-rendering:pixelated}.ae-num{font-size:36px;font-weight:800;line-height:1.1}'+
      '.ae-l{display:flex;gap:8px;margin:2px 0}.ae-l>span{flex:none;width:128px}.ae-l>b{min-width:0;overflow-wrap:anywhere}'+
      '.ae-conts{margin:12px 0 8px;font-family:"Courier New",monospace}.ae-ct{display:flex;align-items:flex-end;gap:6px;height:21px}.ae-ct>span{width:105px}.ae-ct i{width:50px;border-bottom:1px solid #000}.ae-ct i.m{width:80px}.ae-ct i.p{width:14px}.ae-ct .lc{width:auto;margin-left:80px}'+
      '.ae-doc{display:flex;justify-content:space-between;gap:16px;border-top:1px solid #000}.ae-doc+.ae-doc{border-bottom:1px solid #000;padding:3px 0}.ae-doc>div:last-child{text-align:right;min-width:180px}'+
      '.ae-aviso{margin:14px 0 8px}.ae-obs{border-top:1px solid #000;padding-top:6px;min-height:62px;overflow-wrap:anywhere}'+
      '.ae-ass{margin-top:12px}.ae-linhas{display:flex;justify-content:space-between;gap:60px;margin-top:52px}.ae-linhas div{flex:1;border-top:1px solid #000;text-align:center;padding-top:3px}'+
      '</style><div class="ae">'+
      '<div class="ae-top"><div class="ae-marca"><img src="'+esc(logo)+'" alt="'+esc(PORTO.nome)+'">'+(PORTO.logos ? '' : '<b>'+esc(PORTO.nome)+'</b>')+'</div>'+
        '<div class="ae-tit"><div class="a">AUTORIZAÇÃO DE ENTRADA / SAÍDA</div><div class="b">'+esc(t[0])+'</div><div class="c">'+esc(t[1])+'</div></div></div>'+
      '<div class="ae-meio"><div class="ae-campos">'+
        L("Data Registro", o.ent_em, 1)+L("Transportadora", o.transp, 1)+L("Placas", placas, 1)+L("Tipo de veículo", o.tipo_veic)+
        L("Motorista", o.motorista + (d.rg ? " - R.G. : " + d.rg : ""), 1)+L("CPF", o.mot_cpf, 1)+L("Habilitação", d.cnh, 1)+
        '<div class="ae-l"><span>Validade Até :</span><b>'+esc(data(d.cnh_val))+'</b><span style="width:auto;margin-left:24px">Categoria :</span><b>'+esc(d.cat || "")+'</b></div>'+
        L("Atracação", atr)+L("Berço Atracação", d.berco, atr)+
        L("Tipo de entrada", txtDest(o))+L("Armazém / local", o.instalacao)+L("Cliente", o.cliente)+L("Produto", o.produto)+
      '</div><div class="ae-reg">'+qrImg("DOCKPORT AUTORIZAÇÃO " + o.nome + "\nPlaca: " + o.placa + "\nEntrada: " + (o.ent_em || ""))+'<div>Registro nº :</div><div class="ae-num">'+esc(o.nome)+'</div></div></div>'+
      '<div class="ae-conts">'+conts+'</div>'+
      '<div class="ae-doc"><div>Tipo de Documento :</div><div>Nº do Documento</div></div>'+
      '<div class="ae-doc"><div>'+esc(docTipo)+'</div><div>'+esc(docNum)+'</div></div>'+
      '<div class="ae-aviso">Atenção, os campos abaixo são de preenchimento obrigatório pelo conferente ou representante do operador portuário.<br>Esse documento deve ser entregue na portaria quando da saída do veículo.</div>'+
      '<div class="ae-obs">Observações : '+esc(o.obs || "")+'</div>'+
      '<div class="ae-ass">ASSINATURAS:<div class="ae-linhas"><div>MOTORISTA</div><div>CONFERENTE / OGMO</div></div></div></div>';
    DockPrint.abrir({titulo:"Autorização de entrada nº " + o.nome, html:html, orientacao:"retrato", arquivo:"autorizacao-" + o.nome, cabecalho:false});
  }

  /* ---------- reimpressão de ticket (antigo OP0003): lista de entradas pesadas, em cartões, com busca ---------- */
  function telaTicket(){
    S.root.innerHTML = 
      '<div class="cd-top"><input class="q" id="tk-q" type="search" placeholder="Buscar por nº, placa, motorista, transportadora…" aria-label="Buscar" autocomplete="off" value="'+esc(S.f.q)+'"><span class="n" id="tk-n"></span></div>'+
      '<section class="mv-bloco"><h3 class="mv-h">Entradas pesadas <small id="tk-hn"></small></h3><div id="mv-lista"></div></section>';
    function lista2(){
      var t = norm(S.f.q);
      var its = S.j.itens.filter(function(o){ return o.peso1 !== "" && (!t || norm([o.nome, o.placa, o.carreta, o.motorista, o.transp, o.produto, o.cliente, o.solicit].join(" ")).indexOf(t) >= 0); })
        .sort(function(a, b){ return (+b.nome) - (+a.nome); });
      $("tk-n").textContent = its.length + (its.length === 1 ? " entrada" : " entradas"); $("tk-hn").textContent = "(" + its.length + ")";
      $("mv-lista").innerHTML = its.length ? listaCartoes(its, "Ticket", lista2) : '<div class="cd-vazio"><b>'+(t ? "Nada encontrado" : "Nenhuma entrada pesada ainda")+'</b>'+(t ? "Tente outro número ou placa." : "O ticket só existe depois da 1ª pesagem.")+'</div>';
    }
    $("tk-q").oninput = function(){ S.f.q = this.value; lista2(); };
    $("mv-lista").onclick = acaoLinha;
    lista2();
  }

  /* ---------- relatórios de pesagem (antigos OP0035 e OP0037) ---------- */
  function telaRel(terc){
    var f = S.f, j = S.j;
    S.root.innerHTML = 
      '<div class="sis-box mv-box"><div class="fg">'+
      '<label><span>Data inicial</span><input type="date" id="rl-de" value="'+esc(f.de)+'"></label><label><span>Data final</span><input type="date" id="rl-ate" value="'+esc(f.ate)+'"></label>'+
      '<label class="w"><span>Transportadora'+(terc ? " *" : "")+'</span><select id="rl-transp">'+opts(distintos("transp"), f.transp, terc ? "Escolha a transportadora" : "Todas")+'</select></label>'+
      (terc ? "" : '<label><span>Cliente</span><select id="rl-cli">'+opts(distintos("cliente"), f.cli, "Todos")+'</select></label><label><span>Produto</span><select id="rl-prod">'+opts(distintos("produto"), f.prod, "Todos")+'</select></label>'+
        '<label><span>Tipo de movimento</span><select id="rl-tp">'+opts(["Recebimento", "Retirada"], f.tp, "Todos")+'</select></label>')+
      '<label class="w cd-chk"><input type="checkbox" id="rl-todas"'+(f.todas ? " checked" : "")+'><span>Incluir também veículos sem as duas pesagens (peso 0)</span></label></div>'+
      '<div class="msg" id="rl-msg"></div><div class="btns"><button class="btn" id="rl-print" type="button" disabled title="Imprimir" aria-label="Imprimir"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><path d="M7 8.5V4h10v4.5"/><path d="M7 17H5.5a1.8 1.8 0 0 1-1.8-1.8v-4.9a1.8 1.8 0 0 1 1.8-1.8h13a1.8 1.8 0 0 1 1.8 1.8v4.9a1.8 1.8 0 0 1-1.8 1.8H17"/><path d="M7 13.5h10V20H7z"/></svg></button><button class="btn pri" id="rl-ok" type="button">Gerar relatório</button></div></div><div id="rl-res"></div>';
    function le(){
      f.de = $("rl-de").value; f.ate = $("rl-ate").value; f.transp = $("rl-transp").value; f.todas = $("rl-todas").checked;
      if(!terc){ f.cli = $("rl-cli").value; f.prod = $("rl-prod").value; f.tp = $("rl-tp").value; }
    }
    $("rl-ok").onclick = function(){
      le();
      if(terc && !f.transp){ say("rl-msg", "Escolha a transportadora.", true); return; }
      if(f.de && f.ate && f.de > f.ate){ say("rl-msg", "A data inicial está depois da final.", true); return; }
      say("rl-msg", "");
      var de = f.de ? new Date(f.de + "T00:00:00") : null, ate = f.ate ? new Date(f.ate + "T23:59:59") : null;
      var rows = j.itens.filter(function(o){
        var d = dh(o.ent_em);
        if(!f.todas && o.liquido === "") return false;
        if(f.transp && o.transp !== f.transp) return false;
        if(!terc && ((f.cli && o.cliente !== f.cli) || (f.prod && o.produto !== f.prod) || (f.tp && o.tipo !== f.tp))) return false;
        if(de && (!d || d < de)) return false; if(ate && (!d || d > ate)) return false;
        return true;
      }).sort(function(a, b){ return (dh(a.ent_em) || 0) - (dh(b.ent_em) || 0); });
      var tot = {}, geral = 0; rows.forEach(function(o){ var l = o.liquido === "" ? 0 : o.liquido; geral += l; var k = o.tipo || "Sem movimento de carga"; tot[k] = (tot[k] || 0) + l; });
      var periodo = (f.de ? "de " + f.de.split("-").reverse().join("/") : "") + (f.ate ? " até " + f.ate.split("-").reverse().join("/") : "") || "todo o período";
      var cab = '<table><thead><tr><th>Entrada</th><th>Data</th><th>Tipo</th>'+(terc ? "" : "<th>Transportadora</th>")+'<th>Placa</th><th>Produto</th><th>Cliente</th><th class="n">Bruto (kg)</th><th class="n">Tara (kg)</th><th class="n">Líquido (kg)</th></tr></thead><tbody>';
      var linhas = rows.map(function(o){ return '<tr><td>'+esc(o.nome)+'</td><td>'+esc(o.ent_em)+'</td><td>'+esc(o.tipo)+'</td>'+(terc ? "" : '<td>'+esc(o.transp)+'</td>')+'<td>'+esc(o.placa)+'</td><td>'+esc(o.produto)+'</td><td>'+esc(o.cliente)+'</td><td class="n">'+nf(bruto(o))+'</td><td class="n">'+nf(tara(o))+'</td><td class="n">'+nf(o.liquido)+'</td></tr>'; });
      var span = terc ? 6 : 7;
      var rod = '</tbody><tfoot>'+Object.keys(tot).map(function(k){ return '<tr><td colspan="'+(span + 1)+'">Total · '+esc(k)+'</td><td class="n" colspan="2">'+nf(tot[k])+' kg</td></tr>'; }).join("")+'<tr><td colspan="'+(span + 1)+'">Total geral · '+rows.length+(rows.length === 1 ? " veículo" : " veículos")+'</td><td class="n" colspan="2">'+nf(geral)+' kg</td></tr></tfoot></table>';
      var html = cab + linhas.join("") + rod, tit = (terc ? "Pesagem de terceiros · " + f.transp : "Relatório de pesagem") + " · " + periodo;
      (function ver(){
        var r = recorte("rel-pesagem", linhas, html, ver);
        $("rl-res").innerHTML = rows.length ? '<div class="mv-res"><h3>'+esc(tit)+'</h3><div class="mv-scroll">'+(cab + r.ver.join("") + rod).replace("<table>", '<table class="cd-tbl mv-rt">')+'</div>'+r.mais+'</div>' : '<div class="cd-vazio"><b>Nada encontrado</b>Nenhum veículo atende a esses filtros.</div>';
      })();
      S.r = rows.length ? {tit:tit, html:html} : null; $("rl-print").disabled = !S.r;
    };
    $("rl-print").onclick = function(){ if(S.r) imprimir(S.r.tit, S.r.html); };
  }
  /* ---------- relatório gerencial: entradas por destino e finalidade ---------- */
  function telaRelDest(){
    var f = S.f, j = S.j;
    S.root.innerHTML = 
      '<div class="sis-box mv-box"><div class="fg">'+
      '<label><span>Data inicial</span><input type="date" id="rd-de" value="'+esc(f.de)+'"></label><label><span>Data final</span><input type="date" id="rd-ate" value="'+esc(f.ate)+'"></label>'+
      '<label><span>Destino</span><select id="rd-dest">'+opts(listaDest(), f.dest, "Todos os destinos")+'</select></label>'+
      '<label><span>Finalidade</span><select id="rd-fin">'+opts(listaFin(f.dest), f.fin, "Todas as finalidades")+'</select></label></div>'+
      '<div class="msg" id="rd-msg"></div><div class="btns"><button class="btn" id="rd-print" type="button" disabled title="Imprimir" aria-label="Imprimir"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><path d="M7 8.5V4h10v4.5"/><path d="M7 17H5.5a1.8 1.8 0 0 1-1.8-1.8v-4.9a1.8 1.8 0 0 1 1.8-1.8h13a1.8 1.8 0 0 1 1.8 1.8v4.9a1.8 1.8 0 0 1-1.8 1.8H17"/><path d="M7 13.5h10V20H7z"/></svg></button><button class="btn pri" id="rd-ok" type="button">Gerar relatório</button></div></div><div id="rd-res"></div>';
    $("rd-dest").onchange = function(){ f.dest = this.value; f.fin = ""; $("rd-fin").innerHTML = opts(listaFin(f.dest), "", "Todas as finalidades"); };
    $("rd-ok").onclick = function(){
      f.de = $("rd-de").value; f.ate = $("rd-ate").value; f.dest = $("rd-dest").value; f.fin = $("rd-fin").value;
      if(f.de && f.ate && f.de > f.ate){ say("rd-msg", "A data inicial está depois da final.", true); return; }
      say("rd-msg", "");
      var de = f.de ? new Date(f.de + "T00:00:00") : null, ate = f.ate ? new Date(f.ate + "T23:59:59") : null;
      var rows = j.itens.filter(function(o){
        var d = dh(o.ent_em);
        if(f.dest && o.destino !== f.dest) return false; if(f.fin && o.finalidade !== f.fin) return false;
        if(de && (!d || d < de)) return false; if(ate && (!d || d > ate)) return false;
        return true;
      }).sort(function(a, b){ return (dh(a.ent_em) || 0) - (dh(b.ent_em) || 0); });
      var g = {}; rows.forEach(function(o){ var d = o.destino || "Não informado", fi = o.finalidade || "—"; (g[d] = g[d] || {})[fi] = (g[d][fi] || 0) + 1; });
      var ds = Object.keys(g).sort(function(a, b){ return a.localeCompare(b, "pt-BR"); });
      var resumo = '<table><thead><tr><th>Destino</th><th>Finalidade</th><th class="n">Entradas</th></tr></thead><tbody>'+ds.map(function(d){
        var fs = Object.keys(g[d]).sort(function(a, b){ return a.localeCompare(b, "pt-BR"); }), tot = fs.reduce(function(n, k){ return n + g[d][k]; }, 0);
        return fs.map(function(k){ return '<tr><td>'+esc(d)+'</td><td>'+esc(window.DEST ? DEST.fin(k) : k)+'</td><td class="n">'+g[d][k]+'</td></tr>'; }).join("")+'<tr class="sub"><td colspan="2"><b>Total · '+esc(d)+'</b></td><td class="n"><b>'+tot+'</b></td></tr>';
      }).join("")+'</tbody><tfoot><tr><td colspan="2">Total geral</td><td class="n">'+rows.length+'</td></tr></tfoot></table>';
      var cabL = '<table><thead><tr><th>Entrada</th><th>Data</th><th>Destino</th><th>Finalidade</th><th>Placa</th><th>Transportadora</th></tr></thead><tbody>';
      var linhasL = rows.map(function(o){
        return '<tr><td>'+esc(o.nome)+'</td><td>'+esc(o.ent_em)+'</td><td>'+esc(o.destino || "Não informado")+'</td><td>'+esc((window.DEST ? DEST.fin(o.finalidade) : o.finalidade) || "—")+'</td><td>'+esc(o.placa)+'</td><td>'+esc(o.transp || "")+'</td></tr>';
      });
      var lista = cabL + linhasL.join("") + '</tbody></table>';
      var periodo = (f.de ? "de " + f.de.split("-").reverse().join("/") : "") + (f.ate ? " até " + f.ate.split("-").reverse().join("/") : "") || "todo o período";
      var tit = "Entradas por destino e finalidade · " + periodo;
      (function ver(){
        var r = recorte("rel-destino", linhasL, lista, ver);
        $("rd-res").innerHTML = rows.length ? '<div class="mv-res"><h3>'+esc(tit)+'</h3><div class="mv-scroll">'+resumo.replace("<table>", '<table class="cd-tbl mv-rt">')+'</div><h3 style="margin-top:18px">Entradas do período</h3><div class="mv-scroll">'+(cabL + r.ver.join("") + '</tbody></table>').replace("<table>", '<table class="cd-tbl mv-rt">')+'</div>'+r.mais+'</div>' : '<div class="cd-vazio"><b>Nada encontrado</b>Nenhuma entrada atende a esses filtros.</div>';
      })();
      S.r = rows.length ? {tit:tit, html:resumo + '<h2 style="margin-top:18px">Entradas do período</h2>' + lista} : null; $("rd-print").disabled = !S.r;
    };
    $("rd-print").onclick = function(){ if(S.r) imprimir(S.r.tit, S.r.html); };
  }
  return {txt:txtDest, ticket:ticket, entrada:registroEntrada, duplicar:duplicar, linha:linha, cabeca:cabeca, bi:bi, ico:IC, tela:tela, preparar:preparar, ativa:ativa, atualiza:atualiza, sair:function(){ S.item = ""; S.j = null; }};
})();
;
