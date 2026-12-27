# DockPort — Gestão de Operações Portuárias

Sistema de line-up de embarcações (e cadastros de apoio) para a operação portuária.
Hoje em uso: **Porto do Recife**. Endereço: `https://dockportapp.github.io/DockPort/?porto=recife`

- **Página pública**: qualquer pessoa vê o line-up (sem dados internos, sem rascunhos, sem nomes de clientes).
- **Área logada**: cada pessoa entra com seu usuário e senha e só mexe nas etapas que lhe foram dadas.
- **Administrador**: gerencia usuários, cores, logo, contatos, mapa do porto e cadastros.

---

## 1. Como o sistema é montado (3 peças)

| Peça | Onde fica | O que faz |
|---|---|---|
| **Site** | Este repositório, publicado no GitHub Pages | Telas (HTML/CSS/JS puro, sem build) |
| **API** | Google Apps Script preso à planilha (`apps-script/Code.gs`) | Lê/grava a planilha, confere login e permissões |
| **Banco de dados** | Planilha Google | Guarda embarcações, usuários, log, cadastros |

Fluxo: o navegador chama o Apps Script (URL `/exec` configurada em `js/base.js` (seção portos-config.js), campo `api`); o Apps Script lê/grava a planilha.

- Leitura pública: resposta guardada em cache por 30 s no servidor.
- A página se atualiza sozinha a cada 60 s (`CONFIG.refreshSeconds` em `js/lineup.js` (seção app.js)).
- Login gera um token de sessão válido por 6 h.
- `sheetId` em `js/base.js` (seção portos-config.js) é só um recurso antigo de reserva (leitura direta da planilha) usado quando **não** há `api`. Na operação normal vale a `api`.

---

## 2. Estrutura do repositório

```
index.html              página única (carrega os css/js com ?v=AAAAMMDDx)
apps-script/Code.gs     servidor (colado no Apps Script da planilha — NÃO roda pelo GitHub)
css/                    base.css, sistema.css, telas.css, premium.css
js/
  base.js               portos, cores, países e NCM
  edicao.js             criar/editar embarcação, login, configurações, editor do mapa, comunicado
  balanca-leitor.js     leitor da balança (quadros do indicador Toledo, estabilidade, serial/ponte)
  operacao.js           balança automática, Pré-Gate, Portão, Balança e relatórios
  sistema.js            operação de descarga, menu, cadastros e importação de documentos
  lineup.js             tabela, filtros, ficha, mapa, impressão/PDF, leitura do line-up e links
  vendor/html2canvas.min.js   biblioteca (MIT) carregada só em "Baixar PDF" ou "Compartilhar"
data/
  ncm.json              tabela NCM (Receita Federal)
  portos.json           lista de portos (UN/LOCODE)
tools/                  geradores dos JSON de data/; ponte, simulador e testes da balança
assets/                 logos, ícones de links, imagem do mapa
```

---

## 3. A planilha (banco de dados)

Abas e quem as cria:

| Aba | Conteúdo | Criação |
|---|---|---|
| `BANCO` | Uma linha por embarcação | **Você cria**. O cabeçalho precisa ter as colunas **"Situação"** e **"Nome da Embarcação"**, senão o sistema acusa erro. Colunas que faltarem são criadas no final; linhas sem ID recebem um. |
| `USUARIOS` | Usuário, Nome, Cargo, E-mail, Etapas, Administrador, Ativo, Senha (criptografada), Telefone | Menu **Line-up → 1. Preparar a planilha** |
| `LOG` | Quem, quando, o que mudou (tudo é registrado) | idem |
| `PARALISACOES`, `PRODUTOS`, `PORTOS` | Paralisações, produtos, catálogo de portos | idem |
| `LINKS` | Acesso rápido | automática |
| `CONFIG` | Chave/Valor: nome, endereço, telefones, setor, e-mails, responsável, logo, `publico`, `cor_principal`, `cor_destaque` | automática (ao salvar em Configurações) |
| `MAPA`, `MAPA_IMG` | Mapa do porto | automática |
| `CAD_AREAS`, `CAD_EQUIPAMENTOS`, `CAD_CAIS`, `CAD_EMBALAGENS`, `CAD_MOTORISTAS`, `CAD_VEICULOS`, `CAD_EMPRESAS` (as antigas `CAD_CLIENTES`, `CAD_AGENCIAS` e `CAD_OPERADORES` ficam só como reserva, ver "Empresas" abaixo) | Cadastros | automática na primeira abertura de cada cadastro |
| `CAD_TIPOS_CONTAINER`, `CAD_TIPOS_DOCUMENTO`, `CAD_TIPOS_OCORRENCIA`, `CAD_GATES`, `MOVIMENTOS` | Tipos de contêiner, de documento e de ocorrência, portarias (gates) e o movimento de veículos (portaria e balança) | automática na primeira abertura (os dois primeiros já nascem com tipos padrão) |

**Regras de ouro**
- Não renomeie nem apague abas, nem mexa nos cabeçalhos das abas automáticas.
- A coluna **Senha** de `USUARIOS` é criptografada: nunca digite senha nela. Use o site (Usuários) ou o menu **Line-up** da planilha.
- Prefira alterar dados pelo site. Edição direta no `BANCO` funciona, mas sem validação.

---

## 4. Usuários, etapas e ciclo da embarcação

**Ciclo**: Rascunho (só quem tem "previsão" e admin veem) → Previsto → Fundeado → Atracado → Desatracado. Só anda para frente; o administrador pode voltar.

