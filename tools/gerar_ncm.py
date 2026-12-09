#!/usr/bin/env python3
"""Gera data/ncm.json (compacto) a partir do JSON da Receita Federal (Tabela_NCM_Vigente_AAAAMMDD.json).
Uso:  python3 tools/gerar_ncm.py caminho/Tabela_NCM_Vigente_20261206.json data/ncm.json

Fica só com os códigos finais de 8 dígitos. No original, itens como "Anidro" ou "Outros" só fazem sentido com o texto de cima,
então cada item guarda o caminho dele (do pai para o filho) e o título da posição (4 dígitos) fica uma vez só, em "pos".
O pai de um código é o maior código anterior que é o começo dele (ex.: 2836.20.10 -> 2836.20 -> 2836)."""
import json, re, sys, html

def limpa(t):
    t = html.unescape(re.sub(r'<[^>]+>', '', str(t)))
    t = re.sub(r'^[\s\-–]+', '', t)                      # tira os traços de nível ("-- Outros" -> "Outros")
    return re.sub(r'\s+', ' ', t).strip().rstrip(':;.').strip()

def main(origem, destino):
    d = json.load(open(origem, encoding='utf-8-sig'))
    texto = {}                                             # dígitos -> texto limpo
    ordem = []
    for n in d['Nomenclaturas']:
        dig = re.sub(r'\D', '', n['Codigo'])
        if len(dig) < 4: continue                          # capítulos não entram
        texto[dig] = limpa(n['Descricao']); ordem.append(dig)
    pos = {k: v for k, v in texto.items() if len(k) == 4}
    itens = []
    for dig in ordem:
        if len(dig) != 8: continue
        cadeia, p = [texto[dig]], dig
        while True:
            p = next((dig[:i] for i in range(len(p) - 1, 3, -1) if dig[:i] in texto), None)
            if not p or len(p) <= 4: break
            cadeia.append(texto[p])
        cadeia.reverse()
        ded = [c for i, c in enumerate(cadeia) if c and (i == 0 or c != cadeia[i - 1])]
        itens.append([dig, ' › '.join(ded)])
    meta = {'vigencia': d.get('Data_Ultima_Atualizacao_NCM', ''), 'ato': d.get('Ato', ''), 'total': len(itens)}
    json.dump({'meta': meta, 'pos': pos, 'ncm': itens}, open(destino, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(meta)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
