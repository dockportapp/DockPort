#!/usr/bin/env python3
"""Gera data/portos.json (a lista de portos do sistema) a partir do ports.json (portos com código UN/LOCODE).
Uso:  python3 tools/gerar_portos.py caminho/ports.json data/portos.json

- O país vem das 2 primeiras letras do UN/LOCODE (o front converte para o nome em português).
- Texto entre parênteses no nome vira nome alternativo ("Alger (Algiers)" -> ALGER, com ALGIERS como alternativo).
- PT_ALIAS junta nomes em português que a equipe costuma digitar (ANTUÉRPIA, ARGEL, ST. PETERSBURG...)."""
import json, re, sys

PT_ALIAS = {
    'DZALG': ['ARGEL'], 'BEANR': ['ANTUÉRPIA'], 'RULED': ['ST. PETERSBURG', 'SÃO PETERSBURGO'], 'NLRTM': ['ROTERDÃ'],
    'DEHAM': ['HAMBURGO'], 'USNYC': ['NOVA YORK'], 'GBLON': ['LONDRES'], 'PTLIS': ['LISBOA'], 'CNSHA': ['XANGAI'],
    'UYMVD': ['MONTEVIDÉU'], 'FRLEH': ['LE HAVRE'], 'ESBCN': ['BARCELONA'], 'ESVLC': ['VALÊNCIA'], 'TRIZT': ['DERINCE'],
    'GRPIR': ['PIREU'], 'EGPSD': ['PORT SAID'], 'MAKEN': ['KENITRA'], 'ZACPT': ['CIDADE DO CABO'], 'AOLAD': ['LUANDA'],
}

def limpa(t): return re.sub(r'\s+', ' ', str(t or '')).strip()

def main(origem, destino):
    d = json.load(open(origem, encoding='utf-8-sig'))
    out = []
    for cod, v in d.items():
        bruto = limpa(v.get('name'))
        if not bruto: continue
        extras = [limpa(x) for x in re.findall(r'\(([^)]*)\)', bruto)]
        nome = limpa(re.sub(r'\s*\([^)]*\)', '', bruto)).upper()
        alias = [nome]
        for a in list(v.get('alias') or []) + [v.get('city')] + extras + PT_ALIAS.get(cod, []):
            a = limpa(re.sub(r'\s*\([^)]*\)', '', limpa(a))).upper()
            a = re.sub(r'^EX\s+', '', a)
            if a and a not in alias: alias.append(a)
        out.append([cod, nome, alias[1:]])
    out.sort(key=lambda x: x[1])
    json.dump({'meta': {'fonte': 'ports.json (UN/LOCODE)', 'total': len(out)}, 'p': out}, open(destino, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('portos:', len(out))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