**Etapas** (dadas a cada usuário; mais de uma pessoa pode ter a mesma): previsão, ao largo (fundeio), atracação, movimentação, desatracação. Quem não tem a etapa não altera aquela parte (o servidor confere, não só a tela). **Administrador** faz tudo.

**Segurança**: senha guardada com HMAC-SHA256 + sal; 5 tentativas erradas bloqueiam por 10 min; toda alteração vai para o `LOG`.

---

## 5. Funções do administrador

- **Configurações**: logo, nome, endereço, telefones, setor, e-mails, responsável, **acesso público (ligar/desligar o line-up público)**, **cores do sistema** (para todos os usuários do porto).
- **Usuários**: criar, editar, redefinir senha, ativar/desativar.
- **Mapa do porto** (menu *Acostagem > Line-up*, ao lado de *Comunicado geral*): **desenhar** os trechos de cais já cadastrados (a borda onde ficam os berços) e posicionar as divisões dos berços. **O editor não cadastra nada**: cais, trechos, berços (com comprimento) e cabeços vêm de *Cadastros > Cais* e *Cadastros > Berços*; no editor só se escolhe qual trecho cadastrado cada linha representa (a lista só oferece os que ainda não estão no mapa). O editor abre em tela cheia, como um programa de desenho: ferramentas com ícone à esquerda (Mover `V`, Traçar o trecho `P`, Calibrar escala `R`, imagem de fundo, inverter sentido, apagar ponto), o desenho no centro com zoom (`+`, `−`, `0` = ver tudo) e as propriedades (trecho de cais, berços, escala, teste de embarcação, mapa e versões) à direita. `Esc` cancela.
- **Cadastros** (em 4 grupos): Infraestrutura (áreas, **cais** com seus berços, cabeços e defensas, equipamentos), Cargas (produtos, embalagens), Empresas (cadastro único: cada empresa tem um ou mais tipos, como Agência de navegação, Operador portuário e Cliente) e Logística (motoristas, veículos). O **Mapa do porto** não é cadastro: tem seção própria no menu (só administrador) e organiza os dados já cadastrados.
- **Comunicado Importante** e **Acesso rápido** (links).
- Itens "Em construção" no menu são só reservas de espaço.

### Cais e berços (modelo)
**Cais é o pai e Berço é o filho**: um cais tem vários berços; cada berço pertence a **um** cais só (o nome do berço é único no porto). A embarcação atraca num **berço** (o campo "Berço" do Line-up e as colunas `Cais Atracado` / `Previsão de Cais` da aba `BANCO` não mudaram); o sistema descobre o cais pelo cadastro e mostra "Cais X · Berço N" no zoom do mapa, no rótulo do mapa, no croqui da ficha e no seletor de berço da embarcação (agrupado por cais).

Cadastros > **Cais** (aba `CAD_CAIS`) guarda, por cais: **Cais** (nome), **Berços** (lista), Comprimento total, Calado máximo, **Retroárea vinculada** (antes "Área / armazém vizinho"), **Vocação principal** (ex.: "Descarga de granéis sólidos (trigo, milho, cevada, etc.)"), Situação, Observações, **Cabeços** (na ordem do cais) e **Defensas**. Cabeços e defensas ficam no cais, não no berço.

**Trechos de cais**: um cais pode ter vários trechos (partes separadas no mapa). Em Cadastros > Cais, o campo **Trechos de cais** guarda, por trecho, um nome e os berços dele (só berços deste cais; cada berço fica em um trecho só). Cais sem trechos cadastrados vale como **um trecho único** com todos os berços, então o que já existia continua funcionando. Gravado na coluna `Trechos de cais` de `CAD_CAIS` (JSON, no fim da planilha).

No **Mapa do porto**, cada "linha" do desenho é **um trecho de cais cadastrado** (guarda `nome` = cais e `trecho` = trecho). A estrutura salva do mapa (`linhas`, `bercos`) continua a mesma: nada do desenho existente se perde. Os berços e comprimentos da linha vêm sempre do cadastro: o editor os atualiza ao abrir (avisa e pede para salvar) e o servidor recusa o salvamento de cais, trecho ou berço que não esteja cadastrado (conferência em `mapaConfereCadastro_`, `Code.gs`). Desenho antigo é ligado ao trecho cadastrado que tem os mesmos berços; se não achar, a linha fica "sem trecho" até você escolher um.

**Migração (automática, uma vez)**: se a planilha ainda tem a aba `CAD_BERCOS`, ela é renomeada para `CAD_CAIS` na primeira leitura ou abertura do cadastro. Os dados ficam; os títulos "Berço" e "Área" viram "Cais" e "Retroárea vinculada"; as colunas "Berços" e "Vocação principal" são acrescentadas no fim; e cada linha antiga recebe o próprio nome na coluna "Berços", para o zoom continuar funcionando. **Depois, o administrador deve renomear cada cais e juntar os berços que pertencem ao mesmo cais** (e preencher a vocação e a retroárea).

### Cores
O administrador escolhe duas cores (principal e destaque) por paleta pronta ou código hex. Por serem de visual premium, cores fortes são **suavizadas automaticamente** (limites em `js/cores.js` e conferidos de novo no servidor, `corSobria_` em `Code.gs`). Sem escolha, vale o azul padrão `#1F5A94` / `#8DB4D3`.
### Fundo animado
O fundo animado de água foi removido: o fundo do sistema agora é liso (cor `--page` em `css/base.css`).

