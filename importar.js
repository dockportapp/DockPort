'use strict';
/* Uso (com o DockPort FECHADO):  node importar.js caminho\da\planilha.xlsx
   Converte a planilha baixada do Google em dados/banco.json. O banco anterior é guardado antes. */
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const banco = require('./banco');

function zip(buf) {
  let f = buf.length - 22;
  while (f >= 0 && buf.readUInt32LE(f) !== 0x06054b50) f--;
  if (f < 0) throw new Error('Este arquivo não é um .xlsx válido.');
  let p = buf.readUInt32LE(f + 16);
  const n = buf.readUInt16LE(f + 10), itens = {};
  for (let i = 0; i < n; i++) {
    const met = buf.readUInt16LE(p + 10), tam = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), local = buf.readUInt32LE(p + 42);
    itens[buf.toString('utf8', p + 46, p + 46 + nl)] = { met, tam, local };
    p += 46 + nl + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return nome => {
    const x = itens[nome]; if (!x) return '';
    const ini = x.local + 30 + buf.readUInt16LE(x.local + 26) + buf.readUInt16LE(x.local + 28);
    const d = buf.subarray(ini, ini + x.tam);
    return (x.met === 8 ? zlib.inflateRawSync(d) : d).toString('utf8');
  };
}
const xml = s => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => e[0] === '#'
  ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1))
  : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()]).replace(/_x([0-9A-Fa-f]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
const textos = s => xml([...s.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => m[1]).join(''));
const attr = (s, n) => { const m = new RegExp('(?:^|\\s)' + n + '="([^"]*)"').exec(s); return m ? xml(m[1]) : ''; };
const coluna = ref => [...ref.replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

function lerXlsx(arquivo) {
  const abrir = zip(fs.readFileSync(arquivo));
  const comuns = [...abrir('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(m => textos(m[1] || ''));
  const estilos = abrir('xl/styles.xml'), formatos = {};
  for (const m of estilos.matchAll(/<numFmt\s([^>]*?)\/>/g)) formatos[attr(m[1], 'numFmtId')] = attr(m[1], 'formatCode');
  const xfs = (/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(estilos) || [, ''])[1];
  const ehData = [...xfs.matchAll(/<xf\s([^>]*?)\/?>/g)].map(m => {
    const id = +attr(m[1], 'numFmtId');
    return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dyhms]/i.test((formatos[id] || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''));
  });
  const rels = {};
  for (const m of abrir('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s([^>]*?)\/>/g)) rels[attr(m[1], 'Id')] = attr(m[1], 'Target').replace(/^\/?(xl\/)?/, 'xl/');
  return [...abrir('xl/workbook.xml').matchAll(/<sheet\s([^>]*?)\/>/g)].map(m => {
    const linhas = [];
    for (const r of abrir(rels[attr(m[1], 'r:id')]).matchAll(/<row\s([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const n = +attr(r[1], 'r') - 1, lin = [];
      for (const c of (r[2] || '').matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const t = attr(c[1], 't'), corpo = c[2] || '', bruto = (/<v>([\s\S]*?)<\/v>/.exec(corpo) || [])[1];
        let v = '';
        if (t === 'inlineStr') v = textos(corpo);
        else if (bruto === undefined || t === 'e') v = '';
        else if (t === 's') v = comuns[+bruto];
        else if (t === 'str') v = xml(bruto);
        else if (t === 'b') v = bruto === '1';
        else if (ehData[+attr(c[1], 's')]) v = new Date(Math.round((+bruto - 25569) * 86400) * 1000 + 3 * 3600000);   /* hora de Brasília */
        else v = +bruto;
        const j = coluna(attr(c[1], 'r'));
        while (lin.length < j) lin.push('');
        lin[j] = v;
      }
      while (lin.length && lin[lin.length - 1] === '') lin.pop();
      while (linhas.length < n) linhas.push([]);
      linhas[n] = lin;
    }
    while (linhas.length && !linhas[linhas.length - 1].length) linhas.pop();
    return { nome: attr(m[1], 'name'), linhas };
  });
}

const arquivo = process.argv[2];
if (!arquivo) { console.log('Uso: node importar.js caminho\\da\\planilha.xlsx'); process.exit(1); }
const abas = lerXlsx(arquivo);
if (!abas.some(a => a.nome === 'BANCO') || !abas.some(a => a.nome === 'USUARIOS')) throw new Error('A planilha precisa ter as abas BANCO e USUARIOS.');
if (fs.existsSync(banco.ARQ)) {
  const copia = path.join(banco.PASTA, 'antes-da-importacao-' + Date.now() + '.json');
  fs.copyFileSync(banco.ARQ, copia); console.log('Banco anterior guardado em ' + copia);
}
banco.gravar({ abas, props: {} });
abas.forEach(a => console.log(a.nome.padEnd(24) + Math.max(0, a.linhas.length - 1) + ' linhas'));
console.log('\nImportação concluída.');
