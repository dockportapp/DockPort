/* Países e bandeiras (origem: paises_bandeiras_svg.json). Cada linha: [código de 2 letras, código de 3 letras, país, nome da bandeira].
   O desenho da bandeira (SVG pequeno) vem do endereço abaixo + código de 2 letras (ex.: .../4x3/br.svg).
   Carrega ANTES do edit.js, tabela.js e app.js. */
var BANDEIRA_URL = "https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.3.2/flags/4x3/";
var PAISES = [
  ["af", "AFG", "Afeganistão", "afegã"],
  ["al", "ALB", "Albânia", "albanesa"],
  ["de", "DEU", "Alemanha", "alemã"],
  ["ad", "AND", "Andorra", "andorrana"],
  ["ao", "AGO", "Angola", "angolana"],
  ["ag", "ATG", "Antígua e Barbuda", "antiguana"],
  ["ar", "ARG", "Argentina", "argentina"],
  ["dz", "DZA", "Argélia", "argelina"],
  ["am", "ARM", "Armênia", "armênia"],
  ["sa", "SAU", "Arábia Saudita", "saudita"],
  ["au", "AUS", "Austrália", "australiana"],
  ["az", "AZE", "Azerbaijão", "azerbaijana"],
  ["bs", "BHS", "Bahamas", "bahamense"],
  ["bd", "BGD", "Bangladesh", "bengali"],
  ["bb", "BRB", "Barbados", "barbadiana"],
  ["bh", "BHR", "Barein", "bareinita"],
  ["bz", "BLZ", "Belize", "belizenha"],
  ["bj", "BEN", "Benin", "beninense"],
  ["by", "BLR", "Bielorrússia", "bielorrussa"],
  ["bo", "BOL", "Bolívia", "boliviana"],
  ["bw", "BWA", "Botsuana", "botsuanesa"],
  ["br", "BRA", "Brasil", "brasileira"],
  ["bn", "BRN", "Brunei", "bruneana"],
  ["bg", "BGR", "Bulgária", "búlgara"],
  ["bf", "BFA", "Burkina Faso", "burquinense"],
  ["bi", "BDI", "Burundi", "burundiana"],
  ["bt", "BTN", "Butão", "butanesa"],
  ["be", "BEL", "Bélgica", "belga"],
  ["ba", "BIH", "Bósnia e Herzegovina", "bósnia"],
  ["cv", "CPV", "Cabo Verde", "cabo-verdiana"],
  ["cm", "CMR", "Camarões", "camaronesa"],
  ["kh", "KHM", "Camboja", "cambojana"],
  ["ca", "CAN", "Canadá", "canadense"],
  ["qa", "QAT", "Catar", "catariana"],
  ["kz", "KAZ", "Cazaquistão", "cazaque"],
  ["td", "TCD", "Chade", "chadiana"],
  ["cl", "CHL", "Chile", "chilena"],
  ["cn", "CHN", "China", "chinesa"],
  ["cy", "CYP", "Chipre", "cipriota"],
  ["co", "COL", "Colômbia", "colombiana"],
  ["km", "COM", "Comores", "comorense"],
  ["cd", "COD", "Congo (República Democrática do)", "congolesa"],
  ["cg", "COG", "Congo (República do)", "congolesa"],
  ["kp", "PRK", "Coreia do Norte", "norte-coreana"],
  ["kr", "KOR", "Coreia do Sul", "sul-coreana"],
  ["ci", "CIV", "Costa do Marfim", "marfinense"],
  ["cr", "CRI", "Costa Rica", "costa-riquenha"],
  ["hr", "HRV", "Croácia", "croata"],
  ["cu", "CUB", "Cuba", "cubana"],
  ["dk", "DNK", "Dinamarca", "dinamarquesa"],
  ["dj", "DJI", "Djibuti", "djibutiana"],
  ["dm", "DMA", "Dominica", "dominicana"],
  ["eg", "EGY", "Egito", "egípcia"],
  ["sv", "SLV", "El Salvador", "salvadorenha"],
  ["ae", "ARE", "Emirados Árabes Unidos", "emiradense"],
  ["ec", "ECU", "Equador", "equatoriana"],
  ["er", "ERI", "Eritreia", "eritreia"],
  ["sk", "SVK", "Eslováquia", "eslovaca"],
  ["si", "SVN", "Eslovênia", "eslovena"],
  ["es", "ESP", "Espanha", "espanhola"],
  ["us", "USA", "Estados Unidos", "estadunidense"],
  ["ee", "EST", "Estônia", "estoniana"],
  ["sz", "SWZ", "Eswatini", "suazi"],
  ["et", "ETH", "Etiópia", "etíope"],
  ["fj", "FJI", "Fiji", "fijiana"],
  ["ph", "PHL", "Filipinas", "filipina"],
  ["fi", "FIN", "Finlândia", "finlandesa"],
  ["fr", "FRA", "França", "francesa"],
  ["ga", "GAB", "Gabão", "gabonesa"],
  ["gh", "GHA", "Gana", "ganesa"],
  ["ge", "GEO", "Geórgia", "georgiana"],
  ["gd", "GRD", "Granada", "granadina"],
  ["gr", "GRC", "Grécia", "grega"],
  ["gt", "GTM", "Guatemala", "guatemalteca"],
  ["gy", "GUY", "Guiana", "guianense"],
  ["gn", "GIN", "Guiné", "guineana"],
  ["gq", "GNQ", "Guiné Equatorial", "equato-guineana"],
  ["gw", "GNB", "Guiné-Bissau", "guineense"],
  ["gm", "GMB", "Gâmbia", "gambiana"],
  ["ht", "HTI", "Haiti", "haitiana"],
  ["hn", "HND", "Honduras", "hondurenha"],
  ["hk", "HKG", "Hong Kong", "hongkonguesa"],
  ["hu", "HUN", "Hungria", "húngara"],
  ["mh", "MHL", "Ilhas Marshall", "marshalliana"],
  ["sb", "SLB", "Ilhas Salomão", "salomonense"],
  ["id", "IDN", "Indonésia", "indonésia"],
  ["iq", "IRQ", "Iraque", "iraquiana"],
  ["ie", "IRL", "Irlanda", "irlandesa"],
  ["ir", "IRN", "Irã", "iraniana"],
  ["is", "ISL", "Islândia", "islandesa"],
  ["il", "ISR", "Israel", "israelense"],
  ["it", "ITA", "Itália", "italiana"],
  ["ye", "YEM", "Iêmen", "iemenita"],
  ["jm", "JAM", "Jamaica", "jamaicana"],
  ["jp", "JPN", "Japão", "japonesa"],
  ["jo", "JOR", "Jordânia", "jordaniana"],
  ["ki", "KIR", "Kiribati", "quiribatiana"],
  ["xk", "XKX", "Kosovo", "kosovar"],
  ["kw", "KWT", "Kuwait", "kuwaitiana"],
  ["la", "LAO", "Laos", "laosiana"],
  ["ls", "LSO", "Lesoto", "lesotiana"],
  ["lv", "LVA", "Letônia", "letã"],
  ["lr", "LBR", "Libéria", "liberiana"],
  ["li", "LIE", "Liechtenstein", "liechtensteinense"],
  ["lt", "LTU", "Lituânia", "lituana"],
  ["lu", "LUX", "Luxemburgo", "luxemburguesa"],
  ["lb", "LBN", "Líbano", "libanesa"],
  ["ly", "LBY", "Líbia", "líbia"],
  ["mk", "MKD", "Macedônia do Norte", "macedônia"],
  ["mg", "MDG", "Madagascar", "malgaxe"],
  ["mv", "MDV", "Maldivas", "maldiva"],
  ["ml", "MLI", "Mali", "malinesa"],
  ["mt", "MLT", "Malta", "maltesa"],
  ["my", "MYS", "Malásia", "malaia"],
  ["mw", "MWI", "Maláui", "malauiana"],
  ["ma", "MAR", "Marrocos", "marroquina"],
  ["mr", "MRT", "Mauritânia", "mauritana"],
  ["mu", "MUS", "Maurício", "mauriciana"],
  ["mm", "MMR", "Mianmar", "mianmarense"],
  ["fm", "FSM", "Micronésia", "micronésia"],
  ["md", "MDA", "Moldávia", "moldava"],
  ["mn", "MNG", "Mongólia", "mongol"],
  ["me", "MNE", "Montenegro", "montenegrina"],
  ["mz", "MOZ", "Moçambique", "moçambicana"],
  ["mx", "MEX", "México", "mexicana"],
  ["mc", "MCO", "Mônaco", "monegasca"],
  ["na", "NAM", "Namíbia", "namibiana"],
  ["nr", "NRU", "Nauru", "nauruana"],
  ["np", "NPL", "Nepal", "nepalesa"],
  ["ni", "NIC", "Nicarágua", "nicaraguense"],
  ["ng", "NGA", "Nigéria", "nigeriana"],
  ["no", "NOR", "Noruega", "norueguesa"],
  ["nz", "NZL", "Nova Zelândia", "neozelandesa"],
  ["ne", "NER", "Níger", "nigerina"],
  ["om", "OMN", "Omã", "omanense"],
  ["pw", "PLW", "Palau", "palauana"],
  ["ps", "PSE", "Palestina", "palestina"],
  ["pa", "PAN", "Panamá", "panamenha"],
  ["pg", "PNG", "Papua-Nova Guiné", "papua"],
  ["pk", "PAK", "Paquistão", "paquistanesa"],
  ["py", "PRY", "Paraguai", "paraguaia"],
  ["nl", "NLD", "Países Baixos (Holanda)", "holandesa"],
  ["pe", "PER", "Peru", "peruana"],
  ["pl", "POL", "Polônia", "polonesa"],
  ["pt", "PRT", "Portugal", "portuguesa"],
  ["kg", "KGZ", "Quirguistão", "quirguiz"],
  ["ke", "KEN", "Quênia", "queniana"],
  ["gb", "GBR", "Reino Unido", "britânica"],
  ["cf", "CAF", "República Centro-Africana", "centro-africana"],
  ["do", "DOM", "República Dominicana", "dominicana"],
  ["cz", "CZE", "República Tcheca (Tchéquia)", "tcheca"],
  ["ro", "ROU", "Romênia", "romena"],
  ["rw", "RWA", "Ruanda", "ruandesa"],
  ["ru", "RUS", "Rússia", "russa"],
  ["ws", "WSM", "Samoa", "samoana"],
  ["sm", "SMR", "San Marino", "sanmarinense"],
  ["lc", "LCA", "Santa Lúcia", "santa-lucense"],
  ["sc", "SYC", "Seicheles", "seichelense"],
  ["sn", "SEN", "Senegal", "senegalesa"],
  ["sl", "SLE", "Serra Leoa", "serra-leonesa"],
  ["sg", "SGP", "Singapura", "singapuriana"],
  ["so", "SOM", "Somália", "somali"],
  ["lk", "LKA", "Sri Lanka", "cingalesa"],
  ["sd", "SDN", "Sudão", "sudanesa"],
  ["ss", "SSD", "Sudão do Sul", "sul-sudanesa"],
  ["sr", "SUR", "Suriname", "surinamesa"],
  ["se", "SWE", "Suécia", "sueca"],
  ["ch", "CHE", "Suíça", "suíça"],
  ["kn", "KNA", "São Cristóvão e Nevis", "são-cristovense"],
  ["st", "STP", "São Tomé e Príncipe", "santomense"],
  ["vc", "VCT", "São Vicente e Granadinas", "sãovicentina"],
  ["rs", "SRB", "Sérvia", "sérvia"],
  ["sy", "SYR", "Síria", "síria"],
  ["th", "THA", "Tailândia", "tailandesa"],
  ["tw", "TWN", "Taiwan", "taiwanesa"],
  ["tj", "TJK", "Tajiquistão", "tadjique"],
  ["tz", "TZA", "Tanzânia", "tanzaniana"],
  ["tl", "TLS", "Timor-Leste", "timorense"],
  ["tg", "TGO", "Togo", "togolesa"],
  ["to", "TON", "Tonga", "tonganesa"],
  ["tt", "TTO", "Trinidad e Tobago", "trinitária"],
  ["tn", "TUN", "Tunísia", "tunisiana"],
  ["tm", "TKM", "Turcomenistão", "turcomena"],
  ["tr", "TUR", "Turquia", "turca"],
  ["tv", "TUV", "Tuvalu", "tuvaluana"],
  ["ua", "UKR", "Ucrânia", "ucraniana"],
  ["ug", "UGA", "Uganda", "ugandense"],
  ["uy", "URY", "Uruguai", "uruguaia"],
  ["uz", "UZB", "Uzbequistão", "uzbeque"],
  ["vu", "VUT", "Vanuatu", "vanuatuense"],
  ["va", "VAT", "Vaticano", "vaticana"],
  ["ve", "VEN", "Venezuela", "venezuelana"],
  ["vn", "VNM", "Vietnã", "vietnamita"],
  ["zw", "ZWE", "Zimbábue", "zimbabuana"],
  ["zm", "ZMB", "Zâmbia", "zambiana"],
  ["za", "ZAF", "África do Sul", "sul-africana"],
  ["at", "AUT", "Áustria", "austríaca"],
  ["in", "IND", "Índia", "indiana"],
  ["mo", "MAC", "Macau", "macaense"],
  ["pr", "PRI", "Porto Rico", "porto-riquenha"],
  ["gl", "GRL", "Groenlândia", "groenlandesa"],
  ["fo", "FRO", "Ilhas Faroé", "feroesa"],
  ["gi", "GIB", "Gibraltar", "gibraltarina"],
  ["je", "JEY", "Jersey", "jersiana"],
  ["gg", "GGY", "Guernsey", "guernesiana"],
  ["im", "IMN", "Ilha de Man", "manesa"],
  ["ky", "CYM", "Ilhas Cayman", "caymanesa"],
  ["bm", "BMU", "Bermudas", "bermudense"],
  ["aw", "ABW", "Aruba", "arubana"],
  ["cw", "CUW", "Curaçao", "curaçauense"],
  ["sx", "SXM", "São Martinho (parte neerlandesa)", "são-martinhense"],
  ["nc", "NCL", "Nova Caledônia", "caledoniana"],
  ["pf", "PYF", "Polinésia Francesa", "polinésia"],
  ["gu", "GUM", "Guam", "guamense"],
  ["as", "ASM", "Samoa Americana", "samoana-americana"],
  ["vi", "VIR", "Ilhas Virgens Americanas", "virginense-americana"],
  ["vg", "VGB", "Ilhas Virgens Britânicas", "virginense-britânica"],
  ["ai", "AIA", "Anguila", "anguillana"],
  ["fk", "FLK", "Ilhas Malvinas", "malvinense"],
].map(function(r){ return {a2:r[0], a3:r[1], pais:r[2], nome:r[3], svg:BANDEIRA_URL + r[0] + ".svg"}; });

