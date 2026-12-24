'use strict';
/* Banco de dados local: um arquivo JSON em dados/banco.json, com backup diário. */
const fs = require('fs'), path = require('path'), os = require('os');
/* config.json (opcional): {"pastaDados": "...", "pastaBackup": "..."}. Sem ele, o banco fica em dados/ ao lado do programa. */
const CONFIG = path.join(__dirname, 'config.json');
function config() {
  if (!fs.existsSync(CONFIG)) return {};
  return JSON.parse(fs.readFileSync(CONFIG, 'utf8').replace(/^\uFEFF/, ''));
}
const PADRAO = path.join(__dirname, 'dados');
let PASTA = process.env.DOCKPORT_DADOS || config().pastaDados || PADRAO;
const arq = () => path.join(PASTA, 'banco.json');

/* trava: impede que dois computadores usem o mesmo banco ao mesmo tempo */
const VALIDADE = 120000;
let travada = null, relogio = null;
function marcarTrava(pasta) { fs.writeFileSync(path.join(pasta, 'em-uso.lock'), os.hostname()); }
function dono(pasta) {
  try {
    const f = path.join(pasta, 'em-uso.lock');
    if (Date.now() - fs.statSync(f).mtimeMs > VALIDADE) return null;
    const h = fs.readFileSync(f, 'utf8').trim();
    return h && h !== os.hostname() ? h : null;
  } catch (e) { return null; }
}
function travar(pasta = PASTA) {
  const outro = dono(pasta);
  if (outro) throw new Error('O banco em ' + pasta + ' está em uso pelo computador ' + outro + '. Feche o DockPort lá (ou aguarde 2 minutos) e tente de novo.');
  marcarTrava(pasta);
  travada = pasta;
  if (!relogio) relogio = setInterval(() => { try { if (!dono(travada)) marcarTrava(travada); } catch (e) { } }, 30000).unref();
}
/* muda o banco de pasta. Se o destino já tem um banco, passa a usá-lo; senão, copia o atual. O antigo não é apagado. */
function mudarPasta(nova, pastaBackup) {
  if (process.env.DOCKPORT_DADOS) throw new Error('A pasta está fixada pela variável DOCKPORT_DADOS.');
  nova = path.resolve(nova);
  const jaExistia = fs.existsSync(path.join(nova, 'banco.json'));
  if (nova !== path.resolve(PASTA)) {
    fs.mkdirSync(nova, { recursive: true });
    const outro = dono(nova);
    if (outro) throw new Error('Esse banco está em uso pelo computador ' + outro + '.');
    if (jaExistia) deTexto(fs.readFileSync(path.join(nova, 'banco.json'), 'utf8'));   /* confere se abre */
    else fs.copyFileSync(arq(), path.join(nova, 'banco.json'));
  }
  if (pastaBackup) fs.mkdirSync(pastaBackup, { recursive: true });
  const cfg = config();
  cfg.pastaDados = nova; cfg.pastaBackup = pastaBackup || undefined;
  fs.writeFileSync(CONFIG, JSON.stringify(cfg, null, 2));
  if (nova !== path.resolve(PASTA)) {
    travar(nova);
    try { fs.unlinkSync(path.join(PASTA, 'em-uso.lock')); } catch (e) { }
    PASTA = nova;
  }
  return jaExistia;
}

const paraTexto = db => JSON.stringify(db, function (k, v) {
  return this[k] instanceof Date ? { $d: this[k].getTime() } : v;
});
const deTexto = t => JSON.parse(t, (k, v) => v && typeof v === 'object' && '$d' in v ? new Date(v.$d) : v);

function ler() {
  if (!fs.existsSync(arq())) throw new Error('Não achei ' + arq() + '. Confira a pasta do banco (config.json) ou rode: node importar.js planilha.xlsx');
  return deTexto(fs.readFileSync(arq(), 'utf8'));
}
/* grava num arquivo temporário e só então troca: se faltar energia no meio, o banco antigo continua inteiro */
function gravar(db) {
  fs.mkdirSync(PASTA, { recursive: true });
  const tmp = arq() + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeFileSync(fd, paraTexto(db)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, arq());
}
function copiar(pasta, nome) {
  fs.mkdirSync(pasta, { recursive: true });
  fs.copyFileSync(arq(), path.join(pasta, nome));
  const velhos = fs.readdirSync(pasta).filter(f => /^banco-\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
  velhos.slice(0, -30).forEach(f => fs.unlinkSync(path.join(pasta, f)));
}
/* um arquivo por dia, atualizado; guarda os 30 últimos dias. pastaRede é opcional (config.json). */
function backup() {
  if (!fs.existsSync(arq())) return;
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const nome = `banco-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
  copiar(path.join(PASTA, 'backups'), nome);
  try {
    const rede = config().pastaBackup;
    if (rede) copiar(rede, nome);
  } catch (e) { console.log('AVISO: não consegui copiar o backup para a pasta de rede: ' + e.message); }
}
module.exports = { get PASTA() { return PASTA; }, get ARQ() { return arq(); }, config, ler, gravar, backup, travar, mudarPasta };
