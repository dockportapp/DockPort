/* =====================================================================================
   IMPORTADOR DE DOCUMENTOS (js/importador-docs.js)
   Menu EDI: três importações, todas com tela de conferência ANTES de gravar.
     1) XML SDPv2 da ANTAQ  -> lotes (CE Mercante) da escala: fluxo, natureza, NCM, portos, peso, operador
     2) CSV/XLSX do CCT (Siscomex) -> documento de saída (DUIMP, DI, DTA, DUE) e situação aduaneira de cada CE
     3) XML de NF-e / CT-e   -> documento fiscal, placa/transportadora, vínculo com o lote e agendamento no Pré-Gate
   O arquivo é lido AQUI, no navegador (nada do arquivo sobe cru). O servidor (apps-script/Code.gs, ação importar_documentos)
   responde duas vezes: primeiro só SIMULA (devolve linha a linha o que vai acontecer), depois, com confirmar:true, grava.
   Regras de negócio (natureza, trava aduaneira, upsert) ficam no servidor, num lugar só. Aqui ficam: leitura dos formatos,
   normalização (CE sem zero à esquerda, documentos, portos, NCM) e a tela.
   Depende de edit.js (post, dlg, toast, say, EDIT), app.js (esc) e, opcionalmente, ncm.js (descrição do NCM).
   ===================================================================================== */
