'use strict';
/* Uso (com o DockPort FECHADO):  node redefinir-senha.js            (lista os usuários)
                                  node redefinir-senha.js usuario novasenha */
const net = require('net'), nucleo = require('./nucleo'), banco = require('./banco');
const [, , login, senha] = process.argv;
const PORTA = +process.env.DOCKPORT_PORTA || 8080;

function fazer() {
  const app = nucleo.abrir();
  const aba = app.db().abas.find(a => a.nome === 'USUARIOS');
  if (!login) return aba.linhas.slice(1).filter(l => l[0]).forEach(l => console.log(l[0] + '  -  ' + l[1]));
  const lin = aba.linhas.find((l, i) => i && String(l[0]).trim().toLowerCase() === login.toLowerCase());
  if (!lin) return console.log('Usuário não encontrado.');
  if (!senha || senha.length < 6) return console.log('A senha precisa ter pelo menos 6 caracteres.');
  banco.backup();
  app.executar(g => { lin[7] = g.novoHash(senha); app.marcar(); });
  console.log('Senha redefinida para ' + lin[1] + '.');
}
const s = net.connect(PORTA, '127.0.0.1');
s.on('connect', () => { s.destroy(); console.log('Feche o DockPort antes de redefinir a senha.'); });
s.on('error', fazer);
