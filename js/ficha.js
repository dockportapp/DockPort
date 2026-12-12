/* Ficha "Manobras de Acostagem" para imprimir (uma por folha A4, na metade de cima), já preenchida com os dados da embarcação.
   O que ainda não foi registrado fica em branco para o coordenador preencher à mão.
   Carrega depois do edit.js e do filtros.js (usa dlg, sitKey, esc, parseDate, cargaAbrev, num, p2, agoraBR). */

function fchM(x){   /* metros: 189.98 -> "189,98"; 169 -> "169"; vazio -> "" */
  var n = Number(String(x == null ? "" : x).replace(",", "."));
  return n > 0 ? String(+n.toFixed(2)).replace(".", ",") : "";
}
function fchPes(x){ var n = Number(String(x == null ? "" : x).replace(",", ".")); return n > 0 ? Math.round(n * 3.28084) + "'" : ""; }
function fchHora(v){ var m = /(\d{1,2}):(\d{2})/.exec(String(v == null ? "" : v)); return m ? p2(+m[1]) + ":" + m[2] : ""; }   /* só se o registro tem hora; data sem hora fica em branco */
function fchData(v){ var d = parseDate(v); return d ? p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + "/" + d.getFullYear() : ""; }

/* Croqui da amarração (vista de cima): embarcação, lançantes/traveses/springs, defensas, cabeços numerados e cais.
   O bordo (Boreste/Bombordo) define para que lado fica a proa: com o lado do cais em Boreste a proa aponta para a direita,
   com Bombordo para a esquerda. Sem bordo registrado, a embarcação é desenhada sem marcar proa/popa. */