Para criar novas partes de CSS que acompanhem o tema, escreva o azul como `var(--c-xxxxxx,#XXXXXX)` (a cor original fica de reserva) e, se for um tom novo, inclua-o nas listas `PRIM`/`ACENTO` de `js/cores.js`.

---

## 6. Instalação do zero (um porto)

1. **Planilha**: crie uma planilha Google com a aba `BANCO` (cabeçalho com "Situação" e "Nome da Embarcação").
2. **Apps Script**: na planilha, *Extensões → Apps Script*, cole todo o `apps-script/Code.gs` e confira `var PORTO_ID = 'A';` (igual ao `id` do porto em `js/base.js` (seção portos-config.js)). Salve.
3. **Preparar**: recarregue a planilha, use o menu **Line-up → 1. Preparar a planilha (primeira vez)**, autorize quando pedir e cadastre o primeiro administrador.
4. **Implantar**: *Implantar → Nova implantação → App da Web*, **Executar como: eu**, **Quem tem acesso: Qualquer pessoa** (necessário para a página pública). Copie a URL terminada em `/exec`.
5. **Site**: em `js/base.js` (seção portos-config.js), no bloco do porto, cole a URL em `api`, confira `slug`, `nome`, `logoPadrao`, `bercos`. Faça commit.
6. **GitHub Pages**: *Settings → Pages → Deploy from a branch → main / (root)*.
7. Abra `.../?porto=<slug>`, entre como administrador e ajuste *Configurações*.

---

## 7. Rotina de atualização

| O que mudou | O que fazer |
|---|---|
| Arquivos do site (css/js/html) | Commit no GitHub. Aumente o `?v=` do arquivo alterado em `index.html` (ex.: `20261211p` → `20261212a`) e dê **Ctrl+F5** para testar. |
| `apps-script/Code.gs` | Cole o novo código no Apps Script **e publique uma nova versão**: *Implantar → Gerenciar implantações → lápis → Versão: Nova versão → Implantar*. A URL não muda. Só colar e salvar **não** atualiza o site. |
| Dados (embarcações, usuários, cadastros) | Pelo site. |

**Backup**: *Arquivo → Histórico de versões* da planilha, e de vez em quando *Arquivo → Fazer uma cópia*.

---

## 8. Endereço (URL) do porto

O link usa o `slug` do porto: `?porto=recife`. O `id` interno (`a`) nunca muda; links antigos (`?porto=a`) continuam valendo e o endereço é corrigido sozinho. Porto desligado (`ativo: false`) não aparece no login e seu link volta ao porto padrão.

---

## 9. Criar um novo porto (futuro)

1. Copie a planilha **modelo limpa** (estrutura pronta, só o usuário administrador; **nunca** copie a de produção, que traz dados e usuários reais).
2. No Apps Script da cópia: cole `Code.gs`, troque `PORTO_ID` (ex.: `'B'`), *Preparar a planilha*, implante e copie a URL.
3. Em `js/base.js` (seção portos-config.js): preencha/duplique o bloco do porto (`id`, `slug`, `nome`, `logoPadrao`, `api`, `bercos` de fábrica) e troque `ativo: false` por `true`. Coloque o logo em `assets/logo/`.
4. Mapa e cais: o mapa de fábrica em `js/mapa.js` é do Porto do Recife; para outro porto, cadastre os cais (com seus trechos e berços) em *Cadastros > Cais* e *Berços* e depois desenhe-os pelo *Mapa do porto*.
5. Se mudar a estrutura do sistema (nova coluna/aba), repita a mudança na planilha modelo.

---

## 10. Dados de referência

Regenere só quando houver nova tabela oficial:
- `python3 tools/gerar_ncm.py Tabela_NCM_Vigente_AAAAMMDD.json data/ncm.json`
- `python3 tools/gerar_portos.py ports.json data/portos.json`

---

## 11. Problemas comuns

| Mensagem / sintoma | Causa e solução |
|---|---|
| "Configurações salvas, mas as cores não foram gravadas: o Apps Script deste porto precisa ser atualizado" | O Apps Script publicado é antigo. Cole o `Code.gs` atual e publique **nova versão** (seção 7). |
| "O endereço do servidor pertence a outro porto" | `api` do porto aponta para o script de outra planilha, ou `PORTO_ID` difere do `id`. |
| "Sessão expirou" | Token de 6 h venceu: entre de novo. |
| "Não foi possível ler as abas…" | Falta a aba `BANCO` ou as colunas "Situação"/"Nome da Embarcação" no cabeçalho. |
| Alterou o site e nada mudou | Cache do navegador: aumente o `?v=` em `index.html` e use Ctrl+F5. |
| Alterou o `.gs` e nada mudou | Faltou publicar **nova versão** da implantação. |
| Line-up público não aparece | `publico` desligado em Configurações, ou implantação sem acesso "Qualquer pessoa". |


---

## 8. Empresas: cadastro único (agências, operadores e clientes)

Antes havia quatro botões no menu (Empresas, Clientes, Agências, Operadores). Agora existe só **Cadastros > Empresas**. Cada empresa marca **um ou mais tipos** (uma agência também pode ser operadora). Na tela há atalhos de categoria (Todas · Agências · Operadores · Clientes) e o filtro por tipo.