var PAISES_BASE = PAISES.slice();   /* lista padrão; os países cadastrados à parte (Cadastros > Países) entram por cima, em paisesAplicar() */
var PAISES_IDX = {_k: function(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }};
function _paisesIndexar(){
  Object.keys(PAISES_IDX).forEach(function(k){ if(k !== "_k") delete PAISES_IDX[k]; });
  PAISES.forEach(function(p){ [p.pais, p.nome, p.a2, p.a3].forEach(function(t){ var c = PAISES_IDX._k(t); if(c && !PAISES_IDX[c]) PAISES_IDX[c] = p; }); });
}
/* lista = países cadastrados à parte, vindos do servidor: [{nome, a2, a3, nac}] */
function paisesAplicar(lista){
  PAISES.length = 0; PAISES_BASE.forEach(function(p){ PAISES.push(p); });
  (lista || []).forEach(function(c){
    var a2 = String(c.a2 || "").toLowerCase(); if(!/^[a-z]{2}$/.test(a2) || !c.nome) return;
    PAISES.push({a2:a2, a3:String(c.a3 || "").toUpperCase(), pais:c.nome, nome:c.nac || c.nome, svg:BANDEIRA_URL + a2 + ".svg", extra:true});
  });
  _paisesIndexar();
}
_paisesIndexar();

