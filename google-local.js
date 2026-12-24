'use strict';
/* Imita, no PC, os serviços do Google que o Code.gs usa. Assim o Code.gs roda sem ser reescrito. */
const crypto = require('crypto');
const FUSO = -3 * 3600000;   /* horário de Brasília/Recife (sem horário de verão) */
const p2 = n => String(n).padStart(2, '0');
const vazio = v => v === '' || v === null || v === undefined;

function criar(db, marcar) {
  const cache = criar.cache;
  class Faixa {
    constructor(s, r, c, nr, nc) { Object.assign(this, { s, r, c, nr: nr || 1, nc: nc || 1 }); }
    getValues() {
      const out = [];
      for (let i = 0; i < this.nr; i++) {
        const lin = this.s.d.linhas[this.r - 1 + i] || [], n = [];
        for (let j = 0; j < this.nc; j++) { const v = lin[this.c - 1 + j]; n.push(vazio(v) ? '' : v); }
        out.push(n);
      }
      return out;
    }
    getValue() { return this.getValues()[0][0]; }
    setValues(v) {
      const L = this.s.d.linhas;
      v.forEach((lin, i) => {
        const r = this.r - 1 + i;
        while (L.length <= r) L.push([]);
        lin.forEach((x, j) => { const c = this.c - 1 + j; while (L[r].length < c) L[r].push(''); L[r][c] = vazio(x) ? '' : x; });
      });
      marcar(); return this;
    }
    setValue(x) { return this.setValues(Array.from({ length: this.nr }, () => Array(this.nc).fill(x))); }
    clearContent() { return this.setValue(''); }
    setNumberFormat() { return this; }   /* formato visual da planilha: não se aplica aqui */
  }
  class Aba {
    constructor(d) { this.d = d; }
    getName() { return this.d.nome; }
    setName(n) { this.d.nome = n; marcar(); return this; }
    getLastRow() { const L = this.d.linhas; let i = L.length; while (i && L[i - 1].every(vazio)) i--; return i; }
    getLastColumn() { let m = 0; for (const l of this.d.linhas) { let j = l.length; while (j > m && vazio(l[j - 1])) j--; if (j > m) m = j; } return m; }
    getMaxRows() { return 1e6; }
    getMaxColumns() { return 1e3; }
    insertRowsAfter() { }
    insertColumnsAfter() { }
    setFrozenRows() { }
    setColumnWidth() { }
    getRange(r, c, nr, nc) { return new Faixa(this, r, c, nr, nc); }
    getDataRange() { return new Faixa(this, 1, 1, this.getLastRow() || 1, this.getLastColumn() || 1); }
    getRangeList() { return { setNumberFormat() { } }; }
    appendRow(a) { const r = this.getLastRow(); this.d.linhas[r] = a.map(x => vazio(x) ? '' : x); marcar(); return this; }
    deleteRow(r) { this.d.linhas.splice(r - 1, 1); marcar(); }
  }
  const planilha = {
    getSheetByName(n) { const d = db.abas.find(a => a.nome === n); return d ? new Aba(d) : null; },
    insertSheet(n) { const d = { nome: n, linhas: [] }; db.abas.push(d); marcar(); return new Aba(d); },
    getSpreadsheetTimeZone() { return 'America/Recife'; }
  };
  const vivo = k => { const x = cache.get(k); if (x && x.ate < Date.now()) { cache.delete(k); return null; } return x ? x.v : null; };
  const scriptCache = {
    get: vivo,
    put(k, v, s) { cache.set(k, { v: String(v), ate: Date.now() + (s || 600) * 1000 }); },
    remove(k) { cache.delete(k); },
    putAll(o, s) { Object.keys(o).forEach(k => this.put(k, o[k], s)); },
    getAll(ks) { const o = {}; ks.forEach(k => { const v = vivo(k); if (v !== null) o[k] = v; }); return o; }
  };
  const props = {
    getProperty: k => k in db.props ? db.props[k] : null,
    setProperty(k, v) { db.props[k] = String(v); marcar(); },
    deleteProperty(k) { delete db.props[k]; marcar(); }
  };
  const semMenu = () => { throw new Error('Função do menu da planilha: não existe no modo local.'); };
  return {
    SpreadsheetApp: { getActiveSpreadsheet: () => planilha, flush() { }, getUi: semMenu },
    CacheService: { getScriptCache: () => scriptCache },
    PropertiesService: { getScriptProperties: () => props },
    /* um único servidor, atendendo um pedido por vez: a trava do Google não é necessária */
    LockService: { getScriptLock: () => ({ waitLock() { }, tryLock: () => true, releaseLock() { } }) },
    ContentService: { MimeType: { JSON: 'application/json' }, createTextOutput: t => ({ texto: t, setMimeType() { return this; } }) },
    MailApp: { sendEmail() { throw new Error('O modo local não envia e-mail.'); }, getRemainingDailyQuota: () => 0 },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: semMenu },
    Logger: { log: m => console.log(m) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      computeHmacSha256Signature: (valor, chave) => Array.from(new Int8Array(crypto.createHmac('sha256', chave).update(valor, 'utf8').digest())),
      formatDate(data, _fuso, formato) {
        const d = new Date(data.getTime() + FUSO);
        const t = { yyyy: d.getUTCFullYear(), yy: p2(d.getUTCFullYear() % 100), MM: p2(d.getUTCMonth() + 1), dd: p2(d.getUTCDate()), HH: p2(d.getUTCHours()), mm: p2(d.getUTCMinutes()), ss: p2(d.getUTCSeconds()) };
        return formato.replace(/yyyy|yy|MM|dd|HH|mm|ss/g, k => t[k]);
      },
      parseDate(txt) {
        const m = /^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)/.exec(txt);
        if (!m) throw new Error('Data inválida: ' + txt);
        return new Date(Date.UTC(+m[3], m[2] - 1, +m[1], +m[4], +m[5]) - FUSO);
      }
    }
  };
}
criar.cache = new Map();   /* sessões de login e cache: ficam na memória */
module.exports = criar;
