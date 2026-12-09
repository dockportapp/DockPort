# DockPort — Line-up de embarcações (Porto A)

Sistema de acompanhamento de movimentação de embarcações. Dados e identidade 100% fictícios (Porto A).

## Configurar (a fazer com as contas novas do DockPort)
1. Importe `bd_dockport_porto_A.xlsx` no Google Planilhas da conta DockPort.
2. Em `js/app.js` preencha `sheetId` (ID da planilha) e, depois de implantar o Apps Script, `api` (URL terminada em `/exec`). `banco.url` (CSV publicado) é opcional.
3. Cole `apps-script/Code.gs` no Apps Script preso à planilha e implante como aplicativo da web.
4. Usuários de demonstração (aba USUARIOS): `admin.demo`, `operador.demo`, `gerente.demo` — senha inicial `dockport123`. **Troque as senhas antes de qualquer uso.**
5. Publique a pasta (GitHub Pages ou similar) a partir do novo repositório, com histórico novo.
