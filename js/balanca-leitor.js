/* LEITOR DA BALANÇA (js/balanca-leitor.js) — vindo do SISPLAN OFF (balanca-leitor.js), adaptado para o navegador.

   O indicador (Toledo Prix) transmite um fluxo contínuo de quadros. Cada quadro:

       [STX] <3 bytes de status> <6 dígitos> <6 dígitos> [CR] [checksum]
       ex.:   )p`  014390  000000

   - 1º bloco de 6 dígitos = peso (kg inteiros); 2º bloco = tara (a tela pode trocar, ver opcoes.campoPeso)
   - 2º byte de status (SWB): 0x08 = em movimento · 0x02 = negativo · 0x04 = sobrecarga · 0x01 = peso líquido
   - O peso só vale como "estável" se vierem N quadros seguidos iguais E o indicador não acusar movimento.

   Dois jeitos de ligar (o navegador não abre TCP, então o que o Electron fazia com `net` virou "ponte"):
   · "serial": cabo/adaptador USB-serial lido pelo próprio navegador (Web Serial API: Chrome ou Edge, site em https).
              Acha a velocidade e o formato sozinho, como o SISPLAN OFF fazia.
   · "ponte": indicador por rede (IP:porta, ex.: 10.81.2.40:9000). Um programinha no computador da balança
              (tools/ponte-balanca.js) abre o TCP e repassa os quadros por WebSocket para a página.

   Este arquivo não mexe na tela: quem desenha é js/balanca-auto.js. Também roda no Node (tools/testes-balanca.js). */
