#!/usr/bin/env node
/* PONTE DA BALANÇA (tools/ponte-balanca.js)

   Para que serve: o navegador não abre conexão TCP. Se o indicador da balança está na REDE (ex.: 10.81.2.40:9000, como no SISPLAN OFF),
   este programinha roda no computador da balança, abre o TCP e repassa os quadros do indicador para o DockPort por WebSocket.
   (Se a balança estiver num cabo USB-serial, NÃO precisa disto: o próprio navegador lê a porta.)

   Como usar (computador da balança, com Node.js 18 ou mais novo instalado):
       node ponte-balanca.js
   Deixe a janela aberta. No DockPort: Balança › Operação de pesagem › ⚙ › Conexão "Indicador por rede (ponte)".

   Opções:  --porta 9100            porta da ponte (padrão 9100)
            --origem https://site   libera outro endereço de site (pode repetir). Já vale: https://dockportapp.github.io e localhost.
   Segurança: só escuta em 127.0.0.1 (nada de fora do computador entra), só aceita páginas de origens liberadas
   e só liga em IPs de rede interna (10.x, 172.16-31.x, 192.168.x, 127.x).
   Sem dependências: usa só módulos do próprio Node. */
"use strict";
var http = require("http"), net = require("net"), crypto = require("crypto");

var args = process.argv.slice(2), PORTA = 9100, ORIGENS = ["https://dockportapp.github.io"];
for (var i = 0; i < args.length; i++) {
  if (args[i] === "--porta") PORTA = parseInt(args[++i], 10) || 9100;
  else if (args[i] === "--origem") ORIGENS.push(String(args[++i] || "").replace(/\/+$/, ""));
}
function origemOk(o) {
  if (!o) return false;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)) return true;
  return ORIGENS.indexOf(o) >= 0;
}
function ipInterno(ip) {
  var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip || ""); if (!m) return false;
  var a = +m[1], b = +m[2]; if ([a, b, +m[3], +m[4]].some(function (n) { return n > 255; })) return false;
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
function agora() { return new Date().toLocaleTimeString("pt-BR"); }

/* ---- WebSocket mínimo (RFC 6455): quadros de texto/binário sem fragmentação, que é tudo o que o DockPort usa ---- */
function quadro(op, dados) {
  var n = dados.length, cab;
  if (n < 126) cab = Buffer.from([0x80 | op, n]);
  else if (n < 65536) { cab = Buffer.alloc(4); cab[0] = 0x80 | op; cab[1] = 126; cab.writeUInt16BE(n, 2); }
  else { cab = Buffer.alloc(10); cab[0] = 0x80 | op; cab[1] = 127; cab.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([cab, dados]);
}
function lerQuadros(buf) {   /* devolve {msgs:[{op, dados}], resto} */
  var msgs = [], p = 0;
  for (;;) {
    if (buf.length - p < 2) break;
    var op = buf[p] & 0x0f, mascara = (buf[p + 1] & 0x80) !== 0, n = buf[p + 1] & 0x7f, q = p + 2;
    if (n === 126) { if (buf.length - q < 2) break; n = buf.readUInt16BE(q); q += 2; }
    else if (n === 127) { if (buf.length - q < 8) break; n = Number(buf.readBigUInt64BE(q)); q += 8; }
    if (n > 65536) return {msgs: msgs, resto: Buffer.alloc(0), erro: true};   /* a página só manda um JSON pequeno */
    var chave = null; if (mascara) { if (buf.length - q < 4) break; chave = buf.slice(q, q + 4); q += 4; }
    if (buf.length - q < n) break;
    var d = Buffer.from(buf.slice(q, q + n)); if (chave) for (var k = 0; k < d.length; k++) d[k] ^= chave[k % 4];
    msgs.push({op: op, dados: d}); p = q + n;
  }
  return {msgs: msgs, resto: buf.slice(p)};
}

var servidor = http.createServer(function (req, res) { res.writeHead(200, {"Content-Type": "text/plain; charset=utf-8"}); res.end("Ponte da balança DockPort: ativa.\n"); });
servidor.on("upgrade", function (req, socket) {
  var origem = req.headers.origin || "";
  if (!origemOk(origem) || !req.headers["sec-websocket-key"]) {
    console.log("[" + agora() + "] recusado: origem não liberada (" + (origem || "sem origem") + "). Para liberar: --origem " + (origem || "https://seu-site"));
    socket.end("HTTP/1.1 403 Forbidden\r\n\r\n"); return;
  }
  var aceita = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + aceita + "\r\n\r\n");
  var tcp = null, resto = Buffer.alloc(0), fechado = false;
  function texto(o) { if (!fechado) socket.write(quadro(1, Buffer.from(JSON.stringify(o)))); }
  function encerra() { if (fechado) return; fechado = true; if (tcp) { tcp.destroy(); tcp = null; } socket.destroy(); }
  socket.on("error", encerra); socket.on("close", encerra);
  socket.on("data", function (chunk) {
    var r = lerQuadros(Buffer.concat([resto, chunk])); resto = r.resto;
    if (r.erro) return encerra();
    r.msgs.forEach(function (m) {
      if (m.op === 8) return encerra();
      if (m.op === 9) { if (!fechado) socket.write(quadro(10, m.dados)); return; }
      if (m.op !== 1 || tcp) return;
      var j; try { j = JSON.parse(m.dados.toString("utf8")); } catch (e) { return texto({st: "erro", msg: "pedido inválido"}); }
      var porta = Number(j.porta);
      if (j.tipo !== "tcp" || !ipInterno(j.ip) || !(porta >= 1 && porta <= 65535)) return texto({st: "erro", msg: "só é permitido ligar em IP de rede interna (10.x, 172.16-31.x, 192.168.x) e porta de 1 a 65535"});
      console.log("[" + agora() + "] ligando em " + j.ip + ":" + porta);
      tcp = net.connect({host: j.ip, port: porta});
      tcp.setNoDelay(true); tcp.setKeepAlive(true, 3000); tcp.setTimeout(5000);
      tcp.on("connect", function () { tcp.setTimeout(0); console.log("[" + agora() + "] conectado ao indicador " + j.ip + ":" + porta); texto({st: "ok"}); });
      tcp.on("timeout", function () { tcp.destroy(new Error("o indicador não respondeu (tempo esgotado)")); });
      tcp.on("data", function (d) { if (!fechado) socket.write(quadro(2, d)); });
      tcp.on("error", function (e) { console.log("[" + agora() + "] indicador: " + e.message); texto({st: "erro", msg: "indicador " + j.ip + ":" + porta + ": " + e.message}); });
      tcp.on("close", function () { encerra(); });
    });
  });
});
servidor.on("error", function (e) { console.error(e.code === "EADDRINUSE" ? "A porta " + PORTA + " já está em uso (a ponte já está aberta?). Use --porta para outra." : e.message); process.exit(e.code === "EADDRINUSE" ? 2 : 1); });
servidor.listen(PORTA, "127.0.0.1", function () {
  console.log("Ponte da balança DockPort ativa em ws://127.0.0.1:" + PORTA + "  (feche esta janela para parar)");
  console.log("Sites liberados: " + ORIGENS.concat(["localhost"]).join(", "));
});
