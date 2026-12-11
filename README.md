# DockPort — Line-up de embarcações (Porto A e Porto B)

Sistema de acompanhamento de movimentação de embarcações. Dados e identidade 100% fictícios.

## Como funciona com dois portos
- **Cada porto tem a sua planilha e o seu Apps Script.** Usuários, senhas, embarcações e cadastros de um porto não aparecem no outro.
- O site é um só. A tela de login pede o **porto** (lista), o **usuário** e a **senha**. Link direto: `?porto=recife` ou `?porto=porto-b` (o nome que aparece no endereço é o `slug` de cada porto em `js/portos-config.js`; os links antigos `?porto=a` e `?porto=b` continuam funcionando e o endereço é corrigido sozinho).
- A tela de login tem um link direto para o line-up público do porto selecionado (`?porto=porto-b&publico=1`); ele muda junto com a lista de portos.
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

## Endereço (link) de cada porto
- Cada porto tem um **`slug`** em `js/portos-config.js` (ex.: `recife`) que aparece no link: `https://dockportapp.github.io/DockPort/?porto=recife`.
- O `slug` é fixo e **não acompanha o nome** do porto em Configurações: o administrador pode renomear o porto à vontade sem quebrar links já divulgados.
- Use só letras minúsculas, números, `-` e `_`. Para um porto novo, escolha o `slug` ao cadastrá-lo e não o altere depois.
- O `id` (`a`, `b`...) continua sendo o código interno (dados do aparelho, planilha); ele não aparece mais no endereço.

## Logo de cada porto
- Cada porto tem um logo padrão em `js/portos-config.js` (`logoPadrao`): Porto A usa `assets/logo/logo.png`; Porto B usa `assets/logo/logo-b.png`. Um porto novo ganha o seu arquivo e a sua linha `logoPadrao`.
- A tela de login mostra no topo, centralizado, o logo vertical do DockPort (`assets/logo/DockPort_vertical.png`, nome do arquivo com maiúsculas exatamente assim).
- O logo vale no cabeçalho, no menu do sistema, na ficha de manobra e na **tela de login**, que mostra o logo e o nome do porto selecionado (só o logo; ao trocar a lista de portos, o logo e o link do line-up mudam na hora).
- O logotipo enviado pelo administrador em Configurações continua passando na frente do padrão; "Usar o logotipo padrão" volta ao logo do próprio porto.
- O porto aberto fica sempre escrito no endereço (`?porto=recife`). O cadeado do line-up abre o login já no mesmo porto.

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

## Mapa do porto (administrador)
Menu lateral > Cadastros > **Mapa do porto**. O administrador monta o mapa do porto sem mexer em código.
- **Berço** é onde a embarcação fica (berço, cabeços e defensas). **Cais** é a operação em terra (operador portuário, equipamentos, carga e descarga) e continua em Cadastros > Áreas.
- Um porto pode ter **vários mapas** (por exemplo, uma margem cada), com abas na página. Cada mapa tem imagem de fundo (ou nenhuma) e escala própria.
- Cada mapa tem uma ou mais **linhas de atracação**: a borda do cais onde os berços ficam em sequência. Cada linha tem o lado da água e a **numeração dos cabeços** (contínua na linha, ou recomeçando em cada berço).
- **Berços:** nome livre (letras, números, ponto e hífen, sem espaço: 5, T-37, 00-TA), único no porto todo, com o comprimento em metros. Arraste os losangos no mapa para acertar onde cada um começa e termina.
- **Escala** (opcional): clique em dois pontos de distância conhecida. O editor avisa quando o desenho de um berço não bate com a metragem. Há também uma embarcação de teste.
- O desenho fica na aba **MAPA** da planilha (com as 5 últimas versões) e as imagens na aba **MAPA_IMG**. Sem desenho salvo, vale o de fábrica de `js/mapa.js` (hoje só o do Porto A).
- Os berços do desenho são os berços válidos do porto (campo Berço das embarcações, filtros e ordenação).
- Cabeços e defensas em metros (posição de cada um dentro do berço) entram na próxima etapa. O formato do desenho já os comporta.