- Ao marcar **Operador portuário** aparecem os campos de qualificação (tipos de carga, certificado, licença ambiental, seguro, Siscomex, atividades). O Line-up continua conferindo o operador digitado na embarcação com esse cadastro (a lista fechada vem das empresas desse tipo).
- Ao marcar **Agência de navegação** aparece o campo "outros contatos".
- **Migração (automática, uma vez)**: na primeira leitura de Empresas depois de atualizar o `Code.gs`, tudo o que estava em `CAD_OPERADORES`, `CAD_AGENCIAS` e `CAD_CLIENTES` é copiado para `CAD_EMPRESAS` com o tipo certo. Se a empresa já existe (mesmo nome, nome curto ou CNPJ), ela só ganha o tipo e os campos que estavam vazios. As abas antigas **não são apagadas** (ficam de reserva) e não recebem mais gravações. Para refazer a migração, rode `migrarEmpresas` no editor do Apps Script (não duplica).
- Depois de conferir os dados, o administrador pode esconder ou apagar as abas antigas da planilha.

## 9. Logo do porto

O cabeçalho do line-up (inclusive o público), a gaveta do celular, a impressão e a ficha usam o **logo do porto**, nesta ordem: logo enviado em **Configurações** (guardado na planilha) → `logoPadrao` do porto em `js/base.js` (seção portos-config.js) → só se não houver nenhum, o logo do DockPort. O logo é buscado já na abertura da página, e o espaço fica invisível até ele chegar (o logo do DockPort não "pisca" mais).

## 10. Portaria e balança (Pré-Gate, Portão Principal, Balança e Relatórios)

Veio das telas do sistema antigo (Autorização de Entrada / Registro de Saída, Autorizar Saída, Pesagem, Trânsito no Terminal, Reimpressão de Ticket e Relatórios de Pesagem). **Uma linha da aba `MOVIMENTOS` = uma passagem de veículo pelo terminal**, com o ciclo:

`Entrada → 1ª pesagem → 2ª pesagem → Autorização de saída → Saída`

| Menu | O que faz |
|---|---|
| Pré-Gate › Autorização de Entrada | Lista as entradas autorizadas de hoje (com busca, filtros, **Imprimir** e botões de comando em cada entrada) e o botão **+ Nova entrada** (o nº da entrada é automático) |
| Balança › Pesagem | Veículos ainda sem as duas pesagens; abre o formulário na seção *Pesagem* |
| Portão Principal | Tela única, no mesmo modelo da do Pré-Gate mas sem **Nova entrada** nem **Duplicar**, com os botões **Registrar entrada**, **Autorizar saída** e **Registrar saída** em cada veículo |
| Balança › Reimpressão de Ticket | Segunda via pelo nº da entrada (também há o botão *Ticket* em cada linha) |
| Balança › Relatório de Pesagem / de Terceiros | Por período, cliente, produto, tipo e transportadora, com totais e impressão |
| Relatórios › Veículos no Terminal | Consulta (só leitura) dos veículos que estão dentro do porto agora, com impressão |

Regras (servidor, `movAntes_` em `Code.gs`): o nº da entrada nunca muda; placas ficam em maiúsculas e sem traço; horas em branco são preenchidas com a hora atual ao lançar peso, autorizar ou escolher a portaria de saída; **o líquido é a diferença entre as duas pesagens**; **a saída só é registrada depois de autorizada**; nenhuma data pode ser anterior à entrada; peso de 0 a 200.000 kg e 1ª ≠ 2ª pesagem.
Recebimento: 1ª pesagem = veículo cheio (bruto) e 2ª = vazio (tara). Retirada: o contrário. Quem edita: administrador ou qualquer usuário com ao menos uma etapa; só o administrador exclui.

Listas fechadas (vêm dos cadastros): Transportadora, Operador portuário e Cliente (**Empresas**, filtradas pelo tipo), Produto, Portaria de entrada/saída (**Portarias / Gates**) e Balança (**Equipamentos**, tipo *Balança*). Motorista e placas são texto livre, para não travar a portaria.

### Pré-Gate: destino e finalidade da entrada

Todo veículo do Pré-Gate vem de fora do porto, então **não existe "origem"**: a entrada guarda só **Destino** (para onde o veículo vai) e **Finalidade** (por que entra).

- **Fluxo**: no formulário de *+ Nova entrada* há dois campos de seleção, logo depois do tipo de operação: **Para onde o veículo vai?** (destino) e **Qual a finalidade da entrada?** (só mostra as finalidades do destino escolhido). Ao trocar o destino, a finalidade anterior é limpa.
- **Lista única**: destinos e finalidades ficam só em `DESTINOS_FIN_` (`Code.gs`). A tela recebe a lista do servidor (`def.destinos`) e o servidor valida por ela (`movAntes_`). Para criar um destino ou finalidade, é só acrescentar ali e republicar o Apps Script.
  Destinos atuais: Embarcação, Instalação portuária, Instalação de terceiros e Balança/aferição (a descrição de cada destino, como "Pátio/Cais/armazém/Administração/oficina", fica no campo `h` de `DESTINOS_FIN_` e aparece ao passar o mouse). Os nomes antigos (Armazém do porto, Pátio do porto, Armazém de terceiros, Pátio de terceiros, Instalação portuária (pátio/armazém), com o nome longo anterior) valem como apelido dos novos em `DESTINOS_ANTIGOS_`: entradas já gravadas aparecem com o nome novo, sem mexer na planilha. Destinos retirados da lista (Área operacional, Área de inspeção/fiscalização, Oficina/manutenção, Área administrativa, Outros) ficam só como histórico nas entradas antigas.
