'use strict';
/* Banco de dados local: um arquivo JSON em dados/banco.json, com backup diário. */
const fs = require('fs'), path = require('path');
const PASTA = process.env.DOCKPORT_DADOS || path.join(__dirname, 'dados');
const ARQ = path.join(PASTA, 'banco.json');

const paraTexto = db => JSON.stringify(db, function (k, v) {
  return this[k] instanceof Date ? { $d: this[k].getTime() } : v;
});
const deTexto = t => JSON.parse(t, (k, v) => v && typeof v === 'object' && '$d' in v ? new Date(v.$d) : v);

function ler() {
  if (!fs.existsSync(ARQ)) throw new Error('Não achei ' + ARQ + '. Rode antes: node importar.js planilha.xlsx');
  return deTexto(fs.readFileSync(ARQ, 'utf8'));
}
/* grava num arquivo temporário e só então troca: se faltar energia no meio, o banco antigo continua inteiro */
function gravar(db) {
  fs.mkdirSync(PASTA, { recursive: true });
  const tmp = ARQ + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeFileSync(fd, paraTexto(db)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, ARQ);
}
function copiar(pasta, nome) {
  fs.mkdirSync(pasta, { recursive: true });
  fs.copyFileSync(ARQ, path.join(pasta, nome));
  const velhos = fs.readdirSync(pasta).filter(f => /^banco-\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
  velhos.slice(0, -30).forEach(f => fs.unlinkSync(path.join(pasta, f)));
}
/* um arquivo por dia, atualizado; guarda os 30 últimos dias. pastaRede é opcional (config.json). */
function backup() {
  if (!fs.existsSync(ARQ)) return;
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const nome = `banco-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
  copiar(path.join(PASTA, 'backups'), nome);
  try {
    const cfg = path.join(__dirname, 'config.json');
    const rede = fs.existsSync(cfg) && JSON.parse(fs.readFileSync(cfg, 'utf8').replace(/^\uFEFF/, '')).pastaBackup;
    if (rede) copiar(rede, nome);
  } catch (e) { console.log('AVISO: não consegui copiar o backup para a pasta de rede: ' + e.message); }
}
module.exports = { PASTA, ARQ, ler, gravar, backup };