/* Acha o país a partir do que foi digitado (nome do país, nome da bandeira ou código). Devolve null se não achar. */
function acharPais(txt){ var c = PAISES_IDX._k(txt); return c ? (PAISES_IDX[c] || null) : null; }
/* Bandeirinha pronta para colocar no HTML ("" se o texto não for um país da lista). */
function bandeiraHtml(txt){
  var p = acharPais(txt); if(!p) return "";
  return '<img class="flag" src="' + p.svg + '" alt="Bandeira: ' + p.pais + '" title="' + p.pais + '" width="20" height="15" loading="lazy" decoding="async" onerror="this.remove()">';
}

/* Tipo de navegação, deduzido do país da bandeira:
   Argentina, Uruguai, Paraguai e Bolívia -> Mercosul (MS) · Brasil -> Cabotagem (CAB) · demais países -> Longo curso (LC).
   Para mudar quais países são Mercosul, edite a lista abaixo (códigos de 2 letras). */
var MERCOSUL = ["ar", "uy", "py", "bo"];
function navegacaoDe(txt){
  var p = acharPais(txt); if(!p) return null;
  if(p.a2 === "br") return {sigla:"CAB", nome:"Cabotagem"};
  if(MERCOSUL.indexOf(p.a2) >= 0) return {sigla:"MS", nome:"Mercosul"};
  return {sigla:"LC", nome:"Longo curso"};
}

