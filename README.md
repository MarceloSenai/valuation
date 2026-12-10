# Valuation: o jogo da rodada

[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-1E63E9.svg)](LICENSE)

Jogo educativo em pt-BR, **de código aberto (MIT)**, nascido do **[Game-Anything](https://github.com/HKUDS/Game-Anything)** (HKUDS, MIT): você é a fundadora da Vetta, SaaS de gestão para clínicas, negociando uma rodada seed de R$ 1,5 mi. O investidor ancora em R$ 4 mi pré-money. Defenda o valuation com **DCF, múltiplos e Berkus** — e feche sem entregar equity demais.

> **Sobre o harness:** este jogo foi construído seguindo o método do Game-Anything (clarificar → aprovar estilo → fatia jogável → revisar → verificar), mas **sem rodar o `ga` CLI**: o clone do repositório `HKUDS/Game-Anything` foi barrado por uma checagem de risco de execução do ambiente em 10/12/2026, e o código do harness não foi executado aqui. O jogo é uma implementação própria em HTML/CSS/JS (`game/`), com a declaração `game/ga.json` pronta para `ga verify` quando o harness estiver instalado. Para rodar o fluxo oficial:
>
> ```
> git clone https://github.com/HKUDS/Game-Anything.git game-anything
> cd game-anything && npm install
> node harness/cli/ga.mjs verify ../game   # quando o jogo estiver no workspace do harness
> ```

## Código aberto e origem

O Valuation nasceu de um projeto de código aberto, o [Game-Anything](https://github.com/HKUDS/Game-Anything), do laboratório HKUDS (licença MIT), que transforma qualquer assunto num jogo em que as regras ensinam.

- **O que veio do Game-Anything:** o método (esclarecer → aprovar o estilo → fatia jogável → revisar → verificar), os seis checks de qualidade da autoavaliação abaixo e o formato da declaração `game/ga.json`. Nenhum arquivo de código do Game-Anything foi copiado para este repositório (ver a nota sobre o harness acima).
- **O que é deste projeto:** o tema, as telas, as regras de valuation, o login por rosto, o servidor e as migrações, escritos pela Quick Solutions AI.
- **Licença:** este código também é MIT (ver [`LICENSE`](LICENSE)). Pode usar, copiar, adaptar e redistribuir, mantendo o aviso de licença.

No jogo, o link **"Código aberto · de onde veio este jogo"**, no rodapé, abre uma janela com esta explicação.

## Jogar agora

```bash
cd game
python3 -m http.server 8000
# abrir http://localhost:8000
```

Ou abra `game/index.html` direto no navegador (o login por rosto precisa de `http(s)` para a câmera; por arquivo, use o login por e-mail).

## O que o jogo ensina (as regras decidem o desfecho)

| Método | O que ele ensina |
|---|---|
| **DCF** | O valor é o presente dos fluxos futuros. WACC 18% + g 5% → equity ~R$ 10,4 mi; WACC 35% + g 0% → ~R$ 3,0 mi — as mesmas projeções. DCF sem premissa explícita é chute com planilha. |
| **Múltiplos (EV/Receita)** | Mediana dos comparáveis × ARR (R$ 1,2 mi). Comparável bom é o que parece com você: listado nos EUA (12x) e marketplace (8x) não são comparáveis — o investidor corta 25%. |
| **Berkus** | Pré-receita: 5 fatores, teto de R$ 500 mil cada (total R$ 2,5 mi). Inflar tudo trava o módulo em R$ 1,5 mi. |
| **Ancoragem** | O primeiro número puxa a negociação. Aceitar R$ 4 mi entrega 27,3% da empresa. |
| **Diluição e runway** | Faixa justa: R$ 6,0–7,5 mi pré-money, diluição ≤ 20%, runway ≥ 18 meses. |

## Créditos e rosto (padrão Enxame)

- **Créditos:** 1ª partida grátis por conta; grátis expira em 14 dias; Rápida R$ 9,90 · Padrão R$ 19,90 · Completa R$ 39,90; pacote de 5 por R$ 79,90; Pro R$ 49,90/mês; relatório completo e PDF no paywall. Regras idênticas às do plano de 08/12/2026 (ver `server/creditos.js`).
- **Rosto:** login por rosto no mesmo padrão do Enxame — fluxo guiado (como funciona, consentimento, palco com vídeo espelhado + oval, espera de imagem e luz, 3 fotos passivas ou desafio de piscada/giro, cadastro pendente reaproveitando a leitura, detecção de navegador embutido), embedding de 512 dimensões cifrado (AES-256-GCM), limiar 0,55, termo LGPD art. 11 v2026-12-10, “Apagar meu rosto” imediato. Na demonstração o cliente usa face-api.js (128 dimensões, tudo neste navegador, com `tf.ready()` + fallback wasm sem WebGL); em produção o vetor vai para `game_valuation.rostos` via `server/rosto.js` (roteador com desafios nonce, 1:N, pendentes e limites, igual ao Enxame).
- **Banco:** `db/` tem as migrações do schema `game_valuation` no dbEngenho (Supabase, ref `eozmcxklolqpxfbnovzw`). **Não aplicadas ainda** — sem `DATABASE_URL_OWNER` neste ambiente. Aplicar pelo SQL Editor do painel do Supabase ou `psql "$DATABASE_URL_OWNER" -1 -f db/00X.sql`. Nada dos schemas existentes foi tocado.
- **Marca:** identidade visual da Quick Solutions AI, extraída de quicksolutions-ai.com em 10/12/2026 (azul #1E63E9, marinho #0B1D33, Inter, logo `game/assets/icon.svg`).

## Estrutura

```
game/           jogo jogável (index.html, styles.css, app.js, ga.json, assets/)
db/             migrações do schema game_valuation (001 contas, 002 sessões, 003 rostos)
server/         Node (db.js, creditos.js, rosto.js, server.js): roteador do rosto espelhando o
                Enxame (desafios nonce, vivacidade, 1:N, pendentes, limites) + app Express que
                serve o jogo; sem ROSTO_URL/ROSTO_CHAVE/DATABASE_URL o rosto fica indisponível
                e o jogo segue só com e-mail. `npm start` sobe em 127.0.0.1:3000.
```

## Autoavaliação — os seis checks do Game-Anything

1. **Abre e joga:** 5 rodadas, reinício, fluxo principal sem servidor. ✔ (testado em Chrome headless)
2. **Novato sabe o que fazer:** intro com cenário e números; cada rodada diz o que decidir e por quê. ✔
3. **Visual no estilo escolhido:** identidade Quick Solutions, mobile-first. ✔
4. **Divertido e justo:** faixa justa R$ 6,0–7,5 mi; aceitar a âncora perde, exigir sem conta perde, defender com método ganha. ✔
5. **As regras do domínio decidem:** remover DCF, múltiplos ou Berkus muda o pré-money final. ✔
6. **Replay:** “Jogar de novo” permite mudar uma variável e comparar o veredito. ✔ (treino de agentes via `ga env` depende do harness — não executado aqui.)

## Deploy

- **Vercel:** projeto estático a partir de `game/` (ou `vercel --prod` com o repo conectado). A conexão Vercel ainda precisa ser autorizada no navegador (ver relatório de entrega).
- **GitHub:** repositório público `MarceloSenai/valuation`.
