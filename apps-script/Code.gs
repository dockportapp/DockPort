/* =====================================================================
   DOCKPORT LINE-UP — SERVIDOR (Google Apps Script, preso à planilha)
   - Cada pessoa entra com seu próprio login e senha.
   - O ciclo de cada embarcação é: Rascunho (só a acostagem vê) > Prevista (publicada no MEP) > Fundeada > Atracada > Desatracada.
   - Cada pessoa tem uma ou mais ETAPAS: previsão, ao largo, atracação, movimentação, desatracação.
     Mais de uma pessoa pode ter a mesma etapa.
   - Quem não tem a etapa não consegue criar nem alterar aquela parte (o servidor confere, não só a tela).
   - Toda alteração fica registrada na aba LOG (quem, quando, o que mudou).
   - O administrador cadastra e gerencia os usuários direto no site (botão Usuários); o menu Line-up da planilha continua funcionando.
   - A página pública só recebe os dados públicos; observações, prático, rebocadores, CLIENTES etc. só aparecem para quem entrou.
   - Uma embarcação pode ter vários produtos (descarga e embarque juntos), cada um com cliente, operador, característica (GS/CG...) e tonelagem própria.
   Instalação: veja o README (Extensões > Apps Script > colar este arquivo).
   ===================================================================== */

/* PORTO DESTA PLANILHA — é o mesmo "id" do porto em js/portos-config.js ('A' = Porto do Recife).
   Ao criar outro porto, copie este arquivo para o Apps Script da planilha dele e troque só esta linha (ex.: 'B').
   O site confere este valor ao entrar: se o endereço do script apontar para o porto errado, o login é recusado. */
var PORTO_ID = 'A';

var ABA = 'BANCO', ABA_USU = 'USUARIOS', ABA_LOG = 'LOG', ABA_LINKS = 'LINKS', ABA_CONFIG = 'CONFIG', ABA_PARAL = 'PARALISACOES', ABA_PROD = 'PRODUTOS', ABA_PORTOS = 'PORTOS';
var SIT = {rascunhos: 'Rascunho', previstos: 'Previsto', fundeados: 'Fundeado', atracados: 'Atracado', desatracados: 'Desatracado'};
var SIT_ROT = {rascunhos: 'Rascunho', previstos: 'Prevista', fundeados: 'Fundeada', atracados: 'Atracada', desatracados: 'Desatracada'};   /* só para mensagens; o que vai para a planilha continua em SIT */
var ETAPA_DA_SIT = {rascunhos: 'previsao', previstos: 'previsao', fundeados: 'fundeio', atracados: 'atracacao', desatracados: 'desatracacao'};
var ORDEM = {rascunhos: 0, previstos: 1, fundeados: 2, atracados: 3, desatracados: 4};   /* só anda para frente (voltar: administrador, ou despublicar previsto) */
var ETAPA_NOME = {previsao: 'Previsão', fundeio: 'Ao largo', atracacao: 'Atracação', movimentacao: 'Movimentação', desatracacao: 'Desatracação', pregate: 'Pré-Gate', balanca: 'Balança', portao: 'Portão Principal', coordenador: 'Coordenador de operações'};

/* Colunas da aba BANCO: [chave, cabeçalho padrão, padrão do cabeçalho (sem acento, minúsculo)].
   Colunas que já existem na sua planilha são reaproveitadas pelo nome; as que faltam são criadas no fim. */
var COLS = [
  ['id', 'ID', /^id$/],
  ['situacao', 'Situação', /^situacao$/],
  ['navio', 'Nome da Embarcação', /^navio|embarcac/],
  ['nacionalidade', 'Bandeira / Porto de Matrícula', /^bandeira|^matricula|^nacionalidade/],
  ['imo', 'IMO', /^imo$/],
  ['cbo', 'CBO', /^cbo$/],
  ['nr_atrac', 'Número da Atracação', /^numero da atracacao$/],
  ['comprimento', 'Compr.', /^compr/],
  ['tipo_embarcacao', 'Tipo de Embarcação', /^tipo de embarcacao/],
  ['dwt', 'DWT (t)', /^dwt/],
  ['gt', 'Arqueação Bruta (GT)', /^arqueacao bruta|^gt$/],
  ['calado', 'Calado', /^calado(?! (proa|popa))/],
  ['calado_proa', 'Calado Proa', /^calado proa/],
  ['calado_popa', 'Calado Popa', /^calado popa/],
  ['agencia', 'Agência de Navegação', /^agencia/],
  ['operador', 'Operador Portuário', /^operador/],
  ['carga', 'Carga', /^carga$/],
  ['cargas', 'Cargas (detalhe)', /^cargas/],
  ['operacao', 'Modalidade', /^modalidade/],
  ['origem_destino', 'Procedência / Destino da Carga', /^proced|^destino/],
  ['porto_anterior', 'Porto Anterior', /^porto anterior/],
  ['proximo_porto', 'Próximo Porto', /^proximo porto/],
  ['prev_chegada', 'Previsão de Chegada', /^previsao de chegada/],
  ['chegada_conf', 'Chegada confirmada', /^chegada confirmada/],
  ['prev_atrac', 'Previsão de Atracação', /^previsao de atracacao/],
  ['atrac', 'Atracação', /^atracacao$|^chegada$/],
  ['prev_saida', 'Previsão Desatracação', /^previsao (de )?(desatracacao|saida)/],
  ['desatrac', 'Desatracação', /^desatracacao$|^saida$/],
  ['inicio_operacao', 'Início da Operação', /^inicio da operacao/],
  ['fim_operacao', 'Fim da Operação', /^fim da operacao/],
  ['equipamento', 'Equipamento de Movimentação', /^equipamento/],
  ['passageiros', 'Passageiros (cruzeiro)', /^passageiros(\s*\(cruzeiro\))?$/],   /* colunas antigas (total): continuam na planilha, a página nova não usa */
  ['tripulantes', 'Tripulantes', /^tripulantes$/],
  ['pax_desemb', 'Passageiros Desembarcados', /^passageiros desembarcados/],   /* navio de passageiros: número de pessoas, não toneladas */
  ['pax_emb', 'Passageiros Embarcados', /^passageiros embarcados/],
  ['trip_desemb', 'Tripulantes Desembarcados', /^tripulantes desembarcados/],
  ['trip_emb', 'Tripulantes Embarcados', /^tripulantes embarcados/],
  ['pax_transito', 'Passageiros em Trânsito', /^passageiros em transito/],   /* continuam a bordo */
  ['trip_transito', 'Tripulantes em Trânsito', /^tripulantes em transito/],
  ['prev_cais', 'Previsão de Cais', /^previsao de cais/],
  ['cais', 'Cais Atracado', /^cais atracado|^cais$/],
  ['cb_de', 'Contra Bordo de', /^contra bordo de/],
  ['ton_prev', 'Tonelagem Prevista', /^tonelagem prevista/],
  ['ton_mov', 'Tonelagem Movimentada', /^tonelagem movimentada/],
  ['saldo', 'Saldo', /^saldo$/],
  ['ton_final', 'Tonelagem final', /^tonelagem final/],
  ['bordo', 'Bordo de Atracação', /^bordo/],
  ['hora_pratico', 'Hora Prático', /^hora pratico/],
  ['hora_amarracao', 'Hora Amarração', /^hora amarracao/],
  ['inicio_manobra', 'Início Manobra', /^inicio manobra/],
  ['termino_manobra', 'Término Manobra', /^termino manobra/],
  ['cabecos', 'Cabeços', /^cabecos/],
  ['pratico', 'Prático', /^pratico$/],
  ['rebocadores', 'Rebocadores', /^rebocadores/],
  ['d_hora_pratico', 'Desat. Hora Prático', /^desat\.? hora pratico/],
  ['d_hora_amarracao', 'Desat. Hora Último Cabo', /^desat\.? hora ultimo cabo/],
  ['d_inicio_manobra', 'Desat. Início Manobra', /^desat\.? inicio manobra/],
  ['d_termino_manobra', 'Desat. Término Manobra', /^desat\.? termino manobra/],
  ['d_bordo', 'Desat. Bordo', /^desat\.? bordo/],
  ['d_calado_proa', 'Desat. Calado Proa', /^desat\.? calado proa/],
  ['d_calado_popa', 'Desat. Calado Popa', /^desat\.? calado popa/],
  ['d_cabecos', 'Desat. Cabeços', /^desat\.? cabecos/],
  ['d_pratico', 'Desat. Prático', /^desat\.? pratico$/],
  ['d_rebocadores', 'Desat. Rebocadores', /^desat\.? rebocadores/],
  ['observacoes', 'Observações', /^observac/],
  ['nr_livro', 'Nº Livro', /^(n|no|num|numero)\b.*livro/],
  ['reg_alt', 'Registro alterado em', /^registro alterado em/],
  ['atualizado_por', 'Atualizado por', /^atualizado por/],
  ['aba_origem', 'Aba de origem', /^aba de origem/]
];
var DATAS = ['prev_chegada', 'chegada_conf', 'prev_atrac', 'atrac', 'prev_saida', 'desatrac', 'inicio_operacao', 'fim_operacao'];
var HORAS = ['hora_pratico', 'hora_amarracao', 'inicio_manobra', 'termino_manobra', 'd_hora_pratico', 'd_hora_amarracao', 'd_inicio_manobra', 'd_termino_manobra'];

/* Campos como a página os conhece (iguais aos do formulário) e quem pode mexer em cada grupo. */
var G_IDENT = ['navio', 'nacionalidade', 'imo', 'comprimento', 'tipo_embarcacao', 'dwt', 'gt', 'calado', 'agencia', 'operador', 'carga', 'operacao', 'origem_destino', 'porto_anterior', 'proximo_porto', 'ton_prevista', 'observacoes', 'cargas'];
var G_REGISTRO = ['cbo', 'nr_atrac', 'nr_livro'];   /* o CBO só passa a existir na atracação */
var G_DATAS = ['chegada', 'previsao_atracacao', 'saida', 'cais', 'contra_bordo_de'];
var G_MANOBRA = ['hora_pratico', 'hora_amarracao', 'inicio_manobra', 'termino_manobra', 'bordo', 'calado_proa', 'calado_popa', 'cabecos', 'pratico', 'rebocadores'];
var G_DMANOBRA = ['d_hora_pratico', 'd_hora_amarracao', 'd_inicio_manobra', 'd_termino_manobra', 'd_bordo', 'd_calado_proa', 'd_calado_popa', 'd_cabecos', 'd_pratico', 'd_rebocadores'];
var G_MOV = ['ton_movimentada'];
var G_OPER = ['inicio_operacao', 'fim_operacao', 'equipamento', 'passageiros', 'tripulantes', 'pax_desemb', 'pax_emb', 'trip_desemb', 'trip_emb', 'pax_transito', 'trip_transito'];   /* horário em que a carga começou e terminou de ser movimentada (opcional) */
var G_PAX = ['pax_desemb', 'pax_emb', 'pax_transito', 'trip_desemb', 'trip_emb', 'trip_transito'];   /* navio de passageiros: pessoas; também na previsão (previsto) */
var TODOS = G_IDENT.concat(G_REGISTRO, G_DATAS, G_MANOBRA, G_DMANOBRA, G_MOV, G_OPER);
var CAMPOS_ETAPA = {
  previsao: G_IDENT.concat(G_DATAS, G_PAX),
  fundeio: G_IDENT.concat(G_DATAS, G_PAX),
  atracacao: TODOS,
  movimentacao: ['ton_movimentada', 'observacoes'].concat(G_OPER),      /* só em embarcação atracada */
  desatracacao: ['saida', 'ton_movimentada', 'observacoes'].concat(G_OPER, G_DMANOBRA)
};
var TIPOS_EMB = ['Graneleiro', 'Petroleiro / Químico', 'Carga geral', 'Porta-contêineres', 'Passageiros / Cruzeiro', 'Rebocador / Apoio', 'Draga', 'Pesquisa', 'Militar', 'Outros'];   /* Etapa 1 das estatísticas: lista fixa, para os agrupamentos não se dividirem por grafia. Campos opcionais; só para quem entrou. */
var INTERNOS = G_DMANOBRA.concat(G_OPER, ['tipo_embarcacao', 'dwt', 'gt', 'calado_proa', 'calado_popa', 'cabecos', 'pratico', 'rebocadores', 'observacoes', 'nr_livro', 'nr_atrac', 'hora_pratico', 'hora_amarracao', 'inicio_manobra', 'termino_manobra']);
var ROTULO = {equipamento: 'Equipamento de movimentação', passageiros: 'Passageiros', tripulantes: 'Tripulantes', pax_desemb: 'Desembarque de passageiros', pax_emb: 'Embarque de passageiros', trip_desemb: 'Desembarque de tripulantes', trip_emb: 'Embarque de tripulantes', pax_transito: 'Passageiros em trânsito', trip_transito: 'Tripulantes em trânsito', inicio_operacao: 'Início da operação', fim_operacao: 'Fim da operação', contra_bordo_de: 'Contra bordo de', navio: 'Nome da embarcação', nacionalidade: 'Bandeira / porto de matrícula', imo: 'IMO', cbo: 'CBO', comprimento: 'Comprimento', tipo_embarcacao: 'Tipo de embarcação', dwt: 'Porte bruto (DWT)', gt: 'Arqueação bruta (GT)', calado: 'Calado máximo', agencia: 'Agência', operador: 'Operador', carga: 'Carga', operacao: 'Operação', origem_destino: 'Origem / destino', porto_anterior: 'Porto anterior', proximo_porto: 'Próximo porto', ton_prevista: 'Toneladas previstas', nr_livro: 'Nº no livro', observacoes: 'Observações', chegada: 'Data de chegada / atracação', previsao_atracacao: 'Previsão de atracação', saida: 'Saída', cais: 'Berço', hora_pratico: 'Hora do prático', hora_amarracao: 'Hora da amarração', inicio_manobra: 'Início da manobra', termino_manobra: 'Término da manobra', bordo: 'Bordo de atracação', calado_proa: 'Calado proa', calado_popa: 'Calado popa', cabecos: 'Cabeços', pratico: 'Prático', rebocadores: 'Rebocadores', ton_movimentada: 'Toneladas movimentadas', cargas: 'Produtos',
  d_hora_pratico: 'Desatracação · hora do prático', d_hora_amarracao: 'Desatracação · largada do último cabo', d_inicio_manobra: 'Desatracação · início da manobra', d_termino_manobra: 'Desatracação · término da manobra', d_bordo: 'Desatracação · bordo', d_calado_proa: 'Desatracação · calado proa', d_calado_popa: 'Desatracação · calado popa', d_cabecos: 'Desatracação · cabeços', d_pratico: 'Desatracação · prático', d_rebocadores: 'Desatracação · rebocadores'};

/* ---------- produtos da embarcação (uma "linha" por produto) ----------
   Cada linha: id, s (D = descarga/importação, E = embarque/exportação), p (produto), e (embalagens: GS, GL, SC, BB, CG),
   u (unidades) e pu (peso unitário), t (toneladas previstas), m (toneladas movimentadas), cli (cliente), op (operador), od (origem/destino).
   Ficam em JSON na coluna "Cargas (detalhe)". As colunas antigas (Carga, Modalidade, Operador, Tonelagens, Procedência) são
   preenchidas sozinhas a partir das linhas, então a planilha continua legível. Embarcação antiga, sem JSON, é lido a partir delas.
   O CLIENTE nunca vai para a página pública (veja lista_). */
var EMBS_ = [['Granel sólido', 'GS'], ['Granel líquido', 'GL'], ['Sacos', 'SC'], ['Big Bags', 'BB'], ['Carga Geral', 'CG'], ['Contêiner', 'CT']];   /* Etapa 2: CT entra no fim, para não mudar a ordem das siglas já salvas */

/* Etapa 2 das estatísticas: produtos padronizados. PRODUTOS_PADRAO é a lista oficial; ALIAS_PROD_ recolhe as grafias antigas e abreviadas
   (a chave é o texto sem acento, em maiúsculas, só letras e números). Produto fora da lista continua valendo, só que como "outro produto". */
var PRODUTOS_PADRAO = ['AÇÚCAR', 'BARRILHA', 'BOBINAS DE AÇO', 'CLÍNQUER', 'COMBUSTÍVEL', 'CONTÊINERES', 'DIVERSOS', 'ETANOL', 'FERTILIZANTE', 'MALTE-CEVADA', 'MILHO', 'PRODUTOS SIDERÚRGICOS', 'RESÍDUOS SÓLIDOS', 'SULFATO', 'TRIGO', 'TRILHOS'];
var ALIAS_PROD_ = {'ACUCAR': 'AÇÚCAR', 'MALTE': 'MALTE-CEVADA', 'MALTE CEVADA': 'MALTE-CEVADA', 'MALTE DE CEVADA': 'MALTE-CEVADA', 'FERTILIZANTES': 'FERTILIZANTE', 'FERTILIZ': 'FERTILIZANTE',
  'BOB ACO': 'BOBINAS DE AÇO', 'BOBINA DE ACO': 'BOBINAS DE AÇO', 'BOBINAS ACO': 'BOBINAS DE AÇO', 'BOBINAS': 'BOBINAS DE AÇO', 'COMBUSTIVEIS': 'COMBUSTÍVEL', 'COMBUST': 'COMBUSTÍVEL',
  'CLINQUER': 'CLÍNQUER', 'TRILHO': 'TRILHOS', 'CONTEINER': 'CONTÊINERES', 'CONTAINER': 'CONTÊINERES', 'CONTAINERS': 'CONTÊINERES', 'PRODUTO SIDERURGICO': 'PRODUTOS SIDERÚRGICOS', 'ALCOOL': 'ETANOL', 'RESIDUOS': 'RESÍDUOS SÓLIDOS', 'RESIDUO SOLIDO': 'RESÍDUOS SÓLIDOS', 'LIXO': 'RESÍDUOS SÓLIDOS'};
function chaveProd_(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(); }
function produtoPadrao_(p) {
  var k = chaveProd_(p); if (!k) return String(p == null ? '' : p);
  if (ALIAS_PROD_[k]) return ALIAS_PROD_[k];
  var cat = catalogo_(false);
  for (var i = 0; i < cat.length; i++) if (chaveProd_(cat[i].nome) === k) return cat[i].nome;
  return String(p);
}
/* ---------- catálogo de produtos: LISTA FECHADA ----------
   Fica na aba PRODUTOS (Produto | Tipo padrão | Ativo). Só entra na embarcação produto que está aqui.
   Produto novo é cadastrado um de cada vez (botão da página ou direto na aba); nunca dois produtos no mesmo nome.
   Ativo = não tira o produto das novas escolhas, mas os registros antigos continuam valendo. */
var TIPO_PADRAO_ = {'COMBUSTÍVEL': 'GL', 'ETANOL': 'GL', 'DIVERSOS': 'CG', 'BOBINAS DE AÇO': 'CG', 'TRILHOS': 'CG', 'PRODUTOS SIDERÚRGICOS': 'CG', 'CONTÊINERES': 'CT'};
/* Prefixos de NCM (só dígitos) de cada produto: o que a Receita classifica como aquele produto. Sugestão inicial; quem manda é a coluna NCM da aba PRODUTOS. */
var NCM_PADRAO_ = {'AÇÚCAR': '1701', 'BARRILHA': '2836.20', 'BOBINAS DE AÇO': '7208, 7209, 7210, 7211, 7212, 7225, 7226', 'CLÍNQUER': '2523.10', 'COMBUSTÍVEL': '2710', 'CONTÊINERES': '8609', 'ETANOL': '2207', 'FERTILIZANTE': '31', 'MALTE-CEVADA': '1003, 1107', 'MILHO': '1005', 'PRODUTOS SIDERÚRGICOS': '72', 'RESÍDUOS SÓLIDOS': '3825', 'SULFATO': '2833', 'TRIGO': '1001', 'TRILHOS': '7302'};
function ncmPrefixos_(cel) { return String(cel == null ? '' : cel).split(/[\s,;]+/).map(function (x) { return x.replace(/\D/g, ''); }).filter(function (x) { return x.length >= 2 && x.length <= 8; }); }
var CAT_ = null;   /* guardado só durante esta execução */
function abaProd_(criar) {
  var ss = ss_(), s = ss.getSheetByName(ABA_PROD);
  if (!s && criar) {
    s = ss.insertSheet(ABA_PROD); s.appendRow(['Produto', 'Tipo padrão', 'Ativo', 'NCM (começo do código)', 'Grupo']);
    PRODUTOS_PADRAO.forEach(function (p) { s.appendRow([p, TIPO_PADRAO_[p] || '', 'sim', NCM_PADRAO_[p] || '']); });
    s.setFrozenRows(1); s.setColumnWidth(1, 260); CAT_ = null;
  }
  return s;
}
function catalogo_(criar) {   /* [{nome, tipo}] dos produtos ativos; sem a aba, vale a lista padrão (e a aba só é criada por quem edita) */
  if (CAT_) return CAT_;
  var s = abaProd_(!!criar), out = [];
  if (s) {
    var v = s.getDataRange().getValues();
    if (criar && String(v[0][3] == null ? '' : v[0][3]).trim() === '') {   /* aba criada antes do NCM: acrescenta a coluna e preenche o que for dos produtos padrão */
      s.getRange(1, 4).setValue('NCM (começo do código)');
      var col = []; for (var k = 1; k < v.length; k++) { var nm = txt_(v[k][0], 80).toUpperCase(); col.push([NCM_PADRAO_[nm] || '']); v[k][3] = col[k - 1][0]; }
      if (col.length) s.getRange(2, 4, col.length, 1).setValues(col);
    }
    if (criar && String(v[0][4] == null ? '' : v[0][4]).trim() === '') s.getRange(1, 5).setValue('Grupo');   /* grupo é opcional: junta produtos parecidos na lista (ex.: FERTILIZANTE) */
    for (var i = 1; i < v.length; i++) { var nome = txt_(v[i][0], 80).toUpperCase(); if (nome && norm(v[i][2]) !== 'nao') out.push({nome: nome, tipo: embSigla_(v[i][1]), ncm: ncmPrefixos_(v[i][3]), grupo: txt_(v[i][4], 40).toUpperCase()}); }
  }
  if (!out.length) out = PRODUTOS_PADRAO.map(function (p) { return {nome: p, tipo: TIPO_PADRAO_[p] || '', ncm: ncmPrefixos_(NCM_PADRAO_[p])}; });
  CAT_ = out;
  return out;
}
/* produto -> grupo (só os que têm grupo). Vai também para a página pública: o Line-up mostra o nome do grupo no lugar dos produtos. */
function gruposProdutos_() { var m = {}; catalogo_(false).forEach(function (c) { if (c.grupo) m[c.nome] = c.grupo; }); return m; }
function noCatalogo_(nome) { return catalogo_(false).some(function (c) { return c.nome === nome; }); }
/* Nome de produto: um produto só, sem embalagem no nome. Devolve o motivo da recusa ou '' se estiver bom. */
function nomeProdutoOk_(nome) {
  if (!nome) return 'Escreva o nome do produto.';
  if (nome.length > 40) return 'Nome muito longo (máximo 40 letras).';
  if (/[\/+,;&|]/.test(nome) || /(^|\s)(E|OU)(\s|$)/.test(nome)) return 'Cadastre um produto de cada vez. Para uma embarcação com dois produtos, use "Adicionar produto" no cadastro dela.';
  if (/[^A-ZÀ-ÖØ-Þ0-9 .\-]/.test(nome)) return 'Use só letras, números, espaço e hífen. O tipo de carga (sacos, granel, big bag) não vai no nome: escolha no campo "Tipo de carga".';
  return '';
}
/* ---------- catálogo de portos: LISTA FECHADA ----------
   Aba PORTOS (Porto | País | UN/LOCODE | Ativo). Na primeira vez, nasce com todos os portos que já estão no banco (nada se perde).
   Porto novo entra de duas formas: escolhido da lista oficial (data/portos.json: qualquer editor) ou fora da lista (administrador ou previsão, com país). */
var CAT_P_ = null;
function chavePorto_(t) { return String(t == null ? '' : t).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim(); }
function abaPortos_(criar) {
  var ss = ss_(), s = ss.getSheetByName(ABA_PORTOS);
  if (!s && criar) {
    s = ss.insertSheet(ABA_PORTOS); s.appendRow(['Porto', 'País', 'UN/LOCODE', 'Ativo']);
    var vistos = {}, nomes = [];
    ler_().itens.forEach(function (o) {
      [o.origem_destino, o.porto_anterior, o.proximo_porto].forEach(function (cel) {
        String(cel == null ? '' : cel).split('/').forEach(function (p) { p = txt_(p, 80).toUpperCase(); var k = chavePorto_(p); if (k && !vistos[k]) { vistos[k] = 1; nomes.push(p); } });
      });
    });
    nomes.sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
    if (nomes.length) s.getRange(2, 1, nomes.length, 4).setValues(nomes.map(function (n) { return [n, '', '', 'sim']; }));
    s.setFrozenRows(1); s.setColumnWidth(1, 260); s.setColumnWidth(2, 180); s.setColumnWidth(3, 110); CAT_P_ = null;
  }
  return s;
}
function portosCatalogo_(criar) {   /* [{nome, pais, locode}] dos portos ativos */
  if (CAT_P_) return CAT_P_;
  var s = abaPortos_(!!criar), out = [];
  if (s) {
    var v = s.getDataRange().getValues();
    for (var i = 1; i < v.length; i++) { var nome = txt_(v[i][0], 80).toUpperCase(); if (nome && norm(v[i][3]) !== 'nao') out.push({nome: nome, pais: txt_(v[i][1], 60), locode: txt_(v[i][2], 8).toUpperCase()}); }
  }
  if (s) CAT_P_ = out;
  return out;
}
/* Confere um texto de porto(s) ("A / B") com a lista: devolve o nome padrão de cada um. Porto que já estava na embarcação (registro antigo) passa como está. */
function portosGarantir_(txt, antigos) {
  var t = String(txt == null ? '' : txt).trim(); if (!t) return '';
  var ok = {}, velhos = {};
  portosCatalogo_(true).forEach(function (c) { ok[chavePorto_(c.nome)] = c.nome; });
  (antigos || []).forEach(function (a) { String(a == null ? '' : a).split('/').forEach(function (p) { var k = chavePorto_(p); if (k) velhos[k] = 1; }); });
  return t.split('/').map(function (p) {
    var k = chavePorto_(p); if (!k) return '';
    if (ok[k]) return ok[k];
    if (velhos[k]) return p.trim();
    throw erro('O porto "' + p.trim() + '" não está na lista de portos. Escolha um da lista ou cadastre o porto novo.');
  }).filter(function (x) { return x; }).join(' / ');
}
/* Os portos podem ser milhares (aba PORTOS). O sistema NUNCA manda a lista inteira para a tela:
   · a leitura do Line-up leva só os portos que as embarcações da tela usam (portosUso_);
   · ao digitar, a tela pergunta ao servidor (portosBusca_), que devolve no máximo 30;
   · o cadastro Portos lista 50 por vez, com busca no servidor (cadLista_). */
function portosUso_(itens) {
  var ks = {}, uso = [];
  (itens || []).forEach(function (o) {
    var cels = [o.origem_destino, o.porto_anterior, o.proximo_porto];
    try { linhasDe_(o).forEach(function (l) { cels.push(l.od); }); } catch (x) { }
    cels.forEach(function (cel) { String(cel == null ? '' : cel).split('/').forEach(function (p) { var k = chavePorto_(p); if (k) ks[k] = 1; }); });
  });
  portosCatalogo_(true).forEach(function (c) { if (ks[chavePorto_(c.nome)]) uso.push(c); });
  return uso;
}
function portosBusca_(q) {   /* até 30 portos ativos: primeiro os que começam com o texto, depois os que o contêm; o UN/LOCODE exato também acha */
  var k = chavePorto_(q), loc = String(q == null ? '' : q).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (k.length < 2) return [];
  var ini = [], meio = [];
  portosCatalogo_(true).forEach(function (c) {
    var kn = chavePorto_(c.nome);
    if (kn.indexOf(k) === 0 || (loc.length === 5 && c.locode === loc)) ini.push(c); else if (kn.indexOf(k) > 0) meio.push(c);
  });
  return ini.concat(meio).slice(0, 30);
}
/* Busca de motoristas para o Pré-Gate (digitar o nome ou o CPF). Até 20 do cadastro Motoristas: nome que começa com o texto primeiro, depois os que o contêm
   (todas as palavras digitadas precisam aparecer, em qualquer ordem). Só com números (3 ou mais), procura no CPF. Homônimos se distinguem pelo CPF e pela empresa. */
/* Autorização de Entrada impressa: o que não está na própria entrada (documentos do motorista, berço no Line-up e tipo de descarga do lote). */
function autorizacaoDados_(id) {
  var m = cadItensBase_('movimentos').filter(function (x) { return String(x.id) === String(id); })[0];
  if (!m) throw erro('Entrada não encontrada.');
  var r = {rg: '', cnh: '', cnh_val: '', cat: '', berco: '', modal: ''};
  var dig = function (t) { return String(t || '').replace(/\D/g, ''); }, cpf = dig(m.mot_cpf);
  var mots = cadItens_('motoristas').filter(function (x) { return cpf ? dig(x.cpf) === cpf : norm(x.nome) === norm(m.motorista); });
  if (mots.length === 1) ['rg', 'cnh', 'cnh_val', 'cat'].forEach(function (k) { r[k] = String(mots[0][k] || ''); });   /* homônimos sem CPF: não arrisca */
  if (m.embarcacao) {
    var navio = ler_().itens.filter(function (o) { return norm(o.navio) === norm(m.embarcacao) && o.sit !== 'desatracados'; })[0];
    if (navio) r.berco = String(navio.cais || '');
  }
  if (m.ce) {
    var lote = cadItensBase_('duimps').filter(function (x) { return x.nome === m.ce; })[0];
    if (lote) r.modal = String(lote.modal || '');
  }
  return r;
}
function motoristasBusca_(q) {
  var t = norm(q), dig = String(q == null ? '' : q).replace(/\D/g, ''), soNum = /^[\d.\-\s]+$/.test(String(q || '')) && dig.length >= 3;
  if (!soNum && t.length < 2) return [];
  var ps = t.split(/\s+/).filter(Boolean), ini = [], meio = [];
  cadItens_('motoristas').forEach(function (m) {
    if (m.ativo === 'nao' || !m.nome) return;
    var cd = String(m.cpf || '').replace(/\D/g, ''), n = norm(m.nome);
    if (soNum) { if (cd.indexOf(dig) >= 0) ini.push(m); return; }
    if (!ps.every(function (p) { return n.indexOf(p) >= 0; })) return;
    if (n.indexOf(ps[0]) === 0) ini.push(m); else meio.push(m);
  });
  return ini.concat(meio).slice(0, 20).map(function (m) {
    var cd = String(m.cpf || '').replace(/\D/g, '');
    return {n: String(m.nome), c: cd.length === 11 ? cd.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : String(m.cpf || ''), p: m.proibida === 'Sim' ? String(m.proib_motivo || '') || 'sem motivo informado' : ''};
  });
}
/* Busca de veículos para o Pré-Gate (digitar a placa). Até 20 do cadastro Veículos: placa (ou placa da carreta) que começa com o texto primeiro, depois as que o contêm.
   Ignora espaço, hífen e maiúscula/minúscula: "abc-1d23" acha ABC1D23. Devolve placa, carreta e tipo. */
function placaChave_(t) { return String(t == null ? '' : t).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function veiculosBusca_(q) {
  var k = placaChave_(q);
  if (k.length < 2) return [];
  var ini = [], meio = [];
  cadItens_('veiculos').forEach(function (v) {
    if (v.ativo === 'nao' || !v.nome) return;
    var p = placaChave_(v.nome), c = placaChave_(v.carreta);
    if (p.indexOf(k) === 0 || c.indexOf(k) === 0) ini.push(v); else if (p.indexOf(k) > 0 || c.indexOf(k) > 0) meio.push(v);
  });
  return ini.concat(meio).slice(0, 20).map(function (v) {
    return {p: String(v.nome), r: String(v.carreta || ''), t: String(v.tipo || '')};
  });
}
/* Dados que o Pré-Gate preenche sozinho depois da placa: Tipo de veículo (do cadastro de Veículos; se não tiver, da última entrada dessa placa) e Transportadora (da última entrada). */
/* Últimas viagens de um motorista (do mais recente para trás), para o Pré-Gate repetir uma delas: placa, tipo de entrada, embarcação, cliente, produto… Viagens iguais aparecem uma vez só. */
function motoristaViagens_(nome, cpf) {
  var kn = chavePorto_(nome), dc = String(cpf || '').replace(/\D/g, ''), out = [], vistos = {};
  if (!kn && !dc) return out;
  var movs = cadLerLinhas_('movimentos', cadDef_('movimentos'), cadAba_('movimentos'), true);   /* na ordem da planilha: a última linha é a mais recente */
  for (var i = movs.length - 1; i >= 0 && out.length < 5; i--) {
    var m = movs[i], dm = String(m.mot_cpf || '').replace(/\D/g, '');
    if (!(dc && dm ? dm === dc : chavePorto_(m.motorista) === kn)) continue;
    if (!m.destino || !m.finalidade) continue;   /* entrada antiga, sem tipo de entrada: não serve de modelo */
    var v = {placa: String(m.placa || ''), tipo_veic: String(m.tipo_veic || ''), transp: String(m.transp || ''), destino: String(m.destino), finalidade: String(m.finalidade),
      instalacao: String(m.instalacao || ''), embarcacao: String(m.embarcacao || ''), cliente: String(m.cliente || ''), produto: String(m.produto || ''), ce: String(m.ce || ''), em: String(m.ent_em || '').slice(0, 10)};
    var k = [v.placa, v.destino, v.finalidade, v.instalacao, v.embarcacao, v.cliente, v.produto, v.ce].join('|');
    if (vistos[k]) continue; vistos[k] = 1; out.push(v);
  }
  return out;
}
function veiculoUltimo_(placa) {
  var k = placaChave_(placa), t = '', e = '';
  if (k.length < 5) return {t: '', e: ''};
  cadLerLinhas_('veiculos', cadDef_('veiculos'), cadAba_('veiculos'), true).some(function (v) { if (v.ativo !== 'nao' && placaChave_(v.nome) === k) { t = String(v.tipo || ''); return true; } return false; });
  var movs = cadLerLinhas_('movimentos', cadDef_('movimentos'), cadAba_('movimentos'), true);   /* na ordem da planilha: a última linha é a entrada mais recente */
  for (var i = movs.length - 1; i >= 0 && !(t && e); i--) {
    var m = movs[i]; if (placaChave_(m.placa) !== k) continue;
    if (!t && m.tipo_veic) t = String(m.tipo_veic);
    if (!e && m.transp) e = String(m.transp);
  }
  return {t: t, e: e};
}
/* Listas de motoristas e veículos para o Pré-Gate filtrar no próprio aparelho (instantâneo, sem chamar o servidor a cada letra).
   Ficam em cache de 10 min. Só mexer em Motoristas ou Veículos (salvar/excluir) muda "genpg" e refaz a lista; salvar uma entrada NÃO apaga mais esse cache. */
function pregateListasLimpa_(ent) { if (ent === 'motoristas' || ent === 'veiculos') PropertiesService.getScriptProperties().setProperty('genpg', String(Date.now())); }
function nLinhasAba_(nome) { var s = ss_().getSheetByName(nome); return s ? s.getLastRow() : 0; }
function pregateListas_() {
  /* Chave do cache: muda ao salvar Motoristas/Veículos (genpg) e também quando entram linhas novas direto na planilha (importação). TTL de 1 h. */
  var ch = 'pgl6_' + (PropertiesService.getScriptProperties().getProperty('genpg') || '0') + '_' + nLinhasAba_(CAD_.veiculos.aba) + '_' + nLinhasAba_(CAD_.motoristas.aba), c = cacheGet_(ch);
  if (c) { try { return JSON.parse(c); } catch (x) { } }
  function ord(a, b) { var x = String(a.nome).toUpperCase(), y = String(b.nome).toUpperCase(); return x < y ? -1 : (x > y ? 1 : 0); }   /* ordenação simples: bem mais rápida que localeCompare em milhares de linhas */
  var mot = [], vei = [];
  cadLerLinhas_('motoristas', cadDef_('motoristas'), cadAba_('motoristas'), true).filter(function (m) { return m.ativo !== 'nao' && m.nome; }).sort(ord).forEach(function (m) {
    var cd = String(m.cpf || '').replace(/\D/g, '');
    var x = {n: String(m.nome), c: cd.length === 11 ? cd.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : String(m.cpf || ''), p: m.proibida === 'Sim' ? String(m.proib_motivo || '') || 'sem motivo informado' : ''};
    var f = motoristaFalta_(m); if (f.length) x.f = f;   /* o que falta no cadastro: a tela pede na hora, sem consultar o servidor */
    if (cnhVencida_(m)) x.v = 1;
    mot.push(x);
  });
  cadLerLinhas_('veiculos', cadDef_('veiculos'), cadAba_('veiculos'), true).filter(function (v) { return v.ativo !== 'nao' && v.nome; }).sort(ord).forEach(function (v) {
    var r = String(v.carreta || ''), t = String(v.tipo || '');
    vei.push(!r && !t ? String(v.nome) : [String(v.nome), r, t]);   /* formato enxuto: só a placa (texto) ou [placa, carreta, tipo] */
  });
  var o = {motoristas: mot, veiculos: vei, cadMot: 1};
  cachePut_(ch, JSON.stringify(o), 3600);
  return o;
}
function nomePortoOk_(nome) {
  if (!nome) return 'Escreva o nome do porto.';
  if (nome.length > 60) return 'Nome muito longo (máximo 60 letras).';
  if (/[\/+;&|]/.test(nome)) return 'Cadastre um porto de cada vez, sem "/" ou "+" no nome.';
  if (/[^A-ZÀ-ÖØ-Þ0-9 .\-'’]/.test(nome)) return 'Use só letras, números, espaço, ponto e hífen no nome do porto.';
  return '';
}
function portoNovo_(u, b) {
  var nome = txt_(b.nome, 80).toUpperCase().replace(/\s+/g, ' ').trim(), m = nomePortoOk_(nome); if (m) throw erro(m);
  var locode = String(b.locode == null ? '' : b.locode).toUpperCase().replace(/[^A-Z0-9]/g, ''); if (locode.length !== 5) locode = '';
  var pais = txt_(b.pais, 60);
  if (!locode) {   /* fora da lista oficial: só administrador ou previsão, e com país (a navegação depende dele) */
    if (!(u.admin || u.etapas.indexOf('previsao') >= 0)) throw erro('Só o administrador ou quem cadastra a previsão pode cadastrar um porto que não está na lista oficial.');
    if (!pais) throw erro('Informe o país do porto novo.');
  }
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    CAT_P_ = null;
    var s = abaPortos_(true), v = s.getDataRange().getValues(), k = chavePorto_(nome);
    for (var i = 1; i < v.length; i++) if (chavePorto_(v[i][0]) === k) { var ex = txt_(v[i][0], 80).toUpperCase(); return {ok: true, nome: ex, portos: [{nome: ex, pais: txt_(v[i][1], 60), locode: txt_(v[i][2], 8).toUpperCase()}], jaExistia: true}; }
    s.appendRow([nome, pais, locode, 'sim']); CAT_P_ = null; cacheLimpa_();
    log_(u, 'cadastrou porto', '', nome, '', 'Porto novo na lista: ' + nome + (pais ? ' (' + pais + ')' : '') + (locode ? ' · ' + locode : ''));
    return {ok: true, nome: nome, portos: [{nome: nome, pais: pais, locode: locode}]};
  } finally { lock.releaseLock(); }
}
function produtoNovo_(u, b) {
  if (!(u.admin || u.etapas.indexOf('previsao') >= 0)) throw erro('Só o administrador ou quem cadastra a previsão pode cadastrar produtos novos.');
  var nome = txt_(b.nome, 60).toUpperCase(), m = nomeProdutoOk_(nome); if (m) throw erro(m);
  var ncm8 = ''; if (b.ncm) { ncm8 = ncm8_(b.ncm); if (!ncm8) throw erro('NCM inválido. Busque o NCM no campo da linha de produto.'); }   /* sem NCM: nome genérico (ex.: FERTILIZANTES) */
  var grupo = txt_(b.grupo, 40).toUpperCase();
  var tipo = b.tipo ? embSigla_(b.tipo) : '';
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    CAT_ = null;
    var s = abaProd_(true), v = s.getDataRange().getValues(), k = chaveProd_(produtoPadrao_(nome));
    for (var j = 1; ncm8 && j < v.length; j++) if (ncmPrefixos_(v[j][3]).indexOf(ncm8) >= 0) throw erro('Este NCM já está na lista como "' + txt_(v[j][0], 80) + '".');
    for (var i = 1; i < v.length; i++) if (chaveProd_(v[i][0]) === k) throw erro(norm(v[i][2]) === 'nao' ? 'O produto "' + txt_(v[i][0], 80) + '" já existe na lista, mas está desativado (aba PRODUTOS, coluna Ativo).' : 'Este produto já existe na lista como "' + txt_(v[i][0], 80) + '".');
    var ncm = ncm8;
    s.appendRow([nome, tipo, 'sim', ncm, grupo]); CAT_ = null; cacheLimpa_();
    log_(u, 'cadastrou produto', '', nome, '', 'Produto novo na lista: ' + nome + (tipo ? ' (' + tipo + ')' : '') + (ncm ? ' · NCM ' + ncm : '') + (grupo ? ' · grupo ' + grupo : ''));
    return {ok: true, nome: nome, produtos: catalogo_(true)};
  } finally { lock.releaseLock(); }
}
function embSigla_(t) {
  var n = norm(t).toUpperCase().replace(/\s+/g, ' '), st = n.replace(/(ES|S)$/, '');
  for (var i = 0; i < EMBS_.length; i++) if (n === EMBS_[i][1] || st === norm(EMBS_[i][0]).toUpperCase().replace(/(ES|S)$/, '')) return EMBS_[i][1];
  return (n === 'GR' || n === 'GRANEL') ? 'GS' : '';
}
function embOrdem_(g) { for (var i = 0; i < EMBS_.length; i++) if (EMBS_[i][1] === g) return i; return 99; }
function parseCargaTxt_(txt) {   /* "BARRILHA (GRANEL SÓLIDO) [500 T] / DIVERSOS (CARGA GERAL)" -> lista (formato antigo da coluna Carga) */
  return String(txt == null ? '' : txt).split(/\s+\/\s+/).map(function (part) {
    part = part.trim(); if (!part) return null;
    var u = '', pu = '', t = '', teu = '', mq = /^(.*?)\s*\[([^\[\]]*)\]$/.exec(part);
    if (mq) {
      var ok = mq[2].split(/\s*·\s*/).every(function (x) { var m = /^([\d.,]+)\s*(T\/UN|UN|TEU|T)$/i.exec(x.trim()); if (!m) return false; var kk = m[2].toUpperCase(); if (kk === 'UN') u = toNum(m[1]); else if (kk === 'T/UN') pu = toNum(m[1]); else if (kk === 'TEU') teu = toNum(m[1]); else t = toNum(m[1]); return true; });
      if (ok && mq[1]) part = mq[1]; else { u = ''; pu = ''; t = ''; teu = ''; }
    }
    var e = [], m2 = /^(.*?)\s*\(([^()]*)\)$/.exec(part);
    if (m2) { var sg = m2[2].split(/\s*\+\s*/).map(embSigla_); if (m2[1] && sg.length && sg.every(function (x) { return x; })) { e = sg; part = m2[1]; } }
    return {p: part, e: e, u: u, pu: pu, t: t, teu: teu};
  }).filter(Boolean);
}
function sentDe_(v) { var t = norm(v); return /^(d|desc|import)/.test(t) ? 'D' : /^(e|emb|export)/.test(t) ? 'E' : ''; }
function txt_(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }
function normLinha_(l) {
  l = l || {};
  var n = function (v) { var x = toNum(v); return x === '' ? '' : Math.round(x * 1000) / 1000; };
  var e = (Array.isArray(l.e) ? l.e : []).map(embSigla_).filter(function (x, j, a) { return x && a.indexOf(x) === j; }).sort(function (a, b) { return embOrdem_(a) - embOrdem_(b); });
  return {id: String(l.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12), s: sentDe_(l.s), p: produtoPadrao_(txt_(l.p, 80).toUpperCase()), e: e, u: n(l.u), pu: n(l.pu), teu: n(l.teu), t: n(l.t), m: n(l.m), cli: txt_(l.cli, 80), op: txt_(l.op, 80), od: txt_(l.od, 80), n: ncm8_(l.n),
    w: l.wx ? 'S' : (/^[SAN]$/.test(String(l.w)) ? String(l.w) : ''), wx: l.wx ? 1 : '', wpor: txt_(l.wpor, 60), wem: txt_(l.wem, 30), wq: txt_(l.wq, 60), tol: n(l.tol), src: PESO_ORIGENS_.indexOf(l.src) >= 0 ? l.src : ''};
}
/* "Vai pesar?" por produto: w = S (tudo) | A (só amostra) | N (não) | '' (não informado: como era antes). wx = exigência do porto (só administrador/coordenador),
   wpor/wem = quem marcou e quando; wq = quem pediu a amostra; tol = diferença (%) que gera aviso; src = como foi medido o que não passa na balança. */
var PESO_CAMPOS_ = ['w', 'wx', 'wpor', 'wem', 'wq', 'tol', 'src'];
var PESO_ORIGENS_ = ['contagem', 'documento', 'medicao'];
function sigPes_(L) { return JSON.stringify(L.filter(function (l) { return PESO_CAMPOS_.some(function (k) { return l[k] !== '' && l[k] != null; }); }).map(function (l) { return [l.id].concat(PESO_CAMPOS_.map(function (k) { return l[k]; })); })); }
/* O que a tela mandou x o que estava gravado: quem não manda o campo não apaga; a exigência do porto só muda por administrador ou coordenador. */
function pesoConfere_(u, cru, Ln, Lo) {
  var porto = !!(u.admin || u.etapas.indexOf('coordenador') >= 0), velha = {}, novas = {}, veio = {};
  Lo.forEach(function (l) { velha[l.id] = l; });
  (Array.isArray(cru) ? cru : []).forEach(function (l) { if (l && l.id) veio[String(l.id)] = l; });
  Ln.forEach(function (l) {
    novas[l.id] = 1;
    var v = velha[l.id], r = veio[l.id];
    if (v && r && r.w === undefined) PESO_CAMPOS_.forEach(function (k) { l[k] = v[k]; });
    if (!porto) { l.wx = v ? v.wx : ''; l.wpor = v ? v.wpor : ''; l.wem = v ? v.wem : ''; }
    else if (l.wx) { l.wpor = v && v.wx ? v.wpor : u.nome; l.wem = v && v.wx ? v.wem : agora_(); }
    else { l.wpor = ''; l.wem = ''; }
    if (l.wx) l.w = 'S';
  });
  if (!porto && Lo.some(function (l) { return l.wx && !novas[l.id]; })) throw erro('Este produto tem pesagem exigida pelo porto: só o administrador ou o coordenador pode removê-lo.');
}
/* Movimento que é da descarga (D) ou do embarque (E) de um navio. */
function sentidoMov_(m) {
  var op = String(m.oper || '');
  if (op) return /^Embarcação →/.test(op) ? 'D' : /→ Embarcação/.test(op) ? 'E' : '';
  return m.destino !== 'Embarcação' ? '' : m.finalidade === 'Descarga de Produtos' ? 'D' : m.finalidade === 'Embarque de Produtos' ? 'E' : '';
}
/* Linhas do navio atracado em que entra uma pesagem: mesmo produto e sentido; com mais de uma, o cliente decide. */
function linhasDoMov_(m, L) {
  var s = sentidoMov_(m), p = chaveProd_(produtoPadrao_(m.produto));
  var c = L.filter(function (l) { return l.s === s && chaveProd_(produtoPadrao_(l.p)) === p; });
  if (c.length > 1) { var x = c.filter(function (l) { return l.cli && norm(l.cli) === norm(m.cliente); }); if (x.length) c = x; }
  return c;
}
/* Só derivado das pesagens (nada é gravado aqui): m = toneladas pesadas dos produtos marcados "Sim, tudo"; am = comparação das pesagens de teste. */
function pesoCalc_(o, L) {
  var out = {};
  if (!L.some(function (l) { return l.w === 'S' || l.w === 'A'; })) return out;
  var navio = norm(o.navio), ini = parseData(fmtData(o.atrac).slice(0, 10));
  cadItensBase_('movimentos').forEach(function (m) {
    var kg = Number(m.liquido) || 0;
    if (kg <= 0 || norm(m.embarcacao) !== navio) return;
    var em = parseData(m.pes1_em || m.ent_em);
    if (ini && em && em < ini) return;   /* escala anterior do mesmo navio */
    var c = linhasDoMov_(m, L);
    if (c.length !== 1) { c.forEach(function (l) { (out[l.id] = out[l.id] || {}).amb = 1; }); return; }
    var l = c[0], r = out[l.id] = out[l.id] || {};
    if (m.teste === 'Sim') {
      if (l.w !== 'A') return;
      var a = r.am = r.am || {n: 0, un: 0, d: 0, r: 0}, un = Number(m.teste_un) || 0;
      a.n++; a.un += un; a.r += kg; a.d += Math.round(un * (Number(l.pu) || 0) * 1000);
    } else if (l.w === 'S') r.m = Math.round(((r.m || 0) + kg / 1000) * 1000) / 1000;
  });
  return out;
}
function ncm8_(v) { var d = String(v == null ? '' : v).replace(/\D/g, ''); return d.length === 8 ? d : ''; }   /* NCM de 8 dígitos (Receita Federal); vazio se não for válido */
function normLinhas_(arr, desat) {
  var L = (Array.isArray(arr) ? arr : []).map(normLinha_).filter(function (l) { return l.p; }), usados = {};
  L.forEach(function (l) {
    while (!l.id || usados[l.id]) l.id = 'n' + Utilities.getUuid().replace(/-/g, '').slice(0, 6);
    usados[l.id] = 1;
    if (desat && l.m === '') l.m = 0;   /* na saída, o que não foi movimentado vale 0 */
  });
  return L;
}
function linhasDe_(o) {
  var raw = String(o.cargas == null ? '' : o.cargas).trim(), L = null;
  if (raw) { try { var a = JSON.parse(raw); if (Array.isArray(a)) L = normLinhas_(a, false); } catch (x) { } }
  if (L) return L;
  if (!comCarga_(o.operacao)) return [];
  var sent = /^exportacao/.test(norm(o.operacao)) ? 'E' : 'D', op = String(o.operador || '').trim(), od = String(o.origem_destino || '').trim();
  var prev = toNum(o.ton_prev), mov = o.sit === 'desatracados' ? (toNum(o.ton_final) !== '' ? toNum(o.ton_final) : toNum(o.ton_mov)) : toNum(o.ton_mov);
  L = parseCargaTxt_(o.carga).map(function (r, i) { return {id: 'l' + (i + 1), s: sent, p: r.p, e: r.e, u: r.u, pu: r.pu, teu: r.teu, t: r.t, m: '', cli: '', op: op, od: od}; });
  if (L.length === 1) { if (L[0].t === '' && prev !== '') L[0].t = prev; if (mov !== '') L[0].m = mov; }
  return L.map(normLinha_);
}
function somaLinhas_(L, k) { var t = 0, tem = false; L.forEach(function (l) { if (l[k] !== '') { t += l[k]; tem = true; } }); return tem ? Math.round(t * 1000) / 1000 : ''; }
function sigEstr_(L) { return JSON.stringify(L.map(function (l) { var c = {}; Object.keys(l).forEach(function (k) { if (k !== 'm' && PESO_CAMPOS_.indexOf(k) < 0) c[k] = l[k]; }); return c; })); }
function sigMov_(L) { return JSON.stringify(L.filter(function (l) { return l.m !== ''; }).map(function (l) { return [l.id, l.m]; })); }   /* só conta quem tem toneladas movimentadas: produto novo, sem movimentação, não é mudança de movimentação */
function fmtBR_(x) { var p = String(x).split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return p.join(','); }
function resumoLinhas_(L) {
  return L.map(function (l) { return (l.s === 'D' ? '↓' : l.s === 'E' ? '↑' : '?') + ' ' + l.p + (l.e.length ? '-' + l.e.join('+') : '') + (l.t !== '' ? ' ' + l.t + ' t' : '') + (l.m !== '' ? ' (mov. ' + l.m + ' t)' : '') + (l.cli ? ' · cliente ' + l.cli : '') + (l.op ? ' · ' + l.op : '') + (l.w ? ' · pesa: ' + {S: 'tudo', A: 'só amostra', N: 'não'}[l.w] : '') + (l.wx ? ' (exigência do porto)' : ''); }).join(' | ') || '—';
}
function distintos_(L, k) { var v = []; L.forEach(function (l) { if (l[k] && v.indexOf(l[k]) < 0) v.push(l[k]); }); return v; }
/* Valores das colunas antigas, calculados a partir das linhas. Só devolve o que deve ser (re)escrito. */
function derivarCarga_(L, atual) {
  var D = {};
  if (!L.length) { D.carga = ''; D.ton_prevista = ''; D.ton_movimentada = ''; return D; }   /* sem produtos (serviço ou rascunho): a operação e o operador seguem o que foi informado */
  D.carga = L.map(function (l) {
    var q = []; if (l.u !== '') q.push(fmtBR_(l.u) + ' UN'); if (l.u !== '' && l.pu !== '') q.push(fmtBR_(l.pu) + ' T/UN'); if (l.t !== '') q.push(fmtBR_(l.t) + ' T'); if (l.teu !== '') q.push(fmtBR_(l.teu) + ' TEU');
    return l.p + (l.e.length ? ' (' + l.e.map(function (g) { return EMBS_[embOrdem_(g)][0].toUpperCase(); }).join(' + ') + ')' : '') + (q.length ? ' [' + q.join(' · ') + ']' : '');
  }).join(' / ');
  var d = L.some(function (l) { return l.s === 'D'; }), e = L.some(function (l) { return l.s === 'E'; });
  D.operacao = d && e ? 'IMPORTAÇÃO + EXPORTAÇÃO' : d ? 'IMPORTAÇÃO' : e ? 'EXPORTAÇÃO' : '';
  D.operador = distintos_(L, 'op').join(' / ');
  D.origem_destino = distintos_(L, 'od').join(' / ');
  var st = somaLinhas_(L, 't'), sm = somaLinhas_(L, 'm');
  if (st !== '' && st > 0) D.ton_prevista = st; else if (L.length === 1 || !(toNum(atual.ton_prevista) > 0)) D.ton_prevista = '';   /* várias linhas sem toneladas (registro antigo): mantém o total que já existia */
  if (sm !== '') D.ton_movimentada = sm;                                                                                  /* sem toneladas por produto: não mexe no total já registrado */
  return D;
}
function compactaLinha_(l, publico) {
  var c = {id: l.id, s: l.s, p: l.p};
  ['e', 'u', 'pu', 'teu', 't', 'm', 'cli', 'op', 'od', 'n', 'mb', 'am', 'amb'].concat(PESO_CAMPOS_).forEach(function (k) {
    var v = l[k]; if (publico && (k === 'cli' || k === 'mb' || k === 'am' || k === 'amb' || PESO_CAMPOS_.indexOf(k) >= 0)) return;   /* o cliente só vai para quem entrou */
    if (v === '' || v == null || (Array.isArray(v) && !v.length)) return; c[k] = v;
  });
  return c;
}

/* ---------- utilidades ---------- */
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function tz_() { return ss_().getSpreadsheetTimeZone(); }
function norm(t) { return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
function erro(msg, codigo) { var e = new Error(msg); if (codigo) e.codigo = codigo; return e; }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function sitDe(v) {
  var t = norm(v);
  if (SIT[t]) return t;
  if (/^rascunh/.test(t)) return 'rascunhos';
  if (/^previst|^programad/.test(t)) return 'previstos';
  if (/^fundead|^aguard|^ao largo/.test(t)) return 'fundeados';
  if (/^desatrac/.test(t)) return 'desatracados';
  if (/^atrac/.test(t)) return 'atracados';
  return '';
}
function toNum(v) {
  if (typeof v === 'number') return v;
  var s = String(v == null ? '' : v).trim().replace(/[^\d.,-]/g, ''); if (!s) return '';
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  var n = parseFloat(s); return isNaN(n) ? '' : n;
}
function fmtData(v) {
  if (v instanceof Date) return isNaN(v) ? '' : Utilities.formatDate(v, tz_(), 'dd/MM/yyyy HH:mm');
  v = String(v == null ? '' : v).trim();
  var m = /^(\d\d\/\d\d\/\d{4})(?:[ T](\d\d:\d\d))?/.exec(v);
  if (m) return m[1] + ' ' + (m[2] || '00:00');
  m = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d:\d\d))?/.exec(v);
  return m ? m[3] + '/' + m[2] + '/' + m[1] + ' ' + (m[4] || '00:00') : '';
}
function fmtHora(v) {
  if (v instanceof Date) return isNaN(v) ? '' : Utilities.formatDate(v, tz_(), 'HH:mm');
  var m = /(\d{1,2}):(\d\d)/.exec(String(v == null ? '' : v));
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '';
}
function parseData(s) {
  var m = /^(\d\d)\/(\d\d)\/(\d{4})(?: (\d\d):(\d\d))?/.exec(String(s || '').trim());
  return m ? Utilities.parseDate(m[1] + '/' + m[2] + '/' + m[3] + ' ' + (m[4] || '00') + ':' + (m[5] || '00'), tz_(), 'dd/MM/yyyy HH:mm') : '';
}
function agora_() { return new Date().toISOString(); }

/* ---------- leitura da aba BANCO ---------- */
function layout_(criar) {
  var s = ss_().getSheetByName(ABA); if (!s) throw erro('Não achei a aba ' + ABA + ' na planilha.');
  var vals = s.getDataRange().getValues(), hdr = -1, h = [];
  for (var i = 0; i < Math.min(vals.length, 6); i++) {
    var t = vals[i].map(norm);
    if (t.indexOf('situacao') >= 0 && t.some(function (x) { return /^navio|embarcac/.test(x); })) { hdr = i; h = t; break; }
  }
  if (hdr < 0) throw erro('A primeira linha da aba ' + ABA + ' precisa ter as colunas Situação e Nome da Embarcação.');
  var idx = {}, usados = {}, n = vals[hdr].length;
  COLS.forEach(function (c) {
    for (var j = 0; j < h.length; j++) if (!usados[j] && c[2].test(h[j])) { idx[c[0]] = j; usados[j] = 1; return; }
  });
  if (criar && idx.navio != null && norm(vals[hdr][idx.navio]) === 'navio') s.getRange(hdr + 1, idx.navio + 1).setValue('Nome da Embarcação');   /* planilhas antigas: renomeia o cabeçalho "Navio" */
  if (criar) COLS.forEach(function (c) {
    if (idx[c[0]] == null) { idx[c[0]] = n; s.getRange(hdr + 1, n + 1).setValue(c[1]); n++; }
  });
  return {sheet: s, vals: vals, hdr: hdr, idx: idx, n: n};
}
/* Memória de UMA requisição de lista: cada aba da planilha é lida uma vez só (abrir o Pré-Gate relia o Line-up, os movimentos e as empresas várias vezes). */
var MEMO_ = null;
function memo_(k, f) { if (!MEMO_) return f(); if (!(k in MEMO_)) MEMO_[k] = f(); return MEMO_[k]; }
function ler_() { return memo_('lineup', lerLineup_); }
function lerLineup_() {
  var L = layout_(true), s = L.sheet, I = L.idx, vals = L.vals;
  var itens = [], porId = {}, aviso = {texto: '', r: 0}, semId = [];
  for (var r = L.hdr + 1; r < vals.length; r++) {
    var row = vals[r], a = String(row[I.situacao] == null ? '' : row[I.situacao]).trim(), t = norm(a);
    if (t === 'aviso' || t === 'nota') { if (!aviso.r) { aviso.texto = String(row[I.situacao + 1] || '').trim(); aviso.r = r + 1; } continue; }
    var sit = sitDe(a); if (!sit || !String(row[I.navio] == null ? '' : row[I.navio]).trim()) continue;
    var o = {r: r + 1, sit: sit};
    COLS.forEach(function (c) { var v = row[I[c[0]]]; o[c[0]] = v == null ? '' : v; });
    if (!String(o.id).trim()) { o.id = Utilities.getUuid().replace(/-/g, '').slice(0, 12); semId.push(o); }
    itens.push(o); porId[o.id] = o;
  }
  if (semId.length) {   /* linhas digitadas à mão ganham um ID na primeira leitura (gravação única da coluna inteira) */
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      var n0 = L.hdr + 1, col = [];
      for (var q = n0; q < vals.length; q++) col.push([vals[q][I.id] == null ? '' : vals[q][I.id]]);
      semId.forEach(function (o) { col[o.r - 1 - n0][0] = o.id; });
      s.getRange(n0 + 1, I.id + 1, col.length, 1).setValues(col);
    } finally { lock.releaseLock(); }
  }
  return {sheet: s, idx: I, n: L.n, hdr: L.hdr, itens: itens, porId: porId, aviso: aviso};
}
function paraApi_(o) {
  var sit = o.sit, prevL = sit === 'rascunhos' || sit === 'previstos' || sit === 'fundeados', desat = sit === 'desatracados';
  var d = function (k) { return fmtData(o[k]); }, n = function (k) { return toNum(o[k]); };
  var L = linhasDe_(o), sT = somaLinhas_(L, 't'), sM = somaLinhas_(L, 'm');
  return {
    id: String(o.id), situacao: SIT[sit], navio: String(o.navio).trim(), nacionalidade: String(o.nacionalidade), imo: String(o.imo), cbo: String(o.cbo), nr_atrac: String(o.nr_atrac == null ? '' : o.nr_atrac),
    comprimento: n('comprimento'), tipo_embarcacao: String(o.tipo_embarcacao), dwt: n('dwt'), gt: n('gt'), calado: n('calado'), calado_proa: n('calado_proa'), calado_popa: n('calado_popa'),
    agencia: String(o.agencia), operador: String(o.operador), carga: String(o.carga), operacao: String(o.operacao), origem_destino: String(o.origem_destino),
    porto_anterior: String(o.porto_anterior), proximo_porto: String(o.proximo_porto),
    chegada: prevL ? (d('chegada_conf') || d('prev_chegada') || d('atrac')) : (d('atrac') || d('chegada_conf') || d('prev_chegada')),
    previsao_atracacao: d('prev_atrac'), inicio_operacao: d('inicio_operacao'), fim_operacao: d('fim_operacao'), equipamento: String(o.equipamento || ''), passageiros: n('passageiros'), tripulantes: n('tripulantes'), pax_desemb: n('pax_desemb'), pax_emb: n('pax_emb'), trip_desemb: n('trip_desemb'), trip_emb: n('trip_emb'), pax_transito: n('pax_transito'), trip_transito: n('trip_transito'),
    saida: desat ? (d('desatrac') || d('prev_saida')) : d('prev_saida'),
    contra_bordo_de: String(o.cb_de || ''),
    cais: caisTxt_(prevL ? vazio_(o.prev_cais) ? o.cais : o.prev_cais : vazio_(o.cais) ? o.prev_cais : o.cais),
    ton_prevista: sT !== '' ? sT : n('ton_prev'), ton_movimentada: sM !== '' ? sM : (desat ? (n('ton_final') !== '' ? n('ton_final') : n('ton_mov')) : n('ton_mov')), cargas: L,
    hora_pratico: fmtHora(o.hora_pratico), hora_amarracao: fmtHora(o.hora_amarracao), inicio_manobra: fmtHora(o.inicio_manobra), termino_manobra: fmtHora(o.termino_manobra),
    bordo: String(o.bordo), cabecos: String(o.cabecos), pratico: String(o.pratico), rebocadores: String(o.rebocadores), observacoes: String(o.observacoes), nr_livro: String(o.nr_livro),
    d_hora_pratico: fmtHora(o.d_hora_pratico), d_hora_amarracao: fmtHora(o.d_hora_amarracao), d_inicio_manobra: fmtHora(o.d_inicio_manobra), d_termino_manobra: fmtHora(o.d_termino_manobra),
    d_bordo: String(o.d_bordo), d_calado_proa: n('d_calado_proa'), d_calado_popa: n('d_calado_popa'), d_cabecos: String(o.d_cabecos), d_pratico: String(o.d_pratico), d_rebocadores: String(o.d_rebocadores),
    atualizado_em: String(o.reg_alt || '')
  };
}
function vazio_(v) { return v === '' || v == null; }
function caisTxt_(v) { return vazio_(v) ? '' : (String(v).trim() === '0' ? '00-TA' : String(v).trim()); }   /* na planilha o berço 00-TA costuma estar como 0 */
function colDe_(k, sit) {   /* campo da página + situação -> coluna da planilha */
  switch (k) {
    case 'chegada': return (sit === 'previstos' || sit === 'rascunhos') ? 'prev_chegada' : sit === 'fundeados' ? 'chegada_conf' : 'atrac';
    case 'saida': return sit === 'desatracados' ? 'desatrac' : 'prev_saida';
    case 'cais': return (sit === 'rascunhos' || sit === 'previstos' || sit === 'fundeados') ? 'prev_cais' : 'cais';
    case 'ton_movimentada': return sit === 'desatracados' ? 'ton_final' : 'ton_mov';
    case 'ton_prevista': return 'ton_prev';
    case 'contra_bordo_de': return 'cb_de';
    case 'previsao_atracacao': return 'prev_atrac';
  }
  return k;
}
/* Line-up PÚBLICO: troca o nome real do produto pelo nome popular (campo "Grupo" do cadastro). Só vale para quem não entrou. */
function popular_() {
  var g = gruposProdutos_(), m = {};
  Object.keys(g).forEach(function (k) { m[norm(k)] = g[k]; });
  return function (p) { return m[norm(p)] || p; };
}
/* produtos que ficam com o mesmo nome popular (mesmo sentido, embalagem, operador e procedência) viram uma linha só, somando as quantidades */
function linhasPopulares_(L, pop) {
  var out = [], por = {};
  L.forEach(function (l) {
    var c = {}; Object.keys(l).forEach(function (k) { c[k] = l[k]; });
    c.p = pop(l.p); delete c.cli;
    var k = JSON.stringify([c.s, c.p, c.e, c.op, c.od]), a = por[k];
    if (!a) { por[k] = c; out.push(c); return; }
    ['u', 'teu', 't', 'm'].forEach(function (q) { if (c[q] !== '' && c[q] != null) a[q] = Math.round(((Number(a[q]) || 0) + Number(c[q])) * 1000) / 1000; });
    if (a.pu !== c.pu) a.pu = '';
  });
  return out;
}
function lista_(publico, dias, u) {
  var cfg = cfgLer_();
  if (publico && cfg.publico === false) return {ok: true, porto: PORTO_ID, desativado: true, cfg: cfg, navios: [], links: [], cais: []};   /* line-up público desligado nas configurações */
  var verRasc = !publico && u && (u.admin || u.etapas.indexOf('previsao') >= 0);   /* rascunho nunca vai para o público */
  var d = ler_(), ult = {}; try { ult = JSON.parse(PropertiesService.getScriptProperties().getProperty('ultimo') || '{}'); } catch (x) { }
  var lim = Date.now() - Math.max(1, Math.min(3650, +dias || 3650)) * 864e5, navios = [], ultAlt = 0;
  var pop = publico ? popular_() : null;
  d.itens.forEach(function (o) {
    if (o.sit === 'rascunhos' && !verRasc) return;
    if (o.sit === 'desatracados') { var dt = o.desatrac instanceof Date ? o.desatrac : (o.atrac instanceof Date ? o.atrac : null); if (dt && +dt < lim) return; }   /* histórico antigo fica na planilha, mas não vai para a página */
    var tAlt = +new Date(String(o.reg_alt || '')); if (tAlt > ultAlt) ultAlt = tAlt;   /* data de alteração gravada na própria embarcação */
    var a = paraApi_(o);
    if (o.sit === 'atracados') {   /* o que a balança já pesou entra sozinho no movimentado */
      try {
        var pc = pesoCalc_(o, a.cargas);
        a.cargas.forEach(function (l) { var c = pc[l.id]; if (!c) return; if (c.m > 0) { l.m = c.m; l.mb = 1; } if (c.am) l.am = c.am; if (c.amb) l.amb = 1; });
        var sm = somaLinhas_(a.cargas, 'm'); if (sm !== '') a.ton_movimentada = sm;
      } catch (x) { }
    }
    if (publico) INTERNOS.forEach(function (k) { delete a[k]; });
    if (publico && a.cargas && a.cargas.length) {   /* nem as linhas nem o texto antigo da carga levam o nome real */
      a.cargas = linhasPopulares_(a.cargas, pop);
      a.carga = derivarCarga_(a.cargas, {}).carga;
    } else if (publico && a.carga) a.carga = pop(a.carga);
    a.cargas = (a.cargas || []).map(function (l) { return compactaLinha_(l, publico); });   /* no público, sem o cliente */
    Object.keys(a).forEach(function (k) { if (a[k] === '' || a[k] == null) delete a[k]; });   /* menos dados trafegando */
    navios.push(a);
  });
  return {ok: true, porto: PORTO_ID, aviso: d.aviso.texto, atualizado: (function (m) { return m > 0 ? Utilities.formatDate(new Date(m), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm') : ''; })   /* hora de Brasília, qualquer que seja o fuso configurado na planilha */(Math.max(ult.em ? +new Date(ult.em) || 0 : 0, ultAlt)), responsavel: responsavel_(ult), navios: navios, links: linksLer_(), grupos: publico ? undefined : gruposProdutos_(), produtos: publico ? undefined : catalogo_(true), portos: publico ? undefined : portosUso_(d.itens), paises: paisesExtras_(), embarcacoes: publico ? undefined : embLista_(), cais: caisPublicos_(pop), cfg: cfg, mapa: mapaLer_()};
}
/* Estrutura física dos CAIS, PÚBLICA: berços do cais, comprimento, retroárea, vocação, cabeços (na ordem do cais) e defensas (fixas ou móveis),
   cadastrados em Cadastros > Cais. O Cais é o pai; os berços são os filhos (um cais tem vários berços; um berço pertence a um cais só).
   A embarcação atraca num BERÇO; a tela descobre o cais a partir da lista "b" de cada cais.
   A leitura pública não cria aba nenhuma. Única escrita possível: se só existir a aba antiga CAD_BERCOS, ela é RENOMEADA para CAD_CAIS (migração única, sem perder dados; ver cadAba_). */
function caisPublicos_(pop) {
  var out = [];
  try {
    var dc = cadDef_('cais'), ss = ss_();
    if (!ss.getSheetByName(dc.aba) && !ss.getSheetByName(dc.abaAnt)) return out;
    cadItens_('cais').forEach(function (o) {
      if (o.ativo === 'nao') return;
      var b = String(o.bercos || '').split(/[\s,;]+/).filter(Boolean), c = String(o.cabecos || '').split(/[\s,;]+/).filter(Boolean), d = [];
      try { d = o.defensas ? JSON.parse(o.defensas) : []; } catch (e) { d = []; }
      if (!b.length && !c.length && !d.length) return;
      out.push({n: String(o.nome), b: b, l: o.comp === '' || o.comp == null ? '' : o.comp, c: c, d: d.map(function (x) { return {t: x.t, c: x.c, p: x.p, o: x.o}; }), r: String(o.area || ''), v: pop ? String(o.vocacao || '').split(';').map(function (x) { return pop(x.trim()); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join('; ') : String(o.vocacao || '')});
    });
  } catch (e) { }
  return out;
}
/* Responsável pelo preenchimento (cabeçalho da página): o último usuário que mexeu no sistema, com os contatos atuais da aba USUARIOS. */
function responsavel_(ult) {
  if (!ult || !ult.nome) return null;
  var all = usuarios_(), u = ult.login ? all[ult.login] : null;
  if (!u) Object.keys(all).forEach(function (k) { if (!u && all[k].nome === ult.nome) u = all[k]; });   /* registros antigos, sem login guardado */
  return {nome: ult.nome, cargo: (u && u.cargo) || ult.cargo || '', email: (u && u.email) || '', telefone: (u && u.telefone) || ''};
}
/* cache em pedaços (cada item do cache aceita ~100 KB) */
function cachePut_(chave, txt, seg) {
  var c = CacheService.getScriptCache(), n = Math.ceil(txt.length / 90000), o = {};
  if (n > 20) return;
  for (var i = 0; i < n; i++) o[chave + ':' + i] = txt.slice(i * 90000, (i + 1) * 90000);
  o[chave + ':n'] = String(n); c.putAll(o, seg);
}
function cacheGet_(chave) {
  var c = CacheService.getScriptCache(), n = +c.get(chave + ':n'); if (!n) return null;
  var ks = []; for (var i = 0; i < n; i++) ks.push(chave + ':' + i);
  var o = c.getAll(ks), t = ''; for (var j = 0; j < n; j++) { if (o[ks[j]] == null) return null; t += o[ks[j]]; }
  return t;
}
function cacheChave_(dias) { return 'pub' + (PropertiesService.getScriptProperties().getProperty('gen') || '0') + '_' + dias; }
function cacheLimpa_() { PropertiesService.getScriptProperties().setProperty('gen', String(Date.now())); }   /* a chave nova invalida o cache antigo */

/* ---------- usuários, senhas e sessões ---------- */
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function hash_(senha, salt) { return hex_(Utilities.computeHmacSha256Signature(String(senha), salt)); }
function novoHash_(senha) { var salt = Utilities.getUuid().replace(/-/g, ''); return salt + '$' + hash_(senha, salt); }
function confere_(senha, h) {
  var p = String(h || '').split('$'); if (p.length !== 2) return false;
  var x = hash_(senha, p[0]), ok = x.length === p[1].length, dif = 0;
  for (var i = 0; i < x.length && i < p[1].length; i++) dif |= x.charCodeAt(i) ^ p[1].charCodeAt(i);
  return ok && dif === 0;
}
function etapasDe_(txt) {
  var t = norm(txt), out = t.match(/x_[a-z]+/g) || [];
  if (/todas/.test(t)) return ['previsao', 'fundeio', 'atracacao', 'movimentacao', 'desatracacao'].concat(out);
  if (/pre.?gate/.test(t)) out.push('pregate');
  if (/balanca/.test(t)) out.push('balanca');
  if (/portao/.test(t)) out.push('portao');
  if (/coordenador/.test(t)) out.push('coordenador');
  if (/previs|agend/.test(t)) out.push('previsao');
  if (/largo|fundeio|fundead/.test(t)) out.push('fundeio');
  if (/(^|[^a-z])atrac/.test(t)) out.push('atracacao');
  if (/moviment/.test(t)) out.push('movimentacao');
  if (/desatrac/.test(t)) out.push('desatracacao');
  return out;
}
function usuarios_() {
  var s = ss_().getSheetByName(ABA_USU), out = {}; if (!s) return out;
  var v = s.getDataRange().getValues();
  for (var r = 1; r < v.length; r++) {
    var lg = norm(v[r][0]); if (!lg) continue;
    out[lg] = {login: lg, nome: String(v[r][1] || lg).trim(), cargo: String(v[r][2] || '').trim(), email: String(v[r][3] || '').trim(), etapas: etapasDe_(v[r][4]),
      admin: /^s/.test(norm(v[r][5])), ativo: !/^n/.test(norm(v[r][6])), hash: String(v[r][7] || ''), telefone: String(v[r][8] || '').trim(), r: r + 1};
  }
  return out;
}
function perfil_(u) { return {porto: PORTO_ID, usuario: u.login, nome: u.nome, cargo: u.cargo, email: u.email, telefone: u.telefone, etapas: u.etapas, admin: u.admin}; }
function login_(b) {
  var cache = CacheService.getScriptCache(), lg = norm(b.usuario), fk = 'f:' + lg;
  if (+cache.get(fk) >= 5) throw erro('Muitas tentativas. Aguarde 10 minutos e tente de novo.');
  var u = usuarios_()[lg];
  if (!u || !u.ativo || !confere_(b.senha, u.hash)) { cache.put(fk, String((+cache.get(fk) || 0) + 1), 600); throw erro('Usuário ou senha incorretos.'); }
  cache.remove(fk);
  var tok = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  cache.put('tk:' + tok, lg, 21600);
  log_(u, 'login', '', '', '', '');
  var p = perfil_(u); p.ok = true; p.token = tok; return p;
}
function auth_(token) {
  var cache = CacheService.getScriptCache(), lg = token ? cache.get('tk:' + token) : null;
  var u = lg ? usuarios_()[lg] : null;
  if (!u || !u.ativo) throw erro('Sua sessão expirou. Entre de novo.', 'sessao');
  cache.put('tk:' + token, lg, 21600);
  return u;
}

function alterarSenha_(u, b) {
  if (!confere_(b.atual, u.hash)) throw erro('A senha atual não confere.');
  if (String(b.nova || '').length < 6) throw erro('A nova senha precisa ter pelo menos 6 caracteres.');
  ss_().getSheetByName(ABA_USU).getRange(u.r, 8).setValue(novoHash_(b.nova));
  log_(u, 'trocou a senha', '', '', '', '');
  return {ok: true};
}

/* ---------- permissões ---------- */
function permissao_(u, sitAtual, sitNova) {
  if (u.admin) return {ok: true, todos: true};
  var tem = function (e) { return u.etapas.indexOf(e) >= 0; }, set = {};
  var add = function (e) { CAMPOS_ETAPA[e].forEach(function (k) { set[k] = 1; }); };
  var eNova = ETAPA_DA_SIT[sitNova];
  if (!sitAtual || sitAtual !== sitNova) {      /* criar, ou mover para outra situação: precisa ser responsável pela etapa de destino */
    if (!tem(eNova)) return {ok: false, motivo: 'Você não é responsável pela etapa "' + ETAPA_NOME[eNova] + '", por isso não pode ' + (sitAtual ? 'mover a embarcação para' : 'cadastrar embarcação em') + ' ' + SIT[sitNova] + '.'};
    add(eNova);
    if (sitAtual && tem(ETAPA_DA_SIT[sitAtual])) add(ETAPA_DA_SIT[sitAtual]);
  } else {
    if (tem(eNova)) add(eNova);
    if (sitNova === 'atracados' && tem('movimentacao')) add('movimentacao');
    if (sitNova === 'desatracados' && tem('atracacao')) add('atracacao');
    if (!Object.keys(set).length) return {ok: false, motivo: 'Você não é responsável pela etapa "' + ETAPA_NOME[eNova] + '", por isso não pode alterar esta embarcação.'};
  }
  return {ok: true, set: set};
}

/* ---------- gravação ---------- */
function ehHora_(k) { return /^(d_)?hora_|_manobra$/.test(k); }
function ehNum_(k) { return ['comprimento', 'dwt', 'gt', 'calado', 'calado_proa', 'calado_popa', 'd_calado_proa', 'd_calado_popa', 'ton_prevista', 'ton_movimentada', 'passageiros', 'tripulantes', 'pax_desemb', 'pax_emb', 'trip_desemb', 'trip_emb', 'pax_transito', 'trip_transito'].indexOf(k) >= 0; }
function ehData_(k) { return k === 'chegada' || k === 'saida' || k === 'previsao_atracacao' || k === 'inicio_operacao' || k === 'fim_operacao'; }
function paraCelula_(k, v) {
  v = v == null ? '' : v;
  if (k === 'cargas') return Array.isArray(v) && v.length ? JSON.stringify(v) : '';
  if (ehData_(k)) return parseData(v);
  if (ehHora_(k)) return fmtHora(v);
  if (ehNum_(k)) return toNum(v);
  return String(v).trim();
}
function normCampo_(k, v) {
  if (ehData_(k)) return fmtData(v);
  if (ehHora_(k)) return fmtHora(v);
  if (ehNum_(k)) { var n = toNum(v); return n === '' ? '' : String(n); }
  if (k === 'cais') return caisTxt_(v);
  return String(v == null ? '' : v).trim();
}
function gravarCelula_(s, r, col, ck, valor) {
  var rg = s.getRange(r, col + 1);
  if (DATAS.indexOf(ck) >= 0) rg.setNumberFormat('dd/MM/yyyy HH:mm'); else if (HORAS.indexOf(ck) >= 0) rg.setNumberFormat('@');
  rg.setValue(valor);
}
function colLetra_(n) { var t = ''; while (n > 0) { var m = (n - 1) % 26; t = String.fromCharCode(65 + m) + t; n = Math.floor((n - 1) / 26); } return t; }
/* Regras que evitam erro de cadastro. A página confere o mesmo, mas quem manda é o servidor. */
function comCarga_(op) { return /^(importacao|exportacao)( \+ (importacao|exportacao))?$/.test(norm(op)); }   /* "importação + exportação" = a mesma embarcação descarrega e embarca */
/* Porte: brasileira com menos de LIM_SIMPLES m = registro simplificado (sem praticagem/manobras); o IMO é sempre opcional. Mesma regra da página (edit.js). */
var LIM_SIMPLES = 50;
function brasileira_(nac) { return /^(brasil|brasileir|bra$|br$)/.test(norm(nac)); }
function simples_(nac, comp) { var c = toNum(comp); return brasileira_(nac) && c !== '' && c > 0 && c < LIM_SIMPLES; }
function ms_(s) { var x = parseData(s); return x ? +x : null; }
function validar_(d, o, sitNova, reg, f, mexidos, avancando) {
  var tem = function (k) { return Object.prototype.hasOwnProperty.call(reg, k) && String(reg[k] == null ? '' : reg[k]).trim() !== ''; };
  var mexeu = function (k) { return mexidos.indexOf(k) >= 0; };
  var L = Array.isArray(reg.cargas) ? reg.cargas : (o ? linhasDe_(o) : []);   /* produtos já normalizados */
  if (!f('navio')) throw erro('Escreva o nome da embarcação.');
  if (L.length && sitNova !== 'rascunhos' && (avancando || mexeu('cargas'))) {
    L.forEach(function (l) {
      if (!l.s) throw erro('Escolha descarga ou embarque em "' + l.p + '".');
      if (sitNova === 'previstos' && !(l.t > 0)) throw erro('Informe as toneladas previstas de "' + l.p + '".');
    });
  }
  if (mexeu('cargas')) L.forEach(function (l) { ['t', 'm'].forEach(function (k) { if (l[k] !== '' && (l[k] < 0 || l[k] > 500000)) throw erro('Toneladas de "' + l.p + '" fora do normal (' + l[k] + '). Confira o valor e a vírgula.'); }); if (l.teu !== '' && (l.teu < 0 || l.teu > 100000)) throw erro('TEU de "' + l.p + '" fora do normal (' + l.teu + '). Confira o valor.'); });
  if (avancando) {   /* cadastrando ou avançando de etapa: cada etapa exige o que a define */
    var falta = [], exige = function (ok, nome) { if (!ok) falta.push(nome); };
    if (sitNova === 'previstos') {
      exige(f('agencia'), 'agência'); exige(f('operacao'), 'operação'); exige(f('chegada'), 'previsão de chegada'); exige(f('cais'), 'berço previsto');
      if (comCarga_(f('operacao'))) { exige(f('carga'), 'carga'); exige(f('ton_prevista'), 'toneladas previstas'); }
    }
    if (sitNova === 'fundeados') exige(tem('chegada'), 'data e hora da chegada');
    if (sitNova === 'atracados') { exige(tem('chegada'), 'data e hora da atracação'); exige(tem('cais'), 'berço atracado'); }
    if (sitNova === 'desatracados') {   /* para registrar a saída, os dados fundamentais não podem ficar em branco */
      var simples = simples_(f('nacionalidade'), f('comprimento')), carga = comCarga_(f('operacao'));
      exige(tem('saida'), 'data e hora da saída'); exige(f('cais'), 'berço'); exige(f('navio'), 'embarcação'); exige(f('cbo'), 'CBO (Carimbo)'); exige(f('comprimento'), 'comprimento');
      if (!simples) { exige(f('d_calado_proa'), 'calado de saída (proa)'); exige(f('d_calado_popa'), 'calado de saída (popa)'); }
      exige(f('agencia'), 'agência de navegação'); if (!carga) exige(f('operador'), 'operador portuário'); exige(f('operacao'), 'operação');
      if (carga) {   /* cada produto precisa ter operador e procedência/destino */
        exige(f('carga'), 'carga'); exige(tem('ton_movimentada'), 'tonelagem final (pode ser 0)');
        L.forEach(function (l) { if (!l.op) falta.push('operador de ' + l.p); if (!l.od) falta.push('procedência/destino de ' + l.p); });
      }   /* serviço (sem carga) não tem tonelagem */
      exige(f('porto_anterior'), 'porto anterior'); exige(f('proximo_porto'), 'próximo porto');
    }
    if (falta.length) throw erro('Falta preencher: ' + falta.join(', ') + '.');
  }
  if (mexeu('imo') && f('imo') && !/^\d{6,7}$/.test(f('imo'))) throw erro('IMO inválido: use só números (6 ou 7 dígitos).');
  ['cabecos', 'd_cabecos'].forEach(function (k) {   /* cabeços do cais são números fixos: só números separados por vírgula */
    if (mexeu(k) && f(k) && !/^\d{1,3}(\s*,\s*\d{1,3})*$/.test(f(k))) throw erro('Cabeços inválidos: use só números separados por vírgula (ex.: 47, 50, 53, 57).');
  });
  if (mexeu('nr_atrac') && f('nr_atrac') && !/^[A-Za-z0-9\/.\-]{1,15}$/.test(f('nr_atrac'))) throw erro('Número da atracação inválido: até 15 letras ou números, sem espaços.');
  if (mexeu('cbo') && f('cbo')) {
    if (!/^\d{4}\/\d{2}$/.test(f('cbo'))) throw erro('CBO inválido: use o formato 0000/26 (quatro dígitos, barra e o ano).');
    d.itens.forEach(function (x) { if ((!o || x.id !== o.id) && String(x.cbo).trim() === f('cbo')) throw erro('O CBO ' + f('cbo') + ' já está registrado para ' + String(x.navio).trim() + '.'); });
  }
  if (mexeu('tipo_embarcacao') && f('tipo_embarcacao') !== '' && TIPOS_EMB.indexOf(f('tipo_embarcacao')) < 0) throw erro('Tipo de embarcação inválido. Escolha um da lista.');
  var faixa = {passageiros: [0, 10000, 'Passageiros'], tripulantes: [0, 3000, 'Tripulantes'], pax_desemb: [0, 10000, 'Desembarque de passageiros'], pax_emb: [0, 10000, 'Embarque de passageiros'], trip_desemb: [0, 3000, 'Desembarque de tripulantes'], trip_emb: [0, 3000, 'Embarque de tripulantes'], pax_transito: [0, 10000, 'Passageiros em trânsito'], trip_transito: [0, 3000, 'Tripulantes em trânsito'], dwt: [100, 600000, 'Porte bruto (DWT)'], gt: [10, 400000, 'Arqueação bruta (GT)'], comprimento: [5, 450, 'Comprimento'], calado: [0.5, 25, 'Calado'], calado_proa: [0.5, 25, 'Calado proa'], calado_popa: [0.5, 25, 'Calado popa'], d_calado_proa: [0.5, 25, 'Calado proa na saída'], d_calado_popa: [0.5, 25, 'Calado popa na saída'], ton_prevista: [0, 500000, 'Toneladas previstas'], ton_movimentada: [0, 500000, 'Toneladas movimentadas']};
  Object.keys(faixa).forEach(function (k) {
    if (!mexeu(k) || f(k) === '') return;
    var n = toNum(f(k)); if (n === '' || n < faixa[k][0] || n > faixa[k][1]) throw erro(faixa[k][2] + ' fora do normal (' + String(f(k)) + '). Confira o valor e a vírgula.');
  });
  if (mexeu('saida') || mexeu('chegada')) {
    var c = ms_(f('chegada')), s = ms_(f('saida'));
    if (c && s && s < c) throw erro(sitNova === 'desatracados' ? 'A saída não pode ser antes da atracação.' : 'A previsão de saída não pode ser antes da ' + (sitNova === 'atracados' ? 'atracação' : 'chegada') + '.');
  }
  if (mexeu('inicio_operacao') || mexeu('fim_operacao') || mexeu('chegada') || mexeu('saida')) {   /* horários da operação: início ≥ atracação, fim ≥ início, fim ≤ saída */
    var io = ms_(f('inicio_operacao')), fo = ms_(f('fim_operacao')), at = (sitNova === 'atracados' || sitNova === 'desatracados') ? ms_(f('chegada')) : null, sd = sitNova === 'desatracados' ? ms_(f('saida')) : null;
    if (io && at && io < at) throw erro('O início da operação não pode ser antes da atracação.');
    if (io && fo && fo < io) throw erro('O fim da operação não pode ser antes do início.');
    if (fo && at && fo < at) throw erro('O fim da operação não pode ser antes da atracação.');
    if (fo && sd && fo > sd) throw erro('O fim da operação não pode ser depois da saída.');
  }
  if ((!o || mexeu('navio') || mexeu('imo') || avancando) && sitNova !== 'desatracados') {   /* a mesma embarcação não pode estar duas vezes em andamento */
    var nn = norm(f('navio')), im = f('imo');
    d.itens.forEach(function (x) {
      if ((o && x.id === o.id) || x.sit === 'desatracados') return;
      var xi = String(x.imo).trim();
      if ((norm(x.navio) === nn && !(im && xi && im !== xi)) || (im && xi === im)) throw erro('Já existe "' + String(x.navio).trim() + '" em andamento (' + SIT_ROT[x.sit] + '). Abra esse registro em vez de criar outro.');
    });
  }
}
function salvar_(u, reg) {
  reg = reg || {};
  if (reg.navio != null) reg.navio = String(reg.navio).replace(/\s+/g, ' ').trim();
  var sitNova = sitDe(reg.situacao); if (!sitNova) throw erro('Escolha a situação da embarcação.');
  var d = ler_(), I = d.idx, o = null, sitAtual = null;
  if (reg.id) {
    o = d.porId[reg.id]; if (!o) throw erro('Embarcação não encontrada (talvez outra pessoa a tenha excluído). Atualize a página.');
    if (String(reg.versao || '') !== String(o.reg_alt || '')) throw erro('Esta embarcação foi alterada' + (o.atualizado_por ? ' por ' + o.atualizado_por : '') + ' depois que você abriu o formulário. Feche, abra de novo e refaça a alteração.');
    sitAtual = o.sit;
  }
  var perm = permissao_(u, sitAtual, sitNova); if (!perm.ok) throw erro(perm.motivo);
  var voltou = !!(sitAtual && ORDEM[sitNova] < ORDEM[sitAtual]);
  if (voltou && !u.admin && !(sitAtual === 'previstos' && sitNova === 'rascunhos')) throw erro('Só administradores podem voltar uma embarcação para uma etapa anterior.');
  var atual = o ? paraApi_(o) : {}, mudouSit = !!(sitAtual && sitAtual !== sitNova), trocas = [], mexidos = [];
  var Ln = null, Lo = o ? linhasDe_(o) : [];
  if (!Object.prototype.hasOwnProperty.call(reg, 'cargas') && mudouSit && sitNova === 'desatracados' && Lo.some(function (l) { return l.w === 'S'; })) reg.cargas = linhasDe_(o);   /* na saída, o total da balança fica gravado */
  if (Object.prototype.hasOwnProperty.call(reg, 'cargas')) {   /* produtos: quem só tem "movimentação" mexe nas toneladas movimentadas, não na estrutura (produto, cliente, operador...) */
    Ln = normLinhas_(reg.cargas, sitNova === 'desatracados');
    pesoConfere_(u, reg.cargas, Ln, Lo);
    var Lp = Lo;
    if (sitAtual === 'atracados') {   /* produto "pesa tudo": vale a balança, não o que a tela mandou */
      var pc = pesoCalc_(o, Ln);
      Lp = Lo.map(function (x) { var c = {}; Object.keys(x).forEach(function (k) { c[k] = x[k]; }); if (pc[c.id] && pc[c.id].m > 0) c.m = pc[c.id].m; return c; });
      Ln.forEach(function (l) { if (pc[l.id] && pc[l.id].m > 0) { l.m = pc[l.id].m; Lp.forEach(function (x) { if (x.id === l.id) x.m = l.m; }); } });
    }
    Ln.forEach(function (l) {   /* lista fechada: produto fora do catálogo só passa se já era daquela embarcação (registro antigo) */
      if (noCatalogo_(l.p) || Lo.some(function (x) { return x.p === l.p; })) return;
      var m = nomeProdutoOk_(l.p);
      throw erro(/Cadastre um produto de cada vez/.test(m) ? '"' + l.p + '" junta mais de um produto. Use "Adicionar produto": cada produto fica em uma linha, com seu operador e seu cliente.' : 'O produto "' + l.p + '" não está na lista. Escolha um da lista ou cadastre o produto novo (um de cada vez).');
    });
    var velhosP = [atual.porto_anterior, atual.proximo_porto, atual.origem_destino].concat(Lo.map(function (x) { return x.od; }));   /* lista fechada de portos: o que já era da embarcação continua valendo */
    Ln.forEach(function (l) { l.od = portosGarantir_(l.od, velhosP); });
    var velhosO = Lo.map(function (x) { return x.op; }).concat(String(atual.operador || '').split(' / '));   /* lista fechada de operadores: o que já era da embarcação continua valendo */
    Ln.forEach(function (l) { l.op = operadorGarantir_(l.op, velhosO); });
    if (sigEstr_(Ln) !== sigEstr_(Lo) && !perm.todos && !perm.set.cargas) throw erro('Você não tem permissão para alterar "Produtos" nesta etapa.');
    if (sigMov_(Ln) !== sigMov_(Lp) && !perm.todos && !perm.set.ton_movimentada) throw erro('Você não tem permissão para alterar "Toneladas movimentadas" nesta etapa.');
    if (sigPes_(Ln) !== sigPes_(Lo) && !perm.todos && !perm.set.cargas && !perm.set.ton_movimentada) throw erro('Você não tem permissão para alterar "Vai pesar?" nesta etapa.');
  }
  TODOS.forEach(function (k) {
    if (k === 'cargas' || !Object.prototype.hasOwnProperty.call(reg, k)) return;
    var novo = normCampo_(k, reg[k]), velho = o ? normCampo_(k, atual[k]) : '';
    if (k === 'operador' && novo !== '' && novo !== velho) { reg[k] = operadorGarantir_(novo, String(atual.operador || '').split(' / ')); novo = normCampo_(k, reg[k]); }
    if ((k === 'porto_anterior' || k === 'proximo_porto') && novo !== '' && novo !== velho) { reg[k] = portosGarantir_(novo, [velho]); novo = normCampo_(k, reg[k]); }
    var forcar = mudouSit && (k === 'chegada' || k === 'saida' || k === 'cais' || k === 'ton_movimentada') && novo !== '' && String(o[colDe_(k, sitNova)]) === '';
    if (novo === velho && !forcar) return;
    if (!perm.todos && !perm.set[k]) throw erro('Você não tem permissão para alterar "' + ROTULO[k] + '" nesta etapa.');
    mexidos.push(k);
    if (novo !== velho) trocas.push(ROTULO[k] + ': ' + (velho || '—') + ' → ' + (novo || '—'));
  });
  if (Ln) {   /* colunas antigas (Carga, Modalidade, Operador, Tonelagens, Procedência) calculadas a partir dos produtos: o servidor é quem soma */
    var Dv = derivarCarga_(Ln, atual); reg.cargas = Ln;
    Object.keys(Dv).forEach(function (k) { reg[k] = Dv[k]; });
    ['cargas'].concat(Object.keys(Dv)).forEach(function (k) {
      var novo, velho;
      if (k === 'cargas') { novo = sigEstr_(Ln) + sigMov_(Ln) + sigPes_(Ln); velho = sigEstr_(Lo) + sigMov_(Lo) + sigPes_(Lo); }
      else { novo = normCampo_(k, reg[k]); velho = o ? normCampo_(k, atual[k]) : ''; }
      var forcar = k === 'ton_movimentada' && mudouSit && novo !== '' && String(o[colDe_(k, sitNova)]) === '';
      if (novo === velho && !forcar) return;
      if (mexidos.indexOf(k) < 0) mexidos.push(k);
      if (k === 'cargas') trocas.push('Produtos: ' + resumoLinhas_(Lo) + ' → ' + resumoLinhas_(Ln));
    });
  }
  var f = function (k) { return Object.prototype.hasOwnProperty.call(reg, k) ? String(reg[k] == null ? '' : reg[k]).trim() : String(atual[k] == null ? '' : atual[k]).trim(); };
  validar_(d, o, sitNova, reg, f, mexidos, !o || (mudouSit && !voltou));
  if (o && !mexidos.length && !mudouSit) return {ok: true, semMudanca: true};
  if (mudouSit) trocas.unshift('Situação: ' + SIT[sitAtual] + ' → ' + SIT[sitNova]);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var agora = agora_(), id = o ? o.id : Utilities.getUuid().replace(/-/g, '').slice(0, 12), s = d.sheet;
    if (o) {
      var chk = s.getRange(o.r, I.reg_alt + 1).getValue();
      if (String(chk || '') !== String(o.reg_alt || '')) throw erro('Outra pessoa acabou de alterar esta embarcação. Feche, abra de novo e refaça a alteração.');
      mexidos.forEach(function (k) { var ck = colDe_(k, sitNova); gravarCelula_(s, o.r, I[ck], ck, paraCelula_(k, reg[k])); });
      s.getRange(o.r, I.situacao + 1).setValue(SIT[sitNova]);
      if (mudouSit) s.getRange(o.r, I.aba_origem + 1).setValue(sitNova.toUpperCase());
      s.getRange(o.r, I.reg_alt + 1).setValue(agora); s.getRange(o.r, I.atualizado_por + 1).setValue(u.nome);
    } else {
      var arr = []; for (var i = 0; i < d.n; i++) arr.push('');
      arr[I.id] = id; arr[I.situacao] = SIT[sitNova]; arr[I.reg_alt] = agora; arr[I.atualizado_por] = u.nome;
      mexidos.forEach(function (k) { var ck = colDe_(k, sitNova); arr[I[ck]] = paraCelula_(k, reg[k]); });
      arr[I.aba_origem] = sitNova.toUpperCase();
      var cL = function (k) { return colLetra_(I[k] + 1); };
      var nr = s.getLastRow() + 1;
      arr[I.saldo] = ('=IF(AND(ISNUMBER(' + cL('ton_prev') + nr + '),ISNUMBER(' + cL('ton_mov') + nr + ')),' + cL('ton_prev') + nr + '-' + cL('ton_mov') + nr + ',"")');   /* a fórmula já vai junto na linha nova */
      s.appendRow(arr);
      var datas = mexidos.map(function (k) { return colDe_(k, sitNova); }).filter(function (ck) { return DATAS.indexOf(ck) >= 0; }).map(function (ck) { return colLetra_(I[ck] + 1) + nr; });
      if (datas.length) s.getRangeList(datas).setNumberFormat('dd/MM/yyyy HH:mm');   /* uma chamada só para todas as datas */
    }
    marcarAtualizacao_(u, agora);
    cacheLimpa_();
    log_(u, o ? 'alterou' : 'cadastrou', id, f('navio'), SIT[sitNova], trocas.join(' | '));
    var doNavio = ['navio', 'imo'].concat(EMB_CAMPOS_);
    if (sitNova !== 'rascunhos' && (!o || mudouSit || mexidos.some(function (k) { return doNavio.indexOf(k) >= 0; }))) {
      try { embDaEscala_(u, f); } catch (e) { log_(u, 'falha no cadastro de embarcações', id, f('navio'), SIT[sitNova], String(e.message || e)); }
    }
    if (mudouSit && sitNova === 'desatracados') { try { marcarRetificacao_(id); cacheLimpa_(); } catch (e) { log_(u, 'falha ao marcar retificação', id, f('navio'), SIT[sitNova], String(e.message || e)); } }
    return {ok: true, id: id, navio: navioSalvo_(d, o ? o.r : nr, sitNova)};
  } finally { lock.releaseLock(); }
}
function navioSalvo_(d, linha, sit) {   /* só a linha gravada, no mesmo formato da lista: a tela atualiza sem esperar a releitura */
  try {
    var row = d.sheet.getRange(linha, 1, 1, d.n).getValues()[0], o = {r: linha, sit: sit};
    COLS.forEach(function (c) { var v = row[d.idx[c[0]]]; o[c[0]] = v == null ? '' : v; });
    var a = paraApi_(o);
    a.cargas = (a.cargas || []).map(function (l) { return compactaLinha_(l, false); });
    Object.keys(a).forEach(function (k) { if (a[k] === '' || a[k] == null) delete a[k]; });
    return a;
  } catch (x) { return null; }   /* a gravação já deu certo: não transformar isso em erro */
}
function excluir_(u, b) {
  var d = ler_(), o = d.porId[b.id]; if (!o) throw erro('Embarcação não encontrada.');
  var descarte = o.sit === 'rascunhos' && u.etapas.indexOf('previsao') >= 0;
  if (!u.admin && !descarte) throw erro('Só administradores podem excluir embarcações. Para encerrar uma embarcação, registre a desatracação.');
  if (String(b.versao || '') !== String(o.reg_alt || '')) throw erro('Esta embarcação foi alterada depois que você abriu a tela. Atualize e tente de novo.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    d.sheet.deleteRow(o.r);
    marcarAtualizacao_(u);
    cacheLimpa_();
    log_(u, 'excluiu', o.id, String(o.navio), SIT[o.sit], '');
  } finally { lock.releaseLock(); }
  return {ok: true};
}
function salvarAviso_(u, b) {
  if (!(u.admin || u.etapas.indexOf('previsao') >= 0 || u.etapas.indexOf('atracacao') >= 0)) throw erro('Você não tem permissão para alterar o Comunicado Importante.');
  var d = ler_(), s = d.sheet, txt = String(b.texto || '').trim(), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (d.aviso.r) s.getRange(d.aviso.r, d.idx.situacao + 2).setValue(txt);
    else { var arr = []; for (var i = 0; i < d.n; i++) arr.push(''); arr[d.idx.situacao] = 'AVISO'; arr[d.idx.situacao + 1] = txt; s.appendRow(arr); }
    marcarAtualizacao_(u);   /* o Comunicado Importante também atualiza a data */
    cacheLimpa_();
    log_(u, 'alterou o Comunicado Importante', '', '', '', txt.slice(0, 300));
  } finally { lock.releaseLock(); }
  return {ok: true};
}
/* ---------- Acesso rápido (atalhos do rodapé) ----------
   Ficam na aba LINKS (criada na primeira vez que o administrador salva): Nome | Descrição | Endereço | Etiqueta | Ícone.
   A ordem das linhas é a ordem na página. Aba vazia ou inexistente = a página usa os atalhos que já vêm no index.html.
   Tudo é conferido de novo na leitura, porque a aba também pode ser editada à mão: só endereço http(s) e ícone da pasta assets/links. */
function linkOk_(l) {
  var url = String(l.url || '').trim(), ic = String(l.icone || '').trim(), nome = txt_(l.nome, 60);
  if (!nome || !/^https?:\/\/[^\s<>"']+$/i.test(url) || url.length > 500) return null;
  if (ic && !/^assets\/links\/[a-z0-9_-]+\.(png|svg|webp|jpg)$/i.test(ic)) ic = '';
  return {nome: nome, desc: txt_(l.desc, 140), url: url, etiqueta: txt_(l.etiqueta, 40), icone: ic};
}
function linksLer_() {
  try {
    var s = ss_().getSheetByName(ABA_LINKS); if (!s || s.getLastRow() < 2) return [];
    var out = [];
    s.getRange(2, 1, s.getLastRow() - 1, 5).getValues().forEach(function (r) {
      var l = linkOk_({nome: r[0], desc: r[1], url: r[2], etiqueta: r[3], icone: r[4]}); if (l) out.push(l);
    });
    return out;
  } catch (x) { return []; }
}
function salvarLinks_(u, b) {
  if (!u.admin) throw erro('Só o administrador pode alterar o Acesso rápido.');
  var ss = ss_(), s = ss.getSheetByName(ABA_LINKS), lista = [];
  if (!b.restaurar) {
    var arr = b.links; if (!Array.isArray(arr) || !arr.length) throw erro('Mantenha pelo menos um atalho (ou use Restaurar padrão).');
    if (arr.length > 30) throw erro('No máximo 30 atalhos.');
    arr.forEach(function (x, i) {
      var l = linkOk_(x || {});
      if (!l) throw erro('Atalho ' + (i + 1) + ': escreva o nome e um endereço que comece com http:// ou https://.');
      lista.push(l);
    });
  }
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (!s) { s = ss.insertSheet(ABA_LINKS); s.appendRow(['Nome', 'Descrição', 'Endereço', 'Etiqueta', 'Ícone']); s.setFrozenRows(1); s.setColumnWidth(3, 360); }
    if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 5).clearContent();
    if (lista.length) {
      var rg = s.getRange(2, 1, lista.length, 5);
      rg.setNumberFormat('@');   /* tudo como texto: nada que comece com = vira fórmula */
      rg.setValues(lista.map(function (l) { return [l.nome, l.desc, l.url, l.etiqueta, l.icone]; }));
    }
    cacheLimpa_();
    log_(u, b.restaurar ? 'restaurou o Acesso rápido' : 'alterou o Acesso rápido', '', '', '', b.restaurar ? 'voltou aos atalhos padrão' : lista.length + ' atalhos: ' + lista.map(function (l) { return l.nome; }).join(' | '));
  } finally { lock.releaseLock(); }
  return {ok: true, links: lista};
}

/* ---------- Configurações gerais do porto (aba CONFIG: Chave | Valor) ----------
   Nome, endereço, contatos, responsável, se o line-up público está liberado, se o fundo animado está ligado (agua: sim/não), o logotipo e as cores do porto (cor_principal, cor_destaque).
   Aba ausente = o site usa os valores de js/portos-config.js. O administrador edita pelo site (Configurações);
   a aba também pode ser editada à mão, porque tudo é conferido de novo na leitura.
   O logotipo é guardado como imagem em texto (data URI) repartida em linhas logo_0, logo_1... (nada de Drive, nenhuma permissão nova). */
var CFG_TXT = {nome: 60, endereco: 200, telefones: 120, setor: 120, emails: 160};
var LOGO_MAX = 150000, LOGO_PEDACO = 45000;
function cfgBruto_() {
  var s = ss_().getSheetByName(ABA_CONFIG), o = {}; if (!s || s.getLastRow() < 2) return o;
  s.getRange(2, 1, s.getLastRow() - 1, 2).getValues().forEach(function (r) { var k = String(r[0] == null ? '' : r[0]).trim(); if (k) o[k] = String(r[1] == null ? '' : r[1]); });
  return o;
}
function cfgLer_() {
  var b = cfgBruto_(), o = {};
  Object.keys(CFG_TXT).forEach(function (k) { if (k in b) o[k] = txt_(b[k], CFG_TXT[k]); });
  if ('resp_nome' in b) o.resp = {nome: txt_(b.resp_nome, 80), cargo: txt_(b.resp_cargo, 80), email: txt_(b.resp_email, 120), telefone: txt_(b.resp_telefone, 40)};
  ['peso_min', 'peso_max'].forEach(function (k) { if (k in b) o[k] = String(toNum(b[k])); });
  o.publico = String(b.publico == null || b.publico === '' ? 'sim' : b.publico).trim().toLowerCase().charAt(0) !== 'n';
  /* Balança × Portão Principal (Configurações > Balança): ligadas, a menos que estejam "não" */
  ['bal_ent_auto', 'bal_sai_auto'].forEach(function (k) { o[k] = String(b[k] == null || b[k] === '' ? 'sim' : b[k]).trim().toLowerCase().charAt(0) !== 'n'; });
  o.agua = String(b.agua == null || b.agua === '' ? 'sim' : b.agua).trim().toLowerCase().charAt(0) !== 'n';   /* fundo animado do site: ligado, a menos que esteja "não" */
  o.logo_v = b.logo_0 ? txt_(b.logo_v, 30) : '';
  var cp = String(b.cor_principal == null ? '' : b.cor_principal).trim(), cd = String(b.cor_destaque == null ? '' : b.cor_destaque).trim();
  if (corOk_(cp) && corOk_(cd) && corContraste_(cp) >= 4.5 && corSobria_(cp, 'p') && corSobria_(cd, 'd')) o.cores = {principal: cp.toUpperCase(), destaque: cd.toUpperCase()};   /* vazio ou inválido = o site usa as cores padrão */
  return o;
}
/* Cores do porto: duas cores (#RRGGBB). A principal precisa aguentar texto branco (cabeçalho e botões): contraste mínimo 4,5. */
function corOk_(c) { return /^#[0-9a-fA-F]{6}$/.test(String(c || '')); }
/* Visual premium: só tons suaves e sóbrios (o mesmo limite de js/cores.js). O azul padrão do DockPort é aceito como está. */
function corSobria_(c, papel) {
  c = String(c).toUpperCase();
  if (c === (papel === 'p' ? '#1B4A7C' : '#6B9FD0')) return true;
  var v = [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16) / 255; });
  var mx = Math.max(v[0], v[1], v[2]), mn = Math.min(v[0], v[1], v[2]), l = (mx + mn) / 2, s = mx === mn ? 0 : (l > 0.5 ? (mx - mn) / (2 - mx - mn) : (mx - mn) / (mx + mn));
  return papel === 'p' ? (s <= 0.43 && l >= 0.13 && l <= 0.39) : (s <= 0.39 && l >= 0.57 && l <= 0.83);
}
function corContraste_(c) {
  var l = [1, 3, 5].map(function (i) { var v = parseInt(c.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 1.05 / (0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] + 0.05);
}
function logoLer_() {
  var b = cfgBruto_(), d = '', i = 0;
  while (('logo_' + i) in b && i < 8) { d += b['logo_' + i]; i++; }
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(d) || d.length > LOGO_MAX) return {ok: true, v: '', data: ''};
  return {ok: true, v: txt_(b.logo_v, 30), data: d};
}
function emailOk_(e) { return /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(e); }
function cfgSalvar_(u, b) {
  if (!u.admin) throw erro('Só o administrador pode alterar as configurações do porto.');
  var v = {};
  v.nome = txt_(b.nome, CFG_TXT.nome); if (!v.nome) throw erro('Escreva o nome do porto.');
  v.endereco = txt_(b.endereco, CFG_TXT.endereco); v.telefones = txt_(b.telefones, CFG_TXT.telefones); v.setor = txt_(b.setor, CFG_TXT.setor);
  v.emails = txt_(b.emails, CFG_TXT.emails);
  if ('peso_min' in b) { v.peso_min = String(toNum(b.peso_min)); v.peso_max = String(toNum(b.peso_max)); }
  v.emails.split(/[,;\s]+/).forEach(function (e) { if (e && !emailOk_(e)) throw erro('O e-mail "' + e + '" não parece válido.'); });
  v.resp_nome = txt_(b.resp_nome, 80); v.resp_cargo = txt_(b.resp_cargo, 80); v.resp_email = txt_(b.resp_email, 120); v.resp_telefone = txt_(b.resp_telefone, 40);
  if (v.resp_email && !emailOk_(v.resp_email)) throw erro('O e-mail do responsável não parece válido.');
  if (v.resp_telefone && !/^[0-9()+\-.\s]+$/.test(v.resp_telefone)) throw erro('O telefone do responsável deve ter só números, espaços, parênteses, + e -.');
  v.publico = b.publico ? 'sim' : 'não';
  ['bal_ent_auto', 'bal_sai_auto'].forEach(function (k) { if (k in b) v[k] = b[k] ? 'sim' : 'não'; });
  if ('agua' in b) v.agua = b.agua ? 'sim' : 'não';   /* só mexe se a tela mandou (páginas antigas não desligam o fundo sem querer) */
  if ('cor_principal' in b || 'cor_destaque' in b) {   /* só mexe nas cores se a tela mandou (páginas antigas, sem o campo, não apagam as cores) */
    var cp = String(b.cor_principal || '').trim().toUpperCase(), cd = String(b.cor_destaque || '').trim().toUpperCase();
    if (cp || cd) {
      if (!corOk_(cp) || !corOk_(cd)) throw erro('Escolha as duas cores do porto no formato #RRGGBB.');
      if (!corSobria_(cp, 'p') || !corSobria_(cd, 'd')) throw erro('Escolha tons suaves e sóbrios: cores muito fortes não combinam com o visual do sistema.');
      if (corContraste_(cp) < 4.5) throw erro('A cor principal é clara demais: o texto branco do cabeçalho e dos botões ficaria ilegível. Escolha um tom mais escuro.');
    }
    v.cor_principal = cp; v.cor_destaque = cd;   /* vazio = volta às cores padrão */
  }
  var logo = null;
  if (b.logo) {
    logo = String(b.logo);
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(logo)) throw erro('Logotipo inválido. Use uma imagem PNG, JPG ou WebP.');
    if (logo.length > LOGO_MAX) throw erro('O logotipo ficou grande demais. Escolha uma imagem mais simples ou menor.');
  }
  var ss = ss_(), s = ss.getSheetByName(ABA_CONFIG), lock = LockService.getScriptLock(); lock.waitLock(20000);
  var antes = cfgBruto_();
  try {
    if (!s) { s = ss.insertSheet(ABA_CONFIG); s.appendRow(['Chave', 'Valor']); s.setFrozenRows(1); s.setColumnWidth(1, 160); s.setColumnWidth(2, 420); }
    var rows = [], mapa = {};
    if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 2).getValues().forEach(function (r) { var k = String(r[0] == null ? '' : r[0]).trim(); if (k) rows.push([k, String(r[1] == null ? '' : r[1])]); });
    function reindexa() { mapa = {}; rows.forEach(function (r, i) { mapa[r[0]] = i; }); }
    function poe(k, val) { if (k in mapa) rows[mapa[k]][1] = val; else { mapa[k] = rows.length; rows.push([k, val]); } }
    if (logo || b.logo_remover) { rows = rows.filter(function (r) { return r[0].indexOf('logo_') !== 0; }); }
    reindexa();
    Object.keys(v).forEach(function (k) { poe(k, v[k]); });
    if (logo) {
      for (var i = 0, n = 0; i < logo.length; i += LOGO_PEDACO, n++) poe('logo_' + n, logo.substr(i, LOGO_PEDACO));
      poe('logo_v', String(Date.now()));
    }
    if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 2).clearContent();
    var rg = s.getRange(2, 1, rows.length, 2); rg.setNumberFormat('@'); rg.setValues(rows);
    cacheLimpa_();
    var mud = Object.keys(v).filter(function (k) { return String(antes[k] == null ? '' : antes[k]) !== v[k]; });
    if (logo) mud.push('logotipo'); if (b.logo_remover) mud.push('logotipo (voltou ao padrão)');
    log_(u, 'alterou as configurações do porto', '', '', '', mud.length ? 'campos: ' + mud.join(', ') : 'sem mudanças');
  } finally { lock.releaseLock(); }
  return {ok: true, cfg: cfgLer_()};
}

/* ---------- Mapa do porto ----------
   O desenho é um dado de cada porto, guardado na planilha (nada fixo no código):
   Aba MAPA (Chave | Valor): 'layout' (JSON), 'layout_v', 'layout_por' e as últimas versões 'hist_1'..'hist_5'.
   Aba MAPA_IMG (Chave | Valor): a imagem de fundo de cada mapa enviada pelo administrador, em texto (data URI), repartida em <id>_0, <id>_1... + <id>_v.
   A imagem fica à parte para não pesar a cada leitura da página: só é baixada quando a versão muda.
   Formato (v2): {v:2, mapas:[{id, nome, w, h, img, imgv, pxm, linhas:[{id, nome, agua, num, cais:[[x,y]..], bercos:[{n, l, cab:[{n,m}], def:[{t,m,o}]}], cortes:[..]}]}]}
   - CAIS (pai) e BERÇO (filho): na tela do editor, cada item de "linhas" é um CAIS (nome = nome do cais; "cais" = os pontos do desenho da borda dele) e
     "bercos" são os berços desse cais, em sequência. Berço = o lugar da embarcação. Os nomes dos campos salvos (linhas, cais, bercos) não mudaram,
     para o desenho já salvo continuar valendo. O nome do cais deve ser o mesmo de Cadastros > Cais.
   - O Editor do mapa NÃO cria cais, trechos, berços nem cabeços: cada linha é um TRECHO de um cais cadastrado (nome = cais de Cadastros > Cais; trecho = um dos "Trechos de cais"
     dele; vazio = trecho único) e os berços/comprimentos vêm do cadastro (conferido em mapaConfereCadastro_). O editor só desenha: traço, divisões, escala e imagem.
   - l = comprimento do berço em metros (vem de Cadastros > Berços); cab.m e def.m = posição em metros a partir do começo do berço, no sentido da linha.
   - num = numeração dos cabeços do cais: 'continua' (o mesmo número não se repete no cais) ou 'berco' (recomeça em cada berço).
   Sem desenho salvo, o site usa o de fábrica de js/mapa.js (hoje só o do Porto A). O desenho antigo (uma linha só, v1) é convertido na leitura. */
var ABA_MAPA = 'MAPA', ABA_MAPA_IMG = 'MAPA_IMG', MAPA_JSON_MAX = 40000, MAPA_IMG_MAX = 450000, MAPA_IMG_PEDACO = 45000;
function kvLer_(aba) {
  var s = ss_().getSheetByName(aba), o = {}; if (!s || s.getLastRow() < 2) return o;
  s.getRange(2, 1, s.getLastRow() - 1, 2).getValues().forEach(function (r) { var k = String(r[0] == null ? '' : r[0]).trim(); if (k) o[k] = String(r[1] == null ? '' : r[1]); });
  return o;
}
function kvGravar_(aba, o, larguraB) {   /* regrava a aba inteira (cria se não existir); tudo como texto */
  var ss = ss_(), s = ss.getSheetByName(aba);
  if (!s) { s = ss.insertSheet(aba); s.appendRow(['Chave', 'Valor']); s.setFrozenRows(1); s.setColumnWidth(1, 160); s.setColumnWidth(2, larguraB || 420); }
  if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 2).clearContent();
  var rows = Object.keys(o).map(function (k) { return [k, o[k]]; });
  if (rows.length) { var rg = s.getRange(2, 1, rows.length, 2); rg.setNumberFormat('@'); rg.setValues(rows); }
}
function numM_(v, min, max, padrao) { var n = parseFloat(v); if (!isFinite(n)) return padrao; return Math.min(max, Math.max(min, n)); }
function idMapa_(v, padrao) { var s = String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20); return s || padrao; }
var NOMES_RESERVADOS_ = {CB: 1, E: 1, TA: 1};   /* palavras que o campo Berço da embarcação já usa (a contra bordo, "0 E 1", 00-TA) */
function bercoNome_(v) {   /* nome de berço: letras, números, ponto, hífen e sublinhado; sem espaço nem barra; número sem zero à esquerda */
  var n = txt_(v, 12).toUpperCase();
  if (/^\d+$/.test(n)) n = /^0+$/.test(n) ? '' : String(parseInt(n, 10));
  if (!/^[A-Z0-9][A-Z0-9._-]{0,11}$/.test(n) || NOMES_RESERVADOS_[n]) throw erro('O nome de berço "' + txt_(v, 12) + '" não vale. Use letras, números, ponto ou hífen, sem espaço (ex.: 5, T-37, 00-TA).');
  return n;
}
function mapaConverte_(L) {   /* desenho antigo (uma linha só) -> formato v2 */
  if (L && Array.isArray(L.mapas)) return L;
  return {v: 2, mapas: [{id: 'm1', nome: 'Mapa do porto', w: L.w, h: L.h, img: L.img, imgv: L.imgv, pxm: L.pxm, linhas: [{id: 'l1', nome: 'Cais 1', agua: L.agua, num: 'continua', cais: L.cais, bercos: L.bercos, cortes: L.cortes}]}]};
}
function mapaValida_(L0) {
  if (!L0 || typeof L0 !== 'object') throw erro('Desenho do mapa inválido.');
  var L = mapaConverte_(L0);
  if (!Array.isArray(L.mapas) || !L.mapas.length || L.mapas.length > 8) throw erro('O porto precisa de 1 a 8 mapas.');
  var ids = {}, vistos = {}, nBercos = 0, mapas = [];
  L.mapas.forEach(function (m, mi) {
    m = m || {};
    var w = Math.round(numM_(m.w, 0, 6000, 0)), h = Math.round(numM_(m.h, 0, 6000, 0));
    if (w < 100 || h < 100) throw erro('Tamanho do desenho inválido.');
    var img = String(m.img || '');
    if (img && img !== 'enviada' && !/^assets\/mapa\/[A-Za-z0-9_.-]+\.(png|jpe?g|webp)$/.test(img)) throw erro('Imagem de fundo inválida.');
    var id = idMapa_(m.id, 'm' + (mi + 1)); if (ids[id]) throw erro('Há dois mapas com o mesmo código.'); ids[id] = 1;
    if (!Array.isArray(m.linhas) || !m.linhas.length || m.linhas.length > 12) throw erro('Cada mapa precisa de 1 a 12 cais.');
    var lids = {}, linhas = [];
    m.linhas.forEach(function (ln, li) {
      ln = ln || {};
      var lid = idMapa_(ln.id, 'l' + (li + 1)); if (lids[lid]) lid = lid + '_' + (li + 1); lids[lid] = 1;
      var nomeL = txt_(ln.nome, 40) || ('Cais ' + (li + 1));
      if (!Array.isArray(ln.cais) || ln.cais.length < 2 || ln.cais.length > 200) throw erro('Desenhe o cais "' + nomeL + '" com pelo menos 2 pontos.');
      var cais = ln.cais.map(function (p) {
        if (!Array.isArray(p) || p.length < 2) throw erro('Ponto de linha inválido.');
        return [Math.round(numM_(p[0], 0, w, 0) * 10) / 10, Math.round(numM_(p[1], 0, h, 0) * 10) / 10];
      });
      var tot = 0; for (var i = 1; i < cais.length; i++) tot += Math.sqrt(Math.pow(cais[i][0] - cais[i - 1][0], 2) + Math.pow(cais[i][1] - cais[i - 1][1], 2));
      if (tot < 20) throw erro('O cais "' + nomeL + '" está curto demais.');
      if (!Array.isArray(ln.bercos) || !ln.bercos.length || ln.bercos.length > 80) throw erro('O cais "' + nomeL + '" precisa de 1 a 80 berços.');
      var num = ln.num === 'berco' ? 'berco' : 'continua', bercos = [];
      ln.bercos.forEach(function (b) {
        b = b || {};
        var n = bercoNome_(b.n), l = numM_(b.l, 0, 3000, 0);
        if (vistos[n]) throw erro('O berço ' + n + ' aparece duas vezes. Os nomes são únicos no porto inteiro.');
        if (!(l > 0)) throw erro('Informe o comprimento (em metros) do berço ' + n + '.');
        vistos[n] = 1; nBercos++;
        var cab = [], def = [];
        if (Array.isArray(b.cab)) b.cab.slice(0, 120).forEach(function (c) { c = c || {}; var cn = txt_(c.n, 10); if (cn) cab.push({n: cn, m: Math.round(numM_(c.m, 0, l, 0) * 100) / 100}); });
        if (Array.isArray(b.def)) b.def.slice(0, 80).forEach(function (d) { d = d || {}; def.push({t: d.t === 'M' ? 'M' : 'F', m: Math.round(numM_(d.m, 0, l, 0) * 100) / 100, o: txt_(d.o, 60)}); });
        cab.sort(function (x, y) { return x.m - y.m; }); def.sort(function (x, y) { return x.m - y.m; });
        bercos.push({n: n, l: Math.round(l * 100) / 100, cab: cab, def: def});
      });
      var usados = {};   /* numeração: contínua = o mesmo número não se repete na linha; por berço = não se repete dentro do berço */
      bercos.forEach(function (b) {
        var loc = {};
        b.cab.forEach(function (c) {
          var k = num === 'continua' ? c.n : c.n, tab = num === 'continua' ? usados : loc;
          if (tab[k]) throw erro('O cabeço ' + c.n + ' aparece duas vezes ' + (num === 'continua' ? 'no cais "' + nomeL + '"' : 'no berço ' + b.n) + '.');
          tab[k] = 1;
        });
      });
      if (!Array.isArray(ln.cortes) || ln.cortes.length !== bercos.length + 1) throw erro('As divisões dos berços do cais "' + nomeL + '" não conferem com a lista de berços.');
      var cortes = [];
      ln.cortes.forEach(function (t, i) {
        t = numM_(t, 0, 1, -1); if (t < 0) throw erro('Divisão de berço inválida.');
        if (i && t <= cortes[i - 1]) throw erro('As divisões dos berços precisam seguir a ordem do cais "' + nomeL + '".');
        cortes.push(Math.round(t * 1e6) / 1e6);
      });
      linhas.push({id: lid, nome: nomeL, trecho: txt_(ln.trecho, 40), agua: ln.agua === 'd' ? 'd' : 'e', num: num, cais: cais, bercos: bercos, cortes: cortes});
    });
    mapas.push({id: id, nome: txt_(m.nome, 40) || ('Mapa ' + (mi + 1)), w: w, h: h, img: img, imgv: txt_(m.imgv, 20), pxm: Math.round(numM_(m.pxm, 0, 100, 0) * 1e4) / 1e4, linhas: linhas});
  });
  if (nBercos > 150) throw erro('No máximo 150 berços por porto neste desenho.');
  var out = {v: 2, mapas: mapas};
  if (JSON.stringify(out).length > MAPA_JSON_MAX) throw erro('O desenho ficou grande demais (muitos pontos, cabeços ou defensas). Reduza um pouco.');
  return out;
}
function mapaLer_() {
  try {
    var b = kvLer_(ABA_MAPA); if (!b.layout) return null;
    var L = mapaValida_(JSON.parse(b.layout)); return {layout: L, v: txt_(b.layout_v, 20)};
  } catch (x) { return null; }
}
function mapaImgBloco_(b, id) {   /* a imagem de um mapa; também lê o formato antigo (img_0..), que valia para o único mapa m1 */
  var pre = id + '_', d = '', i = 0;
  if (!((pre + '0') in b) && id === 'm1' && ('img_0' in b)) pre = 'img_';
  while (((pre + i) in b) && i < 12) { d += b[pre + i]; i++; }
  return {data: d, v: pre === 'img_' ? txt_(b.img_v, 20) : txt_(b[id + '_v'], 20), pedacos: i, pre: pre};
}
function mapaImgOk_(d) { return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(d) && d.length <= MAPA_IMG_MAX; }
function mapaImgLer_(id) {
  var r = mapaImgBloco_(kvLer_(ABA_MAPA_IMG), idMapa_(id, 'm1'));
  if (!mapaImgOk_(r.data)) return {ok: true, v: '', data: ''};
  return {ok: true, v: r.v, data: r.data};
}
function mapaHistorico_(u) {   /* só o administrador: versões anteriores do desenho, da mais nova para a mais antiga */
  if (!u.admin) throw erro('Só o administrador pode editar o mapa.');
  var b = kvLer_(ABA_MAPA), out = [];
  for (var i = 1; i <= 5; i++) {
    try { var h = JSON.parse(b['hist_' + i] || ''); out.push({em: txt_(h.em, 30), por: txt_(h.por, 80), layout: mapaValida_(h.layout)}); } catch (x) { }
  }
  return {ok: true, hist: out, atual: mapaLer_(), cad: mapaCadastro_()};
}
/* O que o Editor do mapa pode usar: só o que está cadastrado (Cadastros > Cais, com os trechos, e Cadastros > Berços, com o comprimento).
   Cais sem trechos cadastrados vale como um trecho único (n = '') com todos os seus berços. */
function mapaCadastro_() {
  var bercos = {}, cais = [];
  cadItens_('berco').forEach(function (o) { if (o.ativo === 'nao' || !o.nome) return; var l = parseFloat(o.comp); bercos[String(o.nome)] = l > 0 ? l : 0; });
  cadItens_('cais').forEach(function (o) {
    if (o.ativo === 'nao' || !o.nome) return;
    var b = String(o.bercos || '').split(/[\s,;]+/).filter(Boolean), t = [];
    try { t = o.trechos ? JSON.parse(o.trechos) : []; } catch (e) { t = []; }
    t = (Array.isArray(t) ? t : []).map(function (x) { return {n: String(x.n || ''), b: (x.b || []).map(String)}; }).filter(function (x) { return x.n && x.b.length; });
    var solto = t.length ? b.filter(function (n) { return !t.some(function (x) { return x.b.indexOf(n) >= 0; }); }) : [];   /* berços do cais que nenhum trecho usa */
    if (!t.length && b.length) t = [{n: '', b: b}];
    cais.push({n: String(o.nome), b: b, t: t, solto: solto});
  });
  return {cais: cais, bercos: bercos};
}
function mapaConfereCadastro_(L) {   /* cada linha do mapa é um trecho cadastrado, com os berços e comprimentos do cadastro */
  var cad = mapaCadastro_(), porCais = {}, usados = {};
  cad.cais.forEach(function (c) { porCais[chavePorto_(c.n)] = c; });
  L.mapas.forEach(function (m) {
    m.linhas.forEach(function (ln) {
      var c = porCais[chavePorto_(ln.nome)];
      if (!c) throw erro('O cais "' + ln.nome + '" não está em Cadastros > Cais (ou está inativo). O mapa só usa cais cadastrados.');
      var tk = chavePorto_(ln.trecho), t = c.t.filter(function (x) { return chavePorto_(x.n) === tk; })[0];
      if (!t) throw erro('O trecho "' + (ln.trecho || 'único') + '" do cais "' + c.n + '" não está em Cadastros > Cais. Escolha, no editor, um trecho cadastrado.');
      var uk = chavePorto_(c.n) + '|' + tk; if (usados[uk]) throw erro('O trecho "' + (t.n || 'único') + '" do cais "' + c.n + '" está duas vezes no mapa.'); usados[uk] = 1;
      var nomes = ln.bercos.map(function (b) { return b.n; });
      if (nomes.length !== t.b.length || t.b.some(function (n) { return nomes.indexOf(n) < 0; })) throw erro('Os berços do trecho "' + (t.n || c.n) + '" mudaram em Cadastros > Cais. Abra o editor do mapa de novo para atualizar.');
      ln.nome = c.n; ln.trecho = t.n;
      ln.bercos.forEach(function (b) {
        var l = cad.bercos[b.n]; if (!(l > 0)) throw erro('O berço ' + b.n + ' não tem comprimento em Cadastros > Berços (ou não está cadastrado/ativo).');
        b.l = Math.round(l * 100) / 100;
      });
    });
  });
}
function mapaSalvar_(u, b) {
  if (!u.admin) throw erro('Só o administrador pode editar o mapa.');
  var L = mapaValida_(b.layout), imagens = (b.imagens && typeof b.imagens === 'object') ? b.imagens : {};
  Object.keys(imagens).forEach(function (id) {
    if (!mapaImgOk_(String(imagens[id]))) throw erro('Imagem inválida ou grande demais. Use PNG, JPG ou WebP menor.');
  });
  mapaConfereCadastro_(L);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var ant = kvLer_(ABA_MAPA), agora = String(Date.now()), ex = kvLer_(ABA_MAPA_IMG), img = {}, mudouImg = false;
    L.mapas.forEach(function (m) {
      if (m.img !== 'enviada') { m.imgv = ''; return; }
      var data = imagens[m.id] ? String(imagens[m.id]) : '';
      if (data) {
        for (var i = 0, n = 0; i < data.length; i += MAPA_IMG_PEDACO, n++) img[m.id + '_' + n] = data.substr(i, MAPA_IMG_PEDACO);
        img[m.id + '_v'] = agora; m.imgv = agora; mudouImg = true;
      } else {
        var old = mapaImgBloco_(ex, m.id);
        if (!mapaImgOk_(old.data)) throw erro('Escolha a imagem de fundo do mapa "' + m.nome + '" antes de salvar.');
        for (var j = 0; j < old.pedacos; j++) img[m.id + '_' + j] = ex[old.pre + j];
        img[m.id + '_v'] = old.v || agora; m.imgv = old.v || agora;
      }
    });
    if (mudouImg || Object.keys(img).length || ss_().getSheetByName(ABA_MAPA_IMG)) kvGravar_(ABA_MAPA_IMG, img, 420);
    var novo = {layout: JSON.stringify(L), layout_v: agora}, hist = [];
    if (ant.layout) hist.push(JSON.stringify({em: Utilities.formatDate(new Date(+ant.layout_v || Date.now()), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm'), por: ant.layout_por || '', layout: JSON.parse(ant.layout)}));
    for (var k = 1; k <= 4; k++) if (ant['hist_' + k]) hist.push(ant['hist_' + k]);
    hist.forEach(function (h, k) { novo['hist_' + (k + 1)] = h; });
    novo.layout_por = u.nome;
    kvGravar_(ABA_MAPA, novo, 600);
    cacheLimpa_();
    var nb = 0, nl = 0; L.mapas.forEach(function (m) { nl += m.linhas.length; m.linhas.forEach(function (ln) { nb += ln.bercos.length; }); });
    log_(u, 'alterou o mapa do porto', '', '', '', L.mapas.length + ' mapa(s), ' + nl + ' cais, ' + nb + ' berços' + (mudouImg ? ', imagem de fundo nova' : ''));
  } finally { lock.releaseLock(); }
  return {ok: true, mapa: mapaLer_()};
}
function mapaPadrao_(u) {   /* volta ao desenho de fábrica do site (some o desenho salvo; as versões ficam no histórico) */
  if (!u.admin) throw erro('Só o administrador pode editar o mapa.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var ant = kvLer_(ABA_MAPA); if (!ant.layout) return {ok: true, mapa: null};
    var novo = {}, hist = [JSON.stringify({em: Utilities.formatDate(new Date(+ant.layout_v || Date.now()), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm'), por: ant.layout_por || '', layout: JSON.parse(ant.layout)})];
    for (var k = 1; k <= 4; k++) if (ant['hist_' + k]) hist.push(ant['hist_' + k]);
    hist.forEach(function (h, k) { novo['hist_' + (k + 1)] = h; });
    kvGravar_(ABA_MAPA, novo, 600); cacheLimpa_();
    log_(u, 'voltou o mapa do porto ao desenho original', '', '', '', '');
  } finally { lock.releaseLock(); }
  return {ok: true, mapa: null};
}
function historico_(b) {
  var s = ss_().getSheetByName(ABA_LOG), out = []; if (!s) return {ok: true, itens: out};
  var v = s.getDataRange().getValues();
  for (var r = v.length - 1; r >= 1 && out.length < 40; r--) if (String(v[r][3]) === String(b.id)) out.push({em: fmtData(v[r][0]), usuario: String(v[r][1]), acao: String(v[r][2]), resumo: String(v[r][6])});
  return {ok: true, itens: out};
}
function log_(u, acao, id, navio, sit, resumo) {
  var s = ss_().getSheetByName(ABA_LOG); if (!s) return;
  s.appendRow([new Date(), u ? u.nome : '', acao, id, navio, sit, String(resumo).slice(0, 1500)]);
  s.getRange(s.getLastRow(), 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
}

/* ---------- paralisações (Etapa 4): uma linha por paralisação, na aba PARALISACOES ---------- */
var MOTIVOS_PARAL = ['Chuva', 'Quebra ou falta de equipamento', 'Falta de carga ou de caminhões', 'Aguardando documentação ou liberação', 'Aguardando ordem do armador ou do cliente', 'Troca de turno ou refeição', 'Vento ou condição do mar', 'Falta de mão de obra ou greve', 'Outros'];
var CAB_PARAL = ['ID', 'ID da embarcação', 'Embarcação', 'Início', 'Fim', 'Duração (min)', 'Motivo', 'Observações', 'Registrado por', 'Registrado em'];
function abaParal_() {
  var ss = ss_(), s = ss.getSheetByName(ABA_PARAL);
  if (!s) { s = ss.insertSheet(ABA_PARAL); s.appendRow(CAB_PARAL); s.setFrozenRows(1); s.setColumnWidth(3, 200); s.setColumnWidth(7, 260); s.setColumnWidth(8, 300); }
  return s;
}
function podeParal_(u) { return u.admin || u.etapas.indexOf('movimentacao') >= 0 || u.etapas.indexOf('desatracacao') >= 0; }
function linhaParal_(v) {
  var ini = ms_(fmtData(v[3])), fim = v[4] === '' ? null : ms_(fmtData(v[4]));
  return {id: String(v[0]), embarcacao_id: String(v[1]), navio: String(v[2]), inicio: fmtData(v[3]), fim: v[4] === '' ? '' : fmtData(v[4]), duracao: ini && fim ? Math.round((fim - ini) / 60000) : '', motivo: String(v[6]), obs: String(v[7]), por: String(v[8])};
}
function listarParal_(u, b) {
  if (!podeParal_(u)) throw erro('Você não tem permissão para ver as paralisações.');
  var s = abaParal_(), v = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, CAB_PARAL.length).getValues() : [], out = [];
  v.forEach(function (x) { if (x[0] !== '' && (!b.id || String(x[1]) === String(b.id))) out.push(linhaParal_(x)); });
  return {ok: true, itens: out, motivos: MOTIVOS_PARAL};
}
function salvarParal_(u, b) {
  if (!podeParal_(u)) throw erro('Você não tem permissão para registrar paralisações.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var d = ler_(), o = d.porId[b.embarcacao_id]; if (!o) throw erro('Embarcação não encontrada.');
    if (o.sit !== 'atracados' && o.sit !== 'desatracados') throw erro('Só dá para registrar paralisação de embarcação atracada ou já desatracada.');
    var ini = ms_(b.inicio), fim = b.fim ? ms_(b.fim) : null, motivo = String(b.motivo || '').trim(), obs = String(b.obs || '').trim().slice(0, 300);
    if (!ini) throw erro('Informe quando a paralisação começou.');
    if (b.fim && !fim) throw erro('Data e hora do fim inválidas.');
    if (fim && fim < ini) throw erro('O fim da paralisação não pode ser antes do início.');
    if (MOTIVOS_PARAL.indexOf(motivo) < 0) throw erro('Escolha o motivo da paralisação.');
    if (motivo === 'Outros' && !obs) throw erro('Em "Outros", descreva o motivo nas observações.');
    var at = ms_(fmtData(o.atrac)), sd = o.sit === 'desatracados' ? ms_(fmtData(o.desatrac)) : null;
    if (at && ini < at) throw erro('A paralisação não pode começar antes da atracação.');
    if (sd && ini > sd) throw erro('A paralisação não pode começar depois da desatracação.');
    if (sd && fim && fim > sd) throw erro('A paralisação não pode terminar depois da desatracação.');
    var s = abaParal_(), agora = new Date(), id = String(b.id || ''), row = 0;
    if (id) {
      var ids = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, 2).getValues() : [];
      for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === id && String(ids[i][1]) === String(o.id)) { row = i + 2; break; }
      if (!row) throw erro('Paralisação não encontrada.');
    } else id = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
    var arr = [id, o.id, String(o.navio).trim(), new Date(ini), fim ? new Date(fim) : '', fim ? Math.round((fim - ini) / 60000) : '', motivo, obs, u.nome, agora];
    if (row) { var ant = s.getRange(row, 9, 1, 2).getValues()[0]; arr[8] = ant[0] || u.nome; arr[9] = ant[1] || agora; s.getRange(row, 1, 1, arr.length).setValues([arr]); }
    else { s.appendRow(arr); row = s.getLastRow(); }
    s.getRange(row, 4, 1, 2).setNumberFormat('dd/MM/yyyy HH:mm'); s.getRange(row, 10).setNumberFormat('dd/MM/yyyy HH:mm');
    log_(u, b.id ? 'alterou paralisação' : 'registrou paralisação', o.id, o.navio, SIT[o.sit], motivo + ' · ' + fmtData(new Date(ini)) + (fim ? ' a ' + fmtData(new Date(fim)) : ' (em andamento)'));
    return {ok: true, id: id};
  } finally { lock.releaseLock(); }
}
function excluirParal_(u, b) {
  if (!podeParal_(u)) throw erro('Você não tem permissão para excluir paralisações.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var s = abaParal_(), v = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, CAB_PARAL.length).getValues() : [];
    for (var i = 0; i < v.length; i++) if (String(v[i][0]) === String(b.id)) {
      s.deleteRow(i + 2);
      log_(u, 'excluiu paralisação', v[i][1], v[i][2], '', String(v[i][6]) + ' · ' + fmtData(v[i][3]));
      return {ok: true};
    }
    throw erro('Paralisação não encontrada.');
  } finally { lock.releaseLock(); }
}

/* ---------- gestão de usuários pelo site (somente administrador) ---------- */
var ETAPAS_TODAS = ['previsao', 'fundeio', 'atracacao', 'movimentacao', 'desatracacao', 'pregate', 'balanca', 'portao', 'coordenador'];
var ACOES_ = ['x_def', 'x_aut', 'x_ent', 'x_pes', 'x_sai', 'x_lib'];   /* ações do movimento de veículos, por usuário */
/* Sem x_def (usuário antigo) continua como antes: faz tudo, menos liberar sem pesagem. */
function pode_(u, a) { if (u.admin) return true; if (u.etapas.indexOf('x_def') >= 0) return u.etapas.indexOf(a) >= 0; return a !== 'x_lib' && u.etapas.length > 0; }
function permMov_(u, novo, velha, pos, registrar) {
  var antes = function (k) { return velha ? String(velha[pos.indexOf(k)] == null ? '' : velha[pos.indexOf(k)]) : ''; };
  var mudou = function (k) { return String(novo[k] == null ? '' : novo[k]) !== antes(k); };
  var exige = function (a, rot) { if (!pode_(u, a)) throw erro('Seu usuário não tem permissão para ' + rot + '. Peça ao administrador.'); };
  var peso = ['peso1', 'peso2'].some(function (k) { return novo[k] !== '' && novo[k] != null && (!velha || Number(novo[k]) !== toNum(antes(k))); });
  if (peso) exige('x_pes', 'pesar');
  if (!velha) { if (!peso) exige('x_aut', 'autorizar entradas'); }
  else if (['placa', 'motorista', 'transp', 'destino', 'finalidade', 'cliente', 'produto', 'embarcacao'].some(mudou)) {
    exige('x_aut', 'alterar a autorização de entrada');
    if (!ehPregate_(u) && ['placa', 'motorista', 'transp', 'destino', 'finalidade', 'cliente', 'produto', 'embarcacao'].some(function (k) { return antes(k) !== '' && mudou(k); })) throw erro('Só o Pré-Gate pode editar uma entrada de veículo.');
  }
  if (registrar) exige('x_ent', 'registrar a entrada');
  if (velha && (mudou('aut') || (novo.gate_sai && mudou('gate_sai')))) exige('x_sai', 'autorizar ou registrar a saída');
}
function soAdmin_(u) { if (!u.admin) throw erro('Só o administrador pode gerenciar usuários.'); }
function abaUsu_() {
  var s = ss_().getSheetByName(ABA_USU); if (!s) throw erro('A aba USUARIOS não existe. Rode antes: Line-up > 1. Preparar a planilha.');
  if (!String(s.getRange(1, 9).getValue() || '').trim()) s.getRange(1, 9).setValue('Telefone');   /* planilhas antigas ganham a coluna Telefone */
  return s;
}
function paraUsuarioApi_(u) { return {login: u.login, nome: u.nome, cargo: u.cargo, email: u.email, telefone: u.telefone, etapas: u.etapas, admin: u.admin, ativo: u.ativo}; }
function listarUsuarios_(u) {
  soAdmin_(u);
  var all = usuarios_(), out = Object.keys(all).map(function (k) { return paraUsuarioApi_(all[k]); });
  out.sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); });
  return {ok: true, usuarios: out};
}
function etapasTxt_(arr) {
  var e = ETAPAS_TODAS.filter(function (k) { return (arr || []).indexOf(k) >= 0; });
  return e.map(function (k) { return String(ETAPA_NOME[k] || k).toLowerCase(); }).concat((arr || []).filter(function (k) { return ACOES_.indexOf(k) >= 0; })).join(', ');
}
function gravarUsuario_(s, r, o) {
  var linha = [o.login, o.nome, o.cargo, o.email, etapasTxt_(o.etapas), o.admin ? 'sim' : 'não', o.ativo ? 'sim' : 'não', o.hash, o.telefone];
  var rg = r ? s.getRange(r, 1, 1, 9) : s.getRange(s.getLastRow() + 1, 1, 1, 9);
  rg.setNumberFormat('@');   /* texto puro: um telefone começando com "+" não vira fórmula */
  rg.setValues([linha]);
}
function admsAtivos_(all, trocaLogin, troca) {   /* quantos administradores ativos restariam depois da mudança */
  var n = 0; Object.keys(all).forEach(function (k) {
    var x = all[k]; if (k === trocaLogin) x = troca;
    if (x && x.admin && x.ativo) n++;
  });
  return n;
}
function salvarUsuario_(u, b) {
  soAdmin_(u);
  var lg = norm(b.login).replace(/\s+/g, '');
  if (!/^[a-z0-9._-]{3,30}$/.test(lg)) throw erro('O login precisa ter de 3 a 30 letras minúsculas, números, ponto, hífen ou sublinhado (sem espaços nem acentos). Exemplo: maria.souza');
  var nome = String(b.nome || '').trim().slice(0, 80); if (!nome) throw erro('Escreva o nome da pessoa.');
  var cargo = String(b.cargo || '').trim().slice(0, 80);
  var email = String(b.email || '').trim().slice(0, 120); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw erro('O e-mail não parece correto.');
  var tel = String(b.telefone || '').trim().slice(0, 30); if (tel && !/^[\d\s()+.\-]{8,30}$/.test(tel)) throw erro('O telefone deve ter só números, espaços, parênteses e traço. Exemplo: (00) 90000-0000');
  var etapas = (b.etapas || []).filter(function (k) { return ETAPAS_TODAS.indexOf(k) >= 0 || ACOES_.indexOf(k) >= 0; });
  var adm = !!b.admin; if (!adm && !etapas.filter(function (k) { return ACOES_.indexOf(k) < 0; }).length) throw erro('Marque pelo menos uma etapa ou marque Administrador.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var s = abaUsu_(), all = usuarios_(), ex = all[lg];
    if (b.novo && ex) throw erro('Já existe um usuário com o login "' + lg + '". Use Editar na lista.');
    if (!b.novo && !ex) throw erro('Usuário não encontrado.');
    var senha = String(b.senha || '');
    if (b.novo) { if (senha.length < 6) throw erro('A senha provisória precisa ter pelo menos 6 caracteres.'); }
    var novo = {login: lg, nome: nome, cargo: cargo, email: email, telefone: tel, etapas: etapas, admin: adm, ativo: ex ? ex.ativo : true, hash: ex ? ex.hash : novoHash_(senha)};
    if (ex && lg === u.login && !adm) throw erro('Você não pode tirar o seu próprio acesso de administrador. Peça a outro administrador.');
    if (!admsAtivos_(all, lg, novo)) throw erro('O sistema precisa ter pelo menos um administrador ativo.');
    gravarUsuario_(s, ex ? ex.r : 0, novo);
    cacheLimpa_();
    log_(u, b.novo ? 'cadastrou usuário' : 'alterou usuário', '', '', '', lg + ' · ' + nome + ' · etapas: ' + etapasTxt_(etapas) + (adm ? ' · administrador' : ''));
  } finally { lock.releaseLock(); }
  return listarUsuarios_(u);
}
function senhaUsuario_(u, b) {
  soAdmin_(u);
  var lg = norm(b.login), senha = String(b.senha || '');
  if (senha.length < 6) throw erro('A senha provisória precisa ter pelo menos 6 caracteres.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var s = abaUsu_(), x = usuarios_()[lg]; if (!x) throw erro('Usuário não encontrado.');
    s.getRange(x.r, 8).setNumberFormat('@').setValue(novoHash_(senha));
    log_(u, 'redefiniu a senha de', '', '', '', lg);
  } finally { lock.releaseLock(); }
  return {ok: true};
}
function ativoUsuario_(u, b) {
  soAdmin_(u);
  var lg = norm(b.login), ativo = !!b.ativo;
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var s = abaUsu_(), all = usuarios_(), x = all[lg]; if (!x) throw erro('Usuário não encontrado.');
    if (!ativo && lg === u.login) throw erro('Você não pode desativar o seu próprio usuário.');
    var troca = {admin: x.admin, ativo: ativo};
    if (!admsAtivos_(all, lg, troca)) throw erro('O sistema precisa ter pelo menos um administrador ativo.');
    s.getRange(x.r, 7).setNumberFormat('@').setValue(ativo ? 'sim' : 'não');
    cacheLimpa_();
    log_(u, ativo ? 'ativou usuário' : 'desativou usuário', '', '', '', lg);
  } finally { lock.releaseLock(); }
  return listarUsuarios_(u);
}

/* Data e hora do "Atualizado em" (topo da página) e responsável: gravadas a cada alteração feita pelo site. */
function marcarAtualizacao_(u, agora) {
  PropertiesService.getScriptProperties().setProperty('ultimo', JSON.stringify({em: agora || agora_(), login: u.login, nome: u.nome, cargo: u.cargo}));
}
/* Gatilho instalável (criado em "Preparar a planilha"): quem edita a aba BANCO direto na planilha também atualiza a data.
   O responsável não muda (só o site sabe quem é o usuário); muda apenas a data e hora. */
function aoEditar_(e) {
  try {
    if (!e || !e.range || e.range.getSheet().getName() !== ABA) return;
    var P = PropertiesService.getScriptProperties(), ult = {};
    try { ult = JSON.parse(P.getProperty('ultimo') || '{}'); } catch (x) { }
    ult.em = agora_(); P.setProperty('ultimo', JSON.stringify(ult));
    cacheLimpa_();
  } catch (err) { }
}
function instalarGatilho_() {
  var ss = ss_(), tem = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'aoEditar_'; });
  if (!tem) ScriptApp.newTrigger('aoEditar_').forSpreadsheet(ss).onEdit().create();
}

/* ---------- endereços da página (web app) ---------- */
/* ---------- CADASTROS (menu do sistema) ----------
   Cada cadastro é uma aba da planilha (CAD_AREAS, CAD_CLIENTES...), criada na primeira vez que alguém abre o cadastro.
   Exceção: Produtos usa a aba PRODUTOS que o Line-up já lê (nada duplicado). As colunas de cada cadastro estão aqui, em CAD_:
   a tela do site se monta sozinha a partir desta lista (para criar um cadastro novo, basta acrescentar um item).
   Campos: k = chave, h = cabeçalho na planilha, r = rótulo na tela, t = 'num' | 'sel' | 'multi' (várias opções, guardadas separadas por ;) | 'data' (dd/MM/aaaa) | 'area' | 'ativo' | 'sis' (coluna interna, não aparece no formulário), o = opções, l = aparece na lista, req = obrigatório. */
var SEL_SIT_ = ['Operando', 'Em manutenção', 'Inativo'];
var SEL_SN_ = ['Sim', 'Não'];
var SIT_ADU_ = ['REGISTRADA', 'EM_CONFERENCIA', 'ENTREGA_ANTECIPADA_AUTORIZADA', 'DESEMBARACADA', 'BLOQUEADA', 'AGUARDANDO_RETIFICACAO'];
var STATUS_ADU_ = ['Pendente', 'Liberado', 'Bloqueado', 'Não se aplica'];   /* liberação aduaneira do lote (ver travaAduaneira_) */
function sisCols_() { return [{k: 'id', h: 'ID', t: 'sis'}]; }
function fimCols_() { return [{k: 'ativo', h: 'Ativo', r: 'Cadastro ativo', t: 'ativo'}, {k: 'por', h: 'Alterado por', t: 'sis'}, {k: 'em', h: 'Alterado em', t: 'sis'}]; }
var TIPOS_CARGA_OP_ = ['Carga geral', 'Granel sólido', 'Granel líquido', 'Contêiner', 'Passageiros', 'Resíduos sólidos'];   /* tipos de carga que um operador pode ser qualificado a operar (acrescente aqui para ampliar a lista) */
var ATIV_OP_ = ['Estiva', 'Capatazia ao costado', 'Capatazia em recinto portuário'];   /* atividades portuárias para as quais o operador é pré-qualificado */
var TIPOS_EMPRESA_ = ['Resíduos sólidos e/ou oleosos', 'Abastecimento de água', 'Abastecimento de combustível', 'Controle de pragas', 'Arrendatário', 'Agência de navegação', 'Armador', 'Operador portuário', 'Órgão interveniente', 'Prestador de serviços', 'Cliente', 'Transportadora'];   /* tipos do cadastro geral de Empresas (acrescente aqui para ampliar a lista) */
var TAM_CONT_ = ["20'", "40'", "40' HC", "45'", 'Outro'];   /* tamanhos de contêiner */
var GRUPOS_DOC_ = ['Transporte', 'Fiscal', 'Aduaneiro', 'Operacional', 'Outro'];   /* grupos de tipos de documento */
var TIPOS_GATE_ = ['Entrada', 'Saída', 'Entrada e saída'];
var SIT_MOV_ = ['Autorizada', 'Não autorizada'];
/* tipos de operação da balança e o que cada um exige: c=cliente e mercadoria, e=embarcação, d=DI */
var REGRA_OPER_ = {'Embarcação → Fora do porto (Descarga)': 'ced', 'Embarcação → Armazém do porto (Vira)': 'ce', 'Armazém do porto → Fora do porto (Expedição)': 'ced',
  'Armazém/Pátio de terceiros → Fora do porto (Expedição de terceiros)': 'c', 'Fora do porto → Embarcação (Embarque)': 'ced', 'Apenas pesagem de aferição': '', 'Entrada para serviços': '', 'Equipamento para operação': '',
  'Embarcação → Fora do porto (Desembarque de veículo)': 'e', 'Fora do porto → Embarcação (Embarque de veículo)': 'e',
  'Armazém do porto → Armazém do porto': 'ced', 'Armazém do porto → Embarcação': 'ced', 'Fora do porto → Armazém do porto': 'c'};
var OPER_ = Object.keys(REGRA_OPER_);   /* autorização de saída do veículo */
/* PRÉ-GATE: DESTINO do veículo e FINALIDADE da entrada. Todo veículo do Pré-Gate vem de fora do porto, por isso NÃO existe "origem".
   Esta é a ÚNICA lista do sistema: a tela recebe daqui (cadDefApi_) e o servidor valida por aqui (movAntes_). Para criar um destino ou uma
   finalidade nova, basta acrescentar aqui. O que já foi gravado nas entradas é texto e não muda, mesmo que a lista mude depois (histórico). */
/* Listas da autorização de entrada do Pré-Gate (sistema antigo: Tipo de Veículo e Tipo de documento). Para acrescentar um item, basta incluir aqui. */
var TIPOS_VEIC_ = ['CAMINHAO 3/4', 'CAMINHAO CACAMBA', 'CAMINHAO MUNCK', 'CAMINHAO TANKE', 'CAMINHAO TOCO', 'CARRETA BAU', 'CARRETA BOOGIE', 'CARRETA GRADE BAIXA',
  'CARRETA GRANELEIRA', 'CARRETA PRANCHA', 'COMPACTADOR', 'MOTO', 'TRUCK BAU', 'V-PEQUENO PORTE', 'V-UTILITARIOS', 'VAN'];
/* Veículo que embarca/desembarca rodando: o próprio veículo é a "carga". Na balança zera-se o equipamento, então 1ª e 2ª pesagem iguais (líquido 0) são válidas.
   O desembarque não passa pelo Pré-Gate: nasce na Balança (FIN_SO_BALANCA_) e só sai do porto depois da autorização no Portão Principal. */
var FIN_EMB_ = 'Embarque de veículo (rodando)', FIN_DESEMB_ = 'Desembarque de veículo (rodando)';
var FIN_RODANDO_ = [FIN_EMB_, FIN_DESEMB_], FIN_SO_BALANCA_ = [FIN_DESEMB_];
var FIN_TERC_ = ['Entrega de carga', 'Retirada de carga', 'Transferência/remanejamento de carga', 'Serviços'];
var DEST_PORTO_ = 'Instalação portuária', DEST_TERC_ = 'Instalação de terceiros';   /* nome curto no botão; a descrição (h) aparece ao passar o mouse */
/* inst: 'porto' | 'terc' = depois do destino a tela pergunta QUAL instalação (lista vinda de Cadastros > Áreas, ver instalacoesPregate_) */
var DESTINOS_FIN_ = [
  {d: 'Embarcação', f: ['Embarque de Produtos', 'Descarga de Produtos', FIN_EMB_, FIN_DESEMB_, 'Equipamento para operação', 'Movimentação de Passageiros', 'Reparo', 'Abastecimento', 'Retirada de óleo', 'Retirada de lixo', 'Outros']},
  {d: DEST_PORTO_, inst: 'porto', h: 'Pátio/Cais/armazém/Administração/oficina', f: ['Entrega de carga', 'Retirada de carga', 'Transferência/remanejamento de carga', 'Serviços']},
  {d: DEST_TERC_, inst: 'terc', h: 'Pátio/armazém', f: FIN_TERC_},
  {d: 'Balança', f: ['Pesagem']}];   /* destino com uma única finalidade: a tela não pergunta, já vai para o formulário */
/* Nomes de destino que mudaram: as entradas já gravadas com o nome antigo passam a aparecer (e a ser regravadas) com o novo, sem mexer na planilha.
   Todas as finalidades desses destinos antigos continuam valendo nos novos. Os destinos que foram retirados da lista (Área operacional, Área de
   inspeção/fiscalização, Oficina/manutenção, Área administrativa, Outros) não têm equivalente: ficam só como histórico, e quem editar uma entrada antiga escolhe um destino novo. */
/* Finalidades que mudaram de nome: as entradas já gravadas com o nome antigo passam a aparecer (e a ser regravadas) com o novo. 'Entrega de materiais e suprimentos' saiu da lista e fica só como histórico. */
var FINALIDADES_ANTIGAS_ = {'Embarque de carga': 'Embarque de Produtos', 'Descarga de carga': 'Descarga de Produtos', 'Serviços e manutenção naval': 'Reparo', 'Embarque de Passageiros': 'Movimentação de Passageiros'};
var DESTINOS_ANTIGOS_ = {'Balança/aferição': 'Balança', 'Armazém do porto': DEST_PORTO_, 'Pátio do porto': DEST_PORTO_, 'Armazém de terceiros': DEST_TERC_, 'Pátio de terceiros': DEST_TERC_,
  'Instalação portuária (pátio/armazém)': DEST_PORTO_, 'Instalação portuária (Pátio/Cais/armazém/Administração)': DEST_PORTO_, 'Instalação de terceiros (pátio/armazém)': DEST_TERC_};   /* nomes intermediários, caso alguma entrada já tenha sido gravada com eles */
var CAD_ = {
  /* EMBARCAÇÕES: só o que é do NAVIO. As escalas (datas, berço, agência, operador, cargas, manobras) continuam na aba BANCO.
     As chaves são as mesmas do Line-up. IMO é opcional; dois navios podem ter o mesmo nome (o IMO ou a bandeira os diferencia).
     "anteriores" é preenchido pelo servidor quando o nome é trocado. A aba nasce preenchida com o que já existe na BANCO (só leitura dela). */
  embarcacoes: {aba: 'CAD_EMBARCACOES', rot: 'Embarcações', un: 'embarcação', cols: sisCols_().concat([
    {k: 'nome', h: 'Nome', r: 'Nome da embarcação', req: 1, l: 1, max: 60},
    {k: 'imo', h: 'IMO', r: 'IMO', l: 1, max: 12, ph: 'Só números (opcional)'},
    {k: 'nacionalidade', h: 'Bandeira', r: 'Bandeira (país)', l: 1, max: 60},
    {k: 'tipo_embarcacao', h: 'Tipo de embarcação', r: 'Tipo de embarcação', t: 'sel', o: TIPOS_EMB, l: 1},
    {k: 'comprimento', h: 'Comprimento (m)', r: 'Comprimento (m)', t: 'num', l: 1},
    {k: 'calado', h: 'Calado máximo (m)', r: 'Calado máximo (m)', t: 'num', l: 1},
    {k: 'dwt', h: 'DWT (t)', r: 'Porte bruto - DWT (t)', t: 'num'},
    {k: 'gt', h: 'Arqueação Bruta (GT)', r: 'Arqueação bruta (GT)', t: 'num'},
    {k: 'anteriores', h: 'Nomes anteriores', r: 'Nomes anteriores', max: 300, ro: 1, l: 1}], fimCols_())},
  /* EMPRESAS: cadastro geral. Uma empresa pode ter mais de um tipo (marcação múltipla em "tipos").
     Para acrescentar um campo que só vale para certos tipos, ponha tp: [tipos...] no campo e escreva-o na lista do FIM (depois de fimCols_()),
     para não mudar a posição das colunas da planilha que já existe. Ex.: {k: 'licenca', h: 'Vencimento da licença', r: 'Vencimento da licença', t: 'data', tp: ['Controle de pragas', 'Resíduos sólidos e/ou oleosos']}
     O campo só aparece na tela (e só é obrigatório, se tiver req) quando um dos tipos listados estiver marcado. */
  empresas: {aba: 'CAD_EMPRESAS', rot: 'Empresas', un: 'empresa', cols: sisCols_().concat([
    {k: 'nome', h: 'Razão social', r: 'Razão social / nome', req: 1, l: 1, max: 100},
    {k: 'curto', h: 'Nome curto', r: 'Nome curto (como aparece nas telas)', max: 30, l: 1},
    {k: 'tipos', h: 'Tipos', r: 'Tipo de empresa (marque um ou mais)', t: 'multi', o: TIPOS_EMPRESA_, req: 1, l: 1},
    {k: 'doc', h: 'CNPJ / CPF', r: 'CNPJ / CPF', max: 20, l: 1},
    {k: 'contato', h: 'Contato', r: 'Pessoa de contato', max: 60},
    {k: 'tel', h: 'Telefone', r: 'Telefone', max: 30, l: 1},
    {k: 'email', h: 'E-mail', r: 'E-mail', max: 80},
    {k: 'end', h: 'Endereço', r: 'Endereço', max: 160},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_(), [
    /* campos que só valem para certos tipos (tp): depois de "Alterado em", para não mudar a posição das colunas da planilha que já existe.
       Operador portuário e Agência de navegação passaram a ser tipos de Empresas (antes eram os cadastros Operadores e Agências). */
    {k: 'tcarga', h: 'Tipos de carga', r: 'Operador: qualificado para os tipos de carga', t: 'multi', o: TIPOS_CARGA_OP_, tp: ['Operador portuário']},
    {k: 'cert', h: 'Certificado nº', r: 'Operador: certificado nº', max: 12, tp: ['Operador portuário']},
    {k: 'emissao', h: 'Emissão do certificado', r: 'Operador: emissão do certificado', t: 'data', tp: ['Operador portuário']},
    {k: 'validade', h: 'Validade do certificado', r: 'Operador: vencimento do certificado', t: 'data', tp: ['Operador portuário']},
    {k: 'licenca', h: 'Vencimento da licença ambiental', r: 'Operador: vencimento da licença ambiental', t: 'data', tp: ['Operador portuário']},
    {k: 'seguro', h: 'Vencimento do seguro', r: 'Operador: vencimento do seguro (apólice)', t: 'data', tp: ['Operador portuário']},
    {k: 'siscomex', h: 'Credenciado no Siscomex', r: 'Operador: credenciado no Siscomex', t: 'sel', o: SEL_SN_, tp: ['Operador portuário']},
    {k: 'ativ', h: 'Atividades portuárias', r: 'Operador: qualificado para as atividades portuárias', t: 'multi', o: ATIV_OP_, tp: ['Operador portuário']},
    {k: 'contatos', h: 'Outros contatos', r: 'Agência: outros contatos (nome e telefone)', t: 'area', max: 300, tp: ['Agência de navegação']},
    /* vieram da tela de Transportadoras do sistema antigo */
    {k: 'natureza', h: 'Natureza', r: 'Natureza do cadastro', t: 'sel', o: ['Jurídica', 'Física', 'Internacional']},
    {k: 'ie', h: 'Inscrição estadual', r: 'Inscrição estadual', max: 20},
    /* no fim, para não mudar a posição das colunas que já existem (no formulário aparecem logo depois de Endereço) */
    {k: 'num', h: 'Número', r: 'Número', max: 15},
    {k: 'cep', h: 'CEP', r: 'CEP', max: 9, ph: '00000-000'}])},
  /* ÁREAS: baseado nas áreas do PDZ do porto (código, m², alfandegamento, zona primária e contrato).
     Campos com se: ['campo', 'Valor'] só aparecem (e só ficam gravados) quando aquele campo tem aquele valor; fim: 1 = vai para o fim do formulário.
     As colunas novas ficam DEPOIS de fimCols_(), para não mudar a posição das colunas da planilha que já existe. */
  areas: {aba: 'CAD_AREAS', rot: 'Áreas', un: 'área', cols: sisCols_().concat([
    {k: 'nome', h: 'Nome', r: 'Nome da área', req: 1, l: 1, max: 100},
    {k: 'tipo', h: 'Tipo', r: 'Tipo principal', t: 'sel', o: ['Cais', 'Pátio', 'Armazém', 'Terminal', 'Silo', 'Tanque', 'Estacionamento', 'Oficina', 'Órgão público', 'Área descoberta', 'Lazer', 'Via de acesso', 'Outra'], l: 1},
    {k: 'cap', h: 'Capacidade (t)', r: 'Capacidade (t)', t: 'num'},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300, fim: 1}], fimCols_(), [
    {k: 'cod', h: 'Código PDZ', r: 'Código PDZ da área', max: 12, l: 1},
    {k: 'm2', h: 'Área (m²)', r: 'Área (m²)', t: 'num', l: 1},
    {k: 'afeta', h: 'Classificação no PDZ', r: 'Classificação no PDZ', t: 'sel', o: ['Afeta operações portuárias', 'Não afeta operações portuárias', 'Não identificada']},
    {k: 'disp', h: 'Disponível operacionalmente', r: 'Disponível operacionalmente', t: 'sel', o: SEL_SN_},
    {k: 'zp', h: 'Zona primária', r: 'Zona primária', t: 'sel', o: SEL_SN_},
    {k: 'alf', h: 'Alfandegada', r: 'Área alfandegada', t: 'sel', o: SEL_SN_, l: 1},
    {k: 'siscomex', h: 'Código SISCOMEX', r: 'Código SISCOMEX do alfandegamento', max: 20, se: ['alf', 'Sim']},
    {k: 'vigalf', h: 'Vigência do ato de alfandegamento', r: 'Vigência do ato declaratório do alfandegamento', t: 'data', se: ['alf', 'Sim']},
    {k: 'arr', h: 'Possui contrato', r: 'Possui contrato (arrendada ou cedida)', t: 'sel', o: SEL_SN_},
    {k: 'tcont', h: 'Tipo de contrato', r: 'Tipo de contrato', t: 'sel', o: ['Arrendamento', 'Contrato de transição', 'Cessão onerosa de uso', 'Cessão não onerosa'], se: ['arr', 'Sim']},
    {k: 'ncont', h: 'Número do contrato', r: 'Número do contrato', max: 30, se: ['arr', 'Sim']},
    {k: 'arrend', h: 'Arrendatária / cessionária', r: 'Arrendatária / cessionária', max: 120, ref: 'empresas', se: ['arr', 'Sim']},
    {k: 'cnpj', h: 'CNPJ', r: 'CNPJ da arrendatária / cessionária', max: 20, se: ['arr', 'Sim']},
    {k: 'venc', h: 'Vencimento do contrato', r: 'Vencimento do contrato', t: 'data', se: ['arr', 'Sim']},
    /* dados georreferenciados (apps-script/AreasPDZ.gs). Latitude e longitude são texto: número seria arredondado para 3 casas */
    {k: 'captxt', h: 'Capacidade por carga', r: 'Capacidade por tipo de carga', max: 200, apos: 'cap'},
    {k: 'vol', h: 'Volume (m³)', r: 'Volume (m³)', t: 'num', apos: 'm2'},
    {k: 'lat', h: 'Latitude', r: 'Latitude (centro da área)', max: 14, apos: 'vol'},
    {k: 'lon', h: 'Longitude', r: 'Longitude (centro da área)', max: 14, apos: 'lat'},
    {k: 'geo', h: 'Contorno georreferenciado', oculto: 1}])},
  equipamentos: {aba: 'CAD_EQUIPAMENTOS', rot: 'Equipamentos', un: 'equipamento', cols: sisCols_().concat([
    {k: 'nome', h: 'Nome', r: 'Nome do equipamento', req: 1, l: 1, max: 60},
    {k: 'tipo', h: 'Tipo', r: 'Tipo', t: 'sel', o: ['Guindaste', 'Portal', 'Empilhadeira', 'Moega', 'Esteira', 'Pá carregadeira', 'Balança', 'Defensa fixa', 'Defensa móvel', 'Cabeço de amarração', 'Outro'], l: 1},
    {k: 'codigo', h: 'Patrimônio / código', r: 'Patrimônio / código', max: 40, l: 1},
    {k: 'cap', h: 'Capacidade (t)', r: 'Capacidade (t)', t: 'num'},
    {k: 'sit', h: 'Situação', r: 'Situação', t: 'sel', o: SEL_SIT_, l: 1},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_(), [
    /* no fim, para não mudar a posição das colunas da planilha que já existe */
    {k: 'prop', h: 'Propriedade', r: 'Propriedade', t: 'sel', o: ['Porto', 'Terceiros'], l: 1, apos: 'tipo'},
    {k: 'empresa', h: 'Empresa proprietária', r: 'Empresa proprietária', max: 120, ref: 'empresas', se: ['prop', 'Terceiros'], l: 1, apos: 'prop'}])},
  /* CAIS (pai) e BERÇOS (filhos): um cais tem vários berços; cada berço pertence a um cais só (o nome do berço é único no porto).
     A embarcação atraca num berço. Cabeços e defensas ficam no cais (a "ordem no cais" vale para o cais inteiro).
     Antes esta aba era CAD_BERCOS (uma linha por berço): na primeira abertura ela é renomeada (abaAnt), os títulos são trocados e cada linha antiga
     passa a ter o próprio nome na coluna "Berços", para nada deixar de funcionar; depois o administrador agrupa os berços em cada cais.
     apos = onde o campo aparece no formulário e na lista (depois de qual campo); na planilha ele fica no fim, para não mudar a posição das colunas existentes. */
  cais: {aba: 'CAD_CAIS', abaAnt: 'CAD_BERCOS', rot: 'Cais', un: 'cais', cols: sisCols_().concat([
    {k: 'nome', h: 'Cais', r: 'Cais (ex.: Cais 1 ou Cais de Granéis)', req: 1, l: 1, max: 40},
    {k: 'comp', h: 'Comprimento (m)', r: 'Comprimento total do cais (m)', t: 'num', l: 1},
    {k: 'calado', h: 'Calado máximo (m)', r: 'Calado máximo (m)', t: 'num', l: 1},
    {k: 'area', h: 'Retroárea vinculada', r: 'Retroárea vinculada', max: 100, ref: 'areas', semTipo: 'Cais'},
    {k: 'sit', h: 'Situação', r: 'Situação', t: 'sel', o: SEL_SIT_, l: 1},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_(), [
    /* campos novos: depois de "Alterado em", para não mudar a posição das colunas da planilha que já existe */
    {k: 'cabecos', h: 'Cabeços (ordem no cais)', r: 'Cabeços', t: 'cabecos', l: 1},
    {k: 'defensas', h: 'Defensas', r: 'Defensas', t: 'defensas', l: 1},
    {k: 'bercos', h: 'Berços', r: 'Berços', t: 'bercos', l: 1, apos: 'nome'},
    /* TRECHOS DE CAIS: um cais pode ter vários trechos (no Editor do mapa, cada trecho é uma "linha" desenhada). Cada trecho = nome + berços (só os deste cais).
       Gravado como JSON: [{n: 'Trecho A', b: ['1', '2']}]. O Editor do mapa só usa estes trechos; não cria nem apaga nada aqui. Cais sem trechos = um trecho único com todos os berços. */
    {k: 'trechos', h: 'Trechos de cais', r: 'Trechos de cais', t: 'trechos', l: 1, apos: 'bercos'},
    {k: 'vocacao', h: 'Vocação principal', r: 'Vocação principal', t: 'prods', max: 1000, ref: 'produtos', l: 1, apos: 'area'},
    {k: 'cabmod', h: 'Modelo de cabeço', r: 'Modelo de cabeço', t: 'cabmod', max: 100, ref: 'equipamentos', soTipo: 'Cabeço de amarração'}])},
  /* BERÇOS: cadastro dos berços; o cais só aceita os que estão aqui. A chave do cadastro é 'berco' ('bercos' é o nome antigo de Cais). */
  berco: {aba: 'CAD_BERCO', rot: 'Berços', un: 'berço', cols: sisCols_().concat([
    {k: 'nome', h: 'Berço', r: 'Nome do berço (ex.: 5, T-37, 00-TA)', req: 1, l: 1, max: 12},
    {k: 'comp', h: 'Comprimento (m)', r: 'Comprimento (m)', t: 'num', l: 1},
    {k: 'calado', h: 'Calado máximo (m)', r: 'Calado máximo (m)', t: 'num', l: 1},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_())},
  /* ---- Cadastros trazidos do sistema antigo (telas CD00xx) ---- */
  /* TIPOS DE CONTÊINER (antigo CD0017): cada linha é um tipo + tamanho (a tara e o código ISO mudam com o tamanho). "Código CCT (ISO)" virou "Código ISO".
     semente2 = linhas criadas quando a aba nasce (tipos padrão ISO 6346 com abreviatura; a tara e o código ANTAQ ficam para o porto preencher). */
  tiposcontainer: {aba: 'CAD_TIPOS_CONTAINER', rot: 'Tipos de contêiner', un: 'tipo de contêiner', semente2: [
    {nome: 'Dry 20 pés', tam: "20'", abrev: '20DC', iso: '22G1'}, {nome: 'Dry 40 pés', tam: "40'", abrev: '40DC', iso: '42G1'}, {nome: 'Dry 40 pés HC', tam: "40' HC", abrev: '40HC', iso: '45G1'},
    {nome: 'Reefer 20 pés', tam: "20'", abrev: '20RF', iso: '22R1'}, {nome: 'Reefer 40 pés HC', tam: "40' HC", abrev: '40RH', iso: '45R1'},
    {nome: 'Open Top 20 pés', tam: "20'", abrev: '20OT', iso: '22U1'}, {nome: 'Open Top 40 pés', tam: "40'", abrev: '40OT', iso: '42U1'}, {nome: 'Tanque 20 pés', tam: "20'", abrev: '20TK', iso: '22T1'}], cols: sisCols_().concat([
    {k: 'nome', h: 'Tipo de contêiner', r: 'Tipo de contêiner (ex.: Dry 20 pés, Reefer 40 pés HC)', req: 1, l: 1, max: 60},
    {k: 'tam', h: 'Tamanho', r: 'Tamanho', t: 'sel', o: TAM_CONT_, l: 1},
    {k: 'tara', h: 'Tara (kg)', r: 'Tara (kg)', t: 'num', l: 1},
    {k: 'abrev', h: 'Abreviatura', r: 'Abreviatura', max: 10, l: 1},
    {k: 'antaq', h: 'Código ANTAQ', r: 'Código ANTAQ', max: 20, l: 1},
    {k: 'iso', h: 'Código ISO', r: 'Código ISO / CCT (ex.: 22G1, 45G1)', max: 10, l: 1},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_())},
  /* TIPOS DE DOCUMENTO (antigo CD0019): "Inativo" do sistema antigo = desmarcar "Cadastro ativo". */
  tiposdocumento: {aba: 'CAD_TIPOS_DOCUMENTO', rot: 'Tipos de documento', un: 'tipo de documento', semente2: [
    {nome: 'Conhecimento de embarque (BL)', abrev: 'BL', tipo: 'Transporte'},
    {nome: 'Conhecimento de embarque house (BL house)', abrev: 'BLH', tipo: 'Transporte'},
    {nome: 'DTA - Declaração de trânsito aduaneiro', abrev: 'DTA', tipo: 'Aduaneiro'},
    {nome: 'DI - Declaração de importação', abrev: 'DI', tipo: 'Aduaneiro', obs: 'Formato AA/NNNNNNN-D. Ex.: 26/0123456-7. Em transição: substituída pela DUIMP.'},
    {nome: 'DUIMP - Declaração única de importação', abrev: 'DUIMP', tipo: 'Aduaneiro', obs: 'Formato AABRNNNNNNNNNN-D. Ex.: 26BR0000123456-7. Vigente.'},
    {nome: 'DU-E - Declaração única de exportação', abrev: 'DUE', tipo: 'Aduaneiro', obs: 'Formato AABRNNNNNNNNNN (14 caracteres). Ex.: 26BR0001234567. Vigente.'},
    {nome: 'Nota fiscal eletrônica (NF-e)', abrev: 'NF-e', tipo: 'Fiscal', obs: 'Chave de acesso de 44 dígitos numéricos.'},
    {nome: 'Conhecimento de transporte eletrônico (CT-e)', abrev: 'CT-e', tipo: 'Transporte'},
    {nome: 'Manifesto eletrônico de documentos fiscais (MDF-e)', abrev: 'MDF-e', tipo: 'Transporte'},
    {nome: 'DSI - Declaração simplificada de importação', abrev: 'DSI', tipo: 'Aduaneiro', obs: 'Formato AA/NNNNNNN-D. Em transição: substituída pela DUIMP.'},
    {nome: 'LI - Licença de importação', abrev: 'LI', tipo: 'Aduaneiro', obs: 'Formato AA/NNNNNNN-D. Em transição: substituída pelo LPCO.'},
    {nome: 'LPCO - Licenças, permissões, certificados e outros', abrev: 'LPCO', tipo: 'Aduaneiro', obs: 'Importação: I + AA + 7 dígitos (ex.: I260054321). Exportação: E + AA + 7 dígitos (ex.: E260012345).'},
    {nome: 'CE-Mercante - Conhecimento eletrônico (marítimo)', abrev: 'CE-M', tipo: 'Transporte', obs: '15 dígitos numéricos. Identifica o lote da carga marítima.'},
    {nome: 'DIR - Declaração de importação de remessa', abrev: 'DIR', tipo: 'Aduaneiro', obs: 'Formato AA + 9 dígitos (11 dígitos). Remessas expressas e postais.'},
    {nome: 'RUC - Referência única da carga', abrev: 'RUC', tipo: 'Aduaneiro', obs: 'Até 35 caracteres alfanuméricos. Identificador da carga na exportação.'},
    {nome: 'DRE - Declaração de remessa expressa', abrev: 'DRE', tipo: 'Aduaneiro', obs: 'Formato AA + 9 dígitos (11 dígitos). Remessas courier.'},
    {nome: 'RE - Registro de exportação', abrev: 'RE', tipo: 'Aduaneiro', obs: 'Formato AA/NNNNNNN-NNN. Extinto: substituído pela DU-E.', ativo: 'nao'},
    {nome: 'DE - Declaração de exportação', abrev: 'DE', tipo: 'Aduaneiro', obs: 'Formato AA/NNNNNNN-D. Extinto: substituído pela DU-E.', ativo: 'nao'},
    {nome: 'DSE - Declaração simplificada de exportação', abrev: 'DSE', tipo: 'Aduaneiro', obs: 'Formato AA/NNNNNNN-D. Extinto: substituído pela DU-E.', ativo: 'nao'},
    {nome: 'CTRC - Conhecimento de transporte rodoviário de carga', abrev: 'CTRC', tipo: 'Transporte', obs: 'Do sistema antigo. Substituído pelo CT-e.'},
    {nome: 'DTA-E - Declaração de trânsito aduaneiro (exportação)', abrev: 'DTA-E', tipo: 'Aduaneiro', obs: 'Do sistema antigo. Confirmar o nome com o responsável.'},
    {nome: 'MIC-DTA - Manifesto internacional de carga / DTA', abrev: 'MIC-DTA', tipo: 'Transporte', obs: 'Do sistema antigo.'},
    {nome: 'DCI', abrev: 'DCI', tipo: 'Outro', obs: 'Do sistema antigo. Confirmar o nome completo com o responsável.'},
    {nome: 'DD', abrev: 'DD', tipo: 'Outro', obs: 'Do sistema antigo. Confirmar o nome completo com o responsável.'},
    {nome: 'DST', abrev: 'DST', tipo: 'Outro', obs: 'Do sistema antigo. Confirmar o nome completo com o responsável.'},
    {nome: 'GR', abrev: 'GR', tipo: 'Outro', obs: 'Do sistema antigo. Confirmar o nome completo com o responsável.'}], cols: sisCols_().concat([
    {k: 'nome', h: 'Descrição', r: 'Descrição do documento', req: 1, l: 1, max: 100},
    {k: 'abrev', h: 'Abreviatura', r: 'Abreviatura', max: 12, l: 1},
    {k: 'tipo', h: 'Grupo', r: 'Grupo do documento', t: 'sel', o: GRUPOS_DOC_, l: 1},
    {k: 'cct', h: 'Código CCT', r: 'Código CCT', max: 20, l: 1},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_())},
  /* TIPOS DE OCORRÊNCIA (antigo CD0005): o título é o nome; a abreviatura é um código curto livre. */
  tiposocorrencia: {aba: 'CAD_TIPOS_OCORRENCIA', rot: 'Tipos de ocorrência', un: 'tipo de ocorrência', cols: sisCols_().concat([
    {k: 'nome', h: 'Título', r: 'Título da ocorrência', req: 1, l: 1, max: 80},
    {k: 'abrev', h: 'Abreviatura', r: 'Abreviatura', max: 10, l: 1},
    {k: 'desc', h: 'Descrição', r: 'Descrição', t: 'area', max: 500},
    {k: 'cct', h: 'Descrição CCT', r: 'Descrição CCT', max: 120, l: 1}], fimCols_())},
  /* PORTARIAS / GATES (campo "Gate" do antigo Registro de Saída): onde os veículos entram e saem. */
  gates: {aba: 'CAD_GATES', rot: 'Portarias / Gates', un: 'portaria', cols: sisCols_().concat([
    {k: 'nome', h: 'Portaria', r: 'Nome da portaria / gate (ex.: Portão principal)', req: 1, l: 1, max: 60},
    {k: 'tipo', h: 'Tipo', r: 'Uso', t: 'sel', o: TIPOS_GATE_, l: 1},
    {k: 'sit', h: 'Situação', r: 'Situação', t: 'sel', o: SEL_SIT_, l: 1},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_())},
  /* MOVIMENTO DE VEÍCULOS (portaria e balança; antigos OP0001, OP0002, OP0003, OP0004, OP0010, OP0035, OP0037).
     Uma linha = uma passagem de veículo pelo terminal: Entrada -> 1ª pesagem -> 2ª pesagem -> Autorização de saída -> Saída.
     O número da entrada (nome) é automático. sec = título da seção no formulário; ro = só leitura (calculado pelo servidor, ver movAntes_).
     Recebimento: 1ª pesagem = veículo cheio (bruto), 2ª = vazio (tara). Retirada: 1ª = vazio, 2ª = cheio. Líquido = diferença entre as duas.
     Não é cadastro: aparece em Operacional (js/portaria.js) e não tem "Cadastro ativo" (só administrador exclui). */
  duimps: {aba: 'CAD_DUIMP', rot: 'Documento da carga', un: 'documento', cols: sisCols_().concat([
    {k: 'nome', h: 'Lote (CE)', r: 'Lote (CE Mercante)', req: 1, l: 1, max: 30},
    {k: 'embarcacao', h: 'Embarcação', r: 'Embarcação', req: 1, l: 1, max: 80},
    {k: 'cliente', h: 'Cliente', r: 'Cliente (obrigatório para liberar)', ref: 'empresas', soTipo: 'Cliente', l: 1, max: 120},
    {k: 'produto', h: 'Mercadoria', r: 'Mercadoria (obrigatória para liberar)', ref: 'produtos', l: 1, max: 120},
    {k: 'qtd', h: 'Quantidade (t)', r: 'Quantidade declarada (toneladas)', t: 'num', req: 1, l: 1},
    {k: 'saldo', h: 'Saldo (t)', r: 'Saldo (t)', t: 'num', l: 1},
    {k: 'sit', h: 'Situação', r: 'Liberação do coordenador', t: 'sel', o: ['Aguardando liberação', 'Liberada'], req: 1, l: 1},
    {k: 'libpor', h: 'Liberado por', r: 'Liberado por', max: 80, l: 1},
    {k: 'libem', h: 'Liberado em', r: 'Liberado em', max: 30}]).concat(fimCols_(), [
    /* colunas novas, sempre no fim: a aba é lida por posição */
    {k: 'di', h: 'Documento', r: 'Número da DI/DUIMP (ou DSI, DTA, DUE)', max: 30, l: 1},
    {k: 'operador', h: 'Operador', r: 'Operador portuário (CNPJ do arquivo)', max: 120, ref: 'empresas', soTipo: 'Operador portuário'},
    {k: 'cod', h: 'Código da carga', r: 'Código da carga (arquivo ANTAQ)', max: 12},
    {k: 'atrac', h: 'Atracação', r: 'Nº da atracação (arquivo ANTAQ)', max: 40},
    {k: 'viagem', h: 'Viagem', r: 'Viagem da embarcação (ex.: 281/26)', req: 1, l: 1, max: 20},
    {k: 'bl', h: 'BL', r: 'Número do BL (conhecimento de embarque)', max: 30, l: 1},
    {k: 'modal', h: 'Tipo de descarga', r: 'Tipo de descarga', t: 'sel', o: ['Descarga direta', 'Descarga carga granel', 'Transbordo'], l: 1},
    /* IMPORTAÇÃO DE DOCUMENTOS (ver importarDocumentos_): vazio = lote antigo/manual, que continua funcionando como sempre (sem trava aduaneira nova) */
    {k: 'fluxo', h: 'Fluxo', r: 'Fluxo da carga', t: 'sel', o: ['Descarga', 'Embarque']},
    {k: 'natureza', h: 'Natureza', r: 'Natureza da carga', t: 'sel', o: ['Importação', 'Exportação', 'Cabotagem', 'Carga nacional'], l: 1},
    {k: 'navegacao', h: 'Navegação', r: 'Tipo de navegação (arquivo ANTAQ)', max: 20},
    {k: 'requer_desemb', h: 'Exige desembaraço', r: 'Exige desembaraço aduaneiro (longo curso)', t: 'sel', o: SEL_SN_},
    {k: 'status_adu', h: 'Status aduaneiro', r: 'Status aduaneiro (CCT Siscomex)', t: 'sel', o: STATUS_ADU_, l: 1},
    {k: 'tipo_doc', h: 'Tipo do documento', r: 'Tipo do documento de saída', t: 'sel', o: ['DUIMP', 'DI', 'DSI', 'DTA', 'DUE']},
    {k: 'porto_orig', h: 'Porto de origem', r: 'Porto de origem (UN/LOCODE)', max: 40},
    {k: 'porto_dest', h: 'Porto de destino', r: 'Porto de destino (UN/LOCODE)', max: 40},
    {k: 'adu_em', h: 'Aduaneiro em', r: 'Status aduaneiro atualizado em', max: 30},
    /* OPERAÇÃO DE DESCARGA de longo curso / Mercosul. lote_num e os são numerados pelo servidor (ver numerarLotes_) */
    {k: 'lote_num', h: 'Lote nº', r: 'Lote nº / ID (automático)', max: 12},
    {k: 'os', h: 'OS nº', r: 'OS nº (em branco = automático)', max: 20},
    {k: 'fob', h: 'Valor FOB (US$)', r: 'Valor FOB (US$)', t: 'num'},
    {k: 'vol_qtd', h: 'Volumes', r: 'Itens do conhecimento: quantidade de volumes', t: 'num'},
    {k: 'embalagem', h: 'Embalagem', r: 'Itens do conhecimento: embalagem', ref: 'embalagens', max: 40},
    {k: 'emb_verif', h: 'Embalagem verificada', r: 'Embalagem verificada na descarga', ref: 'embalagens', max: 40},
    /* etapa 2: despacho de longo curso / Mercosul (colunas novas, sempre no fim) */
    {k: 'manifesto', h: 'Manifesto', r: 'Número do manifesto', max: 30},
    {k: 'ncm', h: 'NCM', r: 'NCM (8 dígitos)', max: 10},
    {k: 'area', h: 'Recinto', r: 'Área alfandegada (recinto)', ref: 'areas', max: 120},
    {k: 'situacao_adu', h: 'Situação aduaneira', r: 'Situação da DI/DUIMP', t: 'sel', o: SIT_ADU_},
    {k: 'decl_em', h: 'Registro da declaração', r: 'Data de registro da DI/DUIMP', t: 'data'},
    {k: 'canal', h: 'Canal', r: 'Canal de parametrização', t: 'sel', o: ['Verde', 'Amarelo', 'Vermelho', 'Cinza']},
    {k: 'peso_liq_decl', h: 'Peso líquido declarado (kg)', r: 'Peso líquido declarado (kg)', t: 'num'},
    {k: 'peso_bru_decl', h: 'Peso bruto declarado (kg)', r: 'Peso bruto declarado (kg)', t: 'num'},
    {k: 'afrmm_icms', h: 'AFRMM/ICMS', r: 'AFRMM/ICMS liberado', t: 'sel', o: SEL_SN_},
    {k: 'vg_arm', h: 'Viagem do armador', r: 'Viagem do armador', max: 20}
  ])},
  /* Documentos fiscais importados (NF-e / CT-e). A chave de acesso é o nome (única). Não aparece em Cadastros: só o importador grava aqui. */
  docfiscais: {aba: 'CAD_DOCFISCAL', rot: 'Documento fiscal', un: 'documento fiscal', cols: sisCols_().concat([
    {k: 'nome', h: 'Chave de acesso', r: 'Chave de acesso (44 dígitos)', req: 1, l: 1, max: 44},
    {k: 'tipo', h: 'Tipo', r: 'Tipo', t: 'sel', o: ['NF-e', 'CT-e'], l: 1},
    {k: 'numero', h: 'Número', r: 'Número', max: 12, l: 1},
    {k: 'emit_cnpj', h: 'Emitente (CNPJ)', r: 'Emitente (CNPJ)', max: 20},
    {k: 'emit_nome', h: 'Emitente', r: 'Emitente', max: 120, l: 1},
    {k: 'dest_cnpj', h: 'Destinatário (CNPJ/CPF)', r: 'Destinatário (CNPJ/CPF)', max: 20},
    {k: 'dest_nome', h: 'Destinatário', r: 'Destinatário', max: 120},
    {k: 'valor', h: 'Valor (R$)', r: 'Valor da nota (R$)', t: 'num'},
    {k: 'ncm', h: 'NCM', r: 'NCM (itens da nota)', max: 80},
    {k: 'peso_kg', h: 'Peso bruto (kg)', r: 'Peso bruto (kg)', t: 'num'},
    {k: 'transp_nome', h: 'Transportadora', r: 'Transportadora (da nota)', max: 120},
    {k: 'placa', h: 'Placa', r: 'Placa do veículo', max: 12},
    {k: 'uf', h: 'UF da placa', r: 'UF da placa', max: 2},
    {k: 'lote', h: 'Lote (CE)', r: 'Lote vinculado (CE)', max: 30, l: 1},
    {k: 'vinculo', h: 'Vínculo', r: 'Como foi vinculado', max: 60},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}]).concat(fimCols_())},
  movimentos: {aba: 'MOVIMENTOS', rot: 'Movimento de veículos', un: 'entrada de veículo', cols: sisCols_().concat([
    {k: 'nome', h: 'Entrada nº', r: 'Entrada nº', t: 'seq', l: 1, sec: 'Entrada'},
    {k: 'tipo', h: 'Tipo', r: 'Tipo de movimento', t: 'sel', o: ['Recebimento', 'Retirada'], l: 1, sec: 'Entrada'},   /* automático: ver movAntes_ */
    {k: 'transp', h: 'Transportadora', r: 'Transportadora', max: 120, ref: 'empresas', soTipo: 'Transportadora', l: 1, sec: 'Entrada'},
    {k: 'motorista', h: 'Motorista', r: 'Motorista', max: 80, sec: 'Entrada'},
    {k: 'placa', h: 'Placa', r: 'Placa do veículo', req: 1, l: 1, max: 12, sec: 'Entrada'},
    {k: 'carreta', h: 'Placa da carreta', r: 'Placa da carreta', max: 12, sec: 'Entrada'},
    {k: 'operador', h: 'Operador portuário', r: 'Operador portuário', max: 120, ref: 'empresas', soTipo: 'Operador portuário', sec: 'Entrada'},
    {k: 'cliente', h: 'Cliente', r: 'Cliente', max: 120, ref: 'empresas', soTipo: 'Cliente', sec: 'Entrada'},
    {k: 'produto', h: 'Produto', r: 'Produto / mercadoria', max: 80, ref: 'produtos', sec: 'Entrada'},
    {k: 'solicit', h: 'Solicitação', r: 'Solicitação / nº da ordem', max: 30, sec: 'Entrada'},
    {k: 'gate_ent', h: 'Portaria de entrada', r: 'Portaria de entrada', max: 60, ref: 'gates', sec: 'Entrada'},
    {k: 'ent_em', h: 'Entrada em', r: 'Data e hora da entrada', t: 'datahora', sec: 'Entrada'},
    {k: 'bal1', h: 'Balança 1ª pesagem', r: 'Balança da 1ª pesagem', max: 60, ref: 'equipamentos', soTipo: 'Balança', sec: 'Pesagem'},
    {k: 'peso1', h: '1ª pesagem (kg)', r: '1ª pesagem (kg): Recebimento = veículo cheio · Retirada = vazio', t: 'num', sec: 'Pesagem'},
    {k: 'pes1_em', h: '1ª pesagem em', r: 'Data e hora da 1ª pesagem', t: 'datahora', sec: 'Pesagem'},
    {k: 'bal2', h: 'Balança 2ª pesagem', r: 'Balança da 2ª pesagem', max: 60, ref: 'equipamentos', soTipo: 'Balança', sec: 'Pesagem'},
    {k: 'peso2', h: '2ª pesagem (kg)', r: '2ª pesagem (kg): Recebimento = veículo vazio · Retirada = cheio', t: 'num', sec: 'Pesagem'},
    {k: 'pes2_em', h: '2ª pesagem em', r: 'Data e hora da 2ª pesagem', t: 'datahora', sec: 'Pesagem'},
    {k: 'liquido', h: 'Peso líquido (kg)', r: 'Peso líquido (kg): calculado', t: 'num', ro: 1, sec: 'Pesagem'},
    {k: 'aut', h: 'Autorização de saída', r: 'Autorização de saída', t: 'sel', o: SIT_MOV_, sec: 'Autorização de saída'},
    {k: 'conf', h: 'Conferente', r: 'Conferente do operador portuário', max: 80, sec: 'Autorização de saída'},
    {k: 'aut_em', h: 'Autorizada em', r: 'Data e hora da autorização', t: 'datahora', sec: 'Autorização de saída'},
    {k: 'gate_sai', h: 'Portaria de saída', r: 'Portaria de saída', max: 60, ref: 'gates', sec: 'Saída'},
    {k: 'sai_em', h: 'Saída em', r: 'Data e hora da saída', t: 'datahora', sec: 'Saída'},
    {k: 'oog_gate', h: 'OOG gate', r: 'Dimensões impedem a entrada pelo gate (OOG, fora de gabarito)', t: 'sel', o: SEL_SN_, sec: 'Entrada'},
    {k: 'oog_bal', h: 'OOG balança', r: 'Dimensões impedem a pesagem na balança (OOG, fora de gabarito)', t: 'sel', o: SEL_SN_, sec: 'Entrada'},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300, sec: 'Observações'},
    {k: 'por', h: 'Alterado por', t: 'sis'}, {k: 'em', h: 'Alterado em', t: 'sis'},
    /* colunas novas sempre no fim: a aba é lida por posição */
    {k: 'oper', h: 'Operação', r: 'Tipo de operação', t: 'sel', o: OPER_, sec: 'Entrada'},   /* não é pedido no Pré-Gate: quem informa é a Balança, na 1ª pesagem */
    {k: 'embarcacao', h: 'Embarcação', r: 'Embarcação', max: 80, sec: 'Entrada'},
    {k: 'di', h: 'Documento', r: 'Documento', max: 30, sec: 'Entrada'},
    {k: 'vazio', h: 'Saída vazia', r: 'Saída vazia (sem 2ª pesagem)', t: 'sel', o: ['Sim'], sec: 'Pesagem'},
    {k: 'virou', h: 'Viagem encerrada', r: 'Viagem encerrada no terminal (nova viagem aberta)', t: 'sel', o: ['Sim'], sec: 'Pesagem'},
    /* Pré-Gate: texto puro (não 'sel'), para o histórico continuar válido se a lista DESTINOS_FIN_ mudar; quem valida é movAntes_ */
    {k: 'destino', h: 'Destino do veículo', r: 'Destino do veículo', max: 40, sec: 'Entrada'},
    {k: 'finalidade', h: 'Finalidade da entrada', r: 'Finalidade da entrada', max: 60, sec: 'Entrada'},
    /* autorização de entrada do Pré-Gate (colunas novas, sempre no fim) */
    {k: 'tipo_veic', h: 'Tipo de veículo', r: 'Tipo de veículo', t: 'sel', o: TIPOS_VEIC_, sec: 'Entrada'},
    {k: 'bitrem', h: 'Bi-trem', r: 'Placa do bi-trem', max: 12, sec: 'Entrada'},
    {k: 'doc_tipo', h: 'Tipo de documento', r: 'Tipo de documento', ref: 'tiposdocumento', max: 100, sec: 'Documentos'},   /* a lista vem de Cadastros > Tipos de documento */
    {k: 'docs', h: 'Nº dos documentos', r: 'Nº dos documentos (separe por ponto e vírgula)', max: 400, sec: 'Documentos'},
    {k: 'doc_qtd', h: 'Qtd. documentos', r: 'Quantidade de documentos: calculada', t: 'num', ro: 1, sec: 'Documentos'},
    {k: 'lacre', h: 'Lacre da carga', r: 'Lacre da carga', max: 40, sec: 'Documentos'},
    /* leitura automática da balança (js/balanca-auto.js): quem decide a origem é movAntes_ */
    {k: 'orig1', h: 'Origem da 1ª pesagem', r: 'Origem da 1ª pesagem', t: 'sel', o: ['Balança', 'Manual'], sec: 'Pesagem'},
    {k: 'orig2', h: 'Origem da 2ª pesagem', r: 'Origem da 2ª pesagem', t: 'sel', o: ['Balança', 'Manual'], sec: 'Pesagem'},
    /* motivo de a saída não ter sido autorizada (Autorizar Saída): obrigatório ao marcar "Não autorizada", ver movAntes_ */
    {k: 'aut_motivo', h: 'Motivo da não autorização', r: 'Motivo da não autorização', max: 200, sec: 'Autorização de saída'},
    {k: 'ce', h: 'Lote (CE)', r: 'Lote da carga (CE Mercante)', max: 30, lbl: 1, sec: 'Entrada'},
    {k: 'viagem', h: 'Viagem', r: 'Viagem da embarcação (vem do lote)', max: 20, ro: 1, sec: 'Entrada'},
    {k: 'mot_cpf', h: 'CPF do motorista', r: 'CPF do motorista (quando escolhido do cadastro)', max: 20, sec: 'Entrada'},
    /* instalação escolhida quando o destino é "Instalação portuária" ou "Instalação de terceiros" (nome da área em Cadastros > Áreas); quem valida é movAntes_ */
    {k: 'instalacao', h: 'Instalação', r: 'Instalação de destino (escolhida no Pré-Gate, a partir de Cadastros > Áreas)', max: 100, ro: 1, sec: 'Entrada'},
    /* quando o Portão Principal registrou a passagem do veículo (só o servidor grava, ver movAntes_) */
    {k: 'ent_reg_em', h: 'Entrada registrada em', r: 'Data e hora do registro de entrada', t: 'datahora', ro: 1, sec: 'Entrada'},
    /* pesagem de teste (amostra): não soma no movimentado nem no saldo; quem valida é movAntes_ */
    {k: 'teste', h: 'Pesagem de teste', r: 'Pesagem de teste (amostra, não conta no total)', t: 'sel', o: ['Sim'], sec: 'Pesagem'},
    {k: 'teste_un', h: 'Unidades no teste', r: 'Unidades levadas na pesagem de teste', t: 'num', sec: 'Pesagem'},
    {k: 'lib_motivo', h: 'Liberado sem pesagem (motivo)', r: 'Liberação sem pesagem: motivo (só administrador)', max: 200, sec: 'Autorização de saída'}])},
  clientes: {aba: 'CAD_CLIENTES', legado: 'Cliente', rot: 'Clientes', un: 'cliente', cols: sisCols_().concat([
    {k: 'nome', h: 'Nome', r: 'Nome / razão social', req: 1, l: 1, max: 80},
    {k: 'doc', h: 'CNPJ / CPF', r: 'CNPJ / CPF', max: 20, l: 1},
    {k: 'contato', h: 'Contato', r: 'Pessoa de contato', max: 60},
    {k: 'tel', h: 'Telefone', r: 'Telefone', max: 30, l: 1},
    {k: 'email', h: 'E-mail', r: 'E-mail', max: 80},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_())},
  embalagens: {aba: 'CAD_EMBALAGENS', rot: 'Embalagens', un: 'embalagem', semente: [['Granel sólido', 'GS'], ['Granel líquido', 'GL'], ['Sacos', 'SC'], ['Big Bags', 'BB'], ['Carga Geral', 'CG'], ['Contêiner', 'CT']], cols: sisCols_().concat([
    {k: 'nome', h: 'Embalagem', r: 'Nome da embalagem', req: 1, l: 1, max: 40},
    {k: 'sigla', h: 'Sigla', r: 'Sigla (2 letras)', max: 4, l: 1},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_())},
  produtos: {aba: ABA_PROD, rot: 'Produtos', un: 'produto', semId: 1, semExcluir: 1, cols: [   /* a aba PRODUTOS do Line-up: o nome é a chave */
    {k: 'nome', h: 'Produto', r: 'Nome do produto', req: 1, l: 1, max: 40},
    {k: 'tipo', h: 'Tipo padrão', r: 'Tipo de carga padrão', t: 'sel', o: ['GS', 'GL', 'SC', 'BB', 'CG', 'CT'], l: 1},
    {k: 'ativo', h: 'Ativo', r: 'Cadastro ativo', t: 'ativo'},
    {k: 'ncm', h: 'NCM (começo do código)', r: 'NCM (Receita Federal)', max: 240, l: 1},
    {k: 'grupo', h: 'Grupo', r: 'Nome popular no Line-up público (ex.: FERTILIZANTE)', max: 40, l: 1}]},
  paises: {aba: 'CAD_PAISES', rot: 'Países', un: 'país', cols: sisCols_().concat([   /* só os países que NÃO estão na lista padrão do sistema (js/paises.js); a lista padrão não é gravada aqui */
    {k: 'nome', h: 'País', r: 'Nome do país', req: 1, l: 1, max: 60},
    {k: 'a2', h: 'Sigla (2 letras)', r: 'Sigla de 2 letras (ISO, ex.: br) — dá a bandeira', req: 1, l: 1, max: 2},
    {k: 'a3', h: 'Sigla (3 letras)', r: 'Sigla de 3 letras (ISO, ex.: BRA)', max: 3, l: 1},
    {k: 'nac', h: 'Nacionalidade', r: 'Nacionalidade / nome da bandeira (ex.: brasileira)', max: 40, l: 1}], fimCols_())},
  portos: {aba: ABA_PORTOS, rot: 'Portos', un: 'porto', semId: 1, semExcluir: 1, cols: [   /* a aba PORTOS (lista fechada usada em Origem/Destino, Porto anterior e Próximo porto): o nome é a chave */
    {k: 'nome', h: 'Porto', r: 'Nome do porto', req: 1, l: 1, max: 60},
    {k: 'pais', h: 'País', r: 'País', req: 1, l: 1, max: 60},
    {k: 'locode', h: 'UN/LOCODE', r: 'UN/LOCODE (5 letras, ex.: BRRCF)', max: 5, l: 1},
    {k: 'ativo', h: 'Ativo', r: 'Cadastro ativo', t: 'ativo'}]},
  motoristas: {aba: 'CAD_MOTORISTAS', rot: 'Motoristas', un: 'motorista', semAtivo: 1,
    ordem: ['nome', 'cpf', 'cnh', 'cnh_val', 'cat', 'origem', 'rg', 'rg_emissao', 'rg_orgao', 'proibida', 'proib_motivo'],   /* ordem na tela */
    cols: sisCols_().concat([
    {k: 'nome', h: 'Nome', r: 'Nome do Motorista', req: 1, l: 1, max: 80},
    {k: 'cpf', h: 'CPF', r: 'CPF nº', req: 1, max: 20, l: 1},
    {k: 'cnh', h: 'CNH', r: 'Nº da CNH', req: 1, max: 20, l: 1},
    {k: 'cat', h: 'Categoria CNH', r: 'Categoria', t: 'sel', o: ['A', 'B', 'C', 'D', 'E', 'AB', 'AC', 'AD', 'AE'], l: 1},
    /* oculto: saiu do cadastro, mas a coluna fica na planilha (a aba é lida por posição) e o que já estava nela é mantido */
    {k: 'tel', h: 'Telefone', oculto: 1},
    {k: 'empresa', h: 'Empresa', oculto: 1},
    {k: 'obs', h: 'Observações', oculto: 1, max: 300}], fimCols_(), [
    /* colunas novas, sempre no fim (a aba é lida por posição). Saem na Autorização de Entrada impressa. */
    {k: 'rg', h: 'RG', r: 'R.G.', max: 20},
    {k: 'cnh_val', h: 'Validade da CNH', r: 'Validade da CNH', req: 1, t: 'data', l: 1},
    {k: 'origem', h: 'Origem dos documentos', r: 'Origem dos Documentos', t: 'radio', o: ['Brasil', 'Outros Países']},
    {k: 'proibida', h: 'Entrada proibida', r: 'Entrada Proibida', t: 'check', l: 1},
    {k: 'rg_emissao', h: 'RG data de emissão', r: 'Data Emissão', t: 'data'},
    {k: 'rg_orgao', h: 'RG órgão emissor', r: 'Órgão Emissor', max: 20},
    {k: 'proib_motivo', h: 'Motivo da proibição', r: 'Motivo da proibição', t: 'area', l: 1, max: 200}])},
  veiculos: {aba: 'CAD_VEICULOS', rot: 'Veículos', un: 'veículo', cols: sisCols_().concat([
    {k: 'nome', h: 'Placa', r: 'Placa (cavalo)', req: 1, l: 1, max: 12},
    {k: 'carreta', h: 'Placa da carreta', r: 'Placa da carreta', max: 12, l: 1},
    {k: 'tipo', h: 'Tipo', r: 'Tipo', t: 'sel', o: TIPOS_VEIC_, l: 1},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_())},
  agencias: {aba: 'CAD_AGENCIAS', legado: 'Agência de navegação', rot: 'Agências', un: 'agência', cols: sisCols_().concat([
    {k: 'nome', h: 'Nome', r: 'Agência de navegação', req: 1, l: 1, max: 80},
    {k: 'contato', h: 'Contato', r: 'Contato principal', max: 60, l: 1},
    {k: 'tel', h: 'Telefone', r: 'Telefone', max: 30, l: 1},
    {k: 'email', h: 'E-mail', r: 'E-mail', max: 80},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_(), [
    /* campos novos: depois de "Alterado em", para não mudar a posição das colunas da planilha que já existe */
    {k: 'doc', h: 'CNPJ', r: 'CNPJ', max: 20, l: 1},
    {k: 'contatos', h: 'Outros contatos', r: 'Outros contatos (nome e telefone)', t: 'area', max: 300}])},
  operadores: {aba: 'CAD_OPERADORES', legado: 'Operador portuário', rot: 'Operadores', un: 'operador', cols: sisCols_().concat([
    {k: 'nome', h: 'Nome', r: 'Operador portuário', req: 1, l: 1, max: 80},
    {k: 'doc', h: 'CNPJ', r: 'CNPJ', max: 20},
    {k: 'contato', h: 'Contato', r: 'Responsável técnico / contato', max: 60},
    {k: 'tel', h: 'Telefone', r: 'Telefone', max: 40},
    {k: 'obs', h: 'Observações', r: 'Observações', t: 'area', max: 300}], fimCols_(), [
    /* campos novos: ficam DEPOIS de "Alterado em" para não mudar a posição das colunas da planilha que já existe */
    {k: 'tipos', h: 'Tipos de carga', r: 'Qualificado para os tipos de carga', t: 'multi', o: TIPOS_CARGA_OP_, l: 1},
    {k: 'validade', h: 'Validade do certificado', r: 'Vencimento do certificado', t: 'data', l: 1},
    {k: 'email', h: 'E-mail', r: 'E-mail', max: 80},
    {k: 'end', h: 'Endereço', r: 'Endereço (com CEP)', max: 160},
    {k: 'cert', h: 'Certificado nº', r: 'Certificado nº', max: 12, l: 1},
    {k: 'emissao', h: 'Emissão do certificado', r: 'Emissão do certificado', t: 'data'},
    {k: 'licenca', h: 'Vencimento da licença ambiental', r: 'Vencimento da licença ambiental', t: 'data'},
    {k: 'siscomex', h: 'Credenciado no Siscomex', r: 'Credenciado no Siscomex', t: 'sel', o: ['Sim', 'Não']},
    {k: 'seguro', h: 'Vencimento do seguro', r: 'Vencimento do seguro (apólice)', t: 'data', l: 1},
    {k: 'ativ', h: 'Atividades portuárias', r: 'Qualificado para as atividades portuárias', t: 'multi', o: ATIV_OP_},
    {k: 'curto', h: 'Nome curto', r: 'Nome curto (é o que aparece nos cards e na tela pública)', max: 30, l: 1}])}
};
function entNorm_(ent) { return ent === 'bercos' ? 'cais' : ent; }   /* nome antigo do cadastro (telas ainda não atualizadas) */
/* grupos da tela do lote: só a ordem no formulário; a ordem das colunas na aba não muda */
function agruparLote_() {
  var despacho = 'requer_desemb status_adu tipo_doc di situacao_adu decl_em canal peso_liq_decl peso_bru_decl afrmm_icms adu_em area'.split(' ');
  var acomp = 'sit libpor libem saldo os lote_num modal operador'.split(' ');
  CAD_.duimps.cols.forEach(function (c) {
    if (c.t === 'sis' || c.t === 'ativo') return;
    c.gr = despacho.indexOf(c.k) >= 0 ? 2 : acomp.indexOf(c.k) >= 0 ? 3 : 1;
    c.sec = ['Carga', 'Despacho', 'Acompanhamento'][c.gr - 1];
  });
}
function cadDef_(ent) { ent = entNorm_(ent); if (ent === 'duimps') agruparLote_(); var d = Object.prototype.hasOwnProperty.call(CAD_, ent) ? CAD_[ent] : null; if (!d) throw erro('Cadastro desconhecido.'); return d; }
var ABAS_CONFERIDAS_ = {};   /* dura só o pedido atual: evita reler o cabeçalho da mesma aba várias vezes */
function cadAba_(ent) {
  ent = entNorm_(ent);
  var d = cadDef_(ent), ss = ss_(), s = ss.getSheetByName(d.aba), migrou = false;
  if (s && ABAS_CONFERIDAS_[ent]) return s;
  if (!s && d.abaAnt) { var ant = ss.getSheetByName(d.abaAnt); if (ant) { ant.setName(d.aba); s = ant; migrou = true; } }   /* aba com o nome antigo: renomeia (os dados ficam) */
  if (s) {   /* planilha criada numa versão anterior: acrescenta, no fim, as colunas que a definição ganhou depois */
    if (s.getMaxColumns() < d.cols.length) s.insertColumnsAfter(s.getMaxColumns(), d.cols.length - s.getMaxColumns());
    var cab = s.getRange(1, 1, 1, d.cols.length).getValues()[0];
    d.cols.forEach(function (c, j) { if (!cab[j]) s.getRange(1, j + 1).setValue(c.h); });
    if (migrou && ent === 'cais') cadMigraCais_(s, d);
    ABAS_CONFERIDAS_[ent] = 1;
    return s;
  }
  if (ent === 'produtos') return abaProd_(true);
  if (ent === 'portos') return abaPortos_(true);
  s = ss.insertSheet(d.aba);
  s.appendRow(d.cols.map(function (c) { return c.h; })); s.setFrozenRows(1); s.setColumnWidth(d.cols.length > 2 ? 3 : 1, 220);
  if (d.semente) d.semente.forEach(function (x) { s.appendRow(['c' + Utilities.getUuid().slice(0, 8), x[0], x[1], '', 'sim', 'sistema', agora_()]); });
  if (d.semente2) d.semente2.forEach(function (x) {   /* linhas iniciais por nome de campo (k), qualquer cadastro */
    var o = {id: 'c' + Utilities.getUuid().slice(0, 8), ativo: 'sim', por: 'sistema', em: agora_()}; Object.keys(x).forEach(function (k) { o[k] = x[k]; });
    s.appendRow(d.cols.map(function (c) { return o[c.k] === undefined ? '' : o[c.k]; }));
  });
  if (ent === 'berco') cadSemeiaBercos_(s, d);
  if (ent === 'embarcacoes') embSemeia_(s, d);
  return s;
}
/* ---------- cadastro de Embarcações ---------- */
var EMB_CAMPOS_ = ['nacionalidade', 'tipo_embarcacao', 'comprimento', 'calado', 'dwt', 'gt'];
function embImo_(v) { var i = String(v == null ? '' : v).replace(/\D/g, ''); return /^\d{6,7}$/.test(i) ? i : ''; }
function embAnt_(o) { return String(o.anteriores || '').split(';').map(function (x) { return norm(x); }).filter(Boolean); }
/* Acha o navio na lista. Com IMO, o IMO decide; um registro de mesmo nome ainda sem IMO é o mesmo navio.
   Sem IMO, vale o nome atual e, se não houver, um nome anterior. Devolve -1 = não existe; -2 = há mais de um (não dá para saber qual). */
function embAcha_(L, nome, imo) {
  var n = norm(nome), i;
  if (imo) for (i = 0; i < L.length; i++) if (embImo_(L[i].imo) === imo) return i;
  var atual = [], velho = [];
  L.forEach(function (o, j) { if (imo && embImo_(o.imo)) return; if (norm(o.nome) === n) atual.push(j); else if (embAnt_(o).indexOf(n) >= 0) velho.push(j); });
  var c = atual.length ? atual : velho;
  return !c.length ? -1 : c.length === 1 ? c[0] : -2;
}
/* Primeira abertura: um registro por navio do histórico. A escala mais recente manda no nome; campo vazio é completado pelas anteriores. */
function embSemeia_(s, d) {
  var itens = ler_().itens.filter(function (o) { return o.sit !== 'rascunhos'; });
  var quando = function (o) { var x = o.desatrac || o.atrac || o.chegada_conf || o.prev_chegada; if (x instanceof Date) return +x; var p = ms_(fmtData(x)); return p || 0; };
  itens.sort(function (a, b) { return quando(b) - quando(a); });
  itens.sort(function (a, b) { return (embImo_(b.imo) ? 1 : 0) - (embImo_(a.imo) ? 1 : 0); });   /* primeiro os que têm IMO (a ordem por data se mantém) */
  var L = [];
  itens.forEach(function (o) {
    var nome = txt_(o.navio, 60), imo = embImo_(o.imo); if (!nome) return;
    var i = embAcha_(L, nome, imo);
    if (i === -2) return;   /* escala sem IMO de um nome que tem homônimos: não dá para saber de quem é */
    var e;
    if (i < 0) { e = {nome: nome, imo: imo, anteriores: ''}; L.push(e); }
    else {
      e = L[i];
      if (norm(e.nome) !== norm(nome) && embAnt_(e).indexOf(norm(nome)) < 0) e.anteriores = (e.anteriores ? e.anteriores + '; ' : '') + nome;
    }
    EMB_CAMPOS_.forEach(function (k) { if (e[k] == null || e[k] === '') e[k] = embCampo_(k, o[k]); });
  });
  if (!L.length) return;
  L.sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); });
  var linhas = L.map(function (e) {
    e.id = 'c' + Utilities.getUuid().slice(0, 8); e.ativo = 'sim'; e.por = 'sistema'; e.em = agora_();
    return d.cols.map(function (c) { return e[c.k] == null ? '' : e[c.k]; });
  });
  if (linhas.length + 1 > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), linhas.length + 1 - s.getMaxRows());
  d.cols.forEach(function (c, j) { if (c.t !== 'num') s.getRange(2, j + 1, linhas.length, 1).setNumberFormat('@'); });
  s.getRange(2, 1, linhas.length, d.cols.length).setValues(linhas);
}
function embCampo_(k, v) { if (k === 'nacionalidade' || k === 'tipo_embarcacao') return txt_(v, 60); var n = toNum(v); return n === '' || n <= 0 ? '' : n; }
/* Depois de salvar uma escala publicada: navio novo entra no cadastro; no que já existe, só são preenchidos os campos VAZIOS (nada é trocado). */
function embDaEscala_(u, f) {
  var nome = txt_(f('navio'), 60), imo = embImo_(f('imo')); if (!nome) return;
  var lock = LockService.getScriptLock(), meu = !lock.hasLock(); if (meu) lock.waitLock(20000);
  try {
    var d = cadDef_('embarcacoes'), s = cadAba_('embarcacoes'), pos = d.cols.map(function (c) { return c.k; }), n = s.getLastRow();
    var vals = n > 1 ? s.getRange(2, 1, n - 1, d.cols.length).getValues() : [];
    var L = vals.map(function (row) { var o = {}; pos.forEach(function (k, j) { o[k] = row[j]; }); return o; });
    var i = embAcha_(L, nome, imo); if (i === -2) return;
    if (i < 0) {
      var reg = {id: 'c' + Utilities.getUuid().slice(0, 8), nome: nome, imo: imo, ativo: 'sim', por: u.nome, em: agora_()};
      EMB_CAMPOS_.forEach(function (k) { reg[k] = embCampo_(k, f(k)); });
      gravarTexto_(s, n + 1, d.cols.map(function (c) { return reg[c.k] == null ? '' : reg[c.k]; }), d.cols);
      log_(u, 'cadastrou embarcação (automático)', '', nome, '', 'Embarcações: ' + nome + (imo ? ' · IMO ' + imo : ''));
      return;
    }
    var novos = {imo: imo}; EMB_CAMPOS_.forEach(function (k) { novos[k] = embCampo_(k, f(k)); });
    Object.keys(novos).forEach(function (k) {
      if (novos[k] === '' || String(L[i][k] == null ? '' : L[i][k]) !== '') return;
      var rg = s.getRange(i + 2, pos.indexOf(k) + 1); if (d.cols[pos.indexOf(k)].t !== 'num') rg.setNumberFormat('@'); rg.setValue(novos[k]);
    });
  } finally { if (meu) lock.releaseLock(); }
}
function embLista_() {
  try { return cadItens_('embarcacoes').filter(function (o) { return o.ativo !== 'nao' && o.nome; }).map(function (o) {
    var x = {id: o.id, nome: o.nome, imo: o.imo, anteriores: o.anteriores}; EMB_CAMPOS_.forEach(function (k) { x[k] = o[k]; }); return x;
  }); } catch (e) { return []; }
}
/* Ao criar a aba de berços, traz os que já estavam digitados nos cais. */
function cadSemeiaBercos_(s, d) {
  var vistos = {};
  cadItens_('cais').forEach(function (cais) {
    String(cais.bercos || '').split(/[\s,;]+/).filter(Boolean).forEach(function (n) {
      if (vistos[n]) return; vistos[n] = 1;
      var o = {id: 'c' + Utilities.getUuid().slice(0, 8), nome: n, ativo: 'sim', por: 'sistema', em: agora_()};
      var r = s.getLastRow() + 1, rg = s.getRange(r, 1, 1, d.cols.length);
      rg.setNumberFormat('@'); rg.setValues([d.cols.map(function (c) { return o[c.k] || ''; })]);
    });
  });
}
/* Migração única CAD_BERCOS -> CAD_CAIS: troca os títulos "Berço" e "Área" e põe, em cada linha antiga, o nome dela na coluna "Berços"
   (antes cada linha ERA um berço). Depois o administrador renomeia o cais e junta os berços que pertencem ao mesmo cais. */
function cadMigraCais_(s, d) {
  var pos = d.cols.map(function (c) { return c.k; }), iN = pos.indexOf('nome'), iA = pos.indexOf('area'), iB = pos.indexOf('bercos');
  s.getRange(1, iN + 1).setValue(d.cols[iN].h); s.getRange(1, iA + 1).setValue(d.cols[iA].h);
  var n = s.getLastRow(); if (n < 2) return;
  var nomes = s.getRange(2, iN + 1, n - 1, 1).getValues(), bercos = s.getRange(2, iB + 1, n - 1, 1).getValues();
  var novos = bercos.map(function (b, i) {
    var atual = String(b[0] == null ? '' : b[0]).trim(), nome = String(nomes[i][0] == null ? '' : nomes[i][0]).trim();
    if (atual || !nome) return [atual];
    try { return [bercoNome_(nome)]; } catch (e) { return ['']; }
  });
  var rg = s.getRange(2, iB + 1, n - 1, 1); rg.setNumberFormat('@'); rg.setValues(novos);
}
function cadPodeEditar_(u) { if (!(u.admin || (u.etapas && u.etapas.length))) throw erro('Seu usuário não tem permissão para alterar cadastros. Peça ao administrador.'); }
function dataBr_(v, rot) {   /* aceita dd/MM/aaaa, aaaa-MM-dd ou uma data da planilha; devolve dd/MM/aaaa (ou vazio) */
  if (v instanceof Date) return Utilities.formatDate(v, 'America/Sao_Paulo', 'dd/MM/yyyy');
  var t = String(v == null ? '' : v).trim(); if (!t) return '';
  var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(t), d, mo, y;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else { m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t); if (!m) throw erro('Data inválida em "' + rot + '". Use dia/mês/ano.'); d = +m[1]; mo = +m[2]; y = +m[3]; }
  var dt = new Date(y, mo - 1, d); if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) throw erro('Data inválida em "' + rot + '".');
  return ('0' + d).slice(-2) + '/' + ('0' + mo).slice(-2) + '/' + y;
}
/* Data e hora: aceita aaaa-MM-ddTHH:mm (campo do navegador), dd/MM/aaaa HH:mm ou uma data da planilha; devolve dd/MM/aaaa HH:mm (ou vazio). */
function dataHoraBr_(v, rot) {
  if (v instanceof Date) return Utilities.formatDate(v, 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm');
  var t = String(v == null ? '' : v).trim(); if (!t) return '';
  var m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/.exec(t), y, mo, d, h, mi;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; h = +m[4]; mi = +m[5]; }
  else { m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})[ T](\d{1,2}):(\d\d)/.exec(t); if (!m) throw erro('Data e hora inválidas em "' + rot + '". Use dia/mês/ano e hora:minuto.'); d = +m[1]; mo = +m[2]; y = +m[3]; h = +m[4]; mi = +m[5]; }
  var dt = new Date(y, mo - 1, d, h, mi);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d || h > 23 || mi > 59) throw erro('Data e hora inválidas em "' + rot + '".');
  return ('0' + d).slice(-2) + '/' + ('0' + mo).slice(-2) + '/' + y + ' ' + ('0' + h).slice(-2) + ':' + ('0' + mi).slice(-2);
}
function dhData_(s) { var m = /^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)$/.exec(String(s || '')); return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]) : null; }
function agoraBr_() { return Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm'); }
/* Regras do Movimento de veículos, aplicadas ao salvar (dentro do lock). velha = linha atual da planilha (null se for entrada nova). */
/* Cadastros > Motoristas, "Entrada Proibida". Com CPF dos dois lados, o CPF decide; sem CPF, vale o nome. */
/* Lê só as colunas vizinhas pedidas (de "de" até "ate") de um cadastro grande, sem montar nem ordenar os registros. */
function cadColunas_(ent, de, ate) {
  var d = cadDef_(ent), s = cadAba_(ent), k = d.cols.map(function (c) { return c.k; }), i = k.indexOf(de), n = s.getLastRow();
  return n < 2 ? [] : s.getRange(2, i + 1, n - 1, k.indexOf(ate) - i + 1).getValues();
}
function motoristaLiberado_(novo) {
  if (!cadColunas_('motoristas', 'proibida', 'proibida').some(function (l) { return l[0] === 'Sim'; })) return;   /* ninguém proibido: não precisa ler o cadastro inteiro */
  var cpf = String(novo.mot_cpf || '').replace(/\D/g, ''), k = chavePorto_(novo.motorista);
  var barrado = cadItens_('motoristas').filter(function (m) {
    if (m.proibida !== 'Sim') return false;
    var c = String(m.cpf || '').replace(/\D/g, '');
    return cpf && c ? c === cpf : !!k && chavePorto_(m.nome) === k;
  })[0];
  if (barrado) throw erro('Entrada proibida para o motorista "' + novo.motorista + '" (Cadastros > Motoristas).' + (barrado.proib_motivo ? ' Motivo: ' + barrado.proib_motivo + '.' : '') + (cpf ? '' : ' Se for um homônimo, escolha o motorista na lista, com o CPF.'));
}
/* Placa brasileira, sempre gravada igual: maiúsculas, sem traço nem espaço. Antiga AAA9999 ou Mercosul AAA9A99.
   Placa já gravada fora do padrão (registro antigo) continua aceita enquanto não for alterada. */
function placaValor_(v, antiga, rotulo) {
  var p = placaChave_(v);
  if (!p || p === placaChave_(antiga) || /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p)) return p;
  throw erro(rotulo + ' inválida: "' + v + '". Use o formato antigo (ABC1234) ou Mercosul (ABC1D23).');
}
function movAntes_(novo, velha, pos, vals, registrarEntrada) {
  var iNome = pos.indexOf('nome');
  if (velha) novo.nome = String(velha[iNome]);   /* o número da entrada nunca muda */
  else { var max = maiorExcluido_(iNome); vals.forEach(function (row) { var n = parseInt(row[iNome], 10); if (n > max) max = n; }); novo.nome = String(max + 1); }
  if (!velha || String(velha[pos.indexOf('motorista')]) !== String(novo.motorista) || String(velha[pos.indexOf('mot_cpf')]) !== String(novo.mot_cpf)) motoristaLiberado_(novo);
  [['placa', 'Placa do veículo'], ['carreta', 'Placa da carreta'], ['bitrem', 'Placa do bi-trem']].forEach(function (p) { novo[p[0]] = placaValor_(novo[p[0]], velha ? velha[pos.indexOf(p[0])] : '', p[1]); });
  var carga = novo.destino === 'Embarcação' && novo.finalidade === 'Descarga de Produtos';   /* carga que sai do navio: exige lote liberado e com saldo */
  /* Instalação portuária com carga (entrega, retirada, transferência): a carga ainda é responsabilidade do Porto e pode ser vinculada a um documento (lote) e/ou a um cliente.
     Na RETIRADA exige-se pelo menos um dos dois (ver mais abaixo). Instalação de terceiros: a carga não é mais do Porto, então nunca se vincula documento; cliente e produto são só controle. */
  var portoCarga = novo.destino === DEST_PORTO_ && novo.finalidade !== 'Serviços', retPorto = novo.destino === DEST_PORTO_ && novo.finalidade === 'Retirada de carga';
  var embarque = novo.destino === 'Embarcação' && novo.finalidade === 'Embarque de Produtos', navio = carga || embarque;   /* carga de/para o navio */
  if (!navio && !portoCarga) novo.ce = '';
  if (carga && String(novo.instalacao || '').trim() && novo.oper === 'Embarcação → Fora do porto (Descarga)') novo.oper = 'Embarcação → Armazém do porto (Vira)';
  if (novo.destino === DEST_TERC_) novo.di = '';
  if (portoCarga && novo.ce) {
    var docP = cadItens_('duimps').filter(function (x) { return x.nome === novo.ce && x.ativo !== 'nao'; })[0];
    if (!docP) throw erro('O documento (lote ' + novo.ce + ') não está cadastrado ou está inativo.');
    if (!velha || String(velha[pos.indexOf('ce')]) !== String(novo.ce)) {
      if (docP.sit !== 'Liberada') throw erro('O lote ' + docP.nome + ' ainda não foi liberado pelo coordenador.');
    }
    if (novo.cliente && norm(novo.cliente) !== norm(docP.cliente)) throw erro('O documento ' + (docP.di || docP.nome) + ' pertence ao cliente \"' + docP.cliente + '\", e não a \"' + novo.cliente + '\". Troque o cliente ou o documento.');
    novo.di = docP.di; novo.embarcacao = docP.embarcacao; novo.viagem = docP.viagem; novo.cliente = docP.cliente; novo.produto = docP.produto;
  }
  /* embarcação sem nenhum lote cadastrado: não há documento a exigir nas operações de armazém */
  var semLotes = !!novo.embarcacao && !navioTemLotes_(novo.embarcacao);
  /* Noronha: não se exige cliente, mercadoria nem documento */
  var noronha = norm(novo.cliente) === norm('EMBARCAÇÕES NORONHA') || ((novo.destino === 'Embarcação' || /Embarcação/.test(String(novo.oper || ''))) && !!novo.embarcacao && navioNoronha_(novo.embarcacao));
  /* Embarque e descarga: a ENTRADA não pede documento. Ele é escolhido na 1ª pesagem (Balança) e só quando o navio tem carga de longo curso ou Mercosul. */
  if (navio && novo.ce && (!velha || String(velha[pos.indexOf('ce')]) !== String(novo.ce))) {
    var doc = cadItens_('duimps').filter(function (x) { return x.nome === novo.ce && x.ativo !== 'nao'; })[0];
    if (!doc) throw erro('O documento (lote ' + novo.ce + ') não está cadastrado ou está inativo.');
    if (doc.sit !== 'Liberada') throw erro('O lote ' + doc.nome + ' ainda não foi liberado pelo coordenador.');
    if (!(doc.saldo > 0) && doc.modal !== 'Descarga direta') throw erro('O lote ' + doc.nome + ' está sem saldo.');
    if (novo.cliente && doc.cliente && norm(novo.cliente) !== norm(doc.cliente)) throw erro('O documento ' + (doc.di || doc.nome) + ' pertence ao cliente "' + doc.cliente + '", e não a "' + novo.cliente + '". Troque o cliente ou o documento.');
    novo.di = doc.di; novo.embarcacao = doc.embarcacao; novo.viagem = doc.viagem; novo.cliente = doc.cliente || novo.cliente; novo.produto = doc.produto || novo.produto;
  }
  /* DESCARGA de navio de longo curso / Mercosul: o caminhão só é autorizado sabendo qual DI/DUIMP vai buscar (liberada pelo coordenador, com número).
     Só em entrada nova ou quando muda o navio, o documento ou o tipo de entrada: o que já estava gravado continua editável. */
  var mudouCarga = !velha || ['destino', 'finalidade', 'embarcacao', 'ce'].some(function (k) { return pos.indexOf(k) >= 0 && String(velha[pos.indexOf(k)]) !== String(novo[k] == null ? '' : novo[k]); });
  if (carga && !noronha && novo.embarcacao && mudouCarga && navioExterior_(novo.embarcacao)) {
    var dc = novo.ce ? cadItens_('duimps').filter(function (x) { return x.nome === novo.ce && x.ativo !== 'nao'; })[0] : null;
    if (!dc) throw erro('Escolha a DI/DUIMP que o caminhão vai buscar. Se o navio não tiver nenhuma liberada, peça ao coordenador para lançar na embarcação.');
    if (!dc.di) throw erro('O lote ' + dc.nome + ' está sem o número da DI/DUIMP.');
    if (norm(dc.embarcacao) !== norm(novo.embarcacao) || dc.fluxo === 'Embarque') throw erro('O documento ' + dc.di + ' não é da descarga desta embarcação.');
  }
  if (navio && !noronha && !novo.ce && novo.peso1 !== '' && (!velha || String(velha[pos.indexOf('peso1')]) === '') && docsNavio_(novo.embarcacao, embarque ? 'Embarque' : 'Descarga').length)
    throw erro('Escolha o documento da carga na 1ª pesagem (carga de longo curso ou Mercosul).');
  /* TRAVA ADUANEIRA: lote de longo curso (exige desembaraço) só movimenta com status "Liberado". Confere ao vincular/trocar o lote e na 1ª pesagem
     (o status pode mudar entre o agendamento e a pesagem). Cabotagem, carga nacional e lote antigo (sem o campo) passam direto. */
  if (novo.ce) {
    var ceMudou = !velha || String(velha[pos.indexOf('ce')]) !== String(novo.ce), primeira = novo.peso1 !== '' && (!velha || String(velha[pos.indexOf('peso1')]) === '');
    var operMudou = !!velha && String(velha[pos.indexOf('oper')]) !== String(novo.oper);
  }
  if (novo.embarcacao) novo.embarcacao = embLineupValor_(novo.embarcacao, velha ? txt_(velha[pos.indexOf('embarcacao')], 80) : '');   /* a embarcação da entrada é a do Line-up (o que a entrada já tinha continua aceito) */
  testeConfere_(novo, velha, pos);
  var qd = String(novo.docs || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean); novo.doc_qtd = qd.length || '';   /* a quantidade é sempre a contagem da lista de documentos */
  var agora = agoraBr_();
  if (!velha && !novo.ent_em) novo.ent_em = agora;
  /* registro de entrada: vale o que já está gravado (nenhum formulário apaga); o Portão Principal marca uma vez só */
  var iReg = pos.indexOf('ent_reg_em');
  novo.ent_reg_em = velha ? dataHoraBr_(velha[iReg], 'Data e hora do registro de entrada') : '';
  if (registrarEntrada && velha && !novo.ent_reg_em) novo.ent_reg_em = agora;
  [['peso1', '1ª pesagem'], ['peso2', '2ª pesagem']].forEach(function (p) {
    var v = novo[p[0]]; if (v === '') return;
    if (v < 0 || v > 200000) throw erro('Peso inválido na ' + p[1] + '. Informe em quilos (0 a 200.000).');
  });
  if ((!velha || chavePorto_(velha[pos.indexOf('placa')]) !== chavePorto_(novo.placa)) && !novo.sai_em && vals.some(function (row) { return row !== velha && chavePorto_(row[pos.indexOf('placa')]) === chavePorto_(novo.placa) && !row[pos.indexOf('sai_em')] && !row[pos.indexOf('virou')]; })) throw erro('A placa ' + novo.placa + ' já tem uma entrada em aberto no terminal.');
  if (novo.oper && novo.peso1 !== '') {
    var rg = REGRA_OPER_[novo.oper], falta = [['motorista', 'Motorista'], ['transp', 'Transportadora']];
    if (rg.indexOf('c') >= 0 && !noronha) falta.push(['cliente', 'Cliente'], ['produto', 'Mercadoria']);
    if (rg.indexOf('e') >= 0) falta.push(['embarcacao', 'Embarcação']);
    if (rg.indexOf('d') >= 0 && !navio && !semLotes && !noronha) falta.push(['di', 'Documento']);
    falta.forEach(function (f) { if (!novo[f[0]]) throw erro('Preencha: ' + f[1] + ' (obrigatório nesta operação).'); });
  }
  /* só embarcação atracada opera: a 1ª pesagem de descarga/embarque exige o navio atracado (o que já estava pesado segue editável) */
  if (novo.oper && /Embarcação/.test(novo.oper) && novo.embarcacao && novo.peso1 !== '' && (!velha || String(velha[pos.indexOf('peso1')]) === '')) {
    var sn = sitNavio_(novo.embarcacao);
    if (sn !== 'atracados') throw erro('Descarga e embarque só com a embarcação atracada. \"' + novo.embarcacao + '\" ' + (sn ? 'está como ' + SIT[sn] + '.' : 'não está no Line-up.'));
  }
  /* Destino e finalidade (Pré-Gate). Entrada nova exige os dois; entrada antiga, sem destino, continua editável (pesagem, saída...).
     Só se valida o que mudou: um valor histórico que saiu da lista não trava a edição do registro. */
  var iDe = pos.indexOf('destino'), iFi = pos.indexOf('finalidade');
  var deAnt = velha ? txt_(velha[iDe], 40) : '', fiAnt = velha ? txt_(velha[iFi], 60) : '';
  if (!velha || novo.destino !== deAnt || novo.finalidade !== fiAnt) {
    if (!novo.destino) throw erro('Escolha para onde o veículo vai (destino).');
    var gd = DESTINOS_FIN_.filter(function (x) { return x.d === novo.destino; })[0];
    if (!gd) throw erro('Destino inválido: ' + novo.destino + '.');
    if (!novo.finalidade) throw erro('Escolha a finalidade da entrada.');
    if (gd.f.indexOf(novo.finalidade) < 0) throw erro('A finalidade "' + novo.finalidade + '" não vale para o destino "' + novo.destino + '".');
  }
  /* Carga de/para navio (embarque e descarga): cliente e mercadoria são obrigatórios já na entrada, como a Balança exige na 1ª pesagem.
     Noronha não exige. Entrada antiga continua editável. */
  if (navio && !noronha && (!velha || novo.destino !== deAnt || novo.finalidade !== fiAnt)) {
    if (!String(novo.cliente || '').trim()) throw erro('Escolha o cliente da carga.');
    if (!String(novo.produto || '').trim()) throw erro('Escolha o produto da carga.');
  }
  /* Instalação (só para destino "Instalação portuária" ou "Instalação de terceiros"): tem de ser uma área de Cadastros > Áreas do tipo certo.
     Só se valida quando é entrada nova ou quando mudou destino/instalação; entrada antiga sem instalação continua editável. Destino de outro tipo: limpa. */
  var iIn = pos.indexOf('instalacao'), inAnt = velha && iIn >= 0 ? txt_(velha[iIn], 100) : '';
  var gdI = DESTINOS_FIN_.filter(function (x) { return x.d === novo.destino; })[0];
  novo.instalacao = String(novo.instalacao || '').trim();
  if (carga && novo.instalacao) {   /* descarga com destino a uma instalação do Porto: a carga sai do navio e entra no armazém */
    var achD = instalacoesPregate_().porto.filter(function (x) { return chavePorto_(x.n) === chavePorto_(novo.instalacao); })[0];
    if (achD) novo.instalacao = achD.n;
    else if (!velha || novo.instalacao !== inAnt) throw erro('"' + novo.instalacao + '" não está em Cadastros > Áreas como instalação portuária.');
  }
  else if (!gdI || !gdI.inst) novo.instalacao = '';
  else if (!velha || novo.destino !== deAnt || novo.instalacao !== inAnt) {
    if (!novo.instalacao) throw erro('Escolha a ' + (gdI.inst === 'terc' ? 'instalação de terceiros' : 'instalação portuária') + ' de destino.');
    var achI = instalacoesPregate_()[gdI.inst].filter(function (x) { return chavePorto_(x.n) === chavePorto_(novo.instalacao); })[0];
    if (!achI) throw erro('"' + novo.instalacao + '" não está em Cadastros > Áreas como ' + (gdI.inst === 'terc' ? 'instalação de terceiros (área com contrato de arrendamento ou cessão)' : 'instalação portuária (área sem contrato)') + ', ou está inativa.');
    novo.instalacao = achI.n;
  }
  /* Retirada de carga em instalação portuária: o caminhão vai buscar carga do Porto, então precisa estar amarrada a um documento e/ou a um cliente.
     Só se exige em entrada nova ou quando mudou destino, finalidade ou instalação (entrada antiga continua editável). */
  if (retPorto && (!velha || novo.destino !== deAnt || novo.finalidade !== fiAnt || novo.instalacao !== inAnt) && !novo.ce && !String(novo.cliente || '').trim())
    throw erro('Retirada de carga em instalação portuária: escolha o cliente (ou o documento) que vai retirar a carga.');
  novo.tipo = /^Fora/.test(novo.oper) ? 'Recebimento' : novo.oper.indexOf('→') >= 0 ? 'Retirada' : '';   /* sentido da carga sai da operação (aferição e serviços não têm) */
  if (novo.vazio && !(velha && velha[pos.indexOf('vazio')])) novo.vazio = '';   /* saída vazia desativada: só vale o que já estava gravado */
  if (novo.vazio) novo.peso2 = novo.pes2_em = '';
  /* Origem do peso: "Balança" (lido do indicador pela tela de pesagem) ou "Manual" (digitado). A tela informa; aqui só se aceita "Balança" quando o peso
     foi lançado NESTA gravação. Peso que não mudou mantém a origem de antes (registro antigo fica em branco); peso digitado (tela sem sinal da balança) chega como "Manual". */
  [['peso1', 'orig1'], ['peso2', 'orig2']].forEach(function (p) {
    var ip = pos.indexOf(p[0]), io = pos.indexOf(p[1]);
    if (novo[p[0]] === '') novo[p[1]] = '';
    else if (velha && novo[p[0]] === toNum(velha[ip])) novo[p[1]] = io >= 0 ? txt_(velha[io], 20) : '';
    else if (novo[p[1]] !== 'Balança' && novo[p[1]] !== 'Manual') throw erro('Informe o peso pela janela de pesagem da Balança.');
  });
  if (novo.peso1 !== '' && !novo.pes1_em) novo.pes1_em = agora;
  if (novo.peso2 !== '' && !novo.pes2_em) novo.pes2_em = agora;
  if (novo.peso1 !== '' && novo.peso2 !== '' && novo.peso1 === novo.peso2 && FIN_RODANDO_.indexOf(novo.finalidade) < 0) throw erro('A 1ª e a 2ª pesagem estão iguais. Confira os pesos.');   /* veículo rodando zera a balança: igual é válido */
  novo.liquido = novo.peso1 !== '' && novo.peso2 !== '' ? Math.round(Math.abs(novo.peso1 - novo.peso2) * 1000) / 1000 : '';
  balPortao_(novo, velha, pos, vals, agora);
  if (novo.aut === 'Autorizada') { if (!novo.aut_em) novo.aut_em = agora; } else novo.aut_em = '';
  /* Motivo da não autorização: exigido quando a decisão passa a "Não autorizada" (registro antigo já negado não trava outras edições); some se a saída for autorizada */
  var iAu = pos.indexOf('aut'), auAnt = velha ? txt_(velha[iAu], 20) : '';
  if (novo.aut === 'Não autorizada') { if (!novo.aut_motivo && novo.aut !== auAnt) throw erro('Informe o motivo de não autorizar a saída.'); } else novo.aut_motivo = '';
  if (novo.gate_sai && !novo.sai_em) novo.sai_em = agora;   /* escolher a portaria de saída é registrar a saída */
  if (novo.sai_em && novo.aut !== 'Autorizada') throw erro('A saída só pode ser registrada depois da autorização de saída.');
    travaCarga_(novo, velha, pos, vals);
  var ent = dhData_(novo.ent_em);
  [['pes1_em', 'da 1ª pesagem'], ['pes2_em', 'da 2ª pesagem'], ['aut_em', 'da autorização'], ['sai_em', 'da saída']].forEach(function (p) {
    var x = dhData_(novo[p[0]]); if (x && ent && x < ent) throw erro('A data ' + p[1] + ' não pode ser antes da entrada.');
  });
}
/* Pesagem de teste só para produto marcado "Só amostra" (senão um caminhão sairia do total oficial). Confere quando a marca é posta ou o produto/navio muda. */
function testeConfere_(novo, velha, pos) {
  if (novo.teste !== 'Sim') { novo.teste = ''; novo.teste_un = ''; return; }
  if (!(novo.teste_un > 0)) throw erro('Pesagem de teste: informe quantas unidades o veículo leva.');
  if (velha && ['teste', 'embarcacao', 'produto', 'cliente'].every(function (k) { return String(velha[pos.indexOf(k)] || '') === String(novo[k] || ''); })) return;
  var navio = norm(novo.embarcacao), p = chaveProd_(produtoPadrao_(novo.produto)), ok = !!navio && !!p && ler_().itens.some(function (o) {
    return o.sit !== 'desatracados' && norm(o.navio) === navio && linhasDe_(o).some(function (l) { return l.w === 'A' && chaveProd_(produtoPadrao_(l.p)) === p; });
  });
  if (!ok) throw erro('Pesagem de teste: este produto não está marcado como "Só amostra" nesta embarcação (Line-up › Operação).');
}
/* Pesagem sem passar pelos registros do Portão Principal. Só age na gravação em que o peso é lançado.
   1ª pesagem sem registro de entrada: bal_ent_auto ligado = registra a entrada sozinho; desligado = não deixa pesar.
   A saída é autorizada e registrada somente no Portão Principal. */
function balPortao_(novo, velha, pos, vals, agora) {
  var antes = function (k) { return velha ? String(velha[pos.indexOf(k)] == null ? '' : velha[pos.indexOf(k)]) : ''; };
  var primeira = novo.peso1 !== '' && antes('peso1') === '';
  if (!primeira) return;
  var cfg = cfgLer_(), vira = /\(Vira\)/.test(novo.oper || '');
  if (primeira && !novo.ent_reg_em && FIN_SO_BALANCA_.indexOf(novo.finalidade) < 0) {   /* quem desce do navio não passa pelo portão na entrada */
    if (!velha && vira) {   /* nova viagem do Vira: o veículo já está no porto */
      var iP = pos.indexOf('placa'), iR = pos.indexOf('ent_reg_em');
      vals.forEach(function (row) { if (chavePorto_(row[iP]) === chavePorto_(novo.placa) && row[iR]) novo.ent_reg_em = dataHoraBr_(row[iR], 'Data e hora do registro de entrada'); });
      if (!novo.ent_reg_em) novo.ent_reg_em = agora;
    } else if (cfg.bal_ent_auto) novo.ent_reg_em = agora;
    else throw erro('A entrada da placa ' + novo.placa + ' ainda não foi registrada no Portão Principal. A pesagem só é permitida depois desse registro.');
  }
  /* A pesagem NUNCA autoriza nem registra a saída: isso é feito somente no Portão Principal. */
}
/* Carga não sai sem as duas pesagens. Exceções: produto marcado "Só amostra" ou "Não precisa pesar" (Line-up › Operação),
   bobina (controlada por unidade, salvo se marcada "pesa tudo") e liberação do administrador com motivo. */
function exigePesagem_(u, novo, velha, pos) {
  var antes = function (k) { return velha ? String(velha[pos.indexOf(k)] == null ? '' : velha[pos.indexOf(k)]) : ''; };
  novo.lib_motivo = String(novo.lib_motivo || '').trim();
  if (novo.lib_motivo !== antes('lib_motivo') && !pode_(u, 'x_lib')) throw erro('Seu usuário não tem permissão para liberar saída sem pesagem.');
  var saindo = (novo.aut === 'Autorizada' && antes('aut') !== 'Autorizada') || (!!novo.sai_em && antes('sai_em') === '');
  if (!saindo || novo.lib_motivo || (novo.peso1 !== '' && novo.peso2 !== '')) return;
  var comCarga = ['Embarque de Produtos', 'Descarga de Produtos', FIN_EMB_, FIN_DESEMB_, 'Entrega de carga', 'Retirada de carga', 'Transferência/remanejamento de carga', 'Pesagem'];
  if (comCarga.indexOf(novo.finalidade) < 0) return;
  var navio = norm(novo.embarcacao), p = chaveProd_(produtoPadrao_(novo.produto)), w = [], linhas = [];
  var sentido = /^Embarque/.test(novo.finalidade || '') || /→ Embarcação/.test(novo.oper || '') ? 'E' : 'D';
  if (navio && p) ler_().itens.forEach(function (o) {
    if (o.sit !== 'desatracados' && norm(o.navio) === navio) linhasDe_(o).forEach(function (l) { if (l.s === sentido && chaveProd_(produtoPadrao_(l.p)) === p) linhas.push(l); });
  });
  var doCliente = linhas.filter(function (l) { return norm(l.c) === norm(novo.cliente); });
  w = (linhas.length > 1 && doCliente.length ? doCliente : linhas).map(function (l) { return l.w; });
  if (w.length && w.every(function (x) { return x === 'A' || x === 'N'; })) return;
  if (/^BOBINA/.test(p) && w.indexOf('S') < 0) return;
  throw erro('Carga não pode sair sem pesagem: faça a 1ª e a 2ª pesagem na Balança (exceção só com liberação do administrador).');
}
/* Cliente, transportadora e produto: valor novo ou alterado tem de existir no cadastro (ou no Line-up / documentos, para cliente e produto).
   Lista vazia não trava; registro antigo que não mudou continua editável. */
function vinculos_(novo, velha, pos) {
  var mudou = function (k) { return String(novo[k] || '').trim() && (!velha || String(velha[pos.indexOf(k)] || '') !== String(novo[k])); };
  if (!mudou('cliente') && !mudou('transp') && !mudou('produto')) return;
  var emp = [], prod = cadItensBase_('produtos').map(function (x) { return x.nome; }), cli = [];
  cadItensBase_('empresas').forEach(function (x) { emp.push(x.nome, x.curto); });
  cadItensBase_('duimps').forEach(function (x) { cli.push(x.cliente); prod.push(x.produto); });
  ler_().itens.forEach(function (n) { linhasDe_(n).forEach(function (l) { cli.push(l.c); prod.push(l.p); }); });
  var confere = function (k, rot, lista, chave) {
    if (!mudou(k)) return;
    var L = lista.filter(String).map(chave);
    if (L.length && L.indexOf(chave(novo[k])) < 0) throw erro(rot + ' "' + novo[k] + '" não está cadastrado. Cadastre em Configurações e Cadastros antes de continuar.');
  };
  var nome = function (s) { return chaveProd_(s); };
  if (String(novo.transp || '').trim().toUpperCase() !== 'AVULSO') confere('transp', 'Transportadora', emp, nome);   /* AVULSO = sem transportadora */
  confere('cliente', 'Cliente', emp.concat(cli), nome);
  confere('produto', 'Produto', prod.concat(PRODUTOS_PADRAO), function (s) { return chaveProd_(produtoPadrao_(s)); });
}
function cadValor_(c, v) {
  if (c.t === 'num') { var n = toNum(v); return n === '' ? '' : Math.round(n * 1000) / 1000; }
  if (c.t === 'ativo') return norm(v) === 'nao' ? 'nao' : 'sim';
  if (c.t === 'data') return dataBr_(v, c.r);
  if (c.t === 'check') return norm(v) === 'sim' ? 'Sim' : '';
  if (c.t === 'radio') return c.o.indexOf(String(v)) >= 0 ? String(v) : c.o[0];
  if (c.t === 'multi') {
    var lista = String(v == null ? '' : v).split(/[;\n]/).map(function (x) { return txt_(x, 60); }).filter(function (x, i, a2) { return x && a2.indexOf(x) === i; });
    lista.forEach(function (x) { if (c.o.indexOf(x) < 0) throw erro('Opção inválida em "' + c.r + '": ' + x + '.'); });
    return lista.join('; ');
  }
  if (c.t === 'bercos') {   /* nomes dos berços do cais (ex.: 1, 2, 00-TA), sem repetir; cada nome vale para o porto inteiro (ver cadSalvar_) */
    var LB = String(v == null ? '' : v).split(/[\s,;]+/).filter(Boolean), vb = {};
    if (LB.length > 40) throw erro('Berços demais: o máximo é 40 por cais.');
    return LB.map(function (x) { var n = bercoNome_(x); if (vb[n]) throw erro('O berço ' + n + ' aparece duas vezes na lista.'); vb[n] = 1; return n; }).join(', ');
  }
  if (c.t === 'trechos') {   /* trechos do cais: [{n: nome, b: [berços]}]; nome único no cais e cada berço em um trecho só (a conferência com a lista de berços do cais é em cadSalvar_) */
    var TR; try { TR = JSON.parse(String(v == null || v === '' ? '[]' : v)); } catch (e) { throw erro('Trechos de cais: formato inválido.'); }
    if (!Array.isArray(TR)) throw erro('Trechos de cais: formato inválido.');
    if (TR.length > 12) throw erro('Trechos demais: o máximo é 12 por cais.');
    var nomesT = {}, berT = {}, outT = TR.map(function (x) {
      var nt = txt_(x && x.n, 40); if (!nt) throw erro('Todo trecho de cais precisa de um nome (ex.: Trecho A).');
      var kt = chavePorto_(nt); if (nomesT[kt]) throw erro('O trecho "' + nt + '" aparece duas vezes neste cais.'); nomesT[kt] = 1;
      var bt = (Array.isArray(x.b) ? x.b : []).map(function (y) { var n = bercoNome_(y); if (berT[n]) throw erro('O berço ' + n + ' está em dois trechos deste cais. Cada berço fica em um trecho só.'); berT[n] = 1; return n; });
      if (!bt.length) throw erro('O trecho "' + nt + '" precisa de pelo menos um berço.');
      return {n: nt, b: bt};
    });
    return outT.length ? JSON.stringify(outT) : '';
  }
  if (c.t === 'cabecos') {   /* números dos cabeços, NA ORDEM em que ficam no cais (da esquerda para a direita), sem repetir */
    var L = String(v == null ? '' : v).split(/[\s,;]+/).filter(Boolean), vistos = {};
    if (L.length > 60) throw erro('Cabeços demais: o máximo é 60 por cais.');
    return L.map(function (x) {
      if (!/^\d{1,3}$/.test(x) || +x < 1) throw erro('Cabeço inválido: "' + x + '". Use só números (1, 2, 3...).');
      var n = String(+x); if (vistos[n]) throw erro('O cabeço ' + n + ' aparece duas vezes na lista.'); vistos[n] = 1; return n;
    }).join(', ');
  }
  if (c.t === 'defensas') {   /* [{t: tipo/modelo, c: F (fixa) ou M (móvel), p: posição ("5" junto ao cabeço 5, "5-6" entre os cabeços 5 e 6, "<1" antes do 1, ">9" depois do 9), o: observação}] */
    var arr; try { arr = JSON.parse(String(v == null || v === '' ? '[]' : v)); } catch (e) { throw erro('Defensas: formato inválido.'); }
    if (!Array.isArray(arr)) throw erro('Defensas: formato inválido.');
    if (arr.length > 40) throw erro('Defensas demais: o máximo é 40 por cais.');
    var saida = arr.map(function (x) {
      var t = txt_(x && x.t, 60); if (!t) throw erro('Toda defensa precisa de um tipo ou modelo (ex.: Yokohama).');
      var pos = String(x && x.p || '').trim(); if (pos && !/^([<>]?\d{1,3}|\d{1,3}-\d{1,3})$/.test(pos)) throw erro('Posição inválida na defensa "' + t + '".');
      return {t: t, c: x.c === 'M' ? 'M' : 'F', p: pos, o: txt_(x.o, 120)};
    });
    return saida.length ? JSON.stringify(saida) : '';
  }
  if (c.t === 'seq') return '';   /* número automático: quem atribui é o servidor (movAntes_) */
  if (c.t === 'datahora') return dataHoraBr_(v, c.r);
  var t = txt_(v, c.max || 80);
  if (c.t === 'sel' && t && c.o.indexOf(t) < 0) throw erro('Opção inválida em "' + c.r + '".');
  return t;
}
function saldoDi_(d, movs) {   /* toneladas declaradas menos o líquido (kg) já pesado */
  /* só conta o que sai do navio: a retirada do armazém com o mesmo CE não desconta de novo */
  var kg = movs.reduce(function (s, m) { return m.ce === d.nome && m.teste !== 'Sim' && (m.destino === 'Embarcação' || (!m.destino && /^Embarcação →/.test(m.oper || ''))) ? s + (Number(m.liquido) || 0) : s; }, 0);
  return Math.round(Number(d.qtd) * 1000 - kg) / 1000;
}
function diOpcoes_() {

  return cadItens_('duimps').filter(function (d) { return d.ativo !== 'nao' && d.sit === 'Liberada' && (d.saldo > 0 || d.saldo_armazem > 0); })
    .map(function (d) { return {v: String(d.nome), sn: Number(d.saldo) || 0, e: String(d.embarcacao), c: String(d.cliente || ''), p: String(d.produto || ''), d: String(d.di || ''), g: d.embarcacao + ' · viagem ' + d.viagem, t: d.di + ' · ' + d.cliente + ' · ' + d.produto + ' · CE ' + d.nome + ' · no navio ' + d.saldo + ' t · no armazém ' + (d.saldo_armazem || 0) + ' t'}; });
}
function naviosLineup_() {   /* nomes das embarcações do Line-up (qualquer situação), lidos pelo mesmo leitor da aba BANCO que o resto do sistema usa (o cabeçalho hoje é "Nome da Embarcação") */
  var vistos = {}, out = [];
  ler_().itens.forEach(function (o) { var n = String(o.navio || '').trim(); if (n && !vistos[norm(n)]) { vistos[norm(n)] = 1; out.push(n); } });
  return out.sort();
}
/* Importa os lotes (CE Mercante) do arquivo ANTAQ lido pelo navegador. O arquivo não traz o documento, cliente nem nome do produto: o coordenador completa depois. */
function duimpImportar_(u, b) {
  if (!u.admin && u.etapas.indexOf('coordenador') < 0) throw erro('Somente o coordenador de operações importa lotes.');
  var emb = embLoteValor_(b.embarcacao, ''); if (!emb) throw erro('Informe a embarcação.');
  var viagem = txt_(b.viagem, 20); if (!viagem) throw erro('Informe a viagem da embarcação (ex.: 281/26).');
  var lotes = Array.isArray(b.lotes) ? b.lotes.slice(0, 500) : [];
  /* um CE com vários itens no arquivo vira um lote só, com o peso somado (antes o 2º item era descartado) */
  var agrup = {}, ordemCe = [];
  lotes.forEach(function (l) { var c = String(l.ce || '').replace(/\D/g, ''); if (!c) return; if (!agrup[c]) { agrup[c] = Object.assign({}, l, {ce: c, peso: 0}); ordemCe.push(c); } agrup[c].peso += Number(l.peso) || 0; });
  lotes = ordemCe.map(function (c) { agrup[c].peso = Math.round(agrup[c].peso * 1000) / 1000; return agrup[c]; });
  if (!lotes.length) throw erro('O arquivo não tem lotes para importar.');
  /* CNPJ do arquivo que ainda não é empresa cadastrada: o coordenador informa o nome e o sistema cadastra (operador ou agência de navegação) */
  var dg = function (x) { return String(x || '').replace(/\D/g, ''); }, conhecidos = cadItens_('empresas').map(function (e) { return dg(e.doc); }), pedidos = [];
  var pede = function (c, papel) { if (c.length === 14 && conhecidos.indexOf(c) < 0 && !pedidos.some(function (p) { return p.cnpj === c; })) pedidos.push({cnpj: c, papel: papel}); };
  lotes.forEach(function (l) { pede(dg(l.cnpj), 'Operador portuário'); }); pede(dg(b.agente), 'Agência de navegação');
  if (pedidos.length && !Array.isArray(b.empresas)) return {ok: true, pendentes: pedidos};   /* sem o ok o navegador lia como falha: "Não deu certo." */
  pedidos.forEach(function (p) {
    var x = (b.empresas || []).filter(function (e) { return dg(e.cnpj) === p.cnpj; })[0], nome = x ? txt_(x.nome, 120) : '', c = p.cnpj;
    if (!nome) throw erro('Informe o nome da empresa de CNPJ ' + c + '.');
    var f = c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
    try { cadSalvar_(u, {ent: 'empresas', registro: {nome: nome, doc: f, tipos: p.papel}}); }
    catch (e) { throw erro('Não consegui cadastrar ' + nome + ' (' + f + '): ' + e.message + ' Cadastre em Cadastros > Empresas e importe de novo.'); }
  });
  /* TXT do CE Mercante: consignatário (CNPJ) ainda não cadastrado vira Cliente, se o coordenador deixou marcado. Falha no cadastro não impede a importação. */
  if (b.cadastrarCli) lotes.forEach(function (l) {
    var c = dg(l.cnpjCli), nome = txt_(l.nomeCli, 120); if (c.length !== 14 || !nome) return;
    /* empresa já cadastrada (pelo CNPJ, ou pelo nome quando está sem CNPJ) só ganha o tipo Cliente: sem isso o lote ficava sem cliente e ela não aparecia na lista */
    var todas = cadItens_('empresas'), ex = todas.filter(function (e) { return dg(e.doc) === c; })[0] || todas.filter(function (e) { return !dg(e.doc) && norm(e.nome) === norm(nome); })[0];
    var tipos = ex ? tiposDe_(ex) : [];
    if (ex && tipos.indexOf('Cliente') >= 0 && dg(ex.doc)) return;
    if (tipos.indexOf('Cliente') < 0) tipos = tipos.concat('Cliente');
    var doc = c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
    try { cadSalvar_(u, {ent: 'empresas', registro: ex ? Object.assign({}, ex, {doc: ex.doc || doc, tipos: tipos.join('; ')}) : {nome: nome, doc: doc, tipos: 'Cliente'}}); } catch (e) {}
  });
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var d = cadDef_('duimps'), s = cadAba_('duimps'), pos = d.cols.map(function (c) { return c.k; }), n = s.getLastRow();
    var ja = n > 1 ? s.getRange(2, pos.indexOf('nome') + 1, n - 1, 1).getValues().map(function (r) { return ceNorm_(r[0]); }) : [];
    var emps = cadItens_('empresas'), prods = cadItens_('produtos'), agora = new Date().toISOString(), novos = [], pulou = 0;
    lotes.forEach(function (l) {
      var ce = String(l.ce || '').replace(/\D/g, ''); if (!ce || ja.indexOf(ceNorm_(ce)) >= 0) { pulou++; return; }
      ja.push(ceNorm_(ce));
      var cod = String(l.cod || '').replace(/\D/g, ''), cn = String(l.cnpj || '').replace(/\D/g, '');
      var ps = prods.filter(function (p) { return cod && ncmPrefixos_(p.ncm).some(function (x) { return x.indexOf(cod) === 0; }); });
      var op = emps.filter(function (e) { return cn && String(e.doc || '').replace(/\D/g, '') === cn; })[0];
      var reg = {id: 'n' + Utilities.getUuid().replace(/-/g, '').slice(0, 8), nome: ce, embarcacao: emb, produto: ps.length === 1 ? ps[0].nome : '', qtd: Number(l.peso) || 0,
        sit: 'Aguardando liberação', ativo: 'sim', por: u.nome, em: agora, operador: op ? op.nome : cn, cod: cod, atrac: txt_(b.atrac, 40), viagem: viagem};
      if (l.natureza) {   /* veio do TXT do CE Mercante */
        var cli = emps.filter(function (e) { return dg(l.cnpjCli) && dg(e.doc) === dg(l.cnpjCli) && /Cliente/.test(String(e.tipos || '')); })[0];
        var cab = l.natureza === 'Cabotagem';
        reg.produto = txt_(l.produto, 120) || reg.produto; reg.cliente = cli ? cli.nome : ''; reg.operador = '';
        reg.bl = txt_(l.bl, 30); reg.vg_arm = txt_(l.vg_arm, 20); reg.manifesto = txt_(l.manifesto, 30); reg.ncm = dg(l.ncm); reg.cod = dg(l.ncm);
        reg.porto_orig = txt_(l.porto_orig, 40); reg.porto_dest = txt_(l.porto_dest, 40);
        reg.natureza = l.natureza; reg.fluxo = l.natureza === 'Exportação' ? 'Embarque' : 'Descarga';
        reg.requer_desemb = cab ? 'Não' : 'Sim'; reg.status_adu = cab ? 'Não se aplica' : 'Pendente';
      }
      novos.push(pos.map(function (k) { return reg[k] == null ? '' : reg[k]; }));
    });
    if (novos.length) s.getRange(n + 1, 1, novos.length, pos.length).setValues(novos);
    var out = cadLista_(u, {ent: 'duimps'}); out.importados = novos.length; out.ignorados = pulou; return out;
  } finally { lock.releaseLock(); }
}
/* =====================================================================
   IMPORTAÇÃO DE DOCUMENTOS (tela: js/importador-docs.js): XML SDPv2 da ANTAQ, planilha CCT do Siscomex e XML de NF-e / CT-e.
   O navegador lê o arquivo e manda só dados já tratados. Chamada em duas etapas, sempre pela mesma ação (importar_documentos):
     sem "confirmar" = SIMULAÇÃO (não grava nada; devolve o que aconteceria, linha a linha, para a tela de conferência);
     com confirmar:true = grava (UPSERT: atualiza se o lote já existe, insere se for novo).
   Chave de vínculo: CE Mercante sem zero à esquerda (ceNorm_). Quem importa: administrador ou coordenador de operações.
   A decisão de "o que muda" fica em funções puras (plan*_), sem planilha: o que lê e grava é só impLotes_ / impGravar_.
   ===================================================================== */
function ceNorm_(v) { return String(v == null ? '' : v).replace(/\D/g, '').replace(/^0+/, ''); }   /* 072605031632404 -> 72605031632404 */
function docChave_(v) { return String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function docIgual_(a, b) { a = docChave_(a); b = docChave_(b); if (!a || !b) return false; return a === b || (a.length + 1 === b.length && b.indexOf(a) === 0) || (b.length + 1 === a.length && a.indexOf(b) === 0); }   /* o número sem o dígito verificador também vale */
function arred3_(x) { return Math.round((Number(x) || 0) * 1000) / 1000; }
/* Regra única de natureza (importação/exportação exigem desembaraço; cabotagem e carga nacional, não). Sentido: 1 = descarga, 2 = embarque. Navegação: 5 = longo curso, 1 = cabotagem. */
var NATUREZAS_ = ['Importação', 'Exportação', 'Cabotagem', 'Carga nacional'];
function natDe_(sentido, nav) {
  var s = String(sentido || '').trim(), n = String(nav || '').trim(), r = {fluxo: s === '1' ? 'Descarga' : s === '2' ? 'Embarque' : '', navegacao: n === '5' ? 'Longo curso' : n === '1' ? 'Cabotagem' : n, natureza: '', requer: '', aviso: ''};
  if (n === '5' && r.fluxo) { r.natureza = r.fluxo === 'Descarga' ? 'Importação' : 'Exportação'; r.requer = 'Sim'; }
  else if (n === '1') { r.natureza = 'Cabotagem'; r.requer = 'Não'; }
  else r.aviso = 'Navegação "' + n + '" não mapeada (5 = longo curso, 1 = cabotagem): o lote entra sem trava aduaneira nova.';
  return r;
}
/* TRAVA ADUANEIRA: lote de longo curso (exige desembaraço) só movimenta com status "Liberado". Lote antigo/manual (campo vazio), cabotagem e carga nacional passam direto. */
/* Uma relação única: a situação detalhada manda no status; se só o status mudar (importação CCT), a situação acompanha. */
function statusDaSit_(x) { return x === 'DESEMBARACADA' ? 'Liberado' : x === 'BLOQUEADA' ? 'Bloqueado' : 'Pendente'; }
function sitDoStatus_(st, atual) { return st === 'Liberado' ? 'DESEMBARACADA' : st === 'Bloqueado' ? 'BLOQUEADA' : statusDaSit_(atual) === 'Pendente' ? atual : 'REGISTRADA'; }
function travaAduaneira_(d, oper) {
  oper = String(oper || '');
  if (!d || /→ Armazém do porto/.test(oper)) return '';   /* Vira e transferência interna: a carga não sai do porto */
  if (d.modal === 'Transbordo') return /→ Embarcação/.test(oper) ? '' : 'O lote ' + d.nome + ' é de transbordo: não pode sair pelo gate rodoviário.';
  if (d.requer_desemb !== 'Sim' || d.fluxo === 'Embarque') return '';
  var sit = String(d.situacao_adu || ''), exped = /^Armazém do porto → Fora do porto/.test(oper), dta = d.tipo_doc === 'DTA', lib = d.status_adu === 'Liberado';
  var lote = 'O lote ' + d.nome + ' ';
  if (d.status_adu === 'Bloqueado' || sit === 'BLOQUEADA') return lote + 'está bloqueado no Siscomex.';
  var ok = sit === 'DESEMBARACADA' || (lib && (!sit || dta)) || (!exped && sit === 'ENTREGA_ANTECIPADA_AUTORIZADA');
  if (!ok) return lote + 'exige desembaraço aduaneiro e está "' + (sit || d.status_adu || 'Pendente') + '".';
  if (!sit && d.afrmm_icms !== 'Não') return '';   /* lote sem "Situação da DI/DUIMP": continua pela regra antiga, só o status */
  if (!d.di) return lote + 'está sem o número da DI/DUIMP.';
  if (!dta && d.afrmm_icms !== 'Sim') return lote + 'está sem AFRMM/ICMS liberado.';
  return '';
}
/* Expedição não pode passar do peso da declaração. Uma DI/DUIMP pode cobrir vários CEs. Retorna a mensagem ou ''. */
function saldoDecl_(d, novo, velha, pos, vals, lotes) {
  if (!d || !d.di || d.requer_desemb !== 'Sim' || !/^Armazém do porto → Fora do porto/.test(String(novo.oper || ''))) return '';
  var irm = lotes.filter(function (x) { return x.di === d.di && x.ativo !== 'nao'; }), ces = irm.map(function (x) { return String(x.nome); });
  var decl = Math.max.apply(null, irm.map(function (x) { return Number(x.peso_bru_decl) || 0; })) || irm.reduce(function (t, x) { return t + (Number(x.qtd) || 0) * 1000; }, 0);
  var usado = 0;
  vals.forEach(function (row) {
    if (row !== velha && String(row[pos.indexOf('teste')] || '') !== 'Sim' && ces.indexOf(String(row[pos.indexOf('ce')])) >= 0 && /→ Fora do porto \((Descarga|Expedição)\)/.test(String(row[pos.indexOf('oper')]))) usado += Number(row[pos.indexOf('liquido')]) || 0;
  });
  var este = novo.teste !== 'Sim' && novo.peso1 !== '' && novo.peso2 !== '' ? Math.abs(Number(novo.peso1) - Number(novo.peso2)) : 0;
  return decl > 0 && (este ? usado + este > decl : usado >= decl) ? 'A saída passa do saldo da DI/DUIMP ' + d.di + ': declarado ' + decl + ' kg, já saíram ' + usado + ' kg.' : '';
}
/* Saída do armazém não pode passar do que entrou nele pela Balança (folga de 0,5% do recebido, por diferença de pesagem). Lote sem nenhuma entrada pesada
   (estoque anterior ao sistema) não é travado. Só confere quando a 2ª pesagem é lançada ou alterada: o que já foi aceito continua podendo sair. */
var FOLGA_ARM_ = 0.005;
function saldoArmazem_(d, novo, velha, pos, vals) {
  var sai = /^Armazém do porto → (Fora do porto|Embarcação)/, oper = String(novo.oper || '');
  if (!d || !sai.test(oper) || novo.teste === 'Sim' || novo.peso1 === '' || novo.peso2 === '') return '';
  if (velha && String(velha[pos.indexOf('peso2')]) !== '' && Number(velha[pos.indexOf('peso2')]) === Number(novo.peso2) && String(velha[pos.indexOf('ce')]) === String(novo.ce) && String(velha[pos.indexOf('oper')]) === oper) return '';
  var rec = 0, saiu = 0;
  vals.forEach(function (row) {
    if (row === velha || String(row[pos.indexOf('ce')]) !== String(novo.ce) || String(row[pos.indexOf('teste')] || '') === 'Sim') return;
    var kg = Number(row[pos.indexOf('liquido')]) || 0, op = String(row[pos.indexOf('oper')] || '');
    if (/→ Armazém do porto/.test(op) && !/^Armazém/.test(op)) rec += kg; else if (sai.test(op)) saiu += kg;
  });
  var este = Math.abs(Number(novo.peso1) - Number(novo.peso2)), resta = rec - saiu;
  return rec > 0 && este > resta + rec * FOLGA_ARM_ ? 'O armazém não tem essa quantidade do lote ' + d.nome + ': restam ' + Math.max(0, resta) + ' kg e este veículo leva ' + este + ' kg.' : '';
}
/* Cadastro que já aparece em algum registro não é apagado (só desativado): o nome ficaria órfão. */
function cadEmUso_(ent, nome) {
  var alvo = norm(nome), usos = [];
  var conta = function (lista, campos, rot) { var n = lista.filter(function (x) { return campos.some(function (k) { return norm(x[k]) === alvo; }); }).length; if (n) usos.push(n + ' ' + rot); };
  var campos = {empresas: [['cliente', 'transp', 'operador'], ['cliente', 'operador']], areas: [['instalacao'], ['area']], motoristas: [['motorista'], []], veiculos: [['placa', 'carreta', 'bitrem'], []],
    equipamentos: [['bal1', 'bal2'], []], embarcacoes: [['embarcacao'], ['embarcacao']], portos: [['porto_orig', 'porto_dest'], ['porto_orig', 'porto_dest']], gates: [['gate_ent', 'gate_sai'], []]}[ent];
  if (!alvo || !campos) return '';
  conta(cadItensBase_('movimentos'), campos[0], 'entrada(s) de veículo');
  if (campos[1].length) conta(cadItensBase_('duimps'), campos[1], 'documento(s) de carga');
  if (ent === 'empresas') conta(ler_().itens, ['agencia', 'operador'], 'escala(s) no Line-up');
  if (ent === 'areas') conta(cadItensBase_('cais'), ['area'], 'cais');
  if (ent === 'embarcacoes') conta(ler_().itens, ['navio'], 'escala(s) no Line-up');
  if (ent === 'portos') conta(ler_().itens, ['origem_destino', 'porto_anterior', 'proximo_porto'], 'escala(s) no Line-up');
  return usos.join(', ');
}
/* Confere na pesagem, na autorização e no registro de saída (inclusive a saída automática da balança). Veículo vazio não leva carga. */
function travaCarga_(novo, velha, pos, vals) {
  if (!novo.ce || novo.vazio) return;
  var antes = function (k) { return velha ? String(velha[pos.indexOf(k)] == null ? '' : velha[pos.indexOf(k)]) : ''; };
  var pesou = (novo.peso1 !== '' && (antes('peso1') === '' || antes('ce') !== String(novo.ce) || antes('oper') !== String(novo.oper))) || (novo.peso2 !== '' && antes('peso2') === '');
  var saiu = (novo.aut === 'Autorizada' && antes('aut') !== 'Autorizada') || (!!novo.sai_em && antes('sai_em') === '');
  if (!pesou && !saiu) return;
  var lotes = cadItensBase_('duimps'), d = lotes.filter(function (x) { return x.nome === novo.ce && x.ativo !== 'nao'; })[0];
  var bq = d && !/→ Armazém do porto/.test(String(novo.oper || '')) ? armBloqueio_(d.id) : null;
  if (bq) throw erro('O lote ' + d.nome + ' está BLOQUEADO: ' + bq[8]);
  var m = travaAduaneira_(d, novo.oper) || saldoDecl_(d, novo, velha, pos, vals, lotes) || saldoArmazem_(d, novo, velha, pos, vals);
  if (m) throw erro(m);
}
/* DUIMP: 26BR0002482316-4 · DI: 26/0789403-3 · DTA e DUE: texto livre (o formato muda de caso para caso). Devolve {tipo, valor} ou null se o número não bate com o tipo. */
function docFmt_(tipo, num) {
  var dn = String(num == null ? '' : num).toUpperCase().replace(/\s+/g, ''), t = String(tipo || '').toUpperCase().trim(), m1 = /^(\d{2})BR(\d{10})-?(\d)$/.exec(dn), m2 = /^(\d{2})\/?(\d{7})-?(\d)$/.exec(dn);
  if (!dn) return null;
  if (!t) t = m1 ? 'DUIMP' : m2 ? 'DI' : '';
  if (t === 'DUIMP') return m1 ? {tipo: t, valor: m1[1] + 'BR' + m1[2] + '-' + m1[3]} : null;
  if (t === 'DI') return m2 ? {tipo: t, valor: m2[1] + '/' + m2[2] + '-' + m2[3]} : null;
  if (t === 'DTA' || t === 'DUE') return {tipo: t, valor: dn.slice(0, 30)};
  return null;
}
/* Peso (t) por fase do lote, SÓ DERIVADO das pesagens (balança): nada é gravado, então nunca fica fora de sincronia.
   Descarga: recepcionado = o que saiu do navio; saídas = o que saiu do porto (descarga direta + expedição do armazém); saldo do armazém = recepcionado - saídas.
   Embarque: recepcionado = o que entrou no armazém vindo de fora; saídas = o que foi para o navio. */
function fluxoDi_(d, movs) {
  var rec = 0, sai = 0, emb = d.fluxo === 'Embarque';
  movs.forEach(function (m) {
    if (m.ce !== d.nome || m.teste === 'Sim') return; var kg = Number(m.liquido) || 0, op = String(m.oper || '');
    if (emb) { if (/^Fora do porto → Armazém/.test(op)) rec += kg; else if (op === 'Armazém do porto → Embarcação' || /^Fora do porto → Embarcação \(Embarque\)/.test(op)) sai += kg; }
    else { if (/^Embarcação →/.test(op)) rec += kg; if (op === 'Embarcação → Fora do porto (Descarga)' || /^Armazém do porto → Fora do porto \(Expedição\)/.test(op)) sai += kg; }
  });
  return {rec: arred3_(rec / 1000), sai: arred3_(sai / 1000), arm: arred3_((rec - sai) / 1000)};
}
function ncmDeLote_(cod, prods) {   /* produto único do catálogo cujo NCM começa com o código da carga (mesma regra do importador ANTAQ antigo) */
  var c = String(cod || '').replace(/\D/g, ''); if (!c) return '';
  var ps = prods.filter(function (p) { return ncmPrefixos_(p.ncm).some(function (x) { return x.indexOf(c) === 0 || c.indexOf(x) === 0; }); });
  return ps.length === 1 ? ps[0].nome : '';
}
function mudou_(a, b) { return String(a == null ? '' : a) !== String(b == null ? '' : b); }
function linha_(ref, acao, det, mud, avisos) { return {ref: ref, acao: acao, detalhe: det || '', mudancas: mud || [], avisos: avisos || []}; }
function resumo_(L) { var r = {novos: 0, atualizados: 0, semMudanca: 0, ignorados: 0}; L.forEach(function (l) { if (l.acao === 'novo') r.novos++; else if (l.acao === 'atualiza') r.atualizados++; else if (l.acao === 'sem_mudanca') r.semMudanca++; else r.ignorados++; }); return r; }

/* ---- 1) XML SDPv2: cargas -> lotes ---- */
function planSdp_(cargas, lotes, ctx) {
  var porCe = {}; lotes.forEach(function (l) { porCe[ceNorm_(l.o.nome)] = l; });
  var grupos = {}, ordem = [], L = [], W = [];
  (cargas || []).forEach(function (c) {
    var ce = ceNorm_(c.ce); if (!ce) return;
    if (!grupos[ce]) { grupos[ce] = {ce: ce, nat_ed: c.natureza, req_ed: c.requer, sentido: c.sentido, nav: c.nav, cod: String(c.cod || '').replace(/\D/g, '').slice(0, 12), peso: 0}; ordem.push(ce); }
    grupos[ce].peso += Number(c.peso) || 0;   /* um CE com vários itens vira um lote só, com o peso somado */
  });
  ordem.forEach(function (ce) {
    var g = grupos[ce], nat = natDe_(g.sentido, g.nav), ex = porCe[ce], av = [];   /* agente, operador e portos do arquivo são ignorados de propósito: já existem no Line-up */
    if (NATUREZAS_.indexOf(g.nat_ed) >= 0 && g.nat_ed !== nat.natureza) { nat.natureza = g.nat_ed; nat.aviso = ''; av.push('Natureza editada na conferência: ' + g.nat_ed + '.'); }
    if ((g.req_ed === 'Sim' || g.req_ed === 'Não') && g.req_ed !== nat.requer) { nat.requer = g.req_ed; nat.aviso = ''; av.push('"Exige desembaraço" editado na conferência: ' + g.req_ed + '.'); }
    if (nat.aviso) av.push(nat.aviso);
    if (ce.length !== 14) av.push('CE com ' + ce.length + ' dígitos (o normal são 14 sem o zero à esquerda).');
    var campos = {fluxo: nat.fluxo, natureza: nat.natureza, navegacao: nat.navegacao, requer_desemb: nat.requer, cod: g.cod, atrac: txt_(ctx.atrac, 40)};
    if (!ex) {
      var prod = ncmDeLote_(g.cod, ctx.prods), v = {nome: ce, embarcacao: ctx.emb, viagem: ctx.viagem, qtd: arred3_(g.peso), sit: 'Aguardando liberação', ativo: 'sim', produto: prod, status_adu: nat.requer === 'Sim' ? 'Pendente' : nat.requer === 'Não' ? 'Não se aplica' : ''};
      Object.keys(campos).forEach(function (k) { if (campos[k] !== '') v[k] = campos[k]; });
      L.push(linha_('CE ' + ce, 'novo', (nat.natureza || 'sem natureza') + ' · ' + v.qtd + ' t' + (prod ? ' · ' + prod : ''), [], av)); W.push({modo: 'novo', valores: v});
      return;
    }
    var o = ex.o, mud = [], up = {};
    Object.keys(campos).forEach(function (k) { if (campos[k] !== '' && mudou_(o[k], campos[k])) { mud.push(k + ': ' + (o[k] || '—') + ' → ' + campos[k]); up[k] = campos[k]; } });
    if (campos.requer_desemb === 'Não' && o.status_adu !== 'Não se aplica') { up.status_adu = 'Não se aplica'; mud.push('status_adu: ' + (o.status_adu || '—') + ' → Não se aplica'); }
    if (campos.requer_desemb === 'Sim' && !o.status_adu) { up.status_adu = 'Pendente'; mud.push('status_adu: — → Pendente'); }
    if (!o.produto) { var pr = ncmDeLote_(g.cod, ctx.prods); if (pr) { up.produto = pr; mud.push('produto: — → ' + pr); } }
    var q = arred3_(g.peso);
    if (arred3_(o.qtd) !== q) {
      if (ex.movs > 0) av.push('Peso do arquivo (' + q + ' t) difere do lote (' + o.qtd + ' t), mas o lote já tem ' + ex.movs + ' entrada(s) de veículo: o peso NÃO foi alterado.');
      else { up.qtd = q; mud.push('qtd: ' + o.qtd + ' → ' + q + ' t'); }
    }
    if (mud.length) { L.push(linha_('CE ' + ce, 'atualiza', 'lote já existe', mud, av)); W.push({modo: 'upd', row: ex.row, valores: up}); }
    else L.push(linha_('CE ' + ce, 'sem_mudanca', 'já está igual', [], av));
  });
  return {linhas: L, escritas: W};
}

/* ---- 2) Planilha CCT (Siscomex): documento de saída e situação aduaneira por CE ---- */
function planCct_(itens, lotes) {
  var porCe = {}; lotes.forEach(function (l) { porCe[ceNorm_(l.o.nome)] = l; });
  var L = [], W = [], visto = {};
  (itens || []).forEach(function (it) {
    var ce = ceNorm_(it.ce), ref = ce ? 'CE ' + ce : 'linha ' + (it.linha || '?'), av = [];
    if (!ce) { L.push(linha_(ref, 'ignorado', 'sem CE Mercante', [], it.aviso ? [it.aviso] : [])); return; }
    if (visto[ce]) { L.push(linha_(ref, 'ignorado', 'CE repetido na planilha (vale a primeira linha)')); return; } visto[ce] = 1;
    var ex = porCe[ce]; if (!ex) { L.push(linha_(ref, 'ignorado', 'nenhum lote com este CE (importe antes o XML da escala)')); return; }
    var o = ex.o, up = {}, mud = [], st = String(it.status || '').toUpperCase();
    if (o.requer_desemb === 'Não') { L.push(linha_(ref, 'ignorado', 'lote de ' + (o.natureza || 'carga nacional') + ': não exige desembaraço', [], [])); return; }
    if (!o.requer_desemb) { up.requer_desemb = 'Sim'; mud.push('requer_desemb: — → Sim'); }
    var novoSt = st === 'LIBERADO' ? 'Liberado' : st === 'BLOQUEADO' ? 'Bloqueado' : '';
    if (novoSt && mudou_(o.status_adu, novoSt)) { up.status_adu = novoSt; if (o.situacao_adu) up.situacao_adu = sitDoStatus_(novoSt, o.situacao_adu); mud.push('status_adu: ' + (o.status_adu || '—') + ' → ' + novoSt); }
    if (it.numero) {
      var f = docFmt_(it.tipo_doc, it.numero);
      if (!f) av.push('Documento "' + it.numero + '" não confere com o tipo ' + (it.tipo_doc || '(não informado)') + ': documento não alterado.');
      else {
        if (mudou_(o.di, f.valor)) { up.di = f.valor; mud.push('documento: ' + (o.di || '—') + ' → ' + f.valor); }
        if (mudou_(o.tipo_doc, f.tipo)) { up.tipo_doc = f.tipo; mud.push('tipo: ' + (o.tipo_doc || '—') + ' → ' + f.tipo); }
      }
    }
    if (it.aviso) av.push(it.aviso);
    if (Object.keys(up).length) { up.adu_em = agoraBr_(); L.push(linha_(ref, 'atualiza', novoSt || 'situação sem mudança', mud, av)); W.push({modo: 'upd', row: ex.row, valores: up}); }
    else L.push(linha_(ref, 'sem_mudanca', novoSt ? 'já está ' + novoSt : 'situação não informada na linha', [], av));
  });
  return {linhas: L, escritas: W};
}

/* ---- 3) NF-e / CT-e: documento fiscal, vínculo com o lote, lote novo de carga nacional e entrada no Pré-Gate ---- */
function planFiscal_(docs, lotes, ctx, op) {
  var L = [], W = [], novosPorNome = {};
  var acha = function (cands) {   /* DUIMP e DI primeiro; CE por último (14 dígitos também é o tamanho de um CNPJ: só vale se existir lote com esse CE) */
    for (var i = 0; i < (cands || []).length; i++) {
      var c = cands[i], l;
      if (c.tipo === 'CE') l = lotes.filter(function (x) { return ceNorm_(x.o.nome) === ceNorm_(c.valor); })[0];
      else l = lotes.filter(function (x) { return docIgual_(x.o.di, c.valor); })[0];
      if (l) return {lote: l, via: c.tipo + ' ' + c.valor};
    }
    return null;
  };
  (docs || []).forEach(function (d) {
    var chave = String(d.chave || '').replace(/\D/g, ''), av = [], ref = (d.tipo || 'NF-e') + ' ' + (d.numero || chave.slice(-9));
    if (chave.length !== 44) { L.push(linha_(ref, 'ignorado', 'chave de acesso inválida (precisa de 44 dígitos)')); return; }
    var ja = ctx.fiscais[chave], ach = acha(d.candidatos), lote = ach ? ach.lote.o : null, criar = false, pre = null;
    if (!lote && d.criarLote) {
      if (d.cfopTipo === 'exportacao' || d.cfopTipo === 'importacao') av.push('A nota é de ' + (d.cfopTipo === 'exportacao' ? 'exportação (CFOP 7xxx)' : 'importação (CFOP 3xxx)') + ': não vira lote de carga nacional (ele não teria trava aduaneira). Vincule a um lote com DUIMP/DI/DUE.');
      else criar = true;
    }
    var nomeLote = lote ? lote.nome : criar ? 'NF' + chave.slice(25, 34) + '-' + chave.slice(6, 14) : '';
    if (criar && (ctx.loteNomes[nomeLote] || novosPorNome[nomeLote])) { criar = false; lote = ctx.loteNomes[nomeLote] || novosPorNome[nomeLote]; av.push('O lote desta nota já existe (' + nomeLote + '): vinculado a ele.'); }
    var cli = '', prod = ncmDeLote_(d.ncm1, ctx.prods);
    if (criar) {
      var cn = [d.dest_cnpj, d.emit_cnpj]; for (var k = 0; k < cn.length && !cli; k++) { var e = ctx.emps.filter(function (x) { return cn[k] && String(x.doc || '').replace(/\D/g, '') === String(cn[k]).replace(/\D/g, '') && tiposDe_(x).indexOf('Cliente') >= 0; })[0]; if (e) cli = e.nome; }
      var peso = arred3_((Number(d.peso_kg) || 0) / 1000);
      if (!peso) av.push('A nota não traz peso bruto: o lote entra com 0 t. Informe a quantidade em Operação de descarga.');
      if (!cli) av.push('Nem o emitente nem o destinatário estão cadastrados como Cliente: informe o cliente no lote.');
      var v = {nome: nomeLote, embarcacao: '', viagem: '', qtd: peso, sit: 'Aguardando liberação', ativo: 'sim', cliente: cli, produto: prod, cod: String(d.ncm1 || '').replace(/\D/g, '').slice(0, 12), fluxo: 'Descarga', natureza: 'Carga nacional', requer_desemb: 'Não', status_adu: 'Não se aplica', obs: ''};
      if (op.liberar && cli && prod) { v.sit = 'Liberada'; v.libpor = ctx.usuario; v.libem = agoraBr_(); }
      W.push({modo: 'novo', valores: v}); novosPorNome[nomeLote] = v; lote = v;
    }
    if (!lote && !ach) av.push('Nenhum lote encontrado pelo DUIMP/DI/CE da nota' + (d.cfopTipo ? '' : '. Marque "criar lote" para carga nacional') + '.');
    /* Pré-Gate */
    if (d.criarPregate) {
      if (!d.placa) av.push('Sem placa na nota: não dá para criar o agendamento no Pré-Gate.');
      else if (!lote) av.push('Sem lote vinculado: o Pré-Gate precisa do lote.');
      else if (ctx.placasAbertas[chavePorto_(d.placa)]) av.push('A placa ' + d.placa + ' já tem entrada em aberto no terminal: agendamento não criado.');
      else if (lote.sit !== 'Liberada' && !(criar && op.liberar && cli && prod)) av.push('O lote ' + lote.nome + ' ainda não foi liberado pelo coordenador: o Pré-Gate vai recusar o agendamento. Libere o lote e crie a entrada depois.');
      else pre = {placa: d.placa, carreta: (d.reboques || [])[0] || '', transp: d.transp_nome, nf: d.numero, lote: lote.nome};
    }
    var reg = {nome: chave, tipo: d.tipo || 'NF-e', numero: d.numero, emit_cnpj: d.emit_cnpj, emit_nome: txt_(d.emit_nome, 120), dest_cnpj: d.dest_cnpj, dest_nome: txt_(d.dest_nome, 120), valor: Number(d.valor) || '', ncm: txt_((d.ncms || []).join(', '), 80), peso_kg: Number(d.peso_kg) || '', transp_nome: txt_(d.transp_nome, 120), placa: String(d.placa || '').toUpperCase(), uf: txt_(d.uf_placa, 2), lote: nomeLote, vinculo: ach ? ach.via : criar ? 'lote criado pela nota' : '', ativo: 'sim'};
    var det = (lote ? 'lote ' + nomeLote + (ach ? ' (via ' + ach.via + ')' : ' (novo)') : 'sem lote') + (d.placa ? ' · placa ' + d.placa : '') + (pre ? ' · Pré-Gate' : '');
    L.push(linha_(ref, ja ? 'atualiza' : 'novo', det, ja ? ['documento já importado antes: dados atualizados'] : [], av));
    W.push({modo: 'fiscal', valores: reg, pregate: pre, row: ja ? ja.row : 0});
  });
  return {linhas: L, escritas: W};
}

/* ---- leitura e gravação (únicas partes que mexem na planilha) ---- */
function impLotes_() {
  var d = cadDef_('duimps'), s = cadAba_('duimps'), pos = d.cols.map(function (c) { return c.k; }), n = s.getLastRow(), out = [];
  if (n > 1) s.getRange(2, 1, n - 1, pos.length).getValues().forEach(function (row, i) {
    var o = {}; pos.forEach(function (k, j) { var v = row[j]; o[k] = k === 'qtd' ? (v === '' ? '' : toNum(v)) : (v instanceof Date ? '' : (v == null ? '' : String(v))); });
    if (o.id && o.ativo !== 'nao') out.push({row: i + 2, o: o, movs: 0});
  });
  var cont = {}; cadItensBase_('movimentos').forEach(function (m) { if (m.ce) cont[m.ce] = (cont[m.ce] || 0) + 1; });
  out.forEach(function (l) { l.movs = cont[l.o.nome] || 0; });
  return {d: d, s: s, pos: pos, lotes: out};
}
function impEscrever_(A, W, u) {   /* A = retorno de impLotes_; grava novos (de uma vez) e atualiza células dos que já existem */
  var agora = new Date().toISOString(), novos = [];
  W.forEach(function (w) {
    if (w.modo === 'upd') { Object.keys(w.valores).forEach(function (k) { var j = A.pos.indexOf(k); if (j >= 0) A.s.getRange(w.row, j + 1).setValue(w.valores[k]); }); var jp = A.pos.indexOf('por'), je = A.pos.indexOf('em'); if (jp >= 0) A.s.getRange(w.row, jp + 1).setValue(u.nome); if (je >= 0) A.s.getRange(w.row, je + 1).setValue(agora); }
    else if (w.modo === 'novo') { var v = Object.assign({id: 'n' + Utilities.getUuid().replace(/-/g, '').slice(0, 8), por: u.nome, em: agora}, w.valores); novos.push(A.pos.map(function (k) { return v[k] == null ? '' : v[k]; })); }
  });
  if (novos.length) A.s.getRange(A.s.getLastRow() + 1, 1, novos.length, A.pos.length).setValues(novos);
}
function impFiscais_() {   /* chave -> {row} dos documentos fiscais já importados */
  var d = cadDef_('docfiscais'), s = cadAba_('docfiscais'), pos = d.cols.map(function (c) { return c.k; }), n = s.getLastRow(), m = {};
  if (n > 1) s.getRange(2, pos.indexOf('nome') + 1, n - 1, 1).getValues().forEach(function (r, i) { var k = String(r[0] || ''); if (k) m[k] = {row: i + 2}; });
  return {d: d, s: s, pos: pos, mapa: m};
}
function impFiscalGravar_(F, w, u) {
  var agora = new Date().toISOString(), v = Object.assign({id: 'n' + Utilities.getUuid().replace(/-/g, '').slice(0, 8), por: u.nome, em: agora}, w.valores);
  var linha = F.pos.map(function (k) { return v[k] == null ? '' : v[k]; });
  if (w.row) { var antigo = F.s.getRange(w.row, 1, 1, F.pos.length).getValues()[0]; linha[0] = antigo[0] || linha[0]; F.s.getRange(w.row, 1, 1, F.pos.length).setValues([linha]); }
  else F.s.getRange(F.s.getLastRow() + 1, 1, 1, F.pos.length).setValues([linha]);
}
function importarDocumentos_(u, b) {
  if (!u.admin && u.etapas.indexOf('coordenador') < 0) throw erro('Somente o coordenador de operações importa documentos.');
  var tipo = String(b.tipo || ''), grava = b.confirmar === true, out;
  if (['sdp', 'cct', 'fiscal'].indexOf(tipo) < 0) throw erro('Tipo de importação desconhecido.');
  var lock = null; if (grava) { lock = LockService.getScriptLock(); lock.waitLock(20000); }
  try {
    var A = impLotes_(), emps = cadItens_('empresas'), prods = cadItens_('produtos');
    if (tipo === 'sdp') {
      var emb = embSdpValor_(b.embarcacao), viagem = txt_(b.viagem, 20);
      if (grava && !emb) throw erro('Informe a embarcação.'); if (grava && !viagem) throw erro('Informe a viagem da embarcação (ex.: 281/26).');
      if (!Array.isArray(b.cargas) || !b.cargas.length) throw erro('O arquivo não tem cargas para importar.');
      out = planSdp_(b.cargas.slice(0, 1000), A.lotes, {emb: emb, viagem: viagem, atrac: b.atrac, emps: emps, prods: prods});
      out.lineup = lineupPorImo_(b.imo);
    } else if (tipo === 'cct') {
      if (!Array.isArray(b.itens) || !b.itens.length) throw erro('A planilha não tem linhas para importar.');
      out = planCct_(b.itens.slice(0, 3000), A.lotes);
    } else {
      if (!Array.isArray(b.docs) || !b.docs.length) throw erro('Nenhum documento fiscal para importar.');
      var F = impFiscais_(), fis = {}, nomes = {}, abertas = {};
      Object.keys(F.mapa).forEach(function (k) { fis[k] = F.mapa[k]; }); A.lotes.forEach(function (l) { nomes[l.o.nome] = l.o; });
      cadItensBase_('movimentos').forEach(function (m) { if (!m.sai_em && !m.virou) abertas[chavePorto_(m.placa)] = 1; });
      out = planFiscal_(b.docs.slice(0, 200), A.lotes, {fiscais: fis, loteNomes: nomes, emps: emps, prods: prods, placasAbertas: abertas, usuario: u.nome}, {liberar: b.liberarSemExigencia === true});
      out.pregate = b.pregate || null;
    }
    out.resumo = resumo_(out.linhas); out.ok = true; out.simulacao = !grava;
    if (grava) {
      var Wl = out.escritas.filter(function (w) { return w.modo !== 'fiscal'; });
      impEscrever_(A, Wl, u);
      if (tipo === 'fiscal') {
        var F2 = impFiscais_(), pend = [];
        out.escritas.filter(function (w) { return w.modo === 'fiscal'; }).forEach(function (w) { impFiscalGravar_(F2, w, u); if (w.pregate) pend.push(w.pregate); });
        out.pregates = impPregates_(u, pend.slice(0, 30), b.pregate, abertasEmps_(emps));
      }
      log_(u, 'importou documentos (' + tipo + ')', '', '', '', out.resumo.novos + ' novos, ' + out.resumo.atualizados + ' atualizados');
    }
    delete out.escritas; return out;
  } finally { if (lock) { try { lock.releaseLock(); } catch (x) { } } }
}
function abertasEmps_(emps) { return emps.filter(function (e) { return tiposDe_(e).indexOf('Transportadora') >= 0; }).map(function (e) { return e.nome; }); }
function lineupPorImo_(imo) {   /* só para conferência: mostra a embarcação do Line-up que tem o mesmo IMO do arquivo (nada é gravado no Line-up) */
  var i = String(imo || '').replace(/\D/g, ''); if (!i) return {achou: false};
  try { var o = ler_().itens.filter(function (x) { return String(x.imo || '').replace(/\D/g, '') === i; })[0]; if (o) return {achou: true, navio: String(o.navio || ''), situacao: String(o.situacao || o.sit || ''), cais: String(o.cais || ''), atrac: String(o.atrac || '')}; } catch (x) { }
  return {achou: false};
}
/* Entrada no Pré-Gate pelas mesmas regras do cadastro manual (cadSalvar_ > movAntes_): se algo não passar, a mensagem volta na tela e o resto segue. */
function impPregates_(u, lista, cfg, transportadoras) {
  var res = []; cfg = cfg || {};
  lista.forEach(function (p) {
    var transp = transportadoras.filter(function (n) { return norm(n) === norm(p.transp); })[0] || '';
    var reg = {placa: p.placa, carreta: p.carreta, transp: transp, ce: p.lote, solicit: txt_('NF ' + p.nf, 30), obs: txt_('Criado pela importação da NF ' + p.nf + (p.transp && !transp ? ' · transportadora da nota: ' + p.transp : ''), 300),
      destino: cfg.modo === 'instalacao' ? DEST_PORTO_ : 'Embarcação', finalidade: cfg.modo === 'instalacao' ? 'Retirada de carga' : 'Descarga de Produtos', instalacao: cfg.modo === 'instalacao' ? String(cfg.instalacao || '') : ''};
    try { cadSalvar_(u, {ent: 'movimentos', registro: reg}); res.push({placa: p.placa, ok: true}); }
    catch (e) { res.push({placa: p.placa, ok: false, erro: String(e.message || e)}); }
  });
  return res;
}
function cadItens_(ent) {
  var itens = cadItensBase_(ent);
  if (entNorm_(ent) === 'duimps') {
    var movs = cadItensBase_('movimentos');
    itens.forEach(function (d) {
      d.saldo = saldoDi_(d, movs);
      var f = fluxoDi_(d, movs);   /* derivados das pesagens, nunca gravados: manifestado, recepcionado, saídas e saldo do armazém (toneladas) */
      d.peso_manifestado = d.qtd; d.peso_recepcionado = f.rec; d.peso_saidas = f.sai; d.saldo_armazem = f.arm;
    });
    alertasLote_(itens, movs);
  }
  return itens;
}
/* Alertas do lote de importação, calculados na leitura (nada é gravado). */
function alertasLote_(itens, movs) {
  var navios = null;
  itens.forEach(function (d) {
    d.alertas = [];
    if (d.fluxo === 'Embarque' || d.requer_desemb !== 'Sim') return;
    var man = Number(d.qtd) || 0, rec = Number(d.peso_recepcionado) || 0;
    if (d.modal === 'Descarga direta' && man > 0 && rec * 1000 > man * 1050) d.alertas.push({nivel: 'critico', txt: 'Descarregado ' + Math.round(rec * 1000) + ' kg, mais de 5% acima do manifestado (' + Math.round(man * 1000) + ' kg). Peça a retificação do CE e da DI/DUIMP.'});
    if (!(Number(d.saldo_armazem) > 0)) return;
    var primeira = 0;
    movs.forEach(function (m) { var x = m.ce === d.nome && +dhData_(m.pes1_em); if (x && (!primeira || x < primeira)) primeira = x; });
    if (!primeira) return;
    if (!navios) { try { navios = ler_().itens; } catch (e) { navios = []; } }
    var ini = 0;   /* início da operação da escala a que a 1ª pesagem pertence; sem ele, a própria 1ª pesagem */
    navios.forEach(function (o) { var x = chavePorto_(o.navio) === chavePorto_(d.embarcacao) && ms_(o.inicio_operacao); if (x && x <= primeira && primeira - x < 30 * 86400000 && x > ini) ini = x; });
    var dias = Math.floor((ms_(agoraBr_()) - (ini || primeira)) / 86400000);
    if (dias >= 60) d.alertas.push({nivel: dias >= 75 ? 'vermelho' : 'amarelo', txt: dias + ' de 90 dias em armazém.'});
  });
}
/* Na desatracação: os lotes com descarga direta pesada dentro desta escala ficam aguardando retificação. Lote sem "Situação da DI/DUIMP" não muda. */
function marcarRetificacao_(id) {
  var o = ler_().itens.filter(function (x) { return x.id === id; })[0]; if (!o) return;
  var de = ms_(o.chegada), ate = ms_(o.saida); if (!de || !ate) return;
  var ces = {};
  cadItensBase_('movimentos').forEach(function (m) {
    var x = +dhData_(m.pes1_em);
    if (m.ce && x >= de && x <= ate && /^Embarcação → Fora do porto \(Descarga\)/.test(String(m.oper))) ces[m.ce] = 1;
  });
  var d = cadDef_('duimps'), s = cadAba_('duimps');
  var col = function (k) { for (var i = 0; i < d.cols.length; i++) if (d.cols[i].k === k) return i; return -1; };
  s.getDataRange().getValues().forEach(function (row, i) {
    var sit = String(row[col('situacao_adu')] || '');
    if (!i || !ces[String(row[col('nome')])] || !sit || sit === 'BLOQUEADA' || chavePorto_(row[col('embarcacao')]) !== chavePorto_(o.navio)) return;
    s.getRange(i + 1, col('situacao_adu') + 1).setValue('AGUARDANDO_RETIFICACAO');
    s.getRange(i + 1, col('status_adu') + 1).setValue('Pendente');
  });
}
/* Registros para a futura exportação ao SDP, de uma escala (id da embarcação). NÃO é o leiaute oficial: são os nomes do dicionário do projeto.
   Nada é gravado. CPF de motorista e placas ficam de fora. "pendencias" lista o que falta em cada lote. */
function montarExportacaoSdp_(id) {
  var navios = ler_().itens, o = navios.filter(function (x) { return x.id === id; })[0];
  if (!o) throw erro('Escala não encontrada.');
  var T = function (v) { return String(v == null ? '' : v).trim(); }, k = chavePorto_(o.navio);
  var doNavio = navios.filter(function (x) { return chavePorto_(x.navio) === k; });
  var emps = cadItensBase_('empresas'), areas = cadItensBase_('areas'), prods = cadItensBase_('produtos'), portos = portosCatalogo_(false), movs = cadItensBase_('movimentos');
  var achar = function (L, nome) { return L.filter(function (x) { return nome && chavePorto_(x.nome) === chavePorto_(nome); })[0] || {}; };
  var locode = function (v) { return /^[A-Z]{5}$/.test(T(v)) ? T(v) : T(achar(portos, v).locode); };
  var de = ms_(o.chegada), ate = ms_(o.saida) || Infinity;
  var lotes = cadItensBase_('duimps').filter(function (d) {
    if (d.ativo === 'nao' || chavePorto_(d.embarcacao) !== k) return false;
    var datas = movs.filter(function (m) { return m.ce === d.nome && m.pes1_em; }).map(function (m) { return +dhData_(m.pes1_em); });
    if (datas.length) return !!de && datas.some(function (x) { return x >= de && x <= ate; });
    return doNavio.length === 1;   /* sem pesagem e com mais de uma escala do navio, não dá para saber de qual é */
  });
  var NATUREZA = {GS: 'GRANEL_SOLIDO', GL: 'GRANEL_LIQUIDO', CG: 'CARGA_GERAL', SC: 'CARGA_GERAL', BB: 'CARGA_GERAL', CT: 'CONTEINER'};
  var NAVEG = {'longo curso': 'LONGO_CURSO', 'cabotagem': 'CABOTAGEM', 'apoio maritimo': 'APOIO_MARITIMO'};
  var MODAL = {'Descarga direta': 'DESCARGA_DIRETA', 'Descarga carga granel': 'ARMAZENAMENTO_PADRAO', 'Transbordo': 'TRANSBORDO'};
  return lotes.map(function (d) {
    var cli = achar(emps, d.cliente);
    var r = {imo_navio: T(o.imo), nome_navio: T(o.navio), numero_viagem: T(d.viagem), viagem_armador: T(d.vg_arm), numero_atracacao: T(o.nr_atrac), tipo_navegacao: NAVEG[norm(d.navegacao)] || '',
      berco_atracacao: T(o.cais), data_hora_atracacao: de ? T(o.chegada) : '', data_hora_desatracacao: o.sit === 'desatracados' ? T(o.saida) : '',
      data_hora_inicio_operacao: T(o.inicio_operacao), data_hora_termino_operacao: T(o.fim_operacao), operador_portuario_cnpj: T(achar(emps, d.operador).doc),
      numero_ce_mercante: /^\d+$/.test(T(d.nome)) ? ('000000000000000' + T(d.nome)).slice(-15) : T(d.nome), numero_bl: T(d.bl), numero_manifesto: T(d.manifesto), ncm: T(d.ncm),
      natureza_carga: NATUREZA[T(achar(prods, d.produto).tipo)] || '', acondicionamento: T(d.emb_verif || d.embalagem),
      porto_origem: locode(d.porto_orig), porto_destino: locode(d.porto_dest), importador_nome: T(d.cliente), importador_cnpj: T(cli.doc),
      peso_bruto_manifestado_kg: Math.round((Number(d.qtd) || 0) * 1000), recinto_alfandegado_codigo: T(achar(areas, d.area).siscomex), modalidade_descarga: MODAL[d.modal] || '',
      tipo_declaracao: T(d.tipo_doc), numero_declaracao: T(d.di), situacao_aduaneira: T(d.situacao_adu)};
    r.pendencias = ['imo_navio', 'berco_atracacao', 'data_hora_atracacao', 'ncm', 'porto_origem', 'porto_destino', 'peso_bruto_manifestado_kg'].filter(function (c) { return !r[c]; });
    return r;
  });
}
function cadItensBase_(ent) {
  ent = entNorm_(ent);
  if (ent === 'operadores') return operadoresDeEmpresas_();   /* Operadores não tem mais aba: são as Empresas do tipo "Operador portuário" */
  if (ent === 'empresas') empresasMigrar_();
  return memo_('cad:' + ent, function () { return cadLerLinhas_(ent, cadDef_(ent), cadAba_(ent)); })
    .map(function (o) { var c = {}; Object.keys(o).forEach(function (k) { c[k] = o[k]; }); return c; });   /* cópia: quem recebe pode alterar */
}
/* Lista padrão de países do sistema (js/paises.js), só "sigla:nome": serve para não cadastrar de novo um país que já existe. */
var PAISES_PADRAO_ = 'af:Afeganistão|al:Albânia|de:Alemanha|ad:Andorra|ao:Angola|ag:Antígua e Barbuda|ar:Argentina|dz:Argélia|am:Armênia|sa:Arábia Saudita|au:Austrália|az:Azerbaijão|bs:Bahamas|bd:Bangladesh|bb:Barbados|bh:Barein|bz:Belize|bj:Benin|by:Bielorrússia|bo:Bolívia|bw:Botsuana|br:Brasil|bn:Brunei|bg:Bulgária|bf:Burkina Faso|bi:Burundi|bt:Butão|be:Bélgica|ba:Bósnia e Herzegovina|cv:Cabo Verde|cm:Camarões|kh:Camboja|ca:Canadá|qa:Catar|kz:Cazaquistão|td:Chade|cl:Chile|cn:China|cy:Chipre|co:Colômbia|km:Comores|cd:Congo (República Democrática do)|cg:Congo (República do)|kp:Coreia do Norte|kr:Coreia do Sul|ci:Costa do Marfim|cr:Costa Rica|hr:Croácia|cu:Cuba|dk:Dinamarca|dj:Djibuti|dm:Dominica|eg:Egito|sv:El Salvador|ae:Emirados Árabes Unidos|ec:Equador|er:Eritreia|sk:Eslováquia|si:Eslovênia|es:Espanha|us:Estados Unidos|ee:Estônia|sz:Eswatini|et:Etiópia|fj:Fiji|ph:Filipinas|fi:Finlândia|fr:França|ga:Gabão|gh:Gana|ge:Geórgia|gd:Granada|gr:Grécia|gt:Guatemala|gy:Guiana|gn:Guiné|gq:Guiné Equatorial|gw:Guiné-Bissau|gm:Gâmbia|ht:Haiti|hn:Honduras|hk:Hong Kong|hu:Hungria|mh:Ilhas Marshall|sb:Ilhas Salomão|id:Indonésia|iq:Iraque|ie:Irlanda|ir:Irã|is:Islândia|il:Israel|it:Itália|ye:Iêmen|jm:Jamaica|jp:Japão|jo:Jordânia|ki:Kiribati|xk:Kosovo|kw:Kuwait|la:Laos|ls:Lesoto|lv:Letônia|lr:Libéria|li:Liechtenstein|lt:Lituânia|lu:Luxemburgo|lb:Líbano|ly:Líbia|mk:Macedônia do Norte|mg:Madagascar|mv:Maldivas|ml:Mali|mt:Malta|my:Malásia|mw:Maláui|ma:Marrocos|mr:Mauritânia|mu:Maurício|mm:Mianmar|fm:Micronésia|md:Moldávia|mn:Mongólia|me:Montenegro|mz:Moçambique|mx:México|mc:Mônaco|na:Namíbia|nr:Nauru|np:Nepal|ni:Nicarágua|ng:Nigéria|no:Noruega|nz:Nova Zelândia|ne:Níger|om:Omã|pw:Palau|ps:Palestina|pa:Panamá|pg:Papua-Nova Guiné|pk:Paquistão|py:Paraguai|nl:Países Baixos (Holanda)|pe:Peru|pl:Polônia|pt:Portugal|kg:Quirguistão|ke:Quênia|gb:Reino Unido|cf:República Centro-Africana|do:República Dominicana|cz:República Tcheca (Tchéquia)|ro:Romênia|rw:Ruanda|ru:Rússia|ws:Samoa|sm:San Marino|lc:Santa Lúcia|sc:Seicheles|sn:Senegal|sl:Serra Leoa|sg:Singapura|so:Somália|lk:Sri Lanka|sd:Sudão|ss:Sudão do Sul|sr:Suriname|se:Suécia|ch:Suíça|kn:São Cristóvão e Nevis|st:São Tomé e Príncipe|vc:São Vicente e Granadinas|rs:Sérvia|sy:Síria|th:Tailândia|tw:Taiwan|tj:Tajiquistão|tz:Tanzânia|tl:Timor-Leste|tg:Togo|to:Tonga|tt:Trinidad e Tobago|tn:Tunísia|tm:Turcomenistão|tr:Turquia|tv:Tuvalu|ua:Ucrânia|ug:Uganda|uy:Uruguai|uz:Uzbequistão|vu:Vanuatu|va:Vaticano|ve:Venezuela|vn:Vietnã|zw:Zimbábue|zm:Zâmbia|za:África do Sul|at:Áustria|in:Índia|mo:Macau|pr:Porto Rico|gl:Groenlândia|fo:Ilhas Faroé|gi:Gibraltar|je:Jersey|gg:Guernsey|im:Ilha de Man|ky:Ilhas Cayman|bm:Bermudas|aw:Aruba|cw:Curaçao|sx:São Martinho (parte neerlandesa)|nc:Nova Caledônia|pf:Polinésia Francesa|gu:Guam|as:Samoa Americana|vi:Ilhas Virgens Americanas|vg:Ilhas Virgens Britânicas|ai:Anguila|fk:Ilhas Malvinas'.split('|').map(function (x) { var i = x.indexOf(':'); return {a2: x.slice(0, i), nome: x.slice(i + 1)}; });
/* Países cadastrados à parte (aba CAD_PAISES): vão junto da leitura do Line-up, para a bandeira e a navegação funcionarem também na página pública. */
function paisesExtras_() {
  var s = ss_().getSheetByName('CAD_PAISES'); if (!s) return [];
  return cadLerLinhas_('paises', CAD_.paises, s).filter(function (o) { return o.ativo !== 'nao' && o.nome && /^[a-z]{2}$/.test(String(o.a2)); }).map(function (o) { return {nome: o.nome, a2: o.a2, a3: o.a3 || '', nac: o.nac || ''}; });
}
function cadLerLinhas_(ent, d, s, semOrdem) {
  var n = s.getLastRow(), out = [];
  if (n < 2) return out;
  s.getRange(2, 1, n - 1, d.cols.length).getValues().forEach(function (row, i) {
    var o = {}; d.cols.forEach(function (c, j) { var v = row[j]; o[c.k] = (c.t === 'num') ? (v === '' ? '' : toNum(v)) : (v instanceof Date ? Utilities.formatDate(v, 'America/Sao_Paulo', c.t === 'data' ? 'dd/MM/yyyy' : 'dd/MM/yyyy HH:mm') : (v == null ? '' : String(v))); });
    if (d.semId) { if (!o.nome) return; o.id = chavePorto_(o.nome); o.nome = o.nome.toUpperCase(); }
    else if (!o.id) return;
    if (o.em && /^\d{4}-\d\d-\d\dT/.test(o.em)) o.em = Utilities.formatDate(new Date(o.em), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm');
    o.ativo = norm(o.ativo) === 'nao' ? 'nao' : 'sim';
    if (ent === 'movimentos' && FINALIDADES_ANTIGAS_[o.finalidade]) o.finalidade = FINALIDADES_ANTIGAS_[o.finalidade];   /* nome antigo da finalidade -> nome atual */
    if (ent === 'movimentos' && DESTINOS_ANTIGOS_[o.destino]) o.destino = DESTINOS_ANTIGOS_[o.destino];   /* nome antigo do destino -> nome atual */
    if (ent === 'produtos') o.tipo = embSigla_(o.tipo);   /* a planilha pode ter "Sacos"; a tela trabalha com a sigla */
    out.push(o);
  });
  if (!semOrdem) out.sort(function (a, b) { return String(a.nome).localeCompare(String(b.nome), 'pt-BR', {numeric: true}); });
  return out;
}
function tiposDe_(o) { return String(o.tipos || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean); }
/* Operadores = Empresas com o tipo "Operador portuário", no formato que o line-up já usa (tipos = tipos de carga). */
function operadoresDeEmpresas_() {
  return cadItens_('empresas').filter(function (e) { return tiposDe_(e).indexOf('Operador portuário') >= 0; }).map(function (e) {
    var o = {}; Object.keys(e).forEach(function (k) { o[k] = e[k]; });
    o.tipos = e.tcarga || '';   /* no cadastro antigo "tipos" eram os tipos de carga */
    return o;
  });
}
/* Migração única: o que estava em CAD_OPERADORES, CAD_AGENCIAS e CAD_CLIENTES passa para CAD_EMPRESAS, com o tipo certo.
   Se a empresa já existe (mesmo nome, nome curto ou CNPJ), só ganha o tipo e os campos que estavam vazios. As abas antigas ficam intactas (reserva). */
function empresasMigrar_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('emp_unif') === '1') return;
  var lock = LockService.getScriptLock(), tem = lock.tryLock(15000);
  if (!tem) return;   /* outra gravação em andamento (ou este mesmo pedido já segura o bloqueio): tenta de novo na próxima leitura */
  try {
    if (props.getProperty('emp_unif') === '1') return;
    var ss = ss_(), de = CAD_.empresas, se = cadAba_('empresas'), pos = de.cols.map(function (c) { return c.k; });
    var atuais = cadLerLinhas_('empresas', de, se), idx = {}, nGrav = 0;
    function digitos(t) { return String(t || '').replace(/\D/g, ''); }
    function chaves(o) { var k = []; if (o.nome) k.push('n:' + opChave_(o.nome)); if (o.curto) k.push('n:' + opChave_(o.curto)); if (digitos(o.doc).length >= 11) k.push('d:' + digitos(o.doc)); return k; }
    atuais.forEach(function (o, i) { chaves(o).forEach(function (k) { if (!(k in idx)) idx[k] = i; }); });
    ['operadores', 'agencias', 'clientes'].forEach(function (ent) {
      var dl = CAD_[ent], sl = ss.getSheetByName(dl.aba); if (!sl) return;
      cadLerLinhas_(ent, dl, sl).forEach(function (l) {
        var n = {};   /* campos do cadastro antigo -> campos de Empresas */
        ['nome', 'doc', 'contato', 'tel', 'email', 'end', 'obs', 'curto', 'cert', 'emissao', 'validade', 'licenca', 'seguro', 'siscomex', 'ativ', 'contatos', 'ativo'].forEach(function (k) { if (l[k] != null && l[k] !== '' && pos.indexOf(k) >= 0) n[k] = l[k]; });
        if (ent === 'operadores' && l.tipos) n.tcarga = l.tipos;
        var chs = chaves(l), achou = -1; chs.forEach(function (k) { if (achou < 0 && k in idx) achou = idx[k]; });
        if (achou >= 0) {   /* já existe em Empresas: acrescenta o tipo e completa o que estava vazio */
          var e = atuais[achou], ts = tiposDe_(e); if (ts.indexOf(dl.legado) < 0) ts.push(dl.legado); e.tipos = ts.join('; ');
          Object.keys(n).forEach(function (k) { if (k !== 'ativo' && (e[k] == null || e[k] === '')) e[k] = n[k]; });
          e.__mudou = 1; return;
        }
        var novo = {id: 'c' + Utilities.getUuid().slice(0, 8), tipos: dl.legado, ativo: l.ativo === 'nao' ? 'nao' : 'sim', por: 'migração', em: agora_(), __novo: 1};
        Object.keys(n).forEach(function (k) { novo[k] = n[k]; });
        atuais.push(novo); chaves(novo).forEach(function (k) { if (!(k in idx)) idx[k] = atuais.length - 1; });
      });
    });
    atuais.forEach(function (e) {
      if (!e.__mudou && !e.__novo) return;
      var linha = de.cols.map(function (c) { return c.k === 'em' && e.__mudou ? agora_() : (e[c.k] == null ? '' : e[c.k]); });
      var r;
      if (e.__novo) { r = se.getLastRow() + 1; } else { r = 0; var ids = se.getRange(2, 1, Math.max(1, se.getLastRow() - 1), 1).getValues(); for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(e.id)) { r = i + 2; break; } }
      if (!r) return;
      var rg = se.getRange(r, 1, 1, linha.length); rg.setNumberFormat('@'); rg.setValues([linha]); nGrav++;
    });
    props.setProperty('emp_unif', '1'); cacheLimpa_();
    Logger.log('Empresas unificadas: ' + nGrav + ' registro(s) gravado(s) em CAD_EMPRESAS.');
  } finally { lock.releaseLock(); }
}
function migrarEmpresas() { PropertiesService.getScriptProperties().deleteProperty('emp_unif'); empresasMigrar_(); }   /* só se precisar refazer: no editor do Apps Script, escolha migrarEmpresas e clique em Executar (não duplica: junta pelo nome ou CNPJ) */
function colsTela_(d) {   /* o que aparece na tela: sem campos de sistema nem ocultos; d.ordem, quando existe, manda na ordem */
  var v = d.cols.filter(function (c) { return c.t !== 'sis' && !c.oculto && !(d.semAtivo && c.t === 'ativo'); });
  return d.ordem ? v.sort(function (a, b) { return d.ordem.indexOf(a.k) - d.ordem.indexOf(b.k); }) : colsOrdem_(v);
}
function colsOrdem_(cols) {   /* campos com apos aparecem depois do campo indicado (só na tela); os demais seguem a ordem da planilha */
  var base = cols.filter(function (c) { return !c.apos; });
  cols.filter(function (c) { return c.apos; }).forEach(function (e) {
    var i = -1; base.forEach(function (c, j) { if (c.k === e.apos) i = j; });
    if (i < 0) { base.push(e); return; }
    var j2 = i + 1; while (j2 < base.length && base[j2].apos === e.apos) j2++;
    base.splice(j2, 0, e);
  });
  return base;
}
/* Embarcações do line-up que o Pré-Gate pode escolher: programada (Prevista), ao largo (Fundeada) e atracada. Rascunho e desatracada ficam de fora. */
/* Situação da embarcação no Line-up ("atracados", "fundeados", "previstos"...). Se houver mais de um registro, atracada vale mais. */
function sitNavio_(nome) {
  var k = norm(nome), r = '';
  try { ler_().itens.forEach(function (o) { if (norm(o.navio) !== k) return; if (o.sit === 'atracados' || !r) r = o.sit; }); } catch (x) { }
  return r;
}
function navioTemLotes_(nome) { var k = norm(nome); return cadItensBase_('duimps').some(function (d) { return d.ativo !== 'nao' && norm(d.embarcacao) === k; }); }
/* Documentos (lotes) de longo curso ou Mercosul de um navio. Cabotagem e carga nacional ficam de fora; lote antigo, sem natureza, entra. */
function docExterior_(d) { return d.requer_desemb !== 'Não' && d.natureza !== 'Cabotagem' && d.natureza !== 'Carga nacional'; }
function docsNavio_(nome, fluxo) { var k = norm(nome); return cadItensBase_('duimps').filter(function (d) { return d.ativo !== 'nao' && norm(d.embarcacao) === k && (d.fluxo || 'Descarga') === fluxo && docExterior_(d); }); }
/* Navio com carga de longo curso ou Mercosul. Os documentos já lançados mandam (só de cabotagem = não é); sem nenhum, vale a bandeira e, sem bandeira, a rota. */
function itemExterior_(o) {
  var bandeira = norm(o.nacionalidade);
  if (bandeira) return !/^(br|bra|brasil|brazil|brasileir[oa])$/.test(bandeira);
  var paises = {};
  portosCatalogo_(false).forEach(function (c) { paises[chavePorto_(c.nome)] = norm(c.pais); });
  return [o.origem_destino, o.porto_anterior].concat(linhasDe_(o).map(function (l) { return l.od; })).join('/').split('/').some(function (p) { var x = paises[chavePorto_(p)]; return !!x && x !== 'brasil'; });
}
function navioExterior_(nome) {
  var k = norm(nome), lotes = cadItensBase_('duimps').filter(function (d) { return d.ativo !== 'nao' && norm(d.embarcacao) === k && (d.fluxo || 'Descarga') === 'Descarga'; });
  if (lotes.length) return lotes.some(docExterior_);
  try { return ler_().itens.some(function (o) { return o.sit !== 'desatracados' && norm(o.navio) === k && itemExterior_(o); }); } catch (x) { return false; }
}
/* Navio de Noronha: o nome, a rota ou a origem/destino de algum produto no Line-up cita Noronha. */
function itemNoronha_(o) { return /noronha/.test(norm([o.navio, o.origem_destino, o.porto_anterior, o.proximo_porto].concat(linhasDe_(o).map(function (l) { return l.od; })).join(' '))); }
function navioNoronha_(nome) {
  var k = norm(nome);
  try { return ler_().itens.some(function (o) { return o.sit !== 'desatracados' && norm(o.navio) === k && itemNoronha_(o); }); } catch (x) { return false; }
}
/* Lote pode ser vinculado a embarcação prevista, fundeada ou atracada (a carga costuma ser cadastrada antes de a embarcação chegar). */
function naviosParaLote_() {
  var ok = {previstos: 1, fundeados: 1, atracados: 1}, out = [], vistos = {};
  try { ler_().itens.forEach(function (o) { var n = String(o.navio).trim(); if (ok[o.sit] && n && !vistos[norm(n)]) { vistos[norm(n)] = 1; out.push(n); } }); } catch (x) { }
  return out.sort();
}
/* Só a importação do XML da ANTAQ aceita também embarcação desatracada (arquivo de escala já encerrada). O cadastro manual de lote continua com a regra acima. */
function naviosParaSdp_() {
  var out = naviosParaLote_(), vistos = {};
  out.forEach(function (n) { vistos[norm(n)] = 1; });
  try { ler_().itens.forEach(function (o) { var n = String(o.navio).trim(); if (o.sit === 'desatracados' && n && !vistos[norm(n)]) { vistos[norm(n)] = 1; out.push(n); } }); } catch (x) { }
  return out.sort();
}
function embSdpValor_(v) {
  var n = embLineupValor_(v, '');
  return n && sitNavio_(n) === 'desatracados' ? n : embLoteValor_(v, '');
}
function embLoteValor_(v, antigo) {
  var n = embLineupValor_(v, antigo);
  if (!n || (antigo && norm(antigo) === norm(n))) return n;   /* o que o lote já tinha continua aceito */
  var s = sitNavio_(n);
  if (s !== 'atracados' && s !== 'fundeados' && s !== 'previstos') throw erro('Lote só pode ser vinculado a embarcação prevista, fundeada ou atracada. A embarcação \"' + n + '\" ' + (s ? 'está como ' + SIT[s] + '.' : 'não está no Line-up.'));
  return n;
}
function naviosPregate_() {
  var ord = {atracados: 0, fundeados: 1, previstos: 2}, out = [], vistos = {};
  try {
    ler_().itens.forEach(function (o) {
      var n = String(o.navio).trim(); if (!(o.sit in ord) || !n || vistos[norm(n)]) return;
      vistos[norm(n)] = 1; out.push({n: n, s: SIT_ROT[o.sit], o: ord[o.sit], nor: itemNoronha_(o), ext: navioExterior_(n), ps: linhasDe_(o).filter(function (l) { return l.w; }).map(function (l) { return {p: l.p, s: l.s, c: l.cli, w: l.w}; })});
    });
  } catch (x) { }
  return out.sort(function (a, b) { return a.o - b.o || (a.n < b.n ? -1 : 1); }).map(function (x) { return {n: x.n, s: x.s, nor: x.nor, ext: x.ext, ps: x.ps}; });
}
/* Instalações para o destino do Pré-Gate, tiradas de Cadastros > Áreas (só as ativas; área com "Zona primária = Não" fica de fora).
   terc = área com contrato (arrendada ou cedida: campo "Possui contrato" = Sim); porto = as demais, do próprio porto.
   Cada item: n = nome, t = tipo da área, k = código PDZ, e = arrendatária/cessionária, c = tipo de contrato. */
function instalacoesPregate_() {
  var out = {porto: [], terc: []};
  try {
    cadItens_('areas').forEach(function (o) {
      var n = String(o.nome || '').trim(); if (!n || o.ativo === 'nao' || o.zp === 'Não') return;
      var terc = o.arr === 'Sim';
      (terc ? out.terc : out.porto).push({n: n, t: String(o.tipo || ''), k: String(o.cod || ''), e: terc ? String(o.arrend || '') : '', c: terc ? String(o.tcont || '') : ''});
    });
  } catch (x) { }
  var ord = function (a, b) { return a.n < b.n ? -1 : a.n > b.n ? 1 : 0; };
  out.porto.sort(ord); out.terc.sort(ord);
  return out;
}
function cadDefApi_(ent) {
  ent = entNorm_(ent);
  var d = cadDef_(ent);
  return {lotes: ent === 'movimentos' ? cadItensBase_('duimps').map(function (x) { return {v: String(x.nome), e: String(x.embarcacao || ''), bl: String(x.bl || ''), q: Number(x.qtd) || 0, c: String(x.cliente || ''), p: String(x.produto || ''), d: String(x.di || ''), fl: String(x.fluxo || 'Descarga'), ext: docExterior_(x), sit: String(x.sit || ''), modal: String(x.modal || ''), at: x.ativo !== 'nao'}; }) : undefined, destinos: ent === 'movimentos' ? DESTINOS_FIN_ : undefined, finBalanca: ent === 'movimentos' ? FIN_SO_BALANCA_ : undefined, navios: ent === 'movimentos' ? naviosPregate_() : undefined, naviosSdp: ent === 'duimps' ? naviosParaSdp_() : undefined, instalacoes: ent === 'movimentos' ? instalacoesPregate_() : undefined, ent: ent, rot: d.rot, un: d.un, semExcluir: !!d.semExcluir, semAtivo: !!d.semAtivo, cols: colsTela_(d).map(function (c) { return {linha: !!c.linha, gr: c.gr || 0, k: c.k, r: c.r, t: c.t || '', o: c.o || null, l: !!c.l, req: !!c.req, max: c.max || 80, ph: c.ph || '', tp: c.tp || null, se: c.se || null, fim: !!c.fim, lbl: c.lbl ? diOpcoes_() : null, op: ent === 'duimps' && c.k === 'embarcacao' ? naviosParaLote_() : c.ref ? refOpcoes_(c) : c.t === 'defensas' ? defOpcoes_() : c.t === 'bercos' ? refOpcoes_({ref: 'berco'}) : null, de: c.ref ? CAD_[c.ref].rot : '', sec: c.sec || '', ro: !!c.ro}; })};
}
/* Campos com ref: lista fechada, só aceitam o NOME de um registro ativo de outro cadastro (semTipo tira um tipo da lista). */
function refOpcoes_(c) {
  return cadItens_(c.ref).filter(function (o) {
    if (o.ativo === 'nao' || !o.nome) return false;
    if (c.semTipo && o.tipo === c.semTipo) return false;
    /* soTipo: vale o campo "tipo" (equipamentos, áreas) ou qualquer um dos "tipos" marcados (empresas) */
    if (c.soTipo && o.tipo !== c.soTipo && String(o.tipos || '').split(';').map(function (x) { return x.trim(); }).indexOf(c.soTipo) < 0) return false;
    return true;
  }).map(function (o) { return String(o.nome); });
}
/* Devolve o nome oficial. O valor que o registro já tinha (texto livre antigo ou item depois desativado) continua aceito. */
function refValor_(c, v, antigo) {
  if (!v) return '';
  if (c.k === 'transp' && String(v).trim().toUpperCase() === 'AVULSO') return 'AVULSO';   /* veículo sem transportadora */
  var ch = chavePorto_(v), achou = refOpcoes_(c).filter(function (n) { return chavePorto_(n) === ch; })[0];
  if (achou) return achou;
  if (chavePorto_(antigo) === ch) return v;
  throw erro('"' + v + '" não está em Cadastros > ' + CAD_[c.ref].rot + ' (ou está inativo). Em "' + c.r + '", escolha um item da lista.');
}
/* Defensas: só as cadastradas em Equipamentos (tipo Defensa fixa ou Defensa móvel). c = F (fixa) ou M (móvel), conforme o tipo. */
function defOpcoes_() {
  return cadItens_('equipamentos').filter(function (o) { return o.ativo !== 'nao' && /^Defensa /.test(o.tipo) && o.nome; }).map(function (o) { return {n: String(o.nome), c: o.tipo === 'Defensa móvel' ? 'M' : 'F'}; });
}
/* Confere as defensas do cais; as que o cais já tinha (texto antigo) continuam aceitas. */
function defValidar_(json, antigo) {
  if (!json) return '';
  var op = defOpcoes_(), velhas = [];
  try { velhas = JSON.parse(antigo || '[]').map(function (x) { return chavePorto_(x.t); }); } catch (e) {}
  return JSON.stringify(JSON.parse(json).map(function (x) {
    var ch = chavePorto_(x.t), a = op.filter(function (o) { return chavePorto_(o.n) === ch; })[0];
    if (a) { x.t = a.n; x.c = a.c; }
    else if (velhas.indexOf(ch) < 0) throw erro('A defensa "' + x.t + '" não está em Cadastros > Equipamentos (tipo Defensa fixa ou Defensa móvel).');
    return x;
  }));
}
/* Operador: lista fechada = aba CAD_OPERADORES. Devolve o nome oficial; o que não está no cadastro só passa se já era da embarcação.
   Cadastro de operadores vazio = não barra (não haveria o que escolher). */
function opChave_(t) { return norm(t).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
var OPM_ = null;
function opMapa_() {
  if (OPM_) return OPM_;
  OPM_ = {n: 0, m: {}};
  cadItens_('operadores').forEach(function (o) {   /* vale o nome oficial ou o nome curto; o que fica gravado na embarcação é o nome curto (se houver), para os cards ficarem enxutos */
    OPM_.n++; if (String(o.ativo || 'sim').toLowerCase() === 'nao') return;
    var uso = String(o.curto || '').trim() || o.nome; OPM_.m[opChave_(o.nome)] = uso; if (o.curto) OPM_.m[opChave_(o.curto)] = uso;
  });
  return OPM_;
}
function operadorGarantir_(nome, velhos) {
  var t = String(nome || '').trim(); if (!t) return t;
  var M = opMapa_(); if (!M.n) return t;
  var ch = opChave_(t); if (M.m[ch]) return M.m[ch];
  if ((velhos || []).some(function (v) { return opChave_(v) === ch; })) return t;
  throw erro('O operador "' + t + '" não está no cadastro de operadores (ou está inativo). Escolha um da lista ou cadastre em Cadastros > Empresas (tipo Operador portuário).');
}
/* Numera os lotes que ainda não têm número (antigos, novos ou importados). Lote nº: AA/000000. OS: OS-00000-AA, uma por embarcação + viagem. */
function chaveEscala_(d) { var e = norm(d.embarcacao); return e ? e + '|' + String(d.viagem || '').trim() : ''; }
function numerarLotes_() {
  var s = cadAba_('duimps'), d = cadDef_('duimps'), pos = d.cols.map(function (c) { return c.k; }), iL = pos.indexOf('lote_num'), iO = pos.indexOf('os'), iE = pos.indexOf('embarcacao'), iV = pos.indexOf('viagem'), iId = pos.indexOf('id');
  var ler = function () { var n = s.getLastRow(); return n < 2 ? [] : s.getRange(2, 1, n - 1, pos.length).getValues(); };
  var falta = function (r) { return r[iId] && (!r[iL] || (!r[iO] && norm(r[iE]))); };
  if (!ler().some(falta)) return;
  var lock = LockService.getScriptLock(), meu = !lock.hasLock(); if (meu) lock.waitLock(20000);
  try {
    var vals = ler(), aa = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yy'), maxL = 0, maxO = 0, daEscala = {};
    vals.forEach(function (r) {
      var l = String(r[iL]).split('/'), o = /^OS-(\d+)-(\d\d)$/.exec(String(r[iO])), k = chaveEscala_({embarcacao: r[iE], viagem: r[iV]});
      if (l[0] === aa) maxL = Math.max(maxL, parseInt(l[1], 10) || 0);
      if (o && o[2] === aa) maxO = Math.max(maxO, parseInt(o[1], 10));
      if (k && r[iO]) daEscala[k] = String(r[iO]);
    });
    vals.forEach(function (r, i) {
      if (!falta(r)) return;
      if (!r[iL]) s.getRange(i + 2, iL + 1).setNumberFormat('@').setValue(aa + '/' + ('000000' + (++maxL)).slice(-6));
      var k = chaveEscala_({embarcacao: r[iE], viagem: r[iV]});
      if (!r[iO] && k) { if (!daEscala[k]) daEscala[k] = 'OS-' + ('00000' + (++maxO)).slice(-5) + '-' + aa; s.getRange(i + 2, iO + 1).setNumberFormat('@').setValue(daEscala[k]); }
    });
    SpreadsheetApp.flush();
  } finally { if (meu) lock.releaseLock(); }
}
function cadLista_(u, b) {
  if (entNorm_(b.ent) === 'duimps') numerarLotes_();
  b.ent = entNorm_(b.ent);
  MEMO_ = {};
  try { return cadListaMonta_(u, b); } finally { MEMO_ = null; }
}
function cadListaMonta_(u, b) {
  var itens = cadItens_(b.ent), extra = {};
  if (b.ent === 'portos') {   /* pode haver milhares: devolve 50 por vez, em ordem alfabética; busca, filtros e página são feitos aqui */
    var q = chavePorto_(b.q), pf = txt_(b.pais, 60), le = String(b.letra == null ? '' : b.letra).toUpperCase().slice(0, 1), fil = String(b.fil == null ? '' : b.fil), lim = 50, total = itens.length;
    var ini = function (o) { var c = chavePorto_(o.nome).charAt(0); return /[A-Z]/.test(c) ? c : '#'; };
    var passa = function (o, ign) {
      if (q && chavePorto_(o.nome + ' ' + o.pais + ' ' + o.locode).indexOf(q) < 0) return false;
      if (ign !== 'pais' && pf && o.pais !== pf) return false;
      if (ign !== 'letra' && le && ini(o) !== le) return false;
      if (fil === 'ativo' && o.ativo === 'nao') return false;
      if (fil === 'inativo' && o.ativo !== 'nao') return false;
      if (fil === 'sempais' && o.pais) return false;
      if (fil === 'semloc' && o.locode) return false;
      return true;
    };
    var cp = {}, cl = {};   /* contagens para o seletor de país e para a barra A–Z (cada uma ignora o próprio filtro) */
    itens.forEach(function (o) { if (passa(o, 'pais')) cp[o.pais || ''] = (cp[o.pais || ''] || 0) + 1; if (passa(o, 'letra')) { var l = ini(o); cl[l] = (cl[l] || 0) + 1; } });
    var paises = Object.keys(cp).filter(function (p) { return p; }).sort(function (a, c) { return a.localeCompare(c, 'pt-BR'); }).map(function (p) { return {p: p, n: cp[p]}; });
    itens = itens.filter(function (o) { return passa(o); });
    itens.forEach(function (o) { o._k = chavePorto_(o.nome); });
    itens.sort(function (a, c) { return a._k < c._k ? -1 : a._k > c._k ? 1 : 0; });
    itens.forEach(function (o) { delete o._k; });
    var achados = itens.length, paginas = Math.max(1, Math.ceil(achados / lim)), pag = Math.min(paginas, Math.max(1, parseInt(b.pag, 10) || 1));
    extra = {total: total, achados: achados, q: String(b.q == null ? '' : b.q).slice(0, 60), limite: lim, pag: pag, paginas: paginas, paises: paises, sempais: cp[''] || 0, letras: cl, f: {q: String(b.q == null ? '' : b.q).slice(0, 60), pais: pf, letra: le, fil: fil, pag: pag}};
    itens = itens.slice((pag - 1) * lim, pag * lim);
  }
  return {ok: true, def: cadDefApi_(b.ent), itens: itens, extra: extra, motivoExclusao: true, podeEditar: !!(u.admin || (u.etapas && u.etapas.length)), podeExcluir: entNorm_(b.ent) === 'movimentos' ? ehPregate_(u) : !!u.admin}; }
/* grava uma linha de cadastro como texto puro (nada que comece com = vira fórmula), com o mínimo de chamadas à planilha */
function gravarTexto_(s, n, linha, cols) {
  if (n > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), n - s.getMaxRows());
  var txt = [];
  cols.forEach(function (c, j) { if (c.t !== 'num') txt.push(colLetra_(j + 1) + n); });
  if (txt.length) s.getRangeList(txt).setNumberFormat('@');
  s.getRange(n, 1, 1, linha.length).setValues([linha]);
}
function cadSalvar_(u, b) {
  cadPodeEditar_(u);
  if (!u.admin && entNorm_(b.ent) !== 'movimentos' && u.etapas.every(function (e) { return ['pregate', 'balanca', 'portao'].indexOf(e) >= 0 || ACOES_.indexOf(e) >= 0; })) throw erro('Seu acesso é só para o movimento de veículos.');
  var ent = entNorm_(b.ent), d = cadDef_(ent), r = b.registro || {}, novo = {};
  if (d.legado) throw erro('Este cadastro foi unificado em Empresas. Cadastre em Cadastros > Empresas, marcando o tipo "' + d.legado + '".');
  /* registro já salvo com um tipo de veículo da lista antiga continua podendo ser salvo sem trocar o tipo */
  var antV = r.id && (ent === 'movimentos' || ent === 'veiculos') ? cadItensBase_(ent).filter(function (x) { return x.id === r.id; })[0] : null;
  var kTipo = ent === 'veiculos' ? 'tipo' : 'tipo_veic';
  if (ent === 'movimentos' && b.motorista_dados && r.motorista) r = Object.assign({}, r, {mot_cpf: motoristaCompleta_(u, r, b.motorista_dados)});
  if (ent === 'veiculos') r = Object.assign({}, r, {nome: placaValor_(r.nome, antV && antV.nome, 'Placa do veículo'), carreta: placaValor_(r.carreta, antV && antV.carreta, 'Placa da carreta')});
  d.cols.forEach(function (c) { if (c.t !== 'sis') { novo[c.k] = antV && c.k === kTipo && r[c.k] && String(r[c.k]) === String(antV[c.k]) ? String(antV[c.k]) : cadValor_(c, r[c.k]); if (c.req && !c.tp && novo[c.k] === '' && !(ent === 'duimps' && (c.k === 'embarcacao' || c.k === 'viagem') && r.natureza === 'Carga nacional')) throw erro('Preencha: ' + c.r + '.'); } });   /* carga nacional (NF-e) não tem navio nem viagem */
  d.cols.forEach(function (c) {   /* campo de tipo específico (tp): só é obrigatório quando um dos seus tipos está marcado */
    if (c.req && c.tp && novo[c.k] === '') { var tm = String(novo.tipos || '').split(';').map(function (x) { return x.trim(); }); if (c.tp.some(function (t) { return tm.indexOf(t) >= 0; })) throw erro('Preencha: ' + c.r + '.'); }
  });
  d.cols.forEach(function (c) { if (c.tp) { var tm2 = String(novo.tipos || '').split(';').map(function (x) { return x.trim(); }); if (!c.tp.some(function (t) { return tm2.indexOf(t) >= 0; })) novo[c.k] = ''; } });   /* campo de tipo específico: se o tipo não está marcado, não grava o que ficou escondido */
  d.cols.forEach(function (c) { if (c.se && novo[c.se[0]] !== c.se[1]) novo[c.k] = ''; });   /* campo condicional (se): se a condição não vale, não grava o que ficou escondido */
  if (ent === 'empresas') {
    novo.natureza = 'Jurídica';   /* toda empresa é pessoa jurídica: não se pergunta no formulário */
    if (novo.cep) { var cep = String(novo.cep).replace(/\D/g, ''); if (cep.length !== 8) throw erro('CEP inválido: informe os 8 números.'); novo.cep = cep.slice(0, 5) + '-' + cep.slice(5); }
  }
  if (ent === 'duimps') {
    if (!u.admin && u.etapas.indexOf('coordenador') < 0) throw erro('Somente o coordenador de operações cadastra e libera documentos.');
    var ant = cadItens_('duimps').filter(function (x) { return x.id === r.id; })[0];
    var semDoc = novo.requer_desemb === 'Não';   /* cabotagem e carga nacional: não há DUIMP/DI para exigir */
    if (novo.sit === 'Liberada' && !(novo.cliente && novo.produto && (novo.embarcacao || semDoc))) throw erro(semDoc ? 'Para liberar o lote, informe o cliente e a mercadoria.' : 'Para liberar o lote, informe o cliente e a mercadoria.');
    if (novo.sit === 'Liberada' && !novo.di && !semDoc) novo.requer_desemb = 'Sim';   /* liberado para operar sem DI/DUIMP: a saída continua travada até o desembaraço */
    if (novo.di) {   /* DUIMP: 26BR0002482316-4 · DI: 26/0789403-3 · DTA e DUE: texto livre */
      var fd = docFmt_(novo.tipo_doc, novo.di);
      if (!fd) throw erro(['DTA', 'DUE', 'DSI'].indexOf(novo.tipo_doc) >= 0 ? 'Número inválido.' : 'Número inválido. DUIMP: 26BR0002482316-4. DI: 26/0789403-3.');
      novo.di = fd.valor; if (!novo.tipo_doc) novo.tipo_doc = fd.tipo;
    }
    if (novo.requer_desemb === 'Não') novo.status_adu = 'Não se aplica'; else if (novo.requer_desemb === 'Sim' && (!novo.status_adu || novo.status_adu === 'Não se aplica')) novo.status_adu = 'Pendente';
    if (novo.requer_desemb === 'Não') novo.situacao_adu = '';
    else if (novo.situacao_adu && novo.situacao_adu !== String(ant && ant.situacao_adu || '')) novo.status_adu = statusDaSit_(novo.situacao_adu);
    else if (novo.situacao_adu && ant && novo.status_adu !== ant.status_adu) novo.situacao_adu = sitDoStatus_(novo.status_adu, novo.situacao_adu);
    else if (novo.situacao_adu) novo.status_adu = statusDaSit_(novo.situacao_adu);
    if (novo.ncm) { novo.ncm = String(novo.ncm).replace(/\D/g, ''); if (novo.ncm.length !== 8) throw erro('A NCM deve ter 8 dígitos.'); }
    if (novo.status_adu !== (ant ? ant.status_adu : '')) novo.adu_em = agoraBr_();
    novo.embarcacao = semDoc && !novo.embarcacao ? '' : embLoteValor_(novo.embarcacao, ant ? ant.embarcacao : '');   /* a embarcação é a do Line-up (prevista, fundeada ou atracada) */
    /* lote: quantidade válida e vínculo com as entradas já pesadas */
    if (!(Number(novo.qtd) > 0)) throw erro('A quantidade declarada tem que ser maior que zero.');
    if (ant) {
      var movL = cadItensBase_('movimentos').filter(function (m) { return String(m.ce) === String(ant.nome); });
      if (movL.length) {
        if (String(novo.nome) !== String(ant.nome) || norm(novo.embarcacao) !== norm(ant.embarcacao) || String(novo.viagem) !== String(ant.viagem)) throw erro('Este lote já tem ' + movL.length + ' entrada(s) de veículo: não dá para trocar o CE, a embarcação nem a viagem. Desative o lote e cadastre outro, se for o caso.');
        var jaDesc = Math.round((Number(ant.qtd) - saldoDi_(ant, movL)) * 1000) / 1000;
        if (Number(novo.qtd) < jaDesc) throw erro('A quantidade declarada (' + novo.qtd + ' t) não pode ser menor que o já descarregado (' + jaDesc + ' t).');
      }
    }
    var ja = ant && ant.sit === 'Liberada';
    novo.libpor = novo.sit === 'Liberada' ? (ja ? ant.libpor : u.nome) : '';
    novo.libem = novo.sit === 'Liberada' ? (ja ? ant.libem : agoraBr_()) : '';
    /* Lote nº nunca é digitado. OS: se o lote mudou de embarcação/viagem, a OS antiga não vai junto (o servidor numera de novo) */
    novo.lote_num = ant ? ant.lote_num : '';
    novo.os = String(novo.os || '').toUpperCase().trim();
    if (ant && novo.os === String(ant.os || '') && chaveEscala_(novo) !== chaveEscala_(ant)) novo.os = '';
  }
  if (ent === 'motoristas') {   /* proibição de entrada sempre com o motivo; sem proibição, não guarda motivo */
    if (novo.proibida !== 'Sim') novo.proib_motivo = '';
    else if (!novo.proib_motivo) throw erro('Informe o motivo da proibição de entrada.');
  }
  if (ent === 'produtos') {
    novo.nome = novo.nome.toUpperCase();
    var m = nomeProdutoOk_(novo.nome); if (m) throw erro(m);
    if (novo.ncm && !ncmPrefixos_(novo.ncm).length) throw erro('NCM inválido. Use só números (8 dígitos); vários, separados por vírgula.');
    novo.grupo = novo.grupo.toUpperCase();
    if (!r.id) {   /* produto novo: mesma regra da janela da embarcação, só nasce de um NCM da tabela da Receita (8 dígitos) */
      var cods = String(novo.ncm || '').split(/[\s,;]+/).filter(Boolean);
      if (!cods.length || cods.some(function (x) { return !ncm8_(x); })) throw erro('Produto novo só pode ser criado a partir de NCM da tabela da Receita Federal (8 dígitos). Busque o NCM no campo abaixo.');
    }
    if (r.id && chavePorto_(novo.nome) !== String(r.id)) throw erro('O nome de um produto não pode ser trocado: o histórico das embarcações usa o nome. Desative este e cadastre o novo.');
    novo.ncm = ncmPrefixos_(novo.ncm).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ');   /* só dígitos, sem repetição */
  }
  if (ent === 'paises') {
    novo.nome = novo.nome.replace(/\s+/g, ' ').trim();
    novo.a2 = String(novo.a2 || '').toLowerCase().replace(/[^a-z]/g, ''); if (novo.a2.length !== 2) throw erro('A sigla de 2 letras (ISO) tem exatamente 2 letras, ex.: br, ar, pa.');
    novo.a3 = String(novo.a3 || '').toUpperCase().replace(/[^A-Z]/g, ''); if (novo.a3 && novo.a3.length !== 3) throw erro('A sigla de 3 letras (ISO) tem exatamente 3 letras, ex.: BRA. Deixe em branco se não souber.');
    var kn = chavePorto_(novo.nome);
    PAISES_PADRAO_.forEach(function (x) { if (x.a2 === novo.a2 || chavePorto_(x.nome) === kn) throw erro('Este país já está na lista padrão do sistema: ' + x.nome + ' (' + x.a2.toUpperCase() + ').'); });
  }
  if (ent === 'portos') {   /* mesmas regras do porto cadastrado pela janela da embarcação (portoNovo_) */
    novo.nome = novo.nome.toUpperCase().replace(/\s+/g, ' ').trim();
    var mp = nomePortoOk_(novo.nome); if (mp) throw erro(mp);
    novo.locode = String(novo.locode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (novo.locode && novo.locode.length !== 5) throw erro('O UN/LOCODE tem 5 letras (ex.: BRRCF). Deixe em branco se não souber.');
    if (r.id && chavePorto_(novo.nome) !== String(r.id)) throw erro('O nome de um porto não pode ser trocado: o histórico das embarcações usa o nome. Desative este e cadastre o novo.');
  }
  if (ent === 'berco') novo.nome = bercoNome_(novo.nome);
  if (ent === 'embarcacoes') {
    novo.nome = novo.nome.replace(/\s+/g, ' ').trim();
    novo.imo = String(novo.imo || '').replace(/\D/g, '');
    if (novo.imo && !/^\d{6,7}$/.test(novo.imo)) throw erro('IMO inválido: use só números (6 ou 7 dígitos).');
    var fx = {comprimento: [5, 450], calado: [0.5, 25], dwt: [100, 600000], gt: [10, 400000]};
    Object.keys(fx).forEach(function (k) { if (novo[k] !== '' && (novo[k] < fx[k][0] || novo[k] > fx[k][1])) throw erro(ROTULO[k] + ' fora do normal (' + novo[k] + '). Confira o valor e a vírgula.'); });
  }
  if (ent === 'cais') {   /* a posição de cada defensa se refere a cabeços que existem na lista deste cais (e "entre" só vale para cabeços vizinhos) */
    var cabs = String(novo.cabecos || '').split(/[\s,;]+/).filter(Boolean), defs = novo.defensas ? JSON.parse(novo.defensas) : [];
    defs.forEach(function (x) {
      (String(x.p).match(/\d+/g) || []).forEach(function (n) { if (cabs.indexOf(String(+n)) < 0) throw erro('A defensa "' + x.t + '" está posicionada pelo cabeço ' + n + ', que não está na lista de cabeços deste cais.'); });
      var m = /^(\d+)-(\d+)$/.exec(x.p); if (m && cabs.indexOf(String(+m[1])) + 1 !== cabs.indexOf(String(+m[2]))) throw erro('A defensa "' + x.t + '" está "entre" os cabeços ' + m[1] + ' e ' + m[2] + ', mas eles não são vizinhos na ordem da lista.');
    });
  }
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var s = cadAba_(ent), n = s.getLastRow(), vals = n > 1 ? s.getRange(2, 1, n - 1, d.cols.length).getValues() : [], pos = d.cols.map(function (c) { return c.k; });
    var iId = pos.indexOf('id'), iNome = pos.indexOf('nome'), alvo = -1, chaveNova = chavePorto_(novo.nome);
    vals.forEach(function (row, i) {
      var mesmo = d.semId ? chavePorto_(row[iNome]) === String(r.id || '') : (String(row[iId]) === String(r.id || '') && r.id);
      if (mesmo) alvo = i;
    });
    if (r.id && alvo < 0) throw erro('Este cadastro não existe mais. Atualize a tela.');
    if (ent === 'paises') { var iA2 = pos.indexOf('a2'); vals.forEach(function (row, i) { if (i !== alvo && String(row[iA2]).toLowerCase() === novo.a2) throw erro('A sigla ' + novo.a2.toUpperCase() + ' já é de outro país cadastrado: "' + txt_(row[iNome], 80) + '".'); }); }
    if (ent === 'movimentos') { permMov_(u, novo, alvo >= 0 ? vals[alvo] : null, pos, r.registrar_entrada); movAntes_(novo, alvo >= 0 ? vals[alvo] : null, pos, vals, r.registrar_entrada); exigePesagem_(u, novo, alvo >= 0 ? vals[alvo] : null, pos); vinculos_(novo, alvo >= 0 ? vals[alvo] : null, pos); chaveNova = chavePorto_(novo.nome); }
    if (ent === 'embarcacoes') {   /* o IMO não se repete; o nome só se repete se os IMOs forem diferentes ou, sem IMO, as bandeiras */
      var iImo = pos.indexOf('imo'), iBan = pos.indexOf('nacionalidade'), iAnt = pos.indexOf('anteriores');
      vals.forEach(function (row, i) {
        if (i === alvo) return;
        var im = embImo_(row[iImo]), ban = norm(row[iBan]);
        if (novo.imo && im === novo.imo) throw erro('O IMO ' + novo.imo + ' já é da embarcação "' + txt_(row[iNome], 80) + '".');
        if (chavePorto_(row[iNome]) === chaveNova && !(novo.imo && im) && !(ban && novo.nacionalidade && ban !== norm(novo.nacionalidade))) throw erro('Já existe a embarcação "' + txt_(row[iNome], 80) + '"' + (im ? ' (IMO ' + im + ')' : '') + '. Se for outro navio com o mesmo nome, informe o IMO dos dois ou bandeiras diferentes.');
      });
      var ants = alvo >= 0 ? String(vals[alvo][iAnt] || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean) : [];
      var antigoNome = alvo >= 0 ? String(vals[alvo][iNome]).trim() : '';
      if (antigoNome && norm(antigoNome) !== norm(novo.nome)) ants.push(antigoNome);   /* renomeada: o nome antigo fica guardado; as escalas passadas não mudam */
      novo.anteriores = ants.filter(function (x, i, a) { return norm(x) !== norm(novo.nome) && a.map(norm).indexOf(norm(x)) === i; }).join('; ');
    } else vals.forEach(function (row, i) { if (i !== alvo && chavePorto_(row[iNome]) === chaveNova) throw erro('Já existe ' + d.un + ' com este nome: "' + txt_(row[iNome], 80) + '".'); });
    if (ent === 'cais' && novo.bercos) {   /* o berço é filho de UM cais só: o nome não pode estar na lista de outro cais */
      var iBer = pos.indexOf('bercos'), meusB = novo.bercos.split(', ');
      vals.forEach(function (row, i) {
        if (i === alvo) return;
        String(row[iBer] == null ? '' : row[iBer]).split(/[\s,;]+/).filter(Boolean).forEach(function (x) {
          var kx = /^\d+$/.test(x) ? String(parseInt(x, 10)) : x.toUpperCase();
          if (meusB.indexOf(kx) >= 0) throw erro('O berço ' + kx + ' já pertence ao cais "' + txt_(row[iNome], 80) + '". Um berço só pode estar em um cais.');
        });
      });
    }
    if (ent === 'empresas' && novo.curto && String(novo.tipos || '').split(';').map(function (x) { return x.trim(); }).indexOf('Operador portuário') >= 0) {   /* o nome curto não pode ser igual ao nome (ou nome curto) de outro operador */
      var iCurto = pos.indexOf('curto'), mc = opChave_(novo.curto);
      vals.forEach(function (row, i) { if (i === alvo) return; if (opChave_(row[iNome]) === mc || (iCurto >= 0 && opChave_(row[iCurto]) === mc)) throw erro('O nome curto "' + novo.curto + '" já é usado por "' + txt_(row[iNome], 80) + '". Use outro.'); });
    }
    if (ent === 'produtos' && novo.ncm) {   /* um NCM pertence a um produto só */
      var iNcm = pos.indexOf('ncm'), meus = ncmPrefixos_(novo.ncm);
      vals.forEach(function (row, i) { if (i === alvo) return; var out = ncmPrefixos_(row[iNcm]); meus.forEach(function (c) { if (out.indexOf(c) >= 0) throw erro('O NCM ' + c + ' já pertence ao produto "' + txt_(row[iNome], 80).toUpperCase() + '".'); }); });
    }
    d.cols.forEach(function (c, j) { if (!c.ref) return;
      var antigo = alvo >= 0 ? String(vals[alvo][j]) : '';
      if (c.t !== 'prods') { novo[c.k] = refValor_(c, novo[c.k], antigo); return; }
      var antes = antigo.split(';').map(function (x) { return chavePorto_(x); });   /* vários produtos, separados por ; */
      novo[c.k] = String(novo[c.k]).split(';').map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) { return antes.indexOf(chavePorto_(x)) >= 0 ? x : refValor_(c, x, ''); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join('; ');
    });
    if (ent === 'berco' && alvo >= 0 && chavePorto_(vals[alvo][iNome]) !== chaveNova) throw erro('O nome de um berço não pode ser trocado: os cais e as embarcações usam o nome. Desative este e cadastre o novo.');
    if (ent === 'cais' && novo.bercos) {   /* só berços cadastrados e ativos; os que este cais já tinha continuam */
      var cadastrados = refOpcoes_({ref: 'berco'}), jaTinha = alvo >= 0 ? String(vals[alvo][pos.indexOf('bercos')]).split(/[\s,;]+/) : [];
      novo.bercos.split(', ').forEach(function (n) { if (cadastrados.indexOf(n) < 0 && jaTinha.indexOf(n) < 0) throw erro('O berço ' + n + ' não está em Cadastros > Berços (ou está inativo).'); });
    }
    if (ent === 'cais' && novo.trechos) {   /* os berços de cada trecho têm de estar na lista de berços deste cais */
      var doCais = String(novo.bercos || '').split(/[\s,;]+/).filter(Boolean);
      JSON.parse(novo.trechos).forEach(function (t) { t.b.forEach(function (n) { if (doCais.indexOf(n) < 0) throw erro('O trecho "' + t.n + '" usa o berço ' + n + ', que não está na lista de berços deste cais.'); }); });
    }
    if (ent === 'cais') { var iDef = pos.indexOf('defensas'); novo.defensas = defValidar_(novo.defensas, alvo >= 0 ? String(vals[alvo][iDef]) : ''); }
    var linha = d.cols.map(function (c, j) {
      if (c.k === 'id') return alvo >= 0 ? vals[alvo][j] : 'c' + Utilities.getUuid().slice(0, 8);
      if (c.k === 'por') return u.nome;
      if (c.k === 'em') return agora_();
      if (c.oculto) return alvo >= 0 ? vals[alvo][j] : '';
      return novo[c.k];
    });
    gravarTexto_(s, alvo >= 0 ? alvo + 2 : s.getLastRow() + 1, linha, d.cols);
    if (ent === 'duimps' && ant && novo.os && novo.os !== String(ant.os || '')) {   /* a OS é da escala: corrigiu num lote, vale para os demais da mesma embarcação e viagem */
      var iO = pos.indexOf('os'), iE = pos.indexOf('embarcacao'), iV = pos.indexOf('viagem'), esc_ = chaveEscala_(novo);
      vals.forEach(function (row, i) { if (i !== alvo && chaveEscala_({embarcacao: row[iE], viagem: row[iV]}) === esc_) s.getRange(i + 2, iO + 1).setNumberFormat('@').setValue(novo.os); });
    }
    if (ent === 'produtos') { CAT_ = null; }
    if (ent === 'portos') { CAT_P_ = null; }
    cacheLimpa_(); pregateListasLimpa_(ent);
    log_(u, (alvo >= 0 ? 'alterou' : 'cadastrou') + ' ' + d.un, '', novo.nome, '', d.rot + ': ' + d.cols.filter(function (c) { return c.t !== 'sis' && novo[c.k] !== '' && c.k !== 'nome'; }).map(function (c) { return c.r + ' ' + novo[c.k]; }).join(' · '));
  } finally { lock.releaseLock(); }
  /* só em entrada nova ou quando placa/motorista mudam: pesagem e saída não releem os cadastros de Veículos e Motoristas */
  var confere = ent === 'movimentos' && (alvo < 0 || ['placa', 'motorista', 'mot_cpf'].some(function (k) { return String(vals[alvo][pos.indexOf(k)]) !== String(novo[k]); }));
  if (confere) { try { movCadastros_(u, novo); } catch (x) { } }   /* placa e motorista novos entram em Veículos e Motoristas */
  var resp = cadLista_(u, {ent: ent});
  if (ent === 'produtos') resp.produtos = catalogo_(true);   /* a tela atualiza a lista de produtos da janela da embarcação sem recarregar */
  return resp;
}
/* Embarcação dos documentos da carga: tem de ser uma embarcação do Line-up (qualquer situação). O que o registro já tinha continua aceito. */
function embLineupValor_(v, antigo) {
  v = txt_(v, 80); if (!v) return '';
  var k = norm(v), achou = naviosLineup_().filter(function (n) { return norm(n) === k; })[0];
  if (achou) return achou;
  if (antigo && norm(antigo) === k) return v;
  throw erro('A embarcação "' + v + '" não está no Line-up. Cadastre-a primeiro no Line-up (Previstas) e tente de novo.');
}
/* ---- Cadastro do motorista conferido na autorização de entrada: CPF (dispensado para documentos de outros países), CNH e validade são obrigatórios ---- */
var MOT_CAMPOS_ = ['cpf', 'cnh', 'cnh_val', 'cat', 'rg'];
function motoristaPos_(linhas, nome, cpf) {   /* linhas = [[nome, cpf]]; com CPF dos dois lados o CPF decide; senão o nome, desde que não haja dúvida */
  var c = String(cpf || '').replace(/\D/g, ''), k = chavePorto_(nome), semCpf = -1, mesmos = [];
  for (var i = 0; i < linhas.length; i++) {
    var ci = String(linhas[i][1] || '').replace(/\D/g, '');
    if (c && ci === c) return i;
    if (chavePorto_(linhas[i][0]) !== k || (c && ci)) continue;
    mesmos.push(i); if (!ci && semCpf < 0) semCpf = i;
  }
  return c ? (mesmos.length ? mesmos[0] : -1) : semCpf >= 0 ? semCpf : mesmos.length === 1 ? mesmos[0] : -1;
}
function motoristaDados_(nome, cpf) {   /* devolve só O QUE FALTA, sem expor os dados */
  var l = cadItens_('motoristas'), i = motoristaPos_(l.map(function (m) { return [m.nome, m.cpf]; }), nome, cpf), m = l[i] || {};
  return {ok: true, achou: i >= 0, faltam: motoristaFalta_(m), vencida: cnhVencida_(m)};
}
function motoristaFalta_(m) { return MOT_CAMPOS_.filter(function (k) { return !String(m[k] || '').trim() && !(k === 'cpf' && m.origem === 'Outros Países'); }); }
function cnhVencida_(m) {
  var v = /^(\d\d)\/(\d\d)\/(\d{4})/.exec(String(m.cnh_val || ''));
  return !!v && new Date(+v[3], +v[2] - 1, +v[1], 23, 59) < new Date();
}
function cpfOk_(c) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  return [9, 10].every(function (n) { var s = 0; for (var i = 0; i < n; i++) s += c.charAt(i) * (n + 1 - i); return (s * 10) % 11 % 10 === +c.charAt(n); });
}
/* Completa (ou cria) o cadastro com o que o Pré-Gate digitou. Só preenche o que está VAZIO: nada já cadastrado é trocado. Devolve o CPF do motorista. */
function motoristaCompleta_(u, r, dados) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var d = cadDef_('motoristas'), s = cadAba_('motoristas'), n = s.getLastRow(), pos = d.cols.map(function (c) { return c.k; });
    var vals = n > 1 ? s.getRange(2, 1, n - 1, d.cols.length).getValues() : [], nome = txt_(r.motorista, 80);
    var i = motoristaPos_(vals.map(function (row) { return [row[pos.indexOf('nome')], row[pos.indexOf('cpf')]]; }), nome, r.mot_cpf);
    var atual = function (k) { return i < 0 ? '' : String(vals[i][pos.indexOf(k)] || '').trim(); }, novos = {}, fim = {};
    MOT_CAMPOS_.forEach(function (k) {
      var v = txt_(dados[k], 20);
      if (k === 'cpf' && !v) v = txt_(r.mot_cpf, 20);
      if (k === 'cnh_val') v = dataBr_(v, 'Validade da CNH');
      if (k === 'cat' && v && d.cols[pos.indexOf('cat')].o.indexOf(v) < 0) v = '';
      if (!atual(k) && v) novos[k] = v;
      fim[k] = atual(k) || v;
    });
    if (novos.cpf) {
      var cp = novos.cpf.replace(/\D/g, ''); if (!cpfOk_(cp)) throw erro('CPF do motorista inválido. Confira os números.');
      novos.cpf = fim.cpf = cp.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
      vals.forEach(function (row, j) { if (j !== i && String(row[pos.indexOf('cpf')]).replace(/\D/g, '') === cp) throw erro('Este CPF já está no cadastro de ' + row[pos.indexOf('nome')] + '.'); });
    }
    if (!fim.cpf && atual('origem') !== 'Outros Países') throw erro('Informe o CPF do motorista.');
    if (!fim.cnh) throw erro('Informe o número da CNH do motorista.');
    if (!fim.cnh_val) throw erro('Informe a validade da CNH do motorista.');
    if (i < 0) {
      var reg = {nome: nome, origem: 'Brasil', id: 'c' + Utilities.getUuid().slice(0, 8), por: u.nome, em: agora_(), ativo: 'sim'};
      MOT_CAMPOS_.forEach(function (k) { reg[k] = fim[k]; });
      gravarTexto_(s, n + 1, d.cols.map(function (c) { return reg[c.k] == null ? '' : reg[c.k]; }), d.cols);
    } else Object.keys(novos).forEach(function (k) { s.getRange(i + 2, pos.indexOf(k) + 1).setNumberFormat('@').setValue(novos[k]); });
    if (i < 0 || Object.keys(novos).length) { pregateListasLimpa_('motoristas'); log_(u, (i < 0 ? 'cadastrou' : 'completou') + ' motorista (entrada)', '', nome, '', 'Motoristas'); }
    return fim.cpf;
  } finally { lock.releaseLock(); }
}
/* Uma só base: toda entrada de veículo alimenta os cadastros de Veículos e Motoristas. Placa ou motorista que ainda não existem entram sozinhos (ativos),
   para a próxima entrada já os achar no cadastro. Quem já existe não é alterado. Roda DEPOIS de gravar a entrada e nunca a impede de ser salva. */
function movCadastros_(u, novo) {
  var placa = String(novo.placa || '').trim(), mot = txt_(novo.motorista, 80), cpf = String(novo.mot_cpf || '').replace(/\D/g, '');
  if (!placa && !mot) return;
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var obs = 'Cadastrado automaticamente na autorização de entrada nº ' + novo.nome + '.';
    var incluir = function (ent, reg) {
      var d = cadDef_(ent), s = cadAba_(ent);
      var linha = d.cols.map(function (c) {
        if (c.k === 'id') return 'c' + Utilities.getUuid().slice(0, 8);
        if (c.k === 'por') return u.nome; if (c.k === 'em') return agora_(); if (c.k === 'ativo') return 'sim';
        return reg[c.k] == null ? '' : reg[c.k];
      });
      gravarTexto_(s, s.getLastRow() + 1, linha, d.cols);
      pregateListasLimpa_(ent);
      log_(u, 'cadastrou ' + d.un + ' (automático)', '', reg.nome, '', d.rot + ': ' + reg.nome + ' · entrada nº ' + novo.nome);
    };
    if (placa) {
      var kp = chavePorto_(placa);
      if (!cadColunas_('veiculos', 'nome', 'nome').some(function (l) { return chavePorto_(l[0]) === kp; }))
        incluir('veiculos', {nome: placa, carreta: String(novo.carreta || ''), tipo: TIPOS_VEIC_.indexOf(novo.tipo_veic) >= 0 ? novo.tipo_veic : '', obs: obs});
    }
    if (mot) {
      var km = chavePorto_(mot);
      var achou = cadColunas_('motoristas', 'nome', 'cpf').some(function (l) {
        var cm = String(l[1] || '').replace(/\D/g, '');
        return cpf && cm ? cm === cpf : chavePorto_(l[0]) === km;   /* com CPF dos dois lados, o CPF decide (separa os homônimos) */
      });
      if (!achou) incluir('motoristas', {nome: mot, cpf: String(novo.mot_cpf || ''), origem: 'Brasil'});
    }
  } finally { lock.releaseLock(); }
}
/* Entrada de veículo: só o Pré-Gate (ou o administrador) edita a autorização e exclui. */
function ehPregate_(u) { return !!u.admin || (!!u.etapas && u.etapas.indexOf('pregate') >= 0 && pode_(u, 'x_aut')); }
/* Exclusão para auditoria: a linha sai de MOVIMENTOS (some do sistema e dos saldos, que são calculados sobre ela) e fica guardada em MOVIMENTOS_EXCLUIDOS. */
var ABA_MOV_EXC = 'MOVIMENTOS_EXCLUIDOS', CAB_MOTIVO_EXC = 'Motivo da exclusão';
function guardaExcluido_(u, s, linha, d, motivo) {
  var x = ss_().getSheetByName(ABA_MOV_EXC) || ss_().insertSheet(ABA_MOV_EXC), n = d.cols.length;
  /* aba criada antes do motivo: abre a 3ª coluna, para as linhas antigas não saírem do lugar */
  if (x.getLastRow() > 0 && x.getRange(1, 3).getValue() !== CAB_MOTIVO_EXC) x.insertColumnAfter(2);
  if (x.getMaxColumns() < n + 3) x.insertColumnsAfter(x.getMaxColumns(), n + 3 - x.getMaxColumns());
  x.getRange(1, 1, 1, n + 3).setValues([['Excluído em', 'Excluído por', CAB_MOTIVO_EXC].concat(d.cols.map(function (c) { return c.h; }))]); x.setFrozenRows(1);
  var r = x.getLastRow() + 1;
  if (r > x.getMaxRows()) x.insertRowsAfter(x.getMaxRows(), r - x.getMaxRows());
  s.getRange(linha, 1, 1, n).copyTo(x.getRange(r, 4, 1, n));
  x.getRange(r, 1, 1, 3).setNumberFormat('@').setValues([[agoraBr_(), u.nome, motivo]]);
}
/* número de entrada já usado por registro excluído não se repete */
function maiorExcluido_(iNome) {
  var x = ss_().getSheetByName(ABA_MOV_EXC), max = 0;
  if (x && x.getLastRow() > 1) x.getRange(2, iNome + (x.getRange(1, 3).getValue() === CAB_MOTIVO_EXC ? 4 : 3), x.getLastRow() - 1, 1).getValues().forEach(function (row) { var n = parseInt(row[0], 10); if (n > max) max = n; });
  return max;
}
function cadExcluir_(u, b) {
  if (entNorm_(b.ent) === 'movimentos') { if (!ehPregate_(u)) throw erro('Só o Pré-Gate pode excluir uma entrada de veículo.'); }
  else if (!u.admin) throw erro('Só o administrador pode excluir. Para tirar da lista sem apagar, desmarque "Cadastro ativo".');
  var ent = entNorm_(b.ent), d = cadDef_(ent); if (d.legado) throw erro('Este cadastro foi unificado em Empresas. Exclua em Cadastros > Empresas.'); if (d.semExcluir) throw erro('Produtos não são apagados (o histórico usa os nomes). Desmarque "Cadastro ativo".');
  var motivo = String(b.motivo || '').trim().slice(0, 200);
  if (ent === 'movimentos' && !motivo) throw erro('Informe o motivo da exclusão.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var s = cadAba_(ent), n = s.getLastRow(), iId = d.cols.map(function (c) { return c.k; }).indexOf('id'), iNome = iId + 1;
    var vals = n > 1 ? s.getRange(2, 1, n - 1, d.cols.length).getValues() : [], achou = -1;
    vals.forEach(function (row, i) { if (String(row[iId]) === String(b.id || '')) achou = i; });
    if (achou < 0) throw erro('Este cadastro não existe mais. Atualize a tela.');
    var nome = vals[achou][iNome];
    if (ent === 'duimps') { var nUso = cadItensBase_('movimentos').filter(function (m) { return String(m.ce) === String(nome); }).length; if (nUso) throw erro('O lote ' + nome + ' já tem ' + nUso + ' entrada(s) de veículo e não pode ser excluído. Desmarque \"Cadastro ativo\" para tirá-lo da lista.'); }
    if (ent === 'berco') cadItens_('cais').forEach(function (cais) { if (String(cais.bercos || '').split(/[\s,;]+/).indexOf(String(nome)) >= 0) throw erro('O berço ' + nome + ' está no cais \"' + cais.nome + '\". Tire-o do cais antes de excluir.'); });
    var uso = cadEmUso_(ent, nome); if (uso) throw erro('"' + nome + '" não pode ser excluído: aparece em ' + uso + '. Desmarque "Cadastro ativo" para tirá-lo das listas.');
    if (ent === 'movimentos') { guardaExcluido_(u, s, achou + 2, d, motivo); SpreadsheetApp.flush(); }   /* primeiro guarda, depois apaga */
    s.deleteRow(achou + 2); cacheLimpa_(); pregateListasLimpa_(ent);
    log_(u, 'excluiu ' + d.un, '', nome, '', d.rot);
  } finally { lock.releaseLock(); }
  return cadLista_(u, {ent: ent});
}

/* ---- Armazenagem: endereços, etiquetas e histórico. Os lotes e saldos vêm dos documentos (CAD_DUIMP) e pesagens. ---- */
var ARM_CAB_ = {ARM_GESTAO: ['Data', 'Usuário', 'Área', 'Tipo', 'Produto', 'Cliente', 'Toneladas', 'Unidades', 'Embalagem', 'Pesagem (id)', 'Observação'],
  ARM_ENDERECOS: ['Código', 'Área', 'Rua', 'Bloco', 'Nível', 'Capacidade', 'Bloqueado', 'Finalidade'],
  ARM_VOLUMES: ['Etiqueta', 'Lote (id)', 'Tipo', 'Contêiner', 'Peso (kg)', 'Endereço', 'Situação', 'Avaria'],
  ARM_MOVIMENTOS: ['Data', 'Usuário', 'Etiqueta', 'Movimento', 'Origem', 'Destino', 'Observação'],
  ARM_ROTINAS: ['Id', 'Tipo', 'Lote (id)', 'Data', 'Usuário', 'Nome', 'Quantidade', 'Vencimento', 'Observação', 'Encerrado em', 'Encerrado por', 'Motivo do encerramento']};
var ARM_TIPOS_ = ['Bloqueio', 'Amostra', 'Desdobramento', 'Entreposto'];
/* bloqueio em aberto do lote: trava a pesagem de saída, a autorização, o registro de saída e a saída da etiqueta */
function armBloqueio_(loteId) {
  if (!ss_().getSheetByName('ARM_ROTINAS')) return null;
  return armLer_('ARM_ROTINAS').filter(function (r) { return r[1] === 'Bloqueio' && r[2] === String(loteId) && !r[9]; })[0] || null;
}
function armAba_(nome) {
  var s = ss_().getSheetByName(nome);
  if (!s) { s = ss_().insertSheet(nome); s.appendRow(ARM_CAB_[nome]); s.setFrozenRows(1); }
  else s.getRange(1, 1, 1, ARM_CAB_[nome].length).setValues([ARM_CAB_[nome]]);   /* aba de versão anterior ganha o cabeçalho novo */
  return s;
}
function armLer_(nome) { var s = armAba_(nome), n = s.getLastRow(); return n > 1 ? s.getRange(2, 1, n - 1, ARM_CAB_[nome].length).getValues().map(function (r) { return r.map(String); }) : []; }
function armGravar_(nome, linha, linhas) {
  if (!linhas.length) return;
  var s = armAba_(nome), fim = linha + linhas.length - 1;
  if (fim > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), fim - s.getMaxRows());
  s.getRange(linha, 1, linhas.length, linhas[0].length).setNumberFormat('@').setValues(linhas);   /* texto puro: nada vira fórmula */
}
/* planta de cada armazém/pátio: A = área, B = marcações (JSON), C em diante = imagem em pedaços (a célula aceita até 50 mil letras) */
function armPlantas_() { return ss_().getSheetByName('ARM_PLANTAS') || ss_().insertSheet('ARM_PLANTAS'); }
function armPlantaLinhas_() { var s = armPlantas_(), n = s.getLastRow(); return n ? s.getRange(1, 1, n, 2).getValues() : []; }
function armPlanta_(u, b) {
  var area = String(b.area || '').trim().slice(0, 120); if (!area) throw erro('Informe a área.');
  var salvar = b.acao === 'arm_planta_salvar';
  if (salvar && !u.admin) throw erro('Só o administrador altera a planta.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var s = armPlantas_(), linhas = armPlantaLinhas_(), i = 0;
    while (i < linhas.length && String(linhas[i][0]) !== area) i++;
    var r = i + 1;
    if (salvar) {
      var img = String(b.img || ''), marcas = JSON.stringify(b.marcas || {});
      if (img && (!/^data:image\/jpeg;base64,/.test(img) || img.length > 900000)) throw erro('Imagem inválida ou grande demais.');
      if (marcas.length > 45000) throw erro('Marcações demais.');
      if (r > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), r - s.getMaxRows());
      if (s.getMaxColumns() < 22) s.insertColumnsAfter(s.getMaxColumns(), 22 - s.getMaxColumns());
      s.getRange(r, 1, 1, 2).setNumberFormat('@').setValues([[area, marcas]]);
      if (img) { var p = []; for (var k = 0; k < 20; k++) p.push(img.substr(k * 45000, 45000)); s.getRange(r, 3, 1, 20).setNumberFormat('@').setValues([p]); }
    }
    var achou = salvar || i < linhas.length;
    return {ok: true, img: achou ? s.getRange(r, 3, 1, 20).getValues()[0].join('') : '', marcas: achou ? JSON.parse(s.getRange(r, 2).getValue() || '{}') : {}};
  } finally { lock.releaseLock(); }
}
/* Gestor de armazéns: o saldo sai das pesagens da balança (entrada soma, saída baixa) + lançamentos manuais (ARM_GESTAO) */
function gestAreas_() {
  return cadItensBase_('areas').filter(function (a) { return /armaz|p[aá]tio|silo|tanque/i.test(a.tipo) && a.ativo !== 'nao'; })
    .map(function (a) { return {nome: a.nome, tipo: a.tipo, cap: Number(a.cap) || 0, captxt: a.captxt || ''}; });
}
function gestPesagens_() {
  return cadItensBase_('movimentos').reduce(function (out, m) {
    var op = String(m.oper || ''), kg = Number(m.liquido) || 0, entra = /→ Armazém do porto/.test(op) && !/^Armazém/.test(op), sai = /^Armazém do porto → (Fora|Embarcação)/.test(op);
    if ((entra || sai) && kg > 0 && m.teste !== 'Sim') out.push({id: String(m.id), num: String(m.nome || ''), entra: entra, kg: kg, placa: String(m.placa || ''), motorista: String(m.motorista || ''),
      produto: String(m.produto || ''), cliente: String(m.cliente || ''), area: String(m.instalacao || ''), em: String(m.pes2_em || m.em || '')});
    return out;
  }, []);
}
/* pesagens que entraram ou saíram do armazém e o conferente ainda não confirmou no mapa (a marca [mov:ID] fica no histórico) */
function armPendentes_(novos) {
  var feitos = {}, lotes = {};
  armLer_('ARM_MOVIMENTOS').concat(novos || []).forEach(function (r) { var m = /\[mov:([^\]]+)\]/.exec(String(r[6])); if (m) feitos[m[1]] = 1; });
  cadItensBase_('duimps').forEach(function (d) { lotes[d.nome] = d; });
  return cadItensBase_('movimentos').reduce(function (out, m) {
    var op = String(m.oper || ''), entra = /→ Armazém do porto/.test(op) && !/^Armazém/.test(op), sai = /^Armazém do porto → (Fora|Embarcação)/.test(op), kg = Number(m.liquido) || 0;
    if ((entra || sai) && kg > 0 && m.teste !== 'Sim' && !feitos[m.id]) {
      var d = lotes[m.ce] || {};
      out.push({id: String(m.id), num: String(m.nome || ''), entra: entra, kg: kg, lote: String(d.id || ''), ce: String(m.ce || ''), doc: String(d.di || m.di || ''), bl: String(d.bl || ''),
        placa: String(m.placa || ''), cliente: String(m.cliente || ''), produto: String(m.produto || ''), instalacao: String(m.instalacao || '')});
    }
    return out;
  }, []);
}
function armazem_(u, b) {
  var op = b.acao, T = function (v) { return String(v == null ? '' : v).trim().slice(0, 120); };
  if (op !== 'arm_lista') {
    cadPodeEditar_(u);
    if (!u.admin && u.etapas.every(function (e) { return ['pregate', 'balanca', 'portao'].indexOf(e) >= 0 || ACOES_.indexOf(e) >= 0; })) throw erro('Seu acesso é só para o movimento de veículos.');
  }
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var ends = armLer_('ARM_ENDERECOS'), vols = armLer_('ARM_VOLUMES'), movs = [], agora = agoraBr_();
    var mov = function (et, tipo, de, para, obs) { movs.push([agora, u.nome, et, tipo, de, para, obs || '']); };
    var ocupa = function (c) { return vols.filter(function (v) { return v[5] === c && v[6] !== 'Expedida'; }).length; };
    if (op === 'arm_gestao') {   /* conferência do caminhão ou lançamento manual no armazém */
      var area_ = T(b.area), id_ = T(b.id), m_ = null;
      if (!gestAreas_().some(function (a) { return a.nome === area_; })) throw erro('Escolha o armazém, pátio, silo ou tanque.');
      if (id_) {
        m_ = gestPesagens_().filter(function (x) { return x.id === id_; })[0];
        if (!m_) throw erro('Esta pesagem não foi encontrada. Atualize a tela.');
        if (armLer_('ARM_GESTAO').some(function (r) { return r[9] === id_; })) throw erro('Este caminhão já foi conferido.');
      }
      var num_ = function (v) { var x = toNum(v); return x === '' || x < 0 ? 0 : Math.round(x * 1000) / 1000; };
      var t_ = m_ ? m_.kg / 1000 : num_(b.t), un_ = num_(b.un), prod_ = T(b.produto).toUpperCase(), obs_ = T(b.obs);
      if (!prod_) throw erro('Informe o produto.');
      if (!m_ && !t_ && !un_) throw erro('Informe as toneladas ou as unidades.');
      if (!m_ && !obs_) throw erro('Informe o motivo do lançamento.');
      if (m_ && prod_ !== m_.produto.toUpperCase()) obs_ = ('Pesagem informava ' + (m_.produto || 'nenhum produto') + '. ' + obs_).trim();
      var sg_ = armAba_('ARM_GESTAO');
      armGravar_('ARM_GESTAO', sg_.getLastRow() + 1, [[agora, u.nome, area_, (m_ ? m_.entra : b.entra) ? 'E' : 'S', prod_, m_ ? m_.cliente : T(b.cliente).toUpperCase(), String(t_), String(un_), T(b.emb), id_, obs_]]);
      return armazem_(u, {acao: 'arm_lista'});
    }
    if (op === 'arm_enderecos') {
      if (!u.admin) throw erro('Só o administrador cadastra posições.');
      var area = T(b.area), int = function (v) { return parseInt(v, 10) || 0; };
      var ruas = int(b.ruas), blocos = int(b.blocos), niveis = int(b.niveis), cap = int(b.cap), uso = ['Normal', 'Avaria', 'Retido', 'Vistoria'].indexOf(b.uso) >= 0 ? b.uso : 'Normal';
      if (!area || ruas < 1 || blocos < 1 || niveis < 1 || cap < 1) throw erro('Informe ruas, blocos, níveis e capacidade.');
      if (ruas > 99 || blocos > 99 || niveis > 20 || ruas * blocos * niveis > 500) throw erro('Crie no máximo 500 posições por vez.');
      var novos = [], p2 = function (x) { return ('0' + x).slice(-2); };
      for (var r = 1; r <= ruas; r++) for (var bl = 1; bl <= blocos; bl++) for (var nv = 1; nv <= niveis; nv++) {
        var rua = 'R' + p2(r), bloco = 'B' + p2(bl), cod = [area, rua, bloco, 'N' + nv].join('-');
        if (!ends.some(function (e) { return e[0] === cod; })) novos.push([cod, area, rua, bloco, String(nv), String(cap), '', uso]);
      }
      armGravar_('ARM_ENDERECOS', ends.length + 2, novos); ends = ends.concat(novos);
    } else if (op === 'arm_bloquear') {
      ends.forEach(function (e, i) { if (e[0] === b.codigo) { e[6] = e[6] ? '' : 'sim'; armGravar_('ARM_ENDERECOS', i + 2, [e]); mov('', e[6] ? 'Bloqueio' : 'Desbloqueio', e[0], '', ''); } });
    } else if (op === 'arm_gerar') {
      var q = parseInt(b.qtd, 10) || 0;
      if (q < 1 || q > 200) throw erro('Gere de 1 a 200 etiquetas por vez.');
      if (!cadItensBase_('duimps').some(function (d) { return d.id === b.lote; })) throw erro('Escolha o lote.');
      var gerados = [];
      for (var k = 1; k <= q; k++) { var et = 'ET' + ('000000' + (vols.length + k)).slice(-7); gerados.push([et, T(b.lote), T(b.tipo), T(b.conteiner).toUpperCase(), String(Number(b.peso) || 0), '', 'Etiquetada', '']); mov(et, 'Etiquetagem', '', '', ''); }
      armGravar_('ARM_VOLUMES', vols.length + 2, gerados); vols = vols.concat(gerados);
    } else if (op === 'arm_confirmar') {
      var pm = armPendentes_().filter(function (p) { return p.id === T(b.mov); })[0];
      if (!pm) throw erro('Essa pesagem já foi confirmada ou não existe mais.');
      var cod = T(b.endereco), pos1 = ends.filter(function (e) { return e[0] === cod; })[0];
      if (!cod) throw erro('Escolha a posição.');
      if (pos1 && pos1[6]) throw erro('A posição está bloqueada.');
      var ref = 'Entrada nº ' + pm.num + ' [mov:' + pm.id + ']';
      if (pm.entra) {
        if (pos1 && ocupa(cod) >= Number(pos1[5])) throw erro('Não cabe: a posição ' + cod + ' está cheia.');
        var et1 = 'ET' + ('000000' + (vols.length + 1)).slice(-7), v1 = [et1, pm.lote, 'Volume', '', String(pm.kg), cod, 'Alocada', ''];
        armGravar_('ARM_VOLUMES', vols.length + 2, [v1]); vols.push(v1); mov(et1, 'Endereçamento', '', cod, ref);
      } else {
        var falta = pm.kg;
        vols.forEach(function (v, i) {
          if (falta <= 0 || v[1] !== pm.lote || v[5] !== cod || v[6] === 'Expedida') return;
          var tira = Math.min(falta, Number(v[4]) || 0); falta -= tira; v[4] = String((Number(v[4]) || 0) - tira);
          if (Number(v[4]) <= 0) { v[5] = ''; v[6] = 'Expedida'; }
          armGravar_('ARM_VOLUMES', i + 2, [v]); mov(v[0], 'Saída', cod, '', ref);
        });
        if (falta === pm.kg) mov('', 'Saída', cod, '', ref);
      }
    } else if (op === 'arm_mover') {
      var ids = b.ids || [], sel = vols.filter(function (v) { return ids.indexOf(v[0]) >= 0; });
      if (!sel.length || sel.some(function (v) { return v[6] === 'Expedida'; })) throw erro('Marque etiquetas que ainda não saíram.');
      if (b.op === 'expedir' && sel.some(function (v) { return armBloqueio_(v[1]); })) throw erro('Há etiqueta de lote BLOQUEADO: a saída não é permitida.');
      var dest = null;
      if (b.op === 'mover') {
        dest = ends.filter(function (e) { return e[0] === b.endereco; })[0];
        if (!dest || dest[6]) throw erro('Posição inexistente ou bloqueada.');
        if (ocupa(dest[0]) + sel.filter(function (v) { return v[5] !== dest[0]; }).length > Number(dest[5])) throw erro('Não cabe: a posição ' + dest[0] + ' tem capacidade para ' + dest[5] + '.');
      }
      if (b.op === 'avaria' && !T(b.obs)) throw erro('Descreva a avaria.');
      vols.forEach(function (v, i) {
        if (ids.indexOf(v[0]) < 0) return;
        var de = v[5];
        if (b.op === 'mover') { v[5] = dest[0]; v[6] = 'Alocada'; mov(v[0], de ? 'Transferência' : 'Endereçamento', de, dest[0]); }
        else if (b.op === 'avaria') { v[7] = T(b.obs); mov(v[0], 'Avaria', de, '', v[7]); }
        else if (b.op === 'expedir') { v[5] = ''; v[6] = 'Expedida'; mov(v[0], 'Saída', de, ''); }
        armGravar_('ARM_VOLUMES', i + 2, [v]);
      });
    }
    var rot = armLer_('ARM_ROTINAS');
    if (op === 'arm_rotina') {
      var tipo = T(b.tipo), nome = T(b.nome), obs = T(b.obs), qt = Number(b.qtd) || 0, venc = T(b.venc);
      var lt = cadItens_('duimps').filter(function (d) { return d.id === b.lote; })[0];
      if (ARM_TIPOS_.indexOf(tipo) < 0 || !lt) throw erro('Escolha a rotina e o lote.');
      if (tipo === 'Bloqueio' && !obs) throw erro('Informe o motivo do bloqueio.');
      if (tipo === 'Amostra' && (!nome || !(qt > 0))) throw erro('Informe quem retirou e a quantidade.');
      if (tipo === 'Entreposto' && (!nome || !/^\d{4}-\d\d-\d\d$/.test(venc))) throw erro('Informe o beneficiário e o vencimento do regime.');
      if (tipo === 'Desdobramento') {
        var ja = rot.reduce(function (t, r) { return r[1] === tipo && r[2] === lt.id && !r[9] ? t + Number(r[6]) : t; }, 0);
        if (!nome || !(qt > 0) || ja + qt > Number(lt.qtd) + 0.0005) throw erro('Informe o dono da parte e a quantidade. A soma das partes não pode passar de ' + lt.qtd + ' t.');
      }
      var nova = [Utilities.getUuid().slice(0, 8), tipo, lt.id, agora, u.nome, nome, String(qt || ''), venc, obs, '', '', ''];
      armGravar_('ARM_ROTINAS', rot.length + 2, [nova]); rot.push(nova); mov('', tipo, '', '', lt.nome + (nome ? ' · ' + nome : '') + (obs ? ' · ' + obs : ''));
    } else if (op === 'arm_encerrar') {
      rot.forEach(function (r, i) {
        if (r[0] !== b.id || r[9]) return;
        if (r[1] === 'Bloqueio' && !u.admin && u.etapas.indexOf('coordenador') < 0) throw erro('Só o coordenador ou o administrador desbloqueia.');
        if (!T(b.obs)) throw erro('Informe o motivo.');
        r[9] = agora; r[10] = u.nome; r[11] = T(b.obs); armGravar_('ARM_ROTINAS', i + 2, [r]); mov('', 'Encerramento de ' + r[1], '', '', r[11]);
      });
    }
    var hist = armLer_('ARM_MOVIMENTOS'); armGravar_('ARM_MOVIMENTOS', hist.length + 2, movs);
    var pend = armPendentes_(movs);
    return {ok: true, pendentes: pend, comPlanta: armPlantaLinhas_().map(function (l) { return String(l[0]); }),
      lotes: cadItens_('duimps').map(function (d) { return {id: d.id, nome: d.nome, cliente: d.cliente, produto: d.produto, ncm: d.ncm, di: d.di, navio: d.embarcacao, canal: d.canal || '', status: d.status_adu || '', saldo: Number(d.saldo_armazem) || 0, tipo_doc: d.tipo_doc || '', alerta: rot.filter(function (r) { return r[2] === d.id && !r[9] && (r[1] === 'Bloqueio' || r[1] === 'Entreposto'); }).map(function (r) { return r[1] === 'Bloqueio' ? 'BLOQUEADO: ' + r[8] : 'Entreposto até ' + r[7].split('-').reverse().join('/') + (new Date(r[7]) - new Date() < 30 * 864e5 ? ' (VENCENDO)' : ''); }).concat((d.alertas || []).map(function (a) { return a.txt; })).join(' · ')}; }),
      rotinas: rot.map(function (r) { return {id: r[0], tipo: r[1], lote: r[2], data: r[3], usuario: r[4], nome: r[5], qtd: r[6], venc: r[7], obs: r[8], fim: r[9], fimPor: r[10], fimMotivo: r[11]}; }).reverse(),
      areas: cadItensBase_('areas').filter(function (a) { return /armaz|p[aá]tio/i.test(a.tipo) && a.ativo !== 'nao'; }).map(function (a) { return {nome: a.nome}; }),
      mapa: cadItensBase_('areas').filter(function (a) { return a.geo && a.ativo !== 'nao'; }).map(function (a) { return {nome: a.nome, tipo: a.tipo, cod: a.cod, m2: a.m2, cap: a.cap, captxt: a.captxt, geo: a.geo}; }),
      gestAreas: gestAreas_(), pesagens: gestPesagens_(), gestao: armLer_('ARM_GESTAO'),
      enderecos: ends.map(function (e) { var n = ocupa(e[0]), c = Number(e[5]); return {codigo: e[0], area: e[1], rua: e[2], bloco: e[3], nivel: e[4], uso: e[7] || 'Normal', cap: c, qtd: n, status: e[6] ? 'bloqueado' : !n ? 'livre' : n < c ? 'parcial' : 'ocupado'}; }),
      volumes: vols.map(function (v) { return {codigo: v[0], lote: v[1], tipo: v[2], conteiner: v[3], peso: v[4], endereco: v[5], status: v[6], avaria: v[7]}; }),
      movs: hist.concat(movs).slice(-500).reverse()};
  } finally { lock.releaseLock(); }
}

function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.acao === 'logo') return json(logoLer_());
    if (e && e.parameter && e.parameter.acao === 'mapa_img') return json(mapaImgLer_(e.parameter.id));   /* imagem de fundo do mapa, lida só quando a versão muda */   /* logotipo do porto (imagem em texto), lido só quando muda */
    var dias = Math.min(3650, +(e && e.parameter && e.parameter.dias) || 3650), ch = cacheChave_(dias), c = cacheGet_(ch);
    if (c) return ContentService.createTextOutput(c).setMimeType(ContentService.MimeType.JSON);
    var txt = JSON.stringify(lista_(true, dias));
    cachePut_(ch, txt, 30);
    return ContentService.createTextOutput(txt).setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return json({ok: false, erro: String(err.message || err)}); }
}
function doPost(e) {
  var b; try { b = JSON.parse(e.postData.contents); } catch (x) { return json({ok: false, erro: 'Pedido inválido.'}); }
  try {
    if (b.acao === 'login') return json(login_(b));
    var u = auth_(b.token);
    switch (b.acao) {
      case 'sessao': var p = perfil_(u); p.ok = true; return json(p);
      case 'lista': return json(lista_(false, b.dias, u));
      case 'salvar': return json(salvar_(u, b.registro));
      case 'excluir': return json(excluir_(u, b));
      case 'aviso': return json(salvarAviso_(u, b));
      case 'senha': return json(alterarSenha_(u, b));
      case 'usuarios': return json(listarUsuarios_(u));
      case 'usuario_salvar': return json(salvarUsuario_(u, b));
      case 'usuario_senha': return json(senhaUsuario_(u, b));
      case 'usuario_ativo': return json(ativoUsuario_(u, b));
      case 'links_salvar': return json(salvarLinks_(u, b));
      case 'cfg_salvar': return json(cfgSalvar_(u, b));
      case 'mapa_ler': return json(mapaHistorico_(u));
      case 'mapa_salvar': return json(mapaSalvar_(u, b));
      case 'mapa_padrao': return json(mapaPadrao_(u));
      case 'produto_novo': return json(produtoNovo_(u, b));
      case 'porto_novo': return json(portoNovo_(u, b));
      case 'autorizacao_dados': return json({ok: true, dados: autorizacaoDados_(b.id)});
      case 'motorista_viagens': return json({ok: true, viagens: motoristaViagens_(b.nome, b.cpf)});
      case 'motorista_dados': return json(motoristaDados_(b.nome, b.cpf));
      case 'motorista_buscar': return json({ok: true, motoristas: motoristasBusca_(b.q)});
      case 'pregate_listas': var pl = pregateListas_(); return json({ok: true, motoristas: pl.motoristas, veiculos: pl.veiculos, cadMot: pl.cadMot});
      case 'veiculo_buscar': return json({ok: true, veiculos: veiculosBusca_(b.q)});
      case 'veiculo_ultimo': return json({ok: true, ultimo: veiculoUltimo_(b.placa)});
      case 'porto_buscar': return json({ok: true, portos: portosBusca_(b.q)});
      case 'cad_lista': return json(cadLista_(u, b));
      case 'cad_salvar': return json(cadSalvar_(u, b));
      case 'duimp_importar': return json(duimpImportar_(u, b));
      case 'importar_documentos': return json(importarDocumentos_(u, b));   /* XML SDPv2, CCT Siscomex e NF-e/CT-e: simulação e gravação (ver importarDocumentos_) */
      case 'arm_lista': case 'arm_gestao': case 'arm_enderecos': case 'arm_bloquear': case 'arm_gerar': case 'arm_mover': case 'arm_confirmar': case 'arm_rotina': case 'arm_encerrar': return json(armazem_(u, b));
      case 'arm_planta': case 'arm_planta_salvar': return json(armPlanta_(u, b));
      case 'cad_excluir': return json(cadExcluir_(u, b));
      case 'historico': return json(historico_(b));
      case 'paral_lista': return json(listarParal_(u, b));
      case 'paral_salvar': return json(salvarParal_(u, b));
      case 'paral_excluir': return json(excluirParal_(u, b));
      case 'sair': CacheService.getScriptCache().remove('tk:' + b.token); return json({ok: true});
    }
    return json({ok: false, erro: 'Ação desconhecida.'});
  } catch (err) { return json({ok: false, erro: String(err.message || err), codigo: err.codigo || ''}); }
}

/* ---------- menu "Line-up" na planilha (para quem administra) ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Line-up')
    .addItem('1. Preparar a planilha (primeira vez)', 'preparar')
    .addItem('Cadastrar ou editar usuário', 'cadastrarUsuario')
    .addItem('Redefinir a senha de um usuário', 'redefinirSenha')
    .addItem('Ativar ou desativar um usuário', 'alternarUsuario')
    .addToUi();
}
function preparar() {
  var ss = ss_(), ui = SpreadsheetApp.getUi();
  if (!ss.getSheetByName(ABA_USU)) { var u = ss.insertSheet(ABA_USU); u.appendRow(['Usuário', 'Nome', 'Cargo', 'E-mail', 'Etapas', 'Administrador', 'Ativo', 'Senha (criptografada)', 'Telefone']); u.setFrozenRows(1); }
  if (!ss.getSheetByName(ABA_LOG)) { var l = ss.insertSheet(ABA_LOG); l.appendRow(['Data/hora', 'Usuário', 'Ação', 'ID', 'Embarcação', 'Situação', 'O que mudou']); l.setFrozenRows(1); }
  abaParal_();
  abaProd_(true);   /* catálogo de produtos (lista fechada) */
  abaPortos_(true);   /* catálogo de portos (lista fechada) */
  instalarGatilho_();   /* data de atualização também para edições feitas direto na planilha */
  var d = ler_();
  var n = Object.keys(usuarios_()).length;
  ui.alert('Planilha preparada.\n\nColunas conferidas na aba ' + ABA + ' e ' + d.itens.length + ' embarcações com ID.' + (n ? '' : '\n\nAgora cadastre o primeiro usuário (será o administrador).'));
  if (!n) cadastrarUsuario(true);
}
function pergunta_(titulo, texto) {
  var ui = SpreadsheetApp.getUi(), r = ui.prompt(titulo, texto, ui.ButtonSet.OK_CANCEL);
  return r.getSelectedButton() === ui.Button.OK ? r.getResponseText().trim() : null;
}
function cadastrarUsuario(primeiro) {
  var ui = SpreadsheetApp.getUi(), s = ss_().getSheetByName(ABA_USU); if (!s) { ui.alert('Rode antes: Line-up > 1. Preparar a planilha.'); return; }
  var lg = pergunta_('Usuário', 'Login da pessoa (sem espaços, ex.: maria.souza):'); if (!lg) return;
  var all = usuarios_(), ex = all[norm(lg)];
  var nome = pergunta_('Nome', 'Nome que aparece no site e no histórico:'); if (!nome) return;
  var cargo = pergunta_('Cargo', 'Cargo (opcional):'); if (cargo === null) return;
  var etapas = primeiro ? 'todas' : pergunta_('Etapas', 'Etapas pelas quais esta pessoa é responsável, separadas por vírgula:\nprevisão, ao largo, atracação, movimentação, desatracação\n(ou escreva: todas)'); if (!etapas) return;
  var adm = primeiro ? 'sim' : (ui.alert('Administrador?', 'Esta pessoa será administradora (pode tudo, inclusive excluir embarcações)?', ui.ButtonSet.YES_NO) === ui.Button.YES ? 'sim' : 'não');
  var hash = ex ? ex.hash : '';
  if (!ex || ui.alert('Senha', 'Trocar também a senha desta pessoa?', ui.ButtonSet.YES_NO) === ui.Button.YES) {
    var senha = pergunta_('Senha provisória', 'Senha provisória (mínimo 6 caracteres). A pessoa pode trocar depois em "Minha senha" no site:'); if (!senha) return;
    if (senha.length < 6) { ui.alert('A senha precisa ter pelo menos 6 caracteres.'); return; }
    hash = novoHash_(senha);
  }
  var linha = [norm(lg), nome, cargo, ex ? ex.email : '', etapas, adm, ex ? (ex.ativo ? 'sim' : 'não') : 'sim', hash, ex ? ex.telefone : ''];
  if (ex) s.getRange(ex.r, 1, 1, 9).setValues([linha]); else s.appendRow(linha);
  ui.alert('Usuário salvo: ' + norm(lg) + '\nEtapas: ' + etapasDe_(etapas).map(function (e) { return ETAPA_NOME[e]; }).join(', '));
}
function redefinirSenha() {
  var ui = SpreadsheetApp.getUi(), lg = pergunta_('Redefinir senha', 'Login da pessoa:'); if (!lg) return;
  var u = usuarios_()[norm(lg)]; if (!u) { ui.alert('Usuário não encontrado.'); return; }
  var senha = pergunta_('Nova senha', 'Nova senha provisória (mínimo 6 caracteres):'); if (!senha) return;
  if (senha.length < 6) { ui.alert('A senha precisa ter pelo menos 6 caracteres.'); return; }
  ss_().getSheetByName(ABA_USU).getRange(u.r, 8).setValue(novoHash_(senha));
  ui.alert('Senha redefinida para ' + u.nome + '.');
}
function alternarUsuario() {
  var ui = SpreadsheetApp.getUi(), lg = pergunta_('Ativar ou desativar', 'Login da pessoa:'); if (!lg) return;
  var u = usuarios_()[norm(lg)]; if (!u) { ui.alert('Usuário não encontrado.'); return; }
  ss_().getSheetByName(ABA_USU).getRange(u.r, 7).setValue(u.ativo ? 'não' : 'sim');
  ui.alert(u.nome + (u.ativo ? ' foi DESATIVADO(A) e não consegue mais entrar.' : ' foi ATIVADO(A).'));
}

/* Cria/atualiza os cabeçalhos de todas as abas de cadastro (inclusive as colunas novas de Operadores e Agências).
   Uso: no editor do Apps Script escolha prepararCadastros e clique em Executar. Não apaga nem altera dados. */
function prepararCadastros() {
  var feitos = Object.keys(CAD_).filter(function (k) { return !CAD_[k].legado; }).map(function (k) { var s = cadAba_(k); return CAD_[k].aba + ' (' + s.getLastColumn() + ' colunas)'; });
  empresasMigrar_();   /* traz Operadores, Agências e Clientes antigos para Empresas (uma vez só) */
  Logger.log(feitos.join('\n')); return feitos.join('; ');
}