function fchCroqui(cabecos, bordo, berco){
  var vistos = {}, nums = (String(cabecos || "").match(/\d+/g) || []).map(function(x){ return parseInt(x, 10); }).filter(function(x){ if(x < 1 || vistos[x]) return false; vistos[x] = 1; return true; })
    .sort(function(a, b){ return a - b; }).slice(0, 12).map(String);
  var n = Math.max(4, nums.length), i, W = 400, H = 144;
  var bb = String(bordo || "").toLowerCase();
  var cn = berco && typeof caisNomeDe === "function" ? caisNomeDe(berco) : "";   /* nome do cais (pai) a que o berço pertence, se cadastrado */
  var flip = bb.indexOf("bomb") === 0, sabe = flip || bb.indexOf("bore") === 0;
  function X(x){ return flip ? W - x : x; }
  var YQ = 102, YF = 86, YC = 112;                      /* borda do cais, costado da embarcação (lado do cais), centro dos cabeços */
  var cx = [], fx = [];
  for(i = 0; i < n; i++) fx.push(X(96 + i * (190 / (n - 1))));
  fx.sort(function(a, b){ return a - b; });             /* da esquerda para a direita, na mesma ordem dos cabeços (também com a embarcação espelhada) */
  for(i = 0; i < n; i++) cx.push(fx[i] + (i / (n - 1) * 2 - 1) * 38);   /* pontas abertas (lançantes), meio reto (traveses) */
  var navy = "#1B3A6B", rot = 'font-family="Arial,Helvetica,sans-serif"', g = "";
  g += '<defs>' +
    '<linearGradient id="fcAgua" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6FAFE"/><stop offset="1" stop-color="#D9E8F5"/></linearGradient>' +
    '<linearGradient id="fcCasco" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#D3DCE8"/></linearGradient>' +
    '<linearGradient id="fcCais" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9ECF0"/><stop offset="1" stop-color="#CDD4DC"/></linearGradient>' +
    '<pattern id="fcHat" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#B5BFCB" stroke-width=".6"/></pattern>' +
    '</defs>';
  /* água, com ondas discretas longe dos textos */
  g += '<rect x="0" y="0" width="' + W + '" height="' + YQ + '" fill="url(#fcAgua)"/>';
  var ondas = [[150, 14], [226, 20], [330, 12], [20, 62], [372, 66], [18, 92], [196, 95], [350, 94]];
  for(i = 0; i < ondas.length; i++)
    g += '<path d="M' + ondas[i][0] + ' ' + ondas[i][1] + ' q4 -3 8 0 t8 0 t8 0" fill="none" stroke="#B4CDE4" stroke-width=".8" stroke-linecap="round"/>';
  /* cais: concreto hachurado, friso azul e defensas de borracha */
  g += '<rect x="0" y="' + YQ + '" width="' + W + '" height="' + (H - YQ) + '" fill="url(#fcCais)"/><rect x="0" y="' + YQ + '" width="' + W + '" height="' + (H - YQ) + '" fill="url(#fcHat)" opacity=".55"/>' +
       '<rect x="0" y="' + (YQ - 1) + '" width="' + W + '" height="3.2" fill="' + navy + '"/>';
  for(i = 0; i < 9; i++){
    var dx = 20 + i * 44;
    g += '<rect x="' + dx + '" y="' + (YQ - 6.5) + '" width="12" height="5.6" rx="1.8" fill="#2B3748"/><rect x="' + (dx + 1.8) + '" y="' + (YQ - 5.3) + '" width="8.4" height="1.3" rx=".65" fill="#6C7A8C"/>';
  }
  /* embarcação: desenhada com a proa à direita e depois escalada/espelhada conforme o bordo */
  var s = '';
  s += '<path d="M74 42 H262 C300 42 328 56 350 72 C328 88 300 102 262 102 H74 Q62 102 62 90 V54 Q62 42 74 42 Z" fill="url(#fcCasco)" stroke="' + navy + '" stroke-width="1.8" stroke-linejoin="round"/>';
  s += '<path d="M80 48.5 H260 C294 48.5 318 60 336 72 C318 84 294 95.5 260 95.5 H80 Q70 95.5 70 89 V55 Q70 48.5 80 48.5 Z" fill="none" stroke="#8FA3BA" stroke-width=".8"/>';
  s += '<rect x="86" y="50.5" width="40" height="43" rx="3" fill="#EDF1F6" stroke="' + navy + '" stroke-width="1.1"/>' +
       '<rect x="92" y="56" width="28" height="32" rx="2" fill="#fff" stroke="' + navy + '" stroke-width="1"/>' +
       '<path d="M96 62 H116 M96 67 H116 M96 72 H116" stroke="#9DB0C6" stroke-width=".8"/>' +
       '<circle cx="106" cy="80" r="4.6" fill="#fff" stroke="' + navy + '" stroke-width="1"/><circle cx="106" cy="80" r="1.8" fill="' + navy + '"/>';
  for(i = 0; i < 4; i++){
    var hx = 140 + i * 29;
    s += '<rect x="' + hx + '" y="56" width="23" height="32" rx="1.8" fill="#fff" stroke="#5C7595" stroke-width="1"/>' +
         '<path d="M' + (hx + 7.7) + ' 56 V88 M' + (hx + 15.3) + ' 56 V88" stroke="#B3C0CF" stroke-width=".7"/>' +
         '<rect x="' + (hx + 1.6) + '" y="57.6" width="19.8" height="28.8" rx="1" fill="none" stroke="#C8D2DE" stroke-width=".6"/>';
  }
  for(i = 0; i < 3; i++) s += '<circle cx="' + (166.2 + i * 29) + '" cy="91.6" r="1.9" fill="#fff" stroke="' + navy + '" stroke-width=".9"/>';
  s += '<circle cx="296" cy="66" r="3.6" fill="#fff" stroke="' + navy + '" stroke-width="1"/><circle cx="296" cy="66" r="1.2" fill="' + navy + '"/>' +
       '<circle cx="296" cy="78" r="3.6" fill="#fff" stroke="' + navy + '" stroke-width="1"/><circle cx="296" cy="78" r="1.2" fill="' + navy + '"/>' +
       '<path d="M306 72 H330" stroke="#9DB0C6" stroke-width=".8" stroke-dasharray="2 2"/>';
  /* escala 0,9 e centro da embarcação em x=200, linha d'água central em y=59 */
  var tf = 'translate(14.6 -5.8) scale(.9)';
  g += '<g transform="' + (flip ? 'translate(' + W + ' 0) scale(-1 1) ' : '') + tf + '">' + s + '</g>';
  /* amarras: lançantes e traveses (cheias), springs (tracejadas) */
  var L = '';
  for(i = 0; i < n; i++)
    L += '<line x1="' + fx[i].toFixed(1) + '" y1="' + YF + '" x2="' + cx[i].toFixed(1) + '" y2="' + (YC - 1) + '" stroke="' + navy + '" stroke-width="1.2" stroke-linecap="round"/>';
  if(n >= 4){
    L += '<line x1="' + fx[1].toFixed(1) + '" y1="' + YF + '" x2="' + cx[2].toFixed(1) + '" y2="' + (YC - 1) + '" stroke="#4F6F99" stroke-width="1.05" stroke-dasharray="3.4 2.4" stroke-linecap="round"/>' +
         '<line x1="' + fx[n - 2].toFixed(1) + '" y1="' + YF + '" x2="' + cx[n - 3].toFixed(1) + '" y2="' + (YC - 1) + '" stroke="#4F6F99" stroke-width="1.05" stroke-dasharray="3.4 2.4" stroke-linecap="round"/>';
  }
  for(i = 0; i < n; i++) L += '<rect x="' + (fx[i] - 2.3).toFixed(1) + '" y="' + (YF - 2.3) + '" width="4.6" height="4.6" rx="1.1" fill="#fff" stroke="' + navy + '" stroke-width="1.1"/>';
  g += L;
  /* cabeços numerados (caixinha tracejada em branco quando o número ainda não foi registrado) */
  for(i = 0; i < n; i++){
    var x = cx[i].toFixed(1);
    g += '<circle cx="' + x + '" cy="' + YC + '" r="5.8" fill="#fff" stroke="' + navy + '" stroke-width="1.7"/>' +
         '<circle cx="' + x + '" cy="' + YC + '" r="2.3" fill="' + navy + '"/>' +
         '<rect x="' + (cx[i] - 10.5).toFixed(1) + '" y="123" width="21" height="11" rx="2.8" fill="#fff" stroke="' + (nums[i] ? navy : "#8FA3BA") + '" stroke-width="' + (nums[i] ? 1.1 : .8) + '"' + (nums[i] ? '' : ' stroke-dasharray="2 1.6"') + '/>' +
         (nums[i] ? '<text x="' + x + '" y="131.2" text-anchor="middle" ' + rot + ' font-size="9.4" font-weight="700" fill="#0b2a5b">' + esc(nums[i]) + '</text>' : '');
  }
  /* rótulos: proa/popa só quando o bordo é conhecido; o lado do cais vai na faixa do cais */
  if(sabe){
    g += '<text x="' + X(100).toFixed(1) + '" y="26" text-anchor="middle" ' + rot + ' font-size="7.2" font-weight="700" letter-spacing="1.8" fill="' + navy + '">POPA</text>' +
         '<text x="' + X(290).toFixed(1) + '" y="26" text-anchor="middle" ' + rot + ' font-size="7.2" font-weight="700" letter-spacing="1.8" fill="' + navy + '">PROA</text>' +
         '<path d="M' + X(311).toFixed(1) + ' 22.8 l' + (flip ? '-' : '') + '8 -3.6 v7.2 z" fill="' + navy + '"/>';
  }
  g += '<text x="8" y="141" ' + rot + ' font-size="6.2" font-weight="700" letter-spacing="1.5" fill="#51657E">CAIS' + (cn ? ' ' + esc(cn.toUpperCase()) : '') + (berco ? ' · BERÇO ' + esc(String(berco).toUpperCase()) : '') + (sabe ? ' · ' + (flip ? 'BOMBORDO' : 'BORESTE') + ' AO CAIS' : '') + '</text>';
  g += '<text x="392" y="141" text-anchor="end" ' + rot + ' font-size="5.6" font-weight="700" letter-spacing="1" fill="#51657E">CABEÇOS</text>';
  g += '<g ' + rot + ' font-size="5.8" fill="#51657E" font-weight="700" letter-spacing=".5">' +
       '<line x1="8" y1="11" x2="26" y2="11" stroke="' + navy + '" stroke-width="1.2"/><text x="31" y="13">LANÇANTES / TRAVESES</text>' +
       '<line x1="8" y1="21" x2="26" y2="21" stroke="#4F6F99" stroke-width="1.05" stroke-dasharray="3.4 2.4"/><text x="31" y="23">SPRINGS</text></g>';
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" aria-label="Croqui da amarração" preserveAspectRatio="xMidYMid meet">' + g + '</svg>';
}