- **Validação**: entrada nova exige destino e finalidade, e a finalidade tem de valer para o destino. Entradas antigas (sem destino) continuam editáveis (pesagem, saída...); só se valida o que mudou, então um valor histórico que saiu da lista não trava a edição.
- **Dados**: duas colunas novas no **fim** da aba `MOVIMENTOS` (`Destino do veículo`, `Finalidade da entrada`), criadas sozinhas na primeira leitura. São texto, então o histórico não muda quando a lista muda. Entradas antigas ficam em branco e aparecem como "Não informado".
- **Consulta**: as listas (Autorização de Entrada, Trânsito no Terminal, Veículos no Terminal) ganharam a coluna *Destino / finalidade* e filtros por destino e finalidade (a busca também acha por esses textos). *Relatórios › Entradas por Destino e Finalidade* mostra totais por destino e finalidade no período, com impressão. O autorização de entrada impresso traz os dois campos.
- *Duplicar entrada / Nova viagem* de uma entrada antiga sem destino avisa para editá-la e informar destino e finalidade antes.

### Cadastros novos (vieram do sistema antigo)
- **Tipos de contêiner** (tipo, tamanho, tara, abreviatura, código ANTAQ, código ISO). Já nasce com tipos ISO padrão (Dry, Reefer, Open Top, Tanque); a tara e o código ANTAQ ficam para o porto preencher.
- **Tipos de documento** (descrição, abreviatura, grupo, código CCT). Já nasce com BL, BL house, DTA, DI, DUIMP, DU-E, NF-e, CT-e e MDF-e.
- **Tipos de ocorrência** (título, abreviatura, descrição, descrição CCT).
- **Portarias / Gates** (nome, uso, situação).
- **Empresas** ganhou o tipo **Armador**, a **natureza** (jurídica, física, internacional) e a **inscrição estadual**. Veículos ganhou o tipo *Utilitário*.

Ainda "Em construção" na área Contêineres (precisam de um cadastro de contêineres): repesagem de contêiner, inspeção M.A. (solicitação, posicionamento e relatório de vistoriados) e remoção de contêiner.

---

## 12. Leitura automática da balança (vinda do SISPLAN OFF)

O SISPLAN OFF (app Electron do computador da balança) lia o indicador **Toledo Prix** direto na porta serial/TCP. Esse leitor foi trazido para o DockPort: cadastradas as balanças em **Configurações do sistema › Balança**, o campo *Peso (kg)* da janela de pesagem é preenchido sozinho quando a balança escolhida estabiliza.

**Como funciona (igual ao SISPLAN OFF)**
- Quadro do indicador: `[STX] 3 bytes de status · 6 dígitos (peso) · 6 dígitos (tara) · [CR] [checksum]`. Estável = N quadros seguidos iguais (padrão 8) **e** sem o bit de movimento. Peso acima de 130.000 kg, negativo ou sobrecarga é descartado.
- Com a leitura **ligada e conectada**, o campo de peso fica **travado e verde** (vem da balança). **Sem sinal**, ele é liberado para digitar. **Desligada**, tudo continua manual.
- Depois de uma pesagem automática, o próximo preenchimento só acontece depois que a balança **esvaziar** (abaixo de 500 kg, ajustável), para não pegar o veículo anterior. Veículo *rodando* (2ª pesagem) pode repetir o peso.
- A faixa esperada (Configuração da balança: peso mínimo/máximo) continua valendo e pede confirmação.
- **Origem do peso**: cada pesagem grava **Balança** ou **Manual** (colunas novas `Origem da 1ª pesagem` e `Origem da 2ª pesagem` no fim de `MOVIMENTOS`, criadas sozinhas). Aparece como etiqueta nos cartões da Balança e no ticket. O servidor (`movAntes_`) só aceita "Balança" quando o peso foi lançado naquela gravação; peso digitado na janela de pesagem (sem sinal) é gravado como "Manual".

**Cadastro e ativação** (só o **administrador**, em **Configurações do sistema › Balança**): cadastre quantas balanças forem precisas; cada uma tem nome, chave **Leitura automática ativada**, conexão, IP/porta ou serial, endereço da ponte, bloco do peso, quadros iguais e limite de balança vazia. A tela de pesagem não liga nem desliga nada.

**Ligação com a pesagem:** a balança escolhida na janela de pesagem usa a configuração de **mesmo nome** (o nome em *Cadastros › Equipamentos*, tipo Balança). Com uma só balança configurada e no máximo uma no cadastro, o nome não precisa coincidir.

**A configuração é do computador** (guardada no navegador dele). Uma configuração antiga (Lado Terra/Lado Mar) vira duas balanças; renomeie para os nomes do cadastro.

### Dois jeitos de ligar o indicador
O navegador não abre conexão TCP, então o que o Electron fazia com `net` ficou assim:

| Indicador | O que usar | Observação |
|---|---|---|
| **Cabo serial (adaptador USB-serial)** | Direto no navegador (Web Serial). No cadastro da balança, conexão *Cabo serial* → botão **Selecionar porta** (1ª vez) | **Chrome ou Edge**, site em https (o GitHub Pages já é). Achada a velocidade/formato sozinho (9600 8N1, 19200, 7E1…). Depois da 1ª autorização o navegador lembra a porta |
| **Rede (IP:porta)** | **Ponte** no computador da balança: `node tools/ponte-balanca.js` (Node 18+) | A ponte só escuta em `127.0.0.1`, só aceita este site e só liga em IP de rede interna. Deixe a janela aberta. Para outro endereço de site: `--origem https://...` |

**Instalação da ponte (usuário comum):** em *Configurações do sistema › Balança*, botão **Instalar leitura neste computador** (`tools/instalar-balanca.bat`). Abre uma vez; depois a ponte roda escondida e liga com o Windows (por usuário). Não precisa instalar o Node: o instalador usa o que existir ou baixa do site oficial. Para remover: `tools/desinstalar-balanca.bat`.

