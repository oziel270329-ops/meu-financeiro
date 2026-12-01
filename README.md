# Meu Financeiro v2 — Firebase + React + Vite (Padrão Overtech)

## Configuração única (só uma vez)

Você já fez os passos 1 e 2 (Node.js instalado, npm install rodado). Continue de onde parou:

### 3. Conectar essa pasta ao seu repositório do GitHub
No terminal, dentro da pasta do projeto:
```
git init
git remote add origin https://github.com/oziel270329-ops/meu-financeiro.git
git branch -M main
git pull origin main --allow-unrelated-histories
```

### 4. Copiar os ícones
Copie `icon-192.png` e `icon-512.png` (do seu repositório atual no GitHub) pra dentro da pasta `public/` desse projeto.

### 5. Publicar pela primeira vez
```
npm run deploy
```
Esse comando builda o projeto **e** publica sozinho numa branch separada chamada `gh-pages` — não precisa de `git add/commit/push` pra isso.

### 6. Apontar o GitHub Pages pra branch gh-pages
No GitHub, vá em **Settings > Pages** do repositório `meu-financeiro`. Em "Build and deployment > Source", escolha **Deploy from a branch**, branch **gh-pages**, pasta **/ (root)**. Salve.

(Isso é só uma vez — depois de configurado, o GitHub sempre serve o que estiver na branch `gh-pages`.)

---

## Rotina do dia a dia (toda vez que eu mandar uma atualização)

1. Eu te aviso quais arquivos mudaram, ou você substitui a pasta `src` inteira pelo que eu mandar.
2. No terminal, dentro da pasta do projeto, só isso:
   ```
   npm run deploy
   ```
3. Espera ~1-2 minutos e testa o site.

Só um comando. Se quiser manter o código-fonte salvo no GitHub também (recomendável, como backup), de vez em quando roda também:
```
git add -A
git commit -m "atualiza sistema"
git push
```
Mas isso é opcional pro site funcionar — quem publica o site é o `npm run deploy`.

---

## O que já está pronto no app
Login com e-mail/senha, sincronização em tempo real (Firestore), Dashboard completo, Entradas e Contas Fixas com CRUD completo.

## O que falta portar
Cartões (com edição inline e compra recorrente), Gastos do Mês, Investir, Projeção, Parcelamentos, Simulador de Compra, Quitar Dívidas (a funcionalidade nova), Configurações, Relatório em PDF.
