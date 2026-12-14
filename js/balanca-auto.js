/* LEITURA AUTOMÁTICA DA BALANÇA — parte da tela (js/balanca-auto.js). Vem do SISPLAN OFF (js/balanca.js do app Electron).

   - Barra no topo de Balança › Operação de pesagem: liga/desliga, lado (Terra/Mar), peso ao vivo e estado da conexão.
   - Na janela de pesagem o campo "Peso (kg)" é preenchido sozinho quando a balança estabiliza e fica TRAVADO (campo verde).
     Sem sinal da balança, o campo é liberado para digitar. Com a leitura DESLIGADA nada muda (tudo manual, como antes).
   - Depois de uma pesagem automática, o próximo preenchimento só acontece depois que a balança esvaziar (evita pegar o veículo anterior).
   - O peso gravado leva a origem (Balança ou Manual) nas colunas "Origem da 1ª/2ª pesagem" de MOVIMENTOS.
   - Quem liga: qualquer usuário que pesa. Quem DESLIGA e quem abre as configurações (menu Sistema › Balança): só o administrador
     (no SISPLAN OFF isso era uma senha fixa; aqui vale o perfil de administrador do DockPort).
   - A configuração é DESTE computador (guardada no navegador): cada balança tem o seu computador, o seu cabo e o seu IP.
   Leitura dos quadros: js/balanca-leitor.js. */
