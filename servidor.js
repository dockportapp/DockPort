'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const banco = require('./banco'), nucleo = require('./nucleo');

const PORTA = +process.env.DOCKPORT_PORTA || 8080;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const PUBLICO = /^(index\.html|(js|css|assets|data)\/.+)$/;   /* nada fora disto é entregue (a pasta dados/ nunca) */

try { banco.travar(); } catch (e) { console.error(e.code === 'ENOENT' ? 'Não consegui abrir a pasta do banco: ' + banco.PASTA : e.message); process.exit(1); }
banco.backup();
const app = nucleo.abrir();

function responder(req, res, status, tipo, corpo) {
  const h = { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (/gzip/.test(req.headers['accept-encoding'] || '') && !/^image/.test(tipo)) { corpo = zlib.gzipSync(corpo, { level: 1 }); h['Content-Encoding'] = 'gzip'; }
  res.writeHead(status, h); res.end(corpo);
}
const falha = e => JSON.stringify({ ok: false, erro: String(e.message || e) });

/* só administrador vê ou muda a pasta do banco: usuário e senha são conferidos pelo próprio Code.gs */
function configurar(b) {
  const chamar = x => JSON.parse(app.executar(g => g.doPost({ postData: { contents: JSON.stringify(x) } })).texto);
  const login = chamar({ acao: 'login', usuario: b.usuario, senha: b.senha });
  if (!login.ok) throw new Error(login.erro);
  chamar({ acao: 'sair', token: login.token });
  if (!login.admin) throw new Error('Só o administrador pode mudar a configuração.');
  let aviso = '';
  if (b.salvar) {
    const nova = String(b.pastaDados || '').trim(), copia = String(b.pastaBackup || '').trim();
    if (!path.isAbsolute(nova) || (copia && !path.isAbsolute(copia))) throw new Error('Escreva o caminho completo da pasta, por exemplo C:\\DockPort\\banco');
    const existia = banco.mudarPasta(nova, copia);
    app.recarregar(); banco.backup();
    aviso = existia ? 'Salvo. A pasta já tinha um banco, e é ele que está em uso agora.' : 'Salvo. O banco atual foi copiado para a nova pasta.';
  }
  return { ok: true, pastaDados: banco.PASTA, pastaBackup: banco.config().pastaBackup || '', aviso };
}

const servidor = http.createServer((req, res) => {
  const host = String(req.headers.host || '');
  if (host !== '127.0.0.1:' + PORTA && host !== 'localhost:' + PORTA) return responder(req, res, 403, 'text/plain', 'Acesso negado');
  const url = new URL(req.url, 'http://' + host);

  if (url.pathname === '/configuracao' && req.method === 'GET')
    return responder(req, res, 200, TIPOS['.html'], fs.readFileSync(path.join(__dirname, 'configuracao.html')));
  if (url.pathname === '/configuracao' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => { corpo += c; if (corpo.length > 10000) req.destroy(); });
    req.on('end', () => {
      try { responder(req, res, 200, TIPOS['.json'], JSON.stringify(configurar(JSON.parse(corpo)))); }
      catch (e) { console.error(e.message); responder(req, res, 200, TIPOS['.json'], falha(e)); }
    });
    return;
  }

  if (url.pathname === '/api' && req.method === 'GET') {
    try { const r = app.executar(g => g.doGet({ parameter: Object.fromEntries(url.searchParams) })); return responder(req, res, 200, TIPOS['.json'], r.texto); }
    catch (e) { console.error(e); return responder(req, res, 200, TIPOS['.json'], falha(e)); }
  }
  if (url.pathname === '/api' && req.method === 'POST') {
    const partes = []; let total = 0;
    req.on('data', c => { total += c.length; if (total > 30e6) req.destroy(); else partes.push(c); });
    req.on('end', () => {
      try {
        const corpo = Buffer.concat(partes).toString('utf8');
        let acao = ''; try { acao = JSON.parse(corpo).acao; } catch (e) { }
        if (acao === 'esqueci' || acao === 'redefinir') throw new Error('No modo local não há envio de e-mail. Peça ao administrador para redefinir sua senha.');
        responder(req, res, 200, TIPOS['.json'], app.executar(g => g.doPost({ postData: { contents: corpo } })).texto);
      } catch (e) { console.error(e); responder(req, res, 200, TIPOS['.json'], falha(e)); }
    });
    return;
  }

  let rel;
  try { rel = path.posix.normalize(decodeURIComponent(url.pathname)).replace(/^\/+/, '') || 'index.html'; } catch (e) { rel = ''; }
  if (!PUBLICO.test(rel) || rel.includes('\\') || rel.includes('..')) return responder(req, res, 404, 'text/plain', 'Não encontrado');
  fs.readFile(path.join(__dirname, rel), (erro, dados) => {
    if (erro) return responder(req, res, 404, 'text/plain', 'Não encontrado');
    /* as telas passam a falar com este servidor em vez do Google */
    if (rel === 'js/base.js') dados = dados.toString('utf8').replace(/api: "https:\/\/script\.google\.com\/[^"]*"/g, 'api: "/api"').replace(/sheetId: "[^"]*"/g, 'sheetId: ""');
    responder(req, res, 200, TIPOS[path.extname(rel).toLowerCase()] || 'application/octet-stream', dados);
  });
});
servidor.on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? 'A porta ' + PORTA + ' já está em uso. O DockPort (ou o teste.js) já está aberto em outra janela?' : e.message);
  process.exit(1);
});
/* 127.0.0.1: só este computador acessa; o firewall não precisa liberar nada */
servidor.listen(PORTA, '127.0.0.1', () => console.log('\nDockPort funcionando. Abra no navegador:  http://127.0.0.1:' + PORTA + '\nDeixe esta janela aberta enquanto usar.\n'));
