#!/usr/bin/env node
/* Testes do leitor da balança (sem balança de verdade): node tools/testes-balanca.js */
"use strict";
var assert = require("assert"), B = require("../js/balanca-leitor.js");
var ok = 0; function t(nome, fn) { return Promise.resolve().then(fn).then(function () { ok++; console.log("  ok  " + nome); }, function (e) { console.error("FALHOU  " + nome + "\n", e); process.exitCode = 1; }); }
function pad(n) { return String(n).padStart(6, "0"); }
function quadro(peso, mov) { return "\x02)" + (mov ? "x" : "p") + "`" + pad(peso) + pad(0) + "\r,"; }
function bytes(s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function espera(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/* porta serial falsa: só "fala" quando aberta com a velocidade/formato certos; senão manda lixo (como um indicador mal configurado) */
function portaFalsa(certa, info) {
  var p = {abertaCom: null, fechada: 0, getInfo: function () { return info || {usbVendorId: 0x067b, usbProductId: 0x2303}; }};
  p.open = function (o) { if (p.abertaCom) return Promise.reject(new Error("InvalidStateError")); p.abertaCom = o; p.readable = {getReader: function () { return leitor(o); }}; return Promise.resolve(); };
  p.close = function () { p.abertaCom = null; p.fechada++; return Promise.resolve(); };
  var peso = {v: 14390, mov: false}; p.peso = peso;
  function leitor(o) {
    var cancelado = false, bom = o.baudRate === certa.baud && o.dataBits === certa.dataBits && o.parity === certa.parity, resolve = null;
    return {
      read: function () {
        if (cancelado) return Promise.resolve({done: true, value: undefined});
        return new Promise(function (res) {
          resolve = res;
          setTimeout(function () { if (cancelado) return res({done: true, value: undefined}); res({done: false, value: bytes(bom ? quadro(peso.v, peso.mov).repeat(2) : "\xff\x00\x1b\x7f\xe0\x80\xfe")}); }, 15);
        });
      },
      cancel: function () { cancelado = true; if (resolve) resolve({done: true, value: undefined}); return Promise.resolve(); },
      releaseLock: function () {}
    };
  }
  return p;
}
function serialFalso(portas) { var l = {}; return {getPorts: function () { return Promise.resolve(portas); }, addEventListener: function () {}, removeEventListener: function () {}}; }

(async function () {
  console.log("Leitor da balança");
  await t("extrai quadros e deixa o pedaço incompleto no resto", function () {
    var r = B.extrairQuadros(quadro(14390) + quadro(14390) + ")p`0143");
    assert.equal(r.quadros.length, 2); assert.equal(r.quadros[0].a, 14390); assert.ok(/\)p`0143$/.test(r.resto) && r.resto.length < 12);
  });
  await t("interpreta bits de status (movimento, negativo, sobrecarga) e a escolha do bloco do peso", function () {
    var q = B.extrairQuadros("\x02)x`" + pad(500) + pad(120) + "\r,").quadros[0];
    var r = B.interpretar(q, {campoPeso: "primeiro"}); assert.equal(r.peso, 500); assert.equal(r.tara, 120); assert.equal(r.movimento, true);
    assert.equal(B.interpretar(q, {campoPeso: "segundo"}).peso, 120);
    assert.equal(B.interpretar(B.extrairQuadros("\x02)t`000100000000\r,").quadros[0], {}).sobrecarga, true);
  });
  await t("lixo não é confundido com balança; 3 quadros bons, sim", function () {
    assert.equal(B.pareceBalanca("\xff\x00\x1b\x7f\xe0\x80\xfe".repeat(50)), false);
    assert.equal(B.pareceBalanca(quadro(100) + quadro(100)), false);
    assert.equal(B.pareceBalanca(quadro(100) + quadro(100) + quadro(100)), true);
  });
  await t("candidatos: o último que funcionou vem primeiro, e sem repetir", function () {
    var c = B.candidatos({baud: "auto", formato: "auto"}, {baud: 19200, formato: "7E1"});
    assert.deepEqual(c[0], {baud: 19200, formato: "7E1"}); assert.equal(c.filter(function (x) { return x.baud === 19200 && x.formato === "7E1"; }).length, 1);
    assert.equal(B.candidatos({baud: 4800, formato: "8N1"}, null).length, 1);
  });
  await t("estabilidade: só estável com N quadros iguais e sem movimento; peso em movimento nunca estabiliza", async function () {
    var amostras = [], l = new B.Leitor({opcoes: {quadrosIguais: 4}, onDados: function (a) { amostras.push(a); }, _serial: serialFalso([])});
    l._ultimoQuadroEm = Date.now();
    l._receberTexto(quadro(14000) + quadro(14390)); assert.equal(amostras.pop().estavel, false);
    for (var i = 0; i < 2; i++) l._receberTexto(quadro(14390)); assert.equal(amostras.pop().estavel, false);
    l._receberTexto(quadro(14390)); var a = amostras.pop(); assert.equal(a.estavel, true); assert.equal(a.peso, 14390);
    for (i = 0; i < 6; i++) l._receberTexto(quadro(14390, true)); assert.equal(amostras.pop().estavel, false);
    l._receberTexto("\x02)q`" + pad(999999) + pad(0) + "\r,"); a = amostras.pop(); assert.equal(a.valido, false); assert.equal(a.estavel, false);   /* acima da capacidade plausível */
  });
  await t("quadro cortado ao meio entre dois pacotes é montado", function () {
    var amostras = [], l = new B.Leitor({onDados: function (a) { amostras.push(a); }, _serial: serialFalso([])});
    var q = quadro(2500); l._receberTexto(q.slice(0, 7)); assert.equal(amostras.length, 0); l._receberTexto(q.slice(7) + quadro(2500)); assert.equal(amostras[amostras.length - 1].peso, 2500);
  });
  await t("serial: acha sozinho a velocidade/formato certos (19200 7E1), lê pesos e fecha a porta ao parar", async function () {
    var porta = portaFalsa({baud: 19200, dataBits: 7, parity: "even"}), estados = [], dados = [], achou = null;
    var l = new B.Leitor({transporte: "serial", opcoes: {probeMs: 120, silencioMs: 60, quadrosIguais: 3}, _serial: serialFalso([porta]),
      onStatus: function (s) { estados.push(s.estado); }, onDados: function (a) { dados.push(a); }, onSerialDetectada: function (i) { achou = i; }});
    l.iniciar();
    for (var i = 0; i < 400 && !(dados.length && dados[dados.length - 1].estavel); i++) await espera(25);
    assert.ok(dados.length, "nenhum peso lido (estado " + l.estado + ")");
    assert.equal(porta.abertaCom.baudRate, 19200); assert.equal(porta.abertaCom.dataBits, 7); assert.equal(porta.abertaCom.parity, "even");
    assert.ok(achou && achou.baud === 19200 && achou.formato === "7E1" && achou.vid === 0x067b, "porta/velocidade detectadas não foram devolvidas");
    assert.equal(dados[dados.length - 1].peso, 14390); assert.equal(dados[dados.length - 1].estavel, true); assert.ok(estados.indexOf("ok") >= 0);
    l.parar(); await espera(80); assert.equal(porta.abertaCom, null, "a porta continuou aberta");
    l.descartar();
  });
  await t("serial: usa a combinação guardada na 2ª vez (abre uma vez só)", async function () {
    var porta = portaFalsa({baud: 19200, dataBits: 7, parity: "even"}), aberturas = 0, abre = porta.open;
    porta.open = function (o) { aberturas++; return abre(o); };
    var dados = [], l = new B.Leitor({transporte: "serial", serial: {baud: "auto", formato: "auto", ultimo: {baud: 19200, formato: "7E1", vid: 0x067b, pid: 0x2303}}, opcoes: {probeMs: 120, silencioMs: 60}, _serial: serialFalso([porta]), onDados: function (a) { dados.push(a); }});
    l.iniciar(); for (var i = 0; i < 100 && !dados.length; i++) await espera(20);
    assert.ok(dados.length); assert.equal(aberturas, 1); l.descartar();
  });
  await t("serial: sem porta liberada → erro claro; sem Web Serial → erro claro", async function () {
    var msgs = [], l = new B.Leitor({transporte: "serial", _serial: serialFalso([]), onStatus: function (s) { msgs.push(s); }}); l.iniciar(); await espera(50);
    assert.ok(msgs.some(function (s) { return s.estado === "erro" && /Selecionar porta/.test(s.msg); })); l.descartar();
    var m2 = [], l2 = new B.Leitor({transporte: "serial", _serial: null, onStatus: function (s) { m2.push(s); }}); l2._ser = null; l2.iniciar(); await espera(30);
    assert.ok(m2.some(function (s) { return s.estado === "erro" && /Chrome ou o Edge/.test(s.msg); })); l2.descartar();
  });
  await t("serial: porta desconectada no meio da leitura → erro 'aguardando o adaptador' e volta sozinha", async function () {
    var porta = portaFalsa({baud: 9600, dataBits: 8, parity: "none"}), dados = [], estados = [];
    var l = new B.Leitor({transporte: "serial", opcoes: {probeMs: 120, silencioMs: 60, reconectarMs: 80}, _serial: serialFalso([porta]), onDados: function (a) { dados.push(a); }, onStatus: function (s) { estados.push(s); }});
    l.iniciar(); for (var i = 0; i < 100 && !dados.length; i++) await espera(20); assert.ok(dados.length);
    var rd = l._reader; var leituraAntiga = rd.read; var n = 0;   /* a partir daqui a leitura falha, como um USB arrancado */
    rd.read = function () { n++; return Promise.reject(new Error("The device has been lost.")); };
    for (i = 0; i < 100 && !estados.some(function (s) { return s.estado === "erro"; }); i++) await espera(20);
    assert.ok(estados.some(function (s) { return s.estado === "erro" && /device has been lost/.test(s.msg); }), "não acusou o erro");
    var antes = dados.length; for (i = 0; i < 150 && dados.length === antes; i++) await espera(20); assert.ok(dados.length > antes, "não voltou a ler depois do erro");
    l.descartar();
  });
  console.log("\n" + ok + " testes ok" + (process.exitCode ? " — HÁ FALHAS" : ""));
})();
