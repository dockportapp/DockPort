#!/usr/bin/env node
/* SIMULADOR DE INDICADOR (tools/simulador-balanca.js)
   Faz de conta que é o indicador Toledo: escuta uma porta TCP e transmite quadros no mesmo formato do SISPLAN OFF.
   Serve para testar/treinar a leitura automática sem balança de verdade (aponte a conexão do DockPort para 127.0.0.1:9000 pela ponte).

       node simulador-balanca.js [--porta 9000]
   Digite um peso (ex.: 14390) + Enter para "colocar o caminhão"; "0" esvazia; "m 18000" simula peso em movimento (não estabiliza). */
"use strict";
var net = require("net"), readline = require("readline");
var PORTA = 9000; var a = process.argv.slice(2); for (var i = 0; i < a.length; i++) if (a[i] === "--porta") PORTA = parseInt(a[++i], 10) || 9000;
var peso = 0, mov = false;
function pad(n) { return String(Math.max(0, Math.round(n))).padStart(6, "0"); }
function quadro() { return Buffer.from("\x02" + ")" + (mov ? "x" : "p") + "`" + pad(peso) + pad(0) + "\r,", "latin1"); }
var clientes = [];
net.createServer(function (s) { clientes.push(s); s.on("close", function () { clientes = clientes.filter(function (c) { return c !== s; }); }); s.on("error", function () {}); }).listen(PORTA, "127.0.0.1", function () {
  console.log("Indicador simulado em 127.0.0.1:" + PORTA + ". Digite o peso em kg (ex.: 14390), 0 para esvaziar, \"m 18000\" para peso em movimento.");
});
setInterval(function () { var q = quadro(); clientes.forEach(function (c) { try { c.write(q); } catch (e) {} }); }, 100);
readline.createInterface({input: process.stdin}).on("line", function (l) {
  var m = /^\s*(m\s+)?(\d{1,6})\s*$/i.exec(l); if (!m) return console.log("Use: 14390 | 0 | m 18000");
  peso = +m[2]; mov = !!m[1]; console.log("Peso agora: " + peso + " kg" + (mov ? " (em movimento)" : ""));
});
