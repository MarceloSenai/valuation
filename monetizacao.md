# Monetização — Valuation: o jogo da rodada (v2)

**Status: APROVADO por Marcelo em 10/12/2026 — 5 rodadas grátis + pacotes de 5 créditos por R$ 5 e 10 créditos por R$ 10.**

Estudo atualizado em 10/12/2026, a pedido do Marcelo: **5 rodadas grátis e
R$ 1 por rodada a partir daí. Isso faz sentido?**

## Veredito

**Do jeito literal, não — como receita direta, uma cobrança Pix de R$ 1 no
Asaas rende R$ 0 líquido.** Com dois ajustes — compra mínima em pacote e
conteúdo novo nas rodadas pagas — o R$ 1 por rodada funciona e mantém o preço
que ele quer na vitrine.

## Por que R$ 1 avulso não funciona

### 1. A taxa come tudo

O Enxame usa o Asaas para o Pix. A taxa do Asaas no Pix é **fixa por
transação: R$ 1,99 a R$ 2,15** (tabela padrão, dez/2026; R$ 0,99 a R$ 1,08 nos
3 primeiros meses). E o próprio FAQ do Asaas diz: se o valor da cobrança for
menor que a taxa, a taxa passa a ser o valor da cobrança — exemplo deles: taxa
de R$ 1,99 e cobrança de R$ 0,50, desconta R$ 0,50. Ou seja: **cobrança de
R$ 1 → taxa de R$ 1 → sobra R$ 0.**

No Mercado Pago o Pix é 0,99%: numa cobrança de R$ 1 sobram R$ 0,99. Funciona
na taxa, mas troca o provedor — e não resolve os outros dois problemas.

### 2. Cinco grátis entregam o jogo inteiro

O jogo tem **um cenário só**: a Vetta, com os mesmos números. Em 5 partidas o
jogador aprende o caminho ótimo (rebater a âncora, DCF, múltiplos, Berkus,
term sheet) e provavelmente já venceu. A 6ª rodada é repetição de conteúdo
resolvido — não há motivo para pagar, nem R$ 1.

Além disso, 5 grátis **ancoram o preço em zero**. Depois de 5 de graça, cobrar
parece pedágio — pior do que cobrar depois de 1 grátis, quando a derrota
("fechei R$ 4 mi, quero revanche") ainda está quente.

### 3. A fricção custa mais que o produto

Pagar R$ 1 exige abrir o app do banco, escanear o QR e confirmar: 30 a 60
segundos por R$ 1. Micropagamento avulso abaixo de ~R$ 5 não falha por preço,
falha por fricção — o jogador desiste no meio do caminho.

## As contas

- **R$ 1.000/mês a R$ 1 avulso** = 1.000 rodadas pagas. Supondo 10% de
  conversão entre quem termina as 5 grátis (otimista, com o conteúdo esgotado),
  precisa de **10.000 jogadores/mês** chegando ao fim das grátis.
- No modelo anterior (1 grátis + R$ 5): R$ 1.000 = **200 rodadas pagas**, com
  1.000 jogadores entrando.
- **Pacote de 5 créditos por R$ 5 no Asaas**: líquido de R$ 3,01 por pacote
  (R$ 5 − R$ 1,99). 200 pacotes = R$ 602 líquidos. No Mercado Pago (0,99%),
  o mesmo pacote rende R$ 4,95 líquidos.

## O modelo que faz o R$ 1 funcionar (recomendado)

Mantém os números que o Marcelo pediu, com dois ajustes:

| O que | Preço |
|---|---|
| 5 primeiras rodadas | grátis |
| 5 créditos | **R$ 5** (R$ 1 por rodada) |
| 10 créditos | **R$ 10** (R$ 1 por rodada) |

- **O preço por rodada continua R$ 1** — só a compra mínima é R$ 5. É o que
  resolve a taxa (R$ 5 − R$ 1,99 = R$ 3,01 líquidos) e a fricção (uma compra
  a cada 5 rodadas, não a cada rodada).
- **Condição para funcionar: conteúdo novo nas rodadas pagas.** Um cenário
  novo por semana — empresa diferente, números diferentes, armadilhas
  diferentes — como o desafio semanal do Enxame. Sem isso, ninguém paga a 6ª
  rodada nem a R$ 1. As 5 grátis viram o tutorial (a Vetta); as pagas, o jogo
  de verdade.
- Pagamento: Asaas, com valor mínimo de R$ 5 por cobrança. Se quiser manter o
  avulso de R$ 1, o caminho é o Mercado Pago (0,99%) — mas a fricção continua.

### Alternativa: se o objetivo for alcance, não receita

5 rodadas grátis são ótimas para distribuição e marca: o jogo vira cartão de
visita da Quick e a monetização fica indireta (workshop de valuation,
consultoria, lead para o Enxame). Nesse caso o R$ 1 nem precisa existir — mas
aí não é receita do jogo, é marketing.

## O que muda no código

- `PRECOS` em `game/app.js`: ampliar o bônus grátis de 1 para 5 rodadas +
  pacotes de 5 (R$ 5) e 10 (R$ 10). Sem plano Pro.
- Reaproveitar o ledger que já existe (`passes` / `extrato` / `partidas`):
  o crédito continua sendo um passe de 1 uso.
- Cenários semanais: é o maior trabalho — e é o que justifica o pagamento.
  A primeira rodada paga precisa existir no lançamento (2º cenário pronto).
- Pix via Asaas com valor mínimo de R$ 5 por cobrança.

## Implementação (o que trocar no código)

Aplicar quando terminar a reescrita do login por rosto (em andamento no
WhatsApp em 10/12/2026) — não editar `game/app.js` enquanto ela roda.

- `PRECOS`: trocar os 5 planos por 2:
  - `pacote5`: 5 créditos, R$ 5,00, "5 rodadas (R$ 1 cada)".
  - `pacote10`: 10 créditos, R$ 10,00, "10 rodadas (R$ 1 cada)".
  - Créditos pagos não expiram (horizonte longo, ex.: 10 anos, ou remover a
    checagem de expiração para passes pagos).
- Grátis: trocar o booleano `gratisUsado` (1 rodada) por um contador
  `gratisRestantes: 5`, descontado a cada rodada grátis, com a mesma expiração
  de 14 dias.
- Tela de compra: dois botões só — `[5 créditos — R$ 5]` e
  `[10 créditos — R$ 10]` — no lugar da lista de planos.
- Pix via Asaas com valor mínimo de R$ 5 por cobrança.

## Próximos passos

1. ~~Aprovar~~ — aprovado em 10/12/2026.
2. ~~Implementar preços e compra mínima no jogo~~ — implementado em 10/12/2026 no `game/app.js` + `index.html` (PRECOS com 2 pacotes, contador `gratisRestantes: 5`, loja com 2 botões, relatório desbloqueia com o pacote de 5 por R$ 5, Pro removido; fluxo de créditos testado localmente com Node — conta nova nasce com 5 grátis, 6ª rodada exige passe, pacote dá os créditos certos; contas antigas que já usaram a grátis ficam com 4 restantes, total 5 por conta). **Deploy no Vercel pendente** — a tentativa de publicar a partir da sessão de bastidor foi negada pela política do runtime; publicar a partir da conversa com o Marcelo.
3. Criar o 2º cenário (a primeira rodada paga).
4. Ligar o Pix via Asaas.
5. Aplicar as migrations no dbEngenho quando a API do Supabase voltar.
