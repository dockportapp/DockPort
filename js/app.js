/* =====================================================================
   CONFIGURAÇÃO — é só aqui que se mexe.
   ===================================================================== */
var CONFIG = {
  /* Código da planilha: o trecho entre /d/ e /edit no endereço dela. (bd_dockport_porto_A) */
  sheetId: PORTO.sheetId,

  /* BANCO ÚNICO: uma aba só (BANCO), uma linha por embarcação; a coluna "Situação" (Previsto, Fundeado,
     Atracado, Desatracado) decide em qual lista a embarcação aparece. Para voltar a ler 4 abas separadas,
     apague o bloco "banco" abaixo.
     "url": opcional. Se a aba BANCO foi publicada na web em CSV, cole o link aqui (é o caminho mais
     garantido; sem ele a página lê direto da planilha compartilhada). */
  banco: {sheet:"BANCO", url:""},

  /* (Só vale se o bloco "banco" acima for apagado.) Nome de cada aba, exatamente como aparece embaixo na planilha.
     "layout" diz em que colunas estão os dados (veja LAYOUTS abaixo).
     "url": opcional. Se a aba foi publicada na web em CSV, cole o link aqui. */
  tabs: {
    atracados:    {sheet:"ATRACADOS",    layout:"atracados", url:""},
    previstos:    {sheet:"PREVISTOS",    layout:"previstos", url:""},
    fundeados:    {sheet:"FUNDEADOS",    layout:"previstos", url:""},
    desatracados: {sheet:"DESATRACADOS", layout:"desatracados", url:""}
  },

  /* A página relê a planilha sozinha a cada tantos segundos. */
  api: PORTO.api,   /* cole aqui o endereço do Apps Script (termina em /exec). Com ele, entra o login por pessoa e a página passa a ler direto do Apps Script */
  diasDesatracados: 9999,   /* quantos dias os desatracados continuam aparecendo na lista */
  refreshSeconds: 60,

  /* Rodapé, na ordem: endereço, telefone, setor. O e-mail é opcional: deixe "" para não mostrar. */
  endereco: PORTO.endereco,
  telefones: PORTO.telefones,
  setor: PORTO.setor,
  emails: PORTO.emails,

  /* Responsável pelo preenchimento (aparece junto da data de atualização). Pode ser coordenador, gerente etc.
     Para trocar sem mexer no código: na aba BANCO, coluna Situação = RESPONSÁVEL; ao lado o nome e, nas colunas
     seguintes (em qualquer ordem, ambos opcionais), o cargo e o e-mail. Exemplo: RESPONSÁVEL | Maria Souza | Gerente de Operações | maria@... */
  responsavel: PORTO.responsavel
};

/* Posição de cada informação na linha da planilha (A = 0, B = 1, C = 2...). */
var LAYOUTS = {
  atracados: {chegada:0, saida:1, cais:2, navio:3, cbo:4, comp:5, calado:6, agencia:7, operador:8, carga:9, mod:10, origem:11, anterior:12, proximo:13, prev:14, mov:15},
  desatracados: {saida:0, cais:1, navio:2, cbo:3, comp:4, calado:5, agencia:6, operador:7, carga:8, mod:9, origem:10, anterior:11, proximo:12, prev:13, mov:13},
  previstos: {chegada:0, atracacao:1, saida:2, cais:3, navio:4, imo:5, comp:6, calado:7, agencia:8, operador:9, carga:10, mod:11, origem:12, anterior:13, proximo:14, prev:15}
};

/* ===== LEITURA DA PLANILHA ===== */
var TABS = [
  {id:"rascunhos",label:"Rascunhos"},   /* só aparece para quem é da previsão (acostagem) e entrou com login */
  {id:"previstos",label:"Previstas"},
  {id:"fundeados",label:"Fundeadas"},
  {id:"atracados",label:"Atracadas"},
  {id:"desatracados",label:"Desatracadas"}
];
/* Line-up (dentro do sistema): uma aba para cada situação (Rascunhos, Previstas, Fundeadas, Atracadas).
   "todas" NÃO é etapa da planilha: é montada em montaTodas() a partir das outras e já não tem aba. window.LU_MODO diz o que a barra de abas mostra:
   "lineup" (as etapas em andamento), "hist" (só Desatracadas, aba Histórico) ou vazio (página pública: as 5 etapas de sempre). */
var TABS_LU = [{id:"rascunhos",label:"Rascunhos"},{id:"previstos",label:"Previstas"},{id:"fundeados",label:"Fundeadas"},{id:"atracados",label:"Atracadas"}];   /* cada situação na sua própria aba (a lista única "Todas" saiu da tela) */
var ORD_ETAPA = ["atracados","fundeados","previstos","rascunhos"];
var ROT_SIT = {atracados:"Atracada",fundeados:"Fundeada",previstos:"Prevista",rascunhos:"Rascunho",desatracados:"Desatracada"};
var TELA_INICIAL = "atracados";   /* aba que abre por padrão, independente da ordem dos botões */

