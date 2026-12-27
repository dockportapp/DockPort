/* DockPort · js/edicao.js: janela de edição, login, configurações, editor do mapa e comunicado.
   Reúne, NA MESMA ORDEM de antes: edit.js, login.js, config.js, mapa-editor.js, comunicado.js. */

/* ################################ edit.js ################################ */
/* Modo edição do Line-up. Cada pessoa entra com o seu login e senha e só mexe nas etapas pelas quais é responsável.
   CICLO DA EMBARCAÇÃO:  Rascunho (só a acostagem vê)  >  Prevista (publicada no MEP)  >  Fundeada  >  Atracada  >  Desatracada
   Cada etapa tem a sua janelinha, só com o que aquela etapa precisa. O botão azul do cartão é sempre "o próximo passo".
   O servidor (Apps Script) confere tudo de novo. Este arquivo carrega ANTES do app.js; tudo aqui só roda depois que a página abre. */
var EDIT = {on:false, token:"", usuario:"", nome:"", cargo:"", etapas:[], admin:false}, AVISO = "";
var SITS = [["rascunhos","Rascunho","Rascunho (ainda não publicado)"],["previstos","Previsto","Prevista (publicada no MEP)"],["fundeados","Fundeado","Fundeada (esperando no mar)"],["atracados","Atracado","Atracada (no berço)"],["desatracados","Desatracado","Desatracada (já saiu)"]];
var SIT_ETAPA = {rascunhos:"previsao", previstos:"previsao", fundeados:"fundeio", atracados:"atracacao", desatracados:"desatracacao"};
var ORDEM = {rascunhos:0, previstos:1, fundeados:2, atracados:3, desatracados:4};
var PASSOS = [["rascunhos","Rascunho"],["previstos","Prevista"],["fundeados","Fundeada"],["atracados","Atracada"],["desatracados","Desatracada"]];
var ETAPA_NOME = {previsao:"Previsão", fundeio:"Ao largo", atracacao:"Atracação", movimentacao:"Movimentação", desatracacao:"Desatracação", pregate:"Pré-Gate", balanca:"Balança", portao:"Portão Principal", coordenador:"Coordenador de operações"};
/* Quais campos cada etapa pode alterar (igual ao que o servidor aplica) */
var G_IDENT = ["navio","nacionalidade","imo","comprimento","tipo_embarcacao","dwt","gt","calado","agencia","operador","carga","operacao","origem_destino","porto_anterior","proximo_porto","ton_prevista","observacoes","cargas"];
var G_REGISTRO = ["cbo", "nr_atrac"];   /* o "Nº no livro de registro" era o mesmo dado do CBO (Carimbo): saiu do formulário */
var G_DATAS = ["chegada","previsao_atracacao","saida","cais","contra_bordo_de"];
var G_MANOBRA = ["hora_pratico","hora_amarracao","inicio_manobra","termino_manobra","bordo","calado_proa","calado_popa","cabecos","pratico","rebocadores"];
var G_DMANOBRA = ["d_hora_pratico","d_hora_amarracao","d_inicio_manobra","d_termino_manobra","d_bordo","d_calado_proa","d_calado_popa","d_cabecos","d_pratico","d_rebocadores"];
var G_PAX = ["pax_desemb","pax_emb","pax_transito","trip_desemb","trip_emb","trip_transito"];   /* navio de passageiros: pessoas (previsto antes da chegada, real depois) */
var CAMPOS_ETAPA = {previsao:G_IDENT.concat(G_DATAS, G_PAX), fundeio:G_IDENT.concat(G_DATAS, G_PAX), atracacao:G_IDENT.concat(G_REGISTRO, G_DATAS, G_MANOBRA, G_DMANOBRA, ["ton_movimentada"], G_PAX), movimentacao:["ton_movimentada","observacoes","inicio_operacao","fim_operacao","equipamento","passageiros","tripulantes"].concat(G_PAX), desatracacao:["saida","ton_movimentada","observacoes","inicio_operacao","fim_operacao","equipamento","passageiros","tripulantes"].concat(G_PAX).concat(G_DMANOBRA)};
var OPS_SERV = ["DRAGAGEM","ABASTECIMENTO","OP. MILITAR","PESQUISA","REPARO"];
var CONHECER_AGORA = null;   /* reexecuta a busca da embarcação quando o histórico completo termina de carregar */
var SUG_CAMPOS = ["navio","nacionalidade","agencia","operador","carga","origem_destino","porto_anterior","proximo_porto","pratico","rebocadores","cliente"], SUG_CACHE = null;

function E(id){ return document.getElementById(id); }
function toast(t, bad){
  var el = E("toast");
  if(!el){ el = document.createElement("div"); el.id = "toast"; el.setAttribute("role","status"); document.body.appendChild(el); }
  el.textContent = t; el.className = bad ? "bad" : ""; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(function(){ el.hidden = true; }, 4000);
}
function say(id, t, bad){ var m = E(id); if(!m) return; m.textContent = t; m.className = "msg" + (bad ? " bad" : ""); }
function post(b){
  b.token = EDIT.token;
  return fetch(CONFIG.api, {method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify(b)})
    .then(function(r){ return r.json(); }, function(){ throw new Error("Sem conexão. Tente de novo."); })
    .then(function(j){
      if(!j.ok){
        if(j.codigo === "sessao" && EDIT.on){ sair(true); toast("Sua sessão expirou. Entre de novo.", true); }
        throw new Error(j.erro || "Não deu certo.");
      }
      return j;
    });
}
function dtIn(s){ var m = /^(\d\d)\/(\d\d)\/(\d{4})(?: (\d\d):(\d\d))?/.exec(s||""); return m ? m[3]+"-"+m[2]+"-"+m[1]+"T"+(m[4]||"00")+":"+(m[5]||"00") : ""; }
function dtOut(v){ var m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(v||""); return m ? m[3]+"/"+m[2]+"/"+m[1]+" "+m[4]+":"+m[5] : ""; }
function agoraDt(){ var d = new Date(); return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate())+"T"+p2(d.getHours())+":"+p2(d.getMinutes()); }
function agoraHm(){ var d = new Date(); return p2(d.getHours())+":"+p2(d.getMinutes()); }
function hmMin(v){ var m = /^(\d\d):(\d\d)$/.exec(v||""); return m ? (+m[1])*60 + (+m[2]) : null; }
function dlg(html, larga){
  var d = document.createElement("dialog");
  if(larga) d.className = "wide";
  var alvo = window.SIS && SIS.alvo && SIS.alvo();   /* telas do menu do usuário abrem no painel, não em janela */
  d.innerHTML = html; (alvo || document.body).appendChild(d);
  d.addEventListener("close", function(){ if(d._segura) return; d.remove(); if(alvo) SIS.fechouPagina(); });   /* _segura: formulário guardado enquanto salva */
  d.addEventListener("click", function(e){ if(e.target.hasAttribute("data-x")) d.close(); });
  if(alvo){ d.classList.add("pagina"); d.show(); } else d.showModal();
  return d;
}

/* ---- Quem pode o quê (a tela só espelha; quem decide é o servidor) ---- */
/* mesma regra do servidor (pode_) */
function podeAc(a){ if(EDIT.admin) return true; var t = EDIT.etapas || []; return t.indexOf("x_def") >= 0 ? t.indexOf(a) >= 0 : a !== "x_lib"; }
var ACOES_USU = [["x_aut","Autorizar entrada"],["x_ent","Registrar entrada no portão"],["x_pes","Pesar"],["x_sai","Autorizar e registrar saída"],["x_lib","Liberar sem pesagem (sensível)"]];
var USU_LISTA = [];
function tem(e){ return EDIT.etapas.indexOf(e) >= 0; }
function rotSit(k){ return ({rascunhos:"Rascunho", previstos:"Prevista", fundeados:"Fundeada", atracados:"Atracada", desatracados:"Desatracada"})[k] || ""; }   /* nome da etapa para mostrar; o valor gravado na planilha (Previsto, Fundeado...) não muda */
function sitKey(s){ var x = SITS.filter(function(y){ return y[1] === s.rec.situacao; })[0]; return x ? x[0] : ""; }
function permCampos(atual, nova){   /* null = não pode */
  if(EDIT.admin) return {todos:true};
  var set = {}, add = function(e){ CAMPOS_ETAPA[e].forEach(function(k){ set[k] = 1; }); }, eN = SIT_ETAPA[nova];
  if(!atual || atual !== nova){
    if(!tem(eN)) return null;
    if(atual && ORDEM[nova] < ORDEM[atual] && !(atual === "previstos" && nova === "rascunhos")) return null;   /* voltar de etapa: só administrador (ou despublicar um previsto) */
    add(eN); if(atual && tem(SIT_ETAPA[atual])) add(SIT_ETAPA[atual]);
  } else {
    if(tem(eN)) add(eN);
    if(nova === "atracados" && tem("movimentacao")) add("movimentacao");
    if(nova === "desatracados" && tem("atracacao")) add("atracacao");
    if(!Object.keys(set).length) return null;
  }
  return {set:set};
}
function pode(atual, nova, campo){ var p = permCampos(atual, nova); return !!p && (p.todos || !!p.set[campo]); }
function podeEditar(s){ return !!permCampos(sitKey(s), sitKey(s)); }
function podeExcluir(s){ return EDIT.admin || (sitKey(s) === "rascunhos" && tem("previsao")); }
function podeCriar(sit){ return EDIT.admin || tem(SIT_ETAPA[sit]); }
function podeParal(){ return EDIT.admin || tem("movimentacao") || tem("desatracacao"); }
function podeAviso(){ return EDIT.admin || tem("previsao") || tem("atracacao"); }
function verRascunhos(){ return EDIT.on && (EDIT.admin || tem("previsao")); }

/* ---- Regras de negócio usadas para ajudar e evitar erro ---- */
function ehPass(op){ return /passageir|cruzeir/.test(normH(op)); }   /* navio de passageiros: tem operador, não tem produtos nem toneladas; conta pessoas */
var PAX_NOTA = "Informe o número de pessoas, não toneladas. Antes da chegada é o previsto; depois, atualize com o número real. Pode ser 0.";
function paxCampos(g){   /* g: marca os campos como grupo "pax" dentro do cartão da operação */
  var o = function(w){ var r = {t:"num"}; if(w) r.w = 1; if(g) r.g = g; return r; };
  return [["pax_desemb","Desembarque de passageiros",o()], ["pax_emb","Embarque de passageiros",o()], ["pax_transito","Passageiros em trânsito (continuam a bordo)",o(1)],
          ["trip_desemb","Desembarque de tripulantes",o()], ["trip_emb","Embarque de tripulantes",o()], ["trip_transito","Tripulantes em trânsito (continuam a bordo)",o(1)]];
}
function secPax(){ return {t:"Passageiros e tripulantes", g:"pass", nota:PAX_NOTA, c:paxCampos()}; }   /* cartão próprio: só onde a janela não tem o cartão da operação (ex.: etapa de movimentação) */
function comCarga(op){ return /^(importacao|exportacao)( \+ (importacao|exportacao))?$/.test(normH(op)); }   /* "importação + exportação": a mesma embarcação descarrega e embarca */
function ehServico(op){ return !!String(op||"").trim() && !comCarga(op); }

/* ---- Regras por porte da embarcação ----
   · Brasileira com menos de 50 m: registro simplificado (só data/hora de chegada e de saída; sem praticagem nem manobras).
   · IMO: sempre opcional (há embarcações grandes sem IMO, como as de marinhas de guerra).
   Para mudar o limite, altere só o número abaixo (a mesma regra existe no Code.gs). */
var LIM_SIMPLES = 50;
function numDec(x){ var t = String(x == null ? "" : x).trim(); if(!t) return 0; var n = parseFloat(t.indexOf(",") >= 0 ? t.replace(/\./g, "").replace(",", ".") : t); return isNaN(n) ? 0 : n; }
function embSimples(nac, comp){ var p = acharPais(nac), c = numDec(comp); return !!(p && p.a2 === "br" && c > 0 && c < LIM_SIMPLES); }
/* O que precisa estar preenchido para registrar a saída (desatracação). g(chave) devolve o valor atual do campo. Devolve [[chave, nome], ...] do que falta. */
function faltaSaida(g, L){
  var f = [], carga = comCarga(g("operacao")), simples = embSimples(g("nacionalidade"), g("comprimento"));
  var ex = function(k, nome){ if(String(g(k) == null ? "" : g(k)).trim() === "") f.push([k, nome]); };
  ex("saida", "data e hora da saída"); ex("cais", "berço"); ex("navio", "embarcação"); ex("cbo", "CBO (Carimbo)"); ex("comprimento", "comprimento");
  if(!simples){ ex("d_calado_proa", "calado de saída (proa)"); ex("d_calado_popa", "calado de saída (popa)"); }
  ex("agencia", "agência de navegação"); if(!carga) ex("operador", "operador portuário"); ex("operacao", "operação");
  if(carga){
    ex("carga", "carga");
    (L || []).forEach(function(l){   /* cada produto precisa ter operador e origem/destino */
      var P = String(l.p).toUpperCase();
      if(!String(l.op || "").trim()) f.push(["_linhas", "operador de " + P]);
      if(!String(l.od || "").trim()) f.push(["_linhas", (l.s === "E" ? "destino" : "origem") + " de " + P]);
    });
  }
  ex("porto_anterior", "porto anterior"); ex("proximo_porto", "próximo porto");
  if(carga && !(L && L.length)) ex("ton_movimentada", "tonelagem final");   /* serviço (sem carga) não tem tonelagem; com produtos, cada um tem a sua (0 se não movimentou) */
  return f;
}
function faltaPublicar(r){
  var f = [];
  if(!r.navio) f.push("nome"); if(!r.agencia) f.push("agência"); if(!r.operacao) f.push("operação");
  if(!r.chegada) f.push("chegada"); if(!r.cais) f.push("berço");
  if(comCarga(r.operacao)){
    var L = r.cargas || [];
    if(!r.carga) f.push("carga"); if(L.some(function(l){ return !l.s; })) f.push("descarga/embarque");
    if(!(+r.ton_prevista) || L.some(function(l){ return !(+l.t > 0); })) f.push("toneladas");
  }
  return f;
}
function todosRegistros(){
  if(SUG_CACHE) return SUG_CACHE;
  var o = []; TABS.forEach(function(t){ listOf(t.id).forEach(function(s){ o.push(s.rec); }); }); return o;
}
function proximoCbo(){
  var yy = new Date().getFullYear() % 100, max = 0;
  todosRegistros().forEach(function(r){ var m = /^(\d{4})\/(\d{2})$/.exec(String(r.cbo||"").trim()); if(m && +m[2] === yy && +m[1] > max) max = +m[1]; });
  return ("000" + (max + 1)).slice(-4) + "/" + p2(yy);
}
var TIPOS_EMB = ["Graneleiro", "Petroleiro / Químico", "Carga geral", "Porta-contêineres", "Passageiros / Cruzeiro", "Rebocador / Apoio", "Draga", "Pesquisa", "Militar", "Outros"];
var FIXOS_NAVIO = [["nacionalidade","bandeira"],["imo","IMO"],["comprimento","comprimento"],["tipo_embarcacao","tipo de embarcação"],["dwt","DWT"],["gt","GT"],["calado","calado"],["agencia","agência"],["operador","operador"]];
/* ---- Cadastro de Embarcações (Cadastros > Embarcações): o que é do navio. Vem do servidor para quem entrou. ---- */
var EMB_CAD = [];
function embCadAplicar(l){ if(!l) return; EMB_CAD = l.filter(function(e){ return e.ativo !== "nao" && e.nome; }); }
function embPorImo(imo){ return imo ? EMB_CAD.filter(function(e){ return String(e.imo || "") === imo; })[0] || null : null; }
function embPorNome(nome){   /* pelo nome atual; se não houver, por um nome anterior */
  var n = normH(nome); if(!n) return [];
  var a = EMB_CAD.filter(function(e){ return normH(e.nome) === n; });
  return a.length ? a : EMB_CAD.filter(function(e){ return String(e.anteriores || "").split(";").some(function(x){ return normH(x) === n; }); });
}
function embRotulo(e){ return [e.imo ? "IMO " + e.imo : "sem IMO", e.nacionalidade, e.comprimento ? String(e.comprimento).replace(".", ",") + " m" : ""].filter(Boolean).join(" · "); }
function achaNavio(nome, imo, base){   /* o que o banco já sabe dessa embarcação: escala mais recente (ou a escala "base", se pedida) + dados fixos que faltem nela, completados com escalas anteriores */
  var n = normH(nome), hits = [];
  todosRegistros().forEach(function(r){ if((n && normH(r.navio) === n) || (imo && String(r.imo||"") === imo)) hits.push(r); });
  if(imo) hits = hits.filter(function(r){ return !r.imo || String(r.imo) === imo; });   /* homônimo com outro IMO é outro navio */
  if(!hits.length) return null;
  function t(r){ var d = parseDate(r.saida || r.chegada); return d ? +d : 0; }
  hits.sort(function(a, b){ return t(b) - t(a); });
  var topo = hits[0]; if(base && base.id){ var bb = hits.filter(function(r){ return r.id === base.id; })[0]; if(bb) topo = bb; }
  var out = {}; Object.keys(topo).forEach(function(k){ out[k] = topo[k]; });
  hits.filter(function(r){ return r !== topo; }).forEach(function(r){
    if(topo.imo && r.imo && String(topo.imo) !== String(r.imo)) return;   /* IMO diferente: é outra embarcação com o mesmo nome */
    FIXOS_NAVIO.forEach(function(f){ var k = f[0]; if((out[k] === "" || out[k] == null) && r[k] !== "" && r[k] != null) out[k] = r[k]; });
  });
  return out;
}
function emAndamento(nome, imo, idSelf){   /* mesma embarcação já ativa em outro registro */
  var n = normH(nome), hit = null;
  TABS.forEach(function(t){ if(t.id === "desatracados") return; listOf(t.id).forEach(function(s){
    if(s.id === idSelf || hit) return;
    var si = String(s.imo||"");
    if((n && normH(s.navio) === n && !(imo && si && imo !== si)) || (imo && si === imo)) hit = s;
  }); });
  return hit;
}
function ocupacao(idSelf){
  var m = {}; listOf("atracados").forEach(function(s){ if(s.id === idSelf || ehCB(s.cais)) return; caisKeys(s.cais).forEach(function(k){ (m[k] = m[k] || []).push(s.navio); }); });
  return m;
}
function imoOk(v){ if(!/^\d{7}$/.test(v)) return true; var s = 0; for(var i = 0; i < 6; i++) s += (+v[i]) * (7 - i); return s % 10 === +v[6]; }
function ordemHoras(vals){   /* cada passo da manobra deve vir pouco depois do anterior (a manobra pode virar a meia-noite) */
  var prev = null, ok = true;
  vals.forEach(function(v){ var m = hmMin(v); if(m == null) return; if(prev != null && (m - prev + 1440) % 1440 > 360) ok = false; prev = m; });
  return ok;
}

/* ---- Sugestões: todo campo de texto sugere o que já existe no banco (aparece ao digitar) ---- */
function valoresSug(r, k){   /* o que um registro "ensina" ao campo k: operador, cliente e origem/destino vêm de cada produto */
  var L = r.cargas || [];
  if(k === "carga") return cargaParse(r.carga || "").map(function(x){ return x.p; });
  if(k === "cliente" || k === "operador" || k === "origem_destino"){
    var f = k === "cliente" ? "cli" : k === "operador" ? "op" : "od", o = L.map(function(l){ return l[f]; }).filter(Boolean);
    if(!o.length && k !== "cliente" && r[k]) o = String(r[k]).split(" / ");
    return o;
  }
  var v = String(r[k] == null ? "" : r[k]).trim(); return v ? [v] : [];
}
function montarSug(regs){
  var m = {};
  SUG_CAMPOS.forEach(function(k){ m[k] = {}; });
  regs.forEach(function(r){ SUG_CAMPOS.forEach(function(k){
    valoresSug(r, k).forEach(function(v1){
      v1 = String(v1).trim(); if(!v1) return;
      var c = v1.toLowerCase(), o = m[k][c] || (m[k][c] = {v:v1, n:0}); o.n++;
    });
  }); });
  return m;
}
/* Sugestões de portos ao digitar: primeiro os cadastrados, depois a lista oficial (data/portos.json). null = ainda não tem letras suficientes. */
function htmlPortos(txt, k){
  var parte = String(txt).split("/").pop().trim(), kk = _portoKey(parte), vistos = {}, h = "";
  if(kk.length < 2) return null;                              /* só filtra depois de 2 letras: a lista é grande */
  buscarPortos(parte, 40).forEach(function(o){ if(vistos[o.nome]) return; vistos[o.nome] = 1; h += '<option value="'+esc(o.nome)+'"'+(o.pais ? ' label="'+esc(o.pais + (o.cad ? "" : " · lista oficial"))+'"' : "")+'>'; });
  return h;
}
function pintarSug(m){
  SUG_CAMPOS.forEach(function(k){
    var dl = E("dl_"+k); if(!dl) return;
    var arr = Object.keys(m[k]).map(function(c){ return m[k][c]; });
    arr.sort(function(a, b){ return b.n - a.n || a.v.localeCompare(b.v, "pt-BR"); });
    if(k === "origem_destino" || k === "porto_anterior" || k === "proximo_porto"){   /* portos: lista fechada, só os cadastrados (a lista oficial aparece ao digitar) */
      arr = PORTOS_DB.cad.map(function(c){ return {v:c.nome, n:0}; });
    }
    if(k === "carga"){   /* produtos */
      var pad = PRODUTOS_PADRAO.map(function(x){ return {v:x, n:0}; });
      arr = pad;   /* lista fechada: só os produtos cadastrados. Serviço (passageiros, pesquisa...) e grafias antigas nunca entram aqui */
    }
    if(k === "operador"){   /* lista fechada: só os operadores do cadastro (CAD_OPERADORES), ativos, em ordem alfabética */
      arr = (OPQ.lista || []).filter(function(o){ return String(o.ativo).toLowerCase() !== "nao"; }).map(function(o){ return {v:opDisp(o), l:(o.curto ? o.nome : ""), n:0}; })
        .sort(function(a, b){ return a.v.localeCompare(b.v, "pt-BR"); });
    }
    dl.innerHTML = arr.slice(0, 400).map(function(o){ return '<option value="'+esc(o.v)+'"'+(o.l ? ' label="'+esc(o.l)+'"' : "")+'>'; }).join("");
  });
  var ds = E("dl_servico");
  if(ds){
    var ex = {}; OPS_SERV.forEach(function(x){ ex[x] = 1; });
    todosRegistros().forEach(function(r){ var o = String(r.operacao||"").trim().toUpperCase(); if(o && !comCarga(o) && !ehPass(o)) ex[o] = 1; });
    ds.innerHTML = Object.keys(ex).sort().map(function(x){ return '<option value="'+esc(x)+'">'; }).join("");
  }
}
/* ---- Qualificação dos operadores portuários (cadastro Operadores x produtos da embarcação) ----
   O operador digitado na janela da embarcação é conferido com o cadastro: ativo, tipos de carga para os quais é qualificado,
   e vencimento do certificado, do seguro e da licença ambiental (vencido, ou vence em até 60 dias). Só avisa; quem decide é quem salva. */
var OPQ = {lista:null, em:0, pend:null, erro:false};
function opDisp(o){ return (o && (String(o.curto || "").trim() || o.nome)) || ""; }   /* nome que aparece nos cards: o curto, se houver */
var OPQ_TIPO = {GS:"Granel sólido", GL:"Granel líquido", SC:"Carga geral", BB:"Carga geral", CG:"Carga geral", CT:"Contêiner"};   /* tipo do produto (EMBS) -> tipo de carga do operador */
function opqCarregar(){
  if(OPQ.lista && Date.now() - OPQ.em < 120000) return Promise.resolve(OPQ.lista);
  if(OPQ.pend) return OPQ.pend;
  OPQ.erro = false;
  OPQ.pend = post({acao:"cad_lista", ent:"operadores"}).then(function(j){ OPQ.lista = j.itens || []; OPQ.em = Date.now(); OPQ.pend = null; return OPQ.lista; },
    function(){ OPQ.pend = null; OPQ.erro = !OPQ.lista; return OPQ.lista || []; });   /* sem permissão ou sem rede: não mostra aviso nenhum */
  return OPQ.pend;
}
function opqInvalida(){ OPQ.em = 0; }
function opqNorm(t){ return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); }
function opqToks(t){ return opqNorm(t).split(" ").filter(function(x){ return x && !/^(ltda|eireli|s|a|sa|me|epp|e|de|do|da|dos|das)$/.test(x); }); }
function opqAcha(txt){   /* acha o operador do cadastro pelo nome digitado: igual, ou todas as palavras digitadas dentro do nome (se for um só) */
  var L = OPQ.lista || [], n = opqNorm(txt); if(!n || !L.length) return null;
  var ig = L.filter(function(o){ return opqNorm(o.nome) === n || (o.curto && opqNorm(o.curto) === n); }); if(ig.length === 1) return ig[0];
  var tk = opqToks(txt).filter(function(x){ return x.length >= 3; }); if(!tk.length) return null;
  var ac = L.filter(function(o){ var t2 = opqToks(o.nome).concat(opqToks(o.curto)); return tk.every(function(x){ return t2.some(function(y){ return y.indexOf(x) === 0; }); }); });
  return ac.length === 1 ? ac[0] : null;
}
function opqDias(br){ var m = /^(\d\d)\/(\d\d)\/(\d{4})/.exec(br || ""); if(!m) return null; var h = new Date(); h = new Date(h.getFullYear(), h.getMonth(), h.getDate()); return Math.round((new Date(+m[3], +m[2] - 1, +m[1]) - h) / 864e5); }
function opqVenc(rot, br, sem){   /* "bad" vencido · "warn" vence em até 60 dias · null em dia */
  var d = opqDias(br);
  if(d === null) return sem ? {n:"warn", t:sem} : null;
  if(d < 0) return {n:"bad", t:rot + " vencido em " + br + "."};
  if(d <= 60) return {n:"warn", t:rot + " vence em " + d + (d === 1 ? " dia" : " dias") + " (" + br + ")."};
  return null;
}
/* tipos: lista de tipos de carga exigidos (ex.: ["Granel sólido"]). Devolve {op, ger:[...avisos do operador], tipos:[...avisos por tipo], ok:texto} */
function opqAvalia(txt, tipos){
  txt = String(txt || "").trim(); if(!txt) return null;
  if(!OPQ.lista) return OPQ.erro ? null : {op:null, ger:[], tipos:[], info:"Conferindo o cadastro de operadores…"};
  var o = opqAcha(txt);
  if(!o) return {op:null, ger:[], tipos:[], info:"Operador não encontrado no cadastro de Empresas (tipo Operador portuário): a qualificação não foi conferida."};
  var ger = [], tp = [];
  if(String(o.ativo).toLowerCase() === "nao") ger.push({n:"bad", t:"Operador inativo no cadastro."});
  [opqVenc("Certificado", o.validade, "Sem validade de certificado cadastrada."), opqVenc("Seguro", o.seguro), opqVenc("Licença ambiental", o.licenca)].forEach(function(x){ if(x) ger.push(x); });
  var q = String(o.tipos || "").split(";").map(function(x){ return x.trim(); }).filter(Boolean);
  (tipos || []).filter(function(x, i, a){ return x && a.indexOf(x) === i; }).forEach(function(t){
    if(!q.length) tp.push({n:"warn", t:"O cadastro deste operador não tem tipos de carga definidos (conferir " + t + ")."});
    else if(q.indexOf(t) < 0) tp.push({n:"bad", t:"Não qualificado para " + t + ". Qualificado para: " + q.join(", ") + "."});
  });
  return {op:o, ger:ger, tipos:tp, ok:"Qualificado" + (q.length ? " (" + q.join(", ") + ")" : "") + (o.validade ? " · certificado até " + o.validade : "")};
}
function opqHtml(a){   /* avisos de um operador, para mostrar sob o campo */
  if(!a) return "";
  var itens = a.ger.concat(a.tipos);
  if(itens.length) return itens.map(function(x){ return '<span class="oq '+x.n+'">'+esc(x.t)+'</span>'; }).join("");
  return a.info ? '<span class="oq info">'+esc(a.info)+'</span>' : '<span class="oq ok">'+esc(a.ok)+'</span>';
}
function opqTiposDe(L){ return L.map(function(l){ return l.e.map(function(i){ return OPQ_TIPO[EMBS[i][1]]; }); }).reduce(function(a, b){ return a.concat(b); }, []).filter(Boolean); }

function carregarSug(){
  pintarSug(montarSug(todosRegistros()));          /* já mostra o que a página tem na tela */
  if(SUG_CACHE) return;
  post({acao:"lista", dias:3650}).then(function(j){     /* depois completa com o banco inteiro, inclusive o histórico antigo */
    SUG_CACHE = j.navios || []; embCadAplicar(j.embarcacoes); if(j.portos) catalogoPortosAplicar(j.portos); pintarSug(montarSug(SUG_CACHE)); if(CONHECER_AGORA){ try{ CONHECER_AGORA(); }catch(e){} } if(NOVO_DL){ try{ NOVO_DL(); }catch(e){} }
    setTimeout(function(){ SUG_CACHE = null; }, 120000);
  }, function(){});
}

/* ---- Leitura: uma requisição traz todas as embarcações; a situação decide em qual lista cada um aparece ---- */
function toItem(r){
  var n = function(x){ return x === "" || x == null ? 0 : Number(x) || 0; };
  var m = function(x){ return x === "" || x == null ? "" : Number(x).toFixed(2).replace(".", ",") + " m"; };
  var s = {id:r.id, rec:r, chegada:r.chegada||"", saida:r.saida||"", atracacao:r.previsao_atracacao||"", cais:(r.cais === "" || r.cais == null) ? "" : String(r.cais), navio:String(r.navio||""), nacionalidade:String(r.nacionalidade||""), navegacao:(navegacaoDe(r.nacionalidade)||{}).sigla||"", bordo:r.bordo||"", cbDe:r.contra_bordo_de||"",
    cbo:r.cbo||"", imo:imoLimpo(r.imo), comp:m(r.comprimento), calado:m(r.calado), tipoEmb:r.tipo_embarcacao||"", dwt:r.dwt||"", gt:r.gt||"", agencia:r.agencia||"", operador:r.operador||"",
    carga:r.carga||"", mod:String(r.operacao||"").toUpperCase(), origem:r.origem_destino||"", anterior:r.porto_anterior||"", proximo:r.proximo_porto||"",
    prev:n(r.ton_prevista), mov:n(r.ton_movimentada), tipo:""};
  s.modRaw = s.mod; s.linhas = (r.cargas || []).map(linhaFront);   /* produtos: cada um com sentido, tipo, toneladas, operador, origem/destino (e cliente, só para quem entrou) */
  if(!comCarga(s.mod) && !s.prev){ var t2 = s.mod || s.carga; if(t2){ s.tipo = cap(t2); s.mod = ""; } }
  return s;
}
function ord(id, a, b){
  var da = parseDate(a.chegada), db = parseDate(b.chegada); da = da ? +da : 0; db = db ? +db : 0;
  if(id === "atracados") return caisN(a.cais) - caisN(b.cais) || da - db;   /* 00-TA primeiro, depois 1, 2, 3... */
  if(id === "desatracados"){ var sa = parseDate(a.saida), sb = parseDate(b.saida); return (sb ? +sb : 0) - (sa ? +sa : 0); }
  return da - db;
}
function lerPublico(){
  return fetch(CONFIG.api + (CONFIG.api.indexOf("?") < 0 ? "?" : "&") + "dias=" + (CONFIG.diasDesatracados || 7), {cache:"no-store"}).then(function(r){ return r.json(); }).then(function(j){ if(j.ok === false) throw new Error(j.erro); return j; });
}
function refreshApi(){
  /* quem está logado recebe também os campos internos (observações, prático, rebocadores...) e os rascunhos; o público recebe só o essencial */
  var ler = EDIT.on ? post({acao:"lista", dias:CONFIG.diasDesatracados || 7}).catch(function(e){ if(!EDIT.on) return lerPublico(); throw e; }) : lerPublico();
  return ler.then(function(j){
    AVISO = j.aviso || ""; RESP = j.responsavel && j.responsavel.nome ? j.responsavel : null;
    if(typeof cfgAplicar === "function") cfgAplicar(j.cfg, j.desativado);   /* configurações do porto (nome, logotipo, contatos, berços) */
    if(typeof linksAplicar === "function") linksAplicar(j.links);   /* atalhos do rodapé (Acesso rápido) */
    if(typeof catalogoAplicar === "function") catalogoAplicar(j.produtos);   /* lista fechada de produtos */
    if(typeof catalogoPortosAplicar === "function") catalogoPortosAplicar(j.portos);   /* lista fechada de portos */
    if(typeof embCadAplicar === "function") embCadAplicar(j.embarcacoes);   /* cadastro de embarcações */
    if(typeof paisesAplicar === "function") paisesAplicar(j.paises);   /* países cadastrados à parte (além da lista padrão) */
    if(typeof mapaAplicar === "function") mapaAplicar(j.mapa);   /* desenho do cais (imagem, linha, berços) */
    if(typeof caisAplicar === "function") caisAplicar(j.cais);   /* cais cadastrados: seus berços, cabeços e defensas (mapa ampliado) */
    var by = {rascunhos:[], previstos:[], fundeados:[], atracados:[], desatracados:[]}, lim = Date.now() - (CONFIG.diasDesatracados || 7) * 864e5;
    (j.navios || []).forEach(function(r){
      var sit = SITS.filter(function(x){ return x[1] === r.situacao; })[0]; if(!sit) return;
      var s = toItem(r), d = parseDate(s.saida || s.chegada);
      if(sit[0] === "desatracados" && d && +d < lim) return;   /* histórico antigo fica no banco, mas some da página */
      by[sit[0]].push(s);
    });
    TABS.forEach(function(t){
      by[t.id].sort(function(a, b){ return ord(t.id, a, b); });
      data[t.id] = {items:by[t.id], aviso:AVISO, atualizado:j.atualizado || ""}; errors[t.id] = false;
    });
    var d = new Date(); lastOk = p2(d.getHours())+":"+p2(d.getMinutes()); leituraOk();
  }).catch(function(){ falhou(); }).then(renderAll);
}
var SALVANDO = 0;
window.addEventListener("beforeunload", function(e){ if(SALVANDO > 0){ e.preventDefault(); e.returnValue = ""; } });
function aplicarSalvo(r){   /* põe na lista a embarcação devolvida pelo servidor, sem esperar reler tudo */
  var sit = r && SITS.filter(function(x){ return x[1] === r.situacao; })[0];
  if(!sit || !data[sit[0]]) return false;
  TABS.forEach(function(t){ if(data[t.id]) data[t.id].items = data[t.id].items.filter(function(x){ return x.id !== r.id; }); });
  data[sit[0]].items.push(toItem(r));
  data[sit[0]].items.sort(function(a, b){ return ord(sit[0], a, b); });
  renderAll();
  return true;
}
function findItem(id){
  for(var i = 0; i < TABS.length; i++){ var s = listOf(TABS[i].id).filter(function(x){ return x.id === id; })[0]; if(s) return s; }
}

/* ---- Botões nos cartões: o azul é sempre o PRÓXIMO PASSO daquela embarcação (só aparece o que a pessoa pode fazer) ---- */
/* Ícones de linha dos botões (mesma família dos ícones das abas: traço fino, cantos arredondados, cor do texto) */
function bico(d){ return '<svg class="bico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+d+'</svg>'; }
var BICO_PRINT = bico('<path d="M7 8.5V4h10v4.5"/><path d="M7 17H5.5a1.8 1.8 0 0 1-1.8-1.8v-4.9a1.8 1.8 0 0 1 1.8-1.8h13a1.8 1.8 0 0 1 1.8 1.8v4.9a1.8 1.8 0 0 1-1.8 1.8H17"/><path d="M7 13.5h10V20H7z"/>');
var BICO_EDIT = bico('<path d="M4.2 19.8l.9-3.9L16.6 4.4a2 2 0 0 1 2.8 2.8L7.9 18.9z"/><path d="M14.6 6.4l3 3"/>');
var BICO_FUNDEIO = bico('<path d="M9 9V5.4a1.2 1.2 0 0 1 1.2-1.2h3.6A1.2 1.2 0 0 1 15 5.4V9"/><path d="M5.6 9h12.8l-1.7 4.5a1.4 1.4 0 0 1-1.3.9H8.6a1.4 1.4 0 0 1-1.3-.9z"/><path d="M3 17.4c1.5 1.4 3 1.4 4.5 0s3-1.4 4.5 0 3 1.4 4.5 0 3-1.4 4.5 0M3 20.7c1.5 1.4 3 1.4 4.5 0s3-1.4 4.5 0 3 1.4 4.5 0 3-1.4 4.5 0"/>');   /* o mesmo da aba Fundeados */
var BICO_ATRACADO = bico('<path d="M5.4 12.2V8.6a1.1 1.1 0 0 1 1.1-1.1h3.6a1.1 1.1 0 0 1 1.1 1.1v3.6"/><path d="M2.6 12.2h11.2l-1.5 4.7a1.4 1.4 0 0 1-1.3.9H5.4a1.4 1.4 0 0 1-1.3-.9z"/><path d="M15.8 12.2h5.2M15.8 12.2v8"/><circle cx="16.9" cy="10.5" r="1.15" fill="currentColor" stroke="none"/>');   /* o mesmo da aba Atracados */
var BICO_OPER = bico('<path d="M20 11a8 8 0 0 0-14.3-4.6L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.6l1.7-2.1"/><path d="M20 20v-4.5h-4.5"/>');
var BICO_SAIDA = bico('<path d="M5.4 12.2V8.6a1.1 1.1 0 0 1 1.1-1.1h3.6a1.1 1.1 0 0 1 1.1 1.1v3.6"/><path d="M2.6 12.2h11.2l-1.5 4.7a1.4 1.4 0 0 1-1.3.9H5.4a1.4 1.4 0 0 1-1.3-.9z"/><path d="M16.6 13.4h5M19.2 10.8l2.6 2.6-2.6 2.6"/>');   /* o mesmo da aba Desatracados */
var BICO_GUINDASTE = bico('<path d="M2 15.5h20l-2.6 5H4.6z"/><path d="M4 15.5V11h3.6v4.5"/><path d="M11.5 15.5V3h.5l8.5 3.5h-9"/><path d="M18.5 6.5v4"/><path d="M16.8 10.5h3.4v2.6h-3.4z"/>');   /* navio com guindaste de bordo (Operação) */
var BICO_DESCARGA = bico('<path d="M8 2.5v4.5"/><path d="M3.5 11.5 8 7l4.5 4.5"/><path d="M3.5 11.5h9V18h-9z"/><path d="M18.5 4v13M15.3 14l3.2 3.2 3.2-3.2"/><path d="M2.5 21.5h19"/>');   /* carga içada descendo para o cais (Descarga) */
var BICO_PARAL = bico('<circle cx="12" cy="12" r="8.5"/><path d="M10 9v6M14 9v6"/>');
var BICO_LIXO = bico('<path d="M4.5 7h15"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12"/><path d="M10 11v5.5M14 11v5.5"/>');
var BICO_COPIA = bico('<rect x="9.2" y="9.2" width="11.2" height="11.2" rx="2.3"/><path d="M5.6 14.8H5.2A1.7 1.7 0 0 1 3.5 13.1V5.2A1.7 1.7 0 0 1 5.2 3.5h7.9a1.7 1.7 0 0 1 1.7 1.7v.4"/>');   /* duplicar: copiar dados para uma nova escala */
function botoes(s){
  var k = sitKey(s), h = "";
  function b(act, rot, cls){ return '<button class="btn'+(cls ? " "+cls : "")+'" type="button" data-act="'+act+'" data-id="'+esc(s.id)+'">'+rot+'</button>'; }
  /* botão de comando com ícone e NOME visível (barra "Comandos" acima de cada embarcação); o nome completo fica no title */
  function bi(act, icone, nome, cls, rot){ return '<button class="btn ico'+(cls ? " "+cls : "")+'" type="button" data-act="'+act+'" data-id="'+esc(s.id)+'" title="'+esc(nome)+'">'+icone+'<span class="bl">'+esc(rot || nome)+'</span></button>'; }
  var mover = function(dest){ return !!permCampos(k, dest); };
  if(k === "rascunhos" && mover("previstos")) h += b("editar", "Revisar e publicar", "pri");
  if(k === "previstos"){ if(mover("fundeados")) h += bi("fundear", BICO_FUNDEIO, "Registrar fundeio", "pri", "Fundear"); if(mover("atracados")) h += bi("atracar", BICO_ATRACADO, "Registrar atracação", "", "Atracar"); }
  if(k === "fundeados" && mover("atracados")) h += bi("atracar", BICO_ATRACADO, "Registrar atracação", "pri", "Atracar");
  if(k === "atracados"){ if(pode(k, k, "ton_movimentada")) h += bi("operacao", BICO_GUINDASTE, "Atualizar operação", "", "Operação"); if(mover("desatracados")) h += bi("desatracar", BICO_SAIDA, "Registrar desatracação", "pri", "Desatracar"); }
  if((k === "atracados" || k === "desatracados") && window.SIS && window.DESC && DESC.programada(s)) h += bi("descarga", BICO_DESCARGA, "Operação de descarga", "", "Descarga");
  if((k === "atracados" || k === "desatracados") && podeParal()) h += bi("paral", BICO_PARAL, "Paralisações da operação", "", "Paradas");
  if(k !== "rascunhos" && k !== "previstos") h += k === "desatracados" ? bi("ficha-desatracacao", BICO_PRINT, "Ficha de manobra de desatracação", "", "Ficha") : bi("ficha-atracacao", BICO_PRINT, "Ficha de manobra de atracação", "", "Ficha");
  if(k === "desatracados" && opcoesNovo().length) h += bi("duplicar", BICO_COPIA, "Nova escala desta embarcação (copiar os dados)", "", "Nova escala");
  if(k !== "rascunhos" && podeEditar(s)) h += bi("editar", BICO_EDIT, "Editar", "", "Editar");
  if(podeExcluir(s)) h += bi("excluir", BICO_LIXO, k === "rascunhos" ? "Descartar" : "Excluir", "dng", k === "rascunhos" ? "Descartar" : "Excluir");
  return h;
}
function chipsDe(s){   /* avisos curtos para quem edita: o que ainda falta */
  var k = sitKey(s), r = s.rec, h = "";
  if(k === "rascunhos"){
    var f = faltaPublicar(r);
    h = f.length ? '<span class="chip warn">Rascunho · falta: '+esc(f.join(", "))+'</span>' : '<span class="chip ok">Rascunho · pronto para publicar</span>';
  }   /* os avisos "manobra incompleta" (atracação e desatracação) foram retirados */
  return h;
}
function row(s, lista){
  var h = rowBase(s, lista);
  if(!EDIT.on) return h;
  h = h.replace('<div class="row r2">', '<div class="row r2 ed">');   /* no modo edição a lista ganha a coluna "Botões de ação" (PC) */
  var b = botoes(s), c = chipsDe(s); if(!b && !c) return h;
  return h.replace(/<\/div>$/, '<div class="acts">'+c+(b ? '<div class="abtns'+((b.match(/class="btn\b/g)||[]).length > 2 ? ' rec">'+b+'<button type="button" class="btn ger" aria-expanded="false">Gerenciar \u25be</button>' : '">'+b)+'</div>' : "")+'</div></div>');
}
function setMode(){
  E("btn-login").hidden = EDIT.on;
  document.body.classList.toggle("modo-edicao", !!EDIT.on);   /* o modo edição inteiro vive dentro do Menu do sistema (js/sistema.js) */
  if(!verRascunhos() && state.tab === "rascunhos") state.tab = TELA_INICIAL;
  if(typeof linksModo === "function") linksModo();   /* só o administrador vê os botões de editar atalhos */
  renderAll();
}
function entrou(j){
  EDIT.on = true; EDIT.token = j.token || EDIT.token; EDIT.usuario = j.usuario; EDIT.nome = j.nome; EDIT.cargo = j.cargo || ""; EDIT.etapas = j.etapas || []; EDIT.admin = !!j.admin;
  try{ sessionStorage.setItem("lu_t_"+PORTO.id, EDIT.token); }catch(x){}
  if(window.GATE) GATE.fechar();
  setMode(); refresh();
  if(window.SIS) SIS.entrou();   /* abre o menu do sistema (Cadastros, Operacional...) */
}
function sair(silencioso){
  if(EDIT.token && !silencioso) post({acao:"sair"}).catch(function(){});
  EDIT = {on:false, token:"", usuario:"", nome:"", cargo:"", etapas:[], admin:false};
  if(window.SIS) SIS.sair();
  if(window.BALAUTO) BALAUTO.parar();   /* solta a porta da balança */
  state.f = {};   /* filtros por cliente só existem logado */
  try{ sessionStorage.removeItem("lu_t_"+PORTO.id); }catch(x){}
  setMode(); refresh();
  if(window.GATE) GATE.abrir();   /* ao sair, volta para a tela de login */
}

/* Confere se o servidor que respondeu é mesmo o do porto escolhido (evita gravar no banco errado). */
function portoConfere(j){
  if(!j || !j.porto || String(j.porto).toLowerCase() === PORTO.id) return true;
  if(j.token){ EDIT.token = j.token; post({acao:"sair"}).catch(function(){}); }
  EDIT.token = ""; return false;
}
var MSG_PORTO = "O endereço do servidor configurado para o " + PORTO.nome + " pertence a outro porto. Avise o administrador do sistema.";

function openLogin(){
  var d = dlg('<h2>Entrar para editar</h2><p>Use o seu login e a sua senha.</p><div class="fg one"><label class="w"><span>Usuário</span><input id="lu" autocomplete="username" autocapitalize="none" spellcheck="false"></label><label class="w"><span>Senha</span><input type="password" id="pw" autocomplete="current-password"></label></div><div class="msg" id="lmsg"></div><div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn pri" id="lgo" type="button">Entrar</button></div>');
  function go(){
    var u = E("lu").value.trim(), pw = E("pw").value; if(!u || !pw){ say("lmsg", "Escreva o usuário e a senha.", true); return; }
    E("lgo").disabled = true; say("lmsg", "Verificando…"); EDIT.token = "";
    post({acao:"login", usuario:u, senha:pw}).then(function(j){ if(!portoConfere(j)){ E("lgo").disabled = false; say("lmsg", MSG_PORTO, true); return; } d.close(); entrou(j); toast("Olá, " + j.nome + "!"); },
      function(e){ E("lgo").disabled = false; say("lmsg", e.message, true); });
  }
  E("lgo").onclick = go;
  E("pw").onkeydown = E("lu").onkeydown = function(e){ if(e.key === "Enter") go(); };
  E("lu").focus();
}
function openSenha(){
  var d = dlg('<h2>Minha senha</h2><div class="fg one"><label class="w"><span>Senha atual</span><input type="password" id="s0" autocomplete="current-password"></label><label class="w"><span>Nova senha (mínimo 6 caracteres)</span><input type="password" id="s1" autocomplete="new-password"></label><label class="w"><span>Repita a nova senha</span><input type="password" id="s2" autocomplete="new-password"></label></div><div class="msg" id="smsg"></div><div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn pri" id="sgo" type="button">Trocar senha</button></div>');
  E("sgo").onclick = function(){
    if(E("s1").value !== E("s2").value){ say("smsg", "As duas senhas novas não são iguais.", true); return; }
    E("sgo").disabled = true; say("smsg", "Salvando…");
    post({acao:"senha", atual:E("s0").value, nova:E("s1").value}).then(function(){ d.close(); toast("Senha alterada."); },
      function(e){ E("sgo").disabled = false; say("smsg", e.message, true); });
  };
}

/* =====================================================================================
   USUÁRIOS (só o administrador): cadastrar, editar, trocar a senha e ativar/desativar, direto no site.
   O servidor (Apps Script) confere de novo: quem não é administrador não consegue nem listar.
   ===================================================================================== */
var ETAPAS_USU = [["coordenador","Coordenador de operações","cadastra e libera documentos"],["pregate","Pré-Gate","acesso só ao Pré-Gate (autorização de entrada)"],["balanca","Balança","acesso só à balança"],["portao","Portão Principal","acesso só ao portão"],["previsao","Previsão","cria e publica as previsões de chegada"],["fundeio","Ao largo","registra embarcações fundeadas"],["atracacao","Atracação","registra a atracação e a manobra"],["movimentacao","Movimentação","atualiza as toneladas movimentadas"],["desatracacao","Desatracação","registra a saída da embarcação"]];
function senhaAleatoria(){
  var al = "abcdefghjkmnpqrstuvwxyz23456789", out = "", a = new Uint32Array(8);
  (window.crypto || window.msCrypto).getRandomValues(a);
  for(var i = 0; i < 8; i++) out += al.charAt(a[i] % al.length);
  return out;
}
function etapasUsuTxt(u){
  if(u.admin) return "todas (administrador)";
  var t = (u.etapas || []).map(function(e){ return ETAPA_NOME[e]; }).filter(Boolean);
  return t.length === 5 ? "todas" : (t.join(", ") || "nenhuma");
}
function openUsuarios(){
  dlg('<h2>Usuários do sistema</h2><div class="btns utop"><button class="btn pri" id="un" type="button">+ Novo usuário</button></div><div id="ul" class="ulist">Carregando…</div><div class="msg" id="umsg"></div><div class="btns"><button class="btn" data-x type="button">Fechar</button></div>', true);
  var lista = [];
  function pintar(){
    USU_LISTA = lista;
    var r = recorte("usuarios", lista, "", pintar);
    E("ul").innerHTML = lista.length ? r.ver.map(function(u){
      var eu = u.login === EDIT.usuario;
      return '<div class="u'+(u.ativo ? "" : " off")+'"><div class="ui"><b>'+esc(u.nome)+'</b>'+(eu ? ' <span class="ub">você</span>' : '')+(u.admin ? ' <span class="ub adm">Administrador</span>' : '')+(u.ativo ? '' : ' <span class="ub inat">Desativado</span>')+
        '<div class="us">'+esc(u.cargo || "Sem cargo")+' · login: <span class="mono">'+esc(u.login)+'</span></div>'+
        '<div class="us">'+(u.email ? esc(u.email) : "sem e-mail")+' · '+(u.telefone ? esc(u.telefone) : "sem telefone")+'</div>'+
        '<div class="us">Etapas: '+esc(etapasUsuTxt(u))+'</div></div>'+
        '<div class="ua"><button class="btn" type="button" data-ua="edit" data-l="'+esc(u.login)+'">Editar</button><button class="btn" type="button" data-ua="pw" data-l="'+esc(u.login)+'">Nova senha</button>'+
        (eu ? '' : '<button class="btn'+(u.ativo ? ' dng' : '')+'" type="button" data-ua="at" data-l="'+esc(u.login)+'">'+(u.ativo ? "Desativar" : "Ativar")+'</button>')+'</div></div>';
    }).join("") + r.mais : '<p>Nenhum usuário cadastrado.</p>';
  }
  function carregar(){
    post({acao:"usuarios"}).then(function(j){ lista = j.usuarios || []; pintar(); say("umsg", ""); },
      function(e){ E("ul").innerHTML = ""; say("umsg", e.message + (/desconhecida/i.test(e.message) ? " (O Apps Script ainda não foi atualizado: publique uma nova versão da implantação.)" : ""), true); });
  }
  function achar(l){ return lista.filter(function(u){ return u.login === l; })[0]; }
  E("un").onclick = function(){ formUsuario(null, function(j){ lista = j.usuarios; pintar(); }); };
  E("ul").addEventListener("click", function(e){
    var b = e.target.closest("[data-ua]"); if(!b) return;
    var u = achar(b.getAttribute("data-l")), a = b.getAttribute("data-ua"); if(!u) return;
    if(a === "edit") formUsuario(u, function(j){ lista = j.usuarios; pintar(); });
    else if(a === "pw") senhaUsuario(u);
    else if(a === "at"){
      var ativar = !u.ativo;
      if(!ativar && !confirm("Desativar " + u.nome + "? A pessoa não conseguirá mais entrar. Você pode ativar de novo depois.")) return;
      b.disabled = true; say("umsg", "Salvando…");
      post({acao:"usuario_ativo", login:u.login, ativo:ativar}).then(function(j){ lista = j.usuarios; pintar(); say("umsg", ""); toast(u.nome + (ativar ? " foi ativado(a)." : " foi desativado(a).")); },
        function(er){ b.disabled = false; say("umsg", er.message, true); });
    }
  });
  carregar();
}
function formUsuario(u, depois){
  var novo = !u, u0 = u || {login:"", nome:"", cargo:"", email:"", telefone:"", etapas:[], admin:false};
  var chk = ETAPAS_USU.map(function(x){
    return '<label class="chk"><input type="checkbox" name="et" value="'+x[0]+'"'+(u0.etapas.indexOf(x[0]) >= 0 ? " checked" : "")+'><span><b>'+x[1]+'</b> — '+x[2]+'</span></label>';
  }).join("");
  var d = dlg('<h2>'+(novo ? "Novo usuário" : "Editar usuário")+'</h2><div class="fg">'+
    '<label class="w"><span>Nome completo *</span><input id="u-nome" autocomplete="off" maxlength="80" value="'+esc(u0.nome)+'"></label>'+
    '<label><span>Cargo</span><input id="u-cargo" autocomplete="off" maxlength="80" value="'+esc(u0.cargo)+'" placeholder="Ex.: Coordenador de Operações"></label>'+
    '<label><span>Telefone</span><input id="u-tel" type="tel" inputmode="tel" autocomplete="off" maxlength="30" value="'+esc(u0.telefone)+'" placeholder="(00) 90000-0000"></label>'+
    '<label class="w"><span>E-mail</span><input id="u-mail" type="email" autocomplete="off" maxlength="120" value="'+esc(u0.email)+'" placeholder="nome@dockport.example"></label>'+
    '<label class="w"><span>Login (para entrar no sistema) *</span><input id="u-login" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="30" value="'+esc(u0.login)+'"'+(novo ? ' placeholder="Ex.: maria.souza"' : ' disabled')+'></label>'+
    (novo ? '<label class="w"><span>Senha provisória * (mínimo 6 caracteres)</span><div class="inl"><input id="u-pw" autocomplete="off" autocapitalize="none" spellcheck="false"><button class="btn" id="u-gera" type="button">Gerar</button></div></label>' : '')+
    '</div><div class="fl2">O que a pessoa pode fazer no movimento de veículos</div><div class="inl" style="flex-wrap:wrap;gap:8px"><button class="btn" type="button" id="u-todos">Selecionar todos</button><button class="btn" type="button" id="u-limpar">Limpar</button><select id="u-copiar"><option value="">Carregar acessos de…</option>' + USU_LISTA.map(function(x){ return '<option value="' + esc(x.login) + '">' + esc(x.nome) + '</option>'; }).join("") + '</select></div><div class="chks">' + ACOES_USU.map(function(x){ var t = u0.etapas, on = t.indexOf("x_def") >= 0 ? t.indexOf(x[0]) >= 0 : !novo && x[0] !== "x_lib"; return '<label class="chk"><input type="checkbox" name="et" value="' + x[0] + '"' + (on ? " checked" : "") + '><span>' + x[1] + '</span></label>'; }).join("") + '</div><div class="fl2">Etapas pelas quais a pessoa é responsável</div><div class="chks" id="u-et">'+chk+'</div>'+
    '<label class="chk adm"><input type="checkbox" id="u-adm"'+(u0.admin ? " checked" : "")+'><span><b>Administrador</b> — pode tudo, inclusive excluir embarcações e gerenciar usuários</span></label>'+
    '<div class="msg" id="fumsg"></div><div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn pri" id="u-ok" type="button">'+(novo ? "Cadastrar usuário" : "Salvar alterações")+'</button></div>', true);
  function travar(){ var a = E("u-adm").checked; Array.prototype.forEach.call(d.querySelectorAll('input[name="et"]'), function(c){ c.disabled = a; }); }
  E("u-adm").onchange = travar; travar();
  var marcas = function(f){ Array.prototype.forEach.call(d.querySelectorAll('input[name="et"]'), function(c){ if(!c.disabled) f(c); }); };
  E("u-todos").onclick = function(){ marcas(function(c){ if(/^x_/.test(c.value) && c.value !== "x_lib") c.checked = true; }); };   /* a ação sensível é marcada à mão */
  E("u-limpar").onclick = function(){ marcas(function(c){ c.checked = false; }); };
  E("u-copiar").onchange = function(){
    var de = this.value, x = USU_LISTA.filter(function(y){ return y.login === de; })[0]; if(!x) return;
    var legado = x.etapas.indexOf("x_def") < 0;
    marcas(function(c){ c.checked = x.etapas.indexOf(c.value) >= 0 || (legado && /^x_/.test(c.value) && c.value !== "x_lib"); });
  };
  if(novo) E("u-gera").onclick = function(){ E("u-pw").value = senhaAleatoria(); };
  E("u-ok").onclick = function(){
    var et = Array.prototype.map.call(d.querySelectorAll('input[name="et"]:checked'), function(c){ return c.value; });
    var b = {acao:"usuario_salvar", novo:novo, login:E("u-login").value.trim(), nome:E("u-nome").value.trim(), cargo:E("u-cargo").value.trim(), email:E("u-mail").value.trim(), telefone:E("u-tel").value.trim(), etapas:et.concat("x_def"), admin:E("u-adm").checked, senha:novo ? E("u-pw").value : ""};
    if(!b.nome){ say("fumsg", "Escreva o nome da pessoa.", true); return; }
    if(!b.login){ say("fumsg", "Escreva o login.", true); return; }
    if(novo && b.senha.length < 6){ say("fumsg", "A senha provisória precisa ter pelo menos 6 caracteres.", true); return; }
    if(!b.admin && !et.filter(function(k){ return !/^x_/.test(k); }).length){ say("fumsg", "Marque pelo menos uma etapa ou marque Administrador.", true); return; }
    E("u-ok").disabled = true; say("fumsg", "Salvando…");
    post(b).then(function(j){ d.close(); toast(novo ? "Usuário cadastrado." : "Usuário atualizado."); if(depois) depois(j); refresh(); },
      function(e){ E("u-ok").disabled = false; say("fumsg", e.message, true); });
  };
  E("u-nome").focus();
}
function senhaUsuario(u){
  var d = dlg('<h2>Nova senha</h2><p>Para <b>'+esc(u.nome)+'</b> (login: '+esc(u.login)+'). Anote e entregue a senha provisória; a pessoa pode trocar depois em <b>Minha senha</b>.</p><div class="fg one"><label class="w"><span>Senha provisória (mínimo 6 caracteres)</span><div class="inl"><input id="np" autocomplete="off" autocapitalize="none" spellcheck="false"><button class="btn" id="np-g" type="button">Gerar</button></div></label></div><div class="msg" id="npmsg"></div><div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn pri" id="np-ok" type="button">Salvar senha</button></div>');
  E("np-g").onclick = function(){ E("np").value = senhaAleatoria(); };
  E("np-ok").onclick = function(){
    var v = E("np").value; if(v.length < 6){ say("npmsg", "A senha precisa ter pelo menos 6 caracteres.", true); return; }
    E("np-ok").disabled = true; say("npmsg", "Salvando…");
    post({acao:"usuario_senha", login:u.login, senha:v}).then(function(){ d.close(); toast("Senha de " + u.nome + " redefinida."); },
      function(e){ E("np-ok").disabled = false; say("npmsg", e.message, true); });
  };
  E("np").focus();
}

/* =====================================================================================
   FORMULÁRIOS POR ETAPA
   Cada etapa é um "bloco" com poucos campos. Campos: [chave, rótulo, opções].
   opções: req (sempre obrigatório) · pub (obrigatório para publicar no MEP) · pubc (idem, só se tiver carga)
           t (tipo) · w (linha inteira) · agora (botão "Agora") · def:"now" (já vem com a hora de agora ao avançar de etapa)
   ===================================================================================== */
function manobraCampos(p){   /* mesma ordem da ficha de manobra: horários, bordo, prático, rebocadores, calados e cabeços */
  var d = p === "d_";
  return [
    [p+"hora_pratico", "Prático a bordo", {t:"hm", agora:1}],
    [p+"hora_amarracao", d ? "Largada do último cabo" : "Amarração do último cabo", {t:"hm", agora:1}],
    [p+"inicio_manobra", "Início da manobra (BOSP)", {t:"hm", agora:1}],
    [p+"termino_manobra", "Término da manobra", {t:"hm", agora:1}],
    [p+"bordo", d ? "Bordo de desatracação" : "Bordo de atracação", {t:"bordo"}],
    [p+"pratico", "Prático (nome)", {}],
    [p+"rebocadores", "Rebocadores utilizados", {t:"rebs", w:1}],
    [p+"calado_proa", d ? "Calado proa na saída (m)" : "Calado proa (m)", {t:"dec",h:1}],
    [p+"calado_popa", d ? "Calado popa na saída (m)" : "Calado popa (m)", {t:"dec",h:1}],
    [p+"cabecos", "Cabeços de amarração (números do cais)", {t:"cabs", w:1}]
  ];
}
function bloco(id, sit, opt){
  opt = opt || {};

  if(id === "dados"){
    /* Aba "Embarcação": só identificação e características. Tudo o que é carga e movimentação fica na aba "Operação" */
    var c = [["navio","Nome da embarcação",{req:1,w:1}], ["imo","IMO",{t:"imo"}], ["nacionalidade","Bandeira (país)",{t:"pais"}], ["tipo_embarcacao","Tipo de embarcação",{t:"tipoemb",h:1}], ["agencia","Agência de navegação",{pub:1,h:1}], ["comprimento","Comprimento (m)",{t:"dec",h:1}], ["calado","Calado máximo (m)",{t:"dec",h:1}], ["dwt","Porte bruto – DWT (t)",{t:"num",h:1}], ["gt","Arqueação bruta – GT",{t:"num",h:1}], ["porto_anterior","Porto anterior",{}], ["proximo_porto","Próximo porto",{}]];
    return {id:"dados", t:"Embarcação", secs:[{t:"Identificação e características", c:c}]};
  }
  if(id === "previsao"){   /* rascunho e prevista: quando chega e onde atraca (antes ficava misturado na aba Embarcação) */
    return {id:"previsao", t:"Previsão", secs:[{t:"Chegada e berço previstos", c:[["chegada","Previsão de chegada",{t:"dt",pub:1}], ["cais","Berço previsto",{t:"cais",pub:1}]]}],
      mais:[["previsao_atracacao","Previsão de atracação",{t:"dt"}], ["saida","Previsão de saída",{t:"dt"}], ["observacoes","Observações",{t:"ta",w:1}]]};
  }
  if(id === "fundeio") return {id:"fundeio", t:"Chegada", secs:[{t:"Chegada ao fundeio", c:[["chegada","Chegada confirmada (fundeio)",{t:"dt",req:1,agora:1,def:"now"}], ["cais","Berço previsto",{t:"cais"}]]}, {t:"Previsões", fe:1, opc:1, c:[["previsao_atracacao","Previsão de atracação",{t:"dt"}], ["saida","Previsão de saída",{t:"dt"}]]}, {t:"Observações", fe:1, opc:1, c:[["observacoes","Observações",{t:"ta",w:1}]]}]};
  if(id === "atracacao"){
    var m = manobraCampos("").map(function(f){ var o = {g:"man"}, k, a = f[2] || {}; for(k in a) o[k] = a[k]; return [f[0], f[1], o]; });   /* g:"man" = campo da manobra (some em embarcação pequena) */
    return {id:"atracacao", t:"Atracação", secs:[
      {t:"Atracação e manobra", subt:"Manobra de atracação", c:[["chegada","Data e hora da atracação",{t:"dt",req:1,agora:1,def:"now"}], ["cais","Berço atracado",{t:"cais",req:1}], ["cbo","CBO (Carimbo)",{t:"cbo",h:1}], ["nr_atrac","Nº da atracação (ANTAQ)",{h:1}]].concat(m)}].concat(opt && opt.ficha ? [
        {t:"Dados da embarcação (saem na ficha)", c:[["comprimento","Comprimento (m)",{t:"dec",h:1}], ["calado","Calado máximo (m)",{t:"dec",h:1}]]},
        {t:"Observações da manobra (saem na ficha)", fe:1, opc:1, c:[["observacoes","Observações",{t:"ta",w:1}]]}] : [])};
  }
  if(id === "operacao"){
    /* Aba "Operação": TUDO sobre a movimentação de carga, na ordem em que a carga é conhecida:
       1) o que está programado (operação e produtos)  2) o que foi lançado à mão (toneladas por produto)
       3) o que entrou sozinho pela Balança  4) o que veio importado (lotes ANTAQ/DUIMP)  5) horários, equipamento e passageiros. */
    var atr = sit === "atracados" || sit === "desatracados", des = sit === "desatracados", secs = [],
      secLotes = {t:"Lotes importados (ANTAQ / DUIMP)", g:"lotes", c:[["_p_lotes","Lotes cadastrados ou importados desta embarcação",{t:"painel",w:1,ro:1}]]};
    if(!opt.sem_prod) secs.push({t:"Operação e produto(s)", g:"opr", subp:"Passageiros e tripulantes", nota:PAX_NOTA, c:[["operacao","Operação",{t:"op",w:1,pub:1}], ["cargas","Produto(s)",{t:"linhas",w:1,pub:1}], ["operador","Operador portuário",{w:1}]].concat(paxCampos("pax"))});   /* com carga, o operador é de cada produto; o campo só aparece em serviço */
    if(atr){
      secs.push({t:opt.curta ? "Movimentação por produto" : "Movimentação lançada manualmente", g:"carga", c:[["ton_movimentada", des ? "Toneladas finais, por produto" : opt.curta ? "Um cartão para cada produto" : "Toneladas movimentadas, por produto", des ? {t:"mov",w:1,comp:1} : {t:"mov",w:1}]]});
      if(opt.painel) secs.push({t:"Pesagens automáticas (Balança)", g:"auto", c:[["_p_balanca","Pesagens da Balança ligadas a esta embarcação",{t:"painel",w:1,ro:1}]]});
      if(opt.painel) secs.push(secLotes);
      secs.push({t:"Horários e equipamento", g:"hor", opc:1, fechado:opt.curta, c:[["inicio_operacao","Início da movimentação de carga",{t:"dt",agora:1}], ["fim_operacao","Fim da movimentação de carga",{t:"dt",agora:1}], ["equipamento","Equipamento usado na movimentação",{w:1}]]});
      secs.push(secPax());
      if(!des) secs.push({t:"Previsão de saída e observações", fe:1, opc:1, fechado:opt.curta, c:[["saida","Previsão de saída",{t:"dt"}], ["observacoes","Observações",{t:"ta",w:1}]]});
    }
    if(!atr && opt.painel && sit !== "rascunhos") secs.push(secLotes);   /* os lotes podem ser cadastrados antes de a embarcação atracar */
    return {id:"operacao", t:"Operação", secs:secs};
  }
  if(id === "desatracacao"){
    var sai = [["saida","Data e hora da saída (desatracação)",{t:"dt",req:1,agora:1,def:"now"}]];
    if(!opt.sem_op) sai.push(["ton_movimentada","Toneladas finais, por produto",{t:"mov",w:1,comp:1}]);
    var ds = [{t:"Saída", c:sai}];
    if(!opt.sem_op){   /* janela só da saída (botão "Registrar desatracação"): leva também os dados finais da operação. Na edição completa eles ficam na aba Operação */
      ds.push({t:"Horários e equipamento", g:"hor", opc:1, c:[["inicio_operacao","Início da movimentação de carga",{t:"dt",agora:1}], ["fim_operacao","Fim da movimentação de carga",{t:"dt",agora:1}], ["equipamento","Equipamento usado na movimentação",{w:1}]]});
      ds.push(secPax());
    }
    ds.push({t:"Manobra de desatracação", c:manobraCampos("d_"), man:1, fe:1});
    ds.push({t:"Observações", fe:1, opc:1, c:[["observacoes","Observações",{t:"ta",w:1}]]});
    return {id:"desatracacao", t:"Desatracação", secs:ds};
  }
}
/* Abas de cada janela, por etapa. "Embarcação" = identificação; "Operação" = movimentação da carga.
   completa: edição do cartão (com os painéis de Balança e lotes); sem ela, o cadastro de uma embarcação nova. */
function idsBlocos(sit){
  return sit === "rascunhos" || sit === "previstos" ? ["dados","previsao","operacao"]
    : sit === "fundeados" ? ["dados","fundeio","operacao"]
    : sit === "atracados" ? ["dados","atracacao","operacao"]
    : ["dados","atracacao","operacao","desatracacao"];
}
function blocosDe(sit, completa){
  return idsBlocos(sit).map(function(i){
    var o = {};
    if(i === "operacao" && completa) o.painel = 1;
    if(i === "desatracacao") o.sem_op = 1;
    return bloco(i, sit, o);
  });
}
function todosCampos(b){ var o = []; b.secs.forEach(function(s){ s.c.forEach(function(f){ o.push(f); }); }); (b.mais || []).forEach(function(f){ o.push(f); }); return o; }

function opcoesNovo(){
  var o = [
    ["rascunhos", "Nova previsão", "O agente de navegação informou a embarcação. Fica em rascunho, só aqui dentro, até você publicar no MEP."],
    ["fundeados", "Embarcação que já chegou", "Já está fundeada, esperando para atracar."],
    ["atracados", "Embarcação que já atracou", "Registre a atracação e a manobra."],
    ["desatracados", "Embarcação que já saiu", "Para completar o histórico."]
  ];
  return o.filter(function(x){ return podeCriar(x[0]); });
}

function passosHtml(para){
  var nome = PASSOS.filter(function(p){ return p[0] === para; })[0][1];
  return '<p class="etapa-m">Etapa <b>'+(ORDEM[para] + 1)+' de '+PASSOS.length+'</b> · '+nome+'</p><ol class="steps" aria-label="Etapas">' + PASSOS.map(function(p){
    var c = ORDEM[p[0]] < ORDEM[para] ? "ok" : p[0] === para ? "cur" : "";
    return '<li class="'+c+'"'+(c === "cur" ? ' aria-current="step"' : "")+'>'+p[1]+'</li>';
  }).join("") + '</ol>';
}
var D_HERDA = ["d_bordo", "d_cabecos", "d_pratico", "d_rebocadores"];
function valorIni(f, rec, ctx){
  var k = f[0], o = f[2] || {}, v = rec[k] == null ? "" : String(rec[k]);
  if(ctx.herda && !v.trim() && D_HERDA.indexOf(k) >= 0){ var hv = rec[k.replace(/^d_/, "")]; v = hv == null ? "" : String(hv); }   /* bordo, cabeços, prático e rebocadores: copia da atracação, editável */
  if(o.def === "now" && ctx.avanco) return agoraDt();
  if(o.t === "dt") return dtIn(v);
  if(o.t === "dec") return v.replace(".", ",");
  return v;
}
function campoHtml(f, rec, ctx){
  var k = f[0], lab = f[1], o = f[2] || {}, t = o.t || "", v = valorIni(f, rec, ctx), id = "f_"+k, base = k.replace(/^d_/, ""), c;
  var list = SUG_CAMPOS.indexOf(base) >= 0 ? ' list="dl_'+base+'" autocomplete="off"' : "";
  var agora = o.agora ? '<button type="button" class="agora" data-agora="'+k+'">Agora</button>' : "";
  if(t === "painel") return '<div class="w pnl" data-k="'+k+'" data-painel="'+(k === "_p_lotes" ? "lotes" : "balanca")+'"><p class="meta">Carregando…</p></div>';
  if(t === "dt") c = '<div class="inl"><input type="datetime-local" id="'+id+'" min="2000-01-01T00:00" max="2099-12-31T23:59" value="'+esc(v)+'">'+agora+'</div>';
  else if(t === "hm") c = '<div class="inl"><input type="time" id="'+id+'" value="'+esc(v)+'">'+agora+'</div>';
  else if(t === "cabs" || t === "rebs"){
    var ehC = t === "cabs";
    c = '<div class="cp" data-cp="'+t+'" data-cpk="'+k+'"><input type="hidden" id="'+id+'" value="'+esc(v)+'"><div class="cp-chips" aria-live="polite"></div>' +
        '<div class="inl"><input class="cp-in"'+(ehC ? ' inputmode="numeric" maxlength="12" placeholder="Nº do cabeço (pode digitar vários: 47 50 53)"' : ' list="dl_reb_nomes" maxlength="40" placeholder="Nome do rebocador. Ex.: RB TUPI"')+' autocomplete="off"><button type="button" class="agora cp-add">Adicionar</button></div>' +
        '<div class="cp-sug"></div>' + (ehC ? "" : '<span class="cbk"><input type="checkbox" class="cp-sem"> <em>Sem rebocadores (manobra feita sem rebocador)</em></span>') + '</div>';
  }
  else if(t === "ta") c = '<textarea id="'+id+'" rows="3">'+esc(v)+'</textarea>';
  else if(t === "bordo"){
    var ob = [["", "—"], ["Boreste", "Boreste (lado direito)"], ["Bombordo", "Bombordo (lado esquerdo)"]];
    if(v && !ob.some(function(x){ return x[0] === v; })) ob.push([v, v]);
    c = '<select id="'+id+'">'+ob.map(function(x){ return '<option value="'+esc(x[0])+'"'+(x[0] === v ? " selected" : "")+'>'+esc(x[1])+'</option>'; }).join("")+'</select>';
  } else if(t === "cais"){
    var outros = listOf("atracados").filter(function(x){ return x.id !== ctx.id && !ehCB(x.cais); }), cbOn = ehCB(v), vb = caisBase(v), kb = caisKeys(vb)[0],
      mesmo = outros.filter(function(x){ return kb && caisKeys(x.cais).indexOf(kb) >= 0; }), cbv = rec.contra_bordo_de || (cbOn && mesmo.length === 1 ? mesmo[0].navio : ""), oc = ocupacao(ctx.id), op = [""].concat(BERCOS, PORTO.extras || []);   /* os berços do desenho do porto, na ordem dele, e locais fora de berço (ex.: MARINA) */ if(vb && op.indexOf(vb) < 0) op.push(vb);
    function opcaoBerco(x){
      var nome = x ? ((isNaN(x) && x !== "00-TA") ? x : "Berço " + x) : "Sem berço", kk = caisKeys(x)[0], oc2 = (ctx.ocupados && kk && oc[kk]) ? " · ocupado: " + oc[kk][0] : "";
      return '<option value="'+esc(x)+'"'+(x === vb ? " selected" : "")+'>'+esc(nome + oc2)+'</option>'; }
    var grupos = [], semCais = [], gi = {};   /* os berços agrupados pelo cais (pai) a que pertencem; o que não está no cadastro de cais fica solto, sem grupo */
    op.forEach(function(x){
      var cn = x && typeof caisNomeDe === "function" ? caisNomeDe(x) : "";
      if(!cn){ semCais.push(x); return; }
      if(gi[cn] == null){ gi[cn] = grupos.length; grupos.push({n:cn, l:[]}); }
      grupos[gi[cn]].l.push(x);
    });
    var optsB = grupos.length ? semCais.filter(function(x){ return !x; }).map(opcaoBerco).join("") + grupos.map(function(g){ return '<optgroup label="Cais '+esc(g.n)+'">'+g.l.map(opcaoBerco).join("")+'</optgroup>'; }).join("") + (semCais.filter(function(x){ return x; }).length ? '<optgroup label="Sem cais cadastrado">'+semCais.filter(function(x){ return x; }).map(opcaoBerco).join("")+'</optgroup>' : "") : op.map(opcaoBerco).join("");
    c = '<select id="'+id+'">'+optsB+'</select>' +
      '<span class="cbk"><input type="checkbox" id="'+id+'_cb"'+(cbOn ? " checked" : "")+'> <em>A contra bordo de outra embarcação (/CB)</em></span>' +
      '<span class="cbde" id="'+id+'_cbde_w"'+(cbOn ? "" : " hidden")+'><input id="'+id+'_cbde" list="dl_cbde" autocomplete="off" maxlength="60" placeholder="De qual embarcação? (nome da embarcação)" value="'+esc(cbv)+'"><small id="'+id+'_cbde_h"></small></span><datalist id="dl_cbde">'+mesmo.map(function(x){ return '<option value="'+esc(x.navio)+'">'; }).join("")+'</datalist>';
  } else if(t === "linhas"){
    c = '<div class="ln" id="ln"></div><button type="button" class="cg-add" id="ln_add">+ Adicionar produto</button><div class="ln-tot" id="ln_tot" aria-live="polite"></div>';
  } else if(t === "mov"){
    c = '<div class="mv" id="mv"></div><div class="ln-tot" id="mv_tot" aria-live="polite"></div>';
  } else if(t === "op"){
    c = '<div class="seg2" id="opseg" role="group" aria-label="Operação"><button type="button" data-op="CARGA">Com carga</button><button type="button" data-op="PASS">Passageiros</button><button type="button" data-op="SERV">Serviço (sem carga)</button></div>' +
        '<input id="f_servico" list="dl_servico" autocomplete="off" placeholder="Qual serviço? Ex.: Dragagem" hidden><input type="hidden" id="f_operacao" value="'+esc(v)+'">';
  } else if(t === "pais"){
    c = '<div class="inl"><input id="'+id+'" list="dl_paises" autocomplete="off" placeholder="Digite o país. Ex.: Panamá" value="'+esc(v)+'"><span class="flag-prev" id="fp_'+k+'">'+bandeiraHtml(v)+'</span></div>';
  } else if(t === "cbo"){
    c = '<input id="'+id+'" inputmode="numeric" maxlength="7" placeholder="0000/26" autocomplete="off" value="'+esc(v)+'"><div class="chips" id="sug_cbo"></div>';
  } else if(t === "tipoemb"){
    var ot = [""].concat(TIPOS_EMB); if(v && ot.indexOf(v) < 0) ot.push(v);
    c = '<select id="'+id+'">'+ot.map(function(x){ return '<option value="'+esc(x)+'"'+(x === v ? " selected" : "")+'>'+esc(x || "Não informado")+'</option>'; }).join("")+'</select>';
  } else if(t === "imo"){
    c = '<input id="'+id+'" inputmode="numeric" maxlength="9" placeholder="Só números" autocomplete="off" value="'+esc(v)+'">';
  } else c = '<input id="'+id+'"'+list+(t === "num" ? ' inputmode="numeric"' : t === "dec" ? ' inputmode="decimal"' : "")+' value="'+esc(v)+'">';
  var cl = (o.w ? "w" : "") + ((o.h || t === "hm") ? " h" : "");
  return '<label'+(cl ? ' class="'+cl+'"' : "")+' data-k="'+k+'"><span id="l_'+k+'">'+esc(lab)+'<i class="rq" hidden> *</i></span>'+c+'<small class="fh" id="h_'+k+'"></small><small class="fe" id="e_'+k+'"></small></label>';
}
/* Cada assunto vira um cartão recolhível. Começa aberto o que é essencial; fica recolhido o que é opcional
   (campo "fe:1" na seção) — a menos que já tenha algo preenchido, que a manobra seja o passo da vez ou que haja erro. */
var MAIS_GRUPOS = {nacionalidade:"Características da embarcação", comprimento:"Características da embarcação", tipo_embarcacao:"Características da embarcação", dwt:"Características da embarcação", gt:"Características da embarcação", calado:"Características da embarcação", porto_anterior:"Características da embarcação", proximo_porto:"Características da embarcação"};
/* Cada assunto tem a sua cor e o seu ícone (só visual: não muda nenhum dado). A cor vem de data-tone; as cores ficam em css/edit-premium.css. */
var ICO_CARD = {
  navio:'<path d="M3 18.5c1.4 1 2.8 1 4.2 0s2.8-1 4.2 0 2.8 1 4.2 0 2.8-1 4.2 0"/><path d="M4.5 14.5 6 9.5h12l1.5 5z"/><path d="M9.5 9.5V6h5v3.5"/>',
  caixa:'<path d="M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16z"/><path d="M3.5 8 12 12.5 20.5 8"/><path d="M12 12.5v8"/>',
  pino:'<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  ancora:'<circle cx="12" cy="5" r="2"/><path d="M12 7v14"/><path d="M8.5 10.5h7"/><path d="M4.5 14c.4 3.6 3.4 7 7.5 7s7.100-3.400 7.500-7"/>',
  bussola:'<circle cx="12" cy="12" r="9"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>',
  gente:'<circle cx="9" cy="8" r="3.200"/><path d="M3 20c0-3.300 2.700-6 6-6s6 2.700 6 6"/><circle cx="17" cy="9" r="2.400"/><path d="M17 14c2.500 0 4.500 1.900 4.500 4.500"/>',
  nota:'<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4"/><path d="M8.500 12h7M8.500 16h5"/>',
  relogio:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
  saida:'<path d="M10 4H5v16h5"/><path d="m15 8 4 4-4 4"/><path d="M19 12H9"/>',
  agenda:'<rect x="3.500" y="5" width="17" height="15.500" rx="2.500"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
  troca:'<path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/>',
  balanca:'<path d="M12 4v16M7 20h10"/><path d="M5 8h14"/><path d="m5 8-2.5 6a2.5 2.5 0 0 0 5 0zM19 8l-2.5 6a2.5 2.5 0 0 0 5 0z"/>'
};
function infoCard(t){   /* título do cartão -> [cor, ícone] */
  t = String(t || "").toLowerCase();
  if(/^manobra/.test(t)) return ["man", "bussola"];
  if(/balan[cç]a|autom[aá]tic/.test(t)) return ["op", "balanca"];
  if(/lotes/.test(t)) return ["op", "nota"];
  if(/passageiro|tripula/.test(t)) return ["pax", "gente"];
  if(/chegada|ber[cç]o/.test(t)) return ["ber", "pino"];
  if(/previs/.test(t)) return ["ber", "agenda"];
  if(/observa/.test(t)) return ["obs", "nota"];
  if(/hor[aá]rio|equipamento/.test(t)) return ["op", "relogio"];
  if(/movimenta/.test(t)) return ["op", "troca"];
  if(/opera[cç][aã]o|produto/.test(t)) return ["op", "caixa"];
  if(/^sa[ií]da/.test(t)) return ["sai", "saida"];
  if(/atraca/.test(t)) return ["ber", "ancora"];
  return ["id", "navio"];
}
function cardHtml(titulo, campos, rec, ctx, o){
  o = o || {};
  var cheio = campos.some(function(f){ var v = rec[f[0]]; return v != null && String(v).trim() !== ""; });
  var aberto = !o.fechado && (!o.fe || cheio || (o.man && ctx.avanco)), ic = infoCard(titulo);
  var gr = function(f){ return (f[2] && f[2].g) || ""; };
  var emMan = function(f){ return !!o.subt && gr(f) === "man"; }, emPax = function(f){ return !!o.subp && gr(f) === "pax"; };
  var base = campos.filter(function(f){ return !emMan(f) && !emPax(f); }), man = campos.filter(emMan), px = campos.filter(emPax);
  var svg = function(n, t){ return '<svg viewBox="0 0 24 24" width="'+t+'" height="'+t+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+ICO_CARD[n]+'</svg>'; };
  var corpo = base.map(function(f){ return campoHtml(f, rec, ctx); }).join("");
  if(man.length) corpo += '<div class="msub" data-man="1"><div class="msub-h"><span class="msub-i" aria-hidden="true">'+svg("bussola", 17)+'</span><b>'+esc(o.subt)+'</b></div>'+man.map(function(f){ return campoHtml(f, rec, ctx); }).join("")+'</div>';
  if(px.length) corpo += '<div class="msub pax" data-pax="1"><div class="msub-h"><span class="msub-i" aria-hidden="true">'+svg("gente", 17)+'</span><b>'+esc(o.subp)+'</b></div>'+(o.nota ? '<p class="cnota">'+esc(o.nota)+'</p>' : "")+px.map(function(f){ return campoHtml(f, rec, ctx); }).join("")+'</div>';
  return '<details class="fcard" data-tone="'+ic[0]+'"'+(o.man ? ' data-man="1"' : "")+(o.subt ? ' data-mancard="1"' : "")+(o.g ? ' data-g="'+o.g+'"' : "")+(aberto ? " open" : "")+'><summary>'+
    '<span class="ci" aria-hidden="true">'+svg(ic[1], 22)+'</span>'+
    '<span class="cm"><span class="cl"><span class="ct">'+esc(titulo)+'</span>'+(o.opc ? '<span class="co">opcional</span>' : "")+'</span>'+
    '<span class="ch">'+esc(campos.map(function(f){ return f[1]; }).join(" · "))+'</span></span><span class="cn" aria-hidden="true"></span></summary>'+
    '<div class="fg">'+(o.nota && !o.subp ? '<p class="cnota">'+esc(o.nota)+'</p>' : "")+corpo+'</div></details>';
}
function paneHtml(b, rec, ctx){
  var h = b.info ? '<p class="info">'+b.info+'</p>' : "";
  b.secs.forEach(function(s){ h += s.t ? cardHtml(s.t, s.c, rec, ctx, s) : '<div class="fg">'+s.c.map(function(f){ return campoHtml(f, rec, ctx); }).join("")+'</div>'; });
  if(b.mais && b.mais.length){
    var gr = [], idx = {};
    b.mais.forEach(function(f){ var t = MAIS_GRUPOS[f[0]] || "Previsões e observações"; if(!(t in idx)){ idx[t] = gr.length; gr.push({t:t, c:[]}); } gr[idx[t]].c.push(f); });
    gr.forEach(function(g){ h += cardHtml(g.t, g.c, rec, ctx, {fe:1, opc:1}); });
  }
  return h;
}

/* Abre a janela de uma etapa. cfg: {s, titulo, sub, para, blocos, acoes:[{rot,sit,toast,pri,id}], avanco, preValidar, rodape} */
function abrirForm(cfg){
  var s = cfg.s, rec = s ? s.rec : {}, atual = s ? sitKey(s) : "", destPerm = permCampos(atual, cfg.acoes[0].sit);
  if(!destPerm){ toast("Você não é responsável por esta etapa.", true); return; }
  var ctx = {id:s ? s.id : "", avanco:!!cfg.avanco, herda:!!cfg.herda, ocupados:cfg.acoes[0].sit === "atracados"};
  var visto = {};   /* campos de passageiros aparecem uma vez só por janela (no cartão da operação; senão, no cartão próprio) */
  var blocos = cfg.blocos.map(function(b){
    var ok = function(f){ return destPerm.todos || destPerm.set[f[0]] || (f[2] && f[2].ro); };   /* ro = painel só de leitura (Balança, lotes): todo mundo que abre a janela vê */
    var novoPax = function(f){ if(G_PAX.indexOf(f[0]) < 0) return true; if(visto[f[0]]) return false; visto[f[0]] = 1; return true; };
    b.secs = b.secs.map(function(sc){
      var c = sc.c.filter(ok);
      if(sc.subp && !c.some(function(f){ return !(f[2] && f[2].g === "pax"); })) c = [];   /* quem só mexe nos números fica com o cartão próprio da etapa */
      return {t:sc.t, subt:sc.subt, subp:sc.subp, g:sc.g, nota:sc.nota, man:sc.man, fe:sc.fe, opc:sc.opc, fechado:sc.fechado, c:c.filter(novoPax)};
    }).filter(function(sc){ return sc.c.length; });
    if(b.mais) b.mais = b.mais.filter(ok);
    return b;
  }).filter(function(b){ return b.secs.length || (b.mais && b.mais.length); });
  if(!blocos.length){ toast("Não há nada para você preencher nesta etapa.", true); return; }
  cfg.blocos = blocos;
  var html = '<div class="dh"><button type="button" class="dx" data-cx tabindex="-1" aria-label="Fechar">✕</button><h2>'+esc(cfg.titulo)+'</h2>'+(cfg.sub ? '<p class="dsub">'+cfg.sub+'</p>' : "")+passosHtml(cfg.para)+(cfg.acoes.some(function(a){ return a.sit === "previstos"; }) ? '<p class="nota">Campos com * são obrigatórios para publicar.</p>' : "")+'</div>';
  if(blocos.length > 1) html += '<div class="tabs2" role="tablist">'+blocos.map(function(b, i){ return '<button type="button" role="tab" class="t2" data-tab="'+b.id+'" aria-selected="'+(i === 0)+'">'+esc(b.t)+'<i class="dot" hidden></i></button>'; }).join("")+'</div>';
  html += '<div class="scroller"><p class="nota" id="nota_simples" hidden>Embarcação brasileira com menos de '+LIM_SIMPLES+' m: registro simplificado. Só data e hora de chegada e de saída; praticagem e manobras não são pedidas.</p>';
  blocos.forEach(function(b, i){ html += '<div class="tp" data-pane="'+b.id+'"'+(i ? " hidden" : "")+'>'+paneHtml(b, rec, ctx)+'</div>'; });
  html += SUG_CAMPOS.map(function(k){ return '<datalist id="dl_'+k+'"></datalist>'; }).join("") + '<datalist id="dl_servico"></datalist><datalist id="dl_paises">'+PAISES.map(function(p){ return '<option value="'+esc(p.pais)+'" label="Bandeira '+esc(p.nome)+'">'; }).join("")+'</datalist>';
  html += '<div class="avs" id="avs" aria-live="polite"></div></div><div class="btns">'+(cfg.rodape ? '<span class="rod">'+cfg.rodape+'</span>' : "")+'<button class="btn" data-cx type="button">Cancelar</button>'+
    cfg.acoes.map(function(a, i){ return '<button class="btn'+(a.pri ? " pri" : "")+'" data-go="'+i+'" type="button">'+esc(a.rot)+'</button>'; }).join("")+'</div>';
  var d = dlg(html, true), sujo = false, ack = "";
  carregarSug();
  var q = function(sel){ return d.querySelector(sel); }, F = function(k){ return d.querySelector("#f_"+k); };
  /* campo escondido de verdade (modo da operação, simplificado...) — e NÃO só porque está numa aba que não é a que se vê agora */
  function oculto(el){ for(var x = el; x && !(x.classList && x.classList.contains("tp")); x = x.parentElement) if(x.hidden) return true; return false; }
  var campos = []; blocos.forEach(function(b){ todosCampos(b).forEach(function(f){ campos.push({k:f[0], l:f[1], o:f[2] || {}, b:b.id}); }); });

  /* --- fechar sem perder o que foi digitado por engano --- */
  function fechar(){ if(sujo && !confirm("Descartar o que você preencheu?")) return; d.close(); }
  d.addEventListener("cancel", function(e){ if(sujo && !confirm("Descartar o que você preencheu?")) e.preventDefault(); });
  Array.prototype.forEach.call(d.querySelectorAll("[data-cx]"), function(b){ b.onclick = fechar; });
  d.addEventListener("input", function(){ sujo = true; ack = ""; limparAvisos(); });
  d.addEventListener("change", function(){ sujo = true; });

  /* --- abas --- */
  function aba(id){
    Array.prototype.forEach.call(d.querySelectorAll(".tp"), function(p){ p.hidden = p.getAttribute("data-pane") !== id; });
    Array.prototype.forEach.call(d.querySelectorAll(".t2"), function(t){ t.setAttribute("aria-selected", String(t.getAttribute("data-tab") === id)); });
  }
  Array.prototype.forEach.call(d.querySelectorAll(".t2"), function(t){ t.onclick = function(){ aba(t.getAttribute("data-tab")); }; });

  /* --- contador "preenchidos/total" no cabeçalho de cada cartão --- */
  function contar(){
    Array.prototype.forEach.call(d.querySelectorAll(".fcard"), function(cd){
      var labs = Array.prototype.filter.call(cd.querySelectorAll("label[data-k]"), function(lb){ var mb = lb.closest("[data-man]"); return !oculto(lb) && !(mb && mb.style.display === "none"); }), n = 0;
      labs.forEach(function(lb){
        if(Array.prototype.some.call(lb.querySelectorAll("input:not([type=checkbox]):not([readonly]),select,textarea"), function(x){ return String(x.value || "").trim() !== ""; })) n++;
      });
      var cn = cd.querySelector(".cn"); if(cn) cn.textContent = labs.length ? n + "/" + labs.length : "";
      cd.classList.toggle("cheio", labs.length > 0 && n === labs.length);
    });
  }
  d.addEventListener("input", contar); d.addEventListener("change", contar);
  d.addEventListener("click", function(){ setTimeout(contar, 0); });

  /* --- botão "Agora" --- */
  d.addEventListener("click", function(e){
    var b = e.target.closest("[data-agora]"); if(!b) return;
    var k = b.getAttribute("data-agora"), el = F(k); if(!el) return;
    el.value = el.type === "time" ? agoraHm() : agoraDt(); sujo = true; ack = ""; limparAvisos(); el.dispatchEvent(new Event("input", {bubbles:true}));
  });

  /* --- contra bordo: o campo só aparece ao marcar a opção, e só sugere as embarcações JÁ ATRACADAS no berço escolhido --- */
  (function(){
    var sel = F("cais"), cbx = F("cais_cb"), w = q("#f_cais_cbde_w"), inp = F("cais_cbde"), dl = q("#dl_cbde"), hint = q("#f_cais_cbde_h");
    if(!sel || !cbx || !w || !inp || !dl) return;
    function hosts(){
      var kb = caisKeys(sel.value)[0]; if(!kb) return [];
      return listOf("atracados").filter(function(x){ return x.id !== ctx.id && !ehCB(x.cais) && caisKeys(x.cais).indexOf(kb) >= 0; });
    }
    function sync(abriu){
      w.hidden = !cbx.checked;
      var hs = hosts();
      dl.innerHTML = hs.map(function(x){ return '<option value="' + esc(x.navio) + '">'; }).join("");
      if(hint) hint.textContent = !sel.value ? "Escolha primeiro o berço." : hs.length ? "Sugestões: embarcações atracadas no berço " + sel.value + "." : "Nenhuma embarcação atracada no berço " + sel.value + ".";
      if(cbx.checked){
        if(hs.length === 1 && !inp.value.trim()) inp.value = hs[0].navio;
        if(abriu === true) inp.focus();
      }
    }
    cbx.addEventListener("change", function(){ sync(true); });
    sel.addEventListener("change", function(){ if(cbx.checked) inp.value = ""; sync(false); });
    sync(false);
  })();

  /* --- operação: "Com carga" (produtos, cada um descarga ou embarque) ou "Serviço" (sem carga) --- */
  var seg = q("#opseg"), modo = (function(){ var op = rec.operacao || ""; if((rec.cargas || []).length || comCarga(op)) return "CARGA"; if(ehPass(op)) return "PASS"; if(op) return "SERV"; return seg ? "CARGA" : ""; })();
  function aplicarOp(){
    if(!seg) return;
    Array.prototype.forEach.call(seg.querySelectorAll("button"), function(b){ b.setAttribute("aria-pressed", String(b.getAttribute("data-op") === modo)); });
    F("servico").hidden = modo !== "SERV";
    var pr = d.querySelector('[data-k="cargas"]'); if(pr) pr.hidden = modo !== "CARGA";
    var ol = F("operador"); if(ol && ol.closest("label")) ol.closest("label").hidden = modo === "CARGA";   /* com carga, o operador é de cada produto; serviço e passageiros têm um operador só */
    opqPintaVes();
    aplicarModo();
  }
  /* passageiros: mostra o cartão de embarque/desembarque (pessoas) e esconde o que é de carga */
  function aplicarModo(){
    var P = modo === "PASS", cs = function(sel, fn){ Array.prototype.forEach.call(d.querySelectorAll(sel), fn); };
    cs('[data-pax]', function(w){ w.hidden = !P; });
    cs('.fcard[data-g="pass"]', function(c){ c.hidden = !P; });
    cs('.fcard[data-g="carga"]', function(c){ c.hidden = P; });
    cs('.fcard[data-g="auto"],.fcard[data-g="lotes"]', function(c){ c.hidden = P; });
    ["ton_movimentada", "equipamento"].forEach(function(k){ var l = d.querySelector('label[data-k="' + k + '"]'); if(l) l.hidden = P; });
    var sw = {inicio_operacao:"Início do embarque/desembarque", fim_operacao:"Fim do embarque/desembarque"};
    Object.keys(sw).forEach(function(k){ var sp = d.querySelector("#l_" + k), t = sp && sp.firstChild; if(t && t.nodeType === 3){ if(!sp.dataset.orig) sp.dataset.orig = t.nodeValue; t.nodeValue = P ? sw[k] : sp.dataset.orig; } });
    cs('.fcard[data-g="opr"] .ct', function(t){ if(!t.dataset.orig) t.dataset.orig = t.textContent; t.textContent = modo === "PASS" ? "Operação de passageiros" : modo === "SERV" ? "Operação e operador" : t.dataset.orig; });
    cs('.fcard[data-g="opr"]', function(c){ c.hidden = !Array.prototype.some.call(c.querySelectorAll("label[data-k]"), function(l){ return !oculto(l); }); });   /* quem só edita os números e a operação não é de passageiros: nada a mostrar */
    cs('.fcard[data-g="hor"] .ct', function(t){ if(!t.dataset.orig) t.dataset.orig = t.textContent; t.textContent = P ? "Horários do embarque e desembarque" : t.dataset.orig; });
  }
  if(seg){
    var v0 = F("operacao").value; if(v0 && !comCarga(v0) && !ehPass(v0)) F("servico").value = v0;
    seg.addEventListener("click", function(e){
      var b = e.target.closest("[data-op]"); if(!b) return;
      modo = b.getAttribute("data-op"); aplicarOp(); sujo = true; ack = ""; limparAvisos();
      if(modo === "CARGA" && lnBox && !LIN.length){ LIN.push(novaLinha()); lnDraw(); lnSync(); }
      if(modo === "SERV") F("servico").focus();
      if(modo === "PASS"){ var te = F("tipo_embarcacao"); if(te && !te.value) te.value = "Passageiros / Cruzeiro"; }   /* só sugere o tipo se estiver em branco */
    });
    aplicarOp();
  }
  aplicarModo();

  (function(){ var ol = F("operador"), lb = ol && ol.closest("label"); if(!lb) return; opqVes = document.createElement("div"); opqVes.className = "op-q"; lb.parentNode.insertBefore(opqVes, lb.nextSibling); ol.addEventListener("input", opqPintaVes); })();
  opqCarregar().then(function(){ if(document.body.contains(d)){ pintarSug(montarSug(SUG_CACHE || todosRegistros())); opqPintaTudo(); } });
  /* --- produtos: uma linha por produto (sentido, tipo, toneladas, cliente, operador, origem/destino) --- */
  var lnBox = q("#ln"), lnTot = q("#ln_tot"), mvBox = q("#mv"), mvTot = q("#mv_tot");
  var mvComp = campos.some(function(c){ return c.k === "ton_movimentada" && c.o.comp; }), podeEstr = !!(destPerm.todos || destPerm.set.cargas);
  var LIN = (s && s.linhas ? s.linhas : []).map(function(l){ return {id:l.id, s:l.s, p:l.p, e:l.e.slice(), u:l.u, pu:l.pu, teu:l.teu || "", t:l.t, m:l.m, cli:l.cli, op:l.op, od:l.od, n:l.n || "", w:l.w || "", wx:l.wx || "", wpor:l.wpor || "", wem:l.wem || "", wq:l.wq || "", tol:l.tol || "", src:l.src || "", mb:l.mb || "", am:l.am || null, amb:l.amb || ""}; });
  function novaLinha(ant){ return {id:"n" + Math.random().toString(36).slice(2, 8), s:ant ? ant.s : "", p:"", e:[], u:"", pu:"", teu:"", t:"", m:"", cli:"", op:ant ? ant.op : "", od:"", n:""}; }   /* produto novo já vem com o sentido e o operador do anterior */
  function dicaProd(p){ p = String(p || "").trim(); if(!p) return ""; return PRODUTOS_PADRAO.indexOf(prodPadrao(p)) >= 0 ? "" : "Este produto não está na lista. Escolha um da lista ou cadastre o nome genérico."; }
  function lnValidas(){ return LIN.filter(function(l){ return l.p.trim(); }); }
  /* Operador: lista fechada (cadastro Operadores). Grafia aproximada vira o nome oficial; o que não está no cadastro é barrado,
     exceto o que já era desta embarcação (registro antigo), para não travar quem só quer mudar outra coisa. */
  var opsVelhos = null;
  function opVelho(txt){ if(!opsVelhos){ opsVelhos = {}; ((s && s.linhas) || []).forEach(function(l){ opsVelhos[opqNorm(l.op)] = 1; }); String(rec.operador || "").split(" / ").forEach(function(x){ opsVelhos[opqNorm(x)] = 1; }); } return !!opsVelhos[opqNorm(txt)]; }
  function opOficial(txt){ var t = String(txt || "").trim(); if(!t || !OPQ.lista || !OPQ.lista.length) return t; var a = opqAcha(t); return a ? opDisp(a) : t; }
  function opForaCad(txt){ var t = String(txt || "").trim(); if(!t || !OPQ.lista || !OPQ.lista.length || opVelho(t)) return false; var a = opqAcha(t); return !a || String(a.ativo).toLowerCase() === "nao"; }   /* fora do cadastro ou inativo (o que já era da embarcação passa) */
  function lnWire(l){ var n = function(x){ return x === "" ? "" : qtdNum(x); }; return {id:l.id, s:l.s, p:prodPadrao(l.p), e:l.e.map(function(i){ return EMBS[i][1]; }), u:n(l.u), pu:n(l.pu), teu:n(l.teu), t:n(l.t), m:n(l.m), cli:l.cli.trim(), op:opOficial(l.op), od:l.od.trim(), n:l.n || "", w:l.w || "", wx:l.wx ? 1 : "", wq:String(l.wq || "").trim(), tol:l.tol ? qtdNum(l.tol) : "", src:l.src || ""}; }
  function opLabel(L){ var dd = L.some(function(l){ return l.s === "D"; }), ee = L.some(function(l){ return l.s === "E"; }); return dd && ee ? "IMPORTAÇÃO + EXPORTAÇÃO" : dd ? "IMPORTAÇÃO" : ee ? "EXPORTAÇÃO" : ""; }
  function opVal(){ return modo === "PASS" ? "PASSAGEIROS" : modo === "SERV" ? F("servico").value.trim().toUpperCase() : (lnBox ? opLabel(lnValidas()) : (rec.operacao || "")); }
  function somaL(sent, campo){ var t = 0; lnValidas().forEach(function(l){ if(!sent || l.s === sent) t += qtdNum(l[campo || "t"]); }); return Math.round(t * 1000) / 1000; }
  function rotLinha(l){ var P = l.p.trim().toUpperCase(); return l.e.length ? l.e.map(function(j){ return P + "-" + EMBS[j][1]; }).join(" + ") : P; }
  function iconeSent(l){ return l.s ? '<span class="sent '+(l.s === "E" ? "e" : "d")+'">'+(l.s === "E" ? "↑" : "↓")+'</span> ' : ""; }
  function lnCalc(i){   /* unidades × peso unitário = toneladas (atualiza o campo sem redesenhar) */
    var l = LIN[i], u = qtdNum(l.u), pu = qtdNum(l.pu), calc = u > 0 && pu > 0, box = lnBox.querySelector('.cg-t[data-i="'+i+'"]');
    if(calc) l.t = qtdFmt(String(Math.round(u * pu * 1000) / 1000).replace(".", ","));
    if(box){ box.readOnly = calc; if(calc) box.value = l.t; }
  }
  /* tipo de carga sugerido: combustível = granel líquido; contêiner = contêiner. Só preenche se estiver vazio. */
  function tipoPadraoLinha(l){
    if(l.e.length) return false;
    if(ehCombustivel(l.p)) l.e = [EMB_GL]; else if(/^CONT[EÊ]INER/i.test(l.p)) l.e = [EMB_CT]; else return false;
    return true;
  }
  /* ---- NCM (Receita Federal): busca por nome ou código, dentro de cada produto ---- */
  function dicaNcm(l){
    if(!l.n) return "";
    var d = NCM.produtoDe(l.n, PROD_NCM), p = l.p.trim() ? prodPadrao(l.p) : "";
    return d && p && d !== p && PRODUTOS_PADRAO.indexOf(p) >= 0 ? "Este NCM é de " + d + ", e o produto escolhido é " + p + ". Confira." : "";
  }
  function ncmHtml(l, i){
    var h = '<div class="ncm-w" data-i="'+i+'"><span class="ncm-lab">NCM <small>(Receita Federal · opcional)</small></span>';
    if(l.n){
      var it = NCM.item(l.n);
      h += '<div class="ncm-chip"><b>'+esc(NCM.fmt(l.n))+'</b><span>'+esc(it ? NCM.rotulo(it) : "")+'</span><button type="button" class="ncm-x" data-ncmx="'+i+'">Trocar</button></div>';
    } else {
      h += '<input class="ncm-in" data-i="'+i+'" autocomplete="off" maxlength="60" placeholder="Digite o nome ou o código. Ex.: açúcar, 1701" value="'+esc(l.nq || "")+'"><div class="ncm-res" data-i="'+i+'" hidden></div>';
    }
    return h + '<small class="ln-hint fh ncm-hint" data-i="'+i+'">'+esc(dicaNcm(l))+'</small></div>';
  }
  function ncmMostrar(i, txt){
    var l = LIN[i], box = lnBox && lnBox.querySelector('.ncm-res[data-i="'+i+'"]'); if(!l || !box) return;
    if(!NCM.pronto()){
      box.hidden = false; box.innerHTML = '<div class="ncm-msg">Carregando a tabela da Receita Federal…</div>';
      NCM.carregar().then(function(){ var inp = lnBox && lnBox.querySelector('.ncm-in[data-i="'+i+'"]'); if(inp) ncmMostrar(i, inp.value); }, function(){ box.innerHTML = '<div class="ncm-msg">Não consegui carregar a tabela de NCM agora. Tente de novo em instantes.</div>'; });
      return;
    }
    var q = String(txt || "").trim(), pref = l.p.trim() ? (PROD_NCM[prodPadrao(l.p)] || []) : [];
    if(!q && !pref.length){ box.hidden = true; box.innerHTML = ""; return; }
    var r = NCM.buscar(q, {prefixos:pref, mapa:PROD_NCM, max:30});
    box.hidden = false;
    box.innerHTML = (!q ? '<div class="ncm-msg">NCM de '+esc(prodPadrao(l.p))+':</div>' : "") + (r.itens.length ? r.itens.map(function(it){
      var dono = NCM.produtoDe(it.c, PROD_NCM);
      return '<button type="button" class="ncm-op" data-ncmok="'+it.c+'" data-i="'+i+'"><b>'+esc(NCM.fmt(it.c))+'</b>'+(dono ? '<em>'+esc(dono)+'</em>' : "")+'<span>'+esc(NCM.rotulo(it))+'</span><small>'+esc(NCM.posicao(it))+'</small></button>';
    }).join("") + (r.total > r.itens.length ? '<div class="ncm-msg">Mostrando '+r.itens.length+' de '+r.total+'. Escreva mais para filtrar.</div>' : "") : '<div class="ncm-msg">Nada encontrado. Tente outra palavra ou o código (ex.: 1701).</div>');
  }
  function ncmEscolher(i, code){
    var l = LIN[i]; if(!l) return;
    var it = NCM.item(code), dono = NCM.produtoDe(code, PROD_NCM);
    l.n = code; l.nq = "";
    if(!l.p.trim()){
      if(dono){ l.p = dono; tipoPadraoLinha(l); }                                   /* NCM conhecido: o produto vem junto */
      else { l.novo = true; l.nn = NCM.sugestaoNome(it); l.nnNcm = code; }          /* NCM sem produto na lista: abre o cadastro do produto novo, já com um nome sugerido */
    }
    lnDraw(); lnSync(); sujo = true; ack = ""; limparAvisos();
    if(l.novo){ var nn = lnBox.querySelector('.ln-nn[data-i="'+i+'"]'); if(nn) nn.focus(); }
  }
  function prodOpcoes(l){   /* lista fechada: só os produtos cadastrados (agrupados, quando têm grupo). Produto novo só nasce de um NCM, no campo abaixo. */
    var cur = l.p.trim(), padrao = cur ? prodPadrao(cur) : "", dentro = !cur || PRODUTOS_PADRAO.indexOf(padrao) >= 0;
    function op1(x){ return '<option value="'+esc(x)+'"'+(x === padrao ? " selected" : "")+'>'+esc(x)+'</option>'; }
    var ord = PRODUTOS_PADRAO.slice().sort(function(a, b){ return a.localeCompare(b, "pt"); }), grupos = {}, soltos = [], h = '<option value=""'+(cur ? "" : " selected")+'>Produto (nome genérico, ex.: fertilizante)…</option>';
    ord.forEach(function(x){ var g = PROD_GRUPO[x]; if(g){ (grupos[g] = grupos[g] || []).push(x); } else soltos.push(x); });
    h += soltos.map(op1).join("");
    Object.keys(grupos).sort().forEach(function(g){ h += '<optgroup label="'+esc(g)+'">'+grupos[g].map(op1).join("")+'</optgroup>'; });
    if(!dentro) h += '<option value="'+esc(cur)+'" selected>'+esc(cur)+' (fora da lista)</option>';
    if(EDIT.admin || tem("previsao")) h += '<option value="__novo__">+ Cadastrar outro nome genérico…</option>';
    return h;
  }
  function novoPainel(l, i){   /* NCM que ainda não tem nome no line-up: dá um nome curto (é o que o público vê); o NCM e a descrição oficial ficam guardados */
    var it = NCM.item(l.nnNcm);
    var gs = {}; Object.keys(PROD_GRUPO).forEach(function(k){ gs[PROD_GRUPO[k]] = 1; });
    var gp = '<option value="">Sem grupo</option>' + Object.keys(gs).sort().map(function(g){ return '<option value="'+esc(g)+'">'+esc(g)+'</option>'; }).join("");
    return '<div class="ln-novo" data-i="'+i+'"><strong>'+(l.nnNcm ? "Nome deste NCM no line-up" : "Novo nome genérico")+'</strong>'+
      (l.nnNcm ? '<div class="ncm-chip"><b>'+esc(NCM.fmt(l.nnNcm))+'</b><span>'+esc(it ? NCM.rotulo(it) : "")+'</span></div>' : "")+
      '<label class="ln-nl"><span>Nome curto <small>(é o que o público vê)</small></span><input class="ln-nn" data-i="'+i+'" maxlength="40" autocomplete="off" placeholder="Ex.: Fertilizantes" value="'+esc(l.nn || "")+'"></label>'+
      '<small>Um produto de cada vez. Sem sacos, granel ou big bag no nome.</small>'+
      '<select class="ln-ng" data-i="'+i+'" aria-label="Grupo">'+gp+'</select>'+
      '<div class="ln-na"><button type="button" class="cg-add" data-nok="'+i+'">Cadastrar e usar</button><button type="button" class="ln-nc" data-nx="'+i+'">Cancelar</button></div>'+
      '<small class="msg bad ln-nmsg" data-i="'+i+'"></small></div>';
  }
  /* ---- Porto: lista fechada ----
     Conferir = trocar pelo nome padrão; porto da lista oficial ainda não cadastrado é cadastrado na hora (qualquer editor);
     porto que não está em lugar nenhum abre um painel para cadastrar (administrador ou previsão, com país). */
  function portoPainelFora(el){ var w = el.closest("label") || el.parentNode; var pn = w && w.nextElementSibling; return pn && pn.classList && pn.classList.contains("pt-novo") ? pn : null; }
  function portoLimpaPainel(el){ var pn = portoPainelFora(el); if(pn) pn.remove(); }
  function portoSetValor(el, v){
    if(el.value !== v){ el.value = v; el.dispatchEvent(new Event("input", {bubbles:true})); }
    var i = el.getAttribute("data-i"); if(i != null && LIN[+i] && (el.classList.contains("ln-d") || el.classList.contains("mv-d"))) LIN[+i].od = v;   /* o modelo da linha acompanha, mesmo se o campo já saiu da tela */
  }
  function portoPainel(el, nome, resto){
    portoLimpaPainel(el);
    var paises = PAISES.slice().sort(function(a, b){ return a.pais.localeCompare(b.pais, "pt-BR"); }).map(function(p){ return '<option value="'+esc(p.pais)+'">'+esc(p.pais)+'</option>'; }).join("");
    var pn = document.createElement("div"); pn.className = "ln-novo pt-novo";
    pn.innerHTML = '<strong>Porto fora da lista</strong><small>Este porto não está na lista. Confira a grafia, ou cadastre como porto novo.</small>'+
      '<label class="ln-nl"><span>Nome do porto</span><input class="pt-nome" maxlength="60" autocomplete="off" value="'+esc(nome)+'"></label>'+
      '<label class="ln-nl"><span>País</span><select class="pt-pais"><option value="">Escolha o país…</option>'+paises+'</select></label>'+
      '<div class="ln-na"><button type="button" class="cg-add pt-ok">Cadastrar e usar</button><button type="button" class="ln-nc pt-x">Cancelar</button></div><small class="msg bad pt-msg"></small>';
    var w = el.closest("label") || el.parentNode; if(!w || !w.parentNode) return; w.parentNode.insertBefore(pn, w.nextSibling);
    pn.querySelector(".pt-x").addEventListener("click", function(){ pn.remove(); });
    pn.querySelector(".pt-ok").addEventListener("click", function(ev){
      var bt = ev.currentTarget, msg = pn.querySelector(".pt-msg"), nm = pn.querySelector(".pt-nome").value, ps = pn.querySelector(".pt-pais").value;
      bt.disabled = true; msg.textContent = "";
      post({acao:"porto_novo", nome:nm, pais:ps}).then(function(j){
        catalogoPortosAcrescentar(j.portos); pn.remove();
        var partes = String(el.value).split("/").map(function(x){ return x.trim(); }), kn = _portoKey(nome);
        portoSetValor(el, partes.map(function(x){ return _portoKey(x) === kn ? j.nome : x; }).join(" / "));
        toast("Porto " + j.nome + " cadastrado na lista."); portoConferir(el);
      }, function(er){ bt.disabled = false; msg.textContent = er.message; });
    });
    var f = pn.querySelector(".pt-nome"); if(f) f.focus();
  }
  function portoConferir(el){
    var v = String(el.value || "").trim(); portoLimpaPainel(el); if(!v) return;
    carregarPortos(function(){
      if(!document.body.contains(el)){   /* o campo foi redesenhado: segue no campo da linha de produto */
        var ii = el.getAttribute("data-i"), novo = lnBox && ii != null ? lnBox.querySelector('.ln-d[data-i="'+ii+'"]') : null;
        if(!novo){ portoSetValor(el, v); return; } el = novo;
      }
      var partes = v.split("/").map(function(x){ return x.trim(); }).filter(Boolean), fora = "", adotar = [], saida = [];
      partes.forEach(function(p){
        var r = acharPorto(p);
        if(!r){ saida.push(p); if(!fora) fora = p; return; }
        saida.push(r.nome); if(!r.cad) adotar.push(r);
      });
      portoSetValor(el, saida.join(" / "));
      (function proximo(i){
        if(i >= adotar.length){ if(fora) portoPainel(el, fora); return; }
        var r = adotar[i];
        post({acao:"porto_novo", nome:r.nome, locode:r.loc, pais:r.pais}).then(function(j){ catalogoPortosAcrescentar(j.portos); proximo(i + 1); }, function(){ proximo(i + 1); });
      })(0);
    });
  }
  /* --- qualificação do operador: avisos sob o campo (por produto, ou do operador único de serviço/passageiros) --- */
  var opqVes;
  function opqPintaLinha(i){ var l = LIN[i], bx = lnBox && lnBox.querySelector('.op-q[data-i="'+i+'"]'); if(l && bx) bx.innerHTML = opqHtml(opqAvalia(l.op, opqTiposDe([l]))); }
  function opqTiposVes(){ return modo === "PASS" ? ["Passageiros"] : []; }
  function opqPintaVes(){ if(!opqVes) return; var ol = F("operador"); opqVes.hidden = modo === "CARGA"; opqVes.innerHTML = modo === "CARGA" || !ol ? "" : opqHtml(opqAvalia(ol.value, opqTiposVes())); }
  function opqPintaTudo(){ LIN.forEach(function(l, i){ opqPintaLinha(i); }); opqPintaVes(); }
  function opqAvisosSalvar(){   /* os avisos que entram na confirmação "Salvar mesmo assim" */
    var out = [], vistos = {};
    function junta(nome, a, rotulo){
      if(!a || !a.op) return;
      var ch = opqNorm(a.op.nome);
      if(!vistos[ch]){ vistos[ch] = 1; a.ger.forEach(function(x){ out.push("Operador " + opDisp(a.op) + ": " + x.t.replace(/\.$/, "") + "."); }); }
      a.tipos.forEach(function(x){ out.push("Operador " + opDisp(a.op) + (rotulo ? " (" + rotulo + ")" : "") + ": " + x.t); });
    }
    if(modo === "CARGA") lnValidas().forEach(function(l){ junta(l.op, opqAvalia(l.op, opqTiposDe([l])), rotLinha(l)); });
    else { var ol = F("operador"); if(ol) junta(ol.value, opqAvalia(ol.value, opqTiposVes()), ""); }
    return out;
  }
  function lnDraw(foco){
    if(!lnBox) return;
    lnBox.innerHTML = LIN.map(function(l, i){
      var ct = l.e.indexOf(EMB_CT) >= 0 || !!l.teu, un = l.e.indexOf(EMB_CG) >= 0 || ct || !!l.u || !!l.pu, calc = un && qtdNum(l.u) > 0 && qtdNum(l.pu) > 0, cur = l.e.join(","), op = '<option value="">Tipo de carga…</option>';
      EMBS.forEach(function(m, j){ op += '<option value="'+j+'"'+(cur === String(j) ? " selected" : "")+'>'+esc(m[0]+" ("+m[1]+")")+'</option>'; });
      if(l.e.length > 1) op += '<option value="'+cur+'" selected>'+esc(l.e.map(function(j){ return EMBS[j][0]; }).join(" + "))+'</option>';   /* registro antigo com duas embalagens: mantém como está */
      var od = l.s === "E" ? "Destino da carga" : l.s === "D" ? "Origem da carga" : "Origem / destino da carga";
      return '<div class="ln-r" data-i="'+i+'"><div class="ln-h"><div class="seg2 ln-s" role="group" aria-label="Descarga ou embarque"><button type="button" data-ls="D" aria-pressed="'+(l.s === "D")+'">↓ Descarga</button><button type="button" data-ls="E" aria-pressed="'+(l.s === "E")+'">↑ Embarque</button></div>'+(LIN.length > 1 ? '<button type="button" class="cg-x" data-lx="'+i+'" aria-label="Remover este produto">✕</button>' : "")+'</div>'+
        '<select class="ln-p" data-i="'+i+'" aria-label="Produto">'+prodOpcoes(l)+'</select><small class="ln-hint fh" data-i="'+i+'">'+esc(dicaProd(l.p))+'</small>'+(l.novo ? novoPainel(l, i) : "")+ncmHtml(l, i)+
        '<div class="cg-e"><select class="ln-e" data-i="'+i+'" aria-label="Tipo de carga">'+op+'</select></div>'+
        (un ? '<div class="cg-q"><label><span>'+(ct ? "Contêineres" : "Unidades")+' <small>'+(ct ? "(quantidade)" : "(contêineres, bobinas)")+'</small></span><input class="cg-u" data-i="'+i+'" inputmode="numeric" autocomplete="off" placeholder="0" value="'+esc(l.u)+'"></label><label><span>Peso unitário (t)</span><input class="cg-pu" data-i="'+i+'" inputmode="decimal" autocomplete="off" placeholder="0" value="'+esc(l.pu)+'"></label></div>' : "")+
        (ct ? '<div class="cg-q one"><label><span>TEU <small>(contêiner de 20 pés = 1, de 40 pés = 2)</small></span><input class="cg-teu" data-i="'+i+'" inputmode="numeric" autocomplete="off" placeholder="0" value="'+esc(l.teu || "")+'"></label></div>' : "")+
        '<div class="cg-q one"><label><span>Toneladas previstas'+(un ? ' <small>(unidades × peso unitário)</small>' : "")+'</span><input class="cg-t" data-i="'+i+'" inputmode="decimal" autocomplete="off" placeholder="0" value="'+esc(l.t)+'"'+(calc ? " readonly" : "")+'></label></div>'+
        '<div class="cg-q"><label><span>Cliente <small>(só aparece para quem edita)</small></span><input class="ln-c" data-i="'+i+'" list="dl_cliente" autocomplete="off" maxlength="80" value="'+esc(l.cli)+'"></label><label><span>Operador</span><input class="ln-o" data-i="'+i+'" list="dl_operador" autocomplete="off" maxlength="80" value="'+esc(l.op)+'"></label></div>'+
        '<div class="op-q" data-i="'+i+'">'+opqHtml(opqAvalia(l.op, opqTiposDe([l])))+'</div>'+
        '<div class="cg-q one"><label><span>'+od+' <small>(opcional)</small></span><input class="ln-d" data-i="'+i+'" list="dl_origem_destino" autocomplete="off" maxlength="80" value="'+esc(l.od)+'"></label></div></div>';
    }).join("");
    if(foco){ var ins = lnBox.querySelectorAll(".ln-p"); if(ins.length) ins[ins.length - 1].focus(); }
    ncmTextoPendente();
  }
  /* "Vai pesar?" por produto. Porto = administrador ou coordenador (o servidor confere de novo, pesoConfere_). */
  function ehPorto(){ return !!(EDIT.admin || tem("coordenador")); }
  var PESA = [["S","Sim, tudo"], ["A","Só amostra"], ["N","Não"]], MEDIDA = [["contagem","Contagem"], ["documento","Documento (NF, BL, packing list)"], ["medicao","Medição técnica"]];
  function kgTxt(v){ return Math.round(v).toLocaleString("pt-BR") + " kg"; }
  function mvNumeros(l){
    var t = qtdNum(l.t), m = qtdNum(l.m), p = t > 0 ? Math.min(100, m / t * 100) : 0;
    return '<div class="mv-kpi"><span><small>Previsto</small><b>'+(t > 0 ? esc(num(t))+' t' : "—")+'</b></span><span><small>Movimentado</small><b>'+esc(num(m))+' t</b></span><span><small>Saldo</small><b>'+(t > 0 ? esc(num(Math.round((t - m) * 1000) / 1000))+' t' : "—")+'</b></span></div>'+
      (t > 0 ? '<div class="mv-bar" role="img" aria-label="'+Math.round(p)+'% movimentado"><i style="width:'+p.toFixed(1)+'%"></i></div>' : "");
  }
  function mvAmostra(l){
    var a = l.am;
    if(!a || !a.n) return '<p class="meta">Nenhuma pesagem de teste concluída. No Pré-Gate ou na Balança, marque o caminhão como <b>Pesagem de teste</b>.</p>';
    var h = '<p class="mv-am"><b>'+a.n+(a.n > 1 ? ' pesagens' : ' pesagem')+' de teste</b> · '+esc(num(a.un))+' un · balança '+kgTxt(a.r);
    if(!(a.d > 0)) return h + '<br><span class="meta">Informe o peso unitário do produto para ver a diferença.</span></p>';
    var dif = a.r - a.d, pc = dif / a.d * 100, tol = l.tol === "" ? 2 : qtdNum(l.tol), sinal = dif > 0 ? "+" : "";
    h += ' · declarado '+kgTxt(a.d)+'<br>Diferença '+sinal+kgTxt(dif)+' ('+sinal+pc.toFixed(1).replace(".", ",")+'%)';
    if(qtdNum(l.m) > 0) h += ' · pelo peso médio, o movimentado seria '+esc(num(Math.round(qtdNum(l.m) * a.r / a.d * 1000) / 1000))+' t';
    return h + '</p>' + (Math.abs(pc) > tol ? '<p class="mv-al" role="alert">Diferença acima de '+esc(num(tol))+'%. Confira antes de fechar a operação.</p>' : "");
  }
  function mvDraw(){   /* um cartão por produto: previsto x movimentado, "vai pesar?" e a quantidade (na saída, completa o que faltar de operador e origem/destino) */
    if(!mvBox) return;
    var L = []; LIN.forEach(function(l, i){ if(l.p.trim()) L.push([l, i]); });
    if(!L.length){ mvBox.innerHTML = '<p class="meta">Cadastre os produtos desta embarcação (cartão Operação e produto(s), em Editar) para informar as toneladas movimentadas.</p>'; if(mvTot) mvTot.textContent = ""; return; }
    mvBox.innerHTML = L.map(function(x){
      var l = x[0], i = x[1], falta = "", daBal = l.w === "S" && l.mb;
      if(mvComp && podeEstr){
        if(!l.op.trim()) falta += '<label><span>Operador</span><input class="mv-o" data-i="'+i+'" list="dl_operador" autocomplete="off" maxlength="80" value=""></label>';
        if(!l.od.trim()) falta += '<label><span>'+(l.s === "E" ? "Destino" : "Origem")+' da carga</span><input class="mv-d" data-i="'+i+'" list="dl_origem_destino" autocomplete="off" maxlength="80" value=""></label>';
      }
      var seg = '<div class="mv-q"><span>Vai pesar na balança?</span><div class="seg2" role="group" aria-label="Vai pesar '+esc(rotLinha(l))+'">'+PESA.map(function(p){ return '<button type="button" data-w="'+p[0]+'" data-i="'+i+'" aria-pressed="'+(l.w === p[0])+'"'+(l.wx ? " disabled" : "")+'>'+p[1]+'</button>'; }).join("")+'</div></div>';
      var porto = l.wx ? '<p class="mv-al">Pesagem exigida pelo porto'+(l.wpor ? ' · marcada por '+esc(l.wpor) : "")+(l.wem ? ' em '+esc(new Date(l.wem).toLocaleString("pt-BR", {dateStyle:"short", timeStyle:"short"})) : "")+'</p>' : "";
      if(ehPorto()) porto += '<label class="mv-chk"><input type="checkbox" class="mv-x" data-i="'+i+'"'+(l.wx ? " checked" : "")+'> O porto exige a pesagem</label>';
      var qtd;
      if(l.w === "S") qtd = '<p class="mv-bal">'+(daBal ? 'O movimentado vem <b>sozinho da balança</b>. Não precisa digitar.' : 'O movimentado virá <b>sozinho da balança</b>, depois da 1ª e 2ª pesagem.')+'</p>';
      else qtd = '<div class="cg-q'+(l.w ? "" : " one")+'"><label><span>Movimentado até agora (t)'+(mvComp ? ' <small>(vazio = 0)</small>' : "")+'</span><input class="mv-m" data-i="'+i+'" inputmode="decimal" autocomplete="off" placeholder="0" value="'+esc(l.m)+'"></label>'+
        (l.w ? '<label><span>Como foi medido</span><select class="mv-src" data-i="'+i+'"><option value="">Selecione…</option>'+MEDIDA.map(function(m){ return '<option value="'+m[0]+'"'+(l.src === m[0] ? " selected" : "")+'>'+m[1]+'</option>'; }).join("")+'</select></label>' : "")+'</div>';
      var am = l.w !== "A" ? "" : '<div class="mv-amx"><div class="cg-q"><label><span>Quem pediu a amostra</span><input class="mv-wq" data-i="'+i+'" maxlength="60" autocomplete="off" placeholder="Ex.: cliente" value="'+esc(l.wq)+'"></label><label><span>Avisar se diferença passar de (%)</span><input class="mv-tol" data-i="'+i+'" inputmode="decimal" autocomplete="off" placeholder="2" value="'+esc(l.tol)+'"></label></div>'+mvAmostra(l)+'</div>';
      return '<div class="ln-r mv-r" data-r="'+i+'"><div class="mv-t">'+iconeSent(l)+'<b>'+esc(rotLinha(l))+'</b>'+(l.cli ? ' <span class="meta">· '+esc(l.cli)+'</span>' : "")+'</div>'+
        '<div class="mv-n">'+mvNumeros(l)+'</div>'+seg+porto+qtd+am+(l.amb ? '<p class="mv-al">Há pesagens que servem para mais de um cartão deste produto: informe o cliente em cada um.</p>' : "")+(falta ? '<div class="cg-q">'+falta+'</div>' : "")+'</div>';
    }).join("");
    mvSync();
  }
  function ncmTextoPendente(){   /* registro que já tem NCM: baixa a tabela uma vez e redesenha para mostrar o nome do NCM */
    if(!lnBox || NCM.pronto() || !LIN.some(function(l){ return l.n; })) return;
    NCM.carregar().then(function(){ if(document.body.contains(lnBox) && !lnBox.contains(document.activeElement)) lnDraw(); }, function(){});
  }
  function mvSync(){ if(!mvTot) return; var m = somaL("", "m"), t = somaL(); mvTot.innerHTML = 'Total movimentado: <b>'+esc(num(m))+' t</b>'+(t > 0 ? ' de '+esc(num(t))+' t previstas · saldo '+esc(num(t - m))+' t' : ""); }
  function lnSync(){
    if(lnTot){ var tt = somaL(), dd = somaL("D"), ee = somaL("E"); lnTot.innerHTML = tt > 0 ? 'Total da embarcação: <b>'+esc(num(tt))+' t</b>'+(dd > 0 && ee > 0 ? ' · descarga '+esc(num(dd))+' t · embarque '+esc(num(ee))+' t' : "") : ""; }
    if(mvBox) mvDraw();
  }
  if(lnBox){
    lnBox.addEventListener("input", function(e){
      var el = e.target, i = el.getAttribute("data-i"); if(i == null) return; var l = LIN[+i]; if(!l) return;
      if(el.classList.contains("ln-p")){ if(el.value !== "__novo__") l.p = el.value; }
      else if(el.classList.contains("ln-nn")) l.nn = el.value;
      else if(el.classList.contains("ncm-in")){ l.nq = el.value; ncmMostrar(+i, el.value); return; }
      else if(el.classList.contains("ln-c")) l.cli = el.value;
      else if(el.classList.contains("ln-o")){ l.op = el.value; opqPintaLinha(+i); }
      else if(el.classList.contains("ln-d")){ l.od = el.value; var h = htmlPortos(el.value, "origem_destino"), dl = E("dl_origem_destino"); if(h !== null && dl) dl.innerHTML = h; var vv = el.value; portosBuscarServidor(vv, function(){ var h2 = htmlPortos(vv, "origem_destino"), d2 = E("dl_origem_destino"); if(h2 !== null && d2) d2.innerHTML = h2; }); }
      else if(el.classList.contains("cg-u")){ var u = qtdLimpa(el.value, false); if(u !== el.value) el.value = u; l.u = u; lnCalc(+i); }
      else if(el.classList.contains("cg-pu")){ var pu = qtdLimpa(el.value, true); if(pu !== el.value) el.value = pu; l.pu = pu; lnCalc(+i); }
      else if(el.classList.contains("cg-t")){ var t = qtdLimpa(el.value, true); if(t !== el.value) el.value = t; l.t = t; }
      else if(el.classList.contains("cg-teu")){ var tq = qtdLimpa(el.value, false); if(tq !== el.value) el.value = tq; l.teu = tq; }
      else return;
      lnSync();
    });
    lnBox.addEventListener("change", function(e){
      var el = e.target, i = el.getAttribute("data-i"); if(i == null) return; var l = LIN[+i]; if(!l) return;
      if(el.classList.contains("ln-e")){ l.e = el.value ? el.value.split(",").map(Number) : []; lnDraw(); lnSync(); }   /* Carga Geral mostra unidades e peso unitário */
      else if(el.classList.contains("ln-d") || el.classList.contains("mv-d")){ portoConferir(el); }
      else if(el.classList.contains("ln-p")){
        if(el.value === "__novo__"){ l.novo = true; l.nn = ""; l.nnNcm = ""; lnDraw(); sujo = true; var nn = lnBox.querySelector('.ln-nn[data-i="'+i+'"]'); if(nn) nn.focus(); return; }
        var pp = prodPadrao(l.p); if(l.p.trim() && pp !== l.p){ el.value = l.p = pp; }
        var dh = lnBox.querySelector('.ln-hint[data-i="'+i+'"]'); if(dh) dh.textContent = dicaProd(l.p);
        var dn = lnBox.querySelector('.ncm-hint[data-i="'+i+'"]'); if(dn) dn.textContent = dicaNcm(l);
        if(tipoPadraoLinha(l)){ lnDraw(); lnSync(); } else lnSync();   /* o tipo padrão do produto já vem marcado (dá para trocar) */
      }   /* combustível é sempre granel líquido; contêiner é sempre a natureza Contêiner */
      else if(el.classList.contains("cg-u")){ el.value = l.u = qtdFmt(el.value); lnCalc(+i); lnSync(); }
      else if(el.classList.contains("cg-pu")){ el.value = l.pu = qtdFmt(el.value); lnCalc(+i); lnSync(); }
      else if(el.classList.contains("cg-t")){ el.value = l.t = qtdFmt(el.value); lnSync(); }
      else if(el.classList.contains("cg-teu")){ el.value = l.teu = qtdLimpa(el.value, false); lnSync(); }
    });
    lnBox.addEventListener("click", function(e){
      var b = e.target.closest("[data-ls]"), x = e.target.closest("[data-lx]"), nok = e.target.closest("[data-nok]"), nx = e.target.closest("[data-nx]");
      var ncmOk = e.target.closest("[data-ncmok]"), ncmX = e.target.closest("[data-ncmx]");
      if(ncmOk){ ncmEscolher(+ncmOk.getAttribute("data-i"), ncmOk.getAttribute("data-ncmok")); return; }
      if(ncmX){ var lx = LIN[+ncmX.getAttribute("data-ncmx")]; if(lx){ lx.n = ""; lx.nq = ""; lnDraw(); lnSync(); sujo = true; var ni = lnBox.querySelector('.ncm-in[data-i="'+ncmX.getAttribute("data-ncmx")+'"]'); if(ni) ni.focus(); } return; }
      if(nx){ var lc = LIN[+nx.getAttribute("data-nx")]; if(lc){ lc.novo = false; lnDraw(); } return; }
      if(nok){
        var ik = +nok.getAttribute("data-nok"), lk = LIN[ik], nome = (lnBox.querySelector('.ln-nn[data-i="'+ik+'"]') || {}).value || "", grupo = (lnBox.querySelector('.ln-ng[data-i="'+ik+'"]') || {}).value || "", mg = lnBox.querySelector('.ln-nmsg[data-i="'+ik+'"]');
        if(!lk) return; nok.disabled = true; if(mg) mg.textContent = "";
        var ja = prodPadrao(nome);   /* plural ou grafia diferente de um nome que já existe: usa o da lista */
        if(!lk.nnNcm && ja && PRODUTOS_PADRAO.indexOf(ja) >= 0){ lk.p = ja; lk.novo = false; lk.nn = ""; tipoPadraoLinha(lk); lnDraw(); lnSync(); sujo = true; return; }
        post({acao:"produto_novo", nome:nome, grupo:grupo, ncm:lk.nnNcm || ""}).then(function(j){
          catalogoAplicar(j.produtos); lk.p = j.nome; lk.novo = false; lk.nn = ""; lk.nnNcm = "";
          lnDraw(); lnSync(); sujo = true; toast("Produto " + j.nome + " cadastrado na lista.");
        }, function(er){ nok.disabled = false; if(mg) mg.textContent = er.message; });
        return;
      }
      if(b){ LIN[+b.closest(".ln-r").getAttribute("data-i")].s = b.getAttribute("data-ls"); lnDraw(); lnSync(); }
      else if(x){ LIN.splice(+x.getAttribute("data-lx"), 1); lnDraw(); lnSync(); }
      else return;
      sujo = true; ack = ""; limparAvisos();
    });
    lnBox.addEventListener("focusin", function(e){
      var c = e.target.classList; if(!c) return;
      if(c.contains("ln-d")) carregarPortos();
      else if(c.contains("ncm-in")){ NCM.carregar().catch(function(){}); ncmMostrar(+e.target.getAttribute("data-i"), e.target.value); }   /* baixa a tabela da Receita só quando alguém usa o campo */
    });
    lnBox.addEventListener("focusout", function(e){
      if(!e.target.classList || !e.target.classList.contains("ncm-in")) return;
      var w = e.target.closest(".ncm-w"); if(w && e.relatedTarget && w.contains(e.relatedTarget)) return;
      var box = w && w.querySelector(".ncm-res"); if(box) setTimeout(function(){ box.hidden = true; }, 120);
    });
    lnBox.addEventListener("mousedown", function(e){ if(e.target.closest && e.target.closest(".ncm-res")) e.preventDefault(); });   /* clicar numa opção não tira o foco do campo antes do clique valer */
    lnBox.addEventListener("keydown", function(e){ if(e.key === "Escape" && e.target.classList && e.target.classList.contains("ncm-in")){ var b = e.target.closest(".ncm-w").querySelector(".ncm-res"); if(b) b.hidden = true; } });
    q("#ln_add").addEventListener("click", function(){ LIN.push(novaLinha(LIN[LIN.length - 1])); lnDraw(true); lnSync(); sujo = true; });
  }
  if(mvBox){
    mvBox.addEventListener("input", function(e){
      var el = e.target, i = el.getAttribute("data-i"); if(i == null) return; var l = LIN[+i]; if(!l) return;
      if(el.classList.contains("mv-m")){ var m = qtdLimpa(el.value, true); if(m !== el.value) el.value = m; l.m = m; el.closest(".mv-r").querySelector(".mv-n").innerHTML = mvNumeros(l); mvSync(); }
      else if(el.classList.contains("mv-wq")) l.wq = el.value;
      else if(el.classList.contains("mv-tol")){ var tl = qtdLimpa(el.value, true); if(tl !== el.value) el.value = tl; l.tol = tl; }
      else if(el.classList.contains("mv-o")) l.op = el.value;
      else if(el.classList.contains("mv-d")) l.od = el.value;
    });
    mvBox.addEventListener("change", function(e){
      var el = e.target, i = el.getAttribute("data-i"); if(i == null) return; var l = LIN[+i]; if(!l) return;
      if(el.classList.contains("mv-m")){ el.value = l.m = qtdFmt(el.value); mvSync(); }
      else if(el.classList.contains("mv-src")) l.src = el.value;
      else if(el.classList.contains("mv-tol")) mvDraw();
      else if(el.classList.contains("mv-x")){ l.wx = el.checked ? 1 : ""; if(el.checked) l.w = "S"; l.wpor = l.wem = ""; mvDraw(); }
      else if(el.classList.contains("mv-o") || el.classList.contains("mv-d")){ if(el.classList.contains("mv-d")) portoConferir(el); lnDraw(); }
    });
  }
  if(mvBox) mvBox.addEventListener("click", function(e){
    var b = e.target.closest("[data-w]"); if(!b || b.disabled) return;
    var l = LIN[+b.getAttribute("data-i")]; if(!l) return;
    l.w = b.getAttribute("data-w"); sujo = true; ack = ""; limparAvisos(); mvDraw();
  });
  if(lnBox){ if(modo === "CARGA" && !LIN.length) LIN.push(novaLinha()); lnDraw(); }
  lnSync();

  /* --- IMO e CBO: formatam sozinhos --- */
  if(F("imo")) F("imo").addEventListener("input", function(){ this.value = this.value.replace(/\D/g, "").slice(0, 7); });
  if(F("cbo")){
    var cb = F("cbo");
    cb.addEventListener("input", function(){
      var n = this.value.replace(/[^\d]/g, "").slice(0, 6); this.value = n.length > 4 ? n.slice(0, 4) + "/" + n.slice(4) : n;
    });
    cb.addEventListener("blur", function(){ var m = /^(\d{1,4})$/.exec(this.value); if(m) this.value = ("000" + m[1]).slice(-4) + "/" + p2(new Date().getFullYear() % 100); });
    var sg = q("#sug_cbo");
    function pintarCbo(){ if(cb.value) { sg.innerHTML = ""; return; } var p = proximoCbo(); sg.innerHTML = '<button type="button" class="chip pick" data-cbo="'+p+'">Usar '+p+' (próximo da sequência)</button>'; }
    sg.addEventListener("click", function(e){ var b = e.target.closest("[data-cbo]"); if(!b) return; cb.value = b.getAttribute("data-cbo"); sg.innerHTML = ""; sujo = true; });
    pintarCbo(); setTimeout(pintarCbo, 1500); cb.addEventListener("input", function(){ if(cb.value) sg.innerHTML = ""; });
  }

  /* --- nome conhecido: preenche os dados fixos da embarcação e avisa se já está em andamento --- */
  var escolhida = "";   /* id escolhido quando há mais de um navio com o nome digitado */
  function conhecer(){
    var nm = F("navio") ? F("navio").value.trim() : "", im = F("imo") ? F("imo").value.trim() : "";
    var hn = q("#h_navio"), en = q("#e_navio"); if(!hn) return;
    hn.textContent = ""; en.innerHTML = ""; if(F("navio")) F("navio").closest("label").classList.remove("err");
    if(!nm && !im) return;
    /* homônimos (ou nome antigo): a pessoa escolhe antes de preencher */
    var porNome = s ? [] : embPorNome(nm), reg = s ? null : embPorImo(im);
    if(!s && !reg && !im){
      reg = porNome.filter(function(e){ return e.id === escolhida; })[0] || (porNome.length === 1 && normH(porNome[0].nome) === normH(nm) ? porNome[0] : null);
      if(!reg && porNome.length){
        hn.innerHTML = (porNome.length > 1 ? "Há mais de uma embarcação com este nome. Qual delas? " : "Este é um nome antigo. É esta embarcação? ") +
          porNome.map(function(e){ return '<button type="button" class="lk" data-emb="'+esc(e.id)+'">'+esc(e.nome + " (" + embRotulo(e) + ")")+'</button>'; }).join(" · ");
        return;
      }
    }
    var dup = (cfg.acoes[0].sit !== "desatracados") ? emAndamento(nm, im, ctx.id) : null;
    if(dup){
      F("navio").closest("label").classList.add("err");
      en.innerHTML = esc(dup.navio)+' já está em andamento ('+esc(rotSit(sitKey(dup)))+'). <button type="button" class="lk" data-abrir="'+esc(dup.id)+'">Abrir esse registro</button>';
      return;
    }
    if(s) return;   /* só preenche automaticamente em cadastro novo */
    var pre = [], nomes = {}, renomeada = "";
    FIXOS_NAVIO.forEach(function(f){ nomes[f[0]] = f[1]; });
    function por(k, val){ var el = F(k); val = val == null ? "" : String(val); if(el && !el.value && val){ el.value = k === "imo" ? val : val.replace(".", ","); pre.push(nomes[k] || k); } }
    if(reg){
      if(cfg.dup && F("navio") && normH(F("navio").value) !== normH(reg.nome)){ renomeada = F("navio").value; F("navio").value = reg.nome; }   /* nova escala usa o nome atual; as antigas guardam o da época */
      if(!F("navio").value) F("navio").value = reg.nome;
      ["imo","nacionalidade","comprimento","tipo_embarcacao","dwt","gt","calado"].forEach(function(k){ por(k, reg[k]); });   /* o cadastro vale mais que o histórico */
      if(!im) im = String(reg.imo || "");
    }
    var r = achaNavio(nm, im, cfg.dup && cfg.dup.rec);
    if(!r){
      if(F("nacionalidade") && F("nacionalidade").value) F("nacionalidade").dispatchEvent(new Event("input"));
      aplicarPorte();
      hn.textContent = reg ? "Dados do cadastro de Embarcações. Confira." : (nm && EMB_CAD.length ? "Embarcação nova: depois de publicada, ela entra no cadastro de Embarcações." : "");
      return;
    }
    var cp = {nacionalidade:r.nacionalidade, imo:r.imo, comprimento:r.comprimento, tipo_embarcacao:r.tipo_embarcacao, dwt:r.dwt, gt:r.gt, calado:r.calado, agencia:r.agencia, operador:r.operador};
    Object.keys(cp).forEach(function(k){ por(k, cp[k]); });
    if(F("nacionalidade") && F("nacionalidade").value) F("nacionalidade").dispatchEvent(new Event("input"));
    if(!F("navio").value && r.navio) F("navio").value = r.navio;
    if(seg && !LIN.some(function(l){ return l.p.trim(); })){   /* nenhum produto digitado ainda: sugere os da última visita (sem as toneladas movimentadas) */
      if((r.cargas || []).length){ LIN = r.cargas.map(function(l){ var x = linhaFront(l); x.id = novaLinha().id; x.m = ""; x.w = x.wx = x.wpor = x.wem = x.wq = x.tol = x.src = x.mb = x.amb = ""; x.am = null; if(cfg.dup) x.t = ""; return x; }); modo = "CARGA"; aplicarOp(); lnDraw(); lnSync(); pre.push("produtos"); }
      else if(r.operacao && ehPass(r.operacao)){ modo = "PASS"; aplicarOp(); pre.push("operação"); }
      else if(r.operacao && !comCarga(r.operacao)){ modo = "SERV"; F("servico").value = r.operacao; aplicarOp(); pre.push("operação"); }
    }
    aplicarPorte();
    var dd = parseDate(r.saida || r.chegada);
    hn.textContent = "Já esteve no porto" + (dd ? " em " + fmt(r.saida || r.chegada).split(" · ")[0] : "") + (pre.length ? ". Preenchemos: " + pre.join(", ") + " — confira se ainda estão certos." : ".") + (renomeada ? " Nome atualizado: antes se chamava " + renomeada + "." : reg && normH(reg.nome) !== normH(F("navio").value) ? " No cadastro, este IMO é " + reg.nome + "." : "");
  }
  (function(){ var hn = q("#h_navio"); if(!hn) return;
    hn.addEventListener("mousedown", function(e){ if(e.target.closest("[data-emb]")) e.preventDefault(); });   /* o campo não perde o foco antes do clique */
    hn.addEventListener("click", function(e){
      var b = e.target.closest("[data-emb]"); if(!b) return; e.preventDefault();
      var reg = EMB_CAD.filter(function(x){ return x.id === b.getAttribute("data-emb"); })[0]; if(!reg) return;
      escolhida = reg.id; F("navio").value = reg.nome;
      ["imo","nacionalidade","comprimento","tipo_embarcacao","dwt","gt","calado"].forEach(function(k){ var el = F(k); if(el) el.value = k === "imo" ? String(reg[k] || "") : String(reg[k] == null ? "" : reg[k]).replace(".", ","); });
      sujo = true; conhecer(); contar();
    });
  })();
  if(F("nacionalidade")){
    var fpv = function(fix){
      var el = F("nacionalidade"), p = acharPais(el.value), box = E("fp_nacionalidade");
      if(fix && p) el.value = p.pais;   /* "alemã", "DE" ou "panama" viram o nome certo do país */
      if(box) box.innerHTML = bandeiraHtml(el.value);
      var nv = navegacaoDe(el.value), hh = E("h_nacionalidade");
      if(hh) hh.textContent = nv ? "Navegação: " + nv.nome + " (" + nv.sigla + ")" : "";
    };
    fpv(false);
    F("nacionalidade").addEventListener("input", function(){ fpv(false); });
    F("nacionalidade").addEventListener("change", function(){ fpv(true); });
    F("nacionalidade").addEventListener("blur", function(){ fpv(true); });
  }
  CONHECER_AGORA = function(){ if(d.open) conhecer(); };
  if(cfg.dup && F("navio")){ F("navio").value = cfg.dup.nome || ""; if(F("imo") && cfg.dup.imo) F("imo").value = String(cfg.dup.imo); conhecer(); }   /* nova escala a partir de uma embarcação que já esteve no porto */
  if(F("navio")){ F("navio").addEventListener("change", conhecer); F("navio").addEventListener("blur", conhecer); if(F("imo")) F("imo").addEventListener("change", conhecer); }
  d.addEventListener("click", function(e){
    var b = e.target.closest("[data-abrir]"); if(!b) return;
    var it = findItem(b.getAttribute("data-abrir")); sujo = false; d.close(); if(it) editar(it);
  });

  /* --- porte: brasileira com menos de 50 m esconde praticagem/manobras --- */
  function compAtual(){ var el = F("comprimento"); return el ? el.value : rec.comprimento; }
  function bandAtual(){ var el = F("nacionalidade"); return el ? el.value : rec.nacionalidade; }
  function aplicarPorte(){
    var simples = embSimples(bandAtual(), compAtual());
    Array.prototype.forEach.call(d.querySelectorAll("[data-man]"), function(x){ x.style.display = simples ? "none" : ""; });
    var pob = d.querySelector('label[data-k="previsao_atracacao"]'); if(pob) pob.style.display = simples ? "none" : "";
    var ns = q("#nota_simples"); if(ns) ns.hidden = !simples;
  }
  ["comprimento", "nacionalidade"].forEach(function(k){ var el = F(k); if(el){ el.addEventListener("input", aplicarPorte); el.addEventListener("change", aplicarPorte); el.addEventListener("blur", aplicarPorte); } });
  aplicarPorte();

  /* --- portos: lista fechada. Ao digitar, sugere os cadastrados e a lista oficial; ao sair do campo, confere o porto --- */
  ["porto_anterior", "proximo_porto"].forEach(function(k){
    var el = F(k), dl = E("dl_" + k); if(!el || !dl) return;
    function atualizar(){ var h = htmlPortos(el.value, k); if(h !== null) dl.innerHTML = h; }
    function buscaSrv(){ var vv = el.value; portosBuscarServidor(vv, function(){ var h = htmlPortos(vv, k); if(h !== null) dl.innerHTML = h; }); }
    el.addEventListener("input", function(){ atualizar(); buscaSrv(); });
    el.addEventListener("focus", function(){ carregarPortos(atualizar); });
    el.addEventListener("change", function(){ portoConferir(el); });
  });
  carregarPortos();

  /* --- leitura e conferência --- */
  function ler(){
    var v = {};
    campos.forEach(function(c){
      var el = F(c.k), o = c.o; if(!el) return;
      var lb = el.closest("label"); if(lb && oculto(lb)) return;
      var x = el.value.trim(), t = o.t;
      if(t === "cais"){ var cbx = F("cais_cb"); if(x && cbx && cbx.checked) x += " / CB"; }
      v[c.k] = t === "dt" ? dtOut(x) : t === "num" ? x.replace(/\D/g, "") : t === "imo" ? x.replace(/\D/g, "") : t === "cbo" ? x.toUpperCase() : x;
      if(t === "cais"){ var cbx2 = F("cais_cb"), hx = F("cais_cbde"); v.contra_bordo_de = (x && cbx2 && cbx2.checked && hx) ? hx.value.trim().toUpperCase() : ""; }   /* de qual embarcação */
    });
    ["cabecos", "d_cabecos"].forEach(function(k){ if(Object.prototype.hasOwnProperty.call(v, k)) v[k] = cpLer("cabs", v[k]).join(", "); });
    if(F("operacao")){ if(modo === "PASS") v.operacao = "PASSAGEIROS"; else if(modo === "SERV") v.operacao = F("servico").value.trim().toUpperCase(); else if(lnValidas().length) delete v.operacao; else v.operacao = ""; }   /* com produtos, o servidor calcula a operação (importação, exportação ou as duas) */
    if(v.operador) v.operador = opOficial(v.operador);
    if(lnBox || (mvBox && LIN.length)) v.cargas = (modo === "SERV" || modo === "PASS") ? [] : lnValidas().map(lnWire);
    return v;
  }
  function limparAvisos(){ var a = q("#avs"); if(a && !a.getAttribute("data-fixo")) { a.innerHTML = ""; } }
  function limparErros(){
    Array.prototype.forEach.call(d.querySelectorAll("label.err"), function(l){ l.classList.remove("err"); });
    Array.prototype.forEach.call(d.querySelectorAll(".fe"), function(x){ if(!x.querySelector("[data-abrir]")) x.textContent = ""; });
    Array.prototype.forEach.call(d.querySelectorAll(".dot"), function(x){ x.hidden = true; });
    var a = q("#avs"); a.innerHTML = ""; a.removeAttribute("data-fixo");
  }
  function marcar(k, msg, erros){ erros.push([k, msg]); }
  function checar(acao, v){
    var erros = [], avs = [], dest = acao.sit, val = function(k){ return Object.prototype.hasOwnProperty.call(v, k) ? v[k] : (rec[k] == null ? "" : String(rec[k])); };
    var serv = modo === "SERV";
    /* obrigatórios */
    campos.forEach(function(c){
      if(!Object.prototype.hasOwnProperty.call(v, c.k)) return;
      var o = c.o, obrig = !!o.req;
      if(c.k === "operacao" && modo === "CARGA") return;   /* com carga, a operação vem dos produtos (conferidos abaixo) */
      if(dest === "previstos" && o.pub) obrig = true;
      if(obrig && !v[c.k]) marcar(c.k, o.req ? "Obrigatório." : "Obrigatório para publicar no MEP.", erros);
    });
    if(serv && F("operacao") && !v.operacao) marcar("operacao", "Diga qual é o serviço.", erros);
    if(serv && v.operacao && ehPass(v.operacao)) marcar("operacao", "Passageiros não é serviço: use o botão Passageiros.", erros);
    /* produtos: cada um com descarga ou embarque; para publicar, também as toneladas */
    if(lnBox && modo === "CARGA" && dest !== "rascunhos"){
      var Lv = lnValidas(), vis = {};
      if(!Lv.length && dest === "previstos") marcar("_linhas", "Adicione ao menos um produto (descarga ou embarque).", erros);
      Lv.forEach(function(l){
        var nm = rotLinha(l);
        if(l.novo) marcar("_linhas", "Termine de cadastrar o produto novo ou cancele.", erros);
        else if(!prodNaLista(l.p) && !(s && s.linhas && s.linhas.some(function(o){ return prodPadrao(o.p) === prodPadrao(l.p); }))) marcar("_linhas", "\"" + l.p.trim().toUpperCase() + "\" não está na lista de produtos. Escolha um da lista ou busque pelo NCM.", erros);
        if(!l.s) marcar("_linhas", "Escolha descarga ou embarque em " + nm + ".", erros);
        if(dest === "previstos" && !(qtdNum(l.t) > 0)) marcar("_linhas", "Informe as toneladas previstas de " + nm + ".", erros);
        var kd = l.s + "|" + nm; if(vis[kd]) avs.push(nm + " aparece duas vezes com o mesmo sentido. Se for engano, remova uma das linhas."); vis[kd] = 1;
        [qtdNum(l.t), qtdNum(l.m)].forEach(function(n){ if(n > 500000) marcar("_linhas", "Toneladas de " + nm + " fora do normal. Confira o número e a vírgula.", erros); });
      });
    }
    /* operadores: só os do cadastro (Cadastros > Empresas, tipo Operador portuário) */
    var MSG_OP = " não está no cadastro de operadores (ou está inativo). Escolha um da lista ou cadastre em Cadastros > Empresas (tipo Operador portuário).";
    if(modo === "CARGA"){ if(lnBox || mvBox) lnValidas().forEach(function(l){ if(opForaCad(l.op)) marcar("_linhas", "O operador \"" + l.op.trim() + "\" de " + rotLinha(l) + MSG_OP, erros); }); }
    else if(F("operador") && opForaCad(v.operador)) marcar("operador", "O operador \"" + v.operador + "\"" + MSG_OP, erros);
    /* formatos */
    var sem = [];   /* exigências por regra: marca o campo se ele está na janela; senão vira aviso geral */
    function pedir(k, nome, msg){
      var el = F(k), lb = el && el.closest("label");
      if(lb && !lb.hidden && campos.some(function(c){ return c.k === k; })){ if(!erros.some(function(e){ return e[0] === k; })) marcar(k, msg, erros); }
      else sem.push(nome);
    }

    if(v.imo){ if(!/^\d{6,7}$/.test(v.imo)) marcar("imo", "O IMO tem 6 ou 7 números.", erros); else if(!imoOk(v.imo)) avs.push("O IMO " + v.imo + " não passa na conferência do dígito final. Confira com o agente."); }
    if(v.cbo){
      if(!/^\d{4}\/\d{2}$/.test(v.cbo)) marcar("cbo", "Use o formato 0000/26.", erros);
      else { var outro = todosRegistros().filter(function(r){ return r.id !== ctx.id && String(r.cbo||"").trim() === v.cbo; })[0]; if(outro) marcar("cbo", "O CBO " + v.cbo + " já é de " + outro.navio + ".", erros); }
    }
    var faixa = {comprimento:[5,450], calado:[0.5,25], calado_proa:[0.5,25], calado_popa:[0.5,25], d_calado_proa:[0.5,25], d_calado_popa:[0.5,25], ton_prevista:[0,500000], ton_movimentada:[0,500000], passageiros:[0,10000], tripulantes:[0,3000], pax_desemb:[0,10000], pax_emb:[0,10000], pax_transito:[0,10000], trip_desemb:[0,3000], trip_emb:[0,3000], trip_transito:[0,3000]};
    Object.keys(faixa).forEach(function(k){
      if(!v[k]) return; var n = parseFloat(String(v[k]).replace(/\./g, "").replace(",", "."));
      if(isNaN(n) || n < faixa[k][0] || n > faixa[k][1]) marcar(k, "Valor fora do normal. Confira o número e a vírgula.", erros);
    });
    /* duplicidade */
    if(dest !== "desatracados" && v.navio !== undefined){
      var dup = emAndamento(v.navio, v.imo || "", ctx.id); if(dup) marcar("navio", dup.navio + " já está em andamento (" + rotSit(sitKey(dup)) + ").", erros);
    }
    /* datas */
    var t = function(k){ var x = parseDate(val(k)); return x ? +x : null; }, agora = Date.now();
    if(v.cais && ehCB(v.cais) && !v.contra_bordo_de) marcar("cais", "Informe de qual embarcação ela está a contra bordo.", erros);
    else if(v.cais && ehCB(v.cais)){ var kcb = caisKeys(v.cais)[0], okcb = listOf("atracados").some(function(x){ return x.id !== ctx.id && !ehCB(x.cais) && caisKeys(x.cais).indexOf(kcb) >= 0 && normH(x.navio) === normH(v.contra_bordo_de); }); if(!okcb) marcar("cais", "Escolha uma embarcação que já esteja atracada no berço " + kcb + ".", erros); }
    if(dest === "previstos" || dest === "rascunhos"){
      if(t("chegada") && t("saida") && t("saida") < t("chegada")) marcar("saida", "A saída não pode ser antes da chegada.", erros);
      if(dest === "previstos" && v.chegada && t("chegada") < agora - 864e5 && (!s || sitKey(s) === "rascunhos" || cfg.avanco)) avs.push("A previsão de chegada já passou. Confirme a data, ou use \"Registrar fundeio\" se a embarcação já chegou.");
    }
    if(dest === "atracados"){
      var at = t("chegada");
      if(at && Object.prototype.hasOwnProperty.call(v, "chegada") && at > agora + 2 * 36e5) avs.push("A data e hora da atracação está no futuro.");
      if(v.saida && at && t("saida") < at) marcar("saida", "A previsão de saída não pode ser antes da atracação.", erros);
      var io = t("inicio_operacao"), fo = t("fim_operacao");
      if(io && at && io < at) marcar("inicio_operacao", "O início da operação não pode ser antes da atracação.", erros);
      if(io && fo && fo < io) marcar("fim_operacao", "O fim da operação não pode ser antes do início.", erros);
      if(fo && fo > agora + 2 * 36e5) avs.push("O fim da operação está no futuro.");
      if(v.cais && !ehCB(v.cais)){ var oc = ocupacao(ctx.id), ks = caisKeys(v.cais), b = ks.filter(function(k){ return oc[k]; })[0]; if(b && Object.prototype.hasOwnProperty.call(v, "chegada")) avs.push("O berço " + b + " está ocupado por " + oc[b][0] + ". Se ele já saiu, registre primeiro a desatracação dele."); }
      if(!embSimples(val("nacionalidade"), val("comprimento")) && (cfg.avanco || Object.prototype.hasOwnProperty.call(v, "hora_pratico"))){
        if(!ordemHoras([v.hora_pratico, v.inicio_manobra, v.hora_amarracao, v.termino_manobra])) avs.push("Confira os horários da manobra: estão fora de ordem ou passam de 6 horas.");
        if(cfg.avanco){ var fm = []; if(!v.bordo) fm.push("bordo"); if(!v.hora_pratico) fm.push("hora do prático"); if(!v.hora_amarracao) fm.push("amarração"); if(!v.cabecos) fm.push("cabeços"); if(!v.rebocadores) fm.push("rebocadores (ou marque \"Sem rebocadores\")"); if(fm.length) avs.push("Faltam dados da manobra: " + fm.join(", ") + ". Você pode completar depois em Editar."); }
      }
    }
    if(dest === "desatracados"){
      var ch = t("chegada"), sd = v.saida ? parseDate(v.saida) : null;
      if(sd && ch && +sd < ch) marcar("saida", "A saída não pode ser antes da atracação" + (rec.chegada ? " (" + fmt(rec.chegada) + ")" : "") + ".", erros);
      if(sd && +sd > agora + 2 * 36e5) avs.push("A data e hora da saída está no futuro.");
      var io2 = t("inicio_operacao"), fo2 = t("fim_operacao");
      if(io2 && ch && io2 < ch) marcar("inicio_operacao", "O início da operação não pode ser antes da atracação.", erros);
      if(io2 && fo2 && fo2 < io2) marcar("fim_operacao", "O fim da operação não pode ser antes do início.", erros);
      if(fo2 && sd && fo2 > +sd) marcar("fim_operacao", "O fim da operação não pode ser depois da saída.", erros);
      if(cfg.avanco) faltaSaida(function(k){ return k === "operacao" ? opVal() : k === "carga" ? (lnValidas().length ? "ok" : "") : val(k); }, lnValidas()).forEach(function(x){
        if(x[0] === "_linhas") marcar("_linhas", "Para registrar a saída, preencha: " + x[1] + ".", erros); else pedir(x[0], x[1], "Obrigatório para registrar a saída.");
      });
      if(modo === "PASS" && cfg.avanco && ["pax_desemb", "pax_emb", "trip_desemb", "trip_emb"].some(function(k){ return String(val(k)).trim() === ""; })) avs.push("Faltam os números de embarque e desembarque de passageiros e tripulantes (pode ser 0). Você pode completar depois em Editar.");
      if(!embSimples(val("nacionalidade"), val("comprimento")) && (cfg.avanco || Object.prototype.hasOwnProperty.call(v, "d_hora_pratico"))){
        if(!ordemHoras([v.d_hora_pratico, v.d_inicio_manobra, v.d_hora_amarracao, v.d_termino_manobra])) avs.push("Confira os horários da manobra: estão fora de ordem ou passam de 6 horas.");
        if(cfg.avanco){ var fd = []; if(!v.d_bordo) fd.push("bordo"); if(!v.d_hora_pratico) fd.push("hora do prático"); if(!v.d_hora_amarracao) fd.push("largada do último cabo"); if(!v.d_cabecos) fd.push("cabeços"); if(!v.d_rebocadores) fd.push("rebocadores (ou marque \"Sem rebocadores\")"); if(fd.length) avs.push("Faltam dados da manobra: " + fd.join(", ") + ". Você pode completar depois em Editar."); }
      }
    }
    if((lnBox || mvBox) && modo !== "SERV" && modo !== "PASS"){   /* toneladas movimentadas de cada produto: confere com o previsto e com o último registro */
      lnValidas().forEach(function(l){
        var t = qtdNum(l.t), m = l.m === "" || l.w === "S" ? null : qtdNum(l.m), nm = rotLinha(l), ant = s && s.linhas ? s.linhas.filter(function(x){ return x.id === l.id; })[0] : null;
        if(m !== null && t > 0 && m > t * 1.1) avs.push("As toneladas movimentadas de " + nm + " (" + num(m) + ") passam 10% da prevista (" + num(t) + "). Confira.");
        if(m !== null && ant && s && sitKey(s) === "atracados" && qtdNum(ant.m) > 0 && m < qtdNum(ant.m)) avs.push("O valor de " + nm + " é menor que o último registrado (" + num(qtdNum(ant.m)) + " t). Confira.");
      });
    }
    if(dest !== "rascunhos") opqAvisosSalvar().forEach(function(x){ avs.push(x); });
    if(sem.length) marcar("_faltam", "Ainda faltam dados da embarcação: " + sem.join(", ") + ". Você não tem permissão para preencher isso nesta etapa; peça a quem faz a atracação (ou a um administrador).", erros);
    return {erros:erros, avs:avs};
  }
  function mostrar(res){
    limparErros();
    var porAba = {}, primeiro = null, gerais = [], marcados = 0;
    res.erros.forEach(function(e){
      var el = F(e[0]), lb = el && el.closest("label"); if(!lb){ gerais.push(e[1]); return; }
      marcados++; lb.classList.add("err"); var fe = q("#e_"+e[0]); if(fe && !(e[0] === "navio" && fe.querySelector("[data-abrir]"))) fe.textContent = e[1];
      var cm = campos.filter(function(c){ return c.k === e[0]; })[0]; if(cm){ porAba[cm.b] = 1; }
      if(!primeiro) primeiro = el;
    });
    Array.prototype.forEach.call(d.querySelectorAll(".t2"), function(t){ var dot = t.querySelector(".dot"); if(dot) dot.hidden = !porAba[t.getAttribute("data-tab")]; });
    var a = q("#avs");
    if(res.erros.length) a.innerHTML = (marcados ? '<div class="bad">Falta acertar '+(marcados === 1 ? "1 campo" : marcados + " campos")+' (marcados em vermelho).</div>' : "") + gerais.map(function(x){ return '<div class="bad">'+esc(x)+'</div>'; }).join("");
    else if(res.avs.length) a.innerHTML = '<div class="warn">'+res.avs.map(function(x){ return "<p>"+esc(x)+"</p>"; }).join("")+'</div>';
    if(primeiro){ var pane = primeiro.closest(".tp"); if(pane) aba(pane.getAttribute("data-pane")); var dt = primeiro.closest("details"); if(dt) dt.open = true; primeiro.scrollIntoView({block:"center", behavior:"smooth"}); try{ primeiro.focus({preventScroll:true}); }catch(x){} }
  }
  function enviar(acao, btn){
    var v = ler(), res = checar(acao, v);
    mostrar(res);
    if(res.erros.length) return;
    var sig = res.avs.join("|");
    if(res.avs.length && ack !== sig){ ack = sig; btn.setAttribute("data-rot", btn.textContent); btn.textContent = "Salvar mesmo assim"; return; }
    var reg = {id:s ? s.id : "", situacao:SITS.filter(function(x){ return x[0] === acao.sit; })[0][1], versao:s ? rec.atualizado_em : undefined};
    Object.keys(v).forEach(function(k){ reg[k] = v[k]; });
    Array.prototype.forEach.call(d.querySelectorAll("[data-go],[data-cx]"), function(b){ b.disabled = true; });
    var a = q("#avs"); a.innerHTML = '<div class="msg">Salvando…</div>'; a.setAttribute("data-fixo", "1");
    /* Salva em segundo plano: a janela fecha na hora e só volta (com tudo preenchido) se o servidor recusar */
    var fundo = !d.classList.contains("pagina"), nomeEmb = reg.navio || (s ? s.navio : "");
    if(fundo){ d._segura = true; d.close(); d.remove(); toast("Salvando " + nomeEmb + "…"); clearTimeout(toast.t); }
    SALVANDO++;
    post({acao:"salvar", registro:reg}).then(function(j){
      SALVANDO--; sujo = false; if(!fundo) d.close();
      state.tab = acao.sit; toast(acao.toast || "Salvo."); SUG_CACHE = null;
      var idF = s ? s.id : "", naTela = aplicarSalvo(j.navio), lendo = refresh();   /* mostra já; a releitura completa corre por trás */
      Promise.resolve(naTela ? null : lendo).then(function(){ if(acao.ficha && idF) fichaAposSalvar(idF, acao.sit, acao.ficha); });
    }, function(e){
      SALVANDO--;
      var msg = e.message + (!s && /Sem conex/.test(e.message) ? " Antes de tentar de novo, confira se a embarcação já aparece na lista." : "");
      Array.prototype.forEach.call(d.querySelectorAll("[data-go],[data-cx]"), function(b){ b.disabled = false; });
      a.removeAttribute("data-fixo"); a.innerHTML = '<div class="bad">'+esc(msg)+'</div>';
      if(fundo){ d._segura = false; document.body.appendChild(d); d.showModal(); toast("Não salvou: " + nomeEmb, true); }
    });
  }
  Array.prototype.forEach.call(d.querySelectorAll("[data-go]"), function(b){ b.onclick = function(){ enviar(cfg.acoes[+b.getAttribute("data-go")], b); }; });
  d.addEventListener("input", function(){ Array.prototype.forEach.call(d.querySelectorAll("[data-go]"), function(b){ if(b.getAttribute("data-rot")){ b.textContent = b.getAttribute("data-rot"); b.removeAttribute("data-rot"); } }); });
  Array.prototype.forEach.call(d.querySelectorAll("[data-k]"), function(lb){ var k = lb.getAttribute("data-k"); var c = campos.filter(function(x){ return x.k === k; })[0]; if(!c) return; var o = c.o; var rq = lb.querySelector(".rq"); if(rq && (o.req || o.pub || o.pubc)) rq.hidden = !(o.req || cfg.acoes.some(function(a){ return a.sit === "previstos"; })); });
  if(cfg.preValidar){ var a0 = cfg.acoes.filter(function(a){ return a.sit === cfg.preValidar; })[0]; if(a0) mostrar(checar(a0, ler())); }
  ligarChips(d, F, rec);
  contar();
  Array.prototype.forEach.call(d.querySelectorAll("[data-painel]"), function(p){   /* Balança e lotes: leitura (os lotes se editam na Operação de descarga da embarcação) */
    if(s && window.DESC && DESC.painel) DESC.painel(p, p.getAttribute("data-painel"), s, function(){ if(sujo && !confirm("Descartar o que você preencheu?")) return false; d.close(); return true; });
    else { var cd = p.closest("details"); if(cd) cd.remove(); }
  });
  if(cfg.aposAbrir) cfg.aposAbrir(d, F);
  var primeiroCampo = d.querySelector(".tp:not([hidden]) input:not([type=hidden]):not([hidden]),.tp:not([hidden]) select"); if(primeiroCampo && !cfg.preValidar && window.matchMedia("(min-width:701px)").matches) primeiroCampo.focus();
  return d;
}

/* ---- Os caminhos: cada um monta a janelinha da sua etapa ---- */
function nomeNegrito(s){ return '<b>'+esc(s.navio)+'</b>'; }
function novo(sit, dup){
  var acoes = {
    rascunhos:[{rot:"Salvar rascunho", sit:"rascunhos", toast:"Rascunho salvo."}, {rot:"Publicar no MEP", sit:"previstos", pri:1, toast:"Publicado no MEP."}],
    fundeados:[{rot:"Registrar fundeio", sit:"fundeados", pri:1, toast:"Fundeio registrado."}],
    atracados:[{rot:"Registrar atracação", sit:"atracados", pri:1, toast:"Atracação registrada."}],
    desatracados:[{rot:"Registrar desatracação", sit:"desatracados", pri:1, toast:"Desatracação registrada."}]
  }[sit];
  var sub = sit === "rascunhos" ? "Preencha o que já sabe. Só o nome é obrigatório para guardar o rascunho; ele só aparece para o público depois de publicado." : "";
  if(dup){ var rr = achaNavio(dup.nome, dup.imo ? String(dup.imo) : "", dup.rec), dd0 = rr ? parseDate(rr.saida || rr.chegada) : null;
    sub = "Dados copiados" + (dd0 ? " da escala de <b>" + esc(fmt(rr.saida || rr.chegada).split(" · ")[0]) + "</b>" : "") + " de <b>" + esc(dup.nome) + "</b>. Datas, horas, manobra e toneladas ficam em branco. Confira tudo antes de salvar."; }
  abrirForm({s:null, dup:dup || null, titulo:sit === "rascunhos" ? "Nova previsão" : "Nova embarcação", sub:sub, para:sit, blocos:blocosDe(sit, false), acoes:acoes, avanco:sit !== "rascunhos"});
}
function duplicar(s){   /* botão da aba Desatracadas: abre uma nova escala já com os dados desta embarcação */
  var op = opcoesNovo(); if(!op.length){ toast("Você não tem permissão para cadastrar embarcações.", true); return; }
  var dup = emAndamento(s.navio, s.rec.imo ? String(s.rec.imo) : "", "");
  if(dup){ toast(dup.navio + " já está em andamento (" + rotSit(sitKey(dup)) + ").", true); editar(dup); return; }
  novo(op[0][0], {nome:s.navio, imo:s.rec.imo || "", rec:s.rec});
}
function embarcacoesConhecidas(){   /* uma linha por embarcação do histórico (a escala mais recente de cada uma) */
  var m = {};
  todosRegistros().forEach(function(r){
    if(!r.navio) return;
    var k = r.imo ? "i" + r.imo : "n" + normH(r.navio), t = parseDate(r.saida || r.chegada), v = t ? +t : 0;
    if(!m[k] || v > m[k].v) m[k] = {v:v, r:r};
  });
  return Object.keys(m).map(function(k){ return m[k].r; }).sort(function(a, b){ return String(a.navio).localeCompare(String(b.navio), "pt-BR"); });
}
var NOVO_DL = null;
function abrirNovo(){
  var op = opcoesNovo(); if(!op.length) return;
  if(op.length === 1){ novo(op[0][0]); return; }
  var CURTO = {rascunhos:"Previsão", previstos:"Prevista", fundeados:"Já chegou", atracados:"Já atracou", desatracados:"Já saiu"};
  var d = dlg('<h2>Nova embarcação</h2>'+
    '<div class="nv-hist"><label><span>Embarcação já cadastrada? (Se não, ignore)</span><input id="nv_busca" list="nv_dl" autocomplete="off" placeholder="Nome ou IMO"></label><datalist id="nv_dl"></datalist><p class="nota" id="nv_info"></p></div>'+
    '<p class="nv-leg">Situação</p><div class="escolha">'+op.map(function(x){ return '<button type="button" class="btn esc" data-novo="'+x[0]+'" title="'+esc(x[2])+'"><b>'+esc(CURTO[x[0]] || x[1])+'</b></button>'; }).join("")+'</div>'+
    '<div class="btns"><button class="btn" data-x type="button">Cancelar</button></div>');
  var inp = d.querySelector("#nv_busca"), info = d.querySelector("#nv_info"), DICA = info.textContent;
  var VARIOS = {varios:1};
  function achar(){
    var v = inp.value.trim(); if(!v) return null;
    var m = /^(.*?) · IMO (\d{6,7})$/.exec(v), imo = m ? m[2] : /^\d{6,7}$/.test(v) ? v : "", nome = m ? m[1] : imo ? "" : v;
    var regs = imo ? [embPorImo(imo)].filter(Boolean) : embPorNome(nome);
    if(regs.length > 1) return VARIOS;
    var reg = regs[0], r = achaNavio(reg ? reg.nome : nome, imo || (reg ? String(reg.imo || "") : ""));
    if(!reg) return r ? {navio:r.navio, imo:r.imo, nacionalidade:r.nacionalidade, rec:r} : null;
    return {navio:reg.nome, imo:reg.imo, nacionalidade:reg.nacionalidade, rec:r};
  }
  NOVO_DL = function(){
    var itens = [], vistos = {}, qtd = {};
    EMB_CAD.forEach(function(e){ itens.push({navio:e.nome, imo:e.imo, nacionalidade:e.nacionalidade}); vistos[normH(e.nome)] = 1; if(e.imo) vistos["i" + e.imo] = 1; });
    embarcacoesConhecidas().forEach(function(r){ if(!(r.imo ? vistos["i" + r.imo] : vistos[normH(r.navio)]) && !embPorNome(r.navio).length) itens.push(r); });
    itens.forEach(function(x){ var k = normH(x.navio); qtd[k] = (qtd[k] || 0) + 1; });
    d.querySelector("#nv_dl").innerHTML = itens.map(function(x){
      var h = achaNavio(x.navio, String(x.imo || "")), dt = h ? parseDate(h.saida || h.chegada) : null, val = qtd[normH(x.navio)] > 1 && x.imo ? x.navio + " · IMO " + x.imo : x.navio;
      return '<option value="'+esc(val)+'" label="'+esc((x.imo ? "IMO " + x.imo + " · " : "") + (x.nacionalidade ? x.nacionalidade + " · " : "") + (dt ? "última escala " + fmt(h.saida || h.chegada).split(" · ")[0] : "sem escala"))+'"></option>';
    }).join("");
  };
  NOVO_DL(); carregarSug();   /* completa a lista com o histórico inteiro assim que ele chega */
  d.addEventListener("close", function(){ NOVO_DL = null; });
  inp.addEventListener("input", function(){
    var r = achar(), dt = r && r.rec ? parseDate(r.rec.saida || r.rec.chegada) : null;
    info.classList.remove("err");
    info.textContent = !inp.value.trim() ? DICA
      : r === VARIOS ? "Há mais de uma embarcação com este nome. Escolha na lista ou digite o IMO."
      : r ? r.navio + (r.nacionalidade ? " · " + r.nacionalidade : "") + (dt ? " · última escala em " + fmt(r.rec.saida || r.rec.chegada).split(" · ")[0] : "") + ". Agora toque em uma das opções abaixo."
      : "Não achei essa embarcação. Confira o nome ou deixe em branco para cadastrar do zero.";
  });
  d.addEventListener("click", function(e){
    var b = e.target.closest("[data-novo]"); if(!b) return;
    var sit = b.getAttribute("data-novo");
    if(inp.value.trim()){
      var r = achar();
      if(!r || r === VARIOS){ info.classList.add("err"); info.textContent = r ? "Há mais de uma embarcação com este nome. Escolha na lista ou digite o IMO." : "Não achei essa embarcação. Confira o nome ou apague o campo para cadastrar do zero."; inp.focus(); return; }
      d.close(); novo(sit, {nome:r.navio, imo:r.imo || "", rec:r.rec}); return;
    }
    d.close(); novo(sit);
  });
}
function editar(s, opts){
  opts = opts || {};
  var k = sitKey(s), blocos = blocosDe(k, true);
  var ehSrv = s.rec.operacao && ehServico(s.rec.operacao);
  blocos.forEach(function(b){
    if(b.id !== "operacao") return;
    if(ehSrv) b.secs.forEach(function(sc){ sc.c = sc.c.filter(function(f){ return f[0] !== "ton_movimentada" && f[2].t !== "painel"; }); });   /* serviço (dragagem etc.) não tem carga: sem toneladas, Balança nem lotes */
    b.secs = b.secs.filter(function(sc){ return sc.c.length; });
    if(k === "atracados"){ var pv = +s.rec.ton_prevista || 0, mv = +s.rec.ton_movimentada || 0; if(pv > 0 && !ehSrv) b.info = "Previsto <b>"+num(pv)+" t</b> · movimentado <b>"+num(mv)+" t</b> · saldo <b>"+num(pv - mv)+" t</b> ("+Math.min(100, Math.round(mv / pv * 100))+"%)."; }
  });
  var acoes = k === "rascunhos"
    ? [{rot:"Salvar rascunho", sit:"rascunhos", toast:"Rascunho salvo."}, {rot:"Publicar no MEP", sit:"previstos", pri:1, toast:"Publicado no MEP."}]
    : [{rot:"Salvar alterações", sit:k, pri:1, toast:"Alterações salvas."}];
  var rod = "";
  if(s.rec.id){ rod += '<button class="btn ghost" id="fhist" type="button">Histórico</button>'; }
  var back = destinosVoltar(s); if(back.length) rod += '<button class="btn ghost" id="fvolta" type="button">'+(k === "previstos" && !EDIT.admin ? "Voltar para rascunho" : "Voltar etapa…")+'</button>';
  rod += '<span class="sp"></span>';
  var d = abrirForm({s:s, titulo:k === "rascunhos" ? "Rascunho" : "Editar embarcação", sub:nomeNegrito(s) + " · " + esc(rotSit(sitKey(s))), para:k, blocos:blocos, acoes:acoes, rodape:rod, preValidar:opts.preValidar || (k === "rascunhos" ? "previstos" : "")});
  if(d && ["previstos", "fundeados", "atracados"].indexOf(k) >= 0 && !ehSrv && !ehPass(s.rec.operacao) && (EDIT.admin || tem("coordenador"))) abaDocumentos(d, s.rec);
  if(d){ var h = d.querySelector("#fhist"); if(h) h.onclick = function(){ openHist(s); }; var v = d.querySelector("#fvolta"); if(v) v.onclick = function(){ d.close(); voltar(s); }; }
}
/* ---- Aba "DI / DUIMP" da edição da embarcação: lança os documentos da carga, que alimentam a lista do Pré-Gate. Grava à parte, sem mexer na embarcação. ---- */
function abaDocumentos(d, rec){
  var navio = String(rec.navio || "").trim(), sc = d.querySelector(".scroller"); if(!navio || !sc) return;
  var tabs = d.querySelector(".tabs2");
  if(!tabs){
    var p0 = sc.querySelector(".tp"); if(!p0) return;
    tabs = document.createElement("div"); tabs.className = "tabs2"; tabs.setAttribute("role", "tablist");
    tabs.innerHTML = '<button type="button" role="tab" class="t2" data-tab="' + p0.getAttribute("data-pane") + '" aria-selected="true">Embarcação</button>';
    sc.parentNode.insertBefore(tabs, sc);
  }
  var bt = document.createElement("button"); bt.type = "button"; bt.className = "t2"; bt.setAttribute("role", "tab"); bt.setAttribute("data-tab", "docs"); bt.setAttribute("aria-selected", "false"); bt.textContent = "DI / DUIMP"; tabs.appendChild(bt);
  var pane = document.createElement("div"); pane.className = "tp"; pane.setAttribute("data-pane", "docs"); pane.hidden = true; sc.insertBefore(pane, sc.querySelector("#avs"));
  Array.prototype.forEach.call(tabs.querySelectorAll(".t2"), function(t){ t.onclick = function(){
    var id = t.getAttribute("data-tab");
    Array.prototype.forEach.call(d.querySelectorAll(".tp"), function(p){ p.hidden = p.getAttribute("data-pane") !== id; });
    Array.prototype.forEach.call(tabs.querySelectorAll(".t2"), function(x){ x.setAttribute("aria-selected", String(x === t)); });
    if(id === "docs" && !J) carrega();
  }; });
  /* o que se digita aqui não conta como alteração da embarcação */
  ["input", "change"].forEach(function(ev){ pane.addEventListener(ev, function(e){ e.stopPropagation(); }); });
  var J = null, atual = null;
  function carrega(){
    pane.innerHTML = '<p class="nota">Carregando documentos…</p>';
    post({acao: "cad_lista", ent: "duimps"}).then(function(j){ J = j; pinta(); }, function(e){ pane.innerHTML = '<p class="nota">' + esc(e.message) + '</p>'; });
  }
  function meus(){ return J.itens.filter(function(x){ return x.ativo !== "nao" && normH(x.embarcacao) === normH(navio); }); }
  function opcoesDe(k){ var c = J.def.cols.filter(function(c){ return c.k === k; })[0] || {}; return c.op || c.o || []; }
  function campo(k, rot, v, extra){ return '<label><span>' + rot + '</span><input data-doc="' + k + '" value="' + esc(v == null ? "" : v) + '" autocomplete="off" ' + (extra || "") + '></label>'; }
  function lista(k, rot, v, ops, vazio){
    if(v && ops.indexOf(v) < 0) ops = [v].concat(ops);
    return '<label><span>' + rot + '</span><select data-doc="' + k + '">' + (vazio ? '<option value="">' + vazio + '</option>' : "") + ops.map(function(o){ return '<option' + (o === v ? " selected" : "") + '>' + esc(o) + '</option>'; }).join("") + '</select></label>';
  }
  var manual = false, previa = null, novoProd = "";
  /* DUIMP: só entra no formato 26BR0002482316-4 (o "BR" e o hífen são colocados sozinhos) */
  var DUIMP_OK = /^\d{2}BR\d{10}-\d$/;
  function ehDuimp(x){ return (!x.tipo_doc || x.tipo_doc === "DUIMP") && !/^\d{2}\//.test(x.di || ""); }
  function mascara(el){
    var n = el.value.replace(/\D/g, "").slice(0, 13);
    el.value = n.slice(0, 2) + (n.length > 2 ? "BR" + n.slice(2, 12) : "") + (n.length > 12 ? "-" + n.slice(12) : "");
  }
  function erroDuimp(v){ return v && !DUIMP_OK.test(v) ? "Número da DUIMP incompleto. Use o formato 26BR0002482316-4." : ""; }
  /* produtos genéricos já registrados na embarcação (linhas do Line-up), sem repetir */
  function produtosNavio(){
    var m = {}, out = [];
    (rec.cargas || []).forEach(function(c){
      var p = String(c.p || "").trim(); if(!p) return;
      var k = normH(p); if(!m[k]){ m[k] = {p: p, t: 0, s: c.s, cli: c.cli || ""}; out.push(m[k]); }
      m[k].t += Number(c.t) || 0;
    });
    return out;
  }
  function t3(n){ return (Number(n) || 0).toLocaleString("pt-BR", {maximumFractionDigits: 3}); }
  function sel(attr, ops, v, vazio){ return '<select ' + attr + '>' + (vazio ? '<option value="">' + vazio + '</option>' : "") + ops.map(function(o){ return '<option' + (o === v ? " selected" : "") + '>' + esc(o) + '</option>'; }).join("") + '</select>'; }
  function linha(x, semProd){
    var lib = x.sit === "Liberada";
    return '<li class="doc-r" data-id="' + esc(x.id) + '"><label class="doc-ck"><input type="checkbox" data-sel aria-label="Selecionar CE ' + esc(x.nome) + '"></label>' +
      '<div class="doc-i"><b>CE ' + esc(x.nome) + '</b><span>' + esc([x.bl && "BL " + x.bl, t3(x.qtd) + " t", x.vg_arm && "armador " + x.vg_arm, x.cliente].filter(Boolean).join(" · ")) + '</span><em class="' + (lib ? "ok" : "") + '">' + (lib ? "Liberada" : "Aguardando") + '</em></div>' +
      '<div class="doc-f"><input data-r="di"' + (ehDuimp(x) ? ' data-duimp inputmode="numeric"' : "") + ' value="' + esc(x.di || "") + '" placeholder="Nº da DUIMP / DI" aria-label="Número da DUIMP ou DI" maxlength="30">' +
      sel('data-r="status_adu" aria-label="Desembaraço"', ["Pendente", "Liberado", "Bloqueado"], x.status_adu, "") +
      (semProd ? sel('data-r="produto" aria-label="Produto"', opcoesDe("produto"), x.produto, "Produto…") : "") +
      (x.cliente ? "" : sel('data-r="cliente" aria-label="Cliente"', opcoesDe("cliente"), "", "Cliente…")) +
      '<button type="button" class="btn" data-ed="' + esc(x.id) + '">Editar</button>' + (J.podeExcluir ? '<button type="button" class="btn dng" data-del="' + esc(x.id) + '" aria-label="Excluir CE ' + esc(x.nome) + '">Excluir</button>' : "") + '</div></li>';
  }
  function grupo(titulo, sub, l, semProd, prod){
    return '<section class="doc-g"><header><label><input type="checkbox" data-todos' + (l.length ? "" : " disabled") + '><b>' + esc(titulo) + '</b></label><span>' + esc(sub) + '</span></header>' +
      (l.length ? '<ul class="doc-l">' + l.map(function(x){ return linha(x, semProd); }).join("") + '</ul>' : '<p class="nota">Nenhum documento. Importe o TXT ou adicione.</p>') +
      (prod ? '<button type="button" class="btn" data-add="' + esc(prod) + '">+ Documento deste produto</button>' : "") + '</section>';
  }
  function pinta(msg){
    if(previa) return pintaPrevia();
    var l = meus(), a = atual || {produto: novoProd}, ult = l[l.length - 1] || {};
    var cab = a.natureza === "Cabotagem" || a.natureza === "Carga nacional";
    var prods = produtosNavio(), usados = {};
    var grupos = prods.map(function(p){
      var k = normH(p.p), meusP = l.filter(function(x){ return normH(x.produto) === k; });
      var soma = meusP.reduce(function(s, x){ return s + (Number(x.qtd) || 0); }, 0); usados[k] = 1;
      return grupo(p.p, (p.s === "E" ? "Embarque" : "Descarga") + " · previsto " + t3(p.t) + " t · em documentos " + t3(soma) + " t", meusP, false, p.p);
    }).join("");
    var resto = l.filter(function(x){ return !usados[normH(x.produto)]; });
    pane.innerHTML = '<div class="doc-top"><p class="nota">Só os liberados, com saldo, aparecem no Pré-Gate.</p><button type="button" class="btn" data-manual>+ Documento manual</button><button type="button" class="btn pri" data-txt>Importar TXT</button><input type="file" accept=".txt,text/plain" multiple hidden data-arq><button type="button" class="btn" data-pasta>Procurar na pasta</button><input type="file" webkitdirectory hidden data-arq-pasta></div>' +
      '<div class="msg" data-msg>' + esc(msg || "") + '</div>' +
      (manual ? '<h3>' + (atual ? "Editar documento" : "Novo documento") + '</h3><div class="fg">' +
      lista("tipo_doc", "Tipo", a.tipo_doc || "DUIMP", ["DUIMP", "DI", "DTA", "DUE", "DSI"]) +
      campo("di", "Número do documento", a.di, 'maxlength="30"') +
      campo("nome", "CE Mercante *", a.nome, 'maxlength="30"') +
      campo("vg_arm", "Viagem do armador", a.vg_arm, 'maxlength="20"') +
      campo("viagem", "Viagem *", a.viagem || ult.viagem, 'maxlength="20" placeholder="ex.: 281/26"') +
      lista("fluxo", "Operação", a.fluxo || "Descarga", ["Descarga", "Embarque"]) +
      lista("nav", "Navegação", cab ? "Cabotagem" : "Longo curso / Mercosul", ["Longo curso / Mercosul", "Cabotagem"]) +
      lista("cliente", "Cliente", a.cliente, opcoesDe("cliente"), "Selecione…") +
      lista("produto", "Produto", a.produto, opcoesDe("produto"), "Selecione…") +
      campo("qtd", "Quantidade (t) *", a.qtd, 'inputmode="decimal"') +
      lista("status_adu", "Desembaraço", a.status_adu === "Não se aplica" ? "Pendente" : a.status_adu || "Pendente", ["Pendente", "Liberado", "Bloqueado"]) +
      '<label class="w cd-chk"><input type="checkbox" data-doc="lib"' + (!atual || a.sit === "Liberada" ? " checked" : "") + '><span>Liberado para operar (aparece no Pré-Gate)</span></label></div>' +
      '<div class="msg" data-msg>' + esc(msg || "") + '</div><div class="doc-b">' + '<button type="button" class="btn" data-novo>Voltar</button>' + '<button type="button" class="btn pri" data-salvar>Salvar documento</button></div>' : grupos + (resto.length ? grupo("Sem produto da embarcação", "Escolha o produto de cada documento", resto, true) : "") +
      (!prods.length && !resto.length ? '<p class="nota">Esta embarcação ainda não tem produtos registrados.</p>' : "") +
      '<div class="doc-acao" hidden><span data-n></span>' + (J.podeExcluir ? '<button type="button" class="btn dng" data-del-sel>Excluir</button>' : "") + '<button type="button" class="btn" data-lote="salvar">Salvar</button><button type="button" class="btn pri" data-lote="liberar">Salvar e liberar</button></div>');
    function q(s){ return Array.prototype.slice.call(pane.querySelectorAll(s)); }
    function conta(){ var n = q("[data-sel]:checked").length, ac = pane.querySelector(".doc-acao"); if(ac){ ac.hidden = !n; ac.querySelector("[data-n]").textContent = n + (n > 1 ? " selecionados" : " selecionado"); } }
    q("[data-sel]").forEach(function(c){ c.onchange = conta; });
    q("[data-todos]").forEach(function(c){ c.onchange = function(){ Array.prototype.forEach.call(c.closest("section").querySelectorAll("[data-sel]"), function(x){ x.checked = c.checked; }); conta(); }; });
    q("[data-r]").forEach(function(el){ el.onchange = function(){ el.closest("li").querySelector("[data-sel]").checked = true; conta(); }; });
    q("[data-ed]").forEach(function(b){ b.onclick = function(){ atual = l.filter(function(x){ return x.id === b.getAttribute("data-ed"); })[0]; manual = true; pinta(); }; });
    q("[data-duimp]").forEach(function(el){ el.oninput = function(){ mascara(el); }; });
    var cd = pane.querySelector('[data-doc="di"]'), ct = pane.querySelector('[data-doc="tipo_doc"]');
    if(cd) cd.oninput = function(){ if(ct.value === "DUIMP") mascara(cd); };
    if(ct) ct.onchange = function(){ if(ct.value === "DUIMP") mascara(cd); };
    q("[data-del]").forEach(function(b){ b.onclick = function(){ excluir([b.getAttribute("data-del")]); }; });
    var ds = pane.querySelector("[data-del-sel]"); if(ds) ds.onclick = function(){ excluir(q("li[data-id]").filter(function(li){ return li.querySelector("[data-sel]").checked; }).map(function(li){ return li.getAttribute("data-id"); })); };
    q("[data-add]").forEach(function(b){ b.onclick = function(){ atual = null; novoProd = b.getAttribute("data-add"); manual = true; pinta(); }; });
    q("[data-lote]").forEach(function(b){ b.onclick = function(){ salvaSelecionados(b.getAttribute("data-lote") === "liberar"); }; });
    pane.querySelector("[data-manual]").onclick = function(){ atual = null; novoProd = ""; manual = true; pinta(); };
    var arq = pane.querySelector("[data-arq]");
    pane.querySelector("[data-txt]").onclick = function(){ arq.click(); };
    arq.onchange = function(){ lerArquivos(Array.prototype.slice.call(arq.files)); };
    var pasta = pane.querySelector("[data-arq-pasta]");
    pane.querySelector("[data-pasta]").onclick = function(){ pasta.click(); };
    pasta.onchange = function(){
      var l = Array.prototype.filter.call(pasta.files, function(f){ return /\.txt$/i.test(f.name); });
      if(!l.length) return pinta("Nenhum arquivo TXT nessa pasta.");
      lerArquivos(l, true);
    };
    var n = pane.querySelector("[data-novo]"); if(n) n.onclick = function(){ atual = null; manual = false; pinta(); };
    var sv = pane.querySelector("[data-salvar]"); if(sv) sv.onclick = salva;
  }
  /* exclui um a um; o servidor recusa o CE que já tem entrada de veículo, e os demais seguem */
  function excluir(ids){
    var fila = J.itens.filter(function(x){ return ids.indexOf(x.id) >= 0; });
    if(!fila.length) return;
    if(!confirm((fila.length > 1 ? "Excluir " + fila.length + " documentos?" : "Excluir o documento do CE " + fila[0].nome + "?") + " Não dá para desfazer.")) return;
    Array.prototype.forEach.call(pane.querySelectorAll("button, input, select"), function(el){ el.disabled = true; });
    var i = 0, feitos = 0, falhas = [];
    (function prox(){
      if(i >= fila.length){
        pinta(falhas.join(" "));
        if(falhas.length){ var m = pane.querySelector("[data-msg]"); m.className = "msg bad"; m.scrollIntoView({block: "nearest"}); }
        if(feitos){ toast(feitos + " documento(s) excluído(s)."); if(window.opqInvalida) opqInvalida(); }
        return;
      }
      var msg = pane.querySelector("[data-msg]"); msg.className = "msg"; msg.textContent = "Excluindo " + (i + 1) + " de " + fila.length + "…";
      post({acao: "cad_excluir", ent: "duimps", id: fila[i].id}).then(function(j){ J = j; feitos++; i++; prox(); }, function(e){ falhas.push("CE " + fila[i].nome + ": " + e.message); i++; prox(); });
    })();
  }
  function salvaSelecionados(liberar){
    var msg = pane.querySelector("[data-msg]"), fila = [], erro = "";
    Array.prototype.forEach.call(pane.querySelectorAll("li[data-id]"), function(li){
      if(!li.querySelector("[data-sel]").checked) return;
      var reg = Object.assign({}, J.itens.filter(function(x){ return x.id === li.getAttribute("data-id"); })[0]);
      Array.prototype.forEach.call(li.querySelectorAll("[data-r]"), function(el){ reg[el.getAttribute("data-r")] = el.value.trim(); });
      var cab = reg.requer_desemb === "Não";
      if(/^\d{2}BR/i.test(reg.di)) reg.tipo_doc = "DUIMP"; else if(/^\d{2}\//.test(reg.di)) reg.tipo_doc = "DI";
      if(cab) reg.status_adu = "Não se aplica";
      var fi = li.querySelector("[data-duimp]"); if(fi && erroDuimp(reg.di)) erro = "CE " + reg.nome + ": " + erroDuimp(reg.di);
      if(liberar){
        if(!cab && !reg.di) erro = "CE " + reg.nome + ": informe o número da DUIMP/DI.";
        else if(!reg.cliente || !reg.produto) erro = "CE " + reg.nome + ": informe cliente e produto.";
        reg.sit = "Liberada";
      }
      fila.push(reg);
    });
    function diz(t){ msg.textContent = t; msg.className = "msg bad"; msg.scrollIntoView({block: "nearest"}); }
    if(erro) return diz(erro);
    pane.querySelector(".doc-acao").hidden = true; msg.className = "msg";
    var i = 0;
    (function prox(){
      if(i >= fila.length){ pinta(); return toast(i + " documento(s) salvo(s)."); }
      msg.textContent = "Salvando " + (i + 1) + " de " + fila.length + "…";
      post({acao: "cad_salvar", ent: "duimps", registro: fila[i]}).then(function(j){ J = j; i++; prox(); }, function(e){ pinta(); msg = pane.querySelector("[data-msg]"); diz("CE " + fila[i].nome + ": " + e.message + " (" + i + " salvo(s) antes deste)"); });
    })();
  }
  /* ---- TXT do CE Mercante: largura fixa. Tipo 4 = CE, 5 = item (peso em kg, 4 decimais), 6 = NCM, 2 = manifesto, 1 = escala ---- */
  function decodifica(buf){ try{ return new TextDecoder("utf-8", {fatal: true}).decode(buf); }catch(e){ return new TextDecoder("windows-1252").decode(buf); } }
  function lerTxt(texto){
    var ces = [], por = {}, navios = "", viagem = "", nat = "", datas = [];
    texto.split(/\r?\n/).forEach(function(l){
      var f = function(a, b){ return l.slice(a, b).trim(); }, tp = l.charAt(0), ce = f(1, 16);
      if(tp === "4" && /^\d{15}$/.test(ce)){
        por[ce] = {ce: ce, manifesto: f(16, 29), bl: f(223, 245), cnpjCli: f(515, 529), nomeCli: f(529, 644), porto_orig: f(2261, 2266), porto_dest: f(2326, 2331), desc: f(1747, 2261).replace(/^\d{8}/, ""), kg: 0, ncm: ""};
        ces.push(por[ce]);
      } else if(tp === "5" && por[ce]) por[ce].kg += (Number(f(439, 452)) || 0) / 10000;
      else if(tp === "6" && por[ce] && !por[ce].ncm){ por[ce].ncm = f(20, 28); por[ce].ncmDesc = f(28, 150); }
      else if(tp === "2") nat = /EXPORT/.test(l) ? "Exportação" : /CABOTAGEM/.test(l) ? "Cabotagem" : "Importação";
      else if(tp === "1"){ navios = f(22, 60); viagem = f(330, 352); datas = (l.slice(60, 120).match(/20\d\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/g) || []).map(function(x){ return new Date(+x.slice(0, 4), x.slice(4, 6) - 1, +x.slice(6, 8)); }); }
    });
    ces.forEach(function(c){ c.peso = Math.round(c.kg) / 1000; c.natureza = nat || "Importação"; });
    return {ces: ces, navio: navios, viagem: viagem, datas: datas};
  }
  /* sugere o produto cadastrado: 1º pelo nome escrito no TXT, 2º pelo NCM; na dúvida, deixa em branco */
  function adivinha(c){
    var d = " " + normH(c.desc + " " + (c.ncmDesc || "")).replace(/[^a-z0-9]+/g, " ") + " ";
    function melhor(nota){
      var top = 0, l = [];
      PRODUTOS_PADRAO.forEach(function(p){ var n = nota(p); if(n > top){ top = n; l = [p]; } else if(n && n === top) l.push(p); });
      return l.length === 1 ? l[0] : "";
    }
    return melhor(function(p){
      var w = normH(p).split(/[^a-z0-9]+/).filter(function(x){ return x.length > 2; });
      return w.length && w.every(function(x){ return d.indexOf(" " + x + " ") >= 0; }) ? w.join("").length : 0;
    }) || melhor(function(p){
      return Math.max.apply(null, [0].concat((PROD_NCM[p] || []).filter(function(x){ return String(c.ncm || "").indexOf(x) === 0; }).map(function(x){ return x.length; })));
    });
  }
  /* nomes possíveis de um navio: o atual e o antigo ("ALETHINI (EX:BAM PROTEUS)"), sem acento, espaço, pontuação e prefixo M/V, MV, M/T ou MT */
  function nomesNavio(n){
    return String(n || "").split(/[()]|\bEX\b[\s:.\-]*/i).map(function(p){ return normH(p.trim().replace(/^(m\s*[\/.]\s*[vt]\.?|mv|mt)\s+/i, "")).replace(/[^a-z0-9]/gi, ""); }).filter(Boolean);
  }
  function mesmoNavio(a, b){ var nb = nomesNavio(b); return nomesNavio(a).some(function(x){ return nb.indexOf(x) >= 0; }); }
  /* várias escalas do mesmo navio: fica marcada a que tem a data mais próxima da chegada da embarcação (sem chegada, a mais recente) */
  function escalaAtual(rs){
    var m = /(\d\d)\/(\d\d)\/(\d{4})|(\d{4})-(\d\d)-(\d\d)/.exec(String(rec.chegada || rec.previsao_atracacao || ""));
    var alvo = !m ? null : m[1] ? new Date(+m[3], m[2] - 1, +m[1]) : new Date(+m[4], m[5] - 1, +m[6]);
    function dist(r){ return Math.min.apply(null, r.datas.map(function(d){ return alvo ? Math.abs(d - alvo) : -d; })); }
    var com = rs.filter(function(r){ return r.ces.length && r.datas.length; });
    if(!com.length) return null;
    var best = com.reduce(function(a, b){ return dist(b) < dist(a) ? b : a; });
    var longe = !!alvo && dist(best) > 30 * 864e5;   /* mais de 30 dias de diferença: não marca nada sozinho */
    rs.forEach(function(r){
      r.atual = !longe && (r === best || (r.datas.length > 0 && r.viagem === best.viagem && Math.abs(r.datas[0] - best.datas[0]) <= 10 * 864e5));
    });
    var dt = best.datas[0].toLocaleDateString("pt-BR");
    return {viagem: longe ? "" : best.viagem, aviso: longe ? "Atenção: nenhum arquivo tem data próxima da chegada da embarcação (o mais perto é de " + dt + "). Nada foi marcado: confira antes de importar."
      : "Marcada a escala de " + dt + (alvo ? ", a mais próxima da chegada da embarcação." : ", a mais recente (a embarcação está sem data de chegada).") + (rs.some(function(r){ return !r.atual && r.ces.length; }) ? " As outras ficaram desmarcadas." : "")};
  }
  function lerArquivos(arqs, daPasta, escolhido){
    if(!arqs.length) return;
    Promise.all(arqs.map(function(a){ return a.arrayBuffer().then(function(b){ var r = lerTxt(decodifica(b)); r.arq = a.name; return r; }); })).then(function(rs){
      var ces = [], avisos = [], vistos = {}, viagem = "", achados = [];
      /* vários arquivos (ou uma pasta): fica só com os do navio em edição, pelo nome gravado dentro do TXT */
      if(daPasta || rs.length > 1){
        var todos = rs;
        rs = todos.filter(function(r){ return r.ces.length && (escolhido ? r.navio === escolhido : mesmoNavio(r.navio, navio)); });
        if(!rs.length){
          var outros = {}; todos.forEach(function(r){ if(r.ces.length && r.navio) outros[r.navio] = 1; });
          var nomes = Object.keys(outros).sort();
          pinta("Nenhum dos " + todos.length + " arquivo(s) tem o nome " + navio + "." + (nomes.length ? " Escolha abaixo como o navio está escrito no TXT." : ""));
          if(nomes.length){
            var cx = document.createElement("div"); cx.className = "fg";
            cx.innerHTML = '<label class="w"><span>Navio no TXT</span>' + sel('data-navio-txt', nomes, "", "Selecione…") + '</label>';
            pane.querySelector("[data-msg]").after(cx);
            cx.querySelector("select").onchange = function(){ if(this.value) lerArquivos(arqs, daPasta, this.value); };
          }
          return;
        }
        achados = rs.map(function(r){ return r.arq + (r.viagem ? " (viagem " + r.viagem + ")" : ""); });
      }
      var esc1 = escalaAtual(rs);
      if(esc1){ avisos.push(esc1.aviso); rs.sort(function(a, b){ return (b.atual ? 1 : 0) - (a.atual ? 1 : 0); }); }
      J.itens.forEach(function(x){ vistos[String(x.nome).replace(/^0+/, "")] = 1; });
      rs.forEach(function(r){
        if(!r.ces.length) avisos.push(r.arq + ": nenhum CE encontrado.");
        if(r.navio && !mesmoNavio(r.navio, navio)) avisos.push("Atenção: " + r.arq + " é do navio " + r.navio + ", e não de " + navio + ".");
        viagem = viagem || r.viagem;
        r.ces.forEach(function(c){ c.arq = r.arq; var k = c.ce.replace(/^0+/, ""); if(vistos[k]) c.ja = true; vistos[k] = 1; c.produto = adivinha(c); c.fora = !!esc1 && !r.atual; c.vg_arm = r.viagem; ces.push(c); });
      });
      var ult = meus().pop() || {};
      var jaAtual = esc1 && meus().filter(function(x){ return x.viagem && ces.some(function(c){ return !c.fora && String(c.ce).replace(/^0+/, "") === String(x.nome).replace(/^0+/, ""); }); })[0];
      previa = {ces: ces, avisos: avisos, achados: achados, viagem: esc1 ? (jaAtual ? jaAtual.viagem : "") : ult.viagem || "", vgArm: esc1 ? esc1.viagem : viagem}; manual = false; pinta();
    }, function(){ pinta("Não consegui ler o arquivo."); });
  }
  function pintaPrevia(){
    var nomes = PRODUTOS_PADRAO.slice().sort(function(a, b){ return a.localeCompare(b, "pt"); }), novos = previa.ces.filter(function(c){ return !c.ja; });
    pane.innerHTML = '<h3>Conferir importação</h3>' + previa.avisos.map(function(a){ return '<p class="msg bad">' + esc(a) + '</p>'; }).join("") +
      (previa.achados.length ? '<p class="nota"><b>Arquivo(s) deste navio:</b> ' + esc(previa.achados.join(", ")) + '</p>' : "") +
      (previa.vgArm ? '<p class="nota">Viagem do armador (no TXT): <b>' + esc(previa.vgArm) + '</b></p>' : "") +
      '<div class="fg"><label><span>Viagem no porto *</span><input data-vg value="' + esc(previa.viagem) + '" maxlength="20" placeholder="Ex.: 281/26"></label></div><ul class="doc-l">' +
      previa.ces.map(function(c, i){ return '<li class="doc-r"><label class="doc-ck"><input type="checkbox" data-i="' + i + '"' + (c.ja ? " disabled" : c.fora ? "" : " checked") + '></label><div class="doc-i"><b>CE ' + esc(c.ce) + '</b><span>' + esc(["BL " + c.bl, t3(c.peso) + " t", "NCM " + c.ncm, c.nomeCli, previa.achados.length > 1 ? c.arq : ""].filter(Boolean).join(" · ")) + (c.ja ? " · já cadastrado" : "") + (c.fora ? " · outra escala" : "") + '</span><span>No TXT: ' + esc(String(c.desc || c.ncmDesc || "sem descrição").slice(0, 160)) + '</span></div><div class="doc-f">' + (c.ja ? "" : sel('data-p="' + i + '" aria-label="Produto"', nomes, c.produto, "Produto…")) + '</div></li>'; }).join("") +
      '</ul><label class="cd-chk"><input type="checkbox" data-cli checked><span>Cadastrar como Cliente o consignatário que ainda não existe</span></label><div class="msg" data-msg></div><div class="doc-b"><button type="button" class="btn" data-canc>Cancelar</button><button type="button" class="btn pri" data-imp' + (novos.length ? "" : " disabled") + '>Importar</button></div>';
    pane.querySelector("[data-canc]").onclick = function(){ previa = null; pinta(); };
    pane.querySelector("[data-imp]").onclick = function(){
      var bt = this, msg = pane.querySelector("[data-msg]"), vg = pane.querySelector("[data-vg]").value.trim();
      var lotes = Array.prototype.map.call(pane.querySelectorAll("[data-i]:checked"), function(el){ var i = el.getAttribute("data-i"), c = Object.assign({}, previa.ces[i]); c.produto = pane.querySelector('[data-p="' + i + '"]').value; delete c.desc; delete c.ncmDesc; delete c.arq; return c; });
      if(!vg || !lotes.length){ msg.textContent = vg ? "Marque ao menos um CE." : "Informe a viagem no porto."; msg.className = "msg bad"; return; }
      bt.disabled = true; msg.className = "msg"; msg.textContent = "Importando…";
      post({acao: "duimp_importar", embarcacao: navio, viagem: vg, lotes: lotes, cadastrarCli: pane.querySelector("[data-cli]").checked}).then(function(j){
        J = j; previa = null; pinta(); toast(j.importados + " CE importado(s)" + (j.ignorados ? " (" + j.ignorados + " já existiam)" : "") + ".");
      }, function(e){ bt.disabled = false; msg.textContent = e.message; msg.className = "msg bad"; });
    };
  }
  function salva(){
    var v = {}, bt = this, msg = pane.querySelector("[data-msg]");
    Array.prototype.forEach.call(pane.querySelectorAll("[data-doc]"), function(el){ v[el.getAttribute("data-doc")] = el.type === "checkbox" ? el.checked : el.value.trim(); });
    var cab = v.nav === "Cabotagem";
    function diz(t){ msg.textContent = t; msg.className = "msg bad"; }
    if(!cab && !v.di) return diz("Informe o número da DI/DUIMP.");
    if(v.tipo_doc === "DUIMP" && erroDuimp(v.di)) return diz(erroDuimp(v.di));
    if(!v.nome) return diz("Informe o CE Mercante.");
    if(!v.viagem) return diz("Informe a viagem.");
    if(!v.qtd) return diz("Informe a quantidade em toneladas.");
    if(v.lib && !(v.cliente && v.produto)) return diz("Para liberar, informe o cliente e o produto.");
    if(!atual && J.itens.some(function(x){ return String(x.nome).replace(/^0+/, "") === v.nome.replace(/^0+/, ""); })) return diz("Já existe um documento com este CE.");
    var reg = Object.assign({ativo: "sim"}, atual || {});
    ["tipo_doc", "di", "nome", "viagem", "vg_arm", "fluxo", "cliente", "produto", "qtd"].forEach(function(k){ reg[k] = v[k]; });
    var eraCab = reg.natureza === "Cabotagem" || reg.natureza === "Carga nacional";
    reg.embarcacao = atual ? atual.embarcacao : navio;
    if(!atual || eraCab !== cab || !reg.natureza || atual.fluxo !== v.fluxo){
      reg.natureza = cab ? "Cabotagem" : v.fluxo === "Embarque" ? "Exportação" : "Importação";
      reg.requer_desemb = cab ? "Não" : "Sim";
    }
    reg.status_adu = cab ? "Não se aplica" : v.status_adu;
    reg.sit = v.lib ? "Liberada" : "Aguardando liberação";
    bt.disabled = true; msg.className = "msg"; msg.textContent = "Salvando…";
    post({acao: "cad_salvar", ent: "duimps", registro: reg}).then(function(j){ J = j; atual = null; manual = false; pinta(); toast("Documento salvo."); }, function(e){ bt.disabled = false; diz(e.message); });
  }
}
/* Campo do formulário pela chave (reaproveita a definição de "Embarcação"/"Atracação", sem o "agora" automático) */
function defCampo(k){
  var achado = null;
  ["dados", "operacao", "atracacao"].forEach(function(id){
    if(achado) return;
    todosCampos(bloco(id, "atracados")).forEach(function(f){
      if(achado || f[0] !== k) return;
      var o = {}; Object.keys(f[2] || {}).forEach(function(x){ if(x !== "def" && x !== "agora") o[x] = f[2][x]; });
      achado = [f[0], f[1], o];
    });
  });
  return achado;
}
/* Ao avançar de etapa: se o registro ainda não tem algo que a regra exige (dados da saída), mostra esses campos numa aba à parte. */
function blocoFaltantes(s, dest){
  var rec = s.rec, ks = [];
  if(dest === "desatracados") faltaSaida(function(k){ return rec[k]; }, rec.cargas || []).forEach(function(x){
    if(["saida", "ton_movimentada", "d_calado_proa", "d_calado_popa"].indexOf(x[0]) < 0 && ks.indexOf(x[0]) < 0) ks.push(x[0]);   /* esses 4 já estão na janela da saída */
  });
  if((dest === "atracados" || dest === "desatracados") && !String(rec.nacionalidade || "").trim() && numDec(rec.comprimento) > 0 && numDec(rec.comprimento) < LIM_SIMPLES) ks.push("nacionalidade");   /* sem a bandeira não dá para saber se é brasileira (registro simplificado) */
  var c = ks.map(defCampo).filter(Boolean);
  return c.length ? {id:"faltantes", t:"Dados da embarcação", secs:[{t:"Complete para continuar", c:c}]} : null;
}
/* ---- Campos de lista: cabeços (números fixos do cais, vários) e rebocadores (embarcações, vários, ou nenhum) ---- */
function cpLer(tipo, str){
  str = String(str == null ? "" : str);
  if(tipo === "cabs"){
    var seen = {}, out = [];
    (str.match(/\d+/g) || []).forEach(function(x){ var n = parseInt(x, 10); if(n >= 1 && n <= 999 && !seen[n]){ seen[n] = 1; out.push(String(n)); } });
    return out.sort(function(a, b){ return a - b; });
  }
  if(/^SEM REBOCADOR/i.test(str.trim())) return [];
  var o = [], vis = {};
  str.split(/\s*[,;\/]\s*/).forEach(function(x){ x = x.trim().toUpperCase(); if(x && !vis[x]){ vis[x] = 1; o.push(x); } });
  return o;
}
function cpMaisUsados(tipo, bercoKeys){   /* do histórico: rebocadores mais usados; cabeços já usados neste berço */
  var cont = {};
  todosRegistros().forEach(function(r){
    if(tipo === "cabs"){
      var ks = caisKeys(r.cais || "");
      if(!bercoKeys.length || !ks.some(function(k){ return bercoKeys.indexOf(k) >= 0; })) return;
      cpLer("cabs", (r.cabecos || "") + " " + (r.d_cabecos || "")).forEach(function(n){ cont[n] = (cont[n] || 0) + 1; });
    } else {
      cpLer("rebs", r.rebocadores).concat(cpLer("rebs", r.d_rebocadores)).forEach(function(n){ cont[n] = (cont[n] || 0) + 1; });
    }
  });
  return Object.keys(cont).sort(function(a, b){ return tipo === "cabs" ? a - b : (cont[b] - cont[a] || a.localeCompare(b, "pt-BR")); }).map(function(n){ return [n, cont[n]]; });
}
function ligarChips(d, F, rec){
  var caixas = d.querySelectorAll(".cp");
  if(!caixas.length) return;
  if(!d.querySelector("#dl_reb_nomes")){ var dl = document.createElement("datalist"); dl.id = "dl_reb_nomes"; d.appendChild(dl); }
  function nomesRebs(){ var dl2 = d.querySelector("#dl_reb_nomes"); if(dl2) dl2.innerHTML = cpMaisUsados("rebs", []).slice(0, 60).map(function(x){ return '<option value="' + esc(x[0]) + '">'; }).join(""); }
  nomesRebs();
  Array.prototype.forEach.call(caixas, function(box){
    var tipo = box.getAttribute("data-cp"), k = box.getAttribute("data-cpk"), hid = F(k); if(!hid) return;
    var inp = box.querySelector(".cp-in"), add = box.querySelector(".cp-add"), chips = box.querySelector(".cp-chips"), sug = box.querySelector(".cp-sug"), sem = box.querySelector(".cp-sem"), h = d.querySelector("#h_" + k);
    var vals = cpLer(tipo, hid.value), semOn = tipo === "rebs" && /^SEM REBOCADOR/i.test(String(hid.value).trim()), nome = tipo === "cabs" ? "cabeço" : "rebocador";
    function dica(t, ruim){ if(h){ h.textContent = t || ""; h.style.color = ruim ? "#B3261E" : ""; } }
    function bercoAtual(){ var el = F("cais"), b = el ? el.value : (rec.cais || ""); return caisKeys(b || ""); }
    function sugerir(){
      if(semOn){ sug.innerHTML = ""; return; }
      var lista = cpMaisUsados(tipo, tipo === "cabs" ? bercoAtual() : []).filter(function(x){ return vals.indexOf(x[0]) < 0; }).slice(0, tipo === "cabs" ? 16 : 8);
      sug.innerHTML = lista.length ? '<span>' + (tipo === "cabs" ? 'Já usados neste berço:' : 'Mais usados:') + '</span>' + lista.map(function(x){ return '<button type="button" class="cp-s" data-v="' + esc(x[0]) + '">' + esc(x[0]) + '</button>'; }).join("") : "";
    }
    function desenhar(){
      chips.innerHTML = semOn ? '<span class="cp-chip cp-sem-t">Sem rebocadores</span>'
        : vals.length ? vals.map(function(x){ return '<span class="cp-chip">' + esc(x) + '<span class="cp-x" role="button" tabindex="0" data-v="' + esc(x) + '" aria-label="Remover ' + esc(x) + '">×</span></span>'; }).join("")
        : '<span class="cp-vazio">Nenhum ' + nome + ' informado</span>';
      if(sem) sem.checked = semOn;
      inp.disabled = add.disabled = semOn;
      sugerir();
    }
    function gravar(){ hid.value = semOn ? "SEM REBOCADORES" : vals.join(", "); desenhar(); hid.dispatchEvent(new Event("input", {bubbles:true})); }
    function incluir(txt){
      txt = String(txt == null ? "" : txt).trim(); if(!txt) return;
      if(tipo === "cabs"){
        if(/[^\d\s,;]/.test(txt)){ dica("Cabeço é só número. Digite, por exemplo: 47", true); return; }
        var fora = (txt.match(/\d+/g) || []).filter(function(x){ var n = parseInt(x, 10); return n < 1 || n > 999; });
        if(fora.length){ dica("Número de cabeço inválido: " + fora.join(", ") + ".", true); return; }
        cpLer("cabs", txt).forEach(function(n){ if(vals.indexOf(n) < 0) vals.push(n); });
        vals.sort(function(a, b){ return a - b; });
      } else {
        cpLer("rebs", txt).forEach(function(n){ if(vals.indexOf(n) < 0) vals.push(n); });
      }
      inp.value = ""; dica(""); gravar();
    }
    add.onclick = function(){ incluir(inp.value); inp.focus(); };
    inp.addEventListener("keydown", function(e){
      if(e.key === "Enter"){ e.preventDefault(); e.stopPropagation(); incluir(inp.value); return; }
      if(tipo === "cabs" && e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !/[\d\s,;]/.test(e.key)){ e.preventDefault(); dica("Cabeço é só número.", true); }   /* letras nem aparecem */
    });
    if(tipo === "cabs") inp.addEventListener("input", function(){   /* colar texto: tira o que não for número */
      var lim = inp.value.replace(/[^\d\s,;]/g, "");
      if(lim !== inp.value){ inp.value = lim; dica("Cabeço é só número.", true); }
    });
    inp.addEventListener("blur", function(){ if(inp.value.trim()) incluir(inp.value); });
    if(tipo === "rebs") inp.addEventListener("change", function(){ if(inp.value.trim()) incluir(inp.value); });   /* escolher um nome da lista já adiciona */
    function tirar(el){ var x = el.getAttribute("data-v"); vals = vals.filter(function(y){ return y !== x; }); gravar(); }
    box.addEventListener("click", function(e){
      var rm = e.target.closest(".cp-x"); if(rm){ tirar(rm); return; }
      var sb = e.target.closest(".cp-s"); if(sb){ var v = sb.getAttribute("data-v"); if(vals.indexOf(v) < 0) vals.push(v); if(tipo === "cabs") vals.sort(function(a, b){ return a - b; }); gravar(); }
    });
    box.addEventListener("keydown", function(e){ var rm = e.target.closest && e.target.closest(".cp-x"); if(rm && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); tirar(rm); } });
    if(sem) sem.addEventListener("change", function(){ semOn = sem.checked; if(semOn){ vals = []; inp.value = ""; dica(""); } gravar(); });
    var cais = F("cais"); if(cais && tipo === "cabs") cais.addEventListener("change", sugerir);
    desenhar();
    if(tipo === "cabs" && /[^\d\s,;]/.test(String(hid.value))) dica("Este registro tinha texto no campo. Mantive só os números; confira os cabeços.", true);
  });
}

/* ---- Vínculo com a ficha de manobra: a ficha é o resultado do que foi lançado aqui ---- */
function fichaAposSalvar(id, sit, tipo, n){   /* espera a lista atualizada (a leitura pode estar em andamento) e imprime */
  n = n || 0;
  var it = listOf(sit).filter(function(x){ return x.id === id; })[0];
  if(it && typeof fichaImprimir === "function"){ fichaImprimir(it, tipo); return; }
  if(n < 8) setTimeout(function(){ fichaAposSalvar(id, sit, tipo, n + 1); }, 700);
  else toast("Registrado. Para imprimir, use o botão da ficha no cartão da embarcação.", true);
}
function fichaVinculo(d, F, s, tipo){
  var rec = s ? s.rec : {}, des = tipo === "desatracacao", p = des ? "d_" : "", card = d.querySelector("details[data-man], details[data-mancard]");
  if(!card || typeof fchCroqui !== "function") return;
  var box = document.createElement("div"); box.className = "fch-prev";
  box.innerHTML = '<div class="fch-prev-h"><b>Prévia na ficha de ' + (des ? "desatracação" : "atracação") + '</b><span>atualiza enquanto você preenche</span></div><div class="fch-prev-c"></div><div class="fch-prev-f" aria-live="polite"></div>';
  card.parentNode.insertBefore(box, card.nextSibling);
  if(des) D_HERDA.forEach(function(k){ var h = d.querySelector("#h_" + k), orig = rec[k.replace(/^d_/, "")]; if(h && !String(rec[k] || "").trim() && orig) h.textContent = "Copiado da atracação. Altere se for diferente na saída."; });
  function val(k){ var el = F(k), lb = el && el.closest("label"); if(el && !(lb && lb.hidden)) return String(el.value || "").trim(); return rec[k] == null ? "" : String(rec[k]).trim(); }
  var itens = [
    ["Embarcação", function(){ return val("navio"); }], ["Comprimento", function(){ return val("comprimento"); }],
    ["Berço", function(){ return val("cais"); }], [des ? "Data e hora da desatracação" : "Data e hora da atracação", function(){ return val(des ? "saida" : "chegada"); }],
    ["Produto", function(){ return val("carga") || (rec.cargas && rec.cargas.length ? "ok" : ""); }], ["Agência", function(){ return val("agencia"); }],
    ["Prático a bordo", function(){ return val(p + "hora_pratico"); }], [des ? "Largada do último cabo" : "Amarração", function(){ return val(p + "hora_amarracao"); }],
    ["Início", function(){ return val(p + "inicio_manobra"); }], ["Término", function(){ return val(p + "termino_manobra"); }],
    ["Bordo", function(){ return val(p + "bordo"); }], ["Prático (nome)", function(){ return val(p + "pratico"); }], ["Rebocadores", function(){ return val(p + "rebocadores"); }],
    ["Cabeços (croqui)", function(){ return val(p + "cabecos"); }], ["Calado proa", function(){ return val(p + "calado_proa"); }], ["Calado popa", function(){ return val(p + "calado_popa"); }],
    ["Calado máximo", function(){ return val("calado"); }], ["CBO", function(){ return val("cbo"); }]
  ];
  function atualizar(){
    var simples = card.style.display === "none"; box.style.display = simples ? "none" : "";
    if(simples) return;
    box.querySelector(".fch-prev-c").innerHTML = fchCroqui(val(p + "cabecos"), val(p + "bordo"), val("cais"));
    var falta = itens.filter(function(i){ return !i[1](); }).map(function(i){ return i[0]; }), tot = itens.length;
    box.querySelector(".fch-prev-f").innerHTML = falta.length
      ? '<b>' + (tot - falta.length) + ' de ' + tot + '</b> campos da ficha preenchidos. Em branco: ' + falta.map(function(x){ return '<i>' + esc(x) + '</i>'; }).join("") + '. O que ficar em branco sai para preencher à mão.'
      : '<b>Ficha completa.</b> Todos os campos estão preenchidos.';
  }
  d.addEventListener("input", atualizar); d.addEventListener("change", atualizar); d.addEventListener("click", function(){ setTimeout(atualizar, 0); });
  atualizar();
}
function avancar(s, tipo){
  var cfg = {s:s, avanco:true, sub:nomeNegrito(s) + (s.cais ? " · berço " + esc(s.cais) : "")};
  if(tipo === "fundear"){ cfg.titulo = "Registrar fundeio"; cfg.para = "fundeados"; cfg.blocos = [bloco("fundeio", "fundeados")]; cfg.acoes = [{rot:"Registrar fundeio", sit:"fundeados", pri:1, toast:"Fundeio registrado."}]; }
  else if(tipo === "atracar"){ cfg.titulo = "Registrar atracação"; cfg.para = "atracados"; cfg.blocos = [bloco("atracacao", "atracados", {ficha:1})]; cfg.acoes = [{rot:"Registrar atracação", sit:"atracados", pri:1, toast:"Atracação registrada."}, {rot:"Registrar e imprimir ficha", sit:"atracados", toast:"Atracação registrada. Abrindo a ficha para imprimir.", ficha:"atracacao"}]; cfg.aposAbrir = function(d, F){ fichaVinculo(d, F, s, "atracacao"); }; }
  else if(tipo === "desatracar"){
    cfg.titulo = "Registrar desatracação"; cfg.para = "desatracados"; var b = bloco("desatracacao", "desatracados");
    if(ehServico(s.rec.operacao)) b.secs[0].c = b.secs[0].c.filter(function(f){ return f[0] !== "ton_movimentada"; });
    cfg.blocos = [b]; cfg.acoes = [{rot:"Registrar desatracação", sit:"desatracados", pri:1, toast:"Desatracação registrada."}, {rot:"Registrar e imprimir ficha", sit:"desatracados", toast:"Desatracação registrada. Abrindo a ficha para imprimir.", ficha:"desatracacao"}]; cfg.herda = true; cfg.aposAbrir = function(d, F){ fichaVinculo(d, F, s, "desatracacao"); };
  }
  else if(tipo === "operacao"){
    cfg.titulo = "Atualizar operação"; cfg.para = "atracados"; cfg.avanco = false; var b2 = bloco("operacao", "atracados", {sem_prod:1, curta:1});
    if(ehServico(s.rec.operacao)){ b2.secs.forEach(function(sc){ sc.c = sc.c.filter(function(f){ return f[0] !== "ton_movimentada" && f[2].t !== "painel"; }); }); b2.secs = b2.secs.filter(function(sc){ return sc.c.length; }); }
    else {
      b2.info = '<button type="button" class="lk" data-ver-op>Ver pesagens e lotes desta embarcação</button>';
      cfg.aposAbrir = function(d){ var bv = d.querySelector("[data-ver-op]"); if(bv) bv.onclick = function(){ if(confirm("Sair sem salvar o que foi preenchido aqui?")){ d.close(); SIS.descarga(s.navio); } }; };
    }
    cfg.blocos = [b2]; cfg.acoes = [{rot:"Salvar operação", sit:"atracados", pri:1, toast:"Operação atualizada."}];
  }
  if(tipo !== "operacao"){
    var fb = blocoFaltantes(s, cfg.para);
    if(fb){ cfg.blocos.unshift(fb); cfg.preValidar = cfg.para; }
  }
  abrirForm(cfg);
}
function destinosVoltar(s){
  var k = sitKey(s);
  if(EDIT.admin) return SITS.filter(function(x){ return ORDEM[x[0]] < ORDEM[k]; });
  if(k === "previstos" && tem("previsao")) return SITS.filter(function(x){ return x[0] === "rascunhos"; });
  return [];
}
function voltar(s){
  var op = destinosVoltar(s); if(!op.length) return;
  var d = dlg('<h2>Voltar etapa</h2><p>'+nomeNegrito(s)+' está em <b>'+esc(rotSit(sitKey(s)))+'</b>. Os dados já preenchidos ficam guardados.</p><div class="fg one"><label class="w"><span>Voltar para</span><select id="vsel">'+op.map(function(x){ return '<option value="'+x[0]+'">'+esc(x[2])+'</option>'; }).join("")+'</select></label></div><p class="nota" id="vnota"></p><div class="msg" id="vmsg"></div><div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn pri" id="vgo" type="button">Voltar etapa</button></div>');
  function nota(){ var v = E("vsel").value; E("vnota").textContent = v === "rascunhos" ? "Deixa de aparecer para o público no MEP." : ""; }
  E("vsel").onchange = nota; nota();
  E("vgo").onclick = function(){
    var sit = SITS.filter(function(x){ return x[0] === E("vsel").value; })[0];
    E("vgo").disabled = true; say("vmsg", "Salvando…");
    post({acao:"salvar", registro:{id:s.id, situacao:sit[1], versao:s.rec.atualizado_em}}).then(function(){ d.close(); state.tab = sit[0]; toast("Voltou para a etapa " + rotSit(sit[0]) + "."); refresh(); },
      function(e){ E("vgo").disabled = false; say("vmsg", e.message, true); });
  };
}
function openHist(s){
  dlg('<h2>Histórico</h2><p><b>'+esc(s.navio)+'</b></p><div id="hl" class="hist">Carregando…</div><div class="btns"><button class="btn" data-x type="button">Fechar</button></div>');
  post({acao:"historico", id:s.id}).then(function(j){
    (function ver(){
      var r = recorte("historico", j.itens, s.id, ver);
      E("hl").innerHTML = j.itens.length ? r.ver.map(function(i){ return '<div class="hi"><b>'+esc(i.em)+'</b> · '+esc(i.usuario)+' · '+esc(i.acao)+(i.resumo ? '<br><span>'+esc(i.resumo)+'</span>' : "")+'</div>'; }).join("") + r.mais : "Nenhum registro ainda.";
    })();
  }, function(e){ E("hl").textContent = e.message; });
}
/* ---- Paralisações (Etapa 4): cada parada da operação, com motivo e duração; ficam na aba PARALISACOES ---- */
function duraTxt(m){ if(m === "" || m == null) return "em andamento"; m = +m; var h = Math.floor(m / 60), r = m % 60; return h ? h + " h" + (r ? " " + r + " min" : "") : r + " min"; }
function openParal(s){
  var d = dlg('<h2>Paralisações</h2><p><b>'+esc(s.navio)+'</b> · cada parada da operação, com motivo e duração (opcional)</p><div id="pl" class="pl">Carregando…</div><div class="pl-f" id="plf"></div><div class="msg" id="plmsg"></div><div class="btns"><button class="btn" data-x type="button">Fechar</button></div>', true);
  var motivos = [], itens = [], edit = null;
  function lista(){
    var tot = 0; itens.forEach(function(i){ if(i.duracao !== "") tot += +i.duracao; });
    var r = recorte("paralisacoes", itens, s.id, lista);
    E("pl").innerHTML = itens.length ? r.ver.map(function(i){ return '<div class="pi"><div><b>'+esc(i.motivo)+'</b> · '+esc(duraTxt(i.duracao))+'<br><span>'+esc(i.inicio)+(i.fim ? " até "+esc(i.fim) : " · sem hora de fim")+(i.obs ? " · "+esc(i.obs) : "")+'</span></div><div class="pa"><button class="btn" type="button" data-pe="'+esc(i.id)+'">Editar</button><button class="btn dng" type="button" data-pd="'+esc(i.id)+'">Excluir</button></div></div>'; }).join("") + r.mais + '<div class="pt">Total parado: <b>'+esc(duraTxt(tot))+'</b></div>' : "Nenhuma paralisação registrada.";
  }
  function form(x){
    edit = x || null; x = x || {};
    var ops = '<option value="">Escolha o motivo</option>' + motivos.map(function(m){ return '<option'+(m === x.motivo ? " selected" : "")+'>'+esc(m)+'</option>'; }).join("");
    E("plf").innerHTML = '<h3>'+(edit ? "Editar paralisação" : "Nova paralisação")+'</h3><div class="fg"><label><span>Motivo</span><select id="pl_m">'+ops+'</select></label>' +
      '<label><span>Início</span><div class="inl"><input type="datetime-local" id="pl_i" value="'+esc(dtIn(x.inicio))+'"><button type="button" class="agora" data-pa="pl_i">Agora</button></div></label>' +
      '<label><span>Fim (deixe vazio se ainda parada)</span><div class="inl"><input type="datetime-local" id="pl_f" value="'+esc(dtIn(x.fim))+'"><button type="button" class="agora" data-pa="pl_f">Agora</button></div></label>' +
      '<label class="w"><span>Observações</span><input id="pl_o" maxlength="300" value="'+esc(x.obs || "")+'"></label></div><div class="btns">'+(edit ? '<button class="btn" id="pl_c" type="button">Cancelar edição</button>' : "")+'<button class="btn pri" id="pl_s" type="button">'+(edit ? "Salvar alteração" : "Registrar paralisação")+'</button></div>';
    if(E("pl_c")) E("pl_c").onclick = function(){ form(null); };
    E("pl_s").onclick = function(){
      E("pl_s").disabled = true; say("plmsg", "Salvando…");
      post({acao:"paral_salvar", id:edit ? edit.id : "", embarcacao_id:s.id, motivo:E("pl_m").value, inicio:dtOut(E("pl_i").value), fim:dtOut(E("pl_f").value), obs:E("pl_o").value}).then(function(){ say("plmsg", ""); toast("Paralisação salva."); carregar(); }, function(e){ E("pl_s").disabled = false; say("plmsg", e.message, true); });
    };
  }
  function carregar(){
    post({acao:"paral_lista", id:s.id}).then(function(j){ motivos = j.motivos || []; itens = j.itens || []; lista(); form(null); }, function(e){ E("pl").textContent = e.message; });
  }
  d.addEventListener("click", function(e){
    var a = e.target.closest("[data-pa]"); if(a){ E(a.getAttribute("data-pa")).value = agoraDt(); return; }
    var pe = e.target.closest("[data-pe]"); if(pe){ var x = itens.filter(function(i){ return i.id === pe.getAttribute("data-pe"); })[0]; if(x) form(x); return; }
    var pd = e.target.closest("[data-pd]"); if(pd && confirm("Excluir esta paralisação?")){ post({acao:"paral_excluir", id:pd.getAttribute("data-pd")}).then(function(){ toast("Paralisação excluída."); carregar(); }, function(er){ say("plmsg", er.message, true); }); }
  });
  carregar();
}
function askDel(s){
  var rasc = sitKey(s) === "rascunhos";
  var d = dlg('<h2>'+(rasc ? "Descartar rascunho?" : "Excluir embarcação?")+'</h2><p><b>'+esc(s.navio)+'</b> será removida do banco. Não dá para desfazer.'+(rasc ? "" : ' (Para só encerrar, registre a desatracação.)')+'</p><div class="msg" id="dmsg"></div><div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn dng" id="dgo" type="button">'+(rasc ? "Descartar" : "Excluir")+'</button></div>');
  E("dgo").onclick = function(){
    E("dgo").disabled = true; say("dmsg", "Excluindo…");
    post({acao:"excluir", id:s.id, versao:s.rec.atualizado_em, navio:s.navio})
      .then(function(){ d.close(); toast(rasc ? "Rascunho descartado." : "Embarcação excluída."); refresh(); }, function(e){ E("dgo").disabled = false; say("dmsg", e.message, true); });
  };
}
/* botão de olho da senha no login: só troca o estado (o desenho muda pelo CSS) */
function verSenha(sim){ var b = $("gt-ver"); b.setAttribute("aria-pressed", String(sim)); b.setAttribute("aria-label", sim ? "Ocultar a senha" : "Mostrar a senha"); }
function openAviso(){
  var d = dlg('<h2>Comunicado Importante</h2><textarea id="atx" aria-label="Comunicado Importante">'+esc(AVISO)+'</textarea><div class="msg" id="amsg"></div><div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn pri" id="ago" type="button">Salvar comunicado</button></div>');
  E("ago").onclick = function(){
    E("ago").disabled = true; say("amsg", "Salvando…");
    post({acao:"aviso", texto:E("atx").value}).then(function(){ d.close(); toast("Comunicado Importante atualizado."); refresh(); },
      function(e){ E("ago").disabled = false; say("amsg", e.message, true); });
  };
}

window.addEventListener("load", function(){
  if(!CONFIG.api) return;
  E("btn-login").hidden = false;
  E("btn-login").onclick = function(){ if(window.SIS) SIS.doLineup(); if(window.GATE) GATE.abrir(); else openLogin(); };
  E("panel").addEventListener("click", function(e){
    var b = e.target.closest("[data-act]"); if(!b) return;
    var s = findItem(b.getAttribute("data-id")); if(!s) return;
    var a = b.getAttribute("data-act");
    if(a === "editar") editar(s, {preValidar:sitKey(s) === "rascunhos" ? "previstos" : ""});
    else if(a === "excluir") askDel(s);
    else if(a === "duplicar") duplicar(s);
    else if(a === "paral") openParal(s);
    else if(a === "descarga") SIS.descarga(s.navio || (s.rec && s.rec.navio));
    else if(a === "ficha-atracacao" || a === "ficha-desatracacao") abrirFicha(s, a === "ficha-desatracacao" ? "desatracacao" : "atracacao");
    else avancar(s, a);
  });
  var tk; try{ tk = sessionStorage.getItem("lu_t_"+PORTO.id); }catch(x){}
  if(tk){ EDIT.token = tk; post({acao:"sessao"}).then(function(j){ entrou(j); }, function(){ EDIT.token = ""; try{ sessionStorage.removeItem("lu_t_"+PORTO.id); }catch(x){} if(window.GATE) GATE.livre(); }); }
});
;

/* ################################ login.js ################################ */
/* Tela de login: entra com usuário e senha. Usa post/entrou/EDIT de edit.js. */
var GATE = (function(){
  var $ = function(i){ return document.getElementById(i); }, g = $("gate"), card = $("gt-card"), ocupado = false, tFecha = 0;
  function ligado(){ return !!PORTO.api; }
  function msg(t, ruim){ var m = $("gt-msg"); m.textContent = t || ""; m.className = "gt-msg" + (ruim ? " bad" : ""); }
  function travar(sim){ ocupado = sim; $("gt-go").textContent = sim && ligado() ? "Entrando…" : "Entrar"; ["gt-u", "gt-p", "gt-go"].forEach(function(i){ $(i).disabled = sim || !ligado(); }); }
  function marca(){   /* o atalho leva ao line-up público do porto (o sistema atende só o Porto do Recife) */
    var lk = $("gt-lineup"); if(!lk) return;
    lk.href = location.pathname + "?porto=" + PORTO.slug + "&publico=1"; lk.textContent = "Lineup público";
  }
  function pintar(){
    marca();
    if(!ligado()){ msg("O " + PORTO.nome + " ainda não foi conectado ao sistema. Peça ao administrador para concluir a instalação.", true); travar(false); }
    else if(!ocupado) msg("");
    travar(ocupado);
  }
  function abrir(){ clearTimeout(tFecha); ocupado = false; $("gt-p").type = "password"; verSenha(false); g.classList.remove("sai"); g.hidden = false; document.body.classList.add("gate-on"); $("gt-p").value = ""; ocupado = false; pintar(); setTimeout(function(){ try{ $("gt-u").focus(); }catch(e){} }, 30); }
  function fechar(rapido){
    $("gt-p").value = ""; msg("");
    clearTimeout(tFecha);
    if(rapido === true){ g.hidden = true; document.body.classList.remove("gate-on"); return; }
    g.classList.add("sai");                                   /* some devagar e só então mostra a página */
    tFecha = setTimeout(function(){ g.hidden = true; g.classList.remove("sai"); document.body.classList.remove("gate-on"); }, 460);
  }
  function erro(){   /* o cartão balança quando o login falha */
    var reduz = false; try{ reduz = matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){}
    if(reduz || !card.animate) return;
    card.animate([{transform: "translateX(0)"}, {transform: "translateX(-7px)"}, {transform: "translateX(7px)"}, {transform: "translateX(-4px)"}, {transform: "translateX(3px)"}, {transform: "translateX(0)"}], {duration: 420, easing: "cubic-bezier(.36,.07,.19,.97)"});
  }
  function aviso(t){ msg(t, false); }
  function livre(){ ocupado = false; pintar(); }
  function entrar(){
    if(ocupado) return;
    var u = $("gt-u").value.trim(), pw = $("gt-p").value;
    if(!u || !pw){ msg("Escreva o usuário e a senha.", true); return; }
    travar(true); msg(""); EDIT.token = "";
    post({acao: "login", usuario: u, senha: pw}).then(function(j){
      if(!portoConfere(j)){ ocupado = false; pintar(); msg(MSG_PORTO, true); erro(); return; }
      ocupado = false; entrou(j); toast("Olá, " + j.nome + "!");
    }, function(e){ ocupado = false; pintar(); msg(e.message, true); erro(); $("gt-p").value = ""; $("gt-p").focus(); });
  }
  $("gt-go").onclick = entrar;
  $("gt-u").onkeydown = $("gt-p").onkeydown = function(e){ if(e.key === "Enter") entrar(); };
  $("gt-ver").onclick = function(){ var p = $("gt-p"), ver = p.type === "password"; p.type = ver ? "text" : "password"; verSenha(ver); };

  /* estado inicial */
  var publico = false, temToken = false;
  try{ publico = ligado() && /[?&]publico=1/.test(location.search); }catch(e){}
  try{ temToken = !!sessionStorage.getItem("lu_t_" + PORTO.id); }catch(e){}
    if(publico && !temToken) fechar(true);
  else{ marca(); if(temToken && ligado()){ ocupado = true; pintar(); msg("Verificando a sessão…"); } else pintar(); }
  return {nomes: marca, abrir: abrir, fechar: fechar, livre: livre, aviso: aviso};
})();
;

/* ################################ config.js ################################ */
/* Configurações gerais do porto: nome, logotipo, endereço, contatos, responsável, berços e line-up público.
   Os dados ficam na aba CONFIG da planilha de cada porto (ver Code.gs) e chegam em j.cfg a cada leitura.
   Aqui eles são aplicados sobre os valores de js/portos-config.js; a última versão fica guardada no aparelho para a página abrir já certa. */
var CFG_ASSINA = "", CFG_ATUAL = {publico: true}, CFG_LOGO_PADRAO = PORTO.logoPadrao || "assets/logo/logo.png";
function cfgEsc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }

function cfgNoPorto(c){   /* o que veio da planilha vale mais que o padrão do arquivo; campo apagado na planilha fica vazio */
  if(!c) return;
  CFG_ATUAL = c;
  if(c.nome){ PORTO.nome = c.nome; try{ localStorage.setItem("dp_nome_" + PORTO.id, c.nome); }catch(e){} }
  ["endereco", "telefones", "setor", "emails", "peso_min", "peso_max", "bal_ent_auto", "bal_sai_auto"].forEach(function(k){ if(k in c) PORTO[k] = c[k]; });
  if(c.resp) PORTO.responsavel = c.resp;
  var cr = c.cores || PORTO.cores || null;   /* cores escolhidas pelo administrador; sem elas, as do arquivo ou o azul original */
  CORES.aplicar(cr && cr.principal, cr && cr.destaque);
  if(typeof CONFIG !== "undefined"){
    CONFIG.endereco = PORTO.endereco; CONFIG.telefones = PORTO.telefones; CONFIG.setor = PORTO.setor; CONFIG.emails = PORTO.emails; CONFIG.responsavel = PORTO.responsavel;
  }
}
/* Marca d'água do fundo: vira uma máscara do logo do porto; a cor vem do tema (css/visual.css) */
var MARCA_SRC = "", MARCA_IMG = null, MARCA_TAM = "", MARCA_T = 0;
function cfgMarca(src){
  if(!src || src === MARCA_SRC) return;
  MARCA_SRC = src;
  var img = new Image();
  img.onload = function(){
    if(MARCA_SRC !== src) return;   /* já trocou de logo */
    MARCA_IMG = img; MARCA_TAM = ""; cfgMarcaDesenha();
  };
  img.src = src;
}
/* gera a máscara no tamanho exato da tela. O logo guardado é pequeno (até 640 px), então não basta esticar: cada ponto da tela é
   recalculado a partir do original (curva bicúbica) e a borda volta a ter 1 px, lisa em qualquer ampliação */
function cfgMarcaDesenha(){
  var img = MARCA_IMG; if(!img) return;
  try{
    var dpr = window.devicePixelRatio || 1, lim = Math.min(1, 2560 / (Math.max(innerWidth, innerHeight) * dpr));
    var W = Math.round(innerWidth * dpr * lim), H = Math.round(innerHeight * dpr * lim);
    if(!W || !H || MARCA_TAM === W + "x" + H) return;
    var o = cfgMarcaCampo(img), a = o.a, lo = o.lo, hi = o.hi, sw = o.w, sh = o.h;
    var k = Math.max(W / o.bw, H / o.bh);   /* cobre a tela, centralizado; a margem vazia do arquivo não conta */
    var x0 = o.bx + o.bw / 2 - W / k / 2, y0 = o.by + o.bh / 2 - H / k / 2;
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var g = c.getContext("2d"), px = g.createImageData(W, H), d = px.data;
    function eixo(n, ini, max){   /* para cada coluna (ou linha) da tela: os 4 pontos do original, seus pesos e a fração */
      var p = new Int32Array(n * 4), q = new Float32Array(n * 4), fr = new Float32Array(n);
      for(var i = 0; i < n; i++){
        var u = ini + (i + .5) / k - .5, b = Math.floor(u), t = u - b, t2 = t * t, t3 = t2 * t;
        var peso = [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2];
        for(var j = 0; j < 4; j++){ p[i * 4 + j] = Math.max(0, Math.min(max - 1, b - 1 + j)); q[i * 4 + j] = peso[j]; }
        fr[i] = t;
      }
      return {p: p, q: q, t: fr};
    }
    var X = eixo(W, x0, sw), Y = eixo(H, y0, sh);
    for(var y = 0; y < H; y++){
      var yi = y * 4, l1 = Y.p[yi + 1] * sw, l2 = Y.p[yi + 2] * sw, ty = Y.t[y];
      for(var x = 0; x < W; x++){
        var xi = x * 4, v = 0;
        for(var j = 0; j < 4; j++){
          var l = Y.p[yi + j] * sw;
          v += Y.q[yi + j] * (a[l + X.p[xi]] * X.q[xi] + a[l + X.p[xi+1]] * X.q[xi+1] + a[l + X.p[xi+2]] * X.q[xi+2] + a[l + X.p[xi+3]] * X.q[xi+3]);
        }
        var p1 = X.p[xi + 1], p2 = X.p[xi + 2], tx = X.t[x];
        var mn = (lo[l1+p1] * (1-tx) + lo[l1+p2] * tx) * (1-ty) + (lo[l2+p1] * (1-tx) + lo[l2+p2] * tx) * ty;
        var mx = (hi[l1+p1] * (1-tx) + hi[l1+p2] * tx) * (1-ty) + (hi[l2+p1] * (1-tx) + hi[l2+p2] * tx) * ty;
        var dif = mx - mn;
        if(dif > 24) v = mn + dif * Math.max(0, Math.min(1, ((v - mn) / dif - .5) * Math.max(1, k * .9) + .5));   /* borda: firma em ~1 px */
        var i = (y * W + x) * 4; d[i] = d[i+1] = d[i+2] = 255; d[i+3] = v;
      }
    }
    g.putImageData(px, 0, 0);
    var h = document.documentElement;
    h.style.setProperty("--marca", "url(" + c.toDataURL() + ")");
    h.classList.add("tem-marca");
    MARCA_TAM = W + "x" + H;
  }catch(e){}   /* sem marca d'água: fica o fundo escuro de sempre */
}
/* do logo original: a transparência da marca, o menor/maior valor em volta de cada ponto e o retângulo onde há desenho */
function cfgMarcaCampo(img){
  var iw = img.naturalWidth || 800, ih = img.naturalHeight || 800, red = Math.min(1, 1400 / Math.max(iw, ih));
  var w = Math.round(iw * red), h = Math.round(ih * red), n = w * h, i;
  var c = document.createElement("canvas"); c.width = w; c.height = h;
  var g = c.getContext("2d"); g.drawImage(img, 0, 0, w, h);
  var d = g.getImageData(0, 0, w, h).data;
  function lum(i){ return (d[i] * .3 + d[i+1] * .59 + d[i+2] * .11) / 255; }
  var fundoClaro = [0, (w-1) * 4, (h-1) * w * 4, (n - 1) * 4].every(function(i){ return d[i+3] > 240 && lum(i) > .9; });   /* logo com fundo branco (JPG): o branco some */
  var bruto = new Float32Array(n), a = new Float32Array(n);
  for(i = 0; i < n; i++){ var l = lum(i * 4); bruto[i] = d[i*4+3] * (fundoClaro ? Math.min(1, (1 - l) * 1.7) : .38 + .62 * l * l); }
  function vizinhos(de, r, inicio, junta, fim){   /* percorre a janela em volta de cada ponto: primeiro na horizontal, depois na vertical */
    function passa(e, dx){
      var s = new Float32Array(n);
      for(var y = 0; y < h; y++) for(var x = 0; x < w; x++){
        var v = inicio;
        for(var j = -r; j <= r; j++){
          var xx = dx ? Math.max(0, Math.min(w - 1, x + j)) : x, yy = dx ? y : Math.max(0, Math.min(h - 1, y + j));
          v = junta(v, e[yy * w + xx], j);
        }
        s[y * w + x] = fim(v);
      }
      return s;
    }
    return passa(passa(de, 1), 0);
  }
  a = vizinhos(bruto, 1, 0, function(s, v, j){ return s + v * (j ? 1 : 2); }, function(s){ return s / 4; });   /* 1-2-1: tira degraus e ruído do arquivo */
  var lo = vizinhos(a, 2, 255, Math.min, Number), hi = vizinhos(a, 2, 0, Math.max, Number);
  var x1 = w, y1 = h, x2 = -1, y2 = -1;
  for(var y = 0; y < h; y++) for(var x = 0; x < w; x++) if(bruto[y * w + x] > 20){ if(x < x1) x1 = x; if(x > x2) x2 = x; if(y < y1) y1 = y; if(y > y2) y2 = y; }
  if(x2 < 0){ x1 = y1 = 0; x2 = w - 1; y2 = h - 1; }
  return {a: a, lo: lo, hi: hi, w: w, h: h, bx: x1, by: y1, bw: x2 - x1 + 1, bh: y2 - y1 + 1};
}
window.addEventListener("resize", function(){ clearTimeout(MARCA_T); MARCA_T = setTimeout(cfgMarcaDesenha, 250); });
function cfgLogoPor(src){
  PORTO.logo = src;
  cfgMarca(src);
  Array.prototype.forEach.call(document.querySelectorAll('img[data-logo], img[src*="assets/logo/logo.png"]'), function(im){ im.setAttribute("data-logo", ""); im.removeAttribute("data-logo-pend"); im.src = src; });
  var ic = document.querySelector('link[rel="icon"]'); if(ic) ic.href = src;
}
var CFG_LOGO_DOCK = "assets/logo/logo.png";   /* logo do DockPort: só entra se o porto não tiver logo nenhum (nem enviado em Configurações, nem logoPadrao próprio) */
function cfgLogo(v){   /* a imagem só é baixada quando a versão muda; depois vem do aparelho */
  var ch = "dp_logo_" + PORTO.id;
  if(!v){ try{ localStorage.removeItem(ch); }catch(e){} cfgLogoPor(CFG_LOGO_PADRAO); return; }
  var c = null; try{ c = JSON.parse(localStorage.getItem(ch) || "null"); }catch(e){}
  if(c && c.v === v && c.data){ cfgLogoPor(c.data); return; }
  if(!PORTO.api) return;
  fetch(PORTO.api + (PORTO.api.indexOf("?") < 0 ? "?" : "&") + "acao=logo", {cache: "no-store"}).then(function(r){ return r.json(); }).then(function(j){
    if(j && j.ok && j.data){ try{ localStorage.setItem(ch, JSON.stringify({v: j.v, data: j.data})); }catch(e){} cfgLogoPor(j.data); }
  }).catch(function(){});
}
function cfgAplicar(c, desativado){   /* chamado a cada leitura do servidor */
  if(c){
    var ass = JSON.stringify(c);
    if(ass !== CFG_ASSINA){
      CFG_ASSINA = ass; cfgNoPorto(c);
      try{ localStorage.setItem("dp_cfg_" + PORTO.id, ass); }catch(e){}
      if(typeof PORTO_TEXTOS === "function") PORTO_TEXTOS();
      if(window.GATE) GATE.nomes();   /* o login mostra o nome e o link novos */
      cfgLogo(c.logo_v);
      if(typeof renderSheetPorto === "function") renderSheetPorto();
      if(typeof renderRodape === "function") renderRodape();
      if(typeof renderAll === "function") renderAll();
    }
  }
  var g = document.getElementById("gate");
  if(desativado && !EDIT.on && window.GATE && g && g.hidden){ GATE.abrir(); GATE.aviso("O line-up público deste porto está desativado. Entre com seu usuário e senha."); }
}
(function(){   /* ao abrir: usa a última configuração guardada, sem esperar o servidor */
  if(PORTO.cores) CORES.aplicar(PORTO.cores.principal, PORTO.cores.destaque);
  /* logo do porto já na abertura, sem passar pelo do DockPort: 1) o último guardado neste aparelho; 2) o logoPadrao próprio do porto;
     3) o enviado em Configurações, buscado agora mesmo (sem esperar a leitura do line-up); 4) só se nada existir, o do DockPort */
  (function(){
    var guardado = null; try{ guardado = JSON.parse(localStorage.getItem("dp_logo_" + PORTO.id) || "null"); }catch(e){}
    function reserva(){ if(document.querySelector("img[data-logo-pend]")) cfgLogoPor(CFG_LOGO_PADRAO); }
    if(guardado && guardado.data) cfgLogoPor(guardado.data);
    else if(CFG_LOGO_PADRAO !== CFG_LOGO_DOCK) cfgLogoPor(CFG_LOGO_PADRAO);
    else if(PORTO.api){
      fetch(PORTO.api + (PORTO.api.indexOf("?") < 0 ? "?" : "&") + "acao=logo", {cache: "no-store"}).then(function(r){ return r.json(); }).then(function(j){
        if(j && j.ok && j.data){ try{ localStorage.setItem("dp_logo_" + PORTO.id, JSON.stringify({v: j.v, data: j.data})); }catch(e){} cfgLogoPor(j.data); }
        else reserva();
      }).catch(reserva);
      setTimeout(reserva, 7000);   /* rede lenta: não deixa o cabeçalho sem logo */
    } else reserva();
  })();
  var t = null; try{ t = localStorage.getItem("dp_cfg_" + PORTO.id); }catch(e){}
  if(!t) return;
  try{ var c = JSON.parse(t); CFG_ASSINA = t; cfgNoPorto(c); if(typeof PORTO_TEXTOS === "function") PORTO_TEXTOS(); if(window.GATE) GATE.nomes(); cfgLogo(c.logo_v); }catch(e){}
})();

/* Imagem escolhida -> reduzida (até 320 px) e convertida no navegador, para caber na planilha */
function cfgImagem(file){
  return new Promise(function(ok, ruim){
    if(!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) return ruim(new Error("Use uma imagem PNG, JPG ou WebP."));
    var fr = new FileReader(); fr.onerror = function(){ ruim(new Error("Não consegui ler esta imagem.")); };
    fr.onload = function(){
      var im = new Image(); im.onerror = function(){ ruim(new Error("Esta imagem não pôde ser aberta.")); };
      im.onload = function(){
        var lado = 640, res = null;
        for(var t = 0; t < 7 && !res; t++){
          var k = Math.min(1, lado / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
          var cv = document.createElement("canvas"); cv.width = w; cv.height = h; var cx = cv.getContext("2d"); cx.imageSmoothingQuality = "high"; cx.drawImage(im, 0, 0, w, h);
          var d = cv.toDataURL("image/png");
          if(d.length > 140000){ var wp = cv.toDataURL("image/webp", 0.9); if(/^data:image\/webp/.test(wp) && wp.length < d.length) d = wp; }
          if(d.length <= 140000) res = d; else lado = Math.round(lado * 0.75);
        }
        res ? ok(res) : ruim(new Error("Esta imagem é complexa demais. Use um logotipo mais simples."));
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

function openConfig(parte, aba){   /* "dados" (do porto), "sistema" ou "balanca"; o restante fica oculta, mas vai junto ao salvar, sem mudar */
  var bal = parte === "balanca", sis = parte === "sistema" || bal;   /* "balanca" (antigo) abre Configurações do sistema na aba Balança */
  if(!(typeof EDIT !== "undefined" && EDIT.on && EDIT.admin)) return;
  var R = PORTO.responsavel || {}, novoLogo = null, tirarLogo = false;
  function campo(k, rot, val, extra, larg){ return '<label' + (larg ? ' class="w"' : '') + '><span>' + rot + '</span><input data-k="' + k + '" autocomplete="off" ' + (extra || "") + ' value="' + cfgEsc(val) + '"></label>'; }
  var abaIni = aba || (bal ? "balanca" : "aparencia");
  var ABAS = [["aparencia", "Aparência"], ["acesso", "Acesso"], ["balanca", "Balança"], ["permissoes", "Permissões"]];
  function pn(id, conteudo){ var vis = sis ? id === abaIni : id === "dados"; return '<section class="cf-pn" data-pn="' + id + '"' + (vis ? "" : " hidden") + '>' + conteudo + '</section>'; }
  var abas = sis ? '<div class="cf-abas" role="tablist" aria-label="Assuntos">' + ABAS.map(function(a){ return '<button type="button" role="tab" class="pg-b cf-aba' + (a[0] === abaIni ? " on" : "") + '" data-aba="' + a[0] + '" aria-selected="' + (a[0] === abaIni ? "true" : "false") + '">' + a[1] + '</button>'; }).join("") + '</div>' : "";
  var d = dlg('<div class="cf pg cf-pg"><header class="pg-topo"><h2>' + (sis ? 'Configurações do sistema' : 'Dados e informações do porto') + '</h2></header>' + abas +
    pn("dados", '<div class="cf-card"><h3 class="cf-sec">Logotipo</h3>' + '<div class="cf-logo"><img id="cf-img" alt="Logotipo do porto" src="' + cfgEsc(PORTO.logo || CFG_LOGO_PADRAO) + '"><div><b>Logotipo</b><small>PNG, JPG ou WebP. A imagem é reduzida automaticamente.</small>' +
    '<div class="btns"><button class="btn" id="cf-esc" type="button">Escolher imagem</button><button class="btn ghost" id="cf-rem" type="button">Usar o logotipo padrão</button></div>' +
    '<input type="file" id="cf-file" accept="image/png,image/jpeg,image/webp" hidden></div></div>' + '</div>' +
      '<div class="cf-card"><h3 class="cf-sec">Identificação</h3>' + '<div class="fg">' + campo("nome", "Nome do porto *", PORTO.nome, 'maxlength="60"', true) +
      campo("endereco", "Endereço", PORTO.endereco || "", 'maxlength="200"', true) +
      campo("telefones", "Telefone", PORTO.telefones || "", 'maxlength="120" inputmode="tel"') +
      campo("emails", "E-mail", PORTO.emails || "", 'maxlength="160" inputmode="email" autocapitalize="none" spellcheck="false"') +
      campo("setor", "Setor", PORTO.setor || "", 'maxlength="120"', true) + '</div>' +
    '</div><div class="cf-card"><h3 class="cf-sec">Coordenador responsável</h3>' +
    '<div class="fg">' + campo("resp_nome", "Nome", R.nome || "", 'maxlength="80"') + campo("resp_cargo", "Cargo", R.cargo || "", 'maxlength="80"') +
      campo("resp_email", "E-mail", R.email || "", 'maxlength="120" inputmode="email" autocapitalize="none" spellcheck="false"') + campo("resp_telefone", "Telefone", R.telefone || "", 'maxlength="40" inputmode="tel"') + '</div>' + '</div>') +
    pn("aparencia", '<div class="cf-card"><h3 class="cf-sec">Cores do sistema</h3>' + '' +
    '<div class="cf-pal" id="cf-pal" role="group" aria-label="Paletas prontas">' + CORES.PRESETS.map(function(q, i){ return '<button type="button" class="cf-pre" data-pre="' + i + '" aria-pressed="false"><i style="background:' + q.p + '"></i><i style="background:' + q.d + '"></i><span>' + cfgEsc(q.nome) + '</span></button>'; }).join("") + '</div>' +
    '<div class="cf-cores">' +
      '<label class="cf-cor"><span>Cor principal</span><span class="cf-cor-in"><input type="color" id="cf-cp" aria-label="Escolher a cor principal"><input type="text" id="cf-hp" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-label="Código da cor principal"></span></label>' +
      '<label class="cf-cor"><span>Cor de destaque</span><span class="cf-cor-in"><input type="color" id="cf-cd" aria-label="Escolher a cor de destaque"><input type="text" id="cf-hd" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-label="Código da cor de destaque"></span></label>' +
    '</div>' +
    '<div class="cf-av" id="cf-av" role="status"></div>' +
    '<div class="btns cf-rest"><button class="btn ghost" id="cf-padrao" type="button">Restaurar as cores padrão</button></div>' + '</div>') +
    pn("acesso", '<div class="cf-card"><h3 class="cf-sec">Acesso público</h3>' +
      '<label class="chk"><input type="checkbox" id="cf-pub"' + (CFG_ATUAL.publico === false ? "" : " checked") + '><span><b>Permitir a consulta pública do line-up</b> — quem tem o link vê as embarcações sem entrar com usuário e senha</span></label></div>') +
    pn("balanca", '<div class="cf-card"><h3 class="cf-sec">Balança e Portão Principal</h3>' +
      '<label class="chk"><input type="checkbox" id="cf-bent"' + (CFG_ATUAL.bal_ent_auto === false ? "" : " checked") + '><span><b>Guarda não controla a entrada pelo sistema</b> — vale a autorização impressa; a entrada é registrada sozinha na 1ª pesagem. Desmarque quando a Guarda Portuária passar a registrar as entradas: surge a etapa “Aguardando entrada” e a Balança só pesa depois dela.</span></label>' +
      '<label class="chk"><input type="checkbox" id="cf-bsai"' + (CFG_ATUAL.bal_sai_auto === false ? "" : " checked") + '><span><b>Autorizar e registrar a saída ao pesar a saída</b> — a 2ª pesagem (ou a saída vazia) já libera e registra a saída. Desmarcado, o veículo depende do Portão Principal.</span></label>' +
      '</div>' +
      '<div class="cf-card"><h3 class="cf-sec">Faixa de peso</h3><div class="fg">' + campo("peso_min", "Peso mínimo", PORTO.peso_min || "", 'inputmode="numeric"') + campo("peso_max", "Peso máximo", PORTO.peso_max || "", 'inputmode="numeric"') + '</div></div>' +
      '<div class="cf-card"><h3 class="cf-sec">Balanças e leitura automática</h3><div id="cf-bal"></div></div>') +
    pn("permissoes", '<div class="cf-card cf-breve"><h3 class="cf-sec">Permissões dos usuários</h3><p class="cf-breve-tag">Em breve</p></div>') +
    '<div class="msg" id="cfmsg"></div>' +
    '<div class="btns"><button class="btn" data-x type="button">Cancelar</button><button class="btn pri" id="cf-ok" type="button">Salvar configurações</button></div></div>', true);
  var balCfg = null;
  function balLiga(){ if(balCfg || !window.BALAUTO) return; var h = d.querySelector("#cf-bal"); if(h) balCfg = BALAUTO.configurar(h); }
  function vaiAba(k){
    Array.prototype.forEach.call(d.querySelectorAll(".cf-pn"), function(x){ x.hidden = x.getAttribute("data-pn") !== k; });
    Array.prototype.forEach.call(d.querySelectorAll(".cf-aba"), function(b){ var at = b.getAttribute("data-aba") === k; b.setAttribute("aria-selected", at ? "true" : "false"); b.classList.toggle("on", at); });
    if(k === "balanca") balLiga();
  }
  var tb = d.querySelector(".cf-abas"); if(tb) tb.onclick = function(e){ var b = e.target.closest("[data-aba]"); if(b) vaiAba(b.getAttribute("data-aba")); };
  d.addEventListener("close", function(){ if(balCfg) balCfg.encerra(); });
  if(sis && abaIni === "balanca") balLiga();
  var img = d.querySelector("#cf-img"), file = d.querySelector("#cf-file");
  d.querySelector("#cf-esc").onclick = function(){ file.click(); };
  file.onchange = function(){
    var f = file.files && file.files[0]; if(!f) return; say("cfmsg", "Preparando a imagem…");
    cfgImagem(f).then(function(url){ novoLogo = url; tirarLogo = false; img.src = url; say("cfmsg", "Logotipo novo escolhido. Ele só vale depois de salvar."); }, function(e){ say("cfmsg", e.message, true); });
    file.value = "";
  };
  d.querySelector("#cf-rem").onclick = function(){ novoLogo = null; tirarLogo = true; img.src = CFG_LOGO_PADRAO; say("cfmsg", "O logotipo padrão volta a valer depois de salvar."); };
  /* cores: prévia ao vivo, paletas prontas e conferência de contraste */
  var padraoPorto = PORTO.cores || CORES.PADRAO, ini = CFG_ATUAL.cores || padraoPorto, corP = ini.principal.toUpperCase(), corD = ini.destaque.toUpperCase();
  var cP = d.querySelector("#cf-cp"), hP = d.querySelector("#cf-hp"), cD = d.querySelector("#cf-cd"), hD = d.querySelector("#cf-hd"), btOk = d.querySelector("#cf-ok"), av = d.querySelector("#cf-av");
  function hexDe(t){ t = String(t || "").trim(); if(t && t.charAt(0) !== "#") t = "#" + t; return CORES.ok(t) ? t.toUpperCase() : null; }
  var ajustou = false;   /* a cor escolhida foi suavizada para caber no visual sóbrio */
  function pintaCores(digitando){
    var bom = CORES.legivel(corP);
    cP.value = corP.toLowerCase(); cD.value = corD.toLowerCase();
    if(digitando !== "p") hP.value = corP; if(digitando !== "d") hD.value = corD;
    Array.prototype.forEach.call(d.querySelectorAll("[data-pre]"), function(b){ var q = CORES.PRESETS[+b.getAttribute("data-pre")]; b.setAttribute("aria-pressed", q.p.toUpperCase() === corP && q.d.toUpperCase() === corD ? "true" : "false"); });
    av.className = "cf-av" + (bom ? (ajustou ? " info" : "") : " bad");
    av.textContent = !bom ? "Esta cor principal é clara demais: o texto branco do cabeçalho e dos botões ficaria difícil de ler. Escolha um tom mais escuro." : (ajustou ? "Ajustamos o tom para manter o visual sóbrio e premium do sistema." : "");
    btOk.disabled = !bom;
  }
  function escolhe(papel, h, digitando){   /* aplica a cor já suavizada */
    var t = CORES.domar(h, papel); ajustou = t !== h.toUpperCase();
    if(papel === "p") corP = t; else corD = t;
    pintaCores(ajustou ? null : digitando);
  }
  cP.oninput = function(){ escolhe("p", cP.value); };
  cD.oninput = function(){ escolhe("d", cD.value); };
  hP.oninput = function(){ var h = hexDe(hP.value); if(h) escolhe("p", h, "p"); };
  hD.oninput = function(){ var h = hexDe(hD.value); if(h) escolhe("d", h, "d"); };
  hP.onblur = hD.onblur = function(){ pintaCores(); };
  d.querySelector("#cf-pal").onclick = function(e){ var b = e.target.closest("[data-pre]"); if(!b) return; var q = CORES.PRESETS[+b.getAttribute("data-pre")]; corP = q.p.toUpperCase(); corD = q.d.toUpperCase(); ajustou = false; pintaCores(); };
  d.querySelector("#cf-padrao").onclick = function(){ corP = padraoPorto.principal.toUpperCase(); corD = padraoPorto.destaque.toUpperCase(); ajustou = false; pintaCores(); say("cfmsg", "As cores padrão voltam a valer depois de salvar."); };
  pintaCores();
  d.querySelector("#cf-ok").onclick = function(){
    var c = {acao: "cfg_salvar", publico: d.querySelector("#cf-pub").checked, bal_ent_auto: d.querySelector("#cf-bent").checked, bal_sai_auto: d.querySelector("#cf-bsai").checked};
    var igual = corP === padraoPorto.principal.toUpperCase() && corD === padraoPorto.destaque.toUpperCase();
    if(!CORES.legivel(corP)){ say("cfmsg", "Escolha uma cor principal mais escura.", true); return; }
    c.cor_principal = igual ? "" : corP; c.cor_destaque = igual ? "" : corD;   /* vazio = volta às cores padrão do porto */
    Array.prototype.forEach.call(d.querySelectorAll("[data-k]"), function(el){ c[el.getAttribute("data-k")] = el.value.trim(); });
    if(!c.nome){ say("cfmsg", "Escreva o nome do porto.", true); return; }
    if(novoLogo) c.logo = novoLogo; else if(tirarLogo) c.logo_remover = true;
    if(balCfg && !balCfg.salva()){ vaiAba("balanca"); say("cfmsg", "Confira os dados das balanças.", true); return; }
    var bt = d.querySelector("#cf-ok"); bt.disabled = true; say("cfmsg", "Salvando…");
    post(c).then(function(j){
      if(novoLogo && j.cfg && j.cfg.logo_v){ try{ localStorage.setItem("dp_logo_" + PORTO.id, JSON.stringify({v: j.cfg.logo_v, data: novoLogo})); }catch(e){} }   /* já usa a imagem enviada, sem baixar de novo */
      d.close(); cfgAplicar(j.cfg);
      if(c.cor_principal && !(j.cfg && j.cfg.cores)) toast("Configurações salvas, mas as cores não foram gravadas: o Apps Script deste porto precisa ser atualizado (ver README).", true);
      else toast("Configurações salvas.");
    },
      function(e){ bt.disabled = false; say("cfmsg", e.message, true); });
  };
}
;

/* ################################ mapa-editor.js ################################ */
/* Editor do mapa do porto (só administrador).
   Mapas (cada um com sua imagem e escala) > TRECHOS DE CAIS (no mapa e no código chamam-se "linhas": a borda desenhada onde os berços ficam em sequência) > BERÇOS do trecho.
   O editor NÃO CADASTRA NADA: cais, trechos, berços (e seus comprimentos) e cabeços vêm de Cadastros > Cais e Cadastros > Berços (j.cad, do servidor).
   Aqui só se desenha: escolher qual trecho cadastrado cada linha representa, traçar a linha, posicionar as divisões dos berços, escala e imagem de fundo.
   Tudo é desenhado em SVG sobre a imagem, em px da imagem (w × h). O resultado é o desenho v2 descrito no topo de js/mapa.js (a linha guarda nome = cais e trecho = trecho cadastrado). */
/* host (opcional): elemento onde o editor é montado, dentro do menu do sistema (sistema.js). Sem host, abre em tela cheia sobre a página.
   cb("salvo" | "cancelar"): avisa o sistema quando o editor fecha. ativo(): diz se a tela do editor ainda é a que está aberta (a pessoa pode ter trocado de tela enquanto carregava). */
function openMapaEditor(host, cb, ativo){
  if(!(typeof EDIT !== "undefined" && EDIT.on && EDIT.admin)) return;
  post({acao: "mapa_ler"}).then(function(j){
    if(typeof ativo === "function" && !ativo()) return;
    mpeAbrir(j.hist || [], host, cb, j.cad || {cais: [], bercos: {}});
  }, function(e){ toast(e.message, true); if(host) host.innerHTML = '<p class="sis-lead">Não foi possível abrir o editor do mapa.</p>'; });
}
function mpeImagem(file){   /* imagem escolhida -> reduzida (até 1600 px de largura) e convertida no navegador, para caber na planilha */
  return new Promise(function(ok, ruim){
    if(!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) return ruim(new Error("Use uma imagem PNG, JPG ou WebP."));
    var fr = new FileReader(); fr.onerror = function(){ ruim(new Error("Não consegui ler esta imagem.")); };
    fr.onload = function(){
      var im = new Image(); im.onerror = function(){ ruim(new Error("Esta imagem não pôde ser aberta.")); };
      im.onload = function(){
        var larguras = [1600, 1300, 1050, 850, 650], res = null, fim = 0;
        for(var t = 0; t < larguras.length && !res; t++){
          var k = Math.min(1, larguras[t] / im.width), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
          var cv = document.createElement("canvas"); cv.width = w; cv.height = h; var cx = cv.getContext("2d");
          var cand = [];
          if(file.type === "image/png") cand.push(function(){ cx.clearRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h); return cv.toDataURL("image/png"); });
          [0.85, 0.72, 0.6].forEach(function(q){ cand.push(function(){ cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h); var d = cv.toDataURL("image/webp", q); return /^data:image\/webp/.test(d) ? d : cv.toDataURL("image/jpeg", q); }); });
          for(var c = 0; c < cand.length && !res; c++){ var d = cand[c](); if(d.length <= 440000){ res = d; fim = [w, h]; } }
        }
        res ? ok({data: res, w: fim[0], h: fim[1]}) : ruim(new Error("Esta imagem é detalhada demais para guardar. Use uma imagem mais simples ou menor."));
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}


function mpeAbrir(hist, host, cb, cad){
  var cp = function(o){ return JSON.parse(JSON.stringify(o)); };
  var CAD = {cais: (cad && cad.cais) || [], bercos: (cad && cad.bercos) || {}};   /* só leitura: o que foi cadastrado */
  function novaLinha(n){ return {id: "l" + n, nome: "", trecho: "", agua: "e", num: "continua", cais: [], bercos: [], cortes: []}; }   /* linha vazia: ainda sem trecho cadastrado */
  function novoMapa(n){ return {id: "m" + n, nome: "Mapa " + n, w: 1600, h: 640, img: "", imgv: "", pxm: 0, linhas: [novaLinha(1)]}; }
  var base = MAPA_LAYOUT ? cp(MAPA_LAYOUT) : {v: 2, mapas: [Object.assign(novoMapa(1), {nome: "Mapa do porto"})]};
  var S = {L: base, ini: JSON.stringify(base), imgs: {}, mi: Math.min(MAPA_ATIVO || 0, base.mapas.length - 1), li: 0, tool: "mover", sel: -1, selB: 0, view: null, esc: [], simOn: true, simM: 180, drag: null};
  var el = document.createElement("div"); el.className = host ? "mpe mpe-in" : "mpe"; el.setAttribute("role", host ? "region" : "dialog"); if(!host) el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Editor do mapa do porto");
  var I = function(d){ return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var IC = {
    mover: '<path d="M5 3.5 18.5 10l-5.6 1.9L10.7 18z"/>',
    tracar: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    escala: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0z"/><path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2"/>',
    img: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    inv: '<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
    del: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/>'
  };
  var ferr = function(t, ic, nome){ return '<button class="mpe-fb" data-t="' + t + '" type="button" title="' + nome + '" aria-label="' + nome + '">' + I(IC[ic]) + '</button>'; };
  el.innerHTML =
    '<header class="mpe-bar"><h2>Mapa do porto</h2>' +
      '<select id="mpe-mapa" aria-label="Mapa" title="Mapa"></select><button class="mpe-ib" id="mpe-mnovo" type="button" title="Novo mapa" aria-label="Novo mapa">+</button><span class="sp"></span>' +
      '<div class="mpe-zoom"><button class="mpe-ib" id="mpe-zm" type="button" title="Afastar (−)" aria-label="Afastar">−</button><button class="mpe-zv" id="mpe-zf" type="button" title="Ver tudo (0)"><span id="mpe-zv">100%</span></button><button class="mpe-ib" id="mpe-zp" type="button" title="Aproximar (+)" aria-label="Aproximar">+</button></div><span class="sp"></span>' +
      '<button class="btn" id="mpe-x" type="button">Cancelar</button><button class="btn pri" id="mpe-ok" type="button">Salvar</button></header>' +
    '<div class="mpe-corpo">' +
      '<nav class="mpe-ferr" aria-label="Ferramentas">' +
        ferr("mover", "mover", "Mover (V)") + ferr("tracar", "tracar", "Traçar o trecho (P)") + ferr("escala", "escala", "Calibrar escala (R)") + '<i class="sep"></i>' +
        '<button class="mpe-fb" id="mpe-img" type="button" title="Imagem de fundo" aria-label="Imagem de fundo">' + I(IC.img) + '</button><input type="file" id="mpe-file" accept="image/png,image/jpeg,image/webp" hidden><i class="sep"></i>' +
        '<button class="mpe-fb" id="mpe-inv" type="button" title="Inverter sentido do trecho" aria-label="Inverter sentido do trecho">' + I(IC.inv) + '</button>' +
        '<button class="mpe-fb" id="mpe-delv" type="button" title="Apagar ponto selecionado (Del)" aria-label="Apagar ponto selecionado">' + I(IC.del) + '</button></nav>' +
      '<div class="mpe-tela"><svg class="mpe-svg" id="mpe-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"></svg>' +
        '<div class="mpe-stat"><span id="mpe-dica"></span><span class="mpe-msg" id="mpe-msg" role="status"></span></div></div>' +
      '<aside class="mpe-lado">' +
        '<details class="mpe-sec" open><summary>Trecho de cais</summary><div class="mp">' +
          '<div class="r"><select id="mpe-linha" aria-label="Trecho no mapa"></select><button class="mpe-ib" id="mpe-lnova" type="button" title="Colocar outro trecho cadastrado no mapa" aria-label="Colocar outro trecho cadastrado no mapa">+</button><button class="mpe-ib dng" id="mpe-ldel" type="button" title="Tirar este trecho do mapa (não apaga o cadastro)" aria-label="Tirar este trecho do mapa">' + I(IC.del) + '</button></div>' +
          '<label class="mpe-lb">Trecho cadastrado<select id="mpe-vinc" aria-label="Trecho cadastrado (Cadastros > Cais)"></select></label>' +
          '<p class="mpe-nota" id="mpe-vnota"></p>' +
          '<div class="r"><div class="mpe-seg" role="group" aria-label="Lado da água"><label title="Água à esquerda do sentido do traçado"><input type="radio" name="mpe-ag" value="e"><span>◀ Água</span></label><label title="Água à direita do sentido do traçado"><input type="radio" name="mpe-ag" value="d"><span>Água ▶</span></label></div></div>' +
          '<div class="r"><button class="btn ghost sm" id="mpe-dell" type="button">Limpar traçado</button></div></div></details>' +
        '<details class="mpe-sec" open><summary>Berços</summary><div class="mp">' +
          '<div id="mpe-bl"></div><div class="mpe-tot" id="mpe-tot"></div>' +
          '' +
          '<div class="r"><button class="btn sm" id="mpe-prop" type="button" title="Distribuir proporcional ao comprimento">Proporcional</button><button class="btn sm" id="mpe-dpx" type="button" title="Distribuir pela escala">Pela escala</button></div></div></details>' +
        '<details class="mpe-sec"><summary>Escala</summary><div class="mp"><div id="mpe-esc"></div></div></details>' +
        '<details class="mpe-sec"><summary>Teste de embarcação</summary><div class="mp"><div class="r"><input type="number" id="mpe-sim" min="10" max="500" value="180" aria-label="Comprimento da embarcação em metros"><span>m</span><label class="chk"><input type="checkbox" id="mpe-simon" checked> Mostrar</label></div></div></details>' +
        '<details class="mpe-sec"><summary>Mapa</summary><div class="mp">' +
          '<div class="r"><input type="text" id="mpe-mnome" maxlength="40" aria-label="Nome do mapa" placeholder="Nome do mapa"><button class="mpe-ib dng" id="mpe-mdel" type="button" title="Remover mapa" aria-label="Remover mapa">' + I(IC.del) + '</button></div>' +
          '<div class="r"><button class="btn ghost sm" id="mpe-noimg" type="button">Sem imagem de fundo</button></div></div></details>' +
        '<details class="mpe-sec"><summary>Versões</summary><div class="mp"><div class="r col" id="mpe-hv"></div></div></details>' +
      '</aside></div>';
  if(host){ host.innerHTML = ""; host.appendChild(el); } else { document.body.appendChild(el); document.body.classList.add("mpe-on"); }
  window.MPE = {sair: function(forca){ if(!forca && mudou() && !confirm("Descartar as alterações do mapa?")) return false; fechar(true); return true; }};
  var $ = function(s){ return el.querySelector(s); }, svg = $("#mpe-svg");
  var MP = function(){ return S.L.mapas[S.mi]; }, LN = function(){ return MP().linhas[S.li]; };
  function msg(t, ruim){ var m = $("#mpe-msg"); m.textContent = t || ""; m.className = "mpe-msg" + (ruim ? " bad" : ""); }
  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function fmt(n, d){ return Number(n).toLocaleString("pt-BR", {maximumFractionDigits: d == null ? 1 : d}); }
  function r1(x){ return Math.round(x*10)/10; }

  /* ---- geometria do cais selecionado ---- */
  function arcs(c){ var a = [0]; for(var i = 1; i < c.length; i++) a[i] = a[i-1] + Math.hypot(c[i][0]-c[i-1][0], c[i][1]-c[i-1][1]); return a; }
  function total(ln){ ln = ln || LN(); var a = arcs(ln.cais); return a.length ? a[a.length-1] : 0; }
  function ptAt(t, c, a){ c = c || LN().cais; a = a || arcs(c); var tot = a[a.length-1], s = Math.max(0, Math.min(1, t)) * tot, i = 1; while(i < a.length-1 && s > a[i]) i++;
    var d = a[i] - a[i-1], f = d ? Math.max(0, Math.min(1, (s - a[i-1]) / d)) : 0; return [c[i-1][0] + (c[i][0]-c[i-1][0])*f, c[i-1][1] + (c[i][1]-c[i-1][1])*f]; }
  function perto(p, c){   /* ponto da linha mais próximo de p: {t, d, seg, q} */
    c = c || LN().cais; var a = arcs(c), tot = a[a.length-1], best = null;
    for(var i = 1; i < c.length; i++){
      var dx = c[i][0]-c[i-1][0], dy = c[i][1]-c[i-1][1], l2 = dx*dx + dy*dy, f = l2 ? Math.max(0, Math.min(1, ((p[0]-c[i-1][0])*dx + (p[1]-c[i-1][1])*dy) / l2)) : 0;
      var q = [c[i-1][0] + dx*f, c[i-1][1] + dy*f], d = Math.hypot(p[0]-q[0], p[1]-q[1]);
      if(!best || d < best.d) best = {d: d, seg: i-1, q: q, t: tot ? (a[i-1] + Math.sqrt(l2)*f) / tot : 0};
    }
    return best;
  }
  function trecho(ln, t0, t1){ var c = ln.cais, a = arcs(c), tot = a[a.length-1], pts = [ptAt(t0, c, a)]; for(var i = 1; i < c.length-1; i++) if(a[i] > t0*tot && a[i] < t1*tot) pts.push(c[i]); pts.push(ptAt(t1, c, a)); return pts; }
  function dirEm(ln, t){ var c = ln.cais, a = arcs(c), d = 0.004, p0 = ptAt(Math.max(0, t-d), c, a), p1 = ptAt(Math.min(1, t+d), c, a), dx = p1[0]-p0[0], dy = p1[1]-p0[1], n = Math.hypot(dx, dy) || 1; return {ux: dx/n, uy: dy/n}; }
  function normalAgua(ln, u){ return ln.agua === "d" ? [-u.uy, u.ux] : [u.uy, -u.ux]; }
  function pts(c){ return c.map(function(q){ return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" "); }

  /* ---- desenho ---- */
  function px(){ var m = svg.getScreenCTM(); return m && m.a ? 1/m.a : 1; }
  function pintar(){
    var M = MP(), N = LN(), v = S.view; if(!v) return; var h = "";
    svg.setAttribute("viewBox", [v.x, v.y, v.w, v.h].join(" "));
    var zv = $("#mpe-zv"); if(zv) zv.textContent = Math.round(M.w / v.w * 100) + "%";
    var u = px(), href = (S.imgs[M.id] || {}).href;
    h += '<defs><pattern id="mpe-grade" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#C9D6E3" stroke-width="1"/></pattern></defs>';
    h += '<rect x="0" y="0" width="' + M.w + '" height="' + M.h + '" fill="' + (href ? "#fff" : "#EAF1F7") + '"/>';
    if(href) h += '<image href="' + esc(href) + '" x="0" y="0" width="' + M.w + '" height="' + M.h + '" preserveAspectRatio="none"/>'; else h += '<rect x="0" y="0" width="' + M.w + '" height="' + M.h + '" fill="url(#mpe-grade)"/>';
    h += '<rect x="0" y="0" width="' + M.w + '" height="' + M.h + '" fill="none" stroke="#7F97B0" stroke-width="' + (1.5*u) + '"/>';
    M.linhas.forEach(function(ln, li){   /* todas as linhas do mapa; a selecionada é a editável */
      var sel = li === S.li, c = ln.cais, n = ln.bercos.length; if(c.length < 2) return;
      if(n) ln.bercos.forEach(function(b, i){
        var pp = trecho(ln, ln.cortes[i], ln.cortes[i+1]), sb = sel && i === S.selB;
        h += '<polyline points="' + pts(pp) + '" fill="none" stroke="' + (sb ? "#D98200" : (i % 2 ? "var(--c-2a74b8,#2A74B8)" : "var(--c-12446d,#12446D)")) + '" stroke-opacity="' + (sel ? (sb ? 0.8 : 0.55) : 0.3) + '" stroke-width="' + ((sb ? 15 : 11)*u) + '" stroke-linecap="butt" pointer-events="none"/>';
      });
      h += '<polyline data-k="ln" data-i="' + li + '" points="' + pts(c) + '" fill="none" stroke="var(--c-0b2d50,#0B2D50)" stroke-opacity="' + (sel ? 1 : 0.5) + '" stroke-width="' + ((sel ? 2.5 : 2)*u) + '" stroke-linejoin="round" stroke-linecap="round"' + (sel ? ' pointer-events="none"' : ' style="cursor:pointer" pointer-events="stroke"') + '/>';
      if(!sel) h += '<polyline data-k="ln" data-i="' + li + '" points="' + pts(c) + '" fill="none" stroke="transparent" stroke-width="' + (16*u) + '" style="cursor:pointer"/>';
      var a = arcs(c), tot = a[a.length-1], passo = 70*u, nn = Math.min(90, Math.floor(tot / passo));   /* marcas do lado da água */
      for(var i = 1; i <= nn; i++){ var t = (i*passo) / tot, p = ptAt(t, c, a), d = dirEm(ln, t), q = normalAgua(ln, d); h += '<line x1="' + (p[0] + q[0]*9*u).toFixed(1) + '" y1="' + (p[1] + q[1]*9*u).toFixed(1) + '" x2="' + (p[0] + q[0]*19*u).toFixed(1) + '" y2="' + (p[1] + q[1]*19*u).toFixed(1) + '" stroke="var(--c-2a74b8,#2A74B8)" stroke-width="' + (2*u) + '" stroke-opacity="' + (sel ? 0.75 : 0.35) + '" stroke-linecap="round" pointer-events="none"/>'; }
      var ps = ptAt(0.03, c, a), ds = dirEm(ln, 0.03), as = 12*u;
      h += '<polygon points="' + pts([[ps[0] + ds.ux*as, ps[1] + ds.uy*as], [ps[0] - ds.ux*as*0.6 - ds.uy*as*0.6, ps[1] - ds.uy*as*0.6 + ds.ux*as*0.6], [ps[0] - ds.ux*as*0.6 + ds.uy*as*0.6, ps[1] - ds.uy*as*0.6 - ds.ux*as*0.6]]) + '" fill="var(--c-0b2d50,#0B2D50)" fill-opacity="' + (sel ? 1 : 0.5) + '" pointer-events="none"/>';
      if(n) ln.bercos.forEach(function(b, i){   /* nomes dos berços (clicar seleciona) */
        var tm = (ln.cortes[i] + ln.cortes[i+1]) / 2, p = ptAt(tm, c, a), d = dirEm(ln, tm), q = normalAgua(ln, d), cx = p[0] - q[0]*24*u, cy = p[1] - q[1]*24*u, tx = b.n.length < 2 ? "0" + b.n : b.n, w = (tx.length*8 + 16)*u, sb = sel && i === S.selB;
        h += '<g data-k="b" data-l="' + li + '" data-i="' + i + '" style="cursor:pointer" opacity="' + (sel ? 1 : 0.6) + '"><rect data-k="b" data-l="' + li + '" data-i="' + i + '" x="' + (cx - w/2).toFixed(1) + '" y="' + (cy - 10*u).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (20*u) + '" rx="' + (10*u) + '" fill="' + (sb ? "#D98200" : "#fff") + '" stroke="' + (sb ? "#9A5B00" : "var(--c-1f5a94,#1F5A94)") + '" stroke-width="' + u + '"/><text data-k="b" data-l="' + li + '" data-i="' + i + '" x="' + cx.toFixed(1) + '" y="' + (cy + 0.5*u).toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="' + (12.5*u) + '" font-weight="700" fill="' + (sb ? "#fff" : "var(--c-1f5a94,#1F5A94)") + '" font-family="Montserrat,Arial,sans-serif">' + esc(tx) + '</text></g>';
      });
    });
    var c = N.cais, n = N.bercos.length, tot = total();
    if(S.simOn && c.length >= 2 && n && N.bercos[S.selB] && +N.bercos[S.selB].l > 0 && N.cortes.length === n + 1){   /* embarcação de teste no berço selecionado */
      var b = N.bercos[S.selB], t0 = N.cortes[S.selB], t1 = N.cortes[S.selB+1], sc = (t1 - t0) * tot / b.l, len = S.simM * sc, th = Math.max(len*0.22, 6*u), tm = (t0 + t1)/2, p = ptAt(tm), d = dirEm(N, tm), q = normalAgua(N, d);
      var cx = p[0] + q[0]*(th/2 + 3*u), cy = p[1] + q[1]*(th/2 + 3*u), ang = Math.atan2(d.uy, d.ux)*180/Math.PI, cabe = S.simM <= b.l + 1e-6;
      h += '<rect x="' + (cx - len/2).toFixed(1) + '" y="' + (cy - th/2).toFixed(1) + '" width="' + len.toFixed(1) + '" height="' + th.toFixed(1) + '" rx="' + (th/2).toFixed(1) + '" transform="rotate(' + ang.toFixed(2) + ' ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ')" fill="' + (cabe ? "rgba(30,140,80,.45)" : "rgba(200,40,40,.45)") + '" stroke="' + (cabe ? "#1E8C50" : "#C82828") + '" stroke-width="' + (1.5*u) + '" pointer-events="none"/>';
    }
    if(M.pxm > 0){ var bx = 30*u + v.x, by = v.y + v.h - 26*u, lm = M.pxm*100, L2 = function(x1, y1, x2, y2, w){ return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="var(--c-0b2d50,#0B2D50)" stroke-width="' + (w*u) + '"/>'; };
      h += '<g pointer-events="none">' + L2(bx, by, bx + lm, by, 3) + L2(bx, by - 5*u, bx, by + 5*u, 2) + L2(bx + lm, by - 5*u, bx + lm, by + 5*u, 2) + '<text x="' + (bx + lm/2) + '" y="' + (by - 8*u) + '" text-anchor="middle" font-size="' + (12*u) + '" font-weight="700" fill="var(--c-0b2d50,#0B2D50)" font-family="Montserrat,Arial,sans-serif">100 m</text></g>'; }
    S.esc.forEach(function(p){ h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (6*u) + '" fill="#C82828" stroke="#fff" stroke-width="' + (2*u) + '" pointer-events="none"/>'; });
    if(S.esc.length === 2) h += '<line x1="' + S.esc[0][0] + '" y1="' + S.esc[0][1] + '" x2="' + S.esc[1][0] + '" y2="' + S.esc[1][1] + '" stroke="#C82828" stroke-width="' + (2.5*u) + '" stroke-dasharray="' + (6*u) + " " + (4*u) + '" pointer-events="none"/>';
    if(c.length && S.tool !== "escala"){
      if(n && c.length >= 2 && N.cortes.length === n + 1) for(var j = 0; j <= n; j++){ var pc = ptAt(N.cortes[j]), r = 9*u; h += '<polygon data-k="c" data-i="' + j + '" points="' + pts([[pc[0], pc[1]-r], [pc[0]+r, pc[1]], [pc[0], pc[1]+r], [pc[0]-r, pc[1]]]) + '" fill="#fff" stroke="#D98200" stroke-width="' + (2.2*u) + '" style="cursor:ew-resize"/><circle data-k="c" data-i="' + j + '" cx="' + pc[0].toFixed(1) + '" cy="' + pc[1].toFixed(1) + '" r="' + (16*u) + '" fill="transparent" style="cursor:ew-resize"/>'; }
      c.forEach(function(q, i){ h += '<circle data-k="v" data-i="' + i + '" cx="' + q[0] + '" cy="' + q[1] + '" r="' + (6.5*u) + '" fill="' + (i === S.sel ? "#D98200" : "#fff") + '" stroke="var(--c-0b2d50,#0B2D50)" stroke-width="' + (2*u) + '"/><circle data-k="v" data-i="' + i + '" cx="' + q[0] + '" cy="' + q[1] + '" r="' + (15*u) + '" fill="transparent" style="cursor:move"/>'; });
      h += '<text x="' + (c[0][0] + 10*u) + '" y="' + (c[0][1] - 10*u) + '" font-size="' + (11*u) + '" font-weight="700" fill="var(--c-0b2d50,#0B2D50)" font-family="Montserrat,Arial,sans-serif" pointer-events="none">início</text>';
    }
    svg.innerHTML = h;
    svg.setAttribute("class", "mpe-svg" + (S.tool === "tracar" ? " tracando" : S.tool === "escala" ? " calibrando" : ""));
  }
  function ponto(e){ var q = svg.createSVGPoint(); q.x = e.clientX; q.y = e.clientY; var m = svg.getScreenCTM(); if(!m) return [0, 0]; var r = q.matrixTransform(m.inverse()); return [r.x, r.y]; }
  var DICAS = {mover: "Arraste pontos e losangos · arraste o fundo para mover a vista · roda do mouse: zoom", tracar: "Clique ao longo do trecho de cais, no sentido da numeração · clique no traço para inserir um ponto", escala: "Clique em dois pontos de distância real conhecida"};
  function ferramenta(t){ S.tool = t; if(t === "escala") S.esc = []; Array.prototype.forEach.call(el.querySelectorAll("[data-t]"), function(b){ b.classList.toggle("on", b.getAttribute("data-t") === t); }); $("#mpe-dica").textContent = DICAS[t]; escPintar(); pintar(); }

  /* ---- escala ---- */
  function escPintar(){
    var M = MP(), b = $("#mpe-esc"), h = "", tot = total();
    h += M.pxm > 0 ? '<p class="mpe-nota">100 m = <b>' + fmt(M.pxm*100, 0) + ' px</b>' + (tot ? ' · cais ≈ <b>' + fmt(tot/M.pxm, 0) + ' m</b>' : '') + '</p>' : '<p class="mpe-nota">Sem escala</p>';
    if(S.tool === "escala" && S.esc.length === 2){ h += '<div class="r"><input type="number" id="mpe-dm" min="1" step="any" placeholder="Distância real (m)" aria-label="Distância real em metros"><button class="btn pri sm" id="mpe-aesc" type="button">Aplicar</button></div>'; }
    else h += '<div class="r"><button class="btn sm" data-t="escala" type="button">Calibrar</button>' + (M.pxm > 0 ? '<button class="btn ghost sm" id="mpe-lesc" type="button">Limpar</button>' : "") + '</div>';
    b.innerHTML = h;
  }

  /* ---- berços do cais ---- */
  function distProp(N){ N = N || LN(); var tt = N.bercos.reduce(function(s, b){ return s + (+b.l || 0); }, 0), cum = 0; N.cortes = []; if(!N.bercos.length) return; N.cortes.push(0); N.bercos.forEach(function(b){ cum += (+b.l || 0); N.cortes.push(tt ? cum/tt : 1); }); for(var i = 1; i < N.cortes.length; i++) if(N.cortes[i] <= N.cortes[i-1]) N.cortes[i] = Math.min(1, N.cortes[i-1] + 0.001); }
  function distEscala(){
    var M = MP(), N = LN(), tot = total(); if(!(M.pxm > 0) || !tot) return false;
    var cum = 0, cs = [0]; N.bercos.forEach(function(b){ cum += (+b.l || 0) * M.pxm; cs.push(cum / tot); });
    if(cs[cs.length-1] > 1.0001) return false;
    N.cortes = cs; return true;
  }
  /* ---- vínculo com o cadastro (somente leitura) ---- */
  function ch(t){ return String(t == null ? "" : t).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]+/g, " ").trim(); }
  function fontes(){ var o = []; CAD.cais.forEach(function(c){ c.t.forEach(function(t){ o.push({cais: c.n, trecho: t.n, b: t.b, solto: c.solto || [], k: ch(c.n) + "|" + ch(t.n), rot: c.n + (t.n ? " — " + t.n : "")}); }); }); return o; }
  function chaveL(ln){ return ch(ln.nome) + "|" + ch(ln.trecho); }
  function fonteDe(ln){ if(!ln.nome) return null; var k = chaveL(ln); return fontes().filter(function(f){ return f.k === k; })[0] || null; }
  function usadas(exceto){ var u = {}; S.L.mapas.forEach(function(m){ m.linhas.forEach(function(l){ if(l !== exceto && l.nome) u[chaveL(l)] = 1; }); }); return u; }
  function livres(){ var u = usadas(null); return fontes().filter(function(f){ return !u[f.k]; }); }
  function rotL(ln){ return ln.nome ? ln.nome + (ln.trecho ? " — " + ln.trecho : "") : ""; }
  function compL(n){ return Math.round((CAD.bercos[n] || 0) * 100) / 100; }
  function sync(ln){   /* traz do cadastro os berços do trecho (e os comprimentos); devolve true se algo mudou. A ordem dos berços no desenho é a do traçado (pode estar invertida). */
    var f = fonteDe(ln); if(!f) return false;
    var atual = ln.bercos.map(function(b){ return b.n; }), mesmo = atual.length === f.b.length && f.b.every(function(n){ return atual.indexOf(n) >= 0; }), mud = false;
    if(mesmo){ ln.bercos.forEach(function(b){ var l = compL(b.n); if(Math.abs((+b.l || 0) - l) > 1e-9){ b.l = l; mud = true; } }); return mud; }
    var velhos = {}; ln.bercos.forEach(function(b){ velhos[b.n] = b; });
    ln.bercos = f.b.map(function(n){ var o = velhos[n]; return {n: n, l: compL(n), cab: o && o.cab ? o.cab : [], def: o && o.def ? o.def : []}; });
    distProp(ln); return true;
  }
  function vincular(ln, f){ ln.nome = f.cais; ln.trecho = f.trecho; sync(ln); }
  function reconciliar(){   /* abertura do editor (e versão antiga carregada): liga as linhas aos trechos cadastrados e atualiza os berços pelo cadastro. Devolve {mud, sem} */
    var mud = 0, sem = 0, uso = {};
    S.L.mapas.forEach(function(m){ m.linhas.forEach(function(ln){ if(fonteDe(ln)) uso[chaveL(ln)] = 1; }); });
    S.L.mapas.forEach(function(m){ m.linhas.forEach(function(ln){
      if(!ln.nome && !ln.bercos.length) return;                       /* linha vazia, esperando um trecho */
      var mexeu = false;
      if(!fonteDe(ln)){                                               /* desenho antigo ou trecho que mudou de nome: procura o trecho que tem os mesmos berços */
        var nomes = ln.bercos.map(function(b){ return b.n; }), melhor = null, mx = 0;
        fontes().forEach(function(f){ if(uso[f.k]) return; var k = f.b.filter(function(x){ return nomes.indexOf(x) >= 0; }).length * 2 + (ch(f.cais) === ch(ln.nome) ? 1 : 0); if(k > mx && k >= 2){ mx = k; melhor = f; } });
        if(melhor){ ln.nome = melhor.cais; ln.trecho = melhor.trecho; uso[melhor.k] = 1; mexeu = true; }
      }
      if(fonteDe(ln)){ if(sync(ln) || mexeu) mud++; } else sem++;
    }); });
    return {mud: mud, sem: sem};
  }
  function avisoCad(r){ var t = []; if(r.mud) t.push(r.mud + (r.mud === 1 ? " trecho foi atualizado" : " trechos foram atualizados") + " pelo cadastro (salve para aplicar)"); if(r.sem) t.push(r.sem + (r.sem === 1 ? " linha está sem trecho cadastrado" : " linhas estão sem trecho cadastrado") + ": escolha o trecho em “Trecho de cais”"); if(t.length) msg(t.join(" · ") + ".", !!r.sem); }
  function info(i){
    var M = MP(), N = LN(), b = N.bercos[i], tot = total(); if(!b) return "";
    if(!(+b.l > 0)) return "⚠ Sem comprimento em Cadastros > Berços.";
    if(!tot || N.cortes.length < N.bercos.length + 1) return "";
    var sc = (N.cortes[i+1] - N.cortes[i]) * tot / (+b.l || 1);
    if(!(M.pxm > 0)) return "";
    var r = sc / M.pxm; if(r < 0.85) return "⚠ O desenho está " + fmt((1-r)*100, 0) + "% mais curto que a metragem.";
    if(r > 1.15) return "⚠ O desenho está " + fmt((r-1)*100, 0) + "% mais longo que a metragem."; return "✓ Confere com a escala.";
  }
  function listaB(){
    var N = LN();
    $("#mpe-bl").innerHTML = N.bercos.map(function(b, i){
      var t = info(i);
      return '<div class="mpe-b' + (i === S.selB ? " sel" : "") + '" data-i="' + i + '"><b class="mpe-bn">' + esc(b.n) + '</b><span class="mpe-bm">' + (+b.l > 0 ? fmt(b.l, 2) + ' m' : '—') + '</span>' +
        '<span class="mpe-inf' + (/^⚠/.test(t) ? " av" : "") + '" data-info="' + i + '">' + esc(t) + '</span></div>';
    }).join("") || '<p class="mpe-nota">' + (N.nome ? 'Sem berços' : 'Escolha o trecho cadastrado') + '</p>';
    totPintar();
  }
  function totPintar(){
    var M = MP(), N = LN(), soma = N.bercos.reduce(function(s, b){ return s + (+b.l || 0); }, 0), t = $("#mpe-tot");
    t.textContent = N.bercos.length ? "Soma: " + fmt(soma, 1) + " m" + (M.pxm > 0 && total() ? " · cais pela escala: " + fmt(total()/M.pxm, 0) + " m" : "") : "";
  }
  function atualizaInfos(){ Array.prototype.forEach.call(el.querySelectorAll("[data-info]"), function(s){ var t = info(+s.getAttribute("data-info")); s.textContent = t; s.className = "mpe-inf" + (/^⚠/.test(t) ? " av" : ""); }); totPintar(); }

  /* ---- mapas e linhas (seletores) ---- */
  function seletores(){
    var M = MP(), N = LN();
    $("#mpe-mapa").innerHTML = S.L.mapas.map(function(m, i){ return '<option value="' + i + '"' + (i === S.mi ? " selected" : "") + '>' + esc(m.nome) + '</option>'; }).join("");
    $("#mpe-mnome").value = M.nome;
    $("#mpe-linha").innerHTML = M.linhas.map(function(l, i){ return '<option value="' + i + '"' + (i === S.li ? " selected" : "") + '>' + esc(rotL(l) || "(escolha o trecho)") + (l.nome ? ' (' + l.bercos.length + ' berços)' : '') + (l.nome && !fonteDe(l) ? ' ⚠' : '') + '</option>'; }).join("");
    el.querySelector('input[name="mpe-ag"][value="' + N.agua + '"]').checked = true;
    vincPintar();
  }
  function vincPintar(){   /* qual trecho cadastrado esta linha representa (só os que ainda não estão no mapa) */
    var N = LN(), cur = fonteDe(N), uso = usadas(N), h = '<option value="">— Escolha o trecho cadastrado —</option>';
    if(N.nome && !cur) h += '<option value="__atual" selected>' + esc(rotL(N)) + ' (fora do cadastro)</option>';
    fontes().forEach(function(f){ if(uso[f.k]) return; h += '<option value="' + esc(f.k) + '"' + (cur && cur.k === f.k ? " selected" : "") + '>' + esc(f.rot) + '</option>'; });
    $("#mpe-vinc").innerHTML = h;
    var n = [];
    if(!CAD.cais.length) n.push("Nenhum cais com berços cadastrado. Cadastre em Cadastros > Cais.");
    else if(!N.nome) n.push("Escolha o trecho que esta linha representa.");
    else if(!cur) n.push("⚠ Este trecho não existe mais no cadastro. Escolha outro acima (o traçado é mantido).");
    else if(cur.solto.length) n.push("Berços do cais " + cur.cais + " sem trecho (não entram no mapa): " + cur.solto.join(", ") + ". Atribua em Cadastros > Cais.");
    var v = $("#mpe-vnota"); v.textContent = n.join(" "); v.hidden = !n.length;
  }
  function trocar(mi, li){ S.mi = mi; S.li = Math.max(0, Math.min(li, MP().linhas.length-1)); S.selB = 0; S.sel = -1; S.esc = []; S.drag = null; }
  function tudo(){ var M = MP(); S.view = {x: 0, y: 0, w: M.w, h: M.h}; pintar(); }
  function tudoCompleto(){ seletores(); listaB(); escPintar(); tudo(); }
  function carregaImagem(m){ mapaImagem(m, function(src){ S.imgs[m.id] = S.imgs[m.id] || {}; S.imgs[m.id].href = src; if(MP() === m) pintar(); }); }

  /* ---- zoom / vista ---- */
  function ver(f, cx, cy){
    var M = MP(), v = S.view, w = Math.max(M.w/12, Math.min(M.w*1.6, v.w / f)), k = w / v.w; cx = cx == null ? v.x + v.w/2 : cx; cy = cy == null ? v.y + v.h/2 : cy;
    v.x = cx - (cx - v.x)*k; v.y = cy - (cy - v.y)*k; v.w = w; v.h = v.h*k; pintar();
  }

  /* ---- interação no desenho ---- */
  function addPonto(p){
    var M = MP(), N = LN(), c = N.cais;
    if(c.length >= 2){ var n = perto(p); if(n.d < 12*px()){ c.splice(n.seg + 1, 0, [r1(n.q[0]), r1(n.q[1])]); S.sel = n.seg + 1; escPintar(); atualizaInfos(); return; } }
    var antes = total(), cortesPx = N.cortes.map(function(t){ return t * antes; });
    c.push([r1(Math.max(0, Math.min(M.w, p[0]))), r1(Math.max(0, Math.min(M.h, p[1])))]);
    var depois = total(); if(antes > 0 && depois > 0) N.cortes = cortesPx.map(function(x){ return x / depois; });   /* os berços ficam onde estavam; só a linha cresce */
    S.sel = c.length - 1; escPintar(); atualizaInfos();
  }
  svg.addEventListener("pointerdown", function(e){
    if(e.button > 0) return;
    var t = e.target, k = t.getAttribute && t.getAttribute("data-k"), p = ponto(e);
    if(k === "ln"){ var li = +t.getAttribute("data-i"); if(li !== S.li && S.tool !== "escala"){ S.li = li; S.selB = 0; S.sel = -1; seletores(); listaB(); escPintar(); pintar(); return; } k = null; }
    if(k === "b"){ var lb = +t.getAttribute("data-l"); if(lb !== S.li){ S.li = lb; seletores(); escPintar(); } S.selB = +t.getAttribute("data-i"); listaB(); pintar(); return; }
    if(k === "v"){ S.sel = +t.getAttribute("data-i"); S.drag = {t: "v", i: S.sel}; }
    else if(k === "c"){ S.drag = {t: "c", i: +t.getAttribute("data-i")}; }
    else if(S.tool === "tracar"){ addPonto(p); pintar(); return; }
    else if(S.tool === "escala"){ if(S.esc.length >= 2) S.esc = []; S.esc.push(p); escPintar(); pintar(); return; }
    else { S.sel = -1; S.drag = {t: "pan", x: e.clientX, y: e.clientY, vx: S.view.x, vy: S.view.y, u: px()}; }
    try{ svg.setPointerCapture(e.pointerId); }catch(x){}
    pintar();
  });
  svg.addEventListener("pointermove", function(e){
    var d = S.drag; if(!d) return; var M = MP(), N = LN();
    if(d.t === "pan"){ S.view.x = d.vx - (e.clientX - d.x)*d.u; S.view.y = d.vy - (e.clientY - d.y)*d.u; pintar(); return; }
    var p = ponto(e);
    if(d.t === "v"){ N.cais[d.i] = [r1(Math.max(0, Math.min(M.w, p[0]))), r1(Math.max(0, Math.min(M.h, p[1])))]; }
    else if(d.t === "c"){ var n = perto(p), lo = d.i > 0 ? N.cortes[d.i-1] + 0.002 : 0, hi = d.i < N.cortes.length-1 ? N.cortes[d.i+1] - 0.002 : 1; N.cortes[d.i] = Math.max(lo, Math.min(hi, n.t)); }
    atualizaInfos(); pintar();
  });
  function solta(e){ S.drag = null; try{ svg.releasePointerCapture(e.pointerId); }catch(x){} }
  svg.addEventListener("pointerup", solta); svg.addEventListener("pointercancel", solta);
  svg.addEventListener("wheel", function(e){ e.preventDefault(); var p = ponto(e); ver(e.deltaY < 0 ? 1.18 : 1/1.18, p[0], p[1]); }, {passive: false});

  /* ---- painel ---- */
  el.addEventListener("click", function(e){
    var b = e.target.closest ? e.target.closest("button") : null;
    if(!b){ var rw = e.target.closest ? e.target.closest(".mpe-b") : null; if(rw){ S.selB = +rw.getAttribute("data-i"); Array.prototype.forEach.call(el.querySelectorAll(".mpe-b"), function(r){ r.classList.toggle("sel", r === rw); }); pintar(); } return; }   /* clicar no berço da lista só o seleciona */
    var t = b.getAttribute("data-t"); if(t){ ferramenta(t); return; }
    var M = MP(), N = LN(), id = b.id;
    if(id === "mpe-prop"){ distProp(); listaB(); pintar(); msg("Berços distribuídos de forma proporcional ao comprimento, ao longo de todo o trecho."); }
    else if(id === "mpe-dpx"){ if(!(M.pxm > 0)){ msg("Calibre a escala primeiro.", true); return; } if(distEscala()){ listaB(); pintar(); msg("Berços distribuídos pela escala, a partir do início do trecho."); } else msg("Pela escala, os berços não cabem no trecho desenhado. Estenda o traço ou use a distribuição proporcional.", true); }
    else if(id === "mpe-inv"){ if(N.cais.length < 2) return; N.cais.reverse(); N.bercos.reverse(); N.bercos.forEach(function(x){ var L = +x.l || 0; (x.cab || []).forEach(function(c){ c.m = Math.max(0, L - c.m); }); (x.def || []).forEach(function(d){ d.m = Math.max(0, L - d.m); }); x.cab && x.cab.reverse(); x.def && x.def.reverse(); }); N.cortes = N.cortes.map(function(t){ return 1 - t; }).reverse(); S.selB = Math.max(0, N.bercos.length-1 - S.selB); S.sel = -1; listaB(); pintar(); msg("Sentido do trecho invertido; a ordem dos berços acompanhou."); }
    else if(id === "mpe-delv"){ if(S.sel < 0){ msg("Clique num ponto do cais para selecioná-lo.", true); return; } if(N.cais.length <= 2){ msg("O cais precisa de pelo menos 2 pontos.", true); return; } N.cais.splice(S.sel, 1); S.sel = -1; atualizaInfos(); pintar(); }
    else if(id === "mpe-dell"){ if(!N.cais.length || !confirm("Apagar todos os pontos deste trecho? Os berços continuam na lista (vêm do cadastro).")) return; N.cais = []; S.sel = -1; ferramenta("tracar"); }
    else if(id === "mpe-aesc"){ var m = parseFloat(String($("#mpe-dm").value).replace(",", ".")); if(!(m > 0)){ msg("Informe a distância real em metros.", true); return; } var dpx = Math.hypot(S.esc[0][0]-S.esc[1][0], S.esc[0][1]-S.esc[1][1]); M.pxm = Math.round(dpx/m*1e4)/1e4; S.esc = []; ferramenta("mover"); listaB(); msg("Escala definida: 100 m = " + fmt(M.pxm*100, 0) + " px."); }
    else if(id === "mpe-lesc"){ M.pxm = 0; escPintar(); listaB(); pintar(); }
    else if(id === "mpe-img"){ $("#mpe-file").click(); }
    else if(id === "mpe-noimg"){ M.img = ""; (S.imgs[M.id] = S.imgs[M.id] || {}).novo = ""; S.imgs[M.id].href = ""; pintar(); msg("Sem imagem de fundo neste mapa."); }
    else if(id === "mpe-mnovo"){ if(S.L.mapas.length >= 8){ msg("No máximo 8 mapas.", true); return; } var k = S.L.mapas.length + 1; while(S.L.mapas.some(function(x){ return x.id === "m" + k; })) k++; var nm = novoMapa(k); S.L.mapas.push(nm); var f0 = livres()[0]; if(f0) vincular(nm.linhas[0], f0); trocar(S.L.mapas.length-1, 0); tudoCompleto(); ferramenta("tracar"); msg(f0 ? "Mapa novo. Escolha a imagem e trace o trecho " + f0.rot + "." : "Mapa novo. Todos os trechos cadastrados já estão em outros mapas; cadastre mais em Cadastros > Cais.", !f0); }
    else if(id === "mpe-mdel"){ if(S.L.mapas.length <= 1){ msg("O porto precisa de pelo menos um mapa.", true); return; } if(!confirm("Remover o mapa \"" + M.nome + "\" com todos os seus trechos? O cadastro (cais, berços) não é alterado.")) return; S.L.mapas.splice(S.mi, 1); trocar(Math.max(0, S.mi-1), 0); tudoCompleto(); ferramenta("mover"); }
    else if(id === "mpe-lnova"){
      if(M.linhas.length >= 12){ msg("No máximo 12 trechos por mapa.", true); return; }
      var lv = livres(); if(!lv.length){ msg("Todos os trechos cadastrados já estão no mapa. Para ter outro, cadastre em Cadastros > Cais.", true); return; }
      var q = M.linhas.length + 1; while(M.linhas.some(function(x){ return x.id === "l" + q; })) q++;
      var nl = novaLinha(q); vincular(nl, lv[0]); M.linhas.push(nl); S.li = M.linhas.length-1; S.selB = 0; S.sel = -1; seletores(); listaB(); escPintar(); ferramenta("tracar");
      msg("Trecho " + lv[0].rot + " colocado no mapa. Trace-o no mapa (ou troque o trecho em “Trecho cadastrado”).");
    }
    else if(id === "mpe-ldel"){ if(M.linhas.length <= 1){ msg("O mapa precisa de pelo menos um trecho.", true); return; } if(!confirm("Tirar o trecho \"" + (rotL(N) || "sem nome") + "\" deste mapa? Só o desenho sai do mapa; o cadastro não é alterado.")) return; M.linhas.splice(S.li, 1); S.li = Math.max(0, S.li-1); S.selB = 0; S.sel = -1; seletores(); listaB(); escPintar(); pintar(); }
    else if(id === "mpe-zp") ver(1.3); else if(id === "mpe-zm") ver(1/1.3); else if(id === "mpe-zf") tudo();
    else if(id === "mpe-x") fechar(false, "cancelar");
    else if(id === "mpe-ok") salvar();
    else if(id === "mpe-orig") voltarOriginal();
    else if(id === "mpe-hist") carregarVersao();
  });
  el.addEventListener("input", function(e){
    var t = e.target, M = MP(), N = LN();
    if(t.id === "mpe-sim"){ S.simM = parseFloat(t.value) || 0; pintar(); }
    else if(t.id === "mpe-simon"){ S.simOn = t.checked; pintar(); }
    else if(t.name === "mpe-ag"){ N.agua = t.value; pintar(); }
    else if(t.id === "mpe-mnome"){ M.nome = t.value; var o = $("#mpe-mapa").options[S.mi]; if(o) o.textContent = t.value || "Mapa"; }
  });
  el.addEventListener("change", function(e){
    var t = e.target;
    if(t.id === "mpe-mapa"){ trocar(+t.value, 0); tudoCompleto(); }
    else if(t.id === "mpe-linha"){ S.li = +t.value; S.selB = 0; S.sel = -1; seletores(); listaB(); escPintar(); pintar(); }
    else if(t.id === "mpe-vinc"){
      var f = fontes().filter(function(x){ return x.k === t.value; })[0], N0 = LN();
      if(f){ vincular(N0, f); S.selB = 0; S.sel = -1; seletores(); listaB(); escPintar(); pintar(); msg("Trecho vinculado: " + f.rot + ". Os berços vieram do cadastro" + (N0.cais.length >= 2 ? "." : "; trace o trecho no mapa.")); }
      else vincPintar();   /* "escolha…" ou o valor fora do cadastro: nada muda */
    }
  });
  $("#mpe-file").onchange = function(){
    var f = this.files && this.files[0]; if(!f) return; msg("Preparando a imagem…"); var inp = this;
    mpeImagem(f).then(function(r){
      var M = MP(), fx = r.w / M.w, fy = r.h / M.h;
      M.linhas.forEach(function(ln){ ln.cais = ln.cais.map(function(q){ return [r1(q[0]*fx), r1(q[1]*fy)]; }); });
      if(M.pxm > 0) M.pxm = Math.round(M.pxm*fx*1e4)/1e4;
      M.w = r.w; M.h = r.h; M.img = "enviada"; S.imgs[M.id] = {novo: r.data, href: r.data}; S.view = {x: 0, y: 0, w: M.w, h: M.h};
      msg("Imagem pronta (" + r.w + " × " + r.h + " px). Ela só vale depois de salvar."); listaB(); escPintar(); pintar();
    }, function(er){ msg(er.message, true); });
    inp.value = "";
  };

  /* ---- versões, original, salvar, fechar ---- */
  function histPintar(){
    var h = "";
    if(hist.length) h += '<select id="mpe-hs" aria-label="Versão anterior">' + hist.map(function(x, i){ return '<option value="' + i + '">' + esc(x.em + (x.por ? " — " + x.por : "")) + '</option>'; }).join("") + '</select><button class="btn sm" id="mpe-hist" type="button">Carregar versão</button>';
    else h += '<p class="mpe-nota">Sem versões anteriores</p>';
    h += '<button class="btn ghost sm" id="mpe-orig" type="button">' + (MAPA_PADRAO[PORTO.id] ? "Voltar ao desenho original" : "Remover o mapa deste porto") + '</button>';
    $("#mpe-hv").innerHTML = h;
  }
  function carregarVersao(){
    var x = hist[+$("#mpe-hs").value]; if(!x) return;
    if(mudou() && !confirm("Trocar o desenho do editor por essa versão? As alterações feitas agora serão perdidas.")) return;
    S.L = cp(x.layout); S.imgs = {}; S.L.mapas.forEach(carregaImagem); var rc = reconciliar(); S.L.mapas.forEach(function(m){ m.linhas.forEach(function(ln){ if(ln.cortes.length !== ln.bercos.length + 1) distProp(ln); }); }); trocar(0, 0); tudoCompleto(); ferramenta("mover"); msg("Versão de " + x.em + " carregada no editor. Ela só vale depois de salvar."); if(rc.mud || rc.sem) avisoCad(rc);
  }
  function mudou(){ return JSON.stringify(S.L) !== S.ini || Object.keys(S.imgs).some(function(k){ return S.imgs[k].novo; }); }
  function fechar(forca, motivo){
    if(!forca && mudou() && !confirm("Descartar as alterações do mapa?")) return;
    document.removeEventListener("keydown", tecla); window.removeEventListener("resize", pintar); el.remove(); document.body.classList.remove("mpe-on");
    window.MPE = null;
    if(motivo && typeof cb === "function") cb(motivo);   /* sem motivo = o sistema é quem está trocando de tela */
  }
  function voltarOriginal(){
    var fab = !!MAPA_PADRAO[PORTO.id];
    if(!confirm(fab ? "Voltar ao desenho original do site? O desenho salvo deixa de valer (a versão fica no histórico)." : "Remover o mapa deste porto? A seção do mapa deixa de aparecer na página.")) return;
    post({acao: "mapa_padrao"}).then(function(){ mapaAplicar(null); fechar(true, "salvo"); toast(fab ? "Desenho original restaurado." : "Mapa removido."); }, function(er){ msg(er.message, true); });
  }
  function salvar(){
    var vistos = {}, L = S.L;
    for(var mi = 0; mi < L.mapas.length; mi++){ var M = L.mapas[mi];
      for(var li = 0; li < M.linhas.length; li++){ var N = M.linhas[li], rot = '"' + (rotL(N) || "sem trecho") + '" (' + M.nome + ')';
        if(!fonteDe(N)){ trocar(mi, li); tudoCompleto(); msg(N.nome ? "O trecho " + rot + " não existe mais em Cadastros > Cais. Escolha outro em “Trecho cadastrado” ou tire-o do mapa." : "Escolha, em “Trecho cadastrado”, o trecho que a linha " + (li + 1) + " do mapa " + M.nome + " representa (ou tire-a do mapa).", true); return; }
        if(N.cais.length < 2){ trocar(mi, li); tudoCompleto(); msg("Trace o trecho " + rot + " com pelo menos 2 pontos.", true); return; }
        for(var i = 0; i < N.bercos.length; i++){ var b = N.bercos[i], n = b.n;
          if(vistos[n]){ trocar(mi, li); S.selB = i; tudoCompleto(); msg("O berço " + n + " aparece duas vezes no mapa. Cada berço fica em um trecho só (Cadastros > Cais).", true); return; } vistos[n] = 1;
          if(!(+b.l > 0)){ trocar(mi, li); S.selB = i; tudoCompleto(); msg("O berço " + n + " não tem comprimento. Informe em Cadastros > Berços.", true); return; } }
      } }
    var corpo = {acao: "mapa_salvar", layout: cp(L), imagens: {}};
    corpo.layout.mapas.forEach(function(m){ m.img = String(m.img || "").replace(/\?.*$/, ""); var im = S.imgs[m.id]; if(m.img === "enviada" && im && im.novo) corpo.imagens[m.id] = im.novo; });
    var bt = $("#mpe-ok"); bt.disabled = true; msg("Salvando…");
    post(corpo).then(function(j){
      var m = j.mapa;
      if(m && m.layout) m.layout.mapas.forEach(function(mp){ var im = S.imgs[mp.id]; if(mp.img === "enviada" && im && im.novo){ try{ localStorage.setItem("dp_mapaimg_" + PORTO.id + "_" + mp.id, JSON.stringify({v: mp.imgv, data: im.novo})); }catch(x){} } });
      mapaAplicar(m); fechar(true, "salvo"); toast("Mapa salvo.");
    }, function(er){ bt.disabled = false; msg(er.message, true); });
  }
  function tecla(e){
    if(e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if(e.key === "Escape"){ e.preventDefault(); fechar(false, "cancelar"); }
    else if(!e.ctrlKey && !e.metaKey && !e.altKey && /^[vVpPrR]$/.test(e.key)){ ferramenta({v: "mover", p: "tracar", r: "escala"}[e.key.toLowerCase()]); }
    else if(e.key === "+" || e.key === "="){ ver(1.3); } else if(e.key === "-" || e.key === "_"){ ver(1/1.3); } else if(e.key === "0"){ tudo(); }
    else if((e.key === "Delete" || e.key === "Backspace") && S.sel >= 0 && LN().cais.length > 2){ e.preventDefault(); LN().cais.splice(S.sel, 1); S.sel = -1; atualizaInfos(); pintar(); }
  }
  document.addEventListener("keydown", tecla); window.addEventListener("resize", pintar);

  /* ---- partida ---- */
  var rc0 = reconciliar();   /* liga as linhas aos trechos cadastrados e traz os berços/comprimentos do cadastro */
  S.L.mapas.forEach(function(m){ m.linhas.forEach(function(ln){ if(ln.cortes.length !== ln.bercos.length + 1) distProp(ln); }); });
  S.mi = Math.max(0, Math.min(S.mi, S.L.mapas.length - 1)); S.li = 0;
  S.L.mapas.forEach(carregaImagem);
  S.tool = LN().cais.length ? "mover" : "tracar";
  histPintar(); tudoCompleto(); ferramenta(S.tool); avisoCad(rc0);
}
;

/* ################################ comunicado.js ################################ */
/* Comunicado Importante em janela de destaque.
   · Aparece sozinho quando há comunicado, ao abrir o Line-up.
   · Fecha só no botão "Entendi" (ou na tecla Esc). Fechado, não volta a cada atualização dos dados
     nem ao entrar no sistema: só reaparece se o texto mudar (ou em uma nova sessão do navegador).
   · app.js chama Comunicado.mostrar(lista de textos) a cada leitura. */
(function(){
  var KEY = "lu_comunicado", el = null, aberto = false, textoAtual = "", ultimoFoco = null, trava = "";
  function limpa(t){ t = String(t||"").trim(); if(t && t === t.toUpperCase()){ t = t.toLowerCase(); t = t.charAt(0).toUpperCase()+t.slice(1); } return t; }
  function lido(){ try{ return sessionStorage.getItem(KEY) || ""; }catch(e){ return ""; } }
  function marca(v){ try{ if(v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); }catch(e){} }
  var ICO = '<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17.4" r=".7" fill="currentColor" stroke="none"/></svg>';
  function monta(){
    if(el) return;
    el = document.createElement("div"); el.id = "comu"; el.hidden = true; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "comu-t"); el.setAttribute("aria-describedby", "comu-x");
    el.innerHTML = '<div class="comu-card" tabindex="-1">'+
      '<div class="comu-bar"></div>'+
      '<div class="comu-top"><span class="comu-ico">'+ICO+'</span><div class="comu-eye">Atenção</div><h2 id="comu-t">Comunicado Importante!</h2><div class="comu-orn" aria-hidden="true"><i></i><b></b><i></i></div></div>'+
      '<div class="comu-body" id="comu-x"></div>'+
      '<div class="comu-foot"><button class="comu-ok" id="comu-ok" type="button">Entendi</button></div></div>';
    document.body.appendChild(el);
    el.querySelector("#comu-ok").onclick = fecha;
    document.addEventListener("keydown", function(e){
      if(!aberto) return;
      if(e.key === "Escape"){ e.preventDefault(); e.stopPropagation(); fecha(); }
      else if(e.key === "Tab"){ e.preventDefault(); el.querySelector("#comu-ok").focus(); }   /* o foco fica preso no "Entendi" */
    }, true);
  }
  function abre(txt){
    monta(); textoAtual = txt;
    el.querySelector("#comu-x").textContent = txt;
    if(aberto) return;
    ultimoFoco = document.activeElement; aberto = true; el.hidden = false;
    trava = document.body.style.overflow; document.body.style.overflow = "hidden";
    void el.offsetWidth; el.classList.add("on");
    setTimeout(function(){ var b = el.querySelector("#comu-ok"); if(b) b.focus({preventScroll:true}); }, 30);
  }
  function fecha(){
    if(!aberto) return;
    aberto = false; marca(textoAtual); el.classList.remove("on"); el.hidden = true; document.body.style.overflow = trava;
    try{ if(ultimoFoco && ultimoFoco.focus) ultimoFoco.focus({preventScroll:true}); }catch(e){}
  }
  window.Comunicado = {
    mostrar: function(lista){
      var txt = (lista || []).map(limpa).filter(Boolean).join("\n\n");
      if(!txt){ if(aberto){ aberto = true; fecha(); } marca(""); return; }   /* o comunicado foi retirado */
      if(aberto){ if(txt !== textoAtual) abre(txt); return; }
      if(lido() !== txt) abre(txt);
    }
  };
})();
;

/* botão "Gerenciar": abre e recolhe os comandos do card, um card por vez.
   Tocar no próprio card faz o mesmo que o botão (onde o botão aparece). */
document.addEventListener("click", function(e){
  if(!e.target.closest) return;
  var g = e.target.closest(".abtns .btn.ger");
  if(g){ e.preventDefault(); e.stopPropagation(); }
  else{
    /* links, botões, campos e a área dos comandos continuam com a ação própria */
    if(e.target.closest("a,button,input,select,textarea,label,summary,[role=button],.abtns")) return;
    var card = e.target.closest(".row.ed"); if(!card) return;
    g = card.querySelector(".abtns .btn.ger"); if(!g || !g.offsetParent) return;
    if(String(window.getSelection())) return;   /* selecionando texto para copiar */
  }
  var box = g.parentNode, abrir = !box.classList.contains("aberto");
  document.querySelectorAll(".abtns.aberto").forEach(function(a){ a.classList.remove("aberto"); var x = a.querySelector(".ger"); x.setAttribute("aria-expanded","false"); x.textContent = "Gerenciar \u25be"; });
  if(abrir){ box.classList.add("aberto"); g.setAttribute("aria-expanded","true"); g.textContent = "Recolher \u25b4"; }
}, true);