/* Tipo de navegação da embarcação (usado nos cartões e na tabela).
   1) Se a bandeira estiver preenchida, vale a regra acima (navegacaoDe).
   2) Se a bandeira estiver vazia (casos de dados antigos ou ainda não preenchidos), deduz pela rota,
      olhando Procedência/Destino, Porto anterior e Próximo porto:
        qualquer porto estrangeiro fora do Mercosul -> Longo curso · senão, porto do Mercosul -> Mercosul · senão, só portos brasileiros -> Cabotagem.
      Porto que não está nas listas abaixo é ignorado; se nenhum for reconhecido, não mostra nada.
      Para ensinar um porto novo ao sistema, acrescente o nome (sem acento, maiúsculo) na lista certa. */
var PORTOS_BR = ("ACU,ANGRA DOS REIS,ANTONINA,ARACAJU,ARATU,AREIA BRANCA,BARCARENA,BARRA DOS COQUEIROS,BELEM,BRASIL,BUZIOS,CABEDELO,COTEGIPE,F NORONHA,FERNANDO DE NORONHA,FORTALEZA,ILHEUS,IMBITUBA,ITAGUAI,ITAJAI,ITAQUI,LUIS CORREIA,MACAE,MACAPA,MACEIO,MANAUS,MUCURIPE,NATAL,NORONHA,NAVEGANTES,NITEROI,PARANAGUA,PECEM,PIACAGUERA,PINA,PORTO ALEGRE,PORTOCEL,PRAIA MOLE,RIO DE JANEIRO,RIO GRANDE,SALVADOR,SANTAREM,SANTOS,SAO F DO SUL,SAO FRANCISCO DO SUL,SAO LUIS,SAO SEBASTIAO,SEPETIBA,SERGIPE,SUAPE,TERMISA,TUBARAO,VILA DO CONDE,VITORIA").split(",");
var PORTOS_MS = ("ARGENTINA,ASUNCION,BAHIA BLANCA,BOLIVIA,BUENOS AIRES,LA PLATA,MAR DEL PLATA,MONTEVIDEO,MONTEVIDEU,NECOCHEA,NUEVA PALMIRA,PARAGUAI,PUERTO MADRYN,PUNTA DEL ESTE,ROSARIO,SAN LORENZO,SAN NICOLAS,URUGUAI,USHUAIA,ZARATE").split(",");
var PORTOS_EXT = ("ABIDJAN,ANTUERPIA,ARGEL,BALBOA,BALTIMORE,BANJUL,BATUMI,CARTAGENA,CHANGSHU,CHINA,DAKAR,DERINCE,DOUALA,FORT DE FRANCE,GIBRALTAR,GUANTA,HUELVA,LA ROMANA,LAS PALMAS,LOME,LONGVIEW,LUANDA,MARIN,MATADI,MINDELO,MURMANSK,NANTONG,NOUAKCHOTT,PHUOC AN PORT,POINT LISAS,PORTLAND,PRAIA,PUERTO CABELLO,PUNTA ARENAS,QINGDAO,RIO HAINA,ROUEN,SAN DIEGO,SANTANDER,ST PETERSBURG,TEMA,TIANJIN,TORONTO,UST LUGA,VANCOUVER,VARNA,WALVIS BAY,XINGANG,ZHENJIANG").split(",");
function _portoKey(t){
  return String(t == null ? "" : t).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
/* ---- Lista de portos (data/portos.json: portos com UN/LOCODE) + portos cadastrados na planilha (aba PORTOS) ----
   Lista fechada: o campo só aceita porto da lista ou cadastrado. A lista oficial é baixada sob demanda; os cadastrados vêm do servidor.
   Serve para: (1) sugerir portos nos campos Porto anterior / Próximo porto / Origem-destino;
               (2) deduzir o tipo de navegação pelo país do porto quando ele não está nas listas abaixo. */
var PORTOS_DB = {lista:null, idx:{}, estado:"", espera:[], cad:[], uso:[], extra:[]};   /* cad = uso (portos das embarcações na tela) + extra (achados na busca do servidor); a aba PORTOS pode ter milhares e nunca vem inteira */
var PORTOS_URL = "data/portos.json?v=20261207a";
function _paisPt(a2){ var p = acharPais(a2); return p ? p.pais : ""; }
function _portosReindexar(){
  var idx = {};
  function add(k, o){ if(k){ (idx[k] = idx[k] || []).push(o); } }
  (PORTOS_DB.lista || []).forEach(function(o){ o.ks.forEach(function(k){ add(k, o); }); });
  PORTOS_DB.cad.forEach(function(c){
    var ms = (PORTOS_DB.lista || []).filter(function(o){ return (c.loc && o.loc === c.loc) || o.ks.indexOf(c.key) >= 0; });
    var unico = ms.length && ms.every(function(o){ return o.pais === ms[0].pais; });   /* mesmo nome em países diferentes (Portland): não adivinha */
    if(unico){
      if(!c.pais) c.pais = ms[0].pais; if(!c.loc) c.loc = ms[0].loc;
      ms.forEach(function(o){ o.ks.forEach(function(k){ if(c.ks.indexOf(k) < 0) c.ks.push(k); }); });   /* o cadastrado também responde pelos outros nomes do porto (ANTUÉRPIA = ANTWERPEN) */
    }
    c.ks.forEach(function(k){ add(k, c); });
  });
  PORTOS_DB.idx = idx;
}
function _portoObj(c){ var nome = String(c.nome || "").toUpperCase(); return {nome:nome, key:_portoKey(nome), ks:[_portoKey(nome)], pais:c.pais || "", loc:c.locode || "", cad:true}; }
function _portosMontarCad(){
  var vistos = {}; PORTOS_DB.cad = [];
  PORTOS_DB.uso.concat(PORTOS_DB.extra).forEach(function(c){ if(vistos[c.key]) return; vistos[c.key] = 1; PORTOS_DB.cad.push(c); });
  _portosReindexar();
}
function catalogoPortosAplicar(lista){   /* portos que as embarcações da leitura usam (o servidor não manda a aba inteira) */
  if(!lista) return;
  PORTOS_DB.uso = lista.map(_portoObj); _portosMontarCad();
}
function catalogoPortosAcrescentar(lista){   /* portos achados na busca do servidor ou recém-cadastrados: ficam disponíveis para sugestão e conferência */
  if(!lista || !lista.length) return;
  var ja = {}; PORTOS_DB.extra.forEach(function(c){ ja[c.key] = 1; });
  lista.map(_portoObj).forEach(function(c){ if(!ja[c.key]){ ja[c.key] = 1; PORTOS_DB.extra.push(c); } });
  if(PORTOS_DB.extra.length > 400) PORTOS_DB.extra = PORTOS_DB.extra.slice(-400);   /* limite: a memória da página não cresce sem fim */
  _portosMontarCad();
}
var _pbBusca = {t:0, n:0};
/* Pergunta ao servidor os portos que combinam com o texto (no máximo 30) e chama cb() quando chegarem. Espera 250 ms depois da última tecla. */
function portosBuscarServidor(txt, cb){
  var parte = String(txt == null ? "" : txt).split("/").pop().trim();
  clearTimeout(_pbBusca.t);
  if(_portoKey(parte).length < 2 || typeof post !== "function") return;
  var n = ++_pbBusca.n;
  _pbBusca.t = setTimeout(function(){
    post({acao:"porto_buscar", q:parte}).then(function(j){ catalogoPortosAcrescentar(j.portos); if(n === _pbBusca.n && cb) cb(); }, function(){});
  }, 250);
}
function carregarPortos(cb){
  if(cb){ if(PORTOS_DB.lista){ try{ cb(PORTOS_DB.lista); }catch(e){} return; } PORTOS_DB.espera.push(cb); }
  if(PORTOS_DB.estado) return;
  PORTOS_DB.estado = "carregando";
  fetch(PORTOS_URL).then(function(r){ if(!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function(j){
    PORTOS_DB.lista = (j.p || []).map(function(x){
      var nome = String(x[1] || "").toUpperCase(), ks = [_portoKey(nome)].concat((x[2] || []).map(_portoKey)).filter(Boolean);
      return {nome:nome, key:ks[0], ks:ks, pais:_paisPt(String(x[0]).slice(0, 2)), loc:x[0], cad:false};
    });
    _portosReindexar(); PORTOS_DB.estado = "pronto";
    var e = PORTOS_DB.espera; PORTOS_DB.espera = []; e.forEach(function(f){ try{ f(PORTOS_DB.lista); }catch(x){} });
  }).catch(function(){ PORTOS_DB.estado = ""; var e = PORTOS_DB.espera; PORTOS_DB.espera = []; e.forEach(function(f){ try{ f(null); }catch(x){} }); });   /* sem o arquivo (ou abrindo direto do disco) o sistema segue só com os portos cadastrados e as listas internas */
}
/* Porto da lista oficial que já está cadastrado (mesmo código, ou o nome cadastrado é um nome dele) */
function _jaCadastrado(o){ return PORTOS_DB.cad.some(function(c){ return (c.loc && c.loc === o.loc) || o.ks.indexOf(c.key) >= 0; }); }
/* Portos que combinam com o texto digitado (sem acento, sem diferenciar maiúsculas): primeiro os cadastrados, depois a lista oficial; em cada grupo, os que começam com ele. */
function buscarPortos(txt, max){
  var k = _portoKey(txt); if(k.length < 2) return [];
  var lim = max || 40, ini = [], meio = [], iniL = [], meioL = [];
  function olha(o, a, b){ var at = -1; for(var i = 0; i < o.ks.length; i++){ var p = o.ks[i].indexOf(k); if(p === 0){ at = 0; break; } if(p > 0 && at < 0) at = p; } if(at === 0) a.push(o); else if(at > 0) b.push(o); }
  PORTOS_DB.cad.forEach(function(o){ olha(o, ini, meio); });
  (PORTOS_DB.lista || []).forEach(function(o){ if(!_jaCadastrado(o)) olha(o, iniL, meioL); });
  return ini.concat(meio, iniL, meioL).slice(0, lim);
}
/* O porto exato (nome ou nome alternativo) na lista: o cadastrado primeiro; devolve null se não achar */
function acharPorto(txt){
  var k = _portoKey(txt); if(!k) return null;
  var c = PORTOS_DB.cad.filter(function(o){ return o.key === k; })[0] || PORTOS_DB.cad.filter(function(o){ return o.ks.indexOf(k) >= 0; })[0]; if(c) return c;
  var l = (PORTOS_DB.lista || []).filter(function(o){ return o.ks.indexOf(k) >= 0; });
  if(!l.length) return null;
  var cad = PORTOS_DB.cad.filter(function(o){ return l.some(function(x){ return (o.loc && o.loc === x.loc) || x.ks.indexOf(o.key) >= 0; }); })[0];
  return cad || l[0];
}
/* País (em pt-BR) de um porto, ou "" se não existir ou se o nome existir em países diferentes. */
function paisDoPorto(k){
  var a = PORTOS_DB.idx && PORTOS_DB.idx[k]; if(!a || !a.length) return "";
  var p = a[0].pais; for(var i = 1; i < a.length; i++) if(a[i].pais !== p) return "";
  return p;
}
function navegacaoPorRota(portos){
  var br = 0, ms = 0, ext = 0;
  (portos || []).forEach(function(txt){
    String(txt == null ? "" : txt).split("/").forEach(function(parte){
      var k = _portoKey(parte); if(!k) return;
      if(PORTOS_EXT.indexOf(k) >= 0) ext++;
      else if(PORTOS_MS.indexOf(k) >= 0) ms++;
      else if(PORTOS_BR.indexOf(k) >= 0) br++;
      else {   /* fora das listas acima: usa o país do porto na base mundial (se já carregada e sem ambiguidade) */
        var nv = navegacaoDe(paisDoPorto(k));
        if(nv) { if(nv.sigla === "LC") ext++; else if(nv.sigla === "MS") ms++; else br++; }
      }
    });
  });
  if(ext) return {sigla:"LC", nome:"Longo curso"};
  if(ms)  return {sigla:"MS", nome:"Mercosul"};
  if(br)  return {sigla:"CAB", nome:"Cabotagem"};
  return null;
}
/* Navegação de um item (embarcação) da lista: bandeira primeiro, rota como alternativa. */
function navegacaoItem(s){
  if(!s) return null;
  return navegacaoDe(s.nacionalidade) || navegacaoPorRota([s.origem, s.anterior, s.proximo]);
}
