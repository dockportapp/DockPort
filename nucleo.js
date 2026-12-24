'use strict';
/* Carrega o apps-script/Code.gs e o executa sobre o banco local. */
const fs = require('fs'), path = require('path');
const banco = require('./banco'), google = require('./google-local');

const codigo = fs.readFileSync(path.join(__dirname, 'apps-script', 'Code.gs'), 'utf8');
const nomes = Object.keys(google({ abas: [], props: {} }, () => { }));
const fabrica = new Function(...nomes, codigo + '\nreturn {doGet: doGet, doPost: doPost, novoHash: novoHash_};');

function abrir() {
  let db = banco.ler(), sujo = false;
  const marcar = () => { sujo = true; };
  /* como no Google, cada pedido começa com as variáveis globais do Code.gs zeradas */
  const executar = fn => {
    if (!db) db = banco.ler();
    const servicos = google(db, marcar);
    try {
      const r = fn(fabrica(...nomes.map(n => servicos[n])));
      if (sujo) { banco.gravar(db); sujo = false; banco.backup(); }
      return r;
    } catch (e) {
      if (sujo) { db = null; sujo = false; }   /* não gravou: descarta da memória o que ficou pela metade */
      throw e;
    }
  };
  return { executar, db: () => db, marcar, recarregar: () => { db = banco.ler(); sujo = false; } };
}
module.exports = { abrir };