Passo a passo no computador da balança:
1. Abra o DockPort no Chrome/Edge, entre como **administrador** e vá em **Configurações do sistema › Balança**.
2. **+ Adicionar balança**, dê o nome e confira a conexão: IP/porta (rede) ou **Selecionar porta** (serial).
3. Ponha um veículo conhecido na balança, clique em **Testar leitura** e compare o peso decodificado com o mostrador. Se não bater, troque *Bloco que traz o peso*.
4. Marque **Leitura automática ativada** e clique em **Salvar configurações**.

**Testar sem balança**: `node tools/simulador-balanca.js` (indicador falso em `127.0.0.1:9000`; digite o peso no terminal, `0` esvazia, `m 18000` simula movimento) + `node tools/ponte-balanca.js`, e na config use IP `127.0.0.1`. Testes do leitor: `node tools/testes-balanca.js`.

**Limites conhecidos**
- Um computador lendo **duas** balanças por dois adaptadores USB **idênticos**: o navegador não informa o nº de série do adaptador, então ele pode confundir os dois. Use **Selecionar porta** ao começar o turno (ou um computador por balança).
- O Chrome pode pedir permissão para o site "acessar dispositivos na rede local" ao falar com a ponte; permita.
- O que o SISPLAN OFF tinha por causa do SISPLAN do porto (períodos *Sem SISPLAN* e contingência, código do Pré-Gate, operador da balança, backup em JSON da pasta `C:\SISPLAN OFF - BALANÇA`) não foi trazido: no DockPort o Pré-Gate já faz parte do sistema, o operador é o usuário logado, e o `LOG` e o histórico da planilha fazem o papel de auditoria e backup.

**Atualização**: publique o `Code.gs` novo (nova versão da implantação, seção 7). Sem isso a leitura funciona, mas a origem do peso não é gravada.

### 12.1 Cartões de entrada no padrão do Line-up (Balança, Entradas, Ticket)
- A área “Trânsito de Veículos no Porto” (rodapé do sistema) foi removida. Ficam só as listas de veículos com autorização de entrada: “Trânsito no terminal” (Balança) e as listas da Portaria.
- Cada entrada é um cartão `.row.ed` igual ao do Line-up (nº, veículo, carga, tipo de entrada, datas, pesagem, chip de situação) com botões ícone + nome: azul = próximo passo; Editar, Registro, Ticket, **Duplicar** e Excluir (só com permissão). O código está em `js/portaria.js` (`linha`, `botoesLinha`, `duplicar`) e é reaproveitado por `js/balanca.js`.
- Lista do **Pré-Gate**: só classificação (clique no título da coluna), sem campos de filtro; mostra 30 entradas por vez (**Carregar mais**).
- Duplicar no **Pré-Gate**: abre a janela de cadastro já preenchida como uma entrada nova; nada é gravado até tocar em **Salvar** (dá para trocar produto, veículo etc.). Trocando a placa, as carretas da entrada copiada não vão junto.
- Duplicar fora do Pré-Gate: entrada já pesada segue a regra da Balança (Vira reaproveita a tara); as demais criam nova entrada com os dados do veículo e pesos em branco.
- A tela Ticket virou lista de cartões dos veículos já pesados; o ticket e o registro impressos usam o cabeçalho com logo e faixa azul do Line-up.


## Autorização de Entrada: instalação, cliente e documento

- Destino **Instalação portuária** ou **Instalação de terceiros**: depois do destino há uma etapa para escolher a instalação (áreas de Cadastros > Áreas; terceiros = áreas com contrato).
- **Instalação portuária + carga**: escolhe-se o **cliente**; aparecem os **documentos** liberados dele (DI, DUIMP ou outro documento de liberação) e, ao escolher o documento, o **produto** é preenchido por ele. Na **Retirada de carga** o cliente é obrigatório; o documento é opcional. Em "Serviços" esses campos não aparecem.
- **Instalação de terceiros**: o documento nunca é vinculado (a carga não é mais responsabilidade do Porto); cliente e produto são opcionais, só para controle do que fica armazenado.

## Impressão e PDF (visualizador do sistema)

Uma só janela serve a qualquer tela, no celular e no computador (`js/lineup.js`, seção impressao.js + `css/telas.css`): mostra as folhas em tamanho de papel, já em **paisagem** ou **retrato**, com as quebras de página prontas (o cabeçalho da tabela se repete em cada folha) e numeração "Página X de Y". Dentro dela dá para trocar orientação, papel (A4, A3, Carta, Ofício), margem e escala (automática encolhe só se a tabela for mais larga que a folha).

- **Imprimir**: abre a janela de impressão do aparelho (é lá que se escolhe a impressora; página web não consegue listar impressoras). No Android/PC a orientação já vai certa. No iPhone/iPad o Safari ignora a orientação da página: use Baixar PDF ou Compartilhar.
- **Baixar PDF**: gera o arquivo no próprio aparelho, no tamanho e orientação escolhidos (as folhas viram imagem: o texto do PDF não é selecionável; para PDF com texto selecionável, no computador use Imprimir → "Salvar como PDF").
- **Compartilhar** (aparece quando o aparelho permite): abre o menu do celular (imprimir, WhatsApp, e-mail, Drive...).

**Pôr um botão numa tela nova** (sem escrever JavaScript):

