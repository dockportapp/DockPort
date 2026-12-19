/* Visão "Tabela completa": mostra TODAS as colunas de cada lista, na mesma ordem da planilha original.
   Carrega ANTES do app.js; só roda depois que a página abre. */
var _D = ["Saída","Berço","Embarcação","CBO (Carimbo)","Compr.","Calado","Agência de navegação","Operador portuário","Carga","Modalidade","Procedência / destino da carga","Porto anterior","Próximo porto"];
var COLS_TAB = {
  desatracados: [["saida","Saída (data/hora)","d"],["cais",_D[1]],["navio",_D[2]],["cbo",_D[3]],["comp",_D[4]],["calado",_D[5]],["agencia",_D[6]],["operador",_D[7]],["carga",_D[8]],["modRaw",_D[9]],["origem",_D[10]],["anterior",_D[11]],["proximo",_D[12]],["mov","Tonelagem final","n"]],
  atracados: [["chegada","Atracação (data/hora)","d"],["saida","Previsão de saída","d"],["cais",_D[1]],["navio",_D[2]],["cbo",_D[3]],["comp",_D[4]],["calado",_D[5]],["agencia",_D[6]],["operador",_D[7]],["carga",_D[8]],["modRaw",_D[9]],["origem",_D[10]],["anterior",_D[11]],["proximo",_D[12]],["prev","Tonelagem prevista","n"],["mov","Tonelagem movimentada","n"],["saldo","Saldo","n"]],
  previstos: [["chegada","Previsão de chegada","d"],["atracacao","Previsão de atracação","d"],["saida","Previsão de saída","d"],["cais","Berço previsto"],["navio",_D[2]],["imo","IMO"],["comp",_D[4]],["calado",_D[5]],["agencia",_D[6]],["operador",_D[7]],["carga",_D[8]],["modRaw",_D[9]],["origem",_D[10]],["anterior",_D[11]],["proximo",_D[12]],["prev","Tonelagem prevista","n"]]
};
["desatracados","atracados","previstos"].forEach(function(id){
  var i = COLS_TAB[id].map(function(c){ return c[0]; }).indexOf("navio");
  COLS_TAB[id].splice(i + 1, 0, ["nacionalidade","Nacionalidade"], ["navegacao","Navegação"]);
});
COLS_TAB.rascunhos = COLS_TAB.previstos;
COLS_TAB.fundeados = COLS_TAB.previstos.map(function(c, i){ return i === 0 ? ["chegada","Chegada confirmada","d"] : c; });

COLS_TAB.todas = [["sit","Situação"]].concat(COLS_TAB.previstos.map(function(c, i){ return i === 0 ? ["chegada","Chegada / atracação","d"] : c; }));
function viewOf(id){ if(window.matchMedia && window.matchMedia("(max-width:700px)").matches) return "cartoes"; return (state.views && state.views[id]) || "cartoes"; }   /* toda lista abre primeiro em cartões; a tabela só quando a pessoa escolhe */

/* valor de texto de uma coluna, igual na tela e na impressão */
function valorCol(s, k){
  if(k === "sit") return ROT_SIT[s._etapa] || "";
  if(k === "saldo") return (s.prev || 0) - (s.mov || 0);
  if(k === "navegacao") return (navegacaoItem(s) || {}).nome || "";
  if(k === "nacionalidade"){ var p = acharPais(s.nacionalidade); return p ? p.nome.toUpperCase() : String(s.nacionalidade || "").toUpperCase(); }   /* gentílico: "Panamenha", não "Panamá" */
  if(k === "carga") return s.tipo ? String(s.tipo).toUpperCase() : cargaAbrevL(s);                                                       /* ↓ BARRILHA-GS (10.000 t) / ↑ AÇÚCAR-BB */
  if(k === "cliente") return fvals(s, "cliente").join(" / ");                                                      /* só existe para quem entrou */
  return s[k];
}
function tabelaHtml(id, items){
  var cols = COLS_TAB[id].slice(), ed = typeof EDIT !== "undefined" && EDIT.on;
  if(ed){ var ic = cols.map(function(c){ return c[0]; }).indexOf("carga"); if(ic >= 0) cols.splice(ic + 1, 0, ["cliente", "Cliente (só quem entrou)"]); var iv = cols.map(function(c){ return c[0]; }).indexOf("navegacao"); if(iv >= 0) cols.splice(iv + 1, 0, ["tipoEmb", "Tipo de embarcação"], ["dwt", "DWT (t)", "n"], ["gt", "GT", "n"]); if(id === "atracados" || id === "desatracados") cols.push(["inicio_operacao", "Início da operação", "d"], ["fim_operacao", "Fim da operação", "d"]); }   /* a impressão usa COLS_TAB direto: sem cliente */
  var h = '<div class="tbl-wrap"><table class="tbl"><thead><tr>' + cols.map(function(c){ return '<th' + (c[0] === 'navio' ? ' class="nv"' : '') + '>' + c[1] + '</th>'; }).join("") + (ed ? '<th>Ações</th>' : '') + '</tr></thead><tbody>';
  items.forEach(function(s){
    h += '<tr>' + cols.map(function(c){
      var v = valorCol(s, c[0]);
      if(c[2] === "d") v = String(v || "").slice(0, 16);
      else if(c[2] === "n") v = (v || v === 0) ? num(v) : "";
      var vazio = v === "" || v == null, k = [];
      if(c[0] === "navio") k.push("nv"); else if(c[2] === "n") k.push("r");
      if(/^(cbo|imo|comp|calado|cais)$/.test(c[0])) k.push("nw");
      if(vazio) k.push("vz");
      return '<td' + (k.length ? ' class="' + k.join(" ") + '"' : '') + ' data-label="' + esc(c[1]) + '">' + (vazio ? '<span class="meta">—</span>' : c[0] === "imo" ? imoLink(v) : esc(v)) + '</td>';
    }).join("") + (ed ? '<td class="ac">' + botoes(s) + '</td>' : '') + '</tr>';
  });
  return h + '</tbody></table></div>';
}

window.addEventListener("load", function(){
  state.views = state.views || {};
  renderPanel();
});
