/* NCM (Receita Federal): busca por nome ou por código.
   data/ncm.json (gerado por tools/gerar_ncm.py) só é baixado quando alguém usa o campo de NCM: 1,5 MB na origem, uns 230 KB no ar.
   Cada item guarda o caminho dele (ex.: "Carbonato dissódico › Anidro") e o título da posição de 4 dígitos fica uma vez só. */
var NCM = (function(){
  var J = null, IDX = null, POR = {}, PEND = null, ARQ = "data/ncm.json?v=20261206c";
  function sem(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function dig(c){ return String(c == null ? "" : c).replace(/\D/g, ""); }
  function fmt(c){ c = dig(c); return c.length === 8 ? c.slice(0, 4) + "." + c.slice(4, 6) + "." + c.slice(6) : c; }
  function montar(j){
    J = j; POR = {};
    IDX = j.ncm.map(function(x){ var pos = j.pos[x[0].slice(0, 4)] || ""; var o = {c:x[0], t:x[1], p:pos, kt:sem(x[1]), kp:sem(pos)}; POR[x[0]] = o; return o; });
  }
  function carregar(){
    if(IDX) return Promise.resolve();
    if(PEND) return PEND;
    PEND = fetch(ARQ).then(function(r){ if(!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(montar).catch(function(e){ PEND = null; throw e; });
    return PEND;
  }
  function item(c){ return POR[dig(c)] || null; }
  function rotulo(it){ var s = it.t.split(" › ").slice(-2).join(" › "); return s.length > 140 ? s.slice(0, 137) + "…" : s; }
  function posicao(it){ var s = it.p || ""; return s.length > 110 ? s.slice(0, 107) + "…" : s; }
  /* prefixos: ["283620", "7208"] (só dígitos) -> os itens desses grupos vêm primeiro (ou, sem texto, são a própria lista).
     mapa: {PRODUTO: [prefixos]} -> o que é de produto do porto sobe na lista, e escrever o nome do produto (ex.: barrilha) já mostra os NCM dele. */
  function buscar(txt, o){
    o = o || {}; var max = o.max || 30, pref = (o.prefixos || []).map(dig).filter(Boolean), mapa = o.mapa || null, q = String(txt || "").trim(), r = [];
    function dosProd(it){ return pref.some(function(p){ return it.c.indexOf(p) === 0; }); }
    if(!q){ r = pref.length ? IDX.filter(dosProd) : []; }
    else if(/^[\d.\-\s]+$/.test(q) && dig(q).length >= 2){ var d = dig(q); r = IDX.filter(function(it){ return it.c.indexOf(d) === 0; }); }
    else {
      var tk = sem(q).split(/\s+/).filter(Boolean), nomes = [], vis = {};
      if(mapa && sem(q).length >= 3) Object.keys(mapa).forEach(function(n){ if(sem(n).indexOf(sem(q)) === 0) nomes = nomes.concat(mapa[n] || []); });
      nomes = nomes.map(dig).filter(Boolean);
      if(nomes.length) IDX.forEach(function(it){ if(nomes.some(function(p){ return it.c.indexOf(p) === 0; })){ r.push(it); vis[it.c] = 1; } });
      var achados = IDX.map(function(it){
        var sc = 0;
        for(var i = 0; i < tk.length; i++){ var k = tk[i]; if(it.kt.indexOf(k) >= 0) sc += 2; else if(it.kp.indexOf(k) >= 0) sc += 1; else return null; if(it.kp.indexOf(k) === 0 || it.kt.indexOf(k) === 0) sc += 2; }
        return {it:it, sc:sc + (dosProd(it) ? 3 : 0) + (mapa && produtoDe(it.c, mapa) ? 4 : 0)};
      }).filter(Boolean).sort(function(a, b){ return b.sc - a.sc || (a.it.c < b.it.c ? -1 : 1); }).map(function(x){ return x.it; });
      achados.forEach(function(it){ if(!vis[it.c]) r.push(it); });
    }
    return {itens:r.slice(0, max), total:r.length};
  }
  /* produto do catálogo a que um NCM pertence: vale o prefixo mais comprido. mapa = {"AÇÚCAR": ["1701"], ...} */
  function produtoDe(c, mapa){
    c = dig(c); var melhor = "", tam = 0;
    Object.keys(mapa || {}).forEach(function(nome){ (mapa[nome] || []).forEach(function(p){ p = dig(p); if(p && c.indexOf(p) === 0 && p.length > tam){ melhor = nome; tam = p.length; } }); });
    return melhor;
  }
  /* nome curto para cadastrar um produto novo a partir de um NCM: o último nível que diga alguma coisa, só com letras permitidas */
  function sugestaoNome(it){
    if(!it) return "";
    var partes = (it.p ? [it.p] : []).concat(it.t.split(" › ")).reverse(), generico = /^(outros?|outras?|demais|anidro|anidra|em gr[aã]o|inteiro ou partido|de outros?)$/i, nome = "";
    for(var i = 0; i < partes.length; i++){ if(!generico.test(sem(partes[i]).trim()) && sem(partes[i]).trim()){ nome = partes[i]; break; } }
    nome = String(nome).replace(/\([^)]*\)/g, " ").split(/[;,:]/)[0].toUpperCase().replace(/[^A-ZÀ-ÖØ-Þ0-9 .\-]/g, " ").replace(/\s+/g, " ").trim();
    nome = nome.replace(/\s(E|OU)\s.*$/, "").replace(/^(OUTROS?|OUTRAS?|DEMAIS)\s+/, "").trim();
    if(nome.length > 40){ nome = nome.slice(0, 40); nome = nome.slice(0, Math.max(nome.lastIndexOf(" "), 10)).trim(); }
    return nome;
  }
  return {carregar:carregar, pronto:function(){ return !!IDX; }, carregarDe:montar, buscar:buscar, item:item, fmt:fmt, dig:dig, rotulo:rotulo, posicao:posicao, produtoDe:produtoDe, sugestaoNome:sugestaoNome, meta:function(){ return J && J.meta; }};
})();