```html
<button type="button" data-dp-alvo="#minha-tabela" data-dp-titulo="Entradas do dia" data-dp-orient="paisagem">Imprimir / PDF</button>
```

`data-dp-alvo` é o seletor do que imprimir; opcionais: `data-dp-titulo`, `data-dp-orient` (`paisagem` ou `retrato`), `data-dp-papel`, `data-dp-sub` (subtítulo), `data-dp-arquivo` (nome do PDF) e `data-dp-fn` (nome de uma função global que devolve o HTML, no lugar do alvo). Em HTML montado por JavaScript: `DockPrint.botao({alvo:"#lista", titulo:"Lista", orient:"retrato"})`. Com o HTML pronto: `DockPrint.abrir({titulo, html, orientacao})`.

Regras: cada elemento de primeiro nível do conteúdo é um bloco que não se parte, exceto `<table>`, que quebra por linha. `class="dp-quebra"` força folha nova. Botões, `.no-print` e `[data-dp-nao]` não saem na folha. Já usam o visualizador: Line-up (relação filtrada), ticket, autorização de entrada, listas e relatórios da Portaria. A ficha de manobra continua com a impressão própria (`js/ficha.js`).


## 13. Line-up unificado (menu Line-up)

O menu **Line-up** abre direto, como Pré-Gate e Balança. A tela tem **uma aba para cada situação** (e o Histórico saiu daqui, ver abaixo). Cada aba mostra o número de embarcações:

| Aba da tela | O que mostra |
|---|---|
| **Rascunhos** | Só para quem é da previsão (acostagem): previsões ainda não publicadas |
| **Previstas** | Embarcações com chegada prevista |
| **Fundeadas** | Embarcações ao largo |
| **Atracadas** | Embarcações no cais (é a aba que abre primeiro) |

A antiga lista única "Todas" e a antiga aba **Descarga** saíram da tela. A **Operação de descarga** agora é aberta **de dentro de cada embarcação** (ver 13.1).

- **Histórico de Embarcações** (desatracadas) agora é um relatório: **Relatórios → Histórico de Embarcações**. É a mesma lista de antes (busca, filtros, tabela completa, impressão, Duplicar). A rota antiga `acostagem` + `desatracados` redireciona para lá. A **página pública** não mudou: continua com as 5 etapas, inclusive Desatracadas.
- **+ Nova embarcação** aparece na tela do Line-up, menos no Histórico.
- **Planilha e Apps Script não mudam.** "Todas" não é uma aba da planilha: é montada na tela por `montaTodas()` (`js/lineup.js` (seção app.js)) juntando as etapas; cada embarcação guarda em `_etapa` onde está.
- **O que cada barra mostra** é decidido por `window.LU_MODO` (`js/sistema.js`): `lineup` (as etapas em andamento), `hist` (só Desatracadas) ou vazio (a **página pública**, sem "Todas").
- Filtros, busca, tabela completa e impressão funcionam em cada aba (a visão "Todas" continua no código, sem aba na tela; colunas e períodos em `FDATE`, `FDLAB`, `FPRE` de `js/filtros.js` e `COLS_TAB.todas` de `js/tabela.js`).
- As rotas antigas (`acostagem` + `atracados`, `previstos`...) continuam valendo.

### 13.1 Operação de descarga: abre de dentro da embarcação
Não é mais uma aba do Line-up. Abre para **uma embarcação**, pelo botão **Descarga** do cartão ou pelo botão **Abrir a operação de descarga** da aba Operação da janela de edição, com o botão **← Voltar** para onde a pessoa estava (rota interna `acostagem` + `descarga`, sem item no menu). Se a embarcação tiver mais de uma viagem com lotes, aparecem botões para trocar de viagem. A importação do arquivo ANTAQ (XML) ficou **só no menu EDI**; o botão que havia nesta tela foi retirado. O botão **Descarga** do cartão aparece nas **atracadas** (e no Histórico) que estejam **programadas para descarga**: com **produto de descarga** (aba Operação da embarcação, sentido ↓ Descarga) **ou lotes** cadastrados/importados. Embarque puro, serviço (dragagem etc.) e passageiros ficam de fora. Regra em `DESC.programada()` (`js/descarga.js`). Para embarcações **previstas ou fundeadas**, o caminho é a janela de edição (aba Operação), onde os lotes já podem ser conferidos e o botão abre a mesma tela.

A tela mostra a movimentação em **3 origens, sempre nesta ordem**: **1 Lançado manualmente** (toneladas por produto, no Line-up) · **2 Lançado automaticamente** (pesagens da Balança) · **3 Importado** (lotes ANTAQ/DUIMP, com **+ Novo lote**, **Editar** e **Registrar entrada**; a importação do arquivo ANTAQ é pelo menu **EDI**).

### 13.2 Editar embarcação: abas Embarcação e Operação
- **Embarcação** tem só **identificação e características** (nome, IMO, bandeira, tipo, agência, medidas, portos anterior/próximo).
- A aba da etapa fica no meio: **Previsão** (rascunho/prevista: chegada, berço, previsões e observações), **Chegada** (fundeada) ou **Atracação** (atracada e desatracada; a desatracada tem ainda a aba **Desatracação**, só com saída e manobra).
- **Operação** reúne **tudo sobre a movimentação da carga**: operação e produtos (programado) → movimentação lançada manualmente → pesagens automáticas da Balança (leitura) → lotes importados (leitura) → horários e equipamento → passageiros → previsão de saída e observações. Os painéis da Balança e dos lotes têm o botão **Abrir a operação de descarga** para cadastrar e editar lotes. Os lotes aparecem a partir da etapa Prevista; Balança, a partir da Atracada. Serviço (dragagem etc.) e passageiros não mostram toneladas, Balança nem lotes.
- O botão **Operação** do cartão abre só a aba Operação (sem a lista de produtos), para atualizar as toneladas rápido.
- Código: `bloco()`, `idsBlocos()` e `blocosDe()` em `js/edit.js`; os painéis são montados por `DESC.painel()`.
- **Correção**: antes, o que se digitava numa aba era ignorado ao salvar de outra aba (e as exigências de campos de abas ocultas não eram conferidas). Agora todas as abas são lidas e conferidas.