var BALAUTO = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var CHAVE = "dockport_balanca_" + PORTO.id;
  var PADRAO = function () {
    return {
      ativa: false, lado: "terra", ponteUrl: "ws://127.0.0.1:9100",
      lados: {
        terra: {nome: "Lado Terra", transporte: "ponte", ip: "10.81.2.40", porta: 9000, serial: {baud: "auto", formato: "auto", ultimo: null}},
        mar:   {nome: "Lado Mar",   transporte: "ponte", ip: "10.81.2.41", porta: 9000, serial: {baud: "auto", formato: "auto", ultimo: null}}
      },
      opcoes: {quadrosIguais: 8, usarBitMovimento: true, campoPeso: "primeiro", pesoMin: 500}   /* pesoMin: abaixo disso a balança é considerada vazia */
    };
  };
  var B = {cfg: null, leitor: null, estado: "parado", msg: "", amostra: null, armado: true, subs: [], diag: false, raw: null, portas: {terra: null, mar: null}, redet: 0};

  /* ---------- configuração (por computador) ---------- */
  function mescla(base, x) {
    var r = JSON.parse(JSON.stringify(base)); if (!x || typeof x !== "object") return r;
    if (typeof x.ativa === "boolean") r.ativa = x.ativa;
    if (x.lado === "mar" || x.lado === "terra") r.lado = x.lado;
    if (typeof x.ponteUrl === "string" && /^wss?:\/\/[\w.\-]+(:\d{1,5})?(\/\S*)?$/.test(x.ponteUrl.trim())) r.ponteUrl = x.ponteUrl.trim();
    ["terra", "mar"].forEach(function (l) {
      var b = x.lados && x.lados[l]; if (!b) return; var d = r.lados[l];
      if (b.transporte === "serial" || b.transporte === "ponte") d.transporte = b.transporte;
      if (typeof b.ip === "string" && /^(\d{1,3}\.){3}\d{1,3}$/.test(b.ip.trim()) && b.ip.trim().split(".").every(function (n) { return +n <= 255; })) d.ip = b.ip.trim();
      var p = Number(b.porta); if (p >= 1 && p <= 65535 && p % 1 === 0) d.porta = p;
      var s = b.serial; if (s && typeof s === "object") {
        if (s.baud === "auto" || BALLEIT.VELOCIDADES.indexOf(Number(s.baud)) >= 0) d.serial.baud = s.baud === "auto" ? "auto" : Number(s.baud);
        if (s.formato === "auto" || BALLEIT.FORMATOS[s.formato]) d.serial.formato = s.formato;
        if ("ultimo" in s) d.serial.ultimo = s.ultimo && s.ultimo.baud ? s.ultimo : null;
      }
    });
    var o = x.opcoes; if (o) {
      var q = Number(o.quadrosIguais); if (q >= 2 && q <= 50 && q % 1 === 0) r.opcoes.quadrosIguais = q;
      if (typeof o.usarBitMovimento === "boolean") r.opcoes.usarBitMovimento = o.usarBitMovimento;
      if (o.campoPeso === "primeiro" || o.campoPeso === "segundo") r.opcoes.campoPeso = o.campoPeso;
      var m = Number(o.pesoMin); if (m >= 0 && m <= 50000) r.opcoes.pesoMin = Math.round(m);
    }
    return r;
  }
  function carrega() { var x = null; try { x = JSON.parse(localStorage.getItem(CHAVE) || "null"); } catch (e) {} B.cfg = mescla(PADRAO(), x); }
  function guarda() { try { localStorage.setItem(CHAVE, JSON.stringify(B.cfg)); } catch (e) {} }
  function altera(parcial) { B.cfg = mescla(B.cfg, parcial); guarda(); ajusta(); avisa(); }
  carrega();

  /* ---------- o leitor (um só por aba) ---------- */
  function ajusta() {
    var deve = B.cfg.ativa || B.diag, lado = B.cfg.lado, l = B.cfg.lados[lado];
    var ass = JSON.stringify([lado, l.transporte, l.ip, l.porta, l.serial.baud, l.serial.formato, B.cfg.ponteUrl, B.cfg.opcoes, B.redet]);
    if (B.leitor && (!deve || B.leitor._ass !== ass)) { B.leitor.descartar(); B.leitor = null; B.estado = "parado"; B.msg = ""; B.amostra = null; }
    if (deve && !B.leitor) {
      B.leitor = new BALLEIT.Leitor({
        lado: lado, transporte: l.transporte, serial: {baud: l.serial.baud, formato: l.serial.formato, ultimo: l.serial.ultimo}, ponte: {url: B.cfg.ponteUrl, ip: l.ip, porta: l.porta}, opcoes: B.cfg.opcoes,
        onStatus: function (s) { B.estado = s.estado; B.msg = s.msg || ""; if (s.estado !== "ok") B.amostra = null; avisa(); },
        onDados: function (a) { B.amostra = a; B.estado = "ok"; if (a.valido && a.estavel && a.peso < B.cfg.opcoes.pesoMin) B.armado = true; avisa(); },   /* balança vazia: libera o próximo preenchimento, mesmo sem janela aberta */
        onRaw: function (r) { if (B.raw) B.raw(r); },
        onSerialDetectada: function (i) { B.cfg.lados[lado].serial.ultimo = i; guarda(); }
      });
      B.leitor._ass = ass; B.leitor.iniciar(B.portas[lado]);
    }
  }
  function avisa() { B.subs = B.subs.filter(function (f) { try { return f() !== false; } catch (e) { return false; } }); }
  function assina(f) { B.subs.push(f); f(); }
  function parar() { B.diag = false; B.raw = null; B.armado = true; if (B.leitor) { B.leitor.descartar(); B.leitor = null; } B.estado = "parado"; B.amostra = null; B.subs = []; }

  function fmt(n) { return Number(n).toLocaleString("pt-BR"); }
  function lerPeso() { var a = B.amostra; return B.cfg.ativa && B.estado === "ok" && a && a.valido && a.estavel && a.peso >= B.cfg.opcoes.pesoMin ? a : null; }
  function resumo() {   /* texto do estado para a barra e para a janela de pesagem */
    var c = B.cfg, a = B.amostra, nome = c.lados[c.lado].nome;
    if (!c.ativa) return {t: "Leitura automática desligada: os pesos são digitados.", cor: "off", peso: "", est: ""};
    if (B.estado === "ok" && a) {
      var est = !a.valido ? (a.sobrecarga ? "sobrecarga" : "leitura inválida") : a.movimento ? "em movimento" : a.estavel ? (a.peso < c.opcoes.pesoMin ? "balança vazia" : "estável") : "pesando…";
      return {t: "Leitura automática ligada · " + nome, cor: a.valido && a.estavel ? "ok" : "esp", peso: fmt(a.peso) + " kg", est: est};
    }
    if (B.estado === "erro" || B.estado === "sem_dados") return {t: "Sem sinal da balança (" + nome + "): digite o peso.", cor: "erro", peso: "", est: B.msg};
    return {t: "Conectando à balança (" + nome + ")…", cor: "esp", peso: "", est: B.msg};
  }

  /* ---------- barra da tela de pesagem ---------- */
  function monta(el, op) {
    op = op || {};
    var serial = function () { return B.cfg.lados[B.cfg.lado].transporte === "serial"; };
    el.className = "ba-bar";
    el.innerHTML = '<button type="button" class="ba-chk" id="ba-chk" role="switch" aria-checked="false"><i class="ba-dot"></i><span id="ba-t"></span></button>' +
      '<select id="ba-lado" class="ba-lado" aria-label="Lado da balança" title="Lado da balança"><option value="terra">' + esc(B.cfg.lados.terra.nome) + '</option><option value="mar">' + esc(B.cfg.lados.mar.nome) + '</option></select>' +
      '<output class="ba-peso" id="ba-p" aria-live="polite"></output><span class="ba-est" id="ba-e"></span>' +
      '<button type="button" class="btn" id="ba-sel" hidden>Selecionar porta</button>' +
      "";
    $("ba-chk").onclick = function () {
      if (!op.pode) return toast("Só quem faz pesagem liga a leitura automática.", true);
      if (B.cfg.ativa && !op.admin) return toast("Só o administrador desliga a leitura automática.", true);
      B.armado = true; altera({ativa: !B.cfg.ativa});
    };
    $("ba-lado").onchange = function () { if (!op.pode) { this.value = B.cfg.lado; return; } B.amostra = null; B.armado = true; altera({lado: this.value}); };
    $("ba-sel").onclick = function () { escolhePorta(); };
    assina(function () {
      if (!document.body.contains(el)) return false;
      var r = resumo(), ch = $("ba-chk"); if (!ch) return false;
      ch.setAttribute("aria-checked", String(!!B.cfg.ativa)); ch.className = "ba-chk " + r.cor;
      $("ba-t").textContent = (B.cfg.ativa ? "☑ " : "☐ ") + (B.cfg.ativa ? r.t : "LEITURA AUTOMÁTICA desligada");
      ch.title = r.t + (B.cfg.ativa ? (op.admin ? " Clique para desligar." : "") : " Clique para ligar.");
      $("ba-lado").value = B.cfg.lado; $("ba-lado").hidden = !B.cfg.ativa;
      $("ba-p").textContent = r.peso; $("ba-e").textContent = r.est; $("ba-p").className = "ba-peso " + r.cor;
      $("ba-sel").hidden = !(B.cfg.ativa && serial() && BALLEIT.suportaSerial() && (B.estado === "erro" || B.estado === "parado"));
    });
    ajusta();
  }
  function escolhePorta() {
    if (!BALLEIT.suportaSerial()) return toast("Este navegador não lê porta serial. Use o Chrome ou o Edge.", true);
    navigator.serial.requestPort().then(function (p) { B.portas[B.cfg.lado] = p; B.redet++; B.cfg.lados[B.cfg.lado].serial.ultimo = null; guarda(); ajusta(); avisa(); }, function (e) { if (e && e.name !== "NotFoundError") toast("Não foi possível abrir a porta: " + e.message, true); });
  }

  /* ---------- campo de peso da janela de pesagem ---------- */
  /* el = <input> do peso; op.info = elemento de texto do estado; op.ignoraArmado = pode repetir o veículo que ainda está na balança (veículo rodando, 2ª pesagem).
     Devolve {origem(): "Balança"|"Manual", consumiu(), fim()}. */
  function vinculaPeso(el, op) {
    op = op || {}; var c = {auto: false, travado: false, manual: false, valor: 0}, ph0 = el.placeholder;
    el.addEventListener("input", function (e) { if (e.isTrusted) { c.manual = true; c.auto = false; c.travado = false; el.classList.remove("bal-auto"); } });
    function libera() { if (el.dataset.balBloq === "1") { el.disabled = false; el.placeholder = ph0; el.classList.remove("bal-bloqueado"); delete el.dataset.balBloq; } }
    function trava(ph) { el.dataset.balBloq = "1"; el.disabled = true; el.placeholder = ph; el.classList.add("bal-bloqueado"); }
    var fim = false;
    assina(function () {
      if (fim || !document.body.contains(el)) return false;
      var r = resumo(), a = B.amostra, min = B.cfg.opcoes.pesoMin;
      if (op.info) { op.info.textContent = B.cfg.ativa ? r.t.replace("Leitura automática ligada · ", "Balança ") + (r.peso ? " · " + r.peso + (r.est ? " · " + r.est : "") : "") : ""; op.info.className = "ba-mini " + r.cor; op.info.hidden = !B.cfg.ativa; }
      if (!B.cfg.ativa || B.estado !== "ok") { libera(); return; }   /* desligada ou sem sinal: digitação liberada */
      var estavel = a && a.valido && a.estavel, vazio = el.value.trim() === "";
      if (estavel && a.peso < min && c.auto) c.travado = true;   /* o veículo saiu da balança: congela o valor */
      var pode = B.armado || op.ignoraArmado;
      if (estavel && a.peso >= min && pode && !c.manual && !c.travado && (vazio || c.auto)) { el.value = fmt(a.peso); c.auto = true; c.valor = a.peso; }
      el.classList.toggle("bal-auto", c.auto || c.travado);
      var proprio = el.value.trim() !== "" && !c.auto && !c.travado;   /* o que o operador digitou (sem sinal) continua editável */
      if (proprio) libera();
      else trava(a && a.valido && !a.estavel ? "AUTO · pesando…" : !pode && a && a.peso >= min ? "AUTO · retire o veículo anterior da balança" : "AUTO · aguardando a balança");
    });
    return {
      origem: function () { return c.auto && String(el.value).replace(/\D/g, "") === String(c.valor) ? "Balança" : "Manual"; },
      consumiu: function () { B.armado = false; },   /* o próximo preenchimento só depois que a balança esvaziar */
      fim: function () { fim = true; }
    };
  }

  /* ---------- configuração e diagnóstico (administrador) ---------- */
  function visivel(t) { return t.replace(/[\x00-\x1f\x7f]/g, function (ch) { return "⟨" + ch.charCodeAt(0).toString(16).padStart(2, "0") + "⟩"; }); }
  function configurar(host) {   /* sem host: janela própria; com host: embutida (Configurações do sistema › Balança). Devolve a função que encerra o diagnóstico */
    if ($("ba-dg")) return null;
    B.diag = true; ajusta();
    var c = B.cfg, bauds = ["auto"].concat(BALLEIT.VELOCIDADES.slice().sort(function (a, b) { return a - b; })), forms = ["auto"].concat(Object.keys(BALLEIT.FORMATOS));
    function bloco(l) {
      var d = c.lados[l];
      return '<fieldset class="ba-lado-cfg"><legend>' + esc(d.nome) + '</legend><div class="fg">' +
        '<label><span>Conexão com o indicador</span><select data-l="' + l + '" data-c="transporte"><option value="ponte"' + (d.transporte === "ponte" ? " selected" : "") + '>Indicador por rede (IP, via ponte)</option><option value="serial"' + (d.transporte === "serial" ? " selected" : "") + '>Cabo serial (adaptador USB)</option></select></label>' +
        '<label data-m="ponte"><span>IP do indicador</span><input data-l="' + l + '" data-c="ip" value="' + esc(d.ip) + '" inputmode="decimal" autocomplete="off"></label>' +
        '<label data-m="ponte"><span>Porta TCP</span><input data-l="' + l + '" data-c="porta" value="' + esc(d.porta) + '" inputmode="numeric" autocomplete="off"></label>' +
        '<label data-m="serial"><span>Velocidade</span><select data-l="' + l + '" data-c="baud">' + bauds.map(function (b) { return '<option value="' + b + '"' + (String(d.serial.baud) === String(b) ? " selected" : "") + '>' + (b === "auto" ? "automática" : b) + '</option>'; }).join("") + '</select></label>' +
        '<label data-m="serial"><span>Formato</span><select data-l="' + l + '" data-c="formato">' + forms.map(function (f) { return '<option value="' + f + '"' + (d.serial.formato === f ? " selected" : "") + '>' + (f === "auto" ? "automático" : f) + '</option>'; }).join("") + '</select></label>' +
        '</div></fieldset>';
    }
    var html = ('<div id="ba-dg"' + (host ? ' class="ba-emb"' : '') + '><h2>Balança: configuração e diagnóstico</h2><p class="dp-lead">Vale só para <b>este computador</b>. Feche outros programas que usem o indicador (Hercules, SISPLAN OFF…): ele aceita um programa por vez.</p>' +
      '<div class="ba-live"><div><label class="ba-lb">Leitura atual · <span id="ba-dl"></span></label><pre id="ba-dv"></pre></div><div><label class="ba-lb">Peso que está no mostrador do indicador (kg), para conferir</label><input id="ba-real" inputmode="numeric" placeholder="ex.: 14390" autocomplete="off"></div></div>' +
      bloco("terra") + bloco("mar") +
      '<div class="fg"><label class="w"><span>Endereço da ponte (programa tools/ponte-balanca.js neste computador)</span><input id="ba-ponte" value="' + esc(c.ponteUrl) + '" autocomplete="off"></label>' +
      '<label><span>Qual bloco de 6 dígitos é o peso?</span><select id="ba-campo"><option value="primeiro"' + (c.opcoes.campoPeso === "primeiro" ? " selected" : "") + '>1º bloco (padrão)</option><option value="segundo"' + (c.opcoes.campoPeso === "segundo" ? " selected" : "") + '>2º bloco</option></select></label>' +
      '<label><span>Quadros iguais seguidos para estável</span><input id="ba-q" inputmode="numeric" value="' + c.opcoes.quadrosIguais + '"></label>' +
      '<label><span>Balança vazia abaixo de (kg)</span><input id="ba-min" inputmode="numeric" value="' + c.opcoes.pesoMin + '"></label>' +
      '<label class="ba-ck"><input type="checkbox" id="ba-bit"' + (c.opcoes.usarBitMovimento ? " checked" : "") + '><span>Exigir também "sem movimento" informado pelo indicador</span></label></div>' +
      '<div class="ba-raw"><div><label class="ba-lb">Dados brutos (⟨hh⟩ = caractere de controle)</label><pre id="ba-rt"></pre></div><div><label class="ba-lb">Em hexadecimal</label><pre id="ba-rh"></pre></div></div>' +
      '<div class="msg" id="ba-m"></div><div class="btns"><button type="button" class="btn" id="ba-det" title="Esquece a velocidade e a porta já encontradas e procura tudo de novo">Detectar de novo</button><button type="button" class="btn" id="ba-cp">Copiar captura</button><button type="button" class="btn" data-x>Fechar</button><button type="button" class="btn pri" id="ba-ok">Salvar</button></div></div>');
    var dg;
    if (host) { host.innerHTML = html; dg = host.querySelector("#ba-dg"); } else dg = dlg(html, true);
    var raw = {t: [], h: []};
    B.raw = function (r) { raw.t.push(visivel(r.texto)); raw.h.push(r.hex); if (raw.t.length > 160) { raw.t = raw.t.slice(-80); raw.h = raw.h.slice(-80); } if ($("ba-rt")) { $("ba-rt").textContent = raw.t.slice(-40).join("\n"); $("ba-rh").textContent = raw.h.slice(-40).join("\n"); $("ba-rt").scrollTop = $("ba-rt").scrollHeight; $("ba-rh").scrollTop = $("ba-rh").scrollHeight; } };
    function modos() {
      Array.prototype.forEach.call(dg.querySelectorAll(".ba-lado-cfg"), function (fs) {
        var m = fs.querySelector('[data-c="transporte"]').value;
        Array.prototype.forEach.call(fs.querySelectorAll("[data-m]"), function (x) { x.hidden = x.getAttribute("data-m") !== m; });
      });
    }
    dg.addEventListener("change", function (e) { if (e.target.getAttribute("data-c") === "transporte") modos(); });
    modos();
    assina(function () {
      if (!$("ba-dv")) return false;
      var a = B.amostra, l = B.cfg.lados[B.cfg.lado];
      $("ba-dl").textContent = l.nome + " · " + (l.transporte === "serial" ? "cabo serial" : l.ip + ":" + l.porta + " via ponte");
      $("ba-dv").textContent = "Conexão: " + B.estado + (B.msg ? " (" + B.msg + ")" : "") + "\n" + (a ? "Peso (decodificado): " + a.peso + " kg\nTara (2º bloco): " + a.tara + "\nEstável: " + (a.estavel ? "sim" : "não") + "   Movimento: " + (a.movimento ? "sim" : "não") + "\nStatus: " + a.status : "Sem leitura decodificada ainda.");
    });
    function encerra() { if (B.diag) { B.diag = false; B.raw = null; ajusta(); avisa(); } }
    if (!host) dg.addEventListener("close", encerra);
    $("ba-det").onclick = function () { B.cfg.lados[B.cfg.lado].serial.ultimo = null; guarda(); B.redet++; B.portas[B.cfg.lado] = null; ajusta(); say("ba-m", "Procurando a balança de novo…"); };
    $("ba-cp").onclick = function () {
      var a = B.amostra, txt = ["DockPort · captura da balança · " + new Date().toLocaleString("pt-BR"), "Lado: " + B.cfg.lados[B.cfg.lado].nome + " (" + B.estado + (B.msg ? ": " + B.msg : "") + ")", "Peso no indicador: " + ($("ba-real").value || "(não informado)"), "Decodificado: " + (a ? JSON.stringify(a) : "(nada)"), "", "--- TEXTO ---"].concat(raw.t.slice(-40), ["", "--- HEX ---"], raw.h.slice(-40)).join("\n");
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { say("ba-m", "Captura copiada."); }, function () { say("ba-m", "Não foi possível copiar automaticamente.", true); });
    };
    $("ba-ok").onclick = function () {
      var lados = {}, ok = true;
      ["terra", "mar"].forEach(function (l) {
        var o = {serial: {}}; Array.prototype.forEach.call(dg.querySelectorAll('[data-l="' + l + '"]'), function (x) { var k = x.getAttribute("data-c"); if (k === "baud" || k === "formato") o.serial[k] = x.value; else o[k] = x.value; });
        var mm = mescla(PADRAO(), {lados: (function () { var r = {}; r[l] = o; return r; })()}).lados[l];
        if (o.transporte === "ponte" && (mm.ip !== String(o.ip).trim() || mm.porta !== Number(o.porta))) { say("ba-m", "Confira o IP e a porta do " + B.cfg.lados[l].nome + ".", true); ok = false; }
        lados[l] = o;
      });
      if (!ok) return;
      var q = +$("ba-q").value, min = +$("ba-min").value, url = $("ba-ponte").value.trim();
      if (!(q >= 2 && q <= 50)) return say("ba-m", "Quadros iguais: de 2 a 50.", true);
      if (!(min >= 0 && min <= 50000)) return say("ba-m", "Balança vazia: de 0 a 50.000 kg.", true);
      if (mescla(PADRAO(), {ponteUrl: url}).ponteUrl !== url) return say("ba-m", "Endereço da ponte inválido (exemplo: ws://127.0.0.1:9100).", true);
      altera({ponteUrl: url, lados: lados, opcoes: {campoPeso: $("ba-campo").value, quadrosIguais: q, usarBitMovimento: $("ba-bit").checked, pesoMin: min}});
      say("ba-m", "Configurações salvas.");
    };
    if (host) { $("ba-ok").textContent = "Salvar leitura da balança"; return encerra; }
    return null;
  }

  return {monta: monta, vinculaPeso: vinculaPeso, parar: parar, configurar: configurar, estado: function () { return {cfg: B.cfg, estado: B.estado, amostra: B.amostra, armado: B.armado}; }, _mescla: mescla};
})();