function parseCsv(text){
  var rows = [], row = [], cell = "", q = false, i = 0, c;
  text = String(text).replace(/^\uFEFF/,"");
  for(; i<text.length; i++){
    c = text[i];
    if(q){
      if(c==='"'){ if(text[i+1]==='"'){ cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if(c==='"'){ q = true; }
    else if(c===","){ row.push(cell); cell = ""; }
    else if(c==="\n" || c==="\r"){
      if(c==="\r" && text[i+1]==="\n") i++;
      row.push(cell); cell = ""; rows.push(row); row = [];
    } else cell += c;
  }
  if(cell!=="" || row.length){ row.push(cell); rows.push(row); }
  return rows;
}
function clean(v){
  v = String(v==null?"":v).trim();
  var u = v.toUpperCase();
  return (u==="N/I" || u==="N/A" || u==="-" ) ? "" : v;
}
function toNum(v){
  var s = String(v==null?"":v).trim().replace(/[^\d.,-]/g,""); if(!s) return 0;
  if(s.indexOf(",")>=0) s = s.replace(/\./g,"").replace(",",".");          /* 1.234,5 -> 1234.5 */
  else if(/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g,"");      /* 10.000 -> 10000 */
  var n = parseFloat(s); return isNaN(n)?0:n;
}
function cap(s){ return s ? s.charAt(0)+s.slice(1).toLowerCase() : s; }

/* ---- Carga com vários produtos: "BOBINAS DE AÇO / BARRILHA (GRANEL SÓLIDO + BIG BAGS)" ----
   Cada produto é separado por " / " e as embalagens ficam entre parênteses, ligadas por " + ".
   Para mudar a lista ou as abreviações, edite só EMBS: [nome completo, abreviação]. */
var EMBS = [["Granel sólido","GS"],["Granel líquido","GL"],["Sacos","SC"],["Big Bags","BB"],["Carga Geral","CG"],["Contêiner","CT"]];
var EMB_CG = 4, EMB_GL = 1, EMB_CT = 5;   /* posição de Carga Geral e de Granel líquido na lista acima */
/* Produtos que são combustível: ao digitar, a embalagem Granel líquido já vem marcada. */
function ehCombustivel(p){ return /diesel|gasolina|combustiv|querosene|\bqav\b|bunker|nafta|\bmgo\b|\bvlsfo\b|\bifo\b/.test(embNorm(p).toLowerCase()); }
/* ---- Etapa 2 das estatísticas: produtos padronizados (igual ao Code.gs; o servidor também padroniza ao salvar e ao ler) ----
   PRODUTOS_PADRAO é a lista oficial. ALIAS_PROD recolhe grafias antigas e abreviadas (chave: sem acento, maiúsculas, só letras e números). */
var PRODUTOS_PADRAO = ["AÇÚCAR","BARRILHA","BOBINAS DE AÇO","CLÍNQUER","COMBUSTÍVEL","CONTÊINERES","DIVERSOS","ETANOL","FERTILIZANTE","MALTE-CEVADA","MILHO","PRODUTOS SIDERÚRGICOS","RESÍDUOS SÓLIDOS","SULFATO","TRIGO","TRILHOS"];
var ALIAS_PROD = {"ACUCAR":"AÇÚCAR","MALTE":"MALTE-CEVADA","MALTE CEVADA":"MALTE-CEVADA","MALTE DE CEVADA":"MALTE-CEVADA","FERTILIZANTES":"FERTILIZANTE","FERTILIZ":"FERTILIZANTE","BOB ACO":"BOBINAS DE AÇO","BOBINA DE ACO":"BOBINAS DE AÇO","BOBINAS ACO":"BOBINAS DE AÇO","BOBINAS":"BOBINAS DE AÇO","COMBUSTIVEIS":"COMBUSTÍVEL","COMBUST":"COMBUSTÍVEL","CLINQUER":"CLÍNQUER","TRILHO":"TRILHOS","CONTEINER":"CONTÊINERES","CONTAINER":"CONTÊINERES","CONTAINERS":"CONTÊINERES","PRODUTO SIDERURGICO":"PRODUTOS SIDERÚRGICOS","ALCOOL":"ETANOL","RESIDUOS":"RESÍDUOS SÓLIDOS","RESIDUO SOLIDO":"RESÍDUOS SÓLIDOS","LIXO":"RESÍDUOS SÓLIDOS"};
function chaveProd(s){ return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim(); }
function prodPadrao(p){
  var k = chaveProd(p); if(!k) return String(p == null ? "" : p).trim();
  if(ALIAS_PROD[k]) return ALIAS_PROD[k];
  for(var i = 0; i < PRODUTOS_PADRAO.length; i++){ if(chaveProd(PRODUTOS_PADRAO[i]) === k) return PRODUTOS_PADRAO[i]; }
  return String(p).trim().toUpperCase();
}
function prodNaLista(p){ var c = prodPadrao(p); return PRODUTOS_PADRAO.indexOf(c) >= 0; }
var PROD_TIPO = {}, PROD_NCM = {}, PROD_GRUPO = {};   /* PROD_GRUPO: grupo (opcional) de cada produto, que junta produtos parecidos na lista */   /* PROD_NCM: começo do código NCM de cada produto da lista */   /* tipo de carga padrão de cada produto da lista (GS, GL, CG...), vindo da aba PRODUTOS */
function catalogoAplicar(lista){   /* a lista fechada de produtos vem do servidor a cada leitura de quem entrou; sem ela vale a lista acima */
  if(!lista || !lista.length) return;
  PRODUTOS_PADRAO = lista.map(function(x){ return x.nome; }); PROD_TIPO = {}; PROD_NCM = {}; PROD_GRUPO = {};
  lista.forEach(function(x){ if(x.grupo) PROD_GRUPO[x.nome] = x.grupo; if(x.ncm && x.ncm.length) PROD_NCM[x.nome] = x.ncm; });
}
function embNorm(s){ return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim(); }
function embStem(s){ return embNorm(s).replace(/(ES|S)$/, ""); }
function embIdx(t){   /* "BIG BAGS" -> 0; "gr" -> 4; desconhecido -> -1 */
  var n = embNorm(t), st = embStem(t);
  for(var i = 0; i < EMBS.length; i++){ if(n === EMBS[i][1] || st === embStem(EMBS[i][0])) return i; }
  if(n === "GR" || n === "GRANEL") return 0;   /* nome antigo (Granel / GR) = Granel sólido: registros já salvos continuam lendo certo */
  return -1;
}
function qtdLimpa(v, dec){ v = String(v == null ? "" : v).replace(/\./g, "").replace(dec ? /[^\d,]/g : /\D/g, ""); if(dec){ var i = v.indexOf(","); if(i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/,/g, ""); } return v; }
function qtdFmt(v){ v = qtdLimpa(v, true); if(!v) return ""; var p = v.split(","); p[0] = (p[0].replace(/^0+(?=\d)/, "") || "0").replace(/\B(?=(\d{3})+(?!\d))/g, "."); return p.join(","); }
function qtdNum(v){ var n = parseFloat(qtdLimpa(v, true).replace(",", ".")); return isNaN(n) ? 0 : n; }
function cargaParse(txt){   /* texto -> [{p:produto, e:[índices das embalagens], u:unidades (só contêiner/bobina), pu:peso unitário em t, t:toneladas}]; o que não for reconhecido fica como produto, sem perder nada */
  return String(txt == null ? "" : txt).split(/\s+\/\s+/).map(function(part){
    part = part.trim(); if(!part) return null;
    var u = "", pu = "", t = "", teu = "", whole = part, mq = /^(.*?)\s*\[([^\[\]]*)\]$/.exec(part);
    if(mq){
      var ok = mq[2].split(/\s*·\s*/).every(function(x){ var m = /^([\d.,]+)\s*(T\/UN|UN|TEU|T)$/i.exec(x.trim()); if(!m) return false; var kk = m[2].toUpperCase(); if(kk === "UN") u = qtdFmt(m[1]); else if(kk === "T/UN") pu = qtdFmt(m[1]); else if(kk === "TEU") teu = qtdFmt(m[1]); else t = qtdFmt(m[1]); return true; });
      if(ok && mq[1]) part = mq[1]; else { u = ""; pu = ""; t = ""; teu = ""; }
    }
    var m = /^(.*?)\s*\(([^()]*)\)$/.exec(part);
    if(m){
      var idx = m[2].split(/\s*\+\s*/).map(embIdx);
      if(m[1] && idx.length && idx.every(function(i){ return i >= 0; })) return {p:m[1].trim(), e:idx.filter(function(i, j){ return idx.indexOf(i) === j; }).sort(function(a, b){ return a - b; }), u:u, pu:pu, t:t, teu:teu};
    }
    return {p:part, e:[], u:u, pu:pu, t:t, teu:teu};
  }).filter(Boolean);
}
function cargaCompose(rows){
  return rows.filter(function(r){ return r.p.trim(); }).map(function(r){
    var q = []; if(qtdFmt(r.u)) q.push(qtdFmt(r.u) + " UN"); if(qtdFmt(r.u) && qtdFmt(r.pu)) q.push(qtdFmt(r.pu) + " T/UN"); if(qtdFmt(r.t)) q.push(qtdFmt(r.t) + " T"); if(qtdFmt(r.teu)) q.push(qtdFmt(r.teu) + " TEU");
    return r.p.trim().toUpperCase() + (r.e.length ? " (" + r.e.map(function(i){ return EMBS[i][0].toUpperCase(); }).join(" + ") + ")" : "") + (q.length ? " [" + q.join(" · ") + "]" : "");
  }).join(" / ");
}
/* Como a carga aparece para o público: PRODUTO-EMBALAGEM (ex.: BARRILHA-GS, BARRILHA-BB, DIVERSOS-CG).
   Produto com duas embalagens vira dois rótulos, ligados por " + ". Quantidades vão entre parênteses. */
function cargaRotulos(r){
  var P = String(r.p).trim().toUpperCase();
  return r.e.length ? r.e.map(function(i){ return P + "-" + EMBS[i][1]; }) : [P];
}
/* Sempre em toneladas. Unidades (só contêiner/bobina) aparecem como complemento: "500 t · 100 un". */
function cargaQtd(r){ var q = []; if(r.t) q.push(r.t + " t"); if(r.u) q.push(r.u + " un"); if(r.teu) q.push(r.teu + " TEU"); return q.join(" · "); }
function cargaAbrev(txt){   /* texto simples (tabela, impressão, busca): BARRILHA-GS + BARRILHA-BB (500 t) / DIVERSOS-CG */
  return cargaParse(txt).map(function(r){ var q = cargaQtd(r); return cargaRotulos(r).join(" + ") + (q ? " (" + q + ")" : ""); }).join(" / ");
}
function cargaHtml(txt){   /* cartão: um produto por linha; passar o mouse na sigla mostra o nome da embalagem */
  return cargaParse(txt).map(function(r){ var q = cargaQtd(r), P = String(r.p).trim().toUpperCase(), rot = r.e.length ? r.e.map(function(i){ return '<abbr title="' + esc(EMBS[i][0]) + '">' + esc(P + "-" + EMBS[i][1]) + '</abbr>'; }).join(" + ") : esc(P); return '<div class="cargo-l">' + rot + (q ? ' <span class="meta">(' + esc(q) + ')</span>' : '') + '</div>'; }).join("");
}
/* ---- Produtos da embarcação (linhas): cada produto tem sentido (descarga/embarque), característica, toneladas, operador, origem/destino e,
   só para quem está logado, cliente. O servidor (Code.gs) manda a lista em "cargas"; a embarcação só passa a ter "linhas" depois do toItem (edit.js). */
function numStr(x){ return (x === "" || x == null) ? "" : qtdFmt(String(x).replace(".", ",")); }
function linhaFront(l){   /* formato da API (embalagens em siglas, números) -> formato da tela (índices, textos formatados) */
  return {id:l.id, s:l.s || "", p:l.p || "", e:(l.e || []).map(embIdx).filter(function(i){ return i >= 0; }), u:numStr(l.u), pu:numStr(l.pu), teu:numStr(l.teu), t:numStr(l.t), m:numStr(l.m), cli:l.cli || "", op:l.op || "", od:l.od || "", n:l.n || ""};
}
function linhasDe(s){   /* sem lista vinda da API (leitura direta da planilha), monta a partir do texto da carga */
  if(s.linhas) return s.linhas;
  return cargaParse(s.carga).map(function(r, i){ return {id:"l" + i, s:s.mod === "EXPORTAÇÃO" ? "E" : "D", p:r.p, e:r.e, u:r.u, pu:r.pu, teu:r.teu, t:r.t, m:"", cli:"", op:"", od:""}; });
}
function opsDe(s){ var o = [], k = {}; linhasDe(s).forEach(function(l){ var v = String(l.op || "").trim(), c = v.toUpperCase(); if(v && !k[c]){ k[c] = 1; o.push(v); } }); return o; }
function somaSent(s, sent, campo){ var t = 0; linhasDe(s).forEach(function(l){ if(!sent || l.s === sent) t += qtdNum(l[campo || "t"]); }); return t; }
function subtotHtml(s, campo){   /* embarcação que descarrega e embarca: mostra o subtotal de cada sentido sem tirar o total da embarcação */
  var d = somaSent(s, "D", campo), e = somaSent(s, "E", campo);
  return d > 0 && e > 0 ? '<div class="meta">Descarga ' + num(d) + ' t · Embarque ' + num(e) + ' t</div>' : "";
}
function linhaQtd(l, lista){
  var t = qtdNum(l.t), q = [];
  if(l.m !== "" && (lista === "atracados" || lista === "desatracados")) q.push(lista === "atracados" && t > 0 ? num(qtdNum(l.m)) + " de " + num(t) + " t" : num(qtdNum(l.m)) + " t");
  else if(t > 0) q.push(num(t) + " t");
  if(l.u) q.push(l.u + " un");
  if(l.teu) q.push(l.teu + " TEU");
  return q.join(" · ");
}
/* ---- Natureza da carga: (Navegação: Importação de Mercosul), (exportação / longo curso), (descarga / cabotagem), (embarque / cabotagem) ----
   Cada produto da embarcação tem a sua própria origem/destino, então cada um é classificado separadamente:
   porto ou país do Brasil -> cabotagem (descarga/embarque) · Mercosul -> importação/exportação / mercosul · demais -> importação/exportação / longo curso. */
function navCarga(l, s){
  var t = String((l && l.od) || "").trim() || String((s && s.origem) || "").trim();
  if(!t) return null;
  var nv = navegacaoDe(t) || navegacaoPorRota([t]);
  if(!nv && typeof PORTOS_DB !== "undefined" && PORTOS_DB.estado === "" && typeof carregarPortos === "function") carregarPortos(function(){ renderAll(); });   /* porto fora das listas internas: busca o país na base mundial (uma vez) e redesenha */
  return nv;
}
function naturezaCarga(l, s){   /* {t:"importação / mercosul", exp:false} ou null se não der para saber a origem/destino */
  var nv = navCarga(l, s); if(!nv) return null;
  if(!s.linhas && /\+/.test(s.mod || "")) return null;   /* só o texto da planilha e modalidade mista: não dá para saber qual produto é qual */
  var sent = (l && l.s) || (s.mod === "EXPORTAÇÃO" ? "E" : s.mod === "IMPORTAÇÃO" ? "D" : ""); if(!sent) return null;
  var exp = sent === "E";
  return {exp:exp, ab:(nv.sigla === "CAB" ? (exp ? "EMB" : "DESC") : (exp ? "EXP" : "IMP")) + "-" + nv.sigla, t:(nv.sigla === "CAB" ? (exp ? "Embarque" : "Descarga") : (exp ? "Exportação" : "Importação")) + " de " + (nv.sigla === "CAB" ? "Cabotagem" : nv.sigla === "MS" ? "Mercosul" : "Longo Curso")};   /* ex.: Embarque de Cabotagem, Importação de Mercosul */
}
function naturezaDominante(s){   /* a natureza com MAIS toneladas decide a etiqueta da embarcação (empate: a do primeiro produto) */
  var ls = linhasDe(s), soma = {}, ordem = [], ref = {};
  ls.forEach(function(l){
    var n = naturezaCarga(l, s); if(!n) return;
    if(!(n.t in soma)){ soma[n.t] = 0; ordem.push(n.t); ref[n.t] = n; }
    soma[n.t] += qtdNum(l.t);
  });
  var best = null; ordem.forEach(function(t){ if(best === null || soma[t] > soma[best]) best = t; });
  return best === null ? null : ref[best];
}
function naturezaHtml(s){   /* abaixo da carga, no lugar de "Importação"/"Exportação" */
  var n = naturezaDominante(s); return n ? '<div class="meta cargo-nav">Navegação: <abbr title="' + esc(n.t) + '">' + esc(n.ab) + '</abbr></div>' : modPill(s.mod);   /* texto simples, sem balão */
}
function cargaHtmlL(s, lista){   /* cartão: um produto por linha, com ↓ descarga / ↑ embarque. O cliente só aparece para quem entrou. */
  var ed = typeof EDIT !== "undefined" && EDIT.on;
  var unico = linhasDe(s).length === 1;
  return linhasDe(s).map(function(l){
    var P = String(l.p).trim().toUpperCase(), rot = l.e.length ? l.e.map(function(i){ return '<abbr title="' + esc(EMBS[i][0]) + '">' + esc(P + "-" + EMBS[i][1]) + '</abbr>'; }).join(" + ") : esc(P);
    var ic = l.s ? '<span class="sent ' + (l.s === "E" ? "e" : "d") + '" title="' + (l.s === "E" ? "Embarque (exportação)" : "Descarga (importação)") + '">' + (l.s === "E" ? "↑" : "↓") + '</span> ' : "";
    var q = linhaQtd(l, unico ? "" : lista);   /* um produto só: o movimentado já está no total da embarcação, então fica só a tonelagem do produto */
    var sub = "";   /* abaixo do produto: "Origem: Buenos Aires (1.000 t)"; sem origem/destino cadastrado, só "(1.000 t)" */
    if(l.od) sub += (l.s === "E" ? "Destino: " : l.s ? "Origem: " : "Origem/destino: ") + esc(l.od);
    if(q) sub += (sub ? " " : "") + "(" + esc(q) + ")";
    return '<div class="cargo-l">' + ic + rot + (sub ? '<div class="meta cargo-o">' + sub + '</div>' : '') + (l.op ? '<div class="meta cargo-o cargo-op">Operador: ' + esc(l.op) + '</div>' : '') + (ed && l.cli ? '<div class="meta cli">Cliente: ' + esc(l.cli) + '</div>' : '') + '</div>';
  }).join("");
}
function cargaAbrevL(s){   /* texto simples (tabela e impressão; nunca leva o cliente): ↓ BARRILHA-GS (10.000 t) / ↑ AÇÚCAR-BB (4.500 t) (Navegação: Importação de Mercosul) */
  var n = naturezaDominante(s);
  return linhasDe(s).map(function(l){
    var P = String(l.p).trim().toUpperCase(), rot = l.e.length ? l.e.map(function(i){ return P + "-" + EMBS[i][1]; }).join(" + ") : P, q = linhaQtd(l, "");
    return (l.s ? (l.s === "E" ? "↑ " : "↓ ") : "") + rot + (q ? " (" + q + ")" : "");
  }).join(" / ") + (n ? " (Navegação: " + n.ab + ")" : "");
}
function legendaEmb(itens){   /* "BB = Big Bags · CG = Carga Geral": só as siglas que aparecem na lista mostrada */
  var usa = {};
  (itens || []).forEach(function(s){ if(s.tipo) return; linhasDe(s).forEach(function(r){ r.e.forEach(function(i){ usa[i] = 1; }); }); });
  var out = EMBS.filter(function(m, i){ return usa[i]; }).map(function(m){ return '<b>' + m[1] + '</b> = ' + m[0]; });
  var nv = {}; (itens || []).forEach(function(s){ if(s.tipo) return; var n = naturezaDominante(s); if(n) nv[n.ab] = n.t; });   /* siglas da navegação que aparecem na lista */
  Object.keys(nv).sort().forEach(function(k){ out.push('<b>' + k + '</b> = ' + nv[k]); });
  if((itens || []).some(function(s){ return ehCB(s.cais); })) out.push('<b>C/B</b> = a contra bordo (embarcação atracada ao lado de outra, e não direto no cais)');
  if((itens || []).some(function(s){ return s.cbo; })) out.push('<b>CBO</b> = Carimbo: número de registro que a embarcação recebe no porto a cada atracação');
  return out;
}
function legendaHtml(itens){
  var l = legendaEmb(itens); if(!l.length) return "";
  return '<p class="leg-emb"><span>Legenda:</span> ' + l.join(' · ') + '</p>';
}

var DATE_RE = /^\d\d\/\d\d\/\d{4}/;

/* Lê as colunas pelo NOME do cabeçalho (cada aba pode ter colunas em posições diferentes). */
var HDR = {chegada:/chegada/, saida:/saida|desatrac/, cais:/^cais/, navio:/^navio|embarcac/, cbo:/^cbo/, imo:/^imo/, comp:/compr/, calado:/calado/, agencia:/agencia/, operador:/operador/, carga:/^carga/, mod:/modalidade/, origem:/proced|destino/, anterior:/anterior/, proximo:/proximo/, prev:/tonelagem.*prev|^prev.*ton/, mov:/movimentad/, ton:/^tonelagem$/, atracacao:/atracacao/};
function normH(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim(); }
function layoutPorCabecalho(rows){
  for(var i=0;i<Math.min(rows.length,8);i++){
    if(!/^(chegada|saida|previs)/.test(normH(rows[i][0]))) continue;
    var L = {};
    rows[i].forEach(function(h,c){ var t = normH(h); Object.keys(HDR).forEach(function(k){ if(L[k]==null && HDR[k].test(t)) L[k] = c; }); });
    if(L.ton!=null && L.mov==null){ L.mov = L.ton; L.prev = L.ton; }   /* aba com uma só coluna "Tonelagem" */
    return L.navio!=null ? L : null;
  }
  return null;
}
function recente(s){ var d = parseDate(s.saida||s.chegada); return !d || +d >= Date.now()-(CONFIG.diasDesatracados||7)*864e5; }

function mapRows(rows, layout){
  var L = LAYOUTS[layout] || LAYOUTS.atracados;
  L = layoutPorCabecalho(rows) || L;
  var items = [], aviso = "", atualizado = "";
  rows.forEach(function(r, idx){
    var a = String(r[0]||"").trim();
    if(/^NOTA/i.test(a)){ var t = String(r[1]||"").trim(); if(t) aviso = t; return; }
    if(idx<4 && !atualizado){
      for(var k=0;k<r.length;k++){ if(/^\d\d\/\d\d\/\d{4} \d\d:\d\d/.test(String(r[k]||"").trim())){ atualizado = String(r[k]).trim(); break; } }
    }
    if(!DATE_RE.test(a)) return;
    var navio = clean(r[L.navio]);
    if(!navio) return;
    var s = {
      chegada: L.chegada!=null ? a : "",
      saida: clean(r[L.saida]),
      atracacao: L.atracacao!=null ? clean(r[L.atracacao]) : "",
      cais: clean(r[L.cais]),
      navio: navio,
      cbo: L.cbo!=null ? clean(r[L.cbo]) : "",
      imo: L.imo!=null ? imoLimpo(clean(r[L.imo])) : "",
      comp: clean(r[L.comp]),
      calado: clean(r[L.calado]),
      agencia: clean(r[L.agencia]),
      operador: clean(r[L.operador]),
      carga: clean(r[L.carga]),
      mod: clean(r[L.mod]).toUpperCase(),
      origem: clean(r[L.origem]),
      anterior: clean(r[L.anterior]),
      proximo: clean(r[L.proximo]),
      prev: toNum(r[L.prev]),
      mov: L.mov!=null ? toNum(r[L.mov]) : 0,
      tipo: ""
    };
    s.row=idx+1; s.raw=r; s.modRaw=s.mod;
    if(s.mod!=="IMPORTAÇÃO" && s.mod!=="EXPORTAÇÃO" && !s.prev){
      var t2 = s.mod || s.carga;
      if(t2){ s.tipo = cap(t2); s.mod = ""; }
    }
    if(!/ m$/i.test(s.comp) && s.comp) s.comp += " m";
    items.push(s);
  });
  return {items:items, aviso:aviso, atualizado:atualizado};
}

function tabUrl(t){
  if(t.url) return t.url;
  return "https://docs.google.com/spreadsheets/d/"+encodeURIComponent(CONFIG.sheetId)+"/gviz/tq?tqx=out:csv&sheet="+encodeURIComponent(t.sheet);
}
function loadTab(id){
  var t = CONFIG.tabs[id];
  return fetch(tabUrl(t), {cache:"no-store"}).then(function(res){
    if(!res.ok) throw new Error("HTTP "+res.status);
    return res.text();
  }).then(function(text){
    if(/^\s*<(!doctype|html)/i.test(text)) throw new Error("login");
    var r = mapRows(parseCsv(text), t.layout);
    if(id==="desatracados") r.items = r.items.filter(recente);   /* só os últimos dias */
    return r;
  });
}

/* ===== BANCO ÚNICO (aba BANCO) =====
   Lê as colunas pelo NOME do cabeçalho, então a ordem das colunas na planilha pode mudar à vontade.
   Colunas esperadas: Situação, Previsão de Chegada, Previsão de Atracação, Atracação, Previsão Desatracação,
   Desatracação, Previsão de Cais, Cais Atracado, Navio, IMO, CBO, Compr., Calado, Agência de Navegação,
   Operador Portuário, Carga, Modalidade, Procedência / Destino da Carga, Porto Anterior, Próximo Porto,
   Tonelagem Prevista, Tonelagem Movimentada, Saldo, Tonelagem final. (Saldo é recalculado pela página.)
   DATA "Atualizado em" (topo da página): vem de uma linha da aba BANCO com Situação = ATUALIZADO e, ao lado, a data e hora
   (ex.: ATUALIZADO | 18/10/2026 14:30). Só muda quando o responsável alterar essa célula; sem essa linha a página mostra "—". */
var BCOL = {
  situacao:[/^situacao$/], navio:[/^navio/,/embarcac/], imo:[/^imo$/], cbo:[/^cbo$/],
  prevChegada:[/^previsao de chegada/], chegadaConf:[/^chegada confirmada/],
  prevAtrac:[/^previsao de atracacao/], atrac:[/^atracacao$/,/^chegada$/],
  prevSaida:[/^previsao (de )?(desatracacao|saida)/], saida:[/^desatracacao$/,/^saida$/],
  prevCais:[/^previsao de cais/], cais:[/^cais atracado/,/^cais$/],
  comp:[/^compr/], calado:[/^calado/], agencia:[/^agencia/], operador:[/^operador/], carga:[/^carga$/], mod:[/^modalidade/],
  origem:[/^proced|destino/], anterior:[/^porto anterior/], proximo:[/^proximo porto/],
  prev:[/^tonelagem prevista/], mov:[/^tonelagem movimentada/], final:[/^tonelagem final/],
  paxD:[/^passageiros desembarcados/], paxE:[/^passageiros embarcados/], triD:[/^tripulantes desembarcados/], triE:[/^tripulantes embarcados/],
  paxT:[/^passageiros em transito/], triT:[/^tripulantes em transito/]
};
function bancoCols(rows){
  for(var i=0;i<Math.min(rows.length,6);i++){
    var h = rows[i].map(normH);
    if(h.indexOf("situacao")<0 || !h.some(function(t){ return /^navio/.test(t); })) continue;
    var L = {hdr:i};
    Object.keys(BCOL).forEach(function(k){
      BCOL[k].forEach(function(re){ if(L[k]==null) h.forEach(function(t,c){ if(L[k]==null && re.test(t)) L[k] = c; }); });
    });
    return L;
  }
  return null;
}
function dataBR(v){   /* aceita 22/10/2026 07:00(:00) e 2026-10-22 07:00; devolve dd/mm/aaaa hh:mm */
  v = String(v==null?"":v).trim();
  var m = /^(\d\d\/\d\d\/\d{4})(?:[ T](\d\d:\d\d))?/.exec(v);
  if(m) return m[1]+(m[2]?" "+m[2]:"");
  m = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d:\d\d))?/.exec(v);
  return m ? m[3]+"/"+m[2]+"/"+m[1]+(m[4]?" "+m[4]:"") : "";
}
function sitDe(v){
  var t = normH(v);
  if(/^previst|^programad/.test(t)) return "previstos";
  if(/^fundead|^aguard|^ao largo/.test(t)) return "fundeados";
  if(/^desatrac/.test(t)) return "desatracados";
  if(/^atrac/.test(t)) return "atracados";
  return "";
}
function mapBanco(rows){
  var L = bancoCols(rows); if(!L) throw new Error("cabecalho");
  var by = {previstos:[], fundeados:[], atracados:[], desatracados:[]}, aviso = "", avisos = {geral:[], previstos:[], fundeados:[], atracados:[]}, resp = null, atualizado = "";
  rows.forEach(function(r, idx){
    if(idx <= L.hdr) return;
    var a = String(r[L.situacao]||"").trim();
    if(/^atualiza/.test(normH(a))){   /* linha "ATUALIZADO | 18/10/2026 14:30": a data só muda quando o responsável a altera na planilha */
      for(var k = L.situacao+1; k < r.length; k++){ var dv = dataBR(r[k]); if(dv){ atualizado = dv; break; } }
      return;
    }
    if(/^respons/.test(normH(a))){   /* linha "RESPONSÁVEL | nome | e-mail" */
      var rn = String(r[L.situacao+1]||"").trim();
      if(rn){
        resp = {nome:rn, cargo:"", email:""};
        [r[L.situacao+2], r[L.situacao+3]].forEach(function(v){ v = String(v||"").trim(); if(!v) return; if(v.indexOf("@")>=0) resp.email = v; else resp.cargo = v; });
      }
      return;
    }
    /* Avisos: coluna Situação = AVISO (geral, acima das abas) ou AVISO ATRACADOS / AVISO PREVISTOS / AVISO FUNDEADOS (só naquela aba); o texto vai na coluna ao lado. */
    var av = /^(nota|aviso)s?\s*[-:·]?\s*(previst|fundead|atracad)?/.exec(normH(a));
    if(av){
      var t = String(r[L.situacao+1]||"").trim();
      if(t){ var alvo = av[2] ? {previst:"previstos", fundead:"fundeados", atracad:"atracados"}[av[2]] : "geral"; avisos[alvo].push(t); if(alvo==="geral") aviso = t; }
      return;
    }
    var sit = sitDe(a);
    var g = function(k){ return L[k]==null ? "" : clean(r[L[k]]); };
    var d = function(k){ return L[k]==null ? "" : dataBR(r[L[k]]); };
    var navio = g("navio"); if(!sit || !navio) return;
    var prevL = sit==="previstos" || sit==="fundeados", desat = sit==="desatracados";
    var s = {
      chegada: prevL ? (d("chegadaConf") || d("prevChegada") || d("atrac")) : (d("atrac") || d("chegadaConf") || d("prevChegada")),
      atracacao: d("prevAtrac"),
      saida: desat ? (d("saida") || d("prevSaida")) : d("prevSaida"),
      cais: prevL ? (g("prevCais") || g("cais")) : (g("cais") || g("prevCais")),
      navio: navio, cbo: g("cbo"), imo: imoLimpo(g("imo")),
      comp: g("comp"), calado: g("calado"), agencia: g("agencia"), operador: g("operador"), carga: g("carga"),
      mod: g("mod").toUpperCase(), origem: g("origem"), anterior: g("anterior"), proximo: g("proximo"),
      prev: toNum(g("prev")), mov: toNum(desat ? g("final") : g("mov")), tipo: "",
      pd: toNum(g("paxD")), pe: toNum(g("paxE")), td: toNum(g("triD")), te: toNum(g("triE")), pt: toNum(g("paxT")), tt: toNum(g("triT"))   /* navio de passageiros: pessoas, não toneladas */
    };
    s.id = sit+"-"+(idx+1); s.row = idx+1; s.raw = r; s.modRaw = s.mod;
    if(s.mod!=="IMPORTAÇÃO" && s.mod!=="EXPORTAÇÃO" && !s.prev){
      var t2 = s.mod || s.carga;
      if(t2){ s.tipo = cap(t2); s.mod = ""; }
    }
    if(!/ m$/i.test(s.comp) && s.comp) s.comp += " m";
    by[sit].push(s);
  });
  if(typeof ord === "function") Object.keys(by).forEach(function(k){ by[k].sort(function(x, y){ return ord(k, x, y); }); });
  return {by:by, aviso:aviso, avisos:avisos, resp:resp, atualizado:atualizado};
}
function loadBanco(){
  var b = CONFIG.banco;
  var url = b.url || "https://docs.google.com/spreadsheets/d/"+encodeURIComponent(CONFIG.sheetId)+"/gviz/tq?tqx=out:csv&sheet="+encodeURIComponent(b.sheet);
  return fetch(url, {cache:"no-store"}).then(function(res){
    if(!res.ok) throw new Error("HTTP "+res.status);
    return res.text();
  }).then(function(text){
    if(/^\s*<(!doctype|html)/i.test(text)) throw new Error("login");
    return mapBanco(parseCsv(text));
  });
}
function refreshBanco(){
  return loadBanco().then(function(r){
    AVISOS = r.avisos; RESP = r.resp;
    var d = new Date();
    TABS.forEach(function(t){
      var items = r.by[t.id]; if(t.id==="desatracados") items = items.filter(recente);   /* só os últimos dias; o histórico fica na planilha */
      data[t.id] = {items:items, aviso:r.aviso, atualizado:r.atualizado}; errors[t.id] = false;
    });
    lastOk = p2(d.getHours())+":"+p2(d.getMinutes()); lastErr = ""; leituraOk();
  }).catch(function(e){ lastErr = String((e && e.message) || ""); falhou(); }).then(renderAll);
}
function nomeAba(id){ return (CONFIG.banco && !CONFIG.api) ? CONFIG.banco.sheet : ((CONFIG.tabs[id] || {}).sheet || "BANCO"); }

/* === INTERFACE === */
var MES = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
var HEADS = {
  rascunhos:["Berço","Embarcação","Carga","Agência","Datas","Tonelagem prevista"],
  todas:["Berço","Embarcação","Carga","Agência","Datas","Carga / tonelagem"],
  atracados:["Berço","Embarcação","Carga","Agência","Datas","Carga movimentada"],
  previstos:["Berço","Embarcação","Carga","Agência","Datas","Tonelagem prevista"],
  fundeados:["Berço","Embarcação","Carga","Agência","Datas","Carga prevista"],
  desatracados:["Berço","Embarcação","Carga","Agência","Datas","Carga movimentada"]
};
var EMPTY = {
  rascunhos:"Nenhum rascunho. Use \"+ Nova embarcação\" para começar uma previsão; ela só vai para o público quando você publicar no MEP.",
  todas:"Nenhuma embarcação no Line-up no momento.",
  atracados:"Nenhuma embarcação atracada no momento.",
  previstos:"Nenhuma embarcação prevista no momento.",
  fundeados:"Nenhuma embarcação fundeada no momento.",
  desatracados:"Nenhuma embarcação desatracada nesta lista."
};
var state = {tab:"atracados", q:"", f:{}, fopen:false};
var data = {};      /* id -> {items, aviso, atualizado} da última leitura boa */
var errors = {};    /* id -> true quando a última leitura falhou */
var lastOk = null, lastErr = "";
var RESP = null;     /* coordenador responsável lido da planilha; se não houver, vale CONFIG.responsavel */
var AVISOS = null;   /* avisos lidos da planilha: {geral:[], previstos:[], fundeados:[], atracados:[]} */

function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function $(id){return document.getElementById(id)}
function p2(n){return ("0"+n).slice(-2)}
function parseDate(s){
  var m = /^(\d\d)\/(\d\d)\/(\d{4})(?: (\d\d):(\d\d))?/.exec(s||"");
  return m ? new Date(+m[3],+m[2]-1,+m[1],+(m[4]||0),+(m[5]||0)) : null;
}
function fmt(s){
  var d = parseDate(s); if(!d) return "";
  var t = d.getDate()+" "+MES[d.getMonth()];
  if(d.getFullYear()!==new Date().getFullYear()) t += " "+d.getFullYear();
  return t+" · "+p2(d.getHours())+":"+p2(d.getMinutes());
}
function rel(s,verb){
  var d = parseDate(s); if(!d) return "";
  var h = (d - new Date())/36e5;
  if(h<=0) return "";
  var n = h<24 ? Math.max(1,Math.round(h)) : Math.round(h/24), un = h<24 ? "hora" : "dia";
  return verb+" em "+n+" "+un+(n===1 ? "" : "s");   /* 1 dia / 2 dias, 1 hora / 2 horas */
}
function num(n){return Number(n||0).toLocaleString("pt-BR")}
function modPill(m){   /* sem balão: só o texto da modalidade (usado quando não dá para saber a navegação da carga) */
  if(!m) return "";
  return '<div class="meta cargo-nav">'+String(m).split(" + ").map(function(x){ return esc(cap(x)); }).join(" + ")+'</div>';
}
function listOf(id){ return (data[id] && data[id].items) || []; }

/* IMO: tira espaços e o ".0" que a planilha às vezes coloca (9346811.0 -> 9346811) */
function imoLimpo(v){ return String(v == null ? "" : v).replace(/\s+/g, "").replace(/\.0+$/, ""); }
/* IMO vira link que abre o MAPA AO VIVO com a embarcação (nova guia). Só se o IMO tiver 6 ou 7 números.
   Para trocar o site do mapa, mude só IMO_MAPA_URL ({imo} é substituído pelo número). Alternativas:
     MarineTraffic (página da embarcação, posição mais recente): https://www.marinetraffic.com/en/ais/details/ships/imo:{imo}
     VesselFinder (mapa ao vivo; embarcação longe da costa pode aparecer com posição de dias atrás): https://www.vesselfinder.com/?imo={imo} */
var IMO_MAPA_URL = "https://www.marinetraffic.com/en/ais/details/ships/imo:{imo}";
function imoLink(imo){
  var n = imoLimpo(imo);
  if(!/^\d{6,7}$/.test(n)) return esc(n);
  return '<a class="imo-link" href="' + IMO_MAPA_URL.replace("{imo}", n) + '" target="_blank" rel="noopener noreferrer" title="Ver esta embarcação ao vivo no mapa">' + esc(n) + '</a>';
}
function dt(v){ return '<span class="dt">'+esc(fmt(v))+'</span>'; }   /* data inteira numa linha só: quem quebra é o rótulo, não a data */
/* Navio de passageiros: no lugar das toneladas, mostra quantas pessoas desembarcaram e embarcaram */
function paxEh(s){ return /passageir|cruzeir/.test(normH(s.modRaw)) || /passageir|cruzeir/.test(normH(s.tipo)); }
function paxHtml(s){
  function linha(rot, d, e, t){ return (d || e || t) ? '<div style="margin-bottom:4px"><span class="meta">'+rot+'</span>'+((d || e) ? '<div style="white-space:nowrap"><span class="sent d" title="Desembarque">↓</span><b>'+num(d)+'</b> <span class="sent e" title="Embarque">↑</span><b>'+num(e)+'</b></div>' : "")+(t ? '<div class="meta">'+num(t)+' em trânsito</div>' : "")+'</div>' : ""; }
  return linha("Passageiros", s.pd, s.pe, s.pt) + linha("Tripulantes", s.td, s.te, s.tt) || '<span class="meta">Movimentação de passageiros</span>';
}
function rowBase(s,lista){
  var prevList = lista==="rascunhos" || lista==="previstos" || lista==="fundeados", special = !!s.tipo;
  var pct = s.prev>0 ? Math.min(100,Math.round((s.mov||0)/s.prev*100)) : 0;
  var ops = opsDe(s), meta = [];   /* dados da embarcação, um embaixo do outro: nunca quebram no meio */
  function sp(r, v, mono){ return '<div><span>'+r+'</span> <b'+(mono?' class="mono"':'')+'>'+esc(v)+'</b></div>'; }
  if(s.cbo) meta.push(sp('<abbr title="Carimbo: registro que a embarcação recebe no porto a cada atracação">CBO (Carimbo)</abbr>', s.cbo, 1));
  if(imoLimpo(s.imo)) meta.push('<div><span>IMO</span> <b class="mono">'+imoLink(s.imo)+'</b></div>');
  if(s.comp) meta.push(sp("Compr.", s.comp));
  if(s.calado) meta.push(sp("Calado", s.calado));
  if(prevList && s.anterior) meta.push(sp("Último porto", s.anterior));   /* o último porto fica junto da embarcação, não do peso */
  if(ehCB(s.cais)){ var hcb = typeof cbHost === "function" ? cbHost(s) : ""; meta.push(sp("A contra bordo de", hcb || "outra embarcação")); }
  var cargo = special
    ? '<div class="cargo">'+esc(String(s.tipo).toUpperCase())+'</div>'
    : '<div class="cargo" title="'+esc(cap(s.carga)||"")+'">'+(cargaHtmlL(s,lista)||"Não informada")+'</div>'+naturezaHtml(s)+(!s.linhas&&s.origem?'<div class="meta">'+(s.mod==="IMPORTAÇÃO"?"Origem":s.mod==="EXPORTAÇÃO"?"Destino":"Origem/destino")+': '+esc(s.origem)+'</div>':'');
  var when, prog;
  if(prevList){
    var chega = rel(s.chegada,"chega");
    when = '<div>'+(lista==="fundeados"?'Chegada confirmada ':'Previsão de chegada ')+dt(s.chegada)+'</div>'+(chega?'<div class="rel">'+esc(chega)+'</div>':'')+(s.atracacao?'<div>Previsão de atracação '+dt(s.atracacao)+'</div>':'')+(s.saida?'<div>Previsão de saída '+dt(s.saida)+'</div>':'');
    prog = '<div><b>'+num(s.prev)+'</b> t</div>'+subtotHtml(s);
  } else {
    when = '<div>Atracação '+dt(s.chegada)+'</div>'+
      (s.saida?'<div>Previsão de saída '+dt(s.saida)+'</div>'+(lista==="atracados"?'<div class="rel">'+esc(rel(s.saida,"sai"))+'</div>':''):'<div class="meta">Previsão de saída não informada</div>');
    if(special || !s.prev){ prog = '<span class="meta">Sem movimentação de carga</span>'; }
    else if(lista==="fundeados"){ prog = '<div><b>'+num(s.prev)+'</b> t previstas</div>'+subtotHtml(s); }
    else { prog = '<div class="bar"><i style="width:'+pct+'%"></i></div><div><b>'+num(s.mov)+'</b> de '+num(s.prev)+' t · '+pct+'%</div><div class="meta">Saldo '+num(s.prev-(s.mov||0))+' t</div>'+subtotHtml(s); }
  }
  if(lista==="desatracados"){
    when = (s.chegada?'<div>Atracação '+dt(s.chegada)+'</div>':'')+(s.saida?'<div>Saída '+dt(s.saida)+'</div>':'<div class="meta">Saída não informada</div>');
    if(!special && (s.mov||s.prev)) prog = '<div><b>'+num(s.mov||s.prev)+'</b> t movimentadas</div>'+(s.mov ? subtotHtml(s,"m") : subtotHtml(s));
  }
  if(paxEh(s)) prog = paxHtml(s);   /* passageiros: pessoas, não toneladas */
  return '<div class="row">'+
    '<div class="c-berth berth-n'+(s.cais.length>3?' sm':'')+'"'+(ehCB(s.cais)?' title="Berço '+esc(caisBase(s.cais))+' · a contra bordo (atracada ao lado de outra embarcação)"':'')+'><small>BERÇO</small>'+(s.cais?esc(s.cais):"—")+'</div>'+
    '<div class="c-ship"><div class="ship">'+bandeiraHtml(s.nacionalidade)+esc(s.navio)+'</div><div class="specs">'+meta.join("")+'</div></div>'+
    '<div class="c-rest">'+
      '<div class="c-cargo"><span class="lab">Carga</span>'+cargo+'</div>'+
      '<div class="c-who who"><span class="lab">Agência</span><b>'+esc(s.agencia||"Não informada")+'</b>'+((special||!ops.length) && (ops.length||s.operador) ? '<span class="meta">Operador: '+esc(ops.length ? ops.join(" / ") : s.operador)+'</span>' : '')   /* sem operador (ex.: operação sem carga): não mostra nada */+'</div>'+
      '<div class="c-when when"><span class="lab">Datas</span>'+when+'</div>'+
      '<div class="c-prog prog"><span class="lab">'+esc(paxEh(s) ? "Passageiros e tripulantes" : HEADS[lista][5])+'</span>'+prog+'</div>'+
    '</div></div>';
}
/* matches() e fsort() ficam em js/filtros.js */
function todasAbas(){ return TABS.concat([{id:"todas",label:"Todas"}]); }
function tabsAtivas(){
  var m = window.LU_MODO;
  if(m === "lineup") return TABS_LU.filter(tabVisivel);
  if(m === "hist") return TABS.filter(function(t){ return t.id === "desatracados"; });
  return TABS.filter(tabVisivel);
}
/* a aba em exibição tem de existir na barra do momento (ex.: saiu do sistema e "todas" não existe na página pública) */
function ajustaAba(){
  var ids = tabsAtivas().map(function(t){ return t.id; });
  if(ids.indexOf(state.tab) < 0) state.tab = window.LU_MODO === "lineup" ? "atracados" : window.LU_MODO === "hist" ? "desatracados" : TELA_INICIAL;
}
/* junta as etapas em andamento numa lista só; cada embarcação guarda em _etapa onde está */
function montaTodas(){
  if(!ORD_ETAPA.some(function(id){ return data[id]; })){ delete data.todas; return; }
  var items = [];
  ORD_ETAPA.forEach(function(id){
    if(!data[id] || !tabVisivel({id:id})) return;
    var l = data[id].items.slice();
    if(id !== "atracados") l.sort(function(x, y){ var dx = parseDate(x.chegada), dy = parseDate(y.chegada); return dx && dy ? dx - dy : dx ? -1 : dy ? 1 : 0; });
    l.forEach(function(s){ s._etapa = id; items.push(s); });
  });
  var base = data.atracados || data.fundeados || data.previstos || {};
  data.todas = {items:items, aviso:base.aviso, atualizado:base.atualizado};
  errors.todas = !!(errors.atracados && errors.fundeados && errors.previstos);
}
function chipSit(s, h){ return h.replace('<div class="c-ship">', '<div class="c-ship"><span class="sitchip st-'+s._etapa+'">'+esc(ROT_SIT[s._etapa] || "")+'</span>'); }
function tabVisivel(t){ return t.id !== "rascunhos" || (typeof verRascunhos === "function" && verRascunhos()); }
/* Ícones das abas: traço fino, desenhados aqui mesmo (nada externo). Para trocar um, mude só o desenho da etapa. */
function icoAba(d){ return '<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>'; }
var TAB_ICO = {
  todas: icoAba('<path d="M4 6.5h16M4 12h16M4 17.5h16"/><circle cx="2.2" cy="6.5" r=".4"/><circle cx="2.2" cy="12" r=".4"/><circle cx="2.2" cy="17.5" r=".4"/>'),   /* família de ícones: o mesmo barquinho em todas as etapas, com um complemento que diz a situação */
  rascunhos: icoAba('<path d="M4.2 19.8l.9-3.9L16.6 4.4a2 2 0 0 1 2.8 2.8L7.9 18.9z"/><path d="M14.6 6.4l3 3"/>'),   /* lápis */
  previstos: icoAba('<rect x="3.5" y="5" width="17" height="15.5" rx="3.4"/><path d="M8 3.2v3.2M16 3.2v3.2"/><path d="M10.2 12.6v-1.8a.8.8 0 0 1 .8-.8h2a.8.8 0 0 1 .8.8v1.8"/><path d="M7.9 12.6h8.2l-.9 3.4a1.1 1.1 0 0 1-1.05.8h-4.3a1.1 1.1 0 0 1-1.05-.8z"/>'),   /* barco dentro do calendário */
  fundeados: icoAba('<path d="M9 9V5.4a1.2 1.2 0 0 1 1.2-1.2h3.6A1.2 1.2 0 0 1 15 5.4V9"/><path d="M5.6 9h12.8l-1.7 4.5a1.4 1.4 0 0 1-1.3.9H8.6a1.4 1.4 0 0 1-1.3-.9z"/><path d="M3 17.4c1.5 1.4 3 1.4 4.5 0s3-1.4 4.5 0 3 1.4 4.5 0 3-1.4 4.5 0M3 20.7c1.5 1.4 3 1.4 4.5 0s3-1.4 4.5 0 3 1.4 4.5 0 3-1.4 4.5 0"/>'),   /* barco sobre as ondas */
  atracados: icoAba('<path d="M5.4 12.2V8.6a1.1 1.1 0 0 1 1.1-1.1h3.6a1.1 1.1 0 0 1 1.1 1.1v3.6"/><path d="M2.6 12.2h11.2l-1.5 4.7a1.4 1.4 0 0 1-1.3.9H5.4a1.4 1.4 0 0 1-1.3-.9z"/><path d="M15.8 12.2h5.2M15.8 12.2v8"/><circle cx="16.9" cy="10.5" r="1.15" fill="currentColor" stroke="none"/>'),   /* barco junto ao cais (linha do casco) com o cabeço de amarração na ponta */
  desatracados: icoAba('<path d="M5.4 12.2V8.6a1.1 1.1 0 0 1 1.1-1.1h3.6a1.1 1.1 0 0 1 1.1 1.1v3.6"/><path d="M2.6 12.2h11.2l-1.5 4.7a1.4 1.4 0 0 1-1.3.9H5.4a1.4 1.4 0 0 1-1.3-.9z"/><path d="M16.6 13.4h5M19.2 10.8l2.6 2.6-2.6 2.6"/>')   /* barco seguindo em frente */
};
var TAB_SUB = {
  todas:"Atracadas, fundeadas e previstas, com a situação de cada uma",
  rascunhos:"Em preparação, ainda não publicadas",
  previstos:"Chegadas programadas",
  fundeados:"Aguardando atracação",
  atracados:"Embarcações nos berços",
  desatracados:"Já deixaram o cais"
};
function replay(el, cls){ if(!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
/* As abas são montadas UMA vez; depois só mudam número e seleção. Assim o bloco colorido (.tab-ind) desliza de verdade
   (a posição vem de --i e --n, e a cor da etapa de data-t na pasta) em vez de ser recriado a cada atualização. */
function renderTabs(){
  var vis = tabsAtivas(), box = $("tabs"), ids = vis.map(function(t){ return t.id; }), sig = ids.join(",");
  if(box.getAttribute("data-sig") !== sig){
    box.setAttribute("data-sig", sig);
    box.innerHTML = '<i class="tab-ind" aria-hidden="true"></i>' + vis.map(function(t){
      return '<button class="tab" role="tab" type="button" data-t="'+t.id+'" aria-controls="panel">'+(TAB_ICO[t.id]||"")+'<span class="tx"><span class="n"></span><span class="l">'+esc(t.label)+'</span></span></button>';
    }).join("");
  }
  box.className = "tabs" + (vis.length > 4 ? " t5" : "");
  var idx = 0;
  vis.forEach(function(t, i){
    var b = box.querySelector('.tab[data-t="'+t.id+'"]'); if(!b) return;
    var sel = t.id === state.tab; if(sel) idx = i;
    b.setAttribute("aria-selected", sel ? "true" : "false"); b.tabIndex = sel ? 0 : -1;
    var n = b.querySelector(".n"), d = data[t.id], v = d && d.items ? String(d.items.length) : "—";
    if(n.textContent !== v){ var primeira = n.textContent === ""; n.textContent = v; if(!primeira) replay(n, "bump"); }
  });
  box.style.setProperty("--n", vis.length); box.style.setProperty("--i", idx);
  if(window.SIS && SIS.abas){ var cont = {}; todasAbas().forEach(function(t){ var d = data[t.id]; cont[t.id] = d && d.items ? d.items.length : null; }); SIS.abas(state.tab, cont); }   /* menu do sistema: etapa atual e números */
  /* sentido da troca: para a direita se a nova aba está à direita da anterior */
  var antes = state._tabId, mudou = !!antes && antes !== state.tab;
  if(mudou){ var pi = ids.indexOf(antes); if(pi >= 0 && pi !== idx) state.dir = idx > pi ? 1 : -1; }
  state._tabId = state.tab;
  var fo = $("folder"); if(fo) fo.setAttribute("data-t", state.tab);   /* o tom da etapa (bloco ativo, pontinho e barras de progresso) vem daqui */
  var cur = todasAbas().filter(function(t){ return t.id === state.tab; })[0], tt = $("ft-t");
  if(cur && tt){
    var novoTit = tt.textContent !== cur.label;
    tt.textContent = cur.label; $("ft-s").textContent = TAB_SUB[cur.id] || "";
    if(novoTit && mudou){ replay(tt, "swap"); replay($("ft-s"), "swap"); replay($("ft-dot"), "swap"); }
  }
}
/* Troca de aba com animação: a lista atual sai para um lado, a nova entra do lado oposto (o sentido segue a direção da troca). */
function trocarAba(id){
  if(id === state.tab) return;
  var el = $("panel"), calmo = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  state.tab = id; renderTabs();
  function fim(){
    clearTimeout(state._swap); state._swap = 0;
    el.classList.remove("leaving"); el.removeAttribute("data-leave");
    renderAvisos(); renderFilters(); renderPanel();
  }
  clearTimeout(state._swap);
  if(calmo || !el.firstElementChild){ fim(); return; }
  el.classList.remove("enter"); el.setAttribute("data-leave", state.dir < 0 ? "prev" : "next"); el.classList.add("leaving");
  state._swap = setTimeout(fim, 230);
}
var BERCOS = PORTO.bercos;
function ehCB(c){ return /\/\s*CB\s*$/i.test(String(c == null ? "" : c)); }                 /* "7 / CB": a contra bordo de outra embarcação, no berço 7 */
function caisBase(c){ return String(c == null ? "" : c).replace(/\s*\/\s*CB\s*$/i, "").trim(); }
function caisKeys(c){   /* "2" -> ["2"]; "0 E 1" -> ["00-TA","1"]; "7 / CB" -> ["7"]; "5-6" -> ["5","6"]; "T-37" -> ["T-37"]; "MARINA" -> []. Vale o que for berço do desenho do porto (BERCOS). */
  var out = [];
  function tenta(t){
    var k = (t === "TA" || /^0+$/.test(t)) ? "00-TA" : (/^\d+$/.test(t) ? String(parseInt(t, 10)) : t);
    if(BERCOS.indexOf(k) < 0) return false;
    if(out.indexOf(k) < 0) out.push(k); return true;
  }
  String(c == null ? "" : c).toUpperCase().split(/[^A-Z0-9._-]+/).forEach(function(t){
    if(!t || tenta(t)) return;
    if(t.indexOf("-") > 0) t.split("-").forEach(function(p){ if(p) tenta(p); });   /* "5-6": os dois berços */
  });
  return out;
}
function renderBerths(){ if(typeof renderMapa === "function") renderMapa(); }   /* a antiga grade "Ocupação dos berços" saiu; o mapa é a ocupação */
function renderPanel(){
  var id = state.tab, el = $("panel");
  if(el.classList.contains("leaving")) return;   /* a lista anterior ainda está saindo; a troca termina em trocarAba() */
  el.classList.remove("enter");   /* animação de entrada só quando a aba muda (ou na 1ª abertura), não a cada atualização automática */
  if(data[id] && state._abaVista !== id){ state._abaVista = id; el.setAttribute("data-dir", state.dir < 0 ? "prev" : "next"); void el.offsetWidth; el.classList.add("enter"); }   /* só conta como "vista" depois que os dados chegaram */
  el.classList.remove("wide");   /* só a tabela completa usa a largura quase total da tela */
  var ms = document.getElementById("mapa-sec"); if(ms) ms.hidden = (id !== "atracados" && id !== "todas") || !(typeof mapaTem === "function" && mapaTem());
   /* mapa só faz sentido para quem está atracado */
  if(typeof syncView === "function") syncView();
  if(!data[id]){
    state.n = null; renderFsum();
    el.innerHTML = errors[id]
      ? '<div class="empty">Não foi possível ler a aba '+esc(nomeAba(id))+'. Veja a mensagem no topo da página.</div>'
      : '<div class="loading" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span><span class="loading-t">Carregando dados</span></div>';
    return;
  }
  var all = data[id].items, items = fsort(all.filter(matches));
  state.n = [items.length, all.length]; renderFsum();
  if(!items.length){
    el.innerHTML = '<div class="empty">'+(all.length ? 'Nenhuma embarcação encontrada com esses filtros.<br><button class="fclear" type="button" data-clearall>Limpar filtros</button>' : EMPTY[id])+'</div>';
    return;
  }
  if(viewOf(id)==="tabela"){ el.innerHTML = tabelaHtml(id, items) + legendaHtml(items); el.classList.add("wide"); return; }
  var ed = typeof EDIT !== "undefined" && EDIT.on;   /* editor logado: coluna extra "Botões de ação" */
  el.innerHTML = '<div class="row head'+(ed ? ' ed' : '')+'">'+HEADS[id].map(function(h){return '<div>'+h+'</div>'}).join("")+(ed ? '<div class="h-acts">Botões de ação</div>' : '')+'</div>' +
    (id === "todas" ? gruposTodas(items) : items.map(function(s){ return row(s,id); }).join("")) + legendaHtml(items);
}
/* "Todas": uma faixa de título por situação (Atracadas, Fundeadas, Previstas, Rascunhos). Dentro de cada faixa vale a ordem escolhida nos filtros. */
function gruposTodas(items){
  return ORD_ETAPA.map(function(et){
    var g = items.filter(function(s){ return s._etapa === et; }); if(!g.length) return "";
    return '<div class="grp-t st-'+et+'" role="heading" aria-level="3"><span class="sitchip st-'+et+'">'+esc(ROT_SIT[et] || et)+'</span><b>'+g.length+'</b></div>' + g.map(function(s){ return row(s, et); }).join("");
  }).join("");
}
function avisoHtml(rot, txt){
  if(txt === txt.toUpperCase()){ txt = txt.toLowerCase(); txt = txt.charAt(0).toUpperCase()+txt.slice(1); }
  return '<div class="aviso"><strong>'+esc(rot)+'</strong><span>'+esc(txt)+'</span></div>';
}
function renderAvisos(){
  var ger = AVISOS ? AVISOS.geral : (data.atracados && data.atracados.aviso ? [data.atracados.aviso] : []);
  if(window.Comunicado) Comunicado.mostrar(ger);   /* janela de destaque (js/comunicado.js) */
  var lista = AVISOS && AVISOS[state.tab] ? AVISOS[state.tab] : [];
  var nome = todasAbas().filter(function(t){ return t.id===state.tab; })[0];
  var ta = $("tabnotice"); ta.hidden = !lista.length;
  ta.innerHTML = lista.map(function(t){ return avisoHtml("Aviso · "+(nome?nome.label:""), t); }).join("");
}
var ICO_MAIL = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>';
var ICO_TEL = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>';
function telHref(t){ var d = String(t||"").replace(/\D/g,""); return "tel:"+(d.length>=10 && d.slice(0,2)!=="55" ? "+55" : "+")+d; }
/* Gaveta de informações (celular): responsável + contatos, em botões que ligam / escrevem / abrem o mapa */
function pill(href, ico, txt, ext){ return '<a class="ms-btn" href="'+href+'"'+(ext?' target="_blank" rel="noopener noreferrer"':'')+'>'+ico+'<span>'+esc(txt)+'</span></a>'; }
function renderSheetResp(rp){
  var box = $("ms-resp"); box.hidden = !(rp && rp.nome);
  if(box.hidden) return;
  var ini = rp.nome.split(/\s+/).filter(Boolean); ini = (ini[0].charAt(0) + (ini.length>1 ? ini[ini.length-1].charAt(0) : "")).toUpperCase();
  $("ms-av").textContent = ini; $("ms-rn").textContent = rp.nome; $("ms-rc").textContent = rp.cargo || "";
  var l = [];
  if(rp.telefone) l.push(pill(telHref(rp.telefone), ICO_TEL, rp.telefone));
  if(rp.email) l.push(pill("mailto:"+esc(rp.email), ICO_MAIL, rp.email));
  $("ms-rl").innerHTML = l.join(""); $("ms-rl").hidden = !l.length;
}
function renderSheetPorto(){
  $("ms-setor").textContent = CONFIG.setor || "";
  var a = $("ms-end"); a.textContent = (CONFIG.endereco || "").replace(/(\d{5})-(\d{3})/, "$1‑$2");   /* hífen sem quebra: o CEP não parte no meio */ a.hidden = !CONFIG.endereco;
  a.href = "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(CONFIG.endereco || "");
  var l = [];
  if(CONFIG.telefones) l.push(pill(telHref(CONFIG.telefones), ICO_TEL, CONFIG.telefones));
  if(CONFIG.emails) l.push(pill("mailto:"+esc(CONFIG.emails), ICO_MAIL, CONFIG.emails));
  $("ms-pl").innerHTML = l.join("");
}
function sheet(open){
  var s = $("msheet"), b = $("btn-info");
  if(open){ s.hidden = false; requestAnimationFrame(function(){ s.classList.add("on"); }); document.documentElement.classList.add("ms-lock"); b.setAttribute("aria-expanded","true"); var x = s.querySelector(".ms-x"); if(x) x.focus(); }
  else { s.classList.remove("on"); document.documentElement.classList.remove("ms-lock"); b.setAttribute("aria-expanded","false"); setTimeout(function(){ if(!s.classList.contains("on")) s.hidden = true; }, 260); b.focus(); }
}
$("btn-info").addEventListener("click", function(){ sheet(true); });
$("msheet").addEventListener("click", function(e){ if(e.target.closest("[data-close]")) sheet(false); });
document.addEventListener("keydown", function(e){ if(e.key === "Escape" && !$("msheet").hidden) sheet(false); });
/* sombra do cabeçalho só depois que a página rola */
(function(){ var t = document.querySelector(".top"), on = false;
  function f(){ var v = window.scrollY > 4; if(v !== on){ on = v; t.classList.toggle("stuck", v); } }
  window.addEventListener("scroll", f, {passive:true}); f(); })();
/* Alturas do cabeçalho fixo (e do aviso de erro, se houver): o menu de situações se apoia nelas (ver abas.css) */
function syncTop(){
  var t = document.querySelector(".top"), w = $("warn"), root = document.documentElement.style;
  var h = t ? t.offsetHeight : 0;
  root.setProperty("--top-h", h+"px");
  root.setProperty("--hdr-h", (h + (w && !w.hidden ? w.offsetHeight : 0))+"px");
}
syncTop(); window.addEventListener("resize", syncTop); window.addEventListener("load", syncTop);
if(window.ResizeObserver){ var _ro = new ResizeObserver(syncTop); _ro.observe(document.querySelector(".top")); _ro.observe($("warn")); }
/* a dica "deslize" do mapa some assim que a pessoa mexe nele */
(function(){ var w = document.querySelector(".mapa-wrap"), c = document.querySelector(".mapa-card"); if(w && c) w.addEventListener("scroll", function(){ c.classList.add("moved"); }, {once:true, passive:true}); })();
function renderHead(){
  var base = data.atracados || data.previstos || null;
  var stampTxt = (base && base.atualizado) || "—";
  $("stamp").textContent = stampTxt;
  $("stamp-m").textContent = stampTxt; $("ms-stamp").textContent = stampTxt;
  renderAvisos();
  var rp = RESP || CONFIG.responsavel, rb = $("resp"); rb.hidden = !(rp && rp.nome);
  renderSheetResp(rp);
  if(!rb.hidden){
    $("resp-n").textContent = rp.nome;
    $("resp-c").textContent = rp.cargo ? " · "+rp.cargo : "";
    var ct = [];
    if(rp.email) ct.push('<a class="ct" href="mailto:'+esc(rp.email)+'">'+ICO_MAIL+esc(rp.email)+'</a>');
    if(rp.telefone) ct.push('<a class="ct" href="'+telHref(rp.telefone)+'">'+ICO_TEL+esc(rp.telefone)+'</a>');
    $("resp-ct").innerHTML = ct.join(""); $("resp-ct").hidden = !ct.length;
  }
  var bad = TABS.filter(function(t){return errors[t.id] && tabVisivel(t)}).map(function(t){return nomeAba(t.id)}).filter(function(n,i,a){return a.indexOf(n)===i});
  var w = $("warn");
  $("live").classList.toggle("off", bad.length > 0);   /* pontinho âmbar quando a última leitura falhou */
  if(bad.length){
    w.hidden = false;
    $("warn-t").textContent = "Não foi possível ler "+(bad.length>1?"as abas ":"a aba ")+bad.join(", ")+". Confira se a planilha está compartilhada como \"Qualquer pessoa com o link\" (leitor) e se o nome da aba está igual ao da planilha."+(lastErr==="cabecalho"?" A primeira linha da aba precisa ter as colunas Situação e Nome da Embarcação.":"")+(lastOk?" Os dados abaixo são da última leitura, às "+lastOk+".":"");
  } else w.hidden = true;
}
function renderAll(){ montaTodas(); ajustaAba(); renderHead(); syncTop(); renderTabs(); renderBerths(); renderFilters(); renderPanel(); }

/* Falha de leitura NÃO vira aviso vermelho na hora. Ao voltar de outro app/aba a rede ainda está acordando e várias leituras
   (volta à aba, relógio automático, nova tentativa) falham juntas por alguns segundos. Por isso:
   · só existe UMA leitura por vez (as demais esperam);
   · a falha é contada por TEMPO: o aviso só aparece se nada for lido por mais de 45 s (ou se ainda não há nenhum dado para mostrar);
   · enquanto falha, tenta de novo sozinho (3 s, 6 s, 9 s, 10 s...). */
var PACIENCIA_MS = 45000;
var falhas = 0, _retry = null, _t0 = 0, _lendo = false, _de = 0, _pend = false;
function leituraOk(){ falhas = 0; _t0 = 0; clearTimeout(_retry); }
function falhou(){
  falhas++; if(!_t0) _t0 = Date.now();
  var persiste = Date.now() - _t0 > PACIENCIA_MS;
  TABS.forEach(function(t){ errors[t.id] = !data[t.id] || persiste; });
  clearTimeout(_retry); _retry = setTimeout(refresh, Math.min(10, 3 * falhas) * 1000);
}
function refresh(){
  if(_lendo && Date.now() - _de < 20000){ _pend = true; return Promise.resolve(); }   /* já há uma leitura em andamento */
  _lendo = true; _de = Date.now();
  function fim(){ _lendo = false; if(_pend){ _pend = false; refresh(); } }
  return Promise.resolve(lerAgora()).then(fim, fim);
}
function lerAgora(){
  if(CONFIG.api) return refreshApi();
  if(CONFIG.banco) return refreshBanco();
  var jobs = TABS.map(function(t){
    return loadTab(t.id).then(function(r){ data[t.id] = r; errors[t.id] = false; return true; },
                              function(){ errors[t.id] = !data[t.id]; return false; });
  });
  return Promise.all(jobs).then(function(oks){
    if(oks.some(Boolean)){ var d = new Date(); lastOk = p2(d.getHours())+":"+p2(d.getMinutes()); leituraOk(); }
    else falhou();
    renderAll();
  });
}

$("tabs").addEventListener("click",function(e){
  var b = e.target.closest(".tab"); if(!b) return;
  trocarAba(b.getAttribute("data-t"));
});
$("tabs").addEventListener("keydown",function(e){   /* setas, Home e End percorrem as abas */
  var k = e.key; if(k !== "ArrowLeft" && k !== "ArrowRight" && k !== "Home" && k !== "End") return;
  var bs = Array.prototype.slice.call($("tabs").querySelectorAll(".tab")), i = bs.indexOf(document.activeElement); if(i < 0) return;
  e.preventDefault();
  i = k === "Home" ? 0 : k === "End" ? bs.length - 1 : (i + (k === "ArrowRight" ? 1 : -1) + bs.length) % bs.length;
  trocarAba(bs[i].getAttribute("data-t")); bs[i].focus();
});
$("q").addEventListener("input",function(e){ state.q = e.target.value.trim().toLowerCase(); renderPanel(); });
(function(){
  var row = document.querySelector(".tools-row"), q = $("q"), x = $("q-x");
  function celular(){ return window.matchMedia && window.matchMedia("(max-width:700px)").matches; }
  function fechar(limpar){ row.classList.remove("busca-on"); if(limpar && q.value){ q.value = ""; state.q = ""; renderPanel(); } }
  q.addEventListener("focus", function(){ if(celular()) row.classList.add("busca-on"); });
  q.addEventListener("blur", function(){ if(!q.value) setTimeout(function(){ if(document.activeElement !== q) fechar(false); }, 150); });
  x.addEventListener("click", function(){ fechar(true); q.blur(); });
})();
document.addEventListener("visibilitychange",function(){ if(!document.hidden) refresh(); });

function renderRodape(){   /* endereço, telefone, setor e e-mail do rodapé; roda de novo quando a configuração do porto muda */
  $("f-end").textContent = CONFIG.endereco || "";
  $("f-tel").innerHTML = CONFIG.telefones ? '<a href="'+telHref(CONFIG.telefones)+'">'+esc(CONFIG.telefones)+'</a>' : "";
  $("f-setor").textContent = CONFIG.setor || "";
  if(CONFIG.emails){ $("f-mail").innerHTML = '<a href="mailto:'+esc(CONFIG.emails)+'">'+esc(CONFIG.emails)+'</a>'; $("f-mail-box").hidden = false; }
  else $("f-mail-box").hidden = true;
}
renderRodape();
renderSheetPorto();
state.tab = TELA_INICIAL;
var h0 = (location.hash||"").replace("#","");
if(h0 !== "rascunhos" && TABS.some(function(t){return t.id===h0})) state.tab = h0;
renderAll();
refresh();
setInterval(refresh, Math.max(15, CONFIG.refreshSeconds)*1000);

/* Girar o aparelho ou redimensionar a janela cruzando os 700px troca o layout (cartões do celular x tabela do computador) */
if(window.matchMedia){ var _mq = window.matchMedia("(max-width:700px)"); (_mq.addEventListener ? _mq.addEventListener("change", function(){ renderAll(); }) : _mq.addListener(function(){ renderAll(); })); }