**Ainda por vir** (planejado): edição simplificada (essenciais + "mais detalhes"), edição rápida pelo cartão, agenda de berços, condições para atracar, mudança de berço no histórico e pesagem opcional no Pré-Gate. Importação do Porto Sem Papel (arquivo ou texto colado, sem API): em espera até haver um exemplo.

## Cadastro de Embarcações (Cadastros > Embarcações)

Aba `CAD_EMBARCACOES`: nome, IMO (opcional), bandeira, tipo, comprimento, calado máximo, DWT, arqueação bruta e nomes anteriores. A `BANCO` continua com as escalas e não ganha colunas.

- A aba é criada sozinha na primeira leitura por um usuário logado, preenchida com os navios que já estão na `BANCO` (rascunhos ficam de fora).
- Ao salvar uma escala publicada, um navio novo entra no cadastro. Num navio já cadastrado só são preenchidos campos vazios; para corrigir um dado, edite o cadastro.
- Renomear no cadastro guarda o nome antigo. As escalas passadas não mudam.
- Homônimos são separados pelo IMO (ou, sem IMO, pela bandeira).

## Onde fica cada código (arquivos agrupados)

Os nomes antigos citados neste README são agora seções dentro destes arquivos (procure por `#### nome.js` ou `#### nome.css`):

- `js/base.js`: portos-config.js, cores.js, paises.js, ncm.js
- `js/edicao.js`: edit.js, login.js, config.js, mapa-editor.js, comunicado.js
- `js/operacao.js`: balanca-auto.js, balanca.js, pregate-destino.js, portaria.js
- `js/sistema.js`: descarga.js, sistema.js, importador-docs.js
- `js/lineup.js`: tabela.js, impressao.js, filtros.js, ficha.js, mapa.js, mapa-zoom.js, app.js, links.js
- `js/balanca-leitor.js` continua separado.
- `css/`: `base.css`, `sistema.css`, `telas.css` e `premium.css`.

## Autorização de Entrada impressa (com QR code)

- Segue o modelo de Autorização de Entrada / Saída do porto; o QR code leva nº da autorização, placa e data (sem CPF).
- Cadastro de Motoristas ganhou **RG** e **Validade da CNH** (colunas novas no fim da aba). **Publique o `Code.gs` novo** (nova versão da implantação).
- QR gerado no próprio navegador por `js/vendor/qrcode.js` (qrcode-generator, licença MIT).

## Balança

- Mesmo visual do Pré-Gate: lista em tabela (30 por vez), filtros por etapa e busca. **Pesar** abre a janela de pesagem (leitura automática ou digitada) e imprime o ticket; digitar a placa e Enter abre direto.

## Vai pesar? (pesagem por produto e amostra)

Em **Line-up › Operação** há um cartão por produto/cliente com **Sim, tudo · Só amostra · Não**. Sem escolha, nada muda em relação a antes.

- **Sim, tudo**: enquanto a embarcação está atracada, o movimentado vem das pesagens concluídas (mesmo navio, produto e sentido; com produto repetido, o cliente decide). Na desatracação o total fica gravado.
- **Só amostra / Não**: a quantidade é digitada, com a forma de medição (contagem, documento ou medição técnica).
- **O porto exige a pesagem**: só administrador ou coordenador marca e desmarca; fica gravado quem e quando.
- **Pesagem de teste** (Pré-Gate ou Balança, só para produto "Só amostra"): não soma no movimentado nem no saldo do lote. O cartão compara unidades × peso unitário com a balança e avisa acima da diferença máxima (padrão 2%). O total oficial não muda sozinho.

Colunas novas no fim de `MOVIMENTOS`: `Pesagem de teste`, `Unidades no teste`. **Atualização**: publicar o `Code.gs` novo (nova versão da implantação).

---

## Cores

- O tema **DockPort** usa só os azuis do logotipo do Porto do Recife (`#163E68`, `#1B4A7C`, `#6B9FD0`, `#9AC6E8`), o branco e variações mais claras ou mais escuras deles.
- Toda cor das telas vem de uma escala única: `var(--t0)` (mais escuro) a `var(--t100)` (branco) no CSS, e `CORES.cor(NN)` no JavaScript. **Não escreva cores soltas.**
- Os outros temas são calculados pela mesma regra, a partir da cor principal e da cor de destaque de cada um (`js/base.js`, seção cores.js).
- **Cinza Windows**: tema só de tons de cinza, com barras claras e texto escuro (`.tema-win` em `css/visual.css`).
- Nomes: "Line-up" é a consulta do público; dentro do sistema o módulo se chama **Operações de Cais**.
- Exceções fixas em qualquer tema: vermelho (excluir, sair, erro), âmbar (atenção) e verde (concluído).
- Ficam como são: fotos e mapa, logotipos, bandeiras, ícones de sites externos e os impressos em preto e branco (ticket e autorização).