var IMPDOC = (function(){
  var $ = function(id){ return document.getElementById(id); };
  var TIPOS = {
    "imp-sdp": {tipo:"sdp",    nome:"Importar Escala/Cargas (XML SDPv2 ANTAQ)",       accept:".xml,text/xml", multi:false, ajuda:"Arquivo XML do SDP da ANTAQ (escala da embarcação). Cria ou atualiza os lotes de cada CE Mercante. Nada é gravado antes da sua conferência."},
    "imp-cct": {tipo:"cct",    nome:"Atualizar Liberações (CSV/XLSX CCT Siscomex)",   accept:".csv,.txt,.xlsx", multi:false, ajuda:"Planilha exportada do Portal Único Siscomex (estoque / entregas do CCT). Atualiza o documento de saída (DUIMP, DI, DTA, DUE) e a situação aduaneira de cada CE: Liberado ou Bloqueado."},
    "imp-nfe": {tipo:"fiscal", nome:"Importar NF-e / CT-e (XML Fiscal)",              accept:".xml,text/xml", multi:true,  ajuda:"XML de nota fiscal (ou conhecimento de transporte) enviado pelo despachante ou transportador. Vincula ao lote pelo DUIMP, DI ou CE citado na nota e pode criar o agendamento no Pré-Gate com a placa."}
  };

  /* ---------------------------------------------------------------- utilidades */
  function sem(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
  function dig(t){ return String(t == null ? "" : t).replace(/\D/g, ""); }
  function ceNorm(t){ return dig(t).replace(/^0+/, ""); }   /* 072605031632404 -> 72605031632404 (o servidor repete esta regra) */
  function num(t){
    var s = String(t == null ? "" : t).trim().replace(/\s/g, ""); if(!s) return 0;
    if(s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", "."); else if((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
    var n = parseFloat(s); return isFinite(n) ? n : 0;
  }
  function dhBr(s){ var m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/.exec(s || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] + " " + m[4] + ":" + m[5] : (s || ""); }
  function t3(n){ return Number(n || 0).toLocaleString("pt-BR", {maximumFractionDigits:3}); }
  function E(s){ return typeof esc === "function" ? esc(s) : String(s == null ? "" : s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }

  /* ---------------------------------------------------------------- leitura de arquivos */
  function lerBuffer(f){ return new Promise(function(ok, no){ var r = new FileReader(); r.onload = function(){ ok(r.result); }; r.onerror = function(){ no(new Error("Não consegui ler o arquivo " + f.name + ".")); }; r.readAsArrayBuffer(f); }); }
  function decodifica(buf){   /* UTF-8; se não for, Windows-1252 (planilhas do Excel em português) */
    var u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), txt;
    try { txt = new TextDecoder("utf-8", {fatal:true}).decode(u8); } catch(e){ txt = new TextDecoder("windows-1252").decode(u8); }
    return txt.replace(/^\uFEFF/, "");
  }
  function xmlDe(texto){
    var doc = new DOMParser().parseFromString(texto, "text/xml");
    if(doc.getElementsByTagName("parsererror").length) throw new Error("O arquivo não é um XML válido.");
    return doc;
  }
  /* o XML do governo usa namespace: procura sempre pelo nome local */
  function filhos(el, nome){ var r = []; if(!el) return r; for(var n = el.firstChild; n; n = n.nextSibling) if(n.nodeType === 1 && (n.localName || n.nodeName.replace(/^.*:/, "")) === nome) r.push(n); return r; }
  function filho(el, nome){ return filhos(el, nome)[0] || null; }
  function desc(el, nome){ if(!el) return null; var l = el.getElementsByTagNameNS("*", nome); return l.length ? l[0] : null; }
  function txt(el){ return el ? String(el.textContent || "").trim() : ""; }
  function val(el, nomes){   /* primeiro filho direto com algum dos nomes; depois, qualquer descendente */
    if(!el) return ""; if(typeof nomes === "string") nomes = [nomes];
    for(var i = 0; i < nomes.length; i++){ var f = filho(el, nomes[i]); if(f && txt(f)) return txt(f); }
    for(var j = 0; j < nomes.length; j++){ var d = desc(el, nomes[j]); if(d && txt(d)) return txt(d); }
    return "";
  }
  function caminho(el, nomes){ for(var i = 0; i < nomes.length && el; i++) el = filho(el, nomes[i]); return el; }

  /* ---------------------------------------------------------------- 1) XML SDPv2 (ANTAQ) */
  function parseSdp(doc){
    var at = desc(doc, "Atracacao");
    if(!at) throw new Error("Este arquivo não parece ser do SDP da ANTAQ (não tem a marcação Atracacao).");
    var A = {numero:val(at, "NumeroAtracacao"), imo:val(at, ["IMON", "IMO"]), berco:val(at, "LocalAtracacao"), agente:dig(val(at, "CnpjAgente")), armador:dig(val(at, ["CnpjCodigoArmador", "CnpjArmador"])),
      chegada:val(at, "DataHoraChegada"), atracacao:val(at, "DataHoraAtracacao"), desatracacao:val(at, "DataHoraDesatracacao"), viagem:val(at, ["NumeroViagem", "Viagem", "NumViagem"]), inicioOp:val(at, "DataHoraInicioOperacao"), terminoOp:val(at, "DataHoraTerminoOperacao")};
    var todas = Array.prototype.slice.call(doc.getElementsByTagNameNS("*", "Carga")), semCe = 0;
    var cargas = todas.map(function(c){
      return {ce:val(c, "CEMercante"), sentido:val(c, ["Sentido", "SentidoCarga"]), nav:val(c, ["Navegacao", "TipoNavegacao"]), cod:dig(val(c, "CodigoCarga")), peso:num(val(c, "PesoCargaBruta")),
        cnpj:dig(val(c, "CnpjOperador")), tri_orig:val(c, "TrigramaPortoOrigem"), tri_dest:val(c, "TrigramaPortoDestino")};
    }).filter(function(c){ if(!ceNorm(c.ce)){ semCe++; return false; } return true; });
    return {atracacao:A, cargas:cargas, semCe:semCe};
  }

  /* portos: data/portos.json = {p:[[UN/LOCODE, NOME, [apelidos]]]}. O arquivo da ANTAQ traz o trigrama; se for só 3 letras pode casar com mais de um porto. */
  var PORTOS = null;
  function portosCarregar(){
    if(PORTOS) return Promise.resolve(PORTOS);
    return fetch("data/portos.json").then(function(r){ if(!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function(j){ PORTOS = j.p || []; return PORTOS; }, function(){ PORTOS = []; return PORTOS; });
  }
  function portoDe(tri){
    var t = String(tri || "").toUpperCase().replace(/[^A-Z]/g, ""); if(!t) return {txt:"", aviso:""};
    var ach = (PORTOS || []).filter(function(p){ return t.length === 5 ? p[0] === t : t.length === 3 ? p[0].slice(2) === t : false; });
    if(!PORTOS || !PORTOS.length) return {txt:t, aviso:""};   /* tabela não carregou: segue com o trigrama */
    if(ach.length > 1){ var br = ach.filter(function(p){ return /^BR/.test(p[0]); }); if(br.length === 1) ach = br; }
    if(ach.length === 1) return {txt:(ach[0][0] + " " + ach[0][1]).slice(0, 40), aviso:""};
    return {txt:t, aviso:ach.length ? "Porto " + t + " é ambíguo na tabela (" + ach.slice(0, 3).map(function(p){ return p[0]; }).join(", ") + "…): gravado só o código." : "Porto " + t + " não está em data/portos.json: gravado só o código."};
  }
  function ncmTexto(cod){   /* descrição do código da carga (4 dígitos = posição, 8 = NCM), para a conferência */
    if(!cod || typeof NCM === "undefined" || !NCM.pronto || !NCM.pronto()) return "";
    try { var r = NCM.buscar(cod, {max:1}); var it = r.itens[0]; if(!it) return ""; return cod.length >= 8 ? NCM.rotulo(it) : NCM.posicao(it); } catch(e){ return ""; }
  }

  /* ---------------------------------------------------------------- 2) planilha CCT (CSV ou XLSX) */
  function parseCsv(texto){
    var prim = texto.split(/\r?\n/)[0] || "", cont = function(c){ return (prim.match(new RegExp(c === "\t" ? "\\t" : "\\" + c, "g")) || []).length; };
    var sep = ";"; if(cont(",") > cont(";") && cont(",") >= cont("\t")) sep = ","; if(cont("\t") > cont(";") && cont("\t") > cont(",")) sep = "\t";
    var rows = [], row = [], cel = "", asp = false;
    for(var i = 0; i < texto.length; i++){
      var ch = texto[i];
      if(asp){ if(ch === '"'){ if(texto[i + 1] === '"'){ cel += '"'; i++; } else asp = false; } else cel += ch; }
      else if(ch === '"') asp = true;
      else if(ch === sep){ row.push(cel); cel = ""; }
      else if(ch === "\n" || ch === "\r"){ if(ch === "\r" && texto[i + 1] === "\n") i++; row.push(cel); cel = ""; if(row.some(function(x){ return String(x).trim() !== ""; })) rows.push(row); row = []; }
      else cel += ch;
    }
    row.push(cel); if(row.some(function(x){ return String(x).trim() !== ""; })) rows.push(row);
    return rows;
  }
  /* XLSX = ZIP de XMLs. Leitor mínimo (sem biblioteca): diretório central + inflate nativo do navegador (DecompressionStream). */
  function inflar(dados){
    if(typeof DecompressionStream === "undefined") return Promise.reject(new Error("Este navegador não abre .xlsx. Salve a planilha como CSV e importe de novo."));
    return new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer().then(function(b){ return new Uint8Array(b); });
  }
  function zipEntradas(buf){
    var u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), eocd = -1;
    for(var i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if(dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; }
    if(eocd < 0) throw new Error("O arquivo não é um .xlsx válido.");
    var n = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true), out = {};
    for(var k = 0; k < n; k++){
      if(dv.getUint32(p, true) !== 0x02014b50) break;
      var metodo = dv.getUint16(p + 10, true), comp = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      var nome = new TextDecoder("utf-8").decode(u8.subarray(p + 46, p + 46 + nl)); out[nome] = {metodo:metodo, comp:comp, lo:lo};
      p += 46 + nl + el + cl;
    }
    out._u8 = u8; out._dv = dv; return out;
  }
  function zipLer(z, nome){
    var e = z[nome]; if(!e) return Promise.resolve(null);
    var lo = e.lo, ini = lo + 30 + z._dv.getUint16(lo + 26, true) + z._dv.getUint16(lo + 28, true), dados = z._u8.subarray(ini, ini + e.comp);
    return (e.metodo === 0 ? Promise.resolve(dados) : inflar(dados)).then(function(b){ return decodifica(b); });
  }
  function colIdx(ref){ var m = /^([A-Z]+)/.exec(ref || ""), n = 0; if(!m) return 0; for(var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }
  function lerXlsx(buf){
    var z = zipEntradas(buf), folhas = Object.keys(z).filter(function(k){ return /^xl\/worksheets\/[^\/]+\.xml$/.test(k); }).sort();
    if(!folhas.length) throw new Error("Não achei nenhuma planilha dentro do .xlsx.");
    var folha = z["xl/worksheets/sheet1.xml"] ? "xl/worksheets/sheet1.xml" : folhas[0];
    return Promise.all([zipLer(z, "xl/sharedStrings.xml"), zipLer(z, folha)]).then(function(r){
      var sst = [];
      if(r[0]) Array.prototype.forEach.call(xmlDe(r[0]).getElementsByTagNameNS("*", "si"), function(si){
        sst.push(Array.prototype.filter.call(si.getElementsByTagNameNS("*", "t"), function(t){ return !(t.parentNode && t.parentNode.localName === "rPh"); }).map(function(t){ return t.textContent; }).join(""));
      });
      var rows = [];
      Array.prototype.forEach.call(xmlDe(r[1]).getElementsByTagNameNS("*", "row"), function(rw){
        var linha = [];
        Array.prototype.forEach.call(rw.getElementsByTagNameNS("*", "c"), function(c){
          var t = c.getAttribute("t"), v = desc(c, "v"), vv = v ? v.textContent : "", s;
          if(t === "s") s = sst[+vv] || ""; else if(t === "inlineStr") s = txt(desc(c, "is")); else s = vv;
          linha[colIdx(c.getAttribute("r"))] = s;
        });
        for(var i = 0; i < linha.length; i++) if(linha[i] == null) linha[i] = "";
        if(linha.some(function(x){ return String(x).trim() !== ""; })) rows.push(linha);
      });
      return rows;
    });
  }
  /* cabeçalhos do Siscomex mudam de nome entre telas: o sistema sugere as colunas e quem importa confirma */
  var CAMPOS_CCT = [
    ["ce", "CE Mercante / identificação", /ce.?mercante|numero do ce|^ce$|\bce\b|identificacao|conhecimento/],
    ["tipo", "Tipo do documento de saída", /tipo.*(documento|doc).*(saida|entrega)|tipo do documento|tipo doc/],
    ["doc", "Documento de saída (número)", /(documento|doc).*(saida|entrega)|numero.*(documento|doc)|^documento$|duimp|\bdi\b/],
    ["sit", "Situação", /situacao|status|desembaraco/],
    ["blq", "Bloqueio (opcional)", /bloqueio|bloqueada|retencao|impedimento/]
  ];
  function sugereColunas(cab){
    var m = {}, usadas = {};
    CAMPOS_CCT.forEach(function(c){
      for(var i = 0; i < cab.length; i++) if(!usadas[i] && c[2].test(sem(cab[i]))){ m[c[0]] = i; usadas[i] = 1; break; }
      if(m[c[0]] == null) m[c[0]] = -1;
    });
    return m;
  }
  function acharCabecalho(rows){   /* o cabeçalho pode vir depois de linhas de título do relatório */
    for(var i = 0; i < Math.min(rows.length, 15); i++) if(rows[i].some(function(c){ return /ce.?mercante|\bce\b|identificacao|conhecimento/.test(sem(c)); }) && rows[i].filter(function(c){ return String(c).trim(); }).length >= 2) return i;
    return 0;
  }
  function tipoDoc(s){ var t = sem(s); return /duimp/.test(t) ? "DUIMP" : /^di$|declaracao de importacao|\bdi\b/.test(t) ? "DI" : /dta|transito aduaneiro/.test(t) ? "DTA" : /\bdue\b|exportacao/.test(t) ? "DUE" : ""; }
  function docDeTexto(s){   /* "DUIMP 26BR0002482316-4", "DI 26/0789403-3", "DTA 123..." numa célula só */
    s = String(s || ""); var m;
    if((m = /\b(DTA|DUE)\b\D*([A-Z0-9\/.\-]{6,})/i.exec(s))) return {tipo:m[1].toUpperCase(), numero:m[2]};   /* a palavra vem primeiro: o número de uma DTA parece o de uma DI */
    if((m = /\b\d{2}BR\d{10}-?\d\b/i.exec(s))) return {tipo:"DUIMP", numero:m[0]};
    if((m = /\b\d{2}\/?\d{7}-?\d\b/.exec(s)) && !/\d{12,}/.test(s)) return {tipo:"DI", numero:m[0]};
    return {tipo:"", numero:s.trim()};
  }
  function statusDe(sit, blq, temColBlq){
    var s = sem(sit), b = sem(blq);
    if(/^(sim|s|1|true|ativo|bloquead)/.test(b) || /bloquead|retid|retenc|impedid/.test(s)) return "BLOQUEADO";
    if(/desembaracad|liberad|entregue|autorizad|apto|desbloquead/.test(s)) return "LIBERADO";
    return "PENDENTE";
  }
  function itensCct(rows, hdr, m){
    var out = [];
    for(var i = hdr + 1; i < rows.length; i++){
      var r = rows[i], bruto = m.ce >= 0 ? String(r[m.ce] == null ? "" : r[m.ce]).trim() : "", aviso = "";
      if(!bruto && !(m.doc >= 0 && r[m.doc])) continue;
      if(/e\+/i.test(bruto)){ aviso = "CE em notação científica (" + bruto + "): exporte a coluna como texto."; bruto = ""; }
      var ce = (bruto.match(/\d{14,15}/) || [dig(bruto)])[0] || "";
      var dtxt = m.doc >= 0 ? String(r[m.doc] == null ? "" : r[m.doc]).trim() : "", tp = m.tipo >= 0 ? tipoDoc(r[m.tipo]) : "", d = docDeTexto(dtxt);
      out.push({linha:i + 1, ce:ce, tipo_doc:tp || d.tipo, numero:d.numero, status:statusDe(m.sit >= 0 ? r[m.sit] : "", m.blq >= 0 ? r[m.blq] : "", m.blq >= 0), sit_original:m.sit >= 0 ? String(r[m.sit] || "") : "", aviso:aviso});
    }
    return out;
  }

  /* ---------------------------------------------------------------- 3) NF-e / CT-e */
  function candidatos(texto, excluir){
    var out = [], vistos = {}, add = function(t, v){ var k = t + v; if(!vistos[k]){ vistos[k] = 1; out.push({tipo:t, valor:v}); } };
    (texto.match(/\b\d{2}BR\d{10,12}(?:-\d)?\b/ig) || []).forEach(function(v){ add("DUIMP", v.toUpperCase()); });
    (texto.match(/\b\d{2}\/\d{7}-\d\b/g) || []).forEach(function(v){ add("DI", v); });
    (texto.match(/\b0?\d{14}\b/g) || []).forEach(function(v){ if(excluir.indexOf(dig(v)) < 0) add("CE", ceNorm(v)); });   /* CNPJ também tem 14 dígitos: o do emitente/destinatário não conta */
    return out;
  }
  function parseFiscal(doc, arquivo){
    var inf = desc(doc, "infNFe"), cte = desc(doc, "infCte"), d;
    if(inf){
      var ide = filho(inf, "ide"), emit = filho(inf, "emit"), dest = filho(inf, "dest"), tot = caminho(inf, ["total", "ICMSTot"]), tr = filho(inf, "transp");
      var chave = dig(inf.getAttribute("Id")) || dig(val(doc, "chNFe")), dets = filhos(inf, "det"), ncms = [], cfops = [];
      dets.forEach(function(x){ var pr = filho(x, "prod"), n = dig(val(pr, "NCM")), c = dig(val(pr, "CFOP")); if(n && ncms.indexOf(n) < 0) ncms.push(n); if(c) cfops.push(c); });
      var pesoB = filhos(tr, "vol").reduce(function(s, v){ return s + num(val(v, "pesoB")); }, 0), veic = filho(tr, "veicTransp");
      var infCpl = val(filho(inf, "infAdic"), "infCpl") + " " + filhos(filho(inf, "infAdic"), "obsCont").map(function(o){ return txt(o); }).join(" ");
      var ec = dig(val(emit, ["CNPJ", "CPF"])), dc = dig(val(dest, ["CNPJ", "CPF"]));
      d = {tipo:"NF-e", chave:chave, numero:val(ide, "nNF"), emit_cnpj:ec, emit_nome:val(emit, "xNome"), dest_cnpj:dc, dest_nome:val(dest, "xNome"), valor:num(val(tot, "vNF")), ncms:ncms, ncm1:ncms[0] || "",
        peso_kg:pesoB, transp_nome:val(caminho(tr, ["transporta"]), "xNome"), placa:String(val(veic, "placa")).toUpperCase().replace(/[^A-Z0-9]/g, ""), uf_placa:val(veic, "UF"),
        reboques:filhos(tr, "reboque").map(function(r){ return String(val(r, "placa")).toUpperCase().replace(/[^A-Z0-9]/g, ""); }).filter(Boolean),
        cfopTipo:cfops.length && cfops.every(function(c){ return c[0] === "7"; }) ? "exportacao" : cfops.some(function(c){ return c[0] === "3"; }) ? "importacao" : "nacional", infCpl:infCpl.trim()};
      d.candidatos = candidatos(infCpl, [ec, dc]);
    } else if(cte){
      var ide2 = filho(cte, "ide"), em = filho(cte, "emit"), de = filho(cte, "dest"), ic = filho(cte, "infCTeNorm"), carga = filho(ic || cte, "infCarga"), obs = val(filho(cte, "compl"), "xObs");
      var peso = filhos(carga, "infQ").reduce(function(s, q){ return s + (/kg|01/i.test(val(q, "cUnid") + " " + val(q, "tpMed")) || /peso/i.test(val(q, "tpMed")) ? num(val(q, "qCarga")) : 0); }, 0);
      var ec2 = dig(val(em, ["CNPJ", "CPF"])), dc2 = dig(val(de, ["CNPJ", "CPF"]));
      d = {tipo:"CT-e", chave:dig(cte.getAttribute("Id")) || dig(val(doc, "chCTe")), numero:val(ide2, "nCT"), emit_cnpj:ec2, emit_nome:val(em, "xNome"), dest_cnpj:dc2, dest_nome:val(de, "xNome"), valor:num(val(filho(cte, "vPrest"), "vTPrest")),
        ncms:[], ncm1:"", peso_kg:peso, transp_nome:val(em, "xNome"), placa:String(val(desc(cte, "veic"), "placa") || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), uf_placa:"", reboques:[], cfopTipo:"", infCpl:obs};
      d.candidatos = candidatos(obs, [ec2, dc2]);
    } else throw new Error("O arquivo " + arquivo + " não é uma NF-e nem um CT-e.");
    d.arquivo = arquivo; d.criarLote = false; d.criarPregate = false;
    if(dig(d.chave).length !== 44) throw new Error("A chave de acesso de " + arquivo + " não tem 44 dígitos.");
    return d;
  }

  /* ---------------------------------------------------------------- tela */
  var S = null;   /* importação em andamento: {cfg, dados, d (janela), sim, req} */
  function chip(acao){ var m = {novo:["ok", "Novo"], atualiza:["", "Atualiza"], sem_mudanca:["off", "Igual"], ignorado:["warn", "Ignorado"]}[acao] || ["", acao]; return '<span class="cd-chip ' + m[0] + '">' + m[1] + '</span>'; }
  function tabela(sim){
    var L = sim.linhas || [], max = 300;
    if(!L.length) return '<div class="cd-vazio"><b>Nada para mostrar</b></div>';
    return '<table class="cd-tbl idoc-tb"><thead><tr><th>Item</th><th>O que vai acontecer</th><th>Detalhe</th></tr></thead><tbody>' + L.slice(0, max).map(function(l){
      return '<tr><td class="nm">' + E(l.ref) + '</td><td data-l="Ação">' + chip(l.acao) + '</td><td data-l="Detalhe">' + E(l.detalhe) +
        (l.mudancas || []).map(function(m){ return '<small class="idoc-mu">' + E(m) + '</small>'; }).join("") +
        (l.avisos || []).map(function(a){ return '<small class="idoc-av">⚠ ' + E(a) + '</small>'; }).join("") + '</td></tr>';
    }).join("") + '</tbody></table>' + (L.length > max ? '<p class="cd-note">Mostrando ' + max + ' de ' + L.length + ' linhas.</p>' : "");
  }
  function resumoHtml(r){ return '<p class="idoc-res"><b>' + r.novos + '</b> novos · <b>' + r.atualizados + '</b> atualizados · ' + r.semMudanca + ' sem mudança · ' + r.ignorados + ' ignorados</p>'; }

  /* EDIÇÃO ANTES DE SALVAR: toda linha lida vira uma linha editável (e pode ser tirada da importação). O que for editado vai na simulação,
     o servidor revalida (CE, documento, trava aduaneira...) e a tabela de baixo mostra o resultado já corrigido. */
  var SN_ = ["", "Sim", "Não"], NAT_ = ["", "Importação", "Exportação", "Cabotagem", "Carga nacional"], ST_ = ["LIBERADO", "BLOQUEADO", "PENDENTE"], TD_ = ["", "DUIMP", "DI", "DTA", "DUE"];
  var COLS_SDP = [{k:"ce", r:"CE Mercante"}, {k:"peso", r:"Peso (t)", n:1}, {k:"cod", r:"Código da carga"}, {k:"natureza", r:"Natureza", o:NAT_, auto:1}, {k:"requer", r:"Exige desembaraço", o:SN_, auto:1}, {k:"porto_orig", r:"Porto de origem"}, {k:"porto_dest", r:"Porto de destino"}, {k:"cnpj", r:"CNPJ do operador"}];
  var COLS_CCT = [{k:"ce", r:"CE Mercante"}, {k:"tipo_doc", r:"Tipo", o:TD_}, {k:"numero", r:"Documento de saída"}, {k:"status", r:"Situação", o:ST_}];
  var COLS_NF = [{k:"placa", r:"Placa"}, {k:"transp_nome", r:"Transportadora"}, {k:"peso_kg", r:"Peso bruto (kg)", n:1}, {k:"ncm1", r:"NCM"}, {k:"vinculo_txt", r:"DUIMP · DI · CE do lote"}];
  function edHtml(itens, cols, rotulo, max){
    max = max || 500;
    return '<div class="idoc-ed"><table class="cd-tbl idoc-tb"><thead><tr><th>Importar</th>' + cols.map(function(c){ return '<th>' + E(c.r) + '</th>'; }).join("") + '</tr></thead><tbody>' + itens.slice(0, max).map(function(it, i){
      return '<tr><td class="nm"><label class="idoc-inc"><input type="checkbox" data-ed data-i="' + i + '" data-k="_inc"' + (it._inc === false ? "" : " checked") + '> ' + E(rotulo ? rotulo(it, i) : "") + '</label></td>' + cols.map(function(c){
        var v = it[c.k] == null ? "" : it[c.k];
        if(c.o) return '<td data-l="' + E(c.r) + '"><select data-ed data-i="' + i + '" data-k="' + c.k + '">' + c.o.map(function(o){ return '<option value="' + E(o) + '"' + (o === v ? " selected" : "") + '>' + E(o || (c.auto ? "(automático)" : "—")) + '</option>'; }).join("") + '</select></td>';
        return '<td data-l="' + E(c.r) + '"><input data-ed data-i="' + i + '" data-k="' + c.k + '"' + (c.n ? ' data-num inputmode="decimal"' : "") + ' value="' + E(c.n ? (v === "" ? "" : String(v).replace(".", ",")) : v) + '" autocomplete="off"></td>';
      }).join("") + '</tr>';
    }).join("") + '</tbody></table>' + (itens.length > max ? '<p class="cd-note">Mostrando ' + max + ' de ' + itens.length + ' linhas para editar (as demais entram como lidas).</p>' : "") + '</div>';
  }
  function edLiga(e){
    var t = e.target; if(!S || !t.hasAttribute || !t.hasAttribute("data-ed")) return;
    var it = S.itens[+t.getAttribute("data-i")], k = t.getAttribute("data-k"); if(!it) return;
    it[k] = t.type === "checkbox" ? t.checked : t.hasAttribute("data-num") ? num(t.value) : t.value.trim();
    if(k === "_inc") it._inc = t.checked;
    simula();
  }
  function ativos(l){ return l.filter(function(x){ return x._inc !== false; }); }
  function carga(payloadExtra){ return Object.assign({acao:"importar_documentos", tipo:S.cfg.tipo}, payloadExtra); }
  function payload(){
    var d = S.dados, g = function(id){ var e = S.d.querySelector("#" + id); return e ? e.value.trim() : ""; };
    if(S.cfg.tipo === "sdp") return {cargas:ativos(d.cargas).map(function(c){ return {ce:c.ce, sentido:c.sentido, nav:c.nav, cod:dig(c.cod), peso:c.peso, cnpj:dig(c.cnpj), porto_orig:c.porto_orig, porto_dest:c.porto_dest, natureza:c.natureza, requer:c.requer}; }), atrac:d.atracacao.numero, imo:d.atracacao.imo, embarcacao:g("idoc-emb"), viagem:g("idoc-vg")};
    if(S.cfg.tipo === "cct") return {itens:ativos(d.itens)};
    var lib = S.d.querySelector("#idoc-lib"), modo = S.d.querySelector('input[name="idoc-modo"]:checked');
    var docs = ativos(d.docs).map(function(x){ var c = Object.assign({}, x); if(x.vinculo_txt !== x.vinculo_ini){ c.candidatos = candidatos(x.vinculo_txt, []); if(!c.candidatos.length && dig(x.vinculo_txt)) c.candidatos = [{tipo:"CE", valor:ceNorm(x.vinculo_txt)}]; } return c; });
    return {docs:docs, liberarSemExigencia:!!(lib && lib.checked), pregate:{modo:modo ? modo.value : "embarcacao", instalacao:g("idoc-inst")}};
  }
  var tmr = null;
  function simula(){
    clearTimeout(tmr); tmr = setTimeout(function(){
      var n = ++S.req, btn = S.d.querySelector("#idoc-ok"), alvo = S.d.querySelector("#idoc-sim");
      btn.disabled = true; alvo.innerHTML = '<p class="cd-note">Conferindo com o cadastro…</p>';
      post(carga(Object.assign(payload(), {confirmar:false}))).then(function(r){
        if(!S || n !== S.req) return; S.sim = r;
        alvo.innerHTML = resumoHtml(r.resumo) + tabela(r);
        if(S.cfg.tipo === "sdp" && r.lineup) lineupInfo(r.lineup);
        btn.disabled = !(r.resumo.novos + r.resumo.atualizados);
      }, function(e){ if(S && n === S.req){ alvo.innerHTML = ""; say("idoc-m", e.message, true); } });
    }, 250);
  }
  function lineupInfo(l){
    var el = S.d.querySelector("#idoc-lu"); if(!el) return;
    var A = S.dados.atracacao;
    if(!l.achou){ el.innerHTML = '<p class="cd-note">Nenhuma embarcação do Line-up tem o IMO ' + E(A.imo || "—") + ': escolha a embarcação abaixo.</p>'; return; }
    var dif = A.berco && l.cais && String(A.berco).replace(/^0+/, "") !== String(l.cais).replace(/^0+/, "");
    el.innerHTML = '<p class="cd-note">Line-up: <b>' + E(l.navio) + '</b> (IMO ' + E(A.imo) + ')' + (l.situacao ? ' · ' + E(l.situacao) : "") + (dif ? ' · <span class="idoc-av">berço do arquivo (' + E(A.berco) + ') difere do Line-up (' + E(l.cais) + '): confira a atracação</span>' : "") + '</p>';
    var sel = S.d.querySelector("#idoc-emb"); if(sel && !sel.value){ Array.prototype.forEach.call(sel.options, function(o){ if(sem(o.value) === sem(l.navio)) sel.value = o.value; }); }
  }
  function confirmar(){
    var btn = S.d.querySelector("#idoc-ok");
    if(S.cfg.tipo === "sdp"){ var p = payload(); if(!p.embarcacao) return say("idoc-m", "Escolha a embarcação.", true); if(!p.viagem) return say("idoc-m", "Informe a viagem (ex.: 281/26).", true); }
    btn.disabled = true; say("idoc-m", "Gravando…");
    post(carga(Object.assign(payload(), {confirmar:true}))).then(function(r){
      var pg = (r.pregates || []).map(function(x){ return '<li>' + (x.ok ? '✔ Pré-Gate criado: ' : '✖ Pré-Gate NÃO criado: ') + E(x.placa) + (x.ok ? "" : " — " + E(x.erro)) + '</li>'; }).join("");
      S.d.querySelector("#idoc-corpo").innerHTML = '<h3>Importação concluída</h3>' + resumoHtml(r.resumo) + (pg ? '<ul class="idoc-pg">' + pg + '</ul>' : "") + tabela(r) + '<div class="btns"><button type="button" class="btn pri" data-x>Fechar</button></div>';
      toast(r.resumo.novos + " novos, " + r.resumo.atualizados + " atualizados.");
    }, function(e){ btn.disabled = false; say("idoc-m", e.message, true); });
  }
  function abrirConferencia(cfg, dados, extraHtml, aposAbrir){
    var corpo = '<div id="idoc-corpo"><h2>' + E(cfg.nome) + '</h2>' + extraHtml + '<div id="idoc-sim"></div><div class="msg" id="idoc-m"></div>' +
      '<div class="btns"><button type="button" class="btn" data-x>Cancelar</button><button type="button" class="btn pri" id="idoc-ok" disabled>Confirmar importação</button></div></div>';
    S = {cfg:cfg, dados:dados, itens:dados.cargas || dados.itens || dados.docs || [], req:0, sim:null}; S.d = dlg(corpo, true);
    S.d.addEventListener("input", edLiga); S.d.addEventListener("change", edLiga);
    S.d.addEventListener("close", function(){ S = null; });
    S.d.querySelector("#idoc-ok").onclick = confirmar;
    S.d.addEventListener("input", function(e){ if(e.target.closest("[data-sim]")) simula(); });
    S.d.addEventListener("change", function(e){ if(e.target.closest("[data-sim]")) simula(); });
    if(aposAbrir) aposAbrir(S.d);
    simula();
  }
  function avisosHtml(L){ L = L.filter(Boolean); return L.length ? '<ul class="idoc-lw">' + L.map(function(x){ return '<li>⚠ ' + E(x) + '</li>'; }).join("") + '</ul>' : ""; }

  /* --- SDP --- */
  function abrirSdp(arq){
    return Promise.all([lerBuffer(arq), portosCarregar(), typeof NCM !== "undefined" && NCM.carregar ? NCM.carregar().catch(function(){}) : null, post({acao:"cad_lista", ent:"duimps"})]).then(function(r){
      var s = parseSdp(xmlDe(decodifica(r[0]))), A = s.atracacao, avisos = [], pAv = {};
      s.cargas.forEach(function(c){ var o = portoDe(c.tri_orig), d = portoDe(c.tri_dest); c.porto_orig = o.txt; c.porto_dest = d.txt; if(o.aviso) pAv[o.aviso] = 1; if(d.aviso) pAv[d.aviso] = 1; c.ncm_txt = ncmTexto(c.cod); });
      Object.keys(pAv).forEach(function(a){ avisos.push(a); });
      if(s.semCe) avisos.push(s.semCe + " carga(s) sem CE Mercante foram ignoradas.");
      var semNcm = s.cargas.filter(function(c){ return c.cod && typeof NCM !== "undefined" && NCM.pronto && NCM.pronto() && !c.ncm_txt; }).length; if(semNcm) avisos.push(semNcm + " carga(s) com código que não está em data/ncm.json.");
      var nav = (((r[3].def || {}).cols || []).filter(function(c){ return c.k === "embarcacao"; })[0] || {}).op || [];
      var tot = s.cargas.reduce(function(x, c){ return x + c.peso; }, 0), desc = {}; s.cargas.forEach(function(c){ if(c.ncm_txt) desc[c.cod] = c.ncm_txt; });
      var html = '<p class="idoc-lead">Atracação <b>' + E(A.numero) + '</b> · IMO <b>' + E(A.imo || "—") + '</b> · berço <b>' + E(A.berco || "—") + '</b><br>' +
        'Chegada ' + E(dhBr(A.chegada) || "—") + ' · Atracação ' + E(dhBr(A.atracacao) || "—") + ' · Operação ' + E(dhBr(A.inicioOp) || "—") + ' a ' + E(dhBr(A.terminoOp) || "—") + ' · Desatracação ' + E(dhBr(A.desatracacao) || "—") + '<br>' +
        '<b>' + s.cargas.length + '</b> cargas · <b>' + t3(tot) + ' t</b> · agente ' + E(A.agente || "—") + ' · armador ' + E(A.armador || "—") + '</p><div id="idoc-lu"></div>' + avisosHtml(avisos) +
        (Object.keys(desc).length ? '<details class="idoc-det"><summary>Códigos de carga reconhecidos</summary>' + Object.keys(desc).map(function(k){ return '<div><b>' + E(k) + '</b> ' + E(desc[k]) + '</div>'; }).join("") + '</details>' : "") +
        '<h3 class="idoc-h">Confira e corrija os lotes</h3>' + edHtml(s.cargas, COLS_SDP, function(c){ return c.ncm_txt ? c.ncm_txt.slice(0, 40) : ""; }) +
        '<div class="fg" data-sim><label><span>Embarcação (Line-up) *</span><select id="idoc-emb"><option value="">— escolha —</option>' + nav.map(function(n){ return '<option>' + E(n) + '</option>'; }).join("") + '</select></label>' +
        '<label><span>Viagem *</span><input id="idoc-vg" maxlength="20" placeholder="ex.: 281/26" autocomplete="off" value="' + E((A.viagem || A.numero || "").slice(0, 20)) + '"></label></div>' +
        '<p class="cd-note">Viagem: vem preenchida com o nº da viagem do arquivo ou, se não houver, com o nº da atracação da ANTAQ (já existe antes de atracar). Pode trocar. Depois que o lote tiver entrada de veículo, a viagem não muda mais.</p>' +
        '<p class="cd-note">A escala de atracação (berço e horários) não é gravada por aqui: ela segue no Line-up. Os dados acima servem para conferir.</p>';
      abrirConferencia(TIPOS["imp-sdp"], s, html);
    });
  }

  /* --- CCT --- */
  function abrirCct(arq){
    var ext = (arq.name.split(".").pop() || "").toLowerCase();
    return lerBuffer(arq).then(function(buf){ return ext === "xlsx" ? lerXlsx(buf) : parseCsv(decodifica(buf)); }).then(function(rows){
      if(rows.length < 2) throw new Error("A planilha está vazia.");
      var hdr = acharCabecalho(rows), cab = rows[hdr].map(function(c){ return String(c).trim(); }), m = sugereColunas(cab), dados = {rows:rows, hdr:hdr, m:m, itens:[]};
      var sels = CAMPOS_CCT.map(function(c){ return '<label><span>' + E(c[1]) + '</span><select data-col="' + c[0] + '" data-sim><option value="-1">— não tem —</option>' + cab.map(function(h, i){ return '<option value="' + i + '"' + (m[c[0]] === i ? " selected" : "") + '>' + E(h || "(coluna " + (i + 1) + ")") + '</option>'; }).join("") + '</select></label>'; }).join("");
      var html = '<p class="idoc-lead"><b>' + (rows.length - hdr - 1) + '</b> linhas em <b>' + E(arq.name) + '</b>. Confira se o sistema entendeu as colunas:</p><div class="fg">' + sels + '</div>' +
        '<p class="cd-note">Regra da situação: <b>Bloqueado</b> se a coluna de bloqueio ou a situação indicar bloqueio/retenção; <b>Liberado</b> se a situação disser desembaraçada/liberada/entregue e não houver bloqueio; caso contrário a situação não muda. Só lotes de longo curso (que exigem desembaraço) são alterados.</p><div id="idoc-av"></div><h3 class="idoc-h">Confira e corrija as linhas</h3><div id="idoc-edw"></div>';
      var refaz = function(d){
        Array.prototype.forEach.call(d.querySelectorAll("[data-col]"), function(s){ dados.m[s.getAttribute("data-col")] = +s.value; });
        dados.itens = itensCct(dados.rows, dados.hdr, dados.m);
        var av = []; if(dados.m.ce < 0) av.push("Escolha a coluna do CE Mercante."); var sc = dados.itens.filter(function(i){ return i.aviso; }).length; if(sc) av.push(sc + " linha(s) com CE em notação científica (precisa exportar como texto).");
        d.querySelector("#idoc-av").innerHTML = avisosHtml(av); S.itens = dados.itens; d.querySelector("#idoc-edw").innerHTML = edHtml(dados.itens, COLS_CCT, function(i){ return "linha " + i.linha; });
      };
      abrirConferencia(TIPOS["imp-cct"], dados, html, function(d){ refaz(d); d.addEventListener("change", function(e){ if(e.target.hasAttribute("data-col")) refaz(d); }, true); });
      dados.itens = itensCct(dados.rows, dados.hdr, dados.m);
      simula();
    });
  }

  /* --- NF-e / CT-e --- */
  function abrirFiscal(arqs){
    return Promise.all([Promise.all(arqs.map(function(a){ return lerBuffer(a).then(function(b){ try { return {d:parseFiscal(xmlDe(decodifica(b)), a.name)}; } catch(e){ return {erro:a.name + ": " + e.message}; } }); })), post({acao:"cad_lista", ent:"movimentos"})]).then(function(r){
      var docs = r[0].filter(function(x){ return x.d; }).map(function(x){ return x.d; }), erros = r[0].filter(function(x){ return x.erro; }).map(function(x){ return x.erro; });
      if(!docs.length) throw new Error(erros.join(" ") || "Nenhum XML válido.");
      docs.forEach(function(d){ d.vinculo_txt = d.vinculo_ini = d.candidatos.slice(0, 3).map(function(c){ return c.valor; }).join(" "); });
      var inst = (((r[1].def || {}).instalacoes || {}).porto || []).map(function(x){ return x.n; });
      var linhas = docs.map(function(d, i){
        return '<tr><td class="nm">' + E(d.tipo + " " + (d.numero || "")) + '<small class="idoc-mu">' + E(d.emit_nome) + '</small></td><td data-l="Placa">' + E(d.placa || "—") + (d.transp_nome ? '<small class="idoc-mu">' + E(d.transp_nome) + '</small>' : "") + '</td>' +
          '<td data-l="Vínculo">' + (d.candidatos.length ? d.candidatos.slice(0, 3).map(function(c){ return E(c.tipo + " " + c.valor); }).join("<br>") : "—") + '</td>' +
          '<td data-l="Criar lote"><input type="checkbox" data-sim data-i="' + i + '" data-op="criarLote"' + (d.tipo !== "NF-e" ? " disabled" : "") + ' aria-label="Criar lote"></td>' +
          '<td data-l="Pré-Gate"><input type="checkbox" data-sim data-i="' + i + '" data-op="criarPregate"' + (d.placa ? "" : " disabled") + ' aria-label="Criar agendamento no Pré-Gate"></td></tr>';
      }).join("");
      var html = '<p class="idoc-lead"><b>' + docs.length + '</b> documento(s) lido(s).</p>' + avisosHtml(erros) +
        '<h3 class="idoc-h">Confira e corrija os documentos</h3>' + edHtml(docs, COLS_NF, function(d){ return d.tipo + " " + (d.numero || "") + " · " + (d.emit_nome || "").slice(0, 30); }) +
        '<div class="idoc-ck">' + docs.map(function(d, i){ return '<label class="idoc-rd"><input type="checkbox" data-ed data-i="' + i + '" data-k="criarLote"' + (d.tipo !== "NF-e" ? " disabled" : "") + '> Criar lote para ' + E(d.tipo + " " + (d.numero || "")) + ' se não houver lote</label><label class="idoc-rd"><input type="checkbox" data-ed data-i="' + i + '" data-k="criarPregate"' + (d.placa ? "" : " disabled") + '> Agendar no Pré-Gate a placa ' + E(d.placa || "(sem placa)") + '</label>'; }).join("") + '</div>' +
        '<div class="fg" data-sim><label class="w"><span>Agendamento no Pré-Gate (para as notas marcadas)</span></label>' +
        '<label class="idoc-rd"><input type="radio" name="idoc-modo" value="embarcacao" checked> Descarga do navio (destino Embarcação)</label>' +
        '<label class="idoc-rd"><input type="radio" name="idoc-modo" value="instalacao"> Retirada em instalação portuária</label>' +
        '<label><span>Instalação (só para retirada)</span><select id="idoc-inst"><option value="">—</option>' + inst.map(function(n){ return '<option>' + E(n) + '</option>'; }).join("") + '</select></label>' +
        '<label class="idoc-rd w"><input type="checkbox" id="idoc-lib"> Liberar automaticamente os lotes criados por nota (carga nacional) quando cliente e produto forem identificados</label></div>' +
        '<p class="cd-note">“Criar lote” só vale para nota sem lote encontrado e que não seja de exportação/importação: carga nacional e cabotagem não exigem DUIMP/DI. O lote vinculado precisa estar liberado pelo coordenador para o Pré-Gate aceitar.</p>';
      abrirConferencia(TIPOS["imp-nfe"], {docs:docs}, html);
    });
  }

  /* --- ponto de entrada (item do menu EDI) --- */
  function tela(id, host, setTitulo){
    var cfg = TIPOS[id]; if(!cfg) return;
    setTitulo(cfg.nome);
    host.innerHTML = '<div class="idoc"><p class="idoc-lead">' + E(cfg.ajuda) + '</p><label class="idoc-f"><span>Arquivo' + (cfg.multi ? "s" : "") + '</span><input type="file" id="idoc-f" accept="' + cfg.accept + '"' + (cfg.multi ? " multiple" : "") + '></label><div class="msg" id="idoc-t"></div></div>';
    $("idoc-f").onchange = function(){
      var fs = Array.prototype.slice.call(this.files || []), inp = this; if(!fs.length) return;
      say("idoc-t", "Lendo o arquivo…");
      var p = cfg.tipo === "sdp" ? abrirSdp(fs[0]) : cfg.tipo === "cct" ? abrirCct(fs[0]) : abrirFiscal(fs);
      p.then(function(){ say("idoc-t", ""); inp.value = ""; }, function(e){ say("idoc-t", e.message, true); inp.value = ""; });
    };
  }
  var api = {tela:tela, pode:function(){ return !!(typeof EDIT !== "undefined" && (EDIT.admin || (EDIT.etapas || []).indexOf("coordenador") >= 0)); },
    _t:{ceNorm:ceNorm, num:num, parseSdp:parseSdp, parseFiscal:parseFiscal, parseCsv:parseCsv, lerXlsx:lerXlsx, sugereColunas:sugereColunas, acharCabecalho:acharCabecalho, itensCct:itensCct, statusDe:statusDe, docDeTexto:docDeTexto, tipoDoc:tipoDoc, candidatos:candidatos, decodifica:decodifica, xmlDe:xmlDe, portoDe:portoDe, setPortos:function(p){ PORTOS = p; }}};
  if(typeof module !== "undefined" && module.exports) module.exports = api;
  return api;
})();
