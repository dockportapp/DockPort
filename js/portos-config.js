/* =====================================================================
   PORTOS DO SISTEMA — é aqui que se cadastra cada porto.
   Hoje só o Porto do Recife (id "a") está em uso. O bloco "b" é um MODELO desligado (ativo: false),
   guardado para o dia de criar um segundo porto (passo a passo no README).
   Cada porto tem a SUA planilha e o SEU Apps Script: os dados e os usuários
   de um porto nunca se misturam com os do outro.
   Para ligar um porto: preencha api (URL do Apps Script, terminada em /exec) e troque ativo para true.
   ativo = true/false. Porto desligado não aparece na lista do login e o seu link volta para o porto padrão.
   id   = código interno (a, b...): NÃO muda nunca, os dados do aparelho e da planilha dependem dele.
   slug = o nome que aparece no endereço do site (?porto=recife). Só letras minúsculas, números, - e _.
          Escolha um nome curto e fixo: se mudar o slug, os links já divulgados deixam de apontar para ele
          (os links antigos com ?porto=a continuam abrindo o porto certo e o endereço é corrigido sozinho).
   cores = (opcional) cores iniciais do porto, antes de o administrador escolher as suas em Configurações:
          cores: {principal: "#1F5A94", destaque: "#8DB4D3"}. Sem esta linha, vale o azul original do DockPort.
   ===================================================================== */
var PORTOS_SISTEMA = {
  a: {
    id: "a", slug: "recife", sigla: "A", ativo: true, nome: "Porto do Recife S.A.",   /* nome de partida; o administrador altera em Configurações */
    logoPadrao: "assets/logo/logo.png",
    sheetId: "18vmDSZnUBPpipbPieAi2Yhd0MKxVnV4hh362W7nPuq8",
    api: "https://script.google.com/macros/s/AKfycby_VvHYJ5asfHmQl6Hy_ddD90TXkhn7aq74Q-1kHbYInf8ZtIvcYvlNNvpWHaOBzuEJxg/exec",
    endereco: "Praça Comunidade Luso-Brasileira, 70, Bairro do Recife, Recife/PE — CEP: 50030-280",
    telefones: "(81) 3183-1919",
    setor: "COOPE — Coordenadoria de Operações do Porto do Recife",
    emails: "operacoes@portodorecife.pe.gov.br",
    responsavel: {nome: "Pedro Guarines", cargo: "Coordenador de Operações", email: "pedro.guarines@portodorecife.pe.gov.br", telefone: ""},
    extras: ["MARINA"],                            /* locais que não são berço, para o campo Berço da embarcação */
    bercos: ["00-TA", "1", "2", "3", "4", "5", "6", "7", "8", "9"]   /* berços de fábrica (filhos de um cais); valem até o desenho do Mapa do porto trazer os dele. O cais de cada berço vem de Cadastros > Cais */
  },
  b: {
    id: "b", slug: "porto-b", sigla: "B", ativo: false, nome: "Porto B",   /* MODELO desligado */
    logoPadrao: "assets/logo/logo.png",   /* troque pelo logo do porto, ex.: assets/logo/logo-b.png */
    sheetId: "",   /* ← ID da planilha do Porto B (bd_dockport_porto_B.xlsx importada no Google Planilhas) */
    api: "https://script.google.com/macros/s/AKfycbxaFBiDwXPxspq8Vv0_0waAy-jDDlhR2TDZPmuqTWSVBvZ0nwg9E5aNkRl915UoJcdb/exec",
    endereco: "Av. do Cais, 200 — Porto B — CEP: 00000-000",
    telefones: "(00) 0000-0000",
    setor: "Coordenadoria de Operações do Porto B",
    emails: "operacoes.b@dockport.example",
    responsavel: {nome: "Responsável Demo B", cargo: "Coordenador de Operações", email: "responsavel.b@dockport.example", telefone: ""},
    extras: [],
    bercos: ["1", "2", "3", "4"]                  /* ← ajuste aos berços reais do Porto B (cada berço pertence a um cais, em Cadastros > Cais) */
  }
};
var PORTO_PADRAO = "a";
/* Portos em uso (ativo diferente de false). Só eles aparecem no login e respondem pelo endereço. */
function PORTOS_ATIVOS(){ return Object.keys(PORTOS_SISTEMA).filter(function(k){ return PORTOS_SISTEMA[k].ativo !== false; }); }
function portoAtivo(k){ return !!(k && Object.prototype.hasOwnProperty.call(PORTOS_SISTEMA, k) && PORTOS_SISTEMA[k].ativo !== false); }
/* Endereço → porto: vale o slug de cada porto e, para os links antigos, o código interno (?porto=a). */
var PORTO_POR_ENDERECO = {};
Object.keys(PORTOS_SISTEMA).forEach(function(k){
  var p = PORTOS_SISTEMA[k];
  p.slug = String(p.slug || p.id).toLowerCase().replace(/[^a-z0-9_-]/g, "") || p.id;
});
PORTOS_ATIVOS().forEach(function(k){ PORTO_POR_ENDERECO[PORTOS_SISTEMA[k].slug] = k; });
PORTOS_ATIVOS().forEach(function(k){ if(!Object.prototype.hasOwnProperty.call(PORTO_POR_ENDERECO, k)) PORTO_POR_ENDERECO[k] = k; });
Object.keys(PORTOS_SISTEMA).forEach(function(k){   /* nome que o administrador deu ao porto em Configurações, guardado neste aparelho: a lista de portos do login mostra o nome certo mesmo antes de o servidor responder */
  try{ var n = localStorage.getItem("dp_nome_" + k); if(n) PORTOS_SISTEMA[k].nome = n; }catch(e){}
});
Object.keys(PORTOS_SISTEMA).forEach(function(k){ PORTOS_SISTEMA[k].logo = PORTOS_SISTEMA[k].logoPadrao; });   /* cada porto abre com o seu logo; o logotipo enviado em Configurações (js/config.js) passa na frente */