(function (raiz, fabrica) {
  var m = fabrica();
  if (typeof module === "object" && module.exports) module.exports = m; else raiz.BALLEIT = m;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var PESO_MAX_PLAUSIVEL_KG = 130000;
  var PADRAO = {
    quadrosIguais: 8,         /* N quadros seguidos com o mesmo peso => estável */
    usarBitMovimento: true,   /* também exige "sem movimento" no byte de status */
    campoPeso: "primeiro",    /* "primeiro" | "segundo" bloco de 6 dígitos */
    semDadosMs: 4000,         /* sem quadros por este tempo => "sem sinal" */
    reconectarMs: 2500,
    probeMs: 1500,            /* tempo máximo ouvindo cada combinação porta/velocidade */
    silencioMs: 700,          /* porta que não manda nenhum byte neste tempo é considerada muda */
    reconectarSerialMs: 8000  /* espera entre buscas quando nenhuma porta respondeu */
  };
  var FORMATOS = {
    "8N1": {dataBits: 8, parity: "none", stopBits: 1},
    "7E1": {dataBits: 7, parity: "even", stopBits: 1},
    "8E1": {dataBits: 8, parity: "even", stopBits: 1},
    "7N2": {dataBits: 7, parity: "none", stopBits: 2},
    "8N2": {dataBits: 8, parity: "none", stopBits: 2}
  };
  var VELOCIDADES = [9600, 19200, 4800, 2400, 1200, 38400, 57600, 115200];
  function nada() {}

  /* bytes -> texto (1 byte = 1 caractere), sem depender de codificação */
  function latin1(u8) { var s = ""; for (var i = 0; i < u8.length; i += 4096) s += String.fromCharCode.apply(null, u8.subarray ? u8.subarray(i, i + 4096) : u8.slice(i, i + 4096)); return s; }
  function hex(u8) { var s = []; for (var i = 0; i < u8.length; i++) s.push((u8[i] < 16 ? "0" : "") + u8[i].toString(16)); return s.join(" "); }

  /* Quadros de um texto acumulado. Devolve {quadros, resto}; "resto" é o possível quadro incompleto do fim. */
  function extrairQuadros(s) {
    var re = /([\x20-\x7e]{3})(\d{6})(\d{6})(?=[^\d])/g, quadros = [], m, fim = 0;   /* o terminador NÃO pode ser dígito: assim não pegamos um quadro cortado */
    while ((m = re.exec(s)) !== null) {
      quadros.push({status: [m[1].charCodeAt(0), m[1].charCodeAt(1), m[1].charCodeAt(2)], a: parseInt(m[2], 10), b: parseInt(m[3], 10), textoBruto: m[0]});
      fim = re.lastIndex;
    }
    var resto = s.slice(fim); if (resto.length > 64) resto = resto.slice(-64);
    return {quadros: quadros, resto: resto};
  }
  function interpretar(q, cfg) {
    var swb = q.status[1], seg = cfg.campoPeso === "segundo";
    return {
      peso: seg ? q.b : q.a, tara: seg ? q.a : q.b,
      movimento: (swb & 0x08) !== 0, negativo: (swb & 0x02) !== 0, sobrecarga: (swb & 0x04) !== 0, liquido: (swb & 0x01) !== 0,
      status: q.status.map(function (c) { return "0x" + (c < 16 ? "0" : "") + c.toString(16); }).join(" ")
    };
  }
  /* "É balança" = pelo menos 3 quadros válidos (evita falso positivo com lixo de velocidade errada). */
  function pareceBalanca(s) {
    return extrairQuadros(s).quadros.filter(function (q) { return q.a <= PESO_MAX_PLAUSIVEL_KG && q.b <= PESO_MAX_PLAUSIVEL_KG; }).length >= 3;
  }
  /* Combinações velocidade+formato a testar em cada porta: primeiro a que funcionou da última vez, depois 8N1 em todas as velocidades, depois os formatos alternativos. */
  function candidatos(serial, ultimo) {
    var lista = [];
    function add(b, f) { if (!lista.some(function (c) { return c.baud === b && c.formato === f; })) lista.push({baud: b, formato: f}); }
    var bauds = serial.baud === "auto" ? VELOCIDADES : [Number(serial.baud)];
    var formatos = serial.formato === "auto" ? ["8N1", "7E1", "8E1", "7N2", "8N2"] : [serial.formato];
    if (ultimo && FORMATOS[ultimo.formato] && bauds.indexOf(ultimo.baud) >= 0 && formatos.indexOf(ultimo.formato) >= 0) add(ultimo.baud, ultimo.formato);
    formatos.forEach(function (f, i) { (i === 0 ? bauds : bauds.slice(0, 3)).forEach(function (b) { add(b, f); }); });
    return lista;
  }
  function suportaSerial() { return typeof navigator !== "undefined" && !!navigator.serial; }

  /* ===================================================================== */
  /* o = {lado, transporte:"serial"|"ponte", serial:{baud,formato,ultimo}, ponte:{url,ip,porta}, opcoes,
          onDados(amostra), onStatus({lado,estado,msg}), onRaw({texto,hex}), onSerialDetectada(info),
          _serial / _WebSocket (testes: permitem injetar o navegador falso)}
     estados: parado · conectando · conectado · ok (recebendo pesos) · sem_dados · erro */
  function Leitor(o) {
    this.lado = o.lado || "terra";
    this.transporte = o.transporte === "ponte" ? "ponte" : "serial";
    this.serial = Object.assign({baud: "auto", formato: "auto", ultimo: null}, o.serial || {});
    this.ponte = Object.assign({url: "ws://127.0.0.1:9100", ip: "", porta: 9000}, o.ponte || {});
    this.cfg = Object.assign({}, PADRAO, o.opcoes || {});
    this.onDados = o.onDados || nada; this.onStatus = o.onStatus || nada; this.onRaw = o.onRaw || null;
    this.onSerialDetectada = o.onSerialDetectada || nada;
    this._ser = o._serial || (typeof navigator !== "undefined" ? navigator.serial : null);
    this._WS = o._WebSocket || (typeof WebSocket !== "undefined" ? WebSocket : null);
    this.portaFixa = null;                 /* porta escolhida pelo usuário na janela do navegador (requestPort) */
    this.estado = "parado"; this.parado = true; this.ultima = null; this.infoSerial = null;
    this._token = 0; this._buf = ""; this._ultimoPeso = null; this._iguais = 0; this._ultimoQuadroEm = 0;
    this._timerReconectar = null; this._timerWatchdog = null; this._fechando = Promise.resolve();
    this._ws = null; this._sp = null; this._reader = null; this._lendo = null; this._bytesProbe = 0;
    var self = this;
    this._aoPluga = function () { if (!self.parado && self.transporte === "serial" && (self.estado === "erro" || self.estado === "sem_dados")) { clearTimeout(self._timerReconectar); self._conectar(); } };
    if (this._ser && this._ser.addEventListener) { this._ser.addEventListener("connect", this._aoPluga); this._ser.addEventListener("disconnect", this._aoPluga); }
  }
  var P = Leitor.prototype;

  P._estado = function (estado, msg) { this.estado = estado; this.onStatus({lado: this.lado, estado: estado, msg: msg || ""}); };
  P.iniciar = function (porta) {
    if (!this.parado) return;
    if (porta) this.portaFixa = porta;
    this.parado = false; this._conectar();
    var self = this; this._timerWatchdog = setInterval(function () { self._vigiar(); }, 1000);
  };
  P.parar = function () {
    this.parado = true; clearTimeout(this._timerReconectar); clearInterval(this._timerWatchdog);
    this._timerReconectar = this._timerWatchdog = null; this._token++;
    this._fecharTransporte(); this.ultima = null; this._estado("parado");
  };
  P.descartar = function () {   /* tira os ouvintes globais ao trocar de leitor */
    this.parar();
    if (this._ser && this._ser.removeEventListener) { this._ser.removeEventListener("connect", this._aoPluga); this._ser.removeEventListener("disconnect", this._aoPluga); }
  };
  P._info = function () { return this.transporte === "serial" && this.infoSerial ? this.infoSerial.baud + " " + this.infoSerial.formato + (this.infoSerial.nome ? " · " + this.infoSerial.nome : "") : this.transporte === "ponte" ? this.ponte.ip + ":" + this.ponte.porta + " (ponte)" : ""; };

  P._fecharTransporte = function () {
    var ws = this._ws; this._ws = null;
    if (ws) { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(); } catch (e) {} }
    var reader = this._reader, sp = this._sp, lendo = this._lendo; this._reader = this._sp = this._lendo = null;
    if (reader || sp) {   /* o fechamento da porta é assíncrono: o próximo "conectar" espera por ele (senão dá "porta ocupada") */
      this._fechando = this._fechando.then(async function () {
        try { if (reader) await reader.cancel(); } catch (e) {}
        try { if (lendo) await lendo; } catch (e) {}
        try { if (reader) reader.releaseLock(); } catch (e) {}
        try { if (sp) await sp.close(); } catch (e) {}
      });
    }
  };
  P._falha = function (msg, esperaMs) {
    if (this.parado) return;
    this._token++; this._fecharTransporte(); this.infoSerial = null; this.ultima = null;
    this._estado("erro", msg);
    clearTimeout(this._timerReconectar);
    var self = this; this._timerReconectar = setTimeout(function () { self._conectar(); }, esperaMs || this.cfg.reconectarMs);
  };
  P._conectar = function () {
    if (this.parado) return;
    this._buf = ""; this._ultimoPeso = null; this._iguais = 0;
    if (this.transporte === "serial") return this._conectarSerial();
    return this._conectarPonte();
  };

  /* ---------- ponte (WebSocket -> TCP) ---------- */
  P._conectarPonte = function () {
    var self = this, token = ++this._token;
    if (!this._WS) return this._falha("este navegador não tem WebSocket");
    this._estado("conectando", "ponte " + this.ponte.url + " → " + this.ponte.ip + ":" + this.ponte.porta);
    var ws;
    try { ws = new this._WS(this.ponte.url); } catch (e) { return this._falha("endereço da ponte inválido: " + this.ponte.url); }
    ws.binaryType = "arraybuffer"; this._ws = ws;
    var vivo = function () { return !self.parado && token === self._token; };
    ws.onopen = function () { if (vivo()) ws.send(JSON.stringify({tipo: "tcp", ip: self.ponte.ip, porta: Number(self.ponte.porta) || 9000})); };
    ws.onmessage = function (ev) {
      if (!vivo()) return;
      if (typeof ev.data === "string") {
        var j; try { j = JSON.parse(ev.data); } catch (e) { return; }
        if (j.st === "ok") { self._ultimoQuadroEm = Date.now(); self._estado("conectado", "aguardando dados"); }
        else if (j.st === "erro") self._falha(j.msg || "a ponte não conseguiu ligar no indicador");
        return;
      }
      self._receber(new Uint8Array(ev.data));
    };
    ws.onerror = function () { if (vivo()) self._falha("não foi possível falar com a ponte em " + self.ponte.url + " — instale a leitura em Configurações do sistema › Balança (só uma vez neste computador)"); };
    ws.onclose = function () { if (vivo()) self._falha("conexão com a ponte encerrada"); };
  };

  /* ---------- serial (Web Serial) ---------- */
  /* Abre a porta com a combinação dada e ouve até probeMs. Devolve {porta, reader, buf} se vier balança; senão null (porta fechada de novo). */
  P._testar = function (porta, cand) {
    var self = this, f = FORMATOS[cand.formato];
    return (async function () {
      try { await porta.open({baudRate: cand.baud, dataBits: f.dataBits, parity: f.parity, stopBits: f.stopBits, bufferSize: 8192}); } catch (e) { return null; }
      var reader = porta.readable.getReader(), buf = "", recebeu = false, achou = false;
      var t1 = setTimeout(function () { reader.cancel().catch(nada); }, self.cfg.probeMs);
      var t2 = setTimeout(function () { if (!recebeu) reader.cancel().catch(nada); }, self.cfg.silencioMs);   /* porta totalmente muda: não espera o tempo cheio */
      try {
        for (;;) {
          var r = await reader.read(); if (r.done) break;
          if (r.value && r.value.length) {
            recebeu = true; self._bytesProbe += r.value.length; buf += latin1(r.value);
            if (pareceBalanca(buf)) { achou = true; break; }
            if (buf.length > 4096) buf = buf.slice(-2048);
          }
        }
      } catch (e) {}
      clearTimeout(t1); clearTimeout(t2);
      if (achou) return {porta: porta, reader: reader, buf: buf};
      try { await reader.cancel(); } catch (e) {}
      try { reader.releaseLock(); } catch (e) {}
      try { await porta.close(); } catch (e) {}
      return null;
    })();
  };
  function infoPorta(p) { var i = {}; try { i = p.getInfo() || {}; } catch (e) {} return {vid: i.usbVendorId || 0, pid: i.usbProductId || 0}; }

  P._conectarSerial = async function () {
    var self = this, token = ++this._token;
    var vivo = function () { return !self.parado && token === self._token; };
    if (!this._ser) return this._falha("este navegador não lê a porta serial — use o Chrome ou o Edge (e abra o site por https)", 30000);
    this._estado("conectando", "procurando a balança nas portas seriais…");
    await this._fechando; if (!vivo()) return;
    var lista;
    try { lista = this.portaFixa ? [this.portaFixa] : await this._ser.getPorts(); } catch (e) { return this._falha("não foi possível listar as portas seriais: " + e.message); }
    if (!vivo()) return;
    if (!lista.length) return this._falha('nenhuma porta liberada para este site — em Configurações do sistema › Balança, use "Selecionar porta"', 10000);
    var ult = this.serial.ultimo;   /* a porta usada da última vez (mesmo adaptador, mesmo que o número da COM tenha mudado) vem primeiro */
    var portas = lista.slice().sort(function (a, b) {
      var ia = infoPorta(a), ib = infoPorta(b), qa = ult && ia.vid === ult.vid && ia.pid === ult.pid ? 0 : 1, qb = ult && ib.vid === ult.vid && ib.pid === ult.pid ? 0 : 1; return qa - qb;
    });
    for (var i = 0; i < portas.length; i++) {
      var porta = portas[i], ip = infoPorta(porta), mesmoAd = ult && ult.vid === ip.vid && ult.pid === ip.pid;
      var cands = candidatos(this.serial, mesmoAd ? ult : null), mudas = 0;
      for (var j = 0; j < cands.length; j++) {
        if (!vivo()) return;
        var cand = cands[j];
        this._estado("conectando", "testando " + cand.baud + " " + cand.formato + (portas.length > 1 ? " (porta " + (i + 1) + " de " + portas.length + ")" : ""));
        this._bytesProbe = 0;
        var r = await this._testar(porta, cand);
        if (!vivo()) { if (r) { try { await r.reader.cancel(); r.reader.releaseLock(); await r.porta.close(); } catch (e) {} } return; }
        if (!r) { if (this._bytesProbe === 0) { if (++mudas >= 3) break; } else mudas = 0; continue; }
        /* achou: mantém a porta aberta e passa a usá-la */
        this._sp = r.porta; this._reader = r.reader;
        this.infoSerial = {baud: cand.baud, formato: cand.formato, nome: ip.vid ? "USB " + ip.vid.toString(16).toUpperCase() + ":" + ip.pid.toString(16).toUpperCase() : ""};
        var guardada = {baud: cand.baud, formato: cand.formato, vid: ip.vid, pid: ip.pid};
        this.serial.ultimo = guardada; try { this.onSerialDetectada(guardada); } catch (e) {}
        this._ultimoQuadroEm = Date.now(); this._estado("conectado", this._info());
        if (r.buf.length) this._receberTexto(r.buf);
        this._lendo = this._lerLoop(r.reader, token);
        return;
      }
    }
    this._falha("nenhuma balança respondeu — confira o cabo e se a saída serial do indicador está em transmissão contínua", this.cfg.reconectarSerialMs);
  };
  P._lerLoop = async function (reader, token) {
    var self = this, motivo = "porta serial desconectada — aguardando o adaptador";
    try {
      for (;;) {
        var r = await reader.read();
        if (r.done || token !== this._token) break;
        if (r.value && r.value.length) this._receber(r.value);
      }
    } catch (e) { motivo = "erro na porta serial: " + (e && e.message || e); }
    if (token === self._token && !self.parado) self._falha(motivo);
  };

  /* ---------- recepção e estabilidade ---------- */
  P._vigiar = function () {
    if (this.parado || this.estado === "conectando" || this.estado === "erro") return;
    if (Date.now() - this._ultimoQuadroEm > this.cfg.semDadosMs && this.estado !== "sem_dados") { this.ultima = null; this._estado("sem_dados", "o indicador não está enviando pesos"); }
  };
  P._receber = function (u8) {
    if (this.onRaw) { try { this.onRaw({texto: latin1(u8), hex: hex(u8)}); } catch (e) {} }
    this._receberTexto(latin1(u8));
  };
  P._receberTexto = function (txt) {
    var ex = extrairQuadros(this._buf + txt); this._buf = ex.resto;
    if (!ex.quadros.length) return;
    var amostra = null;   /* processa todos os quadros, mas só emite a amostra do último (alivia a tela) */
    for (var i = 0; i < ex.quadros.length; i++) {
      var r = interpretar(ex.quadros[i], this.cfg);
      var valido = r.peso <= PESO_MAX_PLAUSIVEL_KG && !r.negativo && !r.sobrecarga;
      if (r.peso === this._ultimoPeso) this._iguais++; else { this._ultimoPeso = r.peso; this._iguais = 1; }
      var estavel = valido && this._iguais >= this.cfg.quadrosIguais && (this.cfg.usarBitMovimento ? !r.movimento : true);
      amostra = {lado: this.lado, peso: r.peso, tara: r.tara, valido: valido, estavel: estavel, movimento: r.movimento, negativo: r.negativo, sobrecarga: r.sobrecarga, liquido: r.liquido, status: r.status, ts: Date.now()};
    }
    this._ultimoQuadroEm = Date.now();
    if (this.estado !== "ok") this._estado("ok", this._info());
    this.ultima = amostra; this.onDados(amostra);
  };

  return {Leitor: Leitor, extrairQuadros: extrairQuadros, interpretar: interpretar, pareceBalanca: pareceBalanca, candidatos: candidatos, suportaSerial: suportaSerial,
          PADRAO: PADRAO, FORMATOS: FORMATOS, VELOCIDADES: VELOCIDADES, PESO_MAX_PLAUSIVEL_KG: PESO_MAX_PLAUSIVEL_KG, latin1: latin1};
});
