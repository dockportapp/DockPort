# DockPort — Line-up de embarcações (Porto A e Porto B)

Sistema de acompanhamento de movimentação de embarcações. Dados e identidade 100% fictícios.

## Como funciona com dois portos
- **Cada porto tem a sua planilha e o seu Apps Script.** Usuários, senhas, embarcações e cadastros de um porto não aparecem no outro.
- O site é um só. A tela de login pede o **porto** (lista), o **usuário** e a **senha**. Link direto: `?porto=a` ou `?porto=b`.
- A tela de login não tem atalho para o line-up. O line-up público só abre por link direto: `?porto=b&publico=1`.
- O servidor devolve o porto a que pertence (`PORTO_ID` em `Code.gs`) e o site recusa o login se não for o porto escolhido. Isso evita gravar no banco errado se alguém colar a URL trocada.

## Instalar o Porto A
1. Planilha: `bd_dockport_porto_A.xlsx` (já configurada).
2. Em `js/portos-config.js`, o bloco `a` já tem `sheetId` e `api`.
3. No Apps Script: `Code.gs` com `var PORTO_ID = 'A';`.

## Instalar o Porto B
1. Importe `bd_dockport_porto_B.xlsx` no Google Planilhas (conta DockPort).
2. Extensões > Apps Script: cole `apps-script/Code.gs`, troque a primeira linha para `var PORTO_ID = 'B';` e implante como aplicativo da web.
3. Em `js/portos-config.js`, no bloco `b`: preencha `sheetId`, `api` (URL `/exec`), endereço, telefone, setor, e-mail e a lista de `bercos`.
4. Publique o site. Troque as senhas iniciais no primeiro acesso (Sobre > Minha senha).

> O desenho do cais (`mapa: true`) existe só para o Porto A. No Porto B o mapa fica oculto até haver um desenho próprio e as medidas em `js/mapa.js`.

## Usuários iniciais
- Porto A: usuários cadastrados na aba USUARIOS da planilha (os de demonstração estão desativados).
- Porto B: `admin.b`, `operador.b`, `gerente.b` — senhas iniciais entregues separadamente (troque!).

Para criar mais usuários: entre como administrador > Sobre > Usuários.

## Configurações do porto (administrador)
Menu lateral > **Configurações**. O administrador de cada porto altera, sem mexer em código: nome, logotipo, endereço, telefone, e-mail, setor, coordenador responsável e se o line-up público está liberado. Os berços não ficam aqui: nomes, comprimentos e posições vêm do **Mapa do cais**.
- Os dados ficam na aba **CONFIG** da planilha do porto (criada no primeiro salvamento). Sem a aba, o site usa os valores de `js/portos-config.js`.
- O logotipo é reduzido no navegador (até 320 px) e guardado na própria aba CONFIG (linhas `logo_0`, `logo_1`...), sem Google Drive.
- `api` e `sheetId` continuam em `js/portos-config.js`: o site precisa deles para achar a planilha de cada porto.
- Cada alteração fica registrada na aba LOG.

## Mapa do cais (administrador)
Menu lateral > **Mapa do cais**. O administrador monta o mapa do porto sem mexer em código:
1. **Imagem de fundo** (satélite, planta ou desenho; reduzida no navegador) ou **sem imagem**, só com a linha do cais.
2. **Linha do cais**: clicar ao longo da borda, no sentido da numeração dos berços, e dizer de que lado fica a água.
3. **Escala** (opcional): clicar em dois pontos de distância conhecida. Serve para conferir se o desenho bate com os comprimentos dos berços.
4. **Berços**: nome (número ou 00-TA) e comprimento em metros; arrastar os losangos para acertar onde cada berço começa e termina.
5. **Conferir com uma embarcação** de X metros no berço selecionado.
- O desenho fica na aba **MAPA** da planilha (com as 5 últimas versões) e a imagem na aba **MAPA_IMG**. Sem desenho salvo, vale o de fábrica de `js/mapa.js` (hoje só o do Porto A).
- Os berços do desenho passam a ser os berços válidos do porto (campo Cais das embarcações).
- Cabeços e defensas continuam em Cadastros > Berços (a posição em metros vem na etapa 2B).