function fchHtml(r, tipo, sit){
  var des = tipo === "desatracacao", p = des ? "d_" : "";
  /* cada ficha é um documento: a de atracação usa a data e hora da ATRACAÇÃO; a de desatracação, a da DESATRACAÇÃO (saída) */
  var fonte = des ? r.saida : ((sit === "atracados" || sit === "desatracados") ? (r.chegada || r.previsao_atracacao) : (r.previsao_atracacao || r.chegada));
  var data = fchData(fonte), hora = fchHora(fonte);
  var carga = r.carga ? cargaParse(r.carga).map(function(x){ return cargaRotulos(x).join(" + "); }).join(" / ") : (r.operacao || "");   /* só os nomes dos produtos, sem quantidades */
  /* a ficha de desatracação traz os mesmos dados da atracação (bordo, cabeços, prático, rebocadores) quando a saída ainda não tem os seus */
  function dv(k){ var x = r[p + k]; return (x == null || String(x).trim() === "") && des && /^(bordo|cabecos|pratico|rebocadores)$/.test(k) ? r[k] : x; }
  var cal = {proa: r[p + "calado_proa"], popa: r[p + "calado_popa"], max: r.calado};
  function f(rot, val, un, st){ return '<div class="fch-f"' + (st ? ' style="' + st + '"' : '') + '><span class="fch-l">' + rot + '</span><span class="fch-v">' + esc(val || "") + (val && un ? '<em>' + un + '</em>' : '') + '</span></div>'; }
  function row(cols, html){ return '<div class="fch-r" style="grid-template-columns:' + cols + '">' + html + '</div>'; }
  function cl(rot, v){ return '<div class="fch-c"><span class="fch-cl">' + rot + '</span><span class="fch-cv">' + esc(fchM(v)) + (fchM(v) ? '<em>m</em>' : '') + '</span><span class="fch-cv fch-cs">' + esc(fchPes(v)) + (fchPes(v) ? '<em>pés</em>' : '') + '</span></div>'; }
  var logo = '<div class="fch-logo"><img src="'+(PORTO.logo || "assets/logo/logo.png")+'" alt=""><span>DOCKPORT</span></div>';
  return '<section class="fch">' +
    '<div class="fch-h">' + logo + '<div class="fch-ht"><h1>MANOBRAS DE ACOSTAGEM</h1><p>Ficha de ' + (des ? 'desatracação' : 'atracação') + ' · Coordenação de Operações</p></div>' +
      '<div class="fch-bd ' + (des ? 'fch-bd-d' : '') + '"><small>MANOBRA</small><b>' + (des ? 'DESATRACAÇÃO' : 'ATRACAÇÃO') + '</b></div></div>' +
    row("1fr 23mm 20mm 27mm", f("Embarcação", r.navio) + f("Comp.", fchM(r.comprimento), "m") + f("Berço", r.cais) + f("Data", data)) +
    row("1fr 1fr", f("Produto", carga) + f("Agência responsável", r.agencia)) +
    row("1fr 1fr 1fr 1fr", f("Prático a bordo", r[p + "hora_pratico"], "h") + f(des ? "Largada do último cabo" : "Amarração", r[p + "hora_amarracao"], "h") + f("Início da manobra", r[p + "inicio_manobra"], "h") + f("Término da manobra", r[p + "termino_manobra"], "h")) +
    row("0.8fr 0.8fr 1fr 1.7fr", f(des ? "Bordo de desatracação" : "Bordo de atracação", dv("bordo")) + f(des ? "Hora da desatracação" : "Hora da atracação", hora, "h") + f("Prático", dv("pratico")) + f("Rebocadores", dv("rebocadores"))) +
    '<div class="fch-m"><div class="fch-box fch-cq"><div class="fch-t">CROQUI DE AMARRAÇÃO</div>' + fchCroqui(dv("cabecos"), dv("bordo"), r.cais) + '</div>' +
      '<div class="fch-box fch-cal"><div class="fch-t">CALADOS</div>' + cl("Proa", cal.proa) + cl("Popa", cal.popa) + cl("Máx.", cal.max) + '</div></div>' +
    '<div class="fch-r fch-ro" style="grid-template-columns:1fr">' + f("Observações", r.observacoes) + '</div>' +
    '<div class="fch-s"><div class="fch-sg"><i></i><span>ACOSTAGEM</span></div><div class="fch-sg"><i></i><span>COORDENADOR DE OPERAÇÕES</span></div>' +
      '<div class="fch-cb"><span class="fch-cbl">CBO · CARIMBO</span><span class="fch-cbv">' + esc(r.cbo || "") + '</span></div></div>' +
    '<div class="fch-ft"><span>Line-up '+PORTO.nome+'</span><span>Impresso em ' + agoraBR() + '</span></div>' +
  '</section>';
}

function fichaImprimir(s, tipo){
  var h = fchHtml(s.rec, tipo, sitKey(s));
  var pa = document.getElementById("print-area");
  pa.innerHTML = '<div class="fch-sheet">' + h + '</div>';
  var st = document.createElement("style"); st.id = "print-page"; st.textContent = "@page{size:A4 portrait;margin:0}"; document.head.appendChild(st);
  document.body.classList.add("printing", "printing-ficha");
  function fim(){ window.removeEventListener("afterprint", fim); document.body.classList.remove("printing", "printing-ficha"); pa.innerHTML = ""; if(st.parentNode) st.parentNode.removeChild(st); }
  window.addEventListener("afterprint", fim);
  var img = pa.querySelector("img"), go = function(){ setTimeout(function(){ window.print(); }, 60); };
  if(img && !img.complete){ var t = setTimeout(go, 1200); img.onload = img.onerror = function(){ clearTimeout(t); go(); }; } else go();
}

/* Abre direto a impressão da ficha (atracação ou desatracação), sem janela de confirmação */
function abrirFicha(s, tipo){
  fichaImprimir(s, tipo === "desatracacao" ? "desatracacao" : "atracacao");
}