/* Qual porto está valendo: ?porto=recife na URL > último da sessão > último usado > padrão. */
var PORTO = (function(){
  var id = "", cru = "";
  try{ cru = ((/[?&]porto=([a-z0-9_-]+)/i.exec(location.search) || [])[1] || "").toLowerCase(); }catch(e){}
  if(Object.prototype.hasOwnProperty.call(PORTO_POR_ENDERECO, cru)) id = PORTO_POR_ENDERECO[cru];
  if(!portoAtivo(id)){ try{ id = sessionStorage.getItem("dp_porto") || ""; }catch(e){} }
  if(!portoAtivo(id)){ try{ id = localStorage.getItem("dp_porto_ult") || ""; }catch(e){} }
  if(!portoAtivo(id)) id = PORTO_PADRAO;
  try{ sessionStorage.setItem("dp_porto", id); localStorage.setItem("dp_porto_ult", id); }catch(e){}
  try{   /* o porto que está aberto fica sempre escrito no endereço pelo slug (?porto=recife): recarregar, voltar ou abrir o login nunca troca de porto, e links antigos (?porto=a) são corrigidos */
    var slug = PORTOS_SISTEMA[id].slug, q = location.search, achou = /[?&]porto=([a-z0-9_-]*)/i.exec(q);
    if(!achou || achou[1].toLowerCase() !== slug){
      var nq = achou ? q.replace(/([?&]porto=)[a-z0-9_-]*/i, "$1" + slug) : (q ? q + "&" : "?") + "porto=" + slug;
      history.replaceState(null, "", location.pathname + nq + location.hash);
    }
  }catch(e){}
  return PORTOS_SISTEMA[id];
})();

/* Troca os textos fixos do HTML pelo nome do porto (data-pt-t, data-pt-aria, data-pt-alt). Roda de novo quando a configuração muda. */
function PORTO_TEXTOS(){
  function tpl(s){ return String(s).replace(/\{nome\}/g, PORTO.nome); }
  [["data-pt-t", function(el, v){ el.textContent = v; }],
   ["data-pt-aria", function(el, v){ el.setAttribute("aria-label", v); }],
   ["data-pt-alt", function(el, v){ el.setAttribute("alt", v); }]].forEach(function(p){
    Array.prototype.forEach.call(document.querySelectorAll("[" + p[0] + "]"), function(el){ p[1](el, tpl(el.getAttribute(p[0]))); });
  });
  document.title = "DockPort · Operações Portuárias · " + PORTO.nome;
}
PORTO_TEXTOS();
